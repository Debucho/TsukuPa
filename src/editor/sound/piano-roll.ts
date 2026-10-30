import type { BgmNote } from "../../schemas/audio.js";

/** 8小節×16ステップ (1ステップ＝16分音符) */
export const STEPS_PER_BAR = 16;
export const TOTAL_STEPS = 128;
/** 1つの音の長さの上限 (スキーマと同じ) */
export const MAX_NOTE_LENGTH = 16;
/** 音の高さの範囲 (MIDIノート番号。C1〜C7) */
export const MIN_PITCH = 24;
export const MAX_PITCH = 96;
/** ドラムの音の高さ (実行エンジンは高さを無視する。サンプルと同じ値を使う) */
export const DRUM_PITCH = 1;
/** 新しく置く音の強さ */
export const DEFAULT_VELOCITY = 0.8;

export type TrackKey = "lead" | "bass" | "percussion";

const NOTE_NAMES = ["ド", "ド#", "レ", "レ#", "ミ", "ファ", "ファ#", "ソ", "ソ#", "ラ", "ラ#", "シ"];

/** MIDIノート番号 → ドレミの音名 (60 → 「ド4」) */
export function noteName(pitch: number): string {
  return `${NOTE_NAMES[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12) - 1}`;
}

/** 黒鍵 (#) の音か */
export function isSharp(pitch: number): boolean {
  return NOTE_NAMES[((pitch % 12) + 12) % 12]!.endsWith("#");
}

function covers(n: BgmNote, step: number): boolean {
  return n.note >= 0 && step >= n.step && step < n.step + n.length;
}

/** 指定したステップで鳴っている音 (高さを指定したら、その高さの音だけ) */
export function noteAt(notes: readonly BgmNote[], step: number, pitch?: number): BgmNote | undefined {
  return notes.find((n) => covers(n, step) && (pitch === undefined || n.note === pitch));
}

const byStep = (a: BgmNote, b: BgmNote) => a.step - b.step || a.note - b.note;

/**
 * 1マスの音を置く。1トラックで同時に1音 (docs/editor/module5-design.md §4 ④):
 * そのステップで鳴っている音は、前から伸びている音なら手前で切り、同じステップから始まる音なら置き換える
 */
export function placeNote(notes: readonly BgmNote[], step: number, pitch: number): BgmNote[] {
  const next: BgmNote[] = [];
  for (const n of notes) {
    if (!covers(n, step)) next.push(n);
    else if (n.step < step) next.push({ ...n, length: step - n.step });
    // n.step === step の音は置き換える (入れない)
  }
  next.push({ step, note: pitch, length: 1, velocity: DEFAULT_VELOCITY });
  return next.sort(byStep);
}

/** 指定したステップ (と高さ) で鳴っている音を消す */
export function removeNoteAt(notes: readonly BgmNote[], step: number, pitch?: number): BgmNote[] {
  const target = noteAt(notes, step, pitch);
  return target ? notes.filter((n) => n !== target) : [...notes];
}

/**
 * 伸ばせる長さの上限: 同じトラックの次の音の手前、128ステップの終わり、16ステップのうち短いもの
 */
export function maxLengthFor(notes: readonly BgmNote[], target: BgmNote): number {
  const nextStart = notes
    .filter((n) => n !== target && n.note >= 0 && n.step > target.step)
    .reduce((min, n) => Math.min(min, n.step), TOTAL_STEPS);
  return Math.max(1, Math.min(MAX_NOTE_LENGTH, nextStart - target.step, TOTAL_STEPS - target.step));
}

/** 指定したステップから始まる音の長さを変える (1〜上限に収める) */
export function resizeNote(notes: readonly BgmNote[], startStep: number, pitch: number, length: number): BgmNote[] {
  const target = notes.find((n) => n.step === startStep && n.note === pitch);
  if (!target) return [...notes];
  const clamped = Math.max(1, Math.min(maxLengthFor(notes, target), Math.round(length)));
  return notes.map((n) => (n === target ? { ...n, length: clamped } : n));
}

/** ドラム: 鳴らす／鳴らさないを切り替える */
export function toggleDrum(notes: readonly BgmNote[], step: number): BgmNote[] {
  return noteAt(notes, step) ? removeNoteAt(notes, step) : placeNote(notes, step, DRUM_PITCH);
}

/** 1ステップの秒数 */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

/** 8小節を1周する秒数 */
export function loopSeconds(bpm: number): number {
  return TOTAL_STEPS * stepSeconds(bpm);
}

/** 制限時間が終わる位置 (ステップ)。1周より長ければ null (ゲーム中に曲が繰り返す) */
export function timeLimitStep(bpm: number, seconds: number): number | null {
  const step = seconds / stepSeconds(bpm);
  return step < TOTAL_STEPS ? step : null;
}

/** 表示する最も低い音: トラックの音がおさまるよう、ドの音にそろえる (なければ既定値) */
export function defaultLowPitch(notes: readonly BgmNote[], fallback: number): number {
  const pitches = notes.filter((n) => n.note >= MIN_PITCH).map((n) => n.note);
  if (pitches.length === 0) return fallback;
  return Math.max(MIN_PITCH, Math.floor(Math.min(...pitches) / 12) * 12);
}
