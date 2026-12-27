import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiX,
  FiAlertTriangle,
  FiShield,
  FiClock,
  FiCheckCircle,
  FiCalendar,
  FiInfo,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useBookingStore } from '@core/stores/bookingStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  CANCELLATION_POLICIES,
  calculateCancellationRefund,
} from '@core/utils/cancellationPolicy';

function formatDateTime(isoString, lang) {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeRemaining(hours, lang) {
  if (!Number.isFinite(hours) || hours <= 0) {
    return lang === 'ar' ? 'انقضى موعد المغادرة' : 'Departure passed';
  }
  if (hours < 24) {
    const h = Math.max(1, Math.round(hours));
    return lang === 'ar' ? `${h} ساعة متبقية` : `${h} hour${h === 1 ? '' : 's'} remaining`;
  }
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  if (lang === 'ar') {
    return remHours > 0 ? `${days} يوم و ${remHours} ساعة` : `${days} يوم متبقي`;
  }
  return remHours > 0
    ? `${days}d ${remHours}h before departure`
    : `${days} day${days === 1 ? '' : 's'} before departure`;
}

function getPolicyBadgeLabel(policyType, lang) {
  if (policyType === 'flexible') return lang === 'ar' ? 'سياسة مرنة' : 'Flexible Policy';
  if (policyType === 'strict') return lang === 'ar' ? 'سياسة صارمة' : 'Strict Policy';
  return lang === 'ar' ? 'سياسة متوسطة' : 'Moderate Policy';
}

export default function CancelPolicyModal({ isOpen, booking, onClose, onCancelled }) {
  const user = useAuthStore((s) => s.user);
  const cancelBooking = useBookingStore((s) => s.cancelBooking);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [nowMs] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const totalPaid = Number(booking?.pricing?.total) || 0;
  const policyType = booking?.cancellationPolicySnapshot?.policyType || 'moderate';

  const policyRefund = useMemo(() => {
    if (!booking) return null;
    return calculateCancellationRefund({
      checkIn: booking.checkIn,
      totalPaid,
      policyType,
      now: new Date(nowMs),
    });
  }, [booking, totalPaid, policyType, nowMs]);

  const policySpec = CANCELLATION_POLICIES[policyRefund?.policyType || 'moderate'] || CANCELLATION_POLICIES.moderate;

  const handleConfirmCancel = async () => {
    if (!booking || !user?.uid || submitting) return;
    setSubmitting(true);
    try {
      const freshRefund = calculateCancellationRefund({
        checkIn: booking.checkIn,
        totalPaid,
        policyType,
        now: new Date(),
      });
      const result = await cancelBooking(booking.id, user.uid, {
        policyRefund: freshRefund,
      });

      if (result.refundStatus === 'refunded') {
        toast.success(
          isAr
            ? `تم إلغاء الحجز بنجاح واسترداد كامل المبلغ (${formatPrice(result.refund?.amount ?? freshRefund.refundAmount, { decimals: 2 })}).`
            : `Booking cancelled. Full refund of ${formatPrice(result.refund?.amount ?? freshRefund.refundAmount, { decimals: 2 })} initiated.`
        );
      } else if (result.refundStatus === 'partial_refund') {
        toast.success(
          isAr
            ? `تم إلغاء الحجز بنجاح واسترداد جزئي بقيمة ${formatPrice(result.refund?.amount ?? freshRefund.refundAmount, { decimals: 2 })}.`
            : `Booking cancelled. Partial refund of ${formatPrice(result.refund?.amount ?? freshRefund.refundAmount, { decimals: 2 })} initiated.`
        );
      } else {
        toast.success(
          isAr
            ? 'تم إلغاء الحجز. خارج فترة الاسترداد حسب السياسة.'
            : 'Booking cancelled. Past refund cutoff window per policy.'
        );
      }

      onCancelled?.(result);
      onClose?.();
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر إلغاء الحجز. يرجى المحاولة مرة أخرى.' : 'Unable to cancel booking. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !booking || !policyRefund) return null;

  const freeDeadlineFormatted = formatDateTime(policyRefund.freeCancelDeadlineIso, lang);
  const departureFormatted = formatDateTime(booking.checkIn, lang);

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-policy-modal-title"
        onClick={() => {
          if (!submitting) onClose?.();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-3xl bg-surface-card border border-line-strong shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-line flex items-start justify-between gap-4 bg-surface-alt">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-500/12 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <FiAlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="cancel-policy-modal-title"
                  className="text-xl font-display font-bold text-ink"
                >
                  {isAr ? 'تأكيد إلغاء الحجز' : 'Review Cancellation & Refund'}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {booking.tourTitle} • {booking.bookingRef || booking.id}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5 overflow-y-auto">
            {/* Policy Tier & Timing Banner */}
            <div className="rounded-2xl bg-surface-subtle border border-line p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-soft text-brand">
                  <FiShield className="w-3.5 h-3.5" />
                  {getPolicyBadgeLabel(policyRefund.policyType, lang)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <FiClock className="w-3.5 h-3.5 text-brand" />
                  {formatTimeRemaining(policyRefund.hoursUntilDeparture, lang)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="rounded-xl bg-surface-card border border-line p-2.5">
                  <p className="text-ink-muted uppercase tracking-wider text-[10px] font-semibold">
                    {isAr ? 'موعد المغادرة' : 'Departure Date'}
                  </p>
                  <p className="text-ink font-semibold mt-0.5 flex items-center gap-1.5">
                    <FiCalendar className="w-3.5 h-3.5 text-brand shrink-0" />
                    <span>{departureFormatted || '—'}</span>
                  </p>
                </div>
                <div className="rounded-xl bg-surface-card border border-line p-2.5">
                  <p className="text-ink-muted uppercase tracking-wider text-[10px] font-semibold">
                    {isAr ? 'آخر موعد للإلغاء المجاني' : 'Free Cancellation Deadline'}
                  </p>
                  <p className="text-ink font-semibold mt-0.5">
                    {freeDeadlineFormatted ||
                      (isAr ? 'غير متاح (سياسة صارمة)' : 'Not applicable (Strict tier)')}
                  </p>
                </div>
              </div>

              <p className="text-xs text-ink-secondary pt-1 leading-relaxed">
                <span className="font-semibold text-ink">
                  {isAr ? 'الشريحة المطبقة:' : 'Applied Window:'}{' '}
                </span>
                {policyRefund.tierLabel}
              </p>
            </div>

            {/* Refund Breakdown Ledger */}
            <div className="rounded-2xl bg-surface border border-line-strong p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {isAr ? 'تفاصيل الاسترداد المالي' : 'Financial Refund Breakdown'}
              </h3>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between text-ink-secondary">
                  <span>{isAr ? 'إجمالي المبلغ المدفوع' : 'Total Paid'}</span>
                  <span className="font-semibold text-ink">
                    {formatPrice(totalPaid, { decimals: 2 })}
                  </span>
                </div>

                <div className="flex items-center justify-between text-ink-secondary">
                  <span>{isAr ? 'رسوم / غرامة الإلغاء' : 'Cancellation Fee / Penalty'}</span>
                  <span
                    className={`font-semibold ${
                      policyRefund.penaltyAmount > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-secondary'
                    }`}
                  >
                    {policyRefund.penaltyAmount > 0
                      ? `-${formatPrice(policyRefund.penaltyAmount, { decimals: 2 })}`
                      : formatPrice(0, { decimals: 2 })}
                  </span>
                </div>

                <div className="pt-2.5 border-t border-line flex items-center justify-between">
                  <div>
                    <p className="font-bold text-ink">
                      {isAr ? 'المبلغ المسترد' : 'Refund Amount'}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {isAr
                        ? `نسبة الاسترداد: ${policyRefund.refundPercent}%`
                        : `${policyRefund.refundPercent}% refund to original payment method`}
                    </p>
                  </div>
                  <span
                    className={`text-xl font-display font-bold ${
                      policyRefund.refundAmount > 0 ? 'text-secondary' : 'text-ink-muted'
                    }`}
                  >
                    {formatPrice(policyRefund.refundAmount, { decimals: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Policy Rules Overview */}
            <div className="rounded-2xl bg-surface-subtle/60 border border-line p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                <FiInfo className="w-3.5 h-3.5 text-brand" />
                {isAr ? 'شروط سياسة الإلغاء' : `${policySpec.label} Schedule`}
              </p>
              <ul className="space-y-1 text-xs text-ink-secondary">
                {policySpec.tiers.map((tier) => (
                  <li key={tier.label} className="flex items-center justify-between gap-2">
                    <span>{tier.label}</span>
                    <span className="font-semibold text-ink">{tier.refundPercent}%</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Irreversible Notice */}
            <div className="flex items-start gap-2.5 text-xs text-ink-muted bg-brand-soft/60 border border-line rounded-xl p-3">
              <FiCheckCircle className="w-4 h-4 text-brand shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {isAr
                  ? 'سيتم إلغاء التذكرة الإلكترونية فوراً وإعادة المقاعد إلى المخزون المتاح. لا يمكن التراجع عن هذا الإجراء.'
                  : 'Your digital e-ticket and check-in QR code will be voided immediately, and your reserved seats will be released back to live inventory.'}
              </p>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-line bg-surface-alt flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 rounded-full editorial-pill text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {isAr ? 'الاحتفاظ بالحجز' : 'Keep Reservation'}
            </button>
            <button
              type="button"
              onClick={handleConfirmCancel}
              disabled={submitting}
              className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  {isAr ? 'جارٍ الإلغاء...' : 'Cancelling...'}
                </>
              ) : isAr ? (
                'تأكيد الإلغاء الآن'
              ) : (
                'Confirm Cancellation'
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
