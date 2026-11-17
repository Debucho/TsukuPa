import React, { createContext, useContext } from "react";
import type { GameDefinition } from "../../../schemas/game.js";
import type { EditorStore } from "../../store/store.js";
import { CreatableSelectField } from "../../fields/CreatableSelectField.js";
import { createCounterFor, createObjectFor, MAX_COUNTERS, MAX_OBJECTS } from "../objects/objectActions.js";
import { counterOptions, objectOptions } from "./options.js";

/** ロジックタブから、オブジェクトタブでそのオブジェクトを開く (EditorApp が渡す) */
export const EditObjectContext = createContext<((id: string) => void) | null>(null);

interface PickerProps {
  store: EditorStore;
  game: GameDefinition;
  label: string;
  value: string;
  path: (string | number)[];
  /** coalesceKey は、作ったときだけ渡る (作るのと同じ取り消し単位にする) */
  onChange: (value: string, coalesceKey?: string) => void;
}

/**
 * オブジェクトを選ぶ欄。最後の選択肢で、その場で新しいオブジェクトを作って入れられる (改善案#003)
 */
export const ObjectSelectField: React.FC<PickerProps & { extra?: { value: string; label: string }[] }> = ({
  store,
  game,
  label,
  value,
  path,
  extra = [],
  onChange,
}) => {
  const editObject = useContext(EditObjectContext);
  return (
    <CreatableSelectField
      label={label}
      value={value}
      path={path}
      options={objectOptions(game, value, extra)}
      createLabel={game.objects.length < MAX_OBJECTS ? "＋ 新しいオブジェクトを作る" : null}
      create={(assign) => createObjectFor(store, assign)}
      onChange={onChange}
      createdNote={(id) => {
        const created = game.objects.find((o) => o.id === id);
        if (!created) return null;
        return (
          <>
            <span>「{created.name}」を作りました。位置や見た目はオブジェクトタブで変えられます。</span>
            {editObject && (
              <button onClick={() => editObject(created.id)} className="font-bold text-sky-300 underline hover:text-sky-200">
                オブジェクトタブで開く
              </button>
            )}
          </>
        );
      }}
    />
  );
};

/**
 * カウンタを選ぶ欄。最後の選択肢で、その場で新しいカウンタを作って入れられる (2026-11-17)
 */
export const CounterSelectField: React.FC<PickerProps> = ({ store, game, label, value, path, onChange }) => (
  <CreatableSelectField
    label={label}
    value={value}
    path={path}
    options={counterOptions(game, value)}
    createLabel={game.counters.length < MAX_COUNTERS ? "＋ 新しいカウンタを作る" : null}
    create={(assign) => createCounterFor(store, assign)}
    onChange={onChange}
    createdNote={(id) => {
      const created = game.counters.find((c) => c.id === id);
      if (!created) return null;
      return <span>「{created.label}」を作りました。名前や初期値は、ロジックタブの「カウンタ」の欄で変えられます。</span>;
    }}
  />
);
