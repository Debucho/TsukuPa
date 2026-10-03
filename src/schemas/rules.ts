import { z } from "zod";

/**
 * タイムアップ時ルール定義スキーマ
 */
export const TimeUpRuleSchema = z.discriminatedUnion("type", [
  /** 制限時間まで耐えきったら勝ち (回避ゲーム等) */
  z.object({
    type: z.literal("TIMEOUT_CLEAR"),
  }),
  /** 制限時間切れは負け (時間内にクリアアクションが必要なゲーム) */
  z.object({
    type: z.literal("TIMEOUT_FAIL"),
  }),
  /** 制限時間終了時にカウンタ値をチェックして判定 */
  z.object({
    type: z.literal("COUNTER_CHECK"),
    /** 評価するカウンタID */
    counterId: z.string().min(1, "Counter ID is required"),
    /** クリアに必要な目標値 */
    threshold: z.number().int(),
    /** クリア判定条件 ('>=' | '==' | '<=') */
    comparison: z.enum([">=", "==", "<="]).default(">="),
  }),
]);

export type TimeUpRule = z.infer<typeof TimeUpRuleSchema>;

/**
 * ゲーム勝敗判定ルール統合スキーマ
 */
export const GameRulesSchema = z.object({
  /** ゲーム開始時に表示される10秒間のプレイヤーへの指示テキスト (最大20文字) */
  instruction: z
    .string()
    .min(1, "Instruction text is required")
    .max(20, "Instruction cannot exceed 20 characters")
    .default("クリアしろ！"),
  /** タイムアップ時の勝敗判定ルール */
  timeUpRule: TimeUpRuleSchema.default({ type: "TIMEOUT_FAIL" }),
  /** クリア時ファンファーレSE ID (オプショナル) */
  clearSoundId: z.string().optional(),
  /** 失敗時ファンファーレSE ID (オプショナル) */
  failSoundId: z.string().optional(),
});

export type GameRules = z.infer<typeof GameRulesSchema>;
