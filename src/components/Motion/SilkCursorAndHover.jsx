import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audioEngine } from '../../audio/audioEngine';

/**
 * Bang AI High-Performance Orange-Wave Particle Cursor & Magnetic Hover Layer.
 * Zero shadowBlur, zero mix-blend-mode framebuffer readbacks, zero forced layout reflows
 * on raw pointermove, zero-GC pooled ember particles, and automatic idle RAF sleep.
 */
const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  '[role="button"]',
  'summary',
  '.landing-spotlight-card',
  '.admin-btn:not(:disabled)'
].join(',');

const MAGNETIC_SELECTOR = [
  '.landing-btn-primary',
  '.btn-zapier-primary',
  '.btn-zapier-outline',
  '.btn-outline',
  'nav button:not([aria-haspopup])',
  '.marquee-container button'
].join(',');

const TEXT_INPUT_SELECTOR = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select, [contenteditable="true"]';

function resolveContextLabel(target) {
  if (!target || typeof target.closest !== 'function') return '';
  const explicit = target.closest('[data-cursor-label]');
  if (explicit) return explicit.getAttribute('data-cursor-label') || '';
  if (target.closest('#hero canvas')) return 'CYCLE';
  if (target.closest('#showcase .landing-spotlight-card')) return 'VIEW';
  if (target.closest('video')) return 'WATCH';
  return '';
}

