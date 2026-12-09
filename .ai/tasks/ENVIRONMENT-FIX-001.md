# ENVIRONMENT-FIX-001 — 神殿の移動床の足踏みの修正 ＋ 洋館周辺の森の再設計・最適化

Status: DONE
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
- 2026-12-08 ANALYZING → IMPLEMENTING → TESTING → REVIEWING（Review Handoff は下）
- 2026-12-08 Review Round 1 CHANGES_REQUIRED → 修正（b797e87）→ Round 2 PASS → PR #167 → DONE

## Implementation Result

### Changed Files
| ファイル | 変更 |
| --- | --- |
| `02-world-common.js` | `externalCarry` / `addExternalCarry` / `takeExternalCarry`。移動床が乗っている者を運ぶ時に積む。森の共有の形を世界の破棄で捨てない、森の InstancedMesh を返す |
| `13-update-loop.js` | `vr2GaitAdvance` が運ばれた分を位置の差から引き、着いている足の杭を運ぶ（`vr2GaitCarryFeet`） |
| `src/core/mansion-forest.js`（新規） | 道・脇道・出来事・深さ・空気・木と岩と下草の配置（決まった並びの乱数）・整合 |
| `src/render/forest-trees.js`（新規） | 区画ごとの InstancedMesh（木・岩）。形 3・材質 3 を共有 |
| `03-dungeons-mansion-temple.js` | 森の組み立ての作り直し（道の帯・木・下草・岩・墓標・角灯・出来事・初見のカメラ・空気の更新・囲いの壁）、屋根の上の塔、外周の木立の InstancedMesh と切れ目の無い壁 |
| `07-ai-combat.js` / `08-loot-equipment.js` | 戦闘①・荷車の脇の宝箱の位置だけ（数・種類・強さ・中身は同じ） |
| `14-hud-boot.js` | 空気の毎フレームの更新、ミニマップの区画・場所の名前の範囲（西の森の奥まで） |
| `MANSION_SCENARIO.md` / `docs/SCENARIOS.md` | 森の骨格・座標の表 |

### Agent Decisions
- 寄り道の出来事は手記にしない（手記 8 点は `mansion-presentation.test.js` が固定する仕様）。物と一文だけ
- 戦闘①の位置は 07 に数字で書く（`mansion-chain.test.js` が数字を読む）。core の表と unit で突き合わせる
- 外周の木立・岩棚の脇道の北縁の隙間（以前からあった）は、先が道の外になったので壁で閉じる（見た目は木のまま）
- 霧の上限 0.024（予兆の輪が読める濃さ）

### Test Report
| 区分 | 結果 |
| --- | --- |
| Build | PASS |
| Unit | 2502 / 2502 PASS（skip 1 既存）。新規 `tests/unit/environment-fix.test.js` 14 件 |
| Protocol | 16 / 16 |
| E2E 対象 | 41 / 41（新規 `mansion-forest-route` 3・`temple-platform-gait` 3、洋館の全 spec、キャラクターの描画の予算） |
| E2E 全体 | PR の CI |

移動床（`tools/visual-capture/platform-gait.mjs`、動く床に乗って操作しない 40 回）: 歩きの周期 38/40 → 0/40、足の持ち上げ 毎周期 → 0。

