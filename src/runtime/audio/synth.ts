import type { Bgm, BgmNote, SoundEffect } from "../../schemas/audio.js";

/** BGMの音色 (トラックごと) */
export type BgmVoice = "square" | "triangle" | "sawtooth" | "drum";

/** ドラムの種類と note の値 (GM の打楽器の割り当てに合わせる) */
export const DRUM_NOTES = { kick: 36, snare: 38, hihat: 42 } as const;
export type DrumKind = keyof typeof DRUM_NOTES | "noise";

/** note → ドラムの種類 (36・38・42 以外はこれまでのノイズ) */
export function drumKind(note: number): DrumKind {
  if (note === DRUM_NOTES.kick) return "kick";
  if (note === DRUM_NOTES.snare) return "snare";
  if (note === DRUM_NOTES.hihat) return "hihat";
  return "noise";
}

/** 音色ごとの音量の割合 (最初の3トラックの値に合わせる) */
const VOICE_VOLUME: Record<BgmVoice, number> = { square: 0.5, triangle: 0.7, sawtooth: 0.35, drum: 0.4 };

/**
 * Web Audio API 音響シンセサイザー
 * ファミコン風3ch BGM演奏とsfxr風SE合成
 */
export class AudioSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;

  private isMuted: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;

  // BGM演奏用タイマー & スケジューラ状態
  private isBgmPlaying: boolean = false;
  private currentBgm: Bgm | null = null;
  private bgmLoopTimer: number | null = null;
  private bgmActiveNodes: Array<{ stop: (time: number) => void }> = [];

  constructor() {
    // AudioContextはユーザー操作契機で初期化
  }

  /**
   * ユーザー操作時に安全にAudioContextを初期化・アクティベート
   */
  public init(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.bgmGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : 0.6, this.ctx.currentTime);
        this.sfxGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
        this.bgmGain.gain.setValueAtTime(0.5, this.ctx.currentTime);

        this.initNoiseBuffer();
      }
    }

    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private initNoiseBuffer(): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2; // 2秒分のホワイトノイズ
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  /**
   * ミュート切り替え
   */
  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.6, this.ctx.currentTime);
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  /**
   * MIDIノート番号から周波数（Hz）を計算
   */
  public static midiToFreq(note: number): number {
    if (note < 0) return 0;
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  /**
   * sfxr風SEリアルタイム波形合成・再生
   */
  public playSE(se: SoundEffect): void {
    const ctx = this.init();
    if (!ctx || !this.sfxGain || this.isMuted) return;

    const now = ctx.currentTime;
    const duration = Math.max(0.01, se.duration);
    const endFreq = Math.max(20, Math.min(4000, se.frequency + (se.frequencyChange || 0)));

    const gain = ctx.createGain();
    gain.connect(this.sfxGain);

    // エンベロープ設定
    const volume = Math.max(0, Math.min(1, se.volume));
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (se.waveType === "noise") {
      if (!this.noiseBuffer) this.initNoiseBuffer();
      if (!this.noiseBuffer) return;

      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;

      // バンドパスフィルターで周波数変化を表現
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(se.frequency, now);
      filter.frequency.linearRampToValueAtTime(endFreq, now + duration);
      filter.Q.setValueAtTime(2.0, now);

      source.connect(filter);
      filter.connect(gain);

      source.start(now);
      source.stop(now + duration);
    } else {
      const osc = ctx.createOscillator();
      osc.type = se.waveType as OscillatorType;
      osc.frequency.setValueAtTime(se.frequency, now);
      osc.frequency.linearRampToValueAtTime(endFreq, now + duration);

      osc.connect(gain);
      osc.start(now);
      osc.stop(now + duration);
    }
  }

  /**
   * BGMの1音だけを鳴らす (エディタで音を置いたときの試し聴き用)
   * 音色は BGM のトラックと同じ。drum は note でキック・スネア・ハイハットを鳴らし分ける
   */
  public playTone(voice: BgmVoice, note: number, durationSec: number, velocity = 0.8): void {
    const ctx = this.init();
    if (!ctx || !this.bgmGain || this.isMuted) return;
    this.scheduleVoice(voice, note, ctx.currentTime + 0.01, Math.max(0.02, durationSec), velocity * VOICE_VOLUME[voice]);
  }

  /**
   * 1音を予約する (BGMと試し聴きで共通)。止めるためのノードを返す
   */
  private scheduleVoice(
    voice: BgmVoice,
    note: number,
    start: number,
    duration: number,
    volume: number
  ): { stop: (time: number) => void } | null {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return null;
    const gainNode = ctx.createGain();
    gainNode.connect(this.bgmGain);

    if (voice === "drum") {
      const kind = drumKind(note);
      if (kind === "kick") {
        // キック: 三角波の音程を短く急に下げる
        const len = Math.min(duration, 0.18);
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(150, start);
        osc.frequency.exponentialRampToValueAtTime(50, start + len);
        gainNode.gain.setValueAtTime(Math.max(0.0001, volume * 2), start);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, start + len);
        osc.connect(gainNode);
        osc.start(start);
        osc.stop(start + len);
        return osc;
      }
      if (!this.noiseBuffer) this.initNoiseBuffer();
      if (!this.noiseBuffer) return null;
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      // スネア: 中くらいの高さを強めたノイズ / ハイハット: 高い音だけのノイズ / それ以外: これまでのノイズ
      const len = kind === "snare" ? Math.min(duration, 0.15) : kind === "hihat" ? Math.min(duration, 0.05) : duration;
      if (kind === "snare") {
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1800, start);
        filter.Q.setValueAtTime(0.8, start);
      } else {
        filter.type = "highpass";
        filter.frequency.setValueAtTime(kind === "hihat" ? 7000 : 800, start);
      }
      gainNode.gain.setValueAtTime(Math.max(0.0001, volume), start);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, start + len);
      source.connect(filter);
      filter.connect(gainNode);
      source.start(start);
      source.stop(start + len);
      return source;
    }

    gainNode.gain.setValueAtTime(Math.max(0.0001, volume), start);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    const osc = ctx.createOscillator();
    osc.type = voice;
    osc.frequency.setValueAtTime(AudioSynthesizer.midiToFreq(note), start);
    osc.connect(gainNode);
    osc.start(start);
    osc.stop(start + duration);
    return osc;
  }

  /**
   * BGM再生開始（ファミコン風3トラック8小節ループ演奏）
   */
  public startBGM(bgm: Bgm): void {
    this.stopBGM();
    this.currentBgm = bgm;
    this.isBgmPlaying = true;

    this.init();
    this.scheduleBgmLoop();
  }

  /**
   * BGM演奏スケジュールと自動ループ
   */
  private scheduleBgmLoop(): void {
    if (!this.isBgmPlaying || !this.currentBgm || !this.ctx || !this.bgmGain) return;

    const bpm = this.currentBgm.bpm || 120;
    // 1小節 = 4拍、1拍 = 4ステップ (16分音符) => 1小節 = 16ステップ
    // 8小節 = 128ステップ
    const stepDuration = 60 / bpm / 4;
    const totalDuration = 128 * stepDuration;
    const startTime = this.ctx.currentTime + 0.05;

    this.bgmActiveNodes = [];

    const tracks = this.currentBgm.tracks;
    const extra = tracks.extra ?? [];
    // トラックが増えたら全体を少し小さくする (3トラックまではそのまま)
    const mix = Math.sqrt(3 / Math.max(3, 3 + extra.length));

    const scheduleTrack = (notes: BgmNote[], voice: BgmVoice, volScale: number) => {
      notes.forEach((note) => {
        if (note.note < 0) return; // 休符
        const noteStart = startTime + note.step * stepDuration;
        const noteDuration = Math.max(0.02, note.length * stepDuration * 0.9); // わずかにスタッカート
        const node = this.scheduleVoice(voice, note.note, noteStart, noteDuration, (note.velocity ?? 0.8) * volScale * mix);
        if (node) this.bgmActiveNodes.push(node);
      });
    };

    // Lead (矩形波)
    scheduleTrack(tracks.lead || [], "square", 0.5);
    // Bass (三角波)
    scheduleTrack(tracks.bass || [], "triangle", 0.7);
    // Percussion (ドラム: note でキック・スネア・ハイハット)
    scheduleTrack(tracks.percussion || [], "drum", 0.4);
    // 追加トラック
    extra.forEach((t) => scheduleTrack(t.notes || [], t.instrument, VOICE_VOLUME[t.instrument]));

    // 次のループのタイマーセット (秒 -> ms)
    const loopIntervalMs = Math.max(100, (totalDuration - 0.05) * 1000);
    this.bgmLoopTimer = window.setTimeout(() => {
      if (this.isBgmPlaying) {
        this.scheduleBgmLoop();
      }
    }, loopIntervalMs);
  }

  /**
   * BGM停止
   */
  public stopBGM(): void {
    this.isBgmPlaying = false;
    if (this.bgmLoopTimer !== null) {
      clearTimeout(this.bgmLoopTimer);
      this.bgmLoopTimer = null;
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmActiveNodes.forEach((node) => {
        try {
          node.stop(now);
        } catch {
          // すでに停止している場合は無視
        }
      });
    }
    this.bgmActiveNodes = [];
  }

  /**
   * クリーンアップ
   */
  public dispose(): void {
    this.stopBGM();
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
