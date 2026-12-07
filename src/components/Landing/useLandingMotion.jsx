import React, { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

export function useThemeMode() {
  const [theme, setTheme] = useState(() => {
    if (typeof document === 'undefined') return 'dark';
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const target = document.documentElement;
    const sync = () => {
      const next = target.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      setTheme((prev) => (prev === next ? prev : next));
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(target, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  return theme;
}

/**
 * Mounts Lenis + GSAP ScrollTrigger exclusively for LandingPage and tears down
 * completely on unmount so internal dvh views (Dashboard/Studio/Admin) remain unaffected.
 */
export function useLandingLenisSync(onVelocity) {
  const reduced = usePrefersReducedMotion();
  const lenisRef = useRef(null);
  const velocityCbRef = useRef(onVelocity);
  velocityCbRef.current = onVelocity;

  useEffect(() => {
    if (typeof window === 'undefined' || reduced) return;
    // Preserve native compositor scrolling on touch devices and low-core PCs for maximum responsiveness
    const isTouchDevice = window.matchMedia?.('(pointer: coarse)')?.matches;
    const isLowPower = (navigator.hardwareConcurrency || 8) <= 4;
    if (isTouchDevice || isLowPower) return;

    const lenis = new Lenis({
      lerp: 0.12,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.2
    });
    lenisRef.current = lenis;

    const handleScroll = (e) => {
      ScrollTrigger.update();
      velocityCbRef.current?.(e.velocity || 0);
    };

    lenis.on('scroll', handleScroll);

    const tick = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const refreshId = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 180);

    return () => {
      clearTimeout(refreshId);
      gsap.ticker.remove(tick);
      lenis.off('scroll', handleScroll);
      lenis.destroy();
      lenisRef.current = null;
      ScrollTrigger.getAll().forEach((st) => st.kill());
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('lenis', 'lenis-smooth', 'lenis-scrolling');
      }
    };
  }, [reduced]);

  return lenisRef;
}

/**
 * Mouse-tracking spotlight & subtle 3D perspective card aligned to Awwwards hover cues.
 */
export function SpotlightCard({
  children,
  style = {},
  className = '',
  tilt = true,
  onClick,
  as: Tag = 'div',
  ...rest
}) {
  const cardRef = useRef(null);
  const reduced = usePrefersReducedMotion();

  const handleMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);
    if (tilt && !reduced && window.innerWidth >= 900) {
      const rx = (((y / rect.height) - 0.5) * -5.5).toFixed(2);
      const ry = (((x / rect.width) - 0.5) * 6.5).toFixed(2);
      el.style.transform = `perspective(960px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
    }
  };

  const handleLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = '';
  };

  return (
    <Tag
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`landing-spotlight-card ${className}`.trim()}
      style={style}
      {...rest}
    >
      {children}
    </Tag>
  );
}
