import type { GameDefinition } from "../../schemas/game.js";
import type { Action, Condition, GameEvent, Trigger } from "../../schemas/event.js";

export type TriggerType = Trigger["type"];
export type ConditionType = Condition["type"];
export type ActionType = Action["type"];
export type Movement = Extract<Action, { type: "MOVE" }>["movement"];
export type MoveType = Movement["moveType"];

/** 対象オブジェクトが必要なきっかけ (マウス・ドラッグ・ドロップ・衝突) */
export const TRIGGERS_WITH_TARGET: ReadonlySet<TriggerType> = new Set<TriggerType>([
  "MOUSE_DOWN",
  "MOUSE_HOLD",
  "MOUSE_UP",
  "DRAGGING",
  "DROP",
  "COLLISION",
]);

/** 毎フレーム続けて起きるきっかけ (移動がずっと続く) */
export const CONTINUOUS_TRIGGERS: ReadonlySet<TriggerType> = new Set<TriggerType>(["TICK", "MOUSE_HOLD", "DRAGGING"]);

/** 新しいきっかけ・カウンタ判定の目標値の既定値 */
const DEFAULT_TARGET_VALUE = 10;

export function firstObjectId(game: GameDefinition): string {
  return game.objects[0]?.id ?? "";
}

/** 指定したもの以外の先頭のオブジェクト (なければ空欄) */
export function otherObjectId(game: GameDefinition, excludeId: string | null): string {
  return game.objects.find((o) => o.id !== excludeId)?.id ?? "";
}

export function firstCounterId(game: GameDefinition): string {
  return game.counters[0]?.id ?? "";
}

/**
 * カウンタの目標値の既定値。基本は10で、そのカウンタの最小値〜最大値に収める (選んだ直後にエラーにならないように)
 * カウンタがない・最小値と最大値が逆のときは10のまま
 */
export function defaultTargetValue(game: GameDefinition, counterId: string): number {
  const counter = game.counters.find((c) => c.id === counterId);
  if (!counter || !(counter.min <= counter.max)) return DEFAULT_TARGET_VALUE;
  return Math.max(counter.min, Math.min(counter.max, DEFAULT_TARGET_VALUE));
}

/** オブジェクトのスプライトのコマ数 (オブジェクトかスプライトが見つからなければ null) */
export function frameCountOf(game: GameDefinition, objectId: string): number | null {
  const obj = game.objects.find((o) => o.id === objectId);
  const sprite = obj && game.assets.sprites.find((s) => s.id === obj.spriteId);
  return sprite ? sprite.frames.length : null;
}

/**
 * きっかけの既定値。target は対象オブジェクト (相手・落とす先を選ぶのに使う)
 */
export function createTrigger(type: TriggerType, game: GameDefinition, target: string | null): Trigger {
  switch (type) {
    case "DROP":
    case "COLLISION":
      return { type, withObjectId: otherObjectId(game, target) };
    case "COUNTER_REACHED": {
      const counterId = firstCounterId(game);
      return { type, counterId, targetValue: defaultTargetValue(game, counterId) };
    }
    default:
      return { type };
  }
}

/**
 * きっかけを切り替えたあとのイベント
 * 追加の欄は既定値で作り直し、対象オブジェクトは新しいきっかけでも使うなら残す (使わないなら null)
 */
export function switchTrigger(
  event: GameEvent,
  type: TriggerType,
  game: GameDefinition
): Pick<GameEvent, "trigger" | "targetObjectId"> {
  if (!TRIGGERS_WITH_TARGET.has(type)) {
    return { trigger: createTrigger(type, game, null), targetObjectId: null };
  }
  const target = event.targetObjectId ?? firstObjectId(game);
  return { trigger: createTrigger(type, game, target), targetObjectId: target };
}

/**
 * 条件の既定値。objectId は優先して当てはめるオブジェクト (イベントの対象など)
 */
export function createCondition(type: ConditionType, game: GameDefinition, objectId: string | null): Condition {
  const obj = objectId ?? firstObjectId(game);
  switch (type) {
    case "COUNTER_CHECK":
      return { type, counterId: firstCounterId(game), operator: ">=", value: DEFAULT_TARGET_VALUE };
    case "OBJECT_STATE":
      return { type, objectId: obj, property: "visible", expected: true };
    case "OBJECT_POSITION":
      return { type, objectId: obj, axis: "y", operator: ">=", value: 135 };
  }
}

/** 動き方の既定値 */
export function createMovement(moveType: MoveType): Movement {
  switch (moveType) {
    case "LINEAR":
      return { moveType, speed: 3, angleDeg: 90, wrap: false };
    case "HOMING":
      return { moveType, targetId: "MOUSE", speed: 8 };
    case "WANDER":
      return { moveType, speed: 2 };
  }
}

/**
 * 動作の既定値。objectId は優先して当てはめるオブジェクト (イベントの対象など)
 */
export function createAction(type: ActionType, game: GameDefinition, objectId: string | null): Action {
  const obj = objectId ?? firstObjectId(game);
  switch (type) {
    case "MOVE":
      return { type, targetObjectId: obj, movement: createMovement("LINEAR") };
    case "SET_VISIBILITY":
      return { type, targetObjectId: obj, visible: false };
    case "CHANGE_ANIMATION":
      // ふつうは2コマ目。1コマしかないスプライトなら1コマ目 (追加した直後にエラーにならないように)
      return { type, targetObjectId: obj, frameIndex: frameCountOf(game, obj) === 1 ? 0 : 1 };
    case "PLAY_ANIMATION":
      return { type, targetObjectId: obj };
    case "CHANGE_SCALE":
      return { type, targetObjectId: obj, scaleX: 1.5, scaleY: 1.5 };
    case "PLAY_SE":
      return { type, soundId: game.assets.soundEffects[0]?.id ?? "" };
    case "MODIFY_COUNTER":
      return { type, counterId: firstCounterId(game), operation: "ADD", value: 1 };
    case "GAME_CLEAR":
    case "GAME_FAIL":
      return { type };
  }
}

/**
 * 「カスタム」で作る空のイベント:「クリックしたとき (対象) → 隠す」
 * いきなりクリア・ミスにならない、無害な組み合わせにする
 */
export function createCustomEvent(id: string, game: GameDefinition, target: string | null): GameEvent {
  const obj = target ?? firstObjectId(game);
  return {
    id,
    name: "新しいイベント",
    targetObjectId: obj,
    trigger: { type: "MOUSE_DOWN" },
    conditions: [],
    actions: [{ type: "SET_VISIBILITY", targetObjectId: obj, visible: false }],
  };
}

/**
 * 配列の要素を1つ上下に動かした新しい配列 (範囲外なら null)
 */
export function moveIndex<T>(list: readonly T[], index: number, delta: -1 | 1): T[] | null {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return null;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item as T);
  return next;
}
