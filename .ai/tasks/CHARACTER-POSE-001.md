# CHARACTER-POSE-001 — 腕の基本姿勢・全身ポーズの再設計の調査

Status: ANALYZING

Analysis: .ai/reports/CHARACTER-POSE-001-analysis.md（branch `claude/character-pose-001` @ `0904aa5ab766c04e829adccef5c2f56614e89947`、blob `651d60e3c095dfb003a3698a3be1f12bc17a3097`）

## Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼「CHARACTER-POSE-001：腕の基本姿勢・全身ポーズ再設計調査」2026-11-30。調査と提案のみ）
- Escalation Check: None
- Approved by / date / where: Human（依頼文）/ 2026-11-30 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 調査と報告（Analysis・比較画像）だけ。コードの変更は禁止。PR #149 / #150 は変更しない
- Persistence: 許可（branch: `claude/character-pose-001`、`claude/character-body-001` @ `6680ae5` から。根拠: PR #149 / #150 を変えずに 5.0 頭身の上で調べるため）

Implementation: BLOCKED until approval（実装は Human Review の後）

## Goal
4 職（剣士・盗賊・魔法使い・弓師）の腕の位置と全身のポーズを調べ、シルエット・自然さ・アクション性を改善する再設計の案を作る。待機・跳躍を優先する。

## Request
- 4 職の腕・全身のポーズを調べる: 待機・戦闘待機・歩行 / 走行・跳躍・着地・ひねり・代表的な攻撃（待機・跳躍を優先）
- 腕が胴体に埋もれて見える原因を、座標・回転・親子構造・モーションデータから特定する
- Analysis に 10 項目
- 可能なら正面・45 度・側面の比較画像

## Constraints
- 5.0 頭身・顔・目・衣装・武器・攻撃判定・接地 IK（A + B）を変えない
- 影の旅人は対象外
- 既存テストを削除・無効化・緩和しない
- main への merge・PR の base / head の変更は禁止

## Current Implementation
Analysis §1〜§3（休めの肩の開きが内向き・肩のピボットが胴の表面に近い・跳躍は肩の前後だけ）。

## Implementation Plan
Analysis §9（P1 休め → P2 跳躍・着地 → P3 構えの肘 → P4 攻撃は再評価。共通の `shoulderOut` は Human の判断）。今回は実装しない。

## Files To Change
`.ai/reports/CHARACTER-POSE-001-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/`、本 Task（コードは変えない）

## Files Not To Change
`src/`・`tests/` のすべて、PR #149 / #150 のブランチ

## Test Plan
調査のため実装のテストは無し。計測は一時的なスクリプト（commit しない）で、ゲームの中の関節の値を顔確認モードの姿へ当てて測った（Analysis 冒頭）。

## Acceptance Criteria
調査レポート・4 職の個別の問題点・共通 / 職ごとの改善の区別・具体的な再設計案・実装の順序とリスク・コードの変更なし・PR #149 / #150 の変更なし。

## Risks
- 実装の段階のリスクは Analysis §9。調査そのものはコードを変えないので、ゲームへの影響は無い

## Rollback
- このブランチの `.ai/` の commit を戻す（コードの変更は無い）

## Out of Scope
- 実装（Human Review の後）
- 5.0 頭身・顔・目・衣装・武器・攻撃判定・接地 IK の変更
- 影の旅人

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| PO-1 | 新しいブランチを `claude/character-body-001` から作る（5.0 頭身の上で調べる） | PR #150 を変えない・現行の体型で調べる | main から（5.0 頭身が無い） |
| PO-2 | 顔確認モードの表示機能は足さず、一時的なテストのスクリプトで姿勢を当てて撮る | 依頼「コード変更は禁止」「表示機能の追加は必要最小限」 | 顔確認モードに休め・跳躍の姿勢を足す（コードの変更） |
| PO-3 | 肩のピボットの見直しは Human の判断事項にする | 5.0 頭身の決定（DEC-040）と肩幅の検査に関わる | Agent が値を決める |

## Escalation
None（Human の判断事項は Analysis §11）

