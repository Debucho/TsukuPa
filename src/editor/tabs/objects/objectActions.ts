import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore } from "../../store/store.js";
import { createDefaultItem, generateId } from "../../store/collections.js";

/** オブジェクト・カウンタの上限 (スキーマと同じ) */
export const MAX_OBJECTS = 32;
export const MAX_COUNTERS = 16;

/** 仮スプライトの名前と色 (パレットの番号。3 = 青) */
export const PLACEHOLDER_SPRITE_NAME = "仮スプライト";
const PLACEHOLDER_COLOR_INDEX = "3";

/**
 * オブジェクトを追加して新しいIDを返す (上限に達していれば null)
 * スプライトが1つもなければ単色の四角の仮スプライトも作り、同じ1回の操作として履歴に積む
 */
export function addObject(store: EditorStore): string | null {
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
  });
  store.getState().select({ collection: "objects", id: objectId });
  return objectId;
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
