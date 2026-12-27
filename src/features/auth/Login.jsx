import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMail, FiLock, FiEye, FiEyeOff, FiX } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import { MdFlight } from 'react-icons/md';
import toast from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const { login, googleSignIn, resetPassword } = useAuthStore();
  const t = useI18nStore((s) => s.t);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success(t('auth.welcomeToast'));
      navigate(from, { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      const signedInUser = await googleSignIn();
      if (!signedInUser) return;
      toast.success(t('auth.welcomeToast'));
      navigate(from, { replace: true });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetLoading(true);
    try {
      await resetPassword(resetEmail.trim());
      toast.success(t('auth.resetSent'));
      setShowReset(false);
      setResetEmail('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 pt-24 pb-12 bg-surface">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-md">
        <div className="editorial-card rounded-3xl p-8">
          <div className="text-center mb-8">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-brand text-brand-fg flex items-center justify-center shadow-sm">
              <MdFlight className="text-2xl rotate-45" />
            </div>
            <h1 className="text-2xl font-display font-bold text-ink">{t('auth.welcomeBack')}</h1>
            <p className="text-ink-muted text-sm mt-1">{t('auth.signInSubtitle')}</p>
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-3 py-3 rounded-xl editorial-pill font-medium transition-all mb-6 cursor-pointer"
          >
            <FcGoogle className="text-xl" /> {t('auth.googleBtn')}
          </button>

          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 h-px bg-line" />
            <span className="text-xs text-ink-muted">{t('auth.or')}</span>
            <div className="flex-1 h-px bg-line" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <FiMail className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder={t('auth.email')}
                className="w-full editorial-input rounded-xl ps-12 pe-4 py-3 text-sm"
              />
            </div>

            <div className="relative">
              <FiLock className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder={t('auth.password')}
                className="w-full editorial-input rounded-xl ps-12 pe-12 py-3 text-sm"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShowPass((s) => !s)}
                className="absolute end-4 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                {showPass ? <FiEyeOff /> : <FiEye />}
              </button>
            </div>

            <div className="text-end">
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email);
                  setShowReset(true);
                }}
                className="text-xs text-brand font-medium hover:underline cursor-pointer"
              >
                {t('auth.forgotPassword')}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-premium py-3 rounded-full font-semibold disabled:opacity-50 cursor-pointer"
            >
              {loading ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>

          <p className="text-center text-sm text-ink-muted mt-6">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="text-brand hover:underline font-semibold">
              {t('auth.signUp')}
            </Link>
          </p>
        </div>
      </motion.div>

      <AnimatePresence>
        {showReset && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowReset(false)}
          >
            <motion.form
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleReset}
              className="editorial-card rounded-3xl p-7 w-full max-w-md space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-display font-bold text-ink">{t('auth.resetTitle')}</h2>
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="text-ink-muted hover:text-ink cursor-pointer"
                >
                  <FiX />
                </button>
              </div>
              <p className="text-sm text-ink-muted">{t('auth.resetSubtitle')}</p>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder={t('auth.email')}
                className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
              />
              <button
                type="submit"
                disabled={resetLoading}
                className="w-full btn-premium py-3 rounded-full font-semibold disabled:opacity-50 cursor-pointer"
              >
                {resetLoading ? t('common.loading') : t('auth.sendReset')}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
