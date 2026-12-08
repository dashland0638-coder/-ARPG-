# OUT-OF-CHAPTER-ENEMY-REBUILD-001 — 章外 3 シナリオ：敵・ボス造形改修

Status: PR OPEN (#164)
Base: `main` @ `f8887c1`（PR #163 = ROAD-ENEMY-DESIGN-001 の merge を含む）
Branch: `claude/out-of-chapter-enemy-rebuild-179670591923481`（PR #163 の merge 後に main から新しく作った。旧ブランチ `claude/enemy-boss-redesign-j5t5gp` は強制 push ができないため使わない）
Request: Human の依頼 2026-12-08「OUT-OF-CHAPTER-ENEMY-REBUILD-001 章外3シナリオ：敵・ボス造形改修」

## Goal
PR #163 で完成した敵デザインと描画品質を基準に、未改修の章外 3 シナリオの敵・ボスの造形を完成させる。
生態・役割・攻撃の特性がシルエットで伝わる形にし、章 1 の品質と性能を保つ。

## Scope（Analyzer の結果。設計 `.ai/design/OUT-OF-CHAPTER-ENEMY-REBUILD-001-design.md` §1）
- 対象 3 シナリオ: 古代神殿（`temple`）・埠頭の地下水路（`waterway`）・硝子の温室（`conservatory`）
- 未改修として作り直す: 水路の主（`waterwayTurtle`）・母樹（`conservatoryBloom`）
- 作り直さない（PR #163 で改修済み）: 3 シナリオの通常・強化・中ボス・★4 の最深部の敵（`stone / eel / plant`）、守護神像（`templeGuardian`）
- 撮影・計測の道具: `boss-fight.mjs`（新規。ボス戦のゲームのカメラ・フレームの時間）、`perf-ch1.mjs` に章外 6 場面を追加

## Out of Scope
- 塔の番人（`towerWarden`）: 第一章④ 狂いの時計塔のボス「止刻の残響」（07 の定義）。章外ではなく、第一章の本編は対象外の指示
- 当たり判定・AI・攻撃内容と範囲・時間・移動速度・ステータス・出現数と配置・シナリオ進行・難易度・操作性
- 第一章の敵・ボス

## Acceptance
- 2 体のシルエット（正面・横・背面・色を抜いた黒）で、種類（大亀 / 巨花）と役割（電撃・のしかかり / 根・蔓・胞子）が分かる
- 当たり（solidR）・間合い・数値・AI は変わらない（unit で見張る）
- 07 の動きが読む部品名を保つ。フェーズの変質で戦闘中に形・材質を作らない。点光源を足さない
- 描く回数が増えない。三角形の増加・フレームの時間・新しいシェーダの有無を、変更前 / 後の同じ手順で計測
- 章 1 の性能に回帰が無い
- Build・Unit・Protocol・E2E が通る。テストを弱めない

## Approval
- [x] Approved
- Approval type: Human Approval（依頼 2026-12-08）＋ Agent Approval（造形の細部、`.ai/AGENTS.md` §6.1）
- Escalation Check: None —
  E-1: 見た目だけで docs の挙動を変えない。E-2: DEC-047 に沿う。E-3/E-4: 新しいシステムなし。
  E-5: 当たり・数値・AI・予兆の時間を変えない（unit）。E-6: セーブに触れない。E-7: 依存の追加なし

## Plan
1. 棚卸し（07 の配置の表・`MOB_THEME`・`fdRedesigns`・ボスの定義）→ 対象の確定
2. 変更前の撮影（`foe-studio.mjs`・`boss-fight.mjs`・`perf-ch1.mjs`）
3. 19b に造形と毎フレームの見た目。06 / 07 は呼ぶだけ
4. ゲームのカメラで確認 → 修正（花の頭の前への出し過ぎ・自分の体に隠れた部品の透視の殻）
5. 性能の前後比較（章外 6 場面・章 1 の回帰）
6. unit・E2E・独立 Reviewer 2 ラウンド以上 → 報告・PR・プレビュー

## Implementation Result
（`.ai/reports/OUT-OF-CHAPTER-ENEMY-REBUILD-001-report.md` を参照）

### Autonomy Metrics
（報告に記載）
