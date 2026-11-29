# Decision

## ID

DEC-040（CHARACTER-BODY-001 Gate 2: 5.0 頭身・4 職共通の骨格を正式な設計基準とする）

## Date

2026-11-29

## Decision

Human が CHARACTER-BODY-001 Phase 1 の比較（`.ai/reports/CHARACTER-BODY-001-analysis.md`、PR #150）を見て、Phase 2 の実装を指示した。

- **採用頭身: 5.0 頭身**。比較プロトタイプの 5.0 頭身の案を正式な設計基準とする
- **股下の割合: 43%（Phase 1 の 5.0 の案）を初期基準**。頭部・骨盤・胴・肩幅・四肢の比率は Phase 1 の 5.0 の案を出発点とする
- **対象: 剣士・盗賊・魔法使い・弓師の 4 職**。4 職で共通の骨格・体型の基準を使い、職ごとの身長・体格・個性は保つ
- **影の旅人は完全に対象外**（外見・骨格・モーション・`BUILD.wanderer`・`tests/unit/wanderer-visual-freeze.test.js`）
- 保護: PR #149 の顔の作業・T-1 の目・T-2R-3 の顔の候補 2（今後の顔設計の基礎候補）・衣装と武器のデザイン・戦闘・攻撃判定・操作性・セーブを変えない
- 進め方: Phase 2-A 共通骨格 → 2-B 4 職の整合 → 2-C 衣装の装着基準 → 2-D 武器位置・攻撃モーション → 2-E 関節構造の必要性の評価 → 2-F 統合テスト・独立レビュー。衣装やモーションとの整合に問題があれば、独断で大きく数値を変えずに根拠と変更案を報告する。大規模なリグの変更は実装前に設計案を提示する
- main への merge・PR の base / head の変更・承認されていない別作業は禁止

## Agent の読み方（記録）

- DEC-036（4.75 頭身）は本決定で 4 職について置き換える（影の旅人は元から 5.0 頭身で不変）。DEC-039 の「4.75 頭身の維持」も同じく 5.0 頭身に読み替える（Phase 0 / 1 の依頼で「4.75 頭身の基準は解除」）
- 「職の個性を保つ」= 旧 4.75 頭身の行での剣士との差（股下の割合・腕の長さの割合）と、幅・太さの比（chest / hipR / thigh 等）、身長、動きの係数（歩幅・腕の振り等）を保つ。値は `core/body-proportion.js` の `makeBodyStandardRow` が作る
- `tests/character-motion.spec.js` の頭身の期待値（4.75）は本決定で 5.0 に変わる（テストを緩めるのではなく、決定の変更に合わせる。肩幅の範囲は T-2 の V-1a の 5.0 頭身の値に戻る）

## Reason

Human の判断（Gate 2）。

## Related Tasks

- CHARACTER-BODY-001（`.ai/tasks/CHARACTER-BODY-001.md`）
- DEC-034（影の旅人）、DEC-036（4.75 頭身）、DEC-039（Stylized Realism）
