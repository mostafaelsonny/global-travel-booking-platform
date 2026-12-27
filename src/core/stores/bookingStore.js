import { create } from 'zustand';
import { firestoreService } from '../firebase/firestore';
import { paymentService } from '../services/paymentService';
import { holdService } from '../services/holdService';
import { promoService } from '../services/promoService';
import {
  calculateBookingPrice,
  calculateDetailedBookingPrice,
  normalizeGuestBreakdown,
} from '../utils/pricing';
import { calculateCancellationRefund } from '../utils/cancellationPolicy';

const inFlightCheckouts = new Set();

export const useBookingStore = create((set, get) => ({
  currentBooking: null,
  bookings: [],
  activeHold: null,
  loading: false,
  error: null,

  calculatePrice: (tour, guests = 1) => calculateBookingPrice(tour, guests),

  calculateDetailedPrice: (params) => calculateDetailedBookingPrice(params),

  checkAvailability: async (tourId, guests = 1, options = {}) => {
    return await firestoreService.checkTourAvailability(tourId, guests, options);
  },

  acquireHold: async ({ tourId, departureId = null, userId, seats = 1 }) => {
    const existing = get().activeHold;
    if (existing?.id && existing.status === 'active') {
      try {
        await holdService.releaseHold(existing.id, userId || existing.userId);
      } catch {
        // Ignore stale hold release failures when acquiring a fresh hold
      }
    }

    set({ error: null });
    try {
      const hold = await holdService.acquireHold({ tourId, departureId, userId, seats });
      set({ activeHold: hold });
      return hold;
    } catch (err) {
      const msg = err?.message || 'Unable to hold seats right now.';
      set({ error: msg, activeHold: null });
      const wrapped = new Error(msg, { cause: err });
      wrapped.code = err?.code;
      wrapped.seatsLeft = err?.seatsLeft;
      throw wrapped;
    }
  },

  releaseHold: async (holdId = null, userId = null) => {
    const current = get().activeHold;
    const targetId = holdId || current?.id;
    const targetUid = userId || current?.userId;
    set({ activeHold: null });
    if (!targetId) return { released: false };
    try {
      return await holdService.releaseHold(targetId, targetUid);
    } catch (err) {
      throw new Error(err?.message || 'Failed to release seat hold.', { cause: err });
    }
  },

  // Full atomic Enterprise CRS checkout flow:
  // 1) Pre-check live tour & departure seat availability BEFORE charging
  // 2) Live-validate promo code & compute authoritative USD total
  // 3) Authorize simulated Stripe PaymentIntent (declined -> abort with zero writes)
  // 4) Run Firestore atomic transaction (re-verifies seats, converts hold, increments promo, writes auditLog)
  // 5) On race-condition / transaction failure after charge -> automatic simulated refund
  completeCheckoutBooking: async ({
    tourId,
    userId,
    guests,
    guestBreakdown = null,
    checkIn,
    departureId = null,
    departure = null,
    holdId = null,
    packageTier = 'standard',
    passengers = [],
    selectedAddOnIds = [],
    promoCode = null,
    promo = null,
    pickupLocation = '',
    specialRequests = '',
    cancellationPolicySnapshot = null,
    cardDetails,
    idempotencyKey,
  }) => {
    if (!tourId) throw new Error('Tour ID is required.');
    if (!userId) throw new Error('Please sign in to complete your booking.');
    if (!checkIn && !departure?.startDate) throw new Error('Please select a travel date.');

    const breakdown = normalizeGuestBreakdown(guestBreakdown, guests);
    const requestedGuests = breakdown.seatedGuests;
    const effectiveHoldId = holdId || get().activeHold?.id || null;
    const effectiveCheckIn = checkIn || departure?.startDate;
    const lockKey =
      idempotencyKey ||
      `${userId}:${tourId}:${departureId || 'any'}:${effectiveCheckIn}:${requestedGuests}:${packageTier}`;

    if (inFlightCheckouts.has(lockKey)) {
      const err = new Error('Your payment is already being processed. Please wait a moment.');
      err.code = 'duplicate_submit';
      throw err;
    }

    inFlightCheckouts.add(lockKey);
    set({ loading: true, error: null });

    try {
      // Step 1: Pre-check live tour & departure availability BEFORE authorizing payment
      const availability = await firestoreService.checkTourAvailability(tourId, requestedGuests, {
        departureId,
        holdId: effectiveHoldId,
      });

      if (!availability.tour) {
        const err = new Error('This tour is no longer available. Your card was not charged.');
        err.code = 'tour_not_found';
        throw err;
      }
      if (!availability.available) {
        const err = new Error(
          availability.seatsLeft === 0
            ? 'This departure just sold out. Your card was not charged.'
            : `Only ${availability.seatsLeft} seat${availability.seatsLeft === 1 ? '' : 's'} remaining. Your card was not charged.`
        );
        err.code = 'insufficient_seats';
        throw err;
      }

      const persistedDeparture =
        availability.departure ||
        (departureId && departure?.isPersisted !== false ? departure : null);

      // Step 2: Live-verify promo code if provided & compute server-verified USD total
      const prePromoPricing = calculateDetailedBookingPrice({
        tour: availability.tour,
        departure: persistedDeparture,
        packageTier,
        guestBreakdown: breakdown,
        guests: requestedGuests,
        selectedAddOnIds,
        promo: null,
      });

      let verifiedPromo = null;
      const candidateCode = promoCode || promo?.code || null;
      if (candidateCode) {
        const promoCheck = await promoService.validatePromoCode(candidateCode, prePromoPricing.subtotal);
        if (promoCheck.valid) {
          verifiedPromo = promoCheck.promo;
        }
      }

      const livePricing = verifiedPromo
        ? calculateDetailedBookingPrice({
            tour: availability.tour,
            departure: persistedDeparture,
            packageTier,
            guestBreakdown: breakdown,
            guests: requestedGuests,
            selectedAddOnIds,
            promo: verifiedPromo,
          })
        : prePromoPricing;

      // Step 3: Authorize simulated Stripe payment for verified USD total
      const payment = await paymentService.processSimulatedPayment({
        amount: livePricing.total,
        currency: 'USD',
        cardholderName: cardDetails?.cardholderName,
        cardNumber: cardDetails?.cardNumber,
        expiry: cardDetails?.expiry,
        cvc: cardDetails?.cvc,
        billingEmail: cardDetails?.billingEmail,
        idempotencyKey: lockKey,
      });

      // Step 4: Commit atomic Firestore booking + seat/hold/promo/auditLog transaction
      try {
        const booking = await firestoreService.createBookingTransaction({
          tourId,
          userId,
          guests: requestedGuests,
          guestBreakdown: breakdown,
          checkIn: effectiveCheckIn,
          departureId: availability.departure?.id || departureId || null,
          holdId: effectiveHoldId,
          packageTier,
          passengers,
          selectedAddOnIds,
          promoCode: verifiedPromo?.code || null,
          pickupLocation,
          specialRequests,
          cancellationPolicySnapshot,
          pricingBuilder: calculateBookingPrice,
          payment,
        });

        set((state) => ({
          currentBooking: booking,
          bookings: [booking, ...state.bookings.filter((b) => b.id !== booking.id)],
          activeHold: null,
          loading: false,
          error: null,
        }));

        return { booking, payment };
      } catch (txErr) {
        // Step 5: Race condition or transaction rejection after payment -> automatic refund
        const refundReason =
          txErr?.code === 'insufficient_seats'
            ? 'seats_sold_out_race_condition'
            : 'booking_transaction_failed';

        const refund = await paymentService.simulateRefund(payment.paymentIntentId, {
          reason: refundReason,
        });

        const refundMsg =
          txErr?.code === 'insufficient_seats'
            ? `Seats sold out while your payment was processing (${txErr.message}). Your payment (${payment.paymentIntentId}) has been automatically refunded (${refund.refundId}) and no booking was created.`
            : `We could not finalize your reservation (${txErr?.message || 'transaction error'}). Your payment (${payment.paymentIntentId}) has been automatically refunded (${refund.refundId}).`;

        const refundError = new Error(refundMsg, { cause: txErr });
        refundError.code = 'payment_refunded';
        refundError.refund = refund;
        throw refundError;
      }
    } catch (err) {
      const msg = err?.message || 'Checkout failed. Please try again.';
      set({ error: msg, loading: false });
      const wrapped = new Error(msg, { cause: err });
      wrapped.code = err?.code;
      wrapped.refund = err?.refund;
      wrapped.fieldErrors = err?.fieldErrors;
      throw wrapped;
    } finally {
      inFlightCheckouts.delete(lockKey);
    }
  },

  createBooking: async ({ tourId, userId, guests, checkIn, payment, ...rest }) => {
    if (!tourId) throw new Error('Tour ID is required.');
    if (!userId) throw new Error('Please sign in to complete your booking.');
    if (!payment || payment.paymentStatus !== 'paid') {
      throw new Error('Completed payment authorization is required before creating a booking.');
    }

    set({ loading: true, error: null });
    try {
      const booking = await firestoreService.createBookingTransaction({
        tourId,
        userId,
        guests,
        checkIn,
        pricingBuilder: calculateBookingPrice,
        payment,
        ...rest,
      });

      set((state) => ({
        currentBooking: booking,
        bookings: [booking, ...state.bookings.filter((b) => b.id !== booking.id)],
        loading: false,
      }));

      return booking;
    } catch (err) {
      const msg = err?.message || 'Booking failed. Please try again.';
      set({ error: msg, loading: false });
      const wrapped = new Error(msg, { cause: err });
      wrapped.code = err?.code;
      throw wrapped;
    }
  },

  cancelBooking: async (bookingId, userId, { policyRefund = null } = {}) => {
    set({ loading: true, error: null });
    try {
      const existing =
        get().bookings.find((b) => b.id === bookingId) ||
        (await firestoreService.getById('bookings', bookingId, { fromServer: true }));

      const computedPolicyRefund =
        policyRefund ||
        (existing
          ? calculateCancellationRefund({
              checkIn: existing.checkIn,
              totalPaid: Number(existing.pricing?.total) || 0,
              policyType: existing.cancellationPolicySnapshot?.policyType || 'moderate',
            })
          : null);

      let refundId = null;
      if (
        existing?.paymentIntentId &&
        computedPolicyRefund &&
        computedPolicyRefund.refundAmount > 0
      ) {
        try {
          const simRefund = await paymentService.simulateRefund(existing.paymentIntentId, {
            reason: 'customer_cancellation',
            latencyMs: 150,
          });
          refundId = simRefund.refundId;
        } catch {
          // Legacy bookings without valid pi_sim_ intent still cancel cleanly
        }
      }

      const result = await firestoreService.cancelBookingTransaction(bookingId, userId, {
        policyRefund: computedPolicyRefund,
        refundId,
      });

      set((state) => ({
        bookings: state.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: 'cancelled',
                refundStatus: result.refundStatus,
                refund: result.refund,
              }
            : b
        ),
        currentBooking:
          state.currentBooking?.id === bookingId
            ? {
                ...state.currentBooking,
                status: 'cancelled',
                refundStatus: result.refundStatus,
                refund: result.refund,
              }
            : state.currentBooking,
        loading: false,
      }));

      return result;
    } catch (err) {
      const msg = err?.message || 'Failed to cancel booking.';
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  rescheduleBooking: async ({ bookingId, userId, newDepartureId = null, newCheckIn = null }) => {
    set({ loading: true, error: null });
    try {
      const result = await firestoreService.rescheduleBookingTransaction({
        bookingId,
        userId,
        newDepartureId,
        newCheckIn,
      });

      set((state) => ({
        bookings: state.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                departureId: result.departureId,
                checkIn: result.checkIn,
                rescheduleCount: result.rescheduleCount,
              }
            : b
        ),
        currentBooking:
          state.currentBooking?.id === bookingId
            ? {
                ...state.currentBooking,
                departureId: result.departureId,
                checkIn: result.checkIn,
                rescheduleCount: result.rescheduleCount,
              }
            : state.currentBooking,
        loading: false,
      }));

      return result;
    } catch (err) {
      const msg = err?.message || 'Failed to reschedule booking.';
      set({ error: msg, loading: false });
      const wrapped = new Error(msg, { cause: err });
      wrapped.code = err?.code;
      throw wrapped;
    }
  },

  updatePassengers: async (bookingId, userId, { passengers, pickupLocation, specialRequests }) => {
    set({ loading: true, error: null });
    try {
      const result = await firestoreService.updateBookingPassengers(bookingId, userId, {
        passengers,
        pickupLocation,
        specialRequests,
      });

      set((state) => ({
        bookings: state.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                passengers: result.passengers,
                pickupLocation: result.pickupLocation,
                specialRequests: result.specialRequests,
              }
            : b
        ),
        currentBooking:
          state.currentBooking?.id === bookingId
            ? {
                ...state.currentBooking,
                passengers: result.passengers,
                pickupLocation: result.pickupLocation,
                specialRequests: result.specialRequests,
              }
            : state.currentBooking,
        loading: false,
      }));

      return result;
    } catch (err) {
      const msg = err?.message || 'Failed to update passenger details.';
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  getBookingById: async (bookingId) => {
    if (!bookingId) return null;
    set({ loading: true, error: null });
    try {
      const booking = await firestoreService.getById('bookings', bookingId, { fromServer: true });
      if (booking) {
        set((state) => ({
          currentBooking: booking,
          bookings: state.bookings.some((b) => b.id === booking.id)
            ? state.bookings.map((b) => (b.id === booking.id ? booking : b))
            : [booking, ...state.bookings],
          loading: false,
        }));
      } else {
        set({ loading: false });
      }
      return booking;
    } catch (err) {
      const msg = err?.message || 'Failed to load booking details.';
      set({ error: msg, loading: false });
      throw new Error(msg, { cause: err });
    }
  },

  fetchUserBookings: async (uid) => {
    if (!uid) return;
    set({ loading: true, error: null });
    try {
      const data = await firestoreService.query('bookings', [
        { field: 'userId', operator: '==', value: uid },
      ]);
      // Sort client-side by createdAt desc to avoid requiring a composite Firestore index
      const sorted = [...data].sort(
        (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      );
      set({ bookings: sorted, loading: false });
    } catch (err) {
      set({ error: err?.message || 'Failed to load bookings', loading: false });
    }
  },

  clearBooking: () => set({ currentBooking: null }),
  clearError: () => set({ error: null }),
}));
