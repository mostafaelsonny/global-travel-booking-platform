import HeroSection from './components/HeroSection';
import AdvancedSearch from './components/AdvancedSearch';
import PopularToursSection from './components/PopularToursSection';
import DestinationsSection from './components/DestinationsSection';
import StatsSection from './components/StatsSection';
import TestimonialsSection from './components/TestimonialsSection';
import CTASection from './components/CTASection';

export default function Home() {
  return (
    <div>
      <HeroSection />
      <AdvancedSearch />
      <PopularToursSection />
      <DestinationsSection />
      <StatsSection />
      <TestimonialsSection />
      <CTASection />
    </div>
  );
}
