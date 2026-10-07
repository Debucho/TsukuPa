import { describe, it, expect, vi, afterEach } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import {
  attachAutosave,
  AUTOSAVE_KEY,
  createEditorStore,
  createEmptyGame,
  describeReferences,
  findReferences,
  generateId,
  HISTORY_LIMIT,
  issuesAt,
  loadDraft,
  saveDraft,
  type KeyValueStorage,
} from "../src/editor/store/index.js";

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("編集データ管理: 基本操作", () => {
  it("空のゲームはスキーマ検査を通る", () => {
    const store = createEditorStore();
    expect(store.getState().issues).toEqual([]);
  });

  it("アイテムを追加すると接頭辞付きの重複しないIDが振られる", () => {
    const store = createEditorStore();
    const a = store.getState().addItem("counters");
    const b = store.getState().addItem("counters");
    expect(a).toMatch(/^cnt_[0-9a-z]{5}$/);
    expect(b).not.toBe(a);
    expect(store.getState().game.counters.map((c) => c.id)).toEqual([a, b]);
  });

  it("generateId は使用済みIDを避ける", () => {
    const seq = [0, 0, 0.5];
    const id = generateId("objects", ["obj_00000"], () => seq.shift() ?? 0.9);
    expect(id).not.toBe("obj_00000");
  });

  it("スプライトとオブジェクトを追加して変更・複製・並べ替え・削除できる", () => {
    const store = createEditorStore();
    const s = store.getState();
    const spr = s.addItem("sprites");
    const obj = store.getState().addItem("objects", { name: "プレイヤー" });
    expect(store.getState().game.objects[0]?.spriteId).toBe(spr);

    store.getState().updateItem("objects", obj, { x: 100 });
    expect(store.getState().game.objects[0]?.x).toBe(100);

    const copy = store.getState().duplicateItem("objects", obj);
    expect(copy).not.toBeNull();
    expect(store.getState().game.objects.map((o) => o.name)).toEqual(["プレイヤー", "プレイヤーのコピー"]);

    store.getState().moveItem("objects", 1, 0);
    expect(store.getState().game.objects[0]?.id).toBe(copy);

    store.getState().removeItem("objects", obj);
    expect(store.getState().game.objects.map((o) => o.id)).toEqual([copy]);
    expect(store.getState().issues).toEqual([]);
  });

  it("元のゲームデータ (サンプル) は書き換えない", () => {
    const store = createEditorStore(watermelonBashGame);
    store.getState().updateMetadata({ title: "かえた" });
    expect(watermelonBashGame.metadata.title).not.toBe("かえた");
  });

  it("削除で選択中のアイテムなら選択を外す", () => {
    const store = createEditorStore();
    const id = store.getState().addItem("counters");
    store.getState().select({ collection: "counters", id });
    store.getState().removeItem("counters", id);
    expect(store.getState().selection).toBeNull();
  });
});

describe("編集データ管理: 取り消し・やり直し", () => {
  it("取り消しとやり直しで状態が行き来する", () => {
    const store = createEditorStore();
    store.getState().updateMetadata({ title: "A" });
    store.getState().updateMetadata({ title: "B" });

    store.getState().undo();
    expect(store.getState().game.metadata.title).toBe("A");
    store.getState().undo();
    expect(store.getState().game.metadata.title).toBe("あたらしいゲーム");
    store.getState().redo();
    expect(store.getState().game.metadata.title).toBe("A");
  });

  it("新しい変更をするとやり直し履歴は消える", () => {
    const store = createEditorStore();
    store.getState().updateMetadata({ title: "A" });
    store.getState().undo();
    store.getState().updateMetadata({ title: "C" });
    store.getState().redo();
    expect(store.getState().game.metadata.title).toBe("C");
  });

  it("同じ coalesceKey の連続変更は1回の取り消しで戻る", () => {
    const store = createEditorStore();
    const id = store.getState().addItem("counters");
    for (let v = 1; v <= 60; v++) {
      store.getState().updateItem("counters", id, { initialValue: v }, { coalesceKey: "drag" });
    }
    store.getState().endCoalesce();
    store.getState().updateItem("counters", id, { initialValue: 5 }, { coalesceKey: "drag" });

    expect(store.getState().past.length).toBe(3); // 追加 / ドラッグ1回目 / ドラッグ2回目
    store.getState().undo();
    expect(store.getState().game.counters[0]?.initialValue).toBe(60);
    store.getState().undo();
    expect(store.getState().game.counters[0]?.initialValue).toBe(0);
  });

  it("変化のない変更は履歴に積まない", () => {
    const store = createEditorStore();
    store.getState().updateMetadata({ title: "あたらしいゲーム" });
    expect(store.getState().past.length).toBe(0);
  });

  it(`履歴は最大 ${HISTORY_LIMIT} 件`, () => {
    const store = createEditorStore();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) {
      store.getState().updateMetadata({ description: `d${i}` });
    }
    expect(store.getState().past.length).toBe(HISTORY_LIMIT);
  });

  it("loadGame は履歴をリセットする", () => {
    const store = createEditorStore();
    store.getState().updateMetadata({ title: "A" });
    store.getState().loadGame(dodgeRockGame);
    expect(store.getState().past).toEqual([]);
    store.getState().undo();
    expect(store.getState().game.metadata.id).toBe(dodgeRockGame.metadata.id);
  });
});

