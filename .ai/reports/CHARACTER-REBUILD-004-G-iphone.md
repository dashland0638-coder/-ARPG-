# CHARACTER-REBUILD-004-G: iPhone 実機確認環境

## テスト URL(iPhone 17 Safari)
- `https://dashland0638-coder.github.io/-ARPG-/pr/171/?dev=1&body=sheet&costume=review`
- 3 つのパラメータが揃った時だけ作業用 GLB を読む(`reviewCostumeRequested`)。どれか欠けると今まで通り。

## 使うモデル
| 項目 | 値 |
|---|---|
| ファイル | `art/characters/warrior/review/warrior_wm4_sheet.glb`(`rebuild/` の作業用ビルドの複製、git 管理) |
| 元の commit | `cc2f0e4`(顔レビュー第 5 回 PASS) |
| 版 | sha256 先頭 12 桁 `5650593039f7`(単体テストでファイルと照合) |
| サイズ | 2,785,996 B |
| 配信 | `dev-review/warrior_wm4_sheet.glb`。PR プレビューの build と手元の開発サーバーだけ。`public/` には置かない |

## 安全策
- 通常プレイ・`?dev=1&body=sheet` だけでは読まない(E2E)。
- 実機確認 URL では出荷用 GLB `warrior_main.glb` を先読みしない(E2E でリクエストが無いことを確認)。
- 読み込み中・失敗の間は姿のメッシュを全部隠す。レガシーの体・出荷用 GLB を代わりに出さない(E2E: 404 で写るメッシュ 0)。
- 失敗は赤い帯(`#review-costume`)に URL と理由、`nothing shown in its place`。
- main の公開版の dist に `dev-review/` は入らない(build して確認)。出荷用 GLB `public/models/characters/warrior/warrior_main.glb`(2,790,584 B)は変更なし。

## 画面
- 上端の帯: ファイル名・commit・版・状態(OK / loading / ERROR)・読み込み時間・LOD・FPS・描画回数・三角形。
- 顔確認モード(タイトルの顔確認ボタン): 正面・45°・横・後頭部・下から、ドラッグで回転、顔 / 全身の距離、姿勢(待機・踏み込みなど)。上の情報行に `[REVIEW] ファイル commit 版 状態`。縦向きで使える。
- ゲーム: 横向きのみ(縦向きは既存の「端末を横向きに」表示)。待機・歩行・走行・攻撃・スキル・回避をゲームのカメラで確認。

## 画像(`img/CHARACTER-REBUILD-004/iphone/`、402×874 / 874×402 のエミュレーション)
- `portrait-facepreview-body.jpg`: 全身 正面 / 45° / 横 / 背面
- `portrait-facepreview-face.jpg`: 顔 正面 / 45° / 横 / 後頭部
- `landscape-game-motions.jpg`: 待機・歩行・攻撃・スキル(帯つき)
- `portrait-game-rotate-prompt.jpg`: 縦向きのゲームは横向きの案内(既存の仕様)
- `emulated-measurements.json`: 下の数値の元データ

## 計測(デスクトップのソフトウェア描画によるエミュレーション。実機の値ではない)
| 項目 | 値 |
|---|---|
| タイトルまで | 2.2 s(縦) |
| 作業用 GLB が付くまで | 4.6 s(縦) |
| GLB 読み込み | 620〜833 ms(ローカル配信) |
| ゲーム距離の LOD1 | 12,443 三角形(出荷用 9,111 から +37%) |
| LOD0 / LOD2 | 28,962 / 3,309 |
| 材質・テクスチャ | 1 / 4(GPU 約 22.4 MB、出荷用と同じ) |
| 1 フレームの描画回数 | 23〜74(場面・動作で変わる) |
| 60 秒の連続動作 | JS ヒープ 59.8〜64.8 MB で増えない、エラー 0 |
| FPS | 7〜9(ソフトウェア描画のため参考外) |

FPS・メモリ・長時間の安定性の判定は iPhone 17 実機の確認待ち。

## テスト
- 単体: 2,643 pass / 0 fail(新規 `tests/unit/character-review-costume.test.js` 4 件)
- E2E: `review-costume-dev`(新規 3 件)・`costume-source-of-truth`・`body-sheet-dev`・`face-preview` 計 19 pass

## 未解決・注意
- 実機での表示・操作・FPS・長時間動作は未確認(Human の確認待ち)。
- ゲーム画面は横向き専用。縦向きは顔確認モードで確認する。
- 実機確認モードのゲーム中に後から付く武器メッシュ(武器の持ち替え)は、読み込み失敗時の隠す対象に入らない。初期の姿は全部隠れる。
- 顔・髪の既知の未解決事項(下唇下の折れ、顎下の角、LOD1 の G4、GLB 容量の余裕 14.0 KB、頬の髪の隙間)は変わらず。
- GLB を作り直したら `review/` へ複製し、`REVIEW_COSTUMES.warrior` の version・bytes・commit を更新する(単体テストが不一致を検出)。
