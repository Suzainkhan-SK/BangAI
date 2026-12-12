import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  ArrowUp,
  X,
  Zap,
  MessageSquare,
  Wand2,
  Film,
  Flame,
  Tag,
  Command,
  Loader2,
  Globe,
  Palette,
  Mic,
  Square,
  ChevronDown,
  Check,
  Plus,
  ExternalLink,
  Table,
  Layers,
  Star,
  Brain
} from 'lucide-react';
import { VOICES, VOICE_LANGUAGES, VOICE_MODEL_OPTIONS, DEFAULT_VOICE_MODEL, resolveVoiceModelClient, supportsVoiceAudioTags, getVoiceById } from '../../data/voices';
import { VISUAL_STYLES } from '../../data/visualStyles';
import { MUSIC_TRACKS } from '../../data/musicTracks';
import { audioEngine } from '../../audio/audioEngine';
import { detectMode } from '../../utils/detectIntent';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { DEFAULT_BANG_AI_MODELS } from '../../utils/chatCatalog';
import { BangAIBoltIcon } from '../Brand/BangAILogo';
import ThinkingLevelSubmenu, { formatThinkingBadge, getThinkingAccentColor } from '../Chat/ThinkingLevelSubmenu';

const SLASH_COMMANDS = [
  {
    cmd: '/video',
    mode: 'VIDEO_GENERATION',
    label: 'Generate 75s Video',
    desc: 'Full 5-act cinematic screenplay & audio pipeline',
    icon: Film,
    color: '#6366f1',
    placeholder: 'Enter a topic to generate a 75s YouTube Short...'
  },
  {
    cmd: '/chat',
    mode: 'CHAT',
    label: 'Ask Bang AI Coach',
    desc: 'Ask anything about viral hooks, pacing, YouTube algorithms',
    icon: MessageSquare,
    color: '#0ea5e9',
    placeholder: 'Ask anything about retention, hooks, algorithms, or strategy...'
  },
  {
    cmd: '/studio',
    mode: 'STUDIO',
    label: 'Audiovisual Studio Lab',
    desc: 'Test 21+ Bang AI Studio voices, live subtitle rendering & BGM',
    icon: Sparkles,
    color: '#10b981',
    placeholder: 'Open Audiovisual Studio Lab to test voices, subtitles & music...'
  },
  {
    cmd: '/hook',
    mode: 'CHAT',
    label: 'Generate Viral Hooks',
    desc: 'Craft 3-second pattern interrupts for maximum retention',
    icon: Flame,
    color: '#f59e0b',
    placeholder: 'Enter topic to generate high-converting 3-second hooks...'
  },
  {
    cmd: '/twist',
    mode: 'REFINE_STORY',
    label: 'Add Shocking Plot Twist',
    desc: 'Inject an unpredictable climax beat into the screenplay',
    icon: Zap,
    color: '#8b5cf6',
    placeholder: 'Describe the plot twist or angle you want to inject...'
  },
  {
    cmd: '/tags',
    mode: 'CHAT',
    label: 'SEO Tags & Description',
    desc: 'Generate high-ranking YouTube tags and metadata',
    icon: Tag,
    color: '#10b981',
    placeholder: 'Enter topic to generate high-ranking tags & SEO description...'
  }
];

