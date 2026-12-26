import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SignalFieldCanvas } from './components/SignalFieldCanvas';
import { StackConstellation } from './components/StackConstellation';
import { TopBar } from './components/TopBar';
import { InputDock } from './components/InputDock';
import { BriefExportModal } from './components/BriefExportModal';
import { IntelligenceWorkbench } from './components/IntelligenceWorkbench';
import { StorySections } from './components/StorySections';
import { Footer } from './components/Footer';
import { CsvStudioPage } from './pages/CsvStudioPage';
import { PricingPage } from './pages/PricingPage';
import { MethodologyPage } from './pages/MethodologyPage';
import { SupportPage } from './pages/SupportPage';
import { LegalPage } from './pages/LegalPages';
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
import { inspectBatchHosts } from './engine/domainSignals';
import { getPresetById } from './engine/presets';
import {
  isAudioTelemetryEnabled,
  playCompleteChime,
  playLockTick,
  playScanPing,
  setAudioTelemetryEnabled,
} from './engine/audioTelemetry';
import type {
  BatchProgress,
  BatchRow,
  DomainScanResult,
  ParsedSheet,
  PresetBatch,
  ThemeMode,
} from './engine/types';

type CanonicalPath =
  | '/'
  | '/csv-tech-stack-checker/'
  | '/pricing/'
  | '/about/'
  | '/contact/'
  | '/privacy/'
  | '/terms/'
  | '/refunds/'
  | '/cookies/';

const FREE_BATCH_LIMIT = 10;

const PAGE_TITLES: Record<CanonicalPath, string> = {
  '/': 'BulkTechStack — The DNS Signal Observatory',
  '/csv-tech-stack-checker/': 'CSV Tech Stack Studio — BulkTechStack',
  '/pricing/': 'Pricing — BulkTechStack',
  '/about/': 'Methodology & Signal Integrity — BulkTechStack',
  '/contact/': 'Contact — BulkTechStack',
  '/privacy/': 'Privacy Policy — BulkTechStack',
  '/terms/': 'Terms of Service — BulkTechStack',
  '/refunds/': 'Refund Policy — BulkTechStack',
  '/cookies/': 'Cookie Notice — BulkTechStack',
};

