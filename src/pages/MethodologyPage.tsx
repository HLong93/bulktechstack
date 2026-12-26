import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Globe,
  Layers,
  Lock,
  Radio,
  Shield,
} from 'lucide-react';
import {
  EMAIL_AUTH_POLICIES,
  TOTAL_VENDOR_COUNT,
  VENDOR_COUNTS_BY_CATEGORY,
} from '../engine/vendorCatalog';

export interface MethodologyPageProps {
  onNavigate: (path: string) => void;
}

interface PipelineStep {
  id: string;
  label: string;
  summary: string;
  detail: string;
  endpointOrCode: string;
}

const DOH_PIPELINE: readonly PipelineStep[] = [
  {
    id: 'normalize',
    label: 'Normalize & Dedupe',
    summary: 'Clean raw URLs, strip paths/ports/www, and collapse repeated domains.',
    detail:
      'Every input line or CSV cell passes through deterministic domain normalization before any network call fires. Invalid syntax is flagged immediately without calling resolvers, and duplicate accounts share a single DoH lookup while preserving every original row.',
    endpointOrCode: 'https://www.stripe.com/pricing?ref=crm  ->  stripe.com (1 lookup)',
  },
  {
    id: 'dispatch',
    label: 'Parallel DoH Query',
    summary: 'Fire 5 fixed public record requests per unique host from the browser.',
    detail:
      'The client queries MX, CNAME, TXT, NS, and _dmarc TXT concurrently using AbortSignal.timeout(4500). Requests never route through a BulkTechStack proxy and carry credentials: omit plus referrerPolicy: no-referrer.',
    endpointOrCode: 'GET https://dns.google/resolve?name=stripe.com&type=TXT',
  },
  {
    id: 'failover',
    label: 'Validate & Failover',
    summary: 'Verify response question echo, TC flag, and DNS status before accepting.',
    detail:
      'If dns.google returns an error, truncates the answer (TC=true), times out, or mismatches the requested host/type, the engine automatically performs one fallback query against cloudflare-dns.com/dns-query.',
    endpointOrCode: 'Status ∈ {0, 3} · !TC · Question[0] echo check · single CF fallback',
  },
  {
    id: 'score',
    label: 'Match & Score',
    summary: 'Apply 68 vendor markers + SPF/DMARC rules with strict confidence grading.',
    detail:
      'TXT strings are concatenated across split quotes and tested against word-bounded alias patterns. Explicit verification tokens and MX gateways earn High confidence; SPF relays and NS/CNAME routing earn Medium; loose TXT substrings earn Low.',
    endpointOrCode: 'anthropic-domain-verification=... -> AI & LLMs · HIGH',
  },
  {
    id: 'rank',
    label: 'Rank & Export',
    summary: 'Deduplicate per vendor and sort AI → CRM → Security → Cloud → Workspace.',
    detail:
      'Multiple raw hits for the same vendor collapse into one grouped signal carrying its highest confidence and best excerpt. Self-verification tokens (such as Google site verification) sink beneath active third-party software signals.',
    endpointOrCode: 'Tier 0: Third-party · Tier 1: Self-verify · Tier 2: DMARC/SPF',
  },
];

const CONFIDENCE_RUBRIC: ReadonlyArray<{
  level: 'HIGH' | 'MEDIUM' | 'LOW';
  badgeClass: string;
  criteria: string;
  examples: string;
  recommendedUse: string;
}> = [
  {
    level: 'HIGH',
    badgeClass: 'bts-badge-ok',
    criteria: 'Explicit prefix verification TXT tokens, authoritative MX gateways, or valid _dmarc policy records.',
    examples: 'okta-verification=…, aspmx.l.google.com, pphosted.com, v=DMARC1; p=reject',
    recommendedUse: 'Safe for account routing, ICP qualification, and buyer-persona outreach personalization.',
  },
  {
    level: 'MEDIUM',
    badgeClass: 'bts-badge-warn',
    criteria: 'Authorized SPF include statements, NS delegation, or CNAME routing records pointing to vendor infrastructure.',
    examples: 'include:_spf.salesforce.com, ns.cloudflare.com, proxy-ssl.webflow.com',
    recommendedUse: 'Reliable infrastructure signal; verify active department usage during discovery.',
  },
  {
    level: 'LOW',
    badgeClass: 'bts-badge-neutral',
    criteria: 'Non-prefixed TXT substring references or domain-ownership self-verification records.',
    examples: 'Loose brand mention inside general TXT payload, google-site-verification=…',
    recommendedUse: 'Use as secondary context only—never as the sole trigger for outbound claims.',
  },
];

