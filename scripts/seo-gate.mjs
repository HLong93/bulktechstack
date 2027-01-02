// Run after npm run build. No client JS, production requests, remote bindings or payments.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { JSDOM } from 'jsdom';
import robotsParser from 'robots-parser';
import { unstable_dev } from 'wrangler';

const origin = 'https://bulktechstack.com';
const guide = '/vs-builtwith/';
const bulk = ['/bulk-mx-lookup/', '/bulk-spf-dmarc-checker/', '/bulk-nameserver-lookup/', '/cli-and-extension/',
  '/bulk-dmarc-checker/', '/bulk-spf-lookup/', '/agency-tech-stack-audit/',
  '/bulk-dkim-checker/', '/bulk-caa-dnssec-checker/', '/bulk-security-headers-guide/'];
// Independent of the app allowlist: removing both a route and its sitemap entry must fail.
const required = [
  '/', '/es/', '/de/', '/fr/', '/ja/', '/pt/',
  ...bulk,
  '/dns/google-workspace/', '/dns/microsoft-365/', '/dns/cloudflare/', '/dns/route-53/', '/dns/digitalocean/',
  '/dns-stack-decoder/', '/csv-tech-stack-checker/', '/csv-batch-capacity-planner/', '/compare/', '/builtwith-vs-wappalyzer/', guide, '/mxtoolbox-alternative/',
  '/wappalyzer-alternative/', '/vs-runsonwhat/', '/pricing/', '/about/', '/methodology/', '/contact/',
  '/help/', '/for-outbound-sdrs/', '/invoice/', '/privacy/', '/terms/', '/refunds/', '/cookies/',
];
const aliases = {
  '/csv-studio/': '/csv-tech-stack-checker/', '/alternatives/': '/compare/',
  '/builtwith-alternative/': '/vs-builtwith/',
  '/vs-wappalyzer/': '/wappalyzer-alternative/', '/runsonwhat-alternative/': '/vs-runsonwhat/',
  '/support/': '/contact/', '/security/': '/privacy/',
  '/refund/': '/refunds/', '/vendors/': '/#signals',
};
const allowedNonSitemapLinks = new Set(['/api/pay/account', '/embed/dns-check/']);
const bots = ['OAI-SearchBot', 'PerplexityBot'];
const text = node => node?.textContent.trim().replace(/\s+/g, ' ') ?? '';
const noIndex = /\b(?:noindex|none)\b/i;

function getPages(xml) {
  const { document } = new JSDOM(xml, { contentType: 'application/xml' }).window;
  assert.equal(document.documentElement.localName, 'urlset');
  assert.equal(document.documentElement.namespaceURI, 'http://www.sitemaps.org/schemas/sitemap/0.9');
  const pages = new Set();
  for (const entry of document.documentElement.children) {
    assert.equal(entry.localName, 'url');
    const loc = entry.querySelectorAll(':scope > loc');
    assert.equal(loc.length, 1, 'Each sitemap entry needs one loc');
    const url = text(loc[0]);
    const path = new URL(url).pathname;
    assert.equal(url, origin + path, `Noncanonical sitemap URL: ${url}`);
    assert.match(path, /^\/(?:[a-z0-9-]+\/)*$/, `Expected slash-terminated path: ${path}`);
    assert(!pages.has(path), `Duplicate sitemap entry: ${path}`);
    pages.add(path);
    const lastmodNodes = entry.querySelectorAll(':scope > lastmod');
    assert.equal(lastmodNodes.length, 1, `Each sitemap entry needs one lastmod: ${path}`);
    const lastmod = text(lastmodNodes[0]);
    assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, `Invalid lastmod format on ${path}: ${lastmod}`);
    const parsedDate = new Date(`${lastmod}T00:00:00Z`);
    assert(!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === lastmod, `Invalid lastmod date on ${path}: ${lastmod}`);
    assert(lastmod <= new Date().toISOString().slice(0, 10), `Future lastmod date on ${path}: ${lastmod}`);
  }
  for (const path of required) assert(pages.has(path), `Missing sitemap entry: ${path}`);
  return pages;
}

