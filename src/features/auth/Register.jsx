import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiMail, FiLock, FiUser, FiEye, FiEyeOff } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import { MdFlight } from 'react-icons/md';
import toast from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const { register, googleSignIn } = useAuthStore();
  const t = useI18nStore((s) => s.t);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error(t('auth.passwordTooShort'));
      return;
    }
    if (password !== confirmPassword) {
      toast.error(t('auth.passwordMismatch'));
      return;
    }
    setLoading(true);
    try {
      await register(email, password, name);
      toast.success(t('auth.createdToast'));
      navigate('/', { replace: true });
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
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.message);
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
            <h1 className="text-2xl font-display font-bold text-ink">{t('auth.createAccount')}</h1>
            <p className="text-ink-muted text-sm mt-1">{t('auth.registerSubtitle')}</p>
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
              <FiUser className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
                placeholder={t('auth.fullName')}
                className="w-full editorial-input rounded-xl ps-12 pe-4 py-3 text-sm"
              />
            </div>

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
                autoComplete="new-password"
                placeholder={t('auth.minChars')}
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

            <div className="relative">
              <FiLock className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                placeholder={t('auth.confirmPassword')}
                className="w-full editorial-input rounded-xl ps-12 pe-4 py-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-premium py-3 rounded-full font-semibold disabled:opacity-50 cursor-pointer"
            >
              {loading ? t('auth.creating') : t('auth.createAccount')}
            </button>
          </form>

          <p className="text-center text-sm text-ink-muted mt-6">
            {t('auth.hasAccount')}{' '}
            <Link to="/login" className="text-brand hover:underline font-semibold">
              {t('auth.signIn')}
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
