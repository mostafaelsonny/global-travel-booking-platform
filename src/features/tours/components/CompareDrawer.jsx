import { useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FiX,
  FiColumns,
  FiMapPin,
  FiClock,
  FiStar,
  FiUsers,
  FiShield,
  FiCheck,
  FiLayers,
  FiArrowRight,
  FiTrash2,
} from 'react-icons/fi';
import SmartImage from '@shared/components/SmartImage';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  PACKAGE_TIERS,
  getDiscountPercent,
  getEffectiveUnitPrice,
} from '@core/utils/pricing';
import { getTourCancellationPolicy } from '@core/utils/cancellationPolicy';

const TIER_LIST = [PACKAGE_TIERS.standard, PACKAGE_TIERS.deluxe, PACKAGE_TIERS.private];

export default function CompareDrawer({
  selectedTours = [],
  isOpen = false,
  onOpen,
  onClose,
  onRemove,
  onClear,
}) {
  const currency = useCurrencyStore((s) => s.currency);
  const rate = useCurrencyStore((s) => s.rates[s.currency] || 1);
  const rawFormatPrice = useCurrencyStore((s) => s.formatPrice);
  const formatPrice = useCallback(
    (amount, opts) => {
      void currency;
      void rate;
      return rawFormatPrice(amount, opts);
    },
    [currency, rate, rawFormatPrice]
  );

  const lang = useI18nStore((s) => s.lang);
  const rawT = useI18nStore((s) => s.t);
  const t = useCallback(
    (path, params) => {
      void lang;
      return rawT(path, params);
    },
    [lang, rawT]
  );

  // Close modal on Escape & lock background scroll when open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (selectedTours.length === 0) return null;

  const modalVisible = isOpen && selectedTours.length > 0;

  return (
    <>
      {/* Floating Bottom Comparison Bar */}
      <AnimatePresence>
        {!modalVisible && (
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            transition={{ duration: 0.22 }}
            className="fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none"
          >
            <div className="max-w-4xl mx-auto editorial-card rounded-2xl p-3 sm:p-4 border border-line-strong pointer-events-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide">
                  <div className="hidden md:flex items-center gap-2 pe-2 border-e border-line shrink-0">
                    <span className="w-8 h-8 rounded-full bg-brand-soft text-brand flex items-center justify-center">
                      <FiColumns className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-ink">{t('crs.compareSelected')}</p>
                      <p className="text-[11px] text-ink-muted">
                        {t('crs.compareCount', { count: selectedTours.length })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {selectedTours.map((tour) => (
                      <div
                        key={tour.id}
                        className="flex items-center gap-2 bg-surface-subtle border border-line rounded-xl pe-2 ps-1.5 py-1.5 max-w-[190px] shrink-0"
                      >
                        <SmartImage
                          src={tour.image}
                          alt={tour.title}
                          fallbackQuery={tour.city || tour.country || tour.title}
                          size="thumb"
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink truncate">{tour.title}</p>
                          <p className="text-[11px] text-brand font-semibold">
                            {formatPrice(getEffectiveUnitPrice(tour), { decimals: 0 })}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove?.(tour.id)}
                          aria-label={`Remove ${tour.title}`}
                          className="p-1 rounded-full text-ink-muted hover:text-ink hover:bg-surface cursor-pointer shrink-0"
                        >
                          <FiX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                    {selectedTours.length < 3 && (
                      <div className="hidden lg:flex items-center px-3 py-2 rounded-xl border border-dashed border-line-strong text-[11px] text-ink-muted shrink-0">
                        {t('crs.compareAddMore')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onClear}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full editorial-pill text-xs font-medium cursor-pointer"
                  >
                    <FiTrash2 className="w-3.5 h-3.5" />
                    <span>{t('crs.compareClear')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpen}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full btn-premium text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <FiColumns className="w-4 h-4" />
                    <span>
                      {t('crs.compareNow')} ({selectedTours.length})
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessible Side-by-Side Comparison Modal */}
      <AnimatePresence>
        {modalVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#100f0d]/70 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose?.();
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="compare-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-6xl max-h-[90vh] flex flex-col bg-surface rounded-3xl border border-line-strong shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 sm:py-5 bg-surface-alt border-b border-line">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0">
                    <FiColumns className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="compare-modal-title"
                      className="text-lg sm:text-2xl font-display font-bold text-ink truncate"
                    >
                      {t('crs.compareTitle')}
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted truncate">
                      {t('crs.compareSubtitle')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onClear}
                    className="px-3.5 py-2 rounded-full editorial-pill text-xs font-medium cursor-pointer"
                  >
                    {t('crs.compareClear')}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close comparison modal"
                    className="w-9 h-9 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Side-by-Side Comparison Grid */}
              <div className="overflow-auto p-5 sm:p-7">
                <div className="min-w-[680px]">
                  <table className="w-full border-separate border-spacing-x-4 border-spacing-y-0">
                    <thead>
                      <tr>
                        <th className="w-44 align-bottom pb-5 text-start text-xs uppercase tracking-wider text-ink-muted font-semibold">
                          {t('crs.compareCount', { count: selectedTours.length })}
                        </th>
                        {selectedTours.map((tour) => (
                          <th key={tour.id} className="align-top pb-5 text-start w-1/3">
                            <div className="editorial-card rounded-2xl overflow-hidden">
                              <div className="relative h-40 bg-surface-subtle">
                                <SmartImage
                                  src={tour.image}
                                  alt={tour.title}
                                  fallbackQuery={tour.city || tour.country || tour.title}
                                  size="card"
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => onRemove?.(tour.id)}
                                  aria-label={`Remove ${tour.title} from comparison`}
                                  className="absolute top-2.5 end-2.5 w-7 h-7 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 cursor-pointer"
                                >
                                  <FiX className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="p-3.5">
                                <h3 className="text-base font-display font-bold text-ink line-clamp-2">
                                  {tour.title}
                                </h3>
                              </div>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="text-sm">
                      {/* Location & Continent */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <FiMapPin className="w-3.5 h-3.5 text-brand" />
                            {t('crs.compareRows.location')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => (
                          <td key={tour.id} className="py-3.5 border-t border-line text-ink">
                            <p className="font-medium">{tour.location}</p>
                            {tour.continent && (
                              <p className="text-xs text-ink-muted">{tour.continent}</p>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* Category */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          {t('crs.compareRows.category')}
                        </td>
                        {selectedTours.map((tour) => (
                          <td key={tour.id} className="py-3.5 border-t border-line">
                            <span className="inline-block px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
                              {tour.category
                                ? t(`tours.categories.${tour.category}`) || tour.category
                                : '—'}
                            </span>
                          </td>
                        ))}
                      </tr>

                      {/* Price & Discount */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          {t('crs.compareRows.price')}
                        </td>
                        {selectedTours.map((tour) => {
                          const unitPrice = getEffectiveUnitPrice(tour);
                          const discountPct = getDiscountPercent(tour);
                          return (
                            <td key={tour.id} className="py-3.5 border-t border-line">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-xl font-bold text-brand">
                                  {formatPrice(unitPrice)}
                                </span>
                                {discountPct > 0 && (
                                  <>
                                    <span className="text-xs text-ink-faint line-through">
                                      {formatPrice(tour.price)}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-bold">
                                      -{discountPct}%
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>

                      {/* Duration */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <FiClock className="w-3.5 h-3.5 text-brand" />
                            {t('crs.compareRows.duration')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => (
                          <td key={tour.id} className="py-3.5 border-t border-line text-ink font-medium">
                            {tour.duration || '—'}
                          </td>
                        ))}
                      </tr>

                      {/* Available Seats */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <FiUsers className="w-3.5 h-3.5 text-brand" />
                            {t('crs.compareRows.seats')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => {
                          const left = Number(tour.seatsLeft) || 0;
                          const total = Number(tour.totalSeats) || 0;
                          return (
                            <td key={tour.id} className="py-3.5 border-t border-line">
                              {left <= 0 ? (
                                <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand text-xs font-bold">
                                  {t('tours.soldOut')}
                                </span>
                              ) : (
                                <span className="text-ink font-medium">
                                  {left}
                                  {total > 0 ? ` / ${total}` : ''} {t('detail.seats')}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Rating & Reviews */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <FiStar className="w-3.5 h-3.5 text-gold" />
                            {t('crs.compareRows.rating')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => (
                          <td key={tour.id} className="py-3.5 border-t border-line">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                              <FiStar className="w-4 h-4 text-gold fill-gold" />
                              {tour.rating || '5.0'}
                              <span className="text-xs font-normal text-ink-muted">
                                ({tour.reviews || 0})
                              </span>
                            </span>
                          </td>
                        ))}
                      </tr>

                      {/* Cancellation Policy */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted align-top">
                          <span className="inline-flex items-center gap-1.5">
                            <FiShield className="w-3.5 h-3.5 text-secondary" />
                            {t('crs.compareRows.cancellation')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => {
                          const policy = getTourCancellationPolicy(tour);
                          const isFlex = (typeof policy === 'string' ? policy : policy?.id) === 'flexible';
                          return (
                            <td key={tour.id} className="py-3.5 border-t border-line align-top">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold mb-1 ${
                                  isFlex
                                    ? 'bg-secondary-soft text-secondary'
                                    : 'bg-surface-subtle text-ink-secondary'
                                }`}
                              >
                                {isFlex ? t('crs.freeCancelBadge') : policy?.label || t('crs.moderatePolicyBadge')}
                              </span>
                              {policy?.shortDescription && (
                                <p className="text-xs text-ink-muted leading-relaxed">
                                  {policy.shortDescription}
                                </p>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Included Package Tiers */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted align-top">
                          <span className="inline-flex items-center gap-1.5">
                            <FiLayers className="w-3.5 h-3.5 text-brand" />
                            {t('crs.compareRows.tiers')}
                          </span>
                        </td>
                        {selectedTours.map((tour) => {
                          const base = getEffectiveUnitPrice(tour);
                          return (
                            <td key={tour.id} className="py-3.5 border-t border-line align-top">
                              <div className="space-y-1.5">
                                {TIER_LIST.map((tier) => (
                                  <div
                                    key={tier.id}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface-subtle text-xs"
                                  >
                                    <span className="font-medium text-ink">{tier.shortLabel}</span>
                                    <span className="font-semibold text-brand">
                                      {formatPrice(base * tier.multiplier, { decimals: 0 })}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>

                      {/* Top Highlights */}
                      <tr>
                        <td className="py-3.5 border-t border-line text-xs font-semibold uppercase tracking-wider text-ink-muted align-top">
                          {t('crs.compareRows.highlights')}
                        </td>
                        {selectedTours.map((tour) => {
                          const items = Array.isArray(tour.includes) ? tour.includes.slice(0, 4) : [];
                          return (
                            <td key={tour.id} className="py-3.5 border-t border-line align-top">
                              {items.length > 0 ? (
                                <ul className="space-y-1.5">
                                  {items.map((item, idx) => (
                                    <li
                                      key={`${tour.id}-inc-${idx}`}
                                      className="flex items-start gap-1.5 text-xs text-ink-secondary"
                                    >
                                      <FiCheck className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" />
                                      <span>{item}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-ink-muted">{t('detail.noIncludes')}</p>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Direct View & Book CTA */}
                      <tr>
                        <td className="pt-5 border-t border-line" />
                        {selectedTours.map((tour) => (
                          <td key={tour.id} className="pt-5 border-t border-line">
                            <Link
                              to={`/tours/${tour.id}`}
                              onClick={onClose}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full btn-premium text-xs sm:text-sm font-semibold"
                            >
                              <span>{t('crs.compareViewAndBook')}</span>
                              <FiArrowRight className="w-4 h-4" />
                            </Link>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
