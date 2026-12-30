import { fetchJson } from './httpClient';

// Wikimedia GeoSearch API — 100% free, keyless, fast (<150ms), and guaranteed
// Access-Control-Allow-Origin: * via `origin=*` (replaces unstable Overpass endpoints
// that omit CORS headers on 429/504 timeouts).
const WIKI_GEOSEARCH_URL = 'https://en.wikipedia.org/w/api.php';

const LANDMARK_KEYWORDS = [
  'museum',
  'palace',
  'castle',
  'temple',
  'mosque',
  'cathedral',
  'church',
  'basilica',
  'abbey',
  'monastery',
  'monument',
  'memorial',
  'tower',
  'bridge',
  'park',
  'garden',
  'square',
  'plaza',
  'piazza',
  'fort',
  'fortress',
  'citadel',
  'amphitheatre',
  'ruins',
  'archaeological',
  'heritage',
  'landmark',
  'gallery',
  'opera',
  'theatre',
  'shrine',
  'pagoda',
  'pyramid',
  'pavilion',
  'fountain',
  'arch',
  'gate',
  'beach',
  'bay',
  'island',
  'waterfall',
  'canyon',
  'lake',
  'mountain',
  'quarter',
  'historic',
  'tourist',
  'attraction',
];

const EXCLUDED_KEYWORDS = [
  'station',
  'metro',
  'railway',
  'airport',
  'siege',
  'battle',
  'massacre',
  'riot',
  'bombing',
  'attack',
  'election',
  'commune',
  'empire',
  'republic',
  'football',
  'stadium',
  'hospital',
  'prison',
  'municipality',
  'arrondissement',
  'capital and largest city',
];

function classifyLandmarkType(text) {
  if (/museum|gallery/i.test(text)) return 'museum';
  if (/palace|castle|fort|citadel/i.test(text)) return 'castle';
  if (/temple|mosque|cathedral|church|basilica|shrine|abbey|monastery|pagoda/i.test(text)) {
    return 'heritage';
  }
  if (/park|garden|beach|bay|island|waterfall|canyon|lake|mountain/i.test(text)) return 'nature';
  if (/tower|bridge|monument|memorial|arch|pyramid|square|plaza|piazza/i.test(text)) {
    return 'monument';
  }
  return 'landmark';
}

export const attractionsApi = {
  // Fetch real nearby tourist landmarks, museums, monuments & heritage sites with guaranteed CORS
  async getNearbyAttractions(lat, lng, radiusMeters = 10000, limit = 8) {
    if (lat == null || lng == null) return [];

    const clampedRadius = Math.min(10000, Math.max(1000, Math.round(Number(radiusMeters) || 10000)));
    const params = new URLSearchParams({
      action: 'query',
      generator: 'geosearch',
      ggscoord: `${Number(lat).toFixed(5)}|${Number(lng).toFixed(5)}`,
      ggsradius: String(clampedRadius),
      ggslimit: '45',
      prop: 'coordinates|description',
      format: 'json',
      origin: '*',
    });

    try {
      const data = await fetchJson(`${WIKI_GEOSEARCH_URL}?${params.toString()}`, {
        ttlMs: 6 * 60 * 60 * 1000,
        persist: true,
        timeoutMs: 8000,
        cacheKey: `wiki_attractions:${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`,
      });

      const rawPages = Object.values(data?.query?.pages || {});
      if (!rawPages.length) return [];

      const seen = new Set();
      const scored = [];

      for (const page of rawPages) {
        const name = String(page?.title || '').trim();
        const desc = String(page?.description || '').trim();
        const coord = Array.isArray(page?.coordinates) ? page.coordinates[0] : null;
        if (!name || !coord || seen.has(name.toLowerCase())) continue;

        const combined = `${name} ${desc}`.toLowerCase();
        if (EXCLUDED_KEYWORDS.some((kw) => combined.includes(kw))) continue;

        const isLandmark = LANDMARK_KEYWORDS.some((kw) => combined.includes(kw));
        seen.add(name.toLowerCase());

        scored.push({
          score: isLandmark ? 2 : desc ? 1 : 0,
          index: typeof page.index === 'number' ? page.index : 999,
          item: {
            id: String(page.pageid || name),
            name,
            description: desc,
            type: classifyLandmarkType(combined),
            lat: coord.lat,
            lng: coord.lon,
            website: `https://en.wikipedia.org/wiki/${encodeURIComponent(name.replace(/\s+/g, '_'))}`,
            mapUrl: `https://www.openstreetmap.org/?mlat=${coord.lat}&mlon=${coord.lon}#map=16/${coord.lat}/${coord.lon}`,
          },
        });
      }

      scored.sort((a, b) => b.score - a.score || a.index - b.index);
      return scored.slice(0, limit).map((entry) => entry.item);
    } catch {
      return [];
    }
  },
};
