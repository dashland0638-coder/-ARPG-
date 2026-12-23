# 剣士 頭部・顔 ハンドオフ（3D アーティスト向け）

Human Decision 3 = B（CHARACTER-FACE-REBUILD-003 の後）：顔は人間の 3D アーティストが Blender で作り直す。プロシージャルな数値調整で顔を作る作業は終了した。

> **保留中（Human Decision 4 = C）**：アーティストか素材が決まるまで、顔の作業は再開しない。variant F は仮の顔。残っている問題と次の工程の要件は [`CHARACTER_FACE_NEXT_PHASE.md`](CHARACTER_FACE_NEXT_PHASE.md)。

## 1. 凍結したもの（変更しない）

- 体・衣装・プロポーション（5 頭身）・髪・装備・武器・骨格・モーション
- 承認時点：commit `680698c`。各パーツの三角形数を `art/characters/warrior/frozen-parts.json` に記録した
- `build_character.py` は、顔以外のパーツが1つでも変わると problem を出し、ビルドを失敗させる

## 2. アーティストが作るもの

| オブジェクト名 | 内容 | 必須 | ビルドでの扱い |
|---|---|---|---|
| `Head` | 頭部（頭蓋・額・頬骨・頬・鼻・口元・顎） | ○ | 肌のマテリアル。骨 `head` に剛体で付く |
| `EyeL` / `EyeR` | 目のパッチ（描いた目のテクスチャを貼る面） | ○ | UV レイヤー `eyeuv` を必ず持つ（u = 目頭→目尻、v = 下→上）。骨 `eyes` |
| `BrowL` / `BrowR` | 眉 | ○ | 眉のマテリアル。骨 `head` |
| `Mouth` | 口の線 | ○ | 口のマテリアル。骨 `head` |
| `EarL` / `EarR` | 耳 | 任意 | 肌のマテリアル。骨 `head` |

- 保存先：`art/characters/warrior/head/warrior_main_head.blend`（このファイルがあると、ビルドはプロシージャルな頭の代わりにこれを使う）
- 作業の出発点：`art/characters/warrior/head/warrior_main_head_handoff.blend`
  - `HEAD_EDIT`：上の 8 オブジェクト。**現在はプロシージャルな下書き（variant F）で、承認された顔ではない**。位置・大きさ・目の UV の配置だけを参考にする
  - `REFERENCE_FROZEN`：出荷中の髪と首（ロック済み）。新しい頭がこの髪の内側に収まることを確かめる
  - `GUIDES`：`head` 骨のピボット、頭の中心、5 頭身の頭頂と顎下の線、顔の参考画像
- 再出力：`python tools/blender/export_head_handoff.py warrior_main`

## 3. 技術的な約束

- 座標：Blender 座標のまま、ゲームでの位置に置く（ハンドオフファイルの下書きと同じ場所）。メートル単位。キャラクターは −Y を向く
- 保存前に Transform を適用する（回転・拡大 = 0 / 1）。モディファイアも適用する（ビルドが確認する）
- マテリアル：ビルドが役割ごとに付け直し、1 枚のアトラスに焼く。アーティストのマテリアルは使わない。肌の色・目のテクスチャはビルド側で決める
- UV：`Head` などの UV はビルドが自動で展開する。目だけは `eyeuv` を使う
- 三角形数：ゲーム全体の LOD0 の上限は 30,000（今は 29,898）
  - 顔パーツの合計は、今の 4,420 以内を目安にする（`Head` は約 3,000）
  - 超える必要があれば上限の変更を Human に相談する（`MAIN_COSTUMES.warrior.budget` とビルドの budget）
- 骨：頭部は `head`、目は `eyes` に剛体で付く。シェイプキーは今のゲームでは使わない
- 髪との関係：頭頂・後頭部は凍結した髪の内側に収める。額・こめかみの生え際は前髪に合わせる

## 4. デザインの目標

主な参考：`art/characters/_concept/face-quality-reference-6.png`（ピンクの髪のキャラクター）。補助：`-4.jpg`、`-5.jpg`。そのまま写さず、剣士のキャラクター性に合わせる。

- 少し誇張した、自然なアニメ調の顔
- 頬骨と頬のボリュームがはっきりしている
- 自然な顎の線と、形の整った顎先（小さすぎず尖りすぎない）
- 鼻筋が柔らかく、鼻先が自然な立体の鼻
- 表情が読める、正しい位置の目（眼窩とまぶたの中に収まる。側面から見て浮かない）
- 額・頬・鼻・口・顎のつながりが自然
- 卵形・カブ形の頭のシルエットにしない
- これまでの Reviewer の指摘も避ける：45° で頬が口の高さまで張る、額と後頭部が後ろに倒れたドーム、人中が長い

## 5. 組み込みの前に必要な画像

1. 髪なし：正面・45°・左側面・右側面
2. 髪あり：同じ 4 方向
3. ゲーム内（844×390）

画像の出し方（`warrior_main_head.blend` を置いた後）：

```bash
python tools/blender/build_character.py warrior_main --render <dir>                    # 全身
python tools/blender/render_turnaround.py art/characters/warrior/warrior_main.blend <dir> --head   # 頭部（髪あり）
SF_HEAD_ONLY=1 python tools/blender/build_character.py warrior_main --no-bake           # 髪なしの頭部だけ（確認用。後で元に戻す）
```

## 6. 組み込みと受け入れ

1. `warrior_main_head.blend` を置いてビルドする
   - problems が none であること（契約・凍結パーツ・予算）
   - report の `headSource` が `artist:...` になること
2. 上の画像を用意し、独立 Reviewer と Human（アートディレクション）が判定する。自動テストに通るだけでは合格にしない
3. Unit・Build・関連 E2E を実行し、PR の CI 全体を通す
4. PR #171 は Human の判断まで merge しない。variant F を最終の見た目として扱わない

ビルドの経路は確かめてある。ハンドオフファイルをそのまま `SF_ARTIST_HEAD` に渡すと、今の GLB と同じ三角形数・同じ容量で problems なしにビルドできる（往復の確認）。