const infoAndLegalPages = new Set([
  '/about/', '/contact/', '/privacy/', '/terms/', '/refunds/', '/cookies/', '/invoice/',
]);
const ogImages = new Set();

function checkSchemas(document, path, h1) {
  const schemas = [];
  for (const node of document.querySelectorAll('script[type="application/ld+json" i]')) {
    const data = JSON.parse(node.textContent);
    const items = Array.isArray(data) ? data : [data];
    assert(items.length, 'Empty JSON-LD');
    for (const item of items) {
      assert.match(item?.['@context'] ?? '', /^https?:\/\/schema\.org\/?$/);
      const graph = item['@graph'] ?? [item];
      assert(Array.isArray(graph) && graph.length, 'Empty JSON-LD graph');
      for (const entity of graph) {
        assert(entity?.['@type']?.length, 'Missing schema type');
        assert.doesNotMatch(JSON.stringify(entity), /"(?:aggregateRating|ratingValue|reviewRating)":/i);
        schemas.push(entity);
      }
    }
  }
  assert(schemas.length >= 1, `Missing JSON-LD schema on ${path}`);
  if (infoAndLegalPages.has(path)) {
    assert(schemas.some(s => s['@type'] === 'WebPage'), `Expected WebPage schema on ${path}`);
    assert(!schemas.some(s => s['@type'] === 'SoftwareApplication' || s['@type'] === 'WebApplication'), `Unexpected app schema on ${path}`);
  }
  if (path === '/csv-tech-stack-checker/') {
    const app = schemas.find(s => s['@type'] === 'WebApplication');
    assert(app, 'Missing WebApplication schema on /csv-tech-stack-checker/');
    const offers = Array.isArray(app.offers) ? app.offers : [app.offers];
    const prices = new Set(offers.filter(o => o?.priceCurrency === 'USD').map(o => String(o.price)));
    assert(prices.has('0') && prices.has('29'), 'CSV checker WebApplication offers must include 0 and 29 USD');
  }
  if (path === '/builtwith-vs-wappalyzer/') {
    const one = type => {
      const entries = schemas.filter(s => s['@type'] === type);
      assert.equal(entries.length, 1, `Expected one ${type} on /builtwith-vs-wappalyzer/`);
      return entries[0];
    };
    const article = one('Article');
    assert.equal(article.headline, h1);
    assert.equal(article.mainEntityOfPage, origin + '/builtwith-vs-wappalyzer/');
    assert(article.author?.name && article.description, 'Incomplete Article schema on /builtwith-vs-wappalyzer/');
    const breadcrumb = one('BreadcrumbList');
    assert.equal(breadcrumb.itemListElement?.length, 3, 'Expected 3-step BreadcrumbList on /builtwith-vs-wappalyzer/');
    assert.equal(breadcrumb.itemListElement[2]?.item, origin + '/builtwith-vs-wappalyzer/');
    const faqs = [...document.querySelectorAll('main details')].map(details => {
      const name = text(details.querySelector('summary'));
      const answer = text(details.querySelector('p'));
      assert(name && answer, 'Missing visible FAQ text on /builtwith-vs-wappalyzer/');
      return { '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: answer } };
    });
    assert.equal(faqs.length, 6);
    assert.equal(new Set(faqs.map(q => q.name)).size, 6, 'Duplicate FAQ question on /builtwith-vs-wappalyzer/');
    assert.deepEqual(one('FAQPage').mainEntity, faqs, 'FAQ schema must match displayed answers on /builtwith-vs-wappalyzer/');
    assert(document.querySelector('article a[href="/csv-tech-stack-checker/"]'), 'Missing CSV Studio CTA on /builtwith-vs-wappalyzer/');
    assert.match(text(document.querySelector('article a[href="/pricing/#csv-pack"]')), /\$29/);
    return;
  }
  if (path === '/mxtoolbox-alternative/') {
    const one = type => {
      const entries = schemas.filter(s => s['@type'] === type);
      assert.equal(entries.length, 1, `Expected one ${type} on /mxtoolbox-alternative/`);
      return entries[0];
    };
    const article = one('Article');
    assert.equal(article.headline, h1);
    assert.equal(article.mainEntityOfPage, origin + '/mxtoolbox-alternative/');
    const faqs = [...document.querySelectorAll('main details')].map(details => {
      const name = text(details.querySelector('summary'));
      const answer = text(details.querySelector('p'));
      assert(name && answer, 'Missing visible FAQ text on /mxtoolbox-alternative/');
      return { '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: answer } };
    });
    assert.equal(faqs.length, 4);
    assert.deepEqual(one('FAQPage').mainEntity, faqs, 'FAQ schema must match displayed answers on /mxtoolbox-alternative/');
    assert(document.querySelector('article a[href="/bulk-spf-dmarc-checker/"]'), 'Missing bulk SPF/DMARC CTA');
    assert.match(text(document.querySelector('article a[href="/pricing/#csv-pack"]')), /\$29/);
    return;
  }
  if (path !== guide) return;
  const one = type => {
    const entries = schemas.filter(s => s['@type'] === type);
    assert.equal(entries.length, 1, `Expected one ${type}`);
    return entries[0];
  };
  const article = one('Article');
  assert.equal(article.headline, h1);
  assert.equal(article.mainEntityOfPage, origin + guide);
  assert(article.author?.name && article.description, 'Incomplete article');
  const faqs = [...document.querySelectorAll('main details')].map(details => {
    const name = text(details.querySelector('summary'));
    const answer = text(details.querySelector('p'));
    assert(name && answer, 'Missing visible FAQ text');
    return { '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: answer } };
  });
  assert.equal(faqs.length, 6);
  assert.equal(new Set(faqs.map(q => q.name)).size, 6, 'Duplicate question');
  assert.deepEqual(one('FAQPage').mainEntity, faqs, 'FAQ schema must match the displayed answers');
  assert(document.querySelector('article a[href="/csv-tech-stack-checker/"]'), 'Missing CSV checker CTA');
  assert.match(text(document.querySelector('article a[href="/pricing/#csv-pack"]')), /\$29/);
}

const headings = new Map();
function checkPage(html, path, pages) {
  // JSDOM does not execute page scripts or load subresources by default.
  const { document } = new JSDOM(html, { url: origin + path }).window;
  const single = selector => {
    const nodes = document.querySelectorAll(selector);
    assert.equal(nodes.length, 1, `Expected one ${selector}`);
    return nodes[0];
  };
  const title = text(single('head title'));
  const description = single('head meta[name="description" i]').content.trim();
  assert(title.length >= 15 && title.length <= 75, `Title length ${title.length}`);
  assert(description.length >= 50 && description.length <= 180, `Description length ${description.length}`);
  assert.match(document.documentElement.getAttribute('data-shipsite-version-id') ?? '', /^ver_[a-zA-Z0-9_-]+$/, `Missing site_version_id on ${path}`);
  if (path === '/de/') {
    assert.doesNotMatch(html, /fonts\.(?:googleapis|gstatic)\.com/i, 'HLO-548: /de/ must not load external Google Fonts');
  }
  const canonical = single('link[rel~="canonical" i]');
  assert(document.head.contains(canonical) && !document.querySelector('base'), 'Invalid canonical context');
  assert.equal(canonical.getAttribute('href'), origin + path);
  for (const prop of ['og:title', 'og:description', 'og:type', 'og:url', 'og:image']) {
    const tag = single(`head meta[property="${prop}" i]`);
    const content = tag.content.trim();
    assert(content.length > 0, `Empty ${prop}`);
    if (prop === 'og:url') assert.equal(content, origin + path, `og:url mismatch on ${path}`);
    if (prop === 'og:image') {
      assert(content.startsWith(origin + '/'), `Expected same-origin og:image on ${path}: ${content}`);
      ogImages.add(new URL(content).pathname);
    }
  }
  for (const meta of document.querySelectorAll('meta[name]')) {
    if (/^(robots|googlebot|bingbot)$/i.test(meta.name)) assert.doesNotMatch(meta.content, noIndex);
  }
  const main = single('main');
  const heading = single('h1');
  const h1 = text(heading);
  assert(main.contains(heading) && /[\p{L}\p{N}]/u.test(h1), 'Missing source H1 text');
  assert.doesNotMatch(h1, /^(game name|placeholder|untitled|todo|tbd|page title|404|not found)\b|\{.*\}/i);
  assert(!heading.closest('[hidden],[aria-hidden="true" i],[role="presentation"],[role="none"],noscript'), 'Hidden H1');
  for (let el = heading; el; el = el.parentElement) {
    assert(el.style.display !== 'none' && el.style.visibility !== 'hidden', 'Hidden H1');
  }
  const key = h1.normalize('NFKC').toLowerCase();
  assert(!headings.has(key), `H1 also used by ${headings.get(key)}`);
  headings.set(key, path);
  checkSchemas(document, path, h1);
  const targets = new Set();
  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.href);
    if (url.hostname === 'bulktechstack.com') {
      if (!url.search && pages.has(url.pathname)) targets.add(url.pathname);
      assert(url.origin === origin && (pages.has(url.pathname) || allowedNonSitemapLinks.has(url.pathname)), `Unexpected internal link: ${link.href}`);
    }
  }
  if (path === '/pricing/') assert(main.querySelector('#csv-pack'), 'Missing CSV Pack target');
  main.querySelectorAll('script,style,nav,aside,footer,noscript,[hidden]').forEach(node => node.remove());
  assert(text(main).replace(/\s/g, '').length >= 160, 'Thin source copy');
  if (path === guide) assert.match(text(main), /\$29 once.*No monthly fee/i);
  return targets;
}

async function run(port) {
  const base = `http://127.0.0.1:${port}`;
  async function get(path, status = 200, agent = 'SEO-gate') {
    const url = new URL(path, base);
    assert.equal(url.origin, base, 'Only local requests are allowed');
    const response = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': agent, DNT: '1', Accept: 'text/html,*/*;q=0.8', 'Sec-Fetch-Mode': 'navigate' },
    });
    assert.equal(response.status, status, `${path}: expected ${status}, got ${response.status}`);
    if (status === 200 && !path.startsWith('/api/')) {
      assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', noIndex, path);
    }
    return response;
  }
  async function read(path, type, agent) {
    const response = await get(path, 200, agent);
    assert.match(response.headers.get('content-type') ?? '', type, `Wrong content type: ${path}`);
    return response.text();
  }
  const pages = getPages(await read('/sitemap.xml', /^(application|text)\/xml\b/i));
  const plain = /^text\/plain\b/i;
  const robots = robotsParser(origin + '/robots.txt', await read('/robots.txt', plain));
  assert.deepEqual(robots.getSitemaps(), [origin + '/sitemap.xml']);
  const llms = await read('/llms.txt', /^text\/plain;\s*charset=utf-8$/i);
  assert.match(llms, /^# BulkTechStack\s+>/);
  assert.match(llms, /\$29.*one-time/);
  const links = [...llms.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map(m => m[1]);
  for (const url of links) assert(pages.has(new URL(url).pathname) && url === origin + new URL(url).pathname, url);
  for (const p of ['/', '/csv-tech-stack-checker/', '/pricing/', '/builtwith-vs-wappalyzer/', guide, '/privacy/', ...bulk]) assert(links.includes(origin + p), `Missing llms.txt link: ${p}`);
  for (const bot of bots) {
    for (const p of [...pages, '/llms.txt', '/sitemap.xml']) assert(robots.isAllowed(origin + p, bot), `${bot} blocked: ${p}`);
    for (const p of ['/api/pay/plan', '/exports/', '/?scan=example.com', '/?x=1&csv=test']) {
      assert.equal(robots.isAllowed(origin + p, bot), false, `${bot}: expected exclusion for ${p}`);
    }
    assert.equal(await read('/llms.txt', plain, bot), llms);
    assert.match(await read(guide, /^text\/html\b/i, bot), /<h1\b/i);
  }
  const indexNowKey = '4e8a1c6d9b2f5a73c0e4d8b1f6a39c52';
  const indexKey = await read(`/${indexNowKey}.txt`, plain);
  assert.equal(indexKey.trim(), indexNowKey, 'Active IndexNow key file mismatch');
  const graph = new Map();
  for (const path of pages) {
    try { graph.set(path, checkPage(await read(path, /^text\/html\b/i), path, pages)); }
    catch (error) { throw new Error(`${path}: ${error.message}`, { cause: error }); }
  }
  assert(ogImages.size > 0, 'Expected at least one og:image');
  for (const imgPath of ogImages) {
    const res = await get(imgPath, 200);
    assert.match(res.headers.get('content-type') ?? '', /^image\/(png|jpeg|webp)\b/i, `Wrong og:image content-type: ${imgPath}`);
  }
  const reachable = new Set(['/']);
  for (let hop = 0; hop < 2; hop++) {
    for (const path of [...reachable]) for (const target of graph.get(path)) reachable.add(target);
  }
  assert.deepEqual([...pages].filter(path => !reachable.has(path)), [], 'Beyond two static hops from home');
  const inbound = new Map([...pages].map(p => [p, new Set()]));
  for (const [sourcePath, targets] of graph.entries()) {
    for (const target of targets) {
      if (target !== sourcePath && inbound.has(target)) inbound.get(target).add(sourcePath);
    }
  }
  const dkimInbound = inbound.get('/bulk-dkim-checker/')?.size ?? 0;
  assert(dkimInbound >= 2, `Expected /bulk-dkim-checker/ static inbound links >= 2, got ${dkimInbound}`);
  const bvwInbound = inbound.get('/builtwith-vs-wappalyzer/')?.size ?? 0;
  assert(bvwInbound >= 3, `Expected /builtwith-vs-wappalyzer/ static inbound links >= 3, got ${bvwInbound}`);
  const singleInbound = [...inbound.entries()].filter(([, srcs]) => srcs.size < 2).map(([p, srcs]) => `${p} (${srcs.size})`);
  assert.deepEqual(singleInbound, [], `Single-inbound sitemap pages found: ${singleInbound.join(', ')}`);
  const miss = `/seo-gate-${randomUUID()}`;
  for (const path of [miss, miss + '/', miss + '/nested', '/vs-builtwith/unknown/', '/404', miss + '.js', '/indexnow-key.txt']) {
    const response = await get(path, 404);
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/i, path);
    assert.doesNotMatch(await response.text(), /rel="canonical"|id="root"/i, 'SPA fallback on a miss');
  }
  for (const [alias, target] of Object.entries(aliases)) {
    for (const path of [alias, alias.slice(0, -1)]) {
      const response = await get(path + '?source=test', 308);
      const dest = new URL(target, base);
      dest.search = '?source=test';
      assert.equal(response.headers.get('location'), dest.pathname + dest.search + dest.hash, path);
      assert(pages.has(dest.pathname));
    }
  }
  // Promoted legacy paths now own their canonical URLs; Worker redirects slashless forms with 308.
  for (const promotedPath of [guide, '/methodology/']) {
    const promoted = await get(promotedPath.slice(0, -1) + '?source=test', 308);
    assert.equal(promoted.headers.get('location'), promotedPath + '?source=test');
  }
  for (const [path, status] of Object.entries({
    '/api/_site/events': 405, '/api/pay/plan': 200, '/api/pay/status': 200,
    '/api/pay/checkout': 405, '/api/pay/use': 405, '/api/pay/webhook': 405,
    '/api/pay/no-such-route': 404, '/api/unknown': 404, '/metrics/unknown': 404,
  })) {
    const response = await get(path, status);
    const cache = response.headers.get('cache-control') ?? '';
    assert.match(cache, /\bno-store\b/i, path);
    assert.doesNotMatch(cache, /\bpublic\b|(?:s-)?max-age\s*=\s*[1-9]/i, path);
    if (status === 200) assert.equal((await response.json()).plan, 'free', path);
  }
  console.log(`SEO gate passed: ${pages.size} source pages, ${Object.keys(aliases).length} aliases + promoted ${guide}, Article + 6 FAQs, sitemap, AI search, 404s and API guards.`);
}

process.env.WRANGLER_SEND_METRICS = 'false';
const worker = await unstable_dev('worker/index.ts', {
  config: 'wrangler.toml', local: true, ip: '127.0.0.1', port: 0, inspectorPort: 0,
  persist: false, logLevel: 'warn',
  experimental: { forceLocal: true, watch: false, disableDevRegistry: true, disableExperimentalWarning: true },
});
try {
  await run(worker.port);
} finally {
  await worker.stop();
}
