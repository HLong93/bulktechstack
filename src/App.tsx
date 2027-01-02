import { canonicalUrl, ogImageUrl, PAGE_TITLES, PAGE_DESCRIPTIONS, type CanonicalPath } from './pageMeta';
import { syncPageSchema } from './pageSchema';
import { isStaticDocumentPath, normalizeRoutePath } from './normalizeRoutePath';
import {claimRecovery, readPlan, refreshBilling, requestRecoveryEmail, useBilling} from './billing';
import {FREE_ROWS, PACK_ROWS, shouldSettle, settleCredit} from './credits';
import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { beginScan, jobNext, pageView, recordExport } from './analytics/measurement';
import { useFunnel } from './analytics/funnel';
import { TopBar } from './components/TopBar';
import { alternates } from './i18n/home';
import { LanguageMenu, LocaleHint } from './i18n/Language';
import { InputDock } from './components/InputDock';
import { SignalTopologyCanvas } from './components/SignalTopologyCanvas';
import { PacketWaterfall } from './components/PacketWaterfall';
import type { ActiveSnapshotDiffState } from './components/IntelligenceWorkbench';
import { ToolDirectory } from './components/ToolDirectory';
import { Footer } from './components/Footer';
import { EmailReportCard } from './components/EmailReportCard';
import {
  buildExportCsv,
  hasBinaryOrPdfSignature,
  parseCsvText,
  parseDomainListText,
  parseUploadedFile,
  sampleAccountsCsv,
  triggerCsvDownload,
  UNSUPPORTED_FILE_ERROR,
} from './engine/csvParser';
import {
  inspectBatchHosts,
  isValidDomain,
  normalizeDomain,
} from './engine/domainSignals';
import {
  buildRevopsSample120Csv,
  buildRevopsSample120Sheet,
  formatSample120AccountingLine,
  isRevopsSample120Sheet,
  REVOPS_SAMPLE_120_SOURCE,
} from './engine/revopsSample120';
import { getPresetById, INDUSTRY_DEMO_OPTIONS } from './engine/presets';
import {
  confirmSampleReplacement,
  createDemoRequestGate,
  loadIndustryDemosModule,
} from './engine/industryDemoFlow';
import {
  isAudioTelemetryEnabled,
  playCompleteChime,
  playFailoverPulse,
  playLockTick,
  playScanPing,
  setAudioTelemetryEnabled,
} from './engine/audioTelemetry';
import {
  VERIFIED_SNAPSHOT_CAPTURED_UTC,
  VERIFIED_SNAPSHOT_HOSTS,
  VERIFIED_SNAPSHOT_RESULTS,
  VERIFIED_SNAPSHOT_SHEET,
} from './engine/verifiedSnapshot';
import {
  diffScanResults,
  listSavedSnapshots,
  saveSnapshot,
} from './engine/snapshotStore';
import { BUILTIN_ICP_PLAYBOOKS, getPlaybookById } from './engine/icpPlaybooks';
import { getVendorSpec } from './engine/vendorCatalog';
import {
  acknowledgeAllDriftEvents,
  acknowledgeDriftEvent,
  addBatchToWatchlist,
  addToWatchlist,
  isHostWatched,
  loadWatchlistState,
  reconcileWatchlistBatch,
  removeFromWatchlist,
  type BatchPinWatchlistResult,
} from './engine/watchlistStore';
import type {
  BatchProgress,
  BatchRow,
  Category,
  DnsRecordType,
  DohPacketTrace,
  DomainScanResult,
  IcpPlaybook,
  IndustryDemoId,
  ParsedSheet,
  PresetBatch,
  SavedSnapshot,
  StackComparison,
  ThemeMode,
  TopologyLensMode,
  ViewMode,
  WatchlistState,
} from './engine/types';

