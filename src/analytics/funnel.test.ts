import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFunnel, observeOffer } from './funnel';

function browser(choice: string | null = 'yes') {
  const win = Object.assign(new EventTarget(), {
    location: new URL('https://bulktechstack.com/?scan=private.example'),
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
    __shipsiteAnalyticsConsent: true, __SHIPSITE_ANALYTICS_CONSENT__: true,
    __shipsiteProbe: false, __btsAnalyticsChoice: true, doNotTrack: '',
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const nav = { webdriver: false, userAgent: 'Browser', doNotTrack: '', globalPrivacyControl: false };
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'analytics-choice-v3' ? choice : null });
  vi.stubGlobal('fetch', fetch);
  return { win, nav, doc, fetch, choose(value: string) {
    choice = value;
    win.dispatchEvent(new Event('bts:analytics-choice'));
  } };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('CSV Pack funnel', () => {
  it('uses only mutually exclusive enum hits and drops duplicate attempts, even when delivery fails', () => {
    const { fetch } = browser();
    fetch.mockRejectedValueOnce(new Error('no network'));
    const f = createFunnel();
    for (let i = 0; i < 2; i++) {
      f.sample();
      f.sample120();
      f.deliverablePreview();
      f.watchlistPinned();
      f.watchlistIcsDownloaded('workbench');
      f.watchlistIcsDownloaded('watchlist');
      f.pricing();
      f.pricing('limit');
      f.buy();
      f.bridgeCta('ai_brief', 'buy_cta_click');
      f.bridgeCta('ai_brief', 'free_continue');
      f.bridgeCta('deliverable_preview', 'buy_cta_click');
      f.bridgeCta('deliverable_preview', 'free_continue');
      f.bridgeCta('watchlist_resweep', 'buy_cta_click');
      f.bridgeCta('watchlist_resweep', 'free_continue');
      f.impression('watchlist_resweep');
    }
    expect(fetch.mock.calls.map(([url, init]) => {
      expect(url).toBe('/_funnel');
      expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', mode: 'same-origin',
        method: 'POST', referrerPolicy: 'no-referrer', headers: { 'X-Shipsite-Analytics-Consent': '1' } });
      return JSON.parse(String(init.body));
    })).toEqual([
      { v: 1, event: 'sample_demo_click', surface: 'tool' },
      { v: 1, event: 'sample_120_loaded', surface: 'tool' },
      { v: 1, event: 'deliverable_preview_opened', surface: 'workbench' },
      { v: 1, event: 'watchlist_pinned_post_scan', surface: 'workbench' },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'workbench' },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'watchlist' },
      { v: 1, event: 'paywall_cta_click', surface: 'page', cta_kind: 'nav_pricing_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'limit', cta_kind: 'nav_pricing_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'page', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'ai_brief', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'ai_brief', cta_kind: 'free_continue' },
      { v: 1, event: 'paywall_cta_click', surface: 'deliverable_preview', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'deliverable_preview', cta_kind: 'free_continue' },
      { v: 1, event: 'paywall_cta_click', surface: 'watchlist_resweep', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'watchlist_resweep', cta_kind: 'free_continue' },
      { v: 1, event: 'paywall_impression', surface: 'watchlist_resweep' },
    ]);
    expect(JSON.stringify(fetch.mock.calls)).not.toContain('private.example');
  });

  it('never replays early actions, or sends after rejection, withdrawal, GPC, DNT, QA or on previews', () => {
    const { win, nav, fetch, choose } = browser(null);
    const f = createFunnel();
    f.sample(); choose('no'); f.buy(); choose('yes');
    win.__shipsiteAnalyticsConsent = false; f.sample(); win.__shipsiteAnalyticsConsent = true;
    win.__SHIPSITE_ANALYTICS_CONSENT__ = false; f.sample(); win.__SHIPSITE_ANALYTICS_CONSENT__ = true;
    win.__btsAnalyticsChoice = false; f.sample(); win.__btsAnalyticsChoice = true;
    nav.globalPrivacyControl = true; f.sample(); nav.globalPrivacyControl = false;
    nav.doNotTrack = 'yes'; f.sample(); nav.doNotTrack = '';
    win.doNotTrack = '1'; f.buy(); win.doNotTrack = '';
    nav.webdriver = true; f.sample(); nav.webdriver = false;
    win.__shipsiteProbe = true; f.sample(); win.__shipsiteProbe = false;
    const origin = win.location;
    win.location = new URL('https://preview.example'); f.sample(); win.location = origin;
    expect(fetch).not.toHaveBeenCalled();
    f.pricing(); choose('no'); f.buy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('requires both halves continuously visible, resets on hiding/withdrawal, cancels on cleanup', () => {
    vi.useFakeTimers();
    const { doc, choose, fetch } = browser();
    const offer = new EventTarget() as Element;
    const action = Object.assign(new EventTarget(), { matches: () => false }) as unknown as Element;
    let entries!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { entries = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    const frame = (ratio = 0.5) => entries([offer, action].map((target, i) => ({
      target, isIntersecting: true, intersectionRatio: i ? ratio : 0.5,
    } as IntersectionObserverEntry)), {} as IntersectionObserver);
    const f = createFunnel();
    const stop = observeOffer(offer, action, () => f.impression('page'));
    frame(0.49); vi.advanceTimersByTime(1200);
    frame(); vi.advanceTimersByTime(999); frame(0.4); vi.advanceTimersByTime(500);
    frame(); vi.advanceTimersByTime(900); doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(2000);
    doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange'));
    frame(); vi.advanceTimersByTime(950); choose('no'); vi.advanceTimersByTime(2000);
    choose('yes'); frame(); vi.advanceTimersByTime(999);
    expect(fetch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); frame(0); frame(); vi.advanceTimersByTime(1200);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ v: 1, event: 'paywall_impression', surface: 'page' });
    f.reset(); frame(0); frame(); stop?.(); frame(); vi.advanceTimersByTime(2000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
  });
});
