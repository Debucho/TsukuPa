import { RESULT_ACTION_TYPES } from "../../schemas/event.js";
import type { Action, ComparisonOperator, Condition, GameEvent, Trigger } from "../../schemas/event.js";
import type { Counter } from "../../schemas/counter.js";
import type { InputState, RuntimeGameObject } from "../types.js";
import { InputDispatcher } from "../input/input.js";

export interface EvaluatorContext {
  objects: Map<string, RuntimeGameObject>;
  counters: Map<string, { value: number; config: Counter }>;
  input: InputState;
  isGameStartFrame: boolean;
  onPlaySE: (soundId: string) => void;
  onGameClear: (message?: string) => void;
  onGameFail: (message?: string) => void;
  /**
   * COUNTER_REACHED の前回判定結果 (イベントID -> 目標値に一致していたか)
   * 「目標値に達した瞬間」の1回だけ発火させるためのエッジ検出用。
   * 省略時は counters マップ単位で内部保持する。
   */
  counterReachedState?: Map<string, boolean>;
}

const fallbackReachedState = new WeakMap<object, Map<string, boolean>>();

function getReachedState(ctx: EvaluatorContext): Map<string, boolean> {
  if (ctx.counterReachedState) return ctx.counterReachedState;
  let state = fallbackReachedState.get(ctx.counters);
  if (!state) {
    state = new Map();
    fallbackReachedState.set(ctx.counters, state);
  }
  return state;
}

/**
 * イベント駆動ロジック評価器
 */
export class LogicEvaluator {
  /**
   * 1フレームのイベントスキャンとアクション実行
   */
  public static evaluateFrame(events: GameEvent[], ctx: EvaluatorContext): void {
    for (const event of events) {
      if (LogicEvaluator.checkTrigger(event, ctx)) {
        if (LogicEvaluator.checkConditions(event.conditions, ctx)) {
          LogicEvaluator.executeActions(event.actions, ctx);
        }
      }
    }
  }

  /**
   * クリア・ミスが決まったときに1回だけ、「クリアしたとき」「ミスしたとき」のイベントを実行する
   * 結果表示中は動きが止まるので、一瞬で見た目に表れる動作だけを実行する (スキーマでもほかの動作は弾く)
   */
  public static evaluateResult(events: GameEvent[], result: "CLEAR" | "FAIL", ctx: EvaluatorContext): void {
    const type = result === "CLEAR" ? "GAME_CLEARED" : "GAME_FAILED";
    for (const event of events) {
      if (event.trigger.type !== type) continue;
      if (!LogicEvaluator.checkConditions(event.conditions, ctx)) continue;
      LogicEvaluator.executeActions(
        event.actions.filter((a) => RESULT_ACTION_TYPES.has(a.type)),
        ctx
      );
    }
  }

