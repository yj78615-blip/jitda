'use client';

import { useRef } from 'react';
import CoverImg from '@/components/cover-img';
import { VIDEO_TYPE } from '@/lib/media';

type Media = { url: string | null; content_type: string | null };

/** 포스트 썸네일. 영상이면 재생 표시를 얹는다. */
export function PostThumb({ images }: { images: Media[] }) {
  return (
    <>
      <CoverImg url={images.find((i) => i.content_type !== VIDEO_TYPE)?.url} />
      {images.some((i) => i.content_type === VIDEO_TYPE) && (
        <span className="play-mark" role="img" aria-label="영상">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </span>
      )}
    </>
  );
}

/** 누를 때만 내려받는 플레이어. 다운로드 단추는 숨기지만 저장을 완전히 막지는 못한다. */
export function PostVideo({ postId, url, poster, width, height }: {
  postId: string; url: string; poster?: string | null; width: number | null; height: number | null;
}) {
  const counted = useRef(false);
  return (
    <video
      className="post-video" src={url} poster={poster ?? undefined}
      style={width && height ? { aspectRatio: `${width} / ${height}`, width: `min(100%, calc(80vh * ${width / height}))` } : undefined}
      controls controlsList="nodownload" playsInline preload="none"
      onContextMenu={(e) => e.preventDefault()}
      onPlay={() => {
        if (counted.current) return;
        counted.current = true;
        fetch(`/api/v1/posts/${postId}/view`, { method: 'POST' }).catch(() => {});
      }}
    />
  );
}
