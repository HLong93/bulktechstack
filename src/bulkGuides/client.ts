import { inspect, normalize, queryPolicy, type Inspection } from '../../packages/cli/dns.mjs';
import { dmarcRow, spfRow } from './audit';
import { rows, sample, sampleRows } from './rows';
import type { View } from './routes';

export function mount() {
  const form = document.querySelector<HTMLFormElement>('form[data-view]');
  if (!form) return;
  const view = form.dataset.view as View;
  const input = form.querySelector('textarea')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const output = form.querySelector('output')!;
  const table = document.querySelector('table')!;
  const body = table.tBodies[0];
  let revision = 0;
  function clear() {
    revision++;
    body.replaceChildren();
    table.hidden = true;
    submit.disabled = false;
    output.textContent = '';
  }
  function show(results: string[][], caption: string) {
    table.caption!.textContent = caption;
    body.replaceChildren();
    for (const cells of results) {
      const row = body.insertRow();
      for (const cell of cells) row.insertCell().textContent = cell;
    }
    table.hidden = false;
  }
  input.addEventListener('input', clear);
  form.querySelector('button[type=button]')!.addEventListener('click', () => {
    clear();
    input.value = sample.map(r => r.domain).join('\n');
    show(sampleRows(view), 'Sample results · illustrative only');
    output.textContent = 'Sample loaded locally. No requests sent.';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    clear();
    const current = revision;
    const hosts = new Set<string>();
    for (const [i, line] of input.value.split('\n').entries()) {
      if (!line.trim()) continue;
      try { hosts.add(normalize(line)); } catch {
        output.textContent = `Line ${i + 1}: enter a public hostname, not a URL, IP or local name.`;
        return;
      }
    }
    if (!hosts.size || hosts.size > 10) {
      output.textContent = hosts.size ? 'Reduce your list to 10 unique hostnames or fewer.' : 'Enter at least one hostname.';
      return;
    }
    submit.disabled = true;
    const results: Inspection[] = [];
    const policies: string[][] = [];
    try {
      for (const host of hosts) {
        output.textContent = `Checking ${results.length + policies.length + 1} of ${hosts.size}`;
        let display: string[][];
        if (view === 'spf' || view === 'dmarc') {
          policies.push(view === 'spf' ? await spfRow(host, () => revision === current)
            : dmarcRow(host, await queryPolicy(host, 'dmarc')));
          display = policies;
        } else {
          results.push(await inspect(host));
          display = rows(view, results);
        }
        if (revision !== current) return;
        show(display, 'DNS results');
      }
      output.textContent = `Checked ${hosts.size} of ${hosts.size}.`;
    } catch {
      if (revision === current) output.textContent = 'Check interrupted. Remaining results unavailable.';
    } finally {
      if (revision === current) submit.disabled = false;
    }
  });
  form.hidden = false;
}
mount();
