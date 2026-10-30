import type { SoundEffect, WaveType } from "../../schemas/audio.js";

/** 効果音の値 (ID と名前を除く) */
export type SoundParams = Omit<SoundEffect, "id" | "name">;

/**
 * 効果音のひな形 (docs/editor/module5-design.md §4 ②)
 * decay は実行エンジンで使われていないが、スキーマの既定値に合わせて入れておく
 */
export const SE_PRESETS: { id: string; label: string; params: SoundParams }[] = [
  { id: "blip", label: "ピコッ", params: { waveType: "square", frequency: 880, duration: 0.08, frequencyChange: 400, volume: 0.5, decay: 0.1 } },
  { id: "jump", label: "ジャンプ", params: { waveType: "square", frequency: 300, duration: 0.25, frequencyChange: 600, volume: 0.5, decay: 0.1 } },
  { id: "coin", label: "コイン", params: { waveType: "square", frequency: 1200, duration: 0.15, frequencyChange: 600, volume: 0.45, decay: 0.1 } },
  { id: "boom", label: "ドカン", params: { waveType: "noise", frequency: 600, duration: 0.6, frequencyChange: -500, volume: 0.7, decay: 0.1 } },
  { id: "hit", label: "ヒット", params: { waveType: "noise", frequency: 1500, duration: 0.12, frequencyChange: -800, volume: 0.6, decay: 0.1 } },
  { id: "miss", label: "ミス", params: { waveType: "sawtooth", frequency: 400, duration: 0.5, frequencyChange: -300, volume: 0.5, decay: 0.1 } },
];

/** 「カスタム」(空から作る) の値。新しい効果音の既定値と同じ */
export const CUSTOM_SE_PARAMS: SoundParams = {
  waveType: "square",
  frequency: 440,
  duration: 0.15,
  frequencyChange: 0,
  volume: 0.5,
  decay: 0.1,
};

/** 波形の選択肢: BGMの音色と同じく、聞こえ方の擬音で呼び、波形の名前を小さく添える */
export const WAVE_TYPES: { type: WaveType; label: string; waveName: string }[] = [
  { type: "square", label: "ピコピコ", waveName: "矩形波" },
  { type: "triangle", label: "ポワーン", waveName: "三角波" },
  { type: "sawtooth", label: "ビーッ", waveName: "ノコギリ波" },
  { type: "noise", label: "ザーッ", waveName: "ノイズ" },
];

const round = (v: number, digits: number) => Number(v.toFixed(digits));

/**
 * 「おまかせ」: ランダムに効果音の値を作る (sfxr 風。必ずスキーマの範囲に収める)
 * waveType を省略すると波形もランダムに選ぶ
 */
export function randomSoundParams(random: () => number = Math.random, waveType?: WaveType): SoundParams {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)] ?? list[0]!;
  const between = (min: number, max: number) => min + random() * (max - min);
  return {
    waveType: waveType ?? pick(WAVE_TYPES.map((w) => w.type)),
    frequency: Math.round(between(100, 2000)),
    duration: round(between(0.05, 0.6), 2),
    frequencyChange: Math.round(between(-1000, 1000)),
    volume: round(between(0.4, 0.7), 2),
    decay: 0.1,
  };
}

/** 高さの変化の説明 (「上がる」「下がる」「変わらない」) */
export function pitchChangeLabel(change: number): string {
  if (change > 0) return "上がる";
  if (change < 0) return "下がる";
  return "変わらない";
}
