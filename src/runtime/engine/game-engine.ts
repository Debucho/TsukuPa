import type { GameDefinition } from "../../schemas/game.js";
import type { Counter } from "../../schemas/counter.js";
import type {
  DebugConfig,
  EngineCallbacks,
  GameState,
  RuntimeGameObject,
} from "../types.js";
import { AudioSynthesizer } from "../audio/synth.js";
import { PixelArtRenderer } from "../graphics/renderer.js";
import { collectDraggableObjectIds, InputDispatcher } from "../input/input.js";
import { LogicEvaluator, type EvaluatorContext } from "./evaluator.js";

/**
 * ツクパの実行エンジン（10秒ゲームを動かす）
 */

/**
 * ゲーム定義のオブジェクトから、プレイ中のオブジェクトを作る
 */
export function createRuntimeObject(orig: GameDefinition["objects"][number]): RuntimeGameObject {
  return {
    id: orig.id,
    name: orig.name,
    x: orig.x,
    y: orig.y,
    width: orig.width,
    height: orig.height,
    visible: orig.visible,
    spriteId: orig.spriteId,
    currentFrameIndex: 0,
    frameTimer: 0,
    // 「アニメーションを最初は止めておく」なら1コマ目で止めておく
    animationLocked: orig.startAnimationStopped === true,
    scaleX: 1,
    scaleY: 1,
    localCounter: orig.localCounter,
    layer: orig.layer,
    collider: { ...orig.collider },
    isDragging: false,
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 0,
  };
}

export class GameEngine {
  private gameDef: GameDefinition | null = null;
  private canvas: HTMLCanvasElement | null = null;

  // サブシステム
  private renderer: PixelArtRenderer;
  private input: InputDispatcher;
  private audio: AudioSynthesizer;

  // ゲーム状態
  private state: GameState = "READY";
  private stateTimer: number = 0; // 各ステート内の経過時間(秒)
  private remainingSeconds: number = 10;
  private totalSeconds: number = 10;
  private resultMessage: string = "";

  // 実体データ
  private objects: Map<string, RuntimeGameObject> = new Map();
  /** ドラッグできるオブジェクトのID (DRAGGING / DROP のイベントの対象) */
  private draggableIds: Set<string> = new Set();
  private counters: Map<string, { value: number; config: Counter }> = new Map();

  // デバッグ設定
  private debug: DebugConfig = {
    showHitboxes: false,
    showHUD: true,
    isPaused: false,
    muted: false,
    autoReplay: true,
  };

  /** 確認ダイアログなどのために画面側が止めているか (利用者の一時停止とは別に持つ) */
  private suspended: boolean = false;

  // ループ制御
  private animFrameId: number | null = null;
  private lastTimestamp: number = 0;
  private accumulator: number = 0;
  private readonly FIXED_DT = 1 / 60; // 60FPS固定ステップ (約16.6ms)

  // コールバック
  private callbacks: EngineCallbacks = {};
  private isFirstGameStartFrame: boolean = false;
  private counterReachedState: Map<string, boolean> = new Map();

  constructor() {
    this.renderer = new PixelArtRenderer();
    this.input = new InputDispatcher();
    this.audio = new AudioSynthesizer();

    this.tick = this.tick.bind(this);
  }

