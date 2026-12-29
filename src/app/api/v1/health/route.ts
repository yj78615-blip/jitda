import { db } from '@/lib/db';
import { withErrors, jsonOk } from '@/lib/api-error';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrors(async () => {
  const t0 = Date.now();
  // 실제 테이블을 읽는다. vercel.json 의 일일 cron 이 호출해 Supabase 무료 프로젝트의 미사용 정지를 막는다.
  const ok = await db.tag.findFirst({ select: { id: true } }).then(() => true).catch(() => false);
  return jsonOk({
    status: ok ? 'ok' : 'degraded',
    db: ok ? 'ok' : 'down',
    time: new Date().toISOString(),
    latency_ms: Date.now() - t0,
    version: process.env.npm_package_version ?? '0.1.0',
  }, { status: ok ? 200 : 503 });
});
