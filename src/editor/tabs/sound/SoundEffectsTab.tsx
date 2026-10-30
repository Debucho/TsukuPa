import React, { useContext, useState } from "react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { describeReferences, findReferences } from "../../store/references.js";
import { Dialog } from "../../layout/Dialog.js";
import { SoundEffectList } from "./SoundEffectList.js";
import { SoundEffectEditor } from "./SoundEffectEditor.js";

/**
 * 効果音タブ: 効果音の一覧と編集 (BGM は BGM タブ。docs/editor/module5-design.md §8.5)
 */
export const SoundEffectsTab: React.FC = () => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("SoundEffectsTab must be used inside EditorStoreContext.Provider");
  const game = useEditorStore((s) => s.game);
  const issues = useEditorStore((s) => s.issues);
  const selection = useEditorStore((s) => s.selection);
  const [pending, setPending] = useState<{ id: string; name: string; usage: string } | null>(null);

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
      <h2 className="text-lg font-black text-white">効果音</h2>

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
