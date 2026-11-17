import { z } from "zod";

/**
 * イベントトリガースキーマ
 */
export const TriggerSchema = z.discriminatedUnion("type", [
  /** オブジェクトをクリックした瞬間 */
  z.object({
    type: z.literal("MOUSE_DOWN"),
  }),
  /** オブジェクトをマウス長押し中 */
  z.object({
    type: z.literal("MOUSE_HOLD"),
  }),
  /** オブジェクト上でマウスボタンを離した時 */
  z.object({
    type: z.literal("MOUSE_UP"),
  }),
  /** オブジェクトをドラッグ中 */
  z.object({
    type: z.literal("DRAGGING"),
  }),
  /** 他オブジェクト上にドロップした時 */
  z.object({
    type: z.literal("DROP"),
    /** ドロップ先ターゲットオブジェクトID */
    withObjectId: z.string().min(1, "Target object ID is required for DROP trigger"),
  }),
  /** 他オブジェクトと当たり判定（AABB）が衝突した時 */
  z.object({
    type: z.literal("COLLISION"),
    /** 衝突対象オブジェクトID */
    withObjectId: z.string().min(1, "Target object ID is required for COLLISION trigger"),
  }),
  /** カウンタが指定値に達した時 */
  z.object({
    type: z.literal("COUNTER_REACHED"),
    /** 監視対象カウンタID */
    counterId: z.string().min(1, "Counter ID is required"),
    /** 目標値 */
    targetValue: z.number().int(),
  }),
  /** 毎フレーム更新 */
  z.object({
    type: z.literal("TICK"),
  }),
  /** ゲーム開始時 */
  z.object({
    type: z.literal("GAME_START"),
  }),
  /** クリアしたとき (結果表示に移る瞬間に1回。2026-11-17 追加) */
  z.object({
    type: z.literal("GAME_CLEARED"),
  }),
  /** ミスしたとき (結果表示に移る瞬間に1回。2026-11-17 追加) */
  z.object({
    type: z.literal("GAME_FAILED"),
  }),
]);

export type Trigger = z.infer<typeof TriggerSchema>;

/**
 * 条件式比較演算子
 */
export const ComparisonOperatorSchema = z.enum(["==", "!=", ">=", "<=", ">", "<"]);
export type ComparisonOperator = z.infer<typeof ComparisonOperatorSchema>;

/**
 * イベント実行前条件スキーマ
 */
export const ConditionSchema = z.discriminatedUnion("type", [
  /** カウンタ値の比較条件 */
  z.object({
    type: z.literal("COUNTER_CHECK"),
    counterId: z.string().min(1, "Counter ID is required"),
    operator: ComparisonOperatorSchema,
    value: z.number().int(),
  }),
  /** オブジェクト状態の比較条件 */
  z.object({
    type: z.literal("OBJECT_STATE"),
    objectId: z.string().min(1, "Object ID is required"),
    property: z.literal("visible"),
    expected: z.boolean(),
  }),
  /** オブジェクト座標の比較条件 */
  z.object({
    type: z.literal("OBJECT_POSITION"),
    objectId: z.string().min(1, "Object ID is required"),
    axis: z.enum(["x", "y"]),
    operator: ComparisonOperatorSchema,
    value: z.number(),
  }),
]);

export type Condition = z.infer<typeof ConditionSchema>;

/**
 * 移動タイプ
 */
export const MoveActionDetailSchema = z.discriminatedUnion("moveType", [
  /** 指定速度・角度での直線移動 */
  z.object({
    moveType: z.literal("LINEAR"),
    /** 速度 (px/frame) */
    speed: z.number().min(-100).max(100),
    /** 進行方向の角度 (度数法: 0=右, 90=下, 180=左, 270=上) */
    angleDeg: z.number().min(0).max(360),
    /** 画面外に出たら反対側のランダムな位置から再登場させる (落下物の繰り返し等) */
    wrap: z.boolean().default(false),
  }),
  /** ターゲットオブジェクトへの追従移動 */
  z.object({
    moveType: z.literal("HOMING"),
    /** 追従対象オブジェクトID (または "MOUSE") */
    targetId: z.string().min(1, "Homing target ID is required"),
    /** 追従速度 (px/frame) */
    speed: z.number().min(0).max(100),
  }),
  /** ランダム徘徊 */
  z.object({
    moveType: z.literal("WANDER"),
    /** 移動速度 (px/frame) */
    speed: z.number().min(0).max(100),
  }),
]);

/**
 * カウンタ操作タイプ
 */
