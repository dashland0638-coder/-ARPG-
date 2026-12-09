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
