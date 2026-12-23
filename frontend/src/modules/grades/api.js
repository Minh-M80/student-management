import api from '../../core/api/client.js';

export const gradesApi = {
  list: (params) => api.get('/grades', { params }),
  summary: (params) => api.get('/grades/summary', { params }),
  courses: (params) => api.get('/courses', { params }),
  update: (enrollmentId, values) => api.put('/grades/' + enrollmentId, values),
  createEnrollment: (values) => api.post('/enrollments', values),
  removeEnrollment: (id) => api.delete('/enrollments/' + id),
};
