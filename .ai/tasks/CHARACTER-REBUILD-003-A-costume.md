# CHARACTER-REBUILD-003-A — 剣士の新衣装 再構築(作業 A)

Status: PAUSED(段階 3 の Round 2 の修正まで。Round 3 は出さずに CHARACTER-REBUILD-004 へ移った)

## Approval
- [x] Approved — Human Decision DEC-057(CHARACTER-REBUILD-002 の計画を承認)
- Scope: `.ai/reports/CHARACTER-REBUILD-002-plan.md` の 7 段階。出荷用の GLB は段階 7 で品質ゲートに合格するまで変えない。main へは取り込まない
- Branch: `claude/character-pipeline-blender-threejs-19to9x`(PR #171、Draft)

## Goal
設定画(`swordsman-sheet-1..4.png`、`main-pattern-sheet-v2.png` の剣士)の 7 層構造とシルエットを、ブラウン・チャコール系で再現した剣士の新衣装を作り、既存の骨格・LOD・大剣・モーションのまま出荷用の GLB を置き換える。

## Progress
進捗と品質ゲートの結果: `.ai/reports/CHARACTER-REBUILD-003-progress.md`

| 段階 | 状態 |
|---|---|
| 1 基盤と参照 | 完了(Reviewer Round 2 PASS) |
| 2 シルエット | 未着手 |
| 3 構造とレイヤー | 未着手 |
| 4 髪 | 未着手 |
| 5 変形と LOD | 未着手 |
| 6 素材と配色 | 未着手 |
| 7 統合と整理 | 未着手 |

## Dependency on B
顔の調査(B)の結果を待たない。頭の契約(`docs/CHARACTER_HEAD_HANDOFF.md`)を変えない(計画 §6)。