const BLIND_SPOTS: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Personal or shadow seats',
    detail:
      'Individual employees signing up with credit cards never add apex DNS verification records. DNS only reflects admin-claimed workspaces.',
  },
  {
    title: 'Stale legacy records',
    detail:
      'Teams sometimes leave old TXT tokens or SPF includes active after canceling a vendor. Always treat DNS as strong evidence of past or current adoption, not a contract receipt.',
  },
  {
    title: 'Client-side JavaScript tools',
    detail:
      'A/B testing snippets, heatmaps, tag managers, and chat widgets that load strictly in HTML/JS leave no DNS footprint at the apex domain.',
  },
  {
    title: 'Isolated product subdomains',
    detail:
      'BulkTechStack inspects apex records plus _dmarc.<domain>. Tools hosted exclusively on app., docs., or status. subdomains with no apex verification will not appear.',
  },
  {
    title: 'Behind-login internal tools',
    detail:
      'Self-hosted CI runners, private VPC tooling, and internal databases never publish public DNS markers.',
  },
  {
    title: 'Resolver timeouts & rate limits',
    detail:
      'Public DoH endpoints can briefly throttle large bursts. Any unverified source is labeled Partial match or Inconclusive rather than silently pretending No signal.',
  },
];

export function MethodologyPage({ onNavigate }: MethodologyPageProps) {
  const [activeStepIdx, setActiveStepIdx] = useState<number>(1);
  const activeStep = DOH_PIPELINE[activeStepIdx] ?? DOH_PIPELINE[0];

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <div style={{ position: 'relative', zIndex: 10 }}>
      <section className="bts-page-hero">
        <div className="bts-container-wide">
          <h1 className="bts-page-title">Methodology &amp; DNS Signal Integrity</h1>
          <p className="bts-page-lead">
            Every result in BulkTechStack is resolved live in your browser from public
            DNS-over-HTTPS endpoints—no cached scrape database, no hidden proxy, and no invented
            stack guesses.
          </p>

          <div className="bts-kpi-strip" style={{ marginTop: '28px' }}>
            <div className="bts-kpi-cell">
              <span className="bts-kpi-label">B2B Vendors Tracked</span>
              <span className="bts-kpi-value">{TOTAL_VENDOR_COUNT}</span>
              <span className="bts-kpi-sub bts-num">
                {VENDOR_COUNTS_BY_CATEGORY.ai} AI · {VENDOR_COUNTS_BY_CATEGORY.crm} CRM ·{' '}
                {VENDOR_COUNTS_BY_CATEGORY.security} Sec · {VENDOR_COUNTS_BY_CATEGORY.cloud} Cloud ·{' '}
                {VENDOR_COUNTS_BY_CATEGORY.workspace} Work
              </span>
            </div>
            <div className="bts-kpi-cell">
              <span className="bts-kpi-label">Email Auth Policies</span>
              <span className="bts-kpi-value">{EMAIL_AUTH_POLICIES.length}</span>
              <span className="bts-kpi-sub">SPF + DMARC enforcement</span>
            </div>
            <div className="bts-kpi-cell">
              <span className="bts-kpi-label">Server Domain Storage</span>
              <span className="bts-kpi-value">0</span>
              <span className="bts-kpi-sub">Direct browser-to-DoH queries</span>
            </div>
            <div className="bts-kpi-cell">
              <span className="bts-kpi-label">Public DoH Resolvers</span>
              <span className="bts-kpi-value">2</span>
              <span className="bts-kpi-sub bts-mono">dns.google / cloudflare</span>
            </div>
            <div className="bts-kpi-cell">
              <span className="bts-kpi-label">Record Types Queried</span>
              <span className="bts-kpi-value">5</span>
              <span className="bts-kpi-sub bts-mono">MX CNAME TXT NS _dmarc</span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 5-step DoH lifecycle pipeline */}
      <section className="bts-section">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '18px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem', fontWeight: 600 }}>
              Five-step DoH lookup lifecycle
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--bts-ink-muted)' }}>
              Select any stage to inspect exactly how a domain moves from raw input to a ranked,
              auditable DNS dossier.
            </p>
          </div>

          <div
            className="bts-pipeline-grid"
            style={{ marginBottom: '14px' }}
            role="tablist"
            aria-label="DoH lookup lifecycle steps"
          >
            {DOH_PIPELINE.map((step, idx) => {
              const isActive = idx === activeStepIdx;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveStepIdx(idx)}
                  style={{
                    textAlign: 'left',
                    padding: '14px 16px',
                    borderRadius: 'var(--bts-radius-md)',
                    border: `1px solid ${isActive ? 'var(--bts-emerald-border)' : 'var(--bts-border-subtle)'}`,
                    background: isActive ? 'var(--bts-bg-elevated)' : 'var(--bts-bg-base)',
                    boxShadow: isActive ? 'var(--bts-specular-strong)' : 'var(--bts-specular-top)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <span
                    className="bts-mono bts-num"
                    style={{
                      fontSize: '0.75rem',
                      color: isActive ? 'var(--bts-emerald-bright)' : 'var(--bts-ink-subtle)',
                    }}
                  >
                    Step {idx + 1} of {DOH_PIPELINE.length}
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      color: 'var(--bts-ink-primary)',
                    }}
                  >
                    {step.label}
                  </span>
                  <span style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-muted)' }}>
                    {step.summary}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="bts-glass"
            style={{
              padding: '20px 22px',
              borderRadius: 'var(--bts-radius-md)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Radio size={17} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
              <h3
                className="bts-display"
                style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}
              >
                {activeStep.label}
              </h3>
            </div>
            <p
              style={{
                margin: 0,
                maxWidth: '72ch',
                fontSize: '0.9375rem',
                lineHeight: 1.6,
                color: 'var(--bts-ink-secondary)',
              }}
            >
              {activeStep.detail}
            </p>
            <code className="bts-code-line">{activeStep.endpointOrCode}</code>
          </div>
        </div>
      </section>

      {/* High / Medium / Low Confidence Rubric */}
      <section id="confidence" className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '18px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem', fontWeight: 600 }}>
              Confidence rubric
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--bts-ink-muted)' }}>
              Signal strength is derived deterministically from the DNS record type and match
              structure—never from opaque scores.
            </p>
          </div>

          <div className="bts-table-wrap">
            <table className="bts-table" aria-label="Confidence grading rubric">
              <thead>
                <tr>
                  <th style={{ width: '120px' }}>Grade</th>
                  <th>Matching criteria</th>
                  <th>Representative DNS evidence</th>
                  <th>Recommended RevOps usage</th>
                </tr>
              </thead>
              <tbody>
                {CONFIDENCE_RUBRIC.map((row) => (
                  <tr key={row.level}>
                    <td>
                      <span className={`bts-badge bts-mono ${row.badgeClass}`}>{row.level}</span>
                    </td>
                    <td style={{ color: 'var(--bts-ink-primary)' }}>{row.criteria}</td>
                    <td>
                      <code className="bts-mono" style={{ fontSize: '0.78125rem' }}>
                        {row.examples}
                      </code>
                    </td>
                    <td>{row.recommendedUse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Resolver failover specs */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '14px',
            }}
          >
            <div className="bts-surface" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                <Globe size={17} style={{ color: 'var(--bts-cat-cloud-fg)' }} aria-hidden="true" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Primary resolver</h3>
              </div>
              <code className="bts-code-line">https://dns.google/resolve?name=&lt;host&gt;&amp;type=&lt;T&gt;</code>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
                Accepts <span className="bts-mono">application/dns-json</span>. Verified for exact
                question echo, non-truncated (<span className="bts-mono">TC=false</span>), and
                authoritative status (<span className="bts-mono">NOERROR</span> or{' '}
                <span className="bts-mono">NXDOMAIN</span>).
              </p>
            </div>

            <div className="bts-surface" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                <Layers size={17} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Single automatic fallback</h3>
              </div>
              <code className="bts-code-line">
                https://cloudflare-dns.com/dns-query?name=&lt;host&gt;&amp;type=&lt;T&gt;
              </code>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
                Triggered once if the primary endpoint fails, times out after{' '}
                <span className="bts-mono">4500ms</span>, or returns an unexpected payload. Reported
                explicitly per domain (<span className="bts-mono">dns.google</span>,{' '}
                <span className="bts-mono">cloudflare-dns.com</span>, or{' '}
                <span className="bts-mono">mixed</span>).
              </p>
            </div>

            <div className="bts-surface" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                <Lock size={17} style={{ color: 'var(--bts-cat-ai-fg)' }} aria-hidden="true" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Transport boundary</h3>
              </div>
              <code className="bts-code-line">
                credentials: &apos;omit&apos; · referrerPolicy: &apos;no-referrer&apos; · redirect: &apos;error&apos;
              </code>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
                No cookies, no BulkTechStack backend API calls, and no arbitrary website HTML
                fetches. CSV uploads stay strictly in browser memory until you download the result.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest DNS blind spots */}
      <section id="blind-spots" className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              marginBottom: '18px',
            }}
          >
            <div>
              <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem', fontWeight: 600 }}>
                Honest DNS blind spots
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--bts-ink-muted)' }}>
                Knowing what public DNS cannot prove keeps outbound messages accurate and credible.
              </p>
            </div>
            <a href="/#signals" onClick={(e) => go(e, '/#signals')} className="bts-btn bts-btn-secondary bts-btn-sm">
              <Database size={14} />
              Browse {TOTAL_VENDOR_COUNT} vendor signatures
            </a>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '12px',
            }}
          >
            {BLIND_SPOTS.map((spot) => (
              <div
                key={spot.title}
                className="bts-surface"
                style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle
                    size={15}
                    style={{ color: 'var(--bts-status-warn-fg)', flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600 }}>
                    {spot.title}
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.84375rem', lineHeight: 1.55, color: 'var(--bts-ink-muted)' }}>
                  {spot.detail}
                </p>
              </div>
            ))}
          </div>

          <div
            className="bts-surface"
            style={{
              marginTop: '20px',
              padding: '18px 20px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CheckCircle2
                size={18}
                style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0 }}
                aria-hidden="true"
              />
              <span style={{ fontSize: '0.9rem', color: 'var(--bts-ink-secondary)' }}>
                Spotted a missing vendor signature or incorrect match rule? Send the public record
                type and example domain for review.
              </span>
            </div>
            <a
              href="/contact/"
              onClick={(e) => go(e, '/contact/')}
              className="bts-btn bts-btn-primary bts-btn-sm"
            >
              <Shield size={14} />
              Report a signal
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
