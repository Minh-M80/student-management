const { z } = require('zod');

const cartItemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
}).strict();

const cartItemIdSchema = z.object({ id: z.coerce.number().int().positive() }).strict();

module.exports = { cartItemSchema, cartItemIdSchema };