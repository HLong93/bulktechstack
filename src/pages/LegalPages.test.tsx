// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Footer } from '../components/Footer';
import { LegalPage } from './LegalPages';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('APP-06: /refunds/ policy copy and footer policy links', () => {
  it('uses the live $29 CSV Pack refund clause without pre-launch or subscription premises', () => {
    const html = renderToStaticMarkup(createElement(LegalPage, { kind: 'refunds', onNavigate: () => {} }));

    expect(html).toContain(
      'Any duplicate charge, billing error, or paid $29 CSV Pack that cannot be delivered or provisioned promptly qualifies for a full refund to the original payment method.'
    );
    expect(html).not.toContain('Once paid plans open');
    expect(html).not.toContain('paid CSV Pack or subscription');
  });

  it('preserves 14-day unused refund, partial usage handling, and other policy pages', () => {
    const refundsHtml = renderToStaticMarkup(createElement(LegalPage, { kind: 'refunds', onNavigate: () => {} }));
    expect(refundsHtml).toContain('within 14 days of purchase');
    expect(refundsHtml).toContain('Partially consumed packs are evaluated fairly');

    const cookiesHtml = renderToStaticMarkup(createElement(LegalPage, { kind: 'cookies', onNavigate: () => {} }));
    expect(cookiesHtml).toContain('Cookie Notice');
    expect(cookiesHtml).toContain('bts_theme');

    const privacyHtml = renderToStaticMarkup(createElement(LegalPage, { kind: 'privacy', onNavigate: () => {} }));
    expect(privacyHtml).toContain('Privacy Policy');

    const termsHtml = renderToStaticMarkup(createElement(LegalPage, { kind: 'terms', onNavigate: () => {} }));
    expect(termsHtml).toContain('Terms of Service');
  });

  it('renders exactly one /refunds/ link and one /cookies/ link in Footer and routes clicks via onNavigate', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onNavigate = vi.fn();

    await act(async () => {
      root.render(createElement(Footer, { onNavigate }));
    });

    const refundLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('footer a[href="/refunds/"]'));
    const cookieLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('footer a[href="/cookies/"]'));
    expect(refundLinks).toHaveLength(1);
    expect(cookieLinks).toHaveLength(1);

    await act(async () => {
      refundLinks[0].click();
      cookieLinks[0].click();
    });
    expect(onNavigate).toHaveBeenNthCalledWith(1, '/refunds/');
    expect(onNavigate).toHaveBeenNthCalledWith(2, '/cookies/');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
