import React from "react";

interface TabErrorBoundaryProps {
  children: React.ReactNode;
}

interface TabErrorBoundaryState {
  error: Error | null;
}

/**
 * タブの中身で描画中の例外が起きても、エディタ全体 (タブ・エラー一覧・ヘッダー) は消さない
 * タブを切り替えると作り直される (EditorApp で key にタブを渡す)
 */
export class TabErrorBoundary extends React.Component<TabErrorBoundaryProps, TabErrorBoundaryState> {
  override state: TabErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): TabErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("タブの表示中にエラーが起きました", error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-rose-800 bg-rose-950/40 p-4 text-sm text-rose-100">
        <p className="font-bold">この画面を表示できませんでした。</p>
        <p className="text-xs text-rose-200/80">
          ほかのタブは使えます。取り消し（Ctrl+Z）で直前の操作を戻してから、もう一度表示してみてください。
        </p>
        <button
          onClick={() => this.setState({ error: null })}
          className="rounded-md border border-rose-700 bg-rose-900/60 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
        >
          もう一度表示する
        </button>
      </div>
    );
  }
}
