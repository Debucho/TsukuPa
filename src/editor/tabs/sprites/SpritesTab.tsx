import React, { useContext, useDeferredValue, useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eraser, FlipHorizontal2, FlipVertical2, PaintBucket, Pencil, Pipette, Slash, Square } from "lucide-react";
import { EditorStoreContext, useEditorStore } from "../../store/hooks.js";
import { describeReferences, findReferences } from "../../store/references.js";
import { CheckField, FieldHint, TextField } from "../../fields/Fields.js";
import { SPRITE_NOTICE } from "../../fields/notices.js";
import { Dialog } from "../../layout/Dialog.js";
import { decodeFrame } from "../../pixel/frame.js";
import { flipHorizontal, flipVertical, shift } from "../../pixel/tools.js";
import { useSpriteImages } from "../objects/useSpriteImages.js";
import { PixelCanvas, type PixelTool } from "./PixelCanvas.js";
import { PaletteBar } from "./PaletteBar.js";
import { FrameStrip } from "./FrameStrip.js";
import { SpritePreview } from "./SpritePreview.js";
import { SpriteList } from "./SpriteList.js";
import { frameSwitchUsage, moveFrame, removeFrame, setFramePixels, SHARE_URL_WARN_LENGTH, shareUrlLength } from "./spriteActions.js";
import { DISCORD_MESSAGE_LIMIT } from "../../../serializer/index.js";

const TOOLS: { id: PixelTool; label: string; icon: React.ReactNode }[] = [
  { id: "pen", label: "ペン", icon: <Pencil className="h-4 w-4" /> },
  { id: "eraser", label: "消しゴム", icon: <Eraser className="h-4 w-4" /> },
  { id: "line", label: "直線", icon: <Slash className="h-4 w-4" /> },
  { id: "rect", label: "四角", icon: <Square className="h-4 w-4" /> },
  { id: "fill", label: "塗りつぶし", icon: <PaintBucket className="h-4 w-4" /> },
  { id: "picker", label: "スポイト", icon: <Pipette className="h-4 w-4" /> },
];

type Pending =
  | { kind: "deleteSprite"; id: string; name: string; usage: string }
  | { kind: "frame"; action: "remove" | "left" | "right"; usage: number };

const toolButton = (active: boolean) =>
  `flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1.5 text-xs font-bold ${
    active ? "border-blue-500 bg-blue-600/30 text-white" : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
  }`;

/**
 * ドット絵タブ: スプライトの一覧と、32×32 のキャンバス・パレット・コマ
 */
