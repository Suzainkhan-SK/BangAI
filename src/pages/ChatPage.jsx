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
  Columns
} from 'lucide-react';
import ChatPromptBar from '../components/Chat/ChatPromptBar';
import ChatMessageContent from '../components/Chat/ChatMessageContent';
import WebSearchSources from '../components/Chat/WebSearchSources';
import ThinkingAccordion from '../components/Chat/ThinkingAccordion';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken, updateStoredUserBilling } from '../utils/authClient';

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
  } catch (e) {}
  return [];
}

function saveSessions(sessions, uid) {
  if (typeof window === 'undefined') return;
  try {
    const key = getStorageKey(uid);
    localStorage.setItem(key, JSON.stringify(sessions));
  } catch (e) {}
}

// Curated Top Free Models with Bang AI 4.5 Series Minimalist Branding
export const CHAT_MODELS = [
  {
    key: 'bang-ai-auto',
    name: 'Bang AI 4.5 Auto',
    tag: 'Auto • Smart Router',
    badge: 'AUTO',
    badgeColor: 'linear-gradient(135deg, #10b981, #06b6d4)',
    desc: 'Smart router picks the best model dynamically for your prompt.'
  },
  {
    key: 'bang-ai-ultra',
    name: 'Bang AI 4.5 Ultra',
    tag: '1M Context • 65K Output',
    badge: '1M TOKENS',
    badgeColor: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
    desc: 'Flagship powerhouse with 1M context, 65K max output, vision, and full coding mastery.'
  },
  {
    key: 'bang-ai-thinking',
    name: 'Bang AI 4.5 Thinking',
    tag: 'Deep Reasoning • Logic',
    badge: 'REASONING',
    badgeColor: 'linear-gradient(135deg, #a855f7, #ec4899)',
    desc: 'Solves complex logic, multi-step math, deep architectures, and deep thinking effort.'
  },
  {
    key: 'bang-ai-search',
    name: 'Bang AI 4.5 Search',
    tag: 'Web Search • Live Citations',
    badge: 'LIVE WEB',
    badgeColor: 'linear-gradient(135deg, #0284c7, #38bdf8)',
    desc: 'Real-time web browsing, latest news citations, and viral market analysis.'
  },
  {
    key: 'bang-ai-flash',
    name: 'Bang AI 4.5 Flash',
    tag: 'Fastest • Low Latency',
    badge: 'FASTEST',
    badgeColor: 'linear-gradient(135deg, #f59e0b, #ef4444)',
    desc: 'Sub-second speed for quick drafting, rapid brainstorming, and instant answers.'
  },
  {
    key: 'bang-ai-coder',
    name: 'Bang AI 4.5 Coder',
    tag: 'Code & Full Apps',
    badge: 'CODER',
    badgeColor: 'linear-gradient(135deg, #059669, #10b981)',
    desc: 'Specialized for complete software apps, portfolio websites, automation, and scripts.'
  },
  {
    key: 'bang-ai-vision',
    name: 'Bang AI 4.5 Vision',
    tag: 'Vision • Image Analysis',
    badge: 'VISION',
    badgeColor: 'linear-gradient(135deg, #3b82f6, #6366f1)',
    desc: 'Multimodal visual analysis for images, diagrams, thumbnails, and screenshots.'
  }
];

const STARTER_PROMPTS = [
  {
    icon: '🎬',
    title: 'Multi-Platform Video Screenplay',
    desc: '5-scene high-retention script with visual camera cues & voiceover pacing for YouTube, Reels & TikTok',
    prompt: 'Write a high-retention 5-scene viral video screenplay about the mystery of the Bermuda Triangle with scene timings, visual camera direction, and narrative pacing across 9:16 and 16:9 formats.',
    webSearch: false
  },
  {
    icon: '💻',
    title: 'Interactive Web Dashboard',
    desc: 'Complete, modern, responsive web application in HTML, CSS & JavaScript with charts and filters',
    prompt: 'Build me a complete, modern, and beautiful developer analytics dashboard in HTML, CSS, and Vanilla JavaScript with a sleek dark mode and interactive live charts.',
    webSearch: false
  },
  {
    icon: '🌐',
    title: 'Live Web Trend Intelligence',
    desc: 'Real-time search for trending content formats, algorithm shifts & live web citations',
    prompt: 'Search the live web and summarize the fastest-growing viral video trends and algorithmic patterns happening across YouTube, Instagram Reels, and TikTok right now.',
    webSearch: true
  },
  {
    icon: '🧠',
    title: 'Deep Reasoning & Architecture',
    desc: 'Tackle a complex technical architecture, algorithm, or multi-step logic problem with deep reasoning',
    prompt: 'Solve this riddle with high reasoning effort: A farmer has 17 sheep, and all but 9 die. How many are left? Think step by step.',
    webSearch: false,
    reasoning: true
  }
];

