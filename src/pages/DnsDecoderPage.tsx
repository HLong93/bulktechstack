import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Clipboard, FileJson, Globe, Mail, Search, Server, ShieldCheck, X } from 'lucide-react';
import { beginScan, recordExport } from '../analytics/measurement';
import { refreshBilling, useBilling } from '../billing';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { bulkPages } from '../bulkGuides/routes';
import { providers } from '../dnsGuides/routes';
import { faq, heading, intro, schema } from '../decoderContent';
import { decoderDomain, exampleChecks, EXAMPLES, lookupDomain, SOURCES, type Check } from '../engine/decoderLookup';
import { decodeDns, displayRecord, exportReport, GROUPS, type Evidence, type Report } from '../engine/dnsDecoder';
import { VERIFIED_SNAPSHOT_CAPTURED_UTC } from '../engine/verifiedSnapshot';
import { inspectRecord, restoreRecordFocus } from './decoderFocus';

type Copy = (text: string) => Promise<boolean>;
type Format = 'Markdown' | 'JSON';
const icons = [Mail, ShieldCheck, Server, CheckCircle2];
const groupCats = ['workspace', 'security', 'cloud', 'crm'] as const;
const messages = {
  complete: 'Checks complete', partial: 'Partial results', failed: 'Couldn’t reach a resolver.',
  'not-found': 'Domain not found. Check the spelling.', empty: 'No records found for these checks.',
};
const utc = (timestamp: string | number) => new Date(timestamp).toUTCString();
const countLabel = (count: number, label: string) => `${count} ${label}${count === 1 ? '' : 's'}`;

function kindCat(kind: Evidence['kind']): 'workspace' | 'security' | 'cloud' | 'crm' {
  if (kind === 'MX') return 'workspace';
  if (kind === 'SPF' || kind === 'DMARC') return 'security';
  return 'crm';
}

function CopyActions({ report, copy }: { report: Report; copy: Copy }) {
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState<Format | null>(null);
  const [manual, setManual] = useState('');
  const selection = useRef<HTMLTextAreaElement>(null);
  const copyRequest = useRef(0);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => { if (manual) selection.current?.select(); }, [manual]);
  async function write(format: Format) {
    const request = ++copyRequest.current;
    const text = exportReport(report, format, full);
    setManual('');
    setCopied(null);
    const success = await copy(text);
    if (request !== copyRequest.current) return;
    if (success) {
      setCopied(format);
      if (!report.sample) recordExport();
    } else setManual(text);
  }
  return <div className="dec-copy">
    <div className="dec-actions">
      {(['Markdown', 'JSON'] as const).map(format => <button key={format} type="button" className={`bts-btn bts-btn-secondary${copied === format ? ' is-copied' : ''}`} onClick={() => void write(format)}>
        {format === 'Markdown' ? <Clipboard size={15} aria-hidden="true" /> : <FileJson size={15} aria-hidden="true" />}
        {copied === format ? 'Copied' : `Copy ${format}`}
      </button>)}
    </div>
    <label className="dec-unredact"><input type="checkbox" checked={full} onChange={e => {
      copyRequest.current++;
      setFull(e.target.checked); setManual(''); setCopied(null);
    }} /> <span>Include unredacted records</span></label>
    {full && <div className="dec-warn">Copies tokens and reporting addresses. Review before sharing.</div>}
    {manual && <label className="dec-manual">Select and copy<textarea className="bts-textarea" readOnly value={manual} ref={selection} rows={6} /></label>}
  </div>;
}

