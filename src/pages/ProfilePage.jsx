import React, { useState, useEffect } from 'react';
import {
  User, CheckCircle2, Zap, Key, Copy, Check, ExternalLink,
  ShieldCheck, Film, Plus, Trash2, RefreshCw, AlertCircle, Star,
  Layers, FileSpreadsheet, AlertTriangle, Download, Code2, Wallet,
  Lock, Edit3, Save, X, ArrowUpRight
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import {
  getAuthToken,
  updateStoredUserBilling,
  updateUserProfile,
  changeUserPassword,
  exportUserData,
  deleteUserAccount
} from '../utils/authClient';
import { useBreakpoint } from '../hooks/useMediaQuery';

export default function ProfilePage({ user, onNavigateToDashboard, onNavigateToSettings, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const [activeTab, setActiveTab] = useState('overview');
  const [imgError, setImgError] = useState(false);
  const [notice, setNotice] = useState(null); // { type: 'success' | 'error', message: string }

  // Profile Edit State
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    channel: user?.channel || '',
    niche: user?.niche || ''
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Publishing & Billing Data State
  const [billingSummary, setBillingSummary] = useState(null);
  const [channels, setChannels] = useState([]);
  const [sheetsList, setSheetsList] = useState([]);
  const [sheetsStatus, setSheetsStatus] = useState({ connected: false });
  const [loadingChannels, setLoadingChannels] = useState(true);

  // API Key State
  const [newKeyName, setNewKeyName] = useState('Production Pipeline Key');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedSecretKey, setRevealedSecretKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [keyActionError, setKeyActionError] = useState('');

  // Custom Google Sheet Modal State
  const [showAddSheetModal, setShowAddSheetModal] = useState(false);
  const [sheetInputUrl, setSheetInputUrl] = useState('');
  const [sheetInputTitle, setSheetInputTitle] = useState('');
  const [isSubmittingSheet, setIsSubmittingSheet] = useState(false);

  // Permanent Channel Face Editor State
  const [editingFaceChannelId, setEditingFaceChannelId] = useState(null);
  const [faceForm, setFaceForm] = useState({ characterImageUrl: '', characterName: '', characterGender: 'auto' });
  const [savingFace, setSavingFace] = useState(false);
  const [faceError, setFaceError] = useState('');

  // Security Tab State
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setProfileForm({
      name: user?.name || '',
      channel: user?.channel || '',
      niche: user?.niche || ''
    });
    setImgError(false);
  }, [user?.name, user?.channel, user?.niche, user?.avatar]);

  const notify = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => {
      setNotice(prev => (prev?.message === message ? null : prev));
    }, 6000);
  };

  const fetchPublishingData = async () => {
    setLoadingChannels(true);
    try {
      const token = getAuthToken();
      const [oauthRes, sumRes] = await Promise.all([
        fetch('/.netlify/functions/google-oauth?action=channels', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }),
        fetch('/.netlify/functions/billing?action=summary', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }).catch(() => null)
      ]);
      const data = await oauthRes.json().catch(() => ({}));
      if (data) {
        if (Array.isArray(data.channels)) setChannels(data.channels);
        if (Array.isArray(data.sheets)) setSheetsList(data.sheets);
        if (data.sheetsStatus) setSheetsStatus(data.sheetsStatus);
      }
      if (sumRes && sumRes.ok) {
        const sumData = await sumRes.json().catch(() => ({}));
        if (sumData?.success) {
          setBillingSummary(sumData);
          if (sumData.billing) updateStoredUserBilling(sumData.billing);
        }
      }
    } catch (err) {
      console.error('[ProfilePage] Failed loading account telemetry:', err);
    } finally {
      setLoadingChannels(false);
    }
  };

  useEffect(() => {
    const handleOAuthMessage = (event) => {
      if (event.data?.type === 'BANG_OAUTH_SUCCESS') {
        const chName = event.data.channel || 'Account';
        notify('success', `Successfully connected Google account: ${chName}`);
        audioEngine.playSfx('boom');
        fetchPublishingData();
        setTimeout(fetchPublishingData, 700);
      } else if (event.data?.type === 'BANG_OAUTH_ERROR') {
        notify('error', `Google authorization failed: ${event.data.error || 'Access denied'}`);
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    window.addEventListener('focus', fetchPublishingData);

    const hash = window.location.hash || '';
    const search = window.location.search || (hash.includes('?') ? hash.substring(hash.indexOf('?')) : '');
    const params = new URLSearchParams(search);
    if (params.get('oauth') === 'success') {
      const chName = params.get('channel') || 'Account';
      notify('success', `Successfully connected: ${chName}`);
      audioEngine.playSfx('boom');
      fetchPublishingData();
      window.history.replaceState({}, document.title, window.location.pathname + '#/profile');
    } else if (params.get('error')) {
      notify('error', `Google authorization failed: ${params.get('error')}`);
    }

    fetchPublishingData();
    return () => {
      window.removeEventListener('message', handleOAuthMessage);
      window.removeEventListener('focus', fetchPublishingData);
    };
  }, []);

  const handleSaveProfileDetails = async (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      notify('error', 'Display name cannot be empty.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile({
        name: profileForm.name.trim(),
        channel: profileForm.channel.trim(),
        niche: profileForm.niche.trim()
      });
      setEditingProfile(false);
      notify('success', 'Profile details saved to your BangAI account.');
      audioEngine.playSfx('success');
    } catch (err) {
      notify('error', err.message);
      audioEngine.playSfx('error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConnectGoogle = () => {
    audioEngine.playSfx('shimmer');
    const token = getAuthToken();
    const userId = user?.id || user?._id || 'creator';
    const email = user?.email || '';
    const origin = window.location.origin;
    const connectUrl = `/.netlify/functions/google-oauth?action=connect&userId=${encodeURIComponent(userId)}&email=${encodeURIComponent(email)}&returnUrl=${encodeURIComponent(origin + '/#/profile')}&token=${encodeURIComponent(token || '')}`;

    const popupWidth = 560;
    const popupHeight = 680;
    const left = window.screenLeft + (window.outerWidth - popupWidth) / 2;
    const top = window.screenTop + (window.outerHeight - popupHeight) / 2;

    try {
      const popup = window.open(connectUrl, 'BangGoogleOAuth', `width=${popupWidth},height=${popupHeight},left=${left},top=${top},status=no,toolbar=no,menubar=no`);
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        window.location.href = connectUrl;
      }
    } catch (_) {
      window.location.href = connectUrl;
    }
  };

  const handleSetDefaultChannel = async (channelId) => {
    audioEngine.playSfx('click');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=set-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ channelId })
      });
      if (!res.ok) throw new Error('Failed to update default channel');
      setChannels(prev => prev.map(c => ({ ...c, isDefault: c.channelId === channelId })));
      notify('success', 'Default YouTube upload channel updated.');
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDisconnectChannel = async (channelId, title) => {
    if (!window.confirm(`Disconnect YouTube channel "${title}"? Scheduled uploads using it will pause until reconnected.`)) return;
    audioEngine.playSfx('click');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ channelId })
      });
      if (!res.ok) throw new Error('Failed to disconnect channel');
      setChannels(prev => prev.filter(c => c.channelId !== channelId));
      notify('success', `Channel "${title}" disconnected.`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleOpenFaceEditor = (channel) => {
    audioEngine.playSfx('click');
    setFaceForm({
      characterImageUrl: channel.characterImageUrl || '',
      characterName: channel.characterName || '',
      characterGender: channel.characterGender || 'auto'
    });
    setFaceError('');
    setEditingFaceChannelId(channel.channelId);
  };

  const handleSaveChannelFace = async (channelId) => {
    const rawUrl = faceForm.characterImageUrl.trim();
    if (!rawUrl) {
      setFaceError('Please enter a reference portrait URL.');
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad protocol');
    } catch {
      setFaceError('Enter a valid http:// or https:// image URL.');
      return;
    }
    setSavingFace(true);
    setFaceError('');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/channel-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'set',
          channelId,
          characterImageUrl: rawUrl,
          characterName: faceForm.characterName.trim(),
          characterGender: faceForm.characterGender
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save channel face.');
      setChannels(prev => prev.map(c => c.channelId === channelId ? {
        ...c,
        characterImageUrl: data.channel?.characterImageUrl || rawUrl,
        characterName: data.channel?.characterName || faceForm.characterName.trim(),
        characterGender: data.channel?.characterGender || faceForm.characterGender
      } : c));
      setEditingFaceChannelId(null);
      notify('success', 'Permanent channel face saved.');
      audioEngine.playSfx('success');
    } catch (err) {
      setFaceError(err.message);
      audioEngine.playSfx('error');
    } finally {
      setSavingFace(false);
    }
  };

  const handleRemoveChannelFace = async (channelId) => {
    if (!window.confirm('Remove saved character face from this channel?')) return;
    setSavingFace(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/channel-face', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'remove', channelId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove channel face.');
      setChannels(prev => prev.map(c => c.channelId === channelId ? {
        ...c, characterImageUrl: '', characterName: '', characterGender: 'auto'
      } : c));
      notify('success', 'Channel character face removed.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSavingFace(false);
    }
  };

  const handleAutoCreateSheet = async () => {
    audioEngine.playSfx('shimmer');
    setIsSubmittingSheet(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=add-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.sheet) {
        setSheetsList(prev => [data.sheet, ...prev]);
        notify('success', 'Created new "Bang AI Production Log" Google Sheet in your Drive.');
        audioEngine.playSfx('boom');
      } else {
        if (data.needsOAuth || res.status === 401) {
          notify('error', data.error || 'Connect Google OAuth first so BangAI can create sheets in Drive.');
          handleConnectGoogle();
        } else {
          notify('error', data.error || 'Failed to auto-create spreadsheet.');
        }
      }
    } catch (err) {
      notify('error', err.message);
    } finally {
      setIsSubmittingSheet(false);
    }
  };

  const handleLinkCustomSheet = async (e) => {
    e.preventDefault();
    if (!sheetInputUrl.trim()) return;
    setIsSubmittingSheet(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=add-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          url: sheetInputUrl.trim(),
          title: sheetInputTitle.trim() || 'Custom Production Log'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.sheet) {
        setSheetsList(prev => [data.sheet, ...prev]);
        setShowAddSheetModal(false);
        setSheetInputUrl('');
        setSheetInputTitle('');
        notify('success', 'Google Sheet linked successfully.');
        audioEngine.playSfx('success');
      } else {
        notify('error', data.error || 'Failed to link Google Sheet.');
      }
    } catch (err) {
      notify('error', err.message);
    } finally {
      setIsSubmittingSheet(false);
    }
  };

  const handleSetDefaultSheet = async (sheetId) => {
    try {
      const token = getAuthToken();
      await fetch('/.netlify/functions/google-oauth?action=set-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sheetId })
      });
      setSheetsList(prev => prev.map(s => ({ ...s, isDefault: s.sheetId === sheetId || s.spreadsheetId === sheetId })));
      notify('success', 'Default Google Sheet updated.');
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDisconnectSheet = async (sheetId, title) => {
    if (!window.confirm(`Disconnect Google Sheet "${title}"?`)) return;
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=disconnect-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sheetId })
      });
      if (!res.ok) throw new Error('Failed to disconnect sheet');
      setSheetsList(prev => prev.filter(s => s.sheetId !== sheetId && s.spreadsheetId !== sheetId));
      notify('success', `Spreadsheet "${title}" disconnected.`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCreateRealApiKey = async () => {
    setCreatingKey(true);
    setKeyActionError('');
    setRevealedSecretKey('');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=create-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: newKeyName || 'Production Key' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setKeyActionError(data.message || data.error || 'Could not generate key');
        audioEngine.playSfx('error');
        return;
      }
      setRevealedSecretKey(data.apiKey || '');
      setBillingSummary(prev => ({ ...(prev || {}), apiKeys: data.keys || [] }));
      notify('success', 'New API key generated. Copy it now — it will never be shown again.');
      audioEngine.playSfx('success');
    } catch (err) {
      setKeyActionError(err.message);
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeRealApiKey = async (keyId) => {
    if (!window.confirm('Revoke this API key immediately? Any requests using it will fail.')) return;
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=revoke-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ keyId })
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        setBillingSummary(prev => ({ ...(prev || {}), apiKeys: data.keys || [] }));
        notify('success', 'API key revoked.');
      }
    } catch (err) {
      setKeyActionError(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      notify('error', 'New password must be at least 6 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      notify('error', 'New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const res = await changeUserPassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      notify('success', res.message || 'Password updated cleanly.');
      audioEngine.playSfx('success');
    } catch (err) {
      notify('error', err.message);
      audioEngine.playSfx('error');
    } finally {
      setSavingPw(false);
    }
  };

  const handleExportFullData = async () => {
    setExportingData(true);
    try {
      const bundle = await exportUserData();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bangai-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'Exported complete account JSON bundle.');
    } catch (err) {
      notify('error', err.message);
    } finally {
      setExportingData(false);
    }
  };

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await deleteUserAccount('DELETE');
      if (typeof onNavigate === 'function') onNavigate('');
      window.location.reload();
    } catch (err) {
      notify('error', err.message);
      setDeletingAccount(false);
    }
  };

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px'
  };

  const creditsTotal = billingSummary?.credits?.unlimited
    ? '∞'
    : Number(billingSummary?.credits?.total ?? user?.credits ?? 90).toLocaleString();
  const planName = billingSummary?.plan?.name || user?.plan || 'Free Sandbox';
  const usage = billingSummary?.usage || {};
  const isGoogleLinked = user?.authProvider === 'google' || channels.length > 0 || sheetsStatus.connected;

  return (
    <div style={{ maxWidth: '1120px', margin: '0 auto', padding: isMobile ? '20px 14px 72px' : '36px 24px 96px', width: '100%' }}>
      {/* Notification Banner */}
      {notice && (
        <div style={{
          marginBottom: '18px', padding: '12px 16px', borderRadius: '12px',
          background: notice.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          border: `1px solid ${notice.type === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
          color: notice.type === 'success' ? '#10b981' : '#f87171',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
          fontSize: '13px', fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {notice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{notice.message}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Hero Account Identity Card */}
      <div style={{
        ...cardSurface,
        padding: isMobile ? '20px 16px' : '28px',
        marginBottom: '22px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            {user?.avatar && !imgError ? (
              <img
                src={user.avatar}
                alt={user.name || 'Avatar'}
                onError={() => setImgError(true)}
                style={{ width: '64px', height: '64px', borderRadius: '16px', objectFit: 'cover', border: '1px solid var(--border-medium)' }}
              />
            ) : (
              <div style={{
                width: '64px', height: '64px', borderRadius: '16px',
                background: 'linear-gradient(135deg, #ff4f00, #fb923c)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: '24px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif"
              }}>
                {(user?.name || user?.email || 'C')[0].toUpperCase()}
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 className="font-display" style={{ fontSize: 'clamp(20px, 3vw, 26px)', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  {user?.name || 'Bang Creator'}
                </h1>
                <span style={{
                  padding: '3px 10px', borderRadius: '99px', fontSize: '11px', fontWeight: 800,
                  background: 'rgba(255,79,0,0.12)', border: '1px solid rgba(255,79,0,0.3)', color: '#ff6d2b'
                }}>
                  {planName}
                </span>
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                {user?.email}
                {user?.channel ? ` · ${user.channel}` : ''}
                {user?.niche ? ` · ${user.niche}` : ''}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '2026'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                audioEngine.playSfx('click');
                setEditingProfile(!editingProfile);
              }}
              className="btn-outline"
              style={{ padding: '8px 13px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Edit3 size={13} />
              <span>{editingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
            </button>

            <button
              type="button"
              onClick={() => (typeof onNavigate === 'function' ? onNavigate('wallet') : null)}
              style={{
                padding: '8px 13px', fontSize: '12px', borderRadius: '10px',
                background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)', fontWeight: 700, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '6px'
              }}
            >
              <Zap size={13} fill="#ff4f00" color="#ff4f00" />
              <span>{creditsTotal} Cr Wallet</span>
              <ArrowUpRight size={13} />
            </button>

            {typeof onNavigateToSettings === 'function' && (
              <button
                type="button"
                onClick={onNavigateToSettings}
                className="btn-outline"
                style={{ padding: '8px 13px', fontSize: '12px' }}
              >
                Studio Settings
              </button>
            )}
          </div>
        </div>

        {/* Inline Edit Profile Drawer */}
        {editingProfile && (
          <form
            onSubmit={handleSaveProfileDetails}
            style={{
              paddingTop: '16px', borderTop: '1px solid var(--border-subtle)',
              display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr) auto',
              gap: '10px', alignItems: 'end'
            }}
          >
            <div>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Display Name</label>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm(p => ({ ...p, name: e.target.value }))}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Studio / Brand Name</label>
              <input
                type="text"
                placeholder="e.g. Mystery Vault Shorts"
                value={profileForm.channel}
                onChange={(e) => setProfileForm(p => ({ ...p, channel: e.target.value }))}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Primary Content Niche</label>
              <input
                type="text"
                placeholder="e.g. World Mysteries, Finance, Tech"
                value={profileForm.niche}
                onChange={(e) => setProfileForm(p => ({ ...p, niche: e.target.value }))}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
            </div>
            <button type="submit" disabled={savingProfile} className="btn-glow" style={{ padding: '9px 18px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Save size={13} />
              <span>{savingProfile ? 'Saving...' : 'Save'}</span>
            </button>
          </form>
        )}

        {/* Real Monthly Usage Metrics */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(6, 1fr)',
          gap: '10px',
          paddingTop: '14px',
          borderTop: '1px solid var(--border-subtle)'
        }}>
          {[
            { label: 'YouTube Channels', val: channels.length },
            { label: 'Production Sheets', val: sheetsList.length },
            { label: 'Templates (Month)', val: usage.templatesThisMonth ?? 0 },
            { label: 'Director Runs', val: usage.directorRunsThisMonth ?? 0 },
            { label: 'Thumbnails', val: usage.thumbnailsThisMonth ?? 0 },
            { label: 'API Requests', val: usage.apiCallsThisMonth ?? 0 }
          ].map((stat, idx) => (
            <div key={idx} style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--bg-input)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>{stat.label}</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '2px', fontFamily: "'Space Grotesk', sans-serif" }}>{stat.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Horizontal Tab Bar */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '22px' }}>
        {[
          { id: 'overview', label: `Channels & Face Lock (${channels.length})`, icon: Film },
          { id: 'sheets', label: `Google Sheets (${sheetsList.length})`, icon: FileSpreadsheet },
          { id: 'wallet', label: 'Credit Snapshot', icon: Wallet },
          { id: 'api', label: 'Developer API Keys', icon: Key },
          { id: 'security', label: 'Security & Data', icon: ShieldCheck }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => { audioEngine.playSfx('click'); setActiveTab(tab.id); }}
              style={{
                padding: '9px 14px', borderRadius: '10px', cursor: 'pointer',
                background: isActive ? 'var(--text-primary)' : 'var(--bg-card)',
                color: isActive ? 'var(--bg-app)' : 'var(--text-secondary)',
                border: `1px solid ${isActive ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                fontSize: '12.5px', fontWeight: 700,
                display: 'inline-flex', alignItems: 'center', gap: '7px'
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CHANNELS & FACE LOCK */}
      {activeTab === 'overview' && (
        <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
                Connected YouTube Channels
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                Direct OAuth publishing and recurring presenter face lock for autonomous pipelines.
              </p>
            </div>
            <button type="button" onClick={handleConnectGoogle} className="btn-glow" style={{ padding: '9px 16px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Plus size={15} />
              <span>Connect YouTube Channel</span>
            </button>
          </div>

          {channels.some(c => c.needsReconnect || c.isTokenExpired) && (
            <div style={{
              marginBottom: '16px', padding: '12px 16px', borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#f87171', fontSize: '13px', fontWeight: 600 }}>
                <AlertTriangle size={16} />
                <span>One or more Google tokens expired. Reconnect OAuth to keep auto-upload active.</span>
              </div>
              <button type="button" onClick={handleConnectGoogle} className="btn-outline" style={{ padding: '6px 12px', fontSize: '12px' }}>
                Reconnect Now
              </button>
            </div>
          )}

          {loadingChannels ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>Loading connected channels...</div>
          ) : channels.length === 0 ? (
            <div style={{ padding: '32px 20px', textAlign: 'center', borderRadius: '14px', background: 'var(--bg-input)', border: '1px dashed var(--border-medium)' }}>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>No YouTube channels connected yet</div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '6px 0 14px' }}>
                Link your YouTube channel once via Google OAuth 2.0 to publish Shorts directly from BangAI.
              </p>
              <button type="button" onClick={handleConnectGoogle} className="btn-outline" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                Connect Google / YouTube
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(330px, 1fr))', gap: '16px' }}>
              {channels.map((ch) => (
                <div key={ch.channelId} style={{ padding: '16px', borderRadius: '14px', background: 'var(--bg-input)', border: `1px solid ${ch.isDefault ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)'}`, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {ch.thumbnailUrl || ch.avatarUrl ? (
                      <img src={ch.thumbnailUrl || ch.avatarUrl} alt="" style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: '#ef4444', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>YT</div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ch.channelTitle || 'YouTube Channel'}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {ch.subscriberCount ? `${Number(ch.subscriberCount).toLocaleString()} subs · ` : ''}
                        {ch.customUrl || ch.channelId}
                      </div>
                    </div>
                    {ch.isDefault && (
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: 'rgba(16,185,129,0.12)', padding: '2px 8px', borderRadius: '99px' }}>Default</span>
                    )}
                  </div>

                  {/* Face Lock Box */}
                  <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                      Recurring Character Face Lock
                    </div>
                    {editingFaceChannelId === ch.channelId ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <input
                          type="url"
                          placeholder="Portrait image URL (https://...)"
                          value={faceForm.characterImageUrl}
                          onChange={(e) => setFaceForm(f => ({ ...f, characterImageUrl: e.target.value }))}
                          style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', fontSize: '12px', color: 'var(--text-primary)' }}
                        />
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="text"
                            placeholder="Character name (optional)"
                            value={faceForm.characterName}
                            onChange={(e) => setFaceForm(f => ({ ...f, characterName: e.target.value }))}
                            style={{ flex: 1, padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', fontSize: '12px', color: 'var(--text-primary)' }}
                          />
                          <select
                            value={faceForm.characterGender}
                            onChange={(e) => setFaceForm(f => ({ ...f, characterGender: e.target.value }))}
                            style={{ padding: '7px 8px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', fontSize: '12px', color: 'var(--text-primary)' }}
                          >
                            <option value="auto">Auto</option>
                            <option value="female">Female</option>
                            <option value="male">Male</option>
                          </select>
                        </div>
                        {faceError && <div style={{ fontSize: '11.5px', color: '#ef4444' }}>{faceError}</div>}
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button type="button" onClick={() => setEditingFaceChannelId(null)} className="btn-outline" style={{ padding: '4px 10px', fontSize: '11.5px' }}>Cancel</button>
                          <button type="button" disabled={savingFace} onClick={() => handleSaveChannelFace(ch.channelId)} className="btn-glow" style={{ padding: '4px 12px', fontSize: '11.5px' }}>
                            {savingFace ? 'Saving...' : 'Save Face'}
                          </button>
                        </div>
                      </div>
                    ) : ch.characterImageUrl ? (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <img src={ch.characterImageUrl} alt="" style={{ width: '30px', height: '30px', borderRadius: '8px', objectFit: 'cover' }} />
                          <span style={{ fontSize: '12px', fontWeight: 600 }}>{ch.characterName || 'Saved Persona'}</span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" onClick={() => handleOpenFaceEditor(ch)} className="btn-outline" style={{ padding: '4px 9px', fontSize: '11px' }}>Edit</button>
                          <button type="button" onClick={() => handleRemoveChannelFace(ch.channelId)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>No fixed face set</span>
                        <button type="button" onClick={() => handleOpenFaceEditor(ch)} className="btn-outline" style={{ padding: '4px 10px', fontSize: '11px' }}>+ Set Face</button>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                    {!ch.isDefault ? (
                      <button type="button" onClick={() => handleSetDefaultChannel(ch.channelId)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', padding: 0 }}>
                        <Star size={12} /> Set Default
                      </button>
                    ) : (
                      <span style={{ color: '#10b981', fontWeight: 700 }}>Active Upload Target</span>
                    )}
                    <button type="button" onClick={() => handleDisconnectChannel(ch.channelId, ch.channelTitle)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Trash2 size={12} /> Disconnect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GOOGLE SHEETS */}
      {activeTab === 'sheets' && (
        <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Google Sheets Anti-Repeat Logs</h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                Tracks generated topics, video links, and YouTube URLs automatically across runs.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setShowAddSheetModal(true)} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>
                + Link Existing Sheet
              </button>
              <button type="button" disabled={isSubmittingSheet} onClick={handleAutoCreateSheet} className="btn-glow" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                {isSubmittingSheet ? 'Creating...' : '1-Click Auto Create Sheet'}
              </button>
            </div>
          </div>

          {sheetsList.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', borderRadius: '14px', background: 'var(--bg-input)', border: '1px dashed var(--border-medium)', fontSize: '13px', color: 'var(--text-muted)' }}>
              No Google Sheets connected yet. Auto-create a structured production log in Google Drive or paste an existing Sheet URL.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {sheetsList.map((s) => (
                <div key={s.sheetId || s.spreadsheetId} style={{
                  padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-input)',
                  border: `1px solid ${s.isDefault ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)'}`,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                      {s.title || 'Production Log'} {s.isDefault && <span style={{ fontSize: '11px', color: '#10b981', marginLeft: '6px' }}>● Default</span>}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace', marginTop: '2px' }}>
                      {s.spreadsheetId}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {s.url && (
                      <a href={s.url} target="_blank" rel="noreferrer" className="btn-outline" style={{ padding: '6px 10px', fontSize: '11.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        Open <ExternalLink size={11} />
                      </a>
                    )}
                    {!s.isDefault && (
                      <button type="button" onClick={() => handleSetDefaultSheet(s.sheetId || s.spreadsheetId)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '11.5px' }}>
                        Set Default
                      </button>
                    )}
                    <button type="button" onClick={() => handleDisconnectSheet(s.sheetId || s.spreadsheetId, s.title)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '12px', cursor: 'pointer', fontWeight: 700 }}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CREDIT SNAPSHOT */}
      {activeTab === 'wallet' && (
        <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Credit Balance Overview</h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                Tier: <strong>{planName}</strong> · Spent this month: <strong>{billingSummary?.credits?.spentThisMonth ?? 0} Cr</strong>
              </p>
            </div>
            <button type="button" onClick={() => onNavigate?.('wallet')} className="btn-glow" style={{ padding: '9px 16px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span>Open Dedicated Credit Wallet</span>
              <ArrowUpRight size={14} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '12px' }}>
            <div style={{ padding: '16px', borderRadius: '14px', background: 'var(--bg-input)' }}>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Total Spendable Balance</div>
              <div style={{ fontSize: '26px', fontWeight: 900, color: '#ff6d2b', marginTop: '4px' }}>{creditsTotal} Cr</div>
            </div>
            <div style={{ padding: '16px', borderRadius: '14px', background: 'var(--bg-input)' }}>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Monthly Allowance</div>
              <div style={{ fontSize: '26px', fontWeight: 900, color: '#38bdf8', marginTop: '4px' }}>{billingSummary?.credits?.subscription ?? 0} Cr</div>
            </div>
            <div style={{ padding: '16px', borderRadius: '14px', background: 'var(--bg-input)' }}>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Permanent Top-Up Credits</div>
              <div style={{ fontSize: '26px', fontWeight: 900, color: '#10b981', marginTop: '4px' }}>{billingSummary?.credits?.topup ?? user?.credits ?? 90} Cr</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: API KEYS */}
      {activeTab === 'api' && (
        <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Developer API Keys</h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                {billingSummary?.entitlements?.api?.enabled
                  ? `Enabled on ${planName} (${billingSummary.entitlements.api.rpm} RPM · Scopes: ${(billingSummary.entitlements.api.allowedScopes || []).join(', ')})`
                  : 'REST API keys unlock starting on the Starter plan (templates & jobs).'}
              </p>
            </div>
            <button type="button" onClick={() => onNavigate?.('api')} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Code2 size={14} />
              <span>Interactive API Docs</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <input
              type="text"
              placeholder="Key label (e.g. Production Pipeline)"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              style={{ flex: 1, minWidth: '200px', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
            />
            <button type="button" disabled={creatingKey} onClick={handleCreateRealApiKey} className="btn-glow" style={{ padding: '9px 16px', fontSize: '12.5px' }}>
              {creatingKey ? 'Creating...' : '+ Generate Live Key'}
            </button>
          </div>

          {keyActionError && <div style={{ color: '#f87171', fontSize: '12.5px', marginBottom: '12px' }}>{keyActionError}</div>}

          {revealedSecretKey && (
            <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.35)', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <code style={{ fontSize: '12.5px', color: '#10b981', wordBreak: 'break-all' }}>{revealedSecretKey}</code>
              <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(revealedSecretKey); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}
                className="btn-outline"
                style={{ padding: '5px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {copiedKey ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                <span>{copiedKey ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          {(billingSummary?.apiKeys || []).length === 0 ? (
            <div style={{ padding: '20px', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '13px' }}>
              No active developer API keys yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(billingSummary?.apiKeys || []).map((k) => (
                <div key={k.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{k.name}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                      {k.prefix}•••••••• · Created {k.createdAt ? new Date(k.createdAt).toLocaleDateString() : '—'}
                    </div>
                  </div>
                  <button type="button" onClick={() => handleRevokeRealApiKey(k.id)} style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: REAL SECURITY & DATA */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Auth Methods & Password Management */}
          <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px' }}>
            <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={17} color="#10b981" />
              <span>Authentication & Password</span>
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Email & Password Sign-In</div>
                <div style={{ fontSize: '13.5px', fontWeight: 800, marginTop: '4px', color: user?.hasPassword ? '#10b981' : '#f59e0b' }}>
                  {user?.hasPassword ? 'Configured (PBKDF2 Protected)' : 'Not Set Yet (Google OAuth Account)'}
                </div>
              </div>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Google OAuth Integration</div>
                  <div style={{ fontSize: '13.5px', fontWeight: 800, marginTop: '4px', color: isGoogleLinked ? '#10b981' : 'var(--text-muted)' }}>
                    {isGoogleLinked ? 'Connected' : 'Not Connected'}
                  </div>
                </div>
                {!isGoogleLinked && (
                  <button type="button" onClick={handleConnectGoogle} className="btn-outline" style={{ padding: '6px 12px', fontSize: '11.5px' }}>Connect</button>
                )}
              </div>
            </div>

            <form onSubmit={handleChangePassword} style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(190px, 1fr)) auto', gap: '10px', alignItems: 'end' }}>
              {user?.hasPassword && (
                <div>
                  <label style={{ fontSize: '11.5px', color: 'var(--text-secondary)', fontWeight: 700, display: 'block', marginBottom: '5px' }}>Current Password</label>
                  <input
                    type="password"
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm(p => ({ ...p, currentPassword: e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              )}
              <div>
                <label style={{ fontSize: '11.5px', color: 'var(--text-secondary)', fontWeight: 700, display: 'block', marginBottom: '5px' }}>
                  {user?.hasPassword ? 'New Password (min 6 chars)' : 'Set Account Password'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm(p => ({ ...p, newPassword: e.target.value }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', color: 'var(--text-secondary)', fontWeight: 700, display: 'block', marginBottom: '5px' }}>Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm(p => ({ ...p, confirmPassword: e.target.value }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <button type="submit" disabled={savingPw} className="btn-glow" style={{ padding: '9px 18px', fontSize: '12.5px' }}>
                {savingPw ? 'Updating...' : (user?.hasPassword ? 'Update Password' : 'Set Password')}
              </button>
            </form>
          </div>

          {/* Export Full Data + Delete Account */}
          <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '26px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--text-primary)' }}>Export Full Account Data (JSON)</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Download your profile, channels metadata, sheets, credit ledger, automations, and recent threads. Secrets excluded.
                </div>
              </div>
              <button type="button" disabled={exportingData} onClick={handleExportFullData} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Download size={14} />
                <span>{exportingData ? 'Exporting...' : 'Download Export'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '15px', color: '#ef4444' }}>Delete BangAI Account</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Permanently deletes your user profile, pauses 24h automations, and revokes all API keys.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                style={{
                  padding: '8px 14px', fontSize: '12.5px', borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#f87171', fontWeight: 700, cursor: 'pointer'
                }}
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Sheet Modal */}
      {showAddSheetModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ ...cardSurface, maxWidth: '460px', width: '100%', padding: '24px' }}>
            <h3 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 8px' }}>Link Existing Google Spreadsheet</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Paste a Google Sheet URL or Spreadsheet ID to track your generated videos cleanly.
            </p>
            <form onSubmit={handleLinkCustomSheet} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                placeholder="Title (optional)"
                value={sheetInputTitle}
                onChange={(e) => setSheetInputTitle(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <input
                type="text"
                required
                placeholder="https://docs.google.com/spreadsheets/d/..."
                value={sheetInputUrl}
                onChange={(e) => setSheetInputUrl(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setShowAddSheetModal(false)} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>Cancel</button>
                <button type="submit" disabled={isSubmittingSheet} className="btn-glow" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                  {isSubmittingSheet ? 'Linking...' : 'Connect Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ ...cardSurface, maxWidth: '440px', width: '100%', padding: '24px', borderColor: 'rgba(239,68,68,0.45)' }}>
            <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#f87171', margin: '0 0 8px' }}>Confirm Account Deletion</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '14px' }}>
              Type <strong>DELETE</strong> below to permanently remove your BangAI account, revoke all API keys, and pause active automations.
            </p>
            <form onSubmit={handleConfirmDeleteAccount} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                required
                placeholder="Type DELETE"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid rgba(239,68,68,0.4)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setShowDeleteModal(false)} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>Cancel</button>
                <button
                  type="submit"
                  disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  style={{
                    padding: '8px 16px', fontSize: '12.5px', borderRadius: '10px', border: 'none',
                    background: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer',
                    opacity: deleteConfirmText.trim().toUpperCase() === 'DELETE' ? 1 : 0.5
                  }}
                >
                  {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
