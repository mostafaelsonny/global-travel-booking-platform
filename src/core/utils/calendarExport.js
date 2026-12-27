function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
  const maxLen = 75;
  if (line.length <= maxLen) return line;
  const chunks = [line.slice(0, maxLen)];
  let cursor = maxLen;
  while (cursor < line.length) {
    chunks.push(` ${line.slice(cursor, cursor + maxLen - 1)}`);
    cursor += maxLen - 1;
  }
  return chunks.join('\r\n');
}

function formatUtcTimestamp(dateObj) {
  const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function formatIcsDateOnly(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateObj.getUTCFullYear()}${pad(dateObj.getUTCMonth() + 1)}${pad(dateObj.getUTCDate())}`;
}

function parseDateInput(input) {
  if (!input) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'object' && typeof input.seconds === 'number') {
    return new Date(input.seconds * 1000);
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseDurationDays(durationStr) {
  const match = String(durationStr || '').match(/(\d+)\s*day/i);
  if (match) {
    const days = Number(match[1]);
    if (Number.isFinite(days) && days >= 1 && days <= 60) return days;
  }
  return 1;
}

export function buildBookingIcsContent(booking, { now = new Date() } = {}) {
  if (!booking || typeof booking !== 'object') {
    throw new Error('Booking object is required to generate an .ics calendar file.');
  }

  const startDate = parseDateInput(booking.checkIn);
  if (!startDate) {
    throw new Error('Booking checkIn date is required to build calendar invite.');
  }

  const durationDays = parseDurationDays(booking.tourDuration || booking.duration);
  const endDate = new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000);

  const ref = String(booking.bookingRef || booking.id || 'ST-BOOKING').trim();
  const safeUid = `${ref.replace(/[^A-Za-z0-9_-]/g, '')}@sonnytravel.com`;
  const title = `Sonny Travel: ${booking.tourTitle || 'Curated Experience'}`;
  const location = booking.tourLocation || 'International Destination';

  const descLines = [
    `Booking Reference: ${ref}`,
    `Guests: ${booking.guests || 1}`,
  ];
  if (booking.packageTier) {
    descLines.push(`Package Tier: ${String(booking.packageTier).toUpperCase()}`);
  }
  if (booking.checkInToken) {
    descLines.push(`Check-In Token: ${booking.checkInToken}`);
  }
  if (booking.pickupLocation) {
    descLines.push(`Pickup / Meeting Point: ${booking.pickupLocation}`);
  }
  if (booking.pricing?.total != null) {
    descLines.push(`Total Paid: $${Number(booking.pricing.total).toFixed(2)} USD`);
  }
  descLines.push('Please arrive 20 minutes prior to departure with your Sonny Travel QR E-Ticket and photo ID.');

  const status = booking.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sonny Travel//Enterprise CRS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${safeUid}`,
    `DTSTAMP:${formatUtcTimestamp(now)}`,
    `DTSTART;VALUE=DATE:${formatIcsDateOnly(startDate)}`,
    `DTEND;VALUE=DATE:${formatIcsDateOnly(endDate)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    `STATUS:${status}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function downloadBookingIcs(booking) {
  const content = buildBookingIcsContent(booking);
  const safeRef = String(booking?.bookingRef || booking?.id || 'itinerary').replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `sonny-travel-${safeRef || 'itinerary'}.ics`;

  if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { filename, content };
}
