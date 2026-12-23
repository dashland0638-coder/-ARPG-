# CHARACTER-GLB-IMPORT-TEST-001: 外部生成 GLB の Blender 取り込み・既存剣士への適用検証

- 対象: `white_mesh 4.glb` / `white_mesh 5.glb`(外部の無料 3D 生成サービス製、Human 提供)
- デザイン基準: 剣士設定画 4 枚(`art/characters/_concept/swordsman-sheet-1..4.png`)。5頭身、セミリアル・ドール調、Urban Techwear × Fantasy Gear、ブラウン・チャコール系
- 範囲: **検証のみ**。本格的な再構築は別工程。ゲームのコード、出荷中の `public/models/characters/warrior/warrior_main.glb`、元 GLB は変更していない
- 画像: `.ai/reports/img/CHARACTER-GLB-IMPORT-TEST-001/`

## 結論

**方針 3「参考形状としてのみ利用」**。ただし white_mesh_4 の衣装シルエットは、リトポロジーで作り直すときの**形状ガイド**として価値が高い(方針 2 の「メッシュの流用」はしない)。

| 判断 | 理由 |
|---|---|
| そのまま活用(1)は不可 | UV・法線・マテリアル・テクスチャ・リグがどちらにも無い。40,000 三角形の三角形スープ。wm4 は 6.5頭身で 5頭身方針と合わない |
| メッシュ流用(2)も不可 | 仮適用 A/B/C は全部ゲームで動いたが、関節を曲げると上着が裂けて羽根状に飛び出す。ゲームの距離では表面のノイズが斑点に見える。wm5 の髪は自己交差した薄い殻で、予算内に減らせない(15k 三角形で停止) |
| 参考形状として有効(3) | wm4 のフード付き重ね着コート、ワイドクロップドパンツ、ブーツ、左腰の剣は設定画のシルエットに最も近い。wm5 の束の分かれた髪は設定画の髪の量感の参考になる |

ほかに、生成サービスの利用規約(商用利用、再配布)は**未確認**。参考以上に使う前に必ず確認する。

## STEP 1: Blender での解析

ツール: `tools/blender/external/glb_import_test.py analyse`(bpy 5.3.1、ヘッドレス)。元ファイルは `art/characters/warrior/external/originals/` に読み取り専用でコピーし、元のまま使った。

| 項目 | white_mesh_4 | white_mesh_5 |
|---|---|---|
| 内容 | 全身の剣士(剣つき) | 頭と髪の胸像(台座つき) |
| ファイル | 715,368 B | 681,500 B |
| 三角形 / 頂点 | 40,000 / 19,540 | 40,000 / 16,718 |
| 属性 | POSITION のみ(法線・UV・マテリアル・リグ・アニメーション無し) | 同左 |
| 元の寸法 (x×y×z) | 0.862 × 0.602 × 1.961 | 1.879 × 1.941 × 1.956 |
| 頭身 | 約 6.5(首の一番細い所 z 2.266 / 2.64) | 頭のみ |
| 非多様体辺 / 穴 / 孤立頂点 / 縮退面 / 重複頂点 / 反転面 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 |
| 自己交差する面の組 | 210 | **5,910** |
| 島の数 | 1 | 1 |
| 辺長の中央値(ゲームの身長 2.64 に合わせた時) | 25.8 mm | 61.8 mm |

所見:

- どちらも水密な単一メッシュ。ただし生成メッシュ特有の均一な三角形で、エッジフローは無い。関節にループも無い。
- wm4:
  - 衣装の構成は設定画に近い: フード、重ね着の上着、ワイドパンツ、ブーツ、ポーチ、剣。
  - 頭が小さい(約 6.5頭身)。
  - 顔は前髪の下でぼやけ、目・鼻・口の形が無い。
  - 腕はやや A ポーズ。
- wm5:
  - 髪は束が細かく分かれ、設定画の量感がある。
  - 顔は写実寄りで下顔が長く、設定画の顔とは違う。
  - 髪の束は厚みの無い殻が重なっている(自己交差 5,910)。

## STEP 2: 比較レンダリング

カメラ(正射影)、ライト 3 灯、表示の縮尺は全モデルで統一した。各モデルは別々のクリーンなシーンで描いている(同名ノードの混在を避けるため)。

