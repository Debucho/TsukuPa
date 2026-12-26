import React, { useCallback, useEffect, useRef, useState } from "react";
import type { GameDefinition } from "../schemas/game.js";
import { watermelonBashGame } from "../fixtures/watermelon-bash.js";
import { trashSortingGame } from "../fixtures/trash-sorting.js";
import { dodgeRockGame } from "../fixtures/dodge-rock.js";
import { createEditorStore, createEmptyGame, type EditorStore } from "./store/store.js";
import { EditorStoreContext, useEditorStore } from "./store/hooks.js";
import { attachAutosave, AUTOSAVE_KEY, loadDraft, type Autosave, type KeyValueStorage } from "./store/persistence.js";
import type { ValidationIssue } from "./store/validation.js";
import { EDITOR_TABS, selectionForPath, tabForPath, type EditorTab } from "./issueLocation.js";
import { isTextInputTarget, matchShortcut } from "./shortcuts.js";
import { buildGameFileGuideText, buildShareUrl, downloadGameFile, parseGameJson } from "./io/gameFiles.js";
import { DISCORD_MESSAGE_LIMIT } from "../serializer/index.js";
import { isTooLargeFile, readPlayableGameFile, TOO_LARGE_MESSAGE } from "../sharing/game-file.js";
import { isImportedGameBlocked } from "../sharing/blocklist.js";
import { BLOCKED_GAME_MESSAGE, BLOCKED_GAME_TITLE } from "../sharing/BlockedGameNotice.js";
import { EditorHeader, type MenuAction } from "./layout/EditorHeader.js";
import { LicenseLinks } from "../sharing/LicenseLinks.js";
import { IssuePanel } from "./layout/IssuePanel.js";
import { SettingsTab } from "./tabs/settings/SettingsTab.js";
import { ObjectsTab } from "./tabs/objects/ObjectsTab.js";
import { LogicTab } from "./tabs/logic/LogicTab.js";
import { SpritesTab } from "./tabs/sprites/SpritesTab.js";
import { TabErrorBoundary } from "./layout/TabErrorBoundary.js";
import { SoundEffectsTab } from "./tabs/sound/SoundEffectsTab.js";
import { BgmTab } from "./tabs/sound/BgmTab.js";
import { Dialog, DialogsHiddenContext } from "./layout/Dialog.js";
import { PlaytestOverlay } from "./playtest/PlaytestOverlay.js";
import { FieldHint } from "./fields/Fields.js";
import { SHARE_DIALOG_NOTICE } from "./fields/notices.js";

const SAMPLES = {
  watermelon: watermelonBashGame,
  trash: trashSortingGame,
  dodge: dodgeRockGame,
} as const;

interface EditorAppProps {
  storage: KeyValueStorage;
  /** プレイヤー画面へ切り替える */
  onOpenPlayer: () => void;
  /**
   * ゲームファイルで受け取ったゲームを遊ぶ。共有URLと同じく、表示しないリストの照合と注意画面を通ってプレイヤー画面へ
   * (編集中のゲームは変えない)
   */
  onOpenSharedGame: (game: GameDefinition) => void;
  /** 起動時に知らせたいこと (共有URLが読めなかった等) */
  initialNotice?: string;
}

/**
 * エディタ画面。保存済みの編集中ゲームがあれば復元し、なければスイカ割りのサンプルから始める
 */
export const EditorApp: React.FC<EditorAppProps> = ({ storage, onOpenPlayer, onOpenSharedGame, initialNotice }) => {
  const [store] = useState<EditorStore>(() => {
    const draft = loadDraft(storage);
    const s = createEditorStore(draft?.game ?? watermelonBashGame);
    if (draft) s.getState().markSaved(draft.savedAt);
    return s;
  });

  // 別のタブで保存データが変わったとき、どちらの内容を使うか選んでもらう (その間は自動保存を止める)
  const [conflict, setConflict] = useState(false);
  const autosaveRef = useRef<Autosave | null>(null);

  useEffect(() => {
    const autosave = attachAutosave(store, storage, undefined, { onConflict: () => setConflict(true) });
    autosaveRef.current = autosave;
    // ほかのタブが保存したら、このタブが書く前でも早めに知らせる
    const onStorage = (e: StorageEvent) => {
      if (e.key === AUTOSAVE_KEY) autosave.checkConflict();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      autosave();
      autosaveRef.current = null;
    };
  }, [store, storage]);

  const resolveConflict = useCallback((choice: "loadLatest" | "keepMine"): boolean => {
    const autosave = autosaveRef.current;
    if (!autosave) return false;
    const ok = autosave[choice]();
    // 最新の内容を読めなかったときは、選び直せるようにダイアログを残す
    if (ok || choice === "keepMine") setConflict(false);
    return ok;
  }, []);

  return (
    <EditorStoreContext.Provider value={store}>
      <DialogsHiddenContext.Provider value={conflict}>
        <EditorScreen
          store={store}
          onOpenPlayer={onOpenPlayer}
          onOpenSharedGame={onOpenSharedGame}
          initialNotice={initialNotice}
          conflict={conflict}
          onResolveConflict={resolveConflict}
        />
      </DialogsHiddenContext.Provider>
    </EditorStoreContext.Provider>
  );
};

