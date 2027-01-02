import type {
  Category,
  DnsRecordType,
  DomainScanResult,
  TrackedVendorRecord,
  WatchlistDriftEvent,
  WatchlistEntry,
  WatchlistState,
} from './types';
import { getDetectedVendors, normalizeDomain } from './domainSignals';
import { getVendorSpec } from './vendorCatalog';
import { auditSpfRecord } from './spfAudit';
import { formatHumanUtcDateTime } from './outreachTemplates';

export const WATCHLIST_STORAGE_KEY = 'bts_watchlist_v3';
export const MAX_WATCHLIST_HOSTS = 50;
export const MAX_DRIFT_EVENTS = 200;

const INVALID_SCAN_STATUSES = new Set<DomainScanResult['status']>([
  'Invalid',
  'Deferred',
  'Inconclusive',
  'Domain not found',
]);

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage?: Storage }).localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

function generateEventId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function emptyState(): WatchlistState {
  return { version: 3, entries: [], events: [] };
}

function stripTraces(result?: DomainScanResult): DomainScanResult | undefined {
  if (!result) return undefined;
  return {
    ...result,
    traces: undefined,
    rawSignals: result.rawSignals.slice(0, 60),
  };
}

function persistWatchlistState(state: WatchlistState): boolean {
  const storage = getStorage();
  if (!storage) return false;

  const trimmed: WatchlistState = {
    version: 3,
    entries: state.entries.slice(0, MAX_WATCHLIST_HOSTS),
    events: state.events.slice(0, MAX_DRIFT_EVENTS),
  };

  try {
    storage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    // Fallback: drop latestResult payloads to preserve storage quota
    const lean: WatchlistState = {
      version: 3,
      entries: trimmed.entries.map((entry) => ({
        ...entry,
        latestResult: undefined,
      })),
      events: trimmed.events.slice(0, 80),
    };
    try {
      storage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(lean));
      return true;
    } catch {
      return false;
    }
  }
}

function isValidWatchlistState(value: unknown): value is WatchlistState {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<WatchlistState>;
  return s.version === 3 && Array.isArray(s.entries) && Array.isArray(s.events);
}

export function loadWatchlistState(): WatchlistState {
  const storage = getStorage();
  if (!storage) return emptyState();
  try {
    const raw = storage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidWatchlistState(parsed)) return emptyState();
    return {
      version: 3,
      entries: parsed.entries.slice(0, MAX_WATCHLIST_HOSTS),
      events: parsed.events.slice(0, MAX_DRIFT_EVENTS),
    };
  } catch {
    return emptyState();
  }
}

export function isHostWatched(host: string): boolean {
  const clean = normalizeDomain(host);
  if (!clean) return false;
  return loadWatchlistState().entries.some((e) => e.host === clean);
}

function seedVendorsFromResult(
  result: DomainScanResult,
  timestampUtc: string
): Record<string, TrackedVendorRecord> {
  const vendors: Record<string, TrackedVendorRecord> = {};
  for (const sig of getDetectedVendors(result)) {
    if (sig.category === 'auth') continue;
    vendors[sig.name] = {
      name: sig.name,
      category: sig.category as Category,
      recordTypes: [...sig.recordTypes],
      state: 'active',
      consecutiveAbsences: 0,
      firstSeenUtc: timestampUtc,
      lastSeenUtc: timestampUtc,
      lastCheckedUtc: timestampUtc,
      bestExcerpt: sig.bestExcerpt,
    };
  }
  return vendors;
}

