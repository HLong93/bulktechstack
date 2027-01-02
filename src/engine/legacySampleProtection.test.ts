// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { clearDohCache } from './domainSignals';
import { PricingPage } from '../pages/PricingPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface MountedHarness {
  container: HTMLDivElement;
  root: Root;
  unmount: () => Promise<void>;
}

const dohRequests: string[] = [];

function createMockDohResponse(url: string): Response {
  dohRequests.push(url);
  const parsed = new URL(url);
  const name = (parsed.searchParams.get('name') ?? '').toLowerCase();
  const type = (parsed.searchParams.get('type') ?? 'TXT').toUpperCase();

  let answers: Array<{ name: string; type: number; TTL: number; data: string }> = [];
  if (type === 'MX') {
    answers = [{ name, type: 15, TTL: 300, data: '10 aspmx.l.google.com.' }];
  } else if (type === 'TXT') {
    if (name.startsWith('_dmarc.')) {
      answers = [{ name, type: 16, TTL: 300, data: '"v=DMARC1; p=reject;"' }];
    } else {
      answers = [
        { name, type: 16, TTL: 300, data: '"v=spf1 include:_spf.google.com ~all"' },
        { name, type: 16, TTL: 300, data: '"google-site-verification=mocktoken123"' },
      ];
    }
  } else if (type === 'NS') {
    answers = [{ name, type: 2, TTL: 300, data: 'ns1.cloudflare.com.' }];
  } else if (type === 'CAA') {
    answers = [{ name, type: 257, TTL: 300, data: '0 issue "letsencrypt.org"' }];
  }

  return new Response(
    JSON.stringify({
      Status: 0,
      Answer: answers,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/dns-json' },
    }
  );
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const buttons = Array.from(container.querySelectorAll('button'));
  const found = buttons.find((btn) => btn.textContent?.replace(/\s+/g, ' ').trim().includes(text));
  if (!found) {
    throw new Error(`Button containing "${text}" not found`);
  }
  return found;
}

function findLinkByHref(container: HTMLElement, href: string): HTMLAnchorElement {
  const links = Array.from(container.querySelectorAll('a'));
  const found = links.find((link) => link.getAttribute('href') === href);
  if (!found) {
    throw new Error(`Link with href="${href}" not found`);
  }
  return found;
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  descriptor?.set?.call(textarea, value);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  textarea.dispatchEvent(new Event('change', { bubbles: true }));
}

async function flushUi(ms = 30): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, ms));
  });
}

async function mountAppAt(path: string): Promise<MountedHarness> {
  window.history.replaceState({}, '', path);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(App));
  });
  const deadline = Date.now() + 10000;
  do {
    await flushUi(40);
  } while (container.querySelector('[aria-busy="true"]') && Date.now() < deadline);
  return {
    container,
    root,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

async function uploadCsvInStudio(container: HTMLElement, filename: string, csvText: string): Promise<void> {
  const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!fileInput) {
    throw new Error('File input not found');
  }
  const encoded = new TextEncoder().encode(csvText);
  const file = new File([encoded], filename, { type: 'text/csv' });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength),
  });
  Object.defineProperty(fileInput, 'files', {
    configurable: true,
    value: [file],
  });
  await act(async () => {
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flushUi(60);
}

async function selectDomainColumn(container: HTMLElement, columnLabel: string): Promise<void> {
  const trigger = container.querySelector<HTMLButtonElement>('.csv-col-map button[aria-haspopup="listbox"]');
  if (!trigger) {
    throw new Error('Domain column GlassSelect trigger not found');
  }
  await act(async () => {
    trigger.click();
  });
  await flushUi(20);
  const options = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="option"]'));
  const target = options.find((opt) => opt.textContent?.includes(columnLabel));
  if (!target) {
    throw new Error(`Column option "${columnLabel}" not found`);
  }
  await act(async () => {
    target.click();
  });
  await flushUi(40);
}

let mounted: MountedHarness | null = null;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  clearDohCache();
  dohRequests.length = 0;
  window.localStorage.clear();
  window.sessionStorage.clear();

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
    MockResizeObserver;

  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/api/pay/plan')) {
      return new Response(
        JSON.stringify({
          products: ['csv'],
          grants: [],
          access: [],
          credits: 0,
          ready: true,
          mode: 'live',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('dns.google/resolve') || url.includes('cloudflare-dns.com/dns-query')) {
      return createMockDohResponse(url);
    }
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
});