type PendingDialog =
  | { kind: "replace"; title: string; game: GameDefinition }
  | { kind: "share"; url: string }
  | { kind: "notice"; title: string; message: string }
  | { kind: "licenses" };

const EditorScreen: React.FC<{
  store: EditorStore;
  onOpenPlayer: () => void;
  onOpenSharedGame: (game: GameDefinition) => void;
  initialNotice?: string;
  /** 別のタブの保存と衝突していて、どちらを使うか選んでもらう */
  conflict: boolean;
  /** 選んだほうで解決する。読み込み・保存ができなければ false */
  onResolveConflict: (choice: "loadLatest" | "keepMine") => boolean;
}> = ({ store, onOpenPlayer, onOpenSharedGame, initialNotice, conflict, onResolveConflict }) => {
  const [tab, setTab] = useState<EditorTab>("settings");
  const [playing, setPlaying] = useState<GameDefinition | null>(null);
  const [dialog, setDialog] = useState<PendingDialog | null>(
    initialNotice ? { kind: "notice", title: "お知らせ", message: initialNotice } : null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // 「もらったゲームファイルで遊ぶ」用 (編集用の #import-json とは別。遊ぶ道は注意画面を通る)
  const playFileInputRef = useRef<HTMLInputElement | null>(null);
  // 最新の内容を読み込むたびに増やし、前の内容に対するタブの中の状態 (削除の確認など) を捨てる
  const [loadCount, setLoadCount] = useState(0);
  const currentTitle = useEditorStore((s) => s.game.metadata.title);

  // 取り消し・やり直しのキー操作 (テストプレイ中・ダイアログ表示中は無効)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (playing || dialog || conflict) return;
      const shortcut = matchShortcut(e, isTextInputTarget(e.target));
      if (!shortcut) return;
      e.preventDefault();
      store.getState()[shortcut]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, playing, dialog, conflict]);

  const askReplace = (title: string, game: GameDefinition) => setDialog({ kind: "replace", title, game });

  const handleMenu = (action: MenuAction) => {
    switch (action.type) {
      case "playFile":
        playFileInputRef.current?.click();
        break;
      case "new":
        askReplace("新規作成", createEmptyGame());
        break;
      case "sample":
        askReplace("サンプルを開く", SAMPLES[action.sample]);
        break;
      case "import":
        fileInputRef.current?.click();
        break;
      case "export":
        downloadGameFile(store.getState().game);
        break;
      case "player":
        onOpenPlayer();
        break;
      case "licenses":
        setDialog({ kind: "licenses" });
        break;
    }
  };

  const handleImportFile = async (file: File) => {
    // ほかの人から受け取ったファイルも読むので、大きすぎるものは中身を読まない (上限 1MB)
    if (isTooLargeFile(file)) {
      setDialog({ kind: "notice", title: "読み込めませんでした", message: TOO_LARGE_MESSAGE });
      return;
    }
    const result = parseGameJson(await file.text());
    if (result.ok) {
      // ほかの人から受け取ったファイルもあるので、表示しないリストと照らし合わせる (中身は出さない)
      if (await isImportedGameBlocked(result.game)) {
        setDialog({ kind: "notice", title: BLOCKED_GAME_TITLE, message: BLOCKED_GAME_MESSAGE });
        return;
      }
      askReplace(`「${file.name}」を読み込む`, result.game);
    } else {
      setDialog({ kind: "notice", title: "読み込めませんでした", message: result.error });
    }
  };

  /** プレイヤー画面の「ファイルから開く」と同じ読み込み。開けたら注意画面へ (loadGame は呼ばない) */
  const handlePlayFile = async (file: File) => {
    const result = await readPlayableGameFile(file);
    if (result.ok) onOpenSharedGame(result.game);
    else setDialog({ kind: "notice", title: "開けませんでした", message: result.error });
  };

  const handleShare = async () => {
    const url = await buildShareUrl(store.getState().game, window.location.href);
    if (url) setDialog({ kind: "share", url });
  };

  const handlePlaytest = () => {
    const { game, issues } = store.getState();
    if (issues.length === 0) setPlaying(game);
  };

  const handleJump = (issue: ValidationIssue) => {
    setTab(tabForPath(issue.path));
    store.getState().select(selectionForPath(store.getState().game, issue.path));
  };

  const closeDialog = useCallback(() => setDialog(null), []);
  const closePlaytest = useCallback(() => setPlaying(null), []);

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0e14] text-slate-100">
      <EditorHeader onPlaytest={handlePlaytest} onShare={handleShare} onMenu={handleMenu} saveStopped={conflict} />

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 content-start gap-4 lg:content-stretch p-4 md:grid-cols-[176px_minmax(0,1fr)] lg:grid-cols-[176px_minmax(0,1fr)_300px] md:p-6">
        <nav aria-label="編集する項目">
          <ul className="flex gap-1.5 overflow-x-auto md:flex-col">
            {EDITOR_TABS.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => setTab(t.id)}
                  aria-current={tab === t.id ? "page" : undefined}
                  className={`w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-bold transition-colors ${
                    tab === t.id
                      ? "bg-blue-600/30 text-white ring-1 ring-blue-500"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <TabErrorBoundary key={`${tab}:${loadCount}`}>
            {tab === "settings" ? (
              <SettingsTab />
            ) : tab === "objects" ? (
              <ObjectsTab
                onEditSprite={(id) => {
                  store.getState().select({ collection: "sprites", id });
                  setTab("sprites");
                }}
              />
            ) : tab === "logic" ? (
              <LogicTab
                onEditObject={(id) => {
                  store.getState().select({ collection: "objects", id });
                  setTab("objects");
                }}
              />
            ) : tab === "sprites" ? (
              <SpritesTab />
            ) : tab === "sound" ? (
              <SoundEffectsTab />
            ) : (
              <BgmTab />
            )}
          </TabErrorBoundary>
        </main>

        <aside className="min-w-0 md:col-span-2 lg:col-span-1">
          <IssuePanel onJump={handleJump} />
        </aside>
      </div>

      <input
        ref={fileInputRef}
        id="import-json"
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleImportFile(file);
        }}
      />

      <input
        ref={playFileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handlePlayFile(file);
        }}
      />

      {playing && <PlaytestOverlay game={playing} onClose={closePlaytest} />}

      {dialog?.kind === "replace" && (
        <Dialog
          title={dialog.title}
          confirmLabel="置き換える"
          danger
          onConfirm={() => {
            store.getState().loadGame(dialog.game);
            setTab("settings");
            setDialog(null);
          }}
          onCancel={closeDialog}
        >
          <p>
            編集中のゲーム「{currentTitle}」を置き換えます。保存できるのは1本だけなので、元には戻せません。
          </p>
          <p className="mt-2 text-xs text-slate-400">残しておきたい場合は、先にメニューの「JSONを書き出す」で保存してください。</p>
        </Dialog>
      )}

      {dialog?.kind === "share" && (
        <ShareDialog url={dialog.url} onClose={closeDialog} onSaveFile={() => downloadGameFile(store.getState().game)} />
      )}

      {dialog?.kind === "licenses" && (
        <Dialog title="ライセンス" onCancel={closeDialog}>
          <LicenseLinks className="text-sm" />
        </Dialog>
      )}

      {dialog?.kind === "notice" && (
        <Dialog title={dialog.title} onCancel={closeDialog}>
          <p>{dialog.message}</p>
        </Dialog>
      )}

      {conflict && (
        <ConflictDialog
          onLoadLatest={() => {
            if (!onResolveConflict("loadLatest")) return false;
            setLoadCount((n) => n + 1);
            setPlaying(null);
            // 共有URLは前の内容のものなので閉じる
            setDialog((d) => (d?.kind === "share" ? null : d));
            return true;
          }}
          onKeepMine={() => {
            if (onResolveConflict("keepMine")) return;
            setDialog({
              kind: "notice",
              title: "保存できませんでした",
              message: "このタブの内容を保存できませんでした。残しておくには、メニューの「JSONを書き出す」で保存してください。",
            });
          }}
        />
      )}
    </div>
  );
};

/**
 * 別のタブで編集されたときに、どちらの内容を使うか選んでもらう (2026-12-26 オーナー決定)
 * どちらかを選ぶまで閉じない
 */
const ConflictDialog: React.FC<{ onLoadLatest: () => boolean; onKeepMine: () => void }> = ({ onLoadLatest, onKeepMine }) => {
  const [loadFailed, setLoadFailed] = useState(false);
  return (
    <Dialog
      title="別のタブで編集されました"
      dismissible={false}
      confirmLabel="最新の内容を読み込む"
      onConfirm={() => {
        if (!onLoadLatest()) setLoadFailed(true);
      }}
      cancelLabel="このタブの内容で続ける"
      onCancel={onKeepMine}
    >
      <p>
        別のタブで保存された内容を上書きしないように、このタブの自動保存を止めています。どちらの内容で続けるか選んでください。
      </p>
      <p className="mt-2 font-bold text-amber-300">選ばなかったほうの内容は残りません。</p>
      {loadFailed && (
        <p role="alert" className="mt-2 font-bold text-rose-400">
          最新の内容を読み込めませんでした。もう一度試すか、「このタブの内容で続ける」を選んでください。
        </p>
      )}
    </Dialog>
  );
};

/**
 * クリップボードに書く。https でない配信などで navigator.clipboard が無いときも、例外にせず失敗として返す
 */
function writeClipboard(text: string): Promise<void> {
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (!clipboard?.writeText) return Promise.reject(new Error("clipboard is not available"));
  try {
    return clipboard.writeText(text);
  } catch (e) {
    return Promise.reject(e);
  }
}

const ShareDialog: React.FC<{ url: string; onClose: () => void; onSaveFile: () => void }> = ({ url, onClose, onSaveFile }) => {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const inputRef = useRef<HTMLInputElement | null>(null);
  // 遊び方の文のコピー (URL の［コピー］とは別に、コピー済みかどうかを持つ)
  const [guideCopied, setGuideCopied] = useState<"idle" | "done" | "failed">("idle");
  const guideRef = useRef<HTMLTextAreaElement | null>(null);
  const guideText = buildGameFileGuideText(window.location.href);

  useEffect(() => {
    // 自動でコピーできなかったときは、出した欄の文を選んでおく
    if (guideCopied === "failed") guideRef.current?.select();
  }, [guideCopied]);

  const copyGuide = () => {
    writeClipboard(guideText)
      .then(() => setGuideCopied("done"))
      .catch(() => setGuideCopied("failed"));
  };

  const copy = () => {
    writeClipboard(url)
      .then(() => setCopied("done"))
      .catch(() => {
        setCopied("failed");
        inputRef.current?.select();
      });
  };

  return (
    <Dialog title="共有URL" confirmLabel={copied === "done" ? "コピーしました" : "コピー"} onConfirm={copy} onCancel={onClose} cancelLabel="閉じる">
      <p>このURLを開くと、プレイヤー画面でこのゲームを遊べます。</p>
      <FieldHint>{SHARE_DIALOG_NOTICE}</FieldHint>
      <label htmlFor="share-url" className="sr-only">
        共有URL
      </label>
      <input
        ref={inputRef}
        id="share-url"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-200"
      />
      <p className="mt-2 text-xs text-slate-400">
        {copied === "failed" ? "自動でコピーできませんでした。選択された文字をコピーしてください。" : `${url.length.toLocaleString()}文字`}
      </p>
      {/* 長さの案内 (docs/share-url-length-design.md 案D) */}
      {url.length > DISCORD_MESSAGE_LIMIT && (
        <p role="status" className="mt-2 text-xs font-bold text-amber-300">
          Discord のふつうのメッセージ（{DISCORD_MESSAGE_LIMIT.toLocaleString()}文字まで）では送れない長さです。下の「ゲームファイルで共有」を使ってください。
        </p>
      )}
      <div className="mt-4 border-t border-slate-700 pt-3">
        <p className="text-xs font-bold text-slate-200">ゲームファイルで共有</p>
        <p className="mt-1 text-xs text-slate-400">
          URLが長すぎて送れないときは、ゲームファイル（.json）を保存して、メッセージに添付してください。遊び方の文もコピーして、いっしょに送ってください。
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            onClick={onSaveFile}
            className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            ゲームファイルを保存
          </button>
          <button
            onClick={copyGuide}
            className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            {guideCopied === "done" ? "コピーしました" : "遊び方の文をコピー"}
          </button>
        </div>
        {guideCopied === "failed" && (
          <>
            <p role="status" className="mt-2 text-xs text-slate-400">
              自動でコピーできませんでした。下の文を選んでコピーしてください。
            </p>
            <label htmlFor="game-file-guide" className="sr-only">
              遊び方の文
            </label>
            <textarea
              ref={guideRef}
              id="game-file-guide"
              readOnly
              rows={5}
              value={guideText}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200"
            />
          </>
        )}
      </div>
    </Dialog>
  );
};
