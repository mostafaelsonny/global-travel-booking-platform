import { useMemo } from 'react';
import { FiUsers, FiGlobe, FiMap, FiStar } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function StatsSection() {
  const { countries, tours, reviews } = useDestinationStore();
  const t = useI18nStore((s) => s.t);

  const stats = useMemo(() => {
    const totalSeats = tours.reduce((sum, item) => sum + (Number(item.seatsLeft) || 0), 0);
    const totalReviews =
      reviews.length > 0
        ? reviews.length
        : tours.reduce((sum, item) => sum + (Number(item.reviews) || 0), 0);

    return [
      { id: 'countries', label: t('home.stats.countries'), value: countries.length || '—', icon: FiGlobe },
      { id: 'tours', label: t('home.stats.tours'), value: tours.length, icon: FiMap },
      { id: 'seats', label: t('home.stats.seats'), value: totalSeats.toLocaleString(), icon: FiUsers },
      { id: 'reviews', label: t('home.stats.reviews'), value: totalReviews.toLocaleString(), icon: FiStar },
    ];
  }, [countries.length, tours, reviews.length, t]);

  return (
    <section className="py-20 px-4">
      <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <AnimatedSection key={stat.id} delay={i * 0.06} variant="scale">
              <div className="editorial-card rounded-2xl p-6 text-center">
                <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-brand-soft flex items-center justify-center">
                  <Icon className="w-5 h-5 text-brand" />
                </div>
                <div className="text-3xl font-display font-bold text-ink mb-1">{stat.value}</div>
                <div className="text-xs uppercase tracking-wider text-ink-muted font-medium">
                  {stat.label}
                </div>
              </div>
            </AnimatedSection>
          );
        })}
      </div>
    </section>
  );
}
