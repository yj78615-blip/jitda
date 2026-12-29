// 시험용 가짜 Storage: NODE_OPTIONS="--import ./.omo/fake_storage.mjs" SUPABASE_URL=https://fake.supabase.co 로 서버를 띄운다.
// 업로드 서명을 흉내 내고, 삭제 요청은 임시 폴더의 기록 파일에 남긴다. 실패 표시 파일이 있으면 삭제를 거절한다.
import { appendFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const REMOVED = join(tmpdir(), 'fake-storage-removed.log'), FAIL = join(tmpdir(), 'fake-storage-fail');
const o = globalThis.fetch;
globalThis.fetch = async (u, i) => {
  const s = String(u?.url ?? u);
  if (!s.startsWith('https://fake.supabase.co/')) return o(u, i);
  if (i?.method === 'DELETE') {
    if (existsSync(FAIL)) return Response.json({ message: 'fail' }, { status: 500 });
    const { prefixes } = JSON.parse(i.body); appendFileSync(REMOVED, prefixes.join('\n') + '\n');
    return Response.json([]);
  }
  return Response.json({ url: `/object/upload/sign/${s.split('/object/upload/sign/')[1]}?token=t` });
};
