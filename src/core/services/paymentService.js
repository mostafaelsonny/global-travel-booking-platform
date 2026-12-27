// Simulated Stripe PaymentIntent Engine (Client Sandbox — Zero Real Charges)

export const ALLOWED_PAYMENT_BRANDS = ['Visa', 'Mastercard', 'Amex', 'Discover', 'Card'];
export const PAYMENT_INTENT_REGEX = /^pi_sim_[A-Za-z0-9_-]{6,64}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:(?:\d{2})(?:\.\d{1,3})?Z?$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const DECLINED_CARD_NUMBERS = new Set([
  '4000000000000002', // Stripe generic decline
  '4000000000009995', // Stripe insufficient funds
  '4000000000000069', // Stripe expired card simulation
]);

export function getFutureTestExpiry(yearsAhead = 3) {
  const year = (new Date().getFullYear() + yearsAhead) % 100;
  return `12/${String(year).padStart(2, '0')}`;
}

export const STRIPE_TEST_CARDS = {
  VALID: {
    label: 'Valid Test Card',
    number: '4242 4242 4242 4242',
    expiry: getFutureTestExpiry(3),
    cvc: '424',
    brand: 'Visa',
  },
  DECLINED: {
    label: 'Declined Test Card',
    number: '4000 0000 0000 0002',
    expiry: getFutureTestExpiry(3),
    cvc: '002',
    brand: 'Visa',
  },
};

export function stripCardDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function detectCardBrand(cardNumber) {
  const digits = stripCardDigits(cardNumber);
  if (!digits) return 'Card';
  if (/^4/.test(digits)) return 'Visa';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^(5[1-5]|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720))/.test(digits)) {
    return 'Mastercard';
  }
  if (/^(6011|65|64[4-9])/.test(digits)) return 'Discover';
  return 'Card';
}

