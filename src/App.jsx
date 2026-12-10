import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardApp from './components/Dashboard/DashboardApp';
import StudioPage from './pages/StudioPage';
import TemplatesPage from './pages/TemplatesPage';
import BasicTemplatesPage from './pages/BasicTemplatesPage';
import ThumbnailStudioPage from './pages/ThumbnailStudioPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import ApiDocsPage from './pages/ApiDocsPage';
import DeveloperDocsPage from './pages/DeveloperDocsPage';
import OAuthConsentPage from './pages/OAuthConsentPage';
import PricingPage from './pages/PricingPage';
import WalletPage from './pages/WalletPage';
import RecentActivitiesPage from './pages/RecentActivitiesPage';
import ChatPage from './pages/ChatPage';
import AdminApp from './admin/AdminApp';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsPage from './pages/TermsPage';
import CompliancePage from './pages/CompliancePage';
import AboutPage from './pages/AboutPage';
import { audioEngine } from './audio/audioEngine';
import { getStoredUser, verifySession, logoutUser } from './utils/authClient';
import { ROUTES, matchRoute } from './routes';
import { VideoSettingsProvider } from './state/videoSettings';
import { useBreakpoint } from './hooks/useMediaQuery';
import SilkCursorAndHover from './components/Motion/SilkCursorAndHover';

export const APP_ROUTES = ROUTES;

// Helper to get initial route from URL hash or localStorage with auth check
function resolveInitialRoute() {
  if (typeof window !== 'undefined') {
    // Check if returning from Google OAuth
    const search = window.location.search || (window.location.hash.includes('?') ? window.location.hash.substring(window.location.hash.indexOf('?')) : '');
    const params = new URLSearchParams(search);
    if (params.get('auth') === 'google_success' && params.get('token')) {
      return matchRoute('dashboard');
    }

    const hash = window.location.hash;
    const matchedHash = hash ? matchRoute(hash) : null;
    const cleanPath = window.location.pathname && window.location.pathname !== '/' ? window.location.pathname : '';
    const matchedPath = cleanPath ? matchRoute(cleanPath) : null;
    const matched = matchedHash || matchedPath;
    const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));

    if (matched) {
      if (matched.private && !hasToken) {
        return matchRoute('login');
      }
      return matched;
    }

    const savedView = localStorage.getItem('bangai_view') || localStorage.getItem('shortsai_view');
    if (savedView) {
      const savedMatched = matchRoute(savedView);
      if (savedMatched) {
        if (savedMatched.private && !hasToken) {
          return matchRoute('login');
        }
        return savedMatched;
      }
    }
  }
  return matchRoute('');
}

// Helper to get initial theme from localStorage
function getInitialTheme() {
  if (typeof window !== 'undefined') {
    const savedTheme = localStorage.getItem('bangai_theme') || localStorage.getItem('shortsai_theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      return savedTheme;
    }
  }
  return 'dark';
}

