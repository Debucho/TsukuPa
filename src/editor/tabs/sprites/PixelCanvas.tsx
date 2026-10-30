import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore } from "../../store/store.js";
import { createFrameCanvas } from "../../../runtime/graphics/sprite-texture.js";
import { decodeFrame, encodeFrame, inBounds, indexOf, PIXEL_SIZE, TRANSPARENT } from "../../pixel/frame.js";
import { floodFill, linePoints, paint, rectPoints, type Point } from "../../pixel/tools.js";
import { normalizePalette } from "../../pixel/palette.js";
import { setFramePixels } from "./spriteActions.js";

export type PixelTool = "pen" | "eraser" | "line" | "rect" | "fill" | "picker";

interface PixelCanvasProps {
  store: EditorStore;
  sprite: Sprite;
  frameIndex: number;
  tool: PixelTool;
  color: number;
  /** 四角の中も塗る */
  filled: boolean;
  showGrid: boolean;
  /** 前のコマを薄く表示する */
  onion: boolean;
  /** スポイトで色を拾ったとき */
  onPick: (color: number) => void;
}

type Stroke =
  | { kind: "free"; pointerId: number; key: string; last: Point; pixels: number[]; color: number }
  | { kind: "shape"; pointerId: number; start: Point; base: number[]; color: number; tool: "line" | "rect" };

/** 1コマを Canvas に描く (透明はそのまま透ける) */
function drawFrame(ctx: CanvasRenderingContext2D, pixels: readonly number[], palette: string[], alpha = 1): void {
  const texture = createFrameCanvas(encodeFrame(pixels), palette, PIXEL_SIZE, PIXEL_SIZE);
  ctx.globalAlpha = alpha;
  ctx.drawImage(texture, 0, 0);
  ctx.globalAlpha = 1;
}

/**
 * 32×32 のキャンバス。ペン・消しゴムはドラッグ1回を取り消し1回分にまとめ、
 * 直線・四角はドラッグ中に確定前の形を重ねて表示し、離したときに1回だけ反映する
 */
export const PixelCanvas: React.FC<PixelCanvasProps> = ({
  store,
  sprite,
  frameIndex,
  tool,
  color,
  filled,
  showGrid,
  onion,
  onPick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeRef = useRef<Stroke | null>(null);
  const [preview, setPreview] = useState<number[] | null>(null);

  const palette = useMemo(() => normalizePalette(sprite.palette), [sprite.palette]);
  const frame = sprite.frames[frameIndex];
  const pixels = useMemo(() => (frame === undefined ? null : decodeFrame(frame)), [frame]);
  const prevFrame = frameIndex > 0 ? sprite.frames[frameIndex - 1] : undefined;

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !pixels) return;
    ctx.clearRect(0, 0, PIXEL_SIZE, PIXEL_SIZE);
    if (onion && prevFrame !== undefined) drawFrame(ctx, decodeFrame(prevFrame), palette, 0.35);
    drawFrame(ctx, preview ?? pixels, palette);
  }, [pixels, preview, palette, onion, prevFrame]);

  if (!pixels) return null;

  /** 画面座標 → ピクセル (範囲外も返す。直線・四角の端に使う) */
  const toCell = (e: React.PointerEvent): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.left) / r.width) * PIXEL_SIZE),
      y: Math.floor(((e.clientY - r.top) / r.height) * PIXEL_SIZE),
    };
  };
  const clampCell = (p: Point): Point => ({
    x: Math.min(PIXEL_SIZE - 1, Math.max(0, p.x)),
    y: Math.min(PIXEL_SIZE - 1, Math.max(0, p.y)),
  });

  const shapePixels = (s: Extract<Stroke, { kind: "shape" }>, end: Point) =>
    paint(s.base, s.tool === "line" ? linePoints(s.start, end) : rectPoints(s.start, end, filled), s.color);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const cell = toCell(e);
    if (!inBounds(cell.x, cell.y)) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === "picker") {
      onPick(pixels[indexOf(cell.x, cell.y)] ?? TRANSPARENT);
      return;
    }
    if (tool === "fill") {
      setFramePixels(store, sprite.id, frameIndex, floodFill(pixels, cell, color));
      return;
    }
    if (tool === "line" || tool === "rect") {
      const stroke: Stroke = { kind: "shape", pointerId: e.pointerId, start: cell, base: pixels, color, tool };
      strokeRef.current = stroke;
      setPreview(shapePixels(stroke, cell));
      return;
    }
    const paintColor = tool === "eraser" ? TRANSPARENT : color;
    const next = paint(pixels, [cell], paintColor);
    const key = `paint:${sprite.id}:${frameIndex}:${Date.now()}`;
    strokeRef.current = { kind: "free", pointerId: e.pointerId, key, last: cell, pixels: next, color: paintColor };
    setFramePixels(store, sprite.id, frameIndex, next, { coalesceKey: key });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = strokeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const cell = toCell(e);
    if (s.kind === "shape") {
      setPreview(shapePixels(s, clampCell(cell)));
      return;
    }
    if (cell.x === s.last.x && cell.y === s.last.y) return;
    s.pixels = paint(s.pixels, linePoints(s.last, cell), s.color);
    s.last = cell;
    setFramePixels(store, sprite.id, frameIndex, s.pixels, { coalesceKey: s.key });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const s = strokeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    strokeRef.current = null;
    if (s.kind === "shape") {
      setFramePixels(store, sprite.id, frameIndex, shapePixels(s, clampCell(toCell(e))));
      setPreview(null);
    }
    store.getState().endCoalesce();
  };

  const onPointerCancel = () => {
    strokeRef.current = null;
    setPreview(null);
    store.getState().endCoalesce();
  };

  const gridLine = "rgba(148,163,184,0.25)";
  return (
    <div
      className="relative aspect-square w-full max-w-[512px] overflow-hidden rounded-lg ring-1 ring-slate-700"
      style={{
        backgroundImage:
          "linear-gradient(45deg,#334155 25%,transparent 25%),linear-gradient(-45deg,#334155 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#334155 75%),linear-gradient(-45deg,transparent 75%,#334155 75%)",
        backgroundSize: `${(100 / PIXEL_SIZE) * 2}% ${(100 / PIXEL_SIZE) * 2}%`,
        backgroundColor: "#1e293b",
      }}
    >
      <canvas
        ref={canvasRef}
        width={PIXEL_SIZE}
        height={PIXEL_SIZE}
        aria-label={`${sprite.name}の${frameIndex + 1}コマ目。32×32のキャンバス`}
        role="img"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        className={`absolute inset-0 h-full w-full touch-none [image-rendering:pixelated] ${
          tool === "picker" ? "cursor-copy" : "cursor-crosshair"
        }`}
      />
      {showGrid && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(to right,${gridLine} 1px,transparent 1px),linear-gradient(to bottom,${gridLine} 1px,transparent 1px)`,
            backgroundSize: `${100 / PIXEL_SIZE}% ${100 / PIXEL_SIZE}%`,
          }}
        />
      )}
    </div>
  );
};
