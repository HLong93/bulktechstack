import { installGuides, providers, type Provider } from './routes';

const guides = {
  'google-workspace': {
    example: 'MX 1 smtp.google.com.',
    summary: 'Check Google Workspace mail routing against the single smtp.google.com target and older ASPMX records.',
    detail: 'Older setups can still use aspmx.l.google.com with ALT1 through ALT4 backups. A working legacy set does not need replacing just because it differs from the single-target example.',
    caution: 'An include for _spf.google.com authorizes outgoing mail. It does not establish where incoming messages go. If Microsoft also appears, compare priorities: lower numbers are tried first.',
    source: 'https://support.google.com/a/answer/16004259?hl=en',
  },
  'microsoft-365': {
    example: 'MX 0 example-com.mail.protection.outlook.com.',
    summary: 'Check whether an inbound MX target points to Microsoft 365 mail protection rather than a Google or third-party gateway.',
    detail: 'Look for one domain-specific label before mail.protection.outlook.com. The label in the example is illustrative. Compare the full exchange with the value assigned in your admin center.',
    caution: 'An MS verification token or an Outlook autodiscover alias is not an MX record. A filtering gateway can accept mail first and relay it to Microsoft, so an unknown result cannot rule out Exchange Online.',
    source: 'https://learn.microsoft.com/en-us/microsoft-365/enterprise/external-domain-name-system-records?view=o365-worldwide',
  },
  cloudflare: {
    example: 'NS ada.ns.cloudflare.com.\nNS bob.ns.cloudflare.com.',
    summary: 'Identify standard Cloudflare nameservers and distinguish DNS delegation from CDN use or a pending zone transfer.',
    detail: 'Compare both assigned names with the delegation at your registrar. A pair shown only in a new Cloudflare dashboard is not proof that the parent zone has switched.',
    caution: 'A CDN alias ending in cloudflare.net is not delegation. Custom nameservers can hide the standard suffix, while secondary DNS can legitimately mix providers.',
    source: 'https://developers.cloudflare.com/dns/nameservers/',
  },
  'route-53': {
    example: 'NS ns-2048.awsdns-64.com.\nNS ns-2049.awsdns-65.net.\nNS ns-2050.awsdns-66.org.\nNS ns-2051.awsdns-67.co.uk.',
    summary: 'Check Amazon Route 53 nameservers and spot a stale delegation after recreating a public hosted zone.',
    detail: 'Compare all four names, including the numeric labels, with the intended public hosted zone. Two zones for the same domain can have different sets. Both sets can match this pattern even when only the old zone receives traffic.',
    caution: 'A CloudFront hostname or an AWS load balancer identifies an endpoint, not the DNS host. Private hosted zones do not establish public delegation.',
    source: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/SOA-NSrecords.html',
  },
  digitalocean: {
    example: 'NS ns1.digitalocean.com.\nNS ns2.digitalocean.com.\nNS ns3.digitalocean.com.',
    summary: 'Compare DigitalOcean NS records with the standard three nameservers and check for a partial registrar cutover.',
    detail: 'Check ns1, ns2 and ns3 individually. A single match identifies one target only. Before retiring the old zone, compare the parent delegation with all three names and allow cached answers to expire.',
    caution: 'A Droplet IP in an A record does not identify the DNS provider. Delegation of a subdomain to DigitalOcean also says nothing about who serves the parent zone.',
    source: 'https://docs.digitalocean.com/products/networking/dns/getting-started/dns-registrars/',
  },
};

export const guideLinks = Object.entries(providers).map(([key, name]) => `<a href="/dns/${key}/">${name}</a>`).join(' · ');

const escapeAttr = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const ogImage = 'https://bulktechstack.com/press/bulktechstack-decoder.png';

export function renderGuide(key: Provider, script: string) {
  const { example, summary, detail, caution, source } = guides[key];
  const type = example.startsWith('MX') ? 'MX record' : 'nameserver';
  const title = `${providers[key]} ${type} checker`;
  const fullTitle = `${title} | BulkTechStack`;
  const escapedTitle = escapeAttr(fullTitle);
  const escapedSummary = escapeAttr(summary);
  const url = `https://bulktechstack.com/dns/${key}/`;
  const schema = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: summary, url, inLanguage: 'en', citation: source };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title><meta name="description" content="${escapedSummary}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${escapedTitle}"><meta property="og:description" content="${escapedSummary}"><meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapedTitle}"><meta name="twitter:description" content="${escapedSummary}"><meta name="twitter:image" content="${ogImage}">
<script type="application/ld+json">${JSON.stringify(schema)}</script><style>
*{box-sizing:border-box}body{margin:auto;padding:24px;max-width:880px;background:#fafbfc;color:#171b21;font:1rem/1.6 'IBM Plex Sans',system-ui,sans-serif}p{max-width:68ch}a{color:#096574;display:inline-flex;align-items:center;min-height:44px}h1,h2{font-family:'IBM Plex Sans Condensed',system-ui,sans-serif;font-weight:600;line-height:1.15}h1{font-size:clamp(2rem,5vw,3rem);margin-bottom:12px}h2{font-size:1.35rem}form,footer{border-block:1px solid #cbd2d7;padding-block:20px;margin-block:24px}pre,textarea,output{font:1rem/1.6 'IBM Plex Mono',monospace;white-space:pre-wrap;overflow-wrap:anywhere}textarea{display:block;width:100%;min-height:152px;padding:12px;margin:8px 0;border:1px solid #68747c}button,.cta{font:inherit;min-height:44px;padding:8px 14px;background:#171b21;color:white;border:0;cursor:pointer;margin:4px 0}button+button{background:#e6ebee;color:#171b21}output{display:block;color:#096574;margin-top:12px}:focus-visible{outline:3px solid #096574;outline-offset:3px}
</style></head><body><nav><a href="/">BulkTechStack</a> / <a href="/dns-stack-decoder/">DNS Stack Decoder</a></nav><main>
<h1>${title}</h1><p>${summary}</p><h2>Example records</h2><pre>${example}</pre>
<form data-vendor="${key}"><label for="records">Paste ${example.slice(0,2)} records for one domain you own or are authorized to check. Use one line per record, as above.</label>
<textarea id="records" maxlength="8192" spellcheck="false" autocomplete="off" required></textarea>
<button>Check records</button> <button type="button" data-example>Use example</button><output aria-live="polite"></output>
<small>Runs in this tab. No DNS requests, uploads or saved records. Only the displayed record type and format are checked.</small><noscript> Enable JavaScript to check records.</noscript></form>
<h2>How to read a match</h2><p>${detail}</p><h2>What can mislead you?</h2><p>${caution}</p>
<a href="${source}">${providers[key]} documentation</a> · Checked 1 January 2027
<h2>Check a domain list separately</h2><p>CSV Studio accepts up to 10 unique domains per free batch. The $29 one-time pack covers five batches of up to 250 unique domains each. Pasted records stay here.</p><a class="cta" href="/csv-tech-stack-checker/">Open CSV Studio</a></main>
<footer>${guideLinks}<p>Installation guides: ${Object.entries(installGuides).map(([name, url]) => `<a href="${url}">${name}</a>`).join(' · ')}</p></footer><script>${script}</script></body></html>`;
}
