// ─── API Configuration ──────────────────────────────────────────────
// UPDATE this URL with your deployed backend URL after deploying to Render
const PROD_API_URL = 'https://hemoai-backend-t6qh.onrender.com/api';
const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:5001/api'
  : PROD_API_URL;
let authToken = localStorage.getItem('hemo_token') || null;

function authHeaders() {
  return { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) };
}

async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(API_BASE + path, { headers: authHeaders(), ...options });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (e) {
    console.error('API Error:', path, e.message);
    throw e;
  }
}

// ─── Auth ────────────────────────────────────────────────────────────
const API = {
  login: (email, password) => apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (data) => apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  me: () => apiFetch('/auth/me'),

  // Donors
  getDonors: (params = {}) => apiFetch('/donors?' + new URLSearchParams(params)),
  getDonorStats: () => apiFetch('/donors/stats'),
  updateDonor: (id, data) => apiFetch(`/donors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  recordDonation: (id) => apiFetch(`/donors/${id}/donate`, { method: 'POST' }),

  // Requests
  getRequests: (params = {}) => apiFetch('/requests?' + new URLSearchParams(params)),
  getRequest: (id) => apiFetch(`/requests/${id}`),
  createRequest: (data) => apiFetch('/requests', { method: 'POST', body: JSON.stringify(data) }),
  updateRequest: (id, data) => apiFetch(`/requests/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  matchDonors: (id) => apiFetch(`/requests/${id}/match-donors`),

  // Inventory
  getInventory: () => apiFetch('/inventory'),
  getInventorySummary: () => apiFetch('/inventory/summary/all'),
  updateStock: (bankId, data) => apiFetch(`/inventory/${bankId}`, { method: 'PUT', body: JSON.stringify(data) }),
  dispenseBlood: (bankId, data) => apiFetch(`/inventory/${bankId}/dispense`, { method: 'POST', body: JSON.stringify(data) }),

  // Camps
  getCamps: () => apiFetch('/camps'),
  getCampRecommendations: () => apiFetch('/camps/recommendations'),
  createCamp: (data) => apiFetch('/camps', { method: 'POST', body: JSON.stringify(data) }),

  // Analytics
  getOverview: () => apiFetch('/analytics/overview'),
  getInventoryTrends: (days = 30) => apiFetch(`/analytics/inventory-trends?days=${days}`),
  getDemandTrends: (days = 30) => apiFetch(`/analytics/demand-trends?days=${days}`),
  getAreaHeatmap: () => apiFetch('/analytics/area-heatmap'),
  getDonorResponse: () => apiFetch('/analytics/donor-response'),
  getShortagePrediction: () => apiFetch('/analytics/shortage-prediction'),

  // Health
  health: () => apiFetch('/health')
};
