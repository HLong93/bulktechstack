import type {
  DomainScanResult,
  GroupedSignal,
  HostSnapshotDiff,
  SavedSnapshot,
  SnapshotDiff,
} from './types';
import { getDetectedVendors, normalizeDomain } from './domainSignals';
import { computeBatchMaturityRollup, computeMaturityScorecard } from './maturityScoring';
import { formatHumanUtcDateTime } from './outreachTemplates';

export const SNAPSHOT_STORAGE_KEY = 'bts_snapshots_v2';
export const MAX_SAVED_SNAPSHOTS = 15;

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

function generateSnapshotId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function compactResultsForStorage(
  results: Record<string, DomainScanResult>,
  stripTraces: boolean
): Record<string, DomainScanResult> {
  const out: Record<string, DomainScanResult> = {};
  for (const [host, res] of Object.entries(results)) {
    out[host] = stripTraces
      ? { ...res, traces: undefined, rawSignals: res.rawSignals.slice(0, 60) }
      : { ...res };
  }
  return out;
}

function persistSnapshots(list: SavedSnapshot[]): boolean {
  const storage = getStorage();
  if (!storage) return false;

  const trimmed = enforceSnapshotCap(list);

  // Attempt 1: store full snapshots
  try {
    storage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    // Attempt 2: strip transient waterfall traces to save quota
  }

  const compact = trimmed.map((snap) => ({
    ...snap,
    results: compactResultsForStorage(snap.results, true),
  }));

  for (let keep = compact.length; keep >= 1; keep--) {
    try {
      storage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(compact.slice(0, keep)));
      return true;
    } catch {
      // Keep evicting oldest entries until it fits in browser quota
    }
  }

  return false;
}

function enforceSnapshotCap(list: SavedSnapshot[]): SavedSnapshot[] {
  if (list.length <= MAX_SAVED_SNAPSHOTS) return list;
  const pinned = list.filter((s) => s.pinned);
  const unpinned = list.filter((s) => !s.pinned);
  const slotsForUnpinned = Math.max(0, MAX_SAVED_SNAPSHOTS - pinned.length);
  return [...pinned.slice(0, MAX_SAVED_SNAPSHOTS), ...unpinned.slice(0, slotsForUnpinned)];
}

function isValidSnapshotShape(item: unknown): item is SavedSnapshot {
  if (!item || typeof item !== 'object') return false;
  const s = item as Partial<SavedSnapshot>;
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    typeof s.label === 'string' &&
    typeof s.savedUtc === 'string' &&
    Array.isArray(s.hosts) &&
    typeof s.results === 'object' &&
    s.results !== null
  );
}

/** Read all browser-local snapshots sorted newest-first (pinned respected). */
export function listSavedSnapshots(): SavedSnapshot[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidSnapshotShape)
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.savedUtc.localeCompare(a.savedUtc);
      })
      .slice(0, MAX_SAVED_SNAPSHOTS);
  } catch {
    return [];
  }
}

export function getSavedSnapshot(id: string): SavedSnapshot | null {
  return listSavedSnapshots().find((s) => s.id === id) ?? null;
}

export function saveSnapshot(input: {
  isSample?: boolean;
  label?: string;
  sourceName?: string;
  hosts: string[];
  results: Record<string, DomainScanResult>;
  pinned?: boolean;
}): SavedSnapshot | null {
  const entries = Object.values(input.results);
  if (entries.length === 0) return null;

  const savedUtc = new Date().toISOString();
  const savedDateLabel = formatHumanUtcDateTime(savedUtc);
  const hosts = Array.from(
    new Set(
      (input.hosts.length > 0 ? input.hosts : Object.keys(input.results))
        .map(normalizeDomain)
        .filter(Boolean)
    )
  );

  const uniqueVendors = new Set<string>();
  let matchedCount = 0;
  for (const res of entries) {
    if (res.status === 'Match' || res.status === 'Partial match') {
      matchedCount += 1;
    }
    for (const v of getDetectedVendors(res)) {
      uniqueVendors.add(v.name);
    }
  }

  const rollup = computeBatchMaturityRollup(entries);
  const sourceName = input.sourceName?.trim() || 'live-batch';
  const defaultLabel =
    sourceName !== 'manual-list' && sourceName !== 'live-batch'
      ? `${sourceName} (${hosts.length} ${hosts.length === 1 ? 'account' : 'accounts'})`
      : `${hosts.length} ${hosts.length === 1 ? 'account' : 'accounts'} · ${savedDateLabel}`;

  const snapshot: SavedSnapshot = {
    ...(input.isSample ? { isSample: true } : {}),
    id: generateSnapshotId(),
    label: input.label?.trim() || defaultLabel,
    sourceName,
    savedUtc,
    savedDateLabel,
    pinned: Boolean(input.pinned),
    hosts,
    results: compactResultsForStorage(input.results, false),
    summary: {
      accountCount: hosts.length,
      matchedCount,
      uniqueVendorCount: uniqueVendors.size,
      avgAiReadiness: rollup.avgAiReadiness,
      avgEmailAuth: rollup.avgEmailAuth,
      avgSecurityDepth: rollup.avgSecurityDepth,
    },
  };

  const existing = listSavedSnapshots();
  const next = enforceSnapshotCap([snapshot, ...existing]);
  const stored = persistSnapshots(next);
  return stored ? snapshot : null;
}

