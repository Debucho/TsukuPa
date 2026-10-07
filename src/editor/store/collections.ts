import type { GameDefinition } from "../../schemas/game.js";
import type { GameObject } from "../../schemas/object.js";
import type { Counter } from "../../schemas/counter.js";
import type { GameEvent } from "../../schemas/event.js";
import type { Sprite } from "../../schemas/sprite.js";
import type { SoundEffect } from "../../schemas/audio.js";

/**
 * エディタから追加・変更・削除できるコレクションの種類
 */
export type CollectionKey = "objects" | "counters" | "events" | "sprites" | "soundEffects";

export interface CollectionItemMap {
  objects: GameObject;
  counters: Counter;
  events: GameEvent;
  sprites: Sprite;
  soundEffects: SoundEffect;
}

export type CollectionItem<K extends CollectionKey> = CollectionItemMap[K];

/** 新規IDの接頭辞 */
export const ID_PREFIX: Record<CollectionKey, string> = {
  objects: "obj_",
  counters: "cnt_",
  events: "ev_",
  sprites: "spr_",
  soundEffects: "se_",
};

/**
 * ゲームデータ内のコレクション配列を取得 (sprites / soundEffects は assets 配下)
 */
export function getCollection<K extends CollectionKey>(
  game: GameDefinition,
  key: K
): CollectionItem<K>[] {
  switch (key) {
    case "sprites":
      return game.assets.sprites as CollectionItem<K>[];
    case "soundEffects":
      return game.assets.soundEffects as CollectionItem<K>[];
    default:
      return game[key as "objects" | "counters" | "events"] as CollectionItem<K>[];
  }
}

/**
 * コレクション内で重複しないIDを生成 (例: "obj_k3f9a")
 */
export function generateId(
  key: CollectionKey,
  existingIds: Iterable<string>,
  random: () => number = Math.random
): string {
  const used = new Set(existingIds);
  for (;;) {
    const suffix = Math.floor(random() * 36 ** 5)
      .toString(36)
      .padStart(5, "0");
    const id = `${ID_PREFIX[key]}${suffix}`;
    if (!used.has(id)) return id;
  }
}

/** 32x32 の透明フレーム (パレットインデックス0で塗りつぶし) */
const EMPTY_FRAME = "0".repeat(1024);

/**
 * 各コレクションの新規アイテム既定値 (スキーマの必須項目を満たす最小構成)
 */
export function createDefaultItem<K extends CollectionKey>(
  key: K,
  id: string,
  game: GameDefinition
): CollectionItem<K> {
  switch (key) {
    case "objects": {
      const obj: GameObject = {
        id,
        name: "オブジェクト",
        x: 240,
        y: 135,
        width: 32,
        height: 32,
        visible: true,
        spriteId: game.assets.sprites[0]?.id ?? "",
        collider: { offsetX: 0, offsetY: 0, width: 32, height: 32, isTrigger: true },
        localCounter: 0,
        layer: 10,
      };
      return obj as CollectionItem<K>;
    }
    case "counters": {
      const counter: Counter = {
        id,
        label: "カウンタ",
        initialValue: 0,
        min: 0,
        max: 99,
        visible: true,
      };
      return counter as CollectionItem<K>;
    }
    case "events": {
      const event: GameEvent = {
        id,
        name: "新しいイベント",
        targetObjectId: null,
        trigger: { type: "GAME_START" },
        conditions: [],
        actions: [{ type: "GAME_CLEAR" }],
      };
      return event as CollectionItem<K>;
    }
    case "sprites": {
      const sprite: Sprite = {
        id,
        name: "スプライト",
        width: 32,
        height: 32,
        palette: [
          "#00000000", "#ffffff", "#e74c3c", "#3498db",
          "#2ecc71", "#f1c40f", "#e67e22", "#9b59b6",
          "#1abc9c", "#34495e", "#7f8c8d", "#d35400",
          "#c0392b", "#2980b9", "#27ae60", "#000000",
        ],
        frames: [EMPTY_FRAME],
        frameRate: 8,
      };
      return sprite as CollectionItem<K>;
    }
    case "soundEffects": {
      const se: SoundEffect = {
        id,
        name: "効果音",
        waveType: "square",
        frequency: 440,
        duration: 0.15,
        frequencyChange: 0,
        volume: 0.5,
        decay: 0.1,
      };
      return se as CollectionItem<K>;
    }
  }
  throw new Error(`Unknown collection: ${String(key)}`);
}
