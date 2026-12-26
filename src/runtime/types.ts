import type { Collider, GameDefinition, GameObject } from "../schemas/index.js";

/**
 * ゲームステート
 */
export type GameState = "READY" | "PLAYING" | "CLEAR" | "FAIL";

/**
 * 実行時ゲームオブジェクト
 */
export interface RuntimeGameObject {
  id: string;
  name: string;
  x: number; // 中心X
  y: number; // 中心Y
  width: number;
  height: number;
  visible: boolean;
  spriteId: string;
  currentFrameIndex: number;
  frameTimer: number;
  scaleX: number;
  scaleY: number;
  localCounter: number;
  layer: number;
  collider: Collider;
  isDragging: boolean;
  /** CHANGE_ANIMATION で明示指定されたフレームを固定し、自動アニメーションを止める */
  animationLocked?: boolean;
  // 移動ロジック用内部状態
  wanderAngle?: number;
  wanderTimer?: number;
}

/**
 * ポインタ/マウス入力状態
 */
export interface InputState {
  x: number; // 480x270 論理X座標
  y: number; // 480x270 論理Y座標
  isDown: boolean;
  wasDown: boolean;
  downThisFrame: boolean;
  upThisFrame: boolean;
  draggedObjectId: string | null;
  dragOffsetX: number;
  dragOffsetY: number;
  /**
   * ゲームが始まってから、ポインタが一度でもステージに入ったか (始まったときに中にあれば最初から true)
   * false の間は「マウスを追いかける」動きをしない。省略したときは入ったものとして扱う
   */
  pointerEntered?: boolean;
}

/**
 * AABB バウンディングボックス
 */
export interface AABB {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * デバッグ設定
 */
export interface DebugConfig {
  showHitboxes: boolean;
  showHUD: boolean;
  isPaused: boolean;
  muted: boolean;
  autoReplay: boolean;
}

/**
 * エンジンイベントコールバック
 */
export interface EngineCallbacks {
  onStateChange?: (state: GameState) => void;
  onCounterChange?: (counters: Record<string, number>) => void;
  onTimeChange?: (remainingSeconds: number, totalSeconds: number) => void;
  onGameEnd?: (status: "CLEAR" | "FAIL", message?: string) => void;
}
