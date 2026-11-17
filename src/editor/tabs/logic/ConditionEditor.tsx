import React from "react";
import { X } from "lucide-react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { ComparisonOperator, Condition, GameEvent } from "../../../schemas/event.js";
import type { EditorStore } from "../../store/store.js";
import { NumberField, SelectField } from "../../fields/Fields.js";
import { createCondition, type ConditionType } from "../../logic/defaults.js";
import { CONDITION_OPTIONS, describeCondition, OPERATOR_LABELS } from "../../logic/describe.js";
import { editEvent } from "./eventActions.js";
import { ObjectSelectField } from "./ObjectSelectField.js";
import { counterOptions } from "./options.js";

const OPERATOR_OPTIONS = (Object.keys(OPERATOR_LABELS) as ComparisonOperator[]).map((op) => ({
  value: op,
  label: OPERATOR_LABELS[op],
}));

interface ConditionEditorProps {
  store: EditorStore;
  game: GameDefinition;
  event: GameEvent;
  eventIndex: number;
  condition: Condition;
  index: number;
}

/**
 * 条件 (もし〜なら) の1行
 */
export const ConditionEditor: React.FC<ConditionEditorProps> = ({ store, game, event, eventIndex, condition, index }) => {
  const base = ["events", eventIndex, "conditions", index] as const;
  const endCoalesce = () => store.getState().endCoalesce();

  /** この条件だけを書き換える */
  const update = (patch: (c: Condition) => Condition, coalesceKey?: string) =>
    editEvent(
      store,
      event.id,
      (draft) => {
        const current = draft.conditions[index];
        if (current) draft.conditions[index] = patch(current as Condition);
      },
      coalesceKey ? { coalesceKey } : undefined
    );

  const operatorField = (c: Extract<Condition, { operator: ComparisonOperator }>) => (
    <SelectField
      label="比べ方"
      value={c.operator}
      path={[...base, "operator"]}
      options={OPERATOR_OPTIONS}
      onChange={(v) => update((cur) => ({ ...cur, operator: v as ComparisonOperator }) as Condition)}
    />
  );

  const valueField = (c: Extract<Condition, { value: number }>) => (
    <NumberField
      label="値"
      value={c.value}
      path={[...base, "value"]}
      onChange={(v, key) => update((cur) => ({ ...cur, value: v }) as Condition, key)}
      onBlur={endCoalesce}
    />
  );

  const objectField = (c: Extract<Condition, { objectId: string }>) => (
    <ObjectSelectField
      store={store}
      game={game}
      label="オブジェクト"
      value={c.objectId}
      path={[...base, "objectId"]}
      onChange={(v, key) => update((cur) => ({ ...cur, objectId: v }) as Condition, key)}
    />
  );

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-4">
          <SelectField
            label="種類"
            value={condition.type}
            path={[...base, "type"]}
            options={CONDITION_OPTIONS.map((o) => ({ value: o.type, label: o.label }))}
            onChange={(v) =>
              v !== condition.type && update(() => createCondition(v as ConditionType, game, event.targetObjectId))
            }
          />
          {condition.type === "COUNTER_CHECK" && (
            <>
              <SelectField
                label="カウンタ"
                value={condition.counterId}
                path={[...base, "counterId"]}
                options={counterOptions(game, condition.counterId)}
                onChange={(v) => update((cur) => ({ ...cur, counterId: v }) as Condition)}
              />
              {valueField(condition)}
              {operatorField(condition)}
            </>
          )}
          {condition.type === "OBJECT_STATE" && (
            <>
              {objectField(condition)}
              <SelectField
                label="状態"
                value={condition.expected ? "true" : "false"}
                path={[...base, "expected"]}
                options={[
                  { value: "true", label: "見えている" },
                  { value: "false", label: "見えていない" },
                ]}
                onChange={(v) => update((cur) => ({ ...cur, expected: v === "true" }) as Condition)}
              />
            </>
          )}
          {condition.type === "OBJECT_POSITION" && (
            <>
              {objectField(condition)}
              <SelectField
                label="向き"
                value={condition.axis}
                path={[...base, "axis"]}
                options={[
                  { value: "x", label: "X（横）" },
                  { value: "y", label: "Y（縦）" },
                ]}
                onChange={(v) => update((cur) => ({ ...cur, axis: v as "x" | "y" }) as Condition)}
              />
              <div className="grid grid-cols-2 gap-2 sm:col-span-4 sm:max-w-sm">
                {valueField(condition)}
                {operatorField(condition)}
              </div>
            </>
          )}
        </div>
        <button
          onClick={() => editEvent(store, event.id, (draft) => void draft.conditions.splice(index, 1))}
          aria-label={`条件${index + 1}を消す`}
          className="mt-5 rounded-md p-1.5 text-slate-400 hover:bg-rose-900/40 hover:text-rose-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="text-xs text-sky-200/80">{describeCondition(condition, game)}</p>
    </li>
  );
};
