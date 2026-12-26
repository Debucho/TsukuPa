# 仕様書と実装の差分一覧

当初仕様書（リポジトリ直下の2つの仕様書）と現在の実装の差分をまとめます。
**食い違いがあるときは実装（`src/schemas`、`src/runtime`）が正**です。仕様書本体は当初の記録として残し、差分はこのファイルで管理します。

最終確認: 2026-12-26

## コアデータ構造（JSONスキーマ）仕様書との差分

| 項目 | 仕様書 | 実装 | 実装箇所 |
|---|---|---|---|
| 勝敗ルールのキー名 | `gameRules` | `rules` | `src/schemas/game.ts` |
| エディタ補助情報のキー名 | `editorMetadata`（Drive STATUS の表記） | `editor`（任意項目） | `src/schemas/editor.ts` |
| タイムアップ判定 | `TIMEOUT_CLEAR` / `COUNTER_CHECK` | `TIMEOUT_FAIL` を追加（既定値）。`COUNTER_CHECK` の比較は `>=` / `==` / `<=` | `src/schemas/rules.ts` |
| ルールの追加項目 | なし | `instruction`（開始時の指示文、最大20文字、既定「クリアしろ！」）、`clearSoundId`、`failSoundId` | `src/schemas/rules.ts` |
| トリガー | 6種（MOUSE_DOWN, MOUSE_HOLD, MOUSE_UP, DRAGGING, DROP/COLLISION, COUNTER_REACHED） | `TICK`（毎フレーム）と `GAME_START`（開始時）を追加。2026-11-17 に `GAME_CLEARED`（クリアしたとき）と `GAME_FAILED`（ミスしたとき）を追加。この2つのイベントでは、動作は `SET_VISIBILITY`・`CHANGE_ANIMATION`・`PLAY_ANIMATION`・`CHANGE_SCALE`・`PLAY_SE` だけを使える（スキーマで検査） | `src/schemas/event.ts` |
| 条件 | カウンタ比較（`==` `>=` `<=` `!=`）、表示状態 | 比較演算子に `>` `<` を追加。`OBJECT_POSITION`（x/y座標の比較）を追加 | `src/schemas/event.ts` |
| アニメーションの制御 | フレーム切り替え | `CHANGE_ANIMATION` はそのコマで止める（画面では「コマを切り替えて止める」）。2026-11-17 に `PLAY_ANIMATION`（止めたアニメーションを再生する）と、オブジェクトの `startAnimationStopped`（最初は止めておく。省略可）を追加 | `src/schemas/event.ts`, `src/schemas/object.ts` |
| MOVE（直線） | 速度・角度 | `wrap`（画面外に出たら反対側のランダム位置から再登場）を追加 | `src/schemas/event.ts` |
| カウンタ操作 | +1 / -1 / 値代入 | `ADD` / `SUB` / `SET` と任意の整数 `value` | `src/schemas/event.ts` |
| イベントの実行対象 | オブジェクトに紐づく、または全体 | `targetObjectId`（全体の場合は `null`）。`conditions` はAND評価、`actions` は1個以上 | `src/schemas/event.ts` |
| SE波形 | 矩形波／三角波／ノイズ | `sawtooth`（ノコギリ波）を追加 | `src/schemas/audio.ts` |
| SEの高さの変化 `frequencyChange` | スキーマのコメントは「Hz/秒」 | 実行エンジンは**音の終わりまでの変化量**として扱う（終わりの高さ＝始めの高さ＋変化。20〜4000Hzに収める）。エディタもこの意味で表示する（2026-10-30 確認） | `src/runtime/audio/synth.ts` |
| SEの減衰 `decay` | 0〜1 の減衰時間 | 実行エンジンでは使われていない（音量は長さに合わせて必ず下がる）。エディタには出さず、値はそのまま残す（2026-10-30 決定） | `src/runtime/audio/synth.ts` |
| BGMトラックの音色 | 主旋律・副旋律（ベース）・ノイズドラム | 主旋律＝矩形波、ベース＝**三角波**、ドラム＝ノイズ（ランタイム仕様書の「矩形波×2」とも異なる）。ドラムの種類は次の行「BGMドラムの種類」を参照 | `src/runtime/audio/synth.ts` |
| BGMドラムの種類 | ノイズのみ | `note` の値で種類を表す（GM の打楽器の割り当てに合わせる）：36＝キック、38＝スネア、42＝ハイハット。それ以外の値は以前と同じノイズ。種類の違うドラムは同じステップで重ねられる（2026-10-30 追加） | `src/runtime/audio/synth.ts`, `src/editor/sound/piano-roll.ts` |
| BGMトラックの数 | 3トラック固定 | `tracks.extra`（省略可、最大2つ）を追加。各トラックは `instrument`（`square`／`triangle`／`sawtooth`／`drum`）と `notes`。最初の3トラックは変わらず、以前のデータもそのまま読める。トラックが増えた分だけ全体の音量を下げる（2026-10-30 追加） | `src/schemas/audio.ts`, `src/runtime/audio/synth.ts` |
| BGMノート | 8小節分のノート配列 | 128ステップ（8小節×16）、MIDIノート24〜96、休符 -1、長さ1〜16、ベロシティ。BPMは60〜240 | `src/schemas/audio.ts` |
| 制限時間 | 秒またはフレーム単位、既定10秒 | 秒単位の整数のみ、1〜15秒、既定10秒 | `src/schemas/metadata.ts` |
| メタデータの追加項目 | タイトル、作者、制限時間、背景色 | `id`、`description`（最大100文字）、`screen`（既定480×270）、`version` を追加。作者名は最大30文字 | `src/schemas/metadata.ts` |
| スプライト | 32×32、2〜4フレーム、パレット配列またはBase64 | 1フレーム＝1024要素（0〜15のパレット番号配列、または1024文字のHEX文字列）。1〜4フレーム、パレット最大16色、1〜30fps。Base64形式は未対応 | `src/schemas/sprite.ts` |
| 大型スプライト | Drive STATUS では64×64も想定 | 未対応（フレームデータは32×32＝1024ピクセル固定） | `src/schemas/sprite.ts` |
| オブジェクトの追加項目 | 座標、サイズ、表示、スプライト、当たり判定、ローカルカウンタ | `layer`（描画順0〜100）、当たり判定の `isTrigger` を追加 | `src/schemas/object.ts` |
| カウンタ | 初期上限8個、最大16個 | スキーマ上は最大16個のみ制限（初期上限8個はエディタUI側の仕様として未実装）。ラベル最大20文字、`visible`（HUD表示）を追加 | `src/schemas/counter.ts` |
| 各要素の上限 | 規定なし | スプライト32、SE16、オブジェクト32、イベント64 | `src/schemas/game.ts` |
| ID形式 | 一意なID | カウンタ・オブジェクト・イベントは `^[a-zA-Z0-9_-]+$`。スプライト・SEは1文字以上の任意文字列 | 各スキーマ |
| 画面解像度 | 480×270（Drive STATUS では320×180も候補） | 480×270で運用 | `src/schemas/metadata.ts`, `src/runtime` |

