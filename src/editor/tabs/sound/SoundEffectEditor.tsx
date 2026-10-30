import React, { useId } from "react";
import { Play } from "lucide-react";
import type { SoundEffect } from "../../../schemas/audio.js";
import type { EditorStore } from "../../store/store.js";
import { FieldErrors, TextField, useFieldIssues } from "../../fields/Fields.js";
import { pitchChangeLabel, randomSoundParams, WAVE_TYPES } from "../../sound/se-presets.js";
import { previewSoundEffect } from "../../sound/preview.js";

interface SoundEffectEditorProps {
  store: EditorStore;
  se: SoundEffect;
  index: number;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  path: (string | number)[];
  format: (v: number) => string;
  onChange: (v: number) => void;
  /** 放したとき (試し聴きに使う) */
  onCommit: () => void;
}

/** スライダーと値の表示。放したときに onCommit を呼ぶ (docs/editor/module5-design.md §4 ③) */
const Slider: React.FC<SliderProps> = ({ label, value, min, max, step, path, format, onChange, onCommit }) => {
  const id = useId();
  const issues = useFieldIssues(path);
  return (
    <div className="flex flex-col">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-slate-300">
          {label}
        </label>
        <span className="text-sm font-black tabular-nums text-white">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={(e) => {
          if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End" || e.key.startsWith("Page")) onCommit();
        }}
        className="w-full accent-blue-500"
      />
      <FieldErrors issues={issues} />
    </div>
  );
};

/**
 * 効果音の編集: 名前・波形・高さ・長さ・高さの変化・音量と試し聴き
 * 減衰 (decay) は実行エンジンで使われていないので出さない (§4 ①)
 */
export const SoundEffectEditor: React.FC<SoundEffectEditorProps> = ({ store, se, index }) => {
  const base = ["assets", "soundEffects", index] as const;
  const key = (field: string) => `field:assets.soundEffects.${index}.${field}`;

  const set = (patch: Partial<SoundEffect>, coalesceKey?: string) =>
    store.getState().updateItem("soundEffects", se.id, patch, coalesceKey ? { coalesceKey } : undefined);
  /** 放したとき: まとまりを閉じて、いまの値で鳴らす */
  const commit = () => {
    store.getState().endCoalesce();
    const latest = store.getState().game.assets.soundEffects.find((s) => s.id === se.id);
    if (latest) previewSoundEffect(latest);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <TextField
            label="名前"
            value={se.name}
            path={[...base, "name"]}
            maxLength={30}
            onChange={(v, k) => set({ name: v }, k)}
            onBlur={() => store.getState().endCoalesce()}
          />
        </div>
        <button
          onClick={() => previewSoundEffect(se)}
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-500"
        >
          <Play className="h-4 w-4" />
          試し聴き
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold text-slate-300">音色</span>
        <div role="radiogroup" aria-label="音色" className="flex flex-wrap gap-1">
          {WAVE_TYPES.map((w) => (
            <button
              key={w.type}
              role="radio"
              aria-checked={se.waveType === w.type}
              onClick={() => {
                set({ waveType: w.type });
                previewSoundEffect({ ...se, waveType: w.type });
              }}
              className={`rounded-md border px-3 py-1.5 text-xs font-bold ${
                se.waveType === w.type ? "border-blue-500 bg-blue-600/30 text-white" : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              {w.label}
              <span className="ml-1 text-[10px] font-normal opacity-60">{w.waveName}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Slider
          label={se.waveType === "noise" ? "高さ（ノイズの響き）" : "高さ"}
          value={se.frequency}
          min={20}
          max={4000}
          step={10}
          path={[...base, "frequency"]}
          format={(v) => `${v} Hz`}
          onChange={(v) => set({ frequency: v }, key("frequency"))}
          onCommit={commit}
        />
        <Slider
          label="長さ"
          value={se.duration}
          min={0.01}
          max={2}
          step={0.01}
          path={[...base, "duration"]}
          format={(v) => `${v.toFixed(2)} 秒`}
          onChange={(v) => set({ duration: v }, key("duration"))}
          onCommit={commit}
        />
        <Slider
          label="終わりまでの高さの変化"
          value={se.frequencyChange}
          min={-2000}
          max={2000}
          step={10}
          path={[...base, "frequencyChange"]}
          format={(v) => `${v > 0 ? "+" : ""}${v} Hz（${pitchChangeLabel(v)}）`}
          onChange={(v) => set({ frequencyChange: v }, key("frequencyChange"))}
          onCommit={commit}
        />
        <Slider
          label="音量"
          value={se.volume}
          min={0}
          max={1}
          step={0.05}
          path={[...base, "volume"]}
          format={(v) => v.toFixed(2)}
          onChange={(v) => set({ volume: v }, key("volume"))}
          onCommit={commit}
        />
      </div>

      <div>
        <button
          onClick={() => {
            const params = randomSoundParams(Math.random, se.waveType);
            set(params);
            previewSoundEffect({ ...se, ...params });
          }}
          className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
        >
          おまかせで作り直す（いまの波形のまま）
        </button>
      </div>
    </div>
  );
};
