import {
  useState,
  useMemo,
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  memo,
  lazy,
  Suspense,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  FiMapPin,
  FiStar,
  FiHeart,
  FiX,
  FiClock,
  FiUsers,
  FiSearch,
  FiGrid,
  FiMap,
  FiShield,
  FiColumns,
  FiCheck,
} from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import TiltCard from '@shared/components/TiltCard';
import SmartImage from '@shared/components/SmartImage';
import { CardSkeleton } from '@shared/components/Loading';
import CompareDrawer from './components/CompareDrawer';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { filterAndSortTours } from '@core/utils/search';
import { getDiscountPercent, getEffectiveUnitPrice } from '@core/utils/pricing';
import { getTourCancellationPolicy } from '@core/utils/cancellationPolicy';

const ToursMapView = lazy(() => import('./components/ToursMapView'));

const CATEGORIES = ['All', 'Cultural', 'Adventure', 'Beach', 'Luxury', 'Wellness'];
const CONTINENTS = ['All', 'Europe', 'Asia', 'Africa', 'Americas', 'Oceania'];
const PAGE_SIZE = 12;
const MAX_COMPARE_TOURS = 3;

function getTourPolicyId(tour) {
  const policy = getTourCancellationPolicy(tour);
  return typeof policy === 'string' ? policy : policy?.id || 'moderate';
}

