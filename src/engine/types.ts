export type Category = 'ai' | 'crm' | 'security' | 'cloud' | 'workspace';

export type SignalConfidence = 'high' | 'medium' | 'low';

export type DnsRecordType =
  | 'MX'
  | 'CNAME'
  | 'TXT'
  | 'NS'
  | '_dmarc TXT'
  | 'CAA'
  | 'SUB';

export type SubdomainProbePrefix = 'help' | 'status' | 'docs' | 'careers';

export type DohQueryType = 'MX' | 'CNAME' | 'TXT' | 'NS' | 'CAA';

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
  | '/csv-tech-stack-checker/'
  | '/csv-batch-capacity-planner/'
  | '/compare/'
  | '/builtwith-vs-wappalyzer/'
  | '/vs-builtwith/'
  | '/mxtoolbox-alternative/'
  | '/wappalyzer-alternative/'
  | '/vs-runsonwhat/'
  | '/vendors'
  | '/methodology'
  | '/about/'
  | '/pricing'
  | '/pricing/'
  | '/support'
  | '/contact/'
  | '/privacy'
  | '/privacy/'
  | '/terms'
  | '/terms/'
  | '/refunds'
  | '/refunds/'
  | '/cookies/'
  | '/404';

export type ViewMode = 'table' | 'heatmap' | 'compare' | 'diff' | 'watchlist';

export type TopologyLensMode = 'all' | 'blind-spot' | 'icp-match';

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
  qtype: DohQueryType;
  subdomainPrefix?: SubdomainProbePrefix;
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

export interface SubdomainProbeResult {
  prefix: SubdomainProbePrefix;
  qname: string;
  status: 'ok' | 'nxdomain' | 'error';
  targets: string[];
  matchedVendors: string[];
  latencyMs: number;
  resolver: ResolverEndpoint | 'cache';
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
  /** Stable lowercase snake_case identifier, e.g. 'anthropic', 'aws_route53'. */
  id: string;
  name: string;
  category: Category;
  aliases: string;
  /** Optional strict ES2022 regex source (compiled case-insensitive) for high-precision tokens/CAA/SUB. */
  matchPattern?: string;
  /** Self-domains excluded from third-party attribution (flagged isOwnBrand if explicit TXT). */
  excludeDomains?: readonly string[];
  /** Optional subdomain hints when matched via opt-in SUB CNAME probes. */
  subdomainHints?: readonly SubdomainProbePrefix[];
  recordTypes: DnsRecordType[];
  signatureExample: string;
  confidenceTypical: SignalConfidence;
  buyerPersona: string;
  outreachAngle: string;
  whyHiddenFromExtensions: string;
  /** false = strictly DNS-only (invisible to DOM/script extensions); 'partial' = may also appear client-side. */
  extensionVisible: false | 'partial';
  /** Conservative published annual USD tier range [min, max]; [0, 0] for free utilities/verifications. */
  estAnnualTierUsd: readonly [number, number];
  /** Concise RevOps displacement cue used in 'sell-against' playbooks. */
  displacementCue: string;
  /** Concise RevOps integration/expansion cue used in 'sell-alongside' playbooks. */
  coSellCue: string;
  /** True for low-intent domain ownership tokens such as Google site verification. */
  isSelfVerification?: boolean;
}

export type VendorRule = VendorSpec;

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

export type SpfQualifier = '-all' | '~all' | '?all' | '+all' | 'redirect' | 'none';
export type SpfAuditStatus = 'safe' | 'warning' | 'overflow' | 'missing';

export interface SpfMechanismEntry {
  mechanism:
    | 'include'
    | 'a'
    | 'mx'
    | 'ptr'
    | 'exists'
    | 'redirect'
    | 'ip4'
    | 'ip6'
    | 'all'
    | 'exp';
  raw: string;
  value: string;
  /** True for mechanisms that consume RFC 7208 section 4.6.4 DNS lookups (include, a, mx, ptr, exists, redirect). */
  countsTowardLimit: boolean;
  /** Optional mapped vendor name if recognized (e.g. '_spf.google.com' maps to 'Google Workspace'). */
  vendorName?: string;
}

