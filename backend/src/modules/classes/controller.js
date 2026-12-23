const { ok, paginated } = require('../../core/utils/response');
const service = require('./service');

async function list(req, res) {
  const result = await service.list(req.user, req.validated.query, req.permission.scope);
  return paginated(res, result.rows, result.meta);
}

async function get(req, res) {
  const result = await service.get(req.user, req.validated.params.id, req.permission.scope);
  return ok(res, result);
}

async function create(req, res) {
  const result = await service.create(req.user, req.validated.body, req.permission.scope);
  return ok(res, result, 'Đã tạo lớp', 201);
}

async function update(req, res) {
  const result = await service.update(
    req.user,
    req.validated.params.id,
    req.validated.body,
    req.permission.scope,
  );
  return ok(res, result, 'Đã cập nhật lớp');
}

async function remove(req, res) {
  const result = await service.remove(req.user, req.validated.params.id, req.permission.scope);
  return ok(res, result, `Đã xóa lớp và gỡ ${result.removedStudentCount} sinh viên khỏi lớp`);
}

module.exports = { list, get, create, update, remove };
