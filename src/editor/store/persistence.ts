import { BaseGameDefinitionSchema, type GameDefinition } from "../../schemas/game.js";
import type { EditorStore } from "./store.js";

/** localStorage のキー */
// 旧称のままにしている（変えると保存済みの編集データを読めなくなるため）
export const AUTOSAVE_KEY = "made-in-ore-like:editor";
/** 自動保存データの形式バージョン (形式を変えたら上げて、読み込み側で移行する) */
export const AUTOSAVE_VERSION = 1;

/** 保存先 (localStorage 互換。テストでは差し替える) */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface AutosavePayload {
  version: number;
  savedAt: number;
  game: GameDefinition;
}

/**
 * 編集中のゲームを保存する。保存できなかった場合 (容量超過・ストレージ無効) は false
 */
export function saveDraft(storage: KeyValueStorage, game: GameDefinition, now: number = Date.now()): boolean {
  const payload: AutosavePayload = { version: AUTOSAVE_VERSION, savedAt: now, game };
  try {
    storage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * 保存済みの編集中ゲームを読み込む。なければ・読めなければ null
 * 編集途中のデータは参照エラー等を含みうるため、構造が読めれば検査エラーがあっても復元する
 */
export function loadDraft(storage: KeyValueStorage): { game: GameDefinition; savedAt: number } | null {
  let raw: string | null;
  try {
    raw = storage.getItem(AUTOSAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  let payload: Partial<AutosavePayload>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }
  if (payload.version !== AUTOSAVE_VERSION || !isGameShaped(payload.game)) return null;

  // 構造的に正しければ既定値を補完したものを使い、そうでなければ保存されたまま復元する
  const parsed = BaseGameDefinitionSchema.safeParse(payload.game);
  const game = parsed.success ? (parsed.data as GameDefinition) : (payload.game as GameDefinition);
  return { game, savedAt: typeof payload.savedAt === "number" ? payload.savedAt : 0 };
}

/**
 * ゲームデータとして最低限の形 (各配列・オブジェクト) を備えているか
 */
export function isGameShaped(value: unknown): value is GameDefinition {
  if (typeof value !== "object" || value === null) return false;
  const g = value as Record<string, unknown>;
  const assets = g.assets as Record<string, unknown> | undefined;
  return (
    typeof g.metadata === "object" && g.metadata !== null &&
    typeof g.rules === "object" && g.rules !== null &&
    Array.isArray(g.objects) && Array.isArray(g.counters) && Array.isArray(g.events) &&
    typeof assets === "object" && assets !== null &&
    Array.isArray(assets.sprites) && Array.isArray(assets.soundEffects)
  );
}

/**
 * ゲームデータが変わるたび、最後の変更から delayMs 後に自動保存する
 * 戻り値の関数で監視を解除する (保留中の保存はその場で書き出す)
 */
export function attachAutosave(store: EditorStore, storage: KeyValueStorage, delayMs = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    const now = Date.now();
    if (saveDraft(storage, store.getState().game, now)) {
      store.getState().markSaved(now);
    }
  };

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.game === prev.game) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  });

  return () => {
    unsubscribe();
    if (timer !== null) {
      clearTimeout(timer);
      flush();
    }
  };
}
