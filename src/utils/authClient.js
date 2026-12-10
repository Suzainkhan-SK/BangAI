// authClient.js — Real Client-Side API Helper for Authentication
const AUTH_ENDPOINT = '/.netlify/functions/auth';

export async function registerUser({ name, email, password, channel, niche, plan }) {
  const response = await fetch(`${AUTH_ENDPOINT}?action=register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name,
      email,
      password,
      channel,
      niche,
      plan
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to create account');
  }

  if (data.token) {
    localStorage.setItem('bangai_token', data.token);
    localStorage.setItem('shortsai_token', data.token);
  }
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }
  // Clear any stale thread cache from prior sessions
  clearUserSessionData();

  if (data.token) {
    localStorage.setItem('bangai_token', data.token);
    localStorage.setItem('shortsai_token', data.token);
  }
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }

  return data;
}

export async function loginUser(email, password) {
  const response = await fetch(`${AUTH_ENDPOINT}?action=login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email,
      password
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Invalid email or password');
  }

  // Clear any stale thread/chat cache from prior sessions
  clearUserSessionData();

  if (data.token) {
    localStorage.setItem('bangai_token', data.token);
    localStorage.setItem('shortsai_token', data.token);
  }
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }

  return data;
}

export async function verifySession() {
  const token = localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token');
  if (!token) {
    // Purge any stale demo user from previous sessions
    localStorage.removeItem('bangai_user');
    localStorage.removeItem('shortsai_user');
    clearUserSessionData();
    return null;
  }

  try {
    const response = await fetch(`${AUTH_ENDPOINT}?action=me`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) {
      // Token expired or invalid — force clean logout
      localStorage.removeItem('bangai_token');
      localStorage.removeItem('bangai_user');
      localStorage.removeItem('shortsai_token');
      localStorage.removeItem('shortsai_user');
      clearUserSessionData();
      return null;
    }

    const data = await response.json();
    if (data.user) {
      localStorage.setItem('bangai_user', JSON.stringify(data.user));
      localStorage.setItem('shortsai_user', JSON.stringify(data.user));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
      }
      return data.user;
    }
  } catch (err) {
    console.warn('[authClient] Session verification error:', err.message);
  }

  return null;
}

export function clearUserSessionData() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('shortsai_all_threads');
    localStorage.removeItem('shortsai_active_thread_id');
    localStorage.removeItem('shortsai_session_id');
    localStorage.removeItem('bangai_chat_sessions');
    localStorage.removeItem('bangai_video_settings_v1');

    // Remove any user-namespaced storage keys
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('shortsai_threads_') || key.startsWith('bangai_chat_sessions_'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
}

export function logoutUser() {
  localStorage.removeItem('bangai_token');
  localStorage.removeItem('bangai_user');
  localStorage.removeItem('shortsai_token');
  localStorage.removeItem('shortsai_user');
  clearUserSessionData();
}

export async function updateUserSettings(settings, extra = {}) {
  const token = getAuthToken();
  if (!token) throw new Error('Please sign in to save settings.');

  const res = await fetch(`${AUTH_ENDPOINT}?action=update-profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      settings,
      ...(extra && typeof extra === 'object' ? extra : {})
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to save settings (HTTP ${res.status})`);
  }
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
    return data.user;
  }
  return null;
}

export async function updateUserProfile(fields) {
  const token = getAuthToken();
  if (!token) throw new Error('Please sign in to update your profile.');

  const res = await fetch(`${AUTH_ENDPOINT}?action=update-profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(fields || {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update profile.');
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }
  return data.user;
}

export async function changeUserPassword({ currentPassword, newPassword }) {
  const token = getAuthToken();
  if (!token) throw new Error('Please sign in again.');
  const res = await fetch(`${AUTH_ENDPOINT}?action=change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ currentPassword, newPassword })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to change password.');
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }
  return data;
}

export async function exportUserData() {
  const token = getAuthToken();
  if (!token) throw new Error('Please sign in to export your data.');
  const res = await fetch(`${AUTH_ENDPOINT}?action=export-data`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to export account data.');
  return data;
}

export async function deleteUserAccount(confirmText = 'DELETE') {
  const token = getAuthToken();
  if (!token) throw new Error('Please sign in first.');
  const res = await fetch(`${AUTH_ENDPOINT}?action=delete-account`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ confirm: confirmText })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete account.');
  logoutUser();
  return data;
}

