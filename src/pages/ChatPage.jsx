import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  Plus,
  PanelLeft,
  Search,
  Trash2,
  Edit2,
  Check,
  X,
  Share2,
  RotateCcw,
  Volume2,
  VolumeX,
  Copy,
  Sparkles,
  Film,
  Globe,
  Brain,
  Bot,
  User as UserIcon,
  ChevronDown,
  ExternalLink,
  Flame,
  ArrowRight,
  Zap,
  Code2,
  Eye,
  Sliders,
  Sun,
  Moon,
  ThumbsUp,
  ThumbsDown,
  Trophy,
  Columns,
  Pin,
  Activity,
  FileText,
  Download
} from 'lucide-react';
import ChatPromptBar from '../components/Chat/ChatPromptBar';
import ChatMessageContent from '../components/Chat/ChatMessageContent';
import WebSearchSources from '../components/Chat/WebSearchSources';
import ThinkingAccordion from '../components/Chat/ThinkingAccordion';
import ArtifactPreviewDrawer from '../components/Chat/ArtifactPreviewDrawer';
import MemoryModal from '../components/Chat/MemoryModal';
import GlobalActivityDrawer from '../components/Dashboard/GlobalActivityDrawer';
import { BangAILogo, BangAIBoltIcon } from '../components/Brand/BangAILogo';
import { exportToPdf, exportToPptx, exportToWordDoc } from '../utils/documentBuilder';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken, updateStoredUserBilling } from '../utils/authClient';
import {
  DEFAULT_BANG_AI_MODELS,
  DEFAULT_THINKING_CONFIG,
  fetchPublicChatConfig,
  getStoredThinkingLevel,
  saveStoredThinkingLevel,
  executeBangAIChatStream
} from '../utils/chatCatalog';
import ThinkingLevelSubmenu, { formatThinkingBadge, getThinkingAccentColor } from '../components/Chat/ThinkingLevelSubmenu';

function generateId() {
  return 'chat-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
}

function getStorageKey(uid) {
  return uid ? `bangai_chat_sessions_${uid}` : 'bangai_chat_sessions_guest';
}

