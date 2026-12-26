import React, { useRef, useState } from 'react';
import { Database, Shield } from 'lucide-react';
import {
  EMAIL_AUTH_POLICIES,
  TOTAL_CHECK_COUNT,
  TOTAL_VENDOR_COUNT,
  VENDOR_COUNTS_BY_CATEGORY,
} from '../engine/vendorCatalog';

export interface MethodologyPageProps {
  onNavigate: (path: string) => void;
}

interface ProtocolStage {
  id: string;
  label: string;
  contractTitle: string;
  contractBody: string;
  wireLabel: string;
  wireExample: string;
}

const PROTOCOL_STAGES: readonly ProtocolStage[] = [
  {
    id: 'normalize',
    label: 'Normalize',
    contractTitle: 'Deterministic host extraction and duplicate collapse',
    contractBody:
      'Every manual line or CSV cell is stripped of schemes, paths, ports, and leading www labels before any network call executes. Invalid syntax is flagged locally without hitting resolvers, and duplicate accounts collapse to a single DoH lookup while preserving every original row and Account ID.',
    wireLabel: 'Input normalization & dedupe map',
    wireExample:
      'Row A21: https://www.stripe.com/pricing?ref=crm  |  stripe.com (lookup #1)\nRow D48: stripe.com                              |  reuses lookup #1 (0 extra DoH)',
  },
  {
    id: 'doh',
    label: 'Parallel DoH',
    contractTitle: 'Bounded concurrency with CAA PKI and opt-in Subdomain CNAME probes',
    contractBody:
      'The browser queries TXT, MX, _dmarc TXT, NS, and RFC 8659 CAA (type 257) directly from public RFC 8484 endpoints under a strict cap of 8 in-flight HTTP requests with 50 ms wave staggering. Opt-in Deep Subdomain Probes add CNAME lookups on help., status., docs., and careers. with strict NXDOMAIN isolation so missing subdomains or CAA records never downgrade an apex host.',
    wireLabel: 'Direct browser DoH + CAA + opt-in SUB requests',
    wireExample:
      'GET https://dns.google/resolve?name=stripe.com&type=CAA   (type 257 PKI authority)\nGET https://dns.google/resolve?name=status.stripe.com&type=CNAME  (opt-in SUB)\nAccept: application/dns-json · credentials: omit · referrerPolicy: no-referrer',
  },
  {
    id: 'failover',
    label: 'Echo & Failover',
    contractTitle: '750 ms staggered hedging and adaptive resolver circuit breaker',
    contractBody:
      'Every answer is verified for exact Question[0] echo, non-truncated payload (TC=false), and valid DNS status (NOERROR or NXDOMAIN). If the primary resolver exceeds 750 ms, a hedged request races the secondary endpoint and immediately aborts the slower socket. Repeated timeouts or 429/5xx responses trip a 30-second circuit breaker.',
    wireLabel: 'Hedged race & TTL cache envelope',
    wireExample:
      't=0ms    dns.google          TXT stripe.com (primary)\nt=750ms  cloudflare-dns.com  TXT stripe.com (hedged backup)\nt=842ms  winner=cloudflare   loser aborted · TTL cached 300s',
  },
  {
    id: 'match',
    label: 'Match & Audit',
    contractTitle: `${TOTAL_VENDOR_COUNT} MIT-clean vendor rules, RFC 7208 SPF audit, and CAA parsing`,
    contractBody:
      `Split TXT character-strings are concatenated and tested against ${TOTAL_VENDOR_COUNT} MIT-clean vendor signatures (${TOTAL_CHECK_COUNT} total checks with SPF & DMARC) with strict regex patterns and own-brand exclusion. The RFC 7208 section 4.6.4 SPF auditor counts direct DNS-querying mechanisms (include, a, mx, ptr, exists, redirect) while excluding ip4/ip6/all/exp, flagging > 10 lookup overflow, duplicate v=spf1, and open +all exposure.`,
    wireLabel: 'Signature match, CAA issuer & RFC 7208 SPF audit',
    wireExample:
      'TXT  "anthropic-domain-verification-zk7x9c=QfN52E..."  |  Anthropic (AI, HIGH)\nCAA  0 issue "digicert.com"                            |  DigiCert PKI\nSPF  8/10 direct lookups (include:6, mx:1, a:1)        |  Warning (RFC 7208)',
  },
  {
    id: 'rank',
    label: 'Watch & Export',
    contractTitle: '2-consecutive-valid-absence anti-flake Watchlist and lossless CRM rejoin',
    contractBody:
      'Multiple hits for one vendor collapse into one grouped signal carrying its highest confidence and strongest wire excerpt, scored against ICP Playbooks and Extension Blind-Spot %. The local Watchlist enforces a 2-consecutive-valid-absence anti-flake rule: resolver timeouts never increment absence counts, and a vendor moves from Pending Absence 1/2 to Confirmed Removed only after two independent valid misses.',
    wireLabel: 'Anti-flake state machine & BOM-safe export contract',
    wireExample:
      'Watchlist: active | valid miss #1: Pending Absence 1/2 | valid miss #2: Confirmed Removed\nTimeout / failedSource: ignored (0 false churn alerts)\nExport: UTF-8 BOM CSV rejoin · Clay JSON · Zero-Hallucination LLM prompt · Plate PNG',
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
    badgeClass: 'wb-conf-badge wb-conf-high',
    criteria:
      'Explicit prefix verification TXT tokens, authoritative MX gateways, or valid _dmarc policy records.',
    examples: 'okta-verification=…, aspmx.l.google.com, pphosted.com, v=DMARC1; p=reject',
    recommendedUse:
      'Safe for account routing, ICP qualification, and buyer-persona outreach personalization.',
  },
  {
    level: 'MEDIUM',
    badgeClass: 'wb-conf-badge wb-conf-medium',
    criteria:
      'Authorized SPF include statements, NS delegation, or subdomain CNAME routing pointing to vendor infrastructure.',
    examples: 'include:_spf.salesforce.com, ns.cloudflare.com, proxy-ssl.webflow.com',
    recommendedUse:
      'Reliable infrastructure signal; verify active department usage during discovery.',
  },
  {
    level: 'LOW',
    badgeClass: 'wb-conf-badge wb-conf-low',
    criteria:
      'Non-prefixed TXT substring references or domain-ownership self-verification records.',
    examples: 'Loose brand mention inside general TXT payload, google-site-verification=…',
    recommendedUse:
      'Use as secondary context only — never as the sole trigger for outbound claims.',
  },
];

