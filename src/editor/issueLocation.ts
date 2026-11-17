import type { GameDefinition } from "../schemas/game.js";
import type { CollectionKey } from "./store/collections.js";
import type { Selection } from "./store/store.js";

/** エディタのタブ */
export type EditorTab = "settings" | "objects" | "logic" | "sprites" | "sound" | "bgm";

export const EDITOR_TABS: { id: EditorTab; label: string }[] = [
  { id: "settings", label: "基本設定" },
  { id: "objects", label: "オブジェクト" },
  { id: "logic", label: "ロジック" },
  { id: "sprites", label: "ドット絵" },
  { id: "sound", label: "効果音" },
  { id: "bgm", label: "BGM" },
];

type Path = readonly (string | number)[];

/**
 * エラーの場所 (データ内のパス) → 移るタブ
 */
export function tabForPath(path: Path): EditorTab {
  const [head, second] = path;
  switch (head) {
    case "objects":
      return "objects";
    // カウンタは 2026-11-17 にロジックタブへ移した
    case "counters":
    case "events":
      return "logic";
    case "assets":
      return second === "sprites" ? "sprites" : second === "bgm" ? "bgm" : "sound";
    default:
      return "settings";
  }
}

/**
 * エラーの場所 → 選択するアイテム (アイテム単位でない場所なら null)
 */
export function selectionForPath(game: GameDefinition, path: Path): Selection | null {
  const located = locateItem(game, path);
  return located ? { collection: located.collection, id: located.id } : null;
}

/**
 * エラーの場所を人が読める名前にする (例: "イベント「スイカをクリックした時」")
 */
export function describeIssueLocation(game: GameDefinition, path: Path): string {
  const located = locateItem(game, path);
  if (located) return `${COLLECTION_LABEL[located.collection]}「${located.name}」`;

  switch (path[0]) {
    case "metadata":
      return "基本設定";
    case "rules":
      return "勝敗ルール";
    case "assets":
      return path[1] === "bgm" ? "BGM" : "アセット";
    case "objects":
      return "オブジェクト";
    case "counters":
      return "カウンタ";
    case "events":
      return "イベント";
    default:
      return "ゲーム全体";
  }
}

const COLLECTION_LABEL: Record<CollectionKey, string> = {
  objects: "オブジェクト",
  counters: "カウンタ",
  events: "イベント",
  sprites: "スプライト",
  soundEffects: "効果音",
};

function locateItem(
  game: GameDefinition,
  path: Path
): { collection: CollectionKey; id: string; name: string } | null {
  let collection: CollectionKey;
  let index: unknown;
  let list: { id: string; name?: string; label?: string }[];

  if (path[0] === "assets" && (path[1] === "sprites" || path[1] === "soundEffects")) {
    collection = path[1];
    index = path[2];
    list = game.assets[path[1]];
  } else if (path[0] === "objects" || path[0] === "counters" || path[0] === "events") {
    collection = path[0];
    index = path[1];
    list = game[path[0]];
  } else {
    return null;
  }

  if (typeof index !== "number") return null;
  const item = list[index];
  if (!item) return null;
  return { collection, id: item.id, name: item.name ?? item.label ?? item.id };
}
