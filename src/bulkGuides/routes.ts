export const bulkPages = {
  mx: { path: '/bulk-mx-lookup/', title: 'Bulk MX Lookup' },
  policy: { path: '/bulk-spf-dmarc-checker/', title: 'Bulk SPF and DMARC Checker' },
  ns: { path: '/bulk-nameserver-lookup/', title: 'Bulk Nameserver Lookup' },
  all: { path: '/cli-and-extension/', title: 'DNS CLI and Chrome Extension' },
};
export type View = keyof typeof bulkPages;
export const views = Object.keys(bulkPages) as View[];
