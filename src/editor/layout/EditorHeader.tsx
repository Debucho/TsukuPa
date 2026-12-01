import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Gamepad2,
  Menu,
  Play,
  Redo2,
  Share2,
  Undo2,
} from "lucide-react";
import { useEditorStore } from "../store/hooks.js";

export type MenuAction =
  | { type: "new" }
  | { type: "sample"; sample: "watermelon" | "trash" | "dodge" }
  | { type: "import" }
  | { type: "export" }
  | { type: "player" }
  | { type: "licenses" };

interface EditorHeaderProps {
  onPlaytest: () => void;
  onShare: () => void;
  onMenu: (action: MenuAction) => void;
}

const MENU_ITEMS: { label: string; action: MenuAction; dividerBefore?: boolean }[] = [
  { label: "新規作成", action: { type: "new" } },
  { label: "サンプルから開く：スイカ割り", action: { type: "sample", sample: "watermelon" }, dividerBefore: true },
  { label: "サンプルから開く：ゴミ分別", action: { type: "sample", sample: "trash" } },
  { label: "サンプルから開く：メテオ回避", action: { type: "sample", sample: "dodge" } },
  { label: "JSONを読み込む", action: { type: "import" }, dividerBefore: true },
  { label: "JSONを書き出す", action: { type: "export" } },
  { label: "プレイヤー画面へ", action: { type: "player" }, dividerBefore: true },
  { label: "ライセンス", action: { type: "licenses" } },
];

function formatTime(ms: number): string {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

export const EditorHeader: React.FC<EditorHeaderProps> = ({ onPlaytest, onShare, onMenu }) => {
  const title = useEditorStore((s) => s.game.metadata.title);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const issueCount = useEditorStore((s) => s.issues.length);
  const savedAt = useEditorStore((s) => s.savedAt);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const blocked = issueCount > 0;
  const iconButton =
    "rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-slate-800";

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-blue-900/60 bg-[#01104b]/95 px-4 py-2.5 shadow-lg backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700">
          <Gamepad2 className="h-4.5 w-4.5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-300/80">ゲームエディタ</p>
          <h1 className="truncate text-sm font-extrabold text-white" title={title}>
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button onClick={undo} disabled={!canUndo} className={iconButton} title="取り消し (Ctrl+Z)" aria-label="取り消し">
          <Undo2 className="h-4 w-4" />
        </button>
        <button onClick={redo} disabled={!canRedo} className={iconButton} title="やり直し (Ctrl+Shift+Z)" aria-label="やり直し">
          <Redo2 className="h-4 w-4" />
        </button>
        <span className="ml-1 text-[11px] tabular-nums text-blue-200/70" aria-live="polite">
          {savedAt ? `保存済み ${formatTime(savedAt)}` : "未保存"}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={onPlaytest}
          disabled={blocked}
          title={blocked ? `エラーが${issueCount}件あるため遊べません` : "テストプレイ"}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
        >
          <Play className="h-4 w-4" />
          {blocked ? `エラー${issueCount}件` : "テストプレイ"}
        </button>
        <button
          onClick={onShare}
          disabled={blocked}
          title={blocked ? "エラーを直すと共有できます" : "共有URLを作る"}
          className="flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm font-bold text-slate-100 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Share2 className="h-4 w-4" />
          共有
        </button>

        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-sm font-bold text-slate-100 hover:bg-slate-700"
          >
            <Menu className="h-4 w-4" />
            <ChevronDown className="h-3.5 w-3.5" />
            <span className="sr-only">メニュー</span>
          </button>
          {menuOpen && (
            <ul
              role="menu"
              className="absolute right-0 top-full z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 py-1 shadow-2xl"
            >
              {MENU_ITEMS.map((item) => (
                <li key={item.label} role="none" className={item.dividerBefore ? "mt-1 border-t border-slate-800 pt-1" : ""}>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onMenu(item.action);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800 focus-visible:bg-slate-800 focus-visible:outline-none"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </header>
  );
};
