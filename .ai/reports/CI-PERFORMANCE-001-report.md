# CI-PERFORMANCE-001 報告 — CI 実行時間の抜本的短縮

Branch: `claude/ci-performance-179672705925975` / PR: #165
Design: `.ai/design/CI-PERFORMANCE-001-design.md` / Task: `.ai/tasks/CI-PERFORMANCE-001.md`

## 0. 結論

- **CI 全体: 平均 237 分（199〜290 分）→ 23.2 分**（この PR の run 48056942735、`ffad0a1`、14 shard）。約 **3 時間 34 分の短縮（約 1/10）**。第一目標 60 分・最終目標 30 分を達成
- テストは 1 件も減らしていない・弱めていない。E2E 486 件（改善前の CI と同じテスト ID）が 1 回ずつ走り全件通過したことを、CI 自身が計画と結果の突き合わせで確かめる（6 run すべて OK、flaky 0）
- テストが増えても、実測の合計から shard の数が自動で増える（上限 14）。テストごとの時間は run ごとに残り、次の割り当てに使われる

## 1. 現状分析（改善前、GitHub Actions の実測）

### 1.1 run の時間（直近 40 run の `Test`）
- 完了した run（success 10・failure 1）: **199〜290 分、平均 237 分**。この作業中の PR #164 の run（`cd961fe`）は **287 分**
- 取り消された run 28 本（同じ PR への push の concurrency による取り消し）が合計 1,064 分。結果を見ない run なので待ち時間の損失ではないが、push のたびに最初からやり直しになり、4 時間の待ちが繰り返される
- 59 分だった頃（過去の情報）から 4 倍になった理由: E2E の件数と 1 件ごとの時間（徒歩でマップを通るテスト等）が増え、それを 1 runner・1 worker で直列に流している

### 1.2 step 別（成功 run 3 本: 47826621645 / 47640586332 / 47596202726）
| step | 時間 |
| --- | --- |
| Checkout / Setup Node / npm ci | 6〜9 秒 / 5〜6 秒 / 1 秒 |
| Build | 4〜6 秒 |
| Unit（Protocol を含む） | 7〜10 秒 |
| Chromium の install（`--with-deps`） | 22〜40 秒 |
| **E2E** | **12,983〜17,315 秒（3.6〜4.8 時間）** |
| artifact（失敗時だけ） | 0 秒 |

→ **CI の時間の 99.5% 以上が E2E の 1 step**。キャッシュ不足（npm は既にキャッシュ、Chromium は 30 秒）や Build の重複は、全体から見ると誤差

### 1.3 並列化されていない工程
- 1 つの job の中で Build → Unit → install → E2E を直列。E2E は `workers: 1`・`fullyParallel: false` で 486 件を 1 件ずつ
- runner は公開リポジトリの `ubuntu-latest`（4 vCPU / 16 GB）を **1 台だけ**使っている

### 1.4 テストの時間の偏り（run 47826621645、テストの合計 216 分）
| 順位 | テスト | 時間 |
| --- | --- | --- |
| 1 | `road2.spec.js` 寄り道と隠し道を徒歩で | 10.3 分 |
| 2 | `road2-terrain.spec.js` 坂・境を歩く | 9.8 分 |
| 3 | `road2.spec.js` メインルートを徒歩で | 9.7 分 |
| 4 | `clocktower-view.spec.js` 1〜4 層と坂の視界 | 5.8 分 |
| 5 | `clocktower-lift-shades.spec.js` 昇降台 | 3.2 分 |

- ファイル別: `road2.spec.js` 22.2 分（6 件）、`road2-terrain` 9.8 分（1 件）、`road2-inn` 7.6 分、`testmode-current` 6.9 分 …。上位 20 ファイル（101 中）で全体の約 6 割
- 同じテストでも run によって時間が揺れる（例: `testmode-current` の旧成長ルール 3.1 分 → 8.3 分、`road2-terrain` 9.8 → 12.1 分）。run の合計も 216〜288 分と 1.3 倍の幅がある（runner の速さの差）

### 1.5 runner の CPU・メモリ
- CI-001 の分析: SwiftShader の描画が CPU を使い切る。ゲーム内の時間を実時間の 1/4 に固定しており、**描画が 5fps を割ると比が崩れて不安定になる**
- そのため 1 台の runner で worker を増やす（CPU を取り合う）より、runner を増やす方が安全で速い（§5 の実測）

### 1.6 リトライ・再実行
- retry の設定は `job-traits` の既存の `retries: 2` のみ。直近の成功 run で flaky は 0 件（retry による時間の損失は無い）

