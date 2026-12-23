# CHARACTER-REBUILD-004-B 剣士の見た目の依存関係と、旧い姿の残存防止

DESIGN-SOURCE-OF-TRUTH-001。調査は実際のコード経路(どの関数がどのモデルを選び、描くか)を追い、E2E で通常プレイ・テストモードの両方を確かめた。

## 1. デザインの正本の順位(剣士)

1. GPT で承認した剣士の設定画(`art/characters/_concept/`、REBUILD-004 の `sheet3_landmarks.json` が数値化)
2. 承認済みの造形・数値仕様(`.ai/reports/CHARACTER-REBUILD-002-plan.md`、`CHARACTER-REBUILD-004-step1-3.md`)
3. Human Decision の記録(DEC-055 / DEC-056、各タスクの記録)

旧モデル・過去の実装は技術的な互換性の参考に限る(下の §3)。

## 2. 剣士に関係する資産と、実際の表示経路

| 資産 | 場所 | 役割 | 表示経路に乗るか |
|---|---|---|---|
| 出荷 GLB(v4 オリーブのジャケット、仮の顔 Variant F) | `public/models/characters/warrior/warrior_main.glb` sha256 `bf5e2df89d6a…` | 今の新メインの見た目 | 乗る(新メイン選択時) |
| その .blend(マスター) | `art/characters/warrior/warrior_main.blend` | ビルドの出力 | 乗らない |
| 生成スクリプト(v4) | `tools/blender/characters/warrior_main.py`、`tools/blender/sfchar/*`、`tools/blender/build_character.py` | 出荷 GLB を作る | 乗らない(ビルド時のみ) |
| 再構築中の衣装(REBUILD-003) | `tools/blender/characters/warrior_costume.py` → 作業用の出力先(git 管理外) | 新デザインの作りかけ | 乗らない(出荷先は品質ゲート合格まで書かない) |
| 顔の hand-off / 作業 .blend | `art/characters/warrior/head/` | 顔の将来の差し替え | 乗らない |
| 外部生成 GLB | `art/characters/warrior/external/originals/`、`trials/` | 形状の参考 | 乗らない(ゲームのコードから参照なし) |
| レガシーの手続き型の体 | `src/legacy/parts/06-player-enemy.js` `buildPlayer()`、`05-rendering-rig.js` | 骨のピボット(モーションが回す Group)+ 旧い見た目 | 新メイン時は層 31(描かれない)。§4 の場合は見える |
| 衣装の登録 | `src/core/character-costume.js` `MAIN_COSTUMES` | id・URL・版・予算 | — |
| 読み込み | `src/render/character-glb.js` | URL ごとに 1 回、検査 | — |
| 表示の切り替え | `src/legacy/parts/20-character-costume.js` | 毎フレーム `activeCostume` で決める | — |
| セーブ | `src/legacy/parts/09-save-load.js` `costumes` | 新メイン / レガシーの選択 | — |

表示の経路: `buildPlayer()` → 末尾の `attachCostume()` が枠を付ける → 描画の直前に `syncCostumes(scene)`(`05-rendering-rig.js:150`。顔確認モードは `18-face-preview.js:426`)→ `activeCostume()` が新メインなら GLB の複製を付け、レガシーのメッシュを層 31 へ。使う所は主人公・支援の姿・顔確認モード。開発モードと通常プレイでモデルの選び方は同じ(`?dev=1` で変わるのは `window.__costume` と赤い帯だけ)。

LOD: 同じ GLB の中の LOD0/1/2(別ファイル無し)。テスト・開発専用のモデルファイルは無い(E2E は出荷 GLB を読む)。

## 3. 旧い資産の役割の区別

| 資産 | 残す理由(技術) | 旧い見た目として出るか |
|---|---|---|
| レガシーの手続き型の体のリグ(ピボット) | 既存のモーション・判定・タイミングのコードが回す。GLB の骨はこれに従う | 新メイン時は出ない |
| レガシーの体のメッシュ | GLB が読めない時・上位職の転身・影の旅人・顔確認の比較で使う(§4) | §4 の場合だけ出る |
| 共通骨格 SF-Humanoid-L1 | 全職の GLB が共有 | — |
| v4 の生成スクリプト | 段階 7 で新デザインの出荷へ切り替えるまで、出荷 GLB を再現できる唯一の手段 | 出荷 GLB を通して出る(今の新メインそのもの) |

段階 7(新デザインの出荷)で整理するもの: v4 の生成スクリプト(`warrior_main.py` のうち新衣装へ移らない部分)、`MAIN_COSTUMES.warrior.design` の更新、剣士のレガシー切り替え(設定「衣装」とセーブの `legacy`)の扱い。セーブの `costumes.warrior === 'legacy'` は読み込みで捨てず新メインとして扱う案が有力(セーブ互換を壊さず旧い姿を出さない)。段階 7 のタスクで Reviewer と決める。

## 4. 旧い姿が見える経路(すべて)と今回の扱い

