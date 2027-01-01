import { describe, expect, it, vi } from 'vitest';
import { VERIFIED_SNAPSHOT_RESULTS } from '../engine/verifiedSnapshot';
import {
  AiAuditBriefError,
  SAMPLE_AUDIT_PRESETS,
  buildInstantLocalAuditBrief,
  fetchAiAuditBrief,
  formatAuditBriefMarkdown,
  mapScanResultsToAuditDomains,
} from './aiAuditBrief';

describe('src/lib/aiAuditBrief client helper', () => {
  it('maps verified DNS scan results to Zero-PII domain inputs without leaking CRM or extra columns', () => {
    const mapped = mapScanResultsToAuditDomains(VERIFIED_SNAPSHOT_RESULTS, 10);
    expect(mapped).toHaveLength(5);
    expect(mapped.map((d) => d.host)).toEqual([
      'stripe.com',
      'linear.app',
      'figma.com',
      'vercel.com',
      'hubspot.com',
    ]);

    const vercel = mapped.find((d) => d.host === 'vercel.com')!;
    expect(vercel.dmarcPolicy).toBe('p=quarantine');
    expect(vercel.spfLookupCount).toBe(8);
    expect(vercel.spfStatus).toBe('warning');
    expect(vercel.vendors.length).toBeGreaterThan(3);

    // Ensure strictly allowed Zero-PII keys only
    for (const item of mapped) {
      expect(Object.keys(item).sort()).toEqual([
        'blindSpotPct',
        'caaIssuers',
        'dmarcPolicy',
        'hasSpf',
        'host',
        'maturityComposite',
        'spfLookupCount',
        'spfStatus',
        'vendors',
      ]);
    }
  });

  it('ships 3 instant sample presets that build valid deterministic briefs with <=85w email and <=280c LinkedIn DM', () => {
    expect(SAMPLE_AUDIT_PRESETS).toHaveLength(3);
    for (const preset of SAMPLE_AUDIT_PRESETS) {
      const brief = buildInstantLocalAuditBrief({
        domains: preset.domains,
        persona: preset.defaultPersona,
      });
      expect(brief.mode).toBe('deterministic');
      expect(brief.pitchAngles).toHaveLength(3);
      expect(brief.securityGapCard.discoveryQuestions).toHaveLength(2);
      expect(brief.outreachPack.coldEmail.wordCount).toBeLessThanOrEqual(85);
      expect(brief.outreachPack.linkedinDm.charCount).toBeLessThanOrEqual(280);
      expect(brief.outreachPack.preCallBrief.length).toBeGreaterThanOrEqual(4);

      const md = formatAuditBriefMarkdown(brief, preset.domains, preset.label);
      expect(md).toContain('# BulkTechStack AI Prospect Tech-Audit & Pitch Brief');
      expect(md).toContain(preset.domains[0].host);
      expect(md).toContain(brief.outreachPack.coldEmail.subject);
    }
  });

  it('falls back seamlessly to local deterministic engine when /api/ai-audit-brief is unavailable offline/static', async () => {
    const offlineFetch = vi.fn(async () => {
      throw new Error('Failed to fetch');
    });

    const outcome = await fetchAiAuditBrief(
      {
        domains: SAMPLE_AUDIT_PRESETS[1].domains,
        persona: 'security',
        goal: 'Pitch DMARC hardening to Sarah Jenkins at sarah@fintech.io',
      },
      { fetchImpl: offlineFetch as unknown as typeof fetch }
    );

    expect(outcome.source).toBe('local-fallback');
    expect(outcome.brief.mode).toBe('deterministic');
    expect(outcome.brief.strippedPiiCount).toBeGreaterThanOrEqual(2);
    const serialized = JSON.stringify(outcome.brief);
    expect(serialized).not.toContain('sarah@fintech.io');
    expect(serialized).not.toContain('Sarah Jenkins');
  });

  it('surfaces PII_REJECTED error from API instead of silently ignoring rejection', async () => {
    const rejectFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: 'PII_REJECTED',
          message: 'Personal or CRM identifier fields are not permitted.',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      fetchAiAuditBrief(
        {
          domains: SAMPLE_AUDIT_PRESETS[0].domains,
          persona: 'revops',
        },
        { fetchImpl: rejectFetch as unknown as typeof fetch }
      )
    ).rejects.toThrow(AiAuditBriefError);
  });
});