export function addToWatchlist(
  host: string,
  initialResult?: DomainScanResult,
  note?: string
): WatchlistState {
  const clean = normalizeDomain(host);
  const state = loadWatchlistState();
  if (!clean) return state;

  const existingIdx = state.entries.findIndex((e) => e.host === clean);
  if (existingIdx >= 0) {
    if (note !== undefined) {
      const updated = [...state.entries];
      updated[existingIdx] = { ...updated[existingIdx], note };
      const next: WatchlistState = { ...state, entries: updated };
      persistWatchlistState(next);
      return next;
    }
    return state;
  }

  const nowIso = initialResult?.checkedUtc || new Date().toISOString();
  const hasValidInitial =
    Boolean(initialResult) && !INVALID_SCAN_STATUSES.has(initialResult!.status);
  const spfAudit = initialResult ? auditSpfRecord(initialResult) : null;

  const entry: WatchlistEntry = {
    host: clean,
    addedUtc: nowIso,
    lastCheckedUtc: nowIso,
    lastCheckedLabel: formatHumanUtcDateTime(nowIso),
    lastStatus: initialResult?.status ?? 'Deferred',
    dmarcPolicy: hasValidInitial ? initialResult!.dmarcPolicy : null,
    hasSpf: hasValidInitial ? initialResult!.hasSpf : false,
    spfStatus: hasValidInitial && spfAudit ? spfAudit.status : 'missing',
    subProbed: Boolean(initialResult?.subProbed),
    note: note?.trim() || undefined,
    vendors: hasValidInitial ? seedVendorsFromResult(initialResult!, nowIso) : {},
    latestResult: hasValidInitial ? stripTraces(initialResult) : undefined,
  };

  const next: WatchlistState = {
    version: 3,
    entries: [entry, ...state.entries].slice(0, MAX_WATCHLIST_HOSTS),
    events: state.events,
  };
  persistWatchlistState(next);
  return next;
}

export interface BatchPinWatchlistResult {
  state: WatchlistState;
  addedCount: number;
  alreadyPinnedCount: number;
  skippedCapCount: number;
  storageError: boolean;
}

/**
 * Atomically pins multiple hosts to browser-local Watchlist without evicting
 * existing entries once MAX_WATCHLIST_HOSTS (50) is reached, reporting cap and
 * localStorage quota status cleanly for post-scan confirmation UI.
 */
export function addBatchToWatchlist(
  hosts: readonly string[],
  results?: Readonly<Record<string, DomainScanResult>>
): BatchPinWatchlistResult {
  const state = loadWatchlistState();
  const existingSet = new Set(state.entries.map((entry) => entry.host));
  const seenInput = new Set<string>();
  const newEntries: WatchlistEntry[] = [];
  let alreadyPinnedCount = 0;
  let skippedCapCount = 0;
  let remainingSlots = Math.max(0, MAX_WATCHLIST_HOSTS - state.entries.length);

  for (const rawHost of hosts) {
    const clean = normalizeDomain(rawHost);
    if (!clean || seenInput.has(clean)) continue;
    seenInput.add(clean);

    if (existingSet.has(clean)) {
      alreadyPinnedCount += 1;
      continue;
    }

    if (remainingSlots <= 0) {
      skippedCapCount += 1;
      continue;
    }

    const initialResult = results?.[clean] ?? results?.[rawHost];
    const nowIso = initialResult?.checkedUtc || new Date().toISOString();
    const hasValidInitial =
      Boolean(initialResult) && !INVALID_SCAN_STATUSES.has(initialResult!.status);
    const spfAudit = initialResult ? auditSpfRecord(initialResult) : null;

    newEntries.push({
      host: clean,
      addedUtc: nowIso,
      lastCheckedUtc: nowIso,
      lastCheckedLabel: formatHumanUtcDateTime(nowIso),
      lastStatus: initialResult?.status ?? 'Deferred',
      dmarcPolicy: hasValidInitial ? initialResult!.dmarcPolicy : null,
      hasSpf: hasValidInitial ? initialResult!.hasSpf : false,
      spfStatus: hasValidInitial && spfAudit ? spfAudit.status : 'missing',
      subProbed: Boolean(initialResult?.subProbed),
      vendors: hasValidInitial ? seedVendorsFromResult(initialResult!, nowIso) : {},
      latestResult: hasValidInitial ? stripTraces(initialResult) : undefined,
    });
    existingSet.add(clean);
    remainingSlots -= 1;
  }

  if (newEntries.length === 0) {
    return {
      state,
      addedCount: 0,
      alreadyPinnedCount,
      skippedCapCount,
      storageError: false,
    };
  }

  const next: WatchlistState = {
    version: 3,
    entries: [...newEntries, ...state.entries].slice(0, MAX_WATCHLIST_HOSTS),
    events: state.events,
  };
  const persisted = persistWatchlistState(next);
  if (!persisted) {
    return {
      state,
      addedCount: 0,
      alreadyPinnedCount,
      skippedCapCount,
      storageError: true,
    };
  }

  return {
    state: next,
    addedCount: newEntries.length,
    alreadyPinnedCount,
    skippedCapCount,
    storageError: false,
  };
}

