import { z } from "zod";

/**
 * カウンタ定義スキーマ
 * メイドイン俺ライクなゲームにおけるスコア、HP、連打カウント等の状態保持用
 */
export const CounterSchema = z
  .object({
    /** カウンタ一意ID (例: "cnt_clicks", "cnt_hp") */
    id: z
      .string()
      .min(1, "Counter ID is required")
      .regex(/^[a-zA-Z0-9_-]+$/, "Counter ID must contain only alphanumeric characters, underscores, and hyphens"),
    /** 表示ラベル名 (例: "クリック数", "のこり") */
    label: z
      .string()
      .min(1, "Label is required")
      .max(20, "Label cannot exceed 20 characters"),
    /** 初期値 (0〜99) */
    initialValue: z
      .number()
      .int("Initial value must be an integer")
      .min(0, "Initial value must be at least 0")
      .max(99, "Initial value cannot exceed 99")
      .default(0),
    /** 最小値 */
    min: z.number().int().min(0).max(999).default(0),
    /** 最大値 */
    max: z.number().int().min(0).max(999).default(99),
    /** HUD表示フラグ (画面上に数値とラベルを表示するか) */
    visible: z.boolean().default(true),
  })
  .refine((data) => data.min <= data.max, {
    message: "Counter min must be less than or equal to max",
    path: ["min"],
  })
  .refine((data) => data.initialValue >= data.min && data.initialValue <= data.max, {
    message: "Initial value must be between min and max",
    path: ["initialValue"],
  });

export type Counter = z.infer<typeof CounterSchema>;

/**
 * カウンタコレクションスキーマ (最大16個)
 */
export const CountersSchema = z
  .array(CounterSchema)
  .max(16, "Maximum 16 counters are allowed");

export type Counters = z.infer<typeof CountersSchema>;
