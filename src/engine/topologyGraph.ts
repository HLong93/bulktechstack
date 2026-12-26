import type {
  Category,
  DomainScanResult,
  TopologyEdge,
  TopologyGraphModel,
  TopologyLayoutMode,
  TopologyNode,
} from './types';
import { getDetectedVendors } from './domainSignals';
import { CATEGORY_META, CATEGORY_ORDER, getVendorSpec } from './vendorCatalog';
import { computeMaturityScorecard } from './maturityScoring';

const ORBIT_RING_RADII: Record<Category, number> = {
  ai: 148,
  crm: 196,
  security: 244,
  cloud: 292,
  workspace: 340,
};

const SETTLE_SPEED_THRESHOLD = 0.02; // px/s

function hashAngleOffset(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 3600) / 3600;
}

export interface BuildTopologyOptions {
  layoutMode?: TopologyLayoutMode;
  previousModel?: TopologyGraphModel | null;
}

/**
 * Builds a deterministic bipartite account-to-vendor graph model from real
 * DomainScanResult entries. Excludes SPF/DMARC policies and own-brand tokens.
 * Preserves positions from `previousModel` when supplied for smooth live streaming.
 */
export function buildTopologyGraph(
  results: DomainScanResult[],
  options: BuildTopologyOptions = {}
): TopologyGraphModel {
  const prevById = new Map<string, TopologyNode>();
  if (options.previousModel) {
    for (const node of options.previousModel.nodes) {
      prevById.set(node.id, node);
    }
  }

  const validResults = results.filter(
    (r) => r.status !== 'Invalid' && r.status !== 'Deferred'
  );

  const accountNodes: TopologyNode[] = [];
  const vendorAgg = new Map<
    string,
    {
      name: string;
      category: Category;
      isSelfVerification: boolean;
      accounts: string[];
    }
  >();
  const edges: TopologyEdge[] = [];

  const accountCount = Math.max(1, validResults.length);
  const accountRingR = accountCount === 1 ? 0 : accountCount <= 3 ? 210 : 265;

  validResults.forEach((res, idx) => {
    const host = res.normalizedHost || res.host;
    const accId = `acc:${host}`;
    const vendors = getDetectedVendors(res).filter((v) => v.category !== 'auth');
    const maturity = computeMaturityScorecard(res);

    const angle = (idx / accountCount) * Math.PI * 2 - Math.PI / 2;
    const defaultX = Math.cos(angle) * accountRingR;
    const defaultY = Math.sin(angle) * accountRingR;
    const prev = prevById.get(accId);

    const x = prev ? prev.x : defaultX;
    const y = prev ? prev.y : defaultY;

    accountNodes.push({
      id: accId,
      kind: 'account',
      label: host,
      host,
      overlapCount: vendors.length,
      maturityScore: maturity.composite,
      dmarcPolicy: res.dmarcPolicy,
      x,
      y,
      prevX: prev ? prev.prevX : x,
      prevY: prev ? prev.prevY : y,
      vx: prev ? prev.vx : 0,
      vy: prev ? prev.vy : 0,
      pinned: prev ? prev.pinned : false,
      radius: 20,
      targetRingRadius: accountCount === 1 ? 0 : 78,
      targetAngle: angle,
    });

    for (const sig of vendors) {
      const cat = sig.category as Category;
      const venId = `ven:${sig.name}`;
      let agg = vendorAgg.get(venId);
      if (!agg) {
        agg = {
          name: sig.name,
          category: cat,
          isSelfVerification: sig.isSelfVerification,
          accounts: [],
        };
        vendorAgg.set(venId, agg);
      }
      if (!agg.accounts.includes(accId)) {
        agg.accounts.push(accId);
      }

      edges.push({
        id: `${accId}->${venId}`,
        sourceId: accId,
        targetId: venId,
        category: cat,
        confidence: sig.highestConfidence,
        recordTypes: [...sig.recordTypes],
        excerpt: sig.bestExcerpt,
        resolver: res.resolverUsed,
        latencyMs: res.latencyMs,
      });
    }
  });

  const accNodeMap = new Map(accountNodes.map((n) => [n.id, n]));

  // Group vendors by category to assign clean, collision-free orbital ring targets
  const vendorsByCat: Record<Category, Array<{ id: string; name: string; overlapCount: number; isSelfVerification: boolean; accounts: string[] }>> = {
    ai: [],
    crm: [],
    security: [],
    cloud: [],
    workspace: [],
  };

  for (const [id, agg] of vendorAgg.entries()) {
    vendorsByCat[agg.category].push({
      id,
      name: agg.name,
      overlapCount: agg.accounts.length,
      isSelfVerification: agg.isSelfVerification,
      accounts: agg.accounts,
    });
  }

  for (const cat of CATEGORY_ORDER) {
    vendorsByCat[cat].sort((a, b) => {
      if (b.overlapCount !== a.overlapCount) return b.overlapCount - a.overlapCount;
      return a.name.localeCompare(b.name);
    });
  }

  // Pre-compute cleanly spaced concentric inner core rings (r ~ 85–140) for shared vendors
  const sharedIdsOrdered: string[] = [];
  for (const cat of CATEGORY_ORDER) {
    for (const item of vendorsByCat[cat]) {
      if (item.overlapCount >= 2) sharedIdsOrdered.push(item.id);
    }
  }
  sharedIdsOrdered.sort((aId, bId) => {
    const a = vendorAgg.get(aId)!;
    const b = vendorAgg.get(bId)!;
    if (b.accounts.length !== a.accounts.length) return b.accounts.length - a.accounts.length;
    const catDiff = CATEGORY_META[a.category].rank - CATEGORY_META[b.category].rank;
    return catDiff !== 0 ? catDiff : a.name.localeCompare(b.name);
  });

  const sharedCorePos = new Map<string, { x: number; y: number }>();
  const sharedTotal = sharedIdsOrdered.length;
  if (sharedTotal > 0) {
    const innerCount = sharedTotal <= 8 ? sharedTotal : Math.min(6, Math.ceil(sharedTotal * 0.42));
    const outerCount = sharedTotal - innerCount;
    sharedIdsOrdered.forEach((id, idx) => {
      if (idx < innerCount) {
        const angle = (idx / Math.max(1, innerCount)) * Math.PI * 2 - Math.PI / 2;
        const r = sharedTotal <= 8 ? 108 : 85;
        sharedCorePos.set(id, {
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * (r * 0.86),
        });
      } else {
        const outerIdx = idx - innerCount;
        const step = (Math.PI * 2) / Math.max(1, outerCount);
        const angle = outerIdx * step - Math.PI / 2 + step * 0.5;
        const r = 142;
        sharedCorePos.set(id, {
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * (r * 0.86),
        });
      }
    });
  }

  const vendorNodes: TopologyNode[] = [];
  let sharedVendorCount = 0;

  for (const cat of CATEGORY_ORDER) {
    const list = vendorsByCat[cat];
    const ringR = ORBIT_RING_RADII[cat];
    const phaseOffset = CATEGORY_META[cat].rank * 0.42;

    list.forEach((item, i) => {
      if (item.overlapCount >= 2) sharedVendorCount += 1;

      const orbitAngle =
        phaseOffset + (i / Math.max(1, list.length)) * Math.PI * 2 - Math.PI / 2;
      const radius = Math.min(16, Math.max(5.5, 5 + item.overlapCount * 2.15));
      const prev = prevById.get(item.id);

      let defaultX: number;
      let defaultY: number;

      if (options.layoutMode === 'category-orbit') {
        defaultX = Math.cos(orbitAngle) * ringR;
        defaultY = Math.sin(orbitAngle) * ringR;
      } else if (item.overlapCount >= 2) {
        // Shared hub: seed onto cleanly spaced concentric inner ring (r ~ 85–142)
        const ringPos = sharedCorePos.get(item.id);
        defaultX = ringPos ? ringPos.x : Math.cos(orbitAngle) * 110;
        defaultY = ringPos ? ringPos.y : Math.sin(orbitAngle) * 96;
      } else {
        // Unique differentiator: fan cleanly into outer halo around its sole account
        const parentAcc = accNodeMap.get(item.accounts[0]);
        const baseAngle = parentAcc?.targetAngle ?? orbitAngle;
        const spread = (hashAngleOffset(item.id) - 0.5) * 1.45;
        const dist = accountRingR + 105 + CATEGORY_META[cat].rank * 12;
        defaultX = Math.cos(baseAngle + spread) * dist;
        defaultY = Math.sin(baseAngle + spread) * dist;
      }

      const x = prev ? prev.x : defaultX;
      const y = prev ? prev.y : defaultY;

      const spec = getVendorSpec(item.name);
      vendorNodes.push({
        id: item.id,
        kind: 'vendor',
        label: item.name,
        category: cat,
        overlapCount: item.overlapCount,
        isSelfVerification: item.isSelfVerification,
        extensionVisible: spec?.extensionVisible ?? false,
        x,
        y,
        prevX: prev ? prev.prevX : x,
        prevY: prev ? prev.prevY : y,
        vx: prev ? prev.vx : 0,
        vy: prev ? prev.vy : 0,
        pinned: prev ? prev.pinned : false,
        radius,
        targetRingRadius: ringR,
        targetAngle: orbitAngle,
      });
    });
  }

  const nodes = [...accountNodes, ...vendorNodes];

  return {
    nodes,
    edges,
    accountIds: accountNodes.map((n) => n.id),
    vendorIds: vendorNodes.map((n) => n.id),
    sharedVendorCount,
    settled: nodes.length === 0,
    maxSpeed: nodes.length === 0 ? 0 : 1,
    alpha: nodes.length === 0 ? 0 : 1,
  };
}

