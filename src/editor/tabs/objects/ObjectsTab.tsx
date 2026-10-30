import React, { useContext, useEffect, useState } from "react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { describeReferences, findReferences } from "../../store/references.js";
import type { CollectionKey } from "../../store/collections.js";
import { Dialog } from "../../layout/Dialog.js";
import { Stage } from "./Stage.js";
import { ObjectList } from "./ObjectList.js";
import { ObjectInspector } from "./ObjectInspector.js";
import { CounterTable } from "./CounterTable.js";
import { addCounter, addObject } from "./objectActions.js";
import { useSpriteImages } from "./useSpriteImages.js";

type View = "objects" | "counters";

interface PendingDelete {
  collection: Extract<CollectionKey, "objects" | "counters">;
  id: string;
  name: string;
  usage: string;
}

/**
 * オブジェクトタブ: 上の切り替えで「オブジェクト」と「カウンタ」を行き来する
 */
export const ObjectsTab: React.FC<{ onEditSprite: (spriteId: string) => void }> = ({ onEditSprite }) => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("ObjectsTab must be used inside EditorStoreContext.Provider");

  const objects = useEditorStore((s) => s.game.objects);
  const counters = useEditorStore((s) => s.game.counters);
  const sprites = useEditorStore((s) => s.game.assets.sprites);
  const backgroundColor = useEditorStore((s) => s.game.metadata.backgroundColor);
  const selection = useEditorStore((s) => s.selection);
  const spriteImages = useSpriteImages(sprites);

  const [view, setView] = useState<View>(selection?.collection === "counters" ? "counters" : "objects");
  const [linkCollider, setLinkCollider] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  // エラー一覧から移ってきたときなど、選択に合わせて表示を切り替える
  useEffect(() => {
    if (selection?.collection === "counters") setView("counters");
    else if (selection?.collection === "objects") setView("objects");
  }, [selection]);

  const selectedObjectId = selection?.collection === "objects" ? selection.id : null;
  const selectedIndex = objects.findIndex((o) => o.id === selectedObjectId);
  const selectedObject = objects[selectedIndex];
  const selectedCounterId = selection?.collection === "counters" ? selection.id : null;

  /** 使われていれば確認を出し、使われていなければすぐ削除する */
  const requestDelete = (collection: PendingDelete["collection"], id: string) => {
    const game = store.getState().game;
    const item = collection === "objects" ? game.objects.find((o) => o.id === id) : game.counters.find((c) => c.id === id);
    if (!item) return;
    const usage = describeReferences(findReferences(game, collection, id));
    if (usage) {
      setPendingDelete({ collection, id, name: "name" in item ? item.name : item.label, usage });
    } else {
      store.getState().removeItem(collection, id);
    }
  };

  const duplicate = (id: string) => {
    const newId = store.getState().duplicateItem("objects", id);
    if (newId) store.getState().select({ collection: "objects", id: newId });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-white">オブジェクト</h2>
        <div role="tablist" aria-label="編集するもの" className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          {(
            [
              { id: "objects", label: `オブジェクト（${objects.length}）` },
              { id: "counters", label: `カウンタ（${counters.length}）` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={view === t.id}
              onClick={() => setView(t.id)}
              className={`rounded-md px-3 py-1 text-xs font-bold ${
                view === t.id ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {view === "objects" ? (
        <>
          <Stage
            store={store}
            objects={objects}
            backgroundColor={backgroundColor}
            spriteImages={spriteImages}
            selectedId={selectedObjectId}
            linkCollider={linkCollider}
            onRequestDelete={(id) => requestDelete("objects", id)}
          />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
            <ObjectList
              objects={objects}
              spriteImages={spriteImages}
              selectedId={selectedObjectId}
              onSelect={(id) => store.getState().select({ collection: "objects", id })}
              onAdd={() => addObject(store)}
              onDuplicate={duplicate}
              onDelete={(id) => requestDelete("objects", id)}
            />
            {selectedObject ? (
              <ObjectInspector
                key={selectedObject.id}
                object={selectedObject}
                index={selectedIndex}
                sprites={sprites}
                spriteImages={spriteImages}
                linkCollider={linkCollider}
                onLinkColliderChange={setLinkCollider}
                onEditSprite={onEditSprite}
              />
            ) : (
              <p className="self-start rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
                ステージか一覧でオブジェクトを選ぶと、ここで細かく設定できます。
              </p>
            )}
          </div>
        </>
      ) : (
        <CounterTable
          counters={counters}
          selectedId={selectedCounterId}
          onAdd={() => addCounter(store)}
          onDelete={(id) => requestDelete("counters", id)}
        />
      )}

      {pendingDelete && (
        <Dialog
          title="削除の確認"
          confirmLabel="削除する"
          danger
          onConfirm={() => {
            store.getState().removeItem(pendingDelete.collection, pendingDelete.id);
            setPendingDelete(null);
          }}
          onCancel={() => setPendingDelete(null)}
        >
          <p>
            「{pendingDelete.name}」は{pendingDelete.usage}。
          </p>
          <p className="mt-2 text-xs text-slate-400">
            削除すると、使っている場所がエラーになります。取り消し（Ctrl+Z）で元に戻せます。
          </p>
        </Dialog>
      )}
    </div>
  );
};
