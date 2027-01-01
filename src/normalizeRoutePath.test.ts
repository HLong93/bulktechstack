import { describe, expect, it } from 'vitest';
import { bulkPages } from './bulkGuides/routes';
import { paths as dnsPaths } from './dnsGuides/routes';
import {
  isStaticDocumentPath,
  normalizeRoutePath,
  resolvePublicRoute,
  STATIC_DOCUMENT_PATHS,
} from './normalizeRoutePath';

describe('isStaticDocumentPath', () => {
  it('recognizes bulkGuides, dnsGuides, /methodology/, and all standalone static routes', () => {
    const expectedStaticPaths = [
      '/bulk-spf-lookup/',
      '/bulk-spf-lookup',
      '/bulk-spf-lookup/?utm_source=vs-runsonwhat#audit',
      '/BULK-DMARC-CHECKER/',
      '/bulk-dmarc-checker',
      '/bulk-dmarc-checker/#faq',
      '/methodology/',
      '/methodology',
      '/methodology/?ref=guide#doh',
      '/help/',
      '/for-outbound-sdrs/',
      '/invoice/',
      '/es/',
      '/de/',
      '/fr/',
      '/ja/',
      '/pt/',
      ...Object.values(bulkPages).map((page) => page.path),
      ...dnsPaths,
      ...STATIC_DOCUMENT_PATHS,
    ];

    for (const rawPath of expectedStaticPaths) {
      expect(isStaticDocumentPath(rawPath), `Expected static document path: ${rawPath}`).toBe(true);
    }
  });

  it('preserves native full-document navigation for /embed/dns-check variants', () => {
    for (const rawPath of [
      '/embed/dns-check',
      '/embed/dns-check/',
      '/embed/dns-check?domain=stripe.com',
      '/embed/dns-check/#result',
      '/EMBED/DNS-CHECK/',
    ]) {
      expect(isStaticDocumentPath(rawPath), `Expected embed static path: ${rawPath}`).toBe(true);
    }
  });

  it('returns false for SPA routes, aliases, unknown routes, and /404', () => {
    for (const rawPath of [
      '/',
      '/vs-runsonwhat/',
      '/runsonwhat-alternative/',
      '/csv-tech-stack-checker/',
      '/csv-tech-stack-checker/#ai-executive-brief',
      '/dns-stack-decoder/',
      '/pricing/',
      '/pricing/#csv-pack',
      '/privacy/',
      '/vs-builtwith/',
      '/compare/',
      '/bulk-spf-lookup/nested-unknown/',
      '/embed/dns-check/extra/',
      '/does-not-exist/',
      '/404',
    ]) {
      expect(isStaticDocumentPath(rawPath), `Expected non-static path: ${rawPath}`).toBe(false);
    }
  });

  it('keeps normalizeRoutePath strict while resolvePublicRoute resolves static documents', () => {
    expect(normalizeRoutePath('/bulk-spf-lookup/').path).toBe('/404');
    expect(resolvePublicRoute('/bulk-spf-lookup/').path).toBe('/bulk-spf-lookup/');
    expect(normalizeRoutePath('/bulk-dmarc-checker/').path).toBe('/404');
    expect(resolvePublicRoute('/bulk-dmarc-checker/').path).toBe('/bulk-dmarc-checker/');
  });
});
