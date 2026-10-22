import React from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type { GameObject } from "../../../schemas/object.js";
import { FieldErrors, useFieldIssues } from "../../fields/Fields.js";
import { issuesAt } from "../../store/validation.js";
import { useEditorStore } from "../../store/hooks.js";
import { MAX_OBJECTS } from "./objectActions.js";

interface ObjectListProps {
  objects: GameObject[];
  spriteImages: Map<string, string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

const smallButton =
  "flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * オブジェクトの一覧: 追加・複製・削除。表示順 (レイヤー) を併記する
 */
export const ObjectList: React.FC<ObjectListProps> = ({
  objects,
  spriteImages,
  selectedId,
  onSelect,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const issues = useEditorStore((s) => s.issues);
  const listIssues = useFieldIssues(["objects"]);
  const full = objects.length >= MAX_OBJECTS;

  return (
    <section aria-labelledby="object-list-title" className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="object-list-title" className="text-sm font-extrabold text-white">
          一覧 <span className="text-xs font-bold text-slate-400 tabular-nums">{objects.length}/{MAX_OBJECTS}</span>
        </h3>
        <button onClick={onAdd} disabled={full} className={smallButton} title={full ? `オブジェクトは${MAX_OBJECTS}個までです` : undefined}>
          <Plus className="h-3.5 w-3.5" />
          追加
        </button>
      </div>
      <FieldErrors issues={listIssues} />

      {objects.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
          まだオブジェクトがありません。「追加」で置いてみましょう。
        </p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1">
          {objects.map((obj, index) => {
            const hasError = issuesAt(issues, ["objects", index]).length > 0;
            const image = spriteImages.get(obj.spriteId);
            const isSelected = obj.id === selectedId;
            return (
              <li key={obj.id}>
                <button
                  onClick={() => onSelect(obj.id)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                    isSelected ? "bg-blue-600/30 ring-1 ring-blue-500" : "hover:bg-slate-800"
                  }`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-950">
                    {image && <img src={image} alt="" className="h-5 w-5 [image-rendering:pixelated]" />}
                  </span>
                  <span className={`min-w-0 flex-1 truncate ${obj.visible ? "text-slate-100" : "text-slate-400"}`}>
                    {obj.name}
                  </span>
                  {hasError && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="エラーあり" />}
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400" title="表示順">
                    L{obj.layer}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedId && objects.some((o) => o.id === selectedId) && (
        <div className="flex gap-2">
          <button onClick={() => onDuplicate(selectedId)} disabled={full} className={smallButton}>
            <Copy className="h-3.5 w-3.5" />
            複製
          </button>
          <button onClick={() => onDelete(selectedId)} className={`${smallButton} hover:border-rose-600 hover:text-rose-200`}>
            <Trash2 className="h-3.5 w-3.5" />
            削除
          </button>
        </div>
      )}
    </section>
  );
};
