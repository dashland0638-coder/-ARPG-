# Decision

## ID

DEC-051（GAME-VISUAL-REBUILD-001: ゲーム全体のビジュアル全面刷新の自律完遂。プロジェクト限定の一時的な運用オーバーライド）

## Date

2026-12-05

## Decision

Human が依頼「GAME-VISUAL-REBUILD-001：ゲーム全体のビジュアル全面刷新・自律完遂指示」（2026-12-05）で、ゲーム全体の見た目の改修の進め方を次のように決めた（依頼文そのものが Human の方針。本記録はその要約）。

**範囲**: フィールド・背景・地形・全ロケーション（森の洋館・幽霊船・埠頭の地下水路・宵待ちの村〔= 廃村、docs/SCENARIOS.md〕・時計塔・古代神殿・硝子の温室・道・酒場・訓練場）・ライティング・時間帯・エフェクト・カメラ・UI / HUD / メニュー・キャラクターと背景の統合。CHARACTER-REBUILD-001（PR #160）のキャラクター品質は維持する。

**運用のオーバーライド（この改修に限る）**
- Human Decision を原則不要にする。デザイン・優先順位・実装方法は Agent が決める
- UI-002 の「値の変更（色・サイズ・形）は UI-002-V（Human Visual Decision）以降」（`src/styles/tokens.css` の注記）は、この改修の範囲では依頼文が Human の判断にあたる。既存の操作性・機能・E2E が使う要素（id / data 属性）は失わない
- 作業は全体の調査と統合設計を先に行い、**1 つの統合 PR** で提出する（小分けの PR を続けない）
- エスカレーションは、重大な不可逆操作・認証情報・秘密情報・外部サービスへの課金だけ

**Agent に許すのは「設計・実装・修正・検証・PR 作成」まで**。**`main` への merge は Human Decision として残す**（依頼 §9。DEC-050 のキャラクター改修の merge 許可は、この改修へ広げない）。

**変えないもの（品質条件）**
- 攻撃判定・ダメージ・スキル仕様・入力・セーブデータ・シナリオ進行・戦闘システム
- docs/DUNGEON_RENDERING.md の描画方針（外側を描かない・未到達の部屋を見せない・見せてから話す）
- 点光源の数を場面の中で変えない（シェーダーの作り直しで FPS が落ちる。13-update-loop.js prewarmLightPool の理由）
- 過剰な Bloom・画面全体を覆うフィルター・単純な色調変更で品質を偽装しない
- テストの削除・無効化・緩和の禁止（DEC-046）
- VISUAL-DIRECTION-002「Cinematic Stylized Fantasy」を基準にする

**`.ai/AGENTS.md` は変えない**。この決定は Task `GAME-VISUAL-REBUILD-001` にだけ適用する一時的なオーバーライド。

## Reason

Human の判断（依頼文 2026-12-05）。キャラクターの品質に対して、背景・光・UI が追いついていない。全体を 1 つのアートディレクションで統合する。

## Alternatives Considered

- ロケーションごとに小さな PR を続ける → 不採用（Human の指示 §6）
- 画面全体のポストエフェクト（Bloom・色調補正）で雰囲気を作る → 不採用（Human の指示 §2。iPhone の負荷も大きい）

## Consequences

- Task: `.ai/tasks/GAME-VISUAL-REBUILD-001.md`
- 作業ブランチ: `claude/visual-rebuild-001-crvz3j`（`main` @ `146f552` から）
- 撮影の道具: `tools/visual-capture/locations.mjs`（全ロケーション × 開始地点をゲームのカメラ 844×390 で撮り、描画の負荷を記録する）

## Related Tasks

- GAME-VISUAL-REBUILD-001、CHARACTER-REBUILD-001（DEC-050）、VISUAL-REBUILD-001（DEC-047〜049）
