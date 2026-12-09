import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Mail,
  Globe2
} from 'lucide-react';
import { useBreakpoint } from '../hooks/useMediaQuery';
import LegalPageShell from '../components/Layout/LegalPageShell';

export default function PrivacyPolicyPage({ onNavigateToLanding, onNavigateToDashboard }) {
  const { isMobile } = useBreakpoint();

  const cardStyle = {
    padding: isMobile ? '20px' : '28px',
    borderRadius: '16px',
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)'
  };

  return (
    <LegalPageShell
      activeId="privacy"
      badgeIcon={ShieldCheck}
      badgeLabel="Legal & Privacy"
      accentColor="#3b82f6"
      title="Privacy Policy"
      subtitle={
        <>
          <strong>Effective Date:</strong> December 2, 2026 &nbsp;|&nbsp; <strong>Last Updated:</strong> December 2, 2026
        </>
      }
      onNavigateToLanding={onNavigateToLanding}
      onNavigateToDashboard={onNavigateToDashboard}
    >
      {/* Notice Card for Google & YouTube API Services Compliance */}
      <div style={{
        padding: '24px',
        borderRadius: '16px',
        background: 'rgba(59, 130, 246, 0.07)',
        border: '1.5px solid rgba(59, 130, 246, 0.28)',
        marginBottom: '32px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <Globe2 size={20} color="#3b82f6" />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#3b82f6', margin: 0 }}>
            Google API Services & YouTube User Data Disclosure
          </h3>
        </div>
        <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
          BangAI uses <strong>Google OAuth 2.0</strong> and <strong>YouTube API Services</strong> to let creators link channels and spreadsheets,
          log episodes, and automatically publish generated videos. By connecting Google or YouTube services on BangAI, you agree to the{' '}
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#60a5fa', textDecoration: 'underline', fontWeight: 600 }}
          >
            YouTube Terms of Service
          </a>{' '}
          and the{' '}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#60a5fa', textDecoration: 'underline', fontWeight: 600 }}
          >
            Google Privacy Policy
          </a>.
        </p>
      </div>

      {/* Content Body */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        fontSize: '15px',
        lineHeight: 1.7,
        color: 'var(--text-secondary)'
      }}>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            1. Introduction & Platform Scope
          </h2>
          <p style={{ margin: 0 }}>
            BangAI (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) operates the BangAI web platform and Developer REST API at{' '}
            <a href="https://bangai.netlify.app" style={{ color: '#60a5fa' }}>https://bangai.netlify.app</a>. This Privacy Policy explains how we
            collect, use, safeguard, and delete personal information across our Autonomous AI Templates, AI Director, Bang AI 5.0 Chat,
            Stock Studio, Design Studio, 4K Thumbnail Studio, 24h Autopilot, Credit Wallet, and Developer API v1 services.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            2. Information We Collect
          </h2>
          <p>We collect only the information required to run your workspace securely and process requested automation jobs:</p>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', marginBottom: 0 }}>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Account & Security Data:</strong> Display name, email address, securely hashed password,
              HMAC-SHA256 JWT authentication tokens, and IP/rate-limit telemetry used to prevent multi-account free-trial abuse and brute-force attacks.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Creative Prompts, Sessions & Assets:</strong> Story ideas, AI Director screenplays and revisions,
              AI Templates run payloads (e.g., story mode, language, voice/subtitle preferences), Bang AI Chat transcripts, Stock Studio jobs,
              Thumbnail Studio prompts, optional reference images uploaded for Image-to-Image restyling, and active 24h Autopilot schedules.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Google OAuth 2.0, YouTube & Google Sheets Data:</strong> When explicitly authorized by you
              using scopes <code>youtube.upload</code>, <code>youtube.readonly</code>, <code>youtube.force-ssl</code>, <code>spreadsheets</code>,{' '}
              <code>userinfo.profile</code>, <code>userinfo.email</code>, and <code>openid</code>, we store your channel ID/title/avatar, connected
              spreadsheet IDs/titles, and OAuth access & refresh tokens in MongoDB Atlas solely to execute requested uploads and sheet logging.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Credits, Plan & Ledger Telemetry:</strong> Active plan tier (Free Sandbox, Starter, Creator Pro,
              Studio Agency), selected currency (INR, USD, USDT), <code>subscriptionCredits</code> and <code>topupCredits</code> balances, and atomic
              credit reservation/refund logs in <code>credit_transactions</code>. BangAI does not store raw credit card numbers or banking PINs.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Developer API v1 & BYOK Credentials:</strong> REST API v1 keys generated in your account are
              stored solely as one-way <strong>SHA-256 hashes</strong> alongside a masked prefix—never in plaintext. Any Bring-Your-Own-Key (BYOK) tokens
              entered for Stock Studio rendering are transmitted over TLS exclusively for executing your authorized jobs.
            </li>
          </ul>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            3. Google API Services Limited Use Disclosure
          </h2>
          <p>
            BangAI&apos;s use and transfer to any other app of information received from Google APIs strictly adheres to the{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy#additional_requirements_for_specific_api_scopes"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#60a5fa', textDecoration: 'underline' }}
            >
              Google API Services User Data Policy
            </a>, including the <strong>Limited Use</strong> requirements:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginTop: '14px' }}>
            <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', fontWeight: 700, marginBottom: '6px' }}>
                <CheckCircle2 size={16} />
                <span>Permitted Uses</span>
              </div>
              <p style={{ fontSize: '13.5px', margin: 0 }}>
                Uploading rendered videos to your selected YouTube channel (including privacy &amp; synthetic-content status), logging generated episode
                status/links into your connected Google Sheets, reading channel identity for studio selection, and refreshing OAuth tokens.
              </p>
            </div>

            <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', fontWeight: 700, marginBottom: '6px' }}>
                <AlertCircle size={16} />
                <span>Strict Prohibitions</span>
              </div>
              <p style={{ fontSize: '13.5px', margin: 0 }}>
                We <strong>NEVER</strong> sell Google user data, allow human review except for explicit user support or security obligations, serve ads
                from Google data, or use Google Workspace/YouTube user data to train generalized AI or foundation models.
              </p>
            </div>
          </div>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            4. Access, Export, Revocation & Account Deletion
          </h2>
          <p>You control your connected accounts and personal records directly from BangAI:</p>
          <ol style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px', marginBottom: 0 }}>
            <li>
              <strong>Disconnect Google Channels or Sheets in BangAI:</strong> Open <strong>Profile &rarr; Connected YouTube Channels</strong> or{' '}
              <strong>Connected Google Sheets</strong> and click <strong>Disconnect</strong>. Stored OAuth credentials for that link are removed and paused automations stop immediately.
            </li>
            <li>
              <strong>Revoke via Google Account Permissions:</strong> Visit{' '}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#60a5fa', textDecoration: 'underline', fontWeight: 600 }}
              >
                https://myaccount.google.com/permissions
              </a>, locate <strong>Bang AI</strong> under third-party apps with access to your account, and select <strong>Remove Access</strong>.
            </li>
            <li>
              <strong>Self-Service Data Export &amp; Account Deletion:</strong> In <strong>Profile</strong>, click <strong>Export Full Data</strong> to download your JSON account export,
              or click <strong>Delete Account</strong> (confirming <code>DELETE</code>) to permanently delete your user account, pause active Autopilot schedules, and revoke all active Developer API v1 keys.
            </li>
          </ol>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            5. Data Storage, Security & Retention
          </h2>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', margin: 0 }}>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Transport & Storage Encryption:</strong> All client and webhook traffic is encrypted via HTTPS / TLS 1.3. Credentials,
              session states, and OAuth tokens are encrypted at rest inside MongoDB Atlas.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Zero Browser Secret Exposure:</strong> Upstream LLM, vision, voice, and stock provider keys live solely inside server-side
              Netlify Functions and MongoDB vaults—never exposed in client JavaScript bundles. Administrative cluster calls support HMAC verification signatures.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Multi-Tenant Data Isolation:</strong> Every job, chat session, video thread, thumbnail render, and developer key is bound
              strictly to its authenticated <code>userId</code> and <code>userEmail</code>.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Retention:</strong> Account data stays active while you maintain an account. Following account deletion, primary account
              records, tokens, and API key access are removed immediately, with immutable billing/tax audit records retained only as required by applicable law.
            </li>
          </ul>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            6. Subprocessors & Third-Party Service Providers
          </h2>
          <p>To execute cloud orchestration and rendering requests you initiate, BangAI integrates with:</p>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', marginBottom: 0 }}>
            <li><strong>Edge Hosting &amp; Cloud Compute:</strong> Cloud serverless edge functions and Bang AI managed GPU/CPU rendering clusters for autonomous video workflows.</li>
            <li><strong>Database &amp; Ledger:</strong> Encrypted cloud database storage and credit ledger services.</li>
            <li><strong>Bang AI Text, Voice &amp; Video Systems:</strong> Bang AI proprietary language, prompt architecture, neural speech synthesis, and 1080p video assembly engines.</li>
            <li><strong>Thumbnail Vision &amp; Stock Media:</strong> Supported Thumbnail Studio vision providers (such as KovAPI, reAPI, Kie.ai, Wizzx AI, Topview AI, WaveSpeed AI, Renderful AI, and other configured vision engines) for thumbnail generation, alongside Pexels &amp; Pixabay for licensed stock media.</li>
            <li><strong>Account &amp; Distribution Integration:</strong> Google Identity, YouTube Data API v3, and Google Sheets API.</li>
          </ul>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            7. Your Privacy Rights (GDPR, CCPA/CPRA & India DPDPA)
          </h2>
          <p style={{ margin: 0 }}>
            Depending on your jurisdiction—including under the EU/UK GDPR, California CCPA/CPRA, and India&apos;s Digital Personal Data Protection Act (DPDPA)—you may
            request access, correction, data portability, restriction, or permanent erasure of your personal data. Most controls are available instantly under{' '}
            <strong>Profile</strong>, or you may email{' '}
            <a href="mailto:support@bangai.netlify.app" style={{ color: '#60a5fa', textDecoration: 'underline' }}>support@bangai.netlify.app</a>.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            8. Privacy Contact
          </h2>
          <p>For privacy requests, Google API data inquiries, or compliance notices:</p>
          <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', display: 'inline-block' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', fontWeight: 600 }}>
              <Mail size={16} color="#3b82f6" />
              <a href="mailto:support@bangai.netlify.app" style={{ color: 'var(--text-primary)', textDecoration: 'none' }}>support@bangai.netlify.app</a>
            </div>
            <p style={{ fontSize: '13px', margin: '4px 0 0 0', color: 'var(--text-secondary)' }}>
              BangAI Privacy &amp; Compliance Desk
            </p>
          </div>
        </section>

      </div>
    </LegalPageShell>
  );
}
