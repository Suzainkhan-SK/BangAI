import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Square,
  Paperclip,
  Globe,
  Brain,
  Mic,
  MicOff,
  Image as ImageIcon,
  FileText,
  Link as LinkIcon,
  X,
  Sparkles,
  Wand2,
  Film,
  ChevronDown,
  Zap
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { DEFAULT_BANG_AI_MODELS } from '../../utils/chatCatalog';

function getIconForModelKey(key = '') {
  if (key.includes('thinking') || key.includes('reason')) return Brain;
  if (key.includes('search')) return Globe;
  if (key.includes('coder')) return Wand2;
  if (key.includes('vision')) return ImageIcon;
  if (key.includes('flash')) return Sparkles;
  if (key.includes('apex') || key.includes('ultra')) return Zap;
  return Sparkles;
}

const AVAILABLE_MODELS = DEFAULT_BANG_AI_MODELS.map((m) => ({
  ...m,
  shortName: m.shortName || m.name.replace(/^Bang AI\s*/i, '').trim(),
  badgeBg: m.badgeColor,
  icon: getIconForModelKey(m.key)
}));

export default function ChatPromptBar({
  theme = 'dark',
  user = null,
  models = null,
  selectedModelKey = 'bang-ai-auto',
  onSelectModelKey,
  chatMode = 'single',
  fiestaModels = [],
  onSendMessage,
  onStopGeneration,
  isLoading = false,
  webSearchEnabled = false,
  onToggleWebSearch,
  reasoningEnabled = false,
  onToggleReasoning,
  memoryEnabled = true,
  memoryFactsCount = 0,
  onOpenMemory = null,
  onSelectQuickAction
}) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState([]); // [{ type: 'image'|'file', name, data, size }]
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const menuRef = useRef(null);
  const modelMenuRef = useRef(null);
  const recognitionRef = useRef(null);

  const effectiveModels = (Array.isArray(models) && models.length > 0 ? models : AVAILABLE_MODELS).map((m) => ({
    ...m,
    shortName: m.shortName || m.name?.replace(/^Bang AI\s*/i, '').trim() || m.name,
    badgeBg: m.badgeBg || m.badgeColor || 'linear-gradient(135deg, #6366f1, #8b5cf6)',
    icon: m.icon || getIconForModelKey(m.key)
  }));
  const currentModel = effectiveModels.find((m) => m.key === selectedModelKey) || effectiveModels[0];
  const ActiveIcon = currentModel.icon;

  // Handle clicking outside the model popover
  useEffect(() => {
    function handleModelOutside(e) {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target)) {
        setModelMenuOpen(false);
      }
    }
    if (modelMenuOpen) {
      document.addEventListener('mousedown', handleModelOutside);
      return () => document.removeEventListener('mousedown', handleModelOutside);
    }
  }, [modelMenuOpen]);

  // Check speech recognition support
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        setSpeechSupported(true);
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
          let transcript = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript.trim()) {
            setText((prev) => (prev ? prev + ' ' + transcript.trim() : transcript.trim()));
          }
        };

        recognition.onerror = (event) => {
          console.warn('[SpeechRecognition] Error:', event.error);
          setIsRecording(false);
        };

        recognition.onend = () => {
          setIsRecording(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  // Close plus menu on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global paste listener: captures screenshots pasted anywhere while on the chat interface
  useEffect(() => {
    const handleGlobalPaste = (e) => {
      // Don't intercept if user is typing in another specific input element (e.g. search input)
      if (e.target && e.target.tagName === 'INPUT') return;
      handlePaste(e);
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, []);

  // Process image & screenshot paste from clipboard
  const handlePaste = (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData) return;

    const items = clipboardData.items;
    const files = clipboardData.files;
    let handledImage = false;

    // 1. Check clipboard items for image blobs (Snipping Tool, PrtScn, Win+Shift+S)
    if (items && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            handledImage = true;
            e.preventDefault();
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
              const base64Data = uploadEvent.target.result;
              const formattedName = file.name && !file.name.includes('image.png')
                ? file.name
                : `screenshot-${new Date().toLocaleTimeString().replace(/[:\s]/g, '')}.png`;
              setAttachments((prev) => [
                ...prev,
                {
                  type: 'image',
                  name: formattedName,
                  size: (file.size / 1024).toFixed(1) + ' KB',
                  data: base64Data
                }
              ]);
              try { audioEngine.playSfx('click'); } catch (err) {}
            };
            reader.readAsDataURL(file);
          }
        }
      }
    }

    // 2. Check clipboard files fallback
    if (!handledImage && files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type && file.type.startsWith('image/')) {
          handledImage = true;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = (uploadEvent) => {
            setAttachments((prev) => [
              ...prev,
              {
                type: 'image',
                name: file.name || `pasted-image-${Date.now().toString().slice(-4)}.png`,
                size: (file.size / 1024).toFixed(1) + ' KB',
                data: uploadEvent.target.result
              }
            ]);
            try { audioEngine.playSfx('click'); } catch (err) {}
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  // Drag & drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);

    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;

    files.forEach((file) => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (uploadEvent) => {
          setAttachments((prev) => [
            ...prev,
            {
              type: 'image',
              name: file.name,
              size: (file.size / 1024).toFixed(1) + ' KB',
              data: uploadEvent.target.result
            }
          ]);
          try { audioEngine.playSfx('click'); } catch (err) {}
        };
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = (uploadEvent) => {
          const fileContent = uploadEvent.target.result;
          setAttachments((prev) => [
            ...prev,
            {
              type: 'file',
              name: file.name,
              size: (file.size / 1024).toFixed(1) + ' KB',
              content: typeof fileContent === 'string' ? fileContent.substring(0, 200000) : ''
            }
          ]);
          try { audioEngine.playSfx('click'); } catch (err) {}
        };
        reader.readAsText(file);
      }
    });
  };

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(Math.max(scrollHeight, 24), 200)}px`;
    }
  }, [text]);

  const toggleRecording = () => {
    if (!speechSupported || !recognitionRef.current) {
      alert('Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    try { audioEngine.playSfx('click'); } catch (e) {}

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      recognitionRef.current.start();
      setIsRecording(true);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = () => {
    if (isLoading) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;

    try { audioEngine.playSfx('click'); } catch (e) {}

    // If text is empty but image/attachment is present, provide natural default prompt
    const effectiveText = trimmed || (attachments.some((a) => a.type === 'image')
      ? 'Analyze this image in detail and describe what it contains.'
      : 'Analyze this file in detail.');

    onSendMessage({
      text: effectiveText,
      rawText: trimmed,
      attachments: [...attachments],
      webSearch: webSearchEnabled,
      reasoning: reasoningEnabled
    });

    setText('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = '24px';
    }
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setAttachments((prev) => [
          ...prev,
          {
            type: 'image',
            name: file.name,
            size: (file.size / 1024).toFixed(1) + ' KB',
            data: uploadEvent.target.result
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
    setMenuOpen(false);
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (file.type && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (uploadEvent) => {
          setAttachments((prev) => [
            ...prev,
            {
              type: 'image',
              name: file.name,
              size: (file.size / 1024).toFixed(1) + ' KB',
              data: uploadEvent.target.result
            }
          ]);
        };
        reader.readAsDataURL(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const fileContent = uploadEvent.target.result;
        setAttachments((prev) => [
          ...prev,
          {
            type: 'file',
            name: file.name,
            size: (file.size / 1024).toFixed(1) + ' KB',
            content: typeof fileContent === 'string' ? fileContent.substring(0, 200000) : ''
          }
        ]);
      };
      reader.readAsText(file);
    });
    e.target.value = '';
    setMenuOpen(false);
  };

  const handleAddLink = () => {
    const url = prompt('Enter a website or YouTube URL for Bang AI to analyze:');
    if (url && url.trim()) {
      setText((prev) => (prev ? `${prev}\nAnalyze this web link: ${url.trim()}` : `Analyze this web link: ${url.trim()}`));
    }
    setMenuOpen(false);
  };

  const removeAttachment = (idx) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const canSend = text.trim().length > 0 || attachments.length > 0;

  return (
    <div style={{
      width: '100%',
      maxWidth: '820px',
      margin: '0 auto',
      padding: '0 16px',
      position: 'relative'
    }}>
      {/* ─── HIDDEN FILE INPUTS ─── */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={handleImageUpload}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.json,.csv,.js,.py,.html,.css"
        multiple
        style={{ display: 'none' }}
        onChange={handleFileUpload}
      />

      {/* ─── MAIN CHATGPT CAPSULE CONTAINER ─── */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          background: isDraggingOver ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-card)',
          borderRadius: '26px',
          border: isDraggingOver ? '2px dashed #6366f1' : '1px solid var(--border-medium)',
          boxShadow: isDraggingOver ? '0 0 20px rgba(99, 102, 241, 0.3)' : 'var(--shadow-prompt, 0 10px 30px rgba(0, 0, 0, 0.12))',
          backdropFilter: 'blur(16px)',
          padding: '10px 14px 10px 14px',
          transition: 'all 0.15s ease',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px'
        }}
      >
        {/* Attachment Badges Tray */}
        {attachments.length > 0 && (
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            paddingBottom: '6px',
            borderBottom: '1px solid var(--border-subtle)'
          }}>
            {attachments.map((att, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'var(--bg-pill)',
                  borderRadius: '8px',
                  padding: '4px 8px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {att.type === 'image' ? (
                  <img
                    src={att.data}
                    alt={att.name}
                    style={{ width: '22px', height: '22px', borderRadius: '4px', objectFit: 'cover' }}
                  />
                ) : (
                  <FileText size={14} color="#818cf8" />
                )}
                <span style={{ maxWidth: '120px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {att.name}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>({att.size})</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Text Input Row */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', width: '100%' }}>
          {/* Plus Action Menu Button */}
          <div style={{ position: 'relative' }} ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: menuOpen ? 'var(--bg-card-hover)' : 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease',
                flexShrink: 0
              }}
              title="Add attachments or actions"
            >
              <Paperclip size={16} />
            </button>

            {/* ChatGPT-style Popup Menu */}
            {menuOpen && (
              <div style={{
                position: 'absolute',
                bottom: '44px',
                left: '0',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-medium)',
                borderRadius: '16px',
                padding: '6px',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                zIndex: 200,
                minWidth: '220px'
              }}>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '13px',
                    textAlign: 'left',
                    transition: 'background 0.12s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <ImageIcon size={16} color="#38bdf8" />
                  <span>Attach Image (Vision)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '13px',
                    textAlign: 'left',
                    transition: 'background 0.12s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <FileText size={16} color="#10b981" />
                  <span>Upload Document</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddLink}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '13px',
                    textAlign: 'left',
                    transition: 'background 0.12s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <LinkIcon size={16} color="#fbbf24" />
                  <span>Add Web Link</span>
                </button>

                {typeof onSelectQuickAction === 'function' && (
                  <>
                    <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />
                    <button
                      type="button"
                      onClick={() => { onSelectQuickAction('hook'); setMenuOpen(false); }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        fontSize: '13px',
                        textAlign: 'left'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <Sparkles size={16} color="#ec4899" />
                      <span>3s Viral Hook Crafter</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSelectQuickAction('script'); setMenuOpen(false); }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        fontSize: '13px',
                        textAlign: 'left'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <Film size={16} color="#8b5cf6" />
                      <span>Viral Video Screenplay</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Auto-expanding Textarea */}
          <textarea
            ref={textareaRef}
            className="chat-prompt-textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              isRecording
                ? 'Listening... Speak now...'
                : chatMode === 'fiesta'
                  ? 'Ask both models simultaneously... (Enter to send)'
                  : 'Ask Bang AI anything, or search the web...'
            }
            rows={1}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              resize: 'none',
              fontSize: '15px',
              lineHeight: '1.4',
              color: 'var(--text-primary)',
              fontFamily: 'inherit',
              padding: '6px 0',
              maxHeight: '200px',
              minHeight: '24px'
            }}
          />

          {/* Speech-to-Text Mic Button */}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleRecording}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: isRecording ? '#ef4444' : 'transparent',
                border: 'none',
                color: isRecording ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease',
                flexShrink: 0,
                boxShadow: isRecording ? '0 0 12px rgba(239, 68, 68, 0.6)' : 'none'
              }}
              title={isRecording ? 'Stop voice recording' : 'Voice input (Dictation)'}
            >
              {isRecording ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}

          {/* Send / Stop Button */}
          {isLoading ? (
            <button
              type="button"
              onClick={() => {
                try { audioEngine.playSfx('click'); } catch (e) {}
                if (typeof onStopGeneration === 'function') onStopGeneration();
              }}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'var(--text-primary)',
                border: 'none',
                color: 'var(--bg-app)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
              title="Stop generating"
            >
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSend}
              disabled={!canSend}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: canSend ? 'var(--text-primary)' : 'var(--bg-input)',
                border: 'none',
                color: canSend ? 'var(--bg-app)' : 'var(--text-muted)',
                cursor: canSend ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease',
                flexShrink: 0
              }}
              title="Send message"
            >
              <ArrowUp size={16} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {/* Bottom Tools & Mode Pills Row */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '3px',
          borderTop: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
          gap: '6px'
        }}>
          {/* Left Mode Pill Badges & Model Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {/* Model Selector Pill (Single Mode) or Model Arena Badge */}
            {chatMode === 'fiesta' ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 9px',
                borderRadius: '99px',
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(168, 85, 247, 0.15))',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                color: 'var(--text-primary)',
                fontSize: '11px',
                fontWeight: 700
              }}>
                <Zap size={11} color="#a855f7" />
                <span>Model Arena</span>
              </div>
            ) : (
              <div style={{ position: 'relative' }} ref={modelMenuRef}>
                <button
                  type="button"
                  onClick={() => setModelMenuOpen(!modelMenuOpen)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 9px',
                    borderRadius: '99px',
                    background: modelMenuOpen ? 'var(--bg-card-hover)' : 'var(--bg-input)',
                    border: `1px solid ${modelMenuOpen ? 'var(--accent-primary, #6366f1)' : 'var(--border-subtle)'}`,
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  title="Select Bang AI Model"
                >
                  <ActiveIcon size={12} color="#6366f1" />
                  <span>{currentModel.shortName}</span>
                  <ChevronDown size={11} style={{ transform: modelMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease', opacity: 0.7 }} />
                </button>

              {/* Claude Desktop Floating Popover */}
              {modelMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 8px)',
                    left: 0,
                    width: '290px',
                    maxHeight: '360px',
                    overflowY: 'auto',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: '14px',
                    boxShadow: 'var(--shadow-lg, 0 12px 30px -5px rgba(0,0,0,0.45))',
                    padding: '6px',
                    zIndex: 200,
                    backdropFilter: 'blur(16px)'
                  }}
                  className="thin-scroll"
                >
                  <div style={{
                    padding: '6px 8px 4px 8px',
                    fontSize: '10px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                  }}>
                    Bang AI Models
                  </div>
                  {effectiveModels.map((m) => {
                    const isSelected = m.key === selectedModelKey || (m.key === 'bang-ai-auto' && !selectedModelKey);
                    const IconComp = m.icon;
                    const planId = user?.planEntitlements?.planId || user?.planId || 'free';
                    const freeModels = user?.planEntitlements?.chat?.freeModelsOnly || ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search'];
                    const isStarterModel = planId === 'free' && !user?.unlimitedCredits && !freeModels.includes(m.key) && m.key !== 'bang-ai-auto';
                    return (
                      <div
                        key={m.key}
                        onClick={() => {
                          try { audioEngine.playSfx('click'); } catch (e) {}
                          if (typeof onSelectModelKey === 'function') onSelectModelKey(m.key);
                          if (m.key === 'bang-ai-thinking' && !reasoningEnabled && typeof onToggleReasoning === 'function') {
                            onToggleReasoning(true);
                          }
                          if (m.key === 'bang-ai-search' && !webSearchEnabled && typeof onToggleWebSearch === 'function') {
                            onToggleWebSearch(true);
                          }
                          setModelMenuOpen(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 9px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          background: isSelected ? 'var(--bg-input)' : 'transparent',
                          border: `1px solid ${isSelected ? 'var(--border-subtle)' : 'transparent'}`,
                          marginBottom: '3px',
                          transition: 'background 0.12s ease'
                        }}
                        onMouseEnter={(e) => {
                          if (!isSelected) e.currentTarget.style.background = 'var(--bg-input)';
                        }}
                        onMouseLeave={(e) => {
                          if (!isSelected) e.currentTarget.style.background = 'transparent';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '6px',
                            background: isSelected ? 'rgba(99, 102, 241, 0.18)' : 'var(--bg-card-hover)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: isSelected ? 'var(--accent-primary, #6366f1)' : 'var(--text-muted)',
                            flexShrink: 0
                          }}>
                            <IconComp size={13} />
                          </div>
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: isSelected ? 700 : 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <span>{m.name}</span>
                              {isStarterModel && (
                                <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(245,158,11,0.16)', color: '#f59e0b' }}>
                                  STARTER+
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.2 }}>
                              {m.desc}
                            </div>
                          </div>
                        </div>
                        <span style={{
                          fontSize: '8.5px',
                          fontWeight: 800,
                          padding: '2px 5px',
                          borderRadius: '4px',
                          background: m.badgeBg,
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
            )}

            {/* Search Pill */}
            <button
              type="button"
              onClick={() => {
                try { audioEngine.playSfx('click'); } catch (e) {}
                if (typeof onToggleWebSearch === 'function') onToggleWebSearch();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 8px',
                borderRadius: '99px',
                background: webSearchEnabled ? 'rgba(14, 165, 233, 0.15)' : 'var(--bg-input)',
                border: `1px solid ${webSearchEnabled ? 'rgba(14, 165, 233, 0.4)' : 'transparent'}`,
                color: webSearchEnabled ? 'var(--accent-cyan, #0284c7)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 650,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title={webSearchEnabled ? 'Live Web Search is active' : 'Click to enable Live Web Search'}
            >
              <Globe size={11} />
              <span>Search</span>
              {webSearchEnabled && (
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#0284c7' }} />
              )}
            </button>

            {/* Think / Deep Reasoning Pill with High / Off Effort */}
            <button
              type="button"
              onClick={() => {
                try { audioEngine.playSfx('click'); } catch (e) {}
                if (typeof onToggleReasoning === 'function') onToggleReasoning();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 8px',
                borderRadius: '99px',
                background: reasoningEnabled ? 'rgba(168, 85, 247, 0.15)' : 'var(--bg-input)',
                border: `1px solid ${reasoningEnabled ? 'rgba(168, 85, 247, 0.4)' : 'transparent'}`,
                color: reasoningEnabled ? 'var(--accent-secondary, #9333ea)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 650,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title={reasoningEnabled ? 'Deep Reasoning Effort: High (Thinking Mode Active)' : 'Deep Reasoning Effort: Off'}
            >
              <Brain size={11} />
              <span>Deep Think: {reasoningEnabled ? 'High' : 'Off'}</span>
              {reasoningEnabled && (
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#9333ea', boxShadow: '0 0 5px #9333ea' }} />
              )}
            </button>

            {typeof onOpenMemory === 'function' && (
              <button
                type="button"
                onClick={() => {
                  try { audioEngine.playSfx('click'); } catch (e) {}
                  onOpenMemory();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 8px',
                  borderRadius: '99px',
                  background: memoryEnabled ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-input)',
                  border: `1px solid ${memoryEnabled ? 'rgba(16, 185, 129, 0.32)' : 'transparent'}`,
                  color: memoryEnabled ? '#10b981' : 'var(--text-muted)',
                  fontSize: '11px',
                  fontWeight: 650,
                  cursor: 'pointer'
                }}
                title="Manage Bang AI Persistent Memory across chats"
              >
                <Sparkles size={10} />
                <span>Memory{memoryFactsCount > 0 ? ` (${memoryFactsCount})` : ''}</span>
              </button>
            )}
          </div>

          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {(() => {
              const chatEnt = user?.planEntitlements?.chat;
              if (!chatEnt) return null;
              if (user?.unlimitedCredits || chatEnt.meteringMode === 'unlimited') {
                return (
                  <span style={{
                    fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px',
                    background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.25)'
                  }}>
                    ∞ Unlimited Chat
                  </span>
                );
              }
              if (chatEnt.meteringMode === 'per_message_credit') {
                return (
                  <span style={{
                    fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px',
                    background: 'rgba(99,102,241,0.12)', color: '#818cf8', border: '1px solid rgba(99,102,241,0.25)'
                  }}>
                    {chatEnt.creditCostPerMessage} Cr/msg
                  </span>
                );
              }
              const rem = Math.max(0, Number(chatEnt.remainingToday ?? chatEnt.dailyMessages ?? 10));
              const total = Number(chatEnt.dailyMessages ?? 10);
              return (
                <span
                  title={chatEnt.overflowChargesCredits ? `${rem}/${total} free messages left today (${chatEnt.creditCostAfterLimit || 1} Cr/msg after limit)` : `${rem}/${total} daily messages remaining`}
                  style={{
                    fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px',
                    background: rem > 0 ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.14)',
                    color: rem > 0 ? '#10b981' : '#f59e0b',
                    border: `1px solid ${rem > 0 ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.3)'}`
                  }}
                >
                  {rem > 0 ? `${rem}/${total} free today` : `${chatEnt.creditCostAfterLimit || 1} Cr overflow`}
                </span>
              );
            })()}
            <span>Bang AI 5.0</span>
            <span style={{ opacity: 0.5 }}>•</span>
            <span style={{ color: '#818cf8', fontWeight: 600 }}>
              {chatMode === 'fiesta' ? 'Multi-Model Arena' : 'Synced Memory • Streaming'}
            </span>
          </div>
        </div>
      </div>

      {/* ChatGPT Footnote Disclaimer */}
      <div style={{
        textAlign: 'center',
        padding: '8px 0 2px 0',
        fontSize: '11px',
        color: 'var(--text-muted)',
        userSelect: 'none'
      }}>
        Bang AI can make mistakes. Verify important info and viral statistics.
      </div>
    </div>
  );
}
