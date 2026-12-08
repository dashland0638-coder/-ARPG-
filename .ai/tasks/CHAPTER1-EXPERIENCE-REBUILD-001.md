# CHAPTER1-EXPERIENCE-REBUILD-001 — 第一章シナリオ・探索体験・カメラシステム全面再設計

Status: TESTING
Base: `claude/environment-fix-001-ohg72k`（PR #167。PR #164 merged を確認。EFFECT-REBUILD-001 は PR #166 で別に提出済み）
Branch: `claude/chapter1-experience-rebuild-001-ohg72k`
Request: Human の依頼 2026-12-08「CHAPTER1-EXPERIENCE-REBUILD-001」
Analysis: `.ai/reports/CHAPTER1-EXPERIENCE-REBUILD-001-analysis.md` / Design: `.ai/design/CHAPTER1-EXPERIENCE-REBUILD-001-design.md` / Decision: `.ai/decisions/DEC-052-chapter1-camera-modes.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1。カメラの方針は依頼 §2 が Human の方針）
- Escalation Check: None
  - E-1（ゲーム仕様）: 戦闘の数値・攻防・スキル・敵 AI・当たり判定・範囲・発生・回避・造形・装備方針・セーブの互換は変えない
  - E-2（決定記録）: DEC-026 HD-2（道の既定のカメラ）は守る（道は見下ろし）。GHOSTSHIP-REBUILD-003 の船尾固定は、今回の Human の依頼（第一章全体のカメラ再設計）が上書きする範囲。DEC-052 に記録し、設定「見下ろし」で従来の画に戻せる
  - E-4（新しい仕組み）: 依頼が求めた共通カメラ。装備・収集・強化の新しい仕組みは足さない
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
第一章の探索を、場所ごとに合ったカメラ（探索の追従 / 既存の戦闘 / 特殊俯瞰）で体験できるようにする。森の洋館を先行実装し、宵待ちの村・幽霊船へ展開する（道は景色の描画回数の上限のため見下ろしのまま）。シナリオの骨格・進行・酒場は実装済みで仕様と一致しているので作り直さない。

## Work Items
1. 調査（12 項目 × 各段）→ analysis
2. 設計 → design・DEC-052
3. カメラの中核（`core/explore-camera.js`、`13-update-loop.js` への組み込み、設定とセーブの互換）
4. 森の洋館（追従・分かれ道と岩棚の特殊俯瞰・戦闘・館の中の壁）
5. 展開（宵待ちの村・幽霊船。道・時計塔・酒場は見下ろしのまま）、マップ端の確認
6. 出来事・酒場の回帰
7. 性能（844×390、軽量 / 高）
8. 回帰・Reviewer・PR

## Files To Change
- `src/core/explore-camera.js`（新規）・`src/legacy/concat-plugin.js`
- `src/legacy/parts/13-update-loop.js`（カメラのモード・壁・地面・幽霊船の固定の条件）
- `src/legacy/parts/14-dungeon-ghostship.js`（船尾向きの固定の条件）
- `src/legacy/parts/03-dungeons-mansion-temple.js`（荷車の箱に `noCamera`）
- `src/legacy/parts/14-hud-boot.js`・`09-save-load.js`・`index.html`（設定「探索カメラ」）
- tests: `tests/unit/explore-camera.test.js`（新規）・`tests/chapter1-camera.spec.js`（新規）・`tests/unit/ghostship-story.test.js`（DEC-052 に合わせた更新）・`tests/ghostship-chapter1.spec.js`（決まったキーの向きで歩く前に設定「見下ろし」を選ぶ。シナリオの主張は不変）
- tools: `tools/visual-capture/ch1-camera-shots.mjs`（新規）
- docs: `docs/DUNGEON_RENDERING.md`・`docs/SCENARIOS.md`・`.ai/*`

## Files Not To Change
- `src/core/battle-camera.js`（戦闘カメラの値）・敵・戦闘・スキル・装備・セーブの形式

## Status History
- 2026-12-08 ANALYZING → PLANNING → IMPLEMENTING → TESTING
