import React, { useRef } from 'react';
import { MotionConfig } from 'motion/react';
import Hero from '../components/Landing/Hero';
import MarqueeTicker from '../components/Landing/MarqueeTicker';
import PipelineScrollytelling from '../components/Landing/PipelineScrollytelling';
import InteractiveMiniStudio from '../components/Landing/InteractiveMiniStudio';
import Showcase from '../components/Landing/Showcase';
import PlatformShowcase from '../components/Landing/PlatformShowcase';
import ComparisonSection from '../components/Landing/ComparisonSection';
import Pricing from '../components/Landing/Pricing';
import FAQ from '../components/Landing/FAQ';
import CallToAction from '../components/Landing/CallToAction';
import Footer from '../components/Landing/Footer';
import { ScrollProgressBar } from '../components/Landing/ScrollReveal';
import { useLandingLenisSync } from '../components/Landing/useLandingMotion';

export default function LandingPage({
  onStartCreation,
  onSelectPreset,
  onOpenAuth,
  onNavigate,
  onNavigateToDashboard,
  onNavigateToLogin,
  onNavigateToRegister,
  onNavigateToPricing
}) {
  const velocityRef = useRef(0);
  useLandingLenisSync((v) => {
    velocityRef.current = v;
  });

  const handleAuth = (type = 'signup') => {
    if (onOpenAuth) {
      onOpenAuth(type);
    } else if (type === 'login' && onNavigateToLogin) {
      onNavigateToLogin();
    } else if (onNavigateToRegister) {
      onNavigateToRegister();
    } else if (onNavigate) {
      onNavigate(type === 'login' ? 'login' : 'register');
    }
  };

  const handleNav = (target) => {
    if (onNavigate) {
      onNavigate(target);
    } else if (target === 'dashboard' && onNavigateToDashboard) {
      onNavigateToDashboard();
    } else if (target === 'login' && onNavigateToLogin) {
      onNavigateToLogin();
    } else if (target === 'register' && onNavigateToRegister) {
      onNavigateToRegister();
    } else if (target === 'pricing' && onNavigateToPricing) {
      onNavigateToPricing();
    } else if (target) {
      window.location.hash = `#/${target}`;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="landing-shell">
        <ScrollProgressBar />

        {/* Chapter 1: 3D Neural Stage Hero + Live Interactive Storyboard */}
        <Hero
          onStartCreation={onStartCreation}
          onOpenDemoPreset={onSelectPreset}
        />

        {/* Chapter 2: Velocity-Reactive Dual Capability Marquee */}
        <MarqueeTicker velocityRef={velocityRef} />

        {/* Chapter 3 (#features): Pinned 3D Cinema Pipeline Scrubbing 42 Real Frames */}
        <PipelineScrollytelling />

        {/* Chapter 4: Zero-Login Design Studio Sandbox (Voices 0.5x-4x + Kinetic Captions + Music) */}
        <InteractiveMiniStudio />

        {/* Chapter 5 (#showcase): 7 Flagship Templates Deck + 4K Vision Face-Lock Arena */}
        <Showcase onSelectPreset={onSelectPreset} />

        {/* Chapter 6 & 7 (#platforms): Stock Studio/Fiesta + Cobe 3D Globe & API/MCP Hub */}
        <PlatformShowcase onSelectPreset={onSelectPreset} onNavigate={handleNav} />

        {/* Chapter 8: Trust Economy Pillars & Manual-Stack Comparison */}
        <ComparisonSection />

        {/* Chapter 9 (#pricing): Live Catalog Pricing (INR/USD/USDT + Permanent Top-Ups) */}
        <Pricing onSelectPlan={() => handleAuth('signup')} />

        {/* Chapter 10 (#faq): Interactive Accordion + Closing Launchpad + Footer */}
        <FAQ />
        <CallToAction onStartCreation={onStartCreation} />
        <Footer onNavigate={handleNav} />
      </div>
    </MotionConfig>
  );
}
