# EFFECT-REBUILD-001 — ゲーム全体のエフェクト再設計・強化

Status: IMPLEMENTING
Base: `main` @ `d5092a5`（PR #164 merged 2026-12-08T13:13:42Z を確認してから着手）
Branch: `claude/effect-rebuild-001-ohg72k`
Request: Human の依頼 2026-12-08「EFFECT-REBUILD-001：ゲーム全体のエフェクト再設計・強化」
Analysis: `.ai/reports/EFFECT-REBUILD-001-analysis.md` / Design: `.ai/design/EFFECT-REBUILD-001-design.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1）
- Escalation Check: None（E-1: 判定・範囲・時間・ダメージ・AI・スキルの効果を変えない / E-2: PR #163 の点光源の数の固定・Shader Warmup を保つ / E-3: 新しい属性・ゲームシステムを足さない / E-4: 造形・モーションを変えない）
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
エフェクトで「当てた手応え・武器の重さ・魔法の属性・敵の危険度・場所の空気」を伝える。数・派手さを足すのではなく、
読める画面のまま、職業・属性・敵の段階・場所ごとに形と動きを分ける。Bloom・ポストプロセスに頼らない。

## Work Items
| WI | 内容 |
| --- | --- |
| WI-1 | 既存エフェクトの全数調査・問題の分類（analysis） |
| WI-2 | 表（core/vfx-profiles.js）: 8 職の命中・軌跡、8 属性の動き、予兆の段階、画質の予算 |
| WI-3 | 描画（render/combat-vfx.js）: 起動時に作る固定数のプール（InstancedMesh・Points・Sprite・Mesh）。点光源なし |
| WI-4 | 通常攻撃: 3 層の軌跡（帯・刃の縁・残像）と職業ごとの命中、飛翔体の尾 |
| WI-5 | スキル・属性: 既存スキル → 既存属性の見た目（業火・雷・魔力・毒・灯り・影） |
| WI-6 | 敵・ボス: 予兆の段階（通常 / 強敵 / ボス / ボスの大技）、確定の合図、着弾、近接の扇の斬撃、撃破、被弾 |
| WI-7 | 環境: 森・村・水路・館・神殿・塔の粒、画質で数を減らす |
| WI-8 | 漏れの修正（飛翔体の材質・船長の予兆・フェイズバースト・必殺技の輪・放射の矢・灯り） |
| WI-9 | テスト（unit・E2E）、iPhone 視点の計測、Reviewer、PR |

## Files To Change
- `src/core/vfx-profiles.js`・`src/render/combat-vfx.js`（新規）
- `src/core/location-atmosphere.js`・`src/render/atmosphere-fx.js`
- `src/legacy/concat-plugin.js`、`src/legacy/parts/` の 02 / 07 / 08 / 10 / 11 / 12 / 13 / 14-dungeon-ghostship / 14-dungeon-road2 / 14-hud-boot / 16
- `tests/unit/effect-rebuild.test.js`・`tests/effect-rebuild.spec.js`（新規）、`tests/unit/ghostship-runtime.test.js`（スタブの追加のみ）
- `.ai/` の記録

## Files Not To Change
- 数値・判定・範囲・時間（`core/` の戦闘の表、`meleeAttackPlan`、敵 AI の分岐の条件）
- キャラクターの造形・モーション、シナリオ・イベント条件
- 既存テストの assertion・閾値（削除・緩和なし）

## Acceptance
- Build / Unit / Protocol / E2E が通る
- 8 職の命中・軌跡が形で区別でき、属性は動きで区別できる。予兆は輪の内側だけで、満ちる時刻は既存のまま
- 画質「軽量」でも命中・予兆の情報が残り、粒は画質で減る。点光源・シェーダープログラムが戦闘中に増えない
- 繰り返し使ってもシーンの物体の数が増えない

## Status History
- 2026-12-08 ANALYZING → IMPLEMENTING
