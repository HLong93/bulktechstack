import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RefreshCw, Search, X } from 'lucide-react';
import type {
  AccountIcpAssessment,
  Category,
  DohPacketTrace,
  DomainScanResult,
  IcpPlaybook,
  LivePacketBeam,
  ThemeMode,
  TopologyGraphModel,
  TopologyLayoutMode,
  TopologyLensMode,
  TopologyNode,
} from '../engine/types';
import {
  buildTopologyGraph,
  reheatTopologyGraph,
  settleTopologyGraph,
  stepTopologyPhysics,
} from '../engine/topologyGraph';
import { getDetectedVendors, getVendorExtensionStats } from '../engine/domainSignals';
import { CATEGORY_META, CATEGORY_ORDER, getVendorSpec } from '../engine/vendorCatalog';
import {
  BUILTIN_ICP_PLAYBOOKS,
  evaluateAccountIcp,
  formatUsdFloorRange,
} from '../engine/icpPlaybooks';
import { auditSpfRecord } from '../engine/spfAudit';

export interface SignalTopologyCanvasProps {
  /** Scan results driving the bipartite Account <-> Vendor topology graph. */
  results: DomainScanResult[];
  /** Active visual theme ('obsidian' | 'daylight'). */
  theme: ThemeMode;
  /** True while a live browser DoH scan is actively running. */
  isScanning: boolean;
  /** True when currently showing the bundled or saved snapshot instead of a fresh live DoH scan. */
  isSnapshot?: boolean;
  /** Human-readable snapshot capture label (e.g. 'Dec 26, 2026 UTC'). */
  snapshotDateLabel?: string;
  /** Real-time DoH packet traces from onRecordUpdate to animate live LOCAL <-> resolver beams. */
  traces?: DohPacketTrace[];
  /** Currently inspected host in the Workbench Forensic Inspector Rail (highlights reticle). */
  activeHost?: string | null;
  /** Optional externally synchronized category filter lens. */
  selectedCategory?: Category | 'all';
  onCategoryChange?: (category: Category | 'all') => void;
  /** 3-state Canvas Lens ('all' | 'blind-spot' | 'icp-match'). */
  lensMode?: TopologyLensMode;
  onLensModeChange?: (mode: TopologyLensMode) => void;
  /** Active ICP Playbook illuminating matched vendor nodes & Hot accounts under the ICP lens. */
  activePlaybook?: IcpPlaybook | null;
  /** Optional explicit vendor ID / name set illuminated under the ICP lens. */
  icpMatchedVendorIds?: Set<string>;
  /** Triggered when clicking an Account node or the Wire HUD "Inspect <host>" button. */
  onInspectHost: (host: string) => void;
  /** Triggered when Shift+Clicking two distinct Account nodes to launch Compare A vs B. */
  onCompareHosts: (hostA: string, hostB: string) => void;
  /** Triggered by the top-right "Live Re-Scan" button. */
  onLiveRescan: () => void;
  /** Optional handler to open the ⌘K Command Palette from the keyboard strip. */
  onOpenCommandPalette?: () => void;
  /** Optional slot for mounting <PacketWaterfall /> flush inside the bottom of .obs-stage. */
  children?: ReactNode;
}

interface ArrivalRipple {
  host: string;
  startedAtMs: number;
  durationMs: number;
  color: string;
}

interface CanvasPalette {
  ground: string;
  nodeFill: string;
  nodeCutout: string;
  grid: string;
  axis: string;
  tick: string;
  reg: string;
  ring: string;
  inkPrimary: string;
  inkMuted: string;
  inkSubtle: string;
  signal: string;
  ok: string;
  warn: string;
  err: string;
  failover: string;
  cat: Record<Category, string>;
}

const OBSIDIAN_CANVAS: CanvasPalette = {
  ground: '#090A0C',
  nodeFill: '#0F1115',
  nodeCutout: '#090A0C',
  grid: 'rgba(243, 242, 238, 0.045)',
  axis: 'rgba(243, 242, 238, 0.10)',
  tick: 'rgba(243, 242, 238, 0.18)',
  reg: 'rgba(243, 242, 238, 0.34)',
  ring: 'rgba(243, 242, 238, 0.11)',
  inkPrimary: '#F3F2EE',
  inkMuted: '#A5A49D',
  inkSubtle: '#7F7E78',
  signal: '#2EC4D6',
  ok: '#34C785',
  warn: '#E5A93C',
  err: '#F43F5E',
  failover: '#E5A93C',
  cat: {
    ai: '#B095FF',
    crm: '#E5A93C',
    security: '#2EC4D6',
    cloud: '#5AA9FF',
    workspace: '#A8A7A0',
  },
};

const DAYLIGHT_CANVAS: CanvasPalette = {
  ground: '#EFEFED',
  nodeFill: '#F7F7F5',
  nodeCutout: '#EFEFED',
  grid: 'rgba(17, 19, 23, 0.055)',
  axis: 'rgba(17, 19, 23, 0.12)',
  tick: 'rgba(17, 19, 23, 0.22)',
  reg: 'rgba(17, 19, 23, 0.38)',
  ring: 'rgba(17, 19, 23, 0.13)',
  inkPrimary: '#111317',
  inkMuted: '#4F545D',
  inkSubtle: '#686D77',
  signal: '#096574',
  ok: '#0F8A5F',
  warn: '#C4730A',
  err: '#DC1C46',
  failover: '#B4690E',
  cat: {
    ai: '#5B3FD1',
    crm: '#B4690E',
    security: '#096574',
    cloud: '#1366C2',
    workspace: '#525760',
  },
};

const ORBIT_RADII: Array<{ cat: Category; r: number }> = [
  { cat: 'ai', r: 148 },
  { cat: 'crm', r: 196 },
  { cat: 'security', r: 244 },
  { cat: 'cloud', r: 292 },
  { cat: 'workspace', r: 340 },
];

const MAX_BEAMS = 48;
const MAX_RIPPLES = 24;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const FONT_SANS = '"IBM Plex Sans", system-ui, sans-serif';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const HOVER_LENS_W = 264;
const HOVER_LENS_H = 116;

function computeHoverLensRect(
  anchorX: number,
  anchorY: number,
  nodeScreenR: number,
  stageW: number,
  stageH: number,
  topSafe = 58,
  bottomSafe = 66
): { left: number; top: number; width: number; height: number } {
  const padX = 12;
  const preferRight = anchorX + nodeScreenR + 14 + HOVER_LENS_W <= stageW - padX;
  const rawLeft = preferRight
    ? anchorX + nodeScreenR + 14
    : anchorX - nodeScreenR - 14 - HOVER_LENS_W;
  const left = clamp(rawLeft, padX, Math.max(padX, stageW - HOVER_LENS_W - padX));
  const maxTop = Math.max(topSafe, stageH - bottomSafe - HOVER_LENS_H);
  const top = clamp(anchorY - HOVER_LENS_H * 0.5, topSafe, maxTop);
  return { left, top, width: HOVER_LENS_W, height: HOVER_LENS_H };
}

function drawOctagonPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function quadPoint(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): [number, number] {
  const mt = 1 - t;
  return [
    mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
  ];
}

function paintStaticLayer(
  staticCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
  palette: CanvasPalette,
  topInset = 0,
  bottomInset = 0
): void {
  staticCanvas.width = Math.max(1, Math.round(width * dpr));
  staticCanvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = staticCanvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';

  // Ground fill
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, width, height);

  // Coordinate grid (48px pitch centered on stage midpoint)
  const cx = Math.round(width / 2) + 0.5;
  const cy = Math.round(height / 2) + 0.5;
  const step = 48;

  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = cx; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let x = cx - step; x > 0; x -= step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = cy; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  for (let y = cy - step; y > 0; y -= step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle central axes bounded inside actual HUD safe area
  const axisTopY = Math.max(20, topInset > 0 ? topInset + 16 : 20);
  const axisBottomY = Math.max(axisTopY + 24, height - (bottomInset > 0 ? bottomInset + 16 : 20));
  ctx.strokeStyle = palette.axis;
  ctx.beginPath();
  ctx.moveTo(cx, axisTopY);
  ctx.lineTo(cx, axisBottomY);
  ctx.moveTo(16, cy);
  ctx.lineTo(width - 16, cy);
  ctx.stroke();

  // Bearing graduation ticks along perimeter
  ctx.strokeStyle = palette.tick;
  ctx.beginPath();
  for (let x = 24; x < width - 24; x += 24) {
    const major = x % 96 === 0;
    const len = major ? 7 : 3.5;
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, len);
    ctx.moveTo(x + 0.5, height);
    ctx.lineTo(x + 0.5, height - len);
  }
  for (let y = 24; y < height - 24; y += 24) {
    const major = y % 96 === 0;
    const len = major ? 7 : 3.5;
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(len, y + 0.5);
    ctx.moveTo(width, y + 0.5);
    ctx.lineTo(width - len, y + 0.5);
  }
  ctx.stroke();

  // Engraved corner registration L-brackets
  const inset = 10;
  const arm = 12;
  ctx.strokeStyle = palette.reg;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(inset, inset + arm);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + arm, inset);

  ctx.moveTo(width - inset - arm, inset);
  ctx.lineTo(width - inset, inset);
  ctx.lineTo(width - inset, inset + arm);

  ctx.moveTo(inset, height - inset - arm);
  ctx.lineTo(inset, height - inset);
  ctx.lineTo(inset + arm, height - inset);

  ctx.moveTo(width - inset - arm, height - inset);
  ctx.lineTo(width - inset, height - inset);
  ctx.lineTo(width - inset, height - inset - arm);
  ctx.stroke();
}