const IntelligenceWorkbench = lazy(() =>
  import('./components/IntelligenceWorkbench').then((m) => ({
    default: m.IntelligenceWorkbench,
  }))
);
const DnsDecoderPage = lazy(() => import('./pages/DnsDecoderPage'));
const CsvStudioPage = lazy(() =>
  import('./pages/CsvStudioPage').then((m) => ({ default: m.CsvStudioPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage }))
);
const CsvBatchPlannerPage = lazy(() =>
  import('./components/CsvBatchPlannerPage').then((m) => ({ default: m.CsvBatchPlannerPage }))
);
const BuiltWithPage = lazy(() => import('./pages/BuiltWithPage'));
const BuiltWithVsWappalyzerPage = lazy(() => import('./pages/BuiltWithVsWappalyzerPage'));
const MxToolboxAlternativePage = lazy(() => import('./pages/MxToolboxAlternativePage'));
const CompareArenaPage = lazy(() =>
  import('./pages/CompareArenaPage').then((m) => ({ default: m.CompareArenaPage }))
);
const MethodologyPage = lazy(() =>
  import('./pages/MethodologyPage').then((m) => ({ default: m.MethodologyPage }))
);
const SupportPage = lazy(() =>
  import('./pages/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const LegalPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.LegalPage }))
);
const BriefExportModal = lazy(() =>
  import('./components/BriefExportModal').then((m) => ({ default: m.BriefExportModal }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const SpecimenAtlas = lazy(() =>
  import('./components/SpecimenAtlas').then((m) => ({ default: m.SpecimenAtlas }))
);

const FREE_BATCH_LIMIT = FREE_ROWS;

function getScrollBehavior(): ScrollBehavior {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'auto';
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function scrollToId(elementId: string, instant = false) {
  const el = document.getElementById(elementId);
  if (el) {
    el.scrollIntoView({
      behavior: instant ? ('instant' as ScrollBehavior) : getScrollBehavior(),
      block: 'start',
    });
  }
}

function readInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem('bts_theme');
    if (stored === 'daylight' || stored === 'obsidian') return stored;
  } catch {
    // ignore storage failures
  }
  return 'obsidian';
}

function emptySheet(): ParsedSheet {
  return {
    sourceName: 'manual-list',
    headers: ['Domain'],
    domainColumn: 'Domain',
    rows: [],
    uniqueHosts: [],
    duplicateRows: 0,
    invalidRows: 0,
    totalRows: 0,
    error: null,
  };
}

function getTopicFromSearch(search: string): string | undefined {
  if (!search) return undefined;
  try {
    const params = new URLSearchParams(search);
    return params.get('topic') ?? undefined;
  } catch {
    return undefined;
  }
}

function flattenResultTraces(resultsMap: Readonly<Record<string, DomainScanResult>>): DohPacketTrace[] {
  const list: DohPacketTrace[] = [];
  for (const res of Object.values(resultsMap)) {
    if (res.traces && res.traces.length > 0) {
      for (const tr of res.traces) {
        list.push(tr);
      }
    }
  }
  return list;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function RouteFallback() {
  return (
    <div
      className="bts-container-wide"
      style={{ paddingBlock: '36px', minHeight: '100dvh' }}
      aria-busy="true"
    >
      <div className="bts-skeleton" style={{ height: '160px', width: '100%' }} />
    </div>
  );
}

export default function App() {
  const billing = useBilling();
  const checkingCredit = useRef(false);
  const payingCredit = useRef(false);
  const [debit, setDebit] = useState<string | null>(null);
  const [creditNote, setCreditNote] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupEmail, setBackupEmail] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupResult, setBackupResult] = useState<{code?: string; message: string} | null>(null);
  useEffect(() => {
    const consumeClaimHash = () => {
      const match = window.location.hash.match(/^#claim=([a-f0-9]{64})$/i);
      if (!match) return;
      const token = match[1].toLowerCase();
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      setClaimNote('Restoring CSV Pack credits…');
      void claimRecovery({ token }).then((res) => {
        if (res.ok) {
          setClaimNote(`Restored ${res.credits ?? 0} CSV batch credit${res.credits === 1 ? '' : 's'} to this browser.`);
        } else {
          setClaimNote('Recovery link is invalid, expired, or has no remaining credits.');
        }
      });
    };
    consumeClaimHash();
    window.addEventListener('hashchange', consumeClaimHash);
    return () => window.removeEventListener('hashchange', consumeClaimHash);
  }, []);
  const handleSendBackup = async (event: React.FormEvent) => {
    event.preventDefault();
    const email = backupEmail.trim();
    if (!email || backupBusy) return;
    setBackupBusy(true);
    setBackupResult(null);
    const res = await requestRecoveryEmail(email);
    setBackupBusy(false);
    if (!res.ok) {
      setBackupResult({ message: res.error === 'invalid_email' ? 'Enter a valid email address.' : 'Could not create backup link. Try again.' });
      return;
    }
    setBackupEmail('');
    setBackupResult({
      code: res.code,
      message: res.emailed
        ? 'Recovery link sent to your email. Save this backup code too:'
        : 'Backup code created (save it now — email delivery is currently unavailable):',
    });
  };
  const settle = useCallback(async (action: string) => {
    if (payingCredit.current) return;
    payingCredit.current = true;
    setCreditNote('Confirming one batch credit…');
    try {
      const result = await settleCredit(action);
      setDebit(result === 'retry' ? action : null);
      setCreditNote(result === 'settled' ? 'One batch credit used.'
        : result === 'empty' ? 'This browser has no available credits. No additional credit was taken.'
        : 'Balance confirmation is pending. Your results are available. Retry confirmation before starting another paid batch.');
      refreshBilling();
    } finally {
      payingCredit.current = false;
    }
  }, []);
  const [route, setRoute] = useState<{ path: CanonicalPath; hash: string; search: string }>(() =>
    normalizeRoutePath(`${window.location.pathname}${window.location.search}${window.location.hash}`)
  );
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => isAudioTelemetryEnabled());

  // Instant-alive arrival: pre-populate Observatory & Workbench from verified real public DNS capture
  const [domainsText, setDomainsText] = useState<string>(() => VERIFIED_SNAPSHOT_HOSTS.join('\n'));
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [csvRawText, setCsvRawText] = useState<string | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<string>('Domain');
  const [activePresetId, setActivePresetId] = useState<PresetBatch['id'] | null>('ai-giants');
  const [activeIndustryDemoId, setActiveIndustryDemoId] = useState<IndustryDemoId | null>(null);
  const [loadingIndustryDemoId, setLoadingIndustryDemoId] = useState<IndustryDemoId | null>(null);
  const [industryDemoError, setIndustryDemoError] = useState<{
    demoId: IndustryDemoId;
    message: string;
  } | null>(null);

  const [results, setResults] = useState<Record<string, DomainScanResult>>(() => ({
    ...VERIFIED_SNAPSHOT_RESULTS,
  }));
  const [traces, setTraces] = useState<DohPacketTrace[]>(() =>
    flattenResultTraces(VERIFIED_SNAPSHOT_RESULTS)
  );
  const [snapshotKind, setSnapshotKind] = useState<'sample' | 'saved' | null>('sample');
  const isSnapshot = snapshotKind !== null;
  const isSample = snapshotKind === 'sample';
  const [sampleVersion, setSampleVersion] = useState(0);
  const [snapshotDateLabel, setSnapshotDateLabel] = useState<string>(
    VERIFIED_SNAPSHOT_CAPTURED_UTC
  );
  const [deferredHosts, setDeferredHosts] = useState<string[]>([]);

  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Synchronized v3 Observatory / Workbench / Atlas / Palette UI state
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [inspectedHost, setInspectedHost] = useState<string | null>(null);
  const [inspectedRecordType, setInspectedRecordType] = useState<DnsRecordType | 'ALL'>('ALL');
  const [comparePair, setComparePair] = useState<[string, string] | null>(null);
  const [activeCategory, setActiveCategory] = useState<Category | 'all'>('all');
  const [selectedAtlasVendor, setSelectedAtlasVendor] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);

  // v3 Capabilities: Deep Subdomain Probes, ICP Playbooks, Canvas Lens, Share URL, Watchlist
  const [deepSubdomains, setDeepSubdomains] = useState<boolean>(false);
  const [shareUrlCopied, setShareUrlCopied] = useState<boolean>(false);
  const [activePlaybook, setActivePlaybook] = useState<IcpPlaybook | null>(
    () => BUILTIN_ICP_PLAYBOOKS[0]
  );
  const [lensMode, setLensMode] = useState<TopologyLensMode>('all');
  const [watchlistState, setWatchlistState] = useState<WatchlistState>(() => loadWatchlistState());

  // Local snapshot history & diffing
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>(() => listSavedSnapshots());
  const [activeSnapshotDiff, setActiveSnapshotDiff] = useState<ActiveSnapshotDiffState | null>(
    null
  );

  const [briefModal, setBriefModal] = useState<{
    open: boolean;
    target: DomainScanResult | null;
    comparison: StackComparison | null;
    initialMode: 'account' | 'compare';
  }>({ open: false, target: null, comparison: null, initialMode: 'account' });

  // Scan cancellation + RAF-coalesced streaming + one-shot URL hydration refs
  const abortRef = useRef<AbortController | null>(null);
  const rafFlushRef = useRef<number | null>(null);
  const pendingResultsRef = useRef<Record<string, DomainScanResult>>({ ...VERIFIED_SNAPSHOT_RESULTS });
  const pendingTracesMapRef = useRef<Map<string, DohPacketTrace>>(new Map());
  const pendingProgressRef = useRef<BatchProgress | null>(null);
  const didHydrateUrlRef = useRef<boolean>(false);
  const shareTimerRef = useRef<number | null>(null);
  const demoGateRef = useRef(createDemoRequestGate());
  const sampleBaselineRef = useRef<{ untouched: boolean; baselineText: string | null }>({
    untouched: true,
    baselineText: VERIFIED_SNAPSHOT_HOSTS.join('\n'),
  });

  const invalidatePendingBatchRequests = useCallback(() => {
    demoGateRef.current.invalidate();
    setLoadingIndustryDemoId(null);
    setIndustryDemoError(null);
  }, []);

  const markCustomBatchWork = useCallback(() => {
    sampleBaselineRef.current = { untouched: false, baselineText: null };
  }, []);

  // Sync theme to document root + meta theme-color + localStorage
  useEffect(() => {
    const root = document.documentElement;
    const isLight = theme === 'daylight';
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = isLight ? 'light' : 'dark';
    root.style.backgroundColor = isLight ? '#EFEFED' : '#090A0C';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isLight ? '#EFEFED' : '#090A0C');
    }
    try {
      window.localStorage.setItem('bts_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Only committed canonical route changes count, not hash jumps or StrictMode replays.
  useEffect(() => {
    pageView(route.path);
  }, [route.path]);

  const isHome = route.path === '/' && window.location.pathname === '/';

  // Sync document title & meta description on route change
  useEffect(() => {
    const title = PAGE_TITLES[route.path];
    const description = PAGE_DESCRIPTIONS[route.path];
    const image = ogImageUrl(route.path);
    document.title = title;
    syncPageSchema(document, route.path);
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]',
    )) tag.content = description;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[property="og:title"], meta[name="twitter:title"]',
    )) tag.content = title;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[property="og:image"], meta[name="twitter:image"]',
    )) tag.content = image;
    // SPA navigation must not advertise translations of English-only tools.
    const translations = document.head.querySelectorAll('link[rel="alternate"][hreflang]');
    if (!isHome) translations.forEach(tag => tag.remove());
    else if (!translations.length) {
      for (const { lang, href } of alternates) {
        const tag = document.createElement('link');
        tag.rel = 'alternate';
        tag.hreflang = lang;
        tag.href = href;
        document.head.appendChild(tag);
      }
    }
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    const noindex = document.querySelector('meta[data-route-404]');
    if (route.path === '/404') {
      link?.remove();
      ogUrl?.remove();
      if (!noindex) {
        const robots = document.createElement('meta');
        robots.name = 'robots';
        robots.content = 'noindex';
        robots.setAttribute('data-route-404', '');
        document.head.appendChild(robots);
      }
    } else {
      noindex?.remove();
      const canonical = link ?? document.createElement('link');
      canonical.rel = 'canonical';
      canonical.href = canonicalUrl(route.path);
      if (!link) document.head.appendChild(canonical);
      const nextOgUrl = ogUrl ?? document.createElement('meta');
      nextOgUrl.setAttribute('property', 'og:url');
      nextOgUrl.content = canonicalUrl(route.path);
      if (!ogUrl) document.head.appendChild(nextOgUrl);
    }
  }, [route.path, isHome]);

  // Cleanup any in-flight scan or timers on unmount
  useEffect(() => {
    return () => {
      demoGateRef.current.invalidate();
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (rafFlushRef.current !== null) {
        window.cancelAnimationFrame(rafFlushRef.current);
      }
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  // Browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const next = normalizeRoutePath(
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
      setRoute(next);
      if (next.hash) {
        window.requestAnimationFrame(() => scrollToId(next.hash.slice(1)));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Scroll to hash when arriving on a page with one
  useEffect(() => {
    if (!route.hash) return;
    const id = route.hash.slice(1);
    const timer = window.setTimeout(() => scrollToId(id), 60);
    return () => window.clearTimeout(timer);
  }, [route.path, route.hash]);

  const funnel = useFunnel(route.path);
  const navigate = useCallback(
    (rawPath: string, source: 'page' | 'limit' | 'skip' = 'page') => {
      if (isStaticDocumentPath(rawPath)) {
        window.location.assign(rawPath);
        return;
      }
      const next = normalizeRoutePath(rawPath);
      if (source !== 'skip' && next.path === '/pricing/' && route.path !== next.path) {
        funnel.pricing(source);
      }
      const fullUrl = `${next.path === '/404' ? rawPath : next.path}${next.search}${next.hash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (fullUrl !== currentUrl) {
        window.history.pushState({}, '', fullUrl);
      }
      setRoute(next);

      const routeChanged = next.path !== route.path;
      if (next.hash) {
        const targetId = next.hash.slice(1);
        if (routeChanged) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        window.setTimeout(() => scrollToId(targetId, routeChanged), 60);
      } else {
        window.scrollTo({
          top: 0,
          behavior: routeChanged ? ('instant' as ScrollBehavior) : getScrollBehavior(),
        });
      }
    },
    [funnel, route.path]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'obsidian' ? 'daylight' : 'obsidian'));
  }, []);

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      setAudioTelemetryEnabled(next);
      if (next) playLockTick();
      return next;
    });
  }, []);

  const toggleDeepSubdomains = useCallback(() => {
    setDeepSubdomains((prev) => !prev);
  }, []);

  // Active sheet passed into IntelligenceWorkbench & CSV Studio
  const activeSheet = useMemo<ParsedSheet>(() => {
    if (sheet && !sheet.error) return sheet;
    if (isSample && domainsText.trim() === VERIFIED_SNAPSHOT_HOSTS.join('\n')) {
      return VERIFIED_SNAPSHOT_SHEET;
    }
    if (domainsText.trim()) {
      return parseDomainListText(
        domainsText,
        activeIndustryDemoId ? `${activeIndustryDemoId}-demo` : 'manual-list'
      );
    }
    return emptySheet();
  }, [sheet, isSample, domainsText, activeIndustryDemoId]);

  const scanResultsList = useMemo<DomainScanResult[]>(() => Object.values(results), [results]);

  const icpMatchedVendorIds = useMemo<Set<string>>(() => {
    const set = new Set<string>();
    if (!activePlaybook) return set;
    for (const name of activePlaybook.targetVendors) {
      set.add(name);
      set.add(name.toLowerCase());
      const spec = getVendorSpec(name);
      if (spec) {
        set.add(spec.id);
      }
    }
    return set;
  }, [activePlaybook]);

  const resolverTelemetry = useMemo<{
    label: string;
    status: 'ok' | 'warn' | 'err' | 'neutral';
  }>(() => {
    if (busy) return { label: 'DoH Scanning', status: 'warn' };
    if (scanResultsList.length === 0) return { label: 'dns.google · DoH', status: 'neutral' };
    const failedCount = scanResultsList.filter((r) => r.status === 'Inconclusive').length;
    if (failedCount === scanResultsList.length) {
      return { label: 'Resolver Timeout', status: 'err' };
    }
    if (failedCount > 0) {
      return { label: `${failedCount} Timed Out`, status: 'warn' };
    }
    if (isSnapshot) {
      return { label: 'Verified Snapshot', status: 'ok' };
    }
    const resolvers = new Set(
      scanResultsList.map((r) => r.resolverUsed).filter((r) => r && r !== 'none')
    );
    if (resolvers.size === 1) {
      const only = Array.from(resolvers)[0];
      return {
        label: only === 'cloudflare-dns.com' ? 'cloudflare · DoH' : 'dns.google · DoH',
        status: 'ok',
      };
    }
    return { label: 'Dual DoH Live', status: 'ok' };
  }, [busy, isSnapshot, scanResultsList]);

  // RAF coalescer for streaming DoH record & partial-host updates
  const scheduleStreamFlush = useCallback(() => {
    if (rafFlushRef.current !== null) return;
    rafFlushRef.current = window.requestAnimationFrame(() => {
      rafFlushRef.current = null;
      const nextResults = { ...pendingResultsRef.current };
      const nextTraces = Array.from(pendingTracesMapRef.current.values());
      const nextProgress = pendingProgressRef.current;
      startTransition(() => {
        setResults(nextResults);
        setTraces(nextTraces);
        if (nextProgress) setProgress(nextProgress);
      });
    });
  }, []);

  const flushStreamImmediately = useCallback(() => {
    if (rafFlushRef.current !== null) {
      window.cancelAnimationFrame(rafFlushRef.current);
      rafFlushRef.current = null;
    }
    setResults({ ...pendingResultsRef.current });
    setTraces(Array.from(pendingTracesMapRef.current.values()));
    if (pendingProgressRef.current) {
      setProgress(pendingProgressRef.current);
    }
  }, []);

  const runLiveHosts = useCallback(
    async (
      hostsToRun: string[],
      options: {
        mergeWithExisting: boolean;
        forceRefresh?: boolean;
        deepOverride?: boolean;
        sourceName: string;
        snapshotLabel?: string;
        diffBaseline?: SavedSnapshot | null;
        remainingDeferred?: string[];
        customNotice?: string | null;
        creditAction?: string;
        measurementAction?: 'retry' | 'adjust' | 'another' | 'hydrate';
      }
    ) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      invalidatePendingBatchRequests();
      if (hostsToRun.length === 0) {
        setError('Enter at least one valid domain such as stripe.com.');
        return;
      }
      markCustomBatchWork();

      const controller = new AbortController();
      abortRef.current = controller;
      const useDeep = options.deepOverride ?? deepSubdomains;

      setBusy(true);
      setError(null);
      setProgress(null);
      setSnapshotKind(null);
      if (options.customNotice !== undefined) {
        setNotice(options.customNotice);
      }
      if (!options.diffBaseline) {
        setActiveSnapshotDiff(null);
      }
      if (options.remainingDeferred !== undefined) {
        setDeferredHosts(options.remainingDeferred);
      }

      if (options.mergeWithExisting) {
        pendingResultsRef.current = { ...results };
        const traceMap = new Map<string, DohPacketTrace>();
        for (const t of traces) {
          if (!hostsToRun.includes(t.host)) {
            traceMap.set(t.id, t);
          }
        }
        pendingTracesMapRef.current = traceMap;
      } else {
        pendingResultsRef.current = {};
        pendingTracesMapRef.current = new Map();
        setResults({});
        setTraces([]);
      }
      pendingProgressRef.current = null;
      playScanPing();

      // URL hydration and restored snapshots are not new user-initiated jobs.
      const finishScan = options.measurementAction === 'hydrate'
        ? undefined
        : beginScan(controller.signal, options.measurementAction);
      let completedHosts = 0;
      let usableHosts = 0;
      try {
        await inspectBatchHosts(hostsToRun, {
          concurrency: 3,
          staggerMs: 50,
          signal: controller.signal,
          forceRefresh: options.forceRefresh ?? false,
          deepSubdomainScan: useDeep,
          onRecordUpdate: (trace) => {
            if (controller.signal.aborted) return;
            pendingTracesMapRef.current.set(trace.id, trace);
            if (trace.hedged && trace.status === 'hedged') {
              playFailoverPulse();
            }
            scheduleStreamFlush();
          },
          onHostPartial: (host, partial) => {
            if (controller.signal.aborted) return;
            pendingResultsRef.current[host] = partial;
            scheduleStreamFlush();
          },
          onHostComplete: (step) => {
            if (controller.signal.aborted) return;
            completedHosts += 1;
            if (!['Inconclusive', 'Invalid', 'Deferred'].includes(step.result.status)) usableHosts += 1;
            pendingResultsRef.current[step.host] = step.result;
            if (step.result.traces) {
              for (const tr of step.result.traces) {
                pendingTracesMapRef.current.set(tr.id, tr);
              }
            }
            pendingProgressRef.current = step;
            playLockTick();
            scheduleStreamFlush();
          },
        });

        if (!controller.signal.aborted) {
          flushStreamImmediately();
          if (usableHosts > 0) finishScan?.('ok');
          else finishScan?.('error', completedHosts > 0 ? 'timeout' : 'provider_error');
          playCompleteChime();

          if (options.creditAction) {
            if (shouldSettle(hostsToRun.length, completedHosts, usableHosts, controller.signal.aborted)) {
              void settle(options.creditAction);
            } else {
              setCreditNote('No credit used. The batch did not deliver more than the free allowance.');
            }
          }
          const finalResults = { ...pendingResultsRef.current };
          const resolvedHosts = Object.keys(finalResults);
          if (resolvedHosts.length > 0) {
            const label =
              options.snapshotLabel ||
              `${options.sourceName} (${resolvedHosts.length} ${resolvedHosts.length === 1 ? 'host' : 'hosts'})`;
            saveSnapshot({
              label,
              sourceName: options.sourceName,
              hosts: resolvedHosts,
              results: finalResults,
            });
            setSnapshots(listSavedSnapshots());

            const reconciled = reconcileWatchlistBatch(finalResults);
            setWatchlistState(reconciled.state);
          }

          if (options.diffBaseline) {
            const diff = diffScanResults(options.diffBaseline.results, finalResults);
            setActiveSnapshotDiff({
              baselineLabel: options.diffBaseline.label,
              baselineUtc: options.diffBaseline.savedDateLabel,
              diff,
            });
            setNotice(`Live diff vs ${options.diffBaseline.label}: ${diff.summary.headline}`);
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          flushStreamImmediately();
          finishScan?.('error', 'provider_error');
          if (options.creditAction) setCreditNote('No credit used. The batch did not finish.');
          setError('Unable to reach public DoH resolvers. Retry in a moment.');
        }
      } finally {
        if (abortRef.current === controller) {
          setBusy(false);
          abortRef.current = null;
        }
      }
    },
    [
      deepSubdomains,
      flushStreamImmediately,
      invalidatePendingBatchRequests,
      markCustomBatchWork,
      results,
      scheduleStreamFlush,
      traces,
      settle,
    ]
  );

  const executeScanForSheet = useCallback(
    async (
      targetSheet: ParsedSheet,
      forceRefresh = false,
      deepOverride?: boolean,
      measurementAction: 'retry' | 'adjust' | 'another' | 'hydrate' = 'another'
    ) => {
      invalidatePendingBatchRequests();
      if (targetSheet.uniqueHosts.length === 0) {
        setError('Enter at least one valid domain such as stripe.com.');
        return;
      }

      let limit: number = FREE_BATCH_LIMIT;
      let creditAction: string | undefined;
      if (checkingCredit.current) return;
      if (measurementAction === 'another' && !forceRefresh && targetSheet.uniqueHosts.length > limit) {
        if (payingCredit.current || debit) {
          setError('Please confirm the previous batch credit first.');
          return;
        }
        checkingCredit.current = true;
        try {
          const plan = await readPlan().catch(() => null);
          if (!plan) {
            setError('Could not check your balance. No credit was taken. Please retry.');
            return;
          }
          if (plan.credits > 0) {
            const size = Math.min(PACK_ROWS, targetSheet.uniqueHosts.length);
            if (window.confirm('Use one of your ' + plan.credits + ' CSV Pack credits for ' + size +
              ' unique domains? A stopped or failed batch costs no credit. Cancel to use the free first 10.')) {
              creditAction = crypto.randomUUID();
              limit = PACK_ROWS;
              setCreditNote('One credit will be used only if the batch finishes with more than 10 usable results.');
            } else {
              setCreditNote('Free batch selected. No credit used.');
            }
          }
        } finally {
          checkingCredit.current = false;
        }
      }
      const hostsToRun = targetSheet.uniqueHosts.slice(0, limit);
      const remaining = targetSheet.uniqueHosts.slice(limit);

      let statusNote: string | null = null;
      if (remaining.length > 0) {
        statusNote = `Resolving up to ${limit} unique hosts in this batch. Resolving 1–${hostsToRun.length} of ${targetSheet.uniqueHosts.length}; ${remaining.length} deferred for Scan Next ${Math.min(FREE_BATCH_LIMIT, remaining.length)}.`;
      } else if (targetSheet.duplicateRows > 0) {
        statusNote = `Deduplicated ${targetSheet.duplicateRows} repeated row${targetSheet.duplicateRows === 1 ? '' : 's'} into ${hostsToRun.length} live DoH lookup${hostsToRun.length === 1 ? '' : 's'}.`;
      }

      await runLiveHosts(hostsToRun, {
        mergeWithExisting: false,
        forceRefresh,
        deepOverride,
        sourceName: targetSheet.sourceName,
        measurementAction,
        remainingDeferred: remaining,
        creditAction,
        customNotice: statusNote,
      });
    },
    [invalidatePendingBatchRequests, runLiveHosts, debit]
  );

  // One-shot Shareable URL Hydration (?scan=stripe.com,linear.app&deep=1&playbook=...&view=...)
  useEffect(() => {
    if (didHydrateUrlRef.current) return;
    didHydrateUrlRef.current = true;
    // Shared batch URLs must never start a background scan on the single-domain tool.
    if (normalizeRoutePath(window.location.pathname).path === '/dns-stack-decoder/') return;

    const search = window.location.search;
    if (!search) return;

    let params: URLSearchParams;
    try {
      params = new URLSearchParams(search);
    } catch {
      return;
    }

    const viewParam = params.get('view');
    if (
      viewParam === 'table' ||
      viewParam === 'heatmap' ||
      viewParam === 'compare' ||
      viewParam === 'diff' ||
      viewParam === 'watchlist'
    ) {
      setViewMode(viewParam);
    }

    const playbookParam = params.get('playbook');
    if (playbookParam) {
      const matched = BUILTIN_ICP_PLAYBOOKS.find((p) => p.id === playbookParam);
      if (matched) {
        setActivePlaybook(matched);
      }
    }

    const deepParam = params.get('deep');
    const parsedDeep = deepParam === '1' || deepParam === 'true';
    if (parsedDeep) {
      setDeepSubdomains(true);
    }

    const rawScan = params.get('scan') ?? params.get('d');
    const demoParam = params.get('demo');
    if (!rawScan) {
      if (demoParam === 'agency-120') {
        const csv120 = buildRevopsSample120Csv();
        const parsed120 = buildRevopsSample120Sheet();
        if (!parsed120.error && parsed120.uniqueHosts.length > 0) {
          invalidatePendingBatchRequests();
          sampleBaselineRef.current = {
            untouched: true,
            baselineText: parsed120.uniqueHosts.join('\n'),
          };
          setError(null);
          setCsvRawText(csv120);
          setSheet(parsed120);
          setSelectedColumn(parsed120.domainColumn);
          setActivePresetId(null);
          setActiveIndustryDemoId(null);
          setDomainsText(parsed120.uniqueHosts.join('\n'));
          setSnapshotKind(null);
          const firstTen = parsed120.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
          const remaining = parsed120.uniqueHosts.slice(FREE_BATCH_LIMIT);
          setDeferredHosts(remaining);
          setActiveSnapshotDiff(null);
          setInspectedHost(null);
          funnel.sample120();
          void runLiveHosts(firstTen, {
            mergeWithExisting: false,
            forceRefresh: false,
            sourceName: REVOPS_SAMPLE_120_SOURCE,
            measurementAction: 'hydrate',
            remainingDeferred: remaining,
            customNotice: formatSample120AccountingLine(
              parsed120.uniqueHosts.length,
              parsed120.duplicateRows,
              firstTen.length,
              remaining.length,
              FREE_BATCH_LIMIT
            ),
          });
        }
      }
      return;
    }

    const tokens = rawScan
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    const uniqueValid: string[] = [];
    const seen = new Set<string>();
    for (const token of tokens) {
      const normalized = normalizeDomain(token);
      if (normalized && isValidDomain(normalized) && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueValid.push(normalized);
        if (uniqueValid.length >= FREE_BATCH_LIMIT) break;
      }
    }

    if (uniqueValid.length === 0) {
      setError('Shared scan URL contained no valid domain hostnames.');
      return;
    }

    invalidatePendingBatchRequests();
    markCustomBatchWork();
    setCsvRawText(null);
    setSheet(null);
    setSelectedColumn('Domain');
    setActivePresetId(null);
    setActiveIndustryDemoId(null);
    setDomainsText(uniqueValid.join('\n'));
    if (uniqueValid.length === 1) {
      setInspectedHost(uniqueValid[0]);
      setInspectedRecordType('ALL');
    }

    const parsed = parseDomainListText(uniqueValid.join('\n'), 'shared-url');
    void executeScanForSheet(parsed, true, parsedDeep, 'hydrate');
  }, [executeScanForSheet, funnel, invalidatePendingBatchRequests, markCustomBatchWork, runLiveHosts]);

  // Handle SPA navigations to ?demo=agency-120 or ?view=watchlist after initial mount
  const didSkipInitialRouteQueryRef = useRef(false);
  const lastHandledRouteQueryRef = useRef<string>('');
  useEffect(() => {
    const routeQueryKey = `${route.path}${route.search}`;
    if (!didSkipInitialRouteQueryRef.current) {
      didSkipInitialRouteQueryRef.current = true;
      lastHandledRouteQueryRef.current = routeQueryKey;
      return;
    }
    if (!route.search) {
      lastHandledRouteQueryRef.current = '';
      return;
    }
    if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') return;
    if (lastHandledRouteQueryRef.current === routeQueryKey) return;
    lastHandledRouteQueryRef.current = routeQueryKey;

    let params: URLSearchParams;
    try {
      params = new URLSearchParams(route.search);
    } catch {
      return;
    }

    const viewParam = params.get('view');
    if (
      viewParam === 'table' ||
      viewParam === 'heatmap' ||
      viewParam === 'compare' ||
      viewParam === 'diff' ||
      viewParam === 'watchlist'
    ) {
      setViewMode(viewParam);
    }

    if (params.get('demo') === 'agency-120') {
      const csv120 = buildRevopsSample120Csv();
      const parsed120 = buildRevopsSample120Sheet();
      if (!parsed120.error && parsed120.uniqueHosts.length > 0) {
        invalidatePendingBatchRequests();
        sampleBaselineRef.current = {
          untouched: true,
          baselineText: parsed120.uniqueHosts.join('\n'),
        };
        setError(null);
        setProgress(null);
        setCsvRawText(csv120);
        setSheet(parsed120);
        setSelectedColumn(parsed120.domainColumn);
        setActivePresetId(null);
        setActiveIndustryDemoId(null);
        setDomainsText(parsed120.uniqueHosts.join('\n'));
        setResults({});
        setTraces([]);
        setSnapshotKind(null);
        const firstTen = parsed120.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
        const remaining = parsed120.uniqueHosts.slice(FREE_BATCH_LIMIT);
        setDeferredHosts(remaining);
        setActiveSnapshotDiff(null);
        setInspectedHost(null);
        setViewMode('table');
        setActiveCategory('all');
        funnel.sample120();
        void runLiveHosts(firstTen, {
          mergeWithExisting: false,
          forceRefresh: false,
          sourceName: REVOPS_SAMPLE_120_SOURCE,
          measurementAction: 'hydrate',
          remainingDeferred: remaining,
          customNotice: formatSample120AccountingLine(
            parsed120.uniqueHosts.length,
            parsed120.duplicateRows,
            firstTen.length,
            remaining.length,
            FREE_BATCH_LIMIT
          ),
        });
      }
    }
  }, [funnel, invalidatePendingBatchRequests, route.path, route.search, runLiveHosts]);

  const handleStopScan = useCallback(() => {
    invalidatePendingBatchRequests();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    flushStreamImmediately();
    setBusy(false);
    if (!payingCredit.current && !debit) setCreditNote('Stopped before completion. No credit used.');
    setNotice('Scan stopped. Resolved hosts remain inspectable below.');
  }, [flushStreamImmediately, invalidatePendingBatchRequests, debit]);

  const handleRunScan = useCallback(() => {
    const targetSheet =
      sheet && !sheet.error ? sheet : parseDomainListText(domainsText, 'manual-list');
    if (targetSheet.uniqueHosts.length === 0) {
      setError('Enter at least one valid domain such as stripe.com.');
      return;
    }
    void executeScanForSheet(targetSheet, false);
  }, [domainsText, executeScanForSheet, sheet]);

  const handleLiveRescan = useCallback(() => {
    const targetSheet = activeSheet.uniqueHosts.length > 0 ? activeSheet : VERIFIED_SNAPSHOT_SHEET;
    void executeScanForSheet(targetSheet, true, undefined, 'retry');
  }, [activeSheet, executeScanForSheet]);

  const handleRetryFailed = useCallback(
    (failedHosts: string[]) => {
      const uniqueFailed = Array.from(new Set(failedHosts.filter(Boolean)));
      if (uniqueFailed.length === 0) return;
      void runLiveHosts(uniqueFailed, {
        mergeWithExisting: true,
        forceRefresh: true,
        sourceName: activeSheet.sourceName || 'retry-batch',
        measurementAction: 'retry',
        customNotice: `Retrying ${uniqueFailed.length} failed host${uniqueFailed.length === 1 ? '' : 's'} via hedged DoH...`,
      });
    },
    [activeSheet.sourceName, runLiveHosts]
  );

  const handleProbeSubdomains = useCallback(
    (host: string) => {
      const clean = normalizeDomain(host);
      if (!clean) return;
      void runLiveHosts([clean], {
        mergeWithExisting: true,
        forceRefresh: true,
        deepOverride: true,
        sourceName: activeSheet.sourceName || 'subdomain-probe',
        measurementAction: 'adjust',
        customNotice: `Probing help., status., docs., and careers. CNAMEs for ${clean}...`,
      });
    },
    [activeSheet.sourceName, runLiveHosts]
  );

  const handleScanNextSlice = useCallback(() => {
    if (deferredHosts.length === 0) return;
    const nextBatch = deferredHosts.slice(0, FREE_BATCH_LIMIT);
    const stillDeferred = deferredHosts.slice(FREE_BATCH_LIMIT);
    void runLiveHosts(nextBatch, {
      mergeWithExisting: true,
      forceRefresh: false,
      sourceName: activeSheet.sourceName || 'batch-slice',
      remainingDeferred: stillDeferred,
      customNotice:
        stillDeferred.length > 0
          ? `Resolving next ${nextBatch.length} hosts (${stillDeferred.length} remaining in queue).`
          : `Resolving final ${nextBatch.length} deferred host${nextBatch.length === 1 ? '' : 's'}.`,
    });
  }, [activeSheet.sourceName, deferredHosts, runLiveHosts]);

  const handleQuickProbe = useCallback(
    (rawDomain: string) => {
      const clean = normalizeDomain(rawDomain);
      if (!clean) {
        setError(`"${rawDomain}" is not a valid domain hostname.`);
        return;
      }
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      setCsvRawText(null);
      setSheet(null);
      setSelectedColumn('Domain');
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      setDomainsText(clean);
      setInspectedHost(clean);
      setInspectedRecordType('ALL');
      const parsed = parseDomainListText(clean, 'single-probe');
      if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') {
        navigate('/');
      }
      void executeScanForSheet(parsed, true);
    },
    [executeScanForSheet, invalidatePendingBatchRequests, markCustomBatchWork, navigate, route.path]
  );

  const handleLaunchXRayBatch = useCallback(
    (domains: string[]) => {
      const cleanHosts = Array.from(
        new Set(domains.map(normalizeDomain).filter((h) => h && isValidDomain(h)))
      ).slice(0, FREE_BATCH_LIMIT);
      if (cleanHosts.length === 0) {
        navigate('/');
        return;
      }
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      setCsvRawText(null);
      setSheet(null);
      setSelectedColumn('Domain');
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      setDomainsText(cleanHosts.join('\n'));
      setInspectedHost(null);
      navigate('/');
      const parsed = parseDomainListText(cleanHosts.join('\n'), 'xray-batch');
      void executeScanForSheet(parsed, true);
    },
    [executeScanForSheet, invalidatePendingBatchRequests, markCustomBatchWork, navigate]
  );

  const handleCopyShareUrl = useCallback(async () => {
    const hosts = (
      activeSheet.uniqueHosts.length > 0 ? activeSheet.uniqueHosts : Object.keys(results)
    ).slice(0, FREE_BATCH_LIMIT);
    const url = new URL('/', window.location.origin);
    if (hosts.length > 0) {
      url.searchParams.set('scan', hosts.join(','));
    }
    if (deepSubdomains) {
      url.searchParams.set('deep', '1');
    }
    if (activePlaybook && !activePlaybook.isCustom && activePlaybook.id !== BUILTIN_ICP_PLAYBOOKS[0].id) {
      url.searchParams.set('playbook', activePlaybook.id);
    }
    // Keep user-selected hosts in the explicit copy, not in browser history
    // where an already loaded analytics SDK can observe a URL change.
    const ok = await copyTextSafe(url.toString());
    if (ok) {
      setShareUrlCopied(true);
      setNotice(`Shareable scan URL copied (${hosts.length} host${hosts.length === 1 ? '' : 's'}).`);
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      shareTimerRef.current = window.setTimeout(() => setShareUrlCopied(false), 2000);
    }
  }, [activePlaybook, activeSheet.uniqueHosts, deepSubdomains, results]);

  // Persistent Watchlist Handlers
  const handleToggleWatchHost = useCallback(
    (host: string) => {
      const clean = normalizeDomain(host);
      if (!clean) return;
      const next = isHostWatched(clean)
        ? removeFromWatchlist(clean)
        : addToWatchlist(clean, results[clean]);
      setWatchlistState(next);
    },
    [results]
  );

  const handlePinWatchHostsBatch = useCallback(
    (hosts: string[]): BatchPinWatchlistResult => {
      const res = addBatchToWatchlist(hosts, results);
      setWatchlistState(res.state);
      return res;
    },
    [results]
  );

  const handleRemoveWatchedHost = useCallback((host: string) => {
    const clean = normalizeDomain(host);
    if (!clean) return;
    setWatchlistState(removeFromWatchlist(clean));
  }, []);

  const handleAcknowledgeDrift = useCallback((eventId?: string) => {
    const next = eventId ? acknowledgeDriftEvent(eventId) : acknowledgeAllDriftEvents();
    setWatchlistState(next);
  }, []);

  const handleResweepWatchlist = useCallback(
    (hosts: string[]) => {
      const unique = Array.from(new Set(hosts.map(normalizeDomain).filter(Boolean))).slice(
        0,
        FREE_BATCH_LIMIT
      );
      if (unique.length === 0) return;
      void runLiveHosts(unique, {
        mergeWithExisting: true,
        forceRefresh: true,
        sourceName: 'watchlist-sweep',
        customNotice: `Re-sweeping ${unique.length} watched host${unique.length === 1 ? '' : 's'} with 2-check anti-flake reconciliation...`,
      });
    },
    [runLiveHosts]
  );

  // CommandPalette AI Bridge Quick Actions (dynamic import keeps index.js lean)
  const handleCopyClayJson = useCallback(async () => {
    const { buildBatchClayJson } = await import('./engine/aiBridge');
    const json = buildBatchClayJson(activeSheet, results, activePlaybook);
    const ok = await copyTextSafe(json);
    if (ok) {
      if (!isSample) recordExport();
      setNotice('Copied Clay-ready JSON payload to clipboard.');
    }
  }, [activePlaybook, activeSheet, results, isSample]);

  const handleCopyLlmPrompt = useCallback(async () => {
    const target =
      (inspectedHost ? results[inspectedHost] : undefined) ?? scanResultsList[0] ?? null;
    if (!target) return;
    const { buildZeroHallucinationPrompt } = await import('./engine/aiBridge');
    const built = buildZeroHallucinationPrompt(target, {
      persona: 'revops',
      channel: 'cold-email',
      playbook: activePlaybook,
    });
    const ok = await copyTextSafe(built.promptText);
    if (ok) {
      if (!isSample) recordExport();
      setNotice(`Copied zero-hallucination LLM prompt for ${target.normalizedHost} (${built.factCount} DNS facts).`);
    }
  }, [activePlaybook, inspectedHost, results, scanResultsList, isSample]);

  const handleSelectPlaybookById = useCallback((playbookId: string | null) => {
    if (!playbookId) {
      setActivePlaybook(null);
      return;
    }
    setActivePlaybook(getPlaybookById(playbookId));
  }, []);

  const handleDomainsTextChange = useCallback(
    (value: string) => {
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      setDomainsText(value);
      setError(null);
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      if (sheet) {
        setSheet(null);
        setCsvRawText(null);
      }
    },
    [invalidatePendingBatchRequests, markCustomBatchWork, sheet]
  );

  const handleFileUpload = useCallback(
    async (file: File) => {
      const uploadToken = demoGateRef.current.next();
      setLoadingIndustryDemoId(null);
      setIndustryDemoError(null);
      const parsed = await parseUploadedFile(file);
      if (!demoGateRef.current.isCurrent(uploadToken)) return;
      if (parsed.error) {
        setError(parsed.error);
        return;
      }

      let decodedText: string | null = null;
      try {
        const buf = await file.arrayBuffer();
        if (!demoGateRef.current.isCurrent(uploadToken)) return;
        const bytes = new Uint8Array(buf);
        if (hasBinaryOrPdfSignature(bytes)) {
          setError(UNSUPPORTED_FILE_ERROR);
          return;
        }
        decodedText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      } catch {
        if (!demoGateRef.current.isCurrent(uploadToken)) return;
        decodedText = null;
      }

      setError(null);
      markCustomBatchWork();
      setCsvRawText(decodedText);
      setSheet(parsed);
      setSelectedColumn(parsed.domainColumn);
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      setDomainsText(parsed.uniqueHosts.join('\n'));
      setResults({});
      setTraces([]);
      setSnapshotKind(null);
      setDeferredHosts(parsed.uniqueHosts.slice(FREE_BATCH_LIMIT));
      setActiveSnapshotDiff(null);
      setInspectedHost(null);
      setNotice(
        `Loaded ${parsed.sourceName}: ${parsed.totalRows} row${parsed.totalRows === 1 ? '' : 's'} (${parsed.uniqueHosts.length} unique host${parsed.uniqueHosts.length === 1 ? '' : 's'}).`
      );
    },
    [markCustomBatchWork]
  );

  const handleClearFile = useCallback(() => {
    invalidatePendingBatchRequests();
    markCustomBatchWork();
    setSheet(null);
    setCsvRawText(null);
    setSelectedColumn('Domain');
    setActiveIndustryDemoId(null);
    setError(null);
    setNotice(null);
    setDeferredHosts([]);
  }, [invalidatePendingBatchRequests, markCustomBatchWork]);

  const handleSelectColumn = useCallback(
    (column: string) => {
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      if (csvRawText && sheet) {
        const reparsed = parseCsvText(csvRawText, sheet.sourceName, column);
        if (reparsed.error) {
          setError(reparsed.error);
          return;
        }
        setError(null);
        setSelectedColumn(column);
        setActiveIndustryDemoId(null);
        setSheet(reparsed);
        setDomainsText(reparsed.uniqueHosts.join('\n'));
        setResults({});
        setTraces([]);
        setSnapshotKind(null);
        setDeferredHosts(reparsed.uniqueHosts.slice(FREE_BATCH_LIMIT));
        setNotice(
          `Mapped domain column to "${column}" (${reparsed.uniqueHosts.length} unique host${reparsed.uniqueHosts.length === 1 ? '' : 's'}).`
        );
        return;
      }
      setSelectedColumn(column);
      setActiveIndustryDemoId(null);
    },
    [csvRawText, invalidatePendingBatchRequests, markCustomBatchWork, sheet]
  );

  const handleLoadPreset = useCallback(
    (presetId: PresetBatch['id']) => {
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      const preset = getPresetById(presetId);
      setError(null);
      setProgress(null);
      setActivePresetId(presetId);
      setActiveIndustryDemoId(null);
      setInspectedHost(null);
      setActiveSnapshotDiff(null);

      if (preset.kind === 'csv' && preset.csvContent) {
        const parsed = parseCsvText(preset.csvContent, `${preset.id}.csv`, 'Domain');
        setCsvRawText(preset.csvContent);
        setSheet(parsed);
        setSelectedColumn(parsed.domainColumn);
        setDomainsText(parsed.uniqueHosts.join('\n'));
        void executeScanForSheet(parsed, false);
      } else {
        setCsvRawText(null);
        setSheet(null);
        setSelectedColumn('Domain');
        const text = preset.domains.join('\n');
        setDomainsText(text);
        const parsed = parseDomainListText(text, preset.label);
        void executeScanForSheet(parsed, false);
      }
    },
    [executeScanForSheet, invalidatePendingBatchRequests, markCustomBatchWork]
  );

  const handleRunQuickScan = useCallback(() => {
    if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') {
      navigate('/');
    }
    handleLoadPreset('ai-giants');
  }, [handleLoadPreset, navigate, route.path]);

  const getBatchProtectionState = useCallback(
    () => ({
      domainsText,
      hasUploadedSheet: Boolean(sheet && !sheet.error),
      hasResults: Object.keys(results).length > 0,
      isSampleSnapshot: isSample,
      isUntouchedSample: sampleBaselineRef.current.untouched,
      sampleBaselineText: sampleBaselineRef.current.baselineText,
    }),
    [domainsText, isSample, results, sheet]
  );

  const handleLoadCrmSampleLive = useCallback((): boolean => {
    const allowed = confirmSampleReplacement({
      busy,
      checkingCredit: checkingCredit.current,
      payingCredit: payingCredit.current,
      protection: getBatchProtectionState(),
      confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
      confirm: (message) => window.confirm(message),
    });
    if (!allowed) {
      return false;
    }
    handleLoadPreset('crm-dup-test');
    if (route.path !== '/csv-tech-stack-checker/') {
      navigate('/csv-tech-stack-checker/');
    }
    return true;
  }, [busy, getBatchProtectionState, handleLoadPreset, navigate, route.path]);

  const handleDownloadSampleCsv = useCallback(() => {
    triggerCsvDownload(`\uFEFF${sampleAccountsCsv()}`, 'accounts-sample.csv');
    setNotice('Downloaded 4-row sample CSV (accounts-sample.csv).');
  }, []);

  const isSample120 = useMemo(() => isRevopsSample120Sheet(sheet), [sheet]);

  const handleLoadSample120 = useCallback(() => {
    const allowed = confirmSampleReplacement({
      busy,
      checkingCredit: checkingCredit.current,
      payingCredit: payingCredit.current,
      protection: getBatchProtectionState(),
      confirmMessage: 'Replace the current batch with the 120-account RevOps sample CSV?',
      confirm: (message) => window.confirm(message),
    });
    if (!allowed) {
      return;
    }

    const csv120 = buildRevopsSample120Csv();
    const parsed120 = buildRevopsSample120Sheet();
    if (parsed120.error || parsed120.uniqueHosts.length === 0) {
      setError('Unable to load the 120-account sample CSV.');
      return;
    }

    invalidatePendingBatchRequests();
    funnel.sample120();
    sampleBaselineRef.current = {
      untouched: true,
      baselineText: parsed120.uniqueHosts.join('\n'),
    };
    setError(null);
    setProgress(null);
    setCsvRawText(csv120);
    setSheet(parsed120);
    setSelectedColumn(parsed120.domainColumn);
    setActivePresetId(null);
    setActiveIndustryDemoId(null);
    setDomainsText(parsed120.uniqueHosts.join('\n'));
    setResults({});
    setTraces([]);
    setSnapshotKind(null);
    const firstTen = parsed120.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
    const remaining = parsed120.uniqueHosts.slice(FREE_BATCH_LIMIT);
    setDeferredHosts(remaining);
    setActiveSnapshotDiff(null);
    setInspectedHost(null);
    setViewMode('table');
    setActiveCategory('all');

    // Bypass executeScanForSheet credit prompt: synthetic sample NEVER consumes credits.
    void runLiveHosts(firstTen, {
      mergeWithExisting: false,
      forceRefresh: false,
      sourceName: REVOPS_SAMPLE_120_SOURCE,
      measurementAction: 'hydrate',
      remainingDeferred: remaining,
      customNotice: formatSample120AccountingLine(
        parsed120.uniqueHosts.length,
        parsed120.duplicateRows,
        firstTen.length,
        remaining.length,
        FREE_BATCH_LIMIT
      ),
    });
  }, [busy, funnel, getBatchProtectionState, invalidatePendingBatchRequests, runLiveHosts]);

  const clearBatchState = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (rafFlushRef.current !== null) {
      window.cancelAnimationFrame(rafFlushRef.current);
      rafFlushRef.current = null;
    }
    setBusy(false);
    setProgress(null);
    setDomainsText('');
    setSheet(null);
    setCsvRawText(null);
    setSelectedColumn('Domain');
    setActivePresetId(null);
    setActiveIndustryDemoId(null);
    setResults({});
    setTraces([]);
    setSnapshotKind(null);
    setDeferredHosts([]);
    setInspectedHost(null);
    setComparePair(null);
    setActiveSnapshotDiff(null);
    setError(null);
    setNotice(null);
  }, []);

  const handleReset = useCallback(() => {
    invalidatePendingBatchRequests();
    markCustomBatchWork();
    clearBatchState();
  }, [clearBatchState, invalidatePendingBatchRequests, markCustomBatchWork]);

  const handleLoadIndustryDemo = useCallback(
    async (
      demoId: IndustryDemoId,
      preferCsv = false,
      options?: { navigateTo?: CanonicalPath }
    ) => {
      const allowed = confirmSampleReplacement({
        busy,
        checkingCredit: checkingCredit.current,
        payingCredit: payingCredit.current,
        protection: getBatchProtectionState(),
        confirmMessage: 'Replace the current batch with this 10-domain industry demo?',
        confirm: (message) => window.confirm(message),
      });
      if (!allowed) {
        return false;
      }

      if (options?.navigateTo) {
        navigate(options.navigateTo);
      }

      const requestToken = demoGateRef.current.next();
      setLoadingIndustryDemoId(demoId);
      setIndustryDemoError(null);

      try {
        const { getIndustryDemoBatch } = await loadIndustryDemosModule();
        const demo = getIndustryDemoBatch(demoId);
        if (
          !demoGateRef.current.isCurrent(requestToken) ||
          checkingCredit.current ||
          payingCredit.current
        ) {
          return false;
        }
        funnel.sample();
        clearBatchState();
        sampleBaselineRef.current = {
          untouched: true,
          baselineText: demo.domainsText,
        };
        setLoadingIndustryDemoId(null);
        setIndustryDemoError(null);
        setSampleVersion((version) => version + 1);
        setActiveIndustryDemoId(demo.meta.id);
        setDomainsText(demo.domainsText);
        if (preferCsv) {
          setCsvRawText(demo.csvText);
          setSheet(demo.csvSheet);
          setSelectedColumn(demo.csvSheet.domainColumn);
        } else {
          setCsvRawText(null);
          setSheet(null);
          setSelectedColumn('Domain');
        }
        setSnapshotKind('sample');
        setSnapshotDateLabel(demo.capturedUtc);
        setResults({ ...demo.results });
        pendingResultsRef.current = { ...demo.results };
        setTraces(flattenResultTraces(demo.results));
        setActivePlaybook(getPlaybookById(demo.meta.playbookId));
        setViewMode('table');
        setActiveCategory('all');
        setNotice(
          `${demo.meta.label} loaded (${demo.capturedUtc}). Inspect all 10 accounts or export the free CSV below — click Resolve 10 domains for live DoH.`
        );
        return true;
      } catch {
        if (!demoGateRef.current.isCurrent(requestToken)) {
          return false;
        }
        const label =
          INDUSTRY_DEMO_OPTIONS.find((item) => item.id === demoId)?.label ??
          '10-domain industry demo';
        setLoadingIndustryDemoId(null);
        setIndustryDemoError({
          demoId,
          message: `Could not load the ${label} sample module. Your current batch was kept intact — retry when ready.`,
        });
        return false;
      }
    },
    [busy, clearBatchState, funnel, getBatchProtectionState, navigate]
  );

  const handleSample = () => {
    const allowed = confirmSampleReplacement({
      busy,
      checkingCredit: checkingCredit.current,
      payingCredit: payingCredit.current,
      protection: getBatchProtectionState(),
      confirmMessage: 'Replace the current batch with the five-domain sample?',
      confirm: (message) => window.confirm(message),
    });
    if (!allowed) {
      return;
    }
    const sample = VERIFIED_SNAPSHOT_HOSTS.join('\n');
    invalidatePendingBatchRequests();
    funnel.sample();
    clearBatchState();
    sampleBaselineRef.current = {
      untouched: true,
      baselineText: sample,
    };
    // Clear workbench-only filters even when the same snapshot is loaded twice.
    setSampleVersion(version => version + 1);
    setDomainsText(sample);
    setSnapshotKind('sample');
    setSnapshotDateLabel(VERIFIED_SNAPSHOT_CAPTURED_UTC);
    setResults({ ...VERIFIED_SNAPSHOT_RESULTS });
    pendingResultsRef.current = { ...VERIFIED_SNAPSHOT_RESULTS };
    setTraces(flattenResultTraces(VERIFIED_SNAPSHOT_RESULTS));
    setViewMode('table');
    setActiveCategory('all');
    setNotice(`Sample: public DNS snapshot from ${VERIFIED_SNAPSHOT_CAPTURED_UTC}. Resolve live DNS to refresh.`);
    window.requestAnimationFrame(() => scrollToId('workbench'));
  };

  const handleOpenBrief = useCallback(
    (target?: DomainScanResult, comparison?: StackComparison) => {
      if (comparison) {
        setBriefModal({
          open: true,
          target: comparison.resultA,
          comparison,
          initialMode: 'compare',
        });
        return;
      }
      const fallback =
        target ??
        (inspectedHost ? results[inspectedHost] : undefined) ??
        scanResultsList[0] ??
        null;
      if (!fallback) return;
      setBriefModal({
        open: true,
        target: fallback,
        comparison: null,
        initialMode: 'account',
      });
    },
    [inspectedHost, results, scanResultsList]
  );

  const handleExportCsv = useCallback(
    (filteredRows?: BatchRow[]) => {
      const rowsToExport = filteredRows && filteredRows.length > 0 ? filteredRows : activeSheet.rows;
      if (rowsToExport.length === 0) return;
      const exportSheet: ParsedSheet = {
        ...activeSheet,
        rows: rowsToExport,
        totalRows: rowsToExport.length,
      };
      const resultMap = new Map<string, DomainScanResult>(Object.entries(results));
      const csv = buildExportCsv(exportSheet, resultMap, { includeBom: true });
      const baseName = activeSheet.sourceName.replace(/\.csv$/i, '') || 'bulktechstack';
      triggerCsvDownload(csv, `${baseName}-enriched.csv`);
      if (!isSample && rowsToExport.some((row) => row.host && results[row.host])) recordExport();
    },
    [activeSheet, results, isSample]
  );

  const handleInspectHost = useCallback(
    (host: string | null, recordType: DnsRecordType | 'ALL' = 'ALL', shouldScroll = false) => {
      if (host) jobNext('play');
      setInspectedHost(host);
      setInspectedRecordType(recordType);
      if (host && shouldScroll) {
        window.requestAnimationFrame(() => scrollToId('workbench'));
      }
    },
    []
  );

  const handleCompareHosts = useCallback((hostA: string, hostB: string) => {
    jobNext('play');
    setComparePair([hostA, hostB]);
    setViewMode('compare');
    setInspectedHost(null);
    window.requestAnimationFrame(() => scrollToId('workbench'));
  }, []);

  const handleLoadSnapshot = useCallback(
    (snapshot: SavedSnapshot) => {
      invalidatePendingBatchRequests();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      setBusy(false);
      setSheet(null);
      setCsvRawText(null);
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      const snapshotDomains = snapshot.hosts.join('\n');
      sampleBaselineRef.current =
        snapshot.isSample === true
          ? { untouched: true, baselineText: snapshotDomains }
          : { untouched: false, baselineText: null };
      setDomainsText(snapshotDomains);
      setResults({ ...snapshot.results });
      setTraces(flattenResultTraces(snapshot.results));
      setSnapshotKind(snapshot.isSample === true ? 'sample' : 'saved');
      setSnapshotDateLabel(snapshot.savedDateLabel);
      setDeferredHosts([]);
      setActiveSnapshotDiff(null);
      setInspectedHost(null);
      setNotice(`Loaded saved snapshot "${snapshot.label}" (${snapshot.savedDateLabel}).`);
    },
    [invalidatePendingBatchRequests]
  );

  const handleRescanAndDiffSnapshot = useCallback(
    (snapshot: SavedSnapshot) => {
      invalidatePendingBatchRequests();
      markCustomBatchWork();
      const hostsToRun = snapshot.hosts.slice(0, FREE_BATCH_LIMIT);
      setSheet(null);
      setCsvRawText(null);
      setActivePresetId(null);
      setActiveIndustryDemoId(null);
      setDomainsText(snapshot.hosts.join('\n'));
      setInspectedHost(null);
      void runLiveHosts(hostsToRun, {
        mergeWithExisting: false,
        forceRefresh: true,
        sourceName: snapshot.sourceName || 'snapshot-rescan',
        measurementAction: 'retry',
        snapshotLabel: `${snapshot.label} (Live Re-Scan)`,
        diffBaseline: snapshot,
        remainingDeferred: snapshot.hosts.slice(FREE_BATCH_LIMIT),
        customNotice: `Re-scanning ${hostsToRun.length} host${hostsToRun.length === 1 ? '' : 's'} to diff against "${snapshot.label}"...`,
      });
    },
    [invalidatePendingBatchRequests, markCustomBatchWork, runLiveHosts]
  );

  const handleSelectVendorFromPalette = useCallback(
    (vendorName: string) => {
      setSelectedAtlasVendor(vendorName);
      if (route.path !== '/') {
        navigate('/#signals');
      } else {
        window.requestAnimationFrame(() => scrollToId('signals'));
      }
    },
    [navigate, route.path]
  );

  // Global keyboard shortcuts: ⌘K / Ctrl+K, 1–5 workbench modes (incl. Watchlist), T theme, E export CSV, Esc
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      if (event.key === 'Escape') {
        if (commandOpen) {
          setCommandOpen(false);
          return;
        }
        if (briefModal.open) {
          setBriefModal((prev) => ({ ...prev, open: false }));
          return;
        }
        if (inspectedHost) {
          setInspectedHost(null);
        }
        return;
      }

      if (commandOpen || briefModal.open) return;

      if (key === 't') {
        event.preventDefault();
        toggleTheme();
        return;
      }

      if (key === 'e' && scanResultsList.length > 0) {
        event.preventDefault();
        handleExportCsv();
        return;
      }

      if (route.path === '/' || route.path === '/csv-tech-stack-checker/') {
        if (event.key === '1') {
          setViewMode('table');
        } else if (event.key === '2') {
          setViewMode('heatmap');
        } else if (event.key === '3') {
          setViewMode('compare');
        } else if (event.key === '4') {
          setViewMode('diff');
        } else if (event.key === '5') {
          setViewMode('watchlist');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    briefModal.open,
    commandOpen,
    handleExportCsv,
    inspectedHost,
    route.path,
    scanResultsList.length,
    toggleTheme,
  ]);

  const hasResults = scanResultsList.length > 0;
  const compareFocusTab =
    route.path === '/wappalyzer-alternative/'
      ? 'wappalyzer'
      : route.path === '/vs-runsonwhat/'
        ? 'runsonwhat'
        : route.path === '/compare/'
          ? 'overview'
          : null;

  return (
    <div className="bts-shell">
      <a href="#main-content" className="bts-skip-link">
        Skip to main content
      </a>

      {isHome && <LocaleHint lang="en" />}
      <TopBar
        currentPath={route.path}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        audioEnabled={audioEnabled}
        onToggleAudio={toggleAudio}
        onRunQuickScan={handleRunQuickScan}
        onOpenCommandPalette={() => setCommandOpen(true)}
        isScanning={busy}
        resolverLabel={route.path === '/dns-stack-decoder/' ? 'DNS over HTTPS' : resolverTelemetry.label}
        resolverStatus={route.path === '/dns-stack-decoder/' ? 'neutral' : resolverTelemetry.status}
      />

      <main id="main-content" className="bts-main">
        {(route.path === '/' || route.path === '/csv-tech-stack-checker/' || route.path === '/pricing/') &&
          (billing.grants.includes('csv') || billing.returning || debit || claimNote || billing.receiptStatus === 'unknown' ||
            billing.receiptStatus === 'refunded' || billing.phase === 'failed') && (
          <aside className="bts-pack-balance bts-container-wide" role="status" aria-label="CSV Pack balance">
            <div>
              <strong>{billing.returning ? 'Waiting for payment confirmation. Please avoid paying again.'
                : billing.receiptStatus === 'unknown' ? 'Use the original browser to confirm this purchase.'
                : billing.receiptStatus === 'refunded' ? 'This CSV Pack was refunded.'
                : billing.phase === 'failed' ? 'Unable to refresh your CSV Pack balance.'
                : billing.grants.includes('csv') ? 'CSV Pack · ' + billing.credits + ' batch credit' + (billing.credits === 1 ? '' : 's') + ' remaining'
                : 'CSV Pack recovery'}</strong>
              {billing.grants.includes('csv') && <p>
                {billing.credits > 0 ? 'Up to 250 unique domains per paid batch. The first 10 are free. You choose before each paid run.'
                  : 'Your free 10-domain batches are still available.'}
              </p>}
              {creditNote && <p>{creditNote}</p>}
              {claimNote && <p>{claimNote}</p>}
              {backupResult && (
                <p>
                  {backupResult.message}{' '}
                  {backupResult.code && <code className="bts-mono">{backupResult.code}</code>}
                </p>
              )}
              {backupOpen && billing.grants.includes('csv') && !billing.account && billing.credits > 0 && (
                <form onSubmit={handleSendBackup} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px', alignItems: 'center' }}>
                  <input
                    type="email"
                    className="bts-input"
                    value={backupEmail}
                    onChange={(e) => setBackupEmail(e.target.value)}
                    placeholder="you@company.com"
                    aria-label="Backup email for recovery link"
                    style={{ width: '220px', maxWidth: '100%' }}
                  />
                  <button type="submit" className="bts-btn bts-btn-primary bts-btn-sm" disabled={backupBusy || !backupEmail.trim()}>
                    {backupBusy ? 'Sending…' : 'Send link'}
                  </button>
                </form>
              )}
            </div>
            {debit && <button type="button" className="bts-btn bts-btn-secondary" onClick={() => void settle(debit)}>Retry confirmation</button>}
            {(billing.returning || billing.phase === 'failed' || billing.receiptStatus === 'unknown') && <>
              <button type="button" className="bts-btn bts-btn-secondary" onClick={refreshBilling}>Check again</button>
              <a href="mailto:hello@bulktechstack.com">Receipt help</a>
            </>}
            {billing.grants.includes('csv') && !billing.account && billing.credits > 0 && (
              <button type="button" className="bts-btn bts-btn-secondary" onClick={() => setBackupOpen((v) => !v)}>
                {backupOpen ? 'Hide backup' : 'Save backup recovery link'}
              </button>
            )}
            {billing.grants.includes('csv') && route.path !== '/csv-tech-stack-checker/' && (
              <button type="button" className="bts-btn bts-btn-secondary" onClick={() => navigate('/csv-tech-stack-checker/')}>Open CSV Studio</button>)}
            {billing.grants.includes('csv') && !billing.credits && route.path !== '/pricing/' &&
              <button type="button" className="bts-btn bts-btn-secondary" onClick={() => navigate('/pricing/')}>View packs</button>}
          </aside>
        )}
        {route.path === '/' && (
          <>
            {/* Act I — Full-Bleed Observatory Cockpit (340px Command Rail | 1fr Signal Topology Stage) */}
            <section className="obs-cockpit" aria-label="DNS Signal Observatory Cockpit">
              <InputDock
                domainsText={domainsText}
                onDomainsTextChange={handleDomainsTextChange}
                sheet={sheet}
                onFileUpload={handleFileUpload}
                onClearFile={handleClearFile}
                selectedColumn={selectedColumn}
                onSelectColumn={handleSelectColumn}
                onLoadPreset={handleLoadPreset}
                onLoadIndustryDemo={(id) => void handleLoadIndustryDemo(id, false)}
                onLoadSample120={handleLoadSample120}
                isSample120={isSample120}
                activeIndustryDemoId={activeIndustryDemoId}
                loadingIndustryDemoId={loadingIndustryDemoId}
                industryDemoError={industryDemoError}
                onDownloadActiveCsv={() => handleExportCsv()}
                onJumpToResults={() => scrollToId('workbench')}
                onSample={handleSample}
                onViewPack={() => navigate('/pricing/#csv-pack', 'limit')}
                onRunScan={handleRunScan}
                onStopScan={handleStopScan}
                onQuickProbe={handleQuickProbe}
                onProbeDomain={handleQuickProbe}
                onOpenCommandPalette={() => setCommandOpen(true)}
                onDownloadSampleCsv={handleDownloadSampleCsv}
                activePresetId={activePresetId}
                busy={busy}
                progress={progress}
                error={error}
                notice={notice}
                csvMode={false}
                showHeroCopy={true}
                hasResults={hasResults}
                onReset={handleReset}
                deepSubdomains={deepSubdomains}
                onToggleDeepSubdomains={toggleDeepSubdomains}
                onCopyShareUrl={handleCopyShareUrl}
                shareUrlCopied={shareUrlCopied}
                results={results}
                inspectedHost={inspectedHost}
              />

              <SignalTopologyCanvas
                results={scanResultsList}
                theme={theme}
                isScanning={busy}
                isSnapshot={isSnapshot}
                snapshotDateLabel={snapshotDateLabel}
                traces={traces}
                activeHost={inspectedHost}
                selectedCategory={activeCategory}
                onCategoryChange={setActiveCategory}
                onInspectHost={(host) => handleInspectHost(host, 'ALL', true)}
                onCompareHosts={handleCompareHosts}
                onLiveRescan={handleLiveRescan}
                onOpenCommandPalette={() => setCommandOpen(true)}
                lensMode={lensMode}
                onLensModeChange={setLensMode}
                activePlaybook={activePlaybook}
                icpMatchedVendorIds={icpMatchedVendorIds}
              >
                <PacketWaterfall
                  traces={traces}
                  results={scanResultsList}
                  isScanning={busy}
                  isSnapshot={isSnapshot}
                  onStopScan={handleStopScan}
                  onRetryFailed={handleRetryFailed}
                  onSelectPacket={(host, recordType) => handleInspectHost(host, recordType, true)}
                />
              </SignalTopologyCanvas>
            </section>

            {/* Act II — Continuous RevOps Workbench & Docked Forensic Inspector */}
            <section id="workbench" aria-label="RevOps Intelligence Workbench">
              <Suspense fallback={<div className="wb-root" style={{ minHeight: '640px' }} aria-busy="true" />}>
              <IntelligenceWorkbench
                key={sampleVersion}
                isSample={isSample}
                isSample120={isSample120}
                rows={activeSheet.rows}
                results={results}
                sheet={activeSheet}
                isSnapshot={isSnapshot}
                isScanning={busy}
                deferredHosts={deferredHosts}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                inspectedHost={inspectedHost}
                inspectedRecordType={inspectedRecordType}
                onInspectHost={(host, recordType) => handleInspectHost(host, recordType, false)}
                comparePair={comparePair}
                onComparePairChange={setComparePair}
                onOpenBrief={handleOpenBrief}
                onExportCsv={handleExportCsv}
                onViewPack={() => navigate('/pricing/#csv-pack', 'limit')}
                onViewPackFromBridge={() => navigate('/pricing/#csv-pack', 'skip')}
                onPreviewSample120={handleLoadSample120}
                onNavigate={navigate}
                onRetryFailed={handleRetryFailed}
                onScanNextSlice={handleScanNextSlice}
                onLiveRescan={handleLiveRescan}
                onRunSample={() => handleLoadPreset('ai-giants')}
                snapshots={snapshots}
                activeSnapshotDiff={activeSnapshotDiff}
                onLoadSnapshot={handleLoadSnapshot}
                onRescanAndDiffSnapshot={handleRescanAndDiffSnapshot}
                onClearSnapshotDiff={() => setActiveSnapshotDiff(null)}
                activeCategory={activeCategory}
                onCategoryChange={setActiveCategory}
                theme={theme}
                activePlaybook={activePlaybook}
                onActivePlaybookChange={setActivePlaybook}
                watchlistState={watchlistState}
                onToggleWatchHost={handleToggleWatchHost}
                onPinHostsBatch={handlePinWatchHostsBatch}
                onRemoveWatchedHost={handleRemoveWatchedHost}
                onResweepWatchlist={handleResweepWatchlist}
                onAcknowledgeDrift={handleAcknowledgeDrift}
                onProbeSubdomains={handleProbeSubdomains}
                onCopyShareUrl={handleCopyShareUrl}
                shareUrlCopied={shareUrlCopied}
                deepSubdomains={deepSubdomains}
              />
              </Suspense>
            </section>

            {/* First-party CSV Summary Email Capture */}
            <EmailReportCard sourcePath="/" results={results} isSnapshot={isSnapshot} />

            {/* Act III — 134+2 Specimen Directory Atlas (#signals) */}
            <Suspense
              fallback={
                <section id="signals" className="atlas-root" aria-busy="true">
                  <RouteFallback />
                </section>
              }
            >
              <SpecimenAtlas
                onProbeDomain={handleQuickProbe}
                selectedVendorName={selectedAtlasVendor}
                onSelectVendor={setSelectedAtlasVendor}
              />
            </Suspense>
          </>
        )}

        {route.path === '/dns-stack-decoder/' && (
          <Suspense fallback={<p role="status">Loading DNS stack decoder…</p>}>
            <DnsDecoderPage copy={copyTextSafe} />
          </Suspense>
        )}
        {route.path === '/csv-tech-stack-checker/' && (
          <Suspense fallback={<div className="bts-container bts-section" style={{ minHeight: '100dvh' }} aria-busy="true" />}>
            <CsvStudioPage
              sampleVersion={sampleVersion}
              isSample={isSample}
              domainsText={domainsText}
              onDomainsTextChange={handleDomainsTextChange}
              sheet={sheet}
              activeSheet={activeSheet}
              results={results}
              isSnapshot={isSnapshot}
              activePresetId={activePresetId}
              activeIndustryDemoId={activeIndustryDemoId}
              loadingIndustryDemoId={loadingIndustryDemoId}
              industryDemoError={industryDemoError}
              onLoadIndustryDemo={(id) => void handleLoadIndustryDemo(id, true)}
              onLoadSample120={handleLoadSample120}
              onJumpToResults={() => scrollToId('workbench')}
              onFileUpload={handleFileUpload}
              onClearFile={handleClearFile}
              selectedColumn={selectedColumn}
              onSelectColumn={handleSelectColumn}
              onLoadPreset={handleLoadPreset}
              onSample={handleSample}
              onViewPack={() => navigate('/pricing/#csv-pack', 'limit')}
              onViewPackFromBridge={() => navigate('/pricing/#csv-pack', 'skip')}
              onNavigate={navigate}
              onRunScan={handleRunScan}
              onStopScan={handleStopScan}
              onQuickProbe={handleQuickProbe}
              onOpenCommandPalette={() => setCommandOpen(true)}
              onDownloadSampleCsv={handleDownloadSampleCsv}
              onLoadCrmSampleLive={handleLoadCrmSampleLive}
              onOpenBrief={handleOpenBrief}
              onExportCsv={handleExportCsv}
              onReset={handleReset}
              onRetryFailed={handleRetryFailed}
              onScanNextSlice={handleScanNextSlice}
              onLiveRescan={handleLiveRescan}
              deferredHosts={deferredHosts}
              inspectedHost={inspectedHost}
              inspectedRecordType={inspectedRecordType}
              onInspectHost={(host, recordType) => handleInspectHost(host, recordType, false)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              comparePair={comparePair}
              onComparePairChange={setComparePair}
              snapshots={snapshots}
              activeSnapshotDiff={activeSnapshotDiff}
              onLoadSnapshot={handleLoadSnapshot}
              onRescanAndDiffSnapshot={handleRescanAndDiffSnapshot}
              onClearSnapshotDiff={() => setActiveSnapshotDiff(null)}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              theme={theme}
              busy={busy}
              progress={progress}
              error={error}
              notice={notice}
              deepSubdomains={deepSubdomains}
              onToggleDeepSubdomains={toggleDeepSubdomains}
              onCopyShareUrl={handleCopyShareUrl}
              shareUrlCopied={shareUrlCopied}
              activePlaybook={activePlaybook}
              onActivePlaybookChange={setActivePlaybook}
              watchlistState={watchlistState}
              onToggleWatchHost={handleToggleWatchHost}
              onPinHostsBatch={handlePinWatchHostsBatch}
              onRemoveWatchedHost={handleRemoveWatchedHost}
              onResweepWatchlist={handleResweepWatchlist}
              onAcknowledgeDrift={handleAcknowledgeDrift}
              onProbeSubdomains={handleProbeSubdomains}
            />
          </Suspense>
        )}

        {route.path === '/vs-builtwith/' && (
          <Suspense fallback={<RouteFallback />}>
            <BuiltWithPage onNavigate={navigate} />
          </Suspense>
        )}

        {route.path === '/builtwith-vs-wappalyzer/' && (
          <Suspense fallback={<RouteFallback />}>
            <BuiltWithVsWappalyzerPage onNavigate={navigate} />
          </Suspense>
        )}

        {route.path === '/mxtoolbox-alternative/' && (
          <Suspense fallback={<RouteFallback />}>
            <MxToolboxAlternativePage onNavigate={navigate} />
          </Suspense>
        )}

        {route.path === '/csv-batch-capacity-planner/' && (
          <Suspense fallback={<div className="bts-container bts-section" style={{ minHeight: '100dvh' }} aria-busy="true" />}>
            <CsvBatchPlannerPage onNavigate={navigate} />
          </Suspense>
        )}

        {compareFocusTab && (
          <Suspense fallback={<RouteFallback />}>
            <CompareArenaPage
              focusTab={compareFocusTab}
              onNavigate={navigate}
              onProbeDomain={handleQuickProbe}
              onLaunchXRayBatch={handleLaunchXRayBatch}
            />
          </Suspense>
        )}

        {route.path === '/pricing/' && (
          <Suspense fallback={<div className="bts-container bts-section" style={{ minHeight: '100dvh' }} aria-busy="true" />}>
            <PricingPage
              onNavigate={navigate}
              onLoadSampleCsv={handleLoadCrmSampleLive}
              onLaunchIndustryDemo={(id) => {
                void handleLoadIndustryDemo(id, false, { navigateTo: '/' });
              }}
            />
          </Suspense>
        )}

        {route.path === '/about/' && (
          <Suspense fallback={<RouteFallback />}>
            <MethodologyPage onNavigate={navigate} />
          </Suspense>
        )}

        {route.path === '/contact/' && (
          <Suspense fallback={<RouteFallback />}>
            <SupportPage onNavigate={navigate} initialTopic={getTopicFromSearch(route.search)} />
          </Suspense>
        )}

        {route.path === '/privacy/' && (
          <Suspense fallback={<RouteFallback />}>
            <LegalPage kind="privacy" onNavigate={navigate} />
          </Suspense>
        )}
        {route.path === '/terms/' && (
          <Suspense fallback={<RouteFallback />}>
            <LegalPage kind="terms" onNavigate={navigate} />
          </Suspense>
        )}
        {route.path === '/refunds/' && (
          <Suspense fallback={<RouteFallback />}>
            <LegalPage kind="refunds" onNavigate={navigate} />
          </Suspense>
        )}
        {route.path === '/cookies/' && (
          <Suspense fallback={<RouteFallback />}>
            <LegalPage kind="cookies" onNavigate={navigate} />
          </Suspense>
        )}

        {route.path === '/404' && (
          <section className="bts-notfound" aria-label="Page not found">
            <span className="bts-badge bts-badge-neutral bts-mono">404 · Route not found</span>
            <h1 className="bts-page-title">This observatory route does not exist.</h1>
            <p className="bts-page-lead" style={{ marginTop: 0 }}>
              Return to the DNS Signal Observatory to inspect live public DNS records or open CSV
              Studio.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
              <button
                type="button"
                className="bts-btn bts-btn-primary"
                onClick={() => navigate('/')}
              >
                Open Observatory
              </button>
              <button
                type="button"
                className="bts-btn bts-btn-secondary"
                onClick={() => navigate('/csv-tech-stack-checker/')}
              >
                Open CSV Studio
              </button>
            </div>
          </section>
        )}
        <ToolDirectory path={route.path} />
      </main>

      <Footer onNavigate={navigate}>{isHome && <LanguageMenu lang="en" />}</Footer>

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            results={scanResultsList}
            theme={theme}
            audioEnabled={audioEnabled}
            activeViewMode={viewMode}
            activeHost={inspectedHost}
            activePlaybook={activePlaybook}
            activePlaybookId={activePlaybook?.id ?? null}
            onSelectPlaybook={handleSelectPlaybookById}
            deepSubdomains={deepSubdomains}
            onToggleDeepSubdomains={toggleDeepSubdomains}
            onCopyShareUrl={handleCopyShareUrl}
            onCopyClayJson={handleCopyClayJson}
            onCopyLlmPrompt={handleCopyLlmPrompt}
            watchlistCount={watchlistState.entries.length}
            onProbeDomain={handleQuickProbe}
            onSelectAccount={(host) => handleInspectHost(host, 'ALL', true)}
            onSelectVendor={handleSelectVendorFromPalette}
            onSelectViewMode={(mode) => {
              setViewMode(mode);
              if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') {
                navigate('/');
              }
              window.requestAnimationFrame(() => scrollToId('workbench'));
            }}
            onToggleTheme={toggleTheme}
            onToggleAudio={toggleAudio}
            onExportCsv={() => handleExportCsv()}
            onOpenBriefModal={() => handleOpenBrief()}
            onLiveRescan={handleLiveRescan}
            onNavigate={navigate}
          />
        </Suspense>
      )}

      {briefModal.open && (
        <Suspense fallback={null}>
          <BriefExportModal
            open={briefModal.open}
            isSample={isSample}
            result={briefModal.target}
            results={scanResultsList}
            comparison={briefModal.comparison}
            initialMode={briefModal.initialMode}
            initialTheme={theme}
            playbook={activePlaybook}
            onClose={() =>
              setBriefModal({ open: false, target: null, comparison: null, initialMode: 'account' })
            }
          />
        </Suspense>
      )}
    </div>
  );
}
