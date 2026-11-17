import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import type { GameDefinition } from "../src/schemas/game.js";
import type { Action, GameEvent } from "../src/schemas/event.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import {
  createAction,
  createCondition,
  createMovement,
  moveIndex,
  switchTrigger,
  type ActionType,
  type ConditionType,
  type TriggerType,
} from "../src/editor/logic/defaults.js";
import {
  ACTION_OPTIONS,
  CONDITION_OPTIONS,
  describeAction,
  describeCondition,
  describeTrigger,
  directionLabel,
  summarizeEvent,
  TRIGGER_OPTIONS,
} from "../src/editor/logic/describe.js";
import { CUSTOM_TEMPLATE, EVENT_TEMPLATES } from "../src/editor/logic/templates.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { addBlockedReason, addEvent, moveAction, moveEvent, removeAction } from "../src/editor/tabs/logic/eventActions.js";
import { eventInvolvesObject } from "../src/editor/tabs/logic/EventList.js";
import { addCounter, addObject } from "../src/editor/tabs/objects/objectActions.js";

/** オブジェクト2つ・カウンタ1つ・効果音1つを持つ空のゲーム */
function sampleStore() {
  const store = createEditorStore(createEmptyGame("game_test"));
  addObject(store);
  addObject(store);
  addCounter(store);
  store.getState().addItem("soundEffects", { name: "ピコ" });
  return store;
}

function withEvent(game: GameDefinition, event: GameEvent): GameDefinition {
  return { ...game, events: [...game.events, event] };
}

describe("ロジック: 日本語の文での表示", () => {
  const game = watermelonBashGame;

  it("きっかけを文にする", () => {
    expect(describeTrigger({ type: "MOUSE_DOWN" }, "obj_watermelon", game)).toBe("Watermelonをクリックしたとき");
    expect(describeTrigger({ type: "COUNTER_REACHED", counterId: "cnt_clicks", targetValue: 10 }, null, game)).toBe(
      "たたいた数がちょうど10になったとき"
    );
    expect(describeTrigger({ type: "TICK" }, null, game)).toBe("ずっと（毎フレーム）");
    expect(describeTrigger({ type: "COLLISION", withObjectId: "obj_ghost" }, "obj_watermelon", game)).toBe(
      "Watermelonがobj_ghost（見つかりません）にぶつかったとき"
    );
    expect(describeTrigger({ type: "MOUSE_DOWN" }, "", game)).toBe("（未選択）をクリックしたとき");
  });

  it("条件を文にする", () => {
    expect(describeCondition({ type: "COUNTER_CHECK", counterId: "cnt_clicks", operator: ">=", value: 5 }, game)).toBe(
      "もし たたいた数が5以上なら"
    );
    expect(describeCondition({ type: "OBJECT_STATE", objectId: "obj_watermelon", property: "visible", expected: false }, game)).toBe(
      "もし Watermelonが見えていないなら"
    );
    expect(describeCondition({ type: "OBJECT_POSITION", objectId: "obj_watermelon", axis: "y", operator: "<", value: 100 }, game)).toBe(
      "もし WatermelonのYが100より小さいなら"
    );
  });

  it("動作と動き方を文にする", () => {
    expect(describeAction({ type: "MODIFY_COUNTER", counterId: "cnt_clicks", operation: "ADD", value: 1 }, game)).toBe("たたいた数に1を足す");
    expect(describeAction({ type: "MODIFY_COUNTER", counterId: "cnt_clicks", operation: "SET", value: 0 }, game)).toBe("たたいた数を0にする");
    expect(
      describeAction({ type: "MOVE", targetObjectId: "obj_watermelon", movement: { moveType: "LINEAR", speed: 3, angleDeg: 90, wrap: false } }, game)
    ).toBe("Watermelonを下へ速さ3で動かす");
    expect(
      describeAction({ type: "MOVE", targetObjectId: "obj_watermelon", movement: { moveType: "HOMING", targetId: "MOUSE", speed: 8 } }, game)
    ).toBe("Watermelonをマウスへ速さ8で追いかけさせる");
    expect(describeAction({ type: "CHANGE_ANIMATION", targetObjectId: "obj_watermelon", frameIndex: 0 }, game)).toBe("Watermelonを1コマ目で止める");
    expect(describeAction({ type: "GAME_CLEAR" }, game)).toBe("クリアにする（「クリア！」）");
    expect(describeAction({ type: "GAME_FAIL", message: "あたった！" }, game)).toBe("ミスにする（「あたった！」）");
    expect(describeAction({ type: "PLAY_SE", soundId: "se_none" }, game)).toBe("効果音「se_none（見つかりません）」を鳴らす");
  });

  it("4方向以外の向きは角度で表す", () => {
    expect(directionLabel(270)).toBe("上");
    expect(directionLabel(360)).toBe("右");
    expect(directionLabel(45)).toBe("45度の向き");
  });

  it("サンプル3種のすべてのイベントを文にでき、「undefined」を含まない", () => {
    for (const g of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      for (const ev of g.events) {
        const text = [summarizeEvent(ev, g), ...ev.conditions.map((c) => describeCondition(c, g)), ...ev.actions.map((a) => describeAction(a, g))].join(" ");
        expect(text).not.toMatch(/undefined|見つかりません|未選択/);
      }
    }
  });

  it("選択肢はスキーマの種類をすべて含む", () => {
    expect(TRIGGER_OPTIONS).toHaveLength(11);
    expect(CONDITION_OPTIONS).toHaveLength(3);
    expect(ACTION_OPTIONS).toHaveLength(9);
  });
});

