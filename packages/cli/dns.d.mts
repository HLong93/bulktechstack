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
export function normalize(input: string): string;
export function inspect(input: string, request?: typeof fetch): Promise<Inspection>;
