import React from "react";
import type { Sprite } from "../../../schemas/sprite.js";
import type { EditorStore } from "../../store/store.js";
import { ColorField, toColorInputValue } from "../../fields/Fields.js";
import { isHexColor, normalizePalette, TRANSPARENT_COLOR } from "../../pixel/palette.js";
import { editSprite } from "./spriteActions.js";

interface PaletteBarProps {
  store: EditorStore;
  sprite: Sprite;
  spriteIndex: number;
  color: number;
  onSelect: (color: number) => void;
}

/** 正しくない色の見本 (斜めの縞。入力された文字はそのまま CSS に渡さない) */
const INVALID_COLOR_STYLE: React.CSSProperties = {
  backgroundColor: "#1e293b",
  backgroundImage: "repeating-linear-gradient(45deg,#f43f5e 0 3px,transparent 3px 8px)",
};

/**
 * パレット (16色)。押した色を選び、選んだ色を変えられる。色0は透明で固定
 */
export const PaletteBar: React.FC<PaletteBarProps> = ({ store, sprite, spriteIndex, color, onSelect }) => {
  const palette = normalizePalette(sprite.palette);
  const selected = palette[color] ?? TRANSPARENT_COLOR;

  return (
    <section aria-labelledby="palette-title" className="flex flex-col gap-2">
      <h4 id="palette-title" className="text-xs font-bold text-slate-300">
        パレット
      </h4>
      <div role="radiogroup" aria-labelledby="palette-title" className="grid grid-cols-8 gap-1 sm:max-w-md">
        {palette.map((hex, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={i === color}
            aria-label={i === 0 ? "色0（透明）" : isHexColor(hex, true) ? `色${i}（${hex}）` : `色${i}（正しくない色）`}
            title={i === 0 ? "透明（消しゴムと同じ）" : hex}
            onClick={() => onSelect(i)}
            className={`aspect-square rounded-md border ${i === color ? "border-white ring-2 ring-blue-500" : "border-slate-700"}`}
            style={
              i === 0
                ? {
                    backgroundImage:
                      "linear-gradient(45deg,#475569 25%,transparent 25%,transparent 75%,#475569 75%),linear-gradient(45deg,#475569 25%,transparent 25%,transparent 75%,#475569 75%)",
                    backgroundSize: "8px 8px",
                    backgroundPosition: "0 0,4px 4px",
                    backgroundColor: "#1e293b",
                  }
                : isHexColor(hex, true)
                  ? { backgroundColor: hex }
                  : INVALID_COLOR_STYLE
            }
          />
        ))}
      </div>
      {color === 0 ? (
        <p className="text-[11px] text-slate-400">色0は透明で固定です。塗ると消しゴムと同じになります。</p>
      ) : (
        <div className="sm:max-w-xs">
          <ColorField
            label={`色${color}`}
            value={selected}
            path={["assets", "sprites", spriteIndex, "palette", color]}
            onChange={(v, key) =>
              editSprite(
                store,
                sprite.id,
                (s) => {
                  // 手入力の形式はスキーマが検査する (間違っていれば欄の下にエラーが出る)
                  s.palette[color] = v;
                },
                { coalesceKey: key }
              )
            }
            onBlur={() => store.getState().endCoalesce()}
          />
          {selected.length === 5 || selected.length === 9 ? (
            <p className="mt-1 text-[11px] text-slate-400">半透明の色です（色を選ぶ欄では {toColorInputValue(selected)} として表示）。</p>
          ) : null}
        </div>
      )}
    </section>
  );
};
