import { parse } from 'tldts';
import { combineAbortSignals, isValidDomain, queryMailRecord } from './domainSignals';
import { CAPTURED_PUBLIC_DNS, VERIFIED_SNAPSHOT_CAPTURED_ISO } from './verifiedSnapshot';
import type { DohErrorKind } from './types';

export const SOURCES = ['MX', 'TXT', '_dmarc TXT'] as const;
export type Source = typeof SOURCES[number];
export interface Check {
  source: Source;
  status: 'ok' | 'nodata' | 'nxdomain' | 'unavailable';
  answers: { raw: string; ttl: number | null }[];
  resolver: string | null;
  observedAt: string;
  error?: DohErrorKind | 'offline' | 'cooldown';
  retryAt?: number | null;
}

// Parse the authority before URL normalization: WHATWG URL otherwise repairs some
// malformed inputs (extra slashes, empty credentials, backslashes, encoded hosts).
export function decoderDomain(input: string) {
  const text = input.trim();
  if (!text || input.length > 2048 || /[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(input) || /[\s\\<>]/u.test(text)) return null;
  let host = text;
  if (/^https?:\/\//i.test(text)) {
    const authority = text.split(/^[a-z]+:\/\//i)[1].split(/[/?#]/)[0];
    if (!/^[^@:%]+(?::\d{1,5})?$/.test(authority) || /:0+$/.test(authority)) return null;
    host = authority.split(':')[0];
  } else if (text.includes('@')) {
    const email = /^([a-z0-9!#$%&'*+./=?^_`{|}~-]{1,64})@([^@]+)$/i.exec(text);
    if (!email || /^\.|\.$|\.\./.test(email[1]) || email[1].includes('/')) return null;
    host = email[2];
  }
  if (/[%@:/?#]/.test(host)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${host}`);
    const ascii = url.hostname.replace(/\.$/, '');
    if (!isValidDomain(ascii) || /\.(arpa|onion)$/i.test(ascii)) return null;
    const { domain, isIcann, isPrivate } = parse(ascii, { allowPrivateDomains: true, extractHostname: false });
    if (!domain || !(isIcann || isPrivate) || domain.length > 246) return null; // leave room for _dmarc.
    const display = host.normalize('NFC').toLowerCase().replace(/[。．｡]/g, '.').replace(/\.$/, '')
      .split('.').slice(-domain.split('.').length).join('.');
    return { domain, display: /[^\x00-\x7f]/.test(display) ? display : domain };
  } catch {
    return null;
  }
}

export const EXAMPLES = CAPTURED_PUBLIC_DNS.slice(0, 3);
export function exampleChecks(item: typeof EXAMPLES[number]): Check[] {
  return SOURCES.map(source => {
    const records = source === 'MX' ? item.mx : source === 'TXT' ? item.txt : item.dmarc;
    return {
      source, resolver: 'dns.google', observedAt: VERIFIED_SNAPSHOT_CAPTURED_ISO,
      status: records.length ? 'ok' : 'nodata', answers: records.map(raw => ({ raw, ttl: null })),
    };
  });
}

export async function lookupDomain(
  domain: string, signal: AbortSignal, onCheck: (check: Check) => void, previous: Check[] = [],
): Promise<Check[]> {
  if (decoderDomain(domain)?.domain !== domain) throw new Error('Expected a public registrable domain');
  const deadline = AbortSignal.timeout(10_000);
  const bounded = combineAbortSignals([signal, deadline]);
  return Promise.all(SOURCES.map(async (source): Promise<Check> => {
    const kept = previous.find(c => c.source === source && c.status !== 'unavailable');
    if (kept) return kept;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const { result, retryAt } = offline ? { result: undefined, retryAt: null } : await queryMailRecord(domain, source, bounded.signal);
    signal.throwIfAborted();
    const check: Check = {
      source, observedAt: new Date().toISOString(), resolver: result?.resolver ?? null,
      status: !result?.ok ? 'unavailable' : result.missing ? 'nxdomain' : result.records.length ? 'ok' : 'nodata',
      answers: result?.records.map((raw, i) => ({ raw, ttl: result.recordTtls?.[i] ?? null })) ?? [],
      error: offline ? 'offline' : deadline.aborted && !result?.ok ? 'timeout' : result ? result.errorKind : 'cooldown', retryAt,
    };
    onCheck(check);
    return check;
  })).finally(bounded.cleanup);
}
