import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { buildGameFileGuideText } from "../src/editor/io/gameFiles.js";
import { EditorHeader } from "../src/editor/layout/EditorHeader.js";
import { EditorStoreContext } from "../src/editor/store/hooks.js";
import { createEditorStore } from "../src/editor/store/store.js";

// メニューは押すまで描かれないので、このファイルでは EditorHeader の開閉の状態 (初期値 false) を「開いている」にする
const menu = vi.hoisted(() => ({ open: false }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useState = (initial: unknown) => actual.useState(initial === false && menu.open ? true : initial);
  return { ...actual, default: { ...actual, useState }, useState };
});

function renderHeader(open: boolean): string {
  menu.open = open;
  return renderToString(
    React.createElement(
      EditorStoreContext.Provider,
      { value: createEditorStore(watermelonBashGame) },
      React.createElement(EditorHeader, { onPlaytest: () => {}, onShare: () => {}, onMenu: () => {} })
    )
  );
}

/** メニューの項目を、並び順に { 名前, 上に区切り線があるか } で取り出す */
function menuItems(html: string): { label: string; divider: boolean }[] {
  return [...html.matchAll(/<li role="none" class="([^"]*)"><button role="menuitem"[^>]*>([^<]*)<\/button>/g)].map((m) => ({
    label: m[2]!,
    divider: m[1]!.includes("border-t"),
  }));
}

describe("エディタのメニュー (2026-12-24)", () => {
  it("ボタンに「メニュー」の文字が画面に出る (読み上げ専用にしない)", () => {
    const html = renderHeader(false);
    expect(html).toContain("<span>メニュー</span>");
    expect(html).not.toContain("sr-only");
  });

  it("項目の名前と並びと区切り線", () => {
    expect(menuItems(renderHeader(true))).toEqual([
      { label: "もらったゲームファイルで遊ぶ", divider: false },
      { label: "新規作成", divider: true },
      { label: "サンプルから開く：スイカ割り", divider: true },
      { label: "サンプルから開く：ゴミ箱シュート", divider: false },
      { label: "サンプルから開く：メテオ回避", divider: false },
      { label: "JSONを読み込んで編集", divider: true },
      { label: "JSONを書き出す", divider: false },
      { label: "プレイヤー画面へ", divider: true },
      { label: "ライセンス", divider: false },
    ]);
  });

  it("遊び方の文が案内する項目の名前は、メニューの先頭の項目と同じ", () => {
    const first = menuItems(renderHeader(true))[0]!.label;
    expect(buildGameFileGuideText("https://debucho.github.io/TsukuPa/")).toContain(`「メニュー」から「${first}」`);
  });
});
