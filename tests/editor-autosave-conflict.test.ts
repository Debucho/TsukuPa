import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  attachAutosave,
  AUTOSAVE_KEY,
  createEditorStore,
  loadDraft,
  saveDraft,
  type KeyValueStorage,
} from "../src/editor/store/index.js";

function memoryStorage() {
  const data = new Map<string, string>();
  const storage = {
    writes: 0,
    failGet: false,
    failSet: false,
    getItem(k: string) {
      if (storage.failGet) throw new Error("blocked");
      return data.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      if (storage.failSet) throw new Error("quota");
      storage.writes++;
      data.set(k, v);
    },
  };
  return storage satisfies KeyValueStorage;
}

/** 同じ保存先を開いた「タブ」 */
function openTab(storage: KeyValueStorage) {
  const store = createEditorStore(loadDraft(storage)?.game);
  const onConflict = vi.fn();
  const autosave = attachAutosave(store, storage, 500, { onConflict });
  const setTitle = (title: string) => store.getState().updateMetadata({ title });
  const setAuthor = (author: string) => store.getState().updateMetadata({ author });
  const metadata = () => store.getState().game.metadata;
  return { store, autosave, onConflict, setTitle, setAuthor, metadata };
}

const saved = (storage: KeyValueStorage) => loadDraft(storage)!.game.metadata;
const wait = () => vi.advanceTimersByTime(600);

/** タブA・Bを開き、Bがタイトルを保存したあと、Aが作者名を変えたところ */
function conflicted() {
  const storage = memoryStorage();
  saveDraft(storage, createEditorStore().getState().game);
  const a = openTab(storage);
  const b = openTab(storage);
  b.setTitle("Bのタイトル");
  wait();
  a.setAuthor("Aさん");
  wait();
  return { storage, a, b };
}

describe("自動保存: 別のタブとの衝突", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("片方の変更が黙って消えず、知らせるのは1回だけ", () => {
    const { storage, a } = conflicted();
    expect(saved(storage).title).toBe("Bのタイトル");
    expect(a.onConflict).toHaveBeenCalledTimes(1);
    a.setAuthor("Aさん2");
    wait();
    expect(a.autosave.checkConflict()).toBe(true);
    expect(a.onConflict).toHaveBeenCalledTimes(1);
  });

  it("保存データがない状態から2つ開いても、後から書くほうが気づく", () => {
    const storage = memoryStorage();
    const a = openTab(storage);
    const b = openTab(storage);
    b.setTitle("B");
    wait();
    a.setAuthor("A");
    wait();
    expect(saved(storage).title).toBe("B");
    expect(a.onConflict).toHaveBeenCalledTimes(1);
  });

  it("このタブが何も変えていなくても、checkConflict で気づく", () => {
    const storage = memoryStorage();
    saveDraft(storage, createEditorStore().getState().game);
    const a = openTab(storage);
    const b = openTab(storage);
    expect(a.autosave.checkConflict()).toBe(false);
    b.setTitle("B");
    wait();
    expect(a.autosave.checkConflict()).toBe(true);
    expect(a.onConflict).toHaveBeenCalledTimes(1);
  });

  it("自分の保存や、保存データが消されただけでは衝突にしない", () => {
    const storage = memoryStorage();
    const a = openTab(storage);
    a.setTitle("1");
    wait();
    a.setTitle("2");
    wait();
    expect(a.autosave.checkConflict()).toBe(false);
    expect(saved(storage).title).toBe("2");
    storage.getItem = () => null;
    expect(a.autosave.checkConflict()).toBe(false);
  });

  it("衝突している間は、保存も解除のときの書き出しもしない", () => {
    const { storage, a } = conflicted();
    const writes = storage.writes;
    a.setAuthor("まだ書かない");
    wait();
    a.autosave();
    expect(storage.writes).toBe(writes);
    expect(saved(storage).title).toBe("Bのタイトル");
  });

  it("保留中の変更がある状態で解除しても、相手の内容は上書きせず、知らせも呼ばない", () => {
    const storage = memoryStorage();
    saveDraft(storage, createEditorStore().getState().game);
    const a = openTab(storage);
    const b = openTab(storage);
    b.setTitle("B");
    wait();
    a.setAuthor("A");
    a.autosave();
    expect(saved(storage).title).toBe("B");
    expect(a.onConflict).not.toHaveBeenCalled();
  });

  it("最新の内容を読み込むと、書き込まずに再開し、そのあとの変更は保存する", () => {
    const { storage, a, b } = conflicted();
    const writes = storage.writes;
    expect(a.autosave.loadLatest()).toBe(true);
    wait();
    expect(storage.writes).toBe(writes);
    expect(a.metadata().title).toBe("Bのタイトル");
    expect(a.metadata().author).not.toBe("Aさん");
    expect(a.store.getState().past).toEqual([]);
    expect(a.store.getState().savedAt).toBe(loadDraft(storage)!.savedAt);
    expect(b.autosave.checkConflict()).toBe(false);

    a.setAuthor("読み込んだあと");
    wait();
    expect(saved(storage)).toMatchObject({ title: "Bのタイトル", author: "読み込んだあと" });
  });

  it("このタブの内容で続けると上書きして再開し、相手のタブが衝突に気づく", () => {
    const { storage, a, b } = conflicted();
    expect(a.autosave.keepMine()).toBe(true);
    expect(saved(storage).author).toBe("Aさん");
    expect(saved(storage).title).not.toBe("Bのタイトル");
    a.setTitle("続き");
    wait();
    expect(saved(storage).title).toBe("続き");

    expect(b.autosave.checkConflict()).toBe(true);
    expect(b.onConflict).toHaveBeenCalledTimes(1);
  });

  it("解決したあとにまた別のタブが保存したら、もう一度知らせる", () => {
    const { a, b } = conflicted();
    a.autosave.keepMine();
    b.autosave.checkConflict();
    b.autosave.keepMine();
    a.setAuthor("A3");
    wait();
    expect(a.onConflict).toHaveBeenCalledTimes(2);
  });

  it("保存データが壊れていたら loadLatest は false で、何も変えず止めたままにする", () => {
    const { storage, a } = conflicted();
    for (const broken of ["{not json", "null", "1", '{"version":1,"game":{}}']) {
      storage.setItem(AUTOSAVE_KEY, broken);
      const before = a.store.getState().game;
      expect(a.autosave.loadLatest()).toBe(false);
      expect(a.store.getState().game).toBe(before);
      expect(a.autosave.checkConflict()).toBe(true);
    }
  });

  it("getItem が例外を投げても落ちず、loadLatest は false", () => {
    const { storage, a } = conflicted();
    storage.failGet = true;
    expect(() => a.autosave.loadLatest()).not.toThrow();
    expect(a.autosave.loadLatest()).toBe(false);
  });

  it("setItem が例外を投げると keepMine は false。再開はして、次の変更でまた保存する", () => {
    const { storage, a } = conflicted();
    storage.failSet = true;
    expect(a.autosave.keepMine()).toBe(false);
    expect(a.autosave.checkConflict()).toBe(false);
    a.setAuthor("失敗中");
    expect(wait).not.toThrow();
    storage.failSet = false;
    a.setAuthor("直った");
    wait();
    expect(saved(storage).author).toBe("直った");
  });
});
