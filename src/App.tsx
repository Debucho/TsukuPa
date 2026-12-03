import React, { useEffect, useMemo, useState } from "react";
import type { GameDefinition } from "./schemas/game.js";
import { watermelonBashGame } from "./fixtures/watermelon-bash.js";
import { trashSortingGame } from "./fixtures/trash-sorting.js";
import { dodgeRockGame } from "./fixtures/dodge-rock.js";
import { GameEngine } from "./runtime/engine/game-engine.js";
import type { GameState } from "./runtime/types.js";
import { GameCanvas } from "./runtime/components/GameCanvas.js";
import { DebugHUD } from "./runtime/components/DebugHUD.js";
import { ControlPanel } from "./runtime/components/ControlPanel.js";
import { SlideModal } from "./runtime/components/SlideModal.js";
import { LicenseLinks } from "./sharing/LicenseLinks.js";
import { parsePlayableGame } from "./sharing/game-file.js";
import { Gamepad2, PencilRuler, Sparkles, Terminal } from "lucide-react";

interface AppProps {
  /** 最初に表示するゲーム (共有URLから開いた場合など)。省略時はスイカ割り */
  initialGame?: GameDefinition | null;
  /** 表示中のゲームをエディタで編集する */
  onEdit?: (game: GameDefinition) => void;
  /**
   * ゲームファイルや JSON から開いたゲーム。共有URLと同じく、注意画面と表示しないリストを通すために Root に渡す
   * (docs/share-url-length-design.md 案C)。渡さないときは、その場で読み込む
   */
  onOpenGame?: (game: GameDefinition) => void;
}

/**
 * プレイヤー画面: サンプルや共有URLのゲームを遊ぶ
 */
