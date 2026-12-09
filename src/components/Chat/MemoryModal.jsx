import React, { useState, useEffect } from 'react';
import { Brain, X, Plus, Trash2, Check, Sparkles, Sliders, Edit2, MessageSquare } from 'lucide-react';
import { getAuthToken } from '../../utils/authClient';
import { audioEngine } from '../../audio/audioEngine';
import { BangAILogo } from '../Brand/BangAILogo';

const INSTRUCTION_STARTERS = [
  { label: 'Shorts Script Format', text: 'Format video scripts with Hook (0-3s), Body beats, and ending CTA.' },
  { label: 'B-Roll & Visual Cues', text: 'Include bracketed [Visual / Camera Cue] directions beside every voiceover line.' },
  { label: 'Concise & Direct', text: 'Keep answers tight, practical, and free of filler intros.' },
  { label: 'Hinglish Creator Style', text: 'Write energetic natural Hinglish narration suited for Indian YouTube audiences.' }
];

const MEMORY_CATEGORIES = [
  { value: 'preference', label: 'Preference' },
  { value: 'channel', label: 'Channel' },
  { value: 'niche', label: 'Niche' },
  { value: 'project', label: 'Project' },
  { value: 'workflow', label: 'Workflow' },
  { value: 'profile', label: 'Profile' },
  { value: 'instruction', label: 'Rule' }
];

