# ROAD-ENEMY-DESIGN-001 — Analyzer: 敵・ボスの棚卸し

調べた範囲（検索語）: `buildEnemy(` `buildBoss(` `dressEnemy` `theme:` `ROAD2_FOES` `ROAD2_BIGHORN` `ROAD2_GUARDIAN_FOE` `road2DressFoe` `bossKind` `cfg.kind` `buildMimicVisual` `summon` `clone` `afterimage`、
`src/legacy/parts/06-player-enemy.js`・`07-ai-combat.js`・`08-loot-equipment.js`・`14-dungeon-*.js`・`16-foes-sea-clock.js`・`src/core/mansion-enemies.js`、`docs/ENEMIES.md`、
`.ai/tasks/ENEMY-VISUAL-001/002/UNIFY-001`、撮影（`tools/visual-capture/enemies.mjs`・`locations.mjs`・新規 `foe-studio.mjs`）。

## 1. 棚卸し（形の作られ方）

| 場所 | 敵 | 作り（テーマ） | 変更前の形 | 判断 |
| --- | --- | --- | --- | --- |
| 第一章・道（road2） | 道喰らい・原野の獣・岩牙・大獣・射撃の獣・唾吐き・訓練場の既定 | `beast`（既定） | 丸い胴＋棒の脚＋大きな角。シルエットが同じ | **作り直す**（優先: 見える・共有・単純な形） |
| 第一章・道 | 水辺の魔物・這うもの・淵の大鰻 | `eel` | 細い同じ骨組み | **作り直す** |
| 第一章・道 | 遺構の番人・苔むした石・古き守り手（中ボス） | `stone` | 箱の胴＋角 | **作り直す** |
| 第一章・道（最終戦） | 高原の大角 | `beast`×2.1 ＋ `road2DressBigHorn` | 獣の拡大 | **作り直す**（ボスの差） |
| 章外・神殿 | 石兵（突進・跳躍・強・守り・射撃） | `stone` | 同上 | **作り直す** |
| 章外・神殿 | 巨像（ボス） | `buildBoss` templeGuardian | 箱の人型 | **作り直す** |
| 章外・水路 | 電気鰻（突進・射撃・距離取り・守り） | `eel` | 同上 | **作り直す** |
| 章外・温室 | 植物（突進・射撃・砲台・中ボス） | `plant` | 丸い胴＋葉 | **作り直す** |
| 章外・水路 / 温室 / 塔 | 大亀・花のボス・塔の番人 | `buildBoss` 各型 | 個別に作られている | 今回は評価のみ（残件） |
| 第一章・館 | 召使い・メイド・猟犬・番人・執事・館の主 | `mansion-enemies.js` | 個別に造形済み | 評価のみ（指紋テストで固定） |
| 第一章・村（黄昏） | 村の怪異 | `village` | 個別に造形済み（DUSK 系 WI） | 評価のみ |
| 第一章・幽霊船 / 時計塔 | 船員・時計の敵・ボス | `shipCrew` / `foe`（16） | ENEMY-VISUAL-001/002 で造形済み | 評価のみ（指紋テストで固定） |
| 共通 | 宝箱の擬態（mimic） | `buildEnemy` ＋ `buildMimicVisual` | 胴を外して宝箱へ | 作り直した部品が残らないよう隠す処理を足す |
| 共通 | 召喚・分身・残像 | 各ボスの技 | 既存の敵を複製・半透明 | 形の作り直しは複製元に従う。寿命の処理は変えない |
| 除外 | Shadow Traveler | — | — | Human の指示で対象外 |

## 2. 制約の確認

- 当たり: `buildEnemy` の `hitRadius = M.hitRadius ?? measureHitRadius(body)`。作り直しは `M.hitRadius` に旧い胴の値を渡す（`FD_LEGACY_HIT`）→ 変わらない（`foe-studio.mjs` の計測で全種一致）
- AI・攻撃・予兆・数値・配置: 作り直しは `dressEnemy` の着せ替えと `updateMobAnim` の見た目の更新だけ。表の数値・`chargeTelegraphOverride` 等に触れない（unit で見張る）
- 部品の参照: AI が触るのは `M.legs`（歩行）・`M.eyes`・`M.guardVisual / guardMat`・`body`（被弾の白・潰れ）・巨像の `parts`。作り直しでも同じ名前で渡す
- 擬態: `buildMimicVisual` は `en.body` だけ外す → 作り直した首・脚・尾が残る。隠す処理が必要（見た目の不具合の修正であり、仕様の変更ではない）

## 3. Escalation Check

E-1〜E-9 に当たる事項は無い（見た目の作り直しだけ。役割・戦闘性能・数値・シナリオ・セーブに触れない。依存の追加なし）。
第一章の個別造形済みの敵の作り直し、残りのボス 3 体の作り直しは今回の範囲外として残件に記録する。