afterEach(async () => {
  if (mounted) {
    await mounted.unmount();
    mounted = null;
  }
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('HLO-752 P1: PricingPage Open in CSV Studio navigation gate', () => {
  it('does not navigate when onLoadSampleCsv returns false, avoids double navigation on true, and navigates when omitted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const onNavigate = vi.fn();
    const onLoadCancelled = vi.fn(() => false);

    await act(async () => {
      root.render(
        createElement(PricingPage, {
          onNavigate,
          onLoadSampleCsv: onLoadCancelled,
        })
      );
    });

    await act(async () => {
      findButtonByText(container, 'Open in CSV Studio').click();
    });
    expect(onLoadCancelled).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    const onLoadHandled = vi.fn(() => true);
    await act(async () => {
      root.render(
        createElement(PricingPage, {
          onNavigate,
          onLoadSampleCsv: onLoadHandled,
        })
      );
    });

    await act(async () => {
      findButtonByText(container, 'Open in CSV Studio').click();
    });
    expect(onLoadHandled).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    await act(async () => {
      root.render(createElement(PricingPage, { onNavigate }));
    });
    await act(async () => {
      findButtonByText(container, 'Open in CSV Studio').click();
    });
    expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});

describe('HLO-752 P1: Studio Load 4-row sample & Pricing Open in CSV Studio edit-state protection', () => {
  it('loads 4-row sample in 1 click without confirm when no custom work exists (Studio and Pricing)', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    // 1) Studio untouched default snapshot -> 1-click load without confirm
    mounted = await mountAppAt('/csv-tech-stack-checker/');
    dohRequests.length = 0;

    await act(async () => {
      findButtonByText(mounted!.container, 'Load 4-row sample').click();
    });
    await flushUi(180);

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/csv-tech-stack-checker/');
    expect(mounted.container.textContent).toContain('crm-dup-test.csv · 4 rows');
    expect(mounted.container.textContent).toContain('A21');
    expect(mounted.container.textContent).toContain('D48');
    expect(dohRequests.length).toBeGreaterThan(0);

    await mounted.unmount();
    mounted = null;

    // 2) Pricing untouched default snapshot -> 1-click load & navigate to Studio without confirm
    clearDohCache();
    mounted = await mountAppAt('/pricing/');
    dohRequests.length = 0;

    await act(async () => {
      findButtonByText(mounted!.container, 'Open in CSV Studio').click();
    });
    await flushUi(180);

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/csv-tech-stack-checker/');
    expect(mounted.container.textContent).toContain('crm-dup-test.csv · 4 rows');
    expect(dohRequests.length).toBeGreaterThan(0);
  }, 15_000);

  it('protects manual edited domains on Studio and across Pricing on cancel, and replaces on confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    mounted = await mountAppAt('/csv-tech-stack-checker/');

    const textarea = mounted.container.querySelector<HTMLTextAreaElement>('#bts-domains-textarea');
    expect(textarea).not.toBeNull();

    await act(async () => {
      setTextareaValue(textarea!, 'acme.example\nwidget.example');
    });
    await flushUi(30);
    dohRequests.length = 0;

    // Studio Cancel: no query, list untouched
    await act(async () => {
      findButtonByText(mounted!.container, 'Load 4-row sample').click();
    });
    await flushUi(80);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(dohRequests).toHaveLength(0);
    expect(
      mounted.container.querySelector<HTMLTextAreaElement>('#bts-domains-textarea')?.value
    ).toBe('acme.example\nwidget.example');
    expect(mounted.container.textContent).not.toContain('crm-dup-test.csv');

    // Navigate to Pricing -> Cancel: stays on /pricing/, zero queries, list still intact
    await act(async () => {
      findLinkByHref(mounted!.container, '/pricing/').click();
    });
    await flushUi(50);
    expect(window.location.pathname).toBe('/pricing/');

    await act(async () => {
      findButtonByText(mounted!.container, 'Open in CSV Studio').click();
    });
    await flushUi(80);

    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(window.location.pathname).toBe('/pricing/');
    expect(dohRequests).toHaveLength(0);

    // Return to Studio to prove manual list survived cross-page cancel untouched
    await act(async () => {
      findLinkByHref(mounted!.container, '/csv-tech-stack-checker/').click();
    });
    await flushUi(50);
    expect(
      mounted.container.querySelector<HTMLTextAreaElement>('#bts-domains-textarea')?.value
    ).toBe('acme.example\nwidget.example');

    // Return to Pricing -> Confirm: navigates to Studio and loads 4-row sample
    await act(async () => {
      findLinkByHref(mounted!.container, '/pricing/').click();
    });
    await flushUi(50);

    confirmSpy.mockReturnValueOnce(true);
    await act(async () => {
      findButtonByText(mounted!.container, 'Open in CSV Studio').click();
    });
    await flushUi(180);

    expect(confirmSpy).toHaveBeenCalledTimes(3);
    expect(window.location.pathname).toBe('/csv-tech-stack-checker/');
    expect(mounted.container.textContent).toContain('crm-dup-test.csv · 4 rows');
    expect(dohRequests.length).toBeGreaterThan(0);
  }, 15_000);

  it('protects uploaded CSV with Account ID & remapped column on Studio and across Pricing on cancel, and replaces on confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    mounted = await mountAppAt('/csv-tech-stack-checker/');

    const customCsv = [
      'Account ID,Company,Primary Domain,Backup Domain',
      'ACC-701,Northstar Ops,northstar.example,alt-northstar.example',
      'ACC-702,Helios Cloud,helios.example,alt-helios.example',
      'ACC-703,Northstar EU,northstar.example,alt-northstar.example',
    ].join('\n');

    await uploadCsvInStudio(mounted.container, 'custom-accounts.csv', customCsv);
    expect(mounted.container.textContent).toContain('custom-accounts.csv · 3 rows');
    expect(mounted.container.textContent).toContain('ACC-701');
    expect(mounted.container.textContent).toContain('northstar.example');

    // Remap Domain column to Backup Domain
    await selectDomainColumn(mounted.container, 'Backup Domain');
    expect(mounted.container.textContent).toContain('alt-northstar.example');
    expect(mounted.container.textContent).toContain('Mapped domain column to "Backup Domain"');

    // Run live scan so non-sample results also exist and must remain untouched on cancel
    dohRequests.length = 0;
    await act(async () => {
      findButtonByText(mounted!.container, 'Resolve 2 unique hosts').click();
    });
    await flushUi(200);
    expect(dohRequests.length).toBeGreaterThan(0);
    const baselineTextAfterScan = mounted.container.textContent ?? '';
    expect(baselineTextAfterScan).toContain('alt-northstar.example');
    expect(baselineTextAfterScan).toContain('ACC-701');

    // Reset DoH counter and test Studio Cancel
    dohRequests.length = 0;
    await act(async () => {
      findButtonByText(mounted!.container, 'Load 4-row sample').click();
    });
    await flushUi(80);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(dohRequests).toHaveLength(0);
    expect(mounted.container.textContent).toContain('custom-accounts.csv · 3 rows');
    expect(mounted.container.textContent).toContain('ACC-701');
    expect(mounted.container.textContent).toContain('alt-northstar.example');
    expect(
      mounted.container.querySelector('.csv-col-map button[aria-haspopup="listbox"]')?.textContent
    ).toContain('Backup Domain');

    // Navigate to Pricing -> Cancel: stays on /pricing/, zero queries
    await act(async () => {
      findLinkByHref(mounted!.container, '/pricing/').click();
    });
    await flushUi(50);
    expect(window.location.pathname).toBe('/pricing/');

    await act(async () => {
      findButtonByText(mounted!.container, 'Open in CSV Studio').click();
    });
    await flushUi(80);

    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(window.location.pathname).toBe('/pricing/');
    expect(dohRequests).toHaveLength(0);

    // Return to Studio: file, Account IDs, Backup Domain mapping, and scan results all intact
    await act(async () => {
      findLinkByHref(mounted!.container, '/csv-tech-stack-checker/').click();
    });
    await flushUi(50);
    expect(mounted.container.textContent).toContain('custom-accounts.csv · 3 rows');
    expect(mounted.container.textContent).toContain('ACC-701');
    expect(mounted.container.textContent).toContain('ACC-703');
    expect(mounted.container.textContent).toContain('alt-northstar.example');
    expect(
      mounted.container.querySelector('.csv-col-map button[aria-haspopup="listbox"]')?.textContent
    ).toContain('Backup Domain');

    // Now confirm on Studio Load 4-row sample -> replaces with crm-dup-test.csv
    confirmSpy.mockReturnValueOnce(true);
    await act(async () => {
      findButtonByText(mounted!.container, 'Load 4-row sample').click();
    });
    await flushUi(200);

    expect(confirmSpy).toHaveBeenCalledTimes(3);
    expect(mounted.container.textContent).toContain('crm-dup-test.csv · 4 rows');
    expect(mounted.container.textContent).toContain('A21');
    expect(mounted.container.textContent).toContain('D48');
    expect(
      mounted.container.querySelector('.csv-col-map button[aria-haspopup="listbox"]')?.textContent
    ).toContain('Domain');
    expect(dohRequests.length).toBeGreaterThan(0);
  }, 15_000);
});
