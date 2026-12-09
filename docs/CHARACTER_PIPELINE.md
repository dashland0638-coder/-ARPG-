# キャラクター制作パイプライン(Blender × Three.js)

CHARACTER-PIPELINE-001(DEC-054)で導入。キャラクターの正式な制作資産は **Blender で造形した GLB**。
コードで形を組むレガシーの姿(`buildPlayer()`)は消さず、**リグ(骨格・モーション)の正本** と **レガシー衣装** として残る。

## 1. 全体の流れ

```
src/core/body-proportion.js (BUILD の行)
        │  src/core/character-rig.js  rigSpecFor()  ── buildPlayer() と同じ式
        ▼
tools/blender/specs/rig_<class>.json  ──►  tools/blender/build_character.py <id>
                                              │ characters/<id>.py(造形)
                                              │ sfchar/*(素材・焼き込み・骨・検証)
                                              ▼
              art/characters/<class>/<id>.blend   (編集可能なマスター)
              public/models/characters/<class>/<id>.glb  (ゲーム用)
                                              │ GLTFLoader(src/render/character-glb.js)
                                              ▼
buildPlayer() ─► レガシーの姿(ピボットの Group) ─► attachCostume() ─► syncCostumes()(毎フレーム、描画の直前)
                    ▲ 既存のモーションのコードが回す              GLB の骨 = ピボットの差分
```

## 2. 共通骨格 SF-Humanoid-L1

| 骨 | 親 | レガシーのピボット(`playerMixerParts`) | 変形 |
| --- | --- | --- | --- |
| root | – | プレイヤーの Group | – |
| hipL / hipR | root | `legL` / `legR` | ○ |
| kneeL / kneeR | hip | `kneeL` / `kneeR` | ○ |
| ankleL / ankleR | knee | `ankleL` / `ankleR` | ○ |
| waist | root | `waist` | ○ |
| shoulderL / shoulderR | waist | `armL` / `armR` | ○ |
| elbowL / elbowR | shoulder | `elbowL` / `elbowR` | ○ |
| handL / handR | elbow | (なし。肘に従う) | ソケット |
| head | waist | `headLookPivot` | ○ |
| eyes | head | `eyePivot` | ○ |

- 休めの位置は BUILD の行から出す(剣士: 股 y 1.1572、膝 0.5823、足首 0.08、腰 1.3272、肩 (±0.30, 1.9255)、肘 1.5078、手 1.1022、頭 2.286。背丈 2.54 = 5 頭身)。
  `tests/unit/character-rig.test.js` が buildPlayer() のソースの式とゲームの実測に照合する。
- 指・髪・服の揺れの骨は持たない(レガシーのモーションに無い)。髪の房・コートの裾は規則によるウェイト(頭・腰・脚の混ぜ)で動く。
- GLB の骨は「ピボットの休めからの差分」で動かすので、Blender 側の骨の向き(ロール)は自由。

## 3. 部位の構成(剣士 warrior_main で確立)

| 層 | 部位 | 素材 |
| --- | --- | --- |
| 頭部 | 頭(断面のロフト + 顔のスカルプト: 鼻・眼窩・頬・眉の稜線・口)、目(焼いたアニメ調の目)、眉、耳、口 | 肌(頬の赤み)、目 |
| 髪 | 頭頂の殻 + 約 28 本の房(前髪・横・後ろ 2 層・頭頂・アホ毛。レンズ断面・巻き・ねじれ・尖った先) | 髪(先端が明るい・筋) |
| 身体 | 首(肌)、インナーの胴・ロールネック | ニット |
| アウター | ジャケットの身頃(非対称の前開き)・スタンドカラー・背中の割れた裾・下ろしたフード・肩のヨーク・胸ポケット・ジップ | 綾織り・リップストップ |
| 腕 | 袖(丸い肩)・袖口・ベルト・スナップ、手(握りの手・拳の守り)、左のブレーサー | 綾織り・黒革・鋼 |
| ボトム | パンツ(腰・脚)・カーゴポケット | リップストップ |
| ベルト | ベルト・バックル・ポーチ・チャーム、斜めのハーネス(バックル・リング) | 革・ウェビング・金 |
| 脚部 | 膝当て・ベルト、ゲートル・ベルト | 暗い鋼・ウェビング・キャンバス |
| ブーツ | 筒・足(断面)・ゴム底・ベルト・バックル | ブーツ革・ゴム・金 |
| 武器 | 大剣(フラー付きの 12 点断面の刃・反った鍔・宝石・巻いた柄・多面の柄頭) | 鋼・金・柄巻き・宝石 |
| 装飾 | 耳飾り | 金 |

配色はレガシーの剣士(`player-palette.js` の warrior: 紺 0x263a55 / 青灰 0x52657a / 生成り 0xe6e4dd / 金 0xc49a4a / 茶のブーツ)を引き継ぎ、
「Cinematic Stylized Fantasy × Modern Techwear」の造形(レイヤード・ハーネス・ポーチ・異素材)で作り直した。参考画像の人物・衣装の再現はしていない。

