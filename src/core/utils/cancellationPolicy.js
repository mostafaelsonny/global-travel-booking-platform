import { roundMoney } from './pricing.js';

export const CANCELLATION_POLICIES = {
  flexible: {
    id: 'flexible',
    label: 'Flexible Policy',
    shortDescription: '100% refund up to 72 hours before departure; 50% refund up to 24 hours.',
    freeCancelHours: 72,
    partialCancelHours: 24,
    partialRefundPercent: 50,
    tiers: [
      { minHours: 72, refundPercent: 100, label: '72+ hours before departure' },
      { minHours: 24, refundPercent: 50, label: '24–72 hours before departure' },
      { minHours: -Infinity, refundPercent: 0, label: 'Less than 24 hours before departure' },
    ],
  },
  moderate: {
    id: 'moderate',
    label: 'Moderate Policy',
    shortDescription: '100% refund up to 7 days before departure; 50% refund up to 72 hours.',
    freeCancelHours: 168, // 7 days
    partialCancelHours: 72,
    partialRefundPercent: 50,
    tiers: [
      { minHours: 168, refundPercent: 100, label: '7+ days before departure' },
      { minHours: 72, refundPercent: 50, label: '72 hours – 7 days before departure' },
      { minHours: -Infinity, refundPercent: 0, label: 'Less than 72 hours before departure' },
    ],
  },
  strict: {
    id: 'strict',
    label: 'Strict Policy',
    shortDescription: '50% refund up to 14 days before departure; non-refundable within 14 days.',
    freeCancelHours: null,
    partialCancelHours: 336, // 14 days
    partialRefundPercent: 50,
    tiers: [
      { minHours: 336, refundPercent: 50, label: '14+ days before departure' },
      { minHours: -Infinity, refundPercent: 0, label: 'Less than 14 days before departure' },
    ],
  },
};

function toValidDate(input) {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'object' && typeof input.seconds === 'number') {
    return new Date(input.seconds * 1000);
  }
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getTourCancellationPolicy(tour) {
  const explicit = String(tour?.cancellationPolicy || '').toLowerCase();
  if (explicit && CANCELLATION_POLICIES[explicit]) {
    return CANCELLATION_POLICIES[explicit];
  }

  const category = String(tour?.category || '').trim();
  if (category === 'Cultural' || category === 'Wellness') {
    return CANCELLATION_POLICIES.flexible;
  }
  if (category === 'Luxury' || category === 'Beach' || category === 'Adventure') {
    return CANCELLATION_POLICIES.moderate;
  }
  return CANCELLATION_POLICIES.moderate;
}

export function calculateCancellationRefund({
  checkIn,
  totalPaid = 0,
  policyType = 'moderate',
  now = new Date(),
} = {}) {
  const policy = CANCELLATION_POLICIES[policyType] || CANCELLATION_POLICIES.moderate;
  const departureDate = toValidDate(checkIn);
  const nowDate = toValidDate(now) || new Date();
  const safePaid = Math.max(0, roundMoney(Number(totalPaid) || 0));

  if (!departureDate) {
    return {
      policyType: policy.id,
      policyLabel: policy.label,
      refundPercent: 0,
      refundAmount: 0,
      penaltyAmount: safePaid,
      hoursUntilDeparture: 0,
      freeCancelDeadlineIso: null,
      tierLabel: 'Departure date unavailable',
      summary: 'Departure date is unavailable; no automatic refund can be calculated.',
    };
  }

  const rawHours = (departureDate.getTime() - nowDate.getTime()) / (1000 * 60 * 60);
  const hoursUntilDeparture = Math.round(rawHours * 100) / 100;

  let refundPercent;
  let tierLabel;

  if (policy.id === 'flexible') {
    if (rawHours >= 72) {
      refundPercent = 100;
      tierLabel = 'Full Refund (72h+ notice)';
    } else if (rawHours >= 24) {
      refundPercent = 50;
      tierLabel = 'Partial Refund (24h–72h notice)';
    } else {
      refundPercent = 0;
      tierLabel = 'Non-Refundable (< 24h before departure)';
    }
  } else if (policy.id === 'moderate') {
    if (rawHours >= 168) {
      refundPercent = 100;
      tierLabel = 'Full Refund (7+ days notice)';
    } else if (rawHours >= 72) {
      refundPercent = 50;
      tierLabel = 'Partial Refund (72h–7 days notice)';
    } else {
      refundPercent = 0;
      tierLabel = 'Non-Refundable (< 72h before departure)';
    }
  } else {
    // strict
    if (rawHours >= 336) {
      refundPercent = 50;
      tierLabel = 'Partial Refund (14+ days notice)';
    } else {
      refundPercent = 0;
      tierLabel = 'Non-Refundable (< 14 days before departure)';
    }
  }

  const refundAmount = roundMoney(safePaid * (refundPercent / 100));
  const penaltyAmount = roundMoney(safePaid - refundAmount);
  const freeCancelDeadlineIso =
    policy.freeCancelHours !== null
      ? new Date(departureDate.getTime() - policy.freeCancelHours * 3600 * 1000).toISOString()
      : null;

  const formattedRefund = `$${refundAmount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const formattedPenalty = `$${penaltyAmount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  let summary;
  if (refundPercent === 100) {
    summary = `${policy.label}: Eligible for a 100% full refund (${formattedRefund}) with no cancellation fee.`;
  } else if (refundPercent > 0) {
    summary = `${policy.label}: Eligible for a ${refundPercent}% refund (${formattedRefund}); ${formattedPenalty} cancellation fee applies.`;
  } else {
    summary = `${policy.label}: Past the refund cutoff window; ${formattedPenalty} is non-refundable.`;
  }

  return {
    policyType: policy.id,
    policyLabel: policy.label,
    refundPercent,
    refundAmount,
    penaltyAmount,
    hoursUntilDeparture,
    freeCancelDeadlineIso,
    tierLabel,
    summary,
  };
}
