const mockModels = {};
const mockTransaction = { LOCK: { UPDATE: 'UPDATE' } };
const mockSequelize = { models: mockModels, transaction: jest.fn(async (callback) => callback(mockTransaction)) };
jest.mock('../../../core/db', () => ({ sequelize: mockSequelize }));
jest.mock('../../../core/events', () => ({ emitChanged: jest.fn() }));

const service = require('../service');
const { emitChanged } = require('../../../core/events');

describe('order checkout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModels.CartItem = { findAll: jest.fn(), destroy: jest.fn() };
    mockModels.Order = { create: jest.fn() };
    mockModels.OrderItem = { bulkCreate: jest.fn() };
    mockModels.Product = { findByPk: jest.fn() };
  });

  test('creates order, decreases stock and clears cart', async () => {
    const product = { ProductID: 10, ProductName: 'Book', Price: '12.50', Quantity: 5, update: jest.fn() };
    mockModels.CartItem.findAll.mockResolvedValue([{ productId: 10, quantity: 2 }]);
    mockModels.Product.findByPk.mockResolvedValue(product);
    mockModels.Order.create.mockResolvedValue({ id: 22, get: () => ({ id: 22, totalAmount: 25 }) });

    const result = await service.checkout(7);

    expect(result.id).toBe(22);
    expect(mockModels.OrderItem.bulkCreate).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ productId: 10, productName: 'Book', price: 12.5, quantity: 2 }),
    ]), { transaction: mockTransaction });
    expect(product.update).toHaveBeenCalledWith({ Quantity: 3 }, { transaction: mockTransaction });
    expect(mockModels.CartItem.destroy).toHaveBeenCalledWith({ where: { userId: 7 }, transaction: mockTransaction });
    expect(emitChanged).toHaveBeenCalledWith(expect.objectContaining({ ids: [10], actorId: 7 }));
  });

  test('rejects and does not mutate when stock is insufficient', async () => {
    const product = { ProductID: 10, ProductName: 'Book', Price: '12.50', Quantity: 1, update: jest.fn() };
    mockModels.CartItem.findAll.mockResolvedValue([{ productId: 10, quantity: 2 }]);
    mockModels.Product.findByPk.mockResolvedValue(product);

    await expect(service.checkout(7)).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(mockModels.Order.create).not.toHaveBeenCalled();
    expect(product.update).not.toHaveBeenCalled();
    expect(mockModels.CartItem.destroy).not.toHaveBeenCalled();
    expect(emitChanged).not.toHaveBeenCalled();
  });
});