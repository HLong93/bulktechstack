import { bulkPages, views, type View } from './routes';
import { rows, sample } from './rows';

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
    next: '<a href="/dns-stack-decoder/">Inspect one domain in DNS Stack Decoder</a>',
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

export function renderBulk(view: View, script: string) {
  const { title, path } = bulkPages[view];
  const { description, action, headers, detail, next } = content[view];
  const origin = 'https://bulktechstack.com';
  const crumbs = [['BulkTechStack', '/'], ['DNS Stack Decoder', '/dns-stack-decoder/'], [title, path]];
  const schema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + url })) };
  const fixture = rows(view, sample).map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | BulkTechStack</title><meta name="description" content="${description}"><link rel="canonical" href="${origin + path}">
<script type="application/ld+json">${JSON.stringify(schema)}</script><style>
*{box-sizing:border-box}body{margin:auto;max-width:1080px;padding:clamp(16px,4vw,40px);background:#fafbfc;color:#171b21;font:1rem/1.6 'IBM Plex Sans',system-ui,sans-serif;overflow-wrap:anywhere}
p{max-width:68ch}a,output{color:#096574}a{display:inline-flex;align-items:center;min-height:44px}h1,h2{font:600 1.35rem/1.15 'IBM Plex Sans Condensed',system-ui,sans-serif}h1{font-size:clamp(2rem,5vw,3rem);margin-bottom:12px}
.workflows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:24px}section{min-width:0}form,footer{border-block:1px solid #cbd2d7;margin:24px 0;padding:20px 0}
textarea,pre,code,td{font:1rem/1.55 'IBM Plex Mono',monospace;white-space:pre-wrap;font-variant-numeric:tabular-nums}textarea{display:block;width:100%;min-height:152px;padding:12px;margin:8px 0;border:1px solid #68747c}
button{font:inherit;min-height:44px;padding:8px 14px;background:#171b21;color:white;border:0;cursor:pointer;margin:4px 0}button+button,th,pre{background:#e6ebee;color:#171b21}button:disabled{background:#515c63;cursor:wait}output{display:block}
.scroll{overflow:auto}table{border-collapse:collapse;width:100%;background:white}caption,label{font-weight:600}th,td,caption,pre{padding:12px;text-align:left}td,th{min-width:9rem;border-bottom:1px solid #cbd2d7;vertical-align:top}td{font-size:.9rem}a:hover{text-decoration-thickness:2px}:focus-visible{outline:3px solid #096574;outline-offset:3px}.skip:not(:focus){position:absolute;clip-path:inset(100%)}
</style></head><body><a class="skip" href="#main">Skip to content</a><nav><a href="/">BulkTechStack</a> / <a href="/dns-stack-decoder/">DNS Stack Decoder</a></nav>
<main id="main"><h1>${title}</h1><p>${description}</p>${view === 'all' ? workflows : ''}
<form data-view="${view}" hidden><label for="hosts">One public hostname per line</label> · Up to 10 unique domains
<textarea id="hosts" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="privacy" placeholder="example.org&#10;example.net"></textarea>
<p id="privacy">Only check domains you’re authorized to use. Google Public DNS receives the hostnames and your IP address. Each check requests MX, NS, CNAME, SPF and DMARC records.</p>
<button type="submit">${action}</button> <button type="button">Load sample</button><output aria-live="polite"></output></form>
<noscript>Enable JavaScript to run a browser check. The example below uses local sample data.</noscript>
<div class="scroll" tabindex="0" role="region" aria-label="DNS results"><table><caption>Sample results · illustrative only</caption><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${fixture}</tbody></table></div>
<p>${detail}</p><footer><a href="/csv-tech-stack-checker/">Keep account IDs with your results → CSV Studio</a><br><a href="/pricing/#csv-pack">CSV Pack — $29 once · 5 batches of up to 250 unique domains each</a></footer>
<h2>Related checks</h2>${next}</main><script>${script}</script></body></html>`;
}
