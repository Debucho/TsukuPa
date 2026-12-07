import React, { useState } from "react";
import type { GameDefinition } from "../../schemas/game.js";
import { encodeShareHash } from "../../serializer/index.js";
import { parsePlayableGame, readPlayableGameFile } from "../../sharing/game-file.js";
import type { SampleGameKey } from "./sample-games.js";
import {
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";

interface ControlPanelProps {
  /** 選ばれているサンプルのボタン。サンプルでないゲームを開いているときは null */
  currentGameId: SampleGameKey | null;
  onSelectGame: (gameId: SampleGameKey) => void;
  onReplay: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  showHitboxes: boolean;
  onToggleHitboxes: () => void;
  muted: boolean;
  onToggleMute: () => void;
  autoReplay: boolean;
  onToggleAutoReplay: () => void;
  currentGameDef: GameDefinition;
  onLoadCustomGame: (game: GameDefinition) => void;
  /** ゲームファイルを読めなかったとき */
  onFileError: (message: string) => void;
  onOpenSlides: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  currentGameId,
  onSelectGame,
  onReplay,
  isPaused,
  onTogglePause,
  showHitboxes,
  onToggleHitboxes,
  muted,
  onToggleMute,
  autoReplay,
  onToggleAutoReplay,
  currentGameDef,
  onLoadCustomGame,
  onFileError,
  onOpenSlides,
}) => {
  const [copied, setCopied] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const sampleGames: Array<{
    id: SampleGameKey;
    title: string;
    icon: string;
    desc: string;
  }> = [
    {
      id: "watermelon",
      title: "スイカ割り",
      icon: "🍉",
      desc: "クリック連打で粉砕",
    },
    {
      id: "trash",
      title: "ゴミ分別",
      icon: "🗑️",
      desc: "ドラッグ＆ドロップ",
    },
    {
      id: "dodge",
      title: "メテオ回避",
      icon: "☄️",
      desc: "10秒生き残れ",
    },
  ];

  const handleCopyShareUrl = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}${await encodeShareHash(currentGameDef)}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Failed to copy share url", e);
    }
  };

  /** ゲームファイル (.json) から開く (docs/share-url-length-design.md 案C) */
  const handleOpenFile = async (file: File) => {
    const result = await readPlayableGameFile(file);
    if (result.ok) onLoadCustomGame(result.game);
    else onFileError(result.error);
  };

  const handleOpenJsonModal = () => {
    setJsonText(JSON.stringify(currentGameDef, null, 2));
    setJsonError(null);
    setShowJsonModal(true);
  };

  const handleApplyJson = () => {
    // 遊べるゲームかを確かめてから開く (共有URLと同じく、注意画面と表示しないリストを通る)
    const result = parsePlayableGame(jsonText);
    if (!result.ok) return setJsonError(result.error);
    onLoadCustomGame(result.game);
    setShowJsonModal(false);
  };

  return (
    <div className="flex flex-col gap-4 bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 backdrop-blur-md shadow-lg text-slate-200">
      {/* サンプルゲーム切り替えタブ */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs uppercase font-extrabold tracking-wider text-slate-400">
          Sample Microgames
        </span>
        <div className="grid grid-cols-3 gap-2">
          {sampleGames.map((game) => {
            const isSelected = currentGameId === game.id;
            return (
              <button
                key={game.id}
                onClick={() => onSelectGame(game.id)}
                className={`flex flex-col items-center justify-center p-2.5 rounded-lg border transition-all text-center ${
                  isSelected
                    ? "bg-blue-600/30 border-blue-500 text-white shadow-md shadow-blue-500/20"
                    : "bg-slate-800/60 border-slate-700/60 hover:bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                <span className="text-2xl mb-1">{game.icon}</span>
                <span className="text-xs font-bold">{game.title}</span>
                <span className="text-[10px] text-slate-400 mt-0.5 hidden sm:inline">
                  {game.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ゲーム制御ボタン */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
        <div className="flex items-center gap-2">
          <button
            onClick={onReplay}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>

          <button
            onClick={onTogglePause}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
              isPaused
                ? "bg-amber-600 border-amber-500 text-white"
                : "bg-slate-800 border-slate-700 hover:bg-slate-750 text-slate-300"
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? "Resume" : "Pause"}
          </button>

          <button
            onClick={onToggleHitboxes}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
              showHitboxes
                ? "bg-rose-900/60 border-rose-500 text-rose-300"
                : "bg-slate-800 border-slate-700 hover:bg-slate-750 text-slate-300"
            }`}
          >
            {showHitboxes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Hitbox
          </button>

          <button
            onClick={onToggleMute}
            className={`p-1.5 rounded-lg border transition-colors ${
              muted
                ? "bg-red-900/40 border-red-600 text-red-300"
                : "bg-slate-800 border-slate-700 hover:bg-slate-750 text-slate-300"
            }`}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <label className="flex items-center gap-1.5 text-xs text-slate-400 select-none cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={autoReplay}
              onChange={onToggleAutoReplay}
              className="rounded bg-slate-800 border-slate-600 text-blue-500 focus:ring-0"
            />
            Auto Replay
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyShareUrl}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300"
            title="共有URLをクリップボードにコピー"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Share URL"}
          </button>

          <label className="flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300">
            <FolderOpen className="w-3.5 h-3.5" />
            ファイルから開く
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void handleOpenFile(file);
              }}
            />
          </label>

          <button
            onClick={handleOpenJsonModal}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300"
          >
            <Copy className="w-3.5 h-3.5" />
            JSON
          </button>

          <button
            onClick={onOpenSlides}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors shadow"
          >
            <BookOpen className="w-3.5 h-3.5" />
            説明書スライド
          </button>
        </div>
      </div>

      {/* JSON編集モーダル */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 w-full max-w-2xl max-h-[85vh] flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700">
              <h3 className="text-sm font-bold text-slate-200">
                ゲーム定義 JSON インスペクタ / エディタ
              </h3>
              <button
                onClick={() => setShowJsonModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {jsonError && (
              <div className="p-2 text-xs bg-rose-950/80 border border-rose-700 text-rose-300 rounded">
                {jsonError}
              </div>
            )}

            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              className="flex-1 w-full min-h-[300px] p-3 font-mono text-xs bg-slate-950 border border-slate-800 rounded text-cyan-200 focus:outline-none focus:border-cyan-500 resize-none"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowJsonModal(false)}
                className="px-4 py-1.5 text-xs text-slate-400 hover:text-white"
              >
                キャンセル
              </button>
              <button
                onClick={handleApplyJson}
                className="px-4 py-1.5 text-xs font-bold rounded bg-cyan-600 hover:bg-cyan-500 text-white shadow"
              >
                適用して実行
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
