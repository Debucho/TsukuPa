/**
 * 通報フォーム (Google フォーム) の URL
 * オーナーが作ったフォーム (2026-12-01 差し替え。docs/compliance.md 既知 #6、文案は docs/report-form.md)
 */
export const REPORT_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfJvHsYHuvQROyV796L2VtzAmO9TRsyJxolFDRMcwzdZ3ZT1g/viewform";

/** 仮の値のままか (公開前の確認用。フォームを作り直して差し替えるときの検査にも使う) */
export function isReportFormPlaceholder(url: string = REPORT_FORM_URL): boolean {
  return url.includes("REPLACE_WITH_REPORT_FORM");
}
