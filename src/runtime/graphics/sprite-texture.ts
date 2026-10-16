import type { SpriteFrameData } from "../../schemas/sprite.js";

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/**
 * パレットの HEX カラー (#RGB / #RGBA / #RRGGBB / #RRGGBBAA) を RGBA に変換
 */
function parseHexColor(hex: string): Rgba {
  let c = hex.replace("#", "");
  if (c.length === 3) {
    c = c.split("").map((x) => x + x).join("") + "ff";
  } else if (c.length === 4) {
    c = c.split("").map((x) => x + x).join("");
  } else if (c.length === 6) {
    c = c + "ff";
  }
  const num = parseInt(c, 16);
  return {
    r: (num >> 24) & 255,
    g: (num >> 16) & 255,
    b: (num >> 8) & 255,
    a: num & 255,
  };
}

/**
 * 1フレームのピクセル配列 → RGBA のバイト列 (ImageData にそのまま渡せる形)
 * 画面を持たないので、テストからも使える
 */
export function frameToRgba(
  frameData: SpriteFrameData,
  palette: string[],
  width = 32,
  height = 32
): Uint8ClampedArray {
  const parsedPalette = palette.map(parseHexColor);
  const data = new Uint8ClampedArray(width * height * 4);
  const isString = typeof frameData === "string";

  for (let i = 0; i < width * height; i++) {
    const colorIndex = isString
      ? parseInt((frameData as string)[i] || "0", 16)
      : (frameData as number[])[i] || 0;
    const color = parsedPalette[colorIndex] || { r: 0, g: 0, b: 0, a: 0 };
    const offset = i * 4;
    data[offset] = color.r;
    data[offset + 1] = color.g;
    data[offset + 2] = color.b;
    data[offset + 3] = color.a;
  }
  return data;
}

/**
 * 1フレームのピクセル配列から Canvas テクスチャを生成
 * 実行エンジンの描画と、エディタのステージ表示・縮小画像で共有する
 */
export function createFrameCanvas(
  frameData: SpriteFrameData,
  palette: string[],
  width = 32,
  height = 32
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const imgData = ctx.createImageData(width, height);
  imgData.data.set(frameToRgba(frameData, palette, width, height));
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
