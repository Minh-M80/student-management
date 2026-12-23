import api from '../../core/api/client.js';

export async function searchProducts(params = {}) {
  const response = await api.get('/search/products', { params });
  return response.data;
}

export async function searchGlobal(query, { signal } = {}) {
  const response = await api.get('/search', {
    params: { q: query, index: 'all' },
    signal,
  });
  return response.data;
}