export interface SpfFinding {
  id: string;
  severity: 'ok' | 'warn' | 'err';
  title: string;
  detail: string;
  rfcRef?: string;
}

export interface SpfAuditReport {
  host: string;
  rawSpf: string | null;
  spfRecordCount: number;
  multipleSpfRecords: boolean;
  /** Direct top-level RFC 7208 DNS lookup count (0..N); excludes ip4/ip6/all/exp. */
  lookupCount: number;
  /** Fixed RFC 7208 cap = 10. */
  maxLookups: 10;
  countsByMechanism: {
    include: number;
    a: number;
    mx: number;
    ptr: number;
    exists: number;
    redirect: number;
  };
  mechanisms: SpfMechanismEntry[];
  qualifier: SpfQualifier;
  status: SpfAuditStatus;
  /** True when DMARC is p=none or missing alongside this SPF posture. */
  dmarcSpoofExposure?: boolean;
  findings: SpfFinding[];
  /** Explicit honesty notice: direct top-level count; nested includes may increase effective hops. */
  scopeNote: string;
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
  /** True when opt-in deep subdomain CNAME probes (help/status/docs/careers) ran for this scan. */
  subProbed?: boolean;
  /** Structured results for opt-in subdomain CNAME probes. */
  subdomainProbes?: SubdomainProbeResult[];
  /** Normalized PKI certificate authorities parsed from RFC 8659 CAA records. */
  caaIssuers?: string[];
  /** Deterministic RFC 7208 SPF audit summary computed from raw TXT records. */
  spfAudit?: SpfAuditReport;
}

