import { bulkPages, views, type View } from './routes';
import { sampleRows } from './rows';

const links = (keys: View[]) => keys.map(key => `<a href="${bulkPages[key].path}">${bulkPages[key].title}</a>`).join(' · ');
export const bulkLinks = links(views);
const source = 'https://github.com/HLong93/bulktechstack/tree/main';
const content = {
  mx: {
    description: 'Check mail routing for up to 10 domains. Compare MX priorities and spot domains that explicitly decline mail.',
    action: 'Check MX records', headers: ['Domain', 'Priority', 'Exchange', 'Mail provider hint', 'Status'],
    detail: 'Before a mail migration, compare the lowest priority numbers first. Tied exchanges share preference. A lone 0 . explicitly declines mail (Null MX). Review a dot mixed with other targets. An empty answer is not a Null MX. Provider hints summarize the domain, not each exchange.',
    next: '<a href="/dns/google-workspace/">Google Workspace MX</a> · <a href="/dns/microsoft-365/">Microsoft 365 MX</a>',
  },
  policy: {
    description: 'See published SPF and DMARC records side by side before reviewing a domain list.',
    action: 'Check SPF and DMARC', headers: ['Domain', 'SPF TXT', 'DMARC TXT', 'Review'],
    detail: 'Compare SPF at each exact hostname with DMARC at _dmarc.&lt;hostname&gt;. Review multiple matching records before changing a sender configuration. This lookup does not evaluate inherited policy, syntax, alignment or deliverability.',
    next: '<a href="/dns-stack-decoder/">Inspect one domain in DNS Stack Decoder</a> · ' + links(['dkim']),
  },
  dmarc: {
    description: 'Compare DMARC policies and aggregate report destinations for up to 10 domains. See which clients request enforcement and where reports go.',
    action: 'Check DMARC policies', headers: ['Domain', 'Policy', 'Aggregate reports (rua)', 'Review'],
    detail: 'This preview reads the exact _dmarc record. It does not check inherited policy, mailbox access, external reporting authorization or message alignment. Unavailable means the lookup failed, not that a policy is missing.',
    next: links(['spf', 'dkim', 'policy', 'agency']),
  },
  spf: {
    description: 'Trace nested SPF includes across up to 10 domains. Compare include depth with the RFC 7208 limit of 10 DNS-querying terms before adding a sender.',
    action: 'Trace SPF lookups', headers: ['Domain', 'DNS terms', 'Include depth', 'Budget review'],
    detail: 'This is a potential lookup budget, not a sender-IP test. The trace stops at the eleventh term. Depth shows the most nested includes reached, not the number of DNS packets. A dash means the trace could not be completed.',
    next: links(['dmarc', 'dkim', 'policy', 'agency']),
  },
  dkim: {
    description: 'Check seven common DKIM selectors across up to 10 sending domains. Find published keys, revoked keys and records that need review before a mail migration.',
    action: 'Check DKIM selectors', headers: ['Sending domain', 'Selector', 'Key type', 'TXT evidence'],
    detail: 'Each row represents one selector, not a verdict on the domain. No key found means this name returned no matching TXT record. Unavailable means the query failed. Neither proves the sender has DKIM turned off.',
    next: links(['dmarc', 'spf', 'agency']),
  },
  caa: {
    description: 'Compare certificate issuer rules and DNSSEC evidence for up to 10 zone apexes before a renewal or DNS migration.',
    action: 'Check CAA and DNSSEC', headers: ['Zone apex', 'Exact CAA rules', 'DS count', 'DNSKEY count', 'DNSSEC evidence'],
    detail: 'Enter zone apexes, not website URLs. Only records at the exact name are shown. No exact CAA is not permission to issue: check aliases and parent labels for inherited restrictions. Unavailable means the lookup failed.',
    next: links(['ns', 'headers', 'agency']),
  },
  headers: {
    description: 'Audit HTTPS redirects, HSTS and Content Security Policy across client websites. Track each response separately from your DNS and CSV inventory.',
    action: 'Preview DNS providers', headers: ['Domain', 'Mail hint', 'DNS hint', 'CDN hint', 'DNS status'],
    detail: 'This preview checks DNS only. A CDN hint does not establish which headers reached a browser. Neither this preview nor CSV Studio tests redirects, HSTS or CSP.',
    next: links(['caa', 'agency', 'ns']),
  },
  agency: {
    description: 'Preview email, DNS and CDN provider hints for 10 client domains. Then enrich a Web Agency or RevOps account list and join the CSV back to your CRM.',
    action: 'Preview client domains', headers: ['Domain', 'Mail hint', 'DNS hint', 'CDN hint', 'Status'],
    detail: 'Paste domains only, not contact details or CSV rows. MX, NS and CNAME targets can suggest a provider, but they cannot confirm an active subscription, a CMS or a buying decision. Unknown means no provider matched. Retry unavailable results before updating a client record.',
    next: links(['mx', 'ns', 'dmarc', 'spf']),
  },
  ns: {
    description: 'Compare nameserver sets across up to 10 domains before and after a DNS migration.',
    action: 'Check nameservers', headers: ['Domain', 'Nameservers', 'DNS provider hint', 'Status'],
    detail: 'Compare each group with the full set assigned to your new zone. Counts include only identical sets, ignoring order, case and trailing dots. Empty or unavailable sets are ungrouped. NS records do not prove CDN use, registrar identity or global propagation.',
    next: '<a href="/dns/cloudflare/">Cloudflare</a> · <a href="/dns/route-53/">Route 53</a> · <a href="/dns/digitalocean/">DigitalOcean</a>',
  },
  all: {
    description: 'Inspect one Chrome tab or check a file with Node.js. Compare both workflows with a 10-domain browser preview.',
    action: 'Preview DNS records', headers: ['Domain', 'MX', 'NS', 'SPF', 'DMARC', 'Status'],
    detail: 'Use the browser preview to compare evidence before choosing a workflow. Partial means at least one of the five lookups failed, including the CNAME check not shown here. Unavailable does not mean a record is absent.',
    next: links(['mx', 'policy', 'ns']),
  },
};
const workflows = `<div class="workflows"><section><h2>Check a file with Node.js</h2>
<p>The free <a href="${source}/packages/cli">open-source CLI</a> runs on Node.js 22+ with zero runtime dependencies. Use 1–250 unique hosts per TXT or CSV file. Other business columns are omitted. No CSV Pack is required.</p>
<p>From the repository root run <code>cd packages/cli</code>. Save this as <code>domains.csv</code>:</p><pre>domain\nexample.org</pre>
<p>Choose JSON or write a separate CSV:</p><pre>node cli.mjs domains.csv --format json\nnode cli.mjs domains.csv &gt; results.csv</pre></section>
<section><h2>Inspect a Chrome tab</h2><p>Build the <a href="${source}/extensions/chrome-bulktechstack">Chrome DNS Inspector</a> from the repository root with Python 3.9+:</p>
<pre>python extensions/chrome-bulktechstack/build.py</pre>
<ol><li>Open <code>chrome://extensions</code> and enable Developer mode.</li><li>Choose <strong>Load unpacked</strong> and select <code>extensions/chrome-bulktechstack/dist/</code>.</li><li>On a regular web page, open the extension and click <strong>Check DNS</strong>.</li></ol><p>Only the current hostname goes to Google Public DNS, not the full URL.</p></section></div>`;

