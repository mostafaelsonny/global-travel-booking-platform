import QRCode from 'qrcode';

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';

export function generateCheckInToken(bookingRef = '') {
  const cleanRef = String(bookingRef || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(-6);

  let randomPart = '';
  const length = 16;

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      randomPart += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
    }
  } else {
    const raw = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    randomPart = raw.replace(/[^A-Za-z0-9]/g, '').slice(0, length).padEnd(length, 'X');
  }

  return cleanRef ? `CHK-${cleanRef}-${randomPart}` : `CHK-${randomPart}`;
}

export function buildQrPayload(booking) {
  if (!booking || typeof booking !== 'object') {
    throw new Error('Booking object is required to build a QR check-in payload.');
  }

  const ref = String(booking.bookingRef || booking.id || '').trim();
  const token = String(booking.checkInToken || '').trim();
  const tourId = String(booking.tourId || '').trim();
  const departureId = booking.departureId ? String(booking.departureId).trim() : null;
  const guests = Math.max(1, Math.floor(Number(booking.guests) || 1));

  return JSON.stringify({
    v: 1,
    ref,
    token,
    tourId,
    departureId,
    guests,
  });
}

export function parseQrPayload(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && (parsed.ref || parsed.token)) {
        return {
          ref: String(parsed.ref || '').trim(),
          token: String(parsed.token || '').trim(),
          tourId: String(parsed.tourId || '').trim(),
          departureId: parsed.departureId ? String(parsed.departureId).trim() : null,
          guests: Number(parsed.guests) || 1,
        };
      }
    } catch {
      return null;
    }
  }

  if (/^CHK-[A-Za-z0-9_-]{8,64}$/.test(trimmed)) {
    return { ref: '', token: trimmed, tourId: '', departureId: null, guests: 1 };
  }

  if (/^ST-[A-Z0-9]{2,30}$/i.test(trimmed)) {
    return { ref: trimmed.toUpperCase(), token: '', tourId: '', departureId: null, guests: 1 };
  }

  return null;
}

export async function generateQrDataUrl(payload, options = {}) {
  const text =
    typeof payload === 'string'
      ? payload
      : payload && typeof payload === 'object'
      ? buildQrPayload(payload)
      : '';

  if (!text) {
    throw new Error('QR payload cannot be empty.');
  }

  const qrOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#181613',
      light: '#FBF9F4',
    },
    ...options,
  };

  try {
    return await QRCode.toDataURL(text, qrOptions);
  } catch (err) {
    throw new Error('Failed to render QR code image.', { cause: err });
  }
}
