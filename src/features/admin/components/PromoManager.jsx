import { useState, useEffect, useCallback } from 'react';
import {
  FiTag,
  FiPlus,
  FiTrash2,
  FiRefreshCw,
  FiToggleLeft,
  FiToggleRight,
  FiSave,
  FiCalendar,
  FiPercent,
  FiDollarSign,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { promoService } from '@core/services/promoService';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { LoadingSpinner } from '@shared/components/Loading';

const INITIAL_FORM = {
  code: '',
  type: 'percent',
  value: 10,
  minOrderUsd: 0,
  maxUses: 200,
  expiresAt: '',
  description: '',
};

function formatDate(iso, lang) {
  if (!iso) return lang === 'ar' ? 'بدون انتهاء' : 'No expiry';
  const d =
    typeof iso === 'object' && typeof iso.seconds === 'number'
      ? new Date(iso.seconds * 1000)
      : new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getExpiryMs(expiresAt) {
  if (!expiresAt) return null;
  const d =
    typeof expiresAt === 'object' && typeof expiresAt.seconds === 'number'
      ? new Date(expiresAt.seconds * 1000)
      : new Date(expiresAt);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export default function PromoManager() {
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyCode, setBusyCode] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

  // Stable mount timestamp (no Date.now() in render body)
  const [mountNowMs] = useState(() => Date.now());

  const loadPromos = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      try {
        const list = await promoService.getAllPromoCodes();
        setPromos(list);
      } catch (err) {
        toast.error(
          err?.message ||
            (isAr ? 'فشل تحميل أكواد الخصم' : 'Failed to load promo codes')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAr]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await promoService.getAllPromoCodes();
        if (!cancelled) setPromos(list);
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err?.message ||
              (isAr ? 'فشل تحميل أكواد الخصم' : 'Failed to load promo codes')
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAr]);

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    const normalized = promoService.normalizePromoCode(form.code);
    if (!normalized || normalized.length < 3) {
      toast.error(
        isAr
          ? 'يجب أن يكون كود الخصم 3 أحرف على الأقل'
          : 'Promo code must be at least 3 characters'
      );
      return;
    }

    setSaving(true);
    try {
      await promoService.savePromoCode({
        code: normalized,
        type: form.type,
        value: Number(form.value),
        minOrderUsd: Number(form.minOrderUsd) || 0,
        maxUses: Number(form.maxUses) || 100,
        expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59.000Z` : null,
        description: form.description.trim(),
        active: true,
      });
      toast.success(
        isAr
          ? `تم حفظ كود الخصم ${normalized} بنجاح`
          : `Promo code ${normalized} saved!`
      );
      setForm(INITIAL_FORM);
      await loadPromos({ silent: true });
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر حفظ كود الخصم' : 'Failed to save promo code')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (promo) => {
    const code = promo.code || promo.id;
    setBusyCode(code);
    try {
      await promoService.togglePromoCode(code, !promo.active);
      toast.success(
        !promo.active
          ? isAr
            ? `تم تفعيل ${code}`
            : `${code} activated`
          : isAr
          ? `تم إيقاف ${code}`
          : `${code} paused`
      );
      await loadPromos({ silent: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to toggle promo code');
    } finally {
      setBusyCode(null);
    }
  };

  const handleDelete = async (promo) => {
    const code = promo.code || promo.id;
    const msg = isAr
      ? `هل تريد حذف كود الخصم "${code}" نهائياً؟`
      : `Permanently delete promo code "${code}"?`;
    if (!window.confirm(msg)) return;

    setBusyCode(code);
    try {
      await promoService.deletePromoCode(code);
      toast.success(isAr ? `تم حذف ${code}` : `Deleted ${code}`);
      await loadPromos({ silent: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete promo code');
    } finally {
      setBusyCode(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Create Promo Form */}
      <div className="lg:col-span-5">
        <div className="editorial-card rounded-2xl p-5 md:p-6">
          <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2 mb-1">
            <FiPlus className="text-brand" />
            {isAr ? 'إنشاء كود خصم جديد' : 'Create Promo Code'}
          </h2>
          <p className="text-xs text-ink-muted mb-5">
            {isAr
              ? 'يُطبق تلقائياً وفورياً في صفحة الدفع مع عداد استخدام ذري.'
              : 'Immediately live at checkout with atomic redemption tracking.'}
          </p>

          <form onSubmit={handleCreatePromo} className="space-y-4">
            <div>
              <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                {isAr ? 'الكود' : 'Code'}
              </label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  }))
                }
                placeholder="SUMMER20"
                className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm font-mono uppercase"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                  {isAr ? 'نوع الخصم' : 'Discount Type'}
                </label>
                <select
                  value={form.type}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, type: e.target.value }))
                  }
                  className="w-full editorial-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="percent" className="bg-surface-card text-ink">
                    {isAr ? 'نسبة مئوية (%)' : 'Percentage (%)'}
                  </option>
                  <option value="fixed" className="bg-surface-card text-ink">
                    {isAr ? 'مبلغ ثابت ($)' : 'Fixed USD ($)'}
                  </option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                  {form.type === 'percent'
                    ? isAr
                      ? 'النسبة (%)'
                      : 'Percent (%)'
                    : isAr
                    ? 'المبلغ ($)'
                    : 'Amount ($)'}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={form.type === 'percent' ? 90 : 50000}
                  value={form.value}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      value: Number(e.target.value),
                    }))
                  }
                  className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                  {isAr ? 'الحد الأدنى للطلب ($)' : 'Min Order (USD)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.minOrderUsd}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      minOrderUsd: Number(e.target.value),
                    }))
                  }
                  className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                  {isAr ? 'أقصى عدد استخدامات' : 'Max Uses'}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.maxUses}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      maxUses: Number(e.target.value),
                    }))
                  }
                  className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                {isAr ? 'تاريخ الانتهاء (اختياري)' : 'Expiration Date (Optional)'}
              </label>
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, expiresAt: e.target.value }))
                }
                className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                {isAr ? 'الوصف' : 'Description'}
              </label>
              <input
                type="text"
                maxLength={250}
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder={
                  isAr
                    ? 'خصم ترحيبي لحجوزات الصيف...'
                    : 'Seasonal VIP discount on curated tours...'
                }
                className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full btn-premium py-3 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FiSave className="w-4 h-4" />
              {saving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                ? 'حفظ ونشر كود الخصم'
                : 'Save & Publish Promo Code'}
            </button>
          </form>
        </div>
      </div>

      {/* Right: Live Promo Codes List */}
      <div className="lg:col-span-7 space-y-4">
        <div className="editorial-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-ink flex items-center gap-2">
              <FiTag className="text-brand" />
              {isAr ? 'أكواد الخصم النشطة' : 'Live Promo Codes'} ({promos.length})
            </h3>
            <p className="text-xs text-ink-muted">
              {isAr
                ? 'إدارة التفعيل وتتبع نسب الاستهلاك من Firestore.'
                : 'Toggle availability and track live redemptions.'}
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadPromos({ silent: true })}
            className="editorial-pill px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>
        </div>

        {promos.length === 0 ? (
          <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted text-sm">
            {isAr ? 'لا توجد أكواد خصم بعد.' : 'No promo codes configured yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {promos.map((promo) => {
              const code = promo.code || promo.id;
              const used = Math.max(0, Number(promo.usedCount) || 0);
              const max = Math.max(1, Number(promo.maxUses) || 1);
              const pct = Math.min(100, Math.round((used / max) * 100));
              const expiryMs = getExpiryMs(promo.expiresAt);
              const isExpired = expiryMs !== null && expiryMs < mountNowMs;
              const isDepleted = used >= max;

              return (
                <div
                  key={code}
                  className={`editorial-card rounded-2xl p-5 space-y-3 ${
                    !promo.active || isExpired ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-extrabold text-ink tracking-wider">
                          {code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-xs font-bold inline-flex items-center gap-1">
                          {promo.type === 'percent' ? (
                            <>
                              <FiPercent className="w-3 h-3" />
                              {promo.value}% OFF
                            </>
                          ) : (
                            <>
                              <FiDollarSign className="w-3 h-3" />
                              {promo.value} OFF
                            </>
                          )}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            isExpired
                              ? 'bg-red-500/12 text-red-600 dark:text-red-400'
                              : isDepleted
                              ? 'bg-surface-subtle text-ink-muted'
                              : promo.active
                              ? 'bg-secondary-soft text-secondary'
                              : 'bg-surface-subtle text-ink-muted'
                          }`}
                        >
                          {isExpired
                            ? isAr
                              ? 'منتهي'
                              : 'Expired'
                            : isDepleted
                            ? isAr
                              ? 'مستنفد'
                              : 'Limit Reached'
                            : promo.active
                            ? isAr
                              ? 'نشط'
                              : 'Active'
                            : isAr
                            ? 'متوقف'
                            : 'Paused'}
                        </span>
                      </div>
                      {promo.description && (
                        <p className="text-xs text-ink-secondary mt-1">
                          {promo.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted mt-1.5">
                        <span>
                          {isAr ? 'الحد الأدنى:' : 'Min order:'} $
                          {Number(promo.minOrderUsd || 0).toLocaleString('en-US')}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FiCalendar className="w-3 h-3" />
                          {formatDate(promo.expiresAt, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyCode === code}
                        onClick={() => handleToggle(promo)}
                        className="editorial-pill px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {promo.active ? (
                          <FiToggleRight className="w-4 h-4 text-secondary" />
                        ) : (
                          <FiToggleLeft className="w-4 h-4 text-ink-muted" />
                        )}
                        {promo.active
                          ? isAr
                            ? 'إيقاف'
                            : 'Pause'
                          : isAr
                          ? 'تفعيل'
                          : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={busyCode === code}
                        aria-label={`Delete ${code}`}
                        onClick={() => handleDelete(promo)}
                        className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Usage Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-ink-muted font-medium">
                        {isAr ? 'معدل الاستخدام' : 'Redemption Usage'}
                      </span>
                      <span className="font-bold text-ink">
                        {used} / {max} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden border border-line">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct >= 90 ? 'bg-brand' : 'bg-secondary'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