## 最小実行エンジン（ランタイム）仕様書との差分

| 項目 | 仕様書 | 実装 | 実装箇所 |
|---|---|---|---|
| ゲームステート | READY → PLAYING → CLEAR / FAIL → RESULT | `READY` / `PLAYING` / `CLEAR` / `FAIL` の4つ（RESULTは独立ステートにせず、CLEAR / FAIL 中に結果演出） | `src/runtime/types.ts` |
| 共有URL | `#game=...` | 2026-12-03 から `#g=...`（項目名を短い名前にしてから deflate-raw で圧縮し、base64url にする。Discord の2,000文字に収めるため。`docs/share-url-length-design.md`）。これまでの `#game=...`（lz-string）と、旧形式（ハッシュに圧縮データだけ）も読み込み可 | `src/serializer/codec.ts`, `src/serializer/share-format.ts` |
| ドラッグできるオブジェクト | ドラッグ中のオブジェクトの座標追従（対象の決まりは規定なし） | `DRAGGING` か `DROP` のイベントの対象になっているオブジェクトだけをドラッグできる。押した位置の前面のオブジェクトがドラッグできないときは、後ろのオブジェクトもつかまない（2026-10-22 変更。それまではどのオブジェクトもドラッグできた） | `src/runtime/input/input.ts`, `src/runtime/engine/game-engine.ts` |
| サンプル名 | スイカ割り／ゴミ分別／メテオ回避 | スイカ割りクラッシュ！／ゴミ箱シュート！／メテオフォールサバイバル！ | `src/fixtures` |
| メテオ回避の操作 | マウスが隕石に触れたらミス | プレイヤーオブジェクトがマウスに追従（`HOMING` の `MOUSE`）、その衝突でミス。岩3個が `wrap` で再落下。使っていなかったカウンタ「生存タイム」（`cnt_time_survived`。ずっと0のまま）は外した（2026-12-26） | `src/fixtures/dodge-rock.ts` |
| マウスを追いかける動き（`HOMING` の `MOUSE`） | 規定なし | ゲームが始まってから、ポインタが一度でもステージ（Canvas）に入るまでは動かない。始まったとき（自動リプレイを含む）に中にあれば、すぐ追いかける。入ったあとで外に出たら、ステージの端に向かう。データの形は変わらない（2026-12-26 変更。それまでは、始まったときに外にあると端へ飛んでいった） | `src/runtime/input/input.ts`, `src/runtime/engine/evaluator.ts` |
| 追加UI | サンプル切替、リプレイ、ポーズ、当たり判定表示 | ミュート、自動リプレイ、共有URLのコピー、JSON読み込みを追加 | `src/runtime/components/ControlPanel.tsx` |

## 更新ルール

- スキーマやランタイムの仕様を変えたら、同じコミットでこの表を更新する。
- 仕様書本体を書き換える場合は、この表の該当行を削除する。
