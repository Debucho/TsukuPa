import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import React from "react";
import { renderToString } from "react-dom/server";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { buildShareHash, compressGameToUrlSafe, encodeShareHash, parseGameFromHash } from "../src/serializer/index.js";
import { BlocklistSchema, gameKey, isGameBlocked, isImportedGameBlocked, loadBlocklist } from "../src/sharing/blocklist.js";
import { BLOCKED_GAME_MESSAGE, BLOCKED_GAME_TITLE, BlockedGameNotice } from "../src/sharing/BlockedGameNotice.js";
import { loadSharedMode } from "../src/appMode.js";
import { parsePlayableGame } from "../src/sharing/game-file.js";
import { SharedGameNotice } from "../src/sharing/SharedGameNotice.js";
import { REPORT_FORM_URL, isReportFormPlaceholder } from "../src/sharing/report.js";
import viteConfig from "../vite.config.js";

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
  it("共有URLから開いたゲームは「共有」として扱い、遊ぶ前に注意画面を出す", async () => {
    for (const hash of [await encodeShareHash(dodgeRockGame), buildShareHash(dodgeRockGame)]) {
      expect(await loadSharedMode(hash)).toMatchObject({ mode: "player", shared: true });
    }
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

  it("通報フォームの URL はオーナーが作ったフォームで、仮の値ではない", () => {
    // 2026-12-01 にオーナーが作ったフォームへ差し替えた
    expect(isReportFormPlaceholder()).toBe(false);
    expect(REPORT_FORM_URL).toMatch(/^https:\/\/docs\.google\.com\/forms\//);
    expect(isReportFormPlaceholder("https://forms.gle/REPLACE_WITH_REPORT_FORM")).toBe(true);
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

describe("表示しないリスト (docs/blocklist-design.md)", () => {
  const okResponse = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

  it("同じゲームなら、新旧どちらの形式のURLでも同じキーになる", async () => {
    const fromNew = parseGameFromHash(buildShareHash(dodgeRockGame))!;
    const fromOld = parseGameFromHash(`#${compressGameToUrlSafe(dodgeRockGame)}`)!;
    const key = await gameKey(fromNew);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(await gameKey(fromOld)).toBe(key);
  });

  it("1文字でも変えたゲームは別のキーになる", async () => {
    const changed = structuredClone(dodgeRockGame);
    changed.metadata.title += "！";
    expect(await gameKey(changed)).not.toBe(await gameKey(dodgeRockGame));
  });

  it("リストにあるゲームだけを表示しない", async () => {
    const key = await gameKey(dodgeRockGame);
    const list = await loadBlocklist(okResponse({ version: 1, blocked: [{ sha256: key, added: "2026-12-01" }] }));
    expect(await isGameBlocked(dodgeRockGame, list)).toBe(true);
    expect(await isGameBlocked(watermelonBashGame, list)).toBe(false);
  });

  it("リストが読めないとき（通信の失敗・ファイルがない・形が違う）は止めない", async () => {
    const failed = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const notFound = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    for (const fetchFn of [failed, notFound, okResponse({ version: 2 }), okResponse({ version: 1, blocked: [{ sha256: "abc", added: "x" }] })]) {
      const list = await loadBlocklist(fetchFn);
      expect(list).toBeNull();
      expect(await isGameBlocked(dodgeRockGame, list)).toBe(false);
    }
  });

  it("サイトに置く最初のリストは空で、形が正しい", () => {
    const file = JSON.parse(readFileSync(new URL("../public/blocklist.json", import.meta.url), "utf8"));
    expect(BlocklistSchema.parse(file).blocked).toEqual([]);
  });
});

describe("ライセンスの表示", () => {
  it("配布物に入るライブラリのライセンス文と、同梱フォントのライセンス文を公開ファイルに置く", () => {
    const notices = readFileSync(new URL("../public/licenses/THIRD_PARTY_NOTICES.txt", import.meta.url), "utf8");
    for (const name of ["immer", "lucide-react", "lz-string", "react", "react-dom", "scheduler", "zod", "zustand", "tailwindcss"]) {
      expect(notices).toContain(`\n${name} `);
    }
    const ofl = readFileSync(new URL("../public/licenses/noto-sans-jp-OFL.txt", import.meta.url), "utf8");
    expect(ofl).toContain("SIL Open Font License, Version 1.1");
  });
});

describe("ゲームファイルで共有 (docs/share-url-length-design.md 案C)", () => {
  it("エディタで保存したゲームファイルを、プレイヤー画面で開ける", () => {
    const result = parsePlayableGame(JSON.stringify(dodgeRockGame, null, 2));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.game.metadata.id).toBe(dodgeRockGame.metadata.id);
  });

  it("読めないファイルや、直すところがあるゲームは開かずに案内する", () => {
    const broken = structuredClone(watermelonBashGame);
    broken.counters = [];
    for (const text of ["これはJSONではない", JSON.stringify({ hello: 1 }), JSON.stringify(broken)]) {
      const result = parsePlayableGame(text);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
    }
  });
});

describe("全範囲のコンプライアンスレビューへの対応（2026-12-04）", () => {
  const okResponse = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

  it("エディタの「JSONを読み込んで編集」も、表示しないリストにあるゲームは読み込まない", async () => {
    const key = await gameKey(dodgeRockGame);
    const fetchFn = okResponse({ version: 1, blocked: [{ sha256: key, added: "2026-12-04" }] });
    expect(await isImportedGameBlocked(dodgeRockGame, fetchFn)).toBe(true);
    expect(await isImportedGameBlocked(watermelonBashGame, fetchFn)).toBe(false);
  });

  it("スキーマに通らない作りかけのゲームでも、照合で止まらずに読み込める", async () => {
    const broken = structuredClone(watermelonBashGame);
    broken.metadata.title = "";
    const fetchFn = okResponse({ version: 1, blocked: [{ sha256: "0".repeat(64), added: "2026-12-04" }] });
    expect(await isImportedGameBlocked(broken, fetchFn)).toBe(false);
  });

  it("「表示できません」の文はエディタと共有URLで同じ", () => {
    const html = renderToString(React.createElement(BlockedGameNotice, { onOpenTsukupa: () => {} }));
    expect(html).toContain(BLOCKED_GAME_TITLE);
    expect(html).toContain(BLOCKED_GAME_MESSAGE);
  });

  it("サンプル3種の作者名は「ツクパ」", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) expect(game.metadata.author).toBe("ツクパ");
  });

  it("公開されるスライドに、他社のゲーム機の名前や古い共有URLの形式だけの説明を書かない", () => {
    for (const file of ["../slides.html", "../docs/slides.html"]) {
      const text = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(text, file).not.toContain("ファミコン");
      expect(text, file).not.toContain("lz-string URL共有");
    }
  });
});

describe("検索エンジンに載せない指定 (2026-12-01 オーナー決定)", () => {
  // ページの入口は vite.config.ts から読む。ページが増えたら自動で確かめる対象になる
  const input = viteConfig({ command: "build", mode: "production" }).build?.rollupOptions?.input;
  const pages = Object.values((input ?? {}) as Record<string, string>).map((path) => [basename(path), path] as const);

  it("vite.config.ts からページの入口を読める", () => {
    expect(pages.map(([file]) => file)).toEqual(expect.arrayContaining(["index.html", "slides.html"]));
  });

  it.each(pages)("%s の head に noindex, nofollow の robots の meta がある", (_file, path) => {
    // コメントの中に書いただけのものは数えない
    const html = readFileSync(path, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    const head = html.match(/<head[\s>][\s\S]*?<\/head>/i)?.[0] ?? "";
    expect(head).toMatch(/<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?>/i);
  });
});
