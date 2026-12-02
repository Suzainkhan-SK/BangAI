import React from 'react';

export default function MarqueeTicker() {
  const capabilities = [
    '6 Active AI Video Templates',
    'AI Director 1080p & 4K Pipelines',
    'Modal Cloud Stock Studio (Bang Cr & BYOK)',
    '4K AI Thumbnail Studio (T2I & I2I)',
    'Voice & Subtitle Design Studios',
    'BangAI Fiesta Multi-Model Chat',
    'Direct YouTube OAuth Publishing',
    'Google Sheets Anti-Repeat Logs',
    'Developer REST API v1 + HMAC Webhooks'
  ];

  const items = [...capabilities, ...capabilities];

  return (
    <div className="marquee-outer" style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', padding: '12px 0' }}>
      <div className="marquee-track">
        {items.map((text, idx) => (
          <div key={idx} className="marquee-item" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)', padding: '0 22px', display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#ff4f00' }} />
            <span>{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
