import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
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
});
