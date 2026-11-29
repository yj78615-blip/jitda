import { GENRES } from '@/lib/genres';

export const GENRE_BASE: Record<string, [string, string]> = {
  romance: ['#ff9db6', '#e83e5c'], fantasy: ['#9d7cff', '#4a3fa8'],
  thriller: ['#ff6c5c', '#6b1e2a'], daily: ['#ffdc7a', '#f39a5a'],
  bl_gl: ['#d9a0ff', '#7846d3'], action: ['#ff8a3d', '#c93516'],
  comedy: ['#ffe266', '#ffa626'], drama: ['#6cb6d9', '#2a4e7a'],
  youth: ['#7fdcd6', '#2b8f8a'], horror: ['#6b5580', '#1a0e26'],
};
export const GENRE_NAME_KO: Record<string, string> = Object.fromEntries(GENRES.map((g) => [g.slug, g.nameKo]));

export function hashStr(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
export function shiftHue(hex: string, dh: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s: number, l = (mx + mn) / 2;
  if (mx === mn) s = 0;
  else {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    switch (mx) { case r: h = (g - b) / d + (g < b ? 6 : 0); break; case g: h = (b - r) / d + 2; break; case b: h = (r - g) / d + 4; }
    h /= 6;
  }
  h = (h + dh / 360 + 1) % 1;
  const hue2 = (p: number, q: number, t: number) => { t = (t + 1) % 1; if (t < 1/6) return p + (q - p) * 6 * t; if (t < 1/2) return q; if (t < 2/3) return p + (q - p) * (2/3 - t) * 6; return p; };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const to255 = (x: number) => Math.round(x * 255);
  return '#' + [to255(hue2(p, q, h + 1/3)), to255(hue2(p, q, h)), to255(hue2(p, q, h - 1/3))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function gradientFor(genre: string | undefined, seed: string): [string, string] {
  const base = GENRE_BASE[genre ?? 'daily'] ?? GENRE_BASE.daily!;
  const dh = (hashStr(seed) % 24) - 12;
  return [shiftHue(base[0], dh), shiftHue(base[1], dh)];
}
export function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}