export function removeFromWatchlist(host: string): WatchlistState {
  const clean = normalizeDomain(host);
  const state = loadWatchlistState();
  const next: WatchlistState = {
    version: 3,
    entries: state.entries.filter((e) => e.host !== clean),
    events: state.events,
  };
  persistWatchlistState(next);
  return next;
}

function shouldSkipVendorDueToSourceGate(
  record: TrackedVendorRecord,
  freshResult: DomainScanResult
): boolean {
  const spec = getVendorSpec(record.name);
  const recordTypes: DnsRecordType[] =
    record.recordTypes.length > 0
      ? record.recordTypes
      : (spec?.recordTypes ?? []);

  // 1. If any source backing this vendor failed on the fresh scan, skip (transient resolver flake).
  for (const rtype of recordTypes) {
    if (freshResult.failedSources.includes(rtype)) {
      return true;
    }
  }

  // 2. If this vendor is exclusively detected via opt-in SUB probes and SUB wasn't run, skip.
  if (
    recordTypes.length > 0 &&
    recordTypes.every((t) => t === 'SUB') &&
    !freshResult.subProbed
  ) {
    return true;
  }

  // 3. If this vendor is exclusively CAA and CAA errored in trace, skip.
  if (
    recordTypes.length > 0 &&
    recordTypes.every((t) => t === 'CAA') &&
    freshResult.traces?.some((tr) => tr.source === 'CAA' && tr.status === 'error')
  ) {
    return true;
  }

  return false;
}

/**
 * Pure deterministic diffing engine enforcing the strict 2-consecutive-valid-absence
 * anti-flake state machine between an existing WatchlistEntry and a fresh DomainScanResult.
 */
