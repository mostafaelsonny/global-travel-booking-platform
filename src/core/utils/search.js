import { getEffectiveUnitPrice } from './pricing.js';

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

export function filterAndSortTours(tours = [], filters = {}) {
  let result = Array.isArray(tours) ? [...tours] : [];

  if (filters.location && filters.location.trim()) {
    const q = filters.location.trim().toLowerCase();
    result = result.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.location?.toLowerCase().includes(q) ||
        t.country?.toLowerCase().includes(q) ||
        t.city?.toLowerCase().includes(q) ||
        t.continent?.toLowerCase().includes(q)
    );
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
