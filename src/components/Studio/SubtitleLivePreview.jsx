import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Eye,
  EyeOff,
  Film,
  Smartphone,
  ExternalLink,
  Volume2,
  VolumeX,
  Grid3x3,
  Heart,
  MessageCircle,
  Share2,
  Music2,
  Sparkles,
  Wifi
} from 'lucide-react';
import {
  normalizeSubtitleStyle,
  normalizeSubtitlePosition,
  normalizeSlideDirection,
  normalizeHex6,
  normalizeWordSpacing,
  getWordSpacingMeta
} from '../../lib/json2videoSubtitles.js';

const SCENE_BACKDROPS = [
  {
    id: 'midnight',
    label: 'Dark Studio',
    swatch: '#4338ca',
    zvidBg: '#0F172A',
    background: 'radial-gradient(ellipse at 50% 18%, rgba(99,102,241,0.34) 0%, rgba(15,23,42,0.96) 56%, #05070e 100%)',
    beam: 'linear-gradient(180deg, rgba(129,140,248,0.16) 0%, rgba(15,23,42,0) 65%)',
    orbA: 'rgba(99, 102, 241, 0.30)',
    orbB: 'rgba(6, 182, 212, 0.22)'
  },
  {
    id: 'cyber',
    label: 'Cyber Neon',
    swatch: '#ec4899',
    zvidBg: '#120824',
    background: 'linear-gradient(160deg, #071f36 0%, #1c0f3d 48%, #3c0720 100%)',
    beam: 'linear-gradient(180deg, rgba(236,72,153,0.16) 0%, rgba(30,16,66,0) 65%)',
    orbA: 'rgba(236, 72, 153, 0.32)',
    orbB: 'rgba(34, 211, 238, 0.26)'
  },
  {
    id: 'gold',
    label: 'Luxury',
    swatch: '#f59e0b',
    zvidBg: '#14110B',
    background: 'radial-gradient(circle at 50% 24%, rgba(245,158,11,0.24) 0%, #16161b 60%, #070709 100%)',
    beam: 'linear-gradient(180deg, rgba(251,191,36,0.14) 0%, rgba(0,0,0,0) 65%)',
    orbA: 'rgba(251, 191, 36, 0.24)',
    orbB: 'rgba(217, 119, 6, 0.16)'
  },
  {
    id: 'horror',
    label: '3 AM',
    swatch: '#ef4444',
    zvidBg: '#120709',
    background: 'radial-gradient(circle at 50% 34%, rgba(153,27,27,0.42) 0%, #0b0609 64%, #030305 100%)',
    beam: 'linear-gradient(180deg, rgba(239,68,68,0.14) 0%, rgba(0,0,0,0) 65%)',
    orbA: 'rgba(220, 38, 38, 0.28)',
    orbB: 'rgba(88, 28, 135, 0.20)'
  },
  {
    id: 'sky',
    label: 'Daylight',
    swatch: '#38bdf8',
    zvidBg: '#0C2D48',
    background: 'linear-gradient(175deg, #0369a1 0%, #1d4ed8 44%, #0f172a 100%)',
    beam: 'linear-gradient(180deg, rgba(186,230,253,0.18) 0%, rgba(0,0,0,0) 65%)',
    orbA: 'rgba(250, 204, 21, 0.22)',
    orbB: 'rgba(125, 211, 252, 0.22)'
  }
];

const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_ONLY_FONTS = ['Montserrat', 'Anton', 'Inter', 'Bebas Neue', 'Luckiest Guy', 'Bangers', 'Oswald', 'Permanent Marker'];

