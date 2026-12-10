# CHARACTER-PIPELINE-001 — Blender × Three.js キャラクター3D制作基盤構築・剣士プロトタイプ実証

Status: REVIEWING（CHARACTER-CLOTHING-REBUILD-001 の剣士 v4。独立 Reviewer の判定待ち）

Analysis: .ai/reports/CHARACTER-PIPELINE-001-analysis.md（branch `claude/character-pipeline-blender-threejs-19to9x` @ `7e5a5b3`）

## Approval
- [x] Approved
- Approval type: Agent Approval（Human の依頼文が Goal・制約・完了条件を定め、「調査・設計・実装・テストを自律的に進める」「PR作成まで自律的に実行」と指示）
- Escalation Check: E-1（設定画の比率と 5 頭身の前提の衝突。下の Escalation）。その他は既存仕様・コード・テストから判断（Human の決めた上限〔三角形 35,000/人、DEC-048 E-2 = A〕は LOD で守った）
- Approved by / date / where: Planner (Agent) / 2026-12-09 / Claude Code セッション（branch `claude/character-pipeline-blender-threejs-19to9x`）
- Scope of approval: 下の Files To Change。main への merge はしない
- Persistence: 許可（branch: `claude/character-pipeline-blender-threejs-19to9x`、根拠: セッションの作業ブランチの割当）

Implementation: ALLOWED

## Goal
コード主体のプロシージャルキャラクターから、Blender で制作した本格的な 3D モデルを Three.js に統合する方式へ移行する。制作環境・アセット管理・共通骨格・検証基盤を構築し、剣士 1 体の実際にゲーム内で動く 3D プロトタイプを完成させる。

## Request
Phase 0（調査）→ 1（Blender 基盤）→ 2（共通構造）→ 3（剣士の完成モデル）→ 4（Three.js 統合）→ 5（モーション検証）→ 6（性能）→ 7（新旧衣装共存）。依頼文の全文は PR 本文の Goal を参照。

## Constraints
5 頭身・8 職・キャラクター性・既存モーション・戦闘・移動速度・攻撃判定/タイミング・カメラ・既存衣装・セーブ互換を変えない。旧モデルはレガシー衣装として残す。参考画像の人物・衣装を再現しない。既存テストを削除・弱体化しない。

## Current Implementation
`.ai/reports/CHARACTER-PIPELINE-001-analysis.md`（ピボットの Group によるリグ・手続きのモーション・約 160 メッシュの姿・3D 資産なし）。

## Implementation Plan
1. 共通骨格 SF-Humanoid-L1 を BUILD の式から作る（`src/core/character-rig.js`）。Blender 用の仕様 JSON を書き出す
2. `tools/blender/`: 造形の道具（ロフト・房・スクリプトによるスカルプト）・素材・焼き込み・骨・ウェイト・LOD・書き出し・検証・確認用の描画
3. 剣士 `warrior_main`（頭・顔・髪・身体・インナー・アウター・ボトム・ベルト/ポーチ・腕部・脚部・ブーツ・大剣・装飾）
4. `src/render/character-glb.js`（読み込み・複製・ピボット差分のスキニング・骨に追従する輪郭線/壁越しの殻・LOD）、`20-character-costume.js`（衣装の枠・層での切り替え・武器の差し替え）
5. 衣装の登録・セーブの純追加・設定の「衣装」
6. Unit（骨格・衣装・GLB の構造）・E2E（表示・骨 = ピボット・モーション・切替・セーブ・上位職）・性能の計測
7. ドキュメント（DEC-055、`docs/CHARACTER_PIPELINE.md`、`tools/blender/README.md`、報告）

## Files To Change
新規: `src/core/character-rig.js`、`src/core/character-costume.js`、`src/render/character-glb.js`、`src/legacy/parts/20-character-costume.js`、`tools/blender/**`、`tools/character-pipeline/**`、`public/models/characters/warrior/warrior_main.glb`、`art/characters/warrior/**`、`tests/unit/character-{rig,costume,glb-asset}.test.js`、`tests/character-pipeline.spec.js`、ドキュメント。
変更: `src/legacy/concat-plugin.js`、`src/legacy/parts/{05,06,09,10,14-hud-boot,18}-*.js`、`src/core/state.js`、`src/render/character-shading.js`、`index.html`、`tests/character-visual-budget.spec.js`、`tests/menu-character-layout.spec.js`、`ARCHITECTURE.md`、`docs/README.md`、`.gitignore`。

