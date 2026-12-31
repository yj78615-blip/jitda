import { z } from 'zod';
import { zEmail, zHandle, zDisplayName, zPassword, zLongText } from './common';

export const SignupSchema = z.object({
  email: zEmail,
  password: zPassword,
  display_name: zDisplayName,
  handle: zHandle,
});
export type SignupBody = z.infer<typeof SignupSchema>;

export const LoginSchema = z.object({
  email: zEmail,
  password: z.string().min(1).max(128), // 로그인 시엔 형식만
});
export type LoginBody = z.infer<typeof LoginSchema>;

export const ChangePasswordSchema = z.object({
  current_password: z.string().min(1, '현재 비밀번호를 입력해주세요.').max(128),
  new_password: zPassword,
});

// 명세의 나머지 필드(핸들·아바타·배너·링크)는 아직 없다. 조용히 무시하지 않고 거절한다.
export const UpdateProfileSchema = z.object({
  display_name: zDisplayName.optional(),
  bio: zLongText(500).transform((v) => v.trim()).optional(),
}).strict();

export const RefreshSchema = z.object({
  refresh_token: z.string().optional(), // 쿠키가 우선, body는 fallback
});

export const LogoutSchema = z.object({
  refresh_token: z.string().optional(),
});

export const PasswordResetRequestSchema = z.object({
  email: zEmail,
});

export const PasswordResetConfirmSchema = z.object({
  reset_token: z.string().min(20).max(200),
  new_password: zPassword,
});
