import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useEditorStore } from "../store/hooks.js";
import type { ValidationIssue } from "../store/validation.js";
import { describeIssueLocation } from "../issueLocation.js";
import { issueMessage } from "../i18n/issueMessages.js";

interface IssuePanelProps {
  onJump: (issue: ValidationIssue) => void;
}

/**
 * エラー一覧。項目をクリックすると該当タブに移って選択する
 */
export const IssuePanel: React.FC<IssuePanelProps> = ({ onJump }) => {
  const issues = useEditorStore((s) => s.issues);
  const game = useEditorStore((s) => s.game);

  return (
    <section aria-labelledby="issue-panel-title" className="flex flex-col gap-2">
      <h2
        id="issue-panel-title"
        className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400"
      >
        エラー
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
            issues.length > 0 ? "bg-rose-500/20 text-rose-300" : "bg-emerald-500/15 text-emerald-300"
          }`}
        >
          {issues.length}件
        </span>
      </h2>

      {issues.length === 0 ? (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-700/40 bg-emerald-900/15 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          問題はありません。テストプレイと共有ができます。
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {issues.map((issue, i) => (
            <li key={`${issue.path.join(".")}-${i}`}>
              <button
                onClick={() => onJump(issue)}
                className="flex w-full items-start gap-2 rounded-lg border border-rose-800/50 bg-rose-950/30 p-2.5 text-left hover:border-rose-500/70 hover:bg-rose-950/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-xs font-bold text-rose-200">
                    {describeIssueLocation(game, issue.path)}
                  </span>
                  <span className="break-words text-[11px] leading-snug text-slate-300">{issueMessage(issue)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
