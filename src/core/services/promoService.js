import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { roundMoney } from '../utils/pricing';

export function normalizePromoCode(code) {
  return String(code ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function evaluatePromoEligibility(promo, orderSubtotalUsd = 0, now = new Date()) {
  if (!promo || typeof promo !== 'object') {
    return { valid: false, promo: null, discountAmount: 0, error: 'Promo code not found.' };
  }

  if (promo.active !== true) {
    return { valid: false, promo: null, discountAmount: 0, error: 'This promo code is no longer active.' };
  }

  if (promo.expiresAt) {
    const expDate =
      typeof promo.expiresAt === 'object' && typeof promo.expiresAt.seconds === 'number'
        ? new Date(promo.expiresAt.seconds * 1000)
        : new Date(promo.expiresAt);
    if (!Number.isNaN(expDate.getTime()) && expDate.getTime() < now.getTime()) {
      return { valid: false, promo: null, discountAmount: 0, error: 'This promo code has expired.' };
    }
  }

  const maxUses = Math.max(0, Math.floor(Number(promo.maxUses) || 0));
  const usedCount = Math.max(0, Math.floor(Number(promo.usedCount) || 0));
  if (maxUses > 0 && usedCount >= maxUses) {
    return {
      valid: false,
      promo: null,
      discountAmount: 0,
      error: 'This promo code has reached its redemption limit.',
    };
  }

  const subtotal = Math.max(0, Number(orderSubtotalUsd) || 0);
  const minOrderUsd = Math.max(0, Number(promo.minOrderUsd) || 0);
  if (subtotal < minOrderUsd) {
    return {
      valid: false,
      promo: null,
      discountAmount: 0,
      error: `Minimum order of $${minOrderUsd.toLocaleString('en-US')} required for this code.`,
    };
  }

  let discountAmount;
  if (promo.type === 'percent') {
    const pct = Math.min(90, Math.max(0, Number(promo.value) || 0));
    discountAmount = roundMoney(subtotal * (pct / 100));
  } else if (promo.type === 'fixed') {
    const fixed = Math.max(0, Number(promo.value) || 0);
    discountAmount = roundMoney(Math.min(subtotal, fixed));
  } else {
    return { valid: false, promo: null, discountAmount: 0, error: 'Unsupported promo code type.' };
  }

  if (discountAmount <= 0) {
    return { valid: false, promo: null, discountAmount: 0, error: 'Promo code yields no discount.' };
  }

  return {
    valid: true,
    promo: {
      ...promo,
      code: normalizePromoCode(promo.code || promo.id),
    },
    discountAmount,
    error: null,
  };
}

export async function validatePromoCode(code, orderSubtotalUsd = 0) {
  const normalized = normalizePromoCode(code);
  if (!normalized || !/^[A-Z0-9_-]{3,32}$/.test(normalized)) {
    return { valid: false, promo: null, discountAmount: 0, error: 'Enter a valid promo code.' };
  }

  try {
    const snap = await getDoc(doc(db, 'promoCodes', normalized));
    if (!snap.exists()) {
      return { valid: false, promo: null, discountAmount: 0, error: 'Promo code not found.' };
    }
    const promo = { id: snap.id, ...snap.data() };
    return evaluatePromoEligibility(promo, orderSubtotalUsd);
  } catch (err) {
    throw new Error('Could not validate promo code.', { cause: err });
  }
}

export async function getAllPromoCodes() {
  try {
    const snapshot = await getDocs(collection(db, 'promoCodes'));
    return snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.code || a.id).localeCompare(String(b.code || b.id)));
  } catch (err) {
    throw new Error('Failed to load promo codes.', { cause: err });
  }
}

export async function savePromoCode(promoInput) {
  const code = normalizePromoCode(promoInput?.code);
  if (!code || !/^[A-Z0-9_-]{3,32}$/.test(code)) {
    throw new Error('Promo code must be 3–32 uppercase letters, numbers, hyphens, or underscores.');
  }

  const type = promoInput?.type === 'fixed' ? 'fixed' : 'percent';
  const rawValue = Number(promoInput?.value);
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    throw new Error('Promo discount value must be greater than 0.');
  }
  const value = type === 'percent' ? Math.min(90, rawValue) : Math.min(50000, rawValue);
  const minOrderUsd = Math.max(0, Number(promoInput?.minOrderUsd) || 0);
  const maxUses = Math.max(1, Math.floor(Number(promoInput?.maxUses) || 500));
  const usedCount = Math.max(0, Math.floor(Number(promoInput?.usedCount) || 0));
  const expiresAt = promoInput?.expiresAt ? new Date(promoInput.expiresAt).toISOString() : null;

  const ref = doc(db, 'promoCodes', code);
  try {
    const existing = await getDoc(ref);
    const payload = {
      code,
      type,
      value,
      minOrderUsd,
      maxUses,
      usedCount: existing.exists() ? Math.max(usedCount, Number(existing.data().usedCount) || 0) : usedCount,
      active: promoInput?.active !== false,
      expiresAt,
      description: String(promoInput?.description || '').trim().slice(0, 250),
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload, { merge: true });
    return { id: code, ...payload };
  } catch (err) {
    throw new Error('Failed to save promo code.', { cause: err });
  }
}

export async function togglePromoCode(code, active) {
  const normalized = normalizePromoCode(code);
  if (!normalized) throw new Error('Promo code is required.');
  try {
    await updateDoc(doc(db, 'promoCodes', normalized), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw new Error('Failed to update promo code status.', { cause: err });
  }
}

export async function deletePromoCode(code) {
  const normalized = normalizePromoCode(code);
  if (!normalized) throw new Error('Promo code is required.');
  try {
    await deleteDoc(doc(db, 'promoCodes', normalized));
  } catch (err) {
    throw new Error('Failed to delete promo code.', { cause: err });
  }
}

export const promoService = {
  normalizePromoCode,
  evaluatePromoEligibility,
  validatePromoCode,
  getAllPromoCodes,
  savePromoCode,
  togglePromoCode,
  deletePromoCode,
};
