import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortTours } from '../src/core/utils/search.js';

const sampleTours = [
  {
    id: '1',
    title: 'Paris Escape',
    location: 'Paris, France',
    country: 'France',
    city: 'Paris',
    continent: 'Europe',
    category: 'Cultural',
    price: 2400,
    afterDiscount: 1800,
    rating: 4.9,
    reviews: 300,
    seatsLeft: 10,
  },
  {
    id: '2',
    title: 'Tokyo Neon',
    location: 'Tokyo, Japan',
    country: 'Japan',
    city: 'Tokyo',
    continent: 'Asia',
    category: 'Adventure',
    price: 3200,
    afterDiscount: 0,
    rating: 4.7,
    reviews: 500,
    seatsLeft: 0,
  },
  {
    id: '3',
    title: 'Rio Carnival',
    location: 'Rio, Brazil',
    country: 'Brazil',
    city: 'Rio',
    continent: 'South America',
    category: 'Cultural',
    price: 2100,
    afterDiscount: 1900,
    rating: 4.6,
    reviews: 120,
    seatsLeft: 5,
  },
];

describe('Tour Search & Filtering Engine', () => {
  it('filters by location text across title, city, and country', () => {
    const res = filterAndSortTours(sampleTours, { location: 'japan' });
    assert.equal(res.length, 1);
    assert.equal(res[0].id, '2');
  });

  it('matches broad continent Americas to South America', () => {
    const res = filterAndSortTours(sampleTours, { continent: 'Americas' });
    assert.equal(res.length, 1);
    assert.equal(res[0].id, '3');
  });

  it('filters by minPrice and maxPrice using effective discounted price', () => {
    const res = filterAndSortTours(sampleTours, { minPrice: 1700, maxPrice: 2000 });
    assert.deepEqual(
      res.map((t) => t.id),
      ['1', '3']
    );
  });

  it('excludes sold-out tours when dates or onlyAvailable are provided', () => {
    const res = filterAndSortTours(sampleTours, {
      checkIn: '2026-07-01',
      checkOut: '2026-07-10',
    });
    assert.equal(res.length, 2);
    assert.ok(res.every((t) => t.seatsLeft > 0));
  });

  it('sorts by price-low, price-high, rating, and popular', () => {
    assert.deepEqual(
      filterAndSortTours(sampleTours, { sortBy: 'price-low' }).map((t) => t.id),
      ['1', '3', '2']
    );
    assert.deepEqual(
      filterAndSortTours(sampleTours, { sortBy: 'price-high' }).map((t) => t.id),
      ['2', '3', '1']
    );
    assert.deepEqual(
      filterAndSortTours(sampleTours, { sortBy: 'rating' }).map((t) => t.id),
      ['1', '2', '3']
    );
    assert.deepEqual(
      filterAndSortTours(sampleTours, { sortBy: 'popular' }).map((t) => t.id),
      ['2', '1', '3']
    );
  });
});
