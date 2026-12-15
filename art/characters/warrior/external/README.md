# External GLB (verification only)

CHARACTER-GLB-IMPORT-TEST-001 の検証用。**採用アセットではない。**

- `originals/white_mesh_4.glb` / `white_mesh_5.glb`: 外部の無料 3D 生成サービスで作られた GLB の受領コピー(読み取り専用、変更禁止)。
  - sha256 wm4 `1bf4000d5da52b8eb2e5264d21a81fc61fdc50a25a74f670884923b739f43ddb`
  - sha256 wm5 `10ebc352598cd8efff74476709a1d7b59468ff8cb6249864c5077683bdd0bb64`
  - 生成サービスの利用規約(商用利用・再配布)は未確認。ゲームに組み込む前に必ず確認する。
- `trials/`(git 管理外): `tools/blender/external/build_trial.py A|B|C` が作る仮適用 GLB。ゲームには組み込まない。

結果と判断は `.ai/reports/CHARACTER-GLB-IMPORT-TEST-001.md`。
