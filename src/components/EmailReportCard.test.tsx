// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DomainScanResult, GroupedSignal } from '../engine/types';
import { EmailReportCard } from './EmailReportCard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeGroupedVendor(name: string): GroupedSignal {
  return {
    name,
    category: 'cloud',
    highestConfidence: 'high',
    recordTypes: ['TXT'],
    bestExcerpt: 'v=spf1',
    matchCount: 1,
    excerpts: ['v=spf1'],
    isSelfVerification: false,
    isPolicy: false,
  };
}

function makeSampleResults(): Record<string, DomainScanResult> {
  const vendorNames = [
    'Cloudflare',
    'Google Workspace',
    'HubSpot',
    'Okta',
    'Salesforce',
    'SendGrid',
    'Slack',
    'Stripe',
    'Zendesk',
    'Datadog',
  ];

  return {
    'secret-prospect-one.example': {
      host: 'secret-prospect-one.example',
      normalizedHost: 'secret-prospect-one.example',
      status: 'Match',
      latencyMs: 30,
      resolverUsed: 'cloudflare-dns.com',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: vendorNames.map(makeGroupedVendor),
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2027-01-01T00:00:00.000Z',
      spfAudit: {
        host: 'secret-prospect-one.example',
        rawSpf: 'v=spf1 ...',
        spfRecordCount: 1,
        multipleSpfRecords: false,
        lookupCount: 12,
        maxLookups: 10,
        countsByMechanism: { include: 10, a: 1, mx: 1, ptr: 0, exists: 0, redirect: 0 },
        mechanisms: [],
        qualifier: '~all',
        status: 'overflow',
        findings: [],
        scopeNote: 'Direct top-level count',
      },
    },
    'confidential-account-two.example': {
      host: 'confidential-account-two.example',
      normalizedHost: 'confidential-account-two.example',
      status: 'Match',
      latencyMs: 28,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=quarantine',
      hasSpf: true,
      groupedSignals: [makeGroupedVendor('Cloudflare'), makeGroupedVendor('Google Workspace')],
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2027-01-01T00:00:00.000Z',
    },
  };
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll('button')).find((el) =>
    el.textContent?.includes(text)
  );
  if (!btn) throw new Error(`Button containing "${text}" not found`);
  return btn;
}

