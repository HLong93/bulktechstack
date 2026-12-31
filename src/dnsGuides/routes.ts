const source = 'https://github.com/HLong93/bulktechstack/tree/main/';
export const installGuides = {
  'Chrome DNS Inspector': source + 'extensions/chrome-bulktechstack',
  'CSV CLI for Node.js': source + 'packages/cli',
};

export const providers = {
  'google-workspace': 'Google Workspace',
  'microsoft-365': 'Microsoft 365',
  cloudflare: 'Cloudflare',
  'route-53': 'Amazon Route 53',
  digitalocean: 'DigitalOcean',
};
export type Provider = keyof typeof providers;
export const paths = Object.keys(providers).map(key => `/dns/${key}/`);
