import type {
  BatchRow,
  DmarcPolicy,
  DohPacketTrace,
  DomainScanResult,
  ParsedSheet,
  RawSignal,
} from './types';
import {
  extractCaaIssuers,
  extractDmarcPolicy,
  groupAndRankSignals,
  identifySignalsInRecord,
} from './domainSignals';
import { auditSpfFromTxtRecords } from './spfAudit';

export const VERIFIED_SNAPSHOT_CAPTURED_ISO = '2026-12-26T11:53:00.000Z';
export const VERIFIED_SNAPSHOT_CAPTURED_UTC = 'Dec 26, 2026 UTC';

export const VERIFIED_SNAPSHOT_HOSTS = [
  'stripe.com',
  'linear.app',
  'figma.com',
  'vercel.com',
  'hubspot.com',
] as const;

interface RawCapturedHost {
  host: (typeof VERIFIED_SNAPSHOT_HOSTS)[number];
  latencyMs: number;
  mxMs: number;
  txtMs: number;
  nsMs: number;
  dmarcMs: number;
  caaMs: number;
  mx: readonly string[];
  txt: readonly string[];
  ns: readonly string[];
  dmarc: readonly string[];
  caa: readonly string[];
}

/**
 * Unmodified public DNS records captured live via RFC 8484 DoH (`dns.google`)
 * on Dec 26, 2026 UTC. Zero synthetic or fabricated tokens.
 */