森（844×390、他の処理なし。`tools/visual-capture/perf-forest.mjs`、出撃地点 → 玄関の道の上 8m ごと）:
| 項目 | 変更前 軽量 | 変更後 軽量 | 変更前 高 | 変更後 高 |
| --- | --- | --- | --- | --- |
| 道のり / 出撃地点 → 玄関の直線 | 86.5 / 41 m | 136.3 / 41 m | 同 | 同 |
| シーンの物体 / メッシュ | 2624 / 2020 | 1658 / 1407 | 2629 / 2020 | 1646 / 1395 |
| 固有の形 / 材質 | 1436 / 268 | 732 / 267 | 1448 / 266 | 732 / 265 |
| 森の物（最上位 / メッシュ） | 254 / 507 | 79 / 98 | 261 / 519 | 79 / 98 |
| 描く回数 p50 / p95 | 356 / 416 | 262 / 310 | 392 / 515 | 278 / 310 |
| 三角形 p50 | 30,508 | 45,354 | 31,706 | 48,198 |
| 1 フレームの JS 時間 p50（地点の中央値）/ p95 の中央値 | 5.6 / 8.0 ms | 4.9 / 6.9 ms | 8.1 / 8.1 ms | 4.6 / 5.2 ms |
| 洋館の世界を建てる時間 | 103.6 ms | 82.0 ms | 98.1 ms | 109.6 ms |
| renderer の形（GPU） | 769 | 157 | 780 | 157 |
| JS ヒープ | 64.0 MB | 60.0 MB | 66.7 MB | 60.7 MB |
| 当たり判定の箱 | 420 | 615 | 418 | 615 |

三角形は増えた（区画の InstancedMesh は区画ごとに描くので、画面の外の木も同じ区画なら描く。木が 1 本 28 三角形と軽いので、描く回数を減らす方を取った）。

## Review Handoff
- Branch: `claude/environment-fix-001-ohg72k`
- Base: `d5092a5`
- Implementation SHA: この Task file を更新した commit（push 済み。`git log -1 -- .ai/tasks/ENVIRONMENT-FIX-001.md`）
- Diff range: `d5092a5..<Implementation SHA>`
- Artifacts: Analysis `.ai/reports/ENVIRONMENT-FIX-001-analysis.md` / Design `.ai/design/ENVIRONMENT-FIX-001-design.md`

## Completion
- Reviewer: Round 1 CHANGES_REQUIRED（Major 1・Minor 3・Nit 2）→ Round 2 PASS（`.ai/reports/ENVIRONMENT-FIX-001-review.md`）
- R1 修正後: Unit 2503 PASS（skip 1 既存）/ E2E 森・移動床 6/6
- PR: https://github.com/dashland0638-coder/-ARPG-/pull/167（main への merge は Human）

## Autonomy Metrics
| 項目 | 値 |
| --- | --- |
| Auto-fix count | 5（E2E の漏れ検査で見つかった隙間 4 群・Review R1 の指摘 1 式） |
| Human Escalation count | 0 |
| Review Rounds | 2 |
| Human Decision | None |

## PR #167 CI 失敗の修正（CI run 48101580204, HEAD 35285bb）

失敗 2 件（shard 9 / 14）。CPU を 20 倍に絞る（`Emulation.setCPUThrottlingRate`）と手元で 2 件とも再現した（6 倍では再現しない）。

### A. mansion-forest-route「塔の初見演出後の操作復帰」: `entryMood.fog < deepMood.fog - 0.004` が 0.01588 < 0.01457 で失敗
- FACT: 落ちた比較は霧の濃さ（出口へ戻って 6 秒後の霧が、深部の霧より 0.004 以上薄い）。操作の戻りそのものを測る比較ではない。
- FACT: `updateForestMood` の寄せはシミュレーションの dt（1 フレーム 50ms で頭打ち・自動操作で 1/4 倍・ヒットストップで縮む）を使っていた。20 倍に絞ると、6 秒後の入口の霧は 0.01686（深部 0.01880）で、寄りきっていなかった。比べる側の深部の霧(訪れて 1.5 秒後)も 0.01880 で、寄せる先の約 0.0235 に届いていなかった(両端とも寄りきらず、差が詰まっていた)。
- INFERENCE: 重い CI 環境では実時間あたりのシミュレーションの進みが遅く、空気の移り変わり（見せ方）が遅れていた。重い端末やヒットストップの間に、霧の移り変わりが止まって見える実装上の不具合と同じもの。
- 修正（実装）: 霧と光の寄せを実時間（`cutsceneRealDt`、0.25 秒で頭打ち）にした。これは CH1-EXP X-2「演出の待ちは実時間」と同じ考え方。閾値と待機時間は変えていない。
- 回帰テストの追加: 演出の後、入力が無ければ動かない（シミュレーションの時間 0.3 秒で 0.02 未満）。入力すれば動く（シミュレーションの時間 0.3 秒で 0.3 超）。Unit には、寄せが実時間であることと、実時間 6 秒で 99.9% 寄ることを足した。

