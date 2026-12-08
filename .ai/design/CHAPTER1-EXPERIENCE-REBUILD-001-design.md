# CHAPTER1-EXPERIENCE-REBUILD-001 — 設計（Planner）

決定の記録: `.ai/decisions/DEC-052-chapter1-camera-modes.md`。調査: `.ai/reports/CHAPTER1-EXPERIENCE-REBUILD-001-analysis.md`

## 1. 3モードカメラ（`src/core/explore-camera.js`、純関数）

| モード | 距離 | 高さ | 注視点 | 使う所 |
| --- | --- | --- | --- | --- |
| 探索（follow） | 5.4 | 2.7（俯角 約 15°） | 胸 1.3 | 第一章の場所の探索 |
| 戦闘（combat） | 6.0（＋敵との距離 0〜1.2） | 8.0 | 0.75 | 戦闘の構え（`combatStanceT`）の間。既存のまま |
| 特殊俯瞰（overview） | 4.6 | 13.0（俯角 約 70°） | 0.6 | `OVERVIEW_ZONES` の区画だけ |
| 従来の見下ろし | 7.0 | 8.6 | 0.75 | 酒場・訓練場・時計塔・第一章の外、設定「見下ろし」 |

- 混ぜ方: `cameraRigAt(followW, overviewW, combatBlend, distBonus, userHeight, out)`。見下ろし → 追従（followW）→ 俯瞰（overviewW）→ 戦闘（combatBlend）の順に重ねる。戦闘に入りきれば、他の重みに関係なく既存の戦闘カメラと同じ値
- 重み: `stepWeight`（一定の速さ、俯瞰へ 0.9 秒・戻り 1.1 秒）→ `easeWeight`（smoothstep）。1 フレームの高さの変化は最大でも 0.35m 未満（unit で確かめる）
- ユーザーのカメラ高さ設定（±3m）は追従では 1/4
- 壁: `cameraRayFraction`（線分と箱、半径 0.35、注視点を含む箱・高さの帯の外・`noCamera`・幅 1m 以下の柱は無視）→ `collidedDistance`（最短 0.8）→ `stepCollideDistance`（詰めるのは速く 18/秒、戻すのはゆっくり 3/秒）→ `collideRise`（詰めたぶん最大 +2.2m 上げる）。壁で詰めるのは追従の重みだけ（俯瞰・戦闘・見下ろしは壁の上から見る）
- 地面: `liftAboveGround`（地面＋0.8m より下へ行かない。道は `road2GroundAt`、積み重ねの床は `groundYAt`）
- 割り当てなし（`_camRig` を使い回す。毎フレームの新しい物を作らない）

## 2. 組み込み（`13-update-loop.js`）
- `updateBattleCamera` の中で `updateCameraMode(dt)` → `applyCameraProfile(dt)`。`state.camDist / camHeight` の書き手は従来どおり `applyCameraProfile` だけ
- 注視点の高さは `camLookY`（見下ろし・戦闘は従来の 0.75）
- 優先順位は従来どおり: 会話のボスの寄り → 場面カメラ（幽霊船 / 共通）→ ボスのロックオン → 通常。どの経路も `getCamOffset()` を通るので、モードの距離・高さが全経路に効く
- `liftCameraAboveGround` は `clampTowerCamera(...)` の後（時計塔の外壁の内側の決まりは変えない）
- 幽霊船の船尾向きの固定は `!cameraWantsFollow()` の時だけ

## 3. 場所ごとの方針（`WORLD_CAMERA_POLICY` / `OVERVIEW_ZONES`）
| 場所 | 探索 | 特殊俯瞰の区画（理由） |
| --- | --- | --- |
| 森の洋館 | 追従（森・館の中） | 墓所の分かれ道・窪地の分かれ道（分岐）、岩棚（高低差） |
| 宵待ちの村 | 追従 | 中央広場（四方の口と閉じた表通り＝回り道）、水門（仕掛け） |
| 幽霊船 | 追従（固定しない） | 食堂（皿を数える） |
| 道 | 追従（地面に潜らない） | なし（見晴らしの場面カメラは既存） |
| 時計塔 | 見下ろし | ―（塔全体が高低差と仕掛け、上の階を描かない作り） |
| 酒場・訓練場・闘技場・水路・神殿・温室 | 見下ろし | ― |

区画は出来事の輪（館の初見・待ち伏せ・前庭・入口）に掛からないことを unit で確かめる。

## 4. 森の洋館（モデル地区）の流れ
出撃地点（追従）→ 荷車（追従。荷車は低いので詰めない）→ 墓所の分かれ道（特殊俯瞰で本道と脇道を読む）→ 森の奥（追従、霧と暗さが画面の奥に見える）→ 窪地の分かれ道（特殊俯瞰）→ 曲がり角で館の塔の初見（場面カメラ、低い寄りで塔を見上げる）→ 人影 → 戦闘①（既存の戦闘カメラ、敵を倒して構えが解けると追従へ）→ 前庭（追従、館の正面を見上げる）→ 玄関から館の中（追従、部屋の壁際では頭越し）

## 5. 出来事・酒場
- 場面カメラ（館の塔の初見・時計塔の見上げ・幽霊船の小舟から船腹・ボスの寄り・道の見晴らし・出会い）は既存の物を使う。追従の低い位置から入り、終われば滑らかに追従へ戻る（`lerp`）。新しいモーションは足さない
- 酒場・交代・支援 AI・テストモードは変えない（`chapter1-progression.spec.js` ほか回帰で確かめる）

## 6. 性能
- カメラは光源・材質・形を作らない（点光源の数・Shader Warmup に触れない）
- 追従は遠くまで見えるぶん描く回数が増える（森で +18〜38%。ENVIRONMENT-FIX-001 の前の 356 より少ない）。区画ごとの InstancedMesh と霧で抑える
- 壁との当たりは `walls`（森で 615 箱）を毎フレーム 1 本の線分で走る（割り当てなし）

## 7. テスト
- `tests/unit/explore-camera.test.js`（12）: 画・戦闘の不変・連続性・方針・区画・壁・地面・組み込み・設定・操作を変えない
- `tests/chapter1-camera.spec.js`（3）: 森の追従 → 俯瞰 → 追従 → 戦闘 → 追従（跳ばない）、館の壁の内側、設定と酒場
- `tests/unit/ghostship-story.test.js`: 船尾向きの固定の条件を DEC-052 に合わせて更新（主張は残す）