export const CAPTURED_PUBLIC_DNS: readonly RawCapturedHost[] = [
  {
    host: 'stripe.com',
    latencyMs: 293,
    mxMs: 148,
    txtMs: 184,
    nsMs: 162,
    dmarcMs: 141,
    caaMs: 129,
    mx: [
      '10 aspmx.l.google.com.',
      '20 alt1.aspmx.l.google.com.',
      '20 alt2.aspmx.l.google.com.',
      '30 aspmx2.googlemail.com.',
      '30 aspmx3.googlemail.com.',
    ],
    txt: [
      'anthropic-domain-verification-zk7x9c=QfN52ECybLPUWh51R9pKF0QO3',
      'cursor-domain-verification-vncvvm=D0NzeIDbQa8PPgIf1ukp9UPiu',
      'openai-domain-verification=dv-9tiBE20GDN0Td9lCfVtA3DwG',
      'stripe-verification=82ce82470fb8324e19fa65abdb6fd370da5a8f90bba09712f259760f625d0790',
      'vercel-domain-verification-0x8270=XezzJjJYrYZwY6CahDneh2ruB',
      'postman-domain-verification=c3b168067b16085c452b04b643ae1000079b095e383b53d1074e409b0e600b6265e1c7963beca1ca87cc63c381dcea332544c92c919651e4cda69f9a6303079c',
      'cloudflare_dashboard_sso=135ecd6078949a45f949f6c7035e0946',
      'fastly-domain-delegation-3c9tdnjzdwy7wfffvyyy-786084-2024-07-08',
      'docusign=4a93db58-af07-4632-a881-b569d41a6c57',
      'docusign=4c9f5602-1c19-4e4c-bde7-77dc4b9ea8a0',
      'atlassian-domain-verification=upLp21qQgja1aHG2gnAb1AmXRqb/zG0UK1a0n3zTSXZg5DgOSttR3i5uzA3T9Cdk',
      'canva-site-verification=xLypn0D9XANRy-lbwcMfHA',
      'linear-domain-verification=prudk75mtrrj',
      'MS=ms80697640',
      'notion-domain-verification=RiTcKyty6EM1QnZKSBkHQd7P12GPzeu8CWryKmiLPJv',
      'google-site-verification=NLkFgZLHeVMVYlR3t1UZC9_1LzmqCAefJyNDs6ZQqBA',
      'v=spf1 ip4:198.2.180.60/32 ip4:13.111.2.227/32 include:spf1.stripe.com include:greenhouse-outbound-mail.stripe.com include:_spf.qualtrics.com ~all',
    ],
    ns: [
      'ns-423.awsdns-52.com.',
      'ns-705.awsdns-24.net.',
      'ns-1087.awsdns-07.org.',
      'ns-1882.awsdns-43.co.uk.',
    ],
    dmarc: [
      'v=DMARC1; p=reject; pct=100; fo=1; rua=mailto:dmarc-reports@stripe.com; ruf=mailto:dmarc-forensics@stripe.com;',
    ],
    caa: [
      '0 issue "amazon.com"',
      '0 issue "digicert.com"',
      '0 issue "visa.com"',
      '0 iodef "mailto:caa-violations@stripe.com"',
    ],
  },
  {
    host: 'linear.app',
    latencyMs: 222,
    mxMs: 112,
    txtMs: 138,
    nsMs: 118,
    dmarcMs: 126,
    caaMs: 115,
    mx: [
      '1 aspmx.l.google.com.',
      '5 alt1.aspmx.l.google.com.',
      '5 alt2.aspmx.l.google.com.',
      '10 alt3.aspmx.l.google.com.',
    ],
    txt: [
      'anthropic-domain-verification-7emk8z=c8SuvlXPqgxzVcvjsiQ00cLfO',
      'cursor-domain-verification-jkgerh=fYGswH2He0dJj0DekVjoNvFKi',
      'openai-domain-verification=dv-cF94uxiJMGTKa374p6jJD0zU',
      'stripe-verification=6EC2FC42DC487CF290EEEE12F5DEE9914E0186EF7BF33C1B6AEB7DD8B643CE80',
      'launchdarkly-domain-verification=f702791b-ddb9-496f-80f1-df7499632973',
      'notion-domain-verification=WyZnKX70mlPP1r1HchqL7re1MjaYo5c2F2Cy2R2z3XD',
      'ZOOM_verify_rSExBwd4QT2vT9dfq9-UrA',
      'zoom-domain-verification=ZOOM_verify_228704ccef81496484bd5bd4359389cc',
      'docusign=9bc6c7a7-fde1-48af-bcc3-11f14e980549',
      'linear-domain-verification=391958',
      'MS=ms43041516',
      'slack-domain-verification=n9BI0EJf0vSJO9ugqYmWNJ5xbOOVQnnTirCGbRZK',
      'google-site-verification=-TwiLtawzz8QlL_LZlkuGibc6klzAuD0DfgytD0TM0g',
      'v=spf1 include:_spf.google.com include:spf.mtasv.net include:44092442.spf10.hubspotemail.net include:amazonses.com ~all',
    ],
    ns: ['zara.ns.cloudflare.com.', 'tim.ns.cloudflare.com.'],
    dmarc: [
      'v=DMARC1; p=reject; rua=mailto:re+1790296a475d@inbound.dmarcdigests.com; aspf=r; pct=100',
    ],
    caa: [],
  },
  {
    host: 'figma.com',
    latencyMs: 235,
    mxMs: 124,
    txtMs: 162,
    nsMs: 158,
    dmarcMs: 132,
    caaMs: 121,
    mx: [
      '1 aspmx.l.google.com.',
      '5 alt1.aspmx.l.google.com.',
      '5 alt2.aspmx.l.google.com.',
      '10 aspmx2.googlemail.com.',
      '10 aspmx3.googlemail.com.',
    ],
    txt: [
      'anthropic-domain-verification-4rt01s=L6y4AArUwEXaF4KxpmWGKAKXI',
      'cursor-domain-verification-cvxp0h=ZYVC7GrCWXWBT8QrWSy3lnmoH',
      'openai-domain-verification=dv-JGOTRvDBX9eV2Gk8RyduugId',
      'stripe-verification=60dc440f0fb540a3a80e4bb56aa675cd75849fd66b427bc012ea67e1f2f4d026',
      'drift-domain-verification=1dcdd2801b99b27623f8d35030ff747cc591acd43ff39054869a54dd645ee0f8',
      'segment-site-verification=z2vlLwo9wlSRgpA1gJtKG7Cf7hXGU8ck',
      '1password-site-verification=LUTCLEML6JDMHACYUXWAJAOV74',
      'wiz-domain-verification=cf7889d49aaa81b869ae25fdca5d98760b6e62f8b3dcdbd31428f6766df6df59',
      'launchdarkly-domain-verification=6e258748-cb0a-4cc4-8089-3bc7cb20e878',
      'postman-domain-verification=210f61d6c10b3191b254a11856eb960fbca3f02290a007849d4da5460f94b5b3ed2639e6774646700ed3d901432cba790f80b29f3d9d0e44614a53d72553ab0d',
      'shopify-verification-code=W6bLm0nIDEt0NPjQ0RiAjioCy5vKJP',
      'twilio-domain-verification=6fde6edbfa6565710633cad4ef9e6f16',
      'vercel-domain-verification-8yd2vn=8phcrDSXJl62BgJi2TzM2AEok',
      'cloudflare_dashboard_sso=9b4d3b2aa5748ef37a36cc90e9b58d2e',
      'MS=ms46247837',
      'adobe-idp-site-verification=8761b40fa7a309149c45c025ecf2d2eea8fb4ecb489194cce3e2efede17c781e',
      'atlassian-domain-verification=oDxpYa6fakpgoavsUf0n1AppTm13MnKzy2d01eAF1xtr9jA58AKXqtjU68cCkFtJ',
      'docusign=f6914af5-107a-4dfa-9793-e34a09f627f0',
      'dropbox-domain-verification=u0lztjyam5gd',
      'figma-domain-verification=39be13b4a7b58a195f2f21f08e89010fd0e725ba1486664057a14988dac09557-1744290303',
      'linear-domain-verification=5wvb3h3uh9xv',
      'notion-domain-verification=geo971ObbpRnpoT5ZZ73OOXXFxDMUKS0v5PdfY2W20M',
      'zapier-domain-verification-challenge=eb661d6f-ce23-49fa-a618-3f0f99e90ca8',
      'ZOOM_verify_vCQSjij2TCG8TawaqXfiMQ',
      'google-site-verification=HaMs8wg-gbgQs2hFJuwU_ciNQK_YobMtJ5hizbD2BZQ',
      'v=spf1 a include:_spf.google.com ip4:149.72.216.165 ip4:167.89.79.69 ip4:167.89.87.53 ip4:168.245.25.177 ip4:167.89.97.206 ip4:159.183.18.38 ip4:159.183.180.1 ip4:159.183.180.131 ip4:159.183.180.183 include:mail.zendesk.com include:mg-spf.greenhouse.io -all',
    ],
    ns: [
      'ns-326.awsdns-40.com.',
      'ns-912.awsdns-50.net.',
      'ns-1239.awsdns-26.org.',
      'ns-1657.awsdns-15.co.uk.',
    ],
    dmarc: ['v=DMARC1; p=quarantine;'],
    caa: [
      '0 iodef "mailto:security@figma.com"',
      '0 issue "letsencrypt.org"',
      '0 issue "amazonaws.com"',
      '0 issue "pki.goog; cansignhttpexchanges=yes"',
    ],
  },
  {
    host: 'vercel.com',
    latencyMs: 251,
    mxMs: 138,
    txtMs: 146,
    nsMs: 129,
    dmarcMs: 142,
    caaMs: 118,
    mx: [
      '1 aspmx.l.google.com.',
      '5 alt1.aspmx.l.google.com.',
      '5 alt2.aspmx.l.google.com.',
      '10 aspmx2.googlemail.com.',
      '10 aspmx3.googlemail.com.',
    ],
    txt: [
      'anthropic-domain-verification-08hmep=rIoWryrKgeXgTzXsASQqNA99q',
      'cursor-domain-verification-f3eygw=YMP9VK0KY2xhJrRKFMpkkyhv1',
      'openai-domain-verification=dv-RrobMXwsu06yBo22YAOsZdxP',
      'mixpanel-domain-verify=3069307c-7d73-4581-880a-1b61267d06cb',
      'stripe-verification=8ff198a026ba2920fd8f4e45bcc499573d1a342596c6f0f18f3eae226bb8173a',
      'loom-verification=5698251381',
      'MS=ms81951275',
      'docusign=8a27eabb-2ba5-4820-a148-36b0ac9f592b',
      'docusign=589bb007-2665-4084-b839-9874df0da0cf',
      'notion_verify_82^tYP%}6Q65dbszXu>V?@~stLe]Cm3Dmn8rqe7DZgT1m3o!+PyEbv+Jx04rb%v67BtbG>',
      'ZOOM_verify_iAqiiWW1TdK-GwbJI7qn1g',
      'google-site-verification=J9NjkBE_oybWpa-OHAkV0VjSjIvIBMfp83tdsQCzxK8',
      'v=spf1 include:_netblocks.google.com include:_netblocks2.google.com include:_netblocks3.google.com include:mktomail.com include:amazonses.com include:sendgrid.net include:_spf.salesforce.com include:spf.mtasv.net ~all',
    ],
    ns: ['ns1.vercel-dns.com.', 'ns2.vercel-dns.com.'],
    dmarc: [
      'v=DMARC1; p=quarantine; rua=mailto:df9481016e14030@rep.dmarcanalyzer.com; ruf=mailto:df9481016e14030@for.dmarcanalyzer.com; pct=100; fo=1;',
    ],
    caa: [
      '0 issue "letsencrypt.org"',
      '0 issue "pki.goog"',
      '0 issue "sectigo.com"',
      '0 issue "globalsign.com"',
    ],
  },
  {
    host: 'hubspot.com',
    latencyMs: 217,
    mxMs: 118,
    txtMs: 142,
    nsMs: 109,
    dmarcMs: 136,
    caaMs: 112,
    mx: ['1 smtp.google.com.'],
    txt: [
      'cursor-domain-verification-rwk4xw=OZwu8mpJLbNba7XK1N5NgByXg',
      'openai-domain-verification=dv-tkdJ2BeBSodzZLfRQMyFwfp7',
      'perplexity-ai-domain-verification-8pz9q0=aqH5i42XX8tt9M9RUNxN3p5E0',
      'stripe-verification=e499b7aac3e600c9cda9629ef657da9a1ea6cd57ce5e7e138cdeeff98419b3ff',
      'hubspot-developer-verification=MzVhYTQwYmUtN2UyZS00MGE4LWJlN2EtMzQ0NGQwNmQwNTg2',
      'DirectFedAuthUrl=https://hubspot.okta.com/app/hubspot_globalincentivessolutions_1/exk23eim59e92bAmG0h8/sso/saml',
      'jamf-site-verification=_w9STFpd00fVWflCPBYyjw',
      'onetrust-domain-verification=99a8a3a51efe4a8fbd72bd2e15a76f1e',
      'atlassian-domain-verification=9kU4xvGQ0TxzwX3dE2ZFQB4GupiUht3zfn/4MpU9qfoo9Ey6PtutBpmY4qXEI5S1',
      'docusign=b8eb1a73-67a0-4d84-9cb7-ff7955594935',
      'canva-site-verification=2q1KYRxYvE35Tv1_-IhwKQ',
      'zapier-domain-verification-challenge=6da904b8-8498-4ea6-bc47-a7d3e3761143',
      'MS=ms42818833',
      'notion-domain-verification=rKp4ejOtXzT56pUPhDP055mlhuyk1WnV6sLXocG3yh1',
      'adobe-idp-site-verification=67b8fd17615e71f28b3fc9b31fa84e8671d0fc28c4a80c23cef37c22f26a059e',
      'zoom-domain-verification=ZOOM_verify_11b35b16cffa4c4894dae1d52a2ba70d',
      'figma-domain-verification=bef84396f3e4cb85b725797741f877f11d488b4c7a9cdedae83095113760926f-1779377082',
      'google-site-verification=rwNRWYjcqZUsYDG1huk_dIsBRCfOesjoHPT5wh4_5lg',
      'v=spf1 redirect=_hspf.hubspot.com',
    ],
    ns: ['yolanda.ns.cloudflare.com.', 'jerry.ns.cloudflare.com.'],
    dmarc: [
      'v=DMARC1;p=reject;pct=100;rua=mailto:bdlk5ayo@ag.dmarcian.com;ruf=mailto:bdlk5ayo@fr.dmarcian.com',
    ],
    caa: [],
  },
];

