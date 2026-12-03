import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { buildShareHash, compressGameToUrlSafe, encodeShareHash } from "../src/serializer/index.js";
import { buildShareUrl, exportFileName, parseGameJson, serializeGameJson } from "../src/editor/io/gameFiles.js";
import { describeIssueLocation, selectionForPath, tabForPath } from "../src/editor/issueLocation.js";
import { isTextInputTarget, matchShortcut } from "../src/editor/shortcuts.js";
import { loadSharedMode, resolveInitialMode } from "../src/appMode.js";
import { createEditorStore } from "../src/editor/store/store.js";

const key = (k: string, mods: Partial<{ ctrl: boolean; meta: boolean; shift: boolean; alt: boolean }> = {}) => ({
  key: k,
  ctrlKey: mods.ctrl ?? false,
  metaKey: mods.meta ?? false,
  shiftKey: mods.shift ?? false,
  altKey: mods.alt ?? false,
});

describe("JSONの読み込み・書き出し", () => {
  it("書き出したJSONを読み込むと元に戻る", () => {
    const result = parseGameJson(serializeGameJson(dodgeRockGame));
    expect(result).toEqual({ ok: true, game: dodgeRockGame });
  });

  it("エラーを含むゲームも構造が読めれば読み込む", () => {
    const broken = structuredClone(watermelonBashGame);
    broken.counters = [];
    const result = parseGameJson(JSON.stringify(broken));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.game.counters).toEqual([]);
  });

  it("JSONでない・ゲームの形でないものは理由付きで断る", () => {
    const notJson = parseGameJson("{oops");
    expect(notJson.ok).toBe(false);
    if (!notJson.ok) expect(notJson.error).toContain("JSON");

    const notGame = parseGameJson(JSON.stringify({ hello: "world" }));
    expect(notGame.ok).toBe(false);
    if (!notGame.ok) expect(notGame.error).toContain("ゲームデータの形");
  });

  it("書き出しファイル名はタイトルから作り、使えない文字を置き換える", () => {
    const game = structuredClone(watermelonBashGame);
    game.metadata.title = "スイカ/割り: 決定版";
    expect(exportFileName(game)).toBe("スイカ_割り_決定版.json");
  });
});

describe("共有URL", () => {
  it("ページURLの # 以降を差し替えて #g= を付ける", async () => {
    const url = await buildShareUrl(dodgeRockGame, "https://example.com/app/?x=1#old");
    expect(url).toBe(`https://example.com/app/?x=1${await encodeShareHash(dodgeRockGame)}`);
  });

  it("エラーがあるゲームは共有URLを作らない", async () => {
    const broken = structuredClone(watermelonBashGame);
    broken.counters = [];
    expect(await buildShareUrl(broken, "https://example.com/")).toBeNull();
  });
});

describe("起動時の画面", () => {
  it("共有URLは、まず読み込み中にしてから、プレイヤー画面でそのゲームを開く", async () => {
    for (const hash of [await encodeShareHash(dodgeRockGame), buildShareHash(dodgeRockGame)]) {
      expect(resolveInitialMode(hash)).toEqual({ mode: "loading", hash });
      const mode = await loadSharedMode(hash);
      expect(mode.mode).toBe("player");
      if (mode.mode === "player") expect(mode.game?.metadata.id).toBe(dodgeRockGame.metadata.id);
    }
  });

  it("旧形式の #<圧縮データ> もプレイヤー画面で開く", async () => {
    expect((await loadSharedMode(`#${compressGameToUrlSafe(dodgeRockGame)}`)).mode).toBe("player");
  });

  it("ハッシュなしはエディタ", () => {
    expect(resolveInitialMode("")).toEqual({ mode: "editor" });
    expect(resolveInitialMode("#")).toEqual({ mode: "editor" });
  });

  it("壊れた共有URLはエディタを開いてお知らせを出す", async () => {
    for (const hash of ["#game=broken-data", "#g=AAAA"]) {
      const mode = await loadSharedMode(hash);
      expect(mode.mode).toBe("editor");
      if (mode.mode === "editor") expect(mode.notice).toContain("共有URL");
    }
  });
});