export function renameSnapshot(id: string, label: string): SavedSnapshot[] {
  const cleanLabel = label.trim();
  const list = listSavedSnapshots();
  if (!cleanLabel) return list;
  const next = list.map((s) => (s.id === id ? { ...s, label: cleanLabel } : s));
  persistSnapshots(next);
  return next;
}

export function togglePinSnapshot(id: string): SavedSnapshot[] {
  const list = listSavedSnapshots();
  const next = list.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
  persistSnapshots(next);
  return listSavedSnapshots();
}

export function deleteSavedSnapshot(id: string): SavedSnapshot[] {
  const next = listSavedSnapshots().filter((s) => s.id !== id);
  persistSnapshots(next);
  return next;
}

export function clearAllSnapshots(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SNAPSHOT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function exportSnapshotsJson(snapshots?: SavedSnapshot[]): string {
  const data = snapshots ?? listSavedSnapshots();
  return JSON.stringify(
    {
      schema: 'bulktechstack-snapshots-v2',
      exportedUtc: formatHumanUtcDateTime(new Date().toISOString()),
      count: data.length,
      snapshots: data,
    },
    null,
    2
  );
}

export function importSnapshotsJson(jsonText: string): {
  imported: number;
  snapshots: SavedSnapshot[];
  error: string | null;
} {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { snapshots?: unknown }).snapshots)
        ? (parsed as { snapshots: unknown[] }).snapshots
        : null;

    if (!rawItems) {
      return {
        imported: 0,
        snapshots: listSavedSnapshots(),
        error: 'Invalid snapshot JSON format. Expected a BulkTechStack snapshot export.',
      };
    }

    const validIncoming = rawItems.filter(isValidSnapshotShape);
    if (validIncoming.length === 0) {
      return {
        imported: 0,
        snapshots: listSavedSnapshots(),
        error: 'No valid snapshot entries found in JSON file.',
      };
    }

    const existing = listSavedSnapshots();
    const byId = new Map<string, SavedSnapshot>();
    for (const snap of existing) byId.set(snap.id, snap);

    let imported = 0;
    for (const snap of validIncoming) {
      const normalized: SavedSnapshot = {
        ...snap,
        savedDateLabel: snap.savedDateLabel || formatHumanUtcDateTime(snap.savedUtc),
      };
      if (!byId.has(normalized.id)) {
        imported += 1;
      }
      byId.set(normalized.id, normalized);
    }

    const merged = Array.from(byId.values()).sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.savedUtc.localeCompare(a.savedUtc);
    });

    const capped = enforceSnapshotCap(merged);
    persistSnapshots(capped);
    return { imported, snapshots: capped, error: null };
  } catch {
    return {
      imported: 0,
      snapshots: listSavedSnapshots(),
      error: 'Could not parse snapshot JSON. Verify the file is valid JSON.',
    };
  }
}

function toResultMap(
  input: Record<string, DomainScanResult> | DomainScanResult[]
): Map<string, DomainScanResult> {
  const map = new Map<string, DomainScanResult>();
  if (Array.isArray(input)) {
    for (const item of input) {
      const key = normalizeDomain(item.normalizedHost || item.host);
      if (key) map.set(key, item);
    }
  } else {
    for (const [k, item] of Object.entries(input)) {
      const key = normalizeDomain(item.normalizedHost || item.host || k);
      if (key) map.set(key, item);
    }
  }
  return map;
}

