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
 * Formats the Workbench scale-strip lead copy accurately describing 1 upload
 * and 1 unified CSV export across both Free (25 free runs for 250 unique
 * domains) and CSV Pack (1 paid run for 250 unique domains), plus exact
 * remainder disclosure for >250 unique domains.
 */
export function formatWorkbenchPackLead(
  uniqueCount: number,
  deferredCount: number,
  freeRows: number = FREE_ROWS,
  packRows: number = PACK_ROWS
): string {
  if (deferredCount > 0 && uniqueCount > packRows) {
    const remaining = uniqueCount - packRows;
    return `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. This list has ${uniqueCount} unique domains: 1 paid run covers ${packRows} unique domains, leaving ${remaining} remaining for a follow-up free or paid run.`;
  }

  const freeRunsForPack = Math.ceil(packRows / freeRows);
  return `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. For ${packRows} unique domains, Free takes ${freeRunsForPack} free runs (${freeRows}/run) — CSV Pack finishes all ${packRows} unique domains in 1 paid run.`;
}
