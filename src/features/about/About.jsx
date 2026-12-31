import { motion } from 'framer-motion';
import { FiGlobe, FiHeart, FiTarget, FiTrendingUp } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const VALUE_ICONS = [FiHeart, FiTarget, FiGlobe, FiTrendingUp];

export default function About() {
  const { countries, tours, reviews } = useDestinationStore();
  const t = useI18nStore((s) => s.t);

  const values = t('about.values');
  const pillars = t('about.pillars');

  const liveStats = [
    { id: 'countries', n: countries.length || '195+', l: t('home.stats.countries') },
    { id: 'tours', n: tours.length, l: t('home.stats.tours') },
    { id: 'seats', n: tours.reduce((s, item) => s + (Number(item.seatsLeft) || 0), 0), l: t('home.stats.seats') },
    { id: 'reviews', n: reviews.length, l: t('home.stats.reviews') },
  ];

  return (
    <div className="min-h-screen pt-24 pb-20">
      {/* Header Band */}
      <div className="py-20 px-4 bg-surface-alt border-b border-line">
        <div className="max-w-4xl mx-auto text-center">
          <AnimatedSection>
            <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
              {t('about.badge')}
            </span>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-ink mt-3 mb-6">
              {t('about.title')}{' '}
              <span className="italic font-medium text-gradient">
                {t('brand.name')} {t('brand.suffix')}
              </span>
            </h1>
            <p className="text-ink-secondary text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              {t('about.subtitle')}
            </p>
          </AnimatedSection>
        </div>
      </div>

      {/* Values */}
      <div className="max-w-6xl mx-auto px-4 py-20">
        <AnimatedSection className="text-center mb-12">
          <h2 className="text-3xl font-display font-bold text-ink">
            {t('about.valuesTitle')}{' '}
            <span className="italic font-medium text-gradient">{t('about.valuesHighlight')}</span>
          </h2>
        </AnimatedSection>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.isArray(values) &&
            values.map((v, i) => {
              const Icon = VALUE_ICONS[i % VALUE_ICONS.length];
              return (
                <AnimatedSection key={i} delay={i * 0.06} variant="scale">
                  <div className="editorial-card rounded-2xl p-6 text-center h-full">
                    <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-brand-soft flex items-center justify-center">
                      <Icon className="w-6 h-6 text-brand" />
                    </div>
                    <h3 className="text-lg font-display font-bold text-ink mb-2">{v.title}</h3>
                    <p className="text-sm text-ink-muted leading-relaxed">{v.desc}</p>
                  </div>
                </AnimatedSection>
              );
            })}
        </div>
      </div>

      {/* Live Stats Band */}
      <div className="bg-surface-alt border-y border-line py-16 px-4">
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {liveStats.map((s, i) => (
            <AnimatedSection key={s.id} delay={i * 0.06}>
              <div className="text-3xl font-display font-bold text-brand">{s.n}</div>
              <div className="text-xs uppercase tracking-wider text-ink-muted mt-1">{s.l}</div>
            </AnimatedSection>
          ))}
        </div>
      </div>

      {/* Architecture Pillars */}
      <div className="max-w-6xl mx-auto px-4 py-20">
        <AnimatedSection className="text-center mb-12">
          <h2 className="text-3xl font-display font-bold text-ink">
            {t('about.teamTitle')}{' '}
            <span className="italic font-medium text-gradient">{t('about.teamHighlight')}</span>
          </h2>
        </AnimatedSection>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.isArray(pillars) &&
            pillars.map((m, i) => (
              <AnimatedSection key={m.name} delay={i * 0.06}>
                <motion.div whileHover={{ y: -4 }} className="editorial-card rounded-2xl p-6 text-center h-full">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full avatar-editorial flex items-center justify-center text-lg font-bold">
                    {m.avatar}
                  </div>
                  <h3 className="text-lg font-display font-bold text-ink">{m.name}</h3>
                  <p className="text-brand text-xs uppercase tracking-wider font-semibold mt-1 mb-2">
                    {m.role}
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">{m.bio}</p>
                </motion.div>
              </AnimatedSection>
            ))}
        </div>
      </div>
    </div>
  );
}
