# GAME-VISUAL-REBUILD-001

Status: DONE（PR #161 merged 2026-12-06、merge commit `ab577d8`）

Decision: `.ai/decisions/DEC-051-game-visual-rebuild.md`（プロジェクト限定の運用オーバーライド。設計〜PR 作成まで Agent。**merge は Human Decision**）
Design: `.ai/design/VISUAL-DIRECTION-002.md`（Cinematic Stylized Fantasy、§5 光と時間帯・§6 性能・§8 背景）、`.ai/design/GAME-VISUAL-REBUILD-001-design.md`（本 Task の統合設計）
Branch: `claude/visual-rebuild-001-crvz3j`（`main` @ `146f552` = CHARACTER-REBUILD-001 を含む）

## Goal
ゲーム全体（フィールド・背景・地形・全ロケーション・光・時間帯・エフェクト・カメラ・UI / HUD・キャラクターと背景の統合）の見た目を、1 つのアートディレクションで統合して刷新する。キャラクターの品質（CHARACTER-REBUILD-001）は保つ。

## Constraints（DEC-051）
- 判定・ダメージ・スキル・入力・セーブ・シナリオ進行・戦闘を変えない
- docs/DUNGEON_RENDERING.md の描画方針を守る。点光源の数を場面の中で変えない
- 過剰な Bloom・画面全体のフィルター・単純な色調変更で偽装しない
- テストの削除・無効化・緩和の禁止。iPhone（844×390）基準、描画回数・メモリを計測

## 計画（Agent Decision）

| # | 作業 | 内容 |
|---|---|---|
| G1 | 調査・撮影の道具・変更前の記録 | `tools/visual-capture/locations.mjs`（28 地点 × 4 方向 + 戦闘、描画の負荷） |
| G2 | 統合設計 | 設計書（場所ごとの時間帯・光・空気・地面・粒子・水・光の筋、UI、性能の予算） |
| G3 | 共通の仕組み | 場所の空気の表（core）、地面・壁の大きな濃淡（シェーダーの差し込み 1 種）、粒子（GPU、1 描画）、地表の霧、接地の影、水面、光の筋 |
| G4 | 場所ごとの適用 | 洋館・村・幽霊船・時計塔・道・神殿・水路・温室・酒場・訓練場 |
| G5 | 支援 AI の姿 | 円柱と球の仮の姿 → 本物の職の組み立て（同じ骨に付く部品を 1 つに溶接して描画回数を抑える）+ 歩行の揺れ |
| G6 | UI / HUD | 落ち着いたダークファンタジー: 半透明の暗いパネル・控えめな金属の縁・読みやすい文字。id / data 属性は変えない |
| G7 | 検証 | 変更前後の画像・実プレイ動画・負荷の計測・Build / Unit / Protocol / E2E・独立 Reviewer・PR・CI |

## Progress Log
- 2026-12-05: Task 起票（DEC-051）。変更前の撮影（28 地点、`main` @ `146f552`）と負荷の記録
- 2026-12-05: G3〜G6 実装（場所の空気の表・地面の濃淡・粒子・地表の霧・接地の影・水面・光の筋・支援 AI の本物の姿（188 → 108 描画）・HUD/UI）。29 地点の変更後の撮影・実プレイ動画 10 本・UI 6 画面
- 2026-12-05: CHARACTER-MOTION-REBUILD-001 を同じ PR に統合（設計 `.ai/design/CHARACTER-MOTION-REBUILD-001-design.md`）。原因 C-1〜C-5 を計測で特定し、職ごとの歩行の表（盗賊は null）・戦闘態勢で走る間の構えの緩め・移動しながらの攻撃の着地点の固定を実装。全 8 職 × 戦闘態勢 / 探索 の計測・変更前後の動画 16 本
- 2026-12-05: 描画回数の外れ値（神殿のボス前 +46）を撮り直しで計測の揺れと確認（変更前 218/258・後 221/261）。Build・Unit（2422 pass / 1 skip（main と同じ）/ 0 fail）
