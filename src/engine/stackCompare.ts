import type {
  Category,
  DisplacementAngle,
  DomainScanResult,
  GroupedSignal,
  SharedVendorComparison,
  StackComparison,
} from './types';
import { getDetectedVendors, getVendorExtensionStats } from './domainSignals';
import { CATEGORY_META, CATEGORY_ORDER } from './vendorCatalog';
import { computeMaturityScorecard } from './maturityScoring';
import { formatHumanUtcDate } from './outreachTemplates';
import { auditSpfRecord } from './spfAudit';

function getComparableVendors(result: DomainScanResult): GroupedSignal[] {
  // Excludes SPF/DMARC policies, own-brand tokens, and low-intent self-verification tokens
  return getDetectedVendors(result).filter(
    (s) => !s.isSelfVerification && s.category !== 'auth'
  );
}

function sortByCategoryAndName(list: GroupedSignal[]): GroupedSignal[] {
  return [...list].sort((a, b) => {
    const rankA = a.category === 'auth' ? 99 : CATEGORY_META[a.category].rank;
    const rankB = b.category === 'auth' ? 99 : CATEGORY_META[b.category].rank;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name);
  });
}

function buildDisplacementAngles(
  hostA: string,
  hostB: string,
  resultA: DomainScanResult,
  resultB: DomainScanResult,
  uniqueA: GroupedSignal[],
  uniqueB: GroupedSignal[],
  maturityA: ReturnType<typeof computeMaturityScorecard>,
  maturityB: ReturnType<typeof computeMaturityScorecard>,
  categoryBreakdown: Record<Category, { onlyA: number; shared: number; onlyB: number }>
): DisplacementAngle[] {
  const angles: DisplacementAngle[] = [];

  // 1. Email Auth / DMARC / SPF Gap
  const spfA = auditSpfRecord(resultA);
  const spfB = auditSpfRecord(resultB);
  const authDelta = maturityA.emailAuthScore - maturityB.emailAuthScore;
  if (
    Math.abs(authDelta) >= 10 ||
    resultA.dmarcPolicy !== resultB.dmarcPolicy ||
    spfA.status !== spfB.status
  ) {
    const leader = authDelta >= 0 ? hostA : hostB;
    const trailer = authDelta >= 0 ? hostB : hostA;
    const leaderRes = authDelta >= 0 ? resultA : resultB;
    const trailerRes = authDelta >= 0 ? resultB : resultA;
    const leaderMat = authDelta >= 0 ? maturityA : maturityB;
    const trailerMat = authDelta >= 0 ? maturityB : maturityA;
    const leaderSpf = authDelta >= 0 ? spfA : spfB;
    const trailerSpf = authDelta >= 0 ? spfB : spfA;

    angles.push({
      kind: 'auth-gap',
      headline: `${leader} leads email auth hardening (+${Math.abs(authDelta)} pts)`,
      evidence: `${leader}: ${leaderRes.dmarcPolicy ?? 'No DMARC'} (Grade ${leaderMat.emailAuthGrade}, SPF ${leaderSpf.lookupCount}/10 ${leaderSpf.status}) vs ${trailer}: ${trailerRes.dmarcPolicy ?? 'No DMARC'} (Grade ${trailerMat.emailAuthGrade}, SPF ${trailerSpf.lookupCount}/10 ${trailerSpf.status}).`,
      angle: `Lead security outreach on ${trailer} with domain spoofing enforcement and RFC 7208 SPF hygiene benchmarked against ${leader}.`,
    });
  }

  // 2. Enterprise Security Depth Gap
  const secDelta = maturityA.securityDepth - maturityB.securityDepth;
  if (Math.abs(secDelta) >= 15) {
    const leader = secDelta >= 0 ? hostA : hostB;
    const trailer = secDelta >= 0 ? hostB : hostA;
    const leaderOnlySec = (secDelta >= 0 ? uniqueA : uniqueB)
      .filter((s) => s.category === 'security')
      .map((s) => s.name);

    angles.push({
      kind: 'security-gap',
      headline: `${leader} carries a deeper verified security footprint (+${Math.abs(secDelta)} pts)`,
      evidence:
        leaderOnlySec.length > 0
          ? `${leader} publishes ${leaderOnlySec.join(', ')} not observed on ${trailer}.`
          : `${leader} scores ${Math.max(maturityA.securityDepth, maturityB.securityDepth)}/100 vs ${Math.min(maturityA.securityDepth, maturityB.securityDepth)}/100 on Security Depth.`,
      angle:
        leaderOnlySec.length > 0
          ? `Position enterprise IAM/CSPM governance on ${trailer} using peer maturity signals (${leaderOnlySec.slice(0, 3).join(', ')}).`
          : `Benchmark zero-trust and managed edge controls on ${trailer} against ${leader}.`,
    });
  }

  // 3. AI Readiness Gap
  const aiDelta = maturityA.aiReadiness - maturityB.aiReadiness;
  const aiOnlyA = uniqueA.filter((s) => s.category === 'ai').map((s) => s.name);
  const aiOnlyB = uniqueB.filter((s) => s.category === 'ai').map((s) => s.name);
  if (Math.abs(aiDelta) >= 10 || aiOnlyA.length > 0 || aiOnlyB.length > 0) {
    const leader = aiDelta >= 0 ? hostA : hostB;
    const trailer = aiDelta >= 0 ? hostB : hostA;
    const diffNames = [...aiOnlyA.map((n) => `${n} (${hostA})`), ...aiOnlyB.map((n) => `${n} (${hostB})`)];

    angles.push({
      kind: 'ai-gap',
      headline:
        aiDelta === 0
          ? `Distinct enterprise AI toolchains at parity (${maturityA.aiReadiness}/100)`
          : `${leader} leads AI Readiness (+${Math.abs(aiDelta)} pts)`,
      evidence:
        diffNames.length > 0
          ? `Differentiating AI platforms: ${diffNames.join(', ')}.`
          : `${leader} ${Math.max(maturityA.aiReadiness, maturityB.aiReadiness)}/100 vs ${trailer} ${Math.min(maturityA.aiReadiness, maturityB.aiReadiness)}/100.`,
      angle: `Tailor engineering/AI governance messaging to each account's observed LLM footprint rather than pitching generic AI adoption.`,
    });
  }

  // 4. Strongest Category Dominance Gap
  let topCat: Category | null = null;
  let topSpread = 0;
  for (const cat of CATEGORY_ORDER) {
    const spread = Math.abs(categoryBreakdown[cat].onlyA - categoryBreakdown[cat].onlyB);
    if (spread > topSpread) {
      topSpread = spread;
      topCat = cat;
    }
  }
  if (topCat && topSpread >= 2) {
    const catStats = categoryBreakdown[topCat];
    const leader = catStats.onlyA >= catStats.onlyB ? hostA : hostB;
    const trailer = catStats.onlyA >= catStats.onlyB ? hostB : hostA;
    const leaderUnique = (catStats.onlyA >= catStats.onlyB ? uniqueA : uniqueB)
      .filter((s) => s.category === topCat)
      .map((s) => s.name);

    angles.push({
      kind: 'category-gap',
      headline: `${leader} dominates ${CATEGORY_META[topCat].label} (+${topSpread} exclusive tools)`,
      evidence: `${leader} exclusively shows ${leaderUnique.slice(0, 4).join(', ')}${leaderUnique.length > 4 ? ` (+${leaderUnique.length - 4} more)` : ''}.`,
      angle: `Whitespace opportunity on ${trailer} for ${CATEGORY_META[topCat].shortLabel} tooling — or consolidation pitch on ${leader}.`,
    });
  }

  // 5. Core Infrastructure / Mail / Edge Divergence
  const edgeNames = ['AWS Route 53', 'Cloudflare', 'Fastly', 'Vercel'];
  const edgeA = uniqueA.filter((s) => edgeNames.includes(s.name)).map((s) => s.name);
  const edgeB = uniqueB.filter((s) => edgeNames.includes(s.name)).map((s) => s.name);
  if (edgeA.length > 0 || edgeB.length > 0) {
    angles.push({
      kind: 'infra-divergence',
      headline: 'Edge & DNS infrastructure divergence',
      evidence: `${hostA} exclusive edge: ${edgeA.length > 0 ? edgeA.join(', ') : 'none'} · ${hostB} exclusive edge: ${edgeB.length > 0 ? edgeB.join(', ') : 'none'}.`,
      angle: 'Align technical integration proofs (Terraform/Route 53 vs Cloudflare Workers/WAF) with each target’s authoritative edge stack.',
    });
  }

  if (angles.length === 0) {
    angles.push({
      kind: 'category-gap',
      headline: 'Highly aligned public DNS footprints',
      evidence: `${hostA} and ${hostB} share similar verified categories and email authentication posture.`,
      angle: 'Differentiate outreach via department-level usage depth and procurement timing rather than net-new category gaps.',
    });
  }

  return angles;
}

