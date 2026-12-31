import type { HydratedIndustryDemo } from './industryDemos';
import type { IndustryDemoId } from './types';

export interface BatchProtectionState {
  domainsText: string;
  hasUploadedSheet: boolean;
  hasResults: boolean;
  isSampleSnapshot: boolean;
  /**
   * True only when the current batch was populated by the default 5-domain
   * snapshot or a 10-domain industry demo and has not been modified by user
   * edits, file uploads, column remapping, presets, or live scans.
   */
  isUntouchedSample: boolean;
  /** Exact domainsText of the untouched sample baseline, if any. */
  sampleBaselineText: string | null;
}

/**
 * Returns true when replacing the current workspace with a sample/demo batch
 * could discard user-entered domains, uploaded CSVs, remapped columns, or
 * non-sample scan results.
 */
export function hasCustomBatchWork(state: BatchProtectionState): boolean {
  const trimmed = state.domainsText.trim();
  const hasUserContent =
    state.hasUploadedSheet ||
    trimmed.length > 0 ||
    (state.hasResults && !state.isSampleSnapshot);

  if (!hasUserContent) {
    return false;
  }

  if (!state.isUntouchedSample) {
    return true;
  }

  if (
    state.sampleBaselineText !== null &&
    trimmed !== state.sampleBaselineText.trim()
  ) {
    return true;
  }

  return false;
}

export interface SampleReplacementOptions {
  busy: boolean;
  checkingCredit?: boolean;
  payingCredit?: boolean;
  protection: BatchProtectionState;
  confirmMessage: string;
  confirm: (message: string) => boolean;
}

/**
 * Shared guard for sample/demo replacement actions (10-domain industry demos,
 * 5-domain snapshot, Studio "Load 4-row sample", and Pricing "Open in CSV Studio").
 *
 * Returns `false` (blocking navigation, queries, and any batch/column/result
 * mutation) when a scan/credit operation is in flight or when real custom batch
 * work exists and the user declines confirmation. Returns `true` immediately
 * without prompting when there is no custom work.
 */
export function confirmSampleReplacement(options: SampleReplacementOptions): boolean {
  if (options.busy || options.checkingCredit || options.payingCredit) {
    return false;
  }
  if (!hasCustomBatchWork(options.protection)) {
    return true;
  }
  return options.confirm(options.confirmMessage);
}

export interface DemoRequestGate {
  /** Start a new tracked request, invalidating any previous in-flight request. */
  next: () => number;
  /** Invalidate all currently in-flight requests without starting a new one. */
  invalidate: () => number;
  /** Returns true iff `token` still matches the latest active request epoch. */
  isCurrent: (token: number) => boolean;
  /** Current monotonic epoch counter (useful for diagnostics & tests). */
  current: () => number;
}

/**
 * Monotonic request epoch gate ensuring subsequent user actions (edit, upload,
 * reset, live scan, preset, or newer demo selection) invalidate older in-flight
 * async loads before they can mutate state.
 */
export function createDemoRequestGate(): DemoRequestGate {
  let epoch = 0;
  return {
    next() {
      epoch += 1;
      return epoch;
    },
    invalidate() {
      epoch += 1;
      return epoch;
    },
    isCurrent(token: number) {
      return token === epoch;
    },
    current() {
      return epoch;
    },
  };
}

export interface IndustryDemosModule {
  getIndustryDemoBatch: (id: IndustryDemoId) => HydratedIndustryDemo;
}

export interface IndustryDemoLoaderDeps {
  importDefault?: () => Promise<IndustryDemosModule>;
  importByUrl?: (url: string) => Promise<IndustryDemosModule>;
  probeUrl?: (url: string) => Promise<boolean>;
  discoverChunkUrl?: (error: unknown) => string | null;
  now?: () => number;
}

const SAME_ORIGIN_URL_RE = /https?:\/\/[^\s'"<>)]+industryDemos[^\s'"<>)]*/i;

function normalizeSameOriginChunkUrl(rawUrl: string): string | null {
  if (typeof window === 'undefined' || !window.location?.origin) return null;
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    parsed.search = '';
    parsed.hash = '';
    return parsed.href;
  } catch {
    return null;
  }
}