export function diffWatchlistSnapshots(
  entry: WatchlistEntry,
  freshResult: DomainScanResult
): {
  updatedEntry: WatchlistEntry;
  newEvents: WatchlistDriftEvent[];
} {
  const checkedUtc = freshResult.checkedUtc || new Date().toISOString();
  const checkedLabel = formatHumanUtcDateTime(checkedUtc);

  // 1. Host-Level Validity Gate: transient network failures / invalid / NXDOMAIN never emit churn.
  if (INVALID_SCAN_STATUSES.has(freshResult.status)) {
    return {
      updatedEntry: {
        ...entry,
        lastCheckedUtc: checkedUtc,
        lastCheckedLabel: checkedLabel,
        lastStatus: freshResult.status,
      },
      newEvents: [],
    };
  }

  const spfAudit = auditSpfRecord(freshResult);

  // If this entry was added without an initial valid baseline scan, seed silently on first valid scan.
  const isInitialBaseline =
    !entry.latestResult &&
    entry.lastStatus === 'Deferred' &&
    Object.keys(entry.vendors).length === 0;

  if (isInitialBaseline) {
    return {
      updatedEntry: {
        ...entry,
        lastCheckedUtc: checkedUtc,
        lastCheckedLabel: checkedLabel,
        lastStatus: freshResult.status,
        dmarcPolicy: freshResult.dmarcPolicy,
        hasSpf: freshResult.hasSpf,
        spfStatus: spfAudit.status,
        subProbed: Boolean(freshResult.subProbed),
        vendors: seedVendorsFromResult(freshResult, checkedUtc),
        latestResult: stripTraces(freshResult),
      },
      newEvents: [],
    };
  }

  const newEvents: WatchlistDriftEvent[] = [];
  const nextVendors: Record<string, TrackedVendorRecord> = {};
  for (const [key, rec] of Object.entries(entry.vendors)) {
    nextVendors[key] = { ...rec, recordTypes: [...rec.recordTypes] };
  }

  const presentSignals = getDetectedVendors(freshResult).filter(
    (sig) => sig.category !== 'auth'
  );
  const presentMap = new Map(presentSignals.map((sig) => [sig.name, sig]));

  // 2. Process all currently present vendors (new adoption, recovery, or re-adoption).
  for (const sig of presentSignals) {
    const existing = nextVendors[sig.name];
    if (!existing) {
      nextVendors[sig.name] = {
        name: sig.name,
        category: sig.category as Category,
        recordTypes: [...sig.recordTypes],
        state: 'active',
        consecutiveAbsences: 0,
        firstSeenUtc: checkedUtc,
        lastSeenUtc: checkedUtc,
        lastCheckedUtc: checkedUtc,
        bestExcerpt: sig.bestExcerpt,
      };
      newEvents.push({
        id: generateEventId(),
        host: entry.host,
        kind: 'Added',
        detectedUtc: checkedUtc,
        detectedDateLabel: checkedLabel,
        vendorName: sig.name,
        category: sig.category as Category,
        summary: `${sig.name} detected on ${entry.host} (${sig.recordTypes.join('/')}).`,
        after: sig.bestExcerpt,
        acknowledged: false,
      });
    } else if (existing.state === 'confirmed-removed') {
      nextVendors[sig.name] = {
        ...existing,
        recordTypes: [...sig.recordTypes],
        state: 'active',
        consecutiveAbsences: 0,
        lastSeenUtc: checkedUtc,
        lastCheckedUtc: checkedUtc,
        bestExcerpt: sig.bestExcerpt,
      };
      newEvents.push({
        id: generateEventId(),
        host: entry.host,
        kind: 'Added',
        detectedUtc: checkedUtc,
        detectedDateLabel: checkedLabel,
        vendorName: sig.name,
        category: existing.category,
        summary: `${sig.name} re-adopted on ${entry.host} (${sig.recordTypes.join('/')}).`,
        before: 'Confirmed Removed',
        after: sig.bestExcerpt,
        acknowledged: false,
      });
    } else {
      // 'active' + present OR 'pending-absence' + present (silent flake recovery!)
      nextVendors[sig.name] = {
        ...existing,
        recordTypes: [...sig.recordTypes],
        state: 'active',
        consecutiveAbsences: 0,
        lastSeenUtc: checkedUtc,
        lastCheckedUtc: checkedUtc,
        bestExcerpt: sig.bestExcerpt,
      };
    }
  }

  // 3. Process previously tracked vendors absent from this scan (with strict Source-Validity Gate).
  for (const [vendorName, existing] of Object.entries(entry.vendors)) {
    if (presentMap.has(vendorName)) continue;

    if (shouldSkipVendorDueToSourceGate(existing, freshResult)) {
      // Resolver flake or skipped optional probe: leave state & consecutiveAbsences untouched.
      nextVendors[vendorName] = {
        ...existing,
        lastCheckedUtc: checkedUtc,
      };
      continue;
    }

    if (existing.state === 'active') {
      nextVendors[vendorName] = {
        ...existing,
        state: 'pending-absence',
        consecutiveAbsences: 1,
        lastCheckedUtc: checkedUtc,
      };
      newEvents.push({
        id: generateEventId(),
        host: entry.host,
        kind: 'Pending Absence 1/2',
        detectedUtc: checkedUtc,
        detectedDateLabel: checkedLabel,
        vendorName,
        category: existing.category,
        summary: `${vendorName} absent on check 1 of 2 for ${entry.host}; awaiting second valid check before confirming removal.`,
        before: existing.bestExcerpt,
        after: 'Pending second check',
        acknowledged: false,
      });
    } else if (existing.state === 'pending-absence') {
      nextVendors[vendorName] = {
        ...existing,
        state: 'confirmed-removed',
        consecutiveAbsences: 2,
        lastCheckedUtc: checkedUtc,
      };
      newEvents.push({
        id: generateEventId(),
        host: entry.host,
        kind: 'Confirmed Removed',
        detectedUtc: checkedUtc,
        detectedDateLabel: checkedLabel,
        vendorName,
        category: existing.category,
        summary: `${vendorName} confirmed removed on ${entry.host} after 2 consecutive valid DNS checks.`,
        before: existing.bestExcerpt,
        after: 'Absent (2/2 valid checks)',
        acknowledged: false,
      });
    } else {
      // 'confirmed-removed' stays 'confirmed-removed' with no duplicate event.
      nextVendors[vendorName] = {
        ...existing,
        consecutiveAbsences: 2,
        lastCheckedUtc: checkedUtc,
      };
    }
  }

  // 4. Auth Shift Gate (DMARC & SPF checked strictly when their source succeeded).
  const dmarcSourceOk = !freshResult.failedSources.includes('_dmarc TXT');
  const txtSourceOk = !freshResult.failedSources.includes('TXT');

  const nextDmarc = dmarcSourceOk ? freshResult.dmarcPolicy : entry.dmarcPolicy;
  if (dmarcSourceOk && entry.dmarcPolicy !== freshResult.dmarcPolicy) {
    const beforeLabel = entry.dmarcPolicy ?? 'None';
    const afterLabel = freshResult.dmarcPolicy ?? 'None';
    newEvents.push({
      id: generateEventId(),
      host: entry.host,
      kind: 'Auth Changed',
      detectedUtc: checkedUtc,
      detectedDateLabel: checkedLabel,
      category: 'auth',
      summary: `DMARC policy changed on ${entry.host}: ${beforeLabel} to ${afterLabel}.`,
      before: beforeLabel,
      after: afterLabel,
      acknowledged: false,
    });
  }

  const nextHasSpf = txtSourceOk ? freshResult.hasSpf : entry.hasSpf;
  const nextSpfStatus = txtSourceOk ? spfAudit.status : entry.spfStatus;
  if (
    txtSourceOk &&
    (entry.hasSpf !== freshResult.hasSpf || entry.spfStatus !== spfAudit.status)
  ) {
    const beforeLabel = entry.hasSpf ? `SPF (${entry.spfStatus})` : 'No SPF';
    const afterLabel = freshResult.hasSpf ? `SPF (${spfAudit.status})` : 'No SPF';
    newEvents.push({
      id: generateEventId(),
      host: entry.host,
      kind: 'Auth Changed',
      detectedUtc: checkedUtc,
      detectedDateLabel: checkedLabel,
      category: 'auth',
      summary: `SPF posture changed on ${entry.host}: ${beforeLabel} to ${afterLabel}.`,
      before: beforeLabel,
      after: afterLabel,
      acknowledged: false,
    });
  }

  const updatedEntry: WatchlistEntry = {
    ...entry,
    lastCheckedUtc: checkedUtc,
    lastCheckedLabel: checkedLabel,
    lastStatus: freshResult.status,
    dmarcPolicy: nextDmarc,
    hasSpf: nextHasSpf,
    spfStatus: nextSpfStatus,
    subProbed: Boolean(freshResult.subProbed || entry.subProbed),
    vendors: nextVendors,
    latestResult: stripTraces(freshResult),
  };

  return { updatedEntry, newEvents };
}

