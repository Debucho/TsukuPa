import type { Bgm, SoundEffect } from "../../schemas/audio.js";
import { AudioSynthesizer } from "../../runtime/audio/synth.js";

/**
 * エディタの試し聴き用の音源 (実行エンジンと同じ AudioSynthesizer を1つだけ作って共有する)
 * 音はボタンを押したときなど、ユーザーの操作をきっかけに初めて鳴らせる
 */
let synth: AudioSynthesizer | null = null;

function get(): AudioSynthesizer {
  if (!synth) synth = new AudioSynthesizer();
  return synth;
}

export function previewSoundEffect(se: SoundEffect): void {
  get().playSE(se);
}

export function previewBgm(bgm: Bgm): void {
  get().startBGM(bgm);
}

export function stopBgmPreview(): void {
  synth?.stopBGM();
}
