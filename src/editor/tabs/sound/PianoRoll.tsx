import React, { useRef } from "react";
import type { Bgm, BgmNote } from "../../../schemas/audio.js";
import type { EditorStore } from "../../store/store.js";
import {
  isSharp,
  noteAt,
  noteName,
  placeNote,
  removeNoteAt,
  resizeNote,
  STEPS_PER_BAR,
  toggleDrum,
  TOTAL_STEPS,
  type TrackKey,
} from "../../sound/piano-roll.js";
import { setTrackNotes } from "./soundActions.js";
import { previewNote } from "../../sound/preview.js";
import { stepSeconds } from "../../sound/piano-roll.js";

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
}

/**
 * ピアノロール: 縦が音の高さ、横が時間 (128ステップ)。ドラムは1段だけ
 * 空いているマスを押すと1マスの音を置き、置いた音を押すと消す。右端のつまみを引くと伸ばせる
 */
export const PianoRoll: React.FC<PianoRollProps> = ({ store, bgm, track, lowPitch, playStep, limitStep }) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);
  const isDrum = track === "percussion";
  const notes = bgm.tracks[track];
  const pitches = isDrum ? [] : Array.from({ length: VISIBLE_PITCHES }, (_, i) => lowPitch + VISIBLE_PITCHES - 1 - i);
  const rows = isDrum ? 1 : VISIBLE_PITCHES;
  const width = TOTAL_STEPS * CELL_W;
  const height = rows * CELL_H;

  const rowOf = (pitch: number) => (isDrum ? 0 : lowPitch + VISIBLE_PITCHES - 1 - pitch);
  const inView = (n: BgmNote) => n.note >= 0 && (isDrum || (n.note >= lowPitch && n.note < lowPitch + VISIBLE_PITCHES));
  const above = isDrum ? 0 : notes.filter((n) => n.note >= lowPitch + VISIBLE_PITCHES).length;
  const below = isDrum ? 0 : notes.filter((n) => n.note >= 0 && n.note < lowPitch).length;
  const others = isDrum ? [] : (["lead", "bass"] as const).filter((t) => t !== track).flatMap((t) => bgm.tracks[t]);

  const onGridPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !gridRef.current) return;
    const r = gridRef.current.getBoundingClientRect();
    const step = Math.floor((e.clientX - r.left) / CELL_W);
    const row = Math.floor((e.clientY - r.top) / CELL_H);
    if (step < 0 || step >= TOTAL_STEPS || row < 0 || row >= rows) return;
    const oneStep = stepSeconds(bgm.bpm) * 0.9;
    if (isDrum) {
      const adding = !noteAt(notes, step);
      setTrackNotes(store, track, toggleDrum(notes, step));
      if (adding) previewNote(track, 0, oneStep);
      return;
    }
    const pitch = pitches[row]!;
    if (noteAt(notes, step, pitch)) {
      setTrackNotes(store, track, removeNoteAt(notes, step, pitch));
    } else {
      setTrackNotes(store, track, placeNote(notes, step, pitch));
      // 置いた音を鳴らす (ファ4に置いたらファ4が鳴る)
      previewNote(track, pitch, oneStep);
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
    };
  };

  const onHandlePointerMove = (e: React.PointerEvent) => {
    const s = resizeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const length = Math.max(1, Math.round((e.clientX - s.left) / CELL_W));
    const current = store.getState().game.assets.bgm.tracks[track];
    setTrackNotes(store, track, resizeNote(current, s.step, s.pitch, length), { coalesceKey: s.key });
  };

  const onHandlePointerUp = (e: React.PointerEvent) => {
    const s = resizeRef.current;
    if (s?.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    store.getState().endCoalesce();
    // 伸ばした長さで鳴らす
    const resized = store.getState().game.assets.bgm.tracks[track].find((n) => n.step === s.step && n.note === s.pitch);
    if (resized) previewNote(track, resized.note, resized.length * stepSeconds(bgm.bpm) * 0.9);
  };

  const color = track === "lead" ? "bg-sky-400" : track === "bass" ? "bg-emerald-400" : "bg-amber-400";
  const vline = (step: number, className: string, label?: string) => (
    <div aria-hidden={label ? undefined : true} title={label} className={`pointer-events-none absolute top-0 ${className}`} style={{ left: step * CELL_W, height }} />
  );

  return (
    <div className="flex flex-col gap-1">
      {above > 0 && <p className="text-[11px] text-amber-300">表示の上に{above}つの音があります（オクターブを上げると見えます）</p>}
      <div className="flex max-w-full overflow-hidden rounded-lg ring-1 ring-slate-700">
        {/* 音名の列 (横にスクロールしても動かない) */}
        <div className="shrink-0 border-r border-slate-700 bg-slate-950" style={{ width: 52 }}>
          <div className="h-5 border-b border-slate-800" />
          {isDrum ? (
            <div className="flex items-center px-1.5 text-[11px] font-bold text-slate-300" style={{ height: CELL_H }}>
              ドラム
            </div>
          ) : (
            pitches.map((p) => (
              <div
                key={p}
                className={`flex items-center px-1.5 text-[10px] tabular-nums ${isSharp(p) ? "bg-slate-900 text-slate-500" : "text-slate-300"} ${p % 12 === 0 ? "font-bold" : ""}`}
                style={{ height: CELL_H }}
              >
                {noteName(p)}
              </div>
            ))
          )}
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
            aria-label={`${isDrum ? "ドラム" : track === "lead" ? "メロディ" : "ベース"}の打ち込み。マスを押すと音を置き、音を押すと消します。音の右端を引くと伸ばせます`}
            onPointerDown={onGridPointerDown}
            className="relative cursor-pointer select-none"
            style={{
              width,
              height,
              backgroundImage: `linear-gradient(to right, rgba(148,163,184,0.45) 1px, transparent 1px), linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px)`,
              backgroundSize: `${STEPS_PER_BAR * CELL_W}px 100%, ${CELL_W}px 100%`,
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
                style={{ left: n.step * CELL_W, top: rowOf(n.note) * CELL_H + 3, width: n.length * CELL_W, height: CELL_H - 6 }}
              />
            ))}

            {/* このトラックの音 */}
            {notes.filter(inView).map((n) => (
              <div
                key={`${n.step}:${n.note}`}
                title={isDrum ? `${n.step + 1}ステップ目` : `${noteName(n.note)}（${n.length}マス）`}
                className={`absolute rounded-sm ${color} shadow`}
                style={{ left: n.step * CELL_W + 1, top: rowOf(n.note) * CELL_H + 1, width: n.length * CELL_W - 2, height: CELL_H - 2 }}
              >
                {!isDrum && (
                  <div
                    role="presentation"
                    title="引いて長さを変える"
                    onPointerDown={(e) => onHandlePointerDown(e, n)}
                    onPointerMove={onHandlePointerMove}
                    onPointerUp={onHandlePointerUp}
                    onPointerCancel={onHandlePointerUp}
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
