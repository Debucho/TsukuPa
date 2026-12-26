import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import { decodeFrame, emptyFrame, encodeFrame, indexOf, PIXEL_COUNT } from "../src/editor/pixel/frame.js";
import { floodFill, flipHorizontal, flipVertical, linePoints, paint, rectPoints, shift } from "../src/editor/pixel/tools.js";
import { DEFAULT_SPRITE_PALETTE, isNormalizedPalette, normalizePalette, TRANSPARENT_COLOR } from "../src/editor/pixel/palette.js";
import {
  addSprite,
  duplicateFrame,
  frameSwitchUsage,
  MAX_FRAMES,
  MAX_SPRITES,
  moveFrame,
  removeFrame,
  setFramePixels,
} from "../src/editor/tabs/sprites/spriteActions.js";
import { addObject } from "../src/editor/tabs/objects/objectActions.js";
import { frameCountOf } from "../src/editor/tabs/logic/ActionEditor.js";
import { findReferences } from "../src/editor/store/references.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { toColorInputValue } from "../src/editor/fields/Fields.js";

const blank = () => decodeFrame(emptyFrame());

describe("ドット絵: コマのデータ", () => {
  it("16進数の文字列と色番号の配列を読み、16進数の文字列（小文字）に書き出す", () => {
    const arr = Array.from({ length: PIXEL_COUNT }, (_, i) => i % 16);
    const encoded = encodeFrame(arr);
    expect(encoded).toHaveLength(PIXEL_COUNT);
    expect(encoded.slice(0, 16)).toBe("0123456789abcdef");
    expect(decodeFrame(encoded)).toEqual(arr);
    expect(decodeFrame(arr)).toEqual(arr);
    expect(decodeFrame("F".repeat(PIXEL_COUNT))[0]).toBe(15);
  });

  it("サンプル3種のコマは読み書きしても変わらない", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      for (const sprite of game.assets.sprites) {
        for (const frame of sprite.frames) {
          const asString = typeof frame === "string" ? frame.toLowerCase() : encodeFrame(frame);
          expect(encodeFrame(decodeFrame(frame))).toBe(asString);
        }
      }
    }
  });
});

describe("ドット絵: 道具", () => {
  it("線は両端を含み、斜めでも途切れない", () => {
    const pts = linePoints({ x: 0, y: 0 }, { x: 5, y: 3 });
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[pts.length - 1]).toEqual({ x: 5, y: 3 });
    for (let i = 1; i < pts.length; i++) {
      expect(Math.abs(pts[i]!.x - pts[i - 1]!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(pts[i]!.y - pts[i - 1]!.y)).toBeLessThanOrEqual(1);
    }
    expect(linePoints({ x: 3, y: 3 }, { x: 3, y: 3 })).toEqual([{ x: 3, y: 3 }]);
  });

  it("四角は枠だけか、中も塗るかを選べる。対角の順は問わない", () => {
    expect(rectPoints({ x: 2, y: 2 }, { x: 0, y: 0 }, false)).toHaveLength(8);
    expect(rectPoints({ x: 0, y: 0 }, { x: 2, y: 2 }, true)).toHaveLength(9);
  });

  it("範囲外のピクセルは塗らない", () => {
    const out = paint(blank(), [{ x: -1, y: 0 }, { x: 32, y: 0 }, { x: 0, y: 0 }], 3);
    expect(out.filter((c) => c === 3)).toHaveLength(1);
  });

  it("塗りつぶしは境界で止まり、同じ色なら変わらない", () => {
    // 縦の壁 (x=10) で左右を分ける
    const walled = paint(blank(), linePoints({ x: 10, y: 0 }, { x: 10, y: 31 }), 1);
    const filled = floodFill(walled, { x: 0, y: 0 }, 2);
    expect(filled[indexOf(9, 31)]).toBe(2);
    expect(filled[indexOf(10, 5)]).toBe(1);
    expect(filled[indexOf(11, 5)]).toBe(0);
    expect(floodFill(walled, { x: 10, y: 0 }, 1)).toEqual(walled);
  });

  it("反転とずらし（はみ出した分は反対側へ回り込む）", () => {
    const one = paint(blank(), [{ x: 0, y: 0 }], 5);
    expect(flipHorizontal(one)[indexOf(31, 0)]).toBe(5);
    expect(flipVertical(one)[indexOf(0, 31)]).toBe(5);
    expect(shift(one, -1, 0)[indexOf(31, 0)]).toBe(5);
    expect(shift(one, 0, 1)[indexOf(0, 1)]).toBe(5);
    expect(shift(shift(one, 3, 2), -3, -2)).toEqual(one);
  });
});

describe("ドット絵: パレット", () => {
  it("16色にそろえる。色0は透明にし、いまある色は変えず、足りない分だけ既定の色で埋める", () => {
    const out = normalizePalette(["#ff0000", "#111111", "#222222"]);
    expect(out).toHaveLength(16);
    expect(out[0]).toBe(TRANSPARENT_COLOR);
    expect(out.slice(1, 3)).toEqual(["#111111", "#222222"]);
    expect(out.slice(3)).toEqual(DEFAULT_SPRITE_PALETTE.slice(3));
    expect(isNormalizedPalette(out)).toBe(true);
  });

  it("サンプル3種のパレットの色0はすでに透明", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      for (const sprite of game.assets.sprites) expect(sprite.palette[0]).toBe(TRANSPARENT_COLOR);
    }
  });

  it("色選択欄には透明度の桁を捨てた #RRGGBB を渡す", () => {
    expect(toColorInputValue("#AABBCCDD")).toBe("#aabbcc");
    expect(toColorInputValue("#abcd")).toBe("#aabbcc");
    expect(toColorInputValue("red")).toBe("#000000");
  });
});