## 2. 設計
`.ai/design/CI-PERFORMANCE-001-design.md` を参照。要点:
- unit（Build / Unit / Protocol）と E2E を別の job で同時に走らせる
- E2E は **テスト単位・実測の時間で LPT** に割り当て、Playwright 標準の `--test-list` で各 shard に渡す（標準の `--shard` はファイル単位・件数で区切るため、22 分のファイルが下限になり釣り合わない）
- 各 shard の中は従来と同じ 1 worker・同じ `playwright.config.js`（CI-001 の前提を保つ）
- 計画した全テスト ID と実行した ID を突き合わせ、漏れ・重複・余分・失敗を CI の失敗にする
- shard の数は見積もりの合計から自動（目安 18 分 / shard、2〜14）。実測は run ごとに artifact `e2e-durations` に残り（EWMA でならす）、次の run の計画が読む

## 3. 変更内容一覧
| ファイル | 変更 |
| --- | --- |
| `.github/workflows/test.yml` | job を `unit` / `plan` / `e2e`（matrix）/ `report` / `test`（集約・必須の check の名前を維持）に分けた。Playwright のブラウザのキャッシュ、shard ごとの CPU・メモリの記録、`--forbid-only` |
| `scripts/ci/shard-plan-lib.mjs` | 見積もり・LPT・網羅の検査・結果の突き合わせ（純粋な関数） |
| `scripts/ci/plan-e2e-shards.mjs` | `--list` の JSON から shard ごとの `--test-list` を作る |
| `scripts/ci/verify-e2e-report.mjs` | 統合した結果を計画と突き合わせ、Step Summary（shard 別の時間・遅いテスト・遅いファイル・flaky）と次の計画用の実測を書く |
| `scripts/ci/seed-durations.mjs` / `e2e-durations.json` | CI のログから実測の基準を作る。基準は改善前の 3 run と改善後の 2 run のテストごとの中央値 |
| `tests/unit/ci-shard-plan.test.js` | 21 件（割り当ての網羅・決定性・釣り合い、検証の失敗の判定、workflow と `playwright.config.js` の構造） |
| `.gitignore` | CI の作業用ファイル |

変えていないもの: spec・assertion・閾値・timeout・retry・skip、`playwright.config.js`、ゲームのコード、`deploy.yml`・`preview.yml`。

## 4. Shard の数の比較（GitHub Actions の実測、同じ commit 系列・workflow_dispatch）

| shard | run | CI 全体 | 最長の shard の E2E | 最短の shard | runner の分（合計） | 結果 |
| --- | --- | --- | --- | --- | --- | --- |
| 1（改善前） | 直近の成功 11 本 | 199〜290 分（平均 237） | — | — | 約 237 | — |
| 4 | 48049885192 | **72.1 分** | 70.2 分 | 50.2 分 | 256 | 486 / 486 PASS |
| 6 | 48049889172 | **46.3 分** | 44.7 分 | 30.1 分 | 247 | 486 / 486 PASS |
| 8 | 48049893157 | **41.3 分** | 39.7 分 | 30.9 分 | 281 | 486 / 486 PASS |
| 12 | 48044926502 | **29.5 分** | 27.8 分 | 17.5 分 | 275 | 486 / 486 PASS |
| **14（採用、auto）** | **48056942735（PR）** | **23.2 分** | 20.8 分 | 11.4 分 | 256 | 486 / 486 PASS |

- 4・6・8 は 30 分に届かない。12 でほぼ 30 分、14 で 23 分。runner の分の合計は shard の数によらずほぼ同じ（247〜281 分。改善前の 1 本の run と同程度）で、shard を増やしても費用はほとんど増えない（準備は 1 shard 約 30 秒）
- 4・6・8・12 は同じ時刻に並べて走らせた（同時 20 job の枠を分け合った）。14 は 4 の run と重なった
- 最長と最短の差は、同じテストの時間が run ごとに揺れるため（例: 同じテストが 3.1 分 → 8.3 分）。見積もりは run をまたいで指数移動平均でならす
- 採用: **auto（目安 18 分 / shard、2〜14）**。今の 486 件（見積もり 265 分）で 14。14 を上限にしたのは、同時 20 job の枠に 2 つ目の run の準備の job が入る余地を残すため

## 5. Worker の数
- 各 shard は 1 worker のまま（`playwright.config.js` を変えない）。理由: CI-001 で、CPU の取り合いで描画が 5fps を割るとゲーム内の時間の比が崩れ、時間に依存する spec が不安定になることを実測で確認済み
- 各 shard の runner の CPU の使い方を `vmstat` で記録するようにした（Step Summary の「CPU 平均 / 最大」）。PR の run（14 shard）では **各 runner の CPU は 1 worker で平均 84〜89%・最大 96〜98%**。2 worker にしても CPU の余りが無く、描画が遅くなって時間の比が崩れるだけなので、1 worker のまま runner を増やす方針を実測で裏づけた。メモリは余裕あり（16 GB）

