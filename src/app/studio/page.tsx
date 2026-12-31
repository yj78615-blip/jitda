'use client';

import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from 'react';
import Link from 'next/link';
import { useAuth, authFetch, changePassword, type AuthUser } from '@/lib/auth-context';
import { uploadImage, pickImages, errorText, IMAGE_ACCEPT } from '@/lib/upload-image';
import { checkVideo, captureFrame } from '@/lib/video-file';
import { VIDEO_TYPE } from '@/lib/media';
import { PostThumb } from '@/components/post-media';
import type { PostDTO } from '@/lib/mappers';
import { GENRES } from '@/lib/genres';
import { useRouter } from 'next/navigation';
import CoverImg from '@/components/cover-img';

/* ---------- types ---------- */
interface SeriesItem {
  id: string; title: string; status: string; episode_count: number;
  description?: string | null; genres?: string[];
  cover_image?: { url: string } | null;
  stats: { views_total: number; likes_total: number; subscribers_only_count: number };
  updated_at: string; created_at: string;
}

const STATUS_KO: Record<string, string> = { ongoing: '연재중', hiatus: '휴재', completed: '완결' };

type Section = 'dashboard' | 'works' | 'upload' | 'payouts' | 'settings';
type WorksTab = 'series' | 'posts';

/* ---------- helpers ---------- */
// 목록 API 는 한 번에 일부만 준다. 내 작품·회차는 빠짐없이 보여야 하므로 끝까지 이어 받는다.
async function fetchAll<T>(url: string): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const res: Response = await fetch(cursor ? `${url}&cursor=${encodeURIComponent(cursor)}` : url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? '목록을 불러올 수 없습니다.');
    items.push(...(data.items ?? []));
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return items;
}

const fmtNum = (n: number): string => {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
};
const fmtKRW = (n: number): string => n.toLocaleString('ko-KR');

