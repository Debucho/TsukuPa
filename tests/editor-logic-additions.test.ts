import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import type { GameEvent } from "../src/schemas/event.js";
import type { Counter } from "../src/schemas/counter.js";
import { LogicEvaluator, type EvaluatorContext } from "../src/runtime/engine/evaluator.js";
import { createRuntimeObject } from "../src/runtime/engine/game-engine.js";
import type { RuntimeGameObject } from "../src/runtime/types.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import { EditorStoreContext } from "../src/editor/store/hooks.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { tabForPath } from "../src/editor/issueLocation.js";
import { actionOptionsFor, describeAction, describeTrigger } from "../src/editor/logic/describe.js";
import { addEvent, editEvent } from "../src/editor/tabs/logic/eventActions.js";
import { CUSTOM_TEMPLATE } from "../src/editor/logic/templates.js";
import { createCounter, createCounterFor, createObject, MAX_COUNTERS } from "../src/editor/tabs/objects/objectActions.js";
import { LogicTab } from "../src/editor/tabs/logic/LogicTab.js";
import { ObjectsTab } from "../src/editor/tabs/objects/ObjectsTab.js";
import { CounterSelectField } from "../src/editor/tabs/logic/ObjectSelectField.js";

const watermelon = () => structuredClone(watermelonBashGame);
const objectId = watermelonBashGame.objects[0]!.id;

/** プレイ中のオブジェクトとカウンタ (評価器に渡す) */
function runtimeContext(game = watermelon()): EvaluatorContext & { objects: Map<string, RuntimeGameObject> } {
  const objects = new Map(game.objects.map((o) => [o.id, createRuntimeObject(o)]));
  const counters = new Map<string, { value: number; config: Counter }>(game.counters.map((c) => [c.id, { value: c.initialValue, config: c }]));
  return {
    objects,
    counters,
    input: { x: 0, y: 0, isDown: false, wasDown: false, downThisFrame: false, upThisFrame: false, draggedObjectId: null, dragOffsetX: 0, dragOffsetY: 0 },
    isGameStartFrame: false,
    onPlaySE: () => {},
    onGameClear: () => {},
    onGameFail: () => {},
  } as EvaluatorContext & { objects: Map<string, RuntimeGameObject> };
}

const resultEvent = (trigger: "GAME_CLEARED" | "GAME_FAILED", actions: GameEvent["actions"]): GameEvent => ({
  id: `ev_${trigger.toLowerCase()}`,
  name: "結果",
  targetObjectId: null,
  trigger: { type: trigger },
  conditions: [],
  actions,
});

/** タブを文字列に描画する (サーバー描画では zustand が最初の状態を読むので、いまの状態を読ませる) */
function renderWithStore(store: ReturnType<typeof createEditorStore>, element: React.ReactElement): string {
  store.getInitialState = store.getState;
  return renderToString(React.createElement(EditorStoreContext.Provider, { value: store }, element));
}

