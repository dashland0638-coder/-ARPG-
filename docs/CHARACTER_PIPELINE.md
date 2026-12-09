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

**デザインの正本**: 承認済みの設定画 `art/characters/_concept/main-pattern-sheet.png`
(「現代ファッション×職業装備 — リメイク衣装ライン(メインパターン)」。剣士はパネル「デザイン詳細：剣士」の正面・側面・背面と
「衣装のレイヤー構成(分解図)」)。新メインはこの設定画を再現する。レガシー衣装は `docs/CHARACTERS.md` の外見(キャップ・紺のパーカー等)のまま残す。
設定画との差分の分析と合否は `.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`(技術品質とデザイン再現度を分けて評価)。

| 層 | 部位 | 素材 |
| --- | --- | --- |
| 頭部 | 頭(断面のロフト + 顔のスカルプト: 鼻・眼窩・頬・眉の稜線・口)、目(焼いたアニメ調の目)、眉、耳、口 | 肌(頬の赤み)、目 |
| 髪 | 頭頂の殻 + 立体の毛束 29 本(頭頂の大きなスパイク 8・後ろのスパイク 7・尖った前髪 6・顔を縁取る横の束 4。厚いレンズ断面で先が尖る)。帽子は無い | 髪(明るい茶、先端が明るい) |
| アクセント | 赤いマフラー(首に厚く巻く・胸元に垂れる端)、赤いケープ(肩から背中に掛かるフード状、布の襞・中央が尖る裾) | 赤のニット・赤の綾織り |
| インナー | 炭色の機能シャツ(開いた前から見える・金のジップ)、首 | 炭色ニット |
| アウター | オーバーサイズの生成りのジャケット(腰丈・前開き)・暗い前立て・裾の帯・スタンドカラー・革の肩当て(金の鋲)・胸ポケット | 生成りの綾織り・暗いリップストップ・革・金 |
| 腕 | 太い袖(落ちた肩)・暗い折り返しの袖口・革の帯・スナップ、革のガントレット手袋(拳の守り)、左のブレーサー | 綾織り・茶の革・鋼 |
| ボトム | 炭色のバルーンカーゴパンツ(太腿〜膝下が大きく膨らみブーツへ絞る)・大きなフラップ付きの横ポケット・膝下のベルト | 炭色の綾織り・革 |
| ベルト | 太いベルト・大きな金のバックル・ポーチ 2、斜めに下げた 2 本目のベルト(金のバックル)、腿に垂れる 2 本の帯(金の先)、背中の剣の革帯(バックル・リング) | 革・金 |
| ブーツ | トレッキングブーツ(折り返しの太い筒・幅広の足・明るい灰色のつま先とゴム底・筒と甲のベルトと金のバックル) | ブーツ革・ゴム・金 |
| 武器 | 大剣(フラー付きの 12 点断面の刃・反った金の鍔・宝石・巻いた柄・多面の柄頭) | 鋼・金・柄巻き・宝石 |
| 装飾 | 耳飾り | 金 |

配色は設定画の「配色設計」(ベース 炭色 約 60% / サブ 茶の革 約 25% / アクセント 赤 約 10% / 装飾 金 約 5%)と、明るい塊としての
生成りのジャケット。テーマは設定画の「日常的なストリート/テックファッションに各職業の機能装備と世界観の意匠を融合」。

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
`.ai/reports/CHARACTER-PIPELINE-001-report.md` §性能。GLB 2.79 MB / 本体 28.5k・LOD1 12.5k・LOD2 3.4k・武器 1.5k 三角形 / Material 1 / 1024² × 4。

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

| 職 | 系列 | 武器(weaponKey) | 造形の方向(設定画の 8 クラスのキーワード。各職の絵が正本) |
| --- | --- | --- | --- |
| 戦騎士 | warrior | 大剣 | 「防護性と機動性を両立した装備」防御/重厚感: 銀白の髪、紺と白のロングコート(金の縁)、装甲の手甲・肩。剣士の下半身・ベルトを再利用 |
| 盗賊 | rogue | 短剣 | 「軽量・多機能なストリートギア」軽快/機動性: オリーブのフード、黄色のマフラー、短いパンツと膝当て、多数のポーチ |
| バーサーカー | rogue | 両手斧 | 「ラフでタフなワークスタイル」ワイルド/タフ: 赤い逆立つ髪、毛皮の襟、袖無し、赤と黒、大きな手甲 |
| 魔法使い | mage | 杖 | 「モダンで軽やかなキャスターウェア」軽やか/個性: 紫のとんがり帽子、紫と黄のコートとスカート、結晶の杖 |
| 魔導士 | mage | 杖 | 「知性と機能を備えたアカデミックギア」知的/複合装備: 薄紫の髪、ベレー、白と紺のロングコート、本 |
| 弓師 | archer | 弓 | 「機動力重視のフィールドスタイル」フィールド/機能性: オリーブの帽子、三つ編み、迷彩のジャケット、矢筒 |
| 鷹の目 | archer | 弩 | 「観察と追跡に特化したスカウトギア」観察/追跡: ゴーグル付きの帽子、からし色の外套、腕の鷹 |

手順(1 職あたり):
1. `node tools/character-pipeline/export-rig-spec.mjs <series>`(体格が変わっていなければ不要)
2. `tools/blender/characters/<id>.py` を作る(`warrior_main.py` を雛形に、`META`・`PAL`・`materials()`・`build()`。部品の関数 —— 髪の房・ロフト・ベルト・ブーツ —— は共通)
3. `python tools/blender/build_character.py <id> --render <dir>` → 正面/側面/背面で確認
4. `src/core/character-costume.js` の `MAIN_COSTUMES.<series>` を `status:'ready'` + `url` + `weaponKey` + `budget` に(上位職は今は系列の行。上位職の衣装を足す時は `activeCostume` の job 判定を「job の行があれば job の行」に広げる)
5. `tests/unit/character-glb-asset.test.js` を職ごとに回す形へ(MAIN_COSTUMES の ready の行を全部)
6. E2E: `tests/character-pipeline.spec.js` の剣士の検査を職ごとに(骨 = ピボット・モーション・切り替え)

品質の基準は剣士。剣士の全身モデルがデザイン品質ゲート(`.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`。技術品質とデザイン再現度を別に評価)に合格するまで量産しない。各職も同じ手順で、設定画の正面・側面・背面と並べて差分を記録してから合否を出す。
