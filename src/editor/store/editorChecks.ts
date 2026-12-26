import type { ValidationIssue } from "./validation.js";

/**
 * エディタだけの検査 (2026-12-26)
 * 「データとしては正しいが、クリアできない・表示がおかしくなる」ものを、テストプレイと共有の前に知らせる。
 * スキーマ (src/schemas) には入れない: 入れると、配布済みの共有URL・ゲームファイルが開けなくなるため
 */

type Path = (string | number)[];

/** エディタの検査の追加情報 (日本語の文は i18n/issueMessages.ts で作る) */
export type EditorCheckParams =
  /** 目標値がカウンタの最小値〜最大値の外 */
  | { kind: "counterRange"; counterLabel: string; min: number; max: number }
  /** スプライトにないコマを指している */
  | { kind: "frameRange"; frameCount: number }
  /** 空白だけの文字 */
  | { kind: "blankText" };

/** カウンタの最小値・最大値を省いたときの値 (スキーマの既定値と同じ) */
const DEFAULT_COUNTER_MIN = 0;
const DEFAULT_COUNTER_MAX = 99;

// 編集途中・読み込んだ直後のデータは、スキーマに合わない形のこともあるので、形を確かめながら読む
type Rec = Record<string, unknown>;

function asRecord(value: unknown): Rec {
  return typeof value === "object" && value !== null ? (value as Rec) : {};
}

function asList(value: unknown): Rec[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

function findById(list: Rec[], id: unknown): Rec | undefined {
  return typeof id === "string" && id !== "" ? list.find((item) => item.id === id) : undefined;
}

/**
 * エディタだけの検査をして、指摘の一覧を返す。どんな形のデータでも例外は投げない
 */
export function checkForEditor(game: unknown): ValidationIssue[] {
  const root = asRecord(game);
  const metadata = asRecord(root.metadata);
  const rules = asRecord(root.rules);
  const counters = asList(root.counters);
  const objects = asList(root.objects);
  const sprites = asList(asRecord(root.assets).sprites);

  const issues: ValidationIssue[] = [];
  const add = (path: Path, message: string, params: EditorCheckParams) =>
    issues.push({ path, message, code: "custom", params: { ...params } });

  // 1. 空白だけのタイトル・作者・指示文 (空文字はスキーマが検査する)
  const checkBlank = (path: Path, value: unknown) => {
    if (typeof value === "string" && value.length > 0 && value.trim() === "") {
      add(path, "Text must not be blank", { kind: "blankText" });
    }
  };
  checkBlank(["metadata", "title"], metadata.title);
  checkBlank(["metadata", "author"], metadata.author);
  checkBlank(["rules", "instruction"], rules.instruction);

  // 2. カウンタが取れない目標値 (カウンタがない・最小値と最大値が逆のときは、別のエラーが出るので調べない)
  const checkTarget = (path: Path, counterId: unknown, target: unknown) => {
    const counter = findById(counters, counterId);
    if (!counter || typeof target !== "number") return;
    const min = counter.min ?? DEFAULT_COUNTER_MIN;
    const max = counter.max ?? DEFAULT_COUNTER_MAX;
    if (typeof min !== "number" || typeof max !== "number" || min > max) return;
    if (target < min || target > max) {
      add(path, "Target value is outside the range of the counter", {
        kind: "counterRange",
        counterLabel: typeof counter.label === "string" ? counter.label : "",
        min,
        max,
      });
    }
  };

  // 3. スプライトにないコマ
  const checkFrame = (path: Path, objectId: unknown, frameIndex: unknown) => {
    const sprite = findById(sprites, findById(objects, objectId)?.spriteId);
    if (!sprite || !Array.isArray(sprite.frames) || sprite.frames.length === 0) return;
    if (typeof frameIndex === "number" && frameIndex >= sprite.frames.length) {
      add(path, "Frame index is outside the frames of the sprite", {
        kind: "frameRange",
        frameCount: sprite.frames.length,
      });
    }
  };

  asList(root.events).forEach((event, e) => {
    const trigger = asRecord(event.trigger);
    if (trigger.type === "COUNTER_REACHED") {
      checkTarget(["events", e, "trigger", "targetValue"], trigger.counterId, trigger.targetValue);
    }
    asList(event.actions).forEach((action, a) => {
      if (action.type === "CHANGE_ANIMATION") {
        checkFrame(["events", e, "actions", a, "frameIndex"], action.targetObjectId, action.frameIndex);
      }
    });
  });

  const timeUpRule = asRecord(rules.timeUpRule);
  if (timeUpRule.type === "COUNTER_CHECK") {
    checkTarget(["rules", "timeUpRule", "threshold"], timeUpRule.counterId, timeUpRule.threshold);
  }

  return issues;
}