  /**
   * トリガー評価
   */
  private static checkTrigger(event: GameEvent, ctx: EvaluatorContext): boolean {
    const trigger = event.trigger;
    const targetObj = event.targetObjectId ? ctx.objects.get(event.targetObjectId) : null;

    switch (trigger.type) {
      case "TICK":
        return true;

      case "GAME_START":
        return ctx.isGameStartFrame;

      // クリア・ミスのあとは evaluateResult で実行する (プレイ中の判定では起きない)
      case "GAME_CLEARED":
      case "GAME_FAILED":
        return false;

      case "MOUSE_DOWN": {
        if (!targetObj || !targetObj.visible) return false;
        if (!ctx.input.downThisFrame) return false;
        const aabb = InputDispatcher.getObjectAABB(targetObj);
        return InputDispatcher.isPointInAABB(ctx.input.x, ctx.input.y, aabb);
      }

      case "MOUSE_HOLD": {
        if (!targetObj || !targetObj.visible) return false;
        if (!ctx.input.isDown) return false;
        const aabb = InputDispatcher.getObjectAABB(targetObj);
        return InputDispatcher.isPointInAABB(ctx.input.x, ctx.input.y, aabb);
      }

      case "MOUSE_UP": {
        if (!targetObj || !targetObj.visible) return false;
        if (!ctx.input.upThisFrame) return false;
        const aabb = InputDispatcher.getObjectAABB(targetObj);
        return InputDispatcher.isPointInAABB(ctx.input.x, ctx.input.y, aabb);
      }

      case "DRAGGING": {
        if (!targetObj || !targetObj.visible) return false;
        return targetObj.isDragging;
      }

      case "DROP": {
        if (!targetObj || !targetObj.visible) return false;
        // マウスを離した瞬間で、かつ対象オブジェクト同士が重なっているか
        if (!ctx.input.upThisFrame) return false;
        const destObj = ctx.objects.get(trigger.withObjectId);
        if (!destObj || !destObj.visible) return false;

        const aabbA = InputDispatcher.getObjectAABB(targetObj);
        const aabbB = InputDispatcher.getObjectAABB(destObj);
        return InputDispatcher.checkCollision(aabbA, aabbB);
      }

      case "COLLISION": {
        if (!targetObj || !targetObj.visible) return false;
        const otherObj = ctx.objects.get(trigger.withObjectId);
        if (!otherObj || !otherObj.visible) return false;

        const aabbA = InputDispatcher.getObjectAABB(targetObj);
        const aabbB = InputDispatcher.getObjectAABB(otherObj);
        return InputDispatcher.checkCollision(aabbA, aabbB);
      }

      case "COUNTER_REACHED": {
        const counterEntry = ctx.counters.get(trigger.counterId);
        if (!counterEntry) return false;
        // 目標値に「達した瞬間」のみ発火 (一致し続けている間は再発火しない)
        const reachedState = getReachedState(ctx);
        const isReached = counterEntry.value === trigger.targetValue;
        const wasReached = reachedState.get(event.id) ?? false;
        reachedState.set(event.id, isReached);
        return isReached && !wasReached;
      }

      default:
        return false;
    }
  }

  /**
   * ガード条件の評価 (AND結合)
   */
  private static checkConditions(conditions: Condition[], ctx: EvaluatorContext): boolean {
    if (!conditions || conditions.length === 0) return true;

    for (const cond of conditions) {
      if (!LogicEvaluator.evalSingleCondition(cond, ctx)) {
        return false;
      }
    }
    return true;
  }

  private static evalSingleCondition(cond: Condition, ctx: EvaluatorContext): boolean {
    switch (cond.type) {
      case "COUNTER_CHECK": {
        const entry = ctx.counters.get(cond.counterId);
        if (!entry) return false;
        return LogicEvaluator.compare(entry.value, cond.operator, cond.value);
      }

      case "OBJECT_STATE": {
        const obj = ctx.objects.get(cond.objectId);
        if (!obj) return false;
        if (cond.property === "visible") {
          return obj.visible === cond.expected;
        }
        return false;
      }

      case "OBJECT_POSITION": {
        const obj = ctx.objects.get(cond.objectId);
        if (!obj) return false;
        const currentPos = cond.axis === "x" ? obj.x : obj.y;
        return LogicEvaluator.compare(currentPos, cond.operator, cond.value);
      }

      default:
        return false;
    }
  }

  private static compare(valA: number, op: ComparisonOperator, valB: number): boolean {
    switch (op) {
      case "==":
        return valA === valB;
      case "!=":
        return valA !== valB;
      case ">=":
        return valA >= valB;
      case "<=":
        return valA <= valB;
      case ">":
        return valA > valB;
      case "<":
        return valA < valB;
      default:
        return false;
    }
  }

  /**
   * 画面外に完全に出たオブジェクトを反対側の画面外から再登場させる
   * (再登場位置は進行方向と垂直な軸でランダム)
   */
  private static wrapAround(obj: RuntimeGameObject): void {
    const W = 480;
    const H = 270;
    const halfW = obj.width / 2;
    const halfH = obj.height / 2;

    if (obj.y - halfH > H) {
      obj.y = -halfH;
      obj.x = halfW + Math.random() * (W - obj.width);
    } else if (obj.y + halfH < 0) {
      obj.y = H + halfH;
      obj.x = halfW + Math.random() * (W - obj.width);
    } else if (obj.x - halfW > W) {
      obj.x = -halfW;
      obj.y = halfH + Math.random() * (H - obj.height);
    } else if (obj.x + halfW < 0) {
      obj.x = W + halfW;
      obj.y = halfH + Math.random() * (H - obj.height);
    }
  }

