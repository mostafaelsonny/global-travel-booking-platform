import { useState } from 'react';
import {
  FiCheck,
  FiTag,
  FiX,
  FiArrowLeft,
  FiArrowRight,
  FiAlertCircle,
  FiPlus,
  FiCheckCircle,
} from 'react-icons/fi';
import { TOUR_ADDONS, roundMoney } from '@core/utils/pricing';
import { promoService } from '@core/services/promoService';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const DEMO_PROMO_HINTS = [
  { code: 'WELCOME10', labelEn: '10% off', labelAr: 'خصم 10%' },
  { code: 'SUMMER15', labelEn: '15% off', labelAr: 'خصم 15%' },
  { code: 'SONNY150', labelEn: '$150 off', labelAr: 'خصم $150' },
  { code: 'VIP250', labelEn: '$250 off', labelAr: 'خصم $250' },
];

export default function AddOnsStep({
  selectedAddOnIds,
  onToggleAddOn,
  seatedGuests,
  appliedPromo,
  onApplyPromo,
  onRemovePromo,
  subtotalBeforePromo,
  onBack,
  onNext,
}) {
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [promoInput, setPromoInput] = useState(appliedPromo?.code || '');
  const [validating, setValidating] = useState(false);
  const [promoError, setPromoError] = useState(null);

  const validateAndApply = async (rawCode) => {
    const clean = promoService.normalizePromoCode(rawCode);
    if (!clean) {
      setPromoError(isAr ? 'يرجى إدخال كود الخصم.' : 'Please enter a promo code.');
      return;
    }

    setValidating(true);
    setPromoError(null);
    try {
      const result = await promoService.validatePromoCode(clean, subtotalBeforePromo);
      if (result.valid && result.promo) {
        onApplyPromo(result.promo);
        setPromoInput(result.promo.code);
        setPromoError(null);
      } else {
        onRemovePromo();
        setPromoError(
          result.error || (isAr ? 'كود الخصم غير صالح.' : 'Promo code is not valid.')
        );
      }
    } catch (err) {
      setPromoError(
        err?.message ||
          (isAr ? 'تعذر التحقق من كود الخصم حالياً.' : 'Unable to validate promo code right now.')
      );
    } finally {
      setValidating(false);
    }
  };

  const handlePromoSubmit = (e) => {
    e.preventDefault();
    validateAndApply(promoInput);
  };

  const handleClearPromo = () => {
    onRemovePromo();
    setPromoInput('');
    setPromoError(null);
  };

  return (
    <div className="space-y-6">
      {/* Curated Add-Ons */}
      <div className="editorial-card rounded-3xl p-6 space-y-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand mb-1">
            {isAr ? 'الخطوة 2 من 4' : 'Step 2 of 4'}
          </p>
          <h2 className="text-2xl font-display font-bold text-ink">
            {isAr ? 'إضافات مميزة وكود الخصم' : 'Tailored Extras & Promo Code'}
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            {isAr
              ? 'عزّز رحلتك بخدمات الاستقبال الخاصة، الحماية الشاملة، أو التصوير الاحترافي.'
              : 'Elevate your itinerary with private chauffeur arrivals, travel protection, or editorial photography.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TOUR_ADDONS.map((addon) => {
            const isSelected = selectedAddOnIds.includes(addon.id);
            const qty = addon.pricingMode === 'per_traveler' ? Math.max(1, seatedGuests) : 1;
            const totalForAddon = roundMoney(addon.price * qty);

            return (
              <button
                key={addon.id}
                type="button"
                onClick={() => onToggleAddOn(addon.id)}
                aria-pressed={isSelected}
                className={`text-start rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-4 cursor-pointer ${
                  isSelected
                    ? 'bg-brand-soft/40 border-brand ring-1 ring-brand/30 shadow-sm'
                    : 'bg-surface border-line hover:border-line-strong hover:bg-surface-subtle/35'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-line text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {addon.category}
                    </span>
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center border transition-colors ${
                        isSelected
                          ? 'bg-brand border-brand text-brand-fg'
                          : 'bg-surface border-line-strong text-ink-muted'
                      }`}
                    >
                      {isSelected ? <FiCheck className="w-3.5 h-3.5" /> : <FiPlus className="w-3.5 h-3.5" />}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-ink leading-snug">{addon.label}</h3>
                  <p className="text-xs text-ink-muted leading-relaxed">{addon.description}</p>
                </div>

                <div className="flex items-end justify-between gap-2 pt-3 border-t border-line/70">
                  <div>
                    <span className="text-xs font-bold text-ink">
                      +{formatPrice(addon.price)}
                    </span>
                    <span className="text-[11px] text-ink-muted ms-1">
                      {addon.pricingMode === 'per_traveler'
                        ? isAr
                          ? `/ مسافر (×${qty})`
                          : `/ seated traveler (×${qty})`
                        : isAr
                        ? '/ للحجز بالكامل'
                        : '/ booking'}
                    </span>
                  </div>
                  <span className="text-sm font-display font-bold text-brand">
                    {formatPrice(totalForAddon)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Promo Code Card */}
      <div className="editorial-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-lg font-display font-bold text-ink flex items-center gap-2">
            <FiTag className="text-brand w-4.5 h-4.5" />
            {isAr ? 'هل لديك كود خصم؟' : 'Have a Promo Code?'}
          </h3>
          {appliedPromo && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-soft text-secondary text-xs font-bold border border-secondary/25">
              <FiCheckCircle className="w-3.5 h-3.5" />
              {appliedPromo.code}
              <button
                type="button"
                aria-label={isAr ? 'إزالة الكود' : 'Remove promo code'}
                onClick={handleClearPromo}
                className="ms-1 hover:text-ink cursor-pointer"
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
        </div>

        <form onSubmit={handlePromoSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={promoInput}
            onChange={(e) => {
              setPromoInput(e.target.value.toUpperCase());
              if (promoError) setPromoError(null);
            }}
            placeholder={isAr ? 'أدخل الكود (مثال: WELCOME10)' : 'Enter promo code (e.g. WELCOME10)'}
            className="flex-1 editorial-input rounded-full px-4 py-2.5 text-sm font-mono uppercase tracking-wider"
          />
          <button
            type="submit"
            disabled={validating || !promoInput.trim()}
            className="px-6 py-2.5 rounded-full btn-premium font-bold text-sm disabled:opacity-50 cursor-pointer shrink-0"
          >
            {validating
              ? isAr
                ? 'جاري التحقق...'
                : 'Checking...'
              : isAr
              ? 'تطبيق الكود'
              : 'Apply Code'}
          </button>
        </form>

        {promoError && (
          <div
            role="alert"
            className="rounded-xl border border-brand/30 bg-brand-soft/40 px-3.5 py-2.5 text-xs text-brand flex items-center gap-2 font-medium"
          >
            <FiAlertCircle className="w-4 h-4 shrink-0" />
            <span>{promoError}</span>
          </div>
        )}

        {appliedPromo && (
          <div className="rounded-xl border border-secondary/30 bg-secondary-soft/70 px-3.5 py-2.5 text-xs text-secondary flex items-center justify-between gap-2 flex-wrap">
            <span className="font-semibold flex items-center gap-1.5">
              <FiCheck className="w-4 h-4 shrink-0" />
              {isAr
                ? `تم تطبيق الكود ${appliedPromo.code} بنجاح!`
                : `Promo code ${appliedPromo.code} applied!`}
              {appliedPromo.description ? ` — ${appliedPromo.description}` : ''}
            </span>
            <button
              type="button"
              onClick={handleClearPromo}
              className="underline font-bold cursor-pointer"
            >
              {isAr ? 'إزالة' : 'Remove'}
            </button>
          </div>
        )}

        {/* Demo Promo Hints */}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <span className="text-[11px] text-ink-muted">
            {isAr ? 'أكواد تجريبية متاحة:' : 'Try available codes:'}
          </span>
          {DEMO_PROMO_HINTS.map((hint) => (
            <button
              key={hint.code}
              type="button"
              disabled={validating}
              onClick={() => {
                setPromoInput(hint.code);
                validateAndApply(hint.code);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                appliedPromo?.code === hint.code
                  ? 'bg-secondary-soft border-secondary/30 text-secondary'
                  : 'bg-surface-subtle border-line text-ink-secondary hover:border-brand hover:text-brand'
              }`}
            >
              {hint.code}{' '}
              <span className="font-sans text-[10px] opacity-80">
                ({isAr ? hint.labelAr : hint.labelEn})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className="px-6 py-3 rounded-full editorial-pill font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <FiArrowLeft className="w-4 h-4" />
          <span>{isAr ? 'العودة للمسافرين' : 'Back to Travelers'}</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="btn-premium px-8 py-3.5 rounded-full font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <span>{isAr ? 'التالي: الدفع الآمن' : 'Continue to Payment'}</span>
          <FiArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
