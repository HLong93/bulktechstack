import { VENDOR_CATALOG } from '../src/engine/vendorCatalog';

export type AuditPersona = 'revops' | 'security' | 'engineering';
export type AuditDmarcPolicy = 'p=reject' | 'p=quarantine' | 'p=none' | null;
export type AuditSpfStatus = 'safe' | 'warning' | 'overflow' | 'missing';
export type AuditRiskLevel = 'Critical' | 'Elevated' | 'Moderate' | 'Low';

export interface AiAuditDomainInput {
  host: string;
  vendors: string[];
  dmarcPolicy: AuditDmarcPolicy;
  hasSpf: boolean;
  spfLookupCount: number;
  spfStatus: AuditSpfStatus;
  caaIssuers?: string[];
  blindSpotPct?: number;
  maturityComposite?: number;
}

export interface AiAuditBriefRequest {
  domains: AiAuditDomainInput[];
  persona: AuditPersona;
  goal?: string;
}

export interface PitchAngleItem {
  title: string;
  personaFit: string;
  evidenceCited: string[];
  angleCopy: string;
  talkTrack: string;
}

export interface AiAuditBriefResponse {
  mode: 'ai' | 'deterministic';
  generatedAt: string;
  privacyGuarantee: string;
  persona: AuditPersona;
  domainCount: number;
  strippedPiiCount: number;
  executiveSummary: {
    headline: string;
    stackHealthScore: number;
    extensionBlindSpotEdge: string;
    topRiskLevel: AuditRiskLevel;
  };
  securityGapCard: {
    dmarcRisk: string;
    spfRisk: string;
    urgentFinding: string;
    discoveryQuestions: [string, string];
  };
  pitchAngles: [PitchAngleItem, PitchAngleItem, PitchAngleItem];
  outreachPack: {
    coldEmail: {
      subject: string;
      body: string;
      wordCount: number;
    };
    linkedinDm: {
      body: string;
      charCount: number;
    };
    preCallBrief: string[];
  };
}

export interface AiAuditEnv {
  AI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  AI_BASE_URL?: string;
  AI_API_BASE_URL?: string;
  AI_MODEL?: string;
  AI_FALLBACK_MODEL?: string;
}

export type AiFallbackReason =
  | 'none'
  | 'no_key'
  | 'timeout'
  | 'upstream_http'
  | 'json_parse'
  | 'schema'
  | 'pii'
  | 'banned_word'
  | 'unverified_vendor';

export const AI_FALLBACK_REASON_HEADER = 'X-AI-Fallback-Reason';

const MAX_PAYLOAD_BYTES = 24 * 1024;
const MAX_DOMAINS = 10;
const MAX_VENDORS_PER_DOMAIN = 40;
const MAX_CAA_PER_DOMAIN = 12;
const MAX_GOAL_CHARS = 240;
export const PRIMARY_ATTEMPT_TIMEOUT_MS = 21_000;
export const FALLBACK_ATTEMPT_TIMEOUT_MS = 14_000;
export const TOTAL_LLM_BUDGET_MS = PRIMARY_ATTEMPT_TIMEOUT_MS + FALLBACK_ATTEMPT_TIMEOUT_MS;
export const MIN_FALLBACK_TIMEOUT_MS = 2_500;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_MAX_KEYS = 500;
export const LLM_MAX_TOKENS = 1350;

export const WORKERS_AI_LLAMA_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const WORKERS_AI_MISTRAL_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const WORKERS_AI_SHORT_ALIASES: Record<string, string> = {
  'llama-3.3-70b-instruct-fp8-fast': WORKERS_AI_LLAMA_MODEL,
  'mistral-small-3.1-24b-instruct': WORKERS_AI_MISTRAL_MODEL,
};

const DISABLED_FALLBACK_VALUES = new Set(['none', 'off', 'false', 'disabled']);

const SOFT_B2B_WORD_REPLACEMENTS: Record<string, string> = {
  leverage: 'use',
  leveraged: 'used',
  leverages: 'uses',
  leveraging: 'using',
  streamline: 'simplify',
  streamlines: 'simplifies',
  streamlined: 'simplified',
  streamlining: 'simplifying',
};

const SOFT_B2B_WORDS_RE =
  /\b(?:leverage|leveraged|leverages|leveraging|streamline|streamlines|streamlined|streamlining)\b/gi;

