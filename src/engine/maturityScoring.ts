import type {
  BatchMaturityRollup,
  DomainScanResult,
  EmailAuthGrade,
  GroupedSignal,
  MaturityProofItem,
  MaturityScorecard,
} from './types';
import { getDetectedVendors } from './domainSignals';
import { auditSpfRecord } from './spfAudit';

const MODERN_DEV_VELOCITY_VENDORS = new Set<string>([
  'GitHub',
  'GitLab',
  'Vercel',
  'Linear',
  'Datadog',
  'Sentry',
  'LaunchDarkly',
  'Snowflake',
  'Databricks',
  'MongoDB Atlas',
  'Docker',
  'PagerDuty',
  'Postman',
  'Segment',
]);

const ENTERPRISE_SEG_VENDORS = new Set<string>([
  'Proofpoint',
  'Mimecast',
  'Barracuda Email Security',
]);

const MANAGED_EDGE_DNS_VENDORS = new Set<string>([
  'Cloudflare',
  'AWS Route 53',
  'Fastly',
  'AWS CloudFront',
  'IBM NS1',
  'Akamai',
  'Google Cloud DNS',
]);

function gradeEmailAuth(score: number): EmailAuthGrade {
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 65) return 'B';
  if (score >= 40) return 'C';
  return 'F';
}

function classifyAiTier(score: number): MaturityScorecard['aiTier'] {
  if (score >= 75) return 'AI-Native';
  if (score >= 40) return 'AI-Adopting';
  if (score >= 1) return 'Modern Dev';
  return 'No Public AI';
}

function classifySecurityTier(score: number): MaturityScorecard['securityTier'] {
  if (score >= 75) return 'Enterprise Hardened';
  if (score >= 45) return 'Structured SecOps';
  if (score >= 20) return 'Baseline Posture';
  return 'Minimal Public Signals';
}

function findPolicySignal(result: DomainScanResult, prefix: 'DMARC' | 'SPF'): GroupedSignal | undefined {
  return result.groupedSignals.find(
    (s) => s.isPolicy && (prefix === 'DMARC' ? s.name.startsWith('DMARC') : s.name === 'SPF')
  );
}

/**
 * Deterministic, 100%-auditable executive maturity scorecard derived strictly from
 * public DNS signals (excludes own-brand verification tokens).
 */
