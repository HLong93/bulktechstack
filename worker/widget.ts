import { endpoint, widgetPath } from '../src/embed/contract';

async function hash(source: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(bytes)))}'`;
}

export async function serveWidget(request: Request, assets: { fetch(request: Request): Promise<Response> }) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  // Read only the bundled static asset, never the request's cookies, query or conditional headers.
  const response = await assets.fetch(new Request(new URL(widgetPath, request.url)));
  const html = (await response.text()).replace(/\r\n?/g, '\n');
  const script = /<script>([\s\S]+?)<\/script>/.exec(html)?.[1];
  const style = /<style>([\s\S]+?)<\/style>/.exec(html)?.[1];
  if (response.status !== 200 || !script || !style || !html.includes('id="dns-widget"')) {
    return new Response('Widget unavailable', { status: 503, headers: { 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store' } });
  }
  // Whitelist headers rather than appending another frame-ancestors to the site-wide DENY.
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), clipboard-read=(), clipboard-write=()',
    'Content-Security-Policy': [
      "default-src 'none'", 'frame-ancestors *', 'sandbox allow-scripts',
      `script-src ${await hash(script)}`, `style-src ${await hash(style)}`,
      `connect-src ${new URL(endpoint, request.url).href}`, "base-uri 'none'", "form-action 'none'",
    ].join('; '),
  });
  return new Response(request.method === 'HEAD' ? null : html, { headers });
}
