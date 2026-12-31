export interface Inspection {
  domain: string;
  status: 'ok' | 'partial' | 'error' | 'nxdomain';
  mx: string[];
  ns: string[];
  cname: string[];
  spf: string[];
  dmarc: string[];
  mail: string[];
  dns: string[];
  cdn: string[];
  errors: string[];
}
export function queryPolicy(domain: string, field: 'spf' | 'dmarc', request?: typeof fetch): Promise<{
  values: string[]; error?: string; missing?: boolean;
}>;
export function querySecurity(name: string, field: 'dkim' | 'caa' | 'ds' | 'dnskey', request?: typeof fetch): Promise<{
  values: string[]; error?: string; missing?: boolean; authenticated?: boolean;
}>;
export function normalize(input: string): string;
export function inspect(input: string, request?: typeof fetch): Promise<Inspection>;
