import type { IndustryDemoOption, PresetBatch } from './types';

export const INDUSTRY_DEMO_OPTIONS: readonly IndustryDemoOption[] = [
  {
    id: 'ai-saas-10',
    label: 'AI SaaS (10 domains)',
    shortLabel: 'AI SaaS',
    count: 10,
    highlight: '10 SaaS',
    description: '10 modern AI & SaaS accounts with verified public DNS records and ready-to-download CSV.',
  },
  {
    id: 'dtc-shopify-10',
    label: 'DTC Shopify (10 domains)',
    shortLabel: 'DTC Shopify',
    count: 10,
    highlight: '10 DTC',
    description: '10 DTC Shopify brands exposing Klaviyo, Shopify, mail relays, and DMARC posture.',
  },
  {
    id: 'devtools-10',
    label: 'DevTools (10 domains)',
    shortLabel: 'DevTools',
    count: 10,
    highlight: '10 DevTools',
    description: '10 developer infrastructure companies with dense AI, cloud, and zero-trust DNS signals.',
  },
] as const;

export const PRESET_BATCHES: readonly PresetBatch[] = [
  {
    id: 'ai-giants',
    label: 'AI & Modern SaaS',
    shortLabel: 'AI Giants',
    description: 'High-velocity SaaS leaders with dense AI, developer, and RevOps DNS signatures.',
    kind: 'domains',
    domains: ['stripe.com', 'linear.app', 'figma.com', 'vercel.com', 'hubspot.com'],
    highlights: ['AI verification', 'Cloud edge', 'GTM relays'],
  },
  {
    id: 'enterprise-sec',
    label: 'Enterprise Security',
    shortLabel: 'Enterprise Sec',
    description: 'Zero-trust leaders demonstrating strict DMARC enforcement and enterprise mail gateways.',
    kind: 'domains',
    domains: ['okta.com', 'crowdstrike.com', 'cloudflare.com', 'datadog.com', 'snowflake.com'],
    highlights: ['DMARC p=reject', 'IAM & SSO', 'Mail gateways'],
  },
  {
    id: 'plg-saas',
    label: 'PLG & Collab',
    shortLabel: 'PLG SaaS',
    description: 'Product-led growth teams revealing workspace ownership, support desks, and analytics stacks.',
    kind: 'domains',
    domains: ['notion.so', 'airtable.com', 'loom.com', 'calendly.com', 'intercom.com'],
    highlights: ['Workspace apps', 'Support relays', 'Growth telemetry'],
  },
  {
    id: 'crm-dup-test',
    label: 'CRM Dup Preservation',
    shortLabel: 'CRM Dup CSV',
    description: '4-row CSV carrying duplicate stripe.com Account IDs (A21 & D48) plus Company, Owner, and ARR columns.',
    kind: 'csv',
    domains: ['stripe.com', 'linear.app', 'figma.com'],
    csvContent: [
      'Account ID,Company,Domain,Owner,ARR',
      'A21,Stripe Core,stripe.com,Maya Lin,$420k',
      'B09,Linear Labs,linear.app,Daniel Cho,$180k',
      'C14,Figma Design,figma.com,Hannah Patel,$640k',
      'D48,Stripe Enterprise,stripe.com,Jordan Reyes,$910k',
    ].join('\n'),
    highlights: ['2× stripe.com rows', 'Preserved IDs', 'BOM CSV export'],
  },
] as const;

export const XRAY_QUICK_DOMAINS = [
  'stripe.com',
  'linear.app',
  'figma.com',
  'hubspot.com',
  'okta.com',
] as const;

export function getPresetById(id: PresetBatch['id']): PresetBatch {
  const found = PRESET_BATCHES.find((p) => p.id === id);
  return found ?? PRESET_BATCHES[0];
}
