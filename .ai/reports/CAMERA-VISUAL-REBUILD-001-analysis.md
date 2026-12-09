# CAMERA-VISUAL-REBUILD-001 — Analysis(Analyzer)

Base: main 7e5a5b3(PR #169 merged)。撮影は 844×390・画質「軽」(`tools/visual-capture/ch1-camera-shots.mjs`)。

## 1. カメラの現状(Rule 0: 既存を先に確認)

| 項目 | 現状 | 根拠 |
| --- | --- | --- |
| モード | 探索の追従(follow)・既存の俯瞰戦闘(combat)・特殊俯瞰(overview)の 3 つを重み 2 本 + `combatCamBlend` で混ぜる。世界ごとの方針は `WORLD_CAMERA_POLICY`(洋館・村・幽霊船 = follow、道・時計塔・酒場 = classic) | `src/core/explore-camera.js`、`13-update-loop.js` `updateCameraMode` / `applyCameraProfile`、DEC-052 |
| 衝突 | 注視点 → カメラの水平の線分と `walls`(軸平行の箱)を半径 0.35 で判定し、当たれば手前まで詰めて最大 +2.2m 上げる(最短 0.8m)。細い柱(1m 以下)・`noCamera` は無視 | `cameraRayFraction` / `collidedDistance` / `collideRise` |
| 透過 | 無し(`see-through` `transparent` `opacity` を 13・02・03 で検索: カメラの遮蔽による透過は存在しない。洋館の外殻と屋根は屋内に入ると丸ごと非表示 `updateMansionRoof`) | 検索語 `opacity`, `transparent`, `occlu`, `seeThrough` / 対象 `src/legacy/parts/*.js`, `src/render/*.js` |
| 自動の見下ろし | 特殊俯瞰の 6 区画だけ(固定の矩形)。狭さによる切り替えは無い | `OVERVIEW_ZONES` |
| 横の回り込み | 無し。向き(camYaw)の自動回転は `updateInput()` が移動方向へ寄せるだけ | 13 `updateInput` |

**壁際の問題の再現**(撮影 before/):
- 玄関ホールの東の壁際で壁を背にする → 距離 0.8m・高さ 4.6m。頭の真上からの画で、周りが見えない(依頼の現象そのもの)
- 一階廊下を横切る向き → 距離 2.3m・高さ 4.0m。食堂の角 → 1.1m・4.5m

## 2. 建築(森の洋館)の現状

- 壁は `addWallBox`(02-world-common.js)の一枚の箱: **高さ 2.3m・厚み 0.7m**。キャラの身長(約 1.7m)の 1.35 倍で、背面カメラ(高さ 2.7m)からは壁の上端が目線より下に見え、その上は星の出た黒い空(DEC-052 7 で許容していた)
- 壁紙は箱 1 つに 1 枚の UV。34m の壁でも 1 枚を引き伸ばしていた(模様の密度が壁ごとに違う)
- 天井・梁・巾木・付け柱・扉枠・まぐさ: 無し。玄関の外の柱と楣だけ
- 部屋は `MANSION_ROOMS` の 1 枚の表から床・壁・ミニマップを生成。区画ごとの静的バッチ(`roomCellBatch`)と、今いる部屋を中心に描く区画(`initRoomCells`)
- 寸法: 部屋 13〜44m 角、廊下の幅 6〜8m(背面カメラの通路として十分)。狭いのは家具の間と角

## 3. キャラクター(8 職)

- `buildPlayerParts`(06-player-enemy.js)。体格は系列ごとの BUILD(5 頭身: DEC-040)、配色は `player-palette.js`(T-5)、素材の差し込みは `character-shading.js`(VR-1)、断面は `body-shape-vr2.js`(VR-2)。上位職(戦騎士・バーサーカー・魔導士・鷹の目)は `applyJobPromotionVisual` の差分方式
- 背面に既にある物: 剣士の背中に下ろしたフード、盗賊のフード、弓師の矢筒、魔法使いの帽子とローブ、戦騎士の 2 枚のマント、鷹の目の背中のフード
- 詳細な評価は撮影(`tools/visual-capture/capture.mjs` の back / q45)で行う → 結果は Implementation Result に記す

## 4. 性能の測り方

- 描く回数・三角形・ヒープ・形の数: `ch1-camera-shots.mjs` の `PERF=1`(120 フレーム)、戦闘の場面は `perf-ch1.mjs`
- シェーダの事前作成: 世界を作った直後に `renderer.compile(scene, camera)`(05b-render-warmup.js)が隠れた部屋の材質まで作る → 透過の差し込みも同じ時に作られる

## 5. 既存テスト

- `tests/chapter1-camera.spec.js`(3 モード・壁際・見下ろし設定・酒場)、`tests/unit/explore-camera.test.js`、`tests/unit/room-cells-camera.test.js`、洋館の各 E2E(mansion-*.spec.js)、キャラの予算・配色・衣装(character-*.spec.js)

## 6. 結論(Planner への入力)

- カメラは既存の `explore-camera.js` の中に、回り込み・透過・狭さの判定を足す(新しいカメラ系は作らない)
- 壁を高く・厚く見せると、背面カメラの前に壁が来る頻度が上がる → **透過と天井の留めを建築と同時に入れる**(依存)
- 当たり判定の帯は変えず、見た目の部品だけを足す(移動・シナリオに影響しない)
