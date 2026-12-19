const asyncHandler = require('../../core/utils/asyncHandler');
const { ok } = require('../../core/utils/response');
const service = require('./service');

const get = asyncHandler(async (req, res) => ok(res, await service.getCart(req.user.id)));
const add = asyncHandler(async (req, res) => ok(res, await service.addItem(req.user.id, req.validated.body), 'Đã thêm vào giỏ hàng.'));
const update = asyncHandler(async (req, res) => ok(res, await service.updateItem(req.user.id, req.validated.params.id, req.validated.body.quantity)));
const remove = asyncHandler(async (req, res) => ok(res, await service.removeItem(req.user.id, req.validated.params.id)));
const clear = asyncHandler(async (req, res) => ok(res, await service.clear(req.user.id)));

module.exports = { get, add, update, remove, clear };