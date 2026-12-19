const { sequelize } = require('../../core/db');
const AppError = require('../../core/utils/AppError');

function models() {
  const { CartItem, Product } = sequelize.models;
  if (!CartItem || !Product) throw new Error('Cart models are not loaded.');
  return { CartItem, Product };
}

function notFound(message) { return new AppError('NOT_FOUND', message, 404); }
function stockError() { return new AppError('VALIDATION_ERROR', 'Số lượng vượt quá tồn kho hiện tại.', 400); }

async function getCart(userId) {
  const { CartItem, Product } = models();
  return CartItem.findAll({
    where: { userId },
    include: [{ model: Product, as: 'product', attributes: ['ProductID', 'ProductName', 'PathImage', 'Price', 'Quantity', 'Unit'] }],
    order: [['id', 'ASC']],
  });
}

async function addItem(userId, values) {
  const { CartItem, Product } = models();
  const product = await Product.findByPk(values.productId);
  if (!product) throw notFound('Không tìm thấy sản phẩm.');
  const existing = await CartItem.findOne({ where: { userId, productId: values.productId } });
  const nextQuantity = (existing?.quantity || 0) + values.quantity;
  if (nextQuantity > Number(product.Quantity)) throw stockError();
  if (existing) await existing.update({ quantity: nextQuantity });
  else await CartItem.create({ userId, productId: values.productId, quantity: values.quantity });
  return getCart(userId);
}

async function updateItem(userId, id, quantity) {
  const { CartItem, Product } = models();
  const item = await CartItem.findOne({ where: { id, userId } });
  if (!item) throw notFound('Không tìm thấy sản phẩm trong giỏ hàng.');
  const product = await Product.findByPk(item.productId);
  if (!product) throw notFound('Sản phẩm không còn tồn tại.');
  if (quantity > Number(product.Quantity)) throw stockError();
  await item.update({ quantity });
  return getCart(userId);
}

async function removeItem(userId, id) {
  const { CartItem } = models();
  const deleted = await CartItem.destroy({ where: { id, userId } });
  if (!deleted) throw notFound('Không tìm thấy sản phẩm trong giỏ hàng.');
  return getCart(userId);
}

async function clear(userId) {
  const { CartItem } = models();
  await CartItem.destroy({ where: { userId } });
  return [];
}

module.exports = { getCart, addItem, updateItem, removeItem, clear };