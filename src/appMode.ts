import type { GameDefinition } from "./schemas/game.js";
import { parseGameFromHash } from "./serializer/index.js";

/**
 * 起動時にどちらの画面を開くか
 * - `#game=...` 付きの共有URL → プレイヤー画面 (共有されたゲームを遊ぶ)
 * - それ以外 → エディタ
 */
export type AppMode =
  /** shared: 共有URLから開いたゲーム (遊ぶ前に注意画面を出す) */
  | { mode: "player"; game: GameDefinition | null; shared?: boolean }
  | { mode: "editor"; notice?: string };

export function resolveInitialMode(hash: string): AppMode {
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body) return { mode: "editor" };
  try {
    const game = parseGameFromHash(hash);
    if (game) return { mode: "player", game, shared: true };
  } catch {
    return { mode: "editor", notice: "共有URLのゲームデータを読み取れなかったため、エディタを開きました。" };
  }
  return { mode: "editor" };
}