describe("編集データ管理: 参照と入力チェック", () => {
  it("参照されているカウンタの参照箇所を列挙し、確認文言を作る", () => {
    const sites = findReferences(watermelonBashGame, "counters", "cnt_clicks");
    // クリックで加算 + ヒビ2段階 + クリア判定 の4イベント
    expect(new Set(sites.map((s) => s.ownerId)).size).toBe(4);
    expect(describeReferences(sites)).toBe("イベント4件で使われています");
  });

  it("参照のないアイテムは確認文言なし", () => {
    const store = createEditorStore();
    const id = store.getState().addItem("counters");
    expect(describeReferences(findReferences(store.getState().game, "counters", id))).toBeNull();
  });

  it("スプライトはオブジェクトからの参照、効果音は勝敗ルールからの参照も拾う", () => {
    expect(describeReferences(findReferences(dodgeRockGame, "sprites", "spr_rock"))).toBe(
      "オブジェクト3件で使われています"
    );
    const se = findReferences(dodgeRockGame, "soundEffects", "se_boom");
    expect(describeReferences(se)).toBe("イベント3件・勝敗ルールで使われています");
  });

  it("参照されているものを削除するとエラーとして表示され、取り消すと消える", () => {
    const store = createEditorStore(watermelonBashGame);
    store.getState().removeItem("counters", "cnt_clicks");
    const issues = store.getState().issues;
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((i) => i.message.includes("cnt_clicks"))).toBe(true);

    store.getState().undo();
    expect(store.getState().issues).toEqual([]);
  });

  it("issuesAt で場所ごとの指摘を取り出せる", () => {
    const store = createEditorStore();
    const id = store.getState().addItem("objects"); // スプライトがないので spriteId が空
    const objIssues = issuesAt(store.getState().issues, ["objects", 0]);
    expect(objIssues.length).toBeGreaterThan(0);
    expect(store.getState().game.objects[0]?.id).toBe(id);
  });
});

describe("編集データ管理: 自動保存", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("保存したゲームを読み込める", () => {
    const storage = memoryStorage();
    expect(saveDraft(storage, dodgeRockGame, 123)).toBe(true);
    const loaded = loadDraft(storage);
    expect(loaded?.savedAt).toBe(123);
    expect(loaded?.game).toEqual(dodgeRockGame);
  });

  it("エラーを含む編集途中のゲームも復元できる", () => {
    const storage = memoryStorage();
    const broken = structuredClone(watermelonBashGame);
    broken.counters = [];
    saveDraft(storage, broken);
    expect(loadDraft(storage)?.game.counters).toEqual([]);
  });

  it("壊れたデータ・別バージョン・空は null", () => {
    const storage = memoryStorage();
    expect(loadDraft(storage)).toBeNull();
    storage.setItem(AUTOSAVE_KEY, "{not json");
    expect(loadDraft(storage)).toBeNull();
    storage.setItem(AUTOSAVE_KEY, JSON.stringify({ version: 999, game: createEmptyGame() }));
    expect(loadDraft(storage)).toBeNull();
    storage.setItem(AUTOSAVE_KEY, JSON.stringify({ version: 1, game: { metadata: {} } }));
    expect(loadDraft(storage)).toBeNull();
  });

  it("ストレージが使えなくても例外にしない", () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(saveDraft(broken, createEmptyGame())).toBe(false);
    expect(loadDraft(broken)).toBeNull();
  });

  it("最後の変更から 0.5 秒後に1回だけ保存し、保存時刻を記録する", () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const store = createEditorStore();
    const detach = attachAutosave(store, storage, 500);

    store.getState().updateMetadata({ title: "A" });
    vi.advanceTimersByTime(300);
    store.getState().updateMetadata({ title: "B" });
    vi.advanceTimersByTime(300);
    expect(storage.data.has(AUTOSAVE_KEY)).toBe(false);

    vi.advanceTimersByTime(200);
    expect(loadDraft(storage)?.game.metadata.title).toBe("B");
    expect(store.getState().savedAt).not.toBeNull();

    // 選択だけの変更では保存しない
    storage.data.clear();
    store.getState().select({ collection: "objects", id: "x" });
    vi.advanceTimersByTime(1000);
    expect(storage.data.has(AUTOSAVE_KEY)).toBe(false);

    // 解除時に保留中の保存を書き出す
    store.getState().updateMetadata({ title: "C" });
    detach();
    expect(loadDraft(storage)?.game.metadata.title).toBe("C");
  });
});