function RecordRow({ record }: { record: Evidence }) {
  const [reveal, setReveal] = useState(false);
  const masked = displayRecord(record);
  return <details id={record.id} className="dec-raw" onToggle={e => {
    if (e.currentTarget.open) return;
    setReveal(false);
    restoreRecordFocus(e.currentTarget);
  }}>
    <summary>
      <span className="dec-raw-id bts-mono">{record.id}</span>
      <span className="bts-badge bts-mono dec-raw-kind" data-cat={kindCat(record.kind)}>{record.kind}</span>
      <span className="dec-raw-owner bts-mono">{record.owner}</span>
      <span className="dec-raw-meta bts-mono">{record.type}</span>
      <span className="dec-raw-action">
        <span>Show raw record</span>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </summary>
    <div className="dec-raw-body">
      <div className="dec-raw-wire-meta bts-mono">
        <span>{record.resolver}</span>
        <span>{utc(record.observedAt)}</span>
        {record.ttl !== null && <span>TTL {record.ttl}s</span>}
      </div>
      <pre>{reveal ? record.raw : masked}</pre>
      {masked !== record.raw && <button type="button" className="bts-btn bts-btn-secondary bts-btn-sm" aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
        {reveal ? 'Hide raw value' : 'Reveal locally'}
      </button>}
    </div>
  </details>;
}

function EvidenceGroups({ report }: { report: Report }) {
  return <>
    <div className="dec-grid">
      {GROUPS.map((group, i) => {
        const Icon = icons[i];
        const cat = groupCats[i];
        const rows = report.findings.filter(f => f.group === group);
        const findings = rows.map((f, j) => <div className="dec-finding" key={j}>
          <div className="dec-finding-body">
            <div className="dec-finding-head">
              <strong>{f.rule}</strong>
              <code>{f.matchedText}</code>
            </div>
            <p>{f.meaning}</p>
          </div>
          <div className="dec-finding-refs">
            {f.recordIds.map(id => <button type="button" className="bts-btn dec-ref" key={id} aria-label={`Show record ${id}`} aria-controls={id} onClick={e => {
              const row = document.getElementById(id);
              if (row instanceof HTMLDetailsElement) inspectRecord(row, e.currentTarget);
            }}>{id}</button>)}
          </div>
        </div>);
        return <section key={group} className="dec-group" data-cat={cat}>
          <div className="dec-group-head">
            <h3><Icon size={16} aria-hidden="true" /><span>{group}</span></h3>
            <span className="bts-badge bts-mono dec-group-count">{rows.length}</span>
          </div>
          {rows.length ? findings.slice(0, 2) : <p className="dec-group-empty">Not evidenced by these records.</p>}
          {rows.length > 2 && <details className="dec-more">
            <summary>
              <span>Show {rows.length - 2} more {rows.length === 3 ? 'finding' : 'findings'}</span>
              <ChevronDown size={15} aria-hidden="true" />
            </summary>
            {findings.slice(2)}
          </details>}
        </section>;
      })}
    </div>

    <div className="dec-raw-section">
      <div className="dec-raw-head">
        <div>
          <h3 className="bts-display">Raw DNS wire records</h3>
          <p>Each evidence ID refers to one answer, even if it appears in several groups. Sensitive values are hidden by default. Revealing a record here does not change your export.</p>
        </div>
        <span className="bts-badge bts-mono">{countLabel(report.records.length, 'record')}</span>
      </div>
      <div className="dec-raw-ledger">
        {report.records.map(record => <RecordRow key={record.id} record={record} />)}
      </div>
    </div>
  </>;
}

function BulkLinks() {
  const plan = useBilling();
  return <aside className="dec-bulk">
    <div className="dec-bulk-copy">
      <h3>Checking 500 client domains?</h3>
      <p>Split them into two files of {PACK_ROWS}. Try {FREE_ROWS} domains free. The $29 CSV Pack includes five batches of up to {PACK_ROWS} unique domains each, paid once.</p>
    </div>
    <div className="dec-actions">
      <a href="/csv-tech-stack-checker/" className="bts-btn bts-btn-primary">Open CSV Studio</a>
      {plan.returning || plan.receiptStatus === 'unknown' ? <span className="dec-bulk-status">Payment not confirmed. Don’t pay again.</span>
        : plan.phase === 'failed' ? <button type="button" className="bts-btn bts-btn-secondary" onClick={refreshBilling}>Recheck balance</button>
        : plan.phase === 'loading' ? <span className="dec-bulk-status">Checking balance…</span>
        : plan.credits > 0 ? <span className="bts-badge bts-badge-signal bts-mono">{plan.credits === 1 ? '1 batch' : `${plan.credits} batches`} available</span>
        : <a href="/pricing/#csv-pack" className="bts-btn bts-btn-secondary">{plan.products.includes('csv') ? 'View $29 CSV Pack' : 'Pack details · checkout unavailable'}</a>}
    </div>
  </aside>;
}

