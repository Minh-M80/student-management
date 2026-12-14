const { z } = require('zod');

const roleIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const roleListQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  sortBy: z.string().trim().max(30).optional(),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  q: z.string().trim().max(100).optional(),
});

const createRoleSchema = z.object({
  code: z.string().trim().regex(/^[a-z][a-z0-9_-]{0,49}$/),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(255).nullable().optional(),
  level: z.coerce.number().int().min(1).max(99_999),
});

const updateRoleSchema = createRoleSchema
  .omit({ level: true })
  .extend({ level: z.coerce.number().int().min(1).max(99_999).optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật',
  });

const setRolePermissionsSchema = z
  .object({
    permissions: z
      .array(
        z.object({
          code: z.string().trim().min(1).max(100),
          scope: z.enum(['own', 'all']),
        }),
      )
      .max(500),
  })
  .superRefine((value, context) => {
    const codes = value.permissions.map((permission) => permission.code);
    if (new Set(codes).size !== codes.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['permissions'],
        message: 'Không được lặp lại mã quyền',
      });
    }
  });

module.exports = {
  roleIdParamsSchema,
  roleListQuerySchema,
  createRoleSchema,
  updateRoleSchema,
  setRolePermissionsSchema,
};
