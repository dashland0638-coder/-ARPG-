# 3D 生成の入力素材とブリーフ(7職)

CHARACTER-REBUILD-005 Phase B。剣士と同じく、外部の画像→3D 生成サービスで作った GLB を Blender で取り込み、
剣士の工程(`tools/blender/rebuild/wm4_reuse.py` = 体・衣装、`wm5_hair.py` = 頭・髪)で骨格・寸法・予算に合わせる。

- 職ごとに **2 モデル**: ① 体・衣装(全身)、② 頭・髪(胸から上)。剣士の white_mesh_4 / white_mesh_5 と同じ分け方。
- 入力画像は 8職一覧(`art/characters/_concept/main-pattern-sheet-v2.png`)から切り出し、背景を無地にして拡大したもの
  (`tools/character-pipeline/gen_inputs.py`)。元の絵が小さい(全身で約 200×400 px)ので、生成サービス側で細部は補われる。
  **設定画と違う形が出たら採用しない**(設定画が正本、DEC-058)。
- 色は生成物から使わない(剣士と同じく、色・素材はこちらで UV とテクスチャを作る)。白い形状だけでよい。

## iPhone での手順

1. 下の表の画像リンクを開き、長押し →「"写真"に保存」。
2. 生成サービスの「画像から3D」に保存した画像を入れ、同じ行の指示文(コードブロック)をコピーして貼る。
   指示文の欄が無いサービスなら画像だけでよい。
3. 設定: 可能なら **テクスチャ無し / 白いメッシュ**、ポリゴン数は中〜高、対称化は OFF(左右非対称の装備があるため)、
   A ポーズ / T ポーズ化は OFF(設定画の立ち姿のまま)。
4. GLB をダウンロードし、ファイル名を `<職>_body.glb` / `<職>_head.glb` にしてこのセッションに送る。
5. 商用利用・再配布の規約はサービスごとに違う。ゲームに組み込む前に規約を確認する(剣士の GLB も未確認のまま)。

受け取った GLB は `art/characters/<職>/external/originals/` に読み取り専用で置き、元ファイルは変更しない。

## 共通の指示(各指示文に含めてある)

- stylized anime game character, about 5.5 heads tall (large head, long legs as drawn)
- keep the exact silhouette, layers and proportions of the image; do not add or remove gear
- separate thick cloth layers (coat, inner, pants) with real thickness, not painted on
- clean closed mesh, no background, no base or ground plate

---

## 1. 戦騎士 warknight(最初に作る)

設定画の要点: 金髪の短い癖毛。高い立ち襟の黒い上着の上に、白地に金の縁取りの **大きな肩当て一体のケープ**(横と後ろはふくらはぎの下まで)。
腰のベルトから前後に下がる **すねまでの長い紺のタバード(金の紋章入り)** と、両脇の白い前掛け状の垂れ布。
膨らんだ黒いパンツを膝下で絞り、**白い金属の脛当て付きの重いブーツ**。黒い手甲。剣士より肩幅が広く、防御的な四角いシルエット。

