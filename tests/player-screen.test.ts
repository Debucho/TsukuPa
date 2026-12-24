import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import { App } from "../src/App.js";
import { ControlPanel } from "../src/runtime/components/ControlPanel.js";
import { DebugHUD } from "../src/runtime/components/DebugHUD.js";
import { SlideModal } from "../src/runtime/components/SlideModal.js";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { SHARE_DIALOG_NOTICE } from "../src/editor/fields/notices.js";
import { MAX_GAME_DATA_LENGTH } from "../src/serializer/index.js";
import {
  GAME_FILE_MESSAGES,
  JSON_INPUT_MESSAGES,
  TOO_LARGE_MESSAGE,
  parsePlayableGame,
} from "../src/sharing/game-file.js";
import type { GameState } from "../src/runtime/types.js";

// 「コピーしました」と JSON の窓は押すまで描かれないので、初期値が false の状態を「true」にできるようにする
const opened = vi.hoisted(() => ({ value: false }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useState = (initial: unknown) => actual.useState(initial === false && opened.value ? true : initial);
  return { ...actual, default: { ...actual, useState }, useState };
});

const noop = () => {};

/** エンジンは作るときに描画用の canvas を用意するので、DOM のない環境では見せかけを置く */
function renderApp(props: React.ComponentProps<typeof App> = {}): string {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
  try {
    return renderToString(React.createElement(App, props));
  } finally {
    vi.unstubAllGlobals();
  }
}

function renderPanel(over: Record<string, unknown> = {}, open = false): string {
  opened.value = open;
  try {
    return renderToString(
      React.createElement(ControlPanel, {
        currentGameId: "watermelon",
        onSelectGame: noop,
        onReplay: noop,
        isPaused: false,
        onTogglePause: noop,
        showHitboxes: false,
        onToggleHitboxes: noop,
        muted: false,
        onToggleMute: noop,
        autoReplay: true,
        onToggleAutoReplay: noop,
        currentGameDef: watermelonBashGame,
        onLoadCustomGame: noop,
        onFileError: noop,
        ...over,
      })
    );
  } finally {
    opened.value = false;
  }
}

type Counters = React.ComponentProps<typeof DebugHUD>["counters"];

function renderHud(over: Partial<React.ComponentProps<typeof DebugHUD>> = {}): string {
  return renderToString(
    React.createElement(DebugHUD, {
      state: "PLAYING" as GameState,
      remainingTime: 9.4,
      totalTime: 10,
      counters: {},
      showHitboxes: false,
      isPaused: false,
      ...over,
    })
  );
}

