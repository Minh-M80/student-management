import api from '../../core/api/client.js';

export const teachersApi = {
  list: (params) => api.get('/teachers', { params }),
  get: (id) => api.get('/teachers/' + id),
  create: (values) => api.post('/teachers', values),
  update: (id, values) => api.put('/teachers/' + id, values),
  remove: (id) => api.delete('/teachers/' + id),
};
