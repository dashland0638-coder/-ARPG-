# CI-PERFORMANCE-001 設計 — 並列 job と、実測の時間で釣り合う E2E の shard

## 1. 前提（現状分析の要点。詳細は報告 §1）
- CI の時間の 99% 以上は E2E の 1 step（直近の成功 run で 3.6〜4.8 時間）。Build 4〜6 秒、Unit 7〜10 秒、Chromium の install 22〜40 秒
- E2E は 486 件を **1 runner・1 worker で直列**に流している。runner（公開リポジトリの `ubuntu-latest` = 4 vCPU / 16 GB）の残りの CPU も、他の runner も使っていない
- テストの時間は大きく偏る。1 件で 10.3 分（`road2.spec.js` の 2 件・`road2-terrain` の 1 件）、上位 20 ファイルで全体の約 6 割。ファイル単位で分けると `road2.spec.js`（22 分）が 1 つの shard の下限になる
- CI-001 で、ゲーム内の時間を実時間の 1/4 に固定し（描画が 5fps 以上なら機械の速さに依存しない）、描画の解像度を 0.5 にした。**1 台の runner で worker を増やすと SwiftShader の描画が CPU を取り合い、5fps を割って時間の比が崩れる**（CI-001 の 2 CPU の実測で、時間の比の揺れ自体が不安定の原因だった）

## 2. 方針
1. **並列は runner を増やして得る**。各 shard の中は従来と同じ 1 worker・同じ `playwright.config.js`。テストの環境（CPU・描画・時間の比）は今と同じで、テストの安定性を落とさない
2. **割り当てはテスト単位・実測の時間で**。Playwright 標準の `--shard` はファイル（`fullyParallel: false` のため）を件数で区切るので、22 分のファイルと 10 分のテストがある今の偏りでは釣り合わない。Playwright 標準の `--test-list`（テスト ID の一覧）で、各 shard に割り当てたテストだけを走らせる
3. **網羅を機械で保証する**。計画（全テスト ID）と、統合した結果（実際に走ったテスト ID）を突き合わせ、漏れ・重複・余分・失敗・skip のどれかがあれば CI を失敗にする
4. **テストが増えても伸びない**。shard の数を「見積もりの合計 ÷ 目安の時間」で自動で決める（上限まで）。実測の時間は run ごとに artifact に残り、次の run の計画が読む

## 3. job の構成
```
unit  (Build / Unit / Protocol) ─────────────────────────────┐
plan  (planner の unit → 実測の取得 → --list → 割り当て) ─┐    │
                                                          ├─ e2e × N (shard 1..N, fail-fast: false)
                                                          │        └─ report (blob を統合 → 網羅の検証 → 実測の保存)
                                                          └────────────────────────────────────┴─ test (必須の check: 全 job が success の時だけ通る)
```
- `unit` と `plan` / `e2e` は依存が無いので同時に走る
- Build の成果物は共有しない: 各 shard の webServer が `npm run build`（4〜6 秒）を行う。artifact の upload / download は同じくらいかかり、得が無い
- 必須の check の名前 `test` を最後の集約の job に残す（従来の job 名。branch protection が参照していても切れない）

## 4. 割り当て（`scripts/ci/shard-plan-lib.mjs`）
- テスト ID = `--test-list` の 1 行（`file › describe › title`）。現在の 486 件はすべて一意（一意でなければ計画が失敗する）
- 見積もり: 実測（`scripts/ci/e2e-durations.json` の基準 + 直近の run の artifact、新しい方が勝つ）。実測の無いテストは同じファイルの中央値、無ければ全体の中央値
- LPT（長いものから、いちばん空いている shard へ）。決定的。最大の shard と最小の差は最長の 1 件以下
- shard の数: `ceil(合計 / 1080 秒)` を `[2, 14]` に収める（§6 の実測で決めた値。報告 §4）

## 5. 結果の統合と検証（`scripts/ci/verify-e2e-report.mjs`）
- 各 shard は `list`（ログで追える）と `blob`（統合用）を出す。`report` の job が `merge-reports` で JSON と HTML に統合
- 判定: 計画の件数 = 結果の件数、漏れ 0・余分 0・重複 0、状態が `expected` か `flaky`（既存の `job-traits` の `retries: 2` で通ったもの）だけ。それ以外（失敗・timedOut・interrupted・skipped）は失敗
- Step Summary: shard ごとの見積もり / テストの合計 / E2E の step の実時間、遅いテスト 15 件、遅いファイル 10 件、flaky の一覧
- 失敗したテストは shard の job のログ（list reporter）と、統合した HTML（artifact `playwright-report`）、shard ごとの `test-results`（失敗時）で特定できる

## 6. キャッシュ
- npm: `actions/setup-node` の `cache: npm`（従来どおり。lockfile のハッシュがキー）
- Playwright のブラウザ: `~/.cache/ms-playwright` を Playwright の版（lockfile から解決した `@playwright/test` の版）をキーに保存。当たれば `install-deps`（OS のライブラリだけ）、外れれば従来の `install --with-deps chromium`
- Vite の build・テストのデータ: キャッシュしない（数秒で、古いものを使う危険の方が大きい）

## 7. 変えないもの
spec・assertion・閾値・test timeout・retry・skip、`playwright.config.js`、ゲームのコード、CI-001 の 4 つの改善（時間の比・解像度・concurrency・状態を待つ書き方）
