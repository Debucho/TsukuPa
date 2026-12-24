import { GameDefinitionSchema, type GameDefinition } from "../schemas/game.js";
import { MAX_GAME_DATA_LENGTH } from "../serializer/index.js";

export type PlayableGameResult = { ok: true; game: GameDefinition } | { ok: false; error: string };

/** 読めなかったときの案内の文。読む道 (ゲームファイル／JSON の画面) ごとに替える */
export interface PlayableGameMessages {
  /** JSON として読み取れなかったとき */
  unreadable: string;
  /** ゲームの決まりに合わない (直すところがある) とき */
  invalid: string;
}

/** ゲームファイルを受け取った人向けの文 (プレイヤー画面の「ファイルから開く」・ドロップ・エディタのメニュー) */
export const GAME_FILE_MESSAGES: PlayableGameMessages = {
  unreadable: "ゲームファイルとして読み取れませんでした。ツクパで保存した .json ファイルか確かめてください。",
  invalid: "このファイルのゲームには直すところがあるため、遊べません。送ってくれた人に知らせてください。",
};

/** プレイヤー画面の「JSONを見る・直す」の画面で、自分で入力したデータを読むときの文 */
export const JSON_INPUT_MESSAGES: PlayableGameMessages = {
  unreadable: "JSONとして読み取れませんでした。書き方を確かめてください。",
  invalid: "入力したデータに直すところがあるため、遊べません。内容を確かめてください。",
};

/** 大きすぎるデータの案内 (上限 1MB。2026-12-03 オーナー決定) */
export const TOO_LARGE_MESSAGE = "データが大きすぎるため開けません（1MBまで）。ツクパで保存したゲームファイルか確かめてください。";

/** ファイルの大きさが上限を超えているか (中身を読む前に確かめる) */
export function isTooLargeFile(file: { size: number }): boolean {
  return file.size > MAX_GAME_DATA_LENGTH;
}

/** プレイヤー画面で、ゲームファイルを読んで遊べるゲームにする */
export async function readPlayableGameFile(file: File): Promise<PlayableGameResult> {
  if (isTooLargeFile(file)) return { ok: false, error: TOO_LARGE_MESSAGE };
  return parsePlayableGame(await file.text());
}

/**
 * ゲームファイル (.json) の中身を、プレイヤー画面で遊べるゲームとして読む (docs/share-url-length-design.md 案C)
 * エディタの読み込みと違い、エラーのあるゲームは読み込まない (遊べないため)
 */
export function parsePlayableGame(text: string, messages: PlayableGameMessages = GAME_FILE_MESSAGES): PlayableGameResult {
  if (text.length > MAX_GAME_DATA_LENGTH) return { ok: false, error: TOO_LARGE_MESSAGE };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: messages.unreadable };
  }
  const parsed = GameDefinitionSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: messages.invalid };
  }
  return { ok: true, game: parsed.data };
}
