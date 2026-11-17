import React, { useState } from "react";
import { SelectField } from "./Fields.js";

/**
 * 「＋ 新しく作る」の選択肢の値
 * ID に使えない文字 (+) を含めて、オブジェクトやカウンタの ID と重ならないようにする
 */
export const CREATE_NEW_VALUE = "+new";

interface CreatableSelectFieldProps {
  label: string;
  value: string;
  path: (string | number)[];
  options: { value: string; label: string }[];
  /** 最後に足す選択肢の文言 (例:「＋ 新しいオブジェクトを作る」)。null なら足さない (上限に達したときなど) */
  createLabel: string | null;
  /** 作って欄に入れ、作ったものの ID を返す (作れなければ null) */
  create: (assign: (id: string, coalesceKey: string) => void) => string | null;
  /** coalesceKey は、作ったときだけ渡る (作るのと同じ取り消し単位にする) */
  onChange: (value: string, coalesceKey?: string) => void;
  /** 作ったあと、その欄に入っている間だけ下に出す案内 (作ったものが消えていれば null を返す) */
  createdNote: (id: string) => React.ReactNode | null;
}

/**
 * 選択欄。最後の選択肢で、その場で新しいものを作って入れられる (改善案#003)
 */
export const CreatableSelectField: React.FC<CreatableSelectFieldProps> = ({
  label,
  value,
  path,
  options,
  createLabel,
  create,
  onChange,
  createdNote,
}) => {
  const [createdId, setCreatedId] = useState<string | null>(null);
  const all = createLabel ? [...options, { value: CREATE_NEW_VALUE, label: createLabel }] : options;
  const note = createdId !== null && createdId === value ? createdNote(createdId) : null;

  const change = (v: string) => {
    if (v !== CREATE_NEW_VALUE) return onChange(v);
    setCreatedId(create((id, key) => onChange(id, key)));
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <SelectField label={label} value={value} path={path} options={all} onChange={change} />
      {note && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-emerald-300">
          {note}
        </p>
      )}
    </div>
  );
};
