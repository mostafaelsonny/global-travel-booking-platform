import { fetchJson } from './httpClient.js';

const WIKI_SUMMARY_BASE = 'https://en.wikipedia.org/api/rest_v1/page/summary';
const ENWIKI_API = 'https://en.wikipedia.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

// 60 globally iconic architectural & natural tourist landmarks across all 6 continents
export const WORLD_LANDMARKS = [
  // Europe (20)
  { wiki: 'Eiffel_Tower', name: 'Eiffel Tower', location: 'Paris, France', city: 'Paris', country: 'France', continent: 'Europe', category: 'Cultural', featured: true },
  { wiki: 'Colosseum', name: 'Colosseum', location: 'Rome, Italy', city: 'Rome', country: 'Italy', continent: 'Europe', category: 'Cultural', featured: true },
  { wiki: 'Oia,_Greece', name: 'Santorini Caldera', location: 'Santorini, Greece', city: 'Santorini', country: 'Greece', continent: 'Europe', category: 'Luxury', featured: true },
  { wiki: 'Sagrada_Família', name: 'Sagrada Família', location: 'Barcelona, Spain', city: 'Barcelona', country: 'Spain', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Neuschwanstein_Castle', name: 'Neuschwanstein Castle', location: 'Bavaria, Germany', city: 'Schwangau', country: 'Germany', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Acropolis_of_Athens', name: 'Acropolis of Athens', location: 'Athens, Greece', city: 'Athens', country: 'Greece', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Matterhorn', name: 'Matterhorn', location: 'Zermatt, Switzerland', city: 'Zermatt', country: 'Switzerland', continent: 'Europe', category: 'Adventure', featured: true },
  { wiki: 'Hagia_Sophia', name: 'Hagia Sophia', location: 'Istanbul, Turkey', city: 'Istanbul', country: 'Turkey', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Cappadocia', name: 'Cappadocia Valleys', location: 'Göreme, Turkey', city: 'Göreme', country: 'Turkey', continent: 'Europe', category: 'Adventure', featured: false },
  { wiki: 'Grand_Canal_(Venice)', name: 'Venice Grand Canal', location: 'Venice, Italy', city: 'Venice', country: 'Italy', continent: 'Europe', category: 'Luxury', featured: false },
  { wiki: 'Amalfi_Coast', name: 'Amalfi Coast', location: 'Positano, Italy', city: 'Positano', country: 'Italy', continent: 'Europe', category: 'Beach', featured: false },
  { wiki: 'Dubrovnik', name: 'Dubrovnik Old Town', location: 'Dubrovnik, Croatia', city: 'Dubrovnik', country: 'Croatia', continent: 'Europe', category: 'Beach', featured: false },
  { wiki: 'Charles_Bridge', name: 'Charles Bridge', location: 'Prague, Czech Republic', city: 'Prague', country: 'Czech Republic', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Hallstatt', name: 'Hallstatt Lake Village', location: 'Hallstatt, Austria', city: 'Hallstatt', country: 'Austria', continent: 'Europe', category: 'Wellness', featured: false },
  { wiki: 'Bruges', name: 'Bruges Canals', location: 'Bruges, Belgium', city: 'Bruges', country: 'Belgium', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Edinburgh_Castle', name: 'Edinburgh Castle', location: 'Edinburgh, United Kingdom', city: 'Edinburgh', country: 'United Kingdom', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Belém_Tower', name: 'Belém Tower', location: 'Lisbon, Portugal', city: 'Lisbon', country: 'Portugal', continent: 'Europe', category: 'Cultural', featured: false },
  { wiki: 'Geirangerfjord', name: 'Geirangerfjord', location: 'Geiranger, Norway', city: 'Geiranger', country: 'Norway', continent: 'Europe', category: 'Adventure', featured: false },
  { wiki: 'Hallgrímskirkja', name: 'Hallgrímskirkja', location: 'Reykjavik, Iceland', city: 'Reykjavik', country: 'Iceland', continent: 'Europe', category: 'Adventure', featured: false },
  { wiki: 'Mont-Saint-Michel', name: 'Mont-Saint-Michel', location: 'Normandy, France', city: 'Mont-Saint-Michel', country: 'France', continent: 'Europe', category: 'Cultural', featured: false },

  // Asia (16)
  { wiki: 'Mount_Fuji', name: 'Mount Fuji', location: 'Honshu, Japan', city: 'Fujinomiya', country: 'Japan', continent: 'Asia', category: 'Adventure', featured: true },
  { wiki: 'Kinkaku-ji', name: 'Kyoto Kinkaku-ji', location: 'Kyoto, Japan', city: 'Kyoto', country: 'Japan', continent: 'Asia', category: 'Wellness', featured: true },
  { wiki: 'Taj_Mahal', name: 'Taj Mahal', location: 'Agra, India', city: 'Agra', country: 'India', continent: 'Asia', category: 'Cultural', featured: true },
  { wiki: 'Burj_Khalifa', name: 'Burj Khalifa', location: 'Dubai, United Arab Emirates', city: 'Dubai', country: 'United Arab Emirates', continent: 'Asia', category: 'Luxury', featured: true },
  { wiki: 'Petra', name: 'Petra Rose City', location: 'Wadi Musa, Jordan', city: 'Wadi Musa', country: 'Jordan', continent: 'Asia', category: 'Cultural', featured: true },
  { wiki: 'Wadi_Rum', name: 'Wadi Rum Desert', location: 'Aqaba, Jordan', city: 'Wadi Rum', country: 'Jordan', continent: 'Asia', category: 'Adventure', featured: false },
  { wiki: 'Angkor_Wat', name: 'Angkor Wat', location: 'Siem Reap, Cambodia', city: 'Siem Reap', country: 'Cambodia', continent: 'Asia', category: 'Cultural', featured: false },
  { wiki: 'Great_Wall_of_China', name: 'Great Wall of China', location: 'Beijing, China', city: 'Beijing', country: 'China', continent: 'Asia', category: 'Adventure', featured: false },
  { wiki: 'Marina_Bay_Sands', name: 'Marina Bay Sands', location: 'Singapore, Singapore', city: 'Singapore', country: 'Singapore', continent: 'Asia', category: 'Luxury', featured: false },
  { wiki: 'Maldives', name: 'Maldives Coral Atolls', location: 'Malé Atoll, Maldives', city: 'Malé', country: 'Maldives', continent: 'Asia', category: 'Beach', featured: true },
  { wiki: 'Tanah_Lot', name: 'Bali Tanah Lot', location: 'Bali, Indonesia', city: 'Tabanan', country: 'Indonesia', continent: 'Asia', category: 'Wellness', featured: false },
  { wiki: 'Hạ_Long_Bay', name: 'Ha Long Bay', location: 'Quang Ninh, Vietnam', city: 'Hạ Long', country: 'Vietnam', continent: 'Asia', category: 'Beach', featured: false },
  { wiki: 'Borobudur', name: 'Borobudur Temple', location: 'Yogyakarta, Indonesia', city: 'Magelang', country: 'Indonesia', continent: 'Asia', category: 'Cultural', featured: false },
  { wiki: 'Gyeongbokgung', name: 'Gyeongbokgung Palace', location: 'Seoul, South Korea', city: 'Seoul', country: 'South Korea', continent: 'Asia', category: 'Cultural', featured: false },
  { wiki: 'Sheikh_Zayed_Grand_Mosque', name: 'Sheikh Zayed Grand Mosque', location: 'Abu Dhabi, United Arab Emirates', city: 'Abu Dhabi', country: 'United Arab Emirates', continent: 'Asia', category: 'Luxury', featured: false },
  { wiki: 'Fushimi_Inari-taisha', name: 'Fushimi Inari Taisha', location: 'Kyoto, Japan', city: 'Kyoto', country: 'Japan', continent: 'Asia', category: 'Cultural', featured: false },

  // Africa (9)
  { wiki: 'Great_Pyramid_of_Giza', name: 'Great Pyramid of Giza', location: 'Giza, Egypt', city: 'Giza', country: 'Egypt', continent: 'Africa', category: 'Cultural', featured: true },
  { wiki: 'Luxor_Temple', name: 'Luxor Temple', location: 'Luxor, Egypt', city: 'Luxor', country: 'Egypt', continent: 'Africa', category: 'Cultural', featured: false },
  { wiki: 'Table_Mountain', name: 'Table Mountain', location: 'Cape Town, South Africa', city: 'Cape Town', country: 'South Africa', continent: 'Africa', category: 'Adventure', featured: false },
  { wiki: 'Victoria_Falls', name: 'Victoria Falls', location: 'Livingstone, Zambia', city: 'Livingstone', country: 'Zambia', continent: 'Africa', category: 'Adventure', featured: false },
  { wiki: 'Serengeti_National_Park', name: 'Serengeti National Park', location: 'Serengeti, Tanzania', city: 'Arusha', country: 'Tanzania', continent: 'Africa', category: 'Adventure', featured: false },
  { wiki: 'Koutoubia_Mosque', name: 'Marrakesh Medina', location: 'Marrakesh, Morocco', city: 'Marrakesh', country: 'Morocco', continent: 'Africa', category: 'Cultural', featured: false },
  { wiki: 'Chefchaouen', name: 'Chefchaouen Blue Pearl', location: 'Chefchaouen, Morocco', city: 'Chefchaouen', country: 'Morocco', continent: 'Africa', category: 'Wellness', featured: false },
  { wiki: 'Stone_Town', name: 'Zanzibar Spice Coast', location: 'Zanzibar, Tanzania', city: 'Stone Town', country: 'Tanzania', continent: 'Africa', category: 'Beach', featured: false },
  { wiki: 'Karnak', name: 'Karnak Temple Complex', location: 'Luxor, Egypt', city: 'Luxor', country: 'Egypt', continent: 'Africa', category: 'Cultural', featured: false },

  // South America (6)
  { wiki: 'Machu_Picchu', name: 'Machu Picchu', location: 'Cusco, Peru', city: 'Cusco', country: 'Peru', continent: 'South America', category: 'Adventure', featured: true },
  { wiki: 'Christ_the_Redeemer_(statue)', name: 'Christ the Redeemer', location: 'Rio de Janeiro, Brazil', city: 'Rio de Janeiro', country: 'Brazil', continent: 'South America', category: 'Cultural', featured: false },
  { wiki: 'Iguazu_Falls', name: 'Iguazu Falls', location: 'Puerto Iguazú, Argentina', city: 'Puerto Iguazú', country: 'Argentina', continent: 'South America', category: 'Adventure', featured: false },
  { wiki: 'Salar_de_Uyuni', name: 'Salar de Uyuni', location: 'Uyuni, Bolivia', city: 'Uyuni', country: 'Bolivia', continent: 'South America', category: 'Adventure', featured: false },
  { wiki: 'Torres_del_Paine_National_Park', name: 'Torres del Paine', location: 'Patagonia, Chile', city: 'Puerto Natales', country: 'Chile', continent: 'South America', category: 'Adventure', featured: false },
  { wiki: 'Galápagos_Islands', name: 'Galápagos Islands', location: 'Puerto Ayora, Ecuador', city: 'Puerto Ayora', country: 'Ecuador', continent: 'South America', category: 'Wellness', featured: false },

  // North America (5)
  { wiki: 'Chichen_Itza', name: 'Chichen Itza', location: 'Yucatán, Mexico', city: 'Valladolid', country: 'Mexico', continent: 'North America', category: 'Cultural', featured: false },
  { wiki: 'Statue_of_Liberty', name: 'Statue of Liberty', location: 'New York, United States', city: 'New York', country: 'United States', continent: 'North America', category: 'Cultural', featured: false },
  { wiki: 'Grand_Canyon', name: 'Grand Canyon', location: 'Arizona, United States', city: 'Grand Canyon Village', country: 'United States', continent: 'North America', category: 'Adventure', featured: false },
  { wiki: 'Golden_Gate_Bridge', name: 'Golden Gate Bridge', location: 'San Francisco, United States', city: 'San Francisco', country: 'United States', continent: 'North America', category: 'Cultural', featured: false },
  { wiki: 'Banff_National_Park', name: 'Banff National Park', location: 'Alberta, Canada', city: 'Banff', country: 'Canada', continent: 'North America', category: 'Wellness', featured: false },

  // Oceania (4)
  { wiki: 'Sydney_Opera_House', name: 'Sydney Opera House', location: 'Sydney, Australia', city: 'Sydney', country: 'Australia', continent: 'Oceania', category: 'Luxury', featured: true },
  { wiki: 'Milford_Sound', name: 'Milford Sound', location: 'Fiordland, New Zealand', city: 'Te Anau', country: 'New Zealand', continent: 'Oceania', category: 'Adventure', featured: false },
  { wiki: 'Mount_Otemanu', name: 'Bora Bora Lagoon', location: 'Bora Bora, French Polynesia', city: 'Vaitape', country: 'French Polynesia', continent: 'Oceania', category: 'Beach', featured: false },
  { wiki: 'Uluru', name: 'Uluru Red Monolith', location: 'Northern Territory, Australia', city: 'Yulara', country: 'Australia', continent: 'Oceania', category: 'Adventure', featured: false },
];

// Strict negative search tokens for Wikimedia Commons CirrusSearch
const COMMONS_NEGATIVE_FILTERS =
  '-people -crowd -portrait -street -selfie -map -flag -logo -coat -diagram -chart -plan -document -text -car -traffic -collage -painting -drawing -engraving -etching -lithograph -postcard -stamp -coin -model';

// Reject non-photographic assets, artwork/paintings, street-crowd/people portraits, vehicles, and interior clutter
const EXCLUDED_IMAGE_PATTERN =
  /(^|[\s_./-])(map|maps|locator|location_map|flag|flags|logo|logos|coat|arms|diagram|diagrams|chart|charts|plan|floorplan|blueprint|seal|icon|icons|emblem|stamp|stamps|coin|coins|blank|signature|crest|shield|svg|banner|schema|graph|sketch|drawing|drawings|engraving|engravings|etching|lithograph|woodcut|painting|paintings|oil_on_canvas|watercolor|watercolour|fresco|mural|canvas|canaletto|eckersberg|postcard|postcards|document|documents|manuscript|poster|posters|flyer|brochure|newspaper|plaque|infobox|collage|montage|montaje|people|person|crowd|crowded|crowds|portrait|portraits|selfie|headshot|pedestrian|pedestrians|protest|rally|parade|demonstration|commuter|commuters|shopper|shoppers|vendor|vendors|wedding|group_photo|street_scene|street_view|street_life|street_market|sidewalk|car|cars|traffic|parking|bus_stop|truck|scooter|motorcycle|dashboard|billboard|signage|scaffolding|clutter|office|desk|bedroom|bathroom|kitchen|classroom|meeting|conference|interview|speech|politician|mayor|president|minister|soldier|police|officer|athlete|tourists|tourist_group|miniature|model|lego|souvenir|ticket|menu|stereograph|stereoview|daguerreotype|albumen|monochrome|sepia)([\s_./-]|$)/i;

const EXCLUDED_CATEGORY_PATTERN =
  /(paintings|oil on canvas|watercolors|drawings|engravings|prints|maps of|coats of arms|flags of|logos|diagrams)/i;

const NON_PHOTO_EXT_PATTERN = /\.(svg|gif|tif|tiff|pdf|djvu|webm|ogv|ogg|mp3|wav)(\?|$)/i;
const SPECIAL_FILEPATH_PATTERN = /\/Special:FilePath\//i;

function stripHtml(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpecialFilePathUrl(url) {
  return typeof url === 'string' && SPECIAL_FILEPATH_PATTERN.test(url);
}

export function sanitizeDirectMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed) || isSpecialFilePathUrl(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.endsWith('wikimedia.org')) {
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function normalizeMediaUrlKey(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (SPECIAL_FILEPATH_PATTERN.test(decodedPath)) {
      const fname = decodedPath.split(/Special:FilePath\//i).pop() || '';
      return `wiki:${fname.replace(/\s+/g, '_').toLowerCase()}`;
    }
    if (parsed.hostname.endsWith('wikimedia.org')) {
      const parts = decodedPath.split('/').filter(Boolean);
      const thumbIdx = parts.indexOf('thumb');
      if (thumbIdx !== -1 && parts.length > thumbIdx + 3) {
        return `wiki:${parts[thumbIdx + 3].replace(/\s+/g, '_').toLowerCase()}`;
      }
      const last = (parts[parts.length - 1] || '').replace(/^\d+px-/, '');
      return `wiki:${last.replace(/\s+/g, '_').toLowerCase()}`;
    }
    return `${parsed.hostname.toLowerCase()}${decodedPath.toLowerCase()}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function extractFilenameFromUrl(url) {
  if (!url) return '';
  try {
    const pathname = new URL(url).pathname;
    const rawSegment = pathname.split('/').pop() || '';
    return decodeURIComponent(rawSegment).replace(/^\d+px-/, '');
  } catch {
    return String(url);
  }
}

export function isQualityLandmarkImage({
  url,
  title = '',
  description = '',
  categories = '',
  width = null,
  height = null,
  requireLandscape = false,
} = {}) {
  if (!url || typeof url !== 'string' || url.length > 1000) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  if (isSpecialFilePathUrl(url)) return false;
  if (NON_PHOTO_EXT_PATTERN.test(url)) return false;

  const filename = extractFilenameFromUrl(url);
  if (EXCLUDED_IMAGE_PATTERN.test(filename)) return false;
  if (title && EXCLUDED_IMAGE_PATTERN.test(title)) return false;
  if (description && EXCLUDED_IMAGE_PATTERN.test(description)) return false;
  if (categories && EXCLUDED_CATEGORY_PATTERN.test(categories)) return false;

  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    if (requireLandscape) {
      if (width < 700 || height < 450) return false;
      if (width < height * 0.95) return false;
    } else {
      if (width < 400 || height < 300) return false;
      const aspect = width / height;
      if (aspect > 3.5 || aspect < 0.4) return false;
    }
  }

  return true;
}

function upgradeWikiThumbUrl(source, width = 960) {
  if (!source || typeof source !== 'string') return null;
  const cleaned = sanitizeDirectMediaUrl(source);
  if (!cleaned) return null;
  return cleaned.replace(/\/\d+px-/, `/${width}px-`);
}

function findCuratedLandmark(placeName) {
  if (!placeName) return null;
  const normalized = String(placeName).trim().toLowerCase();
  if (!normalized) return null;

  return (
    WORLD_LANDMARKS.find(
      (item) =>
        item.name.toLowerCase() === normalized ||
        item.city.toLowerCase() === normalized ||
        item.wiki.replace(/_/g, ' ').toLowerCase() === normalized
    ) ||
    WORLD_LANDMARKS.find((item) => item.country.toLowerCase() === normalized) ||
    null
  );
}

async function runInBatches(items, batchSize, worker) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map(worker));
    results.push(...chunkResults);
  }
  return results;
}

export const wikiMediaApi = {
  async getPlaceSummary(title) {
    if (!title) return null;
    try {
      const normalized = encodeURIComponent(title.trim().replace(/\s+/g, '_'));
      const data = await fetchJson(`${WIKI_SUMMARY_BASE}/${normalized}`, {
        ttlMs: 60 * 60 * 1000,
      });

      const rawThumb = data.thumbnail?.source ? upgradeWikiThumbUrl(data.thumbnail.source, 960) : null;
      const rawOriginal = data.originalimage?.source
        ? sanitizeDirectMediaUrl(data.originalimage.source) || null
        : null;
      const origWidth = data.originalimage?.width || data.thumbnail?.width || null;
      const origHeight = data.originalimage?.height || data.thumbnail?.height || null;

      const thumbPasses = isQualityLandmarkImage({
        url: rawThumb,
        title: data.title,
        width: origWidth,
        height: origHeight,
        requireLandscape: false,
      });

      const originalPasses = isQualityLandmarkImage({
        url: rawOriginal,
        title: data.title,
        width: origWidth,
        height: origHeight,
        requireLandscape: false,
      });

      const verifiedThumbnail = thumbPasses ? rawThumb : originalPasses ? rawOriginal : null;
      const verifiedOriginal = originalPasses ? rawOriginal : verifiedThumbnail;

      return {
        title: data.title,
        description: data.description || '',
        extract: data.extract || '',
        thumbnail: verifiedThumbnail,
        originalImage: verifiedOriginal,
        width: origWidth,
        height: origHeight,
        pageUrl: data.content_urls?.desktop?.page || '',
        coordinates: data.coordinates || null,
      };
    } catch {
      return null;
    }
  },

  // Fetch verified, curated real iconic landmark photography via Wikipedia REST API
  async getLandmarkGallery(continent = 'All', options = {}) {
    const { limit } = options;

    let targets;
    if (continent === 'All') {
      targets = WORLD_LANDMARKS;
    } else if (continent === 'Americas') {
      targets = WORLD_LANDMARKS.filter(
        (l) => l.continent === 'North America' || l.continent === 'South America'
      );
    } else {
      targets = WORLD_LANDMARKS.filter((l) => l.continent === continent);
    }

    if (Number.isFinite(limit) && limit > 0) {
      targets = targets.slice(0, limit);
    }

    const results = await runInBatches(targets, 8, async (item) => {
      const summary = await this.getPlaceSummary(item.wiki);
      if (summary?.thumbnail) {
        return {
          id: item.wiki,
          title: item.name,
          location: item.location,
          city: item.city,
          country: item.country,
          continent: item.continent,
          url: summary.thumbnail,
          fullUrl: summary.originalImage || summary.thumbnail,
          description: summary.extract || summary.description,
          pageUrl: summary.pageUrl,
          credit: 'Wikipedia / Wikimedia Commons',
        };
      }

      // Clean landscape landmark fallback via Commons if summary image failed quality gate
      const fallbackPhotos = await this.searchTravelPhotos(`${item.name} ${item.city} landmark`, 3);
      const best = fallbackPhotos[0];
      if (!best) return null;

      return {
        id: item.wiki,
        title: item.name,
        location: item.location,
        city: item.city,
        country: item.country,
        continent: item.continent,
        url: best.url,
        fullUrl: best.fullUrl || best.url,
        description: summary?.extract || summary?.description || `${item.name} in ${item.location}.`,
        pageUrl: summary?.pageUrl || '',
        credit: best.credit || 'Wikimedia Commons',
      };
    });

    return results.filter(Boolean);
  },

  // Real Wikimedia Commons photo search with strict landmark quality, negative filters, and landscape ratio
  async searchTravelPhotos(query, limit = 24) {
    if (!query || !String(query).trim()) return [];
    try {
      const cleanQuery = String(query).trim();
      const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrnamespace: '6',
        gsrsearch: `${cleanQuery} filetype:bitmap ${COMMONS_NEGATIVE_FILTERS}`,
        gsrlimit: String(Math.min(Math.max(limit * 3, 24), 50)),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|dimensions|mime',
        iiurlwidth: '960',
        format: 'json',
        origin: '*',
      });

      const data = await fetchJson(`${COMMONS_API}?${params.toString()}`, {
        ttlMs: 30 * 60 * 1000,
      });

      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const seenKeys = new Set();

      return pages
        .sort((a, b) => (a.index ?? 999) - (b.index ?? 999))
        .map((page) => {
          const info = page.imageinfo?.[0];
          const rawUrl = info?.thumburl || info?.url;
          const url = sanitizeDirectMediaUrl(rawUrl);
          const mime = info?.mime || '';
          if (!url || (mime !== 'image/jpeg' && mime !== 'image/webp')) return null;

          const width = Number(info?.width) || 0;
          const height = Number(info?.height) || 0;
          if (width < 700 || height < 450 || width < height * 0.95) return null;

          const cleanTitle = (page.title || '')
            .replace(/^File:/i, '')
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .trim();

          const metaDesc = stripHtml(info?.extmetadata?.ImageDescription?.value);
          const metaObj = stripHtml(info?.extmetadata?.ObjectName?.value);
          const metaCats = stripHtml(info?.extmetadata?.Categories?.value);

          if (
            !isQualityLandmarkImage({
              url,
              title: `${cleanTitle} ${metaObj}`,
              description: metaDesc,
              categories: metaCats,
              width,
              height,
              requireLandscape: true,
            })
          ) {
            return null;
          }

          const mediaKey = normalizeMediaUrlKey(url);
          if (!mediaKey || seenKeys.has(mediaKey)) return null;
          seenKeys.add(mediaKey);

          const fullUrl = sanitizeDirectMediaUrl(info?.url);

          return {
            id: String(page.pageid),
            title: cleanTitle,
            location: cleanQuery,
            url,
            fullUrl: fullUrl && fullUrl.length <= 1000 ? fullUrl : url,
            width,
            height,
            description: metaDesc,
            credit: stripHtml(info?.extmetadata?.Artist?.value) || 'Wikimedia Commons',
          };
        })
        .filter(Boolean)
        .slice(0, limit);
    } catch {
      return [];
    }
  },

  // Fetch curated landmark photos directly from a Wikipedia article's embedded images (immune to CirrusSearch rate limits)
  async getArticlePhotos(wikiTitle, limit = 12) {
    if (!wikiTitle || !String(wikiTitle).trim()) return [];
    try {
      const cleanTitle = String(wikiTitle).trim().replace(/_/g, ' ');
      const params = new URLSearchParams({
        action: 'query',
        titles: cleanTitle,
        generator: 'images',
        gimlimit: String(Math.min(Math.max(limit * 3, 24), 50)),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|dimensions|mime',
        iiurlwidth: '960',
        format: 'json',
        origin: '*',
      });

      const data = await fetchJson(`${ENWIKI_API}?${params.toString()}`, {
        ttlMs: 30 * 60 * 1000,
      });

      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const seenKeys = new Set();

      return pages
        .map((page) => {
          const info = page.imageinfo?.[0];
          const rawUrl = info?.thumburl || info?.url;
          const url = sanitizeDirectMediaUrl(rawUrl);
          const mime = info?.mime || '';
          if (!url || !url.includes('/thumb/') || (mime !== 'image/jpeg' && mime !== 'image/webp')) {
            return null;
          }

          const width = Number(info?.width) || 0;
          const height = Number(info?.height) || 0;
          if (width < 700 || height < 450 || width < height * 0.95) return null;

          const fileTitle = (page.title || '')
            .replace(/^File:/i, '')
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .trim();

          const metaDesc = stripHtml(info?.extmetadata?.ImageDescription?.value);
          const metaObj = stripHtml(info?.extmetadata?.ObjectName?.value);
          const metaCats = stripHtml(info?.extmetadata?.Categories?.value);

          if (
            !isQualityLandmarkImage({
              url,
              title: `${fileTitle} ${metaObj}`,
              description: metaDesc,
              categories: metaCats,
              width,
              height,
              requireLandscape: true,
            })
          ) {
            return null;
          }

          const mediaKey = normalizeMediaUrlKey(url);
          if (!mediaKey || seenKeys.has(mediaKey)) return null;
          seenKeys.add(mediaKey);

          const fullUrl = sanitizeDirectMediaUrl(info?.url);

          return {
            id: String(page.pageid),
            title: fileTitle,
            location: cleanTitle,
            url,
            fullUrl: fullUrl && fullUrl.length <= 1000 ? fullUrl : url,
            width,
            height,
            description: metaDesc,
            credit: stripHtml(info?.extmetadata?.Artist?.value) || 'Wikimedia Commons',
          };
        })
        .filter(Boolean)
        .slice(0, limit);
    } catch {
      return [];
    }
  },

  async getLandmarkAdditionalPhotos(landmark, count = 3, excludeUrls = '') {
    if (!landmark?.name) return [];

    const seenKeys = new Set();
    const excludeList = Array.isArray(excludeUrls)
      ? excludeUrls
      : excludeUrls instanceof Set
        ? Array.from(excludeUrls)
        : excludeUrls
          ? [excludeUrls]
          : [];

    for (const item of excludeList) {
      if (!item || typeof item !== 'string') continue;
      // Accept either raw URLs or pre-normalized media keys
      const key = /^https?:\/\//i.test(item) ? normalizeMediaUrlKey(item) : item.toLowerCase();
      if (key) seenKeys.add(key);
    }

    const unique = [];
    const appendPhotos = (photos) => {
      for (const photo of photos) {
        const cleanUrl = sanitizeDirectMediaUrl(photo?.url);
        if (!cleanUrl || cleanUrl.length > 1000) continue;
        const key = normalizeMediaUrlKey(cleanUrl);
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);
        unique.push(cleanUrl);
        if (unique.length >= count) return true;
      }
      return false;
    };

    // 1. Wikipedia article embedded landmark photos (direct DB query — never hits CirrusSearch busy errors)
    if (landmark.wiki) {
      const articlePhotos = await this.getArticlePhotos(landmark.wiki, Math.max(count + 6, 12));
      if (appendPhotos(articlePhotos)) return unique;
    }

    // 2. Wikimedia Commons CirrusSearch fallback for additional angles
    const queries = [
      `${landmark.name} ${landmark.city || landmark.country || ''} architecture landscape`,
      `${landmark.name} ${landmark.country || ''} panorama`,
      `${landmark.name} landmark`,
    ];

    for (const query of queries) {
      if (unique.length >= count) break;
      const photos = await this.searchTravelPhotos(query.trim(), Math.max(count + 6, 12));
      if (appendPhotos(photos)) break;
    }

    return unique;
  },

  async getLandmarkPhotoSet(landmark, { minCount = 3, targetCount = 4, globalUsedKeys = null } = {}) {
    const desired = Math.max(minCount, targetCount);
    const excludeList = globalUsedKeys ? Array.from(globalUsedKeys) : [];
    const selected = [];
    const localKeys = new Set(excludeList);

    const summary = landmark?.wiki ? await this.getPlaceSummary(landmark.wiki) : null;
    const summaryUrl = sanitizeDirectMediaUrl(summary?.thumbnail || '');
    if (
      summaryUrl &&
      isQualityLandmarkImage({
        url: summaryUrl,
        title: landmark?.name || summary?.title || '',
        width: summary?.width,
        height: summary?.height,
        requireLandscape: false,
      })
    ) {
      const key = normalizeMediaUrlKey(summaryUrl);
      if (key && !localKeys.has(key)) {
        localKeys.add(key);
        selected.push(summaryUrl);
      }
    }

    if (selected.length < desired) {
      const extras = await this.getLandmarkAdditionalPhotos(
        landmark,
        desired - selected.length,
        Array.from(localKeys)
      );
      for (const url of extras) {
        const key = normalizeMediaUrlKey(url);
        if (!key || localKeys.has(key)) continue;
        localKeys.add(key);
        selected.push(url);
        if (selected.length >= desired) break;
      }
    }

    if (globalUsedKeys instanceof Set) {
      for (const url of selected) {
        const key = normalizeMediaUrlKey(url);
        if (key) globalUsedKeys.add(key);
      }
    }

    return {
      summary,
      image: selected[0] || '',
      gallery: selected,
    };
  },

  async getDestinationPhoto(placeName) {
    if (!placeName) return null;

    // Prefer our curated iconic monument if the destination matches a known landmark/city/country
    const curated = findCuratedLandmark(placeName);
    if (curated) {
      const curatedSummary = await this.getPlaceSummary(curated.wiki);
      if (curatedSummary?.thumbnail) {
        return curatedSummary.thumbnail;
      }
    }

    const summary = await this.getPlaceSummary(placeName);
    if (summary?.thumbnail) {
      return summary.thumbnail;
    }

    const photos = await this.searchTravelPhotos(`${placeName} landmark architecture`, 4);
    return photos[0]?.url || null;
  },
};
