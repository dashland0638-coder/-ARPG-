# ENVIRONMENT-FIX-001 Review

## Round 1/3

## Review Target
| 項目 | 値 |
| --- | --- |
| Task ID | ENVIRONMENT-FIX-001 |
| Branch | `claude/environment-fix-001-ohg72k` |
| Reviewed SHA | `1208b913679412b74ef850eaf6bbfb0283c551e7` |
| Diff range | `d5092a5..1208b91` |
| Handoff Verification | V-1 OK（remote head = `1208b91`）/ V-2 OK（Task file に到達できる。Plan Handoff の記録なし → V-2a 対象外）/ V-3 OK（Design `.ai/design/ENVIRONMENT-FIX-001-design.md`）/ V-4 OK（Analysis あり。`Analysis:` はパスだけの旧形式 → V-4a / V-4b 対象外）/ V-5 OK（Implementation Result・Test Report・Changed Files あり）/ V-6 OK（20 files、終点 = Implementation SHA） |
| Analysis Source | `.ai/reports/ENVIRONMENT-FIX-001-analysis.md`（旧形式） |
| Plan Source | `.ai/design/ENVIRONMENT-FIX-001-design.md`（Plan Handoff の記録なし） |

## Result
CHANGES_REQUIRED

## Independence
別 Agent・別セッション（別コンテキストの subagent。Implementer の判断過程は入力にしていない）

## Checklist
| # | 項目 | 結果 | 根拠 |
| --- | --- | --- | --- |
| 1 | Specification compliance | 一部 NG | 移動床: 原因から直している（`addExternalCarry` / `takeExternalCarry`。入力の移動と床の移動を分け、足の杭を運ぶ）。森: 道 136m・脇道 2・出来事 9・深さで変わる空気・塔の初見。ただし本道の上に当たり判定の無い大岩がある（R-1） |
| 2 | Scope compliance | OK | 変更は Files To Change の中だけ。07 は敵 3 体の位置だけ（hp/atk/xp/goldBonus・種類・数は同じ）。08 は荷車の脇の宝箱の位置だけ（種類の指定なし = 以前と同じ） |
| 3 | Regression | OK（R-1 を除く） | 出来事の文言（森へ入った / 荷車 / 人影 / 茂みが揺れた / 洋館の影が見えた / 前庭の会話）はそのまま。`isBlockedZone` の表は 1 文字も変わらず、関数の外へ出ただけ。ミニマップの区画 `x -72..44` は他の区画・神殿・温室・時計塔・宵待ちの村・幽霊船の部屋と重ならない（スクリプトで確認）。`worldKeyForPos` で x -68 は mansion のまま |
| 4 | Build | PASS | `npm run build` ✓ built in 4.14s |
| 5 | Unit tests | PASS | `npm run test:unit` 2503 / pass 2502 / fail 0 / skip 1。`node --test tests/unit/ai-protocol.test.js` 16 / 16 |
| 6 | E2E tests | PASS（対象のみ） | `tests/mansion-forest-route.spec.js` 3/3、`tests/temple-platform-gait.spec.js` 3/3。Reviewer の追加の確認: 実際の walls を 0.5 刻みで出撃地点から塗り、歩ける所すべてで `forestClearance > 1.0` の点（道の外）は 0（岩棚の脇道と外周の木立の内側の既存の帯を除く） |
| 7 | Save/Load integrity | OK | 森は保存される状態を持たない。セーブの形式に変更なし |
| 8 | Existing behavior | OK | 光源の追加なし（窓は自発光だけ）。新しい材質は世界を建てる時に scene に入り、`renderer.compile`（05b）が instancing / instanceColor の版も含めて作る。`hemiLight` / `sunLight` / `fog.density` を mansion で書くのは `applyWorldMood` と `updateForestMood` だけで、取り合いは無い。屋内・離れ島では `WORLD_MOOD.mansion` の基準へ戻す |
| 9 | Code duplication | OK | 道・出来事の位置は core の表 1 つ。07 の数字は unit で core と突き合わせている |
| 10 | Unnecessary architecture changes | OK | 共有の形は `sharedGeometries` で守り、区画の InstancedMesh は `disposeMansionForestDraw` で返す。外周の木立は `rcAlways` / `mansionShell` に入るまま。往復で形の数が増えない（E2E 3 本目） |

## Changed Files
`src/core/mansion-forest.js`・`src/render/forest-trees.js`（新規）、`src/legacy/concat-plugin.js`、`src/legacy/parts/02 / 03 / 07 / 08 / 13 / 14-hud-boot`、テスト 3 本（追加のみ。`git diff --diff-filter=MDR d5092a5..HEAD -- tests/` は空）、`tools/visual-capture/` 3 本、`MANSION_SCENARIO.md`・`docs/SCENARIOS.md`、`.ai/` の記録。

## Out of Scope Changes
None

## Findings

