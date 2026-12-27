import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiCheckCircle,
  FiDownload,
  FiFileText,
  FiCalendar,
  FiCopy,
  FiCheck,
  FiMapPin,
  FiUsers,
  FiCreditCard,
  FiShield,
  FiArrowRight,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { buildQrPayload, generateQrDataUrl } from '@core/utils/qrCode';
import {
  canDownloadBookingPdf,
  generateBookingPdf,
  generateTaxInvoicePdf,
} from '@core/utils/pdfTicket';
import { downloadBookingIcs } from '@core/utils/calendarExport';
import { PACKAGE_TIERS } from '@core/utils/pricing';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function ConfirmationStep({ booking, tour, departure }) {
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [downloadingTicket, setDownloadingTicket] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const bookingRef = booking?.bookingRef || booking?.id || '';

  useEffect(() => {
    if (!booking) return undefined;
    let active = true;
    const renderQr = async () => {
      try {
        const payload = buildQrPayload(booking);
        const url = await generateQrDataUrl(payload, { width: 240, margin: 2 });
        if (active) setQrDataUrl(url);
      } catch {
        if (active) setQrDataUrl(null);
      }
    };
    renderQr();
    return () => {
      active = false;
    };
  }, [booking]);

  if (!booking) return null;

  const pdfEligible = canDownloadBookingPdf(booking);
  const tierConfig = PACKAGE_TIERS[booking.packageTier || 'standard'] || PACKAGE_TIERS.standard;
  const passengers = Array.isArray(booking.passengers) ? booking.passengers : [];

  const formattedDeparture = booking.checkIn
    ? new Date(booking.checkIn).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '—';

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(bookingRef);
      setCopiedRef(true);
      toast.success(isAr ? 'تم نسخ رقم الحجز' : 'Booking reference copied!');
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      toast.error(isAr ? 'تعذر النسخ' : 'Could not copy reference');
    }
  };

  const handleDownloadTicket = async () => {
    if (!pdfEligible || downloadingTicket) return;
    setDownloadingTicket(true);
    try {
      await generateBookingPdf(booking);
      toast.success(isAr ? 'تم تنزيل التذكرة الإلكترونية PDF!' : 'E-Ticket PDF downloaded!');
    } catch (err) {
      toast.error(err?.message || (isAr ? 'تعذر تنزيل التذكرة' : 'Failed to generate E-Ticket PDF'));
    } finally {
      setDownloadingTicket(false);
    }
  };

  const handleDownloadInvoice = async () => {
    if (!pdfEligible || downloadingInvoice) return;
    setDownloadingInvoice(true);
    try {
      await generateTaxInvoicePdf(booking);
      toast.success(isAr ? 'تم تنزيل الفاتورة الضريبية PDF!' : 'Tax Invoice PDF downloaded!');
    } catch (err) {
      toast.error(
        err?.message || (isAr ? 'تعذر تنزيل الفاتورة' : 'Failed to generate Tax Invoice PDF')
      );
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const handleAddToCalendar = () => {
    try {
      downloadBookingIcs(booking);
      toast.success(isAr ? 'تم تنزيل ملف التقويم (.ics)!' : 'Calendar invite (.ics) downloaded!');
    } catch (err) {
      toast.error(err?.message || (isAr ? 'تعذر إنشاء ملف التقويم' : 'Failed to export calendar invite'));
    }
  };

  const getTypeLabel = (type) => {
    if (type === 'child') return isAr ? 'طفل' : 'Child';
    if (type === 'infant') return isAr ? 'رضيع' : 'Infant';
    return isAr ? 'بالغ' : 'Adult';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Celebratory Editorial Header Card */}
      <div className="editorial-card rounded-3xl overflow-hidden">
        <div className="bg-secondary-soft/75 border-b border-secondary/20 px-6 sm:px-8 py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-secondary text-brand-fg flex items-center justify-center shrink-0 shadow-sm">
              <FiCheckCircle className="w-6 h-6" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-secondary">
                {isAr ? 'الخطوة 4 من 4 • تم التأكيد والدفع' : 'Step 4 of 4 • Confirmed & Paid'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-ink mt-0.5">
                {isAr ? 'رحلتك محجوزة ومؤكدة!' : 'Your Journey is Confirmed'}
              </h1>
              <p className="text-sm text-ink-secondary mt-1">
                {isAr
                  ? 'بطاقة الصعود بالرمز المربع والتذكرة الإلكترونية جاهزة للاستخدام الفوري.'
                  : 'Your QR boarding pass, e-ticket voucher, and tax invoice are ready immediately.'}
              </p>
            </div>
          </div>

          {/* Reference Pill */}
          <div className="flex items-center gap-2 bg-surface border border-line rounded-2xl px-4 py-2.5 self-start md:self-center">
            <div>
              <span className="block text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
                {isAr ? 'رقم الحجز' : 'Booking Reference'}
              </span>
              <span className="font-mono text-base font-bold text-ink">{bookingRef}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              aria-label={isAr ? 'نسخ رقم الحجز' : 'Copy booking reference'}
              className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
            >
              {copiedRef ? <FiCheck className="w-4 h-4 text-secondary" /> : <FiCopy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Boarding Pass + Details Body */}
        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Cols: Trip & Payment Summary */}
          <div className="lg:col-span-2 space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand flex items-center gap-1.5">
                <FiMapPin className="w-3.5 h-3.5" />
                {booking.tourLocation || tour?.location}
              </p>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-ink mt-1">
                {booking.tourTitle || tour?.title}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-2xl border border-line bg-surface-subtle/40 p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted block">
                  {isAr ? 'تاريخ الانطلاق' : 'Departure Date'}
                </span>
                <p className="text-sm font-bold text-ink mt-1 flex items-center gap-1.5">
                  <FiCalendar className="w-3.5 h-3.5 text-brand" />
                  {formattedDeparture}
                </p>
                {departure?.guideName && (
                  <p className="text-xs text-ink-muted mt-0.5">
                    {isAr ? 'المرشد:' : 'Lead Guide:'} {departure.guideName}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-line bg-surface-subtle/40 p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted block">
                  {isAr ? 'فئة الباقة والمجموعة' : 'Package Tier & Party'}
                </span>
                <p className="text-sm font-bold text-ink mt-1">{tierConfig.label}</p>
                <p className="text-xs text-ink-muted mt-0.5 flex items-center gap-1">
                  <FiUsers className="w-3 h-3 text-brand" />
                  {booking.totalTravelers || booking.guests}{' '}
                  {isAr ? 'مسافر' : (booking.totalTravelers || booking.guests) === 1 ? 'Traveler' : 'Travelers'}
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface-subtle/40 p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted block">
                  {isAr ? 'الدفع المؤكد' : 'Payment Authorized'}
                </span>
                <p className="text-sm font-bold text-ink mt-1 flex items-center gap-1.5">
                  <FiCreditCard className="w-3.5 h-3.5 text-secondary" />
                  {booking.paymentBrand || 'Card'} •••• {booking.paymentLast4 || '4242'}
                </p>
                <p className="text-[11px] font-mono text-ink-muted mt-0.5 truncate">
                  {booking.paymentIntentId}
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface-subtle/40 p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted block">
                  {isAr ? 'الإجمالي المدفوع' : 'Total Paid'}
                </span>
                <p className="text-xl font-display font-bold text-brand mt-0.5">
                  {formatPrice(booking.pricing?.total ?? 0, { decimals: 2 })}
                </p>
                <p className="text-[11px] text-ink-muted">
                  ${Number(booking.pricing?.total || 0).toFixed(2)} USD
                </p>
              </div>
            </div>

            {/* Pickup & Policy Snapshot */}
            {(booking.pickupLocation || booking.cancellationPolicySnapshot) && (
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-2 text-xs">
                {booking.pickupLocation && (
                  <p className="text-ink-secondary">
                    <span className="font-bold text-ink">
                      {isAr ? 'نقطة الاستقبال:' : 'Pickup / Meeting Point:'}{' '}
                    </span>
                    {booking.pickupLocation}
                  </p>
                )}
                {booking.specialRequests && (
                  <p className="text-ink-secondary">
                    <span className="font-bold text-ink">
                      {isAr ? 'طلبات خاصة:' : 'Special Requests:'}{' '}
                    </span>
                    {booking.specialRequests}
                  </p>
                )}
                {booking.cancellationPolicySnapshot && (
                  <p className="text-secondary flex items-start gap-1.5 pt-1">
                    <FiShield className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <b>{booking.cancellationPolicySnapshot.policyLabel}:</b>{' '}
                      {booking.cancellationPolicySnapshot.shortDescription}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Col: Live Scannable QR Boarding Pass */}
          <div className="rounded-3xl border-2 border-brand/30 bg-surface-subtle/50 p-5 flex flex-col items-center text-center space-y-3">
            <span className="px-3 py-1 rounded-full bg-brand-soft text-brand text-[10px] font-bold uppercase tracking-[0.16em]">
              {isAr ? 'بطاقة الصعود الرقمية QR' : 'QR Boarding Pass'}
            </span>

            <div className="p-3 rounded-2xl bg-[#FBF9F4] border border-line shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Check-In Pass for ${bookingRef}`}
                  className="w-44 h-44 object-contain"
                />
              ) : (
                <div className="w-44 h-44 rounded-xl skeleton" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold text-ink">
                {isAr ? 'اعرض الرمز عند تسجيل الوصول' : 'Present at Concierge Check-In'}
              </p>
              {booking.checkInToken && (
                <p className="text-[11px] font-mono text-ink-muted break-all">
                  {booking.checkInToken}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Passenger Manifest Summary */}
        {passengers.length > 0 && (
          <div className="px-6 sm:px-8 pb-6">
            <div className="rounded-2xl border border-line overflow-hidden">
              <div className="bg-surface-subtle/70 px-4 py-3 border-b border-line flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">
                  {isAr ? 'كشف المسافرين المؤكد' : 'Confirmed Passenger Manifest'}
                </h3>
                <span className="text-xs font-semibold text-ink-muted">
                  {passengers.length} {isAr ? 'مسافرين' : passengers.length === 1 ? 'Traveler' : 'Travelers'}
                </span>
              </div>
              <div className="divide-y divide-line bg-surface">
                {passengers.map((p, idx) => (
                  <div
                    key={`confirmed-p-${idx}`}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-brand-soft text-brand font-bold flex items-center justify-center text-[11px]">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-ink">{p.fullName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-subtle border border-line text-[10px] font-semibold text-ink-secondary">
                        {getTypeLabel(p.type)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-ink-muted">
                      {p.passportOrId && (
                        <span className="font-mono">ID: {p.passportOrId}</span>
                      )}
                      <span>{p.dietary || 'Standard'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons Bar */}
        <div className="px-6 sm:px-8 py-5 bg-surface-subtle/50 border-t border-line flex flex-wrap items-center gap-3">
          {pdfEligible && (
            <>
              <button
                type="button"
                disabled={downloadingTicket}
                onClick={handleDownloadTicket}
                className="btn-premium px-5 py-3 rounded-full font-bold text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <FiDownload className="w-4 h-4" />
                <span>
                  {downloadingTicket
                    ? isAr
                      ? 'جاري تجهيز التذكرة...'
                      : 'Preparing E-Ticket...'
                    : isAr
                    ? 'تحميل التذكرة الإلكترونية PDF'
                    : 'Download E-Ticket PDF'}
                </span>
              </button>

              <button
                type="button"
                disabled={downloadingInvoice}
                onClick={handleDownloadInvoice}
                className="px-5 py-3 rounded-full editorial-pill font-semibold text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <FiFileText className="w-4 h-4 text-brand" />
                <span>
                  {downloadingInvoice
                    ? isAr
                      ? 'جاري تجهيز الفاتورة...'
                      : 'Preparing Invoice...'
                    : isAr
                    ? 'تحميل الفاتورة الضريبية PDF'
                    : 'Download Tax Invoice PDF'}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleAddToCalendar}
            className="px-5 py-3 rounded-full editorial-pill font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <FiCalendar className="w-4 h-4 text-secondary" />
            <span>{isAr ? 'إضافة للتقويم (.ics)' : 'Add to Calendar (.ics)'}</span>
          </button>

          <Link
            to={`/bookings/${booking.id}`}
            className="ms-auto px-5 py-3 rounded-full border border-brand/40 text-brand hover:bg-brand-soft font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors"
          >
            <span>{isAr ? 'إدارة الحجز' : 'Manage Booking'}</span>
            <FiArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
