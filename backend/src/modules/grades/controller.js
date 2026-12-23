const { ok, paginated } = require('../../core/utils/response');
const service = require('./service');

async function listGrades(req, res) {
  const result = await service.listGrades(req.user, req.validated.query, req.permission.scope);
  return paginated(res, result.rows, result.meta);
}

async function summary(req, res) {
  return ok(
    res,
    await service.summary(req.user, req.validated.query, req.permission.scope),
  );
}

async function updateGrade(req, res) {
  const result = await service.updateGrade(
    req.user,
    req.validated.params.enrollmentId,
    req.validated.body,
    req.permission.scope,
  );
  return ok(res, result, 'Đã lưu điểm');
}

async function createEnrollment(req, res) {
  const result = await service.createEnrollment(
    req.user,
    req.validated.body,
    req.permission.scope,
  );
  return ok(res, result, 'Đã đăng ký học phần', 201);
}

async function removeEnrollment(req, res) {
  const result = await service.removeEnrollment(
    req.user,
    req.validated.params.id,
    req.permission.scope,
  );
  return ok(res, result, 'Đã xóa đăng ký học phần');
}

module.exports = { listGrades, summary, updateGrade, createEnrollment, removeEnrollment };
