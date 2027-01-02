// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WATCHLIST_RESWEEP_ICS_FILENAME,
  WATCHLIST_RESWEEP_URL,
  buildWatchlistResweepIcs,
  downloadWatchlistResweepIcs,
} from './watchlistCalendar';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HLO-1271: watchlistCalendar pure local RFC 5545 .ics reminder', () => {
  it('generates valid CRLF RFC 5545 .ics scheduled 30 days ahead with zero domains or CRM IDs', () => {
    const fixedNow = new Date('2027-01-02T14:30:00.000Z');
    const ics = buildWatchlistResweepIcs(10, fixedNow);

    // Strictly CRLF line endings
    expect(ics.endsWith('\r\n')).toBe(true);
    const strippedCrlf = ics.replace(/\r\n/g, '');
    expect(strippedCrlf).not.toContain('\n');
    expect(strippedCrlf).not.toContain('\r');

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('DTSTAMP:20270102T143000Z\r\n');
    // 2027-01-02 + 30 days = 2027-02-01 09:00:00Z - 09:15:00Z
    expect(ics).toContain('DTSTART:20270201T090000Z\r\n');
    expect(ics).toContain('DTEND:20270201T091500Z\r\n');
    expect(ics).toContain(
      'SUMMARY:Re-sweep BulkTechStack Watchlist (10 accounts) for DNS & mail-auth drift\r\n'
    );
    expect(ics).toContain(`URL:${WATCHLIST_RESWEEP_URL}\r\n`);
    expect(ics).toContain('zero server storage');
    expect(ics).toContain('END:VEVENT\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');

    // Privacy & honesty: zero cloud alert claims, zero customer domains or CRM IDs
    expect(ics).not.toMatch(/email alert|cloud monitor|automated alert/i);
    expect(ics).not.toMatch(/stripe\.com|SFDC-/i);
  });

  it('uses singular grammar for 1 account and clamps invalid counts safely', () => {
    const ics = buildWatchlistResweepIcs(1, new Date('2027-01-02T00:00:00.000Z'));
    expect(ics).toContain(
      'SUMMARY:Re-sweep BulkTechStack Watchlist (1 account) for DNS & mail-auth drift\r\n'
    );

    const clamped = buildWatchlistResweepIcs(999, new Date('2027-01-02T00:00:00.000Z'));
    expect(clamped).toContain('(50 accounts)');
  });

  it('downloads locally via Blob + ObjectURL with immediate revokeObjectURL and zero network calls', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:local-ics-test');
    const revokeObjectURL = vi.fn<(url: string) => void>();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const ok = downloadWatchlistResweepIcs(10, new Date('2027-01-02T10:00:00.000Z'));
    expect(ok).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0][0] as Blob;
    expect(blobArg.type).toBe('text/calendar;charset=utf-8');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-ics-test');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(WATCHLIST_RESWEEP_ICS_FILENAME).toBe('bulktechstack-watchlist-resweep-30d.ics');
  });
});
