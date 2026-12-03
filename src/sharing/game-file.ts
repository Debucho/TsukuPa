import { GameDefinitionSchema, type GameDefinition } from "../schemas/game.js";

export type PlayableGameResult = { ok: true; game: GameDefinition } | { ok: false; error: string };

/**
 * ゲームファイル (.json) の中身を、プレイヤー画面で遊べるゲームとして読む (docs/share-url-length-design.md 案C)
 * エディタの読み込みと違い、エラーのあるゲームは読み込まない (遊べないため)
 */
export function parsePlayableGame(text: string): PlayableGameResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "ゲームファイルとして読み取れませんでした。ツクパで保存した .json ファイルか確かめてください。" };
  }
  const parsed = GameDefinitionSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: "このファイルのゲームには直すところがあるため、遊べません。エディタで開いて直してください。" };
  }
  return { ok: true, game: parsed.data };
}
