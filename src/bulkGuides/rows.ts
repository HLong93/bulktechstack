import type { Inspection } from '../../packages/cli/dns.mjs';
import type { View } from './routes';

const example: Inspection = {
  domain: 'example.org', status: 'ok', mx: ['10 mail.example.org.', '20 backup.example.org.'],
  ns: ['ns1.example.org.', 'ns2.example.org.'], spf: ['v=spf1 mx -all'], dmarc: ['v=DMARC1; p=none'],
  cname: [], mail: [], dns: [], cdn: [], errors: [],
};
export const sample = [example, { ...example, domain: 'example.net', mx: ['0 .'], spf: ['v=spf1 -all'], dmarc: [] }];
const empty = 'No matching record returned';
const unavailable = 'Unavailable';
type Field = 'mx' | 'ns' | 'spf' | 'dmarc';
function failed(r: Inspection, field: Field) {
  return r.status === 'error' || r.errors.some(error => error.startsWith(`${field}:`));
}
function nsKey(r: Inspection) {
  if (failed(r, 'ns') || r.status === 'nxdomain') return '';
  return [...new Set(r.ns.map(name => name.toLowerCase().replace(/\.$/, '')))].sort().join('\n');
}

export function sampleRows(view: View): string[][] {
  if (view === 'spf') return [['example.org', '3/10', '1', 'Below limit'], ['example.net', '10/10', '2', 'At limit']];
  if (view === 'dmarc') return [['example.org', 'p=none', 'mailto:reports@example.org', 'Monitor'], ['example.net', 'p=reject', 'Not listed', 'Enforcement requested']];
  if (view === 'dkim') return [['example.org', 'google', 'rsa', 'Key published'], ['example.org', 'selector1', '—', 'No key found'], ['example.net', 'resend', '—', 'Revoked']];
  if (view === 'caa') return [['example.org', 'issue ca.example\nissuewild — deny all', '1', '2', 'Enabled · authenticated'], ['example.net', 'No exact CAA', '0', '0', 'No DS observed']];
  if (view === 'agency' || view === 'headers') return rows(view, [{ ...example, mail: ['Google Workspace'], dns: ['Cloudflare'] }, sample[1]]);
  return rows(view, sample);
}

export function rows(view: Exclude<View, 'spf' | 'dmarc' | 'dkim' | 'caa'>, results: Inspection[]): string[][] {
  const groups = new Map<string, Inspection[]>();
  if (view === 'ns') {
    for (const result of results) {
      const key = nsKey(result);
      if (key) groups.set(key, [...(groups.get(key) ?? []), result]);
    }
  }
  const ordered = view === 'ns' ? [...Array.from(groups.values()).flat(), ...results.filter(r => !nsKey(r))] : results;
  return ordered.flatMap(r => {
    const { domain, status } = r;
    const label = { error: unavailable, nxdomain: 'Host not found', partial: 'Partial', ok: 'Checked' }[status];
    const note = (value: string) => status === 'partial' ? `Partial · ${value}` : value;
    function field(key: Field) {
      if (failed(r, key)) return unavailable;
      if (status === 'nxdomain') return '—';
      return r[key].join('\n') || empty;
    }
    if (view === 'agency' || view === 'headers') {
      function hint(key: 'mx' | 'ns' | 'cname', providers: string[]) {
        if (status === 'error' || r.errors.some(error => error.startsWith(`${key}:`))) return unavailable;
        return providers.join(', ') || 'Unknown';
      }
      return [[domain, hint('mx', r.mail), hint('ns', r.dns), hint('cname', r.cdn), label]];
    }
    if (view === 'all') return [[domain, field('mx'), field('ns'), field('spf'), field('dmarc'), label]];
    if (view === 'policy') {
      const multiple = r.spf.length > 1 || r.dmarc.length > 1;
      return [[domain, field('spf'), field('dmarc'), multiple ? note('Multiple records — review') : label]];
    }
    if (view === 'ns') {
      const key = nsKey(r);
      const count = groups.get(key)?.length;
      return [[domain, key || field('ns'), key ? r.dns.join(', ') || 'Unknown' : '—',
        count ? note(`${count} domain${count === 1 ? '' : 's'}`) : label]];
    }
    if (!r.mx.length || failed(r, 'mx') || status === 'nxdomain') return [[domain, '—', field('mx'), '—', label]];
    const hasRoot = r.mx.some(value => /\s\.$/.test(value));
    const state = !hasRoot ? label : note(r.mx.length === 1 && /^0\s+\.$/.test(r.mx[0]) ? 'Null MX' : 'Review');
    return [...r.mx].sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map(value => {
      const match = /^(\d+)\s+(.+)$/.exec(value);
      return [domain, match?.[1] ?? '—', match?.[2] ?? value, hasRoot ? '—' : r.mail.join(', ') || 'Unknown', match ? state : note('Review')];
    });
  });
}