### F-1 [Major] 本道の上に、当たり判定の無い大岩がある（すり抜ける）
- 場所: `src/core/mansion-forest.js:264`（`planForestDressing` の `solid` の判定）、描画は `src/legacy/parts/03-dungeons-mansion-temple.js:450`（`solid` でない岩も全部描く）
- 理由: 岩は道の縁から法線の向きに振って置くが、折れ目の内側では振った先が別の区間の道の内側になる。`solid` は `c > -1.2 - s*0.55` の時だけなので、道の深い所に落ちた岩は「描くが当たらない」になる。
  実際の配置（決まった乱数）で `(-53.6, -24.2)`、大きさ `s = 1.67`、`forestClearance = -2.2`（通れる所の縁から 2.2m 内側、道の中心から約 2m）の岩が、当たり判定なしで本道の上にある。
  場所は森の奥の折り返し（塔の初見 `FOREST_BEATS.sighting (-55.5,-26.5)` の 2.5m 先）で、低い位置のカメラの演出もここで起きる。プレイヤーが幅 3m を超える岩をすり抜ける。
  以前の森の岩はすべて当たり判定を持っていた。
- 必要な修正: 道の内側に深く入る岩は置かない（例: `if(c < -1.2 - s*0.55) continue;`、または縁の外へ押し出す）。描く岩はすべて「当たり判定あり」か「通れる所の外（`c >= 0` 程度）」のどちらかにする。
  unit で「`solid` でない岩で `forestClearance(x,z) - s*0.55 < 0` のものが無い」（＝歩ける所に当たらない岩が無い）を固定する。

### F-2 [Minor] `updateForestMood` が屋外で毎フレームオブジェクトを作る
- 場所: `src/legacy/parts/03-dungeons-mansion-temple.js:624` → `src/core/mansion-forest.js:133`（`forestMood` が毎回 `{fog, hemiMul, sunMul}` を返す）
- 理由: 森にいる間、毎フレーム 1 個のオブジェクトを作る（Task の性能の観点「毎フレームの割り当てを足さない」）。量は小さいが、低スペック端末の GC の原因を増やす。
- 必要な修正: `forestMood(depth, out)` のように出力先を渡せるようにし、03 側でモジュールの 1 個を使い回す。

### F-3 [Minor] 足の運びが働かない間、運ばれた分が溜まり続ける（取り出しが早期 return の後）
- 場所: `src/legacy/parts/13-update-loop.js:1247-1251`
- 理由: `takeExternalCarry` は `if(!P.vr2Gait || !(dt > 0)) return null;` の後にある。足の運びが null の組み（影の旅人）で移動床に乗っている間は、`externalCarry` が空にならず増え続ける。
  組みが替わった最初のフレームは `vr2G.px === null` で `dx = 0` なのに、溜まった古い量で `vr2GaitCarryFeet` が足の杭を動かす（今は層に入り直す時に杭を置き直すので見た目には出ないが、「1 フレームで空になる」という設計 §1 の約束と違う）。
- 必要な修正: `takeExternalCarry` を早期 return より前で呼び、`vr2G.px === null` の時は足を運ばない（`else if((carry.x || carry.z) && hadPrev)`）。

### F-4 [Minor] `vr2GaitCarryFeet` が呼ばれるたびに配列を 3 つ作る
- 場所: `src/legacy/parts/13-update-loop.js:1225-1227`（`['L','R']` と `[F.anchor, F.cur, F.lift, F.land, F.restS]` × 2）
- 理由: 移動床に乗っている間は毎フレーム呼ばれる。
- 必要な修正: 配列をモジュールの定数にするか、5 つのベクトルへ直接足す。

### F-5 [Nit] コメントが実装と違う
- 場所: `src/render/forest-trees.js:5`
- 理由: 「幹 1・葉 1・枯れ木の枝 1 の 3 つを共有」とあるが、実際の共有の形は幹・葉・岩の 3 つ（枯れ木の枝の形は無い）。
- 必要な修正: コメントを実装に合わせる。

### F-6 [Nit] 描画だけの木（2・3 列目）が通れる所の縁に立つ所がある
- 場所: `src/core/mansion-forest.js` `planForestTrees`（`inside` の閾値 -0.2）
- 理由: 例 `(-48.2, -20.1)` `forestClearance = -0.02`。1 列目の当たり判定でプレイヤーの中心はほぼ届かないので実害は小さい。必要なら fill の閾値を `c < 0.3` で落とす。対応は任意。

## Risks
- 三角形は 30k → 45k（p50）に増えた（区画単位の InstancedMesh のため）。描く回数・JS 時間・GPU の形は減っているので許容範囲と判断するが、実機の低品質で確かめること（計測値は Implementer の数字。Reviewer は再計測していない）。
- 外周の木立の内側の帯（前庭の左右から屋敷の外壁の脇まで）は以前から歩ける。今回の変更で増えた所ではない。

