// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PricingPage } from './PricingPage';

const billingState = vi.hoisted(() => ({
  current: {
    account: null as { label: string } | null,
    products: ['csv'] as string[],
    grants: [] as string[],
    access: [] as string[],
    credits: 0,
    ready: true,
    mode: 'prod',
    phase: 'loaded' as 'loading' | 'loaded' | 'failed',
    opening: false,
    returning: false,
  },
}));

const checkoutMock = vi.hoisted(() => vi.fn());
const readPlanMock = vi.hoisted(() => vi.fn());

vi.mock('../billing', () => ({
  useBilling: () => billingState.current,
  checkout: checkoutMock,
  readPlan: readPlanMock,
}));

const mocks = vi.hoisted(() => ({
  clearCheckoutFlow: vi.fn(),
  eligibleForMeasurement: vi.fn(() => true),
  getOfferEntrySource: vi.fn(() => 'direct' as const),
  recordPaywallShown: vi.fn(() => true),
  recordCtaClick: vi.fn(() => true),
  recordFreeTrialOpen: vi.fn(() => true),
  recordAuthRequired: vi.fn(() => true),
  recordCheckoutError: vi.fn(() => true),
  funnelImpression: vi.fn(),
  funnelBuy: vi.fn(),
  observeOffer: vi.fn(),
}));

vi.mock('../analytics/measurement', () => ({
  clearCheckoutFlow: mocks.clearCheckoutFlow,
  eligibleForMeasurement: mocks.eligibleForMeasurement,
  getOfferEntrySource: mocks.getOfferEntrySource,
  recordPaywallShown: mocks.recordPaywallShown,
  recordCtaClick: mocks.recordCtaClick,
  recordFreeTrialOpen: mocks.recordFreeTrialOpen,
  recordAuthRequired: mocks.recordAuthRequired,
  recordCheckoutError: mocks.recordCheckoutError,
}));

vi.mock('../analytics/funnel', () => ({
  useFunnel: () => ({
    impression: mocks.funnelImpression,
    buy: mocks.funnelBuy,
    sample: vi.fn(),
    pricing: vi.fn(),
    reset: vi.fn(),
  }),
  observeOffer: mocks.observeOffer,
}));

let container: HTMLDivElement;
let root: Root;

