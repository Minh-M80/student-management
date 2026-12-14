const { z } = require('zod');

const passwordSchema = z
  .string()
  .min(1, 'Mật khẩu không được để trống')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Mật khẩu tối đa 72 byte');

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Tên đăng nhập không được để trống').max(50),
  password: passwordSchema,
});

const refreshSchema = z.object({
  refreshToken: z.string().min(32, 'Refresh token không hợp lệ').max(200),
});

const changePasswordSchema = z
  .object({
    currentPassword: passwordSchema,
    newPassword: z
      .string()
      .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
      .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Mật khẩu tối đa 72 byte'),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  });

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).max(150).optional(),
    email: z.string().trim().email().max(150).optional(),
    phone: z.string().trim().max(20).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật',
  });

module.exports = {
  loginSchema,
  refreshSchema,
  changePasswordSchema,
  updateProfileSchema,
};
