# CHARACTER-PIPELINE-001 報告: Blender × Three.js キャラクター制作基盤・剣士プロトタイプ

ブランチ `claude/character-pipeline-blender-threejs-19to9x`。決定は `.ai/decisions/DEC-055-character-pipeline.md`、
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

## 4. 制作した 3D モデル(剣士 新メイン v4 = CHARACTER-CLOTHING-REBUILD-001)

Human の依頼の流れ: 品質ゲート → 設定画 v1 → CHARACTER-DESIGN-REFINEMENT-001(顔・身体・大人向け)と設定画 v2 → **CHARACTER-CLOTHING-REBUILD-001**
(衣服の構造から作り直し、「Urban Techwear × Fantasy Adventurer」、ダークオリーブ / チャコール / ダークブラウン / グレージュ / ガンメタル / 真鍮)。
衣服は v1〜v3 を流用せず新しいメッシュで作った。頭・髪は REFINEMENT-001 のもの。品質ゲートの全ビューと評価は `CHARACTER-PIPELINE-001-design-fidelity.md`。

![正面・左側面・背面・斜め・右側面](img/CHARACTER-PIPELINE-001/rebuild-1-turnaround.jpg)

| 新規のメッシュ(主なもの) | 素材(Material の元。焼き込みで 1 枚のアトラスへ) |
| --- | --- |
| JacketBody・Placket L/R・ZipPull・HemBand・HemCord/CordStopper・JacketPocket/PocketFlap L/R・FunnelCollar・CollarRim・HoodDown・HoodLining | M_OliveShell・M_OliveRipstop・M_GreigeRib・M_Gunmetal |
| Sleeve L/R・RibCuff L/R・ElbowPanel L/R・SleevePocket・SleeveZip | M_OliveShell・M_GreigeRib・M_CharcoalRipstop |
| Mantle・MantleStrap・Pauldron0/1・PauldronRivet | M_WaxedCanvas・M_LeatherBrown・M_Gunmetal・M_AntiqueBrass |
| InnerTorso・ChestBib・MockNeck・InnerZip・UnderLayer | M_CharcoalKnit・M_CharcoalRipstop・M_GreigeRib |
| PantsSeat・PantsLeg L/R・PantCuff L/R・KneePanel L/R・CargoPocket/CargoFlap/CargoSnap L/R・HemToggle/HemStopper L/R | M_PantsTwill・M_PantsCuff・M_CharcoalRipstop・M_LeatherBrown |
| Belt・BeltBuckle・HipRig・RigBuckle・PouchR0/R1/Back(+Flap・Snap)・SwordFrog・FrogRing・Harness・HarnessBuckle・HarnessRing・MountPlate | M_LeatherBrown・M_GreigeRib・M_Gunmetal・M_AntiqueBrass |
| Palm/Fingers/Thumb・GloveCuff・GloveTab・Knuckle L/R | M_LeatherGlove・M_LeatherBrown・M_Gunmetal |
| Sock L/R・BootShaft・BootCollar・BootFoot・BootPanel・BootMidsole・BootSole・Lug0-4・BootToe・Laces・Hook・BootStrap・BootBuckle L/R | M_GreigeRib・M_BootLeather・M_CharcoalKnit・M_Rubber・M_Gunmetal |

| 項目 | 値(v4) | 作り直し前(v3) | 予算 |
| --- | --- | --- | --- |
| LOD0 三角形(本体) | 28,244 | 28,444 | 30,000 |
| LOD1 / LOD2 | 9,564 / 3,346 | 11,377 / 3,393 | 16,000 / 4,500 |
| 武器 | 1,450 | 1,450 | — |
| メッシュ / Material | 4 / 1 | 4 / 1 | 4 / 1 |
| テクスチャ | 1024² × 4 | 1024² × 4 | 1024² |
| GLB | 2.78 MB(2,782,564 B) | 2.79 MB | 2.8 MB |

自動化と手作業の区分: 造形・UV・ウェイト・素材・焼き込み・出力・検証はスクリプト。顔と布の皺のスカルプトの仕上げ、ウェイトの手直し、テクスチャの手描きは `.blend` を GUI で開いて行う工程(任意)。

## 5. Three.js 統合・モーション・衣装切替

