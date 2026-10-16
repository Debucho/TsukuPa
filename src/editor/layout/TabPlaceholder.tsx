import React from "react";
import { Construction } from "lucide-react";
import type { EditorTab } from "../issueLocation.js";
import { useEditorStore } from "../store/hooks.js";

const PLANNED: Record<EditorTab, { title: string; items: string[] }> = {
  settings: {
    title: "基本設定",
    items: ["タイトル・作者・説明", "制限時間・背景色", "指示文と勝敗ルール"],
  },
  objects: {
    title: "オブジェクトとカウンタ",
    items: ["ステージ上でドラッグして配置", "サイズ・当たり判定・表示順", "カウンタの追加と初期値"],
  },
  logic: {
    title: "ロジック",
    items: ["きっかけ（クリック・衝突など）", "条件（カウンタの値など）", "動作（移動・効果音・クリアなど）"],
  },
  sprites: {
    title: "ドット絵",
    items: ["32×32のお絵かき", "16色パレット", "最大4コマのアニメーション"],
  },
  sound: {
    title: "サウンド",
    items: ["効果音の作成と試し聴き", "3トラック・8小節のBGM打ち込み"],
  },
};

/**
 * まだ中身のないタブの案内。現在のデータ件数と、今後できるようになることを示す
 */
export const TabPlaceholder: React.FC<{ tab: EditorTab }> = ({ tab }) => {
  const game = useEditorStore((s) => s.game);
  const plan = PLANNED[tab];

  const counts: Record<EditorTab, string> = {
    settings: `「${game.metadata.title}」 / 制限時間 ${game.metadata.timeLimitSeconds}秒`,
    objects: `オブジェクト ${game.objects.length}個 / カウンタ ${game.counters.length}個`,
    logic: `イベント ${game.events.length}件`,
    sprites: `スプライト ${game.assets.sprites.length}個`,
    sound: `効果音 ${game.assets.soundEffects.length}個 / BGM「${game.assets.bgm.title}」`,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-black text-white">{plan.title}</h2>
        <span className="flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          <Construction className="h-3 w-3" />
          準備中
        </span>
      </div>
      <p className="text-sm text-slate-300">
        いまのデータ：<span className="font-bold text-white">{counts[tab]}</span>
      </p>
      <div className="rounded-lg border border-dashed border-slate-700 p-4 text-sm text-slate-400">
        <p className="mb-2 font-bold text-slate-300">ここでできるようになること</p>
        <ul className="list-disc space-y-1 pl-5">
          {plan.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs">
          それまでは、メニューの「JSONを読み込む」で編集したデータを取り込めます。
        </p>
      </div>
    </div>
  );
};
