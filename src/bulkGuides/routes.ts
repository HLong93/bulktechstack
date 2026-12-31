export const bulkPages = {
  mx: { path: '/bulk-mx-lookup/', title: 'Bulk MX Lookup' },
  policy: { path: '/bulk-spf-dmarc-checker/', title: 'Bulk SPF and DMARC Checker' },
  dmarc: { path: '/bulk-dmarc-checker/', title: 'Bulk DMARC Checker' },
  spf: { path: '/bulk-spf-lookup/', title: 'Bulk SPF Lookup' },
  agency: { path: '/agency-tech-stack-audit/', title: 'Agency Tech Stack Audit' },
  dkim: { path: '/bulk-dkim-checker/', title: 'Bulk DKIM Checker' },
  caa: { path: '/bulk-caa-dnssec-checker/', title: 'Bulk CAA and DNSSEC Checker' },
  headers: { path: '/bulk-security-headers-guide/', title: 'Bulk HTTP Security Headers Audit Guide' },
  ns: { path: '/bulk-nameserver-lookup/', title: 'Bulk Nameserver Lookup' },
  all: { path: '/cli-and-extension/', title: 'DNS CLI and Chrome Extension' },
};
export type View = keyof typeof bulkPages;
export const views = Object.keys(bulkPages) as View[];
