import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  GitCompareArrows,
  Grid3x3,
  History,
  ImageDown,
  LayoutList,
  Pin,
  RefreshCw,
  Save,
  Search,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BatchRow,
  Category,
  DnsRecordType,
  DomainScanResult,
  DomainStatus,
  GroupedSignal,
  ParsedSheet,
  SavedSnapshot,
  SnapshotDiff,
  StackComparison,
  ThemeMode,
  ViewMode,
} from '../engine/types';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  TOTAL_VENDOR_COUNT,
} from '../engine/vendorCatalog';
import { getDetectedVendors, getOwnBrandSignals } from '../engine/domainSignals';
import {
  computeBatchMaturityRollup,
  computeMaturityScorecard,
} from '../engine/maturityScoring';
import {
  compareAccounts,
  pickDefaultComparePair,
} from '../engine/stackCompare';
import {
  clearAllSnapshots,
  deleteSavedSnapshot,
  diffScanResults,
  listSavedSnapshots,
  saveSnapshot,
  togglePinSnapshot,
} from '../engine/snapshotStore';
import {
  formatHumanUtcDate,
  formatHumanUtcDateTime,
} from '../engine/outreachTemplates';
import { buildExportCsv, triggerCsvDownload } from '../engine/csvParser';
import { GlassSelect } from './GlassSelect';
import { ForensicInspectorRail } from './ForensicInspectorRail';

export interface ActiveSnapshotDiffState {
  baselineLabel: string;
  baselineUtc: string;
  diff: SnapshotDiff;
}

export interface IntelligenceWorkbenchProps {
  rows: BatchRow[];
  results: Record<string, DomainScanResult>;
  sheet: ParsedSheet;
  /** True when showing the bundled verified snapshot on initial boot. */
  isSnapshot?: boolean;
  /** Backwards-compatible alias for isSnapshot. */
  isSample?: boolean;
  /** True while a live browser DoH batch scan is running. */
  isScanning?: boolean;
  /** Unique hosts deferred beyond the current 10-host browser slice. */
  deferredHosts?: string[];
  /** Controlled or uncontrolled workbench view mode. */
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  /** Controlled forensic inspector synchronization. */
  inspectedHost?: string | null;
  inspectedRecordType?: DnsRecordType | 'ALL';
  onInspectHost?: (
    host: string | null,
    recordType?: DnsRecordType | 'ALL'
  ) => void;
  /** Controlled Compare A vs B account pair. */
  comparePair?: [string, string] | null;
  onComparePairChange?: (pair: [string, string]) => void;
  /** Open Brief Export modal for a single account or a Compare A vs B plate. */
  onOpenBrief: (
    target?: DomainScanResult,
    comparison?: StackComparison
  ) => void;
  /** Optional custom CSV download handler. */
  onExportCsv?: (filteredRows: BatchRow[]) => void;
  /** Re-query only timed-out or partial-failure hosts and merge cleanly. */
  onRetryFailed?: (failedHosts: string[]) => void;
  /** Scan the next 10 deferred unique hosts. */
  onScanNextSlice?: () => void;
  /** Re-scan the currently loaded batch live via browser DoH. */
  onLiveRescan?: () => void;
  /** Optional quick sample loader (e.g. from CSV Studio empty state). */
  onRunSample?: () => void;
  /** Optional controlled snapshot history list & handlers. */
  snapshots?: SavedSnapshot[];
  activeSnapshotDiff?: ActiveSnapshotDiffState | null;
  onLoadSnapshot?: (snapshot: SavedSnapshot) => void;
  onRescanAndDiffSnapshot?: (snapshot: SavedSnapshot) => void;
  onClearSnapshotDiff?: () => void;
  /** Optional synchronized category filter. */
  activeCategory?: Category | 'all';
  onCategoryChange?: (category: Category | 'all') => void;
  theme?: ThemeMode;
}

type CategoryFilter = 'all' | Category;

const VIEW_TABS: ReadonlyArray<{
  id: ViewMode;
  label: string;
  keyHint: string;
}> = [
  { id: 'table', label: 'Ledger', keyHint: '1' },
  { id: 'heatmap', label: 'Matrix', keyHint: '2' },
  { id: 'compare', label: 'Compare', keyHint: '3' },
  { id: 'diff', label: 'Rejoin', keyHint: '4' },
];

const DEFAULT_MATRIX_PAGE_SIZE = 10;

function fallbackCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

async function copyTextReliable(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return fallbackCopy(text);
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]);
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function signedDelta(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `${n}`;
  return '0';
}

function dmarcPillClass(policy: DomainScanResult['dmarcPolicy']): string {
  if (policy === 'p=reject') return 'wb-auth-pill is-reject';
  if (policy === 'p=quarantine') return 'wb-auth-pill is-quarantine';
  return 'wb-auth-pill is-none';
}

function resolveRowStatus(
  row: BatchRow,
  res: DomainScanResult | undefined,
  deferredSet: Set<string>,
  isScanning: boolean,
  hasAnyResults: boolean
): DomainStatus | 'Resolving' {
  if (row.isInvalid) return 'Invalid';
  if (deferredSet.has(row.host) || res?.status === 'Deferred') return 'Deferred';
  if (res) return res.status;
  if (isScanning) return 'Resolving';
  return hasAnyResults ? 'Deferred' : 'No signal';
}

function statusBadgeInfo(
  status: DomainStatus | 'Resolving',
  failedCount: number
): { label: string; className: string } {
  switch (status) {
    case 'Match':
      return { label: 'Match', className: 'bts-badge bts-badge-ok' };
    case 'Partial match':
      return {
        label:
          failedCount > 0
            ? `Partial match (${failedCount} failed)`
            : 'Partial match',
        className: 'bts-badge bts-badge-warn',
      };
    case 'No signal':
      return { label: 'No signal', className: 'bts-badge bts-badge-neutral' };
    case 'Inconclusive':
      return {
        label: 'Inconclusive (Timeout)',
        className: 'bts-badge bts-badge-err',
      };
    case 'Domain not found':
      return {
        label: 'Domain not found',
        className: 'bts-badge bts-badge-neutral',
      };
    case 'Deferred':
      return {
        label: 'Deferred (10-host slice)',
        className: 'bts-badge bts-badge-warn',
      };
    case 'Invalid':
      return { label: 'Invalid', className: 'bts-badge bts-badge-err' };
    case 'Resolving':
      return { label: 'Resolving...', className: 'bts-badge bts-badge-signal' };
  }
}

interface MatrixHoverInfo {
  host: string;
  vendor: string;
  category: Category;
  status: DomainStatus;
  signal?: GroupedSignal;
}

interface RejoinBridgeGeometry {
  width: number;
  height: number;
  links: Array<{
    key: string;
    host: string;
    isDup: boolean;
    isErr: boolean;
    inY: number;
    outY: number;
    primaryY: number;
  }>;
}

