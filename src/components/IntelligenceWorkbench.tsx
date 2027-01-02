import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarPlus,
  Check,
  ChevronDown,
  Clock,
  Code2,
  Download,
  GitCompareArrows,
  Grid3x3,
  History,
  ImageDown,
  LayoutList,
  Link2,
  Pin,
  RefreshCw,
  Save,
  Search,
  Split,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccountIcpAssessment,
  BatchRow,
  Category,
  DnsRecordType,
  DomainScanResult,
  IcpPlaybook,
  ParsedSheet,
  PlaybookMode,
  SavedSnapshot,
  SnapshotDiff,
  StackComparison,
  ThemeMode,
  ViewMode,
  WatchlistState,
} from '../engine/types';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  VENDOR_CATALOG,
} from '../engine/vendorCatalog';
import {
  getDetectedVendors,
  getOwnBrandSignals,
  getVendorExtensionStats,
} from '../engine/domainSignals';
import {
  computeBatchMaturityRollup,
  computeMaturityScorecard,
} from '../engine/maturityScoring';
import {
  BUILTIN_ICP_PLAYBOOKS,
  SPEND_ESTIMATE_DISCLOSURE,
  buildCustomPlaybook,
  evaluateAccountIcp,
  evaluateBatchIcp,
  formatUsdFloorRange,
} from '../engine/icpPlaybooks';
import {
  clearAllSnapshots,
  deleteSavedSnapshot,
  diffScanResults,
  listSavedSnapshots,
  saveSnapshot,
  togglePinSnapshot,
} from '../engine/snapshotStore';
import {
  MAX_WATCHLIST_HOSTS,
  acknowledgeAllDriftEvents,
  acknowledgeDriftEvent,
  addBatchToWatchlist,
  addToWatchlist,
  loadWatchlistState,
  removeFromWatchlist,
  type BatchPinWatchlistResult,
} from '../engine/watchlistStore';
import { downloadWatchlistResweepIcs } from '../engine/watchlistCalendar';
import { buildExportCsv, triggerCsvDownload } from '../engine/csvParser';
import { recordExport } from '../analytics/measurement';
import { useFunnel, useOffer } from '../analytics/funnel';
import { useBilling } from '../billing';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import {
  canShowPackUpgrade,
  formatDeliverablePackSummary,
  formatWorkbenchPackHeadline,
  formatWorkbenchPackLead,
  getRemainingFreeRuns,
} from '../engine/packCopy';
import {
  formatSample120AccountingLine,
  isRevopsSample120Sheet,
} from '../engine/revopsSample120';
import { auditSpfRecord } from '../engine/spfAudit';
import { GlassSelect, type GlassSelectOption } from './GlassSelect';
import {
  copyTextReliable,
  dmarcPillClass,
  formatUtcDateTime,
  resolveRowStatus,
  spfBadgeClass,
  spfStatusLabel,
  statusBadgeInfo,
} from './workbench/clipboard';

const ForensicInspectorRail = lazy(() =>
  import('./ForensicInspectorRail').then((m) => ({
    default: m.ForensicInspectorRail,
  }))
);
const MatrixView = lazy(() =>
  import('./workbench/MatrixView').then((m) => ({ default: m.MatrixView }))
);
const CompareView = lazy(() =>
  import('./workbench/CompareView').then((m) => ({ default: m.CompareView }))
);
const RejoinDiffView = lazy(() =>
  import('./workbench/RejoinDiffView').then((m) => ({
    default: m.RejoinDiffView,
  }))
);
const WatchlistView = lazy(() =>
  import('./workbench/WatchlistView').then((m) => ({
    default: m.WatchlistView,
  }))
);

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
  /** Bundled demonstration only; saved user snapshots are not samples. */
  isSample?: boolean;
  /** True when the 120-account RevOps synthetic sample CSV is active. */
  isSample120?: boolean;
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
  /** Navigate to the $29 once CSV Pack pricing anchor. */
  onViewPack?: () => void;
  /** Bridge-specific pricing navigation that avoids double-counting limit clicks. */
  onViewPackFromBridge?: () => void;
  /** Preview 120-account RevOps sample CSV. */
  onPreviewSample120?: () => void;
  /** SPA route navigation helper for inline links inside subviews. */
  onNavigate?: (path: string) => void;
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
  /** v3 Controlled or uncontrolled ICP Playbook state. */
  activePlaybook?: IcpPlaybook | null;
  onActivePlaybookChange?: (playbook: IcpPlaybook | null) => void;
  /** v3 Controlled or uncontrolled Watchlist state & callbacks. */
  watchlistState?: WatchlistState;
  onToggleWatchHost?: (host: string) => void;
  onPinHostsBatch?: (hosts: string[]) => BatchPinWatchlistResult;
  onRemoveWatchedHost?: (host: string) => void;
  onResweepWatchlist?: (hosts: string[]) => void;
  /** Alias for onResweepWatchlist aligned with blueprint Section 5.2. */
  onRescanWatchlist?: (hosts: string[]) => void;
  onAcknowledgeDrift?: (eventId?: string) => void;
  /** v3 Trigger opt-in subdomain CNAME probes (help/status/docs/careers) on one host. */
  onProbeSubdomains?: (host: string) => void;
  /** v3 Share scan URL handler. */
  onCopyShareUrl?: () => void;
  shareUrlCopied?: boolean;
  deepSubdomainScan?: boolean;
  /** Alias for deepSubdomainScan. */
  deepSubdomains?: boolean;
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
  { id: 'watchlist', label: 'Watchlist', keyHint: '5' },
];

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]);
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function fitBadgeClass(tier: AccountIcpAssessment['priorityTier']): string {
  if (tier === 'Hot') return 'wb-fit-badge is-hot';
  if (tier === 'Warm') return 'wb-fit-badge is-warm';
  return 'wb-fit-badge is-monitor';
}

function extractPreservedAccountId(row: BatchRow): string {
  const extras = row.extraColumns;
  const preferredKeys = ['account_id', 'Account ID', 'accountId', 'AccountId', 'crm_id', 'CRM ID'];
  for (const key of preferredKeys) {
    const val = extras[key];
    if (val && val.trim()) return val.trim();
  }
  const firstVal = Object.values(extras).find((v) => v && v.trim());
  return firstVal ? firstVal.trim() : `Row #${row.rowNumber}`;
}

function PaneLoadingFallback() {
  return (
    <div style={{ padding: '24px' }} aria-busy="true">
      <div className="bts-skeleton" style={{ height: '180px', width: '100%' }} />
    </div>
  );
}