export function sanitizeSoftB2bWords(text: string): string {
  return text.replace(SOFT_B2B_WORDS_RE, (match) => {
    const replacement = SOFT_B2B_WORD_REPLACEMENTS[match.toLowerCase()];
    if (!replacement) return match;
    if (match === match.toUpperCase() && match !== match.toLowerCase()) {
      return replacement.toUpperCase();
    }
    if (match[0] && match[0] === match[0].toUpperCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  });
}

export const BANNED_AI_WORDS_RE =
  /\b(?:delve|seamless|seamlessly|streamline|streamlined|streamlining|synergy|leverage|leveraging|revolutionize|game-changer|unlock the power|elevate|unleash|cutting-edge|tapestry|vibrant|embark|in today's fast-paced)\b/i;

const CASE_SENSITIVE_VENDOR_NAMES = new Set<string>([
  'Box',
  'Canary',
  'Cursor',
  'Drift',
  'Dust',
  'Envoy',
  'Front',
  'Gamma',
  'Gong',
  'Heap',
  'Launch',
  'Lever',
  'Linear',
  'Loom',
  'Lovable',
  'Mercury',
  'Notion',
  'Outreach',
  'Pitch',
  'Ramp',
  'Remote',
  'Render',
  'Scale',
  'Segment',
  'Sentry',
  'Signal',
  'Slack',
  'Spark',
  'Square',
  'Status',
  'Stripe',
  'Zoom',
]);

const SKIP_VENDOR_CHECK_NAMES = new Set<string>(['SPF', 'DMARC']);

export const AI_AUDIT_SYSTEM_PROMPT_V2 = [
  'You are a Principal B2B GTM & DNS Security Strategist at BulkTechStack writing concise, evidence-locked executive prospect briefs for RevOps, SecOps, and Platform Engineering leaders.',
  '',
  'ZERO-HALLUCINATION GROUNDING CONTRACT:',
  '- Every vendor name, domain host, DMARC policy (p=reject/p=quarantine/p=none/missing), SPF lookup count (X/10), and CAA issuer MUST come verbatim from verifiedDnsDomains in the user JSON.',
  '- NEVER invent vendors, employee counts, funding rounds, revenue, contact names, or DNS records not in the input.',
  '- Write crisp, compact peer-to-peer B2B copy (sentences <= 18 words, total JSON <= 1150 tokens). Zero exclamation marks. Zero fluff.',
  '- outreachPack.coldEmail (subject + body combined) MUST be <= 85 words, end with a clean low-friction question, and never cut words mid-sentence.',
  '- outreachPack.linkedinDm.body MUST be <= 260 characters.',
  '',
  'HARD COMPLIANCE & ANTI-CLICHE RULES:',
  '- Zero PII: never output emails, phone numbers, personal names, or CRM IDs.',
  "- BANNED AI WORDS (output rejected if present): delve, seamless, seamlessly, synergy, revolutionize, game-changer, unlock the power, elevate, unleash, cutting-edge, tapestry, vibrant, embark, in today's fast-paced. Prefer plain verbs like use/simplify over leverage/streamline.",
  '',
  'OUTPUT CONTRACT:',
  'Return ONE valid minified JSON object with no markdown fences and no surrounding prose. Use plain strings (not arrays) for scalar fields and an integer 0-100 for stackHealthScore:',
  '{"executiveSummary":{"headline":"<=115 chars naming exact host count, mail-auth gaps, and verified DNS vendors","stackHealthScore":0,"extensionBlindSpotEdge":"<=175 chars quantifying % of DNS-only signals invisible to browser extensions","topRiskLevel":"Critical|Elevated|Moderate|Low"},"securityGapCard":{"dmarcRisk":"<=175 chars citing exact hosts","spfRisk":"<=175 chars citing exact X/10 RFC 7208 lookup counts","urgentFinding":"<=150 chars single sharpest technical hook","discoveryQuestions":["<=140 chars question 1","<=140 chars question 2"]},"pitchAngles":[{"title":"<=90 chars","personaFit":"<=50 chars","evidenceCited":["host · exact DNS proof"],"angleCopy":"1-2 crisp sentences <=210 chars","talkTrack":"1 quoted spoken opener <=170 chars"}],"outreachPack":{"coldEmail":{"subject":"<=60 chars","body":"<=70 words so subject+body<=85 words"},"linkedinDm":{"body":"<=250 chars"},"preCallBrief":["bullet 1 <=140 chars","bullet 2 <=140 chars","bullet 3 <=140 chars","bullet 4 <=140 chars"]}}',
  'Always return 3 concise pitchAngles, 2 discoveryQuestions, and 4 preCallBrief bullets.',
].join('\n');

export function trimAtWordBoundary(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (maxChars <= 0 || !clean) return '';
  if (clean.length <= maxChars) {
    return clean.replace(/[,;:\s\-–—/.?!]+$/, '');
  }
  const window = clean.slice(0, maxChars + 1);
  const lastSpace = window.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxChars * 0.45) ? window.slice(0, lastSpace) : clean.slice(0, maxChars);
  return cut.replace(/[,;:\s\-–—/.?!]+$/, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findUnverifiedVendorMention(
  proseText: string,
  domains: AiAuditDomainInput[]
): string | null {
  const allowedVendorLower = new Set<string>();
  const hostRootLower = new Set<string>();

  for (const d of domains) {
    const rootLabel = d.host.split('.')[0]?.toLowerCase();
    if (rootLabel) hostRootLower.add(rootLabel);
    for (const v of d.vendors) {
      const lower = v.trim().toLowerCase();
      if (lower) allowedVendorLower.add(lower);
    }
    for (const issuer of d.caaIssuers ?? []) {
      const lower = issuer.trim().toLowerCase();
      if (lower) allowedVendorLower.add(lower);
    }
  }

  for (const spec of VENDOR_CATALOG) {
    if (spec.isSelfVerification || SKIP_VENDOR_CHECK_NAMES.has(spec.name)) continue;
    const lowerName = spec.name.toLowerCase();
    if (allowedVendorLower.has(lowerName)) continue;
    if (hostRootLower.has(lowerName.replace(/\s+/g, ''))) continue;

    let coveredByAllowed = false;
    for (const allowed of allowedVendorLower) {
      if (allowed.includes(lowerName) || lowerName.includes(allowed)) {
        coveredByAllowed = true;
        break;
      }
    }
    if (coveredByAllowed) continue;

    const flags = CASE_SENSITIVE_VENDOR_NAMES.has(spec.name) ? '' : 'i';
    const pattern = new RegExp(`\\b${escapeRegExp(spec.name)}\\b`, flags);
    if (pattern.test(proseText)) {
      return spec.name;
    }
  }

  return null;
}

export const AI_AUDIT_PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
};

const VALID_PERSONAS = new Set<AuditPersona>(['revops', 'security', 'engineering']);
const VALID_DMARC = new Set<AuditDmarcPolicy>(['p=reject', 'p=quarantine', 'p=none', null]);
const VALID_SPF_STATUS = new Set<AuditSpfStatus>(['safe', 'warning', 'overflow', 'missing']);

const ALLOWED_TOP_KEYS = new Set(['domains', 'persona', 'goal']);
const ALLOWED_DOMAIN_KEYS = new Set([
  'host',
  'vendors',
  'dmarcPolicy',
  'hasSpf',
  'spfLookupCount',
  'spfStatus',
  'caaIssuers',
  'blindSpotPct',
  'maturityComposite',
]);

const FORBIDDEN_PII_KEY_RE =
  /^(?:e?_?mail|phone|mobile|tel|telephone|contact|contact_?name|first_?name|last_?name|full_?name|person|owner|rep|sdr|ae|account_?id|crm_?id|sf_?id|salesforce_?id|hubspot_?id|lead_?id|contact_?id|deal_?id|opp_?id|customer_?id|extra_?columns|crm_?columns|ssn|address|street|zip|postal|user_?name|rows)$/i;

const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const SFDC_ID_RE = /\b(?:001|003|005|006|00Q|00D)[a-zA-Z0-9]{12,15}\b/g;
const PREFIXED_CRM_ID_RE =
  /\b(?:acc|acct|crm|sf|sfdc|hs|hubspot|lead|contact|deal|opp|cust)[_-][a-zA-Z0-9_-]{3,}\b/gi;
const LABELED_CRM_ID_RE =
  /\b(?:account|crm|contact|lead|record|customer|salesforce|hubspot)[\s_-]*id\s*[:=#-]?\s*[a-z0-9_-]{2,}\b/gi;

const NAME_PREFIX_WORDS = new Set<string>([
  'to',
  'for',
  'with',
  'attn',
  'attention',
  'contact',
  'contacted',
  'contacting',
  'ask',
  'asked',
  'asking',
  'email',
  'emailed',
  'emailing',
  'call',
  'called',
  'calling',
  'reach',
  'reached',
  'reaching',
  'pitch',
  'pitched',
  'pitching',
  'owner',
  'rep',
  'from',
  'cc',
  'bcc',
  'hi',
  'hello',
  'dear',
  'hey',
  'message',
  'messaged',
  'messaging',
  'ping',
  'pinged',
  'notify',
  'notified',
  'tell',
  'told',
  'send',
  'sent',
  'help',
  'mention',
  'mentioned',
  'target',
  'targeted',
  'targeting',
  'brief',
  'briefed',
  'meet',
  'met',
  'meeting',
  'speak',
  'spoke',
  'talk',
  'talked',
  'check',
  'sync',
  'share',
  'connect',
  'invite',
  'invited',
  'remind',
  'update',
  'copy',
  'copied',
  'intro',
  'introduce',
  'introduced',
  'approach',
  'engage',
  'have',
  'get',
  'let',
  'poc',
  'buyer',
  'lead',
  'stakeholder',
  'prospect',
  'sponsor',
  'champion',
  'person',
  'name',
  'ciso',
  'ceo',
  'cto',
  'cfo',
  'cio',
  'vp',
  'director',
  'manager',
]);

const EXPLICIT_ALLCAPS_NAME_PREFIXES = new Set<string>([
  'attn',
  'attention',
  'contact',
  'contacted',
  'to',
  'for',
  'from',
  'cc',
  'bcc',
  'dear',
  'hi',
  'hello',
  'ask',
  'email',
  'call',
  'reach',
  'pitch',
  'owner',
  'rep',
  'poc',
  'buyer',
  'stakeholder',
  'person',
  'name',
  'with',
]);

const HONORIFIC_RE = /^(?:mr|mrs|ms|miss|dr|prof)\.?$/i;

const NATURAL_SUBJECT_FOLLOW_RE =
  /^(?:(?:'s|’s)\b|\s*[,(\u2014\u2013:-]|\s+(?:asked|ask|wants|want|needs|need|cares|care|requested|request|requires|require|mentioned|mention|said|told|replied|responded|flagged|owns|own|leads|lead|runs|run|manages|manage|handles|handle|oversees|oversee|heads|head|directs|direct|evaluated|evaluates|reviewing|reviewed|looking|works|worked|joined|uses|booked|scheduled|opened|clicked|emailed|called|messaged|is|was|will|would|can|could|should|has|have|had|at|from|about|regarding|concerning|on)\b)/i;

const NON_NAME_STOPWORDS = new Set<string>([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'not', 'no', 'yes',
  'about', 'regarding', 'concerning', 'for', 'with', 'without', 'from', 'to', 'into', 'onto',
  'of', 'in', 'on', 'at', 'by', 'as', 'over', 'under', 'through', 'across', 'after', 'before',
  'during', 'around', 'against', 'between', 'among', 'within', 'via', 'per', 'out', 'up', 'down',
  'this', 'that', 'these', 'those', 'our', 'your', 'their', 'my', 'his', 'her', 'its', 'we', 'you', 'they',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'has', 'have', 'had', 'do', 'does', 'did',
  'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must',
  'all', 'any', 'both', 'each', 'every', 'more', 'most', 'other', 'some', 'such', 'only', 'very',
  'just', 'also', 'now', 'then', 'here', 'there', 'when', 'where', 'why', 'how', 'who', 'what', 'which',
  'please', 'thanks', 'thank', 'stakeholder',
]);

const B2B_TECH_ACRONYMS_LOWER = new Set<string>([
  'dmarc', 'spf', 'dkim', 'caa', 'dns', 'txt', 'mx', 'ns', 'cname', 'pki', 'tls', 'ssl', 'bimi', 'smtp',
  'ai', 'b2b', 'gtm', 'saas', 'revops', 'secops', 'devops', 'fintech', 'devtools', 'martech', 'adtech',
  'ciso', 'ceo', 'cto', 'cfo', 'cio', 'coo', 'cro', 'cmo', 'vp', 'svp', 'evp', 'sdr', 'bdr', 'ae',
  'crm', 'csv', 'rfc', 'aws', 'gcp', 'ses', 'sso', 'iam', 'soc', 'gdpr', 'hipaa', 'pci', 'iso', 'api',
  'edr', 'xdr', 'siem', 'waf', 'cdn', 'roi', 'arr', 'icp', 'abm', 'mql', 'sql', 'dom', 'url', 'http', 'https',
  'it', 'us', 'eu', 'uk', 'q1', 'q2', 'q3', 'q4', 'h1', 'h2',
]);

const B2B_SAFE_TITLE_PHRASES = new Set<string>([
  'enterprise saas',
  'revenue ops',
  'sales ops',
  'email security',
  'cloud security',
  'zero trust',
  'google workspace',
  'google cloud',
  'google trust',
  'microsoft 365',
  'amazon ses',
  'amazon trust',
  'aws route',
  'adobe marketo',
  'apple domain',
  'atlassian statuspage',
  'barracuda email',
  'better stack',
  'campaign monitor',
  'cisco webex',
  'duo security',
  'help scout',
  'hugging face',
  'proton mail',
  'proofpoint enterprise',
  'platform engineering',
  'security team',
  'engineering team',
  'revops team',
  'outbound team',
  'executive team',
  'sales team',
  'marketing team',
  'product team',
  'platform team',
  'board review',
  'north america',
  'united states',
  'united kingdom',
  'european union',
  'new york',
  'san francisco',
  'los angeles',
  'silicon valley',
  'bay area',
  'fintech accounts',
  'fintech security',
  'enterprise accounts',
  'series a',
  'series b',
  'series c',
  'stripe core',
  'stripe enterprise',
  'linear labs',
  'figma design',
]);

const B2B_SAFE_DOMAIN_WORDS = new Set<string>([
  'enterprise', 'security', 'engineering', 'platform', 'revenue', 'sales', 'marketing', 'outbound',
  'inbound', 'cloud', 'email', 'mail', 'workspace', 'trust', 'zero', 'shadow', 'team', 'teams',
  'group', 'org', 'department', 'committee', 'leadership', 'management', 'operations', 'ops',
  'governance', 'compliance', 'architecture', 'infrastructure', 'deliverability', 'hardening',
  'enforcement', 'audit', 'review', 'brief', 'stack', 'services', 'systems', 'solutions', 'accounts',
  'account', 'prospects', 'prospect', 'vendors', 'vendor', 'records', 'record', 'policy', 'policies',
  'posture', 'migration', 'renewal', 'renewals', 'consolidation', 'verification', 'monitoring',
  'flattening', 'spoofing', 'phishing', 'encryption', 'pinning', 'controls', 'signals', 'telemetry',
  'workbench', 'studio', 'pack', 'demo', 'preset', 'batch', 'cohort', 'territory', 'pipeline',
  'sequence', 'outreach', 'discovery', 'adoption', 'readiness', 'hygiene', 'budget', 'sprawl',
  'visibility', 'resilience', 'reliability', 'velocity', 'automation', 'analytics', 'intelligence',
  'strategy', 'roadmap', 'campaign', 'wedge', 'angle', 'playbook', 'benchmark', 'scorecard',
  'domain', 'domains', 'host', 'hosts', 'sender', 'senders', 'relay', 'relays', 'gateway', 'gateways',
  'provider', 'providers', 'issuer', 'issuers', 'certificate', 'certificates', 'north', 'south',
  'east', 'west', 'america', 'europe', 'asia', 'united', 'states', 'kingdom', 'series', 'global',
  'regional', 'public', 'private', 'legacy', 'modern', 'native', 'direct', 'live', 'bulk', 'tech',
  'focus', 'pitch', 'core', 'first', 'second', 'third', 'annual', 'executive', 'technical', 'data',
  'identity', 'access', 'endpoint', 'network', 'threat', 'supply', 'chain', 'buying', 'inbox',
  'placement', 'reputation', 'cold', 'pre', 'call', 'google', 'microsoft', 'amazon', 'adobe',
  'cisco', 'apple', 'oracle', 'salesforce', 'hubspot', 'cloudflare', 'okta', 'crowdstrike',
  'proofpoint', 'marketo', 'zendesk', 'stripe', 'figma', 'vercel', 'linear', 'anthropic', 'openai',
  'cursor', 'perplexity', 'datadog', 'snowflake', 'atlassian', 'github', 'gitlab', 'slack', 'notion',
  'docusign', 'sendgrid', 'postmark', 'mailgun', 'klaviyo', 'intercom', 'segment', 'mixpanel',
  'digicert', 'sectigo', 'globalsign', 'barracuda', 'mimecast', 'vanta', 'drata', 'snyk', 'wiz',
  'corp', 'inc', 'llc', 'ltd', 'labs', 'software', 'technologies', 'networks', 'financial',
]);

const TITLE_NAME_TOKEN_SRC = "(?:[A-Z][a-z]{1,20}(?:[-'](?!s\\b)[A-Z]?[a-z]{1,20})*|(?:Mc|Mac|O')[A-Z][a-z]{1,20})";
const TITLE_NAME_SEQ_SRC = `${TITLE_NAME_TOKEN_SRC}(?:\\s+[A-Z]\\.?)?\\s+${TITLE_NAME_TOKEN_SRC}(?:\\s+${TITLE_NAME_TOKEN_SRC})?`;
const ALLCAPS_NAME_SEQ_SRC = '[A-Z]{2,20}\\s+[A-Z]{2,20}';

const PREFIX_TITLE_NAME_RE = new RegExp(
  `\\b([A-Za-z]+)(\\s*(?:[:=\\u2014\\u2013-]\\s*|\\s+(?:is|was)\\s+|\\s+))(?:(?:Mr|Mrs|Ms|Miss|Dr|Prof|MR|MRS|MS|MISS|DR|PROF)\\.?\\s+)?(${TITLE_NAME_SEQ_SRC})\\b`,
  'g'
);

const PREFIX_ALLCAPS_NAME_RE = new RegExp(
  `\\b([A-Za-z]+)(\\s*(?:[:=\\u2014\\u2013-]\\s*|\\s+(?:is|was)\\s+|\\s+))(${ALLCAPS_NAME_SEQ_SRC})\\b`,
  'g'
);

const HONORIFIC_NAME_RE = new RegExp(
  `\\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\\.?\\s+(${TITLE_NAME_TOKEN_SRC}(?:\\s+${TITLE_NAME_TOKEN_SRC})?)\\b`,
  'g'
);

const CHAINED_STAKEHOLDER_NAME_RE = new RegExp(
  `\\bstakeholder(\\s*(?:,|\\band\\b|&)\\s*)(${TITLE_NAME_SEQ_SRC})\\b`,
  'g'
);

const STANDALONE_TITLE_NAME_RE = new RegExp(`\\b(${TITLE_NAME_SEQ_SRC})\\b`, 'g');

function isSafeB2bPhrase(candidate: string): boolean {
  const normalized = candidate.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!normalized) return true;
  if (B2B_SAFE_TITLE_PHRASES.has(normalized)) return true;

  const words = normalized.split(/\s+/).filter((w) => !/^[a-z]\.?$/.test(w));
  if (words.length === 0) return true;
  if (words.some((w) => NON_NAME_STOPWORDS.has(w) || B2B_TECH_ACRONYMS_LOWER.has(w) || HONORIFIC_RE.test(w))) {
    return true;
  }
  if (words.every((w) => B2B_SAFE_DOMAIN_WORDS.has(w))) {
    return true;
  }
  // Protect company names ending with legal/entity suffixes (e.g. "Acme Corp", "Northstar Labs")
  const lastWord = words[words.length - 1];
  if (
    lastWord === 'corp' ||
    lastWord === 'inc' ||
    lastWord === 'llc' ||
    lastWord === 'ltd' ||
    lastWord === 'labs' ||
    lastWord === 'systems' ||
    lastWord === 'solutions' ||
    lastWord === 'technologies' ||
    lastWord === 'networks' ||
    lastWord === 'team' ||
    lastWord === 'security' ||
    lastWord === 'engineering'
  ) {
    return true;
  }
  return false;
}

function splitCleanNameSpan(candidate: string): { matched: string; trailing: string } | null {
  const parts = candidate.trim().split(/\s+/);
  if (parts.length < 2) return null;

  // If a 3rd Title-Case word was captured (e.g. "Avery Example About"), trim it when it's a stopword/B2B word
  if (parts.length === 3 && !/^[A-Z]\.?$/.test(parts[1])) {
    const thirdLower = parts[2].toLowerCase();
    if (
      NON_NAME_STOPWORDS.has(thirdLower) ||
      B2B_TECH_ACRONYMS_LOWER.has(thirdLower) ||
      B2B_SAFE_DOMAIN_WORDS.has(thirdLower)
    ) {
      const twoWord = `${parts[0]} ${parts[1]}`;
      if (!isSafeB2bPhrase(twoWord)) {
        return { matched: twoWord, trailing: ` ${parts[2]}` };
      }
      return null;
    }
  }

  if (isSafeB2bPhrase(candidate)) return null;
  return { matched: candidate, trailing: '' };
}

const HOST_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

interface RateBucket {
  count: number;
  resetAtMs: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function resetAiAuditRateLimiter(): void {
  rateBuckets.clear();
}

function checkRateLimit(clientKey: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
  if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
    for (const [key, bucket] of rateBuckets.entries()) {
      if (bucket.resetAtMs <= nowMs) rateBuckets.delete(key);
    }
    if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
      const oldest = rateBuckets.keys().next().value;
      if (oldest !== undefined) rateBuckets.delete(oldest);
    }
  }

  const existing = rateBuckets.get(clientKey);
  if (!existing || existing.resetAtMs <= nowMs) {
    rateBuckets.set(clientKey, { count: 1, resetAtMs: nowMs + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function containsDirectPii(value: string): boolean {
  EMAIL_RE.lastIndex = 0;
  PHONE_RE.lastIndex = 0;
  SFDC_ID_RE.lastIndex = 0;
  PREFIXED_CRM_ID_RE.lastIndex = 0;
  LABELED_CRM_ID_RE.lastIndex = 0;
  return (
    EMAIL_RE.test(value) ||
    PHONE_RE.test(value) ||
    SFDC_ID_RE.test(value) ||
    PREFIXED_CRM_ID_RE.test(value) ||
    LABELED_CRM_ID_RE.test(value)
  );
}

export function sanitizeFreeTextPii(raw: string, maxLen = MAX_GOAL_CHARS): { text: string; strippedCount: number } {
  let strippedCount = 0;
  let cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ');

  const stripPattern = (pattern: RegExp) => {
    pattern.lastIndex = 0;
    cleaned = cleaned.replace(pattern, () => {
      strippedCount += 1;
      return '';
    });
  };

  stripPattern(EMAIL_RE);
  stripPattern(PHONE_RE);
  stripPattern(SFDC_ID_RE);
  stripPattern(PREFIXED_CRM_ID_RE);
  stripPattern(LABELED_CRM_ID_RE);

  // Pass 1: Case-insensitive prefix + Title-Case personal name (handles "Contact Avery Example",
  // "CONTACT: Avery Example", "Follow up with Avery Example", "Reach Out To Avery Example", etc.)
  const scrubPrefixedNames = (
    input: string,
    pattern: RegExp,
    allowedPrefixes: ReadonlySet<string>
  ): string => {
    let out = '';
    let cursor = 0;
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(input)) !== null) {
      const [full, prefix, separator, candidate] = match;
      const prefixLower = prefix.toLowerCase();
      if (!allowedPrefixes.has(prefixLower)) {
        pattern.lastIndex = match.index + prefix.length;
        continue;
      }
      const span = splitCleanNameSpan(candidate);
      if (!span) {
        pattern.lastIndex = match.index + prefix.length;
        continue;
      }
      out += input.slice(cursor, match.index);
      out += `${prefix}${separator}stakeholder${span.trailing}`;
      cursor = match.index + full.length;
      strippedCount += 1;
    }
    out += input.slice(cursor);
    return out;
  };

  cleaned = scrubPrefixedNames(cleaned, PREFIX_TITLE_NAME_RE, NAME_PREFIX_WORDS);
  // Pass 2: ALL-CAPS names after explicit person-directed prefixes (e.g. "CONTACT AVERY EXAMPLE ABOUT DMARC")
  cleaned = scrubPrefixedNames(cleaned, PREFIX_ALLCAPS_NAME_RE, EXPLICIT_ALLCAPS_NAME_PREFIXES);

  // Pass 3: Honorific + name anywhere (e.g. "Mr. Avery Example", "Dr. Example")
  HONORIFIC_NAME_RE.lastIndex = 0;
  cleaned = cleaned.replace(HONORIFIC_NAME_RE, (full, candidate: string) => {
    const words = candidate.toLowerCase().split(/\s+/);
    if (words.some((w) => NON_NAME_STOPWORDS.has(w) || B2B_TECH_ACRONYMS_LOWER.has(w))) {
      return full;
    }
    strippedCount += 1;
    return 'stakeholder';
  });

  // Pass 4: Chained names after an already-scrubbed stakeholder (e.g. "stakeholder and Jordan Smith")
  for (let pass = 0; pass < 3; pass += 1) {
    let replaced = false;
    CHAINED_STAKEHOLDER_NAME_RE.lastIndex = 0;
    cleaned = cleaned.replace(CHAINED_STAKEHOLDER_NAME_RE, (full, joiner: string, candidate: string) => {
      const span = splitCleanNameSpan(candidate);
      if (!span) return full;
      replaced = true;
      strippedCount += 1;
      return `stakeholder${joiner}stakeholder${span.trailing}`;
    });
    if (!replaced) break;
  }

  // Pass 5: Natural-sentence subject, possessive, appositive, or standalone personal names
  // (e.g. "Avery Example asked about DMARC", "Avery Example's team", "Avery Example (CISO)", "DMARC, Avery Example")
  {
    let out = '';
    let cursor = 0;
    STANDALONE_TITLE_NAME_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = STANDALONE_TITLE_NAME_RE.exec(cleaned)) !== null) {
      const [full, candidate] = match;
      const span = splitCleanNameSpan(candidate);
      if (!span) {
        const firstWordLen = candidate.split(/\s+/)[0]?.length ?? 1;
        STANDALONE_TITLE_NAME_RE.lastIndex = match.index + firstWordLen;
        continue;
      }
      const matchEnd = match.index + full.length - span.trailing.length;
      const before = cleaned.slice(0, match.index);
      const after = cleaned.slice(matchEnd);
      const isNaturalSentenceSubject = NATURAL_SUBJECT_FOLLOW_RE.test(after);
      const isDelimitedOrStandalone =
        /(?:^|[,;(\u2014\u2013:-]\s*)$/.test(before) && /^(?:\s*$|\s*[,;.)\u2014\u2013:-])/.test(after);
      if (!isNaturalSentenceSubject && !isDelimitedOrStandalone) {
        const firstWordLen = candidate.split(/\s+/)[0]?.length ?? 1;
        STANDALONE_TITLE_NAME_RE.lastIndex = match.index + firstWordLen;
        continue;
      }
      out += cleaned.slice(cursor, match.index);
      out += `stakeholder${span.trailing}`;
      cursor = match.index + full.length;
      strippedCount += 1;
    }
    out += cleaned.slice(cursor);
    cleaned = out;
  }

  cleaned = cleaned
    .replace(/[<>]/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (cleaned.length > maxLen) {
    cleaned = trimAtWordBoundary(cleaned, maxLen);
  }

  return { text: cleaned, strippedCount };
}

function sanitizeVendorToken(raw: unknown): { value: string | null; strippedPii: boolean } {
  if (typeof raw !== 'string') return { value: null, strippedPii: false };
  const trimmed = raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!trimmed) return { value: null, strippedPii: false };
  if (trimmed.includes('@') || containsDirectPii(trimmed)) {
    return { value: null, strippedPii: true };
  }
  const clean = trimmed.slice(0, 64);
  return { value: clean, strippedPii: false };
}

function normalizeCleanHost(raw: unknown): { host: string | null; piiRejected: boolean } {
  if (typeof raw !== 'string') return { host: null, piiRejected: false };
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { host: null, piiRejected: false };
  if (trimmed.includes('@') || containsDirectPii(trimmed)) {
    return { host: null, piiRejected: true };
  }
  const stripped = trimmed
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .split(/[/?#]/)[0]
    ?.replace(/:\d+$/, '')
    .replace(/^\.+|\.+$/g, '')
    .replace(/^www\./, '') ?? '';

  if (
    !stripped ||
    stripped.length > 253 ||
    IPV4_RE.test(stripped) ||
    !HOST_RE.test(stripped)
  ) {
    return { host: null, piiRejected: false };
  }
  return { host: stripped, piiRejected: false };
}

export type ValidationOutcome =
  | { ok: true; data: AiAuditBriefRequest; strippedPiiCount: number }
  | { ok: false; status: number; error: string; message: string };

export function sanitizeAndValidateAuditRequest(input: unknown): ValidationOutcome {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_INPUT',
      message: 'Request body must be a JSON object containing domains and persona.',
    };
  }

  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_PII_KEY_RE.test(key)) {
      return {
        ok: false,
        status: 400,
        error: 'PII_REJECTED',
        message: `Field "${key}" is rejected by Zero-PII policy. Send public DNS signals only.`,
      };
    }
    if (!ALLOWED_TOP_KEYS.has(key)) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_INPUT',
        message: `Unexpected field "${key}" is not allowed in the Zero-PII brief contract.`,
      };
    }
  }

  const persona = obj.persona as AuditPersona;
  if (!VALID_PERSONAS.has(persona)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PERSONA',
      message: 'Persona must be one of "revops", "security", or "engineering".',
    };
  }

  if (!Array.isArray(obj.domains) || obj.domains.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_INPUT',
      message: 'Provide between 1 and 10 domains with public DNS signals.',
    };
  }

  if (obj.domains.length > MAX_DOMAINS) {
    return {
      ok: false,
      status: 400,
      error: 'TOO_MANY_DOMAINS',
      message: `Maximum ${MAX_DOMAINS} domains allowed per executive brief.`,
    };
  }

  let strippedPiiCount = 0;
  const seenHosts = new Set<string>();
  const domains: AiAuditDomainInput[] = [];

  for (const rawItem of obj.domains) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_INPUT',
        message: 'Each domain entry must be an object.',
      };
    }
    const item = rawItem as Record<string, unknown>;
    for (const key of Object.keys(item)) {
      if (FORBIDDEN_PII_KEY_RE.test(key)) {
        return {
          ok: false,
          status: 400,
          error: 'PII_REJECTED',
          message: `Domain field "${key}" is rejected by Zero-PII policy. CRM columns and personal identifiers must stay local.`,
        };
      }
      if (!ALLOWED_DOMAIN_KEYS.has(key)) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_INPUT',
          message: `Unexpected domain field "${key}".`,
        };
      }
    }

    const hostResult = normalizeCleanHost(item.host);
    if (hostResult.piiRejected) {
      return {
        ok: false,
        status: 400,
        error: 'PII_REJECTED',
        message: 'Host field must be a public domain name, never an email, phone number, or CRM ID.',
      };
    }
    if (!hostResult.host) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_DOMAIN',
        message: 'Each domain entry requires a valid public hostname (e.g. stripe.com).',
      };
    }
    if (seenHosts.has(hostResult.host)) continue;
    seenHosts.add(hostResult.host);

    const rawVendors = Array.isArray(item.vendors) ? item.vendors : [];
    const vendors: string[] = [];
    const seenVendors = new Set<string>();
    for (const rawVendor of rawVendors.slice(0, MAX_VENDORS_PER_DOMAIN)) {
      const clean = sanitizeVendorToken(rawVendor);
      if (clean.strippedPii) {
        strippedPiiCount += 1;
        continue;
      }
      if (clean.value && !seenVendors.has(clean.value.toLowerCase())) {
        seenVendors.add(clean.value.toLowerCase());
        vendors.push(clean.value);
      }
    }

    const rawDmarc = item.dmarcPolicy === undefined ? null : (item.dmarcPolicy as AuditDmarcPolicy);
    if (!VALID_DMARC.has(rawDmarc)) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_INPUT',
        message: 'dmarcPolicy must be "p=reject", "p=quarantine", "p=none", or null.',
      };
    }

    const hasSpf = Boolean(item.hasSpf);
    const spfLookupCount =
      typeof item.spfLookupCount === 'number' && Number.isFinite(item.spfLookupCount)
        ? Math.max(0, Math.min(30, Math.round(item.spfLookupCount)))
        : 0;
    const spfStatus = VALID_SPF_STATUS.has(item.spfStatus as AuditSpfStatus)
      ? (item.spfStatus as AuditSpfStatus)
      : !hasSpf
        ? 'missing'
        : spfLookupCount > 10
          ? 'overflow'
          : spfLookupCount >= 8
            ? 'warning'
            : 'safe';

    const caaIssuers: string[] = [];
    if (Array.isArray(item.caaIssuers)) {
      for (const rawIssuer of item.caaIssuers.slice(0, MAX_CAA_PER_DOMAIN)) {
        const clean = sanitizeVendorToken(rawIssuer);
        if (clean.strippedPii) {
          strippedPiiCount += 1;
          continue;
        }
        if (clean.value && !caaIssuers.includes(clean.value)) {
          caaIssuers.push(clean.value);
        }
      }
    }

    const blindSpotPct =
      typeof item.blindSpotPct === 'number' && Number.isFinite(item.blindSpotPct)
        ? Math.max(0, Math.min(100, Math.round(item.blindSpotPct)))
        : undefined;
    const maturityComposite =
      typeof item.maturityComposite === 'number' && Number.isFinite(item.maturityComposite)
        ? Math.max(0, Math.min(100, Math.round(item.maturityComposite)))
        : undefined;

    domains.push({
      host: hostResult.host,
      vendors,
      dmarcPolicy: rawDmarc,
      hasSpf,
      spfLookupCount,
      spfStatus,
      caaIssuers,
      blindSpotPct,
      maturityComposite,
    });
  }

  if (domains.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_INPUT',
      message: 'At least one valid public domain is required.',
    };
  }

  let goal: string | undefined;
  if (obj.goal !== undefined && obj.goal !== null) {
    if (typeof obj.goal !== 'string') {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_INPUT',
        message: 'goal must be a short text string.',
      };
    }
    const sanitizedGoal = sanitizeFreeTextPii(obj.goal, MAX_GOAL_CHARS);
    strippedPiiCount += sanitizedGoal.strippedCount;
    if (sanitizedGoal.text) goal = sanitizedGoal.text;
  }

  return {
    ok: true,
    data: { domains, persona, ...(goal ? { goal } : {}) },
    strippedPiiCount,
  };
}

