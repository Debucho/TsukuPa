import React from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { GameEvent } from "../../../schemas/event.js";
import type { EditorStore } from "../../store/store.js";
import { NumberField, SelectField } from "../../fields/Fields.js";
import { switchTrigger, TRIGGERS_WITH_TARGET, type TriggerType } from "../../logic/defaults.js";
import { TRIGGER_OPTIONS } from "../../logic/describe.js";
import { editEvent } from "./eventActions.js";
import { counterOptions, objectOptions } from "./options.js";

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
        <SelectField
          label={trigger.type === "DROP" ? "ドラッグするもの" : "対象"}
          value={event.targetObjectId ?? ""}
          path={[...base, "targetObjectId"]}
          options={objectOptions(game, event.targetObjectId)}
          onChange={(v) => editEvent(store, event.id, (draft) => void (draft.targetObjectId = v))}
        />
      )}

      {(trigger.type === "DROP" || trigger.type === "COLLISION") && (
        <SelectField
          label={trigger.type === "DROP" ? "落とす先" : "ぶつかる相手"}
          value={trigger.withObjectId}
          path={[...base, "trigger", "withObjectId"]}
          options={objectOptions(game, trigger.withObjectId)}
          onChange={(v) =>
            editEvent(store, event.id, (draft) => {
              if (draft.trigger.type === "DROP" || draft.trigger.type === "COLLISION") draft.trigger.withObjectId = v;
            })
          }
        />
      )}

      {trigger.type === "COUNTER_REACHED" && (
        <>
          <SelectField
            label="カウンタ"
            value={trigger.counterId}
            path={[...base, "trigger", "counterId"]}
            options={counterOptions(game, trigger.counterId)}
            onChange={(v) =>
              editEvent(store, event.id, (draft) => {
                if (draft.trigger.type === "COUNTER_REACHED") draft.trigger.counterId = v;
              })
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
    </div>
  );
};
