import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { endpoint, widgetPath } from '../src/embed/contract';
import { resolvePublicRoute } from '../src/normalizeRoutePath';
import { handleDns, type DnsEnv } from './dnsCheck';
import { handleAiAuditBrief, type AiAuditEnv } from './aiAuditBrief';
import { countCheckout, handleFunnel } from './funnel';
import { handleSiteEvent, type EventEnv } from './siteEvents';
import { serveWidget } from './widget';
export { DnsCheck } from './dnsCheck';

interface AnalyticsEngineDatasetLike {
  writeDataPoint(data?: { blobs?: string[]; doubles?: number[]; indexes?: string[] }): void;
}

interface Env extends EventEnv, DnsEnv, AiAuditEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SITE_FUNNEL?: AnalyticsEngineDatasetLike;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL?: { send(message: unknown): Promise<void> };
}

const noStore = { 'Cache-Control': 'private, no-store' };
const apiPrivateHeaders = { ...noStore, 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CREATE_EMAIL_LEADS_SQL = 'CREATE TABLE IF NOT EXISTS email_leads (id TEXT PRIMARY KEY, email TEXT NOT NULL, source_path TEXT, summary_json TEXT, marketing_opt_in INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)';

function writeFunnelPoint(
  env: Env,
  blobs: string[],
  doubles: number[] = [1],
  indexes?: string[],
): void {
  try {
    env.SITE_FUNNEL?.writeDataPoint({ blobs, doubles, ...(indexes ? { indexes } : {}) });
  } catch { /* Analytics Engine must never interfere with requests or tests. */ }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch
  ));
}

function buildCsvSummaryEmail(sourcePath: string, summary: Record<string, unknown> | null) {
  const hostCount = typeof summary?.hostCount === 'number' && Number.isFinite(summary.hostCount) ? Math.max(0, Math.round(summary.hostCount)) : 0;
  const vendorSignals = typeof summary?.vendorSignals === 'number' && Number.isFinite(summary.vendorSignals) ? Math.max(0, Math.round(summary.vendorSignals)) : 0;
  const spfWarnings = typeof summary?.spfWarnings === 'number' && Number.isFinite(summary.spfWarnings) ? Math.max(0, Math.round(summary.spfWarnings)) : 0;
  const topVendors = Array.isArray(summary?.topVendors)
    ? summary.topVendors.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 12)
    : [];
  const lines = [
    'Your BulkTechStack Tech Stack CSV Summary',
    '',
    `Source surface: https://bulktechstack.com${sourcePath}`,
  ];
  if (hostCount > 0) {
    lines.push(`Domains summarized: ${hostCount} unique host${hostCount === 1 ? '' : 's'}`);
    lines.push(`Detected DNS vendor signals: ${vendorSignals}`);
    lines.push(`SPF lookup warnings (>10 / caution): ${spfWarnings}`);
    if (topVendors.length > 0) lines.push(`Top detected technologies: ${topVendors.join(', ')}`);
  } else {
    lines.push('No live batch summary attached yet — open https://bulktechstack.com/csv-tech-stack-checker/ to enrich up to 10 unique domains free in your browser.');
  }
  lines.push(
    '',
    'Workflow checklist:',
    '1. Verify MX, TXT, SPF, DMARC, and CAA records locally via DoH before importing into CRM.',
    '2. Keep original Account IDs and duplicate rows intact with BulkTechStack CSV Studio rejoin.',
    '3. Need territory scale? 5 x 250 unique domains are available with the one-time $29 CSV Pack at https://bulktechstack.com/pricing/',
    '',
    'Privacy note: BulkTechStack never uploads your CRM CSV columns to our servers.',
  );
  const text = lines.join('\n');
  const html = `<div style="font-family:'IBM Plex Sans',system-ui,-apple-system,sans-serif;line-height:1.55;color:#111317;max-width:600px">${lines.map((line) => line ? `<p style="margin:0 0 10px">${escapeHtml(line)}</p>` : '').join('')}</div>`;
  return { subject: 'Your BulkTechStack Tech Stack CSV Summary', text, html };
}

