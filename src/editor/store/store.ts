import { createStore, type StoreApi } from "zustand/vanilla";
import { produce, type Draft } from "immer";
import type { GameDefinition } from "../../schemas/game.js";
import type { Metadata } from "../../schemas/metadata.js";
import type { GameRules } from "../../schemas/rules.js";
import {
  createDefaultItem,
  generateId,
  getCollection,
  type CollectionItem,
  type CollectionKey,
} from "./collections.js";
import { validateGame, type ValidationIssue } from "./validation.js";

/** 取り消し履歴の上限 */
export const HISTORY_LIMIT = 100;

/** いま選択しているアイテム */
export interface Selection {
  collection: CollectionKey;
  id: string;
}

export interface EditorState {
  /** 編集中のゲームデータ */
  game: GameDefinition;
  /** 取り消し用の過去の状態 (古い順) */
  past: GameDefinition[];
  /** やり直し用の状態 (直近に取り消したものが末尾) */
  future: GameDefinition[];
  selection: Selection | null;
  /** 入力チェックの結果 (問題なしなら空) */
  issues: ValidationIssue[];
  /** 最後に自動保存した時刻 (ms)。未保存なら null */
  savedAt: number | null;
  /** 連続変更をまとめるためのキー (ドラッグ中など) */
  coalesceKey: string | null;

  // --- 全体 ---
  /** 別のゲームを読み込む (履歴はリセット) */
  loadGame(game: GameDefinition): void;
  /** 空のゲームで新規作成 (履歴はリセット) */
  newGame(): void;

  // --- 基本設定 ---
  updateMetadata(patch: Partial<Metadata>, opts?: EditOptions): void;
  updateRules(patch: Partial<GameRules>, opts?: EditOptions): void;

  // --- コレクション共通操作 ---
  /** 追加して新しいIDを返す。item を省略すると既定値で作る */
  addItem<K extends CollectionKey>(collection: K, item?: Partial<CollectionItem<K>>): string;
  updateItem<K extends CollectionKey>(
    collection: K,
    id: string,
    patch: Partial<CollectionItem<K>>,
    opts?: EditOptions
  ): void;
  /** 削除する。参照の確認は呼び出し側 (findReferences) で行う */
  removeItem(collection: CollectionKey, id: string): void;
  /** 複製して新しいIDを返す。元が見つからなければ null */
  duplicateItem(collection: CollectionKey, id: string): string | null;
  moveItem(collection: CollectionKey, fromIndex: number, toIndex: number): void;

  /** 任意の変更 (専用操作がないものに使う) */
  edit(recipe: (draft: Draft<GameDefinition>) => void, opts?: EditOptions): void;
  /** 連続変更のまとまりを終える (ドラッグを離した時など) */
  endCoalesce(): void;

  // --- 取り消し・やり直し ---
  undo(): void;
  redo(): void;

  select(selection: Selection | null): void;
  markSaved(at: number): void;
}

export interface EditOptions {
  /**
   * 同じキーの変更が続く間は履歴を1件にまとめる
   * 例: ドラッグ中の座標変更に "drag:obj_xxx" を渡し、離したら endCoalesce()
   */
  coalesceKey?: string;
}

export type EditorStore = StoreApi<EditorState>;

/**
 * 新規作成時の空のゲーム
 */
export function createEmptyGame(id = `game_${Date.now().toString(36)}`): GameDefinition {
  return {
    metadata: {
      id,
      title: "あたらしいゲーム",
      author: "名無し",
      description: "",
      timeLimitSeconds: 10,
      backgroundColor: "#1a1a2e",
      screen: { width: 480, height: 270 },
      version: "1.0.0",
    },
    assets: {
      sprites: [],
      soundEffects: [],
      bgm: { title: "Theme", bpm: 120, measures: 8, tracks: { lead: [], bass: [], percussion: [] } },
    },
    counters: [],
    objects: [],
    events: [],
    rules: { instruction: "クリアしろ！", timeUpRule: { type: "TIMEOUT_FAIL" } },
  };
}

/**
 * 編集データ管理ストアを作る
 * React からは useEditorStore (hooks.ts) 経由で使う。テストではこれを直接使う
 */
