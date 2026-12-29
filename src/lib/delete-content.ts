import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { db } from './db';
import { removeFiles } from './storage';

/** 삭제할 콘텐츠. 여기에 붙은 이미지·영상 파일이 함께 지워진다. */
interface Target { postId?: string; episodeIds?: string[]; series?: { id: string; coverImageId: string | null } }

/** 삭제 대상에 붙은 파일 중, 남아 있는 다른 콘텐츠가 쓰지 않는 것만 고른다. */
async function filesOnlyIn({ postId, episodeIds = [], series }: Target) {
  const attached = await db.image.findMany({
    where: {
      OR: [
        ...(postId ? [{ postId }] : []),
        ...(episodeIds.length ? [{ episodeId: { in: episodeIds } }] : []),
        ...(series?.coverImageId ? [{ id: series.coverImageId }] : []),
      ],
    },
    select: {
      id: true, purpose: true, uploaderId: true, postId: true, episodeId: true,
      post: { select: { deletedAt: true } }, episode: { select: { deletedAt: true } },
    },
  });
  const covers = await db.series.findMany({
    where: { coverImageId: { in: attached.map((f) => f.id) }, deletedAt: null, ...(series ? { id: { not: series.id } } : {}) },
    select: { coverImageId: true },
  });
  const inUse = new Set(covers.map((c) => c.coverImageId));
  return attached.filter((f) =>
    !inUse.has(f.id)
    && (!f.post || f.postId === postId || f.post.deletedAt)
    && (!f.episode || episodeIds.includes(f.episodeId!) || f.episode.deletedAt));
}

/**
 * 파일을 먼저 지우고 콘텐츠를 삭제 처리한다. 성공하면 null.
 * 파일 삭제가 실패하면 콘텐츠를 남겨 다시 시도할 수 있게 하고, 돌려줄 응답을 준다.
 */
export async function deleteWithFiles(
  name: string, target: Target, ops: Prisma.PrismaPromise<unknown>[],
): Promise<NextResponse | null> {
  const files = await filesOnlyIn(target);
  try {
    await removeFiles(files);
  } catch (e) {
    console.error('[delete] 파일 삭제 실패', name, e);
    // jsonError 는 운영에서 5xx 문구를 가리므로 직접 응답한다.
    return NextResponse.json({
      error: { code: 'internal_error', message: `파일을 지우지 못해 ${name} 삭제하지 않았습니다. 잠시 후 다시 시도해주세요.` },
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  await db.$transaction([db.image.deleteMany({ where: { id: { in: files.map((f) => f.id) } } }), ...ops]);
  return null;
}
