import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import { EditorStoreContext } from "../src/editor/store/hooks.js";
import { CUSTOM_TEMPLATE } from "../src/editor/logic/templates.js";
import { addBlockedReason, addEvent, editEvent } from "../src/editor/tabs/logic/eventActions.js";
import { addObject, createObject, createObjectFor, MAX_OBJECTS } from "../src/editor/tabs/objects/objectActions.js";
import { ObjectSelectField } from "../src/editor/tabs/logic/ObjectSelectField.js";
import { CREATE_NEW_VALUE } from "../src/editor/fields/CreatableSelectField.js";

/** オブジェクトが1つと、それを対象にしたイベントが1つあるゲーム */
function storeWithEvent() {
  const store = createEditorStore(createEmptyGame("game_test"));
  createObject(store);
  const eventId = addEvent(store, CUSTOM_TEMPLATE, null)!;
  return { store, eventId };
}

describe("改善案#003: ロジックから、ないオブジェクトをその場で作る", () => {
  it("作ったオブジェクトがその欄に入り、選択中のイベントはそのまま", () => {
    const { store, eventId } = storeWithEvent();
    const id = createObjectFor(store, (newId, key) =>
      editEvent(store, eventId, (d) => void (d.targetObjectId = newId), { coalesceKey: key })
    )!;
    const { game, selection, issues } = store.getState();
    expect(game.objects.map((o) => o.id)).toContain(id);
    expect(game.events[0]!.targetObjectId).toBe(id);
    expect(selection).toEqual({ collection: "events", id: eventId });
    expect(issues).toEqual([]);
  });

  it("作るのと欄に入れるのは、取り消し1回でまとめて戻る", () => {
    const { store, eventId } = storeWithEvent();
    const before = store.getState().game;
    createObjectFor(store, (newId, key) => editEvent(store, eventId, (d) => void (d.targetObjectId = newId), { coalesceKey: key }));
    store.getState().undo();
    expect(store.getState().game).toEqual(before);
    // 次の編集は別の取り消し単位になる
    editEvent(store, eventId, (d) => void (d.name = "あとの編集"));
    store.getState().undo();
    expect(store.getState().game.events[0]!.name).not.toBe("あとの編集");
  });

  it("スプライトがなければ仮スプライトも作り、それも同じ取り消しで戻る", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    expect(store.getState().game.assets.sprites).toHaveLength(0);
    createObjectFor(store, () => {});
    expect(store.getState().game.assets.sprites).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().game.assets.sprites).toHaveLength(0);
    expect(store.getState().game.objects).toHaveLength(0);
  });

  it("上限（32個）では作らず、欄も変えない", () => {
    const store = createEditorStore(structuredClone(watermelonBashGame));
    while (store.getState().game.objects.length < MAX_OBJECTS) createObject(store);
    const pastLength = store.getState().past.length;
    let assigned = false;
    expect(createObjectFor(store, () => void (assigned = true))).toBeNull();
    expect(assigned).toBe(false);
    expect(store.getState().past).toHaveLength(pastLength);
  });

  it("オブジェクトタブの「追加」はこれまでどおり、作ったオブジェクトを選ぶ", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addObject(store)!;
    expect(store.getState().selection).toEqual({ collection: "objects", id });
  });

  it("オブジェクトが0個のときの「オブジェクトを置く」で、イベントを追加できるようになる", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    expect(addBlockedReason(store)).toBe("先にオブジェクトを置いてください");
    createObject(store);
    expect(addBlockedReason(store)).toBeNull();
    expect(store.getState().selection).toBeNull();
  });

  it("「新しく作る」の選択肢の値は、オブジェクトのIDとして使えない文字を含む（IDと重ならない）", () => {
    const game = structuredClone(watermelonBashGame);
    game.objects[0]!.id = CREATE_NEW_VALUE;
    expect(validateGame(game).some((i) => i.path.join(".") === "objects.0.id")).toBe(true);
  });

  it("選択欄の最後に「＋ 新しいオブジェクトを作る」を出し、上限では出さない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const render = () =>
      renderToString(
        React.createElement(
          EditorStoreContext.Provider,
          { value: store },
          React.createElement(ObjectSelectField, {
            store,
            game: store.getState().game,
            label: "対象",
            value: "",
            path: ["events", 0, "targetObjectId"],
            onChange: () => {},
          })
        )
      );
    expect(render()).toContain("＋ 新しいオブジェクトを作る");
    while (store.getState().game.objects.length < MAX_OBJECTS) createObject(store);
    expect(render()).not.toContain("＋ 新しいオブジェクトを作る");
  });
});
