// HLO-379 v1: the two clicks are mutually exclusive intents, not extra hits.
// A sample is never a real task. The browser has no order or redirect event.
export type FunnelHit =
  | { v: 1; event: 'sample_demo_click'; surface: 'tool' }
  | { v: 1; event: 'paywall_impression'; surface: 'page' | 'limit' }
  | { v: 1; event: 'paywall_cta_click'; surface: 'page' | 'limit'; cta_kind: 'nav_pricing_click' }
  | { v: 1; event: 'paywall_cta_click'; surface: 'page'; cta_kind: 'buy_cta_click' };

export function isFunnelHit(value: unknown): value is FunnelHit {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const hit = value as Record<string, unknown>;
  const keys = Object.keys(hit);
  if (hit.v !== 1 || !['v', 'event', 'surface'].every(key => keys.includes(key))) return false;
  if (hit.event === 'sample_demo_click') return hit.surface === 'tool' && keys.length === 3;
  if (hit.surface !== 'page' && hit.surface !== 'limit') return false;
  if (hit.event === 'paywall_impression') return keys.length === 3;
  return hit.event === 'paywall_cta_click' && keys.length === 4 && keys.includes('cta_kind') &&
    (hit.cta_kind === 'nav_pricing_click' || (hit.cta_kind === 'buy_cta_click' && hit.surface === 'page'));
}