export const GOOGLE_CLIENT_ID = '332704127629-qeh7u7cvkjdpieluefmpcef85q64khin.apps.googleusercontent.com';

// Verify Google ID Token from Google Identity Services (GSI)
export async function verifyGoogleCredential(credential) {
  const response = await fetch(`${AUTH_ENDPOINT}?action=google-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Google login verification failed');
  }

  if (data.token) {
    localStorage.setItem('bangai_token', data.token);
    localStorage.setItem('shortsai_token', data.token);
  }
  if (data.user) {
    localStorage.setItem('bangai_user', JSON.stringify(data.user));
    localStorage.setItem('shortsai_user', JSON.stringify(data.user));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: data.user }));
    }
  }

  return data;
}

// Generate Direct Google OAuth 2.0 URL
export function getGoogleOAuthUrl(returnView = 'dashboard') {
  if (typeof window === 'undefined') return '#';
  const origin = window.location.origin;
  const redirectUri = `${origin}/.netlify/functions/google-auth-callback`;
  const returnUrl = `${origin}/#/${returnView}`;
  const state = btoa(JSON.stringify({ returnUrl }));

  return `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent('openid email profile')}` +
    `&access_type=offline` +
    `&prompt=${encodeURIComponent('select_account consent')}` +
    `&state=${encodeURIComponent(state)}`;
}

// Smart 1-Click Google Authentication (Direct OAuth Navigation)
export function initiateGoogleAuth(returnView = 'dashboard') {
  if (typeof window !== 'undefined') {
    const targetUrl = getGoogleOAuthUrl(returnView);
    window.location.href = targetUrl;
  }
}

export function getAuthToken() {
  return typeof window !== 'undefined' ? (localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token') || '') : '';
}

export function updateStoredUserBilling(billingPatch) {
  if (typeof window === 'undefined' || !billingPatch || typeof billingPatch !== 'object') return null;
  try {
    const raw = localStorage.getItem('bangai_user') || localStorage.getItem('shortsai_user');
    if (!raw) return null;
    const current = JSON.parse(raw);
    const merged = {
      ...current,
      ...billingPatch
    };
    localStorage.setItem('bangai_user', JSON.stringify(merged));
    localStorage.setItem('shortsai_user', JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('bangai:user-updated', { detail: merged }));
    return merged;
  } catch (e) {
    return null;
  }
}

export function getStoredUser() {
  // STRICT: User is only valid if a real JWT token exists in storage
  const token = typeof window !== 'undefined' ? (localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token')) : null;
  if (!token) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('bangai_user');
      localStorage.removeItem('shortsai_user');
    }
    return null;
  }

  try {
    const saved = localStorage.getItem('bangai_user') || localStorage.getItem('shortsai_user');
    return saved ? JSON.parse(saved) : null;
  } catch (e) {
    return null;
  }
}

// 1-Click Popup for Connecting / Reconnecting YouTube Channels & Google Sheets
export function openGoogleOAuthPopup(returnView = 'profile') {
  if (typeof window === 'undefined') return;
  const token = getAuthToken();
  const user = getStoredUser() || {};
  const userId = user.id || user._id || user.userId || 'creator';
  const email = user.email || '';
  const origin = window.location.origin;
  const connectUrl = `/.netlify/functions/google-oauth?action=connect&userId=${encodeURIComponent(userId)}&email=${encodeURIComponent(email)}&returnUrl=${encodeURIComponent(origin + '/#/' + returnView)}&token=${encodeURIComponent(token || '')}`;

  const popupWidth = 560;
  const popupHeight = 680;
  const left = window.screenLeft + (window.outerWidth - popupWidth) / 2;
  const top = window.screenTop + (window.outerHeight - popupHeight) / 2;

  try {
    const popup = window.open(
      connectUrl,
      'BangGoogleOAuth',
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},status=no,toolbar=no,menubar=no`
    );
    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      window.location.href = connectUrl;
    }
  } catch (e) {
    window.location.href = connectUrl;
  }
}

