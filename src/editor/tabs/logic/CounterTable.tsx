import React from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { Counter } from "../../../schemas/counter.js";
import { useEditorStore } from "../../store/hooks.js";
import { FieldErrors, FieldHint, NumberField, inputClass, useFieldIssues } from "../../fields/Fields.js";
import { SHARE_NOTICE } from "../../fields/notices.js";
import { MAX_COUNTERS } from "../objects/objectActions.js";

interface CounterTableProps {
  counters: Counter[];
  selectedId: string | null;
  onAdd: () => void;
  onDelete: (id: string) => void;
  /** 表を開いているか (ロジックタブの上部で、たためるようにする) */
  open: boolean;
  onToggle: () => void;
}

/**
 * カウンタの表: 1行1カウンタ (名前・初期値・最小値・最大値・画面に表示するか)
 * ロジックタブの上部に置き、見出しを押すとたためる (2026-11-17 オブジェクトタブから移した)
 */
export const CounterTable: React.FC<CounterTableProps> = ({ counters, selectedId, onAdd, onDelete, open, onToggle }) => {
  const full = counters.length >= MAX_COUNTERS;
  const listIssues = useFieldIssues(["counters"]);

  return (
    <section aria-labelledby="counter-table-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id="counter-table-title" className="min-w-0 text-sm font-extrabold text-white">
          <button onClick={onToggle} aria-expanded={open} className="flex min-w-0 items-center gap-1 text-left hover:text-sky-200">
            {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
            カウンタ <span className="text-xs font-bold text-slate-400 tabular-nums">{counters.length}/{MAX_COUNTERS}</span>
            {!open && counters.length > 0 && (
              <span className="truncate text-xs font-normal text-slate-400">{counters.map((c) => c.label).join("・")}</span>
            )}
          </button>
        </h3>
        <button
          onClick={onAdd}
          disabled={full}
          title={full ? `カウンタは${MAX_COUNTERS}個までです` : undefined}
          className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          追加
        </button>
      </div>
      <FieldErrors issues={listIssues} />
      {open && <FieldHint>{SHARE_NOTICE}</FieldHint>}

      {!open ? null : counters.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
          まだカウンタがありません。クリックした回数やのこり回数を数えたいときに追加します。
        </p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[560px] border-separate border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400">
                <th className="px-1 font-bold">名前</th>
                <th className="w-20 px-1 font-bold">初期値</th>
                <th className="w-20 px-1 font-bold">最小値</th>
                <th className="w-20 px-1 font-bold">最大値</th>
                <th className="w-16 px-1 text-center font-bold">画面に表示</th>
                <th className="w-10 px-1">
                  <span className="sr-only">削除</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {counters.map((counter, index) => (
                <CounterRow
                  key={counter.id}
                  counter={counter}
                  index={index}
                  selected={counter.id === selectedId}
                  onDelete={() => onDelete(counter.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const CounterRow: React.FC<{ counter: Counter; index: number; selected: boolean; onDelete: () => void }> = ({
  counter,
  index,
  selected,
  onDelete,
}) => {
  const updateItem = useEditorStore((s) => s.updateItem);
  const endCoalesce = useEditorStore((s) => s.endCoalesce);
  const select = useEditorStore((s) => s.select);
  const base = ["counters", index] as const;
  const labelIssues = useFieldIssues([...base, "label"]);
  const labelLength = [...counter.label].length;

  const set = (patch: Partial<Counter>, coalesceKey?: string) =>
    updateItem("counters", counter.id, patch, coalesceKey ? { coalesceKey } : undefined);

  const numberCell = (label: string, field: "initialValue" | "min" | "max") => (
    <td className="px-1 align-top">
      <NumberField
        label={`${counter.label}の${label}`}
        hideLabel
        value={counter[field]}
        path={[...base, field]}
        onChange={(v, key) => set({ [field]: v }, key)}
        onBlur={endCoalesce}
      />
    </td>
  );

  return (
    <tr
      onFocus={() => select({ collection: "counters", id: counter.id })}
      className={selected ? "[&>td]:bg-blue-600/15" : undefined}
    >
      <td className="rounded-l-lg px-1 align-top">
        <input
          type="text"
          value={counter.label}
          aria-label={`カウンタ${index + 1}の名前`}
          aria-invalid={labelIssues.length > 0}
          onChange={(e) => set({ label: e.target.value }, `field:counters.${index}.label`)}
          onBlur={endCoalesce}
          className={`${inputClass} ${labelIssues.length > 0 ? "border-rose-500" : "border-slate-700"}`}
        />
        <span className={`text-[10px] tabular-nums ${labelLength > 20 ? "font-bold text-rose-400" : "text-slate-500"}`}>
          {labelLength}/20
        </span>
        <FieldErrors issues={labelIssues} />
      </td>
      {numberCell("初期値", "initialValue")}
      {numberCell("最小値", "min")}
      {numberCell("最大値", "max")}
      <td className="px-1 pt-2 text-center align-top">
        <input
          type="checkbox"
          checked={counter.visible}
          aria-label={`${counter.label}を画面に表示`}
          onChange={(e) => set({ visible: e.target.checked })}
          className="h-4 w-4 accent-blue-500"
        />
      </td>
      <td className="rounded-r-lg px-1 pt-1 align-top">
        <button
          onClick={onDelete}
          aria-label={`${counter.label}を削除`}
          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-900/40 hover:text-rose-200"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
};