function AppContent() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [user, setUser] = useState(getStoredUser);
  const [currentRoute, setCurrentRoute] = useState(resolveInitialRoute);
  const [pendingPrompt, setPendingPrompt] = useState('');
  const [selectedPresetForDashboard, setSelectedPresetForDashboard] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('bangai_sidebar_collapsed') === 'true'; } catch (e) { return false; }
  });

  // 1. Capture Google OAuth callback tokens from URL if present
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const search = window.location.search || (window.location.hash.includes('?') ? window.location.hash.substring(window.location.hash.indexOf('?')) : '');
    const params = new URLSearchParams(search);

    if (params.get('auth') === 'google_success' && params.get('token')) {
      const token = params.get('token');
      const rawUser = params.get('user');
      localStorage.setItem('bangai_token', token);
      localStorage.setItem('shortsai_token', token);

      if (rawUser) {
        try {
          const userObj = JSON.parse(decodeURIComponent(rawUser));
          localStorage.setItem('bangai_user', JSON.stringify(userObj));
          localStorage.setItem('shortsai_user', JSON.stringify(userObj));
          setUser(userObj);
        } catch (e) {
          console.error('[App] Failed to parse Google user payload:', e);
        }
      }

      audioEngine.playSfx('boom');
      let postUrl = '';
      try {
        postUrl = sessionStorage.getItem('bangai_post_login_url') || '';
        if (postUrl) sessionStorage.removeItem('bangai_post_login_url');
      } catch {}
      if (postUrl && (postUrl.startsWith('/oauth/') || postUrl.startsWith('/docs'))) {
        window.history.replaceState({}, document.title, postUrl);
        setCurrentRoute(matchRoute(postUrl) || matchRoute('dashboard'));
      } else {
        const dashRoute = matchRoute('dashboard');
        setCurrentRoute(dashRoute);
        window.history.replaceState({}, document.title, window.location.pathname + '#/dashboard');
      }
    }
  }, []);

  // Strict session verification with Atlas backend on startup
  useEffect(() => {
    const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));
    if (!hasToken) {
      setUser(null);
      if (currentRoute?.private) {
        setCurrentRoute(matchRoute('login'));
      }
      return;
    }

    verifySession().then((verifiedUser) => {
      if (verifiedUser) {
        setUser(verifiedUser);
      } else {
        setUser(null);
        if (currentRoute?.private) {
          setCurrentRoute(matchRoute('login'));
        }
      }
    });
  }, []);

  // Keep user state synced when live credits / chatUsage / designUsage update
  useEffect(() => {
    const handleUserSync = (e) => {
      if (e?.detail) setUser(e.detail);
    };
    window.addEventListener('bangai:user-updated', handleUserSync);
    return () => window.removeEventListener('bangai:user-updated', handleUserSync);
  }, []);

  // Strict Route Guard: Kick unauthenticated users out of private routes
  useEffect(() => {
    if (currentRoute?.private && !user) {
      const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));
      if (!hasToken) {
        setCurrentRoute(matchRoute('login'));
        if (window.location.hash !== '#/login') {
          window.location.hash = '#/login';
        }
      }
    }
  }, [currentRoute, user]);

  // Apply & Persist Theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('shortsai_theme', theme);
    } catch (e) {}
  }, [theme]);

  // Persist Current View to localStorage and URL (supports clean /docs & /oauth URLs)
  useEffect(() => {
    try {
      if (currentRoute?.path !== undefined) {
        const persistPath = (currentRoute.path || 'landing').startsWith('dashboard/t/')
          ? 'dashboard'
          : (currentRoute.path || 'landing');
        if (currentRoute.view !== 'oauth-authorize') {
          localStorage.setItem('shortsai_view', persistPath);
        }
        if (currentRoute.view === 'docs') {
          const cleanTarget = `/${currentRoute.path || 'docs'}`;
          if (window.location.pathname !== cleanTarget || window.location.hash) {
            window.history.replaceState(null, '', cleanTarget);
          }
        } else if (currentRoute.view === 'oauth-authorize') {
          // Preserve exact OAuth query params cleanly
        } else if (!currentRoute.path) {
          if (window.location.hash || window.location.pathname !== '/') {
            history.replaceState(null, '', '/');
          }
        } else {
          const targetHash = `#/${currentRoute.path}${currentRoute.search || ''}`;
          if (window.location.hash !== targetHash || window.location.pathname !== '/') {
            window.history.replaceState(null, '', `/${targetHash}`);
          }
        }
      }
    } catch (e) {}

    // Ensure document body scroll lock is always cleared on route change
    if (typeof document !== 'undefined') {
      document.body.classList.remove('no-scroll');
      const isScrollable = ['landing', 'login', 'register', 'pricing', 'api', 'docs', 'oauth-authorize', 'admin', 'privacy', 'terms', 'compliance', 'about', 'profile', 'settings', 'wallet', 'activities'].includes(currentRoute?.view);
      if (isScrollable) {
        document.body.style.overflow = '';
        document.documentElement.style.overflow = '';
      }
    }
  }, [currentRoute]);

  // Listen to browser Back/Forward (Hash & Path Change)
  useEffect(() => {
    const handleRouteSync = () => {
      const matched = (window.location.hash ? matchRoute(window.location.hash) : null)
        || (window.location.pathname && window.location.pathname !== '/' ? matchRoute(window.location.pathname) : null);
      const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));

      if (matched) {
        if (matched.private && (!user || !hasToken)) {
          setCurrentRoute(matchRoute('login'));
          window.location.hash = '#/login';
          window.scrollTo({ top: 0, behavior: 'instant' });
          return;
        }
        setCurrentRoute(matched);
      } else {
        const fallback = (user && hasToken) ? matchRoute('dashboard') : matchRoute('');
        setCurrentRoute(fallback);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    window.addEventListener('hashchange', handleRouteSync);
    window.addEventListener('popstate', handleRouteSync);
    return () => {
      window.removeEventListener('hashchange', handleRouteSync);
      window.removeEventListener('popstate', handleRouteSync);
    };
  }, [user]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Protected Navigation handler
  const handleNavigate = (target) => {
    audioEngine.playSfx('click');
    const matched = matchRoute(target) || matchRoute('dashboard');
    const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));

    if (matched.private && (!user || !hasToken)) {
      // Direct unauthenticated users to login
      setCurrentRoute(matchRoute('login'));
      window.location.hash = '#/login';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setCurrentRoute(matched);
    if (matched.view === 'docs') {
      window.history.pushState(null, '', `/${matched.path || 'docs'}${matched.search || ''}`);
    } else if (matched.path) {
      window.history.pushState(null, '', `/#/${matched.path}${matched.search || ''}`);
    } else {
      window.history.replaceState(null, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    handleNavigate('dashboard');
  };

  const handleLogout = () => {
    audioEngine.playSfx('click');
    logoutUser();
    setUser(null);
    handleNavigate('');
  };

  const handleStartCreationFromHero = (prompt) => {
    setPendingPrompt(prompt);
    setSelectedPresetForDashboard(null);
    const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));

    if (!user || !hasToken) {
      handleNavigate('register');
      return;
    }
    handleNavigate('dashboard');
  };

  const handleSelectPresetFromShowcase = (presetId) => {
    setSelectedPresetForDashboard(presetId);
    const hasToken = !!(localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token'));

    if (!user || !hasToken) {
      handleNavigate('register');
      return;
    }
    handleNavigate('dashboard');
  };

  const { isMobile } = useBreakpoint();
  const currentView = currentRoute?.view || 'landing';
  const currentRoutePath = currentRoute?.path || '';
  const isScrollPage = ['landing', 'login', 'register', 'pricing', 'api', 'docs', 'oauth-authorize', 'admin', 'privacy', 'terms', 'compliance', 'about', 'profile', 'settings', 'wallet', 'activities'].includes(currentView);
  const lockViewport = !isScrollPage && !isMobile;
  const hideGlobalNavbar = ['admin', 'docs', 'oauth-authorize'].includes(currentView);

  return (
    <div style={{
      height: lockViewport ? '100dvh' : 'auto',
      minHeight: '100vh',
      maxHeight: lockViewport ? '100dvh' : 'none',
      overflowX: lockViewport ? 'hidden' : 'clip',
      overflowY: lockViewport ? 'hidden' : 'visible',
      display: 'flex',
      flexDirection: 'column',
      width: '100%'
    }}>
      {/* Universal Full-Width Navbar (hidden on distraction-free Docs, OAuth Consent, and Admin) */}
      {!hideGlobalNavbar && (
        <Navbar
          theme={theme}
          onToggleTheme={handleToggleTheme}
          currentView={currentRoutePath || currentView}
          onNavigate={handleNavigate}
          user={user}
          onLogout={handleLogout}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
      )}

      {/* Main View Router with Strict Auth Enforcement */}
      <main style={{
        flex: 1,
        minHeight: 0,
        height: lockViewport ? 'calc(100dvh - var(--nav-h, 58px))' : 'auto',
        maxHeight: lockViewport ? 'calc(100dvh - var(--nav-h, 58px))' : 'none',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        overflowX: lockViewport ? 'hidden' : 'clip',
        overflowY: lockViewport ? 'hidden' : 'visible'
      }}>
        {currentView === 'landing' && (
          <LandingPage
            onNavigate={handleNavigate}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
            onNavigateToLogin={() => handleNavigate('login')}
            onNavigateToRegister={() => handleNavigate('register')}
            onNavigateToPricing={() => handleNavigate('pricing')}
            onStartCreation={handleStartCreationFromHero}
            onSelectPreset={handleSelectPresetFromShowcase}
            onLoginSuccess={handleLoginSuccess}
          />
        )}

        {currentView === 'login' && (
          <LoginPage
            onLoginSuccess={handleLoginSuccess}
            onNavigateToRegister={() => handleNavigate('register')}
            onNavigateToLanding={() => handleNavigate('')}
          />
        )}

        {currentView === 'register' && (
          <RegisterPage
            onRegisterSuccess={handleLoginSuccess}
            onNavigateToLogin={() => handleNavigate('login')}
            onNavigateToLanding={() => handleNavigate('')}
          />
        )}

        {currentView === 'dashboard' && (
          user ? (
            <DashboardApp
              user={user}
              routeThreadId={currentRoute?.params?.threadId || null}
              currentRoutePath={currentRoutePath}
              initialPrompt={pendingPrompt}
              initialPresetId={selectedPresetForDashboard}
              onClearPendingPrompt={() => {
                setPendingPrompt('');
                setSelectedPresetForDashboard(null);
              }}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
              onNavigateToSettings={() => handleNavigate('settings')}
              onNavigateToProfile={() => handleNavigate('profile')}
              onNavigate={handleNavigate}
              onOpenStudio={(tab) => handleNavigate('studio/' + (tab || 'voices'))}
              onLogout={handleLogout}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {(currentView === 'studio' || currentView === 'studio-voices' || currentView === 'studio-subtitles' || currentView === 'studio-music') && (
          user ? (
            <StudioPage
              tab={currentRoute.tab || 'voices'}
              routeQuery={currentRoute?.query || {}}
              user={user}
              currentRoutePath={currentRoutePath}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'templates' && (
          user ? (
            <TemplatesPage
              user={user}
              routeQuery={currentRoute?.query || {}}
              currentRoutePath={currentRoutePath}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'basic-templates' && (
          user ? (
            <BasicTemplatesPage
              user={user}
              theme={theme}
              currentRoutePath={currentRoutePath}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'thumbnails' && (
          user ? (
            <ThumbnailStudioPage
              user={user}
              theme={theme}
              currentRoutePath={currentRoutePath}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'chat' && (
          user ? (
            <ChatPage
              user={user}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'profile' && (
          user ? (
            <ProfilePage
              user={user}
              onNavigateToDashboard={() => handleNavigate('dashboard')}
              onNavigateToSettings={() => handleNavigate('settings')}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'settings' && (
          user ? (
            <SettingsPage
              user={user}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onNavigateToDashboard={() => handleNavigate('dashboard')}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'api' && (
          <ApiDocsPage
            user={user}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'docs' && (
          <DeveloperDocsPage
            user={user}
            docSlug={currentRoute?.params?.docSlug || 'getting-started'}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'oauth-authorize' && (
          <OAuthConsentPage
            user={user}
            onAuthSuccess={(u) => setUser(u)}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'pricing' && (
          <PricingPage
            user={user}
            onNavigateToRegister={() => handleNavigate('register')}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'wallet' && (
          user ? (
            <WalletPage
              user={user}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'activities' && (
          user ? (
            <RecentActivitiesPage
              user={user}
              onNavigate={handleNavigate}
            />
          ) : (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateToRegister={() => handleNavigate('register')}
              onNavigateToLanding={() => handleNavigate('')}
            />
          )
        )}

        {currentView === 'admin' && (
          <AdminApp
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onExitToApp={() => handleNavigate('')}
          />
        )}

        {currentView === 'privacy' && (
          <PrivacyPolicyPage
            onNavigateToLanding={() => handleNavigate('')}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
          />
        )}

        {currentView === 'terms' && (
          <TermsPage
            onNavigateToLanding={() => handleNavigate('')}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
          />
        )}

        {currentView === 'compliance' && (
          <CompliancePage
            onNavigateToLanding={() => handleNavigate('')}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
          />
        )}

        {currentView === 'about' && (
          <AboutPage
            onNavigateToLanding={() => handleNavigate('')}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
            onNavigateToRegister={() => handleNavigate('register')}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <VideoSettingsProvider>
      <AppContent />
      <SilkCursorAndHover />
    </VideoSettingsProvider>
  );
}
