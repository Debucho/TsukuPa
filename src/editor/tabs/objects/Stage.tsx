import React, { useRef } from "react";
import type { GameObject } from "../../../schemas/object.js";
import type { EditorStore } from "../../store/store.js";
import { isHexColor } from "../../pixel/palette.js";
import {
  clientDeltaToStage,
  dragPosition,
  nudgePosition,
  resizeFromCorner,
  scaleCollider,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  type Box,
  type Corner,
  type StageRect,
} from "../../stage/geometry.js";

interface StageProps {
  store: EditorStore;
  objects: GameObject[];
  backgroundColor: string;
  spriteImages: Map<string, string>;
  selectedId: string | null;
  /** 拡大縮小で当たり判定も一緒に変えるか */
  linkCollider: boolean;
  onRequestDelete: (id: string) => void;
}

type DragState =
  | { kind: "move"; id: string; pointerId: number; startX: number; startY: number; rect: StageRect; start: { x: number; y: number }; moved: boolean }
  | {
      kind: "resize";
      id: string;
      pointerId: number;
      startX: number;
      startY: number;
      rect: StageRect;
      corner: Corner;
      start: Box;
      collider: GameObject["collider"];
    };

const pct = (value: number, total: number) => `${(value / total) * 100}%`;

/** ステージ座標の四角 → CSS の位置指定 (ステージに対する割合) */
function boxStyle(left: number, top: number, width: number, height: number): React.CSSProperties {
  return {
    left: pct(left, STAGE_WIDTH),
    top: pct(top, STAGE_HEIGHT),
    width: pct(width, STAGE_WIDTH),
    height: pct(height, STAGE_HEIGHT),
  };
}

const CORNERS: { corner: Corner; className: string; label: string }[] = [
  { corner: "nw", className: "-left-1.5 -top-1.5 cursor-nwse-resize", label: "左上" },
  { corner: "ne", className: "-right-1.5 -top-1.5 cursor-nesw-resize", label: "右上" },
  { corner: "sw", className: "-bottom-1.5 -left-1.5 cursor-nesw-resize", label: "左下" },
  { corner: "se", className: "-bottom-1.5 -right-1.5 cursor-nwse-resize", label: "右下" },
];

/**
 * ステージ: ゲーム開始時点の見た目を静止画で表示し、ドラッグで移動、角をつまんで拡大縮小する
 */
export const Stage: React.FC<StageProps> = ({
  store,
  objects,
  backgroundColor,
  spriteImages,
  selectedId,
  linkCollider,
  onRequestDelete,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  // 表示順 (layer) の小さいものから描く。同じ表示順なら一覧の順 (実行エンジンと同じ)
  const ordered = objects
    .map((obj, index) => ({ obj, index }))
    .sort((a, b) => a.obj.layer - b.obj.layer || a.index - b.index)
    .map((e) => e.obj);
  const selected = objects.find((o) => o.id === selectedId) ?? null;

  const stageRect = (): StageRect | null => {
    const r = stageRef.current?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  };

  const select = (id: string | null) => store.getState().select(id ? { collection: "objects", id } : null);

  const beginMove = (e: React.PointerEvent, obj: GameObject) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select(obj.id);
    const rect = stageRect();
    if (!rect) return;
    stageRef.current?.focus();
    stageRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "move",
      id: obj.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      start: { x: obj.x, y: obj.y },
      moved: false,
    };
  };

  const beginResize = (e: React.PointerEvent, obj: GameObject, corner: Corner) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const rect = stageRect();
    if (!rect) return;
    stageRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "resize",
      id: obj.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      corner,
      start: { x: obj.x, y: obj.y, width: obj.width, height: obj.height },
      collider: obj.collider,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const delta = clientDeltaToStage(e.clientX - drag.startX, e.clientY - drag.startY, drag.rect);
    const { updateItem } = store.getState();

    if (drag.kind === "move") {
      const pos = dragPosition(drag.start, delta, e.shiftKey);
      if (!drag.moved && pos.x === drag.start.x && pos.y === drag.start.y) return;
      drag.moved = true;
      updateItem("objects", drag.id, pos, { coalesceKey: `drag:${drag.id}` });
    } else {
      const box = resizeFromCorner(drag.start, drag.corner, delta, e.shiftKey);
      const patch: Partial<GameObject> = { ...box };
      if (linkCollider) {
        patch.collider = { ...drag.collider, ...scaleCollider(drag.collider, drag.start, box) };
      }
      updateItem("objects", drag.id, patch, { coalesceKey: `resize:${drag.id}` });
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (stageRef.current?.hasPointerCapture(e.pointerId)) stageRef.current.releasePointerCapture(e.pointerId);
    store.getState().endCoalesce();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selected) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onRequestDelete(selected.id);
      return;
    }
    const pos = nudgePosition(selected, e.key, e.shiftKey);
    if (!pos) return;
    e.preventDefault();
    store.getState().updateItem("objects", selected.id, pos);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div
        ref={stageRef}
        role="application"
        aria-label="ステージ。オブジェクトをドラッグで移動、角をつまんで拡大縮小。矢印キーで1px、Shift+矢印で8px動かし、Deleteで削除"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button === 0 && e.target === e.currentTarget) select(null);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className="relative aspect-[16/9] w-full touch-none select-none overflow-hidden rounded-lg ring-1 ring-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        // 正しくない背景色は CSS に渡さず、無地の暗い色にする
        style={{ backgroundColor: isHexColor(backgroundColor, false) ? backgroundColor : "#1e293b" }}
      >
        {ordered.map((obj) => {
          const image = spriteImages.get(obj.spriteId);
          return (
            <div
              key={obj.id}
              title={obj.name}
              onPointerDown={(e) => beginMove(e, obj)}
              className={`absolute cursor-move ${obj.visible ? "" : "opacity-35"}`}
              style={boxStyle(obj.x - obj.width / 2, obj.y - obj.height / 2, obj.width, obj.height)}
            >
              {image ? (
                <img src={image} alt="" draggable={false} className="pointer-events-none h-full w-full [image-rendering:pixelated]" />
              ) : (
                <div className="h-full w-full bg-rose-500/70" />
              )}
            </div>
          );
        })}

        {selected && (
          <>
            {/* 当たり判定 (点線) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute border border-dashed border-pink-400"
              style={boxStyle(
                selected.x - selected.width / 2 + selected.collider.offsetX,
                selected.y - selected.height / 2 + selected.collider.offsetY,
                selected.collider.width,
                selected.collider.height
              )}
            />
            {/* 選択枠と拡大縮小のつまみ */}
            <div
              className="pointer-events-none absolute outline outline-2 outline-sky-400"
              style={boxStyle(selected.x - selected.width / 2, selected.y - selected.height / 2, selected.width, selected.height)}
            >
              {CORNERS.map((c) => (
                <div
                  key={c.corner}
                  role="presentation"
                  title={`${c.label}をつまんで拡大縮小`}
                  onPointerDown={(e) => beginResize(e, selected, c.corner)}
                  className={`pointer-events-auto absolute h-3 w-3 rounded-sm border border-white bg-sky-500 ${c.className}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <p className="text-[11px] text-slate-500">
        Shiftを押しながらドラッグすると8pxのマス目に合わせます。点線は当たり判定です。
      </p>
    </div>
  );
};
