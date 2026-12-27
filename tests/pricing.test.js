import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPrice,
  getEffectiveUnitPrice,
  getDiscountPercent,
  validateTourInput,
  TAX_RATE,
  SERVICE_FEE,
} from '../src/core/utils/pricing.js';

describe('Pricing & Booking Math', () => {
  it('uses afterDiscount when valid and lower than base price', () => {
    const tour = { price: 2000, afterDiscount: 1500 };
    assert.equal(getEffectiveUnitPrice(tour), 1500);
    assert.equal(getDiscountPercent(tour), 25);
  });

  it('ignores invalid afterDiscount (0 or >= price)', () => {
    assert.equal(getEffectiveUnitPrice({ price: 2000, afterDiscount: 0 }), 2000);
    assert.equal(getEffectiveUnitPrice({ price: 2000, afterDiscount: 2500 }), 2000);
    assert.equal(getDiscountPercent({ price: 2000, afterDiscount: 2500 }), 0);
  });

  it('calculates subtotal, tax, service fee, total, and savings accurately', () => {
    const tour = { price: 2000, afterDiscount: 1500 };
    const result = calculateBookingPrice(tour, 2);

    assert.equal(result.basePrice, 1500);
    assert.equal(result.subtotal, 3000);
    assert.equal(result.tax, 3000 * TAX_RATE);
    assert.equal(result.serviceFee, SERVICE_FEE);
    assert.equal(result.total, 3389.99);
    assert.equal(result.savings, 1000);
    assert.equal(result.guests, 2);
  });

  it('clamps guests to at least 1', () => {
    const result = calculateBookingPrice({ price: 1000 }, 0);
    assert.equal(result.guests, 1);
    assert.equal(result.subtotal, 1000);
  });

  it('validates tour creation input properly', () => {
    const good = validateTourInput({
      title: 'Paris Escape',
      location: 'Paris, France',
      country: 'France',
      price: 2000,
      afterDiscount: 1500,
      totalSeats: 20,
      seatsLeft: 12,
    });
    assert.equal(good.valid, true);

    const bad = validateTourInput({
      title: '',
      location: 'Paris',
      country: 'France',
      price: 1000,
      afterDiscount: 1200,
      totalSeats: 10,
      seatsLeft: 15,
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.includes('title'));
    assert.ok(bad.errors.includes('afterDiscount'));
    assert.ok(bad.errors.includes('seatsLeft'));
  });
});
