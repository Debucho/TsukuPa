/**
 * 通報フォーム (Google フォーム) の URL
 * フォームはオーナーが作る。できたら、この値を差し替える (docs/compliance.md 既知 #6、2026-11-26)
 */
export const REPORT_FORM_URL = "https://forms.gle/REPLACE_WITH_REPORT_FORM";

/** 仮の値のままか (公開前の確認用) */
export function isReportFormPlaceholder(url: string = REPORT_FORM_URL): boolean {
  return url.includes("REPLACE_WITH_REPORT_FORM");
}