const checklist = `<fieldset data-checklist><legend>Manual checklist · one website at a time</legend>
<p>Use the Network panel with Preserve log on. Keep the status, final URL and response headers in a working copy of your client list. Tick a step when you have recorded the result, even if it failed.</p>
<label><input type="checkbox"> 1. Trace the HTTP → HTTPS redirect</label>
<p>Check the apex and www host separately. Record each status and Location through to the expected HTTPS page. A browser’s internal HSTS upgrade does not prove the server redirects HTTP. Flag loops and any return to HTTP.</p>
<label><input type="checkbox"> 2. Read HSTS on the HTTPS response</label>
<p>Copy <code>Strict-Transport-Security</code> and its max-age in seconds. Zero clears the host’s policy. Note includeSubDomains and confirm coverage with the owner before extending it to other hosts.</p>
<label><input type="checkbox"> 3. Separate enforced CSP from reporting</label>
<p>On the final HTML document, record <code>Content-Security-Policy</code> and its script-src or default-src. <code>Content-Security-Policy-Report-Only</code> reports violations without blocking them. Repeat on login and app pages where policies may differ.</p>
<output aria-live="polite"></output></fieldset>
<h2>Match observations to client accounts</h2><p>Keep one row per URL with account ID, timestamp, redirect chain, HSTS, CSP mode and owner. For example, a 301 followed by a 200 with report-only CSP needs a CSP review, not a redirect fix.</p>
<p><a href="/csv-tech-stack-checker/">Check up to 10 unique domains free in CSV Studio</a>. Join provider hints by account ID. Keep the header evidence in your own columns.</p>
<h2>Preview DNS provider hints only</h2>`;

