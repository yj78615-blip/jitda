import { VIDEO_TYPE, MAX_VIDEO_SIZE } from './media';

// 고른 영상이 어디서나 재생되는 MP4(H.264)인지 올리기 전에 확인한다.
// 코덱 정보(moov)는 파일의 맨 앞이나 맨 뒤에 있어 양 끝만 읽는다.
const EDGE = 2 * 1024 * 1024;

export async function checkVideo(file: File): Promise<string | null> {
  if (file.type !== VIDEO_TYPE) return `${file.name}: MP4 영상만 올릴 수 있습니다.`;
  if (file.size > MAX_VIDEO_SIZE) {
    return `${file.name}: 50MB 이하만 올릴 수 있습니다. (지금 ${(file.size / 1024 / 1024).toFixed(1)}MB) 화질을 1080p, 5Mbps 정도로 낮춰 다시 내보내 주세요.`;
  }
  const read = (b: Blob) => b.arrayBuffer().then((a) => new TextDecoder('latin1').decode(a));
  const text = (await read(file.slice(0, EDGE))) + (await read(file.slice(-EDGE)));
  if (!/avc[13]/.test(text) && /hvc1|hev1|av01|vp09|mp4v|ap4[hx]|apc[hnso]/.test(text)) {
    return `${file.name}: 일부 브라우저에서 재생되지 않는 형식입니다. H.264(MP4)로 다시 내보내 주세요.`;
  }
  return null;
}

/** 미리보기에 지금 보이는 장면을 썸네일 JPG 로 만든다. */
export async function captureFrame(video: HTMLVideoElement): Promise<File> {
  const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('썸네일을 만들지 못했습니다. 다른 장면을 골라 다시 시도해주세요.');
  return new File([blob], '썸네일.jpg', { type: 'image/jpeg' });
}
