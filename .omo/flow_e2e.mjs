// 가입·로그인 이동·업로드 E2E: node .omo/flow_e2e.mjs [주소]
// 시험용 DB 전용(계정·작품을 만든다). 서버의 Storage 는 https://fake.supabase.co 로 두고 서명 응답을 흉내 내야 한다 (fake_storage.mjs 참고).
import { chromium } from 'playwright';
const B = process.argv[2] ?? 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(B)) throw new Error('로컬 시험 서버에서만 실행하세요.');
const id = Math.random().toString(36).slice(2, 8), email = `e2e${id}@example.com`, pw = `Zx9!${id}Qwmn`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const img = (name, mimeType = 'image/png') => ({ name, mimeType, buffer: PNG });
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const step = async (n, f) => { try { await f(); } catch (e) { ok(n + ' (중단)', false, e.message.split('\n')[0]); } };
const br = await chromium.launch(); const ctx = await br.newContext({ extraHTTPHeaders: { 'x-forwarded-for': `10.2.${Date.now() % 250}.7` } }); ctx.setDefaultTimeout(8000); // 실행마다 가입 횟수 제한을 새로
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
let puts = 0, failPut = 0, slow = 0;
await ctx.route('https://fake.supabase.co/**', async (r) => {
  if (r.request().method() !== 'PUT') return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
  puts++; if (slow) await new Promise((z) => setTimeout(z, slow));
  if (failPut && puts === failPut) return r.abort();
  return r.fulfill({ status: 200, json: {} });
});
await ctx.route('https://evil.example/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'evil' }));
const settled = () => page.waitForFunction(() => document.querySelector('.user-nav') && !document.querySelector('.user-nav span.btn'));
const login = async (redirect) => {
  await ctx.clearCookies();
  await page.goto(B + '/auth' + (redirect == null ? '' : '?redirect=' + encodeURIComponent(redirect))); await settled();
  await page.fill('#email', email); await page.fill('#password', pw); await page.click('form button[type=submit]');
};
const nav = (t) => page.locator('.studio-nav-item', { hasText: t }).click();
const series = async (name) => {
  await nav('업로드'); await page.fill('#s-title-new', name);
  await page.locator('form', { hasText: '새 시리즈 만들기' }).locator('button[aria-pressed]').first().click();
  await page.click('button:has-text("시리즈 만들기")'); await page.locator('.studio-table-title', { hasText: name }).waitFor();
};
const epForm = () => page.locator('form', { hasText: '새 회차 게시' });

await step('가입', async () => {
  await page.goto(B + '/auth'); await settled(); await page.click('[role=tab]:has-text("회원가입")');
  ok('프로필 주소 안내에 남의 도메인 없음', !(await page.locator('.auth-form').innerText()).includes('if.kr'));
  await page.fill('#name', '시험작가'); await page.fill('#handle', 'e2e' + id); await page.fill('#email', email);
  await page.fill('#password', pw); await page.fill('#confirmPassword', pw + 'x'); await page.click('form button[type=submit]');
  ok('비밀번호 불일치 안내', (await page.locator('.auth-error').innerText()).includes('일치하지'));
  await page.fill('#confirmPassword', pw); await page.click('form button[type=submit]'); await page.waitForURL(B + '/'); await settled();
  ok('가입 후 자동 로그인', await page.locator('.btn-logout').count() > 0);
});
await step('중복 가입', async () => {
  const mk = (h, e) => page.request.post(B + '/api/v1/auth/signup', { data: { email: e, password: pw, display_name: 'x', handle: h } });
  ok('중복 이메일 409', (await mk('z' + id, email)).status() === 409);
  const two = await Promise.all([mk('r' + id, `r${id}@example.com`), mk('r' + id, `r${id}@example.com`)]);
  ok('동시 가입은 201·409', two.map((r) => r.status()).sort().join() === '201,409', two.map((r) => r.status()).join());
});
await step('이동 주소', async () => {
  await login('/studio'); await page.waitForURL(B + '/studio'); ok('내부 주소로 이동', true);
  for (const bad of ['https://evil.example/', '//evil.example/', '/\\evil.example/', 'javascript:void(window.__x=1)']) {
    await login(bad); await page.waitForTimeout(1500);
    ok('외부·스크립트 주소 차단', page.url() === B + '/' && !(await page.evaluate(() => window.__x)), bad + ' → ' + page.url());
  }
  await page.goto(B + '/auth?redirect=/studio'); await page.waitForTimeout(2000);
  ok('로그인 상태로 /auth 열면 이동', page.url() === B + '/studio', page.url());
});
await step('스튜디오 로그아웃', async () => {
  await login('/studio'); await page.waitForURL(B + '/studio'); await settled();
  await page.click('.btn-logout'); await page.waitForTimeout(2000); ok('로그아웃하면 홈', page.url() === B + '/', page.url());
});
await step('업로드', async () => {
  await login('/studio'); await page.waitForURL(B + '/studio'); await settled();
  await series('첫 작품'); await page.waitForTimeout(50); await series('둘째 작품');
  for (const n of ['첫 작품', '둘째 작품']) {
    await nav('작품 관리'); await page.locator('tr', { hasText: n }).locator('button:has-text("+ 새 회차")').click();
    await page.waitForSelector('#e-series'); const s = await page.locator('#e-series option:checked').innerText(); ok('누른 작품이 선택됨', s === n, `${n} → ${s}`);
  }
  puts = 0; await epForm().locator('input[type=file]').setInputFiles([img('a.png'), img('b.heic', 'image/heic')]);
  await page.waitForTimeout(200); ok('지원 안 하는 형식은 고르는 즉시 안내', (await epForm().innerText()).includes('b.heic'));
  await page.reload(); await settled(); await nav('업로드'); await page.selectOption('#e-series', { label: '첫 작품' });
  puts = 0; await page.fill('#e-title', '많음'); await epForm().locator('input[type=file]').setInputFiles(Array.from({ length: 51 }, (_, i) => img(`${i}.png`)));
  await page.click('button:has-text("회차 게시하기")', { timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400);
  ok('51장은 올리기 전에 안내', puts === 0 && (await epForm().innerText()).includes('50장'), `PUT ${puts}`);
  await page.reload(); await settled(); await nav('업로드'); await page.selectOption('#e-series', { label: '첫 작품' });
  puts = 0; failPut = 3; await page.fill('#e-title', '1화'); await epForm().locator('input[type=file]').setInputFiles([img('1.png'), img('2.png'), img('3.png')]);
  await page.click('button:has-text("회차 게시하기")'); await page.waitForFunction(() => /실패|오류|Failed|fetch/i.test([...document.querySelectorAll('form')].find((f) => f.innerText.includes('새 회차 게시')).innerText));
  const t = await epForm().innerText(); ok('끊김 안내가 한국어', !/Failed to fetch/.test(t), t.match(/.*(Failed|네트워크|실패).*/)?.[0]);
  failPut = 0; slow = 300; await page.click('button:has-text("회차 게시하기")'); await page.waitForTimeout(80);
  ok('올리는 동안 이미지 편집 잠김', await epForm().locator('button[title="삭제"]').first().isDisabled({ timeout: 500 }).catch(() => false));
  await page.locator('.studio-table-title', { hasText: '첫 작품' }).waitFor(); slow = 0;
  ok('재시도 때 실패한 장만 다시 올림', puts === 4, `PUT ${puts} (기대 4)`);
});
await step('회차 편집', async () => {
  await page.locator('tr', { hasText: '첫 작품' }).locator('button:has-text("회차 관리")').click(); await page.locator('a:has-text("편집")').click();
  await page.waitForSelector('text=총 3장'); const orig = await page.locator('form img').evaluateAll((a) => a.map((x) => x.src));
  await page.locator('input[type=file]').setInputFiles([img('new.png')]); await page.locator('button[title="위로"]').last().click();
  puts = 0; await page.click('button:has-text("변경사항 저장")'); await page.waitForSelector('text=저장 완료'); ok('편집 저장', puts === 1);
  await page.click('button:has-text("변경사항 저장")'); await page.waitForTimeout(1000); ok('다시 저장해도 재업로드 없음', puts === 1, `PUT ${puts}`);
  await page.reload(); await page.waitForSelector('text=총 4장'); const now = await page.locator('form img').evaluateAll((a) => a.map((x) => x.src));
  ok('순서 유지', now[0] === orig[0] && now[1] === orig[1] && now[3] === orig[2]);
});
await step('회차 뷰어', async () => { const e = page.url().match(/epi_\w+/)[0]; await page.goto(B + '/episodes/' + e); await page.waitForSelector('.viewer-panel-img'); ok('뷰어에 4장', await page.locator('.viewer-panel-img').count() === 4); });
await step('삭제한 회차·작품은 세지 않음', async () => {
  const { access_token: t } = await (await page.request.post(B + '/api/v1/auth/login', { data: { email, password: pw } })).json();
  const api = (method, p, data) => page.request.fetch(B + '/api/v1' + p, { method, headers: { authorization: 'Bearer ' + t }, data });
  const make = async (title) => { const d = await (await api('POST', '/series', { title, genres: ['daily'] })).json(); return (d.series ?? d).id; };
  const s = await make('세기'), eps = [];
  for (let i = 0; i < 3; i++) {
    const { image } = await (await api('POST', '/images/upload', { purpose: 'episode_page', content_type: 'image/png' })).json();
    await api('PATCH', '/images/' + image.id, { status: 'READY', url: image.public_url });
    const d = await (await api('POST', `/series/${s}/episodes`, { title: 'e' + i, image_ids: [image.id] })).json(); eps.push((d.episode ?? d).id);
  }
  const shown = async () => { await page.goto(B + '/series/' + s); return [await page.locator('.series-stat', { hasText: '화' }).last().locator('.series-stat-value').innerText(), await page.locator('.series-section-count').innerText(), await page.locator('.episode-item').count()].join(); };
  const before = await shown(); await api('DELETE', '/episodes/' + eps[1]); const after = await shown();
  ok('회차 수', before === '3,3화,3' && after === '2,2화,2', `${before} → ${after}`);
  ok('첫화 보기는 첫 화로', (await page.locator('.btn-read').getAttribute('href')) === '/episodes/' + eps[0]);
  const works = async () => { await page.goto(B + '/@e2e' + id); return page.locator('.stat', { hasText: '시리즈' }).locator('.num').innerText(); };
  const w1 = await works(); await api('DELETE', '/series/' + s); const w2 = await works(); ok('작가 페이지 시리즈 수', +w1 - +w2 === 1, `${w1} → ${w2}`);
});
await step('작품이 많을 때', async () => {
  const { access_token: t } = await (await page.request.post(B + '/api/v1/auth/login', { data: { email, password: pw } })).json();
  for (let i = 0; i < 53; i++) await page.request.post(B + '/api/v1/series', { headers: { authorization: 'Bearer ' + t }, data: { title: '작품' + i, genres: ['daily'] } });
  await page.goto(B + '/studio'); await settled(); await nav('작품 관리'); await page.waitForSelector('.studio-row-actions');
  const n = await page.locator('.studio-row-actions').count(); ok('작품 55개 모두 표시', n === 55, String(n));
});
await step('프로필 수정', async () => {
  const name = '새이름' + id, first = '첫 줄 소개', api = (h, b) => fetch(B + '/api/v1/users/me', { method: 'PATCH', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
  await page.goto(B + '/studio'); await settled(); await nav('설정');
  const f = page.locator('form', { has: page.locator('#p-name') }), save = () => f.locator('button[type=submit]').click();
  await page.fill('#p-name', '   '); await save(); await f.getByText('한 글자 이상').waitFor(); ok('빈 이름 안내', true);
  await page.fill('#p-name', name); await page.fill('#p-bio', first + '\n둘째 줄 <b>x</b>'); await save(); await f.getByText('프로필을 저장했습니다').waitFor();
  if (process.argv[3]) await f.screenshot({ path: process.argv[3] + '-profile.png' });
  ok('오른쪽 위 이름 바로 반영', (await page.locator('.user-nav').innerText()).includes(name));
  await f.getByText('작가 페이지 보기').click(); await page.locator('.hero-name').waitFor();
  ok('작가 페이지 이름·소개글', await page.locator('.hero-name').innerText() === name && await page.locator('.hero-bio').innerText() === first + '\n둘째 줄 <b>x</b>');
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '-author.png' });
  for (const w of [1280, 800, 560, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    const m = await page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), b = q('.banner'), s = q('.stats'); return { gap: q('.hero-name').top - b.bottom, full: Math.abs(s.width - b.width) < 1, fit: document.documentElement.scrollWidth <= innerWidth }; });
    ok(`작가 페이지 ${w}px 이름이 배너 아래·팔로워 줄 전체 폭`, m.gap >= 0 && m.full && m.fit);
    if (process.argv[3]) await page.screenshot({ path: `${process.argv[3]}-author-${w}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  // 로그인 직후 이름만 바꿔도 소개글이 지워지지 않아야 한다
  const r = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) }), d = await r.json(), H = { authorization: 'Bearer ' + d.access_token };
  ok('로그인 응답에 소개글', d.user.bio?.startsWith(first));
  const u = (await (await api(H, { display_name: name })).json()).user; ok('이름만 보내면 소개글 유지', u.bio?.startsWith(first));
  ok('501자·모르는 필드·비로그인 거절', (await api(H, { bio: 'a'.repeat(501) })).status === 422 && (await api(H, { role: 'ADMIN' })).status === 422 && (await api({}, { bio: 'x' })).status === 401);
  ok('빈 소개글은 비움', (await (await api(H, { bio: ' ' })).json()).user.bio === null);
});
await step('비밀번호 변경', async () => {
  const next = `Nv7#${id}Wkzt`, auth = (p, o) => fetch(B + '/api/v1' + p, { ...o, headers: { 'content-type': 'application/json', ...o?.headers } });
  // 다른 기기: 토큰과 갱신 쿠키를 가진 채로 남아 있다
  const r = await auth('/auth/login', { method: 'POST', body: JSON.stringify({ email, password: pw }) });
  const other = 'Bearer ' + (await r.json()).access_token, ck = r.headers.get('set-cookie').split(';')[0], me = (t) => auth('/auth/me', { headers: { authorization: t } }).then((x) => x.status);
  ok('바꾸기 전 다른 기기 200', await me(other) === 200);
  await page.goto(B + '/studio'); await settled(); await nav('설정');
  const f = page.locator('form', { hasText: '비밀번호 변경' }), go = async (a, b, c) => { await page.fill('#pw-current', a); await page.fill('#pw-next', b); await page.fill('#pw-again', c); await f.locator('button').click(); };
  await go(pw, next, next + 'x'); await f.getByText('서로 다릅니다').waitFor(); await go('wrong', next, next); await f.getByText('현재 비밀번호가 올바르지').waitFor();
  await go(pw, 'short', 'short'); await f.getByText('10자 이상이어야').waitFor(); await go(pw, pw, pw); await f.getByText('지금과 다른').waitFor(); ok('잘못된 입력 안내', true);
  ok('실패하면 그대로', await me(other) === 200);
  await go(pw, next, next); await f.getByText('비밀번호를 바꿨습니다').waitFor(); if (process.argv[3]) await f.screenshot({ path: process.argv[3] + '-pw.png' });
  ok('다른 기기 토큰 즉시 차단', await me(other) === 401); ok('다른 기기 갱신 차단', (await auth('/auth/refresh', { method: 'POST', headers: { cookie: ck } })).status === 401);
  await nav('업로드'); await series('변경 뒤 작품'); ok('이 기기는 계속 사용', true); await page.reload(); await settled(); ok('새로고침해도 로그인 유지', await page.locator('.btn-logout').count() > 0);
  const inn = (p) => auth('/auth/login', { method: 'POST', body: JSON.stringify({ email, password: p }) }).then((x) => x.status); ok('옛 비밀번호 거절·새 비밀번호 로그인', await inn(pw) === 401 && await inn(next) === 200);
  await page.setViewportSize({ width: 390, height: 844 }); await nav('설정'); ok('휴대폰 설정 화면 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
ok('화면 오류 없음', errs.length === 0, errs.join(' | '));
await br.close(); console.log('실패', fail); process.exit(fail ? 1 : 0);