## Files Not To Change
攻撃判定・移動・タイミング（`11-combat-actions.js`・`core/*` の戦闘）、CLIPS・姿勢のコード、カメラ、BUILD の値、レガシーの姿の組み立て（buildPlayer の部位）、セーブの SAVE_VERSION、`basefile.html`。

## Test Plan
build / unit 全件 / Protocol / `tests/character-pipeline.spec.js` / 関連する既存 E2E（visual-budget・weapon-visual・material・palette・clothing・face-preview・menu-layout・settings・save-load・guest-companion・weapon-stow・character-motion）/ GLB 構造（unit + `inspect.py`）/ 性能（`tools/character-pipeline/perf-costume.mjs`）/ CI。

## Acceptance Criteria
依頼の完了条件 1〜15。

## Risks
- レガシーの部位の `.visible` を切り替えるコードとの衝突 → 層で隠し、毎フレーム置き直す
- GLB の読み込み失敗 → レガシーのまま（`activeCostume`）
- 三角形の上限 → LOD1（ゲームの距離）/ LOD2（壁越しの影）

## Rollback
設定「衣装」→ レガシー（即時）。コードでは `MAIN_COSTUMES.warrior.status` を `'planned'` にすれば全員レガシー。

## Out of Scope
残り 7 職のモデル（設計と手順は `docs/CHARACTER_PIPELINE.md` §7）、表情のシェイプキー、Draco/meshopt 圧縮。

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| CP-1 | GLB の骨 = レガシーのピボットの写し、ピボット差分でスキニング | 依頼「既存モーションの骨格構造を調査し互換性を優先」「骨格を無理に統一して既存モーションを破壊することは禁止」、コード（ピボットの Group のリグ） | 新骨格 + AnimationClip |
| CP-2 | レガシーの体は描画の層 31 で隠す | 依頼「旧モデルをすぐに削除しない・戻せる」、コード（部位の `.visible` を他所が使う） | `.visible` / 破棄して作り直す |
| CP-3 | 上位職の転身中はレガシー | コード（転身の装飾はレガシーの体のピボットに付く）、依頼「今回は剣士のみ」 | 戦騎士にも GLB を流用（装飾が浮く） |
| CP-4 | 1 体 1 Material のアトラス（1024²）、金属度の上限 0.65 | 依頼 Phase 6「テクスチャアトラス・マテリアル共有」、撮影で金属が黒く見えた | 部位ごとの Material（描画回数が増える） |
| CP-5 | LOD1 をゲームのカメラの距離、LOD0 を近景で使う | Human Decision DEC-048 E-2 = A（三角形 35,000/人）、依頼「LOD を検討」 | 上限を上げる（Human の判断が要る） |
| CP-6 | 設定の本番の項目に「衣装」を足す（12 → 13） | 依頼 Phase 4「新旧衣装を切り替えられるようにする」Phase 7「衣装切替が可能」 | 開発用 UI だけ（遊ぶ人が戻せない） |
| CP-7 | GLB の容量の目安 2.6 → 2.8 MB（LOD2 の分） | 自分で決めた予算（Human の決定ではない）。三角形の上限を守るための LOD2 | LOD2 を持たない（上限 35,000 を超える） |
| CP-8 | 新メインのデザインの正本を Human 提供の設定画（`art/characters/_concept/main-pattern-sheet.png`）にし、剣士を作り直す（v2）。`docs/CHARACTERS.md` の外見はレガシーの仕様として残す | Human の品質ゲート「承認済みのキャラクター設定画をデザインの基準とし…独立して再現」「既存衣装も独立した別パターンとして保持」 | v1（文章とレガシー配色から作った姿）を続ける |
| CP-10 | 設定画 v2（`main-pattern-sheet-v2.png`）と CHARACTER-DESIGN-REFINEMENT-001 で頭（15 断面の構造の頭）・髪・衣装を作り直す（v3） | Human の依頼 REFINEMENT-001・「設定画を更新します」 | v2 を続ける |
| CP-11 | CHARACTER-CLOTHING-REBUILD-001: 衣服を構造から新規に作る（v4）。オーバーサイズは袖・ドロップショルダー・身頃の奥行き・襟/フードで出し、身頃の幅は腕の休めの位置（x=±0.30）の内側に収める。ワイドパンツは内外の半径を分けた断面 | Human の依頼（最優先 3 点）、コード（休めの姿勢で腕が真下・x=±0.30、骨格を変えない制約） | 身頃を横に広げる（手が貫通する）/ 骨格を変える（禁止） |
| CP-12 | 焼き込みの AO の届く距離 0.18・肌と目の AO の重み 0.45 | 撮影で顔が髪の房の AO で灰色になった（技術判断） | AO を弱めるだけ（服の陰影も消える） |
| CP-13 | GLB の予算を守るため LOD1 の比率を 0.34 に（ゲームの距離の三角形は約 21,000） | 自分で決めた予算 2.8 MB（CP-7）、Human の上限 35,000 | 予算を上げる |
| CP-9 | 技術品質とデザイン再現度を分けて記録し、デザイン品質の合否は確定しない（G-1 の Human 判断と G-2/G-3 の残り）。8 職の横展開は始めない | Human の品質ゲート 1・7 と「8クラスへの横展開は…基準を満たしてから」 | 合格を宣言して横展開へ進む |

