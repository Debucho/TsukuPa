import React from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { GameEvent } from "../../../schemas/event.js";
import type { EditorStore } from "../../store/store.js";
import { FieldErrors, TextField, useFieldIssues } from "../../fields/Fields.js";
import { createAction, createCondition, type ActionType, type ConditionType } from "../../logic/defaults.js";
import { ACTION_OPTIONS, CONDITION_OPTIONS, describeTrigger } from "../../logic/describe.js";
import { editEvent } from "./eventActions.js";
import { TriggerEditor } from "./TriggerEditor.js";
import { ConditionEditor } from "./ConditionEditor.js";
import { ActionEditor } from "./ActionEditor.js";

interface EventEditorProps {
  store: EditorStore;
  game: GameDefinition;
  event: GameEvent;
  index: number;
}

/** 「＋追加」の選択欄 (選んだ種類を1つ足して、表示は元に戻す) */
const AddSelect: React.FC<{ label: string; options: { value: string; label: string }[]; onAdd: (value: string) => void }> = ({
  label,
  options,
  onAdd,
}) => (
  <select
    aria-label={label}
    value=""
    onChange={(e) => {
      if (e.target.value) onAdd(e.target.value);
    }}
    className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
  >
    <option value="">＋ {label}</option>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

const Section: React.FC<{ title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  note,
  action,
  children,
}) => (
  <section className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-sm font-extrabold text-white">
        {title}
        {note && <span className="ml-2 text-xs font-bold text-slate-400">{note}</span>}
      </h4>
      {action}
    </div>
    {children}
  </section>
);

/**
 * 選択中のイベントの編集欄: 名前と「きっかけ」「条件」「動作」の3つのまとまり
 */
export const EventEditor: React.FC<EventEditorProps> = ({ store, game, event, index }) => {
  const actionsIssues = useFieldIssues(["events", index, "actions"]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold text-slate-400">イベント {index + 1}（上から{index + 1}番目に調べます）</p>
        <TextField
          label="名前"
          value={event.name}
          path={["events", index, "name"]}
          maxLength={50}
          onChange={(v, key) => editEvent(store, event.id, (draft) => void (draft.name = v), { coalesceKey: key })}
          onBlur={() => store.getState().endCoalesce()}
        />
      </div>

      <Section title="きっかけ" note={describeTrigger(event.trigger, event.targetObjectId, game)}>
        <TriggerEditor store={store} game={game} event={event} index={index} />
      </Section>

      <Section
        title="条件"
        note={event.conditions.length === 0 ? "なし（いつでも）" : "すべて満たしたとき"}
        action={
          <AddSelect
            label="条件を追加"
            options={CONDITION_OPTIONS.map((o) => ({ value: o.type, label: o.label }))}
            onAdd={(type) =>
              editEvent(store, event.id, (draft) =>
                void draft.conditions.push(createCondition(type as ConditionType, game, event.targetObjectId))
              )
            }
          />
        }
      >
        {event.conditions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {event.conditions.map((c, i) => (
              <ConditionEditor key={i} store={store} game={game} event={event} eventIndex={index} condition={c} index={i} />
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="動作"
        note="上から順に実行"
        action={
          <AddSelect
            label="動作を追加"
            options={ACTION_OPTIONS.map((o) => ({ value: o.type, label: o.label }))}
            onAdd={(type) =>
              editEvent(store, event.id, (draft) =>
                void draft.actions.push(createAction(type as ActionType, game, event.targetObjectId))
              )
            }
          />
        }
      >
        <FieldErrors issues={actionsIssues.filter((i) => i.path.length === 3)} />
        <ul className="flex flex-col gap-2">
          {event.actions.map((a, i) => (
            <ActionEditor key={i} store={store} game={game} event={event} eventIndex={index} action={a} index={i} />
          ))}
        </ul>
      </Section>
    </div>
  );
};
