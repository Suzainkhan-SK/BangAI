import React, { useState, useEffect } from 'react';
import {
  Shield, ShieldAlert, Clock, RefreshCw, RotateCcw,
  Sliders, UserCheck, AlertTriangle, CheckCircle2,
  Search, Lock, Unlock, Eye, Sparkles, Filter,
  Power, FileText, ExternalLink, HelpCircle, Video,
  Play, Download, Copy, Check, Radio, Activity, Film, X,
  Layers, Share2, ArrowUpRight, BarChart3, TrendingUp,
  Pause, Trash2, Edit3, Zap, Calendar, ListOrdered
} from 'lucide-react';
import { adminService } from '../adminService';
import { VOICES, DEFAULT_VOICE_MODEL } from '../../data/voices';
import VoiceSpeedControl from '../../components/Studio/VoiceSpeedControl';
import VoiceEngineControls from '../../components/Studio/VoiceEngineControls';

// Real BangAI Templates matching TemplatesPage.jsx
export const OFFICIAL_TEMPLATES = [
  {
    id: 'world-mysteries',
    emoji: '🛸',
    title: 'World Mysteries & Paranormal',
    category: 'World Mysteries',
    desc: 'Self-researches unrepeated paranormal mysteries, scripts 5 cinematic scenes, renders photorealistic AI video, and uploads directly to YouTube — zero manual review.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    videoTitle: "The Bermuda Triangle's Darkest Secret",
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    n8nWorkflowId: '4mPz7jVbayTXDDyT',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-world-mysteries',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc?si=a5xHNd5fSDyfAny9',
    youtubeId: 'r3LTM0G7BTc',
    color: '#6366f1',
    status: 'ACTIVE'
  },
  {
    id: 'last-24-hours',
    emoji: '⏳',
    title: 'Last 24 Hours [True Stories]',
    category: 'True Stories',
    desc: 'Counts down the poignant and dramatic final 24 hours of legendary figures, heroic sacrifices, and historic events with empathetic narration and emotional hooks.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    videoTitle: 'Princess Diana: The Final 24 Hours',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    n8nWorkflowId: 'XWhfsut7demFWBH4',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-last-24-hours',
    youtubeUrl: 'https://youtube.com/shorts/1ySvtrgDTnE?si=pMbTnIisLg7ftrg-',
    youtubeId: '1ySvtrgDTnE',
    color: '#f59e0b',
    status: 'ACTIVE'
  },
  {
    id: '3am-horror',
    emoji: '👻',
    title: '3-AM Horror & Paranormal',
    category: 'Horror & Paranormal',
    desc: 'Bone-chilling psychological terror and terrifying 3 AM encounters. Maximum camera movement, eerie suspense, and dark sound design crafted for viral retention.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    videoTitle: 'The Dyatlov Incident: 3 AM Anomaly',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    n8nWorkflowId: 'TX75gJoHbehKfXKE',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-3am-horror',
    youtubeUrl: 'https://youtube.com/shorts/vOb4jIQkAOY?si=bPQqp7MGmRkW00uF',
    youtubeId: 'vOb4jIQkAOY',
    color: '#ef4444',
    status: 'ACTIVE'
  },
  {
    id: 'time-travel-influencer',
    emoji: '⏳',
    title: 'Time Travel Influencer [Native Voice & Series]',
    category: 'POV Vlogger',
    desc: 'High-energy Indian influencer traveling across historical eras, mythic ancient times, and future ages. 100% Devanagari native Hindi dialogue, 3-shot vlog cinematography, Reference Image 1 wardrobe & face retention, library story picker (BangAI Master sheet), Series Part 2 continuation, per-user topic blocklist, and permanent YouTube channel face.',
    tagline: '75s · 5 Scenes · 480p · Native Voice · Series Part 2',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '480p',
    videoTitle: 'Influencer Lands in Harappa 2500 BC',
    aiBrain: 'Claude Haiku 4.5 & Grok Video',
    n8nWorkflowId: 'Ce1W6UXDQ55lZxdL',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-time-travel-influencer',
    demoImage: '/template-time-travel.jpg',
    color: '#10b981',
    status: 'ACTIVE'
  },
  {
    id: 'family-micro-drama',
    emoji: '🎭',
    title: 'Ghar Ki Kahani [Family Drama]',
    category: 'Serial Drama',
    desc: 'Serial family micro-drama set in Pune. 5 family members, a locked steel tin box, and an elderly grandmother who was a celebrated stage singer. Realistic live-action with native Devanagari Hindi dialogue, Hinglish title, 7-character cast photo reference system (no AI faces), and Season 1 canon arc.',
    tagline: '75s · 5 Scenes · 480p · Serial Drama',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '480p',
    videoTitle: 'Ghar Ki Kahani: Ek Pune ka parivaar. Ek steel ki dibbi. Ek purani gayika.',
    aiBrain: 'Claude Haiku 4.5 & Grok Video',
    n8nWorkflowId: '3vHrJytq52J2O5mb',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/ghar-ki-kahani',
    demoImage: '/template-ghar-ki-kahani.jpg',
    color: '#e11d48',
    status: 'ACTIVE'
  },
  {
    id: 'islamic-stories-hindi',
    emoji: '🕌',
    title: 'Islamic Stories [Hindi]',
    category: 'Historical Stories',
    desc: 'Autonomous 5-scene Hindi Islamic storytelling for YouTube Shorts. Verified Quranic and Sahih Hadith sources, full honorifics, dynamic character lock with luminous sacred rules, and anti-repeat Google Sheet library integration.',
    tagline: '75s · 5 Scenes · 1080p · Islamic Stories',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '1080p',
    videoTitle: 'हज़रत सुलेमान अलैहिस्सलाम और चींटियों की वादी',
    aiBrain: 'Mistral Large 2512 & Kie Video',
    n8nWorkflowId: 'aMkhEhvtjm0vL4Ke',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
    demoImage: '/template-islamic-stories.jpg',
    color: '#059669',
    status: 'ACTIVE'
  },
  {
    id: 'islamic-stories-60s',
    emoji: '🕌',
    title: 'Islamic Stories 60s [Hindi]',
    category: 'Historical Stories',
    desc: 'Autonomous 4-scene Hindi Islamic storytelling for YouTube Shorts. 60 seconds, verified Quranic and Sahih Hadith sources, full honorifics, luminous sacred rule, anti-repeat library.',
    tagline: '60s · 4 Scenes · 1080p',
    duration: '60s',
    scenes: '4 Scenes',
    resolution: '1080p',
    videoTitle: '60s Verified Islamic Short (Devanagari Hindi)',
    aiBrain: 'Mistral Large 2512 & Kie Video',
    n8nWorkflowId: '7obh7Mrn5oRb4x55',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s',
    demoImage: '/template-islamic-stories.jpg',
    color: '#0d9488',
    status: 'ACTIVE'
  },
  {
    id: 'islamic-stories-60s-cinema',
    emoji: '🎬',
    title: 'Islamic Stories 60s — Film-Grade Cinema',
    category: 'Historical Stories',
    desc: 'Film-Grade Cinema v3.1 60s pipeline with Live-Action IMAX 65mm realism, Method 1 proportional speed retiming, Part-1/Part-2 continuous Whisper word-sync, ambient SFX Foley mixing, 4 lighting themes & 3 Hinglish thumbnails.',
    tagline: '60s · 4 Scenes · Cinema v3.1 · Whisper + Lock',
    duration: '60s',
    scenes: '4 Scenes',
    resolution: '480p / 720p',
    videoTitle: 'Zikr-e-Mojiza: Film-Grade Sacred Narrative (v3.1)',
    aiBrain: 'Cinema Director v3.1 + Live-Action IMAX + Whisper',
    n8nWorkflowId: 'NlObKwtAYFxRE5ak',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
    demoImage: '/template-islamic-cinema.jpg',
    color: '#d97706',
    status: 'ACTIVE'
  },
  {
    id: 'what-actually-happens',
    emoji: '🔬',
    title: 'What Actually Happens [3D Simulation]',
    category: 'Space & Tech',
    desc: 'Autonomous 4-scene 45-second photorealistic 3D physics & biological simulation Shorts in English (Zack D. Films / Action Lab style) with 16 rapid simulation cuts and anti-repeat library.',
    tagline: '45s · 4 Scenes · 1080p · English',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    videoTitle: 'How Snakes Replace Their Broken Fangs',
    aiBrain: 'Bang AI Simulation Core & Kie Veo',
    n8nWorkflowId: 'pNxOvAeGVWWpxJS2',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/what-actually-happens',
    demoImage: '/template-what-actually-happens.jpg',
    youtubeUrl: 'https://www.youtube.com/shorts/_diBDczz3fo',
    youtubeId: '_diBDczz3fo',
    color: '#06b6d4',
    status: 'ACTIVE'
  },
  {
    id: 'could-you-survive',
    emoji: '🧭',
    title: 'Could You Survive? [3D Tactical Survival]',
    category: 'Survival & 3D Simulation',
    desc: '4-scene 45s stylized 3D tactical survival simulation Shorts in English (8 cohesive shots) with Random Library (30 verified scenarios) & Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p · English',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    videoTitle: 'Trapped Inside a Sinking Car Underwater',
    aiBrain: 'Bang AI Tactical Survival Engine & Kie Veo',
    n8nWorkflowId: 'ErSE0VJUr7zV8eFk',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/could-you-survive-45s',
    demoImage: '/template-could-you-survive.jpg',
    color: '#f97316',
    status: 'ACTIVE'
  },
  {
    id: 'kannada-survival-science',
    emoji: '🛡️',
    title: 'Kannada Survival & Science [3D Simulation]',
    category: 'Survival & Science (Kannada)',
    desc: '4-scene 45s stylized 3D CGI survival & science physics simulation Shorts in native Kannada (ಕನ್ನಡ) with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p · ಕನ್ನಡ',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    videoTitle: 'ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ನೀವು ಬದುಕುಳಿಯುತ್ತೀರಾ?',
    aiBrain: 'Bang AI Kannada 3D Engine & Kie Veo',
    n8nWorkflowId: 'om7i5TDJx2j5TWHg',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-survival-science-45s',
    demoImage: '/template-kannada-survival-science.jpg',
    color: '#10b981',
    status: 'ACTIVE'
  },
  {
    id: 'kannada-epic-mythology',
    emoji: '🔱',
    title: 'Kannada Epic Mythology & Puranas [3D Cinematic]',
    category: 'Mythology & Puranas (Kannada)',
    desc: '4-scene 45s epic cinematic 3D mythological CGI Shorts in native Kannada (ಕನ್ನಡ) covering Mahabharata, Ramayana, Shiva/Shakti, Dashavatara & Karnataka temple legends with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p · ಕನ್ನಡ',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    videoTitle: 'ಮಹಾಭಾರತ ಮತ್ತು ಪುರಾಣ ರಹಸ್ಯ — 3D Cinematic',
    aiBrain: 'Bang AI Kannada Mythology Engine & Kie Veo',
    n8nWorkflowId: 'u9AMBoaPMOhOMmNm',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-epic-mythology-45s',
    demoImage: '/template-kannada-epic-mythology.jpg',
    color: '#f59e0b',
    status: 'ACTIVE'
  },
  {
    id: 'ancient-history',
    emoji: '🏛️',
    title: 'Ancient History & Lost Civilizations',
    category: 'True Stories',
    desc: 'Deep-dives into forgotten dynasties, ancient monoliths, and lost technological wonders.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-ancient-history',
    color: '#8b5cf6',
    status: 'UPCOMING'
  },
  {
    id: 'dark-psychology',
    emoji: '🧠',
    title: 'Dark Psychology & Human Behavior',
    category: 'Horror & Paranormal',
    desc: 'Reveals behavioral quirks, subconscious micro-signals, and persuasion breakdowns.',
    tagline: '60s+ · 4 Scenes · 1080p',
    duration: '60s+',
    scenes: '4 Scenes',
    resolution: '1080p',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-dark-psychology',
    color: '#06b6d4',
    status: 'UPCOMING'
  },
  {
    id: 'cosmic-space',
    emoji: '🌌',
    title: 'Deep Space & Cosmic Wonders',
    category: 'Space & Tech',
    desc: 'Explores black hole anomalies, quantum paradoxes, and deep cosmos discoveries.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-cosmic-space',
    color: '#3b82f6',
    status: 'UPCOMING'
  },
  {
    id: 'mythical-heists',
    emoji: '💎',
    title: 'Legendary Heists & Unsolved Enigmas',
    category: 'World Mysteries',
    desc: 'Fast-paced breakdowns of impossible vaults, art heists, and unexplained escapes.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    aiBrain: 'Claude Haiku 4.5 & Gemini',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-mythical-heists',
    color: '#10b981',
    status: 'UPCOMING'
  }
];

