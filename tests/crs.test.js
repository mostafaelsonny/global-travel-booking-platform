import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKAGE_TIERS,
  TOUR_ADDONS,
  TAX_RATE,
  SERVICE_FEE,
  normalizeGuestBreakdown,
  calculateBookingPrice,
  calculateDetailedBookingPrice,
} from '../src/core/utils/pricing.js';
import {
  CANCELLATION_POLICIES,
  getTourCancellationPolicy,
  calculateCancellationRefund,
} from '../src/core/utils/cancellationPolicy.js';
import {
  generateCheckInToken,
  buildQrPayload,
  parseQrPayload,
  generateQrDataUrl,
} from '../src/core/utils/qrCode.js';
import { buildBookingIcsContent } from '../src/core/utils/calendarExport.js';
import {
  canDownloadBookingPdf,
  generateBookingPdf,
  generateTaxInvoicePdf,
} from '../src/core/utils/pdfTicket.js';

describe('Enterprise CRS Tiered Pricing, Add-Ons & Promos', () => {
  const sampleTour = { price: 2000, afterDiscount: 1500, category: 'Luxury' };

  it('matches legacy calculateBookingPrice identically for standard single-tier bookings', () => {
    const legacy = calculateBookingPrice(sampleTour, 2);
    const detailed = calculateDetailedBookingPrice({ tour: sampleTour, guests: 2 });

    assert.equal(detailed.basePrice, legacy.basePrice);
    assert.equal(detailed.subtotal, legacy.subtotal);
    assert.equal(detailed.tax, legacy.tax);
    assert.equal(detailed.serviceFee, legacy.serviceFee);
    assert.equal(detailed.total, legacy.total);
    assert.equal(detailed.savings, legacy.savings);
    assert.equal(detailed.guests, legacy.guests);
  });

  it('applies departure priceMultiplier, packageTier multiplier, and child/infant rates accurately', () => {
    assert.equal(PACKAGE_TIERS.standard.multiplier, 1.0);
    assert.equal(PACKAGE_TIERS.deluxe.multiplier, 1.28);
    assert.equal(PACKAGE_TIERS.private.multiplier, 1.65);

    // Effective tour unit = 1500 * departure 1.1 * deluxe 1.28 = 2112
    // Child unit = 2112 * 0.7 = 1478.40; Infant = 0
    const result = calculateDetailedBookingPrice({
      tour: sampleTour,
      departure: { priceMultiplier: 1.1 },
      packageTier: 'deluxe',
      guestBreakdown: { adults: 2, children: 1, infants: 1 },
    });

    assert.equal(result.basePrice, 2112);
    assert.equal(result.childUnitPrice, 1478.4);
    assert.equal(result.guests, 3); // seated = adults + children
    assert.equal(result.totalTravelers, 4); // adults + children + infants
    assert.equal(result.adultsSubtotal, 4224);
    assert.equal(result.childrenSubtotal, 1478.4);
    assert.equal(result.fareSubtotal, 5702.4);
    assert.equal(result.subtotal, 5702.4);
  });

  it('calculates flat and per_traveler add-ons and deduplicates add-on IDs', () => {
    assert.ok(TOUR_ADDONS.length >= 4);

    // 2 seated travelers (1 adult, 1 child, 1 infant)
    // vip_transfer: $65 flat; travel_insurance: $35 * 2 = $70; photo_pack: $95 flat; fast_track: $45 * 2 = $90
    // Total addOns = 65 + 70 + 95 + 90 = 320
    const result = calculateDetailedBookingPrice({
      tour: { price: 1000 },
      guestBreakdown: { adults: 1, children: 1, infants: 1 },
      selectedAddOnIds: ['vip_transfer', 'vip_transfer', 'travel_insurance', 'photo_pack', 'fast_track', 'unknown_id'],
    });

    assert.equal(result.addOns.length, 4);
    assert.equal(result.addOnsTotal, 320);
    assert.equal(result.fareSubtotal, 1700); // 1000 + 700
    assert.equal(result.subtotal, 2020);
  });

  it('applies percent and fixed promo codes while respecting minOrderUsd', () => {
    const pctResult = calculateDetailedBookingPrice({
      tour: { price: 1000 },
      guests: 2,
      promo: { code: 'WELCOME10', type: 'percent', value: 10, minOrderUsd: 500, active: true },
    });
    assert.equal(pctResult.subtotal, 2000);
    assert.equal(pctResult.promoDiscount, 200);
    assert.equal(pctResult.subtotalAfterPromo, 1800);
    assert.equal(pctResult.tax, Math.round(1800 * TAX_RATE * 100) / 100);
    assert.equal(pctResult.total, Math.round((1800 + 216 + SERVICE_FEE) * 100) / 100);
    assert.equal(pctResult.promoCode, 'WELCOME10');

    // Below minOrderUsd -> zero promo discount
    const blockedResult = calculateDetailedBookingPrice({
      tour: { price: 400 },
      guests: 1,
      promo: { code: 'VIP250', type: 'fixed', value: 250, minOrderUsd: 3500, active: true },
    });
    assert.equal(blockedResult.promoDiscount, 0);
    assert.equal(blockedResult.promoCode, null);

    // Fixed promo above minOrderUsd
    const fixedResult = calculateDetailedBookingPrice({
      tour: { price: 2000 },
      guests: 2,
      promo: { code: 'VIP250', type: 'fixed', value: 250, minOrderUsd: 3500, active: true },
    });
    assert.equal(fixedResult.promoDiscount, 250);
    assert.equal(fixedResult.subtotalAfterPromo, 3750);
  });

  it('clamps guest breakdowns cleanly between 1 and 50 travelers', () => {
    const minClamped = normalizeGuestBreakdown({ adults: 0, children: 0, infants: 0 });
    assert.equal(minClamped.seatedGuests, 1);
    assert.equal(minClamped.adults, 1);

    const maxClamped = normalizeGuestBreakdown({ adults: 40, children: 20, infants: 10 });
    assert.equal(maxClamped.seatedGuests, 50);
    assert.equal(maxClamped.totalTravelers, 50);
  });
});

