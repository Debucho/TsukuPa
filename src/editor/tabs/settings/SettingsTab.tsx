import React, { useId } from "react";
import type { TimeUpRule } from "../../../schemas/rules.js";
import { useEditorStore } from "../../store/hooks.js";
import {
  ColorField,
  FieldErrors,
  FieldGroup,
  FieldHint,
  NumberField,
  SelectField,
  TextField,
  useFieldIssues,
} from "../../fields/Fields.js";
import { AUTHOR_NOTICE, SHARE_NOTICE } from "../../fields/notices.js";

const TIME_UP_OPTIONS: { type: TimeUpRule["type"]; label: string; description: string }[] = [
  { type: "TIMEOUT_CLEAR", label: "耐えたらクリア", description: "時間切れまでミスしなければクリア（よけるゲームなど）" },
  { type: "TIMEOUT_FAIL", label: "時間切れはミス", description: "時間内にクリアの動作が起きなければミス" },
  { type: "COUNTER_CHECK", label: "カウンタで判定", description: "時間切れのときのカウンタの値でクリアかミスを決める" },
];

const COMPARISON_OPTIONS = [
  { value: ">=", label: "以上ならクリア" },
  { value: "==", label: "ちょうどならクリア" },
  { value: "<=", label: "以下ならクリア" },
];

const NONE = "";

/**
 * 基本設定タブ: タイトル・制限時間・背景色・指示文・勝敗ルール
 */
