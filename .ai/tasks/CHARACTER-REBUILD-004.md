# CHARACTER-REBUILD-004 / DESIGN-FAITHFUL-3D-001

Status: WAITING_APPROVAL for E-1 (head ratio / head size), E-2 (leg ratio), E-3 (face start). Steps 1-3 done;
004-A (external GLB analysis) and 004-B (design source of truth) done. The stance is an Agent Decision (below).

Goal: the swordsman of `swordsman-sheet-3.png` ("全身三面図(基準モデル)") as a 3D model of the same body, face,
hair and costume, on the existing skeleton, motions, weapon, LOD and Three.js loading. The shipping GLB changes only
after every gate G1-G8 passes.

## Done
- Step 1: sheets and the external GLBs re-checked (Blender import of white_mesh_4 / 5), roles fixed (sheet 3 = source).
- Step 2: sheet 3 measured: `tools/blender/rebuild/data/sheet3_landmarks.json`, `tools/blender/rebuild/landmarks.py`,
  outline overlay in `reference_scene.py` (`<tag>-overlay-*`).
- Step 3: `tools/blender/rebuild/faithful_base.py`: reference planes, landmark bars, game joints, cameras.
- Report: `.ai/reports/CHARACTER-REBUILD-004-step1-3.md`, images `.ai/reports/img/CHARACTER-REBUILD-004/`.

- 004-A: `.ai/reports/CHARACTER-REBUILD-004-A-glb-analysis.md` (part analysis of white_mesh_4 / 5, sheet / wm4 / game
  comparison, measured-volume ring tables). Independent Reviewer: Round 1 FAIL (12 findings), Round 2 PASS
  (71fbcf5); its 4 nits fixed in a35b492.
- 004-B: `.ai/reports/CHARACTER-REBUILD-004-B-dependency.md` (version-pinned costume GLB, no silent fallback).
  Independent Reviewer PASS; should-fixes applied in 8c7d9f1.
- Steps 1-3: Independent Reviewer Round 1 FAIL, Round 2 PASS; nits fixed in 94f3698.

## Agent Decisions
- Stance: keep the rig's ankles at +-0.11 m; compare with the stance difference read as leg-outline offsets
  (instruction §8, rig stanceW 0.11). Was Human question 3 in the first report; lowered after Reviewer round 1.
- Side-view overlay anchored on the boot shaft (20-30 cm), not the boots' midpoint (Reviewer round 1).

## Escalation

### Escalation E-1: 頭身と頭の大きさの正本(印刷の 5.0・DEC-040 か、描かれた 5.6 か)
- Trigger: E-2(§17.3: 既存の Human Decision と、新しい指示・資料が食い違う)
- Facts:
  - 設定画 3 の表は「頭身 5.0」。設定画 2 は「スケール: 既存プロジェクトの5頭身基準」「全高 約150cm ※ゲーム内スケールに合わせて調整」。
  - 描かれた全身図は、髪の頂 → 足の裏 ÷ 髪の頂 → 顎 で 5.60(側面 5.77)、素体図 5.84。ゲームは同じ測り方で 4.37(DEC-040 の 5.0 は `makeBodyStandardRow` の定義)。
  - 設定画の頭はゲームの頭の 73 %(A)/ 78 %(B)の高さ。
  - DEC-040「採用頭身: 5.0」、DEC-056「維持するもの: 5 頭身」。指示 §2 は「頭を小さくする」「5 頭身のスタイライズを変更する」を禁止し、同時に「設定画の頭身・位置関係を変えない」「重ね合わせで一致」を求める。
- Why Agent cannot decide: 描かれた絵に合わせると頭が小さくなり、DEC-040 と §2 の禁止に当たる。印刷の 5.0 とゲームの頭に合わせると、頭の輪郭が設定画に重ならない。どちらの資料も決定を上書きできない。
- Options:
  - A(推奨): 頭身の正本は印刷の 5.0 と DEC-040。頭はゲームの大きさのまま。体・衣装は骨格に対する位置で設定画に合わせ、重ね合わせの判定は顎より下で行う。 — 影響: 頭は設定画の絵より大きく見える(+0.16 m)。骨格・モーション・8 職の比率は変わらない。戻しやすい
  - B: 描かれた絵に合わせ、骨格はそのまま頭だけ 73 % に縮める(全高 2.48)。 — 影響: DEC-040 を剣士について置き換える新しい決定が要る。8 職の頭の大きさが揃わなくなる。顔の作業の基準の大きさも変わる
- Recommendation: A。理由: 設定画自身が 5.0 と「既存の5頭身基準」を印刷していて、既存の決定と指示の禁止の両方に合う。描かれた 5.6 は絵の誇張として扱える。
- Minimal answer: 「E-1: A」/「E-1: B」

### Escalation E-2: 脚の比率(描かれた素体図か、今の骨格か)
- Trigger: E-2(同上)
- Facts: 素体図は膝が全高の 31.5 %、股の下の点が 48.6 %。ゲームは膝 22 %、股下 43 %(DEC-040)。設定画に印刷された比率表(脚 2.08 頭 / 5 頭 = 41.6 %)はゲームに近い。A で合わせても膝は +0.19 m、股関節は約 +0.10 m 違う。
- Why Agent cannot decide: 指示 §2 は「脚を長くする」「位置関係を変える」を禁止し、§8 は骨格・モーションの維持を求める。素体図に合わせると骨格の関節が動き、合わせないと素体図の位置関係と違う。設定画の中でも図と表が食い違う。
- Options:
  - A(推奨): 骨格のまま(DEC-040 の 43 %、印刷の表と一致)。衣装の目印(パンツの裾・ブーツの口・裾)は骨格の膝・足首に対する位置で設定画に合わせる。 — 影響: モーション・当たり判定・8 職は変わらない。脚の長さは素体図より短い
  - B: 素体図に合わせて膝・股関節を上げる。 — 影響: 骨格の変更で、既存のモーションと 8 職の共通骨格(DEC-040)に影響。§8 と衝突
- Recommendation: A。理由: 印刷の比率表と既存の決定が一致し、§8 を守れる。
- Minimal answer: 「E-2: A」/「E-2: B」

### Escalation E-3: 顔の造形を始めてよいか
- Trigger: E-9(DEC-057 の 7: 顔の本格実装は Human の別途承認。Human Decision 4 = C「顔の造形は保留」も有効。今回の指示 §3 は顔の立体化を求める)
- Facts: 顔の方式の調査(REBUILD-003 作業 B)は推奨案まで出ていて、E-9 は未回答。今回、顔は仮のモデル(Variant F)のまま分けてある。
- Why Agent cannot decide: 保留を解くのは Human の決定。
- Options:
  - A(推奨): 衣装・髪を先に進め、顔は E-9 の回答(方式の選択)を待って始める。 — 影響: 顔は当面仮のまま、未完成と明記
  - B: 今回の指示を顔の開始の承認とみなし、E-9 の推奨方式で始める。 — 影響: 顔と衣装を並行
- Recommendation: A。理由: 方式の選択(E-9)が未回答で、頭の大きさ(E-1)も顔の基準を決める。
- Minimal answer: 「E-3: A」/「E-3: B」

## Next (after the decisions)
- Gates G1-G8 with thresholds on the overlay numbers.
- Body / head base on the chosen alignment, then hair, then costume layers 1-7 to the sheet's landmark heights.

## Supersedes
- CHARACTER-REBUILD-003 work item A after stage 3 Round 2 fixes (`52f7a3f`); its Round 3 review was not run.