const BLIND_SPOTS: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Personal or shadow seats',
    detail:
      'Individual employees signing up with credit cards never publish apex DNS verification tokens. Public DNS reflects admin-claimed workspaces only.',
  },
  {
    title: 'Stale legacy records',
    detail:
      'Teams sometimes leave old TXT tokens or SPF includes active after churning off a vendor. Treat DNS as strong evidence of past or current adoption, not a contract receipt.',
  },
  {
    title: 'Client-side JavaScript tools',
    detail:
      'A/B testing snippets, heatmaps, tag managers, and chat widgets that load strictly in HTML/JS leave no DNS footprint at the apex domain.',
  },
  {
    title: 'Isolated product subdomains',
    detail:
      'Default scans inspect apex records plus _dmarc and CAA. Enabling opt-in Deep Subdomain Probes adds help., status., docs., and careers. CNAMEs, while custom product hosts outside those prefixes require probing that subdomain directly.',
  },
  {
    title: 'Behind-login internal tools',
    detail:
      'Self-hosted CI runners, private VPC tooling, and internal databases never publish public DNS markers.',
  },
  {
    title: 'Resolver timeouts and rate limits',
    detail:
      'Public DoH endpoints can briefly throttle bursts. Unverified hosts are surfaced explicitly as Partial match or Inconclusive with one-click Retry — never disguised as No signal.',
  },
];

