import api from '../../core/api/client.js';

export const studentsApi = {
  list: (params) => api.get('/students', { params }),
  get: (id) => api.get('/students/' + id),
  create: (values) => api.post('/students', values),
  update: (id, values) => api.put('/students/' + id, values),
  remove: (id) => api.delete('/students/' + id),
};
