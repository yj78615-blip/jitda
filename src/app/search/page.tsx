import Link from 'next/link';
import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { withCovers } from '@/lib/covers';
import CoverImg from '@/components/cover-img';
import { GENRE_NAME_KO, gradientFor, fmt } from '@/lib/thumb';

const MAX_Q = 50;

function normalizeQ(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (v ?? '').trim().slice(0, MAX_Q);
}

async function loadSeries(q: string) {
  const rows = await db.series.findMany({
    where: {
      deletedAt: null,
      isAdult: false,
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ],
    },
    orderBy: [{ viewsTotal: 'desc' }, { id: 'desc' }],
    take: 20,
    include: {
      author: { select: { handle: true, displayName: true } },
      tags: { include: { tag: { select: { slug: true, isGenre: true } } } },
    },
  });
  return withCovers(rows);
}

async function loadAuthors(q: string) {
  return db.user.findMany({
    where: {
      status: 'ACTIVE',
      deletedAt: null,
      OR: [
        { displayName: { contains: q, mode: 'insensitive' } },
        { handle: { contains: q, mode: 'insensitive' } },
      ],
    },
    take: 10,
    select: { handle: true, displayName: true },
  });
}

type SeriesRow = Awaited<ReturnType<typeof loadSeries>>[number];
type AuthorRow = Awaited<ReturnType<typeof loadAuthors>>[number];

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}): Promise<Metadata> {
  const q = normalizeQ((await searchParams).q);
  return { title: q ? `검색: ${q} — IF` : '검색 — IF' };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const q = normalizeQ((await searchParams).q);

  // DB 연결이 1개라 순서대로 조회한다.
  const series: SeriesRow[] = q ? await loadSeries(q) : [];
  const authors: AuthorRow[] = q ? await loadAuthors(q) : [];

  return (
    <div className="app">
      <header className="site-header">
        <div className="container">
          <Link href="/" className="brand">
            <span className="brand-mark">IF</span>
          </Link>
          <form className="searchbox" action="/search" role="search">
            <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input type="search" name="q" defaultValue={q} placeholder="작품 · 작가 · 태그 검색" aria-label="검색" />
          </form>
        </div>
      </header>

      <main className="main">
        <div className="container">
          {!q ? (
            <div className="empty-state">검색어를 입력해주세요.</div>
          ) : series.length === 0 && authors.length === 0 ? (
            <div className="empty-state">&apos;{q}&apos;에 대한 결과가 없어요.</div>
          ) : (
            <>
              {series.length > 0 && (
                <section className="search-section">
                  <h2 className="search-section-title">작품 <span className="search-count">{series.length}</span></h2>
                  <div className="rank-grid">
                    {series.map((s) => <SeriesResultCard key={s.id} s={s} />)}
                  </div>
                </section>
              )}

              {authors.length > 0 && (
                <section className="search-section">
                  <h2 className="search-section-title">작가 <span className="search-count">{authors.length}</span></h2>
                  <div className="search-authors">
                    {authors.map((a) => <AuthorCard key={a.handle} a={a} />)}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          <div>© 2026 IF</div>
          <div className="footer-links">
            <Link href="/">홈</Link>
            <Link href="/search">검색</Link>
            <Link href="/studio">스튜디오</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SeriesResultCard({ s }: { s: SeriesRow }) {
  const genre = s.tags.find((t) => t.tag.isGenre)?.tag.slug;
  const [g1, g2] = gradientFor(genre, s.id);
  const genreName = genre ? GENRE_NAME_KO[genre] ?? genre : '기타';
  const badge = s.status === 'COMPLETED' ? <span className="badge badge-end">완결</span> : null;
  return (
    <Link className="rank-card" href={`/series/${s.id}`} style={{ ['--g1' as string]: g1, ['--g2' as string]: g2 } as React.CSSProperties}>
      <div className="thumb">
        <CoverImg url={s.cover?.url} />
        {badge}
        <span className="thumb-title">{s.title}</span>
      </div>
      <div className="rank-meta">
        <div className="rank-title">{s.title}</div>
        <div className="rank-author"><strong>{s.author.displayName}</strong> · {s.status === 'COMPLETED' ? '완결' : '연재중'}</div>
        <div className="rank-stats">
          <span className="rank-genre">{genreName}</span>
          <span>조회 {fmt(s.viewsTotal)}</span>
          <span>❤ {fmt(s.likesTotal)}</span>
        </div>
      </div>
    </Link>
  );
}

function AuthorCard({ a }: { a: AuthorRow }) {
  return (
    <Link className="search-author-card" href={`/@${a.handle}`}>
      <div className="search-author-avatar">{a.displayName[0]}</div>
      <div className="search-author-info">
        <div className="search-author-name">{a.displayName}</div>
        <div className="search-author-handle">@{a.handle}</div>
      </div>
    </Link>
  );
}