## Required Changes
| # | ファイル / 箇所 | 問題（根拠） | 期待する状態 | 確認方法 |
| --- | --- | --- | --- | --- |
| 1 | `src/core/mansion-forest.js:264`（＋ 03:450） | F-1: 本道の上 `(-53.6,-24.2)` に当たり判定の無い大岩（s 1.67、縁から 2.2m 内側）。Acceptance「道の外へ出られない・実際の当たり判定」/ 既存の岩はすべて当たる | 歩ける所に入り込む岩は置かないか当たり判定を持つ | unit: `planForestDressing(isBlockedZone).rocks` のうち `!solid && forestClearance(x,z) - s*0.55 < 0` が 0 件 |
| 2 | `src/legacy/parts/03-dungeons-mansion-temple.js:624`、`src/core/mansion-forest.js:133` | F-2: 毎フレームの割り当て | 出力先を使い回す | コードで確認（unit で `forestMood(d, out) === out`） |
| 3 | `src/legacy/parts/13-update-loop.js:1247-1251` | F-3: 早期 return の間に運ばれた分が溜まり、前の位置が無い時にも足を運ぶ | 毎フレーム必ず取り出し、`px === null` の時は足を運ばない | コードで確認、`tests/temple-platform-gait.spec.js` が通る |
| 4 | `src/legacy/parts/13-update-loop.js:1225-1227` | F-4: 呼ぶたびの配列 | 割り当てなし | コードで確認 |
| 5 | `src/render/forest-trees.js:5` | F-5: コメントの食い違い | 実装どおりの記述 | 目視 |

Verdict: CHANGES_REQUIRED

## Round 2/3

## Review Target
| 項目 | 値 |
| --- | --- |
| Task ID | ENVIRONMENT-FIX-001 |
| Branch | `claude/environment-fix-001-ohg72k` |
| Reviewed SHA | `b797e87` |
| Diff range | `d5092a5..b797e87`（Round 1 からの差分 `1208b91..b797e87`） |
| Handoff Verification | V-1 OK（`b797e87` はブランチの先頭）/ V-5 OK / V-6 OK。それ以外は Round 1 と同じ |

## Independence
別 Agent・別セッション

## Round 1 の指摘の確認
| # | 結果 | 根拠 |
| --- | --- | --- |
| F-1 [Major] 道の上の当たり判定の無い岩 | 解消 | `mansion-forest.js` `planForestDressing`: `c <= -1.2 - s*0.55` の岩は置かない。`solid = c < s*0.6`。乱数を使う順番は変わらないので、ほかの岩・下草の配置はずれない（rx/ry/rz は `continue` より前に引く）。実際の配置（岩 18 個）を数えて確認: 当たり判定の無い岩は 4 個で、どれも `c >= 0.94`（通れる所の外）。(-53.6,-24.2) の大岩は無くなった。当たり判定の有る岩は 14 個で、道の内側へ最も深く入るのは `c - s*0.55 = -1.30`（(-36.3,-6.9)）。本道の幅 8.4m のうち 7m 以上が残る。脇道（幅 5.2m）に入る岩は無い。戦闘①の敵が湧く位置と重なる岩も無い（いちばん近い (-21.7,-27.6) の箱と (-21,-29.8) の間は約 1.5m） |
| F-2 [Minor] 毎フレームの割り当て | 解消 | `forestMood(depth, out)`。03 は使い回す `_forestMoodOut` を渡す。`out` を渡さなければ今までどおり新しく作る |
| F-3 [Minor] 運ばれた分が溜まる | 解消 | `takeExternalCarry` は早期 return より前で毎フレーム呼ぶ。足を運ぶのは `hadPrev`（前の位置が有る）時だけ |
| F-4 [Minor] 呼ぶたびの配列 | 解消 | 足ごとに `vr2GaitCarryFoot` を呼ぶ。配列も `new` も無い（unit で確認） |
| F-5 [Nit] コメント | 解消 | 共有の形は幹・葉（岩は makeForestRocks の 1 つ）と書き直した |
| F-6 [Nit] | 対応なし（任意としたので問題なし） | — |

## 回帰の確認
| 項目 | 結果 |
| --- | --- |
| Build | PASS（`npm run build`） |
| Unit | PASS 2504 / pass 2503 / fail 0 / skip 1（既存）。`ai-protocol.test.js` 16/16 |
| テストの差分 | `tests/unit/environment-fix.test.js`（今回追加したファイル）に足しただけ。既存の assertion の変更・削除なし |
| E2E | `mansion-forest-route.spec.js` 3/3、`temple-platform-gait.spec.js` 3/3 |
| 当たり判定つきの岩が道を塞がないか | Reviewer の追加の確認（実際の walls を半径 0.35 だけ膨らませ、0.5 刻みで出撃地点から塗る）: 玄関・空き地 2 つ・出来事 9 つ・荷車の脇の宝箱・岩棚へ届く。道の外（`forestClearance > 1.0`）へは届かない（0 件） |

## Findings
None

## Required Changes
None

Verdict: PASS