// ── Vendor Classification Helpers (Strictly Over Provided Signals) ───────────

const AI_VENDORS_RE =
  /^(?:anthropic|openai|cursor|perplexity|glean|cohere|mistral|hugging face|databricks|scale ai|elevenlabs|jasper)$/i;
const SEC_VENDORS_RE =
  /^(?:okta|wiz|crowdstrike|proofpoint|mimecast|barracuda|1password|jamf|vanta|drata|snyk|onetrust|auth0|duo|tailscale|hackerone|digicert|cloudflare|knowbe4|sentinelone|zscaler)$/i;
const GTM_VENDORS_RE =
  /^(?:salesforce|hubspot|adobe marketo|marketo|pardot|gong|outreach|salesloft|segment|zendesk|intercom|klaviyo|braze|postmark|sendgrid|mailgun|mailchimp|stripe|docusign|qualtrics|drift|mixpanel|amplitude|pendo|freshdesk|customer\.io|greenhouse|lever|brevo)$/i;
const CLOUD_DEV_VENDORS_RE =
  /^(?:aws route 53|aws cloudfront|amazon ses|vercel|fastly|github|gitlab|launchdarkly|datadog|sentry|linear|atlassian|postman|twilio|snowflake|mongodb atlas|resend|supabase|posthog|netlify|cloudflare|pagerduty|docker|google cloud)$/i;

