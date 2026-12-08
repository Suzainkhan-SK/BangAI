import React, { useState, useEffect } from 'react';
import { Brain, X, Plus, Trash2, Check, Sparkles, Sliders } from 'lucide-react';
import { getAuthToken } from '../../utils/authClient';
import { audioEngine } from '../../audio/audioEngine';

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
        if (data.memory) setMemory(prev => ({ ...prev, ...data.memory }));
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
      if (data.memory) setMemory(prev => ({ ...prev, ...data.memory }));
      notifySaved('Removed memory item');
    }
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
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Brain size={18} />
            </div>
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
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '5px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Sliders size={12} />
                <span>Custom Instructions (applied to every new reply)</span>
              </div>
              <textarea
                rows={3}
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
              <option value="preference">Preference</option>
              <option value="channel">Channel</option>
              <option value="project">Project</option>
              <option value="profile">Profile</option>
              <option value="instruction">Rule</option>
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
                {memory.facts.map((f) => (
                  <div key={f.id} style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '12.5px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        padding: '2px 6px',
                        borderRadius: '6px',
                        background: 'rgba(99,102,241,0.14)',
                        color: '#818cf8'
                      }}>{f.category || 'note'}</span>
                      <span style={{ color: 'var(--text-primary)' }}>{f.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteFact(f.id)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                      title="Forget this item"
                    >
                      <Trash2 size={13} />
                    </button>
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
