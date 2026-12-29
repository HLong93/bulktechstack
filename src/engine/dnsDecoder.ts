import { extractDmarcPolicy, identifySignalsInRecord, isValidDomain } from './domainSignals';
import type { Check } from './decoderLookup';

export const GROUPS = ['Email', 'Security (SPF/DMARC)', 'CDN & Hosting', 'CRM & Verification'] as const;
export type Group = typeof GROUPS[number];
const [EMAIL, SECURITY, HOSTING, CRM] = GROUPS;
export const LIMITS = 'DNS shows published configuration, not paid subscriptions, active traffic, deliverability or the complete stack. A missing match does not rule out a service.';
interface Finding {
  group: Group;
  recordIds: string[];
  rule: string;
  matchedText: string;
  meaning: string;
}

// A TXT RR may be presented as several quoted character-strings. Only join
// adjacent strings inside that one RR; keep the exact resolver text for inspection.
function txtParts(raw: string): string[] {
  if (!raw.startsWith('"')) return [raw];
  const chunks = raw.match(/"(?:[^"\\]|\\.)*"/g);
  if (!chunks || raw.replace(/"(?:[^"\\]|\\.)*"/g, '').trim()) return [raw];
  return chunks.map(part => part.slice(1, -1).replace(/\\(["\\])/g, '$1'));
}

function parseRecord(domain: string, check: Check, { raw, ttl }: Check['answers'][number]) {
  const { source, observedAt, resolver } = check;
  const parts = source === 'MX' ? [raw] : txtParts(raw);
  const text = parts.join('');
  const mx = source === 'MX' && /^(\d{1,5})\s+(\S+)$/.exec(text.trim());
  const priority = mx && Number(mx[1]) <= 65535 ? Number(mx[1]) : null;
  const exchange = mx ? mx[2].toLowerCase().replace(/(.)\.$/, '$1') : '';
  const kind = source === 'MX' ? 'MX' : source === 'TXT' && /^v=spf1(?:\s|$)/i.test(text) ? 'SPF'
    : source === '_dmarc TXT' && /^v=DMARC1\s*(?:;|$)/i.test(text) ? 'DMARC' : 'TXT';
  const owner = source === '_dmarc TXT' ? `_dmarc.${domain}` : domain;
  return { source, owner, type: source === 'MX' ? 'MX' : 'TXT', kind, raw, ttl, parts, text, priority, exchange, observedAt, resolver };
}

export function decodeDns(domain: string, checks: Check[], sample = false) {
  const records = checks.flatMap(c => c.answers.map(a => parseRecord(domain, c, a)))
    .sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.exchange.localeCompare(b.exchange))
    .map((r, i) => ({ ...r, id: `E${i + 1}` }));
  const findings: Finding[] = [];
  const warnings: string[] = [];
  const apexMissing = checks.filter(c => c.source !== '_dmarc TXT' && c.status === 'nxdomain').length;
  const failed = checks.filter(c => c.status === 'unavailable');
  const missing = apexMissing === 2 && !records.length && !checks.some(c => c.source === '_dmarc TXT' && c.status === 'nodata');
  if (apexMissing && !missing) warnings.push('Inconsistent or incomplete domain answers. Check again before drawing conclusions.');
  for (const c of failed) warnings.push(`${c.source} unknown: ${c.error ?? 'unavailable'}.`);
  const status = failed.length === checks.length ? 'failed' : missing ? 'not-found' : failed.length || apexMissing ? 'partial'
    : records.length ? 'complete' : 'empty';
  const mx = records.filter(r => r.kind === 'MX');
  const spf = records.filter(r => r.kind === 'SPF');
  const dmarc = records.filter(r => r.kind === 'DMARC');
  const nullMx = mx.some(r => r.priority === 0 && r.exchange === '.');
  if (nullMx && mx.length > 1) warnings.push('Conflicting records: Null MX appears alongside another exchange.');
  if (spf.length > 1) warnings.push('Conflicting records: multiple SPF policies. No single policy selected.');
  if (dmarc.length > 1) warnings.push('Conflicting records: multiple DMARC policies. No single policy selected.');

  for (const r of records) {
    const add = (group: Group, rule: string, matchedText: string, meaning: string) => {
      findings.push({ group, rule, matchedText, meaning, recordIds: [r.id] });
    };
    if (r.kind === 'MX') {
      if (r.exchange === '.' && r.priority === 0) {
        add(EMAIL, 'Null MX', '0 .', mx.length === 1 ? 'Domain declares no inbound mail.' : 'Conflicts with other MX records.');
      } else if (r.priority !== null && isValidDomain(r.exchange)) {
        const hits = identifySignalsInRecord(domain, 'MX', r.exchange, undefined, 'exchange');
        const route = `${r.priority} ${r.exchange}`;
        add(EMAIL, hits.map(h => h.name).join(', ') || 'Mail exchange', route, 'Inbound route. Lower preference numbers are tried first.');
        for (const hit of hits.filter(h => h.category === 'crm')) {
          add(CRM, hit.name, route, 'Mail exchange reference only, not proof of CRM use.');
        }
      } else add(EMAIL, 'Unrecognized MX', 'MX', 'Inspect the original record before interpreting this route.');
    } else if (r.kind === 'SPF') {
      const terms = r.text.split(/\s+/).slice(1);
      const all = terms.find(term => /^[+?~-]?all$/i.test(term));
      const qualifier = all ? all.length === 3 ? '+' : all[0] : '';
      const meaning: Record<string, string> = { '+': 'pass', '-': 'fail', '~': 'softfail', '?': 'neutral' };
      add(SECURITY, 'SPF', all || 'v=spf1', spf.length > 1 ? 'Conflicting SPF candidate.' :
        all ? `Unmatched senders: ${meaning[qualifier]}. Includes are not expanded.` : 'No all mechanism. Includes are not expanded.');
      for (const term of new Set(terms)) {
        if (term === all) break;
        if (!/^\+?include:[a-z0-9._-]+$/i.test(term)) continue;
        const token = term.replace(/^\+|\.$/g, '');
        for (const hit of identifySignalsInRecord(domain, 'TXT', token, undefined, 'include')) {
          const note = 'SPF sending reference, not proof of active sending.';
          add(EMAIL, hit.name, term, note);
          if (hit.category === 'crm') add(CRM, hit.name, term, note);
        }
      }
    } else if (r.kind === 'DMARC') {
      const keys = r.text.split(';').filter(tag => tag.trim()).map(tag => tag.split('=')[0].trim().toLowerCase());
      const policy = keys.length === new Set(keys).size && dmarc.length === 1 ? extractDmarcPolicy([r.text]).policy : null;
      if (!policy && dmarc.length === 1) warnings.push('DMARC policy is missing, repeated or invalid.');
      add(SECURITY, 'DMARC', policy || 'v=DMARC1', !policy ? 'No unambiguous policy.' : policy === 'p=none'
        ? 'Monitor only. No rejection requested.' : `Requests ${policy.slice(2)} for messages that fail DMARC.`);
    } else if (r.source === 'TXT' && /^(?:[\w.-]+=\S+|(?:brevo-code|Sendinblue-code):[a-z0-9]+|fastly-domain-delegation-[\w-]+)$/i.test(r.text)) {
      for (const hit of identifySignalsInRecord(domain, 'TXT', r.text, undefined, 'verification')) {
        // Some providers put a tenant-specific verification ID before the equals sign.
        const marker = r.text.split(/[=:]/)[0]
          .replace(/(fastly-domain-delegation|verification)-.+/i, '$1')
          .replace(/^pardot\d+$/i, 'pardot');
        const group = hit.category === 'cloud' && /^(Cloudflare|Fastly|Vercel|Netlify|WordPress|WP Engine)$/i.test(hit.name) ? HOSTING : CRM;
        add(group, hit.name, marker, group === HOSTING ? 'Domain association only. Traffic routing is not verified.' : 'Verification marker only. It may be stale.');
      }
    }
  }
  return {
    schemaVersion: 1, rulesVersion: 'bts-dns-1', domain, sample, status,
    observedAt: checks.map(c => c.observedAt).sort().at(-1),
    checks: checks.map(({ answers, ...check }) => ({ ...check, count: check.status === 'unavailable' ? null : answers.length })),
    records, findings, warnings, limits: LIMITS,
  } as const;
}

export type Report = ReturnType<typeof decodeDns>;
export type Evidence = Report['records'][number];

// Default-deny arbitrary TXT values, including unknown verification formats and
// reporting addresses. Redact before serialization so the raw parts cannot leak.
export function displayRecord(r: Evidence, reveal = false) {
  if (reveal || (r.kind === 'MX' && r.priority !== null && (r.exchange === '.' || isValidDomain(r.exchange)))) return r.raw;
  if (r.kind === 'DMARC' || r.kind === 'SPF') {
    const safe = r.kind === 'DMARC'
      ? r.text.split(';').map(t => /^\s*(v=DMARC1|p\s*=\s*(reject|none|quarantine))\s*$/i.test(t) || !t.trim() ? t : ' [redacted]').join(';')
      : r.text.split(/(\s+)/).map(t => /^(?:v=spf1|[+?~-]?(?:all|include:[\w.-]+)|\s*)$/i.test(t) ? t : '[redacted]').join('');
    // Safe TXT character-strings retain their original quoting and fragment boundaries.
    return safe === r.text ? r.raw : safe;
  }
  // The finding already carries the matched prefix. Do not expose arbitrary TXT keys.
  return '[redacted]';
}

export function exportReport(report: Report, format: 'JSON' | 'Markdown', reveal = false): string {
  const records = report.records.map(r => {
    const raw = displayRecord(r, reveal);
    const redacted = raw !== r.raw;
    return { id: r.id, type: r.type, kind: r.kind, owner: r.owner, priority: r.priority, ttl: r.ttl,
      resolver: r.resolver, observedAt: r.observedAt, redacted, raw, parts: redacted ? [raw] : r.parts };
  });
  if (format === 'JSON') return JSON.stringify({ ...report, records }, null, 2);
  const evidence = records.map(r => `${r.id} ${r.owner} ${r.type} ${r.raw}`).join('\n');
  // A fence longer than every embedded run keeps untrusted RDATA inert.
  let fenceLength = 3;
  for (const run of evidence.matchAll(/`+/g)) fenceLength = Math.max(fenceLength, run[0].length + 1);
  const fence = '`'.repeat(fenceLength);
  return [
    `# DNS stack: ${report.domain}`, `${report.sample ? 'Saved example' : 'Live lookup'} · ${report.observedAt} · ${report.status}`,
    ...report.checks.map(c => `- ${c.source}: ${c.status} (${c.count ?? 'unknown'}; ${c.resolver ?? 'no resolver'}; ${c.observedAt})`),
    ...report.warnings, ...GROUPS.flatMap(group => {
      const rows = report.findings.filter(f => f.group === group);
      return [`\n## ${group}`, ...(rows.length ? rows.map(f => `- ${f.rule} (${f.recordIds.join(', ')}): \`${f.matchedText}\` — ${f.meaning}`) : ['Not evidenced by these answers.'])];
    }), '\n## Records', fence, evidence, fence, report.limits,
  ].join('\n');
}