| 経路 | 以前 | 今回から |
|---|---|---|
| GLB 読み込み中(起動直後) | レガシー | 同じ(先読みで通常は開始前に終わる)。印は `legacy` |
| GLB の読み込み失敗 / 検査失敗 | `console.warn` だけ(黙っていた) | `console.error('[costume] <url>: <理由> (showing the legacy body instead)')`、問題の記録 `costumeAssetProblems()`、`?dev=1` は赤い帯 `#costume-error` |
| 取り付け失敗 | `console.warn` | `console.error`(例外ごと)+ 問題の記録 `recordCostumeProblem` + 赤い帯 |
| 別の衣装 id の GLB(置き間違い) | 検査なし(表示された) | 読み込みで検査し失敗扱い |
| HTTP キャッシュの古い GLB | URL に版が無く、出得た | `?v=<sha256 先頭>`。GLB を更新すると URL が変わる |
| ユーザーがレガシーを選択 | レガシー | 同じ(段階 7 で見直す、§3) |
| 上位職の転身中・影の旅人 | レガシー | 同じ(新メインの GLB が無い姿。転身の装飾を壊さない) |
| 顔確認モードの比較(`forceLegacy`) | レガシー | 同じ(開発用の比較、ゲームの表示ではない) |
| Service Worker | 無し | 無し |

本番で読み込みに失敗した時は、遊べることを優先してレガシーの体で続ける。ただし黙らない(上記)。「品質ゲート合格前に出荷 GLB を変えない」既定の安全策は変えていない(REBUILD-002 段階 1 の作業用の出力先)。

## 5. 追加した検出

- `MAIN_COSTUMES.warrior.version = 'bf5e2df89d6a'`(出荷 GLB の sha256 の先頭)、`design = 'v4-olive-jacket'`。
- 単体: `tests/unit/character-glb-asset.test.js` が「version = 出荷 GLB の sha256 の先頭」「GLB のノードの `sf_costume` = 衣装 id」を確かめる。GLB を更新して version を直し忘れると落ちる。`tests/unit/character-costume.test.js` が `costumeAssetPath` / `costumeMarker`。
- 単体 `tests/unit/character-glb-validate.test.js`: 別の衣装 id・id の無い GLB を検査が拒む、問題の記録。
- `build_character.py --ship` は書き出した GLB の sha256 と、`MAIN_COSTUMES` に入れる version を表示する。
- E2E `tests/costume-source-of-truth.spec.js`(6 件):
  1. 通常プレイ: 版つき URL の GLB を読み、**配信されたバイトの sha256 の先頭 = version**、`<html data-costume>` = `main:warrior_main:v4-olive-jacket:bf5e2df89d6a`
  2. テストモード(`?dev=1`): 同じ
  3. キャッシュ無効(CDP `Network.setCacheDisabled`)でも同じ印・同じハッシュ、304 無し。各テストは空のキャッシュで始まるため、これは 1 の再確認に近い。「GLB の更新が反映される」ことを保証するのは単体のハッシュ一致と URL の `?v=`
  4. GLB を失敗させると、`?dev=1` で赤い帯(URL と理由)、印は `legacy`、`console.error` に `[costume]` と URL
  5. 通常プレイで失敗させると、帯は出ず、印と `console.error`
  6. 取り付けを失敗させると(連結コードの差し替え)、赤い帯・印 `legacy`・問題の記録・`console.error`

## 6. 結果

| 確認 | 結果 |
|---|---|
| 単体テスト | 2631 / 2631 |
| build | OK |
| E2E(新規 6 件) | 6 / 6 |
| E2E(関係する既存: character-pipeline / character-visual-budget / menu-character-layout / face-preview) | 22 / 22 |

Reviewer(Round 1 PASS、should-fix 3・nit 4)の指摘はすべて反映した: 配信バイトのハッシュ検査、id 不一致の単体テスト、取り付け失敗の記録、version 12 桁の検査、キャッシュ無効テストの意味の明記、印の 1 フレーム遅れの解消、`--ship` の version 表示。

途中で見つけた不具合: 印の変数を `let` で宣言していたため、連結順で `syncCostumes` が先に走り TDZ の例外になった(新しい E2E が検出)。`var` にして直した。

## 7. 完了条件(004-B §7)との対応

| # | 条件 | 状態 |
|---|---|---|
| 1 | 新しいデザインが実際に表示される | 未(新デザインはまだ作りかけ。出荷 GLB は v4。表示される版は印で常に分かる) |
| 2 | 正面・側面・背面が設定画に一致 | 未(REBUILD-004 で作業中) |
| 3 | 旧モデルの視覚的な残存がない | 仕組みは完了(印・版・id 検査)。新デザインの出荷時に確かめる |
| 4 | 意図しないフォールバックがない | 完了(失敗は必ず console.error、開発時は帯。E2E で確認) |
| 5 | 通常プレイ・テストモードで確認 | 完了(E2E 1・2) |
| 6 | モーション・判定・LOD が正常 | 既存 E2E 22/22 |
| 7 | 品質ゲートと独立 Reviewer | Reviewer は本レポートとコードを対象に実施 |

1・2 は新デザインが品質ゲートに合格して出荷される段階 7 で満たす。今回の仕組みはその時に「新しい版が本当に出ている」ことを自動で確かめるためのもの。

## 8. 残り 7 職への適用

新しいデザインが承認されたら、職ごとに次を行う。

1. その職の `MAIN_COSTUMES` の行に `version`(GLB の sha256 先頭 12 桁)と `design` を入れ、GLB のノードに `sf_costume` = id を書く(`build_character.py` が既に書く)。
2. 上の単体テストと E2E を職ごとに広げる(`costume-source-of-truth.spec.js` の職をパラメータにする)。
3. §4 の表の経路をその職について確かめ、旧い見た目の生成スクリプトは出荷の切り替え時に整理する。
