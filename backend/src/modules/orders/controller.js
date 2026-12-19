const asyncHandler = require('../../core/utils/asyncHandler');
const { ok } = require('../../core/utils/response');
const service = require('./service');

const checkout = asyncHandler(async (req, res) => ok(res, await service.checkout(req.user.id), 'Đặt hàng thành công.', 201));
const myOrders = asyncHandler(async (req, res) => ok(res, await service.myOrders(req.user.id)));
const allOrders = asyncHandler(async (_req, res) => ok(res, await service.allOrders()));
module.exports = { checkout, myOrders, allOrders };