# CAMERA-VISUAL-REBUILD-001 — Review

## Round 1(独立 Reviewer、afacb92): CHANGES REQUESTED

- Build OK / Unit 2606 pass・0 fail・1 skip(既存)/ E2E は Reviewer では未実行(実装側で実行)
- Scope: battle-camera.js・移動・当たり判定の帯(0.7m)・戦闘・宝箱・シナリオ・セーブに差分なし
- chapter1-camera.spec.js 手順 4 の変更: DEC-054 の Supersedes に記録された正当な仕様変更(「壁に埋まらない」は inWall で残し、寄りすぎないことを足した)

### Major
1. 透かせる屋内で、透過しない当たり判定の箱(書棚・柱・家具)の前でも 4.5m より寄らず、カメラが書棚の向こうへ下がってキャラが隠れる(回帰)。→ 洋館の壁と扉の箱だけ `see` とし、透過しない箱は従来どおり詰める
2. 隣り合う部屋の境の壁が二重に建ち、高さの違う部品が同じ面で重なる(Z ファイティング・回り縁の帯)。15 組の境の壁で 295 組 → 境の壁は 1 回だけ、高い方の高さで建て、低い部屋の側に片側の回り縁

### Minor
1. 回り込みの途中、距離は目標の角度、置く方向は今の角度(村・幽霊船で壁に入りうる)
2. 同じ世界の中のテレポートで camSwing が残る
3. stNear が 0 と正の値の間で一瞬で切り替わる
4. 幽霊船の低い手すりを幅の判定で壁として数える
5. manorArchMats が入るたびに材質を作り直す
6. 性能の数値が記録に無い
7. docs/DUNGEON_RENDERING.md の衝突の記述が古い
8. Task の Branch / Status が古い
9. 背中の帯の測る対象に矢筒・後ろ髪・頭が入る

### Nit
- chooseSwing が角度 0 を二度計算 / 撮影の道具の既定の出力先がセッション固有 / 見下ろし設定でも洋館の中は円錐の透過が効く(DEC-054 に明記)

## Round 2(独立 Reviewer、5179049): CHANGES REQUIRED

- Build OK(`npx vite build`)/ Unit `tests/unit/camera-visual-rebuild.test.js` 24 pass・0 fail / E2E は Reviewer では未実行(別の実行中のため)
- 連結スコープ: 新しい識別子(`manorLayout` / `manorLayoutFor` / `manorSharedMats` / `camSeeNear` / `camSwingAt` / `isSeeWall` / `isSolidWall` / `manorLayoutPieces`)は重複・未定義なし。`hairMat` / `hatMat` / `skinMat` は `buildPlayerParts` のスコープ内。`manorRoomPieces` は concat-plugin の import から外れ、unit テストだけが使う
- 透過・`see` は洋館の屋内(`cameraIndoorCeiling() !== null`)だけ。戦闘・見下ろし・俯瞰の重み(cw)と battle-camera.js は不変。洋館の外の追従は回り込み 0 なら main と同じ距離
- 境の壁の持ち主は同じ建て方の組(一階前半 / 二階 / 一階奥 / 地下 / 異常空間 / 最奥)の中だけで決まり、組をまたぐ共有線は無い(異常空間を畳んでも他の部屋の壁は消えない)。区画の表示は箱の矩形で決まる(`rcKeyRect`)ので、境の壁は両方の部屋の区画に入る(持ち主の区画が隠れても消えない)

### Round 1 の確認

