import React from "react";
import { sitePath } from "./site-path.js";

/** ライセンス文の置き場所 (public/licenses/) */
export const LICENSE_FILES = {
  thirdParty: sitePath("licenses/THIRD_PARTY_NOTICES.txt"),
  font: sitePath("licenses/noto-sans-jp-OFL.txt"),
} as const;

/**
 * ライセンスの案内 (docs/compliance.md 第3章B、2026-11-26 オーナー決定)
 * ツクパ本体は MIT。配布物に含まれるライブラリと同梱フォントのライセンス文へのリンクを出す
 */
export const LicenseLinks: React.FC<{ className?: string }> = ({ className = "" }) => (
  <ul className={`flex flex-col gap-1 ${className}`}>
    <li>ツクパ本体：MIT License（Copyright (c) 2026 Debucho）</li>
    <li>
      <a href={LICENSE_FILES.thirdParty} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline hover:text-sky-200">
        使っているライブラリのライセンス
      </a>
    </li>
    <li>
      <a href={LICENSE_FILES.font} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline hover:text-sky-200">
        フォント（Noto Sans JP）のライセンス
      </a>
    </li>
  </ul>
);