export interface VendorExtensionStats {
  total: number;
  blindSpotCount: number;
  partialCount: number;
  blindSpotPct: number;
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

export type IndustryDemoId = 'ai-saas-10' | 'dtc-shopify-10' | 'devtools-10';

export interface IndustryDemoOption {
  id: IndustryDemoId;
  label: string;
  shortLabel: string;
  count: number;
  highlight: string;
  description: string;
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

export type OutreachChannel = 'cold-email' | 'linkedin-dm' | 'pre-call-brief';

export interface MultiChannelOutreach {
  coldEmail: {
    subject: string;
    body: string;
    wordCount: number;
  };
  linkedinDm: {
    body: string;
    charCount: number;
  };
  preCallBrief: {
    openingHypothesis: string;
    discoveryQuestions: string[];
    riskFlags: string[];
    anchorEvidence: string[];
  };
}

export interface PersonaOutreachVariant {
  persona: OutreachPersona;
  label: string;
  targetTitle: string;
  anchorSignals: string[];
  emailSubject: string;
  emailBody: string;
  talkingPoints: string[];
  channels: MultiChannelOutreach;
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

export type PlaybookMode = 'sell-against' | 'sell-alongside';
export type PriorityTier = 'Hot' | 'Warm' | 'Monitor';

export interface IcpPlaybook {
  id: string;
  name: string;
  shortLabel: string;
  mode: PlaybookMode;
  description: string;
  /** Canonical VendorSpec.name values targeted by this playbook. */
  targetVendors: readonly string[];
  /** Optional policy triggers (used e.g. by Email Security Hardening playbook). */
  policyTriggers?: {
    weakOrMissingDmarc?: boolean;
    spfWarningOrOverflow?: boolean;
    missingSeg?: boolean;
  };
  isCustom?: boolean;
}

export interface IcpMatchedHook {
  kind: 'vendor' | 'policy';
  label: string;
  category: Category | 'auth';
  recordTypes: DnsRecordType[];
  excerpt: string;
  cue: string;
  points: number;
  extensionVisible: false | 'partial' | 'dns-policy';
}

export interface VendorSpendEstimate {
  vendorName: string;
  category: Category;
  minUsd: number;
  maxUsd: number;
  confidence: SignalConfidence;
  extensionVisible: false | 'partial';
}

export interface AccountIcpAssessment {
  host: string;
  playbookId: string;
  mode: PlaybookMode;
  fitScore: number;
  priorityTier: PriorityTier;
  matchedHooks: IcpMatchedHook[];
  extensionBlindSpotCount: number;
  extensionPartialCount: number;
  extensionBlindSpotPct: number;
  estAnnualFootprintUsd: readonly [number, number];
  spendBreakdown: VendorSpendEstimate[];
  disclosure: string;
}

export interface BatchIcpRollup {
  playbookId: string;
  hotCount: number;
  warmCount: number;
  monitorCount: number;
  avgFitScore: number;
  avgBlindSpotPct: number;
  totalBlindSpotSignals: number;
  totalCoreSignals: number;
  aggregateSpendFloorUsd: readonly [number, number];
}

export type AiPromptProvider = 'claude' | 'chatgpt' | 'generic';

export interface AiBridgePayload {
  schema: 'bulktechstack.v3.account';
  capturedUtc: string;
  host: string;
  status: DomainStatus;
  resolver: ResolverEndpoint;
  latencyMs: number;
  subProbed: boolean;
  caaIssuers: string[];
  emailAuth: {
    dmarcPolicy: DmarcPolicy;
    hasSpf: boolean;
    grade: EmailAuthGrade;
    spfStatus: SpfAuditStatus;
    spfLookupCount: number;
    spfQualifier: SpfQualifier;
  };
  maturity: {
    composite: number;
    aiReadiness: number;
    emailAuthScore: number;
    securityDepth: number;
  };
  blindSpot: {
    dnsOnlyCount: number;
    partialCount: number;
    blindSpotPct: number;
  };
  icp?: {
    playbookId: string;
    playbookName: string;
    mode: PlaybookMode;
    fitScore: number;
    priorityTier: PriorityTier;
    matchedHooks: string[];
  };
  estAnnualFootprintUsd: {
    min: number;
    max: number;
    disclosure: string;
  };
  vendors: Array<{
    id: string;
    name: string;
    category: Category;
    confidence: SignalConfidence;
    recordTypes: DnsRecordType[];
    extensionVisible: false | 'partial';
    evidence: string;
  }>;
  crmColumns?: Record<string, string>;
}

export interface ZeroHallucinationPrompt {
  host: string;
  persona: OutreachPersona;
  channel: OutreachChannel;
  promptText: string;
  factCount: number;
  groundedVendors: string[];
  estimatedTokens: number;
  /** Safe URL deep-links (null if prompt exceeds 3,400 chars so UI falls back cleanly to Copy). */
  claudeUrl: string | null;
  chatgptUrl: string | null;
}

export type TrackedVendorState = 'active' | 'pending-absence' | 'confirmed-removed';

export interface TrackedVendorRecord {
  name: string;
  category: Category;
  recordTypes: DnsRecordType[];
  state: TrackedVendorState;
  consecutiveAbsences: number;
  firstSeenUtc: string;
  lastSeenUtc: string;
  lastCheckedUtc: string;
  bestExcerpt: string;
}

export type WatchlistDriftKind =
  | 'Added'
  | 'Confirmed Removed'
  | 'Pending Absence 1/2'
  | 'Auth Changed';

export interface WatchlistDriftEvent {
  id: string;
  host: string;
  kind: WatchlistDriftKind;
  detectedUtc: string;
  detectedDateLabel: string;
  vendorName?: string;
  category?: Category | 'auth';
  summary: string;
  before?: string;
  after?: string;
  acknowledged: boolean;
}

export interface WatchlistEntry {
  host: string;
  addedUtc: string;
  lastCheckedUtc: string;
  lastCheckedLabel: string;
  lastStatus: DomainStatus;
  dmarcPolicy: DmarcPolicy;
  hasSpf: boolean;
  spfStatus: SpfAuditStatus;
  subProbed: boolean;
  note?: string;
  vendors: Record<string, TrackedVendorRecord>;
  /** Most recent full DomainScanResult (traces stripped for storage thrift). */
  latestResult?: DomainScanResult;
}

export interface WatchlistState {
  version: 3;
  entries: WatchlistEntry[];
  events: WatchlistDriftEvent[];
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
  /** A saved copy of the bundled demo is still a demo, not a live scan. */
  isSample?: boolean;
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
  extensionVisible?: false | 'partial';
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
