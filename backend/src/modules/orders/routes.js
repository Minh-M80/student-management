const express = require('express');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const { checkoutSchema } = require('./validators');
const controller = require('./controller');

const router = express.Router();
router.use(authenticate);
router.post('/checkout', requirePermission('order.create'), validate({ body: checkoutSchema }), controller.checkout);
router.get('/my-orders', requirePermission('order.read'), controller.myOrders);
router.get('/', requirePermission('order.read', { allowOwn: false }), controller.allOrders);
module.exports = router;