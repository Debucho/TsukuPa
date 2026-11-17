import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Trash2 } from "lucide-react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import type { ValidationIssue } from "../../store/validation.js";
import { issuesAt } from "../../store/validation.js";
import { summarizeEvent } from "../../logic/describe.js";
import { CUSTOM_TEMPLATE, EVENT_TEMPLATES, type EventTemplate } from "../../logic/templates.js";
import { addBlockedReason, addEvent, MAX_EVENTS, moveEvent } from "./eventActions.js";
import { createObject } from "../objects/objectActions.js";

interface EventListProps {
  store: EditorStore;
  game: GameDefinition;
  issues: ValidationIssue[];
  selectedId: string | null;
  /** 絞り込み中のオブジェクト (すべてなら null) */
  filterObjectId: string | null;
}

const smallButton =
  "flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

/** イベントが指定オブジェクトに関係するか (対象・相手・動作の対象・条件のどれか) */
export function eventInvolvesObject(event: GameDefinition["events"][number], objectId: string): boolean {
  if (event.targetObjectId === objectId) return true;
  if ((event.trigger.type === "DROP" || event.trigger.type === "COLLISION") && event.trigger.withObjectId === objectId) return true;
  if (event.conditions.some((c) => "objectId" in c && c.objectId === objectId)) return true;
  return event.actions.some(
    (a) => ("targetObjectId" in a && a.targetObjectId === objectId) || (a.type === "MOVE" && a.movement.moveType === "HOMING" && a.movement.targetId === objectId)
  );
}

/**
 * イベントの一覧: 番号 (実行の順番)・名前・要約。追加・複製・削除・並べ替え
 */
export const EventList: React.FC<EventListProps> = ({ store, game, issues, selectedId, filterObjectId }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const blocked = addBlockedReason(store);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const add = (template: EventTemplate) => {
    setMenuOpen(false);
    addEvent(store, template, filterObjectId);
  };

  const entries = game.events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => !filterObjectId || eventInvolvesObject(event, filterObjectId));
  const selectedIndex = game.events.findIndex((e) => e.id === selectedId);

  return (
    <section aria-labelledby="event-list-title" className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="event-list-title" className="text-sm font-extrabold text-white">
          イベント <span className="text-xs font-bold tabular-nums text-slate-400">{game.events.length}/{MAX_EVENTS}</span>
        </h3>
        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            disabled={blocked !== null}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={smallButton}
          >
            <Plus className="h-3.5 w-3.5" />
            追加
            <ChevronDown className="h-3 w-3" />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 z-20 mt-1 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-xl">
              <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold text-slate-400">ひな形から作る</p>
              {EVENT_TEMPLATES.map((t) => (
                <button key={t.id} role="menuitem" onClick={() => add(t)} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-slate-800">
                  <span className="text-sm font-bold text-slate-100">{t.label}</span>
                  <span className="text-[11px] text-slate-400">{t.description}</span>
                </button>
              ))}
              <div className="my-1 border-t border-slate-700" />
              <button role="menuitem" onClick={() => add(CUSTOM_TEMPLATE)} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-slate-800">
                <span className="text-sm font-bold text-slate-100">{CUSTOM_TEMPLATE.label}</span>
                <span className="text-[11px] text-slate-400">{CUSTOM_TEMPLATE.description}</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {blocked && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-amber-300">{blocked}</p>
          {game.objects.length === 0 && (
            // その場でオブジェクトを置き、ひな形から作れるようにする (改善案#003)
            <button onClick={() => createObject(store)} className={smallButton}>
              <Plus className="h-3.5 w-3.5" />
              オブジェクトを置く
            </button>
          )}
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
          {game.events.length === 0
            ? "まだイベントがありません。「追加」でひな形から作ってみましょう。"
            : "このオブジェクトに関係するイベントはありません。"}
        </p>
      ) : (
        <ol className="flex max-h-[28rem] flex-col gap-1 overflow-y-auto pr-1">
          {entries.map(({ event, index }) => {
            const isSelected = event.id === selectedId;
            const hasError = issuesAt(issues, ["events", index]).length > 0;
            return (
              <li key={event.id}>
                <button
                  onClick={() => store.getState().select({ collection: "events", id: event.id })}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left ${
                    isSelected ? "bg-blue-600/30 ring-1 ring-blue-500" : "hover:bg-slate-800"
                  }`}
                >
                  <span className="mt-0.5 w-5 shrink-0 text-right text-[11px] font-bold tabular-nums text-slate-500">{index + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm text-slate-100">{event.name}</span>
                    <span className="truncate text-[11px] text-slate-400">{summarizeEvent(event, game)}</span>
                  </span>
                  {hasError && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="エラーあり" />}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {selectedIndex >= 0 && (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => moveEvent(store, selectedId!, -1)} disabled={selectedIndex === 0} className={smallButton} aria-label="上へ（先に調べる）">
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => moveEvent(store, selectedId!, 1)}
            disabled={selectedIndex === game.events.length - 1}
            className={smallButton}
            aria-label="下へ（あとで調べる）"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              const id = store.getState().duplicateItem("events", selectedId!);
              if (id) store.getState().select({ collection: "events", id });
            }}
            disabled={game.events.length >= MAX_EVENTS}
            className={smallButton}
          >
            <Copy className="h-3.5 w-3.5" />
            複製
          </button>
          <button onClick={() => store.getState().removeItem("events", selectedId!)} className={`${smallButton} hover:border-rose-600 hover:text-rose-200`}>
            <Trash2 className="h-3.5 w-3.5" />
            削除
          </button>
        </div>
      )}
    </section>
  );
};
