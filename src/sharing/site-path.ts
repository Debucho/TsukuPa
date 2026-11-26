/**
 * サイトの中のファイルの URL
 * 公開先がドメイン直下でなくても (例: GitHub Pages の /TsukuPa/ 配下) 読めるように、Vite の base を付ける
 */
export function sitePath(path: string): string {
  // Vite の外 (npm run blocklist:add など) では import.meta.env がないので、サイトの直下とみなす
  const base = import.meta.env?.BASE_URL ?? "/";
  return `${base}${path.replace(/^\//, "")}`;
}
