import { querySecurity } from '../../packages/cli/dns.mjs';

const selectors = ['google', 'selector1', 'selector2', 'k1', 's1', 's2', 'resend'];
type Answer = Awaited<ReturnType<typeof querySecurity>>;

function keyEvidence(answer: Answer): string[] {
  if (answer.error) return ['—', 'Unavailable'];
  const records = answer.values.filter(value => /(?:^|;)\s*(?:v\s*=\s*DKIM1\s*(?:;|$)|p\s*=)/i.test(value));
  if (!records.length) return ['—', 'No key found'];
  if (records.length > 1) return ['—', 'Multiple records'];
  const review = ['—', 'Review tags'];
  const tags = new Map<string, string>();
  for (const part of records[0].trim().replace(/;$/, '').split(';')) {
    const match = /^\s*([a-zA-Z][\w]*)\s*=\s*(.*?)\s*$/.exec(part);
    if (!match || tags.has(match[1])) return review;
    const [, name, value] = match;
    if (name === 'v' && (tags.size || value !== 'DKIM1')) return review;
    tags.set(name, value);
  }
  const algorithm = tags.get('k') ?? 'rsa';
  const key = tags.get('p')?.replace(/\s/g, '');
  if (key === '') return ['—', 'Revoked'];
  if (!key || !/^[A-Za-z0-9+/]+={0,2}$/.test(key) || !['rsa', 'ed25519'].includes(algorithm)) return review;
  return [algorithm, 'Key published'];
}

export async function dkimRows(domain: string) {
  return Promise.all(selectors.map(async selector => {
    const answer = await querySecurity(`${selector}._domainkey.${domain}`, 'dkim');
    return [domain, selector, ...keyEvidence(answer)];
  }));
}

// Some resolvers serialize type 257 as RFC 3597 generic RDATA: flags, tag length, tag, value.
function caaText(value: string) {
  const wire = /^\\#\s+(\d+)\s+([\da-f\s]+)$/i.exec(value);
  if (!wire) return value;
  const hex = wire[2].replace(/\s/g, '');
  if (hex.length !== Number(wire[1]) * 2 || hex.length < 6) return value;
  const bytes = Uint8Array.from(hex.match(/../g)!, octet => parseInt(octet, 16));
  const end = 2 + bytes[1];
  if (end > bytes.length || bytes.subarray(2).some(byte => byte < 32 || byte > 126)) return value;
  const decoder = new TextDecoder();
  return `${bytes[0]} ${decoder.decode(bytes.subarray(2, end))} "${decoder.decode(bytes.subarray(end))}"`;
}

function caaRule(value: string) {
  const match = /^0\s+(issuewild|issue|iodef)\s+(?:"([^"]*)"|([^"\s]+))$/i.exec(caaText(value.trim()));
  if (!match) return `Review: ${value}`;
  const tag = match[1].toLowerCase();
  const rule = (match[2] ?? match[3]).trim();
  return tag !== 'iodef' && rule === ';' ? `${tag} — deny all` : `${tag} ${rule}`;
}

function dnssec(ds: Answer, key: Answer) {
  if (ds.error || key.error) return 'Unavailable';
  if (key.missing) return 'Host not found';
  if (!ds.values.length) return 'No DS observed';
  if (!key.values.length) return 'DS without DNSKEY';
  return ds.authenticated && key.authenticated ? 'Enabled · authenticated' : 'Not authenticated';
}

export async function caaRow(domain: string) {
  const [caa, ds, key] = await Promise.all([
    querySecurity(domain, 'caa'), querySecurity(domain, 'ds'), querySecurity(domain, 'dnskey'),
  ]);
  const count = (answer: Answer) => answer.error ? '—' : String(answer.values.length);
  const rules = caa.error ? 'Unavailable' : caa.missing ? 'Host not found' : caa.values.map(caaRule).join('\n') || 'No exact CAA';
  return [domain, rules, count(ds), count(key), dnssec(ds, key)];
}
