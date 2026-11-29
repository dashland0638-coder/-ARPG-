# CHARACTER-BODY-001 — 骨格・体型・モーション再設計

Status: ANALYZING

Analysis: .ai/reports/CHARACTER-BODY-001-analysis.md（branch `claude/character-body-001` @ `7d9a720b27c00100326a643ad59335f3e80212e5`、blob `443c230cd0ca2a1e7f815b3f1e4b53cf2597e1d6`）

## Work Items

| ID | Summary | Status | Approval | Analysis |
| --- | --- | --- | --- | --- |
| P0 | 現行構造の調査（モデル・リグ・モーション・依存・テスト） | DONE | [x] | ../reports/CHARACTER-BODY-001-analysis.md |
| P1 | 体型（4.5 / 5.0 / 5.5 頭身）の比較プロトタイプ（?dev=1 の顔確認モード） | DONE | [x] | ../reports/CHARACTER-BODY-001-analysis.md |
| P2 | 共通骨格・リグの本格構築 | BLOCKED | [ ] | （Gate 2 の Human の体型の選択の後） |

### P0 Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼「CHARACTER-BODY-001 Phase 0 / Phase 1」2026-11-29）
- Escalation Check: None
- Approved by / date / where: Human（依頼文）/ 2026-11-29 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 調査と報告（.ai/reports/CHARACTER-BODY-001-analysis.md）
- Persistence: 許可（branch: `claude/character-body-001`、根拠: 依頼「必要なら新規ブランチ／PRを作成」）

Implementation (P0): ALLOWED

### P1 Approval
- [x] Approved
- Approval type: Human Approval（同じ依頼。Phase 0 の後に Phase 1 の比較プロトタイプを実装し、比較プレビューを提示して停止）
- Escalation Check: None（重大なリスク・仕様の判断が要る矛盾は見つからなかった。Phase 0 §8・§11）
- Approved by / date / where: Human（依頼文）/ 2026-11-29 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 下の P1 Files To Change。ゲームの BUILD の行・衣装・武器・クリップ・戦闘・セーブは変えない
- Persistence: 許可（branch: `claude/character-body-001`、新しい PR の base = `claude/character-vis-002-t2`）

Implementation (P1): ALLOWED

### P2 Approval
- [ ] Approved
- Approval type: Human Approval（Gate 2: Human が体型を選んだ後）
- Escalation Check: E-1（体型の選択は Human の判断）
- Approved by / date / where:
- Scope of approval:
- Persistence:

Implementation (P2): BLOCKED until approval

## Goal
キャラクターの骨格・体型・モーションを再設計する。今回は Phase 0（現行構造の調査）と Phase 1（体型の比較プロトタイプ）まで。4.75 頭身の基準は解除。最終の体型は Human が選ぶ。

## Request
- Phase 0: モデル・リグ・モーション・戦闘の依存・テストを調べ、胴長の原因・影響範囲・再利用・再設計・リスク・推奨骨格・Phase 1 の計画を報告
- Phase 1: 既存モデルを壊さない独立の比較。4.5 / 5.0 / 5.5 頭身。正面・横・45° の A ポーズ、待機、大きく踏み込む攻撃、ひねる攻撃、跳躍。剣士を代表に、弓師など他職も確認可能。既存の開発用プレビュー・同じ照明とカメラ。頭身・方向・姿勢の切り替え、全身、ワイヤー、iPhone 縦画面

## Constraints
- 影の旅人は対象外（外見・骨格・モーションを変えない）
- PR #149 の顔形状の作業を上書きしない。候補2の頭部形状は今後の顔設計の基礎候補。T-1 の目を変えない
- 衣装・武器のデザインを再設計しない。戦闘・攻撃判定・操作性・セーブを壊さない
- 依存を確かめずに骨格を変えない。仕様との矛盾は報告（独断で変えない）
- main への merge 禁止。PR の base / head を変えない。Phase 2 は Human の承認の後

## Current Implementation
Phase 0 の報告（Analysis）を参照。要点: Group のピボットだけのリグ（スキニング・IK なし）、股関節がベルトの 3cm 上、骨盤がベルトから 0.42m 下まで垂れて太腿の上（股関節から 0.45m）を覆う（股下 30%・顎〜股下 49%）。

