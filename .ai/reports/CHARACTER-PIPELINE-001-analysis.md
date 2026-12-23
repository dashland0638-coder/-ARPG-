# CHARACTER-PIPELINE-001 — Phase 0 既存環境の調査

Source: branch `claude/character-pipeline-blender-threejs-19to9x` @ `7e5a5b3`(main の MUSIC-AUDIO-REBUILD-001 #169 の上)。
作業開始時の Git: 作業ツリーはクリーン、未コミットの変更なし。同じファイルを触る未完了の PR は無し(このブランチは新規)。

## 1. 描画・ライブラリ

| 項目 | 調査結果 |
| --- | --- |
| Three.js | `three@0.154.0`(Vite 5 で束ねる)。`three/examples/jsm` の GLTFLoader・SkeletonUtils が使える(未使用だった) |
| ゲームの本体 | `src/legacy/parts/*.js` を `src/legacy/concat-plugin.js` が 1 つの共有スコープへ連結(HEADER で ES モジュールを import)。`src/core` は純粋関数、`src/render` は three だけに依存 |
| GLB / 外部モデル | ゲームに 3D モデルの資産は無かった(すべてコードで組む)。`public/` は音声・画像だけ |

## 2. キャラクターの生成・破棄・切替

- `buildPlayer(classDef, gender)`(`06-player-enemy.js`)が 1 体を組み立て、`scene.add(group)` して返す。部位は約 160 個のメッシュ(剣士: 本体 73 以下・全体 197 以下・Material 20 以下が `tests/character-visual-budget.spec.js` の予算)。
- 呼ばれる所: 新規・続きから(`14-hud-boot.js`)、支援の姿(`08-loot-equipment.js` `buildGuestFigure`、共有変数を退避して組み立て、葉のメッシュを溶接)、顔確認モード(`18-face-preview.js`、別のシーンへ移す)。
- 破棄: `disposePlayerPartTree(root, P)`(役割別 Material は残す)。武器の持ち替えは `swapPlayerWeaponVisual()`(P.weapon だけ作り直す)、上位職の転身は `applyJobPromotionVisual()`(装飾を足す・色を替える)。

## 3. 骨格・モーション

- **THREE.Skeleton は使っていない**。ピボットの Group の階層: `group → legL/legR(股) → kneeL/R → ankleL/R`、`group → waist → armL/R(肩) → elbowL/R → handL/R(メッシュ)`、`waist → headLookPivot → eyePivot`。参照は `playerMixerParts`。
- モーションは毎フレームの手続き: `applyPose()`(`05-rendering-rig.js`、CLIPS のキーフレーム表を補間して各ピボットの回転を書く)、歩行の層・足首の IK(`updateFootPose`)・視線(`headLookPivot`)・握り(`updateGrip`)。AnimationMixer / AnimationClip は無い。
- 判定・移動速度・攻撃のタイミングは姿勢のコードと別(`11-combat-actions.js`、`core/*`)。見た目のピボットは判定に使われない。
- 剣士の休めのピボット(root 基準、実測): 股 (±0.11, 1.1572)、膝 0.5823、足首 0.08、腰 1.3272、肩 (±0.30, 1.9255)、肘 1.5078、手 1.1022、頭・目 (0, 2.286)。背丈 2.54 / 頭の半径 0.254 = 5 頭身。式は `hipJointY = hipY + 0.03 − hipJointDrop`、`ANKLE_PIVOT_Y = 0.08`、`HAND_Y = −(foreLen + 0.02)`、肩 = `hipY + height × 0.90`。

## 4. 武器

- `buildWeaponMesh(weaponKey, …)` が Group を返す(ローカル +Y が刃、握りが原点)。`P.weapon` は `waist` の子で、`updateGrip()` が毎フレーム手の位置へ置く(収納のソケットもここ)。剣士の主武器は `greatsword`(刃 0.15 × 1.15、鍔 y 0.12、柄頭 −0.22)。

## 5. 座標・スケール・原点

- キャラクターは +Z が前、+X が右、原点 = 足元(プレイヤーの Group)。1 単位 = 1 m 相当(背丈 2.54)。Blender への写し: three (x, y, z) = Blender (x, −z, y)。

## 6. マテリアル・ライティング・影

- `MeshStandardMaterial` + `character-shading.js`(onBeforeCompile で色相の保持・下限・縁の光・映り込みの染め。1 つのプログラムを共有)。役割(skin / cloth / leather / metal / hair …)ごとの値。金属は `characterEnvMap()`(小さなグラデーションの PMREM)。
- 輪郭線: 裏面の殻(ShaderMaterial、主人公は暗い線 0.015 / ドット 0.026)。壁越しの影: GreaterDepth の殻(0xffe066、不透明度 0.16)。
- 光: 半球光 + 主光(影あり、`shadowOn` の設定)+ 場所ごとの点光源。影の描画は three の WebGLShadowMap(物体の層を見る)。

## 7. セーブ・ロード

- `09-save-load.js` `buildSaveData()` / `applySaveData()`、`SAVE_VERSION = 2`。項目の追加は「純追加 + 無い旧セーブは既定」が慣例(job・roadArea 等)。テストモードは書かない(`canWriteNormalSave`)。設定は別のキー。

## 8. アセット配置

- `public/`(Vite の静的配信、`import.meta.env.BASE_URL` を前へ付ける: `audio.js resolveAssetUrl`)。今回 `public/models/characters/<class>/` を追加。マスターは `art/`(配信しない)。

## 9. テスト構成

- Unit: `node --test`(`tests/unit/*.test.js`、2,602 件)。Protocol: `tests/unit/ai-protocol.test.js`。
- E2E: Playwright(`tests/*.spec.js`、Chromium swiftshader、1 worker、開発サーバー 5173)。CI(`.github/workflows/test.yml`)は unit のジョブ + E2E の shard。全 E2E は直列で約 4 時間。
- 描画の量の見張り: Debug Motion Preview の MESH 行(`motionBodySnapshot`)と `tests/character-visual-budget.spec.js`。

## 10. iPhone 相当の負荷(変更前の基準)

GAME-VISUAL-REBUILD-001 の `tools/visual-capture/figure-cost.mjs`(844×390、renderer.info)と同じ条件で、レガシーの剣士 1 体の描画は
約 160 メッシュ + 輪郭線・壁越しの殻(主人公の分で百数十回の描画)。詳細な数値は `.ai/reports/CHARACTER-PIPELINE-001-perf.json` の `legacy`。

## 11. Blender の実行環境

| 項目 | 結果 |
| --- | --- |
| Blender の GUI / `blender` コマンド | 無し(クラウドのコンテナ) |
| 代替 | PyPI の `bpy==5.3.1`(Blender 5.3 を Python モジュールとして。Python 3.13 の venv) |
| Python API | 可(bpy.ops / bmesh / モディファイア / Cycles) |
| GLB / glTF 書き出し | 可(io_scene_gltf2)。Draco は共有ライブラリが無く不可(未使用) |
| 自動化できた工程 | 造形(断面のロフト・房の生成・スクリプトによるスカルプト)・UV・焼き込み(Cycles CPU)・骨・ウェイト・LOD・書き出し・検証・確認用の描画 |

## 12. 互換性の分析と結論

| 案 | 既存モーション | 判定・タイミング | 戻せるか | 結論 |
| --- | --- | --- | --- | --- |
| 新しい骨格 + AnimationClip | 作り直し | 回帰の危険大 | 難しい | 不採用 |
| GLB の部位をピボットの子に置く(剛体) | そのまま | そのまま | 可 | 関節が割れる → 不採用 |
| **GLB の骨 = ピボットの写し、ピボットの差分でスキニング** | **そのまま** | **そのまま** | **層の切り替えで即時** | **採用(DEC-055)** |

最小の変更点: buildPlayer の末尾に 1 行(`attachCostume`)、描画の直前に 1 行(`syncCostumes`)、武器に `userData.weaponKey`、セーブの純追加、設定の 1 行。