describe("ドット絵: スプライトの編集", () => {
  it("新しいスプライトは透明の1コマで、名前に番号が付き、スキーマ検査を通る", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addSprite(store)!;
    const sprite = store.getState().game.assets.sprites[0]!;
    expect(sprite).toMatchObject({ id, name: "スプライト1", frames: [emptyFrame()] });
    expect(isNormalizedPalette(sprite.palette)).toBe(true);
    expect(store.getState().selection).toEqual({ collection: "sprites", id });
    expect(store.getState().issues).toEqual([]);
  });

  it("最初に編集したときにパレットを16色にそろえ、配列のコマを文字列にする（取り消し1回で両方戻る）", () => {
    const game = structuredClone(watermelonBashGame);
    const sprite = game.assets.sprites[0]!;
    sprite.palette = sprite.palette.slice(0, 4);
    sprite.frames = [decodeFrame(sprite.frames[0]!), ...sprite.frames.slice(1)];
    const store = createEditorStore(game);
    setFramePixels(store, sprite.id, 1, paint(decodeFrame(sprite.frames[1]!), [{ x: 0, y: 0 }], 2));
    const edited = store.getState().game.assets.sprites[0]!;
    expect(edited.palette).toHaveLength(16);
    expect(edited.frames.every((f) => typeof f === "string")).toBe(true);
    expect(store.getState().issues).toEqual([]);
    store.getState().undo();
    expect(store.getState().game.assets.sprites[0]!.palette).toHaveLength(4);
    expect(Array.isArray(store.getState().game.assets.sprites[0]!.frames[0])).toBe(true);
  });

  it("同じキーで続けて描いた分（1回のドラッグ）は、取り消し1回で戻る", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addSprite(store)!;
    let pixels = blank();
    for (let x = 0; x < 5; x++) {
      pixels = paint(pixels, [{ x, y: 0 }], 2);
      setFramePixels(store, id, 0, pixels, { coalesceKey: "paint:test" });
    }
    store.getState().endCoalesce();
    expect(decodeFrame(store.getState().game.assets.sprites[0]!.frames[0]!).filter((c) => c === 2)).toHaveLength(5);
    store.getState().undo();
    expect(store.getState().game.assets.sprites[0]!.frames[0]).toBe(emptyFrame());
  });

  it("コマは4つまで足せ、最後の1つは消せない。並べ替えもできる", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addSprite(store)!;
    setFramePixels(store, id, 0, paint(blank(), [{ x: 0, y: 0 }], 1));
    expect(duplicateFrame(store, id, 0)).toBe(1);
    duplicateFrame(store, id, 1);
    duplicateFrame(store, id, 2);
    expect(duplicateFrame(store, id, 3)).toBeNull();
    const frames = () => store.getState().game.assets.sprites[0]!.frames;
    expect(frames()).toHaveLength(MAX_FRAMES);
    setFramePixels(store, id, 3, blank());
    moveFrame(store, id, 3, -1);
    expect(frames()[2]).toBe(emptyFrame());
    for (let i = 0; i < 5; i++) removeFrame(store, id, 0);
    expect(frames()).toHaveLength(1);
  });

  it("スプライトは上限まで追加できる", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    for (let i = 0; i < MAX_SPRITES; i++) addSprite(store);
    expect(addSprite(store)).toBeNull();
  });
});

describe("ドット絵: 参照と確認", () => {
  it("使われているスプライトは参照として見つかる", () => {
    const sprite = watermelonBashGame.assets.sprites[0]!;
    expect(findReferences(watermelonBashGame, "sprites", sprite.id).length).toBeGreaterThan(0);
  });

  it("「コマを切り替える」で使われているかを数える（コマ番号がずれる操作の確認用）", () => {
    const sprite = watermelonBashGame.assets.sprites[0]!;
    expect(frameSwitchUsage(watermelonBashGame, sprite.id)).toBeGreaterThan(0);
    expect(frameSwitchUsage(dodgeRockGame, dodgeRockGame.assets.sprites[0]!.id)).toBe(0);
  });

  it("オブジェクトのスプライトのコマ数を返す（存在しないコマの補助文用）", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const objId = addObject(store)!;
    expect(frameCountOf(store.getState().game, objId)).toBe(1);
    expect(frameCountOf(store.getState().game, "obj_none")).toBeNull();
  });
});

describe("ドット絵: エラー文", () => {
  it("パレットの色の形式違いと、名前の文字数超過を日本語で出す", () => {
    const game = structuredClone(watermelonBashGame);
    game.assets.sprites[0]!.palette[3] = "red";
    game.assets.sprites[0]!.name = "あ".repeat(31);
    const messages = validateGame(game).map(issueMessage);
    expect(messages).toContain("色は #RRGGBB か #RGB の形で入力してください（透明度を付けた #RRGGBBAA・#RGBA も使えます）");
    expect(messages).toContain("名前は30文字以内にしてください");
  });
});
