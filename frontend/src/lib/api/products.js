import { apiRequest } from './client.js';

export function fetchProducts(params = {}, { signal } = {}) {
  return apiRequest('/api/v1/products', { query: params, signal });
}

export function fetchInventorySummary({ signal } = {}) {
  return apiRequest('/api/v1/products/summary', { signal });
}

export function lookupProductByCode(code) {
  return apiRequest(`/api/v1/products/lookup/${encodeURIComponent(code)}`);
}

export function fetchProductDetail(productId) {
  return apiRequest(`/api/v1/products/${encodeURIComponent(productId)}`);
}

export function createProduct(payload) {
  return apiRequest('/api/v1/products', {
    method: 'POST',
    body: payload,
  });
}

export function updateProduct(productId, payload) {
  return apiRequest(`/api/v1/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteProduct(productId) {
  return apiRequest(`/api/v1/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}

export function adjustProductStock(productId, payload) {
  return apiRequest(`/api/v1/products/${encodeURIComponent(productId)}/stock`, {
    method: 'POST',
    body: payload,
  });
}

export function fetchStockMovements(params = {}, { signal } = {}) {
  return apiRequest('/api/v1/stock-movements', { query: params, signal });
}
