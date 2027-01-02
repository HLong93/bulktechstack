// HLO-379 v1 + HLO-1270 + HLO-1271: mutually exclusive intent events, never extra hits.
// A sample is never a real task. The browser has no order or redirect event.
export type PaywallSurface =
  | 'page'
  | 'limit'
  | 'ai_brief'
  | 'deliverable_preview'
  | 'watchlist_resweep';
export type PaywallBridgeSurface =
  | 'ai_brief'
  | 'deliverable_preview'
  | 'watchlist_resweep';

export type FunnelHit =
  | { v: 1; event: 'sample_demo_click'; surface: 'tool' }
  | { v: 1; event: 'sample_120_loaded'; surface: 'tool' }
  | { v: 1; event: 'deliverable_preview_opened'; surface: 'workbench' }
  | { v: 1; event: 'watchlist_pinned_post_scan'; surface: 'workbench' }
  | { v: 1; event: 'watchlist_ics_downloaded'; surface: 'workbench' | 'watchlist' }
  | { v: 1; event: 'paywall_impression'; surface: PaywallSurface }
  | { v: 1; event: 'paywall_cta_click'; surface: 'page' | 'limit'; cta_kind: 'nav_pricing_click' }
  | { v: 1; event: 'paywall_cta_click'; surface: 'page'; cta_kind: 'buy_cta_click' }
  | {
      v: 1;
      event: 'paywall_cta_click';
      surface: PaywallBridgeSurface;
      cta_kind: 'buy_cta_click' | 'free_continue';
    };

const PAYWALL_SURFACES = new Set<string>([
  'page',
  'limit',
  'ai_brief',
  'deliverable_preview',
  'watchlist_resweep',
]);
const BRIDGE_SURFACES = new Set<string>([
  'ai_brief',
  'deliverable_preview',
  'watchlist_resweep',
]);

export function isFunnelHit(value: unknown): value is FunnelHit {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const hit = value as Record<string, unknown>;
  const keys = Object.keys(hit);
  if (hit.v !== 1 || !['v', 'event', 'surface'].every(key => keys.includes(key))) return false;
  if (hit.event === 'sample_demo_click' || hit.event === 'sample_120_loaded') {
    return hit.surface === 'tool' && keys.length === 3;
  }
  if (hit.event === 'deliverable_preview_opened' || hit.event === 'watchlist_pinned_post_scan') {
    return hit.surface === 'workbench' && keys.length === 3;
  }
  if (hit.event === 'watchlist_ics_downloaded') {
    return (hit.surface === 'workbench' || hit.surface === 'watchlist') && keys.length === 3;
  }
  if (typeof hit.surface !== 'string' || !PAYWALL_SURFACES.has(hit.surface)) return false;
  if (hit.event === 'paywall_impression') return keys.length === 3;
  if (hit.event !== 'paywall_cta_click' || keys.length !== 4 || !keys.includes('cta_kind')) {
    return false;
  }
  if (BRIDGE_SURFACES.has(hit.surface)) {
    return hit.cta_kind === 'buy_cta_click' || hit.cta_kind === 'free_continue';
  }
  return (
    hit.cta_kind === 'nav_pricing_click' ||
    (hit.cta_kind === 'buy_cta_click' && hit.surface === 'page')
  );
}
