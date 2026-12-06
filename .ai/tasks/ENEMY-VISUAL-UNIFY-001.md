# ENEMY-VISUAL-UNIFY-001 — 敵・ボスの見た目をキャラクター・背景の品質へ揃える

Status: IMPLEMENTING
Base: `main` @ `ab577d8`（PR #161 = GAME-VISUAL-REBUILD-001 + CHARACTER-MOTION-REBUILD-001 を含む）
Branch: `claude/visual-rebuild-001-crvz3j`（セッションに割り当てられた作業ブランチ。PR #161 の merge の後、最新の main から作り直した）
Selection: NEXT-DEVELOPMENT-001（Human の依頼 2026-12-06「次期開発選定・自律実行」）

## Goal
PR #160（キャラクター）・#161（背景・光・UI）の後、画面で一番品質の差が残っている **敵・ボス**（箱と一色の素材）を、
VISUAL-DIRECTION-002（DEC-047）の「統一」の段として、キャラクターと同じ作法（VR-1 の素材の差し込み）と、
硬い箱の角を和らげる形の仕上げで揃える。暗い場所でシルエットが背景に沈まないこと（戦闘の読みやすさ）も目標にする。

## Scope
- 全ロケーションの通常の敵・強化種・変異種・中ボス・ボス（敵の配列 `enemies` に入るもの。召喚・分身・残像を含む）
- 素材: 標準の素材（MeshStandardMaterial）に、キャラクターの素材の差し込み（`render/character-shading.js`）を付ける。役割は素材の性質から選ぶ（金属 / 粗い素材 / 皮・布）
- 形: 作られたままの箱の部品を、同じ大きさの面取りした箱へ置き換える（`render/foe-geometry.js`）

## Out of Scope
- 敵の形・デザイン・色・大きさ（docs/ENEMIES.md・各 Work Item で決まったもの）、輪郭線の付け方（2026-08-31 の指示: 敵の常時の輪郭は大きな部品だけ）
- 当たり判定・攻撃・予兆の時間・ダメージ・AI・数値・配置・シナリオ・セーブ
- 道の敵の作り直し（ROAD-ENEMY-DESIGN-001: Human の承認待ち）、新しい敵・モーション
- 透ける部品（霧・残像）・光る部品（目・予兆・霊光）・標準以外の素材

## Acceptance
- 全ロケーションの敵・ボスの寄りの画（変更前 / 後、同じ入口・同じ向き）で、面の陰影・稜の柔らかい光・暗所の縁の光が分かり、色・形・大きさは同じ
- 戦闘の画（ゲームのカメラ）で敵が背景から読み分けられる
- 描画回数が増えない（素材の差し込みは 1 プログラムを共有、箱の置き換えは同じ数のメッシュ）。三角形の増加を計測
- Build・Unit・Protocol・E2E が通る。テストを弱めない

## Approval
- [x] Approved
- Approval type: Agent Approval（`.ai/AGENTS.md` §6.1）
- Escalation Check: None —
  E-1（仕様）: 見た目の質感だけで docs の挙動・ルールを変えない。E-2（Decision）: DEC-047 の方針・順番（統一の段）に沿う。DEC-048 E-1（明るい縁取りの線を敵に付けない）を守る（縁の光は素材の項で、線は足さない）。
  2026-08-31 の輪郭線の指示（敵は大きな部品だけ）を変えない。E-3/E-4: 新しいシステム・デザインの選択なし。E-6: セーブに触れない。E-7: 依存の追加なし。E-9: ROAD-ENEMY-DESIGN-001 等の Human の承認を要する Task の範囲（形・バトル設計）に入らない
- Persistence: 許可（branch: `claude/visual-rebuild-001-crvz3j`、根拠: セッションの作業ブランチの割り当て）

## Files To Change
- 新規 `src/render/foe-geometry.js`・`src/render/foe-shading.js`・`tests/unit/foe-visual.test.js`・`tools/visual-capture/enemies.mjs`
- `src/render/character-shading.js`（敵の役割 2 つを表に足す）・`src/legacy/concat-plugin.js`（import）・`src/legacy/parts/02-world-atmosphere.js`（毎フレームの見回り）
- `.ai/tasks/`・`.ai/reports/`

## Files Not To Change
敵を作る関数（`06-player-enemy.js` の `buildEnemy` / `dressEnemy` / `buildBoss`、`16-foes-sea-clock.js`（unit テストが関数の指紋で固定）、`14-dungeon-*.js`）・AI・数値の表

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-06 | Task | — → APPROVED → IMPLEMENTING | Agent | NEXT-DEVELOPMENT-001 の監査で選定。Agent Approval（Escalation Check None） |
