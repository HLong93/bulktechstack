import { describe, expect, it, vi } from 'vitest';
import { inspectRecord, restoreRecordFocus } from './decoderFocus';

function record(id: string) {
  const summary = { focus: vi.fn() };
  const row = { id, open: false, querySelector: vi.fn().mockReturnValue(summary), scrollIntoView: vi.fn() } as unknown as HTMLDetailsElement;
  return { row, summary };
}

function button() {
  return { isConnected: true, focus: vi.fn(), scrollIntoView: vi.fn(), closest: vi.fn().mockReturnValue(null) } as unknown as HTMLButtonElement;
}

describe('D08 · decoder evidence focus', () => {
  it('returns from the raw summary to the exact opener only once, not on later direct toggles', () => {
    const { row, summary } = record('E1');
    const email = button();
    inspectRecord(row, email);
    expect(row.open).toBe(true);
    expect(row.querySelector).toHaveBeenCalledWith('summary');
    expect(summary.focus).toHaveBeenCalledOnce();
    expect(email.focus).not.toHaveBeenCalled();
    row.open = false;
    restoreRecordFocus(row);
    expect(email.focus).toHaveBeenCalledOnce();
    expect(email.scrollIntoView).toHaveBeenCalledOnce();
    restoreRecordFocus(row);
    expect(email.focus).toHaveBeenCalledOnce();
  });

  it('keeps independent open records and uses the latest card for shared evidence', () => {
    const first = record('E1').row, shared = record('E22').row;
    const email = button(), security = button(), crm = button();
    inspectRecord(first, email);
    inspectRecord(shared, security);
    inspectRecord(shared, crm);
    first.open = false;
    restoreRecordFocus(first);
    expect(email.focus).toHaveBeenCalledOnce();
    expect(crm.focus).not.toHaveBeenCalled();
    shared.open = false;
    restoreRecordFocus(shared);
    expect(crm.focus).toHaveBeenCalledOnce();
    expect(security.focus).not.toHaveBeenCalled();
  });

  it('does not reuse a prior report’s opener for a direct toggle of the same ID', () => {
    const previous = button();
    inspectRecord(record('E1').row, previous);
    restoreRecordFocus(record('E1').row);
    expect(previous.focus).not.toHaveBeenCalled();
  });
});
