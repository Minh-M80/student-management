import api from '../../core/api/client.js';

export async function searchProducts(params = {}) {
  const response = await api.get('/search/products', { params });
  return response.data;
}

export async function searchGlobal(query, { signal, index = 'all', page, pageSize } = {}) {
  const params = { q: query, index };
  if (page !== undefined) params.page = page;
  if (pageSize !== undefined) params.pageSize = pageSize;
  const response = await api.get('/search', {
    params,
    signal,
  });
  return response.data;
}

