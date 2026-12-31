import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiMenu,
  FiX,
  FiUser,
  FiLogOut,
  FiHeart,
  FiCalendar,
  FiShield,
  FiGlobe,
  FiSun,
  FiMoon,
} from 'react-icons/fi';
import { MdFlight } from 'react-icons/md';
import { useAuthStore } from '@core/stores/authStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useThemeStore } from '@core/stores/themeStore';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpenPath, setMobileOpenPath] = useState(null);
  const [profileOpenPath, setProfileOpenPath] = useState(null);
  const profileRef = useRef(null);

  const { user, userProfile, logout } = useAuthStore();
  const { lang, toggleLang, t } = useI18nStore();
  const { currency, currencies, setCurrency } = useCurrencyStore();
  const { theme, toggleTheme } = useThemeStore();
  const location = useLocation();
  const navigate = useNavigate();

  const mobileOpen = mobileOpenPath === location.pathname;
  const profileOpen = profileOpenPath === location.pathname;
  const setMobileOpen = (open) => setMobileOpenPath(open ? location.pathname : null);
  const setProfileOpen = (open) => setProfileOpenPath(open ? location.pathname : null);

  // Over the full-bleed Hero photography at top of Home, render ivory chrome; otherwise editorial surface
  const isOverHero = location.pathname === '/' && !scrolled && !mobileOpen;

  const navLinks = [
    { path: '/', label: t('nav.home') },
    { path: '/tours', label: t('nav.tours') },
    { path: '/gallery', label: t('nav.gallery') },
    { path: '/about', label: t('nav.about') },
    { path: '/contact', label: t('nav.contact') },
  ];

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpenPath(null);
      }
    };
    if (profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const controlChipClass = isOverHero
    ? 'photo-glass hover:bg-white/20 text-[#FBF9F4]'
    : 'editorial-pill text-ink-secondary hover:text-ink';

  return (
    <motion.nav
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isOverHero ? 'bg-transparent border-b border-white/10' : 'editorial-nav'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20 gap-2">
          {/* Editorial Brand Mark */}
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-brand text-brand-fg flex items-center justify-center transform group-hover:rotate-6 transition-transform duration-300 shadow-sm">
              <MdFlight className="text-xl rotate-45" />
            </div>
            <div className="leading-none">
              <span
                className={`text-xl font-display font-bold tracking-tight ${
                  isOverHero ? 'text-[#FBF9F4]' : 'text-ink'
                }`}
              >
                {t('brand.name')}
              </span>
              <span className="text-xl font-display italic font-medium text-brand ms-1">
                {t('brand.suffix')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map(({ path, label }) => {
              const active = location.pathname === path;
              return (
                <Link
                  key={path}
                  to={path}
                  className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors duration-200 ${
                    isOverHero
                      ? active
                        ? 'text-[#FBF9F4]'
                        : 'text-white/75 hover:text-[#FBF9F4]'
                      : active
                      ? 'text-ink font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="activeNav"
                      className={`absolute inset-0 rounded-full ${
                        isOverHero ? 'bg-white/15' : 'bg-brand-soft'
                      }`}
                      transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </Link>
              );
            })}
          </div>

          {/* Right Controls & Auth */}
          <div className="hidden lg:flex items-center gap-2">
            {/* Live Currency Selector */}
            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={`rounded-full px-3 py-2 text-xs font-semibold focus:outline-none cursor-pointer ${controlChipClass}`}
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code} className="bg-surface-card text-ink">
                  {c.code} ({c.symbol.trim()})
                </option>
              ))}
            </select>

            {/* Bilingual EN / AR Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${controlChipClass}`}
            >
              <FiGlobe className="w-3.5 h-3.5 text-brand" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>

            {/* Creative Light / Dark Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={theme === 'dark' ? 'Light Editorial Theme' : 'Dark Espresso Theme'}
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-90 ${controlChipClass}`}
            >
              {theme === 'dark' ? (
                <FiSun className="w-4 h-4 text-gold" />
              ) : (
                <FiMoon className="w-4 h-4 text-brand" />
              )}
            </button>

            {user ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen(!profileOpen)}
                  aria-expanded={profileOpen}
                  aria-label="Account menu"
                  className={`flex items-center gap-2 ps-1.5 pe-3 py-1.5 rounded-full cursor-pointer ${controlChipClass}`}
                >
                  <div className="w-7 h-7 rounded-full avatar-editorial flex items-center justify-center text-xs font-bold">
                    {(userProfile?.name || user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold max-w-[100px] truncate">
                    {userProfile?.name || user.displayName || user.email?.split('@')[0]}
                  </span>
                </button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.96 }}
                      className="absolute end-0 mt-2 w-56 editorial-card rounded-2xl overflow-hidden"
                    >
                      <div className="p-4 border-b border-line">
                        <p className="text-sm font-semibold text-ink truncate">
                          {userProfile?.name || user.displayName || t('common.traveler')}
                        </p>
                        <p className="text-xs text-ink-muted truncate">{user.email}</p>
                      </div>
                      <div className="py-2">
                        <Link to="/profile" className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors">
                          <FiUser className="w-4 h-4 text-brand" /> {t('nav.profile')}
                        </Link>
                        <Link to="/bookings" className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors">
                          <FiCalendar className="w-4 h-4 text-brand" /> {t('nav.bookings')}
                        </Link>
                        <Link to="/wishlist" className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors">
                          <FiHeart className="w-4 h-4 text-brand" /> {t('nav.wishlist')}
                        </Link>
                        {userProfile?.role === 'admin' && (
                          <Link to="/admin" className="flex items-center gap-3 px-4 py-2.5 text-sm text-brand font-semibold hover:bg-brand-soft transition-colors">
                            <FiShield className="w-4 h-4" /> {t('nav.admin')}
                          </Link>
                        )}
                      </div>
                      <div className="border-t border-line">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-500/10 w-full transition-colors cursor-pointer"
                        >
                          <FiLogOut className="w-4 h-4" /> {t('nav.signOut')}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="flex items-center gap-2 ms-1">
                <Link
                  to="/login"
                  className={`px-4 py-2 text-sm font-medium transition-colors ${
                    isOverHero ? 'text-white/90 hover:text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {t('nav.signIn')}
                </Link>
                <Link
                  to="/register"
                  className="btn-premium px-5 py-2.5 text-sm font-semibold rounded-full"
                >
                  {t('nav.getStarted')}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`w-9 h-9 rounded-full flex items-center justify-center ${controlChipClass}`}
            >
              {theme === 'dark' ? <FiSun className="w-4 h-4 text-gold" /> : <FiMoon className="w-4 h-4 text-brand" />}
            </button>
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className={`px-3 py-2 rounded-full text-xs font-semibold ${controlChipClass}`}
            >
              {lang === 'en' ? 'عربي' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
              className={`p-2 rounded-xl transition-colors ${
                isOverHero ? 'text-white hover:bg-white/10' : 'text-ink hover:bg-surface-subtle'
              }`}
            >
              {mobileOpen ? <FiX className="w-6 h-6" /> : <FiMenu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:hidden editorial-nav overflow-hidden border-t border-line"
          >
            <div className="px-4 py-5 space-y-1">
              <div className="pb-3 mb-2 border-b border-line flex items-center justify-between">
                <span className="text-xs font-medium text-ink-muted">{t('nav.currency')}</span>
                <select
                  aria-label="Mobile currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="editorial-input rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code} className="bg-surface-card text-ink">
                      {c.code} ({c.symbol.trim()})
                    </option>
                  ))}
                </select>
              </div>

              {navLinks.map(({ path, label }) => (
                <Link
                  key={path}
                  to={path}
                  className={`block px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    location.pathname === path
                      ? 'bg-brand-soft text-brand font-semibold'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  {label}
                </Link>
              ))}

              <div className="pt-4 border-t border-line mt-4">
                {user ? (
                  <>
                    <Link to="/profile" className="block px-4 py-3 rounded-xl text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle">{t('nav.profile')}</Link>
                    <Link to="/bookings" className="block px-4 py-3 rounded-xl text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle">{t('nav.bookings')}</Link>
                    <Link to="/wishlist" className="block px-4 py-3 rounded-xl text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle">{t('nav.wishlist')}</Link>
                    {userProfile?.role === 'admin' && (
                      <Link to="/admin" className="block px-4 py-3 rounded-xl text-sm text-brand font-semibold hover:bg-brand-soft">{t('nav.admin')}</Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="block w-full text-start px-4 py-3 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-500/10"
                    >
                      {t('nav.signOut')}
                    </button>
                  </>
                ) : (
                  <div className="flex gap-2">
                    <Link to="/login" className="flex-1 px-4 py-3 text-center rounded-xl text-sm font-medium editorial-pill">{t('nav.signIn')}</Link>
                    <Link to="/register" className="flex-1 px-4 py-3 text-center rounded-xl text-sm font-semibold btn-premium">{t('nav.getStarted')}</Link>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}
