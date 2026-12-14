import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const api = axios.create({ baseURL, withCredentials: true });
let refreshing = false;
let waitingRequests = [];

function saveTokens(data) {
  const payload = data?.data || data;
  if (payload?.accessToken) localStorage.setItem('accessToken', payload.accessToken);
  if (payload?.refreshToken) localStorage.setItem('refreshToken', payload.refreshToken);
  return payload?.accessToken;
}

function flushWaitingRequests(error, token) {
  waitingRequests.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  waitingRequests = [];
}

function clearSession() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  if (window.location.pathname !== '/login') window.location.assign('/login');
}

api.interceptors.request.use((request) => {
  const token = localStorage.getItem('accessToken');
  if (token) request.headers.Authorization = 'Bearer ' + token;
  return request;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const status = error.response?.status;
    const url = request?.url || '';
    if (status !== 401 || !request || url.includes('/auth/login')) {
      return Promise.reject(error);
    }
    if (request._retry || url.includes('/auth/refresh')) {
      clearSession();
      return Promise.reject(error);
    }

    if (refreshing) {
      request._retry = true;
      return new Promise((resolve, reject) => {
        waitingRequests.push({ resolve, reject });
      }).then((token) => {
        request.headers.Authorization = 'Bearer ' + token;
        return api(request);
      });
    }

    request._retry = true;
    refreshing = true;
    try {
      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) throw new Error('No refresh token is available.');
      const response = await axios.post(baseURL + '/auth/refresh', { refreshToken });
      const token = saveTokens(response.data);
      if (!token) throw new Error('Refresh response did not include an access token.');
      flushWaitingRequests(null, token);
      request.headers.Authorization = 'Bearer ' + token;
      return await api(request);
    } catch (refreshError) {
      flushWaitingRequests(refreshError);
      clearSession();
      return Promise.reject(refreshError);
    } finally {
      refreshing = false;
    }
  },
);

export default api;
