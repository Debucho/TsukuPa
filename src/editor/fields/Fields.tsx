import React, { useEffect, useId, useState } from "react";
import { Info } from "lucide-react";
import { useEditorStore } from "../store/hooks.js";
import { issuesAt, type ValidationIssue } from "../store/validation.js";
import { issueMessage } from "../i18n/issueMessages.js";

type Path = (string | number)[];

/** 欄の見た目 (共通) */
export const inputClass =
  "w-full rounded-lg border bg-slate-950 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50";

function borderFor(hasError: boolean): string {
  return hasError ? "border-rose-500" : "border-slate-700";
}

/**
 * 指定した項目のエラー (日本語) を取り出す
 * exact が true なら、配下の項目のエラーは含めない
 */
export function useFieldIssues(path: Path, exact = true): ValidationIssue[] {
  const issues = useEditorStore((s) => s.issues);
  return issuesAt(issues, path).filter((i) => !exact || i.path.length === path.length);
}

/** 欄のすぐ下に出す赤字のエラー */
export const FieldErrors: React.FC<{ issues: ValidationIssue[]; id?: string }> = ({ issues, id }) => {
  if (issues.length === 0) return null;
  return (
    <ul id={id} className="mt-1 flex flex-col gap-0.5" role="alert">
      {issues.map((issue, i) => (
        <li key={i} className="text-xs font-bold text-rose-400">
          {issueMessage(issue)}
        </li>
      ))}
    </ul>
  );
};

/** 入力の邪魔をしない小さな補助文 (注意書きなど。エラーの赤字とは見た目を分ける) */
export const FieldHint: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
  <p id={id} className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-slate-400">
    <Info className="mt-px h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

interface FieldShellProps {
  label: string;
  htmlFor: string;
  issues: ValidationIssue[];
  hint?: React.ReactNode;
  hintId?: string;
  errorId?: string;
  /** ラベルの右に出す補足 (残り文字数など) */
  aside?: React.ReactNode;
  children: React.ReactNode;
}

/** ラベル・入力欄・補助文・エラーをまとめる枠 */
export const FieldShell: React.FC<FieldShellProps> = ({
  label,
  htmlFor,
  issues,
  hint,
  hintId,
  errorId,
  aside,
  children,
}) => (
  <div className="flex min-w-0 flex-col">
    <div className="mb-1 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-xs font-bold text-slate-300">
        {label}
      </label>
      {aside}
    </div>
    {children}
    {hint && <FieldHint id={hintId}>{hint}</FieldHint>}
    <FieldErrors issues={issues} id={errorId} />
  </div>
);

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  const list = ids.filter(Boolean).join(" ");
  return list || undefined;
}

interface TextFieldProps {
  label: string;
  value: string;
  /** エラーを探すパス (例: ["metadata", "title"]) */
  path: Path;
  onChange: (value: string, coalesceKey: string) => void;
  onBlur: () => void;
  maxLength?: number;
  /** 残り文字数を表示する */
  showRemaining?: boolean;
  multiline?: boolean;
  hint?: React.ReactNode;
  placeholder?: string;
}

/**
 * 文字欄。1文字ごとにデータへ反映し、欄を離れるまでを取り消し1回分にまとめる
 * maxLength は表示用で、入力自体は止めない (超えたらエラーを出す)
 */
export const TextField: React.FC<TextFieldProps> = ({
  label,
  value,
  path,
  onChange,
  onBlur,
  maxLength,
  showRemaining = false,
  multiline = false,
  hint,
  placeholder,
}) => {
  const id = useId();
  const issues = useFieldIssues(path);
  const coalesceKey = `field:${path.join(".")}`;
  const length = [...value].length;
  const remaining = maxLength !== undefined ? maxLength - length : undefined;

  const aside =
    maxLength !== undefined ? (
      <span className={`text-[11px] tabular-nums ${remaining !== undefined && remaining < 0 ? "font-bold text-rose-400" : "text-slate-500"}`}>
        {showRemaining ? `残り${remaining}文字` : `${length}/${maxLength}`}
      </span>
    ) : undefined;

  const common = {
    id,
    value,
    placeholder,
    onBlur,
    "aria-invalid": issues.length > 0,
    "aria-describedby": describedBy(hint !== undefined && `${id}-hint`, issues.length > 0 && `${id}-err`),
    className: `${inputClass} ${borderFor(issues.length > 0)}`,
  };

  return (
    <FieldShell
      label={label}
      htmlFor={id}
      issues={issues}
      hint={hint}
      hintId={`${id}-hint`}
      errorId={`${id}-err`}
      aside={aside}
    >
      {multiline ? (
        <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value, coalesceKey)} />
      ) : (
        <input {...common} type="text" onChange={(e) => onChange(e.target.value, coalesceKey)} />
      )}
    </FieldShell>
  );
};

/**
 * 数値欄の入力文字 → 数値。入力途中 (空欄・「-」だけ・数値でない) なら null
 */
export function parseNumberInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

interface NumberFieldProps {
  label: string;
  value: number;
  path: Path;
  onChange: (value: number, coalesceKey: string) => void;
  onBlur: () => void;
  min?: number;
  max?: number;
  step?: number;
  /** 表が狭いときなど、ラベルを画面に出さない */
  hideLabel?: boolean;
  /** 配下の項目のエラーも出す */
  includeNested?: boolean;
}

