const normalizeBaseUrl = (raw) => String(raw || '').trim().replace(/\/+$/, '');

/**
 * Resolves the backend base URL without trailing slashes so path concatenation never yields "//api".
 */
export const getApiBaseUrl = (configuredUrl = import.meta.env?.VITE_API_BASE_URL) => {
  const cleaned = normalizeBaseUrl(configuredUrl);
  if (cleaned) return cleaned;
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return `${proto}//${host}:8001`;
    }
  }
  return 'http://127.0.0.1:8001';
};

export const API_BASE_URL = getApiBaseUrl();

export const buildApiUrl = (path = '', baseUrl = API_BASE_URL) => {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
};
