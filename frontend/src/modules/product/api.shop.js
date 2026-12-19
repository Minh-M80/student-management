import api from '../../core/api/client.js';

const unwrap = (response) => response.data?.data ?? response.data;

export const shopApi = {
  getCart: async () => unwrap(await api.get('/cart')),
  addToCart: async (productId, quantity) => unwrap(await api.post('/cart/items', { productId, quantity })),
  updateCartItem: async (id, quantity) => unwrap(await api.put(`/cart/items/${id}`, { quantity })),
  removeCartItem: async (id) => unwrap(await api.delete(`/cart/items/${id}`)),
  clearCart: async () => unwrap(await api.delete('/cart')),
  checkout: async () => unwrap(await api.post('/orders/checkout', {})),
  myOrders: async () => unwrap(await api.get('/orders/my-orders')),
};