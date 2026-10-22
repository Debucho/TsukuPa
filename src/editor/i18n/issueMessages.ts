import type { ValidationIssue } from "../store/validation.js";

/**
 * 項目のパス (番号は "*") → 画面での項目名
 * 対応表にない項目のエラーは、元の英語文をそのまま出す (情報を失わないため)
 */
const FIELD_LABELS: Record<string, string> = {
  "metadata.title": "タイトル",
  "metadata.author": "作者",
  "metadata.description": "説明",
  "metadata.timeLimitSeconds": "制限時間",
  "metadata.backgroundColor": "背景色",
  "rules.instruction": "指示文",
  "rules.timeUpRule.counterId": "判定に使うカウンタ",
  "rules.timeUpRule.threshold": "目標値",
  "rules.clearSoundId": "クリア時の効果音",
  "rules.failSoundId": "ミス時の効果音",
  objects: "オブジェクト",
  "objects.*.id": "ID",
  "objects.*.name": "名前",
  "objects.*.x": "X",
  "objects.*.y": "Y",
  "objects.*.width": "幅",
  "objects.*.height": "高さ",
  "objects.*.spriteId": "スプライト",
  "objects.*.layer": "表示順",
  "objects.*.localCounter": "個別カウンタの初期値",
  "objects.*.collider.offsetX": "当たり判定のずれ（X）",
  "objects.*.collider.offsetY": "当たり判定のずれ（Y）",
  "objects.*.collider.width": "当たり判定の幅",
  "objects.*.collider.height": "当たり判定の高さ",
  counters: "カウンタ",
  "counters.*.id": "ID",
  "counters.*.label": "名前",
  "counters.*.initialValue": "初期値",
  "counters.*.min": "最小値",
  "counters.*.max": "最大値",
  events: "イベント",
  "assets.sprites": "スプライト",
  "assets.soundEffects": "効果音",
};

/** ほかの項目を選ぶ欄 (空のときは「選んでください」と出す) */
const SELECT_FIELDS = new Set(["objects.*.spriteId", "rules.timeUpRule.counterId"]);

/** 参照先の種類 → 名前 */
const REF_LABELS: Record<string, string> = {
  sprite: "スプライト",
  soundEffect: "効果音",
  counter: "カウンタ",
  object: "オブジェクト",
};

/** パスの番号を "*" に置き換えて対応表のキーにする */
export function fieldKey(path: readonly (string | number)[]): string {
  return path.map((seg) => (typeof seg === "number" ? "*" : seg)).join(".");
}

/**
 * 入力チェックの指摘を日本語の文にする
 * 例: タイトルの文字数超過 →「タイトルは30文字以内にしてください」
 */
export function issueMessage(issue: ValidationIssue): string {
  // 参照切れ (スキーマが params で種類と対象を渡す)
  const params = issue.params;
  if (params && params.kind === "missingRef") {
    const ref = REF_LABELS[String(params.refType)] ?? "参照先";
    return `${ref}「${String(params.id)}」が見つかりません`;
  }

  const key = fieldKey(issue.path);
  const label = FIELD_LABELS[key];

  // スキーマの refine で項目を決め打ちしているもの
  if (issue.code === "custom") {
    if (key === "counters.*.min") return "最小値は最大値以下にしてください";
    if (key === "counters.*.initialValue") return "初期値は最小値から最大値までの間にしてください";
    if (key.endsWith(".id")) return "同じIDがほかにもあります";
    return issue.message;
  }

  if (!label) return issue.message;

  switch (issue.code) {
    case "too_big":
      if (issue.type === "string") return `${label}は${issue.limit}文字以内にしてください`;
      if (issue.type === "array") return `${label}は${issue.limit}個までです`;
      if (issue.type === "number") {
        return issue.inclusive
          ? `${label}は${issue.limit}以下にしてください`
          : `${label}は${issue.limit}より小さくしてください`;
      }
      break;
    case "too_small":
      if (issue.type === "string") {
        if (issue.limit === 1) {
          return SELECT_FIELDS.has(key) ? `${label}を選んでください` : `${label}を入力してください`;
        }
        return `${label}は${issue.limit}文字以上にしてください`;
      }
      if (issue.type === "array") return `${label}は${issue.limit}個以上必要です`;
      if (issue.type === "number") {
        return issue.inclusive
          ? `${label}は${issue.limit}以上にしてください`
          : `${label}は${issue.limit}より大きくしてください`;
      }
      break;
    case "invalid_type":
      if (issue.expected === "integer") return `${label}は整数にしてください`;
      if (issue.expected === "number") return `${label}は数値で入力してください`;
      break;
    case "invalid_string":
      if (key === "metadata.backgroundColor") return "背景色は #RRGGBB の形で入力してください";
      if (key.endsWith(".id")) return "IDに使えるのは英数字・_・- だけです";
      return `${label}の形式が正しくありません`;
  }
  return issue.message;
}
