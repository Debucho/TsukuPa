import type { Draft } from "immer";
import LZString from "lz-string";
import { buildShareHash, URL_HASH_KEY } from "../../../serializer/index.js";
import type { GameDefinition } from "../../../schemas/game.js";
import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore, EditOptions } from "../../store/store.js";
import { createDefaultItem, generateId } from "../../store/collections.js";
import { decodeFrame, emptyFrame, encodeFrame } from "../../pixel/frame.js";
import { normalizePalette } from "../../pixel/palette.js";
import { moveIndex } from "../../logic/defaults.js";

/** スプライトとコマの上限 (スキーマと同じ) */
export const MAX_SPRITES = 32;
export const MAX_FRAMES = 4;

/**
 * 編集できる形にそろえる: パレットを16色 (色0は透明) に、コマを16進数の文字列にする
 * そのスプライトを最初に編集したときに、編集と同じ1回の操作の中で行う (docs/editor/module4-design.md §4 ③)
 */
function prepare(sprite: Draft<Sprite>): void {
  sprite.palette = normalizePalette(sprite.palette);
  sprite.frames = sprite.frames.map((f) => (typeof f === "string" ? f.toLowerCase() : encodeFrame(decodeFrame(f))));
}

/** 指定したスプライトだけを変更する (編集できる形にそろえてから) */
export function editSprite(
  store: EditorStore,
  id: string,
  recipe: (sprite: Draft<Sprite>) => void,
  opts?: EditOptions
): void {
  store.getState().edit((draft) => {
    const sprite = draft.assets.sprites.find((s) => s.id === id);
    if (!sprite) return;
    prepare(sprite);
    recipe(sprite);
  }, opts);
}

/** 新しいスプライト (透明の1コマ、名前は「スプライトN」) を追加して選び、IDを返す */
export function addSprite(store: EditorStore): string | null {
  const { game, edit } = store.getState();
  if (game.assets.sprites.length >= MAX_SPRITES) return null;
  const id = generateId("sprites", game.assets.sprites.map((s) => s.id));
  const sprite: Sprite = {
    ...createDefaultItem("sprites", id, game),
    name: `スプライト${game.assets.sprites.length + 1}`,
    frames: [emptyFrame()],
  };
  edit((draft) => void draft.assets.sprites.push(sprite));
  store.getState().select({ collection: "sprites", id });
  return id;
}

/** コマの絵を置き換える */
export function setFramePixels(
  store: EditorStore,
  id: string,
  frameIndex: number,
  pixels: readonly number[],
  opts?: EditOptions
): void {
  editSprite(
    store,
    id,
    (sprite) => {
      if (frameIndex >= 0 && frameIndex < sprite.frames.length) sprite.frames[frameIndex] = encodeFrame(pixels);
    },
    opts
  );
}

/** コマを複製して、いまのコマのすぐ後ろに足す。新しいコマの番号を返す (上限なら null) */
export function duplicateFrame(store: EditorStore, id: string, frameIndex: number): number | null {
  const sprite = store.getState().game.assets.sprites.find((s) => s.id === id);
  if (!sprite || sprite.frames.length >= MAX_FRAMES) return null;
  editSprite(store, id, (s) => {
    const copy = s.frames[frameIndex] ?? emptyFrame();
    s.frames.splice(frameIndex + 1, 0, copy);
  });
  return frameIndex + 1;
}

/** コマを消す (最後の1つは消さない) */
export function removeFrame(store: EditorStore, id: string, frameIndex: number): void {
  editSprite(store, id, (s) => {
    if (s.frames.length > 1) s.frames.splice(frameIndex, 1);
  });
}

/** コマを左右に動かす */
export function moveFrame(store: EditorStore, id: string, frameIndex: number, delta: -1 | 1): void {
  editSprite(store, id, (s) => {
    const next = moveIndex(s.frames, frameIndex, delta);
    if (next) s.frames = next;
  });
}

/**
 * このスプライトを使うオブジェクトへの「コマを切り替える」の数
 * コマの削除・並べ替えでコマ番号がずれるので、確認を出すのに使う
 */
export function frameSwitchUsage(game: GameDefinition, spriteId: string): number {
  const objectIds = new Set(game.objects.filter((o) => o.spriteId === spriteId).map((o) => o.id));
  let count = 0;
  for (const ev of game.events) {
    for (const a of ev.actions) {
      if (a.type === "CHANGE_ANIMATION" && objectIds.has(a.targetObjectId)) count++;
    }
  }
  return count;
}

/** 共有URLの長さがこれを超えたら注意を出す (docs/editor/module4-design.md §4 ⑥) */
export const SHARE_URL_WARN_LENGTH = 20000;

/**
 * 共有URLの長さの目安 (ページのURL＋#game=...)
 * buildShareHash はスキーマ検査に通らないゲーム (入力のエラーがある間) で例外を投げるので、
 * そのときは検査せずに同じ方法で圧縮した長さを目安にする (バグ#001: 描画中の例外で画面が消えた)
 */
export function shareUrlLength(game: GameDefinition, pageUrl: string): number {
  const base = pageUrl.split("#")[0] ?? "";
  try {
    return base.length + buildShareHash(game).length;
  } catch {
    return base.length + `#${URL_HASH_KEY}=`.length + LZString.compressToEncodedURIComponent(JSON.stringify(game)).length;
  }
}