/** 画面の文字と、読み上げ・吹き出しの属性だけを取り出す (textarea の中の JSON は除く) */
function visibleText(html: string): string {
  const attrs = [...html.matchAll(/\s(?:title|aria-label|alt|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  const text = html
    .replace(/<textarea[\s\S]*?<\/textarea>/g, " ")
    .replace(/<!--.*?-->/g, "")
    .replace(/<[^>]+>/g, " ");
  return [text, ...attrs].join(" ");
}

/** 名前として残してよい英字を除いた、残りの英単語 */
function englishWords(html: string): string[] {
  return visibleText(html).replace(/TsukuPa!|URL|JSON|MIT/g, " ").match(/[A-Za-z]{2,}/g) ?? [];
}

const buttonLabels = (html: string) =>
  [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => visibleText(m[1]!).replace(/\s+/g, " ").trim());

describe("プレイヤー画面の文言を日本語にする (案B)", () => {
  it("操作パネルに英語の表示が残っていない (ふつう・切り替えた状態・窓を開いた状態)", () => {
    for (const html of [
      renderPanel(),
      renderPanel({ isPaused: true, muted: true, showHitboxes: true }),
      renderPanel({}, true),
    ]) {
      expect(englishWords(html)).toEqual([]);
    }
  });

  it("いまのようす欄に英語の表示が残っていない (4つの状態)", () => {
    for (const state of ["READY", "PLAYING", "CLEAR", "FAIL"] as GameState[]) {
      expect(englishWords(renderHud({ state, isPaused: true, showHitboxes: true }))).toEqual([]);
    }
  });

  it("プレイヤー画面全体とスライドの窓に英語の表示が残っていない", () => {
    const app = renderApp({ onEdit: noop });
    const slides = renderToString(React.createElement(SlideModal, { isOpen: true, onClose: noop }));
    // フッターのライセンスの案内 (著作権の表示) は英語のままでよい
    expect(englishWords(app.replace(/<footer[\s\S]*<\/footer>/, ""))).toEqual([]);
    expect(englishWords(slides)).toEqual([]);
  });

  it("以前の英語や古い言い方がソースに残っていない", () => {
    const files = [
      "src/App.tsx",
      "src/runtime/components/ControlPanel.tsx",
      "src/runtime/components/DebugHUD.tsx",
      "src/runtime/components/SlideModal.tsx",
    ];
    const banned = [
      "Auto Replay", "Share URL", "Copied!", "Active Game", "Engine State", "Sample Microgames",
      "Specifications", "Engine Specification", "Active Counters", "No active counters", "Hitbox ON",
      'Resume"', 'Pause"', "Res: 480", "FPS:", "`${status}:", "適用して実行", "ゴミ分別",
    ];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const word of banned) expect(source, `${file} に ${word}`).not.toContain(word);
    }
  });

  it("アプリ内のスライド (slides.html) に以前の画面の名前が残っていない", () => {
    const slides = readFileSync("slides.html", "utf8");
    for (const word of ["ゴミ分別", "JSONモーダル", "Replay（リスタート）"]) expect(slides).not.toContain(word);
  });
});

describe("遊べないデータの案内は、ファイルと JSON の画面で分ける", () => {
  const invalid = JSON.stringify({ ...watermelonBashGame, metadata: undefined });

  it("引数なし (ゲームファイル) は、今までの文", () => {
    expect(parsePlayableGame("{")).toEqual({
      ok: false,
      error: "ゲームファイルとして読み取れませんでした。ツクパで保存した .json ファイルか確かめてください。",
    });
    expect(parsePlayableGame(invalid)).toEqual({
      ok: false,
      error: "このファイルのゲームには直すところがあるため、遊べません。送ってくれた人に知らせてください。",
    });
    expect(parsePlayableGame("{", GAME_FILE_MESSAGES)).toEqual(parsePlayableGame("{"));
  });

  it("JSON の画面は、自分で入力した人向けの文", () => {
    expect(parsePlayableGame("", JSON_INPUT_MESSAGES)).toEqual({
      ok: false,
      error: "JSONとして読み取れませんでした。書き方を確かめてください。",
    });
    expect(parsePlayableGame(invalid, JSON_INPUT_MESSAGES)).toEqual({
      ok: false,
      error: "入力したデータに直すところがあるため、遊べません。内容を確かめてください。",
    });
  });

  it("1MB を超えるデータは、どちらも同じ文。ちょうど 1MB は大きさでは弾かない", () => {
    for (const messages of [GAME_FILE_MESSAGES, JSON_INPUT_MESSAGES]) {
      expect(parsePlayableGame(" ".repeat(MAX_GAME_DATA_LENGTH + 1), messages)).toEqual({ ok: false, error: TOO_LARGE_MESSAGE });
      expect(parsePlayableGame(" ".repeat(MAX_GAME_DATA_LENGTH), messages)).toEqual({ ok: false, error: messages.unreadable });
    }
  });

  it("正しいデータは、JSON の画面の文を渡しても遊べる", () => {
    expect(parsePlayableGame(JSON.stringify(watermelonBashGame), JSON_INPUT_MESSAGES).ok).toBe(true);
  });
});

describe("プレイヤー画面の操作パネル", () => {
  it("ボタンが決めた順に並び、当たり判定と JSON は「くわしい人向け」にたたむ", () => {
    const html = renderPanel();
    const order = [
      "サンプルゲーム", "スイカ割り", "ゴミ箱シュート", "メテオ回避", "最初から", "一時停止", "音あり",
      "おわったら もう一度", "URLをコピー", "ファイルから開く", "くわしい人向け", "当たり判定", "JSONを見る・直す",
    ];
    const at = order.map((w) => visibleText(html).indexOf(w));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));

    const details = html.match(/<details[^>]*>[\s\S]*<\/details>/)![0];
    expect(details).not.toMatch(/<details[^>]*\sopen/);
    expect(buttonLabels(details)).toEqual(["当たり判定", "JSONを見る・直す"]);
  });

  it("サンプルの説明文", () => {
    const text = visibleText(renderPanel());
    for (const desc of ["クリックをくり返して割る", "ドラッグして入れる", "10秒よけきろう"]) expect(text).toContain(desc);
  });

  it("一時停止・消音の状態で名前が変わる", () => {
    expect(buttonLabels(renderPanel({ isPaused: true, muted: true }))).toEqual(
      expect.arrayContaining(["再開", "消音中"])
    );
  });

  it("スライドのボタンは操作パネルに無く、ヘッダーの「しくみの説明」だけ", () => {
    expect(visibleText(renderPanel())).not.toMatch(/スライド|しくみ/);
    const app = renderApp();
    expect(buttonLabels(app).filter((l) => /スライド|しくみ/.test(l))).toEqual(["しくみの説明"]);
  });

  it("コピー後の文と JSON の窓の文", () => {
    const text = visibleText(renderPanel({}, true));
    for (const w of ["コピーしました", "ゲームのデータ（JSON）", "このデータで遊ぶ", "閉じる"]) expect(text).toContain(w);
  });

  it("共有の注意書きは、コピーする前は出さず、コピーしたあとはエディタの共有ダイアログと同じ文を出す", () => {
    expect(renderPanel()).not.toContain(SHARE_DIALOG_NOTICE);
    expect(renderPanel({}, true)).toContain(SHARE_DIALOG_NOTICE);
  });

  it("画面の説明文と、遊んでいるゲームの欄 (解像度と FPS の枠は無い)", () => {
    const text = visibleText(renderApp());
    expect(text).toContain("遊んでいるゲーム");
    expect(text).toContain("音を出すには、まずゲーム画面を一度クリックしてください。");
    expect(text).not.toMatch(/480|60\s*\(Fixed\)/);
  });
});

