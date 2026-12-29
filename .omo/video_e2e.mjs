// 영상 포스트 E2E: node .omo/video_e2e.mjs [주소]  — flow_e2e.mjs 와 같은 시험 서버·시험용 DB 에서 실행. ffmpeg 필요.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REMOVED, FAIL } from './fake_storage.mjs';
const B = process.argv[2] ?? 'http://localhost:3000', SHOT = process.argv[3];
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(B)) throw new Error('로컬 시험 서버에서만 실행하세요.');
const id = Math.random().toString(36).slice(2, 8), email = `v${id}@example.com`, pw = `Zx9!${id}Qwmn`;
const dir = mkdtempSync(join(tmpdir(), 'video-'));
const mk = (name, ...codec) => { const f = join(dir, name); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24:duration=3', '-pix_fmt', 'yuv420p', ...codec, f]); return readFileSync(f); };
const h264 = mk('h264.mp4', '-c:v', 'libx264'), vp9 = mk('vp9.mp4', '-c:v', 'libvpx-vp9', '-b:v', '300k');
// 시험용 Chromium 에 H.264 가 없으면, 재생되는 VP9 뒤에 빈 상자로 avc1 표시를 붙여 화면 흐름을 시험한다.
const box = Buffer.alloc(12); box.writeUInt32BE(12); box.write('freeavc1', 4);
const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1280, height: 900 },
  extraHTTPHeaders: { 'x-forwarded-for': `10.1.${Date.now() % 250}.7` } }); ctx.setDefaultTimeout(10000); // 다른 E2E 와 동시에 돌려도 가입 횟수 제한을 나눠 쓰지 않게
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errs.push(m.text()); });
await page.goto(B + '/auth');
const has264 = await page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"') !== '');
const good = has264 ? h264 : Buffer.concat([vp9, box]);
console.log('H.264 재생', has264 ? '가능' : '불가 → VP9 대체');
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const step = async (n, f) => { try { await f(); } catch (e) { ok(n + ' (중단)', false, e.message.split('\n')[0]); } };
const file = (name, buffer, mimeType = 'video/mp4') => ({ name, mimeType, buffer });
const stored = new Map(); let puts = 0, failPut = 0, videoGets = 0;
await ctx.route('https://fake.supabase.co/**', async (r) => {
  const q = r.request(), key = new URL(q.url()).pathname.replace('/upload/sign/', '/public/');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
  if (q.method() === 'PUT') { puts++; if (puts === failPut) return r.abort(); stored.set(key, { type: q.headers()['content-type'], body: q.postDataBuffer() }); return r.fulfill({ status: 200, headers: cors, json: {} }); }
  if (key.endsWith('.mp4')) { videoGets++; return r.fulfill({ status: 200, contentType: 'video/mp4', body: good }); }
  const s = stored.get(key); return s?.body ? r.fulfill({ status: 200, contentType: s.type, body: s.body }) : r.fulfill({ status: 404 });
});
await page.request.post(B + '/api/v1/auth/signup', { data: { email, password: pw, display_name: '영상작가', handle: 'v' + id } });
const { access_token: t } = await (await page.request.post(B + '/api/v1/auth/login', { data: { email, password: pw } })).json();
const api = (m, p, data) => page.request.fetch(B + '/api/v1' + p, { method: m, headers: { authorization: 'Bearer ' + t }, data });
const mkFile = async (purpose, content_type, ready = true) => {
  const { image } = await (await api('POST', '/images/upload', { purpose, content_type, file_size: 1000 })).json();
  if (ready) await api('PATCH', '/images/' + image.id, { status: 'READY', url: image.public_url }); return image.id;
};
await step('서버 규칙', async () => {
  const init = (d) => api('POST', '/images/upload', d).then((r) => r.status());
  ok('회차 용도로 영상 거절', await init({ purpose: 'episode_page', content_type: 'video/mp4' }) === 400);
  ok('영상 용도로 이미지 거절', await init({ purpose: 'post_video', content_type: 'image/png' }) === 400);
  ok('50MB 영상 허용', await init({ purpose: 'post_video', content_type: 'video/mp4', file_size: 50 * 1024 * 1024 }) === 200);
  ok('50MB 넘는 영상 거절', await init({ purpose: 'post_video', content_type: 'video/mp4', file_size: 50 * 1024 * 1024 + 1 }) === 400);
  ok('20MB 넘는 이미지 거절', await init({ purpose: 'post_page', content_type: 'image/png', file_size: 21 * 1024 * 1024 }) === 400);
  const v = await mkFile('post_video', 'video/mp4'), v2 = await mkFile('post_video', 'video/mp4'), i = await mkFile('post_page', 'image/png');
  ok('이미지를 영상으로 바꿔치기 거절', (await api('PATCH', '/images/' + i, { content_type: 'video/mp4' })).status() === 400);
  const post = (image_ids) => api('POST', '/posts', { title: 'x', image_ids }).then((r) => r.status());
  ok('영상 두 개 거절', await post([v, v2]) === 422, String(await post([v, v2])));
  ok('썸네일이 앞이면 거절', await post([i, v]) === 422);
  const { series } = await (await api('POST', '/series', { title: 's', genres: ['daily'] })).json().then((d) => ({ series: d.series ?? d }));
  ok('회차에 영상 거절', (await api('POST', `/series/${series.id}/episodes`, { title: 'e', image_ids: [v] })).status() === 422);
  ok('커버에 영상 거절', (await api('PATCH', '/series/' + series.id, { cover_image_id: v })).status() === 422);
});
const settled = () => page.waitForFunction(() => document.querySelector('.user-nav') && !document.querySelector('.user-nav span.btn'));
const form = page.locator('form', { hasText: '새 영상 게시' }), nav = (x) => page.locator('.studio-nav-item', { hasText: x }).click();
const submit = form.locator('button[type=submit]');
await step('게시', async () => {
  await page.goto(B + '/studio'); await nav('업로드');
  await page.setInputFiles('#v-file', file('a.mov', good, 'video/quicktime')); await form.getByText('MP4 영상만').waitFor(); ok('MOV 거절 안내', true);
  await page.setInputFiles('#v-file', file('vp9.mp4', vp9)); await form.getByText('H.264(MP4)로 다시').waitFor(); ok('다른 코덱 거절 안내', true);
  const big = join(dir, 'big.mp4'); execFileSync('truncate', ['-s', '51M', big]);
  await page.setInputFiles('#v-file', big); await form.getByText('50MB 이하만').waitFor(); ok('큰 파일 거절 안내', puts === 0);
  await page.setInputFiles('#v-file', file('깨짐.mp4', Buffer.from('avc1 broken'))); await form.getByText('재생할 수 없는').waitFor(); ok('깨진 파일 안내', await submit.isDisabled());
  await page.setInputFiles('#v-file', file('시험.mp4', good)); await page.fill('#v-title', '시험 영상'); await page.fill('#v-desc', '설명입니다.');
  await page.waitForFunction(() => !([...document.querySelectorAll('form')].at(-1).querySelector('button[type=submit]').disabled));
  if (SHOT) await form.screenshot({ path: SHOT + '-form.png' });
  puts = 0; failPut = 2; await submit.click(); await form.getByText('네트워크 오류').waitFor();
  failPut = 0; await submit.click(); await page.locator('.studio-table-title', { hasText: '시험 영상' }).waitFor();
  ok('재시도 때 영상은 다시 안 올림', puts === 3, `PUT ${puts}`);
  const thumb = [...stored].find(([k]) => k.endsWith('.jpg'))?.[1]; ok('썸네일이 JPG 로 올라감', thumb?.type === 'image/jpeg' && thumb.body.length > 2000, `${thumb?.body.length}B`);
});
let url;
await step('재생', async () => {
  await page.locator('.studio-table-title', { hasText: '시험 영상' }).click(); await page.waitForSelector('.post-video'); url = page.url();
  const v = page.locator('.post-video'); await page.waitForTimeout(800); ok('누르기 전에는 영상을 받지 않음', videoGets === 0, String(videoGets));
  if (SHOT) await page.screenshot({ path: SHOT + '-pc.png' });
  ok('다운로드 단추 숨김', await v.getAttribute('controlslist') === 'nodownload');
  await v.evaluate((x) => { x.muted = true; return x.play(); }); await page.waitForTimeout(800); ok('재생됨', await v.evaluate((x) => x.currentTime > 0));
  const p = await (await api('GET', '/posts/' + url.split('/').pop())).json(); ok('조회수 1', p.stats.views === 1, String(p.stats.views)); ok('제목이 탭에 보임', (await page.title()).includes('시험 영상'));
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await page.waitForSelector('.post-video');
  ok('휴대폰 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (SHOT) await page.screenshot({ path: SHOT + '-m.png' });
  await page.goto(B + '/studio'); await nav('업로드'); ok('휴대폰 업로드 화면 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 900 });
});
await step('목록', async () => {
  await page.goto(B + '/?tab=posts'); const c = page.locator('.post-card', { hasText: '시험 영상' }).first(); await c.waitFor();
  ok('홈에 썸네일·재생 표시', await c.locator('.play-mark').count() === 1 && await c.locator('.cover-img').count() === 1); if (SHOT) await page.screenshot({ path: SHOT + '-home.png' });
  await page.goto(B + '/@v' + id); ok('작가 페이지 포스트 수', /포스트\s*1/.test(await page.locator('.tab', { hasText: '포스트' }).innerText()));
  await page.click('.tab:has-text("포스트")'); await page.locator('.post-cell .play-mark').waitFor(); await page.locator('.post-cell').click(); await page.waitForURL(url); ok('작가 페이지에서 열림', true);
});
await step('삭제', async () => {
  await page.goto(B + '/studio'); await settled(); await nav('작품 관리'); await page.click('.studio-works-tab:has-text("개별 포스트")'); page.on('dialog', (d) => d.accept());
  const del = page.locator('tr', { hasText: '시험 영상' }).locator('button'), removed = () => (existsSync(REMOVED) ? readFileSync(REMOVED, 'utf8').split('\n') : []);
  const paths = (await (await api('GET', '/posts/' + url.split('/').pop())).json()).images.map((i) => i.url.split('/public/images/')[1]);
  const other = await api('DELETE', '/posts/pst_demo01'); ok('남의 포스트 삭제 거절', other.status() === 403, String(other.status()));
  writeFileSync(FAIL, ''); try { await del.click(); await page.getByText('파일을 지우지 못해').waitFor(); } finally { rmSync(FAIL); }
  ok('파일 삭제가 실패하면 포스트 유지', (await page.request.get(url)).status() === 200 && !paths.some((p) => removed().includes(p)));
  await del.click(); await page.getByText('아직 포스트가 없어요').waitFor();
  ok('영상·썸네일 파일도 삭제', paths.length === 2 && paths.every((p) => removed().includes(p)), paths.map((p) => p.split('.').pop()).join());
  // 주소를 남의 파일로 바꿔도 내 파일만 지우고, 커버로 쓰는 이미지는 남긴다
  const victim = 'post_page/usr_victim/img_victim.png', a = await mkFile('post_page', 'image/png'), b = await mkFile('post_page', 'image/png');
  await api('PATCH', '/images/' + a, { url: 'https://fake.supabase.co/storage/v1/object/public/images/' + victim });
  await api('POST', '/series', { title: '커버', genres: ['daily'], cover_image_id: b });
  const p2 = await (await api('POST', '/posts', { title: 'y', image_ids: [a, b] })).json(); ok('시험 포스트 삭제', (await api('DELETE', '/posts/' + p2.id)).status() === 204);
  const log = removed().join('\n'); ok('남의 파일은 안 지움', !log.includes('victim') && log.includes(a)); ok('커버로 쓰는 이미지는 남김', !log.includes(b));
  ok('삭제 후 404', (await page.request.get(url)).status() === 404);
});
await step('회차·작품 삭제', async () => {
  const has = (i) => readFileSync(REMOVED, 'utf8').includes(i), del = (p) => api('DELETE', p).then((r) => r.status());
  const cover = await mkFile('series_cover', 'image/png'), shared = await mkFile('series_cover', 'image/png');
  const mkSeries = async (cover_image_id) => { const d = await (await api('POST', '/series', { title: '삭제시험', genres: ['daily'], cover_image_id })).json(); return (d.series ?? d).id; };
  const mkEp = async (s, image_ids) => { const d = await (await api('POST', `/series/${s}/episodes`, { title: 'e', image_ids })).json(); return (d.episode ?? d).id; };
  const s1 = await mkSeries(cover), keep = await mkSeries(shared), im = []; for (let i = 0; i < 4; i++) im.push(await mkFile('episode_page', 'image/png'));
  const e1 = await mkEp(s1, [im[0], shared]), e2 = await mkEp(s1, [im[1]]); await mkEp(keep, [im[2]]);
  await api('POST', '/posts', { title: '공유', image_ids: [im[3]] }); await mkEp(s1, [im[3]]);
  writeFileSync(FAIL, ''); let st; try { st = [await del('/episodes/' + e1), await del('/series/' + s1)]; } finally { rmSync(FAIL); }
  ok('파일 삭제가 실패하면 회차·작품 유지', st.join() === '503,503' && (await api('GET', '/episodes/' + e1)).status() === 200, st.join());
  ok('회차 삭제', await del('/episodes/' + e1) === 204 && (await api('GET', '/episodes/' + e1)).status() === 404);
  ok('회차 이미지 파일 삭제', has(im[0])); ok('다른 회차·커버 파일은 유지', !has(im[1]) && !has(cover) && !has(shared));
  ok('작품 삭제', await del('/series/' + s1) === 204 && (await api('GET', '/episodes/' + e2)).status() === 404);
  ok('남은 회차·커버 파일 삭제', has(im[1]) && has(cover)); ok('다른 작품 파일은 유지', !has(im[2]) && !has(shared)); ok('포스트가 쓰는 파일은 유지', !has(im[3]));
});
ok('화면·보안 정책 오류 없음', errs.length === 0, errs.join(' | '));
await br.close(); console.log('실패', fail); process.exit(fail ? 1 : 0);
