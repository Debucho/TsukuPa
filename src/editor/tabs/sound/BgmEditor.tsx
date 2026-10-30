import React, { useContext, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Play, Square } from "lucide-react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { NumberField, TextField } from "../../fields/Fields.js";
import {
  defaultLowPitch,
  loopSeconds,
  MAX_PITCH,
  MIN_PITCH,
  noteName,
  stepSeconds,
  timeLimitStep,
  TOTAL_STEPS,
  type TrackKey,
} from "../../sound/piano-roll.js";
import { previewBgm, stopBgmPreview } from "../../sound/preview.js";
import { PianoRoll, VISIBLE_PITCHES } from "./PianoRoll.js";

const TRACKS: { id: TrackKey; label: string; description: string; fallbackLow: number }[] = [
  { id: "lead", label: "メロディ", description: "矩形波", fallbackLow: 60 },
  { id: "bass", label: "ベース", description: "三角波", fallbackLow: 36 },
  { id: "percussion", label: "ドラム", description: "ノイズ", fallbackLow: 60 },
];

/** 再生の開始は、実行エンジンが 0.05 秒後に予約するのに合わせる */
const START_DELAY_MS = 50;

/**
 * BGMの打ち込み: 題名・テンポ・再生・トラックの切り替え・ピアノロール
 */
export const BgmEditor: React.FC = () => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("BgmEditor must be used inside EditorStoreContext.Provider");
  const bgm = useEditorStore((s) => s.game.assets.bgm);
  const timeLimit = useEditorStore((s) => s.game.metadata.timeLimitSeconds);

  const [track, setTrack] = useState<TrackKey>("lead");
  const [lowPitch, setLowPitch] = useState(() => defaultLowPitch(bgm.tracks.lead, 60));
  const [playing, setPlaying] = useState(false);
  const [playStep, setPlayStep] = useState<number | null>(null);
  const startRef = useRef(0);

  // 再生中の位置 (画面の線)
  useEffect(() => {
    if (!playing) {
      setPlayStep(null);
      return;
    }
    let frame = 0;
    const tick = () => {
      const elapsed = (performance.now() - startRef.current) / 1000;
      setPlayStep(elapsed < 0 ? 0 : Math.floor(elapsed / stepSeconds(bgm.bpm)) % TOTAL_STEPS);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, bgm.bpm]);

  // タブを離れたら止める
  useEffect(() => () => stopBgmPreview(), []);

  const play = () => {
    previewBgm(store.getState().game.assets.bgm);
    startRef.current = performance.now() + START_DELAY_MS;
    setPlaying(true);
  };
  const stop = () => {
    stopBgmPreview();
    setPlaying(false);
  };

  const switchTrack = (t: TrackKey) => {
    setTrack(t);
    const def = TRACKS.find((x) => x.id === t)!;
    if (t !== "percussion") setLowPitch(defaultLowPitch(bgm.tracks[t], def.fallbackLow));
  };

  const loop = loopSeconds(bgm.bpm);
  const limit = timeLimitStep(bgm.bpm, timeLimit);
  const maxLow = MAX_PITCH - VISIBLE_PITCHES + 1;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <TextField
          label="題名（編集画面だけに表示）"
          value={bgm.title}
          path={["assets", "bgm", "title"]}
          maxLength={30}
          onChange={(v, key) => store.getState().edit((d) => void (d.assets.bgm.title = v), { coalesceKey: key })}
          onBlur={() => store.getState().endCoalesce()}
        />
        <NumberField
          label="テンポ（BPM 60〜240）"
          value={bgm.bpm}
          path={["assets", "bgm", "bpm"]}
          min={60}
          max={240}
          onChange={(v, key) => store.getState().edit((d) => void (d.assets.bgm.bpm = v), { coalesceKey: key })}
          onBlur={() => store.getState().endCoalesce()}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {playing ? (
          <button onClick={stop} className="flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-sm font-bold text-white hover:bg-slate-600">
            <Square className="h-4 w-4" />
            停止
          </button>
        ) : (
          <button onClick={play} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-500">
            <Play className="h-4 w-4" />
            再生
          </button>
        )}
        <p className="text-xs text-slate-400">
          1周 {loop.toFixed(1)}秒。
          {limit !== null
            ? `制限時間（${timeLimit}秒）で流れるのは赤い線まで。`
            : `制限時間（${timeLimit}秒）の間に曲が繰り返します。`}
          {playing && " 変更は、再生し直すと反映されます。"}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="トラック" className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          {TRACKS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={track === t.id}
              onClick={() => switchTrack(t.id)}
              className={`rounded-md px-3 py-1 text-xs font-bold ${track === t.id ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"}`}
            >
              {t.label}
              <span className="ml-1 text-[10px] font-normal opacity-70">{t.description}</span>
            </button>
          ))}
        </div>
        {track !== "percussion" && (
          <div className="flex items-center gap-1 text-xs text-slate-300">
            <span>
              {noteName(lowPitch)}〜{noteName(lowPitch + VISIBLE_PITCHES - 1)}
            </span>
            <button
              onClick={() => setLowPitch((p) => Math.min(maxLow, p + 12))}
              disabled={lowPitch >= maxLow}
              aria-label="1オクターブ上を表示"
              className="rounded-md border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700 disabled:opacity-40"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              onClick={() => setLowPitch((p) => Math.max(MIN_PITCH, p - 12))}
              disabled={lowPitch <= MIN_PITCH}
              aria-label="1オクターブ下を表示"
              className="rounded-md border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700 disabled:opacity-40"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-400">
        {track === "percussion"
          ? "マスを押すとドラムが鳴ります。もう一度押すと消えます。"
          : "マスを押すと音を置き、置いた音を押すと消します。音の右端（白い部分）を横に引くと伸ばせます。同じトラックで同時に鳴る音は1つだけです。"}
      </p>

      <PianoRoll store={store} bgm={bgm} track={track} lowPitch={lowPitch} playStep={playStep} limitStep={limit} />
    </div>
  );
};
