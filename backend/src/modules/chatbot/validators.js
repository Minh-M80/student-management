const { z } = require('zod');

const sessionIdParam = z.object({
  id: z.coerce.number().int().positive('Mã phiên hội thoại không hợp lệ'),
});

const createSessionBody = z.object({
  title: z.string().trim().max(255, 'Tiêu đề tối đa 255 ký tự').optional(),
}).default({});

const listSessionsQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

const listMessagesQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

const chatBody = z.object({
  sessionId: z.coerce.number().int().positive('sessionId không hợp lệ'),
  message: z.string({ required_error: 'Câu hỏi không được để trống' }),
});

module.exports = {
  sessionIdParam,
  createSessionBody,
  listSessionsQuery,
  listMessagesQuery,
  chatBody,
};