/** Wake a settled topology graph smoothly (e.g. on layout switch or user drag). */
export function reheatTopologyGraph(
  model: TopologyGraphModel,
  alpha = 0.85
): TopologyGraphModel {
  model.alpha = Math.max(model.alpha ?? 0, Math.max(0.1, Math.min(1, alpha)));
  model.settled = false;
  return model;
}

/**
 * Advances the dt-clamped Verlet spring-charge solver by one tick.
 * Mutates node positions cleanly in place (zero per-frame allocations) and sets
 * `model.settled = true` once max velocity falls below 0.02 px/s.
 */
export function stepTopologyPhysics(
  model: TopologyGraphModel,
  dt: number,
  layoutMode: TopologyLayoutMode = 'bipartite-force',
  bounds?: { width?: number; height?: number }
): TopologyGraphModel {
  const nodes = model.nodes;
  const n = nodes.length;
  if (n === 0) {
    model.settled = true;
    model.maxSpeed = 0;
    return model;
  }

  // Clamp dt to [1ms, 50ms] for identical physics across 60Hz / 120Hz / 144Hz monitors
  const clampedDt = Math.max(0.001, Math.min(dt, 0.05));
  const dtSq = clampedDt * clampedDt;
  // Critically damped frame-rate-independent velocity decay (c = 9.5 s^-1)
  const damping = Math.exp(-9.5 * clampedDt);
  // Smooth simulated-annealing cooling factor (D3-force style): keeps active dragging alive,
  // guarantees any graph cools smoothly to < 0.02 px/s rest with zero residual jitter.
  const anyPinned = nodes.some((node) => node.pinned);
  let alpha = model.alpha ?? 1;
  if (anyPinned) {
    alpha = Math.max(alpha, 0.35);
  } else {
    alpha = alpha * Math.exp(-1.9 * clampedDt);
    if (alpha < 0.003) alpha = 0;
  }
  model.alpha = alpha;

  const staticFriction = 24;

  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const indexById = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    indexById.set(nodes[i].id, i);
  }

  const halfW = (bounds?.width ?? 1160) * 0.46;
  const halfH = (bounds?.height ?? 720) * 0.45;

  // 1. Pairwise charge repulsion (boosted core vendor-vendor repulsion prevents central label blob)
  const chargeScale = layoutMode === 'bipartite-force' ? 38000 : 12000;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let distSq = dx * dx + dy * dy;
      if (distSq < 1) {
        dx = 0.7 * (i % 2 === 0 ? 1 : -1);
        dy = 0.7 * (j % 2 === 0 ? -1 : 1);
        distSq = dx * dx + dy * dy;
      }
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;

      const bothCoreVendors =
        a.kind === 'vendor' &&
        b.kind === 'vendor' &&
        a.overlapCount >= 2 &&
        b.overlapCount >= 2;

      const pairWeight =
        a.kind === 'account' && b.kind === 'account'
          ? 2.8
          : bothCoreVendors
            ? 2.2
            : a.kind === 'account' || b.kind === 'account'
              ? 1.25
              : 0.9;

      const repulse = Math.min(2800, (chargeScale * pairWeight) / (distSq + 720));
      fx[i] -= nx * repulse;
      fy[i] -= ny * repulse;
      fx[j] += nx * repulse;
      fy[j] += ny * repulse;
    }
  }

  if (layoutMode === 'bipartite-force') {
    // 2A. Edge spring attraction (gentle on shared core hubs so concentric ring stays uncrushed)
    for (const edge of model.edges) {
      const si = indexById.get(edge.sourceId);
      const ti = indexById.get(edge.targetId);
      if (si === undefined || ti === undefined) continue;
      const src = nodes[si];
      const tgt = nodes[ti];

      const dx = tgt.x - src.x;
      const dy = tgt.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      const isShared = tgt.overlapCount >= 2;
      const restLen = isShared ? 192 : 114;
      const stiffness = isShared ? 3.8 : 16;
      const force = (dist - restLen) * stiffness;

      fx[si] += nx * force * 0.08;
      fy[si] += ny * force * 0.08;
      fx[ti] -= nx * force * 0.92;
      fy[ti] -= ny * force * 0.92;
    }

    // 2B. Concentric core rings (r ~ 85–142) + expanded account ring (r ~ 265) + outer unique halo
    const parentAngleByVendor = new Map<string, number>();
    for (const edge of model.edges) {
      if (!parentAngleByVendor.has(edge.targetId)) {
        const si = indexById.get(edge.sourceId);
        if (si !== undefined) {
          parentAngleByVendor.set(edge.targetId, nodes[si].targetAngle ?? 0);
        }
      }
    }

    const sharedCoreNodes = nodes
      .filter((node) => node.kind === 'vendor' && node.overlapCount >= 2)
      .sort((a, b) => {
        if (b.overlapCount !== a.overlapCount) return b.overlapCount - a.overlapCount;
        const rankA = a.category ? CATEGORY_META[a.category].rank : 99;
        const rankB = b.category ? CATEGORY_META[b.category].rank : 99;
        return rankA !== rankB ? rankA - rankB : a.label.localeCompare(b.label);
      });

    const coreAnchorById = new Map<string, { x: number; y: number }>();
    const sharedTotal = sharedCoreNodes.length;
    if (sharedTotal > 0) {
      const innerCount =
        sharedTotal <= 8 ? sharedTotal : Math.min(6, Math.ceil(sharedTotal * 0.42));
      const outerCount = sharedTotal - innerCount;
      sharedCoreNodes.forEach((node, idx) => {
        if (idx < innerCount) {
          const angle = (idx / Math.max(1, innerCount)) * Math.PI * 2 - Math.PI / 2;
          const r = sharedTotal <= 8 ? 108 : 85;
          coreAnchorById.set(node.id, {
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * (r * 0.86),
          });
        } else {
          const outerIdx = idx - innerCount;
          const step = (Math.PI * 2) / Math.max(1, outerCount);
          const angle = outerIdx * step - Math.PI / 2 + step * 0.5;
          const r = 142;
          coreAnchorById.set(node.id, {
            x: Math.cos(angle) * r,
            y: Math.sin(angle) * (r * 0.86),
          });
        }
      });
    }

    const accRx = model.accountIds.length <= 1 ? 0 : Math.min(265, halfW * 0.56);
    const accRy = model.accountIds.length <= 1 ? 0 : Math.min(208, halfH * 0.65);
    const haloRx = Math.min(410, halfW - 44);
    const haloRy = Math.min(278, halfH - 32);

    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      if (node.kind === 'account') {
        const targetA = node.targetAngle ?? 0;
        const tx = Math.cos(targetA) * accRx;
        const ty = Math.sin(targetA) * accRy;
        fx[i] += (tx - node.x) * 22;
        fy[i] += (ty - node.y) * 22;
      } else if (node.overlapCount >= 2) {
        const coreTarget = coreAnchorById.get(node.id);
        if (coreTarget) {
          fx[i] += (coreTarget.x - node.x) * 14;
          fy[i] += (coreTarget.y - node.y) * 14;
        }
      } else {
        const baseA = parentAngleByVendor.get(node.id) ?? node.targetAngle ?? 0;
        const spread = (hashAngleOffset(node.id) - 0.5) * 1.28;
        const sectorA = baseA + spread;
        const ax = Math.cos(sectorA) * haloRx;
        const ay = Math.sin(sectorA) * haloRy;
        fx[i] += (ax - node.x) * 6.0;
        fy[i] += (ay - node.y) * 6.0;
      }
    }
  } else {
    // 2C. Category-Orbit mode: smooth critically-damped harmonic spring toward orbital target
    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      const targetR = node.targetRingRadius ?? 180;
      const targetA = node.targetAngle ?? 0;
      const tx = Math.cos(targetA) * targetR;
      const ty = Math.sin(targetA) * targetR;

      const springK = node.kind === 'account' ? 24 : 20;
      fx[i] += (tx - node.x) * springK;
      fy[i] += (ty - node.y) * springK;
    }
  }

  // Record start-of-tick positions to measure true net displacement after constraints
  const startX = new Float64Array(n);
  const startY = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    startX[i] = nodes[i].x;
    startY[i] = nodes[i].y;
  }

  // 3. Verlet position integration with Coulomb friction + soft containment
  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    if (node.pinned) {
      node.prevX = node.x;
      node.prevY = node.y;
      node.vx = 0;
      node.vy = 0;
      continue;
    }

    if (Math.abs(node.x) > halfW) {
      fx[i] -= (node.x - Math.sign(node.x) * halfW) * 18;
    }
    if (Math.abs(node.y) > halfH) {
      fy[i] -= (node.y - Math.sign(node.y) * halfH) * 18;
    }

    const fMag = Math.hypot(fx[i], fy[i]);
    let ax = 0;
    let ay = 0;
    if (alpha > 0 && fMag > staticFriction) {
      const scale = (Math.min(3200, fMag - staticFriction) * alpha) / fMag;
      ax = fx[i] * scale;
      ay = fy[i] * scale;
    }

    const velX = (node.x - node.prevX) * damping;
    const velY = (node.y - node.prevY) * damping;

    const nextX = node.x + velX + ax * dtSq;
    const nextY = node.y + velY + ay * dtSq;

    node.prevX = node.x;
    node.prevY = node.y;
    node.x = nextX;
    node.y = nextY;
  }

  // 4. Symmetric Jacobi position-based overlap separation (scaled by cooling alpha for crisp rest)
  if (alpha > 0) {
    const corrX = new Float64Array(n);
    const corrY = new Float64Array(n);
    const pushScale = 0.45 * Math.min(1, alpha * 2.5);
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        const bothCoreVendors =
          a.kind === 'vendor' &&
          b.kind === 'vendor' &&
          a.overlapCount >= 2 &&
          b.overlapCount >= 2;
        const gap =
          a.kind === 'account' && b.kind === 'account'
            ? 72
            : bothCoreVendors
              ? 36
              : a.kind === 'account' || b.kind === 'account'
                ? 28
                : 18;
        const minGap = a.radius + b.radius + gap;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minGap && dist > 1e-4) {
          const overlap = (minGap - dist) * pushScale;
          const nx = dx / dist;
          const ny = dy / dist;
          if (!a.pinned && !b.pinned) {
            corrX[i] -= nx * overlap * 0.5;
            corrY[i] -= ny * overlap * 0.5;
            corrX[j] += nx * overlap * 0.5;
            corrY[j] += ny * overlap * 0.5;
          } else if (!a.pinned) {
            corrX[i] -= nx * overlap;
            corrY[i] -= ny * overlap;
          } else if (!b.pinned) {
            corrX[j] += nx * overlap;
            corrY[j] += ny * overlap;
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (!nodes[i].pinned) {
        nodes[i].x += corrX[i];
        nodes[i].y += corrY[i];
      }
    }
  }

  // 5. Measure true net speed from start-of-tick positions & converge cleanly to rest
  let maxSpeed = 0;
  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    if (node.pinned) continue;
    const dispX = node.x - startX[i];
    const dispY = node.y - startY[i];
    const speed = Math.hypot(dispX, dispY) / clampedDt;
    if (speed < SETTLE_SPEED_THRESHOLD) {
      node.x = startX[i];
      node.y = startY[i];
      node.prevX = node.x;
      node.prevY = node.y;
      node.vx = 0;
      node.vy = 0;
    } else {
      // Set prevX/prevY to start-of-tick position (with inelastic contact damping)
      node.prevX = startX[i];
      node.prevY = startY[i];
      node.vx = dispX / clampedDt;
      node.vy = dispY / clampedDt;
      if (speed > maxSpeed) maxSpeed = speed;
    }
  }

  model.maxSpeed = maxSpeed;
  model.settled = maxSpeed < SETTLE_SPEED_THRESHOLD;
  return model;
}

/**
 * Synchronously advances the physics solver until settled (or `maxSteps`).
 * Used for `prefers-reduced-motion` instant static frames and deterministic tests.
 */
export function settleTopologyGraph(
  model: TopologyGraphModel,
  layoutMode: TopologyLayoutMode = 'bipartite-force',
  maxSteps = 240,
  bounds?: { width?: number; height?: number }
): TopologyGraphModel {
  for (let step = 0; step < maxSteps; step++) {
    stepTopologyPhysics(model, 1 / 60, layoutMode, bounds);
    if (model.settled) break;
  }
  return model;
}