## Implementation Plan (P1)
1. `src/core/body-proportion.js`: 頭身の案・BUILD 互換の行（`makeBodyProtoRow`）・整合（`bodyRowProblems`）・読み取り（`bodyMetrics`）・比較の姿勢（`pickProtoPoseFrames`）
2. `06-player-enemy.js`: `hipJointY(B)`（既定で hipY + 0.03）、`torsoDepthMul`（既定 1）、`markBodyCore`（userData の印）、`checkBuild` の式に hipJointDrop（既定 0）
3. `18-face-preview.js`: 体型（現行 / 4.5 / 5.0 / 5.5）・姿勢・並べる・素体・全身ワイヤー。組み立ての間だけ BUILD[基礎職] を差し替えて戻す
4. テスト: unit `tests/unit/body-proportion.test.js`、E2E `tests/body-proportion-preview.spec.js`
5. Build・unit・関連 E2E・独立 Reviewer・commit・push・PR（base `claude/character-vis-002-t2`）

## Files To Change (P1)
`src/core/body-proportion.js`（新規）、`src/legacy/concat-plugin.js`（import）、`src/legacy/parts/06-player-enemy.js`（既定値で不変の接続）、`src/legacy/parts/18-face-preview.js`、`src/styles/main.css`（顔確認モードの行）、`tests/unit/body-proportion.test.js`、`tests/body-proportion-preview.spec.js`、`.ai/tasks/CHARACTER-BODY-001.md`、`.ai/reports/CHARACTER-BODY-001-*`

## Files Not To Change
`BUILD` の各行（特に warrior / wanderer）、頭・目・髪の造形、衣装・武器の造形、CLIPS / STANCE / 歩きの式、戦闘・判定・セーブ、影の旅人の関数（14-dungeon-road.js / 17-wanderer-style.js / core/wanderer-style.js）、PR #149 のブランチ

## Test Plan
- unit: 案の行が checkBuild の条件を満たす・頭身・股下・身長は職のまま・動きの係数は不変・基礎職の行を変えない・現行の数値・姿勢の選び方・既存の行は hipJointDrop / torsoDepthMul を持たない・差し替えは戻す
- E2E: 体型の切り替えで頭身と股関節の位置・足の裏が床・姿勢（A ポーズの腕・武器を隠す・踏み込み・ひねり・跳躍）・並べる（4 体・横から見る時は回す）・素体・全身ワイヤー・弓師・BUILD の値と参照が開く前と同じ・シーン不変・console.error なし・iPhone 縦画面
- 既存: face-preview / character-visual-budget（剣士・影の旅人の形が不変）/ wanderer の凍結 / character-motion ほか関連 E2E

## Acceptance Criteria
- 顔確認モードで 4.5 / 5.0 / 5.5 頭身を、正面・45°・横、A ポーズ・待機・踏み込み・ひねり・跳躍で比べられる（剣士・弓師・他職）
- ゲームの姿（剣士・他職・影の旅人）の値・形が変わらない（既存のテストが通る）
- Reviewer PASS

## Risks
Phase 0 §8（衣装の基準がまちまち・クリップの手の位置・WEAPON_SOCKET・頭を小さくした時の顔の読みやすさ）

## Rollback
このブランチの commit を戻す（ゲームの値は変えていないので、プレビューと既定値の接続だけが消える）

## Out of Scope
8 職の全面作り直し・全リグの変更・全攻撃モーション・顔のテクスチャ・顔の形状の変更・衣装 / 武器の再設計・戦闘システム・セーブ

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| B-1 | 身長は職の行のまま、頭身は頭の大きさ（headR = stature / 2 / 頭身）で決める | 世界・カメラ・会話の画角の縮尺を変えない（Phase 0 §5）。依頼は「頭の大きさ」を調整項目に含む | 頭を固定して身長を変える（ドア・カメラとの関係が変わる） |
| B-2 | 股関節を骨盤の中へ下げる値 `hipJointDrop` を、既定 0 の BUILD の値として buildPlayer に足す | 胴長の原因（Phase 0 §4）を試作で見せるには関節の位置が要る。既定 0 で既存の行は同じ値（unit・budget で確認） | プレビュー側で組み立て後に位置をずらす（膝基準の衣装がずれる） |
| B-3 | 比較の攻撃姿勢はゲームのクリップから機械的に 1 フレーム選ぶ（新しいモーションは作らない） | 範囲外「全攻撃モーションの実装」。現行の動きが新しい体型でどう見えるかが比較の目的 | 比較用に姿勢を手で作る |
| B-4 | 「素体」（衣装を隠す）を足す | 剣士の長いパーカーが脚を隠し、体型の差が見えない（Phase 1 の目視）。衣装のデザインは変えない | 衣装を着たまま比べる（両方できる） |
| B-5 | 新しいブランチ `claude/character-body-001` を `claude/character-vis-002-t2` から作り、新しい PR（base = 同ブランチ） | 案2 の頭で比べる必要。PR #149 を変えない（Phase 0 §11） | main から作る（案2 が無い）/ PR #149 に混ぜる（禁止） |
| B-6 | 比較のプロトタイプは `?dev=1` の顔確認モードの中（本番の URL では入口を出さない） | 依頼「既存の開発用プレビュー」・DEV_UI の方針 | 別ページ |

