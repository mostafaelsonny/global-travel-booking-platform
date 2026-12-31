import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildTopDestinations, filterAndSortTours } from '../src/core/utils/search.js';

const MOCK_COUNTRIES = [
  { id: 'NG', code: 'NG', name: 'Nigeria', capital: 'Abuja', continent: 'Africa', currencyCode: 'NGN', flag: 'https://flagcdn.com/ng.svg' },
  { id: 'PK', code: 'PK', name: 'Pakistan', capital: 'Islamabad', continent: 'Asia', currencyCode: 'PKR', flag: 'https://flagcdn.com/pk.svg' },
  { id: 'IT', code: 'IT', name: 'Italy', capital: 'Rome', continent: 'Europe', currencyCode: 'EUR', flag: 'https://flagcdn.com/it.svg' },
  { id: 'EG', code: 'EG', name: 'Egypt', capital: 'Cairo', continent: 'Africa', currencyCode: 'EGP', flag: 'https://flagcdn.com/eg.svg' },
  { id: 'CZ', code: 'CZ', name: 'Czechia', capital: 'Prague', continent: 'Europe', currencyCode: 'CZK', flag: 'https://flagcdn.com/cz.svg' },
  { id: 'US', code: 'US', name: 'United States', capital: 'Washington, D.C.', continent: 'Americas', currencyCode: 'USD', flag: 'https://flagcdn.com/us.svg' },
  { id: 'AE', code: 'AE', name: 'United Arab Emirates', capital: 'Abu Dhabi', continent: 'Asia', currencyCode: 'AED', flag: 'https://flagcdn.com/ae.svg' },
];

const MOCK_TOURS = [
  { id: '1', title: 'Colosseum Discovery', country: 'Italy', city: 'Rome', location: 'Rome, Italy', continent: 'Europe', image: 'https://thumb.wikimedia.org/a/500px-a.jpg', rating: 4.9, reviews: 120, featured: true, price: 1500, seatsLeft: 10 },
  { id: '2', title: 'Venice Grand Canal', country: 'Italy', city: 'Venice', location: 'Venice, Italy', continent: 'Europe', image: 'https://thumb.wikimedia.org/b/500px-b.jpg', rating: 4.8, reviews: 95, featured: false, price: 1800, seatsLeft: 8 },
  { id: '3', title: 'Great Pyramid of Giza', country: 'Egypt', city: 'Giza', location: 'Giza, Egypt', continent: 'Africa', image: 'https://thumb.wikimedia.org/c/500px-c.jpg', rating: 4.9, reviews: 210, featured: true, price: 1200, seatsLeft: 12 },
  { id: '4', title: 'Charles Bridge Prague', country: 'Czechia', city: 'Prague', location: 'Prague, Czech Republic', continent: 'Europe', image: 'https://thumb.wikimedia.org/d/500px-d.jpg', rating: 4.8, reviews: 80, featured: false, price: 1400, seatsLeft: 14 },
  { id: '5', title: 'Grand Canyon Trek', country: 'United States', city: 'Arizona', location: 'Arizona, USA', continent: 'North America', image: 'https://thumb.wikimedia.org/e/500px-e.jpg', rating: 4.7, reviews: 60, featured: false, price: 2100, seatsLeft: 6 },
  { id: '6', title: 'Burj Khalifa Stay', country: 'United Arab Emirates', city: 'Dubai', location: 'Dubai, UAE', continent: 'Asia', image: 'https://thumb.wikimedia.org/f/500px-f.jpg', rating: 4.9, reviews: 140, featured: true, price: 2900, seatsLeft: 9 },
];

describe('Top Destinations & Country Alias Linking', () => {
  it('excludes countries with zero live tours and enriches bookable destinations with flags & tour counts', () => {
    const top = buildTopDestinations(MOCK_TOURS, MOCK_COUNTRIES, 'All', 8);
    const names = top.map((d) => d.name);

    assert.ok(!names.includes('Nigeria'));
    assert.ok(!names.includes('Pakistan'));
    assert.equal(top[0].name, 'Italy');
    assert.equal(top[0].tourCount, 2);
    assert.equal(top[0].flag, 'https://flagcdn.com/it.svg');
    assert.equal(top[0].currencyCode, 'EUR');
    assert.equal(top[0].image, 'https://thumb.wikimedia.org/a/500px-a.jpg');
  });

  it('guarantees every Top Destination card returns >= 1 tour in filterAndSortTours across all continent tabs', () => {
    for (const tab of ['All', 'Europe', 'Asia', 'Africa', 'Americas']) {
      const dests = buildTopDestinations(MOCK_TOURS, MOCK_COUNTRIES, tab, 8);
      assert.ok(dests.length > 0, `Expected destinations for continent ${tab}`);
      for (const dest of dests) {
        const matches = filterAndSortTours(MOCK_TOURS, { location: dest.searchQuery });
        assert.ok(
          matches.length >= dest.tourCount && matches.length >= 1,
          `Destination ${dest.name} (${dest.searchQuery}) returned 0 tours`
        );
      }
    }
  });

  it('matches country aliases (Czech Republic <-> Czechia, USA <-> United States, UAE <-> United Arab Emirates)', () => {
    assert.equal(filterAndSortTours(MOCK_TOURS, { location: 'Czech Republic' }).length, 1);
    assert.equal(filterAndSortTours(MOCK_TOURS, { location: 'Czechia' }).length, 1);
    assert.equal(filterAndSortTours(MOCK_TOURS, { location: 'USA' }).length, 1);
    assert.equal(filterAndSortTours(MOCK_TOURS, { location: 'UAE' }).length, 1);
  });
});
