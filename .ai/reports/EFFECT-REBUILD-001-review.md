# EFFECT-REBUILD-001 Review

## Round 1/3

## Review Target
| 項目 | 値 |
| --- | --- |
| Task ID | EFFECT-REBUILD-001 |
| Branch | `claude/effect-rebuild-001-ohg72k` |
| Reviewed SHA | `8806b7e3226da5c0578fc40fe861fad27c11df01` |
| Diff range | `d5092a5..8806b7e3226da5c0578fc40fe861fad27c11df01` |
| Handoff Verification | V-1 OK（`git ls-remote` の branch head = Implementation SHA）/ V-2 OK（Task file 到達可。`git log -1 -- .ai/tasks/EFFECT-REBUILD-001.md` = `8806b7e`）/ V-3 OK（Work Items・Files To Change・Design あり）/ V-4 OK / V-4a OK（`8806b7e:.ai/reports/EFFECT-REBUILD-001-analysis.md` = blob `694268b`）/ V-4b OK（`1daeec3` は branch から到達可）/ V-5 OK（Test Report・Changed Files あり）/ V-6 OK（diff 23 files、終点 = Implementation SHA） |
| Analysis Source | `.ai/reports/EFFECT-REBUILD-001-analysis.md`（`claude/effect-rebuild-001-ohg72k` @ `1daeec3`、blob `694268b0abbca638abded9c67fbedd2a8efcc6b4`） |
| Plan Source | `.ai/design/EFFECT-REBUILD-001-design.md` / `.ai/tasks/EFFECT-REBUILD-001.md`（@ `8806b7e`） |

## Result
CHANGES_REQUIRED

## Independence
別 Agent・別セッション（separate-context subagent。Implementer の判断過程は入力にしていない）

## Checklist
| # | 項目 | 結果 | 根拠 |
| --- | --- | --- | --- |
| 1 | Specification compliance | NG | 制約 8（情報漏れ）違反: 宵待ちの村のボス（duskEcho）の近接の輪だけが `boss` 段階になり、分身の輪（`normal`）と見え方が違う（Critical-1）。敵の薙ぎ払いの三日月が細い扇の外へはみ出す（Major-1） |
| 2 | Scope compliance | OK | 変更は Files To Change の範囲のみ |
| 3 | Regression | OK（下記以外） | 判定・範囲・時間・AI の分岐・数値への書き込みなし。全フックは表示物の opacity / visible / 生成のみ |
| 4 | Build | PASS | `npm run build` ✓ built in 3.90s |
| 5 | Unit tests | PASS | `npm run test:unit` 2504 tests / pass 2503 / fail 0 / skipped 1 |
| 6 | E2E tests | 未実行（指示により Playwright は実行せず） | Implementer の Test Report では新規 9 件 PASS、全体は実行中 |
| 7 | Save/Load integrity | OK | セーブ関連の変更なし（`qualityIdx` を読むだけ） |
| 8 | Existing behavior | OK（Findings 参照） | 下の「制約ごとの確認」 |
| 9 | Code duplication | OK | 予兆の見た目は `applyTelegraphLook` 1 か所に集約 |
| 10 | Unnecessary architecture changes | OK | 表（core）と描画（render）の分離は ARCHITECTURE.md の作法どおり |

