import { z } from "zod";

/**
 * 波形タイプ (ファミコン・sfxr音源準拠)
 */
export const WaveTypeSchema = z.enum(["square", "triangle", "noise", "sawtooth"]);
export type WaveType = z.infer<typeof WaveTypeSchema>;

/**
 * 波形合成SEパラメータスキーマ (sfxr / chiptune風)
 */
export const SoundEffectSchema = z.object({
  /** SE一意ID */
  id: z.string().min(1, "Sound effect ID is required"),
  /** SE表示名 */
  name: z.string().min(1).max(30).default("SE"),
  /** 基本波形 */
  waveType: WaveTypeSchema.default("square"),
  /** 周波数 (Hz: 20〜4000) */
  frequency: z
    .number()
    .min(20, "Frequency must be at least 20Hz")
    .max(4000, "Frequency cannot exceed 4000Hz")
    .default(440),
  /** 音の長さ (秒: 0.01〜2.0) */
  duration: z
    .number()
    .min(0.01, "Duration must be at least 0.01s")
    .max(2.0, "Duration cannot exceed 2.0s")
    .default(0.15),
  /** 周波数変化速度 / スライド (-2000〜2000 Hz/秒) */
  frequencyChange: z.number().min(-2000).max(2000).default(0),
  /** 音量 (0.0〜1.0) */
  volume: z.number().min(0).max(1).default(0.5),
  /** ディケイ減衰時間 (0.0〜1.0) */
  decay: z.number().min(0).max(1).default(0.1),
});

export type SoundEffect = z.infer<typeof SoundEffectSchema>;

/**
 * BGM単音ノートデータ
 * step: 0〜127 (8小節 x 16ステップ = 128ステップ)
 * note: MIDIノート番号 (24〜96: C1〜C7) または 休符(-1)
 * length: ステップ長 (1〜16)
 */
export const BgmNoteSchema = z.object({
  /** 開始ステップ位置 (0〜127: 8小節) */
  step: z.number().int().min(0).max(127),
  /** MIDIノート番号 (休符は -1, 音階は 24〜96) */
  note: z.number().int().min(-1).max(96),
  /** ノート長 (ステップ数: 1〜16) */
  length: z.number().int().min(1).max(16).default(1),
  /** ベロシティ/音量 (0.0〜1.0) */
  velocity: z.number().min(0).max(1).default(0.8),
});

export type BgmNote = z.infer<typeof BgmNoteSchema>;

/**
 * ファミコン風3トラックBGMスキーマ
 */
export const BgmSchema = z.object({
  /** BGMタイトル */
  title: z.string().max(30).default("Mini BGM"),
  /** テンポ (BPM: 60〜240) */
  bpm: z.number().int().min(60).max(240).default(130),
  /** 小節数 (8小節固定) */
  measures: z.literal(8).default(8),
  /** トラック構成 (主旋律, ベース, ノイズドラム) */
  tracks: z.object({
    /** 主旋律トラック (矩形波) */
    lead: z.array(BgmNoteSchema).default([]),
    /** 副旋律・ベーストラック (三角波) */
    bass: z.array(BgmNoteSchema).default([]),
    /** ノイズドラムトラック (ノイズ) */
    percussion: z.array(BgmNoteSchema).default([]),
  }),
});

export type Bgm = z.infer<typeof BgmSchema>;

/**
 * オーディオアセット統合スキーマ
 */
export const AudioAssetsSchema = z.object({
  /** SEリスト */
  soundEffects: z.array(SoundEffectSchema).default([]),
  /** BGM */
  bgm: BgmSchema.default({
    title: "Default Theme",
    bpm: 120,
    measures: 8,
    tracks: { lead: [], bass: [], percussion: [] },
  }),
});

export type AudioAssets = z.infer<typeof AudioAssetsSchema>;
