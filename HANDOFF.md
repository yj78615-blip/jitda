# 짓다(IF) 인수인계 · 2026-11-29

다른 PC·새 세션에서 이어서 작업하기 위한 문서.
새 세션에서 `HANDOFF.md 읽고 이어서 작업해줘` 라고 하면 된다.

---

## 1. 프로젝트 개요

| 항목 | 값 |
|---|---|
| 이름 | **IF** (구 짓다) — 만약에서 시작되는 창작 |
| 설명 문구 | 웹툰과 영상을 올리고 감상하세요. (일러스트 업로드 화면·소설·커미션은 아직 없음) |
| 저장소 | `https://github.com/yj78615-blip/jitda` |
| 배포 | `https://jitda-epl2.vercel.app` (Vercel Hobby) |
| 도메인 | `fromif.com` 으로 확정 (2026-12-29). 구매·Vercel 연결은 아직 확인 안 됨. `cdn.`·`api.` 하위 주소는 명세상 계획이며 현재 미사용 |
| 자동 점검 | `vercel.json` cron 이 하루 1회(UTC 05시대) `/api/v1/health` 호출 → DB 테이블 조회로 Supabase 미사용 정지 예방 (보장은 아님). DB 장애 시 503. main 배포 후부터 동작 |
| 로컬 경로 | `C:\Users\kor\jitda` |
| 브랜치 | `main` (직접 푸시, PR 없음) |
| 최신 커밋 | `991495d` (이 문서 커밋 직전) |
| 데이터 | 실제 작품 없음. 시리즈·유저는 전부 테스트용 |

**스택**
- Next.js 15 App Router (Server Components + `'use client'` 혼용)
- Prisma ORM + Supabase PostgreSQL (도쿄 `ap-northeast-1`)
- Supabase Storage (버킷 `images`) — 서명 URL 로 브라우저가 직접 업로드
- Vercel 서버리스, 함수 리전 **`hnd1`(도쿄)** 고정 (`vercel.json`)

---

## 2. 환경 설정 (새 PC)

```bash
git clone https://github.com/yj78615-blip/jitda.git
cd jitda
npm install
npx prisma generate
```

`.env` 는 gitignore 라 clone 에 안 딸려온다. 기존 PC 의 `C:\Users\kor\jitda\.env` 를 복사하거나 Vercel 환경변수에서 재구성.

