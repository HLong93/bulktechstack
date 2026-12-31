import { afterEach, describe, expect, it, vi } from 'vitest';

const production = 'https://bulktechstack.com';

async function setup(options: {
  origin?: string;
  search?: string;
  referrer?: string;
  navigation?: string;
  webdriver?: boolean;
  dnt?: string;
  gpc?: boolean;
  consent?: boolean;
  choice?: 'yes' | 'no' | null;
  version?: string;
  htmlVersion?: string;
} = {}) {
  vi.resetModules();
  const origin = options.origin ?? production;
  const location = new URL(origin + '/' + (options.search ?? ''));
  const scripts: Array<{ src: string; attributes: Record<string, string> }> = [];
  const win = Object.assign(new EventTarget(), {
    location,
    __shipsiteAnalyticsConsent: options.consent,
    __SHIPSITE_EVENT_VERSION__: options.version,
    gtag: vi.fn(), plausible: vi.fn(), clarity: vi.fn(),
  });
  const doc = Object.assign(new EventTarget(), {
    documentElement: { dataset: options.htmlVersion ? { shipsiteVersionId: options.htmlVersion } : {} },
    referrer: options.referrer ?? '', visibilityState: 'visible',
    querySelector: (selector: string) => selector.startsWith('script') ? scripts[0] ?? null : null,
    createElement: (tag: string) => {
      expect(tag).toBe('script');
      const attributes: Record<string, string> = {};
      return { src: '', attributes, setAttribute: (key: string, value: string) => { attributes[key] = value; } };
    },
    head: { appendChild: (script: typeof scripts[number]) => scripts.push(script) },
  });
  const requests: Array<{ name: string; path: string; props: Record<string, unknown>; sid: string }> = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== '/api/_site/events') throw new Error('Settings unavailable');
    requests.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 204 });
  });
  const store = new Map<string, string>();
  vi.stubGlobal('window', win);
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'analytics-choice-v3'
    ? (options.choice === undefined ? 'yes' : options.choice) : null });
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', {
    webdriver: options.webdriver ?? false, userAgent: 'Browser',
    doNotTrack: options.dnt, globalPrivacyControl: options.gpc,
  });
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type: options.navigation ?? 'navigate' }] });
  vi.stubGlobal('fetch', fetchMock);
  const helper = await import('./measurement');
  helper.installMeasurement();
  helper.installMeasurement();
  return { helper, scripts, requests, win, fetchMock, sessionStore: store };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('anonymous site measurement', () => {
  it('does not depend on settings, duplicate the loader or reconfigure an existing GA integration', async () => {
    const { helper, scripts, requests, win, fetchMock } = await setup();
    win.gtag('config', 'existing-test-integration');
    await expect(fetchMock('/api/settings')).rejects.toThrow('Settings unavailable');
    helper.pageView('/');
    helper.pageView('/');
    helper.pageView('/compare/');
    helper.pageView('/compare/');
    helper.pageView('/');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe('https://plausible.shipsolo.io/js/script.js');
    expect(scripts[0].attributes['data-domain']).toBe('bulktechstack.com');
    expect(win.gtag.mock.calls.filter(([command]) => command === 'config')).toHaveLength(1);
    expect(requests.map((r) => r.path)).toEqual(['/', '/compare/', '/']);
    expect(requests.map((r) => r.props.entrance)).toEqual([true, undefined, undefined]);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it.each([
    { dnt: '1' }, { gpc: true }, { consent: false }, { choice: null }, { choice: 'no' as const },
    { origin: 'https://www.bulktechstack.com' },
    { origin: 'https://bulktechstack.com.example.org', webdriver: true },
    { origin: 'http://bulktechstack.com' },
    { origin: 'https://unverified.example.org', webdriver: true },
  ])('suppresses ineligible measurements: %o', async (options) => {
    const { helper, requests, scripts } = await setup(options);
    helper.pageView('/');
    helper.recordExport();
    expect(requests).toEqual([]);
    expect(scripts).toEqual([]);
  });

  it('counts only the current page on opt-in and drops pending activity on withdrawal', async () => {
    const options = { choice: null as 'yes' | 'no' | null };
    const { helper, win, requests, scripts } = await setup(options);
    helper.pageView('/');
    helper.recordExport();
    expect([requests.length, scripts.length]).toEqual([0, 0]);
    const choose = (choice: 'yes' | 'no') => {
      options.choice = choice;
      win.dispatchEvent(new Event('bts:analytics-choice'));
    };
    choose('yes');
    helper.beginScan(new AbortController().signal)('ok');
    choose('no');
    helper.recordExport();
    choose('yes');
    helper.jobNext('leave');
    expect(requests.map(r => r.name)).toEqual(['page_view', 'task_start', 'task_complete']);
    expect(scripts).toHaveLength(1);
  });

  it('does not attach an in-flight scan to a new consent period', async () => {
    const { helper, requests, win } = await setup();
    helper.pageView('/');
    const finish = helper.beginScan(new AbortController().signal);
    for (const detail of [false, true]) {
      win.dispatchEvent(Object.assign(new Event('shipsite:analytics-consent'), { detail }));
    }
    finish('ok');
    helper.jobNext('leave');
    helper.beginScan(new AbortController().signal)('ok');
    expect(requests.map(r => r.name)).toEqual(['page_view', 'task_start', 'task_start', 'task_complete']);
    expect(requests[2].props).toEqual({});
  });

  it('respects denial before navigation and withdrawal before actions', async () => {
    const { helper, win, scripts, requests } = await setup();
    const consent = (detail: boolean) => win.dispatchEvent(Object.assign(new Event('shipsite:analytics-consent'), { detail }));
    consent(false);
    helper.pageView('/');
    expect(scripts).toHaveLength(0);
    consent(true);
    consent(true);
    expect(scripts).toHaveLength(1);
    consent(false);
    helper.recordExport();
    helper.pageView('/about/');
    expect(requests.map((r) => r.name)).toEqual(['page_view']);
  });

  it('allows synthetic traffic only on the exact configured preview origin, without vendors', async () => {
    const origin = 'https://review.example.org';
    vi.stubEnv('VITE_SHIPSITE_PREVIEW_ORIGIN', origin);
    const ordinary = await setup({ origin });
    ordinary.helper.pageView('/');
    expect(ordinary.requests).toHaveLength(0);
    const probe = await setup({ origin, webdriver: true, version: 'ver_abc123' });
    probe.helper.pageView('/');
    probe.helper.recordExport();
    expect(probe.scripts).toHaveLength(0);
    expect(probe.requests).toHaveLength(2);
    for (const request of probe.requests) {
      expect(request.props).toMatchObject({ probe: 1, site_version_id: 'ver_abc123' });
      expect(request.sid).toBe('');
    }
    expect(probe.win.plausible).not.toHaveBeenCalled();
    expect(probe.win.gtag).not.toHaveBeenCalled();
  });

  it('counts localized homes once, without admitting translated tool paths', async () => {
    const { helper, requests } = await setup({ webdriver: true });
    for (const path of ['/es/', '/es/', '/de/', '/de/pricing/', '/es/nonexistent']) helper.pageView(path);
    expect(requests.map(request => request.path)).toEqual(['/es/', '/de/']);
  });

  it('counts each language root but not unknown subpaths or query values', async () => {
    const { helper, requests } = await setup({ webdriver: true });
    for (const path of ['/fr/', '/ja/', '/pt/']) {
      helper.pageView(path);
      helper.pageView(path + 'nonexistent');
      helper.pageView(path + '?scan=private.example');
    }
    expect(requests.map(r => r.path)).toEqual(['/fr/', '/ja/', '/pt/']);
  });

  it('reads data-shipsite-version-id from documentElement on first-party events', async () => {
    const { helper, requests } = await setup({ htmlVersion: 'ver_bts_abc1234' });
    helper.pageView('/');
    helper.recordExport();
    expect(requests[0].props).toMatchObject({ entrance: true, site_version_id: 'ver_bts_abc1234' });
    expect(requests[1].props).toEqual({ site_version_id: 'ver_bts_abc1234' });
  });

  it('marks production automation and rejects arbitrary path and version values', async () => {
    const { helper, requests } = await setup({ webdriver: true, version: 'https://private.example/?id=123' });
    helper.pageView('/private@example.org');
    helper.pageView('/');
    expect(requests).toEqual([{ name: 'page_view', path: '/', props: { entrance: true, probe: 1 }, sid: '' }]);
  });

  it('limits entrance data to approved campaign labels, never scan inputs, referrers or raw URLs', async () => {
    vi.stubEnv('VITE_SHIPSITE_PLACEMENT_CODES', 'hero_card');
    const { helper, requests, win, scripts } = await setup({
      referrer: 'https://outside.example/private?person=alice',
      search: '?scan=private.example&utm_source=chatgpt.com&utm_medium=social&utm_campaign=launch-2026&utm_content=hero_card&sid=bad',
      version: 'ver_abc',
    });
    helper.pageView('/');
    helper.recordExport();
    expect(requests[0].props).toEqual({ entrance: true, utm_source: 'chatgpt.com', utm_medium: 'social',
      utm_campaign: 'launch-2026', utm_content: 'hero_card', site_version_id: 'ver_abc' });
    expect(requests[1].props).toEqual({ site_version_id: 'ver_abc' });
    expect(JSON.stringify(requests)).not.toMatch(/private|alice|outside|scan=|https:|bad/);
    expect(scripts).toHaveLength(0);
    expect(win.plausible).not.toHaveBeenCalled();
    expect(win.gtag).not.toHaveBeenCalled();
    expect(win.clarity).not.toHaveBeenCalled();
  });

  it.each([
    { referrer: production + '/about/' }, { navigation: 'reload' }, { navigation: 'back_forward' },
  ])('does not attribute an internal or repeated entrance: %o', async (options) => {
    const { helper, requests } = await setup({ ...options, search: '?utm_source=campaign' });
    helper.pageView('/');
    expect(requests[0].props).toEqual({});
  });

  it('drops malformed, duplicate and unapproved attribution', async () => {
    const { helper, requests } = await setup({
      search: '?utm_source=a%40b.com&utm_medium=one&utm_medium=two&utm_campaign=https%3A%2F%2Fexample.com&utm_content=unapproved',
    });
    helper.pageView('/');
    expect(requests[0].props).toEqual({ entrance: true });
  });

  it('records decoder actions on the clean route without query data', async () => {
    const { helper, requests, win } = await setup({ search: '?scan=secret.example&d=private' });
    helper.pageView('/dns-stack-decoder/');
    helper.beginScan(new AbortController().signal, 'another')('ok');
    helper.recordExport();
    expect(requests.map(r => r.name)).toEqual(['page_view', 'task_start', 'task_complete', 'tool_job', 'export']);
    expect(requests.every(r => r.path === '/dns-stack-decoder/')).toBe(true);
    expect(JSON.stringify([requests, win.gtag.mock.calls, win.plausible.mock.calls])).not.toMatch(/secret|private|scan=/);
  });

  it('counts real starts, terminal outcomes and successful exports once per occurrence', async () => {
    const { helper, requests } = await setup();
    helper.pageView('/');
    const first = helper.beginScan(new AbortController().signal);
    first('ok');
    first('ok');
    helper.recordExport();
    const second = helper.beginScan(new AbortController().signal, 'retry');
    second('error', 'timeout');
    second('ok');
    helper.jobNext('retry');
    const controller = new AbortController();
    const stopped = helper.beginScan(controller.signal);
    controller.abort();
    stopped('ok');
    helper.jobNext('leave');
    helper.jobNext('leave');
    expect(requests.map((r) => r.name)).toEqual([
      'page_view', 'task_start', 'task_complete', 'tool_job', 'export',
      'task_start', 'task_error', 'tool_job', 'task_start', 'tool_job',
    ]);
    expect(requests[3].props).toMatchObject({ outcome: 'ok', next: 'download', lane: 'device' });
    expect(requests[5].props.retry).toBe(true);
    expect(requests[6].props.reason).toBe('timeout');
    expect(requests[9].props).toMatchObject({ outcome: 'stopped', next: 'leave' });
  });

  it('tracks CSV Pack offer events with a shared anonymous flow_id, deduplicates per flow, and wipes state on opt-out', async () => {
    const { helper, requests, win, sessionStore } = await setup();
    helper.pageView('/pricing/');
    helper.setOfferEntrySource('limit');
    const ctx = {
      surface: 'pricing_csv_pack' as const,
      moment: 'page' as const,
      offer_id: 'csv' as const,
      variant: 'bts_pack_units_v1' as const,
      path: '/pricing/',
    };
    expect(helper.recordPaywallShown(ctx)).toBe(true);
    expect(helper.recordPaywallShown(ctx)).toBe(false);
    expect(helper.recordCtaClick(ctx)).toBe(true);
    expect(helper.recordCtaClick(ctx)).toBe(false);
    expect(helper.recordAuthRequired(ctx, 'google_signin_required')).toBe(true);
    expect(helper.recordAuthRequired(ctx, 'google_signin_required')).toBe(false);
    expect(helper.recordCheckoutError(ctx, 'cookies_disabled')).toBe(true);
    expect(helper.recordFreeTrialOpen(ctx)).toBe(true);
    expect(helper.recordFreeTrialOpen(ctx)).toBe(false);

    const funnelEvents = requests.filter((r) => r.name !== 'page_view');
    expect(funnelEvents.map((r) => r.name)).toEqual([
      'paywall_shown', 'cta_click', 'auth_required', 'checkout_error', 'free_trial_open',
    ]);
    const flowId = String(funnelEvents[0].props.flow_id);
    expect(flowId).toMatch(/^fl_[a-f0-9]{16}$/);
    for (const evt of funnelEvents) {
      expect(evt.path).toBe('/pricing/');
      expect(evt.sid).toBe('');
      expect(evt.props).toMatchObject({
        surface: 'pricing_csv_pack',
        moment: 'page',
        offer_id: 'csv',
        variant: 'bts_pack_units_v1',
        source: 'limit',
        flow_id: flowId,
      });
    }
    expect(funnelEvents[2].props.reason).toBe('google_signin_required');
    expect(funnelEvents[3].props.reason).toBe('cookies_disabled');
    // Third-party vendors never receive first-party flow_id.
    for (const [, opts] of win.plausible.mock.calls) {
      expect(opts.props).not.toHaveProperty('flow_id');
    }

    // Withdrawing consent clears flow storage and suppresses further events.
    win.dispatchEvent(Object.assign(new Event('shipsite:analytics-consent'), { detail: false }));
    expect(sessionStore.size).toBe(0);
    expect(helper.recordFreeTrialOpen(ctx)).toBe(false);
    expect(requests.filter((r) => r.name !== 'page_view')).toHaveLength(5);
  });

  it('never writes flow storage or sends offer events when consent is denied or DNT/GPC is set', async () => {
    for (const opts of [{ choice: null }, { choice: 'no' as const }, { dnt: '1' }, { gpc: true }]) {
      const { helper, requests, sessionStore } = await setup(opts);
      const ctx = {
        surface: 'pricing_csv_pack' as const,
        moment: 'page' as const,
        offer_id: 'csv' as const,
        variant: 'bts_pack_units_v1' as const,
        path: '/pricing/',
      };
      expect(helper.recordPaywallShown(ctx)).toBe(false);
      expect(helper.recordCtaClick(ctx)).toBe(false);
      expect(helper.recordFreeTrialOpen(ctx)).toBe(false);
      expect(helper.getCheckoutFlowId('csv')).toBeNull();
      expect(requests).toEqual([]);
      expect(sessionStore.size).toBe(0);
    }
  });

  it('enforces same-tab CSV click gating, fixed 30-minute non-renewing TTL, withdrawal cleanup, and duplicate-tab rejection', async () => {
    vi.useFakeTimers();
    const t0 = Date.parse('2026-12-31T02:00:00.000Z');
    vi.setSystemTime(t0);
    const channels = new Set<FakeBroadcastChannel>();
    class FakeBroadcastChannel {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      constructor(public name: string) { channels.add(this); }
      postMessage(data: unknown) {
        for (const peer of channels) {
          if (peer !== this && peer.name === this.name) {
            peer.onmessage?.({ data } as MessageEvent);
          }
        }
      }
      close() { channels.delete(this); }
    }
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);

    const options = { choice: 'yes' as 'yes' | 'no' | null };
    const { helper, win, sessionStore } = await setup(options);
    const ctx = {
      surface: 'pricing_csv_pack' as const,
      moment: 'page' as const,
      offer_id: 'csv' as const,
      variant: 'bts_pack_units_v1' as const,
      path: '/pricing/',
    };

    // paywall_shown alone does NOT authorize checkout flow_id.
    expect(helper.recordPaywallShown(ctx)).toBe(true);
    expect(helper.getCheckoutFlowId('csv')).toBeNull();
    const initialRaw = JSON.parse(sessionStore.get(helper.FLOW_ID_KEY)!);
    expect(initialRaw.expiresAt - initialRaw.createdAt).toBe(helper.FLOW_TTL_MS);

    // Clicking CSV CTA at T+20m authorizes checkout flow_id WITHOUT extending the fixed 30m expiry.
    vi.setSystemTime(t0 + 20 * 60 * 1000);
    expect(helper.recordCtaClick(ctx)).toBe(true);
    const clickedFlowId = helper.getCheckoutFlowId('csv');
    expect(clickedFlowId).toBe(initialRaw.id);
    expect(helper.getCheckoutFlowId('other')).toBeNull();
    const afterClickRaw = JSON.parse(sessionStore.get(helper.FLOW_ID_KEY)!);
    expect(afterClickRaw.createdAt).toBe(t0);
    expect(afterClickRaw.expiresAt).toBe(t0 + 30 * 60 * 1000);

    // Still valid at exact 30m boundary, expired and wiped at 30m + 1ms.
    vi.setSystemTime(t0 + 30 * 60 * 1000);
    expect(helper.getCheckoutFlowId('csv')).toBe(clickedFlowId);
    vi.setSystemTime(t0 + 30 * 60 * 1000 + 1);
    expect(helper.getCheckoutFlowId('csv')).toBeNull();
    expect(sessionStore.size).toBe(0);

    // Withdrawal -> re-consent clears old flow_id completely; fresh click gets a brand-new flow_id.
    expect(helper.recordCtaClick(ctx)).toBe(true);
    const beforeWithdrawId = helper.getCheckoutFlowId('csv');
    expect(beforeWithdrawId).toMatch(/^fl_[a-f0-9]{16}$/);
    expect(beforeWithdrawId).not.toBe(clickedFlowId);

    options.choice = 'no';
    win.dispatchEvent(new Event('bts:analytics-choice'));
    expect(sessionStore.size).toBe(0);
    expect(helper.getCheckoutFlowId('csv')).toBeNull();

    options.choice = 'yes';
    win.dispatchEvent(new Event('bts:analytics-choice'));
    // Re-consenting does NOT restore the pre-withdrawal flow_id.
    expect(helper.getCheckoutFlowId('csv')).toBeNull();

    // Fresh click after re-consent produces a distinct flow_id, and a peer occupied reply invalidates duplicates.
    expect(helper.recordCtaClick(ctx)).toBe(true);
    const reconsentedId = helper.getCheckoutFlowId('csv');
    expect(reconsentedId).toMatch(/^fl_[a-f0-9]{16}$/);
    expect(reconsentedId).not.toBe(beforeWithdrawId);

    const peer = new FakeBroadcastChannel('bts-flow-lock-v1');
    peer.postMessage({ type: 'occupied', id: reconsentedId, from: 'original-tab' });
    expect(helper.getCheckoutFlowId('csv')).toBeNull();
    expect(sessionStore.size).toBe(0);
    peer.close();
    vi.useRealTimers();
  });
});
