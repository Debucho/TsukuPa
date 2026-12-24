import { z } from "zod";
import type { GameDefinition } from "../schemas/game.js";
import { serializeToCompactJson } from "../serializer/index.js";
import { sitePath } from "./site-path.js";

/**
 * 「表示しないリスト」(docs/blocklist-design.md、2026-11-26 オーナー決定)
 * 運営が確認したゲーム (通報を受けたものなど) を、ツクパで開いても遊べないようにする
 * キーはゲームのデータを正規化したもの (スキーマで読み直したコンパクトJSON) の SHA-256。リストにはゲームの中身を書かない
 */

/** リストの置き場所 (サイトと同じ場所の静的ファイル。public/blocklist.json) */
export const BLOCKLIST_URL = sitePath("blocklist.json");

export const BlocklistSchema = z.object({
  version: z.literal(1),
  blocked: z.array(
    z.object({
      sha256: z.string().regex(/^[0-9a-f]{64}$/, "sha256 must be 64 lowercase hex characters"),
      added: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "added must be YYYY-MM-DD"),
    })
  ),
});

export type Blocklist = z.infer<typeof BlocklistSchema>;

/**
 * ゲームのキー。同じゲームなら、旧形式のURLや圧縮のしかたが違っても同じ値になる
 */
export async function gameKey(game: GameDefinition): Promise<string> {
  const bytes = new TextEncoder().encode(serializeToCompactJson(game));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * リストを読む。読めなかったとき (オフライン・ファイルがない・形が違う) は null を返す
 * null のときは止めずに注意画面へ進む (docs/blocklist-design.md §3)
 */
export async function loadBlocklist(
  fetchFn: typeof fetch = fetch,
  url = BLOCKLIST_URL
): Promise<Set<string> | null> {
  try {
    const res = await fetchFn(url, { cache: "no-cache" });
    if (!res.ok) return null;
    const parsed = BlocklistSchema.safeParse(await res.json());
    return parsed.success ? new Set(parsed.data.blocked.map((b) => b.sha256)) : null;
  } catch {
    return null;
  }
}

/**
 * このゲームを表示しないか (リストが読めなければ false)
 * スキーマに通らないゲーム (エディタで読み込む作りかけのファイルなど) はキーを作れないので false
 */
export async function isGameBlocked(game: GameDefinition, list: Set<string> | null): Promise<boolean> {
  if (!list || list.size === 0) return false;
  try {
    return list.has(await gameKey(game));
  } catch {
    return false;
  }
}

/**
 * エディタのメニュー「JSONを読み込んで編集」で開くゲームを、表示しないリストと照らし合わせる
 * (2026-12-04 オーナー決定：全範囲レビューで見つかった抜け道をふさぐ。注意画面は出さない)
 */
export async function isImportedGameBlocked(game: GameDefinition, fetchFn: typeof fetch = fetch): Promise<boolean> {
  return isGameBlocked(game, await loadBlocklist(fetchFn));
}