const notes: Partial<Record<View, string>> = {
  dkim: `<h2>Which selector does your sender use?</h2>
<p>Read <code>d=</code> and <code>s=</code> in the DKIM-Signature of a recent message. For <code>d=example.org; s=google</code>, the name is <code>google._domainkey.example.org</code>. Enter the signing domain here, not the recipient’s domain.</p>
<p>Common defaults: Google Workspace (google), Microsoft 365 (selector1 and selector2), Mailchimp (k1), SendGrid (s1 and s2) and Resend (resend). These names are not unique to a provider. Custom selectors need a separate lookup.</p>
<p>An empty <code>p=</code> revokes a key. Multiple records or malformed tags need review with the sender. A published key is a TXT observation, not a signature verification or evidence that a selector is active. Confirm the message result in Authentication-Results.</p>`,
  caa: `<div class="workflows"><section><h2>Can the renewal use this issuer?</h2>
<p>Compare <code>issue</code> with the planned certificate authority. For wildcard names, use <code>issuewild</code> if present; otherwise use issue. A lone semicolon denies all issuers for that rule, but another applicable record can still permit one. Check parameters and any flagged records before renewal. <code>iodef</code> is a reporting destination, not an issuer.</p></section>
<section><h2>Is the delegation authenticated?</h2>
<p>Enabled requires both a parent DS and a zone DNSKEY with Google Public DNS’s authenticated data (AD) flag on both answers. No DS observed is not proof that an individual subdomain is unsigned. A DS without a key, a validation failure or an unauthenticated response needs review with the DNS operator. This tool does not validate the chain independently.</p></section></div>`,
  dmarc: `<h2>Who reviews the reports?</h2>
<p>Start with <code>p=none</code> rows. The domain asks for monitoring, not filtering. If <code>rua</code> is missing, ask the client how they track legitimate senders. If it lists a former agency, confirm who controls that mailbox before the handoff.</p>
<p><code>p=quarantine</code> asks receivers to treat failing mail as suspicious. <code>p=reject</code> asks them to refuse it. Receivers make the final decision. Check legitimate mail streams before recommending a stricter policy.</p>`,
  spf: `<h2>How one include can cost three terms</h2>
<p>Suppose your record says <code>v=spf1 include:_spf.example.org -all</code> and the provider publishes <code>v=spf1 a mx -all</code>. If neither mechanism matches, the path costs three terms: one include, one a and one mx. Include depth is just one.</p>
<p>Under <a href="https://www.rfc-editor.org/rfc/rfc7208#section-4.6.4">RFC 7208 §4.6.4</a>, include, a, mx, ptr, exists and a redirect when followed count toward ten. IP literals and all do not. Reaching an eleventh term causes PermError, but an earlier match can stop evaluation. Confirm the sending IP and return-path domain before removing a vendor.</p>
<p>This preview follows literal include and redirect targets. It does not expand macros, validate all syntax or test void lookups. A low count is not a delivery guarantee.</p>`,
  agency: `<h2>Return results to the right account</h2>
<div class="workflows"><section><h3>1. Keep the client ID</h3><p>Export a working copy with a stable ID and a domain column. Keep IDs as text to preserve leading zeros. Two accounts may share a website:</p><pre>account_id,domain\n0017,example.org\n0042,example.org</pre></section>
<section><h3>2. Enrich a copy</h3><p>Open <a href="/csv-tech-stack-checker/">CSV Studio</a>, import the file and select the domain column. Run the check and export the enriched rows. The browser preview above is separate and does not transfer your list.</p>
<h3>3. Verify before import</h3><p>Match by account_id, not domain. In this example both IDs should survive. Compare row counts, map hints to new CRM fields and leave verified values untouched. Test one account before importing the rest.</p></section></div>`,
};

const escapeAttr = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const ogImage = 'https://bulktechstack.com/press/bulktechstack-decoder.png';

