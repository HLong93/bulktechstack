'use client';
import {useState} from 'react';
import {Section} from '../Layout';
const sample='Account ID,Domain\r\nA21,stripe.com\r\nB31,stripe.com\r\nC42,stripe.com';
export function PricingSampleBand(){
 const [notice,set]=useState('');
 return <Section id="sample" title="One domain, three account rows" lead="Upload the sample, select Domain and run “Check my domains”. Compare the exported Account IDs: one host check returns three rows in order with the same UTC timestamp. DNS matches can change.">
 <div className="bts-code-card wave-panel"><strong>accounts-sample.csv</strong><pre>{sample}</pre><div className="wave-actions">
 <button className="ss-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(sample);set('Copied to clipboard.')}catch{set('Select the CSV above and copy it manually.')}}}>Copy CSV</button>
 <a className="ss-secondary" download="accounts-sample.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(sample)}>Download sample CSV</a>
 <a className="ss-primary" href="/csv-tech-stack-checker/#tool">Open CSV checker →</a></div><span role="status">{notice}</span></div></Section>
}
export function SignalBuyerMatrix(){return <Section id="records" title="Which team should you ask?" lead="Start with the team that manages the record. Confirm current use before treating a match as a buying signal.">
<div className="ss-scroll"><table className="wave-matrix"><thead><tr>{['Record','What it suggests','Ask first','Example evidence'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{[
 ['TXT (Verify)','SaaS & AI workspace ownership','IT / Security / AI Ops','anthropic-domain-verification='],
 ['MX','Inbound mail routing','Messaging / IT','aspmx.l.google.com'],
 ['TXT (SPF)','Authorized mail senders','Email Ops','include:_spf.google.com'],
 ['_dmarc','Mail authentication policy','Security','v=DMARC1; p=reject'],
 ['NS','DNS hosting','Infrastructure','ns.cloudflare.com'],
 ['CNAME','Service routing','Engineering','cname.vercel-dns.com']
].map(([record,meaning,team,value])=><tr key={record}><th scope="row"><span className="wave-tag">{record}</span></th><td>{meaning}</td><td>{team}</td><td><code>{value}</code></td></tr>)}</tbody></table></div></Section>}
export function OutboundHandoffShowcase(){return <Section id="outreach" title="Keep evidence in the CRM, not in the email">
<div className="wave-pair"><article className="wave-panel"><h3>CRM research field</h3><p>OpenAI domain verification · TXT</p><time dateTime="2026-12-26T04:32:05Z">Checked Dec 26, 2026 (UTC example)</time><p>Ask IT about rollout plans. Active seats and spend are unknown.</p></article>
<article className="wave-panel"><h3>Draft outbound email</h3><p className="wave-line">Subject: <strong>Quick question on AI tool rollouts</strong></p><p>Hi Alex, who coordinates AI tool rollouts across your teams?<br/>Would a short checklist for reviewing access help?</p></article></div></Section>}
export function HomePricingSnapshot(){return <Section id="pricing" title="How many domains do you need to check?"><div className="wave-trio">{[['Free','$0','10 domains per preview'],['CSV Pack','$29 once','Up to 1,000 total domains'],['Pro','$49/mo','5,000 scans per month']].map(([name,price,detail])=><article className="wave-panel" key={name}><h3>{name}</h3><strong className="wave-rate">{price}</strong><p>{detail}</p></article>)}</div><p>Agency: $99/mo · 20,000 scans per month + 1 API key. Paid plans coming soon. Checkout is paused. <a href="/pricing/">Compare all plans →</a></p></Section>}
export function BentoBand(){return <Section id="preview" className="bts-obsidian-band" title="From CRM rows to DNS evidence">
<div className="wave-bento"><article className="wave-panel"><h3>CRM rejoin</h3><p>3 accounts → 1 DoH query → 3 rows exported</p>
{['A21','B31','C42'].map((id,i)=><div key={id} className="wave-tele"><b>{id}</b><span>stripe.com</span><span>{i?'Dup → 1x':'Original'}</span><time>Same UTC</time></div>)}<small>Example for one record type. All three IDs retain their original order.</small></article>
<article className="wave-panel"><h3>Browser-local DoH failover</h3><p>Example resolver path</p>{[['LOCAL','CSV columns','Private'],['01','dns.google/resolve','200 OK'],['02','cloudflare-dns.com/dns-query','Fallback']].map(([n,path,status])=><div className="wave-tele" key={n}><b>{n}</b><span>{path}</span><span>{status}</span></div>)}<small>Only domain names leave your device for lookup.</small></article>
<details className="wave-panel wave-wide"><summary><h3>68 vendors + 2 email auth = 70 checks</h3></summary><div className="wave-catalog">{[[0,1],[2],[3],[4]].map(group=><div key={group[0]}>{group.map(i=><div key={i}><h4>{catalog[i].title} · {catalog[i].names.length}</h4><div className="wave-names">{catalog[i].names.map(name=><span key={name}>{name}</span>)}</div></div>)}</div>)} </div><div className="wave-tele"><b>+2 Email Auth Policies</b><span>SPF · DMARC</span></div></details></div></Section>}
export function WorkflowEvidenceSplit(){return <Section id="evidence" title="Read a sample match"><div className="wave-pair"><ol className="wave-steps">{['Check the record type. TXT can carry a domain verification challenge.','Read the prefix. OpenAI asked for proof of domain control.','Keep the timestamp. The token may outlast a trial or a rollout.'].map((s,i)=><li key={i}>{s}</li>)}</ol>
<article className="wave-panel bts-anatomy-card"><h3>Packet anatomy · real TXT match</h3><p>Checked Dec 26, 2026 (UTC example) · dns.google</p><code><b>① TXT</b> “<b>② openai-domain-verification</b>=<b>③ dv-9tiBE20•••</b>”</code><p>Masked token · configuration, not proof of active use.</p></article></div></Section>}

const catalog=[
  {
    "title": "AI & LLMs",
    "names": [
      "Anthropic",
      "Cursor",
      "OpenAI",
      "Perplexity"
    ]
  },
  {
    "title": "CRM & GTM",
    "names": [
      "Drift",
      "HubSpot",
      "Intercom",
      "Mixpanel",
      "Pardot",
      "Salesforce",
      "Segment",
      "Stripe",
      "Zendesk"
    ]
  },
  {
    "title": "Security & Auth",
    "names": [
      "1Password",
      "Auth0",
      "Duo Security",
      "HackerOne",
      "Jamf",
      "Mimecast",
      "Okta",
      "OneTrust",
      "Proofpoint",
      "Wiz"
    ]
  },
  {
    "title": "Cloud & Dev",
    "names": [
      "AWS CloudFront",
      "AWS Route 53",
      "Cloudflare",
      "Datadog",
      "Fastly",
      "GitHub",
      "Google site verification",
      "LaunchDarkly",
      "Linear",
      "Netlify",
      "Postman",
      "Sentry",
      "Shopify",
      "Snowflake",
      "Squarespace",
      "Vercel",
      "WP Engine",
      "Webflow",
      "Wix",
      "WordPress",
      "Zapier"
    ]
  },
  {
    "title": "Workspace & Mail",
    "names": [
      "Adobe",
      "Amazon SES",
      "Asana",
      "Atlassian",
      "Braze",
      "Brevo",
      "Canva",
      "DocuSign",
      "Dropbox",
      "Figma",
      "Google Workspace",
      "Klaviyo",
      "Loom",
      "Mailchimp",
      "Mailgun",
      "Microsoft 365",
      "Miro",
      "Notion",
      "Postmark",
      "Resend",
      "SendGrid",
      "Slack",
      "Twilio",
      "Zoom"
    ]
  }
];
export function HonestyAndExceptionsGrid(){return <Section id="limits" title="What stays hidden"><div className="wave-pair"><article className="wave-panel"><h3>What DNS can’t prove</h3>{[['Personal seat','An employee can use an assistant without a company workspace.'],['Stale config','A verification record can survive cancellation. Confirm adoption directly.'],['Non-DNS','We never visit target websites. HTTP headers, scripts and consent-based tags stay outside the check.']].map(([tag,line])=><p key={tag}><strong>{tag}</strong> {line}</p>)}</article><article id="exceptions" className="wave-panel"><h3>Resolve rows without results</h3>{[['Invalid','Fix the domain in the source file and run again.'],['Retry','A resolver failed. Try later before classifying the account.'],['No match','No covered rule matched. Keep the row out of confirmed segments.']].map(([tag,line])=><p key={tag}><strong>{tag}</strong> {line}</p>)}</article></div></Section>}
