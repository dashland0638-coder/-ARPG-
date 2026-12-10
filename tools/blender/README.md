# tools/blender — キャラクター制作パイプライン(CHARACTER-PIPELINE-001)

Blender で造形したキャラクターを、ゲームの GLB(`public/models/characters/<class>/<id>.glb`)へ書き出す。
`.blend`(`art/characters/<class>/<id>.blend`)が編集可能なマスター、`.glb` がゲームへの組み込み用。
方式と設計は [`docs/CHARACTER_PIPELINE.md`](../../docs/CHARACTER_PIPELINE.md)、決定は
[`.ai/decisions/DEC-055-character-pipeline.md`](../../.ai/decisions/DEC-055-character-pipeline.md)。

## 環境

| 方法 | 手順 |
| --- | --- |
| Python モジュール(CI・クラウド・GUI 無し) | `python3.13 -m venv .venv-blender && .venv-blender/bin/pip install -r tools/blender/requirements.txt` |
| Blender 5.3 の GUI | `blender --background --python tools/blender/build_character.py -- warrior_main`(同じスクリプト) |

確認済み(2026-12-09): `bpy 5.3.1`、Cycles(CPU)の焼き込み、Smart UV Project / Pack Islands、Armature、glTF 2.0 の書き出し。
pip の bpy には Draco の共有ライブラリが無い(書き出しの起動時に `Draco is not available` と出るが、使っていないので無害)。

## 使い方

```bash
# 1. 骨格の仕様(ゲームの BUILD と同じ式)を書き出す。体格を変えたら必ずやり直す
node tools/character-pipeline/export-rig-spec.mjs            # → tools/blender/specs/rig_<class>.json

# 2. 造形 → 焼き込み → .blend 保存 → GLB 書き出し → 検証(約 40 秒、--render 付きで約 100 秒)
.venv-blender/bin/python tools/blender/build_character.py warrior_main
.venv-blender/bin/python tools/blender/build_character.py warrior_main --render /tmp/turn   # 正面/斜め/側面/背面/顔の Cycles 画像
.venv-blender/bin/python tools/blender/build_character.py warrior_main --no-bake            # 形だけ確かめる(焼き込みなし、速い)

# 3. 検証(ゲームを起動しない)
node --test tests/unit/character-glb-asset.test.js tests/unit/character-rig.test.js
# 4. ゲームでの負荷(開発サーバーを先に起動)
node tools/character-pipeline/perf-costume.mjs
```

検証で問題があると `build_character.py` は終了コード 2 で止まり、`art/characters/<class>/<id>.report.json` に
理由(`problems`)を書く。

## 構成

| ファイル | 役割 |
| --- | --- |
| `build_character.py` | パイプラインの本体(下の 10 段) |
| `face/face_work.py` | 顔の内製パイプライン：原本の保護・作業版・計測・角度ごとの画像・比較・組み込みの約束の確認（[`docs/CHARACTER_FACE_PIPELINE.md`](../../docs/CHARACTER_FACE_PIPELINE.md)） |
| `render_turnaround.py` | 確認用の Cycles の画像(ゲームと同じアトラスの Material で描く) |
| `characters/<id>.py` | キャラクターごとの造形(`META`、`materials()`、`build()`)。剣士 = `warrior_main.py` |
| `sfchar/coords.py` | three(+Y 上、+Z 前)⇄ Blender(+Z 上、−Y 前)の変換 |
| `sfchar/model.py` | 造形の道具: 断面の輪(超楕円)・ロフト・チューブ・髪の房(レンズ断面・巻き・ねじれ・尖った先端)・パネル、モディファイア(細分化・ベベル・厚み付け・シュリンクラップ)、スクリプトによるスカルプト(頂点の変位) |
| `sfchar/rig.py` | 仕様の JSON から Armature を作り、メッシュに Armature モディファイアを付ける |
| `sfchar/weights.py` | 規則によるウェイト(剛体・胴のひねり・首・腕・脚・すね→足・コートの裾、最大 4 本) |
| `sfchar/materials.py` | 手続きの素材(肌・髪・綾織り・リップストップ・ニット・革・ウェビング・金属・鋼・柄巻き・ゴム・宝石・目) |
| `sfchar/textures.py` | アニメ調の目のテクスチャ(numpy で描く) |
| `sfchar/bake.py` | UV 展開(部位ごとの密度)・パック・Cycles の焼き込み(色・粗さ・法線・AO・金属度・発光)・ORM の合成・アトラスの Material |
| `sfchar/inspect.py` | GLB の読み取り(Python だけ)と予算・骨・必須ノードの検証 |
| `specs/rig_<class>.json` | 共通骨格 SF-Humanoid-L1 の仕様(生成物。手で編集しない) |

### パイプラインの段

1. 初期化(工場出荷の状態) 2. 骨格の仕様を読む 3. 部位を造形(各部位が Material・ウェイトの規則・UV の密度を持つ)
4. 部位ごとに Material・ウェイト・UV → 本体を 1 つに結合、武器は別 5. UV のパック 6. Cycles で焼き込み(武器は AO の間だけ離す)
7. 色 × AO・ORM を合成 8. LOD1(Decimate 0.5) 9. Armature・バインド・`.blend` 保存 10. アトラスの Material で GLB 書き出し → 検証

## 自動と手作業の分担

| 自動(スクリプト) | 手作業(Blender の GUI で行う余地) |
| --- | --- |
| 骨格の位置(ゲームの式から)・Armature・ウェイトの規則 | ウェイトの微調整(肩の回り込み・コートの裾の追従) |
| 断面のロフトによる体・衣装・ブーツ、房ごとの髪、顔のスクリプトによるスカルプト(鼻・眼窩・頬・眉の稜線・口) | 顔・髪の手のスカルプト(Multires での細部)、表情のシェイプキー |
| 手続きの素材 → アトラスの焼き込み・ORM・法線 | 手描きのテクスチャ(縫い目・汚し・ロゴ)の上描き |
| UV 展開(Smart Project)・密度・パック | 顔・目の UV の手での配置(より高い密度) |
| LOD1(Decimate)・GLB 書き出し・予算の検証 | リトポロジー(手でのループの整理) |

`.blend` を GUI で編集した場合は、`characters/<id>.py` の生成を通さずに `build_character.py` の 6〜10 段だけを
回す形に分ける(残課題: `--from-blend` の入口)。今は造形もスクリプトが正本。
