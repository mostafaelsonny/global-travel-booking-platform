import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function NotFound() {
  const t = useI18nStore((s) => s.t);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 pt-20">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="editorial-card rounded-3xl p-10 max-w-lg text-center space-y-5"
      >
        <div className="text-7xl font-display font-bold text-gradient">{t('notFound.code')}</div>
        <h1 className="text-2xl md:text-3xl font-display font-bold text-ink">{t('notFound.title')}</h1>
        <p className="text-ink-muted text-sm">{t('notFound.subtitle')}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/" className="btn-premium px-6 py-3 rounded-full font-semibold text-sm">
            {t('notFound.backHome')}
          </Link>
          <Link to="/tours" className="editorial-pill px-6 py-3 rounded-full font-medium text-sm">
            {t('notFound.exploreTours')}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