function Results({ report, copy, retry }: { report: Report; copy: Copy; retry: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = report.checks.filter(c => c.status === 'unavailable');
  const retryAt = Math.max(0, ...failed.map(c => c.retryAt ?? 0));
  const [waiting, setWaiting] = useState(retryAt > Date.now());
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: 'start' });
  }, []);
  useEffect(() => {
    if (!waiting) return;
    let timer: number;
    function checkTime() {
      const remaining = retryAt - Date.now();
      if (remaining <= 0) setWaiting(false);
      else timer = window.setTimeout(checkTime, Math.min(remaining, 2_147_483_647));
    }
    checkTime();
    return () => clearTimeout(timer);
  }, [retryAt, waiting]);
  const canCopy = report.status !== 'failed' && report.status !== 'not-found';
  const statusTone = report.status === 'complete' ? 'is-ok' : report.status === 'partial' || report.status === 'empty' ? 'is-warn' : 'is-err';
  return <section className="dec-results">
    <div className="dec-summary">
      <div className="dec-summary-main">
        <div className="dec-summary-meta">
          <span className={`bts-badge bts-mono ${report.sample ? 'bts-badge-signal' : 'bts-badge-ok'}`}>
            <span className={`bts-status-dot ${statusTone}`} aria-hidden="true" />
            {report.sample ? 'Saved example · not live' : 'Live lookup'}
          </span>
          <span className="bts-mono dec-timestamp">{utc(report.observedAt!)}</span>
        </div>
        <h2 tabIndex={-1} ref={headingRef}>
          <span className="bts-mono">{report.domain}</span>
          <span className="dec-summary-status">{messages[report.status]}</span>
        </h2>
        <p className="bts-mono dec-summary-specs">
          {countLabel(report.records.length, 'record')}
          {failed.length > 0 && ` · ${countLabel(failed.length, 'check')} unavailable`}
          {' · '}{report.rulesVersion}{' · Registrable domain only'}
        </p>
      </div>
      {canCopy && <CopyActions report={report} copy={copy} />}
    </div>
    <div className="dec-checks">{report.checks.map(c => {
      const dot = c.status === 'ok' ? 'is-ok' : c.status === 'nxdomain' ? 'is-err' : 'is-warn';
      return <div key={c.source} className="dec-check-cell">
        <span className="dec-check-name">
          <span className={`bts-status-dot ${dot}`} aria-hidden="true" />
          <strong>{c.source === 'TXT' ? 'TXT / SPF' : c.source}</strong>
        </span>
        <span className="dec-check-val bts-num">
          {c.status === 'ok' ? countLabel(c.count!, 'answer') : c.status === 'unavailable' ? 'Unknown' : c.status === 'nodata' ? 'No answers' : 'Name not found'}
        </span>
      </div>;
    })}</div>
    {report.warnings.map(w => <div key={w} className="bts-alert bts-alert-warn dec-alert">{w}</div>)}
    {failed.length > 0 && <div className="dec-retry-row"><button type="button" className="bts-btn bts-btn-secondary" disabled={waiting} onClick={retry}>
      {waiting ? `Retry after ${utc(retryAt)}` : 'Retry failed checks'}
    </button></div>}
    {canCopy && <p className="dec-limits">{report.limits}</p>}
    {report.records.length > 0 && <EvidenceGroups report={report} />}
    {!report.sample && report.records.length > 0 && <BulkLinks />}
  </section>;
}