describe("A. きっかけ「クリアしたとき」「ミスしたとき」", () => {
  it("見た目に効く動作だけならスキーマ検査を通る", () => {
    const game = watermelon();
    game.events.push(
      resultEvent("GAME_CLEARED", [
        { type: "SET_VISIBILITY", targetObjectId: objectId, visible: false },
        { type: "CHANGE_ANIMATION", targetObjectId: objectId, frameIndex: 1 },
        { type: "PLAY_ANIMATION", targetObjectId: objectId },
        { type: "CHANGE_SCALE", targetObjectId: objectId, scaleX: 2, scaleY: 2 },
        { type: "PLAY_SE", soundId: game.assets.soundEffects[0]!.id },
      ])
    );
    expect(validateGame(game)).toEqual([]);
  });

  it("動く・カウンタ・クリア・ミスはエラーにし、日本語で知らせる", () => {
    const game = watermelon();
    game.events.push(resultEvent("GAME_FAILED", [{ type: "GAME_CLEAR" }, { type: "MODIFY_COUNTER", counterId: game.counters[0]!.id, operation: "ADD", value: 1 }]));
    const issues = validateGame(game);
    const at = game.events.length - 1;
    expect(issues.map((i) => i.path.join("."))).toEqual([`events.${at}.actions.0.type`, `events.${at}.actions.1.type`]);
    expect(issueMessage(issues[0]!)).toBe("「クリアしたとき」「ミスしたとき」では使えない動作です。ほかの動作に変えてください");
  });

  it("エディタの動作の選択肢は、きっかけに合わせて絞る（いま選ばれている動作は残す）", () => {
    expect(actionOptionsFor("GAME_CLEARED").map((o) => o.value)).toEqual([
      "SET_VISIBILITY",
      "CHANGE_ANIMATION",
      "PLAY_ANIMATION",
      "CHANGE_SCALE",
      "PLAY_SE",
    ]);
    expect(actionOptionsFor("GAME_CLEARED", "MOVE").map((o) => o.value)).toContain("MOVE");
    expect(actionOptionsFor("MOUSE_DOWN")).toHaveLength(9);
    expect(describeTrigger({ type: "GAME_CLEARED" }, null, watermelon())).toBe("クリアしたとき");
    expect(describeTrigger({ type: "GAME_FAILED" }, null, watermelon())).toBe("ミスしたとき");
  });

  it("プレイ中の判定では起きず、クリアのときは「クリアしたとき」だけを1回実行する", () => {
    const ctx = runtimeContext();
    const events = [
      resultEvent("GAME_CLEARED", [{ type: "SET_VISIBILITY", targetObjectId: objectId, visible: false }]),
      resultEvent("GAME_FAILED", [{ type: "CHANGE_SCALE", targetObjectId: objectId, scaleX: 3, scaleY: 3 }]),
    ];
    LogicEvaluator.evaluateFrame(events, ctx);
    expect(ctx.objects.get(objectId)!.visible).toBe(true);

    LogicEvaluator.evaluateResult(events, "CLEAR", ctx);
    expect(ctx.objects.get(objectId)!.visible).toBe(false);
    expect(ctx.objects.get(objectId)!.scaleX).toBe(1);
  });

  it("ミスのときは「ミスしたとき」だけを実行し、条件も判定する", () => {
    const ctx = runtimeContext();
    const counterId = watermelonBashGame.counters[0]!.id;
    const failEvent: GameEvent = {
      ...resultEvent("GAME_FAILED", [{ type: "CHANGE_SCALE", targetObjectId: objectId, scaleX: 3, scaleY: 3 }]),
      conditions: [{ type: "COUNTER_CHECK", counterId, operator: ">=", value: 5 }],
    };
    LogicEvaluator.evaluateResult([failEvent], "FAIL", ctx);
    expect(ctx.objects.get(objectId)!.scaleX).toBe(1); // 条件を満たさない
    ctx.counters.get(counterId)!.value = 5;
    LogicEvaluator.evaluateResult([failEvent], "FAIL", ctx);
    expect(ctx.objects.get(objectId)!.scaleX).toBe(3);
  });

  it("データにほかの動作が混ざっていても、実行エンジンは見た目に効く動作だけを実行する", () => {
    let cleared = false;
    const ctx = { ...runtimeContext(), onGameClear: () => void (cleared = true) };
    LogicEvaluator.evaluateResult(
      [resultEvent("GAME_CLEARED", [{ type: "GAME_CLEAR" }, { type: "SET_VISIBILITY", targetObjectId: objectId, visible: false }])],
      "CLEAR",
      ctx
    );
    expect(cleared).toBe(false);
    expect(ctx.objects.get(objectId)!.visible).toBe(false);
  });
});

