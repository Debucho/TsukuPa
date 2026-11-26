/**
 * 配布物 (ビルドした JS) に含まれる依存ライブラリのライセンス文を1つのファイルにまとめる
 * 使い方: npm run licenses  →  public/licenses/THIRD_PARTY_NOTICES.txt を作り直す
 * 依存を追加・更新したら、BUNDLED を見直して作り直す (docs/compliance.md 第3章B)
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

/**
 * 配布物に入るパッケージ (2026-11-26 に vite build の出力から確認)
 * JS に入るもの8件と、生成した CSS に入る tailwindcss (CSS の先頭にも MIT の表示が残る)
 */
const BUNDLED = ["immer", "lucide-react", "lz-string", "react", "react-dom", "scheduler", "zod", "zustand", "tailwindcss"];

const root = new URL("../", import.meta.url);
const sections = BUNDLED.map((name) => {
  const dir = new URL(`node_modules/${name}/`, root);
  const pkg = JSON.parse(readFileSync(new URL("package.json", dir), "utf8"));
  const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  if (!file) throw new Error(`${name} にライセンスのファイルがありません`);
  const text = readFileSync(new URL(file, dir), "utf8").trim();
  return `${"=".repeat(72)}\n${name} ${pkg.version}（${pkg.license}）\n${"=".repeat(72)}\n\n${text}\n`;
});

const header = [
  "ツクパ（TsukuPa!）が使っているライブラリのライセンス",
  "",
  "ツクパの画面を動かすプログラムと見た目のスタイルには、次のライブラリが含まれています。",
  "それぞれのライセンス文を、配布元のパッケージからそのまま写しています。",
  "同梱のフォント（Noto Sans JP）のライセンスは noto-sans-jp-OFL.txt を見てください。",
  "",
].join("\n");

// 先頭に BOM を付ける (静的ホスティングが文字コードを付けずに配信しても、ブラウザが UTF-8 として読めるように)
writeFileSync(new URL("public/licenses/THIRD_PARTY_NOTICES.txt", root), `\uFEFF${header}\n${sections.join("\n")}`);
console.log(`public/licenses/THIRD_PARTY_NOTICES.txt を作りました（${BUNDLED.length}件）`);
