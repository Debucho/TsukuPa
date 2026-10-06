import type { Sprite, SpriteFrameData } from "../../schemas/sprite.js";
import type { AABB, DebugConfig, GameState, RuntimeGameObject } from "../types.js";

/**
 * 内部解像度 480x270 ピクセルアートレンダラー
 */
export class PixelArtRenderer {
  public static readonly LOGICAL_WIDTH = 480;
  public static readonly LOGICAL_HEIGHT = 270;

  /**
   * 表示Canvas上の描画領域を計算 (整数倍スケール + 中央寄せレターボックス)
   * 表示Canvasが論理解像度より小さい場合のみ、等倍未満の縮小を許容する
   */
  public static computeViewport(
    targetWidth: number,
    targetHeight: number
  ): { scale: number; destX: number; destY: number; destW: number; destH: number } {
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const H = PixelArtRenderer.LOGICAL_HEIGHT;
    const fit = Math.min(targetWidth / W, targetHeight / H);
    const scale = fit >= 1 ? Math.floor(fit) : fit;
    const destW = Math.floor(W * scale);
    const destH = Math.floor(H * scale);
    return {
      scale,
      destX: Math.floor((targetWidth - destW) / 2),
      destY: Math.floor((targetHeight - destH) / 2),
      destW,
      destH,
    };
  }

  private offscreenCanvas: HTMLCanvasElement;
  private offscreenCtx: CanvasRenderingContext2D;

  // スプライトフレームごとのテクスチャキャッシュ (spriteId_frameIndex -> Canvas)
  private textureCache: Map<string, HTMLCanvasElement> = new Map();

  constructor() {
    this.offscreenCanvas = document.createElement("canvas");
    this.offscreenCanvas.width = PixelArtRenderer.LOGICAL_WIDTH;
    this.offscreenCanvas.height = PixelArtRenderer.LOGICAL_HEIGHT;
    const ctx = this.offscreenCanvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not get 2D context for offscreen canvas");
    this.offscreenCtx = ctx;
    this.offscreenCtx.imageSmoothingEnabled = false;
  }

  /**
   * スプライト一覧をキャッシュ
   */
  public prepareSprites(sprites: Sprite[]): void {
    this.textureCache.clear();
    sprites.forEach((sprite) => {
      sprite.frames.forEach((frameData, frameIdx) => {
        const key = `${sprite.id}_${frameIdx}`;
        const canvas = this.createFrameTexture(frameData, sprite.palette, sprite.width, sprite.height);
        this.textureCache.set(key, canvas);
      });
    });
  }

