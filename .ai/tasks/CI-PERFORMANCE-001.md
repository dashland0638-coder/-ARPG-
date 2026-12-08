# CI-PERFORMANCE-001 — CI 実行時間の抜本的短縮・並列実行基盤の再設計

Status: PR OPEN (#165)
Base: `main` @ `f8887c1`
Branch: `claude/ci-performance-179672705925975`（main から新しく作成）
Request: Human の依頼 2026-12-08「CI-PERFORMANCE-001：CI実行時間の抜本的短縮・並列実行基盤再設計」
Design: `.ai/design/CI-PERFORMANCE-001-design.md` / Report: `.ai/reports/CI-PERFORMANCE-001-report.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1）
- Escalation Check: None（E-1: ゲームの仕様・テストの内容は変えない / E-2: CI-001 の決定（1 worker・時間の比 1/4・解像度 0.5・concurrency）を保つ / E-3: 新しいゲーム仕様なし / 権限: 公開リポジトリの GitHub Actions の範囲で完結）
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
数時間かかる GitHub Actions の CI を、テストを減らさず・弱めずに 60 分以内（最終目標 30 分以内）にする。
テストが増えても CI の時間が比例して伸びない構造（自動で増える shard、実測に基づく割り当て、時間の記録）を作る。

## Work Items
| WI | 内容 |
| --- | --- |
| WI-1 | 現状分析（直近 40 run・step 別・テスト別の時間、runner、ボトルネック） |
| WI-2 | Unit と E2E の job を分けて同時に走らせる |
| WI-3 | E2E の shard（実測の時間で釣り合う割り当て・自動の shard 数・`--test-list`） |
| WI-4 | 結果の統合と網羅の検証（計画したテスト ID と実行した ID の突き合わせ）、必須の check `test` の維持 |
| WI-5 | キャッシュ（npm・Playwright のブラウザ） |
| WI-6 | テストごとの時間の記録（artifact `e2e-durations`、Step Summary の遅いテスト表、次の計画への入力） |
| WI-7 | 実測（GitHub Actions で shard 数の比較）、報告、Reviewer、PR |

## Files To Change
- `.github/workflows/test.yml`
- `scripts/ci/`（新規: `shard-plan-lib.mjs`・`plan-e2e-shards.mjs`・`verify-e2e-report.mjs`・`seed-durations.mjs`・`e2e-durations.json`）
- `tests/unit/ci-shard-plan.test.js`（新規）
- `.gitignore`
- `.ai/` の記録

## Files Not To Change
- spec・assertion・閾値・timeout（45 秒）・retry（`job-traits` の既存の `retries: 2` を含む）・skip
- `playwright.config.js`（1 worker・`fullyParallel: false`・解像度 0.5・SwiftShader・webServer）
- ゲームのコード、`deploy.yml`・`preview.yml`

## Acceptance
- 全 Unit / Protocol / E2E が走り、E2E は計画した全テスト ID が 1 回ずつ実行・通過したことを機械で確かめる（漏れ・重複・余分・失敗・skip は CI の失敗）
- 失敗は失敗として必須の check `test` に反映される（continue-on-error なし）
- GitHub Actions の実測で CI 全体 60 分以内（目標 30 分以内）
- テストの数が増えると shard の数が自動で増える（上限まで）。時間の記録が run ごとに残る

## Status History
- 2026-12-08 ANALYZING → IMPLEMENTING → REVIEWING（Round 1 CHANGES_REQUIRED → 修正 → Round 2 PASS）→ PR #165

### Autonomy Metrics
Human Escalation: 0 / Human Decision: 0 / Auto Fix: 8 / Reviewer Rounds: 2 / Test Retry: 0 / PR: #165
