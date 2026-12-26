import type {
  BatchRow,
  DomainScanResult,
  DomainStatus,
  SpfAuditStatus,
} from '../../engine/types';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Human-readable UTC date without raw ISO T..Z strings. */
export function formatUtcDate(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date UTC';
  const day = parsed.getUTCDate();
  const month = MONTH_NAMES[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  return `${month} ${day}, ${year} UTC`;
}

/** Human-readable UTC date + HH:MM without raw ISO T..Z strings. */
export function formatUtcDateTime(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date UTC';
  const day = parsed.getUTCDate();
  const month = MONTH_NAMES[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  const hh = String(parsed.getUTCHours()).padStart(2, '0');
  const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
  return `${month} ${day}, ${year} ${hh}:${mm} UTC`;
}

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

export async function copyTextReliable(text: string): Promise<boolean> {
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

export function triggerJsonDownload(jsonText: string, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function signedDelta(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `${n}`;
  return '0';
}

export function dmarcPillClass(policy: DomainScanResult['dmarcPolicy']): string {
  if (policy === 'p=reject') return 'wb-auth-pill is-reject';
  if (policy === 'p=quarantine') return 'wb-auth-pill is-quarantine';
  return 'wb-auth-pill is-none';
}

export function spfBadgeClass(status: SpfAuditStatus): string {
  if (status === 'safe') return 'wb-spf-badge is-safe';
  if (status === 'warning') return 'wb-spf-badge is-warn';
  if (status === 'overflow') return 'wb-spf-badge is-over';
  return 'wb-spf-badge is-missing';
}

export function spfStatusLabel(status: SpfAuditStatus): string {
  if (status === 'safe') return 'Safe';
  if (status === 'warning') return 'Warning';
  if (status === 'overflow') return 'Overflow';
  return 'Missing';
}

export function resolveRowStatus(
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

export function statusBadgeInfo(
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