| 画像 | 内容 |
|---|---|
| `00-concept-vs-models.jpg` | 設定画 1 / 現行ゲーム / wm4 / 仮適用 C |
| `01..04-body-{front,side,back,q45}.jpg` | 全身: 現行ゲーム vs wm4 |
| `05..08-head-{front,q45,side,back}.jpg` | 頭部: 現行ゲーム vs wm4 vs wm5 |
| `09..12-wire-*.jpg` | ワイヤーフレーム(全身・頭部、正面・側面) |

![concept vs models](img/CHARACTER-GLB-IMPORT-TEST-001/00-concept-vs-models.jpg)
![body front](img/CHARACTER-GLB-IMPORT-TEST-001/01-body-front.jpg)
![body side](img/CHARACTER-GLB-IMPORT-TEST-001/02-body-side.jpg)
![body back](img/CHARACTER-GLB-IMPORT-TEST-001/03-body-back.jpg)
![body 45](img/CHARACTER-GLB-IMPORT-TEST-001/04-body-q45.jpg)
![head front](img/CHARACTER-GLB-IMPORT-TEST-001/05-head-front.jpg)
![head 45](img/CHARACTER-GLB-IMPORT-TEST-001/06-head-q45.jpg)
![head side](img/CHARACTER-GLB-IMPORT-TEST-001/07-head-side.jpg)
![wire body](img/CHARACTER-GLB-IMPORT-TEST-001/09-wire-body-front.jpg)
![wire head](img/CHARACTER-GLB-IMPORT-TEST-001/11-wire-head-front.jpg)

## STEP 3: 仮適用(試作のみ、本採用ではない)

ツール: `tools/blender/external/build_trial.py A|B|C`。

- 出荷中の剣士 GLB を読み込み、骨格 `SF_Humanoid_L1`(16 関節)・武器・LOD 構成はそのまま使う。
- 出力先は git 管理外の `art/characters/warrior/external/trials/` だけ。`public/` と `originals/` への書き込みはスクリプトが拒否する。
- 既存モデルのバックアップは git の履歴(出荷 GLB は無変更)。

| 試作 | 作り方 | LOD0 / LOD1 / LOD2 三角形 | GLB |
|---|---|---|---|
| A: wm4 を使用 | wm4 を身長 2.64 に合わせ、28,500 に削減。ゲームの体からウェイトを転写。仮の粘土マテリアル | 28,500 / 15,000 / 4,300 | 1,860,072 B |
| B: wm5 を使用 | ゲームの体から頭(head 重み > 0.5 の 6,518 頂点)を外し、wm5 の頭を顎・鼻先・頭頂に合わせて載せる(頭ボーンに固定) | 28,499 / 15,000 / 4,300 | 2,158,856 B |
| C: 組み合わせ | wm4 の体から頭を外し、5頭身になるよう 0.9245 倍。wm5 の頭を載せる。ウェイト転写 | 28,500 / 14,998 / 4,300 | 1,861,936 B |

- 武器は 3 案とも 1,306 三角形。
- 3 案ともゲームの予算(LOD0 ≤ 30k、LOD1 ≤ 16k、LOD2 ≤ 4.5k、GLB ≤ 2.8 MB)には収まった。
- 頭身・骨格・モーション・当たり判定は変えていない。当たり判定はゲーム側のパラメータで、GLB に依存しない。
- 限界:
  - wm5 の頭は削減が約 15k で止まる(薄い殻と自己交差のため)。B と C では頭だけで予算の半分を使う。
  - LOD は voxel リメッシュで作り直したため形が崩れる。
  - 元 GLB には色が無いので、A と C は粘土色のみ。B の髪は肌のテクセルが割り当てられ、ピンクに写る。

![trial front](img/CHARACTER-GLB-IMPORT-TEST-001/13-trial-front.jpg)
![trial 45](img/CHARACTER-GLB-IMPORT-TEST-001/14-trial-q45.jpg)
![trial side](img/CHARACTER-GLB-IMPORT-TEST-001/15-trial-side.jpg)
![trial back](img/CHARACTER-GLB-IMPORT-TEST-001/16-trial-back.jpg)

### 関節の変形(Blender でポーズ)

ツール: `tools/blender/external/pose_check.py`。右腕を前に上げて肘を曲げ、左脚を前に出して膝を曲げ、腰をひねった。

![pose front](img/CHARACTER-GLB-IMPORT-TEST-001/17-pose-front.jpg)
![pose side](img/CHARACTER-GLB-IMPORT-TEST-001/18-pose-side.jpg)

- 現行ゲーム: 破綻なし。
- A / C:
  - 上着の裾と袖の布が近い骨のウェイトに引っ張られ、羽根状に裂けて飛び出す。
  - 剣も体の一部として腕に引きずられる(武器が分離していないため)。
  - 布・体・剣が 1 枚のメッシュなので、ウェイトを手で直しても解決しない。