function renderPricing(onNavigate = vi.fn()) {
  act(() => {
    root.render(React.createElement(PricingPage, { onNavigate }));
  });
  return { onNavigate };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  billingState.current = {
    account: null,
    products: ['csv'],
    grants: [],
    access: [],
    credits: 0,
    ready: true,
    mode: 'prod',
    phase: 'loaded',
    opening: false,
    returning: false,
  };
  checkoutMock.mockReset().mockResolvedValue({ ok: true });
  readPlanMock.mockReset().mockResolvedValue({
    account: null,
    products: ['csv'],
    grants: [],
    access: [],
    credits: 0,
    ready: true,
    mode: 'prod',
  });
  Object.values(mocks).forEach((fn) => fn.mockClear());
  mocks.eligibleForMeasurement.mockReturnValue(true);
  mocks.getOfferEntrySource.mockReturnValue('direct');
  mocks.observeOffer.mockImplementation(
    (_offer: Element, _action: Element, _report: () => void, options?: { onVisibilityChange?: (v: boolean) => void }) => {
      options?.onVisibilityChange?.(true);
      return () => {};
    },
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('PricingPage CSV Pack Spec B', () => {
  it('renders a single CSV Pack card with Spec B copy order, guest sign-in note, and free entry link', () => {
    renderPricing();
    const cards = container.querySelectorAll('#csv-pack');
    expect(cards).toHaveLength(1);
    const offer = cards[0].querySelector('.pack-offer')!;
    const text = offer.textContent?.replace(/\s+/g, ' ').trim() ?? '';

    const ordered = [
      'CSV Pack — $29 once',
      '5 batches · up to 250 unique domains per batch',
      'Check each domain once. Match results back to your original rows.',
      'Continue with CSV Pack — $29',
      'Sign in with Google before payment. No monthly fee.',
      'Try up to 10 unique domains free',
    ];
    let lastIdx = -1;
    for (const phrase of ordered) {
      const idx = text.indexOf(phrase);
      expect(idx, `missing phrase: ${phrase}`).toBeGreaterThan(lastIdx);
      lastIdx = idx;
    }
    expect(text).not.toMatch(/1,250|unlimited|guaranteed/i);

    const freeLink = cards[0].querySelector<HTMLAnchorElement>('.pack-free-link');
    expect(freeLink?.getAttribute('href')).toBe('/csv-tech-stack-checker/');
  });

  it('removes the Google sign-in sentence when signed in while preserving No monthly fee', () => {
    billingState.current = { ...billingState.current, account: { label: 'a***@example.com' } };
    renderPricing();
    const trust = container.querySelector('#csv-pack .pack-trust')?.textContent?.trim();
    expect(trust).toBe('No monthly fee.');
    expect(trust).not.toContain('Sign in with Google');
  });

  it('backfills paywall_shown on fast click, deduplicates double-clicks, and emits auth_required for guests', async () => {
    renderPricing();
    const btn = container.querySelector<HTMLButtonElement>('#csv-pack .pack-buy')!;
    await act(async () => {
      btn.click();
      btn.click();
      await Promise.resolve();
    });

    expect(mocks.recordPaywallShown).toHaveBeenCalledTimes(1);
    expect(mocks.recordCtaClick).toHaveBeenCalledTimes(1);
    expect(mocks.funnelBuy).toHaveBeenCalledTimes(1);
    expect(checkoutMock).toHaveBeenCalledTimes(1);
    expect(checkoutMock).toHaveBeenCalledWith('csv', undefined, { silent: true });
    expect(mocks.recordAuthRequired).toHaveBeenCalledTimes(1);
    expect(mocks.recordAuthRequired).toHaveBeenCalledWith(
      expect.objectContaining({
        surface: 'pricing_csv_pack',
        moment: 'page',
        offer_id: 'csv',
        variant: 'bts_pack_units_v1',
      }),
      'google_signin_required',
    );
    expect(mocks.recordFreeTrialOpen).not.toHaveBeenCalled();
    expect(mocks.recordCheckoutError).not.toHaveBeenCalled();
  });

  it('does not emit auth_required when signed in', async () => {
    billingState.current = { ...billingState.current, account: { label: 'a***@example.com' } };
    renderPricing();
    const btn = container.querySelector<HTMLButtonElement>('#csv-pack .pack-buy')!;
    await act(async () => {
      btn.click();
      await Promise.resolve();
    });
    expect(mocks.recordCtaClick).toHaveBeenCalledTimes(1);
    expect(mocks.recordAuthRequired).not.toHaveBeenCalled();
  });

  it('records free_trial_open separately from purchase CTA and navigates to CSV Studio', () => {
    const onNavigate = vi.fn();
    renderPricing(onNavigate);
    const freeLink = container.querySelector<HTMLAnchorElement>('#csv-pack .pack-free-link')!;
    act(() => {
      freeLink.click();
    });
    expect(mocks.recordFreeTrialOpen).toHaveBeenCalledTimes(1);
    expect(mocks.recordFreeTrialOpen).toHaveBeenCalledWith(
      expect.objectContaining({
        surface: 'pricing_csv_pack',
        moment: 'page',
        offer_id: 'csv',
        variant: 'bts_pack_units_v1',
      }),
    );
    expect(mocks.recordCtaClick).not.toHaveBeenCalled();
    expect(checkoutMock).not.toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/');
  });

  it('shows inline error and records checkout_error without blocking free trial when checkout fails', async () => {
    checkoutMock.mockResolvedValueOnce({
      ok: false,
      reason: 'cookies_disabled',
      message: 'Checkout requires first-party cookies and tab storage.',
    });
    const onNavigate = vi.fn();
    renderPricing(onNavigate);
    const btn = container.querySelector<HTMLButtonElement>('#csv-pack .pack-buy')!;
    await act(async () => {
      btn.click();
      await Promise.resolve();
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('first-party cookies');
    expect(mocks.recordCheckoutError).toHaveBeenCalledWith(
      expect.objectContaining({ surface: 'pricing_csv_pack', offer_id: 'csv' }),
      'cookies_disabled',
    );
    expect(mocks.recordAuthRequired).not.toHaveBeenCalled();

    const freeLink = container.querySelector<HTMLAnchorElement>('#csv-pack .pack-free-link')!;
    act(() => {
      freeLink.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/');
  });

  it('shows owned credits state without firing paywall_shown and respects cancelled top-up confirmation', async () => {
    billingState.current = {
      ...billingState.current,
      account: { label: 'a***@example.com' },
      grants: ['csv'],
      access: ['csv'],
      credits: 5,
    };
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPricing();
    expect(mocks.observeOffer).not.toHaveBeenCalled();
    expect(container.querySelector('.pack-owned-banner')?.textContent).toContain('5 paid batch credits');
    const btn = container.querySelector<HTMLButtonElement>('#csv-pack .pack-buy')!;
    expect(btn.textContent).toBe('Buy 5 more batches — $29');
    await act(async () => {
      btn.click();
      await Promise.resolve();
    });
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(checkoutMock).not.toHaveBeenCalled();
    expect(mocks.recordCtaClick).not.toHaveBeenCalled();
    expect(mocks.clearCheckoutFlow).not.toHaveBeenCalled();

    // Confirming a top-up clears any stale paywall flow instead of emitting a paywall CTA click.
    confirmSpy.mockReturnValueOnce(true);
    await act(async () => {
      btn.click();
      await Promise.resolve();
    });
    expect(mocks.clearCheckoutFlow).toHaveBeenCalledTimes(1);
    expect(mocks.recordCtaClick).not.toHaveBeenCalled();
    expect(checkoutMock).toHaveBeenCalledTimes(1);
  });

  it('keeps free trial accessible and allows retry when billing plan fails to load', async () => {
    billingState.current = {
      ...billingState.current,
      phase: 'failed',
      ready: false,
      products: [],
    };
    readPlanMock.mockRejectedValueOnce(new Error('offline'));
    const onNavigate = vi.fn();
    renderPricing(onNavigate);
    expect(container.querySelector('#csv-pack .pack-unavailable')?.textContent).toContain(
      'Checkout is temporarily unavailable. Free scans still work.',
    );
    const retryBtn = container.querySelector<HTMLButtonElement>('#csv-pack .pack-unavailable button')!;
    await act(async () => {
      retryBtn.click();
      await Promise.resolve();
    });
    expect(mocks.recordCheckoutError).toHaveBeenCalledWith(
      expect.objectContaining({ surface: 'pricing_csv_pack', offer_id: 'csv' }),
      'plan_unavailable',
    );
    const freeLink = container.querySelector<HTMLAnchorElement>('#csv-pack .pack-free-link')!;
    act(() => {
      freeLink.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/');
  });
});
