import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clipboard, FileJson, Globe, Mail, Search, Server, ShieldCheck, X } from 'lucide-react';
import { beginScan, recordExport } from '../analytics/measurement';
import { refreshBilling, useBilling } from '../billing';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { faq, heading, intro, schema } from '../decoderContent';
import { decoderDomain, exampleChecks, EXAMPLES, lookupDomain, SOURCES, type Check } from '../engine/decoderLookup';
import { decodeDns, displayRecord, exportReport, GROUPS, type Evidence, type Report } from '../engine/dnsDecoder';
import { VERIFIED_SNAPSHOT_CAPTURED_UTC } from '../engine/verifiedSnapshot';
import { inspectRecord, restoreRecordFocus } from './decoderFocus';

type Copy = (text: string) => Promise<boolean>;
type Format = 'Markdown' | 'JSON';
const icons = [Mail, ShieldCheck, Server, CheckCircle2];
const messages = {
  complete: 'Checks complete', partial: 'Partial results', failed: 'Couldn’t reach a resolver.',
  'not-found': 'Domain not found. Check the spelling.', empty: 'No records found for these checks.',
};
const utc = (timestamp: string | number) => new Date(timestamp).toUTCString();
const countLabel = (count: number, label: string) => `${count} ${label}${count === 1 ? '' : 's'}`;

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
      {(['Markdown', 'JSON'] as const).map(format => <button key={format} className="bts-btn" onClick={() => void write(format)}>
        {format === 'Markdown' ? <Clipboard size={15} /> : <FileJson size={15} />}
        {copied === format ? 'Copied' : `Copy ${format}`}
      </button>)}
    </div>
    <label><input type="checkbox" checked={full} onChange={e => {
      copyRequest.current++;
      setFull(e.target.checked); setManual(''); setCopied(null);
    }} /> Include unredacted records</label>
    {full && <div className="dec-warn">Copies tokens and reporting addresses. Review before sharing.</div>}
    {manual && <label>Select and copy<textarea className="bts-textarea" readOnly value={manual} ref={selection} rows={6} /></label>}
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
    <summary><strong>{record.id}</strong> · {record.kind} · {record.owner} <span>{record.type} / Show raw record</span></summary>
    <div>{record.resolver} · {utc(record.observedAt)}{record.ttl !== null && ` · TTL ${record.ttl}s`}</div>
    <pre>{reveal ? record.raw : masked}</pre>
    {masked !== record.raw && <button className="bts-btn" aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
      {reveal ? 'Hide raw value' : 'Reveal locally'}
    </button>}
  </details>;
}

function EvidenceGroups({ report }: { report: Report }) {
  return <>
    <div className="dec-grid">
      {GROUPS.map((group, i) => {
        const Icon = icons[i];
        const rows = report.findings.filter(f => f.group === group);
        const findings = rows.map((f, j) => <div className="dec-finding" key={j}>
          <div><strong>{f.rule}</strong> <code>{f.matchedText}</code><p>{f.meaning}</p></div>
          {f.recordIds.map(id => <button className="bts-btn dec-ref" key={id} aria-label={`Show record ${id}`} aria-controls={id} onClick={e => {
            const row = document.getElementById(id);
            if (row instanceof HTMLDetailsElement) inspectRecord(row, e.currentTarget);
          }}>{id}</button>)}
        </div>);
        return <section key={group} className="dec-group">
          <h3><Icon size={17} />{group} <span>{rows.length}</span></h3>
          {rows.length ? findings.slice(0, 2) : <p>Not evidenced by these records.</p>}
          {rows.length > 2 && <details><summary>Show {rows.length - 2} more {rows.length === 3 ? 'finding' : 'findings'}</summary>{findings.slice(2)}</details>}
        </section>;
      })}
    </div>
    <h3>Raw records · {report.records.length}</h3>
    <p>Each evidence ID refers to one answer, even if it appears in several groups. Sensitive values are hidden by default. Revealing a record here does not change your export.</p>
    {report.records.map(record => <RecordRow key={record.id} record={record} />)}
  </>;
}