- `GLTFLoader` で起動時に先読み(読み込み 635 ms)。主人公・支援の姿・顔確認モードで新メイン。上位職の転身中・影の旅人はレガシー
- モーション: 待機・歩行・走行・回避・通常攻撃・スキル・被弾・必殺技(終了系)とその後の戻りで、骨 = ピボット(1 mm 以内)を E2E で確認
- 衣装切替: 設定「衣装」→ 新メイン / レガシー。旧セーブ(`costumes` 無し)は新メイン、レガシーを選んだセーブはレガシーで始まる

![ゲーム内のモーション(844×390)](img/CHARACTER-PIPELINE-001/rebuild-8-ingame-motions.jpg)
![作り直し前・後・レガシー(ゲーム内)](img/CHARACTER-PIPELINE-001/rebuild-compare-ingame.jpg)

## 6. iPhone 相当の性能(844×390、CPU 4 倍遅く、`CHARACTER-PIPELINE-001-perf.json`)

| | レガシー | 新メイン v3(前) | 新メイン v4(後) |
| --- | --- | --- | --- |
| 主人公の描画回数 | 257 | 10 | 10 |
| 主人公の三角形(LOD1 + 殻) | 25,342 | 23,701 | 20,646 |
| フレームの描画回数 / 三角形 | 291 / 37,286 | 44 / 32,062 | 44 / 28,956 |
| 1 フレーム(平均 / p95) | 99 ms / 123 ms | 101 ms / 120 ms | 110 ms / 141 ms |
| 5 人表示: 描画回数 / 三角形 | 767 / 124,382 | 76 / 146,094 | 104 / 132,004 |
| 5 人表示: 1 フレーム(平均) | 141 ms | 202 ms | 237 ms |
| GLB の読み込み | — | 635 ms | 918 ms |

計測はソフトウェアの GPU(SwiftShader)で、スキニングの頂点処理と時間の揺れが CPU に載る(同じ回の計測でもレガシーが前回 79 ms → 今回 99 ms と揺れる)。
描画回数(257 → 10)と三角形(v3 → v4 で減)は確定値。**実機では未計測**(残課題)。

## 7. テスト

- unit: 2,627 件中 2,626 pass / 0 fail(1 件は既存の skip。main の取り込み後)。追加: `character-rig`・`character-costume`・`character-glb-asset`(GLB の構造・骨・予算)
- E2E: `tests/character-pipeline.spec.js`(4)、`character-visual-budget`(新メインの行を追加)、`face-preview`、`menu-character-layout`(設定 13 項目)、`camera-visual-rebuild`(main) PASS(最終の GLB で character-pipeline・visual-budget 14 件を再実行して PASS)
- CI: PR で確認(Final Report に記載)

## 8. デザイン品質ゲート

技術品質: **合格**。デザイン品質(依頼 §7 の 10 項目): 自己評価は全項目合格、独立 Reviewer の判定は `CHARACTER-PIPELINE-001-design-fidelity.md` §6。
E-1(頭身)は Human の後の依頼で「5 頭身を維持」に決まった。残り 7 職の量産は、剣士がゲートに合格するまで始めない。

## 9. コードの修正(前回の Reviewer の指摘)

- 共有の GLB の geometry / Material を `costumeShared` の印で守り、`disposePlayerPartTree` が解放しない。姿を捨てる時は `detachCostume`(Skeleton の骨テクスチャを解放)
- 隠すレガシーのメッシュは組み立て直後の一覧(`ad.body`)だけ(後から足された効果は隠さない)
- 複製に失敗した姿は以後レガシー(毎フレーム再試行しない)、顔確認モードの比較(試作の体型・前の版の頭)はレガシー
- 影の代役の一覧はゲームのシーンのフレームごとに空にする
- 焼き込み: AO の届く距離を 0.18 に、肌・目の AO の重みを 0.45 に(髪の房の下で顔が灰色になっていた)

## 10. 残課題

1. 実機(iPhone)での計測
2. GUI での手作業の仕上げ(顔・布の皺のスカルプト、ウェイト、テクスチャの手描き)
3. Draco / meshopt 圧縮(GLB の容量の余裕 2.78 / 2.8 MB)、表情のシェイプキー、布の揺れの骨
4. 残り 7 職(`docs/CHARACTER_PIPELINE.md` §3 の衣服の作り方の基準と §7 の手順。剣士 v4 が品質基準)
