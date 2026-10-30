import type { SpriteFrameData } from "../../schemas/sprite.js";

/** ドット絵の大きさ (スキーマ上、1コマは1024ピクセル固定) */
export const PIXEL_SIZE = 32;
export const PIXEL_COUNT = PIXEL_SIZE * PIXEL_SIZE;

/** 透明の色番号 (色0は透明で固定。docs/editor/module4-design.md §4 ②) */
export const TRANSPARENT = 0;

/**
 * コマのデータ (色番号の配列、または16進数の文字列) → 色番号の配列 (長さ1024)
 * 足りない・読めないピクセルは透明にする
 */
export function decodeFrame(frame: SpriteFrameData): number[] {
  const pixels = new Array<number>(PIXEL_COUNT).fill(TRANSPARENT);
  for (let i = 0; i < PIXEL_COUNT; i++) {
    const v = typeof frame === "string" ? parseInt(frame[i] ?? "0", 16) : frame[i];
    pixels[i] = typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 15 ? v : TRANSPARENT;
  }
  return pixels;
}

/**
 * 色番号の配列 → 16進数の文字列 (小文字、1024文字)。共有URLが短くなる形で保存する
 */
export function encodeFrame(pixels: readonly number[]): string {
  let out = "";
  for (let i = 0; i < PIXEL_COUNT; i++) out += ((pixels[i] ?? 0) & 15).toString(16);
  return out;
}

/** 透明だけのコマ */
export function emptyFrame(): string {
  return "0".repeat(PIXEL_COUNT);
}

export function indexOf(x: number, y: number): number {
  return y * PIXEL_SIZE + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < PIXEL_SIZE && y < PIXEL_SIZE;
}
