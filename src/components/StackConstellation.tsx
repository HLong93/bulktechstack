import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Radio, Terminal } from 'lucide-react';
import type {
  Category,
  DnsRecordType,
  DomainScanResult,
  ResolverEndpoint,
  SignalConfidence,
  ThemeMode,
} from '../engine/types';
import { CATEGORY_META, CATEGORY_ORDER, getVendorSpec } from '../engine/vendorCatalog';
import { getDetectedVendors } from '../engine/domainSignals';

export interface StackConstellationProps {
  /** Live scanned domain results. When empty or undefined, plots the illustrative 4-account B2B constellation. */
  scanResults?: DomainScanResult[];
  /** Activates the precision radar sweep arm while live DoH lookups are running. */
  isScanning?: boolean;
  /** Optional host currently being queried during an active scan. */
  activeHost?: string;
  /** Current visual theme ('obsidian' | 'daylight'). */
  theme?: ThemeMode;
  /** Optional handler invoked when the user clicks to inspect a live host from the wire terminal. */
  onSelectHost?: (host: string) => void;
  /** Optional handler invoked when a category ring chip is toggled. */
  onSelectCategory?: (category: Category | null) => void;
}

interface SatelliteNode {
  id: string;
  name: string;
  category: Category;
  host: string;
  matchedHosts: string[];
  recordType: DnsRecordType;
  excerpt: string;
  confidence: SignalConfidence;
  latencyMs: number;
  resolver: ResolverEndpoint;
  angleDeg: number;
  ringRadius: number;
  x: number;
  y: number;
  labelSide: 'left' | 'right';
  showStaticLabel: boolean;
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const CX = 280;
const CY = 280;
const NW_AXIS_DEG = -135;
const NW_KEEPOUT_HALF_DEG = 22;

const RING_RADII: Record<Category, number> = {
  ai: 82,
  crm: 120,
  security: 158,
  cloud: 196,
  workspace: 234,
};

const RING_STROKE_OBSIDIAN: Record<Category, string> = {
  ai: '#818CF8',
  crm: '#FBBF24',
  security: '#10B981',
  cloud: '#38BDF8',
  workspace: '#94A3B8',
};

const RING_STROKE_DAYLIGHT: Record<Category, string> = {
  ai: '#4F46E5',
  crm: '#D97706',
  security: '#057A55',
  cloud: '#0284C7',
  workspace: '#64748B',
};

// Staggered by >= 36deg across neighboring rings so adjacent satellites stay well separated
const RING_START_ANGLE: Record<Category, number> = {
  ai: -38,
  crm: 118,
  security: 24,
  cloud: -70,
  workspace: 156,
};

interface IdleSeed {
  name: string;
  category: Category;
  host: string;
  recordType: DnsRecordType;
  excerpt: string;
  confidence: SignalConfidence;
  latencyMs: number;
  resolver: ResolverEndpoint;
  angleDeg: number;
}

// Carefully positioned outside the -135deg NW ring-label axis and within the 560x560 viewBox
const IDLE_SATELLITES: readonly IdleSeed[] = [
  {
    name: 'Anthropic',
    category: 'ai',
    host: 'linear.app',
    recordType: 'TXT',
    excerpt: 'anthropic-domain-verification-9x2k84f1...',
    confidence: 'high',
    latencyMs: 24,
    resolver: 'dns.google',
    angleDeg: -38,
  },
  {
    name: 'OpenAI',
    category: 'ai',
    host: 'stripe.com',
    recordType: 'TXT',
    excerpt: 'openai-domain-verification=dv-48a9c1e...',
    confidence: 'high',
    latencyMs: 29,
    resolver: 'dns.google',
    angleDeg: 74,
  },
  {
    name: 'Cursor',
    category: 'ai',
    host: 'vercel.com',
    recordType: 'TXT',
    excerpt: 'cursor-domain-verification=cr-71b2e9...',
    confidence: 'high',
    latencyMs: 22,
    resolver: 'cloudflare-dns.com',
    angleDeg: 176,
  },
  {
    name: 'HubSpot',
    category: 'crm',
    host: 'figma.com',
    recordType: 'TXT',
    excerpt: 'hs-domain-verification-19402841...',
    confidence: 'high',
    latencyMs: 31,
    resolver: 'dns.google',
    angleDeg: 122,
  },
  {
    name: 'Okta',
    category: 'security',
    host: 'stripe.com',
    recordType: 'TXT',
    excerpt: 'okta-verification=ok-9831a7f2...',
    confidence: 'high',
    latencyMs: 28,
    resolver: 'dns.google',
    angleDeg: 12,
  },
  {
    name: 'Cloudflare',
    category: 'cloud',
    host: 'vercel.com',
    recordType: 'NS',
    excerpt: 'ns.cloudflare.com · authoritative edge DNS',
    confidence: 'medium',
    latencyMs: 19,
    resolver: 'cloudflare-dns.com',
    angleDeg: 158,
  },
  {
    name: 'Datadog',
    category: 'cloud',
    host: 'linear.app',
    recordType: 'TXT',
    excerpt: 'datadog-domain-verification=dd-52f9a...',
    confidence: 'high',
    latencyMs: 26,
    resolver: 'dns.google',
    angleDeg: -68,
  },
  {
    name: 'Google Workspace',
    category: 'workspace',
    host: 'figma.com',
    recordType: 'MX',
    excerpt: '1 aspmx.l.google.com · corporate mail suite',
    confidence: 'high',
    latencyMs: 21,
    resolver: 'dns.google',
    angleDeg: 50,
  },
];

function normalizeDeg(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

function avoidAxisKeepout(deg: number): number {
  const norm = normalizeDeg(deg);
  const delta = normalizeDeg(norm - NW_AXIS_DEG);
  if (Math.abs(delta) < NW_KEEPOUT_HALF_DEG) {
    return delta >= 0 ? NW_AXIS_DEG + NW_KEEPOUT_HALF_DEG + 3 : NW_AXIS_DEG - NW_KEEPOUT_HALF_DEG - 3;
  }
  return norm;
}

function polarToCartesian(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CX + Math.cos(rad) * radius,
    y: CY + Math.sin(rad) * radius,
  };
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function computeLabelRect(x: number, y: number, name: string, side: 'left' | 'right'): Rect {
  const estWidth = Math.max(46, name.length * 6.5 + 14);
  const halfH = 9.5;
  if (side === 'right') {
    return {
      x1: x + 10,
      y1: y - halfH,
      x2: x + 10 + estWidth,
      y2: y + halfH,
    };
  }
  return {
    x1: x - 10 - estWidth,
    y1: y - halfH,
    x2: x - 10,
    y2: y + halfH,
  };
}

function isRectInsideViewBox(r: Rect): boolean {
  return r.x1 >= 8 && r.x2 <= 552 && r.y1 >= 18 && r.y2 <= 544;
}

function buildDohUrl(resolver: ResolverEndpoint, host: string, recordType: DnsRecordType): string {
  const endpoint =
    resolver === 'cloudflare-dns.com' ? 'cloudflare-dns.com/dns-query' : 'dns.google/resolve';
  if (recordType === '_dmarc TXT') {
    return `GET ${endpoint}?name=_dmarc.${host}&type=TXT`;
  }
  return `GET ${endpoint}?name=${host}&type=${recordType}`;
}

function truncateExcerpt(raw: string, maxLen = 72): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function StackConstellation({
  scanResults,
  isScanning = false,
  activeHost,
  theme = 'obsidian',
  onSelectHost,
  onSelectCategory,
}: StackConstellationProps) {
  const isLive = Boolean(scanResults && scanResults.length > 0);
  const ringColors = theme === 'daylight' ? RING_STROKE_DAYLIGHT : RING_STROKE_OBSIDIAN;

  const { nodes, ringCounts, totalUniqueVendors, accountCount } = useMemo(() => {
    const counts: Record<Category, number> = {
      ai: 0,
      crm: 0,
      security: 0,
      cloud: 0,
      workspace: 0,
    };

    if (!scanResults || scanResults.length === 0) {
      const idleNodes: SatelliteNode[] = IDLE_SATELLITES.map((seed) => {
        counts[seed.category] += 1;
        const r = RING_RADII[seed.category];
        const pt = polarToCartesian(r, seed.angleDeg);
        return {
          id: `idle-${seed.name.toLowerCase().replace(/\s+/g, '-')}`,
          name: seed.name,
          category: seed.category,
          host: seed.host,
          matchedHosts: [seed.host],
          recordType: seed.recordType,
          excerpt: seed.excerpt,
          confidence: seed.confidence,
          latencyMs: seed.latencyMs,
          resolver: seed.resolver,
          angleDeg: seed.angleDeg,
          ringRadius: r,
          x: pt.x,
          y: pt.y,
          labelSide: pt.x >= CX ? 'right' : 'left',
          showStaticLabel: true,
        };
      });

      return {
        nodes: idleNodes,
        ringCounts: counts,
        totalUniqueVendors: idleNodes.length,
        accountCount: 4,
      };
    }

    // Aggregate real detected vendors across all live scan results using canonical getDetectedVendors()
    interface AggVendor {
      name: string;
      category: Category;
      host: string;
      matchedHosts: string[];
      recordType: DnsRecordType;
      excerpt: string;
      confidence: SignalConfidence;
      latencyMs: number;
      resolver: ResolverEndpoint;
      isSelfVerification: boolean;
    }

    const confRank: Record<SignalConfidence, number> = { high: 3, medium: 2, low: 1 };
    const vendorMap = new Map<string, AggVendor>();

    for (const res of scanResults) {
      const host = res.normalizedHost || res.host;
      for (const sig of getDetectedVendors(res)) {
        if (sig.category === 'auth') continue;
        const existing = vendorMap.get(sig.name);
        if (!existing) {
          vendorMap.set(sig.name, {
            name: sig.name,
            category: sig.category,
            host,
            matchedHosts: [host],
            recordType: sig.recordTypes[0] ?? 'TXT',
            excerpt: sig.bestExcerpt,
            confidence: sig.highestConfidence,
            latencyMs: res.latencyMs,
            resolver: res.resolverUsed,
            isSelfVerification: sig.isSelfVerification,
          });
        } else {
          if (!existing.matchedHosts.includes(host)) {
            existing.matchedHosts.push(host);
          }
          if (confRank[sig.highestConfidence] > confRank[existing.confidence]) {
            existing.confidence = sig.highestConfidence;
            existing.host = host;
            existing.recordType = sig.recordTypes[0] ?? existing.recordType;
            existing.excerpt = sig.bestExcerpt;
            existing.latencyMs = res.latencyMs;
            existing.resolver = res.resolverUsed;
          }
        }
      }
    }

    const byCategory: Record<Category, AggVendor[]> = {
      ai: [],
      crm: [],
      security: [],
      cloud: [],
      workspace: [],
    };

    for (const v of vendorMap.values()) {
      byCategory[v.category].push(v);
      counts[v.category] += 1;
    }

    const liveNodes: SatelliteNode[] = [];
    const totalVendors = vendorMap.size;

    for (const cat of CATEGORY_ORDER) {
      const list = byCategory[cat].sort((a, b) => {
        if (a.isSelfVerification !== b.isSelfVerification) {
          return a.isSelfVerification ? 1 : -1;
        }
        if (b.matchedHosts.length !== a.matchedHosts.length) {
          return b.matchedHosts.length - a.matchedHosts.length;
        }
        return confRank[b.confidence] - confRank[a.confidence];
      });
      const plotted = list.slice(0, 6);
      const r = RING_RADII[cat];
      const baseAngle = RING_START_ANGLE[cat];
      const step = plotted.length > 0 ? 360 / plotted.length : 0;

      plotted.forEach((v, idx) => {
        const angleDeg = avoidAxisKeepout(baseAngle + idx * step);
        const pt = polarToCartesian(r, angleDeg);
        liveNodes.push({
          id: `live-${cat}-${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: v.name,
          category: cat,
          host: v.host,
          matchedHosts: v.matchedHosts,
          recordType: v.recordType,
          excerpt: v.excerpt,
          confidence: v.confidence,
          latencyMs: v.latencyMs,
          resolver: v.resolver,
          angleDeg,
          ringRadius: r,
          x: pt.x,
          y: pt.y,
          labelSide: pt.x >= CX ? 'right' : 'left',
          showStaticLabel: false,
        });
      });
    }

    // 2D Bounding-Box Collision Solver for static live labels (prevents all text overlaps)
    const occupied: Rect[] = [
      // Core reticle
      { x1: CX - 52, y1: CY - 52, x2: CX + 52, y2: CY + 52 },
      // Cardinal bearings (000 / 090 / 180 / 270)
      { x1: CX - 26, y1: 0, x2: CX + 26, y2: 26 },
      { x1: 514, y1: CY - 15, x2: 560, y2: CY + 15 },
      { x1: CX - 26, y1: 534, x2: CX + 26, y2: 560 },
      { x1: 0, y1: CY - 15, x2: 46, y2: CY + 15 },
    ];

    // Reserve NW radial axis ring labels along -135deg
    for (const cat of CATEGORY_ORDER) {
      const pos = polarToCartesian(RING_RADII[cat], NW_AXIS_DEG);
      const textW = CATEGORY_META[cat].shortLabel.length * 6 + 14;
      occupied.push({
        x1: pos.x - 4 - textW,
        y1: pos.y - 14,
        x2: pos.x + 4,
        y2: pos.y + 4,
      });
    }

    const dotBoxes = liveNodes.map((n) => ({
      id: n.id,
      rect: { x1: n.x - 10, y1: n.y - 10, x2: n.x + 10, y2: n.y + 10 },
    }));

    const ringShownCount: Record<Category, number> = {
      ai: 0,
      crm: 0,
      security: 0,
      cloud: 0,
      workspace: 0,
    };

    const maxStaticPerRing = totalVendors <= 12 ? 3 : 2;

    for (const node of liveNodes) {
      if (ringShownCount[node.category] >= maxStaticPerRing) continue;
      const preferred: 'left' | 'right' = node.x >= CX ? 'right' : 'left';
      const fallback: 'left' | 'right' = preferred === 'right' ? 'left' : 'right';

      for (const side of [preferred, fallback]) {
        const candidate = computeLabelRect(node.x, node.y, node.name, side);
        if (!isRectInsideViewBox(candidate)) continue;
        const hitsOccupied = occupied.some((r) => rectsOverlap(candidate, r));
        if (hitsOccupied) continue;
        const hitsOtherDot = dotBoxes.some(
          (d) => d.id !== node.id && rectsOverlap(candidate, d.rect)
        );
        if (hitsOtherDot) continue;

        node.showStaticLabel = true;
        node.labelSide = side;
        occupied.push({
          x1: candidate.x1 - 4,
          y1: candidate.y1 - 3,
          x2: candidate.x2 + 4,
          y2: candidate.y2 + 3,
        });
        ringShownCount[node.category] += 1;
        break;
      }
    }

    return {
      nodes: liveNodes,
      ringCounts: counts,
      totalUniqueVendors: totalVendors,
      accountCount: scanResults.length,
    };
  }, [scanResults]);

  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedCategory, setFocusedCategory] = useState<Category | null>(null);

  useEffect(() => {
    if (nodes.length === 0) {
      setPinnedId(null);
      return;
    }
    setPinnedId((prev) => (prev && nodes.some((n) => n.id === prev) ? prev : nodes[0].id));
  }, [nodes]);

  const activeNode = useMemo(() => {
    if (hoveredId) {
      const hit = nodes.find((n) => n.id === hoveredId);
      if (hit) return hit;
    }
    if (pinnedId) {
      const hit = nodes.find((n) => n.id === pinnedId);
      if (hit) return hit;
    }
    return nodes[0] ?? null;
  }, [hoveredId, pinnedId, nodes]);

  const activeSpec = activeNode ? getVendorSpec(activeNode.name) : undefined;
  const activeColor = activeNode ? ringColors[activeNode.category] : ringColors.security;

  // Render active/hovered node LAST in SVG paint order so its lock reticle & label stay crisp on top
  const orderedNodes = useMemo(() => {
    if (!activeNode) return nodes;
    const rest = nodes.filter((n) => n.id !== activeNode.id);
    return [...rest, activeNode];
  }, [nodes, activeNode]);

  const handleToggleCategory = (cat: Category) => {
    const next = focusedCategory === cat ? null : cat;
    setFocusedCategory(next);
    onSelectCategory?.(next);
    if (next) {
      const firstInCat = nodes.find((n) => n.category === next);
      if (firstInCat) setPinnedId(firstInCat.id);
    }
  };

  // Precompute 36 calibration ticks on outer compass bezel
  const bezelTicks = useMemo(() => {
    const ticks: Array<{
      deg: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      major: boolean;
    }> = [];
    for (let deg = 0; deg < 360; deg += 10) {
      const major = deg % 30 === 0;
      const inner = polarToCartesian(major ? 248 : 252, deg - 90);
      const outer = polarToCartesian(258, deg - 90);
      ticks.push({
        deg,
        x1: inner.x,
        y1: inner.y,
        x2: outer.x,
        y2: outer.y,
        major,
      });
    }
    return ticks;
  }, []);

  const highlightedRing = focusedCategory ?? activeNode?.category ?? null;

  return (
    <section
      className={`obs-stage obs-constellation-panel${isScanning ? ' is-scanning' : ''}`}
      aria-label="Live DNS Stack Orbital Constellation"
    >
      <style>{`
        .obs-constellation-panel {
          width: 100%;
          padding: 14px 16px 12px;
          gap: 10px;
          justify-content: space-between;
        }
        .obs-corner-tr,
        .obs-corner-bl {
          position: absolute;
          width: 14px;
          height: 14px;
          pointer-events: none;
          border-color: var(--bts-border-strong);
          border-style: solid;
          opacity: 0.72;
        }
        .obs-corner-tr {
          top: 10px;
          right: 10px;
          border-width: 1px 1px 0 0;
        }
        .obs-corner-bl {
          bottom: 10px;
          left: 10px;
          border-width: 0 0 1px 1px;
        }
        .obs-const-header {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.73rem;
          color: var(--bts-ink-muted);
          z-index: 2;
        }
        .obs-const-svg-wrap {
          position: relative;
          width: 100%;
          max-width: min(454px, 52dvh);
          aspect-ratio: 1 / 1;
          margin-inline: auto;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .obs-const-label-pill {
          transition: opacity 140ms var(--bts-ease-snappy);
        }
        .obs-constellation-panel .obs-wire-terminal {
          width: 100%;
          margin-top: 0;
          border-radius: var(--bts-radius-md);
          border: 1px solid var(--bts-border-default);
          background: var(--bts-bg-glass-strong);
          box-shadow: var(--bts-specular-top), var(--bts-shadow-sm);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          padding: 10px 13px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          text-align: left;
        }
        .obs-wire-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .obs-wire-cmd {
          margin: 0;
          font-family: var(--bts-font-mono);
          font-size: 0.72rem;
          line-height: 1.45;
          color: var(--bts-ink-primary);
          white-space: normal;
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        .obs-wire-excerpt {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 6px 12px;
          flex-wrap: wrap;
          font-family: var(--bts-font-mono);
          font-size: 0.71rem;
          color: var(--bts-ink-muted);
          padding-top: 6px;
          border-top: 1px solid var(--bts-border-subtle);
        }
        @media (max-width: 1366px), (max-height: 850px) {
          .obs-constellation-panel {
            padding: 10px 14px 10px;
            gap: 8px;
            min-height: 0;
          }
          .obs-const-svg-wrap {
            max-width: min(404px, 45dvh);
          }
          .obs-const-header {
            font-size: 0.7rem;
          }
          .obs-constellation-panel .obs-wire-terminal {
            padding: 9px 11px;
            gap: 5px;
          }
        }
        @media (max-width: 480px) {
          .obs-const-svg-wrap {
            max-width: 340px;
          }
          .obs-constellation-panel .obs-wire-terminal {
            padding: 9px 10px;
          }
        }
      `}</style>

      {/* Complementary Corner Survey Registration Ticks (pairs with .obs-stage::before/::after) */}
      <span className="obs-corner-tr" aria-hidden="true" />
      <span className="obs-corner-bl" aria-hidden="true" />

      {/* Top Instrument Status Header */}
      <div className="obs-const-header">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
          <span
            className={`bts-status-dot${isScanning ? ' is-warn' : ''}`}
            aria-hidden="true"
          />
          <span className="bts-mono" style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
            {isScanning
              ? `INTERCEPTING ${activeHost || 'DoH'}`
              : isLive
                ? `LIVE CONSTELLATION · ${accountCount} ${accountCount === 1 ? 'ACCOUNT' : 'ACCOUNTS'}`
                : 'SAMPLE CONSTELLATION · 4 B2B ACCOUNTS'}
          </span>
        </div>
        <span className="bts-mono" style={{ color: 'var(--bts-ink-subtle)', whiteSpace: 'nowrap' }}>
          {totalUniqueVendors} {totalUniqueVendors === 1 ? 'signal' : 'signals'} · 5 orbital rings
        </span>
      </div>

      {/* Colossal Precision SVG Orbital Constellation */}
      <div className="obs-const-svg-wrap">
        <svg
          className="obs-constellation"
          viewBox="0 0 560 560"
          role="img"
          aria-label={
            isLive
              ? `Interactive orbital DNS constellation showing ${totalUniqueVendors} detected vendor signals across ${accountCount} scanned accounts`
              : 'Interactive orbital DNS constellation spotlighting 8 sample B2B vendor signals across 5 category rings'
          }
        >
          {/* Outer Bezel Compass Ring & Degree Ticks */}
          <circle
            cx={CX}
            cy={CY}
            r={258}
            fill="none"
            stroke="var(--obs-axis-stroke)"
            strokeWidth={1}
          />
          {bezelTicks.map((t) => (
            <line
              key={t.deg}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--obs-ring-stroke)"
              strokeWidth={t.major ? 1.25 : 0.85}
              strokeOpacity={t.major ? 0.95 : 0.55}
            />
          ))}

          {/* Cardinal Azimuth Bearings */}
          {[
            { label: '000°', x: CX, y: 12, anchor: 'middle' as const },
            { label: '090°', x: 548, y: CY + 3, anchor: 'end' as const },
            { label: '180°', x: CX, y: 554, anchor: 'middle' as const },
            { label: '270°', x: 12, y: CY + 3, anchor: 'start' as const },
          ].map((b) => (
            <text
              key={b.label}
              x={b.x}
              y={b.y}
              textAnchor={b.anchor}
              fill="var(--bts-ink-subtle)"
              fontSize="9.5"
              fontFamily="var(--bts-font-mono)"
            >
              {b.label}
            </text>
          ))}

          {/* Crosshair Reticle Axes */}
          <line x1={CX} y1={28} x2={CX} y2={CY - 48} stroke="var(--obs-axis-stroke)" strokeWidth={1} />
          <line x1={CX} y1={CY + 48} x2={CX} y2={532} stroke="var(--obs-axis-stroke)" strokeWidth={1} />
          <line x1={28} y1={CY} x2={CX - 48} y2={CY} stroke="var(--obs-axis-stroke)" strokeWidth={1} />
          <line x1={CX + 48} y1={CY} x2={532} y2={CY} stroke="var(--obs-axis-stroke)" strokeWidth={1} />

          {/* Radar Sweep Wedge (animates smoothly only while isScanning) */}
          <g className="obs-sweep-arm" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <path
              d={`M ${CX} ${CY} L ${CX} ${CY - 246} A 246 246 0 0 1 ${CX + 144} ${CY - 199} Z`}
              fill="var(--obs-sweep-sector)"
            />
            <line
              x1={CX}
              y1={CY}
              x2={CX}
              y2={CY - 246}
              stroke="var(--obs-sweep-edge)"
              strokeWidth={1.5}
            />
          </g>

          {/* 5 Concentric Engraved Category Orbits */}
          {CATEGORY_ORDER.map((cat) => {
            const radius = RING_RADII[cat];
            const isHi = highlightedRing === cat;
            const ringStroke = ringColors[cat];
            const tagPos = polarToCartesian(radius, NW_AXIS_DEG);
            return (
              <g key={cat}>
                <circle
                  cx={CX}
                  cy={CY}
                  r={radius}
                  className={`obs-ring${isHi ? ' is-highlighted' : ''}`}
                  style={{
                    stroke: isHi ? ringStroke : undefined,
                    strokeOpacity: isHi ? 0.65 : undefined,
                    strokeDasharray: cat === 'workspace' ? '3 4' : undefined,
                  }}
                />
                <text
                  x={tagPos.x - 4}
                  y={tagPos.y - 4}
                  textAnchor="end"
                  fill={isHi ? ringStroke : 'var(--bts-ink-subtle)'}
                  fontSize="8.5"
                  fontWeight={isHi ? 600 : 500}
                  fontFamily="var(--bts-font-mono)"
                  opacity={isHi ? 0.95 : 0.68}
                >
                  {CATEGORY_META[cat].shortLabel.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Radial Signal Lock Vector from Core to Active Satellite */}
          {activeNode && (
            <line
              x1={CX}
              y1={CY}
              x2={activeNode.x}
              y2={activeNode.y}
              stroke={activeColor}
              strokeWidth={1.15}
              strokeDasharray="3 3"
              strokeOpacity={0.72}
            />
          )}

          {/* Central Core Telemetry Reticle */}
          <g>
            <circle
              cx={CX}
              cy={CY}
              r={44}
              fill="var(--bts-bg-void)"
              stroke="var(--bts-border-default)"
              strokeWidth={1.25}
            />
            <circle
              cx={CX}
              cy={CY}
              r={38}
              fill="none"
              stroke="var(--obs-ring-stroke)"
              strokeWidth={0.85}
              strokeDasharray="2 3"
            />
            <text
              x={CX}
              y={CY - 5}
              textAnchor="middle"
              fill="var(--obs-core-ink)"
              fontSize="17"
              fontWeight="700"
              fontFamily="var(--bts-font-display)"
            >
              {isLive ? totalUniqueVendors : '68+2'}
            </text>
            <text
              x={CX}
              y={CY + 11}
              textAnchor="middle"
              fill="var(--bts-ink-muted)"
              fontSize="8.5"
              fontWeight="500"
              fontFamily="var(--bts-font-mono)"
            >
              {isLive ? 'DETECTED' : 'SIGNALS'}
            </text>
          </g>

          {/* Interactive Vendor Satellite Nodes (active painted last on top) */}
          {orderedNodes.map((node) => {
            const isSelected = activeNode?.id === node.id;
            const isDimmed = focusedCategory !== null && node.category !== focusedCategory;
            const color = ringColors[node.category];
            const labelRight = node.labelSide === 'right';
            const labelX = labelRight ? node.x + 12 : node.x - 12;
            const labelY = node.y + 3.5;
            const showLabel = isSelected || (!isDimmed && node.showStaticLabel);

            return (
              <g
                key={node.id}
                className="obs-node"
                role="button"
                tabIndex={0}
                aria-label={`${node.name} (${CATEGORY_META[node.category].label}) on ${node.host} via ${node.recordType}`}
                aria-pressed={pinnedId === node.id}
                opacity={isDimmed ? 0.28 : 1}
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId((curr) => (curr === node.id ? null : curr))}
                onFocus={() => setHoveredId(node.id)}
                onBlur={() => setHoveredId((curr) => (curr === node.id ? null : curr))}
                onClick={() => setPinnedId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPinnedId(node.id);
                  }
                }}
              >
                {/* Invisible generous hit target for effortless pointer selection */}
                <circle cx={node.x} cy={node.y} r={16} fill="transparent" />

                {/* Crisp double-ring lock reticle on active/hovered satellite */}
                {isSelected && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={11.5}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.35}
                    strokeDasharray="3 2"
                  />
                )}

                {/* Cutout ring + sharp satellite dot */}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isSelected ? 7.5 : 6.2}
                  fill="var(--obs-node-cutout)"
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isSelected ? 5.2 : 4.1}
                  fill={color}
                />

                {/* Vendor Satellite Name Tag */}
                {showLabel && (
                  <g className="obs-const-label-pill" pointerEvents="none">
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor={labelRight ? 'start' : 'end'}
                      fill="var(--obs-node-cutout)"
                      stroke="var(--obs-node-cutout)"
                      strokeWidth={4.5}
                      strokeLinejoin="round"
                      fontSize={isSelected ? '11.5' : '10.5'}
                      fontWeight={isSelected ? 600 : 500}
                      fontFamily="var(--bts-font-sans)"
                    >
                      {node.name}
                    </text>
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor={labelRight ? 'start' : 'end'}
                      fill={isSelected ? 'var(--bts-ink-primary)' : 'var(--bts-ink-secondary)'}
                      fontSize={isSelected ? '11.5' : '10.5'}
                      fontWeight={isSelected ? 600 : 500}
                      fontFamily="var(--bts-font-sans)"
                    >
                      {node.name}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* 5-Ring Interactive Category Legend with Real Counts */}
      <div className="obs-legend" style={{ marginTop: 0, paddingTop: '8px', gap: '5px' }}>
        {CATEGORY_ORDER.map((cat) => {
          const isActive = focusedCategory === cat;
          const count = ringCounts[cat];
          return (
            <button
              key={cat}
              type="button"
              className={`bts-chip${isActive ? ' is-active' : ''}`}
              data-cat={cat}
              aria-pressed={isActive}
              onClick={() => handleToggleCategory(cat)}
              style={{ height: '26px', padding: '0 8px', fontSize: '0.73rem' }}
            >
              <span className="bts-cat-dot" data-cat={cat} aria-hidden="true" />
              <span>{CATEGORY_META[cat].label}</span>
              <span className="bts-mono" style={{ opacity: 0.85, fontSize: '0.7rem' }}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Razor-Sharp Live Wire Packet Terminal */}
      <div className="obs-wire-terminal" aria-live="polite">
        {activeNode ? (
          <>
            <div className="obs-wire-head">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                <Terminal size={13} style={{ color: activeColor, flexShrink: 0 }} aria-hidden="true" />
                <span className="bts-badge" data-cat={activeNode.category}>
                  <span className="bts-cat-dot" data-cat={activeNode.category} aria-hidden="true" />
                  {activeNode.name}
                </span>
                <span className="bts-badge bts-mono">{activeNode.recordType}</span>
                <span
                  className={`bts-badge bts-mono ${
                    activeNode.confidence === 'high'
                      ? 'bts-badge-ok'
                      : activeNode.confidence === 'medium'
                        ? 'bts-badge-warn'
                        : 'bts-badge-neutral'
                  }`}
                >
                  {activeNode.confidence.toUpperCase()}
                </span>
                {activeNode.matchedHosts.length > 1 && (
                  <span className="bts-mono" style={{ fontSize: '0.71rem', color: 'var(--bts-ink-subtle)' }}>
                    {activeNode.matchedHosts.length} accounts
                  </span>
                )}
              </div>

              {isLive && onSelectHost ? (
                <button
                  type="button"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                  onClick={() => onSelectHost(activeNode.host)}
                  style={{ height: '24px', padding: '0 8px', fontSize: '0.74rem' }}
                >
                  <span>Inspect {activeNode.host}</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              ) : (
                <span
                  className="bts-mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.7rem',
                    color: 'var(--bts-ink-subtle)',
                  }}
                >
                  <Radio size={12} aria-hidden="true" />
                  Hover or click any satellite
                </span>
              )}
            </div>

            <p className="obs-wire-cmd">
              <span style={{ color: 'var(--bts-emerald-bright)' }}>
                {buildDohUrl(activeNode.resolver, activeNode.host, activeNode.recordType)}
              </span>{' '}
              <span style={{ whiteSpace: 'nowrap' }}>
                <span style={{ color: 'var(--bts-ink-subtle)' }}>-&gt;</span>{' '}
                <span style={{ color: 'var(--bts-ink-primary)', fontWeight: 600 }}>200 OK</span>{' '}
                <span style={{ color: 'var(--bts-ink-muted)' }}>· {activeNode.latencyMs}ms</span>
              </span>
            </p>

            <div className="obs-wire-excerpt">
              <span className="bts-truncate" style={{ maxWidth: '100%' }}>
                <span style={{ color: 'var(--bts-ink-subtle)' }}>record: </span>
                <span style={{ color: 'var(--bts-ink-secondary)' }}>
                  &ldquo;{truncateExcerpt(activeNode.excerpt)}&rdquo;
                </span>
              </span>
              {activeSpec && (
                <span style={{ color: 'var(--bts-ink-subtle)', flexShrink: 0 }}>
                  Buyer:{' '}
                  <strong style={{ color: 'var(--bts-ink-secondary)', fontWeight: 500 }}>
                    {activeSpec.buyerPersona}
                  </strong>
                </span>
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--bts-ink-muted)' }}>
            <Terminal size={14} aria-hidden="true" />
            <span className="bts-mono">
              {isScanning
                ? `Resolving live DoH records${activeHost ? ` for ${activeHost}` : ''}…`
                : 'No third-party vendor signals detected in the scanned batch.'}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export default StackConstellation;
