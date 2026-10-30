import type { Bgm, BgmNote, SoundEffect } from "../../schemas/audio.js";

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
   * 音色は BGM のトラックと同じ (メロディ=矩形波、ベース=三角波、ドラム=ノイズ)
   */
  public playTone(waveType: OscillatorType | "noise", note: number, durationSec: number, velocity = 0.8): void {
    const ctx = this.init();
    if (!ctx || !this.bgmGain || this.isMuted) return;
    const now = ctx.currentTime + 0.01;
    const duration = Math.max(0.02, durationSec);
    const gain = ctx.createGain();
    gain.connect(this.bgmGain);
    gain.gain.setValueAtTime(Math.max(0.0001, velocity * (waveType === "noise" ? 0.4 : waveType === "triangle" ? 0.7 : 0.5)), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    if (waveType === "noise") {
      if (!this.noiseBuffer) this.initNoiseBuffer();
      if (!this.noiseBuffer) return;
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(800, now);
      source.connect(filter);
      filter.connect(gain);
      source.start(now);
      source.stop(now + duration);
    } else {
      const osc = ctx.createOscillator();
      osc.type = waveType;
      osc.frequency.setValueAtTime(AudioSynthesizer.midiToFreq(note), now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + duration);
    }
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

    // トラック演奏ヘルパー
    const scheduleTrack = (
      notes: BgmNote[],
      waveType: OscillatorType | "noise",
      volScale: number
    ) => {
      if (!this.ctx || !this.bgmGain) return;

      notes.forEach((note) => {
        if (note.note < 0) return; // 休符
        const noteStart = startTime + note.step * stepDuration;
        const noteDuration = Math.max(0.02, note.length * stepDuration * 0.9); // わずかにスタッカート
        const velocity = (note.velocity ?? 0.8) * volScale;

        const gainNode = this.ctx!.createGain();
        gainNode.connect(this.bgmGain!);
        gainNode.gain.setValueAtTime(velocity, noteStart);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, noteStart + noteDuration);

        if (waveType === "noise") {
          if (!this.noiseBuffer) this.initNoiseBuffer();
          if (!this.noiseBuffer) return;

          const source = this.ctx!.createBufferSource();
          source.buffer = this.noiseBuffer;

          const filter = this.ctx!.createBiquadFilter();
          filter.type = "highpass";
          filter.frequency.setValueAtTime(800, noteStart);

          source.connect(filter);
          filter.connect(gainNode);

          source.start(noteStart);
          source.stop(noteStart + noteDuration);
          this.bgmActiveNodes.push(source);
        } else {
          const osc = this.ctx!.createOscillator();
          osc.type = waveType;
          osc.frequency.setValueAtTime(AudioSynthesizer.midiToFreq(note.note), noteStart);

          osc.connect(gainNode);
          osc.start(noteStart);
          osc.stop(noteStart + noteDuration);
          this.bgmActiveNodes.push(osc);
        }
      });
    };

    // Lead (矩形波)
    scheduleTrack(this.currentBgm.tracks.lead || [], "square", 0.5);
    // Bass (三角波)
    scheduleTrack(this.currentBgm.tracks.bass || [], "triangle", 0.7);
    // Percussion (ノイズ)
    scheduleTrack(this.currentBgm.tracks.percussion || [], "noise", 0.4);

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
