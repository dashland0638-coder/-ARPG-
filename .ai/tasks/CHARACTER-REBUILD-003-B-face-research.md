# CHARACTER-REBUILD-003-B — 顔の造形方式の調査(作業 B)

Status: IN PROGRESS

## Approval
- [x] Approved — Human Decision DEC-057(調査のみ。顔の実装は別途 Human Decision)
- Scope: 方式 A(既存の頭部メッシュの自動フィッティング)、B(Blender Python による顔パーツの自動造形)、C(外部 3D 生成モデルを形の参考にしたトポロジーの作り直し)の比較と推奨案。出荷用の GLB・造形のコード(`warrior_main.py`)は変えない。試作は作業用の場所だけに出力する

## Evaluation
GPT 設定画との一致度 / 正面・側面・斜めの自然さ / 目・鼻・口の立体の品質 / 髪との接続 / 既存リグとの互換性 / iPhone だけで指示・運用できるか / 自動化の再現性。PC での手作業スカルプトを前提にしない。

## Report
`.ai/reports/CHARACTER-REBUILD-003-B-face-methods.md`

## Dependency on A
A の進行を妨げない(別のファイル・別の出力先で行う)。
