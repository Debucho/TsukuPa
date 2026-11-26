import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { buildShareHash } from "../src/serializer/index.js";
import { resolveInitialMode } from "../src/appMode.js";
import { SharedGameNotice } from "../src/sharing/SharedGameNotice.js";
import { REPORT_FORM_URL, isReportFormPlaceholder } from "../src/sharing/report.js";

/** オーナーが決めた文面 (docs/compliance.md 既知 #6、2026-11-26)。このまま使う */
const NOTICE_LINES = [
  "ほかの人が作ったゲームです",
  "このゲームは、ツクパを使ってだれかが作ったものです。",
  "ツクパの運営は、中身を確認していません。",
  "いやな気持ちになる内容だったら、すぐに閉じてください。",
  "問題のあるゲームを見つけたら、通報フォームから教えてください。",
  "内容を確認して、ツクパで表示しないようにすることがあります。",
];

describe("共有URLを開いた人への注意画面 (#6)", () => {
  it("共有URLから開いたゲームは「共有」として扱い、遊ぶ前に注意画面を出す", () => {
    const mode = resolveInitialMode(buildShareHash(dodgeRockGame));
    expect(mode).toMatchObject({ mode: "player", shared: true });
  });

  it("決めた文面をそのまま出し、ゲームのタイトルは出さない", () => {
    const html = renderToString(React.createElement(SharedGameNotice, { onPlay: () => {} }));
    for (const line of NOTICE_LINES) expect(html).toContain(line);
    expect(html).toContain("遊ぶ");
    for (const game of [dodgeRockGame, watermelonBashGame]) expect(html).not.toContain(game.metadata.title);
  });

  it("［通報する］は通報フォームを新しいタブで開く", () => {
    const html = renderToString(React.createElement(SharedGameNotice, { onPlay: () => {} }));
    expect(html).toMatch(new RegExp(`<a[^>]*href="${REPORT_FORM_URL.replace(/[.?]/g, "\\$&")}"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>`));
    expect(html).toContain("通報する");
  });

  it("通報フォームの URL は、差し替えるまで仮の値と分かる", () => {
    expect(isReportFormPlaceholder()).toBe(true);
    expect(isReportFormPlaceholder("https://forms.gle/abc123")).toBe(false);
  });
});

describe("サンプルのBGMの題名 (#7)", () => {
  it("ゲームのタイトルと同じ名前にする", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      expect(game.assets.bgm.title).toBe(game.metadata.title);
    }
  });
});
