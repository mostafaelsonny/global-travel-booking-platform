import { fetchJson } from './httpClient';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

export const attractionsApi = {
  // Fetch real nearby tourist landmarks / museums / viewpoints from OpenStreetMap Overpass API
  async getNearbyAttractions(lat, lng, radiusMeters = 8000, limit = 8) {
    if (lat == null || lng == null) return [];

    const query = `
      [out:json][timeout:12];
      (
        node["tourism"~"attraction|museum|viewpoint|monument|gallery"]["name"](around:${radiusMeters},${lat},${lng});
        node["historic"~"monument|castle|ruins|memorial"]["name"](around:${radiusMeters},${lat},${lng});
      );
      out body ${limit * 2};
    `;

    try {
      const data = await fetchJson(OVERPASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        ttlMs: 60 * 60 * 1000,
        timeoutMs: 12000,
        cacheKey: `overpass:${lat.toFixed(2)},${lng.toFixed(2)}`,
      });

      const seen = new Set();
      return (data?.elements || [])
        .map((el) => {
          const name = el.tags?.['name:en'] || el.tags?.name;
          if (!name || seen.has(name.toLowerCase())) return null;
          seen.add(name.toLowerCase());
          return {
            id: String(el.id),
            name,
            type: el.tags?.tourism || el.tags?.historic || 'landmark',
            lat: el.lat,
            lng: el.lon,
            website: el.tags?.website || '',
            mapUrl: `https://www.openstreetmap.org/?mlat=${el.lat}&mlon=${el.lon}#map=16/${el.lat}/${el.lon}`,
          };
        })
        .filter(Boolean)
        .slice(0, limit);
    } catch {
      return [];
    }
  },
};
