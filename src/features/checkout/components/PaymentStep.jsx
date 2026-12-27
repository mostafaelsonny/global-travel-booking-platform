import { useState, useRef } from 'react';
import {
  FiLock,
  FiCreditCard,
  FiShield,
  FiAlertCircle,
  FiRefreshCw,
  FiArrowLeft,
  FiClock,
  FiCheck,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useBookingStore } from '@core/stores/bookingStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  STRIPE_TEST_CARDS,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  validateCardDetails,
} from '@core/services/paymentService';

const BRAND_STYLES = {
  Visa: 'bg-brand-soft text-brand border border-brand/25',
  Mastercard: 'bg-secondary-soft text-secondary border border-secondary/25',
  Amex: 'bg-brand-soft text-brand border border-brand/25',
  Discover: 'bg-secondary-soft text-secondary border border-secondary/25',
  Card: 'bg-surface-subtle text-ink-muted border border-line',
};

export default function PaymentStep({
  tour,
  departure,
  checkIn,
  packageTier,
  guestBreakdown,
  passengers,
  selectedAddOnIds,
  appliedPromo,
  pickupLocation,
  specialRequests,
  pricing,
  policySnapshot,
  refundPreview,
  activeHold,
  holdExpired,
  reholding,
  onRehold,
  user,
  onBack,
  onConfirmed,
}) {
  const completeCheckoutBooking = useBookingStore((s) => s.completeCheckoutBooking);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const currency = useCurrencyStore((s) => s.currency);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [cardholderName, setCardholderName] = useState(
    passengers?.[0]?.fullName || user?.displayName || ''
  );
  const [billingEmail, setBillingEmail] = useState(user?.email || '');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [policyAccepted, setPolicyAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitErrorCode, setSubmitErrorCode] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(null);

  const detectedBrand = detectCardBrand(cardNumber);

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
      setCardholderName(passengers?.[0]?.fullName || user?.displayName || 'Elena Papadopoulos');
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
    if (submittingRef.current) return;

    if (holdExpired) {
      setSubmitError(
        isAr
          ? 'انتهت مهلة حجز المقاعد المؤقت. يرجى تجديد الحجز المؤقت قبل الدفع.'
          : 'Your temporary seat hold expired. Please re-hold seats before submitting payment.'
      );
      setSubmitErrorCode('hold_expired');
      return;
    }

    const validation = validateCardDetails({
      cardholderName,
      cardNumber,
      expiry,
      cvc,
      billingEmail,
    });

    const nextErrors = { ...(validation.errors || {}) };
    if (!policyAccepted) {
      nextErrors.policyAccepted = isAr
        ? 'يرجى الموافقة على سياسة الإلغاء للمتابعة.'
        : 'Please acknowledge the cancellation policy before completing payment.';
    }

    if (!validation.valid || !policyAccepted) {
      setFieldErrors(nextErrors);
      setSubmitError(
        isAr
          ? 'يرجى مراجعة الحقول المميزة أدناه.'
          : 'Please review the highlighted payment fields below.'
      );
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

    const resolvedDepartureId =
      departure?.isPersisted === false ? null : departure?.departureId ?? departure?.id ?? null;

    const cleanPassengers = (Array.isArray(passengers) ? passengers : []).map((p) => ({
      fullName: String(p.fullName || '').trim(),
      type: p.type || 'adult',
      passportOrId: String(p.passportOrId || '').trim(),
      dietary: String(p.dietary || 'Standard').trim(),
      pickupHotel: String(pickupLocation || '').trim(),
    }));

    try {
      const { booking } = await completeCheckoutBooking({
        tourId: tour.id,
        userId: user.uid,
        guests: pricing.guests,
        guestBreakdown,
        checkIn,
        departureId: resolvedDepartureId,
        departure: resolvedDepartureId ? departure : null,
        holdId: activeHold?.id || null,
        packageTier,
        passengers: cleanPassengers,
        selectedAddOnIds,
        promoCode: appliedPromo?.code || null,
        promo: appliedPromo || null,
        pickupLocation: String(pickupLocation || '').trim(),
        specialRequests: String(specialRequests || '').trim(),
        cancellationPolicySnapshot: policySnapshot,
        cardDetails: {
          cardholderName: validation.sanitizedName,
          cardNumber,
          expiry,
          cvc,
          billingEmail: validation.sanitizedEmail,
        },
        idempotencyKey: idempotencyKeyRef.current,
      });

      toast.success(
        isAr
          ? `تم تأكيد الحجز ${booking.bookingRef} بنجاح!`
          : `Booking ${booking.bookingRef} confirmed & paid!`
      );
      onConfirmed(booking);
    } catch (err) {
      setSubmitError(
        err?.message ||
          (isAr
            ? 'تعذر إتمام الدفع. يرجى المحاولة مرة أخرى.'
            : 'Payment could not be processed. Please try again.')
      );
      setSubmitErrorCode(err?.code || 'checkout_error');
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      idempotencyKeyRef.current = null;
      toast.error(err?.message || (isAr ? 'فشل الدفع' : 'Payment failed'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const freeCancelDeadlineText = policySnapshot?.freeCancelDeadlineIso
    ? new Date(policySnapshot.freeCancelDeadlineIso).toLocaleDateString(
        isAr ? 'ar-EG' : 'en-US',
        { month: 'short', day: 'numeric', year: 'numeric' }
      )
    : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="editorial-card rounded-3xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand mb-1">
              {isAr ? 'الخطوة 3 من 4' : 'Step 3 of 4'}
            </p>
            <h2 className="text-2xl font-display font-bold text-ink">
              {isAr ? 'الدفع الآمن وتأكيد الحجز' : 'Secure Payment'}
            </h2>
            <p className="text-sm text-ink-muted mt-1">
              {isAr
                ? 'محاكاة بوابة Stripe مشفّرة 256-bit مع خصم فوري وآمن للمقاعد.'
                : 'Stripe Sandbox Simulation • 256-bit encrypted atomic seat reservation.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-soft text-secondary text-xs font-bold border border-secondary/20">
            <FiLock className="w-3.5 h-3.5" />
            {isAr ? 'اتصال مشفّر' : 'Encrypted'}
          </span>
        </div>

        {/* Expired Hold Prompt */}
        {holdExpired && (
          <div
            role="alert"
            className="rounded-2xl border border-brand/35 bg-brand-soft/45 p-4 flex items-center justify-between gap-3 flex-wrap"
          >
            <div className="flex items-start gap-2.5">
              <FiClock className="w-4.5 h-4.5 text-brand shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold text-ink">
                  {isAr ? 'انتهت مهلة حجز المقاعد المؤقت' : 'Seat hold expired'}
                </p>
                <p className="text-ink-secondary mt-0.5">
                  {isAr
                    ? 'جدّد حجز المقاعد لمدة 10 دقائق إضافية قبل إتمام الدفع.'
                    : 'Re-hold your seats for another 10 minutes before paying.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={reholding}
              onClick={onRehold}
              className="btn-premium px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${reholding ? 'animate-spin' : ''}`} />
              {reholding
                ? isAr
                  ? 'جاري التجديد...'
                  : 'Re-holding...'
                : isAr
                ? 'إعادة حجز المقاعد'
                : 'Re-hold Seats'}
            </button>
          </div>
        )}

        {/* Stripe Sandbox Quick-Fill Controls */}
        <div className="rounded-2xl border border-line bg-surface-subtle/50 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
              {isAr ? 'بطاقات اختبار Stripe السريعة' : 'Stripe Sandbox — Quick-Fill Test Cards'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold">
              TEST MODE
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => applyTestCard(STRIPE_TEST_CARDS.VALID)}
              className="px-3.5 py-2.5 rounded-xl editorial-pill text-xs font-semibold text-start flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{isAr ? 'بطاقة Visa صالحة' : 'Valid Visa'}</span>
              <span className="font-mono text-[11px] text-secondary">4242 •••• 4242</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => applyTestCard(STRIPE_TEST_CARDS.DECLINED)}
              className="px-3.5 py-2.5 rounded-xl editorial-pill text-xs font-semibold text-start flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{isAr ? 'بطاقة مرفوضة' : 'Declined Card'}</span>
              <span className="font-mono text-[11px] text-brand">4000 •••• 0002</span>
            </button>
          </div>
        </div>

        {/* Error / Refund Banner */}
        {submitError && (
          <div
            role="alert"
            className="rounded-2xl border border-brand/35 bg-brand-soft/35 p-4 flex items-start gap-3 text-sm text-ink"
          >
            {submitErrorCode === 'payment_refunded' ? (
              <FiRefreshCw className="w-4.5 h-4.5 text-brand shrink-0 mt-0.5" />
            ) : (
              <FiAlertCircle className="w-4.5 h-4.5 text-brand shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-bold text-xs uppercase tracking-wider text-brand">
                {submitErrorCode === 'payment_refunded'
                  ? isAr
                    ? 'نفدت المقاعد — تم إصدار استرداد تلقائي'
                    : 'Seats Unavailable — Automatic Refund Issued'
                  : submitErrorCode === 'card_declined'
                  ? isAr
                    ? 'تم رفض البطاقة — لم يتم إنشاء حجز'
                    : 'Card Declined — No Booking Created'
                  : isAr
                  ? 'تعذر إتمام الدفع'
                  : 'Checkout Error'}
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">{submitError}</p>
            </div>
          </div>
        )}

        {/* Billing Email & Cardholder Name */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="checkout-billing-email"
              className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
            >
              {isAr ? 'البريد الإلكتروني للفاتورة' : 'Billing Email'}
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
              <p className="text-xs text-brand mt-1">{fieldErrors.billingEmail}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="checkout-cardholder-name"
              className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
            >
              {isAr ? 'اسم حامل البطاقة' : 'Cardholder Name'}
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
              placeholder={isAr ? 'الاسم الكامل على البطاقة' : 'Full name as printed on card'}
              className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
            />
            {fieldErrors.cardholderName && (
              <p className="text-xs text-brand mt-1">{fieldErrors.cardholderName}</p>
            )}
          </div>
        </div>

        {/* Card Number */}
        <div>
          <label
            htmlFor="checkout-card-number"
            className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
          >
            {isAr ? 'رقم البطاقة' : 'Card Number'}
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
            <p className="text-xs text-brand mt-1">{fieldErrors.cardNumber}</p>
          )}
        </div>

        {/* Expiry & CVC */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="checkout-expiry"
              className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-1.5"
            >
              {isAr ? 'تاريخ الانتهاء (MM/YY)' : 'Expiry (MM/YY)'}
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
              <p className="text-xs text-brand mt-1">{fieldErrors.expiry}</p>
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
            {fieldErrors.cvc && <p className="text-xs text-brand mt-1">{fieldErrors.cvc}</p>}
          </div>
        </div>

        {/* Cancellation Policy Acknowledgment */}
        <div
          className={`rounded-2xl border p-4 space-y-2.5 ${
            fieldErrors.policyAccepted
              ? 'border-brand bg-brand-soft/20'
              : 'border-secondary/25 bg-secondary-soft/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-secondary flex items-center gap-1.5">
              <FiShield className="w-4 h-4 shrink-0" />
              {policySnapshot?.policyLabel || 'Cancellation Policy'}
            </span>
            {freeCancelDeadlineText && (
              <span className="text-[11px] font-semibold text-secondary">
                {isAr
                  ? `إلغاء مجاني حتى ${freeCancelDeadlineText}`
                  : `Free cancel until ${freeCancelDeadlineText}`}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {policySnapshot?.shortDescription}
            {refundPreview?.summary ? ` ${refundPreview.summary}` : ''}
          </p>

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={policyAccepted}
              onClick={() => {
                setPolicyAccepted((prev) => !prev);
                clearFieldError('policyAccepted');
              }}
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                policyAccepted
                  ? 'bg-brand border-brand text-brand-fg'
                  : 'bg-surface border-line-strong text-transparent'
              }`}
            >
              <FiCheck className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-medium text-ink leading-relaxed">
              {isAr
                ? `أوافق على ${policySnapshot?.policyLabel || 'سياسة الإلغاء'} وشروط الحجز الخاصة برحلة ${tour.title}.`
                : `I acknowledge and agree to the ${policySnapshot?.policyLabel || 'cancellation policy'} and booking terms for ${tour.title}.`}
            </span>
          </label>
          {fieldErrors.policyAccepted && (
            <p className="text-xs text-brand font-medium">{fieldErrors.policyAccepted}</p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={onBack}
          className="px-6 py-3.5 rounded-full editorial-pill font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          <FiArrowLeft className="w-4 h-4" />
          <span>{isAr ? 'العودة للإضافات' : 'Back to Extras'}</span>
        </button>

        <button
          type="submit"
          disabled={submitting || holdExpired}
          className="btn-premium px-8 py-4 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
        >
          <FiLock className="w-4 h-4" />
          <span>
            {submitting
              ? isAr
                ? 'جاري تأكيد الدفع وحجز المقاعد...'
                : 'Authorizing payment & reserving seats...'
              : isAr
              ? `ادفع ${formatPrice(pricing.total, { decimals: 2 })} وأكّد الحجز`
              : `Pay ${formatPrice(pricing.total, { decimals: 2 })} & Confirm Booking`}
          </span>
        </button>
      </div>

      {currency !== 'USD' && (
        <p className="text-center text-[11px] text-ink-muted">
          {isAr
            ? `سيتم التحصيل بالدولار الأمريكي: $${pricing.total.toFixed(2)} USD`
            : `Authoritative settlement currency: $${pricing.total.toFixed(2)} USD`}
        </p>
      )}
    </form>
  );
}
