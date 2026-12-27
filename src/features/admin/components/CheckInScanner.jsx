import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  FiCheckCircle,
  FiAlertTriangle,
  FiXCircle,
  FiSearch,
  FiShield,
  FiUsers,
  FiCalendar,
  FiCreditCard,
  FiAward,
  FiUserX,
  FiExternalLink,
  FiMapPin,
  FiX,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { parseQrPayload } from '@core/utils/qrCode';
import { firestoreService } from '@core/firebase/firestore';
import { useAuthStore } from '@core/stores/authStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

function formatShortDate(iso, lang) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPaymentProof(booking, formatPrice, isAr) {
  const statusLabel =
    booking.paymentStatus === 'paid'
      ? isAr
        ? 'مدفوع'
        : 'Paid'
      : booking.paymentStatus || 'Pending';
  const brand =
    booking.paymentBrand ||
    booking.payment?.brand ||
    booking.payment?.cardBrand ||
    'Card';
  const last4 =
    booking.paymentLast4 ||
    booking.payment?.last4 ||
    booking.payment?.cardLast4 ||
    '';
  const total = formatPrice(booking.pricing?.total || 0, { decimals: 2 });
  if (last4) {
    return `${statusLabel} • ${brand} •••• ${last4} (${total})`;
  }
  return `${statusLabel} • ${total}`;
}

