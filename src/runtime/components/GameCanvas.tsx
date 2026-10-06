import React, { useEffect, useRef } from "react";
import type { GameEngine } from "../engine/game-engine.js";

interface GameCanvasProps {
  engine: GameEngine;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ engine }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    <div
      ref={containerRef}
      className="relative flex items-center justify-center w-full max-w-[960px] aspect-[16/9] bg-black rounded-lg overflow-hidden shadow-2xl border border-slate-700/60"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full object-contain pixel-art cursor-crosshair select-none"
        style={{
          imageRendering: "pixelated",
        }}
      />
    </div>
  );
};
