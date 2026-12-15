import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroAvatarDemo } from './components/HeroAvatarDemo';
import { HowItWorks } from './components/HowItWorks';
import { PersonalStories } from './components/PersonalStories';
import { CallExperience } from './components/CallExperience';
import { PricingSection } from './components/PricingSection';
import { CareAndTrust } from './components/CareAndTrust';
import { FaqSection } from './components/FaqSection';
import { ClosingCta } from './components/ClosingCta';
import { Footer } from './components/Footer';
import { SampleModal } from './components/SampleModal';
import { StickyPreserveBar } from './components/StickyPreserveBar';
import { LandingVariantProvider, type LandingVariantId } from './components/landingVariant';

export default function App() {
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('lasthope-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage access issues
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('lasthope-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [landingVariant, setLandingVariant] = useState<LandingVariantId>(() => {
    try {
      return localStorage.getItem('lasthope-landing-variant') === 'divine' ? 'divine' : 'loved';
    } catch {
      return 'loved';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('lasthope-landing-variant', landingVariant);
    } catch {
      // ignore
    }
  }, [landingVariant]);

  const [showStickyBar, setShowStickyBar] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowStickyBar(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <LandingVariantProvider variant={landingVariant}>
    <div className="min-h-screen bg-[var(--bg-canvas)] pb-16 text-[var(--ink-primary)] transition-colors duration-200">
      <Navbar
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenSample={() => setSampleModalOpen(true)}
        variant={landingVariant}
        onVariantChange={setLandingVariant}
      />
      <main>
        <HeroAvatarDemo onOpenSample={() => setSampleModalOpen(true)} />
        <HowItWorks />
        <PersonalStories />
        <CallExperience />
        <PricingSection onOpenSample={() => setSampleModalOpen(true)} />
        <CareAndTrust />
        <FaqSection />
        <ClosingCta onOpenSample={() => setSampleModalOpen(true)} />
      </main>
      <Footer onOpenSample={() => setSampleModalOpen(true)} />
      <SampleModal
        open={sampleModalOpen}
        onClose={() => setSampleModalOpen(false)}
      />
      <StickyPreserveBar
        visible={showStickyBar && !sampleModalOpen}
        onOpenSample={() => setSampleModalOpen(true)}
      />
    </div>
    </LandingVariantProvider>
  );
}
