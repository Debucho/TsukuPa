import { GameDefinitionSchema, type GameDefinition } from "../../schemas/game.js";

/**
 * 入力チェックの指摘1件
 */
export interface ValidationIssue {
  /** ゲームデータ内のパス (例: ["objects", 0, "x"]) */
  path: (string | number)[];
  message: string;
}

/**
 * ゲームデータ全体をスキーマで検査し、指摘の一覧を返す (問題なしなら空配列)
 * 編集途中のデータも扱うため、例外は投げない
 */
export function validateGame(game: GameDefinition): ValidationIssue[] {
  const result = GameDefinitionSchema.safeParse(game);
  if (result.success) return [];
  return result.error.issues.map((issue) => ({
    path: issue.path,
    message: issue.message,
  }));
}

/**
 * 指定パス (またはその配下) に関する指摘だけを取り出す
 * 例: issuesAt(issues, ["objects", 0]) でオブジェクト0番の指摘を取得
 */
export function issuesAt(issues: ValidationIssue[], prefix: (string | number)[]): ValidationIssue[] {
  return issues.filter((issue) => prefix.every((seg, i) => issue.path[i] === seg));
}