## Autonomy Metrics
（完了処理で記入）
- Human Escalation Count: 0
- Human Decision Count: 0（判断事項は Analysis §11、Human Review で回答を待つ）
- Auto Fix Count: 1（Review の Minor 3 件）。P1: 1（Review の Minor 1・Nit 3）
- Reviewer Round Count: 1（PASS）＋ 修正の確認。P1: 1（PASS）
- Test Retry Count: 0
- PR Created: Yes（base `claude/character-body-001`）

## Work Item P1 — 腕の休め姿勢（idle）

Status: DONE（Agent 側の P1 完了。Human Review 待ち。P2 へは進まない）

Analysis: .ai/reports/CHARACTER-POSE-001-P1-analysis.md（branch `claude/character-pose-001` @ `a48ebb37ee809f7247935ea956ae137bd0e04f69`、blob `1ba3e2dbf12f976bedbe8c36a6323d0f8005c0f1`）

### Approval (P1)
- [x] Approved
- Approval type: Human Approval（「CHARACTER-POSE-001 Human Review Decision：P1実装承認」2026-11-30、D1〜D4）
- Escalation Check: None
- Approved by / date / where: Human / 2026-11-30 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: `STANCE_RELAXED`・`JOB_RELAXED_STANCE`（職業別の上書き）の腕だけ。構え・跳躍・着地・攻撃・戦闘ロジック・武器・衣装・接地 IK・shoulderOut は変えない。影の旅人は対象外。PR #149 / #150 は変えない
- Persistence: 許可（branch `claude/character-pose-001` / PR #151）

### P1 Plan / Files
- `src/legacy/parts/05-rendering-rig.js`（休めの腕の値）、`tests/arm-relaxed-pose.spec.js`（新規 E2E）、`.ai/reports/CHARACTER-POSE-001-P1-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/p1-*.jpg`

### P1 Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| P1-1 | 判定はゲームの中の待機（武器を収納・呼吸込み）の最も悪い値で行う | D1「衣装着用時、正面から」・実際の見え方 | 顔確認モードの姿（呼吸・収納なし） |
| P1-2 | バーサーカーの右肩はひねり 34° で肘を逃がす | D1「肩のひねりを組み合わせる」「横へ広げるだけは禁止」（開きだけでは手が 10cm 以上離れる） | 開きを 0.19 へ |
| P1-3 | 歩きの基準（`RELAXED_WALK_ARM_BASE`）は変えない | P1 範囲「歩行の既存演出は維持」 | 歩きの開きも外へ |
| P1-4 | 調査レポートの数値は書き換えず、P1 の Analysis で訂正する | 記録の保存（Analysis pin） | 調査レポートを改訂 |

## Implementation Result

### Changed Files
- `.ai/reports/CHARACTER-POSE-001-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/`（比較画像 4 枚・計測値 2 つ・計測のスクリプトの写し `.txt` 3 つ）、本 Task
- **`src/`・`tests/` は変えていない**（`git diff 6680ae5..HEAD --stat` は `.ai/` だけ）

### Test Report
- 調査のためテストの変更・実行は無し（コードを変えていない）
- 計測は一時的な Playwright のスクリプト（`tests/` に一時的に置いて実行し、削除。写しは assets）で、ゲームの中の関節の値と顔確認モードの姿を使った

### P1 Changed Files / Test Report
- 変更: 上の P1 Files。`git diff 4372011..HEAD -- src/` は `05-rendering-rig.js` の休めの腕の値とコメントだけ
- Unit 2363 pass（`npm run test:unit`）/ Build 成功 / 関連 E2E 86 pass・1 fail（`base-class-comparison:113`。P1 の前のコードでも並列で 2/8 失敗する既存の不安定さ。単独で pass）
- 詳細は P1 Analysis §7

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Task | DRAFT → ANALYZING | Orchestrator | Human の依頼（調査のみ）。Analysis `5feb456` |
| 2026-11-30 | Task | ANALYZING | Reviewer | Round 1/3 PASS（Minor 3: ひねり・計測の再現性・Task の書式 → 修正）。Analysis の新版 |
| 2026-11-30 | P1 | APPROVED → IMPLEMENTING → TESTING → REVIEWING | Orchestrator | Human の P1 承認。Analysis `607922a` |
| 2026-11-30 | P1 | REVIEWING → DONE | Reviewer → Orchestrator | Round 1/3 PASS（Minor 1・Nit 4 → コメント・記録を修正）。Analysis `a48ebb3`。Human Review 待ち |
