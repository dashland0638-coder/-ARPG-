# ENVIRONMENT-FIX-001 — 神殿の移動床の足踏みの修正 ＋ 洋館周辺の森の再設計・最適化

Status: TESTING
Base: `main` @ `d5092a5`（PR #164 merged 2026-12-08T13:13:42Z を確認してから着手）
Branch: `claude/environment-fix-001-ohg72k`
Request: Human の依頼 2026-12-08「追加開発指示：ENVIRONMENT-FIX-001」
Analysis: `.ai/reports/ENVIRONMENT-FIX-001-analysis.md` / Design: `.ai/design/ENVIRONMENT-FIX-001-design.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1）
- Escalation Check: None（E-1: 戦闘の数値・敵の強さ・スキルを変えない / E-2: 点光源の数の固定・Shader Warmup を保つ / E-3: 造形・比率・基本モーションを変えない / E-4: シナリオの重要な条件・セーブの互換を変えない）
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
1. 神殿の移動床に乗っているだけで足が動く不具合を、原因（外から運ばれた移動を歩きに数えている）から直す
2. 出撃地点から洋館の玄関までを、森の探索・発見・不穏な空気・洋館との遭遇という一連の体験にし、同時に描画の量を減らす

## Work Items
| WI | 内容 |
| --- | --- |
| WI-1 | 移動床・入力・足の運びの調査と、原因の計測（analysis） |
| WI-2 | 外から運ばれた移動の口（`addExternalCarry` / `takeExternalCarry`）と足の運び・着いた足の杭の補正 |
| WI-3 | 移動床の 8 場面の E2E（`tests/temple-platform-gait.spec.js`） |
| WI-4 | 森の表（`src/core/mansion-forest.js`）: 道・脇道・出来事・深さ・空気・木の配置・整合 |
| WI-5 | 森の描画（`src/render/forest-trees.js`）: 区画ごとの InstancedMesh、共有の形・材質 |
| WI-6 | 森の組み立て（03）: 道の帯・木・下草・岩・墓標・角灯・塔・出来事・初見のカメラ・空気の更新、囲いの壁 |
| WI-7 | 戦闘①の位置・荷車の脇の宝箱の位置・ミニマップの範囲を新しい道に合わせる（数・強さ・中身は同じ） |
| WI-8 | テスト（unit・E2E）、計測（844×390、軽量・高）、Reviewer、PR |

## Files To Change
- `src/core/mansion-forest.js`・`src/render/forest-trees.js`（新規）
- `src/legacy/concat-plugin.js`、`src/legacy/parts/` の 02 / 03 / 07 / 08 / 13 / 14-hud-boot
- `tests/unit/environment-fix.test.js`・`tests/temple-platform-gait.spec.js`・`tests/mansion-forest-route.spec.js`（新規）
- `tools/visual-capture/platform-gait.mjs`・`tools/visual-capture/perf-forest.mjs`（新規、計測）
- `MANSION_SCENARIO.md`・`docs/SCENARIOS.md`（森の骨格・座標の表）、`.ai/` の記録

## Files Not To Change
- 戦闘の数値・敵の表・攻撃・防御・スキル、キャラクターの造形・モーション、セーブの形式
- 既存テストの assertion・閾値（削除・緩和なし）

## Acceptance
- 移動床の 8 場面で、入力の無い時に歩きの周期・足の持ち上げが出ない。歩き・走りは入力どおり
- 森: 出撃地点・玄関・「森へ入った」の位置は同じ。出来事が道の順に起き、洋館の塔が画面に入る。脇道の寄り道がある。奥ほど暗い
- 道の外へ出られない（実際の当たり判定で確かめる）。戦闘①・宝箱・手記の数と中身は同じ
- 描く回数・物体・形が減り、軽量で快適。点光源の数・Shader Warmup を壊さない
- Build / Unit / Protocol / E2E が通る

## Status History
- 2026-12-08 ANALYZING → IMPLEMENTING → TESTING