export function computeMaturityScorecard(result: DomainScanResult): MaturityScorecard {
  const host = result.normalizedHost || result.host;
  const thirdPartyVendors = getDetectedVendors(result);
  const proofItems: MaturityProofItem[] = [];

  // ── 1. AI Readiness (0–100) ──────────────────────────────────────────────
  const aiVendors = thirdPartyVendors.filter((v) => v.category === 'ai');
  let aiPlatformPts = 0;

  if (aiVendors.length === 0) {
    proofItems.push({
      id: 'ai-platforms',
      pillar: 'ai',
      label: 'Enterprise AI platform verification (Anthropic, OpenAI, Cursor, Perplexity)',
      points: 0,
      maxPoints: 75,
      matched: false,
    });
  } else {
    const slotWeights = [35, 20, 15];
    aiVendors.slice(0, 3).forEach((vendor, idx) => {
      const base = slotWeights[idx] ?? 15;
      const highBonus = idx === 0 && vendor.highestConfidence === 'high' ? 5 : 0;
      const pts = Math.min(75 - aiPlatformPts, base + highBonus);
      aiPlatformPts += pts;
      proofItems.push({
        id: `ai-vendor-${vendor.name.toLowerCase()}`,
        pillar: 'ai',
        label: `${vendor.name} verified (${vendor.recordTypes.join('/')} · ${vendor.highestConfidence})`,
        points: pts,
        maxPoints: base + (idx === 0 ? 5 : 0),
        matched: true,
        vendorName: vendor.name,
        recordType: vendor.recordTypes[0],
        excerpt: vendor.bestExcerpt,
      });
    });
  }

  const devMatches = thirdPartyVendors.filter((v) => MODERN_DEV_VELOCITY_VENDORS.has(v.name));
  const devPts = Math.min(25, devMatches.length * 5);
  if (devMatches.length > 0) {
    proofItems.push({
      id: 'ai-dev-velocity',
      pillar: 'ai',
      label: `Modern dev/data stack (${devMatches.slice(0, 5).map((v) => v.name).join(', ')})`,
      points: devPts,
      maxPoints: 25,
      matched: true,
      vendorName: devMatches[0].name,
      recordType: devMatches[0].recordTypes[0],
      excerpt: devMatches[0].bestExcerpt,
    });
  } else {
    proofItems.push({
      id: 'ai-dev-velocity',
      pillar: 'ai',
      label: 'Modern dev & data infrastructure (GitHub, Vercel, Linear, LaunchDarkly, etc.)',
      points: 0,
      maxPoints: 25,
      matched: false,
    });
  }

  const aiReadiness = Math.max(0, Math.min(100, aiPlatformPts + devPts));

  // ── 2. Email Auth Hardening (0–100 + Grade A+/A/B/C/F) ───────────────────
  const dmarcSig = findPolicySignal(result, 'DMARC');
  const spfSig = findPolicySignal(result, 'SPF');
  const dmarcRaw = dmarcSig?.bestExcerpt ?? '';
  const spfRaw = spfSig?.bestExcerpt ?? '';

  const dmarcPolicyPts =
    result.dmarcPolicy === 'p=reject'
      ? 45
      : result.dmarcPolicy === 'p=quarantine'
        ? 28
        : result.dmarcPolicy === 'p=none'
          ? 10
          : 0;

  proofItems.push({
    id: 'auth-dmarc-policy',
    pillar: 'emailAuth',
    label: result.dmarcPolicy
      ? `DMARC ${result.dmarcPolicy} policy`
      : 'No DMARC policy published at _dmarc',
    points: dmarcPolicyPts,
    maxPoints: 45,
    matched: dmarcPolicyPts > 0,
    recordType: dmarcSig ? '_dmarc TXT' : undefined,
    excerpt: dmarcRaw || undefined,
  });

  // DMARC pct=100 (or RFC 7489 default omitted pct) on enforced policy
  const pctMatch = /(?:^|;)\s*pct\s*=\s*(\d+)/i.exec(dmarcRaw);
  const pctVal = pctMatch ? Number(pctMatch[1]) : 100;
  const fullCoverage =
    (result.dmarcPolicy === 'p=reject' || result.dmarcPolicy === 'p=quarantine') &&
    pctVal >= 100;
  const dmarcCoveragePts = fullCoverage ? 10 : 0;

  proofItems.push({
    id: 'auth-dmarc-pct',
    pillar: 'emailAuth',
    label: fullCoverage
      ? 'DMARC 100% enforcement coverage'
      : 'DMARC enforcement below 100% coverage',
    points: dmarcCoveragePts,
    maxPoints: 10,
    matched: fullCoverage,
    recordType: dmarcSig ? '_dmarc TXT' : undefined,
    excerpt: dmarcRaw || undefined,
  });

  // DMARC rua= aggregate reporting
  const hasRua = /(?:^|;)\s*rua\s*=\s*mailto:/i.test(dmarcRaw);
  const dmarcRuaPts = hasRua ? 10 : 0;
  proofItems.push({
    id: 'auth-dmarc-rua',
    pillar: 'emailAuth',
    label: hasRua
      ? 'DMARC aggregate reporting (rua=) configured'
      : 'Missing DMARC aggregate reporting URI (rua=)',
    points: dmarcRuaPts,
    maxPoints: 10,
    matched: hasRua,
    recordType: dmarcSig ? '_dmarc TXT' : undefined,
    excerpt: dmarcRaw || undefined,
  });

  // SPF presence + mechanism strictness + RFC 7208 overflow awareness
  const spfAudit = auditSpfRecord(result);
  const spfBasePts = result.hasSpf ? 15 : 0;
  const hasHardFail = /(?:^|\s)-all(?:\s|$|")/i.test(spfRaw);
  const hasSoftOrRedirect =
    /(?:^|\s)~all(?:\s|$|")/i.test(spfRaw) || /(?:^|\s)redirect=/i.test(spfRaw);
  const spfOverflowPenalty = result.hasSpf && spfAudit.status === 'overflow' ? 5 : 0;
  const spfStrictPts = result.hasSpf
    ? Math.max(
        0,
        (hasHardFail ? 10 : hasSoftOrRedirect ? 5 : 0) - spfOverflowPenalty
      )
    : 0;

  proofItems.push({
    id: 'auth-spf',
    pillar: 'emailAuth',
    label: !result.hasSpf
      ? 'No SPF record detected'
      : spfAudit.status === 'overflow'
        ? `SPF PermError risk (${spfAudit.lookupCount}/10 lookups, RFC 7208)`
        : hasHardFail
          ? `SPF present with strict -all hardfail (${spfAudit.lookupCount}/10 lookups)`
          : hasSoftOrRedirect
            ? `SPF present with ~all softfail / redirect (${spfAudit.lookupCount}/10 lookups)`
            : `SPF present (${spfAudit.qualifier}, ${spfAudit.lookupCount}/10 lookups)`,
    points: spfBasePts + spfStrictPts,
    maxPoints: 25,
    matched: result.hasSpf,
    recordType: spfSig ? 'TXT' : undefined,
    excerpt: spfRaw || undefined,
  });

  // Enterprise SEG bonus (Proofpoint / Mimecast)
  const segMatch = thirdPartyVendors.find((v) => ENTERPRISE_SEG_VENDORS.has(v.name));
  const segPts = segMatch ? 10 : 0;
  proofItems.push({
    id: 'auth-seg',
    pillar: 'emailAuth',
    label: segMatch
      ? `Enterprise mail gateway (${segMatch.name})`
      : 'Dedicated secure email gateway (Proofpoint / Mimecast)',
    points: segPts,
    maxPoints: 10,
    matched: Boolean(segMatch),
    vendorName: segMatch?.name,
    recordType: segMatch?.recordTypes[0],
    excerpt: segMatch?.bestExcerpt,
  });

  const emailAuthScore = Math.max(
    0,
    Math.min(100, dmarcPolicyPts + dmarcCoveragePts + dmarcRuaPts + spfBasePts + spfStrictPts + segPts)
  );
  const emailAuthGrade = gradeEmailAuth(emailAuthScore);

  // ── 3. Enterprise Security Depth (0–100) ─────────────────────────────────
  const secVendors = thirdPartyVendors.filter((v) => v.category === 'security');
  const secWeights = [25, 18, 12, 10];
  let secVendorPts = 0;

  if (secVendors.length === 0) {
    proofItems.push({
      id: 'sec-vendors',
      pillar: 'security',
      label: 'Verified IAM / CSPM / MDM / SEG stack (Okta, Wiz, 1Password, Jamf, etc.)',
      points: 0,
      maxPoints: 65,
      matched: false,
    });
  } else {
    secVendors.slice(0, 4).forEach((vendor, idx) => {
      const w = secWeights[idx] ?? 10;
      const pts = Math.min(65 - secVendorPts, w);
      secVendorPts += pts;
      proofItems.push({
        id: `sec-vendor-${vendor.name.toLowerCase()}`,
        pillar: 'security',
        label: `${vendor.name} (${vendor.recordTypes.join('/')})`,
        points: pts,
        maxPoints: w,
        matched: true,
        vendorName: vendor.name,
        recordType: vendor.recordTypes[0],
        excerpt: vendor.bestExcerpt,
      });
    });
  }

  const secDmarcPts =
    result.dmarcPolicy === 'p=reject'
      ? 20
      : result.dmarcPolicy === 'p=quarantine'
        ? 10
        : 0;
  proofItems.push({
    id: 'sec-dmarc-anchor',
    pillar: 'security',
    label:
      result.dmarcPolicy === 'p=reject'
        ? 'DMARC p=reject spoofing anchor'
        : result.dmarcPolicy === 'p=quarantine'
          ? 'DMARC p=quarantine spoofing anchor'
          : 'Enforced DMARC spoofing anchor (p=reject / p=quarantine)',
    points: secDmarcPts,
    maxPoints: 20,
    matched: secDmarcPts > 0,
    recordType: dmarcSig ? '_dmarc TXT' : undefined,
    excerpt: dmarcRaw || undefined,
  });

  const edgeMatch = thirdPartyVendors.find((v) => MANAGED_EDGE_DNS_VENDORS.has(v.name));
  const edgePts = edgeMatch ? 15 : 0;
  proofItems.push({
    id: 'sec-edge-dns',
    pillar: 'security',
    label: edgeMatch
      ? `Managed edge / DNS authority (${edgeMatch.name})`
      : 'Managed enterprise edge / DNS authority (Cloudflare, Route 53, Fastly)',
    points: edgePts,
    maxPoints: 15,
    matched: Boolean(edgeMatch),
    vendorName: edgeMatch?.name,
    recordType: edgeMatch?.recordTypes[0],
    excerpt: edgeMatch?.bestExcerpt,
  });

  const securityDepth = Math.max(0, Math.min(100, secVendorPts + secDmarcPts + edgePts));

  // Weighted composite (35% AI, 35% Email Auth, 30% Security Depth)
  const composite = Math.round(aiReadiness * 0.35 + emailAuthScore * 0.35 + securityDepth * 0.3);

  return {
    host,
    aiReadiness,
    aiTier: classifyAiTier(aiReadiness),
    emailAuthScore,
    emailAuthGrade,
    securityDepth,
    securityTier: classifySecurityTier(securityDepth),
    composite,
    proofItems,
  };
}

/** Aggregate batch-level maturity KPIs strictly over scanned, non-invalid/non-deferred hosts. */
export function computeBatchMaturityRollup(results: DomainScanResult[]): BatchMaturityRollup {
  const valid = results.filter(
    (r) =>
      r.status !== 'Invalid' &&
      r.status !== 'Deferred' &&
      r.status !== 'Inconclusive' &&
      r.status !== 'Domain not found'
  );
  if (valid.length === 0) {
    return {
      scannedCount: 0,
      avgComposite: 0,
      avgAiReadiness: 0,
      avgEmailAuth: 0,
      avgSecurityDepth: 0,
      aiNativeCount: 0,
      dmarcStrictCount: 0,
      securityHardenedCount: 0,
    };
  }

  let sumComp = 0;
  let sumAi = 0;
  let sumAuth = 0;
  let sumSec = 0;
  let aiNativeCount = 0;
  let dmarcStrictCount = 0;
  let securityHardenedCount = 0;

  for (const res of valid) {
    const card = computeMaturityScorecard(res);
    sumComp += card.composite;
    sumAi += card.aiReadiness;
    sumAuth += card.emailAuthScore;
    sumSec += card.securityDepth;
    if (card.aiReadiness >= 75) aiNativeCount += 1;
    if (res.dmarcPolicy === 'p=reject') dmarcStrictCount += 1;
    if (card.securityDepth >= 75) securityHardenedCount += 1;
  }

  const n = valid.length;
  return {
    scannedCount: n,
    avgComposite: Math.round(sumComp / n),
    avgAiReadiness: Math.round(sumAi / n),
    avgEmailAuth: Math.round(sumAuth / n),
    avgSecurityDepth: Math.round(sumSec / n),
    aiNativeCount,
    dmarcStrictCount,
    securityHardenedCount,
  };
}