function getStoredSessions(uid) {
  if (typeof window === 'undefined') return [];
  try {
    const key = getStorageKey(uid);
    let raw = localStorage.getItem(key);
    if (!raw && !uid) {
      raw = localStorage.getItem('bangai_chat_sessions');
    }
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { }
  return [];
}

function sanitizeSessionsForStorage(sessions) {
  if (!Array.isArray(sessions)) return [];
  return sessions.slice(0, 60).map((s, sIdx) => {
    if (!s || typeof s !== 'object') return s;
    // Keep full message text for the most recent / pinned 20 sessions; keep metadata summary for older ones
    const keepMsgs = s.pinned || sIdx < 20;
    const rawMsgs = keepMsgs && Array.isArray(s.messages) ? s.messages : [];
    const lightMsgs = rawMsgs.map((m) => {
      if (!m || typeof m !== 'object') return m;
      const nextMsg = { ...m };
      if (nextMsg.rawText && nextMsg.rawText === nextMsg.content) {
        delete nextMsg.rawText;
      }
      if (typeof nextMsg.content === 'string' && nextMsg.content.length > 32000) {
        nextMsg.content = nextMsg.content.slice(0, 32000) + '\n\n_[Truncated in local cache — reload chat for full text]_';
      }
      if (Array.isArray(nextMsg.attachments)) {
        nextMsg.attachments = nextMsg.attachments.map((att) => {
          if (att && typeof att === 'object' && typeof att.data === 'string' && att.data.length > 35000) {
            return { ...att, data: null, offloadedFromCache: true };
          }
          return att;
        });
      }
      return nextMsg;
    });
    return {
      ...s,
      messages: lightMsgs,
      ...(keepMsgs ? {} : { summaryOnly: true, messagesLoaded: false })
    };
  });
}

function saveSessions(sessions, uid) {
  if (typeof window === 'undefined') return;
  const key = getStorageKey(uid);
  try {
    const light = sanitizeSessionsForStorage(sessions);
    localStorage.setItem(key, JSON.stringify(light));
  } catch (e) {
    try {
      // Extreme quota fallback: persist summaries only so sidebar never breaks
      const minimal = (Array.isArray(sessions) ? sessions : []).slice(0, 50).map((s) => ({
        id: s.id,
        sessionId: s.sessionId || s.id,
        threadId: s.threadId || s.id,
        source: s.source || 'chat',
        title: s.title || 'New Chat',
        model: s.model || 'bang-ai-auto',
        pinned: Boolean(s.pinned),
        pinnedAt: s.pinnedAt || null,
        messageCount: s.messageCount || s.messages?.length || 0,
        lastMessagePreview: s.lastMessagePreview || '',
        summaryOnly: true,
        messagesLoaded: false,
        messages: [],
        createdAt: s.createdAt,
        updatedAt: s.updatedAt
      }));
      localStorage.setItem(key, JSON.stringify(minimal));
    } catch (e2) {}
  }
}

function ChatAttachmentImage({ att }) {
  const [blobSrc, setBlobSrc] = useState(null);
  const directSrc = typeof att?.data === 'string' && att.data.length > 0 ? att.data : null;
  const remoteUrl = !directSrc && att?.attachmentUrl ? att.attachmentUrl : null;

  useEffect(() => {
    if (!remoteUrl) {
      setBlobSrc(null);
      return;
    }
    let active = true;
    let createdUrl = null;
    const token = getAuthToken();
    fetch(remoteUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobSrc(createdUrl);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [remoteUrl]);

  const finalSrc = directSrc || blobSrc;
  if (!finalSrc) {
    return (
      <div style={{
        width: '140px',
        height: '88px',
        borderRadius: '8px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '11px',
        color: 'var(--text-muted)'
      }}>
        {remoteUrl ? 'Loading image...' : (att?.name || 'Image')}
      </div>
    );
  }

  return (
    <img
      src={finalSrc}
      alt={att?.name || 'Attached image'}
      style={{
        maxWidth: '180px',
        maxHeight: '120px',
        borderRadius: '8px',
        objectFit: 'cover',
        border: '1px solid var(--border-subtle)'
      }}
    />
  );
}

// Curated Top Verified Models with Bang AI 5.0 Minimalist Branding
export const CHAT_MODELS = DEFAULT_BANG_AI_MODELS;

const STARTER_PROMPTS = [
  {
    icon: '🎬',
    title: 'Viral Video Screenplay',
    desc: '5-scene retention script with camera cues & pacing',
    prompt: 'Write a high-retention 5-scene viral video screenplay about the mystery of the Bermuda Triangle with scene timings, visual camera direction, and narrative pacing across 9:16 and 16:9 formats.',
    webSearch: false
  },
  {
    icon: '📊',
    title: 'Create Slides (.pptx) Deck',
    desc: 'Structured slide presentation ready for PowerPoint & PDF',
    prompt: 'Create a 6-slide executive PowerPoint presentation (.pptx) on AI Content Automation Strategy for Creators in 2026.',
    webSearch: false
  },
  {
    icon: '🎮',
    title: 'Playable Live Canvas App',
    desc: 'Interactive HTML/JS game or live visual dashboard',
    prompt: 'Build a complete, sleek playable Neon Snake game in a single HTML file with keyboard & button controls for Live Canvas.',
    webSearch: false
  },
  {
    icon: '🌐',
    title: 'Live Web Intelligence',
    desc: 'Real-time search with citations & strategy synthesis',
    prompt: 'Search the live web and summarize the fastest-growing viral video trends across YouTube Shorts, Instagram Reels, and TikTok right now.',
    webSearch: true
  }
];

export default function ChatPage({ user, theme, onToggleTheme, onNavigate }) {
  const uid = user?.id || user?._id || user?.userId || '';
  const authIdentity = uid || user?.email || '';
  const [sessions, setSessions] = useState(() => getStoredSessions(uid));
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [loadingSessionId, setLoadingSessionId] = useState(null);
  const fetchedSessionIdsRef = useRef(new Set());
  const hydratingIdsRef = useRef(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [thinkingConfig, setThinkingConfig] = useState(DEFAULT_THINKING_CONFIG);
  const [thinkingLevel, setThinkingLevel] = useState(() => getStoredThinkingLevel('medium'));
  const [reasoningEnabled, setReasoningEnabled] = useState(() => getStoredThinkingLevel('medium') !== 'off');
  const lastNonOffThinkingRef = useRef(getStoredThinkingLevel('medium') === 'off' ? 'high' : getStoredThinkingLevel('medium'));
  const [isLoading, setIsLoading] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [highlightedCitation, setHighlightedCitation] = useState(null);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [toastMessage, setToastMessage] = useState(null);
  const [chatModels, setChatModels] = useState(DEFAULT_BANG_AI_MODELS);
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [memoryFactsCount, setMemoryFactsCount] = useState(0);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [activeArtifact, setActiveArtifact] = useState(null);
  const [editingMsgIdx, setEditingMsgIdx] = useState(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [retryMenuMsgIdx, setRetryMenuMsgIdx] = useState(null);
  const [exportMenuMsgIdx, setExportMenuMsgIdx] = useState(null);
  const [hoveredSessionId, setHoveredSessionId] = useState(null);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
  const feedRef = useRef(null);
  const userScrolledUpRef = useRef(false);

  // Chat Mode: 'single' | 'fiesta' (Multi-model arena)
  const [chatMode, setChatMode] = useState(() => {
    try {
      return localStorage.getItem('bangai_chat_mode') || 'single';
    } catch (e) {
      return 'single';
    }
  });

  // Arena comparison models (supports 2 to 6 simultaneous models!)
  const [fiestaModels, setFiestaModels] = useState(() => {
    try {
      const raw = localStorage.getItem('bangai_fiesta_models');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 2) return parsed.slice(0, 6);
      }
    } catch (e) { }
    return ['bang-ai-apex', 'bang-ai-ultra', 'bang-ai-thinking'];
  });

  const [fiestaDropdownSlot, setFiestaDropdownSlot] = useState(null); // null | 'arena' | 0 | 1

  // Model Selection state (defaults to Smart Auto-Router)
  const [selectedModelKey, setSelectedModelKey] = useState(() => {
    try {
      return localStorage.getItem('bangai_chat_model') || 'bang-ai-auto';
    } catch (e) {
      return 'bang-ai-auto';
    }
  });

  const messagesEndRef = useRef(null);
  const activeSessionRef = useRef(null);
  const dropdownRef = useRef(null);
  const { isMobile } = useBreakpoint();

  // On mobile, auto-collapse sidebar
  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  // Read initial & dynamic session from URL hash (supports chat-*, thread-*, sess_* IDs)
  useEffect(() => {
    const syncSessionFromHash = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash || '';
      const match = hash.match(/#\/chat\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        setActiveSessionId(match[1]);
      } else if (hash === '#/chat' || hash === '#/chat/') {
        setActiveSessionId(null);
      }
    };
    syncSessionFromHash();
    window.addEventListener('hashchange', syncSessionFromHash);
    return () => window.removeEventListener('hashchange', syncSessionFromHash);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setModelDropdownOpen(false);
        setFiestaDropdownSlot(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // On user change, re-read user-specific stored sessions and clear hydration cache
  useEffect(() => {
    fetchedSessionIdsRef.current.clear();
    hydratingIdsRef.current.clear();
    setSessions(getStoredSessions(uid));
  }, [uid]);

  const refreshMemoryCount = () => {
    const token = getAuthToken();
    if (!token || !authIdentity) return;
    fetch('/.netlify/functions/chat?action=memories', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data.memory) {
          setMemoryEnabled(data.memory.enabled !== false);
          setMemoryFactsCount(Array.isArray(data.memory.facts) ? data.memory.facts.length : 0);
        }
      })
      .catch(() => { });
  };

  // Sync live Admin-configured models, thinking presets & user persistent memory on mount / login
  useEffect(() => {
    fetchPublicChatConfig().then(({ models: list, thinkingConfig: tc }) => {
      if (Array.isArray(list) && list.length > 0) setChatModels(list);
      if (tc) {
        setThinkingConfig(tc);
        // Apply admin global default if user has never picked an explicit level yet
        try {
          if (!localStorage.getItem('bangai_thinking_level') && tc.defaultLevel) {
            setThinkingLevel(tc.defaultLevel);
            setReasoningEnabled(tc.defaultLevel !== 'off');
          }
        } catch (e) { }
      }
    });
    refreshMemoryCount();
  }, [uid]);

  useEffect(() => {
    const onStorageSync = (e) => {
      if (e.key === 'bangai_thinking_level' && e.newValue) {
        setThinkingLevel(e.newValue);
        setReasoningEnabled(e.newValue !== 'off');
      } else if (e.key === 'bangai_chat_model' && e.newValue) {
        setSelectedModelKey(e.newValue);
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  const handleSelectThinkingLevel = (lvl) => {
    const saved = saveStoredThinkingLevel(lvl);
    if (saved !== 'off') lastNonOffThinkingRef.current = saved;
    setThinkingLevel(saved);
    setReasoningEnabled(saved !== 'off');
  };

  const handleToggleReasoning = (forcedState) => {
    const wantOn = typeof forcedState === 'boolean' ? forcedState : thinkingLevel === 'off';
    const nextLvl = wantOn ? (lastNonOffThinkingRef.current || 'high') : 'off';
    handleSelectThinkingLevel(nextLvl);
  };

  // Sync remote chat session summaries from MongoDB Atlas (includes Dashboard /chat threads)
  useEffect(() => {
    const token = getAuthToken();
    if (!token || !authIdentity) return;

    let isMounted = true;
    setIsLoadingSessions(true);
    fetch('/.netlify/functions/chat?action=sessions', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data || !Array.isArray(data.sessions)) return;
        setSessions((prev) => {
          const localMap = new Map(prev.map((l) => [l.id, l]));
          const remoteMap = new Map(data.sessions.map((s) => [s.id, s]));

          const merged = data.sessions.map((remote) => {
            const local = localMap.get(remote.id);
            const localHasFullMsgs = local
              && !local.summaryOnly
              && Array.isArray(local.messages)
              && local.messages.length > 0
              && local.messages.length >= (remote.messageCount || 0)
              && (local.updatedAt || 0) >= (remote.updatedAt || 0)
              && !local.messages.some((m) => m?.attachments?.some((a) => a?.offloadedFromCache));

            if (localHasFullMsgs) {
              return {
                ...remote,
                ...local,
                title: remote.title || local.title,
                pinned: typeof remote.pinned === 'boolean' ? remote.pinned : local.pinned,
                pinnedAt: remote.pinnedAt ?? local.pinnedAt ?? null,
                summaryOnly: false,
                messagesLoaded: true
              };
            }
            return {
              ...remote,
              messages: Array.isArray(remote.messages) ? remote.messages : [],
              summaryOnly: remote.summaryOnly !== false && !(Array.isArray(remote.messages) && remote.messages.length > 0),
              messagesLoaded: !remote.summaryOnly && Array.isArray(remote.messages) && remote.messages.length > 0
            };
          });

          // Preserve unsynced local-only drafts started in this tab
          for (const local of prev) {
            if (!remoteMap.has(local.id) && Array.isArray(local.messages) && local.messages.length > 0) {
              merged.push(local);
            }
          }

          merged.sort((a, b) => {
            const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });
          saveSessions(merged, uid);
          return merged;
        });
      })
      .catch((err) => console.warn('[ChatPage] Remote sessions fetch error:', err.message))
      .finally(() => {
        if (isMounted) setIsLoadingSessions(false);
      });

    return () => {
      isMounted = false;
    };
  }, [authIdentity, uid]);

  // Lazy-hydrate full messages whenever user opens a summaryOnly / deep-linked / offloaded session
  useEffect(() => {
    if (!activeSessionId || isLoading) return;
    const token = getAuthToken();
    if (!token || !authIdentity) return;

    const current = sessions.find((s) => s.id === activeSessionId);
    const hasOffloadedAttachment = current?.messages?.some(
      (m) => Array.isArray(m?.attachments) && m.attachments.some((a) => a?.offloadedFromCache)
    );
    const needsHydration = !current
      || current.summaryOnly === true
      || hasOffloadedAttachment
      || (!fetchedSessionIdsRef.current.has(activeSessionId) && (current.messageCount || 0) > (current.messages?.length || 0));

    if (!needsHydration || hydratingIdsRef.current.has(activeSessionId)) return;

    let isMounted = true;
    hydratingIdsRef.current.add(activeSessionId);
    setLoadingSessionId(activeSessionId);

    fetch(`/.netlify/functions/chat?action=session&id=${encodeURIComponent(activeSessionId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        fetchedSessionIdsRef.current.add(activeSessionId);
        if (!isMounted || !data?.success || !data.session) return;
        const fullSession = {
          ...data.session,
          summaryOnly: false,
          messagesLoaded: true
        };
        setSessions((prev) => {
          const exists = prev.some((s) => s.id === fullSession.id);
          const next = exists
            ? prev.map((s) => (s.id === fullSession.id ? { ...s, ...fullSession } : s))
            : [fullSession, ...prev];
          saveSessions(next, uid);
          return next;
        });
      })
      .catch((err) => console.warn('[ChatPage] Session hydration error:', err.message))
      .finally(() => {
        hydratingIdsRef.current.delete(activeSessionId);
        if (isMounted) {
          setLoadingSessionId((prevId) => (prevId === activeSessionId ? null : prevId));
        }
      });

    return () => {
      isMounted = false;
    };
  }, [activeSessionId, authIdentity, uid, sessions, isLoading]);

  // Save sessions to user-isolated localStorage whenever they change
  useEffect(() => {
    saveSessions(sessions, uid);
  }, [sessions, uid]);

  // Keep active session ref updated
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) || null;
  }, [sessions, activeSessionId]);

  activeSessionRef.current = activeSession;

  // Selected Model Object
  const currentModelConfig = useMemo(() => {
    return chatModels.find((m) => m.key === selectedModelKey) || chatModels[0] || CHAT_MODELS[0];
  }, [chatModels, selectedModelKey]);

  // Smart auto-scroll: only auto-scroll if user hasn't scrolled up to read earlier messages
  useEffect(() => {
    if (!userScrolledUpRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeSession?.messages, isLoading]);

  // Stop text-to-speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // ─── MODEL SWITCHING ───
  const handleSelectModel = (key) => {
    setSelectedModelKey(key);
    try {
      localStorage.setItem('bangai_chat_model', key);
      audioEngine.playSfx('click');
    } catch (e) { }
    setModelDropdownOpen(false);
  };

  const handleUpdateFiestaModel = (slotIdx, newKey) => {
    try { audioEngine.playSfx('click'); } catch (e) { }
    const updated = [...fiestaModels];
    updated[slotIdx] = newKey;
    setFiestaModels(updated);
    try {
      localStorage.setItem('bangai_fiesta_models', JSON.stringify(updated));
    } catch (e) { }
    setFiestaDropdownSlot(null);
  };

  const handleToggleArenaModel = (modelKey) => {
    try { audioEngine.playSfx('click'); } catch (e) { }
    setFiestaModels((prev) => {
      const exists = prev.includes(modelKey);
      let next;
      if (exists) {
        if (prev.length <= 2) {
          setToastMessage('Keep at least 2 models active in Arena');
          setTimeout(() => setToastMessage(null), 1800);
          return prev;
        }
        next = prev.filter((k) => k !== modelKey);
      } else {
        if (prev.length >= 6) {
          setToastMessage('Maximum 6 simultaneous Arena models selected');
          setTimeout(() => setToastMessage(null), 1800);
          return prev;
        }
        next = [...prev, modelKey];
      }
      try { localStorage.setItem('bangai_fiesta_models', JSON.stringify(next)); } catch (e) { }
      return next;
    });
  };

  const handleSetArenaPreset = (keys) => {
    try { audioEngine.playSfx('click'); } catch (e) { }
    const valid = keys.filter((k) => chatModels.some((m) => m.key === k)).slice(0, 6);
    const next = valid.length >= 2 ? valid : chatModels.slice(0, 3).map((m) => m.key);
    setFiestaModels(next);
    try { localStorage.setItem('bangai_fiesta_models', JSON.stringify(next)); } catch (e) { }
  };

  const handleTogglePinSession = (e, session) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    try { audioEngine.playSfx('click'); } catch (err) { }
    const nextPinned = !session.pinned;
    const pinnedAt = nextPinned ? Date.now() : null;
    setSessions((prev) =>
      prev.map((s) => (s.id === session.id ? { ...s, pinned: nextPinned, pinnedAt } : s))
    );
    const token = getAuthToken();
    if (token && uid) {
      fetch('/.netlify/functions/chat?action=pin-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: session.id, pinned: nextPinned })
      }).catch(() => { });
    }
  };

  const handleSelectWinner = (msgId, modelKey) => {
    try { audioEngine.playSfx('boom'); } catch (e) { }
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? {
            ...s,
            messages: s.messages.map((m) =>
              m.id === msgId ? { ...m, winnerKey: m.winnerKey === modelKey ? null : modelKey } : m
            )
          }
          : s
      )
    );
    const mObj = CHAT_MODELS.find((m) => m.key === modelKey);
    setToastMessage(`🏆 ${mObj?.name || 'Model'} marked as Best Answer!`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // ─── SESSION CREATION & SWITCHING ───
  const handleNewChat = () => {
    try { audioEngine.playSfx('click'); } catch (e) { }
    setActiveSessionId(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + '#/chat');
    }
    if (isMobile) setSidebarOpen(false);
  };

  const handleSelectSession = (id) => {
    try { audioEngine.playSfx('click'); } catch (e) { }
    setActiveSessionId(id);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + `#/chat/${id}`);
    }
    if (isMobile) setSidebarOpen(false);
  };

  const handleDeleteSession = (e, id) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    try { audioEngine.playSfx('click'); } catch (err) { }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', window.location.pathname + '#/chat');
      }
    }

    const token = getAuthToken();
    if (token && uid) {
      fetch(`/.netlify/functions/chat?action=delete-session&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => { });
    }
  };

  const handleStartRename = (e, s) => {
    e.stopPropagation();
    setEditingId(s.id);
    setEditingTitle(s.title || 'Untitled');
  };

  const handleSaveRename = (e) => {
    e?.stopPropagation();
    if (!editingId) return;
    const title = editingTitle.trim() || 'Untitled Chat';
    setSessions((prev) => {
      const updated = prev.map((s) => (s.id === editingId ? { ...s, title, updatedAt: Date.now() } : s));
      const renamedSession = updated.find((s) => s.id === editingId);
      if (renamedSession && authIdentity) {
        const token = getAuthToken();
        if (token) {
          fetch('/.netlify/functions/chat?action=sessions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              session: {
                id: renamedSession.id,
                title,
                updatedAt: renamedSession.updatedAt,
                metadataOnly: true
              }
            })
          }).catch(() => { });
        }
      }
      return updated;
    });
    setEditingId(null);
    setEditingTitle('');
  };

  const stopStreamingRef = useRef(false);

  // ─── STOP GENERATION HANDLER ───
  const handleStopGeneration = () => {
    stopStreamingRef.current = true;
    setIsLoading(false);
  };

  // ─── AI FIESTA MULTI-MODEL STREAMING WORKER ───
  const streamSingleFiestaModel = async ({
    currentId,
    assistantMsgId,
    modelKey,
    combinedPrompt,
    historyPayload,
    imageAttachments,
    webSearch,
    reasoning,
    reqThinkingLevel = null,
    token,
    turnId,
    fiestaModelsCount = 2
  }) => {
    const activeLvl = reqThinkingLevel || thinkingLevel || (reasoning ? 'high' : 'off');
    const requestPayload = {
      mode: 'CHAT',
      modelKey,
      message: combinedPrompt,
      messages: historyPayload,
      images: imageAttachments.map((img) => img.data),
      webSearch: !!webSearch,
      reasoning: activeLvl !== 'off',
      thinkingLevel: activeLvl,
      sessionId: currentId,
      threadId: currentId,
      source: 'chat_arena',
      fiesta: true,
      fiestaModelsCount,
      turnId
    };

    try {
      await executeBangAIChatStream({
        token,
        payload: requestPayload,
        stopRef: stopStreamingRef,
        onBilling: updateStoredUserBilling,
        onToolEvent: (toolEvents) => {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === currentId
                ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId && m.responses?.[modelKey]
                      ? {
                        ...m,
                        responses: {
                          ...m.responses,
                          [modelKey]: {
                            ...m.responses[modelKey],
                            toolEvents
                          }
                        }
                      }
                      : m
                  )
                }
                : s
            )
          );
        },
        onToken: ({ content, reasoningContent, routing, toolEvents }) => {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === currentId
                ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId && m.responses?.[modelKey]
                      ? {
                        ...m,
                        responses: {
                          ...m.responses,
                          [modelKey]: {
                            ...m.responses[modelKey],
                            content,
                            isStreaming: true,
                            isThinking: Boolean(!content && (reasoningContent || m.responses[modelKey].reasoningContent)),
                            routing,
                            toolEvents: Array.isArray(toolEvents) ? toolEvents : m.responses[modelKey].toolEvents,
                            reasoningContent: reasoningContent || m.responses[modelKey].reasoningContent
                          }
                        }
                      }
                        }
                      }
                      : m
                  )
}
                : s
            )
          );
        },
onDone: (final) => {
  setSessions((prev) =>
    prev.map((s) =>
      s.id === currentId
        ? {
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId && m.responses?.[modelKey]
              ? {
                ...m,
                responses: {
                  ...m.responses,
                  [modelKey]: {
                    ...m.responses[modelKey],
                    content: final.content,
                    isStreaming: false,
                    isThinking: false,
                    thoughtDuration: final.thoughtDuration,
                    reasoningContent: final.reasoningContent || m.responses[modelKey].reasoningContent,
                    webSearch: final.webSearch || null,
                    toolEvents: final.toolEvents || m.responses[modelKey].toolEvents || [],
                    launchCards: final.launchCards || [],
                    routing: final.routing || null,
                    followups: final.followups || []
                  }
                }
              }
                        }
                      }
                      : m
                  )
                }
                : s
            )
          );
        }
      });
    } catch (err) {
  console.error(`[Fiesta ${modelKey}] Error:`, err);
  setSessions((prev) =>
    prev.map((s) =>
      s.id === currentId
        ? {
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsgId && m.responses?.[modelKey]
              ? {
                ...m,
                responses: {
                  ...m.responses,
                  [modelKey]: {
                    ...m.responses[modelKey],
                    content: `⚠️ **Error generating response:** ${err.message}`,
                    isError: true,
                    isStreaming: false,
                    isThinking: false
                  }
                }
              }
              : m
          )
        }
        : s
    )
  );
}
  };

// ─── MESSAGE DISPATCH ───
const handleSendMessage = async ({ text, attachments = [], webSearch, reasoning, thinkingLevel: passedThinkingLevel = null, overrideModelKey = null, truncateAtMsgIdx = null }) => {
  let currentId = activeSessionId;
  let targetSession = sessions.find((s) => s.id === currentId);
  userScrolledUpRef.current = false;

  // Create session if none exists
  if (!targetSession) {
    currentId = generateId();
    const firstTitle = text.length > 35 ? text.substring(0, 35) + '...' : text || 'New conversation';
    targetSession = {
      id: currentId,
      title: firstTitle,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    setSessions((prev) => [targetSession, ...prev]);
    setActiveSessionId(currentId);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + `#/chat/${currentId}`);
    }
  }

  const baseMessages = (truncateAtMsgIdx !== null && truncateAtMsgIdx >= 0)
    ? (targetSession.messages || []).slice(0, truncateAtMsgIdx)
    : (targetSession.messages || []);

  const imageAttachments = attachments.filter((a) => a.type === 'image');
  const fileAttachments = attachments.filter((a) => a.type === 'file');

  let combinedPrompt = (text || '').trim();
  if (fileAttachments.length > 0) {
    const fileContext = fileAttachments
      .map((f) => `[File Attachment: ${f.name}]\n${f.content || ''}`)
      .join('\n\n');
    combinedPrompt = `${fileContext}\n\n${combinedPrompt}`.trim();
  }
  if (!combinedPrompt && imageAttachments.length > 0) {
    combinedPrompt = 'Analyze this image in detail and describe what it contains.';
  }

  const userMessage = {
    id: 'msg-' + Date.now(),
    role: 'user',
    content: combinedPrompt,
    rawText: text || combinedPrompt,
    attachments,
    timestamp: Date.now()
  };

  const assistantMsgId = 'msg-' + (Date.now() + 1);
  const token = getAuthToken();
  const turnId = `ct_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // Build conversation history for API payload with full multi-turn vision memory
      // Track total prior inline images sent to stay fast within Edge limits
      let priorInlineImgBudget = 3;
      const historyPayload = [
        ...baseMessages.map((m) => {
          if (m.role === 'user' && m.attachments && m.attachments.some((a) => a.type === 'image')) {
            const priorImgs = m.attachments.filter((a) => a.type === 'image' && typeof a.data === 'string' && a.data.length > 0);
            if (priorImgs.length > 0 && priorInlineImgBudget > 0) {
              const allowedImgs = priorImgs.slice(0, priorInlineImgBudget);
              priorInlineImgBudget -= allowedImgs.length;
              return {
                role: 'user',
                content: [
                  { type: 'text', text: m.content || 'Analyze this image.' },
                  ...allowedImgs.map((img) => ({
                    type: 'image_url',
                    image_url: { url: img.data }
                  }))
                ]
              };
            }
          }
          return {
            role: m.role,
            content: m.content || (m.responses ? Object.values(m.responses).map((r) => r.content).filter(Boolean).join('\n\n') : '')
          };
        }),
      {
        role: 'user',
        content: imageAttachments.length > 0
          ? [
              { type: 'text', text: combinedPrompt },
              ...imageAttachments.map((img) => ({
                type: 'image_url',
                image_url: { url: img.data }
              }))
            ]
          : combinedPrompt
      }
      return {
        role: m.role,
        content: m.content || (m.responses ? Object.values(m.responses).map((r) => r.content).filter(Boolean).join('\n\n') : '')
      };
    }),
    {
      role: 'user',
      content: imageAttachments.length > 0
        ? [
          { type: 'text', text: combinedPrompt },
          ...imageAttachments.map((img) => ({
            type: 'image_url',
            image_url: { url: img.data }
          }))
        ]
        : combinedPrompt
    }
  ];

  // ─── AI FIESTA MULTI-MODEL MODE DISPATCH ───
  if (chatMode === 'fiesta') {
    const activeModels = fiestaModels && fiestaModels.length >= 2 ? fiestaModels : ['bang-ai-ultra', 'bang-ai-thinking'];
    const initialResponses = {};
    activeModels.forEach((mKey) => {
      initialResponses[mKey] = {
        modelKey: mKey,
        content: '',
        isStreaming: true,
        isThinking: !!reasoning,
        thinkingTime: 1,
        thoughtDuration: '2s',
        reasoningContent: '',
        webSearch: null,
        routing: null,
        isError: false
      };
    });

    const fiestaAssistantMsg = {
      id: assistantMsgId,
      role: 'assistant',
      isMultiModel: true,
      fiestaModels: [...activeModels],
      responses: initialResponses,
      winnerKey: null,
      timestamp: Date.now() + 1
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === currentId
          ? {
            ...s,
            title: s.messages.length === 0 ? ((text || combinedPrompt).substring(0, 35) || 'New conversation') : s.title,
            updatedAt: Date.now(),
            messages: [...s.messages, userMessage, fiestaAssistantMsg]
          }
          : s
      )
    );

    setIsLoading(true);
    stopStreamingRef.current = false;

    const effectiveLevel = passedThinkingLevel || thinkingLevel || (reasoning ? 'high' : 'off');
    const streamPromises = activeModels.map((mKey) =>
      streamSingleFiestaModel({
        currentId,
        assistantMsgId,
        modelKey: mKey,
        combinedPrompt,
        historyPayload,
        imageAttachments,
        webSearch,
        reasoning: effectiveLevel !== 'off',
        reqThinkingLevel: effectiveLevel,
        token,
        turnId,
        fiestaModelsCount: activeModels.length
      })
    );

    await Promise.allSettled(streamPromises);
    setIsLoading(false);
    stopStreamingRef.current = false;
    try { audioEngine.playSfx('boom'); } catch (e) { }
    return;
  }

  // ─── SINGLE MODEL MODE DISPATCH ───
  // Placeholder message for live streaming and authentic thinking process
  const assistantPlaceholder = {
    id: assistantMsgId,
    role: 'assistant',
    content: '',
    isStreaming: true,
    isThinking: !!reasoning,
    reasoning: !!reasoning,
    webSearchRequested: !!webSearch,
    thinkingTime: 1,
    thoughtDuration: '2s',
    reasoningContent: '',
    webSearch: null,
    routing: null,
    timestamp: Date.now() + 1
  };

  // Update session with user message and streaming assistant placeholder
  setSessions((prev) =>
    prev.map((s) =>
      s.id === currentId
        ? {
          ...s,
          title: baseMessages.length === 0 ? ((text || combinedPrompt).substring(0, 35) || 'New conversation') : s.title,
          updatedAt: Date.now(),
          messages: [...baseMessages, userMessage, assistantPlaceholder]
        }
        : s
    )
  );

  setIsLoading(true);
  stopStreamingRef.current = false;

  // Live thinking ticker (increments elapsed seconds every 1s)
  let thinkingSeconds = 1;
  let thinkingInterval = null;
  if (reasoning) {
    thinkingInterval = setInterval(() => {
      thinkingSeconds += 1;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentId
            ? {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, thinkingTime: thinkingSeconds } : m
              )
            }
            : s
        )
      );
    }, 1000);
  }

  try {
    const requestedOrOverride = overrideModelKey || selectedModelKey;
    const effectiveModelKey = (imageAttachments.length > 0 && requestedOrOverride === 'bang-ai-auto')
      ? 'bang-ai-vision'
      : requestedOrOverride;

    const effectiveTurnLevel = passedThinkingLevel || thinkingLevel || (reasoning ? 'high' : 'off');
    const requestPayload = {
      mode: 'CHAT',
      modelKey: effectiveModelKey,
      message: combinedPrompt,
      messages: historyPayload,
      images: imageAttachments.map((img) => img.data),
      webSearch: !!webSearch,
      reasoning: effectiveTurnLevel !== 'off',
      thinkingLevel: effectiveTurnLevel,
      sessionId: currentId,
      threadId: currentId,
      source: 'chat',
      fiesta: false,
      autoRouted: requestedOrOverride === 'bang-ai-auto',
      turnId
    };

    await executeBangAIChatStream({
      token,
      payload: requestPayload,
      stopRef: stopStreamingRef,
      onBilling: updateStoredUserBilling,
      onToolEvent: (toolEvents) => {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentId
              ? {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, toolEvents } : m
                )
              }
              : s
          )
        );
      },
      onRouting: (rMeta) => {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentId
              ? {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, routing: rMeta } : m
                )
              }
              : s
          )
        );
      },
      onToken: ({ content, reasoningContent, routing, toolEvents }) => {
        if (content && thinkingInterval) {
          clearInterval(thinkingInterval);
          thinkingInterval = null;
        }
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentId
              ? {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId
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
              : s
          )
        );
      },
      onDone: (final) => {
        if (thinkingInterval) {
          clearInterval(thinkingInterval);
          thinkingInterval = null;
        }
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentId
              ? {
                ...s,
                updatedAt: Date.now(),
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId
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
              : s
          )
        );
        refreshMemoryCount();
      }
    });

    try { audioEngine.playSfx('boom'); } catch (e) { }
  } catch (err) {
    if (thinkingInterval) clearInterval(thinkingInterval);
    console.error('[ChatPage] Error sending message:', err);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === currentId
          ? {
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                  ...m,
                  content: `⚠️ **Error generating response:** ${err.message}\n\nPlease try again or verify your connection.`,
                  isError: true,
                  isStreaming: false,
                  isThinking: false
                }
                : m
            )
          }
          : s
      )
    );
  } finally {
    setIsLoading(false);
    stopStreamingRef.current = false;
  }
};

const handleCopyMessage = (msgId, text) => {
  navigator.clipboard.writeText(text);
  setCopiedMessageId(msgId);
  try { audioEngine.playSfx('click'); } catch (e) { }
  setTimeout(() => setCopiedMessageId(null), 2000);
};

const handleToggleSpeak = (msgId, text) => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    alert('Speech synthesis is not supported on this browser.');
    return;
  }

  if (speakingMessageId === msgId) {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    return;
  }

  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[*#`_\[\]()]/g, '');
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 1.05;
  utterance.pitch = 1.0;
  utterance.onend = () => setSpeakingMessageId(null);
  utterance.onerror = () => setSpeakingMessageId(null);
  window.speechSynthesis.speak(utterance);
  setSpeakingMessageId(msgId);
};

const handleRegenerate = (msgIdx, overrideModelKey = null) => {
  if (!activeSession || isLoading) return;
  setRetryMenuMsgIdx(null);
  let lastUserIdx = -1;
  for (let i = msgIdx; i >= 0; i--) {
    if (activeSession.messages[i]?.role === 'user') {
      lastUserIdx = i;
      break;
    }
  }
  if (lastUserIdx >= 0) {
    const lastUser = activeSession.messages[lastUserIdx];
    handleSendMessage({
      text: lastUser.rawText || lastUser.content,
      attachments: lastUser.attachments || [],
      webSearch: webSearchEnabled,
      reasoning: reasoningEnabled,
      overrideModelKey,
      truncateAtMsgIdx: lastUserIdx
    });
  }
};

const handleSaveEditUserMessage = (msgIdx) => {
  const trimmed = editingMsgText.trim();
  if (!trimmed || !activeSession || isLoading) return;
  const orig = activeSession.messages[msgIdx];
  setEditingMsgIdx(null);
  setEditingMsgText('');
  handleSendMessage({
    text: trimmed,
    attachments: orig?.attachments || [],
    webSearch: webSearchEnabled,
    reasoning: reasoningEnabled,
    truncateAtMsgIdx: msgIdx
  });
};

// Convert script to video in Bang AI Studio
const handleConvertToVideo = (content) => {
  try { audioEngine.playSfx('click'); } catch (e) { }
  localStorage.setItem('bangai_pending_creation_prompt', content.substring(0, 1500));
  if (typeof onNavigate === 'function') {
    onNavigate('dashboard');
  } else {
    window.location.hash = '#/dashboard';
  }
};

// Share / Export Chat
const handleExportChat = () => {
  if (!activeSession || !activeSession.messages.length) return;
  const transcript = activeSession.messages
    .map((m) => `### ${m.role === 'user' ? 'User' : 'Bang AI'}\n\n${m.content}\n`)
    .join('\n---\n\n');
  navigator.clipboard.writeText(transcript);
  try { audioEngine.playSfx('click'); } catch (e) { }
  setToastMessage('Conversation transcript copied to clipboard!');
  setTimeout(() => setToastMessage(null), 2500);
};

// Feedback thumbs up/down
const handleFeedback = (msgId, type) => {
  try { audioEngine.playSfx('click'); } catch (e) { }
  setFeedbackMap((prev) => ({
    ...prev,
    [msgId]: prev[msgId] === type ? null : type
  }));
  setToastMessage(type === 'like' ? 'Thanks for your feedback!' : 'Feedback recorded.');
  setTimeout(() => setToastMessage(null), 2500);
};

// ─── FILTER & GROUP SESSIONS ───
const filteredSessions = useMemo(() => {
  if (!searchFilter.trim()) return sessions;
  const q = searchFilter.toLowerCase();
  return sessions.filter((s) => (s.title || '').toLowerCase().includes(q));
}, [sessions, searchFilter]);

const groupedSessions = useMemo(() => {
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  const groups = { pinned: [], today: [], yesterday: [], last7Days: [], older: [] };

  filteredSessions.forEach((s) => {
    if (s.pinned) {
      groups.pinned.push(s);
      return;
    }
    const diff = now - (s.updatedAt || s.createdAt || now);
    if (diff < oneDay) groups.today.push(s);
    else if (diff < 2 * oneDay) groups.yesterday.push(s);
    else if (diff < 7 * oneDay) groups.last7Days.push(s);
    else groups.older.push(s);
  });

  return [
    { key: 'pinned', title: 'Pinned', items: groups.pinned },
    { key: 'today', title: 'Today', items: groups.today },
    { key: 'yesterday', title: 'Yesterday', items: groups.yesterday },
    { key: 'last7Days', title: 'Previous 7 Days', items: groups.last7Days },
    { key: 'older', title: 'Older', items: groups.older }
  ].filter((g) => g.items.length > 0);
}, [filteredSessions]);

return (
  <div style={{
    display: 'flex',
    height: 'calc(100vh - var(--nav-h, 58px))',
    width: '100%',
    maxWidth: '100%',
    background: 'var(--bg-app)',
    color: 'var(--text-primary)',
    overflow: 'hidden',
    position: 'relative',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  }}>
    {/* Mobile Scrim / Backdrop */}
    {isMobile && sidebarOpen && (
      <div
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          zIndex: 199,
          animation: 'ds-overlay-in 0.2s ease'
        }}
      />
    )}

    {/* ─── SLIM COLLAPSIBLE MINIMAL CHATGPT SIDEBAR ─── */}
    <aside style={{
      position: isMobile ? 'fixed' : 'relative',
      top: isMobile ? 'var(--nav-h, 58px)' : 'auto',
      left: 0,
      bottom: 0,
      width: sidebarOpen ? (isMobile ? 'min(276px, 84vw)' : '222px') : '0px',
      minWidth: sidebarOpen ? (isMobile ? 'min(276px, 84vw)' : '222px') : '0px',
      maxWidth: isMobile ? '84vw' : 'none',
      height: isMobile ? 'calc(100dvh - var(--nav-h, 58px))' : '100%',
      background: 'var(--bg-sidebar)',
      borderRight: sidebarOpen ? '1px solid var(--border-subtle)' : 'none',
      display: 'flex',
      flexDirection: 'column',
      transition: 'width 0.2s cubic-bezier(0.16, 1, 0.3, 1), min-width 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
      overflow: 'hidden',
      zIndex: isMobile ? 250 : 100,
      boxShadow: isMobile && sidebarOpen ? '0 10px 40px rgba(0, 0, 0, 0.6)' : 'none'
    }}>
      {/* Sidebar Header & New Chat Button */}
      <div style={{ padding: '10px 10px 8px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <button
            type="button"
            onClick={handleNewChat}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '7px 10px',
              borderRadius: '9px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--bg-card)')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Plus size={14} />
              <span>New chat</span>
            </div>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="Collapse sidebar"
          >
            <PanelLeft size={15} />
          </button>
        </div>

        {/* Search history input */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '8px',
          padding: '5px 8px'
        }}>
          <Search size={12} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search chats..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '11.5px',
              width: '100%'
            }}
          />
          {searchFilter && (
            <button
              type="button"
              onClick={() => setSearchFilter('')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Conversation List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 10px 8px' }} className="thin-scroll">
        {groupedSessions.length === 0 ? (
          <div style={{ padding: '24px 10px', textAlign: 'center', fontSize: '11.5px', color: 'var(--text-muted)' }}>
            No conversations yet.
          </div>
        ) : (
          groupedSessions.map((group) => (
            <div key={group.key} style={{ marginBottom: '12px' }}>
              <div style={{
                fontSize: '10px',
                fontWeight: 700,
                color: group.key === 'pinned' ? '#ff4f00' : 'var(--text-muted)',
                padding: '4px 6px 3px 6px',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                {group.key === 'pinned' && <Pin size={10} />}
                <span>{group.title}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                {group.items.map((s) => {
                  const isActive = s.id === activeSessionId;
                  const isHovered = hoveredSessionId === s.id;
                  const isEditing = editingId === s.id;

                  return (
                    <div
                      key={s.id}
                      onClick={() => handleSelectSession(s.id)}
                      onMouseEnter={() => setHoveredSessionId(s.id)}
                      onMouseLeave={() => setHoveredSessionId(null)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 7px',
                        borderRadius: '8px',
                        background: isActive ? 'var(--bg-card-hover)' : (isHovered ? 'var(--bg-input)' : 'transparent'),
                        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                        border: `1px solid ${isActive ? 'var(--border-medium)' : 'transparent'}`,
                        cursor: 'pointer',
                        fontSize: '12.5px',
                        transition: 'background 0.12s ease',
                        position: 'relative'
                      }}
                    >
                      {isEditing ? (
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '100%' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editingTitle}
                            autoFocus
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename();
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            style={{
                              flex: 1,
                              background: 'var(--bg-input)',
                              border: '1px solid var(--accent-primary)',
                              borderRadius: '4px',
                              color: 'var(--text-primary)',
                              padding: '2px 4px',
                              fontSize: '12px'
                            }}
                          />
                          <button
                            type="button"
                            onClick={handleSaveRename}
                            style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer' }}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div style={{
                            flex: 1,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            paddingRight: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}>
                            {s.pinned && <Pin size={10} color="#ff4f00" style={{ flexShrink: 0 }} />}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title || 'Untitled chat'}</span>
                          </div>

                          {(isActive || isHovered) && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                              <button
                                type="button"
                                onClick={(e) => handleTogglePinSession(e, s)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: s.pinned ? '#ff4f00' : 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '2px'
                                }}
                                title={s.pinned ? 'Unpin chat' : 'Pin chat to top'}
                              >
                                <Pin size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleStartRename(e, s)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '2px'
                                }}
                                title="Rename chat"
                              >
                                <Edit2 size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteSession(e, s.id)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '2px'
                                }}
                                title="Delete chat"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Minimal Compact Sidebar Footer */}
      <div style={{
        padding: '9px 10px',
        borderTop: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        fontSize: '12px',
        background: 'var(--bg-sidebar)'
      }}>
        <button
          type="button"
          onClick={() => setActivityDrawerOpen(true)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 8px',
            borderRadius: '8px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            fontSize: '11.5px',
            fontWeight: 650,
            cursor: 'pointer'
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Activity size={12} color="#ff4f00" />
            <span>Global Activity</span>
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>All</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
            <div style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: '#ff4f00',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10.5px',
              fontWeight: 800,
              color: '#fff',
              flexShrink: 0
            }}>
              {(user?.name || user?.email || 'B')[0].toUpperCase()}
            </div>
            <span style={{ fontWeight: 650, color: 'var(--text-primary)', fontSize: '11.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name || 'Creator'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (confirm('Clear unpinned local conversations?')) {
                setSessions((prev) => prev.filter((s) => s.pinned));
                setActiveSessionId(null);
              }
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '11px'
            }}
            title="Clear unpinned local chats"
          >
            Clear
          </button>
        </div>
      </div>
    </aside>

    {/* ─── MAIN CONVERSATION CANVAS ─── */}
    <main style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      overflow: 'hidden',
      position: 'relative',
      background: 'var(--bg-app)'
    }}>
      {/* Top Header Bar */}
      <header style={{
        height: '52px',
        padding: '0 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-app)',
        zIndex: 50
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Open sidebar"
            >
              <PanelLeft size={16} />
            </button>
          )}

          {/* Segmented Mode Switcher: Single vs AI Fiesta Arena */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: 'var(--bg-input)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              type="button"
              onClick={() => {
                setChatMode('single');
                try {
                  localStorage.setItem('bangai_chat_mode', 'single');
                  audioEngine.playSfx('click');
                } catch (e) { }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '7px',
                border: 'none',
                background: chatMode === 'single' ? 'var(--bg-card)' : 'transparent',
                color: chatMode === 'single' ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: chatMode === 'single' ? 700 : 500,
                fontSize: '12px',
                cursor: 'pointer',
                boxShadow: chatMode === 'single' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <MessageSquare size={13} />
              <span>Single</span>
            </button>

        {/* Conversation List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 10px 8px' }} className="thin-scroll">
          {groupedSessions.length === 0 ? (
            <div style={{ padding: '24px 10px', textAlign: 'center', fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {isLoadingSessions ? 'Loading conversations...' : 'No conversations yet.'}
            </div>
          ) : (
            groupedSessions.map((group) => (
              <div key={group.key} style={{ marginBottom: '12px' }}>
                <div style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: group.key === 'pinned' ? '#ff4f00' : 'var(--text-muted)',
                  padding: '4px 6px 3px 6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}>
                  {group.key === 'pinned' && <Pin size={10} />}
                  <span>{group.title}</span>
                </div>
              ) : (
                groupedSessions.map((group) => (
                  <div key={group.key} style={{ marginBottom: '12px' }}>
                    <div style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      color: group.key === 'pinned' ? '#ff4f00' : 'var(--text-muted)',
                      padding: '4px 6px 3px 6px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      {group.key === 'pinned' && <Pin size={10} />}
                      <span>{group.title}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                      {group.items.map((s) => {
                        const isActive = s.id === activeSessionId;
                        const isHovered = hoveredSessionId === s.id;
                        const isEditing = editingId === s.id;

                        return (
                          <div
                            key={s.id}
                            onClick={() => handleSelectSession(s.id)}
                            onMouseEnter={() => setHoveredSessionId(s.id)}
                            onMouseLeave={() => setHoveredSessionId(null)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '6px 7px',
                              borderRadius: '8px',
                              background: isActive ? 'var(--bg-card-hover)' : (isHovered ? 'var(--bg-input)' : 'transparent'),
                              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                              border: `1px solid ${isActive ? 'var(--border-medium)' : 'transparent'}`,
                              cursor: 'pointer',
                              fontSize: '12.5px',
                              transition: 'background 0.12s ease',
                              position: 'relative'
                            }}
                          >
                            {isEditing ? (
                              <div
                                style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '100%' }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="text"
                                  value={editingTitle}
                                  autoFocus
                                  onChange={(e) => setEditingTitle(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveRename();
                                    if (e.key === 'Escape') setEditingId(null);
                                  }}
                                  style={{
                                    flex: 1,
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--accent-primary)',
                                    borderRadius: '4px',
                                    color: 'var(--text-primary)',
                                    padding: '2px 4px',
                                    fontSize: '12px'
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveRename}
                                  style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer' }}
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <>
                                <div style={{
                                  flex: 1,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  paddingRight: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}>
                                  {s.pinned && <Pin size={10} color="#ff4f00" style={{ flexShrink: 0 }} />}
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title || 'Untitled chat'}</span>
                                </div>

                                {(isActive || isHovered) && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                                    <button
                                      type="button"
                                      onClick={(e) => handleTogglePinSession(e, s)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: s.pinned ? '#ff4f00' : 'var(--text-muted)',
                                        cursor: 'pointer',
                                        padding: '2px'
                                      }}
                                      title={s.pinned ? 'Unpin chat' : 'Pin chat to top'}
                                    >
                                      <Pin size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleStartRename(e, s)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        padding: '2px'
                                      }}
                                      title="Rename chat"
                                    >
                                      <Edit2 size={11} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteSession(e, s.id)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        padding: '2px'
                                      }}
                                      title="Delete chat"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Minimal Compact Sidebar Footer */}
            <div style={{
              padding: '9px 10px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              fontSize: '12px',
              background: 'var(--bg-sidebar)'
            }}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  if (typeof onNavigate === 'function') onNavigate('activities');
                  else window.location.hash = '#/activities';
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 8px',
                  borderRadius: '8px',
                  background: 'rgba(255, 79, 0, 0.08)',
                  border: '1px solid rgba(255, 79, 0, 0.25)',
                  color: 'var(--text-primary)',
                  fontSize: '11.5px',
                  fontWeight: 650,
                  cursor: 'pointer'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Activity size={12} color="#ff4f00" />
                  <span>Recent Activities</span>
                </span>
                <span style={{ fontSize: '9.5px', color: '#ff4f00', fontWeight: 800 }}>GLOBAL</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <div style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: '#ff4f00',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#fff',
                    flexShrink: 0
                  }}>
                    {(user?.name || user?.email || 'B')[0].toUpperCase()}
                  </div>
                  <span style={{ fontWeight: 650, color: 'var(--text-primary)', fontSize: '11.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.name || 'Creator'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setChatMode('fiesta');
                    try {
                      localStorage.setItem('bangai_chat_mode', 'fiesta');
                      audioEngine.playSfx('click');
                    } catch (e) { }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '7px',
                    border: 'none',
                    background: chatMode === 'fiesta' ? 'var(--bg-card)' : 'transparent',
                    color: chatMode === 'fiesta' ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: chatMode === 'fiesta' ? 700 : 500,
                    fontSize: '12px',
                    cursor: 'pointer',
                    boxShadow: chatMode === 'fiesta' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Columns size={13} />
                  <span>{isMobile ? 'Arena' : 'Model Arena'}</span>
                  {!isMobile && (
                    <span style={{
                      fontSize: '9px',
                      fontWeight: 800,
                      padding: '1px 5px',
                      borderRadius: '4px',
                      background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                      color: '#fff',
                      letterSpacing: '0.03em'
                    }}>
                      ARENA
                    </span>
                  )}
                </button>
              </div>

              {/* Model Selector based on Mode */}
              {chatMode === 'single' ? (
                <div style={{ position: 'relative' }} ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => {
                      try { audioEngine.playSfx('click'); } catch (e) { }
                      setModelDropdownOpen(!modelDropdownOpen);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: isMobile ? '5px' : '7px',
                      padding: isMobile ? '4px 9px' : '5px 12px',
                      borderRadius: '10px',
                      background: modelDropdownOpen ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                      border: `1px solid ${modelDropdownOpen ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      fontSize: isMobile ? '11.5px' : '12.5px',
                      fontWeight: 650,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease'
                    }}
                    title="Select Active Bang AI Model"
                  >
                    <span style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      flexShrink: 0,
                      background: currentModelConfig.badgeColor,
                      boxShadow: '0 0 8px rgba(99, 102, 241, 0.45)'
                    }} />
                    <span>{isMobile ? (currentModelConfig.shortName || currentModelConfig.name) : currentModelConfig.name}</span>
                    {thinkingConfig?.enabled !== false && currentModelConfig.supportsThinkingLevels !== false && thinkingLevel !== 'off' && (
                      <span style={{
                        fontSize: '10.5px',
                        fontWeight: 750,
                        color: getThinkingAccentColor(thinkingLevel)
                      }}>
                        {formatThinkingBadge(thinkingLevel)}
                      </span>
                    )}
                    {!isMobile && (
                      <span style={{
                        fontSize: '9.5px',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: 'var(--bg-pill)',
                        color: 'var(--accent-primary)',
                        letterSpacing: '0.04em'
                      }}>
                        {currentModelConfig.badge}
                      </span>
                    )}
                    <ChevronDown size={13} style={{ transform: modelDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease', opacity: 0.6 }} />
                  </button>

                  {/* Floating Model Popover in Header */}
                  {modelDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        left: 0,
                        width: '305px',
                        background: 'var(--bg-popover, var(--bg-elevated, #111726))',
                        border: '1px solid var(--border-medium)',
                        borderRadius: '16px',
                        boxShadow: 'var(--shadow-card)',
                        padding: '6px',
                        zIndex: 250
                      }}
                    >
                      <div style={{ maxHeight: '300px', overflowY: 'auto' }} className="thin-scroll">
                        <div style={{
                          padding: '6px 8px 4px 8px',
                          fontSize: '10.5px',
                          fontWeight: 750,
                          color: 'var(--text-muted)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em'
                        }}>
                          Select AI Model
                        </div>
                        {chatModels.map((m) => {
                          const isSelected = m.key === selectedModelKey;
                          return (
                            <div
                              key={m.key}
                              onClick={() => handleSelectModel(m.key)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 10px',
                                borderRadius: '10px',
                                cursor: 'pointer',
                                background: isSelected ? 'var(--bg-input)' : 'transparent',
                                border: `1px solid ${isSelected ? 'var(--border-subtle)' : 'transparent'}`,
                                marginBottom: '3px',
                                transition: 'background 0.12s ease'
                              }}
                              onMouseEnter={(e) => {
                                if (!isSelected) e.currentTarget.style.background = 'var(--bg-card-hover)';
                              }}
                              onMouseLeave={(e) => {
                                if (!isSelected) e.currentTarget.style.background = 'transparent';
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{
                                  width: '8px',
                                  height: '8px',
                                  borderRadius: '50%',
                                  background: m.badgeColor,
                                  flexShrink: 0
                                }} />
                                <div>
                                  <div style={{ fontSize: '12.5px', fontWeight: isSelected ? 750 : 600, color: 'var(--text-primary)' }}>
                                    {m.name}
                                  </div>
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.25 }}>
                                    {m.desc}
                                  </div>
                                </div>
                              </div>
                              <span style={{
                                fontSize: '9px',
                                fontWeight: 800,
                                padding: '2px 5px',
                                borderRadius: '4px',
                                background: m.badgeColor,
                                color: '#fff',
                                letterSpacing: '0.02em',
                                whiteSpace: 'nowrap',
                                marginLeft: '6px'
                              }}>
                                {m.badge}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {thinkingConfig?.enabled !== false && currentModelConfig.supportsThinkingLevels !== false && (
                        <ThinkingLevelSubmenu
                          thinkingLevel={thinkingLevel}
                          onSelectThinkingLevel={handleSelectThinkingLevel}
                          thinkingConfig={thinkingConfig}
                          flyoutDirection="down"
                          onAfterSelect={() => setModelDropdownOpen(false)}
                        />
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Multi-Model Arena Selector (Supports 2 up to 6 Models Simultaneously!) */
                <div style={{ position: 'relative' }} ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => {
                      try { audioEngine.playSfx('click'); } catch (e) { }
                      setFiestaDropdownSlot(fiestaDropdownSlot === 'arena' ? null : 'arena');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '5px 11px',
                      borderRadius: '10px',
                      background: fiestaDropdownSlot === 'arena' ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                      border: `1px solid ${fiestaDropdownSlot === 'arena' ? '#ff4f00' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                    title="Select 2 to 6 AI models to compare side-by-side"
                  >
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      {fiestaModels.slice(0, 4).map((mk, i) => {
                        const mc = chatModels.find((m) => m.key === mk);
                        return (
                          <span
                            key={mk + i}
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              background: mc?.badgeColor || '#ff4f00',
                              border: '1px solid var(--bg-card)',
                              marginLeft: i === 0 ? 0 : '-3px'
                            }}
                          />
                        );
                      })}
                    </div>
                    <span>{fiestaModels.length} Models Active</span>
                    <ChevronDown size={12} style={{ opacity: 0.7 }} />
                  </button>

                  {fiestaDropdownSlot === 'arena' && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        left: 0,
                        width: '310px',
                        maxHeight: '420px',
                        overflowY: 'auto',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-medium)',
                        borderRadius: '14px',
                        boxShadow: 'var(--shadow-card)',
                        padding: '8px',
                        zIndex: 250
                      }}
                      className="thin-scroll"
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px 8px 6px' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                          Arena Lineup ({fiestaModels.length}/6)
                        </span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button type="button" onClick={() => handleSetArenaPreset(['bang-ai-apex', 'bang-ai-ultra'])} style={{ padding: '2px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: 700, border: '1px solid var(--border-subtle)', background: 'var(--bg-input)', color: 'var(--text-secondary)', cursor: 'pointer' }}>2x</button>
                          <button type="button" onClick={() => handleSetArenaPreset(['bang-ai-apex', 'bang-ai-ultra', 'bang-ai-thinking'])} style={{ padding: '2px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: 700, border: '1px solid var(--border-subtle)', background: 'var(--bg-input)', color: 'var(--text-secondary)', cursor: 'pointer' }}>3x</button>
                          <button type="button" onClick={() => handleSetArenaPreset(['bang-ai-apex', 'bang-ai-ultra', 'bang-ai-thinking', 'bang-ai-coder'])} style={{ padding: '2px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: 700, border: '1px solid var(--border-subtle)', background: 'var(--bg-input)', color: 'var(--text-secondary)', cursor: 'pointer' }}>4x</button>
                          <button type="button" onClick={() => handleSetArenaPreset(chatModels.filter(m => m.key !== 'bang-ai-auto').slice(0, 6).map(m => m.key))} style={{ padding: '2px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: 700, border: '1px solid rgba(255,79,0,0.4)', background: 'rgba(255,79,0,0.12)', color: '#ff4f00', cursor: 'pointer' }}>6x Max</button>
                        </div>
                      </div>

                      {chatModels.filter(m => m.key !== 'bang-ai-auto').map((m) => {
                        const checked = fiestaModels.includes(m.key);
                        return (
                          <div
                            key={m.key}
                            onClick={() => handleToggleArenaModel(m.key)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '7px 9px',
                              borderRadius: '9px',
                              cursor: 'pointer',
                              background: checked ? 'rgba(255, 79, 0, 0.08)' : 'transparent',
                              border: `1px solid ${checked ? 'rgba(255, 79, 0, 0.35)' : 'transparent'}`,
                              marginBottom: '3px',
                              fontSize: '12px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <input type="checkbox" checked={checked} readOnly style={{ pointerEvents: 'none', accentColor: '#ff4f00' }} />
                              <span style={{ fontWeight: checked ? 700 : 500, color: 'var(--text-primary)' }}>{m.name}</span>
                            </div>
                            <span style={{ fontSize: '9px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: m.badgeColor, color: '#fff' }}>
                              {m.badge}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Conversation Title pill */}
              {activeSession && (
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  • {activeSession.title}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '5px' : '8px', flexShrink: 0 }}>
              {/* Memory Modal Trigger (Desktop Header; mobile accesses via PromptBar pill) */}
              {uid && !isMobile && (
                <button
                  type="button"
                  onClick={() => {
                    try { audioEngine.playSfx('click'); } catch (e) { }
                    setMemoryModalOpen(true);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    background: memoryEnabled ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-card)',
                    border: `1px solid ${memoryEnabled ? 'rgba(16, 185, 129, 0.3)' : 'var(--border-subtle)'}`,
                    color: memoryEnabled ? '#10b981' : 'var(--text-muted)',
                    fontSize: '12px',
                    fontWeight: 650,
                    cursor: 'pointer'
                  }}
                  title="View or manage Bang AI Persistent Memory"
                >
                  <Brain size={13} />
                  {!isMobile && <span>Memory{memoryFactsCount > 0 ? ` (${memoryFactsCount})` : ''}</span>}
                </button>
              )}

              {/* Quick Link to Video Studio */}
              {!isMobile && (
                <button
                  type="button"
                  onClick={() => {
                    try { audioEngine.playSfx('click'); } catch (e) { }
                    if (typeof onNavigate === 'function') onNavigate('dashboard');
                    else window.location.hash = '#/dashboard';
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255, 79, 0, 0.08)',
                    border: '1px solid rgba(255, 79, 0, 0.25)',
                    color: 'var(--accent-primary)',
                    fontSize: '12px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  title="Open Bang AI Video Studio"
                >
                  <Film size={13} />
                  <span>Video Studio</span>
                </button>
              )}

              {activeSession && activeSession.messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportChat}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 10px',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                  title="Copy chat transcript"
                >
                  <Share2 size={13} />
                  <span>Share</span>
                </button>
              )}

              {typeof onToggleTheme === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    try { audioEngine.playSfx('click'); } catch (e) { }
                    onToggleTheme();
                  }}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--bg-card)')}
                  title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                  {theme === 'dark' ? <Sun size={15} color="#fbbf24" /> : <Moon size={15} color="#6366f1" />}
                </button>
              )}

              <button
                type="button"
                onClick={handleNewChat}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Start new chat"
              >
                <Plus size={16} />
              </button>
            </div>
          </header>

            <button
              type="button"
              onClick={handleNewChat}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Start new chat"
            >
              <Plus size={16} />
            </button>
          </div>
        </header>

        {/* Floating Toast Notification */}
        {toastMessage && (
          <div style={{
            position: 'absolute',
            top: '62px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-medium)',
            borderRadius: '99px',
            padding: '7px 18px',
            fontSize: '12.5px',
            fontWeight: 650,
            boxShadow: 'var(--shadow-card)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            zIndex: 1000,
            animation: 'fadeIn 0.2s ease'
          }}>
            <BangAILogo size={16} rounded={5} shadow={false} />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Split-View Container: Chat Column (Feed + Composer) + Optional Live Code Canvas */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden', position: 'relative' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, position: 'relative' }}>
        <div
          ref={feedRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            userScrolledUpRef.current = distFromBottom > 120;
          }}
          style={{
            flex: 1,
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '24px 16px 195px 16px'
          }}
          className="thin-scroll"
        >
          {/* Loading State While Hydrating Selected / Deep-Linked Session */}
          {activeSessionId && loadingSessionId === activeSessionId && (!activeSession || activeSession.messages.length === 0) && (
            <div style={{
              width: '100%',
              maxWidth: '680px',
              marginTop: 'clamp(32px, 10vh, 96px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              color: 'var(--text-muted)'
            }}>
              <BangAILogo size={36} rounded={11} gradient />
              <div style={{ fontSize: '13px', fontWeight: 600 }}>Loading conversation history...</div>
            </div>
          )}

          {/* Minimal, Serene ChatGPT/Claude Empty Welcome Screen */}
          {!(activeSessionId && loadingSessionId === activeSessionId) && (!activeSession || activeSession.messages.length === 0) && (
            <div style={{
              position: 'absolute',
              top: '62px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-medium)',
              borderRadius: '99px',
              padding: '7px 18px',
              fontSize: '12.5px',
              fontWeight: 650,
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              zIndex: 1000,
              animation: 'fadeIn 0.2s ease'
            }}>
              <BangAILogo size={16} rounded={5} shadow={false} />
              <span>{toastMessage}</span>
            </div>
          )}

          {/* Split-View Container: Chat Column (Feed + Composer) + Optional Live Code Canvas */}
          <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden', position: 'relative' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, position: 'relative' }}>
              <div
                ref={feedRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  userScrolledUpRef.current = distFromBottom > 120;
                }}
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  padding: '24px 16px 195px 16px'
                }}
                className="thin-scroll"
              >
                {/* Minimal, Serene ChatGPT/Claude Empty Welcome Screen */}
                {(!activeSession || activeSession.messages.length === 0) && (
                  <div style={{
                    width: '100%',
                    maxWidth: '680px',
                    marginTop: 'clamp(16px, 6vh, 64px)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: '18px',
                    position: 'relative',
                    padding: '8px 0 24px 0'
                  }}>
                    <BangAILogo size={46} rounded={14} gradient />

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', position: 'relative', zIndex: 1 }}>
                      <h1 className="font-display" style={{ fontSize: 'clamp(22px, 3vw, 29px)', fontWeight: 800, letterSpacing: '-0.025em', margin: 0, color: 'var(--text-primary)' }}>
                        {chatMode === 'fiesta' ? (
                          <>Bang AI <span className="grad-text">Arena</span> ({fiestaModels.length} Models)</>
                        ) : (
                          <>Where should we start?</>
                        )}
                      </h1>
                      <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: '0 auto', maxWidth: '480px', lineHeight: 1.5 }}>
                        {chatMode === 'fiesta'
                          ? `Comparing ${fiestaModels.length} models side-by-side in real time.`
                          : 'Fast reasoning, live web intelligence, interactive Canvas, and PPT / PDF generation.'}
                      </p>
                    </div>

                    {/* Minimal Compact Quick Starter Grid (No overlap with floating prompt box) */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '9px',
                      width: '100%',
                      marginTop: '4px',
                      position: 'relative',
                      zIndex: 1
                    }}>
                      {/* Attached Images & Files on User Messages */}
                      {isUser && msg.attachments && msg.attachments.length > 0 && (
                        <div style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '6px',
                          marginBottom: '6px',
                          justifyContent: 'flex-end'
                        }}>
                          {msg.attachments.map((att, ai) => (
                            <div key={ai}>
                              {att.type === 'image' ? (
                                <ChatAttachmentImage att={att} />
                              ) : (
                                <span style={{
                                  fontSize: '11px',
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border-subtle)',
                                  color: 'var(--text-muted)'
                                }}>
                                  📄 {att.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Messages Feed */}
                {activeSession && activeSession.messages.length > 0 && (
                  <div style={{
                    width: '100%',
                    maxWidth: (chatMode === 'fiesta' || activeSession.messages.some((m) => m.isMultiModel)) ? '1280px' : '760px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '24px',
                    transition: 'max-width 0.2s ease'
                  }}>
                    {activeSession.messages.map((msg, idx) => {
                      const isUser = msg.role === 'user';
                      const isAssistant = msg.role === 'assistant';
                      const prevUserMsg = idx > 0 ? activeSession.messages[idx - 1] : null;
                      const pairedPrompt = prevUserMsg?.role === 'user' ? (prevUserMsg.rawText || prevUserMsg.content || '') : '';

                      return (
                        <div
                          key={msg.id || idx}
                          style={{
                            display: 'flex',
                            gap: '12px',
                            alignItems: 'flex-start',
                            width: '100%',
                            justifyContent: isUser ? 'flex-end' : 'flex-start'
                          }}
                        >
                          {/* Official Bang AI Brand Avatar */}
                          {isAssistant && (
                            <BangAILogo
                              size={30}
                              circle
                              title={msg.isMultiModel ? 'Bang AI Model Arena' : 'Bang AI 5.0'}
                              style={{ marginTop: '2px' }}
                            />
                          )}

                          {/* Message Bubble Container */}
                          <div style={{
                            maxWidth: isUser ? '85%' : '100%',
                            flex: isAssistant ? 1 : undefined,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: isUser ? 'flex-end' : 'flex-start',
                            width: isAssistant ? '100%' : undefined
                          }}>
                            {/* Attached Images & Files on User Messages */}
                            {isUser && msg.attachments && msg.attachments.length > 0 && (
                              <div style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '6px',
                                marginBottom: '6px',
                                justifyContent: 'flex-end'
                              }}>
                                {msg.attachments.map((att, ai) => (
                                  <div key={ai}>
                                    {att.type === 'image' ? (
                                      <img
                                        src={att.data}
                                        alt={att.name}
                                        style={{
                                          maxWidth: '180px',
                                          maxHeight: '120px',
                                          borderRadius: '8px',
                                          objectFit: 'cover',
                                          border: '1px solid var(--border-subtle)'
                                        }}
                                      />
                                    ) : (
                                      <span style={{
                                        fontSize: '11px',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        background: 'var(--bg-card)',
                                        border: '1px solid var(--border-subtle)',
                                        color: 'var(--text-muted)'
                                      }}>
                                        📄 {att.name}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Subtle Minimal Model Caption */}
                            {isAssistant && (msg.routing?.isAuto || msg.routing?.latencyMs) && (
                              <div style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '11px',
                                fontWeight: 600,
                                color: 'var(--text-muted)',
                                marginBottom: '6px'
                              }}>
                                <BangAIBoltIcon size={11} color="#ff4f00" />
                                <span>
                                  {msg.routing?.name || 'Bang AI 5.0'}
                                  {msg.routing?.latencyMs ? ` • ${(msg.routing.latencyMs / 1000).toFixed(1)}s` : ''}
                                  {msg.routing?.memoryFactsCount > 0 ? ` • Memory Active (${msg.routing.memoryFactsCount})` : ''}
                                </span>
                              </div>
                            )}

                            {/* Message Content Bubble / Multi-Model Arena (Supports 2 to 6 Models!) */}
                            {isAssistant && msg.isMultiModel ? (
                              <div style={{
                                width: '100%',
                                display: 'grid',
                                gridTemplateColumns: isMobile
                                  ? '1fr'
                                  : (((msg.fiestaModels || fiestaModels).length === 2 || (msg.fiestaModels || fiestaModels).length === 4)
                                    ? 'repeat(2, minmax(0, 1fr))'
                                    : 'repeat(3, minmax(0, 1fr))'),
                                gap: '12px',
                                marginTop: '4px'
                              }}>
                                {(msg.fiestaModels || fiestaModels).map((mKey, slotIdx) => {
                                  const mConfig = CHAT_MODELS.find((m) => m.key === mKey) || {
                                    name: mKey,
                                    badge: 'MODEL',
                                    badgeColor: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                    tag: 'AI Model'
                                  };
                                  const resp = msg.responses?.[mKey] || { content: '', isStreaming: false };
                                  const isWinner = msg.winnerKey === mKey;
                                  const respId = `${msg.id}-${mKey}`;

                                  return (
                                    <div
                                      key={mKey + '-' + slotIdx}
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        background: 'var(--bg-card)',
                                        border: `1.5px solid ${isWinner ? '#f59e0b' : 'var(--border-subtle)'}`,
                                        borderRadius: '16px',
                                        padding: '14px 16px',
                                        boxShadow: isWinner ? '0 0 24px rgba(245, 158, 11, 0.18)' : 'var(--shadow-card)',
                                        transition: 'all 0.2s ease',
                                        position: 'relative'
                                      }}
                                    >
                                      {/* Model Card Top Header */}
                                      <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        marginBottom: '10px',
                                        paddingBottom: '8px',
                                        borderBottom: '1px solid var(--border-subtle)'
                                      }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <span style={{
                                            width: '9px',
                                            height: '9px',
                                            borderRadius: '50%',
                                            background: mConfig.badgeColor,
                                            boxShadow: `0 0 8px rgba(99, 102, 241, 0.5)`
                                          }} />
                                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                              <span style={{ fontSize: '13px', fontWeight: 750, color: 'var(--text-primary)' }}>
                                                {mConfig.name}
                                              </span>
                                              <span style={{
                                                fontSize: '9px',
                                                fontWeight: 800,
                                                padding: '1px 5px',
                                                borderRadius: '3px',
                                                background: mConfig.badgeColor,
                                                color: '#fff'
                                              }}>
                                                {mConfig.badge}
                                              </span>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Thinking Accordion when real reasoning trace arrives */}
                                        {resp.reasoningContent && (
                                          <ThinkingAccordion
                                            duration={resp.thoughtDuration || '2s'}
                                            isThinking={resp.isThinking}
                                            thinkingTime={resp.thinkingTime}
                                            thoughtText={resp.reasoningContent}
                                          />
                                        )}

                                        {/* Web Search Sources */}
                                        {resp.webSearch && (
                                          <WebSearchSources
                                            webSearch={resp.webSearch}
                                            highlightedIndex={highlightedCitation}
                                          />
                                        )}

                                        {/* Main Response Content */}
                                        <div style={{ flex: 1, minHeight: '60px' }}>
                                          <ChatMessageContent
                                            content={resp.content}
                                            userPrompt={pairedPrompt}
                                            isStreaming={resp.isStreaming}
                                            webSearch={Boolean(resp.webSearch || webSearchEnabled)}
                                            reasoning={Boolean(resp.isThinking || reasoningEnabled)}
                                            toolEvents={resp.toolEvents || []}
                                            launchCards={resp.launchCards || []}
                                            compactSkeletonOnly={Boolean(resp.isThinking && resp.reasoningContent)}
                                            onCitationClick={(num) => setHighlightedCitation(num)}
                                            onOpenPreview={(art) => setActiveArtifact(art)}
                                          />
                                        </div>

                                        {/* Bottom Model Actions */}
                                        {!resp.isStreaming && resp.content && (
                                          <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            marginTop: '10px',
                                            paddingTop: '8px',
                                            borderTop: '1px solid var(--border-subtle)',
                                            flexWrap: 'wrap',
                                            gap: '6px'
                                          }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                              <button
                                                type="button"
                                                onClick={() => handleSelectWinner(msg.id, mKey)}
                                                style={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: '5px',
                                                  padding: '3px 8px',
                                                  borderRadius: '7px',
                                                  background: isWinner ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-input)',
                                                  border: `1px solid ${isWinner ? '#f59e0b' : 'var(--border-subtle)'}`,
                                                  color: isWinner ? '#f59e0b' : 'var(--text-muted)',
                                                  fontSize: '11px',
                                                  fontWeight: 750,
                                                  cursor: 'pointer',
                                                  transition: 'all 0.15s ease'
                                                }}
                                                title="Vote this response as best answer"
                                              >
                                                <Trophy size={12} fill={isWinner ? '#f59e0b' : 'none'} />
                                                <span>{isWinner ? 'Best Answer 🏆' : 'Vote Best'}</span>
                                              </button>
                                            </div>

                                            {/* Thinking Accordion when real reasoning trace arrives */}
                                            {resp.reasoningContent && (
                                              <ThinkingAccordion
                                                duration={resp.thoughtDuration || '2s'}
                                                isThinking={resp.isThinking}
                                                thinkingTime={resp.thinkingTime}
                                                thoughtText={resp.reasoningContent}
                                              />
                                            )}

                                            {/* Web Search Sources */}
                                            {resp.webSearch && (
                                              <WebSearchSources
                                                webSearch={resp.webSearch}
                                                highlightedIndex={highlightedCitation}
                                              />
                                            )}

                                            {/* Main Response Content */}
                                            <div style={{ flex: 1, minHeight: '60px' }}>
                                              <ChatMessageContent
                                                content={resp.content}
                                                userPrompt={pairedPrompt}
                                                isStreaming={resp.isStreaming}
                                                webSearch={Boolean(resp.webSearch || webSearchEnabled)}
                                                reasoning={Boolean(resp.isThinking || reasoningEnabled)}
                                                compactSkeletonOnly={Boolean(resp.isThinking && resp.reasoningContent)}
                                                onCitationClick={(num) => setHighlightedCitation(num)}
                                                onOpenPreview={(art) => setActiveArtifact(art)}
                                              />
                                            </div>

                                            {/* Bottom Model Actions */}
                                            {!resp.isStreaming && resp.content && (
                                              <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                marginTop: '10px',
                                                paddingTop: '8px',
                                                borderTop: '1px solid var(--border-subtle)',
                                                flexWrap: 'wrap',
                                                gap: '6px'
                                              }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleCopyMessage(respId, resp.content)}
                                                    style={{
                                                      background: 'transparent',
                                                      border: 'none',
                                                      color: copiedMessageId === respId ? '#10b981' : 'var(--text-muted)',
                                                      cursor: 'pointer',
                                                      padding: '3px',
                                                      borderRadius: '4px',
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      gap: '4px',
                                                      fontSize: '11px'
                                                    }}
                                                    title="Copy response"
                                                  >
                                                    {copiedMessageId === respId ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                                                  </button>

                                                  <button
                                                    type="button"
                                                    onClick={() => handleToggleSpeak(respId, resp.content)}
                                                    style={{
                                                      background: 'transparent',
                                                      border: 'none',
                                                      color: speakingMessageId === respId ? '#818cf8' : 'var(--text-muted)',
                                                      cursor: 'pointer',
                                                      padding: '3px',
                                                      borderRadius: '4px',
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      gap: '4px',
                                                      fontSize: '11px'
                                                    }}
                                                    title={speakingMessageId === respId ? 'Stop reading' : 'Read aloud'}
                                                  >
                                                    {speakingMessageId === respId ? <VolumeX size={12} /> : <Volume2 size={12} />}
                                                  </button>
                                                </div>

                                                <button
                                                  type="button"
                                                  onClick={() => handleConvertToVideo(resp.content)}
                                                  style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    padding: '3px 8px',
                                                    borderRadius: '6px',
                                                    background: 'rgba(255, 79, 0, 0.08)',
                                                    border: '1px solid rgba(255, 79, 0, 0.22)',
                                                    color: 'var(--accent-primary)',
                                                    fontSize: '11px',
                                                    fontWeight: 650,
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s ease'
                                                  }}
                                                  title="Send to Bang AI Video Studio"
                                                >
                                                  <Film size={11} />
                                                  <span>To Studio</span>
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        );
                              })}
                                      </div>
                                      ) : (
                                      <>
                                        <div style={{
                                          padding: isUser ? '10px 16px' : '0',
                                          borderRadius: isUser ? '20px' : '0',
                                          background: isUser ? 'var(--bg-input)' : 'transparent',
                                          color: 'var(--text-primary)',
                                          border: isUser ? '1px solid var(--border-subtle)' : 'none',
                                          width: '100%'
                                        }}>
                                          {/* Thinking Accordion when reasoning trace exists */}
                                          {isAssistant && msg.reasoningContent && (
                                            <ThinkingAccordion
                                              duration={msg.thoughtDuration || "3s"}
                                              isThinking={msg.isThinking}
                                              thinkingTime={msg.thinkingTime}
                                              thoughtText={msg.reasoningContent}
                                            />
                                          )}

                                          {/* Web Search Sources Cards */}
                                          {isAssistant && msg.webSearch && (
                                            <WebSearchSources
                                              webSearch={msg.webSearch}
                                              highlightedIndex={highlightedCitation}
                                            />
                                          )}

                                          {/* Main Body */}
                                          {isUser ? (
                                            editingMsgIdx === idx ? (
                                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 'min(420px, 72vw)' }}>
                                                <textarea
                                                  rows={3}
                                                  value={editingMsgText}
                                                  onChange={(e) => setEditingMsgText(e.target.value)}
                                                  style={{
                                                    width: '100%',
                                                    padding: '8px 10px',
                                                    borderRadius: '10px',
                                                    background: 'var(--bg-card)',
                                                    border: '1px solid var(--accent-primary)',
                                                    color: 'var(--text-primary)',
                                                    fontSize: '14px',
                                                    fontFamily: 'inherit',
                                                    boxSizing: 'border-box'
                                                  }}
                                                />
                                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                                                  <button type="button" onClick={() => setEditingMsgIdx(null)} className="btn-outline" style={{ fontSize: '11px', padding: '4px 10px' }}>Cancel</button>
                                                  <button type="button" onClick={() => handleSaveEditUserMessage(idx)} className="btn-glow" style={{ fontSize: '11px', padding: '4px 12px' }}>Save & Resend</button>
                                                </div>
                                              </div>
                                            ) : (
                                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                                                <div style={{ fontSize: '15px', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                                                  {msg.rawText || msg.content}
                                                </div>
                                              </div>
                                            )
                                          ) : (
                                  <ChatMessageContent
                                    content={msg.content}
                                    userPrompt={pairedPrompt}
                                    isStreaming={msg.isStreaming}
                                    webSearch={Boolean(msg.webSearch || msg.webSearchRequested || (msg.isStreaming && webSearchEnabled))}
                                    reasoning={Boolean(msg.reasoning || msg.isThinking)}
                                    compactSkeletonOnly={Boolean(msg.isThinking && msg.reasoningContent)}
                                    onCitationClick={(num) => setHighlightedCitation(num)}
                                    onOpenPreview={(art) => setActiveArtifact(art)}
                                  />
                                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                                    <button type="button" onClick={() => setEditingMsgIdx(null)} className="btn-outline" style={{ fontSize: '11px', padding: '4px 10px' }}>Cancel</button>
                                    <button type="button" onClick={() => handleSaveEditUserMessage(idx)} className="btn-glow" style={{ fontSize: '11px', padding: '4px 12px' }}>Save & Resend</button>
                                  </div>
                                </div>
                                        ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                                          <div style={{ fontSize: '15px', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                                            {msg.rawText || msg.content}
                                          </div>
                                        </div>
                                        )
                                        ) : (
                                        <ChatMessageContent
                                          content={msg.content}
                                          userPrompt={pairedPrompt}
                                          isStreaming={msg.isStreaming}
                                          webSearch={Boolean(msg.webSearch || msg.webSearchRequested || (msg.isStreaming && webSearchEnabled))}
                                          reasoning={Boolean(msg.reasoning || msg.isThinking)}
                                          toolEvents={msg.toolEvents || []}
                                          launchCards={msg.launchCards || []}
                                          compactSkeletonOnly={Boolean(msg.isThinking && msg.reasoningContent)}
                                          onCitationClick={(num) => setHighlightedCitation(num)}
                                          onOpenPreview={(art) => setActiveArtifact(art)}
                                        />
                            )}
                                      </div>

                                      {/* Edit user prompt trigger */}
                                      {isUser && editingMsgIdx !== idx && !isLoading && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMsgIdx(idx);
                                            setEditingMsgText(msg.rawText || msg.content || '');
                                          }}
                                          style={{
                                            background: 'transparent',
                                            border: 'none',
                                            color: 'var(--text-muted)',
                                            fontSize: '11px',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            cursor: 'pointer',
                                            marginTop: '4px',
                                            opacity: 0.75
                                          }}
                                          title="Edit message & resend"
                                        >
                                          <Edit2 size={11} />
                                          <span>Edit</span>
                                        </button>
                                      )}

                                      {/* Assistant Action Buttons Toolbar */}
                                      {isAssistant && !msg.isStreaming && msg.content && (
                                        <div style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          marginTop: '8px'
                                        }}>
                                          {/* Copy Message */}
                                          <button
                                            type="button"
                                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                                            style={{
                                              background: 'transparent',
                                              border: 'none',
                                              color: copiedMessageId === msg.id ? '#10b981' : 'var(--text-muted)',
                                              cursor: 'pointer',
                                              padding: '4px',
                                              borderRadius: '4px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '4px',
                                              fontSize: '11px'
                                            }}
                                            title="Copy response"
                                          >
                                            {copiedMessageId === msg.id ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                                            {copiedMessageId === msg.id && <span>Copied</span>}
                                          </button>

                                          {/* Read Aloud */}
                                          <button
                                            type="button"
                                            onClick={() => handleToggleSpeak(msg.id, msg.content)}
                                            style={{
                                              background: 'transparent',
                                              border: 'none',
                                              color: speakingMessageId === msg.id ? '#818cf8' : 'var(--text-muted)',
                                              cursor: 'pointer',
                                              padding: '4px',
                                              borderRadius: '4px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '4px',
                                              fontSize: '11px'
                                            }}
                                            title={speakingMessageId === msg.id ? 'Stop reading' : 'Read aloud'}
                                          >
                                            {speakingMessageId === msg.id ? <VolumeX size={13} /> : <Volume2 size={13} />}
                                          </button>

                                          {/* Regenerate & Try Different Model */}
                                          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                            <button
                                              type="button"
                                              onClick={() => handleRegenerate(idx)}
                                              style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: 'var(--text-muted)',
                                                cursor: 'pointer',
                                                padding: '4px',
                                                borderRadius: '4px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '3px',
                                                fontSize: '11px'
                                              }}
                                              title="Regenerate response"
                                            >
                                              <RotateCcw size={13} />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setRetryMenuMsgIdx(retryMenuMsgIdx === idx ? null : idx)}
                                              style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: 'var(--text-muted)',
                                                cursor: 'pointer',
                                                padding: '2px 4px',
                                                borderRadius: '4px',
                                                fontSize: '10.5px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '2px'
                                              }}
                                              title="Switch model & retry"
                                            >
                                              <ChevronDown size={11} />
                                            </button>
                                            {retryMenuMsgIdx === idx && (
                                              <div style={{
                                                position: 'absolute',
                                                bottom: '100%',
                                                left: 0,
                                                marginBottom: '6px',
                                                width: '210px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-medium)',
                                                borderRadius: '12px',
                                                boxShadow: 'var(--shadow-card)',
                                                padding: '5px',
                                                zIndex: 300
                                              }}>
                                                <div style={{ fontSize: '10px', fontWeight: 750, color: 'var(--text-muted)', padding: '4px 8px', textTransform: 'uppercase' }}>
                                                  Retry with model
                                                </div>
                                                {chatModels.map(cm => (
                                                  <button
                                                    key={cm.key}
                                                    type="button"
                                                    onClick={() => handleRegenerate(idx, cm.key)}
                                                    style={{
                                                      width: '100%',
                                                      textAlign: 'left',
                                                      padding: '6px 8px',
                                                      borderRadius: '8px',
                                                      border: 'none',
                                                      background: 'transparent',
                                                      color: 'var(--text-primary)',
                                                      fontSize: '12px',
                                                      cursor: 'pointer',
                                                      display: 'flex',
                                                      justifyContent: 'space-between',
                                                      alignItems: 'center'
                                                    }}
                                                  >
                                                    <span>{cm.shortName || cm.name}</span>
                                                    <span style={{ fontSize: '9px', fontWeight: 800, color: '#818cf8' }}>{cm.badge}</span>
                                                  </button>
                                                ))}
                                              </div>
                                            )}
                                          </div>

                                          {/* Feedback Thumbs Up / Down */}
                                          <button
                                            type="button"
                                            onClick={() => handleFeedback(msg.id, 'like')}
                                            className="chat-action-btn"
                                            style={{
                                              color: feedbackMap[msg.id] === 'like' ? '#10b981' : 'var(--text-muted)'
                                            }}
                                            title="Helpful response"
                                          >
                                            <ThumbsUp size={13} fill={feedbackMap[msg.id] === 'like' ? '#10b981' : 'none'} />
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => handleFeedback(msg.id, 'dislike')}
                                            className="chat-action-btn"
                                            style={{
                                              color: feedbackMap[msg.id] === 'dislike' ? '#ef4444' : 'var(--text-muted)'
                                            }}
                                            title="Needs improvement"
                                          >
                                            <ThumbsDown size={13} fill={feedbackMap[msg.id] === 'dislike' ? '#ef4444' : 'none'} />
                                          </button>

                                          {/* Export as PDF / PPTX Slides / Word */}
                                          <div style={{ position: 'relative' }}>
                                            <button
                                              type="button"
                                              onClick={() => setExportMenuMsgIdx(exportMenuMsgIdx === idx ? null : idx)}
                                              style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 8px',
                                                borderRadius: '7px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-subtle)',
                                                color: 'var(--text-secondary)',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                cursor: 'pointer'
                                              }}
                                              title="Export response as PDF, PowerPoint, or Word"
                                            >
                                              <Download size={11} />
                                              <span>Export</span>
                                            </button>
                                            {exportMenuMsgIdx === idx && (
                                              <div style={{
                                                position: 'absolute',
                                                bottom: '100%',
                                                left: 0,
                                                marginBottom: '6px',
                                                width: '175px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-medium)',
                                                borderRadius: '10px',
                                                boxShadow: 'var(--shadow-card)',
                                                padding: '4px',
                                                zIndex: 310
                                              }}>
                                                <button
                                                  type="button"
                                                  onClick={async () => {
                                                    setExportMenuMsgIdx(null);
                                                    await exportToPdf({ title: pairedPrompt || activeSession.title || 'Bang AI Report', content: msg.content });
                                                    setToastMessage('PDF exported cleanly!');
                                                    setTimeout(() => setToastMessage(null), 2200);
                                                  }}
                                                  style={{ width: '100%', textAlign: 'left', padding: '6px 9px', borderRadius: '7px', border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '12px', cursor: 'pointer' }}
                                                >
                                                  Download PDF (.pdf)
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={async () => {
                                                    setExportMenuMsgIdx(null);
                                                    await exportToPptx({ title: pairedPrompt || activeSession.title || 'Bang AI Slides', content: msg.content });
                                                    setToastMessage('PowerPoint (.pptx) downloaded!');
                                                    setTimeout(() => setToastMessage(null), 2200);
                                                  }}
                                                  style={{ width: '100%', textAlign: 'left', padding: '6px 9px', borderRadius: '7px', border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '12px', cursor: 'pointer' }}
                                                >
                                                  Export Slides (.pptx)
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setExportMenuMsgIdx(null);
                                                    exportToWordDoc({ title: pairedPrompt || activeSession.title || 'Bang AI Document', content: msg.content });
                                                    setToastMessage('Word doc (.doc) downloaded!');
                                                    setTimeout(() => setToastMessage(null), 2200);
                                                  }}
                                                  style={{ width: '100%', textAlign: 'left', padding: '6px 9px', borderRadius: '7px', border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '12px', cursor: 'pointer' }}
                                                >
                                                  Export Word (.doc)
                                                </button>
                                              </div>
                                            )}
                                          </div>

                                          {/* Send to Video Studio */}
                                          <button
                                            type="button"
                                            onClick={() => handleConvertToVideo(msg.content)}
                                            style={{
                                              marginLeft: '8px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '6px',
                                              padding: '4px 10px',
                                              borderRadius: '8px',
                                              background: 'rgba(255, 79, 0, 0.1)',
                                              border: '1px solid rgba(255, 79, 0, 0.28)',
                                              color: 'var(--accent-primary)',
                                              fontSize: '11.5px',
                                              fontWeight: 700,
                                              cursor: 'pointer',
                                              transition: 'all 0.15s ease'
                                            }}
                                            title="Send this screenplay to Bang AI Studio to produce the video"
                                          >
                                            <Film size={12} />
                                            <span>Send to Video Studio</span>
                                            <ArrowRight size={11} />
                                          </button>
                                        </div>
                                      )}

                                      {/* Interactive Follow-Up Suggestion Chips */}
                                      {isAssistant && !msg.isStreaming && Array.isArray(msg.followups) && msg.followups.length > 0 && idx === activeSession.messages.length - 1 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                                          {msg.followups.map((q, qi) => (
                                            <button
                                              key={qi}
                                              type="button"
                                              disabled={isLoading}
                                              onClick={() => handleSendMessage({
                                                text: q,
                                                attachments: [],
                                                webSearch: webSearchEnabled,
                                                reasoning: reasoningEnabled
                                              })}
                                              style={{
                                                padding: '6px 12px',
                                                borderRadius: '99px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-subtle)',
                                                color: 'var(--text-secondary)',
                                                fontSize: '12px',
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                transition: 'all 0.15s ease'
                                              }}
                                            >
                                              <BangAIBoltIcon size={11} color="#ff4f00" />
                                              <span>{q}</span>
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </>
                                  )
                                }
                        </div>

                        {/* User Avatar */}
                            {isUser && (
                              <div style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                fontSize: '11px',
                                fontWeight: 700,
                                color: 'var(--text-primary)'
                              }}>
                                {(user?.name || user?.email || 'U')[0].toUpperCase()}
                              </div>
                            )}
                          </div>
                          );
                  })}

                          {/* Generating / Thinking skeleton wave */}
                          <div ref={messagesEndRef} />
                        </div>
                      )
                    }
            </div>

            {/* Floating Bottom Prompt Bar (anchored to Chat Column so Preview Drawer never overlaps) */}
                <div style={{
                  position: 'absolute',
                  bottom: '0',
                  left: '0',
                  right: '0',
                  paddingBottom: '16px',
                  background: 'linear-gradient(to top, var(--bg-app) 70%, transparent 100%)',
                  zIndex: 40
                }}>
                  <ChatPromptBar
                    theme={theme}
                    user={user}
                    models={chatModels}
                    selectedModelKey={selectedModelKey}
                    chatMode={chatMode}
                    fiestaModels={fiestaModels}
                    onSelectModelKey={(key) => {
                      setSelectedModelKey(key);
                      try {
                        localStorage.setItem('bangai_chat_model', key);
                      } catch (e) { }
                    }}
                    onSendMessage={handleSendMessage}
                    onStopGeneration={handleStopGeneration}
                    isLoading={isLoading}
                    webSearchEnabled={webSearchEnabled}
                    onToggleWebSearch={() => setWebSearchEnabled(!webSearchEnabled)}
                    reasoningEnabled={reasoningEnabled}
                    onToggleReasoning={handleToggleReasoning}
                    thinkingLevel={thinkingLevel}
                    onSelectThinkingLevel={handleSelectThinkingLevel}
                    thinkingConfig={thinkingConfig}
                    memoryEnabled={memoryEnabled}
                    memoryFactsCount={memoryFactsCount}
                    onOpenMemory={() => setMemoryModalOpen(true)}
                    onSelectQuickAction={(type) => {
                      if (type === 'hook') {
                        handleSendMessage({
                          text: 'Generate 5 high-retention 3-second opening hooks for multi-platform videos (YouTube Shorts, Instagram Reels, and TikTok).',
                          attachments: [],
                          webSearch: webSearchEnabled,
                          reasoning: reasoningEnabled
                        });
                      } else if (type === 'script') {
                        handleSendMessage({
                          text: 'Write a high-retention 5-scene viral video screenplay with scene timings, visual camera direction, and narrative pacing across 9:16 and 16:9 formats.',
                          attachments: [],
                          webSearch: webSearchEnabled,
                          reasoning: reasoningEnabled
                        });
                      }
                    }}
                  />
                </div>
              </div>
              {activeArtifact && (
                <ArtifactPreviewDrawer
                  artifact={activeArtifact}
                  onClose={() => setActiveArtifact(null)}
                />
              )}
            </div>
          </main>

          <MemoryModal
            isOpen={memoryModalOpen}
            onClose={() => setMemoryModalOpen(false)}
            onMemoryChanged={refreshMemoryCount}
          />

          <GlobalActivityDrawer
            isOpen={activityDrawerOpen}
            onClose={() => setActivityDrawerOpen(false)}
            onNavigate={onNavigate}
            localChatSessions={sessions}
          />
        </div>
        );
}
