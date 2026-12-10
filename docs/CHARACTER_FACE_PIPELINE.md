# 剣士の顔：内製制作パイプライン（CHARACTER-FACE-PIPELINE-001）

顔のモデルを、外部への発注やサービスを使わずにプロジェクトの中で作り、直し、確かめるための環境。

- 道具：`tools/blender/face/face_work.py`
- 作業場所：`art/characters/warrior/head/work/`
- 造形の課題と合格条件：[`CHARACTER_FACE_MODELING_SPEC.md`](CHARACTER_FACE_MODELING_SPEC.md)
- この工程で顔の形は変えていない。variant F は仮の顔のまま（[`CHARACTER_FACE_NEXT_PHASE.md`](CHARACTER_FACE_NEXT_PHASE.md)）

## 1. 制作環境（2026-12-10 に調べた結果）

| 項目 | 結果 |
|---|---|
| Blender 本体（GUI・`blender` コマンド） | このクラウド環境には**無い**。インストールもしていない |
| Blender の Python モジュール | `bpy 5.3.1`（Python 3.13、pip）。`tools/blender/requirements.txt` で入れる。本体と同じ API |
| `.blend` の読み込み・複製・保存 | できる |
| 複数角度のレンダリング | Cycles（CPU）でできる。8 方向 640 px で約 12 秒 |
| 寸法・頂点数・ポリゴン数・オブジェクト構成 | 取得できる（`info`） |
| GLB / FBX の書き出し | どちらもできる（`export`）。ゲームが読むのは GLB だけ |
| ゲームのモデルとの比較 | できる。出荷中の GLB を同じカメラで描く（`render <glb>`） |
| 使えないもの | EEVEE・Workbench（GPU と EGL が無いため）。Draco 圧縮（pip の bpy に無い。使っていない） |

手でのスカルプトには、GUI の Blender 5.3 が要る。手元の PC で使う場合も、同じスクリプトをそのまま使える（§2）。

## 2. 準備と実行

```bash
# 1 回だけ：Blender の Python モジュール（GUI 無し）
python3.13 -m venv .venv-blender && .venv-blender/bin/pip install -r tools/blender/requirements.txt
PY=.venv-blender/bin/python
F=tools/blender/face/face_work.py

# GUI の Blender 5.3 で動かす場合（画像の一覧や比較の画像には Pillow が要る）
blender --background --python $F -- info v001
```

| コマンド | 内容 | bpy |
|---|---|---|
| `python3 $F verify` | 原本のチェックサムと、各作業版の状態（作成後に編集したか）を確かめる | 不要 |
| `python3 $F list` | 作業版の一覧 | 不要 |
| `$PY $F new <名前> [--from vNNN] [--note ...]` | 原本（または作業版）を複製して新しい作業版を作る | 要 |
| `$PY $F info <対象>` | 顔の計測 → `metrics.json` と横顔・正面の輪郭の図 `profile.png` | 要 |
| `$PY $F render <対象> [--hair] [--shade clay\|material]` | 8 方向の画像と一覧（`sheet.jpg`） | 要 |
| `$PY $F compare <A> <B> [--hair]` | A と B を同じカメラで描き、並べた画像・差分の画像・輪郭の重ね図・計測の差の表を出す | 要 |
| `$PY $F check <対象>` | ゲームへの組み込みの約束と予算を確かめる（組み込みはしない） | 要 |
| `$PY $F package <版>` | 組み込み用の綺麗な `.blend` を版のフォルダの `deliver/` に作る | 要 |
| `$PY $F export <対象> --out <file.glb\|.fbx>` | 顔パーツだけを書き出す（形式の確認用） | 要 |

`<対象>` に指定できるもの：

- 作業版の番号（`v001`）
- 作業版のフォルダ名
- `.blend` のパス
- `render` だけ：`.glb` のパス

## 3. 原本の保護

| 仕組み | 内容 |
|---|---|
| 原本 | `art/characters/warrior/head/warrior_main_head_handoff.blend`。チェックサムを `art/characters/warrior/head/originals.json` に記録した |
| 書き込み先の制限 | `face_work.py` は、リポジトリの中では `work/` の下にしか書かない。原本・`originals.json`・組み込みの入口（`warrior_main_head.blend`）・`public/` への書き込みは拒否する |
| 複製前の確認 | `new` は複製の前に原本のチェックサムを確かめ、違っていたら止まる |
| 作業版 | `work/vNNN-<名前>/` に `head.blend` と `manifest.json` を置く。manifest には親・親のチェックサム・作成時の git commit・作成時のチェックサム・メモを記録する |
| 履歴 | `work/HISTORY.jsonl` に作業版を作るたびに 1 行追加する。`.blend` と manifest は git で追う |
| 単体テスト | `tests/unit/character-face-pipeline.test.js` が CI で確かめる。内容は次の 3 つ：原本のチェックサムが変わっていない、各作業版の親が原本か前の作業版、`public/` に `.blend` が無い |
| git で追わないもの | 作り直せる出力（`renders/`・`compare-*/`・`deliver/`・`*.blend1`）。`work/.gitignore` で除外している |

