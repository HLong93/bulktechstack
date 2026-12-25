// Shared by the local preview and the queue consumer. Aliases double as
// exclusions when the domain being checked belongs to the service itself.
const vendors = {
 Anthropic:'anthropic|claude.ai', OpenAI:'openai|chatgpt.com', Cursor:'cursor', Perplexity:'perplexity',
 Notion:'notion', Miro:'miro', Atlassian:'atlassian', Slack:'slack', Figma:'figma', Postman:'postman', GitHub:'github', Linear:'linear', Zoom:'zoom', Canva:'canva', Loom:'loom', Zapier:'zapier', OneTrust:'onetrust', Wiz:'wiz', Jamf:'jamf', HackerOne:'hackerone', DocuSign:'docusign', Stripe:'stripe', HubSpot:'hubspot|hs-domain-verification|hubspotemail.net', Salesforce:'salesforce|exacttarget.com', Pardot:'pardot', Intercom:'intercom', Zendesk:'zendesk',
 'Google Workspace':'aspmx.l.google.com|googlemail.com|smtp.google.com|_spf.google.com',
 'Google site verification':'google-site-verification',
 'Microsoft 365':'mail.protection.outlook.com|spf.protection.outlook.com|onmicrosoft.com|ms=ms[0-9]*',
 'Amazon SES':'amazonses', SendGrid:'sendgrid', Postmark:'postmark|mtasv.net', Mailgun:'mailgun', Mailchimp:'mailchimp|mcsv.net|mandrillapp|mcdlv.net', Klaviyo:'klaviyo', Braze:'braze', Brevo:'brevo|sendinblue', Resend:'resend', Okta:'okta', Auth0:'auth0', '1Password':'1password', Proofpoint:'pphosted.com|proofpoint', Mimecast:'mimecast', Cloudflare:'cloudflare|cloudflare.net', Vercel:'vercel', Netlify:'netlify', Fastly:'fastly', 'AWS Route 53':'awsdns', 'AWS CloudFront':'cloudfront', Shopify:'shopify|myshopify', Webflow:'webflow', Wix:'wix|wixdns|wixsite', Squarespace:'squarespace', WordPress:'wordpress', 'WP Engine':'wpengine', Datadog:'datadog|datadoghq', Sentry:'sentry', LaunchDarkly:'launchdarkly', Segment:'segment', Mixpanel:'mixpanel', Twilio:'twilio', Drift:'drift', Dropbox:'dropbox', Asana:'asana', Snowflake:'snowflake', 'Adobe':'adobe', 'Duo Security':'duo-security|duosecurity'
};
const rules = Object.entries(vendors).map(([name, aliases]) => {
 const keys = aliases.split('|');
 const marker = new RegExp('(?:^|[^a-z0-9])(?:'+keys.join('|').replaceAll('.', '\\.')+')(?=$|[^a-z0-9])','i');
 const roots = keys.map(key=>key.split('.')[0]);
 if(name.startsWith('Google')) roots.push('google');
 if(name.startsWith('AWS')||name==='Amazon SES') roots.push('amazon','amazonaws','aws');
 if(name==='Microsoft 365') roots.push('microsoft','outlook');
 return {name,marker,roots};
});
const types = {MX:15,CNAME:5,TXT:16,NS:2};
const normalize = name => name.toLowerCase().replace(/\.$/,'');
async function query(name,type){
 const params = new URLSearchParams({name,type});
 for(const endpoint of ['https://dns.google/resolve','https://cloudflare-dns.com/dns-query']){
  try {
   const response = await fetch(`${endpoint}?${params}`,{headers:{Accept:'application/dns-json'},redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4200)});
   if(!response.ok) continue;
   const dns = await response.json();
   if(dns.TC || ![0,3].includes(dns.Status)) continue;
   if(dns.Question && (dns.Question.length!==1 || normalize(dns.Question[0].name)!==name || dns.Question[0].type!==types[type])) continue;
   if(dns.Status===3)return {missing:true,records:[]};
   const records = (dns.Answer??[]).filter(a=>a.type===types[type] && normalize(a.name)===name && typeof a.data==='string').map(a=>a.data);
   return {missing:false,records};
  } catch { /* Try the other fixed resolver once. */ }
 }
}
function identify(host,type,data){
 const text=data.replace(/"\s*"/g,'').replace(/^"|"$/g,'');
 const spf=type==='TXT' && /^v=spf1(?:\s|$)/i.test(text);
 const hits=[];
 if(spf)hits.push(['SPF','medium',0]);
 for(const {name,marker,roots} of rules){
  const match=marker.exec(text);
  if(!match)continue;
  const index=match.index;
  const token=text.slice(index).trimStart().split(/\s/)[0];
  const explicit=type==='TXT'&&!spf&&index===0&&/(?:verification|verify|^docusign|^ms)[:=_-].+/i.test(token);
  if(!explicit && roots.some(root=>host.split('.').slice(0,-1).includes(root)))continue;
  hits.push([name, explicit||type==='MX'?'high':spf||type!=='TXT'?'medium':'low', index]);
 }
 return hits;
}
export async function scan(host){
 host=normalize(host);
 const sources=['MX','CNAME','TXT','NS','_dmarc TXT'];
 const answers=await Promise.all(sources.map(source=>source==='_dmarc TXT'?query('_dmarc.'+host,'TXT'):query(host,source)));
 const hits=[],failed=[];
 answers.forEach((answer,i)=>{
  const type=sources[i];
  if(!answer || (answer.missing && i<4)){failed.push(type);return;}
  for(const data of answer.records){
   if(i===4){
    const policy=data.replace(/"\s*"/g,'').replace(/^"|"$/g,'');
    const match=/(?:^|;)\s*p\s*=\s*(reject|quarantine|none)\s*(?:;|$)/i.exec(policy);
    if(/^v=DMARC1\s*;/i.test(policy)&&match)hits.push({name:'DMARC p='+match[1].toLowerCase(),type,confidence:'high',excerpt:data});
    continue;
   }
   for(const [name,confidence,index] of identify(host,type,data)){
    const start=Math.max(0,Number(index)-32);
    hits.push({name,type,confidence,excerpt:data.slice(start,start+180)});
   }
  }
 });
 const status=answers.slice(0,4).every(a=>a?.missing)?'Domain not found':failed.length?(hits.length?'Partial match':'Inconclusive'):hits.length?'Match':'No signal';
 return {status,hits,failed,utc:new Date().toISOString()};
}
export async function inspect(host){
 const {status,hits,failed,utc}=await scan(host);
 return [status,hits.map(h=>`${h.name} · ${h.type}: ${h.excerpt} (${h.confidence})`).join('; '),failed.join(', '),utc];
}
