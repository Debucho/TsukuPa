import type { GameDefinition } from "./schemas/game.js";
import { decodeShareHash } from "./serializer/index.js";

/**
 * 起動時にどちらの画面を開くか
 * - 共有URL (`#g=...`、これまでの `#game=...`) → 読み込んでからプレイヤー画面 (共有されたゲームを遊ぶ)
 * - それ以外 → エディタ
 */
export type AppMode =
  /** 共有URLのゲームを読み込んでいる間 (読み込みは非同期) */
  | { mode: "loading"; hash: string }
  /** shared: 共有URLやゲームファイルから開いたゲーム (遊ぶ前に注意画面を出し、表示しないリストと照らし合わせる) */
  | { mode: "player"; game: GameDefinition | null; shared?: boolean }
  | { mode: "editor"; notice?: string };

/** URL のハッシュから、最初に開く画面を決める (共有URLなら、まず読み込み中にする) */
export function resolveInitialMode(hash: string): AppMode {
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  return body ? { mode: "loading", hash } : { mode: "editor" };
}

/** 共有URLのゲームを読み込んだあとの画面 */
export async function loadSharedMode(hash: string): Promise<AppMode> {
  try {
    const game = await decodeShareHash(hash);
    if (game) return { mode: "player", game, shared: true };
  } catch {
    return { mode: "editor", notice: "共有URLのゲームデータを読み取れなかったため、エディタを開きました。" };
  }
  return { mode: "editor" };
}
