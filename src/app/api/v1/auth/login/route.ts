import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import {
  withErrors, badRequest, validationFailed, jsonOk,
} from '@/lib/api-error';
import { APIError } from '@/lib/api-error';
import { LoginSchema } from '@/lib/schemas/auth';
import { zodErrorToFields } from '@/lib/schemas/common';
import { burnCpuLikeAVerify, verifyPassword } from '@/lib/auth/password';
import {
  signAccessToken, passwordVersion, issueRefreshToken, ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_SEC,
} from '@/lib/auth/tokens';
import {
  checkLoginLockout, recordLoginAttempt, getClientIp,
} from '@/lib/auth/ratelimit';
import { REFRESH_COOKIE, REFRESH_COOKIE_OPTS } from '@/lib/auth/session';

export const runtime = 'nodejs';

// 통일된 실패 응답 — 계정 존재 여부·비밀번호 오류를 구분하지 않는다.
const invalidCredentials = () =>
  new APIError(401, 'invalid_credentials', '이메일 또는 비밀번호가 올바르지 않습니다.');

export const POST = withErrors(async (req: NextRequest) => {
  const raw = await req.json().catch(() => null);
  if (!raw || typeof raw !== 'object') throw badRequest('JSON 본문이 필요합니다.');

  const parsed = LoginSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed({ fields: zodErrorToFields(parsed.error) });
  const { email, password } = parsed.data;

  const ip = getClientIp(req.headers);
  const userAgent = req.headers.get('user-agent');

  // Phase 1 — lockout + 사용자 조회를 병렬로 (2 RTT → 1 RTT)
  const [, user] = await Promise.all([
    checkLoginLockout({ email, ip }),
    db.user.findUnique({
      where: { email },
      select: {
        id: true, passwordHash: true, role: true, handle: true, displayName: true, bio: true,
        status: true, emailVerifiedAt: true,
      },
    }),
  ]);

  if (!user || !user.passwordHash) {
    await burnCpuLikeAVerify(password);
    await recordLoginAttempt({ email, ip, userAgent }, false);
    throw invalidCredentials();
  }

  if (user.status !== 'ACTIVE') {
    await recordLoginAttempt({ email, ip, userAgent, userId: user.id }, false);
    throw invalidCredentials();
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    await recordLoginAttempt({ email, ip, userAgent, userId: user.id }, false);
    throw invalidCredentials();
  }

  // Phase 2 — JWT 발급 + 성공 기록 + 토큰 저장을 병렬로 (2 RTT → 1 RTT)
  const refresh = issueRefreshToken();
  const [accessToken] = await Promise.all([
    signAccessToken({ sub: user.id, role: user.role, handle: user.handle, pv: passwordVersion(user.passwordHash) }),
    recordLoginAttempt({ email, ip, userAgent, userId: user.id }, true),
    db.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refresh.hash,
        userAgent: userAgent ?? undefined,
        ip,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000),
      },
    }),
  ]);

  const res = jsonOk({
    access_token: accessToken,
    expires_in: ACCESS_TOKEN_TTL_SEC,
    token_type: 'Bearer',
    user: {
      id: user.id,
      handle: user.handle,
      display_name: user.displayName,
      avatar_url: null,
      bio: user.bio,
      is_author: true,
      created_at: new Date().toISOString(),
    },
  });
  // Refresh token 은 HttpOnly 쿠키로만
  res.cookies.set(REFRESH_COOKIE, refresh.raw, REFRESH_COOKIE_OPTS);
  return res;
});
