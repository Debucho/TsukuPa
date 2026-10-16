/**
 * ステージ上の配置・拡大縮小の計算 (画面を持たない関数)
 * 座標はすべてオブジェクトの中心 (実行エンジンと同じ)
 */

/** ステージの大きさ (内部解像度) */
export const STAGE_WIDTH = 480;
export const STAGE_HEIGHT = 270;

/** Shift を押しながらのときの吸着間隔 (px) */
export const SNAP_STEP = 8;

/** 拡大縮小で小さくできる下限 (px) */
export const MIN_SIZE = 1;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Corner = "nw" | "ne" | "sw" | "se";

/** ステージ要素の画面上の位置と大きさ (getBoundingClientRect の結果) */
export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 画面座標 → ステージ座標 (拡大表示されていても内部解像度の座標に直す)
 */
export function clientToStage(clientX: number, clientY: number, rect: StageRect): { x: number; y: number } {
  return {
    x: ((clientX - rect.left) * STAGE_WIDTH) / rect.width,
    y: ((clientY - rect.top) * STAGE_HEIGHT) / rect.height,
  };
}

/** 画面上の移動量 → ステージ上の移動量 */
export function clientDeltaToStage(dx: number, dy: number, rect: StageRect): { dx: number; dy: number } {
  return { dx: (dx * STAGE_WIDTH) / rect.width, dy: (dy * STAGE_HEIGHT) / rect.height };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 値を整数に丸める。snap が true なら 8px のマス目に吸着する
 */
export function snapValue(value: number, snap: boolean): number {
  return snap ? Math.round(value / SNAP_STEP) * SNAP_STEP : Math.round(value);
}

/**
 * ドラッグ後の位置 (中心座標)。整数に丸め、ステージの範囲に収める
 */
export function dragPosition(
  start: { x: number; y: number },
  delta: { dx: number; dy: number },
  snap: boolean
): { x: number; y: number } {
  return {
    x: clamp(snapValue(start.x + delta.dx, snap), 0, STAGE_WIDTH),
    y: clamp(snapValue(start.y + delta.dy, snap), 0, STAGE_HEIGHT),
  };
}

/**
 * キー操作での移動 (矢印で1px、Shift+矢印で8px)。ステージの範囲に収める
 */
export function nudgePosition(
  pos: { x: number; y: number },
  key: string,
  shift: boolean
): { x: number; y: number } | null {
  const step = shift ? SNAP_STEP : 1;
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const move = moves[key];
  if (!move) return null;
  return {
    x: clamp(Math.round(pos.x + move[0]), 0, STAGE_WIDTH),
    y: clamp(Math.round(pos.y + move[1]), 0, STAGE_HEIGHT),
  };
}

/**
 * 角をつまんで拡大縮小したあとの位置と大きさ
 * つまんだ角の反対側の角を固定し、中心座標を動かす
 */
export function resizeFromCorner(
  start: Box,
  corner: Corner,
  delta: { dx: number; dy: number },
  snap: boolean
): Box {
  const left0 = start.x - start.width / 2;
  const right0 = start.x + start.width / 2;
  const top0 = start.y - start.height / 2;
  const bottom0 = start.y + start.height / 2;

  const movesLeft = corner === "nw" || corner === "sw";
  const movesTop = corner === "nw" || corner === "ne";

  const rawWidth = movesLeft ? right0 - (left0 + delta.dx) : right0 + delta.dx - left0;
  const rawHeight = movesTop ? bottom0 - (top0 + delta.dy) : bottom0 + delta.dy - top0;

  const width = clamp(snapValue(rawWidth, snap), MIN_SIZE, STAGE_WIDTH);
  const height = clamp(snapValue(rawHeight, snap), MIN_SIZE, STAGE_HEIGHT);

  const left = movesLeft ? right0 - width : left0;
  const top = movesTop ? bottom0 - height : top0;

  return {
    x: Math.round(left + width / 2),
    y: Math.round(top + height / 2),
    width,
    height,
  };
}

export interface ColliderBox {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

/**
 * 見た目の大きさの変化に合わせて当たり判定も拡大縮小する (整数に丸める)
 */
export function scaleCollider(
  collider: ColliderBox,
  from: { width: number; height: number },
  to: { width: number; height: number }
): ColliderBox {
  const sx = from.width > 0 ? to.width / from.width : 1;
  const sy = from.height > 0 ? to.height / from.height : 1;
  return {
    offsetX: Math.round(collider.offsetX * sx),
    offsetY: Math.round(collider.offsetY * sy),
    width: clamp(Math.round(collider.width * sx), MIN_SIZE, STAGE_WIDTH),
    height: clamp(Math.round(collider.height * sy), MIN_SIZE, STAGE_HEIGHT),
  };
}
