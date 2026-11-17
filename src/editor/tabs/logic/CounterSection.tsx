import React, { useEffect, useState } from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import { describeReferences, findReferences } from "../../store/references.js";
import { Dialog } from "../../layout/Dialog.js";
import { addCounter } from "../objects/objectActions.js";
import { CounterTable } from "./CounterTable.js";

interface CounterSectionProps {
  store: EditorStore;
  game: GameDefinition;
  /** 選択中のカウンタ (エラー一覧から移ってきたとき) */
  selectedCounterId: string | null;
}

/**
 * ロジックタブの上部の「カウンタ」の欄 (たためる)。2026-11-17 オブジェクトタブから移した
 * 最初は、カウンタがないときとエラーのあるカウンタを選んで移ってきたときだけ開く
 */
export const CounterSection: React.FC<CounterSectionProps> = ({ store, game, selectedCounterId }) => {
  const [open, setOpen] = useState(() => game.counters.length === 0 || selectedCounterId !== null);
  const [pending, setPending] = useState<{ id: string; name: string; usage: string } | null>(null);

  // エラー一覧からカウンタへ移ってきたら開く
  useEffect(() => {
    if (selectedCounterId) setOpen(true);
  }, [selectedCounterId]);

  /** 使われていれば確認を出し、使われていなければすぐ削除する */
  const requestDelete = (id: string) => {
    const current = store.getState().game;
    const counter = current.counters.find((c) => c.id === id);
    if (!counter) return;
    const usage = describeReferences(findReferences(current, "counters", id));
    if (usage) setPending({ id, name: counter.label, usage });
    else store.getState().removeItem("counters", id);
  };

  return (
    <div className="rounded-lg border border-slate-800 p-3">
      <CounterTable
        counters={game.counters}
        selectedId={selectedCounterId}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        onAdd={() => {
          setOpen(true);
          addCounter(store);
        }}
        onDelete={requestDelete}
      />
      {pending && (
        <Dialog
          title="削除の確認"
          confirmLabel="削除する"
          danger
          onConfirm={() => {
            store.getState().removeItem("counters", pending.id);
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        >
          <p>
            「{pending.name}」は{pending.usage}。
          </p>
          <p className="mt-2 text-xs text-slate-400">削除すると、使っている場所がエラーになります。取り消し（Ctrl+Z）で元に戻せます。</p>
        </Dialog>
      )}
    </div>
  );
};
