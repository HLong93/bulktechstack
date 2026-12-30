import { canonicalUrl, PAGE_DESCRIPTIONS } from './pageMeta';

export const heading = 'Decode a domain’s email stack';
export const intro = 'Read MX routes, SPF senders, DMARC policy and TXT verification clues. Trace every finding to the record behind it.';
export const faq = [
  ['Which DNS records does the decoder check?', 'It checks MX and TXT at the registrable domain and TXT at _dmarc. SPF is a policy inside TXT, not a fourth query. The decoder does not follow SPF includes or scan other subdomains.'],
  ['What does an SPF record tell me?', 'For example, v=spf1 include:_spf.salesforce.com -all references Salesforce’s sending policy and requests a fail for unmatched senders. It does not show how many messages were sent or whether they arrived.'],
  ['Can DNS prove which tools a company uses?', 'No. An MX record identifies a receiving route. A verification token may be old, and a CDN marker does not establish how traffic is routed. DNS cannot confirm a subscription, mailbox or full tech stack.'],
  ['Where does my input go?', 'Your browser extracts the registrable domain locally. Only the DNS names go to Google Public DNS or Cloudflare when you submit. The decoder does not visit the URL, check the mailbox or save the report.'],
];
export const schema = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'SoftwareApplication', name: 'DNS Stack Decoder', url: canonicalUrl('/dns-stack-decoder/'),
      description: PAGE_DESCRIPTIONS['/dns-stack-decoder/'], applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Web browser', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    { '@type': 'FAQPage', mainEntity: faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) },
  ],
}).replaceAll('<', '\\u003c');