## 4. ゲームへの統合

- **読み込み**: `src/render/character-glb.js` `loadCostumeAsset(url)` が URL ごとに 1 回だけ読む(起動時に先読み)。骨の不足は読み込み時に検査し、失敗はレガシーのまま。
- **複製**: `instantiateCostume()`(SkeletonUtils.clone。ジオメトリ・テクスチャ・Material は全インスタンスで共有)。
- **骨の駆動**: `createPivotDriver()`。`D = root⁻¹ × pivot.matrixWorld × T(休め)⁻¹`、骨の世界の行列 = root × D × 骨の休め。
- **表示の切り替え**: `src/legacy/parts/20-character-costume.js`。新メインの間はレガシーの体のメッシュを描画の層 31 へ(毎フレーム置き直す)。レガシーへ戻すと元の層。
- **武器**: `P.weapon.userData.weaponKey === 'greatsword'` の時だけ、枠の中身を GLB の剣へ(枠の位置・向き = `updateGrip` はそのまま)。
- **輪郭線・壁越しの影**: LOD1 の形で骨に追従する殻(three の skinning のチャンクを使う ShaderMaterial)。幅はレガシーの主人公の暗い線と同じ(通常 0.015 / ドット 0.026)。
- **質感**: アトラスの Material に `characterEnvMap()`(映り込み、強さ 0.75)と `character-shading.js` の役割 `atlas`。
- **使う所**: 主人公、支援の姿(`buildGuestFigure`)、顔確認モード。影の旅人・上位職の転身中はレガシー。
- **設定**: メニュー「設定」→「衣装」(新メイン / レガシー)。セーブの `costumes`(純追加)。

## 5. 性能(剣士、844×390、CPU 4 倍遅く)

`node tools/character-pipeline/perf-costume.mjs` の記録は `.ai/reports/CHARACTER-PIPELINE-001-perf.json`、要約は
`.ai/reports/CHARACTER-PIPELINE-001-report.md` §性能。GLB 2.4 MB / 本体 28k・LOD1 14k・武器 1.5k 三角形 / Material 1 / 1024² × 4。

## 6. 予算(1 体)

| 項目 | 上限 | 剣士 |
| --- | --- | --- |
| LOD0 三角形(本体 + 武器) | 30,000 | 29,518 |
| LOD1 三角形 | 16,000 | 14,034 |
| メッシュ | 3 | 3 |
| Material | 1 | 1 |
| テクスチャ | 1024² | 1024² × 4(色・ORM・法線・発光) |
| GLB | 2.6 MB | 2.48 MB |

## 7. 残り 7 職への展開

上位職は基礎職の骨格(BUILD の行)を継承するので、骨格の仕様は 4 系列(`rig_warrior/mage/archer/rogue.json`)で足りる。

| 職 | 系列 | 武器(weaponKey) | 造形の方向(Techwear × 職業装備) |
| --- | --- | --- | --- |
| 戦騎士 | warrior | 大剣 | 剣士の上着の上に装甲のショルダー・胸当て、マント。剣士の部位を再利用し装甲を足す |
| 盗賊 | rogue | 短剣 | 身軽なショート丈のフード付きジャケット、多数のポーチ・ストラップ、マスク |
| バーサーカー | rogue | 両手斧 | ノースリーブ・包帯・毛皮のアクセント、重いブーツ |
| 魔法使い | mage | 杖 | ロングコート型のローブ、レイヤードのケープ、書物のホルスター |
| 魔導士 | mage | 杖 | 魔法使いの発展。発光するライン(emit の焼き込み)、浮遊する装飾 |
| 弓師 | archer | 弓 | 動きやすいアウトドア・テックウェア、矢筒のハーネス、アームガード |
| 鷹の目 | archer | 弩 | 弓師の発展。スコープ・ゴーグル、ロングのダスターコート |

手順(1 職あたり):
1. `node tools/character-pipeline/export-rig-spec.mjs <series>`(体格が変わっていなければ不要)
2. `tools/blender/characters/<id>.py` を作る(`warrior_main.py` を雛形に、`META`・`PAL`・`materials()`・`build()`。部品の関数 —— 髪の房・ロフト・ベルト・ブーツ —— は共通)
3. `python tools/blender/build_character.py <id> --render <dir>` → 正面/側面/背面で確認
4. `src/core/character-costume.js` の `MAIN_COSTUMES.<series>` を `status:'ready'` + `url` + `weaponKey` + `budget` に(上位職は今は系列の行。上位職の衣装を足す時は `activeCostume` の job 判定を「job の行があれば job の行」に広げる)
5. `tests/unit/character-glb-asset.test.js` を職ごとに回す形へ(MAIN_COSTUMES の ready の行を全部)
6. E2E: `tests/character-pipeline.spec.js` の剣士の検査を職ごとに(骨 = ピボット・モーション・切り替え)

品質の基準は剣士(`.ai/reports/CHARACTER-PIPELINE-001-assets/`)。剣士の品質を確認する前に量産しない。
