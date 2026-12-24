import React, { useEffect, useMemo, useState } from "react";
import type { GameDefinition } from "./schemas/game.js";
import { watermelonBashGame } from "./fixtures/watermelon-bash.js";
import { DEFAULT_CLEAR_MESSAGE, DEFAULT_FAIL_MESSAGE, GameEngine } from "./runtime/engine/game-engine.js";
import type { GameState } from "./runtime/types.js";
import { GameCanvas } from "./runtime/components/GameCanvas.js";
import { DebugHUD } from "./runtime/components/DebugHUD.js";
import { ControlPanel } from "./runtime/components/ControlPanel.js";
import { SAMPLE_GAMES, findSampleGameKey, type SampleGameKey } from "./runtime/components/sample-games.js";
import { SlideModal } from "./runtime/components/SlideModal.js";
import { LicenseLinks } from "./sharing/LicenseLinks.js";
import { readPlayableGameFile } from "./sharing/game-file.js";
import { Gamepad2, PencilRuler, Sparkles } from "lucide-react";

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

  const [currentGameId, setCurrentGameId] = useState<SampleGameKey | null>("watermelon");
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
        // 結果メッセージが空のゲームでは、エンジンが既定の文 (クリア！／しっぱい！) を渡してくる。
        // そのときは「クリア：クリア！」と重ねず、既定の文だけを出す
        const label = status === "CLEAR" ? "クリア" : "ミス";
        const defaultText = status === "CLEAR" ? DEFAULT_CLEAR_MESSAGE : DEFAULT_FAIL_MESSAGE;
        if (!message) setLastResultMessage(label);
        else if (message === defaultText) setLastResultMessage(message);
        else setLastResultMessage(`${label}：${message}`);
      },
    });

    const startGame = initialGame ?? watermelonBashGame;
    // サンプルかどうかは metadata.id の完全一致で見分ける (どれとも違えば、どのボタンも選ばない)
    setCurrentGameId(findSampleGameKey(startGame));

    setCurrentGameDef(startGame);
    setLastResultMessage("");
    engine.loadGame(startGame);
    setCounters(engine.getCounters());

    return () => {
      engine.dispose();
    };
  }, [engine, initialGame]);

  // サンプルゲーム切り替え
  const handleSelectGame = (id: SampleGameKey) => {
    setCurrentGameId(id);
    const target = SAMPLE_GAMES[id];

    setCurrentGameDef(target);
    // 前のゲームの結果の文を残さない
    setLastResultMessage("");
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
    // 前のゲームの結果の文を残さない (ファイル・ドロップ・JSON のどの道でも)
    setLastResultMessage("");
    if (onOpenGame) return onOpenGame(game);
    setCurrentGameId(findSampleGameKey(game));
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
        void readPlayableGameFile(file).then((result) => {
          if (result.ok) handleLoadCustomGame(result.game);
          else setFileError(result.error);
        });
      }}
    >
      {/* トップナビゲーションバー */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-6 py-3.5 bg-[#01104b]/90 border-b border-blue-900/60 backdrop-blur-md sticky top-0 z-40 shadow-lg">
        <div className="flex min-w-0 items-center gap-3">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-500/30">
            <Gamepad2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white flex items-center gap-2">
              ツクパ（TsukuPa!）
            </h1>
            <p className="text-xs text-blue-200/70 hidden sm:block">
              10秒ゲームを作って、URLひとつで共有して遊べる
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onEdit && (
            <button
              onClick={() => onEdit(currentGameDef)}
              className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs font-extrabold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md cursor-pointer"
            >
              <PencilRuler className="w-3.5 h-3.5" />
              このゲームを編集
            </button>
          )}
          <button
            onClick={() => setIsSlideOpen(true)}
            className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs font-extrabold rounded-lg bg-[#011eb6] hover:bg-blue-600 text-white transition-all shadow-md shadow-blue-600/30 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            しくみの説明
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
        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="whitespace-nowrap px-2 py-0.5 text-xs font-bold rounded bg-blue-900/60 text-blue-300 border border-blue-700">
                遊んでいるゲーム
              </span>
              <h2 className="text-lg font-black text-white">
                {currentGameDef.metadata.title}
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {currentGameDef.metadata.description}
            </p>
          </div>
        </div>

        {/* ゲーム画面 & サイドコントロール */}
        <div className="grid grid-cols-1 xl:grid-cols-[960px_minmax(0,1fr)] gap-6 items-start">
          {/* 左側: ゲームCanvas (表示幅は480の倍数) */}
          <div className="flex flex-col items-center gap-3">
            <GameCanvas engine={engine} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 w-full text-xs text-slate-400 px-1">
              <span>音を出すには、まずゲーム画面を一度クリックしてください。</span>
              {lastResultMessage && (
                <span className="font-semibold text-cyan-300">{lastResultMessage}</span>
              )}
            </div>
          </div>

          {/* 右側: デバッグHUD & コントロールパネル */}
          <div className="flex min-w-0 flex-col gap-4">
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
