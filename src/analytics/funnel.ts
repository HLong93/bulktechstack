import { useEffect, useMemo, useRef } from 'react';
import { eligibleForFunnel } from './measurement';
import {
  isFunnelHit,
  type FunnelHit,
  type PaywallBridgeSurface,
  type PaywallSurface,
} from './funnelContract';

function permitted() {
  try {
    return eligibleForFunnel();
  } catch { return false; }
}

// One in-memory scope per mounted tool/offer. Never feed the analytics SDK a URL,
// input, DOM node or account. A failed attempt is not replayed on a later visit.
export function createFunnel() {
  const seen = new Set<string>();
  function send(hit: FunnelHit) {
    try {
      if (!permitted() || !isFunnelHit(hit)) return;
      const body = JSON.stringify(hit);
      if (seen.has(body)) return;
      seen.add(body);
      void fetch('/_funnel', {
        method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'no-referrer',
        redirect: 'error', keepalive: true, body,
        headers: { 'X-Shipsite-Analytics-Consent': '1' },
      }).catch(() => {});
    } catch { /* Reporting must never block a scan or purchase. */ }
  }
  return {
    sample: () => send({ v: 1, event: 'sample_demo_click', surface: 'tool' }),
    sample120: () => send({ v: 1, event: 'sample_120_loaded', surface: 'tool' }),
    deliverablePreview: () => send({ v: 1, event: 'deliverable_preview_opened', surface: 'workbench' }),
    watchlistPinned: () => send({ v: 1, event: 'watchlist_pinned_post_scan', surface: 'workbench' }),
    watchlistIcsDownloaded: (surface: 'workbench' | 'watchlist') =>
      send({ v: 1, event: 'watchlist_ics_downloaded', surface }),
    pricing: (surface: 'page' | 'limit' = 'page') =>
      send({ v: 1, event: 'paywall_cta_click', surface, cta_kind: 'nav_pricing_click' }),
    buy: () => send({ v: 1, event: 'paywall_cta_click', surface: 'page', cta_kind: 'buy_cta_click' }),
    bridgeCta: (surface: PaywallBridgeSurface, ctaKind: 'buy_cta_click' | 'free_continue') =>
      send({ v: 1, event: 'paywall_cta_click', surface, cta_kind: ctaKind }),
    impression: (surface: PaywallSurface) => send({ v: 1, event: 'paywall_impression', surface }),
    reset: () => seen.clear(),
  };
}

export function useFunnel(scope: string | symbol) {
  const funnel = useMemo(createFunnel, [scope]);
  useEffect(() => {
    const reset = () => { if (!permitted()) funnel.reset(); };
    window.addEventListener('storage', reset);
    window.addEventListener('bts:analytics-choice', reset);
    window.addEventListener('shipsite:analytics-consent', reset);
    return () => {
      window.removeEventListener('storage', reset);
      window.removeEventListener('bts:analytics-choice', reset);
      window.removeEventListener('shipsite:analytics-consent', reset);
    };
  }, [funnel]);
  return funnel;
}

// Require the offer AND its enabled action to be at least half visible for a
// continuous foreground second. A change of consent starts a fresh interval.
export function observeOffer(offer: Element, action: Element, report: () => void) {
  if (typeof IntersectionObserver === 'undefined') return;
  const visible = new Set<Element>();
  let timer: number | undefined;
  const cancel = () => { window.clearTimeout(timer); timer = undefined; };
  let active = false;
  const observer = new IntersectionObserver(entries => {
    if (!active) return;
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) visible.add(entry.target);
      else { visible.delete(entry.target); cancel(); }
    }
    if (visible.size === 2 && timer === undefined && !action.matches(':disabled') &&
        document.visibilityState === 'visible' && permitted()) {
      timer = window.setTimeout(() => {
        if (active && document.visibilityState === 'visible' && permitted() && !action.matches(':disabled')) report();
      }, 1000);
    }
  }, { threshold: 0.5 });
  function restart() {
    cancel();
    observer.disconnect();
    visible.clear();
    active = document.visibilityState === 'visible' && permitted();
    if (active) {
      observer.observe(offer);
      observer.observe(action);
    }
  }
  const signals = ['storage', 'bts:analytics-choice', 'shipsite:analytics-consent'];
  signals.forEach(name => window.addEventListener(name, restart));
  document.addEventListener('visibilitychange', restart);
  restart();
  return () => {
    active = false;
    cancel();
    observer.disconnect();
    signals.forEach(name => window.removeEventListener(name, restart));
    document.removeEventListener('visibilitychange', restart);
  };
}

export function useOffer(surface: PaywallSurface, available: boolean, instance?: symbol) {
  const funnel = useFunnel(instance ?? surface);
  const offer = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!available || !offer.current || !action.current) return;
    return observeOffer(offer.current, action.current, () => funnel.impression(surface));
  }, [available, surface, funnel]);
  return { offer, action, funnel };
}
