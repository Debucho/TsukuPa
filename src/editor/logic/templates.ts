import type { GameDefinition } from "../../schemas/game.js";
import type { GameEvent } from "../../schemas/event.js";
import { createCustomEvent, firstCounterId, firstObjectId, otherObjectId } from "./defaults.js";

/**
 * 新しいイベントのひな形と「カスタム」(docs/editor/module3-design.md §4 ②)
 * 当てはめるオブジェクト・カウンタがなければ空欄のまま作り、エラーで知らせる
 */
export interface EventTemplate {
  id: string;
  label: string;
  description: string;
  build(id: string, game: GameDefinition, target: string | null): GameEvent;
}

export const EVENT_TEMPLATES: EventTemplate[] = [
  {
    id: "click-count",
    label: "クリックしたら数える",
    description: "クリックするたびにカウンタに1を足す",
    build: (id, game, target) => {
      const obj = target ?? firstObjectId(game);
      return {
        id,
        name: "クリックしたら数える",
        targetObjectId: obj,
        trigger: { type: "MOUSE_DOWN" },
        conditions: [],
        actions: [{ type: "MODIFY_COUNTER", counterId: firstCounterId(game), operation: "ADD", value: 1 }],
      };
    },
  },
  {
    id: "fall",
    label: "ずっと落ちてくる",
    description: "下へ動き続け、画面の外に出たら上から出てくる",
    build: (id, game, target) => ({
      id,
      name: "ずっと落ちてくる",
      targetObjectId: null,
      trigger: { type: "TICK" },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: target ?? firstObjectId(game),
          movement: { moveType: "LINEAR", speed: 3, angleDeg: 90, wrap: true },
        },
      ],
    }),
  },
  {
    id: "follow-mouse",
    label: "マウスについてくる",
    description: "マウスのいる場所へ動き続ける",
    build: (id, game, target) => ({
      id,
      name: "マウスについてくる",
      targetObjectId: null,
      trigger: { type: "TICK" },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: target ?? firstObjectId(game),
          movement: { moveType: "HOMING", targetId: "MOUSE", speed: 8 },
        },
      ],
    }),
  },
  {
    id: "hit-fail",
    label: "ぶつかったらミス",
    description: "相手のオブジェクトにぶつかったらミスにする",
    build: (id, game, target) => {
      const obj = target ?? firstObjectId(game);
      return {
        id,
        name: "ぶつかったらミス",
        targetObjectId: obj,
        trigger: { type: "COLLISION", withObjectId: otherObjectId(game, obj) },
        conditions: [],
        actions: [{ type: "GAME_FAIL" }],
      };
    },
  },
  {
    id: "drop-clear",
    label: "ドロップしたらクリア",
    description: "相手のオブジェクトの上で離したら、隠してクリアにする",
    build: (id, game, target) => {
      const obj = target ?? firstObjectId(game);
      return {
        id,
        name: "ドロップしたらクリア",
        targetObjectId: obj,
        trigger: { type: "DROP", withObjectId: otherObjectId(game, obj) },
        conditions: [],
        actions: [{ type: "SET_VISIBILITY", targetObjectId: obj, visible: false }, { type: "GAME_CLEAR" }],
      };
    },
  },
];

/** 「カスタム」(空から作る) */
export const CUSTOM_TEMPLATE: EventTemplate = {
  id: "custom",
  label: "カスタム",
  description: "空から作る（クリックしたら隠す、から始める）",
  build: (id, game, target) => createCustomEvent(id, game, target),
};
