import React, { useContext, useId, useState } from "react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { inputClass } from "../../fields/Fields.js";
import { EventList } from "./EventList.js";
import { EventEditor } from "./EventEditor.js";
import { EditObjectContext } from "./ObjectSelectField.js";
import { CounterSection } from "./CounterSection.js";

const ALL = "";

interface LogicTabProps {
  /** オブジェクトタブでそのオブジェクトを開く (その場で作ったオブジェクトの案内から使う) */
  onEditObject?: (id: string) => void;
}

/**
 * ロジックタブ: イベントの一覧 (実行順) と、選択中のイベントの編集欄
 */
export const LogicTab: React.FC<LogicTabProps> = ({ onEditObject }) => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("LogicTab must be used inside EditorStoreContext.Provider");

  const game = useEditorStore((s) => s.game);
  const issues = useEditorStore((s) => s.issues);
  const selection = useEditorStore((s) => s.selection);
  const [filter, setFilter] = useState<string>(ALL);
  const filterId = useId();

  const selectedId = selection?.collection === "events" ? selection.id : null;
  const selectedCounterId = selection?.collection === "counters" ? selection.id : null;
  const index = game.events.findIndex((e) => e.id === selectedId);
  const event = game.events[index];
  const filterObjectId = filter !== ALL && game.objects.some((o) => o.id === filter) ? filter : null;

  return (
    <EditObjectContext.Provider value={onEditObject ?? null}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-white">ロジック</h2>
          <div className="flex items-center gap-2">
            <label htmlFor={filterId} className="whitespace-nowrap text-xs font-bold text-slate-300">
              絞り込み
            </label>
            <select id={filterId} value={filterObjectId ?? ALL} onChange={(e) => setFilter(e.target.value)} className={`${inputClass} w-44 border-slate-700`}>
              <option value={ALL}>すべてのイベント</option>
              {game.objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}のイベント
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-slate-400">
          イベントは毎フレーム、一覧の上から順に調べます。「きっかけ」が起きて「条件」をすべて満たすと、「動作」を上から順に実行します。
        </p>

        <CounterSection store={store} game={game} selectedCounterId={selectedCounterId} />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <EventList store={store} game={game} issues={issues} selectedId={selectedId} filterObjectId={filterObjectId} />
          {event ? (
            <EventEditor key={event.id} store={store} game={game} event={event} index={index} />
          ) : (
            <p className="self-start rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
              一覧でイベントを選ぶと、ここで編集できます。
            </p>
          )}
        </div>
      </div>
    </EditObjectContext.Provider>
  );
};
