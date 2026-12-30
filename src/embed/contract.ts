export const endpoint = '/api/embed/v1/dns-check';
export const widgetPath = '/embed/dns-check/';
// Keep the removable credit outside the opaque frame. No popups or top navigation from the widget.
export const embedHtml = `<iframe src="https://bulktechstack.com${widgetPath}" title="Check DNS for one domain" width="440" height="400" style="display:block;width:100%;max-width:440px;border:0" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts" credentialless></iframe>
<small style="display:block;font-size:14px;line-height:44px">DNS check by <a href="https://bulktechstack.com/" target="_blank" rel="nofollow noopener noreferrer">bulktechstack.com</a></small>`;

export type Signal = { state: 'matched'; label: string } | {
  state: 'unknown' | 'absent' | 'null_mx' | 'timeout' | 'unavailable'; label: null;
};
export interface CheckResult {
  status: 'ok' | 'partial' | 'empty' | 'nxdomain';
  dns: Signal;
  mail: Signal;
  cached: boolean;
  asOf: string;
}

// Shared cheap syntax screen. Only the server carries the full public suffix list.
export function normalizeRoot(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 512 || /[^\x00-\x7f]/.test(input)) return null;
  const name = input.trim().toLowerCase().replace(/\.$/, '');
  const labels = name.split('.');
  if (name.length > 253 || labels.length < 2 || !/^[a-z]{2,63}$/.test(labels.at(-1)!)) return null;
  if (labels.some(label => label.startsWith('xn--') || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  if (/\.(?:arpa|localhost|local|lan|home|internal|invalid|onion|test|example|corp|private)$/.test(name)) return null;
  return name;
}
