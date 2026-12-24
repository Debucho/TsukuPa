import React from "react";
import type { GameState } from "../types.js";
import { Activity, Clock, Layers, ShieldAlert, Sparkles, XCircle } from "lucide-react";

interface DebugHUDProps {
  state: GameState;
  remainingTime: number;
  /** ゲームの長さ (秒)。いまは表示に使わないが、呼び出し側との取り決めとして残す */
  totalTime: number;
  counters: Record<string, { value: number; label: string; min: number; max: number }>;
  showHitboxes: boolean;
  isPaused: boolean;
}

export const DebugHUD: React.FC<DebugHUDProps> = ({
  state,
  remainingTime,
  counters,
  showHitboxes,
  isPaused,
}) => {
  const badge = "flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-bold rounded-full border";
  const getStatusBadge = () => {
    switch (state) {
      case "READY":
        return (
          <span className={`${badge} bg-blue-500/20 text-blue-400 border-blue-500/40 animate-pulse`}>
            <Layers className="w-3.5 h-3.5" /> じゅんび
          </span>
        );
      case "PLAYING":
        return (
          <span className={`${badge} bg-amber-500/20 text-amber-300 border-amber-500/40`}>
            <Activity className="w-3.5 h-3.5" /> プレイ中
          </span>
        );
      case "CLEAR":
        return (
          <span className={`${badge} bg-emerald-500/20 text-emerald-300 border-emerald-500/40`}>
            <Sparkles className="w-3.5 h-3.5" /> クリア！
          </span>
        );
      case "FAIL":
        return (
          <span className={`${badge} bg-rose-500/20 text-rose-300 border-rose-500/40`}>
            <XCircle className="w-3.5 h-3.5" /> ミス…
          </span>
        );
    }
  };

  const counterEntries = Object.entries(counters);

  return (
    <div className="flex flex-col gap-3 bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 backdrop-blur-md shadow-lg text-slate-200">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs font-extrabold tracking-wider text-slate-400">いまのようす</span>
          <div className="flex items-center gap-1.5 whitespace-nowrap font-mono text-sm font-bold text-amber-300">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>のこり {remainingTime.toFixed(1)}秒</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {getStatusBadge()}
          {isPaused && (
            <span className="whitespace-nowrap px-2 py-0.5 text-xs font-semibold rounded bg-amber-900/60 text-amber-200 border border-amber-600">
              一時停止中
            </span>
          )}
          {showHitboxes && (
            <span className="flex items-center gap-1 whitespace-nowrap text-[11px] text-rose-400 font-semibold">
              <ShieldAlert className="w-3 h-3" /> 当たり判定を表示中
            </span>
          )}
        </div>
      </div>

      {/* カウンタ一覧 (カウンタが無いゲームでは欄ごと出さない) */}
      {counterEntries.length > 0 && (
        <div className="flex flex-col gap-2 pt-2 border-t border-slate-700/60">
          <span className="text-xs font-bold text-slate-400">カウンタ</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
            {counterEntries.map(([id, item]) => {
              const range = Math.max(1, item.max - item.min);
              const progress = Math.min(100, Math.max(0, ((item.value - item.min) / range) * 100));

              return (
                <div
                  key={id}
                  className="bg-slate-800/80 border border-slate-700/50 rounded-lg p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-300" title={item.label || id}>
                      {item.label || id}
                    </span>
                    <span className="shrink-0 font-mono text-sm font-extrabold text-cyan-300">{item.value}</span>
                  </div>
                  {/* プログレスバー */}
                  <div className="w-full bg-slate-700/60 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-cyan-400 h-full rounded-full transition-all duration-100 ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
