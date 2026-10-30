import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Sprite } from "../../../schemas/sprite.js";
import { createFrameCanvas } from "../../../runtime/graphics/sprite-texture.js";
import { normalizePalette } from "../../pixel/palette.js";
import { PIXEL_SIZE } from "../../pixel/frame.js";

/**
 * 試し再生: 実際の大きさと2倍の大きさで、実行エンジンと同じ速さ (再生速度) でコマを回す
 */
export const SpritePreview: React.FC<{ sprite: Sprite; playing: boolean; onTogglePlay: () => void }> = ({
  sprite,
  playing,
  onTogglePlay,
}) => {
  const [frame, setFrame] = useState(0);
  const smallRef = useRef<HTMLCanvasElement | null>(null);
  const largeRef = useRef<HTMLCanvasElement | null>(null);
  const palette = useMemo(() => normalizePalette(sprite.palette), [sprite.palette]);
  const textures = useMemo(
    () => sprite.frames.map((f) => createFrameCanvas(f, palette, PIXEL_SIZE, PIXEL_SIZE)),
    [sprite.frames, palette]
  );

  useEffect(() => {
    if (!playing || textures.length <= 1) {
      setFrame(0);
      return;
    }
    const timer = window.setInterval(() => setFrame((f) => (f + 1) % textures.length), 1000 / sprite.frameRate);
    return () => window.clearInterval(timer);
  }, [playing, textures.length, sprite.frameRate]);

  useEffect(() => {
    const texture = textures[frame % textures.length];
    for (const canvas of [smallRef.current, largeRef.current]) {
      const ctx = canvas?.getContext("2d");
      if (!ctx || !canvas || !texture) continue;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(texture, 0, 0, canvas.width, canvas.height);
    }
  }, [frame, textures]);

  return (
    <div className="flex items-end gap-3">
      <canvas ref={smallRef} width={32} height={32} aria-label="実際の大きさ" className="rounded bg-slate-950 ring-1 ring-slate-700" />
      <canvas ref={largeRef} width={64} height={64} aria-label="2倍の大きさ" className="rounded bg-slate-950 ring-1 ring-slate-700" />
      <button
        onClick={onTogglePlay}
        disabled={sprite.frames.length <= 1}
        className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
      >
        {playing ? "■ 止める" : "▶ 試し再生"}
      </button>
      <span className="text-[11px] tabular-nums text-slate-400">
        {sprite.frames.length > 1 ? `${(frame % textures.length) + 1}/${textures.length}コマ` : "1コマだけ"}
      </span>
    </div>
  );
};