/**
 * 数値欄。入力途中の間は反映しない。範囲外の値も丸めずに反映してエラーを出す
 */
export const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  path,
  onChange,
  onBlur,
  min,
  max,
  step = 1,
  hideLabel = false,
  includeNested = false,
}) => {
  const id = useId();
  const issues = useFieldIssues(path, !includeNested);
  const [text, setText] = useState(String(value));

  // 取り消しなどで外から値が変わったら表示を合わせる (入力途中の表示は崩さない)
  useEffect(() => {
    setText((current) => (parseNumberInput(current) === value ? current : String(value)));
  }, [value]);

  const input = (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      value={text}
      min={min}
      max={max}
      step={step}
      aria-label={hideLabel ? label : undefined}
      aria-invalid={issues.length > 0}
      aria-describedby={issues.length > 0 ? `${id}-err` : undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNumberInput(e.target.value);
        if (n !== null) onChange(n, `field:${path.join(".")}`);
      }}
      onBlur={() => {
        if (parseNumberInput(text) === null) setText(String(value));
        onBlur();
      }}
      className={`${inputClass} ${borderFor(issues.length > 0)} tabular-nums`}
    />
  );

  if (hideLabel) {
    return (
      <div className="min-w-0">
        {input}
        <FieldErrors issues={issues} id={`${id}-err`} />
      </div>
    );
  }
  return (
    <FieldShell label={label} htmlFor={id} issues={issues} errorId={`${id}-err`}>
      {input}
    </FieldShell>
  );
};

interface SelectFieldProps {
  label: string;
  value: string;
  path: Path;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hideLabel?: boolean;
}

/** 選択欄 (1回の選択が取り消し1回分) */
export const SelectField: React.FC<SelectFieldProps> = ({ label, value, path, options, onChange, hideLabel = false }) => {
  const id = useId();
  const issues = useFieldIssues(path);
  const select = (
    <select
      id={id}
      value={value}
      aria-label={hideLabel ? label : undefined}
      aria-invalid={issues.length > 0}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass} ${borderFor(issues.length > 0)}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  if (hideLabel) {
    return (
      <div className="min-w-0">
        {select}
        <FieldErrors issues={issues} />
      </div>
    );
  }
  return (
    <FieldShell label={label} htmlFor={id} issues={issues}>
      {select}
    </FieldShell>
  );
};

interface CheckFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: React.ReactNode;
}

/** チェック欄 */
export const CheckField: React.FC<CheckFieldProps> = ({ label, checked, onChange, hint }) => {
  const id = useId();
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 accent-blue-500"
        />
        {label}
      </label>
      {hint && <FieldHint>{hint}</FieldHint>}
    </div>
  );
};

/** HEX カラー → 色選択欄に渡せる #RRGGBB (透明度の桁は捨てる。読めなければ黒) */
export function toColorInputValue(hex: string): string {
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(hex)) return hex.slice(0, 7).toLowerCase();
  if (/^#[0-9a-fA-F]{3}[0-9a-fA-F]?$/.test(hex)) {
    return `#${hex.slice(1, 4).split("").map((c) => c + c).join("")}`.toLowerCase();
  }
  return "#000000";
}

interface ColorFieldProps {
  label: string;
  value: string;
  path: Path;
  onChange: (value: string, coalesceKey: string) => void;
  onBlur: () => void;
}

/** 色欄 (色を選ぶ欄と HEX の入力欄) */
export const ColorField: React.FC<ColorFieldProps> = ({ label, value, path, onChange, onBlur }) => {
  const id = useId();
  const issues = useFieldIssues(path);
  const coalesceKey = `field:${path.join(".")}`;
  return (
    <FieldShell label={label} htmlFor={id} issues={issues} errorId={`${id}-err`}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={toColorInputValue(value)}
          aria-label={`${label}を選ぶ`}
          onChange={(e) => onChange(e.target.value, coalesceKey)}
          onBlur={onBlur}
          className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-700 bg-slate-950 p-0.5"
        />
        <input
          id={id}
          type="text"
          value={value}
          spellCheck={false}
          aria-invalid={issues.length > 0}
          aria-describedby={issues.length > 0 ? `${id}-err` : undefined}
          onChange={(e) => onChange(e.target.value, coalesceKey)}
          onBlur={onBlur}
          className={`${inputClass} ${borderFor(issues.length > 0)} font-mono`}
        />
      </div>
    </FieldShell>
  );
};

/** 入力欄のまとまり (見出し付き) */
export const FieldGroup: React.FC<{ title: string; children: React.ReactNode; footer?: React.ReactNode }> = ({
  title,
  children,
  footer,
}) => (
  <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
    <h3 className="text-sm font-extrabold text-white">{title}</h3>
    {children}
    {footer}
  </section>
);

/**
 * 選択中の値が一覧にないときも、その値を選択肢に残してエラーが見えるようにする
 * 空欄 (未選択) なら「選んでください」、それ以外 (参照切れ) なら「見つかりません」と出す (内部のIDは出さない)
 */
export function withMissing(options: { value: string; label: string }[], value: string | undefined) {
  if (value === undefined || options.some((o) => o.value === value)) return options;
  const label = value === "" ? "選んでください" : "（見つかりません）";
  return [{ value, label }, ...options];
}
