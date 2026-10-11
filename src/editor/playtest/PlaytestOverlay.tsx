import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { GameDefinition } from "../../schemas/game.js";
import { GameEngine } from "../../runtime/engine/game-engine.js";
import type { GameState } from "../../runtime/types.js";
import { GameCanvas } from "../../runtime/components/GameCanvas.js";
import { DebugHUD } from "../../runtime/components/DebugHUD.js";

interface PlaytestOverlayProps {
  /** 開いた時点のゲームデータ (プレイ中は編集できない) */
  game: GameDefinition;
  onClose: () => void;
}

type CounterView = Record<string, { value: number; label: string; min: number; max: number }>;

/**
 * テストプレイ。編集画面の上に重ねて表示し、Esc か「編集に戻る」で閉じる
 */
export const PlaytestOverlay: React.FC<PlaytestOverlayProps> = ({ game, onClose }) => {
  const engine = useMemo(() => new GameEngine(), []);

  const [state, setState] = useState<GameState>("READY");
  const [remaining, setRemaining] = useState(game.metadata.timeLimitSeconds);
  const [total, setTotal] = useState(game.metadata.timeLimitSeconds);
  const [counters, setCounters] = useState<CounterView>({});
  const [paused, setPaused] = useState(false);
  const [hitboxes, setHitboxes] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    engine.setCallbacks({
      onStateChange: setState,
      onCounterChange: () => setCounters(engine.getCounters()),
      onTimeChange: (r, t) => {
        setRemaining(r);
        setTotal(t);
      },
    });
    engine.loadGame(game);
    setCounters(engine.getCounters());
    return () => engine.dispose();
  }, [engine, game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toolButton = (active: boolean) =>
    `flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
      active
        ? "border-amber-500 bg-amber-600/80 text-white"
        : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
    }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="テストプレイ"
      className="fixed inset-0 z-40 overflow-y-auto bg-[#0b0e14]/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-blue-500"
            >
              <ArrowLeft className="h-4 w-4" />
              編集に戻る
            </button>
            <span className="text-xs text-slate-400">Esc でも戻れます</span>
          </div>
          <h2 className="text-base font-black text-white">テストプレイ：{game.metadata.title}</h2>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[960px_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <GameCanvas engine={engine} />
            <p className="text-xs text-slate-400">音を出すには、まずゲーム画面を一度クリックしてください。</p>
          </div>

          <div className="flex flex-col gap-4">
            <DebugHUD
              state={state}
              remainingTime={remaining}
              totalTime={total}
              counters={counters}
              showHitboxes={hitboxes}
              isPaused={paused}
            />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => engine.restart()} className={toolButton(false)}>
                <RotateCcw className="h-3.5 w-3.5" />
                最初から
              </button>
              <button onClick={() => setPaused(engine.togglePause())} className={toolButton(paused)}>
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {paused ? "再開" : "一時停止"}
              </button>
              <button onClick={() => setHitboxes(engine.toggleHitboxes())} className={toolButton(hitboxes)}>
                {hitboxes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                当たり判定
              </button>
              <button onClick={() => setMuted(engine.toggleMute())} className={toolButton(muted)}>
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {muted ? "消音中" : "音あり"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
