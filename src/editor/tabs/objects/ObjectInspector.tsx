import React from "react";
import type { GameObject } from "../../../schemas/object.js";
import type { Sprite } from "../../../schemas/sprite.js";
import { useEditorStore } from "../../store/hooks.js";
import { CheckField, FieldErrors, NumberField, TextField, useFieldIssues } from "../../fields/Fields.js";

interface ObjectInspectorProps {
  object: GameObject;
  index: number;
  sprites: Sprite[];
  spriteImages: Map<string, string>;
  linkCollider: boolean;
  onLinkColliderChange: (value: boolean) => void;
  /** ドット絵タブに移って、このスプライトを編集する */
  onEditSprite: (spriteId: string) => void;
}

/**
 * 選択中のオブジェクトの設定
 */
export const ObjectInspector: React.FC<ObjectInspectorProps> = ({
  object,
  index,
  sprites,
  spriteImages,
  linkCollider,
  onLinkColliderChange,
  onEditSprite,
}) => {
  const updateItem = useEditorStore((s) => s.updateItem);
  const endCoalesce = useEditorStore((s) => s.endCoalesce);
  const base = ["objects", index] as const;
  const spriteIssues = useFieldIssues([...base, "spriteId"]);

  const set = (patch: Partial<GameObject>, coalesceKey?: string) =>
    updateItem("objects", object.id, patch, coalesceKey ? { coalesceKey } : undefined);
  const setCollider = (patch: Partial<GameObject["collider"]>, coalesceKey: string) =>
    set({ collider: { ...object.collider, ...patch } }, coalesceKey);

  const num = (
    label: string,
    field: "x" | "y" | "width" | "height" | "layer" | "localCounter",
    opts: { min?: number; max?: number } = {}
  ) => (
    <NumberField
      label={label}
      value={object[field]}
      path={[...base, field]}
      min={opts.min}
      max={opts.max}
      onChange={(v, key) => set({ [field]: v }, key)}
      onBlur={endCoalesce}
    />
  );

  const colliderNum = (label: string, field: "offsetX" | "offsetY" | "width" | "height") => (
    <NumberField
      label={label}
      value={object.collider[field]}
      path={[...base, "collider", field]}
      onChange={(v, key) => setCollider({ [field]: v }, key)}
      onBlur={endCoalesce}
    />
  );

  const spriteKnown = sprites.some((s) => s.id === object.spriteId);

  return (
    <section aria-labelledby="inspector-title" className="flex min-w-0 flex-col gap-3">
      <h3 id="inspector-title" className="text-sm font-extrabold text-white">
        選択中の設定
      </h3>

      <TextField
        label="名前"
        value={object.name}
        path={[...base, "name"]}
        maxLength={30}
        onChange={(v, key) => set({ name: v }, key)}
        onBlur={endCoalesce}
      />

      <div className="grid grid-cols-2 gap-3">
        {num("X", "x", { min: 0, max: 480 })}
        {num("Y", "y", { min: 0, max: 270 })}
        {num("幅", "width", { min: 1, max: 480 })}
        {num("高さ", "height", { min: 1, max: 270 })}
      </div>

      <CheckField label="最初から表示する" checked={object.visible} onChange={(v) => set({ visible: v })} />
      <CheckField
        label="アニメーションを最初は止めておく"
        checked={object.startAnimationStopped === true}
        // 止めないときは項目ごと省く (以前のデータと同じ形にして、共有URLを短く保つ)
        onChange={(v) => set({ startAnimationStopped: v ? true : undefined })}
        hint="1コマ目で止まります。ロジックの「アニメーションを再生する」で動き出します。"
      />

      <div className="flex flex-col">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span id={`sprite-label-${object.id}`} className="text-xs font-bold text-slate-300">
            スプライト
          </span>
          {spriteKnown && (
            <button
              onClick={() => onEditSprite(object.spriteId)}
              className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
            >
              このスプライトを編集
            </button>
          )}
        </div>
        <div role="radiogroup" aria-labelledby={`sprite-label-${object.id}`} className="flex flex-wrap gap-1.5">
          {sprites.map((sprite) => {
            const checked = sprite.id === object.spriteId;
            const image = spriteImages.get(sprite.id);
            return (
              <button
                key={sprite.id}
                role="radio"
                aria-checked={checked}
                aria-label={sprite.name}
                title={sprite.name}
                onClick={() => set({ spriteId: sprite.id })}
                className={`flex h-12 w-12 items-center justify-center rounded-md border bg-slate-950 p-1 ${
                  checked ? "border-blue-500 ring-2 ring-blue-500" : "border-slate-700 hover:border-slate-500"
                }`}
              >
                {image ? (
                  <img src={image} alt="" className="h-full w-full [image-rendering:pixelated]" />
                ) : (
                  <span className="text-[10px] text-slate-500">?</span>
                )}
              </button>
            );
          })}
        </div>
        {sprites.length === 0 && <p className="text-xs text-slate-400">スプライトがありません。</p>}
        {!spriteKnown && object.spriteId !== "" && (
          <p className="mt-1 text-xs text-slate-400">いまの設定：{object.spriteId}</p>
        )}
        <FieldErrors issues={spriteIssues} />
      </div>

      {num("表示順（0〜100。大きいほど手前）", "layer", { min: 0, max: 100 })}

      <details className="rounded-lg border border-slate-800 p-3">
        <summary className="cursor-pointer text-sm font-bold text-slate-200">詳しい設定</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs font-bold text-slate-300">当たり判定</p>
          <div className="grid grid-cols-2 gap-3">
            {colliderNum("ずれ（X）", "offsetX")}
            {colliderNum("ずれ（Y）", "offsetY")}
            {colliderNum("幅", "width")}
            {colliderNum("高さ", "height")}
          </div>
          <CheckField
            label="当たり判定を連動"
            checked={linkCollider}
            onChange={onLinkColliderChange}
            hint="ステージで拡大縮小したとき、当たり判定も同じ割合で変えます。"
          />
          {num("個別カウンタの初期値", "localCounter")}
        </div>
      </details>
    </section>
  );
};