function BulkLinks() {
  const plan = useBilling();
  return <aside className="dec-bulk">
    <div><h3>Checking 500 client domains?</h3>
      Split them into two files of {PACK_ROWS}. Try {FREE_ROWS} domains free. The $29 CSV Pack includes five batches of up to {PACK_ROWS} unique domains each, paid once.
    </div>
    <div className="dec-actions">
      <a href="/csv-tech-stack-checker/" className="bts-btn bts-btn-primary">Open CSV Studio</a>
      {plan.returning || plan.receiptStatus === 'unknown' ? <span>Payment not confirmed. Don’t pay again.</span>
        : plan.phase === 'failed' ? <button className="bts-btn" onClick={refreshBilling}>Recheck balance</button>
        : plan.phase === 'loading' ? <span>Checking balance…</span>
        : plan.credits > 0 ? <span>{plan.credits === 1 ? '1 batch' : `${plan.credits} batches`} available</span>
        : <a href="/pricing/#csv-pack" className="bts-btn">{plan.products.includes('csv') ? 'View $29 CSV Pack' : 'Pack details · checkout unavailable'}</a>}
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
  return <section className="dec-results">
    <div className="dec-summary">
      <div><span className="dec-label">{report.sample ? 'Saved example · not live' : 'Live lookup'} · {utc(report.observedAt!)}</span>
        <h2 tabIndex={-1} ref={headingRef}>{report.domain} · {messages[report.status]}</h2>
        <p>{countLabel(report.records.length, 'record')}{failed.length > 0 && ` · ${countLabel(failed.length, 'check')} unavailable`} · {report.rulesVersion} · Registrable domain only</p>
      </div>
      {canCopy && <CopyActions report={report} copy={copy} />}
    </div>
    <div className="dec-checks">{report.checks.map(c => <div key={c.source}>
      <strong>{c.source === 'TXT' ? 'TXT / SPF' : c.source}</strong>
      {c.status === 'ok' ? countLabel(c.count!, 'answer') : c.status === 'unavailable' ? 'Unknown' : c.status === 'nodata' ? 'No answers' : 'Name not found'}
    </div>)}</div>
    {report.warnings.map(w => <div key={w} className="dec-warn">{w}</div>)}
    {failed.length > 0 && <button className="bts-btn" disabled={waiting} onClick={retry}>
      {waiting ? `Retry after ${utc(retryAt)}` : 'Retry failed checks'}
    </button>}
    {canCopy && <p>{report.limits}</p>}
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
  return <article className="decoder" data-clarity-mask="true">
    <script type="application/ld+json">{schema}</script>
    <span className="dec-label">Free tool / DNS stack decoder</span>
    <h1 className="bts-page-title">{heading}</h1><p className="bts-page-lead">{intro}</p>
    <form onSubmit={e => { e.preventDefault(); void run(); }}>
      <label htmlFor="decoder-input">Domain, website URL or work email</label>
      <div className="dec-input">
        <div className="bts-input-wrap">
          <Globe className="bts-input-icon" size={17} />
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
          {input && <button type="button" className="bts-input-clear" aria-label="Clear domain" onClick={() => { edit(''); field.current?.focus(); }}><X size={17} /></button>}
        </div>
        <button className="bts-btn bts-btn-primary" disabled={!input.trim() || !!pending}><Search size={17} />{pending ? 'Checking…' : report && !report.sample ? 'Refresh records' : 'Decode domain'}</button>
      </div>
      <div id="decoder-preview" aria-live="polite" className={error ? 'dec-warn' : ''}>{error || (preview
        ? <>Will check <strong>{preview.domain}</strong>{preview.display !== preview.domain && ` (${preview.display})`}</>
        : 'Only the registrable domain is checked. No mailbox lookup.')}</div>
      <div className="dec-examples"><span>Saved examples</span>{EXAMPLES.map(item => <button key={item.host} type="button" data-shipsite-sample="" className="bts-btn" onClick={() => {
        edit(item.host); setReport(decodeDns(item.host, exampleChecks(item), true));
      }}>{item.host}</button>)}<span>{VERIFIED_SNAPSHOT_CAPTURED_UTC}</span></div>
      <p>Live checks send DNS names to Google Public DNS or Cloudflare. Your email name and URL path stay in this browser. <a href="/privacy/">Privacy</a></p>
    </form>
    {pending && <section className="dec-progress">
      <div role="status">{pending.length} of 3 checks finished{slow ? ' · Still waiting for DNS…' : ''}</div>
      <div className="dec-checks">{SOURCES.map(s => <div key={s}><strong>{s}</strong>{pending.find(c => c.source === s)?.status ?? 'Checking…'}</div>)}</div>
      <button className="bts-btn" onClick={() => { edit(input); field.current?.focus(); }}>Cancel</button>
    </section>}
    {report && <Results key={`${report.domain}-${report.observedAt}`} report={report} copy={copy} retry={() => void run(true)} />}
    {!report && !pending && <section className="dec-guide">
      <div><span className="dec-label">Example · TXT record</span>
        <pre>v=spf1 <strong>include:_spf.salesforce.com</strong> -all</pre></div>
      <div><h2>Read the DNS evidence</h2><p>This domain references Salesforce in its sending policy. That’s a lead to check, not proof of a paid account. <a href="/about/">How matching works</a></p></div>
    </section>}
    <section className="dec-faq"><h2>DNS stack decoder FAQ</h2>
      {faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
  </article>;
}