注意：`tools/blender/export_head_handoff.py` を実行すると原本が上書きされる。その後は `verify` と単体テストが失敗する。意図した更新なら `register-original --force --reason "<理由>"` で記録し直す。前の記録と理由は `originals.json` の `history` に残り、git の差分で見える。

`FACE_WORK_ROOT` で作業場所を変えられるのは、リポジトリの外（試験用）だけ。リポジトリの中では `work/` 以外を指定すると止まる。パスは実体（シンボリックリンクを解いたもの）で比べる。

戻し方：

- 作業版はフォルダごと残る。どの版からでも `new --from vNNN` で枝分かれできる
- 原本は一度も書き換えない

## 4. 作業の手順

1. `python3 $F verify` で原本を確かめる
2. `$PY $F new <名前> --from <元の版> --note "<この版で何をするか>"`
3. `work/vNNN-<名前>/head.blend` を Blender の GUI で開いて造形する（§5）
4. `$PY $F info vNNN` と `$PY $F render vNNN`（必要なら `--hair`）
5. `$PY $F compare v<前> vNNN`。画像（髪なし → 髪あり）で判断し、数値は補助に使う
6. `$PY $F check vNNN`
7. 合格するまで 2〜6 を繰り返す。版は消さずに増やす
8. 組み込みは別の工程（§7）。`package` の出力を組み込みの入口にコピーするのは、レビューに合格した後だけ

## 5. 作業版のシーンの構成（`new` が整える。形は変えない）

| コレクション | 中身 | 扱い |
|---|---|---|
| `HEAD_EDIT` | `Head`・`EyeL`・`EyeR`・`BrowL`・`BrowR`・`Mouth`・`EarL`・`EarR` | 造形する対象。パーツごとに別のオブジェクトなので、目・眉・口を独立して直せる |
| `REFERENCE_FROZEN/REF_HAIR` | 出荷中の髪（32 個） | 選択不可。目のアイコンで表示を切り替えて、髪あり・なしを確かめる |
| `REFERENCE_FROZEN/REF_NECK` | 首 | 選択不可。首との接続を確かめる |
| `GUIDES` | 頭の骨のピボット、頭の中心、5 頭身の頭頂と顎下の線、参考画像 | 選択不可 |
| `FACE_CHECK` | 正面・左右 45°・左右 90°・背面・上・下の正投影カメラ（`CAM_*`）と 4 灯の照明 | GUI では Numpad 0 でアクティブカメラを見る。組み込みには含まれない |

`Head` には部位の頂点グループ（`region_forehead`・`temple`・`orbit`・`cheekbone`・`cheek`・`nose`・`mouth`・`jaw`・`chin`・`skull`）を付けた。

- 編集モードで部位をすばやく選ぶための目安で、境界は大まかに決めている
- `package` で取り除く

ハンドオフの原本で見つかったこと（原本はそのまま残し、作業版で整理した）：

- `BrowL`・`BrowR`・`Mouth` が `HEAD_EDIT` ではなくシーンの直下にあった
- 髪の `HairCap` がシーンの直下にあり、選択不可は付いていたがコレクションのロックの外だった

## 6. 検証の方法

### 画像（判定の主役）

| 種類 | 出力先 | 内容 |
|---|---|---|
| 髪なし・クレイ | `renders/nohair/` | 頭と耳と首を灰色の粘土の材質にし、目・眉・口だけ元の材質で描く。形の判断用 |
| 髪あり・材質 | `renders/hair-material/` | ゲームと同じ並びの見た目 |
| ゲームの GLB | `--out` で指定 | 出荷中のモデルを同じカメラで描く。顔と衣装・髪の関係を確かめる |
| 比較 | `compare-vA-vs-vB/` | A・B・差分を角度ごとに 1 行で並べる。輪郭の重ね図と計測の差の表も出す |

- カメラは正投影で、角度ごとに同じ位置・同じ倍率。版をまたいでも画像を重ねて比べられる
- 角度の名前：`r` = +X 側のカメラ（`EyeR`・`EarR` の側）、`l` = −X 側（`EyeL` の側）

### 数値（`metrics.json`、画像の補助）

