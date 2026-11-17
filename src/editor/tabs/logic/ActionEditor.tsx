import React from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { Action, GameEvent } from "../../../schemas/event.js";
import type { EditorStore } from "../../store/store.js";
import { CheckField, FieldHint, NumberField, SelectField, TextField } from "../../fields/Fields.js";
import { SHARE_NOTICE } from "../../fields/notices.js";
import {
  CONTINUOUS_TRIGGERS,
  createAction,
  createMovement,
  type ActionType,
  type Movement,
  type MoveType,
} from "../../logic/defaults.js";
import {
  actionOptionsFor,
  DEFAULT_CLEAR_MESSAGE,
  DEFAULT_FAIL_MESSAGE,
  describeAction,
  DIRECTIONS,
  MOVE_OPTIONS,
} from "../../logic/describe.js";
import { editEvent, moveAction, removeAction } from "./eventActions.js";
import { CounterSelectField, ObjectSelectField } from "./ObjectSelectField.js";
import { soundOptions } from "./options.js";

/** 移動がイベントの起きたフレームだけになるときの補助文 */
export const MOVE_ONCE_HINT =
  "このきっかけでは1回だけ少し動きます。ずっと動かすには、きっかけを「ずっと（毎フレーム）」にします。";

interface ActionEditorProps {
  store: EditorStore;
  game: GameDefinition;
  event: GameEvent;
  eventIndex: number;
  action: Action;
  index: number;
}

const iconButton =
  "rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";

/**
 * 動作 (〜する) の1行
 */
