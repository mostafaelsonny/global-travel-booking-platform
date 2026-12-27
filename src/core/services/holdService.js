import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { computeDepartureStatus } from './departureService';

export const HOLD_DURATION_MS = 10 * 60 * 1000; // 10 minutes

export function getRemainingHoldSeconds(hold, nowMs = Date.now()) {
  if (!hold || hold.status !== 'active') return 0;
  let expiresMs = Number(hold.expiresAtMs);
  if (!Number.isFinite(expiresMs) && hold.expiresAt) {
    expiresMs = Date.parse(hold.expiresAt);
  }
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
}

export function isHoldActive(hold, nowMs = Date.now()) {
  return Boolean(hold && hold.status === 'active' && getRemainingHoldSeconds(hold, nowMs) > 0);
}

export async function acquireHold({ tourId, departureId = null, userId, seats = 1 }) {
  if (!tourId) throw new Error('Tour ID is required to hold seats.');
  if (!userId) throw new Error('Sign in is required to hold seats.');

  const requestedSeats = Math.max(1, Math.floor(Number(seats) || 1));
  if (requestedSeats > 50) {
    const err = new Error('Cannot hold more than 50 seats per reservation.');
    err.code = 'max_guests_exceeded';
    throw err;
  }

  const holdRef = doc(collection(db, 'holds'));
  const expiresAtMs = Date.now() + HOLD_DURATION_MS;
  const expiresAt = new Date(expiresAtMs).toISOString();

  try {
    return await runTransaction(db, async (transaction) => {
      if (departureId) {
        const depRef = doc(db, 'departures', departureId);
        const depSnap = await transaction.get(depRef);
        if (!depSnap.exists()) {
          const err = new Error('Selected departure slot no longer exists.');
          err.code = 'departure_not_found';
          throw err;
        }
        const dep = depSnap.data();
        if (dep.status === 'cancelled') {
          const err = new Error('This departure has been cancelled.');
          err.code = 'departure_cancelled';
          throw err;
        }
        const totalCap = Math.max(0, Math.floor(Number(dep.totalCapacity) || 0));
        const booked = Math.max(0, Math.floor(Number(dep.bookedSeats) || 0));
        const held = Math.max(0, Math.floor(Number(dep.heldSeats) || 0));
        const available = Math.max(0, totalCap - booked - held);

        if (available < requestedSeats) {
          const err = new Error(
            available === 0
              ? 'This departure is sold out or all remaining seats are currently held.'
              : `Only ${available} seat${available === 1 ? '' : 's'} available on this departure.`
          );
          err.code = 'insufficient_seats';
          err.seatsLeft = available;
          throw err;
        }

        const nextHeld = held + requestedSeats;
        const nextStatus = computeDepartureStatus(totalCap, booked, nextHeld, dep.status);
        transaction.update(depRef, {
          heldSeats: nextHeld,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        const tourRef = doc(db, 'tours', tourId);
        const tourSnap = await transaction.get(tourRef);
        if (!tourSnap.exists()) {
          const err = new Error('Tour not found.');
          err.code = 'tour_not_found';
          throw err;
        }
        const seatsLeft = Math.max(0, Math.floor(Number(tourSnap.data().seatsLeft) || 0));
        if (seatsLeft < requestedSeats) {
          const err = new Error(
            seatsLeft === 0
              ? 'This tour is currently sold out.'
              : `Only ${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} remaining for this tour.`
          );
          err.code = 'insufficient_seats';
          err.seatsLeft = seatsLeft;
          throw err;
        }
      }

      const holdPayload = {
        tourId,
        departureId: departureId || null,
        userId,
        seats: requestedSeats,
        status: 'active',
        expiresAt,
        expiresAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      transaction.set(holdRef, holdPayload);
      return { id: holdRef.id, ...holdPayload };
    });
  } catch (err) {
    if (err?.code) throw err;
    throw new Error(err?.message || 'Failed to place seat hold.', { cause: err });
  }
}

export async function releaseHold(holdId, userId = null) {
  if (!holdId) return { released: false, status: 'missing' };

  const holdRef = doc(db, 'holds', holdId);
  try {
    return await runTransaction(db, async (transaction) => {
      const holdSnap = await transaction.get(holdRef);
      if (!holdSnap.exists()) {
        return { released: false, status: 'missing' };
      }

      const hold = holdSnap.data();
      if (userId && hold.userId !== userId) {
        const err = new Error('Unauthorized to release this seat hold.');
        err.code = 'unauthorized';
        throw err;
      }

      if (hold.status !== 'active') {
        return { released: false, status: hold.status };
      }

      if (hold.departureId) {
        const depRef = doc(db, 'departures', hold.departureId);
        const depSnap = await transaction.get(depRef);
        if (depSnap.exists()) {
          const dep = depSnap.data();
          const totalCap = Math.max(1, Math.floor(Number(dep.totalCapacity) || 1));
          const booked = Math.max(0, Math.floor(Number(dep.bookedSeats) || 0));
          const held = Math.max(0, Math.floor(Number(dep.heldSeats) || 0));
          const seatsToFree = Math.max(0, Math.floor(Number(hold.seats) || 0));
          const nextHeld = Math.max(0, held - seatsToFree);
          const nextStatus = computeDepartureStatus(totalCap, booked, nextHeld, dep.status);

          transaction.update(depRef, {
            heldSeats: nextHeld,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }

      transaction.update(holdRef, {
        status: 'released',
        updatedAt: serverTimestamp(),
      });

      return { released: true, id: holdId, status: 'released' };
    });
  } catch (err) {
    if (err?.code) throw err;
    throw new Error(err?.message || 'Failed to release seat hold.', { cause: err });
  }
}

export const holdService = {
  HOLD_DURATION_MS,
  getRemainingHoldSeconds,
  isHoldActive,
  acquireHold,
  releaseHold,
};