describe("B. カウンタをロジックタブへ", () => {
  it("カウンタのエラーはロジックタブへ案内する", () => {
    expect(tabForPath(["counters", 0, "label"])).toBe("logic");
  });

  it("ロジックタブにカウンタの欄があり、オブジェクトタブにはない", () => {
    const store = createEditorStore(watermelon());
    const logic = renderWithStore(store, React.createElement(LogicTab));
    expect(logic).toContain("カウンタ");
    expect(logic).toContain(watermelonBashGame.counters[0]!.label);
    const objects = renderWithStore(store, React.createElement(ObjectsTab, { onEditSprite: () => {} }));
    expect(objects).not.toContain("counter-table-title");
  });

  it("カウンタを選ぶ欄で作って入れ、取り消し1回で戻る", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    createObject(store);
    const eventId = addEvent(store, CUSTOM_TEMPLATE, null)!;
    editEvent(store, eventId, (d) => void (d.trigger = { type: "COUNTER_REACHED", counterId: "", targetValue: 3 }));
    const before = store.getState().game;

    const id = createCounterFor(store, (newId, key) =>
      editEvent(store, eventId, (d) => void (d.trigger.type === "COUNTER_REACHED" && (d.trigger.counterId = newId)), { coalesceKey: key })
    )!;
    const { game, selection, issues } = store.getState();
    expect(game.counters.map((c) => c.id)).toEqual([id]);
    expect(game.counters[0]!.label).toBe("カウンタ1");
    expect(game.events[0]!.trigger).toMatchObject({ counterId: id });
    expect(selection).toEqual({ collection: "events", id: eventId });
    expect(issues).toEqual([]);

    store.getState().undo();
    expect(store.getState().game).toEqual(before);
  });

  it("上限（16個）では「＋ 新しいカウンタを作る」を出さない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const render = () =>
      renderWithStore(
        store,
        React.createElement(CounterSelectField, { store, game: store.getState().game, label: "カウンタ", value: "", path: ["rules", "timeUpRule", "counterId"], onChange: () => {} })
      );
    expect(render()).toContain("＋ 新しいカウンタを作る");
    while (store.getState().game.counters.length < MAX_COUNTERS) createCounter(store);
    expect(render()).not.toContain("＋ 新しいカウンタを作る");
  });
});

describe("C. アニメーションの再生と停止", () => {
  it("「コマを切り替えて止める」で止め、「アニメーションを再生する」で回り始める", () => {
    const ctx = runtimeContext();
    LogicEvaluator.evaluateFrame(
      [{ ...resultEvent("GAME_CLEARED", []), trigger: { type: "TICK" }, actions: [{ type: "CHANGE_ANIMATION", targetObjectId: objectId, frameIndex: 1 }] }],
      ctx
    );
    expect(ctx.objects.get(objectId)!).toMatchObject({ currentFrameIndex: 1, animationLocked: true });
    LogicEvaluator.evaluateFrame(
      [{ ...resultEvent("GAME_CLEARED", []), trigger: { type: "TICK" }, actions: [{ type: "PLAY_ANIMATION", targetObjectId: objectId }] }],
      ctx
    );
    expect(ctx.objects.get(objectId)!).toMatchObject({ currentFrameIndex: 1, animationLocked: false });
  });

  it("「アニメーションを最初は止めておく」なら、1コマ目で止まった状態で始まる", () => {
    const game = watermelon();
    expect(createRuntimeObject(game.objects[0]!).animationLocked).toBe(false);
    game.objects[0]!.startAnimationStopped = true;
    expect(validateGame(game)).toEqual([]);
    expect(createRuntimeObject(game.objects[0]!)).toMatchObject({ currentFrameIndex: 0, animationLocked: true });
  });

  it("動作の文で、止まることと再生することが分かる", () => {
    const game = watermelon();
    expect(describeAction({ type: "CHANGE_ANIMATION", targetObjectId: objectId, frameIndex: 0 }, game)).toMatch(/1コマ目で止める$/);
    expect(describeAction({ type: "PLAY_ANIMATION", targetObjectId: objectId }, game)).toMatch(/のアニメーションを再生する$/);
  });
});
