// Prisma 의 contains 는 LIKE 와일드카드(%, _)를 이스케이프하지 않는다 (직접 확인: contains '%' 가 전부 매칭).
// 사용자 검색어를 글자 그대로 찾으려면 \ % _ 앞에 \ 를 붙인다 (Postgres LIKE 기본 이스케이프 문자).
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

// 검색어 정규화: 공백 정리 + 길이 제한. 배열(같은 키 반복)은 첫 값.
export function normalizeQuery(raw: string | string[] | null | undefined, max = 50): string {
  return (Array.isArray(raw) ? raw[0] ?? '' : raw ?? '').trim().slice(0, max);
}
