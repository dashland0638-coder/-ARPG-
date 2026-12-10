# CHARACTER-FACE-PIPELINE-001：閉じた開発環境での顔面内製パイプライン

範囲：制作の基盤だけ。

- 顔の形は変えていない（variant F は仮の顔のまま）
- ゲームへの組み込みはしていない
- 外部への発注・アップロード・送信・素材の購入はしていない

## 1. Blender 環境の調査

| 確認項目 | 結果 |
|---|---|
| コマンドラインから実行 | Blender 本体は無い。`bpy 5.3.1` の Python モジュールを Python 3.13 で実行する（`tools/blender/requirements.txt`） |
| スクリプトから読み込み | できる（`.blend` を開く・GLB を取り込む） |
| `.blend` の安全な複製と編集 | できる（`new`。原本を確かめてから複製する） |
| 複数角度のレンダリング | Cycles の CPU でできる（8 方向 640 px で約 12 秒）。EEVEE と Workbench は GPU と EGL が無く使えない |
| 寸法・頂点数・ポリゴン数・構成 | 取得できる（`info`） |
| GLB / FBX の書き出し | どちらもできる（顔パーツだけで GLB 127,684 B、FBX 114,348 B） |
| ゲームのモデルとの比較 | できる（出荷中の GLB を同じカメラで描く） |

手での造形には GUI の Blender 5.3 が要る。このクラウド環境には無く、インストールもしていない。

## 2. 構築した環境

| 項目 | 内容 |
|---|---|
| 原本の保護 | `originals.json` にチェックサムを記録した。書き込み先は `work/` の下だけに制限した。単体テストで確かめる |
| 作業版 | `work/v001-baseline`（原本の複製）。manifest と `HISTORY.jsonl` に記録する |
| 確認用のシーン | パーツのコレクション、髪と首の切り替え、正投影カメラ 8 台、照明 4 灯、部位の頂点グループ |
| 検証 | 計測（`metrics.json`・`profile.png`）、髪なし・髪ありの画像、比較（並べた画像・差分・輪郭の重ね図・差の表） |
| 組み込みの条件 | `check`（約束と予算）、`package`（組み込み用の綺麗な `.blend`） |

## 3. スクリプトと実行結果

`tools/blender/face/face_work.py`

| コマンド | 実行結果 |
|---|---|
| `register-original` | 原本を記録した（sha256 `340ad311d15e…`）。2 回目の実行は拒否された |
| `verify` | OK。原本は一致し、v001 は作成後に変わっていない |
| `new baseline` | `work/v001-baseline` を作った。原本は変わっていない（`sha256sum -c` で一致） |
| `info v001` | `metrics.json` と `profile.png` を出した |
| `render v001` | 髪なし・クレイ、8 方向 |
| `render v001 --hair --shade material` | 髪あり・材質、8 方向 |
| `render <出荷中の GLB>` | 同じカメラでゲームのモデルを 6 方向描いた |
| `compare v001 v002`（試験用。一時的な作業場所で作った v002：口を 6 mm 上げ、鼻先を 8 mm 下げた） | 差分の画像に口と鼻だけが写った。差の表は口の高さ +6.0、鼻先の前への出 −8.0、人中 −6.0 mm で、変えた量と一致した |
| `check v001` | problems なし、ビルドの検査も問題なし。警告は部位の頂点グループだけ |
| `package v001` | `deliver/warrior_main_head.blend` を作った。problems・警告ともなし |
| 組み込みの経路 | 一時的な `git worktree` で `SF_ARTIST_HEAD=<package の出力>` を使ってビルドした。出荷中と同じ 2,790,584 B・42,391 三角形・problems なし。リポジトリは変えていない |
| `export v001 --out *.glb / *.fbx` | 書き出せた（一時的な作業場所へ） |
| 書き込みの拒否 | `public/x.glb`・`art/characters/x.glb`・原本へは拒否された |

テスト：

- unit 2,630 件中 2,629 pass、0 fail（1 件は既存の skip）。新しく `character-face-pipeline` を追加した（3 件）

独立 Reviewer Round 1：FAIL（10 件）。すべて直した。

| # | 指摘 | 対応 |
|---|---|---|
| 1 | `manifest.json` がルートの `.gitignore` で除外され、git に入らない | `work/.gitignore` に `!*/manifest.json` を追加した |
| 2 | `FACE_WORK_ROOT` をリポジトリにすると書き込みの制限が外れる | リポジトリの中は `work/` だけを許す。`public/`・`src/` を明示して拒否し、実体のパスで比べる |
| 3 | `skull_depth` が鼻を含む | `head_depth_incl_nose` に改名し、`skull_depth_above_brows` を追加した |
| 4 | `register-original --force` で黙って記録し直せる | `--reason` を必須にし、前の記録を `history` に残す |
| 5 | 座標を真偽で判定している | `is not None` に変えた |
| 6 | 両方とも版でないと `compare` が落ちる | `--out` を求めて止まる |
| 7 | 比較の表が B だけの項目を落とす | 両方の項目を並べる |
| 8 | 課題 3 の輪郭が目の高さでは鼻筋になる | 目頭より外側の面だけの輪郭との距離を追加した（v001：9 mm 前に出る。課題 3 を捉える） |
| 9 | 髪の検査が髪の内側の面で数えて多く出る | 外から内へ光線を投げ、一番外の面と比べる |
| 10 | `new --from` に作業版以外の `.blend` を渡せる | 作業版か原本だけを受け付ける |
- Build OK
- ゲームのコード（`src/`・`public/`）は変えていない

