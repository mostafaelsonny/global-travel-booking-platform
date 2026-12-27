import { firestoreService } from '@core/firebase/firestore';
import { countriesApi } from './countriesApi';
import { wikiMediaApi, WORLD_LANDMARKS, isQualityLandmarkImage } from './wikiMediaApi';

export const VALID_CONTINENTS = [
  'Europe',
  'Asia',
  'Africa',
  'North America',
  'South America',
  'Oceania',
];

export const VALID_CATEGORIES = ['Cultural', 'Adventure', 'Beach', 'Luxury', 'Wellness'];

const CATEGORY_THEMES = {
  Cultural: {
    titles: ['Heritage & Architecture', 'Historic Grand Discovery', 'Cultural Masterpieces'],
    basePrice: 1899,
    step: 260,
    durationDays: [5, 6, 7],
    includes: (landmark) => [
      'Boutique 5-Star Heritage Hotel',
      'Private Airport Chauffeur Transfers',
      'Daily Gourmet Breakfast',
      `Skip-the-Line Guided ${landmark.name} Access`,
      `Curated ${landmark.city} Architectural Walking Tour`,
      '24/7 Local Concierge Support',
    ],
  },
  Adventure: {
    titles: ['Expedition & Panoramic Trails', 'Scenic Alpine & Canyon Quest', 'Explorer Journey'],
    basePrice: 2399,
    step: 310,
    durationDays: [6, 7, 8],
    includes: (landmark) => [
      'Premium Eco-Lodge & Mountain Hotel',
      'Private Regional & Airport Transfers',
      'Daily Breakfast & Trail Lunches',
      `Certified Expedition Guide at ${landmark.name}`,
      'All National Park & Monument Permits',
      'Small-Group Panoramic Excursion',
    ],
  },
  Beach: {
    titles: ['Coastal Sanctuary & Lagoon', 'Turquoise Horizon Escape', 'Island Retreat'],
    basePrice: 2599,
    step: 380,
    durationDays: [5, 6, 7],
    includes: (landmark) => [
      'Oceanfront 5-Star Resort Suite',
      'Private Boat & Airport Transfers',
      'Daily Coastal Breakfast & Sunset Dinner',
      `Private Excursion to ${landmark.name}`,
      'Snorkeling & Scenic Catamaran Cruise',
      'Dedicated Resort Host',
    ],
  },
  Luxury: {
    titles: ['Signature Luxury Collection', 'Private Concierge Escape', 'Grand Prestige Stay'],
    basePrice: 3299,
    step: 420,
    durationDays: [5, 6, 7],
    includes: (landmark) => [
      'Iconic 5-Star Palace or Landmark Suite',
      'Chauffeured Private Airport Transfers',
      'Daily Fine-Dining Breakfast',
      `Private After-Hours or VIP ${landmark.name} Experience`,
      `Curated Fine-Dining Tasting in ${landmark.city}`,
      'Dedicated 24/7 Luxury Concierge',
    ],
  },
  Wellness: {
    titles: ['Mindful Sanctuary & Retreat', 'Serenity & Nature Renewal', 'Holistic Escape'],
    basePrice: 2199,
    step: 290,
    durationDays: [6, 7, 8],
    includes: (landmark) => [
      'Tranquil Boutique Wellness Sanctuary',
      'Private Airport & Valley Transfers',
      'Daily Organic Breakfast & Herbal Tea Ritual',
      `Guided Sunrise Visit to ${landmark.name}`,
      'Signature Spa & Thermal Relaxation Session',
      'Mindful Nature Walk & Local Gastronomy',
    ],
  },
};

const COUNTRY_NAME_ALIASES = {
  usa: 'united states',
  uk: 'united kingdom',
  uae: 'united arab emirates',
  'czech republic': 'czechia',
};

export function toTourDocId(wikiTitle) {
  const slug = String(wikiTitle || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);

  return `live_${slug || 'tour'}`;
}

function clampString(value, maxLen) {
  return String(value || '').trim().slice(0, maxLen);
}

function buildItinerary(landmark, days, countryInfo) {
  const city = landmark.city || landmark.name;
  const countryName = countryInfo?.name || landmark.country;
  const templates = [
    `Day 1: Private arrival in ${city}, ${countryName} & boutique hotel check-in with welcome dinner`,
    `Day 2: Iconic sunrise guided exploration of ${landmark.name} with architectural commentary`,
    `Day 3: Historic quarters, artisan studios & regional culinary tasting in ${city}`,
    `Day 4: Panoramic scenic excursion & photography viewpoints around ${landmark.name}`,
    `Day 5: Leisure morning, local heritage market visit & sunset farewell experience`,
    `Day 6: Regional highland or coastal day discovery & signature dining in ${city}`,
    `Day 7: Cultural immersion workshop & private evening promenade`,
    `Day 8: Relaxed breakfast & private airport departure transfer`,
  ];

  const selected = templates.slice(0, Math.max(4, days - 1));
  selected.push(`Day ${days}: Morning leisure in ${city} & private airport departure transfer`);
  return selected;
}

