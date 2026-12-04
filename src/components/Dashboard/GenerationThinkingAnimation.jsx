import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles, Brain, Film, CheckCircle2, Loader2, Zap,
  Clock, Check, Cpu, ShieldCheck, Video,
  Layers, Wand2, Clapperboard, Mic2, Package, Square, Activity
} from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';

// ── Inline animated styles injected once ─────────────────────────────
const ANIM_ID = 'gen-anim-styles-v2';
const ANIM_CSS = `
@keyframes gradientShift {
  0%   { background-position: 0% 50%; }
  50%  { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
@keyframes beamScan {
  0%   { transform: translateX(-120%); }
  100% { transform: translateX(420%); }
}
@keyframes pulseRing {
  0%   { transform: scale(1);   opacity: 0.72; }
  100% { transform: scale(2.15); opacity: 0; }
}
@keyframes orbitSpin {
  0%   { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes eqBounce {
  0%, 100% { transform: scaleY(0.28); opacity: 0.55; }
  50%      { transform: scaleY(1);    opacity: 1; }
}
@keyframes textTicker {
  0%   { opacity: 0; transform: translateY(6px); }
  14%  { opacity: 1; transform: translateY(0); }
  86%  { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-6px); }
}
@keyframes stepIn {
  from { opacity: 0; transform: translateX(-8px); }
  to   { opacity: 1; transform: translateX(0); }
}
@keyframes filmSlide {
  0%   { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}
`;
if (typeof document !== 'undefined' && !document.getElementById(ANIM_ID)) {
  const s = document.createElement('style');
  s.id = ANIM_ID;
  s.textContent = ANIM_CSS;
  document.head.appendChild(s);
}

// ── Bang AI Owned Pipeline Stage Definitions (Realistic Weighted Timings) ─
const STAGE1 = [
  {
    icon: Cpu,
    color: '#6366f1',
    glow: 'rgba(99,102,241,0.35)',
    durationMs: 12000,
    label: 'Bang AI Studio Dispatch',
    sub: 'Allocating dedicated autonomous production slot & memory state',
    logLines: [
      'Initializing Bang AI Narrative Engine...',
      'Securing isolated studio session & telemetry stream',
      'Validating audiovisual & channel publish parameters'
    ]
  },
  {
    icon: Brain,
    color: '#38bdf8',
    glow: 'rgba(56,189,248,0.35)',
    durationMs: 22000,
    label: 'Bang AI Story Architect: Angle & Hook Analysis',
    sub: 'Researching scroll-stopping opening hooks & audience retention beats',
    logLines: [
      'Analyzing viewer retention curves & pacing structure',
      'Synthesizing curiosity gap opening line',
      'Evaluating emotional escalation across 5 beats'
    ]
  },
  {
    icon: Wand2,
    color: '#f59e0b',
    glow: 'rgba(245,158,11,0.35)',
    durationMs: 25000,
    label: 'Narrative Blueprint Construction',
    sub: 'Drafting story brief, protagonist arc & high-CTR Shorts title',
    logLines: [
      'Narrative Flow: HOOK → CONTEXT → CLIMAX → TWIST → CTA',
      'Refining SEO title & viral curiosity hook...',
      'Calibrating language tone & dramatic rhythm'
    ]
  },
  {
    icon: CheckCircle2,
    color: '#10b981',
    glow: 'rgba(16,185,129,0.35)',
    durationMs: 30000,
    label: 'Syncing Story Draft to Studio',
    sub: 'Preparing interactive 1-tap review & Story Doctor refinement card',
    logLines: [
      'Packaging structured story blueprint...',
      'Syncing live approval controls to dashboard',
      'Awaiting final handoff to creator canvas'
    ]
  }
];