const PERSONA_META: Record<
  AuditPersona,
  { title: string; shortLabel: string; focus: string }
> = {
  revops: {
    title: 'VP RevOps / GTM Systems',
    shortLabel: 'VP RevOps',
    focus: 'deliverability resilience, territory fit, and hidden backend SaaS budget',
  },
  security: {
    title: 'CISO / Head of Security',
    shortLabel: 'CISO / Security',
    focus: 'DMARC enforcement, RFC 7208 SPF hygiene, PKI CAA authority, and shadow-SaaS governance',
  },
  engineering: {
    title: 'VP Engineering / Platform',
    shortLabel: 'VP Engineering',
    focus: 'AI toolchain governance, cloud/edge architecture, and transactional mail reliability',
  },
};

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function clampEmailTo85Words(subject: string, body: string): { subject: string; body: string; wordCount: number } {
  const cleanSubject = subject.replace(/\s+/g, ' ').replace(/!/g, '.').trim();
  const cleanBody = body
    .replace(/\r\n/g, '\n')
    .replace(/!/g, '.')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');

  const combined = `${cleanSubject} ${cleanBody}`;
  const totalWords = countWords(combined);
  if (totalWords <= 85) {
    return { subject: cleanSubject, body: cleanBody, wordCount: totalWords };
  }

  const subjectWords = countWords(cleanSubject);
  const maxBodyWords = Math.max(20, 85 - subjectWords);
  const words = cleanBody.split(/\s+/).filter(Boolean);
  const trimmedBody = `${words.slice(0, maxBodyWords).join(' ').replace(/[,;:\s-]+$/, '')}.`;
  return {
    subject: cleanSubject,
    body: trimmedBody,
    wordCount: countWords(`${cleanSubject} ${trimmedBody}`),
  };
}

function clampLinkedInDmTo280(raw: string): { body: string; charCount: number } {
  const clean = raw.replace(/\s+/g, ' ').replace(/!/g, '.').trim();
  if (clean.length <= 280) {
    return { body: clean, charCount: clean.length };
  }
  const sliced = clean.slice(0, 277);
  const cutAt = sliced.lastIndexOf(' ');
  const finalBody = `${(cutAt > 180 ? sliced.slice(0, cutAt) : sliced).replace(/[,;:\s-]+$/, '')}...`;
  return { body: finalBody, charCount: finalBody.length };
}

