import type { CheckResult, Signal } from '../src/embed/contract';

const types = { NS: 2, MX: 15 } as const;
type Question = keyof typeof types;
const providers: Record<Question, Record<string, string>> = {
  NS: {
    'ns.cloudflare.com': 'Cloudflare', 'domaincontrol.com': 'GoDaddy',
    'googledomains.com': 'Google Cloud DNS', 'registrar-servers.com': 'Namecheap',
  },
  MX: {
    'aspmx.l.google.com': 'Google', 'smtp.google.com': 'Google',
    'mail.protection.outlook.com': 'Microsoft', 'pphosted.com': 'Proofpoint',
    'mimecast.com': 'Mimecast', 'zoho.com': 'Zoho',
  },
};

interface RecordSet { signal: Signal; ttl: number; nx?: boolean }
interface Answer { name: string; type: number; data: string; TTL: number }
const failed = (state: 'timeout' | 'unavailable'): RecordSet => ({ signal: { state, label: null }, ttl: 0 });
const clean = (value: string) => value.toLowerCase().replace(/\.$/, '');

function classify(type: Question, records: Answer[]): Signal {
  if (type === 'MX' && records.length === 1 && /^0\s+\.$/.test(records[0].data)) {
    return { state: 'null_mx', label: null };
  }
  const labels = records.map(record => {
    const host = clean(type === 'MX' ? /^(?:\d+)\s+(\S+)$/.exec(record.data)?.[1] ?? '' : record.data);
    return Object.entries(providers[type]).find(([suffix]) => host === suffix || host.endsWith('.' + suffix))?.[1];
  });
  const label = labels[0];
  return label && labels.every(item => item === label) ? { state: 'matched', label } : { state: 'unknown', label: null };
}

async function ask(domain: string, type: Question, signal: AbortSignal): Promise<RecordSet> {
  // The name is only a query value. Never dereference a user host, answer, CNAME or redirect.
  const url = new URL('https://cloudflare-dns.com/dns-query');
  url.search = new URLSearchParams({ name: domain, type }).toString();
  try {
    const response = await fetch(url, {
      // This workerd version supports manual/follow only; all 3xx fail the ok check below.
      signal, redirect: 'manual', credentials: 'omit', headers: { Accept: 'application/dns-json' },
    });
    if (!response.ok) return failed('unavailable');
    const packet = await response.json() as {
      Status: number; TC: boolean; Question: Answer[]; Answer?: Answer[];
    };
    if (packet.TC !== false || !Array.isArray(packet.Question) || packet.Question.length !== 1 ||
        clean(packet.Question[0].name) !== domain || packet.Question[0].type !== types[type] ||
        (packet.Answer !== undefined && !Array.isArray(packet.Answer))) return failed('unavailable');
    // NXDOMAIN after a CNAME can refer to the alias target, not the queried owner.
    if (packet.Status === 3 && packet.Answer?.length) return failed('unavailable');
    if (packet.Status === 3 || (packet.Status === 0 && !packet.Answer?.length)) {
      // No negative cache without an authoritative negative TTL.
      return { signal: { state: 'absent', label: null }, nx: packet.Status === 3, ttl: 0 };
    }
    if (packet.Status !== 0 || !Array.isArray(packet.Answer)) return failed('unavailable');
    const records = packet.Answer.filter(row => row.type === types[type] && clean(row.name) === domain);
    if (!records.length || records.some(row => typeof row.data !== 'string' || !row.data.trim() ||
        !Number.isSafeInteger(row.TTL) || row.TTL < 0)) return failed('unavailable');
    return { signal: classify(type, records), ttl: Math.min(300, ...records.map(row => row.TTL)) };
  } catch {
    return failed(signal.aborted ? 'timeout' : 'unavailable');
  }
}

export async function resolveSignals(domain: string): Promise<{ result: CheckResult; ttl: number } | { error: 503 | 504 }> {
  const signal = AbortSignal.timeout(2000);
  const [ns, mx] = await Promise.all([ask(domain, 'NS', signal), ask(domain, 'MX', signal)]);
  const { signal: dns } = ns;
  const { signal: mail } = mx;
  const failures = [dns, mail].filter(row => row.state === 'timeout' || row.state === 'unavailable');
  if (failures.length === 2) return { error: failures.some(row => row.state === 'timeout') ? 504 : 503 };
  const status = ns.nx && mx.nx ? 'nxdomain' : failures.length || ns.nx || mx.nx ? 'partial' :
    dns.state === 'absent' && mail.state === 'absent' ? 'empty' : 'ok';
  return { result: { status, dns, mail, asOf: new Date().toISOString(), cached: false }, ttl: Math.min(ns.ttl, mx.ttl) };
}
