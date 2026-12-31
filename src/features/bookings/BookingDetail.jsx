import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiArrowLeft,
  FiCalendar,
  FiMapPin,
  FiUsers,
  FiDownload,
  FiFileText,
  FiClock,
  FiCheckCircle,
  FiXCircle,
  FiEdit3,
  FiSave,
  FiX,
  FiRefreshCw,
  FiShield,
  FiCreditCard,
  FiCopy,
  FiLock,
  FiPlus,
  FiTrash2,
  FiAlertCircle,
  FiAward,
  FiTag,
  FiStar,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { useAuthStore } from '@core/stores/authStore';
import { useBookingStore } from '@core/stores/bookingStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { PACKAGE_TIERS } from '@core/utils/pricing';
import {
  CANCELLATION_POLICIES,
  calculateCancellationRefund,
} from '@core/utils/cancellationPolicy';
import { buildQrPayload, generateQrDataUrl } from '@core/utils/qrCode';
import { downloadBookingIcs } from '@core/utils/calendarExport';
import {
  canDownloadBookingPdf,
  getPdfGatingReason,
  generateBookingPdf,
  generateTaxInvoicePdf,
} from '@core/utils/pdfTicket';
import RescheduleModal from './components/RescheduleModal';
import CancelPolicyModal from './components/CancelPolicyModal';
import CompletedJourneyReviewCard from './components/CompletedJourneyReviewCard';

