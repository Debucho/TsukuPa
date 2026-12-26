import React, { useEffect, useState } from "react";
import type { GameDefinition } from "./schemas/game.js";
import { App } from "./App.js";
import { EditorApp } from "./editor/EditorApp.js";
import { Dialog } from "./editor/layout/Dialog.js";
import { loadDraft, saveDraft, type KeyValueStorage } from "./editor/store/persistence.js";
import { loadSharedMode, resolveInitialMode, type AppMode } from "./appMode.js";
import { SharedGameNotice } from "./sharing/SharedGameNotice.js";
import { BlockedGameNotice, CheckingSharedGame } from "./sharing/BlockedGameNotice.js";
import { isGameBlocked, loadBlocklist } from "./sharing/blocklist.js";

/** localStorage (使えない環境でも例外を外に出さない) */
const browserStorage: KeyValueStorage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};

function clearHash(): void {
  if (window.location.hash) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

/**
 * プレイヤー画面とエディタの切り替え
 * 共有URL (#g=...、これまでの #game=...) ならプレイヤー画面、それ以外はエディタで起動する
 */
export const Root: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(() => resolveInitialMode(window.location.hash));
  const [pendingEdit, setPendingEdit] = useState<{ game: GameDefinition; draftTitle: string } | null>(null);
  // 共有URLのゲームは、注意画面で［遊ぶ］を押すまで見せない (別の共有URLに変わったら、また出す)
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  // 共有URLのゲームが「表示しないリスト」にあるか (照らし合わせている間は中身を出さない)
  const [blockCheck, setBlockCheck] = useState<"checking" | "blocked" | "ok">("checking");
  const sharedGame = mode.mode === "player" && mode.shared ? mode.game : null;

  // 共有URLのゲームを読み込む (読み込みは非同期。終わるまでは「読み込み中…」)
  const loadingHash = mode.mode === "loading" ? mode.hash : null;
  useEffect(() => {
    if (loadingHash === null) return;
    let cancelled = false;
    void loadSharedMode(loadingHash).then((next) => {
      if (!cancelled) setMode(next);
    });
    return () => {
      cancelled = true;
    };
  }, [loadingHash]);

  useEffect(() => {
    if (!sharedGame) return;
    let cancelled = false;
    setBlockCheck("checking");
    void (async () => {
      const list = await loadBlocklist();
      const blocked = await isGameBlocked(sharedGame, list).catch(() => false);
      if (!cancelled) setBlockCheck(blocked ? "blocked" : "ok");
    })();
    return () => {
      cancelled = true;
    };
  }, [sharedGame]);

  // 同じタブで共有URLを開いた場合 (ハッシュだけ変わりページは再読み込みされない) もプレイヤー画面に切り替える
  useEffect(() => {
    const onHashChange = () => {
      const next = resolveInitialMode(window.location.hash);
      if (next.mode === "loading") {
        setNoticeAccepted(false);
        setBlockCheck("checking");
        setMode(next);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  /** ゲームファイルや JSON から開いたゲームも、共有URLと同じく注意画面と表示しないリストを通す */
  const openSharedGame = (game: GameDefinition) => {
    clearHash();
    setNoticeAccepted(false);
    setBlockCheck("checking");
    setMode({ mode: "player", game, shared: true });
  };

  const openEditorWith = (game: GameDefinition) => {
    saveDraft(browserStorage, game);
    clearHash();
    setPendingEdit(null);
    setMode({ mode: "editor" });
  };

  const handleEdit = (game: GameDefinition) => {
    const draft = loadDraft(browserStorage);
    if (draft && JSON.stringify(draft.game) !== JSON.stringify(game)) {
      // 保存できるのは1本だけなので、置き換える前に確認する
      setPendingEdit({ game, draftTitle: draft.game.metadata.title });
    } else {
      openEditorWith(game);
    }
  };

  if (mode.mode === "loading") return <CheckingSharedGame />;

  if (mode.mode === "editor") {
    return (
      <EditorApp
        storage={browserStorage}
        initialNotice={mode.notice}
        onOpenPlayer={() => {
          clearHash();
          setMode({ mode: "player", game: null });
        }}
        onOpenSharedGame={openSharedGame}
      />
    );
  }

  if (mode.shared) {
    if (blockCheck === "checking") return <CheckingSharedGame />;
    if (blockCheck === "blocked") {
      return (
        <BlockedGameNotice
          onOpenTsukupa={() => {
            clearHash();
            setMode({ mode: "editor" });
          }}
        />
      );
    }
    if (!noticeAccepted) return <SharedGameNotice onPlay={() => setNoticeAccepted(true)} />;
  }

  return (
    <>
      <App initialGame={mode.game} onEdit={handleEdit} onOpenGame={openSharedGame} suspended={pendingEdit !== null} />
      {pendingEdit && (
        <Dialog
          title="このゲームを編集"
          confirmLabel="置き換えて編集する"
          danger
          onConfirm={() => openEditorWith(pendingEdit.game)}
          onCancel={() => setPendingEdit(null)}
        >
          <p>
            エディタで編集中のゲーム「{pendingEdit.draftTitle}」を、このゲームで置き換えます。保存できるのは1本だけなので、元には戻せません。
          </p>
        </Dialog>
      )}
    </>
  );
};
