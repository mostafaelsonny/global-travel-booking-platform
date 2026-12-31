import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { PageLoader } from './Loading';

export function ProtectedRoute({ children }) {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const location = useLocation();

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

export function AdminRoute({ children }) {
  const user = useAuthStore((s) => s.user);
  const userProfile = useAuthStore((s) => s.userProfile);
  const loading = useAuthStore((s) => s.loading);
  const t = useI18nStore((s) => s.t);
  const location = useLocation();

  const isVerifiedAdmin = Boolean(
    !loading &&
      user &&
      userProfile &&
      userProfile.uid === user.uid &&
      userProfile.role === 'admin'
  );
  const isUnauthorizedUser = Boolean(!loading && user && !isVerifiedAdmin);

  useEffect(() => {
    if (isUnauthorizedUser) {
      toast.error(t('admin.accessDenied'), {
        id: 'admin-unauthorized',
      });
    }
  }, [isUnauthorizedUser, t]);

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!isVerifiedAdmin) {
    return <Navigate to="/" state={{ unauthorized: true, from: location }} replace />;
  }
  return children;
}

export function GuestRoute({ children }) {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);

  if (loading) return <PageLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}