export function reconcileWatchlistScan(
  host: string,
  freshResult: DomainScanResult
): {
  state: WatchlistState;
  newEvents: WatchlistDriftEvent[];
} {
  const clean = normalizeDomain(host || freshResult.normalizedHost || freshResult.host);
  const state = loadWatchlistState();
  const idx = state.entries.findIndex((e) => e.host === clean);
  if (idx < 0) {
    return { state, newEvents: [] };
  }

  const { updatedEntry, newEvents } = diffWatchlistSnapshots(state.entries[idx], freshResult);
  const nextEntries = [...state.entries];
  nextEntries[idx] = updatedEntry;

  const nextState: WatchlistState = {
    version: 3,
    entries: nextEntries,
    events: [...newEvents, ...state.events].slice(0, MAX_DRIFT_EVENTS),
  };
  persistWatchlistState(nextState);
  return { state: nextState, newEvents };
}

export function reconcileWatchlistBatch(
  results: Record<string, DomainScanResult>
): {
  state: WatchlistState;
  newEvents: WatchlistDriftEvent[];
} {
  let state = loadWatchlistState();
  if (state.entries.length === 0) {
    return { state, newEvents: [] };
  }

  const resultByHost = new Map<string, DomainScanResult>();
  for (const [k, res] of Object.entries(results)) {
    const clean = normalizeDomain(res.normalizedHost || res.host || k);
    if (clean) resultByHost.set(clean, res);
  }

  const allNewEvents: WatchlistDriftEvent[] = [];
  const nextEntries = state.entries.map((entry) => {
    const fresh = resultByHost.get(entry.host);
    if (!fresh) return entry;
    const { updatedEntry, newEvents } = diffWatchlistSnapshots(entry, fresh);
    allNewEvents.push(...newEvents);
    return updatedEntry;
  });

  state = {
    version: 3,
    entries: nextEntries,
    events: [...allNewEvents, ...state.events].slice(0, MAX_DRIFT_EVENTS),
  };
  persistWatchlistState(state);
  return { state, newEvents: allNewEvents };
}

