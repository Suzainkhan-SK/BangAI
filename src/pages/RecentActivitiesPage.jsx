import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity, Video, MessageSquare, Columns, Image as ImageIcon,
  Film, Zap, FileText, Coins, RefreshCw, Pin, ExternalLink,
  Search, X, ArrowLeft, ChevronDown, ChevronUp, CheckCircle2,
  AlertTriangle, Clock, Download, Play, RotateCcw, Sparkles,
  Calendar, Wallet, LayoutList, Table2, Tv, Copy, Check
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
const RUNNING_STATES = new Set([
  'GENERATING', 'STARTED', 'DISPATCHED', 'PROCESSING', 'WAITING',
  'RENDERING', 'GENERATING_SCENES', 'UPLOADING', 'UPLOADING_YOUTUBE', 'RESERVED'
]);

const PAGE_BATCH_SIZE = 40;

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

function getActivityBucket(item) {
  const st = String(item?.status || '').toUpperCase();
  if (st === 'REFUNDED' || FAILED_STATES.has(st)) return 'FAILED';
  if (RUNNING_STATES.has(st)) return 'RUNNING';
  return 'COMPLETED';
}

function getStatusBadgeMeta(item) {
  const st = String(item?.status || '').toUpperCase();
  if (item?.youtubeUrl && !FAILED_STATES.has(st)) {
    return { label: 'YouTube Live', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: CheckCircle2 };
  }
  if (st === 'REFUNDED') {
    const isDebitRefund = (item?.creditDelta || 0) < 0;
    return {
      label: isDebitRefund ? 'Auto-Refunded' : 'Refunded',
      color: '#10b981',
      bg: 'rgba(16, 185, 129, 0.12)',
      icon: RotateCcw
    };
  }
  if (FAILED_STATES.has(st)) {
    return { label: st === 'UPLOAD_FAILED' ? 'Upload Failed' : 'Failed', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)', icon: AlertTriangle };
  }
  if (RUNNING_STATES.has(st)) {
    return {
      label: st === 'RESERVED' ? 'Reserved' : 'In Progress',
      color: st === 'RESERVED' ? '#f59e0b' : '#38bdf8',
      bg: st === 'RESERVED' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(56, 189, 248, 0.14)',
      icon: Clock
    };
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

function formatCleanSubtitle(item) {
  const raw = String(item?.subtitle || '').trim();
  if (!raw) return '';
  const parts = raw
    .split(/\s*[•·]\s*/)
    .map(p => p.trim())
    .filter(Boolean)
    .filter((part) => {
      if (item?.channelTitle && (part.includes(item.channelTitle) || /^📺|^Channel:/i.test(part))) {
        return false;
      }
      if (item?.title && part.toLowerCase() === String(item.title).trim().toLowerCase()) {
        return false;
      }
      return true;
    });
  return parts.join(' · ');
}

function getCreditPillMeta(item) {
  const creditValue = item.creditDelta !== undefined && item.creditDelta !== null
    ? Number(item.creditDelta)
    : (item.creditCost ? -Math.abs(Number(item.creditCost)) : null);
  if (creditValue === null || !Number.isFinite(creditValue) || creditValue === 0) return null;

  const isPositive = creditValue > 0;
  const isRefundedDebit = !isPositive && String(item.status || '').toUpperCase() === 'REFUNDED';
  return {
    value: creditValue,
    label: `${isPositive ? `+${creditValue}` : creditValue} Cr${isRefundedDebit ? ' (Refunded)' : ''}`,
    color: isPositive ? '#10b981' : (isRefundedDebit ? 'var(--text-muted)' : '#ef4444'),
    bg: isPositive
      ? 'rgba(16, 185, 129, 0.13)'
      : (isRefundedDebit ? 'rgba(148, 163, 184, 0.12)' : 'rgba(239, 68, 68, 0.1)'),
    strike: isRefundedDebit
  };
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
            ? `${(t.messages || []).length} messages · Dashboard Chat`
            : `${t.language || 'English'} · ${t.visualStyleId || 'Cinematic'}${t.channelTitle ? ` · ${t.channelTitle}` : ''}`,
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

function ActivityInspector({ item, isMobile, copiedRefId, onCopyRef }) {
  const refCopied = copiedRefId && copiedRefId === item.referenceId;
  return (
    <div style={{
      padding: '12px 14px',
      borderRadius: '11px',
      background: 'var(--bg-input)',
      border: '1px solid var(--border-subtle)',
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(185px, 1fr))',
      gap: '12px',
      fontSize: '11.5px'
    }}>
      <div>
        <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Exact Timestamp
        </div>
        <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
          {formatExactDateTime(item.timestamp)}
        </div>
      </div>

      {item.topic && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Topic / Prompt
          </div>
          <div style={{ color: 'var(--text-primary)', marginTop: '3px', wordBreak: 'break-word', lineHeight: 1.4 }}>
            {item.topic}
          </div>
        </div>
      )}

      {item.templateName && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Pipeline
          </div>
          <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '3px' }}>
            {item.templateName}
          </div>
        </div>
      )}

      {(item.provider || item.model) && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Model / Engine
          </div>
          <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '3px' }}>
            {[item.model, item.provider].filter(Boolean).join(' · ')}
          </div>
        </div>
      )}

      {item.thinkingLevel && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Thinking Level
          </div>
          <div style={{ color: 'var(--text-primary)', fontWeight: 600, marginTop: '3px', textTransform: 'capitalize' }}>
            {item.thinkingLevel}
          </div>
        </div>
      )}

      {item.balanceAfter !== null && item.balanceAfter !== undefined && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Balance After
          </div>
          <div style={{ color: '#10b981', fontWeight: 700, marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
            {Number(item.balanceAfter).toLocaleString()} Credits
          </div>
        </div>
      )}

      {item.referenceId && (
        <div>
          <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Reference ID
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
            <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '11px', wordBreak: 'break-all' }}>
              {item.referenceId}
            </span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onCopyRef(item.referenceId); }}
              title="Copy Reference ID"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '3px',
                padding: '2px 6px', borderRadius: '6px',
                background: refCopied ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-card)',
                border: `1px solid ${refCopied ? 'rgba(16, 185, 129, 0.4)' : 'var(--border-subtle)'}`,
                color: refCopied ? '#10b981' : 'var(--text-secondary)',
                fontSize: '10px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
              }}
            >
              {refCopied ? <Check size={10} /> : <Copy size={10} />}
              <span>{refCopied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {item.errorMessage && (
        <div style={{
          gridColumn: '1 / -1',
          padding: '8px 10px',
          borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.25)'
        }}>
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Error Details
          </div>
          <div style={{ color: '#ef4444', marginTop: '3px', lineHeight: 1.45, wordBreak: 'break-word' }}>
            {item.errorMessage}
          </div>
        </div>
      )}
    </div>
  );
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
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH_SIZE);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [copiedRefId, setCopiedRefId] = useState('');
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

  // Reset pagination batch when filters or view change
  useEffect(() => {
    setVisibleLimit(PAGE_BATCH_SIZE);
  }, [filterCat, statusFilter, search, groupByDay]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyRef = (refId) => {
    if (!refId) return;
    try {
      navigator.clipboard?.writeText(refId);
      audioEngine.playSfx('click');
      setCopiedRefId(refId);
      setTimeout(() => {
        setCopiedRefId(curr => (curr === refId ? '' : curr));
      }, 1500);
    } catch {}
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

    let completedCount = 0;
    let runningCount = 0;
    let failedCount = 0;
    let pinnedCount = 0;
    let youtubeLiveLocal = 0;

    const seenDebitKeys = new Set();
    let localCreditsSpent = 0;
    let localCreditsRefunded = 0;
    let localCreditsTopup = 0;

    activities.forEach((a) => {
      const bucket = getActivityBucket(a);
      if (bucket === 'FAILED') failedCount += 1;
      else if (bucket === 'RUNNING') runningCount += 1;
      else completedCount += 1;

      if (a.pinned) pinnedCount += 1;
      if (a.youtubeUrl && !FAILED_STATES.has(String(a.status || '').toUpperCase())) youtubeLiveLocal += 1;

      if (a.category === 'billing') {
        const delta = Number(a.creditDelta || 0);
        const txType = String(a.txType || '');
        if (delta < 0 || txType === 'debit_reserve' || txType === 'debit_commit') {
          const dedupeKey = a.referenceId ? `ref:${a.referenceId}` : `id:${a.id}`;
          if (!seenDebitKeys.has(dedupeKey)) {
            seenDebitKeys.add(dedupeKey);
            localCreditsSpent += Math.abs(delta);
          }
        } else if (delta > 0 && /refund/i.test(txType)) {
          localCreditsRefunded += delta;
        } else if (delta > 0 && /topup|grant|bonus|credit|subscription/i.test(txType)) {
          localCreditsTopup += delta;
        }
      }
    });

    const creditsSpent = typeof serverSummary?.creditsSpent === 'number' ? serverSummary.creditsSpent : localCreditsSpent;
    const creditsRefunded = typeof serverSummary?.creditsRefunded === 'number' ? serverSummary.creditsRefunded : localCreditsRefunded;
    const creditsNetUsed = typeof serverSummary?.creditsNetUsed === 'number'
      ? serverSummary.creditsNetUsed
      : Math.max(0, creditsSpent - creditsRefunded);
    const creditsTopup = typeof serverSummary?.creditsTopup === 'number' ? serverSummary.creditsTopup : localCreditsTopup;
    const currentBalance = typeof serverSummary?.currentBalance === 'number'
      ? serverSummary.currentBalance
      : Number(user?.credits ?? 0);
    const youtubeLive = typeof serverSummary?.youtubePublished === 'number'
      ? Math.max(serverSummary.youtubePublished, youtubeLiveLocal)
      : youtubeLiveLocal;

    return {
      total,
      videosAndTemplates,
      chatsAndStudios,
      completedCount,
      runningCount,
      failedCount,
      pinnedCount,
      youtubeLive,
      creditsSpent,
      creditsRefunded,
      creditsNetUsed,
      creditsTopup,
      currentBalance
    };
  }, [activities, categoryCounts, serverSummary, user?.credits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (filterCat !== 'ALL' && a.category !== filterCat) return false;
      const bucket = getActivityBucket(a);
      if (statusFilter === 'COMPLETED' && bucket !== 'COMPLETED') return false;
      if (statusFilter === 'RUNNING' && bucket !== 'RUNNING') return false;
      if (statusFilter === 'FAILED' && bucket !== 'FAILED') return false;
      if (statusFilter === 'PINNED' && !a.pinned) return false;

      if (q) {
        const hay = `${a.title || ''} ${a.subtitle || ''} ${a.topic || ''} ${a.category || ''} ${a.templateName || ''} ${a.channelTitle || ''} ${a.model || ''} ${a.status || ''} ${a.errorMessage || ''} ${a.referenceId || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [activities, filterCat, statusFilter, search]);

  const visibleItems = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const hasMoreItems = visibleItems.length < filtered.length;

  const groupedTimeline = useMemo(() => {
    if (!groupByDay) {
      return [{ key: 'all', title: 'All Matching Activities', items: visibleItems }];
    }
    const oneDay = 24 * 60 * 60 * 1000;
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    const startOfYesterday = startOfToday - oneDay;
    const startOf7Days = startOfToday - 6 * oneDay;

    const buckets = { today: [], yesterday: [], last7: [], earlier: [] };
    visibleItems.forEach((item) => {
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
  }, [visibleItems, groupByDay]);

  const hasActiveFilters = filterCat !== 'ALL' || statusFilter !== 'ALL' || search.trim() !== '';

  const handleResetFilters = () => {
    audioEngine.playSfx('click');
    setFilterCat('ALL');
    setStatusFilter('ALL');
    setSearch('');
  };

  const handleExportCsv = () => {
    if (!filtered.length) return;
    audioEngine.playSfx('click');
    const headers = ['Timestamp', 'Category', 'Title', 'Details', 'Status', 'Channel', 'Model', 'Credits', 'Reference ID', 'Route'];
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
        a.referenceId || '',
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
      padding: isMobile ? '14px 12px 56px' : '24px 32px 72px'
    }}>
      <div style={{ maxWidth: '1260px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: isMobile ? '16px' : '20px' }}>

        {/* ─── ELEVATED TOP HERO BAR ─── */}
        <div style={{
          position: 'relative',
          overflow: 'hidden',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '18px',
          padding: isMobile ? '16px' : '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}>
          <div style={{
            position: 'absolute', top: '-70px', right: '-40px', width: '260px', height: '200px',
            background: 'radial-gradient(circle, rgba(255, 79, 0, 0.12) 0%, rgba(255, 79, 0, 0) 70%)',
            pointerEvents: 'none'
          }} />

          {/* Top Breadcrumb & Sync Status Strip */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigateTarget('dashboard')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '5px 11px', borderRadius: '99px',
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)', fontSize: '11.5px', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <ArrowLeft size={13} />
                <span>Dashboard</span>
              </button>

              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '4px 11px', borderRadius: '99px',
                background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)',
                color: '#10b981', fontSize: '11px', fontWeight: 700
              }}>
                <span style={{
                  width: '6px', height: '6px', borderRadius: '99px', background: '#10b981',
                  boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.22)'
                }} />
                Global Activity Feed
              </span>

              {lastRefreshedAt && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                  Synced {formatRelativeTime(lastRefreshedAt)} · {formatExactClock(lastRefreshedAt)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigateTarget('wallet')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '5px 11px', borderRadius: '99px',
                background: 'rgba(255, 79, 0, 0.08)', border: '1px solid rgba(255, 79, 0, 0.25)',
                color: '#ff4f00', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              <Wallet size={12} />
              <span>{metrics.currentBalance.toLocaleString()} Credits Available</span>
              <ExternalLink size={11} />
            </button>
          </div>

          {/* Main Heading + Action Controls Row */}
          <div style={{
            display: 'flex',
            alignItems: isMobile ? 'flex-start' : 'center',
            justifyContent: 'space-between',
            flexDirection: isMobile ? 'column' : 'row',
            gap: '16px',
            position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
              <div style={{
                width: isMobile ? '40px' : '46px',
                height: isMobile ? '40px' : '46px',
                borderRadius: '13px',
                background: 'linear-gradient(135deg, #ff6a1a 0%, #ff4f00 100%)',
                boxShadow: '0 8px 20px rgba(255, 79, 0, 0.24)',
                color: '#ffffff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                <Zap size={isMobile ? 20 : 23} fill="currentColor" />
              </div>
              <div style={{ minWidth: 0 }}>
                <h1 className="font-display" style={{
                  margin: 0,
                  fontSize: isMobile ? '22px' : '28px',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  color: 'var(--text-primary)',
                  lineHeight: 1.15
                }}>
                  Recent Activities
                </h1>
                <p style={{ margin: '4px 0 0', fontSize: isMobile ? '12px' : '13px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Full-screen telemetry across AI Templates, Video Renders, Bang AI Chats, Model Arena, Studios &amp; Credits.
                </p>
              </div>
            </div>

            {/* Right Action Controls (Single horizontal line on desktop) */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: isMobile ? 'wrap' : 'nowrap',
              flexShrink: 0
            }}>
              {/* Cards / Table Segmented Switch */}
              <div style={{
                display: 'inline-flex', alignItems: 'center', padding: '3px',
                borderRadius: '10px', background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)', flexShrink: 0
              }}>
                <button
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setViewMode('cards'); }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '6px 10px', borderRadius: '7px', border: 'none',
                    background: viewMode === 'cards' ? 'var(--bg-card)' : 'transparent',
                    color: viewMode === 'cards' ? 'var(--text-primary)' : 'var(--text-muted)',
                    boxShadow: viewMode === 'cards' ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
                    fontSize: '12px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  <LayoutList size={13} />
                  <span>Timeline</span>
                </button>
                <button
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setViewMode('table'); }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '6px 10px', borderRadius: '7px', border: 'none',
                    background: viewMode === 'table' ? 'var(--bg-card)' : 'transparent',
                    color: viewMode === 'table' ? 'var(--text-primary)' : 'var(--text-muted)',
                    boxShadow: viewMode === 'table' ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
                    fontSize: '12px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap'
                  }}
                >
                  <Table2 size={13} />
                  <span>Table</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setGroupByDay(prev => !prev); }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '8px 12px', borderRadius: '10px',
                  background: groupByDay ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-input)',
                  border: `1px solid ${groupByDay ? 'rgba(99, 102, 241, 0.35)' : 'var(--border-subtle)'}`,
                  color: groupByDay ? '#6366f1' : 'var(--text-secondary)',
                  fontSize: '12px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap'
                }}
              >
                <Calendar size={13} />
                <span>{groupByDay ? 'By Day' : 'Flat List'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!filtered.length}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '8px 12px', borderRadius: '10px',
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 700,
                  cursor: filtered.length ? 'pointer' : 'not-allowed', opacity: filtered.length ? 1 : 0.5,
                  whiteSpace: 'nowrap'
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
                  background: 'linear-gradient(135deg, #ff621f 0%, #ff4f00 100%)', border: 'none',
                  boxShadow: '0 4px 12px rgba(255, 79, 0, 0.25)',
                  color: '#ffffff', fontSize: '12px', fontWeight: 700,
                  cursor: 'pointer', whiteSpace: 'nowrap'
                }}
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ─── SUMMARY KPI CARDS ─── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))',
          gap: '12px'
        }}>
          {/* KPI 1: Total Events */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '16px', padding: isMobile ? '14px' : '16px 18px',
            display: 'flex', flexDirection: 'column', gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Total Events
              </span>
              <div style={{
                width: '32px', height: '32px', borderRadius: '9px',
                background: 'rgba(255, 79, 0, 0.12)', color: '#ff4f00',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Activity size={16} />
              </div>
            </div>
            <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
              {metrics.total.toLocaleString()}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-muted)' }}>
              <span style={{ color: '#10b981', fontWeight: 700 }}>{metrics.completedCount} ok</span>
              {metrics.failedCount > 0 && (
                <span>· <strong style={{ color: '#ef4444' }}>{metrics.failedCount}</strong> failed</span>
              )}
              {metrics.runningCount > 0 && (
                <span>· <strong style={{ color: '#38bdf8' }}>{metrics.runningCount}</strong> active</span>
              )}
              {metrics.pinnedCount > 0 && (
                <span>· {metrics.pinnedCount} pinned</span>
              )}
            </div>
          </div>

          {/* KPI 2: Video Productions */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '16px', padding: isMobile ? '14px' : '16px 18px',
            display: 'flex', flexDirection: 'column', gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Video Productions
              </span>
              <div style={{
                width: '32px', height: '32px', borderRadius: '9px',
                background: 'rgba(14, 165, 233, 0.12)', color: '#0ea5e9',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Video size={16} />
              </div>
            </div>
            <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
              {metrics.videosAndTemplates.toLocaleString()}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11px' }}>
              <span style={{
                padding: '1px 7px', borderRadius: '99px',
                background: metrics.youtubeLive > 0 ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-input)',
                color: metrics.youtubeLive > 0 ? '#10b981' : 'var(--text-muted)', fontWeight: 700
              }}>
                {metrics.youtubeLive} on YouTube
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {categoryCounts.template || 0} templates · {categoryCounts.video || 0} custom
              </span>
            </div>
          </div>

          {/* KPI 3: Chats & Studios */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            borderRadius: '16px', padding: isMobile ? '14px' : '16px 18px',
            display: 'flex', flexDirection: 'column', gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Chats &amp; Studios
              </span>
              <div style={{
                width: '32px', height: '32px', borderRadius: '9px',
                background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Sparkles size={16} />
              </div>
            </div>
            <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
              {metrics.chatsAndStudios.toLocaleString()}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {categoryCounts.chat || 0} chats · {categoryCounts.thumbnail || 0} thumbs · {categoryCounts.arena || 0} arena
            </div>
          </div>

          {/* KPI 4: Credits Ledger */}
          <div
            onClick={() => navigateTarget('wallet')}
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '16px', padding: isMobile ? '14px' : '16px 18px',
              display: 'flex', flexDirection: 'column', gap: '8px',
              cursor: 'pointer', transition: 'border-color 0.15s ease, transform 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#10b981';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-subtle)';
              e.currentTarget.style.transform = 'none';
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Credits Flow
              </span>
              <div style={{
                width: '32px', height: '32px', borderRadius: '9px',
                background: 'rgba(16, 185, 129, 0.12)', color: '#10b981',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Wallet size={16} />
              </div>
            </div>
            <div style={{ fontSize: isMobile ? '22px' : '26px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
              {metrics.creditsSpent.toLocaleString()} <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-muted)' }}>Cr spent</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11px', fontVariantNumeric: 'tabular-nums' }}>
              {metrics.creditsRefunded > 0 && (
                <span style={{ color: '#10b981', fontWeight: 700 }}>
                  +{metrics.creditsRefunded.toLocaleString()} refunded
                </span>
              )}
              <span style={{
                padding: '1px 7px', borderRadius: '99px',
                background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)', fontWeight: 700
              }}>
                Net {metrics.creditsNetUsed.toLocaleString()} Cr
              </span>
              <span style={{ color: '#10b981', fontWeight: 600 }}>Wallet ↗</span>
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
                placeholder="Search by title, topic, YouTube channel, AI model, error, or reference ID..."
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

            {/* Status Filter Pills with Live Counts */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'All Status', count: metrics.total },
                { id: 'COMPLETED', label: 'Completed', count: metrics.completedCount },
                { id: 'RUNNING', label: 'In Progress', count: metrics.runningCount },
                { id: 'FAILED', label: 'Failed / Refunded', count: metrics.failedCount },
                { id: 'PINNED', label: 'Pinned', count: metrics.pinnedCount }
              ].map((s) => {
                const active = statusFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setStatusFilter(s.id); }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '5px',
                      padding: '6px 11px', borderRadius: '99px',
                      border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                      background: active ? 'var(--text-primary)' : 'var(--bg-input)',
                      color: active ? 'var(--bg-app)' : 'var(--text-secondary)',
                      fontSize: '11.5px', fontWeight: active ? 700 : 600, cursor: 'pointer',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    <span>{s.label}</span>
                    <span style={{
                      fontSize: '10px', fontWeight: 800,
                      opacity: active ? 0.85 : 0.7
                    }}>
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter Chips + Match Meta */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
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
                      color: active ? (meta?.color || '#ff4f00') : 'var(--text-muted)',
                      fontVariantNumeric: 'tabular-nums'
                    }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {filtered.length} matching
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                    padding: '4px 10px', borderRadius: '99px',
                    background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)',
                    color: '#ef4444', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <X size={11} /> Clear Filters
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ─── GROUPED ACTIVITY TIMELINE / TABLE ─── */}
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
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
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
                  <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {group.title}
                  </span>
                  <span style={{
                    fontSize: '10.5px', fontWeight: 700, padding: '1px 8px', borderRadius: '99px',
                    background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                    color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums'
                  }}>
                    {group.items.length}
                  </span>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
                </div>

                {viewMode === 'table' ? (
                  /* ─── COMPACT TABLE VIEW ─── */
                  <div style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '14px',
                    overflowX: 'auto'
                  }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '720px', fontSize: '12.5px' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-input)', textAlign: 'left' }}>
                          <th style={{ padding: '10px 14px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Activity</th>
                          <th style={{ padding: '10px 12px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Target / Model</th>
                          <th style={{ padding: '10px 12px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
                          <th style={{ padding: '10px 12px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Credits</th>
                          <th style={{ padding: '10px 12px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Time</th>
                          <th style={{ padding: '10px 14px', fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.items.map((item) => {
                          const meta = CATEGORY_META[item.category] || { label: item.category, color: '#6366f1', icon: Activity };
                          const Icon = meta.icon;
                          const stBadge = getStatusBadgeMeta(item);
                          const StatusIcon = stBadge.icon;
                          const isExpanded = expandedIds.has(item.id);
                          const cleanSub = formatCleanSubtitle(item);
                          const creditPill = getCreditPillMeta(item);

                          return (
                            <React.Fragment key={item.id}>
                              <tr
                                onClick={() => toggleExpand(item.id)}
                                style={{
                                  borderBottom: '1px solid var(--border-subtle)',
                                  cursor: 'pointer',
                                  background: isExpanded ? 'var(--bg-input)' : 'transparent'
                                }}
                              >
                                <td style={{ padding: '10px 14px', maxWidth: '340px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <div style={{
                                      width: '30px', height: '30px', borderRadius: '8px',
                                      background: `${meta.color}18`, color: meta.color,
                                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                    }}>
                                      <Icon size={14} />
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {item.title}
                                      </div>
                                      <div style={{ fontSize: '11px', color: item.errorMessage ? '#ef4444' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {item.errorMessage ? item.errorMessage : (cleanSub || meta.label)}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td style={{ padding: '10px 12px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                    {item.channelTitle && (
                                      <span style={{
                                        display: 'inline-flex', alignItems: 'center', gap: '4px',
                                        fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)',
                                        background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                                        padding: '2px 7px', borderRadius: '99px'
                                      }}>
                                        <Tv size={10} /> {item.channelTitle}
                                      </span>
                                    )}
                                    {item.model && (
                                      <span style={{
                                        fontSize: '11px', fontWeight: 600, color: '#818cf8',
                                        background: 'rgba(99, 102, 241, 0.1)', padding: '2px 7px', borderRadius: '99px'
                                      }}>
                                        {item.model}
                                      </span>
                                    )}
                                    {!item.channelTitle && !item.model && (
                                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{meta.label}</span>
                                    )}
                                  </div>
                                </td>

                                <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                                  <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                                    fontSize: '11px', fontWeight: 700,
                                    color: stBadge.color, background: stBadge.bg,
                                    padding: '2px 8px', borderRadius: '99px'
                                  }}>
                                    <StatusIcon size={11} />
                                    {stBadge.label}
                                  </span>
                                </td>

                                <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                  {creditPill ? (
                                    <span style={{
                                      fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '99px',
                                      background: creditPill.bg, color: creditPill.color,
                                      textDecoration: creditPill.strike ? 'line-through' : 'none'
                                    }}>
                                      {creditPill.label}
                                    </span>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>—</span>
                                  )}
                                </td>

                                <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                  <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                    {formatRelativeTime(item.timestamp)}
                                  </div>
                                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                    {formatExactClock(item.timestamp)}
                                  </div>
                                </td>

                                <td style={{ padding: '10px 14px', textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                    {item.youtubeUrl && (
                                      <a
                                        href={item.youtubeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          display: 'inline-flex', alignItems: 'center', gap: '3px',
                                          padding: '4px 8px', borderRadius: '7px',
                                          background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)',
                                          color: '#ef4444', fontSize: '11px', fontWeight: 700, textDecoration: 'none'
                                        }}
                                      >
                                        <Play size={10} /> YT
                                      </a>
                                    )}
                                    {item.route && (
                                      <button
                                        type="button"
                                        onClick={() => navigateTarget(item.route)}
                                        style={{
                                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                                          padding: '4px 8px', borderRadius: '7px',
                                          background: `${meta.color}18`, border: `1px solid ${meta.color}40`,
                                          color: meta.color, fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                                        }}
                                      >
                                        Open <ExternalLink size={10} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr>
                                  <td colSpan={6} style={{ padding: '10px 14px', background: 'var(--bg-app)', borderBottom: '1px solid var(--border-subtle)' }}>
                                    <ActivityInspector
                                      item={item}
                                      isMobile={isMobile}
                                      copiedRefId={copiedRefId}
                                      onCopyRef={handleCopyRef}
                                    />
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  /* ─── RICH TIMELINE CARD VIEW ─── */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    {group.items.map((item) => {
                      const meta = CATEGORY_META[item.category] || { label: item.category, color: '#6366f1', icon: Activity };
                      const Icon = meta.icon;
                      const stBadge = getStatusBadgeMeta(item);
                      const StatusIcon = stBadge.icon;
                      const isExpanded = expandedIds.has(item.id);
                      const cleanSub = formatCleanSubtitle(item);
                      const creditPill = getCreditPillMeta(item);

                      return (
                        <div
                          key={item.id}
                          style={{
                            position: 'relative',
                            overflow: 'hidden',
                            background: 'var(--bg-card)',
                            border: `1px solid ${isExpanded ? `${meta.color}66` : 'var(--border-subtle)'}`,
                            borderRadius: '14px',
                            padding: isMobile ? '12px 12px 12px 15px' : '14px 16px 14px 20px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                          }}
                          onMouseEnter={(e) => {
                            if (!isExpanded) e.currentTarget.style.borderColor = `${meta.color}55`;
                          }}
                          onMouseLeave={(e) => {
                            if (!isExpanded) e.currentTarget.style.borderColor = 'var(--border-subtle)';
                          }}
                        >
                          {/* Subtle Left Category Accent Bar */}
                          <div style={{
                            position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px',
                            background: meta.color, opacity: isExpanded ? 1 : 0.72
                          }} />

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
                                  width: '42px', height: '42px', borderRadius: '11px',
                                  background: `${meta.color}16`, border: `1px solid ${meta.color}36`,
                                  color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  flexShrink: 0
                                }}>
                                  <Icon size={18} />
                                </div>
                              )}

                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                  <span style={{
                                    fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em',
                                    color: meta.color, background: `${meta.color}14`,
                                    padding: '2px 8px', borderRadius: '99px'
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
                                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                                      fontSize: '10.5px', fontWeight: 600,
                                      color: 'var(--text-secondary)', background: 'var(--bg-input)',
                                      border: '1px solid var(--border-subtle)', padding: '1px 8px', borderRadius: '99px'
                                    }}>
                                      <Tv size={10} /> {item.channelTitle}
                                    </span>
                                  )}

                                  {item.model && (
                                    <span style={{
                                      fontSize: '10.5px', fontWeight: 600,
                                      color: '#818cf8', background: 'rgba(99, 102, 241, 0.1)',
                                      padding: '1px 8px', borderRadius: '99px'
                                    }}>
                                      {item.model}
                                    </span>
                                  )}

                                  {item.pinned && (
                                    <span style={{
                                      display: 'inline-flex', alignItems: 'center', gap: '3px',
                                      fontSize: '10px', fontWeight: 700, color: '#f59e0b',
                                      background: 'rgba(245, 158, 11, 0.12)', padding: '1px 7px', borderRadius: '99px'
                                    }}>
                                      <Pin size={10} /> Pinned
                                    </span>
                                  )}
                                </div>

                                <div
                                  onClick={() => navigateTarget(item.route)}
                                  style={{
                                    fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)',
                                    cursor: item.route ? 'pointer' : 'default',
                                    lineHeight: 1.35, wordBreak: 'break-word'
                                  }}
                                >
                                  {item.title}
                                </div>

                                {cleanSub && (
                                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                                    {cleanSub}
                                  </div>
                                )}

                                {item.errorMessage && !isExpanded && (
                                  <div style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                    marginTop: '6px', padding: '3px 9px', borderRadius: '7px',
                                    background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.22)',
                                    color: '#ef4444', fontSize: '11px', fontWeight: 600,
                                    maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                  }}>
                                    <AlertTriangle size={11} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {item.errorMessage}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Right Time, Credits & Quick Actions */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              flexWrap: 'wrap',
                              flexShrink: 0,
                              width: isMobile ? '100%' : 'auto',
                              justifyContent: isMobile ? 'space-between' : 'flex-end'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                                {creditPill && (
                                  <span style={{
                                    fontSize: '11.5px', fontWeight: 800, padding: '3px 9px', borderRadius: '99px',
                                    background: creditPill.bg, color: creditPill.color,
                                    textDecoration: creditPill.strike ? 'line-through' : 'none',
                                    fontVariantNumeric: 'tabular-nums'
                                  }}>
                                    {creditPill.label}
                                  </span>
                                )}
                                <div style={{ textAlign: isMobile ? 'left' : 'right', fontVariantNumeric: 'tabular-nums' }}>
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
                                    background: isExpanded ? 'var(--text-primary)' : 'var(--bg-input)',
                                    border: `1px solid ${isExpanded ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                                    color: isExpanded ? 'var(--bg-app)' : 'var(--text-secondary)',
                                    fontSize: '11px', fontWeight: 600, cursor: 'pointer'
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
                            <ActivityInspector
                              item={item}
                              isMobile={isMobile}
                              copiedRefId={copiedRefId}
                              onCopyRef={handleCopyRef}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            {/* Pagination Footer */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '12px 16px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '14px'
            }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                Showing <strong style={{ color: 'var(--text-primary)' }}>{visibleItems.length}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{filtered.length}</strong> matching activities
              </span>

              {hasMoreItems && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      setVisibleLimit(prev => prev + PAGE_BATCH_SIZE);
                    }}
                    style={{
                      padding: '7px 14px', borderRadius: '9px',
                      background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    Load {Math.min(PAGE_BATCH_SIZE, filtered.length - visibleItems.length)} More
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      setVisibleLimit(filtered.length);
                    }}
                    style={{
                      padding: '7px 14px', borderRadius: '9px',
                      background: 'rgba(255, 79, 0, 0.1)', border: '1px solid rgba(255, 79, 0, 0.3)',
                      color: '#ff4f00', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    Show All ({filtered.length})
                  </button>
                </div>
              )}
            </div>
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
