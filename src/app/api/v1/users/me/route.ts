import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { withErrors, badRequest, jsonOk, validationFailed } from '@/lib/api-error';
import { UpdateProfileSchema } from '@/lib/schemas/auth';
import { zodErrorToFields } from '@/lib/schemas/common';
import { requireUser } from '@/lib/auth/session';
import { revalidateHome } from '@/lib/home-cache';
import { toUserPublic } from '@/lib/mappers';

export const runtime = 'nodejs';

// PATCH /api/v1/users/me — 이름·소개글 수정. 보낸 필드만 바꾼다.
export const PATCH = withErrors(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const raw = await req.json().catch(() => null);
  if (!raw || typeof raw !== 'object') throw badRequest('JSON 본문이 필요합니다.');
  const parsed = UpdateProfileSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed({ fields: zodErrorToFields(parsed.error) });
  const { display_name, bio } = parsed.data;

  const updated = await db.user.update({
    where: { id: user.id },
    data: { displayName: display_name, bio: bio === undefined ? undefined : bio || null },
    select: { id: true, handle: true, displayName: true, bio: true, createdAt: true },
  });
  revalidateHome(); // 홈 카드에 작가 이름이 보인다
  return jsonOk({ user: toUserPublic(updated) });
});
