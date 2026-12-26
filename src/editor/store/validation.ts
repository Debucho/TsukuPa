import { GameDefinitionSchema, type GameDefinition } from "../../schemas/game.js";
import { checkForEditor } from "./editorChecks.js";

/**
 * 入力チェックの指摘1件
 */
export interface ValidationIssue {
  /** ゲームデータ内のパス (例: ["objects", 0, "x"]) */
  path: (string | number)[];
  /** スキーマのエラー文 (英語) */
  message: string;
  /** エラーの種類 (Zod の issue code。日本語化に使う) */
  code?: string;
  /** 上限・下限の値 (文字数・数値・個数) */
  limit?: number;
  /** 上限・下限がその値を含むか */
  inclusive?: boolean;
  /** 対象の型 ("string" | "number" | "array" など) */
  type?: string;
  /** 型違いのとき、期待した型 ("integer" など) */
  expected?: string;
  /** スキーマ側が付けた追加情報 (参照切れの kind・refType・id など) */
  params?: Record<string, unknown>;
}

/**
 * ゲームデータ全体をスキーマとエディタだけの検査 (editorChecks.ts) で調べ、指摘の一覧を返す (問題なしなら空配列)
 * 編集途中のデータも扱うため、例外は投げない
 */
export function validateGame(game: GameDefinition): ValidationIssue[] {
  const schemaIssues = checkSchema(game);
  // 同じ欄にスキーマの指摘があれば、そちらだけを出す
  const reported = new Set(schemaIssues.map((issue) => JSON.stringify(issue.path)));
  return [...schemaIssues, ...checkForEditor(game).filter((issue) => !reported.has(JSON.stringify(issue.path)))];
}

function checkSchema(game: GameDefinition): ValidationIssue[] {
  const result = GameDefinitionSchema.safeParse(game);
  if (result.success) return [];
  return result.error.issues.map((issue) => {
    const out: ValidationIssue = { path: issue.path, message: issue.message, code: issue.code };
    if (issue.code === "too_big") {
      out.limit = Number(issue.maximum);
      out.inclusive = issue.inclusive;
      out.type = issue.type;
    } else if (issue.code === "too_small") {
      out.limit = Number(issue.minimum);
      out.inclusive = issue.inclusive;
      out.type = issue.type;
    } else if (issue.code === "invalid_type") {
      out.expected = issue.expected;
    } else if (issue.code === "custom" && issue.params) {
      out.params = issue.params;
    }
    return out;
  });
}

/**
 * 指定パス (またはその配下) に関する指摘だけを取り出す
 * 例: issuesAt(issues, ["objects", 0]) でオブジェクト0番の指摘を取得
 */
export function issuesAt(issues: ValidationIssue[], prefix: (string | number)[]): ValidationIssue[] {
  return issues.filter((issue) => prefix.every((seg, i) => issue.path[i] === seg));
}
