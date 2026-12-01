# VISUAL-DIRECTION-001

Status: REVIEWING

Design: .ai/design/VISUAL-DIRECTION-001.md

## Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼「VISUAL-DIRECTION-001：ゲーム全体のビジュアル・キャラクター・アクション表現の設計指針策定」2026-12-01。設計・調査・文書化のみ）
- Escalation Check: None（衝突は既存仕様を維持して記録。Human の判断が要る事項は Design §12-3 に集めた）
- Approved by / date / where: Human（依頼文）/ 2026-12-01 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 設計文書の作成だけ。コード・モデル・モーション・素材・シナリオ・UI は変えない。P3 は設計案の提示まで
- Persistence: 許可（branch `claude/visual-direction-001`。`claude/character-pose-001` @ `9f68c9f` から分岐。根拠: P2 と P3 の設計を前提にするため。PR #151 には混ぜない）

Implementation: なし（文書のみ）

## Goal
5 本の映像リファレンスから表現の原則を抜き出し、5.0 頭身・職の個性・アクション性・世界観と統合した共通の設計指針を作る。今後のキャラクター・モーション・武器・エフェクト・背景・ライティング・カメラの判断基準にする。

## Constraints
- 設計・調査・文書化のみ（依頼 §0・§7）
- 保護事項（依頼 §5 = Design §11-1）
- 観察と方針を分けて書く。映像そのものの観察と、応用の提案を混同しない

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| VD-1 | 置き場所は依頼どおり `.ai/design/` を新しく作る。`AGENTS.md` の構成表は変えない | 依頼「`.ai/design/VISUAL-DIRECTION-001.md`」「必要なら調整」。ゲーム仕様の正本は `docs/`（AGENTS.md §2）なので、`docs/` に置くと確定仕様に見える | `docs/` に置く / `.ai/reports/` に置く |
| VD-2 | [観察] は Human の依頼文の記述だけを使い、Agent が映像を見ていないことを明記する | 実行環境から Instagram の映像を確認できない。推測で補わない（AGENTS.md の FACT / 推測の区別） | 一般的な知識で観察を補う |
| VD-3 | 職業名は `docs/CHARACTERS.md` の名前（魔導士・バーサーカー）を使い、対応表を置く | `docs/` が正本 | 依頼の名前（賢者・狂戦士）に合わせる |
| VD-4 | リファレンスと既存仕様の衝突（C-1〜C-8）は既存を維持し、変更の案だけを書く | 依頼 §5「衝突した場合は既存仕様を維持し、変更案を別途提示」 | ― |
| VD-5 | P3 の反映案は、この文書の §12-2 に書く。`CHARACTER-POSE-001` のファイルは変えない | 依頼「P3 は設計案の提示まで」。PR #151 に変更を混ぜない | P3 design を書き換える |
| VD-6 | ブランチは `claude/character-pose-001` から分け、PR の base もそこにする（PR #151 の上に積む） | P2 と P3 の設計を参照するため。PR #151 の base / head は変えない | main から分ける（P2 と P3 のファイルが無い） |

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-01 | Task | DRAFT → ANALYZING → REVIEWING | Orchestrator | Human の依頼。既存の docs / decisions との整合を調べ、Design を作成 |