export function discoverIndustryDemoChunkUrl(error: unknown): string | null {
  if (typeof window === 'undefined') return null;

  if (typeof document !== 'undefined') {
    const preloadLinks = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="modulepreload"][href*="industryDemos"]'
    );
    for (const link of preloadLinks) {
      const normalized = normalizeSameOriginChunkUrl(link.href);
      if (normalized) return normalized;
    }
  }

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const match = message.match(SAME_ORIGIN_URL_RE);
  if (match) {
    const normalized = normalizeSameOriginChunkUrl(match[0]);
    if (normalized) return normalized;
  }

  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const entries = performance.getEntriesByType('resource');
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const name = entries[i]?.name ?? '';
      if (name.includes('industryDemos')) {
        const normalized = normalizeSameOriginChunkUrl(name);
        if (normalized) return normalized;
      }
    }
  }

  return null;
}

async function defaultProbeUrl(url: string): Promise<boolean> {
  if (typeof fetch !== 'function') return true;
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!response.ok) return false;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType && /text\/html/i.test(contentType)) {
    return false;
  }
  return true;
}

function assertValidIndustryDemosModule(mod: unknown): IndustryDemosModule {
  if (
    !mod ||
    typeof mod !== 'object' ||
    typeof (mod as IndustryDemosModule).getIndustryDemoBatch !== 'function'
  ) {
    throw new Error('Industry demo module is missing getIndustryDemoBatch');
  }
  return mod as IndustryDemosModule;
}

/**
 * Creates a resilient dynamic loader for `industryDemos`.
 *
 * Browsers (including Chromium) permanently cache failed static ES module
 * specifiers in the HTML Module Map. After an initial dynamic import failure,
 * retrying the bare specifier never issues a new network request. This loader
 * captures the same-origin chunk URL, verifies availability with a no-store
 * probe on retry (so genuine persistent outages still fail honestly), and
 * imports with a unique query parameter to bypass the negative module cache.
 */
export function createIndustryDemosLoader(deps: IndustryDemoLoaderDeps = {}) {
  const importDefault =
    deps.importDefault ??
    (() => import('./industryDemos') as Promise<IndustryDemosModule>);
  const importByUrl =
    deps.importByUrl ??
    ((url: string) =>
      import(/* @vite-ignore */ url) as Promise<IndustryDemosModule>);
  const probeUrl = deps.probeUrl ?? defaultProbeUrl;
  const discoverChunkUrl = deps.discoverChunkUrl ?? discoverIndustryDemoChunkUrl;
  const now = deps.now ?? (() => Date.now());

  let cachedModule: IndustryDemosModule | null = null;
  let inFlightPromise: Promise<IndustryDemosModule> | null = null;
  let failedChunkUrl: string | null = null;
  let hadFailure = false;
  let retryAttempt = 0;

  return {
    async load(): Promise<IndustryDemosModule> {
      if (cachedModule) {
        return cachedModule;
      }
      if (inFlightPromise) {
        return inFlightPromise;
      }

      const task = (async () => {
        if (hadFailure && failedChunkUrl) {
          const available = await probeUrl(failedChunkUrl);
          if (!available) {
            throw new Error(`Failed to fetch dynamically imported module: ${failedChunkUrl}`);
          }
          retryAttempt += 1;
          const retryUrl = new URL(failedChunkUrl);
          retryUrl.searchParams.set('retry', `${retryAttempt}-${now()}`);
          const mod = assertValidIndustryDemosModule(await importByUrl(retryUrl.href));
          cachedModule = mod;
          return mod;
        }

        try {
          const mod = assertValidIndustryDemosModule(await importDefault());
          cachedModule = mod;
          return mod;
        } catch (error) {
          hadFailure = true;
          failedChunkUrl = discoverChunkUrl(error) ?? failedChunkUrl;
          throw error;
        }
      })();

      inFlightPromise = task;
      try {
        return await task;
      } finally {
        if (inFlightPromise === task) {
          inFlightPromise = null;
        }
      }
    },
    resetForTest() {
      cachedModule = null;
      inFlightPromise = null;
      failedChunkUrl = null;
      hadFailure = false;
      retryAttempt = 0;
    },
  };
}

const defaultIndustryDemosLoader = createIndustryDemosLoader();

export function loadIndustryDemosModule(): Promise<IndustryDemosModule> {
  return defaultIndustryDemosLoader.load();
}
