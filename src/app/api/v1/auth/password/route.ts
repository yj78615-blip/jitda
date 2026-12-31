import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { withErrors, badRequest, jsonOk, validationFailed } from '@/lib/api-error';
import { ChangePasswordSchema } from '@/lib/schemas/auth';
import { zodErrorToFields } from '@/lib/schemas/common';
import { checkPasswordStrength, hashPassword, verifyPassword } from '@/lib/auth/password';
import { hitRateLimit, getClientIp } from '@/lib/auth/ratelimit';
import {
  ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC, issueRefreshToken, passwordVersion, signAccessToken,
} from '@/lib/auth/tokens';
import { REFRESH_COOKIE, REFRESH_COOKIE_OPTS, requireUser } from '@/lib/auth/session';

export const runtime = 'nodejs';

// POST /api/v1/auth/password — 비밀번호 변경. 이 기기만 남기고 모든 로그인을 끊는다.
export const POST = withErrors(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const raw = await req.json().catch(() => null);
  if (!raw || typeof raw !== 'object') throw badRequest('JSON 본문이 필요합니다.');
  const parsed = ChangePasswordSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed({ fields: zodErrorToFields(parsed.error) });
  const { current_password, new_password } = parsed.data;

  await hitRateLimit(`password:user:${user.id}`, 10, 15, '비밀번호 변경 시도가 너무 많습니다. 15분 후 다시 시도해주세요.');

  const { email, passwordHash } = await db.user.findUniqueOrThrow({
    where: { id: user.id }, select: { email: true, passwordHash: true },
  });
  if (!passwordHash) throw badRequest('비밀번호로 가입한 계정이 아닙니다.');
  // 401 은 클라이언트가 세션 만료로 보고 다시 보내므로 쓰지 않는다.
  if (!(await verifyPassword(current_password, passwordHash))) {
    throw validationFailed({ fields: { current_password: '현재 비밀번호가 올바르지 않습니다.' } });
  }
  if (new_password === current_password) {
    throw validationFailed({ fields: { new_password: '지금과 다른 비밀번호를 입력해주세요.' } });
  }
  const strength = checkPasswordStrength(new_password, { email, handle: user.handle, displayName: user.displayName });
  if (!strength.ok) throw validationFailed({ fields: { new_password: strength.reason ?? '더 강한 비밀번호가 필요합니다.' } });

  const newHash = await hashPassword(new_password);
  const refresh = issueRefreshToken();
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
    db.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    db.refreshToken.create({
      data: {
        userId: user.id, tokenHash: refresh.hash, ip: getClientIp(req.headers),
        userAgent: req.headers.get('user-agent') ?? undefined,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
      },
    }),
  ]);

  const res = jsonOk({
    access_token: await signAccessToken({
      sub: user.id, role: user.role, handle: user.handle, pv: passwordVersion(newHash),
    }),
    expires_in: ACCESS_TOKEN_TTL_SEC,
    token_type: 'Bearer',
  });
  res.cookies.set(REFRESH_COOKIE, refresh.raw, REFRESH_COOKIE_OPTS);
  return res;
});