export default function MemoryModal({ isOpen, onClose, onMemoryChanged }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [memory, setMemory] = useState({
    enabled: true,
    customInstructions: '',
    facts: [],
    recentThreadSummaries: []
  });
  const [newFactText, setNewFactText] = useState('');
  const [newFactCat, setNewFactCat] = useState('preference');
  const [editingFactId, setEditingFactId] = useState(null);
  const [editingFactText, setEditingFactText] = useState('');
  const [editingFactCat, setEditingFactCat] = useState('preference');
  const [savedNotice, setSavedNotice] = useState('');

  const loadMemory = async () => {
    const token = getAuthToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/.netlify/functions/chat?action=memories', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.memory) {
          setMemory({
            enabled: data.memory.enabled !== false,
            customInstructions: data.memory.customInstructions || '',
            facts: Array.isArray(data.memory.facts) ? data.memory.facts : [],
            recentThreadSummaries: Array.isArray(data.memory.recentThreadSummaries) ? data.memory.recentThreadSummaries : []
          });
        }
      }
    } catch (e) {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) loadMemory();
  }, [isOpen]);

  if (!isOpen) return null;

  const notifySaved = (msg) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2500);
    if (typeof onMemoryChanged === 'function') onMemoryChanged();
  };

  const handleSavePrefs = async () => {
    const token = getAuthToken();
    if (!token) return;
    setSaving(true);
    try { audioEngine.playSfx('click'); } catch (e) {}
    try {
      const res = await fetch('/.netlify/functions/chat?action=memories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          enabled: memory.enabled,
          customInstructions: memory.customInstructions
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.memory) setMemory(prev => ({ ...prev, ...data.memory }));
        notifySaved('Memory & Custom Instructions saved!');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddFact = async (e) => {
    e.preventDefault();
    const trimmed = newFactText.trim();
    const token = getAuthToken();
    if (!trimmed || !token) return;
    try { audioEngine.playSfx('click'); } catch (err) {}
    setSaving(true);
    try {
      const res = await fetch('/.netlify/functions/chat?action=memories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ text: trimmed, category: newFactCat })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.memory) {
          setMemory(prev => ({ ...data.memory, customInstructions: prev.customInstructions, enabled: prev.enabled }));
        }
        setNewFactText('');
        notifySaved('Memory fact added');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFact = async (factId) => {
    const token = getAuthToken();
    if (!token) return;
    try { audioEngine.playSfx('click'); } catch (err) {}
    const res = await fetch(`/.netlify/functions/chat?action=memories&id=${encodeURIComponent(factId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.memory) {
        setMemory(prev => ({ ...data.memory, customInstructions: prev.customInstructions, enabled: prev.enabled }));
      }
      if (editingFactId === factId) setEditingFactId(null);
      notifySaved('Removed memory item');
    }
  };

  const handleStartEditFact = (fact) => {
    setEditingFactId(fact.id);
    setEditingFactText(fact.text || '');
    setEditingFactCat(fact.category || 'preference');
  };

  const handleSaveEditFact = async (factId) => {
    const trimmed = editingFactText.trim();
    const token = getAuthToken();
    if (!trimmed || !token) return;
    try { audioEngine.playSfx('click'); } catch (err) {}
    setSaving(true);
    try {
      const res = await fetch('/.netlify/functions/chat?action=memories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ factId, text: trimmed, category: editingFactCat })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.memory) {
          setMemory(prev => ({ ...data.memory, customInstructions: prev.customInstructions, enabled: prev.enabled }));
        }
        setEditingFactId(null);
        setEditingFactText('');
        notifySaved('Memory fact updated');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecap = async (threadId) => {
    const token = getAuthToken();
    if (!token || !threadId) return;
    try { audioEngine.playSfx('click'); } catch (err) {}
    const res = await fetch(`/.netlify/functions/chat?action=memories&recapId=${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.memory) {
        setMemory(prev => ({ ...data.memory, customInstructions: prev.customInstructions, enabled: prev.enabled }));
      }
      notifySaved('Removed conversation recap');
    }
  };

  const handleApplyStarterInstruction = (snippet) => {
    try { audioEngine.playSfx('click'); } catch (err) {}
    setMemory(prev => {
      const existing = String(prev.customInstructions || '').trim();
      if (existing.toLowerCase().includes(snippet.toLowerCase())) return prev;
      const combined = existing ? `${existing}\n${snippet}` : snippet;
      return { ...prev, customInstructions: combined.slice(0, 1200) };
    });
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all remembered facts and cross-session summaries?')) return;
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch('/.netlify/functions/chat?action=memories&clear=all', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.memory) setMemory(prev => ({ ...prev, ...data.memory }));
      notifySaved('All chat memory cleared');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 8, 16, 0.72)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(640px, 100%)',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '20px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-medium)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BangAILogo size={34} rounded={10} />
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>Bang AI Persistent Memory</div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Synced across Dashboard Chat & Standalone Chat ({memory.facts.length} facts saved)
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn-outline" style={{ padding: '6px 8px' }}>
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="thin-scroll" style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {savedNotice && (
            <div style={{
              padding: '8px 12px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#10b981',
              fontSize: '12px',
              fontWeight: 650,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <Check size={14} />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Toggle + Custom Instructions */}
          <div style={{
            padding: '14px',
            borderRadius: '14px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>Remember context across conversations</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Automatically recalls your niche, preferences, and prior chats.</div>
              </div>
              <input
                type="checkbox"
                checked={memory.enabled}
                onChange={e => setMemory(prev => ({ ...prev, enabled: e.target.checked }))}
                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
              />
            </label>

            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Sliders size={12} />
                  <span>Custom Instructions (applied to every new reply)</span>
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {(memory.customInstructions || '').length}/1200
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={1200}
                value={memory.customInstructions}
                onChange={e => setMemory(prev => ({ ...prev, customInstructions: e.target.value }))}
                placeholder="e.g. Always structure scripts with visual B-roll notes. My target niche is Indian business documentaries..."
                style={{
                  width: '100%',
                  padding: '9px 11px',
                  borderRadius: '10px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box'
                }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                {INSTRUCTION_STARTERS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleApplyStarterInstruction(chip.text)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      fontSize: '11px',
                      fontWeight: 650,
                      cursor: 'pointer'
                    }}
                    title={chip.text}
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={handleSavePrefs} disabled={saving} className="btn-glow" style={{ padding: '6px 14px', fontSize: '12px' }}>
                {saving ? 'Saving...' : 'Save Memory Settings'}
              </button>
            </div>
          </div>

          {/* Add Explicit Memory */}
          <form onSubmit={handleAddFact} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={newFactCat}
              onChange={e => setNewFactCat(e.target.value)}
              style={{
                padding: '8px 10px',
                borderRadius: '10px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '12px'
              }}
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <input
              value={newFactText}
              onChange={e => setNewFactText(e.target.value)}
              placeholder="Teach Bang AI something to remember permanently..."
              style={{
                flex: 1,
                minWidth: '200px',
                padding: '8px 12px',
                borderRadius: '10px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '12.5px'
              }}
            />
            <button type="submit" disabled={saving || !newFactText.trim()} className="btn-glow" style={{ padding: '8px 14px', fontSize: '12px' }}>
              <Plus size={13} />
              <span>Add</span>
            </button>
          </form>

          {/* Saved Facts List */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
                Saved Memories ({memory.facts.length})
              </span>
              {memory.facts.length > 0 && (
                <button type="button" onClick={handleClearAll} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '11.5px', cursor: 'pointer', fontWeight: 650 }}>
                  Clear All
                </button>
              )}
            </div>

            {loading ? (
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '12px 0' }}>Loading memory profile...</div>
            ) : memory.facts.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '14px', borderRadius: '10px', border: '1px dashed var(--border-subtle)' }}>
                No explicit facts saved yet. Say "remember that..." in any chat or add a fact above.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {memory.facts.map((f) => {
                  const isEditing = editingFactId === f.id;
                  return (
                    <div key={f.id} style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg-input)',
                      border: isEditing ? '1px solid rgba(99,102,241,0.55)' : '1px solid var(--border-subtle)',
                      fontSize: '12.5px'
                    }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, flexWrap: 'wrap' }}>
                          <select
                            value={editingFactCat}
                            onChange={e => setEditingFactCat(e.target.value)}
                            style={{
                              padding: '4px 7px',
                              borderRadius: '7px',
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: '11.5px'
                            }}
                          >
                            {MEMORY_CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                          </select>
                          <input
                            value={editingFactText}
                            onChange={e => setEditingFactText(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveEditFact(f.id);
                              } else if (e.key === 'Escape') {
                                setEditingFactId(null);
                              }
                            }}
                            style={{
                              flex: 1,
                              minWidth: '160px',
                              padding: '5px 8px',
                              borderRadius: '7px',
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                              fontSize: '12.5px'
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditFact(f.id)}
                            disabled={saving || !editingFactText.trim()}
                            style={{ background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(16,185,129,0.4)', borderRadius: '7px', color: '#10b981', cursor: 'pointer', padding: '4px 6px', display: 'inline-flex', alignItems: 'center' }}
                            title="Save edit"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFactId(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                            title="Cancel"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                            <span style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              padding: '2px 6px',
                              borderRadius: '6px',
                              background: 'rgba(99,102,241,0.14)',
                              color: '#818cf8',
                              flexShrink: 0
                            }}>{f.category || 'note'}</span>
                            <span style={{ color: 'var(--text-primary)', wordBreak: 'break-word' }}>{f.text}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => handleStartEditFact(f)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '3px' }}
                              title="Edit this item"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFact(f.id)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '3px' }}
                              title="Forget this item"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cross-Session Conversation Recaps */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <MessageSquare size={12} />
                <span>Cross-Session Conversation Recaps ({memory.recentThreadSummaries.length})</span>
              </span>
            </div>

            {memory.recentThreadSummaries.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '12px 14px', borderRadius: '10px', border: '1px dashed var(--border-subtle)' }}>
                No conversation recaps saved yet. Recent chats automatically summarize here for cross-session continuity.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {memory.recentThreadSummaries.map((recap, idx) => (
                  <div key={recap.threadId || idx} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '12px'
                  }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '2px' }}>
                        {recap.title || recap.threadId || 'Conversation'}
                      </div>
                      <div style={{ color: 'var(--text-secondary)', lineHeight: 1.45, wordBreak: 'break-word' }}>
                        {recap.summary || 'Recent conversation context recorded.'}
                      </div>
                    </div>
                    {recap.threadId && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRecap(recap.threadId)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '3px', flexShrink: 0 }}
                        title="Delete this conversation recap"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
