import React from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { GameEvent } from "../../../schemas/event.js";
import type { EditorStore } from "../../store/store.js";
import { FieldHint, NumberField, SelectField } from "../../fields/Fields.js";
import { RESULT_TRIGGER_TYPES } from "../../../schemas/event.js";
import { switchTrigger, TRIGGERS_WITH_TARGET, type TriggerType } from "../../logic/defaults.js";
import { TRIGGER_OPTIONS } from "../../logic/describe.js";
import { editEvent } from "./eventActions.js";
import { CounterSelectField, ObjectSelectField } from "./ObjectSelectField.js";

interface TriggerEditorProps {
  store: EditorStore;
  game: GameDefinition;
  event: GameEvent;
  index: number;
}

/**
 * きっかけ (〜したとき) の欄
 */
export const TriggerEditor: React.FC<TriggerEditorProps> = ({ store, game, event, index }) => {
  const trigger = event.trigger;
  const base = ["events", index] as const;
  const endCoalesce = () => store.getState().endCoalesce();

  const setType = (type: TriggerType) => {
    if (type === trigger.type) return;
    const next = switchTrigger(event, type, game);
    editEvent(store, event.id, (draft) => {
      draft.trigger = next.trigger;
      draft.targetObjectId = next.targetObjectId;
    });
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <SelectField
        label="きっかけ"
        value={trigger.type}
        path={[...base, "trigger", "type"]}
        options={TRIGGER_OPTIONS.map((o) => ({ value: o.type, label: o.label }))}
        onChange={(v) => setType(v as TriggerType)}
      />

      {TRIGGERS_WITH_TARGET.has(trigger.type) && (
        <ObjectSelectField
          store={store}
          game={game}
          label={trigger.type === "DROP" ? "ドラッグするもの" : "対象"}
          value={event.targetObjectId ?? ""}
          path={[...base, "targetObjectId"]}
          onChange={(v, key) => editEvent(store, event.id, (draft) => void (draft.targetObjectId = v), key ? { coalesceKey: key } : undefined)}
        />
      )}

      {(trigger.type === "DROP" || trigger.type === "COLLISION") && (
        <ObjectSelectField
          store={store}
          game={game}
          label={trigger.type === "DROP" ? "落とす先" : "ぶつかる相手"}
          value={trigger.withObjectId}
          path={[...base, "trigger", "withObjectId"]}
          onChange={(v, key) =>
            editEvent(
              store,
              event.id,
              (draft) => {
                if (draft.trigger.type === "DROP" || draft.trigger.type === "COLLISION") draft.trigger.withObjectId = v;
              },
              key ? { coalesceKey: key } : undefined
            )
          }
        />
      )}

      {trigger.type === "COUNTER_REACHED" && (
        <>
          <CounterSelectField
            store={store}
            game={game}
            label="カウンタ"
            value={trigger.counterId}
            path={[...base, "trigger", "counterId"]}
            onChange={(v, key) =>
              editEvent(
                store,
                event.id,
                (draft) => {
                  if (draft.trigger.type === "COUNTER_REACHED") draft.trigger.counterId = v;
                },
                key ? { coalesceKey: key } : undefined
              )
            }
          />
          <NumberField
            label="目標値（ちょうどこの値になったとき）"
            value={trigger.targetValue}
            path={[...base, "trigger", "targetValue"]}
            onChange={(v, key) =>
              editEvent(
                store,
                event.id,
                (draft) => {
                  if (draft.trigger.type === "COUNTER_REACHED") draft.trigger.targetValue = v;
                },
                { coalesceKey: key }
              )
            }
            onBlur={endCoalesce}
          />
        </>
      )}

      {RESULT_TRIGGER_TYPES.has(trigger.type) && (
        <div className="sm:col-span-2">
          <FieldHint>
            {trigger.type === "GAME_CLEARED" ? "クリア" : "ミス"}
            が決まった瞬間に1回だけ実行します。結果を表示している間は動きが止まるので、使える動作は「見せる／隠す」「コマを切り替えて止める」「アニメーションを再生する」「大きさを変える」「効果音を鳴らす」です。
          </FieldHint>
        </div>
      )}
    </div>
  );
};
