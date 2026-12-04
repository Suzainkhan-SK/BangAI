import React, { useMemo } from 'react';
import { Sparkles, Layers, Wand2, Cpu, Eye, CheckCircle2, Clock } from 'lucide-react';

const STAGES = [
  {
    id: 'parse',
    label: 'Prompt & Framing Conditioning',
    detail: 'Mapping focal hierarchy, hook text zones & composition balance',
    minSec: 0,
    icon: Layers
  },
  {
    id: 'compose',
    label: 'Latent Scene Synthesis',
    detail: 'Constructing foreground subject separation & depth field',
    minSec: 3,
    icon: Cpu
  },
  {
    id: 'light',
    label: 'High-CTR Lighting & Contrast',
    detail: 'Sculpting dramatic rim highlights, rim glow & color separation',
    minSec: 7,
    icon: Wand2
  },
  {
    id: 'master',
    label: 'Ultra-Sharp Master Pass',
    detail: 'Upscaling edges, micro-textures & YouTube retention clarity',
    minSec: 12,
    icon: Eye
  }
];

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function ImageGenerationCanvasAnimation({
  canvasStyle = {},
  generationStep = 'Connecting to BangAI Vision Engine...',
  elapsedSec = 0,
  modelName = 'BangAI Vision',
  resolution = '2K',
  aspectRatio = '16:9',
  generationMode = 'text-to-image',
  prompt = '',
  isMobile = false
}) {
  const activeStageIdx = useMemo(() => {
    const stepLower = String(generationStep || '').toLowerCase();
    if (stepLower.includes('finaliz')) return 3;
    if (stepLower.includes('upscal') || stepLower.includes('detail') || elapsedSec >= 12) return 3;
    if (stepLower.includes('synthesiz') || elapsedSec >= 7) return 2;
    if (stepLower.includes('dispatch') || elapsedSec >= 3) return 1;
    return 0;
  }, [generationStep, elapsedSec]);

  // Smooth asymptotic curve reaching max 94% until real result image arrives
  const progressPct = useMemo(() => {
    const t = Math.max(0, Number(elapsedSec) || 0);
    const curve = Math.round(14 + 80 * (1 - Math.exp(-t / 12)));
    return Math.min(94, Math.max(12, curve));
  }, [elapsedSec]);

  const modeLabel = generationMode === 'image-to-image' ? 'Image-to-Image Restyle' : 'Text-to-Image Vision';
  const promptPreview = useMemo(() => {
    const clean = String(prompt || '').trim();
    if (!clean) return 'Synthesizing high-CTR visual thumbnail...';
    return clean.length > 130 ? `${clean.slice(0, 127)}...` : clean;
  }, [prompt]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '14px',
      width: '100%',
      maxWidth: isMobile ? '100%' : '740px',
      margin: '0 auto'
    }}>
      <style>{`
        @keyframes thumbScanSweep {
          0% { transform: translateY(-100%); opacity: 0.1; }
          15% { opacity: 0.95; }
          85% { opacity: 0.95; }
          100% { transform: translateY(520%); opacity: 0.1; }
        }
        @keyframes thumbRingCw {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes thumbRingCcw {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes thumbGlowBreath {
          0%, 100% { opacity: 0.45; transform: scale(0.96); }
          50% { opacity: 0.9; transform: scale(1.06); }
        }
        @keyframes thumbTileShimmer {
          0%, 100% { opacity: 0.12; }
          50% { opacity: 0.48; }
        }
      `}</style>

      {/* Live Aspect-Matched Diffusion Viewport */}
      <div style={{
        position: 'relative',
        borderRadius: '16px',
        overflow: 'hidden',
        border: '1.5px solid rgba(255, 111, 0, 0.42)',
        background: 'linear-gradient(145deg, #0b0d14 0%, #14111a 50%, #0d1320 100%)',
        boxShadow: '0 20px 54px rgba(0, 0, 0, 0.55), 0 0 36px rgba(255, 79, 0, 0.16)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '16px' : '22px',
        boxSizing: 'border-box',
        ...canvasStyle
      }}>
        {/* Subtle Latent Mosaic Grid */}
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gridTemplateRows: 'repeat(3, 1fr)',
          gap: '4px',
          padding: '8px',
          pointerEvents: 'none',
          opacity: 0.45
        }}>
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              style={{
                borderRadius: '6px',
                background: idx % 3 === 0
                  ? 'linear-gradient(135deg, rgba(255,79,0,0.14), rgba(245,158,11,0.04))'
                  : 'linear-gradient(135deg, rgba(6,182,212,0.1), rgba(99,102,241,0.04))',
                border: '1px solid rgba(255,255,255,0.035)',
                animation: `thumbTileShimmer ${2.2 + (idx % 4) * 0.45}s ease-in-out ${(idx % 5) * 0.25}s infinite`
              }}
            />
          ))}
        </div>

        {/* Rule-of-Thirds Safe Composition Guides */}
        <div style={{
          position: 'absolute',
          inset: '14px',
          border: '1px dashed rgba(255, 255, 255, 0.12)',
          borderRadius: '8px',
          pointerEvents: 'none'
        }}>
          <div style={{ position: 'absolute', top: -1, left: -1, width: '14px', height: '14px', borderTop: '2px solid #ff6d00', borderLeft: '2px solid #ff6d00', borderRadius: '3px 0 0 0' }} />
          <div style={{ position: 'absolute', top: -1, right: -1, width: '14px', height: '14px', borderTop: '2px solid #ff6d00', borderRight: '2px solid #ff6d00', borderRadius: '0 3px 0 0' }} />
          <div style={{ position: 'absolute', bottom: -1, left: -1, width: '14px', height: '14px', borderBottom: '2px solid #06b6d4', borderLeft: '2px solid #06b6d4', borderRadius: '0 0 0 3px' }} />
          <div style={{ position: 'absolute', bottom: -1, right: -1, width: '14px', height: '14px', borderBottom: '2px solid #06b6d4', borderRight: '2px solid #06b6d4', borderRadius: '0 0 3px 0' }} />
        </div>

        {/* Neural Light Sweep Beam */}
        <div style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: '22%',
          background: 'linear-gradient(180deg, transparent 0%, rgba(255, 79, 0, 0.18) 50%, rgba(6, 182, 212, 0.22) 85%, transparent 100%)',
          borderBottom: '1.5px solid rgba(255, 138, 0, 0.65)',
          boxShadow: '0 4px 20px rgba(255, 79, 0, 0.35)',
          pointerEvents: 'none',
          animation: 'thumbScanSweep 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite'
        }} />

        {/* Ambient Center Radial Glow */}
        <div style={{
          position: 'absolute',
          width: '210px',
          height: '210px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,79,0,0.28) 0%, rgba(6,182,212,0.12) 45%, transparent 72%)',
          filter: 'blur(18px)',
          animation: 'thumbGlowBreath 2.8s ease-in-out infinite',
          pointerEvents: 'none'
        }} />

        {/* Top Spec HUD Badges inside Canvas */}
        <div style={{
          position: 'absolute',
          top: '18px',
          left: '20px',
          right: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          zIndex: 3,
          pointerEvents: 'none'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{
              fontSize: '10px',
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: '6px',
              background: 'rgba(255, 79, 0, 0.22)',
              border: '1px solid rgba(255, 119, 0, 0.45)',
              color: '#ffedd5',
              letterSpacing: '0.03em'
            }}>
              {aspectRatio} · {resolution}
            </span>
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: '6px',
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              color: '#e2e8f0'
            }}>
              {modelName}
            </span>
          </div>

          <span style={{
            fontSize: '10.5px',
            fontWeight: 800,
            padding: '3px 9px',
            borderRadius: '99px',
            background: 'rgba(6, 182, 212, 0.18)',
            border: '1px solid rgba(6, 182, 212, 0.4)',
            color: '#67e8f9',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontVariantNumeric: 'tabular-nums'
          }}>
            <Clock size={11} />
            {formatTimer(elapsedSec)}
          </span>
        </div>

        {/* Center Aperture Visualizer */}
        <div style={{
          position: 'relative',
          zIndex: 3,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '12px',
          maxWidth: '420px'
        }}>
          <div style={{
            position: 'relative',
            width: isMobile ? '72px' : '88px',
            height: isMobile ? '72px' : '88px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            {/* Outer segmented ring */}
            <div style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '2px solid transparent',
              borderTopColor: '#ff4f00',
              borderRightColor: '#f59e0b',
              animation: 'thumbRingCw 2.6s linear infinite'
            }} />
            {/* Inner counter-rotating cyan ring */}
            <div style={{
              position: 'absolute',
              inset: '9px',
              borderRadius: '50%',
              border: '2px dashed rgba(6, 182, 212, 0.7)',
              animation: 'thumbRingCcw 4.2s linear infinite'
            }} />
            {/* Core Lens Hub */}
            <div style={{
              width: isMobile ? '44px' : '52px',
              height: isMobile ? '44px' : '52px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, rgba(255, 79, 0, 0.92), rgba(245, 158, 11, 0.9))',
              boxShadow: '0 8px 24px rgba(255, 79, 0, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Sparkles size={isMobile ? 20 : 24} />
            </div>
          </div>

          <div>
            <div style={{
              fontSize: isMobile ? '13.5px' : '15.5px',
              fontWeight: 800,
              color: '#ffffff',
              letterSpacing: '-0.01em',
              marginBottom: '4px'
            }}>
              {generationStep || 'Synthesizing thumbnail frame...'}
            </div>
            <div style={{
              fontSize: '11.5px',
              color: '#94a3b8',
              lineHeight: 1.45,
              maxWidth: '380px'
            }}>
              "{promptPreview}"
            </div>
          </div>
        </div>

        {/* Bottom Progress Strip inside Canvas */}
        <div style={{
          position: 'absolute',
          left: '20px',
          right: '20px',
          bottom: '16px',
          zIndex: 3,
          display: 'flex',
          flexDirection: 'column',
          gap: '5px'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '10px',
            fontWeight: 700,
            color: '#cbd5e1'
          }}>
            <span>{modeLabel}</span>
            <span style={{ color: '#fb923c', fontVariantNumeric: 'tabular-nums' }}>{progressPct}%</span>
          </div>
          <div style={{
            width: '100%',
            height: '5px',
            borderRadius: '99px',
            background: 'rgba(255, 255, 255, 0.1)',
            overflow: 'hidden'
          }}>
            <div style={{
              width: `${progressPct}%`,
              height: '100%',
              borderRadius: '99px',
              background: 'linear-gradient(90deg, #ff4f00 0%, #f59e0b 55%, #06b6d4 100%)',
              transition: 'width 0.7s cubic-bezier(0.22, 1, 0.36, 1)',
              boxShadow: '0 0 12px rgba(255, 79, 0, 0.65)'
            }} />
          </div>
        </div>
      </div>

      {/* Live Multi-Stage Studio Progress Card */}
      <div style={{
        width: '100%',
        maxWidth: isMobile ? '100%' : '700px',
        padding: '12px 14px',
        borderRadius: '12px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
        gap: '8px',
        boxSizing: 'border-box'
      }}>
        {STAGES.map((stage, idx) => {
          const IconComp = stage.icon;
          const isDone = idx < activeStageIdx;
          const isActive = idx === activeStageIdx;
          return (
            <div
              key={stage.id}
              style={{
                padding: '8px 10px',
                borderRadius: '9px',
                background: isActive
                  ? 'rgba(255, 79, 0, 0.1)'
                  : (isDone ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.02)'),
                border: isActive
                  ? '1px solid rgba(255, 79, 0, 0.38)'
                  : (isDone ? '1px solid rgba(16, 185, 129, 0.28)' : '1px solid var(--border-subtle)'),
                display: 'flex',
                alignItems: 'flex-start',
                gap: '7px',
                opacity: idx > activeStageIdx ? 0.55 : 1,
                transition: 'all 0.25s ease'
              }}
            >
              <div style={{
                marginTop: '1px',
                color: isDone ? '#10b981' : (isActive ? '#ff4f00' : 'var(--text-muted)'),
                flexShrink: 0
              }}>
                {isDone ? <CheckCircle2 size={13} /> : <IconComp size={13} />}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: isDone ? '#10b981' : (isActive ? 'var(--text-primary)' : 'var(--text-secondary)'),
                  lineHeight: 1.25
                }}>
                  {stage.label}
                </div>
                <div style={{
                  fontSize: '9.5px',
                  color: 'var(--text-muted)',
                  lineHeight: 1.3,
                  marginTop: '2px'
                }}>
                  {stage.detail}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
