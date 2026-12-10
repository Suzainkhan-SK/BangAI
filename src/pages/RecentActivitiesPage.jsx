import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity, Video, MessageSquare, Columns, Image as ImageIcon,
  Film, Zap, FileText, Coins, RefreshCw, Pin, ExternalLink,
  Search, X, ArrowLeft, ChevronDown, ChevronUp, CheckCircle2,
  AlertTriangle, Clock, Download, Play, RotateCcw, Sparkles,
  Calendar, Wallet
} from 'lucide-react';
import { getAuthToken } from '../utils/authClient';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';

const CATEGORY_META = {
  template:  { label: 'AI Templates',  color: '#0ea5e9', icon: Zap },
  video:     { label: 'Videos',        color: '#ff4f00', icon: Video },
  chat:      { label: 'AI Chat',       color: '#6366f1', icon: MessageSquare },
  arena:     { label: 'Model Arena',   color: '#f59e0b', icon: Columns },
  thumbnail: { label: 'Thumbnails',    color: '#ec4899', icon: ImageIcon },
  stock:     { label: 'Stock Studio',  color: '#10b981', icon: Film },
  export:    { label: 'Exports',       color: '#a855f7', icon: FileText },
  billing:   { label: 'Credits',       color: '#64748b', icon: Coins }
};

const CATEGORY_ORDER = ['ALL', 'template', 'video', 'chat', 'arena', 'thumbnail', 'stock', 'export', 'billing'];

const FAILED_STATES = new Set(['FAILED', 'RENDER_FAILED', 'UPLOAD_FAILED', 'EXECUTION_TIMEOUT', 'ERROR']);
const RUNNING_STATES = new Set(['GENERATING', 'STARTED', 'DISPATCHED', 'PROCESSING', 'WAITING', 'RENDERING', 'GENERATING_SCENES', 'UPLOADING', 'UPLOADING_YOUTUBE']);
const SUCCESS_STATES = new Set(['COMPLETED', 'UPLOADED', 'CREDITED', 'SETTLED', 'PINNED', 'ACTIVE']);

function formatRelativeTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(Number(ts)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatExactClock(ts) {
  if (!ts) return '';
  try {
    return new Date(Number(ts)).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatExactDateTime(ts) {
  if (!ts) return '';
  try {
    return new Date(Number(ts)).toLocaleString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function getStatusBadgeMeta(item) {
  const st = String(item?.status || '').toUpperCase();
  if (item?.youtubeUrl && !FAILED_STATES.has(st)) {
    return { label: 'YouTube Live', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: CheckCircle2 };
  }
  if (st === 'REFUNDED') {
    return { label: 'Refunded', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: RotateCcw };
  }
  if (FAILED_STATES.has(st)) {
    return { label: st === 'UPLOAD_FAILED' ? 'Upload Failed' : 'Failed', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)', icon: AlertTriangle };
  }
  if (RUNNING_STATES.has(st)) {
    return { label: 'In Progress', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', icon: Clock };
  }
  if (st === 'RESERVED') {
    return { label: 'Reserved', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', icon: Clock };
  }
  if (st === 'CREDITED') {
    return { label: 'Credited', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: CheckCircle2 };
  }
  if (st === 'PINNED') {
    return { label: 'Pinned', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', icon: Pin };
  }
  if (st === 'SETTLED') {
    return { label: 'Settled', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)', icon: CheckCircle2 };
  }
  return { label: st ? (st.charAt(0) + st.slice(1).toLowerCase()) : 'Completed', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: CheckCircle2 };
}

function readLocalWorkspaceFallbacks(user) {
  const uid = user?.id || user?.userId || user?._id || '';
  const items = [];
  try {
    const tKey = uid ? `shortsai_threads_${uid}` : 'shortsai_all_threads';
    const threads = JSON.parse(localStorage.getItem(tKey) || '[]');
    if (Array.isArray(threads)) {
      threads.forEach((t) => {
        const tid = t.threadId || t.id;
        if (!tid) return;
        const ts = t.updatedAt ? new Date(t.updatedAt).getTime() : (t.createdAt ? new Date(t.createdAt).getTime() : 0);
        const isChat = t.mode === 'CHAT' || t.status === 'CHAT';
        items.push({
          id: `${t.templateId ? 'tmpl' : 'thread'}-${tid}`,
          category: isChat ? 'chat' : (t.templateId ? 'template' : 'video'),
          title: t.name || t.title || t.rawUserInput || 'Workspace Item',
          subtitle: isChat
            ? `${(t.messages || []).length} messages • Dashboard Chat`
            : `${t.language || 'English'} • ${t.visualStyleId || 'Cinematic'}${t.channelTitle ? ` • 📺 ${t.channelTitle}` : ''}`,
          channelTitle: t.channelTitle || '',
          youtubeUrl: t.youtubeUrl || '',
          videoUrl: t.videoUrl || '',
          thumbnailUrl: t.scenes?.[0]?.imageUrl || '',
          status: String(t.status || 'COMPLETED').toUpperCase(),
          pinned: Boolean(t.pinned),
          route: `dashboard/t/${tid}`,
          timestamp: Number.isFinite(ts) && ts > 0 ? ts : Date.now()
        });
      });
    }
  } catch {}
  return items;
}

export default function RecentActivitiesPage({ user, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const [activities, setActivities] = useState([]);
  const [serverSummary, setServerSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterCat, setFilterCat] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [groupByDay, setGroupByDay] = useState(true);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [previewImage, setPreviewImage] = useState(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);

  const loadActivities = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const token = getAuthToken();
      let remote = [];
      let summary = null;
      if (token) {
        const res = await fetch('/.netlify/functions/chat?action=activities&limit=160', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (Array.isArray(data.activities)) remote = data.activities;
          if (data.summary) summary = data.summary;
        }
      }

      const byId = new Map(remote.map(a => [a.id, a]));
      const localFallbacks = readLocalWorkspaceFallbacks(user);
      localFallbacks.forEach((loc) => {
        if (!byId.has(loc.id)) {
          byId.set(loc.id, loc);
        }
      });

      const merged = Array.from(byId.values())
        .filter(a => Number(a.timestamp || 0) > 0)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      setActivities(merged);
      setServerSummary(summary);
      setLastRefreshedAt(Date.now());
    } catch (err) {
      console.warn('[RecentActivitiesPage] Failed to load activities:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadActivities(false);
  }, [loadActivities]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const navigateTarget = (route) => {
    if (!route) return;
    audioEngine.playSfx('click');
    if (typeof onNavigate === 'function') onNavigate(route);
    else window.location.hash = `#/${route}`;
  };

  const categoryCounts = useMemo(() => {
    const counts = { ALL: activities.length };
    activities.forEach((a) => {
      counts[a.category] = (counts[a.category] || 0) + 1;
    });
    return counts;
  }, [activities]);

  const metrics = useMemo(() => {
    const total = activities.length;
    const videosAndTemplates = (categoryCounts.template || 0) + (categoryCounts.video || 0) + (categoryCounts.stock || 0);
    const chatsAndStudios = (categoryCounts.chat || 0) + (categoryCounts.arena || 0) + (categoryCounts.thumbnail || 0) + (categoryCounts.export || 0);
    const youtubeLive = activities.filter(a => Boolean(a.youtubeUrl)).length;
    const pinned = activities.filter(a => Boolean(a.pinned)).length;
    const creditsSpent = serverSummary?.creditsSpent ?? activities.reduce((acc, a) => (
      a.category === 'billing' && (a.creditDelta || 0) < 0 && a.txType !== 'debit_reserve'
        ? acc + Math.abs(a.creditDelta || 0)
        : acc
    ), 0);
    const creditsRefunded = serverSummary?.creditsRefunded ?? activities.reduce((acc, a) => (
      a.category === 'billing' && (a.creditDelta || 0) > 0 && /refund/i.test(a.txType || '')
        ? acc + (a.creditDelta || 0)
        : acc
    ), 0);
    return { total, videosAndTemplates, chatsAndStudios, youtubeLive, pinned, creditsSpent, creditsRefunded };
  }, [activities, categoryCounts, serverSummary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (filterCat !== 'ALL' && a.category !== filterCat) return false;
      const st = String(a.status || '').toUpperCase();
      if (statusFilter === 'COMPLETED') {
        if (!SUCCESS_STATES.has(st) && !a.youtubeUrl) return false;
      } else if (statusFilter === 'RUNNING') {
        if (!RUNNING_STATES.has(st)) return false;
      } else if (statusFilter === 'FAILED') {
        if (!FAILED_STATES.has(st) && st !== 'REFUNDED') return false;
      } else if (statusFilter === 'PINNED') {
        if (!a.pinned) return false;
      }
      if (q) {
        const hay = `${a.title || ''} ${a.subtitle || ''} ${a.topic || ''} ${a.category || ''} ${a.templateName || ''} ${a.channelTitle || ''} ${a.model || ''} ${a.status || ''} ${a.referenceId || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [activities, filterCat, statusFilter, search]);

  const groupedTimeline = useMemo(() => {
    if (!groupByDay) {
      return [{ key: 'all', title: `All Matching Activities`, items: filtered }];
    }
    const oneDay = 24 * 60 * 60 * 1000;
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const startOfYesterday = startOfToday - oneDay;
    const startOf7Days = startOfToday - 6 * oneDay;

    const buckets = { today: [], yesterday: [], last7: [], earlier: [] };
    filtered.forEach((item) => {
      const ts = Number(item.timestamp || 0);
      if (ts >= startOfToday) buckets.today.push(item);
      else if (ts >= startOfYesterday) buckets.yesterday.push(item);
      else if (ts >= startOf7Days) buckets.last7.push(item);
      else buckets.earlier.push(item);
    });

    return [
      { key: 'today', title: 'Today', items: buckets.today },
      { key: 'yesterday', title: 'Yesterday', items: buckets.yesterday },
      { key: 'last7', title: 'Previous 7 Days', items: buckets.last7 },
      { key: 'earlier', title: 'Earlier', items: buckets.earlier }
    ].filter(g => g.items.length > 0);
  }, [filtered, groupByDay]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    audioEngine.playSfx('click');
    const headers = ['Timestamp', 'Category', 'Title', 'Details', 'Status', 'Channel', 'Model', 'Credits', 'Route'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      headers.join(','),
      ...filtered.map(a => [
        a.timestamp ? new Date(a.timestamp).toISOString() : '',
        CATEGORY_META[a.category]?.label || a.category,
        a.title || '',
        a.subtitle || '',
        a.status || '',
        a.channelTitle || '',
        a.model || '',
        a.creditDelta ?? (a.creditCost ? -Math.abs(a.creditCost) : ''),
        a.route || ''
      ].map(esc).join(','))
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bangai-recent-activities-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{
      minHeight: 'calc(100vh - var(--nav-h, 58px))',
      backgroundColor: 'var(--bg-app)',
      color: 'var(--text-primary)',
      padding: isMobile ? '16px 12px 56px' : '28px 32px 72px'
    }}>
      <div style={{ maxWidth: '1240px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: isMobile ? '16px' : '22px' }}>

        {/* ─── TOP HERO BAR ─── */}
        <div style={{
          display: 'flex',
          alignItems: isMobile ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          flexDirection: isMobile ? 'column' : 'row',
          gap: '14px',
          paddingBottom: '16px',
          borderBottom: '1px solid var(--border-subtle)'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigateTarget('dashboard')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '5px 11px', borderRadius: '99px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)', fontSize: '11.5px', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <ArrowLeft size={13} />
                <span>Back to Dashboard</span>
              </button>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                padding: '4px 10px', borderRadius: '99px',
                background: 'rgba(255, 79, 0, 0.1)', border: '1px solid rgba(255, 79, 0, 0.28)',
                color: '#ff4f00', fontSize: '11px', fontWeight: 700
              }}>
                <Activity size={11} />
                Global Activity Feed
              </span>
              {lastRefreshedAt && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Synced {formatRelativeTime(lastRefreshedAt)}
                </span>
              )}
            </div>

            <div>
              <h1 className="font-display" style={{
                margin: 0,
                fontSize: isMobile ? '22px' : 'clamp(24px, 3vw, 31px)',
                fontWeight: 800,
                letterSpacing: '-0.025em',
                color: 'var(--text-primary)'
              }}>
                Recent Activities
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: isMobile ? '12.5px' : '13.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Unified full-screen timeline of your AI Templates, Video Renders, Bang AI Chats, Model Arena, Thumbnails, Stock Studio, Exports, and Credit Transactions.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setGroupByDay(prev => !prev)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: '10px',
                background: groupByDay ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-card)',
                border: `1px solid ${groupByDay ? 'rgba(99, 102, 241, 0.35)' : 'var(--border-subtle)'}`,
                color: groupByDay ? '#818cf8' : 'var(--text-secondary)',
                fontSize: '12px', fontWeight: 700, cursor: 'pointer'
              }}
            >
              <Calendar size={13} />
              <span>{groupByDay ? 'Grouped by Day' : 'Flat Timeline'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!filtered.length}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: '10px',
                background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 700,
                cursor: filtered.length ? 'pointer' : 'not-allowed', opacity: filtered.length ? 1 : 0.5
              }}
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => { audioEngine.playSfx('click'); loadActivities(true); }}
              disabled={refreshing}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '8px 14px', borderRadius: '10px',
                background: 'var(--accent-primary, #ff4f00)', border: 'none',
                color: '#ffffff', fontSize: '12px', fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* ─── SUMMARY KPI CARDS ─── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, minmax(0, 1fr))',
          gap: '12px'
        }}>
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
              <span>Total Events</span>
              <Activity size={14} color="#ff4f00" />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>{metrics.total}</div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {metrics.pinned > 0 ? `${metrics.pinned} pinned in workspace` : 'All studios & timelines synced'}
            </div>
          </div>

          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
              <span>Video Productions</span>
              <Video size={14} color="#0ea5e9" />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>{metrics.videosAndTemplates}</div>
            <div style={{ fontSize: '11.5px', color: metrics.youtubeLive > 0 ? '#10b981' : 'var(--text-muted)', fontWeight: metrics.youtubeLive > 0 ? 600 : 400 }}>
              {metrics.youtubeLive} published directly to YouTube
            </div>
          </div>

          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
              <span>Chats &amp; Studios</span>
              <Sparkles size={14} color="#8b5cf6" />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>{metrics.chatsAndStudios}</div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {categoryCounts.chat || 0} chats · {categoryCounts.thumbnail || 0} thumbnails · {categoryCounts.arena || 0} arena
            </div>
          </div>

          <div
            onClick={() => navigateTarget('wallet')}
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px',
              cursor: 'pointer', transition: 'border-color 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#10b981'; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
              <span>Credits Flow</span>
              <Wallet size={14} color="#10b981" />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {metrics.creditsSpent} <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>Cr used</span>
            </div>
            <div style={{ fontSize: '11.5px', color: metrics.creditsRefunded > 0 ? '#10b981' : 'var(--text-muted)', fontWeight: metrics.creditsRefunded > 0 ? 600 : 400 }}>
              {metrics.creditsRefunded > 0 ? `+${metrics.creditsRefunded} Cr auto-refunded · Open Wallet ↗` : 'Open Credit Wallet ↗'}
            </div>
          </div>
        </div>

        {/* ─── SEARCH, CATEGORY & STATUS FILTER TOOLBAR ─── */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '16px',
          padding: isMobile ? '12px' : '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: '10px' }}>
            {/* Search Box */}
            <div style={{ position: 'relative', flex: 1, minWidth: isMobile ? '100%' : '260px' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search by title, topic, YouTube channel, AI model, reference ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%', padding: '9px 32px 9px 34px',
                  borderRadius: '10px', background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)', color: 'var(--text-primary)',
                  fontSize: '12.5px', outline: 'none', boxSizing: 'border-box'
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  style={{
                    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 0
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Status Filter Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Status' },
                { id: 'COMPLETED', label: 'Completed' },
                { id: 'RUNNING', label: 'In Progress' },
                { id: 'FAILED', label: 'Failed / Refunded' },
                { id: 'PINNED', label: 'Pinned' }
              ].map((s) => {
                const active = statusFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setStatusFilter(s.id); }}
                    style={{
                      padding: '6px 11px', borderRadius: '99px',
                      border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                      background: active ? 'var(--text-primary)' : 'var(--bg-input)',
                      color: active ? 'var(--bg-app)' : 'var(--text-secondary)',
                      fontSize: '11.5px', fontWeight: active ? 700 : 600, cursor: 'pointer'
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {CATEGORY_ORDER.map((cat) => {
              const active = filterCat === cat;
              const meta = CATEGORY_META[cat];
              const count = categoryCounts[cat] || 0;
              const CatIcon = meta?.icon || Activity;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setFilterCat(cat); }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '6px 12px', borderRadius: '99px',
                    border: `1px solid ${active ? (meta?.color || '#ff4f00') : 'var(--border-subtle)'}`,
                    background: active ? `${meta?.color || '#ff4f00'}1c` : 'var(--bg-input)',
                    color: active ? (meta?.color || '#ff4f00') : 'var(--text-secondary)',
                    fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <CatIcon size={12} />
                  <span>{cat === 'ALL' ? 'All' : meta.label}</span>
                  <span style={{
                    fontSize: '10px', fontWeight: 800, padding: '0 5px', borderRadius: '99px',
                    background: active ? `${meta?.color || '#ff4f00'}25` : 'var(--bg-card)',
                    color: active ? (meta?.color || '#ff4f00') : 'var(--text-muted)'
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── GROUPED ACTIVITY TIMELINE ─── */}
        {loading && filtered.length === 0 ? (
          <div style={{
            padding: '64px 20px', textAlign: 'center',
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '16px',
            color: 'var(--text-muted)', fontSize: '13.5px'
          }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px', color: '#ff4f00' }} />
            <div>Loading your global activity history across all Bang AI workspaces...</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{
            padding: '56px 20px', textAlign: 'center',
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '16px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px'
          }}>
            <Activity size={28} color="var(--text-muted)" />
            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              No activities match your filters
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Try clearing your search or switching back to All Categories &amp; Statuses.
            </div>
            {(filterCat !== 'ALL' || statusFilter !== 'ALL' || search) && (
              <button
                type="button"
                onClick={() => { setFilterCat('ALL'); setStatusFilter('ALL'); setSearch(''); }}
                style={{
                  marginTop: '4px', padding: '7px 14px', borderRadius: '99px',
                  background: 'var(--accent-primary, #ff4f00)', border: 'none',
                  color: '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {groupedTimeline.map((group) => (
              <div key={group.key} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {group.title}
                  </span>
                  <span style={{
                    fontSize: '10.5px', fontWeight: 700, padding: '1px 7px', borderRadius: '99px',
                    background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)'
                  }}>
                    {group.items.length}
                  </span>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                  {group.items.map((item) => {
                    const meta = CATEGORY_META[item.category] || { label: item.category, color: '#6366f1', icon: Activity };
                    const Icon = meta.icon;
                    const stBadge = getStatusBadgeMeta(item);
                    const StatusIcon = stBadge.icon;
                    const isExpanded = expandedIds.has(item.id);
                    const creditValue = item.creditDelta !== undefined
                      ? item.creditDelta
                      : (item.creditCost ? -Math.abs(Number(item.creditCost)) : null);

                    return (
                      <div
                        key={item.id}
                        style={{
                          background: 'var(--bg-card)',
                          border: `1px solid ${isExpanded ? `${meta.color}66` : 'var(--border-subtle)'}`,
                          borderRadius: '14px',
                          padding: isMobile ? '12px' : '14px 16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          transition: 'border-color 0.15s ease'
                        }}
                      >
                        <div style={{
                          display: 'flex',
                          alignItems: isMobile ? 'flex-start' : 'center',
                          justifyContent: 'space-between',
                          flexDirection: isMobile ? 'column' : 'row',
                          gap: '12px'
                        }}>
                          {/* Left Media / Icon + Text */}
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: 0, width: '100%' }}>
                            {item.thumbnailUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: item.thumbnailUrl, title: item.title })}
                                style={{
                                  width: '48px', height: '48px', borderRadius: '10px',
                                  overflow: 'hidden', border: `1px solid ${meta.color}44`,
                                  padding: 0, cursor: 'pointer', flexShrink: 0, background: '#0b0f19'
                                }}
                                title="Click to inspect preview"
                              >
                                <img
                                  src={item.thumbnailUrl}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              </button>
                            ) : (
                              <div style={{
                                width: '44px', height: '44px', borderRadius: '11px',
                                background: `${meta.color}18`, border: `1px solid ${meta.color}38`,
                                color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                flexShrink: 0
                              }}>
                                <Icon size={19} />
                              </div>
                            )}

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                <span style={{
                                  fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em',
                                  color: meta.color, background: `${meta.color}14`,
                                  padding: '2px 7px', borderRadius: '99px'
                                }}>
                                  {meta.label}
                                </span>

                                <span style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                                  fontSize: '10.5px', fontWeight: 700,
                                  color: stBadge.color, background: stBadge.bg,
                                  padding: '2px 8px', borderRadius: '99px'
                                }}>
                                  <StatusIcon size={11} />
                                  <span>{stBadge.label}</span>
                                </span>

                                {item.channelTitle && (
                                  <span style={{
                                    fontSize: '10.5px', fontWeight: 600,
                                    color: 'var(--text-secondary)', background: 'var(--bg-input)',
                                    border: '1px solid var(--border-subtle)', padding: '1px 7px', borderRadius: '99px'
                                  }}>
                                    📺 {item.channelTitle}
                                  </span>
                                )}

                                {item.model && (
                                  <span style={{
                                    fontSize: '10.5px', fontWeight: 600,
                                    color: '#818cf8', background: 'rgba(99, 102, 241, 0.1)',
                                    padding: '1px 7px', borderRadius: '99px'
                                  }}>
                                    {item.model}
                                  </span>
                                )}

                                {item.pinned && (
                                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#f59e0b' }}>
                                    📌 Pinned
                                  </span>
                                )}
                              </div>

                              <div
                                onClick={() => navigateTarget(item.route)}
                                style={{
                                  fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)',
                                  cursor: item.route ? 'pointer' : 'default',
                                  lineHeight: 1.35, wordBreak: 'break-word'
                                }}
                              >
                                {item.title}
                              </div>

                              {item.subtitle && (
                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right Time, Credits & Quick Actions */}
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap',
                            flexShrink: 0,
                            width: isMobile ? '100%' : 'auto',
                            justifyContent: isMobile ? 'space-between' : 'flex-end'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {creditValue !== null && creditValue !== 0 && (
                                <span style={{
                                  fontSize: '11.5px', fontWeight: 800, padding: '3px 8px', borderRadius: '99px',
                                  background: creditValue > 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.14)',
                                  color: creditValue > 0 ? '#10b981' : 'var(--text-secondary)'
                                }}>
                                  {creditValue > 0 ? `+${creditValue}` : creditValue} Cr
                                </span>
                              )}
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                                  {formatRelativeTime(item.timestamp)}
                                </div>
                                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                  {formatExactClock(item.timestamp)}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {item.youtubeUrl && (
                                <a
                                  href={item.youtubeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                                    padding: '6px 10px', borderRadius: '8px',
                                    background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)',
                                    color: '#ef4444', fontSize: '11px', fontWeight: 700, textDecoration: 'none'
                                  }}
                                >
                                  <Play size={11} /> YouTube
                                </a>
                              )}

                              {item.videoUrl && (
                                <a
                                  href={item.videoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                                    padding: '6px 10px', borderRadius: '8px',
                                    background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)',
                                    color: '#10b981', fontSize: '11px', fontWeight: 700, textDecoration: 'none'
                                  }}
                                >
                                  <Download size={11} /> Video
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleExpand(item.id)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                                  padding: '6px 10px', borderRadius: '8px',
                                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                                  color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 600, cursor: 'pointer'
                                }}
                              >
                                <span>Details</span>
                                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>

                              {item.route && (
                                <button
                                  type="button"
                                  onClick={() => navigateTarget(item.route)}
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                                    padding: '6px 10px', borderRadius: '8px',
                                    background: `${meta.color}18`, border: `1px solid ${meta.color}40`,
                                    color: meta.color, fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                                  }}
                                >
                                  <span>Open</span>
                                  <ExternalLink size={11} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Expandable Inspector Details */}
                        {isExpanded && (
                          <div style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(190px, 1fr))',
                            gap: '10px',
                            fontSize: '11.5px'
                          }}>
                            <div>
                              <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Exact Timestamp</div>
                              <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '2px' }}>{formatExactDateTime(item.timestamp)}</div>
                            </div>
                            {item.topic && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Topic / Prompt</div>
                                <div style={{ color: 'var(--text-primary)', marginTop: '2px', wordBreak: 'break-word' }}>{item.topic}</div>
                              </div>
                            )}
                            {item.templateName && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pipeline</div>
                                <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '2px' }}>{item.templateName}</div>
                              </div>
                            )}
                            {(item.provider || item.model) && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Model / Engine</div>
                                <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '2px' }}>
                                  {[item.model, item.provider].filter(Boolean).join(' · ')}
                                </div>
                              </div>
                            )}
                            {item.thinkingLevel && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Thinking Level</div>
                                <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '2px', textTransform: 'capitalize' }}>{item.thinkingLevel}</div>
                              </div>
                            )}
                            {item.balanceAfter !== null && item.balanceAfter !== undefined && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Balance After</div>
                                <div style={{ color: '#10b981', fontWeight: 700, marginTop: '2px' }}>{item.balanceAfter} Credits</div>
                              </div>
                            )}
                            {item.referenceId && (
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Reference ID</div>
                                <div style={{ color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '11px', marginTop: '2px', wordBreak: 'break-all' }}>{item.referenceId}</div>
                              </div>
                            )}
                            {item.errorMessage && (
                              <div style={{ gridColumn: '1 / -1' }}>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase' }}>Error Details</div>
                                <div style={{ color: '#ef4444', marginTop: '2px', lineHeight: 1.4 }}>{item.errorMessage}</div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Image Lightbox */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1500,
            background: 'rgba(5, 8, 16, 0.86)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '780px', width: '100%', background: 'var(--bg-card)',
              borderRadius: '16px', overflow: 'hidden', border: '1px solid var(--border-medium)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {previewImage.title}
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>
            <img src={previewImage.url} alt={previewImage.title} style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain', display: 'block', background: '#050810' }} />
          </div>
        </div>
      )}
    </div>
  );
}
