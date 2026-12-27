import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiX,
  FiCalendar,
  FiUsers,
  FiUserCheck,
  FiMapPin,
  FiCheck,
  FiArrowRight,
  FiRefreshCw,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useBookingStore } from '@core/stores/bookingStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  departureService,
  getDepartureAvailableSeats,
} from '@core/services/departureService';

function formatShortDate(iso, lang) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getSeasonalBadge(multiplier, isAr) {
  const m = Number(multiplier) || 1;
  if (m > 1.001) {
    const pct = Math.round((m - 1) * 100);
    return {
      label: isAr ? `موسم ذروة (+${pct}%)` : `Peak Season (+${pct}%)`,
      className: 'bg-brand-soft text-brand border border-brand/20',
    };
  }
  if (m < 0.999) {
    const pct = Math.round((1 - m) * 100);
    return {
      label: isAr ? `سعر مميز (-${pct}%)` : `Value Rate (-${pct}%)`,
      className: 'bg-secondary-soft text-secondary border border-secondary/20',
    };
  }
  return {
    label: isAr ? 'السعر القياسي' : 'Standard Rate',
    className: 'bg-surface-subtle text-ink-secondary border border-line',
  };
}

export default function RescheduleModal({ isOpen, booking, onClose, onRescheduled }) {
  const user = useAuthStore((s) => s.user);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [depState, setDepState] = useState({
    tourId: null,
    items: [],
    error: null,
    loaded: false,
  });
  const [selectedDepId, setSelectedDepId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const requiredSeats = Math.max(1, Number(booking?.guests) || 1);

  useEffect(() => {
    if (!isOpen || !booking?.tourId) return undefined;
    let cancelled = false;
    departureService
      .getDeparturesForTour(booking.tourId)
      .then((items) => {
        if (!cancelled) {
          setDepState({
            tourId: booking.tourId,
            items: Array.isArray(items) ? items : [],
            error: null,
            loaded: true,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDepState({
            tourId: booking.tourId,
            items: [],
            error: err?.message || 'Unable to load available departures.',
            loaded: true,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, booking?.tourId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        setSelectedDepId(null);
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const loadingDeps =
    isOpen &&
    Boolean(booking?.tourId) &&
    (!depState.loaded || depState.tourId !== booking.tourId);

  const eligibleDepartures = useMemo(() => {
    if (!booking || depState.tourId !== booking.tourId) return [];
    return depState.items.filter((dep) => {
      if (!dep || dep.id === booking.departureId) return false;
      if (dep.status === 'cancelled') return false;
      return getDepartureAvailableSeats(dep) >= requiredSeats;
    });
  }, [booking, depState.items, depState.tourId, requiredSeats]);

  const selectedDeparture = useMemo(
    () => eligibleDepartures.find((d) => d.id === selectedDepId) || null,
    [eligibleDepartures, selectedDepId]
  );

  const handleClose = () => {
    if (submitting) return;
    setSelectedDepId(null);
    onClose?.();
  };

  const handleConfirmReschedule = async () => {
    if (!booking || !user?.uid || !selectedDeparture || submitting) return;
    setSubmitting(true);
    try {
      const result = await useBookingStore.getState().rescheduleBooking({
        bookingId: booking.id,
        userId: user.uid,
        newDepartureId: selectedDeparture.id,
        newCheckIn: selectedDeparture.startDate,
      });

      toast.success(
        isAr
          ? `تم تغيير موعد الرحلة بنجاح إلى ${formatShortDate(result.checkIn, lang)}.`
          : `Departure rescheduled to ${formatShortDate(result.checkIn, lang)}!`
      );

      onRescheduled?.(result);
      setSelectedDepId(null);
      onClose?.();
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr
            ? 'تعذر إعادة جدولة الحجز. يرجى المحاولة مرة أخرى.'
            : 'Unable to reschedule booking. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !booking) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-modal-title"
        onClick={handleClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl rounded-3xl bg-surface-card border border-line-strong shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-line bg-surface-alt flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                <FiRefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="reschedule-modal-title"
                  className="text-xl font-display font-bold text-ink"
                >
                  {isAr ? 'إعادة جدولة موعد المغادرة' : 'Reschedule Departure'}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {booking.tourTitle} • {requiredSeats}{' '}
                  {isAr
                    ? requiredSeats === 1
                      ? 'مقعد'
                      : 'مقاعد'
                    : requiredSeats === 1
                    ? 'seat needed'
                    : 'seats needed'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Current vs Selected Banner */}
          <div className="px-6 py-3.5 bg-surface-subtle border-b border-line flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-ink-muted uppercase tracking-wider font-semibold block text-[10px]">
                {isAr ? 'الموعد الحالي' : 'Current Departure'}
              </span>
              <span className="font-bold text-ink">
                {formatShortDate(booking.checkIn, lang)}
              </span>
            </div>
            <FiArrowRight className="w-4 h-4 text-brand hidden sm:block" />
            <div className="sm:text-right">
              <span className="text-ink-muted uppercase tracking-wider font-semibold block text-[10px]">
                {isAr ? 'الموعد الجديد المختار' : 'New Selected Departure'}
              </span>
              <span className="font-bold text-brand">
                {selectedDeparture
                  ? formatShortDate(selectedDeparture.startDate, lang)
                  : isAr
                  ? 'اختر موعداً أدناه'
                  : 'Choose a date below'}
              </span>
            </div>
          </div>

          {/* Departures List */}
          <div className="p-6 overflow-y-auto space-y-3 flex-1">
            {loadingDeps ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-24 rounded-2xl" />
                ))}
              </div>
            ) : depState.error ? (
              <div className="rounded-2xl bg-red-500/10 border border-red-500/20 p-5 text-center text-sm text-red-600 dark:text-red-400">
                {depState.error}
              </div>
            ) : eligibleDepartures.length === 0 ? (
              <div className="rounded-2xl bg-surface-subtle border border-line p-8 text-center space-y-2">
                <FiCalendar className="w-8 h-8 text-ink-muted mx-auto" />
                <h3 className="font-display font-bold text-ink text-lg">
                  {isAr ? 'لا توجد مواعيد بديلة متاحة حالياً' : 'No Alternative Departures Open'}
                </h3>
                <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
                  {isAr
                    ? `لا توجد رحلات أخرى متاحة حالياً تتسع لـ ${requiredSeats} مقاعد لهذه الجولة. يرجى التواصل مع خدمة الكونسيرج لترتيب موعد خاص.`
                    : `There are currently no other scheduled departures with at least ${requiredSeats} available seat${requiredSeats === 1 ? '' : 's'} for this tour. Please contact our concierge desk for bespoke arrangements.`}
                </p>
              </div>
            ) : (
              eligibleDepartures.map((dep) => {
                const seatsLeft = getDepartureAvailableSeats(dep);
                const isSelected = selectedDepId === dep.id;
                const seasonal = getSeasonalBadge(dep.priceMultiplier, isAr);

                return (
                  <button
                    key={dep.id}
                    type="button"
                    onClick={() => setSelectedDepId(dep.id)}
                    className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-brand-soft/60 border-brand ring-2 ring-brand/25'
                        : 'bg-surface border-line hover:border-line-strong hover:bg-surface-subtle/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-base text-ink flex items-center gap-1.5">
                            <FiCalendar className="w-4 h-4 text-brand shrink-0" />
                            {formatShortDate(dep.startDate, lang)}
                          </span>
                          {dep.endDate && (
                            <span className="text-xs text-ink-muted">
                              → {formatShortDate(dep.endDate, lang)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                          <span className="inline-flex items-center gap-1">
                            <FiUserCheck className="w-3.5 h-3.5 text-secondary" />
                            {isAr ? 'المرشد:' : 'Guide:'} {dep.guideName || 'Sonny Concierge'}
                          </span>
                          {dep.meetingPoint && (
                            <span className="inline-flex items-center gap-1 truncate max-w-xs">
                              <FiMapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                              <span className="truncate">{dep.meetingPoint}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${seasonal.className}`}
                        >
                          {seasonal.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            dep.status === 'limited' ? 'text-brand' : 'text-secondary'
                          }`}
                        >
                          <FiUsers className="w-3.5 h-3.5" />
                          {seatsLeft}{' '}
                          {isAr
                            ? seatsLeft === 1
                              ? 'مقعد متبقٍ'
                              : 'مقاعد متبقية'
                            : seatsLeft === 1
                            ? 'seat left'
                            : 'seats left'}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="mt-3 pt-2.5 border-t border-brand/20 flex items-center justify-between text-xs font-semibold text-brand">
                        <span className="inline-flex items-center gap-1.5">
                          <FiCheck className="w-4 h-4" />
                          {isAr
                            ? 'تم تحديد هذا الموعد للنقل الفوري لمقاعدك'
                            : 'Selected — your seats will transfer atomically to this slot'}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-line bg-surface-alt flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">
              {isAr
                ? 'سيتم نقل مقاعدك تلقائياً دون رسوم تعديل إضافية.'
                : 'Your seat allocation & QR voucher update automatically upon confirmation.'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-5 py-2.5 rounded-full editorial-pill text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmReschedule}
                disabled={!selectedDeparture || submitting}
                className="btn-premium px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-brand-fg/40 border-t-brand-fg rounded-full animate-spin" />
                    {isAr ? 'جارٍ التحديث...' : 'Rescheduling...'}
                  </>
                ) : isAr ? (
                  'تأكيد الموعد الجديد'
                ) : (
                  'Confirm New Date'
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