export default function TemplatesManagerView() {
  const [activeTab, setActiveTab] = useState('governance'); // 'governance' | 'users' | 'videos' | 'logs' | 'templates'
  const [templates, setTemplates] = useState(OFFICIAL_TEMPLATES);
  const [blocklist, setBlocklist] = useState('nsfw, hate, violence, illegal, deepfake_celebrity');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [showWizard, setShowWizard] = useState(false);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All');

  // Governance Settings State
  const [dailyLimit, setDailyLimit] = useState(1);
  const [limitWindow, setLimitWindow] = useState('24h'); // '24h' | 'calendar'
  const [enforceDailyLimit, setEnforceDailyLimit] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceNotice, setMaintenanceNotice] = useState('AI Template generation is currently undergoing scheduled maintenance. Please check back shortly.');
  
  // User Quotas & Logs State
  const [userUsageList, setUserUsageList] = useState([]);
  const [stats, setStats] = useState({ totalGenerationsAllTime: 0, generationsLast24h: 0, activeUsersCount: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [quotaFilter, setQuotaFilter] = useState('all'); // 'all' | 'locked' | 'available'
  const [overrideModal, setOverrideModal] = useState({ open: false, userEmail: '', limit: 1 });
  
  // Realtime Logs & Videos State
  const [logs, setLogs] = useState([]);
  const [videos, setVideos] = useState([]);
  const [userStats, setUserStats] = useState([]);
  const [logsSummary, setLogsSummary] = useState(null);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(10); // 0 = Off, 5, 10, 30 seconds
  const [lastRefreshedAt, setLastRefreshedAt] = useState(new Date());
  const [logsSearchQuery, setLogsSearchQuery] = useState('');
  const [logsTemplateFilter, setLogsTemplateFilter] = useState('ALL');
  const [logsStatusFilter, setLogsStatusFilter] = useState('ALL');

  // Generated Videos Section State
  const [selectedVideoUser, setSelectedVideoUser] = useState('ALL');
  const [selectedVideoTemplate, setSelectedVideoTemplate] = useState('ALL');
  const [videoSearchQuery, setVideoSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(null);
  const [previewVideo, setPreviewVideo] = useState(null); // for video modal player

  // ── 24-Hour Autonomous Automations State ──
  const [automations, setAutomations] = useState([]);
  const [automationsStats, setAutomationsStats] = useState({ total: 0, active: 0, paused: 0, completed: 0, quotaBlocked: 0, totalQueuedTopics: 0, totalAutomatedUploads: 0 });
  const [loadingAutomations, setLoadingAutomations] = useState(false);
  const [autoSearchQuery, setAutoSearchQuery] = useState('');
  const [autoStatusFilter, setAutoStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'QUOTA_BLOCKED' | 'PAUSED' | 'COMPLETED'
  const [editAutoModal, setEditAutoModal] = useState({ open: false, data: null });
  const [viewHistoryModal, setViewHistoryModal] = useState({ open: false, data: null });
  const [islamic60sSeriesList, setIslamic60sSeriesList] = useState([]);
  const [loading60sMeta, setLoading60sMeta] = useState(false);
  const [editingTemplateModal, setEditingTemplateModal] = useState({ open: false, data: null });
  const [cinemaConfig, setCinemaConfig] = useState({
    enabled: true,
    webhookUrl: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
    activeModalCluster: 'cmpunktg',
    defaultResolution: '480p',
    defaultLogoUrl: 'https://bangai.netlify.app/assets/zikr-e-mojiza-logo.png',
    defaultChannelBrand: 'Zikr-e-Mojiza'
  });
  const [savingCinema, setSavingCinema] = useState(false);
  const [cinemaHealth, setCinemaHealth] = useState(null);

  // New Template Wizard State
  const [newTemplate, setNewTemplate] = useState({
    title: '',
    category: 'World Mysteries',
    emoji: '✨',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-',
    desc: 'Autonomous high-retention 5-scene viral template.'
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const fetchIslamic60sSeriesAdmin = async (forceRefresh = false) => {
    setLoading60sMeta(true);
    try {
      const res = await fetch(`/.netlify/functions/generate-template?action=islamic-60s-meta${forceRefresh ? '&refresh=true' : ''}&_t=${Date.now()}`);
      if (res.ok) {
        const meta = await res.json();
        setIslamic60sSeriesList(Array.isArray(meta?.series) ? meta.series : []);
      }
    } catch (e) {
      console.warn('[TemplatesManagerView] fetchIslamic60sSeriesAdmin error:', e.message);
    } finally {
      setLoading60sMeta(false);
    }
  };

  const fetchTemplatesData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminService.getTemplates();
      if (res && res.success && res.data) {
        const d = res.data;
        if (Array.isArray(d.templates) && d.templates.length > 0) {
          const remoteExtras = d.templates.filter(r => r && !OFFICIAL_TEMPLATES.some(o => o.id === r.id));
          const merged = [
            ...OFFICIAL_TEMPLATES.map(orig => {
              const remote = d.templates.find(r => r.id === orig.id);
              return remote ? { ...orig, ...remote } : orig;
            }),
            ...remoteExtras
          ];
          setTemplates(merged);
        }
        if (d.blocklist !== undefined) setBlocklist(d.blocklist);
        if (d.dailyLimit !== undefined) setDailyLimit(Number(d.dailyLimit));
        if (d.limitWindow !== undefined) setLimitWindow(d.limitWindow);
        if (d.enforceDailyLimit !== undefined) setEnforceDailyLimit(!!d.enforceDailyLimit);
        if (d.maintenanceMode !== undefined) setMaintenanceMode(!!d.maintenanceMode);
        if (d.maintenanceNotice !== undefined) setMaintenanceNotice(d.maintenanceNotice);
        if (d.userUsageList) setUserUsageList(d.userUsageList);
        if (d.stats) setStats(d.stats);
        setLastRefreshedAt(new Date());
      }
    } catch (e) {
      console.warn('[TemplatesManagerView] Failed to fetch templates data:', e.message);
      if (!silent) showToast(`Error fetching data: ${e.message}`);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchAutomations = async (silent = false) => {
    if (!silent) setLoadingAutomations(true);
    try {
      const res = await adminService.getAllTemplateAutomations();
      if (res && res.success) {
        const nextAutos = res.automations || [];
        setAutomations(nextAutos);
        if (res.stats) setAutomationsStats(res.stats);
        // Keep open History Modal live-synced without disturbing Edit inputs
        setViewHistoryModal(prev => {
          if (!prev.open || !prev.data) return prev;
          const prevId = String(prev.data.id || prev.data._id || '');
          const updated = nextAutos.find(a => String(a.id || a._id) === prevId);
          return updated ? { ...prev, data: updated } : prev;
        });
        setLastRefreshedAt(new Date());
      }
    } catch (e) {
      console.warn('[TemplatesManagerView] Failed to fetch automations:', e.message);
    } finally {
      if (!silent) setLoadingAutomations(false);
    }
  };

  const handleAdminToggleAutomation = async (automationId, currentStatus) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      const res = await adminService.adminToggleAutomation(automationId, newStatus);
      if (res && res.success) {
        showToast(`⚡ Automation ${newStatus === 'ACTIVE' ? 'activated' : 'paused'} successfully!`);
        fetchAutomations(true);
      } else {
        showToast(`❌ Error: ${res?.error || 'Failed to toggle status'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const handleAdminRunNow = async (automationId, userEmail) => {
    if (!window.confirm(`⚡ Immediately trigger automated video generation for ${userEmail}? This will execute today's run and upload to their YouTube channel.`)) {
      return;
    }
    showToast(`⏳ Dispatching immediate video generation for ${userEmail}...`);
    try {
      const res = await adminService.adminRunAutomation(automationId);
      if (res && res.success) {
        showToast(`✅ Video successfully dispatched for ${userEmail}! (Day ${res.dayNumber})`);
        fetchAutomations(true);
        handleLoadLogs(true);
      } else {
        showToast(`❌ Dispatch failed: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const handleAdminDeleteAutomation = async (automationId, userEmail) => {
    if (!window.confirm(`Delete automation schedule for ${userEmail}? This cannot be undone.`)) {
      return;
    }
    try {
      const res = await adminService.adminDeleteAutomation(automationId);
      if (res && res.success) {
        showToast(`Automation deleted for ${userEmail}.`);
        fetchAutomations(true);
      } else {
        showToast(`❌ Failed: ${res?.error}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const toDatetimeLocal = (dateVal) => {
    if (!dateVal) return '';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '';
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch (_) {
      return '';
    }
  };

  const [triggeringCron, setTriggeringCron] = useState(false);

  const handleAdminTriggerCron = async () => {
    setTriggeringCron(true);
    showToast('⏳ Processing all due automations now...');
    try {
      const res = await adminService.adminTriggerCron();
      if (res && res.success) {
        showToast(`⚡ Processed ${res.processedCount} due automations!`);
        fetchAutomations(true);
      } else {
        showToast(`❌ Trigger failed: ${res?.error || 'Unknown error'}`);
      }
    } catch (e) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setTriggeringCron(false);
    }
  };

  const handleSaveEditAutomation = async (e) => {
    e.preventDefault();
    if (!editAutoModal.data) return;
    const d = editAutoModal.data;
    const autoId = d.id || d._id;
    const topicsArr = typeof d.upcomingTopicsText === 'string'
      ? d.upcomingTopicsText.split('\n').map(t => t.trim()).filter(Boolean)
      : (d.upcomingTopics || []);

    try {
      const updatesPayload = {
        name: d.name || undefined,
        templateId: d.templateId,
        totalDays: Number(d.totalDays ?? 7),
        completedDays: Number(d.completedDays ?? 0),
        voiceId: d.voiceId || 'adam',
        elevenLabsVoiceId: d.elevenLabsVoiceId || '',
        voiceModel: d.voiceModel || DEFAULT_VOICE_MODEL,
        enableAudioTags: d.enableAudioTags !== false,
        voiceSpeed: Number(d.voiceSpeed || 1.20),
        musicId: d.musicId || 'none',
        musicVolume: d.musicId === 'none' ? 0 : (d.musicVolume !== undefined ? Number(d.musicVolume) : 0.08),
        status: d.status || 'ACTIVE',
        intervalHours: Number(d.intervalHours || 24),
        scheduleTime: d.scheduleTime || '09:00',
        timezone: d.timezone || 'Asia/Kolkata',
        recalculateFromClock: d.recalculateFromClock !== false,
        ...(d.nextRunAtOverride ? { nextRunAt: d.nextRunAt || null, nextRunAtOverride: true } : {}),
        topic: d.topic || '',
        autoUploadToYouTube: d.autoUploadToYouTube !== false,
        selectedChannelId: d.selectedChannelId || '',
        upcomingTopics: topicsArr,
        // Islamic Stories
        islamicStoryMode: d.islamicStoryMode || 'random',
        islamicSeasonTag: d.islamicSeasonTag || 'ramadan',
        islamicSeriesId: d.islamicSeriesId || 'ISL-SER-001',
        islamicCustomTopic: d.islamicCustomTopic || '',
        islamicCharImageUrl: d.islamicCharImageUrl || '',
        // Islamic Stories 60s
        islamic60sStoryMode: d.islamic60sStoryMode || 'random',
        islamic60sSeriesId: d.islamic60sSeriesId || '',
        islamic60sCustomTopic: d.islamic60sCustomTopic || '',
        islamic60sCharImageUrl: d.islamic60sCharImageUrl || '',
        // Islamic Stories 60s Film-Grade Cinema
        islamic60sCinemaStoryMode: d.islamic60sCinemaStoryMode || 'random',
        islamic60sCinemaSeriesId: d.islamic60sCinemaSeriesId || '',
        islamic60sCinemaCustomTopic: d.islamic60sCinemaCustomTopic || '',
        islamic60sCinemaCharImageUrl: d.islamic60sCinemaCharImageUrl || '',
        // What Actually Happens
        whatActuallyHappensStoryMode: d.whatActuallyHappensStoryMode || 'random',
        whatActuallyHappensCustomTopic: d.whatActuallyHappensCustomTopic || '',
        // Could You Survive?
        couldYouSurviveStoryMode: d.couldYouSurviveStoryMode || 'random',
        couldYouSurviveCustomTopic: d.couldYouSurviveCustomTopic || '',
        // Kannada Survival & Science
        kannadaSurvivalScienceStoryMode: d.kannadaSurvivalScienceStoryMode || 'random',
        kannadaSurvivalScienceCustomTopic: d.kannadaSurvivalScienceCustomTopic || '',
        // Kannada Epic Mythology & Puranas
        kannadaEpicMythologyStoryMode: d.kannadaEpicMythologyStoryMode || 'random',
        kannadaEpicMythologyCustomTopic: d.kannadaEpicMythologyCustomTopic || '',
        // Time Travel Influencer
        timeTravelStoryMode: d.timeTravelStoryMode || 'library',
        timeTravelTopic: d.timeTravelTopic || '',
        timeTravelSeriesMode: d.timeTravelSeriesMode || 'new',
        timeTravelSeriesId: d.timeTravelSeriesId || '',
        timeTravelCharacterMode: d.timeTravelCharacterMode || 'random',
        timeTravelCharImageUrl: d.timeTravelCharImageUrl || '',
        timeTravelGender: d.timeTravelGender || 'auto',
        // Ghar Ki Kahani
        familyEpisodeMode: d.familyEpisodeMode || 'next',
        familyCustomTopic: d.familyCustomTopic || '',
        familyCastPhotoUrl: d.familyCastPhotoUrl || ''
      };
      const res = await adminService.adminUpdateAutomation(autoId, updatesPayload);
      if (res && res.success) {
        showToast('✅ Automation parameters & schedule timing synced!');
        setEditAutoModal({ open: false, data: null });
        fetchAutomations(true);
      } else {
        showToast(`❌ Update failed: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const fetchCinemaAdminConfig = async () => {
    try {
      const res = await adminService.getCinemaConfig();
      if (res?.success && res.data) {
        setCinemaConfig(prev => ({ ...prev, ...res.data }));
      }
    } catch (_) {}
  };

  const handleSaveCinemaConfig = async () => {
    setSavingCinema(true);
    try {
      const res = await adminService.saveCinemaConfig(cinemaConfig);
      if (res?.success) {
        showToast('🎬 Film-Grade Cinema Studio configuration saved & synced!');
        fetchTemplatesData(true);
      } else {
        showToast(`❌ Failed saving Cinema config: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setSavingCinema(false);
    }
  };

  const handlePingCinemaEndpoints = async () => {
    try {
      const res = await adminService.pingModalCinema();
      if (res?.success && res.cinemaClusters) {
        setCinemaHealth(res.cinemaClusters);
        showToast(`🎬 Cinema health: cmpunktg=${res.cinemaClusters.cmpunktg?.status}, cmpunktg1=${res.cinemaClusters.cmpunktg1?.status}`);
      }
    } catch (err) {
      showToast(`❌ Cinema ping failed: ${err.message}`);
    }
  };

  useEffect(() => {
    fetchTemplatesData();
    handleLoadLogs(true);
    fetchAutomations(true);
    fetchIslamic60sSeriesAdmin(false);
    fetchCinemaAdminConfig();
  }, []);

  useEffect(() => {
    if (!autoRefreshInterval || autoRefreshInterval <= 0) return;
    const interval = setInterval(() => {
      fetchTemplatesData(true);
      handleLoadLogs(true);
      fetchAutomations(true);
    }, autoRefreshInterval * 1000);
    return () => clearInterval(interval);
  }, [autoRefreshInterval]);

  const handleSaveGovernance = async () => {
    setSaving(true);
    try {
      const res = await adminService.saveTemplateGovernance({
        dailyLimit: Math.max(0, Number(dailyLimit)),
        limitWindow,
        enforceDailyLimit,
        maintenanceMode,
        maintenanceNotice,
        blocklist
      });
      if (res.success) {
        showToast('✅ Template Governance & Daily Limits synced to MongoDB Atlas (user UI & automations updated)!');
        fetchTemplatesData(true);
        fetchAutomations(true);
      } else {
        showToast(`❌ Error: ${res.error || 'Failed to save settings'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleResetUserLimit = async (userEmail, userId) => {
    if (!window.confirm(`Reset daily template limit for ${userEmail}? This immediately unlocks manual generation & wakes any quota-deferred automations.`)) {
      return;
    }
    try {
      const res = await adminService.resetUserTemplateLimit(userEmail, userId);
      if (res.success) {
        showToast(`✅ ${res.message || `Limit reset for ${userEmail}!`}`);
        fetchTemplatesData(true);
        fetchAutomations(true);
      } else {
        showToast(`❌ Failed to reset limit: ${res.error}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const handleResetAllLimits = async () => {
    const confirmation = window.prompt('⚠️ WARNING: This will immediately reset the 24h template generation limit for ALL users platform-wide. Type "RESET ALL" to confirm:');
    if (confirmation !== 'RESET ALL') {
      showToast('Action cancelled.');
      return;
    }

    setSaving(true);
    try {
      const res = await adminService.resetAllTemplateLimits();
      if (res.success) {
        showToast(`✅ ${res.message || 'ALL users daily template limits reset!'}`);
        fetchTemplatesData(true);
        fetchAutomations(true);
      } else {
        showToast(`❌ Failed: ${res.error}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleApplyUserOverride = async (e) => {
    e.preventDefault();
    try {
      const res = await adminService.setUserTemplateOverride(overrideModal.userEmail, overrideModal.limit);
      if (res.success) {
        showToast(`✅ ${res.message || `Custom limit applied for ${overrideModal.userEmail}!`}`);
        setOverrideModal({ open: false, userEmail: '', limit: 1 });
        fetchTemplatesData(true);
        fetchAutomations(true);
      } else {
        showToast(`❌ Failed: ${res.error}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    }
  };

  const handleToggleActive = async (template) => {
    const newStatus = template.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    const updated = { ...template, status: newStatus, active: newStatus === 'ACTIVE' };
    setTemplates(prev => prev.map(t => t.id === template.id ? updated : t));
    try {
      await adminService.saveTemplate(updated);
      showToast(`Template "${template.title}" set to ${updated.status} (live on AI Templates page)!`);
      fetchTemplatesData(true);
    } catch (e) {
      showToast(`Error updating template: ${e.message}`);
    }
  };

  const handleSaveEditedTemplate = async (e) => {
    e.preventDefault();
    if (!editingTemplateModal.data?.id) return;
    setSaving(true);
    try {
      const t = editingTemplateModal.data;
      const updated = {
        ...t,
        active: t.status === 'ACTIVE',
        tagline: `${t.duration || '75s+'} · ${t.scenes || '5 Scenes'} · ${t.resolution || '1080p'}`
      };
      const res = await adminService.saveTemplate(updated);
      if (res?.success) {
        setTemplates(prev => prev.map(x => x.id === updated.id ? { ...x, ...updated } : x));
        setEditingTemplateModal({ open: false, data: null });
        showToast(`✅ Pipeline "${updated.title}" saved & synced live!`);
        fetchTemplatesData(true);
      } else {
        showToast(`❌ Save failed: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadLogs = async (silent = false) => {
    if (!silent) setLoadingLogs(true);
    try {
      const res = await adminService.getTemplateGenerationLogs(200);
      if (res && res.success) {
        if (Array.isArray(res.logs)) setLogs(res.logs);
        if (Array.isArray(res.videos)) setVideos(res.videos);
        if (Array.isArray(res.userStats)) setUserStats(res.userStats);
        if (res.summary) setLogsSummary(res.summary);
        setLastRefreshedAt(new Date());
      }
    } catch (err) {
      if (!silent) showToast(`Error loading logs: ${err.message}`);
    } finally {
      if (!silent) setLoadingLogs(false);
    }
  };

  const handleCopyLink = (url, id) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedLink(id);
    showToast('📋 Video link copied to clipboard!');
    setTimeout(() => setCopiedLink(null), 2500);
  };

  const handleViewUserVideos = (userEmail) => {
    setSelectedVideoUser(userEmail || 'ALL');
    setActiveTab('videos');
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    if (!newTemplate.title) return;

    setSaving(true);
    const item = {
      id: newTemplate.title.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      ...newTemplate,
      status: 'ACTIVE',
      tagline: `${newTemplate.duration} · ${newTemplate.scenes} · ${newTemplate.resolution}`,
      aiBrain: 'Claude Haiku 4.5 & Gemini'
    };

    try {
      const res = await adminService.saveTemplate(item);
      if (res.success) {
        setTemplates([item, ...templates]);
        setShowWizard(false);
        setNewTemplate({
          title: '',
          category: 'World Mysteries',
          emoji: '✨',
          duration: '75s+',
          scenes: '5 Scenes',
          resolution: '1080p',
          webhook: 'https://cmpunktg39.app.n8n.cloud/webhook/template-',
          desc: 'Autonomous high-retention 5-scene viral template.'
        });
        showToast(`✅ Template "${item.title}" deployed to MongoDB Atlas!`);
      }
    } catch (err) {
      showToast(`Failed to save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const formatCountdown = (dateStr) => {
    if (!dateStr) return 'Ready';
    const diff = new Date(dateStr).getTime() - Date.now();
    if (diff <= 0) return 'Ready now';
    const hrs = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hrs}h ${mins}m left`;
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '—';
    const sec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (sec < 60) return 'Just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hrs = Math.floor(min / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  // Combine userUsageList (24h quotas & limits) with userStats (all-time generations & completed videos)
  const combinedUserMap = new Map();

  userUsageList.forEach(u => {
    const email = (u.userEmail || '').toLowerCase();
    if (!email) return;
    combinedUserMap.set(email, {
      ...u,
      userEmail: email,
      completedVideosCount: 0,
      youtubeUploadedCount: 0,
      templateCounts: {},
      totalGenerations: u.totalAllTime || u.usedIn24h || 0
    });
  });

  userStats.forEach(s => {
    const email = (s.userEmail || '').toLowerCase();
    if (!email) return;
    if (combinedUserMap.has(email)) {
      const existing = combinedUserMap.get(email);
      existing.completedVideosCount = s.completedVideosCount || 0;
      existing.youtubeUploadedCount = s.youtubeUploadedCount || 0;
      existing.templateCounts = s.templateCounts || {};
      existing.totalGenerations = s.totalGenerations || existing.totalAllTime || 0;
      existing.totalAllTime = s.totalGenerations || existing.totalAllTime || 0;
      if (!existing.lastGeneratedAt && s.lastGeneratedAt) existing.lastGeneratedAt = s.lastGeneratedAt;
      if (!existing.userId && s.userId) existing.userId = s.userId;
    } else {
      combinedUserMap.set(email, {
        userId: s.userId || '',
        userEmail: email,
        usedIn24h: s.generationsLast24h || 0,
        totalAllTime: s.totalGenerations || 0,
        totalGenerations: s.totalGenerations || 0,
        dailyLimit: dailyLimit,
        isCustomLimit: false,
        isLimitReached: enforceDailyLimit && (s.generationsLast24h >= dailyLimit),
        lastGeneratedAt: s.lastGeneratedAt,
        lastTemplateId: null,
        lastTemplateTitle: null,
        nextResetTime: null,
        completedVideosCount: s.completedVideosCount || 0,
        youtubeUploadedCount: s.youtubeUploadedCount || 0,
        templateCounts: s.templateCounts || {}
      });
    }
  });

  const allUsersList = Array.from(combinedUserMap.values());

  // Filtered Users List
  const filteredUsers = allUsersList.filter(u => {
    const matchesSearch = !searchQuery || 
      (u.userEmail || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.userId || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    if (!matchesSearch) return false;
    if (quotaFilter === 'locked') return u.isLimitReached;
    if (quotaFilter === 'available') return !u.isLimitReached;
    return true;
  });

  // Unique users with generations for dropdown selector
  const uniqueUsersList = Array.from(new Set([
    ...allUsersList.map(u => (u.userEmail || '').toLowerCase()),
    ...logs.map(l => (l.userEmail || '').toLowerCase()),
    ...videos.map(v => (v.userEmail || '').toLowerCase())
  ])).filter(Boolean);

  // Filtered Generated Videos List
  const filteredVideos = videos.filter(v => {
    const matchesUser = selectedVideoUser === 'ALL' || (v.userEmail || '').toLowerCase() === selectedVideoUser.toLowerCase();
    const matchesTemplate = selectedVideoTemplate === 'ALL' || v.templateId === selectedVideoTemplate;
    const matchesSearch = !videoSearchQuery ||
      (v.title || '').toLowerCase().includes(videoSearchQuery.toLowerCase()) ||
      (v.prompt || '').toLowerCase().includes(videoSearchQuery.toLowerCase()) ||
      (v.userEmail || '').toLowerCase().includes(videoSearchQuery.toLowerCase()) ||
      (v.channelTitle || '').toLowerCase().includes(videoSearchQuery.toLowerCase());
    return matchesUser && matchesTemplate && matchesSearch;
  });

  // Filtered Live Generation Logs List
  const filteredLogs = logs.filter(l => {
    const matchesTemplate = logsTemplateFilter === 'ALL' || l.templateId === logsTemplateFilter;
    const matchesStatus = logsStatusFilter === 'ALL' ||
      (logsStatusFilter === 'completed' && (l.status === 'COMPLETED' || l.videoUrl || l.youtubeUrl)) ||
      (logsStatusFilter === 'pending' && l.status !== 'COMPLETED' && !l.videoUrl && !l.youtubeUrl);
    const matchesSearch = !logsSearchQuery ||
      (l.userEmail || '').toLowerCase().includes(logsSearchQuery.toLowerCase()) ||
      (l.templateTitle || '').toLowerCase().includes(logsSearchQuery.toLowerCase()) ||
      (l.prompt || '').toLowerCase().includes(logsSearchQuery.toLowerCase()) ||
      (l.channelTitle || '').toLowerCase().includes(logsSearchQuery.toLowerCase());
    return matchesTemplate && matchesStatus && matchesSearch;
  });

  const filteredTemplates = activeCategoryFilter === 'All'
    ? templates
    : templates.filter(t => t.category === activeCategoryFilter);

  return (
    <div className="admin-view-container">
      {/* View Header */}
      <div className="admin-view-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span style={{ fontSize: '20px' }}>⚡</span>
            <h1 className="admin-view-title" style={{ margin: 0 }}>
              AI Templates & Daily Quota Governance
            </h1>
          </div>
          <p className="admin-view-desc">
            Full master control over the <strong>AI Templates page</strong>: enforce per-user 24-hour video limits, live user quota resets, emergency maintenance, and n8n webhook pipeline routing.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '8px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)', fontSize: '11.5px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: autoRefreshInterval > 0 ? 'var(--admin-accent-green)' : 'var(--admin-text-sub)' }} />
            <span style={{ color: 'var(--admin-text-sub)' }}>Sync:</span>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              className="admin-select"
              style={{ fontSize: '11.5px', padding: '2px 6px', height: '24px' }}
            >
              <option value={5}>5s Live</option>
              <option value={10}>10s Optimal</option>
              <option value={30}>30s</option>
              <option value={0}>Paused</option>
            </select>
            <span style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)', fontFamily: 'monospace' }}>
              {lastRefreshedAt.toLocaleTimeString()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              fetchTemplatesData(false);
              fetchAutomations(false);
              handleLoadLogs(false);
            }}
            disabled={loading}
            className="admin-btn admin-btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh All
          </button>
          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="admin-btn admin-btn-primary"
          >
            + New Template
          </button>
        </div>
      </div>

      {toastMsg && (
        <div style={{
          padding: '12px 18px',
          borderRadius: '10px',
          background: 'rgba(6, 182, 212, 0.12)',
          border: '1px solid rgba(6, 182, 212, 0.3)',
          color: 'var(--admin-accent-cyan)',
          fontSize: '13.5px',
          fontWeight: 600,
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <span>⚡</span>
          {toastMsg}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="admin-grid admin-grid-4" style={{ marginBottom: '20px' }}>
        <div className="admin-card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
              Daily Limit Policy
            </span>
            <Shield size={16} color="var(--admin-accent-cyan)" />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
            {(!enforceDailyLimit || dailyLimit <= 0) ? 'Unlimited' : `${dailyLimit} Video / ${limitWindow === 'calendar' ? 'UTC Day' : '24h'}`}
          </div>
          <span style={{ fontSize: '11px', color: (enforceDailyLimit && dailyLimit > 0) ? 'var(--admin-accent-green)' : 'var(--admin-text-sub)', fontWeight: 600 }}>
            ● {(enforceDailyLimit && dailyLimit > 0)
              ? `Enforced (${limitWindow === 'calendar' ? '00:00 UTC Reset' : 'Rolling 24h'})`
              : 'Daily Limits Bypassed'}
          </span>
        </div>

        <div className="admin-card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
              Generated Videos
            </span>
            <Film size={16} color="var(--admin-accent-cyan)" />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>
            {videos.length} Ready
          </div>
          <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
            {logsSummary?.totalYouTubeUploads || 0} published to YouTube Shorts
          </span>
        </div>

        <div className="admin-card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
              Generations (24h / All-Time)
            </span>
            <Sparkles size={16} color="var(--admin-accent-amber)" />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
            {stats.generationsLast24h || logsSummary?.generationsLast24h || 0}
            <span style={{ fontSize: '13px', color: 'var(--admin-text-sub)', fontWeight: 600, marginLeft: '6px' }}>
              / {stats.totalGenerationsAllTime || logsSummary?.totalGenerations || 0} total
            </span>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
            Across {userUsageList.length || userStats.length} active creator accounts
          </span>
        </div>

        <div className="admin-card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
              Realtime Engine
            </span>
            <Activity size={16} color={maintenanceMode ? 'var(--admin-accent-red)' : 'var(--admin-accent-green)'} />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: maintenanceMode ? 'var(--admin-accent-red)' : 'var(--admin-accent-green)' }}>
            {maintenanceMode ? 'Maintenance' : 'Live & Active'}
          </div>
          <span style={{ fontSize: '11px', color: maintenanceMode ? 'var(--admin-accent-red)' : 'var(--admin-accent-green)', fontWeight: 600 }}>
            ● {autoRefreshInterval > 0 ? `Auto-sync every ${autoRefreshInterval}s` : 'Manual Sync Mode'}
          </span>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--admin-border-glass)', marginBottom: '20px', paddingBottom: '2px', flexWrap: 'wrap' }}>
        {[
          { id: 'governance', label: 'Daily Limits & Master Governance', icon: Sliders },
          { id: 'automations', label: `Autonomous 24h Automations (${automations.length})`, icon: Clock, badge: automationsStats.active ? `${automationsStats.active} ACTIVE` : null },
          { id: 'users', label: `User Stats & Quotas (${allUsersList.length})`, icon: UserCheck },
          { id: 'videos', label: `Generated Videos & Links (${videos.length})`, icon: Video },
          { id: 'logs', label: `Live Generation Logs (${logs.length})`, icon: Activity },
          { id: 'templates', label: `Template Pipelines (${templates.length})`, icon: Sparkles }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'automations') fetchAutomations(false);
                if ((tab.id === 'logs' || tab.id === 'videos') && logs.length === 0) handleLoadLogs(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px',
                background: 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid var(--admin-accent-cyan)' : '2px solid transparent',
                color: isActive ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)',
                fontWeight: isActive ? 800 : 600,
                fontSize: '13px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <Icon size={16} />
              {tab.label}
              {tab.badge && (
                <span style={{
                  padding: '1px 6px',
                  borderRadius: '99px',
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: 'var(--admin-accent-green)',
                  fontSize: '10px',
                  fontWeight: 800
                }}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DAILY LIMITS & GOVERNANCE */}
      {activeTab === 'governance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="admin-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--admin-text-main)' }}>
                  Airtight 24-Hour Daily Generation Limits
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--admin-text-sub)', margin: 0 }}>
                  Controls the exact number of autonomous AI videos each user is permitted to generate per day across all templates.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetAllLimits}
                disabled={saving}
                className="admin-btn admin-btn-secondary"
                style={{
                  color: 'var(--admin-accent-red)',
                  borderColor: 'rgba(239, 68, 68, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px'
                }}
              >
                <RotateCcw size={14} />
                Reset All Users' Limits
              </button>
            </div>

            <div className="admin-grid admin-grid-3" style={{ gap: '16px', marginBottom: '18px' }}>
              {/* Daily Limit Input */}
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', marginBottom: '6px' }}>
                  Daily Video Limit Per User
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="admin-input"
                    style={{ width: '90px', fontSize: '16px', fontWeight: 800, textAlign: 'center' }}
                  />
                  <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                    {dailyLimit === 0 ? 'Unlimited (0 = off)' : 'video(s) / user / day (Default: 1)'}
                  </span>
                </div>
                <p style={{ fontSize: '11px', color: 'var(--admin-text-sub)', margin: '8px 0 0 0' }}>
                  Enforced server-side across manual runs &amp; 24h Automations. When quota unlocks after a user&apos;s clock time, queued runs auto-fire immediately on unlock/reset.
                </p>
              </div>

              {/* Limit Window Select */}
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', marginBottom: '6px' }}>
                  Quota Window Calculation
                </label>
                <select
                  value={limitWindow}
                  onChange={(e) => setLimitWindow(e.target.value)}
                  className="admin-select"
                  style={{ width: '100%' }}
                >
                  <option value="24h">24-Hour Rolling Window (Exact 24h from video generation)</option>
                  <option value="calendar">Calendar Day (Resets at 00:00 UTC)</option>
                </select>
                <p style={{ fontSize: '11px', color: 'var(--admin-text-sub)', margin: '8px 0 0 0' }}>
                  Rolling 24h prevents bursts before midnight; Calendar Day keeps fixed morning automations cleanly on-time.
                </p>
              </div>

              {/* Master Enforcement Switch */}
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', marginBottom: '6px' }}>
                  Enforce Daily Limits
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setEnforceDailyLimit(!enforceDailyLimit)}
                    className={`admin-btn ${enforceDailyLimit ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
                    style={{ padding: '6px 14px', fontSize: '12px' }}
                  >
                    {enforceDailyLimit ? `🔒 Limits Active (${dailyLimit === 0 ? 'Unlimited' : `${dailyLimit}/day`})` : '🔓 Limits Disabled (Free)'}
                  </button>
                  <span style={{ fontSize: '11.5px', color: enforceDailyLimit ? 'var(--admin-accent-green)' : 'var(--admin-accent-amber)', fontWeight: 600 }}>
                    {enforceDailyLimit ? 'Protected' : 'Unlimited Mode'}
                  </span>
                </div>
              </div>
            </div>

            {automationsStats.quotaBlocked > 0 && (
              <div style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap'
              }}>
                <span style={{ fontSize: '12px', color: 'var(--admin-accent-amber)', fontWeight: 700 }}>
                  ⚠️ {automationsStats.quotaBlocked} active schedule(s) are currently waiting on Daily Quota Reset or Maintenance. Resetting quota or raising limits wakes them automatically.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('automations')}
                  className="admin-btn admin-btn-secondary"
                  style={{ fontSize: '11.5px', padding: '5px 12px' }}
                >
                  Inspect Schedules →
                </button>
              </div>
            )}

            {/* Platform Emergency Maintenance Switch */}
            <div style={{
              padding: '16px',
              borderRadius: '10px',
              background: maintenanceMode ? 'rgba(239, 68, 68, 0.08)' : 'var(--admin-bg-elevated)',
              border: maintenanceMode ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--admin-border-glass)',
              marginBottom: '18px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={18} color={maintenanceMode ? 'var(--admin-accent-red)' : 'var(--admin-accent-amber)'} />
                  <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
                    Emergency Maintenance Mode
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMaintenanceMode(!maintenanceMode)}
                  className={`admin-btn ${maintenanceMode ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    background: maintenanceMode ? 'var(--admin-accent-red)' : undefined,
                    color: maintenanceMode ? '#fff' : undefined
                  }}
                >
                  {maintenanceMode ? '⛔ Maintenance Active' : '✅ System Online'}
                </button>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '0 0 8px 0' }}>
                When active, template generation is locked platform-wide for regular users. Administrators can still generate for testing.
              </p>
              <textarea
                rows={2}
                value={maintenanceNotice}
                onChange={(e) => setMaintenanceNotice(e.target.value)}
                placeholder="Notice displayed to users on the Templates Page..."
                className="admin-textarea"
                style={{ width: '100%', fontSize: '12px' }}
              />
            </div>

            {/* Keyword Moderation Blocklist */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)', marginBottom: '4px' }}>
                Autonomous Script Moderation Keyword Blocklist
              </label>
              <input
                type="text"
                value={blocklist}
                onChange={(e) => setBlocklist(e.target.value)}
                className="admin-input"
                style={{ width: '100%' }}
                placeholder="Comma-separated prohibited words..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', borderTop: '1px solid var(--admin-border-glass)' }}>
              <button
                type="button"
                onClick={handleSaveGovernance}
                disabled={saving}
                className="admin-btn admin-btn-primary"
                style={{ padding: '8px 24px', fontSize: '13px', fontWeight: 800 }}
              >
                {saving ? 'Saving...' : '💾 Save Governance Settings'}
              </button>
            </div>
          </div>

          {/* Isolated Film-Grade Cinema Studio (v2.0) Control Panel */}
          <div className="admin-card" style={{ border: '1px solid rgba(245, 158, 11, 0.35)', background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05), rgba(15, 23, 42, 0.35))' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--admin-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🎬</span> Experimental Film-Grade Cinema Studio (v2.0)
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: 0 }}>
                  Controls <code>islamic-stories-60s-cinema</code> (Workflow <code>NlObKwtAYFxRE5ak</code> &amp; isolated Modal app <code>bangai-cinema-studio</code>). Does not alter Stock Studio or standard 60s workflow.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button type="button" onClick={handlePingCinemaEndpoints} className="admin-btn admin-btn-secondary" style={{ fontSize: '12px' }}>
                  ⚡ Ping Modal Health
                </button>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', color: cinemaConfig.enabled ? 'var(--admin-accent-green)' : 'var(--admin-accent-red)' }}>
                  <input
                    type="checkbox"
                    checked={cinemaConfig.enabled !== false}
                    onChange={e => setCinemaConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                  />
                  {cinemaConfig.enabled !== false ? 'ENABLED' : 'PAUSED'}
                </label>
              </div>
            </div>

            {cinemaHealth && (
              <div className="admin-grid-2" style={{ marginBottom: '14px' }}>
                {['cmpunktg', 'cmpunktg1'].map(ck => {
                  const h = cinemaHealth[ck] || {};
                  return (
                    <div key={ck} style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span><strong>{ck}</strong> · Whisper: {h.whisper ? 'Ready' : 'Off'}</span>
                      <span className={`admin-badge ${h.status === 'ONLINE' ? 'admin-badge-success' : 'admin-badge-danger'}`}>
                        {h.status} ({h.latencyMs ?? '--'}ms)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="admin-grid-2" style={{ marginBottom: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  n8n Production Webhook URL
                </label>
                <input
                  type="url"
                  value={cinemaConfig.webhookUrl || ''}
                  onChange={e => setCinemaConfig(prev => ({ ...prev, webhookUrl: e.target.value }))}
                  className="admin-input"
                  style={{ width: '100%', fontSize: '12px', fontFamily: 'monospace' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Active Modal Cinema Cluster
                </label>
                <select
                  value={cinemaConfig.activeModalCluster || 'cmpunktg'}
                  onChange={e => setCinemaConfig(prev => ({ ...prev, activeModalCluster: e.target.value }))}
                  className="admin-select"
                >
                  <option value="cmpunktg">cmpunktg (Primary · cmpunktg--bangai-cinema-studio-serve)</option>
                  <option value="cmpunktg1">cmpunktg1 (Backup · cmpunktg1--bangai-cinema-studio-serve)</option>
                </select>
              </div>
            </div>

            <div className="admin-grid-2" style={{ marginBottom: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Default Video Render Resolution
                </label>
                <select
                  value={cinemaConfig.defaultResolution || '480p'}
                  onChange={e => setCinemaConfig(prev => ({ ...prev, defaultResolution: e.target.value }))}
                  className="admin-select"
                >
                  <option value="480p">480p Base (Fastest + Lowest Cost · Crisp 1080×1920 Composite)</option>
                  <option value="720p">720p HD Base (Higher Source Detail · Slower Render)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Default Channel Brand Watermark Title
                </label>
                <input
                  type="text"
                  value={cinemaConfig.defaultChannelBrand || ''}
                  onChange={e => setCinemaConfig(prev => ({ ...prev, defaultChannelBrand: e.target.value }))}
                  className="admin-input"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                Default Channel Logo URL (End-Card Badge)
              </label>
              <input
                type="url"
                value={cinemaConfig.defaultLogoUrl || ''}
                onChange={e => setCinemaConfig(prev => ({ ...prev, defaultLogoUrl: e.target.value }))}
                className="admin-input"
                style={{ width: '100%', fontSize: '12px', fontFamily: 'monospace' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', borderTop: '1px solid var(--admin-border-glass)' }}>
              <button
                type="button"
                onClick={handleSaveCinemaConfig}
                disabled={savingCinema}
                className="admin-btn admin-btn-primary"
                style={{ padding: '8px 20px', fontSize: '13px', fontWeight: 800, background: '#d97706' }}
              >
                {savingCinema ? 'Saving...' : '🎬 Save Cinema Studio Config'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE USER QUOTAS */}
      {activeTab === 'users' && (
        <div className="admin-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--admin-text-main)' }}>
                User Daily Quotas & Cooldown Manager
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: 0 }}>
                Live monitor of all users who have generated template videos in the active window. You can instantly reset limits or grant custom capacity.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--admin-text-sub)' }} />
                <input
                  type="text"
                  placeholder="Search user email or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="admin-input"
                  style={{ paddingLeft: '30px', fontSize: '12px', width: '220px' }}
                />
              </div>

              <select
                value={quotaFilter}
                onChange={(e) => setQuotaFilter(e.target.value)}
                className="admin-select"
                style={{ fontSize: '12px' }}
              >
                <option value="all">All Active Users</option>
                <option value="locked">Limit Reached (Locked)</option>
                <option value="available">Quota Available</option>
              </select>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div style={{
              padding: '40px 20px',
              textAlign: 'center',
              borderRadius: '8px',
              background: 'var(--admin-bg-elevated)',
              color: 'var(--admin-text-sub)',
              fontSize: '13px'
            }}>
              <CheckCircle2 size={32} color="var(--admin-accent-green)" style={{ margin: '0 auto 10px auto', display: 'block' }} />
              <strong>No users are currently locked out by the 24-hour daily limit.</strong>
              <p style={{ fontSize: '12px', margin: '4px 0 0 0' }}>
                All registered accounts have available video generations.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="admin-table" style={{ width: '100%', fontSize: '12.5px' }}>
                <thead>
                  <tr>
                    <th>User / Account</th>
                    <th>All-Time / 24h Stats</th>
                    <th>Quota Status</th>
                    <th>Videos with Links</th>
                    <th>Templates Used</th>
                    <th>Last Active</th>
                    <th>Reset Countdown</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.userEmail || u.userId}>
                      <td>
                        <strong style={{ color: 'var(--admin-text-main)' }}>{u.userEmail}</strong>
                        {u.userId && (
                          <div style={{ fontSize: '10.5px', fontFamily: 'var(--admin-font-mono)', color: 'var(--admin-text-sub)' }}>
                            ID: {u.userId}
                          </div>
                        )}
                        {u.isCustomLimit && (
                          <span style={{ fontSize: '10px', color: 'var(--admin-accent-amber)', fontWeight: 700, display: 'block', marginTop: '2px' }}>
                            ★ Custom Override: {u.dailyLimit}/day
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: 'rgba(99, 102, 241, 0.15)',
                            border: '1px solid rgba(99, 102, 241, 0.3)',
                            color: 'var(--admin-accent-purple)',
                            fontWeight: 800,
                            fontSize: '11px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            <Film size={11} /> {u.totalAllTime || u.totalGenerations || u.usedIn24h} Total
                          </span>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            color: u.isLimitReached ? 'var(--admin-accent-red)' : 'var(--admin-accent-green)'
                          }}>
                            ({u.usedIn24h}/{u.dailyLimit} in 24h)
                          </span>
                        </div>
                      </td>
                      <td>
                        {u.isLimitReached ? (
                          <span className="admin-badge admin-badge-warning" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
                            <Lock size={10} style={{ marginRight: '4px' }} /> Locked ({u.usedIn24h}/{u.dailyLimit})
                          </span>
                        ) : (
                          <span className="admin-badge admin-badge-success">
                            <Unlock size={10} style={{ marginRight: '4px' }} /> Available
                          </span>
                        )}
                      </td>
                      <td>
                        {u.completedVideosCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleViewUserVideos(u.userEmail)}
                            className="admin-badge admin-badge-cyan"
                            style={{
                              cursor: 'pointer',
                              border: '1px solid var(--admin-accent-cyan)',
                              background: 'rgba(6, 182, 212, 0.15)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 700
                            }}
                            title="Click to view all generated videos & direct links for this user"
                          >
                            <Video size={12} />
                            {u.completedVideosCount} Video{u.completedVideosCount > 1 ? 's' : ''} ↗
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                            0 links yet
                          </span>
                        )}
                      </td>
                      <td>
                        {u.templateCounts && Object.keys(u.templateCounts).length > 0 ? (
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', maxWidth: '180px' }}>
                            {Object.entries(u.templateCounts).map(([tId, count]) => (
                              <span
                                key={tId}
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  background: 'var(--admin-bg-elevated)',
                                  fontSize: '10px',
                                  fontFamily: 'var(--admin-font-mono)',
                                  color: 'var(--admin-text-sub)'
                                }}
                              >
                                {tId}: {count}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                            {u.lastTemplateTitle || u.lastTemplateId || '—'}
                          </span>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                          {formatTimeAgo(u.lastGeneratedAt)}
                        </span>
                      </td>
                      <td>
                        {u.isLimitReached ? (
                          <span style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '11px', color: 'var(--admin-accent-cyan)' }}>
                            ⏳ {formatCountdown(u.nextResetTime)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--admin-accent-green)', fontSize: '11px' }}>
                            ● Ready now
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleViewUserVideos(u.userEmail)}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: '11px', color: 'var(--admin-accent-cyan)' }}
                            title="View videos generated by this user"
                          >
                            <Play size={11} style={{ marginRight: '3px' }} />
                            Videos
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetUserLimit(u.userEmail, u.userId)}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: '11px', color: 'var(--admin-accent-green)' }}
                            title="Reset this user's daily limit immediately"
                          >
                            <RotateCcw size={11} style={{ marginRight: '3px' }} />
                            Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setOverrideModal({ open: true, userEmail: u.userEmail, limit: u.dailyLimit })}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '4px 7px', fontSize: '11px' }}
                            title="Set custom override capacity"
                          >
                            <Sliders size={11} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GENERATED VIDEOS & DIRECT OUTPUT LINKS */}
      {activeTab === 'videos' && (
        <div>
          {/* Filter & Search Bar */}
          <div className="admin-card" style={{ marginBottom: '16px', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--admin-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Video size={18} color="var(--admin-accent-cyan)" />
                  Autonomous Generated Videos &amp; Direct Output Links
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: 0 }}>
                  Live gallery and direct stream/download links for all autonomous AI videos generated across templates.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => handleLoadLogs(false)}
                  disabled={loadingLogs}
                  className="admin-btn admin-btn-secondary"
                  style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} />
                  Refresh Videos
                </button>
              </div>
            </div>

            {/* Filter Controls Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {/* Search */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--admin-text-sub)' }} />
                <input
                  type="text"
                  placeholder="Search by title, prompt, user..."
                  value={videoSearchQuery}
                  onChange={(e) => setVideoSearchQuery(e.target.value)}
                  className="admin-input"
                  style={{ paddingLeft: '30px', fontSize: '12px', width: '100%' }}
                />
              </div>

              {/* User Selector Dropdown */}
              <div>
                <select
                  value={selectedVideoUser}
                  onChange={(e) => setSelectedVideoUser(e.target.value)}
                  className="admin-select"
                  style={{ width: '100%', fontSize: '12px' }}
                >
                  <option value="ALL">All Users ({uniqueUsersList.length})</option>
                  {uniqueUsersList.map(email => {
                    const uStat = userStats.find(s => (s.userEmail || '').toLowerCase() === email);
                    const count = uStat?.totalGenerations || videos.filter(v => (v.userEmail || '').toLowerCase() === email).length;
                    return (
                      <option key={email} value={email}>
                        {email} ({count} video{count !== 1 ? 's' : ''})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Template Selector Dropdown */}
              <div>
                <select
                  value={selectedVideoTemplate}
                  onChange={(e) => setSelectedVideoTemplate(e.target.value)}
                  className="admin-select"
                  style={{ width: '100%', fontSize: '12px' }}
                >
                  <option value="ALL">All AI Templates</option>
                  {OFFICIAL_TEMPLATES.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.emoji} {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Active Filter Indicator */}
            {(selectedVideoUser !== 'ALL' || selectedVideoTemplate !== 'ALL' || videoSearchQuery) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--admin-border-glass)', fontSize: '12px' }}>
                <span style={{ color: 'var(--admin-text-sub)' }}>Active filters:</span>
                {selectedVideoUser !== 'ALL' && (
                  <span className="admin-badge admin-badge-cyan" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    User: {selectedVideoUser}
                    <button
                      type="button"
                      onClick={() => setSelectedVideoUser('ALL')}
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                    >
                      ×
                    </button>
                  </span>
                )}
                {selectedVideoTemplate !== 'ALL' && (
                  <span className="admin-badge admin-badge-purple" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    Template: {selectedVideoTemplate}
                    <button
                      type="button"
                      onClick={() => setSelectedVideoTemplate('ALL')}
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                    >
                      ×
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => { setSelectedVideoUser('ALL'); setSelectedVideoTemplate('ALL'); setVideoSearchQuery(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--admin-accent-cyan)', cursor: 'pointer', fontSize: '11.5px', textDecoration: 'underline' }}
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>

          {/* Videos Grid */}
          {filteredVideos.length === 0 ? (
            <div className="admin-card" style={{ padding: '50px 20px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
              <Film size={40} color="var(--admin-text-sub)" style={{ margin: '0 auto 12px auto', display: 'block', opacity: 0.5 }} />
              <h4 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--admin-text-main)' }}>
                No generated video links found
              </h4>
              <p style={{ fontSize: '12.5px', margin: 0, maxWidth: '440px', marginInline: 'auto' }}>
                {selectedVideoUser !== 'ALL'
                  ? `No completed videos found for ${selectedVideoUser}. Video links will appear here as soon as n8n finishes rendering.`
                  : 'As users generate autonomous template videos, their MP4 download links and YouTube Shorts will appear here automatically in real time.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              {filteredVideos.map((video, idx) => {
                const isCopied = copiedLink === (video._id || video.id || idx);
                const tpl = OFFICIAL_TEMPLATES.find(t => t.id === video.templateId);

                return (
                  <div
                    key={video._id || video.id || idx}
                    className="admin-card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      padding: '16px',
                      border: '1px solid var(--admin-border-glass)',
                      position: 'relative',
                      overflow: 'hidden'
                    }}
                  >
                    <div>
                      {/* Header row: Template badge + Status */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: tpl ? `${tpl.color}20` : 'rgba(99, 102, 241, 0.15)',
                          color: tpl ? tpl.color : 'var(--admin-accent-cyan)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <span>{tpl?.emoji || '🎬'}</span>
                          {video.templateTitle || tpl?.title || video.templateId}
                        </span>

                        <span className={`admin-badge ${video.videoUrl || video.youtubeUrl ? 'admin-badge-success' : 'admin-badge-warning'}`}>
                          ● {video.status || (video.videoUrl ? 'COMPLETED' : 'PROCESSING')}
                        </span>
                      </div>

                      {/* Video Title */}
                      <h4 style={{
                        fontSize: '14.5px',
                        fontWeight: 800,
                        margin: '0 0 8px 0',
                        color: 'var(--admin-text-main)',
                        lineHeight: 1.35
                      }}>
                        {video.title || 'Autonomous AI Video'}
                      </h4>

                      {/* Creator info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
                        <span>By:</span>
                        <strong style={{ color: 'var(--admin-text-main)' }}>{video.userEmail}</strong>
                        <span>•</span>
                        <span>{formatTimeAgo(video.createdAt)}</span>
                      </div>

                      {/* Prompt / Topic */}
                      <div style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: 'var(--admin-bg-elevated)',
                        fontSize: '11.5px',
                        color: 'var(--admin-text-sub)',
                        marginBottom: '12px',
                        lineHeight: 1.4,
                        maxHeight: '60px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        <strong style={{ color: 'var(--admin-text-main)', display: 'block', fontSize: '10.5px', textTransform: 'uppercase', marginBottom: '2px' }}>
                          Story Topic / Prompt:
                        </strong>
                        {video.prompt || 'Autonomous AI Script Brainstorming'}
                      </div>

                      {/* Channel / Destination */}
                      {video.channelTitle ? (
                        <div style={{ fontSize: '11px', color: 'var(--admin-accent-amber)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span>📺 Published to:</span>
                          <strong>{video.channelTitle}</strong>
                        </div>
                      ) : (
                        <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', marginBottom: '12px' }}>
                          <span>💾 Delivery: Direct MP4 Download</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons Row */}
                    <div style={{ paddingTop: '12px', borderTop: '1px solid var(--admin-border-glass)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {video.videoUrl ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => setPreviewVideo(video)}
                            className="admin-btn admin-btn-primary"
                            style={{ flex: 1, padding: '6px 10px', fontSize: '11.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                          >
                            <Play size={12} />
                            Watch Video
                          </button>

                          <a
                            href={video.videoUrl}
                            target="_blank"
                            rel="noreferrer"
                            download
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '6px 10px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                            title="Direct MP4 Download"
                          >
                            <Download size={12} />
                            MP4
                          </a>

                          <button
                            type="button"
                            onClick={() => handleCopyLink(video.videoUrl, video._id || video.id || idx)}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '6px 8px', fontSize: '11.5px' }}
                            title="Copy Direct MP4 Link"
                          >
                            {isCopied ? <Check size={12} color="var(--admin-accent-green)" /> : <Copy size={12} />}
                          </button>
                        </div>
                      ) : (
                        <div style={{
                          padding: '8px',
                          borderRadius: '6px',
                          background: 'rgba(234, 179, 8, 0.08)',
                          border: '1px solid rgba(234, 179, 8, 0.2)',
                          fontSize: '11px',
                          color: 'var(--admin-accent-amber)',
                          textAlign: 'center'
                        }}>
                          ⏳ Rendering in background pipeline...
                        </div>
                      )}

                      {video.youtubeUrl && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <a
                            href={video.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="admin-btn admin-btn-secondary"
                            style={{
                              flex: 1,
                              padding: '5px 10px',
                              fontSize: '11px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              textDecoration: 'none',
                              color: 'var(--admin-accent-red)',
                              borderColor: 'rgba(239, 68, 68, 0.3)'
                            }}
                          >
                            <Share2 size={12} />
                            Watch on YouTube ↗
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(video.youtubeUrl, `yt-${video._id || idx}`)}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '5px 8px', fontSize: '11px' }}
                            title="Copy YouTube Short Link"
                          >
                            {copiedLink === `yt-${video._id || idx}` ? <Check size={11} color="var(--admin-accent-green)" /> : <Copy size={11} />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: TEMPLATE PIPELINES GRID */}
      {activeTab === 'templates' && (
        <div>
          {/* Category Filter Tabs */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' }}>
            {['All', 'World Mysteries', 'True Stories', 'Horror & Paranormal', 'POV Vlogger', 'Serial Drama', 'Historical Stories', 'Space & Tech'].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategoryFilter(cat)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '9999px',
                  background: activeCategoryFilter === cat ? 'var(--admin-accent-cyan)' : 'var(--admin-bg-elevated)',
                  color: activeCategoryFilter === cat ? '#000' : 'var(--admin-text-main)',
                  border: '1px solid var(--admin-border-glass)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Templates Grid */}
          <div className="admin-grid admin-grid-3" style={{ marginBottom: '24px' }}>
            {filteredTemplates.map(t => (
              <div key={t.id} className="admin-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '28px' }}>{t.emoji}</span>
                      <div>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                          {t.title}
                        </h3>
                        <span style={{ fontSize: '11px', color: 'var(--admin-accent-cyan)', fontWeight: 600 }}>
                          {t.category}
                        </span>
                      </div>
                    </div>
                    <span className={`admin-badge ${t.status === 'ACTIVE' ? 'admin-badge-success' : 'admin-badge-warning'}`}>
                      ● {t.status}
                    </span>
                  </div>

                  <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', lineHeight: 1.4, margin: '0 0 12px 0' }}>
                    {t.desc}
                  </p>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '8px',
                    padding: '8px',
                    borderRadius: '8px',
                    background: 'var(--admin-bg-elevated)',
                    marginBottom: '12px',
                    fontSize: '11px',
                    textAlign: 'center'
                  }}>
                    <div>
                      <div style={{ color: 'var(--admin-text-sub)' }}>DURATION</div>
                      <div style={{ fontWeight: 800, color: 'var(--admin-text-main)' }}>{t.duration || '75s+'}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--admin-text-sub)' }}>SCENES</div>
                      <div style={{ fontWeight: 800, color: 'var(--admin-text-main)' }}>{t.scenes || '5 Scenes'}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--admin-text-sub)' }}>QUALITY</div>
                      <div style={{ fontWeight: 800, color: 'var(--admin-text-main)' }}>{t.resolution || '1080p'}</div>
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    AI Brain: <strong style={{ color: 'var(--admin-text-main)' }}>{t.aiBrain || 'Claude Haiku 4.5 & Gemini'}</strong>
                  </div>

                  {t.n8nWorkflowId && (
                    <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', marginBottom: '8px' }}>
                      n8n Workflow ID: <strong style={{ fontFamily: 'var(--admin-font-mono)', color: 'var(--admin-accent-purple)' }}>{t.n8nWorkflowId}</strong>
                    </div>
                  )}

                  <div style={{
                    padding: '6px 8px',
                    borderRadius: '6px',
                    background: 'rgba(0,0,0,0.2)',
                    fontSize: '10.5px',
                    fontFamily: 'var(--admin-font-mono)',
                    color: 'var(--admin-text-sub)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    Webhook: {t.webhook}
                  </div>
                </div>

                <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--admin-border-glass)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(t)}
                      className={`admin-btn ${t.status === 'ACTIVE' ? 'admin-btn-secondary' : 'admin-btn-primary'}`}
                      style={{ padding: '5px 12px', fontSize: '12px' }}
                    >
                      {t.status === 'ACTIVE' ? 'Pause Pipeline' : 'Activate Pipeline'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTemplateModal({ open: true, data: { ...t } })}
                      className="admin-btn admin-btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      title="Edit template webhook, description, status or metadata"
                    >
                      <Edit3 size={12} />
                      Edit
                    </button>
                  </div>

                  {t.youtubeUrl && (
                    <a
                      href={t.youtubeUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        fontSize: '11.5px',
                        color: 'var(--admin-accent-cyan)',
                        textDecoration: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontWeight: 600
                      }}
                    >
                      Watch Short ↗
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: REAL-TIME GENERATION LOGS */}
      {activeTab === 'logs' && (
        <div className="admin-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 8px',
                  borderRadius: '9999px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: 'var(--admin-accent-green)',
                  fontSize: '11px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}>
                  <span style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: 'var(--admin-accent-green)',
                    boxShadow: '0 0 8px var(--admin-accent-green)'
                  }} />
                  Live Realtime Feed
                </span>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  Autonomous Generation Activity Feed
                </h3>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: 0 }}>
                Realtime incoming stream from MongoDB Atlas <code>template_generations</code> &amp; <code>threads</code> collections.
                {autoRefreshInterval > 0 && ` Auto-syncing every ${autoRefreshInterval}s.`} Last synced: {lastRefreshedAt.toLocaleTimeString()}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {/* Polling Interval Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>Sync:</span>
                <select
                  value={autoRefreshInterval}
                  onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
                  className="admin-select"
                  style={{ fontSize: '11.5px', padding: '4px 8px' }}
                >
                  <option value={5}>Every 5s (Fast)</option>
                  <option value={10}>Every 10s (Optimal)</option>
                  <option value={30}>Every 30s</option>
                  <option value={0}>Manual Only (Paused)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => handleLoadLogs(false)}
                disabled={loadingLogs}
                className="admin-btn admin-btn-secondary"
                style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} />
                Reload Feed
              </button>
            </div>
          </div>

          {/* Live Filter Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '14px' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--admin-text-sub)' }} />
              <input
                type="text"
                placeholder="Filter logs by user, prompt, title..."
                value={logsSearchQuery}
                onChange={(e) => setLogsSearchQuery(e.target.value)}
                className="admin-input"
                style={{ paddingLeft: '30px', fontSize: '12px', width: '100%' }}
              />
            </div>

            <select
              value={logsTemplateFilter}
              onChange={(e) => setLogsTemplateFilter(e.target.value)}
              className="admin-select"
              style={{ fontSize: '12px' }}
            >
              <option value="ALL">All Templates</option>
              {OFFICIAL_TEMPLATES.map(t => (
                <option key={t.id} value={t.id}>{t.emoji} {t.title}</option>
              ))}
            </select>

            <select
              value={logsStatusFilter}
              onChange={(e) => setLogsStatusFilter(e.target.value)}
              className="admin-select"
              style={{ fontSize: '12px' }}
            >
              <option value="ALL">All Statuses</option>
              <option value="completed">Completed / With Link</option>
              <option value="pending">Dispatched / Rendering</option>
            </select>
          </div>

          {/* Logs Table */}
          {loadingLogs && logs.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
              Streaming live logs from MongoDB Atlas...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
              No generation logs match the current filters.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="admin-table" style={{ width: '100%', fontSize: '12px' }}>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>User / Account</th>
                    <th>Template</th>
                    <th>Custom Story Prompt</th>
                    <th>Delivery Channel</th>
                    <th>Output Links</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log, idx) => {
                    const hasVideo = !!log.videoUrl;
                    const hasYt = !!log.youtubeUrl;
                    const stUp = String(log.status || '').toUpperCase();
                    const isFailed = ['FAILED', 'RENDER_FAILED', 'ERROR'].includes(stUp);
                    const isTimeout = stUp === 'EXECUTION_TIMEOUT' || stUp === 'TIMEOUT';
                    const isCancelled = stUp === 'CANCELLED';
                    return (
                      <tr key={log._id || log.id || idx}>
                        <td style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '11px', whiteSpace: 'nowrap' }}>
                          <div>{new Date(log.createdAt).toLocaleTimeString()}</div>
                          <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>
                            {formatTimeAgo(log.createdAt)}
                          </div>
                        </td>
                        <td>
                          <strong style={{ color: 'var(--admin-text-main)' }}>{log.userEmail || 'anonymous'}</strong>
                          {log.threadId && (
                            <div style={{ fontSize: '10px', fontFamily: 'var(--admin-font-mono)', color: 'var(--admin-text-sub)' }}>
                              {log.threadId}
                            </div>
                          )}
                        </td>
                        <td>
                          <span style={{ fontWeight: 600 }}>{log.templateTitle || log.templateId}</span>
                        </td>
                        <td style={{ maxWidth: '240px' }} title={log.errorMessage || log.prompt}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {log.prompt || <em style={{ color: 'var(--admin-text-sub)' }}>Autonomous Brainstorm</em>}
                          </div>
                          {(isFailed || isTimeout) && log.errorMessage && (
                            <div style={{ fontSize: '10px', color: isTimeout ? 'var(--admin-accent-amber)' : 'var(--admin-accent-red)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                              {log.failedNode ? `[${log.failedNode}] ` : ''}{log.errorMessage}
                            </div>
                          )}
                        </td>
                        <td>
                          {log.channelTitle ? (
                            <span style={{ color: 'var(--admin-accent-amber)', fontWeight: 600 }}>
                              📺 {log.channelTitle}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--admin-text-sub)' }}>
                              Direct Download
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                            {hasVideo ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewVideo(log)}
                                  className="admin-badge admin-badge-cyan"
                                  style={{ cursor: 'pointer', padding: '3px 6px', fontSize: '10.5px', border: '1px solid var(--admin-accent-cyan)', background: 'transparent' }}
                                  title="Preview Video"
                                >
                                  <Play size={10} style={{ marginRight: '2px' }} /> Play
                                </button>
                                <a
                                  href={log.videoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  download
                                  className="admin-badge admin-badge-cyan"
                                  style={{ padding: '3px 6px', fontSize: '10.5px', textDecoration: 'none' }}
                                  title="Direct MP4 Download"
                                >
                                  <Download size={10} />
                                </a>
                              </>
                            ) : (isFailed || isTimeout || isCancelled) ? (
                              <span style={{ fontSize: '10.5px', color: isFailed ? 'var(--admin-accent-red)' : 'var(--admin-text-sub)' }}>
                                {log.refunded ? '💸 Refunded' : '— No output'}
                              </span>
                            ) : (
                              <span style={{ fontSize: '10.5px', color: 'var(--admin-accent-amber)' }}>
                                ⏳ Rendering
                              </span>
                            )}

                            {hasYt && (
                              <a
                                href={log.youtubeUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  fontSize: '10.5px',
                                  color: 'var(--admin-accent-red)',
                                  fontWeight: 700,
                                  textDecoration: 'none',
                                  marginLeft: '4px'
                                }}
                              >
                                YouTube ↗
                              </a>
                            )}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              (hasVideo || hasYt || stUp === 'COMPLETED') && !isFailed && !isTimeout
                                ? 'admin-badge-success'
                                : 'admin-badge-warning'
                            }`}
                            style={isFailed ? { background: 'rgba(239, 68, 68, 0.16)', color: '#ef4444' } : undefined}
                          >
                            ● {log.status || (hasVideo ? 'COMPLETED' : 'dispatched')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: AUTONOMOUS 24-HOUR AUTOMATIONS GOVERNANCE */}
      {activeTab === 'automations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Automation KPI Cards */}
          <div className="admin-grid admin-grid-4">
            <div className="admin-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Active Autopilots
                </span>
                <Clock size={16} color="var(--admin-accent-green)" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--admin-accent-green)' }}>
                {automationsStats.active || 0}
                {automationsStats.quotaBlocked > 0 && (
                  <span style={{ fontSize: '12px', color: 'var(--admin-accent-amber)', marginLeft: '8px' }}>
                    ({automationsStats.quotaBlocked} quota-deferred)
                  </span>
                )}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                Daily trigger-clock synced with quota engine
              </span>
            </div>

            <div className="admin-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Paused / Completed
                </span>
                <Pause size={16} color="var(--admin-accent-amber)" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--admin-accent-amber)' }}>
                {automationsStats.paused || 0}
                <span style={{ fontSize: '14px', color: 'var(--admin-text-sub)', marginLeft: '6px' }}>
                  / {automationsStats.completed || 0} done
                </span>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                {automationsStats.total || 0} total scheduled slots
              </span>
            </div>

            <div className="admin-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Automated Runs Executed
                </span>
                <Film size={16} color="var(--admin-accent-cyan)" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>
                {automationsStats.totalAutomatedUploads || 0}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                Tracked across scheduled slots
              </span>
            </div>

            <div className="admin-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Queued Custom Topics
                </span>
                <ListOrdered size={16} color="var(--admin-accent-purple, #8b5cf6)" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: '#c084fc' }}>
                {automationsStats.totalQueuedTopics || 0}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                Pending in upcoming day queues
              </span>
            </div>
          </div>

          {/* Automations Control Card */}
          <div className="admin-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--admin-text-main)' }}>
                  User Autonomous Schedules &amp; Real-Time Quota Sync ({automations.length})
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--admin-text-sub)', margin: 0 }}>
                  Live 2-way synchronized view of every user&apos;s schedules, trigger clocks, template sub-modes, audio settings, and effective quota-aligned runtimes.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {/* Search */}
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--admin-text-sub)' }} />
                  <input
                    type="text"
                    placeholder="Search email, schedule name, channel..."
                    value={autoSearchQuery}
                    onChange={(e) => setAutoSearchQuery(e.target.value)}
                    className="admin-input"
                    style={{ paddingLeft: '32px', width: '230px', height: '32px', fontSize: '12px' }}
                  />
                </div>

                {/* Status Filter */}
                <div style={{ display: 'flex', gap: '4px', background: 'var(--admin-bg-dark)', padding: '2px', borderRadius: '8px', border: '1px solid var(--admin-border-glass)', flexWrap: 'wrap' }}>
                  {[
                    { id: 'ALL', label: 'ALL' },
                    { id: 'ACTIVE', label: 'ACTIVE' },
                    { id: 'QUOTA_BLOCKED', label: 'QUOTA BLOCKED' },
                    { id: 'PAUSED', label: 'PAUSED' },
                    { id: 'COMPLETED', label: 'COMPLETED' }
                  ].map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setAutoStatusFilter(st.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        background: autoStatusFilter === st.id ? 'var(--admin-accent-cyan)' : 'transparent',
                        color: autoStatusFilter === st.id ? '#000' : 'var(--admin-text-sub)',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {/* Run Due Schedules */}
                <button
                  type="button"
                  onClick={handleAdminTriggerCron}
                  disabled={triggeringCron || loadingAutomations}
                  className="admin-btn admin-btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '32px',
                    fontSize: '12px',
                    background: 'linear-gradient(135deg, #10b981, #06b6d4)',
                    border: 'none',
                    color: '#000',
                    fontWeight: 700
                  }}
                  title="Scan and execute all due or newly unlocked schedules now"
                >
                  <Zap size={13} className={triggeringCron ? 'animate-spin' : ''} />
                  {triggeringCron ? 'Processing Due...' : '⚡ Run Due / Unlocked'}
                </button>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={() => fetchAutomations(false)}
                  disabled={loadingAutomations}
                  className="admin-btn admin-btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', fontSize: '12px' }}
                >
                  <RefreshCw size={13} className={loadingAutomations ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Automations Table */}
            {loadingAutomations && automations.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px auto', display: 'block' }} />
                <span>Loading autonomous user schedules &amp; quota telemetry from MongoDB Atlas...</span>
              </div>
            ) : automations.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                <Clock size={32} style={{ margin: '0 auto 12px auto', opacity: 0.4, display: 'block' }} />
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--admin-text-main)' }}>No Automations Configured Yet</div>
                <div style={{ fontSize: '12px', marginTop: '4px' }}>
                  Users can add schedules via the AI Templates page to auto-generate and publish daily.
                </div>
              </div>
            ) : (
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>User, Plan &amp; YouTube</th>
                      <th>Schedule &amp; Mode Settings</th>
                      <th>Progress &amp; Daily Quota</th>
                      <th>Audio &amp; Delivery</th>
                      <th>Status</th>
                      <th>Trigger Clock &amp; Effective Run</th>
                      <th style={{ textAlign: 'right' }}>Master Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {automations
                      .filter(item => {
                        if (autoStatusFilter === 'QUOTA_BLOCKED') {
                          if (!item.quotaSync?.quotaBlocked) return false;
                        } else if (autoStatusFilter !== 'ALL' && item.status !== autoStatusFilter) {
                          return false;
                        }
                        if (autoSearchQuery) {
                          const q = autoSearchQuery.toLowerCase();
                          return (
                            (item.userEmail || '').toLowerCase().includes(q) ||
                            (item.channelTitle || '').toLowerCase().includes(q) ||
                            (item.templateId || '').toLowerCase().includes(q) ||
                            (item.name || '').toLowerCase().includes(q)
                          );
                        }
                        return true;
                      })
                      .map(auto => {
                        const tplMeta = OFFICIAL_TEMPLATES.find(t => t.id === auto.templateId);
                        const displayTemplate = tplMeta ? `${tplMeta.emoji} ${tplMeta.title}` : (auto.templateId || 'AI Template');
                        const displaySpecs = tplMeta?.tagline || '75s+ · 5 Scenes · 1080p';
                        const completedDays = Number(auto.completedDays || 0);
                        const totalDays = Number(auto.totalDays || 0);
                        const isInfinite = totalDays <= 0;
                        const pct = isInfinite ? 100 : Math.min(100, Math.round((completedDays / totalDays) * 100));
                        const queuedTopics = Array.isArray(auto.upcomingTopics) ? auto.upcomingTopics : [];

                        const uQuota = auto.userQuota || {};
                        const qSync = auto.quotaSync || {};
                        const quotaBlocked = Boolean(qSync.quotaBlocked);
                        const effIso = qSync.effectiveNextRunAt || auto.nextRunAt;

                        const formatNextBadge = (isoStr) => {
                          if (!isoStr) return { text: 'Not Scheduled', due: false };
                          const diff = new Date(isoStr).getTime() - Date.now();
                          if (diff <= 0) return { text: 'Due Now', due: true };
                          const hours = Math.floor(diff / 3600000);
                          const mins = Math.floor((diff % 3600000) / 60000);
                          return { text: `In ${hours}h ${mins}m`, due: false };
                        };

                        const schedBadge = formatNextBadge(auto.nextRunAt);
                        const effBadge = formatNextBadge(effIso);
                        let effClockFormatted = '';
                        if (effIso) {
                          try {
                            effClockFormatted = new Intl.DateTimeFormat('en-US', {
                              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                              timeZone: auto.timezone || 'Asia/Kolkata'
                            }).format(new Date(effIso));
                          } catch (_) {}
                        }

                        // Resolve exact sub-mode summary matching user's selection
                        let subModeSummary = '🧠 AI Auto-Brainstorm';
                        if (auto.templateId === 'islamic-stories-60s') {
                          if (auto.islamic60sStoryMode === 'series') subModeSummary = `📖 60s Series: ${auto.islamic60sSeriesId || 'Next Part'}`;
                          else if (auto.islamic60sStoryMode === 'custom') subModeSummary = `✍️ Custom: "${(auto.islamic60sCustomTopic || '').slice(0, 32)}"`;
                          else subModeSummary = '🎲 Random 60s Library';
                        } else if (auto.templateId === 'islamic-stories-60s-cinema') {
                          if (auto.islamic60sCinemaStoryMode === 'series') subModeSummary = `🎬 Cinema Series: ${auto.islamic60sCinemaSeriesId || 'Next Part'}`;
                          else if (auto.islamic60sCinemaStoryMode === 'custom') subModeSummary = `🎬 Cinema Custom: "${(auto.islamic60sCinemaCustomTopic || '').slice(0, 32)}"`;
                          else subModeSummary = '🎬 Random Cinema Library';
                        } else if (auto.templateId === 'what-actually-happens') {
                          subModeSummary = auto.whatActuallyHappensStoryMode === 'custom'
                            ? `✍️ Custom Sim: "${(auto.whatActuallyHappensCustomTopic || '').slice(0, 32)}"`
                            : '🎲 Random 45s 3D Sim Library';
                        } else if (auto.templateId === 'could-you-survive') {
                          subModeSummary = auto.couldYouSurviveStoryMode === 'custom'
                            ? `✍️ Custom Survival: "${(auto.couldYouSurviveCustomTopic || '').slice(0, 32)}"`
                            : '🧭 Random 30-Scenario Survival Library';
                        } else if (auto.templateId === 'kannada-survival-science') {
                          subModeSummary = auto.kannadaSurvivalScienceStoryMode === 'custom'
                            ? `✍️ Custom Kannada: "${(auto.kannadaSurvivalScienceCustomTopic || '').slice(0, 32)}"`
                            : '🛡️ Random Kannada 3D Library (ಕನ್ನಡ)';
                        } else if (auto.templateId === 'kannada-epic-mythology') {
                          subModeSummary = auto.kannadaEpicMythologyStoryMode === 'custom'
                            ? `✍️ Custom Mythology: "${(auto.kannadaEpicMythologyCustomTopic || '').slice(0, 32)}"`
                            : '🔱 Random Kannada Mythology Library (ಕನ್ನಡ)';
                        } else if (auto.templateId === 'islamic-stories-hindi') {
                          if (auto.islamicStoryMode === 'series') subModeSummary = `📖 Series: ${auto.islamicSeriesId || 'ISL-SER-001'}`;
                          else if (auto.islamicStoryMode === 'season') subModeSummary = `🌙 Season: ${auto.islamicSeasonTag || 'ramadan'}`;
                          else if (auto.islamicStoryMode === 'custom') subModeSummary = `✍️ Custom: "${(auto.islamicCustomTopic || '').slice(0, 32)}"`;
                          else subModeSummary = '🎲 Random Hadith/Quran Library';
                        } else if (auto.templateId === 'time-travel-influencer') {
                          subModeSummary = auto.timeTravelStoryMode === 'custom'
                            ? `✍️ Custom: "${(auto.timeTravelTopic || '').slice(0, 32)}"`
                            : `⏳ ${auto.timeTravelSeriesMode === 'continue' ? `Continue ${auto.timeTravelSeriesId || 'Series'}` : 'Master Library'}`;
                        } else if (auto.templateId === 'family-micro-drama') {
                          subModeSummary = auto.familyEpisodeMode === 'custom'
                            ? `✍️ Custom Drama: "${(auto.familyCustomTopic || '').slice(0, 32)}"`
                            : '🎭 Sequential Season 1 Ep';
                        } else if (queuedTopics.length > 0) {
                          subModeSummary = `📋 ${queuedTopics.length} Topic(s): "${queuedTopics[0].slice(0, 28)}"`;
                        } else if (auto.topic) {
                          subModeSummary = `🎯 Topic: "${auto.topic.slice(0, 30)}"`;
                        }

                        const voiceObj = VOICES.find(v => v.id === auto.voiceId || v.elevenLabsId === auto.voiceId);
                        const hasMultiSlotConflict = (uQuota.enforceDailyLimit !== false) && uQuota.dailyLimit > 0 && (auto.userActiveSlots || 0) > uQuota.dailyLimit;

                        return (
                          <tr key={auto.id || auto._id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{
                                  width: '32px', height: '32px', borderRadius: '50%',
                                  background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(239,68,68,0.2))',
                                  border: '1px solid var(--admin-border-glass)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: '13px', fontWeight: 800, color: 'var(--admin-text-main)', flexShrink: 0
                                }}>
                                  {auto.channelAvatar ? (
                                    <img src={auto.channelAvatar} alt="avatar" style={{ width: '100%', height: '100%', borderRadius: '50%' }} />
                                  ) : (
                                    (auto.userEmail || 'U').charAt(0).toUpperCase()
                                  )}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                                      {auto.channelTitle || 'No Channel Connected'}
                                    </span>
                                    <span style={{ fontSize: '9.5px', padding: '1px 6px', borderRadius: '99px', background: 'rgba(99,102,241,0.16)', color: '#a5b4fc', fontWeight: 700, textTransform: 'uppercase' }}>
                                      {auto.userPlanName || auto.userPlan || 'Starter'} · {auto.userActiveSlots || 0}/{auto.maxActiveSlots || 1} slots
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                                    {auto.userEmail}
                                  </div>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '2px', flexWrap: 'wrap' }}>
                                    {auto.hasChannel && auto.tokenValid ? (
                                      <span style={{ fontSize: '9.5px', color: 'var(--admin-accent-green)', fontWeight: 700 }}>
                                        ● YT OAuth Valid
                                      </span>
                                    ) : (
                                      <span style={{ fontSize: '9.5px', color: 'var(--admin-accent-red)', fontWeight: 700 }}>
                                        ● Token Re-auth Needed
                                      </span>
                                    )}
                                    {hasMultiSlotConflict && (
                                      <span style={{ fontSize: '9.5px', color: 'var(--admin-accent-amber)', fontWeight: 700 }} title="User has more ACTIVE schedule slots than their daily limit permits.">
                                        ⚠ {auto.userActiveSlots} active &gt; {uQuota.dailyLimit}/day cap
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td style={{ maxWidth: '240px' }}>
                              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>
                                {auto.name || 'Scheduled Autopilot'}
                              </div>
                              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', marginTop: '1px' }}>
                                {displayTemplate}
                              </div>
                              <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>
                                {displaySpecs}
                              </div>
                              <div style={{
                                marginTop: '4px', display: 'inline-block', padding: '2px 7px', borderRadius: '5px',
                                background: 'rgba(139, 92, 246, 0.14)', border: '1px solid rgba(139, 92, 246, 0.25)',
                                color: '#c4b5fd', fontSize: '10px', fontWeight: 600, maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                              }} title={subModeSummary}>
                                {subModeSummary}
                              </div>
                            </td>

                            <td style={{ minWidth: '145px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, marginBottom: '3px' }}>
                                <span style={{ color: 'var(--admin-accent-cyan)' }}>Day {completedDays}</span>
                                <span style={{ color: 'var(--admin-text-sub)' }}>{isInfinite ? 'Ongoing (∞)' : `of ${totalDays} Days`}</span>
                              </div>
                              <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.08)', borderRadius: '99px', overflow: 'hidden', marginBottom: '6px' }}>
                                <div style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  background: auto.status === 'ACTIVE'
                                    ? 'linear-gradient(90deg, #10b981, #06b6d4)'
                                    : 'rgba(245, 158, 11, 0.7)',
                                  borderRadius: '99px'
                                }} />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() => setOverrideModal({ open: true, userEmail: auto.userEmail, limit: uQuota.dailyLimit ?? 1 })}
                                  title="Click to customize this user's daily quota limit"
                                  style={{
                                    padding: '2px 6px', borderRadius: '5px', cursor: 'pointer',
                                    background: uQuota.isLimitReached ? 'rgba(239,68,68,0.16)' : 'rgba(16,185,129,0.14)',
                                    border: `1px solid ${uQuota.isLimitReached ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
                                    color: uQuota.isLimitReached ? '#ef4444' : '#10b981',
                                    fontSize: '10px', fontWeight: 700
                                  }}
                                >
                                  Quota: {uQuota.usedToday || 0}/{uQuota.dailyLimit === 0 ? '∞' : (uQuota.dailyLimit ?? 1)} ({uQuota.limitWindow === 'calendar' ? 'UTC' : '24h'})
                                </button>
                                {uQuota.isLimitReached && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetUserLimit(auto.userEmail, auto.userId)}
                                    title="Reset this user's daily quota & wake any deferred schedule immediately"
                                    style={{
                                      padding: '2px 6px', borderRadius: '5px', cursor: 'pointer',
                                      background: 'rgba(245,158,11,0.16)', border: '1px solid rgba(245,158,11,0.4)',
                                      color: 'var(--admin-accent-amber)', fontSize: '10px', fontWeight: 700
                                    }}
                                  >
                                    ↺ Reset
                                  </button>
                                )}
                              </div>
                            </td>

                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '10.5px' }}>
                                <span style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                                  padding: '2px 7px', borderRadius: '6px',
                                  background: 'var(--admin-bg-dark)', border: '1px solid var(--admin-border-glass)',
                                  fontWeight: 700, color: 'var(--admin-text-main)', width: 'fit-content'
                                }}>
                                  🎙️ {voiceObj?.name || auto.voiceId || 'adam'} · {auto.voiceSpeed || 1.20}x · {auto.voiceModel || DEFAULT_VOICE_MODEL}
                                </span>
                                <span style={{ color: 'var(--admin-text-sub)' }}>
                                  🎵 {auto.musicId && auto.musicId !== 'none' ? `${auto.musicId} (${Math.round((auto.musicVolume ?? 0.08) * 100)}%)` : 'Voiceover Only'}
                                </span>
                                <span style={{ color: auto.autoUploadToYouTube !== false ? 'var(--admin-accent-green)' : 'var(--admin-text-sub)', fontWeight: 600 }}>
                                  {auto.autoUploadToYouTube !== false ? '📺 Auto-Upload: ON' : '📥 Download Only'}
                                </span>
                              </div>
                            </td>

                            <td>
                              <span className={`admin-badge ${
                                auto.status === 'ACTIVE'
                                  ? 'admin-badge-success'
                                  : auto.status === 'COMPLETED'
                                    ? 'admin-badge-info'
                                    : 'admin-badge-warning'
                              }`}>
                                ● {auto.status || 'PAUSED'}
                              </span>
                              {quotaBlocked && (
                                <div style={{ fontSize: '10px', color: qSync.quotaBlockType === 'MAINTENANCE' ? '#ef4444' : 'var(--admin-accent-amber)', fontWeight: 700, marginTop: '4px' }}>
                                  ⏳ {qSync.quotaBlockType === 'MAINTENANCE' ? 'Maintenance Deferred' : 'Quota Deferred'}
                                </div>
                              )}
                            </td>

                            <td style={{ minWidth: '165px' }}>
                              <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
                                ⏰ {auto.scheduleTime || '09:00'} <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>({auto.timezone || 'UTC'})</span>
                              </div>
                              {quotaBlocked ? (
                                <>
                                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--admin-accent-amber)', marginTop: '2px' }} title={qSync.quotaBlockReason}>
                                    Effective: {effClockFormatted || effBadge.text} ({effBadge.text})
                                  </div>
                                  <div style={{ fontSize: '9.5px', color: 'var(--admin-text-sub)' }}>
                                    Clock target: {schedBadge.text}
                                  </div>
                                </>
                              ) : (
                                <div style={{ fontSize: '11px', fontWeight: 700, color: schedBadge.due ? 'var(--admin-accent-green)' : 'var(--admin-accent-cyan)', marginTop: '2px' }}>
                                  Next: {effClockFormatted ? `${effClockFormatted} (${schedBadge.text})` : schedBadge.text}
                                </div>
                              )}
                              {auto.lastRunAt && (
                                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '1px' }}>
                                  Last run: {formatTimeAgo(auto.lastRunAt)}
                                </div>
                              )}
                            </td>

                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleAdminToggleAutomation(auto.id || auto._id, auto.status)}
                                  className="admin-btn admin-btn-secondary"
                                  title={auto.status === 'ACTIVE' ? 'Pause Automation' : 'Resume Automation'}
                                  style={{
                                    padding: '5px 8px', fontSize: '11px',
                                    color: auto.status === 'ACTIVE' ? 'var(--admin-accent-amber)' : 'var(--admin-accent-green)',
                                    borderColor: auto.status === 'ACTIVE' ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.4)'
                                  }}
                                >
                                  {auto.status === 'ACTIVE' ? <Pause size={12} /> : <Play size={12} />}
                                  {auto.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleAdminRunNow(auto.id || auto._id, auto.userEmail)}
                                  className="admin-btn admin-btn-primary"
                                  title="Admin Instant Run (bypasses daily quota lock)"
                                  style={{ padding: '5px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Zap size={11} />
                                  Run Now
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditAutoModal({
                                      open: true,
                                      data: {
                                        ...auto,
                                        scheduleTime: auto.scheduleTime || '09:00',
                                        timezone: auto.timezone || 'Asia/Kolkata',
                                        recalculateFromClock: true,
                                        nextRunAtOverride: false,
                                        upcomingTopicsText: (auto.upcomingTopics || []).join('\n')
                                      }
                                    });
                                  }}
                                  className="admin-btn admin-btn-secondary"
                                  title="Edit automation schedule clock, template modes, audio & topics"
                                  style={{ padding: '5px 7px' }}
                                >
                                  <Edit3 size={12} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setViewHistoryModal({ open: true, data: auto })}
                                  className="admin-btn admin-btn-secondary"
                                  title="View reconciled generation history & error logs"
                                  style={{ padding: '5px 7px' }}
                                >
                                  <Film size={12} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleAdminDeleteAutomation(auto.id || auto._id, auto.userEmail)}
                                  className="admin-btn admin-btn-secondary"
                                  title="Delete automation"
                                  style={{ padding: '5px 7px', color: 'var(--admin-accent-red)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Video Preview Player Modal */}
      {previewVideo && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '640px', padding: '20px', background: '#0e121a', border: '1px solid var(--admin-border-glass)' }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--admin-accent-cyan)', fontWeight: 700, textTransform: 'uppercase' }}>
                  {previewVideo.templateTitle || 'Autonomous AI Video'}
                </span>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '2px 0 0 0', color: '#fff' }}>
                  {previewVideo.title || 'Generated AI Video'}
                </h3>
                <p style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', margin: '2px 0 0 0' }}>
                  Generated for <strong>{previewVideo.userEmail}</strong> • {formatTimeAgo(previewVideo.createdAt)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="admin-btn admin-btn-secondary"
                style={{ padding: '4px 8px', borderRadius: '50%' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Video Player */}
            <div style={{ borderRadius: '8px', overflow: 'hidden', background: '#000', marginBottom: '14px' }}>
              {previewVideo.videoUrl ? (
                <video
                  src={previewVideo.videoUrl}
                  controls
                  autoPlay
                  style={{ width: '100%', maxHeight: '55vh', display: 'block' }}
                />
              ) : previewVideo.youtubeUrl ? (
                <div style={{ padding: '30px', textAlign: 'center' }}>
                  <p style={{ color: '#fff', marginBottom: '12px' }}>This video is published directly to YouTube Shorts.</p>
                  <a
                    href={previewVideo.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn admin-btn-primary"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} /> Open on YouTube
                  </a>
                </div>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                  No video link available for playback.
                </div>
              )}
            </div>

            {/* Prompt breakdown */}
            {previewVideo.prompt && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.04)',
                fontSize: '11.5px',
                color: 'var(--admin-text-sub)',
                marginBottom: '14px',
                maxHeight: '60px',
                overflowY: 'auto'
              }}>
                <strong style={{ color: '#fff', fontSize: '11px', display: 'block', marginBottom: '2px' }}>Story Prompt / Hook:</strong>
                {previewVideo.prompt}
              </div>
            )}

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {previewVideo.videoUrl && (
                <>
                  <a
                    href={previewVideo.videoUrl}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="admin-btn admin-btn-primary"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none', fontSize: '12px' }}
                  >
                    <Download size={13} /> Download MP4
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyLink(previewVideo.videoUrl, 'modal-mp4')}
                    className="admin-btn admin-btn-secondary"
                    style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    {copiedLink === 'modal-mp4' ? <Check size={13} color="var(--admin-accent-green)" /> : <Copy size={13} />}
                    Copy MP4 Link
                  </button>
                </>
              )}

              {previewVideo.youtubeUrl && (
                <a
                  href={previewVideo.youtubeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="admin-btn admin-btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none', fontSize: '12px', color: 'var(--admin-accent-red)' }}
                >
                  <Share2 size={13} /> YouTube Short ↗
                </a>
              )}

              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="admin-btn admin-btn-secondary"
                style={{ fontSize: '12px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom User Override Modal */}
      {overrideModal.open && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '440px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 8px 0', color: 'var(--admin-text-main)' }}>
              Custom Daily Quota Override
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '0 0 14px 0' }}>
              Override the standard 24-hour limit specifically for <strong>{overrideModal.userEmail}</strong>.
            </p>

            <form onSubmit={handleApplyUserOverride} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
                  Daily Allowed Videos
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={overrideModal.limit}
                  onChange={(e) => setOverrideModal(prev => ({ ...prev, limit: parseInt(e.target.value) || 0 }))}
                  className="admin-input"
                  style={{ width: '100%' }}
                  placeholder="Set 0 for unlimited, or e.g. 5"
                />
                <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                  Enter 0 for unlimited daily generations, or a specific number (e.g. 5).
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="admin-btn admin-btn-primary" style={{ flex: 1 }}>
                  Save Custom Limit
                </button>
                <button
                  type="button"
                  onClick={() => setOverrideModal({ open: false, userEmail: '', limit: 1 })}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Template Wizard Modal */}
      {showWizard && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '520px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 14px 0' }}>
              Deploy New Autonomous Video Template
            </h3>
            <form onSubmit={handleCreateTemplate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Template Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Deep Space & Cosmic Wonders"
                  value={newTemplate.title}
                  onChange={(e) => setNewTemplate(prev => ({ ...prev, title: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Emoji Icon
                  </label>
                  <input
                    type="text"
                    value={newTemplate.emoji}
                    onChange={(e) => setNewTemplate(prev => ({ ...prev, emoji: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Niche Category
                  </label>
                  <select
                    value={newTemplate.category}
                    onChange={(e) => setNewTemplate(prev => ({ ...prev, category: e.target.value }))}
                    className="admin-select"
                  >
                    <option value="World Mysteries">World Mysteries</option>
                    <option value="True Stories">True Stories</option>
                    <option value="Horror & Paranormal">Horror & Paranormal</option>
                    <option value="Space & Tech">Space & Tech</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  n8n Webhook Endpoint
                </label>
                <input
                  type="text"
                  value={newTemplate.webhook}
                  onChange={(e) => setNewTemplate(prev => ({ ...prev, webhook: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Description & Story Arc
                </label>
                <textarea
                  rows={3}
                  value={newTemplate.desc}
                  onChange={(e) => setNewTemplate(prev => ({ ...prev, desc: e.target.value }))}
                  className="admin-textarea"
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-primary" style={{ flex: 1 }}>
                  {saving ? 'Saving...' : 'Deploy to MongoDB Atlas'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWizard(false)}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Automation Parameters Modal */}
      {editAutoModal.open && editAutoModal.data && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 2px 0', color: 'var(--admin-text-main)' }}>
                  Edit Autonomous Schedule &amp; User Settings
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                  User: <strong>{editAutoModal.data.userEmail}</strong>
                  {editAutoModal.data.userQuota && (
                    <>
                      {' '}· Quota:{' '}
                      <strong style={{ color: editAutoModal.data.userQuota.isLimitReached ? '#ef4444' : '#10b981' }}>
                        {editAutoModal.data.userQuota.usedToday || 0}/{editAutoModal.data.userQuota.dailyLimit === 0 ? '∞' : (editAutoModal.data.userQuota.dailyLimit ?? 1)}
                      </strong>
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditAutoModal({ open: false, data: null })}
                className="admin-btn admin-btn-secondary"
                style={{ padding: '4px 8px', borderRadius: '50%' }}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveEditAutomation} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Schedule Name */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Schedule Name (Synced with User&apos;s Slot Switcher)
                </label>
                <input
                  type="text"
                  value={editAutoModal.data.name || ''}
                  onChange={(e) => setEditAutoModal(prev => ({
                    ...prev,
                    data: { ...prev.data, name: e.target.value }
                  }))}
                  placeholder="e.g. Morning Islamic Shorts"
                  className="admin-input"
                />
              </div>

              {/* Template & Status */}
              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Active Template Pipeline
                  </label>
                  <select
                    value={editAutoModal.data.templateId || 'world-mysteries'}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, templateId: e.target.value }
                    }))}
                    className="admin-select"
                  >
                    <option value="world-mysteries">🛸 World Mysteries & Paranormal [75s+]</option>
                    <option value="last-24-hours">⏳ Last 24 Hours [True Stories - 75s+]</option>
                    <option value="3am-horror">👻 3-AM Horror & Paranormal [75s+]</option>
                    <option value="time-travel-influencer">⏳ Time Travel Influencer [75s Native Voice & Series]</option>
                    <option value="family-micro-drama">🎭 Ghar Ki Kahani [Family Drama - 75s]</option>
                    <option value="islamic-stories-hindi">🕌 Islamic Stories [Hindi - 75s]</option>
                    <option value="islamic-stories-60s">🕌 Islamic Stories 60s [Hindi - 60s · 4 Scenes]</option>
                    <option value="islamic-stories-60s-cinema">🎬 Islamic Stories 60s — Film-Grade Cinema [v2.0 · 4 Scenes]</option>
                    <option value="what-actually-happens">🔬 What Actually Happens [3D Sim - 45s · 4 Scenes · English]</option>
                    <option value="could-you-survive">🧭 Could You Survive? [3D Tactical Survival - 45s · 4 Scenes · English]</option>
                    <option value="kannada-survival-science">🛡️ Kannada Survival &amp; Science [3D Sim - 45s · 4 Scenes · ಕನ್ನಡ]</option>
                    <option value="kannada-epic-mythology">🔱 Kannada Epic Mythology &amp; Puranas [3D Cinematic - 45s · 4 Scenes · ಕನ್ನಡ]</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Automation Status
                  </label>
                  <select
                    value={editAutoModal.data.status || 'ACTIVE'}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, status: e.target.value }
                    }))}
                    className="admin-select"
                  >
                    <option value="ACTIVE">ACTIVE (Running on schedule)</option>
                    <option value="PAUSED">PAUSED (Do not execute)</option>
                    <option value="COMPLETED">COMPLETED (Finished run)</option>
                  </select>
                </div>
              </div>

              {/* Master Timing & Autonomous Scheduling Controls */}
              <div style={{
                background: 'rgba(6, 182, 212, 0.05)',
                border: '1px solid rgba(6, 182, 212, 0.25)',
                borderRadius: '8px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} color="var(--admin-accent-cyan)" />
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--admin-accent-cyan)', textTransform: 'uppercase' }}>
                      Trigger Clock, Timezone &amp; Schedule Controls
                    </span>
                  </div>
                  <span style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>
                    Anchored Clock Sync
                  </span>
                </div>

                {/* User's Clock Time & Timezone */}
                <div className="admin-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Daily Trigger Time (24h Clock)
                    </label>
                    <input
                      type="time"
                      value={editAutoModal.data.scheduleTime || '09:00'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: {
                          ...prev.data,
                          scheduleTime: e.target.value || '09:00',
                          recalculateFromClock: true,
                          nextRunAtOverride: false
                        }
                      }))}
                      className="admin-input"
                      style={{ fontSize: '12px', fontWeight: 700 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Schedule Timezone
                    </label>
                    <select
                      value={editAutoModal.data.timezone || 'Asia/Kolkata'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: {
                          ...prev.data,
                          timezone: e.target.value,
                          recalculateFromClock: true,
                          nextRunAtOverride: false
                        }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      {Array.from(new Set([
                        editAutoModal.data.timezone,
                        'Asia/Kolkata',
                        'Asia/Calcutta',
                        'Asia/Karachi',
                        'Asia/Dubai',
                        'Asia/Dhaka',
                        'Asia/Singapore',
                        'Europe/London',
                        'Europe/Berlin',
                        'America/New_York',
                        'America/Chicago',
                        'America/Los_Angeles',
                        'UTC'
                      ].filter(Boolean))).map(tz => (
                        <option key={tz} value={tz}>{tz}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="admin-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Execution Interval (Frequency)
                    </label>
                    <select
                      value={editAutoModal.data.intervalHours || 24}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, intervalHours: parseInt(e.target.value, 10) || 24, recalculateFromClock: true, nextRunAtOverride: false }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value={24}>Every 24 Hours (Once Daily - Anchored)</option>
                      <option value={12}>Every 12 Hours (Twice Daily)</option>
                      <option value={6}>Every 6 Hours (4x Daily)</option>
                      <option value={2}>Every 2 Hours (High Frequency)</option>
                      <option value={1}>Every 1 Hour (Test / Hourly Frequency)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Exact Next Run Override (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocal(editAutoModal.data.nextRunAt)}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: {
                          ...prev.data,
                          nextRunAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                          recalculateFromClock: false,
                          nextRunAtOverride: true
                        }
                      }))}
                      className="admin-input"
                      style={{ fontSize: '12px' }}
                    />
                  </div>
                </div>

                {/* Quick Schedule Trigger */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditAutoModal(prev => ({
                          ...prev,
                          data: {
                            ...prev.data,
                            nextRunAt: new Date(Date.now() - 60000).toISOString(),
                            recalculateFromClock: false,
                            nextRunAtOverride: true
                          }
                        }));
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: '1px solid rgba(16, 185, 129, 0.4)',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: 'var(--admin-accent-green)',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      ⚡ Set Due Now
                    </button>
                    {editAutoModal.data.userQuota?.isLimitReached && (
                      <button
                        type="button"
                        onClick={() => handleResetUserLimit(editAutoModal.data.userEmail, editAutoModal.data.userId)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid rgba(245, 158, 11, 0.4)',
                          background: 'rgba(245, 158, 11, 0.12)',
                          color: 'var(--admin-accent-amber)',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        ↺ Unlock User Quota
                      </button>
                    )}
                  </div>
                  <span style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>
                    {editAutoModal.data.nextRunAtOverride
                      ? 'Using manual Next Run override on save'
                      : 'Recalculates next trigger cleanly from Daily Clock'}
                  </span>
                </div>
              </div>

              {/* Duration & Progress */}
              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Total Days to Run (0 = Ongoing/Infinite)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    value={editAutoModal.data.totalDays ?? 7}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, totalDays: parseInt(e.target.value) || 0 }
                    }))}
                    className="admin-input"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Completed Days Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    value={editAutoModal.data.completedDays ?? 0}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, completedDays: parseInt(e.target.value) || 0 }
                    }))}
                    className="admin-input"
                  />
                </div>
              </div>

              {/* Narration Voice & Speed */}
              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Narration Voice
                  </label>
                  <select
                    value={editAutoModal.data.voiceId || 'adam'}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, voiceId: e.target.value, elevenLabsVoiceId: e.target.value }
                    }))}
                    className="admin-select"
                  >
                    {editAutoModal.data.voiceId && !VOICES.some(v => v.id === editAutoModal.data.voiceId || v.elevenLabsId === editAutoModal.data.voiceId) && (
                      <option value={editAutoModal.data.voiceId}>
                        🎙️ Current Voice: {editAutoModal.data.voiceId}
                      </option>
                    )}
                    {VOICES.map(v => (
                      <option key={v.id} value={v.elevenLabsId || v.id}>
                        🎙️ {v.name} ({v.gender || 'Narrator'})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editAutoModal.data.voiceId || ''}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, voiceId: e.target.value.trim(), elevenLabsVoiceId: e.target.value.trim() }
                    }))}
                    placeholder="Custom Voice / ElevenLabs Voice ID"
                    className="admin-input"
                    style={{ marginTop: '4px', fontSize: '11px', fontFamily: 'monospace' }}
                  />
                </div>

                <div>
                  <VoiceSpeedControl
                    value={editAutoModal.data.voiceSpeed || 1.20}
                    onChange={(val) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, voiceSpeed: val }
                    }))}
                    compact
                    accentColor="#06b6d4"
                    label="Narration Speed (0.50x–4.00x)"
                  />
                </div>
              </div>

              <div style={{ marginTop: '-2px' }}>
                <VoiceEngineControls
                  voiceId={editAutoModal.data.voiceId || ''}
                  voiceModel={editAutoModal.data.voiceModel || DEFAULT_VOICE_MODEL}
                  onVoiceModelChange={(val) => setEditAutoModal(prev => ({
                    ...prev,
                    data: { ...prev.data, voiceModel: val }
                  }))}
                  enableAudioTags={editAutoModal.data.enableAudioTags !== false}
                  onEnableAudioTagsChange={(val) => setEditAutoModal(prev => ({
                    ...prev,
                    data: { ...prev.data, enableAudioTags: val }
                  }))}
                  compact
                  accentColor="#06b6d4"
                />
              </div>

              {/* Background Music & Volume */}
              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Background Music Track
                  </label>
                  <select
                    value={editAutoModal.data.musicId || 'none'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditAutoModal(prev => ({
                        ...prev,
                        data: {
                          ...prev.data,
                          musicId: val,
                          musicVolume: val === 'none' ? 0 : (prev.data.musicVolume || 0.08)
                        }
                      }));
                    }}
                    className="admin-select"
                  >
                    <option value="none">🎙️ No Background Music (Voiceover Only)</option>
                    <option value="mystery2">🌑 Deep Investigation Mystery (mystery2)</option>
                    <option value="synth">⚡ Cyberpunk Synthwave Pulse (synth)</option>
                    <option value="ambient">🧘 Lo-Fi Ambient Dreams (ambient)</option>
                    <option value="indian">🎻 Cultural & Emotional Strings (indian)</option>
                    <option value="action">⚔️ Tension Time Pulse (action)</option>
                    <option value="piano">🎹 Heartfelt Piano Reflection (piano)</option>
                    <option value="playful">🎉 Joyful Bright Beats (playful)</option>
                    <option value="corporate">💼 Inspiring Visionary Ambient (corporate)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Music Volume ({((editAutoModal.data.musicId === 'none' ? 0 : (editAutoModal.data.musicVolume ?? 0.08)) * 100).toFixed(0)}%)
                  </label>
                  <select
                    disabled={editAutoModal.data.musicId === 'none'}
                    value={editAutoModal.data.musicId === 'none' ? 0 : (editAutoModal.data.musicVolume ?? 0.08)}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, musicVolume: parseFloat(e.target.value) || 0 }
                    }))}
                    className="admin-select"
                  >
                    <option value="0">0% (Muted / Pure Narration)</option>
                    <option value="0.04">4% (Subtle Whisper)</option>
                    <option value="0.08">8% (Standard Background)</option>
                    <option value="0.12">12% (Audible & Rich)</option>
                    <option value="0.16">16% (High Dynamic)</option>
                    <option value="0.25">25% (Heavy)</option>
                  </select>
                </div>
              </div>

              {/* Dynamic Template-Specific Customizations */}
              {editAutoModal.data.templateId === 'what-actually-happens' && (
                <div style={{
                  background: 'rgba(6, 182, 212, 0.06)',
                  border: '1px solid rgba(6, 182, 212, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🔬</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#06b6d4', textTransform: 'uppercase' }}>
                      What Actually Happens Customizations (45s · 4 Scenes · English)
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Simulation Mode (Random Library or Custom Topic)
                    </label>
                    <select
                      value={editAutoModal.data.whatActuallyHappensStoryMode || 'random'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, whatActuallyHappensStoryMode: e.target.value }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value="random">🎲 Random Library (Anti-Repeat Physics Topics)</option>
                      <option value="custom">✍️ Custom Simulation Topic</option>
                    </select>
                  </div>

                  {(editAutoModal.data.whatActuallyHappensStoryMode || 'random') === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Simulation Topic (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.whatActuallyHappensCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, whatActuallyHappensCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="e.g. What actually happens if you hold a piece of a neutron star in your hand?"
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {editAutoModal.data.templateId === 'could-you-survive' && (
                <div style={{
                  background: 'rgba(249, 115, 22, 0.06)',
                  border: '1px solid rgba(249, 115, 22, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🧭</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#f97316', textTransform: 'uppercase' }}>
                      Could You Survive? Customizations (45s · 4 Scenes · English)
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Survival Mode (Random Library or Custom Topic)
                    </label>
                    <select
                      value={editAutoModal.data.couldYouSurviveStoryMode || 'random'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, couldYouSurviveStoryMode: e.target.value }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value="random">🧭 Random Library (30 Verified Survival Scenarios)</option>
                      <option value="custom">✍️ Custom Survival Scenario</option>
                    </select>
                  </div>

                  {(editAutoModal.data.couldYouSurviveStoryMode || 'random') === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Survival Scenario (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.couldYouSurviveCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, couldYouSurviveCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="e.g., Trapped in a sinking car underwater or caught in an ocean rip current"
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {editAutoModal.data.templateId === 'kannada-survival-science' && (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.06)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🛡️</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#10b981', textTransform: 'uppercase' }}>
                      Kannada Survival &amp; Science (45s · 4 Scenes · ಕನ್ನಡ)
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Mode (Random Library or Custom Kannada Topic)
                    </label>
                    <select
                      value={editAutoModal.data.kannadaSurvivalScienceStoryMode || 'random'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, kannadaSurvivalScienceStoryMode: e.target.value }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value="random">🛡️ Random Library (Kannada Survival &amp; Science)</option>
                      <option value="custom">✍️ Custom Kannada Topic</option>
                    </select>
                  </div>

                  {(editAutoModal.data.kannadaSurvivalScienceStoryMode || 'random') === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Kannada / Science Topic (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.kannadaSurvivalScienceCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, kannadaSurvivalScienceCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="e.g., ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ಏನು ಮಾಡಬೇಕು? or What happens if an elevator cable snaps?"
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {editAutoModal.data.templateId === 'kannada-epic-mythology' && (
                <div style={{
                  background: 'rgba(245, 158, 11, 0.06)',
                  border: '1px solid rgba(245, 158, 11, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🔱</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase' }}>
                      Kannada Epic Mythology &amp; Puranas (45s · 4 Scenes · ಕನ್ನಡ)
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Mode (Random Library or Custom Purana Topic)
                    </label>
                    <select
                      value={editAutoModal.data.kannadaEpicMythologyStoryMode || 'random'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, kannadaEpicMythologyStoryMode: e.target.value }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value="random">🔱 Random Library (Kannada Epic Mythology &amp; Puranas)</option>
                      <option value="custom">✍️ Custom Purana / Mythology Topic</option>
                    </select>
                  </div>

                  {(editAutoModal.data.kannadaEpicMythologyStoryMode || 'random') === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Kannada Mythology Topic (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.kannadaEpicMythologyCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, kannadaEpicMythologyCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="e.g., ಕರ್ಣನ ಕವಚ ಕುಂಡಲದ ರಹಸ್ಯ, ಬರ್ಬರೀಕನ ಮೂರು ಬಾಣಗಳ ಶಕ್ತಿ, ಗೋಕರ್ಣದ ಆತ್ಮಲಿಂಗದ ಕಥೆ"
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {editAutoModal.data.templateId === 'islamic-stories-60s-cinema' && (
                <div style={{
                  background: 'rgba(245, 158, 11, 0.06)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🎬</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase' }}>
                      Film-Grade Cinema Studio Customizations
                    </span>
                  </div>

                  <div className="admin-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Story Mode (Cinema)
                      </label>
                      <select
                        value={editAutoModal.data.islamic60sCinemaStoryMode || 'random'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamic60sCinemaStoryMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="random">🎲 Random Library (60s Sheet)</option>
                        <option value="series">📖 Multi-Part Series (60s Series Tab)</option>
                        <option value="custom">✍️ Custom Story Topic</option>
                      </select>
                    </div>

                    {editAutoModal.data.islamic60sCinemaStoryMode === 'series' && (
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                          Multi-Part Series
                        </label>
                        {islamic60sSeriesList.length > 0 ? (
                          <select
                            value={editAutoModal.data.islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || ''}
                            onChange={(e) => setEditAutoModal(prev => ({
                              ...prev,
                              data: { ...prev.data, islamic60sCinemaSeriesId: e.target.value }
                            }))}
                            className="admin-select"
                            style={{ fontSize: '12px' }}
                          >
                            {islamic60sSeriesList.map(s => (
                              <option key={s.seriesId} value={s.seriesId}>
                                {s.title} ({s.readyParts ?? s.totalParts ?? 0}/{s.totalParts ?? '?'} Parts Ready)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={editAutoModal.data.islamic60sCinemaSeriesId || ''}
                            onChange={(e) => setEditAutoModal(prev => ({
                              ...prev,
                              data: { ...prev.data, islamic60sCinemaSeriesId: e.target.value }
                            }))}
                            placeholder="Series ID"
                            className="admin-input"
                            style={{ fontSize: '12px' }}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {editAutoModal.data.islamic60sCinemaStoryMode === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Cinema Topic (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.islamic60sCinemaCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamic60sCinemaCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="Enter custom story idea for Film-Grade Cinema..."
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Custom Character Anchor Image URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={editAutoModal.data.islamic60sCinemaCharImageUrl || ''}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, islamic60sCinemaCharImageUrl: e.target.value }
                      }))}
                      placeholder="https://example.com/character.jpg"
                      className="admin-input"
                      style={{ fontSize: '12px' }}
                    />
                  </div>
                </div>
              )}

              {editAutoModal.data.templateId === 'islamic-stories-60s' && (
                <div style={{
                  background: 'rgba(13, 148, 136, 0.06)',
                  border: '1px solid rgba(13, 148, 136, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🕌</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#14b8a6', textTransform: 'uppercase' }}>
                      Islamic Stories 60s Pipeline Customizations
                    </span>
                  </div>

                  <div className="admin-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Story Mode (60s)
                      </label>
                      <select
                        value={editAutoModal.data.islamic60sStoryMode || 'random'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamic60sStoryMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="random">🎲 Random Library (60s Sheet)</option>
                        <option value="series">📖 Multi-Part Series (60s Series Tab)</option>
                        <option value="custom">✍️ Custom Story Topic</option>
                      </select>
                    </div>

                    {editAutoModal.data.islamic60sStoryMode === 'series' && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)' }}>
                            Multi-Part Series (60s Series Tab)
                          </label>
                          <button
                            type="button"
                            onClick={() => fetchIslamic60sSeriesAdmin(true)}
                            disabled={loading60sMeta}
                            style={{ background: 'transparent', border: 'none', color: '#14b8a6', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                          >
                            {loading60sMeta ? 'Syncing...' : '↻ Sync 60s Sheet'}
                          </button>
                        </div>
                        {islamic60sSeriesList.length > 0 ? (
                          <select
                            value={editAutoModal.data.islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || ''}
                            onChange={(e) => setEditAutoModal(prev => ({
                              ...prev,
                              data: { ...prev.data, islamic60sSeriesId: e.target.value }
                            }))}
                            className="admin-select"
                            style={{ fontSize: '12px' }}
                          >
                            {islamic60sSeriesList.map(s => (
                              <option key={s.seriesId} value={s.seriesId}>
                                {s.title} ({s.readyParts ?? s.totalParts ?? 0}/{s.totalParts ?? '?'} Parts Ready)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={editAutoModal.data.islamic60sSeriesId || ''}
                            onChange={(e) => setEditAutoModal(prev => ({
                              ...prev,
                              data: { ...prev.data, islamic60sSeriesId: e.target.value }
                            }))}
                            placeholder="Enter 60s Series ID (e.g. ISL60-SER-001)"
                            className="admin-input"
                            style={{ fontSize: '12px' }}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {editAutoModal.data.islamic60sStoryMode === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom 60s Story Topic (max 1500 chars)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.islamic60sCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamic60sCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="Enter custom 60s story topic..."
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Custom Character Photo URL (Optional Anchor)
                    </label>
                    <input
                      type="url"
                      value={editAutoModal.data.islamic60sCharImageUrl || ''}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, islamic60sCharImageUrl: e.target.value }
                      }))}
                      placeholder="https://example.com/character.jpg"
                      className="admin-input"
                      style={{ fontSize: '12px' }}
                    />
                  </div>
                </div>
              )}

              {editAutoModal.data.templateId === 'islamic-stories-hindi' && (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.05)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🕌</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--admin-accent-green)', textTransform: 'uppercase' }}>
                      Islamic Stories Pipeline Customizations
                    </span>
                  </div>

                  <div className="admin-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Story Mode
                      </label>
                      <select
                        value={editAutoModal.data.islamicStoryMode || 'random'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamicStoryMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="random">🎲 Daily Auto-Curated Library (60+ Stories)</option>
                        <option value="season">🌙 Festive Islamic Seasons</option>
                        <option value="series">📖 Multi-Part Sacred Storyline</option>
                        <option value="custom">✍️ Custom Miracle / Story Topic</option>
                      </select>
                    </div>

                    {editAutoModal.data.islamicStoryMode === 'season' && (
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                          Festive Season Theme
                        </label>
                        <select
                          value={editAutoModal.data.islamicSeasonTag || 'ramadan'}
                          onChange={(e) => setEditAutoModal(prev => ({
                            ...prev,
                            data: { ...prev.data, islamicSeasonTag: e.target.value }
                          }))}
                          className="admin-select"
                          style={{ fontSize: '12px' }}
                        >
                          <option value="ramadan">🌙 Ramadan Reflections</option>
                          <option value="laylatul_qadr">✨ Laylatul Qadr Miracles</option>
                          <option value="prophet_miracles">📜 Miracles of the Prophets</option>
                          <option value="sahaba_stories">⚔️ Companion Chronicles (Sahaba)</option>
                          <option value="sacred_battles">🛡️ Sacred Historic Battles</option>
                          <option value="friday_special">🕌 Jummah Virtues</option>
                          <option value="golden_age">🔬 Islamic Golden Age</option>
                          <option value="seerah_ethics">❤️ Character of Rasulullah ﷺ</option>
                        </select>
                      </div>
                    )}

                    {editAutoModal.data.islamicStoryMode === 'series' && (
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                          Multi-Part Series
                        </label>
                        <select
                          value={editAutoModal.data.islamicSeriesId || 'ISL-SER-001'}
                          onChange={(e) => setEditAutoModal(prev => ({
                            ...prev,
                            data: { ...prev.data, islamicSeriesId: e.target.value }
                          }))}
                          className="admin-select"
                          style={{ fontSize: '12px' }}
                        >
                          <option value="ISL-SER-001">Ashab al-Kahf (People of the Cave - 20 Parts)</option>
                          <option value="ISL-SER-002">Prophet Yusuf (AS): Patience to King (20 Parts)</option>
                          <option value="ISL-SER-003">Prophet Musa (AS) vs Pharaoh (20 Parts)</option>
                          <option value="ISL-SER-004">Maryam (AS) & Prophet Isa (AS) (20 Parts)</option>
                          <option value="ISL-SER-005">Al-Isra wal-Miraj Journey (20 Parts)</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {editAutoModal.data.islamicStoryMode === 'custom' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)' }}>
                          Custom Story Topic or Miracle
                        </label>
                        <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>
                          {(editAutoModal.data.islamicCustomTopic || '').length}/1500
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={editAutoModal.data.islamicCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, islamicCustomTopic: e.target.value.slice(0, 1500) }
                        }))}
                        placeholder="Enter custom story or miracle topic..."
                        className="admin-input"
                        style={{ fontSize: '12px', width: '100%', resize: 'vertical' }}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Storyteller Character Face Image URL (Optional Anchor Reference)
                    </label>
                    <input
                      type="url"
                      value={editAutoModal.data.islamicCharImageUrl || ''}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, islamicCharImageUrl: e.target.value }
                      }))}
                      placeholder="Enter storyteller character photo URL..."
                      className="admin-input"
                      style={{ fontSize: '12px' }}
                    />
                    {editAutoModal.data.islamicCharImageUrl && (
                      <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img
                          src={editAutoModal.data.islamicCharImageUrl}
                          alt="Character preview"
                          style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', border: '1px solid rgba(16,185,129,0.4)' }}
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                        <span style={{ fontSize: '10.5px', color: 'var(--admin-accent-green)' }}>
                          ✓ Storyteller anchor face active
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {editAutoModal.data.templateId === 'time-travel-influencer' && (
                <div style={{
                  background: 'rgba(99, 102, 241, 0.05)',
                  border: '1px solid rgba(99, 102, 241, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>⏳</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase' }}>
                      Time Travel Influencer Customizations
                    </span>
                  </div>

                  <div className="admin-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Story Mode
                      </label>
                      <select
                        value={editAutoModal.data.timeTravelStoryMode || 'library'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelStoryMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="library">🏛️ Curated Historical Library</option>
                        <option value="custom">✍️ Custom Historical Era / Destination</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Series Continuity Mode
                      </label>
                      <select
                        value={editAutoModal.data.timeTravelSeriesMode || 'new'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelSeriesMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="new">🆕 Standalone Episode</option>
                        <option value="continue">📺 Continue Multi-Part Series</option>
                      </select>
                    </div>
                  </div>

                  {editAutoModal.data.timeTravelStoryMode === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Era / Time Travel Destination
                      </label>
                      <input
                        type="text"
                        value={editAutoModal.data.timeTravelTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelTopic: e.target.value }
                        }))}
                        placeholder="Enter custom historical destination or era..."
                        className="admin-input"
                        style={{ fontSize: '12px' }}
                      />
                    </div>
                  )}

                  {editAutoModal.data.timeTravelSeriesMode === 'continue' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Series ID / Identifier
                      </label>
                      <input
                        type="text"
                        value={editAutoModal.data.timeTravelSeriesId || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelSeriesId: e.target.value }
                        }))}
                        placeholder="Enter series ID code..."
                        className="admin-input"
                        style={{ fontSize: '12px' }}
                      />
                    </div>
                  )}

                  <div className="admin-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Influencer Gender
                      </label>
                      <select
                        value={editAutoModal.data.timeTravelGender || 'auto'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelGender: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="auto">Auto / Match Voice</option>
                        <option value="female">Female Host</option>
                        <option value="male">Male Host</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Character Face Mode
                      </label>
                      <select
                        value={editAutoModal.data.timeTravelCharacterMode || 'random'}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelCharacterMode: e.target.value }
                        }))}
                        className="admin-select"
                        style={{ fontSize: '12px' }}
                      >
                        <option value="random">🎲 AI Generated Influencer Face</option>
                        <option value="upload">📸 Custom Host Image Reference</option>
                      </select>
                    </div>
                  </div>

                  {editAutoModal.data.timeTravelCharacterMode === 'upload' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Influencer Face Image URL
                      </label>
                      <input
                        type="url"
                        value={editAutoModal.data.timeTravelCharImageUrl || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, timeTravelCharImageUrl: e.target.value }
                        }))}
                        placeholder="Enter host face image URL..."
                        className="admin-input"
                        style={{ fontSize: '12px' }}
                      />
                      {editAutoModal.data.timeTravelCharImageUrl && (
                        <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <img
                            src={editAutoModal.data.timeTravelCharImageUrl}
                            alt="Influencer preview"
                            style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', border: '1px solid rgba(99,102,241,0.4)' }}
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                          <span style={{ fontSize: '10.5px', color: '#818cf8' }}>
                            ✓ Host face anchor active
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {editAutoModal.data.templateId === 'family-micro-drama' && (
                <div style={{
                  background: 'rgba(236, 72, 153, 0.05)',
                  border: '1px solid rgba(236, 72, 153, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🎭</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#f472b6', textTransform: 'uppercase' }}>
                      Ghar Ki Kahani (Family Drama) Customizations
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Episode Progression Mode
                    </label>
                    <select
                      value={editAutoModal.data.familyEpisodeMode || 'next'}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, familyEpisodeMode: e.target.value }
                      }))}
                      className="admin-select"
                      style={{ fontSize: '12px' }}
                    >
                      <option value="next">📺 Auto-Advance Season 1 (Episodic Arc)</option>
                      <option value="custom">✍️ Custom Family Drama Scenario</option>
                    </select>
                  </div>

                  {editAutoModal.data.familyEpisodeMode === 'custom' && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                        Custom Family Drama Scenario Brief
                      </label>
                      <textarea
                        rows={2}
                        value={editAutoModal.data.familyCustomTopic || ''}
                        onChange={(e) => setEditAutoModal(prev => ({
                          ...prev,
                          data: { ...prev.data, familyCustomTopic: e.target.value }
                        }))}
                        placeholder="Enter custom family scenario brief..."
                        className="admin-textarea"
                        style={{ fontSize: '12px' }}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                      Family Cast Portrait Photo URL (Optional Anchor Reference)
                    </label>
                    <input
                      type="url"
                      value={editAutoModal.data.familyCastPhotoUrl || ''}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, familyCastPhotoUrl: e.target.value }
                      }))}
                      placeholder="Enter family cast portrait image URL..."
                      className="admin-input"
                      style={{ fontSize: '12px' }}
                    />
                    {editAutoModal.data.familyCastPhotoUrl && (
                      <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img
                          src={editAutoModal.data.familyCastPhotoUrl}
                          alt="Family cast preview"
                          style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', border: '1px solid rgba(236,72,153,0.4)' }}
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                        <span style={{ fontSize: '10.5px', color: '#f472b6' }}>
                          ✓ Family cast anchor active
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {['world-mysteries', 'last-24-hours', '3am-horror'].includes(editAutoModal.data.templateId) && (
                <div style={{
                  background: 'rgba(139, 92, 246, 0.05)',
                  border: '1px solid rgba(139, 92, 246, 0.25)',
                  borderRadius: '8px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>🔍</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#c084fc', textTransform: 'uppercase' }}>
                      Specific Topic or Focus Angle (Optional)
                    </span>
                  </div>

                  <input
                    type="text"
                    value={editAutoModal.data.topic || ''}
                    onChange={(e) => setEditAutoModal(prev => ({
                      ...prev,
                      data: { ...prev.data, topic: e.target.value }
                    }))}
                    placeholder="Enter custom topic (leave blank for AI auto-research)..."
                    className="admin-input"
                    style={{ fontSize: '12px' }}
                  />
                </div>
              )}

              {/* YouTube Auto-Upload & Target Channel */}
              <div style={{
                background: 'rgba(239, 68, 68, 0.05)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: '8px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                    <input
                      type="checkbox"
                      checked={editAutoModal.data.autoUploadToYouTube !== false}
                      onChange={(e) => setEditAutoModal(prev => ({
                        ...prev,
                        data: { ...prev.data, autoUploadToYouTube: e.target.checked }
                      }))}
                      style={{ width: '16px', height: '16px', accentColor: '#ef4444' }}
                    />
                    Auto-Upload to YouTube Shorts directly after generation
                  </label>
                  <span style={{ fontSize: '10.5px', color: editAutoModal.data.tokenValid ? 'var(--admin-accent-green)' : 'var(--admin-accent-amber)', fontWeight: 700 }}>
                    {editAutoModal.data.tokenValid ? '● YT OAuth Valid' : '● Re-Auth Required'}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                  Target Channel: <strong>{editAutoModal.data.channelTitle || 'No Channel Attached'}</strong> ({editAutoModal.data.selectedChannelId || editAutoModal.data.userEmail})
                </div>
              </div>

              {/* Upcoming Topics Queue */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Upcoming Topics Queue (One topic per line)
                </label>
                <textarea
                  rows={4}
                  value={editAutoModal.data.upcomingTopicsText || ''}
                  onChange={(e) => setEditAutoModal(prev => ({
                    ...prev,
                    data: { ...prev.data, upcomingTopicsText: e.target.value }
                  }))}
                  placeholder="Enter upcoming custom topics here (one per day). If left empty, AI auto-brainstorms."
                  className="admin-textarea"
                  style={{ fontFamily: 'monospace', fontSize: '12px' }}
                />
                <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                  Each automated run consumes the first topic from this queue. When empty, AI auto-researches a viral topic.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" className="admin-btn admin-btn-primary" style={{ flex: 1 }}>
                  Save Schedule & Customizations
                </button>
                <button
                  type="button"
                  onClick={() => setEditAutoModal({ open: false, data: null })}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Automation History & Video Links Modal */}
      {viewHistoryModal.open && viewHistoryModal.data && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '720px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexShrink: 0 }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 2px 0', color: 'var(--admin-text-main)' }}>
                  24h Automation History & Video Links
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                  User: <strong>{viewHistoryModal.data.userEmail}</strong> • Channel: <strong>{viewHistoryModal.data.channelTitle}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewHistoryModal({ open: false, data: null })}
                className="admin-btn admin-btn-secondary"
                style={{ padding: '4px 8px', borderRadius: '50%' }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', minHeight: '200px' }}>
              {(!viewHistoryModal.data.topicsHistory || viewHistoryModal.data.topicsHistory.length === 0) ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                  <Film size={28} style={{ margin: '0 auto 10px auto', opacity: 0.4, display: 'block' }} />
                  <div>No automated videos have been executed yet for this schedule.</div>
                  <div style={{ fontSize: '11.5px', marginTop: '4px' }}>Click "Run Now" in the automations table to dispatch the first run.</div>
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Day #</th>
                      <th>Topic / Concept</th>
                      <th>Executed At</th>
                      <th>Target Channel</th>
                      <th>Links & Video</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewHistoryModal.data.topicsHistory.slice().reverse().map((item, idx) => {
                      const stUp = String(item.status || '').toUpperCase();
                      const upUp = String(item.uploadStatus || '').toUpperCase();
                      const isUploadFailed = upUp === 'FAILED' || stUp === 'UPLOAD_FAILED';
                      const isTimeout = stUp === 'EXECUTION_TIMEOUT' || stUp === 'TIMEOUT';
                      const isFailed = !isUploadFailed && ['FAILED', 'RENDER_FAILED', 'ERROR'].includes(stUp);
                      const isCancelled = stUp === 'CANCELLED';
                      const isPending = ['GENERATING', 'STARTED', 'DISPATCHED', 'PROCESSING', 'UPLOAD_PENDING'].includes(stUp);
                      const isCompleted = (stUp === 'COMPLETED' || Boolean(item.videoUrl || item.youtubeUrl)) && !isFailed && !isTimeout && !isUploadFailed && !isCancelled;

                      return (
                        <tr key={item.threadId || `${item.day}-${idx}`}>
                          <td style={{ fontWeight: 800, color: isFailed ? '#ef4444' : isTimeout ? '#f59e0b' : 'var(--admin-accent-cyan)' }}>
                            Day {item.day}
                          </td>
                          <td style={{ maxWidth: '220px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--admin-text-main)' }}>
                              {item.topic}
                            </div>
                            {item.threadId && (
                              <div style={{ fontSize: '9.5px', color: 'var(--admin-text-sub)', fontFamily: 'monospace' }}>
                                {item.threadId}
                              </div>
                            )}
                            {(isFailed || isTimeout || isUploadFailed) && item.errorMessage && (
                              <div
                                title={item.errorMessage}
                                style={{
                                  fontSize: '10.5px',
                                  color: isTimeout ? 'var(--admin-accent-amber)' : '#ef4444',
                                  marginTop: '3px',
                                  lineHeight: 1.35
                                }}
                              >
                                {item.failedNode ? `[${item.failedNode}] ` : ''}{item.errorMessage}
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                            {formatTimeAgo(item.executedAt)}
                          </td>
                          <td style={{ fontSize: '11.5px' }}>
                            {item.channelTitle || 'YouTube'}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              {item.videoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewVideo({
                                    videoUrl: item.videoUrl,
                                    youtubeUrl: item.youtubeUrl,
                                    title: item.topic,
                                    userEmail: viewHistoryModal.data.userEmail
                                  })}
                                  className="admin-btn admin-btn-secondary"
                                  style={{ padding: '3px 8px', fontSize: '11px', color: 'var(--admin-accent-cyan)' }}
                                >
                                  Play MP4
                                </button>
                              )}
                              {item.youtubeUrl && !isUploadFailed && !isFailed && !isTimeout && (
                                <a
                                  href={item.youtubeUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="admin-btn admin-btn-secondary"
                                  style={{ padding: '3px 8px', fontSize: '11px', color: 'var(--admin-accent-red)', textDecoration: 'none' }}
                                >
                                  YouTube ↗
                                </a>
                              )}
                              {!item.videoUrl && !item.youtubeUrl && (
                                <span style={{ fontSize: '11px', color: isFailed ? '#ef4444' : isTimeout ? 'var(--admin-accent-amber)' : 'var(--admin-text-sub)' }}>
                                  {isFailed ? 'Failed before output' : isTimeout ? 'Timed out (>30m)' : isCancelled ? 'Cancelled' : isPending ? 'Processing in n8n...' : 'No file link'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            {isUploadFailed ? (
                              <span className="admin-badge admin-badge-warning">● Upload Failed</span>
                            ) : isFailed ? (
                              <span className="admin-badge admin-badge-warning" style={{ background: 'rgba(239,68,68,0.16)', color: '#ef4444' }}>● Failed</span>
                            ) : isTimeout ? (
                              <span className="admin-badge admin-badge-warning">● Timed Out</span>
                            ) : isCancelled ? (
                              <span className="admin-badge admin-badge-secondary">● Cancelled</span>
                            ) : isCompleted ? (
                              <span className="admin-badge admin-badge-success">● Completed</span>
                            ) : (
                              <span className="admin-badge admin-badge-info">● {item.status || 'Generating'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--admin-border-glass)', display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setViewHistoryModal({ open: false, data: null })}
                className="admin-btn admin-btn-secondary"
                style={{ fontSize: '12px' }}
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Template Pipeline & Webhook Modal */}
      {editingTemplateModal.open && editingTemplateModal.data && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '20px'
        }}>
          <div className="admin-card" style={{ width: '100%', maxWidth: '520px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                {editingTemplateModal.data.emoji} Edit Pipeline Settings
              </h3>
              <button
                type="button"
                onClick={() => setEditingTemplateModal({ open: false, data: null })}
                className="admin-btn admin-btn-secondary"
                style={{ padding: '4px 8px', borderRadius: '50%' }}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSaveEditedTemplate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Template Title
                </label>
                <input
                  type="text"
                  required
                  value={editingTemplateModal.data.title || ''}
                  onChange={(e) => setEditingTemplateModal(prev => ({ ...prev, data: { ...prev.data, title: e.target.value } }))}
                  className="admin-input"
                />
              </div>
              <div className="admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    Pipeline Status
                  </label>
                  <select
                    value={editingTemplateModal.data.status || 'ACTIVE'}
                    onChange={(e) => setEditingTemplateModal(prev => ({ ...prev, data: { ...prev.data, status: e.target.value } }))}
                    className="admin-select"
                  >
                    <option value="ACTIVE">ACTIVE (Live for Users)</option>
                    <option value="PAUSED">PAUSED (Maintenance / Blocked)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                    n8n Workflow ID
                  </label>
                  <input
                    type="text"
                    value={editingTemplateModal.data.n8nWorkflowId || ''}
                    onChange={(e) => setEditingTemplateModal(prev => ({ ...prev, data: { ...prev.data, n8nWorkflowId: e.target.value.trim() } }))}
                    className="admin-input"
                    style={{ fontFamily: 'monospace', fontSize: '12px' }}
                  />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  n8n Webhook Endpoint (Enforced Realtime by Backend)
                </label>
                <input
                  type="url"
                  required
                  value={editingTemplateModal.data.webhook || ''}
                  onChange={(e) => setEditingTemplateModal(prev => ({ ...prev, data: { ...prev.data, webhook: e.target.value.trim() } }))}
                  className="admin-input"
                  style={{ fontFamily: 'monospace', fontSize: '11.5px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', marginBottom: '4px' }}>
                  Description
                </label>
                <textarea
                  rows={3}
                  value={editingTemplateModal.data.desc || ''}
                  onChange={(e) => setEditingTemplateModal(prev => ({ ...prev, data: { ...prev.data, desc: e.target.value } }))}
                  className="admin-textarea"
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-primary" style={{ flex: 1 }}>
                  {saving ? 'Saving...' : 'Save & Sync Live'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTemplateModal({ open: false, data: null })}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