export function IntelligenceWorkbench({
  rows,
  results,
  sheet,
  isSnapshot,
  isSample,
  isScanning = false,
  deferredHosts = [],
  viewMode,
  onViewModeChange,
  inspectedHost,
  inspectedRecordType,
  onInspectHost,
  comparePair,
  onComparePairChange,
  onOpenBrief,
  onExportCsv,
  onRetryFailed,
  onScanNextSlice,
  onLiveRescan,
  onRunSample,
  snapshots,
  activeSnapshotDiff,
  onLoadSnapshot,
  onRescanAndDiffSnapshot,
  onClearSnapshotDiff,
  activeCategory,
  onCategoryChange,
}: IntelligenceWorkbenchProps) {
  const wbId = useId();
  const isSnapshotMode = Boolean(isSnapshot ?? isSample);

  // Controlled / uncontrolled states
  const [internalView, setInternalView] = useState<ViewMode>('table');
  const currentView = viewMode ?? internalView;
  const setView = useCallback(
    (next: ViewMode) => {
      setInternalView(next);
      onViewModeChange?.(next);
    },
    [onViewModeChange]
  );

  const [internalCat, setInternalCat] = useState<CategoryFilter>('all');
  const currentCat: CategoryFilter = activeCategory ?? internalCat;
  const setCat = useCallback(
    (next: CategoryFilter) => {
      setInternalCat(next);
      onCategoryChange?.(next);
    },
    [onCategoryChange]
  );

  const [internalInspectedHost, setInternalInspectedHost] = useState<string | null>(
    null
  );
  const [internalRecordType, setInternalRecordType] = useState<
    DnsRecordType | 'ALL'
  >('ALL');

  const isInspectorControlled = inspectedHost !== undefined;
  const currentInspectedHost = isInspectorControlled
    ? inspectedHost
    : internalInspectedHost;
  const currentRecordType: DnsRecordType | 'ALL' =
    inspectedRecordType ?? internalRecordType;

  const inspectHost = useCallback(
    (host: string | null, recordType: DnsRecordType | 'ALL' = 'ALL') => {
      if (!isInspectorControlled) {
        setInternalInspectedHost(host);
      }
      setInternalRecordType(recordType);
      onInspectHost?.(host, recordType);
    },
    [isInspectorControlled, onInspectHost]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [matrixPage, setMatrixPage] = useState(0);
  const [matrixPageSize, setMatrixPageSize] = useState(DEFAULT_MATRIX_PAGE_SIZE);
  const [matrixHover, setMatrixHover] = useState<MatrixHoverInfo | null>(null);
  const [activeDiffHost, setActiveDiffHost] = useState<string | null>(null);
  const matrixPaneRef = useRef<HTMLDivElement | null>(null);

  // History snapshots popover
  const [historyOpen, setHistoryOpen] = useState(false);
  const [localSnapshots, setLocalSnapshots] = useState<SavedSnapshot[]>(() =>
    listSavedSnapshots()
  );
  const [localSnapshotDiff, setLocalSnapshotDiff] =
    useState<ActiveSnapshotDiffState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const historyWrapRef = useRef<HTMLDivElement | null>(null);
  const historyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ledgerHostRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);

  // Rejoin dynamic measurement refs
  const rejoinGridRef = useRef<HTMLDivElement | null>(null);
  const rejoinBridgeRef = useRef<HTMLDivElement | null>(null);
  const rejoinInRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rejoinOutRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [bridgeGeom, setBridgeGeom] = useState<RejoinBridgeGeometry>({
    width: 104,
    height: 0,
    links: [],
  });

  // Internal compare pair fallback
  const [internalComparePair, setInternalComparePair] = useState<
    [string, string] | null
  >(null);

  const effectiveSnapshots = snapshots ?? localSnapshots;
  const effectiveSnapshotDiff = activeSnapshotDiff ?? localSnapshotDiff;

  useEffect(() => {
    if (!snapshots) {
      setLocalSnapshots(listSavedSnapshots());
    }
  }, [snapshots, results, historyOpen]);

  // Close history popover on outside click or Escape
  useEffect(() => {
    if (!historyOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        historyWrapRef.current &&
        !historyWrapRef.current.contains(event.target as Node)
      ) {
        setHistoryOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHistoryOpen(false);
        historyTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [historyOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const triggerCopy = useCallback(async (key: string, text: string) => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    }
  }, []);

  // Derive deferred hosts strictly separated from scanned hosts
  const deferredSet = useMemo(() => {
    const set = new Set<string>(deferredHosts);
    const hasResults = Object.keys(results).length > 0;
    for (const host of sheet.uniqueHosts) {
      const res = results[host];
      if (res?.status === 'Deferred') {
        set.add(host);
      } else if (!res && hasResults && !isScanning) {
        set.add(host);
      }
    }
    return set;
  }, [deferredHosts, sheet.uniqueHosts, results, isScanning]);

  const deferredList = useMemo(
    () => sheet.uniqueHosts.filter((h) => deferredSet.has(h)),
    [sheet.uniqueHosts, deferredSet]
  );

  // Scanned unique results (strictly excluding deferred & invalid hosts)
  const scannedResults = useMemo(() => {
    const list: DomainScanResult[] = [];
    for (const host of sheet.uniqueHosts) {
      if (deferredSet.has(host)) continue;
      const res = results[host];
      if (res && res.status !== 'Deferred' && res.status !== 'Invalid') {
        list.push(res);
      }
    }
    return list;
  }, [sheet.uniqueHosts, deferredSet, results]);

  // Precompute maturity scorecards for all scanned hosts
  const scorecardsByHost = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeMaturityScorecard>>();
    for (const res of scannedResults) {
      map.set(res.normalizedHost || res.host, computeMaturityScorecard(res));
    }
    return map;
  }, [scannedResults]);

  // Snapshot host diff lookup map
  const hostDiffByHost = useMemo(() => {
    const map = new Map<
      string,
      SnapshotDiff['hostDiffs'][number]
    >();
    if (!effectiveSnapshotDiff) return map;
    for (const item of effectiveSnapshotDiff.diff.hostDiffs) {
      map.set(item.host, item);
    }
    return map;
  }, [effectiveSnapshotDiff]);

  // KPI metrics (strictly over scanned hosts, NEVER poisoned by deferred rows or timeouts)
  const kpis = useMemo(() => {
    const scannedCount = scannedResults.length;
    let matchedCount = 0;
    let partialCount = 0;
    let totalDetections = 0;
    let ownBrandCount = 0;
    const uniqueVendorSet = new Set<string>();
    const failedHosts: string[] = [];
    let inconclusiveCount = 0;
    let partialFailedCount = 0;
    const resolvedLatencies: number[] = [];
    const resolvers = new Set<string>();
    let dmarcRejectCount = 0;
    let dmarcQuarantineCount = 0;
    let resolvedCount = 0;

    for (const res of scannedResults) {
      const host = res.normalizedHost || res.host;
      if (res.status === 'Match' || res.status === 'Partial match') {
        matchedCount += 1;
      }
      if (res.status === 'Partial match') {
        partialCount += 1;
      }
      if (res.status === 'Inconclusive') {
        inconclusiveCount += 1;
        failedHosts.push(host);
      } else {
        resolvedCount += 1;
        if (res.failedSources.length > 0) {
          partialFailedCount += 1;
          failedHosts.push(host);
        }
        if (res.latencyMs > 0 && res.resolverUsed !== 'none') {
          resolvedLatencies.push(res.latencyMs);
        }
        if (res.fromCache) {
          resolvers.add('cache');
        } else if (res.resolverUsed !== 'none') {
          resolvers.add(res.resolverUsed);
        }
        if (res.dmarcPolicy === 'p=reject') dmarcRejectCount += 1;
        else if (res.dmarcPolicy === 'p=quarantine') dmarcQuarantineCount += 1;
      }

      const vendors = getDetectedVendors(res);
      totalDetections += vendors.length;
      for (const v of vendors) uniqueVendorSet.add(v.name);
      ownBrandCount += getOwnBrandSignals(res).length;
    }

    const rollup = computeBatchMaturityRollup(scannedResults);
    const medianDoH = computeMedian(resolvedLatencies);
    const dmarcEnforcedCount = dmarcRejectCount + dmarcQuarantineCount;
    const resolverLabel =
      resolvers.size === 0
        ? 'No resolver response'
        : resolvers.size === 1
          ? Array.from(resolvers)[0]
          : 'dns.google / 1.1.1.1';

    return {
      scannedCount,
      resolvedCount,
      matchedCount,
      partialCount,
      uniqueVendorCount: uniqueVendorSet.size,
      totalDetections,
      ownBrandCount,
      avgAiReadiness: rollup.avgAiReadiness,
      aiNativeCount: rollup.aiNativeCount,
      dmarcEnforcedCount,
      dmarcRejectCount,
      dmarcQuarantineCount,
      medianDoH,
      resolverLabel,
      failedHosts,
      inconclusiveCount,
      partialFailedCount,
      lookupsSaved: sheet.duplicateRows,
    };
  }, [scannedResults, sheet.duplicateRows]);

  // Category chip counts across scanned unique hosts
  const categoryHostCounts = useMemo(() => {
    const counts: Record<Category, number> = {
      ai: 0,
      crm: 0,
      security: 0,
      cloud: 0,
      workspace: 0,
    };
    for (const res of scannedResults) {
      const vendors = getDetectedVendors(res);
      for (const cat of CATEGORY_ORDER) {
        if (vendors.some((v) => v.category === cat)) {
          counts[cat] += 1;
        }
      }
    }
    return counts;
  }, [scannedResults]);

  // Filtered rows with REAL per-row category filtering (0-match rows hidden when category active)
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hasAnyResults = Object.keys(results).length > 0;

    return rows.filter((row) => {
      const res = row.host ? results[row.host] : undefined;
      const vendors = res ? getDetectedVendors(res) : [];
      const rowStatus = resolveRowStatus(
        row,
        res,
        deferredSet,
        isScanning,
        hasAnyResults
      );

      if (currentCat !== 'all') {
        const hasCatMatch = vendors.some((v) => v.category === currentCat);
        if (!hasCatMatch) return false;
      }

      if (!q) return true;

      if (row.rawDomain.toLowerCase().includes(q)) return true;
      if (row.host.toLowerCase().includes(q)) return true;
      if (rowStatus.toLowerCase().includes(q)) return true;
      if (res?.dmarcPolicy?.toLowerCase().includes(q)) return true;
      if (vendors.some((v) => v.name.toLowerCase().includes(q))) return true;
      for (const val of Object.values(row.extraColumns)) {
        if (val.toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [rows, results, deferredSet, isScanning, currentCat, searchQuery]);

  // Ledger keyboard J/K navigation (strictly ignores inputs/modals)
  useEffect(() => {
    if (currentView !== 'table') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      if (event.key !== 'j' && event.key !== 'J' && event.key !== 'k' && event.key !== 'K') {
        return;
      }
      const buttons = ledgerHostRefs.current.filter(
        (el): el is HTMLButtonElement => Boolean(el)
      );
      if (buttons.length === 0) return;

      event.preventDefault();
      const activeIdx = buttons.findIndex((el) => el === document.activeElement);
      let nextIdx: number;
      if (event.key === 'j' || event.key === 'J') {
        nextIdx = activeIdx < 0 ? 0 : Math.min(buttons.length - 1, activeIdx + 1);
      } else {
        nextIdx = activeIdx < 0 ? buttons.length - 1 : Math.max(0, activeIdx - 1);
      }
      buttons[nextIdx]?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentView, filteredRows.length]);

  // Matrix vendor columns & host rows
  const matrixData = useMemo(() => {
    const uniqueVisibleHosts: string[] = [];
    const seen = new Set<string>();
    for (const row of filteredRows) {
      if (!row.host || row.isInvalid || deferredSet.has(row.host) || seen.has(row.host)) {
        continue;
      }
      if (results[row.host]) {
        seen.add(row.host);
        uniqueVisibleHosts.push(row.host);
      }
    }

    const vendorCounts = new Map<string, { name: string; category: Category; count: number }>();
    for (const host of uniqueVisibleHosts) {
      const res = results[host];
      if (!res) continue;
      for (const sig of getDetectedVendors(res)) {
        if (sig.category === 'auth') continue;
        if (currentCat !== 'all' && sig.category !== currentCat) continue;
        const prev = vendorCounts.get(sig.name);
        if (prev) {
          prev.count += 1;
        } else {
          vendorCounts.set(sig.name, {
            name: sig.name,
            category: sig.category,
            count: 1,
          });
        }
      }
    }

    const vendors = Array.from(vendorCounts.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const rankDiff = CATEGORY_META[a.category].rank - CATEGORY_META[b.category].rank;
      return rankDiff !== 0 ? rankDiff : a.name.localeCompare(b.name);
    });

    return { hosts: uniqueVisibleHosts, vendors };
  }, [filteredRows, deferredSet, results, currentCat]);

  // Dynamically measure available Matrix container width so every page fits edge-to-edge with 0 column clipping
  useEffect(() => {
    if (currentView !== 'heatmap') return;
    const el = matrixPaneRef.current;
    if (!el) return;

    const computePageSize = (width: number) => {
      if (width <= 0) return;
      const next = Math.max(4, Math.min(10, Math.floor((width - 210) / 118)));
      setMatrixPageSize((prev) => (prev === next ? prev : next));
    };

    computePageSize(el.getBoundingClientRect().width);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) {
          computePageSize(entry.contentRect.width);
        }
      });
      observer.observe(el);
    }
    const onResize = () => computePageSize(el.getBoundingClientRect().width);
    window.addEventListener('resize', onResize);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [currentView, currentInspectedHost]);

  const matrixTotalPages = Math.max(
    1,
    Math.ceil(matrixData.vendors.length / matrixPageSize)
  );
  const clampedMatrixPage = Math.min(matrixPage, matrixTotalPages - 1);
  const matrixStartIdx = clampedMatrixPage * matrixPageSize;
  const matrixEndIdx = Math.min(
    matrixData.vendors.length,
    matrixStartIdx + matrixPageSize
  );
  const visibleMatrixVendors = useMemo(
    () => matrixData.vendors.slice(matrixStartIdx, matrixEndIdx),
    [matrixData.vendors, matrixStartIdx, matrixEndIdx]
  );

  useEffect(() => {
    setMatrixPage(0);
  }, [currentCat, searchQuery]);

  useEffect(() => {
    setMatrixPage((prev) => Math.min(prev, matrixTotalPages - 1));
  }, [matrixTotalPages]);

  // Compare A vs B setup
  const compareCandidates = useMemo(
    () =>
      scannedResults.filter(
        (r) => r.status !== 'Invalid' && r.status !== 'Deferred'
      ),
    [scannedResults]
  );

  const defaultPair = useMemo(() => {
    const picked = pickDefaultComparePair(compareCandidates);
    if (!picked) return null;
    return [
      picked[0].normalizedHost || picked[0].host,
      picked[1].normalizedHost || picked[1].host,
    ] as [string, string];
  }, [compareCandidates]);

  const resolvedComparePair = useMemo<[string, string] | null>(() => {
    const requested = comparePair ?? internalComparePair;
    if (
      requested &&
      results[requested[0]] &&
      results[requested[1]] &&
      requested[0] !== requested[1]
    ) {
      return requested;
    }
    return defaultPair;
  }, [comparePair, internalComparePair, results, defaultPair]);

  const setCompareHosts = useCallback(
    (next: [string, string]) => {
      setInternalComparePair(next);
      onComparePairChange?.(next);
    },
    [onComparePairChange]
  );

  const comparison = useMemo<StackComparison | null>(() => {
    if (!resolvedComparePair) return null;
    const resA = results[resolvedComparePair[0]];
    const resB = results[resolvedComparePair[1]];
    if (!resA || !resB) return null;
    return compareAccounts(resA, resB);
  }, [resolvedComparePair, results]);

  const compareSelectOptions = useMemo(
    () =>
      compareCandidates.map((res) => {
        const h = res.normalizedHost || res.host;
        const vendors = getDetectedVendors(res);
        return {
          value: h,
          label: h,
          meta: `${vendors.length} vendors · ${res.dmarcPolicy ?? 'No DMARC'}`,
        };
      }),
    [compareCandidates]
  );

  // Rejoin dynamic ResizeObserver measurement (ZERO hardcoded 76px drift!)
  useEffect(() => {
    if (currentView !== 'diff') return;
    const gridEl = rejoinGridRef.current;
    const bridgeEl = rejoinBridgeRef.current;
    if (!gridEl || !bridgeEl) return;

    const measure = () => {
      const bridgeRect = bridgeEl.getBoundingClientRect();
      if (bridgeRect.width <= 0 || bridgeRect.height <= 0) return;

      const primaryYByHost = new Map<string, number>();
      const measuredLinks: RejoinBridgeGeometry['links'] = [];

      filteredRows.forEach((row, idx) => {
        const inEl = rejoinInRefs.current[idx];
        const outEl = rejoinOutRefs.current[idx];
        if (!inEl || !outEl) return;
        const inRect = inEl.getBoundingClientRect();
        const outRect = outEl.getBoundingClientRect();
        const inY = inRect.top + inRect.height / 2 - bridgeRect.top;
        const outY = outRect.top + outRect.height / 2 - bridgeRect.top;
        if (row.host && !row.isInvalid && !primaryYByHost.has(row.host)) {
          primaryYByHost.set(row.host, inY);
        }
        const res = row.host ? results[row.host] : undefined;
        const isErr = row.isInvalid || res?.status === 'Inconclusive';
        measuredLinks.push({
          key: `link-${row.rowNumber}-${idx}`,
          host: row.host,
          isDup: row.isDuplicate,
          isErr,
          inY,
          outY,
          primaryY:
            row.host && primaryYByHost.has(row.host)
              ? primaryYByHost.get(row.host)!
              : inY,
        });
      });

      setBridgeGeom({
        width: Math.max(60, Math.round(bridgeRect.width)),
        height: Math.max(120, Math.round(bridgeRect.height)),
        links: measuredLinks,
      });
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measure());
      observer.observe(gridEl);
    }
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [currentView, filteredRows, results, currentInspectedHost]);

  const handleModeTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % VIEW_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + VIEW_TABS.length) % VIEW_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = VIEW_TABS.length - 1;
    else return;

    event.preventDefault();
    const target = VIEW_TABS[nextIdx];
    setView(target.id);
    modeTabRefs.current[nextIdx]?.focus();
  };

  const handleShiftCompare = useCallback(
    (clickedHost: string) => {
      const other =
        (currentInspectedHost &&
          currentInspectedHost !== clickedHost &&
          results[currentInspectedHost] &&
          currentInspectedHost) ||
        compareCandidates.find(
          (r) => (r.normalizedHost || r.host) !== clickedHost
        )?.normalizedHost ||
        compareCandidates.find((r) => r.host !== clickedHost)?.host;
      if (other) {
        setCompareHosts([other, clickedHost]);
        setView('compare');
      }
    },
    [currentInspectedHost, results, compareCandidates, setCompareHosts, setView]
  );

  const handleHostClick = useCallback(
    (event: React.MouseEvent, host: string) => {
      if (event.shiftKey) {
        event.preventDefault();
        handleShiftCompare(host);
        return;
      }
      inspectHost(currentInspectedHost === host ? null : host, 'ALL');
    },
    [handleShiftCompare, inspectHost, currentInspectedHost]
  );

  const handleDownloadCsv = useCallback(() => {
    if (onExportCsv) {
      onExportCsv(filteredRows);
      return;
    }
    const filteredSheet: ParsedSheet = {
      ...sheet,
      rows: filteredRows,
      totalRows: filteredRows.length,
    };
    const resultMap = new Map<string, DomainScanResult>(Object.entries(results));
    const csvText = buildExportCsv(filteredSheet, resultMap, {
      includeBom: true,
      deferredLabel: 'Deferred',
    });
    const baseName = sheet.sourceName
      .replace(/\.csv$/i, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .toLowerCase();
    triggerCsvDownload(csvText, `${baseName || 'bulktechstack'}-enriched.csv`);
  }, [onExportCsv, filteredRows, sheet, results]);

  const handleOpenPlate = useCallback(() => {
    if (currentView === 'compare' && comparison) {
      onOpenBrief(comparison.resultA, comparison);
      return;
    }
    const inspectedRes = currentInspectedHost
      ? results[currentInspectedHost]
      : undefined;
    const primaryRes =
      inspectedRes ??
      scannedResults.find((r) => r.status === 'Match') ??
      scannedResults[0];
    onOpenBrief(primaryRes);
  }, [currentView, comparison, currentInspectedHost, results, scannedResults, onOpenBrief]);

  const handleSaveCurrentSnapshot = useCallback(() => {
    if (scannedResults.length === 0) return;
    const subset: Record<string, DomainScanResult> = {};
    for (const res of scannedResults) {
      subset[res.normalizedHost || res.host] = res;
    }
    saveSnapshot({
      sourceName: sheet.sourceName,
      hosts: Object.keys(subset),
      results: subset,
    });
    setLocalSnapshots(listSavedSnapshots());
  }, [scannedResults, sheet.sourceName]);

  const handleDiffLocalSnapshot = useCallback(
    (snap: SavedSnapshot) => {
      const diff = diffScanResults(snap.results, results);
      setLocalSnapshotDiff({
        baselineLabel: snap.label,
        baselineUtc: snap.savedUtc,
        diff,
      });
      setHistoryOpen(false);
    },
    [results]
  );

  const handleClearDiff = useCallback(() => {
    setLocalSnapshotDiff(null);
    onClearSnapshotDiff?.();
  }, [onClearSnapshotDiff]);

  const inspectedResult =
    currentInspectedHost && results[currentInspectedHost]
      ? results[currentInspectedHost]
      : null;

  const inspectedRowExtras = useMemo(() => {
    if (!currentInspectedHost) return undefined;
    const match = rows.find((r) => r.host === currentInspectedHost);
    return match?.extraColumns;
  }, [rows, currentInspectedHost]);

  // First 2 non-domain extra CSV headers for compact Ledger/Rejoin display
  const extraCsvHeaders = useMemo(
    () => sheet.headers.filter((h) => h !== sheet.domainColumn).slice(0, 2),
    [sheet.headers, sheet.domainColumn]
  );

  const hasAnyResults = Object.keys(results).length > 0;
  const dmarcDenominator = Math.max(1, kpis.resolvedCount || kpis.scannedCount);
  const dmarcRatio = kpis.dmarcEnforcedCount / dmarcDenominator;

  return (
    <section
      id="workbench"
      className="wb-root"
      aria-label="RevOps DNS Intelligence Workbench"
    >
      {/* Stratum 1: 6 Hairline KPI Strip */}
      <div className="wb-kpi-strip" role="region" aria-label="Batch telemetry metrics">
        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">Accounts Matched</span>
          <span className="wb-kpi-value">
            {kpis.matchedCount} / {kpis.scannedCount}
          </span>
          <small>
            {deferredList.length > 0
              ? `${deferredList.length} deferred (10-host slice)`
              : kpis.partialCount > 0
                ? `${kpis.partialCount} partial match`
                : isSnapshotMode
                  ? 'Verified snapshot'
                  : 'Live DoH verified'}
          </small>
        </div>

        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">Unique Vendors</span>
          <span className="wb-kpi-value">
            {kpis.uniqueVendorCount} / {TOTAL_VENDOR_COUNT}
          </span>
          <small>
            {kpis.totalDetections} hits
            {kpis.ownBrandCount > 0 ? ` · ${kpis.ownBrandCount} own-brand excl.` : ' · 3rd-party'}
          </small>
        </div>

        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">AI Readiness</span>
          <span className="wb-kpi-value">{kpis.avgAiReadiness}%</span>
          <div className="wb-kpi-bar" aria-hidden="true">
            <div
              className="wb-kpi-bar-fill"
              style={
                {
                  '--fill': kpis.avgAiReadiness / 100,
                } as React.CSSProperties
              }
            />
          </div>
          <small>{kpis.aiNativeCount} AI-native (75+)</small>
        </div>

        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">DMARC Enforced</span>
          <span className="wb-kpi-value">
            {kpis.dmarcEnforcedCount} / {kpis.resolvedCount || kpis.scannedCount}
          </span>
          <div className="wb-kpi-bar" aria-hidden="true">
            <div
              className="wb-kpi-bar-fill"
              style={{ '--fill': dmarcRatio } as React.CSSProperties}
            />
          </div>
          <small>
            {kpis.dmarcRejectCount} reject · {kpis.dmarcQuarantineCount} quar.
          </small>
        </div>

        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">Median DoH (ms)</span>
          <span
            className="wb-kpi-value"
            style={
              kpis.inconclusiveCount > 0 && kpis.medianDoH === null
                ? { color: 'var(--bts-status-err)' }
                : undefined
            }
          >
            {kpis.medianDoH !== null ? `${kpis.medianDoH} ms` : '—'}
          </span>
          <small
            style={
              kpis.failedHosts.length > 0
                ? { color: 'var(--bts-status-warn)' }
                : undefined
            }
          >
            {kpis.failedHosts.length > 0
              ? `${kpis.failedHosts.length} timed out / partial`
              : kpis.resolverLabel}
          </small>
        </div>

        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">Lookups Saved</span>
          <span className="wb-kpi-value">{kpis.lookupsSaved}</span>
          <small>
            1x DoH / host · {sheet.totalRows}{' '}
            {sheet.totalRows === 1 ? 'row' : 'rows'}
          </small>
        </div>
      </div>

      {/* Stratum 2: Search, Spectral Category Filters, 4-Mode Switcher, History & Exports */}
      <div className="wb-controls">
        <div className="wb-controls-left">
          <div className="wb-search-wrap">
            <div className="bts-input-wrap">
              <span className="bts-input-icon" aria-hidden="true">
                <Search size={14} />
              </span>
              <input
                type="text"
                className="bts-input has-icon has-clear"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search host, vendor, DMARC..."
                aria-label="Filter workbench accounts and vendors"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="bts-input-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear workbench search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            className="wb-cat-filters"
            role="group"
            aria-label="Filter accounts by vendor category wavelength"
          >
            <button
              type="button"
              className={`bts-chip${currentCat === 'all' ? ' is-active' : ''}`}
              aria-pressed={currentCat === 'all'}
              onClick={() => setCat('all')}
            >
              All
              <span className="bts-mono bts-subtle">{rows.length}</span>
            </button>
            {CATEGORY_ORDER.map((cat) => {
              const active = currentCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`bts-chip${active ? ' is-active' : ''}`}
                  data-cat={cat}
                  aria-pressed={active}
                  onClick={() => setCat(active ? 'all' : cat)}
                >
                  <span className="bts-cat-dot" data-cat={cat} aria-hidden="true" />
                  {CATEGORY_META[cat].shortLabel}
                  <span className="bts-mono bts-subtle">
                    {categoryHostCounts[cat]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="wb-controls-right">
          {/* 4-Mode Arrow-Key Switcher */}
          <div
            className="bts-segmented"
            role="tablist"
            aria-label="Workbench view modes"
          >
            {VIEW_TABS.map((tab, idx) => {
              const selected = currentView === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    modeTabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${wbId}-mode-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`${wbId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  className={`bts-segmented-btn${selected ? ' is-active' : ''}`}
                  onClick={() => setView(tab.id)}
                  onKeyDown={(e) => handleModeTabKeyDown(e, idx)}
                >
                  {tab.id === 'table' && <LayoutList size={13} aria-hidden="true" />}
                  {tab.id === 'heatmap' && <Grid3x3 size={13} aria-hidden="true" />}
                  {tab.id === 'compare' && (
                    <GitCompareArrows size={13} aria-hidden="true" />
                  )}
                  {tab.id === 'diff' && <Split size={13} aria-hidden="true" />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Local History Snapshots Popover */}
          <div className="bts-popover-wrap" ref={historyWrapRef}>
            <button
              ref={historyTriggerRef}
              type="button"
              className="bts-popover-trigger"
              style={{ minWidth: 'auto', height: '32px', fontSize: '0.78rem' }}
              aria-haspopup="dialog"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((prev) => !prev)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <History size={13} aria-hidden="true" />
                <span>History</span>
                <span className="bts-mono bts-subtle">
                  ({effectiveSnapshots.length})
                </span>
              </span>
              <ChevronDown
                size={13}
                className="bts-popover-chevron"
                aria-hidden="true"
              />
            </button>

            {historyOpen && (
              <div
                className="bts-popover-menu is-right"
                style={{ minWidth: '310px', maxWidth: 'min(360px, calc(100vw - 24px))' }}
                role="dialog"
                aria-label="Browser-local scan snapshots"
              >
                <div
                  className="bts-popover-header"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span>LOCAL SNAPSHOTS ({effectiveSnapshots.length})</span>
                  <div style={{ display: 'inline-flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="bts-btn bts-btn-ghost bts-btn-sm"
                      disabled={scannedResults.length === 0}
                      onClick={handleSaveCurrentSnapshot}
                      title="Save current results to browser localStorage"
                    >
                      <Save size={12} aria-hidden="true" />
                      Save
                    </button>
                    {effectiveSnapshots.length > 0 && !snapshots && (
                      <button
                        type="button"
                        className="bts-btn bts-btn-ghost bts-btn-sm"
                        onClick={() => {
                          clearAllSnapshots();
                          setLocalSnapshots([]);
                        }}
                        title="Clear all saved browser-local snapshots"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="bts-popover-divider" />

                {effectiveSnapshots.length === 0 ? (
                  <div
                    className="bts-muted"
                    style={{ padding: '12px 9px', fontSize: '0.78rem', lineHeight: 1.45 }}
                  >
                    No saved snapshots in this browser yet. Completed live scans
                    auto-save locally, or click Save to store this batch as a diff
                    baseline.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      padding: '2px',
                    }}
                  >
                    {effectiveSnapshots.map((snap) => (
                      <div
                        key={snap.id}
                        style={{
                          padding: '8px 9px',
                          border: 'var(--bds)',
                          borderRadius: '3px',
                          background: 'var(--bts-bg-base)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: '6px',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              className="bts-truncate"
                              style={{
                                fontSize: '0.8125rem',
                                fontWeight: 600,
                                color: 'var(--bts-ink-primary)',
                              }}
                              title={snap.label}
                            >
                              {snap.label}
                            </div>
                            <div
                              className="bts-mono bts-subtle"
                              style={{ fontSize: '0.69rem', marginTop: '2px' }}
                            >
                              {snap.savedDateLabel ||
                                formatHumanUtcDateTime(snap.savedUtc)}{' '}
                              · {snap.summary.accountCount} hosts ·{' '}
                              {snap.summary.uniqueVendorCount} vendors
                            </div>
                          </div>
                          {!snapshots && (
                            <div style={{ display: 'inline-flex', gap: '2px', flexShrink: 0 }}>
                              <button
                                type="button"
                                className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
                                aria-label={
                                  snap.pinned
                                    ? `Unpin snapshot ${snap.label}`
                                    : `Pin snapshot ${snap.label}`
                                }
                                onClick={() =>
                                  setLocalSnapshots(togglePinSnapshot(snap.id))
                                }
                              >
                                <Pin
                                  size={12}
                                  style={
                                    snap.pinned
                                      ? { color: 'var(--bts-signal-bright)' }
                                      : undefined
                                  }
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
                                aria-label={`Delete snapshot ${snap.label}`}
                                onClick={() =>
                                  setLocalSnapshots(deleteSavedSnapshot(snap.id))
                                }
                              >
                                <Trash2 size={12} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '5px',
                          }}
                        >
                          {onLoadSnapshot && (
                            <button
                              type="button"
                              className="bts-btn bts-btn-secondary bts-btn-sm"
                              onClick={() => {
                                onLoadSnapshot(snap);
                                setHistoryOpen(false);
                              }}
                            >
                              Load
                            </button>
                          )}
                          <button
                            type="button"
                            className="bts-btn bts-btn-signal bts-btn-sm"
                            disabled={isScanning}
                            onClick={() => {
                              if (onRescanAndDiffSnapshot) {
                                onRescanAndDiffSnapshot(snap);
                                setHistoryOpen(false);
                              } else {
                                handleDiffLocalSnapshot(snap);
                                onLiveRescan?.();
                              }
                            }}
                          >
                            <RefreshCw size={12} aria-hidden="true" />
                            Re-Scan & Diff Live
                          </button>
                          <button
                            type="button"
                            className="bts-btn bts-btn-ghost bts-btn-sm"
                            onClick={() => handleDiffLocalSnapshot(snap)}
                          >
                            Diff Now
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="bts-btn bts-btn-secondary bts-btn-sm"
            disabled={scannedResults.length === 0}
            onClick={handleOpenPlate}
          >
            <ImageDown size={13} aria-hidden="true" />
            Export Plate PNG
          </button>

          <button
            type="button"
            className="bts-btn bts-btn-primary bts-btn-sm"
            disabled={filteredRows.length === 0}
            onClick={handleDownloadCsv}
          >
            <Download size={13} aria-hidden="true" />
            Download Enriched CSV
          </button>
        </div>
      </div>

      {/* Explicit Failure / Timeout Recovery Strip */}
      {kpis.failedHosts.length > 0 && (
        <div className="wb-failure-strip" role="alert">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              minWidth: 0,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>
              {kpis.inconclusiveCount > 0
                ? `${kpis.inconclusiveCount} ${kpis.inconclusiveCount === 1 ? 'host' : 'hosts'} timed out across both DoH resolvers`
                : `${kpis.partialFailedCount} ${kpis.partialFailedCount === 1 ? 'host had' : 'hosts had'} partial record timeouts`}
              . Excluded from median DoH latency and never labeled "No signal".
            </span>
          </div>
          {onRetryFailed && (
            <button
              type="button"
              className="bts-btn bts-btn-danger bts-btn-sm"
              disabled={isScanning}
              onClick={() => onRetryFailed(kpis.failedHosts)}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Retry {kpis.failedHosts.length} Failed
            </button>
          )}
        </div>
      )}

      {/* Honest Deferred Slice Pager Strip (>10 unique hosts) */}
      {deferredList.length > 0 && !isScanning && (
        <div
          className="wb-rejoin-head"
          style={{
            borderBottom: 'var(--bd)',
            background: 'var(--bts-bg-elevated)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={14} aria-hidden="true" />
            <span>
              <strong>{deferredList.length}</strong> additional unique{' '}
              {deferredList.length === 1 ? 'host' : 'hosts'} deferred in the
              10-host free browser slice (excluded from matched/maturity KPI
              denominators).
            </span>
          </div>
          {onScanNextSlice && (
            <button
              type="button"
              className="bts-btn bts-btn-signal bts-btn-sm"
              onClick={onScanNextSlice}
            >
              Scan Next {Math.min(10, deferredList.length)}
            </button>
          )}
        </div>
      )}

      {/* Active Snapshot Drift Strip (+Added / -Removed / DMARC shifts) */}
      {effectiveSnapshotDiff && (
        <div
          className="wb-rejoin-head"
          style={{
            borderBottom: 'var(--bd)',
            background: 'var(--bts-bg-base)',
          }}
          role="region"
          aria-label="Stack drift comparison summary"
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span className="bts-mono" style={{ fontSize: '0.72rem' }}>
              DRIFT VS "{effectiveSnapshotDiff.baselineLabel}" (
              {formatHumanUtcDateTime(effectiveSnapshotDiff.baselineUtc)})
            </span>
            <span className="wb-diff-badge is-added">
              +{effectiveSnapshotDiff.diff.summary.totalAdded} Added
            </span>
            <span className="wb-diff-badge is-removed">
              -{effectiveSnapshotDiff.diff.summary.totalRemoved} Removed
            </span>
            {effectiveSnapshotDiff.diff.summary.totalDmarcChanges > 0 && (
              <span className="wb-diff-badge is-changed">
                {effectiveSnapshotDiff.diff.summary.totalDmarcChanges} DMARC shifts
              </span>
            )}
            <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
              {effectiveSnapshotDiff.diff.summary.headline}
            </span>
          </div>
          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-sm"
            onClick={handleClearDiff}
          >
            <X size={13} aria-hidden="true" />
            Clear Diff
          </button>
        </div>
      )}

      {/* Main Split Body + Docked Forensic Inspector Rail */}
      <div
        id={`${wbId}-panel`}
        role="tabpanel"
        aria-labelledby={`${wbId}-mode-${currentView}`}
        className={`wb-body${inspectedResult ? ' has-inspector' : ''}`}
      >
        <div className="wb-main-pane" ref={matrixPaneRef}>
          {/* ── MODE 1: LEDGER ──────────────────────────────────────────── */}
          {currentView === 'table' && (
            <>
              {filteredRows.length === 0 ? (
                <div style={{ padding: '24px' }}>
                  <div className="bts-empty">
                    <div style={{ fontWeight: 600 }}>
                      {rows.length === 0
                        ? 'No accounts loaded yet'
                        : 'No accounts match the active filter'}
                    </div>
                    <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
                      {rows.length === 0
                        ? 'Enter domains, upload a CRM CSV, or load a sample batch to start resolving live public DNS.'
                        : currentCat !== 'all'
                          ? `Zero scanned accounts contain verified ${CATEGORY_META[currentCat].label} signatures.`
                          : 'Adjust or clear your search query to view all rows.'}
                    </div>
                    {rows.length === 0 && onRunSample ? (
                      <button
                        type="button"
                        className="bts-btn bts-btn-primary bts-btn-sm"
                        onClick={onRunSample}
                      >
                        Load sample batch
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bts-btn bts-btn-secondary bts-btn-sm"
                        onClick={() => {
                          setSearchQuery('');
                          setCat('all');
                        }}
                      >
                        Reset filters
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Desktop Ledger Table */}
                  <div className="wb-table-wrap">
                    <table className="wb-table">
                      <thead>
                        <tr>
                          <th>ACCOUNT / HOST</th>
                          <th>DETECTED STACK</th>
                          <th>MATURITY (AI / AUTH / SEC)</th>
                          <th>AUTH & STATUS</th>
                          <th className="wb-col-doh">DOH</th>
                          <th style={{ textAlign: 'right' }}>INSPECT</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRows.map((row, idx) => {
                          const res = row.host ? results[row.host] : undefined;
                          const rowStatus = resolveRowStatus(
                            row,
                            res,
                            deferredSet,
                            isScanning,
                            hasAnyResults
                          );
                          const badge = statusBadgeInfo(
                            rowStatus,
                            res?.failedSources.length ?? 0
                          );
                          const allVendors = res ? getDetectedVendors(res) : [];
                          const maxStackPills = inspectedResult ? 3 : 5;
                          const matchingVendors =
                            currentCat === 'all'
                              ? allVendors
                              : allVendors.filter((v) => v.category === currentCat);
                          const otherCount =
                            currentCat === 'all'
                              ? Math.max(0, allVendors.length - maxStackPills)
                              : Math.max(
                                  0,
                                  allVendors.length - matchingVendors.length
                                );
                          const displayVendors = matchingVendors.slice(
                            0,
                            maxStackPills
                          );
                          const extraInCat =
                            currentCat !== 'all'
                              ? Math.max(0, matchingVendors.length - maxStackPills)
                              : 0;

                          const scorecard = row.host
                            ? scorecardsByHost.get(row.host)
                            : undefined;
                          const hostDiff = row.host
                            ? hostDiffByHost.get(row.host)
                            : undefined;
                          const isSelected =
                            Boolean(row.host) && currentInspectedHost === row.host;
                          const canInspect = Boolean(res && row.host && !row.isInvalid);

                          return (
                            <tr
                              key={`row-${row.rowNumber}-${row.rawDomain}`}
                              className={`wb-row${isSelected ? ' is-selected' : ''}`}
                            >
                              {/* Host & Row Meta */}
                              <td style={{ minWidth: inspectedResult ? '132px' : '185px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '3px',
                                  }}
                                >
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    {canInspect ? (
                                      <button
                                        ref={(el) => {
                                          ledgerHostRefs.current[idx] = el;
                                        }}
                                        type="button"
                                        className="wb-host-btn"
                                        onClick={(e) => handleHostClick(e, row.host)}
                                        title="Click to inspect; Shift+Click to Compare A vs B"
                                      >
                                        <span>{row.host}</span>
                                      </button>
                                    ) : (
                                      <span
                                        className="bts-mono"
                                        style={{
                                          fontWeight: 600,
                                          color: 'var(--bts-ink-primary)',
                                        }}
                                      >
                                        {row.host || row.rawDomain}
                                      </span>
                                    )}
                                    {row.isDuplicate && (
                                      <span className="bts-badge bts-badge-warn">
                                        Dup
                                      </span>
                                    )}
                                    {hostDiff?.hasChanges && (
                                      <>
                                        {hostDiff.addedVendors.length > 0 && (
                                          <span className="wb-diff-badge is-added">
                                            +{hostDiff.addedVendors.length}
                                          </span>
                                        )}
                                        {hostDiff.removedVendors.length > 0 && (
                                          <span className="wb-diff-badge is-removed">
                                            -{hostDiff.removedVendors.length}
                                          </span>
                                        )}
                                        {hostDiff.dmarcChanged && (
                                          <span className="wb-diff-badge is-changed">
                                            DMARC
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                  <div
                                    className="bts-mono bts-subtle"
                                    style={{ fontSize: '0.69rem' }}
                                  >
                                    Row #{row.rowNumber}
                                    {extraCsvHeaders.map((h) =>
                                      row.extraColumns[h]
                                        ? ` · ${row.extraColumns[h]}`
                                        : ''
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Spectral Vendor Ticks */}
                              <td style={{ minWidth: inspectedResult ? '188px' : '250px' }}>
                                {rowStatus === 'Inconclusive' ? (
                                  <span
                                    style={{
                                      fontSize: '0.78rem',
                                      color: 'var(--bts-status-err)',
                                    }}
                                  >
                                    DNS timeout ({res?.failedSources.length ?? 4}{' '}
                                    sources failed)
                                  </span>
                                ) : rowStatus === 'Domain not found' ? (
                                  <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
                                    NXDOMAIN — domain not registered
                                  </span>
                                ) : rowStatus === 'Deferred' ? (
                                  <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
                                    Queued outside active 10-host slice
                                  </span>
                                ) : rowStatus === 'Invalid' ? (
                                  <span
                                    style={{
                                      fontSize: '0.78rem',
                                      color: 'var(--bts-status-err)',
                                    }}
                                  >
                                    Invalid hostname syntax preserved
                                  </span>
                                ) : displayVendors.length === 0 ? (
                                  <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
                                    {rowStatus === 'Resolving'
                                      ? 'Resolving public DoH...'
                                      : 'Verified clean — no tracked signatures'}
                                  </span>
                                ) : (
                                  <div className="wb-stack-list">
                                    {displayVendors.map((sig) => (
                                      <button
                                        key={sig.name}
                                        type="button"
                                        className="wb-vendor-tick"
                                        data-cat={
                                          sig.category === 'auth'
                                            ? undefined
                                            : sig.category
                                        }
                                        onClick={() =>
                                          inspectHost(
                                            row.host,
                                            sig.recordTypes[0] ?? 'ALL'
                                          )
                                        }
                                        title={`Inspect ${sig.name} (${sig.recordTypes.join('/')}) on ${row.host}`}
                                      >
                                        {sig.name}
                                      </button>
                                    ))}
                                    {extraInCat > 0 && (
                                      <button
                                        type="button"
                                        className="bts-badge bts-badge-neutral"
                                        onClick={() => inspectHost(row.host, 'ALL')}
                                      >
                                        +{extraInCat} more
                                      </button>
                                    )}
                                    {otherCount > 0 && (
                                      <button
                                        type="button"
                                        className="bts-badge bts-badge-neutral"
                                        onClick={() => inspectHost(row.host, 'ALL')}
                                      >
                                        +{otherCount}{' '}
                                        {currentCat === 'all' ? 'more' : 'other'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Maturity Micro-Bars (AI / Auth / Sec) */}
                              <td style={{ minWidth: inspectedResult ? '128px' : '170px' }}>
                                {scorecard &&
                                rowStatus !== 'Inconclusive' &&
                                rowStatus !== 'Domain not found' ? (
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '4px',
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '0.69rem',
                                      }}
                                    >
                                      <span
                                        className="bts-mono bts-subtle"
                                        style={{ width: '28px' }}
                                      >
                                        AI
                                      </span>
                                      <div className="wb-maturity-bar">
                                        <div
                                          className="wb-maturity-fill"
                                          data-cat="ai"
                                          style={
                                            {
                                              '--score': scorecard.aiReadiness / 100,
                                            } as React.CSSProperties
                                          }
                                        />
                                      </div>
                                      <span className="bts-mono">
                                        {scorecard.aiReadiness}
                                      </span>
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '0.69rem',
                                      }}
                                    >
                                      <span
                                        className="bts-mono bts-subtle"
                                        style={{ width: '28px' }}
                                      >
                                        Auth
                                      </span>
                                      <div className="wb-maturity-bar">
                                        <div
                                          className="wb-maturity-fill"
                                          style={
                                            {
                                              '--score':
                                                scorecard.emailAuthScore / 100,
                                            } as React.CSSProperties
                                          }
                                        />
                                      </div>
                                      <span className="bts-mono">
                                        {scorecard.emailAuthGrade}
                                      </span>
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '0.69rem',
                                      }}
                                    >
                                      <span
                                        className="bts-mono bts-subtle"
                                        style={{ width: '28px' }}
                                      >
                                        Sec
                                      </span>
                                      <div className="wb-maturity-bar">
                                        <div
                                          className="wb-maturity-fill"
                                          data-cat="security"
                                          style={
                                            {
                                              '--score': scorecard.securityDepth / 100,
                                            } as React.CSSProperties
                                          }
                                        />
                                      </div>
                                      <span className="bts-mono">
                                        {scorecard.securityDepth}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <span className="bts-mono bts-subtle">—</span>
                                )}
                              </td>

                              {/* Auth Posture & Status */}
                              <td style={{ minWidth: inspectedResult ? '118px' : '155px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    gap: '4px',
                                  }}
                                >
                                  <span className={badge.className}>{badge.label}</span>
                                  {res &&
                                    rowStatus !== 'Inconclusive' &&
                                    rowStatus !== 'Domain not found' &&
                                    rowStatus !== 'Deferred' && (
                                      <div
                                        style={{
                                          display: 'flex',
                                          flexWrap: 'wrap',
                                          gap: '4px',
                                        }}
                                      >
                                        <span className={dmarcPillClass(res.dmarcPolicy)}>
                                          {res.dmarcPolicy ?? 'no DMARC'}
                                        </span>
                                        {res.hasSpf && (
                                          <span className="wb-auth-pill">SPF</span>
                                        )}
                                      </div>
                                    )}
                                </div>
                              </td>

                              {/* DoH Timing & Resolver */}
                              <td className="wb-col-doh" style={{ whiteSpace: 'nowrap' }}>
                                {res && rowStatus !== 'Deferred' ? (
                                  <div
                                    className="bts-mono"
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '2px',
                                      fontSize: '0.72rem',
                                    }}
                                  >
                                    <span
                                      style={
                                        rowStatus === 'Inconclusive'
                                          ? { color: 'var(--bts-status-err)' }
                                          : undefined
                                      }
                                    >
                                      {rowStatus === 'Inconclusive'
                                        ? 'Timeout'
                                        : `${res.latencyMs} ms`}
                                    </span>
                                    <span
                                      className="bts-subtle"
                                      style={{ fontSize: '0.67rem' }}
                                    >
                                      {res.fromCache
                                        ? 'cache'
                                        : res.resolverUsed === 'none'
                                          ? '—'
                                          : res.resolverUsed}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="bts-mono bts-subtle">—</span>
                                )}
                              </td>

                              {/* Inspect / Retry Action */}
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <div
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                  }}
                                >
                                  {(rowStatus === 'Inconclusive' ||
                                    (rowStatus === 'Partial match' &&
                                      (res?.failedSources.length ?? 0) > 0)) &&
                                    onRetryFailed &&
                                    row.host && (
                                      <button
                                        type="button"
                                        className="bts-btn bts-btn-danger bts-btn-sm"
                                        disabled={isScanning}
                                        onClick={() => onRetryFailed([row.host])}
                                      >
                                        <RefreshCw size={12} aria-hidden="true" />
                                        Retry
                                      </button>
                                    )}
                                  {canInspect && (
                                    <button
                                      type="button"
                                      className={`wb-inspect-btn${isSelected ? ' is-active' : ''}`}
                                      aria-expanded={isSelected}
                                      onClick={() =>
                                        inspectHost(
                                          isSelected ? null : row.host,
                                          'ALL'
                                        )
                                      }
                                    >
                                      {isSelected
                                        ? 'Active'
                                        : `Inspect (${res?.rawSignals.filter((s) => !s.isOwnBrand).length ?? 0})`}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards List (<= 680px) */}
                  <div className="wb-mobile-list">
                    {filteredRows.map((row) => {
                      const res = row.host ? results[row.host] : undefined;
                      const rowStatus = resolveRowStatus(
                        row,
                        res,
                        deferredSet,
                        isScanning,
                        hasAnyResults
                      );
                      const badge = statusBadgeInfo(
                        rowStatus,
                        res?.failedSources.length ?? 0
                      );
                      const allVendors = res ? getDetectedVendors(res) : [];
                      const matchingVendors =
                        currentCat === 'all'
                          ? allVendors
                          : allVendors.filter((v) => v.category === currentCat);
                      const otherCount =
                        currentCat === 'all'
                          ? Math.max(0, allVendors.length - 5)
                          : Math.max(0, allVendors.length - matchingVendors.length);
                      const scorecard = row.host
                        ? scorecardsByHost.get(row.host)
                        : undefined;
                      const hostDiff = row.host
                        ? hostDiffByHost.get(row.host)
                        : undefined;
                      const isSelected =
                        Boolean(row.host) && currentInspectedHost === row.host;
                      const canInspect = Boolean(res && row.host && !row.isInvalid);

                      return (
                        <div
                          key={`mob-${row.rowNumber}-${row.rawDomain}`}
                          className={`wb-mobile-card${isSelected ? ' is-selected' : ''}`}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '8px',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                className="bts-mono"
                                style={{
                                  fontWeight: 600,
                                  fontSize: '0.92rem',
                                  color: 'var(--bts-ink-primary)',
                                }}
                              >
                                {row.host || row.rawDomain}
                              </div>
                              <div
                                className="bts-mono bts-subtle"
                                style={{ fontSize: '0.72rem' }}
                              >
                                Row #{row.rowNumber}
                                {res && rowStatus !== 'Inconclusive'
                                  ? ` · ${res.latencyMs} ms · ${res.resolverUsed}`
                                  : ''}
                              </div>
                            </div>
                            <span className={badge.className}>{badge.label}</span>
                          </div>

                          {hostDiff?.hasChanges && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                              {hostDiff.addedVendors.length > 0 && (
                                <span className="wb-diff-badge is-added">
                                  +{hostDiff.addedVendors.length} Added
                                </span>
                              )}
                              {hostDiff.removedVendors.length > 0 && (
                                <span className="wb-diff-badge is-removed">
                                  -{hostDiff.removedVendors.length} Removed
                                </span>
                              )}
                              {hostDiff.dmarcChanged && (
                                <span className="wb-diff-badge is-changed">
                                  DMARC shift
                                </span>
                              )}
                            </div>
                          )}

                          {scorecard &&
                            rowStatus !== 'Inconclusive' &&
                            rowStatus !== 'Domain not found' && (
                              <div
                                className="bts-mono"
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '10px',
                                  fontSize: '0.72rem',
                                }}
                              >
                                <span>AI {scorecard.aiReadiness}</span>
                                <span>Auth {scorecard.emailAuthGrade}</span>
                                <span>Sec {scorecard.securityDepth}</span>
                                {res?.dmarcPolicy && (
                                  <span className={dmarcPillClass(res.dmarcPolicy)}>
                                    {res.dmarcPolicy}
                                  </span>
                                )}
                              </div>
                            )}

                          {matchingVendors.length > 0 && (
                            <div className="wb-stack-list">
                              {matchingVendors.slice(0, 5).map((sig) => (
                                <button
                                  key={sig.name}
                                  type="button"
                                  className="wb-vendor-tick"
                                  data-cat={
                                    sig.category === 'auth' ? undefined : sig.category
                                  }
                                  onClick={() =>
                                    inspectHost(row.host, sig.recordTypes[0] ?? 'ALL')
                                  }
                                >
                                  {sig.name}
                                </button>
                              ))}
                              {otherCount > 0 && (
                                <span className="bts-badge bts-badge-neutral">
                                  +{otherCount}{' '}
                                  {currentCat === 'all' ? 'more' : 'other'}
                                </span>
                              )}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '8px',
                            }}
                          >
                            {canInspect && (
                              <button
                                type="button"
                                className={`wb-inspect-btn${isSelected ? ' is-active' : ''}`}
                                onClick={() =>
                                  inspectHost(isSelected ? null : row.host, 'ALL')
                                }
                              >
                                {isSelected
                                  ? 'Close Dossier'
                                  : `Inspect Dossier (${res?.rawSignals.filter((s) => !s.isOwnBrand).length ?? 0})`}
                              </button>
                            )}
                            {(rowStatus === 'Inconclusive' ||
                              (rowStatus === 'Partial match' &&
                                (res?.failedSources.length ?? 0) > 0)) &&
                              onRetryFailed &&
                              row.host && (
                                <button
                                  type="button"
                                  className="bts-btn bts-btn-danger bts-btn-sm"
                                  disabled={isScanning}
                                  onClick={() => onRetryFailed([row.host])}
                                >
                                  <RefreshCw size={13} aria-hidden="true" />
                                  Retry
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {/* ── MODE 2: GEOMETRIC MATRIX (HEATMAP) ─────────────────────── */}
          {currentView === 'heatmap' && (
            <>
              <div className="wb-matrix-bar">
                <div className="wb-matrix-legend">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="wb-matrix-glyph" data-level="3" aria-hidden="true" />
                    High
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="wb-matrix-glyph" data-level="2" aria-hidden="true" />
                    Medium
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="wb-matrix-glyph" data-level="1" aria-hidden="true" />
                    Low
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="wb-matrix-glyph" data-level="0" aria-hidden="true" />
                    None
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span className="wb-matrix-glyph" data-level="err" aria-hidden="true">
                      !
                    </span>
                    Timeout
                  </span>
                </div>

                {matrixData.vendors.length > 0 && (
                  <div className="wb-matrix-pager">
                    <span>
                      Cols {matrixStartIdx + 1}–{matrixEndIdx} of{' '}
                      {matrixData.vendors.length}
                    </span>
                    <button
                      type="button"
                      className="bts-btn bts-btn-secondary bts-btn-icon bts-btn-sm"
                      disabled={clampedMatrixPage === 0}
                      onClick={() =>
                        setMatrixPage((p) => Math.max(0, p - 1))
                      }
                      aria-label="Previous vendor columns"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="bts-btn bts-btn-secondary bts-btn-icon bts-btn-sm"
                      disabled={clampedMatrixPage >= matrixTotalPages - 1}
                      onClick={() =>
                        setMatrixPage((p) =>
                          Math.min(matrixTotalPages - 1, p + 1)
                        )
                      }
                      aria-label="Next vendor columns"
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Quiet hover readout bar — NO aria-live flood */}
              <div
                style={{
                  padding: '7px 16px',
                  borderBottom: 'var(--bds)',
                  background: 'var(--bts-bg-void)',
                  fontSize: '0.75rem',
                  color: 'var(--bts-ink-secondary)',
                  minHeight: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                {matrixHover ? (
                  <>
                    <span className="bts-mono" style={{ color: 'var(--bts-ink-primary)' }}>
                      {matrixHover.host}
                    </span>
                    <span className="bts-badge" data-cat={matrixHover.category}>
                      {matrixHover.vendor}
                    </span>
                    {matrixHover.status === 'Inconclusive' ? (
                      <span style={{ color: 'var(--bts-status-err)' }}>
                        Inconclusive (DNS timeout) — click to retry or inspect
                      </span>
                    ) : matrixHover.signal ? (
                      <span className="bts-mono bts-truncate bts-subtle">
                        {matrixHover.signal.recordTypes.join('/')} ·{' '}
                        {matrixHover.signal.highestConfidence.toUpperCase()} ·{' '}
                        {matrixHover.signal.bestExcerpt}
                      </span>
                    ) : (
                      <span className="bts-subtle">
                        No public DNS signature for {matrixHover.vendor}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="bts-subtle">
                    Hover or focus any matrix cell to preview DNS proof; click a cell to open the Forensic Inspector Rail.
                  </span>
                )}
              </div>

              {matrixData.hosts.length === 0 || visibleMatrixVendors.length === 0 ? (
                <div style={{ padding: '24px' }}>
                  <div className="bts-empty">
                    <div style={{ fontWeight: 600 }}>No matrix cells to display</div>
                    <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
                      Run a live DNS scan or clear category/search filters to populate the confidence matrix.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="wb-matrix-wrap">
                  <table className="wb-matrix-table">
                    <thead>
                      <tr>
                        <th className="wb-matrix-sticky">ACCOUNT</th>
                        {visibleMatrixVendors.map((vendor) => (
                          <th key={vendor.name}>
                            <button
                              type="button"
                              className="wb-matrix-th-btn"
                              onClick={() => setSearchQuery(vendor.name)}
                              title={`Filter workbench to ${vendor.name} (${vendor.count} accounts)`}
                            >
                              <span
                                className="bts-cat-dot"
                                data-cat={vendor.category}
                                aria-hidden="true"
                              />
                              <span>{vendor.name}</span>
                              <span className="bts-mono bts-subtle">
                                ({vendor.count})
                              </span>
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {matrixData.hosts.map((host) => {
                        const res = results[host];
                        const vendorMap = new Map(
                          (res ? getDetectedVendors(res) : []).map((v) => [v.name, v])
                        );
                        const isTimeout = res?.status === 'Inconclusive';

                        return (
                          <tr key={host}>
                            <td className="wb-matrix-sticky">
                              <button
                                type="button"
                                className="wb-host-btn"
                                onClick={(e) => handleHostClick(e, host)}
                              >
                                {host}
                              </button>
                            </td>
                            {visibleMatrixVendors.map((vendor) => {
                              const sig = vendorMap.get(vendor.name);
                              const level: '0' | '1' | '2' | '3' | 'err' = isTimeout
                                ? 'err'
                                : !sig
                                  ? '0'
                                  : sig.highestConfidence === 'high'
                                    ? '3'
                                    : sig.highestConfidence === 'medium'
                                      ? '2'
                                      : '1';

                              const ariaLabel = isTimeout
                                ? `${host}, ${vendor.name}: inconclusive DNS timeout`
                                : sig
                                  ? `${host}, ${vendor.name}: ${sig.highestConfidence} confidence via ${sig.recordTypes.join(' and ')}`
                                  : `${host}, ${vendor.name}: not detected`;

                              return (
                                <td key={`${host}:${vendor.name}`}>
                                  <button
                                    type="button"
                                    className="wb-matrix-btn"
                                    aria-label={ariaLabel}
                                    onMouseEnter={() =>
                                      setMatrixHover({
                                        host,
                                        vendor: vendor.name,
                                        category: vendor.category,
                                        status: res?.status ?? 'No signal',
                                        signal: sig,
                                      })
                                    }
                                    onFocus={() =>
                                      setMatrixHover({
                                        host,
                                        vendor: vendor.name,
                                        category: vendor.category,
                                        status: res?.status ?? 'No signal',
                                        signal: sig,
                                      })
                                    }
                                    onClick={() =>
                                      inspectHost(
                                        host,
                                        sig?.recordTypes[0] ?? 'ALL'
                                      )
                                    }
                                  >
                                    <span
                                      className="wb-matrix-glyph"
                                      data-level={level}
                                      aria-hidden="true"
                                    >
                                      {level === 'err' ? '!' : null}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ── MODE 3: COMPARE (A VS B) ───────────────────────────────── */}
          {currentView === 'compare' && (
            <>
              {!comparison || !resolvedComparePair ? (
                <div style={{ padding: '24px' }}>
                  <div className="bts-empty">
                    <div style={{ fontWeight: 600 }}>
                      Compare mode requires at least two scanned accounts
                    </div>
                    <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
                      Resolve two or more domains in the Observatory or CSV Studio to
                      run a head-to-head stack diff and displacement analysis.
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Account Pickers + Swap + Export Compare Plate PNG */}
                  <div className="wb-compare-bar">
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.69rem' }}
                      >
                        ACCOUNT A
                      </span>
                      <GlassSelect
                        options={compareSelectOptions}
                        value={resolvedComparePair[0]}
                        onChange={(val) => {
                          if (val === resolvedComparePair[1]) {
                            setCompareHosts([
                              resolvedComparePair[1],
                              resolvedComparePair[0],
                            ]);
                          } else {
                            setCompareHosts([val, resolvedComparePair[1]]);
                          }
                        }}
                        ariaLabel="Select Account A for comparison"
                        monoValue
                      />
                      <button
                        type="button"
                        className="bts-btn bts-btn-secondary bts-btn-sm"
                        onClick={() =>
                          setCompareHosts([
                            resolvedComparePair[1],
                            resolvedComparePair[0],
                          ])
                        }
                        aria-label="Swap Account A and Account B"
                      >
                        <ArrowLeftRight size={13} aria-hidden="true" />
                        Swap
                      </button>
                      <span
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.69rem' }}
                      >
                        ACCOUNT B
                      </span>
                      <GlassSelect
                        options={compareSelectOptions}
                        value={resolvedComparePair[1]}
                        onChange={(val) => {
                          if (val === resolvedComparePair[0]) {
                            setCompareHosts([
                              resolvedComparePair[1],
                              resolvedComparePair[0],
                            ]);
                          } else {
                            setCompareHosts([resolvedComparePair[0], val]);
                          }
                        }}
                        ariaLabel="Select Account B for comparison"
                        monoValue
                      />
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <button
                        type="button"
                        className={`bts-btn bts-btn-secondary bts-btn-sm${copiedKey === 'compare-md' ? ' is-copied' : ''}`}
                        onClick={() =>
                          void triggerCopy('compare-md', comparison.markdown)
                        }
                      >
                        {copiedKey === 'compare-md' ? (
                          <>
                            <Check size={13} aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy size={13} aria-hidden="true" />
                            Copy Markdown
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="bts-btn bts-btn-signal bts-btn-sm"
                        onClick={() =>
                          onOpenBrief(comparison.resultA, comparison)
                        }
                      >
                        <ImageDown size={13} aria-hidden="true" />
                        Export Compare Plate PNG
                      </button>
                    </div>
                  </div>

                  {/* Maturity Delta & Jaccard Overlap Bar */}
                  <div className="wb-compare-delta">
                    <div>
                      <span className="wb-kpi-label">Stack Overlap (Jaccard)</span>
                      <span className="wb-kpi-value">{comparison.jaccardPct}%</span>
                      <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                        {comparison.shared.length} shared /{' '}
                        {comparison.shared.length +
                          comparison.uniqueA.length +
                          comparison.uniqueB.length}{' '}
                        combined
                      </span>
                    </div>

                    <div>
                      <span className="wb-kpi-label">AI Readiness Delta</span>
                      <span className="wb-kpi-value">
                        {comparison.maturityA.aiReadiness} vs{' '}
                        {comparison.maturityB.aiReadiness}
                      </span>
                      <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                        A − B: {signedDelta(comparison.maturityDelta.aiReadiness)} pts
                      </span>
                    </div>

                    <div>
                      <span className="wb-kpi-label">Email Auth Delta</span>
                      <span className="wb-kpi-value">
                        {comparison.maturityA.emailAuthGrade} vs{' '}
                        {comparison.maturityB.emailAuthGrade}
                      </span>
                      <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                        {comparison.maturityA.emailAuthScore} vs{' '}
                        {comparison.maturityB.emailAuthScore} (
                        {signedDelta(comparison.maturityDelta.emailAuthScore)})
                      </span>
                    </div>

                    <div>
                      <span className="wb-kpi-label">Security Depth Delta</span>
                      <span className="wb-kpi-value">
                        {comparison.maturityA.securityDepth} vs{' '}
                        {comparison.maturityB.securityDepth}
                      </span>
                      <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                        A − B: {signedDelta(comparison.maturityDelta.securityDepth)} pts
                      </span>
                    </div>
                  </div>

                  {/* Flush 3-Column Hairline Split */}
                  <div className="wb-compare-grid">
                    {/* Exclusive to A */}
                    <div className="wb-compare-col">
                      <div className="wb-compare-col-head">
                        <span className="bts-mono bts-truncate">
                          Exclusive to {comparison.hostA}
                        </span>
                        <span className="bts-badge bts-badge-neutral">
                          {comparison.uniqueA.length}
                        </span>
                      </div>
                      <div className="wb-compare-col-body">
                        {comparison.uniqueA.length === 0 ? (
                          <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                            No exclusive third-party vendors detected.
                          </span>
                        ) : (
                          comparison.uniqueA.map((sig) => (
                            <button
                              key={`a-${sig.name}`}
                              type="button"
                              className="wb-vendor-tick"
                              data-cat={
                                sig.category === 'auth' ? undefined : sig.category
                              }
                              style={{ justifyContent: 'space-between', width: '100%' }}
                              onClick={() =>
                                inspectHost(
                                  comparison.hostA,
                                  sig.recordTypes[0] ?? 'ALL'
                                )
                              }
                            >
                              <span>{sig.name}</span>
                              <span
                                className="bts-mono bts-subtle"
                                style={{ fontSize: '0.68rem', marginLeft: 'auto' }}
                              >
                                {sig.recordTypes.join('/')} ·{' '}
                                {sig.highestConfidence.toUpperCase()}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Shared Stack */}
                    <div className="wb-compare-col">
                      <div className="wb-compare-col-head">
                        <span>Shared Stack</span>
                        <span className="bts-badge bts-badge-signal">
                          {comparison.shared.length}
                        </span>
                      </div>
                      <div className="wb-compare-col-body">
                        {comparison.shared.length === 0 ? (
                          <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                            Zero overlapping third-party vendors detected.
                          </span>
                        ) : (
                          comparison.shared.map((item) => (
                            <button
                              key={`sh-${item.name}`}
                              type="button"
                              className="wb-vendor-tick"
                              data-cat={item.category}
                              style={{ justifyContent: 'space-between', width: '100%' }}
                              onClick={() =>
                                inspectHost(
                                  comparison.hostA,
                                  item.signalA.recordTypes[0] ?? 'ALL'
                                )
                              }
                            >
                              <span>{item.name}</span>
                              <span
                                className="bts-mono bts-subtle"
                                style={{ fontSize: '0.67rem', marginLeft: 'auto' }}
                              >
                                A:{item.signalA.recordTypes[0]} | B:
                                {item.signalB.recordTypes[0]}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Exclusive to B */}
                    <div className="wb-compare-col">
                      <div className="wb-compare-col-head">
                        <span className="bts-mono bts-truncate">
                          Exclusive to {comparison.hostB}
                        </span>
                        <span className="bts-badge bts-badge-neutral">
                          {comparison.uniqueB.length}
                        </span>
                      </div>
                      <div className="wb-compare-col-body">
                        {comparison.uniqueB.length === 0 ? (
                          <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                            No exclusive third-party vendors detected.
                          </span>
                        ) : (
                          comparison.uniqueB.map((sig) => (
                            <button
                              key={`b-${sig.name}`}
                              type="button"
                              className="wb-vendor-tick"
                              data-cat={
                                sig.category === 'auth' ? undefined : sig.category
                              }
                              style={{ justifyContent: 'space-between', width: '100%' }}
                              onClick={() =>
                                inspectHost(
                                  comparison.hostB,
                                  sig.recordTypes[0] ?? 'ALL'
                                )
                              }
                            >
                              <span>{sig.name}</span>
                              <span
                                className="bts-mono bts-subtle"
                                style={{ fontSize: '0.68rem', marginLeft: 'auto' }}
                              >
                                {sig.recordTypes.join('/')} ·{' '}
                                {sig.highestConfidence.toUpperCase()}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Deterministic Competitive Displacement Talking Points */}
                  <div
                    style={{
                      borderTop: 'var(--bd)',
                      background: 'var(--bts-bg-base)',
                      padding: '14px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      className="bts-mono bts-muted"
                      style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}
                    >
                      COMPETITIVE DISPLACEMENT TALKING POINTS
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {comparison.displacementAngles.map((item, idx) => (
                        <div
                          key={`${item.kind}-${idx}`}
                          style={{
                            padding: '10px 0',
                            borderTop: idx > 0 ? 'var(--bds)' : 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: '0.875rem',
                              color: 'var(--bts-ink-primary)',
                            }}
                          >
                            {item.headline}
                          </div>
                          <div
                            className="bts-mono bts-subtle"
                            style={{ fontSize: '0.74rem' }}
                          >
                            {item.evidence}
                          </div>
                          <div
                            style={{
                              fontSize: '0.8125rem',
                              color: 'var(--bts-ink-secondary)',
                            }}
                          >
                            {item.angle}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── MODE 4: REJOIN (ROW-SAFE DEDUPE BRIDGE) ────────────────── */}
          {currentView === 'diff' && (
            <>
              <div className="wb-rejoin-head">
                <div>
                  <strong>{filteredRows.length}</strong> input{' '}
                  {filteredRows.length === 1 ? 'row' : 'rows'} rejoined 1:1 from{' '}
                  <strong>{kpis.scannedCount}</strong> resolved DoH{' '}
                  {kpis.scannedCount === 1 ? 'lookup' : 'lookups'}
                  {sheet.duplicateRows > 0
                    ? ` · ${sheet.duplicateRows} duplicate ${sheet.duplicateRows === 1 ? 'row' : 'rows'} deduplicated`
                    : ''}
                  {sheet.invalidRows > 0
                    ? ` · ${sheet.invalidRows} invalid preserved`
                    : ''}
                </div>
                <span className="bts-mono bts-subtle" style={{ fontSize: '0.72rem' }}>
                  Original row order & custom CRM columns untouched
                </span>
              </div>

              {filteredRows.length === 0 ? (
                <div style={{ padding: '24px' }}>
                  <div className="bts-empty">
                    <div style={{ fontWeight: 600 }}>No rows to rejoin</div>
                    <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
                      Clear active filters or load a CSV/domain batch.
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Desktop 3-Column Dynamic Rejoin Grid */}
                  <div
                    ref={rejoinGridRef}
                    className="wb-rejoin-grid"
                    onMouseLeave={() => setActiveDiffHost(null)}
                  >
                    {/* Left: Input CSV Rows */}
                    <div className="wb-rejoin-col">
                      {filteredRows.map((row, idx) => {
                        const isActive =
                          Boolean(row.host) && activeDiffHost === row.host;
                        const res = row.host ? results[row.host] : undefined;
                        const rowStatus = resolveRowStatus(
                          row,
                          res,
                          deferredSet,
                          isScanning,
                          hasAnyResults
                        );
                        const isErr =
                          row.isInvalid || rowStatus === 'Inconclusive';

                        return (
                          <button
                            key={`in-${row.rowNumber}-${idx}`}
                            ref={(el) => {
                              rejoinInRefs.current[idx] = el;
                            }}
                            type="button"
                            className={`wb-rejoin-row${isActive ? ' is-active' : ''}${row.isDuplicate ? ' is-dup' : ''}${isErr ? ' is-err' : ''}`}
                            onMouseEnter={() =>
                              setActiveDiffHost(row.host || null)
                            }
                            onFocus={() => setActiveDiffHost(row.host || null)}
                            onClick={() => {
                              if (res && row.host && !row.isInvalid) {
                                inspectHost(row.host, 'ALL');
                              }
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                width: '100%',
                              }}
                            >
                              <span
                                className="bts-mono bts-truncate"
                                style={{
                                  fontWeight: 600,
                                  fontSize: '0.8125rem',
                                  color: 'var(--bts-ink-primary)',
                                }}
                              >
                                #{row.rowNumber} {row.rawDomain}
                              </span>
                              {row.isDuplicate && (
                                <span className="bts-badge bts-badge-warn">
                                  1x DoH reuse
                                </span>
                              )}
                              {row.isInvalid && (
                                <span className="bts-badge bts-badge-err">
                                  Invalid
                                </span>
                              )}
                            </div>
                            <div
                              className="bts-mono bts-subtle bts-truncate"
                              style={{ fontSize: '0.7rem', width: '100%' }}
                            >
                              {extraCsvHeaders.length > 0
                                ? extraCsvHeaders
                                    .map((h) =>
                                      row.extraColumns[h]
                                        ? `${h}: ${row.extraColumns[h]}`
                                        : null
                                    )
                                    .filter(Boolean)
                                    .join(' · ') || row.host || 'No valid host'
                                : row.host || 'Invalid hostname'}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Center: Measured ResizeObserver Bezier Bridge */}
                    <div ref={rejoinBridgeRef} className="wb-rejoin-bridge">
                      {bridgeGeom.height > 0 && (
                        <svg
                          width={bridgeGeom.width}
                          height={bridgeGeom.height}
                          viewBox={`0 0 ${bridgeGeom.width} ${bridgeGeom.height}`}
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            overflow: 'visible',
                          }}
                        >
                          {bridgeGeom.links.map((link) => {
                            const w = bridgeGeom.width;
                            const active =
                              Boolean(link.host) && activeDiffHost === link.host;
                            const stroke = link.isErr
                              ? 'var(--bts-status-err-dot)'
                              : active
                                ? 'var(--bts-signal)'
                                : link.isDup
                                  ? 'var(--bts-cat-crm)'
                                  : 'var(--bts-border-strong)';
                            const strokeWidth = active ? 2 : 1.25;
                            const midX = w * 0.5;
                            const d = link.isDup
                              ? `M 0 ${link.inY} C ${w * 0.3} ${link.inY}, ${w * 0.3} ${link.primaryY}, ${midX} ${link.primaryY} C ${w * 0.7} ${link.primaryY}, ${w * 0.7} ${link.outY}, ${w} ${link.outY}`
                              : `M 0 ${link.inY} C ${midX} ${link.inY}, ${midX} ${link.outY}, ${w} ${link.outY}`;

                            return (
                              <g key={link.key}>
                                <path
                                  d={d}
                                  fill="none"
                                  stroke={stroke}
                                  strokeWidth={strokeWidth}
                                  strokeDasharray={
                                    link.isDup ? '4 3' : link.isErr ? '2 3' : undefined
                                  }
                                />
                                <circle
                                  cx={midX}
                                  cy={link.isDup ? link.primaryY : (link.inY + link.outY) / 2}
                                  r={active ? 3.5 : 2.5}
                                  fill={stroke}
                                />
                              </g>
                            );
                          })}
                        </svg>
                      )}
                    </div>

                    {/* Right: Enriched Output Rows (HONEST failure states!) */}
                    <div className="wb-rejoin-col">
                      {filteredRows.map((row, idx) => {
                        const res = row.host ? results[row.host] : undefined;
                        const rowStatus = resolveRowStatus(
                          row,
                          res,
                          deferredSet,
                          isScanning,
                          hasAnyResults
                        );
                        const vendors = res ? getDetectedVendors(res) : [];
                        const isActive =
                          Boolean(row.host) && activeDiffHost === row.host;
                        const isErr =
                          row.isInvalid || rowStatus === 'Inconclusive';

                        return (
                          <button
                            key={`out-${row.rowNumber}-${idx}`}
                            ref={(el) => {
                              rejoinOutRefs.current[idx] = el;
                            }}
                            type="button"
                            className={`wb-rejoin-row${isActive ? ' is-active' : ''}${row.isDuplicate ? ' is-dup' : ''}${isErr ? ' is-err' : ''}`}
                            onMouseEnter={() =>
                              setActiveDiffHost(row.host || null)
                            }
                            onFocus={() => setActiveDiffHost(row.host || null)}
                            onClick={() => {
                              if (res && row.host && !row.isInvalid) {
                                inspectHost(row.host, 'ALL');
                              }
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                width: '100%',
                              }}
                            >
                              {rowStatus === 'Invalid' ? (
                                <span className="bts-badge bts-badge-err">
                                  Invalid row preserved
                                </span>
                              ) : rowStatus === 'Deferred' ? (
                                <span className="bts-badge bts-badge-warn">
                                  Deferred (10-host slice)
                                </span>
                              ) : rowStatus === 'Inconclusive' ? (
                                <span className="bts-badge bts-badge-err">
                                  Inconclusive (DNS timeout)
                                </span>
                              ) : rowStatus === 'Domain not found' ? (
                                <span className="bts-badge bts-badge-neutral">
                                  Domain not found (NXDOMAIN)
                                </span>
                              ) : rowStatus === 'No signal' ? (
                                <span className="bts-badge bts-badge-neutral">
                                  No signal (verified clean)
                                </span>
                              ) : rowStatus === 'Resolving' ? (
                                <span className="bts-badge bts-badge-signal">
                                  Resolving live DoH...
                                </span>
                              ) : (
                                <div className="wb-stack-list">
                                  {vendors.slice(0, 3).map((sig) => (
                                    <span
                                      key={sig.name}
                                      className="wb-vendor-tick"
                                      data-cat={
                                        sig.category === 'auth'
                                          ? undefined
                                          : sig.category
                                      }
                                    >
                                      {sig.name}
                                    </span>
                                  ))}
                                  {vendors.length > 3 && (
                                    <span className="bts-badge bts-badge-neutral">
                                      +{vendors.length - 3} more
                                    </span>
                                  )}
                                  {rowStatus === 'Partial match' && (
                                    <span className="bts-badge bts-badge-warn">
                                      Partial ({res?.failedSources.length ?? 1} failed)
                                    </span>
                                  )}
                                </div>
                              )}

                              {res &&
                                rowStatus !== 'Inconclusive' &&
                                rowStatus !== 'Deferred' && (
                                  <span
                                    className="bts-mono bts-subtle"
                                    style={{ fontSize: '0.67rem', flexShrink: 0 }}
                                  >
                                    {formatHumanUtcDate(res.checkedUtc)}
                                  </span>
                                )}
                            </div>

                            {res &&
                              rowStatus !== 'Inconclusive' &&
                              rowStatus !== 'Deferred' &&
                              rowStatus !== 'Invalid' && (
                                <div
                                  className="bts-mono bts-subtle"
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '6px',
                                    fontSize: '0.69rem',
                                  }}
                                >
                                  <span>
                                    {res.dmarcPolicy
                                      ? `DMARC ${res.dmarcPolicy}`
                                      : 'No DMARC'}
                                  </span>
                                  <span>{res.hasSpf ? 'SPF present' : 'No SPF'}</span>
                                  <span>
                                    {row.isDuplicate
                                      ? 'Shared timestamp from 1x DoH lookup'
                                      : `${res.latencyMs} ms`}
                                  </span>
                                </div>
                              )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mobile Paired Cards (<= 900px) */}
                  <div className="wb-rejoin-mobile-pair">
                    {filteredRows.map((row, idx) => {
                      const res = row.host ? results[row.host] : undefined;
                      const rowStatus = resolveRowStatus(
                        row,
                        res,
                        deferredSet,
                        isScanning,
                        hasAnyResults
                      );
                      const vendors = res ? getDetectedVendors(res) : [];
                      const badge = statusBadgeInfo(
                        rowStatus,
                        res?.failedSources.length ?? 0
                      );

                      return (
                        <div
                          key={`rmob-${row.rowNumber}-${idx}`}
                          className="wb-mobile-card"
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '8px',
                            }}
                          >
                            <span
                              className="bts-mono"
                              style={{
                                fontWeight: 600,
                                color: 'var(--bts-ink-primary)',
                              }}
                            >
                              Row #{row.rowNumber} · {row.rawDomain}
                            </span>
                            <span className={badge.className}>{badge.label}</span>
                          </div>

                          {extraCsvHeaders.length > 0 && (
                            <div
                              className="bts-mono bts-subtle"
                              style={{ fontSize: '0.72rem' }}
                            >
                              {extraCsvHeaders
                                .map((h) =>
                                  row.extraColumns[h]
                                    ? `${h}: ${row.extraColumns[h]}`
                                    : null
                                )
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}

                          {row.isDuplicate && (
                            <div>
                              <span className="bts-badge bts-badge-warn">
                                Deduplicated · reuses 1x DoH lookup
                              </span>
                            </div>
                          )}

                          {rowStatus === 'Inconclusive' ? (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '0.78rem',
                                  color: 'var(--bts-status-err)',
                                }}
                              >
                                Inconclusive (DNS timeout) — never labeled No signal.
                              </span>
                              {onRetryFailed && row.host && (
                                <button
                                  type="button"
                                  className="bts-btn bts-btn-danger bts-btn-sm"
                                  onClick={() => onRetryFailed([row.host])}
                                >
                                  Retry
                                </button>
                              )}
                            </div>
                          ) : vendors.length > 0 ? (
                            <div className="wb-stack-list">
                              {vendors.slice(0, 4).map((sig) => (
                                <button
                                  key={sig.name}
                                  type="button"
                                  className="wb-vendor-tick"
                                  data-cat={
                                    sig.category === 'auth' ? undefined : sig.category
                                  }
                                  onClick={() =>
                                    inspectHost(
                                      row.host,
                                      sig.recordTypes[0] ?? 'ALL'
                                    )
                                  }
                                >
                                  {sig.name}
                                </button>
                              ))}
                              {vendors.length > 4 && (
                                <span className="bts-badge bts-badge-neutral">
                                  +{vendors.length - 4} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
                              {rowStatus === 'Invalid'
                                ? 'Invalid hostname syntax preserved in output CSV.'
                                : rowStatus === 'Deferred'
                                  ? 'Deferred outside active 10-host slice.'
                                  : rowStatus === 'Domain not found'
                                    ? 'Domain not found (NXDOMAIN).'
                                    : 'No signal (verified clean).'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Docked Forensic Inspector Rail */}
        {inspectedResult && (
          <ForensicInspectorRail
            result={inspectedResult}
            activeRecordType={currentRecordType}
            onRecordTypeChange={(rt) =>
              inspectHost(inspectedResult.normalizedHost || inspectedResult.host, rt)
            }
            onClose={() => inspectHost(null)}
            onOpenBrief={(target) => onOpenBrief(target)}
            onRetryHost={
              onRetryFailed ? (host) => onRetryFailed([host]) : undefined
            }
            onCompareHost={
              compareCandidates.length >= 2 ? handleShiftCompare : undefined
            }
            isBusy={isScanning}
            extraColumns={inspectedRowExtras}
          />
        )}
      </div>
    </section>
  );
}