export function createEditorStore(initialGame: GameDefinition = createEmptyGame()): EditorStore {
  return createStore<EditorState>()((set, get) => {
    /**
     * すべての変更はここを通る: 履歴を積み、入力チェックをやり直す
     */
    const commit = (recipe: (draft: Draft<GameDefinition>) => void, opts?: EditOptions) => {
      const state = get();
      const next = produce(state.game, recipe);
      if (next === state.game) return; // 変化なし

      const key = opts?.coalesceKey ?? null;
      const merge = key !== null && key === state.coalesceKey;
      const past = merge ? state.past : [...state.past, state.game].slice(-HISTORY_LIMIT);

      set({
        game: next,
        past,
        future: [],
        issues: validateGame(next),
        coalesceKey: key,
      });
    };

    const reset = (game: GameDefinition) =>
      set({
        game,
        past: [],
        future: [],
        selection: null,
        issues: validateGame(game),
        coalesceKey: null,
      });

    return {
      game: initialGame,
      past: [],
      future: [],
      selection: null,
      issues: validateGame(initialGame),
      savedAt: null,
      coalesceKey: null,

      loadGame: (game) => reset(game),
      newGame: () => reset(createEmptyGame()),

      updateMetadata: (patch, opts) =>
        commit((draft) => {
          Object.assign(draft.metadata, patch);
        }, opts),

      updateRules: (patch, opts) =>
        commit((draft) => {
          Object.assign(draft.rules, patch);
        }, opts),

      addItem: (collection, item) => {
        const game = get().game;
        const items = getCollection(game, collection);
        const id = item?.id && !items.some((i) => i.id === item.id)
          ? item.id
          : generateId(collection, items.map((i) => i.id));
        const newItem = { ...createDefaultItem(collection, id, game), ...item, id };
        commit((draft) => {
          getCollection(draft as GameDefinition, collection).push(newItem);
        });
        return id;
      },

      updateItem: (collection, id, patch, opts) =>
        commit((draft) => {
          const target = getCollection(draft as GameDefinition, collection).find((i) => i.id === id);
          if (target) Object.assign(target, patch);
        }, opts),

      removeItem: (collection, id) => {
        commit((draft) => {
          const items = getCollection(draft as GameDefinition, collection);
          const idx = items.findIndex((i) => i.id === id);
          if (idx >= 0) items.splice(idx, 1);
        });
        const sel = get().selection;
        if (sel && sel.collection === collection && sel.id === id) set({ selection: null });
      },

      duplicateItem: (collection, id) => {
        const items = getCollection(get().game, collection);
        const source = items.find((i) => i.id === id);
        if (!source) return null;
        const newId = generateId(collection, items.map((i) => i.id));
        const copy = { ...structuredClone(source), id: newId };
        if ("name" in copy && typeof copy.name === "string") {
          copy.name = `${copy.name}のコピー`.slice(0, 30);
        }
        commit((draft) => {
          const list = getCollection(draft as GameDefinition, collection);
          const idx = list.findIndex((i) => i.id === id);
          list.splice(idx + 1, 0, copy as never);
        });
        return newId;
      },

      moveItem: (collection, fromIndex, toIndex) =>
        commit((draft) => {
          const list = getCollection(draft as GameDefinition, collection);
          if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return;
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved as never);
        }),

      edit: (recipe, opts) => commit(recipe, opts),

      endCoalesce: () => set({ coalesceKey: null }),

      undo: () => {
        const { past, future, game } = get();
        const prev = past[past.length - 1];
        if (!prev) return;
        set({
          game: prev,
          past: past.slice(0, -1),
          future: [...future, game],
          issues: validateGame(prev),
          coalesceKey: null,
        });
      },

      redo: () => {
        const { past, future, game } = get();
        const next = future[future.length - 1];
        if (!next) return;
        set({
          game: next,
          past: [...past, game].slice(-HISTORY_LIMIT),
          future: future.slice(0, -1),
          issues: validateGame(next),
          coalesceKey: null,
        });
      },

      select: (selection) => set({ selection }),
      markSaved: (at) => set({ savedAt: at }),
    };
  });
}