export default function CheckInScanner({ bookings = [], departures = [] }) {
  const user = useAuthStore((s) => s.user);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [scanInput, setScanInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(null);

  // Capture today's midnight once on mount (React Hooks v7 pure render compliance)
  const [todayStartMs] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  });

  const departureMap = useMemo(() => {
    const map = new Map();
    departures.forEach((d) => map.set(d.id, d));
    return map;
  }, [departures]);

  const parsedPayload = useMemo(
    () => (submittedQuery ? parseQrPayload(submittedQuery) : null),
    [submittedQuery]
  );

  // Resolve the active booking from either quick-select OR scanned/pasted input
  const matchedBooking = useMemo(() => {
    if (selectedBookingId) {
      return bookings.find((b) => b.id === selectedBookingId) || null;
    }
    if (!submittedQuery) return null;

    const rawTrimmed = submittedQuery.trim();
    const rawUpper = rawTrimmed.toUpperCase();

    if (parsedPayload) {
      const found = bookings.find((b) => {
        if (parsedPayload.token && b.checkInToken === parsedPayload.token) {
          return true;
        }
        if (
          parsedPayload.ref &&
          String(b.bookingRef || '').toUpperCase() ===
            parsedPayload.ref.toUpperCase()
        ) {
          return true;
        }
        return false;
      });
      if (found) return found;
    }

    // Fallback direct match against bookingRef, checkInToken, or Firestore doc ID
    return (
      bookings.find(
        (b) =>
          String(b.bookingRef || '').toUpperCase() === rawUpper ||
          String(b.checkInToken || '') === rawTrimmed ||
          b.id === rawTrimmed
      ) || null
    );
  }, [bookings, selectedBookingId, submittedQuery, parsedPayload]);

  // Quick-select list: today's & upcoming confirmed or checked-in bookings
  const quickSelectBookings = useMemo(() => {
    const eligible = bookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'checked_in'
    );
    return [...eligible]
      .sort((a, b) => {
        const aTime = Date.parse(a.checkIn || '') || Number.MAX_SAFE_INTEGER;
        const bTime = Date.parse(b.checkIn || '') || Number.MAX_SAFE_INTEGER;
        const aUpcoming = aTime >= todayStartMs ? 0 : 1;
        const bUpcoming = bTime >= todayStartMs ? 0 : 1;
        if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
        return aTime - bTime;
      })
      .slice(0, 14);
  }, [bookings, todayStartMs]);

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    const clean = scanInput.trim();
    if (!clean) {
      toast.error(
        isAr
          ? 'أدخل رمز QR أو رقم الحجز للتحقق'
          : 'Paste a QR payload, CHK token, or ST booking reference'
      );
      return;
    }
    setSelectedBookingId('');
    setSubmittedQuery(clean);
  };

  const handleQuickSelect = (booking) => {
    setSelectedBookingId(booking.id);
    setSubmittedQuery(booking.bookingRef || booking.checkInToken || booking.id);
    setScanInput(booking.bookingRef || booking.checkInToken || booking.id);
  };

  const handleClear = () => {
    setScanInput('');
    setSubmittedQuery('');
    setSelectedBookingId('');
  };

  const handleTransition = async (nextStatus) => {
    if (!matchedBooking?.id) return;
    if (!user?.uid) {
      toast.error(
        isAr ? 'يجب تسجيل الدخول كمسؤول أولاً' : 'Admin sign-in is required'
      );
      return;
    }

    setUpdatingStatus(nextStatus);
    try {
      await firestoreService.checkInBookingTransaction({
        bookingId: matchedBooking.id,
        adminUid: user.uid,
        nextStatus,
      });

      const messages = {
        checked_in: isAr
          ? 'تم تأكيد تسجيل وصول المسافرين بنجاح!'
          : 'Check-in confirmed and logged to audit trail!',
        completed: isAr
          ? 'تم إتمام الرحلة بنجاح (تم فتح التقييم الموثّق للمسافر)!'
          : 'Tour marked completed — verified review unlocked!',
        no_show: isAr
          ? 'تم تسجيل الحجز كعدم حضور (No-Show)'
          : 'Booking marked as No-Show',
      };
      toast.success(messages[nextStatus] || 'Booking status updated');
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر تحديث حالة التذكرة' : 'Failed to update ticket status')
      );
    } finally {
      setUpdatingStatus(null);
    }
  };

  const verificationBanner = useMemo(() => {
    if (!submittedQuery && !selectedBookingId) return null;

    if (!matchedBooking) {
      return {
        code: 'NOT FOUND',
        title: isAr ? 'التذكرة غير موجودة' : 'NOT FOUND',
        subtitle: isAr
          ? 'لم يتم العثور على أي حجز يطابق رمز QR أو رقم المرجع المُدخل.'
          : 'No reservation matched the scanned QR payload, token, or booking reference.',
        icon: FiXCircle,
        cls: 'bg-red-500/12 border-red-500/35 text-red-700 dark:text-red-300',
      };
    }

    if (matchedBooking.status === 'cancelled') {
      return {
        code: 'CANCELLED',
        title: isAr ? 'تذكرة ملغاة' : 'CANCELLED',
        subtitle: isAr
          ? 'تم إلغاء هذا الحجز ولا يمكن تسجيل الوصول به.'
          : 'This reservation has been cancelled and cannot be checked in.',
        icon: FiXCircle,
        cls: 'bg-red-500/12 border-red-500/35 text-red-700 dark:text-red-300',
      };
    }

    if (matchedBooking.status === 'checked_in') {
      return {
        code: 'ALREADY CHECKED IN',
        title: isAr ? 'تم تسجيل الوصول مسبقاً' : 'ALREADY CHECKED IN',
        subtitle: isAr
          ? 'المسافرون مسجّلون بالفعل. يمكنك الآن إتمام الرحلة لفتح التقييم الموثّق.'
          : 'Guests are already checked in. Mark tour completed after dispatch to unlock verified reviews.',
        icon: FiAlertTriangle,
        cls: 'bg-brand-soft border-brand/40 text-brand',
      };
    }

    if (matchedBooking.status === 'completed') {
      return {
        code: 'COMPLETED',
        title: isAr ? 'رحلة مكتملة' : 'TOUR COMPLETED',
        subtitle: isAr
          ? 'اكتملت هذه الرحلة بنجاح وأصبح التقييم الموثّق متاحاً للمسافر.'
          : 'This trip has been completed and verified review privileges are active.',
        icon: FiAward,
        cls: 'bg-secondary-soft border-secondary/35 text-secondary',
      };
    }

    if (matchedBooking.status === 'no_show') {
      return {
        code: 'NO SHOW',
        title: isAr ? 'عدم حضور (No-Show)' : 'MARKED NO-SHOW',
        subtitle: isAr
          ? 'تم تسجيل عدم حضور المسافرين في موعد المغادرة.'
          : 'This booking was recorded as a no-show at boarding.',
        icon: FiUserX,
        cls: 'bg-surface-subtle border-line-strong text-ink-secondary',
      };
    }

    return {
      code: 'VALID TICKET',
      title: isAr ? 'تذكرة صالحة ومؤكدة' : 'VALID TICKET',
      subtitle: isAr
        ? 'تم التحقق من التذكرة والدفع بنجاح — جاهزة لتسجيل الوصول.'
        : 'Reservation and payment verified live — ready for immediate check-in.',
      icon: FiCheckCircle,
      cls: 'bg-secondary-soft border-secondary/40 text-secondary',
    };
  }, [submittedQuery, selectedBookingId, matchedBooking, isAr]);

  const matchedDeparture = matchedBooking?.departureId
    ? departureMap.get(matchedBooking.departureId)
    : null;

  const passengerRows = useMemo(() => {
    if (!matchedBooking) return [];
    if (Array.isArray(matchedBooking.passengers) && matchedBooking.passengers.length > 0) {
      return matchedBooking.passengers;
    }
    const lead =
      matchedBooking.cardholderName ||
      matchedBooking.payment?.cardholderName ||
      `Lead Guest (${String(matchedBooking.userId || '').slice(0, 6)})`;
    return [
      {
        fullName: lead,
        type: 'adult',
        passportOrId: '—',
        dietary: '',
        pickupHotel: matchedBooking.pickupLocation || '',
      },
    ];
  }, [matchedBooking]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Scanner Input + Live Verification Console */}
      <div className="lg:col-span-7 space-y-5">
        <div className="editorial-card rounded-2xl p-5 md:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2">
                <FiShield className="text-brand" />
                {isAr
                  ? 'وحدة التحقق وتسجيل الوصول (QR)'
                  : 'Live QR Ticket Verification & Check-In'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {isAr
                  ? 'امسح أو الصق بيانات JSON لرمز QR، أو رمز CHK-...، أو مرجع الحجز ST-...'
                  : 'Scan or paste a QR JSON payload, CHK-... token, or ST-... booking reference.'}
              </p>
            </div>
            {(scanInput || submittedQuery || selectedBookingId) && (
              <button
                type="button"
                onClick={handleClear}
                className="editorial-pill px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <FiX className="w-3.5 h-3.5" />
                {isAr ? 'مسح' : 'Clear'}
              </button>
            )}
          </div>

          <form onSubmit={handleVerifySubmit} className="space-y-3">
            <textarea
              rows={3}
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: {"v":1,"ref":"ST-ABC123","token":"CHK-..."} أو ST-ABC123 أو CHK-...'
                  : 'e.g. {"v":1,"ref":"ST-ABC123","token":"CHK-..."} or ST-ABC123 or CHK-...'
              }
              className="w-full editorial-input rounded-xl px-4 py-3 text-xs font-mono resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-ink-muted">
                {isAr
                  ? 'يدعم أجهزة مسح الباركود USB واللصق الفوري.'
                  : 'Supports USB barcode scanners & instant clipboard paste.'}
              </span>
              <button
                type="submit"
                className="btn-premium px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <FiSearch className="w-4 h-4" />
                {isAr ? 'تحقق من التذكرة' : 'Verify Ticket'}
              </button>
            </div>
          </form>
        </div>

        {/* Verification Result Banner + Details */}
        {verificationBanner && (
          <div className="space-y-4">
            <div
              className={`rounded-2xl p-5 border-2 flex items-start gap-3.5 ${verificationBanner.cls}`}
            >
              <verificationBanner.icon className="w-6 h-6 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-extrabold tracking-wide uppercase">
                  {verificationBanner.title}
                </div>
                <p className="text-xs opacity-90 mt-0.5">
                  {verificationBanner.subtitle}
                </p>
              </div>
            </div>

            {matchedBooking && (
              <div className="editorial-card rounded-2xl p-5 md:p-6 space-y-5">
                {/* Booking Identity */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-brand font-bold">
                      {matchedBooking.bookingRef || matchedBooking.id}
                    </span>
                    <h3 className="text-lg font-display font-bold text-ink mt-0.5">
                      {matchedBooking.tourTitle}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted mt-1.5">
                      <span className="inline-flex items-center gap-1">
                        <FiCalendar className="text-brand" />
                        {formatShortDate(
                          matchedDeparture?.startDate || matchedBooking.checkIn,
                          lang
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FiUsers className="text-secondary" />
                        {matchedBooking.totalTravelers || matchedBooking.guests}{' '}
                        {isAr ? 'مسافرين' : 'travelers'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-semibold capitalize">
                        {matchedBooking.packageTier || 'standard'}
                      </span>
                    </div>
                  </div>

                  <Link
                    to={`/bookings/${matchedBooking.id}`}
                    className="editorial-pill px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FiExternalLink className="w-3.5 h-3.5" />
                    {isAr ? 'التذكرة الكاملة' : 'Full Ticket'}
                  </Link>
                </div>

                {/* Payment Proof & Pickup */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-surface-subtle border border-line rounded-xl p-3.5">
                    <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider flex items-center gap-1.5 mb-1">
                      <FiCreditCard className="text-secondary" />
                      {isAr ? 'إثبات الدفع' : 'Payment Proof'}
                    </div>
                    <div className="font-semibold text-ink">
                      {formatPaymentProof(matchedBooking, formatPrice, isAr)}
                    </div>
                  </div>
                  <div className="bg-surface-subtle border border-line rounded-xl p-3.5">
                    <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider flex items-center gap-1.5 mb-1">
                      <FiMapPin className="text-brand" />
                      {isAr ? 'موقع الاستلام / التجمع' : 'Pickup / Meeting Point'}
                    </div>
                    <div className="font-semibold text-ink truncate">
                      {matchedBooking.pickupLocation ||
                        matchedDeparture?.meetingPoint ||
                        (isAr ? 'نقطة التجمع الرئيسية' : 'Main Concierge Lounge')}
                    </div>
                  </div>
                </div>

                {/* Passenger Manifest Preview */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2.5">
                    {isAr ? 'قائمة المسافرين' : 'Passenger Manifest'} (
                    {passengerRows.length})
                  </h4>
                  <div className="space-y-2">
                    {passengerRows.map((pax, idx) => (
                      <div
                        key={`${matchedBooking.id}-pax-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 bg-surface-subtle border border-line rounded-xl px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-bold text-ink">
                            {pax.fullName}
                          </span>
                          <span className="ms-2 px-2 py-0.5 rounded-full bg-surface text-ink-secondary border border-line text-[10px] uppercase font-semibold">
                            {pax.type || 'adult'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-ink-muted">
                          {pax.passportOrId && pax.passportOrId !== '—' && (
                            <span className="font-mono">
                              ID: {pax.passportOrId}
                            </span>
                          )}
                          {pax.dietary && (
                            <span className="text-brand font-medium">
                              {pax.dietary}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Atomic Operational Actions */}
                {matchedBooking.status !== 'cancelled' && (
                  <div className="pt-4 border-t border-line flex flex-wrap gap-3">
                    {matchedBooking.status === 'confirmed' && (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(updatingStatus)}
                          onClick={() => handleTransition('checked_in')}
                          className="flex-1 min-w-[180px] btn-premium py-3 px-5 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <FiCheckCircle className="w-4 h-4" />
                          {updatingStatus === 'checked_in'
                            ? isAr
                              ? 'جاري التسجيل...'
                              : 'Checking In...'
                            : isAr
                            ? 'تأكيد تسجيل الوصول'
                            : 'Confirm Check-In'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(updatingStatus)}
                          onClick={() => handleTransition('no_show')}
                          className="editorial-pill py-3 px-5 rounded-full text-xs font-semibold text-red-600 dark:text-red-400 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <FiUserX className="w-4 h-4" />
                          {updatingStatus === 'no_show'
                            ? isAr
                              ? 'جاري الحفظ...'
                              : 'Updating...'
                            : isAr
                            ? 'تسجيل عدم حضور'
                            : 'Mark No-Show'}
                        </button>
                      </>
                    )}

                    {matchedBooking.status === 'checked_in' && (
                      <button
                        type="button"
                        disabled={Boolean(updatingStatus)}
                        onClick={() => handleTransition('completed')}
                        className="flex-1 btn-premium py-3 px-5 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <FiAward className="w-4 h-4" />
                        {updatingStatus === 'completed'
                          ? isAr
                            ? 'جاري الإتمام...'
                            : 'Completing...'
                          : isAr
                          ? 'إتمام الرحلة (يفتح التقييم الموثّق)'
                          : 'Mark Tour Completed (Unlocks Verified Review)'}
                      </button>
                    )}

                    {matchedBooking.status === 'no_show' && (
                      <button
                        type="button"
                        disabled={Boolean(updatingStatus)}
                        onClick={() => handleTransition('checked_in')}
                        className="flex-1 editorial-pill py-3 px-5 rounded-full text-xs font-semibold text-secondary flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <FiCheckCircle className="w-4 h-4" />
                        {isAr ? 'تصحيح وتسجيل الوصول' : 'Late Arrival — Check In'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Quick-Select Queue */}
      <div className="lg:col-span-5">
        <div className="editorial-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-display font-bold text-ink">
                {isAr
                  ? 'قائمة الوصول السريعة (اليوم والقادمة)'
                  : "Today's & Upcoming Dispatch Queue"}
              </h3>
              <p className="text-[11px] text-ink-muted">
                {isAr
                  ? 'انقر على أي حجز للتحقق الفوري وتسجيل الوصول.'
                  : 'Click any reservation to inspect & check in.'}
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-xs font-bold">
              {quickSelectBookings.length}
            </span>
          </div>

          {quickSelectBookings.length === 0 ? (
            <div className="py-10 text-center text-xs text-ink-muted">
              {isAr
                ? 'لا توجد حجوزات مؤكدة بانتظار تسجيل الوصول.'
                : 'No confirmed or checked-in reservations in queue.'}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pe-1">
              {quickSelectBookings.map((b) => {
                const isSelected = matchedBooking?.id === b.id;
                const isCheckedIn = b.status === 'checked_in';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleQuickSelect(b)}
                    className={`w-full text-start p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-brand-soft border-brand'
                        : 'bg-surface-subtle/60 border-line hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-ink">
                        {b.bookingRef || b.id.slice(0, 10)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isCheckedIn
                            ? 'bg-secondary-soft text-secondary'
                            : 'bg-brand-soft text-brand'
                        }`}
                      >
                        {isCheckedIn
                          ? isAr
                            ? 'تم التسجيل'
                            : 'Checked In'
                          : isAr
                          ? 'مؤكد'
                          : 'Confirmed'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-ink mt-1 truncate">
                      {b.tourTitle}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted mt-1">
                      <span>{formatShortDate(b.checkIn, lang)}</span>
                      <span>
                        {b.totalTravelers || b.guests}{' '}
                        {isAr ? 'مسافر' : 'guests'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
