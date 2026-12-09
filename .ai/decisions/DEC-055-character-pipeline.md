# Decision

## ID

DEC-055（CHARACTER-PIPELINE-001: Blender をキャラクターの正式な制作環境にし、GLB を Three.js のレガシーのリグへ載せる）

## Date

2026-12-09

## Status

Accepted（Human の依頼「CHARACTER-PIPELINE-001 Blender × Three.js キャラクター3D制作基盤構築・剣士プロトタイプ実証」2026-12-09 が方針。本記録はその実装上の決定の要約。Agent Approval）

## Decision

1. **制作環境**: Blender 5.3(Python モジュール `bpy==5.3.1`。GUI の Blender が無い CI / クラウドでも同じスクリプトが動く)。`tools/blender/` に制作・焼き込み・書き出し・検証のスクリプトを置く。`.blend`(`art/characters/<class>/`)が編集可能なマスター、`.glb`(`public/models/characters/<class>/`)がゲームへの組み込み用。
2. **共通骨格 SF-Humanoid-L1(16 本)は、既存のリグ(buildPlayer のピボットの Group)の写し**: 骨の休めの位置は BUILD の行から buildPlayer() と同じ式で出す(`src/core/character-rig.js`)。新しい骨格へモーションを移し替えない —— 既存のモーション(CLIPS・歩行・足首・視線・回避・処刑)を一切変えないため。
3. **ピボット差分のスキニング**: 毎フレーム、各骨を「対応するピボットの休めからの差分」で動かす(`D = root⁻¹ × pivot.matrixWorld × T(休めの位置)⁻¹`、骨 = D × 骨の休め)。Blender 側の骨の向き(ロール)はこの式で打ち消される。旧モデルと新モデルが同じモーション・同じタイミングで動き、攻撃判定・移動速度・タイミングのコードには触れない。
4. **衣装の共存**: 各職に「新メイン(GLB)」と「レガシー(今までの姿)」を並べる(`src/core/character-costume.js`)。レガシーは消さない・上書きしない。新メインはレガシーの姿の子に置き、レガシーの体のメッシュは**描画の層 31** へ移して見えなくする(`.visible` は他のコードが部位ごとに切り替えるので使わない。影の描画も層を見る)。戻すと元の層へ戻る。
5. **新メインはいつでもレガシーへ戻れる**: GLB の読み込み前・失敗・骨の不足、上位職の転身中(転身の装飾がレガシーの体に載る)、影の旅人、新メインの無い職はレガシー。切り替えは設定メニュー「衣装」。
6. **セーブ互換**: `state.costumes = { <職>: 'main' | 'legacy' }` を純追加で保存(`SAVE_VERSION` は 2 のまま)。キーの無い旧セーブは職の既定(新メインのある職 = 新メイン)。読み書きは `sanitizeCostumes()` を通す。
7. **武器**: 衣装の武器(剣士 = 大剣)と同じ種類を持っている時だけ、レガシーの武器の枠(`P.weapon`)の中身を GLB の剣に差し替える。握り・向き・収納(`updateGrip`)はレガシーのまま。別の武器へ持ち替えるとレガシーの武器。
8. **1 体 1 Material(アトラス)**: 部位ごとの手続きの素材(布・革・金属・肌・髪…)を Cycles で 1 枚のアトラス(色 × AO / ORM / 法線、1024²)へ焼く。本体 1 回 + 武器 1 回の描画(レガシーの剣士は約 160 メッシュ)。輪郭線・壁越しの影は骨に追従する殻(`makeSkinnedOutline` / `makeSkinnedXray`)。輪郭線はゲームの距離で LOD2・接写で LOD1、壁越しの影は LOD2。地面の影は LOD2 の代理(`withShadowProxies` で影の描画の間だけ表示)。
9. **金属度の上限 0.65**: ゲームの光(半球光 + 主光 + 小さなグラデーションの映り込み)では金属度 1 の面が黒く見えたので、焼き込みで上限を付ける。色の焼き込みは Metallic を 0 にして行う(Cycles の diffuse の色の pass は金属で 0 になり黒く焼けた)。
10. **予算(モバイル)**: LOD0 ≤ 30,000 三角形(本体)、LOD1 ≤ 16,000、LOD2 ≤ 4,500、Material 1、メッシュ 4(LOD0・LOD1・LOD2・武器)、テクスチャ ≤ 1024²、GLB ≤ 2.8 MB(LOD2 を足した分、CP-7)。ゲームの距離の 1 体の三角形は LOD1 + 輪郭線と影の LOD2 + 武器で 35,000 以下(Human の上限)。`tests/unit/character-glb-asset.test.js` が GLB の実測を照合する。

