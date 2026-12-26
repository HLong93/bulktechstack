export type Category = 'ai' | 'crm' | 'security' | 'cloud' | 'workspace';

export type SignalConfidence = 'high' | 'medium' | 'low';

export type DnsRecordType = 'MX' | 'CNAME' | 'TXT' | 'NS' | '_dmarc TXT';

export type ResolverEndpoint =
  | 'dns.google'
  | 'cloudflare-dns.com'
  | 'mixed'
  | 'none';

export type DmarcPolicy = 'p=reject' | 'p=quarantine' | 'p=none' | null;

export type ScanStatus =
  | 'Match'
  | 'Partial match'
  | 'No signal'
  | 'Inconclusive'
  | 'Domain not found'
  | 'Invalid';

export type ThemeMode = 'obsidian' | 'daylight';

export type RoutePath =
  | '/'
  | '/csv-tech-stack-checker'
  | '/vendors'
  | '/methodology'
  | '/pricing'
  | '/support'
  | '/privacy'
  | '/terms'
  | '/refunds';

export type ViewMode = 'table' | 'heatmap' | 'diff';

export interface CategoryMeta {
  id: Category;
  label: string;
  shortLabel: string;
  description: string;
  rank: number;
  colorObsidian: string;
  colorDaylight: string;
  badgeBgObsidian: string;
  badgeBgDaylight: string;
}

export interface EmailAuthPolicySpec {
  id: 'SPF' | 'DMARC';
  name: string;
  recordTypes: DnsRecordType[];
  signatureExample: string;
  description: string;
  buyerPersona: string;
  outreachAngle: string;
}

export interface VendorSpec {
  name: string;
  category: Category;
  aliases: string;
  recordTypes: DnsRecordType[];
  signatureExample: string;
  confidenceTypical: SignalConfidence;
  buyerPersona: string;
  outreachAngle: string;
  whyHiddenFromExtensions: string;
  /** True for low-intent domain ownership tokens such as Google site verification. */
  isSelfVerification?: boolean;
}

export interface RawSignal {
  name: string;
  category: Category | 'auth';
  type: DnsRecordType;
  confidence: SignalConfidence;
  excerpt: string;
  isSelfVerification?: boolean;
}

export interface GroupedSignal {
  name: string;
  category: Category | 'auth';
  highestConfidence: SignalConfidence;
  recordTypes: DnsRecordType[];
  bestExcerpt: string;
  matchCount: number;
  excerpts: string[];
  isSelfVerification: boolean;
  isPolicy: boolean;
}

export interface DomainScanResult {
  host: string;
  normalizedHost: string;
  status: ScanStatus;
  latencyMs: number;
  resolverUsed: ResolverEndpoint;
  dmarcPolicy: DmarcPolicy;
  hasSpf: boolean;
  groupedSignals: GroupedSignal[];
  rawSignals: RawSignal[];
  failedSources: DnsRecordType[];
  checkedUtc: string;
  /** Optional raw error summary for Invalid or failed host scans. */
  note?: string;
}

export interface BatchRow {
  /** 1-based original row index in input or CSV. */
  rowNumber: number;
  /** Original input value before normalization. */
  rawDomain: string;
  /** Normalized apex/host string, empty if invalid. */
  host: string;
  /** True if syntax validation failed. */
  isInvalid: boolean;
  /** True if this normalized host appeared earlier in the batch. */
  isDuplicate: boolean;
  /** Number of total rows sharing this normalized host. */
  duplicateCount: number;
  /** Preserved arbitrary CSV columns keyed by header name. */
  extraColumns: Record<string, string>;
}

export interface ParsedSheet {
  sourceName: string;
  headers: string[];
  domainColumn: string;
  rows: BatchRow[];
  uniqueHosts: string[];
  duplicateRows: number;
  invalidRows: number;
  totalRows: number;
  error: string | null;
}

export interface PresetBatch {
  id: 'ai-giants' | 'enterprise-sec' | 'plg-saas' | 'crm-dup-test';
  label: string;
  shortLabel: string;
  description: string;
  kind: 'domains' | 'csv';
  domains: string[];
  csvContent?: string;
  highlights: string[];
}

export interface OutreachDossier {
  host: string;
  checkedDateLabel: string;
  primaryPersona: string;
  secondaryPersona: string;
  crmNote: string;
  emailSubject: string;
  emailBody: string;
  talkingPoints: string[];
  markdown: string;
}

export type BriefFormat = '16:9' | '9:16';

export interface BatchProgress {
  done: number;
  total: number;
  host: string;
  result: DomainScanResult;
}
