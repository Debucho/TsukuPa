import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * 公開先は GitHub Pages のプロジェクトサイト https://debucho.github.io/TsukuPa/ (2026-12-01 オーナー決定)
 * 本番ビルドとその確認 (vite preview) は /TsukuPa/ の下に置く。開発サーバーは http://localhost:3000/ のまま
 */
const PUBLIC_BASE = "/TsukuPa/";

export default defineConfig(({ command, isPreview }) => ({
  base: command === "build" || isPreview ? PUBLIC_BASE : "/",
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    open: false,
  },
  build: {
    rollupOptions: {
      // 説明スライドも、同梱のフォントを読むために Vite のページとして組み立てる (2026-11-26)
      input: {
        main: resolve(__dirname, "index.html"),
        slides: resolve(__dirname, "slides.html"),
      },
    },
  },
}));
