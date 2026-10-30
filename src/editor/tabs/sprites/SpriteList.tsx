import React from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import type { ValidationIssue } from "../../store/validation.js";
import { issuesAt } from "../../store/validation.js";
import { addSprite, MAX_SPRITES } from "./spriteActions.js";

interface SpriteListProps {
  store: EditorStore;
  game: GameDefinition;
  issues: ValidationIssue[];
  images: Map<string, string>;
  selectedId: string | null;
  onDelete: (id: string) => void;
}

const smallButton =
  "flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * スプライトの一覧: 縮小画像・名前・コマ数。追加・複製・削除
 */
export const SpriteList: React.FC<SpriteListProps> = ({ store, game, issues, images, selectedId, onDelete }) => {
  const sprites = game.assets.sprites;
  const full = sprites.length >= MAX_SPRITES;
  return (
    <section aria-labelledby="sprite-list-title" className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="sprite-list-title" className="text-sm font-extrabold text-white">
          スプライト <span className="text-xs font-bold tabular-nums text-slate-400">{sprites.length}/{MAX_SPRITES}</span>
        </h3>
        <button onClick={() => addSprite(store)} disabled={full} className={smallButton} title={full ? `スプライトは${MAX_SPRITES}個までです` : undefined}>
          <Plus className="h-3.5 w-3.5" />
          追加
        </button>
      </div>
      {sprites.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
          まだスプライトがありません。「追加」で白紙のキャンバスから描けます。
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto pr-1">
          {sprites.map((sprite, index) => {
            const isSelected = sprite.id === selectedId;
            const image = images.get(sprite.id);
            const hasError = issuesAt(issues, ["assets", "sprites", index]).length > 0;
            return (
              <li key={sprite.id}>
                <button
                  onClick={() => store.getState().select({ collection: "sprites", id: sprite.id })}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                    isSelected ? "bg-blue-600/30 ring-1 ring-blue-500" : "hover:bg-slate-800"
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-950">
                    {image && <img src={image} alt="" className="h-7 w-7 [image-rendering:pixelated]" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-100">{sprite.name}</span>
                  {hasError && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="エラーあり" />}
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400">{sprite.frames.length}コマ</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {selectedId && sprites.some((s) => s.id === selectedId) && (
        <div className="flex gap-2">
          <button
            onClick={() => {
              const id = store.getState().duplicateItem("sprites", selectedId);
              if (id) store.getState().select({ collection: "sprites", id });
            }}
            disabled={full}
            className={smallButton}
          >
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
