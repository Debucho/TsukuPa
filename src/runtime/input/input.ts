import type { AABB, InputState, RuntimeGameObject } from "../types.js";
import type { GameEvent } from "../../schemas/event.js";
import { PixelArtRenderer } from "../graphics/renderer.js";

/**
 * ドラッグできるオブジェクトのID一覧
 * 「ドラッグしている間 (DRAGGING)」か「ドロップしたとき (DROP)」のイベントで対象になっているオブジェクトだけを
 * ドラッグできるようにする (それ以外は押したまま動かしても動かない)
 */
export function collectDraggableObjectIds(events: readonly GameEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const ev of events) {
    if ((ev.trigger.type === "DRAGGING" || ev.trigger.type === "DROP") && ev.targetObjectId) {
      ids.add(ev.targetObjectId);
    }
  }
  return ids;
}

/**
 * マウス/タッチ入力ディスパッチャー
 * 論理座標変換とAABB矩形当たり判定
 */
export class InputDispatcher {
  private state: InputState = {
    x: 240,
    y: 135,
    isDown: false,
    wasDown: false,
    downThisFrame: false,
    upThisFrame: false,
    draggedObjectId: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    pointerEntered: false,
  };

  private boundCanvas: HTMLCanvasElement | null = null;
  private pendingPointerX: number = 240;
  private pendingPointerY: number = 135;
  private pendingDown: boolean = false;
  private pendingUp: boolean = false;
  /** いまポインタが Canvas の中にあるか (動くたびに更新する) */
  private pointerInside: boolean = false;

  constructor() {
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
  }

