import React, { useState } from 'react';
import { ArrowRight, ExternalLink, Volume2, VolumeX } from 'lucide-react';
import { PRESETS } from '../../data/presets';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

const SHOWCASE_CARDS = [
  {
    id: 'bermuda',
    category: 'mysteries',
    icon: '🛸',
    title: 'World Mysteries & Paranormal',
    desc: 'Paranormal & mysterious anomalies with photorealistic 5-scene storytelling and cliffhanger pacing.',
    specs: '75s+ · 5 Scenes · 1080p',
    voiceId: 'adam',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc?si=a5xHNd5fSDyfAny9'
  },
  {
    id: 'tatasteve',
    category: 'stories',
    icon: '⏳',
    title: 'Last 24 Hours [True Stories]',
    desc: 'Dramatic final-24-hour historical breakdowns with empathetic narration and cohesive archival visuals.',
    specs: '75s+ · 5 Scenes · 1080p',
    voiceId: 'marcus',
    youtubeUrl: 'https://youtube.com/shorts/1ySvtrgDTnE?si=pMbTnIisLg7ftrg-'
  },
  {
    id: 'horror',
    presetKey: 'bermuda',
    icon: '👻',
    category: 'horror',
    title: '3-AM Horror & Paranormal',
    desc: 'Bone-chilling psychological stories, suspense sound design, and dark moody vertical cinematography.',
    specs: '75s+ · 5 Scenes · 1080p',
    voiceId: 'adam',
    youtubeUrl: 'https://youtube.com/shorts/vOb4jIQkAOY?si=bPQqp7MGmRkW00uF'
  },
  {
    id: 'timetravel',
    presetKey: 'dragons',
    icon: '🧭',
    category: 'stories',
    title: 'Time Travel Influencer',
    desc: 'Native Hindi dialogue POV vlogger traveling across eras with character & face lock support.',
    specs: '75s · 5 Scenes · 480p Native Voice',
    voiceId: 'adam',
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk'
  },
  {
    id: 'family',
    presetKey: 'tatasteve',
    icon: '🎭',
    category: 'stories',
    title: 'Ghar Ki Kahani [Family Drama]',
    desc: 'Multi-character serial Indian family micro-drama with consistent saved cast photos.',
    specs: '75s · 5 Scenes · Serial Drama',
    voiceId: 'marcus',
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk'
  },
  {
    id: 'islamic',
    presetKey: 'bermuda',
    icon: '🕌',
    category: 'mysteries',
    title: 'Islamic Stories [Hindi]',
    desc: 'Verified sources, full honorifics, Devanagari voice synthesis, and luminous sacred figure rules.',
    specs: '75s · 5 Scenes · 1080p',
    voiceId: 'adam',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc'
  }
];

export default function Showcase({ onSelectPreset }) {
  const { isMobile } = useBreakpoint();
  const [filter, setFilter] = useState('all');
  const [playingId, setPlayingId] = useState(null);

  const visibleCards = filter === 'all'
    ? SHOWCASE_CARDS
    : SHOWCASE_CARDS.filter(c => c.category === filter);

  const handleToggleVoice = (card) => {
    if (playingId === card.id) {
      audioEngine.stopVoice();
      setPlayingId(null);
      return;
    }
    const preset = PRESETS[card.presetKey || card.id] || PRESETS.bermuda;
    const sampleText = preset?.scenes?.[0]?.voiceover_text || card.desc;
    setPlayingId(card.id);
    audioEngine.speakVoiceover(sampleText, card.voiceId || 'adam', () => setPlayingId(null));
  };

  return (
    <section id="showcase" style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <ScrollReveal>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '32px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
                PRODUCTION FORMATS
              </div>
              <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 38px)', fontWeight: 800, letterSpacing: '-0.025em', margin: 0, color: 'var(--text-primary)' }}>
                Built-In Viral Formats Ready to Run
              </h2>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Formats' },
                { id: 'mysteries', label: 'Mysteries & Sacred' },
                { id: 'stories', label: 'True Stories & Drama' },
                { id: 'horror', label: 'Horror' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setFilter(tab.id); }}
                  style={{
                    padding: '6px 13px', borderRadius: '99px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                    background: filter === tab.id ? 'var(--text-primary)' : 'var(--bg-card)',
                    color: filter === tab.id ? 'var(--bg-app)' : 'var(--text-secondary)',
                    border: `1px solid ${filter === tab.id ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </ScrollReveal>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {visibleCards.map((card, idx) => (
            <ScrollReveal key={card.id} delay={idx * 65}>
              <div style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '18px',
                padding: '22px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontSize: '24px' }}>{card.icon}</span>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', padding: '3px 9px', borderRadius: '99px', background: 'var(--bg-input)' }}>
                      {card.specs}
                    </span>
                  </div>
                  <h3 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 8px', color: 'var(--text-primary)' }}>
                    {card.title}
                  </h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                    {card.desc}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleVoice(card)}
                      className="btn-outline"
                      style={{ padding: '6px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      {playingId === card.id ? <VolumeX size={13} color="#ff6d2b" /> : <Volume2 size={13} />}
                      <span>{playingId === card.id ? 'Stop' : 'Sample'}</span>
                    </button>
                    {card.youtubeUrl && (
                      <a
                        href={card.youtubeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline"
                        style={{ padding: '6px 10px', fontSize: '11.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <span>Watch Short</span>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  {typeof onSelectPreset === 'function' && (
                    <button
                      type="button"
                      onClick={() => onSelectPreset(card.presetKey || card.id)}
                      style={{ background: 'none', border: 'none', color: '#ff6d2b', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <span>Open Studio</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