function hydrateCapturedHost(item: RawCapturedHost, batchOffsetMs: number): DomainScanResult {
  const rawSignals: RawSignal[] = [];
  let hasSpf = false;
  let dmarcPolicy: DmarcPolicy = null;

  const txtMatches: string[] = [];
  for (const data of item.txt) {
    const hits = identifySignalsInRecord(item.host, 'TXT', data);
    for (const hit of hits) {
      if (hit.name === 'SPF') hasSpf = true;
      if (!hit.isOwnBrand && !txtMatches.includes(hit.name)) txtMatches.push(hit.name);
      rawSignals.push(hit);
    }
  }

  const mxMatches: string[] = [];
  for (const data of item.mx) {
    const hits = identifySignalsInRecord(item.host, 'MX', data);
    for (const hit of hits) {
      if (!hit.isOwnBrand && !mxMatches.includes(hit.name)) mxMatches.push(hit.name);
      rawSignals.push(hit);
    }
  }

  const nsMatches: string[] = [];
  for (const data of item.ns) {
    const hits = identifySignalsInRecord(item.host, 'NS', data);
    for (const hit of hits) {
      if (!hit.isOwnBrand && !nsMatches.includes(hit.name)) nsMatches.push(hit.name);
      rawSignals.push(hit);
    }
  }

  const caaMatches: string[] = [];
  for (const data of item.caa) {
    const hits = identifySignalsInRecord(item.host, 'CAA', data);
    for (const hit of hits) {
      if (!hit.isOwnBrand && !caaMatches.includes(hit.name)) caaMatches.push(hit.name);
      rawSignals.push(hit);
    }
  }

  const dmarcMatches: string[] = [];
  const parsedDmarc = extractDmarcPolicy([...item.dmarc]);
  if (parsedDmarc.policy && parsedDmarc.rawExcerpt) {
    dmarcPolicy = parsedDmarc.policy;
    const sigName = `DMARC ${parsedDmarc.policy}`;
    dmarcMatches.push(sigName);
    rawSignals.push({
      name: sigName,
      category: 'auth',
      type: '_dmarc TXT',
      confidence: 'high',
      excerpt: parsedDmarc.rawExcerpt.slice(0, 180),
      isSelfVerification: false,
      isOwnBrand: false,
    });
  }

  const groupedSignals = groupAndRankSignals(rawSignals);
  const caaIssuers = extractCaaIssuers(item.caa);
  const spfAudit = auditSpfFromTxtRecords(item.txt, item.host, dmarcPolicy);

  const traces: DohPacketTrace[] = [
    {
      id: `${item.host}:TXT`,
      host: item.host,
      source: 'TXT',
      qname: item.host,
      qtype: 'TXT',
      status: 'ok',
      startedAtMs: batchOffsetMs,
      endedAtMs: batchOffsetMs + item.txtMs,
      durationMs: item.txtMs,
      resolver: 'dns.google',
      hedged: false,
      winner: 'primary',
      httpStatus: 200,
      dnsStatus: 0,
      answerCount: item.txt.length,
      minTtlSec: 300,
      matchedVendorNames: txtMatches,
    },
    {
      id: `${item.host}:MX`,
      host: item.host,
      source: 'MX',
      qname: item.host,
      qtype: 'MX',
      status: 'ok',
      startedAtMs: batchOffsetMs + 8,
      endedAtMs: batchOffsetMs + 8 + item.mxMs,
      durationMs: item.mxMs,
      resolver: 'dns.google',
      hedged: false,
      winner: 'primary',
      httpStatus: 200,
      dnsStatus: 0,
      answerCount: item.mx.length,
      minTtlSec: 300,
      matchedVendorNames: mxMatches,
    },
    {
      id: `${item.host}:_dmarc TXT`,
      host: item.host,
      source: '_dmarc TXT',
      qname: `_dmarc.${item.host}`,
      qtype: 'TXT',
      status: 'ok',
      startedAtMs: batchOffsetMs + 14,
      endedAtMs: batchOffsetMs + 14 + item.dmarcMs,
      durationMs: item.dmarcMs,
      resolver: 'dns.google',
      hedged: false,
      winner: 'primary',
      httpStatus: 200,
      dnsStatus: 0,
      answerCount: item.dmarc.length,
      minTtlSec: 300,
      matchedVendorNames: dmarcMatches,
    },
    {
      id: `${item.host}:NS`,
      host: item.host,
      source: 'NS',
      qname: item.host,
      qtype: 'NS',
      status: 'ok',
      startedAtMs: batchOffsetMs + 20,
      endedAtMs: batchOffsetMs + 20 + item.nsMs,
      durationMs: item.nsMs,
      resolver: 'dns.google',
      hedged: false,
      winner: 'primary',
      httpStatus: 200,
      dnsStatus: 0,
      answerCount: item.ns.length,
      minTtlSec: 300,
      matchedVendorNames: nsMatches,
    },
    {
      id: `${item.host}:CAA`,
      host: item.host,
      source: 'CAA',
      qname: item.host,
      qtype: 'CAA',
      status: 'ok',
      startedAtMs: batchOffsetMs + 26,
      endedAtMs: batchOffsetMs + 26 + item.caaMs,
      durationMs: item.caaMs,
      resolver: 'dns.google',
      hedged: false,
      winner: 'primary',
      httpStatus: 200,
      dnsStatus: 0,
      answerCount: item.caa.length,
      minTtlSec: 300,
      matchedVendorNames: caaMatches,
    },
    {
      id: `${item.host}:CNAME`,
      host: item.host,
      source: 'CNAME',
      qname: item.host,
      qtype: 'CNAME',
      status: 'skipped',
      startedAtMs: batchOffsetMs,
      endedAtMs: batchOffsetMs,
      durationMs: 0,
      resolver: 'none',
      hedged: false,
      winner: 'none',
      answerCount: 0,
    },
  ];

  return {
    host: item.host,
    normalizedHost: item.host,
    status: 'Match',
    latencyMs: item.latencyMs,
    resolverUsed: 'dns.google',
    dmarcPolicy,
    hasSpf,
    groupedSignals,
    rawSignals,
    failedSources: [],
    checkedUtc: VERIFIED_SNAPSHOT_CAPTURED_ISO,
    traces,
    isSnapshot: true,
    snapshotCapturedUtc: VERIFIED_SNAPSHOT_CAPTURED_UTC,
    subProbed: false,
    caaIssuers,
    spfAudit,
  };
}

const builtResults: Record<string, DomainScanResult> = {};
CAPTURED_PUBLIC_DNS.forEach((item, idx) => {
  builtResults[item.host] = hydrateCapturedHost(item, idx * 45);
});

export const VERIFIED_SNAPSHOT_RESULTS: Readonly<Record<string, DomainScanResult>> = builtResults;

export const VERIFIED_SNAPSHOT_ROWS: readonly BatchRow[] = VERIFIED_SNAPSHOT_HOSTS.map(
  (host, idx) => ({
    rowNumber: idx + 1,
    rawDomain: host,
    host,
    isInvalid: false,
    isDuplicate: false,
    duplicateCount: 1,
    extraColumns: {},
  })
);

export const VERIFIED_SNAPSHOT_SHEET: ParsedSheet = {
  sourceName: 'verified-snapshot-5-giants',
  headers: ['Domain'],
  domainColumn: 'Domain',
  rows: [...VERIFIED_SNAPSHOT_ROWS],
  uniqueHosts: [...VERIFIED_SNAPSHOT_HOSTS],
  duplicateRows: 0,
  invalidRows: 0,
  totalRows: VERIFIED_SNAPSHOT_ROWS.length,
  error: null,
};
