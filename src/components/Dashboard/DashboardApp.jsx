import React, { useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './Sidebar';
import CanvasPromptBar from './CanvasPromptBar';
import TemplateCards from './TemplateCards';
import ResultThreadCard from './ResultThreadCard';
import StoryApprovalCard from './StoryApprovalCard';
import GenerationThinkingAnimation from './GenerationThinkingAnimation';
import { PRESETS } from '../../data/presets';
import { VOICES, getVoiceById, decodeVoiceName, DEFAULT_VOICE_MODEL, resolveVoiceModelClient } from '../../data/voices';
import { useVoiceCatalog } from '../../hooks/useVoiceCatalog';
import { VISUAL_STYLES } from '../../data/visualStyles';
import { MUSIC_TRACKS, DEFAULT_MUSIC_ID, resolveMusicId, getMusicTrackById } from '../../data/musicTracks';
import { SUBTITLE_STYLES } from '../../data/subtitleStyles';
import { useVideoSettings } from '../../state/videoSettings';
import { audioEngine } from '../../audio/audioEngine';
import { detectMode } from '../../utils/detectIntent';
import {
  Sparkles,
  Loader2,
  Plus,
  ArrowLeft,
  XCircle,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Wand2,
  MessageSquare,
  CheckCircle2,
  Bot,
  User,
  Send,
  ExternalLink,
  Menu,
  Clock,
  Brain,
  Copy,
  Check,
  RotateCcw,
  Volume2,
  VolumeX,
  Film,
  ArrowRight
} from 'lucide-react';
import { useBreakpoint, useBodyScrollLock } from '../../hooks/useMediaQuery';
import { getAuthToken, getStoredUser, openGoogleOAuthPopup, updateStoredUserBilling } from '../../utils/authClient';
import { BangAILogo, BangAIBoltIcon } from '../Brand/BangAILogo';
import GlobalActivityDrawer from './GlobalActivityDrawer';
import { ensureCamelCaseSubtitles } from '../../lib/json2videoSubtitles';
import ChatMessageContent from '../Chat/ChatMessageContent';
import ThinkingAccordion from '../Chat/ThinkingAccordion';
import WebSearchSources from '../Chat/WebSearchSources';
import MemoryModal from '../Chat/MemoryModal';
import ArtifactPreviewDrawer from '../Chat/ArtifactPreviewDrawer';
import {
  DEFAULT_BANG_AI_MODELS,
  DEFAULT_THINKING_CONFIG,
  fetchPublicChatConfig,
  getStoredThinkingLevel,
  saveStoredThinkingLevel,
  executeBangAIChatStream
} from '../../utils/chatCatalog';

const SESSION_ID_KEY = 'shortsai_session_id';

// Statuses that mean n8n is actively running a pipeline
const ACTIVE_STATUSES = ['GENERATING', 'GENERATING_SCENES', 'RENDERING_VIDEO'];

function getOrCreateSessionId() {
  if (typeof window !== 'undefined') {
    let sid = localStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = 'sess-' + Math.random().toString(36).substring(2, 12) + Date.now();
      localStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  }
  return 'sess-default';
}

function saveThreadsCache(key, list) {
  if (typeof window === 'undefined' || !key || !Array.isArray(list)) return;
  try {
    const compact = list.slice(0, 60).map((t, idx) => {
      if (!t || typeof t !== 'object') return t;
      const keepFull = t.pinned || idx < 25;
      if (!keepFull) {
        return {
          ...t,
          messages: [],
          summaryOnly: true
        };
      }
      if (!Array.isArray(t.messages)) return t;
      return {
        ...t,
        messages: t.messages.map((m) => {
          if (!m || typeof m !== 'object') return m;
          const next = { ...m };
          if (typeof next.content === 'string' && next.content.length > 32000) {
            next.content = next.content.slice(0, 32000);
          }
          if (Array.isArray(next.attachments)) {
            next.attachments = next.attachments.map((att) =>
              att && typeof att === 'object' && typeof att.data === 'string' && att.data.length > 35000
                ? { ...att, data: null, offloadedFromCache: true }
                : att
            );
          }
          return next;
        })
      };
    });
    localStorage.setItem(key, JSON.stringify(compact));
  } catch (e) {
    try {
      const minimal = list.slice(0, 40).map((t) => ({
        id: t.id || t.threadId,
        threadId: t.threadId || t.id,
        name: t.name || t.title,
        title: t.title || t.name,
        status: t.status,
        mode: t.mode,
        pinned: Boolean(t.pinned),
        updatedAt: t.updatedAt,
        createdAt: t.createdAt,
        messages: [],
        summaryOnly: true
      }));
      localStorage.setItem(key, JSON.stringify(minimal));
    } catch (e2) { }
  }
}

export default function DashboardApp({
  initialPresetId = null,
  initialPrompt = '',
  routeThreadId = null,
  currentRoutePath = 'dashboard',
  sidebarCollapsed = false,
  onToggleSidebar,
  user,
  onNavigateToSettings,
  onNavigateToProfile,
  onNavigate,
  onOpenStudio,
  onLogout
}) {
  const currentUid = user?.id || user?.userId || user?._id || '';
  const getThreadCacheKey = (uid) => uid ? `shortsai_threads_${uid}` : 'shortsai_all_threads';

  const [sessionId] = useState(getOrCreateSessionId);
  const [pastShorts, setPastShorts] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const uid = user?.id || user?.userId || user?._id || '';
        const key = getThreadCacheKey(uid);
        const cached = localStorage.getItem(key) || (!uid ? localStorage.getItem('shortsai_all_threads') : null);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) { }
    }
    return [];
  });

  const [activeThreadId, setActiveThreadId] = useState(routeThreadId || initialPresetId || null);

  useEffect(() => {
    try { localStorage.removeItem('shortsai_active_thread_id'); } catch (e) { }
  }, []);

  useEffect(() => {
    if (routeThreadId && routeThreadId !== activeThreadId) setActiveThreadId(routeThreadId);
    if (!routeThreadId && activeThreadId) setActiveThreadId(null);
  }, [routeThreadId]);

  // Sync all thread changes to user-isolated localStorage safely
  useEffect(() => {
    if (typeof window !== 'undefined' && Array.isArray(pastShorts)) {
      const uid = user?.id || user?.userId || user?._id || '';
      const key = getThreadCacheKey(uid);
      saveThreadsCache(key, pastShorts);
    }
  }, [pastShorts, user?.id, user?.userId, user?._id]);

  useVoiceCatalog();
  const { settings: videoSettings, updateSettings: updateVideoSettings } = useVideoSettings();
  const voiceId = videoSettings.voiceId;
  const setVoiceId = (v) => {
    const chosen = getVoiceById(v) || VOICES.find(voice => voice.id === v || voice.elevenLabsId === v);
    updateVideoSettings({
      voiceId: chosen?.id || v,
      elevenLabsVoiceId: chosen?.elevenLabsId || (chosen?.source === 'elevenlabs' ? chosen.id : v)
    });
  };
  const voiceSpeed = videoSettings.voiceSpeed;
  const setVoiceSpeed = (s) => updateVideoSettings({ voiceSpeed: s });
  const isAzVoiceDash = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(voiceId || '');
  const voiceModel = isAzVoiceDash ? 'azure' : resolveVoiceModelClient(videoSettings.voiceModel, 'elevenlabs');
  const setVoiceModel = (m) => updateVideoSettings({ voiceModel: m });
  const enableAudioTags = videoSettings.enableAudioTags !== false;
  const setEnableAudioTags = (b) => updateVideoSettings({ enableAudioTags: b !== false });
  const styleId = videoSettings.styleId;
  const setStyleId = (st) => updateVideoSettings({ styleId: st });
  const musicId = videoSettings.musicId;
  const setMusicId = (m) => updateVideoSettings({ musicId: m });
  const language = videoSettings.language;
  const setLanguage = (l) => updateVideoSettings({ language: l });
  const subtitleSettings = videoSettings.subtitleSettings;
  const setSubtitleSettings = (sub) => updateVideoSettings({ subtitleSettings: sub });
  const musicVolume = videoSettings.musicVolume;
  const setMusicVolume = (mv) => updateVideoSettings({ musicVolume: mv });
  const privacyStatus = videoSettings.privacyStatus;
  const setPrivacyStatus = (p) => updateVideoSettings({ privacyStatus: p });

  const [prompt, setPrompt] = useState(() => {
    if (initialPrompt) return initialPrompt;
    try {
      const prefill = sessionStorage.getItem('bangai_prefill_prompt');
      if (prefill) {
        sessionStorage.removeItem('bangai_prefill_prompt');
        return prefill;
      }
    } catch {}
    return '';
  });
  const [autoUploadToYouTube, setAutoUploadToYouTube] = useState(false);
  const [channels, setChannels] = useState([]);
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [sheets, setSheets] = useState([]);
  const [selectedSheetId, setSelectedSheetId] = useState('');
  const [autoLogToSheet, setAutoLogToSheet] = useState(true);

  // Expired YouTube Token Guard Modal state
  const [showTokenExpiredModal, setShowTokenExpiredModal] = useState(false);
  const [tokenExpiredModalData, setTokenExpiredModalData] = useState(null);
  const [isReconnectingInModal, setIsReconnectingInModal] = useState(false);

  // Fetch connected YouTube channels and Google Sheets
  useEffect(() => {
    const fetchPublishingAccounts = async () => {
      try {
        const token = getAuthToken();
        const storedUser = getStoredUser() || {};
        const email = storedUser.email || '';
        const userId = storedUser.id || storedUser.userId || storedUser._id || '';

        const url = `/.netlify/functions/google-oauth?action=channels&email=${encodeURIComponent(email)}&userId=${encodeURIComponent(userId)}`;
        const res = await fetch(url, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });

        if (res.ok) {
          const data = await res.json();
          if (data.channels && Array.isArray(data.channels)) {
            setChannels(data.channels);
            const defaultCh = data.channels.find(c => c.isDefault) || data.channels[0];
            if (defaultCh && !selectedChannelId) {
              setSelectedChannelId(defaultCh.channelId);
              setAutoUploadToYouTube(true);
              const chPrivacy = String(defaultCh.defaultPrivacy || '').toLowerCase();
              if (['public', 'private', 'unlisted'].includes(chPrivacy)) setPrivacyStatus(chPrivacy);
            }
          }
          if (data.sheets && Array.isArray(data.sheets)) {
            setSheets(data.sheets);
            const defaultSh = data.sheets.find(s => s.isDefault) || data.sheets[0];
            if (defaultSh && !selectedSheetId) {
              setSelectedSheetId(defaultSh.sheetId || defaultSh.spreadsheetId);
            }
          }
        }
      } catch (e) {
        console.warn('[DashboardApp] Failed to load publishing accounts:', e);
      }
    };

    fetchPublishingAccounts();

    const handleAuthMessage = (event) => {
      if (event.data?.type === 'BANG_OAUTH_SUCCESS') {
        fetchPublishingAccounts();
        setTimeout(fetchPublishingAccounts, 800);
        setShowTokenExpiredModal(false);
        setIsReconnectingInModal(false);
      }
    };
    window.addEventListener('message', handleAuthMessage);
    window.addEventListener('focus', fetchPublishingAccounts);
    return () => {
      window.removeEventListener('message', handleAuthMessage);
      window.removeEventListener('focus', fetchPublishingAccounts);
    };
  }, []);

  const activeChannel = channels.find(c => c.channelId === selectedChannelId) || (channels.length > 0 ? (channels.find(c => c.isDefault) || channels[0]) : null);
  const isChannelTokenExpired = !!(activeChannel && (activeChannel.needsReconnect || activeChannel.isTokenExpired));

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);

  const handleOpenStudio = (tab = 'voices') => {
    if (typeof onOpenStudio === 'function') {
      onOpenStudio(tab);
    } else if (typeof onNavigate === 'function') {
      onNavigate('studio/' + tab);
    } else {
      window.location.hash = `#/studio/${tab}`;
    }
  };

  // Single source of truth for layout decisions (inline styles beat CSS classes,
  // so structural responsiveness has to be driven from JS here).
  const { isMobile } = useBreakpoint();
  useBodyScrollLock(isMobile && isMobileSidebarOpen);

  // Never leave the drawer stuck "open" when resizing back up to desktop.
  useEffect(() => {
    if (!isMobile && isMobileSidebarOpen) setIsMobileSidebarOpen(false);
  }, [isMobile, isMobileSidebarOpen]);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!isMobileSidebarOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setIsMobileSidebarOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileSidebarOpen]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isChatResponding, setIsChatResponding] = useState(false);
  const [generationStage, setGenerationStage] = useState('');

  // Synced Bang AI Chat State (Shared with Standalone #/chat)
  const [chatModels, setChatModels] = useState(DEFAULT_BANG_AI_MODELS);
  const [chatModelKey, setChatModelKey] = useState(() => {
    try { return localStorage.getItem('bangai_chat_model') || 'bang-ai-auto'; } catch { return 'bang-ai-auto'; }
  });
  const [chatWebSearch, setChatWebSearch] = useState(false);
  const [chatThinkingConfig, setChatThinkingConfig] = useState(DEFAULT_THINKING_CONFIG);
  const [chatThinkingLevel, setChatThinkingLevel] = useState(() => getStoredThinkingLevel('medium'));
  const [chatReasoning, setChatReasoning] = useState(() => getStoredThinkingLevel('medium') !== 'off');
  const lastDashThinkRef = useRef(getStoredThinkingLevel('medium') === 'off' ? 'high' : getStoredThinkingLevel('medium'));
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [memoryFactsCount, setMemoryFactsCount] = useState(0);
  const [activeArtifact, setActiveArtifact] = useState(null);
  const [copiedChatIdx, setCopiedChatIdx] = useState(null);
  const [speakingChatIdx, setSpeakingChatIdx] = useState(null);
  const stopChatRef = useRef(false);

  const refreshChatMemoryCount = useCallback(() => {
    const token = getAuthToken();
    if (!token) return;
    fetch('/.netlify/functions/chat?action=memories', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.success && d.memory) {
          setMemoryFactsCount(Array.isArray(d.memory.facts) ? d.memory.facts.length : 0);
        }
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    fetchPublicChatConfig().then(({ models: list, thinkingConfig: tc }) => {
      if (Array.isArray(list) && list.length > 0) setChatModels(list);
      if (tc) {
        setChatThinkingConfig(tc);
        try {
          if (!localStorage.getItem('bangai_thinking_level') && tc.defaultLevel) {
            setChatThinkingLevel(tc.defaultLevel);
            setChatReasoning(tc.defaultLevel !== 'off');
          }
        } catch (e) {}
      }
    });
    refreshChatMemoryCount();
  }, [user?.id, user?.email, refreshChatMemoryCount]);

  useEffect(() => {
    const onStorageSync = (e) => {
      if (e.key === 'bangai_thinking_level' && e.newValue) {
        setChatThinkingLevel(e.newValue);
        setChatReasoning(e.newValue !== 'off');
      } else if (e.key === 'bangai_chat_model' && e.newValue) {
        setChatModelKey(e.newValue);
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  const handleSelectChatThinkingLevel = (lvl) => {
    const saved = saveStoredThinkingLevel(lvl);
    if (saved !== 'off') lastDashThinkRef.current = saved;
    setChatThinkingLevel(saved);
    setChatReasoning(saved !== 'off');
  };

  // Active Thread Object
  const activeThread = pastShorts.find(t => t.id === activeThreadId || t.threadId === activeThreadId) || null;

  // Ref to track active request timestamp
  const generationStartTimeRef = useRef(0);
  const messagesEndRef = useRef(null);

  // ── TRUTH-BASED: Derive isGenerating + stage from persisted thread status ──
  // This survives page reloads, component remounts, and navigations.
  useEffect(() => {
    if (!activeThread) {
      setIsGenerating(false);
      setGenerationStage('');
      return;
    }
    const s = activeThread.status;
    if (ACTIVE_STATUSES.includes(s)) {
      setIsGenerating(true);
      if (s === 'RENDERING_VIDEO') {
        setGenerationStage('Autonomous HD video rendering dispatched on Bang AI Cloud...');
      } else if (s === 'GENERATING_SCENES') {
        setGenerationStage('Generating master screenplay in Bang AI Cloud...');
      } else if (refiningStartTimeRef.current > 0) {
        // Keep existing refinement stage message
      } else {
        setGenerationStage('Connecting to Bang AI Cloud Pipeline...');
      }
    } else if (refiningStartTimeRef.current > 0) {
      // User is actively refining — keep animation alive!
      setIsGenerating(true);
    } else {
      setIsGenerating(false);
      setGenerationStage('');
    }
  }, [activeThread?.status]);

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (activeThread || isChatResponding || isGenerating) {
      scrollToBottom();
    }
  }, [activeThread?.messages, isChatResponding, isGenerating]);

  // ─── 1. FETCH THREADS FROM MONGODB ON LOAD (STRICT USER ISOLATION) ──
  useEffect(() => {
    async function loadThreadsFromDatabase() {
      try {
        const token = getAuthToken();
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const uid = user?.id || user?.userId || user?._id || '';
        const url = uid
          ? `/.netlify/functions/threads?userId=${encodeURIComponent(uid)}&sessionId=${sessionId}`
          : `/.netlify/functions/threads?sessionId=${sessionId}`;

        const [threadsRes, chatSessRes] = await Promise.all([
          fetch(url, { headers }),
          fetch('/.netlify/functions/chat?action=sessions', { headers }).catch(() => null)
        ]);
        if (threadsRes.ok) {
          const data = await threadsRes.json();
          const remoteChatSessions = (chatSessRes && chatSessRes.ok) ? ((await chatSessRes.json().catch(() => ({}))).sessions || []) : [];
          if (Array.isArray(data.threads) || remoteChatSessions.length > 0) {
            // Replace with user's verified threads + synced chat sessions, deduplicated by threadId
            setPastShorts(prev => {
              const seen = new Set();
              const byId = new Map();
              (data.threads || []).forEach(item => {
                const tid = item?.threadId || item?.id;
                if (tid && !seen.has(tid)) {
                  seen.add(tid);
                  byId.set(tid, item);
                }
              });
              // Merge synced Standalone #/chat sessions that aren't in threads yet
              remoteChatSessions.forEach(cs => {
                const tid = cs?.id || cs?.sessionId;
                if (tid && !byId.has(tid)) {
                  byId.set(tid, {
                    id: tid,
                    threadId: tid,
                    sessionId: tid,
                    name: cs.title || 'Bang AI Chat',
                    title: cs.title || 'Bang AI Chat',
                    status: 'CHAT',
                    mode: 'CHAT',
                    source: cs.source || 'chat',
                    modelKey: cs.model || 'bang-ai-auto',
                    pinned: Boolean(cs.pinned),
                    pinnedAt: cs.pinnedAt || null,
                    messageCount: cs.messageCount || cs.messages?.length || 0,
                    summaryOnly: Boolean(cs.summaryOnly) && !(Array.isArray(cs.messages) && cs.messages.length > 0),
                    messages: (cs.messages || []).map(m => ({
                      role: m.role,
                      content: m.content || (m.responses ? Object.values(m.responses).map(r => r.content).filter(Boolean).join('\n\n') : ''),
                      reasoningContent: m.reasoningContent || null,
                      webSearch: m.webSearch || null,
                      routing: m.routing || null,
                      followups: m.followups || []
                    })),
                    createdAt: cs.createdAt ? new Date(cs.createdAt).toISOString() : new Date().toISOString(),
                    updatedAt: cs.updatedAt ? new Date(cs.updatedAt).toISOString() : new Date().toISOString()
                  });
                }
              });
              (Array.isArray(prev) ? prev : []).forEach(localItem => {
                const tid = localItem?.threadId || localItem?.id;
                if (!tid) return;
                const remoteItem = byId.get(tid);
                if (!remoteItem) {
                  // Keep recently created local active/completed threads not yet returned by initial snapshot
                  const ageMs = localItem.updatedAt ? Date.now() - new Date(localItem.updatedAt).getTime() : 999999;
                  if (ageMs < 5 * 60 * 1000) byId.set(tid, localItem);
                } else if (localItem.status === 'COMPLETED' && remoteItem.status !== 'COMPLETED') {
                  byId.set(tid, { ...remoteItem, ...localItem });
                }
              });
              const merged = Array.from(byId.values());
              const key = getThreadCacheKey(uid);
              saveThreadsCache(key, merged);
              return merged;
            });
          }
        }
      } catch (err) {
        console.warn('Could not load MongoDB threads:', err.message);
      }
    }

    loadThreadsFromDatabase();
  }, [user?.id, user?.userId, user?._id, sessionId]);

  // Lazy-hydrate full messages if a summaryOnly synced chat thread is opened in Dashboard
  useEffect(() => {
    if (!activeThreadId || !activeThread?.summaryOnly) return;
    if (Array.isArray(activeThread.messages) && activeThread.messages.length > 0) return;
    const token = getAuthToken();
    if (!token) return;

    let isMounted = true;
    fetch(`/.netlify/functions/chat?action=session&id=${encodeURIComponent(activeThreadId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data?.success || !data.session) return;
        const msgs = (data.session.messages || []).map((m) => ({
          role: m.role,
          content: m.content || (m.responses ? Object.values(m.responses).map((r) => r.content).filter(Boolean).join('\n\n') : ''),
          reasoningContent: m.reasoningContent || null,
          webSearch: m.webSearch || null,
          routing: m.routing || null,
          followups: m.followups || []
        }));
        setPastShorts((prev) =>
          prev.map((item) =>
            (item.id === activeThreadId || item.threadId === activeThreadId)
              ? { ...item, messages: msgs, summaryOnly: false }
              : item
          )
        );
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [activeThreadId, activeThread?.summaryOnly]);

  // Track distinct approval timestamps to prevent stale responses from interrupting active generation
  const lastStoryApprovalTimeRef = React.useRef(0);
  const lastScenesApprovalTimeRef = React.useRef(0);
  // Track when user initiated refinement (keeps animation alive until new refined story arrives)
  const refiningStartTimeRef = React.useRef(0);
  // Track previous brief and title to detect changes upon refinement
  const previousBriefRef = React.useRef('');
  const previousTitleRef = React.useRef('');
  // Track last known status per thread to prevent repetitive sound beeping on continuous polling
  const prevPollStatusRef = React.useRef({});
  // Track refinement round per threadId
  const refineRoundsMapRef = React.useRef({});
  // Track expected refinement round during active refinement to avoid premature dismissals
  const expectedRefineRoundRef = React.useRef(0);
  // Track locally cancelled threads to prevent race conditions from reviving generating animations
  const cancelledThreadsRef = React.useRef(new Set());
  const pollStatusRef = React.useRef(null);
  const triggerApprovalPoll = useCallback(() => {
    if (typeof pollStatusRef.current === 'function') {
      pollStatusRef.current();
    }
  }, []);

  // ─── 2. LIVE POLLING — adaptive interval, truth-based status sync ───
  useEffect(() => {
    let pollInterval;
    let stopped = false;

    async function pollStatus() {
      pollStatusRef.current = pollStatus;
      if (!activeThreadId || stopped) return;

      try {
        const res = await fetch(
          `/.netlify/functions/story-approval?threadId=${encodeURIComponent(activeThreadId)}&_t=${Date.now()}`,
          { headers: { 'Cache-Control': 'no-cache, no-store' } }
        );
        if (!res.ok || stopped) return;
        const data = await res.json();

        // Ignore if it's for a different thread
        if (data.threadId && data.threadId !== activeThreadId) return;

        const status = data.status;

        // If thread was cancelled locally by creator, strictly prevent any animation resurrection!
        if (cancelledThreadsRef.current.has(activeThreadId)) {
          if (status === 'CANCELLED') {
            cancelledThreadsRef.current.delete(activeThreadId);
          }
          setIsGenerating(false);
          setGenerationStage('');
          lastStoryApprovalTimeRef.current = 0;
          lastScenesApprovalTimeRef.current = 0;
          refiningStartTimeRef.current = 0;
          generationStartTimeRef.current = 0;
          return;
        }

        const prevStatus = prevPollStatusRef.current[activeThreadId];
        const isStatusTransition = prevStatus !== status;
        prevPollStatusRef.current[activeThreadId] = status;

        console.log('[Website] Poll received status from n8n Cloud:', status, '| isTransition:', isStatusTransition, '| videoUrl:', data.videoUrl || data.story?.videoUrl || 'none');

        // ── ACTIVE SERVER GENERATION / RENDERING STATES ──────────────
        if (status === 'GENERATING_SCENES' || status === 'RENDERING_VIDEO' || status === 'GENERATING') {
          setIsGenerating(true);
          const stageMsg = status === 'RENDERING_VIDEO'
            ? 'Autonomous HD video rendering running in Bang AI Cloud...'
            : (status === 'GENERATING_SCENES' ? 'Generating master screenplay in Bang AI Cloud...' : 'Connecting to Bang AI Cloud Pipeline...');
          setGenerationStage(stageMsg);
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            return { ...t, status, generationStage: stageMsg };
          }));
          return;
        }

        if (!data.hasStory && !['COMPLETED', 'RENDER_FAILED', 'FAILED', 'CANCELLED', 'DUPLICATE_TOPIC', 'WORKFLOW_INACTIVE', 'EXECUTION_TIMEOUT'].includes(status)) return;

        // ── DUPLICATE TOPIC ─────────────────────────────────────────
        if (status === 'DUPLICATE_TOPIC') {
          if (isStatusTransition) audioEngine.playSfx('click');
          setIsGenerating(false);
          setGenerationStage('');
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            const existing = t.messages || [];
            const msgText = `⚠️ Topic already covered: "${data.matchedTitle || data.story?.matchedTitle || 'Duplicate topic'}".`;
            return {
              ...t, status: 'DUPLICATE_TOPIC',
              errorMessage: data.message || 'Duplicate topic detected',
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
          return;
        }

        // ── CANCELLED ───────────────────────────────────────────────
        if (status === 'CANCELLED') {
          if (isStatusTransition) audioEngine.playSfx('click');
          setIsGenerating(false);
          setGenerationStage('');
          lastStoryApprovalTimeRef.current = 0;
          lastScenesApprovalTimeRef.current = 0;
          refiningStartTimeRef.current = 0;
          generationStartTimeRef.current = 0;
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            const existing = t.messages || [];
            const msgText = `⏹️ Generation was cancelled by creator.`;
            return {
              ...t, status: 'CANCELLED',
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
          return;
        }

        // ── WORKFLOW INACTIVE / EXECUTION TIMEOUT ───────────────────
        if (status === 'WORKFLOW_INACTIVE' || status === 'EXECUTION_TIMEOUT') {
          if (isStatusTransition) audioEngine.playSfx('click');
          setIsGenerating(false);
          setGenerationStage('');
          lastStoryApprovalTimeRef.current = 0;
          lastScenesApprovalTimeRef.current = 0;
          refiningStartTimeRef.current = 0;
          generationStartTimeRef.current = 0;
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            const existing = t.messages || [];
            const msgText = status === 'EXECUTION_TIMEOUT'
              ? `⏱️ Workflow execution timed out or stalled: ${data.errorMessage || 'Please retry.'}`
              : `⏱️ Workflow execution was cancelled or inactive. ${data.errorMessage || 'You can retry the pipeline.'}`;
            return {
              ...t,
              status: status,
              errorMessage: data.errorMessage || (status === 'EXECUTION_TIMEOUT'
                ? 'Video generation timed out after the extended 2-hour window. Please retry.'
                : 'Bang AI pipeline execution was temporarily unavailable. Please retry.'),
              canRetryAt: data.canRetryAt || null,
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
          return;
        }

        // ── RENDER FAILED / FAILED ──────────────────────────────────
        if (status === 'RENDER_FAILED' || status === 'FAILED') {
          if (isStatusTransition) audioEngine.playSfx('warning');
          setIsGenerating(false);
          setGenerationStage('');
          lastStoryApprovalTimeRef.current = 0;
          lastScenesApprovalTimeRef.current = 0;
          refiningStartTimeRef.current = 0;
          generationStartTimeRef.current = 0;
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            const existing = t.messages || [];
            const msgText = `❌ ${data.errorMessage || 'Video generation encountered an error. Your credit has been preserved.'}`;
            return {
              ...t, status: 'FAILED',
              errorMessage: data.errorMessage || 'Generation failed. Your credit has been preserved.',
              detailedError: data.detailedError || null,
              failedNode: data.failedNode || null,
              canRetryAt: data.canRetryAt || null,
              retryCooldownSeconds: data.retryCooldownSeconds || 300,
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
          return;
        }

        // ── COMPLETED ───────────────────────────────────────────────
        if (status === 'COMPLETED' || status === 'VIDEO_COMPLETED') {
          lastScenesApprovalTimeRef.current = 0;
          lastStoryApprovalTimeRef.current = 0;
          if (isStatusTransition) audioEngine.playSfx('boom');
          setIsGenerating(false);
          setGenerationStage('');
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            const existing = t.messages || [];
            const realUrl = data.youtubeUrl || data.story?.youtubeUrl || t.youtubeUrl;
            const hasVideoId = !!(data.videoId || data.story?.videoId || t.videoId);
            const msgText = (realUrl && hasVideoId)
              ? `🎉 **Video Uploaded to YouTube!**\n\n📺 ${realUrl}`
              : `🎉 **Video Render Complete!**`;
            const hasCompletionMsg = realUrl
              ? existing.some(m => (m.youtubeUrl === realUrl) || (m.content || '').includes(realUrl))
              : existing.some(m => (m.content || '').includes('Video Render Complete'));
            const reportedScore = Number(
              data.criticScore ?? data.story?.criticScore ?? data.viralityScore ?? data.story?.viralityScore
            );
            return {
              ...t,
              status: 'COMPLETED',
              criticScore: Number.isFinite(reportedScore) && reportedScore > 0 ? reportedScore : t.criticScore,
              criticVerdict: data.criticVerdict || data.story?.criticVerdict || t.criticVerdict || null,
              finalSettings: data.finalSettings || data.story?.finalSettings || t.finalSettings || null,
              scenesSource: data.scenesSource || data.story?.scenesSource || t.scenesSource || null,
              templateId: data.templateId || data.story?.templateId || t.templateId || null,
              templateName: data.templateName || data.story?.templateName || t.templateName || null,
              channelTitle: data.channelTitle || data.story?.channelTitle || t.channelTitle || null,
              privacyStatus: data.privacyStatus || data.finalSettings?.privacyStatus || data.story?.privacyStatus || t.privacyStatus || null,
              createdAt: data.createdAt || t.createdAt || null,
              updatedAt: data.updatedAt || t.updatedAt || null,
              uploadStatus: data.uploadStatus || data.story?.uploadStatus || t.uploadStatus || (realUrl ? 'UPLOADED' : 'PENDING'),
              uploadError: data.uploadError !== undefined ? data.uploadError : (data.story?.uploadError ?? t.uploadError ?? null),
              ytUploadStatus: data.ytUploadStatus || data.story?.ytUploadStatus || t.ytUploadStatus || null,
              ytProcessingStatus: data.ytProcessingStatus || data.story?.ytProcessingStatus || t.ytProcessingStatus || null,
              bytesUploaded: data.bytesUploaded ?? data.story?.bytesUploaded ?? t.bytesUploaded ?? null,
              title: data.title || data.story?.title || t.title,
              videoUrl: data.videoUrl || data.story?.videoUrl || t.videoUrl,
              youtubeUrl: realUrl || null,
              videoId: data.videoId || data.story?.videoId || t.videoId || null,
              scenes: data.scenes || data.story?.scenes || t.scenes,
              youtubeDescription: data.youtubeDescription || data.story?.youtubeDescription || t.youtubeDescription,
              tags: data.tags || data.story?.tags || t.tags,
              messages: hasCompletionMsg ? existing : [...existing, { role: 'assistant', youtubeUrl: realUrl || null, content: msgText }]
            };
          }));
          return;
        }

        // ── SCENES READY (Stage 2) ───────────────────────────────────
        // Guard against stale SCENES_READY_FOR_APPROVAL when user already approved Stage 2 for video rendering (2h window)
        const timeSinceScenesApproval = Date.now() - lastScenesApprovalTimeRef.current;
        if (lastScenesApprovalTimeRef.current > 0 && timeSinceScenesApproval < 7200000) {
          setIsGenerating(true);
          setGenerationStage('Autonomous HD video rendering running in Bang AI Cloud...');
          return;
        }

        // If user actively requested scene refinement, check if this is the genuinely new refined response
        if (refiningStartTimeRef.current > 0 && status === 'SCENES_READY_FOR_APPROVAL') {
          const rawSceneTime = data.storyTimestamp || data.story?.timestamp || data.timestamp || data.refineTimestamp || data.updatedAt || 0;
          const sceneTime = rawSceneTime ? new Date(rawSceneTime).getTime() : 0;

          const isTimestampNew = sceneTime >= refiningStartTimeRef.current - 1000;

          if (!isTimestampNew) {
            console.log('[Website] Screenplay Doctor is still refining scenes in n8n... keeping animation active');
            setIsGenerating(true);
            setGenerationStage(`AI Agent Screenplay Doctor is refining 5 scenes (Round ${expectedRefineRoundRef.current || 1})...`);
            return;
          } else {
            console.log('[Website] Newly refined scenes received from Screenplay Doctor!');
            refiningStartTimeRef.current = 0;
            expectedRefineRoundRef.current = 0;
            audioEngine.playSfx('success');
          }
        }

        if (status === 'SCENES_READY_FOR_APPROVAL') {
          // Scenes have successfully arrived! Unset stage 1 approval lock
          lastStoryApprovalTimeRef.current = 0;

          if (isStatusTransition && refiningStartTimeRef.current === 0) audioEngine.playSfx('success');
          setIsGenerating(false);
          setGenerationStage('');
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            // Never snap back from more advanced states
            if (['RENDERING_VIDEO', 'COMPLETED'].includes(t.status)) return t;
            const existing = t.messages || [];
            const titleStr = data.story?.suggestedTitle || data.story?.title || data.title || t.title;
            const sceneCount = Array.isArray(data.scenes) ? data.scenes.length : (data.totalScenes || 5);
            const msgText = `🎬 Final ${sceneCount} scenes generated: "${titleStr}". Review before video rendering.`;
            return {
              ...t, status: 'SCENES_READY_FOR_APPROVAL',
              title: titleStr,
              executionId: data.executionId || data.story?.executionId || t.executionId,
              totalScenes: sceneCount,
              finalSettings: data.finalSettings || data.story?.finalSettings || t.finalSettings,
              story: {
                ...(data.story || t.story || {}),
                changedFields: data.changedFields || data.story?.changedFields || null,
                changedScenes: data.changedScenes || data.story?.changedScenes || null,
                changeSummary: data.changeSummary || data.story?.changeSummary || null,
                refineFailed: data.refineFailed ?? data.story?.refineFailed ?? false,
                failReason: data.failReason || data.story?.failReason || null,
                refineRound: data.refineRound || data.story?.refineRound || t.refineRound || 1,
                refineMode: data.refineMode || data.story?.refineMode || null
              },
              scenes: data.scenes || data.story?.scenes || t.scenes,
              changedFields: data.changedFields || data.story?.changedFields || null,
              changedScenes: data.changedScenes || data.story?.changedScenes || null,
              changeSummary: data.changeSummary || data.story?.changeSummary || null,
              refineFailed: data.refineFailed ?? data.story?.refineFailed ?? false,
              failReason: data.failReason || data.story?.failReason || null,
              refineRound: data.refineRound || data.story?.refineRound || t.refineRound || 1,
              approveUrl: data.approveUrl || data.story?.approveUrl || t.approveUrl,
              cancelUrl: data.cancelUrl || data.story?.cancelUrl || t.cancelUrl,
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
          return;
        }

        // ── STORY READY (Stage 1) ────────────────────────────────────
        // Guard against stale READY_FOR_APPROVAL when user already approved Stage 1 for scene generation
        const timeSinceStoryApproval = Date.now() - lastStoryApprovalTimeRef.current;
        if (lastStoryApprovalTimeRef.current > 0 && timeSinceStoryApproval < 600000) {
          setIsGenerating(true);
          setGenerationStage('Generating 5-scene master screenplay in Bang AI Cloud...');
          return;
        }

        // If user actively requested refinement, check if this is the genuinely new refined story
        if (refiningStartTimeRef.current > 0 && status === 'READY_FOR_APPROVAL') {
          const currentBrief = (data.story?.storyBrief || data.storyBrief || '').trim();
          const currentTitle = (data.story?.suggestedTitle || data.title || '').trim();
          const storyChanged = (currentBrief && previousBriefRef.current && currentBrief !== previousBriefRef.current) || (currentTitle && previousTitleRef.current && currentTitle !== previousTitleRef.current);

          const rawStoryTime = data.storyTimestamp || data.story?.timestamp || data.timestamp || data.refineTimestamp || data.updatedAt || 0;
          const storyTime = rawStoryTime ? new Date(rawStoryTime).getTime() : 0;

          const isTimestampNew = storyTime >= refiningStartTimeRef.current - 1000;
          const isNewRefined = storyChanged || isTimestampNew;

          if (!isNewRefined) {
            console.log('[Website] Story Doctor is still refining story in n8n... keeping animation active');
            setIsGenerating(true);
            setGenerationStage(`AI Agent Story Doctor is refining story brief (Round ${expectedRefineRoundRef.current || 1})...`);
            return;
          } else {
            console.log('[Website] Newly refined story received from Story Doctor!');
            refiningStartTimeRef.current = 0;
            expectedRefineRoundRef.current = 0;
            audioEngine.playSfx('success');
          }
        }

        if (status === 'READY_FOR_APPROVAL') {
          if (isStatusTransition && refiningStartTimeRef.current === 0) audioEngine.playSfx('success');
          setIsGenerating(false);
          setGenerationStage('');
          setPastShorts(prev => prev.map(t => {
            if (t.threadId !== activeThreadId && t.id !== activeThreadId) return t;
            // Never snap back from a more advanced state
            if (['GENERATING_SCENES', 'SCENES_READY_FOR_APPROVAL', 'RENDERING_VIDEO', 'COMPLETED'].includes(t.status)) return t;
            const existing = t.messages || [];
            const titleStr = data.story?.suggestedTitle || data.title || t.title;
            const msgText = (data.refined || data.story?.refined)
              ? `✍️ Refined story ready for review: "${titleStr}"`
              : `Story ready for review: "${titleStr}"`;
            return {
              ...t, status: 'READY_FOR_APPROVAL',
              title: titleStr,
              executionId: data.executionId || data.story?.executionId || t.executionId,
              totalScenes: data.totalScenes || t.totalScenes || 5,
              story: {
                ...(data.story || data),
                changedFields: data.changedFields || data.story?.changedFields || null,
                changedScenes: data.changedScenes || data.story?.changedScenes || null,
                changeSummary: data.changeSummary || data.story?.changeSummary || null,
                refineFailed: data.refineFailed ?? data.story?.refineFailed ?? false,
                failReason: data.failReason || data.story?.failReason || null,
                refineRound: data.refineRound || data.story?.refineRound || t.refineRound || 1,
                refineMode: data.refineMode || data.story?.refineMode || null
              },
              scenes: null,
              changedFields: data.changedFields || data.story?.changedFields || null,
              changedScenes: data.changedScenes || data.story?.changedScenes || null,
              changeSummary: data.changeSummary || data.story?.changeSummary || null,
              refineFailed: data.refineFailed ?? data.story?.refineFailed ?? false,
              failReason: data.failReason || data.story?.failReason || null,
              refineRound: data.refineRound || data.story?.refineRound || t.refineRound || 1,
              approveUrl: data.approveUrl || data.story?.approveUrl || t.approveUrl,
              cancelUrl: data.cancelUrl || data.story?.cancelUrl || t.cancelUrl,
              messages: existing.some(m => m.content === msgText) ? existing : [...existing, { role: 'assistant', content: msgText }]
            };
          }));
        }
      } catch (pollErr) {
        console.warn('[Website] Poll error (non-fatal):', pollErr.message);
      }
    }

    // Adaptive polling: 2s when actively generating, 4s otherwise
    if (activeThreadId) {
      const currentStatus = pastShorts.find(t => t.id === activeThreadId || t.threadId === activeThreadId)?.status;
      const isActive = ACTIVE_STATUSES.includes(currentStatus);
      const interval = isActive ? 2000 : 4000;

      const t0 = setTimeout(pollStatus, 500);
      pollInterval = setInterval(pollStatus, interval);
      return () => {
        stopped = true;
        clearTimeout(t0);
        clearInterval(pollInterval);
      };
    }
  }, [activeThreadId, pastShorts.find(t => t.id === activeThreadId || t.threadId === activeThreadId)?.status]);

  // ─── THREAD SELECTION & ACTIONS ──────────────────────────────────
  const handleSelectShort = (threadId) => {
    const t = pastShorts.find(x => x.id === threadId || x.threadId === threadId);
    if (!t) return;
    const tid = t.threadId || t.id;
    setActiveThreadId(tid);
    if (typeof onNavigate === 'function') {
      onNavigate('dashboard/t/' + tid);
    }
    setPrompt('');
    if (t.voiceId) setVoiceId(t.voiceId);
    if (t.visualStyleId) setStyleId(t.visualStyleId);
    if (t.musicId) setMusicId(resolveMusicId(t.musicId));
    if (t.language) setLanguage(t.language);
    const active = ACTIVE_STATUSES.includes(t.status);
    setIsGenerating(active);
    if (active) {
      if (t.status === 'RENDERING_VIDEO') {
        setGenerationStage('Autonomous HD video rendering running in Bang AI Cloud...');
      } else if (t.status === 'GENERATING_SCENES') {
        setGenerationStage('Generating master screenplay in Bang AI Cloud...');
      } else {
        setGenerationStage('Connecting to Bang AI Cloud Pipeline...');
      }
    }
    setIsChatResponding(false);
  };

  const handleSelectTemplate = (item) => {
    audioEngine.playSfx('click');
    setPrompt(item.prompt);
    if (item.voice) setVoiceId(item.voice);
    if (item.style) setStyleId(item.style);
    setActiveThreadId(null);
    if (typeof onNavigate === 'function') {
      onNavigate('dashboard');
    }
    setIsGenerating(false);
    setIsChatResponding(false);

    setTimeout(() => {
      const el = document.getElementById('shorts-prompt-input');
      if (el) el.focus();
    }, 100);
  };

  const handleNewShort = () => {
    setActiveThreadId(null);
    if (typeof onNavigate === 'function') {
      onNavigate('dashboard');
    }
    setPrompt('');
    setIsGenerating(false);
    setIsChatResponding(false);
    setTimeout(() => {
      const el = document.getElementById('shorts-prompt-input');
      if (el) el.focus();
    }, 100);
  };

  const handleDeleteShort = async (id) => {
    audioEngine.playSfx('click');
    setPastShorts(prev => {
      const updated = prev.filter(x => x.id !== id && x.threadId !== id);
      if (typeof window !== 'undefined') {
        const uid = user?.id || user?.userId || user?._id || '';
        const key = getThreadCacheKey(uid);
        saveThreadsCache(key, updated);
      }
      return updated;
    });

    try {
      const token = getAuthToken();
      fetch(`/.netlify/functions/threads?threadId=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      }).catch(() => { });
    } catch (e) { }

    if (activeThreadId === id) {
      handleNewShort();
    }
  };

  const handleTogglePinShort = (id) => {
    audioEngine.playSfx('click');
    let nextPinnedValue = false;
    setPastShorts(prev => {
      const updated = prev.map(x => {
        if (x.id !== id && x.threadId !== id) return x;
        nextPinnedValue = !x.pinned;
        return { ...x, pinned: nextPinnedValue, pinnedAt: nextPinnedValue ? Date.now() : null };
      });
      if (typeof window !== 'undefined') {
        const uid = user?.id || user?.userId || user?._id || '';
        localStorage.setItem(getThreadCacheKey(uid), JSON.stringify(updated));
      }
      return updated;
    });
    try {
      const token = getAuthToken();
      if (token) {
        fetch('/.netlify/functions/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ threadId: id, pinOnly: true, pinned: nextPinnedValue })
        }).catch(() => {});
      }
    } catch (e) {}
  };

  // ─── UNIVERSAL CONVERSATIONAL MESSAGE & DISPATCH HANDLER ─────────
  const handleGenerate = async (overrideMode, overridePrompt, options = {}) => {
    const rawText = (overridePrompt !== undefined ? overridePrompt : prompt) || '';
    if (!rawText.trim()) return;

    const messageText = rawText.trim();
    const mode = overrideMode || detectMode(messageText);

    // /studio now navigates to the standalone Design Studio route.
    if (mode === 'STUDIO' || messageText.startsWith('/studio')) {
      audioEngine.playSfx('shimmer');
      const askedTab = messageText.replace(/^\/studio\s*/i, '').trim().toLowerCase();
      const tab = ['voices', 'subtitles', 'music'].includes(askedTab) ? askedTab : 'voices';
      setPrompt('');
      handleOpenStudio(tab);
      return;
    }

    // ── GUARD: Check if YouTube token is expired before launching video generation ──
    const effectiveAutoUpload = options.forceWithoutUpload ? false : autoUploadToYouTube;
    if (mode === 'VIDEO_GENERATION' && effectiveAutoUpload && isChannelTokenExpired) {
      audioEngine.playSfx('click');
      setTokenExpiredModalData({
        channelTitle: activeChannel?.channelTitle || 'Connected Channel',
        channelId: activeChannel?.channelId,
        pendingMode: overrideMode,
        pendingPrompt: overridePrompt
      });
      setShowTokenExpiredModal(true);
      return;
    }

    const startTime = Date.now();
    generationStartTimeRef.current = startTime;

    let currentThreadId = activeThreadId;
    if (!currentThreadId || (mode === 'VIDEO_GENERATION' && activeThread?.status === 'COMPLETED')) {
      currentThreadId = 'thread-' + startTime;
      setActiveThreadId(currentThreadId);
      if (typeof onNavigate === 'function') {
        onNavigate('dashboard/t/' + currentThreadId);
      }
    }

    cancelledThreadsRef.current.delete(currentThreadId);

    const newThreadEntry = {
      id: currentThreadId,
      threadId: currentThreadId,
      sessionId: sessionId,
      name: messageText.substring(0, 32) + (messageText.length > 32 ? '...' : ''),
      title: messageText,
      rawUserInput: messageText,
      voiceId: voiceId,
      elevenLabsVoiceId: videoSettings?.elevenLabsVoiceId || '',
      voiceModel: voiceModel,
      enableAudioTags: enableAudioTags,
      voiceSpeed: videoSettings?.voiceSpeed ?? 1.10,
      visualStyleId: styleId,
      musicId: musicId,
      musicTrackUrl: videoSettings?.musicTrackUrl || '',
      musicVolume: videoSettings?.musicVolume ?? 0.08,
      subtitleSettings: videoSettings?.subtitleSettings || null,
      aspectRatio: '9:16',
      uploadStatus: 'PENDING',
      language: language,
      criticScore: activeThread?.criticScore ?? null,
      criticVerdict: activeThread?.criticVerdict ?? null,
      finalSettings: activeThread?.finalSettings ?? null,
      scenesSource: activeThread?.scenesSource ?? null,
      status: mode === 'VIDEO_GENERATION' ? 'GENERATING' : (activeThread?.status || 'CHAT'),
      story: activeThread?.story || null,
      scenes: activeThread?.scenes || null,
      messages: [
        ...(activeThread?.messages || []),
        { role: 'user', content: messageText }
      ],
      createdAt: activeThread?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setPastShorts(prev => {
      const idx = prev.findIndex(t => t.id === currentThreadId || t.threadId === currentThreadId);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = newThreadEntry;
        return updated;
      }
      return [newThreadEntry, ...prev];
    });

    setPrompt('');

    if (mode === 'CHAT') {
      audioEngine.playSfx('click');
      stopChatRef.current = false;
      setIsGenerating(false);
      setIsChatResponding(true);

      const cleanUserText = messageText.replace(/^\/(chat|hook|tags|script)\s*/i, '').trim() || messageText;
      const priorMsgs = (activeThread?.messages || [])
        .filter(m => m && m.role && (m.content || '').trim())
        .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content) }));
      const historyPayload = [...priorMsgs, { role: 'user', content: cleanUserText }];
      const assistantPlaceholderId = `dash-a-${Date.now()}`;

      // Append streaming placeholder message cleanly
      setPastShorts(prev => prev.map(t =>
        (t.threadId === currentThreadId || t.id === currentThreadId)
          ? {
            ...t,
            status: 'CHAT',
            mode: 'CHAT',
            messages: [
              ...(t.messages || []),
              {
                id: assistantPlaceholderId,
                role: 'assistant',
                content: '',
                isStreaming: true,
                isThinking: !!chatReasoning,
                reasoningContent: '',
                routing: null,
                followups: []
              }
            ]
          }
          : t
      ));

      try {
        const token = getAuthToken();
        const turnId = `dct_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await executeBangAIChatStream({
          token,
          stopRef: stopChatRef,
          onBilling: updateStoredUserBilling,
          payload: {
            mode: 'CHAT',
            modelKey: chatModelKey || 'bang-ai-auto',
            message: cleanUserText,
            messages: historyPayload,
            webSearch: !!chatWebSearch,
            reasoning: chatThinkingLevel ? chatThinkingLevel !== 'off' : !!chatReasoning,
            thinkingLevel: chatThinkingLevel || (chatReasoning ? 'high' : 'off'),
            sessionId: currentThreadId,
            threadId: currentThreadId,
            source: 'dashboard',
            autoRouted: !chatModelKey || chatModelKey === 'bang-ai-auto',
            turnId
          },
          onRouting: (rMeta) => {
            setPastShorts(prev => prev.map(t =>
              (t.threadId === currentThreadId || t.id === currentThreadId)
                ? {
                  ...t,
                  messages: (t.messages || []).map(m =>
                    m.id === assistantPlaceholderId ? { ...m, routing: rMeta } : m
                  )
                }
                : t
            ));
          },
          onToolEvent: (toolEvents) => {
            setPastShorts(prev => prev.map(t =>
              (t.threadId === currentThreadId || t.id === currentThreadId)
                ? {
                  ...t,
                  messages: (t.messages || []).map(m =>
                    m.id === assistantPlaceholderId ? { ...m, toolEvents } : m
                  )
                }
                : t
            ));
          },
          onToken: ({ content, reasoningContent, routing, toolEvents }) => {
            setPastShorts(prev => prev.map(t =>
              (t.threadId === currentThreadId || t.id === currentThreadId)
                ? {
                  ...t,
                  messages: (t.messages || []).map(m =>
                    m.id === assistantPlaceholderId
                      ? {
                        ...m,
                        content,
                        isStreaming: true,
                        isThinking: Boolean(!content && (reasoningContent || m.reasoningContent)),
                        routing,
                        toolEvents: Array.isArray(toolEvents) ? toolEvents : m.toolEvents,
                        reasoningContent: reasoningContent || m.reasoningContent
                      }
                      : m
                  )
                }
                : t
            ));
          },
          onDone: (final) => {
            audioEngine.playSfx('success');
            setIsChatResponding(false);
            setPastShorts(prev => prev.map(t =>
              (t.threadId === currentThreadId || t.id === currentThreadId)
                ? {
                  ...t,
                  status: 'CHAT',
                  mode: 'CHAT',
                  updatedAt: new Date().toISOString(),
                  messages: (t.messages || []).map(m =>
                    m.id === assistantPlaceholderId
                      ? {
                        ...m,
                        content: final.content,
                        isStreaming: false,
                        isThinking: false,
                        thoughtDuration: final.thoughtDuration,
                        reasoningContent: final.reasoningContent || m.reasoningContent,
                        webSearch: final.webSearch || null,
                        toolEvents: final.toolEvents || m.toolEvents || [],
                        launchCards: final.launchCards || [],
                        routing: final.routing || m.routing || null,
                        followups: Array.isArray(final.followups) ? final.followups : []
                      }
                      : m
                  )
                }
                : t
            ));
            refreshChatMemoryCount();
          }
        });
      } catch (chatErr) {
        audioEngine.playSfx('click');
        setIsChatResponding(false);
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'CHAT',
              messages: (t.messages || []).map(m =>
                m.id === assistantPlaceholderId
                  ? { ...m, content: `⚠️ ${chatErr.message || 'Chat request failed. Please retry.'}`, isStreaming: false, isThinking: false, isError: true }
                  : m
              )
            }
            : t
        ));
      }
      return;
    }

    if (mode === 'VIDEO_GENERATION') {
      audioEngine.playSfx('shimmer');
      setIsGenerating(true);
      setIsChatResponding(false);
      setGenerationStage('Connecting to Bang AI Cloud Pipeline...');
    } else {
      audioEngine.playSfx('click');
      setIsChatResponding(true);
      setIsGenerating(false);
    }

    try {
      const authToken = getAuthToken();
      const res = await fetch('/.netlify/functions/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          threadId: currentThreadId,
          sessionId: sessionId,
          message: messageText,
          mode: mode,
          settings: (() => {
            const isAzure = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(voiceId || '');
            const matchedV = VOICES.find(v => v.id === voiceId || v.elevenLabsId === voiceId);
            const effMusicUrl = musicId === 'none' ? '' : (videoSettings?.musicTrackUrl || getMusicTrackById(musicId).audioUrl || '');
            return {
              voiceId,
              elevenLabsVoiceId: isAzure ? '' : (matchedV?.elevenLabsId || voiceId),
              voiceModel: isAzure ? 'azure' : resolveVoiceModelClient(videoSettings?.voiceModel, 'elevenlabs'),
              enableAudioTags: videoSettings?.enableAudioTags !== false,
              voiceSpeed,
              voiceVolume: videoSettings?.voiceVolume ?? 1.0,
              visualStyle: styleId,
              musicId,
              musicTrackUrl: effMusicUrl,
              musicVolume: effMusicUrl === '' ? 0 : (isFinite(Number(musicVolume)) ? Math.max(0, Math.min(0.4, Number(musicVolume))) : 0.08),
              subtitleSettings,
              language,
              autoUploadToYouTube: effectiveAutoUpload,
              forceWithoutUpload: !!options.forceWithoutUpload,
              uploadMode: videoSettings?.uploadMode || 'standard',
              selectedChannelId,
              channelId: selectedChannelId,
              selectedSheetId,
              sheetId: selectedSheetId,
              autoLogToSheet,
              privacyStatus,
              token: getAuthToken(),
              email: (getStoredUser() || {}).email || '',
              userId: (getStoredUser() || {}).id || (getStoredUser() || {}).userId || (getStoredUser() || {})._id || ''
            };
          })()
        })
      });

      let chatData = {};
      try {
        chatData = await res.json();
      } catch (parseErr) {
        chatData = { error: 'INVALID_RESPONSE', message: 'Failed to parse response from server.' };
      }

      // If server returned an error (e.g. 502 Workflow Inactive, or 402/403/429 Chat Quota)
      if (!res.ok || chatData.success === false || chatData.error) {
        audioEngine.playSfx('click');
        setIsGenerating(false);
        setIsChatResponding(false);
        const errMsg = chatData.message || chatData.error || `Server responded with HTTP ${res.status}. Please retry in a moment.`;
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? (mode === 'CHAT'
              ? {
                ...t,
                status: 'CHAT',
                messages: [
                  ...(t.messages || []),
                  { role: 'assistant', content: `⚠️ ${errMsg}` }
                ]
              }
              : {
                ...t,
                status: 'WORKFLOW_INACTIVE',
                errorMessage: errMsg,
                n8nStatus: chatData.n8nStatus
              })
            : t
        ));
        return;
      }

      if (chatData.billing) {
        updateStoredUserBilling(chatData.billing);
      }

      if (mode === 'CHAT') {
        audioEngine.playSfx('success');
        setIsChatResponding(false);
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'CHAT',
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: chatData.message }
              ]
            }
            : t
        ));
        return;
      }

      if (mode === 'REFINE_STORY') {
        audioEngine.playSfx('success');
        setIsChatResponding(false);
        setIsGenerating(false);
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'READY_FOR_APPROVAL',
              title: chatData.story?.suggestedTitle || messageText,
              story: chatData.story,
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: `✍️ **Script Doctor Refinement:**\n${chatData.message || 'Story adjusted.'}` }
              ]
            }
            : t
        ));
        return;
      }

      if (mode === 'VIDEO_GENERATION' && chatData.status === 'READY_FOR_APPROVAL' && chatData.story) {
        audioEngine.playSfx('success');
        setIsGenerating(false);
        setIsChatResponding(false);
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'READY_FOR_APPROVAL',
              title: chatData.story.suggestedTitle || messageText,
              story: chatData.story,
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: `Story ready for review: "${chatData.story.suggestedTitle}"` }
              ]
            }
            : t
        ));
        return;
      }
    } catch (err) {
      console.warn('Chat dispatch error:', err.message);
      setIsChatResponding(false);
      setIsGenerating(false);
      setPastShorts(prev => prev.map(t =>
        (t.threadId === currentThreadId || t.id === currentThreadId)
          ? {
            ...t,
            status: 'WORKFLOW_INACTIVE',
            errorMessage: `Could not connect to Bang AI Cloud: ${err.message}. Please retry.`
          }
          : t
      ));
    }
  };

  // ─── STOP / TERMINATE EXECUTION (Instant Cancel from Prompt Bar) ───
  const handleTerminateExecution = async () => {
    audioEngine.playSfx('click');
    stopChatRef.current = true;
    setIsGenerating(false);
    setIsChatResponding(false);
    setGenerationStage('');

    lastStoryApprovalTimeRef.current = 0;
    lastScenesApprovalTimeRef.current = 0;
    refiningStartTimeRef.current = 0;
    generationStartTimeRef.current = 0;

    const targetThreadId = activeThreadId;
    if (!targetThreadId) return;

    cancelledThreadsRef.current.add(targetThreadId);

    setPastShorts(prev => prev.map(t =>
      (t.threadId === targetThreadId || t.id === targetThreadId)
        ? {
          ...t,
          status: 'CANCELLED',
          errorMessage: 'Generation was cancelled by creator.',
          messages: [
            ...(t.messages || []),
            { role: 'assistant', content: '⏹️ Generation cancelled by creator.' }
          ]
        }
        : t
    ));

    try {
      const token = getAuthToken();
      const termRes = await fetch('/.netlify/functions/terminate-execution', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          threadId: targetThreadId,
          sessionId,
          token,
          approveUrl: activeThread?.cancelUrl || activeThread?.approveUrl || activeThread?.story?.cancelUrl || activeThread?.story?.approveUrl,
          reason: 'Creator clicked Stop / Terminate'
        })
      });
      const termData = await termRes.json().catch(() => ({}));
      if (termData.refundedAmount > 0) {
        const curUser = getStoredUser();
        if (curUser) {
          const nextCr = (Number(curUser.credits || 0) + Number(termData.refundedAmount || 0));
          updateStoredUserBilling({ credits: nextCr, creditsRemaining: nextCr });
        }
      }
    } catch (err) {
      console.warn('Terminate execution error:', err.message);
    }
  };

  // ─── REJECT STORY / SCENES (Cancel from Approval Card) ────────────
  const handleRejectStory = async (cancelUrl) => {
    audioEngine.playSfx('click');
    setIsGenerating(false);
    setIsChatResponding(false);
    setGenerationStage('');

    lastStoryApprovalTimeRef.current = 0;
    lastScenesApprovalTimeRef.current = 0;
    refiningStartTimeRef.current = 0;
    generationStartTimeRef.current = 0;

    const targetThreadId = activeThreadId || activeThread?.threadId || activeThread?.id;
    if (!targetThreadId) return;

    cancelledThreadsRef.current.add(targetThreadId);

    setPastShorts(prev => prev.map(t =>
      (t.threadId === targetThreadId || t.id === targetThreadId)
        ? {
          ...t,
          status: 'CANCELLED',
          errorMessage: 'Generation was cancelled by creator.',
          messages: [
            ...(t.messages || []),
            { role: 'assistant', content: '⏹️ Generation cancelled by creator.' }
          ]
        }
        : t
    ));

    try {
      const token = getAuthToken();
      const rejRes = await fetch('/.netlify/functions/approve-story', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          approveUrl: cancelUrl || activeThread?.cancelUrl || activeThread?.approveUrl || activeThread?.story?.cancelUrl || activeThread?.story?.approveUrl,
          executionId: activeThread?.executionId || activeThread?.story?.executionId || null,
          threadId: targetThreadId,
          sessionId,
          token,
          action: 'CANCEL'
        })
      });
      const rejData = await rejRes.json().catch(() => ({}));
      if (rejData.refundedAmount > 0) {
        const curUser = getStoredUser();
        if (curUser) {
          const nextCr = Number(curUser.credits || 0) + Number(rejData.refundedAmount || 0);
          updateStoredUserBilling({ credits: nextCr, creditsRemaining: nextCr });
        }
      }
    } catch (err) {
      console.warn('Reject story error:', err.message);
    }
  };

  // ─── AI AGENT REFINEMENT HANDLER (Stage 1 & Stage 2) ───────────────
  const handleRefineStory = async (params, actionType = 'REFINE_STORY', mode = 'full', scenes = [], round = 1, customApproveUrl = null) => {
    let refinePrompt = '';
    let refineMode = 'full';
    let refineScenes = [];
    let effectiveActionType = 'REFINE_STORY';
    let customUrl = customApproveUrl;

    let customSettings = null;
    if (typeof params === 'object' && params !== null) {
      // Called with object: { actionType, refinePrompt, refineMode, refineScenes, refineRound, approveUrl, customSettings }
      refinePrompt = params.refinePrompt || params.prompt || '';
      refineMode = params.refineMode || params.mode || 'full';
      refineScenes = params.refineScenes || params.scenes || [];
      effectiveActionType = params.actionType || params.action || actionType || 'REFINE_STORY';
      customUrl = params.approveUrl || params.customUrl || customApproveUrl;
      customSettings = params.customSettings || null;
    } else if (typeof params === 'string' && (params === 'REFINE_STORY' || params === 'REFINE_SCENES' || params.startsWith('REFINE'))) {
      // Called with (actionType, prompt, mode, scenes, round, url)
      effectiveActionType = params;
      refinePrompt = String(actionType || '');
      refineMode = typeof mode === 'string' ? mode : 'full';
      refineScenes = Array.isArray(scenes) ? scenes : [];
      customUrl = customApproveUrl;
    } else {
      // Called with (refinePrompt, actionType, url)
      refinePrompt = String(params || '');
      effectiveActionType = (typeof actionType === 'string' && actionType.startsWith('REFINE')) ? actionType : 'REFINE_STORY';
    }

    if (!activeThread || !refinePrompt.trim()) return;

    // Increment refineRound for this thread
    const currentThreadId = activeThreadId || activeThread.threadId || activeThread.id;
    const currentRound = (refineRoundsMapRef.current[currentThreadId] || activeThread.refineRound || 0) + 1;

    const effectiveApproveUrl = customUrl || activeThread.approveUrl || activeThread.story?.approveUrl || activeThread.story?.resumeUrl || activeThread.resumeUrl;

    const stageMsg = effectiveActionType === 'REFINE_SCENES'
      ? `AI Agent Screenplay Doctor is refining 5 scenes (Round ${currentRound})...`
      : `AI Agent Story Doctor is refining story brief (Round ${currentRound})...`;

    // ─── INSTANT UI ANIMATION (Millisecond 0) ────────────────────────
    audioEngine.playSfx('shimmer');
    refineRoundsMapRef.current[currentThreadId] = currentRound;
    expectedRefineRoundRef.current = currentRound;
    lastStoryApprovalTimeRef.current = 0;
    lastScenesApprovalTimeRef.current = 0;
    refiningStartTimeRef.current = Date.now();
    previousBriefRef.current = (activeThread.story?.storyBrief || activeThread.storyBrief || '').trim();
    previousTitleRef.current = (activeThread.story?.suggestedTitle || activeThread.title || '').trim();

    setIsGenerating(true);
    setGenerationStage(stageMsg);

    setPastShorts(prev => prev.map(t =>
      (t.threadId === currentThreadId || t.id === currentThreadId)
        ? {
          ...t,
          status: 'GENERATING',
          generationStage: stageMsg,
          refineRound: currentRound,
          refineMode: refineMode,
          errorMessage: null,
          ...(customSettings ? {
            voiceId: customSettings.voiceId || t.voiceId,
            finalSettings: {
              ...(t.finalSettings || {}),
              ...customSettings
            }
          } : {})
        }
        : t
    ));

    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/approve-story', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          approveUrl: effectiveApproveUrl,
          executionId: activeThread?.executionId || activeThread?.story?.executionId || null,
          threadId: currentThreadId,
          sessionId,
          token,
          action: effectiveActionType,
          refinePrompt: refinePrompt.trim(),
          refineMode,
          refineScenes: Array.isArray(refineScenes) ? refineScenes : [],
          refineRound: currentRound,
          story: activeThread.story || null,
          scenes: customSettings?.scenes || customSettings?.editedScenes || activeThread.scenes || null,
          language: activeThread.story?.language || language || 'English',
          voiceId: customSettings?.voiceId || activeThread?.finalSettings?.voiceId || activeThread.voiceId || voiceId || 'adam',
          elevenLabsVoiceId: customSettings?.elevenLabsVoiceId || activeThread?.finalSettings?.elevenLabsVoiceId || '',
          voiceModel: customSettings?.voiceModel || activeThread?.finalSettings?.voiceModel || activeThread.voiceModel || voiceModel,
          enableAudioTags: customSettings?.enableAudioTags !== undefined ? customSettings.enableAudioTags : (activeThread?.finalSettings?.enableAudioTags !== undefined ? activeThread.finalSettings.enableAudioTags : enableAudioTags),
          voiceSpeed: customSettings?.voiceSpeed ?? activeThread?.finalSettings?.voiceSpeed ?? activeThread.voiceSpeed ?? voiceSpeed,
          visualStyle: customSettings?.visualStyle || activeThread?.visualStyleId || styleId || 'cinematic',
          subtitleSettings: customSettings?.subtitleSettings || activeThread?.finalSettings?.subtitleSettings || subtitleSettings,
          musicId: customSettings?.musicId || activeThread?.finalSettings?.musicId || musicId,
          musicTrackUrl: customSettings?.musicTrackUrl || activeThread?.finalSettings?.musicTrackUrl || '',
          musicVolume: customSettings?.musicVolume ?? activeThread?.finalSettings?.musicVolume ?? musicVolume,
          privacyStatus: customSettings?.privacyStatus || activeThread?.finalSettings?.privacyStatus || privacyStatus
        })
      });

      const data = await res.json();
      if (data?.billing) {
        updateStoredUserBilling(data.billing);
      }

      // Only enter error state IF n8n resume failed!
      if (!res.ok || data.success === false || data.n8nResumed === false) {
        audioEngine.playSfx('click');
        refiningStartTimeRef.current = 0;
        expectedRefineRoundRef.current = 0;
        setIsGenerating(false);
        setGenerationStage('');
        const errMsg = data.error === 'STALE_EXECUTION'
          ? (data.message || 'This approval request has expired or a newer execution is active.')
          : (data.message || data.error || 'Failed to dispatch refinement to Bang AI Story Doctor. Please retry.');
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: effectiveActionType === 'REFINE_SCENES' ? 'SCENES_READY_FOR_APPROVAL' : 'READY_FOR_APPROVAL',
              errorMessage: errMsg
            }
            : t
        ));
        if (data.error === 'STALE_EXECUTION') {
          triggerApprovalPoll();
          setTimeout(triggerApprovalPoll, 500);
        }
        return;
      }

      console.log('[Website] Refinement successfully running in n8n Cloud Pipeline');
    } catch (err) {
      console.warn('Refine story dispatch error:', err.message);
      audioEngine.playSfx('click');
      refiningStartTimeRef.current = 0;
      expectedRefineRoundRef.current = 0;
      setIsGenerating(false);
      setGenerationStage('');
      setPastShorts(prev => prev.map(t =>
        (t.threadId === currentThreadId || t.id === currentThreadId)
          ? {
            ...t,
            status: effectiveActionType === 'REFINE_SCENES' ? 'SCENES_READY_FOR_APPROVAL' : 'READY_FOR_APPROVAL',
            errorMessage: `Network error connecting to AI Agent: ${err.message}`
          }
          : t
      ));
    }
  };

  // ─── USER APPROVES STORY (2-STAGE APPROVAL WORKFLOW) ───────────────
  const handleApproveStory = async (approveUrl, customSettings = {}) => {
    const isStage1 = activeThread?.status === 'READY_FOR_APPROVAL';
    const isStage2 = activeThread?.status === 'SCENES_READY_FOR_APPROVAL';

    const currentThreadId = activeThreadId || activeThread?.threadId || activeThread?.id;

    const chosenVoiceId = customSettings.voiceId || activeThread?.voiceId || voiceId || 'adam';
    const chosenElevenLabsVoiceId = customSettings.elevenLabsVoiceId || (VOICES.find(v => v.id === chosenVoiceId) || {}).elevenLabsId || chosenVoiceId;
    const chosenSubtitleSettings = customSettings.subtitleSettings || subtitleSettings;
    const normalizedSubtitles = ensureCamelCaseSubtitles(chosenSubtitleSettings) || chosenSubtitleSettings;
    const chosenMusicId = resolveMusicId(customSettings.musicId || activeThread?.musicId || musicId);
    const chosenMusicTrackUrl = customSettings.musicTrackUrl || getMusicTrackById(chosenMusicId).audioUrl || '';
    const chosenMusicVolume = customSettings.musicVolume ?? musicVolume ?? 0.08;
    const chosenVoiceSpeed = customSettings.voiceSpeed ?? activeThread?.voiceSpeed ?? voiceSpeed ?? 1.10;
    const isChosenAzApprove = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoiceId || '');
    const chosenVoiceModel = isChosenAzApprove
      ? 'azure'
      : resolveVoiceModelClient(customSettings.voiceModel || activeThread?.finalSettings?.voiceModel || activeThread?.voiceModel || voiceModel || DEFAULT_VOICE_MODEL, 'elevenlabs');
    const chosenEnableAudioTags = customSettings.enableAudioTags !== undefined
      ? customSettings.enableAudioTags !== false
      : (activeThread?.finalSettings?.enableAudioTags !== undefined ? activeThread.finalSettings.enableAudioTags !== false : enableAudioTags);
    const chosenVoiceVolume = customSettings.voiceVolume ?? videoSettings?.voiceVolume ?? 1.0;
    const chosenPrivacyStatus = customSettings.privacyStatus || privacyStatus || 'public';

    if (customSettings.privacyStatus && customSettings.privacyStatus !== privacyStatus) {
      setPrivacyStatus(customSettings.privacyStatus);
    }

    try {
      const token = getAuthToken();
      // 1. Resume / Launch n8n execution with refined story payload + audiovisual customization
      const res = await fetch('/.netlify/functions/approve-story', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          approveUrl: approveUrl || activeThread?.approveUrl || activeThread?.story?.approveUrl,
          executionId: activeThread?.executionId || activeThread?.story?.executionId || null,
          threadId: currentThreadId,
          sessionId,
          action: isStage2 ? 'APPROVE_SCENES' : 'APPROVE',
          story: activeThread?.story || null,
          refinedStory: activeThread?.story || null,
          scenes: customSettings.editedScenes || customSettings.scenes || activeThread?.scenes || null,
          language: activeThread?.story?.language || language || 'English',
          voiceId: chosenVoiceId,
          elevenLabsVoiceId: chosenElevenLabsVoiceId,
          voiceModel: chosenVoiceModel,
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: (function () { const v = Number(chosenVoiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })(),
          visualStyle: activeThread?.visualStyleId || styleId || 'cinematic',
          subtitleSettings: normalizedSubtitles,
          musicId: chosenMusicId,
          musicTrackUrl: chosenMusicTrackUrl,
          musicVolume: chosenMusicTrackUrl === '' ? 0 : (isFinite(Number(chosenMusicVolume)) ? Math.max(0, Math.min(0.4, Number(chosenMusicVolume))) : 0.08),
          voiceVolume: (isFinite(Number(chosenVoiceVolume)) ? Math.max(0, Math.min(2.0, Number(chosenVoiceVolume))) : 1.0),
          autoUploadToYouTube: !!autoUploadToYouTube,
          selectedChannelId,
          channelId: selectedChannelId,
          selectedSheetId,
          sheetId: selectedSheetId,
          autoLogToSheet,
          privacyStatus: chosenPrivacyStatus,
          token: getAuthToken(),
          email: (getStoredUser() || {}).email || '',
          userId: (getStoredUser() || {}).id || (getStoredUser() || {}).userId || (getStoredUser() || {})._id || ''
        })
      });

      const data = await res.json();

      if (!res.ok || data.success === false || data.n8nResumed === false) {
        // Workflow was inactive or offline -> DO NOT SHOW FAKE GENERATION
        audioEngine.playSfx('click');
        setIsGenerating(false);
        setGenerationStage('');
        const errMsg = data.error === 'STALE_EXECUTION'
          ? (data.message || 'This approval request has expired or a newer execution is active.')
          : (data.message || 'Workflow approval failed. Please retry.');
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              errorMessage: errMsg
            }
            : t
        ));
        if (data.error === 'STALE_EXECUTION') {
          triggerApprovalPoll();
          setTimeout(triggerApprovalPoll, 500);
        }
        return;
      }

      // DISPATCH VERIFIED: Enter next stage
      audioEngine.playSfx('success');
      if (isStage1) {
        lastStoryApprovalTimeRef.current = Date.now();
        lastScenesApprovalTimeRef.current = 0;
        generationStartTimeRef.current = Date.now();
        setIsGenerating(true);
        const stage1SceneCount = activeThread?.totalScenes || (Array.isArray(activeThread?.scenes) ? activeThread.scenes.length : 5);
        setGenerationStage(`Generating ${stage1SceneCount}-scene master screenplay in Bang AI Cloud...`);
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'GENERATING_SCENES',
              errorMessage: null,
              finalSettings: {
                ...(t.finalSettings || {}),
                voiceId: chosenVoiceId,
                elevenLabsVoiceId: chosenElevenLabsVoiceId,
                voiceModel: chosenVoiceModel,
                enableAudioTags: chosenEnableAudioTags,
                voiceSpeed: chosenVoiceSpeed,
                visualStyle: activeThread?.visualStyleId || styleId || 'cinematic',
                subtitleSettings: normalizedSubtitles,
                musicId: chosenMusicId,
                musicTrackUrl: chosenMusicTrackUrl,
                musicVolume: chosenMusicVolume,
                privacyStatus: chosenPrivacyStatus
              }
            }
            : t
        ));
      } else if (isStage2) {
        lastScenesApprovalTimeRef.current = Date.now();
        lastStoryApprovalTimeRef.current = 0;
        generationStartTimeRef.current = Date.now();
        setIsGenerating(true);
        setGenerationStage('Autonomous HD video rendering dispatched on Bang AI Cloud...');
        setPastShorts(prev => prev.map(t =>
          (t.threadId === currentThreadId || t.id === currentThreadId)
            ? {
              ...t,
              status: 'RENDERING_VIDEO',
              scenes: customSettings.editedScenes || customSettings.scenes || t.scenes || null,
              finalSettings: {
                ...(t.finalSettings || {}),
                voiceId: chosenVoiceId,
                elevenLabsVoiceId: chosenElevenLabsVoiceId,
                voiceModel: chosenVoiceModel,
                enableAudioTags: chosenEnableAudioTags,
                voiceSpeed: chosenVoiceSpeed,
                visualStyle: activeThread?.visualStyleId || styleId || 'cinematic',
                subtitleSettings: normalizedSubtitles,
                musicId: chosenMusicId,
                musicTrackUrl: chosenMusicTrackUrl,
                musicVolume: chosenMusicVolume,
                privacyStatus: chosenPrivacyStatus,
                scenes: customSettings.editedScenes || customSettings.scenes || t.scenes || null
              },
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: '🎬 Scenes approved! Autonomous HD video rendering pipeline dispatched on Bang AI Cloud...' }
              ]
            }
            : t
        ));
      }
    } catch (e) {
      console.warn('Approve story error:', e.message);
      setIsGenerating(false);
      setPastShorts(prev => prev.map(t =>
        (t.threadId === activeThreadId || t.id === activeThreadId)
          ? { ...t, status: 'WORKFLOW_INACTIVE', errorMessage: `Failed to dispatch to Bang AI Engine: ${e.message}` }
          : t
      ));
    }
  };

  // ─── 1-CLICK MANUAL YOUTUBE UPLOAD HANDLER ────────────────────────
  const handleUploadYouTube = async () => {
    if (!activeThread) return;
    audioEngine.playSfx('boom');

    try {
      const authToken = getAuthToken();
      const storedUser = getStoredUser() || {};
      const res = await fetch('/.netlify/functions/upload-youtube', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          threadId: activeThread.threadId || activeThread.id,
          sessionId,
          title: activeThread.title,
          description: activeThread.youtubeDescription,
          tags: activeThread.tags,
          videoUrl: activeThread.videoUrl,
          channelId: selectedChannelId,
          selectedSheetId,
          sheetId: selectedSheetId,
          autoLogToSheet,
          privacy: privacyStatus,
          language: activeThread.language || language,
          visualStyle: activeThread.visualStyleId || styleId,
          storyBrief: activeThread.story?.storyBrief || activeThread.storyBrief || '',
          userId: storedUser.id || storedUser.userId || storedUser._id || '',
          email: storedUser.email || ''
        })
      });

      if (res.ok) {
        const data = await res.json();
        setPastShorts(prev => prev.map(t =>
          (t.threadId === activeThreadId || t.id === activeThreadId)
            ? {
              ...t,
              uploadStatus: 'UPLOADING',
              uploadError: null,
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: `🚀 **1-Click Upload to YouTube initiated.** Uploading to ${data.channel ? `**${data.channel}**` : 'YouTube'}...` }
              ]
            }
            : t
        ));
      } else {
        const errData = await res.json().catch(() => ({}));
        const errMsg = errData.message || 'YouTube upload request failed.';
        setPastShorts(prev => prev.map(t =>
          (t.threadId === activeThreadId || t.id === activeThreadId)
            ? {
              ...t,
              uploadStatus: 'FAILED',
              uploadError: errMsg,
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: `❌ **YouTube upload failed to start:** ${errMsg}` }
              ]
            }
            : t
        ));
      }
    } catch (e) {
      console.warn('Manual YouTube upload error:', e.message);
    }
  };



  return (
    <div style={{
      display: 'flex',
      height: 'calc(100dvh - var(--nav-h, 58px))',
      maxHeight: 'calc(100dvh - var(--nav-h, 58px))',
      minHeight: 'calc(100vh - 58px)',
      width: '100%',
      background: 'var(--bg-app)',
      overflow: 'hidden'
    }}>
      {/* Mobile Sidebar Overlay */}
      <div
        className={`sidebar-mobile-overlay ${isMobileSidebarOpen ? 'visible' : ''}`}
        onClick={() => setIsMobileSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Real Persistent History Sidebar */}
      <div
        className={`sidebar-wrapper-mobile ${isMobileSidebarOpen ? 'open' : ''}`}
        style={!isMobile ? {
          position: 'sticky',
          top: 'var(--nav-h, 58px)',
          alignSelf: 'flex-start',
          height: 'calc(100dvh - var(--nav-h, 58px))',
          maxHeight: 'calc(100dvh - var(--nav-h, 58px))',
          flexShrink: 0,
          zIndex: 100
        } : undefined}
      >
        <Sidebar
          pastShorts={pastShorts}
          activeShortId={activeThreadId}
          onSelectShort={(id) => { handleSelectShort(id); setIsMobileSidebarOpen(false); }}
          onNewShort={() => { handleNewShort(); setIsMobileSidebarOpen(false); }}
          onDeleteShort={handleDeleteShort}
          onTogglePinShort={handleTogglePinShort}
          onOpenGlobalActivities={() => {
            if (typeof onNavigate === 'function') onNavigate('activities');
            else window.location.hash = '#/activities';
          }}
          collapsed={isMobile ? false : sidebarCollapsed}
          onToggleCollapse={onToggleSidebar}
          user={user}
          onOpenSettings={onNavigateToSettings}
          onLogout={onLogout}
          currentRoutePath={currentRoutePath}
          onNavigate={onNavigate}
          isMobileDrawer={isMobile}
          onCloseDrawer={() => setIsMobileSidebarOpen(false)}
        />
      </div>

      {/* Main Center Studio Canvas */}
      <main style={{
        flex: 1,
        height: '100%',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0
      }}>
        {/* Mobile top bar — the only way to reach history/studio on a phone.
            Visibility is owned by CSS (.mobile-topbar is display:none ≥768px). */}
        <div className="mobile-topbar">
          <button
            onClick={() => { audioEngine.playSfx('click'); setIsMobileSidebarOpen(true); }}
            className="icon-btn"
            aria-label="Open history menu"
            aria-expanded={isMobileSidebarOpen}
            style={{
              width: '38px', height: '38px', borderRadius: '11px',
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)', display: 'flex',
              alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0
            }}
          >
            <Menu size={18} />
          </button>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="truncate" style={{
              fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)',
              fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '-0.01em'
            }}>
              {activeThread
                ? (activeThread.name || activeThread.title || activeThread.rawUserInput || '—')
                : 'Bang AI Studio'}
            </div>
            <div className="truncate" style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>
              {activeThread
                ? String(activeThread.status || 'ACTIVE').replace(/_/g, ' ').toLowerCase()
                : `${pastShorts.length} video${pastShorts.length === 1 ? '' : 's'} in history`}
            </div>
          </div>

          <button
            onClick={() => { audioEngine.playSfx('click'); handleOpenStudio('voices'); }}
            className="icon-btn"
            aria-label="Open Design Studio"
            style={{
              width: '38px', height: '38px', borderRadius: '11px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              color: '#10b981',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0
            }}
          >
            <Sparkles size={16} />
          </button>

          <button
            onClick={() => { audioEngine.playSfx('click'); handleNewShort(); }}
            aria-label="New video"
            style={{
              width: '38px', height: '38px', borderRadius: '11px',
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
              border: 'none', color: '#fff', display: 'flex',
              alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              flexShrink: 0, boxShadow: '0 4px 12px rgba(99,102,241,0.35)'
            }}
          >
            <Plus size={18} strokeWidth={2.5} />
          </button>
        </div>

        <div className="studio-main-content">
          {/* Header Bar if active thread is selected */}
          {activeThread && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={handleNewShort}
                  className="btn-outline"
                  style={{ fontSize: '12px', padding: '5px 12px', gap: '6px' }}
                >
                  <ArrowLeft size={13} />
                  <span>New Video</span>
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {activeThread.status === 'CHAT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setMemoryModalOpen(true);
                      }}
                      className="btn-outline"
                      style={{ fontSize: '11.5px', padding: '4px 10px', gap: '5px', color: '#10b981', borderColor: 'rgba(16,185,129,0.35)' }}
                    >
                      <Brain size={12} />
                      <span>Memory{memoryFactsCount > 0 ? ` (${memoryFactsCount})` : ''}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        const chatId = activeThread.id || activeThread.threadId;
                        if (typeof onNavigate === 'function') onNavigate(`chat/${chatId}`);
                        else window.location.hash = `#/chat/${chatId}`;
                      }}
                      className="btn-outline"
                      style={{ fontSize: '11.5px', padding: '4px 10px', gap: '5px' }}
                    >
                      <ExternalLink size={12} />
                      <span>Open in Full Chat</span>
                    </button>
                  </>
                )}
                <span className={`badge ${activeThread.status === 'COMPLETED' ? 'badge-cyan' :
                  activeThread.status === 'SCENES_READY_FOR_APPROVAL' ? 'badge-cyan' :
                    activeThread.status === 'READY_FOR_APPROVAL' ? 'badge-brand' :
                      activeThread.status === 'EXECUTION_TIMEOUT' ? 'badge-dark' :
                        activeThread.status === 'WORKFLOW_INACTIVE' ? 'badge-dark' :
                          activeThread.status === 'CANCELLED' ? 'badge-dark' : 'badge-brand'
                  }`} style={{ fontSize: '11px' }}>
                  {activeThread.status === 'COMPLETED' ? '✓ Completed Short' :
                    activeThread.status === 'CHAT' ? '💬 Synced Bang AI Chat' :
                      activeThread.status === 'SCENES_READY_FOR_APPROVAL' ? `🎬 Final ${activeThread.totalScenes || activeThread.scenes?.length || 5} Scenes Review` :
                        activeThread.status === 'READY_FOR_APPROVAL' ? '⚡ Stage 1 Story Review' :
                          activeThread.status === 'EXECUTION_TIMEOUT' ? '⏱️ Timed Out' :
                            activeThread.status === 'WORKFLOW_INACTIVE' ? '⚠️ Pipeline Unavailable' :
                              activeThread.status === 'CANCELLED' ? '❌ Cancelled' : '⚡ Bang AI Pipeline'}
                </span>
              </div>
            </div>
          )}

          {/* Chronological Chat Messages Timeline — Upgraded ChatGPT/Claude Rich Rendering */}
          {activeThread?.messages && activeThread.messages.length > 0 && (() => {
            const isCompleted = activeThread.status === 'COMPLETED';
            const youtubeKeywords = ['1-Click Upload to YouTube', 'YouTube Success', 'Uploaded to YouTube', 'Watch Short:', '🚀', '📺'];
            const isYouTubeMsg = (msg) => youtubeKeywords.some(kw => (msg.content || '').includes(kw));

            const timelineMessages = isCompleted
              ? activeThread.messages.filter(m => !isYouTubeMsg(m))
              : activeThread.messages;

            if (timelineMessages.length === 0) return null;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
                {timelineMessages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastMsg = idx === timelineMessages.length - 1;
                  return (
                    <div
                      key={msg.id || idx}
                      style={{
                        display: 'flex',
                        justifyContent: isUser ? 'flex-end' : 'flex-start',
                        alignItems: 'flex-start',
                        gap: '12px',
                        animation: 'fadeSlideUp 0.25s ease'
                      }}
                    >
                      {!isUser && (
                      <BangAILogo
                        size={32}
                        circle
                        title="Bang AI 5.0"
                        style={{ marginTop: '2px' }}
                      />
                    )}

                    <div style={{
                      maxWidth: isUser ? '76%' : '100%',
                      flex: !isUser ? 1 : undefined,
                      minWidth: 0
                    }}>
                      {!isUser && (msg.routing?.name || msg.routing?.latencyMs) && (
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '10.5px',
                          fontWeight: 600,
                          color: 'var(--text-muted)',
                          marginBottom: '5px'
                        }}>
                          <BangAIBoltIcon size={10} color="#ff4f00" />
                          <span>
                            {msg.routing?.name || 'Bang AI 5.0'}
                            {msg.routing?.latencyMs ? ` • ${(msg.routing.latencyMs / 1000).toFixed(1)}s` : ''}
                          </span>
                        </div>
                      )}

                      <div style={{
                        background: isUser ? 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)' : 'transparent',
                        color: isUser ? '#fff' : 'var(--text-primary)',
                        padding: isUser ? '11px 18px' : '2px 0',
                        borderRadius: isUser ? '20px 20px 6px 20px' : '0',
                        boxShadow: isUser ? '0 4px 20px rgba(99,102,241,0.35)' : 'none',
                        fontSize: '14.5px',
                        lineHeight: 1.65,
                        fontWeight: isUser ? 500 : 400
                      }}>
                        {!isUser && msg.reasoningContent && (
                          <ThinkingAccordion
                            duration={msg.thoughtDuration || '2s'}
                            isThinking={msg.isThinking}
                            thoughtText={msg.reasoningContent}
                          />
                        )}
                        {!isUser && msg.webSearch && (
                          <WebSearchSources webSearch={msg.webSearch} />
                        )}
                        {isUser ? (
                          <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                        ) : (
                          <ChatMessageContent
                            content={msg.content}
                            userPrompt={idx > 0 && timelineMessages[idx - 1]?.role === 'user' ? timelineMessages[idx - 1].content : ''}
                            isStreaming={Boolean(msg.isStreaming)}
                            webSearch={Boolean(msg.webSearch || chatWebSearch)}
                            reasoning={Boolean(msg.isThinking || chatReasoning)}
                            toolEvents={msg.toolEvents || []}
                            launchCards={msg.launchCards || []}
                            compactSkeletonOnly={Boolean(msg.isThinking && msg.reasoningContent)}
                            onOpenPreview={(art) => setActiveArtifact(art)}
                          />
                        )}
                      </div>

                      {/* Rich Chat Action Toolbar */}
                      {!isUser && !msg.isStreaming && msg.content && activeThread.status === 'CHAT' && (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(msg.content);
                                setCopiedChatIdx(idx);
                                audioEngine.playSfx('click');
                                setTimeout(() => setCopiedChatIdx(null), 1800);
                              }}
                              style={{ background: 'transparent', border: 'none', color: copiedChatIdx === idx ? '#10b981' : 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', padding: '3px 5px' }}
                            >
                              {copiedChatIdx === idx ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                              <span>{copiedChatIdx === idx ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!('speechSynthesis' in window)) return;
                                if (speakingChatIdx === idx) {
                                  window.speechSynthesis.cancel();
                                  setSpeakingChatIdx(null);
                                  return;
                                }
                                window.speechSynthesis.cancel();
                                const utt = new SpeechSynthesisUtterance(String(msg.content).replace(/[*#`_\[\]()]/g, ''));
                                utt.onend = () => setSpeakingChatIdx(null);
                                window.speechSynthesis.speak(utt);
                                setSpeakingChatIdx(idx);
                              }}
                              style={{ background: 'transparent', border: 'none', color: speakingChatIdx === idx ? '#818cf8' : 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', padding: '3px 5px' }}
                            >
                              {speakingChatIdx === idx ? <VolumeX size={12} /> : <Volume2 size={12} />}
                              <span>{speakingChatIdx === idx ? 'Stop' : 'Speak'}</span>
                            </button>

                            {isLastMsg && timelineMessages[idx - 1]?.role === 'user' && (
                              <button
                                type="button"
                                disabled={isChatResponding}
                                onClick={() => handleGenerate('CHAT', timelineMessages[idx - 1].content)}
                                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', padding: '3px 5px' }}
                              >
                                <RotateCcw size={12} />
                                <span>Regenerate</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleGenerate('VIDEO_GENERATION', msg.content.slice(0, 1200))}
                              style={{
                                marginLeft: 'auto',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '4px 10px',
                                borderRadius: '8px',
                                background: 'rgba(255, 79, 0, 0.1)',
                                border: '1px solid rgba(255, 79, 0, 0.28)',
                                color: 'var(--accent-primary)',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              <Film size={11} />
                              <span>Generate Video from Reply</span>
                              <ArrowRight size={10} />
                            </button>
                          </div>

                          {isLastMsg && Array.isArray(msg.followups) && msg.followups.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                              {msg.followups.map((q, qi) => (
                                <button
                                  key={qi}
                                  type="button"
                                  disabled={isChatResponding}
                                  onClick={() => handleGenerate('CHAT', q)}
                                  style={{
                                    padding: '5px 11px',
                                    borderRadius: '99px',
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                  }}
                                >
                                  <BangAIBoltIcon size={10} color="#ff4f00" />
                                  <span>{q}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {isUser && (
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          background: 'var(--bg-input)', border: '2px solid var(--border-subtle)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0, fontSize: '13px', fontWeight: 700,
                          color: 'var(--text-secondary)', marginTop: '2px'
                        }}>
                          {(user?.name || user?.email || 'U')[0].toUpperCase()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}


          {/* Real-time AI Typing Indicator while awaiting first SSE chunk (only if no streaming bubble exists) */}
          {isChatResponding && !activeThread?.messages?.some(m => m.isStreaming) && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '20px', animation: 'fadeSlideUp 0.25s ease' }}>
              <BangAILogo size={32} circle title="Bang AI 5.0" />
              <div className="bangai-gen-loader" style={{ paddingTop: '6px' }}>
                <div className="bangai-gen-header">
                  <span className="bangai-gen-orb" aria-hidden="true" />
                  <span className="bangai-shimmer-text">
                    {chatWebSearch ? 'Searching live web sources...' : chatReasoning ? 'Reasoning step by step...' : 'Thinking...'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 1. n8n Live Pipeline Execution Animation
               Truth-based: shows when isGenerating OR when thread status is an active state.
               This means it survives page reloads and remounts correctly. */}
          {(isGenerating || ACTIVE_STATUSES.includes(activeThread?.status)) && (
            <GenerationThinkingAnimation
              prompt={activeThread?.rawUserInput || activeThread?.title || prompt}
              stage={generationStage}
              isSceneStage={activeThread?.status === 'GENERATING_SCENES'}
              isRenderingVideo={activeThread?.status === 'RENDERING_VIDEO'}
              startedAt={activeThread?.updatedAt || activeThread?.createdAt || generationStartTimeRef.current || null}
              meta={{
                voiceName: (() => {
                  const vid = activeThread?.finalSettings?.elevenLabsVoiceId || activeThread?.finalSettings?.voiceId || voiceId;
                  const found = getVoiceById(vid);
                  return decodeVoiceName(found?.name || activeThread?.finalSettings?.voiceName || (vid === 'adam' ? 'Adam' : vid)) || undefined;
                })(),
                voiceSpeed: activeThread?.finalSettings?.voiceSpeed || voiceSpeed,
                voiceModel: activeThread?.finalSettings?.voiceModel || voiceModel,
                language: activeThread?.finalSettings?.language || activeThread?.language || language,
                visualStyle: activeThread?.finalSettings?.visualStyle || activeThread?.visualStyleId || styleId,
                channelTitle: activeChannel?.channelTitle || activeThread?.channelTitle || undefined,
                formatLabel: activeThread?.totalScenes ? `9:16 · ${activeThread.totalScenes} Scenes` : '9:16 Studio Master'
              }}
              onCancel={handleTerminateExecution}
            />
          )}

          {/* 2. Pipeline Unavailable Alert */}
          {activeThread && activeThread.status === 'WORKFLOW_INACTIVE' && !isGenerating && (
            <div className="saas-card animate-float" style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1.5px solid rgba(239, 68, 68, 0.4)',
              background: 'rgba(239, 68, 68, 0.05)',
              boxShadow: 'var(--shadow-card)',
              marginBottom: '24px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '16px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', flexShrink: 0 }}>
                  <AlertCircle size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>Generation Pipeline Temporarily Busy</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{activeThread.errorMessage || 'The video generation request could not be started.'}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px' }}>💡 Your credits are safely preserved. Retry below or try again in a few moments.</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button onClick={() => handleGenerate('VIDEO_GENERATION', activeThread.rawUserInput)} className="btn-glow" style={{ fontSize: '12px', padding: '7px 16px', gap: '6px' }}>
                  <RefreshCw size={13} /><span>Retry Pipeline</span>
                </button>
                <button onClick={handleNewShort} className="btn-outline" style={{ fontSize: '12px', padding: '7px 14px' }}>
                  Start New Video
                </button>
              </div>
            </div>
          )}

          {/* 2A. Execution Timeout Alert */}
          {activeThread && activeThread.status === 'EXECUTION_TIMEOUT' && !isGenerating && (
            <div className="saas-card animate-float" style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1.5px solid rgba(245, 158, 11, 0.4)',
              background: 'rgba(245, 158, 11, 0.05)',
              boxShadow: 'var(--shadow-card)',
              marginBottom: '24px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '16px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b', flexShrink: 0 }}>
                  <Clock size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>Generation Timed Out (2h Limit)</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {activeThread.errorMessage || 'The video generation exceeded the 2-hour render limit and was safely closed.'}
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px' }}>
                    💡 Any reserved credits have been refunded automatically. You can launch a fresh run below.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button
                  onClick={() => handleGenerate('VIDEO_GENERATION', activeThread.rawUserInput || activeThread.prompt || activeThread.title)}
                  className="btn-glow"
                  style={{ fontSize: '12px', padding: '7px 16px', gap: '6px' }}
                >
                  <RefreshCw size={13} /><span>Start New Generation</span>
                </button>
                <button onClick={handleNewShort} className="btn-outline" style={{ fontSize: '12px', padding: '7px 14px' }}>
                  Back to Studio
                </button>
              </div>
            </div>
          )}

          {/* 2B. Video Render Failed Alert */}
          {activeThread && activeThread.status === 'RENDER_FAILED' && !isGenerating && (
            <div className="saas-card animate-float" style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1.5px solid rgba(239, 68, 68, 0.4)',
              background: 'rgba(239, 68, 68, 0.05)',
              boxShadow: 'var(--shadow-card)',
              marginBottom: '24px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '16px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', flexShrink: 0 }}>
                  <XCircle size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>Video Generation / Media Error</div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{activeThread.errorMessage || 'An unexpected error occurred during video rendering in Bang AI Cloud.'}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px' }}>Your credit has been preserved. You can retry the pipeline or edit your prompt.</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button onClick={() => handleGenerate('VIDEO_GENERATION', activeThread.rawUserInput)} className="btn-glow" style={{ fontSize: '12px', padding: '7px 16px', gap: '6px' }}>
                  <RefreshCw size={13} /><span>Retry Video Generation</span>
                </button>
                <button onClick={handleNewShort} className="btn-ghost" style={{ fontSize: '12px', padding: '7px 14px' }}>
                  Start New Video
                </button>
              </div>
            </div>
          )}

          {/* 3. Story / Scenes Approval Card */}
          {activeThread && !isGenerating && (
            activeThread.status === 'READY_FOR_APPROVAL' ||
            activeThread.status === 'SCENES_READY_FOR_APPROVAL'
          ) && (activeThread.story || activeThread.scenes) && (
              <StoryApprovalCard
                story={activeThread.story || activeThread}
                scenes={activeThread.scenes}
                threadLanguage={activeThread.language || language}
                initialVoiceId={activeThread.finalSettings?.voiceId || activeThread.story?.finalSettings?.voiceId || voiceId}
                initialVoiceModel={activeThread.finalSettings?.voiceModel || activeThread.story?.finalSettings?.voiceModel || voiceModel}
                initialEnableAudioTags={activeThread.finalSettings?.enableAudioTags ?? activeThread.story?.finalSettings?.enableAudioTags ?? enableAudioTags}
                initialVoiceSpeed={activeThread.finalSettings?.voiceSpeed ?? activeThread.story?.finalSettings?.voiceSpeed ?? voiceSpeed}
                initialSubtitleSettings={activeThread.finalSettings?.subtitleSettings || activeThread.story?.finalSettings?.subtitleSettings || subtitleSettings}
                initialMusicId={activeThread.finalSettings?.musicId || activeThread.story?.finalSettings?.musicId || musicId}
                initialMusicVolume={activeThread.finalSettings?.musicVolume ?? activeThread.story?.finalSettings?.musicVolume ?? musicVolume}
                initialVoiceVolume={activeThread.finalSettings?.voiceVolume ?? activeThread.story?.finalSettings?.voiceVolume ?? videoSettings?.voiceVolume ?? 1.0}
                initialPrivacyStatus={activeThread.finalSettings?.privacyStatus || activeThread.story?.finalSettings?.privacyStatus || privacyStatus}
                onApprove={handleApproveStory}
                onReject={handleRejectStory}
                onRefine={handleRefineStory}
                onVoiceChange={(newVoiceId, voiceObj) => {
                  setVoiceId(newVoiceId);
                  const chosenElevenLabsId = voiceObj?.elevenLabsId || voiceObj?.id || newVoiceId;
                  setPastShorts(prev => prev.map(t =>
                    (t.threadId === activeThreadId || t.id === activeThreadId)
                      ? {
                        ...t,
                        voiceId: newVoiceId,
                        elevenLabsVoiceId: chosenElevenLabsId,
                        finalSettings: {
                          ...(t.finalSettings || {}),
                          voiceId: newVoiceId,
                          elevenLabsVoiceId: chosenElevenLabsId
                        }
                      }
                      : t
                  ));
                }}
              />
            )}

          {/* 4. If Cancelled: Show Graceful Conversational Cancellation Card */}
          {activeThread && activeThread.status === 'CANCELLED' && !isGenerating && (
            <div className="saas-card animate-float" style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1.5px solid var(--border-subtle)',
              background: 'var(--bg-card)',
              boxShadow: 'var(--shadow-card)',
              marginBottom: '24px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ef4444',
                  flexShrink: 0
                }}>
                  <XCircle size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Story Generation Cancelled
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    You cancelled this story review. The autonomous pipeline has halted for this video. You can refine your prompt, adjust the angle, or try a different theme below.
                  </div>
                </div>
              </div>

              {/* Quick Conversational Continuation Buttons */}
              <div style={{
                background: 'var(--bg-input)',
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Quick Actions to Continue:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button
                    onClick={() => handleGenerate('VIDEO_GENERATION')}
                    className="btn-glow"
                    style={{ fontSize: '11.5px', padding: '6px 14px', gap: '6px' }}
                  >
                    <RefreshCw size={12} />
                    <span>Retry Same Topic</span>
                  </button>

                  <button
                    onClick={() => {
                      setPrompt(prev => prev + ' - What Scientists Refuse to Tell You');
                      setTimeout(() => handleGenerate('REFINE_STORY'), 150);
                    }}
                    className="btn-outline"
                    style={{ fontSize: '11.5px', padding: '6px 14px', gap: '6px' }}
                  >
                    <Wand2 size={12} />
                    <span>Add Mystery Twist</span>
                  </button>

                  <button
                    onClick={handleNewShort}
                    className="btn-ghost"
                    style={{ fontSize: '11.5px', padding: '6px 12px' }}
                  >
                    Start Fresh Short
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. If Duplicate Topic Alert: Show Warning with Angle Twist */}
          {activeThread && activeThread.status === 'DUPLICATE_TOPIC' && !isGenerating && (
            <div className="saas-card animate-float" style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1.5px solid rgba(245, 158, 11, 0.4)',
              background: 'rgba(245, 158, 11, 0.06)',
              boxShadow: 'var(--shadow-card)',
              marginBottom: '24px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'rgba(245, 158, 11, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#f59e0b',
                  flexShrink: 0
                }}>
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#f59e0b', marginBottom: '4px' }}>
                    Similar Topic Already Generated!
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {activeThread.duplicateInfo?.message || 'This topic already exists in your database.'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => {
                    setPrompt(prev => prev + ' - The 2026 Secret Revealed');
                    setTimeout(() => handleGenerate('REFINE_STORY'), 150);
                  }}
                  className="btn-glow"
                  style={{ fontSize: '11.5px', padding: '6px 14px', gap: '6px' }}
                >
                  <Wand2 size={12} />
                  <span>Twist Angle & Generate</span>
                </button>
                <button onClick={handleNewShort} className="btn-outline" style={{ fontSize: '11.5px', padding: '6px 12px' }}>
                  Choose Another Topic
                </button>
              </div>
            </div>
          )}

          {/* 6. Completed Video Result Card (single unified YouTube status inside card — eliminates duplicate banners) */}
          {activeThread && activeThread.status === 'COMPLETED' && !isGenerating && (
            <ResultThreadCard
              key={activeThread.id || activeThread.threadId}
              shortData={activeThread}
              onUploadYouTube={handleUploadYouTube}
              onNavigate={onNavigate}
            />
          )}

          {/* If Empty Canvas: Show Balanced Studio Greeting & Inspiration Templates */}
          {!activeThread && !isGenerating && (
            <div className="bang-dashboard-empty">
              <TemplateCards
                onSelectTemplate={handleSelectTemplate}
                onSelectPreset={handleSelectShort}
                onNavigate={onNavigate}
                user={user}
              />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Floating Gemini Prompt Bar (Fixed Bottom Center) */}
        <div
          className="prompt-bar-wrapper"
          style={{
            left: isMobile
              ? 0
              : sidebarCollapsed
                ? 'var(--sidebar-w-collapsed, 60px)'
                : 'var(--sidebar-w, 240px)'
          }}
        >
          <div className="prompt-bar-inner">
            {/* ── EXPIRED YOUTUBE TOKEN WARNING BANNER ── */}
            {autoUploadToYouTube && isChannelTokenExpired && (
              <div style={{
                margin: '0 auto 10px auto',
                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.18) 0%, rgba(245, 158, 11, 0.14) 100%)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '14px',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                boxShadow: '0 4px 20px rgba(239, 68, 68, 0.16)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                  <AlertTriangle size={17} color="#ef4444" style={{ flexShrink: 0 }} />
                  <div style={{ fontSize: '12.5px', color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ fontWeight: 700, color: '#fca5a5' }}>YouTube Connection Expired: </span>
                    <span>Authorization for <strong>{activeChannel?.channelTitle || 'Channel'}</strong> expired. Reconnect to auto-upload.</span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('shimmer');
                      openGoogleOAuthPopup('profile');
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '5px 12px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: '0 2px 10px rgba(239, 68, 68, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <span>⚡ Reconnect</span>
                  </button>
                </div>
              </div>
            )}

            <CanvasPromptBar
              prompt={prompt}
              setPrompt={setPrompt}
              onPromptChange={setPrompt}
              onSubmit={(mode, customPrompt) => handleGenerate(mode, customPrompt)}
              onGenerate={(mode, customPrompt) => handleGenerate(mode, customPrompt)}
              isGenerating={isGenerating || isChatResponding}

              voiceId={voiceId}
              setVoiceId={setVoiceId}
              voiceModel={voiceModel}
              setVoiceModel={setVoiceModel}
              enableAudioTags={enableAudioTags}
              setEnableAudioTags={setEnableAudioTags}
              selectedVoice={voiceId}
              onVoiceChange={setVoiceId}
              styleId={styleId}
              setStyleId={setStyleId}
              selectedStyle={styleId}
              onStyleChange={setStyleId}
              musicId={musicId}
              setMusicId={setMusicId}
              selectedMusic={musicId}
              onMusicChange={setMusicId}
              language={language}
              setLanguage={setLanguage}
              selectedLanguage={language}
              onLanguageChange={setLanguage}
              autoUploadToYouTube={autoUploadToYouTube}
              setAutoUploadToYouTube={setAutoUploadToYouTube}
              channels={channels}
              selectedChannelId={selectedChannelId}
              setSelectedChannelId={setSelectedChannelId}
              onChannelChange={setSelectedChannelId}
              isChannelTokenExpired={isChannelTokenExpired}
              sheets={sheets}
              selectedSheetId={selectedSheetId}
              setSelectedSheetId={setSelectedSheetId}
              onSheetChange={setSelectedSheetId}
              autoLogToSheet={autoLogToSheet}
              setAutoLogToSheet={setAutoLogToSheet}
              privacyStatus={privacyStatus}
              setPrivacyStatus={setPrivacyStatus}
              onPrivacyChange={setPrivacyStatus}
              onOpenStudio={(tab) => handleOpenStudio(tab)}
              onOpenProfile={() => { if (typeof onNavigateToProfile === 'function') onNavigateToProfile(); else window.location.hash = '#/profile'; }}
              onStop={handleTerminateExecution}
              chatModels={chatModels}
              selectedChatModel={chatModelKey}
              onSelectChatModel={(k) => {
                setChatModelKey(k);
                try { localStorage.setItem('bangai_chat_model', k); } catch (e) { }
              }}
              chatWebSearch={chatWebSearch}
              onToggleChatWebSearch={() => setChatWebSearch(!chatWebSearch)}
              chatReasoning={chatReasoning}
              chatThinkingLevel={chatThinkingLevel}
              chatThinkingConfig={chatThinkingConfig}
              onSelectChatThinkingLevel={handleSelectChatThinkingLevel}
              onToggleChatReasoning={() => {
                const wantOn = chatThinkingLevel === 'off';
                handleSelectChatThinkingLevel(wantOn ? (lastDashThinkRef.current || 'high') : 'off');
              }}
              memoryFactsCount={memoryFactsCount}
              onOpenMemory={() => setMemoryModalOpen(true)}
            />
          </div>
        </div>

        <MemoryModal
          isOpen={memoryModalOpen}
          onClose={() => setMemoryModalOpen(false)}
          onMemoryChanged={refreshChatMemoryCount}
        />

        <GlobalActivityDrawer
          isOpen={activityDrawerOpen}
          onClose={() => setActivityDrawerOpen(false)}
          onNavigate={onNavigate}
          localThreads={pastShorts}
        />

        {activeArtifact && (
          <div style={{
            position: 'fixed',
            inset: '16px',
            zIndex: 9998,
            display: 'flex',
            justifyContent: 'flex-end',
            pointerEvents: 'none'
          }}>
            <div style={{ pointerEvents: 'auto', width: 'min(680px, 100%)', height: '100%' }}>
              <ArtifactPreviewDrawer artifact={activeArtifact} onClose={() => setActiveArtifact(null)} />
            </div>
          </div>
        )}

        {/* ── EXPIRED YOUTUBE TOKEN INTERCEPTOR MODAL ── */}
        {showTokenExpiredModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(5, 8, 16, 0.84)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}>
            <div style={{
              background: 'linear-gradient(145deg, #131b2e 0%, #0c111e 100%)',
              border: '1.5px solid rgba(239, 68, 68, 0.45)',
              borderRadius: '24px',
              padding: '30px',
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.9), 0 0 40px rgba(239, 68, 68, 0.25)',
              position: 'relative'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
                <div style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: 'rgba(239, 68, 68, 0.16)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <AlertTriangle size={26} color="#ef4444" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
                    YouTube Authorization Expired
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>
                    Target Channel: <strong style={{ color: '#fca5a5' }}>{tokenExpiredModalData?.channelTitle || 'YouTube Channel'}</strong>
                  </p>
                </div>
              </div>

              <div style={{
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: '14px',
                padding: '14px 16px',
                marginBottom: '20px',
                fontSize: '13px',
                color: '#e2e8f0',
                lineHeight: 1.55
              }}>
                Google has expired or revoked the OAuth credentials for this channel. If you proceed with automatic upload, Google YouTube API will reject the upload with <strong>401 Unauthorized</strong>.
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('shimmer');
                    setIsReconnectingInModal(true);
                    openGoogleOAuthPopup('profile');
                  }}
                  disabled={isReconnectingInModal}
                  style={{
                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '13px 20px',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 18px rgba(239, 68, 68, 0.45)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {isReconnectingInModal ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Waiting for Google Authorization...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>⚡ Reconnect Channel Now (10s)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    setShowTokenExpiredModal(false);
                    handleGenerate(tokenExpiredModalData?.pendingMode, tokenExpiredModalData?.pendingPrompt, { forceWithoutUpload: true });
                  }}
                  style={{
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: '#e2e8f0',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '12px',
                    padding: '12px 20px',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>🎬 Generate Without YouTube Upload</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    setShowTokenExpiredModal(false);
                    setIsReconnectingInModal(false);
                  }}
                  style={{
                    background: 'transparent',
                    color: '#94a3b8',
                    border: 'none',
                    padding: '8px 16px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    marginTop: '4px'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