**設定画の中の食い違い(Human の判断待ち)**: 大きい全身の絵は **すねまでの紺のタバード + ふくらはぎの下までの大きなケープ**。
小さい三面図(`turnaround.png`)は **膝丈の白いタバード + 短い白のケープ(脇に膝あたりまでの暗い色の垂れ)** で、丈も色も違う。
指示文は大きい全身の絵に合わせてある(三面図より大きく、細部が多いため)。三面図を正とする場合は、
① の指示文の `A long heavy tabard hangs from the belt to the shins` を `A knee-length white tabard hangs from the belt`、
`the cape falls to the lower calves at the sides and back` を `a short white capelet over dark side panels that hang to about the knee` に変えて使う。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/warknight/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/warknight/gen-inputs/head.png) |
| 参考(顔) | [face-ref.png](../art/characters/warknight/gen-inputs/face-ref.png) |
| 参考(正面・側面・背面) | [turnaround.png](../art/characters/warknight/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy war knight, about 5.5 heads tall, standing as in the image. Broad square shoulders with a large cape that has built-in shoulder plates and a high stand-up collar; the cape falls to the lower calves at the sides and back. Dark fitted jacket underneath, wide belt at the waist. A long heavy tabard hangs from the belt to the shins at front and back, with side apron flaps. Puffy wide trousers gathered below the knee. Heavy boots with armored shin guards and knee plates. Armored gloves. Keep the exact silhouette, layers and proportions of the image; do not add weapons or extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young man, head and shoulders as in the image. Short tousled hair made of clear thick separate locks, slightly messy on top, short at the nape, locks falling over the forehead, ears visible. Calm face with large anime eyes, small nose, small mouth. High stand-up collar and the top of a shoulder cape. Keep the hair silhouette from the front, side and back. Clean closed mesh, no base, no background.
```

## 2. 盗賊 thief

設定画の要点: 黒髪の **高いポニーテール**、紫のスカーフを首に巻き、片側に流れる **ぼろぼろの紫のショートマント**。
短い黒のトップでお腹が見える。ベルトとホルスターが何本も交差。膨らんだ黒いパンツを膝下で絞り、紐のブーツ。軽く細いシルエット。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/thief/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/thief/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/thief/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/thief/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy thief, about 5.5 heads tall, slim and agile, standing as in the image. Short cropped top with bare midriff, a scarf wrapped around the neck, and a short tattered asymmetric cape flowing to one side. Several crossing belts with holsters and pouches on the hips and thighs. Wide puffy trousers gathered below the knee, laced boots. Fingerless gloves. Keep the exact silhouette, layers and proportions of the image; do not add weapons or extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young woman, head and shoulders as in the image. Long dark hair tied in a high ponytail made of thick separate locks, side bangs framing the face, a few loose strands. Sharp calm face with large anime eyes, small nose, small mouth. A thick scarf wrapped around the neck. Keep the ponytail silhouette from the side and back. Clean closed mesh, no base, no background.
```

## 3. バーサーカー berserker

設定画の要点: 赤い **逆立った荒い髪**。肩を覆う **大きな毛皮の襟**、袖の無い上着で太い腕が出る。
赤と黒の **ぼろぼろの長い腰布が何枚も重なる**。巨大な手甲。膨らんだパンツと重いブーツ。最も重く荒々しいシルエット。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/berserker/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/berserker/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/berserker/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/berserker/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy berserker, about 5.5 heads tall, heavy and muscular, standing as in the image. A large fur collar covering both shoulders, a sleeveless leather vest with straps, bare strong arms with huge armored gauntlets. Several layers of long tattered cloth panels hanging from the belt to below the knees. Wide trousers and heavy buckled boots. Keep the exact silhouette, layers and proportions of the image; do not add weapons or extra gear. Cloth and fur layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young man, head and shoulders as in the image. Wild spiky hair swept up and back in thick separate locks, a few locks over the forehead. Fierce face with large sharp anime eyes, small nose, small mouth. A big fur collar around the shoulders. Keep the hair silhouette from the front, side and back. Clean closed mesh, no base, no background.
```

## 4. 魔法使い mage

設定画の要点: **つばの広いとんがり帽子**(金の帯と飾り)。銀髪の **長い髪**、丸眼鏡。
青緑の長いローブに白い大きな袖と肩掛け、腰に本やポーチ。手にランタン付きの杖。ローブの裾からブーツ。柔らかく知的なシルエット。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/mage/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/mage/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/mage/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/mage/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy mage girl, about 5.5 heads tall, standing as in the image. Long robe reaching below the knees with a layered short shoulder cape and wide bell sleeves, a belt with a book and pouches. Boots under the robe hem. She holds a staff with a hanging lantern. Do not include the hat or the hair in this model (body and costume only, head may be simple). Keep the exact silhouette, layers and proportions of the image; do not add extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪(帽子込み)
```
3D bust of a stylized anime young woman, head and shoulders as in the image. A large wide-brimmed pointed witch hat with a band and a bent tip. Long straight silver hair falling over the shoulders in thick separate locks, bangs under the brim. Round glasses, large gentle anime eyes, small nose, small mouth. Keep the hat brim thick and the hair silhouette from the side and back. Clean closed mesh, no base, no background.
```

## 5. 魔導士 sorcerer

設定画の要点: 銀白の短めの髪。紫と黒の **重ね着の長いローブ**、肩に金縁の大きな肩掛け。
腰から前に **長い垂れ布(金の紋様)**、リングや鎖の装身具。裾が不揃い。魔法使いより縦長で威厳のあるシルエット。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/sorcerer/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/sorcerer/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/sorcerer/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/sorcerer/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy sorcerer, about 5.5 heads tall, tall dignified silhouette, standing as in the image. Layered long robes with an uneven hem reaching the ankles, a large ornate shoulder mantle, a high collar. A long decorated front panel hanging from the belt, hanging rings and chains on the belt. Boots under the robe. Keep the exact silhouette, layers and proportions of the image; do not add weapons or extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young man, head and shoulders as in the image. Short slightly messy silver-white hair in thick separate locks, longer at the sides, locks over the forehead. Cool calm face with large narrow anime eyes, small nose, small mouth. High collar and ornate shoulder mantle. Keep the hair silhouette from the front, side and back. Clean closed mesh, no base, no background.
```

## 6. 弓師 archer

設定画の要点: 金髪を **後ろで小さく束ねた髪**。オリーブ色の **フード付きマント**(片側が長い)、
背中に矢筒(矢羽が肩の上に見える)。白いシャツに革のベスト、膨らんだ茶色のパンツを膝で絞り、紐のブーツ。手に長い弓。軽快で機能的。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/archer/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/archer/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/archer/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/archer/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy archer, about 5.5 heads tall, light and agile, standing as in the image. A hooded asymmetric cloak, longer on one side, hood down. A quiver of arrows on the back with fletching above the shoulder. Shirt with a leather vest and straps, a belt with pouches. Puffy trousers gathered at the knee, laced boots. Holding a long bow. Keep the exact silhouette, layers and proportions of the image; do not add extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young person, head and shoulders as in the image. Blond hair tied in a small bun or short tail at the back, thick separate locks, side locks framing the face, bangs over the forehead. Calm face with large anime eyes, small nose, small mouth. Lowered hood around the neck. Do not include the arrows. Keep the hair silhouette from the side and back. Clean closed mesh, no base, no background.
```

## 7. 鷹の目 hawkeye

設定画の要点: 黒髪の短い癖毛に **額のゴーグル**。肩に **羽根飾りの付いたケープ**、紺と青緑の長いコート(前が開く)。
多数のベルトとポーチ、膝下で絞ったパンツと装甲付きのブーツ。弓師より重装で精密な印象。

| 用途 | 画像 |
|---|---|
| ① 体・衣装 | [body.png](../art/characters/hawkeye/gen-inputs/body.png) |
| ② 頭・髪 | [head.png](../art/characters/hawkeye/gen-inputs/head.png) |
| 参考 | [face-ref.png](../art/characters/hawkeye/gen-inputs/face-ref.png) / [turnaround.png](../art/characters/hawkeye/gen-inputs/turnaround.png) |

① 体・衣装
```
Full-body 3D model of a stylized anime fantasy hawk-eye ranger, about 5.5 heads tall, standing as in the image. A shoulder cape with a feathered trim on one shoulder, a long open coat with split tails reaching the shins. Many belts, straps and pouches on the chest and hips. Trousers gathered below the knee, boots with armored shin plates. Gloves. Keep the exact silhouette, layers and proportions of the image; do not add weapons or extra gear. Cloth layers must be separate with real thickness. Clean closed mesh, no base, no background.
```

② 頭・髪
```
3D bust of a stylized anime young man, head and shoulders as in the image. Short messy dark hair in thick separate locks with goggles pushed up on the forehead. Focused face with large sharp anime eyes, small nose, small mouth. A feathered shoulder cape. Keep the hair and goggles silhouette from the front, side and back. Clean closed mesh, no base, no background.
```

---

## 受け取った後の工程(こちらで行う)

1. 元 GLB を読み取り専用で保存し、sha256 を記録。
2. 部位解析(`white_mesh_4-parts` と同じ方法)と設定画の重ね合わせで、設定画と違う箇所を報告。
3. 職ごとの骨格仕様(設定画の頭身・関節位置)を作る。剣士の DEC-059 と同じ測り方。
4. 体・衣装を骨格に合わせて取り込み、頭・髪を顔の共通基盤(Phase C の表情ボーン)に合わせる。
5. 予算: 剣士と同じ(LOD0 30,000 三角形、GLB 2.8 MB、マテリアル 1)。
6. 正面・45°・側面・背面を設定画と並べ、独立レビュー → iPhone 17 のテスト URL で確認。本番の差し替えは承認待ち。
