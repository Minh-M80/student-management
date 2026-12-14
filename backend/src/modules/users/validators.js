const { z } = require('zod');

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  sortBy: z.enum(['id', 'username', 'email', 'fullName', 'status', 'createdAt']).optional(),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  q: z.string().trim().max(100).optional(),
  roleId: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'locked']).optional(),
});

const usernameSchema = z.string().trim().regex(/^[a-z0-9_]{3,50}$/);
const emailSchema = z.string().trim().email().max(150);
const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Mật khẩu tối đa 72 byte');

const createUserSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(1).max(150),
  phone: z.string().trim().max(20).nullable().optional(),
  avatar: z.string().trim().max(500).nullable().optional(),
  roleId: z.coerce.number().int().positive(),
});

const updateUserSchema = z
  .object({
    username: usernameSchema.optional(),
    email: emailSchema.optional(),
    fullName: z.string().trim().min(1).max(150).optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    avatar: z.string().trim().max(500).nullable().optional(),
    roleId: z.coerce.number().int().positive().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật',
  });

const updateStatusSchema = z.object({ status: z.enum(['active', 'locked']) });
const resetPasswordSchema = z.object({ password: passwordSchema });

module.exports = {
  idParamsSchema,
  listUsersQuerySchema,
  createUserSchema,
  updateUserSchema,
  updateStatusSchema,
  resetPasswordSchema,
};
