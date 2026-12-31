import { describe, expect, it } from 'vitest';
import { INDUSTRY_DEMO_OPTIONS } from './presets';
import {
  INDUSTRY_DEMO_CAPTURED_UTC,
  INDUSTRY_DEMO_META,
  getIndustryDemoBatch,
} from './industryDemos';
import { getDetectedVendors } from './domainSignals';
import { buildExportCsv } from './csvParser';
import { FREE_ROWS } from '../credits';

describe('industryDemos (1-click 10-domain verified batches)', () => {
  it('defines 3 realistic 10-domain industry demo options aligned with the free batch limit', () => {
    expect(INDUSTRY_DEMO_OPTIONS.map((o) => o.id)).toEqual([
      'ai-saas-10',
      'dtc-shopify-10',
      'devtools-10',
    ]);
    expect(INDUSTRY_DEMO_META).toHaveLength(3);
    for (const option of INDUSTRY_DEMO_OPTIONS) {
      expect(option.count).toBe(FREE_ROWS);
    }
  });

  it('hydrates all 30 real domains with verified DNS records and exports complete 10-row UTF-8 BOM CSVs', () => {
    for (const option of INDUSTRY_DEMO_OPTIONS) {
      const demo = getIndustryDemoBatch(option.id);
      expect(demo.capturedUtc).toBe(INDUSTRY_DEMO_CAPTURED_UTC);
      expect(demo.manualSheet.uniqueHosts).toHaveLength(FREE_ROWS);
      expect(demo.csvSheet.rows).toHaveLength(FREE_ROWS);
      expect(demo.csvSheet.error).toBeNull();
      expect(demo.csvSheet.headers).toEqual(['Account ID', 'Company', 'Segment', 'Domain']);

      const serialized = JSON.stringify(demo.results);
      expect(serialized).not.toContain('9x2k84f1');

      for (const host of demo.manualSheet.uniqueHosts) {
        const res = demo.results[host];
        expect(res, `${option.id} missing ${host}`).toBeDefined();
        expect(res.status).toBe('Match');
        expect(res.isSnapshot).toBe(true);
        expect(res.snapshotCapturedUtc).toBe(INDUSTRY_DEMO_CAPTURED_UTC);
        expect(getDetectedVendors(res).length).toBeGreaterThanOrEqual(8);
      }

      const resultMap = new Map(Object.entries(demo.results));
      const csv = buildExportCsv(demo.csvSheet, resultMap, { includeBom: true });
      expect(csv.startsWith('\uFEFFRow,')).toBe(true);
      const dataLines = csv.trim().split(/\r?\n/);
      expect(dataLines).toHaveLength(FREE_ROWS + 1);
      expect(csv).toContain(demo.meta.accounts[0].id);
      expect(csv).toContain(demo.meta.accounts[9].id);
      expect(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(csv)).toBe(false);
    }
  });

  it('surfaces vertical-authentic third-party vendors across AI SaaS, DTC Shopify, and DevTools', () => {
    const collectVendors = (id: 'ai-saas-10' | 'dtc-shopify-10' | 'devtools-10') => {
      const demo = getIndustryDemoBatch(id);
      const names = new Set<string>();
      for (const res of Object.values(demo.results)) {
        for (const v of getDetectedVendors(res)) names.add(v.name);
      }
      return names;
    };

    const aiVendors = collectVendors('ai-saas-10');
    expect(aiVendors.has('Anthropic')).toBe(true);
    expect(aiVendors.has('OpenAI')).toBe(true);
    expect(aiVendors.has('Cursor')).toBe(true);

    const dtcVendors = collectVendors('dtc-shopify-10');
    expect(dtcVendors.has('Shopify')).toBe(true);
    expect(dtcVendors.has('Klaviyo')).toBe(true);

    const devVendors = collectVendors('devtools-10');
    expect(devVendors.has('Anthropic')).toBe(true);
    expect(devVendors.has('Cloudflare')).toBe(true);
    expect(devVendors.has('1Password')).toBe(true);
  });
});
