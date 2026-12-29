import { authFetch } from './auth-context';
import { IMAGE_TYPES, MAX_IMAGE_SIZE } from './media';
import { checkVideo } from './video-file';

// 파일 한 개 업로드: 서명 URL 발급 → Storage 직접 PUT → READY 전환. 성공하면 이미지 ID.
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');
const MAX_COUNT = 50;              // 회차당, 서버 zImageIds 와 동일

function checkFile(file: File): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return `${file.name}: JPG·PNG·WebP·GIF 만 올릴 수 있습니다.`;
  if (file.size > MAX_IMAGE_SIZE) return `${file.name}: 20MB 이하만 올릴 수 있습니다.`;
  return null;
}

/** 회차에 넣을 파일을 고른 즉시 검사한다. 올릴 수 있는 파일과, 뺀 이유를 돌려준다. */
export function pickImages(input: FileList, have: number): { files: File[]; error: string | null } {
  const all = Array.from(input);
  const files = all.filter((f) => !checkFile(f));
  if (have + files.length > MAX_COUNT) {
    return { files: [], error: `이미지는 한 회차에 최대 ${MAX_COUNT}장까지 올릴 수 있습니다. (지금 ${have}장 + 선택 ${files.length}장)` };
  }
  return { files, error: all.map(checkFile).filter(Boolean).join('\n') || null };
}

/** 화면에 보여줄 오류 문구. 직접 던진 Error 는 안내 문구, TypeError 등은 네트워크 실패. */
export const errorText = (err: unknown): string =>
  err instanceof Error && err.name === 'Error' ? err.message : '네트워크 오류. 잠시 후 다시 시도해주세요.';

// 영상은 오래 걸려 진행률이 필요한데 fetch 는 알려주지 않아 XHR 을 쓴다.
function put(url: string, file: File, onProgress?: (percent: number) => void): Promise<number> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', file.type);
    if (onProgress) {
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.floor((e.loaded / e.total) * 100)); };
    }
    xhr.onload = () => resolve(xhr.status);
    xhr.onerror = () => reject(new TypeError('network'));
    xhr.send(file);
  });
}

// 이미 올린 파일. 저장이 실패해 다시 시도할 때 같은 파일을 또 올리지 않는다.
const uploaded = new WeakMap<File, string>();

export async function uploadImage(
  file: File, purpose: 'episode_page' | 'series_cover' | 'post_page' | 'post_video',
  opts: { width?: number; height?: number; onProgress?: (percent: number) => void } = {},
): Promise<string> {
  const done = uploaded.get(file);
  if (done) return done;
  const invalid = purpose === 'post_video' ? await checkVideo(file) : checkFile(file);
  if (invalid) throw new Error(invalid);

  const headers = { 'Content-Type': 'application/json' };
  const meta = { content_type: file.type, file_size: file.size, width: opts.width, height: opts.height };
  const fail = async (res: Response, fallback: string) => {
    const data = await res.json().catch(() => ({}));
    return new Error(data?.error?.message || `${file.name} ${fallback}`);
  };

  const initRes = await authFetch('/api/v1/images/upload', {
    method: 'POST', headers, body: JSON.stringify({ purpose, ...meta }),
  });
  if (!initRes.ok) throw await fail(initRes, '업로드 초기화 실패');
  const { image } = await initRes.json();

  // Vercel body 제한을 피해 Storage 로 직접 보낸다
  const status = await put(image.upload_url, file, opts.onProgress);
  if (status < 200 || status >= 300) throw new Error(`${file.name} 스토리지 업로드 실패 (${status})`);

  const readyRes = await authFetch(`/api/v1/images/${image.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ status: 'READY', url: image.public_url, ...meta }),
  });
  if (!readyRes.ok) throw await fail(readyRes, '상태 갱신 실패');
  uploaded.set(file, image.id);
  return image.id;
}
