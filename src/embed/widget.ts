import './copy';
import { endpoint, normalizeRoot, type CheckResult, type Signal } from './contract';

const field = document.querySelector('input')!;
const submit = document.querySelector<HTMLButtonElement>('#check')!;
const message = document.querySelector('#message')!;
const dns = document.querySelector('#dns')!;
const mail = document.querySelector('#mail')!;
const hint = message.textContent;
const invalid = 'Enter one public root domain, without https:// or a path.';
const labels = { unknown: 'Unknown provider', absent: 'No record', null_mx: 'Mail declined', timeout: 'Timed out', unavailable: 'Unavailable' };
const describe = (row: Signal) => row.state === 'matched' ? row.label : labels[row.state];
let active: AbortController | undefined;
let retryAt = 0;

// The copied HTML supplies its own clickable credit below the sandbox.
const embedded = window.self !== window.top;
document.querySelector('details')!.hidden = embedded;
document.querySelector('footer')!.hidden = embedded;
submit.disabled = false;

function show(text: string, error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
}
function countdown() {
  if (active && retryAt <= Date.now()) return;
  const seconds = Math.ceil((retryAt - Date.now()) / 1000);
  submit.disabled = seconds > 0;
  if (seconds > 0) {
    show(`Too many checks. Try again in ${seconds}s.`, true);
    window.setTimeout(countdown, 1000);
  } else show('Ready to check again.');
}
function clear() {
  active?.abort();
  active = undefined;
  dns.textContent = mail.textContent = '—';
  field.removeAttribute('aria-invalid');
  if (!retryAt || retryAt <= Date.now()) {
    show(hint ?? '');
    submit.disabled = false;
  }
}
field.addEventListener('input', clear);
window.addEventListener('pagehide', clear);
// The sandbox forbids even intercepted form submissions. Keep Enter accessible without allow-forms.
field.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing && !event.repeat) submit.click();
});
submit.addEventListener('click', async () => {
  if (submit.disabled) return;
  clear();
  const domain = normalizeRoot(field.value);
  if (!domain) {
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    show(invalid, true);
    return;
  }
  field.value = domain;
  const controller = active = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  submit.disabled = true;
  show('Checking public NS and MX records…');
  try {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain }), signal: controller.signal,
    });
    if (active !== controller) return;
    if (response.status === 429) {
      retryAt = Date.now() + 1000 * (Number(response.headers.get('Retry-After')) || 60);
      countdown();
    } else if (response.status === 422) {
      field.setAttribute('aria-invalid', 'true');
      show(invalid, true);
    } else if (!response.ok) {
      show(response.status === 504 ? 'Lookup timed out. Try again.' : 'DNS check unavailable. Try again later.', true);
    } else {
      const result = await response.json() as CheckResult;
      if (active !== controller) return;
      dns.textContent = describe(result.dns);
      mail.textContent = describe(result.mail);
      show({
        ok: `${result.cached ? 'Cached' : 'Checked'} at ${result.asOf.slice(11, 19)} UTC. Routing is not proof of a subscription.`,
        partial: 'Incomplete lookup. Retry before drawing conclusions.',
        empty: 'No NS or MX returned. This does not rule out mail delivery.',
        nxdomain: 'The resolver reported that this name does not exist.',
      }[result.status]);
    }
  } catch {
    if (active === controller) show(controller.signal.aborted ? 'Lookup timed out. Try again.' : 'Could not reach the checker. Try again.', true);
  } finally {
    window.clearTimeout(timer);
    if (active === controller) {
      active = undefined;
      submit.disabled = retryAt > Date.now();
    }
  }
});