| 項目 | 結果 | 確認 |
|---|---|---|
| Major-1 透かせない箱では寄る | 解消 | `buildMansionWalls` の帯と扉の `entry` に `see:true`。13-update-loop.js で `fSee`(see の箱だけ)に 4.5m の下限、`fSolid`(see 以外)は従来どおり `collidedDistance` で上限、`clearOfWalls` は `solidCap` より先へ抜けない。詰めた時の持ち上げも従来値 |
| Major-2 境の壁は 1 回 | 解消(壁の面について) | 独立に数え直した: 壁に平行な面で同じ平面・同じ向きに重なる部品は 0 組(部屋ごとの組み立てでは 760 組)。全ての当たり判定の帯の上に壁紙の部品がある(欠け 0) |
| Minor-1 | 解消 | 目標の角度と今の角度の両方で測り短い方 |
| Minor-2 | 解消 | 3m を超える移動で回り込みを 0 |
| Minor-3 | 解消 | `camSeeNear` を 0.15 秒で追従 |
| Minor-4 | **新しい回帰あり** | 下の Required 1 |
| Minor-5 | 解消 | 石・木・縁・天井を 1 組だけ |
| Minor-6 | 未解消 | 性能の数値(描く回数・三角形)がまだ記録に無い |
| Minor-7 | 解消 | docs/DUNGEON_RENDERING.md に `see` の規則 |
| Minor-8 | 一部 | Branch は更新。Status は `IMPLEMENTING` のまま |
| Minor-9 | 解消 | 頭・髪・帽子・肌の材質と `userData.backSkip`(矢筒・矢)を除く |
| Nit | 解消 | 角度 0 の二度計算・撮影の出力先 |

### Required Changes

| # | 場所 | 内容 |
|---|---|---|
| 1 (Major) | src/legacy/parts/02-world-common.js:788(`addLowRailBox`)/ src/core/explore-camera.js:283 | `low` は既に「弾が通る」(13-update-loop.js:2312)・「敵の視線が通る」(02-world-common.js:1771 `hasLineOfSight`)の意味を持つ。低い手すりに `low:true` を付けたため、幽霊船(14-dungeon-ghostship.js 6 箇所)・船と水路(04 5 箇所)・宵待ちの村(2 箇所)で、弾が手すりを抜け、敵が手すり越しに気づくようになった(依頼の「戦闘・当たり判定を変えない」に反する)。カメラの幅の判定だけに効く別の印(例 `rail:true`)にし、`notLow` はそれを見る。unit で「`addLowRailBox` の箱に `low` が付かない」ことも確かめる |
| 2 (Major) | src/core/manor-architecture.js:66-80(`manorWallPieces`)/ tests/unit/camera-visual-rebuild.test.js:287 | 開口の脇(側柱の面)で部品の端の面が同じ平面・同じ向きで重なる: 端の付け柱(石)の面と壁紙・腰板・笠木の端の面、台座と基礎の端の面。洋館の開口の脇 46 箇所すべて(扉を抜けるたびに背面カメラから斜めに見える面で z-fighting)。DEC-054 11b の「同じ面・同じ向きで重なる部品は 0 組」は端の面では成り立っていない。端の付け柱・台座がある帯の端では、内側の部品(plinth / wainscot / body / rail)を数 mm 内側で止める等で重ならないようにする。unit の `faces()` は `p.sz > p.sx` で向きを決めるため、付け柱・台座(厚み > 幅)では壁の面ではなく端の面を見ている。向きは部品の厚み(`MANOR_WALL_T + 2*MANOR_OUT[kind]`)で決め、壁の面と端の面の両方で 0 組を確かめる |

### Minor(任意)
1. Major-1 の unit は式の組み合わせと正規表現の一致だけで、ループの分岐そのもの(透かせる屋内で書棚の前に寄る)は通していない。E2E か、距離を返す純関数に出して確かめるとよい
2. 隣の部屋の共有壁の向こう側に家具(see の無い箱)があると、`solidCap` でその手前まで寄り、4.5m の下限が効かない(家具がキャラを隠すので妥当な挙動。DEC-054 に一行あると分かりやすい)
3. `applyCameraProfile` の `ray` は毎フレーム closure を作る(割り当てなしの方針なら関数を外へ)
4. 盗賊の頭巾は `hatMat`(rogueHoodMat)なので、背中に掛かる頭巾の面も帯の対象から外れる(帯は下の面に沿い、頭巾の下に隠れる側なので見た目の破綻は無い)
5. Minor-6(性能の数値)・Minor-8(Status)は Round 1 から残っている

## Round 3(独立 Reviewer、deb9076): PASS

