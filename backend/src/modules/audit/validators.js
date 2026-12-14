const { z } = require('zod');

const listAuditQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  action: z.string().trim().max(50).optional(),
  resource: z.string().trim().max(50).optional(),
  userId: z.coerce.number().int().positive().optional(),
});

module.exports = { listAuditQuerySchema };
