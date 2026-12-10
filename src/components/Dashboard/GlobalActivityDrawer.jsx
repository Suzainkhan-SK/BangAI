import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Activity, Video, MessageSquare, Columns, Image as ImageIcon,
  Film, Zap, FileText, Coins, RefreshCw, Pin, ExternalLink
} from 'lucide-react';
import { getAuthToken } from '../../utils/authClient';
import { audioEngine } from '../../audio/audioEngine';
import { BangAILogo } from '../Brand/BangAILogo';

const CATEGORY_META = {
  video:     { label: 'Video',     color: '#ff4f00', icon: Video },
  chat:      { label: 'Chat',      color: '#6366f1', icon: MessageSquare },
  arena:     { label: 'Arena',     color: '#f59e0b', icon: Columns },
  thumbnail: { label: 'Thumbnail', color: '#ec4899', icon: ImageIcon },
  stock:     { label: 'Stock',     color: '#10b981', icon: Film },
  template:  { label: 'Template',  color: '#38bdf8', icon: Zap },
  export:    { label: 'Export',    color: '#a855f7', icon: FileText },
  billing:   { label: 'Credits',   color: '#94a3b8', icon: Coins }
};

function formatTimeAgo(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(Number(ts)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function GlobalActivityDrawer({ isOpen, onClose, onNavigate, localThreads = [], localChatSessions = [] }) {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterCat, setFilterCat] = useState('ALL');
  const [search, setSearch] = useState('');

  const fetchActivities = async () => {
    const token = getAuthToken();
    setLoading(true);
    try {
      let remote = [];
      if (token) {
        const res = await fetch('/.netlify/functions/chat?action=activities&limit=60', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (Array.isArray(data.activities)) remote = data.activities;
        }
      }

      // Merge any unsynced local threads / chat sessions so offline/guest actions are visible too
      const byId = new Map(remote.map((a) => [a.id, a]));
      (localThreads || []).forEach((t) => {
        const tid = t.threadId || t.id;
        if (!tid) return;
        const key = `thread-${tid}`;
        if (byId.has(key) || (t.mode === 'CHAT' && byId.has(`chat-${tid}`))) return;
        const ts = t.updatedAt ? new Date(t.updatedAt).getTime() : (t.createdAt ? new Date(t.createdAt).getTime() : Date.now());
        byId.set(key, {
          id: key,
          category: t.mode === 'CHAT' ? 'chat' : 'video',
          title: t.name || t.title || t.rawUserInput || 'Workspace Item',
          subtitle: t.mode === 'CHAT' ? `${(t.messages || []).length} messages` : `${t.visualStyleId || 'Video'} • ${t.language || 'English'}`,
          status: t.status || 'ACTIVE',
          pinned: Boolean(t.pinned),
          route: `dashboard/t/${tid}`,
          timestamp: Number.isFinite(ts) ? ts : Date.now()
        });
      });

      (localChatSessions || []).forEach((s) => {
        if (!s?.id || byId.has(`chat-${s.id}`)) return;
        byId.set(`chat-${s.id}`, {
          id: `chat-${s.id}`,
          category: s.source === 'chat_arena' ? 'arena' : 'chat',
          title: s.title || 'Bang AI Chat',
          subtitle: `${(s.messages || []).length} messages`,
          status: s.pinned ? 'PINNED' : 'ACTIVE',
          pinned: Boolean(s.pinned),
          route: `chat/${s.id}`,
          timestamp: s.updatedAt || s.createdAt || Date.now()
        });
      });

      const merged = Array.from(byId.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setActivities(merged);
    } catch (e) {
      // Keep existing list on network hiccup
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) fetchActivities();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    return activities.filter((a) => {
      if (filterCat !== 'ALL' && a.category !== filterCat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return `${a.title} ${a.subtitle} ${a.category} ${a.status}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [activities, filterCat, search]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(0, 0, 0, 0.58)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        justifyContent: 'flex-end'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(460px, 100vw)',
          height: '100%',
          background: 'var(--bg-card)',
          borderLeft: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.45)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '14px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-sidebar)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BangAILogo size={28} rounded={8} shadow={false} />
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Global Recent Activities</span>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Videos, Chats, Arena, Studios, Exports & Credit Activity
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => {
                audioEngine.playSfx('click');
                onClose?.();
                if (typeof onNavigate === 'function') onNavigate('activities');
                else window.location.hash = '#/activities';
              }}
              className="btn-outline"
              style={{ padding: '5px 9px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#ff4f00', borderColor: 'rgba(255, 79, 0, 0.35)' }}
              title="Open full-screen Recent Activities page"
            >
              <span>Full Page</span>
              <ExternalLink size={11} />
            </button>
            <button
              type="button"
              onClick={fetchActivities}
              className="btn-outline"
              style={{ padding: '6px 8px', fontSize: '11px' }}
              title="Refresh activities"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-outline"
              style={{ padding: '6px 8px', fontSize: '11px' }}
              title="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Search & Filter Chips */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <input
            type="text"
            placeholder="Filter your activities..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: '8px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
            {['ALL', 'template', 'video', 'chat', 'arena', 'thumbnail', 'stock', 'export', 'billing'].map((cat) => {
              const active = filterCat === cat;
              const meta = CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  style={{
                    padding: '3px 9px',
                    borderRadius: '99px',
                    border: `1px solid ${active ? (meta?.color || '#ff4f00') : 'var(--border-subtle)'}`,
                    background: active ? `${meta?.color || '#ff4f00'}20` : 'transparent',
                    color: active ? (meta?.color || '#ff4f00') : 'var(--text-muted)',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {cat === 'ALL' ? `All (${activities.length})` : meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Activity Feed */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }} className="thin-scroll">
          {loading && filtered.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              Loading global activity timeline...
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              No activities match your current filter.
            </div>
          ) : (
            filtered.map((item) => {
              const meta = CATEGORY_META[item.category] || { label: item.category, color: '#6366f1', icon: Activity };
              const Icon = meta.icon;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    try { audioEngine.playSfx('click'); } catch (e) {}
                    if (item.route) {
                      if (typeof onNavigate === 'function') onNavigate(item.route);
                      else window.location.hash = `#/${item.route}`;
                    }
                    onClose?.();
                  }}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = meta.color)}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
                >
                  <div style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    background: `${meta.color}1c`,
                    border: `1px solid ${meta.color}40`,
                    color: meta.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '1px'
                  }}>
                    <Icon size={14} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{
                        fontSize: '10px', fontWeight: 800, textTransform: 'uppercase',
                        letterSpacing: '0.04em', color: meta.color
                      }}>
                        {meta.label}
                        {item.pinned ? ' • PINNED' : ''}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {formatTimeAgo(item.timestamp)}
                      </span>
                    </div>
                    <div style={{
                      fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px'
                    }}>
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div style={{
                        fontSize: '11px', color: 'var(--text-muted)',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px'
                      }}>
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                  <ExternalLink size={12} color="var(--text-muted)" style={{ marginTop: '4px', flexShrink: 0 }} />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
