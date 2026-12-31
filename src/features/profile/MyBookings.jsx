import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiCalendar,
  FiMapPin,
  FiUsers,
  FiDownload,
  FiClock,
  FiXCircle,
  FiLock,
  FiCheckCircle,
  FiArrowRight,
  FiAward,
  FiStar,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { useAuthStore } from '@core/stores/authStore';
import { useBookingStore } from '@core/stores/bookingStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { PACKAGE_TIERS } from '@core/utils/pricing';
import { downloadBookingIcs } from '@core/utils/calendarExport';
import {
  canDownloadBookingPdf,
  getPdfGatingReason,
  generateBookingPdf,
} from '@core/utils/pdfTicket';
import CancelPolicyModal from '@features/bookings/components/CancelPolicyModal';

const UPCOMING_STATUSES = new Set(['confirmed', 'checked_in']);
const CANCELLED_STATUSES = new Set(['cancelled', 'no_show']);

function parseDateSafe(input) {
  if (!input) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'object' && typeof input.seconds === 'number') {
    return new Date(input.seconds * 1000);
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateLabel(input, lang) {
  const d = parseDateSafe(input);
  if (!d) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getCountdownBadge(checkIn, nowMs, isAr) {
  const d = parseDateSafe(checkIn);
  if (!d) return null;
  const days = Math.ceil((d.getTime() - nowMs) / (1000 * 60 * 60 * 24));
  if (days < 0) return null;
  if (days === 0) return { text: isAr ? 'اليوم' : 'Today', urgent: true };
  if (days === 1) return { text: isAr ? 'غداً' : 'Tomorrow', urgent: true };
  return {
    text: isAr ? `بعد ${days} يوم` : `In ${days} days`,
    urgent: days <= 5,
  };
}

function getStatusBadge(status, isAr) {
  switch (status) {
    case 'confirmed':
      return {
        label: isAr ? 'مؤكد' : 'Confirmed',
        className: 'bg-secondary-soft text-secondary border border-secondary/20',
      };
    case 'checked_in':
      return {
        label: isAr ? 'تم تسجيل الوصول' : 'Checked-In',
        className: 'bg-brand-soft text-brand border border-brand/25',
      };
    case 'completed':
      return {
        label: isAr ? 'مكتمل' : 'Completed',
        className: 'bg-surface-subtle text-ink border border-line-strong',
      };
    case 'no_show':
      return {
        label: isAr ? 'لم يحضر' : 'No-Show',
        className: 'bg-red-500/12 text-red-700 dark:text-red-400 border border-red-500/20',
      };
    case 'cancelled':
      return {
        label: isAr ? 'ملغى' : 'Cancelled',
        className: 'bg-red-500/12 text-red-700 dark:text-red-400 border border-red-500/20',
      };
    default:
      return {
        label: status || (isAr ? 'مؤكد' : 'Confirmed'),
        className: 'bg-surface-subtle text-ink-secondary border border-line',
      };
  }
}

function getRefundBadge(refundStatus, isAr) {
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

function getTierBadgeLabel(booking, isAr) {
  const key = booking?.packageTier || booking?.pricing?.packageTier || 'standard';
  const tier = PACKAGE_TIERS[key] || PACKAGE_TIERS.standard;
  if (!isAr) return tier.shortLabel;
  if (tier.id === 'deluxe') return 'ديلوكس';
  if (tier.id === 'private') return 'خاصة';
  return 'قياسية';
}

function formatPassengerSummary(booking, isAr) {
  const gb = booking?.guestBreakdown || booking?.pricing?.guestBreakdown;
  if (gb && typeof gb === 'object') {
    const parts = [];
    if (gb.adults > 0) {
      parts.push(
        isAr
          ? `${gb.adults} بالغ`
          : `${gb.adults} ${gb.adults === 1 ? 'Adult' : 'Adults'}`
      );
    }
    if (gb.children > 0) {
      parts.push(
        isAr
          ? `${gb.children} طفل`
          : `${gb.children} ${gb.children === 1 ? 'Child' : 'Children'}`
      );
    }
    if (gb.infants > 0) {
      parts.push(
        isAr
          ? `${gb.infants} رضيع`
          : `${gb.infants} ${gb.infants === 1 ? 'Infant' : 'Infants'}`
      );
    }
    if (parts.length > 0) return parts.join(' • ');
  }
  const guests = Math.max(1, Number(booking?.guests) || 1);
  return isAr
    ? `${guests} ${guests === 1 ? 'مسافر' : 'مسافرين'}`
    : `${guests} ${guests === 1 ? 'Guest' : 'Guests'}`;
}

export default function MyBookings() {
  const { user } = useAuthStore();
  const { bookings, fetchUserBookings, loading } = useBookingStore();
  const reviews = useDestinationStore((s) => s.reviews);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const t = useI18nStore((s) => s.t);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [nowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState('all');
  const [downloadingId, setDownloadingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  useEffect(() => {
    if (user?.uid) fetchUserBookings(user.uid);
  }, [user?.uid, fetchUserBookings]);

  const counts = useMemo(() => {
    let upcoming = 0;
    let completed = 0;
    let cancelled = 0;
    bookings.forEach((b) => {
      const st = b.status || 'confirmed';
      if (UPCOMING_STATUSES.has(st)) upcoming += 1;
      else if (st === 'completed') completed += 1;
      else if (CANCELLED_STATUSES.has(st)) cancelled += 1;
    });
    return {
      all: bookings.length,
      upcoming,
      completed,
      cancelled,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    if (activeTab === 'all') return bookings;
    return bookings.filter((b) => {
      const st = b.status || 'confirmed';
      if (activeTab === 'upcoming') return UPCOMING_STATUSES.has(st);
      if (activeTab === 'completed') return st === 'completed';
      if (activeTab === 'cancelled') return CANCELLED_STATUSES.has(st);
      return true;
    });
  }, [bookings, activeTab]);

  const tabs = [
    { id: 'all', label: isAr ? 'الكل' : 'All', count: counts.all },
    { id: 'upcoming', label: isAr ? 'القادمة' : 'Upcoming', count: counts.upcoming },
    { id: 'completed', label: isAr ? 'المكتملة' : 'Completed', count: counts.completed },
    { id: 'cancelled', label: isAr ? 'الملغاة' : 'Cancelled', count: counts.cancelled },
  ];

  const handleDownloadTicket = async (booking) => {
    if (!canDownloadBookingPdf(booking)) {
      toast.error(
        getPdfGatingReason(booking) ||
          (isAr
            ? 'يلزم التحقق من الدفع لتنزيل التذكرة.'
            : 'Payment verification required to download PDF.')
      );
      return;
    }

    setDownloadingId(booking.id);
    try {
      await generateBookingPdf(booking);
      toast.success(
        isAr ? 'تم تنزيل التذكرة الإلكترونية PDF!' : 'Luxury E-Ticket PDF downloaded!'
      );
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر إنشاء التذكرة الإلكترونية.' : 'Unable to generate PDF e-ticket.')
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleAddToCalendar = (booking) => {
    try {
      downloadBookingIcs(booking);
      toast.success(
        isAr ? 'تم تنزيل دعوة التقويم (.ics)' : 'Calendar invite (.ics) downloaded!'
      );
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر إنشاء ملف التقويم.' : 'Unable to export calendar invite.')
      );
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-16 px-4">
      <div className="max-w-5xl mx-auto">
        <AnimatedSection>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h1 className="text-3xl md:text-4xl font-display font-bold text-ink mb-2">
                {t('profile.myBookings')}
              </h1>
              <p className="text-ink-muted">{t('profile.bookingsSubtitle')}</p>
            </div>
            <Link
              to="/tours"
              className="btn-premium px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold self-start sm:self-auto"
            >
              {isAr ? 'استكشاف رحلات جديدة' : 'Explore New Journeys'}
            </Link>
          </div>
        </AnimatedSection>

        {/* Status Filter Tabs with Live Counts */}
        <AnimatedSection delay={0.05}>
          <div
            role="tablist"
            aria-label={isAr ? 'تصفية الحجوزات حسب الحالة' : 'Filter bookings by status'}
            className="flex flex-wrap items-center gap-2 mb-6"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer inline-flex items-center gap-2 ${
                    active
                      ? 'bg-brand text-brand-fg shadow-sm'
                      : 'editorial-pill'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      active
                        ? 'bg-brand-fg/15 text-brand-fg'
                        : 'bg-surface-card text-ink-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </AnimatedSection>

        {loading && bookings.length === 0 ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-40 rounded-2xl" />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="text-center py-20 editorial-card rounded-3xl px-6">
            <div className="text-6xl mb-4">✈️</div>
            <h3 className="text-2xl font-display font-bold text-ink mb-2">
              {t('profile.noBookings')}
            </h3>
            <p className="text-ink-muted mb-6">{t('profile.noBookingsSub')}</p>
            <Link to="/tours" className="btn-premium px-6 py-3 rounded-full font-semibold">
              {t('profile.browseTours')}
            </Link>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="text-center py-16 editorial-card rounded-3xl px-6 space-y-3">
            <h3 className="text-xl font-display font-bold text-ink">
              {isAr ? 'لا توجد حجوزات في هذا التصنيف' : 'No reservations in this view'}
            </h3>
            <p className="text-sm text-ink-muted">
              {isAr
                ? 'جرّب اختيار تبويب آخر لعرض جميع حجوزاتك.'
                : 'Switch filter tabs above to view your other trips.'}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className="editorial-pill px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'عرض جميع الحجوزات' : 'Show All Reservations'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.map((booking, i) => {
              const totalUsd = Number(booking.pricing?.total) || 0;
              const status = booking.status || 'confirmed';
              const pdfAllowed = canDownloadBookingPdf(booking);
              const pdfBlockReason = getPdfGatingReason(booking);
              const isPaid = booking.paymentStatus === 'paid';
              const isUpcoming = UPCOMING_STATUSES.has(status);
              const statusBadge = getStatusBadge(status, isAr);
              const refundBadge = getRefundBadge(booking.refundStatus, isAr);
              const tierLabel = getTierBadgeLabel(booking, isAr);
              const countdown = isUpcoming
                ? getCountdownBadge(booking.checkIn, nowMs, isAr)
                : null;
              const travelDate = formatDateLabel(booking.checkIn || booking.createdAt, lang);
              const hasReviewedTour = Boolean(
                status === 'completed' &&
                  user?.uid &&
                  reviews.some((r) => r.tourId === booking.tourId && r.userId === user.uid)
              );

              return (
                <AnimatedSection key={booking.id} delay={Math.min(i * 0.05, 0.25)}>
                  <motion.div
                    whileHover={{ y: -2 }}
                    className="editorial-card rounded-2xl p-5 flex flex-col md:flex-row gap-5"
                  >
                    <Link
                      to={`/bookings/${booking.id}`}
                      className="relative w-full md:w-48 h-36 md:h-auto rounded-xl overflow-hidden shrink-0 group block"
                    >
                      <SmartImage
                        src={booking.tourImage}
                        alt={booking.tourTitle}
                        fallbackQuery={booking.tourLocation || booking.tourTitle}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      {countdown && (
                        <span
                          className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${
                            countdown.urgent
                              ? 'bg-brand text-brand-fg'
                              : 'photo-glass'
                          }`}
                        >
                          {countdown.text}
                        </span>
                      )}
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="font-mono text-[11px] font-bold text-ink-muted bg-surface-subtle border border-line px-2 py-0.5 rounded-md">
                                {booking.bookingRef || booking.id}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-subtle text-ink border border-line">
                                <FiAward className="w-3 h-3 text-brand" />
                                {tierLabel}
                              </span>
                            </div>

                            <Link
                              to={`/bookings/${booking.id}`}
                              className="text-lg sm:text-xl font-display font-bold text-ink hover:text-brand transition-colors block truncate"
                            >
                              {booking.tourTitle}
                            </Link>
                            <p className="text-xs sm:text-sm text-ink-muted flex items-center gap-1 mt-0.5">
                              <FiMapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                              <span className="truncate">{booking.tourLocation}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold ${statusBadge.className}`}
                            >
                              {statusBadge.label}
                            </span>
                            {refundBadge && (
                              <span
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${refundBadge.className}`}
                              >
                                {refundBadge.label}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted mt-2">
                          <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                            <FiClock className="w-3.5 h-3.5 text-brand" />
                            {isAr ? 'المغادرة:' : 'Departure:'} {travelDate}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <FiUsers className="w-3.5 h-3.5 text-secondary" />
                            {formatPassengerSummary(booking, isAr)}
                          </span>
                          {isPaid && (
                            <span className="inline-flex items-center gap-1 text-secondary font-medium">
                              <FiCheckCircle className="w-3.5 h-3.5" />
                              {isAr ? 'مدفوع' : 'Paid'}
                              {booking.paymentLast4
                                ? ` • ${booking.paymentBrand || 'Card'} •••• ${booking.paymentLast4}`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Footer Price + Action Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-ink-muted block">
                            {isAr ? 'الإجمالي المدفوع' : 'Total Paid'}
                          </span>
                          <span className="text-brand font-display font-bold text-xl">
                            {formatPrice(totalUsd, { decimals: 2 })}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            to={`/bookings/${booking.id}`}
                            className="btn-premium px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                          >
                            <span>{isAr ? 'إدارة الحجز' : 'Manage Booking'}</span>
                            <FiArrowRight className="w-3.5 h-3.5" />
                          </Link>

                          {pdfAllowed ? (
                            <button
                              type="button"
                              disabled={downloadingId === booking.id}
                              onClick={() => handleDownloadTicket(booking)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full editorial-pill text-xs font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              <FiDownload className="w-3.5 h-3.5 text-brand" />
                              {downloadingId === booking.id
                                ? isAr
                                  ? 'جارٍ التحضير...'
                                  : 'Generating...'
                                : isAr
                                ? 'تذكرة PDF'
                                : 'E-Ticket PDF'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              title={pdfBlockReason || 'PDF download unavailable'}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-subtle border border-line text-ink-muted text-xs font-medium opacity-70 cursor-not-allowed"
                            >
                              <FiLock className="w-3.5 h-3.5" />
                              {status === 'cancelled'
                                ? isAr
                                  ? 'تذكرة ملغاة'
                                  : 'Ticket Void'
                                : isAr
                                ? 'يتطلب الدفع'
                                : 'Payment required'}
                            </button>
                          )}

                          {status === 'confirmed' && booking.checkIn && (
                            <button
                              type="button"
                              onClick={() => handleAddToCalendar(booking)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-line-strong text-ink hover:border-brand hover:text-brand transition-colors text-xs font-semibold cursor-pointer"
                              title={isAr ? 'إضافة إلى التقويم (.ics)' : 'Add to Calendar (.ics)'}
                            >
                              <FiCalendar className="w-3.5 h-3.5" />
                              <span>{isAr ? 'التقويم' : '.ics'}</span>
                            </button>
                          )}

                          {status === 'completed' && (
                            <Link
                              to={`/bookings/${booking.id}#review`}
                              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors ${
                                hasReviewedTour
                                  ? 'bg-secondary-soft text-secondary border border-secondary/20'
                                  : 'bg-brand-soft text-brand border border-brand/25 hover:bg-brand hover:text-brand-fg'
                              }`}
                            >
                              <FiStar className="w-3.5 h-3.5" />
                              <span>
                                {hasReviewedTour
                                  ? isAr
                                    ? 'تم التقييم ✓'
                                    : 'Reviewed ✓'
                                  : isAr
                                  ? 'قيّم الرحلة'
                                  : 'Rate & Review'}
                              </span>
                            </Link>
                          )}

                          {status === 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(booking)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 transition-colors cursor-pointer"
                            >
                              <FiXCircle className="w-3.5 h-3.5" />
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatedSection>
              );
            })}
          </div>
        )}
      </div>

      {/* Policy-Aware Cancellation Modal (zero window.confirm) */}
      <CancelPolicyModal
        isOpen={Boolean(cancelTarget)}
        booking={cancelTarget}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
