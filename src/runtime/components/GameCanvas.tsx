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

    // 内部解像度を 480x270 または 2倍/3倍のピクセルバッファに
    // 整数倍スケーリング（480x270 * 2 = 960x540）で鮮明なドット感を確保
    canvas.width = 960;
    canvas.height = 540;

    engine.attachCanvas(canvas);
    engine.start();

    return () => {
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
