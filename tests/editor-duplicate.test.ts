import { describe, it, expect } from "vitest";
import { duplicateName } from "../src/editor/store/duplicate.js";
import { createEditorStore, type CollectionKey } from "../src/editor/store/index.js";

/** 途中で切れた絵文字 (対にならないサロゲート) があるか */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe("複製の名前", () => {
  it("連番を付け、すでにある名前は飛ばす", () => {
    expect(duplicateName("Watermelon", ["Watermelon"], 30)).toBe("Watermelon 2");
    expect(duplicateName("Watermelon 2", ["Watermelon", "Watermelon 2"], 30)).toBe("Watermelon 3");
    expect(duplicateName("Watermelon", ["Watermelon", "Watermelon 2", "Watermelon 3"], 30)).toBe("Watermelon 4");
  });

  it("長い名前は、番号ではなく元の名前を切る。重ならない", () => {
    const names = ["あ".repeat(30)];
    for (let i = 0; i < 31; i++) names.push(duplicateName(names.at(-1)!, names, 30));
    expect(new Set(names).size).toBe(32);
    expect(names.every((n) => n.length <= 30)).toBe(true);
    expect(names.at(-1)).toBe(`${"あ".repeat(27)} 32`);
  });

  it("絵文字の途中では切らない", () => {
    for (const source of ["\u{1F349}".repeat(15), "a" + "\u{1F349}".repeat(14)]) {
      const name = duplicateName(source, [source], 30);
      expect(name.length).toBeLessThanOrEqual(30);
      expect(name).not.toMatch(LONE_SURROGATE);
      expect(name.endsWith(" 2")).toBe(true);
    }
  });

  it("空白だけの名前はそのまま", () => {
    expect(duplicateName("  ", [], 30)).toBe("  ");
  });
});

describe("複製 (store)", () => {
  it("カウンタの名前は20文字まで", () => {
    const store = createEditorStore();
    const id = store.getState().addItem("counters", { label: "か".repeat(20) });
    store.getState().duplicateItem("counters", id);
    expect(store.getState().game.counters[1]!.label).toBe(`${"か".repeat(18)} 2`);
    expect(store.getState().issues).toEqual([]);
  });

  it.each(["objects", "counters", "events", "sprites", "soundEffects"] as CollectionKey[])(
    "%s は上限の長さの名前を複製してもエラーにならない",
    (collection) => {
      const store = createEditorStore();
      store.getState().addItem("sprites");
      store.getState().addItem("objects");
      const max = collection === "events" ? 50 : collection === "counters" ? 20 : 30;
      const key = collection === "counters" ? "label" : "name";
      const id = store.getState().addItem(collection, { [key]: "x".repeat(max) });
      const copy = store.getState().duplicateItem(collection, id);
      expect(copy).not.toBeNull();
      expect(store.getState().issues).toEqual([]);
    }
  );

  it.each([
    [240, 135, 256, 151],
    [480, 270, 464, 254],
    [464, 254, 480, 270],
    [465, 255, 449, 239],
    [0, 0, 16, 16],
  ])("オブジェクト (%i, %i) の複製は (%i, %i) で、元と重ならない", (x, y, nx, ny) => {
    const store = createEditorStore();
    store.getState().addItem("sprites");
    const id = store.getState().addItem("objects", { x, y });
    store.getState().duplicateItem("objects", id);
    expect(store.getState().game.objects[1]).toMatchObject({ x: nx, y: ny });
    expect(store.getState().issues).toEqual([]);
  });

  it("取り消しで複製が消え、やり直しで同じ内容が戻る", () => {
    const store = createEditorStore();
    store.getState().addItem("sprites");
    const id = store.getState().addItem("objects");
    store.getState().duplicateItem("objects", id);
    const after = store.getState().game;
    store.getState().undo();
    expect(store.getState().game.objects).toHaveLength(1);
    store.getState().redo();
    expect(store.getState().game).toEqual(after);
  });
});
