import { normalize, queryPolicy } from '../../packages/cli/dns.mjs';
import { auditSpfFromTxtRecords } from '../engine/spfAudit';

type Answer = Awaited<ReturnType<typeof queryPolicy>>;

export function dmarcRow(domain: string, { values, error }: Answer) {
  const unknown = (reason: string) => [domain, '—', '—', reason];
  if (error) return unknown('Unavailable');
  if (!values.length) return unknown('No exact record');
  if (values.length > 1) return unknown('Multiple records');
  const tags = values[0].split(';').slice(1).map(tag => tag.trim()).filter(Boolean);
  const read = (key: string) => tags.filter(tag => tag.split('=', 1)[0].trim().toLowerCase() === key)
    .map(tag => tag.slice(tag.indexOf('=') + 1).trim());
  const policy = read('p');
  const reports = read('rua');
  const p = policy[0]?.toLowerCase();
  if (policy.length !== 1 || !['none', 'quarantine', 'reject'].includes(p) || reports.length > 1) return unknown('Review tags');
  const review = reports.length && reports[0].split(',').some(uri => !/^mailto:[^@\s]+@[^@\s]+$/i.test(uri.trim()));
  return [domain, `p=${p}`, reports[0] ?? 'Not listed', review ? 'Review rua' : p === 'none' ? 'Monitor' : 'Enforcement requested'];
}

function targetName(value: string) {
  const name = value.toLowerCase().replace(/\.$/, '');
  // Do not expand macros or turn arbitrary TXT into queries. Keep _spf labels intact.
  if (!/^[a-z0-9_.-]+\.[a-z][a-z0-9-]*$/.test(name)) return;
  try {
    const plain = name.replace(/_/g, 'x');
    if (normalize(plain) === plain) return name;
  } catch { /* Invalid or private target. */ }
}

export async function spfRow(domain: string, current: () => boolean) {
  const answers = new Map<string, Answer>();
  const path = new Set<string>();
  let terms = 0;
  let depth = 0;
  // Walk the potential non-match path. Cache DNS answers, not term costs: two
  // references to the same provider still consume the budget twice.
  async function walk(name: string, level: number): Promise<string | undefined> {
    if (path.has(name)) return 'Loop';
    const answer = answers.get(name) ?? await queryPolicy(name, 'spf');
    if (!current() || answer.error) return 'Unavailable';
    answers.set(name, answer);
    if (!answer.values.length) return path.size ? 'Missing target SPF' : 'No SPF';
    if (answer.values.length > 1) return 'Multiple records';
    const { mechanisms } = auditSpfFromTxtRecords(answer.values, name);
    if (mechanisms.length !== answer.values[0].trim().split(/\s+/).length - 1) return 'Review syntax';
    const redirects = mechanisms.filter(m => m.mechanism === 'redirect');
    if (redirects.length > 1) return 'Review syntax';
    path.add(name);
    // redirect is a fallback, regardless of position, and ignored with all.
    for (const term of [...mechanisms.filter(m => m.mechanism !== 'redirect'), ...redirects]) {
      if (term.mechanism === 'all') break;
      if (!term.countsTowardLimit) continue;
      const next = level + Number(term.mechanism === 'include');
      depth = Math.max(depth, next);
      if (++terms > 10) return 'Over budget if reached';
      if (term.mechanism !== 'include' && term.mechanism !== 'redirect') continue;
      const target = targetName(term.value);
      if (!target) return 'Unresolved target';
      const problem = await walk(target, next);
      if (problem) return problem;
    }
    path.delete(name);
  }
  const problem = await walk(domain, 0);
  if (terms > 10) return [domain, '11+/10', String(depth), problem!];
  if (problem) return [domain, '—', '—', problem];
  return [domain, `${terms}/10`, String(depth), terms === 10 ? 'At limit' : 'Below limit'];
}