/**
 * Diff two scan result sets (e.g. saved snapshot vs fresh live scan) across
 * overlapping hosts, reporting added/removed third-party vendors and DMARC/SPF shifts.
 */
export function diffScanResults(
  prev: Record<string, DomainScanResult> | DomainScanResult[],
  curr: Record<string, DomainScanResult> | DomainScanResult[]
): SnapshotDiff {
  const prevMap = toResultMap(prev);
  const currMap = toResultMap(curr);

  const overlappingHosts: string[] = [];
  for (const host of currMap.keys()) {
    if (prevMap.has(host)) overlappingHosts.push(host);
  }
  overlappingHosts.sort();

  const addedVendors: Array<{ host: string; signal: GroupedSignal }> = [];
  const removedVendors: Array<{ host: string; signal: GroupedSignal }> = [];
  const dmarcChanged: Array<{
    host: string;
    before: DomainScanResult['dmarcPolicy'];
    after: DomainScanResult['dmarcPolicy'];
  }> = [];
  const hostDiffs: HostSnapshotDiff[] = [];
  const unchangedHosts: string[] = [];

  for (const host of overlappingHosts) {
    const before = prevMap.get(host)!;
    const after = currMap.get(host)!;

    const beforeVendors = getDetectedVendors(before);
    const afterVendors = getDetectedVendors(after);
    const beforeByName = new Map(beforeVendors.map((v) => [v.name, v]));
    const afterByName = new Map(afterVendors.map((v) => [v.name, v]));

    const hostAdded: GroupedSignal[] = [];
    const hostRemoved: GroupedSignal[] = [];

    for (const v of afterVendors) {
      if (!beforeByName.has(v.name)) {
        hostAdded.push(v);
        addedVendors.push({ host, signal: v });
      }
    }
    for (const v of beforeVendors) {
      if (!afterByName.has(v.name)) {
        hostRemoved.push(v);
        removedVendors.push({ host, signal: v });
      }
    }

    const dmarcShift = before.dmarcPolicy !== after.dmarcPolicy;
    const spfShift = before.hasSpf !== after.hasSpf;
    if (dmarcShift) {
      dmarcChanged.push({
        host,
        before: before.dmarcPolicy,
        after: after.dmarcPolicy,
      });
    }

    const matBefore = computeMaturityScorecard(before);
    const matAfter = computeMaturityScorecard(after);
    const maturityDelta = {
      composite: matAfter.composite - matBefore.composite,
      aiReadiness: matAfter.aiReadiness - matBefore.aiReadiness,
      emailAuthScore: matAfter.emailAuthScore - matBefore.emailAuthScore,
      securityDepth: matAfter.securityDepth - matBefore.securityDepth,
    };

    const hasChanges =
      hostAdded.length > 0 || hostRemoved.length > 0 || dmarcShift || spfShift;

    if (!hasChanges) {
      unchangedHosts.push(host);
    }

    hostDiffs.push({
      host,
      addedVendors: hostAdded,
      removedVendors: hostRemoved,
      dmarcChanged: dmarcShift,
      dmarcBefore: before.dmarcPolicy,
      dmarcAfter: after.dmarcPolicy,
      spfChanged: spfShift,
      maturityDelta,
      hasChanges,
    });
  }

  const changedHostCount = hostDiffs.filter((h) => h.hasChanges).length;
  const unchangedHostCount = unchangedHosts.length;

  const parts: string[] = [];
  if (addedVendors.length > 0) parts.push(`+${addedVendors.length} added`);
  if (removedVendors.length > 0) parts.push(`-${removedVendors.length} removed`);
  if (dmarcChanged.length > 0) parts.push(`${dmarcChanged.length} DMARC shift${dmarcChanged.length === 1 ? '' : 's'}`);

  const headline =
    overlappingHosts.length === 0
      ? 'No overlapping accounts between snapshots.'
      : parts.length === 0
        ? `No DNS stack changes across ${overlappingHosts.length} ${overlappingHosts.length === 1 ? 'account' : 'accounts'}.`
        : `${parts.join(' · ')} across ${changedHostCount} of ${overlappingHosts.length} accounts.`;

  return {
    addedVendors,
    removedVendors,
    dmarcChanged,
    hostDiffs,
    overlappingHosts,
    unchangedHosts,
    summary: {
      totalAdded: addedVendors.length,
      totalRemoved: removedVendors.length,
      totalDmarcChanges: dmarcChanged.length,
      changedHostCount,
      unchangedHostCount,
      headline,
    },
  };
}
