import React, { useEffect, useState, useMemo } from 'react';
import { Play, Pause, RotateCcw, Eye, EyeOff, Film, Smartphone, ExternalLink, Sparkles } from 'lucide-react';
import { normalizeSubtitleStyle, normalizeSubtitlePosition, normalizeSlideDirection, normalizeHex6 } from '../../lib/json2videoSubtitles.js';

const SCENE_BACKDROPS = [
  {
    id: 'midnight',
    label: 'Dark Studio',
    swatch: '#312e81',
    zvidBg: '#0F172A',
    background: 'radial-gradient(ellipse at 50% 20%, rgba(99,102,241,0.42) 0%, rgba(15,23,42,0.95) 55%, #05070e 100%)',
    orbA: 'rgba(99, 102, 241, 0.35)',
    orbB: 'rgba(6, 182, 212, 0.25)'
  },
  {
    id: 'cyber',
    label: 'Cyber Neon',
    swatch: '#ec4899',
    zvidBg: '#120824',
    background: 'linear-gradient(155deg, #06283d 0%, #1e1042 48%, #4c0519 100%)',
    orbA: 'rgba(236, 72, 153, 0.36)',
    orbB: 'rgba(34, 211, 238, 0.28)'
  },
  {
    id: 'gold',
    label: 'Luxury Finance',
    swatch: '#f59e0b',
    zvidBg: '#14110B',
    background: 'radial-gradient(circle at 50% 24%, rgba(245,158,11,0.28) 0%, #18181b 60%, #09090b 100%)',
    orbA: 'rgba(251, 191, 36, 0.25)',
    orbB: 'rgba(217, 119, 6, 0.18)'
  },
  {
    id: 'horror',
    label: '3 AM Thriller',
    swatch: '#ef4444',
    zvidBg: '#120709',
    background: 'radial-gradient(circle at 50% 35%, rgba(153,27,27,0.48) 0%, #0b070a 65%, #040406 100%)',
    orbA: 'rgba(220, 38, 38, 0.32)',
    orbB: 'rgba(88, 28, 135, 0.22)'
  },
  {
    id: 'sky',
    label: 'Outdoor Vlog',
    swatch: '#38bdf8',
    zvidBg: '#0C2D48',
    background: 'linear-gradient(175deg, #0284c7 0%, #3b82f6 42%, #1e293b 100%)',
    orbA: 'rgba(250, 204, 21, 0.28)',
    orbB: 'rgba(255, 255, 255, 0.22)'
  }
];

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_ONLY_FONTS = ['Montserrat', 'Anton', 'Inter', 'Bebas Neue', 'Luckiest Guy', 'Bangers', 'Oswald', 'Permanent Marker'];

