import React, { useEffect, useState, useMemo, useRef } from 'react';
import { normalizeSubtitleStyle, normalizeSubtitlePosition, normalizeHex6 } from '../../lib/json2videoSubtitles.js';

const BG_THEMES = [
  { id: 'midnight', label: 'Dark Studio', style: 'radial-gradient(circle at 50% 25%, #312e81 0%, #0b0b12 65%, #050508 100%)' },
  { id: 'cyber', label: 'Cyber Neon', style: 'linear-gradient(155deg, #083344 0%, #1e1b4b 55%, #4c0519 100%)' },
  { id: 'sunny', label: 'Bright Sky', style: 'linear-gradient(175deg, #38bdf8 0%, #60a5fa 45%, #1e293b 100%)' },
  { id: 'horror', label: '3 AM Horror', style: 'radial-gradient(circle at 50% 45%, #450a0a 0%, #09090b 75%)' }
];

const DEVANAGARI_RE = /[\u0900-\u097F]/;

export default function SubtitleLivePreview({
  subtitleSettings = {},
  text = 'Watch how Zvid animated captions skyrocket your viewer retention!',
  customFrameWidth,
  compact = false
}) {
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [charStep, setCharStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [bgId, setBgId] = useState('midnight');
  const containerRef = useRef(null);

  const cleanText = String(text || 'Watch how Zvid animated captions skyrocket your viewer retention!').trim();
  const words = useMemo(() => cleanText.split(/\s+/).filter(Boolean), [cleanText]);

  const animation = normalizeSubtitleStyle(subtitleSettings.animation || subtitleSettings.style);
  const direction = String(subtitleSettings.direction || 'up').toLowerCase();
  const position = normalizeSubtitlePosition(subtitleSettings.position);
  const isOneWord = animation === 'one-word';
  const maxWordsPerLine = isOneWord ? 1 : Math.max(1, Math.min(8, Number(subtitleSettings.maxWordsPerLine) || 3));

  const hasDevanagari = DEVANAGARI_RE.test(cleanText);
  let fontFamily = subtitleSettings.fontFamily || 'Poppins';
  if (hasDevanagari && ['Montserrat', 'Anton', 'Inter', 'Bebas Neue', 'Luckiest Guy', 'Bangers', 'Oswald', 'Permanent Marker'].includes(fontFamily)) {
    fontFamily = 'Noto Sans Devanagari';
  }

  const transformMode = hasDevanagari
    ? 'none'
    : (subtitleSettings.transform || (subtitleSettings.allCaps === false ? 'none' : 'uppercase'));

  const isBold = subtitleSettings.bold !== false;
  const isItalic = Boolean(subtitleSettings.italic);
  const wordColor = normalizeHex6(subtitleSettings.wordColor, '#FFE600');
  const activeBgColor = subtitleSettings.activeWordBackground ? normalizeHex6(subtitleSettings.activeWordBackground, '#16A34A') : '';
  const activeBgRadius = Number(subtitleSettings.activeWordRadius ?? 8);
  const lineColor = normalizeHex6(subtitleSettings.lineColor, '#FFFFFF');
  const outlineColor = normalizeHex6(subtitleSettings.outlineColor, '#000000');
  const outlineWidthRaw = Number(subtitleSettings.outlineWidth ?? 8);
  const boxColor = subtitleSettings.boxColor ? normalizeHex6(subtitleSettings.boxColor, '#000000') : '';
  const boxOpacity = boxColor ? Number(subtitleSettings.backgroundOpacity ?? 0.72) : 0;
  const boxPadding = Number(subtitleSettings.backgroundPadding ?? 12);
  const boxRadius = Number(subtitleSettings.backgroundRadius ?? 10);

  // Word / typewriter animation clock
  useEffect(() => {
    if (!isPlaying || words.length === 0) return;
    if (animation === 'none' || animation === 'normal') {
      setActiveWordIndex(0);
      return;
    }
    const intervalMs = animation === 'one-word' ? 360 : 420;
    const timer = setInterval(() => {
      setActiveWordIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [words.length, animation, isPlaying]);

  useEffect(() => {
    setActiveWordIndex(0);
  }, [cleanText, maxWordsPerLine, animation]);

  // Phrase chunking matching Zvid maxWordsPerLine
  const chunks = useMemo(() => {
    const out = [];
    for (let i = 0; i < words.length; i += maxWordsPerLine) {
      out.push({
        startIdx: i,
        words: words.slice(i, i + maxWordsPerLine)
      });
    }
    return out;
  }, [words, maxWordsPerLine]);

  const currentChunkIdx = chunks.findIndex(
    (c) => activeWordIndex >= c.startIdx && activeWordIndex < c.startIdx + c.words.length
  );
  const activeChunk = chunks[Math.max(0, currentChunkIdx)] || { startIdx: 0, words: [] };
  const chunkText = activeChunk.words.join(' ');

  // Typewriter char clock per chunk
  useEffect(() => {
    if (animation !== 'typewriter' || !isPlaying) {
      setCharStep(chunkText.length);
      return;
    }
    setCharStep(0);
    const stepMs = Math.max(18, Math.floor(320 / Math.max(chunkText.length, 4)));
    const t = setInterval(() => {
      setCharStep((prev) => Math.min(chunkText.length, prev + 1));
    }, stepMs);
    return () => clearInterval(t);
  }, [currentChunkIdx, chunkText, animation, isPlaying]);

  // Responsive preview scaling (Zvid canvas height = 1920px)
  const frameWidth = customFrameWidth || (compact ? 210 : 252);
  const frameHeight = Math.round(frameWidth * (16 / 9));
  const rawSize = Number(subtitleSettings.fontSize) || 76;
  const previewFontPx = Math.max(12, Math.min(34, rawSize * (frameHeight / 1920) * 1.1));
  const strokePx = Math.max(0, outlineWidthRaw * (frameHeight / 1920) * 0.9);

  // 9-grid position coordinates inside 9:16 viewport
  const getPosStyles = () => {
    const isTop = position.startsWith('top');
    const isBottom = position.startsWith('bottom');
    const isLeft = position.endsWith('left');
    const isRight = position.endsWith('right');

    const topPct = isTop ? '13%' : isBottom ? '70%' : '47%';
    const translateY = isTop ? '0%' : isBottom ? '-50%' : '-50%';

    return {
      top: topPct,
      left: isLeft ? '7%' : isRight ? 'auto' : '50%',
      right: isRight ? '7%' : 'auto',
      transform: `translate(${isLeft || isRight ? '0%' : '-50%'}, ${translateY})`,
      justifyContent: isLeft ? 'flex-start' : isRight ? 'flex-end' : 'center',
      textAlign: isLeft ? 'left' : isRight ? 'right' : 'center'
    };
  };

  const posStyle = getPosStyles();
  const buildTextShadow = (px, color) => {
    if (px <= 0.15) return 'none';
    const d = Math.max(0.8, Math.min(px, 3.2)).toFixed(2);
    const diag = (d * 0.72).toFixed(2);
    return `
      -${d}px -${d}px 0 ${color},
      ${d}px -${d}px 0 ${color},
      -${d}px ${d}px 0 ${color},
      ${d}px ${d}px 0 ${color},
      0 -${d}px 0 ${color},
      0 ${d}px 0 ${color},
      -${d}px 0 0 ${color},
      ${d}px 0 0 ${color},
      ${diag}px ${diag}px 4px rgba(0,0,0,0.55)
    `;
  };

  // Slide / Fade wrapper key triggers smooth CSS entrance on every caption beat
  const slideTransform = (() => {
    if (animation !== 'slide') return 'none';
    if (direction === 'up') return 'translateY(10px)';
    if (direction === 'down') return 'translateY(-10px)';
    if (direction === 'left') return 'translateX(14px)';
    if (direction === 'right') return 'translateX(-14px)';
    return 'translateY(10px)';
  })();

  const activeTheme = BG_THEMES.find(b => b.id === bgId) || BG_THEMES[0];

  const hexToRgba = (hex, opacity) => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    return `rgba(${r},${g},${b},${opacity})`;
  };

  const containerBoxStyle = boxColor && boxOpacity > 0
    ? {
        backgroundColor: hexToRgba(boxColor, boxOpacity),
        padding: `${Math.max(4, Math.round(boxPadding * 0.45))}px ${Math.max(6, Math.round(boxPadding * 0.65))}px`,
        borderRadius: `${Math.max(4, Math.round(boxRadius * 0.6))}px`
      }
    : { padding: '2px 6px' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <style>{`
        @keyframes zvidPopWord { 0% { transform: scale(0.86); } 60% { transform: scale(1.13); } 100% { transform: scale(1.07); } }
        @keyframes zvidBounceWord { 0% { transform: translateY(4px) scale(0.95); } 50% { transform: translateY(-5px) scale(1.1); } 100% { transform: translateY(-1px) scale(1.05); } }
        @keyframes zvidFadeChunk { from { opacity: 0.25; } to { opacity: 1; } }
        @keyframes zvidSlideChunk { from { opacity: 0.2; transform: ${slideTransform}; } to { opacity: 1; transform: translate(0, 0); } }
      `}</style>

      {/* Top micro controls bar */}
      {!compact && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            style={{
              padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, cursor: 'pointer',
              background: isPlaying ? 'rgba(99,102,241,0.18)' : 'rgba(16,185,129,0.2)',
              color: isPlaying ? '#A5B4FC' : '#34D399',
              border: '1px solid rgba(255,255,255,0.12)'
            }}
          >
            {isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            type="button"
            onClick={() => setShowSafeZone(!showSafeZone)}
            style={{
              padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, cursor: 'pointer',
              background: showSafeZone ? 'rgba(245,158,11,0.16)' : 'rgba(255,255,255,0.06)',
              color: showSafeZone ? '#FCD34D' : '#94A3B8',
              border: `1px solid ${showSafeZone ? 'rgba(245,158,11,0.35)' : 'rgba(255,255,255,0.1)'}`
            }}
          >
            {showSafeZone ? '📐 Shorts Safe-Zone On' : '📐 Safe-Zone Off'}
          </button>
          <select
            value={bgId}
            onChange={(e) => setBgId(e.target.value)}
            aria-label="Preview Background Scene"
            style={{
              padding: '4px 8px', borderRadius: 99, fontSize: 11, fontWeight: 600,
              background: 'rgba(255,255,255,0.07)', color: '#E2E8F0',
              border: '1px solid rgba(255,255,255,0.12)', outline: 'none'
            }}
          >
            {BG_THEMES.map(b => <option key={b.id} value={b.id} style={{ background: '#0f172a' }}>🎬 {b.label}</option>)}
          </select>
        </div>
      )}

      {/* 9:16 Zvid Simulation Viewport */}
      <div
        ref={containerRef}
        style={{
          width: frameWidth,
          height: frameHeight,
          background: activeTheme.style,
          borderRadius: 20,
          border: '2px solid rgba(255,255,255,0.15)',
          boxShadow: '0 22px 48px rgba(0,0,0,0.55), inset 0 0 36px rgba(99,102,241,0.18)',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          userSelect: 'none'
        }}
      >
        {/* Top Phone Notch + Zvid Animation Badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 10px 0', zIndex: 10 }}>
          <span style={{
            padding: '2px 7px', borderRadius: 6, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
            color: '#C7D2FE', fontSize: 9, fontWeight: 800, letterSpacing: '0.03em'
          }}>
            ZVID • {animation.toUpperCase()}{animation === 'slide' ? ` (${direction})` : ''}
          </span>
          <span style={{
            padding: '2px 7px', borderRadius: 6, background: 'rgba(0,0,0,0.45)',
            color: '#94A3B8', fontSize: 9, fontWeight: 700
          }}>
            9:16
          </span>
        </div>

        {/* Toggleable YouTube Shorts / Reels HUD Safe-Zone */}
        {showSafeZone && (
          <>
            {/* Inner Safe Box Outline */}
            <div style={{
              position: 'absolute',
              top: '9%', left: '6%', right: '16%', bottom: '18%',
              border: '1px dashed rgba(252,211,77,0.35)',
              borderRadius: 10,
              pointerEvents: 'none',
              zIndex: 2
            }} />
            {/* Right-side engagement stack */}
            <div style={{
              position: 'absolute', right: 8, bottom: '16%',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
              opacity: 0.42, pointerEvents: 'none', zIndex: 3
            }}>
              {['👍', '💬', '↗️', '🎵'].map((ic, idx) => (
                <div key={idx} style={{
                  width: 24, height: 24, borderRadius: 99, background: 'rgba(0,0,0,0.48)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11
                }}>
                  {ic}
                </div>
              ))}
            </div>
            {/* Bottom channel meta zone */}
            <div style={{
              position: 'absolute', left: 10, right: 44, bottom: 10,
              display: 'flex', flexDirection: 'column', gap: 4, opacity: 0.42, pointerEvents: 'none', zIndex: 3
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div style={{ width: 16, height: 16, borderRadius: 99, background: '#6366F1' }} />
                <div style={{ width: 64, height: 6, borderRadius: 3, background: '#fff' }} />
              </div>
              <div style={{ width: '80%', height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.85)' }} />
            </div>
          </>
        )}

        {/* Active Caption Render Layer */}
        <div
          key={`${currentChunkIdx}-${animation}`}
          style={{
            position: 'absolute',
            top: posStyle.top,
            left: posStyle.left,
            right: posStyle.right,
            transform: posStyle.transform,
            width: (posStyle.left === '50%') ? '86%' : '74%',
            zIndex: 15,
            display: 'flex',
            justifyContent: posStyle.justifyContent,
            textAlign: posStyle.textAlign,
            animation: animation === 'fade'
              ? 'zvidFadeChunk 0.25s ease-out'
              : animation === 'slide'
                ? 'zvidSlideChunk 0.25s cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none'
          }}
        >
          <div style={{
            display: 'inline-flex',
            flexWrap: 'wrap',
            justifyContent: posStyle.justifyContent,
            alignItems: 'center',
            gap: '0.2em 0.3em',
            lineHeight: 1.24,
            ...containerBoxStyle
          }}>
            {animation === 'typewriter' ? (
              <span
                style={{
                  fontFamily: `'${fontFamily}', sans-serif`,
                  fontSize: `${previewFontPx}px`,
                  fontWeight: isBold ? 900 : 600,
                  fontStyle: isItalic ? 'italic' : 'normal',
                  color: wordColor,
                  textTransform: transformMode,
                  textShadow: buildTextShadow(strokePx, outlineColor),
                  wordBreak: 'break-word'
                }}
              >
                {chunkText.slice(0, charStep)}
                <span style={{ opacity: 0.75 }}>|</span>
              </span>
            ) : (
              activeChunk.words.map((word, wIdx) => {
                const absIdx = activeChunk.startIdx + wIdx;
                const isStatic = animation === 'none' || animation === 'normal';
                const isCurrent = !isStatic && absIdx === activeWordIndex;
                const isPastOrCurrent = !isStatic && absIdx <= activeWordIndex;

                // Progressive reveals sequentially up to current word
                const isHiddenInProgressive = animation === 'progressive' && !isPastOrCurrent;
                if (isHiddenInProgressive) return null;

                let renderedColor = lineColor;
                if (!isStatic) {
                  if (animation === 'fill' || animation === 'karaoke' || animation === 'progressive') {
                    renderedColor = isPastOrCurrent ? wordColor : lineColor;
                  } else if (isCurrent) {
                    renderedColor = wordColor;
                  }
                }

                const useActiveHighlightPill = isCurrent && activeBgColor;
                const wordAnim = isCurrent
                  ? animation === 'pop'
                    ? 'zvidPopWord 0.22s ease-out forwards'
                    : animation === 'bounce'
                      ? 'zvidBounceWord 0.26s ease-out forwards'
                      : 'none'
                  : 'none';

                return (
                  <span
                    key={`${absIdx}-${word}`}
                    style={{
                      display: 'inline-block',
                      fontFamily: `'${fontFamily}', sans-serif`,
                      fontSize: `${previewFontPx}px`,
                      fontWeight: isBold ? 900 : 600,
                      fontStyle: isItalic ? 'italic' : 'normal',
                      color: renderedColor,
                      backgroundColor: useActiveHighlightPill ? activeBgColor : 'transparent',
                      padding: useActiveHighlightPill ? `1px ${Math.max(4, Math.round(activeBgRadius * 0.75))}px` : '0',
                      borderRadius: useActiveHighlightPill ? `${Math.max(3, Math.round(activeBgRadius * 0.65))}px` : 0,
                      textTransform: transformMode,
                      textShadow: buildTextShadow(strokePx, outlineColor),
                      animation: wordAnim,
                      transform: isCurrent && !activeBgColor && (animation === 'highlight' || animation === 'one-word') ? 'scale(1.08)' : 'none',
                      transition: 'color 0.08s ease, background-color 0.08s ease, transform 0.12s ease',
                      wordBreak: 'break-word'
                    }}
                  >
                    {word}
                  </span>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
