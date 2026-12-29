import Link from 'next/link';
import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/site-header';
import { PostVideo } from '@/components/post-media';
import { db } from '@/lib/db';
import { splitMedia } from '@/lib/media';

const loadPost = cache((id: string) => db.post.findFirst({
  where: { id, deletedAt: null, isAdult: false, publishedAt: { not: null, lte: new Date() } },
  include: {
    author: { select: { handle: true, displayName: true } },
    tags: { include: { tag: { select: { slug: true, nameKo: true } } } },
    images: {
      where: { status: 'READY' }, orderBy: { order: 'asc' },
      select: { id: true, url: true, width: true, height: true, contentType: true },
    },
  },
}));

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await loadPost((await params).id);
  return post ? { title: `${post.title} — IF`, description: post.description ?? undefined } : {};
}

export default async function PostPage({ params }: Props) {
  const post = await loadPost((await params).id);
  if (!post) notFound();
  const { video, images } = splitMedia(post.images);

  return (
    <div className="app">
      <SiteHeader />
      <main className="main">
        <article className="container post-view">
          {/* 서버 화면은 로그인 상태를 몰라, 구독자 전용은 파일 주소를 내보내지 않는다 */}
          {post.isSubscriberOnly ? (
            <div className="empty-state">구독자 전용 포스트입니다.</div>
          ) : video?.url ? (
            <PostVideo postId={post.id} url={video.url} poster={images[0]?.url}
              width={video.width} height={video.height} />
          ) : (
            images.map((img) => img.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={img.id} src={img.url} alt="" className="post-view-img" />
            ))
          )}
          <h1 className="post-view-title">{post.title}</h1>
          <Link href={`/@${post.author.handle}`} className="series-author">
            <div className="series-author-avatar">{post.author.displayName[0]}</div>
            <span>{post.author.displayName}</span>
          </Link>
          {post.description && <p className="post-view-desc">{post.description}</p>}
          {post.tags.length > 0 && (
            <div className="series-tags">
              {post.tags.map((t) => <span key={t.tag.slug} className="series-tag">{t.tag.nameKo}</span>)}
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