function hexToRgba(hex, opacity) {
  const clean = normalizeHex6(hex, '#000000').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${opacity})`;
}

export default function SubtitleLivePreview({
  subtitleSettings = {},
  text = 'Watch how Zvid animated captions skyrocket your viewer retention!',
  customFrameWidth,
  compact = false,
  renderedVideoUrl = null,
  onClearRenderedVideo,
  onBackdropChange,
  presetName = ''
}) {
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [charStep, setCharStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [bgId, setBgId] = useState('midnight');
  const [viewMode, setViewMode] = useState(renderedVideoUrl ? 'mp4' : 'canvas'); // 'canvas' | 'mp4'

  useEffect(() => {
    if (renderedVideoUrl) {
      setViewMode('mp4');
    } else {
      setViewMode('canvas');
    }
  }, [renderedVideoUrl]);

  const cleanText = String(text || 'Watch how Zvid animated captions skyrocket your viewer retention!').trim();
  const words = useMemo(() => cleanText.split(/\s+/).filter(Boolean), [cleanText]);

  const animation = normalizeSubtitleStyle(subtitleSettings.animation || subtitleSettings.style);
  const direction = normalizeSlideDirection(subtitleSettings.direction);
  const position = normalizeSubtitlePosition(subtitleSettings.position);
  const isOneWord = animation === 'one-word';
  const maxWordsPerLine = isOneWord ? 1 : Math.max(1, Math.min(8, Number(subtitleSettings.maxWordsPerLine) || 3));

  const hasDevanagari = DEVANAGARI_RE.test(cleanText);
  let fontFamily = subtitleSettings.fontFamily || 'Poppins';
  const fontFallbackApplied = hasDevanagari && LATIN_ONLY_FONTS.includes(fontFamily);
  if (fontFallbackApplied) {
    fontFamily = 'Noto Sans Devanagari';
  }

  const transformMode = hasDevanagari
    ? 'none'
    : (subtitleSettings.transform || (subtitleSettings.allCaps === false ? 'none' : 'uppercase'));

  const isBold = subtitleSettings.bold !== false;
  const isItalic = Boolean(subtitleSettings.italic);
  const wordColor = normalizeHex6(subtitleSettings.wordColor, '#FFE600');
  const activeBgColor = subtitleSettings.activeWordBackground ? normalizeHex6(subtitleSettings.activeWordBackground, '#16A34A') : '';
  const activeBgRadius = Math.max(0, Math.min(30, Number(subtitleSettings.activeWordRadius ?? 8)));
  const lineColor = normalizeHex6(subtitleSettings.lineColor, '#FFFFFF');
  const outlineColor = normalizeHex6(subtitleSettings.outlineColor, '#000000');
  const outlineWidthRaw = Math.max(0, Math.min(24, Number(subtitleSettings.outlineWidth ?? 8)));
  const boxColor = subtitleSettings.boxColor ? normalizeHex6(subtitleSettings.boxColor, '#000000') : '';
  const boxOpacity = boxColor ? Math.max(0, Math.min(1, Number(subtitleSettings.backgroundOpacity ?? 0.72))) : 0;
  const boxPadding = Math.max(0, Math.min(40, Number(subtitleSettings.backgroundPadding ?? 12)));
  const boxRadius = Math.max(0, Math.min(30, Number(subtitleSettings.backgroundRadius ?? 10)));

  // Word / typewriter clock matching natural narration cadence
  useEffect(() => {
    if (!isPlaying || words.length === 0 || viewMode === 'mp4') return;
    if (animation === 'none' || animation === 'normal') {
      setActiveWordIndex(0);
      return;
    }
    const intervalMs = animation === 'one-word' ? 350 : animation === 'typewriter' ? 520 : 410;
    const timer = setInterval(() => {
      setActiveWordIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [words.length, animation, isPlaying, viewMode]);

  useEffect(() => {
    setActiveWordIndex(0);
  }, [cleanText, maxWordsPerLine, animation]);

  // Phrase chunks identical to Zvid maxWordsPerLine grouping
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

  const currentChunkIdx = Math.max(0, chunks.findIndex(
    (c) => activeWordIndex >= c.startIdx && activeWordIndex < c.startIdx + c.words.length
  ));
  const activeChunk = chunks[currentChunkIdx] || { startIdx: 0, words: [] };
  const chunkText = activeChunk.words.join(' ');

  // Typewriter char clock per active phrase chunk
  useEffect(() => {
    if (animation !== 'typewriter' || !isPlaying || viewMode === 'mp4') {
      setCharStep(chunkText.length);
      return;
    }
    setCharStep(0);
    const stepMs = Math.max(16, Math.floor(380 / Math.max(chunkText.length, 4)));
    const t = setInterval(() => {
      setCharStep((prev) => Math.min(chunkText.length, prev + 1));
    }, stepMs);
    return () => clearInterval(t);
  }, [currentChunkIdx, chunkText, animation, isPlaying, viewMode]);

  // Accurate 1080x1920 proportional typography & stroke scaling
  const frameWidth = customFrameWidth || (compact ? 204 : 276);
  const frameHeight = Math.round(frameWidth * (16 / 9));
  const scaleFactor = frameHeight / 1920;
  const rawSize = Number(subtitleSettings.fontSize) || 76;
  const previewFontPx = Math.max(11, Math.min(36, rawSize * scaleFactor * 1.12));
  const strokePx = Math.max(0, outlineWidthRaw * scaleFactor * 1.45);

  const getPosStyles = () => {
    const isTop = position.startsWith('top');
    const isBottom = position.startsWith('bottom');
    const isLeft = position.endsWith('left');
    const isRight = position.endsWith('right');

    const topPct = isTop ? '13%' : isBottom ? '70%' : '47%';
    const translateY = isTop ? '0%' : '-50%';

    return {
      top: topPct,
      left: isLeft ? '6%' : isRight ? 'auto' : '50%',
      right: isRight ? '6%' : 'auto',
      transform: `translate(${isLeft || isRight ? '0%' : '-50%'}, ${translateY})`,
      justifyContent: isLeft ? 'flex-start' : isRight ? 'flex-end' : 'center',
      textAlign: isLeft ? 'left' : isRight ? 'right' : 'center'
    };
  };

  const posStyle = getPosStyles();

  // Sharp paint-order stroke + depth shadow (prevents blurry blobs)
  const buildCrispStrokeStyle = (textColor) => ({
    fontFamily: `'${fontFamily}', sans-serif`,
    fontSize: `${previewFontPx}px`,
    fontWeight: isBold ? 900 : 600,
    fontStyle: isItalic ? 'italic' : 'normal',
    color: textColor,
    textTransform: transformMode,
    WebkitTextStroke: strokePx > 0.25 ? `${strokePx.toFixed(2)}px ${outlineColor}` : '0px transparent',
    paintOrder: 'stroke fill',
    textShadow: strokePx > 0.25
      ? `0 ${Math.max(1, strokePx * 0.6).toFixed(1)}px ${Math.max(3, strokePx * 2.2).toFixed(1)}px rgba(0,0,0,0.68)`
      : '0 2px 6px rgba(0,0,0,0.5)',
    wordBreak: 'break-word',
    lineHeight: 1.18
  });

  const slideOffset = (() => {
    if (direction === 'up') return 'translateY(14px)';
    if (direction === 'down') return 'translateY(-14px)';
    if (direction === 'left') return 'translateX(18px)';
    if (direction === 'right') return 'translateX(-18px)';
    return 'translateY(14px)';
  })();

  const activeTheme = SCENE_BACKDROPS.find(b => b.id === bgId) || SCENE_BACKDROPS[0];

  const handleSelectBackdrop = (id) => {
    setBgId(id);
    const chosen = SCENE_BACKDROPS.find(b => b.id === id);
    if (chosen && typeof onBackdropChange === 'function') {
      onBackdropChange(chosen.zvidBg);
    }
  };

  const containerBoxStyle = boxColor && boxOpacity > 0
    ? {
        backgroundColor: hexToRgba(boxColor, boxOpacity),
        padding: `${Math.max(4, Math.round(boxPadding * 0.48))}px ${Math.max(7, Math.round(boxPadding * 0.7))}px`,
        borderRadius: `${Math.max(4, Math.round(boxRadius * 0.6))}px`,
        boxShadow: '0 6px 20px rgba(0,0,0,0.42)'
      }
    : { padding: '2px 4px' };

  const progressPct = words.length > 0 ? Math.round(((activeWordIndex + 1) / words.length) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 8 : 11, width: '100%' }}>
      <style>{`
        @keyframes zvidPopWord { 0% { transform: scale(0.82); } 58% { transform: scale(1.16); } 100% { transform: scale(1.07); } }
        @keyframes zvidBounceWord { 0% { transform: translateY(5px) scale(0.92); } 50% { transform: translateY(-7px) scale(1.12); } 100% { transform: translateY(-1px) scale(1.04); } }
        @keyframes zvidOneWordSlam { 0% { transform: scale(0.7); opacity: 0.3; } 65% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1.04); opacity: 1; } }
        @keyframes zvidFadeChunk { from { opacity: 0.15; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }
        @keyframes zvidSlideChunk { from { opacity: 0.12; transform: ${slideOffset}; } to { opacity: 1; transform: translate(0, 0); } }
        @keyframes zvidStudioDrift { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(6px, -8px) scale(1.08); } }
      `}</style>

      {/* Canvas vs Rendered MP4 Switcher if MP4 exists */}
      {renderedVideoUrl && (
        <div style={{
          display: 'inline-flex', padding: 3, borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255,255,255,0.12)', gap: 4
        }}>
          <button
            type="button"
            onClick={() => setViewMode('canvas')}
            style={{
              padding: '5px 10px', borderRadius: 7, fontSize: 10.5, fontWeight: 800, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5, border: 'none',
              background: viewMode === 'canvas' ? 'rgba(99,102,241,0.28)' : 'transparent',
              color: viewMode === 'canvas' ? '#C7D2FE' : '#94A3B8'
            }}
          >
            <Smartphone size={12} />
            <span>Live Simulator</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mp4')}
            style={{
              padding: '5px 10px', borderRadius: 7, fontSize: 10.5, fontWeight: 800, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5, border: 'none',
              background: viewMode === 'mp4' ? 'rgba(16,185,129,0.24)' : 'transparent',
              color: viewMode === 'mp4' ? '#34D399' : '#94A3B8'
            }}
          >
            <Film size={12} />
            <span>Rendered Zvid MP4</span>
          </button>
        </div>
      )}

      {/* Backdrop & HUD Chrome Controls */}
      {!compact && viewMode === 'canvas' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            title={isPlaying ? 'Pause simulation' : 'Play simulation'}
            style={{
              padding: '4px 9px', borderRadius: 99, fontSize: 10.5, fontWeight: 800, cursor: 'pointer',
              background: isPlaying ? 'rgba(99,102,241,0.2)' : 'rgba(16,185,129,0.2)',
              color: isPlaying ? '#A5B4FC' : '#34D399',
              border: '1px solid rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', gap: 4
            }}
          >
            {isPlaying ? <Pause size={11} /> : <Play size={11} />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveWordIndex(0); setIsPlaying(true); }}
            title="Restart sequence"
            style={{
              padding: '4px 8px', borderRadius: 99, fontSize: 10.5, fontWeight: 700, cursor: 'pointer',
              background: 'rgba(255,255,255,0.06)', color: '#CBD5E1',
              border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', gap: 4
            }}
          >
            <RotateCcw size={10} />
          </button>

          <button
            type="button"
            onClick={() => setShowSafeZone(!showSafeZone)}
            style={{
              padding: '4px 9px', borderRadius: 99, fontSize: 10.5, fontWeight: 700, cursor: 'pointer',
              background: showSafeZone ? 'rgba(245,158,11,0.16)' : 'rgba(255,255,255,0.06)',
              color: showSafeZone ? '#FCD34D' : '#94A3B8',
              border: `1px solid ${showSafeZone ? 'rgba(245,158,11,0.35)' : 'rgba(255,255,255,0.12)'}`,
              display: 'flex', alignItems: 'center', gap: 4
            }}
          >
            {showSafeZone ? <Eye size={11} /> : <EyeOff size={11} />}
            <span>Shorts HUD</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid(!showGrid)}
            style={{
              padding: '4px 9px', borderRadius: 99, fontSize: 10.5, fontWeight: 700, cursor: 'pointer',
              background: showGrid ? 'rgba(6,182,212,0.18)' : 'rgba(255,255,255,0.06)',
              color: showGrid ? '#67E8F9' : '#94A3B8',
              border: `1px solid ${showGrid ? 'rgba(6,182,212,0.35)' : 'rgba(255,255,255,0.12)'}`
            }}
          >
            9-Grid
          </button>

          {/* Scene swatch pills */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 6px', borderRadius: 99, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
            {SCENE_BACKDROPS.map(b => (
              <button
                key={b.id}
                type="button"
                title={`Scene: ${b.label}`}
                onClick={() => handleSelectBackdrop(b.id)}
                style={{
                  width: 14, height: 14, borderRadius: '50%', background: b.swatch, cursor: 'pointer',
                  border: bgId === b.id ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.3)',
                  transform: bgId === b.id ? 'scale(1.18)' : 'scale(1)', transition: 'transform 0.15s ease'
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* 9:16 Hardware Phone Bezel */}
      <div
        style={{
          width: frameWidth + 10,
          padding: 5,
          borderRadius: 26,
          background: 'linear-gradient(145deg, #27272a, #09090b)',
          boxShadow: '0 24px 56px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.14)',
          position: 'relative'
        }}
      >
        <div
          style={{
            width: frameWidth,
            height: frameHeight,
            background: viewMode === 'mp4' ? '#000000' : activeTheme.background,
            borderRadius: 21,
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            userSelect: 'none'
          }}
        >
          {viewMode === 'mp4' && renderedVideoUrl ? (
            <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column' }}>
              <video
                src={renderedVideoUrl}
                autoPlay
                loop
                controls
                playsInline
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
          ) : (
            <>
              {/* Subtle Ambient Motion Lighting inside 9:16 video */}
              <div style={{
                position: 'absolute', top: '12%', left: '-15%', width: '75%', height: '42%',
                borderRadius: '50%', background: activeTheme.orbA, filter: 'blur(36px)',
                animation: isPlaying ? 'zvidStudioDrift 7s ease-in-out infinite' : 'none',
                pointerEvents: 'none', zIndex: 1
              }} />
              <div style={{
                position: 'absolute', bottom: '18%', right: '-15%', width: '70%', height: '38%',
                borderRadius: '50%', background: activeTheme.orbB, filter: 'blur(38px)',
                animation: isPlaying ? 'zvidStudioDrift 9s ease-in-out infinite reverse' : 'none',
                pointerEvents: 'none', zIndex: 1
              }} />

              {/* Subtle Film Horizon Silhouette & Studio Grid */}
              <div style={{
                position: 'absolute', inset: 0,
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
                opacity: 0.35, pointerEvents: 'none', zIndex: 1
              }} />

              {/* Dynamic Island + Top Studio Badge Row */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '9px 10px 0', zIndex: 12, position: 'relative'
              }}>
                <span style={{
                  padding: '2px 7px', borderRadius: 6, background: 'rgba(0,0,0,0.58)',
                  backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,0.12)',
                  color: '#E0E7FF', fontSize: 8.5, fontWeight: 800, letterSpacing: '0.03em'
                }}>
                  ZVID • {animation.toUpperCase()}{animation === 'slide' ? ` (${direction})` : ''}
                </span>

                {/* Hardware Dynamic Island */}
                <div style={{
                  width: 38, height: 9, borderRadius: 99, background: '#050507',
                  border: '1px solid rgba(255,255,255,0.1)'
                }} />

                <span style={{
                  padding: '2px 6px', borderRadius: 6, background: 'rgba(0,0,0,0.52)',
                  color: '#94A3B8', fontSize: 8.5, fontWeight: 700
                }}>
                  {rawSize}px
                </span>
              </div>

              {/* Optional 9-Grid Alignment Reticle */}
              {showGrid && (
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 4 }}>
                  <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, borderLeft: '1px dashed rgba(34,211,238,0.35)' }} />
                  <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, borderLeft: '1px dashed rgba(34,211,238,0.35)' }} />
                  <div style={{ position: 'absolute', top: '26%', left: 0, right: 0, borderTop: '1px dashed rgba(34,211,238,0.35)' }} />
                  <div style={{ position: 'absolute', top: '62%', left: 0, right: 0, borderTop: '1px dashed rgba(34,211,238,0.35)' }} />
                </div>
              )}

              {/* YouTube Shorts / Reels Safe-Zone HUD */}
              {showSafeZone && (
                <>
                  <div style={{
                    position: 'absolute',
                    top: '9%', left: '5%', right: '16%', bottom: '18%',
                    border: '1px dashed rgba(252,211,77,0.38)',
                    borderRadius: 10, pointerEvents: 'none', zIndex: 3
                  }}>
                    <span style={{
                      position: 'absolute', top: -1, right: 5, fontSize: 7.5, fontWeight: 800,
                      color: 'rgba(252,211,77,0.75)', letterSpacing: '0.04em'
                    }}>
                      SAFE AREA
                    </span>
                  </div>

                  {/* Right Engagement Chrome */}
                  <div style={{
                    position: 'absolute', right: 8, bottom: '16%',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9,
                    opacity: 0.62, pointerEvents: 'none', zIndex: 4
                  }}>
                    {['👍', '💬', '↗️', '🎵'].map((ic, idx) => (
                      <div key={idx} style={{
                        width: 24, height: 24, borderRadius: 99, background: 'rgba(0,0,0,0.52)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10.5
                      }}>
                        {ic}
                      </div>
                    ))}
                  </div>

                  {/* Bottom Channel Title / Overlay Bar */}
                  <div style={{
                    position: 'absolute', left: 10, right: 44, bottom: 12,
                    display: 'flex', flexDirection: 'column', gap: 4, opacity: 0.65, pointerEvents: 'none', zIndex: 4
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <div style={{ width: 16, height: 16, borderRadius: 99, background: 'linear-gradient(135deg,#6366f1,#ec4899)' }} />
                      <span style={{ fontSize: 8.5, fontWeight: 800, color: '#fff' }}>@BangAIStudio</span>
                      <span style={{ fontSize: 7.5, fontWeight: 700, padding: '1px 5px', borderRadius: 99, background: '#fff', color: '#000' }}>Subscribe</span>
                    </div>
                    <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.85)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {presetName ? `Style: ${presetName} • #Shorts` : '1080×1920 Zvid Captions • #Shorts'}
                    </div>
                  </div>
                </>
              )}

              {/* Active Caption Render Layer */}
              <div
                key={`${currentChunkIdx}-${animation}-${direction}`}
                style={{
                  position: 'absolute',
                  top: posStyle.top,
                  left: posStyle.left,
                  right: posStyle.right,
                  transform: posStyle.transform,
                  width: posStyle.left === '50%' ? '88%' : '76%',
                  zIndex: 18,
                  display: 'flex',
                  justifyContent: posStyle.justifyContent,
                  textAlign: posStyle.textAlign,
                  animation: animation === 'fade'
                    ? 'zvidFadeChunk 0.28s ease-out'
                    : animation === 'slide'
                      ? 'zvidSlideChunk 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'none'
                }}
              >
                <div style={{
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  justifyContent: posStyle.justifyContent,
                  alignItems: 'center',
                  gap: '0.18em 0.28em',
                  ...containerBoxStyle
                }}>
                  {animation === 'typewriter' ? (
                    <span style={buildCrispStrokeStyle(wordColor)}>
                      {chunkText.slice(0, charStep)}
                      <span style={{ opacity: 0.85, color: lineColor }}>|</span>
                    </span>
                  ) : (
                    activeChunk.words.map((word, wIdx) => {
                      const absIdx = activeChunk.startIdx + wIdx;
                      const isStatic = animation === 'none' || animation === 'normal';
                      const isCurrent = !isStatic && absIdx === activeWordIndex;
                      const isPastOrCurrent = !isStatic && absIdx <= activeWordIndex;

                      if (animation === 'progressive' && !isPastOrCurrent) {
                        return null;
                      }

                      let renderedColor = lineColor;
                      if (!isStatic) {
                        if (animation === 'fill' || animation === 'karaoke' || animation === 'progressive') {
                          renderedColor = isPastOrCurrent ? wordColor : lineColor;
                        } else if (isCurrent) {
                          renderedColor = wordColor;
                        }
                      }

                      const useActiveHighlightPill = isCurrent && (activeBgColor || animation === 'highlight');
                      const effectivePillBg = activeBgColor || (animation === 'highlight' ? hexToRgba(wordColor, 0.25) : 'transparent');
                      const wordAnim = isCurrent
                        ? animation === 'pop'
                          ? 'zvidPopWord 0.22s ease-out forwards'
                          : animation === 'bounce'
                            ? 'zvidBounceWord 0.26s ease-out forwards'
                            : animation === 'one-word'
                              ? 'zvidOneWordSlam 0.22s ease-out forwards'
                              : 'none'
                        : 'none';

                      return (
                        <span
                          key={`${absIdx}-${word}`}
                          style={{
                            display: 'inline-block',
                            ...buildCrispStrokeStyle(renderedColor),
                            backgroundColor: useActiveHighlightPill ? effectivePillBg : 'transparent',
                            padding: useActiveHighlightPill ? `1px ${Math.max(4, Math.round(activeBgRadius * 0.72))}px` : '0',
                            borderRadius: useActiveHighlightPill ? `${Math.max(3, Math.round(activeBgRadius * 0.65))}px` : 0,
                            animation: wordAnim,
                            transform: isCurrent && !useActiveHighlightPill && animation === 'highlight' ? 'scale(1.08)' : 'none',
                            transition: 'color 0.08s ease, background-color 0.08s ease, transform 0.12s ease'
                          }}
                        >
                          {word}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom Playback Timeline Scrubber inside Frame */}
              <div style={{
                position: 'absolute', left: 0, right: 0, bottom: 0, height: 3,
                background: 'rgba(255,255,255,0.12)', zIndex: 20
              }}>
                <div style={{
                  width: `${progressPct}%`, height: '100%',
                  background: `linear-gradient(90deg, #6366f1, ${wordColor})`,
                  transition: 'width 0.18s linear'
                }} />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Live Metadata Footer Pill (Desktop/Admin) */}
      {!compact && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6,
          fontSize: 10.5, color: '#94A3B8'
        }}>
          <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#E2E8F0', fontWeight: 700 }}>
            {fontFamily}
          </span>
          <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            {position}
          </span>
          {fontFallbackApplied && (
            <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#34D399', fontWeight: 700 }}>
              🇮🇳 Auto Hindi Font Safe
            </span>
          )}
          {viewMode === 'mp4' && renderedVideoUrl && (
            <>
              <a href={renderedVideoUrl} target="_blank" rel="noopener noreferrer"
                style={{ color: '#FCD34D', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}>
                <Sparkles size={11} />
                <span>Open MP4</span>
                <ExternalLink size={10} />
              </a>
              {typeof onClearRenderedVideo === 'function' && (
                <button type="button" onClick={onClearRenderedVideo}
                  style={{ background: 'none', border: 'none', color: '#94A3B8', fontSize: 10, cursor: 'pointer', textDecoration: 'underline' }}>
                  Reset
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
