import { FREE_ROWS, PACK_ROWS } from '../credits';

export interface BillingPromptState {
  phase: 'loading' | 'loaded' | 'failed';
  ready: boolean;
  products: readonly string[];
  credits: number;
  opening: boolean;
  returning: boolean;
  receiptStatus?: string;
}

/**
 * Upgrade cards and prompts may only appear when the user's balance has been
 * confirmed as loaded with 0 credits and CSV Pack checkout is actually ready
 * (not while loading, failed, returning from payment, opening checkout, or
 * holding remaining credits).
 */
export function canShowPackUpgrade(billing: BillingPromptState): boolean {
  return (
    billing.phase === 'loaded' &&
    billing.ready &&
    billing.products.includes('csv') &&
    billing.credits === 0 &&
    !billing.opening &&
    !billing.returning &&
    billing.receiptStatus !== 'unknown'
  );
}

/**
 * Formats the InputDock over-limit card copy.
 * - Both Free and CSV Pack use 1 upload and 1 unified CSV export.
 * - For >250 unique domains (e.g., 251), explicitly states 250 in 1 paid run
 *   plus the exact remaining count (e.g., "1 remaining").
 */
export function formatPackLimitCopy(
  uniqueCount: number,
  freeRows: number = FREE_ROWS,
  packRows: number = PACK_ROWS
): string {
  const freeRuns = Math.ceil(uniqueCount / freeRows);
  const freeRunLabel = `${freeRuns} free ${freeRuns === 1 ? 'run' : 'runs'}`;

  if (uniqueCount > packRows) {
    const remaining = uniqueCount - packRows;
    return `Run ${freeRows} at a time for free (${freeRunLabel}; 1 upload, 1 unified export), or resolve ${packRows} unique domains in 1 paid run with CSV Pack (${remaining} remaining for a follow-up free or paid run).`;
  }

  return `Run ${freeRows} at a time for free (${freeRunLabel}; 1 upload, 1 unified export), or resolve all ${uniqueCount} unique domains in 1 paid run with CSV Pack (5 × ${packRows} unique domains, no subscription).`;
}

/**
 * Formats the Workbench scale-strip heading so >250-domain lists (e.g., 251)
 * never claim 1 paid run finishes "all" domains, and explicitly state the
 * remainder.
 */
export function formatWorkbenchPackHeadline(
  uniqueCount: number,
  deferredCount: number,
  isSample: boolean,
  packRows: number = PACK_ROWS
): string {
  if (deferredCount > 0) {
    if (uniqueCount > packRows) {
      const remaining = uniqueCount - packRows;
      return `Resolve ${packRows} of ${uniqueCount} unique domains in 1 paid run (${remaining} remaining)`;
    }
    return `Finish all ${uniqueCount} unique domains in 1 paid run`;
  }
  return isSample
    ? 'Ready to enrich a full CRM export without a subscription?'
    : 'Enriching a larger territory or event list next?';
}

/**
 * Computes remaining free 10-domain runs from unscanned (deferred) unique domains.
 */
export function getRemainingFreeRuns(
  deferredCount: number,
  freeRows: number = FREE_ROWS
): number {
  if (deferredCount <= 0) return 0;
  return Math.ceil(deferredCount / Math.max(1, freeRows));
}

/**
 * Formats the Workbench scale-strip lead copy accurately describing 1 upload
 * and 1 unified CSV export.
 * - When deferredCount > 0, calculates remaining free runs from deferredCount
 *   (unscanned unique domains), never total uniqueCount.
 * - Compares 1 paid run against the whole list (uniqueCount vs packRows),
 *   explicitly disclosing any remainder when uniqueCount > packRows.
 * - When deferredCount <= 0, uses the generic 250-domain comparison example
 *   without claiming remaining unscanned work.
 */
export function formatWorkbenchPackLead(
  uniqueCount: number,
  deferredCount: number,
  freeRows: number = FREE_ROWS,
  packRows: number = PACK_ROWS
): string {
  const safeFreeRows = Math.max(1, freeRows);

  if (deferredCount > 0) {
    const remainingFreeRuns = getRemainingFreeRuns(deferredCount, safeFreeRows);
    const freeRunLabel = `${remainingFreeRuns} free ${remainingFreeRuns === 1 ? 'run' : 'runs'}`;
    const deferredLabel = `${deferredCount} unscanned unique ${deferredCount === 1 ? 'domain' : 'domains'}`;

    if (uniqueCount > packRows) {
      const remaining = uniqueCount - packRows;
      return `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. With ${deferredLabel} left, Free needs ${freeRunLabel} (${safeFreeRows}/run) to finish. This list has ${uniqueCount} unique domains: 1 paid run covers ${packRows} unique domains, leaving ${remaining} remaining for a follow-up free or paid run.`;
    }

    const uniqueLabel = `${uniqueCount} unique ${uniqueCount === 1 ? 'domain' : 'domains'}`;
    return `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. With ${deferredLabel} left, Free needs ${freeRunLabel} (${safeFreeRows}/run) to finish — or CSV Pack covers all ${uniqueLabel} in 1 paid run.`;
  }

  const freeRunsForPack = Math.ceil(packRows / safeFreeRows);
  return `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. For ${packRows} unique domains, Free takes ${freeRunsForPack} free ${freeRunsForPack === 1 ? 'run' : 'runs'} (${safeFreeRows}/run) — CSV Pack finishes all ${packRows} unique domains in 1 paid run.`;
}

/**
 * Exact deliverable-preview formula matching PRD Section 6B & 13:
 * - For deferredCount > 0, calculates remaining free rounds strictly from
 *   deferredCount (so 11 / 37 / 250 / 251 unique domains with 10 scanned yield
 *   1 / 3 / 24 / 25 remaining free rounds respectively).
 * - For uniqueCount > packRows (e.g. 251), discloses 250/run + remainder explicitly.
 */
export function formatDeliverablePackSummary(
  uniqueCount: number,
  deferredCount: number,
  freeRows: number = FREE_ROWS,
  packRows: number = PACK_ROWS
): string {
  const safeFreeRows = Math.max(1, freeRows);
  if (deferredCount <= 0) {
    const freeRunsForPack = Math.ceil(packRows / safeFreeRows);
    return `${uniqueCount} unique domains resolved · For ${packRows} unique domains: ${freeRunsForPack} free rounds vs. 1 paid batch credit (up to ${packRows}/run).`;
  }
  const remainingFreeRuns = getRemainingFreeRuns(deferredCount, safeFreeRows);
  const roundLabel = remainingFreeRuns === 1 ? 'manual free round' : 'manual free rounds';
  if (uniqueCount > packRows) {
    const remainder = uniqueCount - packRows;
    return `${uniqueCount} unique domains → ${remainingFreeRuns} more ${roundLabel} vs. 1 paid batch credit (${packRows}/run, ${remainder} remaining)`;
  }
  return `${uniqueCount} unique domains → ${remainingFreeRuns} more ${roundLabel} vs. 1 paid batch credit (up to ${packRows}/run)`;
}
