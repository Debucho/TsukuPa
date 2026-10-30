import React from "react";
import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore } from "../../store/store.js";
import { NumberField } from "../../fields/Fields.js";
import { duplicateFrame, editSprite, MAX_FRAMES } from "./spriteActions.js";

interface FrameStripProps {
  store: EditorStore;
  sprite: Sprite;
  spriteIndex: number;
  frameIndex: number;
  onSelect: (frameIndex: number) => void;
  /** 削除・並べ替え (コマ番号がずれる操作)。確認は呼び出し側で行う */
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
}

const smallButton =
  "flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * コマ (1〜4) の選択・追加・削除・並べ替えと、再生速度
 */
export const FrameStrip: React.FC<FrameStripProps> = ({ store, sprite, spriteIndex, frameIndex, onSelect, onRemove, onMove }) => {
  const count = sprite.frames.length;
  return (
    <section aria-labelledby="frame-strip-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h4 id="frame-strip-title" className="text-xs font-bold text-slate-300">
          コマ
        </h4>
        <div role="tablist" aria-labelledby="frame-strip-title" className="flex gap-1">
          {sprite.frames.map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === frameIndex}
              onClick={() => onSelect(i)}
              className={`h-8 w-8 rounded-md text-sm font-bold ${
                i === frameIndex ? "bg-blue-600 text-white" : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            const next = duplicateFrame(store, sprite.id, frameIndex);
            if (next !== null) onSelect(next);
          }}
          disabled={count >= MAX_FRAMES}
          title={count >= MAX_FRAMES ? `コマは${MAX_FRAMES}つまでです` : "いまのコマを複製して後ろに足す"}
          className={smallButton}
        >
          <Plus className="h-3.5 w-3.5" />
          コマを足す
        </button>
        <button onClick={() => onMove(-1)} disabled={frameIndex === 0} className={smallButton} aria-label="このコマを前へ">
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button onClick={() => onMove(1)} disabled={frameIndex >= count - 1} className={smallButton} aria-label="このコマを後ろへ">
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button onClick={onRemove} disabled={count <= 1} title={count <= 1 ? "コマは1つ以上必要です" : undefined} className={`${smallButton} hover:border-rose-600 hover:text-rose-200`}>
          <Trash2 className="h-3.5 w-3.5" />
          このコマを消す
        </button>
      </div>
      <div className="w-48">
        <NumberField
          label="再生速度（1秒に何コマ。1〜30）"
          value={sprite.frameRate}
          path={["assets", "sprites", spriteIndex, "frameRate"]}
          min={1}
          max={30}
          onChange={(v, key) => editSprite(store, sprite.id, (s) => void (s.frameRate = v), { coalesceKey: key })}
          onBlur={() => store.getState().endCoalesce()}
        />
      </div>
    </section>
  );
};
