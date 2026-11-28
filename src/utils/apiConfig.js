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

const NETWORK_ERROR_PATTERN =
  /failed to fetch|networkerror|load failed|network request failed|err_network|internet disconnected|the internet connection appears to be offline/i;

export const isNetworkFetchError = (err) => {
  if (!err) return false;
  if (err.isNetworkError === true) return true;
  const msg = String(err.message || err || '');
  return NETWORK_ERROR_PATTERN.test(msg);
};

export const getLocalizedNetworkMessage = (lang) => {
  const activeLang =
    lang ||
    (typeof window !== 'undefined' && typeof localStorage !== 'undefined'
      ? localStorage.getItem('i18nextLng')
      : null) ||
    'en';
  if (String(activeLang).toLowerCase().startsWith('id')) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda atau coba beberapa saat lagi.';
  }
  return 'Unable to connect to the server. Please check your internet connection or try again later.';
};

export const safeFetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (err) {
    if (isNetworkFetchError(err) || err instanceof TypeError) {
      const friendlyError = new Error(getLocalizedNetworkMessage());
      friendlyError.isNetworkError = true;
      friendlyError.cause = err;
      throw friendlyError;
    }
    throw err;
  }
};

export const getFriendlyErrorMessage = (err, fallbackMessage = '') => {
  if (isNetworkFetchError(err)) {
    return getLocalizedNetworkMessage();
  }
  return err?.message || fallbackMessage || getLocalizedNetworkMessage();
};

export const getAuthErrorMessage = (err, t, flow = 'login') => {
  if (isNetworkFetchError(err)) {
    return t(`auth.${flow}.errorNetwork`);
  }
  return err?.message || t(`auth.${flow}.errorDefault`);
};