function humanizeHost(host: string): string {
  const stem = host.split('.')[0] ?? host;
  return stem
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatHostList(hosts: string[], limit = 3): string {
  if (hosts.length === 0) return 'none';
  const shown = hosts.slice(0, limit);
  const rem = hosts.length - shown.length;
  return rem > 0 ? `${shown.join(', ')} (+${rem} more)` : shown.join(', ');
}

function computeDomainHealthScore(d: AiAuditDomainInput): number {
  const dmarcScore =
    d.dmarcPolicy === 'p=reject'
      ? 100
      : d.dmarcPolicy === 'p=quarantine'
        ? 66
        : d.dmarcPolicy === 'p=none'
          ? 24
          : 0;
  const spfScore =
    d.spfStatus === 'safe'
      ? 100
      : d.spfStatus === 'warning'
        ? 56
        : d.spfStatus === 'overflow'
          ? 14
          : 8;
  const caaScore = d.caaIssuers && d.caaIssuers.length > 0 ? 100 : 40;
  const maturity = typeof d.maturityComposite === 'number' ? d.maturityComposite : Math.min(90, 35 + d.vendors.length * 5);
  return Math.round(dmarcScore * 0.34 + spfScore * 0.28 + caaScore * 0.13 + maturity * 0.25);
}

export function buildPrivacyGuaranteeText(strippedPiiCount: number): string {
  const base =
    'Zero-PII Verified: Public DNS records only (MX, TXT, SPF, DMARC, CAA). No CRM Account IDs, emails, phone numbers, or personal names stored or transmitted.';
  if (strippedPiiCount > 0) {
    return `${base} Automatically scrubbed ${strippedPiiCount} incidental identifier${strippedPiiCount === 1 ? '' : 's'} before synthesis.`;
  }
  return base;
}

export function generateDeterministicAuditBrief(
  request: AiAuditBriefRequest,
  strippedPiiCount = 0
): AiAuditBriefResponse {
  const { domains, persona, goal } = request;
  const n = domains.length;
  const personaMeta = PERSONA_META[persona];

  const dmarcMissing = domains.filter((d) => d.dmarcPolicy === null);
  const dmarcNone = domains.filter((d) => d.dmarcPolicy === 'p=none');
  const dmarcWeak = [...dmarcMissing, ...dmarcNone];
  const dmarcQuarantine = domains.filter((d) => d.dmarcPolicy === 'p=quarantine');
  const dmarcReject = domains.filter((d) => d.dmarcPolicy === 'p=reject');

  const spfOverflow = domains.filter((d) => d.spfStatus === 'overflow' || d.spfLookupCount > 10);
  const spfWarning = domains.filter(
    (d) => d.spfStatus === 'warning' || (d.spfStatus !== 'overflow' && d.spfLookupCount >= 8 && d.spfLookupCount <= 10)
  );
  const spfMissing = domains.filter((d) => !d.hasSpf || d.spfStatus === 'missing');
  const caaPinned = domains.filter((d) => (d.caaIssuers?.length ?? 0) > 0);
  const caaMissing = domains.filter((d) => (d.caaIssuers?.length ?? 0) === 0);

  const vendorCounts = new Map<string, { count: number; hosts: string[] }>();
  const aiVendors = new Map<string, string[]>();
  const secVendors = new Map<string, string[]>();
  const gtmVendors = new Map<string, string[]>();
  const cloudVendors = new Map<string, string[]>();

  let totalVendorMentions = 0;
  for (const d of domains) {
    for (const vendor of d.vendors) {
      totalVendorMentions += 1;
      const entry = vendorCounts.get(vendor) ?? { count: 0, hosts: [] };
      entry.count += 1;
      entry.hosts.push(d.host);
      vendorCounts.set(vendor, entry);

      if (AI_VENDORS_RE.test(vendor)) {
        const list = aiVendors.get(vendor) ?? [];
        list.push(d.host);
        aiVendors.set(vendor, list);
      } else if (SEC_VENDORS_RE.test(vendor)) {
        const list = secVendors.get(vendor) ?? [];
        list.push(d.host);
        secVendors.set(vendor, list);
      } else if (GTM_VENDORS_RE.test(vendor)) {
        const list = gtmVendors.get(vendor) ?? [];
        list.push(d.host);
        gtmVendors.set(vendor, list);
      } else if (CLOUD_DEV_VENDORS_RE.test(vendor)) {
        const list = cloudVendors.get(vendor) ?? [];
        list.push(d.host);
        cloudVendors.set(vendor, list);
      }
    }
  }

  const rankedVendors = [...vendorCounts.entries()].sort(
    (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])
  );
  const sharedVendors = rankedVendors.filter(([, meta]) => meta.count >= 2);
  const GTM_RANK_ORDER = [
    'Salesforce',
    'HubSpot',
    'Adobe Marketo',
    'Pardot',
    'Segment',
    'Zendesk',
    'Intercom',
    'SendGrid',
    'Postmark',
    'Klaviyo',
    'Braze',
    'Stripe',
    'Gong',
    'Outreach',
    'Salesloft',
    'Drift',
    'Mixpanel',
    'DocuSign',
    'Qualtrics',
    'Greenhouse',
  ];
  const rankGtm = (name: string) => {
    const idx = GTM_RANK_ORDER.findIndex((item) => item.toLowerCase() === name.toLowerCase());
    return idx === -1 ? 999 : idx;
  };
  const topAiNames = [...aiVendors.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([k]) => k);
  const topSecNames = [...secVendors.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([k]) => k);
  const topGtmNames = [...gtmVendors.entries()]
    .sort((a, b) => b[1].length - a[1].length || rankGtm(a[0]) - rankGtm(b[0]) || a[0].localeCompare(b[0]))
    .map(([k]) => k);
  const topCloudNames = [...cloudVendors.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([k]) => k);

  const healthScores = domains.map(computeDomainHealthScore);
  const stackHealthScore = Math.round(
    healthScores.reduce((acc, s) => acc + s, 0) / Math.max(1, healthScores.length)
  );

  const blindSpotValues = domains
    .map((d) => d.blindSpotPct)
    .filter((v): v is number => typeof v === 'number');
  const avgBlindSpotPct =
    blindSpotValues.length > 0
      ? Math.round(blindSpotValues.reduce((a, b) => a + b, 0) / blindSpotValues.length)
      : totalVendorMentions > 0
        ? 78
        : 0;

  let topRiskLevel: AuditRiskLevel = 'Low';
  if (spfOverflow.length > 0 || (dmarcWeak.length > 0 && spfMissing.length > 0)) {
    topRiskLevel = 'Critical';
  } else if (dmarcWeak.length > 0 || spfWarning.length > 0 || spfMissing.length > 0) {
    topRiskLevel = 'Elevated';
  } else if (dmarcQuarantine.length > 0) {
    topRiskLevel = 'Moderate';
  }

  const leadDomain =
    spfOverflow[0] ??
    dmarcWeak[0] ??
    spfWarning[0] ??
    dmarcQuarantine[0] ??
    domains.slice().sort((a, b) => b.vendors.length - a.vendors.length)[0];
  const leadCompany = humanizeHost(leadDomain.host);
  const peakSpfDomain = domains.slice().sort((a, b) => b.spfLookupCount - a.spfLookupCount)[0];

  // Host-faithful vendor helpers so a talk track NEVER attributes Domain A's vendors to Domain B
  const pickHostVendors = (domain: AiAuditDomainInput, regex: RegExp, max = 3): string[] =>
    domain.vendors.filter((v) => regex.test(v)).slice(0, max);
  const bestDomainFor = (regex: RegExp): AiAuditDomainInput =>
    domains
      .slice()
      .sort((a, b) => b.vendors.filter((v) => regex.test(v)).length - a.vendors.filter((v) => regex.test(v)).length)[0] ??
    leadDomain;

  // Executive Summary
  const exposureCount = new Set([
    ...dmarcWeak.map((d) => d.host),
    ...dmarcQuarantine.map((d) => d.host),
    ...spfOverflow.map((d) => d.host),
    ...spfWarning.map((d) => d.host),
    ...spfMissing.map((d) => d.host),
  ]).size;

  const headline =
    n === 1
      ? `${leadDomain.host}: ${leadDomain.vendors.length} verified DNS vendors, ${leadDomain.dmarcPolicy ?? 'no DMARC'} and ${leadDomain.spfLookupCount}/10 SPF lookups`
      : exposureCount > 0
        ? `${n}-domain ${personaMeta.shortLabel} brief: ${exposureCount} of ${n} accounts show actionable mail-auth gaps alongside ${vendorCounts.size} verified DNS vendors`
        : `${n}-domain ${personaMeta.shortLabel} brief: hardened DMARC posture across ${vendorCounts.size} verified DNS vendors (${avgBlindSpotPct}% extension blind-spot)`;

  const extensionBlindSpotEdge =
    avgBlindSpotPct > 0
      ? `${avgBlindSpotPct}% of verified stack signals (${totalVendorMentions} observations across ${n} host${n === 1 ? '' : 's'}) live strictly in DNS TXT/MX/NS/CAA records and stay invisible to DOM browser extensions.`
      : `Direct DNS MX/TXT/SPF/DMARC/CAA telemetry across ${n} host${n === 1 ? '' : 's'} surfaces infrastructure posture without loading third-party web scripts.`;

  // Security Gap Card
  const dmarcRisk =
    dmarcWeak.length > 0
      ? `${dmarcWeak.length} of ${n} account${n === 1 ? '' : 's'} lack enforced DMARC (${dmarcMissing.length > 0 ? `missing on ${formatHostList(dmarcMissing.map((d) => d.host))}` : ''}${dmarcMissing.length > 0 && dmarcNone.length > 0 ? '; ' : ''}${dmarcNone.length > 0 ? `monitor-only p=none on ${formatHostList(dmarcNone.map((d) => d.host))}` : ''}), leaving direct domain spoofing unblocked.`
      : dmarcQuarantine.length > 0
        ? `${dmarcQuarantine.length} of ${n} account${n === 1 ? '' : 's'} (${formatHostList(dmarcQuarantine.map((d) => d.host))}) sit at partial p=quarantine while ${dmarcReject.length} enforce strict p=reject.`
        : `All ${n} account${n === 1 ? '' : 's'} enforce strict DMARC p=reject at _dmarc TXT, indicating disciplined anti-spoofing governance.`;

  const spfRisk =
    spfOverflow.length > 0
      ? `${spfOverflow.length} of ${n} account${n === 1 ? '' : 's'} (${spfOverflow.map((d) => `${d.host} at ${d.spfLookupCount}/10`).join(', ')}) exceed the RFC 7208 10-lookup ceiling, risking immediate PermError mail rejection.`
      : spfWarning.length > 0
        ? `${spfWarning.length} of ${n} account${n === 1 ? '' : 's'} (${spfWarning.map((d) => `${d.host} at ${d.spfLookupCount}/10`).join(', ')}) sit at the RFC 7208 caution threshold where nested vendor includes can trigger PermError.`
        : spfMissing.length > 0
          ? `${spfMissing.length} of ${n} account${n === 1 ? '' : 's'} (${formatHostList(spfMissing.map((d) => d.host))}) publish no apex v=spf1 record, weakening SMTP sender authorization.`
          : `All ${n} account${n === 1 ? '' : 's'} stay safely inside the RFC 7208 10-lookup ceiling (peak ${peakSpfDomain.spfLookupCount}/10 on ${peakSpfDomain.host}).`;

  const urgentFinding =
    spfOverflow.length > 0
      ? `Urgent RFC 7208 PermError exposure on ${spfOverflow[0].host} (${spfOverflow[0].spfLookupCount}/10 SPF lookups${spfOverflow[0].dmarcPolicy !== 'p=reject' ? ` paired with ${spfOverflow[0].dmarcPolicy ?? 'missing DMARC'}` : ''}).`
      : dmarcWeak.length > 0
        ? `Unenforced DMARC (${dmarcWeak[0].dmarcPolicy ?? 'missing'}) on ${dmarcWeak[0].host} leaves executive and outbound mail open to spoofing.`
        : spfWarning.length > 0
          ? `${spfWarning[0].host} is consuming ${spfWarning[0].spfLookupCount}/10 direct SPF lookups; adding one new outbound or marketing sender risks PermError.`
          : dmarcQuarantine.length > 0
            ? `${dmarcQuarantine[0].host} holds at DMARC p=quarantine (${dmarcQuarantine[0].spfLookupCount}/10 SPF lookups) — one hardening sprint away from full p=reject.`
            : caaMissing.length > 0
              ? `${caaMissing[0].host} enforces DMARC p=reject but publishes no PKI CAA record to restrict unauthorized TLS certificate issuance.`
              : `${leadDomain.host} enforces p=reject, safe SPF (${leadDomain.spfLookupCount}/10), and CAA pinning (${leadDomain.caaIssuers?.join(', ') || 'configured'}) — anchor outreach on governance consolidation rather than basic gaps.`;

  const discoveryQuestions: [string, string] = [
    spfOverflow.length > 0 || spfWarning.length > 0
      ? `Who owns SPF flattening and third-party sender approval on ${(spfOverflow[0] ?? spfWarning[0]).host} now that direct lookups are at ${(spfOverflow[0] ?? spfWarning[0]).spfLookupCount}/10?`
      : dmarcWeak.length > 0 || dmarcQuarantine.length > 0
        ? `Which legacy marketing or billing relays are blocking ${(dmarcWeak[0] ?? dmarcQuarantine[0]).host} from enforcing DMARC p=reject across 100% of traffic?`
        : `How is ${leadCompany} auditing newly verified SaaS and AI workspaces (${leadDomain.vendors.slice(0, 3).join(', ') || 'public TXT tokens'}) ahead of annual renewals?`,
    persona === 'security'
      ? caaMissing.length > 0
        ? `Does security plan to standardize RFC 8659 CAA certificate pinning on ${caaMissing[0].host}${caaPinned[0] ? ` to match ${caaPinned[0].host} (${caaPinned[0].caaIssuers?.slice(0, 2).join(', ')})` : ''}?`
        : `How are you unifying posture monitoring across ${topSecNames.slice(0, 3).join(', ') || 'identity and mail gateways'} as teams verify new AI vendors in DNS?`
      : persona === 'engineering'
        ? topAiNames.length > 0
          ? `With ${topAiNames.slice(0, 3).join(', ')} verified in public DNS TXT records, how is platform engineering governing model access, audit logs, and release pipelines?`
          : `Where are deployment handoffs between ${topCloudNames.slice(0, 2).join(' and ') || 'core cloud DNS/edge infrastructure'} creating platform drag this quarter?`
        : topGtmNames.length > 0
          ? `How is RevOps keeping outbound deliverability and account attribution synchronized across ${topGtmNames.slice(0, 3).join(', ')} without manual CSV rework?`
          : `How are reps prioritizing accounts using backend infrastructure signals that browser extensions fail to capture?`,
  ];

  // ── Build 3 Evidence-Anchored Pitch Angles ────────────────────────────────
  const angle1Evidence: string[] = [];
  const angle2Evidence: string[] = [];
  const angle3Evidence: string[] = [];

  for (const d of domains.slice(0, 4)) {
    const sampleVendors = d.vendors.slice(0, 3).join(', ');
    if (sampleVendors) {
      angle1Evidence.push(`${d.host} · DNS: ${sampleVendors}`);
    }
    angle2Evidence.push(
      `${d.host} · _dmarc ${d.dmarcPolicy ?? 'missing'} · SPF ${d.spfLookupCount}/10 (${d.spfStatus})`
    );
    if (d.caaIssuers && d.caaIssuers.length > 0) {
      angle3Evidence.push(`${d.host} · CAA: ${d.caaIssuers.slice(0, 2).join(', ')}`);
    } else if (typeof d.blindSpotPct === 'number') {
      angle3Evidence.push(`${d.host} · ${d.blindSpotPct}% DNS-only blind-spot`);
    } else if (d.vendors.length > 0) {
      angle3Evidence.push(`${d.host} · ${d.vendors.length} DNS vendor tokens`);
    }
  }

  const ensureEvidence = (list: string[], fallback: string): string[] =>
    list.length > 0 ? list.slice(0, 4) : [fallback];

  const goalSuffix = goal ? ` Aligned to campaign objective: ${goal}.` : '';

  let pitchAngles: [PitchAngleItem, PitchAngleItem, PitchAngleItem];

  if (persona === 'security') {
    const secAnchorDomain = bestDomainFor(SEC_VENDORS_RE);
    const secHostVendors = pickHostVendors(secAnchorDomain, SEC_VENDORS_RE, 3);
    const secStackLabel = topSecNames.slice(0, 3).join(', ') || leadDomain.vendors.slice(0, 2).join(', ') || 'verified DNS controls';
    const secHostLabel = secHostVendors.join(', ') || secAnchorDomain.vendors.slice(0, 2).join(', ') || 'verified DNS controls';
    const aiOverlapLabel = topAiNames.slice(0, 3).join(', ');
    pitchAngles = [
      {
        title:
          dmarcWeak.length > 0 || spfOverflow.length > 0 || spfWarning.length > 0
            ? 'Close live DMARC and RFC 7208 SPF exposure before inbox throttling hits'
            : 'Benchmark hardened DMARC p=reject posture against PKI and shadow-SaaS drift',
        personaFit: 'CISO / Security · Email Auth Hardening',
        evidenceCited: ensureEvidence(angle2Evidence, `${leadDomain.host} · _dmarc ${leadDomain.dmarcPolicy ?? 'missing'}`),
        angleCopy:
          dmarcWeak.length > 0 || spfOverflow.length > 0 || spfWarning.length > 0
            ? `${urgentFinding} Security buyers respond immediately to verifiable public DNS defects because every finding can be reproduced in seconds without internal credentials.${goalSuffix}`
            : `All ${n} domains enforce strong baseline auth, signaling a mature security buyer who cares about eliminating shadow-SaaS sprawl and standardizing CAA issuance.${goalSuffix}`,
        talkTrack:
          spfOverflow.length > 0 || spfWarning.length > 0
            ? `"We noticed ${(spfOverflow[0] ?? spfWarning[0]).host} is sitting at ${(spfOverflow[0] ?? spfWarning[0]).spfLookupCount}/10 direct SPF lookups alongside ${(spfOverflow[0] ?? spfWarning[0]).dmarcPolicy ?? 'no DMARC'} — happy to share the exact include breakdown before another marketing sender breaks delivery."`
            : `"Your DNS auth baseline on ${secAnchorDomain.host} (${secAnchorDomain.dmarcPolicy ?? 'missing DMARC'}) is clean on the surface; most CISOs running ${secHostLabel} use DNS telemetry next to catch unapproved AI and SaaS domain verifications."`,
      },
      {
        title:
          aiOverlapLabel
            ? `Govern verified AI footprint (${aiOverlapLabel}) across security boundaries`
            : `Consolidate overlapping security controls around ${secStackLabel}`,
        personaFit: 'Head of IT Security · SaaS & AI Governance',
        evidenceCited: ensureEvidence(
          aiOverlapLabel
            ? topAiNames.slice(0, 3).map((v) => `${v} · TXT verified on ${formatHostList(aiVendors.get(v) ?? [], 2)}`)
            : angle1Evidence,
          `${secAnchorDomain.host} · ${secHostLabel}`
        ),
        angleCopy: aiOverlapLabel
          ? `Public TXT records confirm active enterprise workspace verification for ${aiOverlapLabel}, which browser extensions cannot observe. Framing governance around verified AI domains earns fast CISO credibility.`
          : `Verified DNS footprints show existing investment in ${secStackLabel}. Position around reducing policy drift across mail gateways, identity providers, and third-party SaaS senders.`,
        talkTrack: aiOverlapLabel
          ? `"Public DNS across this cohort shows ${aiOverlapLabel} verified alongside ${secStackLabel} — how is security enforcing data-boundary policies and access reviews across those AI workspaces?"`
          : `"Teams running ${secHostLabel} on ${secAnchorDomain.host} usually hit visibility gaps when business units add new SaaS mailers via TXT records without looping in SecOps."`,
      },
      {
        title:
          caaPinned.length > 0 && caaMissing.length > 0
            ? `Close PKI CAA authority gap on ${formatHostList(caaMissing.map((d) => d.host), 2)}`
            : `Surface the ${avgBlindSpotPct}% DNS-only stack blind-spot extensions miss`,
        personaFit: 'Security Architecture · Supply-Chain Visibility',
        evidenceCited: ensureEvidence(angle3Evidence, `${leadDomain.host} · ${avgBlindSpotPct}% DNS-only signals`),
        angleCopy:
          caaPinned.length > 0 && caaMissing.length > 0
            ? `${caaPinned[0].host} pins certificate issuance via CAA (${caaPinned[0].caaIssuers?.slice(0, 2).join(', ')}), whereas ${caaMissing[0].host} leaves CAA open. Contrasting peer posture creates an immediate audit hook.`
            : `${avgBlindSpotPct}% of verified vendors in this batch leave zero client-side script tags. Leading with verified DNS evidence proves technical diligence before the discovery call.`,
        talkTrack:
          caaPinned.length > 0 && caaMissing.length > 0
            ? `"While peers pin TLS issuance via CAA (${caaPinned[0].caaIssuers?.[0] ?? 'CA pinned'}), ${caaMissing[0].host} currently publishes no CAA policy — is PKI governance on your roadmap this half?"`
            : `"Browser scrapers miss ${avgBlindSpotPct}% of the verified backend tools on ${leadDomain.host}; our audit surfaces every public TXT, MX, SPF, and CAA commitment cleanly."`,
      },
    ];
  } else if (persona === 'engineering') {
    const aiAnchorDomain = bestDomainFor(AI_VENDORS_RE);
    const cloudAnchorDomain = bestDomainFor(CLOUD_DEV_VENDORS_RE);
    const aiHostVendors = pickHostVendors(aiAnchorDomain, AI_VENDORS_RE, 3);
    const cloudOnAiHost = pickHostVendors(aiAnchorDomain, CLOUD_DEV_VENDORS_RE, 2);
    const cloudHostVendors = pickHostVendors(cloudAnchorDomain, CLOUD_DEV_VENDORS_RE, 3);
    const aiLabel = topAiNames.slice(0, 3).join(', ');
    const cloudLabel = topCloudNames.slice(0, 3).join(', ') || leadDomain.vendors.slice(0, 2).join(', ') || 'cloud edge DNS';
    pitchAngles = [
      {
        title: aiLabel
          ? `Scale ${aiLabel} engineering workflows on top of ${cloudLabel}`
          : `Standardize platform delivery across ${cloudLabel}`,
        personaFit: 'VP Engineering · AI & Platform Velocity',
        evidenceCited: ensureEvidence(
          aiLabel
            ? [
                ...topAiNames.slice(0, 2).map((v) => `${v} · TXT on ${formatHostList(aiVendors.get(v) ?? [], 2)}`),
                ...angle1Evidence.slice(0, 2),
              ]
            : angle1Evidence,
          `${cloudAnchorDomain.host} · ${cloudHostVendors.join(', ') || cloudLabel}`
        ),
        angleCopy: aiLabel
          ? `Verified TXT domain tokens confirm active adoption of ${aiLabel} paired with ${cloudLabel}. High AI-readiness engineering orgs prioritize deployment guardrails, observability, and zero-friction developer tooling.${goalSuffix}`
          : `Public DNS confirms a modern delivery backbone anchored on ${cloudLabel}. Lead with architectural reliability and reduced toolchain glue work rather than generic productivity claims.${goalSuffix}`,
        talkTrack: aiHostVendors.length > 0
          ? `"Saw ${aiAnchorDomain.host} verifies ${aiHostVendors.join(', ')}${cloudOnAiHost.length > 0 ? ` alongside ${cloudOnAiHost.join(' and ')}` : ''} in public DNS — engineering leaders at this velocity usually hit governance and release-coordination bottlenecks first."`
          : `"Noticed ${cloudAnchorDomain.host} runs ${cloudHostVendors.join(', ') || cloudLabel}; curious where cross-service observability or environment parity is taking the most platform cycles this quarter."`,
      },
      {
        title:
          spfOverflow.length > 0 || spfWarning.length > 0 || dmarcWeak.length > 0
            ? `Protect transactional mail reliability on ${leadDomain.host}`
            : `Use strict DNS/PKI maturity (${stackHealthScore}/100) as an enterprise readiness proof`,
        personaFit: 'Head of Platform · Transactional Infrastructure',
        evidenceCited: ensureEvidence(angle2Evidence, `${leadDomain.host} · SPF ${leadDomain.spfLookupCount}/10`),
        angleCopy:
          spfOverflow.length > 0 || spfWarning.length > 0 || dmarcWeak.length > 0
            ? `${urgentFinding} Transactional password resets, invoices, and product alerts share the apex SPF/DMARC trust surface — framing this as an engineering reliability fix resonates far better than a marketing pitch.`
            : `Every account in this batch maintains clean SPF budgets and strong DMARC enforcement (${stackHealthScore}/100 stack health), signaling an engineering org with strict production hygiene.`,
        talkTrack:
          spfOverflow.length > 0 || spfWarning.length > 0
            ? `"With ${(spfOverflow[0] ?? spfWarning[0]).host} at ${(spfOverflow[0] ?? spfWarning[0]).spfLookupCount}/10 SPF lookups, one extra marketing include can break transactional auth mail — worth a quick architectural check?"`
            : `"Your DNS hygiene on ${leadDomain.host} (${leadDomain.dmarcPolicy ?? 'DMARC'}, ${leadDomain.spfLookupCount}/10 SPF) is cleaner than 80% of peer teams we inspect."`,
      },
      {
        title:
          sharedVendors.length > 0
            ? `Exploit shared stack convergence (${sharedVendors.slice(0, 3).map(([v]) => v).join(', ')})`
            : `Surface the ${avgBlindSpotPct}% extension blind-spot in technical account research`,
        personaFit: 'Platform Lead · Ecosystem Integration',
        evidenceCited: ensureEvidence(
          sharedVendors.length > 0
            ? sharedVendors.slice(0, 3).map(([v, m]) => `${v} · ${m.count}/${n} domains (${formatHostList(m.hosts, 2)})`)
            : angle3Evidence,
          `${leadDomain.host} · ${avgBlindSpotPct}% DNS-only`
        ),
        angleCopy:
          sharedVendors.length > 0
            ? `${sharedVendors.slice(0, 3).map(([v, m]) => `${v} (${m.count}/${n})`).join(', ')} repeat across this cohort. Highlighting native integrations with these verified backend services cuts technical evaluation cycles.`
            : `${avgBlindSpotPct}% of the verified tooling on ${leadDomain.host} lives strictly in DNS records invisible to browser extensions, allowing deeply relevant technical discovery from minute one.`,
        talkTrack:
          sharedVendors.length > 0
            ? `"Because you already standardize on ${sharedVendors[0][0]}, teams typically deploy our workflow alongside it in under a sprint without touching legacy pipelines."`
            : `"Unlike browser-extension guesswork, DNS telemetry surfaces the real backend services running behind ${leadDomain.host} so our technical demo skips irrelevant modules."`,
      },
    ];
  } else {
    // revops persona
    const gtmAnchorDomain = bestDomainFor(GTM_VENDORS_RE);
    const gtmHostVendors = pickHostVendors(gtmAnchorDomain, GTM_VENDORS_RE, 3);
    const gtmLabel = topGtmNames.slice(0, 3).join(', ') || leadDomain.vendors.slice(0, 2).join(', ') || 'GTM infrastructure';
    const gtmHostLabel = gtmHostVendors.join(', ') || gtmAnchorDomain.vendors.slice(0, 2).join(', ') || 'GTM infrastructure';
    const aiLabel = topAiNames.slice(0, 2).join(' + ');
    pitchAngles = [
      {
        title:
          topGtmNames.length > 0
            ? `Prioritize high-spend GTM stacks anchored on ${gtmLabel}`
            : `Win territory precision using ${avgBlindSpotPct}% DNS-only stack signals`,
        personaFit: 'VP RevOps · Territory & ICP Prioritization',
        evidenceCited: ensureEvidence(
          topGtmNames.length > 0
            ? topGtmNames.slice(0, 3).map((v) => `${v} · verified on ${formatHostList(gtmVendors.get(v) ?? [], 2)}`)
            : angle1Evidence,
          `${gtmAnchorDomain.host} · ${gtmHostLabel}`
        ),
        angleCopy:
          topGtmNames.length > 0
            ? `DNS TXT and SPF records verify active ${gtmLabel} adoption across this territory${aiLabel ? ` alongside ${aiLabel}` : ''}. Routing SDR bandwidth to verified multi-tool accounts beats guesswork firmographics.${goalSuffix}`
            : `${avgBlindSpotPct}% of the verified stack in this batch lives strictly in DNS records that DOM extensions never detect, giving outbound reps verified hooks competitors miss.${goalSuffix}`,
        talkTrack:
          gtmHostVendors.length > 0
            ? `"Noticed ${gtmAnchorDomain.host} coordinates ${gtmHostLabel} in its verified sender and workspace stack — RevOps teams at this complexity usually hit attribution drift and manual CSV enrichment first."`
            : `"We mapped ${leadDomain.vendors.length} verified backend tools on ${leadDomain.host} directly from public DNS — open to seeing how peer RevOps teams turn that into territory tiers?"`,
      },
      {
        title:
          spfOverflow.length > 0 || spfWarning.length > 0 || dmarcWeak.length > 0
            ? `Turn outbound deliverability risk (${leadDomain.spfLookupCount}/10 SPF · ${leadDomain.dmarcPolicy ?? 'no DMARC'}) into an urgent opener`
            : `Anchor on enterprise-grade mail trust (${dmarcReject.length}/${n} DMARC p=reject)`,
        personaFit: 'GTM Systems Lead · Outbound Deliverability',
        evidenceCited: ensureEvidence(angle2Evidence, `${leadDomain.host} · SPF ${leadDomain.spfLookupCount}/10`),
        angleCopy:
          spfOverflow.length > 0 || spfWarning.length > 0 || dmarcWeak.length > 0
            ? `${urgentFinding} Outbound sequences and lifecycle emails tank into spam when SPF approaches 10 lookups or DMARC stays unenforced — giving reps a concrete, measurable pain point.`
            : `Strict DMARC p=reject and clean SPF records prove RevOps and IT already coordinate closely on sender reputation — position around higher-impact enrichment and pipeline velocity.`,
        talkTrack:
          spfOverflow.length > 0 || spfWarning.length > 0
            ? `"Saw ${(spfOverflow[0] ?? spfWarning[0]).host} is at ${(spfOverflow[0] ?? spfWarning[0]).spfLookupCount}/10 direct SPF lookups — adding another SDR or marketing sender risks PermError inbox drops."`
            : `"Your mail-auth discipline on ${leadDomain.host} (${leadDomain.dmarcPolicy ?? 'DMARC'}) shows RevOps and IT stay aligned — how are you automating account stack qualification before sequences launch?"`,
      },
      {
        title:
          sharedVendors.length > 0
            ? `Run a cohesive play around ${sharedVendors.slice(0, 3).map(([v]) => v).join(', ')} (${avgBlindSpotPct}% blind-spot edge)`
            : `Capture ${avgBlindSpotPct}% hidden backend SaaS signals browser extensions miss`,
        personaFit: 'Outbound Leadership · Competitive Displacement',
        evidenceCited: ensureEvidence(
          sharedVendors.length > 0
            ? [
                ...sharedVendors.slice(0, 2).map(([v, m]) => `${v} · ${m.count}/${n} accounts`),
                ...angle3Evidence.slice(0, 2),
              ]
            : angle3Evidence,
          `${leadDomain.host} · ${avgBlindSpotPct}% DNS-only`
        ),
        angleCopy:
          sharedVendors.length > 0
            ? `${sharedVendors.slice(0, 3).map(([v, m]) => `${v} (${m.count}/${n})`).join(', ')} appear across multiple accounts in this cohort, letting SDR pods reuse one high-converting sequence grounded in real DNS proof.`
            : `Browser extensions scrape front-end tags and miss ${avgBlindSpotPct}% of backend SaaS, AI, and mail-auth signals. Pitching with verified DNS evidence lifts reply rates without touching prospect PII.`,
        talkTrack:
          sharedVendors.length > 0
            ? `"Across accounts running ${sharedVendors[0][0]}, reps cut pre-call research by surfacing backend AI and mail-auth posture straight from public DNS."`
            : `"Every hook we send is tied to verifiable MX, TXT, and SPF records on ${leadDomain.host} — zero scraped guesses and zero CRM data uploaded."`,
      },
    ];
  }

  // ── Multi-Channel Outreach Pack ───────────────────────────────────────────
  const leadAnchors = leadDomain.vendors.slice(0, 2);
  const anchorText =
    leadAnchors.length === 2
      ? `${leadAnchors[0]} and ${leadAnchors[1]}`
      : leadAnchors.length === 1
        ? leadAnchors[0]
        : 'your current DNS stack';

  const authTrigger =
    leadDomain.spfStatus === 'overflow' || leadDomain.spfLookupCount > 10
      ? `SPF at ${leadDomain.spfLookupCount}/10 lookups (RFC 7208 overflow risk)`
      : leadDomain.spfStatus === 'warning' || leadDomain.spfLookupCount >= 8
        ? `SPF at ${leadDomain.spfLookupCount}/10 lookups (near the RFC 7208 cap)`
        : !leadDomain.dmarcPolicy || leadDomain.dmarcPolicy === 'p=none'
          ? `DMARC currently ${leadDomain.dmarcPolicy ?? 'unpublished'}`
          : leadDomain.dmarcPolicy === 'p=quarantine'
            ? 'DMARC at p=quarantine'
            : `DMARC p=reject and ${leadDomain.spfLookupCount}/10 SPF lookups`;

  let rawSubject: string;
  let rawBody: string;
  let rawDm: string;

  const trimmedGoal = goal ? trimAtWordBoundary(goal, 55) : '';

  if (persona === 'security') {
    rawSubject = `${leadCompany} DNS posture: ${authTrigger.split('(')[0].trim()}`;
    rawBody = `Public DNS on ${leadDomain.host} shows ${anchorText} alongside ${authTrigger}.\n\nSecurity teams at this stage usually tighten DMARC/SPF enforcement and audit newly verified SaaS TXT tokens before renewal.\n\nOpen to a 10-minute review of the exact DNS record breakdown for ${leadCompany}${trimmedGoal ? ` focused on ${trimmedGoal}` : ''}?`;
    rawDm = `Hi — reviewed public DNS on ${leadDomain.host}: saw ${anchorText} with ${authTrigger}. Peer security leads use this record view to close mail-auth and shadow-SaaS gaps fast. Open to comparing a 1-page DNS breakdown?`;
  } else if (persona === 'engineering') {
    rawSubject = `${leadCompany}'s ${leadAnchors[0] ?? 'DNS'} + platform stack`;
    rawBody = `Public DNS on ${leadDomain.host} verifies ${anchorText} with ${authTrigger}.\n\nPlatform leaders running this footprint usually flag AI workspace governance and transactional mail resilience before the next release cycle.\n\nWorth a brief 10-minute benchmark on how peer engineering teams standardize that stack${trimmedGoal ? ` around ${trimmedGoal}` : ''}?`;
    rawDm = `Hi — saw ${leadDomain.host} pairs ${anchorText} (${authTrigger}). Engineering teams at this cadence usually tighten AI workspace governance and transactional mail reliability next. Worth a quick 2-minute benchmark note?`;
  } else {
    rawSubject = `${leadCompany}: ${leadAnchors[0] ?? 'stack'} & deliverability signals`;
    rawBody = `Public DNS on ${leadDomain.host} confirms ${anchorText} alongside ${authTrigger}.\n\nRevOps teams managing this sender and SaaS footprint often hit inbox placement drag and manual territory research before reps even dial.\n\nOpen to a quick 10-minute walkthrough of how peer GTM teams act on these DNS signals${trimmedGoal ? ` for ${trimmedGoal}` : ''}?`;
    rawDm = `Hi — public DNS on ${leadDomain.host} shows ${anchorText} with ${authTrigger}. Peer RevOps leads use these DNS-only signals to spot deliverability risk and prioritize accounts faster. Open to a quick benchmark note?`;
  }

  const coldEmail = clampEmailTo85Words(rawSubject, rawBody);
  const linkedinDm = clampLinkedInDmTo280(rawDm);

  const preCallBrief: string[] = [
    `Cohort scope: ${n} domain${n === 1 ? '' : 's'} (${formatHostList(domains.map((d) => d.host), 4)}), ${vendorCounts.size} unique DNS-verified vendors, composite Stack Health ${stackHealthScore}/100 (${topRiskLevel} risk).`,
    `Extension Blind-Spot Edge: ${avgBlindSpotPct}% of observed vendor signals come strictly from DNS TXT/MX/NS/CAA records invisible to browser DOM scrapers.`,
    `Email Auth & RFC 7208 Posture: ${dmarcReject.length}/${n} DMARC p=reject, ${dmarcQuarantine.length}/${n} p=quarantine, ${dmarcWeak.length}/${n} weak/missing; peak SPF ${peakSpfDomain.spfLookupCount}/10 on ${peakSpfDomain.host} (${peakSpfDomain.spfStatus}).`,
    caaPinned.length > 0
      ? `PKI CAA Authority: ${caaPinned.length}/${n} domains pin certificate issuers (${caaPinned.slice(0, 2).map((d) => `${d.host}: ${d.caaIssuers?.slice(0, 2).join('/')}`).join('; ')}).`
      : `PKI CAA Authority: No CAA certificate restrictions detected across this cohort — optional security governance question.`,
    `Primary ${personaMeta.shortLabel} Wedge: ${pitchAngles[0].title}${goal ? ` (Goal: ${goal})` : ''}.`,
  ];

  return {
    mode: 'deterministic',
    generatedAt: new Date().toISOString(),
    privacyGuarantee: buildPrivacyGuaranteeText(strippedPiiCount),
    persona,
    domainCount: n,
    strippedPiiCount,
    executiveSummary: {
      headline,
      stackHealthScore,
      extensionBlindSpotEdge,
      topRiskLevel,
    },
    securityGapCard: {
      dmarcRisk,
      spfRisk,
      urgentFinding,
      discoveryQuestions,
    },
    pitchAngles,
    outreachPack: {
      coldEmail,
      linkedinDm,
      preCallBrief,
    },
  };
}