export const SpritesTab: React.FC = () => {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("SpritesTab must be used inside EditorStoreContext.Provider");

  const game = useEditorStore((s) => s.game);
  const issues = useEditorStore((s) => s.issues);
  const selection = useEditorStore((s) => s.selection);
  const images = useSpriteImages(game.assets.sprites);

  const [tool, setTool] = useState<PixelTool>("pen");
  const [color, setColor] = useState(1);
  const [filled, setFilled] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [onion, setOnion] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);

  const selectedId = selection?.collection === "sprites" ? selection.id : null;
  const spriteIndex = game.assets.sprites.findIndex((s) => s.id === selectedId);
  const sprite = game.assets.sprites[spriteIndex];

  // スプライトを選び直したら1コマ目へ。コマが減ったら範囲に収める
  useEffect(() => setFrameIndex(0), [selectedId]);
  const frameCount = sprite?.frames.length ?? 1;
  useEffect(() => {
    if (frameIndex >= frameCount) setFrameIndex(frameCount - 1);
  }, [frameIndex, frameCount]);

  // 共有URLの長さの目安 (描いている間は遅らせて計算する)
  const deferredGame = useDeferredValue(game);
  const [shareLength, setShareLength] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void shareUrlLength(deferredGame, typeof window === "undefined" ? "" : window.location.href).then((n) => {
      if (!cancelled) setShareLength(n);
    });
    return () => {
      cancelled = true;
    };
  }, [deferredGame]);

  const requestDeleteSprite = (id: string) => {
    const target = game.assets.sprites.find((s) => s.id === id);
    if (!target) return;
    const usage = describeReferences(findReferences(game, "sprites", id));
    if (usage) setPending({ kind: "deleteSprite", id, name: target.name, usage });
    else store.getState().removeItem("sprites", id);
  };

  const runFrameAction = (action: "remove" | "left" | "right") => {
    if (!sprite) return;
    if (action === "remove") removeFrame(store, sprite.id, frameIndex);
    else {
      const delta = action === "left" ? -1 : 1;
      moveFrame(store, sprite.id, frameIndex, delta);
      setFrameIndex(frameIndex + delta);
    }
  };

  /** コマ番号がずれる操作: 「コマを切り替える」で使われていれば確認を出す */
  const requestFrameAction = (action: "remove" | "left" | "right") => {
    if (!sprite) return;
    const usage = frameSwitchUsage(game, sprite.id);
    if (usage > 0) setPending({ kind: "frame", action, usage });
    else runFrameAction(action);
  };

  const transform = (fn: (pixels: number[]) => number[]) => {
    const frame = sprite?.frames[frameIndex];
    if (!sprite || frame === undefined) return;
    setFramePixels(store, sprite.id, frameIndex, fn(decodeFrame(frame)));
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-black text-white">ドット絵</h2>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <SpriteList store={store} game={game} issues={issues} images={images} selectedId={selectedId} onDelete={requestDeleteSprite} />
          <div className="rounded-lg border border-slate-800 p-3 text-xs">
            <p className="font-bold text-slate-300">共有URLの長さの目安</p>
            <p
              className={`mt-1 text-base font-black tabular-nums ${shareLength !== null && shareLength > DISCORD_MESSAGE_LIMIT ? "text-amber-300" : "text-white"}`}
            >
              {shareLength === null ? "計算中…" : `約${shareLength.toLocaleString()}文字`}
            </p>
            <p className="mt-1 text-slate-400">絵が細かいほど、コマやスプライトが多いほど長くなります。</p>
            {/* Discord のメッセージの上限 (docs/share-url-length-design.md 案D) */}
            {shareLength !== null && shareLength > DISCORD_MESSAGE_LIMIT && shareLength <= SHARE_URL_WARN_LENGTH && (
              <p className="mt-1 font-bold text-amber-300" role="status">
                Discord のふつうのメッセージ（{DISCORD_MESSAGE_LIMIT.toLocaleString()}文字まで）では送れない長さです。共有のときに「ゲームファイルで共有」も使えます。
              </p>
            )}
            {shareLength !== null && shareLength > SHARE_URL_WARN_LENGTH && (
              <p className="mt-1 font-bold text-amber-300" role="status">
                {SHARE_URL_WARN_LENGTH.toLocaleString()}文字を超えています。チャットやSNSでは扱いにくいことがあります。使っていないスプライトやコマを減らすと短くなります。
              </p>
            )}
          </div>
        </div>

        {sprite ? (
          <div className="flex min-w-0 flex-col gap-4">
            <div className="sm:max-w-sm">
              <TextField
                label="名前"
                value={sprite.name}
                path={["assets", "sprites", spriteIndex, "name"]}
                maxLength={30}
                onChange={(v, key) =>
                  store.getState().updateItem("sprites", sprite.id, { name: v }, { coalesceKey: key })
                }
                onBlur={() => store.getState().endCoalesce()}
              />
            </div>

            <FrameStrip
              store={store}
              sprite={sprite}
              spriteIndex={spriteIndex}
              frameIndex={Math.min(frameIndex, frameCount - 1)}
              onSelect={setFrameIndex}
              onRemove={() => requestFrameAction("remove")}
              onMove={(d) => requestFrameAction(d === -1 ? "left" : "right")}
            />

            <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <PixelCanvas
                  store={store}
                  sprite={sprite}
                  frameIndex={Math.min(frameIndex, frameCount - 1)}
                  tool={tool}
                  color={color}
                  filled={filled}
                  showGrid={showGrid}
                  onion={onion}
                  onPick={(c) => {
                    setColor(c);
                    setTool(c === 0 ? "eraser" : "pen");
                  }}
                />
                <FieldHint>{SPRITE_NOTICE}</FieldHint>
              </div>

              <div className="flex flex-col gap-3 lg:w-64">
                <div role="radiogroup" aria-label="道具" className="grid grid-cols-2 gap-1">
                  {TOOLS.map((t) => (
                    <button key={t.id} role="radio" aria-checked={tool === t.id} onClick={() => setTool(t.id)} className={toolButton(tool === t.id)}>
                      {t.icon}
                      {t.label}
                    </button>
                  ))}
                </div>
                {tool === "rect" && <CheckField label="中も塗る" checked={filled} onChange={setFilled} />}

                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-slate-300">このコマ全体</span>
                  <div className="flex flex-wrap gap-1">
                    <button onClick={() => transform(flipHorizontal)} className={toolButton(false)} aria-label="左右反転" title="左右反転">
                      <FlipHorizontal2 className="h-4 w-4" />
                    </button>
                    <button onClick={() => transform(flipVertical)} className={toolButton(false)} aria-label="上下反転" title="上下反転">
                      <FlipVertical2 className="h-4 w-4" />
                    </button>
                    <button onClick={() => transform((p) => shift(p, -1, 0))} className={toolButton(false)} aria-label="左へ1pxずらす" title="左へ1pxずらす">
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button onClick={() => transform((p) => shift(p, 0, -1))} className={toolButton(false)} aria-label="上へ1pxずらす" title="上へ1pxずらす">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button onClick={() => transform((p) => shift(p, 0, 1))} className={toolButton(false)} aria-label="下へ1pxずらす" title="下へ1pxずらす">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button onClick={() => transform((p) => shift(p, 1, 0))} className={toolButton(false)} aria-label="右へ1pxずらす" title="右へ1pxずらす">
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <CheckField label="マス目" checked={showGrid} onChange={setShowGrid} />
                <CheckField label="前のコマを薄く表示" checked={onion} onChange={setOnion} />

                <SpritePreview sprite={sprite} playing={playing} onTogglePlay={() => setPlaying((p) => !p)} />
              </div>
            </div>

            <PaletteBar
              store={store}
              sprite={sprite}
              spriteIndex={spriteIndex}
              color={color}
              onSelect={(c) => {
                setColor(c);
                if (tool === "picker") setTool("pen");
              }}
            />
          </div>
        ) : (
          <p className="self-start rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
            一覧でスプライトを選ぶと、ここで描けます。
          </p>
        )}
      </div>

      {pending?.kind === "deleteSprite" && (
        <Dialog
          title="削除の確認"
          confirmLabel="削除する"
          danger
          onConfirm={() => {
            store.getState().removeItem("sprites", pending.id);
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        >
          <p>「{pending.name}」は{pending.usage}。</p>
          <p className="mt-2 text-xs text-slate-400">削除すると、使っている場所がエラーになります。取り消し（Ctrl+Z）で元に戻せます。</p>
        </Dialog>
      )}

      {pending?.kind === "frame" && (
        <Dialog
          title="コマ番号がずれます"
          confirmLabel={pending.action === "remove" ? "消す" : "動かす"}
          onConfirm={() => {
            runFrameAction(pending.action);
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        >
          <p>
            このスプライトを使うオブジェクトに、「コマを切り替える」の動作が{pending.usage}件あります。
            {pending.action === "remove" ? "コマを消す" : "コマを動かす"}と、その動作が指すコマが変わります。
          </p>
          <p className="mt-2 text-xs text-slate-400">ロジックタブで動作のコマを確かめてください。取り消し（Ctrl+Z）で元に戻せます。</p>
        </Dialog>
      )}
    </div>
  );
};