export function MethodologyPage({ onNavigate }: MethodologyPageProps) {
  const [activeIdx, setActiveIdx] = useState<number>(1);
  const nodeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeStage = PROTOCOL_STAGES[activeIdx] ?? PROTOCOL_STAGES[0];

  const handleBusKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    let next = activeIdx;
    if (event.key === 'ArrowRight') next = (activeIdx + 1) % PROTOCOL_STAGES.length;
    else if (event.key === 'ArrowLeft') next = (activeIdx - 1 + PROTOCOL_STAGES.length) % PROTOCOL_STAGES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = PROTOCOL_STAGES.length - 1;
    else return;

    event.preventDefault();
    setActiveIdx(next);
    nodeRefs.current[next]?.focus();
  };

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  const progressRatio = activeIdx / (PROTOCOL_STAGES.length - 1);

  return (
    <div className="meth-root">
      {/* Asymmetric Swiss Monograph Masthead */}
      <section style={{ background: 'var(--bts-bg-base)' }}>
        <div className="bts-container-wide">
          <div className="meth-masthead">
            <div>
              <h1 className="bts-page-title">Methodology and DNS signal integrity</h1>
              <p className="bts-page-lead">
                Every result in BulkTechStack resolves live in your browser from public
                DNS-over-HTTPS endpoints — zero cached scrape database, zero proxy relay, and zero
                invented stack guesses.
              </p>
              <p
                style={{
                  margin: '14px 0 0',
                  maxWidth: '64ch',
                  fontSize: '0.84rem',
                  color: 'var(--bts-ink-muted)',
                  lineHeight: 1.6,
                }}
              >
                Browser security headers enforce a strict <span className="bts-mono">connect-src</span>{' '}
                boundary limited exclusively to <span className="bts-mono">dns.google</span> and{' '}
                <span className="bts-mono">cloudflare-dns.com</span>. Uploaded CSV files never leave
                local memory.
              </p>
            </div>

            <dl className="meth-spec-ledger" aria-label="Telemetry engine specifications">
              <div className="meth-spec-row">
                <dt className="bts-muted">B2B vendor fingerprints</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}>
                  <strong className="bts-mono">{TOTAL_VENDOR_COUNT}</strong>{' '}
                  <span className="bts-subtle bts-mono" style={{ fontSize: '0.72rem' }}>
                    ({VENDOR_COUNTS_BY_CATEGORY.ai} AI · {VENDOR_COUNTS_BY_CATEGORY.crm} CRM ·{' '}
                    {VENDOR_COUNTS_BY_CATEGORY.security} Sec · {VENDOR_COUNTS_BY_CATEGORY.cloud}{' '}
                    Cloud · {VENDOR_COUNTS_BY_CATEGORY.workspace} Work)
                  </span>
                </dd>
              </div>
              <div className="meth-spec-row">
                <dt className="bts-muted">Email auth policies</dt>
                <dd style={{ margin: 0 }}>
                  <strong className="bts-mono">{EMAIL_AUTH_POLICIES.length}</strong>{' '}
                  <span className="bts-subtle bts-mono" style={{ fontSize: '0.72rem' }}>
                    SPF + DMARC
                  </span>
                </dd>
              </div>
              <div className="meth-spec-row">
                <dt className="bts-muted">Server domain storage</dt>
                <dd style={{ margin: 0 }}>
                  <strong className="bts-mono">0</strong>{' '}
                  <span className="bts-subtle bts-mono" style={{ fontSize: '0.72rem' }}>
                    browser-local only
                  </span>
                </dd>
              </div>
              <div className="meth-spec-row">
                <dt className="bts-muted">Public DoH resolvers</dt>
                <dd style={{ margin: 0 }}>
                  <strong className="bts-mono">2</strong>{' '}
                  <span className="bts-subtle bts-mono" style={{ fontSize: '0.72rem' }}>
                    dns.google / cloudflare
                  </span>
                </dd>
              </div>
              <div className="meth-spec-row">
                <dt className="bts-muted">Record types queried</dt>
                <dd style={{ margin: 0 }}>
                  <strong className="bts-mono">6 + 4 SUB</strong>{' '}
                  <span className="bts-subtle bts-mono" style={{ fontSize: '0.72rem' }}>
                    TXT MX _dmarc NS CAA CNAME + opt-in SUB
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Interactive 5-Node Horizontal Protocol Bus */}
      <section className="bts-section">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '8px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              Five-stage DoH protocol bus
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Select any node along the bus to inspect its engineering contract and live wire format.
            </p>
          </div>

          <div className="meth-bus-rail">
            <div className="meth-bus-track" aria-hidden="true">
              <div
                className="meth-bus-progress"
                style={{ '--bus-progress': String(progressRatio) } as React.CSSProperties}
              />
            </div>

            <div
              className="meth-bus-nodes"
              role="tablist"
              aria-label="DoH protocol pipeline stages"
              onKeyDown={handleBusKeyDown}
            >
              {PROTOCOL_STAGES.map((stage, idx) => {
                const isActive = idx === activeIdx;
                const isPassed = idx < activeIdx;
                return (
                  <button
                    key={stage.id}
                    ref={(el) => {
                      nodeRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`meth-tab-${stage.id}`}
                    aria-selected={isActive}
                    aria-controls={`meth-panel-${stage.id}`}
                    tabIndex={isActive ? 0 : -1}
                    className={`meth-bus-node ${isActive ? 'is-active' : isPassed ? 'is-passed' : ''}`}
                    onClick={() => setActiveIdx(idx)}
                  >
                    <span className="meth-bus-pin" aria-hidden="true">
                      {idx + 1}
                    </span>
                    <span>{stage.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="meth-bus-deck"
            role="tabpanel"
            id={`meth-panel-${activeStage.id}`}
            aria-labelledby={`meth-tab-${activeStage.id}`}
          >
            <div className="meth-bus-contract">
              <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}>
                PROTOCOL CONTRACT · STAGE {activeIdx + 1} / {PROTOCOL_STAGES.length}
              </span>
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.25rem' }}>
                {activeStage.contractTitle}
              </h3>
              <p
                style={{
                  margin: 0,
                  maxWidth: '62ch',
                  fontSize: '0.875rem',
                  lineHeight: 1.6,
                  color: 'var(--bts-ink-secondary)',
                }}
              >
                {activeStage.contractBody}
              </p>
            </div>

            <div className="meth-bus-wire">
              <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}>
                LIVE WIRE EXAMPLE · {activeStage.wireLabel.toUpperCase()}
              </span>
              <pre className="meth-wire-block">{activeStage.wireExample}</pre>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline Confidence Rubric Table */}
      <section id="confidence" className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '18px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              Confidence rubric
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Signal strength is derived deterministically from record type and prefix grammar —
              never from opaque model guesses.
            </p>
          </div>

          <div className="meth-rubric-wrap">
            <table className="meth-rubric-table" aria-label="Confidence grading rubric">
              <thead>
                <tr>
                  <th style={{ width: '110px' }}>Grade</th>
                  <th>Matching criteria</th>
                  <th>Representative DNS evidence</th>
                  <th>Recommended RevOps usage</th>
                </tr>
              </thead>
              <tbody>
                {CONFIDENCE_RUBRIC.map((row) => (
                  <tr key={row.level}>
                    <td>
                      <span className={row.badgeClass}>{row.level}</span>
                    </td>
                    <td style={{ color: 'var(--bts-ink-primary)' }}>{row.criteria}</td>
                    <td>
                      <code className="bts-mono" style={{ fontSize: '0.75rem' }}>
                        {row.examples}
                      </code>
                    </td>
                    <td style={{ color: 'var(--bts-ink-secondary)' }}>{row.recommendedUse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 3-Column Hairline Transport Specification */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '18px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              Transport and privacy specification
            </h2>
          </div>

          <div className="meth-transport-grid">
            <article className="meth-transport-col">
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.125rem' }}>
                Primary resolver
              </h3>
              <pre className="meth-wire-block">
                https://dns.google/resolve?name=&lt;host&gt;&amp;type=&lt;T&gt;
              </pre>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.55 }}>
                Requests <span className="bts-mono">application/dns-json</span>. Verified for exact
                question echo, non-truncated (<span className="bts-mono">TC=false</span>), and
                authoritative status (<span className="bts-mono">NOERROR</span> or{' '}
                <span className="bts-mono">NXDOMAIN</span>).
              </p>
            </article>

            <article className="meth-transport-col">
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.125rem' }}>
                Hedged failover &amp; circuit breaker
              </h3>
              <pre className="meth-wire-block">
                https://cloudflare-dns.com/dns-query?name=&lt;host&gt;&amp;type=&lt;T&gt;
              </pre>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.55 }}>
                Launches after <span className="bts-mono">750 ms</span> if primary is still in
                flight and aborts the losing socket on first valid response. Repeated errors open a{' '}
                <span className="bts-mono">30s</span> resolver circuit breaker.
              </p>
            </article>

            <article className="meth-transport-col">
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.125rem' }}>
                Browser-enforced CSP boundary
              </h3>
              <pre className="meth-wire-block">
                connect-src &apos;self&apos; https://dns.google https://cloudflare-dns.com
              </pre>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.55 }}>
                No cookies, no BulkTechStack backend API calls, and no third-party site scraping.
                Requests carry <span className="bts-mono">credentials: omit</span> and{' '}
                <span className="bts-mono">referrerPolicy: no-referrer</span>.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 2x3 Editorial Hairline Blind-Spot Register */}
      <section id="blind-spots" className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '12px',
              marginBottom: '22px',
            }}
          >
            <div>
              <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
                Honest DNS blind spots
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
                Knowing what public DNS cannot prove keeps outbound messages accurate and credible.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <a
                href="/#signals"
                onClick={(e) => go(e, '/#signals')}
                className="bts-btn bts-btn-secondary bts-btn-sm"
              >
                <Database size={14} aria-hidden="true" />
                Browse {TOTAL_VENDOR_COUNT} signatures
              </a>
              <a
                href="/contact/?topic=signal"
                onClick={(e) => go(e, '/contact/?topic=signal')}
                className="bts-btn bts-btn-primary bts-btn-sm"
              >
                <Shield size={14} aria-hidden="true" />
                Report a signal
              </a>
            </div>
          </div>

          <div className="meth-blindspot-grid">
            {BLIND_SPOTS.map((spot) => (
              <article key={spot.title} className="meth-blindspot-item">
                <h3>{spot.title}</h3>
                <p>{spot.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