export function IntelligenceWorkbench({
  rows,
  results,
  sheet,
  isSnapshot,
  isSample,
  isSample120 = false,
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
  onViewPack,
  onViewPackFromBridge,
  onPreviewSample120,
  onNavigate,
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
  activePlaybook,
  onActivePlaybookChange,
  watchlistState,
  onToggleWatchHost,
  onPinHostsBatch,
  onRemoveWatchedHost,
  onResweepWatchlist,
  onRescanWatchlist,
  onAcknowledgeDrift,
  onProbeSubdomains,
  onCopyShareUrl,
  shareUrlCopied = false,
  deepSubdomainScan = false,
  deepSubdomains,
}: IntelligenceWorkbenchProps) {
  const wbId = useId();
  const billing = useBilling();
  const showPackUpgrade = canShowPackUpgrade(billing);
  const sample120Active = isSample120 || isRevopsSample120Sheet(sheet);
  const [deliverableToggled, setDeliverableToggled] = useState<boolean | null>(null);
  const isSnapshotMode = Boolean(isSnapshot ?? isSample);
  const isDeepSubdomains = Boolean(deepSubdomains ?? deepSubdomainScan);

  // Controlled / uncontrolled view mode
  const [internalView, setInternalView] = useState<ViewMode>('table');
  const currentView = viewMode ?? internalView;
  const setView = useCallback(
    (next: ViewMode) => {
      setInternalView(next);
      onViewModeChange?.(next);
    },
    [onViewModeChange]
  );

  // Controlled / uncontrolled category filter
  const [internalCat, setInternalCat] = useState<CategoryFilter>('all');
  const currentCat: CategoryFilter = activeCategory ?? internalCat;
  const setCat = useCallback(
    (next: CategoryFilter) => {
      setInternalCat(next);
      onCategoryChange?.(next);
    },
    [onCategoryChange]
  );

  // Controlled / uncontrolled Forensic Inspector
  const [internalInspectedHost, setInternalInspectedHost] = useState<
    string | null
  >(null);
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

  // Controlled / uncontrolled ICP Playbook state
  const [internalPlaybook, setInternalPlaybook] = useState<IcpPlaybook>(
    BUILTIN_ICP_PLAYBOOKS[0]
  );
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [customVendors, setCustomVendors] = useState<string[]>([
    'Anthropic',
    'OpenAI',
    'Okta',
  ]);
  const [customWeakDmarc, setCustomWeakDmarc] = useState(false);
  const [customSpfWarn, setCustomSpfWarn] = useState(false);
  const [rankByFit, setRankByFit] = useState(true);

  const effectivePlaybook: IcpPlaybook =
    activePlaybook !== undefined && activePlaybook !== null
      ? activePlaybook
      : internalPlaybook;

  const setPlaybook = useCallback(
    (next: IcpPlaybook) => {
      setInternalPlaybook(next);
      onActivePlaybookChange?.(next);
    },
    [onActivePlaybookChange]
  );

  // Controlled / uncontrolled Watchlist state
  const [localWatchlist, setLocalWatchlist] = useState<WatchlistState>(() =>
    loadWatchlistState()
  );
  const effectiveWatchlist = watchlistState ?? localWatchlist;

  const watchedHostSet = useMemo(
    () => new Set(effectiveWatchlist.entries.map((e) => e.host)),
    [effectiveWatchlist.entries]
  );

  const unreadDriftCount = useMemo(
    () => effectiveWatchlist.events.filter((e) => !e.acknowledged).length,
    [effectiveWatchlist.events]
  );

  const handleToggleWatch = useCallback(
    (host: string) => {
      if (!host) return;
      if (onToggleWatchHost) {
        onToggleWatchHost(host);
        return;
      }
      if (watchedHostSet.has(host)) {
        setLocalWatchlist(removeFromWatchlist(host));
      } else {
        setLocalWatchlist(addToWatchlist(host, results[host]));
      }
    },
    [onToggleWatchHost, watchedHostSet, results]
  );

  const handleRemoveWatch = useCallback(
    (host: string) => {
      if (onRemoveWatchedHost) {
        onRemoveWatchedHost(host);
      } else if (onToggleWatchHost) {
        onToggleWatchHost(host);
      } else {
        setLocalWatchlist(removeFromWatchlist(host));
      }
    },
    [onRemoveWatchedHost, onToggleWatchHost]
  );

  const handlePinMultiple = useCallback(
    (hosts: string[]) => {
      if (onPinHostsBatch) {
        onPinHostsBatch(hosts);
        return;
      }
      if (onToggleWatchHost) {
        for (const h of hosts) {
          if (!watchedHostSet.has(h)) {
            onToggleWatchHost(h);
          }
        }
        return;
      }
      const batch = addBatchToWatchlist(hosts, results);
      setLocalWatchlist(batch.state);
    },
    [onPinHostsBatch, watchedHostSet, onToggleWatchHost, results]
  );

  const watchlistFunnel = useFunnel('workbench-watchlist');
  const [pinStripOpen, setPinStripOpen] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<{
    kind: 'pinned' | 'already' | 'cap' | 'storage-error';
    addedCount: number;
    totalSlots: number;
    skippedCapCount: number;
  } | null>(null);
  const [icsDownloaded, setIcsDownloaded] = useState(false);
  const icsTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (icsTimerRef.current !== null) window.clearTimeout(icsTimerRef.current);
    };
  }, []);

  const handleAckDrift = useCallback(
    (eventId?: string) => {
      if (onAcknowledgeDrift) {
        onAcknowledgeDrift(eventId);
        return;
      }
      setLocalWatchlist(
        eventId ? acknowledgeDriftEvent(eventId) : acknowledgeAllDriftEvents()
      );
    },
    [onAcknowledgeDrift]
  );

  const resweepHandler = onResweepWatchlist ?? onRescanWatchlist ?? onRetryFailed;

  const [searchQuery, setSearchQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [localSnapshots, setLocalSnapshots] = useState<SavedSnapshot[]>(() =>
    listSavedSnapshots()
  );
  const [localSnapshotDiff, setLocalSnapshotDiff] =
    useState<ActiveSnapshotDiffState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [internalComparePair, setInternalComparePair] = useState<
    [string, string] | null
  >(null);

  const historyWrapRef = useRef<HTMLDivElement | null>(null);
  const historyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ledgerHostRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);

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
      if (!isSample && key === 'batch-clay-json') recordExport();
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    }
  }, [isSample]);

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
  const remainingFreeRuns = getRemainingFreeRuns(deferredList.length, FREE_ROWS);

  const deliverableOfferInstance = useMemo(
    () => Symbol(),
    [sheet.sourceName, deferredList.length > 0]
  );
  const deliverableOpen =
    deliverableToggled ?? (deferredList.length > 0 && !isScanning);
  const deliverableOffer = useOffer(
    'deliverable_preview',
    deliverableOpen && showPackUpgrade && Boolean(onViewPack),
    deliverableOfferInstance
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

  const scannedValidHosts = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const res of scannedResults) {
      const host = res.normalizedHost || res.host;
      if (host && !seen.has(host)) {
        seen.add(host);
        list.push(host);
      }
    }
    return list;
  }, [scannedResults]);

  const allScannedPinned =
    scannedValidHosts.length > 0 &&
    scannedValidHosts.every((host) => watchedHostSet.has(host));

  const handlePostScanPinClick = useCallback(() => {
    if (scannedValidHosts.length === 0) return;

    if (pinFeedback?.kind === 'pinned' && allScannedPinned && pinStripOpen) {
      setView('watchlist');
      return;
    }

    if (allScannedPinned) {
      setPinFeedback({
        kind: 'already',
        addedCount: 0,
        totalSlots: effectiveWatchlist.entries.length,
        skippedCapCount: 0,
      });
      setPinStripOpen(true);
      return;
    }

    let batchRes: BatchPinWatchlistResult;
    if (onPinHostsBatch) {
      batchRes = onPinHostsBatch(scannedValidHosts);
    } else if (onToggleWatchHost) {
      const prevCount = effectiveWatchlist.entries.length;
      const toPin = scannedValidHosts.filter((h) => !watchedHostSet.has(h));
      const availableSlots = Math.max(0, MAX_WATCHLIST_HOSTS - prevCount);
      const willAdd = toPin.slice(0, availableSlots);
      const skippedCapCount = Math.max(0, toPin.length - willAdd.length);
      for (const h of willAdd) {
        onToggleWatchHost(h);
      }
      batchRes = {
        state: {
          ...effectiveWatchlist,
          entries: effectiveWatchlist.entries,
        },
        addedCount: willAdd.length,
        alreadyPinnedCount: scannedValidHosts.length - toPin.length,
        skippedCapCount,
        storageError: false,
      };
    } else {
      batchRes = addBatchToWatchlist(scannedValidHosts, results);
      setLocalWatchlist(batchRes.state);
    }

    const totalSlots =
      onPinHostsBatch || !onToggleWatchHost
        ? batchRes.state.entries.length
        : Math.min(MAX_WATCHLIST_HOSTS, effectiveWatchlist.entries.length + batchRes.addedCount);

    if (batchRes.storageError) {
      setPinFeedback({
        kind: 'storage-error',
        addedCount: 0,
        totalSlots,
        skippedCapCount: batchRes.skippedCapCount,
      });
      setPinStripOpen(true);
      return;
    }

    if (batchRes.addedCount > 0) {
      watchlistFunnel.watchlistPinned();
    }

    if (batchRes.skippedCapCount > 0) {
      setPinFeedback({
        kind: 'cap',
        addedCount: batchRes.addedCount,
        totalSlots,
        skippedCapCount: batchRes.skippedCapCount,
      });
    } else if (batchRes.addedCount > 0) {
      setPinFeedback({
        kind: 'pinned',
        addedCount: batchRes.addedCount,
        totalSlots,
        skippedCapCount: 0,
      });
    } else {
      setPinFeedback({
        kind: 'already',
        addedCount: 0,
        totalSlots,
        skippedCapCount: 0,
      });
    }
    setPinStripOpen(true);
  }, [
    allScannedPinned,
    effectiveWatchlist,
    onPinHostsBatch,
    onToggleWatchHost,
    pinFeedback?.kind,
    pinStripOpen,
    results,
    scannedValidHosts,
    setView,
    watchedHostSet,
    watchlistFunnel,
  ]);

  const handleDownloadPostScanIcs = useCallback(() => {
    const pinnedCount = Math.max(
      effectiveWatchlist.entries.length,
      pinFeedback?.totalSlots ?? 0,
      scannedValidHosts.length
    );
    if (pinnedCount <= 0) return;
    const ok = downloadWatchlistResweepIcs(pinnedCount);
    if (!ok) return;
    watchlistFunnel.watchlistIcsDownloaded('workbench');
    setIcsDownloaded(true);
    if (icsTimerRef.current !== null) window.clearTimeout(icsTimerRef.current);
    icsTimerRef.current = window.setTimeout(() => setIcsDownloaded(false), 2400);
  }, [
    effectiveWatchlist.entries.length,
    pinFeedback?.totalSlots,
    scannedValidHosts.length,
    watchlistFunnel,
  ]);

  // Precompute maturity scorecards, ICP assessments, and extension blind-spot stats
  const scorecardsByHost = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeMaturityScorecard>>();
    for (const res of scannedResults) {
      map.set(res.normalizedHost || res.host, computeMaturityScorecard(res));
    }
    return map;
  }, [scannedResults]);

  const icpByHost = useMemo(() => {
    const map = new Map<string, AccountIcpAssessment>();
    for (const res of scannedResults) {
      map.set(
        res.normalizedHost || res.host,
        evaluateAccountIcp(res, effectivePlaybook)
      );
    }
    return map;
  }, [scannedResults, effectivePlaybook]);

  const extStatsByHost = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getVendorExtensionStats>>();
    for (const res of scannedResults) {
      map.set(res.normalizedHost || res.host, getVendorExtensionStats(res));
    }
    return map;
  }, [scannedResults]);

  const batchIcpRollup = useMemo(
    () => evaluateBatchIcp(scannedResults, effectivePlaybook),
    [scannedResults, effectivePlaybook]
  );

  // Snapshot host diff lookup map
  const hostDiffByHost = useMemo(() => {
    const map = new Map<string, SnapshotDiff['hostDiffs'][number]>();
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

  // Executive Territory Deliverable Preview metrics (100% real scanned results only)
  const deliverableMetrics = useMemo(() => {
    let blindSpotSignals = 0;
    let totalVendorSignals = 0;
    let spoofingRiskHosts = 0;
    let spfOverflowHosts = 0;

    for (const res of scannedResults) {
      const ext = getVendorExtensionStats(res);
      blindSpotSignals += ext.blindSpotCount;
      totalVendorSignals += ext.total;
      if (
        res.status !== 'Inconclusive' &&
        res.status !== 'Domain not found' &&
        (!res.dmarcPolicy || res.dmarcPolicy === 'p=none')
      ) {
        spoofingRiskHosts += 1;
      }
      if (res.status !== 'Inconclusive' && res.status !== 'Domain not found') {
        const spf = auditSpfRecord(res);
        if (spf.lookupCount > 10 || spf.status === 'overflow') {
          spfOverflowHosts += 1;
        }
      }
    }

    const blindSpotPct =
      totalVendorSignals > 0
        ? Math.round((blindSpotSignals / totalVendorSignals) * 100)
        : 0;

    const livePreviewRows: Array<{
      row: BatchRow;
      res: DomainScanResult;
      accountId: string;
      vendors: string[];
      blindSpotPct: number;
      spfLookups: number;
      spfStatus: ReturnType<typeof auditSpfRecord>['status'];
      priorityHook: string;
    }> = [];
    const seenLiveHosts = new Set<string>();
    for (const row of rows) {
      if (!row.host || row.isInvalid || row.isDuplicate || seenLiveHosts.has(row.host)) continue;
      if (deferredSet.has(row.host)) continue;
      const res = results[row.host];
      if (!res || res.status === 'Deferred' || res.status === 'Invalid') continue;
      seenLiveHosts.add(row.host);
      const vendors = getDetectedVendors(res).map((s) => s.name);
      const ext = getVendorExtensionStats(res);
      const spf = auditSpfRecord(res);
      const hook =
        spf.lookupCount > 10
          ? `SPF ${spf.lookupCount}/10 RFC 7208 overflow`
          : !res.dmarcPolicy || res.dmarcPolicy === 'p=none'
            ? `DMARC ${res.dmarcPolicy ?? 'missing'} spoofing risk`
            : ext.blindSpotPct >= 50
              ? `${ext.blindSpotPct}% DNS-only blind-spot`
              : `${vendors.length} verified DNS signals`;
      livePreviewRows.push({
        row,
        res,
        accountId: extractPreservedAccountId(row),
        vendors,
        blindSpotPct: ext.blindSpotPct,
        spfLookups: spf.lookupCount,
        spfStatus: spf.status,
        priorityHook: hook,
      });
      if (livePreviewRows.length >= FREE_ROWS) break;
    }

    const deferredPreviewRows: Array<{ row: BatchRow; accountId: string }> = [];
    const seenDeferredHosts = new Set<string>();
    for (const row of rows) {
      if (!row.host || row.isInvalid || row.isDuplicate || seenDeferredHosts.has(row.host)) continue;
      if (!deferredSet.has(row.host)) continue;
      seenDeferredHosts.add(row.host);
      deferredPreviewRows.push({
        row,
        accountId: extractPreservedAccountId(row),
      });
      if (deferredPreviewRows.length >= 4) break;
    }

    return {
      blindSpotSignals,
      totalVendorSignals,
      blindSpotPct,
      spoofingRiskHosts,
      spfOverflowHosts,
      uniqueVendors: kpis.uniqueVendorCount,
      livePreviewRows,
      deferredPreviewRows,
    };
  }, [deferredSet, kpis.uniqueVendorCount, results, rows, scannedResults]);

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

  // Filtered rows with REAL per-row category filtering + live ICP Fit re-ranking
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hasAnyResults = Object.keys(results).length > 0;

    const matching = rows.filter((row) => {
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

    if (!rankByFit) return matching;

    return [...matching].sort((a, b) => {
      const aInvalid = a.isInvalid || deferredSet.has(a.host);
      const bInvalid = b.isInvalid || deferredSet.has(b.host);
      if (aInvalid !== bInvalid) return aInvalid ? 1 : -1;

      const scoreA = a.host ? (icpByHost.get(a.host)?.fitScore ?? -1) : -1;
      const scoreB = b.host ? (icpByHost.get(b.host)?.fitScore ?? -1) : -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.rowNumber - b.rowNumber;
    });
  }, [
    rows,
    results,
    deferredSet,
    isScanning,
    currentCat,
    searchQuery,
    rankByFit,
    icpByHost,
  ]);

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
      if (
        event.key !== 'j' &&
        event.key !== 'J' &&
        event.key !== 'k' &&
        event.key !== 'K'
      ) {
        return;
      }
      const buttons = ledgerHostRefs.current.filter(
        (el): el is HTMLButtonElement => Boolean(el)
      );
      if (buttons.length === 0) return;

      event.preventDefault();
      const activeIdx = buttons.findIndex((el) => el === document.activeElement);
      const nextIdx =
        event.key === 'j' || event.key === 'J'
          ? activeIdx < 0
            ? 0
            : Math.min(buttons.length - 1, activeIdx + 1)
          : activeIdx < 0
            ? buttons.length - 1
            : Math.max(0, activeIdx - 1);
      buttons[nextIdx]?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentView, filteredRows.length]);

  // Custom Vendor Stack GlassSelect options (all 134 vendors)
  const customVendorSelectOptions = useMemo<GlassSelectOption[]>(() => {
    const selectedSet = new Set(customVendors);
    return VENDOR_CATALOG.map((spec) => ({
      value: spec.name,
      label: spec.name,
      meta: `${CATEGORY_META[spec.category].shortLabel} · ${spec.recordTypes[0]}`,
      disabled: selectedSet.has(spec.name),
    }));
  }, [customVendors]);

  const applyCustomPlaybook = useCallback(
    (
      mode: PlaybookMode,
      vendors: string[],
      weakDmarc: boolean,
      spfWarn: boolean
    ) => {
      setPlaybook(
        buildCustomPlaybook(mode, vendors, {
          weakOrMissingDmarc: weakDmarc,
          spfWarningOrOverflow: spfWarn,
        })
      );
    },
    [setPlaybook]
  );

  const handlePlaybookModeSwitch = useCallback(
    (nextMode: PlaybookMode) => {
      if (customEditorOpen || effectivePlaybook.isCustom) {
        applyCustomPlaybook(
          nextMode,
          customVendors,
          customWeakDmarc,
          customSpfWarn
        );
      } else {
        setPlaybook({ ...effectivePlaybook, mode: nextMode });
      }
    },
    [
      customEditorOpen,
      effectivePlaybook,
      applyCustomPlaybook,
      customVendors,
      customWeakDmarc,
      customSpfWarn,
      setPlaybook,
    ]
  );

  const handleAddCustomVendor = useCallback(
    (vendorName: string) => {
      if (!vendorName || customVendors.includes(vendorName)) return;
      if (customVendors.length >= 12) return;
      const next = [...customVendors, vendorName];
      setCustomVendors(next);
      applyCustomPlaybook(
        effectivePlaybook.mode,
        next,
        customWeakDmarc,
        customSpfWarn
      );
    },
    [
      customVendors,
      applyCustomPlaybook,
      effectivePlaybook.mode,
      customWeakDmarc,
      customSpfWarn,
    ]
  );

  const handleRemoveCustomVendor = useCallback(
    (vendorName: string) => {
      const next = customVendors.filter((v) => v !== vendorName);
      setCustomVendors(next);
      applyCustomPlaybook(
        effectivePlaybook.mode,
        next,
        customWeakDmarc,
        customSpfWarn
      );
    },
    [
      customVendors,
      applyCustomPlaybook,
      effectivePlaybook.mode,
      customWeakDmarc,
      customSpfWarn,
    ]
  );

  // Compare candidates
  const compareCandidates = useMemo(
    () =>
      scannedResults.filter(
        (r) => r.status !== 'Invalid' && r.status !== 'Deferred'
      ),
    [scannedResults]
  );

  const setCompareHosts = useCallback(
    (next: [string, string]) => {
      setInternalComparePair(next);
      onComparePairChange?.(next);
    },
    [onComparePairChange]
  );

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
    [
      currentInspectedHost,
      results,
      compareCandidates,
      setCompareHosts,
      setView,
    ]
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
    if (!isSample && filteredRows.some((row) => row.host && results[row.host])) recordExport();
  }, [onExportCsv, filteredRows, sheet, results, isSample]);

  const handleCopyBatchClayJson = useCallback(async () => {
    const { buildBatchClayJson } = await import('../engine/aiBridge');
    const filteredSheet: ParsedSheet = {
      ...sheet,
      rows: filteredRows,
      totalRows: filteredRows.length,
    };
    const jsonText = buildBatchClayJson(filteredSheet, results, effectivePlaybook);
    await triggerCopy('batch-clay-json', jsonText);
  }, [sheet, filteredRows, results, effectivePlaybook, triggerCopy]);

  const handleShareScanUrl = useCallback(async () => {
    if (onCopyShareUrl) {
      onCopyShareUrl();
      setCopiedKey('share-url');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((curr) => (curr === 'share-url' ? null : curr));
      }, 1800);
      return;
    }
    if (typeof window === 'undefined') return;
    const hosts = sheet.uniqueHosts.slice(0, 10);
    const url = new URL(`${window.location.origin}/`);
    if (hosts.length > 0) url.searchParams.set('scan', hosts.join(','));
    if (isDeepSubdomains) url.searchParams.set('deep', '1');
    if (!effectivePlaybook.isCustom) {
      url.searchParams.set('playbook', effectivePlaybook.id);
    }
    await triggerCopy('share-url', url.toString());
  }, [
    onCopyShareUrl,
    sheet.uniqueHosts,
    isDeepSubdomains,
    effectivePlaybook,
    triggerCopy,
  ]);

  const handleOpenPlate = useCallback(() => {
    const inspectedRes = currentInspectedHost
      ? results[currentInspectedHost]
      : undefined;
    const primaryRes =
      inspectedRes ??
      scannedResults.find((r) => r.status === 'Match') ??
      scannedResults[0];
    onOpenBrief(primaryRes);
  }, [currentInspectedHost, results, scannedResults, onOpenBrief]);

  const handleSaveCurrentSnapshot = useCallback(() => {
    if (scannedResults.length === 0) return;
    const subset: Record<string, DomainScanResult> = {};
    for (const res of scannedResults) {
      subset[res.normalizedHost || res.host] = res;
    }
    saveSnapshot({
      isSample,
      sourceName: sheet.sourceName,
      hosts: Object.keys(subset),
      results: subset,
    });
    setLocalSnapshots(listSavedSnapshots());
  }, [scannedResults, sheet.sourceName, isSample]);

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

  const inspectedResult = useMemo(() => {
    if (!currentInspectedHost) return null;
    if (results[currentInspectedHost]) return results[currentInspectedHost];
    const watchedEntry = effectiveWatchlist.entries.find(
      (e) => e.host === currentInspectedHost
    );
    return watchedEntry?.latestResult ?? null;
  }, [currentInspectedHost, results, effectiveWatchlist.entries]);

  const inspectedRowExtras = useMemo(() => {
    if (!currentInspectedHost) return undefined;
    const match = rows.find((r) => r.host === currentInspectedHost);
    return match?.extraColumns;
  }, [rows, currentInspectedHost]);

  const extraCsvHeaders = useMemo(
    () => sheet.headers.filter((h) => h !== sheet.domainColumn).slice(0, 2),
    [sheet.headers, sheet.domainColumn]
  );

  const hasAnyResults = Object.keys(results).length > 0;
  const dmarcDenominator = Math.max(1, kpis.resolvedCount || kpis.scannedCount);
  const dmarcRatio = kpis.dmarcEnforcedCount / dmarcDenominator;
  const isShareCopied = shareUrlCopied || copiedKey === 'share-url';

  return (
    <section
      className="wb-root"
      aria-label="RevOps DNS Intelligence Workbench"
    >
      {/* Stratum 1: 6 Hairline KPI Strip */}
      <div
        className="wb-kpi-strip"
        role="region"
        aria-label="Batch telemetry metrics"
      >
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

        {/* KPI #2 Upgraded to Extension Blind-Spot */}
        <div className="wb-kpi-cell">
          <span className="wb-kpi-label">Extension Blind-Spot</span>
          <span
            className="wb-kpi-value"
            style={{ color: 'var(--bts-signal-bright)' }}
          >
            {batchIcpRollup.avgBlindSpotPct}%
          </span>
          <div className="wb-kpi-bar" aria-hidden="true">
            <div
              className="wb-kpi-bar-fill"
              style={
                {
                  '--fill': batchIcpRollup.avgBlindSpotPct / 100,
                } as React.CSSProperties
              }
            />
          </div>
          <small>
            {batchIcpRollup.totalBlindSpotSignals} DNS-only signals caught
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
            {kpis.dmarcEnforcedCount} /{' '}
            {kpis.resolvedCount || kpis.scannedCount}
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

      {/* Stratum 1b: Sell-Against / Sell-Alongside ICP Playbook Command Strip */}
      <div
        className="wb-playbook-bar"
        role="region"
        aria-label="ICP Playbook scoring and motion controls"
      >
        <div className="wb-playbook-mode">
          <div
            className="bts-segmented"
            role="group"
            aria-label="Playbook sales motion"
          >
            <button
              type="button"
              className={`bts-segmented-btn${effectivePlaybook.mode === 'sell-against' ? ' is-active' : ''}`}
              aria-pressed={effectivePlaybook.mode === 'sell-against'}
              title="Score accounts running target competitor or legacy vendors for rip-and-replace outreach."
              onClick={() => handlePlaybookModeSwitch('sell-against')}
            >
              Sell against
            </button>
            <button
              type="button"
              className={`bts-segmented-btn${effectivePlaybook.mode === 'sell-alongside' ? ' is-active' : ''}`}
              aria-pressed={effectivePlaybook.mode === 'sell-alongside'}
              title="Score accounts running complementary ecosystem tools for integration or co-sell outreach."
              onClick={() => handlePlaybookModeSwitch('sell-alongside')}
            >
              Sell alongside
            </button>
          </div>
        </div>

        <div
          className="wb-playbook-presets"
          role="group"
          aria-label="Built-in and custom ICP playbooks"
        >
          {BUILTIN_ICP_PLAYBOOKS.map((pb) => {
            const active =
              !customEditorOpen &&
              !effectivePlaybook.isCustom &&
              effectivePlaybook.id === pb.id;
            return (
              <button
                key={pb.id}
                type="button"
                className={`wb-playbook-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                title={pb.description}
                onClick={() => {
                  setCustomEditorOpen(false);
                  setPlaybook(pb);
                }}
              >
                <span>{pb.shortLabel}</span>
              </button>
            );
          })}

          <button
            type="button"
            className={`wb-playbook-chip${customEditorOpen || effectivePlaybook.isCustom ? ' is-active' : ''}`}
            aria-expanded={customEditorOpen}
            title="Select 1 to 12 target vendors for a custom ICP playbook"
            onClick={() => {
              const nextOpen = !customEditorOpen;
              setCustomEditorOpen(nextOpen);
              if (nextOpen) {
                applyCustomPlaybook(
                  effectivePlaybook.mode,
                  customVendors,
                  customWeakDmarc,
                  customSpfWarn
                );
              }
            }}
          >
            <span>
              Custom stack
              {effectivePlaybook.isCustom ? ` (${customVendors.length})` : ''}
            </span>
          </button>
        </div>

        <div className="wb-playbook-summary">
          <span className="wb-fit-badge is-hot">
            Hot {batchIcpRollup.hotCount}
          </span>
          <span className="wb-fit-badge is-warm">
            Warm {batchIcpRollup.warmCount}
          </span>
          <span className="wb-fit-badge is-monitor">
            Monitor {batchIcpRollup.monitorCount}
          </span>
          <span
            className="wb-spend-chip"
            title={SPEND_ESTIMATE_DISCLOSURE}
          >
            Est. SaaS Floor{' '}
            {formatUsdFloorRange(batchIcpRollup.aggregateSpendFloorUsd)}
          </span>
          <button
            type="button"
            className={`bts-chip${rankByFit ? ' is-active' : ''}`}
            aria-pressed={rankByFit}
            onClick={() => setRankByFit((prev) => !prev)}
            title="Toggle between ICP Fit score ranking and original CSV row order"
          >
            <ArrowUpDown size={12} aria-hidden="true" />
            {rankByFit ? 'Ranked by Fit' : 'Row Order'}
          </button>
        </div>

        {customEditorOpen && (
          <div className="wb-playbook-custom">
            <GlassSelect
              options={customVendorSelectOptions}
              value=""
              placeholder="Add target vendor (up to 12)..."
              header="134 VERIFIED DNS VENDORS"
              ariaLabel="Add target vendor to custom ICP playbook"
              onChange={handleAddCustomVendor}
            />

            <button
              type="button"
              className={`bts-chip${customWeakDmarc ? ' is-active' : ''}`}
              aria-pressed={customWeakDmarc}
              onClick={() => {
                const next = !customWeakDmarc;
                setCustomWeakDmarc(next);
                applyCustomPlaybook(
                  effectivePlaybook.mode,
                  customVendors,
                  next,
                  customSpfWarn
                );
              }}
            >
              Weak / missing DMARC (+25)
            </button>

            <button
              type="button"
              className={`bts-chip${customSpfWarn ? ' is-active' : ''}`}
              aria-pressed={customSpfWarn}
              onClick={() => {
                const next = !customSpfWarn;
                setCustomSpfWarn(next);
                applyCustomPlaybook(
                  effectivePlaybook.mode,
                  customVendors,
                  customWeakDmarc,
                  next
                );
              }}
            >
              SPF warn / overflow (+15)
            </button>

            {customVendors.map((name) => (
              <span key={name} className="bts-badge bts-badge-signal">
                {name}
                <button
                  type="button"
                  style={{
                    border: 0,
                    background: 'transparent',
                    padding: 0,
                    display: 'inline-flex',
                    color: 'inherit',
                  }}
                  aria-label={`Remove ${name} from custom stack`}
                  onClick={() => handleRemoveCustomVendor(name)}
                >
                  <X size={11} aria-hidden="true" />
                </button>
              </span>
            ))}

            {customVendors.length > 0 && (
              <button
                type="button"
                className="bts-btn bts-btn-ghost bts-btn-sm"
                onClick={() => {
                  setCustomVendors([]);
                  applyCustomPlaybook(
                    effectivePlaybook.mode,
                    [],
                    customWeakDmarc,
                    customSpfWarn
                  );
                }}
              >
                Clear stack
              </button>
            )}
          </div>
        )}

        <p className="wb-playbook-disclosure">
          <strong>{effectivePlaybook.name}</strong> ({effectivePlaybook.mode === 'sell-against' ? 'Sell against' : 'Sell alongside'}):{' '}
          {effectivePlaybook.description} {SPEND_ESTIMATE_DISCLOSURE}
        </p>
      </div>

      {/* Stratum 2: Search, Spectral Category Filters, 5-Mode Switcher, History & Exports */}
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
                  <span
                    className="bts-cat-dot"
                    data-cat={cat}
                    aria-hidden="true"
                  />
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
          {/* 5-Mode Arrow-Key Switcher (Ledger | Matrix | Compare | Rejoin | Watchlist) */}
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
                  {tab.id === 'table' && (
                    <LayoutList size={13} aria-hidden="true" />
                  )}
                  {tab.id === 'heatmap' && (
                    <Grid3x3 size={13} aria-hidden="true" />
                  )}
                  {tab.id === 'compare' && (
                    <GitCompareArrows size={13} aria-hidden="true" />
                  )}
                  {tab.id === 'diff' && <Split size={13} aria-hidden="true" />}
                  {tab.id === 'watchlist' && (
                    <Star
                      size={13}
                      fill={
                        effectiveWatchlist.entries.length > 0
                          ? 'currentColor'
                          : 'none'
                      }
                      aria-hidden="true"
                    />
                  )}
                  <span>{tab.label}</span>
                  {tab.id === 'watchlist' &&
                    effectiveWatchlist.entries.length > 0 && (
                      <span
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.69rem' }}
                      >
                        {effectiveWatchlist.entries.length}
                        {unreadDriftCount > 0 ? '!' : ''}
                      </span>
                    )}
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
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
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
                className="bts-popover-menu is-right wb-history-menu"
                style={{
                  minWidth: 'min(310px, calc(100vw - 28px))',
                  maxWidth: 'min(360px, calc(100vw - 28px))',
                }}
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
                    style={{
                      padding: '12px 9px',
                      fontSize: '0.78rem',
                      lineHeight: 1.45,
                    }}
                  >
                    No saved snapshots in this browser yet. Completed live scans
                    auto-save locally, or click Save to store this batch as a
                    diff baseline.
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
                                formatUtcDateTime(snap.savedUtc)}{' '}
                              · {snap.summary.accountCount} hosts ·{' '}
                              {snap.summary.uniqueVendorCount} vendors
                            </div>
                          </div>
                          {!snapshots && (
                            <div
                              style={{
                                display: 'inline-flex',
                                gap: '2px',
                                flexShrink: 0,
                              }}
                            >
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
                                  setLocalSnapshots(
                                    deleteSavedSnapshot(snap.id)
                                  )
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
            className={`bts-btn bts-btn-secondary bts-btn-sm${isShareCopied ? ' is-copied' : ''}`}
            disabled={sheet.uniqueHosts.length === 0}
            onClick={() => void handleShareScanUrl()}
          >
            {isShareCopied ? (
              <>
                <Check size={13} aria-hidden="true" />
                Scan URL Copied
              </>
            ) : (
              <>
                <Link2 size={13} aria-hidden="true" />
                Share Scan URL
              </>
            )}
          </button>

          <button
            type="button"
            className={`bts-btn bts-btn-secondary bts-btn-sm${copiedKey === 'batch-clay-json' ? ' is-copied' : ''}`}
            disabled={scannedResults.length === 0}
            onClick={() => void handleCopyBatchClayJson()}
          >
            {copiedKey === 'batch-clay-json' ? (
              <>
                <Check size={13} aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Code2 size={13} aria-hidden="true" />
                Copy Clay JSON
              </>
            )}
          </button>

          <button
            type="button"
            className="bts-btn bts-btn-secondary bts-btn-sm"
            disabled={scannedResults.length === 0}
            onClick={handleOpenPlate}
          >
            <ImageDown size={13} aria-hidden="true" />
            Export Plate PNG
          </button>

          {scannedResults.length > 0 && !isScanning && (
            <button
              type="button"
              className={`bts-btn ${deliverableOpen ? 'bts-btn-signal' : 'bts-btn-secondary'} bts-btn-sm`}
              data-testid="toggle-deliverable-preview"
              aria-expanded={deliverableOpen}
              onClick={() => {
                const next = !deliverableOpen;
                setDeliverableToggled(next);
                if (next) {
                  deliverableOffer.funnel.deliverablePreview();
                }
              }}
            >
              Preview Executive Territory Deliverable
            </button>
          )}

          {scannedValidHosts.length > 0 && !isScanning && (
            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-sm wb-pin-batch-btn"
              data-testid="pin-batch-watchlist-btn"
              onClick={handlePostScanPinClick}
            >
              {pinFeedback?.kind === 'pinned' && allScannedPinned ? (
                <>
                  <Check size={13} style={{ color: 'var(--bts-status-ok)' }} aria-hidden="true" />
                  <span>Pinned {scannedValidHosts.length} to Watchlist</span>
                </>
              ) : allScannedPinned ? (
                <>
                  <Check size={13} style={{ color: 'var(--bts-status-ok)' }} aria-hidden="true" />
                  <span>
                    In local Watchlist ({scannedValidHosts.length}/{scannedValidHosts.length})
                  </span>
                </>
              ) : (
                <>
                  <Star size={13} aria-hidden="true" />
                  <span>
                    Track Stack Changes (Pin these {scannedValidHosts.length} to local Watchlist)
                  </span>
                </>
              )}
            </button>
          )}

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

      {/* Post-Scan Watchlist Pin Confirmation & Local .ics Strip (only opens on click — CLS = 0) */}
      {pinStripOpen && pinFeedback && !isScanning && scannedValidHosts.length > 0 && (
        <div
          className="wb-pin-confirm-strip"
          data-testid="pin-confirm-strip"
          role="status"
          aria-live="polite"
        >
          <div className="wb-pin-confirm-copy">
            {pinFeedback.kind === 'storage-error' ? (
              <span style={{ color: 'var(--bts-status-warn)', fontWeight: 500 }}>
                Browser storage blocked or full — export JSON or allow localStorage.
              </span>
            ) : pinFeedback.kind === 'cap' ? (
              <>
                <span style={{ color: 'var(--bts-status-warn)', fontWeight: 500 }}>
                  {pinFeedback.addedCount > 0
                    ? `Pinned ${pinFeedback.addedCount} ${pinFeedback.addedCount === 1 ? 'account' : 'accounts'} before reaching the local limit (${MAX_WATCHLIST_HOSTS}/${MAX_WATCHLIST_HOSTS} hosts). Remove older entries in Watchlist to pin new accounts.`
                    : `Local Watchlist is full (${MAX_WATCHLIST_HOSTS}/${MAX_WATCHLIST_HOSTS} hosts). Remove older entries in Watchlist to pin new accounts.`}
                </span>
                <span className="wb-pin-confirm-sub">
                  100% browser-local snapshot &amp; calendar file — no account, no cloud crawler,
                  no alert emails.
                </span>
              </>
            ) : (
              <>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Check
                    size={14}
                    style={{ color: 'var(--bts-status-ok)', flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <span>
                    {pinFeedback.addedCount > 0 ? (
                      <>
                        Pinned <strong className="bts-num">{pinFeedback.addedCount}</strong>{' '}
                        {pinFeedback.addedCount === 1 ? 'account' : 'accounts'} to local Watchlist (
                        <span className="bts-mono bts-num">
                          {Math.max(effectiveWatchlist.entries.length, pinFeedback.totalSlots)}/
                          {MAX_WATCHLIST_HOSTS}
                        </span>{' '}
                        local slots · 2-check anti-flake).
                      </>
                    ) : (
                      <>
                        All <strong className="bts-num">{scannedValidHosts.length}</strong>{' '}
                        {scannedValidHosts.length === 1 ? 'account is' : 'accounts are'} in local
                        Watchlist (
                        <span className="bts-mono bts-num">
                          {Math.max(effectiveWatchlist.entries.length, pinFeedback.totalSlots)}/
                          {MAX_WATCHLIST_HOSTS}
                        </span>{' '}
                        local slots · 2-check anti-flake).
                      </>
                    )}
                  </span>
                </span>
                <span className="wb-pin-confirm-sub">
                  100% browser-local snapshot &amp; calendar file — no account, no cloud crawler,
                  no alert emails.
                </span>
              </>
            )}
          </div>

          <div className="wb-pin-confirm-actions">
            {pinFeedback.kind !== 'storage-error' && (
              <button
                type="button"
                className={`bts-btn bts-btn-signal bts-btn-sm${icsDownloaded ? ' is-copied' : ''}`}
                data-testid="pin-confirm-ics-btn"
                onClick={handleDownloadPostScanIcs}
              >
                {icsDownloaded ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    <span>Reminder .ics downloaded</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus size={13} aria-hidden="true" />
                    <span>Add 30-Day Re-Sweep Reminder (.ics)</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-sm"
              onClick={() => setView('watchlist')}
            >
              Open Watchlist
            </button>
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm wb-pin-dismiss-btn"
              aria-label="Dismiss Watchlist confirmation"
              onClick={() => setPinStripOpen(false)}
            >
              <X size={13} aria-hidden="true" />
              <span className="wb-pin-dismiss-label">Dismiss</span>
            </button>
          </div>
        </div>
      )}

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
            <AlertTriangle
              size={15}
              style={{ flexShrink: 0 }}
              aria-hidden="true"
            />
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

      {/* 120-Account RevOps Sample Accounting Strip */}
      {sample120Active && (
        <div
          className="wb-sample120-bar"
          role="status"
          aria-live="polite"
          data-testid="sample-120-accounting"
        >
          <span className="bts-badge bts-badge-warn bts-mono">
            SAMPLE · Synthetic CRM IDs
          </span>
          <span className="bts-mono bts-num wb-sample120-copy">
            {formatSample120AccountingLine(
              sheet.uniqueHosts.length,
              sheet.duplicateRows,
              Math.min(scannedResults.length, sheet.uniqueHosts.length),
              deferredList.length,
              FREE_ROWS
            )}
          </span>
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
              {deferredList.length === 1 ? 'host' : 'hosts'} deferred in this
              batch ({remainingFreeRuns} free{' '}
              {remainingFreeRuns === 1 ? 'run' : 'runs'} left; excluded from
              matched/maturity KPI denominators).
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            {onScanNextSlice && (
              <button
                type="button"
                className="bts-btn bts-btn-signal bts-btn-sm"
                onClick={onScanNextSlice}
              >
                Scan Next {Math.min(FREE_ROWS, deferredList.length)}
              </button>
            )}
            {onViewPack && showPackUpgrade && (
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={onViewPack}
              >
                Run up to {PACK_ROWS} at once ($29 once)
              </button>
            )}
          </div>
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
              {effectiveSnapshotDiff.baselineUtc.includes('T')
                ? formatUtcDateTime(effectiveSnapshotDiff.baselineUtc)
                : effectiveSnapshotDiff.baselineUtc}
              )
            </span>
            <span className="wb-diff-badge is-added">
              +{effectiveSnapshotDiff.diff.summary.totalAdded} Added
            </span>
            <span className="wb-diff-badge is-removed">
              -{effectiveSnapshotDiff.diff.summary.totalRemoved} Removed
            </span>
            {effectiveSnapshotDiff.diff.summary.totalDmarcChanges > 0 && (
              <span className="wb-diff-badge is-changed">
                {effectiveSnapshotDiff.diff.summary.totalDmarcChanges} DMARC
                shifts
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
        <div className="wb-main-pane">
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
                        data-shipsite-sample=""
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
                  {/* Desktop Ledger Table (5 cols when docked, 6 when full — Inspect 100% unclipped) */}
                  <div className="wb-table-wrap">
                    <table className="wb-table">
                      <thead>
                        <tr>
                          <th>ACCOUNT / HOST</th>
                          <th>DETECTED STACK</th>
                          <th>ICP FIT & FLOOR</th>
                          <th>MATURITY & AUTH</th>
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
                              : allVendors.filter(
                                  (v) => v.category === currentCat
                                );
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
                              ? Math.max(
                                  0,
                                  matchingVendors.length - maxStackPills
                                )
                              : 0;

                          const scorecard = row.host
                            ? scorecardsByHost.get(row.host)
                            : undefined;
                          const icp = row.host
                            ? icpByHost.get(row.host)
                            : undefined;
                          const extStats = row.host
                            ? extStatsByHost.get(row.host)
                            : undefined;
                          const hostDiff = row.host
                            ? hostDiffByHost.get(row.host)
                            : undefined;
                          const isSelected =
                            Boolean(row.host) &&
                            currentInspectedHost === row.host;
                          const canInspect = Boolean(
                            res && row.host && !row.isInvalid
                          );
                          const isWatched = Boolean(
                            row.host && watchedHostSet.has(row.host)
                          );

                          return (
                            <tr
                              key={`row-${row.rowNumber}-${row.rawDomain}`}
                              className={`wb-row${isSelected ? ' is-selected' : ''}`}
                            >
                              {/* Host, Watchlist Star & Row Meta */}
                              <td
                                style={{
                                  minWidth: inspectedResult ? '146px' : '195px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '7px',
                                  }}
                                >
                                  {row.host && !row.isInvalid && (
                                    <button
                                      type="button"
                                      className={`wb-watch-star${isWatched ? ' is-watched' : ''}`}
                                      aria-pressed={isWatched}
                                      aria-label={
                                        isWatched
                                          ? `Unpin ${row.host} from Watchlist`
                                          : `Pin ${row.host} to Watchlist`
                                      }
                                      title={
                                        isWatched
                                          ? 'Pinned to Watchlist'
                                          : 'Pin to Watchlist'
                                      }
                                      onClick={() =>
                                        handleToggleWatch(row.host)
                                      }
                                    >
                                      <Star
                                        size={12}
                                        fill={
                                          isWatched ? 'currentColor' : 'none'
                                        }
                                        aria-hidden="true"
                                      />
                                    </button>
                                  )}

                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '3px',
                                      minWidth: 0,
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
                                          onClick={(e) =>
                                            handleHostClick(e, row.host)
                                          }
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
                                          {hostDiff.removedVendors.length >
                                            0 && (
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
                                </div>
                              </td>

                              {/* Spectral Vendor Ticks (3 when docked, 5 full) + Blind-Spot Chip */}
                              <td
                                style={{
                                  minWidth: inspectedResult ? '176px' : '240px',
                                }}
                              >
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
                                  <span
                                    className="bts-subtle"
                                    style={{ fontSize: '0.78rem' }}
                                  >
                                    NXDOMAIN — domain not registered
                                  </span>
                                ) : rowStatus === 'Deferred' ? (
                                  <span
                                    className="bts-subtle"
                                    style={{ fontSize: '0.78rem' }}
                                  >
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
                                  <span
                                    className="bts-subtle"
                                    style={{ fontSize: '0.78rem' }}
                                  >
                                    {rowStatus === 'Resolving'
                                      ? 'Resolving public DoH...'
                                      : 'Verified clean — no tracked signatures'}
                                  </span>
                                ) : (
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '5px',
                                    }}
                                  >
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
                                          onClick={() =>
                                            inspectHost(row.host, 'ALL')
                                          }
                                        >
                                          +{extraInCat} more
                                        </button>
                                      )}
                                      {otherCount > 0 && (
                                        <button
                                          type="button"
                                          className="bts-badge bts-badge-neutral"
                                          onClick={() =>
                                            inspectHost(row.host, 'ALL')
                                          }
                                        >
                                          +{otherCount}{' '}
                                          {currentCat === 'all'
                                            ? 'more'
                                            : 'other'}
                                        </button>
                                      )}
                                    </div>
                                    {extStats && extStats.total > 0 && (
                                      <div>
                                        <span className="wb-blindspot-chip">
                                          {extStats.blindSpotCount}/
                                          {extStats.total} DNS-only (
                                          {extStats.blindSpotPct}%)
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* ICP Fit Score + Badge + Transparent Est. SaaS Floor */}
                              <td
                                style={{
                                  minWidth: inspectedResult ? '126px' : '156px',
                                }}
                              >
                                {icp &&
                                rowStatus !== 'Inconclusive' &&
                                rowStatus !== 'Domain not found' &&
                                rowStatus !== 'Deferred' &&
                                rowStatus !== 'Invalid' ? (
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'flex-start',
                                      gap: '5px',
                                    }}
                                  >
                                    <div className="wb-fit-cell">
                                      <span className="wb-fit-score">
                                        {icp.fitScore}
                                      </span>
                                      <span
                                        className={fitBadgeClass(
                                          icp.priorityTier
                                        )}
                                      >
                                        {icp.priorityTier}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="wb-spend-chip"
                                      style={{ cursor: 'pointer' }}
                                      title={SPEND_ESTIMATE_DISCLOSURE}
                                      onClick={() =>
                                        inspectHost(row.host, 'ALL')
                                      }
                                    >
                                      {formatUsdFloorRange(
                                        icp.estAnnualFootprintUsd
                                      )}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="bts-mono bts-subtle">—</span>
                                )}
                              </td>

                              {/* Maturity Micro-Bars + Auth Posture & Status */}
                              <td
                                style={{
                                  minWidth: inspectedResult ? '138px' : '178px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    gap: '4px',
                                  }}
                                >
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexWrap: 'wrap',
                                      gap: '4px',
                                    }}
                                  >
                                    <span className={badge.className}>
                                      {badge.label}
                                    </span>
                                    {res &&
                                      rowStatus !== 'Inconclusive' &&
                                      rowStatus !== 'Domain not found' &&
                                      rowStatus !== 'Deferred' && (
                                        <>
                                          <span
                                            className={dmarcPillClass(
                                              res.dmarcPolicy
                                            )}
                                          >
                                            {res.dmarcPolicy ?? 'no DMARC'}
                                          </span>
                                          {res.spfAudit && (
                                            <span
                                              className={spfBadgeClass(
                                                res.spfAudit.status
                                              )}
                                            >
                                              SPF {res.spfAudit.lookupCount}/10
                                            </span>
                                          )}
                                        </>
                                      )}
                                  </div>

                                  {scorecard &&
                                    rowStatus !== 'Inconclusive' &&
                                    rowStatus !== 'Domain not found' && (
                                      <div
                                        style={{
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '3px',
                                          width: '100%',
                                        }}
                                      >
                                        <div
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            fontSize: '0.67rem',
                                          }}
                                        >
                                          <span
                                            className="bts-mono bts-subtle"
                                            style={{ width: '26px' }}
                                          >
                                            AI
                                          </span>
                                          <div className="wb-maturity-bar">
                                            <div
                                              className="wb-maturity-fill"
                                              data-cat="ai"
                                              style={
                                                {
                                                  '--score':
                                                    scorecard.aiReadiness / 100,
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
                                            gap: '5px',
                                            fontSize: '0.67rem',
                                          }}
                                        >
                                          <span
                                            className="bts-mono bts-subtle"
                                            style={{ width: '26px' }}
                                          >
                                            Auth
                                          </span>
                                          <div className="wb-maturity-bar">
                                            <div
                                              className="wb-maturity-fill"
                                              style={
                                                {
                                                  '--score':
                                                    scorecard.emailAuthScore /
                                                    100,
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
                                            gap: '5px',
                                            fontSize: '0.67rem',
                                          }}
                                        >
                                          <span
                                            className="bts-mono bts-subtle"
                                            style={{ width: '26px' }}
                                          >
                                            Sec
                                          </span>
                                          <div className="wb-maturity-bar">
                                            <div
                                              className="wb-maturity-fill"
                                              data-cat="security"
                                              style={
                                                {
                                                  '--score':
                                                    scorecard.securityDepth /
                                                    100,
                                                } as React.CSSProperties
                                              }
                                            />
                                          </div>
                                          <span className="bts-mono">
                                            {scorecard.securityDepth}
                                          </span>
                                        </div>
                                      </div>
                                    )}
                                </div>
                              </td>

                              {/* DoH Timing & Resolver (auto-hidden when Inspector Rail is open) */}
                              <td
                                className="wb-col-doh"
                                style={{ whiteSpace: 'nowrap' }}
                              >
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
                              <td
                                style={{
                                  textAlign: 'right',
                                  whiteSpace: 'nowrap',
                                }}
                              >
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
                                        onClick={() =>
                                          onRetryFailed([row.host])
                                        }
                                      >
                                        <RefreshCw
                                          size={12}
                                          aria-hidden="true"
                                        />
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
                          : Math.max(
                              0,
                              allVendors.length - matchingVendors.length
                            );
                      const scorecard = row.host
                        ? scorecardsByHost.get(row.host)
                        : undefined;
                      const icp = row.host ? icpByHost.get(row.host) : undefined;
                      const extStats = row.host
                        ? extStatsByHost.get(row.host)
                        : undefined;
                      const hostDiff = row.host
                        ? hostDiffByHost.get(row.host)
                        : undefined;
                      const isSelected =
                        Boolean(row.host) && currentInspectedHost === row.host;
                      const canInspect = Boolean(
                        res && row.host && !row.isInvalid
                      );
                      const isWatched = Boolean(
                        row.host && watchedHostSet.has(row.host)
                      );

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
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '8px',
                                minWidth: 0,
                              }}
                            >
                              {row.host && !row.isInvalid && (
                                <button
                                  type="button"
                                  className={`wb-watch-star${isWatched ? ' is-watched' : ''}`}
                                  aria-pressed={isWatched}
                                  aria-label={
                                    isWatched
                                      ? `Unpin ${row.host} from Watchlist`
                                      : `Pin ${row.host} to Watchlist`
                                  }
                                  onClick={() => handleToggleWatch(row.host)}
                                >
                                  <Star
                                    size={14}
                                    fill={isWatched ? 'currentColor' : 'none'}
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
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
                            </div>
                            <span className={badge.className}>
                              {badge.label}
                            </span>
                          </div>

                          {/* ICP Fit, Floor & Blind-Spot */}
                          {icp &&
                            rowStatus !== 'Inconclusive' &&
                            rowStatus !== 'Domain not found' &&
                            rowStatus !== 'Deferred' && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <span
                                  className={fitBadgeClass(icp.priorityTier)}
                                >
                                  Fit {icp.fitScore} · {icp.priorityTier}
                                </span>
                                <span className="wb-spend-chip">
                                  {formatUsdFloorRange(
                                    icp.estAnnualFootprintUsd
                                  )}
                                </span>
                                {extStats && extStats.total > 0 && (
                                  <span className="wb-blindspot-chip">
                                    {extStats.blindSpotCount}/{extStats.total}{' '}
                                    DNS-only
                                  </span>
                                )}
                              </div>
                            )}

                          {hostDiff?.hasChanges && (
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '5px',
                              }}
                            >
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
                                  gap: '8px',
                                  fontSize: '0.72rem',
                                }}
                              >
                                <span>AI {scorecard.aiReadiness}</span>
                                <span>Auth {scorecard.emailAuthGrade}</span>
                                <span>Sec {scorecard.securityDepth}</span>
                                {res?.dmarcPolicy && (
                                  <span
                                    className={dmarcPillClass(res.dmarcPolicy)}
                                  >
                                    {res.dmarcPolicy}
                                  </span>
                                )}
                                {res?.spfAudit && (
                                  <span
                                    className={spfBadgeClass(
                                      res.spfAudit.status
                                    )}
                                  >
                                    SPF {res.spfAudit.lookupCount}/10{' '}
                                    {spfStatusLabel(res.spfAudit.status)}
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
                                  inspectHost(
                                    isSelected ? null : row.host,
                                    'ALL'
                                  )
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

          {/* ── MODE 2: GEOMETRIC MATRIX (LAZY) ────────────────────────── */}
          {currentView === 'heatmap' && (
            <Suspense fallback={<PaneLoadingFallback />}>
              <MatrixView
                filteredRows={filteredRows}
                results={results}
                deferredSet={deferredSet}
                currentCat={currentCat}
                searchQuery={searchQuery}
                inspectedHost={currentInspectedHost}
                onSetSearchQuery={setSearchQuery}
                onHostClick={handleHostClick}
                onInspectHost={inspectHost}
              />
            </Suspense>
          )}

          {/* ── MODE 3: COMPARE A VS B (LAZY) ──────────────────────────── */}
          {currentView === 'compare' && (
            <Suspense fallback={<PaneLoadingFallback />}>
              <CompareView
                compareCandidates={compareCandidates}
                results={results}
                comparePair={comparePair ?? internalComparePair}
                onComparePairChange={setCompareHosts}
                onInspectHost={inspectHost}
                onOpenBrief={onOpenBrief}
              />
            </Suspense>
          )}

          {/* ── MODE 4: REJOIN DIFF BRIDGE (LAZY) ──────────────────────── */}
          {currentView === 'diff' && (
            <Suspense fallback={<PaneLoadingFallback />}>
              <RejoinDiffView
                filteredRows={filteredRows}
                results={results}
                sheet={sheet}
                scannedCount={kpis.scannedCount}
                deferredSet={deferredSet}
                isScanning={isScanning}
                hasAnyResults={hasAnyResults}
                extraCsvHeaders={extraCsvHeaders}
                inspectedHost={currentInspectedHost}
                onInspectHost={inspectHost}
                onRetryFailed={onRetryFailed}
                onViewPack={onViewPackFromBridge ?? onViewPack}
                onScanNextSlice={onScanNextSlice}
                onPreviewSample120={onPreviewSample120}
                onNavigate={onNavigate}
              />
            </Suspense>
          )}

          {/* ── MODE 5: ANTI-FLAKE WATCHLIST (LAZY) ────────────────────── */}
          {currentView === 'watchlist' && (
            <Suspense fallback={<PaneLoadingFallback />}>
              <WatchlistView
                watchlistState={effectiveWatchlist}
                rows={rows}
                results={results}
                isScanning={isScanning}
                inspectedHost={currentInspectedHost}
                onInspectHost={inspectHost}
                onPinHosts={handlePinMultiple}
                onRemoveHost={handleRemoveWatch}
                onResweepWatchlist={resweepHandler}
                onAcknowledgeDrift={handleAckDrift}
                onViewPack={onViewPackFromBridge ?? onViewPack}
                onPreviewSample120={onPreviewSample120}
                onNavigate={onNavigate}
              />
            </Suspense>
          )}
        </div>

        {/* Docked Forensic Inspector Rail (Lazy Loaded on Demand) */}
        {inspectedResult && (
          <Suspense fallback={<PaneLoadingFallback />}>
            <ForensicInspectorRail
              result={inspectedResult}
              activeRecordType={currentRecordType}
              onRecordTypeChange={(rt) =>
                inspectHost(
                  inspectedResult.normalizedHost || inspectedResult.host,
                  rt
                )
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
              activePlaybook={effectivePlaybook}
              isWatched={watchedHostSet.has(
                inspectedResult.normalizedHost || inspectedResult.host
              )}
              onToggleWatchHost={handleToggleWatch}
              onProbeSubdomains={onProbeSubdomains}
            />
          </Suspense>
        )}
      </div>

      {/* Three-Tier Executive Territory Deliverable Preview (Tier 1 Free + Tier 2 Soft Fade) */}
      {scannedResults.length > 0 && !isScanning && deliverableOpen && (
        <section
          className="wb-deliverable"
          aria-label="Executive Territory Deliverable Preview"
          data-testid="executive-deliverable-preview"
        >
          <div className="wb-deliv-head">
            <div className="wb-deliv-head-copy">
              <div className="wb-deliv-eyebrow bts-mono">
                <span>EXECUTIVE TERRITORY DELIVERABLE PREVIEW</span>
                {sample120Active && (
                  <span className="bts-badge bts-badge-warn bts-mono">
                    SAMPLE · Synthetic CRM IDs
                  </span>
                )}
              </div>
              <h3 className="bts-display wb-deliv-title">
                Tier 1 Live Scorecard &amp; CRM-Enriched Territory Table
              </h3>
            </div>
            <div className="wb-deliv-head-actions">
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={handleDownloadCsv}
              >
                <Download size={13} aria-hidden="true" />
                <span>Download Free 10-Domain CSV</span>
              </button>
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={handleOpenPlate}
              >
                <ImageDown size={13} aria-hidden="true" />
                <span>Export 16:9 QBR PNG</span>
              </button>
            </div>
          </div>

          {/* Tier 1: 100% Free & Clear 4-KPI Scorecard */}
          <div className="wb-deliv-kpis" role="list" aria-label="Live scanned executive scorecard">
            <div className="wb-deliv-kpi" role="listitem">
              <span className="wb-deliv-kpi-k bts-mono">DNS-Only Blind-Spot Signals</span>
              <span className="wb-deliv-kpi-v bts-mono bts-num">
                {deliverableMetrics.blindSpotPct}%
              </span>
              <span className="wb-deliv-kpi-sub bts-mono bts-num">
                {deliverableMetrics.blindSpotSignals}/{deliverableMetrics.totalVendorSignals} invisible to DOM extensions
              </span>
            </div>
            <div className="wb-deliv-kpi" role="listitem">
              <span className="wb-deliv-kpi-k bts-mono">Mail-Auth Spoofing Risk</span>
              <span className="wb-deliv-kpi-v bts-mono bts-num">
                {deliverableMetrics.spoofingRiskHosts}/{scannedResults.length}
              </span>
              <span className="wb-deliv-kpi-sub bts-mono">
                DMARC p=none or missing
              </span>
            </div>
            <div className="wb-deliv-kpi" role="listitem">
              <span className="wb-deliv-kpi-k bts-mono">SPF RFC 7208 Overflow</span>
              <span className="wb-deliv-kpi-v bts-mono bts-num">
                {deliverableMetrics.spfOverflowHosts}/{scannedResults.length}
              </span>
              <span className="wb-deliv-kpi-sub bts-mono">
                &gt;10 DNS lookups detected
              </span>
            </div>
            <div className="wb-deliv-kpi" role="listitem">
              <span className="wb-deliv-kpi-k bts-mono">Verified Vendors Detected</span>
              <span className="wb-deliv-kpi-v bts-mono bts-num">
                {deliverableMetrics.uniqueVendors}
              </span>
              <span className="wb-deliv-kpi-sub bts-mono">
                Across {scannedResults.length} live host{scannedResults.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Tier 2: Rows 1-10 Real Results + Rows 11-14 Gradient Fade Placeholder */}
          <div className="wb-deliv-table-wrap">
            <table className="wb-deliv-table" aria-label="Territory deliverable enrichment preview">
              <thead>
                <tr>
                  <th>account_id (preserved locally)</th>
                  <th>domain</th>
                  <th>verified_stack</th>
                  <th>dns_only_edge</th>
                  <th>dmarc_status</th>
                  <th>spf_lookups</th>
                  <th>ai_priority_hook</th>
                </tr>
              </thead>
              <tbody>
                {deliverableMetrics.livePreviewRows.map((item) => (
                  <tr key={`deliv-live-${item.row.rowNumber}-${item.row.host}`}>
                    <td className="bts-mono">{item.accountId}</td>
                    <td className="bts-mono wb-deliv-host">{item.row.host}</td>
                    <td>
                      {item.vendors.length > 0 ? (
                        <div className="wb-deliv-vendors">
                          {item.vendors.slice(0, 3).map((v) => (
                            <span key={v} className="wb-vendor-tick">
                              {v}
                            </span>
                          ))}
                          {item.vendors.length > 3 && (
                            <span className="bts-badge bts-badge-neutral bts-mono">
                              +{item.vendors.length - 3}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="bts-mono bts-subtle">No vendor token</span>
                      )}
                    </td>
                    <td className="bts-mono bts-num">{item.blindSpotPct}%</td>
                    <td>
                      <span className={dmarcPillClass(item.res.dmarcPolicy)}>
                        {item.res.dmarcPolicy ?? 'missing'}
                      </span>
                    </td>
                    <td className="bts-mono bts-num">
                      <span className={spfBadgeClass(item.spfStatus)}>
                        {item.spfLookups}/10
                      </span>
                    </td>
                    <td className="wb-deliv-hook">{item.priorityHook}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {deliverableMetrics.deferredPreviewRows.length > 0 && (
              <div
                className="wb-deliv-fade-wrap"
                data-testid="deliverable-deferred-preview"
              >
                <table className="wb-deliv-table wb-deliv-table-deferred" aria-label="Pending batch rows preview">
                  <tbody>
                    {deliverableMetrics.deferredPreviewRows.map((item) => (
                      <tr key={`deliv-def-${item.row.rowNumber}-${item.row.host}`}>
                        <td className="bts-mono">{item.accountId}</td>
                        <td className="bts-mono wb-deliv-host">{item.row.host}</td>
                        <td>
                          <span className="bts-badge bts-badge-neutral bts-mono">
                            Pending batch run
                          </span>
                        </td>
                        <td className="bts-mono bts-subtle">—</td>
                        <td className="bts-mono bts-subtle">—</td>
                        <td className="bts-mono bts-subtle">—</td>
                        <td className="bts-mono bts-subtle">Pending batch run</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="wb-deliv-fade-mask" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="wb-deliv-foot" ref={deliverableOffer.offer}>
            <div className="wb-deliv-foot-copy">
              <p className="wb-deliv-formula bts-mono bts-num">
                {formatDeliverablePackSummary(
                  sheet.uniqueHosts.length,
                  deferredList.length,
                  FREE_ROWS,
                  PACK_ROWS
                )}
              </p>
              {sample120Active && (
                <p className="wb-deliv-sample-note bts-mono">
                  Replace with your own CSV anytime — credits apply to your real lists.
                </p>
              )}
            </div>
            <div className="wb-deliv-foot-actions">
              {showPackUpgrade && onViewPack && (
                <button
                  ref={deliverableOffer.action}
                  type="button"
                  className="bts-btn bts-btn-signal"
                  onClick={() => {
                    deliverableOffer.funnel.bridgeCta('deliverable_preview', 'buy_cta_click');
                    onViewPack();
                  }}
                >
                  Review CSV Pack — $29 once (5 × 250 domains)
                </button>
              )}
              {deferredList.length > 0 && onScanNextSlice && (
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={() => {
                    deliverableOffer.funnel.bridgeCta('deliverable_preview', 'free_continue');
                    onScanNextSlice();
                  }}
                >
                  Scan the next 10 domains free
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Calm, non-pushy Free vs $29 once CSV Pack scale strip shown only when balance is known to be 0 */}
      {scannedResults.length > 0 && !isScanning && onViewPack && showPackUpgrade && (
        <aside className="wb-pack-strip" aria-label="Scale up to larger CSV exports with CSV Pack">
          <div className="wb-pack-strip-main">
            <div className="wb-pack-strip-head">
              <h3 className="bts-display wb-pack-strip-title">
                {formatWorkbenchPackHeadline(
                  sheet.uniqueHosts.length,
                  deferredList.length,
                  Boolean(isSample),
                  PACK_ROWS
                )}
              </h3>
              <p className="wb-pack-strip-lead">
                {formatWorkbenchPackLead(
                  sheet.uniqueHosts.length,
                  deferredList.length,
                  FREE_ROWS,
                  PACK_ROWS
                )}
              </p>
            </div>

            <div className="wb-pack-compare" role="list" aria-label="Free tier versus CSV Pack summary">
              <div className="wb-pack-tier" role="listitem">
                <div className="wb-pack-tier-head">
                  <span className="wb-pack-tier-name">Free in browser</span>
                  <span className="bts-mono bts-num wb-pack-tier-price">$0</span>
                </div>
                <div className="wb-pack-tier-facts bts-mono bts-num">
                  <span>Up to {FREE_ROWS} unique domains / free run</span>
                  <span>
                    {deferredList.length > 0
                      ? `1 upload, 1 unified CSV export · ${remainingFreeRuns} free ${remainingFreeRuns === 1 ? 'run' : 'runs'} left (${deferredList.length} unscanned)`
                      : `1 upload, 1 unified CSV export · ${Math.ceil(PACK_ROWS / FREE_ROWS)} free runs for ${PACK_ROWS} hosts`}
                  </span>
                </div>
              </div>

              <div className="wb-pack-tier is-pack" role="listitem">
                <div className="wb-pack-tier-head">
                  <span className="wb-pack-tier-name">CSV Pack</span>
                  <span className="bts-mono bts-num wb-pack-tier-price">$29 once</span>
                </div>
                <div className="wb-pack-tier-facts bts-mono bts-num">
                  <span>5 paid runs × {PACK_ROWS} unique domains (1,250 total)</span>
                  <span>
                    {deferredList.length > 0 && sheet.uniqueHosts.length > PACK_ROWS
                      ? `1 paid run covers ${PACK_ROWS} (${sheet.uniqueHosts.length - PACK_ROWS} remaining) · 1 upload, 1 unified export · ~$0.023/host`
                      : deferredList.length > 0
                        ? `1 paid run covers all ${sheet.uniqueHosts.length} ${sheet.uniqueHosts.length === 1 ? 'host' : 'hosts'} · 1 upload, 1 unified export · ~$0.023/host`
                        : `1 paid run for ${PACK_ROWS} hosts · 1 upload, 1 unified export · ~$0.023/host`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="wb-pack-strip-actions">
            <div className="wb-pack-strip-btns">
              {filteredRows.length > 0 && (
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={handleDownloadCsv}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>
                    Download free CSV ({filteredRows.length}{' '}
                    {filteredRows.length === 1 ? 'row' : 'rows'})
                  </span>
                </button>
              )}
              <button
                type="button"
                className="bts-btn bts-btn-signal"
                onClick={onViewPack}
              >
                View CSV Pack · $29 once
              </button>
            </div>
            <p className="wb-pack-strip-meta bts-mono">
              Same browser-local DoH engine · duplicate CRM rows stay free · stopped or failed batches use 0 credits
            </p>
          </div>
        </aside>
      )}
    </section>
  );
}

export default IntelligenceWorkbench;