export const ActionEditor: React.FC<ActionEditorProps> = ({ store, game, event, eventIndex, action, index }) => {
  const base = ["events", eventIndex, "actions", index] as const;
  const endCoalesce = () => store.getState().endCoalesce();
  const count = event.actions.length;

  /** この動作だけを書き換える */
  const update = (patch: (a: Action) => Action, coalesceKey?: string) =>
    editEvent(
      store,
      event.id,
      (draft) => {
        const current = draft.actions[index];
        if (current) draft.actions[index] = patch(current as Action);
      },
      coalesceKey ? { coalesceKey } : undefined
    );

  const updateMovement = (patch: (m: Movement) => Movement, coalesceKey?: string) =>
    update((cur) => (cur.type === "MOVE" ? { ...cur, movement: patch(cur.movement) } : cur), coalesceKey);

  const targetField = (a: Extract<Action, { targetObjectId: string }>) => (
    <ObjectSelectField
      store={store}
      game={game}
      label="対象"
      value={a.targetObjectId}
      path={[...base, "targetObjectId"]}
      onChange={(v, key) => update((cur) => ({ ...cur, targetObjectId: v }) as Action, key)}
    />
  );

  const num = (
    label: string,
    value: number,
    field: string,
    apply: (cur: Action, v: number) => Action,
    opts: { min?: number; max?: number; step?: number } = {}
  ) => (
    <NumberField
      label={label}
      value={value}
      path={[...base, field]}
      min={opts.min}
      max={opts.max}
      step={opts.step}
      onChange={(v, key) => update((cur) => apply(cur, v), key)}
      onBlur={endCoalesce}
    />
  );

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
      <div className="flex items-start gap-2">
        <span className="mt-6 w-5 shrink-0 text-right text-xs font-bold tabular-nums text-slate-500">{index + 1}</span>
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
          <SelectField
            label="動作"
            value={action.type}
            path={[...base, "type"]}
            options={actionOptionsFor(event.trigger.type, action.type)}
            onChange={(v) => v !== action.type && update(() => createAction(v as ActionType, game, event.targetObjectId))}
          />

          {action.type === "MOVE" && (
            <>
              {targetField(action)}
              <SelectField
                label="動き方"
                value={action.movement.moveType}
                path={[...base, "movement", "moveType"]}
                options={MOVE_OPTIONS.map((o) => ({ value: o.type, label: o.label }))}
                onChange={(v) =>
                  v !== action.movement.moveType && updateMovement(() => createMovement(v as MoveType))
                }
              />
              <MovementFields
                store={store}
                game={game}
                movement={action.movement}
                path={[...base, "movement"]}
                onChange={updateMovement}
                onBlur={endCoalesce}
              />
            </>
          )}

          {action.type === "SET_VISIBILITY" && (
            <>
              {targetField(action)}
              <SelectField
                label="見せる／隠す"
                value={action.visible ? "true" : "false"}
                path={[...base, "visible"]}
                options={[
                  { value: "true", label: "見せる" },
                  { value: "false", label: "隠す" },
                ]}
                onChange={(v) => update((cur) => ({ ...cur, visible: v === "true" }) as Action)}
              />
            </>
          )}

          {action.type === "CHANGE_ANIMATION" && (
            <>
              {targetField(action)}
              <SelectField
                label="コマ"
                value={String(action.frameIndex)}
                path={[...base, "frameIndex"]}
                options={[0, 1, 2, 3].map((i) => ({ value: String(i), label: `${i + 1}コマ目` }))}
                onChange={(v) => update((cur) => ({ ...cur, frameIndex: Number(v) }) as Action)}
              />
            </>
          )}

          {action.type === "PLAY_ANIMATION" && targetField(action)}

          {action.type === "CHANGE_SCALE" && (
            <>
              {targetField(action)}
              <div className="grid grid-cols-2 gap-2">
                {num("横の倍率", action.scaleX, "scaleX", (cur, v) => ({ ...cur, scaleX: v }) as Action, { min: 0.1, max: 10, step: 0.1 })}
                {num("縦の倍率", action.scaleY, "scaleY", (cur, v) => ({ ...cur, scaleY: v }) as Action, { min: 0.1, max: 10, step: 0.1 })}
              </div>
            </>
          )}

          {action.type === "PLAY_SE" && (
            <SelectField
              label="効果音"
              value={action.soundId}
              path={[...base, "soundId"]}
              options={soundOptions(game, action.soundId)}
              onChange={(v) => update((cur) => ({ ...cur, soundId: v }) as Action)}
            />
          )}

          {action.type === "MODIFY_COUNTER" && (
            <>
              <CounterSelectField
                store={store}
                game={game}
                label="カウンタ"
                value={action.counterId}
                path={[...base, "counterId"]}
                onChange={(v, key) => update((cur) => ({ ...cur, counterId: v }) as Action, key)}
              />
              <div className="grid grid-cols-2 gap-2">
                <SelectField
                  label="変え方"
                  value={action.operation}
                  path={[...base, "operation"]}
                  options={[
                    { value: "ADD", label: "足す" },
                    { value: "SUB", label: "引く" },
                    { value: "SET", label: "にする" },
                  ]}
                  onChange={(v) => update((cur) => ({ ...cur, operation: v as "ADD" | "SUB" | "SET" }) as Action)}
                />
                {num("値", action.value, "value", (cur, v) => ({ ...cur, value: v }) as Action)}
              </div>
            </>
          )}

          {(action.type === "GAME_CLEAR" || action.type === "GAME_FAIL") && (
            <div>
              <TextField
                label="メッセージ（空なら標準の文）"
                value={action.message ?? ""}
                path={[...base, "message"]}
                maxLength={30}
                placeholder={action.type === "GAME_CLEAR" ? DEFAULT_CLEAR_MESSAGE : DEFAULT_FAIL_MESSAGE}
                hint={SHARE_NOTICE}
                onChange={(v, key) =>
                  update((cur) => {
                    if (cur.type !== "GAME_CLEAR" && cur.type !== "GAME_FAIL") return cur;
                    const { message: _old, ...rest } = cur;
                    return (v === "" ? rest : { ...rest, message: v }) as Action;
                  }, key)
                }
                onBlur={endCoalesce}
              />
            </div>
          )}
        </div>

        <div className="mt-5 flex shrink-0 flex-col items-center sm:flex-row">
          <button onClick={() => moveAction(store, event.id, index, -1)} disabled={index === 0} className={iconButton} aria-label={`動作${index + 1}を上へ`}>
            <ArrowUp className="h-4 w-4" />
          </button>
          <button onClick={() => moveAction(store, event.id, index, 1)} disabled={index === count - 1} className={iconButton} aria-label={`動作${index + 1}を下へ`}>
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            onClick={() => removeAction(store, event.id, index)}
            disabled={count <= 1}
            title={count <= 1 ? "動作は1つ以上必要です" : undefined}
            className={`${iconButton} hover:bg-rose-900/40 hover:text-rose-200`}
            aria-label={`動作${index + 1}を消す`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <p className="pl-7 text-xs text-sky-200/80">{describeAction(action, game)}</p>
      {action.type === "CHANGE_ANIMATION" && (() => {
        const frames = frameCountOf(game, action.targetObjectId);
        return frames !== null && action.frameIndex >= frames ? (
          <div className="pl-7">
            <FieldHint>{`このスプライトは${frames}コマしかありません。1コマ目が表示されます。`}</FieldHint>
          </div>
        ) : null;
      })()}
      {action.type === "MOVE" && !CONTINUOUS_TRIGGERS.has(event.trigger.type) && (
        <div className="pl-7">
          <FieldHint>{MOVE_ONCE_HINT}</FieldHint>
        </div>
      )}
    </li>
  );
};

