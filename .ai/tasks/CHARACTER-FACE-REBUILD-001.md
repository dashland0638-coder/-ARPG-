# CHARACTER-FACE-REBUILD-001 — 設定画準拠の顔造形パイプライン再設計

Status: 剣士は案 A を採用(2026-12-26)/ Phase 4 進行中 — 弓師の確認待ち

## Approval
- [x] Human の依頼(2026-12-25)。Phase 1(剣士で手法を確立)と Phase 2(独立レビュー)まで
- [x] Human「肖像寄りの顔を採用して、弓師から始めてください」(2026-12-26): 剣士の案 A を通常の姿へ。弓師に着手
- ほかの職の採用、残り 8 体への展開、main への merge は、それぞれ Human の承認を得てから

## Goal
顔幅・目・顎の数値調整を繰り返すやり方をやめ、頭部の面・まぶた・眼球・鼻・唇・耳を立体として作り直す。設定画の人物に見える剣士の顔を 1 体で確立する。

## Plan
1. 原因分析(15 項目、`.ai/reports/CHARACTER-FACE-REBUILD-001.md` §1)
2. 顔だけの比較ページ `face-studio.html`(髪なし・形だけ・設定画との重ね・目印の線・9 表情・正投影)
3. `tools/blender/nextgen/facesculpt.py` で顔を作り、2 案(A 肖像寄り / B 三面図寄り)を出す
4. まだ採用していない職は `?dev=1&face=new` の時だけ出す
5. 独立レビュー(造形・コード)、Unit / E2E / CI

## Files Not To Change
採用前の職の通常プレイの GLB(`public/models/`)、髪・衣装・体・動き、判定・移動速度・入力・セーブ
