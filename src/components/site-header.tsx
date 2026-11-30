import Link from 'next/link';

// 상단 IF 로고(메인으로) + 검색창. 메인·작품·검색·작가 페이지 공용.
export default function SiteHeader({ q }: { q?: string }) {
  return (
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
  );
}
