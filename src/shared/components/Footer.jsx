import { Link } from 'react-router-dom';
import { MdFlight } from 'react-icons/md';
import { FiMail, FiPhone, FiMapPin } from 'react-icons/fi';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function Footer() {
  const t = useI18nStore((s) => s.t);

  const footerLinks = [
    {
      id: 'destinations',
      title: t('footer.destinations'),
      links: [
        { label: t('home.continents.Europe'), path: '/tours?continent=Europe' },
        { label: t('home.continents.Asia'), path: '/tours?continent=Asia' },
        { label: t('home.continents.Africa'), path: '/tours?continent=Africa' },
        { label: t('home.continents.Americas'), path: '/tours?continent=Americas' },
        { label: t('home.continents.Oceania'), path: '/tours?continent=Oceania' },
      ],
    },
    {
      id: 'company',
      title: t('footer.company'),
      links: [
        { label: t('nav.about'), path: '/about' },
        { label: t('nav.contact'), path: '/contact' },
        { label: t('nav.gallery'), path: '/gallery' },
        { label: t('nav.tours'), path: '/tours' },
      ],
    },
    {
      id: 'account',
      title: t('footer.account'),
      links: [
        { label: t('nav.profile'), path: '/profile' },
        { label: t('nav.bookings'), path: '/bookings' },
        { label: t('nav.wishlist'), path: '/wishlist' },
        { label: t('nav.signIn'), path: '/login' },
      ],
    },
  ];

  return (
    <footer className="relative bg-surface-alt border-t border-line">
      <div className="h-px bg-gradient-to-r from-transparent via-brand/50 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12">
          {/* Brand */}
          <div className="lg:col-span-2">
            <Link to="/" className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-brand text-brand-fg flex items-center justify-center">
                <MdFlight className="text-xl rotate-45" />
              </div>
              <div>
                <span className="text-xl font-display font-bold text-ink">{t('brand.name')}</span>
                <span className="text-xl font-display italic font-medium text-brand ms-1">
                  {t('brand.suffix')}
                </span>
              </div>
            </Link>
            <p className="text-ink-muted text-sm leading-relaxed mb-6 max-w-sm">
              {t('footer.description')}
            </p>
            <div className="space-y-3">
              <a
                href="mailto:hello@sonnytravel.com"
                className="flex items-center gap-3 text-sm text-ink-secondary hover:text-brand transition-colors"
              >
                <FiMail className="w-4 h-4 text-brand" />
                <span>hello@sonnytravel.com</span>
              </a>
              <div className="flex items-center gap-3 text-sm text-ink-secondary">
                <FiPhone className="w-4 h-4 text-brand" />
                <span dir="ltr">+1 (555) 123-4567</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-ink-secondary">
                <FiMapPin className="w-4 h-4 text-brand" />
                <span>{t('contact.info.officeVal')}</span>
              </div>
            </div>
          </div>

          {/* Link Columns */}
          {footerLinks.map((col) => (
            <div key={col.id}>
              <h4 className="text-xs font-semibold text-ink uppercase tracking-[0.16em] mb-4">
                {col.title}
              </h4>
              <ul className="space-y-3">
                {col.links.map((link) => (
                  <li key={link.path}>
                    <Link
                      to={link.path}
                      className="text-sm text-ink-muted hover:text-brand transition-colors duration-200"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 pt-8 border-t border-line flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-ink-muted">
            © {new Date().getFullYear()} {t('brand.name')} {t('brand.suffix')}. {t('footer.rights')}
          </p>
          <p className="text-xs text-ink-faint">
            REST Countries · Open-Meteo · Frankfurter ECB · Wikimedia · OpenStreetMap
          </p>
        </div>
      </div>
    </footer>
  );
}