/**
 * Compare two scanned accounts side-by-side with Jaccard similarity,
 * category breakdown, maturity deltas, and deterministic displacement angles.
 */
export function compareAccounts(
  a: DomainScanResult,
  b: DomainScanResult
): StackComparison {
  const hostA = a.normalizedHost || a.host;
  const hostB = b.normalizedHost || b.host;

  const vendorsA = getComparableVendors(a);
  const vendorsB = getComparableVendors(b);
  const mapA = new Map(vendorsA.map((s) => [s.name, s]));
  const mapB = new Map(vendorsB.map((s) => [s.name, s]));

  const shared: SharedVendorComparison[] = [];
  const uniqueA: GroupedSignal[] = [];
  const uniqueB: GroupedSignal[] = [];

  for (const sigA of vendorsA) {
    const matchB = mapB.get(sigA.name);
    if (matchB && sigA.category !== 'auth') {
      shared.push({
        name: sigA.name,
        category: sigA.category,
        signalA: sigA,
        signalB: matchB,
      });
    } else {
      uniqueA.push(sigA);
    }
  }

  for (const sigB of vendorsB) {
    if (!mapA.has(sigB.name)) {
      uniqueB.push(sigB);
    }
  }

  shared.sort((x, y) => {
    const rankDiff = CATEGORY_META[x.category].rank - CATEGORY_META[y.category].rank;
    return rankDiff !== 0 ? rankDiff : x.name.localeCompare(y.name);
  });

  const sortedUniqueA = sortByCategoryAndName(uniqueA);
  const sortedUniqueB = sortByCategoryAndName(uniqueB);

  const unionCount = shared.length + sortedUniqueA.length + sortedUniqueB.length;
  const jaccardPct = unionCount === 0 ? 0 : Math.round((shared.length / unionCount) * 100);

  const categoryBreakdown: Record<Category, { onlyA: number; shared: number; onlyB: number }> = {
    ai: { onlyA: 0, shared: 0, onlyB: 0 },
    crm: { onlyA: 0, shared: 0, onlyB: 0 },
    security: { onlyA: 0, shared: 0, onlyB: 0 },
    cloud: { onlyA: 0, shared: 0, onlyB: 0 },
    workspace: { onlyA: 0, shared: 0, onlyB: 0 },
  };

  for (const s of sortedUniqueA) {
    if (s.category !== 'auth') categoryBreakdown[s.category].onlyA += 1;
  }
  for (const s of shared) {
    categoryBreakdown[s.category].shared += 1;
  }
  for (const s of sortedUniqueB) {
    if (s.category !== 'auth') categoryBreakdown[s.category].onlyB += 1;
  }

  const maturityA = computeMaturityScorecard(a);
  const maturityB = computeMaturityScorecard(b);
  const maturityDelta = {
    composite: maturityA.composite - maturityB.composite,
    aiReadiness: maturityA.aiReadiness - maturityB.aiReadiness,
    emailAuthScore: maturityA.emailAuthScore - maturityB.emailAuthScore,
    securityDepth: maturityA.securityDepth - maturityB.securityDepth,
  };

  const displacementAngles = buildDisplacementAngles(
    hostA,
    hostB,
    a,
    b,
    sortedUniqueA,
    sortedUniqueB,
    maturityA,
    maturityB,
    categoryBreakdown
  );

  const extA = getVendorExtensionStats(a);
  const extB = getVendorExtensionStats(b);
  const dateLabel = formatHumanUtcDate(a.checkedUtc || b.checkedUtc);
  const markdown = [
    `# Head-to-Head DNS Stack Comparison: ${hostA} vs ${hostB}`,
    ``,
    `- **Snapshot Date:** ${dateLabel}`,
    `- **Stack Similarity (Jaccard):** ${jaccardPct}% (${shared.length} shared / ${unionCount} combined vendors)`,
    `- **Extension Blind-Spot:** ${hostA} ${extA.blindSpotPct}% DNS-only vs ${hostB} ${extB.blindSpotPct}% DNS-only`,
    `- **Maturity Composite:** ${hostA} ${maturityA.composite}/100 vs ${hostB} ${maturityB.composite}/100`,
    `- **Email Auth Grade:** ${hostA} ${maturityA.emailAuthGrade} (${a.dmarcPolicy ?? 'None'}) vs ${hostB} ${maturityB.emailAuthGrade} (${b.dmarcPolicy ?? 'None'})`,
    ``,
    `| Pillar | ${hostA} | ${hostB} | Delta (A − B) |`,
    `| --- | ---: | ---: | ---: |`,
    `| AI Readiness | ${maturityA.aiReadiness} | ${maturityB.aiReadiness} | ${maturityDelta.aiReadiness >= 0 ? '+' : ''}${maturityDelta.aiReadiness} |`,
    `| Email Auth | ${maturityA.emailAuthScore} (${maturityA.emailAuthGrade}) | ${maturityB.emailAuthScore} (${maturityB.emailAuthGrade}) | ${maturityDelta.emailAuthScore >= 0 ? '+' : ''}${maturityDelta.emailAuthScore} |`,
    `| Security Depth | ${maturityA.securityDepth} | ${maturityB.securityDepth} | ${maturityDelta.securityDepth >= 0 ? '+' : ''}${maturityDelta.securityDepth} |`,
    ``,
    `## Only on ${hostA} (${sortedUniqueA.length})`,
    sortedUniqueA.length > 0 ? sortedUniqueA.map((s) => `- ${s.name} (${CATEGORY_META[s.category as Category].shortLabel})`).join('\n') : '- None',
    ``,
    `## Shared Stack (${shared.length})`,
    shared.length > 0 ? shared.map((s) => `- ${s.name} (${CATEGORY_META[s.category].shortLabel})`).join('\n') : '- None',
    ``,
    `## Only on ${hostB} (${sortedUniqueB.length})`,
    sortedUniqueB.length > 0 ? sortedUniqueB.map((s) => `- ${s.name} (${CATEGORY_META[s.category as Category].shortLabel})`).join('\n') : '- None',
    ``,
    `## Competitive Displacement Angles`,
    ...displacementAngles.map((d) => `- **${d.headline}:** ${d.evidence} *Action:* ${d.angle}`),
  ].join('\n');

  return {
    hostA,
    hostB,
    resultA: a,
    resultB: b,
    maturityA,
    maturityB,
    shared,
    uniqueA: sortedUniqueA,
    uniqueB: sortedUniqueB,
    jaccardPct,
    categoryBreakdown,
    maturityDelta,
    displacementAngles,
    markdown,
  };
}

/**
 * Picks the two scanned accounts with the highest meaningful stack divergence
 * as the smart default pair for Compare A vs B.
 */
export function pickDefaultComparePair(
  results: DomainScanResult[]
): [DomainScanResult, DomainScanResult] | null {
  const candidates = results.filter(
    (r) => r.status === 'Match' || r.status === 'Partial match'
  );
  if (candidates.length < 2) {
    return results.length >= 2 ? [results[0], results[1]] : null;
  }

  let bestPair: [DomainScanResult, DomainScanResult] = [candidates[0], candidates[1]];
  let bestScore = -1;

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const cmp = compareAccounts(candidates[i], candidates[j]);
      const divergence =
        cmp.uniqueA.length +
        cmp.uniqueB.length +
        Math.abs(cmp.maturityDelta.securityDepth) * 0.12 +
        Math.abs(cmp.maturityDelta.emailAuthScore) * 0.1;
      if (divergence > bestScore) {
        bestScore = divergence;
        bestPair = [candidates[i], candidates[j]];
      }
    }
  }

  return bestPair;
}