## 6. テスト網羅性の検証
| 項目 | 改善前 | 改善後 |
| --- | --- | --- |
| E2E の件数 | 486（`Running 486 tests using 1 worker`） | 486（計画 486・結果 486） |
| E2E のテスト ID | — | 改善前の CI のログの 486 件の ID が、改善後の `--list` の 486 件と 1 対 1 で一致（不一致 0） |
| 漏れ / 重複 / 余分 | — | 0 / 0 / 0（6 run すべて） |
| 失敗・未実行 | 0 | 0 |
| flaky | 0 | 0（6 run すべて） |
| Unit（Protocol を含む） | 2,460（pass 2,459・skip 1） | 2,481（pass 2,480・skip 1）= 既存 2,460 + 新規 21 |
| Build | あり | あり（unit の job） |

- 検証の仕組み: `report` の job が各 shard の blob を統合し、`verify-e2e-report.mjs` が計画の全テスト ID と結果を突き合わせる。漏れ・余分・重複・失敗・走らなかった skipped のどれかがあれば失敗し、必須の check `test` が赤くなる（unit で失敗の判定を確認）
- 失敗の判定が CI に反映されること: shard の job は Playwright の終了コードをそのまま返し（`fail-fast: false`・continue-on-error なし）、集約の `test` は全 job が `success` の時だけ通る
- 並列による不安定化: 各 shard は別の runner で、中は従来と同じ 1 worker。6 run で失敗・flaky 0

## 7. 改善前後の比較
| 指標 | 改善前 | 改善後 |
| --- | --- | --- |
| CI 全体 | 199〜290 分（平均 237、PR #164 は 287） | **23.2 分** |
| Build | 4〜6 秒（直列の 1 step） | 4 秒（unit の job、E2E と同時） |
| Unit | 7〜10 秒（直列） | 9 秒（同時） |
| Protocol | Unit に含む | Unit に含む（同時） |
| E2E | 3.6〜4.8 時間（1 runner・1 worker） | 最長の shard 20.8 分（14 runner × 1 worker） |
| E2E の shard の数 | 1 | 14（auto） |
| Chromium の install | 22〜40 秒 | キャッシュが当たれば `install-deps` だけ 14 秒 |
| テスト件数 | E2E 486 / Unit 2,460 | E2E 486 / Unit 2,481（+21 は新規） |
| Flaky | 0 | 0 |
| 待ち時間の内訳（改善後） | — | plan 21 秒 → shard 開始まで 2 秒 → E2E 最長 21.7 分 → report 28 秒 → test 2 秒 |

## 8. Reviewer
- Round 1: CHANGES_REQUIRED（major 2・minor 2・nit 4）
  - major: 実行時に `test.skip(条件)` で自分を skip するテスト（`execution-break.spec.js:205`）を失敗扱いにしていた → 従来どおり通過扱いにし、Summary に一覧（走らなかった skipped は失敗のまま）
  - major: 失敗・中断した run の短い時間が次の計画に入り、shard が減りすぎる危険 → 通ったテストの時間だけ・成功した run だけ保存、fork の artifact を除外、基準の表の見積もりより shard を減らさない
  - minor / nit: report の job を取り消し時に走らせない、判定を純粋な関数にして unit、shard の数の上限、入力を env 経由、`actions: read` を plan の job だけに、awk の失敗で shard を落とさない、`--forbid-only`
- Round 2: PASS

## 9. 既知の制約
- 1 件で 10〜12 分かかるテスト（`road2` の徒歩 2 件・`road2-terrain`）があり、shard の時間の下限になる。shard を増やしても約 13 分 + 準備より短くはならない
- 同じテストの時間が run によって最大 2.7 倍揺れる（runner の速さ）。割り当ては見積もりで釣り合うが、実際の最大の shard は平均より 2〜6 割長くなる
- E2E は 1 run で 14 runner を使う。公開リポジトリの無料枠は同時 20 job のため、2 つの PR の CI が同時に走ると一部の shard が待つ
- runner の分（課金の目安）は増える: 1 runner × 約 4 時間 → 14 runner × 約 20 分（合計は同程度〜1.2 倍。公開リポジトリは無料）

## 10. 今後の改善候補
1. 長い徒歩のテスト（`road2` 2 件・`road2-terrain`・`clocktower-view`）を、同じ検証のまま区間ごとのテストに分ける（下限が 12 分 → 3〜4 分になり、shard を増やす効果が出る）
2. 変更の無い領域の E2E を省く仕組みは入れていない（網羅を保つ指示のため）。将来、main へのマージ前の必須の検証と、PR ごとの速い検証を分ける場合の候補
3. shard の数の目安（18 分）と上限（14）は、テストが増えたら `test.yml` の `--target-sec` / `--max` で調整する。Step Summary の shard 別の時間・遅いテストの表で判断できる
4. Playwright の版を上げる時は、ブラウザのキャッシュのキーが版で変わるので自動で入れ替わる

## 11. Autonomy Metrics
Human Escalation: 0 / Human Decision: 0 / Auto Fix: 8（Review Fix Loop、Round 1 の 8 件） / Reviewer Rounds: 2 / Test Retry: 0 / PR: #165
