import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { GameDefinitionSchema, type GameDefinition } from "../src/schemas/game.js";
import { buildShareHash, decodeShareHash, encodeShareHash, parseGameFromHash } from "../src/serializer/index.js";
import { checkForEditor, createEditorStore, validateGame } from "../src/editor/store/index.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { createAction, createTrigger, defaultTargetValue } from "../src/editor/logic/defaults.js";

/** スイカ割り (cnt_clicks は 0〜10、Suika は3コマ) を書き換えて使う */
function modified(mutate: (g: GameDefinition) => void): GameDefinition {
  const game = structuredClone(watermelonBashGame);
  mutate(game);
  return game;
}

/** カウンタの範囲を決め、目標値を「ちょうど」のきっかけと時間切れの判定の両方に入れる */
function withTarget(target: number, min = 2, max = 8): GameDefinition {
  return modified((g) => {
    Object.assign(g.counters[0]!, { min, max, initialValue: min });
    g.events = [
      {
        id: "ev_reach",
        name: "到達",
        targetObjectId: null,
        trigger: { type: "COUNTER_REACHED", counterId: "cnt_clicks", targetValue: target },
        conditions: [],
        actions: [{ type: "GAME_CLEAR" }],
      },
    ];
    g.rules.timeUpRule = { type: "COUNTER_CHECK", counterId: "cnt_clicks", threshold: target, comparison: ">=" };
  });
}

const TARGET_PATHS = [
  ["events", 0, "trigger", "targetValue"],
  ["rules", "timeUpRule", "threshold"],
];

function withFrame(frameIndex: number): GameDefinition {
  return modified((g) => {
    g.events = [
      {
        id: "ev_frame",
        name: "コマ",
        targetObjectId: "obj_watermelon",
        trigger: { type: "MOUSE_DOWN" },
        conditions: [],
        actions: [{ type: "CHANGE_ANIMATION", targetObjectId: "obj_watermelon", frameIndex }],
      },
    ];
  });
}

const blankGame = () =>
  modified((g) => {
    g.metadata.title = "   ";
    g.metadata.author = "\u3000";
    g.rules.instruction = " \u3000 ";
  });

describe("エディタの検査: 目標値の範囲", () => {
  it("最小値・最大値ちょうどは通る", () => {
    expect(validateGame(withTarget(2))).toEqual([]);
    expect(validateGame(withTarget(8))).toEqual([]);
  });

  it.each([1, 9])("範囲の1つ外 (%i) は、きっかけと時間切れの判定の両方がエラー", (target) => {
    const issues = validateGame(withTarget(target));
    expect(issues.map((i) => i.path)).toEqual(TARGET_PATHS);
    for (const issue of issues) {
      expect(issueMessage(issue)).toBe("目標値は、カウンタ「たたいた数」の最小値2から最大値8までの間にしてください");
    }
  });

  it("カウンタがないときは、参照切れだけを出す", () => {
    const game = withTarget(999);
    game.counters = [];
    expect(checkForEditor(game)).toEqual([]);
    expect(validateGame(game).map((i) => i.path.at(-1))).toEqual(["counterId", "counterId"]);
  });

  it("最小値が最大値より大きいときは、目標値のエラーを重ねない", () => {
    const game = withTarget(999, 8, 2);
    expect(checkForEditor(game)).toEqual([]);
    expect(validateGame(game).map(issueMessage)).toContain("最小値は最大値以下にしてください");
  });

  it("整数でない範囲外の値は、同じ欄の指摘を二重に出さない", () => {
    const paths = validateGame(withTarget(99.5)).map((i) => JSON.stringify(i.path));
    expect(paths).toHaveLength(2);
    expect(new Set(paths).size).toBe(2);
  });
});

describe("エディタの検査: コマ番号", () => {
  it("最後のコマは通り、コマ数以上はエラー", () => {
    expect(validateGame(withFrame(2))).toEqual([]);
    const issues = validateGame(withFrame(3));
    expect(issues.map((i) => i.path)).toEqual([["events", 0, "actions", 0, "frameIndex"]]);
    expect(issueMessage(issues[0]!)).toBe("このスプライトは3コマしかありません。1〜3コマ目を選んでください");
  });

  it("コマを消すと、そのコマを指す動作がエラーになり、取り消すと消える", () => {
    const store = createEditorStore(withFrame(2));
    store.getState().edit((d) => void d.assets.sprites[0]!.frames.pop());
    expect(store.getState().issues.map(issueMessage)).toEqual(["このスプライトは2コマしかありません。1〜2コマ目を選んでください"]);
    store.getState().undo();
    expect(store.getState().issues).toEqual([]);
    store.getState().redo();
    expect(store.getState().issues).toHaveLength(1);
  });

  it("コマ番号がスキーマの範囲も超えるときは、指摘は1件だけ", () => {
    expect(validateGame(withFrame(4))).toHaveLength(1);
  });
});

