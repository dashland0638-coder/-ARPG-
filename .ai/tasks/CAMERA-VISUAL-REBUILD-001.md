# CAMERA-VISUAL-REBUILD-001 — カメラ・建築・キャラクターの統合ビジュアル再設計

Status: DONE (PR 作成済み、main への merge は Human の許可で)
Base: `main`（7e5a5b3。PR #169 merged を確認し、作業ブランチを main から作り直した）
Branch: `claude/camera-visual-rebuild-001-179679542030971`（指定ブランチ `claude/music-audio-rebuild-001-dd26xn` は PR #169 の merge 後に作り直せなかったため、新しいブランチ）
Request: Human の依頼 2026-12-09「CAMERA-VISUAL-REBUILD-001」
Analysis: `.ai/reports/CAMERA-VISUAL-REBUILD-001-analysis.md` / Decision: `.ai/decisions/DEC-054-camera-visual-rebuild.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1。方針は依頼が Human の方針）
- Escalation Check: None
  - E-1（ゲーム仕様）: 移動・当たり判定・戦闘・敵・宝箱・シナリオは変えない。洋館の壁の当たり判定の帯（厚み 0.7m）はそのまま、見た目の部品だけを足す
  - E-2（決定記録）: DEC-052（3 モードカメラ）を拡張する。戦闘カメラ（battle-camera.js）の値・条件、特殊俯瞰の区画、場所ごとの方針（道・時計塔・酒場は見下ろし）は変えない。キャラの 5 頭身（DEC-040）・配色（T-5）・各職の意匠（DEC-036〜050）は守る
  - E-4（新しい仕組み）: 依頼が求めたカメラの衝突回避・透過・自動切り替え。既存のカメラ（core/explore-camera.js）の中に足す
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Work Items（依存の順）
1. 調査 → analysis（カメラの状態遷移・壁の作り・部屋の寸法・8 職のモデル・性能の測り方）
2. カメラ（第 1 段階）: 回り込み・壁の透過・狭い所の見下ろし（ヒステリシス）・天井の下に留める
3. 建築（第 2 段階、洋館）: 壁の高さ・厚み・部品（基礎・腰板・付け柱・回り縁・開口の上枠）・天井。2 と同時に入れる（高い壁と天井は透過と天井の留めが前提）
4. キャラクター（第 3 段階）: 背面・斜め・近距離での造形（8 職）
5. 展開の確認（宵待ちの村・幽霊船・時計塔・神殿・酒場）・性能（844×390、軽量 / 高）
6. 回帰・Reviewer・PR

## Files To Change
- `src/core/explore-camera.js`（回り込み・透過の距離・狭さの判定・天井）・`src/core/manor-architecture.js`（新規）・`src/render/see-through.js`（新規）・`src/legacy/concat-plugin.js`
- `src/legacy/parts/13-update-loop.js`（カメラ）・`14-hud-boot.js`（透過の更新の呼び出し）・`03-dungeons-mansion-temple.js`（洋館の壁・天井）・`02-world-common.js`（洋館の扉の透過）
- キャラクター: `06-player-enemy.js` / `05-rendering-rig.js`（背面の部品）
- tests: `tests/unit/camera-visual-rebuild.test.js`（新規）・E2E（新規）
- tools: `tools/visual-capture/ch1-camera-shots.mjs`（向き・カメラの値の出力）
- docs: `.ai/*`・`docs/DUNGEON_RENDERING.md`

## Files Not To Change
- `src/core/battle-camera.js`（戦闘カメラの値）・敵・戦闘・スキル・装備・セーブの形式・シナリオ・宝箱の配置

## Status History
- 2026-12-09 ANALYZING → PLANNING → IMPLEMENTING
- 2026-12-09 TESTING → REVIEWING(R1 CHANGES REQUIRED → R2 CHANGES REQUIRED → R3 PASS)→ DONE
