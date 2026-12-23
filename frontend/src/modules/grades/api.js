import api from '../../core/api/client.js';

export function classifyTotalScore(totalScore) {
  if (totalScore == null || !Number.isFinite(Number(totalScore))) {
    return { letterGrade: null, note: null };
  }

  const score = Number(totalScore);
  if (score < 4) return { letterGrade: 'F', note: 'Trượt môn' };
  if (score < 7) return { letterGrade: 'C', note: 'Đồ án trung bình' };
  if (score < 8.5) return { letterGrade: 'B', note: 'Đồ án khá' };
  return { letterGrade: 'A', note: 'Đồ án giỏi' };
}

export const gradesApi = {
  list: (params) => api.get('/grades', { params }),
  summary: (params) => api.get('/grades/summary', { params }),
  courses: (params) => api.get('/courses', { params }),
  update: (enrollmentId, values) => api.put('/grades/' + enrollmentId, values),
  createEnrollment: (values) => api.post('/enrollments', values),
  removeEnrollment: (id) => api.delete('/enrollments/' + id),
};
