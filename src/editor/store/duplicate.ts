import type { CollectionItem, CollectionKey } from "./collections.js";

/** 名前の最大文字数 (スキーマと同じ。カウンタは label) */
const MAX_NAME_LENGTH: Record<CollectionKey, number> = {
  objects: 30,
  counters: 20,
  events: 50,
  sprites: 30,
  soundEffects: 30,
};

/** 複製したオブジェクトをずらす幅と、位置の上限 (スキーマと同じ) */
const DUPLICATE_OFFSET = 16;
const MAX_X = 480;
const MAX_Y = 270;

/** 文字列を length までに切る (絵文字などの2つ組の途中では切らない) */
function cut(text: string, length: number): string {
  let out = "";
  for (const char of text) {
    if (out.length + char.length > length) break;
    out += char;
  }
  return out.trimEnd();
}

/**
 * 複製したものの名前: 元の名前に連番を付ける (Watermelon → Watermelon 2 → Watermelon 3)
 * すでにある名前とは重ねず、長すぎるときは番号ではなく元の名前のほうを切る
 */
export function duplicateName(name: string, existing: Iterable<string>, maxLength: number): string {
  if (name.trim() === "") return name; // 未入力はそのまま (エラーで知らせる)
  const numbered = /^(.*\S)\s+(\d{1,6})$/s.exec(name);
  const base = numbered ? numbered[1]! : name.trimEnd();
  const used = new Set(existing);
  for (let n = numbered ? Number(numbered[2]) + 1 : 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = cut(base, maxLength - suffix.length) + suffix;
    if (!used.has(candidate)) return candidate;
  }
}

/** 16px ずらした位置。端を超えるなら逆側へずらし、必ず 0〜max に収める */
function shifted(value: number, max: number): number {
  const next = value + DUPLICATE_OFFSET > max ? value - DUPLICATE_OFFSET : value + DUPLICATE_OFFSET;
  return Math.max(0, Math.min(max, next));
}

/**
 * コレクションの1つを複製する (名前は連番、オブジェクトは元と重ならないように少しずらす)
 */
export function duplicateOf<K extends CollectionKey>(
  collection: K,
  source: CollectionItem<K>,
  newId: string,
  items: readonly CollectionItem<K>[]
): CollectionItem<K> {
  const copy = { ...structuredClone(source), id: newId };
  const max = MAX_NAME_LENGTH[collection];
  if ("name" in copy && typeof copy.name === "string") {
    copy.name = duplicateName(copy.name, items.map((i) => ("name" in i ? i.name : "")), max);
  } else if ("label" in copy && typeof copy.label === "string") {
    copy.label = duplicateName(copy.label, items.map((i) => ("label" in i ? i.label : "")), max);
  }
  if ("x" in copy && "y" in copy) {
    if (typeof copy.x === "number") copy.x = shifted(copy.x, MAX_X);
    if (typeof copy.y === "number") copy.y = shifted(copy.y, MAX_Y);
  }
  return copy;
}