  /**
   * キャンバスにイベントリスナーをアタッチ
   */
  public attach(canvas: HTMLCanvasElement): void {
    this.detach();
    this.boundCanvas = canvas;

    canvas.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  /**
   * イベントリスナーの解除
   */
  public detach(): void {
    if (this.boundCanvas) {
      this.boundCanvas.removeEventListener("pointerdown", this.handlePointerDown);
      this.boundCanvas.removeEventListener("contextmenu", this.handleContextMenu);
    }
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    this.boundCanvas = null;
  }

  private handleContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  private updateLogicalCoords(e: PointerEvent): void {
    if (!this.boundCanvas) return;

    const rect = this.boundCanvas.getBoundingClientRect();
    const logical = InputDispatcher.clientToLogical(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      this.boundCanvas.width,
      this.boundCanvas.height
    );

    this.pendingPointerX = logical.x;
    this.pendingPointerY = logical.y;

    // 座標は端に丸めるので、中にあるかどうかは丸める前の位置で調べる
    this.pointerInside =
      e.clientX >= rect.left &&
      e.clientX <= rect.left + rect.width &&
      e.clientY >= rect.top &&
      e.clientY <= rect.top + rect.height;
    if (this.pointerInside) this.state.pointerEntered = true;
  }

  /**
   * ゲームを始める (やり直す) ときに、「ポインタがステージに入ったか」をいまの位置で決め直す
   */
  public resetPointerEntered(): void {
    this.state.pointerEntered = this.pointerInside;
  }

  /**
   * まだ反映していないボタンの上げ下げを捨てる (ゲームを止めている間に、ほかの画面で押した分)
   */
  public discardPendingButtons(objects: RuntimeGameObject[]): void {
    if (this.pendingUp) {
      this.state.isDown = false;
      this.cancelDrag(objects);
    }
    this.pendingDown = false;
    this.pendingUp = false;
  }

  /**
   * Canvas要素上のCSSピクセル座標を 480x270 論理座標へ逆変換
   * CSS表示サイズとCanvasバッファサイズが異なっていても正しく変換する
   */
  public static clientToLogical(
    cssX: number,
    cssY: number,
    cssWidth: number,
    cssHeight: number,
    bufferWidth: number,
    bufferHeight: number
  ): { x: number; y: number } {
    const W = PixelArtRenderer.LOGICAL_WIDTH;
    const H = PixelArtRenderer.LOGICAL_HEIGHT;

    // 1. CSSピクセル → Canvasバッファピクセル
    const bufX = cssWidth > 0 ? (cssX * bufferWidth) / cssWidth : 0;
    const bufY = cssHeight > 0 ? (cssY * bufferHeight) / cssHeight : 0;

    // 2. レターボックスを除いた描画領域に対する比率 → 論理座標
    const { destX, destY, destW, destH } = PixelArtRenderer.computeViewport(bufferWidth, bufferHeight);
    const logicalX = ((bufX - destX) / destW) * W;
    const logicalY = ((bufY - destY) / destH) * H;

    return {
      x: Math.max(0, Math.min(W, logicalX)),
      y: Math.max(0, Math.min(H, logicalY)),
    };
  }

  private handlePointerDown(e: PointerEvent): void {
    this.updateLogicalCoords(e);
    this.pendingDown = true;
  }

  private handlePointerMove(e: PointerEvent): void {
    this.updateLogicalCoords(e);
  }

  private handlePointerUp(e: PointerEvent): void {
    this.updateLogicalCoords(e);
    this.pendingUp = true;
  }

  /**
   * フレーム先頭で入力を更新
   * draggableIds を渡すと、押したオブジェクト (前面優先) がその中にあるときだけドラッグを始める
   * 省略時はどのオブジェクトもドラッグできる
   */
  public updateFrame(objects: RuntimeGameObject[], draggableIds?: ReadonlySet<string>): InputState {
    this.state.x = this.pendingPointerX;
    this.state.y = this.pendingPointerY;

    this.state.downThisFrame = this.pendingDown;
    this.state.upThisFrame = this.pendingUp;

    if (this.pendingDown) {
      this.state.isDown = true;
      this.pendingDown = false;
    }
    if (this.pendingUp) {
      this.state.isDown = false;
      this.pendingUp = false;
    }

    // ドラッグ開始判定 (MouseDown時、レイヤー上位のオブジェクトを優先キャプチャ)
    if (this.state.downThisFrame && !this.state.draggedObjectId) {
      const topHit = this.findObjectAtPoint(objects, this.state.x, this.state.y);
      // 前面のオブジェクトがドラッグできないなら、後ろのオブジェクトもつかまない
      if (topHit && (!draggableIds || draggableIds.has(topHit.id))) {
        this.state.draggedObjectId = topHit.id;
        this.state.dragOffsetX = topHit.x - this.state.x;
        this.state.dragOffsetY = topHit.y - this.state.y;
        topHit.isDragging = true;
      }
    }

    // ドラッグ終了 (MouseUp時)
    if (this.state.upThisFrame && this.state.draggedObjectId) {
      const dragged = objects.find((o) => o.id === this.state.draggedObjectId);
      if (dragged) {
        dragged.isDragging = false;
      }
      this.state.draggedObjectId = null;
    }

    return this.state;
  }

  /**
   * 進行中のドラッグを強制解除 (PLAYING以外のステートやリスタート時)
   */
  public cancelDrag(objects: RuntimeGameObject[]): void {
    if (this.state.draggedObjectId) {
      const dragged = objects.find((o) => o.id === this.state.draggedObjectId);
      if (dragged) dragged.isDragging = false;
      this.state.draggedObjectId = null;
    }
  }

  /**
   * 現在の入力状態を取得
   */
  public getState(): InputState {
    return this.state;
  }

  /**
   * 指定座標にあるオブジェクトをレイヤー上位優先で検索
   */
  public findObjectAtPoint(
    objects: RuntimeGameObject[],
    x: number,
    y: number
  ): RuntimeGameObject | null {
    // レイヤー降順（前面優先）
    const sorted = [...objects].sort((a, b) => b.layer - a.layer);
    for (const obj of sorted) {
      if (!obj.visible) continue;
      const aabb = InputDispatcher.getObjectAABB(obj);
      if (InputDispatcher.isPointInAABB(x, y, aabb)) {
        return obj;
      }
    }
    return null;
  }

  /**
   * オブジェクトの AABB 取得
   */
  public static getObjectAABB(obj: RuntimeGameObject): AABB {
    return {
      x: obj.x - obj.width / 2 + obj.collider.offsetX,
      y: obj.y - obj.height / 2 + obj.collider.offsetY,
      width: obj.collider.width,
      height: obj.collider.height,
    };
  }

  /**
   * 点と AABB の内外判定
   */
  public static isPointInAABB(px: number, py: number, box: AABB): boolean {
    return (
      px >= box.x &&
      px <= box.x + box.width &&
      py >= box.y &&
      py <= box.y + box.height
    );
  }

  /**
   * 2つの AABB の交差（衝突）判定
   */
  public static checkCollision(boxA: AABB, boxB: AABB): boolean {
    return (
      boxA.x < boxB.x + boxB.width &&
      boxA.x + boxA.width > boxB.x &&
      boxA.y < boxB.y + boxB.height &&
      boxA.y + boxA.height > boxB.y
    );
  }
}
