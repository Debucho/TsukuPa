/**
 * 「表示しないリスト」にゲームを足す (docs/blocklist-design.md §6)
 * 使い方: npm run blocklist:add -- "<共有URL>"
 * URL からゲームのキー (正規化したデータの SHA-256) を計算し、public/blocklist.json に1行足す。リストにはゲームの中身を書かない
 */
import { readFileSync, writeFileSync } from "node:fs";
import { decodeShareHash } from "../src/serializer/index.js";
import { BlocklistSchema, gameKey } from "../src/sharing/blocklist.js";

const LIST_FILE = new URL("../public/blocklist.json", import.meta.url);

async function main(): Promise<void> {
  const url = process.argv[2];
  if (!url) throw new Error('共有URLを渡してください: npm run blocklist:add -- "https://…/#g=…"');
  const hashIndex = url.indexOf("#");
  if (hashIndex < 0) throw new Error("URL に #g=…（または #game=…）がありません");
  // 新しい形式 (#g=) も、これまでの形式 (#game=) も読める
  const game = await decodeShareHash(url.slice(hashIndex));
  if (!game) throw new Error("URL からゲームを読み取れませんでした");

  const key = await gameKey(game);
  const list = BlocklistSchema.parse(JSON.parse(readFileSync(LIST_FILE, "utf8")));
  if (list.blocked.some((b) => b.sha256 === key)) {
    console.log(`すでにリストにあります: ${key}`);
    return;
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  list.blocked.push({ sha256: key, added: today });
  writeFileSync(LIST_FILE, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`追加しました: ${key}（${today}）。PR を作ってマージし、公開し直すと反映されます。`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
