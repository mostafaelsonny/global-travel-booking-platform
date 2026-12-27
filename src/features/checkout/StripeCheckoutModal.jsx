import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  FiX,
  FiLock,
  FiCreditCard,
  FiShield,
  FiAlertCircle,
  FiCheckCircle,
  FiDownload,
  FiCalendar,
  FiUsers,
  FiMapPin,
  FiArrowRight,
  FiRefreshCw,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import SmartImage from '@shared/components/SmartImage';
import { useBookingStore } from '@core/stores/bookingStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import {
  STRIPE_TEST_CARDS,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  validateCardDetails,
} from '@core/services/paymentService';
import {
  canDownloadBookingPdf,
  generateBookingPdf,
} from '@core/utils/pdfTicket';

const BRAND_STYLES = {
  Visa: 'bg-brand-soft text-brand border border-brand/25',
  Mastercard: 'bg-secondary-soft text-secondary border border-secondary/25',
  Amex: 'bg-brand-soft text-brand border border-brand/25',
  Discover: 'bg-secondary-soft text-secondary border border-secondary/25',
  Card: 'bg-surface-subtle text-ink-muted border border-line',
};

export default function StripeCheckoutModal({
  onClose,
  tour,
  guests,
  travelDate,
  pricing,
  user,
  onViewBookings,
}) {
  const completeCheckoutBooking = useBookingStore((s) => s.completeCheckoutBooking);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const currency = useCurrencyStore((s) => s.currency);

  const [cardholderName, setCardholderName] = useState(user?.displayName || '');
  const [billingEmail, setBillingEmail] = useState(user?.email || '');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitErrorCode, setSubmitErrorCode] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(null);

  const detectedBrand = detectCardBrand(cardNumber);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const clearFieldError = (field) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitError) {
      setSubmitError(null);
      setSubmitErrorCode(null);
      idempotencyKeyRef.current = null;
    }
  };

  const applyTestCard = (preset) => {
    setCardNumber(preset.number);
    setExpiry(preset.expiry);
    setCvc(preset.cvc);
    if (!cardholderName.trim()) {
      setCardholderName(user?.displayName || 'Elena Papadopoulos');
    }
    if (!billingEmail.trim()) {
      setBillingEmail(user?.email || 'guest@sonnytravel.com');
    }
    setFieldErrors({});
    setSubmitError(null);
    setSubmitErrorCode(null);
    idempotencyKeyRef.current = null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || confirmedBooking) return;

    const validation = validateCardDetails({
      cardholderName,
      cardNumber,
      expiry,
      cvc,
      billingEmail,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setSubmitError('Please review the highlighted payment fields.');
      setSubmitErrorCode('validation_error');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFieldErrors({});
    setSubmitError(null);
    setSubmitErrorCode(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = `idem_${tour.id}_${user.uid}_${Date.now()}`;
    }

    try {
      const { booking } = await completeCheckoutBooking({
        tourId: tour.id,
        userId: user.uid,
        guests,
        checkIn: travelDate.toISOString(),
        cardDetails: {
          cardholderName: validation.sanitizedName,
          cardNumber,
          expiry,
          cvc,
          billingEmail: validation.sanitizedEmail,
        },
        idempotencyKey: idempotencyKeyRef.current,
      });

      setConfirmedBooking(booking);
      toast.success(`Booking ${booking.bookingRef} confirmed & paid!`);
    } catch (err) {
      setSubmitError(err?.message || 'Payment could not be processed. Please try again.');
      setSubmitErrorCode(err?.code || 'checkout_error');
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      // Allow a fresh retry attempt after failure
      idempotencyKeyRef.current = null;
      toast.error(err?.message || 'Payment failed');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDownloadTicket = async () => {
    if (!canDownloadBookingPdf(confirmedBooking) || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await generateBookingPdf(confirmedBooking);
      toast.success('E-Ticket PDF downloaded!');
    } catch (err) {
      toast.error(err?.message || 'Failed to generate PDF e-ticket.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formattedDate = travelDate
    ? travelDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'TBD';

  const canDownloadConfirmed = canDownloadBookingPdf(confirmedBooking);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stripe-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="editorial-card w-full max-w-xl rounded-3xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-line bg-surface-subtle/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0">
              {confirmedBooking ? <FiCheckCircle className="w-4.5 h-4.5" /> : <FiLock className="w-4.5 h-4.5" />}
            </span>
            <div className="min-w-0">
              <h2
                id="stripe-checkout-title"
                className="text-lg font-display font-bold text-ink truncate"
              >
                {confirmedBooking ? 'Reservation Confirmed' : 'Secure Stripe Checkout'}
              </h2>
              <p className="text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
                Stripe Sandbox Simulation • 256-bit Encrypted
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close checkout"
            disabled={submitting}
            onClick={onClose}
            className="w-9 h-9 rounded-full editorial-pill flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Tour & Pricing Order Summary */}
          <div className="rounded-2xl border border-line bg-surface-subtle/45 p-4 flex items-center gap-4">
            <SmartImage
              src={tour.image}
              alt={tour.title}
              fallbackQuery={tour.city || tour.country || tour.title}
              className="w-20 h-16 rounded-xl object-cover shrink-0 border border-line"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-brand font-semibold flex items-center gap-1 truncate">
                <FiMapPin className="w-3 h-3 shrink-0" />
                {tour.location || `${tour.city || ''}, ${tour.country || ''}`}
              </p>
              <h3 className="text-sm font-display font-bold text-ink truncate">{tour.title}</h3>
              <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted mt-1">
                <span className="flex items-center gap-1">
                  <FiCalendar className="w-3 h-3 text-brand" /> {formattedDate}
                </span>
                <span className="flex items-center gap-1">
                  <FiUsers className="w-3 h-3 text-brand" /> {guests}{' '}
                  {guests === 1 ? 'Guest' : 'Guests'}
                </span>
              </div>
            </div>
            <div className="text-end shrink-0">
              <div className="text-lg font-display font-bold text-brand">
                {formatPrice(pricing.total, { decimals: 2 })}
              </div>
              {currency !== 'USD' && (
                <div className="text-[11px] text-ink-muted">
                  ${pricing.total.toFixed(2)} USD
                </div>
              )}
            </div>
          </div>

          {confirmedBooking ? (
            /* Step 2: Paid Confirmation & Strictly-Gated Instant E-Ticket Download */
            <div className="space-y-5">
              <div className="rounded-2xl border border-secondary/30 bg-secondary-soft p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-secondary">
                    <FiCheckCircle className="w-4 h-4" /> Payment Authorized & Seats Reserved
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-surface text-ink text-xs font-mono font-bold border border-line">
                    {confirmedBooking.bookingRef}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-line">
                  <div>
                    <span className="text-ink-muted block uppercase tracking-wider text-[10px] font-semibold">
                      Payment Method
                    </span>
                    <span className="text-ink font-semibold">
                      {confirmedBooking.paymentBrand} •••• {confirmedBooking.paymentLast4}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block uppercase tracking-wider text-[10px] font-semibold">
                      Payment Intent
                    </span>
                    <span className="text-ink font-mono text-[11px] break-all">
                      {confirmedBooking.paymentIntentId}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block uppercase tracking-wider text-[10px] font-semibold">
                      Cardholder
                    </span>
                    <span className="text-ink font-semibold">
                      {confirmedBooking.cardholderName}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block uppercase tracking-wider text-[10px] font-semibold">
                      Amount Paid (USD)
                    </span>
                    <span className="text-brand font-bold">
                      ${(confirmedBooking.pricing?.total ?? pricing.total).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {canDownloadConfirmed && (
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={handleDownloadTicket}
                    className="flex-1 btn-premium py-3.5 px-5 rounded-full font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <FiDownload className="w-4 h-4" />
                    {downloadingPdf ? 'Preparing Luxury PDF...' : 'Download E-Ticket PDF'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onViewBookings}
                  className="flex-1 py-3.5 px-5 rounded-full editorial-pill font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  My Bookings <FiArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            /* Step 1: Realistic Stripe Elements Card Form */
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Stripe Sandbox Quick-Fill Controls */}
              <div className="rounded-2xl border border-line bg-surface-subtle/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
                    Stripe Sandbox Simulation — Test Cards
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold">
                    TEST MODE
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyTestCard(STRIPE_TEST_CARDS.VALID)}
                    className="px-3 py-2 rounded-xl editorial-pill text-xs font-semibold text-start flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span>Valid Visa</span>
                    <span className="font-mono text-[11px] text-secondary">4242 •••• 4242</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyTestCard(STRIPE_TEST_CARDS.DECLINED)}
                    className="px-3 py-2 rounded-xl editorial-pill text-xs font-semibold text-start flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span>Declined Card</span>
                    <span className="font-mono text-[11px] text-brand">4000 •••• 0002</span>
                  </button>
                </div>
              </div>

              {/* Error / Automatic Refund Banner */}
              {submitError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 flex items-start gap-3 text-sm text-red-700 dark:text-red-300"
                >
                  {submitErrorCode === 'payment_refunded' ? (
                    <FiRefreshCw className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                  ) : (
                    <FiAlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-bold text-xs uppercase tracking-wider">
                      {submitErrorCode === 'payment_refunded'
                        ? 'Seats Unavailable — Automatic Refund Issued'
                        : submitErrorCode === 'card_declined'
                        ? 'Card Declined — No Booking Created'
                        : 'Checkout Error'}
                    </p>
                    <p className="text-xs leading-relaxed">{submitError}</p>
                  </div>
                </div>
              )}

              {/* Billing Email */}
              <div>
                <label
                  htmlFor="checkout-billing-email"
                  className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
                >
                  Billing Email
                </label>
                <input
                  id="checkout-billing-email"
                  type="email"
                  autoComplete="email"
                  disabled={submitting}
                  value={billingEmail}
                  onChange={(e) => {
                    setBillingEmail(e.target.value);
                    clearFieldError('billingEmail');
                  }}
                  placeholder="you@example.com"
                  className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                />
                {fieldErrors.billingEmail && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {fieldErrors.billingEmail}
                  </p>
                )}
              </div>

              {/* Cardholder Name */}
              <div>
                <label
                  htmlFor="checkout-cardholder-name"
                  className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
                >
                  Cardholder Name
                </label>
                <input
                  id="checkout-cardholder-name"
                  type="text"
                  autoComplete="cc-name"
                  disabled={submitting}
                  value={cardholderName}
                  onChange={(e) => {
                    setCardholderName(e.target.value);
                    clearFieldError('cardholderName');
                  }}
                  placeholder="Full name as printed on card"
                  className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                />
                {fieldErrors.cardholderName && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {fieldErrors.cardholderName}
                  </p>
                )}
              </div>

              {/* Card Number (Stripe Elements style with live brand pill) */}
              <div>
                <label
                  htmlFor="checkout-card-number"
                  className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
                >
                  Card Information
                </label>
                <div className="relative">
                  <FiCreditCard className="w-4 h-4 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="checkout-card-number"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    disabled={submitting}
                    value={cardNumber}
                    onChange={(e) => {
                      setCardNumber(formatCardNumber(e.target.value));
                      clearFieldError('cardNumber');
                    }}
                    placeholder="1234 1234 1234 1234"
                    className="w-full editorial-input rounded-xl ps-10 pe-24 py-2.5 text-sm font-mono tracking-wider"
                  />
                  <span
                    className={`absolute end-2.5 top-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      BRAND_STYLES[detectedBrand] || BRAND_STYLES.Card
                    }`}
                  >
                    {detectedBrand}
                  </span>
                </div>
                {fieldErrors.cardNumber && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                    {fieldErrors.cardNumber}
                  </p>
                )}
              </div>

              {/* Expiry + CVC */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="checkout-expiry"
                    className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
                  >
                    Expiry (MM/YY)
                  </label>
                  <input
                    id="checkout-expiry"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    disabled={submitting}
                    value={expiry}
                    onChange={(e) => {
                      setExpiry(formatExpiry(e.target.value));
                      clearFieldError('expiry');
                    }}
                    placeholder="MM/YY"
                    maxLength={5}
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm font-mono"
                  />
                  {fieldErrors.expiry && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                      {fieldErrors.expiry}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-cvc"
                    className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
                  >
                    CVC
                  </label>
                  <input
                    id="checkout-cvc"
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    disabled={submitting}
                    value={cvc}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setCvc(clean);
                      clearFieldError('cvc');
                    }}
                    placeholder={detectedBrand === 'Amex' ? '4 digits' : '3 digits'}
                    maxLength={4}
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm font-mono"
                  />
                  {fieldErrors.cvc && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                      {fieldErrors.cvc}
                    </p>
                  )}
                </div>
              </div>

              {/* Itemized mini-breakdown */}
              <div className="rounded-xl border border-line px-4 py-3 text-xs space-y-1.5 bg-surface-subtle/30">
                <div className="flex justify-between text-ink-muted">
                  <span>Subtotal ({guests} {guests === 1 ? 'guest' : 'guests'})</span>
                  <span className="text-ink font-medium">{formatPrice(pricing.subtotal, { decimals: 2 })}</span>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <span>Taxes (12%) + Concierge Fee</span>
                  <span className="text-ink font-medium">
                    {formatPrice(pricing.tax + pricing.serviceFee, { decimals: 2 })}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-line">
                  <span className="text-ink">Total Due Today</span>
                  <span className="text-brand">{formatPrice(pricing.total, { decimals: 2 })}</span>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full btn-premium py-3.5 px-6 rounded-full font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                <FiLock className="w-4 h-4" />
                {submitting
                  ? 'Authorizing payment & reserving seats...'
                  : `Pay ${formatPrice(pricing.total, { decimals: 2 })} & Confirm Booking`}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted text-center">
                <FiShield className="w-3.5 h-3.5 text-secondary shrink-0" />
                Atomic seat reservation • Instant refund if seats sell out mid-checkout
              </p>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
