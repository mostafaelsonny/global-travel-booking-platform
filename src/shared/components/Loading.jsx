import { useI18nStore } from '@core/i18n/useI18nStore';

export function LoadingSpinner({ size = 'md' }) {
  const sizes = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-12 h-12' };
  return (
    <div className="flex items-center justify-center py-8">
      <div className={`${sizes[size]} border-2 border-brand/25 border-t-brand rounded-full animate-spin`} />
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-xl ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="editorial-card rounded-2xl overflow-hidden">
      <Skeleton className="h-56 rounded-none" />
      <div className="p-5 space-y-3">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex justify-between pt-2">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function PageLoader() {
  const t = useI18nStore((s) => s.t);
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="text-center">
        <div className="w-14 h-14 border-4 border-brand/25 border-t-brand rounded-full animate-spin mx-auto mb-4" />
        <p className="text-ink-muted text-sm animate-pulse">{t('common.loadingDestinations')}</p>
      </div>
    </div>
  );
}