export function acknowledgeDriftEvent(eventId: string): WatchlistState {
  const state = loadWatchlistState();
  const next: WatchlistState = {
    ...state,
    events: state.events.map((evt) =>
      evt.id === eventId ? { ...evt, acknowledged: true } : evt
    ),
  };
  persistWatchlistState(next);
  return next;
}

export function acknowledgeAllDriftEvents(): WatchlistState {
  const state = loadWatchlistState();
  const next: WatchlistState = {
    ...state,
    events: state.events.map((evt) => ({ ...evt, acknowledged: true })),
  };
  persistWatchlistState(next);
  return next;
}

export function exportWatchlistJson(): string {
  const state = loadWatchlistState();
  return JSON.stringify(
    {
      schema: 'bulktechstack-watchlist-v3',
      exportedUtc: formatHumanUtcDateTime(new Date().toISOString()),
      ...state,
    },
    null,
    2
  );
}

export function importWatchlistJson(jsonText: string): {
  state: WatchlistState;
  imported: number;
  error: string | null;
} {
  const current = loadWatchlistState();
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!isValidWatchlistState(parsed)) {
      return {
        state: current,
        imported: 0,
        error: 'Invalid watchlist JSON format. Expected a BulkTechStack v3 watchlist export.',
      };
    }

    const byHost = new Map<string, WatchlistEntry>();
    for (const entry of current.entries) {
      byHost.set(entry.host, entry);
    }

    let imported = 0;
    for (const incoming of parsed.entries) {
      if (!incoming || typeof incoming.host !== 'string') continue;
      const clean = normalizeDomain(incoming.host);
      if (!clean) continue;
      if (!byHost.has(clean)) imported += 1;
      byHost.set(clean, { ...incoming, host: clean });
    }

    const eventById = new Map<string, WatchlistDriftEvent>();
    for (const evt of [...parsed.events, ...current.events]) {
      if (evt && typeof evt.id === 'string' && !eventById.has(evt.id)) {
        eventById.set(evt.id, evt);
      }
    }

    const next: WatchlistState = {
      version: 3,
      entries: Array.from(byHost.values()).slice(0, MAX_WATCHLIST_HOSTS),
      events: Array.from(eventById.values())
        .sort((a, b) => b.detectedUtc.localeCompare(a.detectedUtc))
        .slice(0, MAX_DRIFT_EVENTS),
    };
    persistWatchlistState(next);
    return { state: next, imported, error: null };
  } catch {
    return {
      state: current,
      imported: 0,
      error: 'Could not parse watchlist JSON. Verify the file is valid JSON.',
    };
  }
}

export function clearWatchlist(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(WATCHLIST_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Ergonomic aliases aligned with Wave B & Watchlist specs. */
export const pinWatchlistHost = addToWatchlist;
export const unpinWatchlistHost = removeFromWatchlist;
export const recordWatchlistSweep = reconcileWatchlistBatch;
