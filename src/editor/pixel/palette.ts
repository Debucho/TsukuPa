/** パレットの色数 (スキーマの上限) */
export const PALETTE_SIZE = 16;

/** 透明 (色0で固定) */
export const TRANSPARENT_COLOR = "#00000000";

/**
 * 新しいスプライトと、16色にそろえるときに使う既定のパレット
 * Web で広く使われている配色集「Flat UI Colors」の色を中心に、透明・白・黒を加えた16色。ゲーム機やゲーム作品のパレットは写していない (docs/editor/module4-design.md §4)
 */
export const DEFAULT_SPRITE_PALETTE: readonly string[] = [
  TRANSPARENT_COLOR, "#ffffff", "#e74c3c", "#3498db",
  "#2ecc71", "#f1c40f", "#e67e22", "#9b59b6",
  "#1abc9c", "#34495e", "#7f8c8d", "#d35400",
  "#c0392b", "#2980b9", "#27ae60", "#000000",
];

/**
 * スキーマが受け付ける色の形か (#RGB・#RRGGBB。alpha が true なら透明度付きの #RGBA・#RRGGBBAA も)
 * 「red」などの不正な値を、見本の色として CSS に渡さないために使う
 */
export function isHexColor(value: unknown, alpha: boolean): value is string {
  if (typeof value !== "string") return false;
  return (alpha ? /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/ : /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).test(value);
}

/**
 * パレットを16色にそろえる (docs/editor/module4-design.md §4 ②③)
 * 色0は透明にし、いまある色 (1〜15) は変えず、足りない分だけ既定の色で埋める
 */
export function normalizePalette(palette: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < PALETTE_SIZE; i++) {
    if (i === 0) out.push(TRANSPARENT_COLOR);
    else out.push(palette[i] ?? DEFAULT_SPRITE_PALETTE[i]!);
  }
  return out;
}

/** パレットがすでに16色・色0が透明か */
export function isNormalizedPalette(palette: readonly string[]): boolean {
  return palette.length === PALETTE_SIZE && palette[0] === TRANSPARENT_COLOR;
}