11. **デザインの正本 = 承認済みの設定画**: 新メインは `art/characters/_concept/main-pattern-sheet.png`(Human 提供)を再現する。`docs/CHARACTERS.md` の外見(キャップ・紺のパーカー等)はレガシー衣装の仕様として残す。技術品質とデザイン再現度は分けて評価し(`.ai/reports/CHARACTER-PIPELINE-001-design-fidelity.md`)、全身でデザイン品質が合格するまで 8 職への横展開は始めない(Human の品質ゲート)。
12. **デザインの更新と衣服の作り方**: 正本は設定画 v2(`main-pattern-sheet-v2.png`)と、その後の Human の依頼 CHARACTER-DESIGN-REFINEMENT-001(顔・身体)・CHARACTER-CLOTHING-REBUILD-001(衣服を構造から作り直す「Urban Techwear × Fantasy Adventurer」、ダークオリーブ / チャコール / ダークブラウン / グレージュ / ガンメタル / 真鍮)。衣服は体と別の厚みのあるメッシュで作り、オーバーサイズの量は袖・ドロップショルダー・身頃の奥行き・襟/フードで出す(腕の休めの位置 x = ±0.30 の内側に身頃を収め、手が貫通しない)。ワイドパンツは内外の半径を分けた断面で左右の脚を重ねない。焼き込みは AO の届く距離 0.18・肌と目の AO の重み 0.45。

## Reason

- 依頼の最優先は「既存のモーション・戦闘・カメラを壊さず、Blender で造形した本格的なモデルにする」こと。骨格を新しくするとモーション(手続きの姿勢の表・足首の IK・視線)を全部移す必要があり、判定・タイミングの回帰の危険が大きい。ピボットの写しなら変更点は表示の層だけ。
- 層での非表示は、旧モデルの破棄・作り直しをしないので、切り替えが即時で戻せる(依頼「問題が発生した場合に戻せる」)。
- 1 枚のアトラスは描画回数を大きく減らし、iPhone 相当の性能と見た目の質(焼いた AO・法線)を両立する。

## Alternatives Considered

- **新しい骨格 + AnimationClip(Mixamo 等)へ移行**: モーションと判定のタイミングを全部作り直すことになる。依頼の「既存モーションを破壊しない」に反する。
- **GLB を部位ごとに分けて各ピボットの子に置く(剛体)**: 関節で割れる(肩・肘・膝の変形が出ない)。スキニングを採用。
- **レガシーの体を `.visible=false`**: 帽子・装飾などで `.visible` を使う既存コードの状態を壊す。層を採用。
- **Draco / meshopt 圧縮**: pip の bpy には Draco の共有ライブラリが無く、ゲーム側にもデコーダーが無い。JPEG(q90)のテクスチャで 2.8 MB に収まったので見送り(残課題)。

## Impact

- 追加: `src/core/character-rig.js`、`src/core/character-costume.js`、`src/render/character-glb.js`、`src/legacy/parts/20-character-costume.js`、`tools/blender/**`、`tools/character-pipeline/**`、`public/models/characters/warrior/warrior_main.glb`、`art/characters/warrior/warrior_main.blend`
- 変更(小さな接続だけ): `06-player-enemy.js`(buildPlayer の末尾で `attachCostume`、武器に `userData.weaponKey`)、`05-rendering-rig.js`(`renderScene` で `syncCostumes`、Debug Motion の数は描画の層を見る)、`18-face-preview.js`(描画前に `syncCostumes`)、`09-save-load.js` / `state.js` / `14-hud-boot.js` / `10-input.js` / `index.html`(衣装の選択・設定の行)、`render/character-shading.js`(役割 `atlas`)
- 設定の本番の項目が 12 → 13(「衣装」)。`tests/menu-character-layout.spec.js` の数を更新。

## Supersedes / amends

- `tests/menu-character-layout.spec.js` の「設定 12 項目」を 13 項目へ(衣装の行の追加。他の 12 項目の確認はそのまま)。

## Follow-up

- 残り 7 職(戦騎士・盗賊・バーサーカー・魔法使い・魔導士・弓師・鷹の目)の新メイン: `docs/CHARACTER_PIPELINE.md` §7 の手順(同じ骨格・同じパイプライン、職ごとに `tools/blender/characters/<id>.py`)。上位職は転身の装飾を GLB 側へ持つ衣装として追加する(今はレガシーへ戻す)。
- 表情(瞬き・口)はレガシーの目の差し替えに当たる仕組みが GLB に無い(残課題: シェイプキー / UV のずらし)。