export default function SilkCursorAndHover({ enabled = true }) {
  const [finePointer, setFinePointer] = useState(false);
  const [cursorLabel, setCursorLabel] = useState('');

  const dotRef = useRef(null);
  const lensRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.matchMedia) {
      document.documentElement.classList.remove('bang-silk-pointer');
      return;
    }

    const mqPointer = window.matchMedia('(pointer: fine) and (hover: hover)');
    const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      const active = Boolean(enabled && mqPointer.matches && !mqReduced.matches);
      setFinePointer(active);
      document.documentElement.classList.toggle('bang-silk-pointer', active);
    };

    evaluate();
    mqPointer.addEventListener?.('change', evaluate);
    mqReduced.addEventListener?.('change', evaluate);

    return () => {
      mqPointer.removeEventListener?.('change', evaluate);
      mqReduced.removeEventListener?.('change', evaluate);
      document.documentElement.classList.remove('bang-silk-pointer');
    };
  }, [enabled]);

  useEffect(() => {
    if (!finePointer || typeof window === 'undefined') return;

    const dotEl = dotRef.current;
    const lensEl = lensRef.current;
    const canvas = canvasRef.current;
    // Standard alpha-composited 1x DPR 2D canvas (avoids Chromium/Brave Windows DWM desynchronized black-overlay bug)
    const ctx = canvas ? canvas.getContext('2d', { alpha: true }) : null;
    if (canvas) canvas.style.opacity = '0';

    const isLowPower = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4;
    const TRAIL_LEN = isLowPower ? 12 : 16;
    const PARTICLE_POOL_SIZE = isLowPower ? 26 : 44;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resizeCanvas = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    const state = {
      tx: -200,
      ty: -200,
      lx: -200,
      ly: -200,
      prevLx: -200,
      prevLy: -200,
      visible: false,
      mode: 'default',
      label: '',
      down: false,
      idleFrames: 0,
      rafActive: false,
      spawnAcc: 0,
      magNeedsTick: false
    };

    const trail = Array.from({ length: TRAIL_LEN }, () => ({ x: -200, y: -200 }));

    // Zero-GC Circular Particle Pool
    const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0,
      hue: 0
    }));
    let particleCursor = 0;

    const spawnParticle = (x, y, vx, vy, size, hue = 0) => {
      const p = particles[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.life = 1;
      p.hue = hue;
    };

    let rafId = 0;
    let activeMagEl = null;
    let cachedMagRect = null;
    let magX = 0;
    let magY = 0;
    let magTx = 0;
    let magTy = 0;
    let sheenHost = null;
    let cachedSheenRect = null;
    let lastTarget = null;

    const releaseMagnetic = (el) => {
      if (!el) return;
      gsap.killTweensOf(el, 'x,y');
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.65,
        ease: 'elastic.out(1, 0.42)',
        overwrite: 'auto',
        clearProps: 'transform'
      });
    };

    const renderFrame = (timeMs) => {
      state.lx += (state.tx - state.lx) * 0.24;
      state.ly += (state.ty - state.ly) * 0.24;

      const vx = state.lx - state.prevLx;
      const vy = state.ly - state.prevLy;
      state.prevLx = state.lx;
      state.prevLy = state.ly;

      const speed = Math.hypot(vx, vy);

      // Update instant zero-lag core dot
      if (dotEl) {
        dotEl.style.transform = `translate3d(${state.tx.toFixed(1)}px, ${state.ty.toFixed(1)}px, 0)`;
        dotEl.style.opacity = state.visible && state.mode !== 'text' && !state.label ? '1' : '0';
      }

      // Smooth outer cursor halo / pill (pure GPU transform only, no blend/blur readbacks)
      if (lensEl) {
        const stretch = state.label ? 0 : Math.min(speed * 0.032, 0.32);
        const sx = state.down ? 0.78 : (1 + stretch);
        const sy = state.down ? 0.78 : (1 - stretch * 0.45);
        const ang = !state.label && speed > 0.8 ? (Math.atan2(vy, vx) * 180) / Math.PI : 0;
        lensEl.style.transform = `translate3d(${state.lx.toFixed(1)}px, ${state.ly.toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        lensEl.dataset.mode = state.mode;
        lensEl.dataset.hasLabel = state.label ? '1' : '0';
        lensEl.style.opacity = state.visible ? '1' : '0';
      }

      // Smooth throttled magnetic button pull (zero per-move layout reads!)
      if (activeMagEl && state.magNeedsTick) {
        magX += (magTx - magX) * 0.22;
        magY += (magTy - magY) * 0.22;
        activeMagEl.style.transform = `translate3d(${magX.toFixed(2)}px, ${magY.toFixed(2)}px, 0)`;
        if (Math.abs(magTx - magX) < 0.05 && Math.abs(magTy - magY) < 0.05) {
          state.magNeedsTick = false;
        }
      }

      // Advance wave spline points
      let px = state.tx;
      let py = state.ty;
      for (let i = 0; i < TRAIL_LEN; i++) {
        trail[i].x += (px - trail[i].x) * 0.48;
        trail[i].y += (py - trail[i].y) * 0.48;
        px = trail[i].x;
        py = trail[i].y;
      }

      // Drop luminous orange ember particles behind the wave while moving or hovering interactive items
      if (state.visible && state.mode !== 'text' && speed > 1.1) {
        const isHover = state.mode === 'hover';
        state.spawnAcc += isHover ? Math.min(speed * 0.28, 2.2) : Math.min(speed * 0.14, 1.1);
        while (state.spawnAcc >= 1) {
          state.spawnAcc -= 1;
          const tailIdx = isHover ? Math.floor(Math.random() * 5) + 1 : 2 + Math.floor(Math.random() * 4);
          const origin = trail[Math.min(tailIdx, TRAIL_LEN - 1)];
          spawnParticle(
            origin.x + (Math.random() - 0.5) * 6,
            origin.y + (Math.random() - 0.5) * 6,
            -vx * 0.08 + (Math.random() - 0.5) * 0.9,
            -vy * 0.05 + 0.35 + Math.random() * 0.75,
            isHover ? (2.2 + Math.random() * 2.0) : (1.5 + Math.random() * 1.5),
            Math.random() > 0.35 ? 0 : 1
          );
        }
      }

      // Fast Single-Clear 2-Pass Glowing Wave + Pooled Particles (ZERO shadowBlur!)
      let activeParticleCount = 0;
      if (ctx) {
        ctx.clearRect(0, 0, width, height);

        if (state.visible && state.mode !== 'text' && speed > 0.18) {
          const waveAmp = state.mode === 'hover' ? 2.6 : 1.5;
          const tSec = timeMs * 0.012;

          ctx.beginPath();
          ctx.moveTo(trail[0].x, trail[0].y);
          for (let i = 1; i < TRAIL_LEN - 1; i++) {
            const waveOffset = Math.sin(tSec - i * 0.55) * waveAmp * (i / TRAIL_LEN);
            const next = trail[i + 1];
            const mx = (trail[i].x + next.x) * 0.5;
            const my = (trail[i].y + next.y) * 0.5 + waveOffset;
            ctx.quadraticCurveTo(trail[i].x, trail[i].y + waveOffset, mx, my);
          }

          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          // Soft wide orange halo pass (replaces expensive shadowBlur!)
          ctx.strokeStyle = state.mode === 'hover' ? 'rgba(255, 79, 0, 0.24)' : 'rgba(255, 90, 31, 0.16)';
          ctx.lineWidth = state.mode === 'hover' ? 11 : 8;
          ctx.stroke();

          // Crisp radiant orange wave core
          ctx.strokeStyle = state.mode === 'hover' ? 'rgba(255, 110, 40, 0.88)' : 'rgba(255, 128, 56, 0.72)';
          ctx.lineWidth = state.mode === 'hover' ? 3.2 : 2.2;
          ctx.stroke();
        }

        // Render pooled ember drop particles
        for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
          const p = particles[i];
          if (!p.active) continue;
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.95;
          p.vy = p.vy * 0.96 + 0.035; // soft feather gravity drop behind wave
          p.life -= 0.036;
          if (p.life <= 0.02) {
            p.active = false;
            continue;
          }
          activeParticleCount++;
          const r = p.size * p.life;
          // Soft outer amber halo
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
          ctx.fillStyle = p.hue === 0
            ? `rgba(255, 79, 0, ${(p.life * 0.22).toFixed(3)})`
            : `rgba(251, 191, 36, ${(p.life * 0.24).toFixed(3)})`;
          ctx.fill();
          // Crisp hot core
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = p.hue === 0
            ? `rgba(255, 118, 48, ${(p.life * 0.92).toFixed(3)})`
            : `rgba(255, 210, 102, ${(p.life * 0.9).toFixed(3)})`;
          ctx.fill();
        }
      }

      if (speed < 0.05 && Math.hypot(state.tx - state.lx, state.ty - state.ly) < 0.2 && activeParticleCount === 0 && !state.magNeedsTick) {
        state.idleFrames += 1;
      } else {
        state.idleFrames = 0;
      }

      if (state.idleFrames > 16) {
        state.rafActive = false;
        if (ctx) ctx.clearRect(0, 0, width, height);
        if (canvas) canvas.style.opacity = '0';
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const wakeLoop = () => {
      state.idleFrames = 0;
      if (!state.rafActive) {
        if (canvas) canvas.style.opacity = '1';
        state.rafActive = true;
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const resolveMode = (target) => {
      if (!target || typeof target.closest !== 'function') return 'default';
      if (target.closest(TEXT_INPUT_SELECTOR)) return 'text';
      if (target.closest(INTERACTIVE_SELECTOR) || target.closest('#hero canvas, video')) return 'hover';
      return 'default';
    };

    const onPointerMove = (e) => {
      state.tx = e.clientX;
      state.ty = e.clientY;
      if (!state.visible) {
        state.lx = e.clientX;
        state.ly = e.clientY;
        state.prevLx = e.clientX;
        state.prevLy = e.clientY;
        for (let i = 0; i < TRAIL_LEN; i++) {
          trail[i].x = e.clientX;
          trail[i].y = e.clientY;
        }
        state.visible = true;
      }

      // Only run DOM selectors & getBoundingClientRect when hovered element changes (ZERO per-pixel reflow!)
      if (e.target !== lastTarget) {
        lastTarget = e.target;
        state.mode = resolveMode(e.target);

        const nextLabel = resolveContextLabel(e.target);
        if (nextLabel !== state.label) {
          state.label = nextLabel;
          setCursorLabel(nextLabel);
        }

        const nextMag = e.target?.closest?.(MAGNETIC_SELECTOR) || null;
        if (activeMagEl && activeMagEl !== nextMag) {
          releaseMagnetic(activeMagEl);
          activeMagEl = null;
          cachedMagRect = null;
          magX = 0;
          magY = 0;
          magTx = 0;
          magTy = 0;
        }
        if (nextMag) {
          const pos = window.getComputedStyle(nextMag).position;
          if (pos !== 'fixed' && pos !== 'sticky') {
            activeMagEl = nextMag;
            cachedMagRect = nextMag.getBoundingClientRect();
          }
        }

        const nextSheen = e.target?.closest?.('.landing-btn-primary, .btn-zapier-primary, .btn-glow') || null;
        if (nextSheen !== sheenHost) {
          sheenHost = nextSheen;
          cachedSheenRect = nextSheen ? nextSheen.getBoundingClientRect() : null;
        }
      }

      if (activeMagEl && cachedMagRect) {
        magTx = Math.max(-5, Math.min(5, (e.clientX - (cachedMagRect.left + cachedMagRect.width / 2)) * 0.14));
        magTy = Math.max(-4, Math.min(4, (e.clientY - (cachedMagRect.top + cachedMagRect.height / 2)) * 0.2));
        state.magNeedsTick = true;
      }

      if (sheenHost && cachedSheenRect) {
        sheenHost.style.setProperty('--silk-mx', `${Math.round(e.clientX - cachedSheenRect.left)}px`);
        sheenHost.style.setProperty('--silk-my', `${Math.round(e.clientY - cachedSheenRect.top)}px`);
      }

      wakeLoop();
    };

    const onScroll = () => {
      cachedMagRect = null;
      cachedSheenRect = null;
      lastTarget = null;
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      state.down = true;
      state.tx = e.clientX;
      state.ty = e.clientY;

      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35;
        const spd = 2.0 + Math.random() * 2.2;
        spawnParticle(e.clientX, e.clientY, Math.cos(a) * spd, Math.sin(a) * spd, 2.4 + Math.random() * 1.4, i % 2);
      }
      wakeLoop();

      const target = e.target;
      const interactive = target?.closest?.('a[href], button:not(:disabled), [role="button"], summary, input[type="checkbox"], input[type="radio"], .admin-btn:not(:disabled)');
      if (
        interactive &&
        !interactive.closest('[data-no-click-sfx="true"]') &&
        !target?.closest?.(TEXT_INPUT_SELECTOR) &&
        !target?.closest?.('input[type="range"]')
      ) {
        audioEngine.playSfx('click');
      }
    };

    const onPointerUp = () => {
      state.down = false;
      wakeLoop();
    };

    const onMouseOut = (e) => {
      if (!e.relatedTarget && !e.toElement) {
        state.visible = false;
        lastTarget = null;
        if (activeMagEl) {
          releaseMagnetic(activeMagEl);
          activeMagEl = null;
          cachedMagRect = null;
        }
        wakeLoop();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseout', onMouseOut, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mouseout', onMouseOut);
      if (activeMagEl) releaseMagnetic(activeMagEl);
    };
  }, [finePointer]);

  if (!finePointer) return null;

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" className="bang-fluid-canvas" />
      <div
        ref={lensRef}
        aria-hidden="true"
        className="bang-diff-lens"
        data-mode="default"
        data-has-label="0"
      >
        <div className="bang-diff-lens-body">
          {cursorLabel && <span className="bang-diff-lens-label">{cursorLabel}</span>}
        </div>
      </div>
      <div ref={dotRef} aria-hidden="true" className="bang-precision-dot" />
    </>
  );
}
