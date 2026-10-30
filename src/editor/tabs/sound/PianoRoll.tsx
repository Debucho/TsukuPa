import React, { useRef } from "react";
import type { Bgm, BgmNote } from "../../../schemas/audio.js";
import type { EditorStore } from "../../store/store.js";
import {
  drumAt,
  DRUM_ROWS,
  hasLegacyDrums,
  isSharp,
  LEGACY_DRUM_NOTE,
  noteAt,
  noteName,
  placeNote,
  removeNoteAt,
  resizeNote,
  stepSeconds,
  STEPS_PER_BAR,
  toggleDrum,
  TOTAL_STEPS,
  trackKeys,
  trackLabel,
  trackNotes,
  trackVoice,
  type TrackKey,
} from "../../sound/piano-roll.js";
import { drumKind } from "../../../runtime/audio/synth.js";
import { previewNote } from "../../sound/preview.js";
import { setTrackNotes } from "./soundActions.js";

/** 1マスの大きさ (px) */
const CELL_W = 18;
const CELL_H = 16;
/** 表示する音の高さの数 (2オクターブ＋1) */
export const VISIBLE_PITCHES = 25;

interface PianoRollProps {
  store: EditorStore;
  bgm: Bgm;
  track: TrackKey;
  /** 表示する最も低い音 (ドラムでは使わない) */
  lowPitch: number;
  /** 再生中の位置 (ステップ。止まっていれば null) */
  playStep: number | null;
  /** 制限時間が終わる位置 (ステップ。1周より長ければ null) */
  limitStep: number | null;
}

interface ResizeState {
  pointerId: number;
  step: number;
  pitch: number;
  left: number;
  key: string;
  /** 置きながら伸ばしている (押したときに鳴らし済み) */
  placing: boolean;
}

/** ドラムの段: 種類ごとの1段 (以前の値の音があれば「ノイズ（これまでの音）」の段も出す) */
interface DrumRow {
  note: number;
  label: string;
  legacy: boolean;
}

const TRACK_COLORS: Record<string, string> = {
  square: "bg-sky-400",
  triangle: "bg-emerald-400",
  sawtooth: "bg-fuchsia-400",
  drum: "bg-amber-400",
};

/**
 * ピアノロール: 縦が音の高さ、横が時間 (128ステップ)。ドラムは種類ごとの段
 * 空いているマスを押すと1マスの音を置いて鳴らし、置いた音を押すと消す。右端のつまみを引くと伸ばせる
 */
