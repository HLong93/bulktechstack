// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InputDock } from '../src/components/InputDock';
import { CsvBatchPlannerPage } from '../src/components/CsvBatchPlannerPage';
import { analyzeCsvForCapacity } from '../src/engine/batchCapacityPlanner';
import { parseCsvText, parseUploadedFile } from '../src/engine/csvParser';
import type { ParsedSheet } from '../src/engine/types';
import { useCallback, useState } from 'react';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function UploadHarness() {
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [domainsText, setDomainsText] = useState('');
  const [selectedColumn, setSelectedColumn] = useState('Domain');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleFileUpload = useCallback(async (file: File) => {
    const parsed = await parseUploadedFile(file);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setSheet(parsed);
    setSelectedColumn(parsed.domainColumn);
    setDomainsText(parsed.uniqueHosts.join('\n'));
    setNotice(`Loaded ${parsed.sourceName}: ${parsed.totalRows} row${parsed.totalRows === 1 ? '' : 's'}.`);
  }, []);

  return createElement(InputDock, {
    domainsText,
    onDomainsTextChange: setDomainsText,
    sheet,
    onFileUpload: handleFileUpload,
    onClearFile: () => {
      setSheet(null);
      setError(null);
      setNotice(null);
    },
    selectedColumn,
    onSelectColumn: (col: string) => {
      if (sheet) {
        const reparsed = parseCsvText('Account ID,Domain,Parent ID\nA01,example.com,P99\n', sheet.sourceName, col);
        if (reparsed.error) {
          setError(reparsed.error);
          return;
        }
        setError(null);
        setSelectedColumn(col);
        setSheet(reparsed);
      }
    },
    onLoadPreset: vi.fn(),
    onRunScan: vi.fn(),
    onSample: vi.fn(),
    onViewPack: vi.fn(),
    busy: false,
    progress: null,
    error,
    notice,
    csvMode: true,
  });
}

async function uploadFile(
  container: HTMLElement,
  name: string,
  content: string,
  ready?: () => boolean
) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement | null;
  if (!input) throw new Error('File input not found');
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const deadline = Date.now() + 5000;
  do {
    await act(async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 20));
    });
  } while (ready && !ready() && Date.now() < deadline);
}

describe('HLO-787 UI upload non-overwrite regression', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('preserves active valid sheet when duplicate-header CSV is uploaded, then succeeds on fixed file', async () => {
    await act(async () => {
      root.render(createElement(UploadHarness));
    });

    await uploadFile(
      container,
      'valid.csv',
      'Account ID,Domain,Parent ID\nA01,example.com,P99\n',
      () => (container.textContent ?? '').includes('valid.csv · 1 rows')
    );
    expect(container.textContent).toContain('valid.csv · 1 rows');
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await uploadFile(
      container,
      'conflict.csv',
      'Account ID,Domain,Account ID\nA01,example.com,P99\n',
      () => container.querySelector('[role="alert"]') !== null
    );
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('"Account ID"');
    expect(alert?.textContent).toContain('columns 1 and 3');
    // Previous valid sheet must stay intact
    expect(container.textContent).toContain('valid.csv · 1 rows');
    expect(container.textContent).not.toContain('conflict.csv ·');

    await uploadFile(
      container,
      'fixed.csv',
      'Account ID,Domain,Parent ID,Company\nA01,stripe.com,P99,"Acme, Inc."\nA02,stripe.com,P99,"Acme EMEA, Ltd."\n',
      () => (container.textContent ?? '').includes('fixed.csv · 2 rows')
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('fixed.csv · 2 rows');
  });
});

describe('HLO-787 CsvBatchPlannerPage duplicate-header protection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('reports duplicate headers in analyzeCsvForCapacity', () => {
    const analysis = analyzeCsvForCapacity('Account ID,Domain,Account ID\nA01,example.com,P99\n', {
      sourceName: 'dup.csv',
    });
    expect(analysis.sheet.error).toBeTruthy();
    expect(analysis.sheet.error).toContain('"Account ID"');
    expect(analysis.sheet.error).toContain('columns 1 and 3');
  });

  it('preserves active planner CSV state when duplicate-header file is uploaded', async () => {
    await act(async () => {
      root.render(createElement(CsvBatchPlannerPage));
    });

    await uploadFile(
      container,
      'valid-plan.csv',
      'Account ID,Domain,Parent ID\nA01,example.com,P99\n',
      () => (container.textContent ?? '').includes('valid-plan.csv')
    );
    expect(container.textContent).toContain('valid-plan.csv');
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await uploadFile(
      container,
      'dup-plan.csv',
      'Account ID,Domain,Account ID\nA01,example.com,P99\n',
      () => container.querySelector('[role="alert"]') !== null
    );
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('"Account ID"');
    expect(alert?.textContent).toContain('columns 1 and 3');
    expect(container.textContent).toContain('valid-plan.csv');
    expect(container.textContent).not.toContain('dup-plan.csv');
  });
});
