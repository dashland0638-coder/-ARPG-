# CHARACTER-REBUILD-003-B — 顔の造形方式の調査(作業 B)

Status: DONE(調査と推奨まで。顔の実装は Human Decision 待ち: 報告の Escalation E-9)

## Approval
- [x] Approved — Human Decision DEC-057(調査のみ。顔の実装は別途 Human Decision)
- Scope: 方式 A(既存の頭部メッシュの自動フィッティング)、B(Blender Python による顔パーツの自動造形)、C(外部 3D 生成モデルを形の参考にしたトポロジーの作り直し)の比較と推奨案。出荷用の GLB・造形のコード(`warrior_main.py`)は変えない。試作は作業用の場所だけに出力する

## Evaluation
GPT 設定画との一致度 / 正面・側面・斜めの自然さ / 目・鼻・口の立体の品質 / 髪との接続 / 既存リグとの互換性 / iPhone だけで指示・運用できるか / 自動化の再現性。PC での手作業スカルプトを前提にしない。

## Report
`.ai/reports/CHARACTER-REBUILD-003-B-face-methods.md`

## Dependency on A
A の進行を妨げない(別のファイル・別の出力先で行う)。

## Status
- 2026-12-13 調査を完了した。報告: `.ai/reports/CHARACTER-REBUILD-003-B-face-methods.md`、画像: `.ai/reports/img/CHARACTER-REBUILD-003-B/`
- 試作のスクリプト: `tools/blender/face/research/`(A: `method_a_autofit.py`、B: `method_b_baseline.py`、C: `method_c_wm5.py`、画像: `compose.py`、設定画の目印: `sheet3_landmarks.json`)。出力は `art/characters/warrior/head/work/research/`(git 管理外)
- 評価の合計(35 点満点): A 25 / B 23 / C 14(Reviewer Round 1 の指摘で A の髪との接続を 4 → 3)
- 推奨: 方式 A。ただし元の `Head` を顔のループ付きの四角形メッシュに作り直してから合わせる(A だけでは目・鼻・口の細部と問題 3・4 が残る)
- 変えていないもの: 出荷の GLB、`warrior_main.py`、`sfchar/headsdf.py`、ハンドオフの原本(`face_work.py verify` の対象)
- 独立 Reviewer: Round 1 FAIL(Escalation の形式: Trigger を E-9 に、実装の詳細を選ばせる選択肢を外す)→ 修正 → Round 2 **PASS**
- Autonomy Metrics: Reviewer Round Count 2、Human への質問 0(調査中)、Escalation 1(E-9、最終報告で提示)
- 次: Escalation E-9(報告 7 章)への Human の回答