function normalizeRoutePath(rawPath: string): { path: CanonicalPath; hash: string; search: string } {
  const hashIdx = rawPath.indexOf('#');
  const withoutHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const hash = hashIdx >= 0 ? rawPath.slice(hashIdx) : '';

  const qIdx = withoutHash.indexOf('?');
  const pathPart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const search = qIdx >= 0 ? withoutHash.slice(qIdx) : '';

  const clean = pathPart.toLowerCase().replace(/\/+$/, '') || '/';

  if (clean === '/csv-tech-stack-checker') {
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
  if (clean === '/privacy') {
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
  return { path: '/', hash, search };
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

export default function App() {
  const [route, setRoute] = useState<{ path: CanonicalPath; hash: string; search: string }>(() =>
    normalizeRoutePath(`${window.location.pathname}${window.location.search}${window.location.hash}`)
  );
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => isAudioTelemetryEnabled());

  const [domainsText, setDomainsText] = useState<string>('');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [csvRawText, setCsvRawText] = useState<string | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<string>('Domain');
  const [results, setResults] = useState<Record<string, DomainScanResult>>({});
  const [isSample, setIsSample] = useState<boolean>(false);
  const [activeHost, setActiveHost] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<BatchProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pulseKey, setPulseKey] = useState<number>(0);

  const [briefModal, setBriefModal] = useState<{
    open: boolean;
    target: DomainScanResult | null;
  }>({ open: false, target: null });

  const abortRef = useRef<AbortController | null>(null);

  // Sync theme to document root + meta theme-color + localStorage
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme === 'daylight' ? 'light' : 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'daylight' ? '#F4F5F7' : '#04070D');
    }
    try {
      window.localStorage.setItem('bts_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Sync title on route change
  useEffect(() => {
    document.title = PAGE_TITLES[route.path] ?? PAGE_TITLES['/'];
  }, [route.path]);

  // Handle browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const next = normalizeRoutePath(
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
      setRoute(next);
      if (next.hash) {
        requestAnimationFrame(() => {
          const target = document.getElementById(next.hash.slice(1));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Scroll to hash when arriving on a page with one
  useEffect(() => {
    if (!route.hash) return;
    const id = route.hash.slice(1);
    const timer = window.setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [route.path, route.hash]);

  const navigate = useCallback((rawPath: string) => {
    const next = normalizeRoutePath(rawPath);
    const fullUrl = `${next.path}${next.search}${next.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (fullUrl !== currentUrl) {
      window.history.pushState({}, '', fullUrl);
    }
    setRoute(next);

    if (next.hash) {
      const targetId = next.hash.slice(1);
      window.setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // Active sheet passed into IntelligenceWorkbench
  const activeSheet = useMemo<ParsedSheet>(() => {
    if (sheet && !sheet.error) return sheet;
    if (domainsText.trim()) return parseDomainListText(domainsText, 'manual-list');
    return emptySheet();
  }, [sheet, domainsText]);

  const scanResultsList = useMemo<DomainScanResult[]>(() => {
    return Object.values(results);
  }, [results]);

  const resolverLabel = useMemo<string>(() => {
    if (busy) return 'DoH Scanning';
    if (scanResultsList.length === 0) return 'DoH Live';
    const set = new Set(scanResultsList.map((r) => r.resolverUsed));
    if (set.size === 1) {
      const only = Array.from(set)[0];
      if (only === 'dns.google') return 'dns.google';
      if (only === 'cloudflare-dns.com') return 'cloudflare';
    }
    return 'DoH Live';
  }, [busy, scanResultsList]);

  const executeScanForSheet = useCallback(
    async (targetSheet: ParsedSheet, sampleFlag: boolean) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (targetSheet.uniqueHosts.length === 0) {
        setError('Enter at least one valid domain such as stripe.com.');
        return;
      }

      const hostsToRun = targetSheet.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
      const controller = new AbortController();
      abortRef.current = controller;

      setBusy(true);
      setError(null);
      setProgress(null);
      setIsSample(sampleFlag);
      setResults({});
      setActiveHost(hostsToRun[0]);
      setPulseKey((k) => k + 1);
      playScanPing();

      if (targetSheet.uniqueHosts.length > FREE_BATCH_LIMIT) {
        setNotice(
          `Free browser mode runs up to ${FREE_BATCH_LIMIT} unique domains per batch. Inspecting the first ${FREE_BATCH_LIMIT} of ${targetSheet.uniqueHosts.length}.`
        );
      } else if (targetSheet.duplicateRows > 0) {
        setNotice(
          `Deduplicated ${targetSheet.duplicateRows} repeated row${targetSheet.duplicateRows === 1 ? '' : 's'} into ${hostsToRun.length} live DoH lookup${hostsToRun.length === 1 ? '' : 's'}.`
        );
      } else {
        setNotice(null);
      }

      const collected: Record<string, DomainScanResult> = {};

      try {
        await inspectBatchHosts(hostsToRun, {
          concurrency: 4,
          signal: controller.signal,
          onProgress: (step) => {
            if (controller.signal.aborted) return;
            collected[step.host] = step.result;
            setResults({ ...collected });
            setProgress(step);
            setActiveHost(step.host);
            setPulseKey((k) => k + 1);
            playLockTick();
          },
        });
        if (!controller.signal.aborted) {
          playCompleteChime();
          const firstMatched = hostsToRun.find(
            (h) => (collected[h]?.groupedSignals.length ?? 0) > 0
          );
          if (firstMatched) setActiveHost(firstMatched);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError('Unable to reach public DoH resolvers. Retry in a moment.');
        }
      } finally {
        if (abortRef.current === controller) {
          setBusy(false);
          abortRef.current = null;
        }
      }
    },
    []
  );

  const handleRunScan = useCallback(() => {
    const targetSheet =
      sheet && !sheet.error ? sheet : parseDomainListText(domainsText, 'manual-list');
    if (targetSheet.uniqueHosts.length === 0) {
      setError('Enter at least one valid domain such as stripe.com.');
      return;
    }
    void executeScanForSheet(targetSheet, false);
  }, [domainsText, executeScanForSheet, sheet]);

  const handleDomainsTextChange = useCallback((value: string) => {
    setDomainsText(value);
    setError(null);
    if (sheet) {
      setSheet(null);
      setCsvRawText(null);
    }
  }, [sheet]);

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
    setDomainsText(parsed.uniqueHosts.join('\n'));
    setResults({});
    setIsSample(false);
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

      if (preset.kind === 'csv' && preset.csvContent) {
        const parsed = parseCsvText(preset.csvContent, `${preset.id}.csv`, 'Domain');
        setCsvRawText(preset.csvContent);
        setSheet(parsed);
        setSelectedColumn(parsed.domainColumn);
        setDomainsText(parsed.uniqueHosts.join('\n'));
        void executeScanForSheet(parsed, true);
      } else {
        setCsvRawText(null);
        setSheet(null);
        setSelectedColumn('Domain');
        const text = preset.domains.join('\n');
        setDomainsText(text);
        const parsed = parseDomainListText(text, preset.label);
        void executeScanForSheet(parsed, true);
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

  const handleInspectSampleDomain = useCallback(
    (domain: string) => {
      setCsvRawText(null);
      setSheet(null);
      setSelectedColumn('Domain');
      setDomainsText(domain);
      const parsed = parseDomainListText(domain, 'sample-domain');
      navigate('/');
      void executeScanForSheet(parsed, true);
    },
    [executeScanForSheet, navigate]
  );

  const handleReset = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setBusy(false);
    setProgress(null);
    setDomainsText('');
    setSheet(null);
    setCsvRawText(null);
    setSelectedColumn('Domain');
    setResults({});
    setIsSample(false);
    setActiveHost(undefined);
    setError(null);
    setNotice(null);
  }, []);

  const handleOpenBrief = useCallback(
    (target?: DomainScanResult) => {
      const fallback =
        target ??
        (activeHost ? results[activeHost] : undefined) ??
        scanResultsList[0] ??
        null;
      if (!fallback) return;
      setBriefModal({ open: true, target: fallback });
    },
    [activeHost, results, scanResultsList]
  );

  const handleExportCsv = useCallback(
    (filteredRows: BatchRow[]) => {
      const exportSheet: ParsedSheet = {
        ...activeSheet,
        rows: filteredRows,
        totalRows: filteredRows.length,
      };
      const resultMap = new Map<string, DomainScanResult>(Object.entries(results));
      const csv = buildExportCsv(exportSheet, resultMap, { includeBom: true });
      const baseName = activeSheet.sourceName.replace(/\.csv$/i, '') || 'bulktechstack';
      triggerCsvDownload(csv, `${baseName}-enriched.csv`);
    },
    [activeSheet, results]
  );

  const handleSelectConstellationHost = useCallback((host: string) => {
    setActiveHost(host);
  }, []);

  const hasResults = scanResultsList.length > 0;

  return (
    <div className="bts-shell">
      <SignalFieldCanvas theme={theme} pulseKey={pulseKey} isScanning={busy} />

      <TopBar
        currentPath={route.path}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        audioEnabled={audioEnabled}
        onToggleAudio={toggleAudio}
        onRunQuickScan={handleRunQuickScan}
        isScanning={busy}
        resolverLabel={resolverLabel}
      />

      <main className="bts-main" style={{ position: 'relative', zIndex: 1 }}>
        {route.path === '/' && (
          <>
            {/* Act I — The DNS Signal Observatory Hero */}
            <section className="obs-hero">
              <div className="bts-container-wide obs-hero-inner">
                <div className="obs-hero-grid">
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
                    onDownloadSampleCsv={handleDownloadSampleCsv}
                    busy={busy}
                    progress={progress}
                    error={error}
                    notice={notice}
                    csvMode={false}
                    showHeroCopy={true}
                    hasResults={hasResults}
                    onReset={handleReset}
                  />

                  <StackConstellation
                    scanResults={scanResultsList}
                    isScanning={busy}
                    activeHost={activeHost}
                    theme={theme}
                    onSelectHost={handleSelectConstellationHost}
                  />
                </div>
              </div>
            </section>

            {/* Act II — 3-Mode RevOps Intelligence Workbench */}
            <section className="bts-section-rule" style={{ position: 'relative', zIndex: 2 }}>
              <div className="bts-container-wide">
                <IntelligenceWorkbench
                  rows={activeSheet.rows}
                  results={results}
                  sheet={activeSheet}
                  isSample={isSample}
                  onOpenBrief={handleOpenBrief}
                  onRunSample={() => handleLoadPreset('ai-giants')}
                  onExportCsv={handleExportCsv}
                />
              </div>
            </section>

            {/* Act III — Interactive Atlas & Story Sections (#signals) */}
            <StorySections
              onInspectSampleDomain={handleInspectSampleDomain}
              onLoadSampleCsv={handleLoadCrmSampleLive}
              onNavigate={navigate}
            />
          </>
        )}

        {route.path === '/csv-tech-stack-checker/' && (
          <CsvStudioPage
            domainsText={domainsText}
            onDomainsTextChange={handleDomainsTextChange}
            sheet={sheet}
            activeSheet={activeSheet}
            results={results}
            isSample={isSample}
            onFileUpload={handleFileUpload}
            onClearFile={handleClearFile}
            selectedColumn={selectedColumn}
            onSelectColumn={handleSelectColumn}
            onLoadPreset={handleLoadPreset}
            onRunScan={handleRunScan}
            onDownloadSampleCsv={handleDownloadSampleCsv}
            onLoadCrmSampleLive={handleLoadCrmSampleLive}
            onOpenBrief={handleOpenBrief}
            onExportCsv={handleExportCsv}
            onReset={handleReset}
            busy={busy}
            progress={progress}
            error={error}
            notice={notice}
          />
        )}

        {route.path === '/pricing/' && (
          <PricingPage
            onNavigate={navigate}
            onLoadSampleCsv={handleLoadCrmSampleLive}
          />
        )}

        {route.path === '/about/' && <MethodologyPage onNavigate={navigate} />}

        {route.path === '/contact/' && (
          <SupportPage
            onNavigate={navigate}
            initialTopic={getTopicFromSearch(route.search)}
          />
        )}

        {route.path === '/privacy/' && <LegalPage kind="privacy" onNavigate={navigate} />}
        {route.path === '/terms/' && <LegalPage kind="terms" onNavigate={navigate} />}
        {route.path === '/refunds/' && <LegalPage kind="refunds" onNavigate={navigate} />}
        {route.path === '/cookies/' && <LegalPage kind="cookies" onNavigate={navigate} />}
      </main>

      <Footer onNavigate={navigate} />

      <BriefExportModal
        open={briefModal.open}
        result={briefModal.target}
        results={scanResultsList}
        onClose={() => setBriefModal({ open: false, target: null })}
      />
    </div>
  );
}
