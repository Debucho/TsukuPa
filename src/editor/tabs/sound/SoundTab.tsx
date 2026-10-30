import React, { useContext, useEffect, useState } from "react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { describeReferences, findReferences } from "../../store/references.js";
import { Dialog } from "../../layout/Dialog.js";
import { SoundEffectList } from "./SoundEffectList.js";
import { SoundEffectEditor } from "./SoundEffectEditor.js";
import { BgmEditor } from "./BgmEditor.js";

type View = "se" | "bgm";

/**
 * サウンドタブ: 上の切り替えで「効果音」と「BGM」を行き来する
 */
export const SoundTab: React.FC = () => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("SoundTab must be used inside EditorStoreContext.Provider");
  const game = useEditorStore((s) => s.game);
  const issues = useEditorStore((s) => s.issues);
  const selection = useEditorStore((s) => s.selection);
  const [view, setView] = useState<View>("se");
  const [pending, setPending] = useState<{ id: string; name: string; usage: string } | null>(null);

  // エラー一覧から移ってきたときなど、選択に合わせて表示を切り替える
  useEffect(() => {
    if (selection?.collection === "soundEffects") setView("se");
  }, [selection]);

  const selectedId = selection?.collection === "soundEffects" ? selection.id : null;
  const index = game.assets.soundEffects.findIndex((s) => s.id === selectedId);
  const se = game.assets.soundEffects[index];

  const requestDelete = (id: string) => {
    const target = game.assets.soundEffects.find((s) => s.id === id);
    if (!target) return;
    const usage = describeReferences(findReferences(game, "soundEffects", id));
    if (usage) setPending({ id, name: target.name, usage });
    else store.getState().removeItem("soundEffects", id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-white">サウンド</h2>
        <div role="tablist" aria-label="編集するもの" className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          {(
            [
              { id: "se", label: `効果音（${game.assets.soundEffects.length}）` },
              { id: "bgm", label: "BGM" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={view === t.id}
              onClick={() => setView(t.id)}
              className={`rounded-md px-3 py-1 text-xs font-bold ${view === t.id ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {view === "se" ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
          <SoundEffectList store={store} game={game} issues={issues} selectedId={selectedId} onDelete={requestDelete} />
          {se ? (
            <SoundEffectEditor key={se.id} store={store} se={se} index={index} />
          ) : (
            <p className="self-start rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
              一覧で効果音を選ぶと、ここで音を作れます。
            </p>
          )}
        </div>
      ) : (
        <BgmEditor />
      )}

      {pending && (
        <Dialog
          title="削除の確認"
          confirmLabel="削除する"
          danger
          onConfirm={() => {
            store.getState().removeItem("soundEffects", pending.id);
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        >
          <p>「{pending.name}」は{pending.usage}。</p>
          <p className="mt-2 text-xs text-slate-400">削除すると、使っている場所がエラーになります。取り消し（Ctrl+Z）で元に戻せます。</p>
        </Dialog>
      )}
    </div>
  );
};
