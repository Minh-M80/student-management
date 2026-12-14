const { z } = require('zod');

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const listStudentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  q: z.string().trim().max(100).optional(),
  classId: z.coerce.number().int().positive().optional(),
  status: z.enum(['studying', 'reserved', 'graduated', 'dropped']).optional(),
});
const accountFields = {
  username: z.string().trim().regex(/^[a-z0-9_]{3,50}$/),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(1).max(150),
  phone: z.string().trim().max(20).nullable().optional(),
};
const profileFields = {
  studentCode: z.string().trim().min(1).max(20),
  classId: z.coerce.number().int().positive().nullable().optional(),
  dateOfBirth: z.string().date().nullable().optional(),
  gender: z.enum(['male', 'female', 'other']).nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  enrolledYear: z.coerce.number().int().min(1901).max(2155).nullable().optional(),
  status: z.enum(['studying', 'reserved', 'graduated', 'dropped']).optional(),
};
const createStudentSchema = z.object({
  ...accountFields,
  ...profileFields,
  studentCode: profileFields.studentCode,
  classId: profileFields.classId,
});
const updateStudentSchema = z
  .object({
    username: accountFields.username.optional(),
    email: accountFields.email.optional(),
    fullName: accountFields.fullName.optional(),
    phone: accountFields.phone,
    avatar: z.string().trim().max(500).nullable().optional(),
    ...Object.fromEntries(Object.entries(profileFields).map(([key, schema]) => [key, schema.optional()])),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Cần cung cấp trường cần cập nhật' });

module.exports = { idParamsSchema, listStudentsQuerySchema, createStudentSchema, updateStudentSchema };