// ── Pluggable OpenAI-Compatible & Cloudflare Workers AI Synthesis ────────────

export interface ResolvedLlmConfig {
  apiKey: string;
  baseUrl: string;
  endpoint: string;
  model: string;
  fallbackModel?: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function firstNonEmpty(...vals: Array<string | undefined>): string {
  for (const val of vals) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    }
  }
  return '';
}

function isCloudflareWorkersAiUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('gateway.ai.cloudflare.com') ||
    (lower.includes('api.cloudflare.com') && lower.includes('/ai/'))
  );
}

function normalizeModelName(rawModel: string, baseUrl: string): string {
  const trimmed = rawModel.trim();
  if (!trimmed) return '';
  if (isCloudflareWorkersAiUrl(baseUrl)) {
    const alias = WORKERS_AI_SHORT_ALIASES[trimmed.toLowerCase()];
    if (alias) return alias;
  }
  return trimmed;
}

function inferWorkersAiFallbackModel(primaryModel: string, baseUrl: string): string | undefined {
  if (!isCloudflareWorkersAiUrl(baseUrl)) return undefined;
  const lower = primaryModel.toLowerCase();
  if (lower.includes('llama-3.3-70b-instruct-fp8-fast')) return WORKERS_AI_MISTRAL_MODEL;
  if (lower.includes('mistral-small-3.1-24b-instruct')) return WORKERS_AI_LLAMA_MODEL;
  return undefined;
}