describe("エディタの検査: 空白だけの文字", () => {
  it("半角・全角の空白だけのタイトル・作者・指示文はエラー", () => {
    expect(validateGame(blankGame()).map(issueMessage)).toEqual([
      "タイトルを入力してください",
      "作者を入力してください",
      "指示文を入力してください",
    ]);
  });

  it("日本語の文や、前後に空白がある文は通る", () => {
    const game = modified((g) => {
      g.metadata.title = "　すいか　わり ";
      g.metadata.author = "名無し";
      g.rules.instruction = "たたけ！";
    });
    expect(validateGame(game)).toEqual([]);
  });

  it("空文字や長すぎる空白は、同じ欄の指摘を二重に出さない", () => {
    const empty = modified((g) => void (g.metadata.title = ""));
    expect(validateGame(empty)).toHaveLength(1);
    const long = modified((g) => void (g.metadata.title = " ".repeat(31)));
    expect(validateGame(long)).toHaveLength(1);
  });
});

describe("エディタの検査: 壊れたデータ", () => {
  it.each([
    null,
    undefined,
    1,
    "x",
    [],
    {},
    { metadata: null, rules: null, counters: [null], objects: [null], events: [null], assets: null },
    { events: [{ trigger: null, actions: [null] }], rules: { timeUpRule: null }, assets: { sprites: [null] } },
    {
      objects: [{ id: "o", spriteId: "s" }],
      assets: { sprites: [{ id: "s", frames: null }] },
      events: [{ actions: [{ type: "CHANGE_ANIMATION", targetObjectId: "o", frameIndex: 3 }] }],
    },
  ])("例外を投げない (%#)", (data) => {
    expect(() => checkForEditor(data)).not.toThrow();
  });
});

describe("配布済みの共有URLの保護", () => {
  it.each([
    ["目標値が範囲外", () => withTarget(999)],
    ["ないコマを指す", () => withFrame(3)],
    ["空白だけの文字", blankGame],
  ])("エディタの検査に触れるゲーム (%s) も、スキーマと共有URLの復号は通る", async (_, make) => {
    const game = make();
    expect(checkForEditor(game).length).toBeGreaterThan(0);
    expect(GameDefinitionSchema.safeParse(game).success).toBe(true);
    const fromG = await decodeShareHash(await encodeShareHash(game));
    const fromGame = parseGameFromHash(buildShareHash(game));
    for (const decoded of [fromG, fromGame]) {
      expect(decoded?.metadata.title).toBe(game.metadata.title);
      expect(decoded?.rules).toEqual(game.rules);
      expect(decoded?.events).toHaveLength(game.events.length);
    }
  });

  it.each([watermelonBashGame, trashSortingGame, dodgeRockGame])("サンプル $metadata.title はエディタの検査で0件", (game) => {
    expect(checkForEditor(game)).toEqual([]);
    expect(validateGame(game)).toEqual([]);
  });
});

describe("追加した直後にエラーにならない既定値", () => {
  it.each([
    [0, 99, 10],
    [0, 5, 5],
    [20, 30, 20],
    [10, 10, 10],
    [0, 0, 0],
    [8, 2, 10],
  ])("目標値の既定値は10を範囲に収める (min %i, max %i → %i)", (min, max, expected) => {
    const game = modified((g) => void Object.assign(g.counters[0]!, { min, max }));
    expect(defaultTargetValue(game, "cnt_clicks")).toBe(expected);
    expect(createTrigger("COUNTER_REACHED", game, null)).toMatchObject({ targetValue: expected });
  });

  it("カウンタがなければ10", () => {
    expect(defaultTargetValue(watermelonBashGame, "cnt_ghost")).toBe(10);
  });

  it.each([1, 2])("%iコマのスプライトに「コマを切り替える」を足してもエラーにならない", (count) => {
    const game = modified((g) => {
      g.assets.sprites[0]!.frames = g.assets.sprites[0]!.frames.slice(0, count) as never;
      g.events = [];
    });
    const action = createAction("CHANGE_ANIMATION", game, "obj_watermelon");
    expect(action).toMatchObject({ frameIndex: count === 1 ? 0 : 1 });
    game.events.push({
      id: "ev_a",
      name: "a",
      targetObjectId: "obj_watermelon",
      trigger: { type: "MOUSE_DOWN" },
      conditions: [],
      actions: [action],
    });
    expect(validateGame(game)).toEqual([]);
  });
});