function buildDescription(landmark, summary, countryInfo) {
  const parts = [];
  if (summary?.extract) {
    parts.push(summary.extract.trim());
  } else if (summary?.description) {
    parts.push(`${landmark.name} — ${summary.description.trim()}.`);
  } else {
    parts.push(
      `Experience the architectural and natural grandeur of ${landmark.name} in ${landmark.location} on a curated small-group journey.`
    );
  }

  if (countryInfo) {
    const facts = [];
    if (countryInfo.capital && countryInfo.capital !== 'N/A') {
      facts.push(`Capital: ${countryInfo.capital}`);
    }
    if (countryInfo.currencyCode) {
      facts.push(`Currency: ${countryInfo.currencyCode}`);
    }
    if (Array.isArray(countryInfo.languages) && countryInfo.languages.length > 0) {
      facts.push(`Languages: ${countryInfo.languages.slice(0, 2).join(', ')}`);
    }
    if (facts.length > 0) {
      parts.push(`Destination snapshot (${countryInfo.name}): ${facts.join(' · ')}.`);
    }
  }

  return clampString(parts.join(' '), 4800);
}

export function buildTourDocument(landmark, { summary = null, countryInfo = null, galleryUrls = [], index = 0 } = {}) {
  const continent = VALID_CONTINENTS.includes(landmark.continent) ? landmark.continent : 'Europe';
  const category = VALID_CATEGORIES.includes(landmark.category) ? landmark.category : 'Cultural';
  const theme = CATEGORY_THEMES[category] || CATEGORY_THEMES.Cultural;

  const titleVariant = theme.titles[index % theme.titles.length];
  const days = theme.durationDays[index % theme.durationDays.length];
  const price = Math.round(theme.basePrice + (index % 5) * theme.step);
  const hasDiscount = index % 3 !== 2;
  const discountDelta = Math.round(price * (0.12 + (index % 3) * 0.03));
  const afterDiscount = hasDiscount && price - discountDelta > 0 ? price - discountDelta : null;

  const totalSeats = 18 + (index % 5) * 4; // 18..34 integer
  const seatsLeft = Math.max(4, Math.min(totalSeats, totalSeats - ((index % 4) * 2 + 2)));

  const rating = Number((4.6 + (index % 5) * 0.1).toFixed(1));
  const reviews = 48 + ((index * 19) % 210);

  const primaryImage =
    summary?.thumbnail && summary.thumbnail.length <= 1000
      ? summary.thumbnail
      : galleryUrls[0] || '';

  const cleanGallery = [];
  const seen = new Set(primaryImage ? [primaryImage] : []);
  const candidateUrls = [
    ...(Array.isArray(galleryUrls) ? galleryUrls : []),
    summary?.originalImage,
  ];

  for (const url of candidateUrls) {
    if (!url || typeof url !== 'string' || url.length > 1000 || seen.has(url)) continue;
    if (!isQualityLandmarkImage({ url, title: landmark.name, requireLandscape: false })) continue;
    seen.add(url);
    cleanGallery.push(url);
    if (cleanGallery.length >= 3) break;
  }

  return {
    title: clampString(`${landmark.name}: ${titleVariant}`, 200),
    location: clampString(landmark.location || `${landmark.city}, ${landmark.country}`, 200),
    country: clampString(countryInfo?.name || landmark.country, 120),
    city: clampString(landmark.city || landmark.name, 120),
    continent,
    category,
    price,
    afterDiscount,
    duration: clampString(`${days} Days / ${days - 1} Nights`, 100),
    description: buildDescription(landmark, summary, countryInfo),
    image: clampString(primaryImage, 1000),
    rating: Math.min(5, Math.max(0, rating)),
    reviews: Math.trunc(Math.max(0, reviews)),
    seatsLeft: Math.trunc(seatsLeft),
    totalSeats: Math.trunc(totalSeats),
    featured: Boolean(landmark.featured),
    includes: theme.includes(landmark).slice(0, 50),
    itinerary: buildItinerary(landmark, days, countryInfo).slice(0, 50),
    gallery: cleanGallery.slice(0, 30),
  };
}