export async function handleEmailReport(
  request: Request,
  env: Env,
  sendFetch: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { ...apiPrivateHeaders, Allow: 'POST' } });
  }
  const url = new URL(request.url);
  const reqOrigin = request.headers.get('origin');
  if (reqOrigin && reqOrigin !== url.origin) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: apiPrivateHeaders });
  }
  const raw = await request.text();
  if (raw.length > 16384) {
    return Response.json({ error: 'PAYLOAD_TOO_LARGE' }, { status: 413, headers: apiPrivateHeaders });
  }
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return Response.json({ error: 'INVALID_INPUT' }, { status: 400, headers: apiPrivateHeaders });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'INVALID_INPUT' }, { status: 400, headers: apiPrivateHeaders });
  }

  const rawPath = typeof body.sourcePath === 'string' ? body.sourcePath.trim()
    : typeof body.source_path === 'string' ? body.source_path.trim() : '/';
  const sourcePath = rawPath.startsWith('/') ? rawPath.slice(0, 120) : '/';

  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    writeFunnelPoint(env, ['email_report', 'honeypot', sourcePath], [0, 1], ['email_report']);
    return Response.json({ ok: true, emailed: false }, { status: 200, headers: apiPrivateHeaders });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    writeFunnelPoint(env, ['email_report', 'invalid_email', sourcePath], [0, 1], ['email_report']);
    return Response.json({ error: 'INVALID_EMAIL' }, { status: 400, headers: apiPrivateHeaders });
  }

  const marketingOptIn = body.marketingOptIn === true || body.marketing_opt_in === true ? 1 : 0;
  let summaryJson: string | null = null;
  if (body.summary !== undefined && body.summary !== null) {
    try {
      const encoded = typeof body.summary === 'string' ? body.summary : JSON.stringify(body.summary);
      summaryJson = encoded.slice(0, 4000);
    } catch {
      summaryJson = null;
    }
  }

  if (!env.DB || typeof env.DB.prepare !== 'function') {
    writeFunnelPoint(env, ['email_report', 'no_db', sourcePath], [marketingOptIn, 1], ['email_report']);
    return Response.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503, headers: apiPrivateHeaders });
  }

  const id = 'lead_' + crypto.randomUUID().replaceAll('-', '').slice(0, 16);
  const createdAt = new Date().toISOString();
  try {
    const createStmt = env.DB.prepare(CREATE_EMAIL_LEADS_SQL) as {
      run?: () => Promise<{ success?: boolean }>;
      bind: (...values: unknown[]) => { run: () => Promise<{ success?: boolean }> };
    };
    if (typeof createStmt.run === 'function') await createStmt.run();
    else await createStmt.bind().run();
    const insertStmt = env.DB.prepare(
      'INSERT INTO email_leads (id, email, source_path, summary_json, marketing_opt_in, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ) as unknown as {
      bind: (...values: unknown[]) => { run: () => Promise<{ success?: boolean }> };
    };
    await insertStmt.bind(id, email, sourcePath, summaryJson, marketingOptIn, createdAt).run();
  } catch {
    writeFunnelPoint(env, ['email_report', 'db_error', sourcePath], [marketingOptIn, 1], ['email_report']);
    return Response.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503, headers: apiPrivateHeaders });
  }

  let emailed = false;
  const summaryObj = body.summary && typeof body.summary === 'object' && !Array.isArray(body.summary)
    ? (body.summary as Record<string, unknown>)
    : null;
  const message = buildCsvSummaryEmail(sourcePath, summaryObj);
  const from = typeof env.EMAIL_FROM === 'string' && env.EMAIL_FROM.trim()
    ? env.EMAIL_FROM.trim()
    : 'BulkTechStack <reports@bulktechstack.com>';

  if (typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim()) {
    try {
      const res = await sendFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [email], subject: message.subject, text: message.text, html: message.html }),
        signal: AbortSignal.timeout(8000),
      });
      emailed = res.ok;
    } catch { /* Lead is already safely stored in D1. */ }
  } else if (typeof env.EMAIL?.send === 'function') {
    try {
      await env.EMAIL.send({ from, to: email, subject: message.subject, text: message.text, html: message.html });
      emailed = true;
    } catch { /* Lead is already safely stored in D1. */ }
  }

  writeFunnelPoint(env, ['email_report', emailed ? 'emailed' : 'stored', sourcePath], [marketingOptIn, 1], ['email_report']);
  return Response.json({ ok: true, id, stored: true, emailed }, { status: 200, headers: apiPrivateHeaders });
}
const publicFiles = new Set(['/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt', '/pricing.md', '/favicon.svg', '/clarity-consent.js', '/brand/logo.svg']);
const publicPress = /^\/press\/[a-z0-9-]+\.png$/;
const fingerprinted = /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css)$/;

function canShare(request: Request, url: URL, headers: Headers): boolean {
  if (url.search || request.headers.has('Cookie') || request.headers.has('Authorization') ||
      headers.has('Set-Cookie')) return false;
  // Only compression may vary on a public build artifact. Never loosen an
  // origin restriction, including one addressed only to a CDN.
  const vary = headers.get('Vary');
  if (vary && vary.trim().toLowerCase() !== 'accept-encoding') return false;
  return !['Cache-Control', 'CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control']
    .some(name => /\b(private|no-store)\b/i.test(headers.get(name) ?? ''));
}