export const CounterOperationSchema = z.enum(["ADD", "SUB", "SET"]);
export type CounterOperation = z.infer<typeof CounterOperationSchema>;

/**
 * アクションスキーマ
 */
export const ActionSchema = z.discriminatedUnion("type", [
  /** オブジェクト移動 */
  z.object({
    type: z.literal("MOVE"),
    targetObjectId: z.string().min(1, "Target object ID is required"),
    movement: MoveActionDetailSchema,
  }),
  /** 表示/非表示切り替え */
  z.object({
    type: z.literal("SET_VISIBILITY"),
    targetObjectId: z.string().min(1, "Target object ID is required"),
    visible: z.boolean(),
  }),
  /** スプライトのコマを切り替えて、アニメーションをそのコマで止める */
  z.object({
    type: z.literal("CHANGE_ANIMATION"),
    targetObjectId: z.string().min(1, "Target object ID is required"),
    /** フレームインデックス (0〜3) */
    frameIndex: z.number().int().min(0).max(3),
  }),
  /** 止めたアニメーションを、いまのコマから再生する (2026-11-17 追加) */
  z.object({
    type: z.literal("PLAY_ANIMATION"),
    targetObjectId: z.string().min(1, "Target object ID is required"),
  }),
  /** スケール（拡大・縮小）変更 */
  z.object({
    type: z.literal("CHANGE_SCALE"),
    targetObjectId: z.string().min(1, "Target object ID is required"),
    scaleX: z.number().min(0.1).max(10).default(1),
    scaleY: z.number().min(0.1).max(10).default(1),
  }),
  /** SE再生 */
  z.object({
    type: z.literal("PLAY_SE"),
    soundId: z.string().min(1, "Sound effect ID is required"),
  }),
  /** カウンタ変更 */
  z.object({
    type: z.literal("MODIFY_COUNTER"),
    counterId: z.string().min(1, "Counter ID is required"),
    operation: CounterOperationSchema,
    value: z.number().int(),
  }),
  /** ゲームクリア */
  z.object({
    type: z.literal("GAME_CLEAR"),
    message: z.string().max(30).optional(),
  }),
  /** ゲーム失敗 */
  z.object({
    type: z.literal("GAME_FAIL"),
    message: z.string().max(30).optional(),
  }),
]);

export type Action = z.infer<typeof ActionSchema>;

/** クリア・ミスのあとに起きるきっかけ (結果表示中は動きが止まるので、一瞬で見た目に表れる動作だけ使える) */
export const RESULT_TRIGGER_TYPES: ReadonlySet<Trigger["type"]> = new Set(["GAME_CLEARED", "GAME_FAILED"]);

/** 「クリアしたとき」「ミスしたとき」で使える動作 */
export const RESULT_ACTION_TYPES: ReadonlySet<Action["type"]> = new Set([
  "SET_VISIBILITY",
  "CHANGE_ANIMATION",
  "PLAY_ANIMATION",
  "CHANGE_SCALE",
  "PLAY_SE",
]);

/**
 * イベント定義スキーマ
 * オブジェクト単位またはグローバルに登録可能
 */
export const GameEventSchema = z.object({
  /** イベント一意ID */
  id: z
    .string()
    .min(1, "Event ID is required")
    .regex(/^[a-zA-Z0-9_-]+$/, "Event ID must contain only alphanumeric characters, underscores, and hyphens"),
  /** イベント名・説明 */
  name: z.string().min(1).max(50).default("New Event"),
  /**
   * 対象オブジェクトID
   * マウス入力などのオブジェクト起因トリガーの場合は必須。グローバルなタイマートリガー等の場合は null
   */
  targetObjectId: z.string().nullable().default(null),
  /** トリガー発火条件 */
  trigger: TriggerSchema,
  /** 追加実行条件 (AND評価、すべて真の場合のみ実行) */
  conditions: z.array(ConditionSchema).default([]),
  /** 実行アクションリスト (順番に実行) */
  actions: z.array(ActionSchema).min(1, "Event must contain at least 1 action"),
}).superRefine((event, ctx) => {
  if (!RESULT_TRIGGER_TYPES.has(event.trigger.type)) return;
  event.actions.forEach((action, i) => {
    if (!RESULT_ACTION_TYPES.has(action.type)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["actions", i, "type"],
        message: "This action cannot be used after the game is cleared or failed",
        params: { kind: "resultAction" },
      });
    }
  });
});

export type GameEvent = z.infer<typeof GameEventSchema>;