const relTime = (iso: string): string => {
  const min = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 60) return `${Math.floor(min)}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  if (min < 60 * 24 * 7) return `${Math.floor(min / 60 / 24)}일 전`;
  return `${Math.floor(min / 60 / 24 / 7)}주 전`;
};

const INITIALS = (name?: string | null): string =>
  (name || '?').charAt(0).toUpperCase();

const NAV_ITEMS: { key: Section; label: string; icon: string }[] = [
  { key: 'dashboard', label: '대시보드', icon: 'M3 3h7v9H3zm11 0h7v5h-7zm0 9h7v9h-7zM3 16h7v5H3z' },
  { key: 'works', label: '작품 관리', icon: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zm20 0h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z' },
  { key: 'upload', label: '업로드', icon: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m17-7-5-5-5 5m5-5v12' },
  { key: 'payouts', label: '정산', icon: 'M2 5h20v14H2zm0 5h20' },
  { key: 'settings', label: '설정', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6m-9-3h2m14 0h2M5.64 5.64l1.41 1.41m9.9 9.9 1.41 1.41M4.22 16.78l1.42-1.42m12.72-12.72 1.42 1.42' },
];

/* ================================================================
   Component
   ================================================================ */

export default function StudioPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [section, setSection] = useState<Section>('dashboard');
  const [uploadTo, setUploadTo] = useState(''); // '+ 새 회차' 를 누른 작품
  const [worksTab, setWorksTab] = useState<WorksTab>('series');
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSeries = useCallback(async (uid: string) => {
    try {
      setSeries(await fetchAll<SeriesItem>(`/api/v1/series?author_id=${uid}&limit=50`));
    } catch { /* empty fallback */ }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth?redirect=/studio'); return; }
    setLoading(true);
    fetchSeries(user.id).finally(() => setLoading(false));
  }, [user, authLoading, router, fetchSeries]);

  // ⚠️ all hooks must live ABOVE the conditional return (Rules of Hooks)
  const totalViews = series.reduce((s, i) => s + i.stats.views_total, 0);
  const totalLikes = series.reduce((s, i) => s + i.stats.likes_total, 0);
  const topSeries = useMemo(() =>
    [...series].sort((a, b) => b.stats.views_total - a.stats.views_total).slice(0, 5),
    [series]
  );

  if (authLoading) {
    return (
      <div className="studio-page">
        <div className="studio-loading"><span className="spinner" /></div>
      </div>
    );
  }

  return (
    <div className="studio-page">
      {/* Sidebar */}
      <aside className="studio-sidebar">
        <div className="studio-sidebar-head">
          <Link href="/" className="brand">
            <span className="brand-mark">IF</span>
          </Link>
        </div>
        <div className="studio-nav-section">Author</div>
        <nav className="studio-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              className={`studio-nav-item${section === item.key ? ' active' : ''}`}
              onClick={() => { setUploadTo(''); setSection(item.key); }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round">
                <path d={item.icon} />
              </svg>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="studio-sidebar-foot">
          <div className="studio-me-card">
            <div className="studio-me-avatar">{INITIALS(user?.display_name)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="studio-me-name">{user?.display_name || '—'}</div>
              <div className="studio-me-handle">@{user?.handle || '—'}</div>
            </div>
          </div>
          <Link href="/" className="studio-out-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            </svg>
            IF 사이트로
          </Link>
        </div>
      </aside>

      {/* Main */}
      <main className="studio-main">
        {section === 'dashboard' && (
          <DashboardSection
            series={series}
            totalViews={totalViews}
            totalLikes={totalLikes}
            topSeries={topSeries}
            loading={loading}
            onNav={setSection}
          />
        )}
        {section === 'works' && (
          <WorksSection
            userId={user?.id}
            series={series}
            tab={worksTab}
            onTabChange={setWorksTab}
            loading={loading}
            onNav={setSection}
            onNewEpisode={(id) => { setUploadTo(id); setSection('upload'); }}
            onRefresh={async () => { if (user) await fetchSeries(user.id); }}
          />
        )}
        {section === 'upload' && (
          <UploadSection
            key={uploadTo}
            initialSeriesId={uploadTo}
            series={series}
            onCreated={async () => {
              if (user) await fetchSeries(user.id);
              setWorksTab('series');
              setSection('works');
            }}
            onPosted={() => { setWorksTab('posts'); setSection('works'); }}
          />
        )}
        {section === 'payouts' && <PayoutsSection />}
        {section === 'settings' && <SettingsSection user={user} />}
      </main>
    </div>
  );
}

/* ================================================================
   Dashboard
   ================================================================ */

function DashboardSection({
  series, totalViews, totalLikes, topSeries, loading, onNav,
}: {
  series: SeriesItem[]; totalViews: number; totalLikes: number;
  topSeries: SeriesItem[]; loading: boolean; onNav: (s: Section) => void;
}) {
  return (
    <>
      <div className="studio-page-head">
        <div>
          <h1 className="studio-page-title">대시보드</h1>
          <div className="studio-page-sub">이번 달 활동을 한눈에</div>
        </div>
        <div className="studio-page-actions">
          <button className="btn btn-ghost" onClick={() => onNav('works')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg>
            작품 관리
          </button>
          <button className="btn studio-btn-accent" onClick={() => onNav('upload')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            새 회차 · 포스트
          </button>
        </div>
      </div>

      {loading ? (
        <div className="studio-loading"><span className="spinner" /></div>
      ) : (
        <>
          <div className="studio-kpi-grid">
            <div className="studio-kpi">
              <div className="studio-kpi-label">
                <span>총 조회수</span>
                <span className="studio-kpi-delta neutral">전체</span>
              </div>
              <div className="studio-kpi-value">{fmtNum(totalViews)}</div>
            </div>
            <div className="studio-kpi">
              <div className="studio-kpi-label"><span>작품 수</span></div>
              <div className="studio-kpi-value">{series.length}</div>
              <div className="studio-kpi-note">
                {series.filter((s) => s.status === 'ongoing').length}개 연재중
              </div>
            </div>
            <div className="studio-kpi">
              <div className="studio-kpi-label"><span>좋아요</span></div>
              <div className="studio-kpi-value">{fmtNum(totalLikes)}</div>
            </div>
            <div className="studio-kpi accent">
              <div className="studio-kpi-label"><span>예상 정산액</span></div>
              <div className="studio-kpi-value money">{series.length > 0 ? fmtKRW(totalViews) : '0'}</div>
              <div className="studio-kpi-note">준비 중 · 수익 모델 도입 예정</div>
            </div>
          </div>

          <div className="studio-col-2">
            <div className="studio-card">
              <div className="studio-card-head">
                <h2 className="studio-card-title">내 작품<span className="count">{series.length}</span></h2>
                <button className="studio-card-link" onClick={() => onNav('works')}>전체 보기 →</button>
              </div>
              {series.length === 0 ? (
                <div className="studio-empty">아직 작품이 없어요. 업로드에서 시작해보세요.</div>
              ) : (
                <div className="studio-top-list">
                  {series.slice(0, 5).map((s, i) => (
                    <div key={s.id} className="studio-top-item">
                      <div className="studio-top-rank">{i + 1}</div>
                      <div className="studio-top-thumb" />
                      <div className="studio-top-body">
                        <div className="studio-top-line1">{s.title}</div>
                        <div className="studio-top-line2">{fmtNum(s.stats.views_total)} 조회</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="studio-card">
              <div className="studio-card-head">
                <h2 className="studio-card-title">최근 활동</h2>
              </div>
              {series.length === 0 ? (
                <div className="studio-empty">활동 내역이 없어요.</div>
              ) : (
                <div className="studio-tip-list">
                  {topSeries.slice(0, 4).map((s) => (
                    <div key={s.id} className="studio-tip-item">
                      <div className="studio-tip-avatar">{INITIALS(s.title)}</div>
                      <div className="studio-tip-body">
                        <div className="studio-tip-hd">
                          <span className="studio-tip-name">{s.title}</span>
                          <span className="studio-tip-time">{relTime(s.updated_at)}</span>
                        </div>
                        <div className="studio-tip-msg">
                          {STATUS_KO[s.status] ?? s.status} · {s.episode_count}화
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ================================================================
   Works
   ================================================================ */

function WorksSection({
  userId, series, tab, onTabChange, loading, onNav, onNewEpisode, onRefresh,
}: {
  series: SeriesItem[]; tab: WorksTab; onTabChange: (t: WorksTab) => void;
  loading: boolean; onNav: (s: Section) => void;
  userId?: string;
  onNewEpisode: (seriesId: string) => void;
  onRefresh: () => Promise<void> | void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteSeries = async (id: string, title: string) => {
    if (!confirm(`"${title}" 작품 전체를 삭제하시겠어요? 회차와 이미지 파일도 함께 지워지고 되돌릴 수 없습니다.`)) return;
    setDeletingId(id); setDeleteError(null);
    try {
      const res = await authFetch(`/api/v1/series/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok && res.status !== 204) {
        const err = await res.json().catch(() => ({}));
        setDeleteError(err?.error?.message ?? '삭제 실패');
        return;
      }
      if (expandedId === id) setExpandedId(null);
      await onRefresh();
    } catch {
      setDeleteError('네트워크 오류');
    } finally {
      setDeletingId(null);
    }
  };
  return (
    <>
      <div className="studio-page-head">
        <div>
          <h1 className="studio-page-title">작품 관리</h1>
          <div className="studio-page-sub">
            시리즈 {series.length}개{/* · 포스트 0개 */}
          </div>
        </div>
        <div className="studio-page-actions">
          <button className="btn studio-btn-accent" onClick={() => onNav('upload')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            새로 만들기
          </button>
        </div>
      </div>

      <div className="studio-works-tabs">
        <button
          className={`studio-works-tab${tab === 'series' ? ' active' : ''}`}
          onClick={() => onTabChange('series')}
        >
          시리즈
        </button>
        <button
          className={`studio-works-tab${tab === 'posts' ? ' active' : ''}`}
          onClick={() => onTabChange('posts')}
        >
          개별 포스트
        </button>
      </div>

      {deleteError && (
        <div style={{
          padding: '10px 12px', marginBottom: 12, fontSize: 13, borderRadius: 8,
          background: 'color-mix(in oklab, var(--danger) 12%, transparent)',
          color: 'var(--danger)',
        }}>
          {deleteError}
        </div>
      )}

      {loading ? (
        <div className="studio-loading"><span className="spinner" /></div>
      ) : tab === 'series' ? (
        series.length === 0 ? (
          <div className="studio-empty">아직 시리즈가 없어요. 업로드에서 시작해보세요.</div>
        ) : (
          <div className="studio-table-wrap">
            <table className="studio-table">
              <thead>
                <tr>
                  <th>작품</th>
                  <th>상태</th>
                  <th className="num">회차</th>
                  <th className="num">총 조회수</th>
                  <th className="num">좋아요</th>
                  <th>업데이트</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {series.map((s) => (
                  <Fragment key={s.id}>
                    <tr>
                      <td>
                        <div className="studio-table-title-cell">
                          <div className="studio-table-thumb"><CoverImg url={s.cover_image?.url} /></div>
                          <div>
                            <Link href={`/series/${s.id}`} className="studio-table-title">{s.title}</Link>
                            <div className="studio-table-sub">{s.genres?.[0] || '기타'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`studio-status-pill ${s.status === 'completed' ? 'completed' : 'ongoing'}`}>
                          {STATUS_KO[s.status] ?? s.status}
                        </span>
                      </td>
                      <td className="num">{s.episode_count}</td>
                      <td className="num">{fmtNum(s.stats.views_total)}</td>
                      <td className="num">{fmtNum(s.stats.likes_total)}</td>
                      <td>{relTime(s.updated_at)}</td>
                      <td>
                        <div className="studio-row-actions">
                          <button
                            className="studio-row-btn"
                            onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
                          >
                            {expandedId === s.id ? '회차 접기' : '회차 관리'}
                          </button>
                          <button
                            className="studio-row-btn"
                            aria-expanded={editingId === s.id}
                            onClick={() => setEditingId(editingId === s.id ? null : s.id)}
                          >
                            {editingId === s.id ? '편집 접기' : '정보 편집'}
                          </button>
                          <button className="studio-row-btn" onClick={() => onNewEpisode(s.id)}>+ 새 회차</button>
                          <button
                            className="studio-row-btn"
                            onClick={() => deleteSeries(s.id, s.title)}
                            disabled={deletingId === s.id}
                            style={{ color: 'var(--danger)' }}
                          >
                            {deletingId === s.id ? '삭제 중...' : '작품 삭제'}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {editingId === s.id && (
                      <tr>
                        <td colSpan={7} style={{ whiteSpace: 'normal' }}>
                          {/* 표가 가로로 스크롤돼도 폼은 화면에 붙어 있게 */}
                          <div style={{ position: 'sticky', left: 18, width: 'min(640px, calc(100vw - 40px))' }}>
                            <SeriesForm initial={s} onSaved={onRefresh} />
                          </div>
                        </td>
                      </tr>
                    )}
                    {expandedId === s.id && (
                      <tr>
                        <td colSpan={7} style={{ padding: 0 }}>
                          <EpisodeManagePanel seriesId={s.id} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <PostsPanel userId={userId} />
      )}
    </>
  );
}

/* ---------- 개별 포스트 목록 (영상) ---------- */
function PostsPanel({ userId }: { userId?: string }) {
  const [posts, setPosts] = useState<PostDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try { setPosts(await fetchAll<PostDTO>(`/api/v1/posts?author_id=${userId}&limit=50`)); }
    catch (err) { setError(errorText(err)); }
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  const remove = async (p: PostDTO) => {
    if (!confirm(`"${p.title}" 포스트를 삭제하시겠어요? 올린 파일도 함께 지워지고 되돌릴 수 없습니다.`)) return;
    setDeletingId(p.id); setError(null);
    try {
      const res = await authFetch(`/api/v1/posts/${p.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? '삭제 실패');
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeletingId(null);
    }
  };

  if (error && !posts) return <FormMsg tone="danger">{error}</FormMsg>;
  if (!posts) return <div className="studio-loading"><span className="spinner" /></div>;
  if (posts.length === 0) return <div className="studio-empty">아직 포스트가 없어요. 업로드에서 영상을 올려보세요.</div>;
  return (
    <>
      {error && <FormMsg tone="danger">{error}</FormMsg>}
      <div className="studio-table-wrap">
        <table className="studio-table">
          <thead><tr><th>포스트</th><th className="num">조회수</th><th>게시</th><th /></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="studio-table-title-cell">
                    <div className="studio-table-thumb"><PostThumb images={p.images} /></div>
                    <Link href={`/posts/${p.id}`} className="studio-table-title">{p.title}</Link>
                  </div>
                </td>
                <td className="num">{fmtNum(p.stats.views)}</td>
                <td>{relTime(p.published_at ?? p.created_at)}</td>
                <td>
                  <div className="studio-row-actions">
                    <button className="studio-row-btn" disabled={deletingId === p.id} onClick={() => remove(p)}>
                      {deletingId === p.id ? '삭제 중...' : '삭제'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ================================================================
   회차 관리 패널 (Works 확장 행)
   ================================================================ */

interface EpisodeItem {
  id: string;
  title: string;
  order: number;
  published_at: string | null;
  stats: { views: number; likes: number };
}

function EpisodeManagePanel({ seriesId }: { seriesId: string }) {
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchEps = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      setEpisodes(await fetchAll<EpisodeItem>(`/api/v1/series/${seriesId}/episodes?sort=order_asc&limit=100`));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [seriesId]);

  useEffect(() => { fetchEps(); }, [fetchEps]);

  const deleteEpisode = async (id: string, title: string) => {
    if (!confirm(`"${title}" 회차를 삭제하시겠어요? 이미지 파일도 함께 지워지고 되돌릴 수 없습니다.`)) return;
    setDeletingId(id);
    try {
      const res = await authFetch(`/api/v1/episodes/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok && res.status !== 204) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error?.message ?? '삭제 실패');
        return;
      }
      await fetchEps();
    } catch {
      setError('네트워크 오류');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) return <div style={{ padding: 20, textAlign: 'center' }}><span className="spinner" /></div>;
  if (error) return <div style={{ padding: 16, color: 'var(--danger)', fontSize: 13 }}>{error}</div>;
  if (episodes.length === 0) {
    return (
      <div style={{ padding: 20, color: 'var(--muted)', fontSize: 13, textAlign: 'center' }}>
        아직 회차가 없어요. "+ 새 회차" 로 첫 회차를 만드세요.
      </div>
    );
  }

  return (
    <div style={{ padding: '12px 20px', background: 'color-mix(in oklab, var(--paper) 40%, transparent)' }}>
      <div style={{ display: 'grid', gap: 4 }}>
        {episodes.map((ep) => (
          <div
            key={ep.id}
            style={{
              display: 'grid',
              gridTemplateColumns: '56px 1fr auto auto auto auto',
              gap: 12,
              alignItems: 'center',
              padding: '8px 12px',
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 6,
              fontSize: 13,
            }}
          >
            <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{ep.order}화</span>
            <Link href={`/episodes/${ep.id}`} style={{
              color: 'var(--ink)', textDecoration: 'none',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {ep.title}
            </Link>
            <span style={{ color: 'var(--muted)', fontSize: 12 }}>조회 {fmtNum(ep.stats.views)}</span>
            <span style={{ color: 'var(--muted)', fontSize: 12 }}>{ep.published_at ? relTime(ep.published_at) : '미공개'}</span>
            <Link
              href={`/studio/episodes/${ep.id}/edit`}
              style={{
                padding: '4px 10px', fontSize: 12,
                border: '1px solid var(--line)', borderRadius: 4,
                background: 'transparent', color: 'var(--ink)',
                textDecoration: 'none',
              }}
            >
              편집
            </Link>
            <button
              onClick={() => deleteEpisode(ep.id, ep.title)}
              disabled={deletingId === ep.id}
              style={{
                padding: '4px 10px', fontSize: 12,
                border: '1px solid var(--line)', borderRadius: 4,
                background: 'transparent', color: 'var(--danger)',
                cursor: deletingId === ep.id ? 'wait' : 'pointer',
              }}
            >
              {deletingId === ep.id ? '삭제 중...' : '삭제'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================================================
   Upload
   ================================================================ */

function UploadSection({
  onCreated, onPosted, series, initialSeriesId,
}: {
  initialSeriesId: string;
  onPosted: () => void;
  onCreated: () => Promise<void> | void;
  series: SeriesItem[];
}) {
  return (
    <>
      <div className="studio-page-head">
        <div>
          <h1 className="studio-page-title">업로드</h1>
          <div className="studio-page-sub">새 시리즈를 만들거나 회차, 영상을 게시하세요</div>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 24 }}>
        <SeriesForm onSaved={onCreated} />
        <NewEpisodeForm series={series} initialSeriesId={initialSeriesId} onCreated={onCreated} />
        <NewVideoForm onPosted={onPosted} />
      </div>
    </>
  );
}

/* ---------- 시리즈 폼 (initial 이 있으면 편집) ---------- */
function SeriesForm({ initial, onSaved }: { initial?: SeriesItem; onSaved: () => Promise<void> | void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [genres, setGenres] = useState<string[]>(initial?.genres ?? []);
  const [status, setStatus] = useState(initial?.status ?? 'ongoing');
  const fid = initial?.id ?? 'new';
  // id: 업로드가 끝났으면 저장을 재시도해도 다시 올리지 않는다
  const [cover, setCover] = useState<{ file: File; preview: string; id?: string } | null>(null);
  const preview = cover?.preview;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const toggleGenre = (g: string) => {
    setGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : prev.length >= 3 ? prev : [...prev, g]
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setOk(false);
    if (!title.trim()) { setError('제목을 입력해주세요.'); return; }
    if (genres.length === 0) { setError('장르를 1개 이상 선택해주세요.'); return; }

    setSubmitting(true);
    try {
      let coverId = cover?.id;
      if (cover && !coverId) {
        coverId = await uploadImage(cover.file, 'series_cover');
        setCover({ ...cover, id: coverId });
      }
      const res = await authFetch(initial ? `/api/v1/series/${initial.id}` : '/api/v1/series', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          // 편집에서는 빈 문자열을 보내야 소개가 지워진다
          description: initial ? description.trim() : description.trim() || undefined,
          genres,
          ...(initial ? { status } : {}),
          ...(coverId ? { cover_image_id: coverId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data?.error?.message || (initial ? '저장에 실패했습니다.' : '시리즈 생성에 실패했습니다.')); return; }
      setOk(true);
      if (!initial) { setTitle(''); setDescription(''); setGenres([]); }
      await onSaved();
      setCover(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="studio-card" style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>{initial ? '작품 정보 편집' : '새 시리즈 만들기'}</h3>

      <div>
        <label htmlFor={`s-title-${fid}`} className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          제목 <span style={{ color: 'var(--accent)' }}>*</span>
        </label>
        <input id={`s-title-${fid}`} type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          maxLength={100} required placeholder="예: 달빛 아래 우리" style={INPUT_STYLE} />
      </div>

      <div>
        <label htmlFor={`s-desc-${fid}`} className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>소개</label>
        <textarea id={`s-desc-${fid}`} value={description} onChange={(e) => setDescription(e.target.value)}
          maxLength={2000} rows={4} placeholder="작품 소개를 짧게 적어주세요."
          style={{ ...INPUT_STYLE, resize: 'vertical', fontFamily: 'inherit' }} />
      </div>

      <div>
        <label className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          장르 <span style={{ color: 'var(--accent)' }}>*</span>{' '}
          <span style={{ color: 'var(--muted)', fontSize: 11 }}>(최대 3개)</span>
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {GENRES.map((g) => {
            const active = genres.includes(g.slug);
            return (
              <button type="button" key={g.slug} aria-pressed={active} onClick={() => toggleGenre(g.slug)} style={PILL_STYLE(active)}>
                {g.nameKo}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label htmlFor={`s-cover-${fid}`} className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          커버 <span style={{ color: 'var(--muted)', fontSize: 11 }}>(3:4 권장, 20MB 이하)</span>
        </label>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {(preview ?? initial?.cover_image?.url) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview ?? initial?.cover_image?.url} alt="커버 미리보기"
              style={{ width: 72, height: 96, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
          )}
          <input key={preview ?? 'empty'} id={`s-cover-${fid}`} type="file" accept={IMAGE_ACCEPT}
            disabled={submitting} style={{ minWidth: 0, fontSize: 12 }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setCover({ file, preview: URL.createObjectURL(file) });
            }} />
        </div>
        {cover && (
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, overflowWrap: 'anywhere' }}>
            선택: {cover.file.name} (저장하면 적용됩니다)
          </div>
        )}
      </div>

      {initial && (
        <div>
          <label htmlFor={`s-status-${fid}`} className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>연재 상태</label>
          <select id={`s-status-${fid}`} value={status} onChange={(e) => setStatus(e.target.value)} style={INPUT_STYLE}>
            {Object.entries(STATUS_KO).map(([v, ko]) => <option key={v} value={v}>{ko}</option>)}
          </select>
        </div>
      )}

      {error && <FormMsg tone="danger">{error}</FormMsg>}
      {ok && !error && <FormMsg tone="success">{initial ? '저장했습니다.' : '시리즈를 만들었습니다.'}</FormMsg>}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn studio-btn-accent" disabled={submitting}>
          {initial ? (submitting ? '저장 중...' : '저장') : submitting ? '만드는 중...' : '시리즈 만들기'}
        </button>
      </div>
    </form>
  );
}

/* ---------- 새 회차 폼 (이미지 업로드) ---------- */
interface StagedFile { key: string; file: File; preview: string }

function NewEpisodeForm({
  series, initialSeriesId, onCreated,
}: {
  initialSeriesId: string;
  series: SeriesItem[];
  onCreated: () => Promise<void> | void;
}) {
  const [seriesId, setSeriesId] = useState(initialSeriesId);
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<StagedFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!seriesId && series.length > 0) setSeriesId(series[0]!.id);
  }, [series, seriesId]);

  // 언마운트 시 preview URL 정리
  useEffect(() => {
    return () => { files.forEach((f) => URL.revokeObjectURL(f.preview)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPickFiles = (input: FileList | null) => {
    if (!input) return;
    const { files: ok, error: skipped } = pickImages(input, files.length);
    setError(skipped);
    const picked = ok.map<StagedFile>((f) => ({
      key: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`,
      file: f,
      preview: URL.createObjectURL(f),
    }));
    setFiles((prev) => [...prev, ...picked]);
  };

  const moveFile = (i: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  };

  const removeFile = (i: number) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[i]!.preview);
      return prev.filter((_, idx) => idx !== i);
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setOk(false);
    if (!seriesId) { setError('시리즈를 선택해주세요.'); return; }
    if (!title.trim()) { setError('회차 제목을 입력해주세요.'); return; }
    if (files.length === 0) { setError('이미지를 최소 1장 이상 선택해주세요.'); return; }

    setSubmitting(true);
    setProgress(`0/${files.length} 업로드 준비 중...`);
    try {
      const imageIds: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i]!.file;
        setProgress(`${i + 1}/${files.length} 업로드 중 (${f.name})...`);

        imageIds.push(await uploadImage(f, 'episode_page'));
      }
      setProgress(`${files.length}/${files.length} 회차 생성 중...`);
      const res = await authFetch(`/api/v1/series/${seriesId}/episodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), image_ids: imageIds }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || '회차 생성에 실패했습니다.');
      }
      setOk(true);
      files.forEach((f) => URL.revokeObjectURL(f.preview));
      setFiles([]); setTitle('');
      await onCreated();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
      setProgress('');
    }
  };

  if (series.length === 0) {
    return (
      <div className="studio-card" style={{ maxWidth: 640, padding: 20 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>새 회차 게시</h3>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
          시리즈를 먼저 만든 뒤 회차를 추가할 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="studio-card" style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>새 회차 게시</h3>

      {/* 올리는 동안 고친 내용은 반영되지 않으므로 잠근다 */}
      <fieldset disabled={submitting} style={{ display: 'contents' }}>
      <div>
        <label htmlFor="e-series" className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          시리즈 <span style={{ color: 'var(--accent)' }}>*</span>
        </label>
        <select id="e-series" value={seriesId} onChange={(e) => setSeriesId(e.target.value)} style={INPUT_STYLE}>
          {series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor="e-title" className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          회차 제목 <span style={{ color: 'var(--accent)' }}>*</span>
        </label>
        <input id="e-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          maxLength={100} required placeholder="예: 1화 — 시작" style={INPUT_STYLE} />
      </div>

      <div>
        <label className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>
          이미지 <span style={{ color: 'var(--accent)' }}>*</span>{' '}
          <span style={{ color: 'var(--muted)', fontSize: 11 }}>(최대 50장 · 장당 20MB · jpg/png/webp/gif)</span>
        </label>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple
          onChange={(e) => { onPickFiles(e.target.files); e.target.value = ''; }}
          style={{ fontSize: 13 }} />
      </div>

      {files.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
          {files.map((f, i) => (
            <div key={f.key} style={{
              position: 'relative', border: '1px solid var(--line)', borderRadius: 8,
              overflow: 'hidden', aspectRatio: '3/4', background: 'var(--surface-alt, #f8f7f4)',
            }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.preview} alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <div style={{
                position: 'absolute', top: 4, left: 4, background: 'rgba(0,0,0,0.6)',
                color: '#fff', fontSize: 11, padding: '2px 6px', borderRadius: 4,
              }}>{i + 1}</div>
              <div style={{
                position: 'absolute', bottom: 0, left: 0, right: 0,
                display: 'flex', gap: 2, padding: 2, background: 'rgba(0,0,0,0.55)',
              }}>
                <button type="button" onClick={() => moveFile(i, -1)} disabled={i === 0}
                  style={MINI_BTN_STYLE} title="위로">↑</button>
                <button type="button" onClick={() => moveFile(i, 1)} disabled={i === files.length - 1}
                  style={MINI_BTN_STYLE} title="아래로">↓</button>
                <button type="button" onClick={() => removeFile(i)}
                  style={{ ...MINI_BTN_STYLE, marginLeft: 'auto' }} title="삭제">✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
      </fieldset>

      {error && <FormMsg tone="danger">{error}</FormMsg>}
      {ok && !error && <FormMsg tone="success">회차를 게시했습니다.</FormMsg>}
      {progress && !error && !ok && <FormMsg tone="neutral">{progress}</FormMsg>}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn studio-btn-accent" disabled={submitting || files.length === 0}>
          {submitting ? '게시 중...' : '회차 게시하기'}
        </button>
      </div>
    </form>
  );
}

/* ---------- 영상 게시 폼 (포스트 하나 = 영상 하나) ---------- */
function NewVideoForm({ onPosted }: { onPosted: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('');
  const [video, setVideo] = useState<{ file: File; preview: string } | null>(null);
  const [ready, setReady] = useState(false); // 첫 장면이 보여야 썸네일을 만들 수 있다
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  const submitting = progress !== '';

  const preview = video?.preview;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const onPick = async (file?: File) => {
    if (!file) return;
    const invalid = await checkVideo(file);
    setError(invalid);
    if (invalid) return;
    setReady(false);
    setVideo({ file, preview: URL.createObjectURL(file) });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const el = player.current;
    if (!video || !el || !ready) return;
    setError(null);
    setProgress('썸네일 만드는 중...');
    try {
      el.pause();
      const thumb = await captureFrame(el);
      const size = { width: el.videoWidth, height: el.videoHeight };
      const videoId = await uploadImage(video.file, 'post_video', {
        ...size, onProgress: (n) => setProgress(`영상 업로드 중 ${n}%`),
      });
      setProgress('마무리하는 중...');
      const thumbId = await uploadImage(thumb, 'post_page');
      const res = await authFetch('/api/v1/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          genres: genre ? [genre] : [],
          image_ids: [videoId, thumbId],
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? '게시하지 못했습니다.');
      onPosted();
    } catch (err) {
      setError(errorText(err));
      setProgress('');
    }
  };

  const label = { marginBottom: 6, display: 'block' };
  return (
    <form onSubmit={submit} className="studio-card" style={{ display: 'grid', gap: 20, maxWidth: 640 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>새 영상 게시</h3>
      <fieldset disabled={submitting} style={{ display: 'contents' }}>
        <div>
          <label htmlFor="v-title" className="studio-kpi-label" style={label}>
            영상 제목 <span style={{ color: 'var(--accent)' }}>*</span>
          </label>
          <input id="v-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)}
            maxLength={100} required style={INPUT_STYLE} />
        </div>
        <div>
          <label htmlFor="v-desc" className="studio-kpi-label" style={label}>설명</label>
          <textarea id="v-desc" value={description} onChange={(e) => setDescription(e.target.value)}
            maxLength={1000} rows={3} style={INPUT_STYLE} />
        </div>
        <div>
          <label htmlFor="v-genre" className="studio-kpi-label" style={label}>장르</label>
          <select id="v-genre" value={genre} onChange={(e) => setGenre(e.target.value)} style={INPUT_STYLE}>
            <option value="">선택 안 함</option>
            {GENRES.map((g) => <option key={g.slug} value={g.slug}>{g.nameKo}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="v-file" className="studio-kpi-label" style={label}>
            영상 <span style={{ color: 'var(--accent)' }}>*</span>{' '}
            <span style={{ color: 'var(--muted)', fontSize: 11 }}>(MP4 · H.264 · 50MB 이하)</span>
          </label>
          <input id="v-file" type="file" accept={VIDEO_TYPE} style={{ fontSize: 13, maxWidth: '100%' }}
            onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </fieldset>
      {video && (
        <div>
          <video ref={player} src={video.preview} controls={!submitting} muted playsInline preload="auto"
            className="studio-video-preview"
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = Math.min(1, e.currentTarget.duration / 2); }}
            onSeeked={() => setReady(true)}
            onError={() => { setVideo(null); setError(`${video.file.name}: 재생할 수 없는 영상입니다. H.264(MP4)로 다시 내보내 주세요.`); }} />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, overflowWrap: 'anywhere' }}>
            {video.file.name} · 지금 멈춰 있는 장면이 썸네일이 됩니다.
          </div>
        </div>
      )}

      {error && <FormMsg tone="danger">{error}</FormMsg>}
      {progress && <FormMsg tone="neutral">{progress}</FormMsg>}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn studio-btn-accent" disabled={submitting || !ready || !video}>
          {submitting ? '게시 중...' : '영상 게시하기'}
        </button>
      </div>
    </form>
  );
}

/* ---------- 공용 스타일·컴포넌트 ---------- */
const INPUT_STYLE: React.CSSProperties = {
  width: '100%', padding: '10px 12px', fontSize: 14,
  border: '1px solid var(--line)', borderRadius: 8,
  background: 'var(--surface)', color: 'var(--ink)',
};

const PILL_STYLE = (active: boolean): React.CSSProperties => ({
  padding: '6px 14px', fontSize: 13, borderRadius: 999,
  border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
  background: active ? 'var(--accent)' : 'var(--surface)',
  color: active ? '#fff' : 'var(--ink)',
  cursor: 'pointer', fontWeight: active ? 600 : 400,
});

const MINI_BTN_STYLE: React.CSSProperties = {
  padding: '4px 8px', fontSize: 12, color: '#fff',
  background: 'transparent', border: 'none', cursor: 'pointer',
};

function FormMsg({ tone, children }: { tone: 'danger' | 'success' | 'neutral'; children: React.ReactNode }) {
  const bg = tone === 'danger'
    ? 'color-mix(in oklab, var(--danger) 12%, transparent)'
    : tone === 'success'
    ? 'color-mix(in oklab, var(--success) 12%, transparent)'
    : 'color-mix(in oklab, var(--muted) 12%, transparent)';
  const fg = tone === 'danger' ? 'var(--danger)' : tone === 'success' ? 'var(--success)' : 'var(--ink)';
  return (
    <div style={{ padding: '10px 12px', fontSize: 13, borderRadius: 8, background: bg, color: fg, whiteSpace: 'pre-line' }}>
      {children}
    </div>
  );
}

/* ================================================================
   Payouts
   ================================================================ */

function PayoutsSection() {
  return (
    <>
      <div className="studio-page-head">
        <div>
          <h1 className="studio-page-title">정산</h1>
          <div className="studio-page-sub">수익 현황 및 정산 내역</div>
        </div>
      </div>
      <div className="studio-card" style={{ padding: '60px 24px', textAlign: 'center' }}>
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--muted)"
          strokeWidth="1.5" style={{ margin: '0 auto 12px', display: 'block' }}>
          <rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" />
        </svg>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>정산 기능 준비 중</h3>
        <p style={{ color: 'var(--muted)', fontSize: 13, maxWidth: 360, margin: '0 auto' }}>
          수익 모델 도입 후 정산 내역을 확인할 수 있습니다.
        </p>
      </div>
    </>
  );
}

/* ================================================================
   Settings
   ================================================================ */

function ProfileForm({ user }: { user: AuthUser }) {
  const { updateProfile } = useAuth();
  const [name, setName] = useState(user.display_name);
  const [bio, setBio] = useState(user.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setMsg(null);
    try {
      await updateProfile({ display_name: name, bio });
      setMsg({ tone: 'success', text: '프로필을 저장했습니다.' });
    } catch (err) {
      setMsg({ tone: 'danger', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  };

  const label = { marginBottom: 6, display: 'block' };
  return (
    <form onSubmit={submit} className="studio-card" style={{ marginBottom: 16, display: 'grid', gap: 14 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>프로필</h3>
      <div>
        <label htmlFor="p-name" className="studio-kpi-label" style={label}>표시 이름</label>
        <input id="p-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={30}
          autoComplete="nickname" disabled={saving} style={INPUT_STYLE} />
      </div>
      <div>
        <label htmlFor="p-bio" className="studio-kpi-label" style={label}>소개글 ({bio.length}/500)</label>
        <textarea id="p-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} rows={4}
          disabled={saving} placeholder="작가 페이지에 보이는 소개예요."
          style={{ ...INPUT_STYLE, resize: 'vertical', fontFamily: 'inherit' }} />
      </div>
      <div>
        <div className="studio-kpi-label" style={label}>핸들</div>
        <div className="studio-table-title">@{user.handle}</div>
      </div>
      {msg && <FormMsg tone={msg.tone}>{msg.text}</FormMsg>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
        <Link href={`/profile?handle=${user.handle}`} className="btn btn-ghost">작가 페이지 보기</Link>
        <button type="submit" className="btn studio-btn-accent" disabled={saving}>{saving ? '저장 중...' : '프로필 저장'}</button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ current: '', next: '', again: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.next !== form.again) { setMsg({ tone: 'danger', text: '새 비밀번호가 서로 다릅니다.' }); return; }
    setSaving(true); setMsg(null);
    try {
      await changePassword(form.current, form.next);
      setForm({ current: '', next: '', again: '' });
      setMsg({ tone: 'success', text: '비밀번호를 바꿨습니다. 다른 기기에서는 모두 로그아웃됩니다.' });
    } catch (err) {
      setMsg({ tone: 'danger', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof typeof form, label: string, autoComplete: string) => (
    <div>
      <label htmlFor={`pw-${key}`} className="studio-kpi-label" style={{ marginBottom: 6, display: 'block' }}>{label}</label>
      <input id={`pw-${key}`} type="password" autoComplete={autoComplete} required maxLength={128} disabled={saving}
        value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} style={INPUT_STYLE} />
    </div>
  );
  return (
    <form onSubmit={submit} className="studio-card" style={{ marginBottom: 16, display: 'grid', gap: 14 }}>
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>비밀번호 변경</h3>
      {field('current', '현재 비밀번호', 'current-password')}
      {field('next', '새 비밀번호 (10자 이상)', 'new-password')}
      {field('again', '새 비밀번호 확인', 'new-password')}
      {msg && <FormMsg tone={msg.tone}>{msg.text}</FormMsg>}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn studio-btn-accent" disabled={saving}>{saving ? '바꾸는 중...' : '비밀번호 바꾸기'}</button>
      </div>
    </form>
  );
}

function SettingsSection({ user }: { user: AuthUser | null }) {
  return (
    <>
      <div className="studio-page-head">
        <div>
          <h1 className="studio-page-title">설정</h1>
          <div className="studio-page-sub">프로필 및 작가 계정 설정</div>
        </div>
      </div>

      {user && <ProfileForm key={user.id} user={user} />}

      <PasswordForm />

      <div className="studio-card" style={{ padding: '60px 24px', textAlign: 'center' }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
          추가 설정은 준비 중입니다
        </h3>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          알림 · 정산 계좌 · 작가 프로필 설정이 곧 추가됩니다.
        </p>
      </div>
    </>
  );
}