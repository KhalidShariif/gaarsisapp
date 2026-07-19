import axios from 'axios';

const resolveDefaultApiUrl = () => {
  if (typeof window === 'undefined' || !window.location?.hostname) {
    return 'http://localhost:5001/api';
  }

  return 'http://' + window.location.hostname + ':5001/api';
};

const API_URL = resolveDefaultApiUrl();

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || API_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      localStorage.removeItem('admin_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
