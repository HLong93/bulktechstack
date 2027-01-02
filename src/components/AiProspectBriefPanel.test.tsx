// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VERIFIED_SNAPSHOT_RESULTS } from '../engine/verifiedSnapshot';
import {
  SAMPLE_AUDIT_PRESETS,
  buildInstantLocalAuditBrief,
  formatAuditBriefMarkdown,
  type AiAuditBriefResponse,
  type AuditPersona,
} from '../lib/aiAuditBrief';
import { AiProspectBriefPanel } from './AiProspectBriefPanel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeAiResponsePayload(
  presetId: 'enterprise-saas' | 'fintech-security' | 'ai-devtools',
  persona: AuditPersona,
  headlineTag: string,
  goal?: string
): AiAuditBriefResponse {
  const preset = SAMPLE_AUDIT_PRESETS.find((p) => p.id === presetId)!;
  const base = buildInstantLocalAuditBrief({
    domains: preset.domains,
    persona,
    ...(goal ? { goal } : {}),
  });
  return {
    ...base,
    mode: 'ai',
    executiveSummary: {
      ...base.executiveSummary,
      headline: `[AI ${headlineTag}] ${base.executiveSummary.headline}`,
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

describe('AiProspectBriefPanel regression suite (P0 PII & P1 retry/abort/stale-response)', () => {
  let container: HTMLDivElement;
  let root: Root;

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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('P0: scrubs "Contact Avery Example about DMARC" before browser POST and produces 0 name hits in POST, response, UI, and Markdown', async () => {
    const capturedPosts: string[] = [];
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const bodyStr = String(init?.body ?? '');
      capturedPosts.push(bodyStr);
      const parsed = JSON.parse(bodyStr) as { goal?: string };
      const payload = makeAiResponsePayload('ai-devtools', 'security', 'P0-VERIFIED', parsed.goal);
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      root.render(createElement(AiProspectBriefPanel, { results: VERIFIED_SNAPSHOT_RESULTS, isSnapshot: true }));
    });

    // Select AI-First DevTools and CISO / Security
    await act(async () => {
      findButtonByText(container, 'AI-First DevTools').click();
    });
    await act(async () => {
      findButtonByText(container, 'CISO / Security').click();
    });

    // Type synthetic PII phrase into Optional Pitch Focus
    const goalInput = container.querySelector<HTMLInputElement>('input.aipb-goal-input')!;
    expect(goalInput).toBeTruthy();
    await act(async () => {
      setNativeInputValue(goalInput, 'Contact Avery Example about DMARC');
    });

    // Trigger Generate AI Executive Brief
    const generateBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-brief-generate"]')!;
    await act(async () => {
      generateBtn.click();
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(capturedPosts).toHaveLength(1);
    expect(capturedPosts[0]).not.toMatch(/avery/i);
    expect(capturedPosts[0]).not.toMatch(/example/i);
    expect(capturedPosts[0]).toContain('DMARC');

    // Rendered brief output (excluding the input's own value attribute) must have 0 name hits and retain DMARC
    const renderedText = container.textContent ?? '';
    expect(renderedText).toContain('[AI P0-VERIFIED]');
    expect(renderedText).toContain('DMARC');
    expect(renderedText).not.toMatch(/avery/i);
    expect(renderedText).not.toMatch(/example/i);

    // Markdown export also has 0 hits
    const aiDevtools = SAMPLE_AUDIT_PRESETS.find((p) => p.id === 'ai-devtools')!;
    const parsedReq = JSON.parse(capturedPosts[0]) as { goal?: string };
    const md = formatAuditBriefMarkdown(
      makeAiResponsePayload('ai-devtools', 'security', 'P0-VERIFIED', parsedReq.goal),
      aiDevtools.domains,
      aiDevtools.label
    );
    expect(md).not.toMatch(/avery/i);
    expect(md).not.toMatch(/example/i);
    expect(md).toContain('DMARC');
  });

  it('P1: switching persona to VP Engineering during a 2.2s delayed request clears Synthesizing, blocks late stale response, and allows immediate retry', async () => {
    const firstDeferred = createDeferred<Response>();
    const secondDeferred = createDeferred<Response>();
    const signals: Array<AbortSignal | undefined> = [];
    const postPayloads: Array<{ persona: AuditPersona; domains: Array<{ host: string }> }> = [];

    const mockFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal ?? undefined);
      postPayloads.push(JSON.parse(String(init?.body ?? '{}')));
      return postPayloads.length === 1 ? firstDeferred.promise : secondDeferred.promise;
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      root.render(createElement(AiProspectBriefPanel, { results: VERIFIED_SNAPSHOT_RESULTS, isSnapshot: true }));
    });

    await act(async () => {
      findButtonByText(container, 'AI-First DevTools').click();
    });
    await act(async () => {
      findButtonByText(container, 'CISO / Security').click();
    });

    const generateBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-brief-generate"]')!;

    // Start slow 2.2s request #1
    await act(async () => {
      generateBtn.click();
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(postPayloads[0].persona).toBe('security');
    expect(generateBtn.disabled).toBe(true);
    expect(generateBtn.textContent).toContain('Synthesizing');

    // Switch persona to VP Engineering while request #1 is still in-flight
    await act(async () => {
      findButtonByText(container, 'VP Engineering').click();
    });

    // Request #1 must be aborted and button must immediately recover from Synthesizing
    expect(signals[0]?.aborted).toBe(true);
    expect(generateBtn.disabled).toBe(false);
    expect(generateBtn.textContent).toContain('Generate AI Executive Brief');
    expect(generateBtn.textContent).not.toContain('Synthesizing');
    expect(container.textContent).toContain('VP Engineering / Platform');

    // Rapid retry: trigger request #2 for VP Engineering while request #1 hasn't settled yet
    await act(async () => {
      generateBtn.click();
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(postPayloads[1].persona).toBe('engineering');
    expect(generateBtn.disabled).toBe(true);
    expect(generateBtn.textContent).toContain('Synthesizing');

    // Simulate stale request #1 resolving LATE (e.g., after 2.2s) despite abort
    await act(async () => {
      firstDeferred.resolve(
        new Response(
          JSON.stringify(makeAiResponsePayload('ai-devtools', 'security', 'STALE-SECURITY')),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await Promise.resolve();
    });

    // Stale response must NOT overwrite VP Engineering and must NOT clear request #2's loading state
    expect(container.textContent).not.toContain('STALE-SECURITY');
    expect(container.textContent).toContain('VP Engineering / Platform');
    expect(generateBtn.disabled).toBe(true);
    expect(generateBtn.textContent).toContain('Synthesizing');

    // Now resolve request #2 cleanly
    await act(async () => {
      secondDeferred.resolve(
        new Response(
          JSON.stringify(makeAiResponsePayload('ai-devtools', 'engineering', 'FRESH-ENGINEERING')),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain('[AI FRESH-ENGINEERING]');
    expect(container.textContent).toContain('VP Engineering / Platform');
    expect(container.textContent).not.toContain('STALE-SECURITY');
    expect(generateBtn.disabled).toBe(false);
    expect(generateBtn.textContent).toContain('Generate AI Executive Brief');
  });

  it('P1: switching source during a delayed request clears Synthesizing, prevents stale overwrite, and supports retry', async () => {
    const firstDeferred = createDeferred<Response>();
    const secondDeferred = createDeferred<Response>();
    const signals: Array<AbortSignal | undefined> = [];
    const postPayloads: Array<{ persona: AuditPersona; domains: Array<{ host: string }> }> = [];

    const mockFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal ?? undefined);
      postPayloads.push(JSON.parse(String(init?.body ?? '{}')));
      return postPayloads.length === 1 ? firstDeferred.promise : secondDeferred.promise;
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      root.render(createElement(AiProspectBriefPanel, { results: VERIFIED_SNAPSHOT_RESULTS, isSnapshot: true }));
    });

    await act(async () => {
      findButtonByText(container, 'AI-First DevTools').click();
    });

    const generateBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-brief-generate"]')!;
    await act(async () => {
      generateBtn.click();
    });
    expect(generateBtn.disabled).toBe(true);
    expect(generateBtn.textContent).toContain('Synthesizing');

    // Switch source to FinTech Security while request #1 is in-flight
    await act(async () => {
      findButtonByText(container, 'FinTech Security').click();
    });

    expect(signals[0]?.aborted).toBe(true);
    expect(generateBtn.disabled).toBe(false);
    expect(generateBtn.textContent).toContain('Generate AI Executive Brief');
    expect(container.textContent).toContain('northstar-pay.io');

    // Old AI-First DevTools response arrives late -> 0 overwrites
    await act(async () => {
      firstDeferred.resolve(
        new Response(
          JSON.stringify(makeAiResponsePayload('ai-devtools', 'engineering', 'STALE-DEVTOOLS')),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await Promise.resolve();
    });
    expect(container.textContent).not.toContain('STALE-DEVTOOLS');
    expect(container.textContent).toContain('northstar-pay.io');
    expect(generateBtn.disabled).toBe(false);

    // Retry Generate on new FinTech Security source -> succeeds
    await act(async () => {
      generateBtn.click();
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(postPayloads[1].domains.map((d) => d.host)).toContain('northstar-pay.io');

    await act(async () => {
      secondDeferred.resolve(
        new Response(
          JSON.stringify(makeAiResponsePayload('fintech-security', 'security', 'FRESH-FINTECH')),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain('[AI FRESH-FINTECH]');
    expect(container.textContent).toContain('northstar-pay.io');
    expect(generateBtn.disabled).toBe(false);
  });

  it('P1: recovers cleanly from API error (400 PII_REJECTED) and network failure so rapid retry succeeds', async () => {
    let callCount = 0;
    const mockFetch = vi.fn(async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response(
          JSON.stringify({ error: 'PII_REJECTED', message: 'Blocked personal identifier.' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (callCount === 2) {
        throw new Error('Network unreachable');
      }
      return new Response(
        JSON.stringify(makeAiResponsePayload('enterprise-saas', 'revops', 'RETRY-OK')),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      root.render(createElement(AiProspectBriefPanel, { results: VERIFIED_SNAPSHOT_RESULTS, isSnapshot: true }));
    });

    const generateBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-brief-generate"]')!;

    // 1. 400 PII_REJECTED shows error and restores button
    await act(async () => {
      generateBtn.click();
    });
    expect(container.textContent).toContain('Blocked personal identifier.');
    expect(generateBtn.disabled).toBe(false);
    expect(generateBtn.textContent).toContain('Generate AI Executive Brief');

    // 2. Network error falls back cleanly and restores button
    await act(async () => {
      generateBtn.click();
    });
    expect(container.textContent).not.toContain('Blocked personal identifier.');
    expect(generateBtn.disabled).toBe(false);
    expect(generateBtn.textContent).toContain('Generate AI Executive Brief');

    // 3. Rapid retry succeeds with AI response
    await act(async () => {
      generateBtn.click();
    });
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(container.textContent).toContain('[AI RETRY-OK]');
    expect(generateBtn.disabled).toBe(false);
  });

  it('HLO-1270: gates the $29 CSV Pack bridge behind canShowPackUpgrade and renders all 4 trust micro-copies + account guidance', async () => {
    const readyBilling = {
      phase: 'loaded' as const,
      ready: true,
      products: ['csv'],
      credits: 0,
      opening: false,
      returning: false,
      account: null as { label: string } | null,
    };

    const onViewPack = vi.fn();
    const onScanNextSlice = vi.fn();

    // 1. Loaded with 0 credits and ready CSV product -> bridge renders (signed-out guidance)
    await act(async () => {
      root.render(
        createElement(AiProspectBriefPanel, {
          results: VERIFIED_SNAPSHOT_RESULTS,
          isSnapshot: true,
          billing: readyBilling,
          uniqueHostCount: 105,
          deferredCount: 95,
          isSample120: true,
          onViewPack,
          onScanNextSlice,
        })
      );
    });

    const bridge = container.querySelector('[data-testid="ai-brief-pack-bridge"]')!;
    expect(bridge).not.toBeNull();
    expect(bridge.textContent).toContain('See a sample 250-row CSV & executive brief');
    expect(bridge.textContent).toContain('After confirmation, open CSV Studio and reselect your file if needed.');
    expect(bridge.textContent).toContain(
      'One payment — $29 USD before tax for 5 batches of up to 250 unique domains each (1,250 total). No subscription. Credits never expire.'
    );
    expect(bridge.textContent).toContain(
      'Your CSV and CRM Account IDs stay in your browser. DNS providers only receive the domains you check.'
    );
    expect(bridge.textContent).toContain(
      'No account required — pay $29 once via Waffo with optional backup email or recovery code.'
    );
    expect(bridge.textContent).not.toMatch(/Sign in with Google/i);
    expect(bridge.textContent).toContain('Replace with your own CSV anytime — credits apply to your real lists.');
    expect(bridge.textContent).toContain('105 unique domains → 10 more manual free rounds vs. 1 paid batch credit (up to 250/run)');
    expect(bridge.textContent).toContain('Review CSV Pack — $29 once (5 × 250 domains)');
    expect(bridge.textContent).toContain('Scan the next 10 domains free');

    await act(async () => {
      findButtonByText(bridge as HTMLElement, 'Review CSV Pack').click();
      findButtonByText(bridge as HTMLElement, 'Scan the next 10 domains free').click();
    });
    expect(onViewPack).toHaveBeenCalledTimes(1);
    expect(onScanNextSlice).toHaveBeenCalledTimes(1);

    // 2. Signed-in account guidance
    await act(async () => {
      root.render(
        createElement(AiProspectBriefPanel, {
          results: VERIFIED_SNAPSHOT_RESULTS,
          isSnapshot: true,
          billing: { ...readyBilling, account: { label: 'buyer@example.com' } },
          onViewPack,
        })
      );
    });
    expect(container.querySelector('[data-testid="ai-brief-pack-bridge"]')?.textContent).toContain(
      'Check your account before continuing to Waffo.'
    );

    // 3. Hidden when credits > 0, loading, returning, or not ready
    for (const blocked of [
      { ...readyBilling, credits: 2 },
      { ...readyBilling, phase: 'loading' as const },
      { ...readyBilling, returning: true },
      { ...readyBilling, ready: false },
    ]) {
      await act(async () => {
        root.render(
          createElement(AiProspectBriefPanel, {
            results: VERIFIED_SNAPSHOT_RESULTS,
            isSnapshot: true,
            billing: blocked,
            onViewPack,
          })
        );
      });
      expect(container.querySelector('[data-testid="ai-brief-pack-bridge"]')).toBeNull();
    }
  });
});
