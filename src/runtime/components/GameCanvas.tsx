import React, { useEffect, useRef, useState } from "react";
import { PixelArtRenderer } from "../graphics/renderer.js";
import type { GameEngine } from "../engine/game-engine.js";

interface GameCanvasProps {
  engine: GameEngine;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ engine }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState<number | null>(null);

  // 表示枠の幅を、親要素に収まる最大の 480 の倍数に揃える
  // (親が 480px 未満の狭い画面では親の幅いっぱいに表示)
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const update = () => {
      const available = wrapper.clientWidth;
      setFrameWidth(available >= W ? Math.floor(available / W) * W : available);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Canvasバッファを実際の表示サイズ (デバイスピクセル) に合わせ、
    // レンダラー側で 480x270 の整数倍スケール + レターボックス表示する
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    engine.attachCanvas(canvas);
    engine.start();

    return () => {
      observer.disconnect();
      engine.stop();
    };
  }, [engine]);

  return (
    <div ref={wrapperRef} className="flex justify-center w-full">
      {/* 枠線は ring (box-shadow) で描き、Canvas の表示幅を 480 の倍数ぴったりに保つ */}
      <div
        className="relative flex items-center justify-center aspect-[16/9] bg-black rounded-lg overflow-hidden shadow-2xl ring-1 ring-slate-700/60"
        style={{ width: frameWidth ?? "100%" }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full object-contain pixel-art cursor-crosshair select-none"
          style={{
            imageRendering: "pixelated",
          }}
        />
      </div>
    </div>
  );
};
