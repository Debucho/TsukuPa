import { z } from "zod";

/**
 * 2D当たり判定（AABB: Axis-Aligned Bounding Box）スキーマ
 */
export const ColliderSchema = z.object({
  /** オブジェクト原点からのXオフセット */
  offsetX: z.number().default(0),
  /** オブジェクト原点からのYオフセット */
  offsetY: z.number().default(0),
  /** コライダー幅 (ピクセル) */
  width: z.number().positive("Collider width must be positive").max(480).default(32),
  /** コライダー高さ (ピクセル) */
  height: z.number().positive("Collider height must be positive").max(270).default(32),
  /** トリガーフラグ (物理的反発ではなく重なりイベント検知用) */
  isTrigger: z.boolean().default(true),
});

export type Collider = z.infer<typeof ColliderSchema>;

/**
 * ゲームオブジェクト定義スキーマ
 */
export const GameObjectSchema = z.object({
  /** オブジェクト一意ID (例: "obj_player", "obj_rock_1") */
  id: z
    .string()
    .min(1, "Object ID is required")
    .regex(/^[a-zA-Z0-9_-]+$/, "Object ID must contain only alphanumeric characters, underscores, and hyphens"),
  /** オブジェクト表示名 */
  name: z.string().min(1).max(30).default("Object"),
  /** 初期X座標 (0〜480) */
  x: z.number().min(0, "X position must be >= 0").max(480, "X position must be <= 480").default(240),
  /** 初期Y座標 (0〜270) */
  y: z.number().min(0, "Y position must be >= 0").max(270, "Y position must be <= 270").default(135),
  /** 幅 (32基準) */
  width: z.number().positive("Width must be positive").max(480).default(32),
  /** 高さ (32基準) */
  height: z.number().positive("Height must be positive").max(270).default(32),
  /** 初期表示状態 (true: 表示, false: 非表示) */
  visible: z.boolean().default(true),
  /** 関連付けられた初期スプライトID */
  spriteId: z.string().min(1, "Sprite ID is required"),
  /** 当たり判定 (AABB) */
  collider: ColliderSchema.default({
    offsetX: 0,
    offsetY: 0,
    width: 32,
    height: 32,
    isTrigger: true,
  }),
  /** オブジェクトローカルカウンタ (個別HP・タイマー等用、初期値) */
  localCounter: z.number().int().default(0),
  /** 描画レイヤー順 (0: 最背面 〜 100: 最前面) */
  layer: z.number().int().min(0).max(100).default(10),
  /** アニメーションを最初は止めておく (1コマ目で止まる。省略は回す。2026-11-17 追加) */
  startAnimationStopped: z.boolean().optional(),
});

export type GameObject = z.infer<typeof GameObjectSchema>;
