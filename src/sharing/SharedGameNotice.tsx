import React from "react";
import { Flag, Play } from "lucide-react";
import { REPORT_FORM_URL } from "./report.js";

interface SharedGameNoticeProps {
  /** ［遊ぶ］を押したとき */
  onPlay: () => void;
}

/**
 * 共有URL (#g=... など) やゲームファイルで開いた人に、タイトルや絵を見せる前に出す注意画面 (docs/compliance.md 既知 #6、2026-11-26 オーナー決定)
 * 文面はオーナーが決めたものをそのまま使う
 */
export const SharedGameNotice: React.FC<SharedGameNoticeProps> = ({ onPlay }) => (
  <main className="flex min-h-screen items-center justify-center bg-[#0b0e14] p-4">
    <section
      aria-labelledby="shared-notice-title"
      className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-xl"
    >
      <h1 id="shared-notice-title" className="text-lg font-black text-white">
        ほかの人が作ったゲームです
      </h1>
      <div className="flex flex-col gap-2 text-sm leading-relaxed text-slate-200">
        <p>
          このゲームは、ツクパを使ってだれかが作ったものです。
          <br />
          ツクパの運営は、中身を確認していません。
          <br />
          いやな気持ちになる内容だったら、すぐに閉じてください。
        </p>
        <p>
          問題のあるゲームを見つけたら、通報フォームから教えてください。
          <br />
          内容を確認して、ツクパで表示しないようにすることがあります。
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={onPlay}
          autoFocus
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500"
        >
          <Play className="h-4 w-4" />
          遊ぶ
        </button>
        <a
          href={REPORT_FORM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-100 hover:bg-slate-700"
        >
          <Flag className="h-4 w-4" />
          通報する
        </a>
      </div>
    </section>
  </main>
);