## 制約ごとの確認
1. **見た目だけ**: 07 の `placeGroundTelegraph` / `applyTelegraphLook` / 館の扇（`updateMansionMeleeTelegraph`）/ 号笛、16 の `foeShowRing`、14-ghostship の船長の予兆、10 の回避、11・13 のフックはすべて表示物（opacity・visible・プールへの追加）だけを書く。進み具合は呼び出し側の既存の値（館は `servantT / plan.telegraph`、村は `mirrorRingProgress` 等、号笛は既存の `k`）をそのまま使う。輪の半径・中心・満ちる時刻は不変。`telegraphRelease` は 0.55R→1.0R、内側の縁は 0.9R、`rimSparks` は 0.88〜0.98R で、円の予兆は判定半径を越えない。dodge は `combatVfx.dust` の 1 行のみ（dodgeT/CD/無敵は不変）。`telegraphLook` は `scale: 1` 固定
2. **新しい属性なし**: `ELEMENT_VFX` は既存 8 種のみ。`SKILL_ELEMENT` は既存スキルキーへの対応のみ
3. **Bloom なし**: ポストプロセス追加なし（加算合成のメッシュ・Points・Sprite のみ）
4. **PR #163**: `src/render/combat-vfx.js` に Light の生成なし。`spawnScorch` も光源なし。`initCombatVfx` は `prewarmLightPool()` の直後・最初の `buildWorld` の前に呼ばれ、three r154 の `renderer.compile` は `scene.traverse`（非表示物も含む）で材質を準備するので、常駐の筋・破片・粒・輪・閃光・三日月・軌跡 3 本は Warmup 対象。`InstancedMesh.instanceColor` も起動時に確保済み（プログラムのキーが戦闘中に変わらない）。リングの `blending` 切り替えはプログラムのキーに入らない
5. **性能**: 固定容量の Float32Array・InstancedMesh・Points・メッシュプール、画質で上限（`streakCap` 等）と粒数を絞る。溢れは入れ替え。更新ループに `new` なし（`telegraphLook` の戻り値を除く。Minor-2）。共有物の破棄: `disposeDetachedGeometries` は世界のルート（`currentWorldObjects`・敵の group 等）から辿れる物だけを候補にし、`combatVfx.root`・軌跡・号笛・船長の予兆・放射の矢・必殺の輪はそこに入らない。内側の縁の形は `groundTelegraphGeoCache` 経由で `sharedGeometries()` に守られる。弾の共有材質（`projectileMaterial`）は誰も書き換えていない（`p.mesh.material` は `color.getHex()` の読み取りのみ）
6. **描き分け**: 8 職の `impact.kind` は cut / heavy / quick / cleave / arcane / rune / arrow / pierce で全て別、軌跡も band・segs・echo が職ごとに違う。属性は motion（spray/rise/jag/spiral/billow/ascend/sink/splash）と ring 型で分かれる。ボスの大技は `bossUlt`
7. **テスト**: 既存テストの削除・緩和なし。`tests/unit/ghostship-runtime.test.js` は import 1 行とスタブ（`combatVfx:null, telegraphLook, telegraphClock:0`）の追加のみで assertion は不変
8. **情報漏れ**: 水鏡の影と分身は `normal` に固定されている。しかし村のボスの近接の輪が `boss` 段階になる（Critical-1）

## Findings

### Critical-1: 村の残響（duskEcho）の近接の輪が分身と見分けられる（制約 8 違反）
- 箇所: `src/legacy/parts/07-ai-combat.js:3420`（`placeVillageRing` の `tier: en.atkType === 'mirror' ? 'normal' : telegraphTierFor(en)`）
- 根拠: `updateVillageTelegraphs`（07:3428-3438）は、ボス本体の近接（`en.isBoss && en.key === 'duskEcho'`）とボスの分身（`atkType 'mirror'`）の両方を `placeVillageRing` で描く。`src/core/dusk-enemies.js:60-69` は「ボスの近接はボスの分身と同じ色 ―― 色で本体が分かってしまうと『挙動の差で見分ける』が成り立たない（差は時刻と半径に残る）」と明記している。今回の変更で本体だけが `telegraphTierFor(en)` = `'boss'` になり、
  - 内側の二重の縁が予兆の最初から出る（`innerRimOpacity` は確定前でも (0.25)×(0.6) = 0.15 > 0.01 なので `inner.visible = true`）
  - 確定の間、縁から火の粉が毎秒最大 12 粒昇る
  - 明滅の開始（commitAt 0.66）と強さ（rim 0.5）が分身（0.72 / 0.3）と違う
  - 着弾に白い波紋と立ち昇る筋が付く（release 1.35 ≥ 1.3）

  という、分身には無い目印が付く。Human の制約 8「本物が分かる予兆の段階を作らない」に当たる。Agent Decision は水鏡の影（中ボス）だけを扱っており、ボスの分身の戦いが漏れている。