- Build OK(`npx vite build`)/ Unit `tests/unit/camera-visual-rebuild.test.js` 25 pass・0 fail / E2E は Reviewer では未実行(指示どおり)
- 連結スコープ: 新しい識別子は `camRay`(13-update-loop.js の 1 箇所だけ。他の parts と重複なし)と `MANOR_END_INSET`(core の中だけ)。`isSolidWall` / `isSeeWall` / `chooseSwing` は concat-plugin.js:254-255 で import 済み
- 洋館の外: `chooseSwing` の `accept` は `see`(洋館の屋内)の時だけ渡す。屋外・他の世界の回り込みと距離は Round 2 と同じ。戦闘・見下ろし・俯瞰(cw)と battle-camera.js は不変

### Round 2 の Required の確認

| 項目 | 結果 | 確認 |
|---|---|---|
| R2-1 低い手すりに `low` を付けない | 解消 | `addLowRailBox` は `rail:true` だけを積む(main は印なし)。`low` を読むのは弾(13-update-loop.js)と `hasLineOfSight`(02:1772)だけで、`rail` を読むのは `lateralClearance` の `notLow` だけ。幽霊船・水路・村の手すりの弾・敵の視線は main と同じに戻った。unit で `low:true` が無いことを確かめる |
| R2-2 戸口の端の面の重なり | 解消 | 帯の部品(基礎・腰板・壁紙)は端から 4mm、笠木は 8mm、片側の回り縁は 4mm 内側で止まり、端の付け柱・台座の中に隠れる。独立に数え直した(全 2966 部品、縦の 4 面、1e-6 の重なりで): 同じ平面・同じ向きで重なる縦の面は 0 組。unit の `faces()` も 4 面すべてを見るようになり、閾値も 0.01 → 0.001 と厳しくなった。4mm の奥行き差は付け柱の端の面に隠れる側なので深度の精度で問題にならない |

### deb9076 の他の変更

- 屋内の回り込みを透かせない箱だけで選ぶ: 透かせる壁はどの角度でも当たるので比べないのは妥当(壁だけなら回さない、隣の部屋の家具が背後の線に掛かる時は回って避ける)。距離は従来どおり fSee / fSolid の両方で決まり、回った後も `solidCap` と `clearOfWalls` が効く。DEC-054 6c に記録
- 手前を抜く距離(stNear)を天井より上で即 0: 天井より上では `near` は元から 0。追従の残りを断面として残さないだけで、背面カメラ(天井の下に留める)の挙動は変わらない
- `camRay`: 毎フレームの closure をやめた(R2 Minor-3 解消)。式は同じ
- E2E の待ち `Math.abs(c.swing - c.st) < 0.01`: **正当な状態の待ち**と判断。今回の変更で、その場所(隣の部屋に家具)では回り込みが起き、距離は目標の角度と今の角度の短い方で測るため、回っている途中は一時的に短い。待つのは回り込みの収束(SWING_RATE で 1〜2 秒、遅い自動ブラウザではそれ以上)で、判定の値(`dist > 4.4`)・その後の 1.5 秒の待ちは同じ。回り込みが揺れ続ければ 60 秒で失敗する(緩めて通す形ではない)。`cam()` に足した `st` / `cd` は読むだけ

### 回帰の確認

- 弾・敵の視線(`low`)・当たり判定の帯(0.7m)・移動は main と同じ
- 縦の面の重なりは 0。横の面(上下)には、基礎・台座の床の面、壁紙と付け柱の上の面(回り縁の下)、直交する壁の角の基礎の上の面などで同じ平面の重なりが残るが、床・回り縁・腰板に隠れるか、同じ材質の角の数 cm の帯で、見える z-fighting にはならない(Nit。直すなら角で片方を止める)

### 残りの Minor(文書だけ。PR の前に記録すればよい)

| # | 内容 |
|---|---|
| Minor-6 | 性能の数値(描く回数・三角形・形の数。洋館の屋内と戦闘の場面)が analysis / Task にまだ無い。測り方(analysis §4)はあるので、測った値を記録する |
| Minor-8 | Task の Status が `IMPLEMENTING` のまま。Review PASS に合わせて更新する |

### Required Changes

なし
