-- 범용 요청 횟수 제한 기록 (첫 사용처: 가입 IP 제한)
-- CreateTable
CREATE TABLE "RateLimitHit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateLimitHit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RateLimitHit_key_createdAt_idx" ON "RateLimitHit"("key", "createdAt");


-- Supabase 공개 역할 차단 (20261206000000_enable_rls_all 규칙)
ALTER TABLE "RateLimitHit" ENABLE ROW LEVEL SECURITY;
