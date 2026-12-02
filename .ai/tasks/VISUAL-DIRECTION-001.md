# VISUAL-DIRECTION-001

Status: DONE（Human Review: 初版として承認 2026-12-01。DEC-041）

Human Review: 初版として承認。映像 5 本は未確認のため、確定分析とは扱わない。U-1〜U-6 は DEC-041・Design §12-3

Design: .ai/design/VISUAL-DIRECTION-001.md

## Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼「VISUAL-DIRECTION-001：ゲーム全体のビジュアル・キャラクター・アクション表現の設計指針策定」2026-12-01。設計・調査・文書化のみ）
- Escalation Check: None（衝突は既存仕様を維持して記録した。Human の判断が要る事項は Design §12-3 に集めた）
- Approved by / date / where: Human（依頼文）/ 2026-12-01 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 設計文書の作成だけ。コード・モデル・モーション・素材・シナリオ・UI は変えない。P3 は設計案の提示まで
- Persistence: 許可（branch `claude/visual-direction-001`。`claude/character-pose-001` @ `9f68c9f` から分岐。根拠: P2 と P3 の設計を前提にするため。PR #151 には混ぜない）

Implementation: なし（文書のみ）

## Goal
5 本の映像リファレンスから表現の原則を抜き出し、5.0 頭身・職の個性・アクション性・世界観と統合した共通の設計指針を作る。

この指針は、今後のキャラクター・モーション・武器・エフェクト・背景・ライティング・カメラの判断基準にする。

## Request
- `.ai/design/VISUAL-DIRECTION-001.md` に、次の 12 章を書く
  1. リファレンスの位置づけ
  2. 全体の方向性
  3. キャラクター
  4. 職業別のシルエット
  5. モーション
  6. 武器・エフェクト
  7. 背景・建築
  8. ライティング・色彩
  9. カメラ・探索
  10. 品質評価
  11. 保護事項
  12. 適用候補と優先順位
- 観察と方針を分ける。共通方針と職業別方針を分ける
- 既存仕様との衝突は既存を維持し、変更案を別に書く
- P3 は、指針を踏まえた設計案の提示まで

## Constraints
- 設計・調査・文書化のみ（依頼 §0・§7）
- 保護事項（依頼 §5 = Design §11-1）

## Current Implementation
ゲーム全体のビジュアルの指針をまとめた文書は無かった。関連する決定は、次のように散らばっている。
- `docs/`: GAME_DESIGN・COMBAT・CHARACTERS・DUNGEON_RENDERING・MAP_DESIGN_PHILOSOPHY
- DEC-008 / 010 / 034 / 035 / 039 / 040
- CH1-COMP W3-3（共通ビジュアル基準。未承認）

## Implementation Plan
1. 既存の docs と decisions を調べる
2. 文書を作る
3. 独立 Reviewer の審査を受ける
4. Commit → Push → PR（base `claude/character-pose-001`）

## Files To Change
- `.ai/design/VISUAL-DIRECTION-001.md`（新規）
- 本 Task（新規）

（Human Review の後に追加: `.ai/decisions/DEC-041-visual-direction-001.md`、`.ai/AGENTS.md` §16 の 1 行（U-6））

## Files Not To Change
- `src/`・`tests/`・`docs/`・アセット
- `.ai/AGENTS.md`（U-6 による §16 の 1 行の追加を除く）
- CHARACTER-POSE-001 の全ファイル（Task・report・assets）

## Test Plan
文書のみの変更で、コードを変えないためテストは無い。

代わりに独立 Reviewer が、出典との一致・矛盾・重複・保護事項の漏れを確かめる。

## Acceptance Criteria
- 12 章がそろっている
- 観察と方針が分かれている
- 共通方針と職業別方針が分かれている
- 衝突と保護事項が明記されている
- 適用候補に優先順位がついている
- 矛盾・重複が無い（Reviewer PASS）

## Risks
文書が既存仕様を変える許可と読まれるおそれがある。そのため冒頭と §11 で、既存仕様の方が優先すると明記した。

## Rollback
このブランチ（文書 2 件）を捨てる。

## Out of Scope
- 実装すべて
- P3 の実装と、P3 の D1〜D4 への回答
- 共通ビジュアル基準（W3-3）の数値
- `AGENTS.md` の構成表の変更

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| VD-1 | 置き場所は、依頼どおり `.ai/design/` を新しく作る。`AGENTS.md` の構成表は変えない | 依頼が場所を指定している（「必要なら調整」）。ゲーム仕様の正本は `docs/`（AGENTS.md §2）なので、`docs/` に置くと確定仕様に見える | 既存の慣行どおり `.ai/reports/<ID>-design.md` に置く / `docs/` に置く |
| VD-2 | [観察] には Human の依頼文の記述だけを使い、Agent が映像を見ていないことを明記する | 実行環境から Instagram の映像を確認できない。推測で補わない | 一般的な知識で観察を補う |
| VD-3 | 職業名は `docs/CHARACTERS.md` の名前（魔導士・バーサーカー）を使い、対応表を置く | `docs/` が正本 | 依頼の名前（賢者・狂戦士）に合わせる |
| VD-4 | リファレンスと既存仕様の衝突（C-1〜C-8）は既存を維持し、変更の案だけを書く | 依頼 §5 | ― |
| VD-5 | P3 の反映案は Design §12-2 に書く。CHARACTER-POSE-001 のファイルは変えない | 依頼「P3 は設計案の提示まで」。PR #151 に変更を混ぜない | P3 design を書き換える |
| VD-6 | ブランチは `claude/character-pose-001` から分ける。PR の base もそこにする | P2 と P3 の設計を参照するため。PR #151 の base / head は変えない | main から分ける（P2 と P3 のファイルが無い） |

## Autonomy Metrics
- Auto Fix Count: 1（Review Round 1 の指摘への対応: Major 2・Minor 4・Nit 4）
- Reviewer Round Count: 2
- Test Retry Count: 0
- Human Escalation Count: 0
- Human Decision Count: 6（U-1〜U-6、Human Review で決定。DEC-041）
- PR Created: Yes（#152、base `claude/character-pose-001`）

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-01 | Task | DRAFT → ANALYZING | Orchestrator | Human の依頼。既存の docs / decisions との整合を調べる |
| 2026-12-01 | Task | ANALYZING → APPROVED → IMPLEMENTING | Planner → Implementer | Human の依頼そのものが承認（文書のみ）。Design を作成し、`b0588c2` を push |
| 2026-12-01 | Task | IMPLEMENTING → REVIEWING → CHANGES_REQUIRED | Reviewer | Round 1/3 CHANGES_REQUESTED（Major 2: DEC-039 の顔の置き換え・Task の書式。Minor 4・Nit 4） |
| 2026-12-01 | Task | CHANGES_REQUIRED → REVIEWING | Implementer | 指摘をすべて修正 |
| 2026-12-01 | Task | REVIEWING → DONE | Reviewer → Orchestrator | Round 2/3 PASS（Nit 2 → 記録を修正）。文書のみのため PLANNED と TESTING は省略（Test Plan 参照）。PR #152。Human Review 待ち |
| 2026-12-01 | Task | DONE（Human Review: 初版として承認） | Human → Orchestrator | DEC-041（U-1〜U-6）を記録。Design §12-3・AGENTS.md §16 に反映。P3 の実装には進まない |