describe('BT3: EmailReportCard honest disclosure, response states, and local copy fallback', () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalFetch = globalThis.fetch;
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.fetch = originalFetch;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    });
    vi.restoreAllMocks();
  });

  it('discloses exact summary fields (domains, vendor signals, SPF warnings, up to 8 top vendors, no CRM CSV) without misleading copy', async () => {
    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const lead = container.querySelector('.bts-email-lead')?.textContent ?? '';
    expect(lead.toLowerCase()).toContain('domain');
    expect(lead.toLowerCase()).toContain('vendor signal');
    expect(lead.toLowerCase()).toContain('spf');
    expect(lead.toLowerCase()).toContain('8');
    expect(lead.toLowerCase()).toContain('crm');
    expect(lead).not.toMatch(/Only\b.*counts/i);
    expect(container.textContent).not.toContain('queued for delivery');

    const optIn = container.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(optIn?.checked).toBe(false);
  });

  it('only says Sent when HTTP is ok and payload has ok:true + emailed:true, and keeps exact request schema', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, id: 'lead_1', stored: true, emailed: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/csv-tech-stack-checker/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'sdr@acme.example');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/email-report');
    const body = JSON.parse(String(init.body));
    expect(Object.keys(body).sort()).toEqual(['email', 'marketingOptIn', 'sourcePath', 'summary', 'website']);
    expect(body.summary.hostCount).toBe(2);
    expect(body.summary.vendorSignals).toBe(12);
    expect(body.summary.spfWarnings).toBe(1);
    expect(body.summary.topVendors).toHaveLength(8);
    expect(JSON.stringify(body)).not.toContain('secret-prospect-one.example');
    expect(JSON.stringify(body)).not.toContain('confidential-account-two.example');

    expect(container.textContent).toContain('Sent.');
    expect(container.textContent).not.toContain('queued for delivery');
  });

  it('on stored:true + emailed:false shows honest saved-not-sent notice, visible summary, and non-submit Copy summary without email/domains/CRM columns or duplicate POST', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, id: 'lead_2', stored: true, emailed: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'private-sdr@acme.example');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).toContain(
      "Saved, but the email wasn't sent yet. Export your CSV locally or copy the summary below."
    );
    expect(container.textContent).not.toContain('Sent.');
    expect(container.textContent).not.toContain('queued for delivery');

    const copyBtn = findButtonByText(container, 'Copy summary');
    expect(copyBtn.type).toBe('button');

    const summaryBox = container.querySelector<HTMLTextAreaElement>('textarea[readonly]');
    expect(summaryBox).not.toBeNull();
    const visibleSummary = summaryBox!.value;
    expect(visibleSummary).toContain('2');
    expect(visibleSummary).toContain('12');
    expect(visibleSummary).toContain('1');
    expect(visibleSummary).toContain('Cloudflare');
    expect(visibleSummary).not.toContain('private-sdr@acme.example');
    expect(visibleSummary).not.toContain('secret-prospect-one.example');
    expect(visibleSummary).not.toContain('confidential-account-two.example');

    await act(async () => {
      copyBtn.click();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0];
    expect(copied).toBe(visibleSummary);
    expect(copied).not.toContain('private-sdr@acme.example');
    expect(copied).not.toContain('secret-prospect-one.example');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('allows manual text selection without claiming Copied when clipboard API is disabled', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, id: 'lead_3', stored: true, emailed: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')) },
    });
    const execMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execMock,
    });

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'ops@acme.example');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const copyBtn = findButtonByText(container, 'Copy summary');
    await act(async () => {
      copyBtn.click();
    });

    const summaryBox = container.querySelector<HTMLTextAreaElement>('textarea[readonly]')!;
    expect(summaryBox.readOnly).toBe(true);
    expect(container.textContent).not.toContain('Copied');
    expect(container.textContent?.toLowerCase()).toContain('select');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does NOT claim Saved or Sent when stored is unconfirmed (e.g. { ok: true, emailed: false }), and shows local fallback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, emailed: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'ops@acme.example');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).not.toContain('Saved');
    expect(container.textContent).not.toContain('Sent.');
    expect(container.textContent).not.toContain('queued for delivery');
    expect(container.textContent?.toLowerCase()).toContain("wasn't sent");
    expect(findButtonByText(container, 'Copy summary').type).toBe('button');
    expect(container.querySelector('textarea[readonly]')).not.toBeNull();
  });

  it('does not report success on HTTP errors or network failure and supports retrying', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, emailed: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, id: 'lead_ok', stored: true, emailed: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'retry@acme.example');
    });

    // Attempt 1: HTTP 503 -> error, never Sent/Saved, email kept for retry
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.textContent).not.toContain('Sent.');
    expect(container.textContent).not.toContain('Saved');
    expect(input.value).toBe('retry@acme.example');

    // Attempt 2: Network failure -> error, email still kept for retry
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Network error');
    expect(input.value).toBe('retry@acme.example');

    // Attempt 3: Success -> Sent
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Sent.');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('clears stale local fallback summary when results change to a new scan and handles stored:false', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, stored: false, emailed: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: makeSampleResults(),
          isSnapshot: false,
        })
      );
    });

    const input = container.querySelector<HTMLInputElement>('input[name="email"]')!;
    await act(async () => {
      setNativeInputValue(input, 'ops@acme.example');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).not.toContain('Saved');
    expect(container.querySelector('textarea[readonly]')).not.toBeNull();

    // Update results to a different scan -> stale fallback summary must clear
    const singleResult = {
      'fresh-domain.example': makeSampleResults()['confidential-account-two.example'],
    };
    await act(async () => {
      root.render(
        createElement(EmailReportCard, {
          sourcePath: '/',
          results: singleResult,
          isSnapshot: false,
        })
      );
    });

    expect(container.querySelector('textarea[readonly]')).toBeNull();
  });
});
