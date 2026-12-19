const express = require('express');
const { authenticate, requirePermission } = require('../../core/middlewares/auth');
const { validate } = require('../../core/middlewares/validate');
const controller = require('./controller');
const { cartItemSchema, cartItemIdSchema } = require('./validators');

const router = express.Router();
router.use(authenticate);
router.get('/', requirePermission('cart.read'), controller.get);
router.post('/items', requirePermission('cart.create'), validate({ body: cartItemSchema }), controller.add);
router.put('/items/:id', requirePermission('cart.update'), validate({ params: cartItemIdSchema, body: cartItemSchema.pick({ quantity: true }) }), controller.update);
router.delete('/items/:id', requirePermission('cart.delete'), validate({ params: cartItemIdSchema }), controller.remove);
router.delete('/', requirePermission('cart.delete'), controller.clear);
module.exports = router;