describe("ロジック: 既定値", () => {
  const store = sampleStore();
  const game = store.getState().game;
  const [obj1, obj2] = game.objects;
  const base: GameEvent = {
    id: "ev_test",
    name: "テスト",
    targetObjectId: obj1!.id,
    trigger: { type: "MOUSE_DOWN" },
    conditions: [],
    actions: [{ type: "GAME_CLEAR" }],
  };

  it("どのきっかけに切り替えても、参照先があればスキーマ検査を通る", () => {
    for (const { type } of TRIGGER_OPTIONS) {
      const next = { ...base, ...switchTrigger(base, type as TriggerType, game) };
      const issues = validateGame(withEvent(game, next));
      if (type === "GAME_CLEARED" || type === "GAME_FAILED") {
        // 動作「クリアにする」は、クリア・ミスのあとでは使えないのでエラーになる (2026-11-17)
        expect(issues.map((i) => i.params?.kind), type).toEqual(["resultAction"]);
      } else {
        expect(issues, type).toEqual([]);
      }
    }
  });

  it("対象オブジェクトは、使うきっかけなら残し、使わないきっかけなら null にする", () => {
    expect(switchTrigger(base, "COLLISION", game)).toEqual({
      trigger: { type: "COLLISION", withObjectId: obj2!.id },
      targetObjectId: obj1!.id,
    });
    expect(switchTrigger(base, "TICK", game).targetObjectId).toBeNull();
    expect(switchTrigger({ ...base, targetObjectId: null }, "MOUSE_UP", game).targetObjectId).toBe(obj1!.id);
  });

  it("どの条件・動作・動き方の既定値もスキーマ検査を通る", () => {
    for (const { type } of CONDITION_OPTIONS) {
      const ev = { ...base, conditions: [createCondition(type as ConditionType, game, obj1!.id)] };
      expect(validateGame(withEvent(game, ev)), type).toEqual([]);
    }
    for (const { type } of ACTION_OPTIONS) {
      const ev = { ...base, actions: [createAction(type as ActionType, game, obj1!.id)] };
      expect(validateGame(withEvent(game, ev)), type).toEqual([]);
    }
    for (const moveType of ["LINEAR", "HOMING", "WANDER"] as const) {
      const action: Action = { type: "MOVE", targetObjectId: obj1!.id, movement: createMovement(moveType) };
      expect(validateGame(withEvent(game, { ...base, actions: [action] })), moveType).toEqual([]);
    }
  });

  it("要素を1つ上下に動かす。範囲外なら null", () => {
    expect(moveIndex(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveIndex(["a", "b", "c"], 0, -1)).toBeNull();
    expect(moveIndex(["a", "b", "c"], 2, 1)).toBeNull();
  });
});

describe("ロジック: ひな形とカスタム", () => {
  it("オブジェクト・カウンタがあれば、どのひな形もスキーマ検査を通る", () => {
    for (const t of [...EVENT_TEMPLATES, CUSTOM_TEMPLATE]) {
      const store = sampleStore();
      addEvent(store, t, null);
      expect(store.getState().issues, t.id).toEqual([]);
    }
  });

  it("ひな形は5種と「カスタム」", () => {
    expect(EVENT_TEMPLATES.map((t) => t.label)).toEqual([
      "クリックしたら数える",
      "ずっと落ちてくる",
      "マウスについてくる",
      "ぶつかったらミス",
      "ドロップしたらクリア",
    ]);
    expect(CUSTOM_TEMPLATE.label).toBe("カスタム");
  });

  it("「カスタム」は「クリックしたとき → 隠す」で、いきなりクリアにならない", () => {
    const store = sampleStore();
    const id = addEvent(store, CUSTOM_TEMPLATE, null);
    const ev = store.getState().game.events.find((e) => e.id === id)!;
    expect(ev.trigger.type).toBe("MOUSE_DOWN");
    expect(ev.actions).toEqual([{ type: "SET_VISIBILITY", targetObjectId: ev.targetObjectId, visible: false }]);
    expect(store.getState().selection).toEqual({ collection: "events", id });
  });

  it("絞り込み中のオブジェクトを対象に当てはめる", () => {
    const store = sampleStore();
    const second = store.getState().game.objects[1]!.id;
    addEvent(store, EVENT_TEMPLATES[0]!, second);
    expect(store.getState().game.events[0]!.targetObjectId).toBe(second);
  });

  it("当てはめるカウンタがなければ空欄のまま作り、「選んでください」のエラーになる", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    addObject(store);
    addEvent(store, EVENT_TEMPLATES[0]!, null);
    const messages = store.getState().issues.map(issueMessage);
    expect(messages).toContain("カウンタを選んでください");
  });

  it("オブジェクトがなければ追加できない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    expect(addBlockedReason(store)).toBe("先にオブジェクトを置いてください");
    expect(addEvent(store, CUSTOM_TEMPLATE, null)).toBeNull();
    expect(store.getState().game.events).toEqual([]);
  });
});

