export const TAX_RATE = 0.12;
export const SERVICE_FEE = 29.99;
export const CHILD_RATE_MULTIPLIER = 0.7;
export const INFANT_RATE_MULTIPLIER = 0;

export const PACKAGE_TIERS = {
  standard: {
    id: 'standard',
    label: 'Standard Collection',
    shortLabel: 'Standard',
    multiplier: 1.0,
    badge: 'Included',
    description: 'Boutique 4–5★ accommodation, signature guided landmark visits & daily breakfast.',
    perks: [
      'Boutique heritage hotel accommodation',
      'Guided signature landmark visits',
      'Daily gourmet breakfast',
      '24/7 digital concierge support',
    ],
  },
  deluxe: {
    id: 'deluxe',
    label: 'Deluxe Editorial',
    shortLabel: 'Deluxe',
    multiplier: 1.28,
    badge: '+28%',
    description: 'Upgraded panoramic suite, private airport chauffeur, tasting dinner & priority entry.',
    perks: [
      'Upgraded panoramic or caldera-view suite',
      'Private airport chauffeur transfers',
      'Curated regional tasting dinner',
      'Skip-the-line priority landmark entry',
    ],
  },
  private: {
    id: 'private',
    label: 'Private Bespoke',
    shortLabel: 'Private',
    multiplier: 1.65,
    badge: '+65%',
    description: 'Dedicated private expert guide, bespoke pacing, luxury vehicle & VIP access.',
    perks: [
      'Dedicated private guide & luxury vehicle',
      'Bespoke daily itinerary pacing',
      'VIP private museum & heritage access',
      'Dedicated personal travel butler',
    ],
  },
};

export const TOUR_ADDONS = [
  {
    id: 'vip_transfer',
    label: 'VIP Private Airport Chauffeur',
    description: 'Meet-and-greet arrivals & luxury sedan round-trip transfers.',
    price: 65,
    pricingMode: 'flat',
    category: 'Transfer',
  },
  {
    id: 'travel_insurance',
    label: 'Comprehensive Travel Protection',
    description: 'Medical, baggage, and trip interruption coverage up to $50,000 per traveler.',
    price: 35,
    pricingMode: 'per_traveler',
    category: 'Protection',
  },
  {
    id: 'photo_pack',
    label: 'Editorial Photography Session',
    description: '90-minute golden-hour shoot with a local portrait photographer & 40 retouched photos.',
    price: 95,
    pricingMode: 'flat',
    category: 'Experience',
  },
  {
    id: 'fast_track',
    label: 'VIP Fast-Track & Lounge Access',
    description: 'Priority landmark fast-track entry plus airport executive lounge pass.',
    price: 45,
    pricingMode: 'per_traveler',
    category: 'Access',
  },
];

export function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export function getEffectiveUnitPrice(tour) {
  const price = Number(tour?.price) || 0;
  const discount = Number(tour?.afterDiscount) || 0;
  if (discount > 0 && discount < price) {
    return discount;
  }
  return price;
}

export function getDiscountPercent(tour) {
  const price = Number(tour?.price) || 0;
  const discount = Number(tour?.afterDiscount) || 0;
  if (price <= 0 || discount <= 0 || discount >= price) return 0;
  return Math.round(((price - discount) / price) * 100);
}

export function normalizeGuestBreakdown(guestBreakdown = null, guests = 1) {
  if (guestBreakdown && typeof guestBreakdown === 'object') {
    let adults = Math.max(0, Math.floor(Number(guestBreakdown.adults) || 0));
    let children = Math.max(0, Math.floor(Number(guestBreakdown.children) || 0));
    let infants = Math.max(0, Math.floor(Number(guestBreakdown.infants) || 0));

    if (adults + children < 1) {
      adults = 1;
    }

    if (adults + children > 50) {
      const overflow = adults + children - 50;
      const trimChildren = Math.min(children, overflow);
      children -= trimChildren;
      const remainingOverflow = overflow - trimChildren;
      if (remainingOverflow > 0) {
        adults = Math.max(1, adults - remainingOverflow);
      }
    }

    const seatedGuests = Math.min(50, Math.max(1, adults + children));
    infants = Math.min(infants, Math.max(0, 50 - seatedGuests));
    const totalTravelers = seatedGuests + infants;

    return {
      adults,
      children,
      infants,
      seatedGuests,
      totalTravelers,
    };
  }

  const safeGuests = Math.min(50, Math.max(1, Math.floor(Number(guests) || 1)));
  return {
    adults: safeGuests,
    children: 0,
    infants: 0,
    seatedGuests: safeGuests,
    totalTravelers: safeGuests,
  };
}

export function calculateBookingPrice(tour, guests = 1) {
  const safeGuests = Math.max(1, Math.floor(Number(guests) || 1));
  const originalPrice = Number(tour?.price) || 0;
  const basePrice = getEffectiveUnitPrice(tour);
  const subtotal = roundMoney(basePrice * safeGuests);
  const tax = roundMoney(subtotal * TAX_RATE);
  const total = roundMoney(subtotal + tax + SERVICE_FEE);
  const savings = basePrice < originalPrice ? roundMoney((originalPrice - basePrice) * safeGuests) : 0;

  return {
    basePrice,
    subtotal,
    tax,
    serviceFee: SERVICE_FEE,
    total,
    savings,
    taxRate: TAX_RATE,
    guests: safeGuests,
  };
}

