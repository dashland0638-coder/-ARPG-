# キャラクター制作パイプライン(Blender × Three.js)

CHARACTER-PIPELINE-001(DEC-055)で導入。キャラクターの正式な制作資産は **Blender で造形した GLB**。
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

**デザインの正本**: 承認済みの設定画 v2 `art/characters/_concept/main-pattern-sheet-v2.png`
(「8 Classes New Main Outfit Design / Design Theme — Urban Techwear × Fantasy Gear」。剣士はパネル「剣士 Swordsman」の全身・正面・側面・背面・顔と
「バランスに優れた前衛。機動性と防御性を両立したオーバーコートスタイル」、配色の 4 色)。共通デザイン指針: オーバーサイズのアウター・
クロップドパンツのシルエット・レイヤード構造・機能的な装備(ベルト・ポーチ・ハーネス)・落ち着いた統一トーン・5 頭身のスタイライズと自然なボリューム。
v1 の設定画 `main-pattern-sheet.png` は履歴として残す。レガシー衣装は `docs/CHARACTERS.md` の外見(キャップ・紺のパーカー等)のまま残す。
設定画との差分の分析と合否は `.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`(技術品質とデザイン再現度を分けて評価)。

| 層 | 部位 | 素材 |
| --- | --- | --- |
| 頭部 | 頭(15 の断面のロフト: 頭蓋・額・こめかみの絞り・頬骨・顎の角・顎先を別の断面で持つ)+ スカルプト(眉の稜線・眉間・眼窩・鼻筋・鼻先・小鼻・人中・唇・頤の溝・頬骨の張り)、切れ長の目(灰青の虹彩)、上がり気味の眉、椀形の耳 | 肌、目 |
| 髪 | 頭頂の殻 + 立体の毛束(後頭部のつむじから流れる頭頂の大束 4・跳ねた房 5・右目に掛かる前髪 7・横 6・後ろ 6・襟足 4)。大小の束・曲線・厚み | 髪(暗い茶、先端が明るい) |
| インナー | 炭色のハイネックの上着、太腿までのチュニック(左右に割れる)、暗いオリーブのカウル(首に巻いて顎の下まで) | 炭色ニット・オリーブ |
| アウター | オーバーサイズのオーバーコート(前開き・落ちた肩)。裾はふくらはぎまで A ラインに広がる 4 枚(前は短く左右で長さが違う・横のスリット)、前立て、スタンドカラー、肩から上腕を覆うケープ(ほつれた裾)、背中に下ろしたフード(真鍮のハトメ) | コートのキャンバス・暗い縁 |
| 腕 | 太い袖(落ちた肩・深い袖口)・袖口の帯(タン)・スナップ、革のガントレット・タンの手首の巻き | キャンバス・タン・革 |
| ボトム | 炭色のバルーンのクロップドパンツ(膝下で最も膨らみ、ふくらはぎで絞る)・腿の横のカーゴポケット(革のフラップ) | 炭色の綾織り・革 |
| ベルト・ハーネス | 太いベルト(鋼のバックル)、斜めに下げた 2 本目のベルト(真鍮のバックル)、ポーチ 3、腿に垂れるタンの帯 3(真鍮の先)、胸の斜めのハーネス | 革・タン・真鍮・鋼 |
| ブーツ | 編み上げのブーツ(タンの靴紐・革のつま先・ゴム底・甲のベルトと真鍮のバックル)、パンツの裾・靴下 | ブーツ革・ゴム・真鍮 |
| 武器 | 大剣(フラー付きの刃・反った金の鍔・宝石・巻いた柄・多面の柄頭) | 鋼・金・柄巻き・宝石 |

配色は設定画 v2 の剣士の 4 色(炭色・暗いオリーブグレー・茶・タン)。テーマは「Urban Techwear × Fantasy Gear」
(CHARACTER-DESIGN-REFINEMENT-001 の「Mature Contemporary Techwear × Stylized Fantasy Adventurer」)。

## 4. ゲームへの統合

- **読み込み**: `src/render/character-glb.js` `loadCostumeAsset(url)` が URL ごとに 1 回だけ読む(起動時に先読み)。骨の不足は読み込み時に検査し、失敗はレガシーのまま。
- **複製**: `instantiateCostume()`(SkeletonUtils.clone。ジオメトリ・テクスチャ・Material は全インスタンスで共有)。
- **骨の駆動**: `createPivotDriver()`。`D = root⁻¹ × pivot.matrixWorld × T(休め)⁻¹`、骨の世界の行列 = root × D × 骨の休め。
- **表示の切り替え**: `src/legacy/parts/20-character-costume.js`。新メインの間はレガシーの体のメッシュを描画の層 31 へ(毎フレーム置き直す)。レガシーへ戻すと元の層。
- **武器**: `P.weapon.userData.weaponKey === 'greatsword'` の時だけ、枠の中身を GLB の剣へ(枠の位置・向き = `updateGrip` はそのまま)。
- **LOD**: 本体は LOD0(接写: 画面の高さの 0.42 を超えたら。0.36 未満で戻る)と LOD1(ゲームの距離)。
- **輪郭線・壁越しの影・地面の影**: 骨に追従する殻(three の skinning のチャンクを使う ShaderMaterial)。輪郭線はゲームの距離で LOD2・接写で LOD1(押し出し 2 倍)、壁越しの影は LOD2、地面の影は LOD2 の代理(影の描画の間だけ表示)。幅はレガシーの主人公の暗い線と同じ(通常 0.015 / ドット 0.026)。
- **質感**: アトラスの Material に `characterEnvMap()`(映り込み、強さ 0.75)と `character-shading.js` の役割 `atlas`。
- **使う所**: 主人公、支援の姿(`buildGuestFigure`)、顔確認モード。影の旅人・上位職の転身中はレガシー。
- **設定**: メニュー「設定」→「衣装」(新メイン / レガシー)。セーブの `costumes`(純追加)。

