export type Category = 'ai' | 'crm' | 'security' | 'cloud' | 'workspace';

export type SignalConfidence = 'high' | 'medium' | 'low';

export type DnsRecordType = 'MX' | 'CNAME' | 'TXT' | 'NS' | '_dmarc TXT';

export type ResolverEndpoint =
  | 'dns.google'
  | 'cloudflare-dns.com'
  | 'mixed'
  | 'none';

export type DmarcPolicy = 'p=reject' | 'p=quarantine' | 'p=none' | null;

export type DomainStatus =
  | 'Match'
  | 'Partial match'
  | 'No signal'
  | 'Inconclusive'
  | 'Domain not found'
  | 'Invalid'
  | 'Deferred';

/** Backwards-compatible alias for DomainStatus. */
export type ScanStatus = DomainStatus;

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

export type ViewMode = 'table' | 'heatmap' | 'compare' | 'diff';

export type DohErrorKind =
  | 'timeout'
  | 'http_429'
  | 'http_5xx'
  | 'network'
  | 'truncated'
  | 'servfail'
  | 'question_mismatch'
  | 'aborted';

export type DohPacketStatus =
  | 'queued'
  | 'in_flight'
  | 'hedged'
  | 'ok'
  | 'nxdomain'
  | 'error'
  | 'skipped';

export interface DohPacketTrace {
  id: string;
  host: string;
  source: DnsRecordType;
  qname: string;
  qtype: 'MX' | 'CNAME' | 'TXT' | 'NS';
  status: DohPacketStatus;
  startedAtMs: number;
  endedAtMs: number;
  durationMs: number;
  resolver: ResolverEndpoint | 'cache';
  hedged: boolean;
  winner: 'primary' | 'secondary' | 'cache' | 'none';
  httpStatus?: number;
  dnsStatus?: number;
  answerCount: number;
  minTtlSec?: number;
  matchedVendorNames?: string[];
  errorKind?: DohErrorKind;
}

export interface ProgressiveDomainUpdate {
  host: string;
  phase: 'started' | 'record' | 'completed';
  completedSources: number;
  totalSources: number;
  trace?: DohPacketTrace;
  partialResult: DomainScanResult;
}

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
  /** True when an explicit verification token belongs to the domain's own brand (e.g. stripe-verification on stripe.com). */
  isOwnBrand?: boolean;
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
  /** True when the matched vendor matches the scanned domain's own brand. */
  isOwnBrand?: boolean;
}

