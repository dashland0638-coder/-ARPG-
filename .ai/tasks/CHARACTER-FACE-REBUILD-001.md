# CHARACTER-FACE-REBUILD-001 — 設定画準拠の顔造形パイプライン再設計

Status: Phase 1–2(剣士)完了、Human の確認待ち / Phase 3–4 は承認後

## Approval
- [x] Human の依頼(2026-12-25)。Phase 1(剣士で手法を確立)と Phase 2(独立レビュー)まで
- 通常プレイの姿への採用、残り 8 体への展開、main への merge は、それぞれ Human の承認を得てから

## Goal
顔幅・目・顎の数値調整を繰り返すやり方をやめ、頭部の面・まぶた・眼球・鼻・唇・耳を立体として作り直す。設定画の人物に見える剣士の顔を 1 体で確立する。

## Plan
1. 原因分析(15 項目、`.ai/reports/CHARACTER-FACE-REBUILD-001.md` §1)
2. 顔だけの比較ページ `face-studio.html`(髪なし・形だけ・設定画との重ね・目印の線・9 表情・正投影)
3. `tools/blender/nextgen/facesculpt.py` で顔を作り、2 案(A 肖像寄り / B 三面図寄り)を出す
4. ゲーム内は `?dev=1&face=A` / `face=B` の時だけ。通常プレイの剣士は変えない
5. 独立レビュー(造形・コード)、Unit / E2E / CI

## Files Not To Change
通常プレイの GLB(`public/models/`)、髪・衣装・体・動き、判定・移動速度・入力・セーブ
