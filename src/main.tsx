import React from "react";
import ReactDOM from "react-dom/client";
import { Root } from "./Root.js";
// フォントはアプリに同梱する (外部から読み込まない。docs/compliance.md 既知 #5、2026-11-26)
import "@fontsource-variable/noto-sans-jp";
import "./index.css";

const rootElement = document.getElementById("root");
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>
  );
}