export interface DomainScanResult {
  host: string;
  normalizedHost: string;
  status: DomainStatus;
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
  /** Per-record DoH packet traces for Live Packet Waterfall & diagnostics. */
  traces?: DohPacketTrace[];
  /** True when hydrated from a bundled or saved snapshot instead of a live browser fetch. */
  isSnapshot?: boolean;
  /** Human UTC date label when hydrated from a verified snapshot. */
  snapshotCapturedUtc?: string;
  /** True when every record was served from the in-memory DoH TTL cache. */
  fromCache?: boolean;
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

export type OutreachPersona = 'engineering' | 'revops' | 'security';

export interface PersonaOutreachVariant {
  persona: OutreachPersona;
  label: string;
  targetTitle: string;
  anchorSignals: string[];
  emailSubject: string;
  emailBody: string;
  talkingPoints: string[];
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
  defaultPersona: OutreachPersona;
  variants: Record<OutreachPersona, PersonaOutreachVariant>;
}

export type BriefFormat = '16:9' | '9:16';

export interface BatchProgress {
  done: number;
  total: number;
  host: string;
  result: DomainScanResult;
}

export type EmailAuthGrade = 'A+' | 'A' | 'B' | 'C' | 'F';

export interface MaturityProofItem {
  id: string;
  pillar: 'ai' | 'emailAuth' | 'security';
  label: string;
  points: number;
  maxPoints: number;
  matched: boolean;
  vendorName?: string;
  recordType?: DnsRecordType;
  excerpt?: string;
}

export interface MaturityScorecard {
  host: string;
  aiReadiness: number;
  aiTier: 'AI-Native' | 'AI-Adopting' | 'Modern Dev' | 'No Public AI';
  emailAuthScore: number;
  emailAuthGrade: EmailAuthGrade;
  securityDepth: number;
  securityTier:
    | 'Enterprise Hardened'
    | 'Structured SecOps'
    | 'Baseline Posture'
    | 'Minimal Public Signals';
  composite: number;
  proofItems: MaturityProofItem[];
}

export interface BatchMaturityRollup {
  scannedCount: number;
  avgComposite: number;
  avgAiReadiness: number;
  avgEmailAuth: number;
  avgSecurityDepth: number;
  aiNativeCount: number;
  dmarcStrictCount: number;
  securityHardenedCount: number;
}

export interface SharedVendorComparison {
  name: string;
  category: Category;
  signalA: GroupedSignal;
  signalB: GroupedSignal;
}

export interface DisplacementAngle {
  kind: 'auth-gap' | 'ai-gap' | 'security-gap' | 'category-gap' | 'infra-divergence';
  headline: string;
  evidence: string;
  angle: string;
}

export interface StackComparison {
  hostA: string;
  hostB: string;
  resultA: DomainScanResult;
  resultB: DomainScanResult;
  maturityA: MaturityScorecard;
  maturityB: MaturityScorecard;
  shared: SharedVendorComparison[];
  uniqueA: GroupedSignal[];
  uniqueB: GroupedSignal[];
  jaccardPct: number;
  categoryBreakdown: Record<Category, { onlyA: number; shared: number; onlyB: number }>;
  maturityDelta: {
    composite: number;
    aiReadiness: number;
    emailAuthScore: number;
    securityDepth: number;
  };
  displacementAngles: DisplacementAngle[];
  markdown: string;
}

export interface SavedSnapshot {
  id: string;
  label: string;
  sourceName: string;
  savedUtc: string;
  savedDateLabel: string;
  pinned?: boolean;
  hosts: string[];
  results: Record<string, DomainScanResult>;
  summary: {
    accountCount: number;
    matchedCount: number;
    uniqueVendorCount: number;
    avgAiReadiness: number;
    avgEmailAuth: number;
    avgSecurityDepth: number;
  };
}

export interface HostSnapshotDiff {
  host: string;
  addedVendors: GroupedSignal[];
  removedVendors: GroupedSignal[];
  dmarcChanged: boolean;
  dmarcBefore: DmarcPolicy;
  dmarcAfter: DmarcPolicy;
  spfChanged: boolean;
  maturityDelta: {
    composite: number;
    aiReadiness: number;
    emailAuthScore: number;
    securityDepth: number;
  };
  hasChanges: boolean;
}

export interface SnapshotDiff {
  addedVendors: Array<{ host: string; signal: GroupedSignal }>;
  removedVendors: Array<{ host: string; signal: GroupedSignal }>;
  dmarcChanged: Array<{ host: string; before: DmarcPolicy; after: DmarcPolicy }>;
  hostDiffs: HostSnapshotDiff[];
  overlappingHosts: string[];
  unchangedHosts: string[];
  summary: {
    totalAdded: number;
    totalRemoved: number;
    totalDmarcChanges: number;
    changedHostCount: number;
    unchangedHostCount: number;
    headline: string;
  };
}

export type TopologyLayoutMode = 'bipartite-force' | 'category-orbit';

export interface TopologyNode {
  id: string;
  kind: 'account' | 'vendor';
  label: string;
  category?: Category;
  host?: string;
  overlapCount: number;
  maturityScore?: number;
  dmarcPolicy?: DmarcPolicy;
  isSelfVerification?: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  pinned: boolean;
  radius: number;
  targetRingRadius?: number;
  targetAngle?: number;
}

export interface TopologyEdge {
  id: string;
  sourceId: string;
  targetId: string;
  category: Category;
  confidence: SignalConfidence;
  recordTypes: DnsRecordType[];
  excerpt: string;
  resolver: ResolverEndpoint;
  latencyMs: number;
}

export interface LivePacketBeam {
  id: string;
  host: string;
  recordType: DnsRecordType;
  resolver: 'dns.google' | 'cloudflare-dns.com';
  phase: 'outbound' | 'failover' | 'inbound';
  startedAtMs: number;
  durationMs: number;
  status: 'in_flight' | 'ok' | 'nxdomain' | 'error';
}

export interface TopologyGraphModel {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  accountIds: string[];
  vendorIds: string[];
  sharedVendorCount: number;
  settled: boolean;
  maxSpeed: number;
  /** Simulation thermal energy [0..1] for smooth cooling to < 0.02 px/s rest. */
  alpha?: number;
}
