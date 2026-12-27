import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STRIPE_TEST_CARDS,
  PAYMENT_INTENT_REGEX,
  isValidLuhn,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  validateExpiry,
  validateCvc,
  validateCardDetails,
  verifyPaymentProof,
  paymentService,
} from '../src/core/services/paymentService.js';
import {
  canDownloadBookingPdf,
  getPdfGatingReason,
  assertBookingPdfEligible,
  generateBookingPdf,
} from '../src/core/utils/pdfTicket.js';

describe('Card Validation, Brand Detection & Luhn Checksum', () => {
  it('validates Luhn checksums for valid and invalid card numbers', () => {
    assert.equal(isValidLuhn(STRIPE_TEST_CARDS.VALID.number), true);
    assert.equal(isValidLuhn(STRIPE_TEST_CARDS.DECLINED.number), true);
    assert.equal(isValidLuhn('5555 5555 5555 4444'), true); // Stripe Mastercard test card
    assert.equal(isValidLuhn('3782 822463 10005'), true); // Stripe Amex test card
    assert.equal(isValidLuhn('4242 4242 4242 4241'), false); // Bad checksum digit
    assert.equal(isValidLuhn('4242 4242'), false); // Too short
    assert.equal(isValidLuhn(''), false);
  });

  it('detects Visa, Mastercard, Amex, Discover, and generic Card brands', () => {
    assert.equal(detectCardBrand('4242 4242 4242 4242'), 'Visa');
    assert.equal(detectCardBrand('5555 5555 5555 4444'), 'Mastercard');
    assert.equal(detectCardBrand('2223 0000 4840 0011'), 'Mastercard');
    assert.equal(detectCardBrand('3782 822463 10005'), 'Amex');
    assert.equal(detectCardBrand('3411 111111 11111'), 'Amex');
    assert.equal(detectCardBrand('6011 1111 1111 1117'), 'Discover');
    assert.equal(detectCardBrand('9999 0000 0000 0000'), 'Card');
    assert.equal(detectCardBrand(''), 'Card');
  });

  it('auto-formats card numbers (4-4-4-4 and Amex 4-6-5) and MM/YY expiry', () => {
    assert.equal(formatCardNumber('4242424242424242'), '4242 4242 4242 4242');
    assert.equal(formatCardNumber('378282246310005'), '3782 822463 10005');
    assert.equal(formatExpiry('1229'), '12/29');
    assert.equal(formatExpiry('05'), '05');
  });

  it('validates MM/YY expiry dates against current month/year', () => {
    const fixedNow = new Date(2026, 5, 15); // June 2026

    assert.equal(validateExpiry('06/26', fixedNow).valid, true); // Current month allowed
    assert.equal(validateExpiry('12/29', fixedNow).valid, true);
    assert.equal(validateExpiry('05/26', fixedNow).valid, false); // Past month
    assert.equal(validateExpiry('12/25', fixedNow).valid, false); // Past year
    assert.equal(validateExpiry('00/29', fixedNow).valid, false); // Invalid month 00
    assert.equal(validateExpiry('13/29', fixedNow).valid, false); // Invalid month 13
    assert.equal(validateExpiry('1229', fixedNow).valid, false); // Missing slash
  });

  it('validates CVC lengths by card brand and full card details', () => {
    assert.equal(validateCvc('424', 'Visa').valid, true);
    assert.equal(validateCvc('4242', 'Amex').valid, true);
    assert.equal(validateCvc('424', 'Amex').valid, false);
    assert.equal(validateCvc('12', 'Visa').valid, false);

    const good = validateCardDetails({
      cardholderName: 'Elena Papadopoulos',
      cardNumber: STRIPE_TEST_CARDS.VALID.number,
      expiry: STRIPE_TEST_CARDS.VALID.expiry,
      cvc: STRIPE_TEST_CARDS.VALID.cvc,
      billingEmail: 'elena@sonnytravel.com',
    });
    assert.equal(good.valid, true);
    assert.equal(good.brand, 'Visa');
    assert.equal(good.last4, '4242');

    const bad = validateCardDetails({
      cardholderName: 'A',
      cardNumber: '4242 4242 4242 4241',
      expiry: '01/20',
      cvc: '9',
      billingEmail: 'invalid-email',
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.cardholderName);
    assert.ok(bad.errors.cardNumber);
    assert.ok(bad.errors.expiry);
    assert.ok(bad.errors.cvc);
    assert.ok(bad.errors.billingEmail);
  });
});

describe('Simulated Stripe PaymentIntent & Refunds', () => {
  it('authorizes valid test card and returns schema-compliant payment proof', async () => {
    const result = await paymentService.processSimulatedPayment({
      amount: 1689.99,
      currency: 'USD',
      cardholderName: 'Marco Rossi',
      cardNumber: STRIPE_TEST_CARDS.VALID.number,
      expiry: STRIPE_TEST_CARDS.VALID.expiry,
      cvc: STRIPE_TEST_CARDS.VALID.cvc,
      billingEmail: 'marco@example.com',
      latencyMs: 0,
    });

    assert.equal(result.success, true);
    assert.equal(result.paymentStatus, 'paid');
    assert.match(result.paymentIntentId, PAYMENT_INTENT_REGEX);
    assert.match(result.chargeId, /^ch_sim_[A-Za-z0-9_-]{6,64}$/);
    assert.equal(result.paymentBrand, 'Visa');
    assert.equal(result.paymentLast4, '4242');
    assert.equal(result.cardholderName, 'Marco Rossi');
    assert.equal(Number.isNaN(Date.parse(result.paidAt)), false);
    assert.equal(verifyPaymentProof(result).valid, true);
  });

  it('rejects declined test card (4000 0000 0000 0002) with card_declined code', async () => {
    await assert.rejects(
      () =>
        paymentService.processSimulatedPayment({
          amount: 1200,
          cardholderName: 'Marco Rossi',
          cardNumber: STRIPE_TEST_CARDS.DECLINED.number,
          expiry: STRIPE_TEST_CARDS.DECLINED.expiry,
          cvc: STRIPE_TEST_CARDS.DECLINED.cvc,
          billingEmail: 'marco@example.com',
          latencyMs: 0,
        }),
      (err) => err?.code === 'card_declined' && /declined/i.test(err.message)
    );
  });

  it('rejects zero/negative payment amounts before charging', async () => {
    await assert.rejects(
      () =>
        paymentService.processSimulatedPayment({
          amount: 0,
          cardholderName: 'Marco Rossi',
          cardNumber: STRIPE_TEST_CARDS.VALID.number,
          expiry: STRIPE_TEST_CARDS.VALID.expiry,
          cvc: STRIPE_TEST_CARDS.VALID.cvc,
          billingEmail: 'marco@example.com',
          latencyMs: 0,
        }),
      (err) => err?.code === 'invalid_amount'
    );
  });

  it('simulates refund for a valid paymentIntentId and rejects invalid IDs', async () => {
    const refund = await paymentService.simulateRefund('pi_sim_abc123456789', {
      reason: 'seats_sold_out_race_condition',
      latencyMs: 0,
    });

    assert.equal(refund.success, true);
    assert.equal(refund.refundStatus, 'refunded');
    assert.equal(refund.paymentIntentId, 'pi_sim_abc123456789');
    assert.match(refund.refundId, /^re_sim_[A-Za-z0-9_-]{6,64}$/);

    await assert.rejects(
      () => paymentService.simulateRefund('invalid_id', { latencyMs: 0 }),
      (err) => err?.code === 'invalid_payment_intent'
    );
  });

  it('rejects forged or incomplete payment proofs in verifyPaymentProof', () => {
    assert.equal(verifyPaymentProof(null).valid, false);
    assert.equal(
      verifyPaymentProof({
        paymentStatus: 'unpaid',
        paymentIntentId: 'pi_sim_abc12345',
        paymentBrand: 'Visa',
        paymentLast4: '4242',
        paidAt: new Date().toISOString(),
        cardholderName: 'Guest',
      }).valid,
      false
    );
    assert.equal(
      verifyPaymentProof({
        paymentStatus: 'paid',
        paymentIntentId: 'forged_12345',
        paymentBrand: 'Visa',
        paymentLast4: '4242',
        paidAt: new Date().toISOString(),
        cardholderName: 'Guest',
      }).valid,
      false
    );
  });
});

describe('Strict PDF E-Ticket Gating', () => {
  const paidConfirmedBooking = {
    id: 'bk_001',
    bookingRef: 'ST-PAID001',
    status: 'confirmed',
    paymentStatus: 'paid',
    paymentIntentId: 'pi_sim_test123456',
    paymentBrand: 'Visa',
    paymentLast4: '4242',
    paidAt: '2026-07-01T10:00:00.000Z',
    cardholderName: 'Elena Papadopoulos',
    tourTitle: 'Santorini Caldera Sunset Escape',
    tourLocation: 'Santorini, Greece',
    guests: 2,
    checkIn: '2026-08-15T00:00:00.000Z',
    pricing: {
      basePrice: 1200,
      subtotal: 2400,
      tax: 288,
      serviceFee: 29.99,
      total: 2717.99,
      savings: 300,
      taxRate: 0.12,
      guests: 2,
    },
  };

  it('allows PDF only when status === confirmed AND paymentStatus === paid', () => {
    assert.equal(canDownloadBookingPdf(paidConfirmedBooking), true);
    assert.equal(getPdfGatingReason(paidConfirmedBooking), null);
    assert.doesNotThrow(() => assertBookingPdfEligible(paidConfirmedBooking));
  });

  it('blocks cancelled bookings even if paymentStatus is paid', async () => {
    const cancelled = { ...paidConfirmedBooking, status: 'cancelled' };
    assert.equal(canDownloadBookingPdf(cancelled), false);
    assert.match(getPdfGatingReason(cancelled), /cancelled/i);
    await assert.rejects(() => generateBookingPdf(cancelled, { skipSave: true }), /cancelled/i);
  });

  it('blocks legacy confirmed bookings missing paymentStatus === paid', async () => {
    const legacyUnpaid = { ...paidConfirmedBooking, paymentStatus: undefined };
    const pendingPayment = { ...paidConfirmedBooking, paymentStatus: 'pending' };

    assert.equal(canDownloadBookingPdf(legacyUnpaid), false);
    assert.equal(canDownloadBookingPdf(pendingPayment), false);
    assert.match(getPdfGatingReason(legacyUnpaid), /payment verification/i);

    await assert.rejects(
      () => generateBookingPdf(legacyUnpaid, { skipSave: true }),
      /payment verification/i
    );
    await assert.rejects(
      () => generateBookingPdf(pendingPayment, { skipSave: true }),
      /payment verification/i
    );
  });

  it('generates a branded PDF document for a valid paid & confirmed booking', async () => {
    const { filename, doc } = await generateBookingPdf(paidConfirmedBooking, { skipSave: true });
    assert.equal(filename, 'sonny-travel-ST-PAID001.pdf');
    assert.ok(doc && typeof doc.output === 'function');
  });
});
