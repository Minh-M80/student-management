const { sequelize } = require('../../core/db');
const { emitChanged } = require('../../core/events');
const AppError = require('../../core/utils/AppError');

function getModels() {
  const { CartItem, Order, OrderItem, Product } = sequelize.models;
  if (!CartItem || !Order || !OrderItem || !Product) throw new Error('Order models are not loaded.');
  return { CartItem, Order, OrderItem, Product };
}

function serialize(order) {
  const value = order.get ? order.get({ plain: true }) : order;
  return value;
}

async function includeOrders(where) {
  const { Order, OrderItem } = getModels();
  return Order.findAll({ where, include: [{ model: OrderItem, as: 'items' }], order: [['createdAt', 'DESC']] });
}

async function checkout(userId) {
  const { CartItem, Order, OrderItem, Product } = getModels();
  const changedProductIds = [];
  const result = await sequelize.transaction(async (transaction) => {
    const cart = await CartItem.findAll({ where: { userId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!cart.length) throw new AppError('VALIDATION_ERROR', 'Giỏ hàng đang trống.', 400);

    const snapshots = [];
    let total = 0;
    for (const cartItem of cart) {
      const product = await Product.findByPk(cartItem.productId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) throw new AppError('NOT_FOUND', 'Sản phẩm trong giỏ không còn tồn tại.', 404);
      if (Number(product.Quantity) < cartItem.quantity) {
        throw new AppError('VALIDATION_ERROR', `Sản phẩm ${product.ProductName} không đủ tồn kho.`, 400);
      }
      const price = Number(product.Price);
      total += price * cartItem.quantity;
      snapshots.push({ product, quantity: cartItem.quantity, price });
    }

    const order = await Order.create({ userId, totalAmount: total, status: 'placed' }, { transaction });
    await OrderItem.bulkCreate(snapshots.map(({ product, quantity, price }) => ({
      orderId: order.id,
      productId: product.ProductID,
      productName: product.ProductName,
      price,
      quantity,
    })), { transaction });
    for (const { product, quantity } of snapshots) {
      await product.update({ Quantity: Number(product.Quantity) - quantity }, { transaction });
      changedProductIds.push(product.ProductID);
    }
    await CartItem.destroy({ where: { userId }, transaction });
    return order;
  });

  emitChanged({ entity: 'product', action: 'updated', ids: changedProductIds, actorId: userId });
  return serialize(result);
}

async function myOrders(userId) { return includeOrders({ userId }); }
async function allOrders() { return includeOrders(undefined); }

module.exports = { checkout, myOrders, allOrders };