- B: Blender では体は現行のまま問題なし。頭は固定なので変形はしないが、髪の量が多すぎて肩と干渉する。
- ただし B はゲーム内(19・20)で上着がほぼ黒く写る。Blender(13・17)では現行と同じ緑。頭を結合した体から LOD1 を作り直した際の UV か法線の崩れとみられるが、原因は調べていない(試作の不具合として記録のみ)。

## STEP 4: Three.js での仮配置

ツール: `tools/character-pipeline/trial-costume-shots.mjs`。

- ゲームのコードは変えていない。ブラウザ内で `warrior_main.glb` の要求を試作 GLB に差し替えた(Playwright `page.route`)。
- 画面は 844×390(iPhone 相当の横画面)、DPR 2。
- カメラはゲームのカメラを `camYaw` で回して正面・斜め・側面・背面を撮った。
- 4 体とも衣装の読み込みは `ready`。新メイン衣装として有効で、失敗なし、ページエラー 0(各回の結果: `img/CHARACTER-GLB-IMPORT-TEST-001/ingame-results.json`)。
- 既存のモーション(待機・歩行・走行・攻撃・回避)はそのまま再生された(同じ骨と回転中心)。

![in-game sheet](img/CHARACTER-GLB-IMPORT-TEST-001/19-ingame-sheet.jpg)
(19 の行: 現行 / A / B / C。列: 正面、斜め 45°、側面、背面、歩行、走行、攻撃、回避)

![in-game zoom](img/CHARACTER-GLB-IMPORT-TEST-001/20-ingame-zoom.jpg)

(20: 主人公の拡大。左から 現行 正面、A 正面、B 正面、C 正面、A 歩行、C 攻撃)

### 描画負荷(844×390、DPR 2、CPU 4 倍スロットル、30 フレーム平均)

| モデル | プレイヤーの三角形(表示中 LOD) | ドローコール | 画面全体の三角形 | フレーム時間 |
|---|---|---|---|---|
| 現行 | 10,457 | 35 | 26,677 | 163.4 ms |
| A | 16,346 | 35 | 35,320 | 155.1 ms |
| B | 16,346 | 35 | 34,690 | 181.7 ms |
| C | 15,773 | 35 | 32,926 | 178.3 ms |

- ドローコールは変わらない(1 マテリアル)。
- ゲームの距離で使う LOD1 は、現行の 9,111 に対し試作は約 15,000 で、三角形が 5〜6 千増える。
- フレーム時間はソフトウェア描画(swiftshader)の値で誤差が大きく(DPR 1 の別測定でも ±10 ms ぶれ、A が現行より速く出ている)、**判断材料にならない**。確かな指標は三角形の増加(LOD1 で +5〜6 千)で、実機ではこの分が効く。

## STEP 5: 評価

| 項目 | wm4(A) | wm5(B) | 組み合わせ(C) | 現行 |
|---|---|---|---|---|
| 顔の品質 | ✕ 目鼻口の形が無い | △ 造形はあるが写実寄りで設定画と違う。ゲームの距離では読めない | △(wm5 と同じ) | △ 仮の顔(Variant F、未承認) |
| 頭部の立体感 | △ | ○ | ○ | △ |
| 体型 | ✕ 6.5頭身 | ○(現行の体) | △ 縮めて 5頭身に近いが胴が短い | ○ 5頭身 |
| シルエット | ○ 設定画に最も近い | △ 髪が大きすぎる | ○ 全体では最も設定画に近い | △ |
| 衣装の再現 | ○ 形のみ(色・素材・UV 無し) | (現行の衣装) | ○ 形のみ | △ |
| メッシュ品質 | △ 水密だが三角形スープ、自己交差 210 | ✕ 自己交差 5,910、削減不可 | ✕ | ○ |
| リグ適合 | ✕ 転写ウェイトでは布と剣が裂ける | ○ 頭は固定 | ✕ | ○ |
| モーション適合 | △ 再生はするが、歩行・攻撃で上着が裂け、足が塊になる | ○(ただしゲーム内で上着が黒く写る) | △ | ○ |
| iPhone 相当の負荷 | △ LOD1 +6k | △ | △ | ○ |
| ゲームでの見え方 | ✕ 表面のノイズが輪郭線と重なり斑点に見える | △ | ✕ | ○ |

### 設定画に近づけられるか(最重要の問い)