export default function CanvasPromptBar(props) {
  const promptValue = props.prompt ?? '';
  const setPromptValue = (val) => {
    if (typeof props.setPrompt === 'function') props.setPrompt(val);
    if (typeof props.onPromptChange === 'function') props.onPromptChange(val);
  };

  const currentVoiceId = props.voiceId || props.selectedVoice || 'adam';
  const activeVoiceObj = getVoiceById(currentVoiceId) || VOICES.find(v => v.id === currentVoiceId || v.elevenLabsId === currentVoiceId) || VOICES[0];
  const isCustomVoice = !VOICES.some(v => v.id === currentVoiceId || v.elevenLabsId === currentVoiceId);
  const isAzureVoiceBar = activeVoiceObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(currentVoiceId || '');
  const currentVoiceModel = isAzureVoiceBar ? 'azure' : resolveVoiceModelClient(props.voiceModel || DEFAULT_VOICE_MODEL, 'elevenlabs');
  const currentEnableAudioTags = props.enableAudioTags !== false;
  const barTagsSupported = !isAzureVoiceBar && supportsVoiceAudioTags(currentVoiceModel, 'elevenlabs');

  const setVoiceValue = (val) => {
    if (typeof props.setVoiceId === 'function') props.setVoiceId(val);
    if (typeof props.onVoiceChange === 'function') props.onVoiceChange(val);
  };

  const currentStyleId = props.styleId || props.selectedStyle || 'cinematic';
  const setStyleValue = (val) => {
    if (typeof props.setStyleId === 'function') props.setStyleId(val);
    if (typeof props.onStyleChange === 'function') props.onStyleChange(val);
  };

  const currentLanguage = props.language || props.selectedLanguage || 'Hinglish';
  const setLanguageValue = (val) => {
    if (typeof props.setLanguage === 'function') props.setLanguage(val);
    if (typeof props.onLanguageChange === 'function') props.onLanguageChange(val);
  };

  const autoUploadToYouTube = props.autoUploadToYouTube ?? false;
  const setAutoUploadToYouTube = props.setAutoUploadToYouTube || (() => { });

  const channels = props.channels || [];
  const selectedChannelId = props.selectedChannelId || '';
  const setChannelValue = (val) => {
    if (typeof props.setSelectedChannelId === 'function') props.setSelectedChannelId(val);
    if (typeof props.onChannelChange === 'function') props.onChannelChange(val);
  };

  const sheets = props.sheets || [];
  const selectedSheetId = props.selectedSheetId || '';
  const setSheetValue = (val) => {
    if (typeof props.setSelectedSheetId === 'function') props.setSelectedSheetId(val);
    if (typeof props.onSheetChange === 'function') props.onSheetChange(val);
  };

  const autoLogToSheet = props.autoLogToSheet ?? true;
  const setAutoLogToSheet = props.setAutoLogToSheet || (() => { });

  const privacyStatus = props.privacyStatus || 'public';
  const setPrivacyValue = (val) => {
    if (typeof props.setPrivacyStatus === 'function') props.setPrivacyStatus(val);
    if (typeof props.onPrivacyChange === 'function') props.onPrivacyChange(val);
  };

  const activeChannel = channels.find(c => c.channelId === selectedChannelId) || (channels.length > 0 ? (channels.find(c => c.isDefault) || channels[0]) : null);
  const activeSheet = sheets.find(s => s.sheetId === selectedSheetId || s.spreadsheetId === selectedSheetId) || (sheets.length > 0 ? (sheets.find(s => s.isDefault) || sheets[0]) : null);

  const [showChannelDropdown, setShowChannelDropdown] = useState(false);
  const [showSheetDropdown, setShowSheetDropdown] = useState(false);
  const [showChatModelMenu, setShowChatModelMenu] = useState(false);
  const [chatModelMenuPos, setChatModelMenuPos] = useState({ left: 16, bottom: 90 });
  const channelDropdownRef = useRef(null);
  const sheetDropdownRef = useRef(null);
  const chatModelMenuRef = useRef(null);
  const chatModelBtnRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (channelDropdownRef.current && !channelDropdownRef.current.contains(e.target)) {
        setShowChannelDropdown(false);
      }
      if (sheetDropdownRef.current && !sheetDropdownRef.current.contains(e.target)) {
        setShowSheetDropdown(false);
      }
      if (chatModelMenuRef.current && !chatModelMenuRef.current.contains(e.target)) {
        setShowChatModelMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isGenerating = !!props.isGenerating;
  const textareaRef = useRef(null);
  const { isMobile, isXSmall, isTouch } = useBreakpoint();

  // Manual Mode Lock (null = auto-detect)
  const [explicitMode, setExplicitMode] = useState(null);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Filter slash commands based on input
  const slashQuery = promptValue.startsWith('/') ? promptValue.toLowerCase() : '';
  const filteredCommands = SLASH_COMMANDS.filter(c =>
    c.cmd.startsWith(slashQuery) || c.label.toLowerCase().includes(slashQuery.replace('/', ''))
  );

  // Determine Effective Mode
  const effectiveMode = explicitMode || (
    promptValue.startsWith('/chat') || promptValue.startsWith('/hook') || promptValue.startsWith('/tags') ? 'CHAT' :
      promptValue.startsWith('/refine') || promptValue.startsWith('/twist') ? 'REFINE_STORY' :
        promptValue.startsWith('/video') ? 'VIDEO_GENERATION' :
          detectMode(promptValue)
  );

  // Show/Hide Slash Menu based on typing "/"
  useEffect(() => {
    if (promptValue.startsWith('/') && !promptValue.includes(' ') && promptValue.length < 10) {
      setShowSlashMenu(true);
      setSelectedIndex(0);
    } else {
      setShowSlashMenu(false);
    }
  }, [promptValue]);

  // Adjust textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  }, [promptValue]);

  const handleSelectCommand = (cmdObj) => {
    audioEngine.playSfx('click');
    setExplicitMode(cmdObj.mode);
    setPromptValue('');
    setShowSlashMenu(false);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!promptValue.trim() || isGenerating) return;

    audioEngine.playSfx('boom');

    // Clean prompt of leading slash command if any
    let cleanedPrompt = promptValue;
    SLASH_COMMANDS.forEach(c => {
      if (cleanedPrompt.startsWith(c.cmd + ' ')) {
        cleanedPrompt = cleanedPrompt.replace(c.cmd + ' ', '');
      } else if (cleanedPrompt.startsWith(c.cmd)) {
        cleanedPrompt = cleanedPrompt.replace(c.cmd, '');
      }
    });

    const finalMode = effectiveMode;
    if (typeof props.onGenerate === 'function') props.onGenerate(finalMode, cleanedPrompt || promptValue);
    else if (typeof props.onSubmit === 'function') props.onSubmit(finalMode, cleanedPrompt || promptValue);
  };

  const handleKeyDown = (e) => {
    if (showSlashMenu && filteredCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        handleSelectCommand(filteredCommands[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setShowSlashMenu(false);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div style={{
      width: '100%',
      margin: '0 auto',
      position: 'relative'
    }}>
      {/* ─── 1. POPUP SLASH COMMAND AUTOCOMPLETE MENU ─────────────── */}
      {showSlashMenu && filteredCommands.length > 0 && (
        <div className="bang-prompt-popover animate-float" style={{
          position: 'absolute',
          bottom: '100%',
          left: 0,
          right: 0,
          marginBottom: '12px',
          padding: '10px',
          borderRadius: '18px',
          zIndex: 200,
          maxHeight: '290px',
          overflowY: 'auto'
        }}>
          <div style={{
            fontSize: '11px',
            fontWeight: 800,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '4px 10px 8px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <span>Slash Commands</span>
            <span>↑↓ Navigate • ↵ Select</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {filteredCommands.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isSelected = selectedIndex === idx;
              return (
                <div
                  key={cmd.cmd}
                  onClick={() => handleSelectCommand(cmd)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '12px',
                    background: isSelected ? 'var(--bg-card-hover)' : 'transparent',
                    border: `1.5px solid ${isSelected ? cmd.color : 'transparent'}`,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '8px',
                      background: `${cmd.color}18`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: cmd.color,
                      border: `1px solid ${cmd.color}35`
                    }}>
                      <Icon size={15} />
                    </div>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{cmd.label}</span>
                        <code style={{ fontSize: '11px', color: cmd.color, background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>
                          {cmd.cmd}
                        </code>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {cmd.desc}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── 2. STUDIO PROMPT COMPOSER ──────────────────────────────── */}
      <form
        onSubmit={handleSubmit}
        className="bang-prompt-composer"
      >
        {/* Top Mode Segmented Switch + YouTube/Sheets Integrations */}
        <div
          className={isMobile ? 'rail' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isMobile ? 'flex-start' : 'space-between',
            flexWrap: 'nowrap',
            overflowX: isMobile ? 'auto' : 'visible',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              padding: '3px',
              borderRadius: '11px',
              background: 'var(--bg-pill)',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  setExplicitMode(explicitMode === 'VIDEO_GENERATION' ? null : 'VIDEO_GENERATION');
                }}
                style={{
                  background: effectiveMode === 'VIDEO_GENERATION' ? 'var(--grad-primary)' : 'transparent',
                  color: effectiveMode === 'VIDEO_GENERATION' ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '4px 10px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Film size={12} />
                <span>/video</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  setExplicitMode(explicitMode === 'CHAT' ? null : 'CHAT');
                }}
                style={{
                  background: effectiveMode === 'CHAT' ? 'linear-gradient(135deg, #0ea5e9, #6366f1)' : 'transparent',
                  color: effectiveMode === 'CHAT' ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '4px 10px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  transition: 'all 0.15s ease'
                }}
              >
                <MessageSquare size={12} />
                <span>/chat</span>
              </button>
            </div>

            {!isMobile && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  if (!promptValue.startsWith('/')) {
                    setPromptValue('/');
                  } else {
                    setShowSlashMenu(prev => !prev);
                  }
                  if (textareaRef.current) textareaRef.current.focus();
                }}
                title="Open slash command palette (/)"
                style={{
                  background: 'transparent',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  padding: '4px 8px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
              >
                <Command size={10} />
                <span>/</span>
              </button>
            )}
          </div>

          {/* Target YouTube Channel & Google Sheet Selectors (Theme-safe high contrast) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'nowrap', flexShrink: 0 }}>
            {/* 1. YouTube Channel Dropdown Popover */}
            <div ref={channelDropdownRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  setShowChannelDropdown(!showChannelDropdown);
                  setShowSheetDropdown(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '10px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  border: props.isChannelTokenExpired
                    ? '1px solid rgba(239, 68, 68, 0.7)'
                    : (activeChannel ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border-subtle)'),
                  background: props.isChannelTokenExpired
                    ? 'rgba(239, 68, 68, 0.14)'
                    : (activeChannel ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-input)'),
                  color: props.isChannelTokenExpired ? '#ef4444' : 'var(--text-primary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title={props.isChannelTokenExpired ? 'YouTube token expired! Click to select or reconnect.' : 'Select target YouTube Channel for upload (Change anytime)'}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="#ef4444">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
                <span style={{ maxWidth: isMobile ? '90px' : '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeChannel ? activeChannel.channelTitle : (channels.length > 0 ? channels[0].channelTitle : 'YouTube: Auto')}
                </span>
                {props.isChannelTokenExpired && (
                  <span style={{ background: '#ef4444', color: '#fff', fontSize: '9px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', marginLeft: '2px' }}>
                    EXPIRED
                  </span>
                )}
                <ChevronDown size={11} style={{ color: 'var(--text-muted)' }} />
              </button>

              {showChannelDropdown && (
                <div
                  className="bang-prompt-popover"
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 10px)',
                    right: isMobile ? '-40px' : 0,
                    width: isMobile ? 'min(300px, 90vw)' : '320px',
                    borderRadius: '16px',
                    padding: '14px',
                    zIndex: 300,
                    maxHeight: 'min(400px, 65vh)',
                    overflowY: 'auto'
                  }}
                >
                  <div style={{
                    paddingBottom: '10px',
                    borderBottom: '1px solid var(--border-subtle)',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <span style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '7px',
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(239, 68, 68, 0.28)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="#ef4444">
                          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                        </svg>
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        YouTube Destination
                      </span>
                    </div>
                    <span
                      className="font-mono"
                      style={{
                        color: '#ef4444',
                        fontSize: '9.5px',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        padding: '2px 7px',
                        borderRadius: '6px'
                      }}
                    >
                      LIVE UPLOAD
                    </span>
                  </div>

                  <div>
                    {channels.length > 0 ? (
                      channels.map((ch) => {
                        const isSelected = (selectedChannelId === ch.channelId) || (!selectedChannelId && ch.isDefault);
                        const isExpired = !!(ch.needsReconnect || ch.isTokenExpired);
                        return (
                          <div
                            key={ch.channelId}
                            onClick={() => {
                              audioEngine.playSfx('click');
                              setChannelValue(ch.channelId);
                              setAutoUploadToYouTube(true);
                              setShowChannelDropdown(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '9px 10px',
                              borderRadius: '11px',
                              background: isSelected ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-input)',
                              border: isExpired
                                ? '1px solid rgba(239, 68, 68, 0.55)'
                                : (isSelected ? '1px solid rgba(239, 68, 68, 0.42)' : '1px solid var(--border-subtle)'),
                              cursor: 'pointer',
                              marginBottom: '7px',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', overflow: 'hidden' }}>
                              {ch.avatarUrl ? (
                                <img src={ch.avatarUrl} alt="" style={{ width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0, objectFit: 'cover' }} />
                              ) : (
                                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'linear-gradient(135deg, #ef4444, #dc2626)', color: '#fff', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flexShrink: 0 }}>
                                  {ch.channelTitle?.[0] || 'Y'}
                                </div>
                              )}
                              <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>{ch.channelTitle}</span>
                                  {isExpired && (
                                    <span style={{ color: '#ef4444', fontSize: '9px', fontWeight: 800, background: 'rgba(239, 68, 68, 0.18)', padding: '1px 5px', borderRadius: '4px' }}>
                                      EXPIRED
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                  {ch.customUrl || `@${ch.channelId.substring(0, 10)}`}
                                </div>
                              </div>
                            </div>
                            {isSelected && (
                              <span style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                background: '#ef4444',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}>
                                <Check size={11} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div style={{
                        padding: '14px 12px',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '12px',
                        background: 'var(--bg-input)',
                        border: '1px dashed var(--border-subtle)',
                        borderRadius: '11px',
                        marginBottom: '8px'
                      }}>
                        No YouTube channel connected yet.
                      </div>
                    )}
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChannelDropdown(false);
                        if (typeof props.onOpenProfile === 'function') props.onOpenProfile('youtube');
                        else window.location.hash = '#/profile';
                      }}
                      style={{
                        width: '100%',
                        background: 'var(--bg-pill)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        color: 'var(--text-primary)',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Plus size={13} color="#ef4444" />
                        <span>Connect YouTube Channel in Profile</span>
                      </span>
                      <ExternalLink size={11} style={{ color: 'var(--text-muted)' }} />
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
                      <span style={{ fontSize: '11.5px', fontWeight: 500, color: 'var(--text-secondary)' }}>Auto-upload to this channel</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoUploadToYouTube}
                        onClick={() => {
                          audioEngine.playSfx('click');
                          setAutoUploadToYouTube(!autoUploadToYouTube);
                        }}
                        style={{
                          width: '36px',
                          height: '20px',
                          padding: '2px',
                          borderRadius: '99px',
                          border: '1px solid ' + (autoUploadToYouTube ? '#ef4444' : 'var(--border-medium)'),
                          background: autoUploadToYouTube ? '#ef4444' : 'var(--bg-pill)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: autoUploadToYouTube ? 'flex-end' : 'flex-start',
                          transition: 'all 0.18s ease'
                        }}
                        title="Toggle automatic YouTube upload"
                      >
                        <span style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: '50%',
                          background: '#ffffff',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                        }} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 4px 2px', borderTop: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: '11.5px', fontWeight: 500, color: 'var(--text-secondary)' }}>Privacy</span>
                      <div style={{ display: 'flex', gap: '2px', background: 'var(--bg-pill)', border: '1px solid var(--border-subtle)', padding: '2px', borderRadius: '9px' }}>
                        {['public', 'unlisted', 'private'].map((p) => {
                          const isAct = privacyStatus === p;
                          return (
                            <button
                              key={p}
                              type="button"
                              aria-pressed={privacyStatus === p}
                              aria-label={`Set YouTube privacy to ${p}`}
                              onClick={() => {
                                audioEngine.playSfx('click');
                                setPrivacyValue(p);
                              }}
                              style={{
                                border: 'none',
                                borderRadius: '7px',
                                padding: '3px 9px',
                                fontSize: '10.5px',
                                fontWeight: isAct ? 700 : 500,
                                textTransform: 'capitalize',
                                cursor: 'pointer',
                                background: isAct ? '#ef4444' : 'transparent',
                                color: isAct ? '#fff' : 'var(--text-muted)',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {p}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Google Sheet Dropdown Popover */}
            <div ref={sheetDropdownRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  setShowSheetDropdown(!showSheetDropdown);
                  setShowChannelDropdown(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '10px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  border: activeSheet ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-subtle)',
                  background: activeSheet ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Select Google Sheet to log video data (Change anytime)"
              >
                <Table size={13} color="#059669" />
                <span style={{ maxWidth: isMobile ? '90px' : '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeSheet ? activeSheet.title : (sheets.length > 0 ? sheets[0].title : 'Sheets: Auto-Log')}
                </span>
                <ChevronDown size={11} style={{ color: 'var(--text-muted)' }} />
              </button>

              {showSheetDropdown && (
                <div
                  className="bang-prompt-popover"
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 10px)',
                    right: isMobile ? '-10px' : 0,
                    width: isMobile ? 'min(300px, 90vw)' : '320px',
                    borderRadius: '16px',
                    padding: '14px',
                    zIndex: 300,
                    maxHeight: 'min(400px, 65vh)',
                    overflowY: 'auto'
                  }}
                >
                  <div style={{
                    paddingBottom: '10px',
                    borderBottom: '1px solid var(--border-subtle)',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <span style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '7px',
                        background: 'rgba(16, 185, 129, 0.14)',
                        border: '1px solid rgba(16, 185, 129, 0.28)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <Table size={12} color="#10b981" />
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Google Sheets Log
                      </span>
                    </div>
                    <span
                      className="font-mono"
                      style={{
                        color: '#10b981',
                        fontSize: '9.5px',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.25)',
                        padding: '2px 7px',
                        borderRadius: '6px'
                      }}
                    >
                      AUTO-SYNC
                    </span>
                  </div>

                  <div>
                    {sheets.length > 0 ? (
                      sheets.map((s) => {
                        const isSelected = (selectedSheetId === s.sheetId) || (selectedSheetId === s.spreadsheetId) || (!selectedSheetId && s.isDefault);
                        return (
                          <div
                            key={s.sheetId || s.spreadsheetId}
                            onClick={() => {
                              audioEngine.playSfx('click');
                              setSheetValue(s.sheetId || s.spreadsheetId);
                              setAutoLogToSheet(true);
                              setShowSheetDropdown(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '9px 10px',
                              borderRadius: '11px',
                              background: isSelected ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-input)',
                              border: isSelected ? '1px solid rgba(16, 185, 129, 0.42)' : '1px solid var(--border-subtle)',
                              cursor: 'pointer',
                              marginBottom: '7px',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', overflow: 'hidden' }}>
                              <div style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '8px',
                                background: 'rgba(16, 185, 129, 0.14)',
                                border: '1px solid rgba(16, 185, 129, 0.28)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}>
                                <Table size={14} color="#10b981" />
                              </div>
                              <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                  {s.title || 'Production Log'}
                                </div>
                                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                  Tab: {s.sheetName || 'Sheet1'}
                                </div>
                              </div>
                            </div>
                            {isSelected && (
                              <span style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                background: '#10b981',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}>
                                <Check size={11} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div style={{
                        padding: '14px 12px',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '12px',
                        background: 'var(--bg-input)',
                        border: '1px dashed var(--border-subtle)',
                        borderRadius: '11px',
                        marginBottom: '8px'
                      }}>
                        No Google Sheets connected yet.
                      </div>
                    )}
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSheetDropdown(false);
                        if (typeof props.onOpenProfile === 'function') props.onOpenProfile('sheets');
                        else window.location.hash = '#/profile';
                      }}
                      style={{
                        width: '100%',
                        background: 'var(--bg-pill)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        color: 'var(--text-primary)',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Plus size={13} color="#10b981" />
                        <span>Connect / Create Sheet in Profile</span>
                      </span>
                      <ExternalLink size={11} style={{ color: 'var(--text-muted)' }} />
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
                      <span style={{ fontSize: '11.5px', fontWeight: 500, color: 'var(--text-secondary)' }}>Auto-log to this sheet</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoLogToSheet}
                        onClick={() => {
                          audioEngine.playSfx('click');
                          setAutoLogToSheet(!autoLogToSheet);
                        }}
                        style={{
                          width: '36px',
                          height: '20px',
                          padding: '2px',
                          borderRadius: '99px',
                          border: '1px solid ' + (autoLogToSheet ? '#10b981' : 'var(--border-medium)'),
                          background: autoLogToSheet ? '#10b981' : 'var(--bg-pill)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: autoLogToSheet ? 'flex-end' : 'flex-start',
                          transition: 'all 0.18s ease'
                        }}
                        title="Toggle automatic Google Sheets logging"
                      >
                        <span style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: '50%',
                          background: '#ffffff',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                        }} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Text Input Row */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', width: '100%' }}>
          <textarea
            ref={textareaRef}
            id="shorts-prompt-input"
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            placeholder={
              isMobile
                ? (effectiveMode === 'CHAT'
                  ? 'Ask Bang AI anything…'
                  : effectiveMode === 'REFINE_STORY'
                    ? 'How should I refine the story?'
                    : "Describe your video idea… ('/' for commands)")
                : effectiveMode === 'CHAT' ? "Ask Bang AI anything... (e.g. 'What makes a 3-second hook viral in Hindi?')" :
                  effectiveMode === 'REFINE_STORY' ? "Tell Bang AI how to refine the story... (e.g. 'Make hook more dramatic and focus on the ending')" :
                    "Describe any video topic, mystery, or story... (Press / for commands)"
            }
            rows={isMobile ? 1 : 2}
            style={{
              width: '100%',
              minHeight: isMobile ? '36px' : '44px',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '14.5px',
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 500,
              lineHeight: 1.5,
              resize: 'none',
              padding: promptValue ? '2px 32px 2px 2px' : '2px 2px'
            }}
            onKeyDown={handleKeyDown}
          />

          {promptValue && (
            <button
              type="button"
              onClick={() => {
                setPromptValue('');
                if (textareaRef.current) textareaRef.current.focus();
              }}
              style={{
                position: 'absolute',
                right: 0,
                top: '4px',
                background: 'var(--bg-pill)',
                border: 'none',
                borderRadius: '50%',
                width: '22px',
                height: '22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Clear input"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Single-Line Settings Pills + High-Contrast CTA Action */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'nowrap',
          gap: '8px',
          paddingTop: '8px',
          borderTop: '1px solid var(--border-subtle)'
        }}>
          {/* Quick Config Dropdowns — shows Voice/Style/Language for /video OR Synced Model/Search/Think/Memory for /chat */}
          <div
            className="rail"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flexWrap: 'nowrap',
              overflowX: 'auto',
              minWidth: 0,
              flex: 1
            }}
          >
            {effectiveMode === 'CHAT' ? (
              <>
                {(() => {
                  const availChatModels = (Array.isArray(props.chatModels) && props.chatModels.length > 0 ? props.chatModels : DEFAULT_BANG_AI_MODELS);
                  const activeChatModel = availChatModels.find(m => m.key === props.selectedChatModel) || availChatModels[0];
                  const curThinkLvl = props.chatThinkingLevel || (props.chatReasoning ? 'high' : 'medium');
                  const showThinkingMenu = props.chatThinkingConfig?.enabled !== false && activeChatModel?.supportsThinkingLevels !== false;
                  return (
                    <div ref={chatModelMenuRef} style={{ position: 'relative', flexShrink: 0 }}>
                      <button
                        ref={chatModelBtnRef}
                        type="button"
                        onClick={() => {
                          audioEngine.playSfx('click');
                          if (!showChatModelMenu && chatModelBtnRef.current) {
                            const r = chatModelBtnRef.current.getBoundingClientRect();
                            setChatModelMenuPos({
                              left: Math.max(12, Math.min(r.left, window.innerWidth - 315)),
                              bottom: Math.max(72, window.innerHeight - r.top + 8)
                            });
                          }
                          setShowChatModelMenu(prev => !prev);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: isTouch ? '6px 10px' : '5px 10px',
                          borderRadius: '99px',
                          background: showChatModelMenu ? 'var(--bg-card-hover)' : 'var(--bg-input)',
                          border: `1px solid ${showChatModelMenu ? 'var(--accent-primary, #ff4f00)' : 'var(--border-subtle)'}`,
                          color: 'var(--text-primary)',
                          fontSize: '11.5px',
                          fontWeight: 650,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                        title="Select Bang AI Chat Model & Thinking Level"
                      >
                        <BangAIBoltIcon size={12} color="#ff4f00" />
                        <span>{isMobile ? (activeChatModel?.shortName || activeChatModel?.name) : activeChatModel?.name}</span>
                        {showThinkingMenu && curThinkLvl !== 'off' && (
                          <span style={{ fontSize: '10px', fontWeight: 750, color: getThinkingAccentColor(curThinkLvl) }}>
                            {formatThinkingBadge(curThinkLvl)}
                          </span>
                        )}
                        <ChevronDown size={11} style={{ transform: showChatModelMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease', opacity: 0.7 }} />
                      </button>

                      {showChatModelMenu && (
                        <div
                          style={{
                            position: 'fixed',
                            bottom: `${chatModelMenuPos.bottom}px`,
                            left: isMobile ? '12px' : `${chatModelMenuPos.left}px`,
                            width: isMobile ? 'calc(100vw - 24px)' : '295px',
                            maxWidth: '310px',
                            background: 'var(--bg-popover, var(--bg-elevated, #111726))',
                            border: '1px solid var(--border-medium)',
                            borderRadius: '15px',
                            boxShadow: 'var(--shadow-lg, 0 14px 36px -6px rgba(0,0,0,0.55))',
                            padding: '6px',
                            zIndex: 9990
                          }}
                        >
                          <div style={{ maxHeight: '250px', overflowY: 'auto' }} className="thin-scroll">
                            <div style={{
                              padding: '5px 8px 4px 8px',
                              fontSize: '10px',
                              fontWeight: 750,
                              color: 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em'
                            }}>
                              Bang AI Models
                            </div>
                            {availChatModels.map((m) => {
                              const isSel = m.key === (activeChatModel?.key || 'bang-ai-auto');
                              return (
                                <div
                                  key={m.key}
                                  onClick={() => {
                                    audioEngine.playSfx('click');
                                    if (typeof props.onSelectChatModel === 'function') props.onSelectChatModel(m.key);
                                    setShowChatModelMenu(false);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '7px 9px',
                                    borderRadius: '9px',
                                    cursor: 'pointer',
                                    background: isSel ? 'var(--bg-input)' : 'transparent',
                                    border: `1px solid ${isSel ? 'var(--border-subtle)' : 'transparent'}`,
                                    marginBottom: '2px'
                                  }}
                                  onMouseEnter={(e) => { if (!isSel) e.currentTarget.style.background = 'var(--bg-card-hover)'; }}
                                  onMouseLeave={(e) => { if (!isSel) e.currentTarget.style.background = 'transparent'; }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                    <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: m.badgeColor || '#ff4f00', flexShrink: 0 }} />
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontSize: '12px', fontWeight: isSel ? 750 : 600, color: 'var(--text-primary)' }}>{m.name}</div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.desc}</div>
                                    </div>
                                  </div>
                                  <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '2px 5px', borderRadius: '4px', background: m.badgeColor || '#6366f1', color: '#fff', flexShrink: 0, marginLeft: '6px' }}>{m.badge}</span>
                                </div>
                              );
                            })}
                          </div>

                          {showThinkingMenu && (
                            <ThinkingLevelSubmenu
                              thinkingLevel={curThinkLvl}
                              onSelectThinkingLevel={props.onSelectChatThinkingLevel}
                              thinkingConfig={props.chatThinkingConfig}
                              flyoutDirection="up"
                              compact
                              onAfterSelect={() => setShowChatModelMenu(false)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    if (typeof props.onToggleChatWebSearch === 'function') props.onToggleChatWebSearch();
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 10px',
                    borderRadius: '99px',
                    border: `1px solid ${props.chatWebSearch ? 'rgba(14, 165, 233, 0.45)' : 'var(--border-subtle)'}`,
                    background: props.chatWebSearch ? 'rgba(14, 165, 233, 0.14)' : 'var(--bg-input)',
                    color: props.chatWebSearch ? '#38bdf8' : 'var(--text-muted)',
                    fontSize: '11.5px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                  title="Toggle Live Web Search"
                >
                  <Globe size={11} />
                  <span>Search</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    if (typeof props.onToggleChatReasoning === 'function') props.onToggleChatReasoning();
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 10px',
                    borderRadius: '99px',
                    border: `1px solid ${props.chatReasoning ? 'rgba(168, 85, 247, 0.45)' : 'var(--border-subtle)'}`,
                    background: props.chatReasoning ? 'rgba(168, 85, 247, 0.14)' : 'var(--bg-input)',
                    color: props.chatReasoning ? '#c084fc' : 'var(--text-muted)',
                    fontSize: '11.5px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                  title={`Deep Thinking Depth: ${formatThinkingBadge(props.chatThinkingLevel || (props.chatReasoning ? 'high' : 'off'))}`}
                >
                  <Brain size={11} />
                  <span>Deep Think: {formatThinkingBadge(props.chatThinkingLevel || (props.chatReasoning ? 'high' : 'off'))}</span>
                </button>

                {typeof props.onOpenMemory === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      props.onOpenMemory();
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '99px',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      background: 'rgba(16, 185, 129, 0.1)',
                      color: '#10b981',
                      fontSize: '11.5px',
                      fontWeight: 650,
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                    title="Manage Bang AI Persistent Memory"
                  >
                    <BangAIBoltIcon size={11} />
                    <span>Memory{props.memoryFactsCount > 0 ? ` (${props.memoryFactsCount})` : ''}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {/* 1. Voice Selector Pill */}
                <div className="bang-prompt-select-wrap" title={activeVoiceObj?.name || 'Narration voice'}>
                  <Mic size={12} color="#ff4f00" style={{ position: 'absolute', left: '9px', pointerEvents: 'none' }} />
                  <select
                    className="bang-prompt-select"
                    value={activeVoiceObj?.id || currentVoiceId}
                    aria-label="Narration voice"
                    onChange={(e) => {
                      if (e.target.value === '__open_studio__') {
                        if (typeof props.onOpenStudio === 'function') props.onOpenStudio('voices');
                        return;
                      }
                      setVoiceValue(e.target.value);
                    }}
                    style={{
                      maxWidth: isMobile ? '118px' : '185px',
                      paddingTop: isTouch ? '6px' : '5px',
                      paddingBottom: isTouch ? '6px' : '5px',
                      paddingLeft: isMobile ? '24px' : undefined,
                      paddingRight: isMobile ? '20px' : undefined
                    }}
                  >
                    {isCustomVoice && activeVoiceObj && (
                      <option value={activeVoiceObj.id}>
                        {activeVoiceObj.name} ({activeVoiceObj.flag || activeVoiceObj.language || 'Studio'})
                      </option>
                    )}
                    <optgroup label="Bang AI Studio Voices">
                      {VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.flag || v.gender || 'Universal'})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Full Voice Library">
                      <option value="__open_studio__">Browse 23,800+ Voices in Studio...</option>
                    </optgroup>
                  </select>
                  <ChevronDown size={11} style={{ position: 'absolute', right: '8px', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>

                {/* 2. Visual Style Preference Pill */}
                <div className="bang-prompt-select-wrap" title="Style Preference: AI adapts cinematography to your selected style">
                  <Palette size={12} color="#0284c7" style={{ position: 'absolute', left: '9px', pointerEvents: 'none' }} />
                  <select
                    className="bang-prompt-select"
                    value={currentStyleId}
                    onChange={(e) => setStyleValue(e.target.value)}
                    aria-label="Visual style preference"
                    style={{
                      maxWidth: isMobile ? '110px' : '165px',
                      paddingTop: isTouch ? '6px' : '5px',
                      paddingBottom: isTouch ? '6px' : '5px',
                      paddingLeft: isMobile ? '24px' : undefined,
                      paddingRight: isMobile ? '20px' : undefined
                    }}
                  >
                    {VISUAL_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={11} style={{ position: 'absolute', right: '8px', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>

                {/* 3. Language Pill */}
                <div className="bang-prompt-select-wrap" title="Narration language">
                  <Globe size={12} color="#059669" style={{ position: 'absolute', left: '9px', pointerEvents: 'none' }} />
                  <select
                    className="bang-prompt-select"
                    value={currentLanguage}
                    onChange={(e) => setLanguageValue(e.target.value)}
                    aria-label="Narration language"
                    style={{
                      maxWidth: isMobile ? '96px' : '140px',
                      paddingTop: isTouch ? '6px' : '5px',
                      paddingBottom: isTouch ? '6px' : '5px',
                      paddingLeft: isMobile ? '24px' : undefined,
                      paddingRight: isMobile ? '20px' : undefined
                    }}
                  >
                    <option value="Hinglish">Hinglish (IN)</option>
                    {VOICE_LANGUAGES.map((l) => (
                      <option key={l.id} value={l.label}>
                        {l.flag} {l.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={11} style={{ position: 'absolute', right: '8px', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>

            {/* 4. Voice Engine & Expressive Audio Tags Pills */}
            {typeof props.setVoiceModel === 'function' && (
              <div className="bang-prompt-select-wrap" title={isAzureVoiceBar ? 'Azure Neural voice automatically uses Azure HD engine' : 'Voice Synthesis Model (elevenlabs-v4 supports Audio Tags)'}>
                <Brain size={12} color="#8b5cf6" style={{ position: 'absolute', left: '9px', pointerEvents: 'none' }} />
                <select
                  className="bang-prompt-select"
                  value={currentVoiceModel}
                  disabled={isAzureVoiceBar}
                  aria-label="Voice synthesis engine"
                  onChange={(e) => props.setVoiceModel(e.target.value)}
                  style={{
                    maxWidth: isMobile ? '92px' : '125px',
                    paddingTop: isTouch ? '6px' : '5px',
                    paddingBottom: isTouch ? '6px' : '5px',
                    paddingLeft: isMobile ? '24px' : undefined,
                    paddingRight: isMobile ? '20px' : undefined,
                    opacity: isAzureVoiceBar ? 0.78 : 1
                  }}
                >
                  {isAzureVoiceBar ? (
                    <option value="azure">Azure HD</option>
                  ) : (
                    VOICE_MODEL_OPTIONS.filter(m => !m.azureOnly).map(m => (
                      <option key={m.id} value={m.id}>
                        {m.shortLabel}{m.supportsAudioTags ? ' ★' : ''}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown size={11} style={{ position: 'absolute', right: '8px', pointerEvents: 'none', color: 'var(--text-muted)' }} />
              </div>
            )}

            {typeof props.setEnableAudioTags === 'function' && !isAzureVoiceBar && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playSfx('click');
                  props.setEnableAudioTags(!currentEnableAudioTags);
                }}
                title={barTagsSupported
                  ? `Expressive Audio Tags ([whispering], [tense], [excited]) ${currentEnableAudioTags ? 'enabled' : 'disabled'}`
                  : 'Switch Voice Engine to elevenlabs-v4 or v3 to use Expressive Audio Tags'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: isTouch ? '5px 9px' : '4px 9px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: `1px solid ${currentEnableAudioTags && barTagsSupported ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-subtle)'}`,
                  background: currentEnableAudioTags && barTagsSupported ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-input)',
                  color: currentEnableAudioTags && barTagsSupported ? '#10b981' : 'var(--text-muted)',
                  whiteSpace: 'nowrap'
                }}
              >
                <span>🎭</span>
                <span>{currentEnableAudioTags ? (barTagsSupported ? 'Tags ON' : 'Tags N/A') : 'Tags OFF'}</span>
              </button>
            )}
              </>
            )}
          </div>

          {/* Send / Stop Button */}
          {isGenerating ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                audioEngine.playSfx('click');
                if (typeof props.onStop === 'function') props.onStop();
              }}
              style={{
                height: isTouch ? '38px' : '32px',
                padding: isMobile ? '0 10px' : '0 13px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(239, 68, 68, 0.35)',
                transition: 'all 0.2s ease',
                flexShrink: 0
              }}
              title="Stop / Terminate Generation"
            >
              <Square size={11} fill="#ffffff" strokeWidth={0} />
              {!isMobile && <span>Stop</span>}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!promptValue.trim()}
              style={{
                width: isMobile ? '36px' : 'auto',
                height: isTouch ? '36px' : '32px',
                padding: isMobile ? '0' : '0 15px',
                borderRadius: isMobile ? '50%' : '10px',
                background: promptValue.trim() ? 'var(--grad-primary)' : 'var(--bg-pill)',
                border: promptValue.trim() ? '1px solid #ff5a1f' : '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                color: promptValue.trim() ? '#ffffff' : 'var(--text-muted)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: promptValue.trim() ? 'pointer' : 'not-allowed',
                boxShadow: promptValue.trim() ? '0 6px 20px -4px rgba(255, 79, 0, 0.45)' : 'none',
                transition: 'all 0.2s ease',
                flexShrink: 0
              }}
              title="Generate (Enter)"
            >
              {!isMobile && <span>{effectiveMode === 'CHAT' ? 'Send' : 'Generate'}</span>}
              <ArrowUp size={15} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </form>

      {/* Style & Prompt Priority Helper Note — clean micro-hint without emoji clutter */}
      {!isMobile && (
        <div style={{
          marginTop: '7px',
          textAlign: 'center',
          fontSize: '11px',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '5px'
        }}>
          <BangAIBoltIcon size={11} color="#ff4f00" />
          <span>
            Mention a visual style directly in your prompt (e.g. <em>anime style</em>, <em>documentary look</em>) to override presets · Press <strong>Enter</strong> to run
          </span>
        </div>
      )}
    </div>
  );
}