/** オブジェクトのスプライトのコマ数 (オブジェクトかスプライトが見つからなければ null) */
export function frameCountOf(game: GameDefinition, objectId: string): number | null {
  const obj = game.objects.find((o) => o.id === objectId);
  const sprite = obj && game.assets.sprites.find((s) => s.id === obj.spriteId);
  return sprite ? sprite.frames.length : null;
}

interface MovementFieldsProps {
  store: EditorStore;
  game: GameDefinition;
  movement: Movement;
  path: (string | number)[];
  onChange: (patch: (m: Movement) => Movement, coalesceKey?: string) => void;
  onBlur: () => void;
}

/** 動き方ごとの欄 (速さ・向き・追いかける相手) */
const MovementFields: React.FC<MovementFieldsProps> = ({ store, game, movement, path, onChange, onBlur }) => {
  const speed = (
    <NumberField
      label="速さ（1フレームに動くpx）"
      value={movement.speed}
      path={[...path, "speed"]}
      min={movement.moveType === "LINEAR" ? -100 : 0}
      max={100}
      onChange={(v, key) => onChange((m) => ({ ...m, speed: v }), key)}
      onBlur={onBlur}
    />
  );

  if (movement.moveType === "LINEAR") {
    return (
      <div className="flex flex-col gap-2 sm:col-span-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {speed}
          <div className="flex flex-col">
            <span className="mb-1 text-xs font-bold text-slate-300">向き</span>
            <div className="flex gap-1" role="group" aria-label="向き">
              {DIRECTIONS.map((d) => (
                <button
                  key={d.angle}
                  onClick={() => onChange((m) => ({ ...m, angleDeg: d.angle }))}
                  aria-label={d.label}
                  aria-pressed={movement.angleDeg === d.angle}
                  className={`h-8 w-8 rounded-md border text-sm font-bold ${
                    movement.angleDeg === d.angle
                      ? "border-blue-500 bg-blue-600/30 text-white"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {d.arrow}
                </button>
              ))}
            </div>
          </div>
          <NumberField
            label="角度（0=右、90=下）"
            value={movement.angleDeg}
            path={[...path, "angleDeg"]}
            min={0}
            max={360}
            onChange={(v, key) => onChange((m) => ({ ...m, angleDeg: v }), key)}
            onBlur={onBlur}
          />
        </div>
        <CheckField
          label="画面の外に出たら反対側から出す"
          checked={movement.wrap}
          onChange={(v) => onChange((m) => (m.moveType === "LINEAR" ? { ...m, wrap: v } : m))}
        />
      </div>
    );
  }

  if (movement.moveType === "HOMING") {
    return (
      <>
        <ObjectSelectField
          store={store}
          game={game}
          label="追いかける相手"
          value={movement.targetId}
          path={[...path, "targetId"]}
          extra={[{ value: "MOUSE", label: "マウス" }]}
          onChange={(v, key) => onChange((m) => (m.moveType === "HOMING" ? { ...m, targetId: v } : m), key)}
        />
        {speed}
      </>
    );
  }

  return speed;
};