describe('Cancellation Policy Engine', () => {
  const fixedNow = new Date('2026-08-01T12:00:00.000Z');

  it('resolves default tour cancellation policies by category or explicit field', () => {
    assert.equal(getTourCancellationPolicy({ category: 'Cultural' }).id, 'flexible');
    assert.equal(getTourCancellationPolicy({ category: 'Wellness' }).id, 'flexible');
    assert.equal(getTourCancellationPolicy({ category: 'Luxury' }).id, 'moderate');
    assert.equal(getTourCancellationPolicy({ category: 'Beach' }).id, 'moderate');
    assert.equal(getTourCancellationPolicy({ category: 'Adventure' }).id, 'moderate');
    assert.equal(getTourCancellationPolicy({ category: 'Cultural', cancellationPolicy: 'strict' }).id, 'strict');
    assert.ok(CANCELLATION_POLICIES.flexible && CANCELLATION_POLICIES.moderate && CANCELLATION_POLICIES.strict);
  });

  it('computes Flexible policy refunds across 72h+, 24h-72h, and <24h windows', () => {
    const full = calculateCancellationRefund({
      checkIn: '2026-08-05T12:00:00.000Z', // 96h away
      totalPaid: 2000,
      policyType: 'flexible',
      now: fixedNow,
    });
    assert.equal(full.refundPercent, 100);
    assert.equal(full.refundAmount, 2000);
    assert.equal(full.penaltyAmount, 0);
    assert.ok(full.freeCancelDeadlineIso);

    const partial = calculateCancellationRefund({
      checkIn: '2026-08-03T12:00:00.000Z', // 48h away
      totalPaid: 2000,
      policyType: 'flexible',
      now: fixedNow,
    });
    assert.equal(partial.refundPercent, 50);
    assert.equal(partial.refundAmount, 1000);
    assert.equal(partial.penaltyAmount, 1000);

    const none = calculateCancellationRefund({
      checkIn: '2026-08-02T00:00:00.000Z', // 12h away
      totalPaid: 2000,
      policyType: 'flexible',
      now: fixedNow,
    });
    assert.equal(none.refundPercent, 0);
    assert.equal(none.refundAmount, 0);
    assert.equal(none.penaltyAmount, 2000);
  });

  it('computes Moderate policy refunds across 7d+, 72h-7d, and <72h windows', () => {
    const full = calculateCancellationRefund({
      checkIn: '2026-08-12T12:00:00.000Z', // 11 days
      totalPaid: 3000,
      policyType: 'moderate',
      now: fixedNow,
    });
    assert.equal(full.refundPercent, 100);
    assert.equal(full.refundAmount, 3000);

    const partial = calculateCancellationRefund({
      checkIn: '2026-08-05T12:00:00.000Z', // 96h
      totalPaid: 3000,
      policyType: 'moderate',
      now: fixedNow,
    });
    assert.equal(partial.refundPercent, 50);
    assert.equal(partial.refundAmount, 1500);

    const none = calculateCancellationRefund({
      checkIn: '2026-08-03T12:00:00.000Z', // 48h
      totalPaid: 3000,
      policyType: 'moderate',
      now: fixedNow,
    });
    assert.equal(none.refundPercent, 0);
    assert.equal(none.refundAmount, 0);
    assert.equal(none.penaltyAmount, 3000);
  });

  it('computes Strict policy refunds across 14d+ and <14d windows', () => {
    const partial = calculateCancellationRefund({
      checkIn: '2026-08-20T12:00:00.000Z', // 19 days
      totalPaid: 4000,
      policyType: 'strict',
      now: fixedNow,
    });
    assert.equal(partial.refundPercent, 50);
    assert.equal(partial.refundAmount, 2000);
    assert.equal(partial.freeCancelDeadlineIso, null);

    const none = calculateCancellationRefund({
      checkIn: '2026-08-10T12:00:00.000Z', // 9 days
      totalPaid: 4000,
      policyType: 'strict',
      now: fixedNow,
    });
    assert.equal(none.refundPercent, 0);
    assert.equal(none.refundAmount, 0);
    assert.equal(none.penaltyAmount, 4000);
  });
});

