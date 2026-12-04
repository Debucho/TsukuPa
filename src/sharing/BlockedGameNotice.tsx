import React from "react";

/** 表示しないリストにあるゲームの見出しと文 (エディタの読み込みでも同じ文を出す) */
export const BLOCKED_GAME_TITLE = "このゲームは表示できません";
export const BLOCKED_GAME_MESSAGE = "内容を確認し、ツクパでは表示しないことにしたゲームです。";

interface BlockedGameNoticeProps {
  /** ［ツクパを開く］を押したとき (共有URLの付かないトップ = エディタを開く) */
  onOpenTsukupa: () => void;
}

/**
 * 「表示しないリスト」にあるゲームを開いたときの画面 (docs/blocklist-design.md §4、2026-11-26 オーナー決定)
 * 通報がなくてもリストに足すことがあるので、「通報を受けて」とは書かない (2026-12-01 オーナー決定)
 * タイトル・絵・音は一切出さない。［遊ぶ］も［このゲームを編集］も出さない
 */
export const BlockedGameNotice: React.FC<BlockedGameNoticeProps> = ({ onOpenTsukupa }) => (
  <main className="flex min-h-screen items-center justify-center bg-[#0b0e14] p-4">
    <section
      aria-labelledby="blocked-notice-title"
      className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-xl"
    >
      <h1 id="blocked-notice-title" className="text-lg font-black text-white">
        {BLOCKED_GAME_TITLE}
      </h1>
      <p className="text-sm leading-relaxed text-slate-200">{BLOCKED_GAME_MESSAGE}</p>
      <div>
        <button
          onClick={onOpenTsukupa}
          autoFocus
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500"
        >
          ツクパを開く
        </button>
      </div>
    </section>
  </main>
);

/** 表示しないリストと照らし合わせている間の画面 (ゲームの中身はまだ出さない) */
export const CheckingSharedGame: React.FC = () => (
  <main className="flex min-h-screen items-center justify-center bg-[#0b0e14] p-4">
    <p role="status" className="text-sm text-slate-400">
      読み込み中…
    </p>
  </main>
);
