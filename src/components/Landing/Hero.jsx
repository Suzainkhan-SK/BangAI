import React, { useState, useEffect } from 'react';
import {
  ArrowRight, Play, Sparkles, Monitor, Smartphone, Square,
  Volume2, VolumeX, Layers, Zap, Radio, ShieldCheck, Check
} from 'lucide-react';
import { PRESETS } from '../../data/presets';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';

export default function Hero({ onStartCreation, onOpenDemoPreset }) {
  const { isMobile } = useBreakpoint();
  const [activePreset, setActivePreset] = useState('bermuda');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [heroPrompt, setHeroPrompt] = useState(PRESETS.bermuda?.rawUserInput || '');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);

  const currentPreset = PRESETS[activePreset] || PRESETS.bermuda;
  const scenes = currentPreset?.scenes || [];
  const currentScene = scenes[activeSceneIdx] || scenes[0];

  const presetsList = [
    { id: 'bermuda', icon: '🛸', label: 'World Mysteries' },
    { id: 'tatasteve', icon: '⏳', label: 'Last 24 Hours' },
    { id: 'dragons', icon: '🐉', label: 'Mythological CGI' },
    { id: 'fruits', icon: '🍍', label: 'Stylized 3D' }
  ];

  useEffect(() => {
    if (!scenes.length) return;
    const timer = setInterval(() => {
      setActiveSceneIdx(prev => (prev + 1) % scenes.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [activePreset, scenes.length]);

  useEffect(() => {
    return () => {
      audioEngine.stopVoice?.();
    };
  }, []);

  const handlePresetSelect = (id) => {
    audioEngine.playSfx('click');
    setActivePreset(id);
    setHeroPrompt(PRESETS[id]?.rawUserInput || '');
    setActiveSceneIdx(0);
    if (isPlayingAudio) {
      audioEngine.stopVoice();
      setIsPlayingAudio(false);
    }
  };

  const handleToggleVoice = () => {
    if (isPlayingAudio) {
      audioEngine.stopVoice();
      setIsPlayingAudio(false);
    } else if (currentScene?.voiceover_text) {
      setIsPlayingAudio(true);
      audioEngine.speakVoiceover(currentScene.voiceover_text, currentPreset.voice?.id || 'adam', () => {
        setIsPlayingAudio(false);
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    audioEngine.playSfx('boom');
    onStartCreation(heroPrompt.trim() || currentPreset?.rawUserInput || 'World mysteries 5-scene cinematic video');
  };

  return (
    <section
      id="hero"
      style={{
        position: 'relative',
        paddingTop: isMobile ? '36px' : '64px',
        paddingBottom: isMobile ? '48px' : '84px',
        borderBottom: '1px solid var(--border-subtle)',
        overflow: 'hidden'
      }}
    >
      {/* Subtle minimal radial glow */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-180px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '900px',
          height: '480px',
          background: 'radial-gradient(circle, rgba(255,79,0,0.09) 0%, transparent 70%)',
          filter: 'blur(70px)',
          pointerEvents: 'none'
        }}
      />

      <div className="container" style={{ position: 'relative', zIndex: 2, maxWidth: '1180px' }}>
        {/* Centered Editorial Headline + Interactive Prompt Input */}
        <div style={{ textAlign: 'center', maxWidth: '820px', margin: '0 auto 44px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '5px 14px',
              borderRadius: '999px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              fontSize: '12px',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              marginBottom: '20px'
            }}
          >
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ff4f00' }} />
            <span>90 Welcome Credits Free · 6 Active Flagship Templates · 24h YouTube Autopilot</span>
          </div>

          <h1
            className="font-display"
            style={{
              fontSize: 'clamp(34px, 6.2vw, 62px)',
              fontWeight: 900,
              lineHeight: 1.04,
              letterSpacing: '-0.035em',
              color: 'var(--text-primary)',
              margin: '0 0 18px'
            }}
          >
            Autonomous AI Video Studio.
            <br />
            <span style={{ color: '#ff4f00' }}>Zero Manual Editing.</span>
          </h1>

          <p
            style={{
              fontSize: isMobile ? '15px' : '17.5px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              maxWidth: '640px',
              margin: '0 auto 28px'
            }}
          >
            Turn one topic into a multi-scene 75s+ AI video, Stock Studio render, 4K thumbnail,
            and scheduled YouTube Short — all governed from a single credit wallet.
          </p>

          {/* Clean Hairline Prompt Bar */}
          <form
            onSubmit={handleSubmit}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: '16px',
              padding: isMobile ? '10px' : '10px 10px 10px 16px',
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              alignItems: isMobile ? 'stretch' : 'center',
              gap: '10px',
              boxShadow: '0 20px 50px -20px rgba(0,0,0,0.35)',
              marginBottom: '16px'
            }}
          >
            <input
              type="text"
              value={heroPrompt}
              onChange={(e) => setHeroPrompt(e.target.value)}
              placeholder="Describe a mystery, historical event, or faceless channel topic..."
              aria-label="Video topic prompt"
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                color: 'var(--text-primary)',
                fontSize: '14.5px',
                outline: 'none',
                padding: isMobile ? '8px' : '4px 0'
              }}
            />
            <button
              type="submit"
              className="btn-glow"
              style={{
                padding: '12px 22px',
                borderRadius: '11px',
                fontSize: '13.5px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                whiteSpace: 'nowrap'
              }}
            >
              <span>Create Free Video</span>
              <ArrowRight size={15} />
            </button>
          </form>

          {/* Format + Preset Quick Switchers */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            {presetsList.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetSelect(p.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '99px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: activePreset === p.id ? 'var(--text-primary)' : 'var(--bg-card)',
                  color: activePreset === p.id ? 'var(--bg-app)' : 'var(--text-secondary)',
                  border: `1px solid ${activePreset === p.id ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>{p.icon}</span>
                <span>{p.label}</span>
              </button>
            ))}

            <span style={{ color: 'var(--border-medium)', margin: '0 2px' }}>|</span>

            {[
              { id: '9:16', icon: Smartphone },
              { id: '16:9', icon: Monitor },
              { id: '1:1', icon: Square }
            ].map((fmt) => {
              const Icon = fmt.icon;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setAspectRatio(fmt.id); }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '99px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: aspectRatio === fmt.id ? 'rgba(255,79,0,0.12)' : 'transparent',
                    color: aspectRatio === fmt.id ? '#ff6d2b' : 'var(--text-muted)',
                    border: `1px solid ${aspectRatio === fmt.id ? 'rgba(255,79,0,0.4)' : 'var(--border-subtle)'}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Icon size={12} />
                  <span>{fmt.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Minimal Interactive Director Preview Stage */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '20px',
            padding: isMobile ? '16px' : '24px',
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.15fr 0.85fr',
            gap: '22px',
            alignItems: 'center'
          }}
        >
          {/* Left: Storyboard Scene Prompt + Audio Preview */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  Scene {(currentScene?.scene_number ?? activeSceneIdx + 1)} of {scenes.length || 5}
                </span>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>· {currentPreset?.title}</span>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className="btn-outline"
                  style={{ padding: '5px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  {isPlayingAudio ? <VolumeX size={13} color="#ff6d2b" /> : <Volume2 size={13} />}
                  <span>{isPlayingAudio ? 'Stop Audio' : 'Hear Narration'}</span>
                </button>
                {typeof onOpenDemoPreset === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenDemoPreset(activePreset)}
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '11.5px' }}
                  >
                    Inspect Storyboard
                  </button>
                )}
              </div>
            </div>

            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '5px' }}>NARRATION SCRIPT</div>
              <div style={{ fontSize: '14px', lineHeight: 1.55, color: 'var(--text-primary)', fontWeight: 600 }}>
                “{currentScene?.voiceover_text || currentPreset?.rawUserInput}”
              </div>
            </div>

            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '5px' }}>VISUAL DIRECTOR PROMPT ({aspectRatio})</div>
              <div style={{ fontSize: '12.5px', lineHeight: 1.5, color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace' }}>
                {currentScene?.video_prompt || 'Photorealistic 5-scene AI video synthesis with synchronized audio and burned-in captions.'}
              </div>
            </div>

            {/* Scene stepper dots */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {scenes.map((sc, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveSceneIdx(i)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: activeSceneIdx === i ? '#ff4f00' : 'var(--bg-input)',
                    color: activeSceneIdx === i ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  Act {i + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Clean Platform Architecture Capability Snapshot */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              { icon: Zap, title: '6 Production AI Templates', desc: 'World Mysteries, Last 24 Hours, 3-AM Horror, Time Travel Influencer, Ghar Ki Kahani, Islamic Stories.' },
              { icon: Layers, title: 'Stock Studio (Bang Cloud)', desc: 'Run with Bang API Credits or bring personal BYOK keys (Starter+).' },
              { icon: Radio, title: '24h Autonomous Autopilot', desc: 'Scheduled YouTube publishing with Google Sheets topic anti-repeat lock.' },
              { icon: ShieldCheck, title: 'Automatic Credit Refunds', desc: 'Failed renders refund reserved credits & BYOK monthly slots automatically.' }
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <div
                  key={i}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px'
                  }}
                >
                  <Icon size={16} color="#ff6d2b" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{item.title}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.45 }}>{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
