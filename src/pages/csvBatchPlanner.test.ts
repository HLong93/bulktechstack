// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import shell from '../../index.html?raw';
import { CsvBatchPlannerPage } from '../components/CsvBatchPlannerPage';
import {
  PLANNER_FAQS,
  PLANNER_H1,
  PLANNER_LEAD,
  buildSampleFixtureCsv,
} from '../engine/batchCapacityPlanner';
import * as csvParser from '../engine/csvParser';
import { renderPage } from '../i18n/render';
import { StaticPage } from '../StaticPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9]/.test(token)).length;
}

describe('HLO-1139 /csv-batch-capacity-planner/ (B01)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders identical static markup with >= 1,000 English words, 6 FAQs, zero native <select>, and matching JSON-LD', () => {
    const body = renderToStaticMarkup(createElement(StaticPage, { path: '/csv-batch-capacity-planner/' }));
    const html = renderPage(shell, '/csv-batch-capacity-planner/').replace(
      '<div id="root"></div>',
      () => `<div id="root">${body}</div>`
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');

    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://bulktechstack.com/csv-batch-capacity-planner/'
    );
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('h1')?.textContent).toBe(PLANNER_H1);
    expect(doc.querySelector('h1 + p')?.textContent).toBe(PLANNER_LEAD);
    expect(doc.querySelectorAll('select')).toHaveLength(0);
    expect(doc.querySelectorAll('style')).toHaveLength(0);

    // Check word count in main excluding nav/footer/script/style
    const mainClone = doc.querySelector('main')!.cloneNode(true) as HTMLElement;
    mainClone.querySelectorAll('script,style,nav,aside,footer,noscript,[hidden]').forEach((n) => n.remove());
    expect(countWords(mainClone.textContent ?? '')).toBeGreaterThanOrEqual(1000);

    // FAQs match JSON-LD byte-for-byte
    const details = [...doc.querySelectorAll('main details')];
    expect(details).toHaveLength(PLANNER_FAQS.length);
    expect(details).toHaveLength(6);

    const schemas = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
      JSON.parse(s.textContent!)
    );
    expect(schemas.map((s) => s['@type'])).toEqual([
      'WebApplication',
      'BreadcrumbList',
      'FAQPage',
    ]);
    expect(schemas[2].mainEntity).toEqual(
      PLANNER_FAQS.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      }))
    );

    // Pricing, competitor, and offline/online privacy accuracy
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('100% Offline in Browser');
    expect(text).toContain('BuiltWith Basic');
    expect(text).toContain('$295/month');
    expect(text).toContain('Wappalyzer Pro');
    expect(text).toContain('$2,400/year');
    expect(text).toContain('$29 once');
    expect(text).toContain('5 × 250');
    expect(text).toContain('not 1 × 1,250');
    expect(text).toContain('dns.google');
    expect(text).toContain('cloudflare-dns.com');
    expect(text).toContain('not offline');
    expect(text).toContain('acme-enterprise.example');
    expect(text).toContain('ACC-0001, ACC-0002, ACC-0003');
  });

  it('makes zero network requests during mount, fixture switches, CSV edits, and manual overrides', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network allowed'));
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(createElement(CsvBatchPlannerPage));
      });

      // Default 300-row CRM fixture
      expect(container.querySelector('[data-kpi="total-rows"]')?.textContent).toBe('300');
      expect(container.querySelector('[data-kpi="unique-domains"]')?.textContent).toBe('182');
      expect(container.querySelector('[data-kpi="duplicate-rows"]')?.textContent).toBe('112');
      expect(container.querySelector('[data-kpi="invalid-rows"]')?.textContent).toBe('6');

      // Switch to 251-domain boundary fixture
      const boundaryBtn = [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === '251 Boundary'
      )!;
      await act(async () => {
        boundaryBtn.click();
      });
      expect(container.querySelector('[data-kpi="unique-domains"]')?.textContent).toBe('251');
      expect(container.querySelector('[data-schedule="free"]')?.textContent).toContain('26 free batches');
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('2 paid');
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('3 credits left');

      // Enable Hybrid Free-Tail Split
      const hybridBtn = [...container.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Hybrid Free-Tail Split')
      )!;
      await act(async () => {
        hybridBtn.click();
      });
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('1 paid + 1 free');
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('4 credits left');

      // Switch to 10-domain Free pilot
      const freeBtn = [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === '10-Domain Pilot'
      )!;
      await act(async () => {
        freeBtn.click();
      });
      expect(container.querySelector('[data-kpi="unique-domains"]')?.textContent).toBe('10');
      expect(container.querySelector('[data-schedule="free"]')?.textContent).toContain('1 free batch');
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('$0 today');

      // Manual override + existing credits
      const uniqueInput = container.querySelector<HTMLInputElement>('#bcp-manual-unique')!;
      const creditsInput = container.querySelector<HTMLInputElement>('#bcp-existing-credits')!;
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )!.set!;
      await act(async () => {
        nativeSetter.call(uniqueInput, '1251');
        uniqueInput.dispatchEvent(new Event('input', { bubbles: true }));
        uniqueInput.dispatchEvent(new Event('change', { bubbles: true }));
        nativeSetter.call(creditsInput, '2');
        creditsInput.dispatchEvent(new Event('input', { bubbles: true }));
        creditsInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(container.querySelector('[data-kpi="unique-domains"]')?.textContent).toBe('1,251');
      expect(container.querySelector('[data-schedule="pack"]')?.textContent).toContain('$29 once');

      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('passes (csvContent, filename) in the right order for fixture and batch plan downloads and neutralizes formula cells', async () => {
    const downloadSpy = vi
      .spyOn(csvParser, 'triggerCsvDownload')
      .mockImplementation(() => undefined);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(createElement(CsvBatchPlannerPage));
      });

      const fixtureBtn = [...container.querySelectorAll('button')].find((b) =>
        /Download fixture CSV/i.test(b.textContent ?? '')
      )!;
      const planBtn = [...container.querySelectorAll('button')].find((b) =>
        /Download batch plan \(\.csv\)/i.test(b.textContent ?? '')
      )!;
      expect(fixtureBtn).toBeDefined();
      expect(planBtn).toBeDefined();

      // 1) Download fixture CSV: arg 1 is CSV content, arg 2 is filename
      await act(async () => {
        fixtureBtn.click();
      });
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenLastCalledWith(
        buildSampleFixtureCsv('crm-300'),
        'b2b-crm-300-sample.example.csv'
      );

      // 2) Download batch plan (.csv): UTF-8 BOM + 301 lines + 4 appended columns
      await act(async () => {
        planBtn.click();
      });
      expect(downloadSpy).toHaveBeenCalledTimes(2);
      const [planContent, planFilename] = downloadSpy.mock.calls[1];
      expect(planFilename).toBe('b2b-crm-300-sample.example-batch-plan.csv');
      expect(planContent.startsWith('\uFEFF')).toBe(true);
      const lines = planContent.slice(1).split('\r\n');
      expect(lines).toHaveLength(301);
      expect(lines[0]).toContain(
        'BTS_Normalized_Domain,BTS_Metering_Status,BTS_Free_Batch,BTS_Pack_Batch'
      );

      // 3) Formula-risk cells including "=CMD" and leading-space " =CMD"
      const textarea = container.querySelector<HTMLTextAreaElement>('#bcp-csv-input')!;
      const nativeTextareaSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )!.set!;
      const trickyInput = [
        'Account_ID,Company,Website_URL',
        '=CMD,Evil One,https://alpha.example',
        '" =CMD",Evil Two,https://beta.example',
      ].join('\n');
      await act(async () => {
        nativeTextareaSetter.call(textarea, trickyInput);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await act(async () => {
        planBtn.click();
      });
      expect(downloadSpy).toHaveBeenCalledTimes(3);
      const [trickyContent, trickyFilename] = downloadSpy.mock.calls[2];
      expect(trickyFilename).toBe('pasted-input-batch-plan.csv');
      expect(trickyContent.startsWith('\uFEFF')).toBe(true);
      const trickyLines = trickyContent.slice(1).split('\r\n');
      expect(trickyLines).toHaveLength(3);
      // Both "=CMD" and leading-space " =CMD" (trimmed by parseCsvText) are neutralized with leading apostrophe
      expect(trickyLines[1]).toMatch(/^'=CMD,Evil One,/);
      expect(trickyLines[2]).toMatch(/^'=CMD,Evil Two,/);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('falls back to textarea + execCommand(copy) when navigator.clipboard.writeText rejects', async () => {
    const writeTextMock = vi.fn().mockRejectedValue(new Error('Clipboard blocked'));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const originalExecCommand = document.execCommand;
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(createElement(CsvBatchPlannerPage));
      });

      const copyBtn = [...container.querySelectorAll('button')].find((b) =>
        /Copy Markdown summary/i.test(b.textContent ?? '')
      )!;
      expect(copyBtn).toBeDefined();

      await act(async () => {
        copyBtn.click();
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(execCommandMock).toHaveBeenCalledWith('copy');
      expect(copyBtn.textContent).toContain('Summary copied');
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: originalClipboard,
      });
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        writable: true,
        value: originalExecCommand,
      });
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('keeps scoped CSS free of gradients, colored blur halos, and mobile overflow traps', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/components/csv-batch-planner.css'),
      'utf8'
    );
    expect(css).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/i);
    expect(css).not.toMatch(/box-shadow\s*:/i);
    expect(css).toContain('display: inline-flex;');
    expect(css).toContain('resize: none;');
    expect(css).toContain('@media (max-width: 768px)');
    expect(css).toContain('min-height: 44px;');
    expect(css).toContain('overflow-x: auto;');
  });
});
