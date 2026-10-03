import React from "react";
import type { GameState } from "../types.js";
import { Activity, Clock, Layers, ShieldAlert, Sparkles, XCircle } from "lucide-react";

interface DebugHUDProps {
  state: GameState;
  remainingTime: number;
  totalTime: number;
  counters: Record<string, { value: number; label: string; min: number; max: number }>;
  showHitboxes: boolean;
  isPaused: boolean;
}

export const DebugHUD: React.FC<DebugHUDProps> = ({
  state,
  remainingTime,
  totalTime,
  counters,
  showHitboxes,
  isPaused,
}) => {
  const getStatusBadge = () => {
    switch (state) {
      case "READY":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/40 animate-pulse">
            <Layers className="w-3.5 h-3.5" /> READY
          </span>
        );
      case "PLAYING":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <Activity className="w-3.5 h-3.5" /> PLAYING
          </span>
        );
      case "CLEAR":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <Sparkles className="w-3.5 h-3.5" /> CLEAR!!
          </span>
        );
      case "FAIL":
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
            <XCircle className="w-3.5 h-3.5" /> MISS...
          </span>
        );
    }
  };

  const counterEntries = Object.entries(counters);

  return (
    <div className="flex flex-col gap-3 bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 backdrop-blur-md shadow-lg text-slate-200">
      <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase font-extrabold tracking-wider text-slate-400">
            Engine State
          </span>
          {getStatusBadge()}
          {isPaused && (
            <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-900/60 text-amber-200 border border-amber-600">
              PAUSED
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-amber-300">
          <Clock className="w-4 h-4 text-amber-400" />
          <span>{remainingTime.toFixed(1)}s</span>
          <span className="text-xs text-slate-500">/ {totalTime}s</span>
        </div>
      </div>

      {/* カウンタ一覧 */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-400">
          <span>Active Counters ({counterEntries.length})</span>
          {showHitboxes && (
            <span className="flex items-center gap-1 text-[11px] text-rose-400 font-semibold">
              <ShieldAlert className="w-3 h-3" /> Hitbox ON
            </span>
          )}
        </div>

        {counterEntries.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-1">No active counters defined</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {counterEntries.map(([id, item]) => {
              const range = Math.max(1, item.max - item.min);
              const progress = Math.min(100, Math.max(0, ((item.value - item.min) / range) * 100));

              return (
                <div
                  key={id}
                  className="bg-slate-800/80 border border-slate-700/50 rounded-lg p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300 truncate max-w-[120px]">
                      {item.label || id}
                    </span>
                    <span className="font-mono text-sm font-extrabold text-cyan-300">
                      {item.value}{" "}
                      <span className="text-[10px] text-slate-500 font-normal">
                        ({item.min}~{item.max})
                      </span>
                    </span>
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
        )}
      </div>
    </div>
  );
};
