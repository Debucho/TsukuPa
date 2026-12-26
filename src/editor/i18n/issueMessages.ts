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
  "events.*.id": "ID",
  "events.*.name": "名前",
  "events.*.targetObjectId": "対象",
  "events.*.trigger.withObjectId": "相手",
  "events.*.trigger.counterId": "カウンタ",
  "events.*.trigger.targetValue": "目標値",
  "events.*.conditions.*.counterId": "カウンタ",
  "events.*.conditions.*.objectId": "オブジェクト",
  "events.*.conditions.*.value": "値",
  "events.*.actions": "動作",
  "events.*.actions.*.targetObjectId": "対象",
  "events.*.actions.*.soundId": "効果音",
  "events.*.actions.*.counterId": "カウンタ",
  "events.*.actions.*.value": "値",
  "events.*.actions.*.frameIndex": "コマ",
  "events.*.actions.*.scaleX": "横の倍率",
  "events.*.actions.*.scaleY": "縦の倍率",
  "events.*.actions.*.message": "メッセージ",
  "events.*.actions.*.movement.speed": "速さ",
  "events.*.actions.*.movement.angleDeg": "向きの角度",
  "events.*.actions.*.movement.targetId": "追いかける相手",
  "assets.sprites": "スプライト",
  "assets.sprites.*.name": "名前",
  "assets.sprites.*.palette.*": "色",
  "assets.sprites.*.frames": "コマ",
  "assets.sprites.*.frameRate": "再生速度",
  "assets.soundEffects": "効果音",
  "assets.soundEffects.*.name": "名前",
  "assets.soundEffects.*.frequency": "高さ",
  "assets.soundEffects.*.duration": "長さ",
  "assets.soundEffects.*.frequencyChange": "高さの変化",
  "assets.soundEffects.*.volume": "音量",
  "assets.bgm.title": "BGMの題名",
  "assets.bgm.bpm": "テンポ",
  "assets.bgm.tracks.lead.*.note": "メロディの音の高さ",
  "assets.bgm.tracks.bass.*.note": "ベースの音の高さ",
  "assets.bgm.tracks.lead.*.length": "メロディの音の長さ",
  "assets.bgm.tracks.bass.*.length": "ベースの音の長さ",
  "assets.bgm.tracks.extra": "追加のトラック",
  "assets.bgm.tracks.extra.*.notes.*.note": "追加トラックの音の高さ",
  "assets.bgm.tracks.extra.*.notes.*.length": "追加トラックの音の長さ",
};

/** ほかの項目を選ぶ欄 (空のときは「選んでください」と出す) */
const SELECT_FIELDS = new Set([
  "objects.*.spriteId",
  "rules.timeUpRule.counterId",
  "events.*.targetObjectId",
  "events.*.trigger.withObjectId",
  "events.*.trigger.counterId",
  "events.*.conditions.*.counterId",
  "events.*.conditions.*.objectId",
  "events.*.actions.*.targetObjectId",
  "events.*.actions.*.soundId",
  "events.*.actions.*.counterId",
  "events.*.actions.*.movement.targetId",
]);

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
  const key = fieldKey(issue.path);
  const label = FIELD_LABELS[key];
  if (params && params.kind === "missingRef") {
    const ref = REF_LABELS[String(params.refType)] ?? "参照先";
    // 空欄 (まだ選んでいない) のときは「選んでください」
    if (String(params.id) === "") return `${label ?? ref}を選んでください`;
    // 内部のIDは作る人には分からないので出さない (2026-12-26)
    return `${ref}が見つかりません（消されたようです）。選び直してください`;
  }

  // スキーマの refine で項目を決め打ちしているもの
  if (issue.code === "custom") {
    if (params && params.kind === "resultAction") return "「クリアしたとき」「ミスしたとき」では使えない動作です。ほかの動作に変えてください";
    // ここから3つはエディタだけの検査 (store/editorChecks.ts)
    if (params && params.kind === "blankText") return `${label ?? "文字"}を入力してください`;
    if (params && params.kind === "counterRange") {
      const name = String(params.counterLabel).trim();
      return `目標値は、カウンタ${name ? `「${name}」` : ""}の最小値${params.min}から最大値${params.max}までの間にしてください`;
    }
    if (params && params.kind === "frameRange") {
      const count = Number(params.frameCount);
      return `このスプライトは${count}コマしかありません。${count === 1 ? "1コマ目" : `1〜${count}コマ目`}を選んでください`;
    }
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
      if (key === "metadata.backgroundColor") return "背景色は #RRGGBB か #RGB の形で入力してください";
      if (key === "assets.sprites.*.palette.*") return "色は #RRGGBB か #RGB の形で入力してください（透明度を付けた #RRGGBBAA・#RGBA も使えます）";
      if (key.endsWith(".id")) return "IDに使えるのは英数字・_・- だけです";
      return `${label}の形式が正しくありません`;
  }
  return issue.message;
}