  /**
   * アクションの逐次実行
   */
  private static executeActions(actions: Action[], ctx: EvaluatorContext): void {
    for (const act of actions) {
      switch (act.type) {
        case "MOVE": {
          const obj = ctx.objects.get(act.targetObjectId);
          if (!obj) break;

          const movement = act.movement;
          if (movement.moveType === "LINEAR") {
            const rad = (movement.angleDeg * Math.PI) / 180;
            obj.x += Math.cos(rad) * movement.speed;
            obj.y += Math.sin(rad) * movement.speed;
            if (movement.wrap) {
              LogicEvaluator.wrapAround(obj);
            }
          } else if (movement.moveType === "HOMING") {
            // マウスがステージに入るまでは追いかけない (外の位置は端に丸められ、端へ飛んでしまうため)
            if (movement.targetId === "MOUSE" && ctx.input.pointerEntered === false) break;

            let targetX = ctx.input.x;
            let targetY = ctx.input.y;

            if (movement.targetId !== "MOUSE") {
              const homingTarget = ctx.objects.get(movement.targetId);
              if (homingTarget) {
                targetX = homingTarget.x;
                targetY = homingTarget.y;
              }
            }

            const dx = targetX - obj.x;
            const dy = targetY - obj.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= movement.speed) {
              obj.x = targetX;
              obj.y = targetY;
            } else {
              obj.x += (dx / dist) * movement.speed;
              obj.y += (dy / dist) * movement.speed;
            }
          } else if (movement.moveType === "WANDER") {
            if (obj.wanderTimer === undefined || obj.wanderTimer <= 0) {
              obj.wanderTimer = 30 + Math.floor(Math.random() * 60);
              obj.wanderAngle = Math.random() * Math.PI * 2;
            }
            obj.wanderTimer--;
            const angle = obj.wanderAngle ?? 0;
            obj.x += Math.cos(angle) * movement.speed;
            obj.y += Math.sin(angle) * movement.speed;

            // 画面端で反射
            if (obj.x < 16) {
              obj.x = 16;
              obj.wanderAngle = Math.PI - angle;
            } else if (obj.x > 464) {
              obj.x = 464;
              obj.wanderAngle = Math.PI - angle;
            }
            if (obj.y < 16) {
              obj.y = 16;
              obj.wanderAngle = -angle;
            } else if (obj.y > 254) {
              obj.y = 254;
              obj.wanderAngle = -angle;
            }
          }
          break;
        }

        case "SET_VISIBILITY": {
          const obj = ctx.objects.get(act.targetObjectId);
          if (obj) {
            obj.visible = act.visible;
          }
          break;
        }

        case "CHANGE_ANIMATION": {
          const obj = ctx.objects.get(act.targetObjectId);
          if (obj) {
            obj.currentFrameIndex = act.frameIndex;
            obj.animationLocked = true;
          }
          break;
        }

        case "PLAY_ANIMATION": {
          const obj = ctx.objects.get(act.targetObjectId);
          if (obj) {
            obj.animationLocked = false;
            obj.frameTimer = 0;
          }
          break;
        }

        case "CHANGE_SCALE": {
          const obj = ctx.objects.get(act.targetObjectId);
          if (obj) {
            obj.scaleX = act.scaleX ?? 1;
            obj.scaleY = act.scaleY ?? 1;
          }
          break;
        }

        case "PLAY_SE": {
          ctx.onPlaySE(act.soundId);
          break;
        }

        case "MODIFY_COUNTER": {
          const entry = ctx.counters.get(act.counterId);
          if (entry) {
            let nextVal = entry.value;
            if (act.operation === "ADD") {
              nextVal += act.value;
            } else if (act.operation === "SUB") {
              nextVal -= act.value;
            } else if (act.operation === "SET") {
              nextVal = act.value;
            }

            const min = entry.config.min ?? -9999;
            const max = entry.config.max ?? 9999;
            entry.value = Math.max(min, Math.min(max, nextVal));
          }
          break;
        }

        case "GAME_CLEAR": {
          ctx.onGameClear(act.message);
          break;
        }

        case "GAME_FAIL": {
          ctx.onGameFail(act.message);
          break;
        }
      }
    }
  }
}
