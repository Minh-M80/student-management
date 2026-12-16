const fs = require('node:fs/promises');
const asyncHandler = require('../../core/utils/asyncHandler');
const { ok, paginated } = require('../../core/utils/response');
const service = require('./service');

async function cleanupUploadedFile(file) {
  if (!file?.path) return;
  await fs.unlink(file.path).catch(() => undefined);
}

const list = asyncHandler(async (req, res) => {
  const result = await service.list(req.validated.query);
  return paginated(res, result.rows, result.meta);
});

const types = asyncHandler(async (_req, res) => ok(res, await service.listTypes()));

const get = asyncHandler(async (req, res) => ok(res, await service.getById(req.validated.params.id)));

const create = asyncHandler(async (req, res, next) => {
  try {
    const product = await service.create(req.validated.body, req.file, req.user.id);
    return ok(res, product, 'Tạo sản phẩm thành công', 201);
  } catch (error) {
    await cleanupUploadedFile(req.file);
    return next(error);
  }
});

const update = asyncHandler(async (req, res, next) => {
  try {
    const product = await service.update(req.validated.params.id, req.validated.body, req.file, req.user.id);
    return ok(res, product, 'Cập nhật sản phẩm thành công');
  } catch (error) {
    if (req.file?.path && !error.fileConsumed) await cleanupUploadedFile(req.file);
    return next(error);
  }
});

const remove = asyncHandler(async (req, res) => ok(res, await service.remove(req.validated.params.id, req.user.id), 'Xóa sản phẩm thành công'));

const bulkDelete = asyncHandler(async (req, res) => {
  const result = await service.bulkDelete(req.validated.body.ids, req.user.id);
  return ok(res, result, 'Xóa sản phẩm thành công');
});

const duplicate = asyncHandler(async (req, res) => ok(
  res,
  await service.duplicate(req.validated.params.id, req.user.id),
  'Sao chép sản phẩm thành công',
  201,
));

const bulkDuplicate = asyncHandler(async (req, res) => ok(
  res,
  await service.bulkDuplicate(req.validated.body.ids, req.user.id),
  'Sao chép sản phẩm thành công',
  201,
));

module.exports = { list, types, get, create, update, remove, bulkDelete, duplicate, bulkDuplicate };
