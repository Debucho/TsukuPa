import { z } from "zod";

/**
 * 16進数HEXカラーコード (#RGB, #RGBA, #RRGGBB, #RRGGBBAA)
 */
const HexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Invalid HEX color format");

/**
 * 32x32ドット絵の1フレームデータ
 * 1024要素のパレットインデックス (0-15) 配列、または1024文字のHEX文字列 (0-f)
 */
export const SpriteFrameDataSchema = z.union([
  // 数値配列 (0〜15)
  z.array(z.number().int().min(0).max(15)).length(1024, "Sprite frame data array must contain exactly 1024 pixels (32x32)"),
  // コンパクトなHEX文字列 (長さ1024, 各文字 '0'〜'f' または 'F')
  z.string().regex(/^[0-9a-fA-F]{1024}$/, "Sprite frame string must be exactly 1024 hex characters"),
]);

/**
 * スプライト定義スキーマ
 */
export const SpriteSchema = z.object({
  /** スプライト一意ID */
  id: z.string().min(1, "Sprite ID is required"),
  /** スプライト表示名 */
  name: z.string().min(1).max(30).default("Sprite"),
  /** 幅 (32ピクセル基準) */
  width: z.number().int().positive().default(32),
  /** 高さ (32ピクセル基準) */
  height: z.number().int().positive().default(32),
  /**
   * カラーパレット (最大16色)
   * インデックス0は通常透明色として扱われます (#00000000 等)
   */
  palette: z
    .array(HexColorSchema)
    .min(1, "Palette must have at least 1 color")
    .max(16, "Palette cannot exceed 16 colors")
    .default([
      "#000000", "#ffffff", "#e74c3c", "#3498db",
      "#2ecc71", "#f1c40f", "#e67e22", "#9b59b6",
      "#1abc9c", "#34495e", "#7f8c8d", "#d35400",
      "#c0392b", "#2980b9", "#27ae60", "#8e44ad"
    ]),
  /** アニメーションフレーム (1〜4フレーム) */
  frames: z
    .array(SpriteFrameDataSchema)
    .min(1, "At least 1 frame is required")
    .max(4, "Maximum 4 frames per sprite"),
  /** 再生速度 (FPS: 1〜30) */
  frameRate: z
    .number()
    .int()
    .min(1, "Frame rate must be at least 1 fps")
    .max(30, "Frame rate cannot exceed 30 fps")
    .default(8),
});

export type SpriteFrameData = z.infer<typeof SpriteFrameDataSchema>;
export type Sprite = z.infer<typeof SpriteSchema>;
