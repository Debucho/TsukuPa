import React, { createContext, useContext, useState } from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import { SelectField } from "../../fields/Fields.js";
import { createObjectFor, MAX_OBJECTS } from "../objects/objectActions.js";
import { objectOptions } from "./options.js";

/**
 * 「＋ 新しいオブジェクトを作る」の選択肢の値
 * ID に使えない文字 (+) を含めて、オブジェクトの ID と重ならないようにする
 */
export const NEW_OBJECT_VALUE = "+new-object";

/** ロジックタブから、オブジェクトタブでそのオブジェクトを開く (EditorApp が渡す) */
export const EditObjectContext = createContext<((id: string) => void) | null>(null);

interface ObjectSelectFieldProps {
  store: EditorStore;
  game: GameDefinition;
  label: string;
  value: string;
  path: (string | number)[];
  /** オブジェクトの前に並べる選択肢 (「マウス」など) */
  extra?: { value: string; label: string }[];
  /** coalesceKey は、オブジェクトを作ったときだけ渡る (作るのと同じ取り消し単位にする) */
  onChange: (value: string, coalesceKey?: string) => void;
}

/**
 * オブジェクトを選ぶ欄。最後の選択肢で、その場で新しいオブジェクトを作って入れられる (改善案#003)
 */
export const ObjectSelectField: React.FC<ObjectSelectFieldProps> = ({ store, game, label, value, path, extra = [], onChange }) => {
  const editObject = useContext(EditObjectContext);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const canCreate = game.objects.length < MAX_OBJECTS;
  const options = [
    ...objectOptions(game, value, extra),
    ...(canCreate ? [{ value: NEW_OBJECT_VALUE, label: "＋ 新しいオブジェクトを作る" }] : []),
  ];
  const created = createdId === value ? game.objects.find((o) => o.id === createdId) : undefined;

  const change = (v: string) => {
    if (v !== NEW_OBJECT_VALUE) return onChange(v);
    const id = createObjectFor(store, (newId, key) => onChange(newId, key));
    setCreatedId(id);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <SelectField label={label} value={value} path={path} options={options} onChange={change} />
      {created && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-emerald-300">
          <span>「{created.name}」を作りました。位置や見た目はオブジェクトタブで変えられます。</span>
          {editObject && (
            <button onClick={() => editObject(created.id)} className="font-bold text-sky-300 underline hover:text-sky-200">
              オブジェクトタブで開く
            </button>
          )}
        </p>
      )}
    </div>
  );
};