describe("エラーの場所 → タブ・選択・表示名", () => {
  it("場所ごとに移るタブが決まる", () => {
    expect(tabForPath(["metadata", "title"])).toBe("settings");
    expect(tabForPath(["rules", "timeUpRule", "counterId"])).toBe("settings");
    expect(tabForPath(["objects", 0, "spriteId"])).toBe("objects");
    expect(tabForPath(["counters", 1, "min"])).toBe("logic"); // 2026-11-17 カウンタはロジックタブへ
    expect(tabForPath(["events", 2, "actions", 0])).toBe("logic");
    expect(tabForPath(["assets", "sprites", 0, "frames"])).toBe("sprites");
    expect(tabForPath(["assets", "soundEffects", 0])).toBe("sound");
    expect(tabForPath(["assets", "bgm", "bpm"])).toBe("bgm");
    expect(tabForPath([])).toBe("settings");
  });

  it("アイテムの中のエラーはそのアイテムを選択し、名前で表示する", () => {
    const path = ["events", 1, "actions", 1, "counterId"];
    expect(selectionForPath(watermelonBashGame, path)).toEqual({
      collection: "events",
      id: watermelonBashGame.events[1]!.id,
    });
    expect(describeIssueLocation(watermelonBashGame, path)).toBe(`イベント「${watermelonBashGame.events[1]!.name}」`);
    expect(describeIssueLocation(watermelonBashGame, ["assets", "sprites", 0])).toBe(
      `スプライト「${watermelonBashGame.assets.sprites[0]!.name}」`
    );
    expect(describeIssueLocation(watermelonBashGame, ["counters", 0])).toBe(
      `カウンタ「${watermelonBashGame.counters[0]!.label}」`
    );
  });

  it("アイテム単位でない場所は選択なし・区分名で表示する", () => {
    expect(selectionForPath(watermelonBashGame, ["metadata", "title"])).toBeNull();
    expect(describeIssueLocation(watermelonBashGame, ["metadata", "title"])).toBe("基本設定");
    expect(describeIssueLocation(watermelonBashGame, ["rules", "clearSoundId"])).toBe("勝敗ルール");
    expect(describeIssueLocation(watermelonBashGame, ["objects", 99])).toBe("オブジェクト");
  });

  it("実際の削除エラーの場所から、該当イベントへ移れる", () => {
    const store = createEditorStore(watermelonBashGame);
    store.getState().removeItem("counters", "cnt_clicks");
    const issue = store.getState().issues[0]!;
    expect(tabForPath(issue.path)).toBe("logic");
    expect(selectionForPath(store.getState().game, issue.path)?.collection).toBe("events");
  });
});

describe("取り消し・やり直しのキー操作", () => {
  it("Ctrl/⌘+Z は取り消し、Shift 付きと Ctrl+Y はやり直し", () => {
    expect(matchShortcut(key("z", { ctrl: true }), false)).toBe("undo");
    expect(matchShortcut(key("z", { meta: true }), false)).toBe("undo");
    expect(matchShortcut(key("Z", { ctrl: true, shift: true }), false)).toBe("redo");
    expect(matchShortcut(key("y", { ctrl: true }), false)).toBe("redo");
  });

  it("修飾キーなし・Alt 付き・文字入力欄の中では反応しない", () => {
    expect(matchShortcut(key("z"), false)).toBeNull();
    expect(matchShortcut(key("z", { ctrl: true, alt: true }), false)).toBeNull();
    expect(matchShortcut(key("z", { ctrl: true }), true)).toBeNull();
    expect(matchShortcut(key("s", { ctrl: true }), false)).toBeNull();
  });

  it("文字入力欄の判定", () => {
    expect(isTextInputTarget({ tagName: "INPUT", type: "text" } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: "TEXTAREA" } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: "INPUT", type: "checkbox" } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget({ tagName: "BUTTON" } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget(null)).toBe(false);
  });
});
