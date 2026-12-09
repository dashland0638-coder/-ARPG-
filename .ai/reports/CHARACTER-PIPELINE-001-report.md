# CHARACTER-PIPELINE-001 報告: Blender × Three.js キャラクター制作基盤・剣士プロトタイプ

ブランチ `claude/character-pipeline-blender-threejs-19to9x`。決定は `.ai/decisions/DEC-054-character-pipeline.md`、
手順と仕様は `docs/CHARACTER_PIPELINE.md`、設定画との差分は `.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`。

## 1. 調査結果(要約。詳細 `CHARACTER-PIPELINE-001-analysis.md`)

- three 0.154 / Vite。キャラクターは `buildPlayer()`(06)が組む手続きのモデル。骨・AnimationClip は無く、ピボットの Group(`playerMixerParts`)を
  `applyPose`・`updateGrip`・足首の IK が毎フレーム回す。武器は `P.weapon` の枠(`updateGrip` が位置・向きを決める)
- 原点は足元、+Y 上・+Z 前。剣士の背丈 2.54(5 頭身)。マテリアルは部位ごと(剣士約 160 メッシュ・描画 249 回)
- セーブは `buildSaveData()`(純追加の項目は旧セーブと互換)。テストは node:test(unit)+ Playwright(E2E)

## 2. 採用した制作アーキテクチャ

- **骨 = レガシーのピボットの写し**(共通骨格 SF-Humanoid-L1、16 本(うち 13 本がピボット駆動))。GLB の骨はピボットの「休めからの差分」で駆動するので、既存のモーション・
  判定・速度・タイミングのコードは一切変えていない
- **新旧の共存**: 新メインはレガシーの姿の子に置き、レガシーの体は描画の層 31 へ(消さない)。設定「衣装」で即時に切り替え、セーブの `costumes` に残る
- **1 体 1 Material**(Cycles で焼いた 1024² のアトラス: 色×AO / ORM / 法線 / 発光)、LOD0/1/2、骨に追従する輪郭線・壁越しの影・影の代理

## 3. Blender 環境と制作ツール

- Blender 5.3 の Python モジュール(`bpy` 5.3.1、pip、GUI 無し)。GUI の Blender でも同じスクリプトが動く(`tools/blender/README.md`)
- `tools/blender/build_character.py`: 骨格 → 造形 → UV → ウェイト → 素材 → 焼き込み → LOD → `.blend`(マスター)保存 → GLB 出力 → 検証 → 撮影
- `tools/blender/sfchar/`: `model`(ロフト・房・パネル・モディファイア)、`weights`(規則のウェイト)、`materials`(手続きの素材)、`bake`、`inspect`
  (三角形・メッシュ・Material・テクスチャ・容量・骨・UV の検証 → `art/characters/<class>/<id>.report.json`)
- `tools/character-pipeline/export-rig-spec.mjs`(ゲームの BUILD → 骨格の仕様)、`perf-costume.mjs`(性能の計測)

## 4. 制作した 3D モデル(剣士 新メイン v2)

デザインの正本は Human 提供の設定画 `art/characters/_concept/main-pattern-sheet.png`。

| 正面 | 側面 | 背面 | 斜め | 顔 |
| --- | --- | --- | --- | --- |
| ![](img/CHARACTER-PIPELINE-001/main-v2-front.jpg) | ![](img/CHARACTER-PIPELINE-001/main-v2-side.jpg) | ![](img/CHARACTER-PIPELINE-001/main-v2-back.jpg) | ![](img/CHARACTER-PIPELINE-001/main-v2-q45.jpg) | ![](img/CHARACTER-PIPELINE-001/main-v2-face.jpg) |

部位: 頭・顔(スカルプトの鼻・眼窩・頬)、スパイク髪 29 束、赤いマフラーとケープ、炭色のインナー、生成りのオーバーサイズのジャケット(前立て・裾帯・革の肩当て・金の鋲)、
太い袖と折り返しの袖口、革のガントレット・ブレーサー、ベルト 2 本・ポーチ・垂れる帯・剣帯、炭色のバルーンカーゴ、トレッキングブーツ、大剣、耳飾り。

