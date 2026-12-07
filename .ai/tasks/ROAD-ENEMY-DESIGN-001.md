# ROAD-ENEMY-DESIGN-001 — 敵・ボスの造形再設計

Status: PR_OPEN
Base: `main` @ `9e82363`（PR #162 = ENEMY-VISUAL-UNIFY-001 + CHARACTER-MOTION-REBUILD-002 を含む）
Branch: `claude/enemy-boss-redesign-j5t5gp`（セッションに割り当てられた作業ブランチ）
Request: Human の依頼 2026-12-07「ROAD-ENEMY-DESIGN-001 — 敵・ボスの造形再設計」（DRAFT だった本 Task の着手と、範囲を敵・ボス全体の造形へ広げる指示）

## Goal
VISUAL-DIRECTION-002「Cinematic Stylized Fantasy」の下で、敵・ボスの形（シルエット・部品の構成・顔）を作り直し、
役割・生態・戦い方が形から読めるようにする。素材・陰影・面取り・輪郭線は PR #162 の作法を継ぐ。

## Scope
- 全ての敵・ボスの棚卸し（通常・強化・中ボス・ボス・場所固有・召喚 / 分身・第一章と章外）と撮影（4 方向・シルエット・ゲームのカメラ）
- 作り直し（優先度: 見える・共有されている・形が単純・第一章で重要）:
  - 獣（道の獣 6 種・訓練場の既定）、石（神殿の石兵・道の遺構の番人・古き守り手）、水棲（水路の鰻・道の水辺の魔物・淵の大鰻）、植物（温室の植物・中ボス）
  - ボス: 高原の大角（道の最終戦）、神殿の巨像
- 宝箱の擬態で作り直した部品が残らないようにする
- 撮影の道具: `foe-studio.mjs`（4 方向・シルエット・三角形 / 描く回数）、`foe-fight.mjs`（ゲームのカメラ 844×390 の戦闘・予兆）、`foe-sheet.sh`（並べた比較）

## Out of Scope
- 当たり判定・AI・攻撃の種類と時間・移動の速さと間合い・HP / ATK / DEF・配置と湧きの数・シナリオ / イベント・セーブ
- バトル設計（攻撃の型・予兆・隙・連携）と新しいモーション（旧 DRAFT の範囲。戦闘性能の変更は Human の承認が要る）
- 第一章の館・村・幽霊船・時計塔の敵（直近の WI で個別に造形済み・指紋テストで固定）: 評価のみ
- 水路の大亀・温室の花・塔の番人・館の主のボス: 評価のみ（残件）
- Shadow Traveler（Human の指示で除外）、マップ、音

## Acceptance
- 色を抜いたシルエットで、正面と横から種類（獣 / 石 / 水棲 / 植物）と役割（突進 / 射撃 / 守り）が分かる
- 通常の敵とボスの形の格が違う（大角・巨像）
- 当たりの半径・数値・AI は変わらない（計測と unit で確認）
- 敵 1 体の描く回数が増えない。三角形の増加と戦闘の画（神殿の多数の敵を含む）の描く回数・FPS の目安を計測
- 召喚・擬態・撃破の寿命で部品が漏れない・二重に付かない
- Build・Unit・Protocol・E2E が通る。テストを弱めない

## Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼 2026-12-07 で着手の指示）＋ Agent Approval（範囲の細部、`.ai/AGENTS.md` §6.1）
- Escalation Check: None —
  E-1（仕様）: 見た目だけで docs の挙動・ルールを変えない。E-2: DEC-047（VISUAL-DIRECTION-002）に沿う。E-3/E-4: 新しいシステムなし。
  E-5（戦闘性能）: 当たり・数値・AI・予兆の時間を変えない（unit で見張る）。E-6: セーブに触れない。E-7: 依存の追加なし（three の同梱ユーティリティのみ）
- Persistence: 許可（branch: `claude/enemy-boss-redesign-j5t5gp`、根拠: セッションの作業ブランチの割り当て）

## Files To Change
- 新規 `src/render/foe-forms.js`・`src/legacy/parts/19-foe-redesign.js`・`tests/unit/foe-redesign.test.js`・`tools/visual-capture/foe-studio.mjs`・`foe-fight.mjs`・`foe-sheet.sh`
- `src/legacy/concat-plugin.js`（import）・`06-player-enemy.js`（`dressEnemy` の分岐・巨像）・`07-ai-combat.js`（見た目の更新の一行）・`08-loot-equipment.js`（擬態で隠す）・`14-dungeon-road2.js`（見た目の欄 `look`・旧い飾りの二重付けを止める）
- `docs/ENEMIES.md`・`.ai/tasks/`・`.ai/reports/`・`.ai/design/`

## Files Not To Change
AI（`07` の状態機械）・数値の表・`16-foes-sea-clock.js`・`mansion-enemies.js`・`14-dungeon-duskvillage.js`・`14-dungeon-ghostship.js`・セーブ

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-11-22 | Task | — → DRAFT | Agent | WI「第一章・移動中会話システムの横展開」の §8 残件として登録（Human の指示） |
| 2026-12-07 | Task | DRAFT → APPROVED → IMPLEMENTING | Human / Agent | Human の着手指示。範囲を敵・ボス全体の造形へ広げ、バトル設計は範囲外へ |
| 2026-12-07 | Task | IMPLEMENTING → IN_REVIEW | Agent | 実装・撮影・Build / Unit / E2E の後、独立 Reviewer へ |
| 2026-12-07 | Task | IN_REVIEW → PR_OPEN | Agent | 独立 Reviewer Round 1 CHANGES_REQUIRED（形の鍵の重複ほか 4 件）→ 修正 → Round 2 PASS。PR 作成（merge は Human） |

## Implementation Result
報告 `.ai/reports/ROAD-ENEMY-DESIGN-001-report.md`（画像・計測・Test Report・Review・Autonomy Metrics）
