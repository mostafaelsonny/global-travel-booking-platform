// Luxury Mediterranean Editorial Branded PDF E-Ticket & Tax Invoice Generator
// STRICT GATE: Only confirmed / checked_in / completed + paid bookings may generate PDF documents.

import { generateQrDataUrl, buildQrPayload } from './qrCode.js';
import { PACKAGE_TIERS } from './pricing.js';

const SAFE_URL_REGEX = /^https?:\/\//i;
const WIKI_SUMMARY_BASE = 'https://en.wikipedia.org/api/rest_v1/page/summary';
const ELIGIBLE_PDF_STATUSES = new Set(['confirmed', 'checked_in', 'completed']);

// Mediterranean Editorial Palette (RGB tuples)
const COLORS = {
  limestone: [246, 243, 236], // #F6F3EC
  ivory: [251, 249, 244], // #FBF9F4
  espresso: [24, 22, 19], // #181613
  inkSecondary: [74, 68, 60], // #4A443C
  inkMuted: [120, 112, 101], // #787065
  gold: [212, 155, 84], // #D49B54
  terracotta: [184, 80, 44], // #B8502C
  aegean: [30, 77, 69], // #1E4D45
  aegeanSoft: [229, 239, 237], // soft tint
  border: [220, 212, 198], // hairline warm border
};

export function canDownloadBookingPdf(booking) {
  return Boolean(
    booking &&
      ELIGIBLE_PDF_STATUSES.has(booking.status) &&
      booking.paymentStatus === 'paid'
  );
}

export function getPdfGatingReason(booking) {
  if (!booking) return 'Booking details unavailable';
  if (booking.status === 'cancelled') return 'Unavailable for cancelled bookings';
  if (!ELIGIBLE_PDF_STATUSES.has(booking.status)) return 'Booking must be confirmed';
  if (booking.paymentStatus !== 'paid') return 'Payment verification required';
  return null;
}

export function assertBookingPdfEligible(booking) {
  if (!booking || typeof booking !== 'object') {
    throw new Error('Booking record is required to generate an e-ticket PDF.');
  }
  if (booking.status === 'cancelled') {
    throw new Error('PDF e-tickets cannot be downloaded for cancelled bookings.');
  }
  if (!ELIGIBLE_PDF_STATUSES.has(booking.status)) {
    throw new Error('PDF e-tickets are only available for confirmed bookings.');
  }
  if (booking.paymentStatus !== 'paid') {
    throw new Error(
      'Payment verification required: PDF e-tickets are strictly gated to paid bookings.'
    );
  }
}

// Keep text crisp for standard jsPDF WinAnsi fonts (no broken glyph boxes)
function cleanPdfText(value, fallback = 'N/A') {
  const str = String(value ?? '').trim();
  if (!str) return fallback;
  return (
    str
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || fallback
  );
}

function formatMoneyUsd(amount) {
  const num = Number(amount) || 0;
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatReadableDate(input) {
  if (!input) return 'N/A';
  let dateObj;
  if (input instanceof Date) {
    dateObj = input;
  } else if (typeof input === 'object' && typeof input.seconds === 'number') {
    dateObj = new Date(input.seconds * 1000);
  } else {
    dateObj = new Date(input);
  }
  if (Number.isNaN(dateObj.getTime())) return 'N/A';
  return dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image blob'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function renderImageToJpegDataUrl(srcUrl, targetWidth = 640, targetHeight = 400) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      reject(new Error('Browser canvas unavailable'));
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      reject(new Error('Image load timeout'));
    }, 5500);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }

        const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
        const dstRatio = targetWidth / targetHeight;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;

        if (srcRatio > dstRatio) {
          sw = img.naturalHeight * dstRatio;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth / dstRatio;
          sy = (img.naturalHeight - sh) / 2;
        }

        ctx.fillStyle = '#F6F3EC';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve(dataUrl);
      } catch (err) {
        reject(new Error('Canvas image conversion failed', { cause: err }));
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error('CORS image load failed'));
    };

    img.src = srcUrl;
  });
}

