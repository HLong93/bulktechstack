import {describe, expect, it, vi} from 'vitest';
import {settleCredit, shouldSettle} from './credits';

describe('CSV Pack accounting', () => {
  it.each([
    [10, 10, 10, false, false],
    [250, 0, 0, false, false],
    [250, 250, 0, false, false],
    [250, 250, 10, false, false],
    [250, 140, 140, false, false],
    [250, 250, 250, true, false],
    [11, 11, 11, false, true],
    [250, 250, 250, false, true],
    [251, 251, 251, false, false],
  ] as const)('requested %i, finished %i, usable %i, stopped %s', (total,done,usable,aborted,expected) => {
    expect(shouldSettle(total, done, usable, aborted)).toBe(expected);
  });
  it('retains the action after a lost acknowledgement without including the CSV', async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({used:true}));
    expect(await settleCredit('only-action-id', send)).toBe('settled');
    expect(send.mock.calls.map(([url, req]) => [url, req?.body])).toEqual([
      ['/api/pay/use','{"action":"only-action-id"}'], ['/api/pay/use','{"action":"only-action-id"}'],
    ]);
  });
  it('does not retry an exhausted pack', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({error:'no_credit'}, {status:409}));
    expect(await settleCredit('spent', send)).toBe('empty');
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('keeps an unconfirmed delivery pending for manual confirmation', async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    expect(await settleCredit('pending', send)).toBe('retry');
    expect(send).toHaveBeenCalledTimes(2);
  });
});
