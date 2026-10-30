import type { Bgm, BgmInstrument, BgmNote } from "../../schemas/audio.js";
import { DRUM_NOTES, drumKind, type BgmVoice } from "../../runtime/audio/synth.js";

/** 8小節×16ステップ (1ステップ＝16分音符) */
export const STEPS_PER_BAR = 16;
export const TOTAL_STEPS = 128;
/** 1つの音の長さの上限 (スキーマと同じ) */
export const MAX_NOTE_LENGTH = 16;
/** 音の高さの範囲 (MIDIノート番号。C1〜C7) */
export const MIN_PITCH = 24;
export const MAX_PITCH = 96;
/** 追加トラックの上限 (スキーマと同じ。合計5トラック) */
export const MAX_EXTRA_TRACKS = 2;

/** ドラムの段 (上から)。note の値で種類を表す (docs/editor/module5-design.md §8.2) */
export const DRUM_ROWS: { note: number; label: string }[] = [
  { note: DRUM_NOTES.hihat, label: "ハイハット" },
  { note: DRUM_NOTES.snare, label: "スネア" },
  { note: DRUM_NOTES.kick, label: "キック" },
];
/** 以前のドラム (36・38・42 以外の値) を新しく置くときの値 */
export const LEGACY_DRUM_NOTE = 1;
/** 新しく置く音の強さ */
export const DEFAULT_VELOCITY = 0.8;

/** トラックの指定 (最初の3つと、追加トラックの番号) */
export type TrackKey = "lead" | "bass" | "percussion" | "extra0" | "extra1";

/** トラックの一覧 (表示順) */
export function trackKeys(bgm: Bgm): TrackKey[] {
  const extra = (bgm.tracks.extra ?? []).map((_, i) => `extra${i}` as TrackKey);
  return ["lead", "bass", "percussion", ...extra];
}

export function extraIndex(key: TrackKey): number | null {
  return key === "extra0" ? 0 : key === "extra1" ? 1 : null;
}

/** トラックの音 */
export function trackNotes(bgm: Bgm, key: TrackKey): BgmNote[] {
  const i = extraIndex(key);
  if (i !== null) return bgm.tracks.extra?.[i]?.notes ?? [];
  return bgm.tracks[key as "lead" | "bass" | "percussion"];
}

/** トラックの音色 */
export function trackVoice(bgm: Bgm, key: TrackKey): BgmVoice {
  const i = extraIndex(key);
  if (i !== null) return bgm.tracks.extra?.[i]?.instrument ?? "square";
  return key === "lead" ? "square" : key === "bass" ? "triangle" : "drum";
}

/**
 * 音色の名前: 波形の名前 (矩形波など) は一般的でないので、聞こえ方の擬音で呼ぶ
 * 矩形波は奇数倍音でゲーム機らしい硬い音、三角波は倍音が弱く丸くやわらかい音、
 * ノコギリ波はすべての倍音を含む明るく鋭い音
 */
export const INSTRUMENT_LABELS: Record<BgmInstrument, string> = {
  square: "ピコピコ",
  triangle: "ポワーン",
  sawtooth: "ビーッ",
  drum: "ドンタン",
};

/** 音色の説明 (トラックを追加するときに添える) */
export const INSTRUMENT_DESCRIPTIONS: Record<BgmInstrument, string> = {
  square: "ゲーム機らしい、はっきりした音",
  triangle: "丸くてやわらかい音。ベースにも",
  sawtooth: "明るくてギラッとした、目立つ音",
  drum: "キック・スネア・ハイハット",
};

/** 波形の名前 (くわしく知りたい人向けに小さく出す) */
export const WAVE_NAMES: Record<BgmInstrument, string> = {
  square: "矩形波",
  triangle: "三角波",
  sawtooth: "ノコギリ波",
  drum: "ノイズなど",
};

/** トラックの名前 */
export function trackLabel(key: TrackKey): string {
  const i = extraIndex(key);
  if (i !== null) return `トラック${i + 4}`;
  return key === "lead" ? "メロディ" : key === "bass" ? "ベース" : "ドラム";
}

/** ドラムの段に表示する、以前の値 (36・38・42 以外) の音があるか */
export function hasLegacyDrums(notes: readonly BgmNote[]): boolean {
  return notes.some((n) => n.note >= 0 && drumKind(n.note) === "noise");
}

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

/**
 * ドラム: その段 (種類) の音を鳴らす／鳴らさないを切り替える
 * 種類の違うドラムは同じステップで同時に鳴らせる (§8.4 ②)。同じ種類は1つだけ
 * 以前の値の段 (legacy) は、36・38・42 以外の値の音をまとめて扱う
 */
export function toggleDrum(notes: readonly BgmNote[], step: number, note: number, legacy = false): BgmNote[] {
  const sameRow = (n: BgmNote) => (legacy ? drumKind(n.note) === "noise" : n.note === note);
  const hit = notes.find((n) => n.note >= 0 && sameRow(n) && step >= n.step && step < n.step + n.length);
  if (hit) return notes.filter((n) => n !== hit);
  return [...notes, { step, note, length: 1, velocity: DEFAULT_VELOCITY }].sort(byStep);
}

/** ドラムの音が、その段のそのステップで鳴っているか */
export function drumAt(notes: readonly BgmNote[], step: number, note: number, legacy = false): boolean {
  return notes.some((n) => n.note >= 0 && (legacy ? drumKind(n.note) === "noise" : n.note === note) && step >= n.step && step < n.step + n.length);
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
