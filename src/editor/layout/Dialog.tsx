import React, { createContext, useContext, useEffect, useRef } from "react";

/**
 * 必ず選んでもらうダイアログ (dismissible が false) を出している間は true
 * ほかのダイアログは描かず、選び終わったらまた出す (同時に2つ出さないため)
 */
export const DialogsHiddenContext = createContext(false);

interface DialogProps {
  title: string;
  children: React.ReactNode;
  /** 主ボタン (省略時は「閉じる」だけ) */
  confirmLabel?: string;
  /** 主ボタンを破壊的な操作として赤く表示する */
  danger?: boolean;
  onConfirm?: () => void;
  onCancel: () => void;
  cancelLabel?: string;
  /**
   * false なら、Esc や背景のクリックでは閉じない (どちらかのボタンを選んでもらう)
   * 入力中に出ても Enter やスペースで選ばれてしまわないように、最初のフォーカスもボタンに当てない
   */
  dismissible?: boolean;
}

/**
 * 確認・案内用のダイアログ (ブラウザ標準の confirm は使わない)
 * Esc で閉じ、開いた時は主ボタンにフォーカスする
 * 低い画面でも下のボタンまで届くように、画面の高さを超える分はダイアログの中でスクロールする
 */
export const Dialog: React.FC<DialogProps> = (props) => {
  const hidden = useContext(DialogsHiddenContext);
  return hidden && props.dismissible !== false ? null : <DialogBody {...props} />;
};

const DialogBody: React.FC<DialogProps> = ({
  title,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
  cancelLabel,
  dismissible = true,
}) => {
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (dismissible) (confirmRef.current ?? cancelRef.current)?.focus();
    else panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (dismissible) onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel, dismissible]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="max-h-full w-full max-w-md overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl focus:outline-none"
      >
        <h2 id="dialog-title" className="text-base font-extrabold text-white">
          {title}
        </h2>
        <div className="mt-2 text-sm leading-relaxed text-slate-300">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            onClick={onCancel}
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            {cancelLabel ?? (onConfirm ? "やめる" : "閉じる")}
          </button>
          {onConfirm && confirmLabel && (
            <button
              ref={confirmRef}
              onClick={onConfirm}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold text-white ${
                danger ? "bg-rose-600 hover:bg-rose-500" : "bg-blue-600 hover:bg-blue-500"
              }`}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