export function resolveLlmConfig(env: AiAuditEnv): ResolvedLlmConfig | null {
  const aiKey = firstNonEmpty(env.AI_API_KEY);
  const openaiKey = firstNonEmpty(env.OPENAI_API_KEY);
  const deepseekKey = firstNonEmpty(env.DEEPSEEK_API_KEY);
  const apiKey = aiKey || openaiKey || deepseekKey;
  if (!apiKey) return null;

  const isDeepSeekDefault = !aiKey && !openaiKey && Boolean(deepseekKey);
  const rawBase =
    firstNonEmpty(env.AI_BASE_URL, env.AI_API_BASE_URL) ||
    (isDeepSeekDefault ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1');
  const baseUrl = rawBase.replace(/\/+$/, '');
  const endpoint = /\/chat\/completions$/i.test(baseUrl)
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const rawModel =
    firstNonEmpty(env.AI_MODEL) ||
    (baseUrl.toLowerCase().includes('deepseek')
      ? 'deepseek-chat'
      : isCloudflareWorkersAiUrl(baseUrl)
        ? WORKERS_AI_LLAMA_MODEL
        : 'gpt-4o-mini');
  const model = normalizeModelName(rawModel, baseUrl);

  const rawFallback = firstNonEmpty(env.AI_FALLBACK_MODEL);
  let fallbackModel: string | undefined;
  if (rawFallback && DISABLED_FALLBACK_VALUES.has(rawFallback.toLowerCase())) {
    fallbackModel = undefined;
  } else if (rawFallback) {
    const normalizedFallback = normalizeModelName(rawFallback, baseUrl);
    fallbackModel = normalizedFallback && normalizedFallback !== model ? normalizedFallback : undefined;
  } else {
    const auto = inferWorkersAiFallbackModel(model, baseUrl);
    fallbackModel = auto && auto !== model ? auto : undefined;
  }

  return { apiKey, baseUrl, endpoint, model, ...(fallbackModel ? { fallbackModel } : {}) };
}

function coerceLlmString(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') {
    return value.join(' ');
  }
  return null;
}

function normalizeLlmProseField(
  value: unknown,
  maxLen: number,
  preserveNewlines = false
): string | null {
  const coerced = coerceLlmString(value);
  if (coerced === null) return null;
  const softened = sanitizeSoftB2bWords(coerced);
  const cleaned = preserveNewlines
    ? softened.replace(/\r\n/g, '\n').trim()
    : softened.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

function parseStackHealthScore(value: unknown): number | null {
  const unwrapped = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (typeof unwrapped === 'number') {
    return Number.isFinite(unwrapped) ? Math.max(0, Math.min(100, Math.round(unwrapped))) : null;
  }
  if (typeof unwrapped === 'string') {
    const trimmed = unwrapped.trim();
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : null;
  }
  return null;
}

function normalizeTopRiskLevel(value: unknown): AuditRiskLevel | null {
  const coerced = coerceLlmString(value);
  if (coerced === null) return null;
  const key = coerced.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  if (key === 'critical' || key === 'severe' || key === 'very high') return 'Critical';
  if (key === 'elevated' || key === 'high') return 'Elevated';
  if (key === 'moderate' || key === 'medium' || key === 'med') return 'Moderate';
  if (key === 'low' || key === 'minimal') return 'Low';
  return null;
}

function unwrapParsedJsonObject(parsed: unknown): Record<string, unknown> | null {
  if (isPlainObject(parsed)) return parsed;
  if (Array.isArray(parsed) && parsed.length === 1 && isPlainObject(parsed[0])) {
    return parsed[0];
  }
  return null;
}

function scanFirstBalancedJsonObject(text: string): Record<string, unknown> | null {
  let attempts = 0;
  let searchFrom = 0;
  while (searchFrom < text.length && attempts < 16) {
    const start = text.indexOf('{', searchFrom);
    if (start === -1) break;
    attempts += 1;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let i = start; i < text.length; i += 1) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }

    if (end === -1) break;
    const slice = text.slice(start, end + 1);
    try {
      const parsed = unwrapParsedJsonObject(JSON.parse(slice));
      if (parsed) return parsed;
    } catch {
      // Advance past opening brace to look for the next complete JSON object.
    }
    searchFrom = start + 1;
  }
  return null;
}

export function extractJsonObject(rawContent: string): Record<string, unknown> | null {
  if (typeof rawContent !== 'string') return null;
  const trimmed = rawContent.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(trimmed)) !== null) {
    const fenced = match[1]?.trim();
    if (fenced) candidates.push(fenced);
  }
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (unfenced) candidates.push(unfenced);
  if (trimmed !== unfenced) candidates.push(trimmed);

  for (const candidate of candidates) {
    try {
      const direct = unwrapParsedJsonObject(JSON.parse(candidate));
      if (direct) return direct;
    } catch {
      // Fall through to balanced-object scanner when prose wraps the JSON object.
    }
    const scanned = scanFirstBalancedJsonObject(candidate);
    if (scanned) return scanned;
  }

  return null;
}

function extractTextFromContentParts(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const part of content) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (isPlainObject(part)) {
        if (typeof part.text === 'string') parts.push(part.text);
        else if (typeof part.content === 'string') parts.push(part.content);
      }
    }
    return parts.length > 0 ? parts.join('\n') : null;
  }
  return null;
}

function isContentPart(part: unknown): boolean {
  if (typeof part === 'string') return true;
  if (isPlainObject(part)) {
    return typeof part.text === 'string' || typeof part.content === 'string';
  }
  return false;
}

export function extractUpstreamLlmPayload(data: unknown): Record<string, unknown> | null {
  if (!isPlainObject(data)) return null;
  const choices = Array.isArray(data.choices) ? data.choices : null;
  const firstChoice = choices && isPlainObject(choices[0]) ? choices[0] : null;
  const firstMessage = firstChoice && isPlainObject(firstChoice.message) ? firstChoice.message : null;

  const resultObj = isPlainObject(data.result) ? data.result : null;
  const resultChoices = resultObj && Array.isArray(resultObj.choices) ? resultObj.choices : null;
  const firstResultChoice = resultChoices && isPlainObject(resultChoices[0]) ? resultChoices[0] : null;
  const firstResultMessage =
    firstResultChoice && isPlainObject(firstResultChoice.message) ? firstResultChoice.message : null;

  const candidates: unknown[] = [
    firstMessage?.content,
    resultObj?.response,
    firstResultMessage?.content,
    data.response,
  ];

  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null) continue;
    if (Array.isArray(candidate) && candidate.length > 0 && candidate.every(isContentPart)) {
      const text = extractTextFromContentParts(candidate);
      if (text && text.trim()) {
        const extracted = extractJsonObject(text);
        if (extracted) return extracted;
      }
      continue;
    }
    const directObj = unwrapParsedJsonObject(candidate);
    if (directObj) return directObj;
    const text = extractTextFromContentParts(candidate);
    if (text && text.trim()) {
      const extracted = extractJsonObject(text);
      if (extracted) return extracted;
    }
  }
  return null;
}

export type LlmValidationResult =
  | { ok: true; brief: AiAuditBriefResponse }
  | { ok: false; reason: 'schema' | 'pii' | 'banned_word' | 'unverified_vendor' };

