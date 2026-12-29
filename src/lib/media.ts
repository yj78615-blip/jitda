// 업로드 형식·크기 규칙. 클라이언트와 서버가 같이 쓴다.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export const VIDEO_TYPE = 'video/mp4';
export const MEDIA_TYPES = [...IMAGE_TYPES, VIDEO_TYPE] as const;

export const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
export const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // Supabase 무료 요금제의 파일당 한도

export const maxSizeFor = (type: string) => (type === VIDEO_TYPE ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE);

/** 포스트 첨부에서 영상과 썸네일(영상이 아닌 첫 이미지)을 고른다. */
export function splitMedia<T extends { contentType: string | null }>(items: T[]) {
  return {
    video: items.find((i) => i.contentType === VIDEO_TYPE) ?? null,
    images: items.filter((i) => i.contentType !== VIDEO_TYPE),
  };
}
