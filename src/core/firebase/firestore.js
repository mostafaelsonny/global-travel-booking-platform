import {
  collection,
  doc,
  getDocs,
  getDoc,
  getDocFromServer,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db } from './config';
import { verifyPaymentProof } from '../services/paymentService';
import {
  calculateDetailedBookingPrice,
  normalizeGuestBreakdown,
} from '../utils/pricing';
import {
  calculateCancellationRefund,
  getTourCancellationPolicy,
} from '../utils/cancellationPolicy';
import { generateCheckInToken } from '../utils/qrCode';
import { computeDepartureStatus } from '../services/departureService';
import { evaluatePromoEligibility, normalizePromoCode } from '../services/promoService';

const ALLOWED_PASSENGER_TYPES = new Set(['adult', 'child', 'infant']);
const ALLOWED_ADMIN_CHECKIN_STATUSES = new Set(['checked_in', 'completed', 'no_show']);

function sanitizePassengerList(passengers) {
  if (!Array.isArray(passengers)) return [];
  return passengers.slice(0, 50).map((p, idx) => {
    const type = ALLOWED_PASSENGER_TYPES.has(String(p?.type || '').toLowerCase())
      ? String(p.type).toLowerCase()
      : 'adult';
    return {
      fullName: String(p?.fullName || `Guest ${idx + 1}`).trim().slice(0, 120),
      type,
      passportOrId: String(p?.passportOrId || '').trim().slice(0, 60),
      dietary: String(p?.dietary || '').trim().slice(0, 160),
      pickupHotel: String(p?.pickupHotel || '').trim().slice(0, 180),
    };
  });
}

function sanitizeCancellationSnapshot(snapshot, tour, checkIn, totalPaid) {
  const policy = getTourCancellationPolicy(
    snapshot?.policyType ? { cancellationPolicy: snapshot.policyType } : tour
  );
  const preview = calculateCancellationRefund({
    checkIn,
    totalPaid,
    policyType: policy.id,
  });

  return {
    policyType: policy.id,
    policyLabel: policy.label,
    shortDescription: policy.shortDescription,
    freeCancelDeadlineIso: snapshot?.freeCancelDeadlineIso ?? preview.freeCancelDeadlineIso,
  };
}

