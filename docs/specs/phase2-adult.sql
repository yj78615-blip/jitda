-- Phase 2 성인 별관 — 마이그레이션 SQL 초안 (적용하지 않음)
-- phase2-adult.prisma 를 prisma/schema.prisma 에 합쳤을 때 prisma migrate diff 로 생성. 끝의 RLS 는 수동 추가.

-- CreateEnum
CREATE TYPE "AdultVerificationMethod" AS ENUM ('PASS', 'CARD', 'IPIN');

-- CreateEnum
CREATE TYPE "AdultVerificationResult" AS ENUM ('ADULT', 'MINOR', 'FAILED');

-- CreateEnum
CREATE TYPE "AdultReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "adultVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "minorConfirmedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Series" ADD COLUMN     "adultReviewNote" TEXT,
ADD COLUMN     "adultReviewStatus" "AdultReviewStatus",
ADD COLUMN     "adultReviewedAt" TIMESTAMP(3),
ADD COLUMN     "adultReviewerId" TEXT;

-- CreateTable
CREATE TABLE "AdultVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "method" "AdultVerificationMethod" NOT NULL,
    "result" "AdultVerificationResult" NOT NULL,
    "providerTxHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdultVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnexSetting" (
    "userId" TEXT NOT NULL,
    "menuVisible" BOOLEAN NOT NULL DEFAULT true,
    "pinHash" TEXT,
    "pinFailedCount" INTEGER NOT NULL DEFAULT 0,
    "pinLockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnnexSetting_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdultVerification_providerTxHash_key" ON "AdultVerification"("providerTxHash");

-- CreateIndex
CREATE INDEX "AdultVerification_userId_createdAt_idx" ON "AdultVerification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Series_isAdult_adultReviewStatus_idx" ON "Series"("isAdult", "adultReviewStatus");

-- AddForeignKey
ALTER TABLE "AdultVerification" ADD CONSTRAINT "AdultVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnexSetting" ADD CONSTRAINT "AnnexSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Supabase PostgREST(anon·authenticated) 직접 접근 차단. Prisma 서버 역할은 BYPASSRLS.
ALTER TABLE "AdultVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnnexSetting" ENABLE ROW LEVEL SECURITY;
