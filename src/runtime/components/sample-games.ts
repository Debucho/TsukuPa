import type { GameDefinition } from "../../schemas/game.js";
import { watermelonBashGame } from "../../fixtures/watermelon-bash.js";
import { trashSortingGame } from "../../fixtures/trash-sorting.js";
import { dodgeRockGame } from "../../fixtures/dodge-rock.js";

/** プレイヤー画面のサンプルのボタンを見分ける名前 */
export type SampleGameKey = "watermelon" | "trash" | "dodge";

/** ボタンの名前と、そのボタンで開くサンプル (ID はサンプルの metadata.id をそのまま使う) */
export const SAMPLE_GAMES: Record<SampleGameKey, GameDefinition> = {
  watermelon: watermelonBashGame,
  trash: trashSortingGame,
  dodge: dodgeRockGame,
};

/**
 * 開いたゲームがどのサンプルかを、metadata.id の完全一致で見分ける。
 * どのサンプルとも一致しなければ null (どのボタンも選ばれていない表示にする)
 */
export function findSampleGameKey(game: GameDefinition): SampleGameKey | null {
  for (const key of Object.keys(SAMPLE_GAMES) as SampleGameKey[]) {
    if (SAMPLE_GAMES[key].metadata.id === game.metadata.id) return key;
  }
  return null;
}