describe('QR Check-In Payload, Token & PNG Data URL', () => {
  it('generates cryptographically unique CHK- tokens', () => {
    const t1 = generateCheckInToken('ST-ABC123');
    const t2 = generateCheckInToken('ST-ABC123');
    assert.match(t1, /^CHK-[A-Z0-9]+-[A-Za-z0-9_-]{16}$/);
    assert.notEqual(t1, t2);
  });

  it('builds and parses QR payloads and generates a valid PNG data URL', async () => {
    const booking = {
      bookingRef: 'ST-QR9001',
      checkInToken: generateCheckInToken('ST-QR9001'),
      tourId: 'live_eiffel_tower',
      departureId: 'dep_live_eiffel_tower_20260910',
      guests: 3,
    };

    const payload = buildQrPayload(booking);
    const parsed = parseQrPayload(payload);
    assert.equal(parsed.ref, 'ST-QR9001');
    assert.equal(parsed.token, booking.checkInToken);
    assert.equal(parsed.tourId, 'live_eiffel_tower');
    assert.equal(parsed.departureId, 'dep_live_eiffel_tower_20260910');
    assert.equal(parsed.guests, 3);

    // Also supports direct ref or token scan
    assert.equal(parseQrPayload('ST-QR9001').ref, 'ST-QR9001');
    assert.equal(parseQrPayload(booking.checkInToken).token, booking.checkInToken);

    const dataUrl = await generateQrDataUrl(payload);
    assert.ok(dataUrl.startsWith('data:image/png;base64,'));
    assert.ok(dataUrl.length > 200);
  });
});

