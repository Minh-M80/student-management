const { ok, paginated } = require('../../core/utils/response');
const service = require('./service');

async function list(req, res) {
  const result = await service.list(req.user, req.validated.query, req.permission.scope);
  return paginated(res, result.rows, result.meta);
}
async function get(req, res) {
  return ok(res, await service.get(req.user, req.validated.params.id, req.permission.scope));
}
async function create(req, res) {
  return ok(res, await service.create(req.user, req.validated.body), 'Đã tạo giảng viên', 201);
}
async function update(req, res) {
  return ok(res, await service.update(req.user, req.validated.params.id, req.validated.body, req.permission.scope), 'Đã cập nhật giảng viên');
}
async function remove(req, res) {
  return ok(res, await service.remove(req.user, req.validated.params.id, req.permission.scope), 'Đã xóa giảng viên');
}
module.exports = { list, get, create, update, remove };