export function renderBulk(view: View, script: string) {
  const { title, path } = bulkPages[view];
  const { description, action, headers, detail, next } = content[view];
  const origin = 'https://bulktechstack.com';
  const url = origin + path;
  const fullTitle = `${title} | BulkTechStack`;
  const escapedTitle = escapeAttr(fullTitle);
  const escapedDescription = escapeAttr(description);
  const crumbs = [['BulkTechStack', '/'], ['DNS Stack Decoder', '/dns-stack-decoder/'], [title, path]];
  const schema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + url })) };
  const requests = view === 'spf' ? 'The check requests SPF TXT records for each host and its include and redirect targets.'
    : view === 'dmarc' ? 'The check requests only _dmarc TXT records. No reports are sent.'
    : view === 'dkim' ? 'Each domain sends seven selector TXT queries. No email or message content is needed.'
    : view === 'caa' ? 'Each domain sends CAA, DS and DNSKEY queries.'
    : 'Each check requests MX, NS, CNAME, SPF and DMARC records.';
  const fixture = sampleRows(view).map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title><meta name="description" content="${escapedDescription}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${escapedTitle}"><meta property="og:description" content="${escapedDescription}"><meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapedTitle}"><meta name="twitter:description" content="${escapedDescription}"><meta name="twitter:image" content="${ogImage}">
<script type="application/ld+json">${JSON.stringify(schema)}</script><style>
*{box-sizing:border-box}body{margin:auto;max-width:1080px;padding:clamp(16px,4vw,40px);background:#fafbfc;color:#171b21;font:1rem/1.6 'IBM Plex Sans',system-ui,sans-serif;overflow-wrap:anywhere}
p{max-width:68ch}a,output{color:#096574}a{display:inline-flex;align-items:center;min-height:44px}h1,h2{font:600 1.35rem/1.15 'IBM Plex Sans Condensed',system-ui,sans-serif}h1{font-size:clamp(2rem,5vw,3rem);margin-bottom:12px}
.workflows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:24px}section{min-width:0}form,footer{border-block:1px solid #cbd2d7;margin:24px 0;padding:20px 0}
textarea,pre,code,td{font:1rem/1.55 'IBM Plex Mono',monospace;white-space:pre-wrap;font-variant-numeric:tabular-nums}textarea{display:block;width:100%;min-height:152px;padding:12px;margin:8px 0;border:1px solid #68747c}
button{font:inherit;min-height:44px;padding:8px 14px;background:#171b21;color:white;border:0;cursor:pointer;margin:4px 0}button+button,th,pre{background:#e6ebee;color:#171b21}button:disabled{background:#515c63;cursor:wait}output{display:block}
fieldset{min-width:0;margin:24px 0;border:1px solid #cbd2d7;padding:16px;background:white}legend{font-weight:600}fieldset label{display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer}fieldset input{flex:none;width:20px;height:20px;accent-color:#096574}fieldset p{margin:4px 0 16px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;background:white}caption,label{font-weight:600}th,td,caption,pre{padding:12px;text-align:left}td,th{min-width:9rem;border-bottom:1px solid #cbd2d7;vertical-align:top}td{font-size:.9rem}a:hover{text-decoration-thickness:2px}:focus-visible{outline:3px solid #096574;outline-offset:3px}.skip:not(:focus){position:absolute;clip-path:inset(100%)}
</style></head><body><a class="skip" href="#main">Skip to content</a><nav><a href="/">BulkTechStack</a> / <a href="/dns-stack-decoder/">DNS Stack Decoder</a></nav>
<main id="main"><h1>${title}</h1><p>${description}</p>${view === 'all' ? workflows : view === 'headers' ? checklist : ''}
<form data-view="${view}" hidden><label for="hosts">One public hostname per line</label> · Up to 10 unique domains
<textarea id="hosts" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="privacy" placeholder="example.org&#10;example.net"></textarea>
<p id="privacy">Only check domains you’re authorized to use. Google Public DNS receives the hostnames and your IP address. ${requests}</p>
<button type="submit">${action}</button> <button type="button">Load sample</button><output aria-live="polite"></output></form>
<noscript>Enable JavaScript to run a browser check. The example below uses local sample data.</noscript>
<div class="scroll" tabindex="0" role="region" aria-label="DNS results"><table><caption>Sample results · illustrative only</caption><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${fixture}</tbody></table></div>
<p>${detail}</p>${notes[view] ?? ''}<footer><a href="/csv-tech-stack-checker/">Keep account IDs with ${['dkim', 'caa', 'headers'].includes(view) ? 'a separate provider inventory' : 'your results'} → CSV Studio</a><br><a href="/pricing/#csv-pack">CSV Pack — $29 once · 5 batches of up to 250 unique domains each</a></footer>
<h2>Related checks</h2>${next}</main><script>${script}</script></body></html>`;
}
