import { BaseGameDefinitionSchema, type GameDefinition } from "../../schemas/game.js";
import { encodeShareHash } from "../../serializer/index.js";
import { isGameShaped } from "../store/persistence.js";
import { validateGame } from "../store/validation.js";

export type ParseGameResult =
  | { ok: true; game: GameDefinition }
  | { ok: false; error: string };

/**
 * JSON文字列からゲームを読み込む
 * 構造が読めればエラーを含んでいても読み込む (エラーはエディタの一覧に出す)
 */
export function parseGameJson(text: string): ParseGameResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "JSONとして読み取れませんでした。ファイルの中身を確認してください。" };
  }
  if (!isGameShaped(value)) {
    return {
      ok: false,
      error: "ゲームデータの形になっていません（metadata・assets・objects・events・rules などが必要です）。",
    };
  }
  const parsed = BaseGameDefinitionSchema.safeParse(value);
  return { ok: true, game: parsed.success ? (parsed.data as GameDefinition) : value };
}

/**
 * 書き出し用のJSON文字列 (人が読める整形済み)
 */
export function serializeGameJson(game: GameDefinition): string {
  return `${JSON.stringify(game, null, 2)}\n`;
}

/**
 * 書き出し時のファイル名 (例: "suika-crash.json")。ファイル名に使えない文字は "_" にする
 */
export function exportFileName(game: GameDefinition): string {
  const base = (game.metadata.title || game.metadata.id || "game")
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, "_")
    .slice(0, 40);
  return `${base || "game"}.json`;
}

/**
 * 共有URLを作る。エラーがあるゲームは共有できないので null
 */
export async function buildShareUrl(game: GameDefinition, pageUrl: string): Promise<string | null> {
  if (validateGame(game).length > 0) return null;
  const base = pageUrl.split("#")[0];
  return `${base}${await encodeShareHash(game)}`;
}

/**
 * ゲームファイル (.json) を保存させる。共有URLが長すぎるときは、このファイルを添付して共有する
 * (docs/share-url-length-design.md 案C)
 */
export function downloadGameFile(game: GameDefinition): void {
  const blob = new Blob([serializeGameJson(game)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exportFileName(game);
  a.click();
  // すぐに解放すると、ブラウザがファイル名を読む前に消えて「download」という名前になることがある
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * ツクパの入口の URL (今のページの URL から「#」と「?」より後ろを除く)
 * 公開先では https://debucho.github.io/TsukuPa/ になる
 */
export function siteTopUrl(pageUrl: string): string {
  return pageUrl.replace(/[?#].*$/s, "");
}

/**
 * ゲームファイルといっしょに送る「遊び方の文」(2026-12-24 オーナー決定)
 * 受け取った人に届くように、作った人がコピーしてメッセージに貼る。利用者が入力した文字 (タイトルなど) は入れない
 */
export function buildGameFileGuideText(pageUrl: string): string {
  return [
    "ツクパのゲームファイルです。遊び方は次のとおりです。",
    "1. このファイル（.json）を保存する",
    `2. ツクパを開く ${siteTopUrl(pageUrl)}`,
    "3. 右上の「メニュー」から「もらったゲームファイルで遊ぶ」を押して、保存したファイルを選ぶ",
  ].join("\n");
}