export function validateFirestoreTourPayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') return { valid: false, errors: ['payload'] };
  if (!payload.title || payload.title.length > 200) errors.push('title');
  if (!payload.location || payload.location.length > 200) errors.push('location');
  if (!payload.country || payload.country.length > 120) errors.push('country');
  if (!VALID_CONTINENTS.includes(payload.continent)) errors.push('continent');
  if (!VALID_CATEGORIES.includes(payload.category)) errors.push('category');
  if (typeof payload.price !== 'number' || payload.price <= 0 || payload.price > 1000000) {
    errors.push('price');
  }
  if (
    payload.afterDiscount !== null &&
    (typeof payload.afterDiscount !== 'number' ||
      payload.afterDiscount <= 0 ||
      payload.afterDiscount >= payload.price)
  ) {
    errors.push('afterDiscount');
  }
  if (!Number.isInteger(payload.totalSeats) || payload.totalSeats < 1 || payload.totalSeats > 10000) {
    errors.push('totalSeats');
  }
  if (
    !Number.isInteger(payload.seatsLeft) ||
    payload.seatsLeft < 0 ||
    payload.seatsLeft > payload.totalSeats
  ) {
    errors.push('seatsLeft');
  }
  if (
    payload.image &&
    (payload.image.length > 1000 || !/^https?:\/\//i.test(payload.image))
  ) {
    errors.push('image');
  }
  if (!Number.isInteger(payload.reviews) || payload.reviews < 0) errors.push('reviews');
  if (typeof payload.rating !== 'number' || payload.rating < 0 || payload.rating > 5) {
    errors.push('rating');
  }

  return { valid: errors.length === 0, errors };
}

function buildCountryLookup(countries) {
  const map = new Map();
  for (const c of countries) {
    if (c?.name) map.set(c.name.toLowerCase(), c);
    if (c?.officialName) map.set(c.officialName.toLowerCase(), c);
  }
  return map;
}

async function resolveCountryInfo(countryName, countryMap) {
  if (!countryName) return null;
  const key = countryName.trim().toLowerCase();
  const alias = COUNTRY_NAME_ALIASES[key] || key;
  if (countryMap.has(alias)) return countryMap.get(alias);
  if (countryMap.has(key)) return countryMap.get(key);

  const fetched = await countriesApi.getCountryByName(countryName);
  if (fetched) {
    countryMap.set(key, fetched);
  }
  return fetched;
}

/**
 * Syncs 55+ live iconic landmark tours from Wikipedia REST API + Wikimedia Commons + REST Countries
 * directly into Firestore `tours` collection using schema-validated payloads.
 */
export async function syncLiveToursCatalog({
  onProgress,
  limit,
  includeExtraGallery = true,
  batchSize = 5,
} = {}) {
  const targets =
    Number.isFinite(limit) && limit > 0 ? WORLD_LANDMARKS.slice(0, limit) : WORLD_LANDMARKS;

  let countryMap = new Map();
  try {
    const allCountries = await countriesApi.getAllCountries();
    countryMap = buildCountryLookup(allCountries);
  } catch {
    // Continue gracefully with per-country fallback lookup
  }

  let completed = 0;
  let synced = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];

  for (let start = 0; start < targets.length; start += batchSize) {
    const chunk = targets.slice(start, start + batchSize);

    await Promise.all(
      chunk.map(async (landmark, offset) => {
        const index = start + offset;
        try {
          const [summary, countryInfo] = await Promise.all([
            wikiMediaApi.getPlaceSummary(landmark.wiki),
            resolveCountryInfo(landmark.country, countryMap),
          ]);

          let galleryUrls = [];
          if (includeExtraGallery || !summary?.thumbnail) {
            galleryUrls = await wikiMediaApi.getLandmarkAdditionalPhotos(
              landmark,
              summary?.thumbnail ? 2 : 3,
              summary?.thumbnail || ''
            );
          }

          const payload = buildTourDocument(landmark, {
            summary,
            countryInfo,
            galleryUrls,
            index,
          });

          if (!payload.image) {
            skipped++;
            return;
          }

          const check = validateFirestoreTourPayload(payload);
          if (!check.valid) {
            failed++;
            errors.push(`${landmark.name}: invalid schema (${check.errors.join(', ')})`);
            return;
          }

          const docId = toTourDocId(landmark.wiki);
          await firestoreService.addWithId('tours', docId, payload);
          synced++;
        } catch (err) {
          failed++;
          errors.push(`${landmark.name}: ${err?.message || 'Sync error'}`);
        } finally {
          completed++;
          if (typeof onProgress === 'function') {
            onProgress({
              completed,
              total: targets.length,
              synced,
              skipped,
              failed,
              currentTitle: landmark.name,
            });
          }
        }
      })
    );
  }

  if (synced === 0 && errors.length > 0) {
    throw new Error(`Catalog sync failed: ${errors[0]}`, { cause: new Error(errors.join('; ')) });
  }

  return {
    total: targets.length,
    synced,
    skipped,
    failed,
    errors,
  };
}