async function serveStatic(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...noStore, Allow: 'GET, HEAD' } });
  }

  const { pathname } = url;
  if (pathname === widgetPath.slice(0, -1)) {
    return new Response(null, {
      status: 308, headers: { ...noStore, Location: widgetPath + url.search },
    });
  }
  const directory = pathname.replace(/\/index\.html$/, '/');
  const route = resolvePublicRoute(directory);
  // Only actual build directories have an index.html, not legacy aliases.
  const page = route.path !== '/404' && (directory === pathname || directory === route.path);
  if (page && route.path !== pathname) {
    return new Response(null, {
      status: 308, headers: { ...noStore, Location: route.path + url.search + route.hash },
    });
  }

  // Keep Assets' HTML redirects (including /404.html → /404 → 200) out of
  // the document router. Static files still resolve through the build manifest.
  const file = /\.[^/]+$/.test(pathname) && !/\.html?$/i.test(pathname);
  let asset = page || file ? await env.ASSETS.fetch(request) : null;
  if (page && asset?.status === 404) {
    // A missing build artifact is a temporary outage, not a deleted canonical URL.
    return new Response(null, { status: 503, headers: { ...noStore, 'Retry-After': '60' } });
  }

  // A validator matching the 404 document can turn a file miss into a 304.
  // Read the clean error page without forwarding query, cookies or validators.
  let status = asset?.status ?? 404;
  const html = /^text\/html\b/i.test(asset?.headers.get('Content-Type') ?? '');
  if (!asset || (!page && (asset.headers.has('Location') || (html && (status === 200 || status === 304))))) {
    asset = await env.ASSETS.fetch(new Request(new URL('/404', url), { method: request.method }));
    status = 404;
  }
  const headers = new Headers(asset.headers);
  if ((pathname === '/llms.txt' || pathname === '/llms-full.txt') && status === 200) {
    headers.set('Content-Type', 'text/plain; charset=utf-8');
  } else if (pathname === '/pricing.md' && status === 200) {
    headers.set('Content-Type', 'text/markdown; charset=utf-8');
  }
  headers.set('Cache-Control', noStore['Cache-Control']);
  headers.delete('Cloudflare-CDN-Cache-Control');
  headers.delete('CDN-Cache-Control');
  if (status === 404) {
    headers.set('X-Robots-Tag', 'noindex, follow');
    headers.set('X-Frame-Options', 'DENY');
    headers.delete('ETag');
    headers.delete('Last-Modified');
  } else if ((status === 200 || status === 304) && canShare(request, url, asset.headers)) {
    if (fingerprinted.test(pathname)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (publicPress.test(pathname) || pathname === '/brand/logo.svg') {
      headers.set('Content-Type', pathname.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'image/png');
      headers.set('Cache-Control', 'public, max-age=86400');
      headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=86400');
    } else if ((page && html) || publicFiles.has(pathname)) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=300');
    }
  }
  return new Response(request.method === 'HEAD' ? null : asset.body, { status, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(task: Promise<void>): void }): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith('/metrics/')) return googleGateway(request);
    if (/^\/api\/pay\/[^/]+\/*$/.test(pathname)) {
      return payment(request, env, (ref: string, issued303: boolean) => {
        ctx?.waitUntil(countCheckout(request, env, ref, issued303));
      });
    }
    if (pathname === '/_funnel') {
      const res = await handleFunnel(request, env);
      writeFunnelPoint(env, ['funnel', String(res.status), pathname], [1], ['funnel']);
      return res;
    }
    if (pathname === endpoint) {
      const res = await handleDns(request, env);
      writeFunnelPoint(env, ['dns_widget', String(res.status), pathname], [1], ['dns_widget']);
      return res;
    }
    if (pathname === widgetPath) return serveWidget(request, env.ASSETS);
    if (pathname === '/api/ai-audit-brief') return handleAiAuditBrief(request, env);
    if (pathname === '/api/email-report') return handleEmailReport(request, env);
    if (pathname === '/api/_site/events') {
      if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...noStore, Allow: 'POST' } });
      }
      const res = await handleSiteEvent(request, env);
      writeFunnelPoint(env, ['site_event', String(res.status), pathname], [1], ['site_event']);
      return res;
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return Response.json({ error: 'NOT_FOUND' }, { status: 404, headers: { ...noStore, 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex' } });
    }
    if (request.method === 'GET' && (pathname === '/' || pathname === '/csv-tech-stack-checker/')) {
      writeFunnelPoint(env, ['tool_page', '200', pathname], [1], ['tool_page']);
    }
    return serveStatic(request, env, url);
  },
};
