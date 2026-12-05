import React from 'react';
import {
  Scale,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { useBreakpoint } from '../hooks/useMediaQuery';
import LegalPageShell from '../components/Layout/LegalPageShell';

export default function TermsPage({ onNavigateToLanding, onNavigateToDashboard }) {
  const { isMobile } = useBreakpoint();

  const cardStyle = {
    padding: isMobile ? '20px' : '28px',
    borderRadius: '16px',
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)'
  };

  return (
    <LegalPageShell
      activeId="terms"
      badgeIcon={Scale}
      badgeLabel="Terms & Conditions"
      accentColor="#8b5cf6"
      title="Terms of Service"
      subtitle={
        <>
          <strong>Effective Date:</strong> December 2, 2026 &nbsp;|&nbsp; <strong>Last Updated:</strong> December 2, 2026
        </>
      }
      onNavigateToLanding={onNavigateToLanding}
      onNavigateToDashboard={onNavigateToDashboard}
    >
      {/* Mandatory YouTube Terms of Service Notice Card */}
      <div style={{
        padding: '24px',
        borderRadius: '16px',
        background: 'rgba(239, 68, 68, 0.06)',
        border: '1.5px solid rgba(239, 68, 68, 0.28)',
        marginBottom: '32px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <ExternalLink size={20} color="#ef4444" />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#ef4444', margin: 0 }}>
            Mandatory YouTube & Google Terms Agreement
          </h3>
        </div>
        <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
          BangAI uses YouTube API Services and Google OAuth 2.0 for channel authentication, Sheets logging, and scheduled/automated publishing.
          By connecting a Google or YouTube account or uploading via BangAI, you expressly agree to be bound by the{' '}
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#f87171', textDecoration: 'underline', fontWeight: 600 }}
          >
            YouTube Terms of Service
          </a>{' '}
          and the{' '}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#f87171', textDecoration: 'underline', fontWeight: 600 }}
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
            1. Acceptance of Terms & Account Eligibility
          </h2>
          <p style={{ margin: 0 }}>
            By accessing or using BangAI at <a href="https://bangai.netlify.app" style={{ color: '#60a5fa' }}>https://bangai.netlify.app</a>, including all
            video studios, AI Templates, chat models, 24h Autopilot schedulers, and REST API v1 endpoints (the &quot;Service&quot;), you agree to be legally
            bound by these Terms of Service. You are responsible for maintaining the security of your login session and Developer API keys, and
            creating duplicate accounts to harvest multiple Free Sandbox welcome bonuses is strictly prohibited.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            2. Intellectual Property & Commercial Output Rights
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '3px' }} />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>Full Commercial Output Ownership:</strong> As between you and BangAI, you retain all rights, title,
                and commercial interest in the scripts, voice mixes, AI Director videos, 4K thumbnails, Stock Studio exports, and AI Template videos
                generated through your account (covering World Mysteries, Last 24 Hours, 3-AM Horror, Time Travel Influencer, Ghar Ki Kahani [Hindi],
                Islamic Stories [Hindi] 75s, and Islamic Stories 60s [Hindi]), subject to third-party stock/voice license terms.
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '3px' }} />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>Zero Royalties & Broad Monetization:</strong> BangAI takes zero revenue share or royalties on your outputs.
                You may monetize compliant videos across YouTube Partner Program (YPP), TikTok, Instagram Reels, sponsorship deals, and agency client work.
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '3px' }} />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>Limited Operational License:</strong> You grant BangAI a limited, non-exclusive license solely to process, render,
                store temporarily, and deliver your inputs and media outputs back to you or your authorized YouTube/Sheet destinations.
              </div>
            </div>
          </div>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            3. Subscriptions, Bang Credits Economy & Refunds
          </h2>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', margin: 0 }}>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Subscription Plans:</strong> BangAI offers Free Sandbox (90 one-time signup credits), Starter, Creator Pro,
              and Studio Agency tiers across monthly and annual billing cycles displayed in INR, USD, or USDT. Plan entitlements (daily chat allowance, template access,
              maximum thumbnail resolution 1K/2K/4K, Stock Studio paragraph &amp; BYOK caps, Autopilot slots, and YouTube/Sheet connection limits) apply per your active tier.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Dual-Bucket Credits (Subscription vs. Top-Up):</strong> Your wallet maintains two separate credit buckets: monthly{' '}
              <code>subscriptionCredits</code> (spent first; reset on renewal with tier rollover of 0% Free/Starter, 15% Creator Pro, 25% Studio Agency) and optional
              top-up packs (Mini Boost, Creator Boost, Scale Boost, Agency Reserve) stored as <code>topupCredits</code>, which <strong>never expire</strong> while your account remains active.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Atomic Deductions & Automatic Failed-Job Refunds:</strong> Credits are reserved atomically when a generation starts.
              If an upstream AI, rendering, or vision provider job fails, or if an AI Director generation is canceled during Stage 1 preview (triggering partial Stage 1
              refund reconciliation), credits are automatically refunded back to your original bucket via our immutable transaction ledger.
            </li>
            <li>
              <strong style={{ color: 'var(--text-primary)' }}>Checkout & Payment Settlement:</strong> Plan upgrades and top-up packs can be previewed in Wallet and Pricing and
              fulfilled through integrated checkout gateways (INR UPI/Cards, USD Cards, USDT) or Admin-verified activation as checkout rollout completes. Consumed credits for
              successfully completed renders are non-refundable except where required by law.
            </li>
          </ul>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            4. Developer REST API v1, MCP & 24h Autopilot Rules
          </h2>
          <p style={{ margin: 0 }}>
            Programmatic access via <code>/api/v1/*</code> and <code>/mcp</code> includes Free Discovery access (15 RPM, read-only), and expands on qualifying plans (Starter for templates &amp; jobs at 15 RPM, Pro for thumbnails &amp; director at 40 RPM, Studio Agency for full studio scopes and webhooks at 100 RPM). You are responsible for all credit consumption initiated through your active API keys or 24-hour Autopilot schedules. You can pause Autopilot slots or revoke API keys at any time.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            5. Acceptable Use & Prohibited Content
          </h2>
          <p>You agree not to submit prompts, upload reference photos, or distribute media that:</p>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', marginBottom: 0 }}>
            <li>Infringes third-party copyrights, trademarks, publicity rights, or voice/likeness rights without permission.</li>
            <li>Contains non-consensual sexual content, child exploitation, hate speech, harassment, defamation, fraud, or incitement to violence.</li>
            <li>Violates YouTube, Meta, TikTok, or Google API Policies (including failing to disclose realistic altered or synthetic media where required).</li>
            <li>Attempts to bypass billing enforcement, harvest free welcome credits with throwaway accounts, probe unauthorized endpoints, or disrupt Bang AI cloud rendering, automation, or edge services.</li>
          </ul>
          <p style={{ marginTop: '12px', marginBottom: 0 }}>
            BangAI may suspend or terminate accounts violating this section or generating systemic abuse without refund.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            6. DMCA & Copyright Agent (17 U.S.C. § 512)
          </h2>
          <p>
            If you believe content processed via BangAI infringes your copyright, send a signed written notice to our Designated Copyright Agent:
          </p>
          <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', fontSize: '13.5px' }}>
            <strong style={{ color: 'var(--text-primary)' }}>Designated DMCA Agent — BangAI</strong><br />
            Email: <a href="mailto:support@bangai.netlify.app" style={{ color: '#60a5fa' }}>support@bangai.netlify.app</a><br />
            Subject: <code>DMCA Copyright Infringement Notice</code>
          </div>
          <p style={{ fontSize: '13px', marginTop: '10px', marginBottom: 0 }}>
            Include identification of the copyrighted work, the allegedly infringing material URL/ID, your contact information, a good-faith statement, and electronic or physical signature.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            7. Third-Party Services, Warranties & Limitation of Liability
          </h2>
          <p>
            The Service is provided &quot;AS IS&quot; and &quot;AS AVAILABLE.&quot; Because AI rendering, speech synthesis, vision generation, and third-party APIs are probabilistic,
            you agree to inspect generated videos, thumbnails, scripts, and religious/factual references before publishing. BangAI makes no guarantee of specific view counts,
            channel monetization approval, or uninterrupted third-party API uptime.
          </p>
          <p style={{ margin: 0 }}>
            To the maximum extent permitted by applicable law, BangAI and its operators shall not be liable for indirect, incidental, consequential, or lost-profit damages,
            and aggregate liability shall not exceed amounts paid by you to BangAI in the three (3) months preceding a claim.
          </p>
        </section>

        <section className="saas-card" style={cardStyle}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
            8. Changes to These Terms
          </h2>
          <p style={{ margin: 0 }}>
            We may update these Terms from time to time to reflect new features, pricing rules, or legal obligations. Updated terms take effect upon posting with an
            updated &quot;Last Updated&quot; date above.
          </p>
        </section>

      </div>
    </LegalPageShell>
  );
}
