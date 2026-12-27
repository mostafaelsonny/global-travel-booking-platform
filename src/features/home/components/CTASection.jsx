import { Link } from 'react-router-dom';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function CTASection() {
  const t = useI18nStore((s) => s.t);

  return (
    <section className="py-24 px-4">
      <div className="max-w-5xl mx-auto">
        <AnimatedSection variant="scale">
          <div className="relative rounded-3xl overflow-hidden min-h-[380px] shadow-xl">
            <SmartImage
              src=""
              fallbackQuery="Santorini"
              alt="Mediterranean coast"
              className="w-full h-[380px] object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1E2E2B]/92 via-[#2B1D16]/82 to-[#8C3B22]/75" />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <h2 className="text-3xl md:text-5xl font-display font-bold text-[#FBF9F4] mb-4">
                {t('home.ctaTitle')}
              </h2>
              <p className="text-base md:text-lg text-[#F4EFE6]/85 max-w-xl mb-8">
                {t('home.ctaSubtitle')}
              </p>
              <Link
                to="/tours"
                className="px-8 py-4 rounded-full bg-[#FBF9F4] text-[#181613] font-bold text-base hover:bg-[#EFEAE0] transition-colors shadow-xl"
              >
                {t('home.ctaButton')}
              </Link>
            </div>
          </div>
        </AnimatedSection>
      </div>
    </section>
  );
}
