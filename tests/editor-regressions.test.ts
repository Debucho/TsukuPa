import { afterEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { encodeShareHash } from "../src/serializer/index.js";
import { createEditorStore, validateGame } from "../src/editor/store/index.js";
import { EditorStoreContext } from "../src/editor/store/hooks.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { shareUrlLength } from "../src/editor/tabs/sprites/spriteActions.js";
import { SpritesTab } from "../src/editor/tabs/sprites/SpritesTab.js";
import { TabErrorBoundary } from "../src/editor/layout/TabErrorBoundary.js";

afterEach(() => vi.unstubAllGlobals());

/**
 * ドット絵タブを文字列に描画する
 * サーバー描画では zustand が「最初の状態」を読むので、選択などを反映した「いまの状態」を読ませる
 * 試し再生の縮小画像は描画中にキャンバスを作るので、Node に無いキャンバスを最小限の偽物で補う
 */
function renderSpritesTab(store: ReturnType<typeof createEditorStore>): string {
  store.getInitialState = store.getState;
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null, toDataURL: () => "" }) });
  return renderToString(React.createElement(EditorStoreContext.Provider, { value: store }, React.createElement(SpritesTab)));
}

/** スプライトの名前を空にしたサンプル (入力のエラーがある状態) */
function gameWithEmptySpriteName() {
  const game = structuredClone(watermelonBashGame);
  game.assets.sprites[0]!.name = "";
  return game;
}

describe("バグ#001: スプライト名を空にするとドット絵タブが消える", () => {
  it("原因: 共有URLの作成はスキーマ検査に通らないゲームで例外を投げる", async () => {
    await expect(encodeShareHash(gameWithEmptySpriteName())).rejects.toThrow();
  });

  it("共有URLの長さの目安は、エラーがあっても例外を投げずに出す", async () => {
    const page = "http://localhost:3000/editor";
    const valid = structuredClone(watermelonBashGame);
    expect(await shareUrlLength(valid, `${page}#game=old`)).toBe(page.length + (await encodeShareHash(valid)).length);
    const invalid = gameWithEmptySpriteName();
    const estimate = await shareUrlLength(invalid, page);
    expect(estimate).toBeGreaterThan(page.length);
    // 名前が数文字違うだけなので、元の長さとほぼ同じになる
    expect(Math.abs(estimate - (await shareUrlLength(valid, page)))).toBeLessThan(200);
  });

  it("名前が空のスプライトを選んでいても、ドット絵タブを描画できる（エラーは一覧に残る）", () => {
    const game = gameWithEmptySpriteName();
    const store = createEditorStore(game);
    store.getState().select({ collection: "sprites", id: game.assets.sprites[0]!.id });
    expect(store.getState().issues.map(issueMessage)).toContain("名前を入力してください");

    const html = renderSpritesTab(store);
    expect(html).toContain("ドット絵");
    expect(html).toContain("共有URLの長さの目安");
    expect(html).toContain("32×32のキャンバス");
  });

  it("ほかの項目のエラー（タイトルが空）があっても、ドット絵タブを描画できる", () => {
    const game = structuredClone(watermelonBashGame);
    game.metadata.title = "";
    expect(validateGame(game).length).toBeGreaterThan(0);
    const store = createEditorStore(game);
    const html = renderSpritesTab(store);
    expect(html).toContain("共有URLの長さの目安");
  });
});

describe("タブの表示中の例外", () => {
  it("例外が起きたタブは、エディタ全体を消さずに案内と「もう一度表示する」を出す", () => {
    const boundary = new TabErrorBoundary({ children: React.createElement("p", null, "中身") });
    expect(renderToString(boundary.render() as React.ReactElement)).toContain("中身");

    boundary.state = TabErrorBoundary.getDerivedStateFromError(new Error("boom"));
    const html = renderToString(boundary.render() as React.ReactElement);
    expect(html).toContain("この画面を表示できませんでした");
    expect(html).toContain("もう一度表示する");
    expect(html).not.toContain("中身");
  });
});
