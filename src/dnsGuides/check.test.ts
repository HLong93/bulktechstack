import { describe, expect, it } from 'vitest';
import { check } from './check';
import { getVendorSpecById } from '../engine/vendorCatalog';

const cases = [
  ['google-workspace', 'MX 1 smtp.google.com', 'google_workspace'],
  ['google-workspace', 'MX 5 alt2.aspmx.l.google.com', 'google_workspace'],
  ['microsoft-365', 'MX 0 example-com.mail.protection.outlook.com', 'microsoft_365'],
  ['cloudflare', 'NS ada.ns.cloudflare.com', 'cloudflare'],
  ['route-53', 'NS ns-2048.awsdns-64.net', 'aws_route53'],
  ['digitalocean', 'NS ns1.digitalocean.com', ''],
];
describe.each(cases)('%s: %s', (slug, record, catalogId) => {
  it('recognizes typed evidence and preserves the catalog contract', () => {
    if (catalogId) expect(record.split(' ').at(-1)).toMatch(new RegExp(getVendorSpecById(catalogId)!.matchPattern!, 'i'));
    expect(check(slug, `example.org. 300 IN ${record.toUpperCase()}.`)).toMatch(/^Match/);
    expect(check(slug, `${record}\n${record.slice(0, record.lastIndexOf(' '))} other.example`)).toMatch(/^Conflict/);
  });
  it('rejects lookalikes, unknown types and incomplete records', () => {
    for (const value of ['', 'TXT '+record, record+'.invalid', record.split(' ').at(-1)!, 'MX 0 .', 'NS ns4.digitalocean.com', 'MX 0 notsmtp.google.com']) expect(check(slug, value)).toMatch(/^Unknown/);
  });
});
