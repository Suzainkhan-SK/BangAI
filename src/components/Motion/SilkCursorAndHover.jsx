import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../audio/audioEngine';

/**
 * Modular Silk Cursor, Soft Magnetic Halo, Liquid Click Ripple & Tactile Audio Layer.
 * Isolated cleanly behind prefers-reduced-motion & pointer:fine checks so it can be
 * tuned, swapped, or reverted independently without touching any page/component logic.
 */
const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  '[role="button"]',
  'summary',
  '.landing-spotlight-card',
  '.admin-btn:not(:disabled)'
].join(',');

const TEXT_INPUT_SELECTOR = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select, [contenteditable="true"]';

export default function SilkCursorAndHover({ enabled = true }) {
  const [finePointer, setFinePointer] = useState(false);
  const auraRef = useRef(null);
  const rippleLayerRef = useRef(null);
  const posRef = useRef({ tx: -200, ty: -200, x: -200, y: -200, visible: false, mode: 'default', down: false });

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

    let rafId = 0;
    const state = posRef.current;

    const applyModeClasses = (el) => {
      if (!el) return;
      el.dataset.mode = state.mode;
      el.dataset.down = state.down ? '1' : '0';
      el.style.opacity = state.visible ? '1' : '0';
    };

    const tick = () => {
      // Silky long-tail lerp (smooth relaxing lag behind the zero-lag SVG pointer)
      state.x += (state.tx - state.x) * 0.165;
      state.y += (state.ty - state.y) * 0.165;

      const aura = auraRef.current;
      if (aura) {
        aura.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0)`;
        applyModeClasses(aura);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const resolveTargetMode = (target) => {
      if (!target || typeof target.closest !== 'function') return 'default';
      if (target.closest(TEXT_INPUT_SELECTOR)) return 'text';
      if (target.closest(INTERACTIVE_SELECTOR)) return 'hover';
      return 'default';
    };

    const onPointerMove = (e) => {
      state.tx = e.clientX;
      state.ty = e.clientY;
      if (!state.visible) {
        state.x = e.clientX;
        state.y = e.clientY;
        state.visible = true;
      }
      state.mode = resolveTargetMode(e.target);

      // Update local light sheen coordinates safely on interactive containers without colliding transforms
      const sheenHost = e.target?.closest?.('.landing-spotlight-card, .landing-btn-primary, .btn-zapier-primary, .btn-glow, .admin-card');
      if (sheenHost && typeof sheenHost.getBoundingClientRect === 'function') {
        const rect = sheenHost.getBoundingClientRect();
        sheenHost.style.setProperty('--silk-mx', `${Math.round(e.clientX - rect.left)}px`);
        sheenHost.style.setProperty('--silk-my', `${Math.round(e.clientY - rect.top)}px`);
      }
    };

    const spawnRipple = (x, y) => {
      const container = rippleLayerRef.current;
      if (!container) return;
      const ring = document.createElement('span');
      ring.className = 'bang-click-ripple';
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      container.appendChild(ring);
      setTimeout(() => {
        try { ring.remove(); } catch (_) {}
      }, 520);
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      state.down = true;
      state.tx = e.clientX;
      state.ty = e.clientY;
      spawnRipple(e.clientX, e.clientY);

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
    };

    const onMouseLeaveWindow = (e) => {
      if (!e.relatedTarget && !e.toElement) {
        state.visible = false;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseout', onMouseLeaveWindow, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseout', onMouseLeaveWindow);
    };
  }, [finePointer]);

  if (!finePointer) return null;

  return (
    <>
      <div
        ref={auraRef}
        aria-hidden="true"
        className="bang-silk-aura"
        data-mode="default"
        data-down="0"
      >
        <span className="bang-silk-aura-ring" />
      </div>
      <div
        ref={rippleLayerRef}
        aria-hidden="true"
        className="bang-click-ripple-layer"
      />
    </>
  );
}
