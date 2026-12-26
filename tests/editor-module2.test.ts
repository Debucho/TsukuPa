import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { GameDefinitionSchema } from "../src/schemas/game.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import {
  clientToStage,
  dragPosition,
  nudgePosition,
  resizeFromCorner,
  scaleCollider,
  snapValue,
} from "../src/editor/stage/geometry.js";
import { fieldKey, issueMessage } from "../src/editor/i18n/issueMessages.js";
import { addCounter, addObject, MAX_COUNTERS, MAX_OBJECTS, PLACEHOLDER_SPRITE_NAME } from "../src/editor/tabs/objects/objectActions.js";
import { parseNumberInput } from "../src/editor/fields/Fields.js";
import { frameToRgba } from "../src/runtime/graphics/sprite-texture.js";

describe("ステージ: 位置の計算", () => {
  it("拡大表示された画面座標をステージ座標 (480×270) に直す", () => {
    const rect = { left: 100, top: 50, width: 960, height: 540 };
    expect(clientToStage(100, 50, rect)).toEqual({ x: 0, y: 0 });
    expect(clientToStage(580, 320, rect)).toEqual({ x: 240, y: 135 });
    expect(clientToStage(1060, 590, rect)).toEqual({ x: 480, y: 270 });
  });

  it("ドラッグ後の位置は整数に丸め、ステージの範囲に収める", () => {
    expect(dragPosition({ x: 100, y: 100 }, { dx: 10.4, dy: -3.6 }, false)).toEqual({ x: 110, y: 96 });
    expect(dragPosition({ x: 10, y: 260 }, { dx: -50, dy: 50 }, false)).toEqual({ x: 0, y: 270 });
  });

  it("Shift を押している間は 8px のマス目に吸着する", () => {
    expect(snapValue(13, true)).toBe(16);
    expect(snapValue(11, true)).toBe(8);
    expect(snapValue(11.6, false)).toBe(12);
    expect(dragPosition({ x: 100, y: 100 }, { dx: 5, dy: 1 }, true)).toEqual({ x: 104, y: 104 });
  });

  it("矢印キーで1px、Shift+矢印で8px動かす。矢印以外は無視する", () => {
    expect(nudgePosition({ x: 10, y: 10 }, "ArrowRight", false)).toEqual({ x: 11, y: 10 });
    expect(nudgePosition({ x: 10, y: 10 }, "ArrowUp", true)).toEqual({ x: 10, y: 2 });
    expect(nudgePosition({ x: 2, y: 10 }, "ArrowLeft", true)).toEqual({ x: 0, y: 10 });
    expect(nudgePosition({ x: 10, y: 10 }, "a", false)).toBeNull();
  });
});

describe("ステージ: 拡大縮小", () => {
  const start = { x: 100, y: 100, width: 32, height: 32 }; // 左上 (84,84)、右下 (116,116)

  it("右下の角を動かすと、左上の角を固定したまま大きくなる", () => {
    const box = resizeFromCorner(start, "se", { dx: 16, dy: 8 }, false);
    expect(box).toEqual({ x: 108, y: 104, width: 48, height: 40 });
    expect(box.x - box.width / 2).toBe(84);
    expect(box.y - box.height / 2).toBe(84);
  });

  it("左上の角を動かすと、右下の角を固定したまま変わる", () => {
    const box = resizeFromCorner(start, "nw", { dx: -16, dy: 8 }, false);
    expect(box).toEqual({ x: 92, y: 104, width: 48, height: 24 });
    expect(box.x + box.width / 2).toBe(116);
    expect(box.y + box.height / 2).toBe(116);
  });

  it("右上・左下の角も反対側の角を固定する", () => {
    const ne = resizeFromCorner(start, "ne", { dx: 8, dy: -8 }, false);
    expect([ne.x - ne.width / 2, ne.y + ne.height / 2]).toEqual([84, 116]);
    const sw = resizeFromCorner(start, "sw", { dx: -8, dy: 8 }, false);
    expect([sw.x + sw.width / 2, sw.y - sw.height / 2]).toEqual([116, 84]);
  });

  it("1px より小さくはならず、Shift のときは大きさを 8px 単位にする", () => {
    expect(resizeFromCorner(start, "se", { dx: -100, dy: -100 }, false)).toMatchObject({ width: 1, height: 1 });
    expect(resizeFromCorner(start, "se", { dx: 5, dy: 3 }, true)).toMatchObject({ width: 40, height: 32 });
  });

  it("当たり判定を見た目の倍率に合わせて変える (整数に丸める)", () => {
    const collider = { offsetX: 4, offsetY: 2, width: 24, height: 30 };
    expect(scaleCollider(collider, { width: 32, height: 32 }, { width: 64, height: 16 })).toEqual({
      offsetX: 8,
      offsetY: 1,
      width: 48,
      height: 15,
    });
  });
});