- Required Change: 村のボスの近接の輪も分身と同じ段階にする。例: `tier: (en.atkType === 'mirror' || (en.isBoss && en.key === 'duskEcho')) ? 'normal' : telegraphTierFor(en)`（または `placeVillageRing` の輪は常に `'normal'`）。分身を出すボスの輪の段階が分身と同じであることを unit test（`placeVillageRing` に渡る tier、または core 側に「分身と同じ見た目にする敵か」を返す純粋関数を置いて検査）で固定する。

### Major-1: 敵の薙ぎ払いの三日月が、半角 1.15 rad 未満の扇の外へはみ出す
- 箇所: `src/render/combat-vfx.js:630`（`groundSlash` の `kx = Math.min(1, Math.sin(Math.min(h, π/2)) / Math.sin(1.15))`）。呼び出し: `src/legacy/parts/07-ai-combat.js:1360`（館の使用人・番人・執事と、`M.foeTelegraph` を持つ幽霊船・時計塔の敵 = 16-foes-sea-clock.js:92）、`src/legacy/parts/14-dungeon-ghostship.js:2276`（船長）
- 根拠: 三日月の局所角 a（|a| ≤ 1.15）の点は x 方向に kx 倍されるので、見える方位は θ = atan(kx·tan a)。kx = sin h / sin 1.15 では tanθmax = sin h / cos 1.15 ≈ 2.45·sin h となり、h < 1.15 では常に θmax > h。計算値（端の透明度 sin(πf) を考慮）:
  | 半角 h | 三日月の最大方位 | 扇の外での最大の濃さ | 該当する攻撃 |
  | --- | --- | --- | --- |
  | 0.20 | 0.45 rad | 0.50 | 錨の投擲 `throw`（reach 6.2） |
  | 0.30 | 0.63 rad | 0.50 | 長針の突き `thrust` |
  | 0.42 | 0.79 rad | 0.38 | 亡霊水夫の踏み込み `lunge` / `relunge` |
  | 0.62 | 0.96 rad | 0.38 | 溺れ水夫 `smash` |
  | 1.00 | 1.12 rad | 0.13 | 館・船長の `cutlass` |

  例えば錨の投擲は判定の横幅が 5.9 m 先で約 ±1.2 m なのに、三日月は約 ±2.6 m まで濃さ 0.5 で描かれる。横へ外して避けたプレイヤーの上を斬撃の光が通るので「見えている通りに当たる」が崩れる。コード自身のコメント（「端は半角に合わせて狭める」「扇の外へ出さない」）とも、Human の制約 1（見た目は既存の攻撃仕様に一致）とも合わない。
- Required Change: 三日月の方位が半角を越えないようにする。例: `const kx = h >= 1.15 ? 1 : Math.tan(h) / Math.tan(1.15);`（このとき tanθmax = tan h で端がちょうど扇の縁）。三日月の全頂点（`crescentGeometry` の外縁・内縁、2 本とも）の方位 ≤ halfAngle・距離 ≤ reach を、代表的な半角（0.2 / 0.42 / 1.0 / 1.75 / 3.1）で検査する unit test を追加する（render を直接 import できない場合は kx の算出を core の純粋関数に出して検査する）。

