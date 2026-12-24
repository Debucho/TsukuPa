import React, { useEffect, useRef, useState } from "react";
import type { GameDefinition } from "../../schemas/game.js";
import { encodeShareHash } from "../../serializer/index.js";
import { JSON_INPUT_MESSAGES, parsePlayableGame, readPlayableGameFile } from "../../sharing/game-file.js";
import { SHARE_DIALOG_NOTICE } from "../../editor/fields/notices.js";
import type { SampleGameKey } from "./sample-games.js";
import {
  Check,
  ChevronRight,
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
}

/** 右の列の狭い幅でも文字が折れない・はみ出さないボタンの共通の見た目 */
const panelButton =
  "flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-xs font-bold rounded-lg border transition-colors";
const plainButton = "bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-300";

/**
 * クリップボードに書く。https でない配信などで navigator.clipboard が無いときも、例外にせず失敗として返す
 * (エディタの共有ダイアログと同じ扱い)
 */
function writeClipboard(text: string): Promise<void> {
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (!clipboard?.writeText) return Promise.reject(new Error("clipboard is not available"));
  try {
    return clipboard.writeText(text);
  } catch (e) {
    return Promise.reject(e);
  }
}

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
    desc: "クリックをくり返して割る",
  },
  {
    id: "trash",
    title: "ゴミ箱シュート",
    icon: "🗑️",
    desc: "ドラッグして入れる",
  },
  {
    id: "dodge",
    title: "メテオ回避",
    icon: "☄️",
    desc: "10秒よけきろう",
  },
];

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
}) => {
  const [copied, setCopied] = useState(false);
  // 自動でコピーできなかったときに、選んでコピーしてもらう URL
  const [copyFailedUrl, setCopyFailedUrl] = useState<string | null>(null);
  const copyFailedRef = useRef<HTMLInputElement | null>(null);
  // 共有URLをコピーした (または出した) あとに、注意書きを出しておく
  const [showShareNotice, setShowShareNotice] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  // ゲームが替わったら、前のゲームの URL の欄は出さない
  useEffect(() => {
    setCopyFailedUrl(null);
    setCopied(false);
    setShowShareNotice(false);
  }, [currentGameDef]);

  useEffect(() => {
    // 自動でコピーできなかったときは、出した欄の文字を選んでおく
    if (copyFailedUrl) copyFailedRef.current?.select();
  }, [copyFailedUrl]);

  const handleCopyShareUrl = async () => {
    let url: string;
    try {
      url = `${window.location.origin}${window.location.pathname}${await encodeShareHash(currentGameDef)}`;
    } catch (e) {
      console.error("Failed to encode share url", e);
      return;
    }
    try {
      await writeClipboard(url);
      setCopyFailedUrl(null);
      setShowShareNotice(true);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Failed to copy share url", e);
      setCopied(false);
      setShowShareNotice(true);
      setCopyFailedUrl(url);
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
    // 自分で入力したデータなので、ゲームファイル向けの「送ってくれた人に知らせて」ではない文を出す
    const result = parsePlayableGame(jsonText, JSON_INPUT_MESSAGES);
    if (!result.ok) return setJsonError(result.error);
    onLoadCustomGame(result.game);
    setShowJsonModal(false);
  };

  return (
    <div className="flex flex-col gap-4 bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 sm:p-4 backdrop-blur-md shadow-lg text-slate-200">
      {/* サンプルゲーム切り替え (右の列では、絵を左・名前と説明を右にした横長のボタン) */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-extrabold tracking-wider text-slate-400">サンプルゲーム</span>
        <div className="grid grid-cols-3 xl:grid-cols-1 gap-1.5 sm:gap-2">
          {sampleGames.map((game) => {
            const isSelected = currentGameId === game.id;
            return (
              <button
                key={game.id}
                onClick={() => onSelectGame(game.id)}
                className={`flex min-w-0 flex-col xl:flex-row items-center xl:justify-start gap-1 xl:gap-2.5 px-1 py-2.5 sm:p-2.5 rounded-lg border transition-all text-center xl:text-left ${
                  isSelected
                    ? "bg-blue-600/30 border-blue-500 text-white shadow-md shadow-blue-500/20"
                    : "bg-slate-800/60 border-slate-700/60 hover:bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                <span className="text-2xl shrink-0">{game.icon}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap">{game.title}</span>
                  <span className="text-[10px] text-slate-400 mt-0.5 hidden sm:inline">{game.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ゲームの操作 */}
      <div className="flex flex-col gap-2 pt-3 border-t border-slate-700/60">
        <button
          onClick={onReplay}
          className={`${panelButton} w-full py-2 border-emerald-500 bg-emerald-600 hover:bg-emerald-500 text-white shadow`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          最初から
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onTogglePause}
            className={`${panelButton} ${isPaused ? "bg-amber-600 border-amber-500 text-white" : plainButton}`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5 shrink-0" /> : <Pause className="w-3.5 h-3.5 shrink-0" />}
            {isPaused ? "再開" : "一時停止"}
          </button>

          <button
            onClick={onToggleMute}
            aria-pressed={muted}
            className={`${panelButton} ${muted ? "bg-red-900/40 border-red-600 text-red-300" : plainButton}`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 shrink-0" /> : <Volume2 className="w-3.5 h-3.5 shrink-0" />}
            {muted ? "消音中" : "音あり"}
          </button>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-slate-400 select-none cursor-pointer">
          <input
            type="checkbox"
            checked={autoReplay}
            onChange={onToggleAutoReplay}
            className="rounded bg-slate-800 border-slate-600 text-blue-500 focus:ring-0"
          />
          おわったら もう一度
        </label>
      </div>

      {/* 共有とファイル */}
      <div className="flex flex-col gap-2 pt-3 border-t border-slate-700/60">
        <button
          onClick={handleCopyShareUrl}
          className={`${panelButton} w-full ${plainButton}`}
          title="共有URLをクリップボードにコピー"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          ) : (
            <Share2 className="w-3.5 h-3.5 shrink-0" />
          )}
          {copied ? "コピーしました" : "URLをコピー"}
        </button>

        {/* コピーしたとき・URL を出したときは、エディタの共有ダイアログと同じ注意書きを出す */}
        {showShareNotice && (
          <p className="text-[11px] leading-relaxed text-slate-400">{SHARE_DIALOG_NOTICE}</p>
        )}

        {copyFailedUrl && (
          <div className="flex flex-col gap-1.5">
            <p role="status" className="text-xs text-slate-400">
              自動でコピーできませんでした。下の文字を選んでコピーしてください。
            </p>
            <label htmlFor="player-share-url" className="sr-only">
              共有URL
            </label>
            <input
              ref={copyFailedRef}
              id="player-share-url"
              readOnly
              value={copyFailedUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-200"
            />
          </div>
        )}

        <label className={`${panelButton} w-full cursor-pointer ${plainButton}`}>
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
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
      </div>

      {/* くわしい人向け (当たり判定と JSON はたたんでおく) */}
      <details className="group pt-3 border-t border-slate-700/60">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-200 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="w-3.5 h-3.5 shrink-0 transition-transform group-open:rotate-90" />
          くわしい人向け
        </summary>
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
          <button
            onClick={onToggleHitboxes}
            aria-pressed={showHitboxes}
            className={`${panelButton} ${showHitboxes ? "bg-rose-900/60 border-rose-500 text-rose-300" : plainButton}`}
          >
            {showHitboxes ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
            当たり判定
          </button>

          <button onClick={handleOpenJsonModal} className={`${panelButton} ${plainButton}`}>
            <Copy className="w-3.5 h-3.5 shrink-0" />
            JSONを見る・直す
          </button>
        </div>
      </details>

      {/* JSON編集モーダル */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 w-full max-w-2xl max-h-[85vh] flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700">
              <h3 className="text-sm font-bold text-slate-200">
                ゲームのデータ（JSON）
              </h3>
              <button
                onClick={() => setShowJsonModal(false)}
                aria-label="閉じる"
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
                このデータで遊ぶ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