| 項目 | 値 | 予算 |
| --- | --- | --- |
| LOD0 三角形(本体) | 28,458 | 30,000 |
| LOD1 / LOD2 | 12,517 / 3,397 | 16,000 / 4,500 |
| 武器 | 1,450 | — |
| メッシュ / Material | 4 / 1 | 4 / 1 |
| テクスチャ | 1024² × 4 | 1024² |
| GLB | 2.79 MB(2,787,544 B) | 2.8 MB |

自動化と手作業の区分: 造形・UV・ウェイト・素材・焼き込み・出力・検証はスクリプト。顔と布の皺のスカルプトの仕上げ、ウェイトの手直し、テクスチャの手描きは `.blend` を GUI で開いて行う工程(任意)。

## 5. Three.js 統合・モーション・衣装切替

- `GLTFLoader` で起動時に先読み(読み込み 635 ms)。主人公・支援の姿・顔確認モードで新メイン。上位職の転身中・影の旅人はレガシー
- モーション: 待機・歩行・走行・回避・通常攻撃・スキル・被弾・必殺技(終了系)とその後の戻りで、骨 = ピボット(1 mm 以内)を E2E で確認
- 衣装切替: 設定「衣装」→ 新メイン / レガシー。旧セーブ(`costumes` 無し)は新メイン、レガシーを選んだセーブはレガシーで始まる

| 待機 | 歩行 | 攻撃 | レガシー衣装 |
| --- | --- | --- | --- |
| ![](img/CHARACTER-PIPELINE-001/game-main-idle-zoom.jpg) | ![](img/CHARACTER-PIPELINE-001/game-main-walk.jpg) | ![](img/CHARACTER-PIPELINE-001/game-main-attack.jpg) | ![](img/CHARACTER-PIPELINE-001/game-legacy-idle.jpg) |

## 6. iPhone 相当の性能(844×390、CPU 4 倍遅く、`CHARACTER-PIPELINE-001-perf.json`)

| | レガシー | 新メイン |
| --- | --- | --- |
| 主人公の描画回数 | 249 | 10 |
| フレームの描画回数 / 三角形 | 283 / 37,190 | 44 / 32,062 |
| 1 フレーム(平均 / p95) | 79 ms / 94 ms | 101 ms / 120 ms |
| 5 人表示: 描画回数 / 三角形 | 743 / 124,046 | 76 / 146,094 |
| 5 人表示: 1 フレーム(平均) | 122 ms | 202 ms |

計測はソフトウェアの GPU(SwiftShader)で、スキニングの頂点処理が CPU に載るため新メインの方が遅く出る。実機の GPU では描画回数(249 → 10)が支配的なので有利になる見込みだが、
**実機では未計測**(残課題)。ゲームの距離の 1 体の三角形は Human の上限 35,000 以下(約 24,000)。接写(顔確認など)は LOD0 で約 49,000(上限はゲームの距離に対するもの)。

## 7. テスト

- unit: 2,602 件中 2,601 pass / 0 fail(1 件は既存の skip)。追加: `character-rig`・`character-costume`・`character-glb-asset`(GLB の構造・骨・予算)
- E2E: `tests/character-pipeline.spec.js`(4)、`character-visual-budget`(新メインの行を追加)、`face-preview`、`menu-character-layout`(設定 13 項目)ほか関連 spec PASS
- CI: PR で確認(Final Report に記載)

## 8. デザイン品質ゲート(Human の指示)

技術品質: **合格**。デザイン再現度: **未確定** —— 髪・衣装構成・配色は設定画に一致、シルエットの誇張と目の大きさは一部不足、
頭身は設定画の絵(頭が大きい)と 5 頭身の前提が衝突するため Human の判断(E-1)。合格が出るまで 8 職の横展開はしない。
差分の表と並べた画像は `CHARACTER-PIPELINE-001-design-fidelity.md`。

## 9. 残課題

1. E-1(頭身)の Human 判断と、その後の G-2(パンツ・ブーツ・袖の誇張)・G-3(目の大きさ)
2. 実機(iPhone)での計測
3. Draco / meshopt 圧縮(pip の bpy に Draco が無い)、表情のシェイプキー
4. 残り 7 職(`docs/CHARACTER_PIPELINE.md` §7。設定画の各職のキーワードと手順)