describe('RFC 5545 Calendar (.ics) Export', () => {
  it('builds valid CRLF-delimited VCALENDAR invite with escaped fields and multi-day duration', () => {
    const ics = buildBookingIcsContent(
      {
        bookingRef: 'ST-ICS77',
        tourTitle: 'Santorini Caldera, Cliffside Escape',
        tourLocation: 'Santorini, Greece',
        tourDuration: '5 Days / 4 Nights',
        checkIn: '2026-09-10T09:00:00.000Z',
        guests: 2,
        packageTier: 'deluxe',
        checkInToken: 'CHK-ICS77-ABCDEFGHIJKLMNOP',
        status: 'confirmed',
        pricing: { total: 4250.5 },
      },
      { now: new Date('2026-08-01T10:00:00.000Z') }
    );

    assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'));
    assert.ok(ics.includes('VERSION:2.0\r\n'));
    assert.ok(ics.includes('BEGIN:VEVENT\r\n'));
    assert.ok(ics.includes('UID:ST-ICS77@sonnytravel.com\r\n'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20260910\r\n'));
    assert.ok(ics.includes('DTEND;VALUE=DATE:20260915\r\n'));
    assert.ok(ics.includes('LOCATION:Santorini\\, Greece\r\n'));
    assert.ok(ics.includes('STATUS:CONFIRMED\r\n'));
    assert.ok(ics.includes('END:VCALENDAR\r\n'));
  });
});

describe('Upgraded QR E-Ticket & Tax Invoice PDF Generators', () => {
  const crsBooking = {
    id: 'bk_crs_01',
    bookingRef: 'ST-CRS991',
    status: 'checked_in',
    paymentStatus: 'paid',
    paymentIntentId: 'pi_sim_crs99123456',
    paymentBrand: 'Mastercard',
    paymentLast4: '4444',
    paidAt: '2026-08-02T14:30:00.000Z',
    cardholderName: 'Sofia Al-Mansoor',
    tourId: 'live_oia_greece',
    tourTitle: 'Santorini Caldera: Aegean Cliffside Escape',
    tourLocation: 'Santorini, Greece',
    departureId: 'dep_live_oia_greece_20260915',
    checkIn: '2026-09-15T09:00:00.000Z',
    checkInToken: 'CHK-CRS991-1234567890ABCDEF',
    packageTier: 'deluxe',
    guests: 3,
    guestBreakdown: { adults: 2, children: 1, infants: 0 },
    pickupLocation: 'Oia Cliffside Concierge Lounge',
    passengers: [
      { fullName: 'Sofia Al-Mansoor', type: 'adult', passportOrId: 'P9910221', dietary: 'Vegetarian' },
      { fullName: 'Tariq Al-Mansoor', type: 'adult', passportOrId: 'P9910222', dietary: 'None' },
      { fullName: 'Layla Al-Mansoor', type: 'child', passportOrId: 'P9910223', dietary: 'Nut-free' },
    ],
    selectedAddOns: [
      { id: 'vip_transfer', label: 'VIP Private Airport Chauffeur', unitPrice: 65, quantity: 1, total: 65 },
    ],
    promoCode: 'WELCOME10',
    promoDiscount: 400,
    cancellationPolicySnapshot: {
      policyType: 'moderate',
      policyLabel: 'Moderate Policy',
      shortDescription: '100% refund up to 7 days before departure; 50% refund up to 72 hours.',
    },
    pricing: {
      basePrice: 2000,
      childUnitPrice: 1400,
      adultsSubtotal: 4000,
      childrenSubtotal: 1400,
      fareSubtotal: 5400,
      addOnsTotal: 65,
      subtotal: 5465,
      promoCode: 'WELCOME10',
      promoDiscount: 400,
      subtotalAfterPromo: 5065,
      tax: 607.8,
      serviceFee: 29.99,
      total: 5702.79,
      savings: 400,
      taxRate: 0.12,
      guests: 3,
    },
  };

  it('permits checked_in and completed paid bookings to generate QR e-ticket and tax invoice PDFs', async () => {
    assert.equal(canDownloadBookingPdf(crsBooking), true);
    assert.equal(canDownloadBookingPdf({ ...crsBooking, status: 'completed' }), true);

    const voucher = await generateBookingPdf(crsBooking, { skipSave: true });
    assert.equal(voucher.filename, 'sonny-travel-ST-CRS991.pdf');
    assert.ok(voucher.doc && typeof voucher.doc.output === 'function');

    const invoice = await generateTaxInvoicePdf(crsBooking, { skipSave: true });
    assert.equal(invoice.filename, 'sonny-travel-invoice-ST-CRS991.pdf');
    assert.ok(invoice.doc && typeof invoice.doc.output === 'function');
  });
});