export function formatCardNumber(value) {
  const digits = stripCardDigits(value);
  const brand = detectCardBrand(digits);

  if (brand === 'Amex') {
    const clamped = digits.slice(0, 15);
    const parts = [clamped.slice(0, 4), clamped.slice(4, 10), clamped.slice(10, 15)].filter(Boolean);
    return parts.join(' ');
  }

  const clamped = digits.slice(0, 16);
  return clamped.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function formatExpiry(value) {
  const digits = stripCardDigits(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function isValidLuhn(cardNumber) {
  const digits = stripCardDigits(cardNumber);
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

export function validateExpiry(expiryStr, now = new Date()) {
  const cleaned = String(expiryStr ?? '').trim();
  const match = cleaned.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!match) {
    return { valid: false, error: 'Use MM/YY format (e.g. 12/29).' };
  }

  const month = Number(match[1]);
  const fullYear = 2000 + Number(match[2]);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  if (fullYear < currentYear || (fullYear === currentYear && month < currentMonth)) {
    return { valid: false, error: 'Card has expired.' };
  }

  if (fullYear > currentYear + 25) {
    return { valid: false, error: 'Expiry year is invalid.' };
  }

  return { valid: true, month, year: fullYear };
}

export function validateCvc(cvc, brand = 'Card') {
  const cleaned = String(cvc ?? '').trim();
  if (brand === 'Amex') {
    if (!/^\d{4}$/.test(cleaned)) {
      return { valid: false, error: 'Amex security code must be 4 digits.' };
    }
    return { valid: true };
  }

  if (!/^\d{3,4}$/.test(cleaned)) {
    return { valid: false, error: 'Security code must be 3 or 4 digits.' };
  }
  return { valid: true };
}

export function validateCardDetails({
  cardholderName,
  cardNumber,
  expiry,
  cvc,
  billingEmail,
}) {
  const errors = {};
  const sanitizedName = String(cardholderName ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const sanitizedEmail = String(billingEmail ?? '').trim();
  const digits = stripCardDigits(cardNumber);
  const brand = detectCardBrand(digits);

  if (sanitizedName.length < 2 || sanitizedName.length > 120) {
    errors.cardholderName = 'Enter the full name printed on your card.';
  }

  if (!sanitizedEmail || sanitizedEmail.length > 200 || !EMAIL_REGEX.test(sanitizedEmail)) {
    errors.billingEmail = 'Enter a valid billing email address.';
  }

  const expectedLengthValid =
    brand === 'Amex'
      ? digits.length === 15
      : brand === 'Mastercard' || brand === 'Discover'
      ? digits.length === 16
      : digits.length >= 13 && digits.length <= 19;

  if (!expectedLengthValid || !isValidLuhn(digits)) {
    errors.cardNumber = 'Enter a valid card number.';
  }

  const expiryCheck = validateExpiry(expiry);
  if (!expiryCheck.valid) {
    errors.expiry = expiryCheck.error;
  }

  const cvcCheck = validateCvc(cvc, brand);
  if (!cvcCheck.valid) {
    errors.cvc = cvcCheck.error;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    brand,
    last4: digits.slice(-4),
    digits,
    sanitizedName,
    sanitizedEmail,
  };
}

export function isDeclinedTestCard(cardNumber) {
  return DECLINED_CARD_NUMBERS.has(stripCardDigits(cardNumber));
}

function generateSimulatedId(prefix) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(18);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      token += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    const raw = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    token = raw.replace(/[^A-Za-z0-9]/g, '').slice(0, 18).padEnd(18, '0');
  }

  return `${prefix}${token}`;
}

function waitMs(ms) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function verifyPaymentProof(payment) {
  if (!payment || typeof payment !== 'object') {
    return { valid: false, error: 'Payment authorization is required before booking.' };
  }
  if (payment.paymentStatus !== 'paid') {
    return { valid: false, error: 'Payment must be completed with status "paid".' };
  }
  if (typeof payment.paymentIntentId !== 'string' || !PAYMENT_INTENT_REGEX.test(payment.paymentIntentId)) {
    return { valid: false, error: 'Invalid PaymentIntent identifier.' };
  }
  if (!ALLOWED_PAYMENT_BRANDS.includes(payment.paymentBrand)) {
    return { valid: false, error: 'Unsupported payment card brand.' };
  }
  if (typeof payment.paymentLast4 !== 'string' || !/^\d{4}$/.test(payment.paymentLast4)) {
    return { valid: false, error: 'Invalid card last-4 digits.' };
  }
  if (typeof payment.paidAt !== 'string' || !ISO_DATE_REGEX.test(payment.paidAt)) {
    return { valid: false, error: 'Invalid payment timestamp.' };
  }
  const name = typeof payment.cardholderName === 'string' ? payment.cardholderName.trim() : '';
  if (name.length < 1 || name.length > 120) {
    return { valid: false, error: 'Cardholder name is required.' };
  }
  return { valid: true };
}

export const paymentService = {
  async processSimulatedPayment({
    amount,
    currency = 'USD',
    cardholderName,
    cardNumber,
    expiry,
    cvc,
    billingEmail,
    idempotencyKey,
    latencyMs = 850,
  }) {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      const err = new Error('Invalid payment amount.');
      err.code = 'invalid_amount';
      throw err;
    }

    const validation = validateCardDetails({
      cardholderName,
      cardNumber,
      expiry,
      cvc,
      billingEmail,
    });

    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0] || 'Invalid payment card details.';
      const err = new Error(firstError);
      err.code = 'validation_error';
      err.fieldErrors = validation.errors;
      throw err;
    }

    // Simulate Stripe PaymentIntent authorization network latency
    await waitMs(latencyMs);

    if (isDeclinedTestCard(validation.digits)) {
      const err = new Error(
        'Your card was declined by the issuing bank (Stripe Sandbox: generic_decline). Please try a different card.'
      );
      err.code = 'card_declined';
      throw err;
    }

    const paidAt = new Date().toISOString();
    const paymentIntentId = generateSimulatedId('pi_sim_');
    const chargeId = generateSimulatedId('ch_sim_');

    return {
      success: true,
      paymentIntentId,
      chargeId,
      paymentStatus: 'paid',
      paymentBrand: validation.brand,
      paymentLast4: validation.last4,
      cardholderName: validation.sanitizedName,
      paidAt,
      amount: Math.round((numericAmount + Number.EPSILON) * 100) / 100,
      currency,
      idempotencyKey: idempotencyKey || generateSimulatedId('idem_'),
    };
  },

  async simulateRefund(paymentIntentId, { reason = 'seats_unavailable', latencyMs = 300 } = {}) {
    if (typeof paymentIntentId !== 'string' || !PAYMENT_INTENT_REGEX.test(paymentIntentId)) {
      const err = new Error('Cannot refund: invalid PaymentIntent ID.');
      err.code = 'invalid_payment_intent';
      throw err;
    }

    await waitMs(latencyMs);

    return {
      success: true,
      refundId: generateSimulatedId('re_sim_'),
      paymentIntentId,
      refundStatus: 'refunded',
      reason,
      refundedAt: new Date().toISOString(),
    };
  },
};