현재 로컬 `.env` 키: `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `NODE_ENV`, `APP_URL`, `JWT_ISSUER`
- `DATABASE_URL` 은 transaction pooler(6543) + `pgbouncer=true&connection_limit=1`
- **로컬엔 `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` 가 없다** → 로컬에선 이미지 업로드가 500 (Vercel 에는 있음). 실제 업로드를 로컬에서 시험하려면 추가 필요. 값은 채팅·커밋에 절대 노출 금지
- `.env.example` 은 옛 구상(S3·Resend 등) 기준이라 실제와 다름

```bash
npm run dev       # 개발 서버
npx tsc --noEmit  # 커밋 전 필수
```

> 로컬 개발 서버도 **운영 DB** 에 붙는다. 시험은 데모 계정으로만, 작품 데이터를 바꾸는 시험은 존재하지 않는 ID 나 요청 가로채기로 한다.

---

## 3. 2026-11-24 ~ 29 세션에 한 일

시작 시점에 **Supabase 무료 프로젝트가 장기 미사용으로 일시정지**돼 라이브 홈이 500 이었다. 대시보드에서 복구 → 약 3분 뒤 정상.

| 커밋 | 내용 |
|---|---|
| `a4b3231` | **액세스 토큰을 메모리에만 보관** (localStorage 금지, 보안 명세 §3.3). 부팅 시 `/refresh` 1회로 복원. 탭 간 경합은 Web Locks, 응답 유실은 서버 10초 회전 유예 |
| `34dbcbd` | 인증 E2E 필터 수정 |
| `2d3d9cb` | **홈 500 수정**: 연결 1개에서 3개 탭 쿼리가 줄 서다 P2024. 보이는 탭만 조회 + `unstable_cache` 60초, 작품·포스트·회차 변경 API 가 `revalidateHome()` 으로 즉시 비움 |
| `c08561c` | 500 응답의 내부 오류 메시지 노출 차단(`jsonError` 한 곳), `CREATOR` 역할 토큰 거절 수정, `/search` 죽은 링크·`void op` 제거 |
| `6ae8f8c` | **스튜디오 시리즈 정보 편집** (제목·소개·장르·연재 상태). 장르만 고쳐도 자유 태그가 지워지던 API 버그, 완결·휴재가 연재중으로 보이던 비교 버그 수정 |
| `3a09d86` | **시리즈 커버 업로드·표시**. 업로드 코드를 `src/lib/upload-image.ts` 로 통합. 커버는 `src/lib/covers.ts` 의 `withCovers()` 로 붙임(Series–Image 관계 없음, 마이그레이션 없음) |
| `f0745df` | **오래 열어 둔 탭의 401**: 인증 요청을 `authFetch` 로 통합, 401 이면 refresh 1회 후 재시도. 다른 탭에서 계정이 바뀌면 보내지 않음 |
| `02e39ff` | 900px 이하에서 전역 계정 버튼이 스튜디오 메뉴·홈 검색창을 가리던 문제, 뷰어에선 숨김. 스튜디오 여백을 덮던 옛 CSS 제거 |
| `2f1219b` | 뷰어 작품 이름이 비던 버그 (API 응답 `{ series }` 를 풀지 않음) |
| `991495d` | **검색 페이지 `/search`** + 홈·작품 페이지 검색창 동작. opencode 무료 모델이 작성 (6번 참고) |

**라이브에서 아직 확인 못 한 것** (로그인 필요, 첫 실제 작품 올릴 때 확인)
1. 로그인 후 새로고침해도 유지되는지
2. 정보 편집에서 커버 저장 → 홈에 바로 보이는지
3. 회차 편집에서 이미지 추가 → 뷰어에 나오는지 (업로드 코드가 바뀌어 실제 Storage 업로드는 미검증)

---

## 4. 구조 메모 (이번에 바뀐 핵심)

**인증** — `src/lib/auth-context.tsx`
- 액세스 토큰은 모듈 변수(메모리). 새로고침하면 refresh 쿠키(`__Host-jitda_refresh`)로 복원
- 인증 API 호출은 반드시 `authFetch(url, init)` 사용. 직접 `Bearer` 붙이지 말 것 (`getAccessToken` 은 삭제됨)
- refresh 토큰은 1회용 회전. `src/app/api/v1/auth/refresh/route.ts` 가 **교체 후 10초 안**의 재사용만 허용(응답 유실 구제). 로그아웃된 토큰은 유예 없음

- 이름·소개글 수정은 스튜디오 설정(`PATCH /api/v1/users/me`, 소개글 500자). 핸들·아바타·배너·링크는 아직 받지 않고 422 로 거절한다
- 비밀번호 변경은 스튜디오 설정(`/api/v1/auth/password`). 액세스 토큰의 `pv` 가 저장된 해시와 다르면 `requireUser` 가 거절하므로, 바꾸는 즉시 다른 기기가 끊긴다
- 데모 계정의 시험용 비밀번호는 공개 저장소에 있다. **라이브에서는 바꿔 쓰고, 새 값은 저장소·채팅에 적지 말 것.** 시드를 다시 돌려도 기존 비밀번호는 유지된다. 라이브 인증 검사는 `E2E_PASSWORD` 로 넘긴다

**홈 캐시** — `src/app/page.tsx`, `src/lib/home-cache.ts`
- 홈 데이터는 `unstable_cache`(태그 `home`, 60초). 작품·포스트·회차를 바꾸는 API 를 새로 만들면 성공 응답 전에 `revalidateHome()` 호출
- 조회수·예약 공개는 최대 60초 + 다음 방문 1회 늦게 반영

**이미지** — `uploadImage(file, purpose)` 하나로 init → Storage PUT → READY. 형식(JPG·PNG·WebP·GIF)·20MB 를 미리 검사

**영상** — 개별 포스트 하나에 MP4(H.264) 하나, 50MB 이하
- 별도 테이블 없이 `Image` 행(`contentType: video/mp4`, purpose `post_video`)에 담는다. 포스트의 `image_ids` 는 `[영상, 썸네일]` 순서. 회차·커버에는 서버가 거절
- 형식·크기 규칙은 `src/lib/media.ts`, 코덱 검사·썸네일 캡처는 `src/lib/video-file.ts`, 재생 화면은 `/posts/[id]`
- 포스트·회차·작품을 삭제하면 Storage 파일과 `Image` 행도 지운다(`src/lib/delete-content.ts`). 남아 있는 다른 콘텐츠가 쓰는 파일은 남긴다. 이 기능 전에 삭제한 회차의 파일은 그 작품을 삭제할 때 지워진다
- 변환은 하지 않는다. 버킷 `images` 에 형식·크기 제한이 걸려 있으면 `video/mp4`·50MB 를 허용해야 한다 (확인 안 됨)

**썸네일** — `src/lib/thumb.ts`(`gradientFor`, `fmt`, `GENRE_NAME_KO`), `src/components/cover-img.tsx`

---

## 5. 남은 할 일 (우선순위 순)

- [x] **RLS 적용 완료 (2026-12-07)** — `20261206000000_enable_rls_all` 운영 DB 적용. 28개 테이블 RLS 켜짐, anon·authenticated 테이블 권한 0, anon 역할 실조회 거절 확인. 라이브 페이지·auth E2E·검색·업로드(서명 URL→PUT→공개 URL) 정상.
  새 테이블을 만들면 마이그레이션에 `ENABLE ROW LEVEL SECURITY` 를 꼭 넣을 것 (기본 권한은 회수돼 있지만 RLS 는 테이블마다 켜야 함).
- [ ] 이용약관·개인정보처리방침 페이지와 가입 화면 동의 문구 (404 라 링크를 뺐음. 실제 공개 가입을 받기 전 필요)
- [ ] Phase 2 성인 별관: 목업 `docs/mockups/adult.html`, 스키마 초안 `docs/specs/phase2-adult.prisma`·`.sql` (미연결)
- [ ] 위 3번의 라이브 확인 3가지
- [ ] 커버 제거 (PATCH 가 `cover_image_id: null` 을 지원하지 않음)
- [ ] 미사용 이미지 정리 배치 (교체 전 커버, 회차에 안 붙은 업로드)
- [ ] 작품 목록 API 에 잘못된 커서를 주면 400 이 아니라 500
- [ ] 만료된 탭에서 작가 페이지 진입 시 팔로우 상태가 잠깐 틀리게 보임 (`GET /follow` 가 만료를 401 이 아닌 false 로 응답)
- [ ] 흰 배경 커버에서 홈 순위 숫자가 흐림
- [ ] `src/lib/security/headers.ts` prod `script-src 'unsafe-inline'` → nonce 방식
- [ ] `src/lib/storage.ts` 의 미사용 `uploadImageServerSide` 삭제
- [ ] `REFLECTION.md` (peer review PR #1 요청)
- [ ] 뷰어에서 원본 이미지가 흐리게 보이는 문제 원인 규명

---

## 6. opencode 위임 파이프라인 (2026-11-29 시범 성공)

목업·기존 패턴을 따르는 **화면 작업**은 opencode 무료 모델에 맡기고 Claude 가 검수하는 방식이 통했다.

**결과**: `/search` 를 `deepseek-v4.1-flash-free` 가 1회차 109초(15개 검사 중 14개 통과), 2회차 22초에 전부 통과. Claude 가 직접 고친 코드 0줄. 비용 0원.
다만 명세·검수·빌드·화면 검사는 Claude 몫이라 전체 비용 절감은 크지 않다. **인증·결제·권한 코드는 맡기지 말 것.**

**절차**
1. 별도 워크트리: `git worktree add ../jitda-pilot -b pilot/<이름>` + `cmd /c mklink /J node_modules C:\Users\kor\jitda\node_modules` (워크트리엔 `.env` 를 두지 않는다)
2. 명세 작성: 읽을 파일, 할 일, **수정 금지 파일**, 끝나기 전 `npx tsc --noEmit`
3. 실행:
   ```bash
   opencode run --pure -m opencode/deepseek-v4.1-flash-free --dir . --auto "<명세>"
   ```
   - `--pure` 필수: 사용자 설정의 `oh-my-openagent` 플러그인은 하위 에이전트를 **Gemini Pro(사용자 키, 과금)** 로 보낸다
   - 무료 모델은 **opencode 1.18.0 이상** 필요 (현재 1.19.6)
   - 후속 수정은 `-c` 로 같은 세션을 이어서, 실패 로그를 그대로 붙여 지시
4. 검수: 변경 범위 확인 → 빌드(원본 `.env` 를 프로세스 환경에만 올리되 **`NODE_ENV` 는 제외**) → Playwright 검사·스크린샷 → 실패 시 최대 3회 반복
5. 정리: `git worktree remove` 후 남은 **junction 은 `cmd /c rmdir` 로만** 지운다 (`rm -rf` 는 원본 node_modules 를 지울 수 있음)

---

## 7. 작업 규칙

- 모든 대화·주석·커밋 메시지 **한국어**. 형식 `type(scope): 요약` + 본문 2~3줄
- **검증 끝나면 즉시 커밋**. `git checkout -- <file>` 로 파일 전체 원복 금지
- 커밋 전 `npx tsc --noEmit` 필수 (과거 import 누락으로 Vercel 빌드 실패 4회+)
- 푸시는 사용자 승인 후. 푸시하면 Vercel 프로젝트 4개(`jitda`, `-7o73`, `-1awx`, `-epl2`)가 모두 배포돼 `epl2` 반영까지 수 분 걸릴 수 있다
- SaaS 대시보드 경로를 추측으로 안내하지 말 것. 모르면 캡처 요청
- 검증은 불리한 조건에서 (만료·동시성·응답 유실·좁은 화면). 통과를 성급히 수정 효과로 돌리지 말 것
- 스킬 조합은 `CLAUDE.md` 규칙대로 (일반 코딩 ponytail + 완료 전 verification, 버그는 systematic-debugging 추가)

**검증 도구**
- `node .omo/auth_e2e.mjs [주소]` — 인증 19항목 (데모 계정, 서버 필요)
- `node .omo/flow_e2e.mjs [주소]` — 가입·로그인 이동·업로드·회차 편집·개수 표시·프로필 수정·작가 페이지 배치·비밀번호 변경 48항목. **시험용 DB 전용**(계정·작품을 만든다), 로컬 주소만 허용. 가짜 Storage 로 서버를 띄우는 법은 `.omo/fake_storage.mjs` 첫 줄
- `node .omo/video_e2e.mjs [주소]` — 영상 포스트 규칙·게시·재생, 포스트·회차·작품 삭제 42항목. flow_e2e 와 같은 조건 + ffmpeg. 서버는 3000번 포트여야 한다(다른 포트는 미들웨어가 HTTPS 로 보냄)
- 운영 빌드로 시험: `npm run build` 후 `NODE_ENV=production node node_modules/next/dist/bin/next start -p 3000`
- 토큰 만료 재현: `src/lib/auth/tokens.ts` 의 `ACCESS_TOKEN_TTL_SEC` 를 임시로 3초로 빌드 (끝나면 원복 확인)

---

## 8. 알아둘 함정

| 함정 | 내용 |
|---|---|
| **Supabase 일시정지** | 무료 프로젝트는 오래 안 쓰면 정지된다. 증상: health `db: down`, `tenant/user ... not found`, 프로젝트 호스트 DNS 조회 실패. 대시보드에서 복구 후 수 분 대기 |
| **DB 연결 1개** | `connection_limit=1`. 한 요청에서 쿼리를 `Promise.all` 로 여러 개 돌리면 줄 서고, 몰리면 10초 뒤 P2024 500 |
| **Vercel 함수 리전** | 기본 `iad1`(미국). DB 가 도쿄라 `vercel.json` 의 `hnd1` 유지 필수 |
| **Vercel body 한계** | 4.5MiB. 이미지는 반드시 서명 URL 로 브라우저가 직접 업로드 |
| **Prisma `$transaction`** | 기본 timeout 5초. 이미지 다수 처리 시 `{ timeout: 30_000 }` + `Promise.all` |
| **soft-delete + unique** | `(seriesId, order)` 유지 위해 자동 회차 번호는 soft-deleted 도 max 에 포함 |
| **API 응답 래핑** | 엔드포인트마다 다르다. `GET /series/{id}` 는 `{ series, viewer }`, 회차는 DTO 그대로. 클라에서 unwrap 확인 |
| **상태값 대소문자** | API DTO 는 소문자(`ongoing`), DB·서버 컴포넌트는 대문자(`ONGOING`) |
| **`.env` 의 `NODE_ENV`** | 셸로 `.env` 를 통째로 올린 채 `next build` 하면 `<Html> should not be imported` 로 실패 |
| **CSR 페이지 배포 확인** | HTML grep 무효. `/_next/static/chunks/app/*/page-*.js` 청크를 받아 grep |
| **`/studio` 미들웨어** | refresh 쿠키 **존재 여부**만 본다. 실제 권한은 API 가 검사 |
| **searchParams** | 값이 `string \| string[]`. 같은 키가 두 번 오면 배열 |
| **Prisma `contains`** | `%`·`_` 를 이스케이프하지 않는다 (`contains: '%'` 가 전부 매칭). 사용자 검색어는 `src/lib/like.ts` 의 `escapeLike()` 를 거칠 것 |

---

## 9. 새 세션 시작 프롬프트 예시

```
C:\Users\kor\jitda 프로젝트를 이어서 작업할게.
HANDOFF.md 읽고 현재 상태 파악해줘.
그다음 [작업하고 싶은 항목] 진행하자.
```