  /**
   * キャンバスのアタッチ
   */
  public attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.input.attach(canvas);
  }

  /**
   * コールバック登録
   */
  public setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = callbacks;
  }

  /**
   * ゲーム定義のロード
   */
  public loadGame(game: GameDefinition): void {
    this.gameDef = game;
    this.draggableIds = collectDraggableObjectIds(game.events);
    this.totalSeconds = game.metadata.timeLimitSeconds ?? 10;

    // スプライトキャッシュ
    this.renderer.prepareSprites(game.assets.sprites);

    // リセット＆開始
    this.restart();
  }

  /**
   * ゲームを最初から再スタート
   */
  public restart(): void {
    if (!this.gameDef) return;

    // 1. オブジェクト初期化
    this.objects.clear();
    this.gameDef.objects.forEach((orig) => {
      const obj = createRuntimeObject(orig);
      this.objects.set(obj.id, obj);
    });

    // 2. カウンタ初期化
    this.counters.clear();
    this.gameDef.counters.forEach((c) => {
      this.counters.set(c.id, {
        value: c.initialValue,
        config: { ...c },
      });
    });

    // 3. ステート設定
    this.remainingSeconds = this.totalSeconds;
    this.state = "READY";
    this.stateTimer = 0;
    this.resultMessage = "";
    this.isFirstGameStartFrame = true;
    this.counterReachedState.clear();
    this.input.cancelDrag([]);
    this.input.resetPointerEntered();

    this.notifyState();
    this.notifyCounters();
    this.notifyTime();

    // 4. BGM準備
    if (this.gameDef.assets.bgm) {
      this.audio.startBGM(this.gameDef.assets.bgm);
    }
  }

  /**
   * エンジンの実行ループ開始
   */
  public start(): void {
    if (this.animFrameId === null) {
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
      this.animFrameId = requestAnimationFrame(this.tick);
    }
  }

  /**
   * エンジンの停止
   */
  public stop(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.audio.stopBGM();
  }

  /**
   * 破棄処理
   */
  public dispose(): void {
    this.stop();
    this.input.detach();
    this.audio.dispose();
  }

  // --- コントロールAPI ---

  public togglePause(): boolean {
    this.debug.isPaused = !this.debug.isPaused;
    return this.debug.isPaused;
  }

  public setPaused(paused: boolean): void {
    this.debug.isPaused = paused;
  }

  public isPaused(): boolean {
    return this.debug.isPaused;
  }

  /**
   * 確認ダイアログなどを出している間だけゲームを止める。利用者の一時停止の状態は変えない
   */
  public setSuspended(suspended: boolean): void {
    if (this.suspended && !suspended) {
      // ダイアログのボタンを押した分が、ゲームの操作にならないようにする
      this.input.discardPendingButtons(Array.from(this.objects.values()));
    }
    this.suspended = suspended;
  }

  public toggleHitboxes(): boolean {
    this.debug.showHitboxes = !this.debug.showHitboxes;
    return this.debug.showHitboxes;
  }

  public toggleMute(): boolean {
    this.debug.muted = !this.debug.muted;
    this.audio.setMuted(this.debug.muted);
    return this.debug.muted;
  }

  public setAutoReplay(auto: boolean): void {
    this.debug.autoReplay = auto;
  }

  public getDebugConfig(): DebugConfig {
    return { ...this.debug };
  }

  public getGameState(): GameState {
    return this.state;
  }

  public getRemainingSeconds(): number {
    return this.remainingSeconds;
  }

  public getCounters(): Record<string, { value: number; label: string; min: number; max: number }> {
    const res: Record<string, { value: number; label: string; min: number; max: number }> = {};
    this.counters.forEach((entry, id) => {
      res[id] = {
        value: entry.value,
        label: entry.config.label,
        min: entry.config.min ?? 0,
        max: entry.config.max ?? 100,
      };
    });
    return res;
  }

  /**
   * 手動効果音再生
   */
  public playSound(soundId: string): void {
    if (!this.gameDef) return;
    const se = this.gameDef.assets.soundEffects.find((s) => s.id === soundId);
    if (se) {
      this.audio.playSE(se);
    }
  }

  // --- メインループ ---

  private tick(now: number): void {
    const rawDelta = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;

    // 極端なラグ跳躍を防ぐクランプ (最大 0.1秒)
    const delta = Math.min(rawDelta, 0.1);

    if (!this.debug.isPaused && !this.suspended) {
      this.accumulator += delta;

      // 60FPS固定ステップ更新
      while (this.accumulator >= this.FIXED_DT) {
        this.updateStep(this.FIXED_DT);
        this.accumulator -= this.FIXED_DT;
      }
    }

    // 描画
    this.render();

    this.animFrameId = requestAnimationFrame(this.tick);
  }

  /**
   * 60FPS 1固定フレーム更新
   */
  private updateStep(dt: number): void {
    if (!this.gameDef) return;

    this.stateTimer += dt;

    // 入力更新
    const objectList = Array.from(this.objects.values());
    // ドラッグ操作は PLAYING 中のみ受け付ける
    const isPlaying = this.state === "PLAYING";
    if (!isPlaying) {
      this.input.cancelDrag(objectList);
    }
    const inputState = this.input.updateFrame(isPlaying ? objectList : [], this.draggableIds);

    // ドラッグ中のオブジェクトの座標を追従
    if (isPlaying && inputState.draggedObjectId) {
      const dragged = this.objects.get(inputState.draggedObjectId);
      if (dragged) {
        dragged.x = Math.max(16, Math.min(464, inputState.x + inputState.dragOffsetX));
        dragged.y = Math.max(16, Math.min(254, inputState.y + inputState.dragOffsetY));
      }
    }

    // ステートマシン処理
    switch (this.state) {
      case "READY":
        this.updateReadyState();
        break;
      case "PLAYING":
        this.updatePlayingState(dt, inputState);
        break;
      case "CLEAR":
      case "FAIL":
        this.updateResultState();
        break;
    }
  }

  /**
   * READYステート (1.0秒間指示表示)
   */
  private updateReadyState(): void {
    if (this.stateTimer >= 1.0) {
      this.state = "PLAYING";
      this.stateTimer = 0;
      this.notifyState();
    }
  }

  /**
   * PLAYINGステート (最大10秒プレイ)
   */
  private updatePlayingState(dt: number, inputState: ReturnType<InputDispatcher["updateFrame"]>): void {
    if (!this.gameDef) return;

    // 1. タイマー進行
    this.remainingSeconds -= dt;
    if (this.remainingSeconds < 0) {
      this.remainingSeconds = 0;
    }
    this.notifyTime();

    // 2. スプライトアニメーション更新
    this.updateAnimations(dt);

    // 3. ロジック評価
    const ctx: EvaluatorContext = {
      objects: this.objects,
      counters: this.counters,
      counterReachedState: this.counterReachedState,
      input: inputState,
      isGameStartFrame: this.isFirstGameStartFrame,
      onPlaySE: (soundId) => this.playSound(soundId),
      onGameClear: (msg) => this.finishGame("CLEAR", msg),
      onGameFail: (msg) => this.finishGame("FAIL", msg),
    };

    LogicEvaluator.evaluateFrame(this.gameDef.events, ctx);
    this.isFirstGameStartFrame = false;
    this.notifyCounters();

    // まだクリア/失敗になっておらず、時間切れになった場合の勝敗判定
    if (this.state === "PLAYING" && this.remainingSeconds <= 0) {
      this.handleTimeout();
    }

    // このフレームでクリア/失敗が決まったら、「クリアしたとき」「ミスしたとき」を1回だけ実行する
    if (this.state === "CLEAR" || this.state === "FAIL") {
      LogicEvaluator.evaluateResult(this.gameDef.events, this.state, ctx);
    }
  }

  /**
   * タイムアップ時のルール評価
   */
  private handleTimeout(): void {
    if (!this.gameDef) return;
    const rule = this.gameDef.rules.timeUpRule;

    if (rule.type === "TIMEOUT_CLEAR") {
      this.finishGame("CLEAR", "タイムアップ せいこう！");
    } else if (rule.type === "TIMEOUT_FAIL") {
      this.finishGame("FAIL", "タイムアップ...");
    } else if (rule.type === "COUNTER_CHECK") {
      const entry = this.counters.get(rule.counterId);
      const val = entry ? entry.value : 0;
      let clear = false;
      if (rule.comparison === ">=") clear = val >= rule.threshold;
      else if (rule.comparison === "==") clear = val === rule.threshold;
      else if (rule.comparison === "<=") clear = val <= rule.threshold;

      if (clear) {
        this.finishGame("CLEAR", "目標達成！");
      } else {
        this.finishGame("FAIL", "カウント不足...");
      }
    }
  }

  /**
   * ゲーム終了処理 (CLEAR / FAIL)
   */
  private finishGame(status: "CLEAR" | "FAIL", message?: string): void {
    if (this.state !== "PLAYING") return;

    this.state = status;
    this.stateTimer = 0;
    this.resultMessage = message || (status === "CLEAR" ? "クリア！" : "しっぱい！");

    // ファンファーレSE再生
    if (status === "CLEAR" && this.gameDef?.rules.clearSoundId) {
      this.playSound(this.gameDef.rules.clearSoundId);
    } else if (status === "FAIL" && this.gameDef?.rules.failSoundId) {
      this.playSound(this.gameDef.rules.failSoundId);
    }

    this.notifyState();
    if (this.callbacks.onGameEnd) {
      this.callbacks.onGameEnd(status, this.resultMessage);
    }
  }

  /**
   * 結果表示ステート (1.8秒演出後リプレイ)
   */
  private updateResultState(): void {
    if (this.stateTimer >= 1.8) {
      if (this.debug.autoReplay) {
        this.restart();
      }
    }
  }

  /**
   * スプライトフレームアニメーション進行
   */
  private updateAnimations(dt: number): void {
    if (!this.gameDef) return;

    this.objects.forEach((obj) => {
      const sprite = this.gameDef?.assets.sprites.find((s) => s.id === obj.spriteId);
      if (!sprite || sprite.frames.length <= 1 || obj.animationLocked) return;

      const frameDuration = 1 / sprite.frameRate;
      obj.frameTimer += dt;
      if (obj.frameTimer >= frameDuration) {
        obj.frameTimer = 0;
        obj.currentFrameIndex = (obj.currentFrameIndex + 1) % sprite.frames.length;
      }
    });
  }

  /**
   * レンダリング
   */
  private render(): void {
    if (!this.canvas || !this.gameDef) return;

    const pointerPos = { x: this.input.getState().x, y: this.input.getState().y };
    const instruction = this.gameDef.rules.instruction || "クリアしろ！";

    this.renderer.render(
      this.canvas,
      this.gameDef.metadata.backgroundColor,
      Array.from(this.objects.values()),
      this.state,
      instruction,
      this.resultMessage,
      this.remainingSeconds,
      this.totalSeconds,
      this.debug,
      pointerPos
    );
  }

  // --- 通知ヘルパー ---

  private notifyState(): void {
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.state);
    }
  }

  private notifyCounters(): void {
    if (this.callbacks.onCounterChange) {
      const map: Record<string, number> = {};
      this.counters.forEach((v, k) => {
        map[k] = v.value;
      });
      this.callbacks.onCounterChange(map);
    }
  }

  private notifyTime(): void {
    if (this.callbacks.onTimeChange) {
      this.callbacks.onTimeChange(this.remainingSeconds, this.totalSeconds);
    }
  }
}