  /**
   * 1フレームのピクセル配列から32x32オフスクリーンCanvasテクスチャを生成
   */
  private createFrameTexture(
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
    const data = imgData.data;

    // パレットカラーをRGBAにパース
    const parsedPalette = palette.map((hex) => {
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
    });

    const isString = typeof frameData === "string";
    const totalPixels = width * height;

    for (let i = 0; i < totalPixels; i++) {
      let colorIndex = 0;
      if (isString) {
        const char = (frameData as string)[i] || "0";
        colorIndex = parseInt(char, 16);
      } else {
        colorIndex = (frameData as number[])[i] || 0;
      }

      const color = parsedPalette[colorIndex] || { r: 0, g: 0, b: 0, a: 0 };
      const offset = i * 4;
      data[offset] = color.r;
      data[offset + 1] = color.g;
      data[offset + 2] = color.b;
      data[offset + 3] = color.a;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * メイン描画処理
   */
  public render(
    targetCanvas: HTMLCanvasElement,
    backgroundColor: string,
    objects: RuntimeGameObject[],
    gameState: GameState,
    instruction: string,
    resultMessage: string,
    remainingSeconds: number,
    totalSeconds: number,
    debug: DebugConfig,
    pointerLogicalPos: { x: number; y: number }
  ): void {
    const ctx = this.offscreenCtx;
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const H = PixelArtRenderer.LOGICAL_HEIGHT;

    // 1. 背景クリア
    ctx.fillStyle = backgroundColor || "#162447";
    ctx.fillRect(0, 0, W, H);

    // 2. オブジェクト描画 (layer昇順)
    const sortedObjects = [...objects].sort((a, b) => a.layer - b.layer);
    sortedObjects.forEach((obj) => {
      if (!obj.visible) return;

      const key = `${obj.spriteId}_${obj.currentFrameIndex}`;
      const texture = this.textureCache.get(key) || this.textureCache.get(`${obj.spriteId}_0`);

      const drawWidth = obj.width * obj.scaleX;
      const drawHeight = obj.height * obj.scaleY;
      const drawX = obj.x - drawWidth / 2;
      const drawY = obj.y - drawHeight / 2;

      if (texture) {
        ctx.drawImage(texture, drawX, drawY, drawWidth, drawHeight);
      } else {
        // フォールバック描画
        ctx.fillStyle = "#e74c3c";
        ctx.fillRect(drawX, drawY, drawWidth, drawHeight);
      }

      // デバッグコライダー表示
      if (debug.showHitboxes) {
        ctx.save();
        ctx.strokeStyle = obj.isDragging ? "#00ffff" : "#ff0055";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        const boxX = obj.x - obj.width / 2 + obj.collider.offsetX;
        const boxY = obj.y - obj.height / 2 + obj.collider.offsetY;
        ctx.strokeRect(boxX, boxY, obj.collider.width, obj.collider.height);

        // 中心点
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(obj.x - 1, obj.y - 1, 2, 2);
        ctx.restore();
      }
    });

    // 3. 上部10秒タイマーゲージ (PLAYING時または共通)
    this.renderTimerBar(ctx, remainingSeconds, totalSeconds, gameState);

    // 4. ステート別オーバーレイ描画
    if (gameState === "READY") {
      this.renderReadyOverlay(ctx, instruction);
    } else if (gameState === "CLEAR") {
      this.renderResultOverlay(ctx, true, resultMessage);
    } else if (gameState === "FAIL") {
      this.renderResultOverlay(ctx, false, resultMessage);
    }

    // 5. デバッグポインタ座標描画
    if (debug.showHitboxes) {
      ctx.save();
      ctx.strokeStyle = "#ffff00";
      ctx.beginPath();
      ctx.arc(pointerLogicalPos.x, pointerLogicalPos.y, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. 表示Canvasへ整数倍ピクセルパーフェクト拡大転送 (余白はレターボックス)
    const targetCtx = targetCanvas.getContext("2d");
    if (!targetCtx) return;

    targetCtx.imageSmoothingEnabled = false;
    // 描画先のサイズに合わせてレターボックス/フィット
    const tW = targetCanvas.width;
    const tH = targetCanvas.height;

    targetCtx.fillStyle = "#000000";
    targetCtx.fillRect(0, 0, tW, tH);

    const { destX, destY, destW, destH } = PixelArtRenderer.computeViewport(tW, tH);

    targetCtx.drawImage(this.offscreenCanvas, 0, 0, W, H, destX, destY, destW, destH);
  }

  /**
   * 上部10秒タイマーゲージ
   */
  private renderTimerBar(
    ctx: CanvasRenderingContext2D,
    remaining: number,
    total: number,
    gameState: GameState
  ): void {
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const barHeight = 8;
    const progress = Math.max(0, Math.min(1, remaining / total));

    // ゲージ背景
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, 0, W, barHeight);

    // ゲージ本体色
    let barColor = "#2ecc71"; // 緑
    if (progress < 0.3) {
      barColor = "#e74c3c"; // 赤
    } else if (progress < 0.6) {
      barColor = "#f1c40f"; // 黄
    }

    ctx.fillStyle = barColor;
    ctx.fillRect(0, 0, Math.floor(W * progress), barHeight);

    // 下線
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, barHeight, W, 1);

    // 残り秒数テキスト表示 (右上に小さく)
    if (gameState === "PLAYING") {
      ctx.save();
      ctx.font = "bold 10px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "right";
      ctx.fillText(`${remaining.toFixed(1)}s`, W - 8, barHeight + 14);
      ctx.restore();
    }
  }

  /**
   * READY時の指示文オーバーレイ
   */
  private renderReadyOverlay(ctx: CanvasRenderingContext2D, instruction: string): void {
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const H = PixelArtRenderer.LOGICAL_HEIGHT;

    // 半透明背景帯
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fillRect(0, H / 2 - 36, W, 72);

    // 上下の金/青アクセントライン
    ctx.fillStyle = "#d4b400";
    ctx.fillRect(0, H / 2 - 36, W, 3);
    ctx.fillRect(0, H / 2 + 33, W, 3);

    // 指示文
    ctx.save();
    ctx.font = "900 24px 'Noto Sans JP', 'Hiragino Kaku Gothic ProN', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 影
    ctx.fillStyle = "#01104b";
    ctx.fillText(instruction, W / 2 + 2, H / 2 + 2);

    // 文字本体
    ctx.fillStyle = "#ffffff";
    ctx.fillText(instruction, W / 2, H / 2);
    ctx.restore();
  }

  /**
   * CLEAR / FAIL 結果オーバーレイ
   */
  private renderResultOverlay(
    ctx: CanvasRenderingContext2D,
    isClear: boolean,
    message?: string
  ): void {
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const H = PixelArtRenderer.LOGICAL_HEIGHT;

    // 半透明背景
    ctx.fillStyle = isClear ? "rgba(22, 60, 100, 0.85)" : "rgba(80, 20, 30, 0.85)";
    ctx.fillRect(0, H / 2 - 45, W, 90);

    ctx.fillStyle = isClear ? "#2ecc71" : "#e74c3c";
    ctx.fillRect(0, H / 2 - 45, W, 3);
    ctx.fillRect(0, H / 2 + 42, W, 3);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // メインタイトル
    ctx.font = "900 32px 'Noto Sans JP', sans-serif";
    ctx.fillStyle = "#000000";
    ctx.fillText(isClear ? "CLEAR!!" : "MISS...", W / 2 + 2, H / 2 - 12 + 2);
    ctx.fillStyle = isClear ? "#f1c40f" : "#ffffff";
    ctx.fillText(isClear ? "CLEAR!!" : "MISS...", W / 2, H / 2 - 12);

    // サブメッセージ
    if (message) {
      ctx.font = "bold 14px 'Noto Sans JP', sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(message, W / 2, H / 2 + 20);
    }
    ctx.restore();
  }
}
