import { z } from "zod";

/**
 * ゲーム全体メタデータスキーマ
 */
export const MetadataSchema = z.object({
  /** ゲームの一意なID */
  id: z.string().min(1, "Game ID is required"),
  /** タイトル (最大30文字) */
  title: z
    .string()
    .min(1, "Title must not be empty")
    .max(30, "Title must be at most 30 characters"),
  /** 作者名 (最大30文字) */
  author: z
    .string()
    .min(1, "Author must not be empty")
    .max(30, "Author must be at most 30 characters"),
  /** ゲーム説明 (最大100文字) */
  description: z.string().max(100, "Description must be at most 100 characters").default(""),
  /** 制限時間 (秒、1〜15秒、デフォルト10秒) */
  timeLimitSeconds: z
    .number()
    .int("Time limit must be an integer")
    .min(1, "Time limit must be at least 1 second")
    .max(15, "Time limit must be at most 15 seconds")
    .default(10),
  /** 背景色 (HEXカラーコード #RGB または #RRGGBB) */
  backgroundColor: z
    .string()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Background color must be a valid HEX color code (e.g. #FFFFFF or #FFF)")
    .default("#1a1a2e"),
  /** 画面解像度 (基準: 480x270 16:9) */
  screen: z
    .object({
      width: z.number().int().positive().default(480),
      height: z.number().int().positive().default(270),
    })
    .default({ width: 480, height: 270 }),
  /** バージョン */
  version: z.string().default("1.0.0"),
});

export type Metadata = z.infer<typeof MetadataSchema>;