export function calculateDetailedBookingPrice({
  tour,
  departure = null,
  packageTier = 'standard',
  guestBreakdown = null,
  guests = 1,
  selectedAddOnIds = [],
  promo = null,
} = {}) {
  const tier = PACKAGE_TIERS[packageTier] || PACKAGE_TIERS.standard;
  const rawMultiplier = Number(departure?.priceMultiplier);
  const departureMultiplier = Number.isFinite(rawMultiplier) && rawMultiplier > 0 ? rawMultiplier : 1;

  const breakdown = normalizeGuestBreakdown(guestBreakdown, guests);
  const originalTourPrice = Number(tour?.price) || 0;
  const effectiveTourPrice = getEffectiveUnitPrice(tour);

  const basePrice = roundMoney(effectiveTourPrice * departureMultiplier * tier.multiplier);
  const originalAdjustedUnit = roundMoney(originalTourPrice * departureMultiplier * tier.multiplier);
  const childUnitPrice = roundMoney(basePrice * CHILD_RATE_MULTIPLIER);

  const adultsSubtotal = roundMoney(basePrice * breakdown.adults);
  const childrenSubtotal = roundMoney(childUnitPrice * breakdown.children);
  const fareSubtotal = roundMoney(adultsSubtotal + childrenSubtotal);

  const uniqueAddOnIds = Array.isArray(selectedAddOnIds)
    ? [...new Set(selectedAddOnIds.map((id) => String(id)))]
    : [];

  const addOnMap = new Map(TOUR_ADDONS.map((addon) => [addon.id, addon]));
  const addOns = [];
  let addOnsTotal = 0;

  uniqueAddOnIds.forEach((id) => {
    const addon = addOnMap.get(id);
    if (!addon) return;
    const quantity = addon.pricingMode === 'per_traveler' ? breakdown.seatedGuests : 1;
    const lineTotal = roundMoney(addon.price * quantity);
    addOnsTotal = roundMoney(addOnsTotal + lineTotal);
    addOns.push({
      id: addon.id,
      label: addon.label,
      pricingMode: addon.pricingMode,
      unitPrice: addon.price,
      quantity,
      total: lineTotal,
    });
  });

  const subtotal = roundMoney(fareSubtotal + addOnsTotal);

  let promoDiscount = 0;
  let appliedPromoCode = null;
  if (promo && typeof promo === 'object' && promo.active !== false) {
    const minOrderUsd = Math.max(0, Number(promo.minOrderUsd) || 0);
    if (subtotal >= minOrderUsd) {
      if (promo.type === 'percent') {
        const pct = Math.min(100, Math.max(0, Number(promo.value) || 0));
        promoDiscount = roundMoney(subtotal * (pct / 100));
      } else if (promo.type === 'fixed') {
        const fixed = Math.max(0, Number(promo.value) || 0);
        promoDiscount = roundMoney(Math.min(subtotal, fixed));
      }
      if (promoDiscount > 0) {
        appliedPromoCode = String(promo.code || promo.id || '').trim().toUpperCase() || null;
      }
    }
  }

  const subtotalAfterPromo = roundMoney(Math.max(0, subtotal - promoDiscount));
  const tax = roundMoney(subtotalAfterPromo * TAX_RATE);
  const serviceFee = SERVICE_FEE;
  const total = roundMoney(subtotalAfterPromo + tax + serviceFee);

  const billableWeight = breakdown.adults + breakdown.children * CHILD_RATE_MULTIPLIER;
  const tourDiscountSavings =
    effectiveTourPrice < originalTourPrice
      ? roundMoney((originalAdjustedUnit - basePrice) * billableWeight)
      : 0;
  const savings = roundMoney(tourDiscountSavings + promoDiscount);

  return {
    basePrice,
    childUnitPrice,
    packageTier: tier.id,
    packageMultiplier: tier.multiplier,
    departureMultiplier,
    guestBreakdown: {
      adults: breakdown.adults,
      children: breakdown.children,
      infants: breakdown.infants,
    },
    guests: breakdown.seatedGuests,
    totalTravelers: breakdown.totalTravelers,
    adultsSubtotal,
    childrenSubtotal,
    fareSubtotal,
    addOns,
    addOnsTotal,
    subtotal,
    promoCode: appliedPromoCode,
    promoDiscount,
    subtotalAfterPromo,
    tax,
    serviceFee,
    total,
    savings,
    taxRate: TAX_RATE,
  };
}

export function validateTourInput(tour) {
  const errors = [];
  if (!tour?.title?.trim()) errors.push('title');
  if (!tour?.location?.trim()) errors.push('location');
  if (!tour?.country?.trim()) errors.push('country');

  const price = Number(tour?.price);
  const afterDiscount = Number(tour?.afterDiscount || 0);
  const totalSeats = Number(tour?.totalSeats);
  const seatsLeft = Number(tour?.seatsLeft);

  if (!Number.isFinite(price) || price <= 0) errors.push('price');
  if (afterDiscount < 0 || (afterDiscount > 0 && afterDiscount >= price)) errors.push('afterDiscount');
  if (!Number.isFinite(totalSeats) || totalSeats < 1) errors.push('totalSeats');
  if (!Number.isFinite(seatsLeft) || seatsLeft < 0 || seatsLeft > totalSeats) errors.push('seatsLeft');

  return { valid: errors.length === 0, errors };
}