## 5. 性能(剣士、844×390、CPU 4 倍遅く)

`node tools/character-pipeline/perf-costume.mjs` の記録は `.ai/reports/CHARACTER-PIPELINE-001-perf.json`、要約は
`.ai/reports/CHARACTER-PIPELINE-001-report.md` §性能。数値は §6(v3 の再出力で更新)。Material 1 / 1024² × 4。

## 6. 予算(1 体)

| 項目 | 上限 | 剣士 |
| --- | --- | --- |
| LOD0 三角形(本体) | 30,000 | 28,458 |
| LOD1 三角形 | 16,000 | 12,517 |
| LOD2 三角形(輪郭線・影) | 4,500 | 3,397 |
| ゲームの距離の 1 体(LOD1 + 輪郭線・壁越し・地面の影 LOD2 + 武器) | 35,000 | 約 24,000 |
| メッシュ | 4 | 4 |
| Material | 1 | 1 |
| テクスチャ | 1024² | 1024² × 4(色・ORM・法線・発光) |
| GLB | 2.8 MB | 2.79 MB |

## 7. 残り 7 職への展開

上位職は基礎職の骨格(BUILD の行)を継承するので、骨格の仕様は 4 系列(`rig_warrior/mage/archer/rogue.json`)で足りる。

| 職 | 系列 | 武器(weaponKey) | 造形の方向(設定画 v2 の各職のパネルが正本。説明文と配色) |
| --- | --- | --- | --- |
| 戦騎士 | warrior | 大剣 | 「高い防御力を誇る盾の使い手。秩序と堅牢さを体現した重装スタイル」: 金髪、生成りと紺の重ねたロングコート(金の文様)、装甲の脚・手甲。配色 生成り・紺・青灰・金 |
| 盗賊 | rogue | 短剣 | 「俊敏さと隠密性を活かす。軽量で動きやすいアーバンローグスタイル」: 黒髪のポニーテール、紫のスカーフ、短い上着、バルーンのカーゴ、多数のポーチ。配色 紫・暗い紫灰・茶灰・オリーブ |
| バーサーカー | rogue | 両手斧 | 「圧倒的な攻撃力で戦う。荒々しさと実用性を併せ持つヘビーレイヤースタイル」: 赤い髪、毛皮の襟、裂けた赤い布の重ね、手甲。配色 赤・黒・灰茶・生成り |
| 魔法使い | mage | 杖 | 「多彩な魔法で支援する。柔らかなシルエットのラボコートスタイル」: とんがり帽子・眼鏡・長い銀髪、青緑と生成りのコート、ランタンの杖。配色 青緑・水色・生成り・金 |
| 魔導士 | mage | 杖 | 「強力な魔法で戦場を制圧。神秘性と機能性を兼ねたアークローブスタイル」: 銀髪、紫と黒の重ねたローブ(金の文様)、装甲の脚。配色 紫・黒・灰・金 |
| 弓師 | archer | 弓 | 「遠距離から確実に狙う。軽快さと収納性を重視したフィールドハンタースタイル」: 金髪の結び髪、オリーブのフード付きケープ、バルーンのパンツ、背中の矢筒。配色 オリーブ・緑・生成り・茶 |
| 鷹の目 | archer | 弩 | 「卓越した射撃と観測能力。偵察と狙撃に特化したスカウトテックスタイル」: ゴーグル、黒髪、羽の肩飾り、紺青のケープ。配色 紺・青灰・灰・金 |

手順(1 職あたり):
1. `node tools/character-pipeline/export-rig-spec.mjs <series>`(体格が変わっていなければ不要)
2. `tools/blender/characters/<id>.py` を作る(`warrior_main.py` を雛形に、`META`・`PAL`・`materials()`・`build()`。部品の関数 —— 髪の房・ロフト・ベルト・ブーツ —— は共通)
3. `python tools/blender/build_character.py <id> --render <dir>` → 正面/側面/背面で確認
4. `src/core/character-costume.js` の `MAIN_COSTUMES.<series>` を `status:'ready'` + `url` + `weaponKey` + `budget` に(上位職は今は系列の行。上位職の衣装を足す時は `activeCostume` の job 判定を「job の行があれば job の行」に広げる)
5. `tests/unit/character-glb-asset.test.js` を職ごとに回す形へ(MAIN_COSTUMES の ready の行を全部)
6. E2E: `tests/character-pipeline.spec.js` の剣士の検査を職ごとに(骨 = ピボット・モーション・切り替え)

品質の基準は剣士。剣士の全身モデルがデザイン品質ゲート(`.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`。技術品質とデザイン再現度を別に評価)に合格するまで量産しない。各職も同じ手順で、設定画の正面・側面・背面と並べて差分を記録してから合否を出す。
