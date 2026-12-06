-- 모든 public 테이블에 RLS 를 켜고, Supabase 공개 역할(anon·authenticated)의 권한을 회수한다.
--
-- 왜: 2026-12-06 조사에서 28개 테이블 전부 RLS 꺼짐 + anon·authenticated 에 SELECT·INSERT·UPDATE·
--     DELETE·TRUNCATE 권한, 정책 0개였다. anon 키(공개용)만 있으면 PostgREST 로 User(비밀번호 해시)
--     ·RefreshToken 등을 읽고 쓸 수 있는 상태.
--
-- 앱 영향 없음(예상):
--   - Prisma 는 postgres 역할로 접속 → rolbypassrls = true
--   - 이미지 업로드는 service_role 키 → rolbypassrls = true
--   - 우리 앱은 anon 키·PostgREST 를 쓰지 않는다
--
-- 적용: npm run db:migrate:deploy
-- 적용 후 확인: node .omo/auth_e2e.mjs, 홈·검색·작품 페이지, 업로드 서명 URL 발급.

-- 1) RLS 켜기 (정책 없음 = anon·authenticated 전부 거절)
ALTER TABLE "public"."AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."AuthorProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."EmailVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Episode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Follow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Image" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."LoginAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."NotificationSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."OAuthAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."PasswordReset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payout" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."PlatformSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Post" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."PostTag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."RankingSnapshot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Reaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."RefreshToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Report" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Series" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."SeriesTag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."StripeEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Subscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Tag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Tip" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- 2) 공개 역할의 기존 권한 회수 (RLS 와 이중 방어)
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- 3) 앞으로 postgres 가 만드는 테이블·시퀀스에도 자동으로 열리지 않게
--    (supabase_admin 소유 기본 권한은 postgres 가 바꿀 수 없다. Prisma 는 postgres 로 만들므로 이걸로 충분)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
