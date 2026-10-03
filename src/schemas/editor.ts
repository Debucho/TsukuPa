import { z } from "zod";

/**
 * ノードUIエディタ上のノード座標情報
 */
export const EditorNodePositionSchema = z.object({
  /** オブジェクトまたはイベントのID */
  id: z.string().min(1),
  /** キャンバス上のX座標 */
  x: z.number(),
  /** キャンバス上のY座標 */
  y: z.number(),
});

export type EditorNodePosition = z.infer<typeof EditorNodePositionSchema>;

/**
 * エディタUI補助メタデータスキーマ
 * コアゲーム実行ロジックには影響を与えず、リストUIとノードUIの双方向編集可逆性を担保
 */
export const EditorMetadataSchema = z.object({
  /** 各要素のノード配置座標リスト */
  nodePositions: z.array(EditorNodePositionSchema).default([]),
  /** キャンバスのビューポート状態 */
  viewport: z
    .object({
      x: z.number().default(0),
      y: z.number().default(0),
      zoom: z.number().min(0.1).max(5).default(1),
    })
    .default({ x: 0, y: 0, zoom: 1 }),
  /** 最終アクティブタブ/モード ('list' | 'node') */
  lastActiveMode: z.enum(["list", "node"]).default("list"),
});

export type EditorMetadata = z.infer<typeof EditorMetadataSchema>;