function hexToRgba(hex, opacity) {
  const clean = normalizeHex6(hex, '#000000').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${opacity})`;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export default function SubtitleLivePreview({
  subtitleSettings = {},
  text = 'Watch how Bang Kinetic captions skyrocket your viewer retention!',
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
  const [viewMode, setViewMode] = useState(renderedVideoUrl ? 'mp4' : 'canvas');

  // Custom external MP4 transport state so native <video controls> never cover bottom subtitles
  const mp4Ref = useRef(null);
  const [mp4Playing, setMp4Playing] = useState(true);
  const [mp4Muted, setMp4Muted] = useState(false);
  const [mp4Time, setMp4Time] = useState(0);
  const [mp4Duration, setMp4Duration] = useState(0);

  useEffect(() => {
    if (renderedVideoUrl) {
      setViewMode('mp4');
      setMp4Playing(true);
      setMp4Time(0);
    } else {
      setViewMode('canvas');
    }
  }, [renderedVideoUrl]);

  const cleanText = String(text || 'Watch how Bang Kinetic captions skyrocket your viewer retention!').trim();
  const words = useMemo(() => cleanText.split(/\s+/).filter(Boolean), [cleanText]);

  const animation = normalizeSubtitleStyle(subtitleSettings.animation || subtitleSettings.style);
  const direction = normalizeSlideDirection(subtitleSettings.direction);
  const position = normalizeSubtitlePosition(subtitleSettings.position);
  const wordSpacing = normalizeWordSpacing(subtitleSettings.wordSpacing);
  const spacingMeta = getWordSpacingMeta(wordSpacing);
  const isOneWord = animation === 'one-word';
  const maxWordsPerLine = isOneWord ? 1 : Math.max(1, Math.min(8, Number(subtitleSettings.maxWordsPerLine) || 3));

  const hasKannada = KANNADA_RE.test(cleanText);
  const hasDevanagari = !hasKannada && DEVANAGARI_RE.test(cleanText);
  let fontFamily = subtitleSettings.fontFamily || 'Poppins';
  const fontFallbackApplied = (hasKannada && fontFamily !== 'Noto Sans Kannada') || (hasDevanagari && LATIN_ONLY_FONTS.includes(fontFamily));
  if (hasKannada && fontFamily !== 'Noto Sans Kannada') {
    fontFamily = 'Noto Sans Kannada';
  } else if (hasDevanagari && LATIN_ONLY_FONTS.includes(fontFamily)) {
    fontFamily = 'Noto Sans Devanagari';
  }

  const transformMode = (hasKannada || hasDevanagari)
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

  useEffect(() => {
    if (!isPlaying || words.length === 0 || viewMode === 'mp4') return;
    if (animation === 'none' || animation === 'normal') {
      setActiveWordIndex(0);
      return;
    }
    const intervalMs = animation === 'one-word' ? 360 : animation === 'typewriter' ? 500 : 410;
    const timer = setInterval(() => {
      setActiveWordIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [words.length, animation, isPlaying, viewMode]);

  useEffect(() => {
    setActiveWordIndex(0);
  }, [cleanText, maxWordsPerLine, animation]);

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
  const typewriterJoiner = spacingMeta.nbspPerSide > 0 ? '\u00A0'.repeat(spacingMeta.nbspPerSide) + ' ' : ' ';
  const chunkText = activeChunk.words.join(typewriterJoiner);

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

  // 1080x1920 proportional scaling inside 9:16 phone frame
  const frameWidth = customFrameWidth || (compact ? 210 : 272);
  const frameHeight = Math.round(frameWidth * (16 / 9));
  const scaleFactor = frameHeight / 1920;
  const rawSize = Number(subtitleSettings.fontSize) || 76;
  const previewFontPx = Math.max(11, Math.min(35, rawSize * scaleFactor * 1.1));
  const strokePx = Math.max(0, outlineWidthRaw * scaleFactor * 1.42);

  const getPosStyles = () => {
    const isTop = position.startsWith('top');
    const isLowerMiddle = position === 'lower-middle';
    const isBottom = !isLowerMiddle && position.startsWith('bottom');
    const isLeft = !isLowerMiddle && position.endsWith('left');
    const isRight = !isLowerMiddle && position.endsWith('right');

    // Matches verified 1080x1920 Zvid.io placement:
    // lower-middle (margin.y=460) sits ~74% down (cleanly above the bottom 20% Shorts HUD); bottom-* sits ~85% down
    const topPct = isTop ? '14%' : isLowerMiddle ? '74%' : isBottom ? '85%' : '46%';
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
      ? `0 ${Math.max(1, strokePx * 0.55).toFixed(1)}px ${Math.max(3, strokePx * 2.1).toFixed(1)}px rgba(0,0,0,0.72)`
      : '0 2px 6px rgba(0,0,0,0.5)',
    wordBreak: 'break-word',
    lineHeight: 1.2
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

  const toggleMp4Play = () => {
    const v = mp4Ref.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setMp4Playing(true);
    } else {
      v.pause();
      setMp4Playing(false);
    }
  };

  const toggleMp4Mute = () => {
    const v = mp4Ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMp4Muted(v.muted);
  };

  const handleSeekMp4 = (nextSec) => {
    const v = mp4Ref.current;
    if (!v || !Number.isFinite(nextSec)) return;
    v.currentTime = nextSec;
    setMp4Time(nextSec);
  };

  const containerBoxStyle = boxColor && boxOpacity > 0
    ? {
        backgroundColor: hexToRgba(boxColor, boxOpacity),
        padding: `${Math.max(4, Math.round(boxPadding * 0.45))}px ${Math.max(8, Math.round(boxPadding * 0.72))}px`,
        borderRadius: `${Math.max(5, Math.round(boxRadius * 0.6))}px`,
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)'
      }
    : { padding: '2px 4px' };

  const progressPct = words.length > 0 ? Math.round(((activeWordIndex + 1) / words.length) * 100) : 0;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: compact ? 8 : 10,
      width: '100%'
    }}>
      <style>{`
        @keyframes zvidPopWord { 0% { transform: scale(0.84); } 58% { transform: scale(1.15); } 100% { transform: scale(1.06); } }
        @keyframes zvidBounceWord { 0% { transform: translateY(5px) scale(0.92); } 50% { transform: translateY(-7px) scale(1.10); } 100% { transform: translateY(-1px) scale(1.04); } }
        @keyframes zvidOneWordSlam { 0% { transform: scale(0.72); opacity: 0.3; } 65% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1.04); opacity: 1; } }
        @keyframes zvidFadeChunk { from { opacity: 0.15; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }
        @keyframes zvidSlideChunk { from { opacity: 0.12; transform: ${slideOffset}; } to { opacity: 1; transform: translate(0, 0); } }
        @keyframes zvidStudioDrift { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(6px, -8px) scale(1.07); } }
      `}</style>

      {/* Clean Studio Top Mode Switcher when Zvid MP4 is rendered */}
      {renderedVideoUrl && (
        <div style={{
          display: 'inline-flex',
          padding: 3,
          borderRadius: 11,
          background: 'rgba(15, 23, 42, 0.92)',
          border: '1px solid rgba(255,255,255,0.12)',
          gap: 4,
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)'
        }}>
          <button
            type="button"
            onClick={() => setViewMode('canvas')}
            style={{
              padding: '5px 11px', borderRadius: 8, fontSize: 10.5, fontWeight: 800, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5, border: 'none',
              background: viewMode === 'canvas' ? 'linear-gradient(135deg, #6366f1, #4f46e5)' : 'transparent',
              color: viewMode === 'canvas' ? '#ffffff' : '#94A3B8',
              transition: 'all 0.15s ease'
            }}
          >
            <Smartphone size={12} />
            <span>Live Simulator</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mp4')}
            style={{
              padding: '5px 11px', borderRadius: 8, fontSize: 10.5, fontWeight: 800, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5, border: 'none',
              background: viewMode === 'mp4' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
              color: viewMode === 'mp4' ? '#ffffff' : '#94A3B8',
              transition: 'all 0.15s ease'
            }}
          >
            <Film size={12} />
            <span>Rendered Kinetic MP4</span>
          </button>
        </div>
      )}

      {/* Sleek Grouped Studio Control Toolbar */}
      {!compact && viewMode === 'canvas' && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          width: '100%',
          maxWidth: frameWidth + 46,
          padding: '6px 9px',
          borderRadius: 12,
          background: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid rgba(255,255,255,0.1)',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? 'Pause simulation' : 'Play simulation'}
              style={{
                width: 26, height: 26, borderRadius: 8, cursor: 'pointer',
                background: isPlaying ? 'rgba(99,102,241,0.25)' : 'rgba(16,185,129,0.25)',
                color: isPlaying ? '#C7D2FE' : '#34D399',
                border: '1px solid rgba(255,255,255,0.14)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <button
              type="button"
              onClick={() => { setActiveWordIndex(0); setIsPlaying(true); }}
              title="Restart caption loop"
              style={{
                width: 26, height: 26, borderRadius: 8, cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)', color: '#CBD5E1',
                border: '1px solid rgba(255,255,255,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}
            >
              <RotateCcw size={11} />
            </button>
            <button
              type="button"
              onClick={() => setShowSafeZone(!showSafeZone)}
              title="Toggle YouTube Shorts HUD & Safe Area"
              style={{
                height: 26, padding: '0 8px', borderRadius: 8, fontSize: 10, fontWeight: 700, cursor: 'pointer',
                background: showSafeZone ? 'rgba(245,158,11,0.18)' : 'rgba(255,255,255,0.06)',
                color: showSafeZone ? '#FCD34D' : '#94A3B8',
                border: `1px solid ${showSafeZone ? 'rgba(245,158,11,0.38)' : 'rgba(255,255,255,0.1)'}`,
                display: 'flex', alignItems: 'center', gap: 4
              }}
            >
              {showSafeZone ? <Eye size={11} /> : <EyeOff size={11} />}
              <span>HUD</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGrid(!showGrid)}
              title="Toggle 9-Zone Alignment Grid"
              style={{
                width: 26, height: 26, borderRadius: 8, cursor: 'pointer',
                background: showGrid ? 'rgba(6,182,212,0.22)' : 'rgba(255,255,255,0.06)',
                color: showGrid ? '#67E8F9' : '#94A3B8',
                border: `1px solid ${showGrid ? 'rgba(6,182,212,0.38)' : 'rgba(255,255,255,0.1)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}
            >
              <Grid3x3 size={12} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {SCENE_BACKDROPS.map(b => (
              <button
                key={b.id}
                type="button"
                title={`Backdrop: ${b.label}`}
                onClick={() => handleSelectBackdrop(b.id)}
                style={{
                  width: 15, height: 15, borderRadius: 5, background: b.swatch, cursor: 'pointer',
                  border: bgId === b.id ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.25)',
                  transform: bgId === b.id ? 'scale(1.15)' : 'scale(1)',
                  boxShadow: bgId === b.id ? `0 0 8px ${b.swatch}` : 'none',
                  transition: 'all 0.15s ease'
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Crafted 9:16 Hardware Phone Bezel */}
      <div
        style={{
          width: frameWidth + 12,
          padding: 6,
          borderRadius: 34,
          background: 'linear-gradient(155deg, #3f3f46 0%, #18181b 45%, #09090b 100%)',
          boxShadow: '0 26px 60px rgba(0,0,0,0.72), 0 0 0 1px rgba(255,255,255,0.14), inset 0 1px 1px rgba(255,255,255,0.18)',
          position: 'relative'
        }}
      >
        <div
          style={{
            width: frameWidth,
            height: frameHeight,
            background: viewMode === 'mp4' ? '#05070e' : activeTheme.background,
            borderRadius: 28,
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            userSelect: 'none'
          }}
        >
          {viewMode === 'mp4' && renderedVideoUrl ? (
            <div style={{ width: '100%', height: '100%', position: 'relative', background: '#05070e' }}>
              <video
                ref={mp4Ref}
                src={renderedVideoUrl}
                autoPlay
                loop
                muted={mp4Muted}
                playsInline
                onClick={toggleMp4Play}
                onPlay={() => setMp4Playing(true)}
                onPause={() => setMp4Playing(false)}
                onLoadedMetadata={(e) => setMp4Duration(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setMp4Time(e.currentTarget.currentTime || 0)}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'pointer' }}
              />
              {!mp4Playing && (
                <button
                  type="button"
                  onClick={toggleMp4Play}
                  aria-label="Play rendered Kinetic caption video"
                  style={{
                    position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                    width: 48, height: 48, borderRadius: '50%',
                    background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255,255,255,0.25)', color: '#ffffff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                  }}
                >
                  <Play size={20} fill="#ffffff" />
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Realistic Vertical Studio Depth Layers */}
              <div style={{ position: 'absolute', inset: 0, background: activeTheme.beam, pointerEvents: 'none', zIndex: 1 }} />
              <div style={{
                position: 'absolute', top: '14%', left: '-18%', width: '80%', height: '42%',
                borderRadius: '50%', background: activeTheme.orbA, filter: 'blur(40px)',
                animation: isPlaying ? 'zvidStudioDrift 7s ease-in-out infinite' : 'none',
                pointerEvents: 'none', zIndex: 1
              }} />
              <div style={{
                position: 'absolute', bottom: '18%', right: '-18%', width: '74%', height: '40%',
                borderRadius: '50%', background: activeTheme.orbB, filter: 'blur(42px)',
                animation: isPlaying ? 'zvidStudioDrift 9s ease-in-out infinite reverse' : 'none',
                pointerEvents: 'none', zIndex: 1
              }} />

              {/* Subtle Film Vignette for Caption Pop Contrast */}
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.58) 100%)',
                pointerEvents: 'none', zIndex: 2
              }} />

              {/* Clean Phone Status Header + Centered Dynamic Island (zero overlapping chips) */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: compact ? '7px 14px 0' : '9px 16px 0', zIndex: 12, position: 'relative'
              }}>
                <span style={{ fontSize: compact ? 8 : 9, fontWeight: 700, color: 'rgba(255,255,255,0.72)' }}>9:41</span>
                <div style={{
                  width: compact ? 42 : 52, height: compact ? 10 : 12, borderRadius: 99,
                  background: '#050507', border: '1px solid rgba(255,255,255,0.12)',
                  display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 4
                }}>
                  <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#1e293b' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'rgba(255,255,255,0.72)' }}>
                  <Wifi size={compact ? 9 : 10} />
                  <div style={{
                    width: 13, height: 7, borderRadius: 2, border: '1px solid rgba(255,255,255,0.6)', padding: 1
                  }}>
                    <div style={{ width: '80%', height: '100%', background: 'rgba(255,255,255,0.85)', borderRadius: 1 }} />
                  </div>
                </div>
              </div>

              {/* Optional 9-Zone Grid */}
              {showGrid && (
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 4 }}>
                  <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, borderLeft: '1px dashed rgba(34,211,238,0.28)' }} />
                  <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, borderLeft: '1px dashed rgba(34,211,238,0.28)' }} />
                  <div style={{ position: 'absolute', top: '28%', left: 0, right: 0, borderTop: '1px dashed rgba(34,211,238,0.28)' }} />
                  <div style={{ position: 'absolute', top: '62%', left: 0, right: 0, borderTop: '1px dashed rgba(34,211,238,0.28)' }} />
                </div>
              )}

              {/* Refined Shorts / Reels HUD & Safe Margin Overlay */}
              {showSafeZone && (
                <>
                  <div style={{
                    position: 'absolute',
                    top: '9%', left: '5%', right: '17%', bottom: '20%',
                    border: '1px dashed rgba(252,211,77,0.24)',
                    borderRadius: 10, pointerEvents: 'none', zIndex: 3
                  }}>
                    <span style={{
                      position: 'absolute', top: 4, right: 6, fontSize: 7, fontWeight: 800,
                      color: 'rgba(252,211,77,0.65)', letterSpacing: '0.06em'
                    }}>
                      SHORTS SAFE AREA
                    </span>
                  </div>

                  {/* Faint dashed YouTube Shorts UI Zone (bottom ~20%) so creators see why lower-middle stays unobstructed */}
                  <div style={{
                    position: 'absolute',
                    left: 0, right: 0, bottom: 0, height: '20%',
                    background: 'linear-gradient(to top, rgba(244,63,94,0.16), rgba(244,63,94,0.03))',
                    borderTop: '1px dashed rgba(244,63,94,0.42)',
                    pointerEvents: 'none', zIndex: 3
                  }}>
                    <span style={{
                      position: 'absolute', top: 3, left: 7, fontSize: 6.5, fontWeight: 800,
                      color: 'rgba(253,164,175,0.82)', letterSpacing: '0.05em', textTransform: 'uppercase'
                    }}>
                      YouTube Shorts UI Zone
                    </span>
                  </div>

                  {/* Crisp SVG Engagement Sidebar */}
                  <div style={{
                    position: 'absolute', right: 8, bottom: '15%',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 8 : 11,
                    opacity: 0.72, pointerEvents: 'none', zIndex: 4
                  }}>
                    {[
                      { Icon: Heart, txt: '48K' },
                      { Icon: MessageCircle, txt: '642' },
                      { Icon: Share2, txt: 'Share' },
                      { Icon: Music2, txt: '' }
                    ].map(({ Icon, txt }, idx) => (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                        <div style={{
                          width: compact ? 22 : 26, height: compact ? 22 : 26, borderRadius: 99,
                          background: 'rgba(0,0,0,0.46)', backdropFilter: 'blur(4px)',
                          border: '1px solid rgba(255,255,255,0.14)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff'
                        }}>
                          <Icon size={compact ? 11 : 13} />
                        </div>
                        {txt && <span style={{ fontSize: 7, fontWeight: 700, color: 'rgba(255,255,255,0.78)' }}>{txt}</span>}
                      </div>
                    ))}
                  </div>

                  {/* Sleek Creator Footer Chrome */}
                  <div style={{
                    position: 'absolute', left: 11, right: 44, bottom: 13,
                    display: 'flex', flexDirection: 'column', gap: 3, opacity: 0.78, pointerEvents: 'none', zIndex: 4
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <div style={{
                        width: 16, height: 16, borderRadius: 99,
                        background: 'linear-gradient(135deg,#6366f1,#ec4899)',
                        border: '1px solid rgba(255,255,255,0.4)'
                      }} />
                      <span style={{ fontSize: 8.5, fontWeight: 800, color: '#fff' }}>@BangAIStudio</span>
                      <span style={{ fontSize: 7, fontWeight: 800, padding: '1px 6px', borderRadius: 99, background: '#fff', color: '#000' }}>Subscribe</span>
                    </div>
                    <div style={{ fontSize: 7.5, color: 'rgba(255,255,255,0.82)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {presetName ? `${presetName} · 1080×1920` : 'Viral Captions · #Shorts'}
                    </div>
                  </div>
                </>
              )}

              {/* Active Caption Render Layer (Syncs Word Spacing Live) */}
              <div
                key={`${currentChunkIdx}-${animation}-${direction}-${wordSpacing}`}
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
                  gap: `0.18em ${spacingMeta.cssGapEm}em`,
                  ...containerBoxStyle
                }}>
                  {animation === 'typewriter' ? (
                    <span style={{
                      ...buildCrispStrokeStyle(wordColor),
                      wordSpacing: `${spacingMeta.cssGapEm * 0.65}em`
                    }}>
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

              {/* Thin Native Short Progress Hairline */}
              <div style={{
                position: 'absolute', left: 0, right: 0, bottom: 0, height: 2.5,
                background: 'rgba(255,255,255,0.14)', zIndex: 20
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

      {/* External MP4 Scrubber Bar (Never Obstructs Subtitles Inside Frame) */}
      {viewMode === 'mp4' && renderedVideoUrl && (
        <div style={{
          width: '100%',
          maxWidth: frameWidth + 32,
          padding: '7px 10px',
          borderRadius: 11,
          background: 'rgba(15, 23, 42, 0.88)',
          border: '1px solid rgba(16,185,129,0.28)',
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}>
          <button
            type="button"
            onClick={toggleMp4Play}
            style={{
              width: 24, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer',
              background: 'rgba(16,185,129,0.2)', color: '#34D399',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}
          >
            {mp4Playing ? <Pause size={11} /> : <Play size={11} />}
          </button>
          <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#CBD5E1', minWidth: 52 }}>
            {formatTime(mp4Time)}/{formatTime(mp4Duration)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, mp4Duration || 4)}
            step={0.05}
            value={mp4Time}
            onChange={(e) => handleSeekMp4(parseFloat(e.target.value))}
            style={{ flex: 1, accentColor: '#10b981', cursor: 'pointer' }}
          />
          <button
            type="button"
            onClick={toggleMp4Mute}
            title={mp4Muted ? 'Unmute' : 'Mute'}
            style={{
              width: 24, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer',
              background: 'rgba(255,255,255,0.08)', color: '#CBD5E1',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}
          >
            {mp4Muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
          </button>
        </div>
      )}

      {/* Sleek Unified Technical Spec Strip */}
      {!compact && (
        <div style={{
          display: 'inline-flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '5px 10px',
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid rgba(255,255,255,0.08)',
          fontSize: 10,
          color: '#94A3B8'
        }}>
          <span style={{ color: '#A5B4FC', fontWeight: 800 }}>BANG KINETIC · {animation.toUpperCase()}</span>
          <span>•</span>
          <span style={{ color: '#E2E8F0', fontWeight: 700 }}>{fontFamily} {rawSize}px</span>
          <span>•</span>
          <span>Gap: <strong style={{ color: '#34D399' }}>{spacingMeta.label}</strong></span>
          <span>•</span>
          <span>{position}</span>
          {fontFallbackApplied && (
            <>
              <span>•</span>
              <span style={{ color: '#34D399', fontWeight: 700 }}>{hasKannada ? '🇮🇳 Auto Kannada' : '🇮🇳 Auto Devanagari'}</span>
            </>
          )}
          {viewMode === 'mp4' && renderedVideoUrl && (
            <>
              <span>•</span>
              <a href={renderedVideoUrl} target="_blank" rel="noopener noreferrer"
                style={{ color: '#FCD34D', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}>
                <Sparkles size={10} />
                <span>Open 1080p MP4</span>
                <ExternalLink size={9} />
              </a>
              {typeof onClearRenderedVideo === 'function' && (
                <button type="button" onClick={onClearRenderedVideo}
                  style={{ background: 'none', border: 'none', color: '#94A3B8', fontSize: 10, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>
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
