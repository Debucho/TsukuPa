import React, { useContext, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Play, Plus, Square, Trash2 } from "lucide-react";
import type { BgmInstrument } from "../../../schemas/audio.js";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { NumberField, TextField } from "../../fields/Fields.js";
import { Dialog } from "../../layout/Dialog.js";
import {
  defaultLowPitch,
  extraIndex,
  INSTRUMENT_DESCRIPTIONS,
  INSTRUMENT_LABELS,
  loopSeconds,
  MAX_EXTRA_TRACKS,
  MAX_PITCH,
  MIN_PITCH,
  noteName,
  stepSeconds,
  timeLimitStep,
  TOTAL_STEPS,
  trackKeys,
  trackLabel,
  trackNotes,
  trackVoice,
  type TrackKey,
  WAVE_NAMES,
} from "../../sound/piano-roll.js";
import { previewBgm, stopBgmPreview } from "../../sound/preview.js";
import { PianoRoll, VISIBLE_PITCHES } from "./PianoRoll.js";
import { addExtraTrack, removeExtraTrack } from "./soundActions.js";

/** 再生の開始は、実行エンジンが 0.05 秒後に予約するのに合わせる */
const START_DELAY_MS = 50;

/** トラックの音域の既定 (表示する最も低い音) */
const FALLBACK_LOW: Record<string, number> = { square: 60, sawtooth: 60, triangle: 36, drum: 60 };

const INSTRUMENTS: BgmInstrument[] = ["square", "triangle", "sawtooth", "drum"];

/**
 * BGMタブ: 題名・テンポ・再生・トラック (最初の3つ＋追加最大2つ)・ピアノロール
 */
export const BgmTab: React.FC = () => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("BgmTab must be used inside EditorStoreContext.Provider");
  const bgm = useEditorStore((s) => s.game.assets.bgm);
  const timeLimit = useEditorStore((s) => s.game.metadata.timeLimitSeconds);

  const [track, setTrack] = useState<TrackKey>("lead");
  const [lowPitch, setLowPitch] = useState(() => defaultLowPitch(bgm.tracks.lead, 60));
  const [playing, setPlaying] = useState(false);
  const [playStep, setPlayStep] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{ index: number; count: number } | null>(null);
  const startRef = useRef(0);

  const keys = trackKeys(bgm);
  const current: TrackKey = keys.includes(track) ? track : "lead";
  const voice = trackVoice(bgm, current);
  const extraCount = bgm.tracks.extra?.length ?? 0;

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
    const v = trackVoice(bgm, t);
    if (v !== "drum") setLowPitch(defaultLowPitch(trackNotes(bgm, t), FALLBACK_LOW[v] ?? 60));
  };

  const addTrack = (instrument: BgmInstrument) => {
    setAddOpen(false);
    const key = addExtraTrack(store, instrument);
    if (!key) return;
    setTrack(key);
    if (instrument !== "drum") setLowPitch(FALLBACK_LOW[instrument] ?? 60);
  };

  const requestRemove = (key: TrackKey) => {
    const i = extraIndex(key);
    if (i === null) return;
    const count = trackNotes(bgm, key).length;
    if (count > 0) setPendingRemove({ index: i, count });
    else doRemove(i);
  };
  const doRemove = (index: number) => {
    removeExtraTrack(store, index);
    setTrack("lead");
  };

  const loop = loopSeconds(bgm.bpm);
  const limit = timeLimitStep(bgm.bpm, timeLimit);
  const maxLow = MAX_PITCH - VISIBLE_PITCHES + 1;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h2 className="text-lg font-black text-white">BGM</h2>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <TextField
          label="題名（編集画面だけに表示）"
          value={bgm.title}
          path={["assets", "bgm", "title"]}
          maxLength={30}
          // 題名は空でもよい (1曲だけで、名前で参照されない)。空のときは「題名なし」と薄く出す (確認メモ#002)
          placeholder="（題名なし）"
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
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="トラック" className="flex flex-wrap rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            {keys.map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={current === k}
                onClick={() => switchTrack(k)}
                className={`rounded-md px-3 py-1 text-xs font-bold ${current === k ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"}`}
              >
                {trackLabel(k)}
                <span className="ml-1 text-[10px] font-normal opacity-70">{INSTRUMENT_LABELS[trackVoice(bgm, k)]}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              onClick={() => setAddOpen((o) => !o)}
              disabled={extraCount >= MAX_EXTRA_TRACKS}
              aria-haspopup="menu"
              aria-expanded={addOpen}
              title={extraCount >= MAX_EXTRA_TRACKS ? "トラックは5つまでです" : undefined}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              トラックを追加
            </button>
            {addOpen && (
              <div role="menu" className="absolute left-0 z-20 mt-1 w-60 rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-xl">
                <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold text-slate-400">音色を選ぶ</p>
                {INSTRUMENTS.map((inst) => (
                  <button
                    key={inst}
                    role="menuitem"
                    aria-label={`${INSTRUMENT_LABELS[inst]}（${INSTRUMENT_DESCRIPTIONS[inst]}）`}
                    onClick={() => addTrack(inst)}
                    className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-800"
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-slate-100">{INSTRUMENT_LABELS[inst]}</span>
                      <span className="text-[10px] text-slate-500">{WAVE_NAMES[inst]}</span>
                    </span>
                    <span className="block text-[11px] text-slate-400">{INSTRUMENT_DESCRIPTIONS[inst]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {extraIndex(current) !== null && (
            <button
              onClick={() => requestRemove(current)}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:border-rose-600 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              このトラックを消す
            </button>
          )}
        </div>
        {voice !== "drum" && (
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
        {voice === "drum"
          ? "左の名前を押すと、その音を試せます。マスを押すとドラムを置いて鳴らし、もう一度押すと消します。キック・スネア・ハイハットは同じタイミングで重ねられます。"
          : "左の音名を押すと、その音を試せます。マスを押すと音を置いて鳴らし、置いた音を押すと消します。置くときにそのまま右へ引くと、伸ばしながら置けます。あとから伸ばすときは、音の右端（白い部分）を引きます。同じトラックで同時に鳴る音は1つだけです。"}
      </p>

      <PianoRoll store={store} bgm={bgm} track={current} lowPitch={lowPitch} playStep={playStep} limitStep={limit} />

      {pendingRemove && (
        <Dialog
          title="トラックを消す"
          confirmLabel="消す"
          danger
          onConfirm={() => {
            doRemove(pendingRemove.index);
            setPendingRemove(null);
          }}
          onCancel={() => setPendingRemove(null)}
        >
          <p>トラック{pendingRemove.index + 4}には{pendingRemove.count}つの音があります。トラックごと消しますか？</p>
          <p className="mt-2 text-xs text-slate-400">取り消し（Ctrl+Z）で元に戻せます。</p>
        </Dialog>
      )}
    </div>
  );
};
