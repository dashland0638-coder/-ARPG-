# Decision

## ID

DEC-057-rebuild-start-face-research(CHARACTER-REBUILD-003)

## Date

2026-12-13

## Decision

Human Decision(CHARACTER-REBUILD-002 の計画 `.ai/reports/CHARACTER-REBUILD-002-plan.md` を承認。Human の指示の要約):

1. 衣装の再構築は段階 1 から始める。
2. ブラウン・チャコール系の配色を正式に採用する。
3. 現行衣装を残す要件は無い。新しい衣装への全面的な置き換えを認める。
4. 髪も設定画に合わせて作り直す(DEC-056 で Agent の解釈としていた点を Human が確定)。
5. 武器は既存の大剣を維持する(同上)。
6. 顔の造形方式は衣装と並行して調べる。比べる方式:
   - A. 既存の頭部メッシュの自動フィッティング
   - B. Blender Python による顔パーツの自動造形
   - C. 外部 3D 生成モデルを形の参考にしてトポロジーを作り直す
   - 評価項目: GPT 設定画との一致度、正面・側面・斜めの自然さ、目・鼻・口の立体の品質、髪との接続、既存リグとの互換性、iPhone だけで指示・運用できるか、自動化の再現性。PC での手作業スカルプトは前提にしない。顔の実装はせず、方式の比較と推奨案の提示まで。
7. 顔の本格的な実装には、別途 Human Decision が必要。

進め方(Human の指示):
- 作業 A(衣装)と作業 B(顔の調査)は別の Work Item として管理する。顔の調査が衣装の進行を妨げないようにする。
- 各段階の品質ゲートを通る。作業用の出力先と出荷用の GLB を厳密に分ける。合格前に出荷用の GLB を変えない。既存の骨格・LOD・武器・モーションとの互換性、5 頭身と設定画のシルエット、設定画の 7 層構造を守る。
- 各段階の進捗、品質ゲートの結果、比較画像、顔の方式の評価を記録する。独立 Reviewer で検証する。PR #171 の Draft 状態と既存の開発ルールを守る。

## Reason

Human は理由を述べていない。DEC-056 と CHARACTER-REBUILD-002 の計画の承認。

## Alternatives Considered

なし(計画どおりの承認)。

## Consequences

- Work Item: `.ai/tasks/CHARACTER-REBUILD-003-A-costume.md`、`.ai/tasks/CHARACTER-REBUILD-003-B-face-research.md`
- DEC-056 の「Agent の解釈」のうち、髪の作り直しと大剣の維持は Human の決定になった。

## Related Tasks

CHARACTER-REBUILD-002(計画)、CHARACTER-REBUILD-003(本決定)
