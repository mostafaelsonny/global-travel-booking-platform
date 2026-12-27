import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiHeart, FiMapPin, FiTrash2 } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { CardSkeleton } from '@shared/components/Loading';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { getEffectiveUnitPrice } from '@core/utils/pricing';

export default function Wishlist() {
  const { userProfile, toggleWishlist } = useAuthStore();
  const { tours, toursLoading } = useDestinationStore();
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const t = useI18nStore((s) => s.t);

  const wishlistTours = useMemo(() => {
    if (!userProfile?.wishlist?.length) return [];
    return tours.filter((tour) => userProfile.wishlist.includes(tour.id));
  }, [userProfile, tours]);

  return (
    <div className="min-h-screen pt-28 pb-16 px-4">
      <div className="max-w-6xl mx-auto">
        <AnimatedSection>
          <h1 className="text-3xl md:text-4xl font-display font-bold text-ink mb-2">
            {t('profile.wishlistTitle')}
          </h1>
          <p className="text-ink-muted mb-8">
            {t('profile.savedCount', { count: wishlistTours.length })}
          </p>
        </AnimatedSection>

        {toursLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <CardSkeleton key={n} />
            ))}
          </div>
        ) : wishlistTours.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {wishlistTours.map((tour, i) => (
              <AnimatedSection key={tour.id} delay={i * 0.06}>
                <motion.div whileHover={{ y: -4 }} className="editorial-card rounded-2xl overflow-hidden group">
                  <Link to={`/tours/${tour.id}`}>
                    <div className="relative h-48 overflow-hidden bg-surface-subtle">
                      <SmartImage
                        src={tour.image}
                        alt={tour.title}
                        fallbackQuery={tour.city || tour.country || tour.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      />
                    </div>
                  </Link>
                  <div className="p-5">
                    <div className="text-xs uppercase tracking-wider text-ink-muted flex items-center gap-1 mb-1">
                      <FiMapPin className="w-3 h-3 text-brand" />
                      {tour.location}
                    </div>
                    <Link to={`/tours/${tour.id}`}>
                      <h3 className="text-lg font-display font-bold text-ink hover:text-brand transition-colors mb-3 truncate">
                        {tour.title}
                      </h3>
                    </Link>
                    <div className="flex items-center justify-between pt-3 border-t border-line">
                      <span className="text-xl font-bold text-brand">
                        {formatPrice(getEffectiveUnitPrice(tour))}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(tour.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 transition-colors cursor-pointer"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" /> {t('profile.remove')}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </AnimatedSection>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 editorial-card rounded-3xl">
            <FiHeart className="w-16 h-16 text-ink-faint mx-auto mb-4" />
            <h3 className="text-2xl font-display font-bold text-ink mb-2">{t('profile.noWishlist')}</h3>
            <p className="text-ink-muted mb-6">{t('profile.noWishlistSub')}</p>
            <Link to="/tours" className="btn-premium px-6 py-3 rounded-full font-semibold">
              {t('profile.browseTours')}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
