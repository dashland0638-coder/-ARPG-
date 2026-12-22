# 顔の作業版（CHARACTER-FACE-PIPELINE-001）

原本（`../warrior_main_head_handoff.blend`）を直接編集しない。作業はここの版のフォルダで行う。

- `vNNN-<名前>/head.blend`：作業版。Blender で開いて造形する
- `vNNN-<名前>/manifest.json`：親・親のチェックサム・作成日時・メモ
- `vNNN-<名前>/metrics.json`、`profile.png`：`face_work.py info` の計測と輪郭の図
- `HISTORY.jsonl`：作業版を作った履歴
- `renders/`・`compare-*/`・`deliver/`：作り直せる出力。git で追わない

`v001-baseline` は variant F（**仮の顔で、承認されていない**）の複製で、比べるときの基準にする。

使い方：[`docs/CHARACTER_FACE_PIPELINE.md`](../../../../../docs/CHARACTER_FACE_PIPELINE.md)