describe("いまのようす欄 (プレイヤー画面とテストプレイで共用)", () => {
  it("状態・残り時間・一時停止・当たり判定の文", () => {
    const labels: Record<GameState, string> = { READY: "じゅんび", PLAYING: "プレイ中", CLEAR: "クリア！", FAIL: "ミス…" };
    for (const [state, label] of Object.entries(labels)) {
      expect(visibleText(renderHud({ state: state as GameState }))).toContain(label);
    }
    const text = visibleText(renderHud({ isPaused: true, showHitboxes: true })).replace(/\s+/g, " ");
    for (const w of ["いまのようす", "のこり 9.4秒", "一時停止中", "当たり判定を表示中"]) expect(text).toContain(w);
    const off = visibleText(renderHud());
    expect(off).not.toContain("一時停止中");
    expect(off).not.toContain("当たり判定");
  });

  it("のこり時間の境界 (10秒と0秒)", () => {
    expect(visibleText(renderHud({ remainingTime: 10 }))).toContain("10.0秒");
    expect(visibleText(renderHud({ remainingTime: 0 }))).toContain("0.0秒");
  });

  it("カウンタが無いゲームでは欄を出さない", () => {
    expect(visibleText(renderHud())).not.toContain("カウンタ");
  });

  it("カウンタは値だけを出し、範囲は出さない。長い名前は「…」で切れる指定で、全文は吹き出しに出す", () => {
    const label = "とてもながいなまえのカウンタ".repeat(3);
    const counters: Counters = { cnt_a: { value: 3, label, min: 0, max: 77 }, cnt_b: { value: 0, label: "", min: 0, max: 10 } };
    const html = renderHud({ counters });
    expect(visibleText(html)).toContain("カウンタ");
    expect(visibleText(html)).not.toMatch(/~|77/);
    expect(html).toContain(`title="${label}"`);
    expect(html).toMatch(new RegExp(`<span class="[^"]*truncate[^"]*" title="${label}"`));
    // 名前が空なら ID を出す
    expect(html).toContain('title="cnt_b"');
  });
});