### B. temple-platform-gait「降りた後も進む」: `dist > 0.3` が 0.1995 で失敗
- FACT: 降りた後の速さはシミュレーションの時間 1 秒あたり 3.90〜3.98 m/s で、止まっている床の上の歩き（3.91〜3.99）と同じだった。運ばれた分の残り（`carryLeft`）は 0。
- FACT: 20 倍に絞ると、実時間 1.2 秒の窓には読み取りが 1 回しか入らず、距離は 0 になった。
- INFERENCE: 実装の不具合ではない。原因は測り方で、実時間の窓で距離を測っていたため、重い CI では窓の中のシミュレーションの時間が足りなかった（実時間の約 1/16）。
- 修正（測り方の時間の基準）: 距離はシミュレーションの時間（`mechTime`）の窓で測る。窓の長さは、この spec を作った環境で実時間 1.2 秒の窓に入っていた量（歩き出しの 0.06 秒を除いた 0.16 秒）で、閾値 0.3 は同じ。あわせて、降りた後の速さが 3.0〜5.0 m/s に入ることを足した（条件は厳しくなっている）。
- 残る点: 同じ spec のほかの実時間の窓（運ばれた距離・攻撃が出たこと）は、12 倍に絞っても通る。20 倍では落ちるが、CI では通っている。

### 確認
- 通常速度: 森 3/3・移動床 3/3
- CPU を 20 倍に絞った場合: 森 3/3。移動床は、場面 3〜6（降りた後を含む）が通る。
- CPU を 12 倍に絞った場合: 移動床 3/3
- Reviewer（独立）: R1 PASS（Minor 3・Nit 2）→ R2 PASS（Minor 1・Nit 1、両方対応）。R1 で対応したもの: Minor 1（`watchSim` は歩き出しを除いた最初の読み取りから測る。読み取りが 2 回以上あることも確かめる）、Minor 2（演出後の歩きはシミュレーションの時間 0.3 秒で止める）、Nit 1・2（コメントと FACT を足した）。Minor 3 は該当する原因が無く、記録のみ。
- CI 再実行（run 48179678232）で shard 12 の移動床「床に運ばれている」（`carried > 0.5`）が 0.18653 で落ちた。
  - FACT: 手元で CPU を 20 倍に絞った値（0.18652546973612516）と同じだった。床の位相 `p.t` はシミュレーションの dt で進む（`updatePlatforms`）。
  - INFERENCE: B と同じ原因。実時間 7 秒の窓では、重い CI では床がほとんど動かなかった（CI の値から逆算すると、シミュレーションの進みは実時間の約 0.13 倍。名目の 0.25 倍より遅い。1/16 は手元の 20 倍の場合）（折り返しの近くは sin の頂点で、ほぼ止まって見える）。
  - 修正（測り方の時間の基準）: spec 内の `watch` は、実時間 ms が過ぎ、かつシミュレーションの時間が ms × `SIM_TIME_SCALE` 進むまで読む。窓は元の実時間より短くならないので、「歩かない」「足が浮かない」の検査は弱くならない。閾値と待機は同じ。
  - 測り始めの前の待ち（1200〜1800ms）も同じ方法にした（`settle`。元の待ちより短くならない）。これで、測り始めの床の位相が端末の速さに左右されない（Reviewer R2 Minor 1）。
  - これで、20 倍で落ちることがあった「新しい向きへ歩ける」「床の上で攻撃が出る」の窓も同じ方法にそろった。