export default function DnsDecoderPage({ copy }: { copy: Copy }) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [pending, setPending] = useState<Check[] | null>(null);
  const [slow, setSlow] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const previous = useRef<Check[]>([]);
  const [previewReady, setPreviewReady] = useState(false);
  const preview = previewReady ? decoderDomain(input) : null;
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (previewReady || !input) return;
    const timer = window.setTimeout(() => setPreviewReady(true), 250);
    return () => clearTimeout(timer);
  }, [input, previewReady]);

  function edit(value: string, immediate = true) {
    active.current?.abort();
    active.current = null;
    setPreviewReady(immediate);
    setInput(value); setError(''); setPending(null); setReport(null);
    previous.current = [];
  }
  async function run(retry = false) {
    if (active.current) return;
    const target = decoderDomain(input);
    setPreviewReady(true);
    if (!target) {
      setError('Enter one public domain, HTTP(S) URL without credentials, or work email (up to 2,048 characters). IPs and local names aren’t supported.');
      field.current?.focus(); return;
    }
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const finish = beginScan(signal, retry ? 'retry' : 'another');
    const kept = retry ? previous.current.filter(c => c.status !== 'unavailable') : [];
    setInput(target.domain); setError(''); setReport(null); setPending(kept); setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 2000);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    try {
      const checks = await lookupDomain(target.domain, signal, check => setPending(rows => [...(rows ?? []), check]), kept);
      if (signal.aborted) return;
      previous.current = checks;
      const next = decodeDns(target.domain, checks);
      setReport(next);
      finish(next.status === 'failed' ? 'error' : 'ok', checks.some(c => c.error === 'timeout') ? 'timeout' : 'provider_error');
    } catch {
      if (!signal.aborted) { setError('Couldn’t finish the lookup. Try again.'); finish('error'); }
    } finally {
      clearTimeout(timer);
      if (active.current === controller) { setPending(null); active.current = null; }
    }
  }
  return <article className="decoder-root" data-clarity-mask="true">
    <script type="application/ld+json">{schema}</script>
    <header className="bts-page-head">
      <div className="bts-container-wide dec-mast">
        <div>
          <h1 className="bts-page-title">{heading}</h1>
          <p className="bts-page-lead">{intro}</p>
        </div>
        <div className="dec-channel-strip" aria-label="Queried DNS record channels">
          <span className="bts-badge bts-mono"><span className="bts-status-dot is-ok" aria-hidden="true" />DoH direct</span>
          <span className="bts-badge bts-mono">MX</span>
          <span className="bts-badge bts-mono">TXT / SPF</span>
          <span className="bts-badge bts-mono">_dmarc</span>
        </div>
      </div>
    </header>

    <div className="bts-container-wide decoder">
      <form className="dec-console" onSubmit={e => { e.preventDefault(); void run(); }}>
        <div className="dec-console-bar">
          <label htmlFor="decoder-input">Domain, website URL or work email</label>
          <span className="bts-mono dec-console-scope">Browser-local extraction</span>
        </div>
        <div className="dec-console-body">
          <div className="dec-input">
            <div className="bts-input-wrap">
              <Globe className="bts-input-icon" size={16} aria-hidden="true" />
              <input id="decoder-input" className="bts-input has-icon has-clear" placeholder="example.com" value={input}
                spellCheck={false} autoComplete="off" autoCapitalize="none" aria-describedby="decoder-preview" aria-invalid={!!error}
                ref={field} onBlur={() => setPreviewReady(true)}
                onChange={e => edit(e.target.value, (e.nativeEvent as InputEvent).inputType === 'insertFromPaste')}
                onPaste={e => {
                  // A single-line input silently strips CR/LF before onChange.
                  if (/[\r\n\t]/.test(e.clipboardData.getData('text'))) {
                    e.preventDefault(); edit(''); setError('Paste one domain without tabs or line breaks.');
                  }
                }} />
              {input && <button type="button" className="bts-input-clear" aria-label="Clear domain" onClick={() => { edit(''); field.current?.focus(); }}><X size={16} aria-hidden="true" /></button>}
            </div>
            <button className="bts-btn bts-btn-primary" disabled={!input.trim() || !!pending}><Search size={16} aria-hidden="true" />{pending ? 'Checking…' : report && !report.sample ? 'Refresh records' : 'Decode domain'}</button>
          </div>
          <div id="decoder-preview" aria-live="polite" className={error ? 'dec-warn' : 'dec-preview'}>{error || (preview
            ? <>Will check <strong>{preview.domain}</strong>{preview.display !== preview.domain && ` (${preview.display})`}</>
            : 'Only the registrable domain is checked. No mailbox lookup.')}</div>
          <div className="dec-examples">
            <span className="dec-examples-label">Saved examples</span>
            <div className="dec-examples-pills">
              {EXAMPLES.map(item => <button key={item.host} type="button" data-shipsite-sample=""
                className={`dec-example-pill${report?.sample && report.domain === item.host ? ' is-active' : ''}`}
                onClick={() => {
                  edit(item.host); setReport(decodeDns(item.host, exampleChecks(item), true));
                }}>{item.host}</button>)}
            </div>
            <span className="bts-mono dec-examples-date">{VERIFIED_SNAPSHOT_CAPTURED_UTC}</span>
          </div>
        </div>
        <p className="dec-console-foot">Live checks send DNS names to Google Public DNS or Cloudflare. Your email name and URL path stay in this browser. <a href="/privacy/">Privacy</a></p>
      </form>

      {pending && <section className="dec-progress">
        <div role="status" className="dec-progress-head">
          <span className="bts-status-dot is-warn" aria-hidden="true" />
          <span>{pending.length} of 3 checks finished{slow ? ' · Still waiting for DNS…' : ''}</span>
        </div>
        <div className="dec-checks">{SOURCES.map(s => <div key={s} className="dec-check-cell"><strong>{s}</strong><span>{pending.find(c => c.source === s)?.status ?? 'Checking…'}</span></div>)}</div>
        <button type="button" className="bts-btn bts-btn-secondary" onClick={() => { edit(input); field.current?.focus(); }}>Cancel</button>
      </section>}

      {report && <Results key={`${report.domain}-${report.observedAt}`} report={report} copy={copy} retry={() => void run(true)} />}

      {!report && !pending && <section className="dec-guide">
        <div className="dec-guide-wire">
          <div className="dec-guide-bar">
            <span className="bts-badge bts-mono" data-cat="security">TXT / SPF</span>
            <span className="bts-mono bts-subtle">Sample wire answer</span>
          </div>
          <pre>v=spf1 <strong>include:_spf.salesforce.com</strong> -all</pre>
        </div>
        <div className="dec-guide-note">
          <h2>Read the DNS evidence</h2>
          <p>This domain references Salesforce in its sending policy. That’s a lead to check, not proof of a paid account. <a href="/about/">How matching works</a></p>
        </div>
      </section>}

      <nav className="dec-faq" aria-label="Bulk DNS checks">
        <h2>Compare domains or check a file</h2>
        <div className="dec-actions">{Object.values(bulkPages).map(({ path, title }) =>
          <a key={path} className="bts-btn bts-btn-secondary" href={path}>{title}</a>
        )}</div>
      </nav>
      <nav className="dec-faq" aria-label="Provider checks">
        <h2>Check pasted MX or NS records</h2>
        <div className="dec-actions">{Object.entries(providers).map(([slug, name]) =>
          <a key={slug} className="bts-btn bts-btn-secondary" href={`/dns/${slug}/`}>{name}</a>
        )}</div>
      </nav>
      <section className="dec-faq">
        <div className="dec-faq-head">
          <h2>DNS stack decoder FAQ</h2>
          <span className="bts-mono bts-subtle">{faq.length} notes</span>
        </div>
        <div className="dec-faq-list">
          {faq.map(([q, a]) => <details key={q} className="dec-faq-item">
            <summary><span>{q}</span><ChevronDown size={16} aria-hidden="true" /></summary>
            <p>{a}</p>
          </details>)}
        </div>
      </section>
    </div>
  </article>;
}