## 4. 確認画像

![v001 髪なし・クレイ](img/CHARACTER-FACE-PIPELINE-001/fp-1-v001-nohair-clay.jpg)
![v001 髪あり・材質](img/CHARACTER-FACE-PIPELINE-001/fp-2-v001-hair-material.jpg)
![出荷中の GLB を同じカメラで](img/CHARACTER-FACE-PIPELINE-001/fp-3-game-glb-same-cameras.jpg)
![v001 の横顔と正面の輪郭](img/CHARACTER-FACE-PIPELINE-001/fp-4-v001-profile.jpg)
![比較の試験：A・B・差分](img/CHARACTER-FACE-PIPELINE-001/fp-5-compare-test.jpg)
![比較の試験：輪郭の重ね図](img/CHARACTER-FACE-PIPELINE-001/fp-6-compare-test-profile.jpg)

## 5. 顔の制作の技術的な制約

- 予算の余りが小さい
  - LOD0 は 29,898 / 30,000 三角形で、顔パーツは実質 4,522 三角形まで（今は 4,420）
  - GLB は 2,790,584 / 2,800,000 B
- スカルプトの細部を法線マップで持ち込む経路が、今のビルドに無い。面の形そのもので表現する
- 頭は骨 `head` に剛体で付く。表情（シェイプキー）は今のゲームでは使わない
- 手での造形には GUI の Blender が要る。このクラウド環境でできるのは、スクリプトによる編集・計測・画像まで
- 計測には限界がある：鼻の下・顎先の自動検出、課題 1 の数値が小さく出る場合（`docs/CHARACTER_FACE_PIPELINE.md` §6）

## 6. ゲームへの組み込みの注意点

- 入口は `art/characters/warrior/head/warrior_main_head.blend`。置いただけで次のビルドから使われるので、レビューに合格した版の `package` の出力だけをコピーする
- オブジェクト名は 8 つ。`EyeL` は −X で、Blender の `.L` の慣習と逆
- Transform を適用する。目は `eyeuv` を持つ。頭の下面で首の上端（z = 2.160）を覆う
- マテリアル・UV（目以外）・肌の色はビルドが決める
- 顔は本体に結合されるので、描画回数は変わらない

## 7. 未完了

- 顔の造形（次の工程）
- ハンドオフの書き出しスクリプト（`export_head_handoff.py`）が `BrowL`・`BrowR`・`Mouth`・`HairCap` を正しいコレクションに入れていない。原本を保護するため、スクリプトは直さず、作業版で整理した
- ゲーム内の画像（844×390）は組み込みの工程で撮る
- 実機での性能計測（CHARACTER-PIPELINE-001 からの残課題）

## 8. 次の工程の提案：CHARACTER-FACE-REBUILD-005（Blender による顔面形状の本格再構築）

1. **準備**
   - GUI の Blender 5.3 を使える環境を決める（Human の判断：手元の PC、またはデスクトップのある内部の環境）
   - `new rebuild-005 --from v001`
2. **新しい頭の土台**
   - 参考画像の顔の比率を、正面・90° の下絵として `GUIDES` に置く
   - 頭蓋（額が立ち、後頭部が丸く後ろへ張る）を先に作る。課題 2
3. **顔の面**
   - 頬骨と頬を分け、頬の下側を口より上で収める。課題 1
   - 眼窩とまぶたを掘り、目を中に収める。課題 3
   - 人中を短くする。課題 4
   - 版を小さく刻む（1 版 = 1 つの課題）
4. **毎回の確かめ**
   - 毎回 `info`・`render`・`compare v001 <版>` を回し、髪なし → 髪ありの順に画像で見る
   - 維持するもの（`docs/CHARACTER_FACE_MODELING_SPEC.md` §4）が崩れていないか、輪郭の重ね図で確かめる
5. **リトポロジー**
   - 予算（実質 4,522 三角形）の中で、目・口のまわりをループにする
   - `check` を通す
6. **レビュー**
   - 独立 Reviewer が 8 項目と課題 1〜4 で判定し、Human のアートディレクションで承認する
   - 合格した後にだけ `package` → 組み込み → CI を 1 回まわす
   - 顔だけの小さな変更で CI を繰り返さない
