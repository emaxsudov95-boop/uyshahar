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

// O'yin: hamyon, sotib olish/sotish, qurish, ish, poyga, do'stlar xonalari
export const Game = {
  me: () => api.get('/game/me').then(data),
  buy: (id, useRoom = false) => api.post(`/game/buy/${id}`, { useRoom }).then(data),
  sell: (id, mode, price) => api.post(`/game/sell/${id}`, { mode, price }).then(data),
  unlist: (id) => api.post(`/game/unlist/${id}`).then(data),
  demolish: (id) => api.post(`/game/demolish/${id}`).then(data),
  build: (body) => api.post('/game/build', body).then(data),
  work: (job, params = {}) => api.post('/game/work', { ...params, job }).then(data),
  race: (time, place) => api.post('/game/race', { time, place }).then(data),
  races: () => api.get('/game/races').then(data),
  leaders: () => api.get('/game/leaders').then(data),
  room: () => api.get('/game/rooms/mine').then(data),
  createRoom: (name) => api.post('/game/rooms', { name }).then(data),
  joinRoom: (code) => api.post('/game/rooms/join', { code }).then(data),
  leaveRoom: () => api.post('/game/rooms/leave').then(data),
  contribute: (amount) => api.post('/game/rooms/contribute', { amount }).then(data),
  // shahar hayoti: jarimalar, avtomoyka, City Mall, oshxona
  fine: (kind, speed, limit) => api.post('/game/fine', { kind, speed, limit }).then(data),
  service: (kind, dmg) => api.post('/game/service', { kind, dmg }).then(data),
  shop: (items) => api.post('/game/shop', { items }).then(data),
  cook: (recipe) => api.post('/game/cook', { recipe }).then(data),
  eat: (item) => api.post('/game/eat', { item }).then(data),
  fuel: (liters) => api.post('/game/service', { kind: 'fuel', liters }).then(data),
  fare: (kind) => api.post('/game/fare', { kind }).then(data), // avtobus, metro
  meal: (item) => api.post('/game/meal', { item }).then(data),
  wear: (outfit) => api.post('/game/wear', { outfit }).then(data),
  taxi: (meters) => api.post('/game/taxi', { meters }).then(data), // Sensey Go taksi
  boat: (id, mode) => api.post('/game/boat', { id, mode }).then(data), // qayiq: sotib olish yoki ijara
};

/** Socket.io serveri manzili: GitHub Pages'da — Render, lokal/Render'da — shu sayt (Vite proxy yoki Render rewrite emas, to'g'ridan-to'g'ri API) */
export function socketUrl() {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '');
  if (typeof location === 'undefined') return '';
  const h = location.hostname;
  // lokal (kompyuter yoki shu Wi-Fi'dagi telefon) — Vite /socket.io proxy
  const local = h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
  if (local) return '';
  // internetdagi har qanday manzil (onrender.com, github.io, senseycity.uz ...) — to'g'ridan-to'g'ri API serveriga
  return RENDER_API.replace(/\/api$/, '');
}
