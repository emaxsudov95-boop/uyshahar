// Backend bilan aloqa (axios). Token localStorage'da saqlanadi.
import axios from 'axios';

export const TOKEN_KEY = 'uys-token';

// GitHub Pages'da sayt Render'dagi serverga murojaat qiladi, lokal ishlaganda — Vite proxy orqali
export const RENDER_API = 'https://uyshahar-3d-api.onrender.com/api';
const onPages = typeof location !== 'undefined' && location.hostname.endsWith('github.io');

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (onPages ? RENDER_API : '/api'),
  timeout: 20000,
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export function errMsg(e) {
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.code === 'ECONNABORTED') return 'Server javob bermadi';
  if (e?.message === 'Network Error' || [404, 405, 502, 504].includes(e?.response?.status)) return "Server bilan aloqa yo'q (demo rejim)";
  return 'Xatolik yuz berdi';
}

const data = (r) => r.data;

export const Auth = {
  register: (body) => api.post('/auth/register', body).then(data),
  login: (body) => api.post('/auth/login', body).then(data),
  me: () => api.get('/auth/me').then(data),
  update: (body) => api.put('/auth/me', body).then(data),
};

export const Properties = {
  list: (params, opts = {}) => api.get('/properties', { params, ...opts }).then(data),
  get: (id) => api.get(`/properties/${id}`).then(data),
  plots: () => api.get('/properties/plots').then(data),
  mine: () => api.get('/properties/mine').then(data),
  create: (body) => api.post('/properties', body).then(data),
  update: (id, body) => api.put(`/properties/${id}`, body).then(data),
  remove: (id) => api.delete(`/properties/${id}`).then(data),
};

export const Favorites = {
  list: () => api.get('/favorites').then(data),
  toggle: (id) => api.post(`/favorites/${id}`).then(data),
};

export const Inquiries = {
  create: (body) => api.post('/inquiries', body).then(data),
  list: () => api.get('/inquiries').then(data),
  setStatus: (id, status) => api.patch(`/inquiries/${id}`, { status }).then(data),
};

export const Designs = {
  get: (propertyId) => api.get(`/designs/${propertyId}`).then(data),
  save: (propertyId, body) => api.put(`/designs/${propertyId}`, body).then(data),
};

export const Stats = {
  get: () => api.get('/stats').then(data),
};
