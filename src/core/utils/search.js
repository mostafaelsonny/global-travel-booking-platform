import { getEffectiveUnitPrice } from './pricing.js';

const COUNTRY_ALIAS_GROUPS = [
  ['czechia', 'czech republic'],
  ['united states', 'united states of america', 'usa', 'us'],
  ['united arab emirates', 'uae'],
  ['united kingdom', 'uk', 'great britain', 'britain', 'england', 'scotland'],
  ['south korea', 'republic of korea', 'korea'],
  ['french polynesia', 'tahiti', 'bora bora'],
  ['turkey', 'türkiye', 'turkiye'],
];

const ALIAS_LOOKUP = new Map();
for (const group of COUNTRY_ALIAS_GROUPS) {
  for (const term of group) {
    ALIAS_LOOKUP.set(term, group);
  }
}

export function getLocationSearchTerms(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [];
  return ALIAS_LOOKUP.get(q) || [q];
}

export function getCanonicalCountryKey(rawCountry) {
  const q = String(rawCountry || '').trim().toLowerCase();
  if (!q) return '';
  const group = ALIAS_LOOKUP.get(q);
  return group ? group[0] : q;
}

// Map broad region names (like REST Countries "Americas") to match both North & South America
function matchesContinent(tourContinent, filterContinent) {
  if (!filterContinent || filterContinent === 'All') return true;
  const tc = (tourContinent || '').toLowerCase();
  const fc = filterContinent.toLowerCase();
  if (fc === 'americas') {
    return tc.includes('america');
  }
  return tc === fc || tc.includes(fc);
}

export function toBroadContinent(continent) {
  const c = String(continent || '').trim();
  if (!c) return 'Other';
  if (c.toLowerCase().includes('america')) return 'Americas';
  return c;
}

/**
 * Builds "Top Destinations" strictly from live bookable tours enriched with
 * real country metadata (flag, capital, currencyCode) so every destination card
 * is guaranteed to return >= 1 live tour when clicked.
 */
export function buildTopDestinations(tours = [], countries = [], activeContinent = 'All', limit = 8) {
  if (!Array.isArray(tours) || tours.length === 0) return [];

  const countryByKey = new Map();
  if (Array.isArray(countries)) {
    for (const c of countries) {
      const key = getCanonicalCountryKey(c?.name);
      if (key && !countryByKey.has(key)) countryByKey.set(key, c);
      const officialKey = getCanonicalCountryKey(c?.officialName);
      if (officialKey && !countryByKey.has(officialKey)) countryByKey.set(officialKey, c);
    }
  }

  const grouped = new Map();

  for (const tour of tours) {
    if (!tour || !matchesContinent(tour.continent, activeContinent)) continue;
    const rawCountry = String(tour.country || '').trim();
    if (!rawCountry) continue;

    const key = getCanonicalCountryKey(rawCountry);
    if (!key) continue;

    const meta = countryByKey.get(key) || null;
    const existing = grouped.get(key);
    const tourRating = Number(tour.rating) || 4.7;
    const tourReviews = Number(tour.reviews) || 0;
    const isFeatured = Boolean(tour.featured);

    if (!existing) {
      grouped.set(key, {
        id: meta?.code || key,
        name: meta?.name || rawCountry,
        searchQuery: rawCountry,
        capital:
          meta?.capital && meta.capital !== 'N/A'
            ? meta.capital
            : String(tour.city || tour.location || rawCountry).split(',')[0].trim(),
        continent: toBroadContinent(tour.continent || meta?.continent),
        currencyCode: meta?.currencyCode || 'USD',
        flag: meta?.flag || '',
        flagAlt: meta?.flagAlt || `${meta?.name || rawCountry} flag`,
        image: tour.image || '',
        fallbackQuery: tour.city || rawCountry,
        tourCount: 1,
        featuredCount: isFeatured ? 1 : 0,
        ratingSum: tourRating,
        reviewsSum: tourReviews,
      });
    } else {
      existing.tourCount += 1;
      if (isFeatured) existing.featuredCount += 1;
      existing.ratingSum += tourRating;
      existing.reviewsSum += tourReviews;
      if ((!existing.image && tour.image) || (isFeatured && tour.image && existing.featuredCount === 1)) {
        existing.image = tour.image;
      }
    }
  }

  return [...grouped.values()]
    .map((dest) => ({
      ...dest,
      avgRating: Number((dest.ratingSum / dest.tourCount).toFixed(2)),
    }))
    .sort((a, b) => {
      if (b.tourCount !== a.tourCount) return b.tourCount - a.tourCount;
      if (b.featuredCount !== a.featuredCount) return b.featuredCount - a.featuredCount;
      if (b.reviewsSum !== a.reviewsSum) return b.reviewsSum - a.reviewsSum;
      return b.avgRating - a.avgRating;
    })
    .slice(0, limit);
}

export function filterAndSortTours(tours = [], filters = {}) {
  let result = Array.isArray(tours) ? [...tours] : [];

  if (filters.location && filters.location.trim()) {
    const terms = getLocationSearchTerms(filters.location);
    result = result.filter((t) => {
      const haystacks = [
        t.title?.toLowerCase() || '',
        t.location?.toLowerCase() || '',
        t.country?.toLowerCase() || '',
        t.city?.toLowerCase() || '',
        t.continent?.toLowerCase() || '',
      ];
      return terms.some((term) => haystacks.some((h) => h.includes(term)));
    });
  }

  if (filters.continent && filters.continent !== 'All') {
    result = result.filter((t) => matchesContinent(t.continent, filters.continent));
  }

  if (filters.category && filters.category !== 'All') {
    result = result.filter((t) => t.category?.toLowerCase() === filters.category.toLowerCase());
  }

  if (filters.minPrice !== undefined && filters.minPrice !== '' && Number(filters.minPrice) > 0) {
    const min = Number(filters.minPrice);
    result = result.filter((t) => getEffectiveUnitPrice(t) >= min);
  }

  if (filters.maxPrice !== undefined && filters.maxPrice !== '' && Number(filters.maxPrice) > 0) {
    const max = Number(filters.maxPrice);
    result = result.filter((t) => getEffectiveUnitPrice(t) <= max);
  }

  if (filters.onlyAvailable || (filters.checkIn && filters.checkOut)) {
    result = result.filter((t) => Number(t.seatsLeft) > 0);
  }

  if (filters.rating && Number(filters.rating) > 0) {
    result = result.filter((t) => (Number(t.rating) || 0) >= Number(filters.rating));
  }

  switch (filters.sortBy) {
    case 'price-low':
      result.sort((a, b) => getEffectiveUnitPrice(a) - getEffectiveUnitPrice(b));
      break;
    case 'price-high':
      result.sort((a, b) => getEffectiveUnitPrice(b) - getEffectiveUnitPrice(a));
      break;
    case 'rating':
      result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
      break;
    case 'popular':
      result.sort((a, b) => (Number(b.reviews) || 0) - (Number(a.reviews) || 0));
      break;
    default:
      break;
  }

  return result;
}