export const PianoRoll: React.FC<PianoRollProps> = ({ store, bgm, track, lowPitch, playStep, limitStep }) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);
  const voice = trackVoice(bgm, track);
  const isDrum = voice === "drum";
  const notes = trackNotes(bgm, track);
  const drumRows: DrumRow[] = [
    ...DRUM_ROWS.map((r) => ({ ...r, legacy: false })),
    ...(hasLegacyDrums(notes) ? [{ note: LEGACY_DRUM_NOTE, label: "ノイズ（これまでの音）", legacy: true }] : []),
  ];
  const pitches = isDrum ? [] : Array.from({ length: VISIBLE_PITCHES }, (_, i) => lowPitch + VISIBLE_PITCHES - 1 - i);
  const rows = isDrum ? drumRows.length : VISIBLE_PITCHES;
  const width = TOTAL_STEPS * CELL_W;
  const height = rows * CELL_H;
  const oneStep = stepSeconds(bgm.bpm) * 0.9;

  const rowOf = (n: BgmNote) => {
    if (!isDrum) return lowPitch + VISIBLE_PITCHES - 1 - n.note;
    const kind = drumKind(n.note);
    return kind === "noise" ? drumRows.findIndex((r) => r.legacy) : drumRows.findIndex((r) => !r.legacy && r.note === n.note);
  };
  const inView = (n: BgmNote) => n.note >= 0 && (isDrum || (n.note >= lowPitch && n.note < lowPitch + VISIBLE_PITCHES));
  const above = isDrum ? 0 : notes.filter((n) => n.note >= lowPitch + VISIBLE_PITCHES).length;
  const below = isDrum ? 0 : notes.filter((n) => n.note >= 0 && n.note < lowPitch).length;
  // ほかの (音の高さのある) トラックの音は薄く表示する
  const others = isDrum
    ? []
    : trackKeys(bgm)
        .filter((k) => k !== track && trackVoice(bgm, k) !== "drum")
        .flatMap((k) => trackNotes(bgm, k));

  const onGridPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !gridRef.current) return;
    const r = gridRef.current.getBoundingClientRect();
    const step = Math.floor((e.clientX - r.left) / CELL_W);
    const row = Math.floor((e.clientY - r.top) / CELL_H);
    if (step < 0 || step >= TOTAL_STEPS || row < 0 || row >= rows) return;
    if (isDrum) {
      const d = drumRows[row]!;
      const adding = !drumAt(notes, step, d.note, d.legacy);
      setTrackNotes(store, track, toggleDrum(notes, step, d.note, d.legacy));
      if (adding) previewNote("drum", d.note, oneStep);
      return;
    }
    const pitch = pitches[row]!;
    if (noteAt(notes, step, pitch)) {
      setTrackNotes(store, track, removeNoteAt(notes, step, pitch));
    } else {
      // 置いて、そのまま右へ引けば伸ばせる (置くのと伸ばすのは取り消し1回で戻る)
      const key = `place:${track}:${step}:${Date.now()}`;
      setTrackNotes(store, track, placeNote(notes, step, pitch), { coalesceKey: key });
      e.currentTarget.setPointerCapture(e.pointerId);
      resizeRef.current = { pointerId: e.pointerId, step, pitch, left: r.left + step * CELL_W, key, placing: true };
      // 置いた音を鳴らす (ファ4に置いたらファ4が鳴る)
      previewNote(voice, pitch, oneStep);
    }
  };

  const onHandlePointerDown = (e: React.PointerEvent, n: BgmNote) => {
    if (e.button !== 0 || !gridRef.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      pointerId: e.pointerId,
      step: n.step,
      pitch: n.note,
      left: gridRef.current.getBoundingClientRect().left + n.step * CELL_W,
      key: `resize:${track}:${n.step}:${Date.now()}`,
      placing: false,
    };
  };

  // つまみ・置いたばかりの音のどちらを引いても、グリッドで受ける (ポインタを捕まえた要素から伝わる)
  const onDragMove = (e: React.PointerEvent) => {
    const s = resizeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const length = Math.max(1, Math.round((e.clientX - s.left) / CELL_W));
    const current = trackNotes(store.getState().game.assets.bgm, track);
    setTrackNotes(store, track, resizeNote(current, s.step, s.pitch, length), { coalesceKey: s.key });
  };

  const onDragEnd = (e: React.PointerEvent) => {
    const s = resizeRef.current;
    if (s?.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    store.getState().endCoalesce();
    // 伸ばした長さで鳴らす (置いただけなら押したときに鳴らし済み)
    const resized = trackNotes(store.getState().game.assets.bgm, track).find((n) => n.step === s.step && n.note === s.pitch);
    if (resized && !(s.placing && resized.length === 1)) previewNote(voice, resized.note, resized.length * oneStep);
  };

  const color = TRACK_COLORS[voice] ?? "bg-sky-400";
  const vline = (step: number, className: string, label?: string) => (
    <div aria-hidden={label ? undefined : true} title={label} className={`pointer-events-none absolute top-0 ${className}`} style={{ left: step * CELL_W, height }} />
  );

  return (
    <div className="flex flex-col gap-1">
      {above > 0 && <p className="text-[11px] text-amber-300">表示の上に{above}つの音があります（オクターブを上げると見えます）</p>}
      <div className="flex max-w-full overflow-hidden rounded-lg ring-1 ring-slate-700">
        {/* 音名の列 (横にスクロールしても動かない) */}
        <div className="shrink-0 border-r border-slate-700 bg-slate-950" style={{ width: isDrum ? 84 : 52 }}>
          <div className="h-5 border-b border-slate-800" />
          {isDrum
            ? drumRows.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  aria-label={`${r.label}を鳴らす`}
                  onClick={() => previewNote("drum", r.note, oneStep)}
                  className="flex w-full items-center px-1.5 text-left text-[10px] font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
                  style={{ height: CELL_H }}
                >
                  {r.label}
                </button>
              ))
            : pitches.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-label={`${noteName(p)}を鳴らす`}
                  onClick={() => previewNote(voice, p, oneStep * 2)}
                  className={`flex w-full items-center px-1.5 text-left text-[10px] tabular-nums hover:bg-slate-700 hover:text-white ${isSharp(p) ? "bg-slate-900 text-slate-500" : "text-slate-300"} ${p % 12 === 0 ? "font-bold" : ""}`}
                  style={{ height: CELL_H }}
                >
                  {noteName(p)}
                </button>
              ))}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto">
          {/* 小節番号 */}
          <div className="relative h-5 border-b border-slate-800" style={{ width }}>
            {Array.from({ length: TOTAL_STEPS / STEPS_PER_BAR }, (_, bar) => (
              <span key={bar} className="absolute top-0.5 text-[10px] font-bold text-slate-500" style={{ left: bar * STEPS_PER_BAR * CELL_W + 3 }}>
                {bar + 1}小節目
              </span>
            ))}
          </div>

          <div
            ref={gridRef}
            role="application"
            aria-label={`${trackLabel(track)}の打ち込み。マスを押すと音を置き、音を押すと消します。${isDrum ? "" : "置くときに右へ引くか、音の右端を引くと伸ばせます"}`}
            onPointerDown={onGridPointerDown}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            className="relative cursor-pointer select-none"
            style={{
              width,
              height,
              backgroundImage: `linear-gradient(to right, rgba(148,163,184,0.45) 1px, transparent 1px), linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.08) 1px, transparent 1px)`,
              backgroundSize: `${STEPS_PER_BAR * CELL_W}px 100%, ${CELL_W}px 100%, 100% ${CELL_H}px`,
            }}
          >
            {/* 黒鍵の段を少し暗く */}
            {!isDrum &&
              pitches.map((p, row) =>
                isSharp(p) ? <div key={p} aria-hidden="true" className="pointer-events-none absolute left-0 bg-slate-900/70" style={{ top: row * CELL_H, height: CELL_H, width }} /> : null
              )}

            {/* ほかのトラックの音 (薄く) */}
            {others.filter(inView).map((n, i) => (
              <div
                key={`g${i}`}
                aria-hidden="true"
                className="pointer-events-none absolute rounded-sm bg-slate-500/30"
                style={{ left: n.step * CELL_W, top: rowOf(n) * CELL_H + 3, width: n.length * CELL_W, height: CELL_H - 6 }}
              />
            ))}

            {/* このトラックの音 */}
            {notes.filter(inView).map((n) => (
              <div
                key={`${n.step}:${n.note}`}
                title={isDrum ? `${n.step + 1}ステップ目` : `${noteName(n.note)}（${n.length}マス）`}
                className={`absolute rounded-sm ${color} shadow`}
                style={{ left: n.step * CELL_W + 1, top: rowOf(n) * CELL_H + 1, width: n.length * CELL_W - 2, height: CELL_H - 2 }}
              >
                {!isDrum && (
                  <div
                    role="presentation"
                    title="引いて長さを変える"
                    onPointerDown={(e) => onHandlePointerDown(e, n)}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize touch-none rounded-r-sm bg-white/60"
                  />
                )}
              </div>
            ))}

            {limitStep !== null && vline(limitStep, "w-0.5 bg-rose-400", "制限時間の終わり")}
            {playStep !== null && vline(playStep, "w-0.5 bg-white")}
          </div>
        </div>
      </div>
      {below > 0 && <p className="text-[11px] text-amber-300">表示の下に{below}つの音があります（オクターブを下げると見えます）</p>}
    </div>
  );
};