export default function ChatPage({ user, theme, onToggleTheme, onNavigate }) {
  const uid = user?.id || user?._id || user?.userId || '';
  const [sessions, setSessions] = useState(() => getStoredSessions(uid));
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [reasoningEnabled, setReasoningEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [highlightedCitation, setHighlightedCitation] = useState(null);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [toastMessage, setToastMessage] = useState(null);

  // Chat Mode: 'single' | 'fiesta' (Multi-model arena)
  const [chatMode, setChatMode] = useState(() => {
    try {
      return localStorage.getItem('bangai_chat_mode') || 'single';
    } catch (e) {
      return 'single';
    }
  });

  // Arena comparison models (default to 4.5 Ultra vs 4.5 Thinking)
  const [fiestaModels, setFiestaModels] = useState(() => {
    try {
      const raw = localStorage.getItem('bangai_fiesta_models');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 2) return parsed;
      }
    } catch (e) {}
    return ['bang-ai-ultra', 'bang-ai-thinking'];
  });

  const [fiestaDropdownSlot, setFiestaDropdownSlot] = useState(null); // null | 0 | 1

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

  // Read initial session from URL hash if present
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const match = hash.match(/#\/chat\/(chat-[a-zA-Z0-9-]+)/);
      if (match && match[1]) {
        setActiveSessionId(match[1]);
      }
    }
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // On user change, re-read user-specific stored sessions
  useEffect(() => {
    setSessions(getStoredSessions(uid));
  }, [uid]);

  // Sync remote chat sessions from MongoDB Atlas
  useEffect(() => {
    const token = getAuthToken();
    if (!token || !uid) return;

    let isMounted = true;
    fetch('/.netlify/functions/chat?action=sessions', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data && Array.isArray(data.sessions) && data.sessions.length > 0) {
          setSessions((prev) => {
            const remoteMap = new Map(data.sessions.map((s) => [s.id, s]));
            const merged = [...data.sessions];
            for (const local of prev) {
              if (!remoteMap.has(local.id)) {
                merged.push(local);
              }
            }
            saveSessions(merged, uid);
            return merged;
          });
        }
      })
      .catch((err) => console.warn('[ChatPage] Remote sessions fetch error:', err.message));

    return () => {
      isMounted = false;
    };
  }, [uid]);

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
    return CHAT_MODELS.find((m) => m.key === selectedModelKey) || CHAT_MODELS[0];
  }, [selectedModelKey]);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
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
    } catch (e) {}
    setModelDropdownOpen(false);
  };

  const handleUpdateFiestaModel = (slotIdx, newKey) => {
    try { audioEngine.playSfx('click'); } catch (e) {}
    const updated = [...fiestaModels];
    updated[slotIdx] = newKey;
    setFiestaModels(updated);
    try {
      localStorage.setItem('bangai_fiesta_models', JSON.stringify(updated));
    } catch (e) {}
    setFiestaDropdownSlot(null);
  };

  const handleSelectWinner = (msgId, modelKey) => {
    try { audioEngine.playSfx('boom'); } catch (e) {}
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
    try { audioEngine.playSfx('click'); } catch (e) {}
    setActiveSessionId(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname + '#/chat');
    }
    if (isMobile) setSidebarOpen(false);
  };

  const handleSelectSession = (id) => {
    try { audioEngine.playSfx('click'); } catch (e) {}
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
    try { audioEngine.playSfx('click'); } catch (err) {}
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
      }).catch(() => {});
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
      if (renamedSession && uid) {
        const token = getAuthToken();
        if (token) {
          fetch('/.netlify/functions/chat?action=sessions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ session: renamedSession })
          }).catch(() => {});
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
    token,
    turnId,
    fiestaModelsCount = 2
  }) => {
    const startTime = Date.now();
    let streamSucceeded = false;
    let fullText = '';
    let routingMeta = null;
    let actualReasoning = '';

    const requestPayload = {
      mode: 'CHAT',
      modelKey,
      message: combinedPrompt,
      messages: historyPayload,
      images: imageAttachments.map((img) => img.data),
      webSearch: !!webSearch,
      reasoning: !!reasoning,
      threadId: currentId,
      fiesta: true,
      fiestaModelsCount,
      turnId
    };

    try {
      // 1. Try real-time Edge SSE streaming (/api/chat)
      try {
        const streamRes = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(requestPayload)
        });

        if (!streamRes.ok && [401, 402, 403, 429].includes(streamRes.status)) {
          const errData = await streamRes.json().catch(() => ({}));
          const quotaErr = new Error(errData.message || errData.error || `Request blocked (HTTP ${streamRes.status})`);
          quotaErr.isAuthOrBillingBlock = true;
          throw quotaErr;
        }

        if (streamRes.ok && streamRes.body) {
          const routingHeader = streamRes.headers.get('x-bangai-routing');
          if (routingHeader) {
            try { routingMeta = JSON.parse(decodeURIComponent(routingHeader)); } catch (e) {}
          }
          const billingHeader = streamRes.headers.get('x-bangai-billing');
          if (billingHeader) {
            try { updateStoredUserBilling(JSON.parse(decodeURIComponent(billingHeader))); } catch (e) {}
          }

          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let firstChunkArrived = false;

          while (true) {
            if (stopStreamingRef.current) {
              await reader.cancel();
              break;
            }

            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || trimmed.startsWith(':')) continue;
              if (trimmed === 'data: [DONE]') continue;

              if (trimmed.startsWith('data: ')) {
                try {
                  const json = JSON.parse(trimmed.slice(6));
                  const delta = json.choices?.[0]?.delta?.content || '';
                  const reasoningDelta = json.choices?.[0]?.delta?.reasoning_content || '';
                  if (reasoningDelta) actualReasoning += reasoningDelta;

                  if (delta) {
                    fullText += delta;
                    if (!firstChunkArrived) {
                      firstChunkArrived = true;
                      streamSucceeded = true;
                    }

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
                                          content: fullText,
                                          isStreaming: true,
                                          isThinking: false,
                                          routing: routingMeta,
                                          reasoningContent: actualReasoning
                                        }
                                      }
                                    }
                                  : m
                              )
                            }
                          : s
                      )
                    );
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }
                } catch (e) {}
              }
            }
          }

          if (streamSucceeded) {
            const totalThoughtSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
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
                                  isStreaming: false,
                                  isThinking: false,
                                  thoughtDuration: `${totalThoughtSec}s`,
                                  reasoningContent: actualReasoning || m.responses[modelKey].reasoningContent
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
        }
      } catch (streamErr) {
        if (streamErr?.isAuthOrBillingBlock) throw streamErr;
        console.warn(`[Fiesta ${modelKey}] Edge streaming unavailable, falling back:`, streamErr);
      }

      // 2. Fallback to standard Netlify function if streaming did not start
      if (!streamSucceeded) {
        const res = await fetch('/.netlify/functions/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(requestPayload)
        });

        const rawText = await res.text();
        let data;
        try {
          data = JSON.parse(rawText);
        } catch (jsonErr) {
          throw new Error(`Server returned HTTP ${res.status}`);
        }

        if (data?.billing) {
          updateStoredUserBilling(data.billing);
        }

        if (!res.ok || data.error) {
          throw new Error(data.message || data.error || `Server responded with ${res.status}`);
        }

        const totalThoughtSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        fullText = data.message || 'No response returned.';
        actualReasoning = data.reasoningContent || '';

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
                              content: fullText,
                              isStreaming: false,
                              isThinking: false,
                              thoughtDuration: `${totalThoughtSec}s`,
                              reasoningContent: actualReasoning,
                              webSearch: data.webSearch || null,
                              routing: data.routing || null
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
  const handleSendMessage = async ({ text, attachments = [], webSearch, reasoning }) => {
    let currentId = activeSessionId;
    let targetSession = sessions.find((s) => s.id === currentId);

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
    const startTime = Date.now();
    const token = getAuthToken();
    const turnId = `ct_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // Build conversation history for API payload with full multi-turn vision memory
    const historyPayload = [
      ...(targetSession.messages || []).map((m) => {
        if (m.role === 'user' && m.attachments && m.attachments.some((a) => a.type === 'image')) {
          const priorImgs = m.attachments.filter((a) => a.type === 'image');
          return {
            role: 'user',
            content: [
              { type: 'text', text: m.content || 'Analyze this image.' },
              ...priorImgs.map((img) => ({
                type: 'image_url',
                image_url: { url: img.data }
              }))
            ]
          };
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

      const streamPromises = activeModels.map((mKey) =>
        streamSingleFiestaModel({
          currentId,
          assistantMsgId,
          modelKey: mKey,
          combinedPrompt,
          historyPayload,
          imageAttachments,
          webSearch,
          reasoning,
          token,
          turnId,
          fiestaModelsCount: activeModels.length
        })
      );

      await Promise.allSettled(streamPromises);
      setIsLoading(false);
      stopStreamingRef.current = false;
      try { audioEngine.playSfx('boom'); } catch (e) {}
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
              title: s.messages.length === 0 ? ((text || combinedPrompt).substring(0, 35) || 'New conversation') : s.title,
              updatedAt: Date.now(),
              messages: [...s.messages, userMessage, assistantPlaceholder]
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
      let streamSucceeded = false;
      let fullText = '';
      let routingMeta = null;
      let actualReasoning = '';

      // Auto-route to vision if image attachment is present and auto mode selected
      const effectiveModelKey = (imageAttachments.length > 0 && selectedModelKey === 'bang-ai-auto')
        ? 'bang-ai-vision'
        : selectedModelKey;

      const requestPayload = {
        mode: 'CHAT',
        modelKey: effectiveModelKey,
        message: combinedPrompt,
        messages: historyPayload,
        images: imageAttachments.map((img) => img.data),
        webSearch: !!webSearch,
        reasoning: !!reasoning,
        threadId: currentId,
        fiesta: false,
        autoRouted: selectedModelKey === 'bang-ai-auto',
        turnId
      };

      // 1. Try real-time SSE streaming via Edge Function (/api/chat)
      try {
        const streamRes = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(requestPayload)
        });

        if (!streamRes.ok && [401, 402, 403, 429].includes(streamRes.status)) {
          const errData = await streamRes.json().catch(() => ({}));
          const quotaErr = new Error(errData.message || errData.error || `Request blocked (HTTP ${streamRes.status})`);
          quotaErr.isAuthOrBillingBlock = true;
          throw quotaErr;
        }

        if (streamRes.ok && streamRes.body) {
          const routingHeader = streamRes.headers.get('x-bangai-routing');
          if (routingHeader) {
            try { routingMeta = JSON.parse(decodeURIComponent(routingHeader)); } catch (e) {}
          }
          const billingHeader = streamRes.headers.get('x-bangai-billing');
          if (billingHeader) {
            try { updateStoredUserBilling(JSON.parse(decodeURIComponent(billingHeader))); } catch (e) {}
          }

          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let firstChunkArrived = false;

          while (true) {
            if (stopStreamingRef.current) {
              await reader.cancel();
              break;
            }

            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || trimmed.startsWith(':')) continue;
              if (trimmed === 'data: [DONE]') continue;

              if (trimmed.startsWith('data: ')) {
                try {
                  const json = JSON.parse(trimmed.slice(6));
                  const delta = json.choices?.[0]?.delta?.content || '';
                  const reasoningDelta = json.choices?.[0]?.delta?.reasoning_content || '';
                  if (reasoningDelta) actualReasoning += reasoningDelta;

                  if (delta) {
                    fullText += delta;
                    if (!firstChunkArrived) {
                      firstChunkArrived = true;
                      streamSucceeded = true;
                      if (thinkingInterval) clearInterval(thinkingInterval);
                      const totalThoughtSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
                      setSessions((prev) =>
                        prev.map((s) =>
                          s.id === currentId
                            ? {
                                ...s,
                                messages: s.messages.map((m) =>
                                  m.id === assistantMsgId
                                    ? {
                                        ...m,
                                        isThinking: false,
                                        thoughtDuration: `${totalThoughtSec}s`,
                                        routing: routingMeta
                                      }
                                    : m
                                )
                              }
                            : s
                        )
                      );
                    }

                    // Live real-time token injection
                    setSessions((prev) =>
                      prev.map((s) =>
                        s.id === currentId
                          ? {
                              ...s,
                              messages: s.messages.map((m) =>
                                m.id === assistantMsgId
                                  ? { ...m, content: fullText, isStreaming: true }
                                  : m
                              )
                            }
                          : s
                      )
                    );
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }
                } catch (e) {}
              }
            }
          }

          if (streamSucceeded) {
            setSessions((prev) =>
              prev.map((s) =>
                s.id === currentId
                  ? {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              isStreaming: false,
                              reasoningContent: actualReasoning || m.reasoningContent
                            }
                          : m
                      )
                    }
                  : s
              )
            );
          }
        }
      } catch (streamErr) {
        if (streamErr?.isAuthOrBillingBlock) throw streamErr;
        console.warn('[ChatPage] Edge SSE streaming unavailable, attempting fallback:', streamErr);
      }

      // 2. Fallback to standard Netlify function if streaming did not start
      if (!streamSucceeded) {
        const res = await fetch('/.netlify/functions/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(requestPayload)
        });

        const rawText = await res.text();
        if (thinkingInterval) clearInterval(thinkingInterval);

        let data;
        try {
          data = JSON.parse(rawText);
        } catch (jsonErr) {
          if (res.status === 504 || rawText.includes('Inactivity Timeout') || rawText.includes('504')) {
            throw new Error('Server request timed out. Please ensure Live Web Search is toggled OFF for heavy code generation, or switch to Bang AI 4.5 Flash.');
          }
          if (res.status === 502) {
            throw new Error('Connection gateway error (502). Please check network and retry.');
          }
          throw new Error(`Server returned HTTP ${res.status}: ${rawText.slice(0, 90)}`);
        }

        if (data?.billing) {
          updateStoredUserBilling(data.billing);
        }

        if (!res.ok || data.error) {
          throw new Error(data.message || data.error || `Server responded with ${res.status}`);
        }

        const totalThoughtSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        fullText = data.message || 'No response returned.';
        actualReasoning = data.reasoningContent || '';

        // First update thinking status to complete and attach citations
        setSessions((prev) =>
          prev.map((s) =>
            s.id === currentId
              ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          isThinking: false,
                          thoughtDuration: `${totalThoughtSec}s`,
                          reasoningContent: actualReasoning,
                          webSearch: data.webSearch || null,
                          routing: data.routing || null
                        }
                      : m
                  )
                }
              : s
          )
        );

        // Real-time typewriter streaming animation (like ChatGPT)
        let currentIdx = 0;
        const totalChars = fullText.length;
        const chunkSize = totalChars > 2500 ? 16 : (totalChars > 800 ? 8 : 4);
        const delayMs = 16;

        await new Promise((resolve) => {
          const streamTimer = setInterval(() => {
            if (stopStreamingRef.current) {
              clearInterval(streamTimer);
              setSessions((prev) =>
                prev.map((s) =>
                  s.id === currentId
                    ? {
                        ...s,
                        messages: s.messages.map((m) =>
                          m.id === assistantMsgId ? { ...m, content: fullText, isStreaming: false } : m
                        )
                      }
                    : s
                )
              );
              resolve();
              return;
            }

            currentIdx = Math.min(totalChars, currentIdx + chunkSize);
            const nextSlice = fullText.slice(0, currentIdx);
            const isDone = currentIdx >= totalChars;

            setSessions((prev) =>
              prev.map((s) =>
                s.id === currentId
                  ? {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: nextSlice, isStreaming: !isDone } : m
                      )
                    }
                  : s
              )
            );

            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

            if (isDone) {
              clearInterval(streamTimer);
              resolve();
            }
          }, delayMs);
        });
      }

      try { audioEngine.playSfx('boom'); } catch (e) {}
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
    try { audioEngine.playSfx('click'); } catch (e) {}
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

  const handleRegenerate = (msgIdx) => {
    if (!activeSession || isLoading) return;
    const historyUpToLastUser = [];
    for (let i = 0; i <= msgIdx; i++) {
      if (activeSession.messages[i]?.role === 'user') {
        historyUpToLastUser.push(activeSession.messages[i]);
      }
    }
    const lastUser = historyUpToLastUser[historyUpToLastUser.length - 1];
    if (lastUser) {
      handleSendMessage({
        text: lastUser.rawText || lastUser.content,
        attachments: lastUser.attachments || [],
        webSearch: webSearchEnabled,
        reasoning: reasoningEnabled
      });
    }
  };

  // Convert script to video in Bang AI Studio
  const handleConvertToVideo = (content) => {
    try { audioEngine.playSfx('click'); } catch (e) {}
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
    try { audioEngine.playSfx('click'); } catch (e) {}
    setToastMessage('Conversation transcript copied to clipboard!');
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Feedback thumbs up/down
  const handleFeedback = (msgId, type) => {
    try { audioEngine.playSfx('click'); } catch (e) {}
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
    const groups = { today: [], yesterday: [], last7Days: [], older: [] };

    filteredSessions.forEach((s) => {
      const diff = now - (s.updatedAt || s.createdAt || now);
      if (diff < oneDay) groups.today.push(s);
      else if (diff < 2 * oneDay) groups.yesterday.push(s);
      else if (diff < 7 * oneDay) groups.last7Days.push(s);
      else groups.older.push(s);
    });

    return [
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

      {/* ─── LEFT COLLAPSIBLE CHATGPT SIDEBAR ─── */}
      <aside style={{
        position: isMobile ? 'fixed' : 'relative',
        top: isMobile ? 'var(--nav-h, 58px)' : 'auto',
        left: 0,
        bottom: 0,
        width: sidebarOpen ? (isMobile ? 'min(290px, 86vw)' : '260px') : '0px',
        minWidth: sidebarOpen ? (isMobile ? 'min(290px, 86vw)' : '260px') : '0px',
        maxWidth: isMobile ? '86vw' : 'none',
        height: isMobile ? 'calc(100dvh - var(--nav-h, 58px))' : '100%',
        background: 'var(--bg-sidebar)',
        borderRight: sidebarOpen ? '1px solid var(--border-subtle)' : 'none',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1), min-width 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        overflow: 'hidden',
        zIndex: isMobile ? 250 : 100,
        boxShadow: isMobile && sidebarOpen ? '0 10px 40px rgba(0, 0, 0, 0.6)' : 'none'
      }}>
        {/* Sidebar Header & New Chat Button */}
        <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={handleNewChat}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: '10px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '13.5px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--bg-card)')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Plus size={16} />
                <span>New chat</span>
              </div>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>⌘K</span>
            </button>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              style={{
                marginLeft: '8px',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Close sidebar"
            >
              <PanelLeft size={16} />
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
            padding: '6px 8px'
          }}>
            <Search size={13} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--text-primary)',
                fontSize: '12px',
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
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px 14px 10px' }} className="thin-scroll">
          {groupedSessions.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
              No chat conversations yet.
            </div>
          ) : (
            groupedSessions.map((group) => (
              <div key={group.key} style={{ marginBottom: '16px' }}>
                <div style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  padding: '6px 8px 4px 8px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em'
                }}>
                  {group.title}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {group.items.map((s) => {
                    const isActive = s.id === activeSessionId;
                    const isEditing = editingId === s.id;

                    return (
                      <div
                        key={s.id}
                        onClick={() => handleSelectSession(s.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          background: isActive ? 'var(--bg-card-hover)' : 'transparent',
                          color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                          border: `1px solid ${isActive ? 'var(--border-medium)' : 'transparent'}`,
                          cursor: 'pointer',
                          fontSize: '13px',
                          transition: 'background 0.12s ease',
                          position: 'relative'
                        }}
                        onMouseEnter={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'var(--bg-card-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) e.currentTarget.style.background = 'transparent';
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
                              paddingRight: '6px'
                            }}>
                              {s.title || 'Untitled conversation'}
                            </div>

                            {isActive && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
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
                                  <Edit2 size={12} />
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
                                  <Trash2 size={12} />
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

        {/* Sidebar Footer */}
        <div style={{
          padding: '12px 14px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '12px',
          background: 'var(--bg-sidebar)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '11px',
              fontWeight: 800,
              color: '#fff'
            }}>
              {(user?.name || user?.email || 'B')[0].toUpperCase()}
            </div>
            <span style={{ fontWeight: 650, color: 'var(--text-primary)' }}>{user?.name || 'Creator'}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (confirm('Clear all conversation history?')) {
                setSessions([]);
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
            title="Clear all chats"
          >
            Clear
          </button>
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
                  } catch (e) {}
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

              <button
                type="button"
                onClick={() => {
                  setChatMode('fiesta');
                  try {
                    localStorage.setItem('bangai_chat_mode', 'fiesta');
                    audioEngine.playSfx('click');
                  } catch (e) {}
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
                    try { audioEngine.playSfx('click'); } catch (e) {}
                    setModelDropdownOpen(!modelDropdownOpen);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '5px 12px',
                    borderRadius: '10px',
                    background: modelDropdownOpen ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                    border: `1px solid ${modelDropdownOpen ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  title="Select Active Bang AI Model"
                >
                  <span style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: currentModelConfig.badgeColor,
                    boxShadow: '0 0 8px rgba(99, 102, 241, 0.45)'
                  }} />
                  <span>{currentModelConfig.name}</span>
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
                  <ChevronDown size={13} style={{ transform: modelDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease', opacity: 0.6 }} />
                </button>

                {/* Floating Model Popover in Header */}
                {modelDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: 0,
                      width: '300px',
                      maxHeight: '380px',
                      overflowY: 'auto',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-medium)',
                      borderRadius: '16px',
                      boxShadow: 'var(--shadow-card)',
                      padding: '6px',
                      zIndex: 250,
                      backdropFilter: 'blur(20px)'
                    }}
                    className="thin-scroll"
                  >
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
                    {CHAT_MODELS.map((m) => {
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
                )}
              </div>
            ) : (
              /* Fiesta Dual Model Picker */
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} ref={dropdownRef}>
                {/* Slot 0 Picker */}
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => {
                      try { audioEngine.playSfx('click'); } catch (e) {}
                      setFiestaDropdownSlot(fiestaDropdownSlot === 0 ? null : 0);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-card)',
                      border: `1px solid ${fiestaDropdownSlot === 0 ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                    title="Change Model 1"
                  >
                    <span style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: CHAT_MODELS.find((m) => m.key === fiestaModels[0])?.badgeColor || '#6366f1'
                    }} />
                    <span>{CHAT_MODELS.find((m) => m.key === fiestaModels[0])?.name || fiestaModels[0]}</span>
                    <ChevronDown size={12} />
                  </button>
                  {fiestaDropdownSlot === 0 && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
                      width: '260px',
                      maxHeight: '320px',
                      overflowY: 'auto',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-medium)',
                      borderRadius: '12px',
                      boxShadow: 'var(--shadow-card)',
                      padding: '5px',
                      zIndex: 250
                    }} className="thin-scroll">
                      {CHAT_MODELS.map((m) => (
                        <div
                          key={m.key}
                          onClick={() => handleUpdateFiestaModel(0, m.key)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 9px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            background: m.key === fiestaModels[0] ? 'var(--bg-input)' : 'transparent',
                            fontSize: '12px',
                            fontWeight: m.key === fiestaModels[0] ? 700 : 500
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: m.badgeColor }} />
                            <span>{m.name}</span>
                          </div>
                          <span style={{ fontSize: '9px', fontWeight: 800, padding: '1px 5px', borderRadius: '3px', background: m.badgeColor, color: '#fff' }}>{m.badge}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <span style={{
                  fontSize: '9.5px',
                  fontWeight: 850,
                  padding: '2px 5px',
                  borderRadius: '5px',
                  background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                  color: '#fff',
                  letterSpacing: '0.04em'
                }}>
                  VS
                </span>

                {/* Slot 1 Picker */}
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => {
                      try { audioEngine.playSfx('click'); } catch (e) {}
                      setFiestaDropdownSlot(fiestaDropdownSlot === 1 ? null : 1);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-card)',
                      border: `1px solid ${fiestaDropdownSlot === 1 ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                    title="Change Model 2"
                  >
                    <span style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: CHAT_MODELS.find((m) => m.key === fiestaModels[1])?.badgeColor || '#a855f7'
                    }} />
                    <span>{CHAT_MODELS.find((m) => m.key === fiestaModels[1])?.name || fiestaModels[1]}</span>
                    <ChevronDown size={12} />
                  </button>
                  {fiestaDropdownSlot === 1 && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
                      width: '260px',
                      maxHeight: '320px',
                      overflowY: 'auto',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-medium)',
                      borderRadius: '12px',
                      boxShadow: 'var(--shadow-card)',
                      padding: '5px',
                      zIndex: 250
                    }} className="thin-scroll">
                      {CHAT_MODELS.map((m) => (
                        <div
                          key={m.key}
                          onClick={() => handleUpdateFiestaModel(1, m.key)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 9px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            background: m.key === fiestaModels[1] ? 'var(--bg-input)' : 'transparent',
                            fontSize: '12px',
                            fontWeight: m.key === fiestaModels[1] ? 700 : 500
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: m.badgeColor }} />
                            <span>{m.name}</span>
                          </div>
                          <span style={{ fontSize: '9px', fontWeight: 800, padding: '1px 5px', borderRadius: '3px', background: m.badgeColor, color: '#fff' }}>{m.badge}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Conversation Title pill */}
            {activeSession && (
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                • {activeSession.title}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Quick Link to Video Studio */}
            <button
              type="button"
              onClick={() => {
                try { audioEngine.playSfx('click'); } catch (e) {}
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
                  try { audioEngine.playSfx('click'); } catch (e) {}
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
            <Sparkles size={14} color="var(--accent-primary)" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Message Feed / Conversation Container */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '20px 16px 140px 16px'
        }} className="thin-scroll">
          {/* Empty State / Welcome Screen */}
          {(!activeSession || activeSession.messages.length === 0) && (
            <div style={{
              width: '100%',
              maxWidth: '820px',
              margin: 'auto 0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '24px',
              position: 'relative',
              padding: '20px 0'
            }}>
              {/* Radial ambient glow */}
              <div className="chat-glow-aura" />

              {/* Glowing Icon */}
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{
                  width: '58px',
                  height: '58px',
                  borderRadius: '18px',
                  background: chatMode === 'fiesta'
                    ? 'linear-gradient(135deg, #f59e0b, #ef4444)'
                    : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: chatMode === 'fiesta'
                    ? '0 8px 30px rgba(245, 158, 11, 0.4)'
                    : '0 8px 30px rgba(99, 102, 241, 0.45)',
                  border: '1px solid rgba(255, 255, 255, 0.2)'
                }}>
                  {chatMode === 'fiesta' ? <Columns size={28} color="#fff" /> : <Sparkles size={28} color="#fff" />}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative', zIndex: 1 }}>
                <h1 className="font-display" style={{ fontSize: 'clamp(24px, 3.8vw, 32px)', fontWeight: 850, letterSpacing: '-0.025em', margin: 0, color: 'var(--text-primary)' }}>
                  {chatMode === 'fiesta' ? (
                    <>Bang AI <span className="grad-text">Model Arena</span></>
                  ) : (
                    <>How can Bang AI <span className="grad-text">help you create today?</span></>
                  )}
                </h1>
                <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', margin: '0 auto', maxWidth: '560px', lineHeight: 1.55 }}>
                  {chatMode === 'fiesta'
                    ? 'Prompt two AI models simultaneously in real time. Compare reasoning, code accuracy, and speed side-by-side, then vote the best answer.'
                    : 'Autonomous multi-format video creation, 1M context reasoning, and real-time intelligence.'}
                </p>
              </div>

              {/* Starter Cards Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '12px',
                width: '100%',
                marginTop: '10px',
                position: 'relative',
                zIndex: 1
              }}>
                {STARTER_PROMPTS.map((starter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="chat-starter-card"
                    onClick={() => {
                      handleSendMessage({
                        text: starter.prompt,
                        attachments: [],
                        webSearch: starter.webSearch !== undefined ? starter.webSearch : false,
                        reasoning: starter.reasoning !== undefined ? starter.reasoning : false
                      });
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: '6px',
                      padding: '16px 18px',
                      borderRadius: '18px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      boxShadow: 'var(--shadow-card)'
                    }}
                  >
                    <div style={{ fontSize: '22px', marginBottom: '2px' }}>{starter.icon}</div>
                    <div style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{starter.title}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      {starter.desc}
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
              maxWidth: (chatMode === 'fiesta' || activeSession.messages.some((m) => m.isMultiModel)) ? '1060px' : '820px',
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
              transition: 'max-width 0.2s ease'
            }}>
              {activeSession.messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isAssistant = msg.role === 'assistant';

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
                    {/* Assistant Avatar */}
                    {isAssistant && (
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: msg.isMultiModel
                          ? 'linear-gradient(135deg, #f59e0b, #ef4444)'
                          : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: msg.isMultiModel
                          ? '0 4px 14px rgba(245, 158, 11, 0.35)'
                          : '0 4px 14px rgba(99, 102, 241, 0.35)'
                      }}>
                        {msg.isMultiModel ? <Columns size={16} color="#fff" /> : <Sparkles size={16} color="#fff" />}
                      </div>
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

                      {/* Auto-Routing Badge for Assistant */}
                      {isAssistant && msg.routing?.isAuto && (
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '3px 9px',
                          borderRadius: '99px',
                          background: 'rgba(16, 185, 129, 0.1)',
                          border: '1px solid rgba(16, 185, 129, 0.25)',
                          color: '#10b981',
                          fontSize: '11px',
                          fontWeight: 650,
                          marginBottom: '6px'
                        }}>
                          <Sparkles size={11} />
                          <span>Auto-routed to {msg.routing.name} ({msg.routing.reason})</span>
                        </div>
                      )}

                      {/* Message Content Bubble / Multi-Model Arena */}
                      {isAssistant && msg.isMultiModel ? (
                        <div style={{
                          width: '100%',
                          display: 'grid',
                          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                          gap: '14px',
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

                                  {/* Vote Best Answer Trophy Button */}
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

                                {/* Thinking Accordion if reasoning */}
                                {(resp.isThinking || resp.reasoningContent) && (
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
                                    isStreaming={resp.isStreaming}
                                    onCitationClick={(num) => setHighlightedCitation(num)}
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
                            {/* Thinking Accordion if reasoning requested or thinking in progress or reasoningContent available */}
                            {isAssistant && (msg.reasoning || msg.isThinking || msg.reasoningContent) && (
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
                              <div style={{ fontSize: '15px', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                {msg.rawText || msg.content}
                              </div>
                            ) : (
                              <ChatMessageContent
                                content={msg.content}
                                isStreaming={msg.isStreaming}
                                onCitationClick={(num) => setHighlightedCitation(num)}
                              />
                            )}
                          </div>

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

                              {/* Regenerate */}
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  borderRadius: '4px'
                                }}
                                title="Regenerate response"
                              >
                                <RotateCcw size={13} />
                              </button>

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
                        </>
                      )}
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
          )}
        </div>

        {/* Floating Bottom Prompt Bar */}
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
            selectedModelKey={selectedModelKey}
            chatMode={chatMode}
            fiestaModels={fiestaModels}
            onSelectModelKey={(key) => {
              setSelectedModelKey(key);
              try {
                localStorage.setItem('bangai_chat_model', key);
              } catch (e) {}
            }}
            onSendMessage={handleSendMessage}
            onStopGeneration={handleStopGeneration}
            isLoading={isLoading}
            webSearchEnabled={webSearchEnabled}
            onToggleWebSearch={() => setWebSearchEnabled(!webSearchEnabled)}
            reasoningEnabled={reasoningEnabled}
            onToggleReasoning={() => setReasoningEnabled(!reasoningEnabled)}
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
      </main>
    </div>
  );
}
