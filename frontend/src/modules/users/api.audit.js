import api from '../../core/api/client.js';

export const auditApi = {
  list: (params) => api.get('/audit-logs', { params }),
};
