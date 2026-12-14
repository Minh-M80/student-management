import api from '../../core/api/client.js';

export const usersApi = {
  list: (params) => api.get('/users', { params }),
  get: (id) => api.get('/users/' + id),
  create: (values) => api.post('/users', values),
  update: (id, values) => api.put('/users/' + id, values),
  remove: (id) => api.delete('/users/' + id),
  setStatus: (id, status) => api.patch('/users/' + id + '/status', { status }),
  resetPassword: (id, password) => api.post('/users/' + id + '/reset-password', { password }),
};
