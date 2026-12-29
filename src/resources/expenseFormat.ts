export function formatPurchaseDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return '';
  // A receipt records a calendar day, not a timestamp in the viewer's time zone.
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '';
  return date.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
}

export function formatReceiptTotal(value: string): string {
  const amount = value.trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) return '';
  return Number(amount).toLocaleString('en-US', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
}
