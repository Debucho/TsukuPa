# ツクパ（TsukuPa!）

ブラウザだけで10秒のミニゲームを作り、URLひとつで共有して遊べるツールです。ドット絵・効果音・BGMも、その場で作れます。

- 公開先：<https://debucho.github.io/TsukuPa/>（公開の準備中）
- インストールもアカウント登録も要りません。サーバーを持たず、作ったゲームは、ブラウザの中と、共有する URL・ゲームファイルにだけ置かれます（通報するときだけ、通報の内容が Google フォームに送られます）。
- ツクパとサンプルのゲームは、全年齢向けに作っています。ほかの人が作ったゲームの中身は、ツクパの運営は確認していません。

## できること

- **作る**：エディタで、オブジェクトを置き、「クリックしたら」「ぶつかったら」などのきっかけと動作を組み合わせて、10秒で終わるゲームを作ります。
  - 基本設定（タイトル・制限時間・クリアとミスの決め方）
  - オブジェクトの配置と、カウンタ（数を数える入れ物）
  - ロジック（きっかけ・条件・動作。よく使う形はひな形から選べます）
  - 32×32のドット絵（16色、最大4コマのアニメーション）
  - 効果音と BGM（波形の合成と、最大5トラックのピアノロール）
- **遊ぶ**：作ったゲームは、その場でテストプレイできます。
- **共有する**：ゲームのデータを圧縮して URL に入れるので、URL を送るだけで遊んでもらえます。URL が長くなったゲームは、ゲームファイル（.json）でも共有できます。

サンプルとして、連打・ドラッグ・よけるの3つのゲームが入っています。

## 共有されたゲームについて

共有URLやゲームファイルで開いたゲームは、遊ぶ前に「ほかの人が作ったゲームです」という注意画面を出します。問題のあるゲームを見つけたら、注意画面の［通報する］から教えてください。内容を確認して、ツクパで表示しないようにすることがあります。

## 開発

Node.js と npm が必要です。

```bash
npm ci              # 依存のインストール
npm run dev         # 開発サーバー (http://localhost:3000)
npm run typecheck   # 型の検査
npm test            # テスト
npm run build       # 本番ビルド (dist/。公開先に合わせて /TsukuPa/ の下に置く)
npm run preview     # 本番ビルドの確認 (http://localhost:4173/TsukuPa/)
```

`git pull` などで依存（`package.json`・`package-lock.json`）が変わったら、`npm ci` で入れ直してください。Windows では、先に `npm run dev` や `npm run preview` を止めておかないと、使用中のファイルを消せずに失敗することがあります（`EPERM`）。

使っている主なもの：TypeScript、React、Vite、Tailwind CSS、Zod（ゲームのデータの決まり）、zustand と immer（エディタの編集データ）、Canvas 2D（描画）、Web Audio API（音）。

### 作りの決まり

- ゲームはすべて1つの JSON で表します。決まりは `src/schemas` の Zod スキーマが正です。
- 外部の画像や音声のファイルは使いません。絵も音も、JSON の中の値から作ります。
- 開発の進み具合は `docs/STATUS.md`、開発のための案内は `CLAUDE.md` にあります。

## ライセンス

- ツクパのソースコード：[MIT License](LICENSE)（Copyright (c) 2026 Debucho）
- 配布物に入るライブラリのライセンス：[`public/licenses/THIRD_PARTY_NOTICES.txt`](public/licenses/THIRD_PARTY_NOTICES.txt)
- 同梱のフォント（Noto Sans JP）：[SIL Open Font License 1.1](public/licenses/noto-sans-jp-OFL.txt)
