import api from '../../core/api/client.js';

const unwrap = (request) => request.then(({ data }) => data);

export const productsApi = {
  list: (params) => unwrap(api.get('/products', { params })),
  smartList: (params) => unwrap(api.get('/search/products', { params })),
  get: (id) => unwrap(api.get('/products/' + id)),
  create: (formData) => unwrap(api.post('/products', formData)),
  update: (id, formData) => unwrap(api.put('/products/' + id, formData)),
  remove: (id) => unwrap(api.delete('/products/' + id)),
  bulkRemove: (ids) => unwrap(api.post('/products/bulk-delete', { ids })),
  duplicate: (id) => unwrap(api.post('/products/' + id + '/duplicate')),
  bulkDuplicate: (ids) => unwrap(api.post('/products/bulk-duplicate', { ids })),
  types: () => unwrap(api.get('/products/meta/types')),
};

