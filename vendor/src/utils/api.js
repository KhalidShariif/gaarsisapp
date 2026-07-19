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

    // Unauthorized / forbidden → clear session and bounce to the unified login.
    if (status === 401 || status === 403) {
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
