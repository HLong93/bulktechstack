// A record can be referenced by several cards, and IDs repeat across reports.
const openers = new WeakMap<HTMLDetailsElement, HTMLButtonElement>();

export function inspectRecord(row: HTMLDetailsElement, opener: HTMLButtonElement) {
  openers.set(row, opener);
  row.open = true;
  row.querySelector('summary')?.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'start' });
}

export function restoreRecordFocus(row: HTMLDetailsElement) {
  const opener = openers.get(row);
  openers.delete(row);
  if (!opener?.isConnected) return;

  // The user may have collapsed “more findings” while the record was open.
  const target = opener.closest('details:not([open])')?.querySelector('summary') ?? opener;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
}
