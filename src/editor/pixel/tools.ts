import { PIXEL_SIZE, inBounds, indexOf } from "./frame.js";

export interface Point {
  x: number;
  y: number;
}

/**
 * 2点を結ぶ線のピクセル (ブレゼンハムのアルゴリズム。両端を含む)
 */
export function linePoints(a: Point, b: Point): Point[] {
  const points: Point[] = [];
  let x0 = a.x;
  let y0 = a.y;
  const dx = Math.abs(b.x - x0);
  const dy = -Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1;
  const sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    points.push({ x: x0, y: y0 });
    if (x0 === b.x && y0 === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return points;
}

/**
 * 2点を対角とする四角のピクセル。filled が false なら枠だけ
 */
export function rectPoints(a: Point, b: Point, filled: boolean): Point[] {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  const points: Point[] = [];
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (filled || y === top || y === bottom || x === left || x === right) points.push({ x, y });
    }
  }
  return points;
}

/** 指定したピクセルを塗った新しい配列 (範囲外は無視) */
export function paint(pixels: readonly number[], points: readonly Point[], color: number): number[] {
  const next = [...pixels];
  for (const p of points) {
    if (inBounds(p.x, p.y)) next[indexOf(p.x, p.y)] = color;
  }
  return next;
}

/**
 * 塗りつぶし: 押した場所と同じ色で、上下左右につながった範囲を塗る
 */
export function floodFill(pixels: readonly number[], start: Point, color: number): number[] {
  if (!inBounds(start.x, start.y)) return [...pixels];
  const target = pixels[indexOf(start.x, start.y)];
  if (target === color) return [...pixels];
  const next = [...pixels];
  const stack: Point[] = [start];
  while (stack.length > 0) {
    const p = stack.pop()!;
    if (!inBounds(p.x, p.y) || next[indexOf(p.x, p.y)] !== target) continue;
    next[indexOf(p.x, p.y)] = color;
    stack.push({ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 });
  }
  return next;
}

export function flipHorizontal(pixels: readonly number[]): number[] {
  const next = [...pixels];
  for (let y = 0; y < PIXEL_SIZE; y++) {
    for (let x = 0; x < PIXEL_SIZE; x++) next[indexOf(x, y)] = pixels[indexOf(PIXEL_SIZE - 1 - x, y)]!;
  }
  return next;
}

export function flipVertical(pixels: readonly number[]): number[] {
  const next = [...pixels];
  for (let y = 0; y < PIXEL_SIZE; y++) {
    for (let x = 0; x < PIXEL_SIZE; x++) next[indexOf(x, y)] = pixels[indexOf(x, PIXEL_SIZE - 1 - y)]!;
  }
  return next;
}

/**
 * コマ全体をずらす。はみ出した列・行は反対側に回り込む
 */
export function shift(pixels: readonly number[], dx: number, dy: number): number[] {
  const next = [...pixels];
  const wrap = (v: number) => ((v % PIXEL_SIZE) + PIXEL_SIZE) % PIXEL_SIZE;
  for (let y = 0; y < PIXEL_SIZE; y++) {
    for (let x = 0; x < PIXEL_SIZE; x++) next[indexOf(wrap(x + dx), wrap(y + dy))] = pixels[indexOf(x, y)]!;
  }
  return next;
}
