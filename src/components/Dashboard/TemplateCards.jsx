import React from 'react';
import {
  Sparkles,
  ArrowRight,
  TrendingUp,
  Compass,
  Brain,
  Briefcase,
  Clapperboard
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';

export default function TemplateCards({ onSelectTemplate, onSelectPreset, user }) {
  const handleSelect = (item) => {
    audioEngine.playSfx('click');
    if (typeof onSelectTemplate === 'function') {
      onSelectTemplate(item);
    } else if (typeof onSelectPreset === 'function') {
      onSelectPreset(item.id);
    }
  };

  const firstName = String(user?.name || '').trim().split(/\s+/)[0] || '';
  const greetingName = firstName ? firstName : 'Creator';

  const templates = [
    {
      id: 'bermuda',
      icon: Compass,
      title: 'Bermuda Triangle Flight 19',
      category: 'VIRAL MYSTERY',
      accentColor: '#ff4f00',
      prompt: 'Unsolved disappearance of Flight 19 in Bermuda Triangle with cockpit radio static and timeline facts.',
      voice: 'adam',
      style: 'cinematic',
      stats: '1.8M avg'
    },
    {
      id: 'psychology',
      icon: Brain,
      title: '3 Dark Psychology Secrets',
      category: 'MIND HACK',
      accentColor: '#0284c7',
      prompt: '3 subtle psychological behaviors that command instant authority and respect in under 60 seconds.',
      voice: 'josh',
      style: 'dark',
      stats: '2.4M avg'
    },
    {
      id: 'billionaire',
      icon: Briefcase,
      title: 'From ₹50 to 3 Factories',
      category: 'FOUNDER STORY',
      accentColor: '#059669',
      prompt: 'Dramatic motivational story of an Indian tea seller who built an exports empire starting with ₹50.',
      voice: 'adam',
      style: 'cinematic',
      stats: '5.1M avg'
    }
  ];

  const quickChips = [
    {
      id: 'chip-space',
      label: 'NASA Voyager Secret',
      prompt: 'True story of what Voyager 1 recorded beyond the heliosphere in Hinglish with eerie space ambience',
      voice: 'adam',
      style: 'cinematic'
    },
    {
      id: 'chip-history',
      label: 'Lost Chola Empire',
      prompt: 'How the ancient Chola navy ruled Southeast Asia 1000 years ago — cinematic 5-act story in Hindi',
      voice: 'adam',
      style: 'cinematic'
    },
    {
      id: 'chip-ai',
      label: 'Midnight Train 1994',
      prompt: 'Eerie 3-AM true horror mystery of a phantom midnight train spotted at an abandoned hill station',
      voice: 'josh',
      style: 'dark'
    }
  ];

  return (
    <div style={{
      width: '100%',
      maxWidth: '880px',
      margin: '0 auto',
      textAlign: 'center',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '18px'
    }}>
      {/* Studio Greeting Header */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
        <div
          className="font-mono"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '4px 12px',
            borderRadius: '99px',
            background: 'var(--bg-pill)',
            border: '1px solid var(--border-subtle)',
            fontSize: '10.5px',
            fontWeight: 700,
            letterSpacing: '0.07em',
            color: 'var(--text-secondary)',
            textTransform: 'uppercase'
          }}
        >
          <span style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: '#10b981',
            boxShadow: '0 0 8px rgba(16, 185, 129, 0.7)'
          }} />
          <span>5-Scene Director · 1080p Studio Pipeline</span>
        </div>

        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(28px, 4.4vw, 40px)',
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.035em',
            margin: 0,
            color: 'var(--text-primary)'
          }}
        >
          Hello,{' '}
          <span style={{ color: '#ff4f00' }}>
            {greetingName}
          </span>
        </h1>

        <p style={{
          fontSize: '13.5px',
          fontWeight: 500,
          color: 'var(--text-secondary)',
          maxWidth: '520px',
          margin: 0,
          lineHeight: 1.5
        }}>
          Choose a high-retention premise below or type any custom video idea in the composer.
        </p>
      </div>

      {/* Prompt Inspiration Cards — aligned with composer width */}
      <div style={{ width: '100%' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px',
          padding: '0 2px'
        }}>
          <span
            className="font-mono"
            style={{
              fontSize: '10.5px',
              fontWeight: 700,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              flexShrink: 0
            }}
          >
            <Clapperboard size={12} color="#ff4f00" />
            <span>Start from a proven premise</span>
          </span>

          <div
            className="rail"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flexWrap: 'nowrap',
              overflowX: 'auto',
              maxWidth: '100%'
            }}
          >
            {quickChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleSelect(chip)}
                style={{
                  background: 'var(--bg-pill)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '99px',
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                <Sparkles size={10} color="#ff4f00" />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(245px, 100%), 1fr))',
          gap: '12px',
          width: '100%'
        }}>
          {templates.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelect(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(item);
                  }
                }}
                className="bang-template-card"
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '9px',
                      background: `${item.accentColor}16`,
                      border: `1px solid ${item.accentColor}35`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: item.accentColor
                    }}>
                      <Icon size={16} strokeWidth={2.2} />
                    </div>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '9.5px',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: `${item.accentColor}14`,
                        color: item.accentColor,
                        border: `1px solid ${item.accentColor}30`
                      }}
                    >
                      {item.category}
                    </span>
                  </div>

                  <h4 style={{
                    fontSize: '14px',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    margin: '0 0 5px 0',
                    letterSpacing: '-0.015em'
                  }}>
                    {item.title}
                  </h4>

                  <p style={{
                    fontSize: '12px',
                    color: 'var(--text-secondary)',
                    margin: 0,
                    lineHeight: 1.48,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden'
                  }}>
                    {item.prompt}
                  </p>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: '12px',
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border-subtle)',
                  fontSize: '11px',
                  color: 'var(--text-muted)'
                }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                    <TrendingUp size={12} color="#10b981" />
                    {item.stats}
                  </span>
                  <span style={{
                    color: '#ff4f00',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    Use Prompt <ArrowRight size={12} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