export function validateAndNormalizeLlmBriefWithReason(
  raw: unknown,
  request: AiAuditBriefRequest,
  strippedPiiCount: number
): LlmValidationResult {
  if (!isPlainObject(raw)) return { ok: false, reason: 'schema' };

  const exec = isPlainObject(raw.executiveSummary) ? raw.executiveSummary : null;
  const sec = isPlainObject(raw.securityGapCard) ? raw.securityGapCard : null;
  const angles = raw.pitchAngles;
  const outreach = isPlainObject(raw.outreachPack) ? raw.outreachPack : null;

  if (!exec || !sec || !Array.isArray(angles) || angles.length < 2 || !outreach) {
    return { ok: false, reason: 'schema' };
  }

  const headline = normalizeLlmProseField(exec.headline, 180);
  const stackHealthScore = parseStackHealthScore(exec.stackHealthScore);
  const extensionBlindSpotEdge = normalizeLlmProseField(exec.extensionBlindSpotEdge, 280);
  const topRiskLevel = normalizeTopRiskLevel(exec.topRiskLevel);

  if (!headline || stackHealthScore === null || !extensionBlindSpotEdge || !topRiskLevel) {
    return { ok: false, reason: 'schema' };
  }

  const dmarcRisk = normalizeLlmProseField(sec.dmarcRisk, 280);
  const spfRisk = normalizeLlmProseField(sec.spfRisk, 280);
  const urgentFinding = normalizeLlmProseField(sec.urgentFinding, 240);
  if (!dmarcRisk || !spfRisk || !urgentFinding || !Array.isArray(sec.discoveryQuestions)) {
    return { ok: false, reason: 'schema' };
  }

  const parsedQuestions: string[] = [];
  for (const rawQ of sec.discoveryQuestions) {
    const cleanedQ = normalizeLlmProseField(rawQ, 220);
    if (cleanedQ) parsedQuestions.push(cleanedQ);
  }
  if (parsedQuestions.length < 1) {
    return { ok: false, reason: 'schema' };
  }

  const normalizedAngles: PitchAngleItem[] = [];
  for (const item of angles.slice(0, 3)) {
    if (!isPlainObject(item)) return { ok: false, reason: 'schema' };
    const title = normalizeLlmProseField(item.title, 140);
    const personaFit = normalizeLlmProseField(item.personaFit, 80);
    const angleCopy = normalizeLlmProseField(item.angleCopy, 420);
    const talkTrack = normalizeLlmProseField(item.talkTrack, 320);

    const rawEvidenceList = Array.isArray(item.evidenceCited)
      ? item.evidenceCited
      : typeof item.evidenceCited === 'string'
        ? [item.evidenceCited]
        : null;
    if (!title || !personaFit || !angleCopy || !talkTrack || !rawEvidenceList) {
      return { ok: false, reason: 'schema' };
    }

    const evidenceCited: string[] = [];
    for (const rawEv of rawEvidenceList.slice(0, 5)) {
      const cleanedEv = normalizeLlmProseField(rawEv, 120);
      if (cleanedEv) evidenceCited.push(cleanedEv);
    }
    if (evidenceCited.length === 0) {
      return { ok: false, reason: 'schema' };
    }

    normalizedAngles.push({
      title,
      personaFit,
      evidenceCited,
      angleCopy,
      talkTrack,
    });
  }

  if (normalizedAngles.length < 2) {
    return { ok: false, reason: 'schema' };
  }

  let baselineBrief: AiAuditBriefResponse | null = null;
  const getBaseline = (): AiAuditBriefResponse => {
    if (!baselineBrief) {
      baselineBrief = generateDeterministicAuditBrief(request, strippedPiiCount);
    }
    return baselineBrief;
  };

  if (parsedQuestions.length === 1) {
    const detQuestions = getBaseline().securityGapCard.discoveryQuestions;
    const firstLower = parsedQuestions[0].toLowerCase();
    const filler =
      detQuestions.find((q) => q.toLowerCase() !== firstLower) ?? detQuestions[1] ?? detQuestions[0];
    parsedQuestions.push(filler);
  }

  if (normalizedAngles.length === 2) {
    const detAngles = getBaseline().pitchAngles;
    const existingTitles = new Set(normalizedAngles.map((a) => a.title.toLowerCase()));
    const fillerAngle =
      detAngles.find((a, idx) => idx === 2 && !existingTitles.has(a.title.toLowerCase())) ??
      detAngles.find((a) => !existingTitles.has(a.title.toLowerCase())) ??
      detAngles[2];
    normalizedAngles.push(fillerAngle);
  }

  const rawEmail = isPlainObject(outreach.coldEmail) ? outreach.coldEmail : null;
  const rawDm = outreach.linkedinDm;
  const rawPreCall = outreach.preCallBrief;

  const emailSubject = rawEmail ? normalizeLlmProseField(rawEmail.subject, 120) : null;
  const emailBody = rawEmail ? normalizeLlmProseField(rawEmail.body, 0, true) : null;
  if (!emailSubject || !emailBody || !Array.isArray(rawPreCall)) {
    return { ok: false, reason: 'schema' };
  }

  const preCallBrief: string[] = [];
  for (const rawBullet of rawPreCall.slice(0, 6)) {
    const cleanedBullet = normalizeLlmProseField(rawBullet, 260);
    if (cleanedBullet) preCallBrief.push(cleanedBullet);
  }
  if (preCallBrief.length < 2) {
    return { ok: false, reason: 'schema' };
  }

  const dmText = isPlainObject(rawDm)
    ? normalizeLlmProseField(rawDm.body, 0)
    : normalizeLlmProseField(rawDm, 0);
  if (!dmText) {
    return { ok: false, reason: 'schema' };
  }

  const coldEmail = clampEmailTo85Words(emailSubject, emailBody);
  const linkedinDm = clampLinkedInDmTo280(dmText);

  const response: AiAuditBriefResponse = {
    mode: 'ai',
    generatedAt: new Date().toISOString(),
    privacyGuarantee: buildPrivacyGuaranteeText(strippedPiiCount),
    persona: request.persona,
    domainCount: request.domains.length,
    strippedPiiCount,
    executiveSummary: {
      headline,
      stackHealthScore,
      extensionBlindSpotEdge,
      topRiskLevel,
    },
    securityGapCard: {
      dmarcRisk,
      spfRisk,
      urgentFinding,
      discoveryQuestions: [parsedQuestions[0], parsedQuestions[1]],
    },
    pitchAngles: [normalizedAngles[0], normalizedAngles[1], normalizedAngles[2]],
    outreachPack: {
      coldEmail,
      linkedinDm,
      preCallBrief,
    },
  };

  // Hard Zero-PII check: LLM output must never echo emails/phones/CRM IDs (both pre-clamp and final serialized)
  const serialized = JSON.stringify(response);
  if (containsDirectPii(serialized) || containsDirectPii(emailBody) || containsDirectPii(dmText)) {
    return { ok: false, reason: 'pii' };
  }

  // Collect all prose fields (excluding topRiskLevel enum 'Elevated' and metadata)
  const proseText = [
    response.executiveSummary.headline,
    response.executiveSummary.extensionBlindSpotEdge,
    response.securityGapCard.dmarcRisk,
    response.securityGapCard.spfRisk,
    response.securityGapCard.urgentFinding,
    ...response.securityGapCard.discoveryQuestions,
    ...response.pitchAngles.flatMap((a) => [
      a.title,
      a.personaFit,
      ...a.evidenceCited,
      a.angleCopy,
      a.talkTrack,
    ]),
    response.outreachPack.coldEmail.subject,
    response.outreachPack.coldEmail.body,
    response.outreachPack.linkedinDm.body,
    ...response.outreachPack.preCallBrief,
  ].join('\n');

  if (BANNED_AI_WORDS_RE.test(proseText)) {
    return { ok: false, reason: 'banned_word' };
  }

  if (findUnverifiedVendorMention(proseText, request.domains) !== null) {
    return { ok: false, reason: 'unverified_vendor' };
  }

  return { ok: true, brief: response };
}

export function validateAndNormalizeLlmBrief(
  raw: unknown,
  request: AiAuditBriefRequest,
  strippedPiiCount: number
): AiAuditBriefResponse | null {
  const result = validateAndNormalizeLlmBriefWithReason(raw, request, strippedPiiCount);
  return result.ok ? result.brief : null;
}

type LlmAttemptResult =
  | { ok: true; brief: AiAuditBriefResponse }
  | { ok: false; reason: Exclude<AiFallbackReason, 'none' | 'no_key'> };

function isTimeoutOrAbortError(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: unknown }).name ?? '');
    if (name === 'AbortError' || name === 'TimeoutError') return true;
  }
  return false;
}

async function requestLlmAttempt(
  request: AiAuditBriefRequest,
  cfg: ResolvedLlmConfig,
  model: string,
  userContent: string,
  timeoutMs: number,
  strippedPiiCount: number,
  aiFetch: typeof fetch
): Promise<LlmAttemptResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let res: Response;
    try {
      res = await aiFetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: LLM_MAX_TOKENS,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: AI_AUDIT_SYSTEM_PROMPT_V2 },
            { role: 'user', content: userContent },
          ],
        }),
        signal: controller.signal,
      });
    } catch (err) {
      return {
        ok: false,
        reason: isTimeoutOrAbortError(err, controller.signal) ? 'timeout' : 'upstream_http',
      };
    }

    if (!res.ok) {
      return { ok: false, reason: 'upstream_http' };
    }

    let data: unknown;
    try {
      data = await res.json();
    } catch (err) {
      return {
        ok: false,
        reason: isTimeoutOrAbortError(err, controller.signal) ? 'timeout' : 'json_parse',
      };
    }

    const extracted = extractUpstreamLlmPayload(data);
    if (!extracted) {
      return { ok: false, reason: 'json_parse' };
    }

    return validateAndNormalizeLlmBriefWithReason(extracted, request, strippedPiiCount);
  } finally {
    clearTimeout(timer);
  }
}

async function requestLlmAuditBrief(
  request: AiAuditBriefRequest,
  env: AiAuditEnv,
  strippedPiiCount: number,
  aiFetch: typeof fetch
): Promise<{ brief: AiAuditBriefResponse | null; fallbackReason: AiFallbackReason }> {
  const cfg = resolveLlmConfig(env);
  if (!cfg) {
    return { brief: null, fallbackReason: 'no_key' };
  }

  const personaMeta = PERSONA_META[request.persona];
  const userContent = JSON.stringify({
    targetPersona: personaMeta.title,
    personaFocus: personaMeta.focus,
    ...(request.goal ? { campaignGoal: request.goal } : {}),
    verifiedDnsDomains: request.domains,
  });

  const models = cfg.fallbackModel ? [cfg.model, cfg.fallbackModel] : [cfg.model];
  const totalBudgetMs = models.length > 1 ? TOTAL_LLM_BUDGET_MS : PRIMARY_ATTEMPT_TIMEOUT_MS;
  const deadline = Date.now() + totalBudgetMs;
  let lastReason: Exclude<AiFallbackReason, 'none' | 'no_key'> = 'timeout';

  for (let idx = 0; idx < models.length; idx += 1) {
    const remainingMs = deadline - Date.now();
    if (idx > 0 && remainingMs < MIN_FALLBACK_TIMEOUT_MS) break;
    const attemptTimeoutMs =
      idx === 0
        ? Math.min(PRIMARY_ATTEMPT_TIMEOUT_MS, Math.max(1, remainingMs))
        : Math.min(FALLBACK_ATTEMPT_TIMEOUT_MS, remainingMs);
    if (attemptTimeoutMs <= 0) break;

    const attempt = await requestLlmAttempt(
      request,
      cfg,
      models[idx],
      userContent,
      attemptTimeoutMs,
      strippedPiiCount,
      aiFetch
    );
    if (attempt.ok) {
      return { brief: attempt.brief, fallbackReason: 'none' };
    }
    lastReason = attempt.reason;
  }

  return { brief: null, fallbackReason: lastReason };
}

export async function handleAiAuditBrief(
  request: Request,
  env: AiAuditEnv,
  aiFetch: typeof fetch = fetch
): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, {
      status: 405,
      headers: { ...AI_AUDIT_PRIVATE_HEADERS, Allow: 'POST' },
    });
  }

  const url = new URL(request.url);
  const rawOrigin = request.headers.get('origin')?.trim() ?? '';
  if (
    !rawOrigin ||
    rawOrigin.toLowerCase() === 'null' ||
    url.origin === 'null' ||
    rawOrigin !== url.origin
  ) {
    return Response.json(
      { error: 'INVALID_ORIGIN', message: 'Same-origin Origin header is required.' },
      { status: 403, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  const mediaType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (mediaType !== 'application/json') {
    return Response.json(
      { error: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json.' },
      { status: 415, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  const declaredLen = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLen) && declaredLen > MAX_PAYLOAD_BYTES) {
    return Response.json(
      { error: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 24KB maximum size.' },
      { status: 413, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  const clientIp =
    request.headers.get('cf-connecting-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local';
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return Response.json(
      { error: 'RATE_LIMITED', message: 'Too many brief requests. Retry shortly.', retryAfterSec: rate.retryAfterSec },
      {
        status: 429,
        headers: { ...AI_AUDIT_PRIVATE_HEADERS, 'Retry-After': String(rate.retryAfterSec) },
      }
    );
  }

  const rawText = await request.text();
  if (new TextEncoder().encode(rawText).length > MAX_PAYLOAD_BYTES) {
    return Response.json(
      { error: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 24KB maximum size.' },
      { status: 413, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return Response.json(
      { error: 'INVALID_INPUT', message: 'Malformed JSON body.' },
      { status: 400, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  const validation = sanitizeAndValidateAuditRequest(parsedBody);
  if (!validation.ok) {
    return Response.json(
      { error: validation.error, message: validation.message },
      { status: validation.status, headers: AI_AUDIT_PRIVATE_HEADERS }
    );
  }

  const llmResult = await requestLlmAuditBrief(
    validation.data,
    env,
    validation.strippedPiiCount,
    aiFetch
  );
  const brief =
    llmResult.brief ?? generateDeterministicAuditBrief(validation.data, validation.strippedPiiCount);

  return Response.json(brief, {
    status: 200,
    headers: {
      ...AI_AUDIT_PRIVATE_HEADERS,
      [AI_FALLBACK_REASON_HEADER]: llmResult.fallbackReason,
    },
  });
}