## Escalation
- **E-1（G-1 頭身と設定画の比率）**: → **解決**: Human の後の依頼（REFINEMENT-001「5頭身という既存方針は維持する」、CLOTHING-REBUILD-001「キャラクターの頭身変更」はスコープ外）で (a)。元の内容: 設定画の剣士はラベル「約 5 頭身」だが、絵は頭が大きく手足が短い。依頼の §2 は 5 頭身を変更禁止にしている。推奨 (a) 5 頭身を守る（全 8 職のモーション・判定・カメラに影響なし）/ (b) 頭だけ大きくする（頭身の再定義）。詳細 `.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md` §3

## Autonomy Metrics
（完了処理で記入）
- Human Escalation Count: 1（E-1）
- Human Decision Count: 1（E-1 → (a) 5 頭身を維持。後の依頼文で決定）
- Auto Fix Count:
- Reviewer Round Count:
- Test Retry Count:
- PR Created:

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-09 | Task | DRAFT → ANALYZING | Orchestrator | Phase 0 調査 |
| 2026-12-09 | Task | ANALYZING → APPROVED | Planner (Agent Approval) | Escalation なし |
| 2026-12-09 | Task | APPROVED → IMPLEMENTING | Orchestrator | |
| 2026-12-09 | Task | IMPLEMENTING → TESTING | Tester | |
| 2026-12-09 | Task | TESTING → IMPLEMENTING | Orchestrator | Human の品質ゲートと設定画を受け、剣士を設定画で作り直す（v2） |
| 2026-12-09 | Task | IMPLEMENTING → REVIEWING | Tester | unit 2601 pass / 関連 E2E 17 pass |
| 2026-12-09 | Task | REVIEWING → IMPLEMENTING | Orchestrator | 設定画 v2 + CHARACTER-DESIGN-REFINEMENT-001（v3）、前回 Reviewer の指摘の修正、main の取り込み（DEC-054 → DEC-055） |
| 2026-12-09 | Task | IMPLEMENTING → IMPLEMENTING | Orchestrator | CHARACTER-CLOTHING-REBUILD-001: 衣服を構造から作り直す（v4） |
| 2026-12-09 | Task | IMPLEMENTING → REVIEWING | Tester | unit 2626 pass / 関連 E2E 22 + 再実行 14 pass / 予算 problems none |

## CP-14 CHARACTER-SCULPT-REFINEMENT-002
- 状態：Reviewer 3 Round 目で FAIL（顔の頭蓋形状のみ）→ Escalation
- Human Decision 2：髪なしの頭部の卵形（頭蓋が広く顎が小さい）をどう扱うか
  - 推奨（A）：後続タスクとして、断面テーブルの調整ではなく頭部トポロジーを作り直す（Blender のスカルプトとリトポロジー）。受け入れ基準は 2b の正面と±90°
  - （B）：アニメ比率として S-1 のまま受け入れる
