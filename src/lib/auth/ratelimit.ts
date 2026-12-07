import { db } from '@/lib/db';
import { rateLimited } from '@/lib/api-error';

// 보안 명세 §3.6 & §9. 15분 창 안의 로그인 실패 수로 15분 잠금. 셋 중 하나라도 넘으면 잠근다.
// - 같은 (이메일, IP): 5회  — 기본
// - 같은 이메일, IP 무관: 10회 — IP 를 바꿔 가며 한 계정을 노리는 공격
// - 같은 IP, 이메일 무관: 30회 — 한 곳에서 여러 계정을 훑는 공격 (credential stuffing)
// 없는 이메일도 똑같이 세므로 잠금 여부로 계정 존재가 드러나지 않는다.
// ponytail: 계정 잠금은 남이 일부러 잠글 수 있다(최대 15분). 문제되면 잠금 대신 CAPTCHA 로.

const WINDOW_MIN = 15;
export const LIMITS = { pair: 5, email: 10, ip: 30 } as const;

// IP 를 모르면(0.0.0.0) 모두가 한 칸을 공유하게 되므로 IP 기준은 끈다.
export function isLocked(c: { pair: number; email: number; ip: number }, ipKnown: boolean): boolean {
  return c.pair >= LIMITS.pair || c.email >= LIMITS.email || (ipKnown && c.ip >= LIMITS.ip);
}

export interface LoginAttemptContext {
  email: string;
  ip: string;
  userAgent?: string | null;
  userId?: string | null;
}

export async function checkLoginLockout(ctx: LoginAttemptContext): Promise<void> {
  const windowStart = new Date(Date.now() - WINDOW_MIN * 60_000);
  // 세 기준을 쿼리 한 번으로 (DB 연결이 1개라 왕복을 줄인다)
  const [c] = await db.$queryRaw<{ pair: number; email: number; ip: number }[]>`
    SELECT
      count(*) FILTER (WHERE "emailTried" = ${ctx.email} AND "ip" = ${ctx.ip})::int AS pair,
      count(*) FILTER (WHERE "emailTried" = ${ctx.email})::int AS email,
      count(*) FILTER (WHERE "ip" = ${ctx.ip})::int AS ip
    FROM "LoginAttempt"
    WHERE "success" = false AND "createdAt" >= ${windowStart}
      AND ("emailTried" = ${ctx.email} OR "ip" = ${ctx.ip})`;
  if (isLocked(c ?? { pair: 0, email: 0, ip: 0 }, ctx.ip !== '0.0.0.0')) {
    throw rateLimited(
      `로그인 시도가 너무 많습니다. ${WINDOW_MIN}분 후 다시 시도해주세요.`,
      WINDOW_MIN * 60
    );
  }
}

export async function recordLoginAttempt(ctx: LoginAttemptContext, success: boolean): Promise<void> {
  await db.loginAttempt.create({
    data: {
      emailTried: ctx.email,
      ip: ctx.ip,
      userAgent: ctx.userAgent ?? undefined,
      userId: ctx.userId ?? undefined,
      success,
    },
  });
}

// 범용 횟수 제한: key 로 windowMin 분 안에 max 회를 넘으면 429, 아니면 이번 요청을 기록한다.
// ponytail: 확인과 기록 사이에 동시 요청이 끼면 한두 번 더 통과할 수 있다. 정확히 막아야 하면 advisory lock.
export async function hitRateLimit(key: string, max: number, windowMin: number, message: string): Promise<void> {
  const since = new Date(Date.now() - windowMin * 60_000);
  const n = await db.rateLimitHit.count({ where: { key, createdAt: { gte: since } } });
  if (n >= max) throw rateLimited(message, windowMin * 60);
  await db.rateLimitHit.create({ data: { key } });
}

// 가입: 같은 IP 에서 1시간에 10번까지 시도. 중복 이메일 확인으로 가입 여부를 캐내는 것과 계정 대량 생성을 막는다.
export const SIGNUP_LIMIT = { max: 10, windowMin: 60 } as const;
export async function checkSignupLimit(ip: string): Promise<void> {
  if (ip === '0.0.0.0') return; // IP 를 모르면 모두가 한 칸을 공유하므로 끈다
  await hitRateLimit(`signup:ip:${ip}`, SIGNUP_LIMIT.max, SIGNUP_LIMIT.windowMin, '가입 시도가 너무 많습니다. 1시간 후 다시 시도해주세요.');
}

// 요청 IP 추출. 프록시 뒤에서는 X-Forwarded-For 첫 번째 (신뢰할 수 있는 프록시 전제).
export function getClientIp(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const real = headers.get('x-real-ip');
  if (real) return real.trim();
  return '0.0.0.0';
}
