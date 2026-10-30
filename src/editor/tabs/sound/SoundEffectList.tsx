import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Copy, Play, Plus, Trash2 } from "lucide-react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import type { ValidationIssue } from "../../store/validation.js";
import { issuesAt } from "../../store/validation.js";
import { CUSTOM_SE_PARAMS, randomSoundParams, SE_PRESETS, type SoundParams } from "../../sound/se-presets.js";
import { previewSoundEffect } from "../../sound/preview.js";
import { addSoundEffect, MAX_SOUND_EFFECTS } from "./soundActions.js";

interface SoundEffectListProps {
  store: EditorStore;
  game: GameDefinition;
  issues: ValidationIssue[];
  selectedId: string | null;
  onDelete: (id: string) => void;
}

const smallButton =
  "flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * 効果音の一覧: 追加 (ひな形・おまかせ・カスタム)・複製・削除・試し聴き
 */
export const SoundEffectList: React.FC<SoundEffectListProps> = ({ store, game, issues, selectedId, onDelete }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const list = game.assets.soundEffects;
  const full = list.length >= MAX_SOUND_EFFECTS;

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

  const add = (params: SoundParams, name: string) => {
    setMenuOpen(false);
    const id = addSoundEffect(store, params, name);
    const se = store.getState().game.assets.soundEffects.find((s) => s.id === id);
    if (se) previewSoundEffect(se);
  };

  const menuItem = (label: string, description: string, onClick: () => void) => (
    <button key={label} role="menuitem" onClick={onClick} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-slate-800">
      <span className="text-sm font-bold text-slate-100">{label}</span>
      <span className="text-[11px] text-slate-400">{description}</span>
    </button>
  );

  return (
    <section aria-labelledby="se-list-title" className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="se-list-title" className="text-sm font-extrabold text-white">
          効果音 <span className="text-xs font-bold tabular-nums text-slate-400">{list.length}/{MAX_SOUND_EFFECTS}</span>
        </h3>
        <div ref={menuRef} className="relative">
          <button onClick={() => setMenuOpen((o) => !o)} disabled={full} aria-haspopup="menu" aria-expanded={menuOpen} className={smallButton}>
            <Plus className="h-3.5 w-3.5" />
            追加
            <ChevronDown className="h-3 w-3" />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 z-20 mt-1 w-60 rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-xl">
              <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold text-slate-400">ひな形から作る</p>
              {SE_PRESETS.map((p) => menuItem(p.label, "選ぶと鳴ります", () => add(p.params, p.label)))}
              <div className="my-1 border-t border-slate-700" />
              {menuItem("おまかせ", "ランダムに作る", () => add(randomSoundParams(), `おまかせ${list.length + 1}`))}
              {menuItem("カスタム", "空から作る（ピコピコ・440Hz）", () => add(CUSTOM_SE_PARAMS, `効果音${list.length + 1}`))}
            </div>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
          まだ効果音がありません。「追加」でひな形から作ってみましょう。
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto pr-1">
          {list.map((se, index) => {
            const isSelected = se.id === selectedId;
            const hasError = issuesAt(issues, ["assets", "soundEffects", index]).length > 0;
            return (
              <li key={se.id} className="flex items-center gap-1">
                <button
                  onClick={() => store.getState().select({ collection: "soundEffects", id: se.id })}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                    isSelected ? "bg-blue-600/30 ring-1 ring-blue-500" : "hover:bg-slate-800"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-slate-100">{se.name}</span>
                  {hasError && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="エラーあり" />}
                </button>
                <button onClick={() => previewSoundEffect(se)} aria-label={`${se.name}を鳴らす`} className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white">
                  <Play className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedId && list.some((s) => s.id === selectedId) && (
        <div className="flex gap-2">
          <button
            onClick={() => {
              const id = store.getState().duplicateItem("soundEffects", selectedId);
              if (id) store.getState().select({ collection: "soundEffects", id });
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