## Escalation
None（Gate 2 の体型の選択は依頼どおり Human の判断。最終報告で依頼する）

## Autonomy Metrics
（完了処理で記入。`../AGENTS.md` §22。推測で埋めない）
- Human Escalation Count: 0
- Human Decision Count: 0（Gate 2 の体型の選択はこれから。依頼どおりの停止点で、Escalation ではない）
- Auto Fix Count: 1（Review Round 1 の Minor 5 件をまとめて修正）
- Reviewer Round Count: 2
- Test Retry Count: 1（作業環境の再起動で関連 E2E が途中で止まり、残りを再実行）
- PR Created: Yes（#150、base `claude/character-vis-002-t2`）

## Implementation Result (P1)

### Changed Files
- 新規: `.ai/reports/CHARACTER-BODY-001-assets/`（比較画像 7 枚）、`src/core/body-proportion.js`、`tests/unit/body-proportion.test.js`、`tests/body-proportion-preview.spec.js`、`.ai/reports/CHARACTER-BODY-001-analysis.md`、`.ai/tasks/CHARACTER-BODY-001.md`
- 変更: `src/legacy/concat-plugin.js`（import 1 行）、`src/legacy/parts/06-player-enemy.js`（`hipJointY`・`torsoDepthMul`・`markBodyCore`・`checkBuild` の式。既存の行は同じ値）、`src/legacy/parts/18-face-preview.js`、`src/styles/main.css`

### Test Report
- Build: `npm run build` 成功
- Unit: `npm run test:unit` 2349 件（pass 2348・fail 0・skip 1 は既存）。新規 `body-proportion.test.js` 7 件
- E2E（86b1908、関連 18 spec）: 96 件 pass（base-class-comparison / base-class-identity / battle-knight-visual / bgm-lifecycle 16 件 + body-proportion-preview / character-clothing / character-motion / character-palette / character-visual-budget / character-weapon-visual / dev-preview / face-preview / head-hair-penetration / look-target / menu-character-layout / shadow-guide / wanderer-renewal / weapon-stow 80 件）。途中で作業環境が再起動したため 2 回に分けて実行
- Review Round 1 の修正の後: body-proportion-preview（横画面の検査を追加）+ face-preview 5 件 pass

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-11-29 | Task | DRAFT → ANALYZING | Orchestrator | Human の依頼（Phase 0 / Phase 1）。branch `claude/character-body-001`（`1b5ec68` から） |
| 2026-11-29 | P0 | ANALYZING → DONE | Orchestrator | Phase 0 の報告 |
| 2026-11-29 | P1 | APPROVED → IMPLEMENTING → TESTING | Implementer / Tester | プロトタイプ・unit・E2E（86b1908） |
| 2026-11-29 | P1 | TESTING → REVIEWING | Reviewer | Round 1/3: PASS（Blocker / Major 0）。Minor 5（全身ワイヤーの複製の解放・上位職の装飾が並ばない・横画面の情報行・unit が 2 職だけ・Analysis 行の書式）→ Auto Fix |
| 2026-11-29 | P1 | REVIEWING | Reviewer | Round 2/3: PASS（Nit 3） |
| 2026-11-29 | P1 | REVIEWING → DONE | Orchestrator | PR #150（https://github.com/dashland0638-coder/-ARPG-/pull/150）。Gate 2: Human の体型の選択を待つ。P2 は未着手 |