async function fetchUrlAsJpegDataUrl(url) {
  if (!url || !SAFE_URL_REGEX.test(url)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { mode: 'cors', signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const blob = await res.blob();
      if (blob.type.startsWith('image/')) {
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const objectUrl = URL.createObjectURL(blob);
          try {
            return await renderImageToJpegDataUrl(objectUrl);
          } finally {
            URL.revokeObjectURL(objectUrl);
          }
        }
        if (blob.type === 'image/jpeg' || blob.type === 'image/png') {
          return await blobToDataUrl(blob);
        }
      }
    }
  } catch {
    // Fall through to direct CORS Image element load
  }

  try {
    return await renderImageToJpegDataUrl(url);
  } catch {
    return null;
  }
}

async function fetchWikimediaFallbackUrl(locationOrTitle) {
  if (!locationOrTitle || typeof fetch !== 'function') return null;
  const primaryQuery = String(locationOrTitle).split(',')[0].trim();
  if (!primaryQuery) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const encoded = encodeURIComponent(primaryQuery.replace(/\s+/g, '_'));
    const res = await fetch(`${WIKI_SUMMARY_BASE}/${encoded}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const thumb = data?.thumbnail?.source;
    if (!thumb) return null;
    return thumb.replace(/\/\d+px-/, '/800px-');
  } catch {
    return null;
  }
}

async function loadTourPhotoForPdf(booking) {
  if (typeof window === 'undefined') return null;

  if (booking.tourImage) {
    const primary = await fetchUrlAsJpegDataUrl(booking.tourImage);
    if (primary) return primary;
  }

  const fallbackQuery = booking.tourLocation || booking.tourTitle;
  const wikiThumb = await fetchWikimediaFallbackUrl(fallbackQuery);
  if (wikiThumb) {
    const secondary = await fetchUrlAsJpegDataUrl(wikiThumb);
    if (secondary) return secondary;
  }

  return null;
}

async function loadQrImageSafely(booking) {
  try {
    const payload = buildQrPayload(booking);
    return await generateQrDataUrl(payload, { width: 220, margin: 1 });
  } catch {
    return null;
  }
}

function getTierLabel(booking) {
  const tierKey = booking?.packageTier || booking?.pricing?.packageTier || 'standard';
  return PACKAGE_TIERS[tierKey]?.label || 'Standard Collection';
}

function formatGuestBreakdownLabel(booking) {
  const gb = booking?.guestBreakdown || booking?.pricing?.guestBreakdown;
  if (gb && typeof gb === 'object') {
    const parts = [];
    if (gb.adults > 0) parts.push(`${gb.adults} ${gb.adults === 1 ? 'Adult' : 'Adults'}`);
    if (gb.children > 0) parts.push(`${gb.children} ${gb.children === 1 ? 'Child' : 'Children'}`);
    if (gb.infants > 0) parts.push(`${gb.infants} ${gb.infants === 1 ? 'Infant' : 'Infants'}`);
    if (parts.length > 0) return parts.join(', ');
  }
  const guests = Math.max(1, Number(booking?.guests) || 1);
  return `${guests} ${guests === 1 ? 'Guest' : 'Guests'}`;
}

function drawFooterBar(doc, pageWidth, pageHeight, bookingRef, intentId) {
  doc.setFillColor(...COLORS.espresso);
  doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.gold);
  doc.text(
    `SONNY TRAVEL CONCIERGE  •  BOOKING ${bookingRef}  •  PAYMENT ${intentId}`,
    pageWidth / 2,
    pageHeight - 4.8,
    { align: 'center' }
  );
}

export async function generateBookingPdf(booking, { skipSave = false } = {}) {
  assertBookingPdfEligible(booking);

  const [jspdfModule, photoDataUrl, qrDataUrl] = await Promise.all([
    import('jspdf'),
    loadTourPhotoForPdf(booking),
    loadQrImageSafely(booking),
  ]);
  const jsPDF = jspdfModule.jsPDF || jspdfModule.default?.jsPDF || jspdfModule.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  const bookingRef = cleanPdfText(booking.bookingRef || booking.id, 'ST-CONFIRMED');
  const intentId = cleanPdfText(booking.paymentIntentId, 'VERIFIED');
  const statusLabel = cleanPdfText(booking.status, 'confirmed').replace(/_/g, ' ').toUpperCase();

  // 1. Warm Limestone Canvas Background
  doc.setFillColor(...COLORS.limestone);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // 2. Deep Espresso Editorial Header
  doc.setFillColor(...COLORS.espresso);
  doc.rect(0, 0, pageWidth, 40, 'F');

  doc.setFillColor(...COLORS.gold);
  doc.rect(0, 0, pageWidth, 2, 'F');
  doc.rect(0, 40, pageWidth, 1.1, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.limestone);
  doc.text('SONNY TRAVEL', margin, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLORS.gold);
  doc.text('MEDITERRANEAN EDITORIAL COLLECTION  •  OFFICIAL QR E-TICKET VOUCHER', margin, 28.5);

  doc.setFillColor(...COLORS.terracotta);
  doc.roundedRect(pageWidth - margin - 42, 10, 42, 9.5, 4.75, 4.75, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.ivory);
  doc.text(statusLabel, pageWidth - margin - 21, 16.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.limestone);
  doc.text(`REF: ${bookingRef}`, pageWidth - margin, 29, { align: 'right' });

  // 3. Framed Hero Card with Tour Photo + Real Scannable QR Boarding Pass Box
  const heroY = 47;
  const heroH = 56;
  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, heroY, contentWidth, heroH, 3.5, 3.5, 'FD');

  const photoX = margin + 4.5;
  const photoY = heroY + 5;
  const photoW = 58;
  const photoH = 46;

  if (photoDataUrl) {
    try {
      doc.addImage(photoDataUrl, 'JPEG', photoX, photoY, photoW, photoH, undefined, 'FAST');
    } catch {
      doc.setFillColor(...COLORS.espresso);
      doc.rect(photoX, photoY, photoW, photoH, 'F');
      doc.setFont('times', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...COLORS.gold);
      doc.text('SONNY TRAVEL', photoX + photoW / 2, photoY + photoH / 2 + 2, { align: 'center' });
    }
  } else {
    doc.setFillColor(...COLORS.espresso);
    doc.rect(photoX, photoY, photoW, photoH, 'F');
    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...COLORS.gold);
    doc.text('SONNY TRAVEL', photoX + photoW / 2, photoY + photoH / 2 - 1, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.limestone);
    doc.text(
      cleanPdfText(booking.tourLocation, 'CURATED DESTINATION').slice(0, 26),
      photoX + photoW / 2,
      photoY + photoH / 2 + 5.5,
      { align: 'center' }
    );
  }

  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.65);
  doc.rect(photoX, photoY, photoW, photoH, 'S');

  // Right QR Check-In Box
  const qrBoxSize = 36;
  const qrBoxX = margin + contentWidth - qrBoxSize - 5;
  const qrBoxY = heroY + 5;

  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.5);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize + 10, 2.5, 2.5, 'FD');

  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', qrBoxX + 2, qrBoxY + 2, qrBoxSize - 4, qrBoxSize - 4);
    } catch {
      // Fallback text rendered below
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...COLORS.espresso);
  doc.text('SCAN AT CHECK-IN', qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 3.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(...COLORS.inkMuted);
  const shortToken = cleanPdfText(booking.checkInToken || bookingRef, bookingRef).slice(0, 18);
  doc.text(shortToken, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 7.2, { align: 'center' });

  // Middle Hero Info Column
  const infoX = photoX + photoW + 5.5;
  const infoMaxW = qrBoxX - infoX - 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.terracotta);
  doc.text(cleanPdfText(booking.tourLocation, 'CURATED DESTINATION').toUpperCase().slice(0, 38), infoX, heroY + 11);

  doc.setFont('times', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...COLORS.espresso);
  const titleLines = doc.splitTextToSize(cleanPdfText(booking.tourTitle, 'Curated Experience'), infoMaxW);
  doc.text(titleLines.slice(0, 2), infoX, heroY + 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.aegean);
  doc.text(`TIER: ${cleanPdfText(getTierLabel(booking)).toUpperCase()}`, infoX, heroY + 31);

  const brand = cleanPdfText(booking.paymentBrand || 'Card', 'Card').toUpperCase();
  const last4 = cleanPdfText(booking.paymentLast4 || '0000', '0000');
  const paidStampText = `PAID  •  ${brand} **** ${last4}`;

  const stampY = heroY + 35.5;
  doc.setFillColor(...COLORS.aegeanSoft);
  doc.setDrawColor(...COLORS.aegean);
  doc.setLineWidth(0.4);
  doc.roundedRect(infoX, stampY, Math.min(infoMaxW, 60), 8.5, 4.25, 4.25, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...COLORS.aegean);
  doc.text(paidStampText, infoX + Math.min(infoMaxW, 60) / 2, stampY + 5.6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(`Payment ID: ${intentId}`, infoX, heroY + 49.5);

  // 4. Two-Column Reservation & Payment Details Grid
  let cursorY = heroY + heroH + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.espresso);
  doc.text('RESERVATION & CHECK-IN DETAILS', margin, cursorY);

  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.5);
  doc.line(margin, cursorY + 2, pageWidth - margin, cursorY + 2);

  cursorY += 5.5;
  const colGap = 5;
  const colW = (contentWidth - colGap) / 2;
  const gridH = 42;

  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, cursorY, colW, gridH, 3, 3, 'FD');
  doc.roundedRect(margin + colW + colGap, cursorY, colW, gridH, 3, 3, 'FD');

  const travelDate = formatReadableDate(booking.checkIn);
  const paidDate = formatReadableDate(booking.paidAt || booking.createdAt);

  const leftRows = [
    ['BOOKING REFERENCE', bookingRef],
    ['DEPARTURE DATE', travelDate],
    ['PARTY COMPOSITION', formatGuestBreakdownLabel(booking)],
    ['PICKUP / MEETING POINT', cleanPdfText(booking.pickupLocation || booking.tourLocation, 'Concierge Lounge').slice(0, 34)],
  ];

  const rightRows = [
    ['PRIMARY CARDHOLDER', cleanPdfText(booking.cardholderName, 'Valued Guest').slice(0, 32)],
    ['PAYMENT METHOD', `${brand} ending in ${last4}`],
    ['PACKAGE TIER', cleanPdfText(getTierLabel(booking))],
    ['ISSUED ON', paidDate],
  ];

  const drawDetailColumn = (rows, startX) => {
    rows.forEach(([label, value], idx) => {
      const rowY = cursorY + 7.5 + idx * 9.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...COLORS.inkMuted);
      doc.text(label, startX + 4.5, rowY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...COLORS.espresso);
      doc.text(cleanPdfText(value), startX + 4.5, rowY + 3.8);
    });
  };

  drawDetailColumn(leftRows, margin);
  drawDetailColumn(rightRows, margin + colW + colGap);

  cursorY += gridH + 7;

  // 5. Passenger Manifest Table (when passenger manifest is recorded)
  const passengers = Array.isArray(booking.passengers) ? booking.passengers : [];
  if (passengers.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.espresso);
    doc.text(`PASSENGER MANIFEST (${passengers.length})`, margin, cursorY);

    doc.setDrawColor(...COLORS.gold);
    doc.setLineWidth(0.5);
    doc.line(margin, cursorY + 2, pageWidth - margin, cursorY + 2);
    cursorY += 5;

    const displayedPassengers = passengers.slice(0, 6);
    const headerH = 7;
    const pRowH = 6.5;
    const manifestH = headerH + displayedPassengers.length * pRowH + (passengers.length > 6 ? 6 : 2);

    doc.setFillColor(...COLORS.ivory);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, cursorY, contentWidth, manifestH, 3, 3, 'FD');

    doc.setFillColor(...COLORS.espresso);
    doc.roundedRect(margin, cursorY, contentWidth, headerH, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...COLORS.gold);
    doc.text('#', margin + 4, cursorY + 4.8);
    doc.text('TRAVELER NAME', margin + 12, cursorY + 4.8);
    doc.text('TYPE', margin + 84, cursorY + 4.8);
    doc.text('PASSPORT / ID', margin + 106, cursorY + 4.8);
    doc.text('DIETARY / NOTES', margin + 140, cursorY + 4.8);

    displayedPassengers.forEach((p, idx) => {
      const y = cursorY + headerH + 4.6 + idx * pRowH;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...COLORS.espresso);
      doc.text(String(idx + 1), margin + 4, y);
      doc.text(cleanPdfText(p.fullName, `Guest ${idx + 1}`).slice(0, 32), margin + 12, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLORS.inkSecondary);
      doc.text(cleanPdfText(p.type || 'adult').toUpperCase(), margin + 84, y);
      doc.text(cleanPdfText(p.passportOrId || '-', '-').slice(0, 16), margin + 106, y);
      doc.text(cleanPdfText(p.dietary || 'None', 'None').slice(0, 20), margin + 140, y);

      if (idx < displayedPassengers.length - 1) {
        doc.setDrawColor(...COLORS.border);
        doc.setLineWidth(0.2);
        doc.line(margin + 3, y + 1.8, pageWidth - margin - 3, y + 1.8);
      }
    });

    if (passengers.length > 6) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(...COLORS.inkMuted);
      doc.text(
        `+ ${passengers.length - 6} additional traveler(s) on file in Sonny Travel CRS.`,
        margin + 4,
        cursorY + manifestH - 2
      );
    }

    cursorY += manifestH + 6;
  }

  // 6. Itemized USD Pricing Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.espresso);
  doc.text('ITEMIZED RECEIPT (USD)', margin, cursorY);

  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.5);
  doc.line(margin, cursorY + 2, pageWidth - margin, cursorY + 2);
  cursorY += 5.5;

  const pricing = booking.pricing || {};
  const guests = Math.max(1, Number(booking.guests) || 1);
  const basePrice = Number(pricing.basePrice) || 0;
  const fareSubtotal = Number(pricing.fareSubtotal ?? pricing.subtotal) || 0;
  const addOnsTotal = Number(pricing.addOnsTotal) || 0;
  const promoDiscount = Number(pricing.promoDiscount ?? booking.promoDiscount) || 0;
  const promoCode = pricing.promoCode || booking.promoCode || null;
  const tax = Number(pricing.tax) || 0;
  const serviceFee = Number(pricing.serviceFee) || 0;
  const total = Number(pricing.total) || 0;
  const taxPercent = Math.round((Number(pricing.taxRate) || 0.12) * 100);

  const selectedAddOns = Array.isArray(booking.selectedAddOns)
    ? booking.selectedAddOns
    : Array.isArray(pricing.addOns)
    ? pricing.addOns
    : [];

  const priceRows = [
    {
      label: `Tour Fare (${cleanPdfText(getTierLabel(booking))} — ${formatMoneyUsd(basePrice)} base x ${guests})`,
      amount: formatMoneyUsd(fareSubtotal),
      accent: false,
    },
  ];

  if (addOnsTotal > 0) {
    const addOnNames = selectedAddOns.map((a) => cleanPdfText(a.label || a.id)).join(', ');
    priceRows.push({
      label: `Selected Add-Ons${addOnNames ? ` (${addOnNames.slice(0, 48)})` : ''}`,
      amount: formatMoneyUsd(addOnsTotal),
      accent: false,
    });
  }

  if (promoDiscount > 0) {
    priceRows.push({
      label: `Promo Code Savings${promoCode ? ` (${cleanPdfText(promoCode)})` : ''}`,
      amount: `-${formatMoneyUsd(promoDiscount)}`,
      accent: true,
    });
  }

  priceRows.push(
    {
      label: `Destination Taxes & Local Fees (${taxPercent}%)`,
      amount: formatMoneyUsd(tax),
      accent: false,
    },
    {
      label: 'Concierge & Booking Protection Fee',
      amount: formatMoneyUsd(serviceFee),
      accent: false,
    }
  );

  const rowHeight = 7.6;
  const totalBarHeight = 11.5;
  const tableHeight = priceRows.length * rowHeight + totalBarHeight + 3;

  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, cursorY, contentWidth, tableHeight, 3, 3, 'FD');

  priceRows.forEach((row, idx) => {
    const y = cursorY + 6.2 + idx * rowHeight;
    doc.setFont('helvetica', row.accent ? 'bold' : 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...(row.accent ? COLORS.aegean : COLORS.inkSecondary));
    doc.text(row.label, margin + 5, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(row.accent ? COLORS.aegean : COLORS.espresso));
    doc.text(row.amount, pageWidth - margin - 5, y, { align: 'right' });

    if (idx < priceRows.length - 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.2);
      doc.line(margin + 4, y + 2.2, pageWidth - margin - 4, y + 2.2);
    }
  });

  const totalBarY = cursorY + priceRows.length * rowHeight + 3;
  doc.setFillColor(...COLORS.espresso);
  doc.roundedRect(margin, totalBarY, contentWidth, totalBarHeight, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...COLORS.gold);
  doc.text('TOTAL PAID (USD)', margin + 5, totalBarY + 7.5);

  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...COLORS.limestone);
  doc.text(formatMoneyUsd(total), pageWidth - margin - 5, totalBarY + 7.6, { align: 'right' });

  // 7. Cancellation Policy & Check-In Instructions Footer
  const termsY = Math.min(pageHeight - 36, Math.max(totalBarY + totalBarHeight + 7, 250));
  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.45);
  doc.line(margin, termsY, pageWidth - margin, termsY);

  const policyLabel = cleanPdfText(
    booking.cancellationPolicySnapshot?.policyLabel || 'Moderate Policy'
  );
  const policyDesc = cleanPdfText(
    booking.cancellationPolicySnapshot?.shortDescription ||
      'Eligible confirmed reservations may be rescheduled or cancelled in My Bookings per policy window.'
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...COLORS.espresso);
  doc.text(`CHECK-IN INSTRUCTIONS & CANCELLATION POLICY (${policyLabel.toUpperCase()})`, margin, termsY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.inkMuted);
  const termsText =
    `Present this QR e-ticket (digital or printed) with valid photo ID at least 20 minutes before departure. ${policyDesc}`;
  doc.text(doc.splitTextToSize(termsText, contentWidth).slice(0, 3), margin, termsY + 9.5);

  drawFooterBar(doc, pageWidth, pageHeight, bookingRef, intentId);

  const safeRef = bookingRef.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `sonny-travel-${safeRef || 'ticket'}.pdf`;

  if (!skipSave) {
    doc.save(filename);
  }

  return { filename, doc };
}

export async function generateTaxInvoicePdf(booking, { skipSave = false } = {}) {
  assertBookingPdfEligible(booking);

  const jspdfModule = await import('jspdf');
  const jsPDF = jspdfModule.jsPDF || jspdfModule.default?.jsPDF || jspdfModule.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const bookingRef = cleanPdfText(booking.bookingRef || booking.id, 'ST-CONFIRMED');
  const invoiceNumber = `INV-${bookingRef}`;
  const intentId = cleanPdfText(booking.paymentIntentId, 'VERIFIED');
  const issuedDate = formatReadableDate(booking.paidAt || booking.createdAt || new Date());
  const departureDate = formatReadableDate(booking.checkIn);

  // Canvas & Header
  doc.setFillColor(...COLORS.limestone);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setFillColor(...COLORS.espresso);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setFillColor(...COLORS.gold);
  doc.rect(0, 0, pageWidth, 2, 'F');
  doc.rect(0, 38, pageWidth, 1, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.limestone);
  doc.text('SONNY TRAVEL', margin, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.gold);
  doc.text('OFFICIAL TAX INVOICE & PAYMENT RECEIPT', margin, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.ivory);
  doc.text(invoiceNumber, pageWidth - margin, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.limestone);
  doc.text(`Issued: ${issuedDate}`, pageWidth - margin, 28, { align: 'right' });

  // Billed To & Merchant Block
  const metaY = 48;
  const colGap = 6;
  const colW = (contentWidth - colGap) / 2;

  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, metaY, colW, 38, 3, 3, 'FD');
  doc.roundedRect(margin + colW + colGap, metaY, colW, 38, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.terracotta);
  doc.text('ISSUED BY (MERCHANT OF RECORD)', margin + 5, metaY + 7);
  doc.setTextColor(...COLORS.espresso);
  doc.setFontSize(9.5);
  doc.text('Sonny Travel Editorial Experiences LLC', margin + 5, metaY + 13.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.inkSecondary);
  doc.text('Mediterranean & Global Concierge Desk', margin + 5, metaY + 19.5);
  doc.text('Tax Registration ID: ST-VAT-2026-8841', margin + 5, metaY + 25);
  doc.text('billing@sonnytravel.com', margin + 5, metaY + 30.5);

  const rightX = margin + colW + colGap + 5;
  const brand = cleanPdfText(booking.paymentBrand || 'Card').toUpperCase();
  const last4 = cleanPdfText(booking.paymentLast4 || '0000');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.terracotta);
  doc.text('BILLED TO & PAYMENT PROOF', rightX, metaY + 7);
  doc.setTextColor(...COLORS.espresso);
  doc.setFontSize(9.5);
  doc.text(cleanPdfText(booking.cardholderName, 'Valued Guest').slice(0, 34), rightX, metaY + 13.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.inkSecondary);
  doc.text(`Booking Ref: ${bookingRef}`, rightX, metaY + 19.5);
  doc.text(`Payment: ${brand} **** ${last4} (PAID)`, rightX, metaY + 25);
  doc.text(`Intent ID: ${intentId}`, rightX, metaY + 30.5);

  // Reservation Summary Strip
  const summaryY = metaY + 45;
  doc.setFillColor(...COLORS.ivory);
  doc.roundedRect(margin, summaryY, contentWidth, 22, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text('EXPERIENCE / DESTINATION', margin + 5, summaryY + 7);
  doc.text('DEPARTURE DATE', margin + 108, summaryY + 7);
  doc.text('PACKAGE TIER', margin + 144, summaryY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.espresso);
  doc.text(cleanPdfText(booking.tourTitle, 'Curated Experience').slice(0, 48), margin + 5, summaryY + 14.5);
  doc.text(departureDate, margin + 108, summaryY + 14.5);
  doc.text(cleanPdfText(getTierLabel(booking)).slice(0, 18), margin + 144, summaryY + 14.5);

  // Itemized Invoice Line Items
  const tableStartY = summaryY + 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.espresso);
  doc.text('INVOICE LINE ITEMS (USD)', margin, tableStartY);
  doc.setDrawColor(...COLORS.gold);
  doc.line(margin, tableStartY + 2, pageWidth - margin, tableStartY + 2);

  const pricing = booking.pricing || {};
  const gb = booking.guestBreakdown || pricing.guestBreakdown || {
    adults: Math.max(1, Number(booking.guests) || 1),
    children: 0,
    infants: 0,
  };
  const basePrice = Number(pricing.basePrice) || 0;
  const childUnitPrice = Number(pricing.childUnitPrice) || basePrice * 0.7;
  const adultsSubtotal =
    pricing.adultsSubtotal !== undefined ? Number(pricing.adultsSubtotal) : basePrice * (gb.adults || 1);
  const childrenSubtotal =
    pricing.childrenSubtotal !== undefined
      ? Number(pricing.childrenSubtotal)
      : childUnitPrice * (gb.children || 0);

  const items = [
    {
      desc: `Adult Tour Fare (${cleanPdfText(getTierLabel(booking))})`,
      qty: String(gb.adults || Math.max(1, Number(booking.guests) || 1)),
      unit: formatMoneyUsd(basePrice),
      amount: formatMoneyUsd(adultsSubtotal),
      accent: false,
    },
  ];

  if (gb.children > 0) {
    items.push({
      desc: 'Child Tour Fare (70% youth rate)',
      qty: String(gb.children),
      unit: formatMoneyUsd(childUnitPrice),
      amount: formatMoneyUsd(childrenSubtotal),
      accent: false,
    });
  }

  if (gb.infants > 0) {
    items.push({
      desc: 'Infant Traveler (Complimentary)',
      qty: String(gb.infants),
      unit: '$0.00',
      amount: '$0.00',
      accent: false,
    });
  }

  const addOns = Array.isArray(booking.selectedAddOns)
    ? booking.selectedAddOns
    : Array.isArray(pricing.addOns)
    ? pricing.addOns
    : [];

  addOns.forEach((addon) => {
    items.push({
      desc: `Add-On: ${cleanPdfText(addon.label || addon.id)}`,
      qty: String(addon.quantity || 1),
      unit: formatMoneyUsd(addon.unitPrice || addon.price || 0),
      amount: formatMoneyUsd(addon.total || addon.price || 0),
      accent: false,
    });
  });

  const promoDiscount = Number(pricing.promoDiscount ?? booking.promoDiscount) || 0;
  if (promoDiscount > 0) {
    items.push({
      desc: `Promotional Credit (${cleanPdfText(pricing.promoCode || booking.promoCode || 'PROMO')})`,
      qty: '1',
      unit: `-${formatMoneyUsd(promoDiscount)}`,
      amount: `-${formatMoneyUsd(promoDiscount)}`,
      accent: true,
    });
  }

  const taxPercent = Math.round((Number(pricing.taxRate) || 0.12) * 100);
  items.push(
    {
      desc: `Destination Taxes & VAT (${taxPercent}%)`,
      qty: '1',
      unit: formatMoneyUsd(pricing.tax || 0),
      amount: formatMoneyUsd(pricing.tax || 0),
      accent: false,
    },
    {
      desc: 'Concierge & Booking Protection Service Fee',
      qty: '1',
      unit: formatMoneyUsd(pricing.serviceFee || 0),
      amount: formatMoneyUsd(pricing.serviceFee || 0),
      accent: false,
    }
  );

  const tblY = tableStartY + 6;
  const hdrH = 8;
  const rowH = 8.5;
  const totalH = 13;
  const boxH = hdrH + items.length * rowH + totalH + 3;

  doc.setFillColor(...COLORS.ivory);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(margin, tblY, contentWidth, boxH, 3, 3, 'FD');

  doc.setFillColor(...COLORS.espresso);
  doc.roundedRect(margin, tblY, contentWidth, hdrH, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...COLORS.gold);
  doc.text('DESCRIPTION', margin + 5, tblY + 5.4);
  doc.text('QTY', margin + 114, tblY + 5.4, { align: 'right' });
  doc.text('UNIT PRICE', margin + 144, tblY + 5.4, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 5, tblY + 5.4, { align: 'right' });

  items.forEach((item, idx) => {
    const y = tblY + hdrH + 5.8 + idx * rowH;
    doc.setFont('helvetica', item.accent ? 'bold' : 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(...(item.accent ? COLORS.aegean : COLORS.inkSecondary));
    doc.text(item.desc.slice(0, 56), margin + 5, y);
    doc.text(item.qty, margin + 114, y, { align: 'right' });
    doc.text(item.unit, margin + 144, y, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(item.accent ? COLORS.aegean : COLORS.espresso));
    doc.text(item.amount, pageWidth - margin - 5, y, { align: 'right' });

    if (idx < items.length - 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.2);
      doc.line(margin + 4, y + 2.5, pageWidth - margin - 4, y + 2.5);
    }
  });

  const totalBarY = tblY + hdrH + items.length * rowH + 3;
  doc.setFillColor(...COLORS.espresso);
  doc.roundedRect(margin, totalBarY, contentWidth, totalH, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.gold);
  doc.text('TOTAL PAID — BALANCE DUE $0.00 (USD)', margin + 5, totalBarY + 8.3);
  doc.setFont('times', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...COLORS.limestone);
  doc.text(formatMoneyUsd(pricing.total || 0), pageWidth - margin - 5, totalBarY + 8.5, { align: 'right' });

  // Tax compliance note
  const noteY = Math.min(pageHeight - 30, totalBarY + totalH + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(
    'This computer-generated tax invoice serves as official proof of payment for accounting and travel expense reimbursement.',
    margin,
    noteY
  );

  drawFooterBar(doc, pageWidth, pageHeight, bookingRef, intentId);

  const safeRef = bookingRef.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `sonny-travel-invoice-${safeRef || 'receipt'}.pdf`;

  if (!skipSave) {
    doc.save(filename);
  }

  return { filename, doc };
}