export const SettingsTab: React.FC = () => {
  const metadata = useEditorStore((s) => s.game.metadata);
  const rules = useEditorStore((s) => s.game.rules);
  const counters = useEditorStore((s) => s.game.counters);
  const soundEffects = useEditorStore((s) => s.game.assets.soundEffects);
  const updateMetadata = useEditorStore((s) => s.updateMetadata);
  const updateRules = useEditorStore((s) => s.updateRules);
  const edit = useEditorStore((s) => s.edit);
  const endCoalesce = useEditorStore((s) => s.endCoalesce);

  const timeLimitId = useId();
  const timeUpName = useId();
  const timeLimitIssues = useFieldIssues(["metadata", "timeLimitSeconds"]);

  const setTimeUpType = (type: TimeUpRule["type"]) => {
    if (type === rules.timeUpRule.type) return;
    const next: TimeUpRule =
      type === "COUNTER_CHECK"
        ? { type, counterId: counters[0]?.id ?? "", comparison: ">=", threshold: 10 }
        : { type };
    updateRules({ timeUpRule: next });
  };

  const setSound = (field: "clearSoundId" | "failSoundId", value: string) =>
    edit((draft) => {
      if (value === NONE) delete draft.rules[field];
      else draft.rules[field] = value;
    });

  const soundOptions = [
    { value: NONE, label: "なし" },
    ...soundEffects.map((se) => ({ value: se.id, label: se.name })),
  ];

  const timeUp = rules.timeUpRule;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-black text-white">基本設定</h2>

      <FieldGroup title="ゲーム情報" footer={<FieldHint>{SHARE_NOTICE}</FieldHint>}>
        <TextField
          label="タイトル"
          value={metadata.title}
          path={["metadata", "title"]}
          maxLength={30}
          onChange={(v, key) => updateMetadata({ title: v }, { coalesceKey: key })}
          onBlur={endCoalesce}
        />
        <TextField
          label="作者"
          value={metadata.author}
          path={["metadata", "author"]}
          maxLength={30}
          hint={AUTHOR_NOTICE}
          onChange={(v, key) => updateMetadata({ author: v }, { coalesceKey: key })}
          onBlur={endCoalesce}
        />
        <TextField
          label="説明"
          value={metadata.description}
          path={["metadata", "description"]}
          maxLength={100}
          multiline
          placeholder="どんなゲームか、ひとことで"
          onChange={(v, key) => updateMetadata({ description: v }, { coalesceKey: key })}
          onBlur={endCoalesce}
        />
      </FieldGroup>

      <FieldGroup title="プレイ設定">
        <div className="flex flex-col">
          <div className="mb-1 flex items-baseline justify-between">
            <label htmlFor={timeLimitId} className="text-xs font-bold text-slate-300">
              制限時間
            </label>
            <span className="text-sm font-black tabular-nums text-white">{metadata.timeLimitSeconds}秒</span>
          </div>
          <input
            id={timeLimitId}
            type="range"
            min={1}
            max={15}
            step={1}
            value={metadata.timeLimitSeconds}
            onChange={(e) =>
              updateMetadata({ timeLimitSeconds: Number(e.target.value) }, { coalesceKey: "field:metadata.timeLimitSeconds" })
            }
            onPointerUp={endCoalesce}
            onBlur={endCoalesce}
            className="w-full accent-blue-500"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>1秒</span>
            <span>15秒</span>
          </div>
          <FieldErrors issues={timeLimitIssues} />
        </div>
        <ColorField
          label="背景色"
          value={metadata.backgroundColor}
          path={["metadata", "backgroundColor"]}
          onChange={(v, key) => updateMetadata({ backgroundColor: v }, { coalesceKey: key })}
          onBlur={endCoalesce}
        />
      </FieldGroup>

      <FieldGroup title="開始時の指示" footer={<FieldHint>{SHARE_NOTICE}</FieldHint>}>
        <TextField
          label="指示文"
          value={rules.instruction}
          path={["rules", "instruction"]}
          maxLength={20}
          showRemaining
          placeholder="例：よけろ！"
          onChange={(v, key) => updateRules({ instruction: v }, { coalesceKey: key })}
          onBlur={endCoalesce}
        />
      </FieldGroup>

      <FieldGroup title="勝敗ルール">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-bold text-slate-300">時間切れの扱い</legend>
          {TIME_UP_OPTIONS.map((o) => (
            <label
              key={o.type}
              className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                timeUp.type === o.type ? "border-blue-500 bg-blue-600/15" : "border-slate-700 hover:border-slate-500"
              }`}
            >
              <input
                type="radio"
                name={timeUpName}
                checked={timeUp.type === o.type}
                onChange={() => setTimeUpType(o.type)}
                className="mt-0.5 accent-blue-500"
              />
              <span>
                <span className="font-bold text-white">{o.label}</span>
                <span className="block text-xs text-slate-400">{o.description}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {timeUp.type === "COUNTER_CHECK" && (
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 p-3 sm:grid-cols-3">
            <SelectField
              label="カウンタ"
              value={timeUp.counterId}
              path={["rules", "timeUpRule", "counterId"]}
              options={[
                ...(counters.some((c) => c.id === timeUp.counterId)
                  ? []
                  : [{ value: timeUp.counterId, label: counters.length === 0 ? "（カウンタがありません）" : "選んでください" }]),
                ...counters.map((c) => ({ value: c.id, label: c.label })),
              ]}
              onChange={(v) => updateRules({ timeUpRule: { ...timeUp, counterId: v } })}
            />
            <SelectField
              label="比べ方"
              value={timeUp.comparison}
              path={["rules", "timeUpRule", "comparison"]}
              options={COMPARISON_OPTIONS}
              onChange={(v) => updateRules({ timeUpRule: { ...timeUp, comparison: v as typeof timeUp.comparison } })}
            />
            <NumberField
              label="目標値"
              value={timeUp.threshold}
              path={["rules", "timeUpRule", "threshold"]}
              onChange={(v, key) => updateRules({ timeUpRule: { ...timeUp, threshold: v } }, { coalesceKey: key })}
              onBlur={endCoalesce}
            />
            {counters.length === 0 && (
              <p className="text-xs text-amber-300 sm:col-span-3">
                カウンタは「オブジェクト」タブの「カウンタ」で追加できます。
              </p>
            )}
          </div>
        )}
      </FieldGroup>

      <FieldGroup title="効果音">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="クリア時"
            value={rules.clearSoundId ?? NONE}
            path={["rules", "clearSoundId"]}
            options={withMissing(soundOptions, rules.clearSoundId)}
            onChange={(v) => setSound("clearSoundId", v)}
          />
          <SelectField
            label="ミス時"
            value={rules.failSoundId ?? NONE}
            path={["rules", "failSoundId"]}
            options={withMissing(soundOptions, rules.failSoundId)}
            onChange={(v) => setSound("failSoundId", v)}
          />
        </div>
        {soundEffects.length === 0 && (
          <p className="text-xs text-slate-400">効果音は「サウンド」タブで作れるようになる予定です。</p>
        )}
      </FieldGroup>
    </div>
  );
};

/** 選択中の値が一覧にない (参照切れ) ときも、その値を選択肢に残してエラーが見えるようにする */
function withMissing(options: { value: string; label: string }[], value: string | undefined) {
  if (value === undefined || options.some((o) => o.value === value)) return options;
  return [...options, { value, label: `（見つかりません：${value}）` }];
}