const STAGE2 = [
  {
    icon: Clapperboard,
    color: '#8b5cf6',
    glow: 'rgba(139,92,246,0.35)',
    durationMs: 30000,
    label: 'Screenplay Engine: Multi-Act Dialogue',
    sub: 'Writing scene-by-scene narration with exact 15s spoken cadence',
    logLines: [
      'Drafting Act 1 Cold Open & Act 2 Escalation...',
      'Matching word pacing to selected narration speed',
      'Composing dynamic camera & lighting cues'
    ]
  },
  {
    icon: ShieldCheck,
    color: '#ec4899',
    glow: 'rgba(236,72,153,0.35)',
    durationMs: 45000,
    label: 'Bang AI Multi-Checkpoint Quality Audit',
    sub: 'Auditing dialogue clarity, visual continuity & platform safety rules',
    logLines: [
      'Checking character & factual continuity constraints...',
      'Verifying hook punch & scene transitions',
      'Validating visual prompts for photorealistic clarity'
    ]
  },
  {
    icon: Layers,
    color: '#38bdf8',
    glow: 'rgba(56,189,248,0.35)',
    durationMs: 45000,
    label: 'Visual Prompt Decomposition',
    sub: 'Structuring camera motion, framing & lighting specs for every scene',
    logLines: [
      'Decomposing multi-shot scene choreography...',
      'Embedding visual style & 9:16 vertical framing instructions',
      'Verifying audio timing cues across scenes'
    ]
  },
  {
    icon: CheckCircle2,
    color: '#10b981',
    glow: 'rgba(16,185,129,0.35)',
    durationMs: 45000,
    label: 'Finalizing Screenplay for Review',
    sub: 'Preparing scene cards for creator inspection before HD video render',
    logLines: [
      'Bundling scene scripts & camera directions...',
      'Preparing interactive voice & caption previews',
      'Publishing final review card to Studio'
    ]
  }
];

// Full Render Pipeline tuned realistically for 10–30+ minute video renders
const STAGE3 = [
  {
    icon: Zap,
    color: '#6366f1',
    glow: 'rgba(99,102,241,0.4)',
    durationMs: 30000,
    label: 'Stage 1: Render Cluster Dispatch',
    sub: 'Allocating Bang AI GPU/media nodes for full vertical video production',
    logLines: [
      'Dispatching approved screenplay & render preset...',
      'Allocating parallel scene synthesis workers',
      'Extended 2-hour render shield active'
    ]
  },
  {
    icon: Film,
    color: '#38bdf8',
    glow: 'rgba(56,189,248,0.4)',
    durationMs: 420000, // 7 minutes
    label: 'Stage 2: Parallel AI Scene Video Synthesis',
    sub: 'Rendering multi-shot vertical motion scenes — typical batch takes 8–18 mins',
    logLines: [
      'Synthesizing keyframe anchors & camera motion...',
      'Rendering high-definition vertical clips in parallel',
      'Monitoring cluster frames & visual consistency',
      'Processing scene lighting & dynamic motion interpolation'
    ]
  },
  {
    icon: Mic2,
    color: '#ec4899',
    glow: 'rgba(236,72,153,0.4)',
    durationMs: 240000, // 4 minutes
    label: 'Stage 3: Bang AI Neural Voice & Audio Mastering',
    sub: 'Synthesizing studio voiceover stems & balancing background ducking',
    logLines: [
      'Generating studio voice narration stems...',
      'Normalizing vocal presence & breathing pacing',
      'Balancing background soundtrack with -18dB voice ducking'
    ]
  },
  {
    icon: Layers,
    color: '#f59e0b',
    glow: 'rgba(245,158,11,0.4)',
    durationMs: 360000, // 6 minutes
    label: 'Stage 4: HD Master Assembly & Kinetic Captions',
    sub: 'Synchronizing captions word-by-word & encoding 9:16 master MP4',
    logLines: [
      'Aligning timed karaoke subtitles across spoken lines...',
      'Compositing video scenes, audio mix & typography',
      'Encoding final production MP4 master stream'
    ]
  },
  {
    icon: Package,
    color: '#10b981',
    glow: 'rgba(16,185,129,0.4)',
    durationMs: 240000, // 4 minutes
    label: 'Stage 5: Quality Verification & Studio Delivery',
    sub: 'Finalizing cloud delivery, SEO metadata & YouTube publish handoff',
    logLines: [
      'Finalizing video asset & SEO metadata...',
      'Syncing playback stream to Bang AI Studio',
      'Almost ready — completing final publish verification'
    ]
  }
];

function formatDurationClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  if (s < 60) return `${totalSec.toFixed(1)}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  }
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

// ── Animated log ticker ───────────────────────────────────────────────
function LogTicker({ lines, color, elapsedMs, isLongRender }) {
  const effectiveLines = useMemo(() => {
    const base = Array.isArray(lines) ? [...lines] : [];
    if (isLongRender && elapsedMs > 8 * 60 * 1000) {
      base.push('Deep studio render still processing — up to 2h extended protection active');
    }
    if (isLongRender && elapsedMs > 18 * 60 * 1000) {
      base.push('Finalizing multi-scene encoding — safe to keep tab open or check back in history');
    }
    return base;
  }, [lines, elapsedMs, isLongRender]);

  const [idx, setIdx] = useState(0);
  useEffect(() => {
    setIdx(0);
    if (effectiveLines.length === 0) return;
    const t = setInterval(() => setIdx(i => (i + 1) % effectiveLines.length), 3200);
    return () => clearInterval(t);
  }, [effectiveLines]);

  if (effectiveLines.length === 0) return null;
  return (
    <div style={{ overflow: 'hidden', height: '18px', position: 'relative', marginTop: '4px' }}>
      <div
        key={`${idx}-${effectiveLines[idx]}`}
        style={{
          fontSize: '11px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          color,
          opacity: 0.92,
          animation: 'textTicker 3.2s ease forwards',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}
      >
        › {effectiveLines[idx]}
      </div>
    </div>
  );
}

// ── Engaging Bang AI Reactor / Film Spectrum Core ────────────────────
function StudioKineticOrb({ color, icon: Icon }) {
  return (
    <div style={{ position: 'relative', width: 62, height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{
        position: 'absolute',
        inset: -3,
        borderRadius: '50%',
        background: `conic-gradient(from 0deg, ${color}, transparent 45%, #38bdf8 75%, ${color})`,
        animation: 'orbitSpin 3.6s linear infinite',
        opacity: 0.85,
        WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
        mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))'
      }} />
      <div style={{
        position: 'absolute',
        inset: 4,
        borderRadius: '50%',
        border: `1.5px solid ${color}66`,
        animation: 'pulseRing 2.2s ease-out infinite'
      }} />
      <div style={{
        width: 46,
        height: 46,
        borderRadius: '50%',
        background: `radial-gradient(circle at 32% 30%, ${color}cc, ${color}33 65%, rgba(15,23,42,0.9))`,
        boxShadow: `0 0 24px ${color}55, inset 0 1px 6px rgba(255,255,255,0.28)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid rgba(255,255,255,0.16)'
      }}>
        <Icon size={20} color="#ffffff" />
      </div>
    </div>
  );
}

// ── Live Reactive Equalizer Visualizer ───────────────────────────────
function StudioWaveformMonitor({ color, isLongRender, stageLabel, formatLabel }) {
  const barCount = 22;
  return (
    <div style={{
      marginTop: '14px',
      borderRadius: '14px',
      padding: '12px 14px',
      background: 'linear-gradient(135deg, rgba(15,23,42,0.55), rgba(30,41,59,0.35))',
      border: `1px solid ${color}30`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '14px',
      flexWrap: 'wrap'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 220px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: '3px',
          height: '26px',
          padding: '0 4px',
          flexShrink: 0
        }}>
          {Array.from({ length: barCount }).map((_, idx) => (
            <span
              key={idx}
              style={{
                width: '3px',
                height: `${10 + ((idx * 7) % 16)}px`,
                borderRadius: '99px',
                background: idx % 3 === 0 ? color : idx % 3 === 1 ? '#38bdf8' : '#10b981',
                transformOrigin: 'bottom',
                animation: `eqBounce ${0.85 + (idx % 5) * 0.16}s ease-in-out ${(idx * 0.08).toFixed(2)}s infinite`
              }}
            />
          ))}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 800, color: 'var(--text-primary)' }}>
            <Activity size={12} color={color} />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {stageLabel || 'Bang AI Studio Engine Active'}
            </span>
          </div>
          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
            {isLongRender
              ? 'Full HD render pipeline typically completes in 10–30 mins (2h timeout protection active)'
              : 'Interactive Bang AI cloud processing active — progress syncs automatically'}
          </div>
        </div>
      </div>

      {formatLabel && (
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          background: `${color}18`,
          border: `1px solid ${color}40`,
          borderRadius: '99px',
          padding: '4px 10px',
          flexShrink: 0
        }}>
          <Zap size={11} color={color} />
          <span style={{ fontSize: '10.5px', fontWeight: 700, color }}>{formatLabel}</span>
        </div>
      )}
    </div>
  );
}

// ── Real-time Step Progress Bar ──────────────────────────────────────
function StepProgressBar({ color, pct }) {
  return (
    <div style={{ height: '3px', background: 'var(--border-subtle)', borderRadius: '99px', overflow: 'hidden', marginTop: '8px' }}>
      <div style={{
        height: '100%',
        width: `${Math.max(4, Math.min(100, pct))}%`,
        borderRadius: '99px',
        background: `linear-gradient(90deg, ${color}, #38bdf8)`,
        transition: 'width 0.45s ease'
      }} />
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────
export default function GenerationThinkingAnimation({
  prompt = '',
  stage = '',
  isSceneStage = false,
  isRenderingVideo = false,
  steps: customSteps = null,
  stepDuration: customStepDuration = null,
  startedAt = null,
  meta = null,
  title: customTitle = null,
  subtitle: customSubtitle = null,
  badgeText: customBadgeText = null,
  model: customModel = null,
  onCancel = null,
  isCancelling = false,
  extraActions = null
}) {
  const { isMobile } = useBreakpoint();

  const steps = useMemo(
    () => (Array.isArray(customSteps) && customSteps.length > 0)
      ? customSteps
      : (isRenderingVideo ? STAGE3 : isSceneStage ? STAGE2 : STAGE1),
    [customSteps, isRenderingVideo, isSceneStage]
  );

  const isLongRender = isRenderingVideo || Boolean(customSteps && customSteps.length > 0);
  const fallbackStepDuration = customStepDuration || (isRenderingVideo ? 180000 : isSceneStage ? 40000 : 20000);

  // Build cumulative weighted thresholds per step so steps follow real render cadence (10–30+ min for full renders)
  const stepSchedule = useMemo(() => {
    let cursor = 0;
    const segments = steps.map((st) => {
      const dur = Number(st.durationMs) > 0 ? Number(st.durationMs) : fallbackStepDuration;
      const start = cursor;
      cursor += dur;
      return { start, end: cursor, duration: dur };
    });
    return { segments, totalDuration: Math.max(cursor, 1000) };
  }, [steps, fallbackStepDuration]);

  // Resume timer cleanly if `startedAt` is provided (e.g. reload mid-render)
  const computeInitialStart = () => {
    if (startedAt) {
      const parsed = typeof startedAt === 'number' ? startedAt : new Date(startedAt).getTime();
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= Date.now()) {
        return parsed;
      }
    }
    return Date.now();
  };

  const startRef = useRef(computeInitialStart());
  const [elapsedMs, setElapsedMs] = useState(() => Math.max(0, Date.now() - startRef.current));

  useEffect(() => {
    startRef.current = computeInitialStart();
    setElapsedMs(Math.max(0, Date.now() - startRef.current));
    const timer = setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startRef.current));
    }, 250);
    return () => clearInterval(timer);
  }, [isSceneStage, isRenderingVideo, steps.length, startedAt]);

  // Compute current active step + per-step percentage + overall capped progress (never prematurely stops at 100%)
  const { activeStep, stepPct, overallPct } = useMemo(() => {
    const segs = stepSchedule.segments;
    let foundIdx = segs.length - 1;
    for (let i = 0; i < segs.length; i++) {
      if (elapsedMs < segs[i].end) {
        foundIdx = i;
        break;
      }
    }
    const seg = segs[foundIdx] || { start: 0, duration: 60000 };
    const inStepMs = Math.max(0, elapsedMs - seg.start);
    // On the final step, ease asymptotically toward 95% if render takes > 22 min (up to 2h ceiling)
    const rawStepRatio = foundIdx === segs.length - 1 && elapsedMs >= seg.end
      ? 0.94
      : Math.min(0.98, inStepMs / Math.max(seg.duration, 1000));

    const totalRatio = elapsedMs / stepSchedule.totalDuration;
    const boundedOverall = elapsedMs < stepSchedule.totalDuration
      ? Math.max(3, Math.min(93, Math.round(totalRatio * 93)))
      : Math.min(97, 93 + Math.floor((elapsedMs - stepSchedule.totalDuration) / 180000));

    return {
      activeStep: foundIdx,
      stepPct: Math.round(rawStepRatio * 100),
      overallPct: boundedOverall
    };
  }, [elapsedMs, stepSchedule]);

  const title = customTitle || (isRenderingVideo
    ? 'Bang AI Master Video Rendering'
    : isSceneStage
    ? 'Bang AI Screenplay Architect'
    : 'Bang AI Autonomous Director');

  const subtitle = customSubtitle || (isRenderingVideo
    ? 'Parallel vertical scene synthesis, studio voiceover & high-definition MP4 mastering'
    : isSceneStage
    ? 'Writing multi-act spoken dialogue, camera direction & visual prompts'
    : 'Crafting narrative hook, story structure & viral positioning');

  const accentColor = customSteps ? '#6366f1' : (isRenderingVideo ? '#ec4899' : isSceneStage ? '#8b5cf6' : '#6366f1');
  const gradColors = isRenderingVideo
    ? '#ec4899, #8b5cf6, #38bdf8, #10b981'
    : isSceneStage
    ? '#8b5cf6, #6366f1, #38bdf8, #ec4899'
    : '#6366f1, #38bdf8, #10b981, #8b5cf6';

  const currentStep = steps[activeStep] || steps[0];
  const HeaderIcon = isRenderingVideo ? Video : isSceneStage ? Film : Sparkles;
  const elapsedSec = elapsedMs / 1000;

  // Real user production context pills (only shown when known)
  const specPills = useMemo(() => {
    const pills = [];
    if (meta?.storyMode) pills.push({ label: 'Mode', val: meta.storyMode });
    if (meta?.voiceName) pills.push({ label: 'Voice', val: meta.voiceName + (meta.voiceSpeed ? ` · ${meta.voiceSpeed}x` : '') });
    if (meta?.language) pills.push({ label: 'Language', val: meta.language });
    if (meta?.visualStyle) pills.push({ label: 'Visuals', val: meta.visualStyle });
    if (meta?.subtitlePreset) pills.push({ label: 'Subtitles', val: meta.subtitlePreset });
    if (meta?.musicName) pills.push({ label: 'Audio Mix', val: meta.musicName });
    if (meta?.channelTitle) pills.push({ label: 'Channel', val: meta.channelTitle });
    return pills;
  }, [meta]);

  return (
    <div style={{ maxWidth: '880px', margin: '0 auto 28px auto' }}>
      <div style={{
        borderRadius: '24px',
        overflow: 'hidden',
        position: 'relative',
        background: 'var(--bg-card)',
        border: `1.5px solid ${accentColor}44`,
        boxShadow: `0 24px 64px rgba(0,0,0,0.42), 0 0 0 1px ${accentColor}22, inset 0 1px 0 rgba(255,255,255,0.06)`
      }}>
        {/* Animated gradient top accent bar */}
        <div style={{
          height: '3.5px',
          width: '100%',
          background: `linear-gradient(90deg, ${gradColors}, ${gradColors.split(',')[0]})`,
          backgroundSize: '300% 100%',
          animation: 'gradientShift 4s ease infinite'
        }} />

        {/* Ambient scanning sweep */}
        <div style={{ position: 'absolute', top: '4px', left: 0, right: 0, height: '140px', overflow: 'hidden', pointerEvents: 'none' }}>
          <div style={{
            position: 'absolute',
            top: 0,
            width: '160px',
            height: '100%',
            background: `linear-gradient(90deg, transparent, ${accentColor}16, transparent)`,
            animation: 'beamScan 3.8s ease-in-out infinite'
          }} />
        </div>

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div style={{ padding: isMobile ? '20px 18px 16px' : '26px 28px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: '1 1 280px', minWidth: 0 }}>
              <StudioKineticOrb color={accentColor} icon={HeaderIcon} />

              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                  <span style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    fontWeight: 800,
                    fontSize: isMobile ? '15.5px' : '17.5px',
                    color: 'var(--text-primary)',
                    letterSpacing: '-0.02em'
                  }}>{title}</span>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: `${accentColor}20`,
                    border: `1px solid ${accentColor}55`,
                    color: accentColor,
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: '99px',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    flexShrink: 0
                  }}>
                    <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: accentColor, boxShadow: `0 0 6px ${accentColor}` }} />
                    {customBadgeText || (isRenderingVideo ? 'Bang AI Render' : 'Bang AI Engine')}
                  </span>
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {subtitle}
                </div>
              </div>
            </div>

            {/* Elapsed Clock + Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {extraActions}

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0,
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '99px',
                padding: '6px 14px'
              }} title="Live elapsed cloud execution time (up to 2-hour extended timeout)">
                <Clock size={13} color="var(--text-muted)" />
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)', fontFamily: 'monospace' }}>
                  {formatDurationClock(elapsedSec)}
                </span>
              </div>

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={isCancelling}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1.5px solid rgba(239, 68, 68, 0.45)',
                    color: '#ef4444',
                    fontSize: '12px',
                    fontWeight: 700,
                    padding: '6px 14px',
                    borderRadius: '99px',
                    cursor: isCancelling ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                  }}
                >
                  {isCancelling ? (
                    <>
                      <Loader2 size={12} className="spin-animation" />
                      <span>Cancelling...</span>
                    </>
                  ) : (
                    <>
                      <Square size={10} fill="#ef4444" />
                      <span>Cancel</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Active Topic & Spec Pills */}
          <div style={{
            marginTop: '16px',
            padding: '12px 14px',
            background: 'var(--bg-input)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flex: 1, minWidth: '180px' }}>
                <span style={{ fontSize: '10px', fontWeight: 800, color: accentColor, textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0 }}>
                  ▸ PRODUCTION TOPIC
                </span>
                <span style={{ fontSize: '13px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                  "{prompt || 'Generating autonomous story...'}"
                </span>
              </div>
              <span style={{
                fontSize: '10.5px',
                fontWeight: 700,
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.28)',
                borderRadius: '99px',
                padding: '2px 9px',
                flexShrink: 0
              }}>
                🛡️ 2h Protection Active
              </span>
            </div>

            {specPills.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '2px' }}>
                {specPills.map((p) => (
                  <span
                    key={p.label}
                    style={{
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '3px 8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{p.label}:</span>
                    <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{p.val}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Dynamic Waveform / Status Monitor */}
          <StudioWaveformMonitor
            color={currentStep?.color || accentColor}
            isLongRender={isLongRender}
            stageLabel={stage || currentStep?.label}
            formatLabel={meta?.formatLabel || (isRenderingVideo ? '9:16 HD Master' : '9:16 Shorts Pipeline')}
          />
        </div>

        {/* ── WEIGHTED STEP PIPELINE ─────────────────────────────────── */}
        <div style={{ padding: isMobile ? '0 18px 20px' : '0 28px 26px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {steps.map((step, idx) => {
            const isDone = idx < activeStep;
            const isCurrent = idx === activeStep;
            const isPending = idx > activeStep;
            const Icon = step.icon || Cpu;

            return (
              <div key={idx} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: isCurrent ? '13px 16px' : '11px 16px',
                borderRadius: '16px',
                position: 'relative',
                overflow: 'hidden',
                background: isCurrent
                  ? `linear-gradient(135deg, ${step.color}16, ${step.color}08)`
                  : isDone
                  ? 'rgba(16,185,129,0.045)'
                  : 'transparent',
                border: `1.5px solid ${
                  isCurrent ? `${step.color}55`
                  : isDone ? 'rgba(16,185,129,0.22)'
                  : 'var(--border-subtle)'}`,
                boxShadow: isCurrent ? `0 4px 24px ${step.glow}` : 'none',
                opacity: isPending ? 0.42 : 1,
                transition: 'all 0.35s cubic-bezier(0.16,1,0.3,1)',
                animation: isCurrent ? 'stepIn 0.4s ease' : 'none'
              }}>
                {isCurrent && (
                  <div style={{ position: 'absolute', inset: 0, borderRadius: '16px', overflow: 'hidden', pointerEvents: 'none' }}>
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      width: '55%',
                      height: '100%',
                      background: `linear-gradient(90deg, transparent, ${step.color}10, transparent)`,
                      animation: 'beamScan 2.8s ease-in-out infinite'
                    }} />
                  </div>
                )}

                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isDone
                    ? 'rgba(16,185,129,0.16)'
                    : isCurrent
                    ? `${step.color}22`
                    : 'var(--bg-input)',
                  border: `1px solid ${isDone ? 'rgba(16,185,129,0.4)' : isCurrent ? `${step.color}55` : 'var(--border-subtle)'}`,
                  boxShadow: isCurrent ? `0 0 12px ${step.glow}` : 'none'
                }}>
                  {isDone
                    ? <Check size={17} color="#10b981" strokeWidth={2.5} />
                    : <Icon size={17} color={isCurrent ? step.color : 'var(--text-muted)'} />}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: '13px',
                    fontWeight: isCurrent ? 700 : isDone ? 600 : 500,
                    color: isCurrent ? 'var(--text-primary)' : isDone ? 'var(--text-secondary)' : 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {step.label}
                  </div>
                  {isCurrent ? (
                    <LogTicker lines={step.logLines} color={step.color} elapsedMs={elapsedMs} isLongRender={isLongRender} />
                  ) : (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {step.sub}
                    </div>
                  )}
                  {isCurrent && <StepProgressBar color={step.color} pct={stepPct} />}
                </div>

                <div style={{ flexShrink: 0, textAlign: 'right', minWidth: isMobile ? '68px' : '86px' }}>
                  {isDone && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#10b981',
                      background: 'rgba(16,185,129,0.12)',
                      padding: '3px 9px',
                      borderRadius: '99px',
                      border: '1px solid rgba(16,185,129,0.3)'
                    }}>
                      <Check size={11} strokeWidth={3} /> Done
                    </span>
                  )}
                  {isCurrent && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: step.color,
                      background: `${step.color}15`,
                      padding: '3px 9px',
                      borderRadius: '99px',
                      border: `1px solid ${step.color}44`
                    }}>
                      <Loader2 size={11} className="spin-animation" /> {stepPct}%
                    </span>
                  )}
                  {isPending && (
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', letterSpacing: '0.03em' }}>
                      Queued
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── FOOTER STATS BAR ─────────────────────────────────────── */}
        <div style={{
          padding: isMobile ? '12px 18px' : '14px 28px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(0,0,0,0.18)',
          gap: '14px',
          flexWrap: 'wrap'
        }}>
          {[
            { label: 'Platform', value: 'Bang AI Cloud' },
            { label: 'Engine', value: customModel || 'Bang AI 4.5 Pro' },
            { label: 'Phase', value: `${Math.min(activeStep + 1, steps.length)} / ${steps.length}` },
            { label: 'Status', value: isCancelling ? 'Cancelling' : 'Executing', live: !isCancelling },
          ].map(({ label, value, live }) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '72px' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {label}
              </span>
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: live ? '#10b981' : 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                {live && <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981', display: 'inline-block' }} />}
                {value}
              </span>
            </div>
          ))}

          <div style={{ flex: 1, minWidth: '140px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Pipeline Progress
              </span>
              <span style={{ fontSize: '10.5px', color: accentColor, fontWeight: 700 }}>
                {overallPct}%
              </span>
            </div>
            <div style={{ height: '5px', background: 'var(--bg-input)', borderRadius: '99px', overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                borderRadius: '99px',
                transition: 'width 0.6s ease',
                width: `${overallPct}%`,
                background: `linear-gradient(90deg, ${accentColor}, #38bdf8, #10b981)`
              }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
