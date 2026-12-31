// Match the entire exchange or nameserver, never a substring of a TXT record.
const rules: Record<string, [string, RegExp]> = {
  'google-workspace': ['MX', /^(?:smtp\.google\.com|(?:alt[1-4]\.)?aspmx\.l\.google\.com|aspmx[23]\.googlemail\.com)$/],
  'microsoft-365': ['MX', /^[a-z0-9-]+\.mail\.protection\.outlook\.com$/],
  cloudflare: ['NS', /^[a-z]+\.ns\.cloudflare\.com$/],
  'route-53': ['NS', /^ns-\d{1,4}\.awsdns-\d{2}\.(?:com|net|org|co\.uk)$/],
  digitalocean: ['NS', /^ns[123]\.digitalocean\.com$/],
};

export function check(slug: string, input: string) {
  const [type, pattern] = rules[slug];
  const hits = new Set<string>();
  const others = new Set<string>();
  const owners = new Set<string>();
  for (const line of input.toLowerCase().split(/\r?\n/)) {
    const row = /^(?:(@|[a-z0-9-]+(?:\.[a-z0-9-]+)+\.?)\s+(?:\d+\s+)?(?:in\s+)?)?(mx|ns)\s+(?:(\d{1,5})\s+)?([a-z0-9.-]+)$/.exec(line.trim());
    if (!row || row[2] !== type.toLowerCase()) continue;
    const [, owner, , priority, target] = row;
    if ((type === 'MX') !== Boolean(priority) || Number(priority) > 65535) continue;
    if (owner) owners.add(owner.replace(/\.$/, ''));
    const host = target.replace(/\.$/, '');
    const valid = host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
    (valid && pattern.test(host) ? hits : others).add(target);
  }
  if (!hits.size) return `Unknown — no matching ${type} target. Check the record type and format.`;
  if (owners.size > 1) return 'Conflict — paste records for one DNS owner at a time.';
  const evidence = `${type}: ${[...hits].join(', ')}`;
  return others.size ? `Conflict — ${evidence}. Other targets: ${[...others].join(', ')}. Check the cutover before drawing conclusions.` : `Match — ${evidence}. This identifies a target, not an active account.`;
}