export function SignalTopologyCanvas({
  results,
  theme,
  isScanning,
  isSnapshot = false,
  snapshotDateLabel,
  traces = [],
  activeHost = null,
  selectedCategory,
  onCategoryChange,
  lensMode,
  onLensModeChange,
  activePlaybook = null,
  icpMatchedVendorIds,
  onInspectHost,
  onCompareHosts,
  onLiveRescan,
  onOpenCommandPalette,
  children,
}: SignalTopologyCanvasProps) {
  const [layoutMode, setLayoutMode] = useState<TopologyLayoutMode>('bipartite-force');
  const [internalCat, setInternalCat] = useState<Category | 'all'>('all');
  const [internalLens, setInternalLens] = useState<TopologyLensMode>('all');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState<boolean>(false);
  const [lockedNodeId, setLockedNodeId] = useState<string | null>(null);
  const [compareAnchorHost, setCompareAnchorHost] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [stageWidth, setStageWidth] = useState<number>(960);
  const [hudInsets, setHudInsets] = useState<{
    docked: boolean;
    topInset: number;
    bottomInset: number;
  }>({ docked: false, topInset: 0, bottomInset: 0 });

  const activeCategory = selectedCategory ?? internalCat;
  const setCategoryFilter = useCallback(
    (next: Category | 'all') => {
      setInternalCat(next);
      onCategoryChange?.(next);
    },
    [onCategoryChange]
  );

  const activeLensMode = lensMode ?? internalLens;
  const setLensFilter = useCallback(
    (next: TopologyLensMode) => {
      setInternalLens(next);
      onLensModeChange?.(next);
    },
    [onLensModeChange]
  );

  const effectivePlaybook = activePlaybook ?? BUILTIN_ICP_PLAYBOOKS[0];

  // Refs for zero-churn 60fps canvas rendering
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hudTopRef = useRef<HTMLDivElement | null>(null);
  const hudBottomRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelRef = useRef<TopologyGraphModel>(buildTopologyGraph(results, { layoutMode }));
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 900,
    height: 520,
    dpr: 1,
  });
  const hudInsetsRef = useRef<{ docked: boolean; topInset: number; bottomInset: number }>({
    docked: false,
    topInset: 0,
    bottomInset: 0,
  });
  const userCameraDirtyRef = useRef<boolean>(false);
  const cameraRef = useRef<{ zoom: number; panX: number; panY: number }>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });

  const beamsRef = useRef<LivePacketBeam[]>([]);
  const ripplesRef = useRef<ArrivalRipple[]>([]);
  const seenTraceStateRef = useRef<Map<string, string>>(new Map());

  const rafIdRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const isVisibleRef = useRef<boolean>(true);
  const reducedMotionRef = useRef<boolean>(false);

  // Synchronized mirrors of React state for the RAF draw loop
  const themeRef = useRef<ThemeMode>(theme);
  const layoutModeRef = useRef<TopologyLayoutMode>(layoutMode);
  const isScanningRef = useRef<boolean>(isScanning);
  const categoryRef = useRef<Category | 'all'>(activeCategory);
  const lensModeRef = useRef<TopologyLensMode>(activeLensMode);
  const hoveredIdRef = useRef<string | null>(hoveredNodeId);
  const lockedIdRef = useRef<string | null>(lockedNodeId);
  const activeHostRef = useRef<string | null>(activeHost);
  const compareAnchorRef = useRef<string | null>(compareAnchorHost);
  const icpVendorKeysRef = useRef<Set<string>>(new Set());
  const icpHotHostsRef = useRef<Set<string>>(new Set());
  const icpWarmHostsRef = useRef<Set<string>>(new Set());

  const dragRef = useRef<{
    mode: 'none' | 'node' | 'pan';
    nodeId: string | null;
    startX: number;
    startY: number;
    panStartX: number;
    panStartY: number;
    moved: boolean;
  }>({
    mode: 'none',
    nodeId: null,
    startX: 0,
    startY: 0,
    panStartX: 0,
    panStartY: 0,
    moved: false,
  });

  themeRef.current = theme;
  layoutModeRef.current = layoutMode;
  isScanningRef.current = isScanning;
  categoryRef.current = activeCategory;
  lensModeRef.current = activeLensMode;
  hoveredIdRef.current = hoveredNodeId;
  lockedIdRef.current = lockedNodeId;
  activeHostRef.current = activeHost;
  compareAnchorRef.current = compareAnchorHost;

  // Derived graph summary stats, ICP match sets, and Extension Blind-Spot metrics
  const graphSummary = useMemo(() => {
    const valid = results.filter((r) => r.status !== 'Invalid' && r.status !== 'Deferred');
    const vendorMap = new Map<string, { category: Category; hosts: string[]; isSelfVerification: boolean }>();
    const catCounts: Record<Category, number> = {
      ai: 0,
      crm: 0,
      security: 0,
      cloud: 0,
      workspace: 0,
    };

    for (const res of valid) {
      const host = res.normalizedHost || res.host;
      for (const sig of getDetectedVendors(res)) {
        if (sig.category === 'auth') continue;
        const cat = sig.category as Category;
        const entry = vendorMap.get(sig.name);
        if (!entry) {
          vendorMap.set(sig.name, {
            category: cat,
            hosts: [host],
            isSelfVerification: Boolean(sig.isSelfVerification),
          });
          catCounts[cat] += 1;
        } else if (!entry.hosts.includes(host)) {
          entry.hosts.push(host);
        }
      }
    }

    let batchBlindSpotCount = 0;
    let batchPartialCount = 0;
    for (const [vendorName, info] of vendorMap.entries()) {
      if (info.isSelfVerification) continue;
      const spec = getVendorSpec(vendorName);
      if (spec?.extensionVisible === 'partial') {
        batchPartialCount += 1;
      } else {
        batchBlindSpotCount += 1;
      }
    }

    return {
      valid,
      accountCount: valid.length,
      vendorCount: vendorMap.size,
      catCounts,
      accounts: valid.map((r) => r.normalizedHost || r.host),
      batchBlindSpotCount,
      batchPartialCount,
      batchCoreCount: batchBlindSpotCount + batchPartialCount,
    };
  }, [results]);

  const icpAnalytics = useMemo(() => {
    const assessmentsByHost = new Map<string, AccountIcpAssessment>();
    const hotHosts = new Set<string>();
    const warmHosts = new Set<string>();
    const vendorKeys = new Set<string>();

    for (const name of effectivePlaybook.targetVendors) {
      const lower = name.toLowerCase();
      vendorKeys.add(lower);
      vendorKeys.add(`ven:${lower}`);
      const spec = getVendorSpec(name);
      if (spec) vendorKeys.add(spec.id.toLowerCase());
    }
    if (icpMatchedVendorIds) {
      for (const raw of icpMatchedVendorIds) {
        const lower = raw.toLowerCase();
        vendorKeys.add(lower);
        vendorKeys.add(`ven:${lower}`);
      }
    }

    for (const res of graphSummary.valid) {
      const host = res.normalizedHost || res.host;
      const assessment = evaluateAccountIcp(res, effectivePlaybook);
      assessmentsByHost.set(host, assessment);
      if (assessment.priorityTier === 'Hot') hotHosts.add(host);
      else if (assessment.priorityTier === 'Warm') warmHosts.add(host);
    }

    return { assessmentsByHost, hotHosts, warmHosts, vendorKeys };
  }, [graphSummary.valid, effectivePlaybook, icpMatchedVendorIds]);

  icpVendorKeysRef.current = icpAnalytics.vendorKeys;
  icpHotHostsRef.current = icpAnalytics.hotHosts;
  icpWarmHostsRef.current = icpAnalytics.warmHosts;

  const blindSpotSummary = useMemo(() => {
    const lockedHost =
      lockedNodeId && lockedNodeId.startsWith('acc:') ? lockedNodeId.slice(4) : null;
    const focusHost =
      lockedHost ??
      activeHost ??
      (graphSummary.valid.length === 1
        ? graphSummary.valid[0].normalizedHost || graphSummary.valid[0].host
        : null);

    if (focusHost) {
      const targetRes = graphSummary.valid.find(
        (r) => (r.normalizedHost || r.host) === focusHost
      );
      if (targetRes) {
        const stats = getVendorExtensionStats(targetRes);
        const partialPct = stats.total > 0 ? 100 - stats.blindSpotPct : 0;
        return {
          total: stats.total,
          blindSpotCount: stats.blindSpotCount,
          partialCount: stats.partialCount,
          blindSpotPct: stats.blindSpotPct,
          partialPct,
          scopeText: `${focusHost} · zero frontend script or DOM tag`,
        };
      }
    }

    const total = graphSummary.batchCoreCount;
    const blindSpotCount = graphSummary.batchBlindSpotCount;
    const partialCount = graphSummary.batchPartialCount;
    const blindSpotPct = total > 0 ? Math.round((blindSpotCount / total) * 100) : 0;
    const partialPct = total > 0 ? 100 - blindSpotPct : 0;
    return {
      total,
      blindSpotCount,
      partialCount,
      blindSpotPct,
      partialPct,
      scopeText: `${graphSummary.accountCount} ${graphSummary.accountCount === 1 ? 'account' : 'accounts'} · zero frontend script or DOM tag`,
    };
  }, [graphSummary, lockedNodeId, activeHost]);

  // Convert screen px <-> world coords
  const screenToWorld = useCallback((sx: number, sy: number): [number, number] => {
    const { width, height } = sizeRef.current;
    const { zoom, panX, panY } = cameraRef.current;
    return [
      (sx - width / 2 - panX) / zoom,
      (sy - height / 2 - panY) / zoom,
    ];
  }, []);

  const worldToScreen = useCallback((wx: number, wy: number): [number, number] => {
    const { width, height } = sizeRef.current;
    const { zoom, panX, panY } = cameraRef.current;
    return [
      width / 2 + panX + wx * zoom,
      height / 2 + panY + wy * zoom,
    ];
  }, []);

  const measureHudInsets = useCallback((): {
    docked: boolean;
    topInset: number;
    bottomInset: number;
    changed: boolean;
    dockedChanged: boolean;
  } => {
    const container = stageRef.current;
    if (!container) {
      return { ...hudInsetsRef.current, changed: false, dockedChanged: false };
    }
    const stageRect = container.getBoundingClientRect();
    const topEl = hudTopRef.current;
    const bottomEl = hudBottomRef.current;

    let topDocked = false;
    let bottomDocked = false;
    let topInset = 0;
    let bottomInset = 0;

    if (topEl) {
      const pos = window.getComputedStyle(topEl).position;
      if (pos === 'static') {
        topDocked = true;
      } else {
        const r = topEl.getBoundingClientRect();
        if (r.height > 0 && r.bottom > stageRect.top) {
          topInset = Math.max(0, Math.ceil(r.bottom - stageRect.top));
        }
      }
    }

    if (bottomEl) {
      const pos = window.getComputedStyle(bottomEl).position;
      if (pos === 'static') {
        bottomDocked = true;
      } else {
        const r = bottomEl.getBoundingClientRect();
        if (r.height > 0 && r.top < stageRect.bottom) {
          bottomInset = Math.max(0, Math.ceil(stageRect.bottom - r.top));
        }
      }
    }

    const docked = topDocked || bottomDocked || (topInset === 0 && bottomInset === 0);
    const prev = hudInsetsRef.current;
    const dockedChanged = prev.docked !== docked;
    const changed =
      dockedChanged ||
      Math.abs(prev.topInset - topInset) >= 1 ||
      Math.abs(prev.bottomInset - bottomInset) >= 1;

    if (changed) {
      const next = { docked, topInset, bottomInset };
      hudInsetsRef.current = next;
      setHudInsets(next);
    }

    return { docked, topInset, bottomInset, changed, dockedChanged };
  }, []);

  const fitCameraToGraph = useCallback(() => {
    const { width, height } = sizeRef.current;
    const { docked, topInset, bottomInset } = hudInsetsRef.current;
    const nodes = modelRef.current.nodes;
    userCameraDirtyRef.current = false;
    if (nodes.length === 0 || width <= 0 || height <= 0) {
      cameraRef.current = { zoom: 1, panX: 0, panY: 0 };
      setZoomPct(100);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      const padX = node.kind === 'account' ? 54 : 36;
      const padTop = node.kind === 'account' ? 42 : 36;
      const padBottom = node.kind === 'account' ? 58 : 36;
      if (node.x - padX < minX) minX = node.x - padX;
      if (node.x + padX > maxX) maxX = node.x + padX;
      if (node.y - padTop < minY) minY = node.y - padTop;
      if (node.y + padBottom > maxY) maxY = node.y + padBottom;
    }
    const spanX = Math.max(220, maxX - minX);
    const spanY = Math.max(180, maxY - minY);
    const safeTop = topInset > 0 ? topInset + 46 : 42;
    const safeBottom = bottomInset > 0 ? bottomInset + 48 : 46;
    const availW = Math.max(200, width - (docked ? 36 : 104));
    const availH = Math.max(140, height - safeTop - safeBottom);
    const nextZoom = clamp(Math.min(availW / spanX, availH / spanY, 1.15), MIN_ZOOM, MAX_ZOOM);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const safeCenterY = (safeTop + (height - safeBottom)) / 2;
    cameraRef.current = {
      zoom: nextZoom,
      panX: -midX * nextZoom,
      panY: (safeCenterY - height / 2) - midY * nextZoom,
    };
    setZoomPct(Math.round(nextZoom * 100));
  }, []);

  // Core synchronous Canvas 2D frame renderer (ZERO ctx.shadowBlur halos!)
  const renderFrame = useCallback((now: number) => {
    const canvas = canvasRef.current;
    const staticCanvas = staticCanvasRef.current;
    if (!canvas || !staticCanvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height, dpr } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    const palette = themeRef.current === 'daylight' ? DAYLIGHT_CANVAS : OBSIDIAN_CANVAS;
    const model = modelRef.current;
    const { zoom, panX, panY } = cameraRef.current;

    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    // 1. Blit pre-rendered static coordinate grid / ticks / registration marks
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticCanvas, 0, 0);

    // 2. Switch to CSS pixel coordinate space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Resolver station coordinates strictly inside measured HUD safe tracks
    const { docked, topInset, bottomInset } = hudInsetsRef.current;
    const stationTopY = topInset > 0 ? topInset + 18 : 20;
    const stationInsetX = docked ? 46 : 66;
    const googlePos: [number, number] = [stationInsetX, stationTopY];
    const cfPos: [number, number] = [width - stationInsetX, stationTopY];
    const localPos: [number, number] = [width / 2, height - (bottomInset > 0 ? bottomInset + 30 : 26)];

    const hasActiveBeams = beamsRef.current.length > 0 || isScanningRef.current;

    // Draw quiet / illuminated resolver stations
    const drawStation = (x: number, y: number, label: string, color: string, lit: boolean) => {
      ctx.save();
      ctx.globalAlpha = lit ? 0.92 : 0.42;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
      ctx.fillStyle = lit ? color : palette.inkSubtle;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      ctx.font = `500 9.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = lit ? palette.inkPrimary : palette.inkSubtle;
      ctx.fillText(label, x, y + 7);
      ctx.restore();
    };

    const googleLit = hasActiveBeams && (isScanningRef.current || beamsRef.current.some((b) => b.resolver === 'dns.google'));
    const cfLit = beamsRef.current.some((b) => b.resolver === 'cloudflare-dns.com' || b.phase === 'failover');

    drawStation(googlePos[0], googlePos[1], 'dns.google', palette.signal, googleLit);
    drawStation(cfPos[0], cfPos[1], '1.1.1.1', palette.cat.ai, cfLit);
    drawStation(localPos[0], localPos[1], 'LOCAL', palette.signal, hasActiveBeams);

    // Determine focus, isolation, and v3 Canvas Lens visibility sets
    const focusId = hoveredIdRef.current ?? lockedIdRef.current ?? (activeHostRef.current ? `acc:${activeHostRef.current}` : null);
    const catFilter = categoryRef.current;
    const lens = lensModeRef.current;

    const nodeById = new Map<string, TopologyNode>();
    for (const node of model.nodes) {
      nodeById.set(node.id, node);
    }

    const isVendorLensActive = (node: TopologyNode): boolean => {
      if (lens === 'all') return true;
      if (lens === 'blind-spot') return node.extensionVisible !== 'partial';
      const labelLower = node.label.toLowerCase();
      if (icpVendorKeysRef.current.has(labelLower) || icpVendorKeysRef.current.has(node.id.toLowerCase())) {
        return true;
      }
      const spec = getVendorSpec(node.label);
      return Boolean(spec && icpVendorKeysRef.current.has(spec.id.toLowerCase()));
    };

    const isAccountLensActive = (node: TopologyNode): boolean => {
      if (lens !== 'icp-match') return true;
      if (!node.host) return false;
      if (icpHotHostsRef.current.size > 0) {
        return icpHotHostsRef.current.has(node.host);
      }
      return icpWarmHostsRef.current.has(node.host);
    };

    const connectedNodes = new Set<string>();
    const connectedEdges = new Set<string>();
    if (focusId && nodeById.has(focusId)) {
      connectedNodes.add(focusId);
      for (const edge of model.edges) {
        if (edge.sourceId === focusId || edge.targetId === focusId) {
          connectedEdges.add(edge.id);
          connectedNodes.add(edge.sourceId);
          connectedNodes.add(edge.targetId);
        }
      }
    }

    const isIsolationActive = focusId !== null && connectedNodes.size > 0;

    // 3. Apply camera transform for world-space topology graph
    ctx.save();
    ctx.translate(width / 2 + panX, height / 2 + panY);
    ctx.scale(zoom, zoom);

    // Orbital category reference rings in Category Rings layout
    if (layoutModeRef.current === 'category-orbit') {
      ctx.save();
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([4 / zoom, 5 / zoom]);
      for (const ring of ORBIT_RADII) {
        const ringMatch = catFilter === 'all' || catFilter === ring.cat;
        ctx.strokeStyle = ringMatch ? palette.cat[ring.cat] : palette.ring;
        ctx.globalAlpha = ringMatch ? 0.24 : 0.1;
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = `600 ${Math.max(8.5, 9.5 / zoom)}px ${FONT_MONO}`;
        ctx.fillStyle = palette.cat[ring.cat];
        ctx.globalAlpha = ringMatch ? 0.65 : 0.22;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(CATEGORY_META[ring.cat].shortLabel.toUpperCase(), ring.r + 6 / zoom, 0);
        ctx.setLineDash([4 / zoom, 5 / zoom]);
      }
      ctx.restore();
    }

    // 4. Bipartite account <-> vendor filaments + subtle live DoH carrier pulses while scanning
    for (let edgeIdx = 0; edgeIdx < model.edges.length; edgeIdx++) {
      const edge = model.edges[edgeIdx];
      const src = nodeById.get(edge.sourceId);
      const tgt = nodeById.get(edge.targetId);
      if (!src || !tgt) continue;

      const catMatch = catFilter === 'all' || edge.category === catFilter;
      const edgeFocused = isIsolationActive ? connectedEdges.has(edge.id) : false;
      const lensMatch =
        lens === 'all'
          ? true
          : lens === 'blind-spot'
            ? isVendorLensActive(tgt)
            : isVendorLensActive(tgt) && (isAccountLensActive(src) || icpHotHostsRef.current.size === 0);

      let alpha: number;
      if (isIsolationActive) {
        alpha = edgeFocused && catMatch ? (lensMatch ? 0.90 : 0.26) : 0.05;
      } else if (!lensMatch) {
        alpha = 0.05;
      } else if (lens !== 'all') {
        alpha = catMatch ? (themeRef.current === 'daylight' ? 0.48 : 0.44) : 0.05;
      } else {
        alpha = catMatch ? (themeRef.current === 'daylight' ? 0.30 : 0.24) : 0.05;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = palette.cat[edge.category];
      const baseW = edgeFocused
        ? edge.confidence === 'high'
          ? 1.9
          : edge.confidence === 'medium'
            ? 1.35
            : 1.0
        : lens !== 'all' && lensMatch
          ? 1.25
          : 1.0;
      ctx.lineWidth = baseW / zoom;

      if (edge.confidence === 'medium') {
        ctx.setLineDash([5 / zoom, 4 / zoom]);
      } else if (edge.confidence === 'low') {
        ctx.setLineDash([2 / zoom, 3 / zoom]);
      }

      // Gentle deterministic curve offset so parallel filaments read cleanly
      const mx = (src.x + tgt.x) * 0.5;
      const my = (src.y + tgt.y) * 0.5;
      const dx = tgt.x - src.x;
      const dy = tgt.y - src.y;
      const curve = 0.08;
      const cpx = mx - dy * curve;
      const cpy = my + dx * curve;

      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.quadraticCurveTo(cpx, cpy, tgt.x, tgt.y);
      ctx.stroke();

      // Subtle live DoH carrier pulses traveling along active account-vendor filaments while scanning (zero shadowBlur)
      if (isScanningRef.current && !reducedMotionRef.current && catMatch && lensMatch) {
        const pulseT = ((now * 0.00052) + (edgeIdx * 0.173)) % 1;
        const tailT = Math.max(0, pulseT - 0.09);
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = palette.cat[edge.category];
        ctx.lineWidth = 1.6 / zoom;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const tt = tailT + ((pulseT - tailT) * s) / 4;
          const [px, py] = quadPoint(src.x, src.y, cpx, cpy, tgt.x, tgt.y, tt);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        const [hx, hy] = quadPoint(src.x, src.y, cpx, cpy, tgt.x, tgt.y, pulseT);
        const bead = 2.6 / zoom;
        ctx.fillStyle = palette.inkPrimary;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(hx - bead * 0.5, hy - bead * 0.5, bead, bead);
      }

      ctx.restore();
    }

    // 5. Vendor Satellite Nodes
    for (const node of model.nodes) {
      if (node.kind !== 'vendor') continue;
      const cat = node.category ?? 'workspace';
      const catMatch = catFilter === 'all' || cat === catFilter;
      const isFocused = node.id === focusId;
      const isConnected = isIsolationActive ? connectedNodes.has(node.id) : true;
      const lensMatch = isVendorLensActive(node);

      let alpha: number;
      if (!catMatch || !isConnected) {
        alpha = 0.14;
      } else if (!lensMatch) {
        alpha = isFocused ? 0.85 : 0.18;
      } else {
        alpha = 1;
      }

      const color = palette.cat[cat];
      const r = node.radius;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Ground cutout halo (crisp, zero blur)
      ctx.beginPath();
      ctx.arc(node.x, node.y, r + 2.2 / zoom, 0, Math.PI * 2);
      ctx.fillStyle = palette.nodeCutout;
      ctx.fill();

      // Solid spectral node body
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      // Center precision pip for shared vendor hubs (overlapCount >= 2)
      if (node.overlapCount >= 2) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, Math.max(1.8, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = palette.nodeCutout;
        ctx.fill();
      }

      // Crisp illumination ring under active v3 Canvas Lens (zero shadowBlur)
      if (lens !== 'all' && lensMatch && catMatch && isConnected) {
        ctx.strokeStyle = lens === 'icp-match' ? palette.ok : palette.signal;
        ctx.lineWidth = 1.15 / zoom;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 3.2 / zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha;
      }

      // Hover/Selected reticle brackets
      if (isFocused || node.pinned) {
        const rr = r + 5 / zoom;
        ctx.strokeStyle = isFocused ? palette.signal : palette.inkPrimary;
        ctx.lineWidth = 1.25 / zoom;
        ctx.beginPath();
        ctx.arc(node.x, node.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 6. Account Octagonal Reticle Nodes
    for (const node of model.nodes) {
      if (node.kind !== 'account') continue;
      const isFocused = node.id === focusId;
      const isCompareAnchor = Boolean(compareAnchorRef.current && node.host === compareAnchorRef.current);
      const isConnected = isIsolationActive ? connectedNodes.has(node.id) : true;
      const isHotIcp = Boolean(node.host && icpHotHostsRef.current.has(node.host));
      const lensMatch = isAccountLensActive(node);

      const alpha = !isConnected
        ? 0.22
        : !lensMatch && !isFocused
          ? 0.24
          : 1;
      const r = node.radius;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Octagonal body
      drawOctagonPath(ctx, node.x, node.y, r);
      ctx.fillStyle = palette.nodeFill;
      ctx.fill();
      ctx.strokeStyle =
        isFocused || isCompareAnchor
          ? palette.signal
          : lens === 'icp-match' && isHotIcp
            ? palette.ok
            : palette.reg;
      ctx.lineWidth = (isFocused || isCompareAnchor || (lens === 'icp-match' && isHotIcp) ? 1.8 : 1.2) / zoom;
      ctx.stroke();

      // Outer Maturity Arc sweep (-PI/2 clockwise)
      const score = clamp(node.maturityScore ?? 0, 0, 100);
      if (score > 0) {
        ctx.beginPath();
        ctx.arc(
          node.x,
          node.y,
          r + 4.5 / zoom,
          -Math.PI / 2,
          -Math.PI / 2 + (score / 100) * Math.PI * 2
        );
        ctx.strokeStyle = lens === 'icp-match' && isHotIcp ? palette.ok : palette.signal;
        ctx.lineWidth = 1.8 / zoom;
        ctx.stroke();
      }

      // Crisp inner crosshair
      const ch = 4.5;
      ctx.strokeStyle = isFocused ? palette.signal : palette.inkMuted;
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.moveTo(node.x - ch, node.y);
      ctx.lineTo(node.x + ch, node.y);
      ctx.moveTo(node.x, node.y - ch);
      ctx.lineTo(node.x, node.y + ch);
      ctx.stroke();

      // DMARC enforcement corner status dot (top-right)
      const dmarcColor =
        node.dmarcPolicy === 'p=reject'
          ? palette.ok
          : node.dmarcPolicy === 'p=quarantine'
            ? palette.warn
            : palette.err;
      ctx.beginPath();
      ctx.arc(node.x + r * 0.68, node.y - r * 0.68, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = palette.nodeCutout;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(node.x + r * 0.68, node.y - r * 0.68, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = dmarcColor;
      ctx.fill();

      // Compare anchor "A" marker
      if (isCompareAnchor) {
        ctx.fillStyle = palette.signal;
        ctx.fillRect(node.x - 8, node.y - r - 18, 16, 13);
        ctx.fillStyle = palette.nodeCutout;
        ctx.font = `600 9.5px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('A', node.x, node.y - r - 11.5);
      }

      ctx.restore();
    }

    ctx.restore(); // Exit world space back to screen CSS pixels

    // 6b. Subtle Live Resolver Carrier Pulses while isScanning (screen space, zero shadowBlur)
    if (isScanningRef.current && !reducedMotionRef.current) {
      const resolverLegs: Array<[[number, number], [number, number], string, number]> = [
        [localPos, googlePos, palette.signal, 0],
        [localPos, cfPos, palette.cat.ai, 0.5],
      ];
      for (const [startPt, endPt, color, phaseOffset] of resolverLegs) {
        const cpx = (startPt[0] + endPt[0]) * 0.5;
        const cpy = Math.min(startPt[1], endPt[1]) - 34;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(startPt[0], startPt[1]);
        ctx.quadraticCurveTo(cpx, cpy, endPt[0], endPt[1]);
        ctx.stroke();

        const pulseT = ((now * 0.00085) + phaseOffset) % 1;
        const tailT = Math.max(0, pulseT - 0.12);
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let s = 0; s <= 5; s++) {
          const tt = tailT + ((pulseT - tailT) * s) / 5;
          const [px, py] = quadPoint(startPt[0], startPt[1], cpx, cpy, endPt[0], endPt[1], tt);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        const [hx, hy] = quadPoint(startPt[0], startPt[1], cpx, cpy, endPt[0], endPt[1], pulseT);
        ctx.fillStyle = palette.inkPrimary;
        ctx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
        ctx.restore();
      }
    }

    // 7. Live Animated DoH Packet Beams & Arrival Rings (Screen Space, ZERO blur halos)
    for (const beam of beamsRef.current) {
      const progress = clamp((now - beam.startedAtMs) / beam.durationMs, 0, 1);
      if (progress >= 1) continue;

      let sx = localPos[0];
      let sy = localPos[1];
      let ex = googlePos[0];
      let ey = googlePos[1];
      let beamColor = palette.signal;

      if (beam.phase === 'outbound') {
        sx = localPos[0];
        sy = localPos[1];
        [ex, ey] = beam.resolver === 'cloudflare-dns.com' ? cfPos : googlePos;
        beamColor = beam.resolver === 'cloudflare-dns.com' ? palette.cat.ai : palette.signal;
      } else if (beam.phase === 'failover') {
        [sx, sy] = googlePos;
        [ex, ey] = cfPos;
        beamColor = palette.failover;
      } else {
        [sx, sy] = beam.resolver === 'cloudflare-dns.com' ? cfPos : googlePos;
        const targetNode = nodeById.get(`acc:${beam.host}`);
        if (targetNode) {
          [ex, ey] = worldToScreen(targetNode.x, targetNode.y);
        } else {
          [ex, ey] = [width / 2, height / 2];
        }
        beamColor =
          beam.status === 'error'
            ? palette.err
            : beam.resolver === 'cloudflare-dns.com'
              ? palette.cat.ai
              : palette.signal;
      }

      const cpx = (sx + ex) * 0.5;
      const cpy = Math.min(sy, ey) - 34;

      // Subtle guide filament
      ctx.save();
      ctx.strokeStyle = beamColor;
      ctx.globalAlpha = 0.24 * (1 - progress * 0.4);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cpx, cpy, ex, ey);
      ctx.stroke();

      // Moving trailing segment (crisp solid vector, zero blur)
      const tailT = Math.max(0, progress - 0.16);
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const tt = tailT + ((progress - tailT) * s) / steps;
        const [px, py] = quadPoint(sx, sy, cpx, cpy, ex, ey, tt);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Crisp 3px packet head diamond
      const [hx, hy] = quadPoint(sx, sy, cpx, cpy, ex, ey, progress);
      ctx.fillStyle = palette.inkPrimary;
      ctx.fillRect(hx - 2, hy - 2, 4, 4);
      ctx.restore();
    }

    // Crisp 1px expanding arrival rings on Account Nodes
    for (const ripple of ripplesRef.current) {
      const p = clamp((now - ripple.startedAtMs) / ripple.durationMs, 0, 1);
      if (p >= 1) continue;
      const acc = nodeById.get(`acc:${ripple.host}`);
      if (!acc) continue;
      const [rx, ry] = worldToScreen(acc.x, acc.y);
      ctx.save();
      ctx.strokeStyle = ripple.color;
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(rx, ry, (acc.radius + 4 + p * 26) * zoom, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Collision-Free Screen-Space Labels (2D AABB + node-body collision guard, crisp 1:1 px)
    const labelMarginX = 6;
    const labelMarginY = 5;
    const hoverLensActive = Boolean(
      hoveredIdRef.current &&
        dragRef.current.mode === 'none' &&
        width >= 420 &&
        height >= 240 &&
        nodeById.has(hoveredIdRef.current)
    );
    const topHudSafe = topInset > 0 ? topInset + 10 : 10;
    const bottomHudSafe = bottomInset > 0 ? bottomInset + 10 : 10;
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
      // Reserve measured HUD zones & resolver station zones so labels never bleed under HUD chrome
      { x1: 0, y1: 0, x2: width, y2: topHudSafe },
      { x1: 0, y1: height - bottomHudSafe, x2: width, y2: height },
      { x1: googlePos[0] - 42, y1: googlePos[1] - 10, x2: googlePos[0] + 42, y2: googlePos[1] + 24 },
      { x1: cfPos[0] - 36, y1: cfPos[1] - 10, x2: cfPos[0] + 36, y2: cfPos[1] + 24 },
      { x1: localPos[0] - 34, y1: localPos[1] - 10, x2: localPos[0] + 34, y2: localPos[1] + 24 },
    ];
    if (hoverLensActive && hoveredIdRef.current) {
      const hoveredNode = nodeById.get(hoveredIdRef.current);
      if (hoveredNode) {
        const [hx, hy] = worldToScreen(hoveredNode.x, hoveredNode.y);
        const rect = computeHoverLensRect(
          hx,
          hy,
          hoveredNode.radius * zoom,
          width,
          height,
          Math.max(12, topHudSafe),
          Math.max(12, bottomHudSafe)
        );
        placedBoxes.push({
          x1: rect.left - 8,
          y1: rect.top - 8,
          x2: rect.left + rect.width + 8,
          y2: rect.top + rect.height + 8,
        });
      }
    }

    // Precompute screen-space node circles so vendor labels never land on top of other nodes
    const screenNodes: Array<{ id: string; sx: number; sy: number; r: number }> = [];
    for (const node of model.nodes) {
      if (node.kind === 'vendor') {
        const cat = node.category ?? 'workspace';
        if (catFilter !== 'all' && cat !== catFilter) continue;
        if (isIsolationActive && !connectedNodes.has(node.id)) continue;
      }
      const [sx, sy] = worldToScreen(node.x, node.y);
      const sr = node.radius * zoom;
      screenNodes.push({ id: node.id, sx, sy, r: sr });
      if (node.kind === 'account') {
        // Account reticles are always protected boxes
        placedBoxes.push({
          x1: sx - sr - 6,
          y1: sy - sr - 6,
          x2: sx + sr + 6,
          y2: sy + sr + 6,
        });
      }
    }

    const overlapsOtherNode = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      ownerNodeId: string
    ): boolean => {
      for (const sn of screenNodes) {
        if (sn.id === ownerNodeId) continue;
        const pad = sn.r + 3.5;
        const closestX = clamp(sn.sx, x1, x2);
        const closestY = clamp(sn.sy, y1, y2);
        const dx = sn.sx - closestX;
        const dy = sn.sy - closestY;
        if (dx * dx + dy * dy < pad * pad) {
          return true;
        }
      }
      return false;
    };

    const canPlaceLabel = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      force: boolean,
      ownerNodeId?: string
    ): boolean => {
      if (x1 < 8 || x2 > width - 8 || y1 < topHudSafe || y2 > height - bottomHudSafe) {
        if (!force) return false;
      }
      if (force) {
        placedBoxes.push({
          x1: x1 - labelMarginX,
          y1: y1 - labelMarginY,
          x2: x2 + labelMarginX,
          y2: y2 + labelMarginY,
        });
        return true;
      }
      for (const box of placedBoxes) {
        if (!(x2 < box.x1 || x1 > box.x2 || y2 < box.y1 || y1 > box.y2)) {
          return false;
        }
      }
      if (ownerNodeId && overlapsOtherNode(x1, y1, x2, y2, ownerNodeId)) {
        return false;
      }
      placedBoxes.push({
        x1: x1 - labelMarginX,
        y1: y1 - labelMarginY,
        x2: x2 + labelMarginX,
        y2: y2 + labelMarginY,
      });
      return true;
    };

    // Priority 1 (when isolating): Focused vendor label claims top spot before resting clutter
    // Priority 2: Account labels (always visible, protected with breathing margin)
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const node of model.nodes) {
      if (node.kind !== 'account') continue;
      const [sx, sy] = worldToScreen(node.x, node.y);
      const isConnected = !isIsolationActive || connectedNodes.has(node.id);
      const labelY = sy + node.radius * zoom + 14;
      const tw = ctx.measureText(node.label).width;
      const bw = tw + 10;
      const bh = 18;
      canPlaceLabel(sx - bw / 2, labelY - bh / 2, sx + bw / 2, labelY + bh / 2, true);

      ctx.save();
      ctx.globalAlpha = isConnected ? 1 : 0.25;
      ctx.fillStyle = palette.nodeCutout;
      ctx.fillRect(sx - bw / 2, labelY - bh / 2, bw, bh);
      ctx.strokeStyle = node.id === focusId ? palette.signal : palette.axis;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - bw / 2 + 0.5, labelY - bh / 2 + 0.5, bw - 1, bh - 1);
      ctx.fillStyle = palette.inkPrimary;
      ctx.fillText(node.label, sx, labelY + 0.5);
      ctx.restore();
    }

    // Priority 3: Vendor labels (hovered/isolated + direct neighbors first; resting labels only when 100% collision-free)
    const vendorCandidates = model.nodes
      .filter((n) => n.kind === 'vendor')
      .sort((a, b) => {
        const aFocus = a.id === focusId ? 3 : isIsolationActive && connectedNodes.has(a.id) ? 2 : 0;
        const bFocus = b.id === focusId ? 3 : isIsolationActive && connectedNodes.has(b.id) ? 2 : 0;
        if (bFocus !== aFocus) return bFocus - aFocus;
        if (b.overlapCount !== a.overlapCount) return b.overlapCount - a.overlapCount;
        return a.label.localeCompare(b.label);
      });

    const totalAccounts = Math.max(1, model.accountIds.length);
    for (const node of vendorCandidates) {
      const cat = node.category ?? 'workspace';
      const catMatch = catFilter === 'all' || cat === catFilter;
      if (!catMatch) continue;
      if (isIsolationActive && !connectedNodes.has(node.id)) continue;

      const isFocused = node.id === focusId;
      if (!isVendorLensActive(node) && !isFocused) continue;
      // Suppress duplicate canvas hover pill while floating DOM .obs-hover-lens is displayed
      if (hoverLensActive && node.id === hoveredIdRef.current) continue;
      const isDirectNeighbor = isIsolationActive && connectedNodes.has(node.id);
      const [sx, sy] = worldToScreen(node.x, node.y);
      const overlapSuffix =
        isFocused && totalAccounts > 1
          ? `  ${node.overlapCount}/${totalAccounts} (${Math.round((node.overlapCount / totalAccounts) * 100)}%)`
          : '';
      const text = `${node.label}${overlapSuffix}`;

      ctx.font = `${isFocused ? 600 : 500} ${isFocused ? 11 : 10.5}px ${FONT_SANS}`;
      const tw = ctx.measureText(text).width;
      const bw = tw + 8;
      const bh = 16;
      const offsetY = node.radius * zoom + 12;
      const offsetX = node.radius * zoom + bw / 2 + 7;

      // Resting state: above/below avoiding both labels and other nodes.
      // Hover/isolate direct neighbors: also try right/left without node-circle veto so connected labels reveal cleanly.
      const candidates: Array<[number, number]> = isDirectNeighbor
        ? [
            [sx, sy - offsetY],
            [sx, sy + offsetY],
            [sx + offsetX, sy],
            [sx - offsetX, sy],
          ]
        : [
            [sx, sy - offsetY],
            [sx, sy + offsetY],
          ];

      let chosenPos: [number, number] | null = null;
      for (const [cx, cy] of candidates) {
        if (
          canPlaceLabel(
            cx - bw / 2,
            cy - bh / 2,
            cx + bw / 2,
            cy + bh / 2,
            isFocused,
            isFocused || isDirectNeighbor ? undefined : node.id
          )
        ) {
          chosenPos = [cx, cy];
          break;
        }
      }
      if (chosenPos === null) continue;
      const [chosenX, chosenY] = chosenPos;

      ctx.save();
      ctx.fillStyle = palette.nodeCutout;
      ctx.globalAlpha = 0.94;
      ctx.fillRect(chosenX - bw / 2, chosenY - bh / 2, bw, bh);
      if (isFocused) {
        ctx.strokeStyle = palette.cat[cat];
        ctx.lineWidth = 1;
        ctx.strokeRect(chosenX - bw / 2 + 0.5, chosenY - bh / 2 + 0.5, bw - 1, bh - 1);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = isFocused ? palette.inkPrimary : palette.inkMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, chosenX, chosenY + 0.5);
      ctx.restore();
    }
  }, [worldToScreen]);

  // Wake or step RAF loop with automatic idle rest sleep (0% GPU/CPU at rest!)
  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const wakeLoop = useCallback(() => {
    if (reducedMotionRef.current) {
      if (!modelRef.current.settled) {
        settleTopologyGraph(modelRef.current, layoutModeRef.current, 180, sizeRef.current);
      }
      renderFrame(performance.now());
      return;
    }
    if (!isVisibleRef.current || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }
    if (rafIdRef.current !== null) return;

    lastFrameMsRef.current = performance.now();

    const tick = (now: number) => {
      rafIdRef.current = null;
      if (!isVisibleRef.current || (typeof document !== 'undefined' && document.hidden)) {
        return;
      }

      const dt = Math.min(Math.max((now - lastFrameMsRef.current) / 1000, 0.001), 0.05);
      lastFrameMsRef.current = now;

      const model = modelRef.current;
      if (!model.settled || dragRef.current.mode === 'node') {
        stepTopologyPhysics(model, dt, layoutModeRef.current, sizeRef.current);
      }

      // Prune expired beams & ripples in place
      if (beamsRef.current.length > 0) {
        let write = 0;
        for (let i = 0; i < beamsRef.current.length; i++) {
          const b = beamsRef.current[i];
          if (now - b.startedAtMs < b.durationMs) {
            beamsRef.current[write++] = b;
          }
        }
        beamsRef.current.length = write;
      }

      if (ripplesRef.current.length > 0) {
        let write = 0;
        for (let i = 0; i < ripplesRef.current.length; i++) {
          const rp = ripplesRef.current[i];
          if (now - rp.startedAtMs < rp.durationMs) {
            ripplesRef.current[write++] = rp;
          }
        }
        ripplesRef.current.length = write;
      }

      renderFrame(now);

      const keepAlive =
        isScanningRef.current ||
        beamsRef.current.length > 0 ||
        ripplesRef.current.length > 0 ||
        dragRef.current.mode !== 'none' ||
        (!model.settled && model.maxSpeed >= 0.02);

      if (keepAlive) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [renderFrame]);

  // Rebuild topology model when scan results change (preserving positions for smooth streaming)
  useEffect(() => {
    const nextModel = buildTopologyGraph(results, {
      layoutMode: layoutModeRef.current,
      previousModel: modelRef.current,
    });
    if (reducedMotionRef.current) {
      settleTopologyGraph(nextModel, layoutModeRef.current, 240, sizeRef.current);
    }
    modelRef.current = nextModel;
    // Reset locked selection if that node no longer exists
    setLockedNodeId((prev) => (prev && nextModel.nodes.some((n) => n.id === prev) ? prev : null));
    if (nextModel.nodes.length > 0) {
      fitCameraToGraph();
    }
    wakeLoop();
  }, [results, fitCameraToGraph, wakeLoop]);

  // Reheat smoothly when switching layout mode ('bipartite-force' <-> 'category-orbit')
  useEffect(() => {
    const model = modelRef.current;
    if (reducedMotionRef.current) {
      reheatTopologyGraph(model, 0.9);
      settleTopologyGraph(model, layoutMode, 240, sizeRef.current);
      fitCameraToGraph();
      renderFrame(performance.now());
    } else {
      reheatTopologyGraph(model, 0.95);
      wakeLoop();
    }
  }, [layoutMode, fitCameraToGraph, renderFrame, wakeLoop]);

  // Repaint on visual state changes (hover, lock, activeHost, category filter, lens, playbook, compare anchor)
  useEffect(() => {
    renderFrame(performance.now());
  }, [
    hoveredNodeId,
    lockedNodeId,
    activeHost,
    activeCategory,
    activeLensMode,
    effectivePlaybook,
    icpMatchedVendorIds,
    compareAnchorHost,
    renderFrame,
  ]);

  // Wake animation loop immediately when live DoH scanning starts so carrier pulses animate cleanly
  useEffect(() => {
    if (isScanning) {
      wakeLoop();
    }
  }, [isScanning, wakeLoop]);

  // Spawn real DoH packet beams from incoming DohPacketTrace events
  useEffect(() => {
    if (!traces || traces.length === 0) {
      seenTraceStateRef.current.clear();
      return;
    }
    const now = performance.now();
    let spawned = false;

    for (const trace of traces) {
      if (trace.status === 'skipped') continue;
      const stateSig = `${trace.status}:${trace.hedged ? 1 : 0}:${trace.winner}`;
      if (seenTraceStateRef.current.get(trace.id) === stateSig) continue;
      seenTraceStateRef.current.set(trace.id, stateSig);

      // Do not burst animations for historical snapshot traces on initial load
      if (isSnapshot && !isScanning) continue;

      const resolver: 'dns.google' | 'cloudflare-dns.com' =
        trace.resolver === 'cloudflare-dns.com' || trace.winner === 'secondary'
          ? 'cloudflare-dns.com'
          : 'dns.google';

      if (trace.status === 'in_flight') {
        if (beamsRef.current.length >= MAX_BEAMS) beamsRef.current.shift();
        beamsRef.current.push({
          id: `${trace.id}:out:${now}`,
          host: trace.host,
          recordType: trace.source,
          resolver,
          phase: 'outbound',
          startedAtMs: now,
          durationMs: 280,
          status: 'in_flight',
        });
        spawned = true;
      } else if (trace.status === 'hedged') {
        if (beamsRef.current.length >= MAX_BEAMS) beamsRef.current.shift();
        beamsRef.current.push({
          id: `${trace.id}:hedge:${now}`,
          host: trace.host,
          recordType: trace.source,
          resolver: 'cloudflare-dns.com',
          phase: 'failover',
          startedAtMs: now,
          durationMs: 320,
          status: 'in_flight',
        });
        spawned = true;
      } else if (trace.status === 'ok' || trace.status === 'nxdomain' || trace.status === 'error') {
        if (trace.hedged) {
          if (beamsRef.current.length >= MAX_BEAMS) beamsRef.current.shift();
          beamsRef.current.push({
            id: `${trace.id}:fail:${now}`,
            host: trace.host,
            recordType: trace.source,
            resolver: 'cloudflare-dns.com',
            phase: 'failover',
            startedAtMs: now,
            durationMs: 260,
            status: trace.status === 'error' ? 'error' : 'ok',
          });
        }
        if (beamsRef.current.length >= MAX_BEAMS) beamsRef.current.shift();
        beamsRef.current.push({
          id: `${trace.id}:in:${now}`,
          host: trace.host,
          recordType: trace.source,
          resolver,
          phase: 'inbound',
          startedAtMs: now,
          durationMs: 340,
          status: trace.status === 'error' ? 'error' : trace.status === 'nxdomain' ? 'nxdomain' : 'ok',
        });
        if (ripplesRef.current.length >= MAX_RIPPLES) ripplesRef.current.shift();
        const palette = themeRef.current === 'daylight' ? DAYLIGHT_CANVAS : OBSIDIAN_CANVAS;
        ripplesRef.current.push({
          host: trace.host,
          startedAtMs: now + 180,
          durationMs: 420,
          color: trace.status === 'error' ? palette.err : resolver === 'cloudflare-dns.com' ? palette.cat.ai : palette.signal,
        });
        spawned = true;
      }
    }

    if (spawned) {
      wakeLoop();
    }
  }, [traces, isSnapshot, isScanning, wakeLoop]);

  // Repaint static offscreen layer ONLY on theme change, ResizeObserver resize, or HUD safe-area change
  const rebuildStaticLayer = useCallback(() => {
    const canvas = canvasRef.current;
    const container = stageRef.current;
    if (!canvas || !container) return;

    measureHudInsets();

    const rect = container.getBoundingClientRect();
    const width = Math.max(260, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    sizeRef.current = { width, height, dpr };
    setStageWidth((prev) => (Math.abs(prev - width) >= 8 ? width : prev));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    if (!staticCanvasRef.current) {
      staticCanvasRef.current = document.createElement('canvas');
    }
    const palette = themeRef.current === 'daylight' ? DAYLIGHT_CANVAS : OBSIDIAN_CANVAS;
    const { topInset, bottomInset } = hudInsetsRef.current;
    paintStaticLayer(staticCanvasRef.current, width, height, dpr, palette, topInset, bottomInset);
    renderFrame(performance.now());
  }, [measureHudInsets, renderFrame]);

  useEffect(() => {
    rebuildStaticLayer();
  }, [theme, rebuildStaticLayer]);

  // Observers, visibilitychange, reduced-motion, keyboard '0', and clean GPU teardown
  useEffect(() => {
    const container = stageRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reducedMotionRef.current = Boolean(mql?.matches);

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches) {
        stopLoop();
        settleTopologyGraph(modelRef.current, layoutModeRef.current, 240, sizeRef.current);
        renderFrame(performance.now());
      } else {
        wakeLoop();
      }
    };
    mql?.addEventListener?.('change', onMotionChange);

    rebuildStaticLayer();
    // Initial settle or wake
    if (reducedMotionRef.current) {
      settleTopologyGraph(modelRef.current, layoutModeRef.current, 240, sizeRef.current);
      fitCameraToGraph();
      renderFrame(performance.now());
    } else {
      settleTopologyGraph(modelRef.current, layoutModeRef.current, 60, sizeRef.current);
      fitCameraToGraph();
      wakeLoop();
    }

    let mounted = true;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            rebuildStaticLayer();
            fitCameraToGraph();
            wakeLoop();
          })
        : null;
    resizeObserver?.observe(container);

    const hudResizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const measured = measureHudInsets();
            if (!measured.changed) return;
            rebuildStaticLayer();
            if (measured.dockedChanged || !userCameraDirtyRef.current) {
              fitCameraToGraph();
            }
            renderFrame(performance.now());
          })
        : null;
    if (hudTopRef.current) hudResizeObserver?.observe(hudTopRef.current);
    if (hudBottomRef.current) hudResizeObserver?.observe(hudBottomRef.current);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!mounted) return;
        const measured = measureHudInsets();
        if (measured.changed) {
          rebuildStaticLayer();
          if (measured.dockedChanged || !userCameraDirtyRef.current) {
            fitCameraToGraph();
          }
          renderFrame(performance.now());
        }
      });
    }

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries.some((entry) => entry.isIntersecting);
              isVisibleRef.current = visible;
              if (!visible) {
                stopLoop();
              } else {
                lastFrameMsRef.current = performance.now();
                wakeLoop();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        lastFrameMsRef.current = performance.now();
        wakeLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Non-passive wheel zoom centered on cursor
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      userCameraDirtyRef.current = true;
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const [wxBefore, wyBefore] = screenToWorld(sx, sy);

      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = clamp(cameraRef.current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      cameraRef.current.zoom = nextZoom;
      const { width, height } = sizeRef.current;
      cameraRef.current.panX = sx - width / 2 - wxBefore * nextZoom;
      cameraRef.current.panY = sy - height / 2 - wyBefore * nextZoom;
      setZoomPct(Math.round(nextZoom * 100));
      renderFrame(performance.now());
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // Global '0' shortcut to fit camera when outside form fields
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '0' || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (event.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      fitCameraToGraph();
      renderFrame(performance.now());
    };
    window.addEventListener('keydown', onKeyDown);

    // Deterministic GPU teardown on unmount
    return () => {
      mounted = false;
      stopLoop();
      resizeObserver?.disconnect();
      hudResizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      mql?.removeEventListener?.('change', onMotionChange);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      beamsRef.current.length = 0;
      ripplesRef.current.length = 0;
      canvas.width = 0;
      canvas.height = 0;
      if (staticCanvasRef.current) {
        staticCanvasRef.current.width = 0;
        staticCanvasRef.current.height = 0;
        staticCanvasRef.current = null;
      }
    };
  }, [fitCameraToGraph, measureHudInsets, rebuildStaticLayer, renderFrame, screenToWorld, stopLoop, wakeLoop]);

  // Spatial hit-test for pointer events
  const hitTestNode = useCallback(
    (sx: number, sy: number, isTouch: boolean): TopologyNode | null => {
      const hitPad = isTouch ? 26 : 16;
      let best: TopologyNode | null = null;
      let bestDist = Infinity;
      const zoom = cameraRef.current.zoom;

      for (const node of modelRef.current.nodes) {
        if (node.kind === 'vendor' && categoryRef.current !== 'all' && node.category !== categoryRef.current) {
          continue;
        }
        const [nx, ny] = worldToScreen(node.x, node.y);
        const d = Math.hypot(sx - nx, sy - ny);
        const threshold = node.radius * zoom + hitPad;
        if (d <= threshold && d < bestDist) {
          bestDist = d;
          best = node;
        }
      }
      return best;
    },
    [worldToScreen]
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const hit = hitTestNode(sx, sy, event.pointerType === 'touch');

    canvas.setPointerCapture(event.pointerId);

    if (hit) {
      dragRef.current = {
        mode: 'node',
        nodeId: hit.id,
        startX: sx,
        startY: sy,
        panStartX: 0,
        panStartY: 0,
        moved: false,
      };
    } else {
      dragRef.current = {
        mode: 'pan',
        nodeId: null,
        startX: sx,
        startY: sy,
        panStartX: cameraRef.current.panX,
        panStartY: cameraRef.current.panY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const drag = dragRef.current;

    if (drag.mode === 'node' && drag.nodeId) {
      const dist = Math.hypot(sx - drag.startX, sy - drag.startY);
      if (dist > 4) {
        drag.moved = true;
        setIsDraggingCanvas(true);
      }
      const node = modelRef.current.nodes.find((n) => n.id === drag.nodeId);
      if (node && drag.moved) {
        const [wx, wy] = screenToWorld(sx, sy);
        node.x = wx;
        node.y = wy;
        node.prevX = wx;
        node.prevY = wy;
        node.vx = 0;
        node.vy = 0;
        node.pinned = true;
        reheatTopologyGraph(modelRef.current, 0.45);
        wakeLoop();
      }
      return;
    }

    if (drag.mode === 'pan') {
      const dx = sx - drag.startX;
      const dy = sy - drag.startY;
      if (Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        userCameraDirtyRef.current = true;
        setIsDraggingCanvas(true);
      }
      cameraRef.current.panX = drag.panStartX + dx;
      cameraRef.current.panY = drag.panStartY + dy;
      renderFrame(performance.now());
      return;
    }

    const hit = hitTestNode(sx, sy, event.pointerType === 'touch');
    const nextId = hit && event.pointerType !== 'touch' ? hit.id : null;
    if (nextId !== hoveredIdRef.current) {
      setHoveredNodeId(nextId);
    }
    canvas.style.cursor = hit ? 'pointer' : 'grab';
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    const drag = dragRef.current;
    const wasClick = !drag.moved;
    const clickedNodeId = drag.nodeId;
    dragRef.current = {
      mode: 'none',
      nodeId: null,
      startX: 0,
      startY: 0,
      panStartX: 0,
      panStartY: 0,
      moved: false,
    };
    setIsDraggingCanvas(false);

    if (!wasClick) return;

    if (!clickedNodeId) {
      setLockedNodeId(null);
      setCompareAnchorHost(null);
      return;
    }

    const node = modelRef.current.nodes.find((n) => n.id === clickedNodeId);
    if (!node) return;

    if (node.kind === 'account' && node.host) {
      if (event.shiftKey) {
        if (compareAnchorRef.current && compareAnchorRef.current !== node.host) {
          const hostA = compareAnchorRef.current;
          const hostB = node.host;
          setCompareAnchorHost(null);
          setLockedNodeId(node.id);
          onCompareHosts(hostA, hostB);
        } else {
          setCompareAnchorHost(node.host);
          setLockedNodeId(node.id);
        }
      } else {
        setCompareAnchorHost(null);
        setLockedNodeId(node.id);
        onInspectHost(node.host);
      }
    } else if (node.kind === 'vendor') {
      setLockedNodeId((prev) => (prev === node.id ? null : node.id));
    }
  };

  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const hit = hitTestNode(event.clientX - rect.left, event.clientY - rect.top, false);
    if (hit && hit.pinned) {
      hit.pinned = false;
      reheatTopologyGraph(modelRef.current, 0.7);
      wakeLoop();
    } else if (!hit) {
      fitCameraToGraph();
      renderFrame(performance.now());
    }
  };

  const adjustZoom = (delta: number) => {
    userCameraDirtyRef.current = true;
    const nextZoom = clamp(cameraRef.current.zoom * delta, MIN_ZOOM, MAX_ZOOM);
    cameraRef.current.zoom = nextZoom;
    setZoomPct(Math.round(nextZoom * 100));
    renderFrame(performance.now());
  };

  // Resolve Bottom Wire HUD data from hovered or locked node
  const wireHudInfo = useMemo(() => {
    const targetId = hoveredNodeId ?? lockedNodeId;
    if (!targetId) return null;
    const model = modelRef.current;
    const node = model.nodes.find((n) => n.id === targetId);
    if (!node) return null;

    if (node.kind === 'account' && node.host) {
      const scanRes = results.find((r) => (r.normalizedHost || r.host) === node.host);
      const vendors = scanRes ? getDetectedVendors(scanRes) : [];
      const lead = vendors[0];
      return {
        kind: 'account' as const,
        host: node.host,
        vendorCount: vendors.length,
        dmarc: scanRes?.dmarcPolicy ?? 'No DMARC',
        maturity: node.maturityScore ?? 0,
        leadVendor: lead?.name ?? null,
        leadExcerpt: lead?.bestExcerpt ?? null,
        latencyMs: scanRes?.latencyMs ?? 0,
      };
    }

    if (node.kind === 'vendor') {
      const matchingEdges = model.edges.filter((e) => e.targetId === node.id);
      const accounts = matchingEdges.map((edge) => ({
        host: edge.sourceId.replace(/^acc:/, ''),
        confidence: edge.confidence,
        recordTypes: edge.recordTypes,
        excerpt: edge.excerpt,
      }));
      return {
        kind: 'vendor' as const,
        name: node.label,
        category: (node.category ?? 'workspace') as Category,
        overlapCount: accounts.length,
        totalAccounts: Math.max(1, model.accountIds.length),
        accounts,
        leadExcerpt: accounts[0]?.excerpt ?? '',
      };
    }
    return null;
  }, [hoveredNodeId, lockedNodeId, results]);

  // Viewport-clamped floating Hover Telemetry Lens (tracks zoom, zero HUD collision, zero overflow)
  const hoverTelemetry = useMemo(() => {
    if (!hoveredNodeId || isDraggingCanvas) return null;
    const { width, height } = sizeRef.current;
    if (width < 420 || height < 240) return null;

    const model = modelRef.current;
    const node = model.nodes.find((n) => n.id === hoveredNodeId);
    if (!node) return null;

    const [anchorX, anchorY] = worldToScreen(node.x, node.y);
    const { left, top } = computeHoverLensRect(
      anchorX,
      anchorY,
      node.radius * cameraRef.current.zoom,
      width,
      height,
      Math.max(12, hudInsets.topInset + 10),
      Math.max(12, hudInsets.bottomInset + 10)
    );

    if (node.kind === 'vendor') {
      const spec = getVendorSpec(node.label);
      const cat = (node.category ?? spec?.category ?? 'workspace') as Category;
      const matchingEdges = model.edges.filter((e) => e.targetId === node.id);
      const recordTypeSet = new Set<string>();
      for (const edge of matchingEdges) {
        for (const rt of edge.recordTypes) recordTypeSet.add(rt);
      }
      const recordTypes =
        recordTypeSet.size > 0
          ? Array.from(recordTypeSet)
          : spec?.recordTypes ?? ['TXT'];
      const totalAccounts = Math.max(1, model.accountIds.length);
      const estTier = spec ? formatUsdFloorRange(spec.estAnnualTierUsd) : '—';
      const isPartial = (node.extensionVisible ?? spec?.extensionVisible) === 'partial';
      const note =
        activeLensMode === 'icp-match' && spec
          ? effectivePlaybook.mode === 'sell-against'
            ? spec.displacementCue
            : spec.coSellCue
          : spec?.whyHiddenFromExtensions ?? matchingEdges[0]?.excerpt ?? '';

      return {
        kind: 'vendor' as const,
        left,
        top,
        name: node.label,
        category: cat,
        categoryLabel: CATEGORY_META[cat].label,
        recordTypes: recordTypes.join(' / '),
        isPartial,
        overlapCount: matchingEdges.length,
        totalAccounts,
        estTier,
        note,
      };
    }

    if (node.kind === 'account' && node.host) {
      const scanRes = results.find((r) => (r.normalizedHost || r.host) === node.host);
      if (!scanRes) return null;
      const vendors = getDetectedVendors(scanRes);
      const extStats = getVendorExtensionStats(scanRes);
      const spfAudit = auditSpfRecord(scanRes);
      const icp = icpAnalytics.assessmentsByHost.get(node.host) ?? evaluateAccountIcp(scanRes, effectivePlaybook);
      return {
        kind: 'account' as const,
        left,
        top,
        host: node.host,
        vendorCount: vendors.length,
        blindSpotPct: extStats.blindSpotPct,
        blindSpotCount: extStats.blindSpotCount,
        coreTotal: extStats.total,
        dmarc: scanRes.dmarcPolicy ?? 'No DMARC',
        spfSummary: `SPF ${spfAudit.lookupCount}/10 (${spfAudit.status})`,
        tier: icp.priorityTier,
        fitScore: icp.fitScore,
        estFloor: formatUsdFloorRange(icp.estAnnualFootprintUsd),
      };
    }

    return null;
  }, [
    hoveredNodeId,
    isDraggingCanvas,
    zoomPct,
    stageWidth,
    hudInsets,
    results,
    activeLensMode,
    effectivePlaybook,
    icpAnalytics.assessmentsByHost,
    worldToScreen,
  ]);

  const isCompactHud = stageWidth < 1040;
  const fullStatusTitle = isScanning
    ? 'Live DoH Resolving'
    : isSnapshot
      ? snapshotDateLabel
        ? `Verified Snapshot · ${snapshotDateLabel}`
        : 'Verified Snapshot'
      : 'Live DoH Verified';
  const statusPillLabel = isScanning
    ? 'Live DoH'
    : isSnapshot
      ? 'Snapshot'
      : 'Live DoH';
  const extraVerifyCount = Math.max(0, graphSummary.vendorCount - graphSummary.batchCoreCount);

  return (
    <div
      className="obs-stage"
      data-hud-mode={hudInsets.docked ? 'docked' : 'floating'}
      aria-label="Interactive DNS Signal Topology Observatory"
    >
      {/* Stage Extension Blind-Spot % Telemetry Strip */}
      {blindSpotSummary.total > 0 && (
        <div className="obs-xray-strip" aria-label="Extension blind-spot telemetry readout">
          <div className="obs-xray-metric">
            <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '8px' }}>
              <span className="obs-blindspot-pct">{blindSpotSummary.blindSpotPct}%</span>
              <span style={{ color: 'var(--bts-ink-primary)', fontWeight: 500 }}>
                invisible to browser extensions
              </span>
              <span className="obs-blindspot-badge">
                {blindSpotSummary.blindSpotCount}/{blindSpotSummary.total} DNS-only
              </span>
            </span>
            <span className="bts-mono bts-muted" style={{ fontSize: '0.72rem' }}>
              {blindSpotSummary.scopeText}
              {isSnapshot && snapshotDateLabel ? ` · ${snapshotDateLabel}` : ''}
            </span>
          </div>

          <div className="obs-blindspot-meter">
            <div className="obs-blindspot-track" aria-hidden="true">
              <div
                className="obs-blindspot-fill"
                style={{ ['--pct' as string]: (blindSpotSummary.blindSpotPct / 100).toFixed(4) }}
              />
              <div
                className="obs-blindspot-fill is-partial"
                style={{ ['--pct' as string]: (blindSpotSummary.partialPct / 100).toFixed(4) }}
              />
            </div>
            <div className="obs-blindspot-legend">
              <span>DNS-Only ({blindSpotSummary.blindSpotCount})</span>
              <span>Partial DOM/Script ({blindSpotSummary.partialCount})</span>
            </div>
          </div>
        </div>
      )}

      <div className="obs-stage-canvas">
        <div ref={stageRef} className="obs-canvas-viewport">
          <canvas
            ref={canvasRef}
            aria-label={`Interactive DNS signal topology graph showing ${graphSummary.accountCount} accounts and ${graphSummary.vendorCount} vendors`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              if (dragRef.current.mode === 'none') {
                setHoveredNodeId(null);
              }
            }}
            onDoubleClick={handleDoubleClick}
          />

          {/* Viewport-Clamped Hover Telemetry Lens */}
          {hoverTelemetry && (
            <div
              className="obs-hover-lens"
              role="status"
              aria-live="polite"
              style={{
                left: `${Math.round(hoverTelemetry.left)}px`,
                top: `${Math.round(hoverTelemetry.top)}px`,
                width: '264px',
              }}
            >
              {hoverTelemetry.kind === 'vendor' ? (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <span className="bts-cat-dot" data-cat={hoverTelemetry.category} aria-hidden="true" />
                      <strong className="bts-truncate">{hoverTelemetry.name}</strong>
                    </span>
                    <span
                      className={
                        hoverTelemetry.isPartial ? 'bts-badge bts-mono' : 'obs-blindspot-badge'
                      }
                    >
                      {hoverTelemetry.isPartial ? 'Partial DOM' : 'Hidden from extensions'}
                    </span>
                  </div>
                  <small>
                    {hoverTelemetry.categoryLabel} · {hoverTelemetry.recordTypes}
                  </small>
                  <small>
                    Seen in {hoverTelemetry.overlapCount}/{hoverTelemetry.totalAccounts}{' '}
                    {hoverTelemetry.totalAccounts === 1 ? 'account' : 'accounts'} · Est.{' '}
                    {hoverTelemetry.estTier}
                  </small>
                  {hoverTelemetry.note && (
                    <span
                      style={{
                        fontSize: '0.71rem',
                        color: 'var(--bts-ink-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {hoverTelemetry.note}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                    }}
                  >
                    <strong className="bts-truncate">{hoverTelemetry.host}</strong>
                    <span className="obs-blindspot-badge">
                      {hoverTelemetry.blindSpotPct}% DNS-only
                    </span>
                  </div>
                  <small>
                    {hoverTelemetry.vendorCount} vendors · {hoverTelemetry.dmarc} · {hoverTelemetry.spfSummary}
                  </small>
                  <small>
                    ICP {hoverTelemetry.tier} ({hoverTelemetry.fitScore}/100) · Est.{' '}
                    {hoverTelemetry.estFloor}
                  </small>
                  <small style={{ color: 'var(--bts-signal-bright)' }}>
                    {hoverTelemetry.blindSpotCount}/{hoverTelemetry.coreTotal} hidden from extensions · Click to inspect
                  </small>
                </>
              )}
            </div>
          )}
        </div>

        {/* Top HUD (Docked at <= 860px stage width; Floating single-row with measured safe area above) */}
        <div ref={hudTopRef} className="obs-hud-top">
          <div className="obs-hud-group">
            <div
              className="obs-hud-pill bts-mono"
              title={`${fullStatusTitle} · ${graphSummary.accountCount} accounts · ${graphSummary.batchCoreCount} core vendors${extraVerifyCount > 0 ? ` (+${extraVerifyCount} site verification)` : ''}`}
            >
              <span
                className={`bts-status-dot ${
                  isScanning ? 'is-warn' : isSnapshot ? 'is-warn' : 'is-ok'
                }`}
                aria-hidden="true"
              />
              <span style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}>
                {statusPillLabel}
              </span>
              <span className="bts-subtle">·</span>
              <span>{graphSummary.accountCount} acc</span>
              <span className="bts-subtle">·</span>
              <span>{graphSummary.batchCoreCount} core</span>
            </div>

            <button
              type="button"
              className="bts-btn bts-btn-signal bts-btn-sm"
              onClick={onLiveRescan}
              disabled={isScanning}
              style={{ pointerEvents: 'auto' }}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>{isCompactHud ? 'Re-Scan' : 'Live Re-Scan'}</span>
            </button>
          </div>

          <div className="obs-hud-group">
            <div className="obs-canvas-lens" role="group" aria-label="Canvas visibility lens">
              <button
                type="button"
                className={`obs-canvas-lens-btn${activeLensMode === 'all' ? ' is-active' : ''}`}
                aria-pressed={activeLensMode === 'all'}
                onClick={() => setLensFilter('all')}
              >
                All signals
              </button>
              <button
                type="button"
                className={`obs-canvas-lens-btn${activeLensMode === 'blind-spot' ? ' is-active' : ''}`}
                aria-pressed={activeLensMode === 'blind-spot'}
                onClick={() => setLensFilter('blind-spot')}
                title="Dim partial DOM/script vendors to 18% and illuminate DNS-only blind-spot signals"
              >
                Blind-spot only
              </button>
              <button
                type="button"
                className={`obs-canvas-lens-btn${activeLensMode === 'icp-match' ? ' is-active' : ''}`}
                aria-pressed={activeLensMode === 'icp-match'}
                onClick={() => setLensFilter('icp-match')}
                title={`Illuminate vendors and Hot accounts matching ${effectivePlaybook.name}`}
              >
                ICP matches
              </button>
            </div>

            <div className="bts-segmented" role="tablist" aria-label="Topology graph layout">
              <button
                type="button"
                role="tab"
                aria-selected={layoutMode === 'bipartite-force'}
                className={`bts-segmented-btn${layoutMode === 'bipartite-force' ? ' is-active' : ''}`}
                onClick={() => setLayoutMode('bipartite-force')}
              >
                {isCompactHud ? 'Force' : 'Topology Force'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={layoutMode === 'category-orbit'}
                className={`bts-segmented-btn${layoutMode === 'category-orbit' ? ' is-active' : ''}`}
                onClick={() => setLayoutMode('category-orbit')}
              >
                {isCompactHud ? 'Rings' : 'Category Rings'}
              </button>
            </div>

            <div className="obs-hud-zoom" role="group" aria-label="Topology graph zoom controls">
              <button
                type="button"
                onClick={() => adjustZoom(1 / 1.18)}
                aria-label="Zoom out topology graph"
                title="Zoom out"
              >
                <Minus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  fitCameraToGraph();
                  renderFrame(performance.now());
                }}
                aria-label={`Fit topology graph to view (current zoom ${zoomPct}%)`}
                title="Fit to view (0)"
                className="bts-mono"
                style={{ width: '42px', fontSize: '0.7rem' }}
              >
                {zoomPct}%
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(1.18)}
                aria-label="Zoom in topology graph"
                title="Zoom in"
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Wire / Filter HUD (Docked at <= 860px stage width; Floating with measured safe area above) */}
        <div ref={hudBottomRef} className="obs-hud-bottom">
          {wireHudInfo ? (
            <div
              className="obs-hud-pill"
              style={{ maxWidth: 'min(100%, 740px)', flexWrap: 'wrap', gap: '8px' }}
            >
              {wireHudInfo.kind === 'account' ? (
                <>
                  <span className="bts-mono" style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
                    {wireHudInfo.host}
                  </span>
                  <span className="bts-badge bts-mono">{wireHudInfo.vendorCount} vendors</span>
                  <span className="bts-badge bts-mono">Maturity {wireHudInfo.maturity}</span>
                  <span className="bts-badge bts-mono">{wireHudInfo.dmarc}</span>
                  {wireHudInfo.leadExcerpt && (
                    <span
                      className="bts-mono bts-truncate"
                      style={{ maxWidth: '240px', fontSize: '0.7rem', color: 'var(--bts-ink-muted)' }}
                      title={wireHudInfo.leadExcerpt}
                    >
                      {wireHudInfo.leadVendor}: {wireHudInfo.leadExcerpt}
                    </span>
                  )}
                  {compareAnchorHost && (
                    <span className="bts-badge bts-badge-signal bts-mono">
                      Shift+Click 2nd account to compare with {compareAnchorHost}
                    </span>
                  )}
                  <button
                    type="button"
                    className="bts-btn bts-btn-secondary bts-btn-sm"
                    onClick={() => onInspectHost(wireHudInfo.host)}
                  >
                    Inspect {wireHudInfo.host}
                  </button>
                  {lockedNodeId && (
                    <button
                      type="button"
                      className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
                      onClick={() => {
                        setLockedNodeId(null);
                        setCompareAnchorHost(null);
                      }}
                      aria-label="Clear locked graph focus"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span className="bts-cat-dot" data-cat={wireHudInfo.category} aria-hidden="true" />
                  <span style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
                    {wireHudInfo.name}
                  </span>
                  <span className="bts-badge bts-mono" data-cat={wireHudInfo.category}>
                    {wireHudInfo.overlapCount}/{wireHudInfo.totalAccounts} accounts (
                    {Math.round((wireHudInfo.overlapCount / wireHudInfo.totalAccounts) * 100)}%)
                  </span>
                  <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
                    {wireHudInfo.accounts.slice(0, 5).map((acc) => (
                      <button
                        key={acc.host}
                        type="button"
                        className="bts-chip bts-mono"
                        style={{ height: '24px', fontSize: '0.7rem' }}
                        onClick={() => onInspectHost(acc.host)}
                        title={`${acc.recordTypes.join('/')}: ${acc.excerpt}`}
                      >
                        {acc.host}
                      </button>
                    ))}
                  </span>
                  {wireHudInfo.leadExcerpt && (
                    <span
                      className="bts-mono bts-truncate"
                      style={{ maxWidth: '220px', fontSize: '0.7rem', color: 'var(--bts-ink-muted)' }}
                      title={wireHudInfo.leadExcerpt}
                    >
                      {wireHudInfo.leadExcerpt}
                    </span>
                  )}
                  {lockedNodeId && (
                    <button
                      type="button"
                      className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
                      onClick={() => setLockedNodeId(null)}
                      aria-label="Clear vendor slice"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="obs-hud-group" role="group" aria-label="Filter topology by spectral category">
              <button
                type="button"
                className={`bts-chip${activeCategory === 'all' ? ' is-active' : ''}`}
                onClick={() => setCategoryFilter('all')}
              >
                All ({graphSummary.vendorCount})
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-cat={cat}
                  className={`bts-chip${activeCategory === cat ? ' is-active' : ''}`}
                  onClick={() => setCategoryFilter(activeCategory === cat ? 'all' : cat)}
                >
                  <span className="bts-cat-dot" data-cat={cat} aria-hidden="true" />
                  <span>
                    {CATEGORY_META[cat].shortLabel} {graphSummary.catCounts[cat]}
                  </span>
                </button>
              ))}
            </div>
          )}

          {!wireHudInfo && (
            <div className="obs-hud-pill obs-hud-hint bts-mono" style={{ fontSize: '0.7rem' }}>
              <Maximize2 size={11} aria-hidden="true" />
              <span>Hover isolates · Click inspects · Shift+Click compares</span>
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Accessible Keyboard Account Strip + Quick Vendor Search */}
      <div className="obs-node-strip" role="toolbar" aria-label="Keyboard topology account navigator">
        {graphSummary.accounts.map((host) => {
          const nodeId = `acc:${host}`;
          const isSelected = lockedNodeId === nodeId || activeHost === host;
          return (
            <button
              key={host}
              type="button"
              className={`bts-chip bts-mono${isSelected ? ' is-active' : ''}`}
              aria-pressed={isSelected}
              onFocus={() => setHoveredNodeId(nodeId)}
              onBlur={() => setHoveredNodeId((prev) => (prev === nodeId ? null : prev))}
              onClick={(e) => {
                if (e.shiftKey) {
                  if (compareAnchorHost && compareAnchorHost !== host) {
                    const a = compareAnchorHost;
                    setCompareAnchorHost(null);
                    onCompareHosts(a, host);
                  } else {
                    setCompareAnchorHost(host);
                    setLockedNodeId(nodeId);
                  }
                } else {
                  setLockedNodeId(nodeId);
                  onInspectHost(host);
                }
              }}
            >
              {host}
            </button>
          );
        })}

        <button
          type="button"
          className="bts-chip"
          style={{ marginLeft: 'auto', flexShrink: 0 }}
          onClick={() => {
            if (onOpenCommandPalette) {
              onOpenCommandPalette();
            } else {
              window.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })
              );
            }
          }}
        >
          <Search size={12} aria-hidden="true" />
          <kbd className="bts-kbd">⌘K</kbd>
          <span>Search vendors</span>
        </button>
      </div>

      {children}
    </div>
  );
}

export default SignalTopologyCanvas;
