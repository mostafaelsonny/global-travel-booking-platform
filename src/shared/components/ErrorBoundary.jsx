import { Component } from 'react';
import { useI18nStore } from '@core/i18n/useI18nStore';

class ErrorBoundaryInner extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught error:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      const { t } = this.props;
      return (
        <div className="min-h-screen bg-surface text-ink flex items-center justify-center px-4">
          <div className="editorial-card rounded-3xl p-8 max-w-md text-center space-y-4">
            <div className="text-5xl">⚠️</div>
            <h1 className="text-2xl font-display font-bold text-ink">{t('errorBoundary.title')}</h1>
            <p className="text-ink-muted text-sm">{t('errorBoundary.subtitle')}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-premium px-6 py-3 rounded-full font-semibold cursor-pointer"
            >
              {t('errorBoundary.reload')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function ErrorBoundary({ children }) {
  const t = useI18nStore((s) => s.t);
  return <ErrorBoundaryInner t={t}>{children}</ErrorBoundaryInner>;
}