| 項目 | 内容 |
|---|---|
| 寸法 | 頭の高さ・前後の奥行き（鼻を含む `head_depth_incl_nose`、眉より上の頭蓋 `skull_depth_above_brows`）・正面の幅（最大・頬骨・目・口・顎）・眉から顎下までの高さ |
| 横顔（x = 0） | 鼻先・口・顎の前への出・額の傾き（度、正 = 後ろへ倒れる）・頭頂の前後位置・後頭部の最も出る高さ |
| 課題 1 | 45° の顔側の輪郭が、頬骨〜顎先の直線より口の高さで外へ出る量（mm） |
| 課題 2 | 額の傾き・頭頂が中心より後ろにある量・後頭部の最も出る高さ |
| 課題 3 | 90° で見える目の頂点の割合。目と、眼窩・頬・こめかみの輪郭（目頭より外側の頭の面だけで作った横の輪郭）との最小の距離（mm、負 = 輪郭より前に出る）。参考に、顔全体の輪郭（目の高さでは鼻筋）との距離も出す |
| 課題 4 | 鼻の下〜口の距離（人中）と、鼻の下〜顎下に対する比 |
| その他 | 左右対称の誤差・首との重なり・髪から突き抜ける頭の頂点（髪の一番外の面と比べる）・パーツごとの頂点数と三角形数 |

計測の作り：

- 光線を投げて輪郭と横顔を取る。縦 1〜2 mm、横 1.5 mm の刻み
- 目・眉・口の高さは、そのオブジェクトの外接箱の中心から取る

計測の限界：

- 鼻の下・顎先は横顔の凹凸から自動で探す。形が大きく変わると取り違えることがある
- 課題 1 の数値は、口の高さの輪郭が頬ではなく唇や顎で決まると小さく出る（v001 では 1.1〜2.3 mm。Reviewer の指摘ほど大きく出ない）
- **数値だけで合否を決めない**。判定は画像で行う

## 7. ゲームへの組み込みの条件（今回は組み込まない）

| 項目 | 条件 |
|---|---|
| 入口 | `art/characters/warrior/head/warrior_main_head.blend`。このファイルがあると、`build_character.py` はプロシージャルな頭の代わりに使う |
| 納品の作り方 | `package` の出力（`deliver/warrior_main_head.blend`）をコピーする。HEAD_EDIT の 8 オブジェクトだけを含み、頂点グループの目安は取り除いてある |
| オブジェクト | 必須：`Head`・`EyeL`・`EyeR`・`BrowL`・`BrowR`・`Mouth`。任意：`EarL`・`EarR`。名前を変えない |
| 座標・単位・原点 | Blender 座標で、ゲームでの位置にそのまま置く（+Z 上、−Y が前、メートル）。Transform とモディファイアを適用する（原点は世界の原点、回転 0、拡大 1） |
| 左右の名前 | `EyeL` は −X（正面の画像で左）。Blender の `.L` = +X の慣習とは逆なので、名前で左右を反転する機能に頼らない |
| 首との接続 | 首の上端（z = 2.160）は頭の内側に入る（v001 では 98 mm 重なる）。頭の下面で首の上端を覆う |
| 骨 | 頭・耳・眉・口は骨 `head`、目は骨 `eyes` に剛体で付く。ウェイトはビルドが付ける。シェイプキー（表情）は今のゲームでは使わない |
| マテリアル・テクスチャ | ビルドが役割ごとに付け直し、1024 px のアトラス 1 枚に焼く。肌の色・目のテクスチャはビルドが決める。`Head` などの UV はビルドが自動で展開し、目だけ UV レイヤー `eyeuv` を使う（u = 目頭→目尻、v = 下→上） |
| 細部の表現 | スカルプトの細部を法線マップで持ち込む経路は、今のビルドに**無い**（法線はビルドの手続きの材質から焼く）。必要なら、ハイポリからの焼き込みをビルドに足す工程が要る |
| ポリゴン数 | 今の顔パーツは 4,420 三角形（`Head` 3,072）。LOD0 は 29,898 / 30,000 で、余りは 102 三角形。顔の上限は実質 4,522 三角形。超える場合は予算の変更を Human が判断する（`src/core/character-costume.js` の `budget` とビルドの予算） |
| ファイル容量 | GLB は 2,790,584 / 2,800,000 バイトで、余りは 9,416 バイト |
| iPhone 相当の負荷 | 顔は本体のメッシュに結合されるので、描画回数は変わらない（主人公 10 回）。三角形と容量が予算内なら負荷はほぼ同じ。過去の計測は `.ai/reports/CHARACTER-PIPELINE-001-report.md` §6 |
| 確かめ方 | `check` で約束と予算を確かめる。組み込むときは、ビルドの problems が none で、`headSource` が `artist:...` になること |

組み込みの経路の確認（今回）：

- 別の作業ツリー（一時的な `git worktree`）で、`v001` の `package` の出力を `SF_ARTIST_HEAD` に渡してビルドした
- 出荷中の GLB と同じ結果になった（2,790,584 バイト、42,391 三角形、problems なし）
- リポジトリのモデル・GLB は変えていない