function parseDateValue(input) {
  if (!input) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'object' && typeof input.seconds === 'number') {
    return new Date(input.seconds * 1000);
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatReadableDate(input, lang, withTime = false) {
  const d = parseDateValue(input);
  if (!d) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function getCountdownInfo(checkIn, nowMs, isAr) {
  const d = parseDateValue(checkIn);
  if (!d) return null;
  const diffDays = Math.ceil((d.getTime() - nowMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return null;
  if (diffDays === 0) {
    return { label: isAr ? 'اليوم' : 'Departs Today', urgent: true };
  }
  if (diffDays === 1) {
    return { label: isAr ? 'غداً' : 'Tomorrow', urgent: true };
  }
  return {
    label: isAr ? `بعد ${diffDays} يوم` : `In ${diffDays} days`,
    urgent: diffDays <= 5,
  };
}

function getStatusMeta(status, isAr) {
  switch (status) {
    case 'confirmed':
      return {
        label: isAr ? 'مؤكد' : 'Confirmed',
        badgeClass: 'bg-secondary-soft text-secondary border border-secondary/20',
      };
    case 'checked_in':
      return {
        label: isAr ? 'تم تسجيل الوصول' : 'Checked-In',
        badgeClass: 'bg-brand-soft text-brand border border-brand/25',
      };
    case 'completed':
      return {
        label: isAr ? 'مكتمل' : 'Completed',
        badgeClass: 'bg-surface-subtle text-ink border border-line-strong',
      };
    case 'no_show':
      return {
        label: isAr ? 'لم يحضر' : 'No-Show',
        badgeClass: 'bg-red-500/12 text-red-700 dark:text-red-400 border border-red-500/20',
      };
    case 'cancelled':
      return {
        label: isAr ? 'ملغى' : 'Cancelled',
        badgeClass: 'bg-red-500/12 text-red-700 dark:text-red-400 border border-red-500/20',
      };
    default:
      return {
        label: status || (isAr ? 'مؤكد' : 'Confirmed'),
        badgeClass: 'bg-surface-subtle text-ink-secondary border border-line',
      };
  }
}

function getRefundBadgeMeta(refundStatus, isAr) {
  if (refundStatus === 'refunded') {
    return {
      label: isAr ? 'مسترد بالكامل' : 'Refunded',
      className: 'bg-secondary-soft text-secondary border border-secondary/20',
    };
  }
  if (refundStatus === 'partial_refund') {
    return {
      label: isAr ? 'استرداد جزئي' : 'Partial Refund',
      className: 'bg-brand-soft text-brand border border-brand/25',
    };
  }
  if (refundStatus === 'non_refundable') {
    return {
      label: isAr ? 'غير قابل للاسترداد' : 'Non-Refundable',
      className: 'bg-surface-subtle text-ink-muted border border-line',
    };
  }
  return null;
}

function getTierInfo(booking, isAr) {
  const key = booking?.packageTier || booking?.pricing?.packageTier || 'standard';
  const tier = PACKAGE_TIERS[key] || PACKAGE_TIERS.standard;
  const arLabels = {
    standard: 'الباقة القياسية',
    deluxe: 'باقة ديلوكس',
    private: 'باقة خاصة حصرية',
  };
  return {
    id: tier.id,
    shortLabel: isAr ? arLabels[tier.id] || tier.shortLabel : tier.shortLabel,
    fullLabel: isAr ? arLabels[tier.id] || tier.label : tier.label,
    multiplier: tier.multiplier,
  };
}

function formatPartyBreakdown(gb, fallbackGuests, isAr) {
  const parts = [];
  if (gb?.adults > 0) {
    parts.push(`${gb.adults} ${isAr ? 'بالغ' : gb.adults === 1 ? 'Adult' : 'Adults'}`);
  }
  if (gb?.children > 0) {
    parts.push(`${gb.children} ${isAr ? 'طفل' : gb.children === 1 ? 'Child' : 'Children'}`);
  }
  if (gb?.infants > 0) {
    parts.push(`${gb.infants} ${isAr ? 'رضيع' : gb.infants === 1 ? 'Infant' : 'Infants'}`);
  }
  if (parts.length > 0) return parts.join(', ');
  const count = Math.max(1, Number(fallbackGuests) || 1);
  return `${count} ${isAr ? (count === 1 ? 'مسافر' : 'مسافرين') : count === 1 ? 'Guest' : 'Guests'}`;
}

function buildFallbackPassengers(booking, user) {
  if (Array.isArray(booking?.passengers) && booking.passengers.length > 0) {
    return booking.passengers.map((p, idx) => ({
      fullName: p.fullName || `Guest ${idx + 1}`,
      type: p.type || 'adult',
      passportOrId: p.passportOrId || '',
      dietary: p.dietary || '',
      pickupHotel: p.pickupHotel || '',
    }));
  }
  return [
    {
      fullName:
        booking?.cardholderName ||
        user?.displayName ||
        user?.email?.split('@')[0] ||
        'Lead Traveler',
      type: 'adult',
      passportOrId: '',
      dietary: '',
      pickupHotel: booking?.pickupLocation || '',
    },
  ];
}

export default function BookingDetail() {
  const { bookingId } = useParams();
  const user = useAuthStore((s) => s.user);
  const userProfile = useAuthStore((s) => s.userProfile);
  const bookings = useBookingStore((s) => s.bookings);
  const currentBooking = useBookingStore((s) => s.currentBooking);
  const getBookingById = useBookingStore((s) => s.getBookingById);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [nowMs] = useState(() => Date.now());
  const [fetchState, setFetchState] = useState({
    id: null,
    done: false,
    error: null,
  });
  const [qrState, setQrState] = useState({ key: '', url: null, error: null });
  const [downloadingType, setDownloadingType] = useState(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  // Passenger manifest inline editor state
  const [editingManifest, setEditingManifest] = useState(false);
  const [savingManifest, setSavingManifest] = useState(false);
  const [draftPassengers, setDraftPassengers] = useState([]);
  const [draftPickup, setDraftPickup] = useState('');
  const [draftRequests, setDraftRequests] = useState('');

  // Resolve booking from Zustand store (always synced by cancel/reschedule/updatePassengers/getBookingById)
  const storeBooking = useMemo(() => {
    if (!bookingId) return null;
    if (currentBooking?.id === bookingId) return currentBooking;
    return bookings.find((b) => b.id === bookingId) || null;
  }, [bookingId, currentBooking, bookings]);

  useEffect(() => {
    if (!bookingId) return undefined;
    let cancelled = false;
    getBookingById(bookingId)
      .then(() => {
        if (!cancelled) {
          setFetchState({ id: bookingId, done: true, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchState({
            id: bookingId,
            done: true,
            error: err?.message || 'Unable to load booking.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookingId, getBookingById]);

  const isAdmin = userProfile?.role === 'admin';
  const isAuthorized = Boolean(
    storeBooking && user?.uid && (storeBooking.userId === user.uid || isAdmin)
  );
  const booking = isAuthorized ? storeBooking : null;
  const isInitialLoading =
    Boolean(bookingId) && !storeBooking && (fetchState.id !== bookingId || !fetchState.done);

  // Async QR generation (never sync setState inside useEffect)
  const qrKey = booking
    ? `${booking.id}|${booking.bookingRef || ''}|${booking.checkInToken || ''}|${booking.departureId || ''}|${booking.guests || 1}`
    : '';

  useEffect(() => {
    if (!booking || !qrKey) return undefined;
    let cancelled = false;
    generateQrDataUrl(buildQrPayload(booking), { width: 240, margin: 2 })
      .then((url) => {
        if (!cancelled) setQrState({ key: qrKey, url, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          setQrState({
            key: qrKey,
            url: null,
            error: err?.message || 'Unable to render QR code',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [booking, qrKey]);

  const qrDataUrl = qrState.key === qrKey ? qrState.url : null;
  const qrLoading = Boolean(qrKey) && qrState.key !== qrKey;

  const status = booking?.status || 'confirmed';
  const isConfirmed = status === 'confirmed';
  const isCompleted = status === 'completed';
  const isCancelled = status === 'cancelled';
  const isNoShow = status === 'no_show';
  const canOwnerEdit = isConfirmed && booking?.userId === user?.uid;

  const policyType = booking?.cancellationPolicySnapshot?.policyType || 'moderate';
  const totalPaid = Number(booking?.pricing?.total) || 0;

  const liveRefundPreview = useMemo(() => {
    if (!booking) return null;
    return calculateCancellationRefund({
      checkIn: booking.checkIn,
      totalPaid,
      policyType,
      now: new Date(nowMs),
    });
  }, [booking, totalPaid, policyType, nowMs]);

  const displayedPassengers = useMemo(
    () => (booking ? buildFallbackPassengers(booking, user) : []),
    [booking, user]
  );

  // Handlers
  const handleCopyToken = async () => {
    const token = booking?.checkInToken || booking?.bookingRef || booking?.id;
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      toast.success(isAr ? 'تم نسخ رمز تسجيل الوصول' : 'Check-in token copied!');
    } catch {
      toast.error(isAr ? 'تعذر النسخ' : 'Unable to copy token');
    }
  };

  const handleDownloadTicket = async () => {
    if (!booking) return;
    if (!canDownloadBookingPdf(booking)) {
      toast.error(
        getPdfGatingReason(booking) ||
          (isAr ? 'التذكرة غير متاحة للتنزيل.' : 'E-Ticket PDF is unavailable for this booking.')
      );
      return;
    }
    setDownloadingType('ticket');
    try {
      await generateBookingPdf(booking);
      toast.success(isAr ? 'تم تنزيل التذكرة الإلكترونية PDF' : 'E-Ticket PDF downloaded!');
    } catch (err) {
      toast.error(err?.message || (isAr ? 'فشل إنشاء التذكرة' : 'Failed to generate E-Ticket PDF'));
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadInvoice = async () => {
    if (!booking) return;
    if (!canDownloadBookingPdf(booking)) {
      toast.error(
        getPdfGatingReason(booking) ||
          (isAr ? 'الفاتورة غير متاحة للتنزيل.' : 'Tax invoice PDF is unavailable for this booking.')
      );
      return;
    }
    setDownloadingType('invoice');
    try {
      await generateTaxInvoicePdf(booking);
      toast.success(isAr ? 'تم تنزيل الفاتورة الضريبية PDF' : 'Tax Invoice PDF downloaded!');
    } catch (err) {
      toast.error(err?.message || (isAr ? 'فشل إنشاء الفاتورة' : 'Failed to generate Tax Invoice PDF'));
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadIcs = () => {
    if (!booking) return;
    try {
      downloadBookingIcs(booking);
      toast.success(
        isAr ? 'تم تنزيل ملف التقويم (.ics) بنجاح' : 'Calendar invite (.ics) downloaded!'
      );
    } catch (err) {
      toast.error(err?.message || (isAr ? 'تعذر إنشاء ملف التقويم' : 'Unable to export calendar invite'));
    }
  };

  const handleStartEditManifest = () => {
    if (!booking) return;
    setDraftPassengers(buildFallbackPassengers(booking, user));
    setDraftPickup(booking.pickupLocation || '');
    setDraftRequests(booking.specialRequests || '');
    setEditingManifest(true);
  };

  const handlePassengerFieldChange = (index, field, value) => {
    setDraftPassengers((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddDraftPassenger = () => {
    if (draftPassengers.length >= 20) return;
    setDraftPassengers((prev) => [
      ...prev,
      {
        fullName: '',
        type: 'adult',
        passportOrId: '',
        dietary: '',
        pickupHotel: draftPickup || '',
      },
    ]);
  };

  const handleRemoveDraftPassenger = (index) => {
    if (draftPassengers.length <= 1) return;
    setDraftPassengers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveManifest = async (e) => {
    e.preventDefault();
    if (!booking || !user?.uid || savingManifest) return;

    const cleaned = draftPassengers.map((p, idx) => ({
      ...p,
      fullName: String(p.fullName || '').trim() || `Guest ${idx + 1}`,
      passportOrId: String(p.passportOrId || '').trim(),
      dietary: String(p.dietary || '').trim(),
      pickupHotel: String(p.pickupHotel || draftPickup || '').trim(),
    }));

    const hasMissingName = draftPassengers.some((p) => String(p.fullName || '').trim().length < 2);
    if (hasMissingName) {
      toast.error(
        isAr
          ? 'يرجى إدخال الاسم الكامل (حرفين على الأقل) لكل مسافر.'
          : 'Please enter a full name (at least 2 characters) for every traveler.'
      );
      return;
    }

    setSavingManifest(true);
    try {
      await useBookingStore.getState().updatePassengers(booking.id, user.uid, {
        passengers: cleaned,
        pickupLocation: draftPickup.trim(),
        specialRequests: draftRequests.trim(),
      });
      toast.success(
        isAr
          ? 'تم تحديث بيانات المسافرين ونقطة الالتقاء بنجاح.'
          : 'Traveler details & pickup preferences updated!'
      );
      setEditingManifest(false);
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر حفظ بيانات المسافرين.' : 'Unable to save passenger details.')
      );
    } finally {
      setSavingManifest(false);
    }
  };

  // Loading state
  if (isInitialLoading) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-4">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="skeleton h-8 w-44 rounded-full" />
          <div className="skeleton h-48 rounded-3xl" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="skeleton h-36 rounded-3xl" />
              <div className="skeleton h-64 rounded-3xl" />
            </div>
            <div className="skeleton h-96 rounded-3xl" />
          </div>
        </div>
      </div>
    );
  }

  // Not found / Unauthorized state
  if (!booking) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-4">
        <div className="max-w-2xl mx-auto text-center editorial-card rounded-3xl p-10 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-soft text-brand flex items-center justify-center mx-auto">
            <FiAlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-ink">
            {isAr ? 'تعذر العثور على هذا الحجز' : 'Reservation Not Found'}
          </h1>
          <p className="text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
            {fetchState.error ||
              (storeBooking && !isAuthorized
                ? isAr
                  ? 'لا تملك صلاحية عرض هذا الحجز. يرجى التأكد من تسجيل الدخول بالحساب الصحيح.'
                  : 'You do not have permission to view this reservation. Please ensure you are signed into the account that booked it.'
                : isAr
                ? 'لم نتمكن من العثور على سجل الحجز المطلوب.'
                : 'We could not locate this reservation record. It may have been removed or the reference link is incorrect.')}
          </p>
          <div className="pt-2">
            <Link
              to="/bookings"
              className="btn-premium inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold"
            >
              <FiArrowLeft className="w-4 h-4" />
              {isAr ? 'العودة إلى حجوزاتي' : 'Back to My Bookings'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const statusMeta = getStatusMeta(status, isAr);
  const refundMeta = getRefundBadgeMeta(booking.refundStatus, isAr);
  const tierInfo = getTierInfo(booking, isAr);
  const pdfAllowed = canDownloadBookingPdf(booking);
  const pdfBlockReason = getPdfGatingReason(booking);
  const countdown =
    !isCancelled && !isNoShow && status !== 'completed'
      ? getCountdownInfo(booking.checkIn, nowMs, isAr)
      : null;

  const pricing = booking.pricing || {};
  const guestBreakdown = booking.guestBreakdown || pricing.guestBreakdown || {
    adults: booking.guests || 1,
    children: 0,
    infants: 0,
  };
  const selectedAddOns = Array.isArray(booking.selectedAddOns) && booking.selectedAddOns.length > 0
    ? booking.selectedAddOns
    : Array.isArray(pricing.addOns)
    ? pricing.addOns
    : [];
  const promoDiscount = Number(pricing.promoDiscount ?? booking.promoDiscount) || 0;
  const promoCode = pricing.promoCode || booking.promoCode || null;
  const taxRatePercent = Math.round((Number(pricing.taxRate) || 0.12) * 100);
  const policySpec = CANCELLATION_POLICIES[policyType] || CANCELLATION_POLICIES.moderate;

  // Timeline stages
  const standardSteps = [
    {
      key: 'paid',
      label: isAr ? 'تم الحجز والدفع' : 'Booked & Paid',
      sub: formatReadableDate(booking.paidAt || booking.createdAt, lang),
      completed: true,
      active: false,
    },
    {
      key: 'confirmed',
      label: isAr ? 'مؤكد' : 'Confirmed',
      sub: booking.rescheduleCount > 0
        ? isAr
          ? `أعيدت جدولته (${booking.rescheduleCount})`
          : `Rescheduled (${booking.rescheduleCount}x)`
        : isAr
        ? 'المقاعد محجوزة'
        : 'Seats locked',
      completed: ['confirmed', 'checked_in', 'completed'].includes(status),
      active: status === 'confirmed',
    },
    {
      key: 'checked_in',
      label: isAr ? 'تم تسجيل الوصول' : 'Checked-In',
      sub: booking.checkedInAt
        ? formatReadableDate(booking.checkedInAt, lang)
        : isAr
        ? 'عند نقطة الالتقاء'
        : 'QR scan at lounge',
      completed: ['checked_in', 'completed'].includes(status),
      active: status === 'checked_in',
    },
    {
      key: 'completed',
      label: isAr ? 'مكتمل' : 'Completed',
      sub: isAr ? 'رحلة منتهية' : 'Journey complete',
      completed: status === 'completed',
      active: status === 'completed',
    },
  ];

  const cancelledSteps = [
    {
      key: 'paid',
      label: isAr ? 'تم الحجز والدفع' : 'Booked & Paid',
      sub: formatReadableDate(booking.paidAt || booking.createdAt, lang),
      tone: 'done',
    },
    {
      key: 'terminal',
      label: isNoShow
        ? isAr
          ? 'لم يحضر'
          : 'No-Show Recorded'
        : booking.refundStatus === 'refunded'
        ? isAr
          ? 'ملغى ومسترد بالكامل'
          : 'Cancelled & Refunded'
        : booking.refundStatus === 'partial_refund'
        ? isAr
          ? 'ملغى (استرداد جزئي)'
          : 'Cancelled (Partial Refund)'
        : isAr
        ? 'ملغى'
        : 'Cancelled',
      sub: formatReadableDate(booking.cancelledAt || booking.updatedAt, lang),
      tone: 'cancelled',
    },
  ];

  return (
    <div className="min-h-screen pt-28 pb-20 px-4">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Navigation Bar */}
        <AnimatedSection>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/bookings"
              className="inline-flex items-center gap-2 text-sm font-semibold text-ink-secondary hover:text-brand transition-colors"
            >
              <FiArrowLeft className="w-4 h-4" />
              {isAr ? 'العودة إلى حجوزاتي' : 'Back to My Bookings'}
            </Link>
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="font-mono font-semibold text-ink">
                {booking.bookingRef || booking.id}
              </span>
              {booking.rescheduleCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand font-semibold">
                  {isAr
                    ? `تمت إعادة الجدولة ${booking.rescheduleCount}×`
                    : `Rescheduled ${booking.rescheduleCount}×`}
                </span>
              )}
            </div>
          </div>
        </AnimatedSection>

        {/* Hero Summary Banner */}
        <AnimatedSection delay={0.04}>
          <div className="editorial-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row gap-5 items-stretch">
            <SmartImage
              src={booking.tourImage}
              alt={booking.tourTitle}
              fallbackQuery={booking.tourLocation || booking.tourTitle}
              className="w-full md:w-56 h-44 md:h-auto object-cover rounded-2xl shrink-0"
            />
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink border border-line inline-flex items-center gap-1">
                    <FiAward className="w-3.5 h-3.5 text-brand" />
                    {tierInfo.fullLabel}
                  </span>
                  {refundMeta && (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${refundMeta.className}`}
                    >
                      {refundMeta.label}
                    </span>
                  )}
                  {countdown && (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        countdown.urgent
                          ? 'bg-brand text-brand-fg'
                          : 'bg-brand-soft text-brand'
                      }`}
                    >
                      {countdown.label}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl md:text-3xl font-display font-bold text-ink leading-tight">
                  {booking.tourTitle}
                </h1>
                <p className="text-sm text-ink-muted flex items-center gap-1.5 mt-1">
                  <FiMapPin className="w-4 h-4 text-brand shrink-0" />
                  <span>{booking.tourLocation}</span>
                  {booking.tourDuration && (
                    <>
                      <span>•</span>
                      <span>{booking.tourDuration}</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
                <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <FiCalendar className="w-4 h-4 text-brand" />
                    {formatReadableDate(booking.checkIn, lang)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FiUsers className="w-4 h-4 text-secondary" />
                    {formatPartyBreakdown(guestBreakdown, booking.guests, isAr)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {booking.tourId && (
                    <Link
                      to={`/tours/${booking.tourId}`}
                      className="px-4 py-2 rounded-full editorial-pill text-xs font-semibold"
                    >
                      {isAr ? 'عرض تفاصيل الجولة' : 'View Tour Page'}
                    </Link>
                  )}
                  {isCompleted && (
                    <a
                      href="#review"
                      className="btn-premium px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <FiStar className="w-3.5 h-3.5" />
                      {isAr ? 'قيّم رحلتك' : 'Rate & Review Journey'}
                    </a>
                  )}
                  {canOwnerEdit && (
                    <button
                      type="button"
                      onClick={() => setRescheduleOpen(true)}
                      className="btn-premium px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FiRefreshCw className="w-3.5 h-3.5" />
                      {isAr ? 'إعادة جدولة المغادرة' : 'Reschedule Departure'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </AnimatedSection>

        {/* Visual Reservation State Timeline */}
        <AnimatedSection delay={0.08}>
          <div className="editorial-card rounded-3xl p-5 sm:p-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-5">
              {isAr ? 'مسار حالة الحجز' : 'Reservation Lifecycle'}
            </h2>

            {isCancelled || isNoShow ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {cancelledSteps.map((step, idx) => (
                    <div
                      key={step.key}
                      className={`rounded-2xl p-4 border flex items-center gap-3.5 ${
                        step.tone === 'cancelled'
                          ? 'bg-red-500/10 border-red-500/25'
                          : 'bg-surface-subtle border-line'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          step.tone === 'cancelled'
                            ? 'bg-red-600 text-white'
                            : 'bg-secondary text-white'
                        }`}
                      >
                        {step.tone === 'cancelled' ? (
                          <FiXCircle className="w-5 h-5" />
                        ) : (
                          <FiCheckCircle className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs text-ink-muted font-semibold">
                          {isAr ? `المرحلة ${idx + 1}` : `Stage ${idx + 1}`}
                        </p>
                        <p className="font-bold text-ink text-sm">{step.label}</p>
                        <p className="text-xs text-ink-muted">{step.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Refund Ledger Callout */}
                {isCancelled && (
                  <div className="rounded-2xl bg-surface-subtle border border-line p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        {isAr ? 'سجل الاسترداد المالي' : 'Cancellation Refund Ledger'}
                      </p>
                      <p className="text-sm text-ink-secondary">
                        {booking.refund?.tierLabel ||
                          (isAr
                            ? 'تمت معالجة الإلغاء وإرجاع المقاعد إلى المخزون.'
                            : 'Cancellation processed and reserved seats restored to live inventory.')}
                      </p>
                      {booking.refund?.refundId && (
                        <p className="text-xs font-mono text-ink-muted">
                          {isAr ? 'مرجع الاسترداد:' : 'Refund ID:'} {booking.refund.refundId}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-5">
                      <div className="text-right">
                        <span className="block text-[11px] text-ink-muted">
                          {isAr ? 'الغرامة' : 'Penalty'}
                        </span>
                        <span className="font-bold text-sm text-ink">
                          {formatPrice(booking.refund?.penalty ?? 0, { decimals: 2 })}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] text-ink-muted">
                          {isAr ? 'المبلغ المسترد' : 'Refunded'}
                        </span>
                        <span className="font-display font-bold text-xl text-secondary">
                          {formatPrice(booking.refund?.amount ?? 0, { decimals: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 relative">
                {standardSteps.map((step, idx) => (
                  <div key={step.key} className="relative flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2">
                    <div className="flex items-center w-auto sm:w-full gap-2">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border transition-colors ${
                          step.active
                            ? 'bg-brand text-brand-fg border-brand ring-4 ring-brand-soft'
                            : step.completed
                            ? 'bg-secondary text-white border-secondary'
                            : 'bg-surface-subtle text-ink-muted border-line-strong'
                        }`}
                      >
                        {step.completed ? <FiCheckCircle className="w-4 h-4" /> : idx + 1}
                      </div>
                      {idx < standardSteps.length - 1 && (
                        <div
                          className={`hidden sm:block h-0.5 flex-1 rounded-full ${
                            standardSteps[idx + 1].completed ? 'bg-secondary' : 'bg-line-strong'
                          }`}
                        />
                      )}
                    </div>
                    <div>
                      <p
                        className={`text-sm font-bold ${
                          step.active
                            ? 'text-brand'
                            : step.completed
                            ? 'text-ink'
                            : 'text-ink-muted'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-xs text-ink-muted">{step.sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AnimatedSection>

        {/* Main Two-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Completed Journey Review + Passenger Manifest + Price Ledger + Policy */}
          <div className="lg:col-span-2 space-y-6">
            {/* Post-Journey Verified Review & Feedback Card (shown when Admin marks Completed) */}
            {isCompleted && (
              <AnimatedSection delay={0.1}>
                <CompletedJourneyReviewCard
                  booking={booking}
                  user={user}
                  userProfile={userProfile}
                />
              </AnimatedSection>
            )}

            {/* Self-Service Passenger Manifest & Pickup Editor */}
            <AnimatedSection delay={0.12}>
              <div className="editorial-card rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-display font-bold text-ink">
                      {isAr ? 'قائمة المسافرين وتفاصيل الالتقاء' : 'Passenger Manifest & Pickup'}
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {isAr
                        ? 'بيانات المسافرين المسجلة لدى خدمة الكونسيرج لتسجيل الوصول.'
                        : 'Traveler details registered for lounge check-in and private transfers.'}
                    </p>
                  </div>

                  {canOwnerEdit && !editingManifest && (
                    <button
                      type="button"
                      onClick={handleStartEditManifest}
                      className="px-4 py-2 rounded-full editorial-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FiEdit3 className="w-3.5 h-3.5 text-brand" />
                      {isAr ? 'تعديل بيانات المسافرين والالتقاء' : 'Edit Traveler Details & Pickup'}
                    </button>
                  )}
                </div>

                {editingManifest ? (
                  <form onSubmit={handleSaveManifest} className="space-y-5">
                    <div className="space-y-3">
                      {draftPassengers.map((p, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl bg-surface-subtle border border-line p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-brand">
                              {isAr ? `المسافر #${idx + 1}` : `Traveler #${idx + 1}`}
                            </span>
                            {draftPassengers.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftPassenger(idx)}
                                className="text-xs text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FiTrash2 className="w-3.5 h-3.5" />
                                {isAr ? 'حذف' : 'Remove'}
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                                {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={120}
                                value={p.fullName}
                                onChange={(e) =>
                                  handlePassengerFieldChange(idx, 'fullName', e.target.value)
                                }
                                placeholder={isAr ? 'الاسم كما في جواز السفر' : 'As shown on passport'}
                                className="editorial-input w-full px-3.5 py-2 rounded-xl text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                                {isAr ? 'الفئة' : 'Traveler Type'}
                              </label>
                              <select
                                value={p.type}
                                onChange={(e) =>
                                  handlePassengerFieldChange(idx, 'type', e.target.value)
                                }
                                className="editorial-input w-full px-3.5 py-2 rounded-xl text-sm"
                              >
                                <option value="adult">{isAr ? 'بالغ' : 'Adult'}</option>
                                <option value="child">{isAr ? 'طفل' : 'Child'}</option>
                                <option value="infant">{isAr ? 'رضيع' : 'Infant'}</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                                {isAr ? 'رقم الجواز / الهوية' : 'Passport / ID Number'}
                              </label>
                              <input
                                type="text"
                                maxLength={60}
                                value={p.passportOrId}
                                onChange={(e) =>
                                  handlePassengerFieldChange(idx, 'passportOrId', e.target.value)
                                }
                                placeholder={isAr ? 'اختياري' : 'Optional'}
                                className="editorial-input w-full px-3.5 py-2 rounded-xl text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-ink-muted mb-1">
                                {isAr ? 'المتطلبات الغذائية / الحساسية' : 'Dietary / Accessibility Notes'}
                              </label>
                              <input
                                type="text"
                                maxLength={160}
                                value={p.dietary}
                                onChange={(e) =>
                                  handlePassengerFieldChange(idx, 'dietary', e.target.value)
                                }
                                placeholder={isAr ? 'نباتي، حلال، بدون غلوتين...' : 'Halal, vegetarian, allergies...'}
                                className="editorial-input w-full px-3.5 py-2 rounded-xl text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      {draftPassengers.length < 20 && (
                        <button
                          type="button"
                          onClick={handleAddDraftPassenger}
                          className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FiPlus className="w-3.5 h-3.5" />
                          {isAr ? 'إضافة مسافر آخر للقائمة' : 'Add Another Traveler to Manifest'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 pt-2 border-t border-line">
                      <div>
                        <label className="block text-xs font-semibold text-ink-secondary mb-1">
                          {isAr ? 'موقع الاستلام / نقطة الالتقاء' : 'Pickup Hotel / Meeting Point'}
                        </label>
                        <input
                          type="text"
                          maxLength={220}
                          value={draftPickup}
                          onChange={(e) => setDraftPickup(e.target.value)}
                          placeholder={
                            isAr
                              ? 'اسم الفندق أو العنوان أو صالة سوني ترافل'
                              : 'Hotel name, lobby address, or Sonny Travel Lounge'
                          }
                          className="editorial-input w-full px-3.5 py-2.5 rounded-xl text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-ink-secondary mb-1">
                          {isAr ? 'طلبات خاصة للكونسيرج' : 'Special Concierge Requests'}
                        </label>
                        <textarea
                          rows={3}
                          maxLength={1000}
                          value={draftRequests}
                          onChange={(e) => setDraftRequests(e.target.value)}
                          placeholder={
                            isAr
                              ? 'مناسبة خاصة، مقعد طفل، تفاصيل رحلة الطيران...'
                              : 'Celebration notes, child seat, flight arrival info...'
                          }
                          className="editorial-input w-full px-3.5 py-2.5 rounded-xl text-sm resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingManifest(false)}
                        disabled={savingManifest}
                        className="px-4 py-2 rounded-full editorial-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FiX className="w-3.5 h-3.5" />
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={savingManifest}
                        className="btn-premium px-5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <FiSave className="w-3.5 h-3.5" />
                        {savingManifest
                          ? isAr
                            ? 'جارٍ الحفظ...'
                            : 'Saving...'
                          : isAr
                          ? 'حفظ التغييرات'
                          : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {displayedPassengers.map((p, idx) => (
                        <div
                          key={`${p.fullName}-${idx}`}
                          className="rounded-2xl bg-surface-subtle border border-line p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-ink text-sm truncate">
                              {idx + 1}. {p.fullName}
                            </p>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-surface-card border border-line text-ink-secondary shrink-0">
                              {p.type === 'child'
                                ? isAr
                                  ? 'طفل'
                                  : 'Child'
                                : p.type === 'infant'
                                ? isAr
                                  ? 'رضيع'
                                  : 'Infant'
                                : isAr
                                ? 'بالغ'
                                : 'Adult'}
                            </span>
                          </div>
                          <div className="text-xs text-ink-muted space-y-0.5">
                            <p>
                              <span className="font-medium text-ink-secondary">
                                {isAr ? 'الجواز / الهوية:' : 'ID / Passport:'}
                              </span>{' '}
                              {p.passportOrId || (isAr ? 'غير محدد' : 'Not provided')}
                            </p>
                            <p>
                              <span className="font-medium text-ink-secondary">
                                {isAr ? 'ملاحظات غذائية:' : 'Dietary:'}
                              </span>{' '}
                              {p.dietary || (isAr ? 'لا يوجد' : 'None')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
                      <div className="rounded-2xl bg-surface border border-line p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                          {isAr ? 'نقطة الاستلام / الالتقاء' : 'Pickup / Meeting Point'}
                        </p>
                        <p className="text-sm font-medium text-ink">
                          {booking.pickupLocation ||
                            booking.tourLocation ||
                            (isAr ? 'صالة سوني ترافل الرئيسية' : 'Main Concierge Lounge')}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-surface border border-line p-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                          {isAr ? 'الطلبات الخاصة' : 'Special Requests'}
                        </p>
                        <p className="text-sm text-ink-secondary">
                          {booking.specialRequests ||
                            (isAr ? 'لا توجد طلبات إضافية' : 'No special requests recorded')}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </AnimatedSection>

            {/* Full Itemized Price & Payment Ledger */}
            <AnimatedSection delay={0.16}>
              <div className="editorial-card rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-display font-bold text-ink">
                      {isAr ? 'بيان الأسعار والدفع المفصل' : 'Itemized Price & Payment Ledger'}
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {isAr
                        ? 'تفاصيل الباقة، المسافرين، الإضافات، والضرائب.'
                        : 'Full fare breakdown, package tier, optional add-ons, and verified payment receipt.'}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-secondary-soft text-secondary">
                    {booking.paymentStatus === 'paid'
                      ? isAr
                        ? 'مدفوع وموثق'
                        : 'Verified Paid'
                      : booking.paymentStatus || 'Pending'}
                  </span>
                </div>

                <div className="rounded-2xl bg-surface border border-line divide-y divide-line text-sm">
                  {/* Package Tier Row */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">{tierInfo.fullLabel}</p>
                      <p className="text-xs text-ink-muted">
                        {pricing.departureMultiplier && pricing.departureMultiplier !== 1
                          ? isAr
                            ? `معامل الموسم: ×${pricing.departureMultiplier}`
                            : `Seasonal rate factor: ×${pricing.departureMultiplier}`
                          : isAr
                          ? 'التسعيرة القياسية للرحلة'
                          : 'Standard seasonal fare'}
                      </p>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-brand-soft text-brand">
                      ×{tierInfo.multiplier}
                    </span>
                  </div>

                  {/* Adult / Child / Infant Breakdown */}
                  {pricing.adultsSubtotal !== undefined ? (
                    <>
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-ink-secondary">
                          {isAr
                            ? `بالغون (${guestBreakdown.adults} × ${formatPrice(pricing.basePrice || 0, { decimals: 2 })})`
                            : `Adults (${guestBreakdown.adults} × ${formatPrice(pricing.basePrice || 0, { decimals: 2 })})`}
                        </span>
                        <span className="font-semibold text-ink">
                          {formatPrice(pricing.adultsSubtotal || 0, { decimals: 2 })}
                        </span>
                      </div>
                      {guestBreakdown.children > 0 && (
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <span className="text-ink-secondary">
                            {isAr
                              ? `أطفال (${guestBreakdown.children} × ${formatPrice(pricing.childUnitPrice || 0, { decimals: 2 })})`
                              : `Children (${guestBreakdown.children} × ${formatPrice(pricing.childUnitPrice || 0, { decimals: 2 })})`}
                          </span>
                          <span className="font-semibold text-ink">
                            {formatPrice(pricing.childrenSubtotal || 0, { decimals: 2 })}
                          </span>
                        </div>
                      )}
                      {guestBreakdown.infants > 0 && (
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <span className="text-ink-secondary">
                            {isAr
                              ? `رضّع (${guestBreakdown.infants})`
                              : `Infants (${guestBreakdown.infants})`}
                          </span>
                          <span className="font-semibold text-secondary">
                            {isAr ? 'مجاني' : 'Complimentary'}
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-ink-secondary">
                        {isAr
                          ? `سعر الرحلة (${booking.guests || 1} ضيوف × ${formatPrice(pricing.basePrice || 0, { decimals: 2 })})`
                          : `Tour Fare (${booking.guests || 1} guest${(booking.guests || 1) === 1 ? '' : 's'} × ${formatPrice(pricing.basePrice || 0, { decimals: 2 })})`}
                      </span>
                      <span className="font-semibold text-ink">
                        {formatPrice(pricing.fareSubtotal ?? pricing.subtotal ?? 0, { decimals: 2 })}
                      </span>
                    </div>
                  )}

                  {/* Add-ons */}
                  {selectedAddOns.length > 0 &&
                    selectedAddOns.map((addon) => (
                      <div
                        key={addon.id || addon.label}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <span className="text-ink-secondary">
                          {addon.label || addon.id}
                          {addon.quantity > 1 ? ` × ${addon.quantity}` : ''}
                        </span>
                        <span className="font-semibold text-ink">
                          {formatPrice(addon.total ?? addon.price ?? 0, { decimals: 2 })}
                        </span>
                      </div>
                    ))}

                  {/* Promo Discount */}
                  {promoDiscount > 0 && (
                    <div className="px-4 py-3 flex items-center justify-between gap-3 bg-secondary-soft/40">
                      <span className="text-secondary font-semibold inline-flex items-center gap-1.5">
                        <FiTag className="w-3.5 h-3.5" />
                        {isAr ? 'خصم الرمز الترويجي' : 'Promo Discount'}
                        {promoCode ? ` (${promoCode})` : ''}
                      </span>
                      <span className="font-bold text-secondary">
                        -{formatPrice(promoDiscount, { decimals: 2 })}
                      </span>
                    </div>
                  )}

                  {/* Taxes & Service Fee */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-ink-secondary">
                      {isAr
                        ? `الضرائب والرسوم المحلية (${taxRatePercent}%)`
                        : `Destination Taxes & Fees (${taxRatePercent}%)`}
                    </span>
                    <span className="font-semibold text-ink">
                      {formatPrice(pricing.tax || 0, { decimals: 2 })}
                    </span>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-ink-secondary">
                      {isAr ? 'رسوم الخدمة وحماية الحجز' : 'Concierge & Booking Protection Fee'}
                    </span>
                    <span className="font-semibold text-ink">
                      {formatPrice(pricing.serviceFee || 0, { decimals: 2 })}
                    </span>
                  </div>

                  {/* Grand Total */}
                  <div className="px-4 py-4 flex items-center justify-between gap-3 bg-surface-subtle rounded-b-2xl">
                    <span className="font-bold text-ink">
                      {isAr ? 'الإجمالي المدفوع' : 'Total Paid'}
                    </span>
                    <span className="text-xl font-display font-bold text-brand">
                      {formatPrice(totalPaid, { decimals: 2 })}
                    </span>
                  </div>
                </div>

                {/* Payment Method Proof */}
                <div className="rounded-2xl bg-surface-subtle border border-line p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-surface-card border border-line flex items-center justify-center text-brand">
                      <FiCreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-ink">
                        {(booking.paymentBrand || 'Card').toUpperCase()} ••••{' '}
                        {booking.paymentLast4 || '0000'}
                      </p>
                      <p className="text-ink-muted font-mono">
                        {booking.paymentIntentId || 'VERIFIED'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-ink-muted">
                    <p>{isAr ? 'تاريخ الدفع' : 'Paid On'}</p>
                    <p className="font-semibold text-ink">
                      {formatReadableDate(booking.paidAt || booking.createdAt, lang)}
                    </p>
                  </div>
                </div>
              </div>
            </AnimatedSection>

            {/* Transparent Cancellation Policy Panel (hidden once journey is completed) */}
            {!isCompleted && (
              <AnimatedSection delay={0.2}>
                <div className="editorial-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                        <FiShield className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-xl font-display font-bold text-ink">
                          {isAr ? 'سياسة الإلغاء والاسترداد الشفافة' : 'Cancellation Policy & Refund Estimate'}
                        </h2>
                        <p className="text-xs text-ink-muted mt-0.5">
                          {booking.cancellationPolicySnapshot?.shortDescription ||
                            policySpec.shortDescription}
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-surface-subtle text-ink border border-line">
                      {policySpec.label}
                    </span>
                  </div>

                  {liveRefundPreview && !isCancelled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-2xl bg-surface-subtle border border-line p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {isAr ? 'آخر موعد للإلغاء المجاني' : 'Free-Cancel Deadline'}
                        </p>
                        <p className="text-sm font-bold text-ink mt-1">
                          {liveRefundPreview.freeCancelDeadlineIso
                            ? formatReadableDate(liveRefundPreview.freeCancelDeadlineIso, lang, true)
                            : isAr
                            ? 'غير متاح (سياسة صارمة)'
                            : 'N/A (Strict Tier)'}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-surface-subtle border border-line p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {isAr ? 'نسبة الاسترداد الآن' : 'Current Refund Eligibility'}
                        </p>
                        <p className="text-sm font-bold text-secondary mt-1">
                          {liveRefundPreview.refundPercent}% (
                          {formatPrice(liveRefundPreview.refundAmount, { decimals: 2 })})
                        </p>
                      </div>

                      <div className="rounded-2xl bg-surface-subtle border border-line p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {isAr ? 'رسوم الإلغاء الحالية' : 'Current Penalty'}
                        </p>
                        <p className="text-sm font-bold text-ink mt-1">
                          {formatPrice(liveRefundPreview.penaltyAmount, { decimals: 2 })}
                        </p>
                      </div>
                    </div>
                  )}

                  {canOwnerEdit && (
                    <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-ink-muted">
                        {isAr
                          ? 'تغيّرت خططك؟ يمكنك تغيير الموعد مجاناً أو مراجعة تفاصيل الاسترداد قبل الإلغاء.'
                          : 'Plans changed? Reschedule to another open date or review exact refund terms before cancelling.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setCancelOpen(true)}
                        className="px-4 py-2 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FiXCircle className="w-4 h-4" />
                        {isAr ? 'إلغاء الحجز' : 'Cancel Reservation'}
                      </button>
                    </div>
                  )}
                </div>
              </AnimatedSection>
            )}
          </div>

          {/* Right Column: Live Scannable Digital Boarding Pass Card */}
          <div className="lg:sticky lg:top-28 space-y-4">
            <AnimatedSection delay={0.1}>
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="editorial-card rounded-3xl overflow-hidden"
              >
                {/* Boarding Pass Header Strip */}
                <div className="bg-surface-alt px-5 py-4 border-b border-line flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-brand">
                      {isAr ? 'بطاقة الصعود الرقمية' : 'DIGITAL BOARDING PASS'}
                    </p>
                    <p className="font-display font-bold text-ink text-base mt-0.5">
                      Sonny Travel CRS
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                {/* QR Code Container */}
                <div className="p-6 flex flex-col items-center text-center border-b border-dashed border-line-strong">
                  <div className="relative p-3 rounded-2xl bg-surface border border-line-strong shadow-sm">
                    {qrLoading ? (
                      <div className="w-48 h-48 skeleton rounded-xl" />
                    ) : qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`Check-in QR for ${booking.bookingRef || booking.id}`}
                        className={`w-48 h-48 rounded-xl object-contain ${
                          isCancelled ? 'opacity-25 grayscale' : ''
                        }`}
                      />
                    ) : (
                      <div className="w-48 h-48 rounded-xl bg-surface-subtle flex items-center justify-center text-xs text-ink-muted px-4">
                        {qrState.error || (isAr ? 'تعذر تحميل رمز QR' : 'QR preview unavailable')}
                      </div>
                    )}

                    {isCancelled && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="px-4 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-widest shadow-lg -rotate-12">
                          {isAr ? 'تذكرة ملغاة' : 'VOID'}
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-ink-muted mt-3">
                    {isCancelled
                      ? isAr
                        ? 'هذه البطاقة غير صالحة للاستخدام.'
                        : 'This boarding pass is void and cannot be scanned.'
                      : isCompleted
                      ? isAr
                        ? 'اكتملت الرحلة بنجاح — محفوظة كتذكار رقمي وإثبات رسمي.'
                        : 'Journey completed — preserved as your verified travel keepsake.'
                      : isAr
                      ? 'اعرض هذا الرمز لمشرف الاستقبال قبل 20 دقيقة من المغادرة.'
                      : 'Present this QR code with photo ID 20 minutes before departure.'}
                  </p>
                </div>

                {/* Boarding Pass Key Details */}
                <div className="p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">
                      {isAr ? 'مرجع الحجز' : 'Booking Reference'}
                    </span>
                    <span className="font-mono font-bold text-ink">
                      {booking.bookingRef || booking.id}
                    </span>
                  </div>

                  {booking.checkInToken && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">
                        {isAr ? 'رمز تسجيل الوصول' : 'Check-In Token'}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyToken}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-brand hover:underline cursor-pointer"
                        title={isAr ? 'نسخ الرمز' : 'Copy token'}
                      >
                        <span className="truncate max-w-[140px]">{booking.checkInToken}</span>
                        <FiCopy className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted flex items-center gap-1">
                      <FiClock className="w-3.5 h-3.5 text-brand" />
                      {isAr ? 'تاريخ المغادرة' : 'Departure Date'}
                    </span>
                    <span className="font-semibold text-ink">
                      {formatReadableDate(booking.checkIn, lang)}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <span className="text-ink-muted shrink-0">
                      {isAr ? 'نقطة الالتقاء' : 'Meeting Point'}
                    </span>
                    <span className="font-semibold text-ink text-right">
                      {booking.pickupLocation ||
                        booking.tourLocation ||
                        (isAr ? 'صالة الاستقبال' : 'Concierge Lounge')}
                    </span>
                  </div>
                </div>

                {/* Quick Document & Calendar Buttons */}
                <div className="px-5 pb-5 space-y-2.5">
                  {pdfAllowed ? (
                    <>
                      <button
                        type="button"
                        disabled={downloadingType !== null}
                        onClick={handleDownloadTicket}
                        className="btn-premium w-full py-2.5 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <FiDownload className="w-4 h-4" />
                        {downloadingType === 'ticket'
                          ? isAr
                            ? 'جارٍ إنشاء التذكرة...'
                            : 'Generating E-Ticket...'
                          : isAr
                          ? 'تنزيل التذكرة الإلكترونية (PDF)'
                          : 'Download E-Ticket PDF'}
                      </button>

                      <button
                        type="button"
                        disabled={downloadingType !== null}
                        onClick={handleDownloadInvoice}
                        className="w-full py-2.5 px-4 rounded-full editorial-pill text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <FiFileText className="w-4 h-4 text-brand" />
                        {downloadingType === 'invoice'
                          ? isAr
                            ? 'جارٍ إنشاء الفاتورة...'
                            : 'Generating Invoice...'
                          : isAr
                          ? 'تنزيل الفاتورة الضريبية (PDF)'
                          : 'Download Tax Invoice PDF'}
                      </button>
                    </>
                  ) : (
                    <div
                      title={pdfBlockReason || 'PDF unavailable'}
                      className="w-full py-2.5 px-4 rounded-full bg-surface-subtle border border-line text-ink-muted text-xs font-semibold inline-flex items-center justify-center gap-2 opacity-75"
                    >
                      <FiLock className="w-3.5 h-3.5" />
                      {isCancelled
                        ? isAr
                          ? 'التذكرة ملغاة'
                          : 'Ticket Void'
                        : pdfBlockReason ||
                          (isAr ? 'يتطلب التحقق من الدفع' : 'Payment verification required')}
                    </div>
                  )}

                  {!isCancelled && !isCompleted && booking.checkIn && (
                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="w-full py-2.5 px-4 rounded-full border border-line-strong text-ink hover:border-brand hover:text-brand transition-colors text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FiCalendar className="w-4 h-4" />
                      {isAr ? 'إضافة إلى التقويم (.ics)' : 'Add to Calendar (.ics)'}
                    </button>
                  )}
                </div>
              </motion.div>
            </AnimatedSection>
          </div>
        </div>
      </div>

      {/* Self-Service Modals */}
      <RescheduleModal
        isOpen={rescheduleOpen}
        booking={booking}
        onClose={() => setRescheduleOpen(false)}
      />

      <CancelPolicyModal
        isOpen={cancelOpen}
        booking={booking}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
