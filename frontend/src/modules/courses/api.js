import api from '../../core/api/client.js';

export const coursesApi = {
  list: (params) => api.get('/courses', { params }),
  get: (id) => api.get('/courses/' + id),
  create: (values) => api.post('/courses', values),
  update: (id, values) => api.put('/courses/' + id, values),
  remove: (id) => api.delete('/courses/' + id),
};