- **形の方向性**は近づけられる。wm4 + wm5(試作 C)の正面のシルエットは、現行モデルより設定画に近い(`00-concept-vs-models.jpg`)。
- **そのままのメッシュでは近づけられない**。設定画が求めるもの(PBR 4〜6 マテリアル、2K テクスチャ、髪 4〜6k、体 18〜24k、既存骨格でのスキニング)はどれも元 GLB に無い。色・素材・顔・関節の変形はすべて作り直しになる。
- したがって外部 GLB の役割は「Blender でリトポロジーするときの下敷き(形状ガイド)」に限るのが妥当。

## 次の工程の提案(別タスク、要承認)

CHARACTER-REBUILD-006(仮): wm4 の衣装シルエットを下敷きに、剣士の衣装を作り直す。

1. 生成サービスの利用規約を Human が確認する(参考形状として使う場合も)。
2. wm4 を 5頭身に合わせた参照オブジェクトとして Blender に置き、既存の手続き生成の体・衣装を寄せていく。メッシュは流用しない。
3. 上着・パンツ・髪を独立した部品として、エッジループ付きでリトポロジーする。
4. 剣は武器ノードとして分離する。
5. 素材を設定画の 4〜6 マテリアル構成に分けるかは、1 マテリアル方針(ドローコール)との比較で決める。
6. 顔は CHARACTER-FACE-REBUILD-005 で扱う(凍結中のまま)。

## 追加・変更したファイル

| ファイル | 内容 |
|---|---|
| `tools/blender/external/glb_import_test.py` | 解析(寸法・メッシュ品質・断面)と統一条件の比較レンダリング |
| `tools/blender/external/build_trial.py` | 仮適用 A/B/C の作成(trials/ 以外への書き込みを拒否) |
| `tools/blender/external/pose_check.py` | 骨を曲げた状態のレンダリング |
| `tools/character-pipeline/trial-costume-shots.mjs` | ゲーム内での差し替え撮影と負荷測定(ゲームコード無変更) |
| `art/characters/warrior/external/originals/*.glb` | 元 GLB の読み取り専用コピー |
| `art/characters/warrior/external/README.md` | 外部 GLB の扱い(検証のみ、規約未確認) |
| `art/characters/_concept/swordsman-sheet-1..4.png` | 設定画 |
| `.gitignore` | `art/characters/warrior/external/trials/` を管理外に |

変更していないもの: ゲームのコード(`src/`)、`public/models/`、出荷中の剣士 GLB、既存衣装、骨格、モーション、当たり判定、PR #171 の状態(draft、未マージ)。

## 再現手順

```sh
PY=<bpy を入れた python>
O=art/characters/warrior/external/originals
# STEP 1 解析
$PY tools/blender/external/glb_import_test.py analyse $O/*.glb --out OUT
# STEP 2 比較(01-04 全身、05-08 頭部、09-12 ワイヤー)
$PY tools/blender/external/glb_import_test.py render $O/white_mesh_4.glb --with-game --out OUT --prefix body-
$PY tools/blender/external/glb_import_test.py render $O/white_mesh_4.glb $O/white_mesh_5.glb --with-game --head --out OUT --prefix head-
$PY tools/blender/external/glb_import_test.py render $O/white_mesh_4.glb --with-game --wire --views front,side --out OUT --prefix wire-body-
$PY tools/blender/external/glb_import_test.py render $O/white_mesh_4.glb $O/white_mesh_5.glb --with-game --head --wire --views front,side --out OUT --prefix wire-head-
# STEP 3 仮適用(13-16)と関節(17-18)
for v in A B C; do $PY tools/blender/external/build_trial.py $v; done
T=art/characters/warrior/external/trials
$PY tools/blender/external/glb_import_test.py render $T/trial_A.glb $T/trial_B.glb $T/trial_C.glb --with-game --out OUT --prefix trial-
$PY tools/blender/external/pose_check.py OUT public/models/characters/warrior/warrior_main.glb $T/trial_A.glb $T/trial_B.glb $T/trial_C.glb
# STEP 4 ゲーム内(19-20 と ingame-results.json の元)
npx vite --port 5173 &
node tools/character-pipeline/trial-costume-shots.mjs --label game --out OUT
for v in A B C; do node tools/character-pipeline/trial-costume-shots.mjs --label $v --glb $T/trial_$v.glb --out OUT; done
```

00(設定画との並び)、19・20(ゲーム内の一覧と拡大)は、上の出力画像を PIL で並べただけの合成画像(スクリプト化していない)。
