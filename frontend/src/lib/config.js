let config = null;

export async function loadConfig() {
  const res = await fetch('/config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json could not be loaded');
  config = await res.json();
  return config;
}

export const getConfig = () => config || {};

export const isConfigured = () => {
  const c = getConfig();
  return Boolean(c.publicApiUrl && c.customerApiUrl && c.adminApiUrl && c.userPoolId && c.userPoolClientId && c.adminPoolId && c.adminPoolClientId);
};

// Package images are stored as "/images/..." (served by CloudFront) or as full https:// URLs.
export function imageUrl(src) {
  if (!src) return '';
  if (src.startsWith('/images/')) return `${getConfig().imagesBaseUrl || ''}${src}`;
  return src;
}