export const firestoreService = {
  async getAll(collectionName) {
    const snapshot = await getDocs(collection(db, collectionName));
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  // Uses cache-first by default; pass { fromServer: true } when fresh server data is required (e.g. role check)
  async getById(collectionName, id, { fromServer = false } = {}) {
    if (!id) return null;
    const docRef = doc(db, collectionName, id);
    try {
      const docSnap = fromServer ? await getDocFromServer(docRef) : await getDoc(docRef);
      return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } : null;
    } catch {
      if (fromServer) {
        // Fallback to cache if offline
        const cached = await getDoc(docRef);
        return cached.exists() ? { id: cached.id, ...cached.data() } : null;
      }
      return null;
    }
  },

  async add(collectionName, data) {
    const docRef = await addDoc(collection(db, collectionName), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  },

  async addWithId(collectionName, id, data) {
    const docRef = doc(db, collectionName, id);
    await setDoc(
      docRef,
      {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  },

  async update(collectionName, id, data) {
    const docRef = doc(db, collectionName, id);
    await updateDoc(docRef, {
      ...data,
      updatedAt: serverTimestamp(),
    });
  },

  async delete(collectionName, id) {
    await deleteDoc(doc(db, collectionName, id));
  },

  async query(collectionName, filters = [], sortField = null, limitCount = null) {
    let q = collection(db, collectionName);
    const constraints = [];

    filters.forEach(({ field, operator, value }) => {
      constraints.push(where(field, operator, value));
    });

    if (sortField) {
      constraints.push(orderBy(sortField.field, sortField.direction || 'asc'));
    }
    if (limitCount) {
      constraints.push(limit(limitCount));
    }

    q = query(q, ...constraints);
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  onSnapshot(collectionName, callback, onError) {
    return onSnapshot(
      collection(db, collectionName),
      (snapshot) => {
        const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        callback(data);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  onDocSnapshot(collectionName, docId, callback, onError) {
    return onSnapshot(
      doc(db, collectionName, docId),
      (docSnap) => {
        callback(docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } : null);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  // Pre-check live tour (and optional departure) availability directly from server before charging payment
  async checkTourAvailability(tourId, guests = 1, { departureId = null, holdId = null } = {}) {
    const requested = Math.max(1, Math.floor(Number(guests) || 1));
    const [tour, departure, hold] = await Promise.all([
      this.getById('tours', tourId, { fromServer: true }),
      departureId ? this.getById('departures', departureId, { fromServer: true }) : Promise.resolve(null),
      holdId ? this.getById('holds', holdId, { fromServer: true }) : Promise.resolve(null),
    ]);

    if (!tour) {
      return { available: false, seatsLeft: 0, requested, tour: null, departure: null };
    }

    const tourSeatsLeft = Math.max(0, Math.floor(Number(tour.seatsLeft) || 0));

    if (departureId) {
      if (!departure || departure.status === 'cancelled') {
        return { available: false, seatsLeft: 0, requested, tour, departure: null };
      }
      const totalCap = Math.max(0, Math.floor(Number(departure.totalCapacity) || 0));
      const booked = Math.max(0, Math.floor(Number(departure.bookedSeats) || 0));
      const held = Math.max(0, Math.floor(Number(departure.heldSeats) || 0));
      const ownHeld =
        hold && hold.status === 'active' && hold.departureId === departureId
          ? Math.max(0, Math.floor(Number(hold.seats) || 0))
          : 0;
      const depAvailable = Math.max(0, totalCap - booked - Math.max(0, held - ownHeld));
      const effectiveSeatsLeft = Math.min(tourSeatsLeft, depAvailable);

      return {
        available: effectiveSeatsLeft >= requested,
        seatsLeft: effectiveSeatsLeft,
        requested,
        tour,
        departure,
      };
    }

    return {
      available: tourSeatsLeft >= requested,
      seatsLeft: tourSeatsLeft,
      requested,
      tour,
      departure: null,
    };
  },

  // Atomic transaction to create a paid booking, decrement tour/departure seats,
  // convert hold, increment promo redemptions, and write an immutable audit log.
  async createBookingTransaction({
    tourId,
    userId,
    guests,
    checkIn,
    pricingBuilder,
    payment,
    departureId = null,
    holdId = null,
    packageTier = 'standard',
    guestBreakdown = null,
    passengers = [],
    selectedAddOnIds = [],
    selectedAddOns = null,
    promoCode = null,
    pickupLocation = '',
    specialRequests = '',
    cancellationPolicySnapshot = null,
  }) {
    const paymentCheck = verifyPaymentProof(payment);
    if (!paymentCheck.valid) {
      const err = new Error(paymentCheck.error || 'Verified payment is required before booking.');
      err.code = 'payment_required';
      throw err;
    }

    const normalizedPromo = promoCode ? normalizePromoCode(promoCode) : null;
    const tourRef = doc(db, 'tours', tourId);
    const depRef = departureId ? doc(db, 'departures', departureId) : null;
    const holdRef = holdId ? doc(db, 'holds', holdId) : null;
    const promoRef = normalizedPromo ? doc(db, 'promoCodes', normalizedPromo) : null;
    const bookingRefDoc = doc(collection(db, 'bookings'));
    const auditRefDoc = doc(collection(db, 'auditLogs'));

    return await runTransaction(db, async (transaction) => {
      // --- ALL READS FIRST (Firestore transaction requirement) ---
      const tourSnap = await transaction.get(tourRef);
      const depSnap = depRef ? await transaction.get(depRef) : null;
      const holdSnap = holdRef ? await transaction.get(holdRef) : null;
      const promoSnap = promoRef ? await transaction.get(promoRef) : null;

      if (!tourSnap.exists()) {
        const err = new Error('Tour not found in database.');
        err.code = 'tour_not_found';
        throw err;
      }

      const tour = { id: tourSnap.id, ...tourSnap.data() };
      const breakdown = normalizeGuestBreakdown(guestBreakdown, guests);
      const requested = breakdown.seatedGuests;

      if (requested > 50 || breakdown.totalTravelers > 50) {
        const err = new Error('A maximum of 50 guests can be booked per reservation.');
        err.code = 'max_guests_exceeded';
        throw err;
      }

      const tourAvailable = Math.max(0, Math.floor(Number(tour.seatsLeft) || 0));
      if (tourAvailable < requested) {
        const err = new Error(
          tourAvailable === 0
            ? 'This tour just sold out.'
            : `Only ${tourAvailable} seat${tourAvailable === 1 ? '' : 's'} remaining for this tour.`
        );
        err.code = 'insufficient_seats';
        err.seatsLeft = tourAvailable;
        throw err;
      }

      // Inspect user's own active hold (so their held seats are not double-counted)
      let activeHold = null;
      let ownHeldSeatsOnDeparture = 0;
      if (holdSnap && holdSnap.exists()) {
        const hData = holdSnap.data();
        const isOwnedActive =
          hData.userId === userId &&
          hData.status === 'active' &&
          hData.tourId === tourId &&
          (!departureId || hData.departureId === departureId);
        if (isOwnedActive) {
          activeHold = hData;
          if (departureId && hData.departureId === departureId) {
            ownHeldSeatsOnDeparture = Math.max(0, Math.floor(Number(hData.seats) || 0));
          }
        }
      }

      // Validate departure slot if provided
      let departure = null;
      let nextDepBooked = 0;
      let nextDepHeld = 0;
      let nextDepStatus = 'open';
      if (depRef) {
        if (!depSnap || !depSnap.exists()) {
          const err = new Error('Selected departure slot no longer exists.');
          err.code = 'departure_not_found';
          throw err;
        }
        departure = { id: depSnap.id, ...depSnap.data() };
        if (departure.status === 'cancelled') {
          const err = new Error('Selected departure has been cancelled.');
          err.code = 'departure_cancelled';
          throw err;
        }
        if (departure.tourId && departure.tourId !== tourId) {
          const err = new Error('Selected departure does not belong to this tour.');
          err.code = 'departure_mismatch';
          throw err;
        }
        const totalCap = Math.max(0, Math.floor(Number(departure.totalCapacity) || 0));
        const booked = Math.max(0, Math.floor(Number(departure.bookedSeats) || 0));
        const held = Math.max(0, Math.floor(Number(departure.heldSeats) || 0));
        const availableForUser = Math.max(
          0,
          totalCap - booked - Math.max(0, held - ownHeldSeatsOnDeparture)
        );

        if (availableForUser < requested) {
          const err = new Error(
            availableForUser === 0
              ? 'This departure just sold out.'
              : `Only ${availableForUser} seat${availableForUser === 1 ? '' : 's'} remaining on this departure.`
          );
          err.code = 'insufficient_seats';
          err.seatsLeft = availableForUser;
          throw err;
        }

        nextDepBooked = booked + requested;
        nextDepHeld = Math.max(0, held - ownHeldSeatsOnDeparture);
        nextDepStatus = computeDepartureStatus(totalCap, nextDepBooked, nextDepHeld, departure.status);
      }

      // Compute itemized pricing & atomically validate promo code if supplied
      const resolvedAddOnIds =
        Array.isArray(selectedAddOnIds) && selectedAddOnIds.length > 0
          ? selectedAddOnIds
          : Array.isArray(selectedAddOns)
          ? selectedAddOns.map((a) => (typeof a === 'string' ? a : a?.id)).filter(Boolean)
          : [];

      const isLegacySimpleFlow =
        typeof pricingBuilder === 'function' &&
        !departure &&
        packageTier === 'standard' &&
        !guestBreakdown &&
        resolvedAddOnIds.length === 0 &&
        !normalizedPromo;

      let appliedPromoDoc = null;
      let pricing;

      if (isLegacySimpleFlow) {
        pricing = pricingBuilder(tour, requested);
      } else {
        const prePromoPricing = calculateDetailedBookingPrice({
          tour,
          departure,
          packageTier,
          guestBreakdown: breakdown,
          guests: requested,
          selectedAddOnIds: resolvedAddOnIds,
          promo: null,
        });

        let validPromo = null;
        if (promoSnap && promoSnap.exists()) {
          const promoData = { id: promoSnap.id, ...promoSnap.data() };
          const promoCheck = evaluatePromoEligibility(promoData, prePromoPricing.subtotal);
          if (promoCheck.valid) {
            validPromo = promoCheck.promo;
            appliedPromoDoc = promoData;
          }
        }

        pricing = validPromo
          ? calculateDetailedBookingPrice({
              tour,
              departure,
              packageTier,
              guestBreakdown: breakdown,
              guests: requested,
              selectedAddOnIds: resolvedAddOnIds,
              promo: validPromo,
            })
          : prePromoPricing;
      }

      const resolvedCheckIn = checkIn || departure?.startDate || new Date().toISOString();
      const bookingRef = `ST-${Date.now().toString(36).toUpperCase()}`;
      const checkInToken = generateCheckInToken(bookingRef);
      const sanitizedPassengers = sanitizePassengerList(passengers);
      const policySnapshot = sanitizeCancellationSnapshot(
        cancellationPolicySnapshot,
        tour,
        resolvedCheckIn,
        pricing.total
      );

      const bookingPayload = {
        tourId,
        userId,
        guests: requested,
        totalTravelers: breakdown.totalTravelers,
        guestBreakdown: {
          adults: breakdown.adults,
          children: breakdown.children,
          infants: breakdown.infants,
        },
        checkIn: resolvedCheckIn,
        departureId: departure?.id || null,
        holdId: activeHold ? holdId : null,
        packageTier: pricing.packageTier || packageTier || 'standard',
        selectedAddOns: Array.isArray(pricing.addOns) ? pricing.addOns : [],
        promoCode: pricing.promoCode || null,
        promoDiscount: Number(pricing.promoDiscount) || 0,
        passengers: sanitizedPassengers,
        pickupLocation: String(pickupLocation || '').trim().slice(0, 220),
        specialRequests: String(specialRequests || '').trim().slice(0, 1000),
        cancellationPolicySnapshot: policySnapshot,
        checkInToken,
        pricing,
        tourTitle: tour.title,
        tourImage: tour.image || '',
        tourDuration: tour.duration || '',
        tourLocation:
          tour.location ||
          [tour.city, tour.country].filter(Boolean).join(', ') ||
          'International Destination',
        status: 'confirmed',
        bookingRef,
        rescheduleCount: 0,
        paymentStatus: 'paid',
        paymentIntentId: payment.paymentIntentId,
        paymentBrand: payment.paymentBrand,
        paymentLast4: payment.paymentLast4,
        paidAt: payment.paidAt,
        cardholderName: payment.cardholderName.trim().slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // --- ALL WRITES ---
      transaction.set(bookingRefDoc, bookingPayload);

      transaction.update(tourRef, {
        seatsLeft: Math.max(0, tourAvailable - requested),
        updatedAt: serverTimestamp(),
      });

      if (depRef && departure) {
        transaction.update(depRef, {
          bookedSeats: nextDepBooked,
          heldSeats: nextDepHeld,
          status: nextDepStatus,
          updatedAt: serverTimestamp(),
        });
      }

      if (holdRef && activeHold) {
        transaction.update(holdRef, {
          status: 'converted',
          updatedAt: serverTimestamp(),
        });
      }

      if (promoRef && appliedPromoDoc) {
        transaction.update(promoRef, {
          usedCount: Math.max(0, Math.floor(Number(appliedPromoDoc.usedCount) || 0)) + 1,
          updatedAt: serverTimestamp(),
        });
      }

      transaction.set(auditRefDoc, {
        action: 'booking_created',
        entityType: 'booking',
        entityId: bookingRefDoc.id,
        bookingRef,
        actorUid: userId,
        tourId,
        departureId: departure?.id || null,
        metadata: {
          guests: requested,
          totalTravelers: breakdown.totalTravelers,
          packageTier: bookingPayload.packageTier,
          totalUsd: pricing.total,
          promoCode: pricing.promoCode || null,
        },
        createdAt: serverTimestamp(),
      });

      return { id: bookingRefDoc.id, ...bookingPayload };
    });
  },

  // Atomic transaction to cancel booking with policy-aware refund,
  // restore seats on tour AND departure, and write immutable audit log.
  async cancelBookingTransaction(bookingId, userId, { policyRefund = null, refundId = null } = {}) {
    const bookingDocRef = doc(db, 'bookings', bookingId);
    const auditRefDoc = doc(collection(db, 'auditLogs'));

    return await runTransaction(db, async (transaction) => {
      const bookingSnap = await transaction.get(bookingDocRef);
      if (!bookingSnap.exists()) {
        throw new Error('Booking not found.');
      }
      const booking = bookingSnap.data();
      if (booking.userId !== userId) {
        throw new Error('Unauthorized to cancel this booking.');
      }
      if (booking.status !== 'confirmed') {
        throw new Error('Only confirmed bookings can be cancelled.');
      }

      const tourRef = doc(db, 'tours', booking.tourId);
      const depRef = booking.departureId ? doc(db, 'departures', booking.departureId) : null;

      const tourSnap = await transaction.get(tourRef);
      const depSnap = depRef ? await transaction.get(depRef) : null;

      const computedRefund =
        policyRefund && typeof policyRefund === 'object'
          ? policyRefund
          : calculateCancellationRefund({
              checkIn: booking.checkIn,
              totalPaid: Number(booking.pricing?.total) || 0,
              policyType: booking.cancellationPolicySnapshot?.policyType || 'moderate',
            });

      const refundPercent = Math.min(100, Math.max(0, Number(computedRefund.refundPercent) || 0));
      const refundAmount = Math.max(0, Number(computedRefund.refundAmount) || 0);
      const penaltyAmount = Math.max(0, Number(computedRefund.penaltyAmount) || 0);
      const refundStatus =
        refundPercent >= 100
          ? 'refunded'
          : refundPercent > 0
          ? 'partial_refund'
          : 'non_refundable';

      const refundRecord = {
        amount: refundAmount,
        penalty: penaltyAmount,
        percent: refundPercent,
        refundId: refundId || null,
        policyType: computedRefund.policyType || booking.cancellationPolicySnapshot?.policyType || 'moderate',
        tierLabel: computedRefund.tierLabel || '',
      };

      const guestsToRestore = Math.max(1, Math.floor(Number(booking.guests) || 1));

      transaction.update(bookingDocRef, {
        status: 'cancelled',
        refundStatus,
        refund: refundRecord,
        cancelledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (tourSnap.exists()) {
        const tour = tourSnap.data();
        const maxSeats = Number(tour.totalSeats) || 100;
        const nextSeats = Math.min(maxSeats, (Number(tour.seatsLeft) || 0) + guestsToRestore);
        transaction.update(tourRef, {
          seatsLeft: nextSeats,
          updatedAt: serverTimestamp(),
        });
      }

      if (depRef && depSnap && depSnap.exists()) {
        const dep = depSnap.data();
        const totalCap = Math.max(1, Math.floor(Number(dep.totalCapacity) || 1));
        const nextBooked = Math.max(0, (Number(dep.bookedSeats) || 0) - guestsToRestore);
        const held = Math.max(0, Math.floor(Number(dep.heldSeats) || 0));
        const nextStatus = computeDepartureStatus(totalCap, nextBooked, held, dep.status);
        transaction.update(depRef, {
          bookedSeats: nextBooked,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      transaction.set(auditRefDoc, {
        action: 'booking_cancelled',
        entityType: 'booking',
        entityId: bookingId,
        bookingRef: booking.bookingRef || '',
        actorUid: userId,
        tourId: booking.tourId,
        departureId: booking.departureId || null,
        metadata: {
          refundStatus,
          ...refundRecord,
        },
        createdAt: serverTimestamp(),
      });

      return {
        id: bookingId,
        status: 'cancelled',
        refundStatus,
        refund: refundRecord,
      };
    });
  },

  // Atomic transaction to reschedule a confirmed booking to a new departure / travel date
  async rescheduleBookingTransaction({ bookingId, userId, newDepartureId = null, newCheckIn = null }) {
    if (!bookingId) throw new Error('Booking ID is required.');
    if (!userId) throw new Error('Sign in is required to reschedule a booking.');

    const bookingDocRef = doc(db, 'bookings', bookingId);
    const auditRefDoc = doc(collection(db, 'auditLogs'));

    return await runTransaction(db, async (transaction) => {
      const bookingSnap = await transaction.get(bookingDocRef);
      if (!bookingSnap.exists()) {
        const err = new Error('Booking not found.');
        err.code = 'booking_not_found';
        throw err;
      }

      const booking = bookingSnap.data();
      if (booking.userId !== userId) {
        const err = new Error('Unauthorized to reschedule this booking.');
        err.code = 'unauthorized';
        throw err;
      }
      if (booking.status !== 'confirmed') {
        const err = new Error('Only confirmed bookings can be rescheduled.');
        err.code = 'invalid_status';
        throw err;
      }

      const oldDepId = booking.departureId || null;
      const targetDepId = newDepartureId || null;
      const switchingDepartures = Boolean(oldDepId !== targetDepId);

      const oldDepRef = oldDepId && switchingDepartures ? doc(db, 'departures', oldDepId) : null;
      const newDepRef = targetDepId && switchingDepartures ? doc(db, 'departures', targetDepId) : null;
      const sameDepRef = targetDepId && !switchingDepartures ? doc(db, 'departures', targetDepId) : null;

      const oldDepSnap = oldDepRef ? await transaction.get(oldDepRef) : null;
      const newDepSnap = newDepRef ? await transaction.get(newDepRef) : null;
      const sameDepSnap = sameDepRef ? await transaction.get(sameDepRef) : null;

      const guests = Math.max(1, Math.floor(Number(booking.guests) || 1));

      let targetDepData = null;
      if (newDepRef) {
        if (!newDepSnap || !newDepSnap.exists()) {
          const err = new Error('Target departure slot not found.');
          err.code = 'departure_not_found';
          throw err;
        }
        targetDepData = newDepSnap.data();
        if (targetDepData.status === 'cancelled') {
          const err = new Error('Target departure has been cancelled.');
          err.code = 'departure_cancelled';
          throw err;
        }
        if (targetDepData.tourId && targetDepData.tourId !== booking.tourId) {
          const err = new Error('Cannot reschedule to a departure from a different tour.');
          err.code = 'departure_mismatch';
          throw err;
        }
        const totalCap = Math.max(0, Math.floor(Number(targetDepData.totalCapacity) || 0));
        const booked = Math.max(0, Math.floor(Number(targetDepData.bookedSeats) || 0));
        const held = Math.max(0, Math.floor(Number(targetDepData.heldSeats) || 0));
        const available = Math.max(0, totalCap - booked - held);

        if (available < guests) {
          const err = new Error(
            available === 0
              ? 'Selected departure is sold out.'
              : `Only ${available} seat${available === 1 ? '' : 's'} remaining on the selected departure.`
          );
          err.code = 'insufficient_seats';
          err.seatsLeft = available;
          throw err;
        }
      } else if (sameDepSnap && sameDepSnap.exists()) {
        targetDepData = sameDepSnap.data();
      }

      const resolvedCheckInRaw = newCheckIn || targetDepData?.startDate;
      if (!resolvedCheckInRaw || Number.isNaN(Date.parse(resolvedCheckInRaw))) {
        const err = new Error('A valid new travel date is required.');
        err.code = 'invalid_date';
        throw err;
      }
      const resolvedCheckIn = new Date(resolvedCheckInRaw).toISOString();
      const nextRescheduleCount = (Number(booking.rescheduleCount) || 0) + 1;

      if (oldDepRef && oldDepSnap && oldDepSnap.exists()) {
        const oldDep = oldDepSnap.data();
        const totalCap = Math.max(1, Math.floor(Number(oldDep.totalCapacity) || 1));
        const nextBooked = Math.max(0, (Number(oldDep.bookedSeats) || 0) - guests);
        const held = Math.max(0, Math.floor(Number(oldDep.heldSeats) || 0));
        transaction.update(oldDepRef, {
          bookedSeats: nextBooked,
          status: computeDepartureStatus(totalCap, nextBooked, held, oldDep.status),
          updatedAt: serverTimestamp(),
        });
      }

      if (newDepRef && targetDepData) {
        const totalCap = Math.max(1, Math.floor(Number(targetDepData.totalCapacity) || 1));
        const nextBooked = (Number(targetDepData.bookedSeats) || 0) + guests;
        const held = Math.max(0, Math.floor(Number(targetDepData.heldSeats) || 0));
        transaction.update(newDepRef, {
          bookedSeats: nextBooked,
          status: computeDepartureStatus(totalCap, nextBooked, held, targetDepData.status),
          updatedAt: serverTimestamp(),
        });
      }

      transaction.update(bookingDocRef, {
        departureId: targetDepId,
        checkIn: resolvedCheckIn,
        rescheduledAt: serverTimestamp(),
        rescheduleCount: nextRescheduleCount,
        updatedAt: serverTimestamp(),
      });

      transaction.set(auditRefDoc, {
        action: 'booking_rescheduled',
        entityType: 'booking',
        entityId: bookingId,
        bookingRef: booking.bookingRef || '',
        actorUid: userId,
        tourId: booking.tourId,
        departureId: targetDepId,
        metadata: {
          previousDepartureId: oldDepId,
          newDepartureId: targetDepId,
          previousCheckIn: booking.checkIn || null,
          newCheckIn: resolvedCheckIn,
          rescheduleCount: nextRescheduleCount,
        },
        createdAt: serverTimestamp(),
      });

      return {
        id: bookingId,
        departureId: targetDepId,
        checkIn: resolvedCheckIn,
        rescheduleCount: nextRescheduleCount,
      };
    });
  },

  // Update passenger manifest, pickup location, and special requests for a confirmed booking
  async updateBookingPassengers(
    bookingId,
    userId,
    { passengers = [], pickupLocation = '', specialRequests = '' } = {}
  ) {
    if (!bookingId) throw new Error('Booking ID is required.');
    if (!userId) throw new Error('Sign in is required.');

    const bookingDocRef = doc(db, 'bookings', bookingId);
    const auditRefDoc = doc(collection(db, 'auditLogs'));

    return await runTransaction(db, async (transaction) => {
      const bookingSnap = await transaction.get(bookingDocRef);
      if (!bookingSnap.exists()) {
        throw new Error('Booking not found.');
      }
      const booking = bookingSnap.data();
      if (booking.userId !== userId) {
        throw new Error('Unauthorized to update passengers on this booking.');
      }
      if (booking.status !== 'confirmed') {
        throw new Error('Only confirmed bookings can update passenger details.');
      }

      const sanitizedPassengers = sanitizePassengerList(passengers);
      const cleanPickup = String(pickupLocation ?? '').trim().slice(0, 220);
      const cleanRequests = String(specialRequests ?? '').trim().slice(0, 1000);

      transaction.update(bookingDocRef, {
        passengers: sanitizedPassengers,
        pickupLocation: cleanPickup,
        specialRequests: cleanRequests,
        updatedAt: serverTimestamp(),
      });

      transaction.set(auditRefDoc, {
        action: 'booking_passengers_updated',
        entityType: 'booking',
        entityId: bookingId,
        bookingRef: booking.bookingRef || '',
        actorUid: userId,
        tourId: booking.tourId,
        departureId: booking.departureId || null,
        metadata: {
          passengerCount: sanitizedPassengers.length,
        },
        createdAt: serverTimestamp(),
      });

      return {
        id: bookingId,
        passengers: sanitizedPassengers,
        pickupLocation: cleanPickup,
        specialRequests: cleanRequests,
      };
    });
  },

  // Admin check-in / completion / no-show transition with immutable audit log
  async checkInBookingTransaction({ bookingId, adminUid, nextStatus = 'checked_in' }) {
    if (!bookingId) throw new Error('Booking ID is required.');
    if (!adminUid) throw new Error('Admin identity is required.');
    if (!ALLOWED_ADMIN_CHECKIN_STATUSES.has(nextStatus)) {
      throw new Error(`Unsupported operational status: ${nextStatus}`);
    }

    const bookingDocRef = doc(db, 'bookings', bookingId);
    const auditRefDoc = doc(collection(db, 'auditLogs'));

    return await runTransaction(db, async (transaction) => {
      const bookingSnap = await transaction.get(bookingDocRef);
      if (!bookingSnap.exists()) {
        const err = new Error('Booking not found.');
        err.code = 'booking_not_found';
        throw err;
      }

      const booking = bookingSnap.data();
      if (booking.status === 'cancelled') {
        const err = new Error('Cannot check in a cancelled reservation.');
        err.code = 'booking_cancelled';
        throw err;
      }

      const updateData = {
        status: nextStatus,
        checkedInBy: adminUid,
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'checked_in' || !booking.checkedInAt) {
        updateData.checkedInAt = serverTimestamp();
      }

      transaction.update(bookingDocRef, updateData);

      transaction.set(auditRefDoc, {
        action: 'booking_status_updated',
        entityType: 'booking',
        entityId: bookingId,
        bookingRef: booking.bookingRef || '',
        actorUid: adminUid,
        tourId: booking.tourId,
        departureId: booking.departureId || null,
        metadata: {
          previousStatus: booking.status,
          nextStatus,
        },
        createdAt: serverTimestamp(),
      });

      return {
        id: bookingId,
        status: nextStatus,
        checkedInBy: adminUid,
      };
    });
  },

  // Saved traveler profiles under users/{uid}/travelers
  async getUserSavedTravelers(uid) {
    if (!uid) return [];
    try {
      const snapshot = await getDocs(collection(db, 'users', uid, 'travelers'));
      return snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || '')));
    } catch (err) {
      throw new Error('Failed to load saved travelers.', { cause: err });
    }
  },

  async saveUserTraveler(uid, traveler) {
    if (!uid) throw new Error('User ID is required.');
    const fullName = String(traveler?.fullName || '').trim().slice(0, 120);
    if (fullName.length < 2) {
      throw new Error('Traveler full name must be at least 2 characters.');
    }

    const type = ALLOWED_PASSENGER_TYPES.has(String(traveler?.type || '').toLowerCase())
      ? String(traveler.type).toLowerCase()
      : 'adult';

    const payload = {
      fullName,
      type,
      passportOrId: String(traveler?.passportOrId || '').trim().slice(0, 60),
      dietary: String(traveler?.dietary || '').trim().slice(0, 160),
      emergencyContact: String(traveler?.emergencyContact || '').trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    };

    try {
      if (traveler?.id) {
        const ref = doc(db, 'users', uid, 'travelers', traveler.id);
        await setDoc(ref, payload, { merge: true });
        return { id: traveler.id, ...payload };
      }
      const ref = await addDoc(collection(db, 'users', uid, 'travelers'), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      return { id: ref.id, ...payload };
    } catch (err) {
      throw new Error('Failed to save traveler profile.', { cause: err });
    }
  },

  async deleteUserTraveler(uid, travelerId) {
    if (!uid || !travelerId) throw new Error('User ID and traveler ID are required.');
    try {
      await deleteDoc(doc(db, 'users', uid, 'travelers', travelerId));
    } catch (err) {
      throw new Error('Failed to delete saved traveler.', { cause: err });
    }
  },

  async getAuditLogs(limitCount = 100) {
    try {
      const snapshot = await getDocs(collection(db, 'auditLogs'));
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      return items
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
        .slice(0, Math.max(1, limitCount));
    } catch (err) {
      throw new Error('Failed to fetch audit logs.', { cause: err });
    }
  },

  async batchWrite(operations) {
    const batch = writeBatch(db);
    operations.forEach(({ type, collectionName, id, data }) => {
      const ref = id ? doc(db, collectionName, id) : doc(collection(db, collectionName));
      if (type === 'set') batch.set(ref, { ...data, updatedAt: serverTimestamp() });
      else if (type === 'update') batch.update(ref, { ...data, updatedAt: serverTimestamp() });
      else if (type === 'delete') batch.delete(ref);
    });
    await batch.commit();
  },
};
