import axios from 'axios';
import { getToken, clearSession } from './auth';

const resolveDefaultApiUrl = () => {
  if (typeof window === 'undefined' || !window.location?.hostname) {
    return 'http://localhost:5001/api';
  }
  return 'http://' + window.location.hostname + ':5001/api';
};

// Centralized, environment-configurable API base URL.
export const API_URL = import.meta.env.VITE_API_URL || resolveDefaultApiUrl();
export const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');

export const getUploadUrl = (urlPath) => {
  if (!urlPath) return '';
  if (urlPath.startsWith('http://') || urlPath.startsWith('https://')) return urlPath;
  const baseUrl = SOCKET_URL || (typeof window !== 'undefined' ? 'http://' + window.location.hostname + ':5001' : 'http://localhost:5001');
  return `${baseUrl.replace(/\/+$/, '')}/${urlPath.replace(/^\/+/, '')}`;
};

const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = String(originalRequest?.url || '');

    // Skip auto-redirect for login/register endpoints — let Login.jsx handle auth errors directly.
    // (Heartbeat and other session-management endpoints should still trigger redirect on 401/403.)
    const isLoginEndpoint =
      requestUrl.includes('/staff/login') ||
      requestUrl.includes('/vendor/login') ||
      requestUrl.includes('/forgot-password') ||
      requestUrl.includes('/reset-password') ||
      requestUrl.includes('/admin/login');

    // Unauthorized / forbidden from a protected endpoint → clear session and bounce to login.
    if ((status === 401 || status === 403) && !isLoginEndpoint) {
      clearSession();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }

    // Retry a failed request once (network blips), but never retry auth failures.
    if (originalRequest && !originalRequest._retry && !status) {
      originalRequest._retry = true;
      try {
        return await api(originalRequest);
      } catch (retryErr) {
        return Promise.reject(retryErr);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