describe("エラー文の日本語化", () => {
  const messagesOf = (mutate: (g: ReturnType<typeof createEmptyGame>) => void) => {
    const game = createEmptyGame("game_test");
    mutate(game);
    return validateGame(game).map(issueMessage);
  };

  it("文字数の超過・未入力を項目名付きで出す", () => {
    expect(messagesOf((g) => (g.metadata.title = "あ".repeat(31)))).toEqual(["タイトルは30文字以内にしてください"]);
    expect(messagesOf((g) => (g.metadata.author = ""))).toEqual(["作者を入力してください"]);
    expect(messagesOf((g) => (g.rules.instruction = "あ".repeat(21)))).toEqual(["指示文は20文字以内にしてください"]);
  });

  it("数値の範囲外・整数でない値を出す", () => {
    expect(messagesOf((g) => (g.metadata.timeLimitSeconds = 16))).toEqual(["制限時間は15以下にしてください"]);
    expect(messagesOf((g) => (g.metadata.timeLimitSeconds = 2.5))).toEqual(["制限時間は整数にしてください"]);
  });

  it("背景色の形式違いを出す", () => {
    expect(messagesOf((g) => (g.metadata.backgroundColor = "red"))).toEqual(["背景色は #RRGGBB か #RGB の形で入力してください"]);
  });

  it("オブジェクトとカウンタの項目も日本語にする", () => {
    const game = structuredClone(watermelonBashGame);
    game.objects[0]!.x = 500;
    game.counters[0]!.min = 50;
    game.counters[0]!.max = 10;
    const messages = validateGame(game).map(issueMessage);
    expect(messages).toContain("Xは480以下にしてください");
    expect(messages).toContain("最小値は最大値以下にしてください");
  });

  it("参照切れはスキーマの params から種類と対象を読む", () => {
    const messages = messagesOf((g) => {
      g.rules.timeUpRule = { type: "COUNTER_CHECK", counterId: "cnt_ghost", threshold: 1, comparison: ">=" };
    });
    expect(messages).toEqual(["カウンタが見つかりません（消されたようです）。選び直してください"]);
  });

  it("選ぶ欄が空のときは「選んでください」と出す", () => {
    const messages = messagesOf((g) => {
      g.rules.timeUpRule = { type: "COUNTER_CHECK", counterId: "", threshold: 1, comparison: ">=" };
    });
    expect(messages[0]).toBe("判定に使うカウンタを選んでください");
  });

  it("対応表にないエラーは元の英語文をそのまま出す", () => {
    expect(issueMessage({ path: ["events", 0, "trigger", "type"], message: "Invalid discriminator value", code: "invalid_union_discriminator" })).toBe(
      "Invalid discriminator value"
    );
  });

  it("パスの番号を * に置き換えて対応表を引く", () => {
    expect(fieldKey(["objects", 3, "collider", "width"])).toBe("objects.*.collider.width");
  });
});

describe("スキーマ: 参照切れの params", () => {
  it("参照切れのエラーに種類と対象を持たせ、英語の文は変えない", () => {
    const game = structuredClone(watermelonBashGame);
    game.objects[0]!.spriteId = "spr_ghost";
    const result = GameDefinitionSchema.safeParse(game);
    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((i) => i.path.join(".") === "objects.0.spriteId");
    expect(issue?.message).toBe("Referenced sprite ID 'spr_ghost' does not exist in assets.sprites");
    expect(issue && "params" in issue ? issue.params : undefined).toEqual({
      kind: "missingRef",
      refType: "sprite",
      id: "spr_ghost",
    });
  });
});

describe("オブジェクトとカウンタの追加", () => {
  it("スプライトがないときは仮スプライトを作って割り当て、エラーにならない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addObject(store);
    const { game, issues, selection } = store.getState();
    expect(game.assets.sprites).toHaveLength(1);
    expect(game.assets.sprites[0]!.name).toBe(PLACEHOLDER_SPRITE_NAME);
    expect(game.objects[0]).toMatchObject({ id, name: "オブジェクト1", spriteId: game.assets.sprites[0]!.id });
    expect(issues).toEqual([]);
    expect(selection).toEqual({ collection: "objects", id });
  });

  it("取り消し1回でオブジェクトと仮スプライトの両方が消える", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    addObject(store);
    store.getState().undo();
    expect(store.getState().game.objects).toEqual([]);
    expect(store.getState().game.assets.sprites).toEqual([]);
  });

  it("2つ目以降は既存の先頭スプライトを割り当て、仮スプライトは増やさない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    addObject(store);
    addObject(store);
    const { game } = store.getState();
    expect(game.assets.sprites).toHaveLength(1);
    expect(game.objects[1]).toMatchObject({ name: "オブジェクト2", spriteId: game.assets.sprites[0]!.id });
  });

  it("仮スプライトは単色の四角 (全ピクセルが同じ不透明色)", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    addObject(store);
    const sprite = store.getState().game.assets.sprites[0]!;
    const rgba = frameToRgba(sprite.frames[0]!, sprite.palette);
    const first = Array.from(rgba.slice(0, 4));
    expect(first[3]).toBe(255);
    for (let i = 0; i < rgba.length; i += 4) {
      expect(Array.from(rgba.slice(i, i + 4))).toEqual(first);
    }
  });

  it("上限に達したら追加しない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    for (let i = 0; i < MAX_OBJECTS; i++) addObject(store);
    expect(addObject(store)).toBeNull();
    expect(store.getState().game.objects).toHaveLength(MAX_OBJECTS);

    for (let i = 0; i < MAX_COUNTERS; i++) addCounter(store);
    expect(addCounter(store)).toBeNull();
    expect(store.getState().game.counters.map((c) => c.label).slice(0, 2)).toEqual(["カウンタ1", "カウンタ2"]);
    expect(store.getState().issues).toEqual([]);
  });
});

describe("数値欄", () => {
  it("入力途中 (空欄・「-」だけ) は反映しない", () => {
    expect(parseNumberInput("")).toBeNull();
    expect(parseNumberInput("-")).toBeNull();
    expect(parseNumberInput("abc")).toBeNull();
    expect(parseNumberInput("-12")).toBe(-12);
    expect(parseNumberInput("500")).toBe(500);
  });
});
