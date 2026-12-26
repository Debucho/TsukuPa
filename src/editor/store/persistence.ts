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
  return writeDraft(storage, game, now) !== null;
}

/** 保存して、書いた文字列を返す (保存できなければ null) */
function writeDraft(storage: KeyValueStorage, game: GameDefinition, now: number): string | null {
  const payload: AutosavePayload = { version: AUTOSAVE_VERSION, savedAt: now, game };
  try {
    const raw = JSON.stringify(payload);
    storage.setItem(AUTOSAVE_KEY, raw);
    return raw;
  } catch {
    return null;
  }
}

/** 保存データの文字列をそのまま読む。ない・読めないときは null */
function readRaw(storage: KeyValueStorage): string | null {
  try {
    return storage.getItem(AUTOSAVE_KEY);
  } catch {
    return null;
  }
}

/**
 * 保存済みの編集中ゲームを読み込む。なければ・読めなければ null
 * 編集途中のデータは参照エラー等を含みうるため、構造が読めれば検査エラーがあっても復元する
 */
export function loadDraft(storage: KeyValueStorage): { game: GameDefinition; savedAt: number } | null {
  return parseDraft(readRaw(storage));
}

function parseDraft(raw: string | null): { game: GameDefinition; savedAt: number } | null {
  if (!raw) return null;

  let payload: Partial<AutosavePayload>;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null) return null;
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

export interface AutosaveOptions {
  /** 別のタブで保存データが変わったと分かったとき (解決するまで1回だけ呼ぶ) */
  onConflict?: () => void;
}

/** 自動保存の操作。関数として呼ぶと監視を解除する */
export interface Autosave {
  (): void;
  /**
   * 保存データが、このタブの知らないものに変わっていないか調べる。変わっていれば自動保存を止めて true を返す
   * (window の storage イベントを受けたときに呼ぶ)
   */
  checkConflict(): boolean;
  /**
   * 衝突の解決1: 保存されている最新の内容を読み込んで、自動保存を再開する
   * 読めなければ何も変えずに false (自動保存は止めたまま)
   */
  loadLatest(): boolean;
  /**
   * 衝突の解決2: このタブの内容で上書きして、自動保存を再開する
   * 保存できなければ false (それでも再開はする。次に変更したときにまた保存を試みる)
   */
  keepMine(): boolean;
}

/**
 * ゲームデータが変わるたび、最後の変更から delayMs 後に自動保存する
 * 戻り値の関数で監視を解除する (保留中の保存はその場で書き出す)
 *
 * 保存データは1本だけなので、ほかのタブが保存した内容を黙って上書きしないように、書く直前に
 * 「自分が最後に読んだ・書いたもの」と比べる。違えば保存を止め、どちらを使うか選ばれるまで書かない (2026-12-26)
 */
export function attachAutosave(
  store: EditorStore,
  storage: KeyValueStorage,
  delayMs = 500,
  options: AutosaveOptions = {}
): Autosave {
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** 自分が最後に読んだ・書いた保存データ */
  let known = readRaw(storage);
  let conflict = false;
  let detached = false;
  /** 最新の内容を読み込んでいる間 (その変更は保存しない。保存すると相手のタブに衝突を起こす) */
  let loading = false;

  const cancelTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const checkConflict = (): boolean => {
    if (conflict) return true;
    const current = readRaw(storage);
    if (current === null || current === known) return false;
    conflict = true;
    cancelTimer();
    if (!detached) options.onConflict?.();
    return true;
  };

  /** 確かめずに書く。書けたら、それを自分の知っている保存データにする */
  const write = (): boolean => {
    const now = Date.now();
    const raw = writeDraft(storage, store.getState().game, now);
    if (raw === null) return false;
    known = raw;
    store.getState().markSaved(now);
    return true;
  };

  const flush = () => {
    timer = null;
    if (!checkConflict()) write();
  };

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.game === prev.game || conflict || loading) return;
    cancelTimer();
    timer = setTimeout(flush, delayMs);
  });

  const detach = () => {
    unsubscribe();
    detached = true;
    if (timer !== null) {
      cancelTimer();
      flush();
    }
  };

  return Object.assign(detach, {
    checkConflict,
    loadLatest: (): boolean => {
      const raw = readRaw(storage);
      const draft = parseDraft(raw);
      if (!draft) return false;
      cancelTimer();
      loading = true;
      try {
        store.getState().loadGame(draft.game);
      } finally {
        loading = false;
      }
      store.getState().markSaved(draft.savedAt);
      known = raw;
      conflict = false;
      return true;
    },
    keepMine: (): boolean => {
      cancelTimer();
      const current = readRaw(storage);
      const saved = write();
      if (!saved) known = current;
      conflict = false;
      return saved;
    },
  });
}
