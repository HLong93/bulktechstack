export const providers = {
  'google-workspace': 'Google Workspace',
  'microsoft-365': 'Microsoft 365',
  cloudflare: 'Cloudflare',
  'route-53': 'Amazon Route 53',
  digitalocean: 'DigitalOcean',
};
export type Provider = keyof typeof providers;
export const paths = Object.keys(providers).map(key => `/dns/${key}/`);