- Human Decision 2 = A（Human 回答済み）：頭部を SDF 解剖学スカルプトとクワッドリトポロジーで新規制作（`sfchar/headsdf.py`）。断面テーブルは削除した。独立 Reviewer を新しく起動して再レビューする
- 頭部の新規制作：独立 Reviewer Round 2 で PASS（a452ec0）。PR を作成する。7クラスへの展開は Human の承認後に開始する

## CP-15 CHARACTER-FACE-REBUILD-003（顔面構造の全面再設計）

- 方式：順序付きスカルプトスタック（`sfchar/headsdf.stack_sdf`）。頬の塊を足した後、顎の線と顎の下を平面で削る。形状案 A / C（ボリュームのブレンド）と D（スタック、採用）を比較した
- 検証：髪なし・髪ありで正面・45°・90°・反対側。ゲーム内 844×390（`design-fidelity.md` §9）
- E2E で見つかったジャケットと右前腕のめり込みを修正。腕の判定は、今の姿勢で焼いた見えている面で行う（`installVisibleBody`）
- 独立 Reviewer：§9 に記録
- 独立 Reviewer：Round 1 FAIL（D）、Round 2 FAIL（E）、Round 3 FAIL（F。8 項目中 4 PASS）。3 Round を使い切ったため Escalation（Human Decision 3）

## CP-16 Human Decision 3 = B（顔を人間の 3D アーティストに渡す）

- 体・衣装・プロポーション・髪・装備を凍結した（`art/characters/warrior/frozen-parts.json`、commit 680698c 時点）。顔以外のパーツが変わるとビルドが失敗する
- 頭部・顔を独立した作業に分けた
  - ハンドオフファイル：`art/characters/warrior/head/warrior_main_head_handoff.blend`（`tools/blender/export_head_handoff.py`）
  - 契約：`docs/CHARACTER_HEAD_HANDOFF.md`
- 組み込みの経路：`warrior_main_head.blend` があれば、ビルドはプロシージャルな頭の代わりにそれを使う。契約（名前・eyeuv・Transform の適用）と予算を確認する。往復の確認で同じ GLB（三角形数・容量）になった
- このセッションには人間の 3D アーティストがいない。指示どおり、顔の数値調整を再開せず、ここで止めて選択肢を示す（Human Decision 4）
- variant F は最終の見た目ではない。PR #171 は Draft のまま。merge しない

## CP-17 Human Decision 4 = C（顔のモデリングを保留）

- プロシージャルな顔の調整をすべて止めた。variant F は仮の顔で、最終の顔として承認されていない
- 体・衣装・髪・装備・武器・モーションはそのまま（`frozen-parts.json` でビルドが確認する）
- ハンドオフの Blender シーン・指示書・参考画像をそのまま残した
- 残っている顔の問題（Reviewer Round 3 の 4 項目）と、次の工程の要件・レビュー基準・CI の使い方を `docs/CHARACTER_FACE_NEXT_PHASE.md` にまとめた
- 再開の条件：モデリングの方法と、人間の 3D アーティストまたはライセンスの正しいベースメッシュが決まっていること
- PR #171 は Draft のまま。merge しない。この記録だけのコミットでは CI を使わない（`[skip ci]`）

## CP-18 CHARACTER-FACE-PIPELINE-001（顔の内製パイプライン）

- 顔の形は変えていない。variant F は仮の顔のまま。ゲームへの組み込みはしていない
- 環境：Blender 本体は無い。`bpy 5.3.1`（Python モジュール）で、読み込み・保存・Cycles の画像・計測・GLB / FBX の書き出しができる
- `tools/blender/face/face_work.py`：verify / list / new / info / render / compare / check / package / export
- 原本の保護：`art/characters/warrior/head/originals.json` のチェックサム、書き込み先の制限、`tests/unit/character-face-pipeline.test.js`
- 作業版：`art/characters/warrior/head/work/v001-baseline`（原本の複製。整理したシーン：パーツのコレクション、髪・首の切り替え、確認用のカメラと照明、部位の頂点グループ）
- 組み込みの経路：一時的な作業ツリーで、v001 の package の出力からビルドし、出荷中の GLB と同じ結果になった（リポジトリは不変）
- 文書：`docs/CHARACTER_FACE_PIPELINE.md`、`docs/CHARACTER_FACE_MODELING_SPEC.md`。報告：`.ai/reports/CHARACTER-FACE-PIPELINE-001.md`

