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
import { TopBar } from './components/TopBar';
import { InputDock } from './components/InputDock';
import { SignalTopologyCanvas } from './components/SignalTopologyCanvas';
import { PacketWaterfall } from './components/PacketWaterfall';
import {
  IntelligenceWorkbench,
  type ActiveSnapshotDiffState,
} from './components/IntelligenceWorkbench';
import { Footer } from './components/Footer';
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
import { inspectBatchHosts, normalizeDomain } from './engine/domainSignals';
import { getPresetById } from './engine/presets';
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
import type {
  BatchProgress,
  BatchRow,
  Category,
  DnsRecordType,
  DohPacketTrace,
  DomainScanResult,
  ParsedSheet,
  PresetBatch,
  SavedSnapshot,
  StackComparison,
  ThemeMode,
  ViewMode,
} from './engine/types';

const CsvStudioPage = lazy(() =>
  import('./pages/CsvStudioPage').then((m) => ({ default: m.CsvStudioPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage }))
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

type CanonicalPath =
  | '/'
  | '/csv-tech-stack-checker/'
  | '/pricing/'
  | '/about/'
  | '/contact/'
  | '/privacy/'
  | '/terms/'
  | '/refunds/'
  | '/cookies/'
  | '/404';

const FREE_BATCH_LIMIT = 10;

const PAGE_TITLES: Record<CanonicalPath, string> = {
  '/': 'BulkTechStack — DNS Signal Observatory',
  '/csv-tech-stack-checker/': 'CSV Tech Stack Studio — BulkTechStack',
  '/pricing/': 'Pricing — BulkTechStack',
  '/about/': 'Methodology & Signal Integrity — BulkTechStack',
  '/contact/': 'Contact — BulkTechStack',
  '/privacy/': 'Privacy Policy — BulkTechStack',
  '/terms/': 'Terms of Service — BulkTechStack',
  '/refunds/': 'Refund Policy — BulkTechStack',
  '/cookies/': 'Cookie Notice — BulkTechStack',
  '/404': 'Page Not Found — BulkTechStack',
};

function getScrollBehavior(): ScrollBehavior {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'auto';
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function scrollToId(elementId: string) {
  const el = document.getElementById(elementId);
  if (el) {
    el.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
  }
}

function normalizeRoutePath(rawPath: string): { path: CanonicalPath; hash: string; search: string } {
  const hashIdx = rawPath.indexOf('#');
  const withoutHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const hash = hashIdx >= 0 ? rawPath.slice(hashIdx) : '';

  const qIdx = withoutHash.indexOf('?');
  const pathPart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const search = qIdx >= 0 ? withoutHash.slice(qIdx) : '';

  const clean = pathPart.toLowerCase().replace(/\/+$/, '') || '/';

  if (clean === '/') {
    return { path: '/', hash, search };
  }
  if (clean === '/csv-tech-stack-checker' || clean === '/csv-studio') {
    return { path: '/csv-tech-stack-checker/', hash, search };
  }
  if (clean === '/pricing') {
    return { path: '/pricing/', hash, search };
  }
  if (clean === '/about' || clean === '/methodology') {
    return { path: '/about/', hash, search };
  }
  if (clean === '/contact' || clean === '/support') {
    return { path: '/contact/', hash, search };
  }
  if (clean === '/privacy' || clean === '/security') {
    return { path: '/privacy/', hash, search };
  }
  if (clean === '/terms') {
    return { path: '/terms/', hash, search };
  }
  if (clean === '/refunds' || clean === '/refund') {
    return { path: '/refunds/', hash, search };
  }
  if (clean === '/cookies') {
    return { path: '/cookies/', hash, search };
  }
  if (clean === '/vendors') {
    return { path: '/', hash: '#signals', search };
  }
  return { path: '/404', hash, search };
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

function RouteFallback() {
  return (
    <div className="bts-container-wide" style={{ paddingBlock: '36px' }} aria-busy="true">
      <div className="bts-skeleton" style={{ height: '160px', width: '100%' }} />
    </div>
  );
}

export default function App() {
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

  const [results, setResults] = useState<Record<string, DomainScanResult>>(() => ({
    ...VERIFIED_SNAPSHOT_RESULTS,
  }));
  const [traces, setTraces] = useState<DohPacketTrace[]>(() =>
    flattenResultTraces(VERIFIED_SNAPSHOT_RESULTS)
  );
  const [isSnapshot, setIsSnapshot] = useState<boolean>(true);
  const [snapshotDateLabel, setSnapshotDateLabel] = useState<string>(
    VERIFIED_SNAPSHOT_CAPTURED_UTC
  );
  const [deferredHosts, setDeferredHosts] = useState<string[]>([]);

  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Synchronized Workbench / Observatory / Atlas / Palette UI state
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [inspectedHost, setInspectedHost] = useState<string | null>(null);
  const [inspectedRecordType, setInspectedRecordType] = useState<DnsRecordType | 'ALL'>('ALL');
  const [comparePair, setComparePair] = useState<[string, string] | null>(null);
  const [activeCategory, setActiveCategory] = useState<Category | 'all'>('all');
  const [selectedAtlasVendor, setSelectedAtlasVendor] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);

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

  // Scan cancellation + RAF-coalesced streaming refs
  const abortRef = useRef<AbortController | null>(null);
  const rafFlushRef = useRef<number | null>(null);
  const pendingResultsRef = useRef<Record<string, DomainScanResult>>({ ...VERIFIED_SNAPSHOT_RESULTS });
  const pendingTracesMapRef = useRef<Map<string, DohPacketTrace>>(new Map());
  const pendingProgressRef = useRef<BatchProgress | null>(null);

  // Sync theme to document root + meta theme-color + localStorage
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme === 'daylight' ? 'light' : 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'daylight' ? '#EFEFED' : '#090A0C');
    }
    try {
      window.localStorage.setItem('bts_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Sync document title on route change
  useEffect(() => {
    document.title = PAGE_TITLES[route.path] ?? PAGE_TITLES['/'];
  }, [route.path]);

  // Cleanup any in-flight scan or RAF flush on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (rafFlushRef.current !== null) {
        window.cancelAnimationFrame(rafFlushRef.current);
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

  const navigate = useCallback((rawPath: string) => {
    const next = normalizeRoutePath(rawPath);
    const fullUrl = `${next.path === '/404' ? rawPath : next.path}${next.search}${next.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (fullUrl !== currentUrl) {
      window.history.pushState({}, '', fullUrl);
    }
    setRoute(next);

    if (next.hash) {
      const targetId = next.hash.slice(1);
      window.setTimeout(() => scrollToId(targetId), 60);
    } else {
      window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    }
  }, []);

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

  // Active sheet passed into IntelligenceWorkbench & CSV Studio
  const activeSheet = useMemo<ParsedSheet>(() => {
    if (sheet && !sheet.error) return sheet;
    if (isSnapshot && domainsText.trim() === VERIFIED_SNAPSHOT_HOSTS.join('\n')) {
      return VERIFIED_SNAPSHOT_SHEET;
    }
    if (domainsText.trim()) return parseDomainListText(domainsText, 'manual-list');
    return emptySheet();
  }, [sheet, isSnapshot, domainsText]);

  const scanResultsList = useMemo<DomainScanResult[]>(() => Object.values(results), [results]);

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
        sourceName: string;
        snapshotLabel?: string;
        diffBaseline?: SavedSnapshot | null;
        remainingDeferred?: string[];
        customNotice?: string | null;
      }
    ) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (hostsToRun.length === 0) {
        setError('Enter at least one valid domain such as stripe.com.');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      setBusy(true);
      setError(null);
      setProgress(null);
      setIsSnapshot(false);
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

      try {
        await inspectBatchHosts(hostsToRun, {
          concurrency: 3,
          staggerMs: 50,
          signal: controller.signal,
          forceRefresh: options.forceRefresh ?? false,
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
          playCompleteChime();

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
          setError('Unable to reach public DoH resolvers. Retry in a moment.');
        }
      } finally {
        if (abortRef.current === controller) {
          setBusy(false);
          abortRef.current = null;
        }
      }
    },
    [flushStreamImmediately, results, scheduleStreamFlush, traces]
  );

  const executeScanForSheet = useCallback(
    async (targetSheet: ParsedSheet, forceRefresh = false) => {
      if (targetSheet.uniqueHosts.length === 0) {
        setError('Enter at least one valid domain such as stripe.com.');
        return;
      }

      const hostsToRun = targetSheet.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
      const remaining = targetSheet.uniqueHosts.slice(FREE_BATCH_LIMIT);

      let statusNote: string | null = null;
      if (remaining.length > 0) {
        statusNote = `Free browser mode resolves ${FREE_BATCH_LIMIT} unique hosts per slice. Resolving 1–${hostsToRun.length} of ${targetSheet.uniqueHosts.length}; ${remaining.length} deferred for Scan Next ${Math.min(FREE_BATCH_LIMIT, remaining.length)}.`;
      } else if (targetSheet.duplicateRows > 0) {
        statusNote = `Deduplicated ${targetSheet.duplicateRows} repeated row${targetSheet.duplicateRows === 1 ? '' : 's'} into ${hostsToRun.length} live DoH lookup${hostsToRun.length === 1 ? '' : 's'}.`;
      }

      await runLiveHosts(hostsToRun, {
        mergeWithExisting: false,
        forceRefresh,
        sourceName: targetSheet.sourceName,
        remainingDeferred: remaining,
        customNotice: statusNote,
      });
    },
    [runLiveHosts]
  );

  const handleStopScan = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    flushStreamImmediately();
    setBusy(false);
    setNotice('Scan stopped. Resolved hosts remain inspectable below.');
  }, [flushStreamImmediately]);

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
    void executeScanForSheet(targetSheet, true);
  }, [activeSheet, executeScanForSheet]);

  const handleRetryFailed = useCallback(
    (failedHosts: string[]) => {
      const uniqueFailed = Array.from(new Set(failedHosts.filter(Boolean)));
      if (uniqueFailed.length === 0) return;
      void runLiveHosts(uniqueFailed, {
        mergeWithExisting: true,
        forceRefresh: true,
        sourceName: activeSheet.sourceName || 'retry-batch',
        customNotice: `Retrying ${uniqueFailed.length} failed host${uniqueFailed.length === 1 ? '' : 's'} via hedged DoH...`,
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
      setCsvRawText(null);
      setSheet(null);
      setSelectedColumn('Domain');
      setActivePresetId(null);
      setDomainsText(clean);
      setInspectedHost(clean);
      setInspectedRecordType('ALL');
      const parsed = parseDomainListText(clean, 'single-probe');
      if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') {
        navigate('/');
      }
      void executeScanForSheet(parsed, true);
    },
    [executeScanForSheet, navigate, route.path]
  );

  const handleDomainsTextChange = useCallback(
    (value: string) => {
      setDomainsText(value);
      setError(null);
      setActivePresetId(null);
      if (sheet) {
        setSheet(null);
        setCsvRawText(null);
      }
    },
    [sheet]
  );

  const handleFileUpload = useCallback(async (file: File) => {
    setError(null);
    setNotice(null);
    const parsed = await parseUploadedFile(file);
    if (parsed.error) {
      setError(parsed.error);
      setSheet(null);
      setCsvRawText(null);
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (hasBinaryOrPdfSignature(bytes)) {
        setError(UNSUPPORTED_FILE_ERROR);
        setSheet(null);
        setCsvRawText(null);
        return;
      }
      const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      setCsvRawText(text);
    } catch {
      setCsvRawText(null);
    }

    setSheet(parsed);
    setSelectedColumn(parsed.domainColumn);
    setActivePresetId(null);
    setDomainsText(parsed.uniqueHosts.join('\n'));
    setResults({});
    setTraces([]);
    setIsSnapshot(false);
    setDeferredHosts(parsed.uniqueHosts.slice(FREE_BATCH_LIMIT));
    setActiveSnapshotDiff(null);
    setInspectedHost(null);
    setNotice(
      `Loaded ${parsed.sourceName}: ${parsed.totalRows} row${parsed.totalRows === 1 ? '' : 's'} (${parsed.uniqueHosts.length} unique host${parsed.uniqueHosts.length === 1 ? '' : 's'}).`
    );
  }, []);

  const handleClearFile = useCallback(() => {
    setSheet(null);
    setCsvRawText(null);
    setSelectedColumn('Domain');
    setError(null);
    setNotice(null);
    setDeferredHosts([]);
  }, []);

  const handleSelectColumn = useCallback(
    (column: string) => {
      setSelectedColumn(column);
      if (csvRawText && sheet) {
        const reparsed = parseCsvText(csvRawText, sheet.sourceName, column);
        if (!reparsed.error) {
          setSheet(reparsed);
          setDomainsText(reparsed.uniqueHosts.join('\n'));
          setResults({});
          setTraces([]);
          setIsSnapshot(false);
          setDeferredHosts(reparsed.uniqueHosts.slice(FREE_BATCH_LIMIT));
          setNotice(
            `Mapped domain column to "${column}" (${reparsed.uniqueHosts.length} unique host${reparsed.uniqueHosts.length === 1 ? '' : 's'}).`
          );
        }
      }
    },
    [csvRawText, sheet]
  );

  const handleLoadPreset = useCallback(
    (presetId: PresetBatch['id']) => {
      const preset = getPresetById(presetId);
      setError(null);
      setProgress(null);
      setActivePresetId(presetId);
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
    [executeScanForSheet]
  );

  const handleRunQuickScan = useCallback(() => {
    if (route.path !== '/' && route.path !== '/csv-tech-stack-checker/') {
      navigate('/');
    }
    handleLoadPreset('ai-giants');
  }, [handleLoadPreset, navigate, route.path]);

  const handleLoadCrmSampleLive = useCallback(() => {
    handleLoadPreset('crm-dup-test');
    if (route.path !== '/csv-tech-stack-checker/') {
      navigate('/csv-tech-stack-checker/');
    }
  }, [handleLoadPreset, navigate, route.path]);

  const handleDownloadSampleCsv = useCallback(() => {
    triggerCsvDownload(`\uFEFF${sampleAccountsCsv()}`, 'accounts-sample.csv');
    setNotice('Downloaded 4-row sample CSV (accounts-sample.csv).');
  }, []);

  const handleReset = useCallback(() => {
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
    setResults({});
    setTraces([]);
    setIsSnapshot(false);
    setDeferredHosts([]);
    setInspectedHost(null);
    setComparePair(null);
    setActiveSnapshotDiff(null);
    setError(null);
    setNotice(null);
  }, []);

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
    },
    [activeSheet, results]
  );

  const handleInspectHost = useCallback(
    (host: string | null, recordType: DnsRecordType | 'ALL' = 'ALL', shouldScroll = false) => {
      setInspectedHost(host);
      setInspectedRecordType(recordType);
      if (host && shouldScroll) {
        window.requestAnimationFrame(() => scrollToId('workbench'));
      }
    },
    []
  );

  const handleCompareHosts = useCallback((hostA: string, hostB: string) => {
    setComparePair([hostA, hostB]);
    setViewMode('compare');
    setInspectedHost(null);
    window.requestAnimationFrame(() => scrollToId('workbench'));
  }, []);

  const handleLoadSnapshot = useCallback((snapshot: SavedSnapshot) => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setBusy(false);
    setSheet(null);
    setCsvRawText(null);
    setActivePresetId(null);
    setDomainsText(snapshot.hosts.join('\n'));
    setResults({ ...snapshot.results });
    setTraces(flattenResultTraces(snapshot.results));
    setIsSnapshot(true);
    setSnapshotDateLabel(snapshot.savedDateLabel);
    setDeferredHosts([]);
    setActiveSnapshotDiff(null);
    setInspectedHost(null);
    setNotice(`Loaded saved snapshot "${snapshot.label}" (${snapshot.savedDateLabel}).`);
  }, []);

  const handleRescanAndDiffSnapshot = useCallback(
    (snapshot: SavedSnapshot) => {
      const hostsToRun = snapshot.hosts.slice(0, FREE_BATCH_LIMIT);
      setSheet(null);
      setCsvRawText(null);
      setActivePresetId(null);
      setDomainsText(snapshot.hosts.join('\n'));
      setInspectedHost(null);
      void runLiveHosts(hostsToRun, {
        mergeWithExisting: false,
        forceRefresh: true,
        sourceName: snapshot.sourceName || 'snapshot-rescan',
        snapshotLabel: `${snapshot.label} (Live Re-Scan)`,
        diffBaseline: snapshot,
        remainingDeferred: snapshot.hosts.slice(FREE_BATCH_LIMIT),
        customNotice: `Re-scanning ${hostsToRun.length} host${hostsToRun.length === 1 ? '' : 's'} to diff against "${snapshot.label}"...`,
      });
    },
    [runLiveHosts]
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

  // Global keyboard shortcuts: ⌘K / Ctrl+K, 1–4 workbench modes, T theme, E export CSV, Esc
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

  return (
    <div className="bts-shell">
      <a href="#main-content" className="bts-skip-link">
        Skip to main content
      </a>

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
        resolverLabel={resolverTelemetry.label}
        resolverStatus={resolverTelemetry.status}
      />

      <main id="main-content" className="bts-main">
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
              <IntelligenceWorkbench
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
              />
            </section>

            {/* Act III — 68+2 Specimen Directory Atlas (#signals) */}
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

        {route.path === '/csv-tech-stack-checker/' && (
          <Suspense fallback={<RouteFallback />}>
            <CsvStudioPage
              domainsText={domainsText}
              onDomainsTextChange={handleDomainsTextChange}
              sheet={sheet}
              activeSheet={activeSheet}
              results={results}
              isSnapshot={isSnapshot}
              activePresetId={activePresetId}
              onFileUpload={handleFileUpload}
              onClearFile={handleClearFile}
              selectedColumn={selectedColumn}
              onSelectColumn={handleSelectColumn}
              onLoadPreset={handleLoadPreset}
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
            />
          </Suspense>
        )}

        {route.path === '/pricing/' && (
          <Suspense fallback={<RouteFallback />}>
            <PricingPage onNavigate={navigate} onLoadSampleCsv={handleLoadCrmSampleLive} />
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
      </main>

      <Footer onNavigate={navigate} />

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={commandOpen}
            onClose={() => setCommandOpen(false)}
            results={scanResultsList}
            theme={theme}
            audioEnabled={audioEnabled}
            activeViewMode={viewMode}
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
            result={briefModal.target}
            results={scanResultsList}
            comparison={briefModal.comparison}
            initialMode={briefModal.initialMode}
            initialTheme={theme}
            onClose={() =>
              setBriefModal({ open: false, target: null, comparison: null, initialMode: 'account' })
            }
          />
        </Suspense>
      )}
    </div>
  );
}