export const App: React.FC<AppProps> = ({ initialGame = null, onEdit, onOpenGame }) => {
  const engine = useMemo(() => new GameEngine(), []);

  const [currentGameId, setCurrentGameId] = useState<"watermelon" | "trash" | "dodge">("watermelon");
  const [currentGameDef, setCurrentGameDef] = useState<GameDefinition>(watermelonBashGame);

  const [gameState, setGameState] = useState<GameState>("READY");
  const [remainingTime, setRemainingTime] = useState<number>(10);
  const [totalTime, setTotalTime] = useState<number>(10);
  const [counters, setCounters] = useState<Record<string, { value: number; label: string; min: number; max: number }>>({});

  const [isPaused, setIsPaused] = useState<boolean>(false);
  // ゲームファイルを読めなかったときの案内
  const [fileError, setFileError] = useState<string | null>(null);
  const [showHitboxes, setShowHitboxes] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [autoReplay, setAutoReplay] = useState<boolean>(true);

  const [isSlideOpen, setIsSlideOpen] = useState<boolean>(false);
  const [lastResultMessage, setLastResultMessage] = useState<string>("");

  // エンジンコールバック設定
  useEffect(() => {
    engine.setCallbacks({
      onStateChange: (state) => {
        setGameState(state);
      },
      onCounterChange: () => {
        setCounters(engine.getCounters());
      },
      onTimeChange: (remaining, total) => {
        setRemainingTime(remaining);
        setTotalTime(total);
      },
      onGameEnd: (status, message) => {
        setLastResultMessage(`${status}: ${message || ""}`);
      },
    });

    const startGame = initialGame ?? watermelonBashGame;
    if (startGame.metadata.id.includes("trash")) setCurrentGameId("trash");
    else if (startGame.metadata.id.includes("dodge")) setCurrentGameId("dodge");

    setCurrentGameDef(startGame);
    engine.loadGame(startGame);
    setCounters(engine.getCounters());

    return () => {
      engine.dispose();
    };
  }, [engine, initialGame]);

  // サンプルゲーム切り替え
  const handleSelectGame = (id: "watermelon" | "trash" | "dodge") => {
    setCurrentGameId(id);
    let target = watermelonBashGame;
    if (id === "trash") target = trashSortingGame;
    if (id === "dodge") target = dodgeRockGame;

    setCurrentGameDef(target);
    engine.loadGame(target);
    setCounters(engine.getCounters());
  };

  const handleReplay = () => {
    engine.restart();
  };

  const handleTogglePause = () => {
    const paused = engine.togglePause();
    setIsPaused(paused);
  };

  const handleToggleHitboxes = () => {
    const show = engine.toggleHitboxes();
    setShowHitboxes(show);
  };

  const handleToggleMute = () => {
    const isMute = engine.toggleMute();
    setMuted(isMute);
  };

  const handleToggleAutoReplay = () => {
    const next = !autoReplay;
    setAutoReplay(next);
    engine.setAutoReplay(next);
  };

  const handleLoadCustomGame = (game: GameDefinition) => {
    setFileError(null);
    if (onOpenGame) return onOpenGame(game);
    setCurrentGameDef(game);
    engine.loadGame(game);
    setCounters(engine.getCounters());
  };

  return (
    <div
      className="flex flex-col min-h-screen bg-[#0b0e14] text-slate-100"
      // ゲームファイル (.json) をドロップしても開ける (docs/share-url-length-design.md 案C)
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0];
        if (!file) return;
        e.preventDefault();
        void file.text().then((text) => {
          const result = parsePlayableGame(text);
          if (result.ok) handleLoadCustomGame(result.game);
          else setFileError(result.error);
        });
      }}
    >
      {/* トップナビゲーションバー */}
      <header className="flex items-center justify-between px-6 py-3.5 bg-[#01104b]/90 border-b border-blue-900/60 backdrop-blur-md sticky top-0 z-40 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-500/30">
            <Gamepad2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white flex items-center gap-2">
              ツクパ 10秒ゲーム最小実行エンジン
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/40">
                v1.0.0
              </span>
            </h1>
            <p className="text-xs text-blue-200/70 hidden sm:block">
              Phase 1 JSON Schema Driven 60FPS Microgame Runtime
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {onEdit && (
            <button
              onClick={() => onEdit(currentGameDef)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md cursor-pointer"
            >
              <PencilRuler className="w-3.5 h-3.5" />
              このゲームを編集
            </button>
          )}
          <button
            onClick={() => setIsSlideOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-lg bg-[#011eb6] hover:bg-blue-600 text-white transition-all shadow-md shadow-blue-600/30 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            仕様・操作説明書スライド
          </button>
        </div>
      </header>

      {/* メインレイアウト */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 md:p-6 flex flex-col gap-6">
        {fileError && (
          <p role="alert" className="mb-4 rounded-lg border border-rose-800 bg-rose-950/50 px-4 py-2 text-sm text-rose-100">
            {fileError}
          </p>
        )}
        {/* ゲームタイトル & 説明バナー */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-xs font-bold rounded bg-blue-900/60 text-blue-300 border border-blue-700">
                Active Game
              </span>
              <h2 className="text-lg font-black text-white">
                {currentGameDef.metadata.title}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {currentGameDef.metadata.description}
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-slate-400 bg-slate-950/70 px-3 py-1.5 rounded-lg border border-slate-800">
            <Terminal className="w-3.5 h-3.5 text-blue-400" />
            <span>Res: 480×270</span>
            <span className="text-slate-600">|</span>
            <span>FPS: 60 (Fixed)</span>
          </div>
        </div>

        {/* ゲーム画面 & サイドコントロール */}
        <div className="grid grid-cols-1 xl:grid-cols-[960px_minmax(0,1fr)] gap-6 items-start">
          {/* 左側: ゲームCanvas (表示幅は480の倍数) */}
          <div className="flex flex-col items-center gap-3">
            <GameCanvas engine={engine} />
            <div className="flex items-center justify-between w-full text-xs text-slate-400 px-1">
              <span>※ 画面内をクリックするとオーディオが安全にアンロックされます</span>
              {lastResultMessage && (
                <span className="font-semibold text-cyan-300">{lastResultMessage}</span>
              )}
            </div>
          </div>

          {/* 右側: デバッグHUD & コントロールパネル */}
          <div className="flex flex-col gap-4">
            <DebugHUD
              state={gameState}
              remainingTime={remainingTime}
              totalTime={totalTime}
              counters={counters}
              showHitboxes={showHitboxes}
              isPaused={isPaused}
            />

            <ControlPanel
              currentGameId={currentGameId}
              onSelectGame={handleSelectGame}
              onReplay={handleReplay}
              isPaused={isPaused}
              onTogglePause={handleTogglePause}
              showHitboxes={showHitboxes}
              onToggleHitboxes={handleToggleHitboxes}
              muted={muted}
              onToggleMute={handleToggleMute}
              autoReplay={autoReplay}
              onToggleAutoReplay={handleToggleAutoReplay}
              currentGameDef={currentGameDef}
              onLoadCustomGame={handleLoadCustomGame}
              onFileError={setFileError}
              onOpenSlides={() => setIsSlideOpen(true)}
            />
          </div>
        </div>
      </main>

      {/* フッター */}
      <footer className="mt-auto py-4 px-6 text-center text-xs text-slate-500 border-t border-slate-800">
        <p>ツクパ（TsukuPa!）— 10秒ゲームを作って、URLで共有して遊ぶ</p>
        <LicenseLinks className="mt-1 items-center sm:flex-row sm:justify-center sm:gap-4" />
      </footer>

      {/* 説明書スライドモーダル */}
      <SlideModal isOpen={isSlideOpen} onClose={() => setIsSlideOpen(false)} />
    </div>
  );
};