### Minor-1: 床の円の予兆ごとに複製した材質を破棄していない
- 箇所: `src/legacy/parts/07-ai-combat.js:3287, 3293`（`makeGroundTelegraph` で ring / fill / inner の 3 材質を `clone()`）
- 根拠: 以前は `groundTelegraphMatCache` の共有材質だったので破棄が不要だったが、今回から予兆 1 つにつき 3 材質を新しく作る。水門守の残響（`spawnKeeperEcho` 系、07:3525）は残響のたびに新しい予兆を作り、外す側（`removeEchoTelegraph` 07:3481・`clearKeeperEchoes`・`disposeWorld` の `meleeTelegraphMesh` の remove・分身の消滅 07:2589/2607・14-ghostship:1843）はどれも `scene.remove` だけで `dispose()` しない。同じプログラムを共有するので GPU のシェーダは増えず、three の properties は WeakMap なので実害は小さいが、プログラムの参照数が戻らず、Task の「漏れの修正」と逆向きの変更になっている。
- Required Change（推奨）: 予兆を外す経路で `ring/fill/inner` の材質を `dispose()` する小さな関数（例 `disposeGroundTelegraph(g)`）を作り、上の各 remove 箇所から呼ぶ。または残響の予兆をプールして使い回す。

### Minor-2: 予兆の更新で毎フレーム新しいオブジェクトを作る
- 箇所: `src/core/vfx-profiles.js` `telegraphLook`（戻り値の新規オブジェクト）、呼び出し `src/legacy/parts/07-ai-combat.js:3341, 5338`、`14-dungeon-ghostship.js:2207`
- 根拠: 表示中の予兆 1 つにつき毎フレーム 1 オブジェクトを確保する（制約 5「hot path で毎フレーム確保しない」）。量は小さく機能上の問題は無い。
- Required Change（推奨）: `telegraphLook(progress, tier, t, out)` のように出力先を受け取る形にし、呼び出し側で使い回す。

### Nit-1: 号笛の材質の共有は「同時に 1 体」前提
- 箇所: `src/legacy/parts/07-ai-combat.js:5291-5303`（`phaseBurstResources`）
- 根拠: 2 体のボスが同時に号笛を溜めると不透明度が互いに上書きされる（見た目のみ）。現行の配置では起きない前提がコメントに書かれているので非ブロッキング。

## Changed Files
- 新規: `src/core/vfx-profiles.js`、`src/render/combat-vfx.js`、`tests/unit/effect-rebuild.test.js`、`tests/effect-rebuild.spec.js`
- 変更: `src/core/location-atmosphere.js`、`src/render/atmosphere-fx.js`、`src/legacy/concat-plugin.js`、`src/legacy/parts/` の 02-world-atmosphere / 02-world-common / 07 / 08 / 10 / 11 / 12 / 13 / 14-dungeon-ghostship / 14-dungeon-road2 / 14-hud-boot / 16、`tests/unit/ghostship-runtime.test.js`（スタブのみ）
- `.ai/`: Task / Analysis / Design

## Out of Scope Changes
None

## Risks
1. 起動順: `combatVfx`（13）・`telegraphClock`（07）・`projMatCache`（11）は 14-hud-boot の起動（2597 行の `initThree()`）より前の part で宣言されているので TDZ は起きない。`initCombatVfx` の `typeof qualityIdx` は 14-hud-boot.js:144 の宣言の後に評価されるので問題ない（ただし `typeof` は TDZ を防がないので、起動位置を前の part へ動かす変更をする場合は注意）
2. `telegraphRelease` は進み具合 0.97 を跨いだ瞬間に出るので、満ちる直前に攻撃が中断された場合も着弾の衝撃が見える（見た目のみ）
3. 炎属性の命中ごとに既存の `spawnScorch`（材質 3 つを生成・破棄）が走る。上限 `DECAL_MAX` で頭打ち
4. 全 E2E はこのレビューでは未実行。CI / 並行実行の結果を PR で確認すること

