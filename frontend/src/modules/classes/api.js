import api from '../../core/api/client.js';

export const classesApi = {
  list: (params) => api.get('/classes', { params }),
  get: (id) => api.get('/classes/' + id),
  create: (values) => api.post('/classes', values),
  update: (id, values) => api.put('/classes/' + id, values),
  remove: (id) => api.delete('/classes/' + id),
};
