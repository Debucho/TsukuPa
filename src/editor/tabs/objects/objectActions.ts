import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore, EditOptions } from "../../store/store.js";
import { createDefaultItem, generateId } from "../../store/collections.js";

/** オブジェクト・カウンタの上限 (スキーマと同じ) */
export const MAX_OBJECTS = 32;
export const MAX_COUNTERS = 16;

/** 仮スプライトの名前と色 (パレットの番号。3 = 青) */
export const PLACEHOLDER_SPRITE_NAME = "仮スプライト";
const PLACEHOLDER_COLOR_INDEX = "3";

/**
 * オブジェクトを追加して選択し、新しいIDを返す (上限に達していれば null)
 */
export function addObject(store: EditorStore): string | null {
  const id = createObject(store);
  if (id) store.getState().select({ collection: "objects", id });
  return id;
}

/**
 * オブジェクトを追加して新しいIDを返す。選択は変えない (上限に達していれば null)
 * スプライトが1つもなければ単色の四角の仮スプライトも作り、同じ1回の操作として履歴に積む
 */
export function createObject(store: EditorStore, opts?: EditOptions): string | null {
  const { game, edit } = store.getState();
  if (game.objects.length >= MAX_OBJECTS) return null;

  const objectId = generateId("objects", game.objects.map((o) => o.id));
  let sprite: Sprite | null = null;
  if (game.assets.sprites.length === 0) {
    const spriteId = generateId("sprites", []);
    sprite = {
      ...createDefaultItem("sprites", spriteId, game),
      name: PLACEHOLDER_SPRITE_NAME,
      frames: [PLACEHOLDER_COLOR_INDEX.repeat(1024)],
    };
  }

  const object = {
    ...createDefaultItem("objects", objectId, game),
    name: `オブジェクト${game.objects.length + 1}`,
    spriteId: sprite?.id ?? game.assets.sprites[0]?.id ?? "",
  };

  edit((draft) => {
    if (sprite) draft.assets.sprites.push(sprite);
    draft.objects.push(object);
  }, opts);
  return objectId;
}

/**
 * オブジェクトを作り、その場の欄に入れる (改善案#003)。作るのと入れるのは取り消し1回で戻る
 * assign には、同じ取り消し単位にまとめるための coalesceKey を渡すので、欄の変更はそれを付けて編集する
 */
export function createObjectFor(store: EditorStore, assign: (id: string, coalesceKey: string) => void): string | null {
  const coalesceKey = `create-object:${Date.now()}:${Math.random()}`;
  const id = createObject(store, { coalesceKey });
  if (id) assign(id, coalesceKey);
  store.getState().endCoalesce();
  return id;
}

/**
 * カウンタを追加して新しいIDを返す (上限に達していれば null)
 */
export function addCounter(store: EditorStore): string | null {
  const { game, addItem } = store.getState();
  if (game.counters.length >= MAX_COUNTERS) return null;
  const id = addItem("counters", { label: `カウンタ${game.counters.length + 1}` });
  store.getState().select({ collection: "counters", id });
  return id;
}
