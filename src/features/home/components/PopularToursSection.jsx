import { useMemo, useCallback, memo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiMapPin, FiStar, FiHeart, FiArrowRight } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import TiltCard from '@shared/components/TiltCard';
import SmartImage from '@shared/components/SmartImage';
import { CardSkeleton } from '@shared/components/Loading';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useAuthStore } from '@core/stores/authStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { getDiscountPercent, getEffectiveUnitPrice } from '@core/utils/pricing';

const PopularTourCard = memo(function PopularTourCard({
  tour,
  index,
  isSignedIn,
  wishlisted,
  onNavigate,
  onToggleWishlist,
  formatPrice,
  t,
}) {
  const discountPct = getDiscountPercent(tour);
  const unitPrice = getEffectiveUnitPrice(tour);
  const soldOut = Number(tour.seatsLeft) <= 0;

  return (
    <AnimatedSection delay={index * 0.06} variant="fadeUp" className="content-auto">
      <TiltCard intensity={6} glare={false}>
        <div
          className="editorial-card rounded-2xl overflow-hidden group cursor-pointer h-full flex flex-col"
          onClick={() => onNavigate(tour.id)}
        >
          <div className="relative h-64 overflow-hidden bg-surface-subtle">
            <SmartImage
              src={tour.image}
              alt={tour.title}
              fallbackQuery={tour.city || tour.country || tour.title}
              size="card"
              className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/70 via-transparent to-transparent" />

            <div className="absolute top-4 start-4 flex flex-wrap gap-2">
              {discountPct > 0 && (
                <span className="px-3 py-1 rounded-full bg-[#B8502C] text-[#FBF9F4] text-xs font-bold tracking-wide">
                  {discountPct}% {t('tours.off')}
                </span>
              )}
              {soldOut ? (
                <span className="px-3 py-1 rounded-full bg-[#141210]/90 text-red-300 text-xs font-bold">
                  {t('tours.soldOut')}
                </span>
              ) : (
                Number(tour.seatsLeft) <= 5 && (
                  <span className="px-3 py-1 rounded-full bg-[#B58435] text-[#FBF9F4] text-xs font-bold">
                    {t('tours.onlyLeft', { n: tour.seatsLeft })}
                  </span>
                )
              )}
            </div>

            {isSignedIn && (
              <button
                type="button"
                aria-label="Toggle wishlist"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWishlist(tour.id);
                }}
                className="absolute top-4 end-4 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
              >
                <FiHeart
                  className={`w-4 h-4 ${
                    wishlisted ? 'fill-[#E05D44] text-[#E05D44]' : 'text-[#FBF9F4]'
                  }`}
                />
              </button>
            )}

            {tour.category && (
              <span className="absolute bottom-4 start-4 px-3 py-1 rounded-full photo-glass text-[11px] uppercase tracking-wider font-semibold">
                {t(`tours.categories.${tour.category}`) || tour.category}
              </span>
            )}
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-ink-muted text-xs uppercase tracking-wider font-medium mb-2">
                <FiMapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="truncate">{tour.location}</span>
              </div>
              <h3 className="text-xl font-display font-bold text-ink group-hover:text-brand transition-colors mb-2">
                {tour.title}
              </h3>
              <p className="text-sm text-ink-secondary line-clamp-2 mb-5 leading-relaxed">
                {tour.description}
              </p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-line">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <FiStar className="w-3.5 h-3.5 text-gold fill-gold" />
                  <span className="text-xs font-bold text-ink">{tour.rating || '5.0'}</span>
                  <span className="text-xs text-ink-muted">({tour.reviews || 0})</span>
                </div>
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
              </div>
              <span className="px-4 py-2 rounded-full btn-premium text-xs font-semibold">
                {t('tours.bookNow')}
              </span>
            </div>
          </div>
        </div>
      </TiltCard>
    </AnimatedSection>
  );
});

export default function PopularToursSection() {
  const featuredTours = useDestinationStore((s) => s.featuredTours);
  const toursLoading = useDestinationStore((s) => s.toursLoading);
  const toursError = useDestinationStore((s) => s.toursError);

  const user = useAuthStore((s) => s.user);
  const userRole = useAuthStore((s) => s.userProfile?.role);
  const wishlist = useAuthStore((s) => s.userProfile?.wishlist);
  const toggleWishlist = useAuthStore((s) => s.toggleWishlist);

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

  const navigate = useNavigate();

  const displayed = useMemo(() => featuredTours.slice(0, 6), [featuredTours]);
  const wishlistSet = useMemo(() => new Set(wishlist || []), [wishlist]);
  const isSignedIn = Boolean(user);

  const handleNavigate = useCallback(
    (tourId) => {
      navigate(`/tours/${tourId}`);
    },
    [navigate]
  );

  return (
    <section className="py-24 px-4">
      <div className="max-w-7xl mx-auto">
        <AnimatedSection className="text-center mb-16">
          <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
            {t('home.mostPopular')}
          </span>
          <h2 className="text-4xl md:text-5xl font-display font-bold text-ink mt-3 mb-4">
            {t('home.featuredTours')}{' '}
            <span className="italic font-medium text-gradient">{t('home.toursWord')}</span>
          </h2>
          <p className="text-ink-muted text-base md:text-lg max-w-2xl mx-auto">
            {t('home.featuredSubtitle')}
          </p>
        </AnimatedSection>

        {toursError && (
          <div className="mb-8 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-sm text-center">
            <strong>Firestore Error:</strong> {toursError}
          </div>
        )}

        {toursLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <CardSkeleton key={n} />
            ))}
          </div>
        ) : displayed.length === 0 ? (
          <div className="editorial-card rounded-3xl p-12 text-center">
            <p className="text-ink-secondary text-lg mb-4">{t('home.noToursYet')}</p>
            {userRole === 'admin' && (
              <Link to="/admin" className="btn-premium px-6 py-3 rounded-full font-semibold inline-block">
                {t('home.addFirstTour')}
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {displayed.map((tour, index) => (
              <PopularTourCard
                key={tour.id}
                tour={tour}
                index={index}
                isSignedIn={isSignedIn}
                wishlisted={wishlistSet.has(tour.id)}
                onNavigate={handleNavigate}
                onToggleWishlist={toggleWishlist}
                formatPrice={formatPrice}
                t={t}
              />
            ))}
          </div>
        )}

        <AnimatedSection className="text-center mt-14">
          <Link
            to="/tours"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-full editorial-pill font-semibold text-sm group"
          >
            {t('home.viewAllTours')}
            <FiArrowRight className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </AnimatedSection>
      </div>
    </section>
  );
}