## Required Changes
| # | ファイル / 箇所 | 問題（根拠） | 期待する状態 | 確認方法 |
| --- | --- | --- | --- | --- |
| 1 | `src/legacy/parts/07-ai-combat.js:3420` `placeVillageRing` | 村のボス（duskEcho）の近接の輪だけが `boss` 段階（内側の縁・火の粉・速い明滅・強い着弾）になり、同じ色のボスの分身（`normal`）と見分けられる（Human 制約 8、`core/dusk-enemies.js:60-69`） | 分身を出すボスの近接の輪は分身と同じ段階（`normal`）で、内側の縁・火の粉・着弾が分身と同一 | unit test で tier の一致を固定。Arena で duskEcho と分身の輪を並べて同じ見え方 |
| 2 | `src/render/combat-vfx.js:630` `groundSlash` の `kx` | 半角 < 1.15 rad の扇で三日月が扇の外へはみ出す（throw 0.2 → 0.45 rad、lunge 0.42 → 0.79 rad。Human 制約 1、同関数のコメント） | 三日月 2 本の全頂点が方位 ≤ halfAngle・距離 ≤ reach（例 `kx = h >= 1.15 ? 1 : tan(h)/tan(1.15)`） | 代表半角での頂点の方位・距離の unit test |
| 3（推奨） | `src/legacy/parts/07-ai-combat.js:3287,3293` と予兆の remove 箇所 | 予兆ごとに複製した 3 材質を破棄しない（残響のたびに増える） | 外す時に dispose、またはプール | unit / 計測で予兆の生成・破棄を繰り返して材質の数が戻る |
| 4（推奨） | `src/core/vfx-profiles.js` `telegraphLook` | 表示中の予兆ごとに毎フレーム確保 | 出力先を使い回す | コードで確認 |

---

## Round 2/3

## Review Target
| 項目 | 値 |
| --- | --- |
| Task ID | EFFECT-REBUILD-001 |
| Branch | `claude/effect-rebuild-001-ohg72k` |
| Reviewed SHA | `fc8c09d22624756313322c552359ff5c10faa082`（`git ls-remote` の branch head と一致） |
| Diff range | `d5092a5..fc8c09d`（重点: Round 1 の修正 `51a2a71`。`fc8c09d` は Task file のみ） |
| Plan Source | `.ai/design/EFFECT-REBUILD-001-design.md` / `.ai/tasks/EFFECT-REBUILD-001.md`（Implementation Result「Round 1 の修正」） |

## Result
PASS

## Independence
別 Agent・別セッション（separate-context subagent。Implementer の判断過程は入力にしていない）

## Round 1 指摘の確認
| 指摘 | 結果 | 根拠 |
| --- | --- | --- |
| Critical-1 村のボスの近接の輪の段階 | 解消 | `src/core/vfx-profiles.js` `villageRingTier(ringKind, en)` は `'mirror'` / `'bossMelee'` で常に `'normal'`。`07-ai-combat.js:3427-3451` の `updateVillageTelegraphs` は 3 種の輪すべてに種類を渡し、`placeVillageRing` は `villageRingTier` だけで段階を決める。分身（`atkType 'mirror'`、`isBoss` の有無に関係なく `'mirror'` 経路）と本体の近接（`'bossMelee'`）は同じ `normal` になり、内側の縁・縁の火花・確定の明滅・着弾（`telegraphRelease` に渡る tier も `u.tier`）が一致する。泡沫は `telegraphTierFor` のまま（従来通り）。命中の見た目（`resolveImpact`）は `isBoss` を読まないので、殴った時の見た目でも本体は分からない。unit test で tier の一致と呼び出し形を固定 |
| Major-1 扇の斬撃の三日月のはみ出し | 解消 | `slashSpanScale(h) = h >= 1.15 ? 1 : tan h / tan 1.15`。`combat-vfx.js` の更新は x の倍率を `size·kx·(0.35..1)`、床の斬撃（drift 0）は z を `size` のままにするので、頂点の方位 = atan(sx·sin a / (sz·cos a)) ≤ atan(kx·tan a) ≤ h、距離 ≤ size = 0.95R ≤ R。`crescentGeometry` の弧は `CRESCENT_HALF_ARC * 2`（従来の 2.3 と同値）で式と一致。unit test は 7 つの半角で実際の `createCombatVfx` の三日月の全頂点を world 座標で検査 |
| Minor-1 複製した材質の未破棄 | 解消 | `removeTelegraphMesh` は `userData.groundTelegraph`（`makeGroundTelegraph` だけが立てる印）の時だけ ring/fill/inner の材質を破棄する。3 つとも `clone()` した予兆ごとの材質で、`groundTelegraphMatCache` の共有材質・共有の形（`groundTelegraphGeos`）は破棄しない。洋館の扇（印なし）は従来通り外すだけ。`matsDisposed` で二重破棄を防ぐ。`scene.remove(…meleeTelegraphMesh)` は 02:389・07:818・07:2589・07:2607・14-ghostship:1843 の全 5 か所が置き換え済み（grep で残りなし）、残響は `removeEchoTelegraph`（07:3495）経由で `clearKeeperEchoes`・期限切れ（07:3592）とも解放。外した後に同じ予兆を再利用する経路は無い（敵は配列から外れる / `dead`、残響は `telegraph = null`） |
| Minor-2 `telegraphLook` の毎フレーム確保 | 解消 | `out` 引数を追加し、呼び出し 3 か所（07:3353・07:5351・14-ghostship:2207）は共有の `_telegraphLookOut` を渡す。値はその場で読み切るので共有による上書きの問題なし。`out` 省略時の戻り値は従来と同値（unit で確認） |
| Nit-1 号笛の材質の共有 | 受け入れ（変更なし） | 非ブロッキング |

