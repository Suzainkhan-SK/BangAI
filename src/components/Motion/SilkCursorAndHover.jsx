import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audioEngine } from '../../audio/audioEngine';

/**
 * Bang AI Awwwards Cursor, Fluid Silk Ribbon & GSAP Magnetic Hover Suite.
 * Isolated cleanly behind (pointer: fine) + prefers-reduced-motion checks so
 * touch devices never show cursors and every visual/audio mode can be adjusted
 * or reverted cleanly in one mount.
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
    const ctx = canvas ? canvas.getContext('2d') : null;

    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resizeCanvas = () => {
      if (!canvas) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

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
      rafActive: false
    };

    const TRAIL_LEN = 18;
    const trail = Array.from({ length: TRAIL_LEN }, () => ({ x: -200, y: -200 }));
    const sparks = [];
    let rafId = 0;
    let activeMagEl = null;
    let lastInteractiveEl = null;

    const renderFrame = () => {
      // Smooth elastic lens chase
      state.lx += (state.tx - state.lx) * 0.19;
      state.ly += (state.ty - state.ly) * 0.19;

      const vx = state.lx - state.prevLx;
      const vy = state.ly - state.prevLy;
      state.prevLx = state.lx;
      state.prevLy = state.ly;

      const speed = Math.hypot(vx, vy);
      const angle = (Math.atan2(vy, vx) * 180) / Math.PI;
      const stretch = Math.min(speed * 0.045, 0.42);

      // Update precision dot cleanly (hidden cleanly when displaying CYCLE/VIEW pill or typing text)
      if (dotEl) {
        dotEl.style.transform = `translate3d(${state.tx.toFixed(1)}px, ${state.ty.toFixed(1)}px, 0)`;
        dotEl.style.opacity = state.visible && state.mode !== 'text' && !state.label ? '1' : '0';
      }

      // Update velocity-skewed difference/pill lens
      if (lensEl) {
        if (state.label) {
          lensEl.style.transform = `translate3d(${state.lx.toFixed(1)}px, ${state.ly.toFixed(1)}px, 0)`;
        } else {
          const sx = state.down ? 0.72 : (1 + stretch);
          const sy = state.down ? 0.72 : (1 - stretch * 0.48);
          lensEl.style.transform = `translate3d(${state.lx.toFixed(1)}px, ${state.ly.toFixed(1)}px, 0) rotate(${speed > 0.6 ? angle.toFixed(1) : 0}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        }
        lensEl.dataset.mode = state.mode;
        lensEl.dataset.hasLabel = state.label ? '1' : '0';
        lensEl.style.opacity = state.visible ? '1' : '0';
      }

      // Advance trail points
      let px = state.tx;
      let py = state.ty;
      for (let i = 0; i < TRAIL_LEN; i++) {
        trail[i].x += (px - trail[i].x) * 0.44;
        trail[i].y += (py - trail[i].y) * 0.44;
        px = trail[i].x;
        py = trail[i].y;
      }

      // Render glowing silk spline ribbon + click sparks on transparent Canvas 2D
      if (ctx) {
        ctx.clearRect(0, 0, width, height);

        if (state.visible && state.mode !== 'text' && speed > 0.12) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowBlur = 14;
          ctx.shadowColor = 'rgba(255, 90, 31, 0.55)';

          let prevMx = (trail[0].x + trail[1].x) * 0.5;
          let prevMy = (trail[0].y + trail[1].y) * 0.5;
          ctx.beginPath();
          ctx.moveTo(trail[0].x, trail[0].y);
          ctx.lineTo(prevMx, prevMy);
          ctx.strokeStyle = 'rgba(255, 112, 48, 0.58)';
          ctx.lineWidth = Math.max(2, 4.5 + Math.min(speed * 0.22, 4));
          ctx.stroke();

          for (let i = 1; i < TRAIL_LEN - 2; i++) {
            const p0 = trail[i];
            const p1 = trail[i + 1];
            const mx = (p0.x + p1.x) * 0.5;
            const my = (p0.y + p1.y) * 0.5;
            const progress = i / (TRAIL_LEN - 1);
            const alpha = (1 - progress) * Math.min(0.64, 0.22 + speed * 0.04);
            if (alpha <= 0.015) break;

            ctx.beginPath();
            ctx.moveTo(prevMx, prevMy);
            ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
            ctx.strokeStyle = i < 6
              ? `rgba(255, 108, 45, ${alpha.toFixed(3)})`
              : `rgba(255, 175, 105, ${(alpha * 0.78).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, (1 - progress) * (4.4 + Math.min(speed * 0.22, 4.2)));
            ctx.stroke();

            prevMx = mx;
            prevMy = my;
          }
          ctx.restore();
        }

        // Render active click radial burst particles
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.91;
          sp.vy *= 0.91;
          sp.life -= 0.045;
          if (sp.life <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 95, 36, ${sp.life.toFixed(3)})`;
          ctx.fill();
        }
      }

      if (speed < 0.05 && Math.hypot(state.tx - state.lx, state.ty - state.ly) < 0.2 && sparks.length === 0) {
        state.idleFrames += 1;
      } else {
        state.idleFrames = 0;
      }

      if (state.idleFrames > 22) {
        state.rafActive = false;
        if (ctx) ctx.clearRect(0, 0, width, height);
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const wakeLoop = () => {
      state.idleFrames = 0;
      if (!state.rafActive) {
        state.rafActive = true;
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const releaseMagnetic = (el) => {
      if (!el) return;
      gsap.killTweensOf(el, 'x,y');
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.72,
        ease: 'elastic.out(1, 0.35)',
        overwrite: 'auto',
        clearProps: 'transform'
      });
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

      const nextMode = resolveMode(e.target);
      state.mode = nextMode;

      const nextLabel = resolveContextLabel(e.target);
      if (nextLabel !== state.label) {
        state.label = nextLabel;
        setCursorLabel(nextLabel);
      }

      // Whisper tactile micro-hover feedback when entering interactive buttons
      const interactiveEl = e.target?.closest?.(INTERACTIVE_SELECTOR) || null;
      if (interactiveEl && interactiveEl !== lastInteractiveEl && !interactiveEl.closest('[data-no-click-sfx="true"]')) {
        audioEngine.playSfx('hover');
      }
      lastInteractiveEl = interactiveEl;

      // GSAP Elastic Magnetic Pull on safe controls
      const magTarget = e.target?.closest?.(MAGNETIC_SELECTOR) || null;
      if (activeMagEl && activeMagEl !== magTarget) {
        releaseMagnetic(activeMagEl);
        activeMagEl = null;
      }
      if (magTarget) {
        const pos = window.getComputedStyle(magTarget).position;
        if (pos !== 'fixed' && pos !== 'sticky') {
          activeMagEl = magTarget;
          const rect = magTarget.getBoundingClientRect();
          const dx = Math.max(-6, Math.min(6, (e.clientX - (rect.left + rect.width / 2)) * 0.16));
          const dy = Math.max(-5, Math.min(5, (e.clientY - (rect.top + rect.height / 2)) * 0.22));
          gsap.to(magTarget, { x: dx, y: dy, duration: 0.34, ease: 'power3.out', overwrite: 'auto' });
        }
      }

      // Local specular sheen coordinates
      const sheenHost = e.target?.closest?.('.landing-spotlight-card, .landing-btn-primary, .btn-zapier-primary, .btn-glow, .admin-card');
      if (sheenHost && typeof sheenHost.getBoundingClientRect === 'function') {
        const r = sheenHost.getBoundingClientRect();
        sheenHost.style.setProperty('--silk-mx', `${Math.round(e.clientX - r.left)}px`);
        sheenHost.style.setProperty('--silk-my', `${Math.round(e.clientY - r.top)}px`);
      }

      wakeLoop();
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      state.down = true;
      state.tx = e.clientX;
      state.ty = e.clientY;

      // Spawn 6 radial click burst particles on the fluid canvas
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.4;
        const v = 1.9 + Math.random() * 1.8;
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          size: 2.6 + Math.random() * 1.4,
          life: 1
        });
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
        if (activeMagEl) {
          releaseMagnetic(activeMagEl);
          activeMagEl = null;
        }
        wakeLoop();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseout', onMouseOut, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp);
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
