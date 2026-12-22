import axios from 'axios';

const RAW_API_BASE_URL = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:5000/api';
const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '');

const STORE_KEY = 'gaminggear-store';
const AUTH_KEY = 'gaminggear-auth';
const CART_KEY = 'gaminggear-cart';
const WISHLIST_KEY = 'gaminggear-wishlist';

let authHandlers = {
  getToken: null,
  onUnauthorized: null,
};

let isRedirectingToAuth = false;

export const registerAuthHandlers = ({ getToken, onUnauthorized } = {}) => {
  authHandlers = {
    getToken: typeof getToken === 'function' ? getToken : authHandlers.getToken,
    onUnauthorized:
      typeof onUnauthorized === 'function' ? onUnauthorized : authHandlers.onUnauthorized,
  };
};

export const getStoredToken = () => {
  const memoryToken = authHandlers.getToken?.();
  if (memoryToken) return memoryToken;

  if (typeof window === 'undefined') return null;

  try {
    const authRaw = localStorage.getItem(AUTH_KEY);
    if (authRaw) {
      const auth = JSON.parse(authRaw);
      if (auth?.token) return auth.token;
    }

    const storeRaw = localStorage.getItem(STORE_KEY);
    if (storeRaw) {
      const parsed = JSON.parse(storeRaw);
      if (parsed?.state?.token) return parsed.state.token;
    }

    return localStorage.getItem('token') || null;
  } catch {
    return null;
  }
};

export const clearStoredSession = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORE_KEY);
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(WISHLIST_KEY);
    localStorage.removeItem('token');
  } catch {
    // Ignore storage access errors
  }
};

export const getApiErrorMessage = (error, fallback = 'Đã xảy ra lỗi, vui lòng thử lại') =>
  error?.response?.data?.message || error?.message || fallback;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const message = String(error?.response?.data?.message || '');
    const requestUrl = String(error?.config?.url || '');

    const isAuthCredentialRequest =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');
    const isLockedAccountError = status === 403 && message.toLowerCase().includes('bị khóa');

    if (!isAuthCredentialRequest && (status === 401 || isLockedAccountError)) {
      if (authHandlers.onUnauthorized) {
        authHandlers.onUnauthorized();
      } else {
        clearStoredSession();
      }

      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== '/auth' &&
        !isRedirectingToAuth
      ) {
        isRedirectingToAuth = true;
        window.location.assign('/auth');
      }
    }

    return Promise.reject(error);
  }
);

export default api;