## Checklist
| # | 項目 | 結果 | 根拠 |
| --- | --- | --- | --- |
| 1 | Specification compliance | OK | 上表。予兆の半径・中心・満ちる時刻は呼び出し側の値のまま |
| 2 | Scope compliance | OK | `51a2a71` の変更は Round 1 の指摘箇所と、その unit test・スタブのみ |
| 3 | Regression | OK | `d5092a5..HEAD` の src の削除行に射程・時間・判定・ダメージ・AI・移動の数値の変更なし（飛翔体の物体は表示用の `vfxTrail`/`vfxColor` を足しただけ。射程・速度・寿命は不変） |
| 4 | Build | PASS | `npm run build` ✓ built in 4.47s |
| 5 | Unit tests | PASS | `npm run test:unit` 2507 tests / pass 2506 / fail 0 / skipped 1 |
| 6 | Protocol test | PASS | `node --test tests/unit/ai-protocol.test.js` 16 / 16 |
| 7 | E2E tests | 未実行（指示により Playwright は実行せず） | Implementer の Test Report（対象 21 / 21）。全体は PR の CI で確認 |
| 8 | Lights / Warmup（PR #163） | OK | diff の追加行に Light の生成なし（既存の `giveLight` の返却経路に dispose を足しただけ）。常駐プールは Warmup 前に生成のまま。今回の修正で新しい材質・プログラムは増えない |
| 9 | Bloom / postprocess | OK | 追加なし |
| 10 | Tests not loosened | OK | `tests/` の diff は追加のみ（新規 2 ファイル、`ghostship-runtime.test.js` は import 1 行とスタブ `_telegraphLookOut:{}`・`removeTelegraphMesh(){}` の追加。assertion 不変） |

## Findings

### Nit-1: import 行の空白
- 箇所: `src/render/combat-vfx.js:21`（`TELEGRAPH_TIERS , slashSpanScale`）
- 根拠: カンマ前の余分な空白。動作に影響なし
- Required Change: 任意（次に触る時に整える）

### Nit-2: 半角の下限の不一致
- 箇所: `src/core/vfx-profiles.js` `slashSpanScale`（下限 0.02）と `src/render/combat-vfx.js` `groundSlash`（下限 0.1）
- 根拠: `groundSlash` 側で先に 0.1 に丸めるため実害なし。単独で呼ぶ場合の値だけが違う
- Required Change: 任意

## Out of Scope Changes
None

## Risks
1. 全 E2E はこのレビューでは未実行。PR の CI（test.yml shard）の結果を確認すること
2. 通常の撃破（分身・幽霊船の消滅以外）では、敵の床の予兆は従来通り世界の破棄まで scene に残る（今回の変更前からの挙動。非表示なので見た目の問題なし）

## Required Changes
None

## Verdict
PASS