const TourCard = memo(function TourCard({
  tour,
  index,
  isSignedIn,
  wishlisted,
  compared,
  onToggleWishlist,
  onToggleCompare,
  formatPrice,
  t,
}) {
  const discountPct = getDiscountPercent(tour);
  const unitPrice = getEffectiveUnitPrice(tour);
  const soldOut = Number(tour.seatsLeft) <= 0;
  const policyId = getTourPolicyId(tour);
  const isFlexiblePolicy = policyId === 'flexible';
  const isAboveFold = index < 3;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.025, 0.2) }}
      className="perf-card-item"
    >
      <TiltCard intensity={5} glare={false}>
        <Link
          to={`/tours/${tour.id}`}
          className="editorial-card rounded-2xl overflow-hidden group block h-full"
        >
          <div className="relative h-56 overflow-hidden bg-surface-subtle">
            <SmartImage
              src={tour.image}
              alt={tour.title}
              fallbackQuery={tour.city || tour.country || tour.title}
              size="card"
              loading={isAboveFold ? 'eager' : 'lazy'}
              fetchPriority={isAboveFold ? 'high' : undefined}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/70 via-transparent to-transparent" />
            <div className="absolute top-4 start-4 flex gap-2">
              {discountPct > 0 && (
                <span className="px-3 py-1 rounded-full bg-[#B8502C] text-[#FBF9F4] text-xs font-bold">
                  {discountPct}% {t('tours.off')}
                </span>
              )}
              {tour.category && (
                <span className="px-3 py-1 rounded-full photo-glass text-xs font-medium">
                  {t(`tours.categories.${tour.category}`) || tour.category}
                </span>
              )}
            </div>

            <div className="absolute top-4 end-4 flex items-center gap-2">
              <button
                type="button"
                aria-label={compared ? t('crs.comparing') : t('crs.compare')}
                aria-pressed={compared}
                title={compared ? t('crs.comparing') : t('crs.compare')}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleCompare(tour.id);
                }}
                className={`h-9 px-2.5 rounded-full flex items-center gap-1 text-xs font-semibold transition-all cursor-pointer ${
                  compared
                    ? 'bg-brand text-brand-fg shadow-md'
                    : 'photo-glass hover:bg-white/25'
                }`}
              >
                {compared ? <FiCheck className="w-3.5 h-3.5" /> : <FiColumns className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {compared ? t('crs.comparing') : t('crs.compare')}
                </span>
              </button>

              {isSignedIn && (
                <button
                  type="button"
                  aria-label="Toggle wishlist"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleWishlist(tour.id);
                  }}
                  className="w-9 h-9 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 cursor-pointer"
                >
                  <FiHeart
                    className={`w-4 h-4 ${
                      wishlisted ? 'fill-[#E05D44] text-[#E05D44]' : 'text-[#FBF9F4]'
                    }`}
                  />
                </button>
              )}
            </div>

            {soldOut ? (
              <div className="absolute bottom-4 end-4 px-3 py-1 rounded-full bg-[#141210]/90 text-red-300 text-xs font-bold">
                {t('tours.soldOut')}
              </div>
            ) : (
              Number(tour.seatsLeft) <= 5 && (
                <div className="absolute bottom-4 end-4 px-3 py-1 rounded-full bg-[#B58435] text-[#FBF9F4] text-xs font-bold flex items-center gap-1">
                  <FiUsers className="w-3 h-3" />
                  {t('tours.onlyLeft', { n: tour.seatsLeft })}
                </div>
              )
            )}
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-ink-muted text-xs uppercase tracking-wider font-medium min-w-0">
                <FiMapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="truncate">{tour.location}</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                  isFlexiblePolicy
                    ? 'bg-secondary-soft text-secondary'
                    : 'bg-surface-subtle text-ink-muted'
                }`}
              >
                <FiShield className="w-2.5 h-2.5" />
                {isFlexiblePolicy
                  ? t('crs.freeCancelBadge')
                  : policyId === 'strict'
                  ? t('crs.strictPolicyBadge')
                  : t('crs.moderatePolicyBadge')}
              </span>
            </div>

            <h3 className="text-lg font-display font-bold text-ink group-hover:text-brand transition-colors mb-1 truncate">
              {tour.title}
            </h3>
            <div className="flex items-center gap-3 text-xs text-ink-muted mb-3">
              {tour.duration && (
                <span className="flex items-center gap-1">
                  <FiClock className="w-3 h-3" />
                  {tour.duration}
                </span>
              )}
              <span className="flex items-center gap-1">
                <FiStar className="w-3 h-3 text-gold fill-gold" />
                {tour.rating || '5.0'} ({tour.reviews || 0})
              </span>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-line">
              <div className="flex items-baseline gap-2">
                {discountPct > 0 && (
                  <span className="text-xs text-ink-faint line-through">
                    {formatPrice(tour.price)}
                  </span>
                )}
                <span className="text-xl font-bold text-brand">
                  {formatPrice(unitPrice)}
                </span>
              </div>
              <span className="px-4 py-2 rounded-full btn-premium text-xs font-semibold">
                {t('tours.details')}
              </span>
            </div>
          </div>
        </Link>
      </TiltCard>
    </motion.div>
  );
});

export default function Tours() {
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const userRole = useAuthStore((s) => s.userProfile?.role);
  const wishlist = useAuthStore((s) => s.userProfile?.wishlist);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);

  const tours = useDestinationStore((s) => s.tours);
  const toursLoading = useDestinationStore((s) => s.toursLoading);
  const toursError = useDestinationStore((s) => s.toursError);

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

  const searchQuery = searchParams.get('location') || '';
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const isFiltering = searchQuery !== deferredSearchQuery;

  const continent = searchParams.get('continent') || 'All';
  const category = searchParams.get('category') || 'All';
  const sortBy = searchParams.get('sort') || '';
  const minPrice = Number(searchParams.get('minPrice')) || 0;
  const maxPrice = Number(searchParams.get('maxPrice')) || 8000;
  const checkIn = searchParams.get('checkIn') || '';
  const checkOut = searchParams.get('checkOut') || '';
  const freeCancelOnly = searchParams.get('freeCancel') === '1';
  const viewMode = searchParams.get('view') === 'map' ? 'map' : 'grid';

  const [page, setPage] = useState(1);
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const compareIdsRef = useRef(compareIds);
  useEffect(() => {
    compareIdsRef.current = compareIds;
  }, [compareIds]);

  const wishlistSet = useMemo(() => new Set(wishlist || []), [wishlist]);
  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const isSignedIn = Boolean(user);

  const selectedCompareTours = useMemo(() => {
    if (compareIds.length === 0) return [];
    const byId = new Map(tours.map((item) => [item.id, item]));
    return compareIds.map((id) => byId.get(id)).filter(Boolean);
  }, [compareIds, tours]);

  const handleToggleCompare = useCallback(
    (tourId) => {
      const current = compareIdsRef.current;
      if (current.includes(tourId)) {
        const next = current.filter((id) => id !== tourId);
        setCompareIds(next);
        if (next.length === 0) setCompareOpen(false);
        return;
      }
      if (current.length >= MAX_COMPARE_TOURS) {
        toast.error(t('crs.compareMaxToast'));
        return;
      }
      setCompareIds([...current, tourId]);
    },
    [t]
  );

  const handleRemoveCompare = useCallback((tourId) => {
    setCompareIds((prev) => {
      const next = prev.filter((id) => id !== tourId);
      if (next.length === 0) setCompareOpen(false);
      return next;
    });
  }, []);

  const handleClearCompare = useCallback(() => {
    setCompareIds([]);
    setCompareOpen(false);
  }, []);

  const updateParam = useCallback(
    (key, value, defaultVal = '') => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === defaultVal) next.delete(key);
          else next.set(key, String(value));
          return next;
        },
        { replace: true }
      );
      setPage(1);
    },
    [setSearchParams]
  );

  const filteredTours = useMemo(() => {
    const base = filterAndSortTours(tours, {
      location: deferredSearchQuery,
      continent,
      category,
      minPrice,
      maxPrice,
      checkIn,
      checkOut,
      sortBy,
    });
    if (!freeCancelOnly) return base;
    return base.filter((tour) => getTourPolicyId(tour) === 'flexible');
  }, [
    tours,
    deferredSearchQuery,
    continent,
    category,
    minPrice,
    maxPrice,
    checkIn,
    checkOut,
    sortBy,
    freeCancelOnly,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTours.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedTours = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTours.slice(start, start + PAGE_SIZE);
  }, [filteredTours, safePage]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, safePage, safePage - 1, safePage + 1]);
    return [...pages]
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);
  }, [totalPages, safePage]);

  const goToPage = useCallback((targetPage) => {
    setPage(targetPage);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 240, behavior: 'smooth' });
    }
  }, []);

  const clearAllFilters = useCallback(() => {
    setSearchParams({}, { replace: true });
    setPage(1);
  }, [setSearchParams]);

  return (
    <div className={`min-h-screen pt-24 ${selectedCompareTours.length > 0 ? 'pb-36' : 'pb-20'}`}>
      {/* Editorial Header Band */}
      <div className="relative py-14 px-4 bg-surface-alt border-b border-line mb-10">
        <div className="max-w-7xl mx-auto text-center">
          <AnimatedSection>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-ink mb-3">
              {t('tours.title')}{' '}
              <span className="italic font-medium text-gradient">{t('tours.titleHighlight')}</span>
            </h1>
            <p className="text-ink-muted text-base md:text-lg">
              {t('tours.subtitle', { count: tours.length })}
            </p>
          </AnimatedSection>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4">
        {toursError && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-sm">
            <strong>Firestore Error:</strong> {toursError}
          </div>
        )}

        {/* Search, View Toggle & Sort Bar */}
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between mb-6">
          <div className="relative flex-1 max-w-md">
            <FiSearch className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => updateParam('location', e.target.value)}
              placeholder={t('tours.searchPlaceholder')}
              className="w-full editorial-input rounded-full ps-11 pe-10 py-3 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => updateParam('location', '')}
                className="absolute end-3.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <FiX />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Grid / Interactive Map View Toggle */}
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex items-center p-1 rounded-full bg-surface-subtle border border-line"
            >
              <button
                type="button"
                onClick={() => updateParam('view', '', 'grid')}
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'grid'
                    ? 'btn-premium'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <FiGrid className="w-3.5 h-3.5" />
                <span>{t('crs.viewGrid')}</span>
              </button>
              <button
                type="button"
                onClick={() => updateParam('view', 'map', 'grid')}
                aria-pressed={viewMode === 'map'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'map'
                    ? 'btn-premium'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <FiMap className="w-3.5 h-3.5" />
                <span>{t('crs.viewMap')}</span>
              </button>
            </div>

            <select
              aria-label="Continent filter"
              value={continent}
              onChange={(e) => updateParam('continent', e.target.value, 'All')}
              className="editorial-input rounded-full px-4 py-3 text-sm cursor-pointer"
            >
              {CONTINENTS.map((c) => (
                <option key={c} value={c} className="bg-surface-card text-ink">
                  {t(`home.continents.${c}`)}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort tours"
              value={sortBy}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="editorial-input rounded-full px-4 py-3 text-sm cursor-pointer"
            >
              <option value="" className="bg-surface-card text-ink">{t('tours.sort.default')}</option>
              <option value="price-low" className="bg-surface-card text-ink">{t('tours.sort.priceLow')}</option>
              <option value="price-high" className="bg-surface-card text-ink">{t('tours.sort.priceHigh')}</option>
              <option value="rating" className="bg-surface-card text-ink">{t('tours.sort.rating')}</option>
              <option value="popular" className="bg-surface-card text-ink">{t('tours.sort.popular')}</option>
            </select>
          </div>
        </div>

        {/* Category Pills, Free Cancellation Chip & Price Slider */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => updateParam('category', c, 'All')}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                category === c ? 'btn-premium' : 'editorial-pill'
              }`}
            >
              {t(`tours.categories.${c}`)}
            </button>
          ))}

          <button
            type="button"
            aria-pressed={freeCancelOnly}
            onClick={() => updateParam('freeCancel', freeCancelOnly ? '' : '1')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
              freeCancelOnly
                ? 'bg-secondary text-[#FBF9F4] border-secondary shadow-sm'
                : 'bg-secondary-soft text-secondary border-secondary/20 hover:border-secondary/50'
            }`}
          >
            <FiShield className="w-3.5 h-3.5" />
            <span>{t('crs.freeCancellation')}</span>
          </button>

          <div className="flex items-center gap-3 ms-auto editorial-pill px-4 py-2 rounded-full">
            <span className="text-xs text-ink-muted">
              {t('search.maxPrice')}: <strong className="text-brand">{formatPrice(maxPrice)}</strong>
            </span>
            <input
              type="range"
              min="500"
              max="8000"
              step="100"
              value={maxPrice}
              onChange={(e) => updateParam('maxPrice', Number(e.target.value) < 8000 ? e.target.value : '')}
              className="w-32 accent-brand"
            />
          </div>
        </div>

        <p className="text-sm text-ink-muted mb-6">
          {t('tours.showing')}{' '}
          <span className="text-ink font-semibold">
            {viewMode === 'map' ? filteredTours.length : paginatedTours.length}
          </span>{' '}
          {t('tours.of')} <span className="text-ink font-semibold">{filteredTours.length}</span>{' '}
          {t('tours.toursLabel')}
        </p>

        {toursLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <CardSkeleton key={n} />
            ))}
          </div>
        ) : viewMode === 'map' ? (
          <Suspense
            fallback={
              <div className="editorial-card rounded-3xl h-[600px] flex items-center justify-center text-sm text-ink-muted">
                {t('common.loadingDestinations')}
              </div>
            }
          >
            <ToursMapView tours={filteredTours} />
          </Suspense>
        ) : paginatedTours.length > 0 ? (
          <>
            <div
              className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 transition-opacity duration-150 ${
                isFiltering ? 'opacity-75' : 'opacity-100'
              }`}
            >
              {paginatedTours.map((tour, i) => (
                <TourCard
                  key={tour.id}
                  tour={tour}
                  index={i}
                  isSignedIn={isSignedIn}
                  wishlisted={wishlistSet.has(tour.id)}
                  compared={compareSet.has(tour.id)}
                  onToggleWishlist={toggleWishlist}
                  onToggleCompare={handleToggleCompare}
                  formatPrice={formatPrice}
                  t={t}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav aria-label="Tours pagination" className="flex flex-wrap items-center justify-center gap-2 mt-12">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(Math.max(1, safePage - 1))}
                  className="px-5 py-2 rounded-full editorial-pill text-sm disabled:opacity-40 cursor-pointer"
                >
                  {t('tours.prev')}
                </button>

                <div className="flex items-center gap-1.5">
                  {pageNumbers.map((pageNum, idx) => {
                    const prevNum = pageNumbers[idx - 1];
                    const showGap = prevNum && pageNum - prevNum > 1;
                    return (
                      <span key={pageNum} className="inline-flex items-center gap-1.5">
                        {showGap && <span className="px-1 text-xs text-ink-muted">...</span>}
                        <button
                          type="button"
                          aria-current={pageNum === safePage ? 'page' : undefined}
                          onClick={() => goToPage(pageNum)}
                          className={`w-9 h-9 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                            pageNum === safePage ? 'btn-premium' : 'editorial-pill'
                          }`}
                        >
                          {pageNum}
                        </button>
                      </span>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
                  className="px-5 py-2 rounded-full editorial-pill text-sm disabled:opacity-40 cursor-pointer"
                >
                  {t('tours.next')}
                </button>
              </nav>
            )}
          </>
        ) : (
          <div className="text-center py-20 editorial-card rounded-3xl space-y-4">
            <div className="text-5xl">🔍</div>
            <h3 className="text-2xl font-display font-bold text-ink">{t('tours.noFound')}</h3>
            <p className="text-ink-muted">{t('tours.tryAdjust')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-6 py-3 rounded-full editorial-pill font-semibold text-sm cursor-pointer"
              >
                {t('tours.clearFilters')}
              </button>
              {userRole === 'admin' && tours.length === 0 && (
                <Link to="/admin" className="px-6 py-3 rounded-full btn-premium font-semibold text-sm">
                  {t('home.addFirstTour')}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Comparison Bar + Side-by-Side Comparison Modal */}
      <CompareDrawer
        selectedTours={selectedCompareTours}
        isOpen={compareOpen}
        onOpen={() => setCompareOpen(true)}
        onClose={() => setCompareOpen(false)}
        onRemove={handleRemoveCompare}
        onClear={handleClearCompare}
      />
    </div>
  );
}
