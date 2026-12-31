import type {
  DmarcPolicy,
  DohPacketTrace,
  DomainScanResult,
  IndustryDemoId,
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
import { parseCsvText, parseDomainListText } from './csvParser';

export const INDUSTRY_DEMO_CAPTURED_ISO = '2026-12-31T06:58:00.000Z';
export const INDUSTRY_DEMO_CAPTURED_UTC = 'Dec 31, 2026 UTC';

export interface IndustryDemoAccount {
  id: string;
  company: string;
  segment: string;
  host: string;
}

export interface IndustryDemoMeta {
  id: IndustryDemoId;
  label: string;
  shortLabel: string;
  countLabel: string;
  description: string;
  playbookId: string;
  sourceName: string;
  accounts: readonly IndustryDemoAccount[];
}

export interface HydratedIndustryDemo {
  meta: IndustryDemoMeta;
  domainsText: string;
  csvText: string;
  manualSheet: ParsedSheet;
  csvSheet: ParsedSheet;
  results: Record<string, DomainScanResult>;
  capturedUtc: string;
}

interface RawIndustryCapture {
  host: string;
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

export const INDUSTRY_DEMO_META: readonly IndustryDemoMeta[] = [
  {
    "id": "ai-saas-10",
    "label": "AI SaaS (10 domains)",
    "shortLabel": "AI SaaS",
    "countLabel": "10 domains",
    "description": "10 high-velocity SaaS leaders showing AI verification tokens, cloud edge stacks, and RevOps mail relays.",
    "playbookId": "ai-governance-devsecops",
    "sourceName": "ai-saas-10-demo.csv",
    "accounts": [
      {
        "id": "AI-01",
        "company": "Stripe",
        "segment": "Payments",
        "host": "stripe.com"
      },
      {
        "id": "AI-02",
        "company": "Linear",
        "segment": "Product Ops",
        "host": "linear.app"
      },
      {
        "id": "AI-03",
        "company": "Figma",
        "segment": "Design Platform",
        "host": "figma.com"
      },
      {
        "id": "AI-04",
        "company": "Vercel",
        "segment": "Frontend Cloud",
        "host": "vercel.com"
      },
      {
        "id": "AI-05",
        "company": "HubSpot",
        "segment": "CRM Platform",
        "host": "hubspot.com"
      },
      {
        "id": "AI-06",
        "company": "Ramp",
        "segment": "FinOps",
        "host": "ramp.com"
      },
      {
        "id": "AI-07",
        "company": "Retool",
        "segment": "Internal Tools",
        "host": "retool.com"
      },
      {
        "id": "AI-08",
        "company": "Webflow",
        "segment": "Web Experience",
        "host": "webflow.com"
      },
      {
        "id": "AI-09",
        "company": "Airtable",
        "segment": "Connected Apps",
        "host": "airtable.com"
      },
      {
        "id": "AI-10",
        "company": "Clay",
        "segment": "GTM Enrichment",
        "host": "clay.com"
      }
    ]
  },
  {
    "id": "dtc-shopify-10",
    "label": "DTC Shopify (10 domains)",
    "shortLabel": "DTC Shopify",
    "countLabel": "10 domains",
    "description": "10 DTC commerce brands exposing Shopify, Klaviyo, mail relays, security tools, and DMARC outreach gaps.",
    "playbookId": "email-security-dmarc-hardening",
    "sourceName": "dtc-shopify-10-demo.csv",
    "accounts": [
      {
        "id": "DTC-01",
        "company": "Gymshark",
        "segment": "Apparel",
        "host": "gymshark.com"
      },
      {
        "id": "DTC-02",
        "company": "Glossier",
        "segment": "Beauty",
        "host": "glossier.com"
      },
      {
        "id": "DTC-03",
        "company": "Bombas",
        "segment": "Essentials",
        "host": "bombas.com"
      },
      {
        "id": "DTC-04",
        "company": "Away",
        "segment": "Travel Gear",
        "host": "awaytravel.com"
      },
      {
        "id": "DTC-05",
        "company": "Vuori",
        "segment": "Athleisure",
        "host": "vuoriclothing.com"
      },
      {
        "id": "DTC-06",
        "company": "Ruggable",
        "segment": "Home Goods",
        "host": "ruggable.com"
      },
      {
        "id": "DTC-07",
        "company": "Huel",
        "segment": "Nutrition",
        "host": "huel.com"
      },
      {
        "id": "DTC-08",
        "company": "Oura",
        "segment": "Wearables",
        "host": "ouraring.com"
      },
      {
        "id": "DTC-09",
        "company": "Caraway",
        "segment": "Kitchenware",
        "host": "carawayhome.com"
      },
      {
        "id": "DTC-10",
        "company": "Chubbies",
        "segment": "Apparel",
        "host": "chubbiesshorts.com"
      }
    ]
  },
  {
    "id": "devtools-10",
    "label": "DevTools (10 domains)",
    "shortLabel": "DevTools",
    "countLabel": "10 domains",
    "description": "10 developer infrastructure teams revealing AI coding tools, zero-trust security, edge DNS, and cloud telemetry.",
    "playbookId": "enterprise-zerotrust-expansion",
    "sourceName": "devtools-10-demo.csv",
    "accounts": [
      {
        "id": "DEV-01",
        "company": "Datadog",
        "segment": "Observability",
        "host": "datadoghq.com"
      },
      {
        "id": "DEV-02",
        "company": "Sentry",
        "segment": "Error Tracking",
        "host": "sentry.io"
      },
      {
        "id": "DEV-03",
        "company": "LaunchDarkly",
        "segment": "Feature Flags",
        "host": "launchdarkly.com"
      },
      {
        "id": "DEV-04",
        "company": "Postman",
        "segment": "API Platform",
        "host": "postman.com"
      },
      {
        "id": "DEV-05",
        "company": "Cloudflare",
        "segment": "Edge Cloud",
        "host": "cloudflare.com"
      },
      {
        "id": "DEV-06",
        "company": "Snyk",
        "segment": "AppSec",
        "host": "snyk.io"
      },
      {
        "id": "DEV-07",
        "company": "Render",
        "segment": "Cloud Hosting",
        "host": "render.com"
      },
      {
        "id": "DEV-08",
        "company": "Twilio",
        "segment": "Comms APIs",
        "host": "twilio.com"
      },
      {
        "id": "DEV-09",
        "company": "MongoDB",
        "segment": "Database",
        "host": "mongodb.com"
      },
      {
        "id": "DEV-10",
        "company": "Tailscale",
        "segment": "Mesh VPN",
        "host": "tailscale.com"
      }
    ]
  }
] as const;

/**
 * Unmodified public DNS records captured live via RFC 8484 DoH (`dns.google`)
 * on Dec 31, 2026 UTC for 30 real-world domains across AI SaaS, DTC Shopify, and DevTools.
 * Zero synthetic or fabricated tokens.
 */
const CAPTURED_INDUSTRY_DNS: Readonly<Record<string, RawIndustryCapture>> = {
  "stripe.com": {
    "host": "stripe.com",
    "latencyMs": 450,
    "mxMs": 350,
    "txtMs": 350,
    "nsMs": 350,
    "dmarcMs": 350,
    "caaMs": 350,
    "mx": [
      "20 alt1.aspmx.l.google.com.",
      "20 alt2.aspmx.l.google.com.",
      "30 aspmx2.googlemail.com.",
      "30 aspmx3.googlemail.com.",
      "10 aspmx.l.google.com."
    ],
    "txt": [
      "v=spf1 ip4:198.2.180.60/32 ip4:13.111.2.227/32 include:spf1.stripe.com include:greenhouse-outbound-mail.stripe.com include:_spf.qualtrics.com ~all",
      "linear-domain-verification=prudk75mtrrj",
      "vercel-domain-verification-n462w8=JRePwTQbccpon6VAqYhidisHw",
      "canva-site-verification=xLypn0D9XANRy-lbwcMfHA",
      "cloudflare_dashboard_sso=135ecd6078949a45f949f6c7035e0946",
      "google-site-verification=pmz8ueKvWMPxNlwUDcVroF91-tq6I9VM6wSO_0i7-wc",
      "MS=ms80697640",
      "anthropic-domain-verification-zk7x9c=QfN52ECybLPUWh51R9pKF0QO3",
      "stripe-verification=82ce82470fb8324e19fa65abdb6fd370da5a8f90bba09712f259760f625d0790",
      "notion-domain-verification=RiTcKyty6EM1QnZKSBkHQd7P12GPzeu8CWryKmiLPJv",
      "apple-domain-verification=8kIS0gmJTvILWQuI",
      "google-site-verification=ZgGi2-xDdfnaWxdfjn5AqtUS11jKWqSXAV_EHODFzdE",
      "google-site-verification=PrlpJHdk11CIkPsiXoHEAJevWHAk39JRFAqVSe9l7n0",
      "cursor-domain-verification-vncvvm=D0NzeIDbQa8PPgIf1ukp9UPiu",
      "vercel-domain-verification-d2ks5d=rkbS4OdBoLxPogGq2IhBN1OZV",
      "google-site-verification=NLkFgZLHeVMVYlR3t1UZC9_1LzmqCAefJyNDs6ZQqBA",
      "docusign=4c9f5602-1c19-4e4c-bde7-77dc4b9ea8a0",
      "docker-verification=ccde1a0d-8d2c-44b5-9d20-6c4e19113fc9",
      "h1-domain-verification=KhpNX9YNAc7bX95agGvFsPPKbYTVe1KC6xj7P1zKZrRzxcuS",
      "facebook-domain-verification=m7id9rt8ehlgcg9tt2yggbsi6gro7i",
      "vercel-domain-verification-9rcztj=vE2uCkG0lJyU17dOW1DamoD7v",
      "vercel-domain-verification-0x8270=XezzJjJYrYZwY6CahDneh2ruB",
      "fastly-domain-delegation-3c9tdnjzdwy7wfffvyyy-786084-2024-07-08",
      "google-site-verification=hPfjsDwiisKJ4RP1ExOst9gAOD_0P8Q7-kxdcKUvEcc",
      "postman-domain-verification=c3b168067b16085c452b04b643ae1000079b095e383b53d1074e409b0e600b6265e1c7963beca1ca87cc63c381dcea332544c92c919651e4cda69f9a6303079c",
      "docusign=4a93db58-af07-4632-a881-b569d41a6c57",
      "openai-domain-verification=dv-9tiBE20GDN0Td9lCfVtA3DwG",
      "google-site-verification=qjP3OAiraClha_40cX9Z9FrG5q3O_0InXSamXOswY-s",
      "atlassian-domain-verification=upLp21qQgja1aHG2gnAb1AmXRqb/zG0UK1a0n3zTSXZg5DgOSttR3i5uzA3T9Cdk"
    ],
    "ns": [
      "ns-705.awsdns-24.net.",
      "ns-423.awsdns-52.com.",
      "ns-1087.awsdns-07.org.",
      "ns-1882.awsdns-43.co.uk."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; pct=100; fo=1; rua=mailto:dmarc-reports@stripe.com; ruf=mailto:dmarc-forensics@stripe.com;"
    ],
    "caa": [
      "0 issue \"visa.com",
      "0 issue \"digicert.com",
      "0 issue \"amazon.com",
      "0 iodef \"mailto:caa-violations@stripe.com"
    ]
  },
  "linear.app": {
    "host": "linear.app",
    "latencyMs": 425,
    "mxMs": 152,
    "txtMs": 158,
    "nsMs": 350,
    "dmarcMs": 83,
    "caaMs": 280,
    "mx": [
      "5 alt1.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com."
    ],
    "txt": [
      "openai-domain-verification=dv-cF94uxiJMGTKa374p6jJD0zU",
      "google-site-verification=-TwiLtawzz8QlL_LZlkuGibc6klzAuD0DfgytD0TM0g",
      "anthropic-domain-verification-7emk8z=c8SuvlXPqgxzVcvjsiQ00cLfO",
      "notion-domain-verification=WyZnKX70mlPP1r1HchqL7re1MjaYo5c2F2Cy2R2z3XD",
      "slack-domain-verification=n9BI0EJf0vSJO9ugqYmWNJ5xbOOVQnnTirCGbRZK",
      "rippling-domain-verification=806196fd264819a7",
      "stripe-verification=6EC2FC42DC487CF290EEEE12F5DEE9914E0186EF7BF33C1B6AEB7DD8B643CE80",
      "docusign=9bc6c7a7-fde1-48af-bcc3-11f14e980549",
      "launchdarkly-domain-verification=f702791b-ddb9-496f-80f1-df7499632973",
      "google-site-verification=4am7F1KUGPoMFePO3xuz4Eek80WH7im3c9UeedE10pA",
      "google-site-verification=mFdMlamOogHV4U7WGNYRd55OvljoEx7M_wgpb7zHzfo",
      "ZOOM_verify_rSExBwd4QT2vT9dfq9-UrA",
      "zoom-domain-verification=ZOOM_verify_228704ccef81496484bd5bd4359389cc",
      "notion-domain-verification=YflTDyf5nncjFK4D85Nsh38ufawi0ExsoOTUzXu9NpT",
      "apple-domain-verification=zVdJnsxkD6nX5XCL",
      "MS=ms43041516",
      "linear-domain-verification=391958",
      "mongodb-site-verification=DkQRVTZWWUX0i14d4YZddicK0SF4Qc1L",
      "v=spf1 include:_spf.google.com include:spf.mtasv.net include:44092442.spf10.hubspotemail.net include:amazonses.com ~all",
      "cursor-domain-verification-jkgerh=fYGswH2He0dJj0DekVjoNvFKi"
    ],
    "ns": [
      "tim.ns.cloudflare.com.",
      "zara.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:re+1790296a475d@inbound.dmarcdigests.com; aspf=r; pct=100"
    ],
    "caa": []
  },
  "figma.com": {
    "host": "figma.com",
    "latencyMs": 376,
    "mxMs": 127,
    "txtMs": 217,
    "nsMs": 350,
    "dmarcMs": 89,
    "caaMs": 104,
    "mx": [
      "1 aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 aspmx2.googlemail.com.",
      "5 alt1.aspmx.l.google.com.",
      "10 aspmx3.googlemail.com."
    ],
    "txt": [
      "drift-domain-verification=1dcdd2801b99b27623f8d35030ff747cc591acd43ff39054869a54dd645ee0f8",
      "zapier-domain-verification-challenge=eb661d6f-ce23-49fa-a618-3f0f99e90ca8",
      "figma-domain-verification=39be13b4a7b58a195f2f21f08e89010fd0e725ba1486664057a14988dac09557-1744290303",
      "apple-domain-verification=1IOgJXKcT9knvlrK",
      "ZOOM_verify_vCQSjij2TCG8TawaqXfiMQ",
      "adobe-idp-site-verification=8761b40fa7a309149c45c025ecf2d2eea8fb4ecb489194cce3e2efede17c781e",
      "notion-domain-verification=geo971ObbpRnpoT5ZZ73OOXXFxDMUKS0v5PdfY2W20M",
      "google-site-verification=HaMs8wg-gbgQs2hFJuwU_ciNQK_YobMtJ5hizbD2BZQ",
      "google-site-verification=nB1tDMUrIaTGOd9dydIEsFV5x1dbAIouhQ0VutHrzlU",
      "docusign=f6914af5-107a-4dfa-9793-e34a09f627f0",
      "segment-site-verification=z2vlLwo9wlSRgpA1gJtKG7Cf7hXGU8ck",
      "cursor-domain-verification-cvxp0h=ZYVC7GrCWXWBT8QrWSy3lnmoH",
      "google-site-verification=A9O3cWeQxmKPiLAY-3s7WfVVpktBZCTxlIMU-eDz5Xs",
      "twilio-domain-verification=6fde6edbfa6565710633cad4ef9e6f16",
      "1password-site-verification=LUTCLEML6JDMHACYUXWAJAOV74",
      "launchdarkly-domain-verification=6e258748-cb0a-4cc4-8089-3bc7cb20e878",
      "stripe-verification=60dc440f0fb540a3a80e4bb56aa675cd75849fd66b427bc012ea67e1f2f4d026",
      "atlassian-domain-verification=oDxpYa6fakpgoavsUf0n1AppTm13MnKzy2d01eAF1xtr9jA58AKXqtjU68cCkFtJ",
      "google-site-verification=56-T7QBpEBj_eJAQEeNBiiDaKx2ylEDgBH0heMnXYkU",
      "MS=ms46247837",
      "shopify-verification-code=W6bLm0nIDEt0NPjQ0RiAjioCy5vKJP",
      "dropbox-domain-verification=u0lztjyam5gd",
      "anthropic-domain-verification-4rt01s=L6y4AArUwEXaF4KxpmWGKAKXI",
      "wiz-domain-verification=cf7889d49aaa81b869ae25fdca5d98760b6e62f8b3dcdbd31428f6766df6df59",
      "linear-domain-verification=5wvb3h3uh9xv",
      "MS=ms23440957",
      "google-site-verification=RGkyUdk1Vglm9VUITzietBk9EpJLNF690eAPGADZAO8",
      "postman-domain-verification=210f61d6c10b3191b254a11856eb960fbca3f02290a007849d4da5460f94b5b3ed2639e6774646700ed3d901432cba790f80b29f3d9d0e44614a53d72553ab0d",
      "google-site-verification=TUp2QwBcCejFVJKwyvEFK4yMNoQgQy5W0cIvuf66Mvs",
      "vercel-domain-verification-8yd2vn=8phcrDSXJl62BgJi2TzM2AEok",
      "stripe-verification=E34C635DB81C09C3DB472AF2F6A6AA9C9BD6E615BB4987601C23914790BDE50C",
      "cloudflare_dashboard_sso=9b4d3b2aa5748ef37a36cc90e9b58d2e",
      "v=spf1 a include:_spf.google.com ip4:149.72.216.165 ip4:167.89.79.69 ip4:167.89.87.53 ip4:168.245.25.177 ip4:167.89.97.206 ip4:159.183.18.38 ip4:159.183.180.1 ip4:159.183.180.131 ip4:159.183.180.183 include:mail.zendesk.com include:mg-spf.greenhouse.io -all",
      "openai-domain-verification=dv-JGOTRvDBX9eV2Gk8RyduugId",
      "google-site-verification=rCFXO7IrgLapurW3LCjK3g10AK27Mu0dMoqL-0yW8wY",
      "mongodb-site-verification=sjpVUW9hVx0Fo7xU1OggxAwNUJIEbFXt"
    ],
    "ns": [
      "ns-1239.awsdns-26.org.",
      "ns-326.awsdns-40.com.",
      "ns-912.awsdns-50.net.",
      "ns-1657.awsdns-15.co.uk."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine;"
    ],
    "caa": [
      "0 issue \"letsencrypt.org",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"amazonaws.com",
      "0 iodef \"mailto:security@figma.com"
    ]
  },
  "vercel.com": {
    "host": "vercel.com",
    "latencyMs": 418,
    "mxMs": 138,
    "txtMs": 350,
    "nsMs": 120,
    "dmarcMs": 98,
    "caaMs": 97,
    "mx": [
      "1 aspmx.l.google.com.",
      "10 aspmx2.googlemail.com.",
      "10 aspmx3.googlemail.com.",
      "5 alt2.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "google-site-verification=J9NjkBE_oybWpa-OHAkV0VjSjIvIBMfp83tdsQCzxK8",
      "carta-domain-verification-wnnawd=jFGjeToDS0JE6iRBOq79AjxaD",
      "ZOOM_verify_iAqiiWW1TdK-GwbJI7qn1g",
      "loom-verification=5698251381",
      "notion_verify_82^tYP%}6Q65dbszXu>V?@~stLe]Cm3Dmn8rqe7DZgT1m3o!+PyEbv+Jx04rb%v67BtbG>",
      "stripe-verification=D353787AECFE3E8DF14A07DF171A7A0529DB83B8D7CD0C5FD89A9C42A255E38E",
      "mixpanel-domain-verify=3069307c-7d73-4581-880a-1b61267d06cb",
      "apple-domain-verification=80dYVZTf3bf7C8H5",
      "v=spf1 include:_netblocks.google.com include:_netblocks2.google.com include:_netblocks3.google.com include:mktomail.com include:amazonses.com include:sendgrid.net include:_spf.salesforce.com include:spf.mtasv.net ~all",
      "docusign=8a27eabb-2ba5-4820-a148-36b0ac9f592b",
      "h1-domain-verification=DmNbUeH65JZUKDLixLxWCEfvFiJcCP6sSR3ymQ3MamqmMN2K",
      "remote-domain-verification=8be9341d-2ab7-4de7-a26f-68c6af2b30ac",
      "docusign=589bb007-2665-4084-b839-9874df0da0cf",
      "box-domain-verification=968b9e475ce3f9a3bf3a2436eed2cd67082d8312f5e6559eaa7e1d1514fe03aa",
      "stripe-verification=69ef655819f74eb6f93f9f7388273112ee8c2439b35502785239d3bf076af574",
      "stripe-verification=923c7c6074dc94f4b22136b4236a1dc5433a3276b5fc981799771f781d7a6058",
      "stripe-verification=8ff198a026ba2920fd8f4e45bcc499573d1a342596c6f0f18f3eae226bb8173a",
      "cursor-domain-verification-f3eygw=YMP9VK0KY2xhJrRKFMpkkyhv1",
      "anthropic-domain-verification-08hmep=rIoWryrKgeXgTzXsASQqNA99q",
      "MS=ms81951275",
      "stripe-verification=e6c56a2c1de7a8a001d69362c33e8ee39536606dae859f9e5fef982ecd102696",
      "openai-domain-verification=dv-RrobMXwsu06yBo22YAOsZdxP"
    ],
    "ns": [
      "ns2.vercel-dns.com.",
      "ns1.vercel-dns.com."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; rua=mailto:df9481016e14030@rep.dmarcanalyzer.com; ruf=mailto:df9481016e14030@for.dmarcanalyzer.com; pct=100; fo=1;"
    ],
    "caa": [
      "0 issue \"sectigo.com",
      "0 issue \"globalsign.com",
      "0 issue \"letsencrypt.org",
      "0 issue \"pki.goog"
    ]
  },
  "hubspot.com": {
    "host": "hubspot.com",
    "latencyMs": 450,
    "mxMs": 80,
    "txtMs": 350,
    "nsMs": 135,
    "dmarcMs": 88,
    "caaMs": 140,
    "mx": [
      "1 smtp.google.com."
    ],
    "txt": [
      "DirectFedAuthUrl=https://hubspot.okta.com/app/hubspot_globalincentivessolutions_1/exk23eim59e92bAmG0h8/sso/saml",
      "google-site-verification=0msnYMjxgKXxDJXEIP6WB4AA2HVYl6Sz2Cy541f4ono",
      "MS=ms42818833",
      "google-site-verification=hN2qgnvz-VyYXBoCdrN1ZU8Ye8F83DmhBJM2C0j43OE",
      "docusign=b8eb1a73-67a0-4d84-9cb7-ff7955594935",
      "google-site-verification=P7ETKNIUHAbZHGHRwCOz3PZtuNT3JQsqGG-Ts73Ghrc",
      "zoom-domain-verification=ZOOM_verify_11b35b16cffa4c4894dae1d52a2ba70d",
      "jetbrains-domain-verification=6wsnrpm2pm69y3g6fkvkl2q7p",
      "apple-domain-verification=yMRAjA0cp0ZxAXJO",
      "atlassian-domain-verification=9kU4xvGQ0TxzwX3dE2ZFQB4GupiUht3zfn/4MpU9qfoo9Ey6PtutBpmY4qXEI5S1",
      "canva-site-verification=2q1KYRxYvE35Tv1_-IhwKQ",
      "figma-domain-verification=bef84396f3e4cb85b725797741f877f11d488b4c7a9cdedae83095113760926f-1779377082",
      "h1-domain-verification=Xb9onaruo7KoR9XNxCyu9vUNz7rPj4uYMiteXKXLWjYs1Sy4",
      "openai-domain-verification=dv-G88hh2dhtm5VMPUchR7fh0l2",
      "cursor-domain-verification-rwk4xw=OZwu8mpJLbNba7XK1N5NgByXg",
      "perplexity-ai-domain-verification-8pz9q0=aqH5i42XX8tt9M9RUNxN3p5E0",
      "google-site-verification=J9pq_P2VWxNeuYsXn4sCdHCCTcnYPMGEjt0EjVwA85g",
      "adobe-idp-site-verification=67b8fd17615e71f28b3fc9b31fa84e8671d0fc28c4a80c23cef37c22f26a059e",
      "google-site-verification=kJC6kA1mklSsAWS9kJ--0uRIdsMfupq6NoM3Jf2udf4",
      "notion-domain-verification=euLOro5jKUiQOYF1d4lIqxb7g6ZiuvCw2FceiUH0HXL",
      "stripe-verification=e499b7aac3e600c9cda9629ef657da9a1ea6cd57ce5e7e138cdeeff98419b3ff",
      "atlassian-domain-verification=znAKxFvnc6Sp4Vrf/Q8BIiqYFzh8awjMd8bRRibzNLriS6CnZy/sepMsnPHgVU/P",
      "google-site-verification=rwNRWYjcqZUsYDG1huk_dIsBRCfOesjoHPT5wh4_5lg",
      "google-site-verification=J2I6jE_EJoX1m4waFuwZdKBpo7HLDNQKMfsvDUB2R4k",
      "v=spf1 redirect=_hspf.hubspot.com",
      "google-site-verification=34o128itK1GOuGXGt8QI8801Nj5iRn0bfxAsfokLjOY",
      "zapier-domain-verification-challenge=6da904b8-8498-4ea6-bc47-a7d3e3761143",
      "google-site-verification=4S-EduW2OFChAhn0kW_SjNR8vrLW_kQQsWp7ZuXn6Xk",
      "google-site-verification=125dhZzE7NHja1SJMBfKB-vGsx-WIdbQlVFXzuzUINU",
      "hubspot-developer-verification=MzVhYTQwYmUtN2UyZS00MGE4LWJlN2EtMzQ0NGQwNmQwNTg2",
      "notion-domain-verification=rKp4ejOtXzT56pUPhDP055mlhuyk1WnV6sLXocG3yh1",
      "onetrust-domain-verification=99a8a3a51efe4a8fbd72bd2e15a76f1e",
      "google-site-verification=ABe5u8RlH_DrBbo_5ldvZW2glM-SCyFy-bAirhxNjic",
      "status-page-domain-verification=m19bvpv5sk0s",
      "gamma-domain-verification-nk83x4=j2pTmz5GZXYa8LBaN0fn6LkDf",
      "openai-domain-verification=dv-tkdJ2BeBSodzZLfRQMyFwfp7",
      "facebook-domain-verification=v0z7wt3tvx72qwt80eu2sf2z7zb9yi",
      "jamf-site-verification=_w9STFpd00fVWflCPBYyjw",
      "google-site-verification=7O-Er1i7KamWdCyhOsZC2dhVEHqNxGWgrBkQ-CgOFXA",
      "atlassian-domain-verification=J3f6YdOOu6/tNWzA7xI39Nqm5B5qOZ0ayDbcEHv5nntPWOkwTUQ3Fs6ha4CtCD4v",
      "google-site-verification=ULhWgbGcguDpe6LuicAUc0CpIkFGccp1YmucGWoeut4"
    ],
    "ns": [
      "jerry.ns.cloudflare.com.",
      "yolanda.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1;p=reject;pct=100;rua=mailto:bdlk5ayo@ag.dmarcian.com;ruf=mailto:bdlk5ayo@fr.dmarcian.com"
    ],
    "caa": []
  },
  "ramp.com": {
    "host": "ramp.com",
    "latencyMs": 450,
    "mxMs": 90,
    "txtMs": 350,
    "nsMs": 119,
    "dmarcMs": 96,
    "caaMs": 125,
    "mx": [
      "5 alt2.aspmx.l.google.com.",
      "10 aspmx3.googlemail.com.",
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "10 aspmx2.googlemail.com."
    ],
    "txt": [
      "google-site-verification=KtYg4yrqAw8DkBVBvcUSjNnGmuhJG0vUsL6Fq9CeCHk",
      "1password-site-verification=OVS463J4IFEJPFWFKMXFTFOVBI",
      "stripe-verification=b1ce8a345b9492992d32eb9947be0d84d8c0e733bb7051a4db50e1db31a12eb4",
      "segment-site-verification=fbWJneqnlNsx3dO1A5QocGkjNG7kh8U9",
      "google-site-verification=lfhUvDkVHbIjIW99h2Cv0WO_crxKGL4Ub7seFluiDQI",
      "jamf-site-verification=QnzsqXAf1ZKix_hx4pIUvQ",
      "cursor-domain-verification-rcjrr6=asyeWbgh4dGc3lh0p5q7urVOc",
      "atlassian-domain-verification=Ca0ia1G5KXtpBbnp29mIwxT0pPaNS3Uy6kO5owCO6L738Psfp26yWJ9IzjX5taOl",
      "stripe-verification=D05652D162A2D716C7E69A5EF30D8ECEF4F618C06A08183D27BF721128872777",
      "stripe-verification=639a095700b3807e4ed7d2a0c13b953265c5b9a87e9b5a4c582f867308d3129f",
      "zoom-domain-verification=ZOOM_verify_534330f392094849810fbf8a7e897d4e",
      "notion-domain-verification=UV5D6whBZEtsdKrhREvhUmgDoqUdL8x8g1MSYUtZTle",
      "zoom-domain-verification=ZOOM_verify_426bc7ba8e304c2cb925dae75ab50fd1",
      "v=spf1 include:20122812.spf10.hubspotemail.net include:sendgrid.net include:_spf.google.com include:mail.zendesk.com ip4:34.197.67.5 ip4:44.194.118.42 -all",
      "slack-domain-verification=Q3QyQeYHdgWgLA5DMnWVpmbWUABXQaFOD5QWZ25W",
      "stripe-verification=790123b77db643325328a97fbfd5d4db6f1ca57e1b9561b3f53e802a3c6d97a7",
      "adobe-idp-site-verification=ceecf3228a453ef77e14d86416a2def6761405aa333dae57427c8341a7a17383",
      "google-site-verification=H7VFUOJRPEivZLjW4ppoFTl5M4xOkcRZRN5_TPDfygw",
      "anthropic-domain-verification-2dsdh6=vYh29Nakn6m1Lzw1cxA8ACAO5",
      "openai-domain-verification=dv-P2UzEd8dNmLIWgmtY5YbqJe3",
      "MS=ms96379063",
      "stripe-verification=86D13AC9795FE2D8DC46B00698D95698387CF06616F7A0B8E90562A3036B2D7F",
      "google-site-verification=gx49kwyeFu-94rv2fVApUSy-Mo--xqo6xPh4I3_VHdk",
      "perplexity-ai-domain-verification-hrwyd8=sE349zHHxD1aQtmKcLWTmtdoO",
      "ZOOM_verify_VmLgMK6ITsexsNfSMzmQYg",
      "h1-domain-verification=Kbb4v5sPX4hKN6eMT9VirvgAvcXA5SyNEu3pCH2JnJN5eqbF",
      "apple-domain-verification=5qUz2Fu7dDfh0J5d",
      "stripe-verification=26fe166e366b757d543421a42d49873ff854dab6c2c52c0a5dcfa88f1d0de0b7",
      "linear-domain-verification=597437"
    ],
    "ns": [
      "dawn.ns.cloudflare.com.",
      "joel.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:b072993411e9453788fad08f6bfda20b@dmarc-reports.cloudflare.net; pct=100"
    ],
    "caa": [
      "0 issuewild \"awstrust.com",
      "0 issue \"amazon.com",
      "0 issue \"comodoca.com",
      "0 issuewild \"amazon.com",
      "0 issue \"amazonaws.com",
      "0 issue \"ssl.com",
      "0 issuewild \"comodoca.com",
      "0 issue \"amazontrust.com",
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"awstrust.com",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issuewild \"amazonaws.com",
      "0 issuewild \"amazontrust.com",
      "0 issuewild \"letsencrypt.org",
      "0 issue \"digicert.com; cansignhttpexchanges=yes",
      "0 issue \"letsencrypt.org",
      "0 issuewild \"digicert.com; cansignhttpexchanges=yes",
      "0 issuewild \"ssl.com"
    ]
  },
  "retool.com": {
    "host": "retool.com",
    "latencyMs": 450,
    "mxMs": 309,
    "txtMs": 350,
    "nsMs": 80,
    "dmarcMs": 303,
    "caaMs": 234,
    "mx": [
      "10 aspmx2.googlemail.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 aspmx3.googlemail.com.",
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "jamf-site-verification=Qcq5CvrZGeqf3sIBrHhn3A",
      "miro-verification=fbf0154c92cb09cde5d6323966ff19935f8c6242",
      "slack-domain-verification=ebypc6f3kAhsCyerNNYdVyDJVK3xQgI2JrN8vQzM",
      "apple-domain-verification=OsOtdLk5OeCuTEM2",
      "google-site-verification=KsJoiCtVWQGKcjLO5z8r6OZAip1xY0GjlQjr3tDiwV8",
      "google-site-verification=qrNwmveTzjFZwMQUq9bwfmut2j2pKLFt8ZQkuMZCK5E",
      "openai-domain-verification=dv-KVOtNAGsNakNJGLe5r3mwjkb",
      "linear-domain-verification=897h9sp67b3c",
      "stripe-verification=8b8a909f348ababb58965e4ae639c18bf3fdd20d92af026b7f07cd193187489a",
      "h1-domain-verification=WsPyizAcQXcuz6nBt6dB6tSJMj77CHSVnUyGmMPffdhxLgFi",
      "ZOOM_verify_ILs31epWM8OCzr7CnKSsTI",
      "hubspot-developer-verification=NTJmOWVjMGUtMTk3My00OWRkLTk2ZTItMGNhMTYyOGI0OTA0",
      "openai-domain-verification=dv-fov1AJeoiZoLUfHx9hILCCid",
      "v=spf1 include:_spf.google.com include:customeriomail.com include:mg-spf.greenhouse.io include:7660877.spf03.hubspotemail.net include:_spf.salesforce.com ~all",
      "google-site-verification=tBizT4Db2OqaZ65xhYDovtbF7R3XNFyjBM1ILZfIiOk",
      "google-site-verification=WSx6o2gMx8hD-5rGAnlE6r-mL0ezhSTM9uM_z1w1Fyg",
      "anthropic-domain-verification-yt2xvt=9WbJMKOnXTepiGPkaUTQSv0r2",
      "google-site-verification=dmB8RulI12xnmwkCyNgdR1IntKXMpRJvkUIfqWQxV1c",
      "atlassian-domain-verification=YL1NZiS8UebACO4NE66zLHrQRaEFRVt6etXC8aUbEUhODwylULUpPfOKZHNjA8cZ",
      "facebook-domain-verification=dblx51we00sv4a1gsja35ewrv3yxrp",
      "MS=ms58948195",
      "cloudflare_dashboard_sso=e535b6ad3e1709fb6939979996be106c",
      "cursor-domain-verification-3yr5f3=ylD6LL4ELGuUGlgnse1rnIAV6",
      "stripe-verification=e226b8e9b129c668673f75a6b14092f4ef1f933e8dd9cdfe29402cbbc9a11ecd",
      "loom-verification=6341226471"
    ],
    "ns": [
      "demi.ns.cloudflare.com.",
      "rodney.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:gkgfdnke@ag.us.dmarcian.com; ruf=mailto:gkgfdnke@fr.us.dmarcian.com; fo=1; adkim=s; aspf=s;"
    ],
    "caa": [
      "0 issuewild \"comodoca.com",
      "0 issue \"digicert.com; cansignhttpexchanges=yes",
      "0 issuewild \"ssl.com",
      "0 issue \"amazon.com",
      "0 issuewild \"digicert.com; cansignhttpexchanges=yes",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"comodoca.com",
      "0 issuewild \"letsencrypt.org",
      "0 issue \"ssl.com",
      "0 issue \"letsencrypt.org"
    ]
  },
  "webflow.com": {
    "host": "webflow.com",
    "latencyMs": 450,
    "mxMs": 311,
    "txtMs": 350,
    "nsMs": 85,
    "dmarcMs": 312,
    "caaMs": 272,
    "mx": [
      "1 aspmx.l.google.com.",
      "10 aspmx2.googlemail.com.",
      "5 alt1.aspmx.l.google.com.",
      "10 aspmx3.googlemail.com.",
      "5 alt2.aspmx.l.google.com."
    ],
    "txt": [
      "stripe-verification=4a619994910710fc7d530a0db04a8dd60ff6e79a9f72f97e28177a2f32951174",
      "stripe-verification=081188df8f2b18461958e266de4b6e0c3a5c51f3d4c570653675af0c55053d84",
      "docker-verification=f6eb7150-2c4d-42e3-a1d5-a71ed7b41947",
      "hubspot-developer-verification=NWRmZjRhNmYtNzAzNi00MDZkLTgyODgtZWMzMjIzZTUwYzJi",
      "docusign=8205d05f-50c2-4f88-b454-f5ced0363215",
      "dropbox-domain-verification=hhwd9eo2aak2",
      "onetrust-domain-verification=cf4f0c9e0a544dcf8c4d5077ad4cd03e",
      "openai-domain-verification=dv-5HdMPAlHXfCAoIOEkUTaVhGz",
      "loom-site-verification=f10b939df67b4d06a42dadb2c7b3ff43",
      "google-site-verification=gnS0BQdO-D-SkJcoX63trfNAsXojXAeFjUnL7ZSinlg",
      "facebook-domain-verification=wim5aiikqmubjhpgjlea0grlcy4arz",
      "drift-domain-verification=bec89e0da98bf36f6e5c3d99bddaf800d78f7c6a697112bd1a16160ca0f28ef3",
      "linear-domain-verification=kejfhj7nu55m",
      "atlassian-domain-verification=vyA0bNKYZHNbZ9LbbOu8Aa28WajPCCJ53qO9/idxMUDkdOdta9hrFrutCiOK000q",
      "postman-domain-verification=f6a7d2f52435f16105a25c66f173054e9db7d2e4e7bacf4fda44e9c585f7d7ab7dbad2a08f8acf7c8d195ce56d12b1f99f670d930ff5b08b581fda9bcaae0343",
      "google-site-verification=3xpiScIbxMGgY_V5bYXY3JDJORGlv5nmA2tQmE5QxSk",
      "remote-domain-verification=c86c15b2-88e3-470c-963c-c2ba01190ed6",
      "v=spf1 include:_spf.google.com include:spf.mailjet.com include:mail.zendesk.com include:_spf.salesforce.com include:mailgun.org ?all",
      "mongodb-site-verification=nAdRq1BV7wGB1U3IAgrrJlUD2vAPZQHQ",
      "miro-verification=c52af6e00d431e8c515bc6889548fefc20cd888e",
      "apple-domain-verification=JyJNP680tZLN6J8E",
      "jamf-site-verification=dkoLzLTQPiBnSg2osl_ItQ",
      "segment-site-verification=s002M3sGMlRXc1kaK40eXaRqerGhLlpZ"
    ],
    "ns": [
      "ns-344.awsdns-43.com.",
      "ns-1722.awsdns-23.co.uk.",
      "ns-958.awsdns-55.net.",
      "ns-1078.awsdns-06.org."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; sp=none; rua=mailto:xeysssli723@inbox.ondmarc.com,mailto:dmarc-reports@webflow.com,mailto:1901099@dmarc.mailgun.org,mailto:eaa0e9d1@inbox.ondmarc.com; ruf=mailto:xeysssli723@inbox.ondmarc.com,mailto:1901099@dmarc.mailgun.org,mailto:eaa0e9d1@inbox.ondmarc.com; aspf=r; pct=100; fo=1; ri=3600"
    ],
    "caa": []
  },
  "airtable.com": {
    "host": "airtable.com",
    "latencyMs": 444,
    "mxMs": 82,
    "txtMs": 350,
    "nsMs": 117,
    "dmarcMs": 87,
    "caaMs": 135,
    "mx": [
      "1 aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "facebook-domain-verification=gfg0qo2au8cywd132m0itehi8rqhfq",
      "google-site-verification=DXt7gC5fDi-TwbqBj4qhJ0xZolvejBEbmsnmAWmid90",
      "cursor-domain-verification-7etnx9=AnyVPVFCmQJv6S6Hy1hH9cMUx",
      "drift-domain-verification=25a66e35596d2f8afdc380e147dc2c84a92afd4020ca912c4eece0fe0ba31b07",
      "google-site-verification=jCY0WH76zs_XUIsPN-CpVMrGxoER14S-qmba5HB-NOw",
      "stripe-verification=528727982b9408fcfaf4799d022aed98e6fe59f7bd19fb80c19eddf770808454",
      "google-site-verification=yvhp-gxMyp-JZnuAm8Jx_EEoEjdik7VFz-wCpC4fklQ",
      "onetrust-domain-verification=08cafae7e510435994fd87812abaa805",
      "MS=ms57543645",
      "docker-verification=d352c009-156f-4f43-a6c9-19c62d5f7f39",
      "zapier-domain-verification-challenge=8ee12b84-1c1e-467a-bbbf-a8f5f30f442e",
      "google-site-verification=7OYI2dFV51swegn-yfn7A9M6JKMyCLwnwVcoHriMkgw",
      "google-site-verification=euX05KyKBY2XRY3sMd51MBgkLgWSDt-D6HxEPbJZE4E",
      "v=spf1 ip4:159.135.229.248 ip4:159.135.231.62 ip4:69.72.44.244 include:_spf.mailgun.org include:_spf.google.com include:_spf.salesforce.com mx ~all",
      "cloudflare_dashboard_sso=c69d6361128a7dad5039e5b76e9b2cde",
      "postman-domain-verification=403414135fdd4de22ea8e6924a70b46d821cf0de2e9555c4b96e41c60231c9d84c37489d47b347411f991b446b0a7e0050b0bbff390999842ce3cc8c11cf8a93",
      "atlassian-domain-verification=SEoCkU1vByxZ6STi0tknyHIzfSDxB1F6wGGf/phI3fHsyIuu4doRXS/fXd0oadkC",
      "google-site-verification=O-kfeG0vtUgAjQYn-gDpWkYWb_Kl8f3z9OjKswYlDug",
      "openai-domain-verification=dv-cLdaKW0SF1WwsRiJz5GPTU3z",
      "docusign=48aed6b7-99ce-449e-b576-0e32ac39a3ca",
      "apple-domain-verification=p7c2orfu38a1od5v",
      "box-domain-verification=7b0f06dc1db321da4355e0a57264582ef993ea8d5ec6a6a535c0da1fbb3716c4",
      "jamf-site-verification=rHp6jc3H-3QFQbAJCz28xA",
      "notion-domain-verification=yr01MQ5ctxq9dtB8GWclxxKcxU8mYxadUGyRsqKJdEh",
      "google-site-verification=AqsnhsVuEKjGgLyc8RXu6W3IPYDj-805B5Ofrt4ubp8",
      "google-site-verification=dKKmkVVrUbTHz22G3Mouc0xGoi_asVZMFspACVKmJoM"
    ],
    "ns": [
      "ns-447.awsdns-55.com.",
      "ns-1069.awsdns-05.org.",
      "ns-685.awsdns-21.net.",
      "ns-1899.awsdns-45.co.uk."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; sp=reject; pct=100; ri=3600; rua=mailto:dc7a0f9c@dmarc.mailgun.org,mailto:b38def86@inbox.ondmarc.com;"
    ],
    "caa": []
  },
  "clay.com": {
    "host": "clay.com",
    "latencyMs": 450,
    "mxMs": 350,
    "txtMs": 350,
    "nsMs": 121,
    "dmarcMs": 172,
    "caaMs": 104,
    "mx": [
      "10 alt3.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "slack-domain-verification=I0OrbUEwHzkRFlCEpzU1YwoBQs5jvC93udlQWW4E",
      "google-site-verification=CE52gBElBQ19QPqXxn1BsoAFU0p8ZvJX1IaCuRnSo2k",
      "anthropic-domain-verification-mhxb8y=7MN9Jhi7JYQQsOusi0bIxmPX5",
      "openai-domain-verification=dv-nWX72VuMPgSCGlJPdRqLmEdk",
      "cursor-domain-verification-gebr2h=nPW9HwmZdnPLmwFDgp4nhEF00",
      "ZOOM_verify_nW6rYX4qZQ525Z0K8Pmqh6",
      "figma-domain-verification=9a0e6213628e1c76910d42d58409b0d9c575a2455ad4d657b903d73b8a82f6e8-1763571780",
      "v=spf1 include:_spf.google.com include:_spf.salesforce.com ~all",
      "google-site-verification=Ac9ICFO069tJQBA0G9e239cIAMspt-6dxFNN8OoceBI",
      "notion-domain-verification=QjTDzca3rvTadoeP8wpSpcGdsaoSGb7KStl4rmtWmNr",
      "MS=ms14766655",
      "anthropic-domain-verification-5h3n44=dBgR1sHttJP5dkQ8i1MB8Qz0K",
      "openai-domain-verification=14059401",
      "linear-domain-verification=2cx9g33ux7z3"
    ],
    "ns": [
      "ns-245.awsdns-30.com.",
      "ns-906.awsdns-49.net.",
      "ns-1398.awsdns-46.org.",
      "ns-1996.awsdns-57.co.uk."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; rua=mailto:qzf9tud5dj@rua.powerdmarc.com; ruf=mailto:qzf9tud5dj@ruf.powerdmarc.com;"
    ],
    "caa": [
      "0 issue \"amazon.com",
      "0 issue \"digicert.com; cansignhttpexchanges=yes",
      "0 issue \"letsencrypt.org",
      "0 issue \"sectigo.com",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issuewild \";"
    ]
  },
  "gymshark.com": {
    "host": "gymshark.com",
    "latencyMs": 450,
    "mxMs": 142,
    "txtMs": 350,
    "nsMs": 350,
    "dmarcMs": 125,
    "caaMs": 111,
    "mx": [
      "10 mx07-005a6901.pphosted.com.",
      "10 mx08-005a6901.pphosted.com."
    ],
    "txt": [
      "figma-domain-verification=a4133d2b7c4ac176c0d56aaec43c8e904a85d74e67f8700dc2506c88f4a8ae82-1790691390",
      "openai-domain-verification=dv-VLy9cjd7DZMF3OxjipLh0mHt",
      "google-site-verification=2JmLjOtnXSgYTSKyIGQTHMHBGpa22zJ825w-hTOmqHE",
      "atlassian-domain-verification=T0oWTcuY8b8iYmfhPqFYyFoPGkxmQpFBjKARY0pVpnDUYfjnqsBbywHQ0L+VsEv2",
      "ZOOM_verify_GCmrKqPkS1mEVoY35z5rIQ",
      "onetrust-domain-verification=4ccea19831264c1f958fae84cc296bfa",
      "h1-domain-verification=W7p2RaCvGm3onVNmcc7p4SRKTiKKKgY7ZmhMyvrnWtqhvjvG",
      "google-site-verification=UVZ1Nc8NFiwayK-khMN5HKaekok8xGL9dCAOBWYTNt4",
      "apple-domain-verification=2iCba3NvREeEGLrD",
      "adobe-idp-site-verification=6f9c128b7de6d610f59b8e09d0c6e17bb8c2c358c79ec9dfa0f8ff7e58e73a22",
      "MS=ms54108504",
      "anthropic-domain-verification-74qaph=FnCteEsONVLuyjhINanwtbu5C",
      "google-site-verification=B3tDbKfzDdQeY1e4xB-sZF18_TR3jIqXLgzYBQ-ukPQ",
      "apple-domain-verification=JWo0Djhy8Jy0iu_utt8sIu6mlQfg-5DfqEETTT3nqbw",
      "v=spf1 include:%{ir}.%{v}.%{d}.spf.has.pphosted.com ~all",
      "facebook-domain-verification=srgiv2xr8n7xzcmhf8gc0orab8rtnp",
      "notion-domain-verification=WcA8UTdOTyNpyXrluvg0ClvAPptfcgkiuY0qWVHxzht",
      "google-site-verification=N6DjWtF6eBrBSqctUyDb2-kL614YNLYvRvM824heRI0",
      "jamf-site-verification=XbthS_NS5m1qdusP6goeLg",
      "mixpanel-domain-verify=6797d266-7add-4b89-a2ce-1b9bacafd40b"
    ],
    "ns": [
      "ns-1622.awsdns-10.co.uk.",
      "ns-947.awsdns-54.net.",
      "ns-294.awsdns-36.com.",
      "ns-1444.awsdns-52.org."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; fo=1; rua=mailto:dmarc_rua@emaildefense.proofpoint.com; ruf=mailto:dmarc_ruf@emaildefense.proofpoint.com"
    ],
    "caa": []
  },
  "glossier.com": {
    "host": "glossier.com",
    "latencyMs": 450,
    "mxMs": 230,
    "txtMs": 350,
    "nsMs": 146,
    "dmarcMs": 273,
    "caaMs": 106,
    "mx": [
      "30 aspmx3.googlemail.com.",
      "20 alt1.aspmx.l.google.com.",
      "30 aspmx2.googlemail.com.",
      "10 aspmx.l.google.com.",
      "20 alt2.aspmx.l.google.com."
    ],
    "txt": [
      "miro-verification=3e45756912d56d2e900634b4595dce1d6b7c2ff5",
      "google-site-verification=_fQ4cuLrIAwed7medWswOf-pH_3wWxYMQcc-3XmhQs4",
      "stripe-verification=de5a0a999cba25aff482c390a6734885156463fb1e41045b8845016bc941e611",
      "google-site-verification=SAR6LwagmTqwph8i1rUHK-L-DXcONCPn2wSt1P0Auqw",
      "google-site-verification=rxzr5X3kOWcWXZ7pIfdiDSJTEUTWWY7ZNK0WENiZw40",
      "segment-site-verification=Spvd0xOkdgImbIGm3qFsnAlWYSe5VOSM",
      "stripe-verification=303ed2b7936a19cfa85a0df4455d323a4fca143eb2858d13adbcbecdd91da462",
      "v=spf1 include:%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email ~all",
      "anthropic-domain-verification-qvtew9=Pgth6t9INDyWchjGkfv7JE5Ba",
      "jamf-site-verification=9lGMKRyd1dJT7FAFPmZxbg",
      "google-site-verification=MDrH2tc0AZu243TmQXE_Q99pcH0BPyLHKg-KolyEvw0",
      "ZOOM_verify_Zq39Zk_eQ_CPF75oAJOx4A",
      "google-site-verification=V7tdGaaSh1KhOBoPS3KxWBSGTrb-kvva2Pi3Sf_KbuE",
      "google-site-verification=IA5DZtg96rCQKVG26WV8j71irx8oyzHunpuYHoDncH4",
      "dropbox-domain-verification=blqrddqr7y8z",
      "onetrust-domain-verification=0ca018c3749d42bfb07250b87485d26c",
      "shopify-verification-code=jmB03paWI8RHD9zzgcOEelizxhdn7L",
      "miro-verification=404cbf49b62824166e22b51b43b8a2525b5187a6",
      "atlassian-domain-verification=9VPry9H7DUK/pyM/seOn2oYh7YZVeTm3eTjhT/lKpZLc3imKjD8FrT8D1UMzldyw",
      "apple-domain-verification=JYDlMr06cbovHzpK",
      "docusign=a92596d5-3a0b-4e53-b0d2-ecdfc090f6e9",
      "airtable-verification=e692902c058d3d29bcc1c9a4dae1dcd6",
      "google-site-verification=OFanMuGGmxbiQq2z4ysO4tdx2oMlVww21TGqOxI1750",
      "klaviyo-site-verification=Sn6eFZ"
    ],
    "ns": [
      "norman.ns.cloudflare.com.",
      "jocelyn.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:dmarc_agg@vali.email"
    ],
    "caa": [
      "0 issuewild \"ssl.com",
      "0 issue \"ssl.com",
      "0 issue \"digicert.com; cansignhttpexchanges=yes",
      "0 issuewild \"letsencrypt.org",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"letsencrypt.org",
      "0 issue \"comodoca.com",
      "0 issuewild \"amazontrust.com",
      "0 iodef \"mailto:disclosure@glossier.com",
      "0 issuewild \"digicert.com; cansignhttpexchanges=yes",
      "0 issuewild \"comodoca.com",
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes"
    ]
  },
  "bombas.com": {
    "host": "bombas.com",
    "latencyMs": 450,
    "mxMs": 95,
    "txtMs": 350,
    "nsMs": 92,
    "dmarcMs": 108,
    "caaMs": 101,
    "mx": [
      "10 aspmx2.googlemail.com.",
      "5 alt2.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "openai-domain-verification=dv-D8O0T6X3Er9F07um9vm9jYhZ",
      "onetrust-domain-verification=db9790d8abdc4f539c21140dfd7f6340",
      "docusign=c9762c22-a116-4ae9-be13-9a586946c10c",
      "stripe-verification=a60daf997e27a31fd58fe80776e77a155a65d2607b73cb85cabc912520ab9ed5",
      "google-site-verification=fxF4eXHh-mG8lhyfh7GF_JavSXb8T2QjM3tFUPuwDFQ",
      "apple-domain-verification=lBi61rxxfM1-zrbqYpYnsshIHdzk-veSgjH4XGPdmJY",
      "onetrust-domain-verification=7272213c2ecf4861a2e2e14c75cb8a46",
      "google-site-verification=g-G_7Zvk3Hc8CU5NaYB4CEJz-T561MI1G2HYYlZW61I",
      "MS=ms56575032",
      "adobe-idp-site-verification=37a1af793716d9bbcdd18def637f4615b82da1aff64bd63bd9881521d0904e76",
      "facebook-domain-verification=j50axg3n9b3408cbv690uclmdf61xy",
      "notion-domain-verification=cAUyfHILRTsgFiLhdsOV09nMl9LaiaiJB01VQ1fIqCC",
      "anthropic-domain-verification-j81ad6=zdkbYhEc1Frlh5YyKwg7qPyi1",
      "atlassian-domain-verification=B0lCQEz1i2GuiRjCaiuatLqpVJGgcv/aSzlVFYcnffkEfa32W5YIr172bnetzwei",
      "v=spf1 include:_spf.google.com include:shops.shopify.com include:mailgun.org include:_spf.sendergen.com ~all",
      "google-site-verification=vBNZdrdvuZWNK0Tc84eafSwwlrznhJrM_q5w7ipe27Y",
      "dropbox-domain-verification=6cbc43mk7qyd",
      "ZOOM_verify_0sbNKciI7T4nn4qJFP1owl",
      "google-site-verification=7TNuFONnKpx2RjAmkDn9dbYDTSNXZ7uYp3hY19HB4Xo",
      "google-site-verification=kpIH3cqwrgKfApxcsnjvw4kQDVFsAJNXOnpMT0emu4Y",
      "1password-site-verification=MZTECT33NVDXBHPZ35ES3BM5XY",
      "rippling-domain-verification=a7e73cdc08097d91",
      "slack-domain-verification=JO6wKhCoIgZDRnNiRpUFwypTvUoHKjwI37FylJKq",
      "shopify-verification-code=lt1CDfYsRy8hUL9oWSJ6hVTkJGa5nR",
      "google-site-verification=xMKHOgpPp2vn0Yj2ex1Ti9KX-a-bjNnW5jV6oSTuvsI"
    ],
    "ns": [
      "ns-1670.awsdns-16.co.uk.",
      "ns-144.awsdns-18.com.",
      "ns-935.awsdns-52.net.",
      "ns-1146.awsdns-15.org."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; pct=100; rua=mailto:mailauth-reports@bombas.com"
    ],
    "caa": []
  },
  "awaytravel.com": {
    "host": "awaytravel.com",
    "latencyMs": 450,
    "mxMs": 90,
    "txtMs": 350,
    "nsMs": 111,
    "dmarcMs": 86,
    "caaMs": 120,
    "mx": [
      "40 aspmx2.googlemail.com.",
      "20 alt1.aspmx.l.google.com.",
      "10 aspmx.l.google.com.",
      "30 alt2.aspmx.l.google.com.",
      "50 aspmx3.googlemail.com."
    ],
    "txt": [
      "rippling-domain-verification=9d690b76d322bb0e",
      "klaviyo-site-verification=UpMBRD",
      "atlassian-domain-verification=XRUZ4/53hwPf/jH0AvF0rjQZCjeaUB7XCBnlmbkI/PJYg9FX72LXULKkkc0DjSqY",
      "openai-domain-verification=dv-ktYp4plwLQCYP3dwXdlXynP6",
      "google-site-verification=54fTiUVdCnCp0Zr_UYD5UVCQIrVouUe0DmslPJLDX9c",
      "shopify-verification-code=D4OxKFDI0TaguwJs1U6shEgiebDXV5",
      "MS=ms47632840",
      "google-site-verification=ixYrBwOJs9k1GlSYQ6tBkt4ZM-LzwHF-ARqQPYE_LVQ",
      "google-site-verification=b1t-RUl_bkFp-dva4vFJyIU9GXNP8eIdrZ3tgOR7pzo",
      "google-site-verification=T_5q-Gk2mc5MebbId5Gv5BTve618BkUg7zBGod-v2MI",
      "anthropic-domain-verification-tb7g4t=HUXGbfurhsaPMH79gQWy6pdlu",
      "google-site-verification=P-4qj-2Cld_VfDtZCUroQJ1GxmeFAdE9wXbxNAzTacI",
      "apple-domain-verification=XTe-0xoVsnfT26sqveSICeExn31ODBYrq3VQTklBfXs",
      "jamf-site-verification=TIlhYbJc6S1fetpGCKRCoA",
      "google-site-verification=-DlRbOIcyH2SSQU_QtlhDPXvOWdwrndAlWiKDf2fOl4",
      "v=spf1 include:_spf1.mailgun.org include:_spf2.mailgun.org include:_spf.eu.mailgun.org include:_netblocks3.google.com include:_netblocks2.google.com include:_netblocks.google.com include:sendgrid.net include:mail.zendesk.com include:marketing.dynamics.com ~all",
      "google-site-verification=jOb96NPzaAZbJvoKr1P0K4scLugYJTbdXn0UBcq99fg",
      "facebook-domain-verification=fj3wnjjkfg0s8pv7kbxkxyswbalxg5",
      "google-site-verification=MUEFRbx1hleStL746aF4BbwClZ71LuX-nZBlnfc7dys",
      "miro-verification=d306c65ca89351d6284924ba720dd150e89618b8"
    ],
    "ns": [
      "ns-1281.awsdns-32.org.",
      "ns-642.awsdns-16.net.",
      "ns-1547.awsdns-01.co.uk.",
      "ns-211.awsdns-26.com."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; ri=259200; rua=mailto:dmarca@awaytravel.com"
    ],
    "caa": []
  },
  "vuoriclothing.com": {
    "host": "vuoriclothing.com",
    "latencyMs": 450,
    "mxMs": 81,
    "txtMs": 350,
    "nsMs": 112,
    "dmarcMs": 95,
    "caaMs": 163,
    "mx": [
      "0 vuoriclothing-com.mail.protection.outlook.com."
    ],
    "txt": [
      "klaviyo-site-verification=N8GZZz",
      "cisco-ci-domain-verification=7ca6f64f91dd00ec00d3b27bb298822ffae7c8605fe5b0c580a239e65b8a4c14",
      "facebook-domain-verification=lvv22givw44e8wnopyev0djvh5dwmk",
      "docusign=0c5bf681-3164-4ca1-a24c-54b5a6002211",
      "slack-domain-verification=k3T1lmNyGY37lfH9pIBtI8xNzoSY3t1uxehedkcC",
      "apple-domain-verification=R5BlOjvN3bnY1rH7",
      "google-site-verification=EXfMpwBdcBPpk4qhXlkLjr4MzeM1Xvg8lgc5YNWpWRA",
      "google-site-verification=OUP17C98FbuqdCHTMb1h2kuLDTnm62WZj23znAwalbY",
      "google-site-verification=bZmlDCW3RCPIH3xFBqqtc46yip7tOlgAOV4sjW2hTM8",
      "NETORGFT12929244.onmicrosoft.com",
      "google-site-verification=UwLX0fjPybiu-8h3a_zu8NYnroQV89caFZmJn33RRow",
      "shopify-verification-code=7fX3cGiHP04TAcsuT0qhQISX0IbZ1c",
      "google-site-verification=rZcArqz0RaeR9XRx4Yh-wBm9ByZZdIiGA1-jneqOBD4",
      "figma-domain-verification=3f1b4533c0bfcc9145483d02136ba2229ddacdc825edf4fa47f6e60adb202b3c-1734023972",
      "google-site-verification=z-9Jin90yHhDGEPfiQ0LJ-FIsxcNuXdsFwUIO94tvEE",
      "google-site-verification=XuakA9KdR9EvulQp1LAKT7p4DoFONFWswYixkPXRNFQ",
      "atlassian-domain-verification=udBKNavwSHTkVd1Dn4fL4Iii2XS0kgMB18oSjcaQGvXf6Ap3IeDdmiY3vv7ucJQ1",
      "miro-verification=e60eb6811d5fe6dfd5ba4f40a61ee9c3b6ea1e76",
      "anthropic-domain-verification-j2rhfj=GGI12l4nq8vXwWg6UXzeQrT2X",
      "dropbox-domain-verification=isabnogcblua",
      "google-site-verification=BcYNhNYgcZfm35feybzI8J_CQ-xfZXa-lv6ftgJ-i6Y",
      "MS=ms35109354",
      "google-site-verification=10mpxCIjh77G9o69oCIWnTZTrh4hGax_PHGpfAcqTOc",
      "v=spf1 include:_spf.vuoriclothing_com._d.easydmarc.pro ~all"
    ],
    "ns": [
      "ns3.markmonitor.com.",
      "ns2.markmonitor.com.",
      "ns4.markmonitor.com.",
      "ns1.markmonitor.com.",
      "ns5.markmonitor.com."
    ],
    "dmarc": [
      "v=DMARC1;p=reject;pct=100;rua=mailto:ecc741343a@rua.easydmarc.us,mailto:dmarc@vuoriclothing.com;ruf=mailto:ecc741343a@ruf.easydmarc.us,mailto:dmarc@vuoriclothing.com;ri=86400;fo=1;"
    ],
    "caa": []
  },
  "ruggable.com": {
    "host": "ruggable.com",
    "latencyMs": 450,
    "mxMs": 156,
    "txtMs": 350,
    "nsMs": 117,
    "dmarcMs": 89,
    "caaMs": 162,
    "mx": [
      "10 gh-mail.ruggable.commxa.mailgun.org.",
      "5 us-smtp-inbound-1.mimecast.com.",
      "10 gh-mail.ruggable.commxb.mailgun.org.",
      "5 us-smtp-inbound-2.mimecast.com."
    ],
    "txt": [
      "jamf-site-verification=vjHIeg1pPeenR8_aTISOOQ",
      "MS=ms26489765",
      "google-site-verification=AxYhOkUyTAG3p7YIW_5ZZYIERQWw9TZVsZZkN-GqZR4",
      "google-site-verification=G-ygHUKEedzuy_CB3LT1VHkVAQqmeZdngx6wB5O73oQ",
      "ZOOM_verify_WISgvIFTSsKo_rgyKxavbA",
      "google-site-verification=jjCo-IAeF52DDvD0eZs4E9MqdNSdcLz1VbJ-MfYB8As",
      "google-site-verification=1rXILZLRGT9LAgdjRJfM4WdlLFyY_SjOaki6IQiyrAg",
      "adobe-idp-site-verification=32e4cf19d1fe45cdaed2e6fd95e2b3c2715be007ab1bd089837e23ec3ef6aaf3",
      "anthropic-domain-verification-0sxn6k=PYs4kfCGpft5ned5iw8mbtzE9",
      "atlassian-domain-verification=4XysiU5y0g3uVWrWxfuWT6sIitt1tqKkNa9tRVVb4e2Fv24DFRF16mqUKsVP3hYo",
      "v=spf1 redirect=cf3962es._spf._d.mim.ec",
      "airtable-verification=42546a26b80fa884d3cee5ec08c6ab53",
      "apple-domain-verification=7OdU8qrGxypMUo7Q",
      "notion-domain-verification=XqBWkYZIWf4pMCbPfo0YQmGi9RJqej8osj3R64oB5qm",
      "google-site-verification=DqMtqiUARLKW1lJbcG6LoJDuXfmhguG-l0v-Vi-Su_A",
      "google-site-verification=l16Oqgb2FJ2rOj1wbcPW8PxJhS603S0PTxHM6VcMBDs",
      "shopify-verification-code=89V6o7hUDSgzgIY2U4w9JxC0PucVz3",
      "klaviyo-site-verification=P4vVLs"
    ],
    "ns": [
      "alla.ns.cloudflare.com.",
      "nicolas.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; rua=mailto:5b05787c910f297@rep.dmarcanalyzer.com; ruf=mailto:5b05787c910f297@for.dmarcanalyzer.com; fo=1;"
    ],
    "caa": []
  },
  "huel.com": {
    "host": "huel.com",
    "latencyMs": 450,
    "mxMs": 124,
    "txtMs": 350,
    "nsMs": 241,
    "dmarcMs": 167,
    "caaMs": 254,
    "mx": [
      "5 alt1.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "10 smtp.google.com.",
      "5 aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com."
    ],
    "txt": [
      "apple-domain-verification=GdetV2tahlxpB9IOp5hx8phUUIFHVZGbxzUM6P50jFU",
      "anthropic-domain-verification-0mc2xt=YTr8q3Y51eoBfNyGatggQUdnx",
      "lovable_verification=9be8b949e8fef2190106c2010f41d85f5fe1e8d6efb9c1206acc8768a39c5e64",
      "google-site-verification=vNTivYPZoITcjpVSezT1aA0cu2Vw_Gz07EFP6-UYgYY",
      "jamf-site-verification=35ZAAw9UxtKBB9MDR5qAXw",
      "onetrust-domain-verification=12da965aef5b4e1ab8eedabb06b8379b",
      "stripe-verification=BEA63AD65D4DD32E6DB8E4CEFBC86AEAD6343D42BA1A879CFFFA36720068EC02",
      "google-site-verification=8TZkStsrGGKUsvhb1fgBcbzCtEQO7MQqeH7z06SA0yA",
      "MS=ms56300296",
      "google-site-verification=Lp5TfuNgDqmkSL4l4bIJ9w0F_TtTMBF9AWvAx8BmIpI",
      "stripe-verification=50C3556ED1B114758EE908EC972B9C1B38AA38AF6A3507FE97E11BA84EFD93F4",
      "google-site-verification=EUT7fb7jmAvw-I9N0rCVB-0ttwPHwEYGOwMg1co_pyw",
      "facebook-domain-verification=txhrv2jef0lpbai5e5ltz5rpo7a7wv",
      "google-site-verification=xXTBhYdOSuVr8hxBjsMngVuwX3ZyaiaisgchHBK08Ms",
      "google-site-verification=ljf3lGks4reR4qLu1TkQTcRmt8ZbE3gYlcNyR2DzBaM",
      "v=spf1 redirect=_sgi78vtv1.sdmarc.net",
      "google-site-verification=VPf8hX5dmO9-CaqAPVGsgHwXrUve8gYKMfhLpNNCumM",
      "stripe-verification=62116A48313D141F8C0CA107551C9AD99562B790BBD7982DF9E0C86E8B8E6D86",
      "miro-verification=d203a67374593e0e34b7be1bc8064df8e1a21f2d",
      "google-site-verification=XoAGyPQVDC7gmRap-r49_lQE2Vi8bUt0cBM__nDtw_E",
      "openai-domain-verification=dv-JZ7z7IxV244Kjzxd55dz5fCb",
      "airtable-verification=4c3cf5be10ef500d5d467d04b322e330",
      "google-site-verification=DKfB1Fze4dG33tWFPzv6KRjynT8XK-hbBj-oShYSAH8",
      "atlassian-domain-verification=Wh3BWmCzOpdRk5sGzNXXLpQ2Eh53IHiyn6BH9nhAUV0dq6wnH0yy7Jz1pm/U8Bxb",
      "google-site-verification=TUCpYWzmDRLFSN-AAnR_uAPuCYI6VH1nipoaHPZ49-k",
      "google-site-verification=6_F2cjmQkd53wkJR2M-w2TWyK6mix9Sx6TLpqbWKKlk",
      "shopify-verification-code=Sa5kWI8eqDbFccNCLoAeCH0KCP28R3",
      "mongodb-site-verification=j6xr4Op7q1lIC9Z4O3UxLhhZCJJF7mFF"
    ],
    "ns": [
      "dns1.comlaude-dns.com.",
      "dns3.comlaude-dns.co.uk.",
      "dns2.comlaude-dns.net.",
      "dns4.comlaude-dns.eu."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:a.gi78vtv1@sdmarc.net; adkim=r; aspf=r"
    ],
    "caa": []
  },
  "ouraring.com": {
    "host": "ouraring.com",
    "latencyMs": 450,
    "mxMs": 115,
    "txtMs": 350,
    "nsMs": 80,
    "dmarcMs": 98,
    "caaMs": 112,
    "mx": [
      "10 alt4.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com."
    ],
    "txt": [
      "docusign=ce110f91-8b84-4b39-a62f-c5732d45daf3",
      "ZOOM_verify_9EcsBtnUSsekE1_VUg4IKA",
      "openai-domain-verification=dv-yS6zCndE7lvKC6qzAPYZ72Vx",
      "miro-verification=88ae156b7fd8084a1930ccad85ed89b4f04d689e",
      "google-site-verification=0F-rc6L1YqFz9aGLkwXRAYAR-hZf3-aob3w_uJWNsJ0",
      "dropbox-domain-verification=encpfibjdsvc",
      "google-site-verification=rM8Gm9xbcEbhWvluIrcM0bwYrVak5YUoaTniFMRDZjI",
      "docker-verification=7ff73624-303e-460f-870d-c443f3922c29",
      "v=spf1 include:59fj0ti2gc.powerspf.com ~all",
      "status-page-domain-verification=vmzm5mc3j8kk",
      "apple-domain-verification=LCbgAqAcbvyX17mc",
      "anthropic-domain-verification-n0frwc=KHEdrUpq7tXrSe0IsY1ffEVJN",
      "google-site-verification=PoUlkwo32FMnDm_Oplw6Zqs_acToJ1BCO7bHdS4TD-I",
      "google-site-verification=Bd3SCfqfl9IyvTnHmdyfcGo33tVIbmhzYsE0AVnqQ1U",
      "atlassian-domain-verification=ehlvdaT6PCJdd3GZS6y7L+nUeaLOAFLCMKJYRCOGH90TGx/MBAfaixO8brA51Qvg",
      "lovable_verification=workspace_01k6fy6f11ffms487a4cthez08",
      "loom-site-verification=25951ddc1ad142f9967a75b6e7d4d4b4",
      "segment-site-verification=vFKnhTTO5NSSvdRnTDwoh5L0umerws2l",
      "google-site-verification=VMJJ0kXBIPXu6KqORHVNkkwsnBsvNsaUTz6LmFtE__E",
      "MS=ms19533188",
      "onetrust-domain-verification=27eecd0670684b4bacac42633e731adc",
      "cursor-domain-verification-jkttgd=w7TrqjQbcSpC1CAP8aip21Di4",
      "google-site-verification=aeXrt56hgp_AdNlPamFWs1P3-13jpNiSLhY7aoWkey4",
      "facebook-domain-verification=e96csiggbtsdy7r1mgryiwpsbchz7d",
      "google-site-verification=AV2e10GuqBWsAt7DaMWDfdgG959d2X9YGnWbxdfj4IQ",
      "linear-domain-verification=9i2na5hrpiur"
    ],
    "ns": [
      "ns-1039.awsdns-01.org.",
      "ns-412.awsdns-51.com.",
      "ns-1808.awsdns-34.co.uk.",
      "ns-942.awsdns-53.net."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:azmd6qw1h3@rua.powerdmarc.com; ruf=mailto:azmd6qw1h3@ruf.powerdmarc.com; fo=1; t=n;"
    ],
    "caa": [
      "0 iodef \"mailto:security@ouraring.com",
      "0 issue \"digicert.com",
      "0 issue \"amazon.com",
      "0 issue \"letsencrypt.org"
    ]
  },
  "carawayhome.com": {
    "host": "carawayhome.com",
    "latencyMs": 335,
    "mxMs": 92,
    "txtMs": 293,
    "nsMs": 84,
    "dmarcMs": 98,
    "caaMs": 83,
    "mx": [
      "5 alt2.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "v=spf1 include:mailgun.org include:shops.shopify.com include:_spf.google.com ~all",
      "klaviyo-site-verification=JMdCfQ",
      "google-site-verification=RqOUmv8KJsh9L1D3Q5ZbnQ2txZfbJhOdl5Ec6qM7hik",
      "anthropic-domain-verification-crve1k=UjU8xFwsnuhsiCGKLHCPqFQSZ",
      "shopify-verification-code=t3MANFsXDsN7IWGbbDHyLPEgrjTicc",
      "google-site-verification=rSxW_iPLtXtkr3nnQGYtJUo8BoL4Grd-v7wdWNhZ_ng",
      "slack-domain-verification=pT9N12rJNR0UVftMCXkMQljj9rzqM81jJVFPMAYJ",
      "apple-domain-verification=JzBnB63MkIxjqQwQ",
      "facebook-domain-verification=8iroossx0kowv11ujxai9s6cjr6pc0",
      "google-site-verification=7xwnDWCAK1KiZGJYLTOEaHB9GL_BC3-cTfLlQjthZzQ",
      "google-site-verification=Q49jgjspiofaaGZCBz6EaRHUpwYlWD-8rdM-thDfJac",
      "openai-domain-verification=dv-hoTcSEMLVdNIKDGrGIScSDrJ"
    ],
    "ns": [
      "ali.ns.cloudflare.com.",
      "toby.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; rua=mailto:f1735a1937784a72a3b38f5e8158f4f9@dmarc-reports.cloudflare.net,mailto:postmaster@carawayhome.com,mailto:dmarc@carawayhome.com,mailto:84272069@inbox.ondmarc.com; ruf=mailto:84272069@inbox.ondmarc.com; pct=100; adkim=s; aspf=s"
    ],
    "caa": []
  },
  "chubbiesshorts.com": {
    "host": "chubbiesshorts.com",
    "latencyMs": 360,
    "mxMs": 90,
    "txtMs": 350,
    "nsMs": 84,
    "dmarcMs": 105,
    "caaMs": 85,
    "mx": [
      "0 chubbiesshorts-com.mail.protection.outlook.com."
    ],
    "txt": [
      "google-site-verification=UOO09P7lpy9W8MvCVLQItJIllRnnJGP25dQdDGoNqpo",
      "canva-site-verification=zL7pYrSyRNT7389Vv-jsug",
      "google-site-verification=_JHXNo6pWHZqYMH_h28wGR1mzA3kB5jpEUd2n4t5m8o",
      "NETORGFT9378960.onmicrosoft.com",
      "atlassian-domain-verification=zE0E7UOeVWsgaNX1ztqWPS4y2NTYexNCKd2G7LSNSgn/6nHepHEmFJafsJvoGpH4",
      "klaviyo-site-verification=bzwRkd",
      "google-site-verification=YQnkVPrtldwd3jAwRhKBD10BxbkU0laCdyFuL1Pe16I",
      "google-site-verification=p3h5s8r1Q46NvCVQnTTcsZgQ2iTbiHbtvpFGiDrdPFA",
      "google-site-verification=Xtvfwuvxf0DzrALpKXmddGh6JxBCGPDGpt4bR1U8z0M",
      "apple-domain-verification=x95hUQ0GDKKcngnL",
      "figma-domain-verification=dbc040cd7f8bd3ff474aa0a29519afdfa27fc91dc68bf2bec5bf1500ee3509f5-1771970233",
      "anthropic-domain-verification-6pqk0n=4BljMEsxcSj7l4afht9UVG2HA",
      "miro-verification=bfca1b851fc02abc10ea6abcfb05da925dd82243",
      "v=spf1 include:spf.protection.outlook.com include:mailgun.org include:klaviyomail.com include:mail.epcservices.com include:mail.zendesk.com include:customeriomail.com ~all",
      "facebook-domain-verification=zixdt8hncna4vlznoo3hw4lrnu34lk",
      "google-site-verification=gPPkEvZnfXvA8r4y_ggg2n-tlHJZSc1B22j-yw8xuCY",
      "google-site-verification=TzbtUgb44zGLwtNt33Hk0bqgzIAAJK9-AV_ePk1Vfe0",
      "openai-domain-verification=dv-BPMVipaqxYU1A3E3J5RtynuR",
      "MS=ms66763450",
      "google-site-verification=uBny5EI39PGNhKytphvBw9pheZ-QqqVaTDrOywioE4s",
      "google-site-verification=LsQVjg8-oJ-J0bC812PXsFl-4I5hfhkMQ49tK8N8tII",
      "adobe-idp-site-verification=71d2aa2d172554d762704010f0339d85a9325dc146a7e41539e2ae85010a6b75",
      "google-site-verification=NY_ObgQg83G1svhoppwlgw2T1wjY05ZSYHdDh_Mw7ro",
      "google-site-verification=5IRMwvtGrPpP5MqT1DOwxXYoEErz_Jx2IgXsIKwdzb4"
    ],
    "ns": [
      "sean.ns.cloudflare.com.",
      "peaches.ns.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=none; rua=mailto:a4967c9a5e9946ff83a6e3445fd6dfbf@dmarc-reports.cloudflare.net"
    ],
    "caa": []
  },
  "datadoghq.com": {
    "host": "datadoghq.com",
    "latencyMs": 429,
    "mxMs": 77,
    "txtMs": 350,
    "nsMs": 102,
    "dmarcMs": 82,
    "caaMs": 87,
    "mx": [
      "20 alt1.aspmx.l.google.com.",
      "40 aspmx2.googlemail.com.",
      "70 aspmx5.googlemail.com.",
      "10 aspmx.l.google.com.",
      "60 aspmx4.googlemail.com.",
      "30 alt2.aspmx.l.google.com.",
      "50 aspmx3.googlemail.com."
    ],
    "txt": [
      "perplexity-ai-domain-verification-hyq9hs=cznSM5mPb3ghfX4ATYb0HALm1",
      "hubspot-developer-verification=YjIzYTEyMDMtNzhmZS00YzE0LWE4YmMtYjhkOGYzYmM3ODEy",
      "google-site-verification=dle7k07_jJFZzVV5ixVZQExqcrP3bsSxY5IhCtyY-TE",
      "docusign=f7542c35-82f8-400b-9eeb-27e0cca94ec3",
      "apple-domain-verification=fhwELgib2FoNBaQB",
      "dust-domain-verification-c6q4ps=101WIlI58z1eDgZdeBmOTa98M",
      "anthropic-domain-verification-x63cy8=evFi1tmgj3nSM1XpdQBNfO29k",
      "protonmail-verification=ea0d959339d1d5eaeae1f7f225ddae5a846dfbc9",
      "openai-domain-verification=dv-eY8ZvFZxmlpThAPrQiLzw4oM",
      "google-site-verification=gXsZvHtnNMYYNS8zk0hCk5NW7GXZyQcKzkioq4Pn8f0",
      "status-page-domain-verification=hbhfwcmbbcrp",
      "google-site-verification=G5paIflEQS6QqVKvmK9o0qtCvO1uHA2fJwiSADs9VZs",
      "google-site-verification=sm0j7pwYoa-fbR1ys_SUBCTTf72mU7iZOBkcr3fjyXw",
      "google-site-verification=oHyEoGyoQbOCDqUal9iyDMEsqw-pNwnayJi3Ztt1Vj8",
      "google-site-verification=mY27AkqsoY_-NNtZnpVjxuPBTabqpmCjvjJq7wuunfQ",
      "docker-verification=bdd1e239-a243-432c-8ce1-61df2a0e4a85",
      "mongodb-site-verification=b9XV39hcoK1bmSL2mhesZ5YcYbG5WoR1",
      "fastly-domain-delegation-MnyuKTYkgf-4956541-2022-06-07",
      "v=spf1 include:_spf.google.com include:amazonses.com include:mktomail.com include:stspg-customer.com include:mailgun.org ~all",
      "lovable_verification=b8abe74d977f6e024e6fbbe8116d7f31dbaa4718bc5835eb85a5498485e5b2f7",
      "atlassian-domain-verification=DTVi0Qhn2oMVdRsD6wZ1zah7S2SOA653+60/m41EMnz4j1vg8bTMMR60BwefU8gK",
      "google-site-verification=apGpvLlSe7qsv987Tjo0GRjQW-cdcj5zXuayBqV4PLQ",
      "docusign=262e5eb0-89cf-48a5-9a4a-85defe01b190",
      "cursor-domain-verification-3tyqy2=JJKWpRKZFkKyJIurLeGEXQse6",
      "MS=ms16087494",
      "stripe-verification=1ffaf1a4aa702a1d911dfdd4c03779fb1088ea44e160185febc4b28540602d1f",
      "google-site-verification=pOoIFalfMUc1aySbYXZr-GwqkgQ-rPGLYVDggXUtHSs",
      "jamf-site-verification=xNMwkVj0kqzx2GhsWQV2KA",
      "google-site-verification=k8GYgee4xb4tNm31B1HWqKf2dPsPpimIwIG8cJKHW84",
      "linear-domain-verification=vac89f4k4z22"
    ],
    "ns": [
      "ns-1169.awsdns-18.org.",
      "ns-442.awsdns-55.com.",
      "ns-1602.awsdns-08.co.uk.",
      "ns-889.awsdns-47.net."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; pct=100; rua=mailto:dmarc-aggrep@datadoghq.com; ruf=mailto:dmarc-forensicrep@datadoghq.com; fo=1; rf=afrf"
    ],
    "caa": []
  },
  "sentry.io": {
    "host": "sentry.io",
    "latencyMs": 337,
    "mxMs": 95,
    "txtMs": 327,
    "nsMs": 79,
    "dmarcMs": 86,
    "caaMs": 81,
    "mx": [
      "10 aspmx.l.google.com.",
      "50 alt4.aspmx.l.google.com.",
      "20 alt2.aspmx.l.google.com.",
      "20 alt1.aspmx.l.google.com.",
      "50 alt3.aspmx.l.google.com."
    ],
    "txt": [
      "miro-verification=058fca15d28773dcefde3bef106f4184adf32167",
      "linear-domain-verification=993u3eirym9h",
      "apple-domain-verification=Aq2K4zadyt2CS6sK",
      "cloudflare_dashboard_sso=45d126329fa9f9042859b736e9b6ecca",
      "h1-domain-verification=R5Hoe4rxMTsiMx2DwiCV7GNNhjh6vgonQE2YVkbMQfmcd8fs",
      "fastly-domain-delegation-W8k1SJs3XuoC2JQZYPkdsmdKdd09L0V0wx4-20180612",
      "stripe-verification=0FA6345EA1A89D0885B16CF56AB6C893C19D4AB8F673B0B8AE1E6CF33FDD4DFD",
      "google-site-verification=O_I2cXzFPatyfqnLOI7WFlFbB5ewmERMnUOMt31BRjs",
      "cisco-ci-domain-verification=97ffe9bfc836f5fddf2b87e40cc41c92cedb080807d0a649be50d063984e9fa",
      "dropbox-domain-verification=mbrg6ujh4r90",
      "google-site-verification=ObswIIBtNaASFVNuRT7g0gqpFsnfp83TdHASnP8gcxs",
      "google-site-verification=IUqYHsya4QqI4hELwmRVS7gzTtVSQVlKom181og5xNs",
      "docker-verification=d81b7996-578a-4749-904b-f1336e0cc58d",
      "google-site-verification=FHGqXJeILY9odYta__5tuEzAk9Z3GPYBxnmtzrV9q3U",
      "google-site-verification=i0zvNt7LI2Y0qQRWIFCKYPud8_MGng5i5bBb3wVgljM",
      "cursor-domain-verification-yybzt5=ZwvnX7XES6QcFtlwVDBUmr8vf",
      "atlassian-domain-verification=iiuI98qnuSg2OEb25fN3FJ3Rrmh+ur5j+LY4jFtC1Z2LYQGGTdiBSkTyBSuvtFnw",
      "docusign=4d3c0a3c-f31f-47b5-83b4-913749ae5eda",
      "google-site-verification=vtlO-FzJLXp_VnrOYVCLcgzjUPJDgvP_i6genmZfp9s",
      "v=spf1 include:_spf.google.com include:mail.zendesk.com include:sendgrid.net include:mktomail.com -all",
      "openai-domain-verification=dv-sLSoiuAzGoi1JmntxL3ZOTzl",
      "anthropic-domain-verification-bf2t84=NjmsryxsUN1QUHk0YTnPg61s0",
      "ZOOM_verify_EG6_kEWER6u4eHEy-i0lBw",
      "notion-domain-verification=DIDkO5IIeUGX0AMjzjBjTmGcy6vIjOiH7lTvGf7yJj4",
      "linear-domain-verification=d77mb72my2q9",
      "slack-domain-verification=YJPwh9PqyUjkNqhYxZMEapCjviEo8ikqWRsz6TpZ"
    ],
    "ns": [
      "ns-cloud-d2.googledomains.com.",
      "ns-cloud-d1.googledomains.com.",
      "ns-cloud-d4.googledomains.com.",
      "ns-cloud-d3.googledomains.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; fo=1; aspf=r; pct=100; rua=mailto:dmarc_agg@vali.email;"
    ],
    "caa": [
      "0 issue \"letsencrypt.org",
      "0 issue \"digicert.com",
      "0 iodef \"mailto:security@sentry.io"
    ]
  },
  "launchdarkly.com": {
    "host": "launchdarkly.com",
    "latencyMs": 450,
    "mxMs": 87,
    "txtMs": 350,
    "nsMs": 90,
    "dmarcMs": 83,
    "caaMs": 85,
    "mx": [
      "10 alt4.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com."
    ],
    "txt": [
      "cursor-domain-verification-ha7m6e=6FjISOHR16srN52bNgUZgFtUW",
      "facebook-domain-verification=wedus5zcn5unzdzf95zcqjfapriyd7",
      "google-site-verification=IhdHjtdwgkxJVZdS7iXNmjqtD_sE5IcPrG7V5hd-yn8",
      "anthropic-domain-verification-rbqstw=WtBdkhDOFieKE8mnxmgNc8k7N",
      "segment-site-verification=uuISUcz384AvvE3L9iOR7N6IzdOJvktv",
      "google-site-verification=KbYTdlDHYuywHEhBFiNl2XvN6cTj0DaQL-Ci7L2Jsoc",
      "stripe-verification=01d10f146ca0ebe57ec78f761257e8efb4c666ca8914ed039d9e5490b2da503d",
      "openai-domain-verification=dv-WG5YnGoYgWnXfKV56gq8HIo4",
      "google-site-verification=OIQKFhYNozXE--rBTHFqkwft_JF90-SC_06_kDu1jkQ",
      "ZOOM_verify_5kmxH7TlRd-rXh1DeMZMIw",
      "mixpanel-domain-verify=ac2ba105-bc7c-4259-a36e-32882c2a861d",
      "fastly-domain-delegation-b423kb432k43-09-11-2018",
      "google-site-verification=ACT6JIRtvIgGwCEBEh4vAWAoZVtLxq8L5TJbFB2v_Wk",
      "status-page-domain-verification=vk312lk9hp4c",
      "google-site-verification=9hi-bwK_G7XGr5rW4UZuvuNIrrAEq2YH6TybEgwDvCw",
      "google-site-verification=JqCQiX1EiTLmC0Kr6wXMInMKcdnJEaJrF-E8NGP5qIU",
      "v=spf1 include:amazonses.com include:stspg-customer.com include:_spf.google.com include:_spf.salesforce.com include:_spf.sendergen.com include:mktomail.com ip4:103.151.192.0/23 ip4:185.12.80.0/22 ip4:188.172.128.0/20 ip4:192.161.144.0/20 ip4:216.198.0.0/18 ~all",
      "apple-domain-verification=1CFd1A05XgKjzGrY",
      "docusign=b82f5aa3-852c-41a6-9456-4c75010ed140",
      "docker-verification=3cdeb888-a611-450a-9fae-35a4ddd6b37b",
      "google-site-verification=b1i1GXggRF-fEQb0Ekas9aNFzgJOzEi9Nc59TvRi5jY",
      "MS=ms83753266",
      "google-site-verification=dbpm6h7M5dDbVDBXnzximi5tPcZ8DZGRlpzEOqknUlI",
      "zapier-domain-verification-challenge=f775e337-a9d3-4969-b671-ab8ebdbc910c",
      "adobe-idp-site-verification=ab91f576a4f9d15375cff33cde65dcc0db65d22ba110d128ed466efcfe851dc2",
      "atlassian-domain-verification=65weUHUwAG50YD1D7haKynEoZDUlcqS1vEvNsUkUkqyZ8e4VdZJPwwEryBt8pa2wa",
      "stripe-verification=2fc8ad9eec69f529d1a332b2a097eef7fb0c447164a23b6d0a38f5a1c4b5085b"
    ],
    "ns": [
      "ns-550.awsdns-04.net.",
      "ns-1739.awsdns-25.co.uk.",
      "ns-423.awsdns-52.com.",
      "ns-1368.awsdns-43.org."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:96ab56f7@in.mailhardener.com"
    ],
    "caa": [
      "0 issue \"pki.goog",
      "0 issue \"sectigo.com",
      "0 issue \"letsencrypt.org",
      "0 iodef \"mailto:security@launchdarkly.com",
      "0 issue \"amazon.com",
      "0 issue \"globalsign.com",
      "0 issue \"digicert.com"
    ]
  },
  "postman.com": {
    "host": "postman.com",
    "latencyMs": 450,
    "mxMs": 82,
    "txtMs": 350,
    "nsMs": 82,
    "dmarcMs": 130,
    "caaMs": 115,
    "mx": [
      "10 alt3.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com."
    ],
    "txt": [
      "v=spf1 include:%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email ~all",
      "google-site-verification=DdgXLA58z7-HNksQW_gR963Bq4fFpq9nqRqQJmZq4T8",
      "vercel-domain-verification-m7b6dv=BkVyb1aW3KE7QNMYstnZhFBbX",
      "openai-domain-verification=dv-l9iBWX99pXPCZGjFcg0iuvMY",
      "notion-domain-verification=tCk40omy89xgFewKFtnvkbLaVUYXnyQqZinFfhLkvSR",
      "MS=ms45281098",
      "postman-domain-verification=edc34a2e65a97744705aae2cf983207ab0da39f6cd7f2505522c129de1fea369",
      "jetbrains-domain-verification=7yvcx6mz6afvyxkrjom4crbo",
      "atlassian-domain-verification=NNOLqAFV5pMdx7+ZtNWqkefCIJZf8E9pzyPG66ZTZom+8mhRcisdUsPNNn9YGvuP",
      "status-page-domain-verification=c28654hf3875",
      "google-site-verification=kJUsRtiNy2AMPMaRB5s-L-r8MtBpLYB26oPdGepbvxg",
      "cursor-domain-verification-jk1107=1CO0tffFmk3ZABGcAXLo2lP46",
      "apple-domain-verification=lkiS1jcuh7zWzOQ5",
      "d15dpxu2dzl8yk.cloudfront.net",
      "google-site-verification=G8v2ZZPyrplheB6LnO7snhSXXC4wlPYZklBitRXAk64",
      "jamf-site-verification=2hCmz3yB1J4h7TPrdrE4RQ",
      "stripe-verification=509DF7294320668F2173A08CC684376327CA0D409DED46563EF3DC52A7500562",
      "stripe-verification=79B78E332A0B6F2C0F7E58A63F88F208ECB51940BCAE2F86B80F457581FB6F1F",
      "google-site-verification=LfxgoZGRxUeqYuTm3MgcC8yJ_M-8YJfpY-3mbRVJMQg",
      "anthropic-domain-verification-gndn7j=D9pPM36ePWRfUQiIzRWKmvsBw",
      "google-site-verification=M-WRtg599sloB1_i6SeSsK9WN3rMgeMRVB8bKHGRE1w",
      "google-site-verification=8G7f-XsS--6GCtA5AIgynocMfPJ1bUH9NRyxfPbT0jg",
      "google-site-verification=cfeiM_Qzy6B-qRmtSplnMWiYdpCjBx0GkEF2RdfTJhw",
      "h1-domain-verification=ZcJy61ycxUxXstpJwYv1JaEWvepP9a2FqmocAuTL7RbBL3Aq",
      "google-site-verification=PLowcAiwUjfHHQJCKQH29iuqNNCZdEb9x514_mAQDyU",
      "launchdarkly-domain-verification=5637a25b-ac36-476b-9f11-26005975d3aa",
      "docusign=f4e5fb63-2941-4993-ac82-a45ed61644d3",
      "docker-verification=00ecfc55-8268-448e-9ec9-68d4bc2cd1ac",
      "stripe-verification=0AEA75921661196D0A67F10EF66EC4DCF45AF8DCB9D925A5DA793CB531F9BA81",
      "postman-domain-verification=1b5f000deca5dcf874e99a13142147bd76e9443a159d3c67b5fb02389e959432fc60df087818dd456e3f7de99871abeeac6032d23b7036376d77f910550f41be",
      "google-site-verification=M62rOCoJOoryzDMhjDQR_DhUOdllacZEljrrSd_6mZk",
      "zoom-domain-verification=d22e65d2-ca9d-11ee-a506-0242ac120002",
      "stripe-verification=1A3FA27D161D6E40CD4B47214CD7F3D37894EF5F94C16CE4994817A9FB524501",
      "google-site-verification=9PaUuafo8q4hw8exIOWIWRAKE9IqnSYVwokZ3aeJKcw"
    ],
    "ns": [
      "ns-1576.awsdns-05.co.uk.",
      "ns-397.awsdns-49.com.",
      "ns-1497.awsdns-59.org.",
      "ns-745.awsdns-29.net."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc_agg@vali.email"
    ],
    "caa": [
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes",
      "0 issuewild \"letsencrypt.org",
      "0 issue \"digicert.com",
      "0 issue \"amazon.com",
      "0 issuewild \"digicert.com",
      "0 issue \"letsencrypt.org",
      "0 issuewild \"amazon.com",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 iodef \"mailto:security@postman.com"
    ]
  },
  "cloudflare.com": {
    "host": "cloudflare.com",
    "latencyMs": 441,
    "mxMs": 77,
    "txtMs": 350,
    "nsMs": 284,
    "dmarcMs": 81,
    "caaMs": 284,
    "mx": [
      "5 mxa-canary.global.inbound.cf-emailsecurity.net.",
      "10 mxa.global.inbound.cf-emailsecurity.net.",
      "5 mxb-canary.global.inbound.cf-emailsecurity.net.",
      "10 mxb.global.inbound.cf-emailsecurity.net."
    ],
    "txt": [
      "canva-site-verification=oOyaVnHC-OiFoR1BPvetNA",
      "google-site-verification=C7thfNeXVahkVhniiqTI1iSVnElKR_kBBtnEHkeGDlo",
      "drift-domain-verification=f037808a26ae8b25bc13b1f1f2b4c3e0f78c03e67f24cefdd4ec520efa8e719f",
      "ZOOM_verify_7LFBvOO9SIigypFG2xRlMA",
      "openai-domain-verification=dv-qAbYqZniLThUNHJ5aD8Gsl6Y",
      "apple-domain-verification=DNnWJoArJobFJKhJ",
      "facebook-domain-verification=h9mm6zopj6p2po54woa16m5bskm6oo",
      "onetrust-domain-verification=bd5cd08a1e9644799fdb98ed7d60c9cb",
      "stripe-verification=5096d01ff2cf194285dd51cae18f24fa9c26dc928cebac3636d462b4c6925623",
      "miro-verification=bdd7dfa0a49adfb43ad6ddfaf797633246c07356",
      "v=spf1 ip4:199.15.212.0/22 ip4:173.245.48.0/20 include:_spf.google.com include:spf1.mcsv.net include:spf.mandrillapp.com include:mail.zendesk.com include:stspg-customer.com include:_spf.salesforce.com -all",
      "jamf-site-verification=c-eUvHBbhgFxMulFSY-QJQ",
      "google-site-verification=ZdlQZLBBAPkxeFTCM1rpiB_ibtGff_JF5KllNKwDR9I",
      "atlassian-domain-verification=WxxKyN9aLnjEsoOjUYI6T0bb5vcqmKzaIkC9Rx2QkNb751G3LL/cus8/ZDOgh8xB",
      "MS=ms70274184",
      "stripe-verification=bf1a94e6b16ace2502a4a7fff574a25c8a45291054960c883c59be39d1788db9",
      "status-page-domain-verification=r14frwljwbxs",
      "cisco-ci-domain-verification=27e926884619804ef987ae4aa1c4168f6b152ada84f4c8bfc74eb2bd2912ad72",
      "docker-verification=c578e21c-34fb-4474-9b90-d55ee4cba10c"
    ],
    "ns": [
      "ns3.cloudflare.com.",
      "ns7.cloudflare.com.",
      "ns4.cloudflare.com.",
      "ns5.cloudflare.com.",
      "ns6.cloudflare.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; sp=reject; adkim=r; aspf=r; pct=100; rua=mailto:a1c47f179bc04efd8ee4dcd4d85dfc65@dmarc-reports.cloudflare.net,mailto:rua@cloudflare.com"
    ],
    "caa": [
      "0 issue \"letsencrypt.org",
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"ssl.com",
      "0 issuewild \"ssl.com",
      "0 issuewild \"digicert.com; cansignhttpexchanges=yes",
      "0 iodef \"mailto:tls-abuse@cloudflare.com",
      "0 issuewild \"comodoca.com",
      "0 issue \"digicert.com; cansignhttpexchanges=yes",
      "0 issuewild \"letsencrypt.org",
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes",
      "0 issue \"comodoca.com"
    ]
  },
  "snyk.io": {
    "host": "snyk.io",
    "latencyMs": 450,
    "mxMs": 81,
    "txtMs": 350,
    "nsMs": 266,
    "dmarcMs": 88,
    "caaMs": 273,
    "mx": [
      "1 aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com."
    ],
    "txt": [
      "cursor-domain-verification-xv9hb4=8Gl3bES3kskQsUathVZb728jo",
      "adobe-idp-site-verification=e8644d05284f24985b12ca4b32703cc5b5097cd9a849478d7900c6637e4368bf",
      "MS=ms97497719",
      "google-site-verification=LAJcfyfgwKXdY0rq-2O5qH8Og7vjjnhKGdC85Nwsb-c",
      "drift-domain-verification=236898357490f7a6f26c0e2e41c909795cbab5b9a5a3ec75d864e251f07d6b35",
      "anthropic-domain-verification-y2vxwk=iSEswam1pBXXTMD35zOBeCINz",
      "google-site-verification=ovK-zaW-7cDzx9T08F_RTYO_RXrza43IevtLoaJC4zc",
      "ZOOM_verify_bXm03UOfTN6gs2Nu3ae6LQ",
      "openai-domain-verification=dv-DOoNOTiT3sKy3c7tih4bEfxm",
      "segment-site-verification=98UPrr9vFIqmPBgnSR8q4UpZcxFnfSCJ",
      "atlassian-domain-verification=cpDe8VbXXjut6rzL/mg85Losdv7EgsYu5Jr4GaJp8RIjkfYZsRWymAZtcBY6XAss",
      "mongodb-site-verification=TRQ8EICxbew4hGsNgtdnL8LfJmkrT1Nh",
      "docker-verification=762aabfa-a4c4-4f38-9afa-1f7209041136",
      "adobe-idp-site-verification=a2fb6fad180b8054f461bda0d6f09b5041a5ecde7edba08949c8d316c4d8b10d",
      "notion-domain-verification=if9mGXdLD700lU1vCkGXQ0WLEsIEI3KzAJeLdjO0xmh",
      "h1-domain-verification=JqQmJNn16pZZRXukdxorzQKbBvH6ewMu7HarF7zWF1Tgvv2F",
      "google-site-verification=170K4n4Xzh7MPP-CQjYTFEFdr6yNxAtvQoWHydSq9JM",
      "stripe-verification=b703a1bec0f1d89c20aa06dcb05beff41610dbd763f380aa279d2d20e999c823",
      "apple-domain-verification=Lm2RWdcH9AFddcfE",
      "docusign=c78ab59c-21b2-42c7-8c16-5b2f723259d7",
      "google-site-verification=3ly-iWryuqBV3YIIXzHvDiLJFO4DEKkSL3pHtCOXOig",
      "linear-domain-verification=gf9x283rdm8w",
      "google-site-verification=Ezph5VgqtYZlLExa_Aock4-Tl7vAQOHmLTnR6aSqBcY",
      "mongodb-site-verification=xRTiQ7QPBQr9RWfTFR8OMFQhX8evWqZa",
      "google-site-verification=I2utJjbi4rQicxYRqW0q5ZUxmXvxDpTqRsOgzeNSVY8",
      "v=spf1 include:_s00259586.autospf.email ~all"
    ],
    "ns": [
      "a26-66.akam.net.",
      "a9-64.akam.net.",
      "a22-65.akam.net.",
      "a16-64.akam.net.",
      "a1-49.akam.net.",
      "a7-67.akam.net."
    ],
    "dmarc": [
      "v=DMARC1; p=quarantine; rua=mailto:postmaster@snyk.io; ruf=mailto:postmaster@snyk.io"
    ],
    "caa": [
      "0 issue \"amazon.com",
      "0 issue \"pki.goog",
      "0 issue \"digicert.com",
      "0 issue \"awstrust.com",
      "0 issue \"letsencrypt.org",
      "0 issue \"amazontrust.com",
      "0 issue \"amazonaws.com",
      "0 issue \"comodoca.com",
      "0 issue \"sectigo.com"
    ]
  },
  "render.com": {
    "host": "render.com",
    "latencyMs": 343,
    "mxMs": 88,
    "txtMs": 308,
    "nsMs": 187,
    "dmarcMs": 96,
    "caaMs": 225,
    "mx": [
      "10 alt3.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "1 aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com."
    ],
    "txt": [
      "lovable_verification=cY5I1tAVvVwfYDGWvt00",
      "apple-domain-verification=2SiUDx4ZB44s8aa0",
      "notion-domain-verification=pi0dWflV8mlqndksuaWK6FoK8EIvd69pSJxxoYPEA7w",
      "docker-verification=db54706b-c36e-4a50-8b30-b0fe68975c22",
      "google-site-verification=wiJhYPu0wC4xBtH9raQpw0vqogWraVNofi6IHua3bvI",
      "airtable-verification=2591011300e5c9e4108befaf7e2ffa85",
      "ZOOM_verify_AsuKt-XqRkSw8mYuMFoYFg",
      "google-site-verification=0-CHkW0--yVLmElTIX6JmFsNAdNyc5nEmUvL6U_ueBs",
      "zapier-domain-verification-challenge=9eed40a2-6f47-437d-9633-6f74429a927a",
      "mixpanel-domain-verify=9ecbed68-d140-4e16-84cc-2b9ea12b7489",
      "figma-domain-verification=fc6fc399327090df07814449c332880a88d0e15885acdd268feb1a3fddb6866e-1729022495",
      "google-site-verification=2e9iNtY9aOzK_vGEB_Z06i02d0yqofHM9DbPBdIEVDE",
      "segment-site-verification=RkruwaX8caJkSeaAXweAYwga5BuLLlsT",
      "status-page-domain-verification=fncnjxcjvxfj",
      "h1-domain-verification=fDPNXYVEWfhsiszrMwkE3wUoY6bk3csjosChGs1XYPSxgX12",
      "anthropic-domain-verification-vhtccq=XAZ7nZA5yxfg6kAXejLjScIi8",
      "notion-domain-verification=f6OTVMpeCQLWvriDibyQYtYqfknvJRKq163jZ1mT14l",
      "loom-site-verification=1e62eab7a7834a5d8a0a63b0edf90bcc",
      "google-site-verification=63wwDRe4yVbAYEnvanOvHRTa6g6kvBdH0vtTH-qXKBc",
      "cursor-domain-verification-1ajrgc=GNsQ8c88zcgTNHWdWvXrqCfrd",
      "rippling-domain-verification=4d6d8db14853f4d4",
      "linear-domain-verification=ui35imxwqum9",
      "stripe-verification=FE010F4FFA52E850595780CC65A85C169A5865DF40C2299DFF57F2B1F7278494",
      "openai-domain-verification=dv-ICfxppvTyKhidQfuWGFvtEWD",
      "v=spf1 include:_spf.google.com include:stspg-customer.com include:_spf.salesforce.com include:21532664.spf10.hubspotemail.net ~all",
      "docusign=668955c8-af93-4ce7-8a11-3f3a99aae715"
    ],
    "ns": [
      "ns-1514.awsdns-61.org.",
      "ns-1554.awsdns-02.co.uk.",
      "ns-784.awsdns-34.net.",
      "ns-319.awsdns-39.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; sp=reject; rua=mailto:re+m3u79gyogz8@inbound.dmarcdigests.com; aspf=r; pct=100;"
    ],
    "caa": [
      "0 issue \"pki.goog; cansignhttpexchanges=yes",
      "0 issuewild \"pki.goog; cansignhttpexchanges=yes",
      "0 iodef \"mailto:security@render.com",
      "0 issue \"letsencrypt.org",
      "0 issuewild \"letsencrypt.org",
      "0 issue \"digicert.com",
      "0 issuewild \"digicert.com"
    ]
  },
  "twilio.com": {
    "host": "twilio.com",
    "latencyMs": 450,
    "mxMs": 90,
    "txtMs": 350,
    "nsMs": 224,
    "dmarcMs": 117,
    "caaMs": 193,
    "mx": [
      "0 smtp.google.com."
    ],
    "txt": [
      "facebook-domain-verification=3uqw7lrpq6cfmnktca43mpxfj0g28d",
      "anthropic-domain-verification-az2gvc=09vnyAMIwiYq5irLNebDImQAG",
      "h1-domain-verification=J2qsDnS3ux5yHUVC87BfU7VfHxTUkMWaYCZKKwW4GjG3sHui",
      "cloudflare_dashboard_sso=ac5ce9383996b572269ed3a282ae1942",
      "status-page-domain-verification=4zrkrcj7tvnq",
      "atlassian-domain-verification=kZjnh7EbCCFuwNJggkbSlB7z9mNrZWe3mkTow6/YMhjtTcfRM0NecIsYYX11undU",
      "google-site-verification=Rfi2Zz33oxseY2WQ0joWtfJM6F5HQsr1Ot6kweOKSlE",
      "miro-verification=8aebed113835965c11f5d3efdcf41f0f76783644",
      "dropbox-domain-verification=dgonrkgysano",
      "segment-site-verification=E8tmyWjOlO0KoUvUJ0UsO65V3d33Xow1",
      "v=spf1 include:twilio.com._nspf.vali.email include:%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email ~all",
      "mixpanel-domain-verify=2e11ad0f-d070-4c8d-83f4-0158986cf75c",
      "loom-site-verification=7b6d0f7c1acd40d49aca8240ec39bfae",
      "stripe-verification=32B307D1EC168D65D277C73A454B6CD633FD31EE3BCFB5224C8C8C1D34D11440",
      "drift-domain-verification=037d796c2fb963479b208d9589d914d89464ce0a62d2d3ce4a0fca032822d1a3",
      "google-site-verification=aYAie_U7Bmz0fF3bArdMXDa2NnMIj6c7ZZjruQdrQFs",
      "google-site-verification=kmSE1Jv0PlKHn28y-gpZYDqYcnu7TGNlONXeQSXPQN8",
      "segment-site-verification=3Wcs67F61NFgMQVYs1r4YGFb6wFblu0v",
      "docusign=f8706246-75ff-46d8-a204-e54e1803b2e8",
      "onetrust-domain-verification=4ce11987a86b4e0dbd19e37653d62f67",
      "adobe-idp-site-verification=fffd1134c05fcc6abf6abba35358da8d4e9de6c430aff005e34a001ce9bba1c9",
      "google-site-verification=bM-rhtBCm6TIyWkPJYC3iFZoxbZovlvpk1yr_0HIvS0",
      "postman-domain-verification=f0b8d730f5c76f2cf6029aac31e0f8da6306d8eaa115de86bde3ebaa52117090e5e58e45983bb40028bdfc80d5340c56fc0f82088de3b1ea8b2c3d044eae2be3",
      "figma-domain-verification=b6d2e8f94ed61316a1bfdad699afb36471cdc3ca3a3cf36cdd0cf44b3e1c3ff9-1794500602",
      "MS=ms26172148",
      "apple-domain-verification=49jLbFA6xLVS1fkP",
      "openai-domain-verification=dv-660q3F4hQWHD70dOGQbDqmNZ",
      "atlassian-domain-verification=W7l5tMItTm4lNEq8QOucCxLdAbqWNuMG6fHGtkVrN1HsVvbh7EyRFF6gNLpiUgdB",
      "dropbox-domain-verification=hqr3zthw8xty",
      "canva-site-verification=MEs-7JGKac7VRzKB54S5Kg"
    ],
    "ns": [
      "ns-1188.awsdns-20.org.",
      "ns-85.awsdns-10.com.",
      "ns-960.awsdns-56.net.",
      "ns-1678.awsdns-17.co.uk."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:dmarc_agg@vali.email; ruf=mailto:dmarc@twilio.com"
    ],
    "caa": []
  },
  "mongodb.com": {
    "host": "mongodb.com",
    "latencyMs": 450,
    "mxMs": 79,
    "txtMs": 350,
    "nsMs": 179,
    "dmarcMs": 79,
    "caaMs": 183,
    "mx": [
      "30 aspmx3.googlemail.com.",
      "30 aspmx2.googlemail.com.",
      "20 alt2.aspmx.l.google.com.",
      "10 aspmx.l.google.com.",
      "20 alt1.aspmx.l.google.com."
    ],
    "txt": [
      "google-site-verification=HrlMCZusdWpxviJtgBQgfALccbHyTu_m1t0OYxXfBDo",
      "cisco-ci-domain-verification=1b3023202cc0b31aa5939adc27eae7212a7c7dfa42ecc98dfd0f381c384a503f",
      "google-site-verification=0f3EXvJUvQ3H7ylgRB7X3nBSEntiwzVFKMfzcNsngUI",
      "cursor-domain-verification-cfnbr3=0IapLrYkBUN6XM3QNT2vS4guB",
      "box-domain-verification=55eb0bc00b129ed2970b4d3c5f755831c056e1b6b0740fa10c3528104285d18a",
      "stripe-verification=7a201a06f242afc951e529da65b2780fdcc738010d75f835ce9dc1ea5074fb78",
      "stripe-verification=83f31955cb78c08fd120241a0e5cd78804f8ab1948ed9c54bf089fa101e36160",
      "stripe-verification=5A69234D984D152B400480EFFE4C26FCC93F4AD666FDC9B1D36F960DE567192A",
      "google-site-verification=SvmqGQerYRQUsIJxQw6p_cBN6oarDd5eb-yuYaifGxM",
      "fastly-domain-delegation-r6zgE6qXzBYA6fY4S0ku-336644-20210119",
      "atlassian-domain-verification=5lWCtlSDbmHGBCWNRa0buLQdsVorZW1J7NFasVSNmaUN/yNKp9GJ/ZpIEoxyclot",
      "miro-verification=da61ff1c05dc48f901de87b0f36c23312aaf3f7f",
      "mongodb-site-verification=qWyknYU0UELSW9BRHsMDER32Jxko0J2L",
      "1password-site-verification=VA2TUKKDPVDXBIFWIS2RTCJAGA",
      "1password-site-verification=7LBJAFJGQVF67OTR3TS3VVIQ2I",
      "atlassian-domain-verification=jjck5dvAj6VthEJajeDaIZJGREpgUciBajpzmCrOC2kX7O6eoeEoBX8ZkCdSATYY",
      "stripe-verification=35be7ed98dade87dc28b55fcdc21230c86399013d4c4098e6d95698b5cc07e5c",
      "stripe-verification=6d2ac874436248aa663c1d44801f7f2c1d036bff74ec6c2756069651013cbae5",
      "onetrust-domain-verification=3286c0d285224075a7ffbacad125e02a",
      "anthropic-domain-verification-tf2qg0=0NDSvXG7c27ZeroJKUM7BNTck",
      "google-site-verification=rUNGIOiX1yMv9Pn9vZgn9vzLt_parHbOq9J7z7B9I9Y",
      "jamf-site-verification=Y54uJo10H5oL1Rrqe8em0Q",
      "vercel-domain-verification-a65ce8=utdxnLc9CaguzLudF4KfOlJnA",
      "docker-verification=83b08d26-b419-4ad2-bbf5-6642a9c58bd9",
      "stripe-verification=a01cdcb0cc84e6786d1bd68bad7ed6d54908a9888215b406fa9e20251ec28a2d",
      "knowbe4-site-verification=9a9a209d4202465d4bf7d6ce836f106a",
      "google-site-verification=Vsgbzf-MCnquFOd4oZBWtjHSzO3XY77ek5S7i3FMAMg",
      "stripe-verification=cba14c9dca9c8c6b9f0ace0d5bc98b7bf5dd65448b9d2ef73cf695a13b089ec3",
      "adobe-idp-site-verification=7e49cd3f28a1fb6739adb46fc0d29c0f8f859b72d54064ef4149961c515b21ca",
      "apple-domain-verification=tNOOw2iPl2LUfcMu",
      "h1-domain-verification=jJ5AyTFx2Rx8wFXachJe9WWNTThNHdwJag4rjzwa6qoCmJM8",
      "openai-domain-verification=dv-coIzMUrqJjndZfF2eNVxDcTk",
      "google-site-verification=562vGo4DqMUVmuvOAcCgqaFCY00wasgjDTLy4KB8vPA",
      "stripe-verification=c8842b6e2c46106c2194def809035717df5705c5fa9d204924a2f6f97b548f1f",
      "stripe-verification=eae03c5b0c4d5950e779400cf7dd8ca8949b1bd1ea48192233bd0c1417af0fef",
      "google-site-verification=8nKw09t6kqtmo-syWEsejuM0xpNaowHAzIYt-z1x3tw",
      "v=spf1 include:%{i}._ip.%{h}._ehlo.%{d}._spf.vali.email -all",
      "fastly-domain-delegation-B786i7h8o9786I78ho09786FDR7Cvgjhk-2024/09/04",
      "mixpanel-domain-verify=daa04a63-bf99-4c43-986f-16723a114423",
      "google-site-verification=YjY-vTvjk-58H0VwaHXUHrtr6gKgc0wIU1V61Qg2hYE",
      "stripe-verification=930a6043d62002295bc26665767006c55db27c4552a596d3ee5e3cd13de67d9c",
      "google-site-verification=ATOZv4ZhgEMEB4gvomWkM_EKbEnqsQz7hSVnjYm3W5I",
      "stripe-verification=7134b106ff8f884bf66f3b73862433bcbf35891599b2a3433f83e288ff542077"
    ],
    "ns": [
      "ns-cloud-e4.googledomains.com.",
      "ns-cloud-e3.googledomains.com.",
      "ns-cloud-e1.googledomains.com.",
      "ns-cloud-e2.googledomains.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; rua=mailto:dmarc_agg@vali.email,mailto:dmarc_reports@mongodb.com; ruf=mailto:1eed4417@forensics.dmarc-report.com,mailto:dmarc_reports@mongodb.com"
    ],
    "caa": []
  },
  "tailscale.com": {
    "host": "tailscale.com",
    "latencyMs": 365,
    "mxMs": 81,
    "txtMs": 350,
    "nsMs": 167,
    "dmarcMs": 84,
    "caaMs": 171,
    "mx": [
      "1 aspmx.l.google.com.",
      "5 alt2.aspmx.l.google.com.",
      "10 alt3.aspmx.l.google.com.",
      "5 alt1.aspmx.l.google.com.",
      "10 alt4.aspmx.l.google.com."
    ],
    "txt": [
      "notion-domain-verification=5N4i2ZyFxTIAh8yjBjVknqRdZp9BFylUmFFV3h6M3sg",
      "v=spf1 include:_spf.google.com include:_spf.salesforce.com include:40004831.spf02.hubspotemail.net ~all",
      "figma-domain-verification=1c2de6e8a2ed198f2e74b79eb341b1e7fa0c2f8f77d967c3df1a34dc7b1b9392-1727189921",
      "stripe-verification=0ba99cfebb16921aa06471ec2581cf92c47b39cb15a8877a174bb78829e18603",
      "MS=ms19736920",
      "atlassian-domain-verification=nffRaFBNr1PtD33kaEsaD9CvW1YDeLVUva1REQBQXomao5ORxyNOYh8uEBKGJXt1",
      "MS=ms46037000",
      "stripe-verification=5fcd1c876b6a81bf6ec1888417271c54c1a7186b90e858e181224cc31b2c93ce",
      "google-site-verification=uvcAEZ3qnz0lx7zpKE9DMg7FqYBSPuVK61d7zlxew3g",
      "stripe-verification=d1e4db8d6a928fe01eaf24de20ea7dc4c6ebc1fa91940e3a6a0cc59082025114",
      "google-site-verification=4uv57KflyDjYKic07oPiF5ypArLxQQYp_e-u2RCQ2rE",
      "docusign=4439b37d-1420-4f35-9b8f-f2e1b1f97525",
      "docker-verification=3d97b1d0-f13c-49a5-a608-a4e126994fb2",
      "google-site-verification=FdhZ5m0ygy7zoBLQNWvqJ3v0wQop9dTu5ZHYvojZlPE",
      "google-site-verification=HHC0j5mcC05kfiQfxmiYUfsicdbGYAJyh0gKySbCcDM",
      "openai-domain-verification=dv-3qK0xjzrDgu9vT3wfpM2P0g2",
      "google-site-verification=aISd8KPh1T5nM6tv78IhxrYXTvLqrjMLcOsV6tDc9xw",
      "stripe-verification=a72a667972336ba404d79c4c29f31c0e9226e2260da4c6a4c7dce3af1ec200ca",
      "anthropic-domain-verification-vpgx4y=uwN6CwOz0NQijKYGDthCAEt9C"
    ],
    "ns": [
      "ns-1558.awsdns-02.co.uk.",
      "ns-1359.awsdns-41.org.",
      "ns-557.awsdns-05.net.",
      "ns-197.awsdns-24.com."
    ],
    "dmarc": [
      "v=DMARC1; p=reject; pct=100; rua=mailto:re+63a3a2da4e61@inbound.dmarcdigests.com; sp=reject;"
    ],
    "caa": [
      "0 issue \"amazontrust.com",
      "0 issue \"amazonaws.com",
      "0 issue \"comodoca.com",
      "0 issue \"digicert.com",
      "0 issue \"amazon.com",
      "0 issue \"awstrust.com",
      "0 issuewild \";",
      "0 issue \"letsencrypt.org"
    ]
  }
};

function hydrateCapture(item: RawIndustryCapture, batchOffsetMs: number): DomainScanResult {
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
    checkedUtc: INDUSTRY_DEMO_CAPTURED_ISO,
    traces,
    isSnapshot: true,
    snapshotCapturedUtc: INDUSTRY_DEMO_CAPTURED_UTC,
    subProbed: false,
    caaIssuers,
    spfAudit,
  };
}

const demoCache = new Map<IndustryDemoId, HydratedIndustryDemo>();

export function getIndustryDemoBatch(id: IndustryDemoId): HydratedIndustryDemo {
  const cached = demoCache.get(id);
  if (cached) return cached;

  const meta = INDUSTRY_DEMO_META.find((item) => item.id === id) ?? INDUSTRY_DEMO_META[0];
  const hosts = meta.accounts.map((acc) => acc.host);
  const domainsText = hosts.join('\n');
  const csvText = [
    'Account ID,Company,Segment,Domain',
    ...meta.accounts.map((acc) => `${acc.id},${acc.company},${acc.segment},${acc.host}`),
  ].join('\n');

  const results: Record<string, DomainScanResult> = {};
  hosts.forEach((host, idx) => {
    const capture = CAPTURED_INDUSTRY_DNS[host];
    if (capture) {
      results[host] = hydrateCapture(capture, idx * 36);
    }
  });

  const hydrated: HydratedIndustryDemo = {
    meta,
    domainsText,
    csvText,
    manualSheet: parseDomainListText(domainsText, meta.sourceName),
    csvSheet: parseCsvText(csvText, meta.sourceName, 'Domain'),
    results,
    capturedUtc: INDUSTRY_DEMO_CAPTURED_UTC,
  };

  demoCache.set(meta.id, hydrated);
  return hydrated;
}
