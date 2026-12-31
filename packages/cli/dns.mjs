// Shared by the CLI and the packaged MV3 popup. No Node or Chrome APIs here.
export function normalize(input) {
  const invalid = new Error('Expected a public hostname, not a URL, IP or local name.')
  const value = input.trim().replace(/\.$/, '')
  if (!/^[\p{L}\p{M}\p{N}.-]+$/u.test(value)) throw invalid
  let host
  try { host = new URL(`https://${value}`).hostname } catch { throw invalid }
  const labels = host.split('.')
  if (host.length > 253 || labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /\.(?:\d+|local|localhost|internal|lan|home|corp|intranet|onion|arpa|invalid|test|example)$/.test(host)) throw invalid
  return host
}

const questions = { mx: ['MX', 15], ns: ['NS', 2], cname: ['CNAME', 5], spf: ['TXT', 16], dmarc: ['TXT', 16] }
const providers = {
  mail: { 'google.com': 'Google Workspace', 'googlemail.com': 'Google Workspace', 'mail.protection.outlook.com': 'Microsoft 365', 'zoho.com': 'Zoho Mail', 'protonmail.ch': 'Proton Mail', 'messagingengine.com': 'Fastmail' },
  dns: { 'cloudflare.com': 'Cloudflare', 'googledomains.com': 'Google Cloud DNS', 'azure-dns.com': 'Azure DNS', 'domaincontrol.com': 'GoDaddy' },
  cdn: { 'cloudfront.net': 'Amazon CloudFront', 'fastly.net': 'Fastly', 'cdn.cloudflare.net': 'Cloudflare', 'azureedge.net': 'Azure CDN', 'akamaiedge.net': 'Akamai', 'edgesuite.net': 'Akamai', 'vercel-dns.com': 'Vercel' },
}

function identify(records, table) {
  const names = records.map(value => value.toLowerCase().replace(/^\d+\s+/, '').replace(/\.$/, ''))
  const matches = Object.entries(table).filter(([suffix]) => names.some(name => name === suffix || name.endsWith('.' + suffix)))
  return [...new Set(matches.map(([, vendor]) => vendor))]
}

// Opt-in browser checks only. Do not expand the CLI/extension's five-question inspect().
const security = { dkim: ['TXT', 16], caa: ['CAA', 257], ds: ['DS', 43], dnskey: ['DNSKEY', 48] }
export function querySecurity(name, field, request = fetch) {
  if (!Object.hasOwn(security, field)) throw new Error('Expected a security field.')
  return query(name, field, request)
}

async function query(domain, field, request) {
  const [type, code] = questions[field] ?? security[field]
  const name = field === 'dmarc' ? `_dmarc.${domain}` : domain
  const url = new URL('https://dns.google/resolve')
  if (name.length > 253) return { field, values: [], error: `${field}:NAME_TOO_LONG` }
  url.search = new URLSearchParams({ name, type }).toString()
  if (field === 'ds' || field === 'dnskey') url.searchParams.set('do', '1')
  const failure = reason => ({ field, values: [], error: `${field}:${reason}` })
  try {
    const response = await request(url, {
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return failure(`HTTP_${response.status}`)
    const body = await response.json()
    if (!Number.isInteger(body?.Status) || body.TC || (body.Answer !== undefined && !Array.isArray(body.Answer))) return failure('INVALID_RESPONSE')
    if (body.Status === 3) return { field, values: [], missing: true }
    if (body.Status !== 0) return failure(`DNS_${body.Status}`)
    // TXT may be reached through a provider CNAME. Never credit an alias target's zone to the input apex.
    const exact = field === 'caa' || field === 'ds' || field === 'dnskey'
    let values = (body.Answer ?? []).filter(item => item?.type === code &&
      (!exact || item.name?.toLowerCase().replace(/\.$/, '') === name)).map(item => item.data)
    if (values.some(value => typeof value !== 'string')) return failure('INVALID_RESPONSE')
    if (type === 'TXT') {
      const version = field === 'spf' ? /^v=spf1(?:\s|$)/i : /^v=DMARC1\s*;/i
      values = values.map(value => value.replace(/^"|"$/g, '').replace(/"\s*"/g, ''))
      if (field !== 'dkim') values = values.filter(value => version.test(value))
    }
    return { field, values: [...new Set(values)].sort(), authenticated: body.AD === true }
  } catch (error) {
    if (error.name === 'TimeoutError') return failure('TIMEOUT')
    return failure(error.name === 'SyntaxError' ? 'INVALID_RESPONSE' : 'NETWORK')
  }
}

// Policy previews need only TXT, including service labels such as _spf.
export function queryPolicy(domain, field, request = fetch) {
  if (field !== 'spf' && field !== 'dmarc') throw new Error('Expected a policy field.')
  return query(domain, field, request)
}

export async function inspect(input, request = fetch) {
  const domain = normalize(input)
  const results = await Promise.all(Object.keys(questions).map(field => query(domain, field, request)))
  const records = Object.fromEntries(results.map(({ field, values }) => [field, values]))
  const errors = results.filter(item => item.error).map(item => item.error)
  const missing = results.filter(item => item.field !== 'dmarc').every(item => item.missing)
  const status = errors.length === results.length ? 'error' : errors.length ? 'partial' : missing ? 'nxdomain' : 'ok'
  return { domain, status, ...records, mail: identify(records.mx, providers.mail), dns: identify(records.ns, providers.dns), cdn: identify(records.cname, providers.cdn), errors }
}