describe("ロジック: 並べ替えと削除", () => {
  it("イベントを上下に動かし、取り消し1回で戻る", () => {
    const store = sampleStore();
    const a = addEvent(store, EVENT_TEMPLATES[0]!, null)!;
    const b = addEvent(store, EVENT_TEMPLATES[1]!, null)!;
    moveEvent(store, b, -1);
    expect(store.getState().game.events.map((e) => e.id)).toEqual([b, a]);
    store.getState().undo();
    expect(store.getState().game.events.map((e) => e.id)).toEqual([a, b]);
  });

  it("動作を上下に動かし、最後の1つは消さない", () => {
    const store = sampleStore();
    const id = addEvent(store, EVENT_TEMPLATES[4]!, null)!; // 隠す → クリア
    moveAction(store, id, 1, -1);
    const ev = () => store.getState().game.events.find((e) => e.id === id)!;
    expect(ev().actions.map((a) => a.type)).toEqual(["GAME_CLEAR", "SET_VISIBILITY"]);
    removeAction(store, id, 0);
    removeAction(store, id, 0);
    expect(ev().actions.map((a) => a.type)).toEqual(["SET_VISIBILITY"]);
  });

  it("絞り込み: 対象・相手・動作の対象のどれかに入っていれば関係ありとする", () => {
    const ev = dodgeRockGame.events.find((e) => e.trigger.type === "COLLISION")!;
    expect(eventInvolvesObject(ev, ev.targetObjectId!)).toBe(true);
    if (ev.trigger.type === "COLLISION") expect(eventInvolvesObject(ev, ev.trigger.withObjectId)).toBe(true);
    expect(eventInvolvesObject(ev, "obj_nothing")).toBe(false);
  });
});

describe("ロジック: エラー文の日本語化", () => {
  it("イベント関連の項目を日本語にする", () => {
    const game = structuredClone(watermelonBashGame);
    const ev = game.events[1]!;
    ev.actions = [];
    ev.name = "あ".repeat(51);
    const messages = validateGame(game).map(issueMessage);
    expect(messages).toContain("動作は1個以上必要です");
    expect(messages).toContain("名前は50文字以内にしてください");
  });

  it("結果メッセージの文字数超過を出す", () => {
    const game = structuredClone(watermelonBashGame);
    game.events[0]!.actions = [{ type: "GAME_CLEAR", message: "あ".repeat(31) }];
    expect(validateGame(game).map(issueMessage)).toContain("メッセージは30文字以内にしてください");
  });
});
