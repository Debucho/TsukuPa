import { useMemo } from "react";
import type { Sprite } from "../../../schemas/sprite.js";
import { createFrameCanvas } from "../../../runtime/graphics/sprite-texture.js";

/**
 * スプライトID → 最初のフレームの画像 (data URL)
 * ステージ表示と縮小画像に使う。描画は実行エンジンと同じ処理 (createFrameCanvas)
 */
export function useSpriteImages(sprites: Sprite[]): Map<string, string> {
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const sprite of sprites) {
      const frame = sprite.frames[0];
      if (frame === undefined) continue;
      try {
        map.set(sprite.id, createFrameCanvas(frame, sprite.palette, sprite.width, sprite.height).toDataURL());
      } catch {
        // 描画できないスプライト (編集途中の不正な値など) は縮小画像なしで扱う
      }
    }
    return map;
  }, [sprites]);
}
