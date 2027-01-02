export const WATCHLIST_RESWEEP_ICS_FILENAME = 'bulktechstack-watchlist-resweep-30d.ics';
export const WATCHLIST_RESWEEP_URL =
  'https://bulktechstack.com/csv-tech-stack-checker/?view=watchlist';

const RESWEEP_DAYS_AHEAD = 30;
const RESWEEP_EVENT_MINUTES = 15;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatUtcIcsDateTime(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function formatUtcDateKey(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}`
  );
}

/**
 * Generates a 100% browser-local RFC 5545 calendar reminder 30 days ahead.
 * Privacy contract: NEVER writes target domains, hostnames, or CRM Account IDs
 * into the .ics file—only the aggregate pinned account count.
 */
export function buildWatchlistResweepIcs(
  pinnedCount: number,
  now: Date = new Date()
): string {
  const safeCount = Number.isFinite(pinnedCount)
    ? Math.max(1, Math.min(50, Math.floor(pinnedCount)))
    : 1;
  const accountLabel = safeCount === 1 ? 'account' : 'accounts';

  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + RESWEEP_DAYS_AHEAD,
      9,
      0,
      0
    )
  );
  const end = new Date(start.getTime() + RESWEEP_EVENT_MINUTES * 60 * 1000);

  const dtStamp = formatUtcIcsDateTime(now);
  const dtStart = formatUtcIcsDateTime(start);
  const dtEnd = formatUtcIcsDateTime(end);
  const uid = `bts-watchlist-resweep-${formatUtcDateKey(start)}-${safeCount}@bulktechstack.com`;

  const summary = `Re-sweep BulkTechStack Watchlist (${safeCount} ${accountLabel}) for DNS & mail-auth drift`;
  const description =
    `Open your browser-local BulkTechStack Watchlist to run a 2-check anti-flake DNS re-sweep for vendor churn, DMARC changes, or SPF 10-lookup overflow.\\n` +
    `Link: ${WATCHLIST_RESWEEP_URL}\\n` +
    `Note: Watchlist entries are stored locally in your browser (zero server storage).`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BulkTechStack//Watchlist Re-Sweep//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `URL:${WATCHLIST_RESWEEP_URL}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Triggers a local browser download of the RFC 5545 .ics reminder with zero
 * network calls and immediate object URL cleanup.
 */
export function downloadWatchlistResweepIcs(
  pinnedCount: number,
  now: Date = new Date()
): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }

  let objectUrl: string | null = null;
  try {
    const icsContent = buildWatchlistResweepIcs(pinnedCount, now);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = WATCHLIST_RESWEEP_ICS_FILENAME;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
