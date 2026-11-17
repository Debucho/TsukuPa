import type { GameDefinition } from "../../schemas/game.js";
import { RESULT_ACTION_TYPES, RESULT_TRIGGER_TYPES } from "../../schemas/event.js";
import type { Action, ComparisonOperator, Condition, GameEvent, Trigger } from "../../schemas/event.js";
import type { ActionType, ConditionType, Movement, MoveType, TriggerType } from "./defaults.js";

/**
 * イベントを日本語の文にする (画面を持たない関数)
 * 一覧の要約・編集欄の見出し・テストで使う
 */

/** きっかけの表示名と分類 (選択肢の並び順) */
export const TRIGGER_OPTIONS: { type: TriggerType; label: string; group: string }[] = [
  { type: "MOUSE_DOWN", label: "クリックしたとき", group: "マウス" },
  { type: "MOUSE_HOLD", label: "長押ししている間", group: "マウス" },
  { type: "MOUSE_UP", label: "離したとき", group: "マウス" },
  { type: "DRAGGING", label: "ドラッグしている間", group: "マウス" },
  { type: "DROP", label: "ドロップしたとき", group: "マウス" },
  { type: "COLLISION", label: "ぶつかったとき", group: "ぶつかる" },
  { type: "COUNTER_REACHED", label: "カウンタがちょうど○になったとき", group: "カウンタ" },
  { type: "GAME_START", label: "ゲームが始まったとき", group: "時間" },
  { type: "TICK", label: "ずっと（毎フレーム）", group: "時間" },
  { type: "GAME_CLEARED", label: "クリアしたとき", group: "結果" },
  { type: "GAME_FAILED", label: "ミスしたとき", group: "結果" },
];

export const CONDITION_OPTIONS: { type: ConditionType; label: string }[] = [
  { type: "COUNTER_CHECK", label: "カウンタの値" },
  { type: "OBJECT_STATE", label: "見えているか" },
  { type: "OBJECT_POSITION", label: "位置" },
];

export const ACTION_OPTIONS: { type: ActionType; label: string }[] = [
  { type: "MOVE", label: "動かす" },
  { type: "SET_VISIBILITY", label: "見せる／隠す" },
  { type: "CHANGE_ANIMATION", label: "コマを切り替えて止める" },
  { type: "PLAY_ANIMATION", label: "アニメーションを再生する" },
  { type: "CHANGE_SCALE", label: "大きさを変える" },
  { type: "PLAY_SE", label: "効果音を鳴らす" },
  { type: "MODIFY_COUNTER", label: "カウンタを変える" },
  { type: "GAME_CLEAR", label: "クリアにする" },
  { type: "GAME_FAIL", label: "ミスにする" },
];

/**
 * きっかけに合う動作の選択肢。「クリアしたとき」「ミスしたとき」では、一瞬で見た目に表れる動作だけ
 * current (いま選ばれている動作) は、合わなくても残す (エラーとして見せるため)
 */
export function actionOptionsFor(trigger: TriggerType, current?: ActionType): { value: string; label: string }[] {
  return ACTION_OPTIONS.filter((o) => !RESULT_TRIGGER_TYPES.has(trigger) || RESULT_ACTION_TYPES.has(o.type) || o.type === current).map(
    (o) => ({ value: o.type, label: o.label })
  );
}

export const MOVE_OPTIONS: { type: MoveType; label: string }[] = [
  { type: "LINEAR", label: "まっすぐ" },
  { type: "HOMING", label: "追いかける" },
  { type: "WANDER", label: "うろうろ" },
];

/** 比べ方の表示 (「5以上」のように値のあとに付ける) */
export const OPERATOR_LABELS: Record<ComparisonOperator, string> = {
  "==": "と同じ",
  "!=": "と違う",
  ">=": "以上",
  "<=": "以下",
  ">": "より大きい",
  "<": "より小さい",
};

/** よく使う向き (角度 → 表示) */
export const DIRECTIONS: { angle: number; label: string; arrow: string }[] = [
  { angle: 0, label: "右", arrow: "→" },
  { angle: 90, label: "下", arrow: "↓" },
  { angle: 180, label: "左", arrow: "←" },
  { angle: 270, label: "上", arrow: "↑" },
];

/** クリア・ミスのメッセージが空のときに実行エンジンが出す文 */
export const DEFAULT_CLEAR_MESSAGE = "クリア！";
export const DEFAULT_FAIL_MESSAGE = "しっぱい！";

const UNSET = "（未選択）";

function missing(id: string): string {
  return `${id}（見つかりません）`;
}

export function objectName(game: GameDefinition, id: string | null): string {
  if (!id) return UNSET;
  return game.objects.find((o) => o.id === id)?.name ?? missing(id);
}

export function counterName(game: GameDefinition, id: string): string {
  if (!id) return UNSET;
  return game.counters.find((c) => c.id === id)?.label ?? missing(id);
}

export function soundName(game: GameDefinition, id: string): string {
  if (!id) return UNSET;
  return game.assets.soundEffects.find((s) => s.id === id)?.name ?? missing(id);
}

