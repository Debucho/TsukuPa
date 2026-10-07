import { createContext, useContext } from "react";
import { useStore } from "zustand";
import type { EditorState, EditorStore } from "./store.js";

/**
 * エディタ画面全体に編集データ管理ストアを配るための Context
 * <EditorStoreContext.Provider value={createEditorStore(...)}> で包んで使う
 */
export const EditorStoreContext = createContext<EditorStore | null>(null);

/**
 * ストアから必要な値だけを取り出す (取り出した値が変わった時だけ再描画される)
 * 例: const title = useEditorStore((s) => s.game.metadata.title);
 */
export function useEditorStore<T>(selector: (state: EditorState) => T): T {
  const store = useContext(EditorStoreContext);
  if (!store) throw new Error("useEditorStore must be used inside EditorStoreContext.Provider");
  return useStore(store, selector);
}
