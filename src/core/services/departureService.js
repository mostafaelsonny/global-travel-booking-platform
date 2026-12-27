import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const CURATED_GUIDES = [
  'Elena Papadopoulos',
  'Marco Bellini',
  'Claire Beaumont',
  'Kenji Takahashi',
  'Sofia Al-Mansoor',
  'Mateo Alvarez',
  'Amara Okafor',
  'Henrik Lindqvist',
  'Nadia Benali',
  'Liam Gallagher',
];

const DEFAULT_OFFSETS_DAYS = [7, 19, 32, 47, 63, 79];
const DEFAULT_MULTIPLIERS = [1.0, 1.0, 1.1, 1.15, 1.0, 1.1];

function deterministicHash(input) {
  const str = String(input || 'sonny-tour');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function parseDurationDays(duration) {
  const match = String(duration || '').match(/(\d+)\s*day/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 30) return parsed;
  }
  return 5;
}

function formatDateKey(dateObj) {
  const y = dateObj.getUTCFullYear();
  const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function getDepartureAvailableSeats(departure) {
  if (!departure || departure.status === 'cancelled') return 0;
  const total = Math.max(0, Math.floor(Number(departure.totalCapacity) || 0));
  const booked = Math.max(0, Math.floor(Number(departure.bookedSeats) || 0));
  const held = Math.max(0, Math.floor(Number(departure.heldSeats) || 0));
  return Math.max(0, total - booked - held);
}

export function computeDepartureStatus(
  totalCapacity,
  bookedSeats = 0,
  heldSeats = 0,
  currentStatus = 'open'
) {
  if (currentStatus === 'cancelled') return 'cancelled';
  const total = Math.max(1, Math.floor(Number(totalCapacity) || 1));
  const available = Math.max(0, total - Math.max(0, Number(bookedSeats) || 0) - Math.max(0, Number(heldSeats) || 0));
  if (available <= 0) return 'sold_out';
  const limitedThreshold = Math.max(3, Math.ceil(total * 0.25));
  if (available <= limitedThreshold) return 'limited';
  return 'open';
}

export function buildDefaultDeparturesForTour(tour, { baseDate = new Date(), count = 6 } = {}) {
  if (!tour) return [];
  const tourId = String(tour.id || tour.docId || '').trim();
  const safeTourId = tourId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'tour';
  const seed = deterministicHash(tourId || tour.title);
  const durationDays = parseDurationDays(tour.duration);
  const totalCapacity = Math.min(40, Math.max(8, Math.floor(Number(tour.totalSeats) || 18)));
  const locationLabel = tour.city || tour.location || 'City Center Concierge Lounge';
  const safeCount = Math.min(DEFAULT_OFFSETS_DAYS.length, Math.max(1, Math.floor(Number(count) || 6)));

  const startAnchor = new Date(
    Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate(), 9, 0, 0)
  );

  const departures = [];
  for (let i = 0; i < safeCount; i += 1) {
    const jitter = (seed + i * 3) % 5;
    const offsetDays = DEFAULT_OFFSETS_DAYS[i] + jitter;
    const startDateObj = new Date(startAnchor.getTime() + offsetDays * 24 * 60 * 60 * 1000);
    const endDateObj = new Date(startDateObj.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const multiplier = DEFAULT_MULTIPLIERS[(i + (seed % 3)) % DEFAULT_MULTIPLIERS.length];
    const guideName = CURATED_GUIDES[(seed + i) % CURATED_GUIDES.length];

    // Varied realistic occupancy: some open, some limited, occasional nearly full
    const occupancyRatios = [0.78, 0.35, 0.55, 0.85, 0.2, 0.45];
    const ratio = occupancyRatios[(i + seed) % occupancyRatios.length];
    const bookedSeats = Math.min(totalCapacity - 1, Math.max(0, Math.floor(totalCapacity * ratio)));
    const heldSeats = 0;
    const status = computeDepartureStatus(totalCapacity, bookedSeats, heldSeats, 'open');

    const dateKey = formatDateKey(startDateObj);
    const id = `dep_${safeTourId}_${dateKey}`;

    departures.push({
      id,
      tourId: tourId || safeTourId,
      tourTitle: String(tour.title || 'Curated Experience').slice(0, 200),
      startDate: startDateObj.toISOString(),
      endDate: endDateObj.toISOString(),
      guideName,
      meetingPoint: `${locationLabel} — Sonny Travel Private Lounge`,
      priceMultiplier: multiplier,
      totalCapacity,
      bookedSeats,
      heldSeats,
      status,
    });
  }

  return departures;
}

export async function getDeparturesForTour(tourId) {
  if (!tourId) return [];
  try {
    const q = query(collection(db, 'departures'), where('tourId', '==', tourId));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    return items.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  } catch (err) {
    throw new Error('Failed to load tour departures.', { cause: err });
  }
}

export async function getDepartureById(departureId) {
  if (!departureId) return null;
  try {
    const snap = await getDoc(doc(db, 'departures', departureId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    throw new Error('Failed to fetch departure details.', { cause: err });
  }
}

export async function getAllDepartures() {
  try {
    const snapshot = await getDocs(collection(db, 'departures'));
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    return items.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  } catch (err) {
    throw new Error('Failed to load all departures.', { cause: err });
  }
}

export async function createDeparture(data) {
  if (!data?.tourId) throw new Error('tourId is required to create a departure.');
  if (!data?.startDate) throw new Error('startDate is required to create a departure.');

  const totalCapacity = Math.min(200, Math.max(1, Math.floor(Number(data.totalCapacity) || 18)));
  const bookedSeats = Math.min(totalCapacity, Math.max(0, Math.floor(Number(data.bookedSeats) || 0)));
  const heldSeats = Math.min(totalCapacity - bookedSeats, Math.max(0, Math.floor(Number(data.heldSeats) || 0)));
  const multiplier = Number(data.priceMultiplier);
  const priceMultiplier = Number.isFinite(multiplier) && multiplier >= 0.5 && multiplier <= 3.0 ? multiplier : 1.0;

  const startDateIso = new Date(data.startDate).toISOString();
  const endDateIso = data.endDate
    ? new Date(data.endDate).toISOString()
    : new Date(new Date(startDateIso).getTime() + 4 * 24 * 60 * 60 * 1000).toISOString();

  const status = computeDepartureStatus(totalCapacity, bookedSeats, heldSeats, data.status || 'open');

  const payload = {
    tourId: String(data.tourId).trim(),
    tourTitle: String(data.tourTitle || '').trim().slice(0, 200),
    startDate: startDateIso,
    endDate: endDateIso,
    guideName: String(data.guideName || CURATED_GUIDES[0]).trim().slice(0, 100),
    meetingPoint: String(data.meetingPoint || 'Main Concierge Meeting Point').trim().slice(0, 250),
    priceMultiplier,
    totalCapacity,
    bookedSeats,
    heldSeats,
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (data.id) {
      const ref = doc(db, 'departures', String(data.id));
      await setDoc(ref, payload);
      return { id: ref.id, ...payload };
    }
    const ref = await addDoc(collection(db, 'departures'), payload);
    return { id: ref.id, ...payload };
  } catch (err) {
    throw new Error('Failed to create departure.', { cause: err });
  }
}

export async function updateDeparture(id, data) {
  if (!id) throw new Error('Departure ID is required.');
  try {
    const ref = doc(db, 'departures', id);
    const existingSnap = await getDoc(ref);
    const existing = existingSnap.exists() ? existingSnap.data() : {};

    const nextTotal =
      data.totalCapacity !== undefined
        ? Math.min(200, Math.max(1, Math.floor(Number(data.totalCapacity) || 1)))
        : Number(existing.totalCapacity) || 18;
    const nextBooked =
      data.bookedSeats !== undefined
        ? Math.min(nextTotal, Math.max(0, Math.floor(Number(data.bookedSeats) || 0)))
        : Number(existing.bookedSeats) || 0;
    const nextHeld =
      data.heldSeats !== undefined
        ? Math.min(nextTotal - nextBooked, Math.max(0, Math.floor(Number(data.heldSeats) || 0)))
        : Number(existing.heldSeats) || 0;

    const requestedStatus = data.status ?? existing.status ?? 'open';
    const nextStatus = computeDepartureStatus(nextTotal, nextBooked, nextHeld, requestedStatus);

    const cleanData = Object.fromEntries(
      Object.entries(data || {}).filter(([, value]) => value !== undefined)
    );

    const updatePayload = {
      ...cleanData,
      totalCapacity: nextTotal,
      bookedSeats: nextBooked,
      heldSeats: nextHeld,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };

    if (cleanData.startDate) {
      updatePayload.startDate = new Date(cleanData.startDate).toISOString();
    } else {
      delete updatePayload.startDate;
    }
    if (cleanData.endDate) {
      updatePayload.endDate = new Date(cleanData.endDate).toISOString();
    } else {
      delete updatePayload.endDate;
    }
    delete updatePayload.id;
    delete updatePayload.createdAt;

    await updateDoc(ref, updatePayload);
    return { id, ...existing, ...updatePayload };
  } catch (err) {
    throw new Error('Failed to update departure.', { cause: err });
  }
}

export async function deleteDeparture(id) {
  if (!id) throw new Error('Departure ID is required.');
  try {
    await deleteDoc(doc(db, 'departures', id));
  } catch (err) {
    throw new Error('Failed to delete departure.', { cause: err });
  }
}

export async function generateDeparturesForTour(tour, options = {}) {
  if (!tour?.id) throw new Error('Tour object with valid id is required.');
  const generated = buildDefaultDeparturesForTour(tour, options);

  try {
    await Promise.all(
      generated.map((dep) => {
        const { id, ...fields } = dep;
        return setDoc(doc(db, 'departures', id), {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );
    return generated;
  } catch (err) {
    throw new Error('Failed to generate departures for tour.', { cause: err });
  }
}

export const departureService = {
  buildDefaultDeparturesForTour,
  computeDepartureStatus,
  getDepartureAvailableSeats,
  getDeparturesForTour,
  getDepartureById,
  getAllDepartures,
  createDeparture,
  updateDeparture,
  deleteDeparture,
  generateDeparturesForTour,
};