/** 角度 → 向きの言葉 (4方向以外は「○度の向き」) */
export function directionLabel(angleDeg: number): string {
  const normalized = ((angleDeg % 360) + 360) % 360;
  return DIRECTIONS.find((d) => d.angle === normalized)?.label ?? `${angleDeg}度の向き`;
}

export function describeTrigger(trigger: Trigger, targetObjectId: string | null, game: GameDefinition): string {
  const target = objectName(game, targetObjectId);
  switch (trigger.type) {
    case "MOUSE_DOWN":
      return `${target}をクリックしたとき`;
    case "MOUSE_HOLD":
      return `${target}を長押ししている間`;
    case "MOUSE_UP":
      return `${target}の上で離したとき`;
    case "DRAGGING":
      return `${target}をドラッグしている間`;
    case "DROP":
      return `${target}を${objectName(game, trigger.withObjectId)}にドロップしたとき`;
    case "COLLISION":
      return `${target}が${objectName(game, trigger.withObjectId)}にぶつかったとき`;
    case "COUNTER_REACHED":
      return `${counterName(game, trigger.counterId)}がちょうど${trigger.targetValue}になったとき`;
    case "GAME_START":
      return "ゲームが始まったとき";
    case "TICK":
      return "ずっと（毎フレーム）";
    case "GAME_CLEARED":
      return "クリアしたとき";
    case "GAME_FAILED":
      return "ミスしたとき";
  }
}

export function describeCondition(condition: Condition, game: GameDefinition): string {
  switch (condition.type) {
    case "COUNTER_CHECK":
      return `もし ${counterName(game, condition.counterId)}が${condition.value}${OPERATOR_LABELS[condition.operator]}なら`;
    case "OBJECT_STATE":
      return `もし ${objectName(game, condition.objectId)}が${condition.expected ? "見えている" : "見えていない"}なら`;
    case "OBJECT_POSITION":
      return `もし ${objectName(game, condition.objectId)}の${condition.axis.toUpperCase()}が${condition.value}${OPERATOR_LABELS[condition.operator]}なら`;
  }
}

export function describeMovement(target: string, movement: Movement, game: GameDefinition): string {
  switch (movement.moveType) {
    case "LINEAR": {
      const wrap = movement.wrap ? "（画面外に出たら反対側から）" : "";
      return `${target}を${directionLabel(movement.angleDeg)}へ速さ${movement.speed}で動かす${wrap}`;
    }
    case "HOMING": {
      const goal = movement.targetId === "MOUSE" ? "マウス" : objectName(game, movement.targetId);
      return `${target}を${goal}へ速さ${movement.speed}で追いかけさせる`;
    }
    case "WANDER":
      return `${target}を速さ${movement.speed}でうろうろさせる`;
  }
}

export function describeAction(action: Action, game: GameDefinition): string {
  switch (action.type) {
    case "MOVE":
      return describeMovement(objectName(game, action.targetObjectId), action.movement, game);
    case "SET_VISIBILITY":
      return `${objectName(game, action.targetObjectId)}を${action.visible ? "見せる" : "隠す"}`;
    case "CHANGE_ANIMATION":
      return `${objectName(game, action.targetObjectId)}を${action.frameIndex + 1}コマ目で止める`;
    case "PLAY_ANIMATION":
      return `${objectName(game, action.targetObjectId)}のアニメーションを再生する`;
    case "CHANGE_SCALE":
      return `${objectName(game, action.targetObjectId)}の大きさを横${action.scaleX}倍・縦${action.scaleY}倍にする`;
    case "PLAY_SE":
      return `効果音「${soundName(game, action.soundId)}」を鳴らす`;
    case "MODIFY_COUNTER": {
      const name = counterName(game, action.counterId);
      if (action.operation === "ADD") return `${name}に${action.value}を足す`;
      if (action.operation === "SUB") return `${name}から${action.value}を引く`;
      return `${name}を${action.value}にする`;
    }
    case "GAME_CLEAR":
      return `クリアにする（「${action.message || DEFAULT_CLEAR_MESSAGE}」）`;
    case "GAME_FAIL":
      return `ミスにする（「${action.message || DEFAULT_FAIL_MESSAGE}」）`;
  }
}

/** 動作の短い名前 (一覧の要約用。例: 「数える」ではなく分類名) */
const ACTION_SHORT: Record<ActionType, string> = {
  MOVE: "動かす",
  SET_VISIBILITY: "見せる／隠す",
  CHANGE_ANIMATION: "コマ",
  PLAY_ANIMATION: "再生",
  CHANGE_SCALE: "大きさ",
  PLAY_SE: "効果音",
  MODIFY_COUNTER: "カウンタ",
  GAME_CLEAR: "クリア",
  GAME_FAIL: "ミス",
};

/**
 * 一覧用の1行の要約 (例: 「スイカをクリックしたとき → カウンタ・効果音」)
 */
export function summarizeEvent(event: GameEvent, game: GameDefinition): string {
  const when = describeTrigger(event.trigger, event.targetObjectId, game);
  const ifs = event.conditions.length > 0 ? `（条件${event.conditions.length}つ）` : "";
  const thens = event.actions.map((a) => ACTION_SHORT[a.type]).join("・");
  return `${when}${ifs} → ${thens}`;
}
