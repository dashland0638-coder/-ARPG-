# CHARACTER-POSE-001 — 腕の基本姿勢・全身ポーズの再設計の調査

Status: ANALYZING

Analysis: .ai/reports/CHARACTER-POSE-001-analysis.md（branch `claude/character-pose-001` @ `0904aa5ab766c04e829adccef5c2f56614e89947`、blob `651d60e3c095dfb003a3698a3be1f12bc17a3097`）

## Approval
- [x] Approved
- Approval type: Human Approval（Human の依頼「CHARACTER-POSE-001：腕の基本姿勢・全身ポーズ再設計調査」2026-11-30。調査と提案のみ）
- Escalation Check: None
- Approved by / date / where: Human（依頼文）/ 2026-11-30 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 調査と報告（Analysis・比較画像）だけ。コードの変更は禁止。PR #149 / #150 は変更しない
- Persistence: 許可（branch: `claude/character-pose-001`、`claude/character-body-001` @ `6680ae5` から。根拠: PR #149 / #150 を変えずに 5.0 頭身の上で調べるため）

Implementation: BLOCKED until approval（実装は Human Review の後）

## Goal
4 職（剣士・盗賊・魔法使い・弓師）の腕の位置と全身のポーズを調べ、シルエット・自然さ・アクション性を改善する再設計の案を作る。待機・跳躍を優先する。

## Request
- 4 職の腕・全身のポーズを調べる: 待機・戦闘待機・歩行 / 走行・跳躍・着地・ひねり・代表的な攻撃（待機・跳躍を優先）
- 腕が胴体に埋もれて見える原因を、座標・回転・親子構造・モーションデータから特定する
- Analysis に 10 項目
- 可能なら正面・45 度・側面の比較画像

## Constraints
- 5.0 頭身・顔・目・衣装・武器・攻撃判定・接地 IK（A + B）を変えない
- 影の旅人は対象外
- 既存テストを削除・無効化・緩和しない
- main への merge・PR の base / head の変更は禁止

## Current Implementation
Analysis §1〜§3（休めの肩の開きが内向き・肩のピボットが胴の表面に近い・跳躍は肩の前後だけ）。

## Implementation Plan
Analysis §9（P1 休め → P2 跳躍・着地 → P3 構えの肘 → P4 攻撃は再評価。共通の `shoulderOut` は Human の判断）。今回は実装しない。

## Files To Change
`.ai/reports/CHARACTER-POSE-001-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/`、本 Task（コードは変えない）

## Files Not To Change
`src/`・`tests/` のすべて、PR #149 / #150 のブランチ

## Test Plan
調査のため実装のテストは無し。計測は一時的なスクリプト（commit しない）で、ゲームの中の関節の値を顔確認モードの姿へ当てて測った（Analysis 冒頭）。

## Acceptance Criteria
調査レポート・4 職の個別の問題点・共通 / 職ごとの改善の区別・具体的な再設計案・実装の順序とリスク・コードの変更なし・PR #149 / #150 の変更なし。

## Risks
- 実装の段階のリスクは Analysis §9。調査そのものはコードを変えないので、ゲームへの影響は無い

## Rollback
- このブランチの `.ai/` の commit を戻す（コードの変更は無い）

## Out of Scope
- 実装（Human Review の後）
- 5.0 頭身・顔・目・衣装・武器・攻撃判定・接地 IK の変更
- 影の旅人

## Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| PO-1 | 新しいブランチを `claude/character-body-001` から作る（5.0 頭身の上で調べる） | PR #150 を変えない・現行の体型で調べる | main から（5.0 頭身が無い） |
| PO-2 | 顔確認モードの表示機能は足さず、一時的なテストのスクリプトで姿勢を当てて撮る | 依頼「コード変更は禁止」「表示機能の追加は必要最小限」 | 顔確認モードに休め・跳躍の姿勢を足す（コードの変更） |
| PO-3 | 肩のピボットの見直しは Human の判断事項にする | 5.0 頭身の決定（DEC-040）と肩幅の検査に関わる | Agent が値を決める |

## Escalation
None（Human の判断事項は Analysis §11）

## Autonomy Metrics
（完了処理で記入）
- Human Escalation Count: 0
- Human Decision Count: 0（判断事項は Analysis §11、Human Review で回答を待つ）
- Auto Fix Count: 1（Review の Minor 3 件）。P1: 1（Review の Minor 1・Nit 3）。P2: 2（E2E の判定の負荷依存・Review Round 1 の Major 1・Minor 2・Nit 3）。P3 試作: 3（攻撃の始まりの方式・Review Round 1・新規 E2E の負荷依存）
- Reviewer Round Count: 1（PASS）＋ 修正の確認。P1: 1（PASS）。P2: 2（Round 1 CHANGES_REQUESTED → Round 2 PASS）。P3 試作: 2（Round 1 CHANGES_REQUESTED → Round 2 PASS）
- Test Retry Count: 0。P2: 1（`character-motion:144` の既存の不安定さの切り分け。P2 の前のコードでも同率で失敗）。P3 試作: 1（`base-class-identity:87` の切り分け。P3 前のコードでも失敗）。P3R: 2（`jump-arm-pose:158` の原因の切り分け、`base-class-comparison:113` の既存の不安定さ）
- PR Created: Yes（base `claude/character-body-001`）

## Work Item P1 — 腕の休め姿勢（idle）

Status: DONE（Agent 側の P1 完了。Human Review 待ち。P2 へは進まない）

Analysis: .ai/reports/CHARACTER-POSE-001-P1-analysis.md（branch `claude/character-pose-001` @ `a48ebb37ee809f7247935ea956ae137bd0e04f69`、blob `1ba3e2dbf12f976bedbe8c36a6323d0f8005c0f1`）

### Approval (P1)
- [x] Approved
- Approval type: Human Approval（「CHARACTER-POSE-001 Human Review Decision：P1実装承認」2026-11-30、D1〜D4）
- Escalation Check: None
- Approved by / date / where: Human / 2026-11-30 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: `STANCE_RELAXED`・`JOB_RELAXED_STANCE`（職業別の上書き）の腕だけ。構え・跳躍・着地・攻撃・戦闘ロジック・武器・衣装・接地 IK・shoulderOut は変えない。影の旅人は対象外。PR #149 / #150 は変えない
- Persistence: 許可（branch `claude/character-pose-001` / PR #151）

### P1 Plan / Files
- `src/legacy/parts/05-rendering-rig.js`（休めの腕の値）、`tests/arm-relaxed-pose.spec.js`（新規 E2E）、`.ai/reports/CHARACTER-POSE-001-P1-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/p1-*.jpg`

### P1 Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| P1-1 | 判定はゲームの中の待機（武器を収納・呼吸込み）の最も悪い値で行う | D1「衣装着用時、正面から」・実際の見え方 | 顔確認モードの姿（呼吸・収納なし） |
| P1-2 | バーサーカーの右肩はひねり 34° で肘を逃がす | D1「肩のひねりを組み合わせる」「横へ広げるだけは禁止」（開きだけでは手が 10cm 以上離れる） | 開きを 0.19 へ |
| P1-3 | 歩きの基準（`RELAXED_WALK_ARM_BASE`）は変えない | P1 範囲「歩行の既存演出は維持」 | 歩きの開きも外へ |
| P1-4 | 調査レポートの数値は書き換えず、P1 の Analysis で訂正する | 記録の保存（Analysis pin） | 調査レポートを改訂 |

## Work Item P2 — 跳躍・着地の腕（職業別）

Status: DONE（Human Review PASS 2026-12-01。P2 完了）

Human Review: PASS（2026-12-01）。Decision 1: 腰の向きの急な切り替わりは今回直さず、P3 以降の別タスク（踏み切り〜着地の腰・胴・腕の回転の連続性をまとめて調べる）。Decision 2: 剣士の腕の前への出方（25〜30 cm）は今のまま（角度・移動量・補間は変えない）。詳細は P2 Analysis §10

Analysis: .ai/reports/CHARACTER-POSE-001-P2-analysis.md（branch `claude/character-pose-001` @ `9e6bf9d6b803175f61910a9672ee83a38a6ba73e`、blob `89cca110841a67a5ce94aad16a1b3f1ff60409ad`）

### Approval (P2)
- [x] Approved
- Approval type: Human Approval（「CHARACTER-POSE-001 P2：職業別ジャンプ・着地腕ポーズ再設計」2026-12-01）
- Escalation Check: None
- Approved by / date / where: Human / 2026-12-01 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: 4 基本職の跳躍・着地の腕だけ（上位職は基礎職の形を使う）。P1 の休め・肩ピボット・5.0 頭身・武器・衣装・攻撃・接地 IK・体の下降と着地のタイミングは変えない。影の旅人は対象外。P3 へ進まない。PR #149 / #150 は変えない。PR #151 の base / head は変えない
- 作業開始前: `relaxed-idle.test.js` の古い例示値の更新（assertion は変えない。P1 の Human Decision への回答）
- Persistence: 許可（branch `claude/character-pose-001` / PR #151）

### P2 Plan / Files
- `src/core/jump-arms.js`（新規）、`src/legacy/parts/13-update-loop.js`（腕の層の呼び出し・空中の肩の前後の扱い・着地の山の開始）、`src/legacy/concat-plugin.js`（import）
- `tests/unit/jump-arms.test.js`（新規）、`tests/jump-arm-pose.spec.js`（新規 E2E）、`tests/unit/relaxed-idle.test.js`（例示値）
- `.ai/reports/CHARACTER-POSE-001-P2-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/p2-*.jpg`

### P2 Agent Decisions
| # | 決定 | 根拠ソース（AGENTS.md §17.2） | 代替案 |
| --- | --- | --- | --- |
| P2-1 | 腕のオフセットを `applyCombatPose` の後に足す | 休めの重ね合わせが接地中に腕を絶対値で書く（05-rendering-rig.js `applyRelaxedIdlePose`）。着地の形が消えないため | 空中の処理（updateLocomotion）の中で書く（着地が消える） |
| P2-2 | 追従は臨界減衰のばね（厳密解） | 依頼「腕が突然回らない」・フレームレートに依らない | 指数追従（目標の切り替わりで速さが最大から始まる。盗賊 9.8 rad/s） |
| P2-3 | 抜刀中の武器の手は従来の肩の前後だけ（`weaponBlend` で混ぜる）、杖の右手は 0 | 依頼「武器の握り位置・弓と弦の関係を変えない」「杖の右手の位置・握り・向きを維持」 | 職の形を武器の手にも当てる（大剣の両手持ちが離れる） |
| P2-4 | 腰のひねりの切り替わり（接地・踏み切り）は変えない | 依頼「腕の動きだけを対象」 | 休めの腰を空中でも保つ（腰の変更） |
| P2-5 | `relaxed-idle.test.js` の locomotionArmBase の例は数値を変えない | Human「assertion の性質・条件・許容範囲は変更しない」（P1 の値では厳密な一致が丸めで崩れる） | P1 の値へ置き換え、deepEqual を近似へ（許容範囲の変更） |
| P2-7 | 跳んでいない浮きでは形を出さない（離地の速さ ≥ 2.5 m/s か、滞空 0.30 秒超から） | Review Major-1・依頼「移動は変えない（跳躍・着地だけ）」 | 跳躍の入力の印だけで絞る（段差からの落下で形が出ない） |
| P2-6 | バーサーカーだけ上位職の補正（右腕の開き） | 計測（頂点で右手が右腰の袋へ入る）・依頼「衣装との干渉」 | 盗賊の形そのものを変える（盗賊に不要な変更） |

## Work Item P3 — 戦闘待機（構え）の腕

Status: DONE（基本職 4 職の段階的な試作。Reviewer PASS。値は Human が保つと決定、**見た目の最終確認待ち**。上位職への展開・PR は保留、merge は禁止。DEC-044）

Design: .ai/reports/CHARACTER-POSE-001-P3-design.md（§5-1 に決定）

Review: .ai/reports/CHARACTER-POSE-001-P3-design-review.md

Baseline: .ai/reports/CHARACTER-POSE-001-P3-baseline.md（H-4）

Prototype: .ai/reports/CHARACTER-POSE-001-P3-prototype.md（branch `claude/character-pose-001-p3`）

- Approval
  - 設計方針と現状調査: DEC-042（D1〜D4・H-1〜H-5）
  - 基本職 4 職の段階的な試作: DEC-043（P-1 評価の定義・P-2 切り替え）
  - 試作の Human Review: DEC-044（剣士の左肘 5 cm を保つ・4 職の値を保つ・見た目の最終承認は保留・上位職は保留・PR は作らない）
  - 上位職への展開・最終仕様・PR・merge は未承認
- 実装
  - `src/core/stance-elbow.js`
  - `13-update-loop.js` の `applyStanceElbowLayer`（P2 の層の直後）
- 対象外: 上位職（`state.job`）・影の旅人・サブ武器・歩きながらの構え・攻撃クリップ・腰・衣装
- Agent Decisions
  - P3-1: 攻撃の始まりは、直前の静止の回し角を量の比で縮める（距離で解き直すと 13〜30 rad/s になった）
  - P3-2: 魔法使いの左手の差分は、4 案から選んだ
  - P3-3: 外向きの方向は、親から体の組みまでのローカル回転の積で求める（毎フレームの行列の更新をしない）

## Work Item P3R — 剣士・盗賊の戦闘待機ポーズと動作の再設計

Status: DONE（Human Review PASS 2026-12-01。P3R 完了。既知の残課題: 構えたままの跳躍の下降・着地で剣士の左の前腕が衣装に入る（将来は独立した作業項目）。Design §13-8-1）

Design: .ai/reports/CHARACTER-POSE-001-P3R-design.md（§12 が次の段階の設計）

- Approval
  - DEC-045: 剣士 W-A・盗賊 R-A・方式 C・腰と胴と脚は別タスク・左右の短剣は独立・DEC-044 は再計測・DEC-042 / 043 の改訂
  - DEC-046: 開発を速める進め方
  - 実装は未承認（承認をお願いする範囲は Design §12-8）
- 採用の値: W-A3・R-A4（`p3r2-metrics.json`）
- 上位職・PR・腰と胴と脚は、今回の対象外

## Implementation Result

### Changed Files
- `.ai/reports/CHARACTER-POSE-001-analysis.md`、`.ai/reports/CHARACTER-POSE-001-assets/`（比較画像 4 枚・計測値 2 つ・計測のスクリプトの写し `.txt` 3 つ）、本 Task
- **`src/`・`tests/` は変えていない**（`git diff 6680ae5..HEAD --stat` は `.ai/` だけ）

### Test Report
- 調査のためテストの変更・実行は無し（コードを変えていない）
- 計測は一時的な Playwright のスクリプト（`tests/` に一時的に置いて実行し、削除。写しは assets）で、ゲームの中の関節の値と顔確認モードの姿を使った

### P1 Changed Files / Test Report
- 変更: 上の P1 Files。`git diff 4372011..HEAD -- src/` は `05-rendering-rig.js` の休めの腕の値とコメントだけ
- Unit 2363 pass（`npm run test:unit`）/ Build 成功 / 関連 E2E 86 pass・1 fail（`base-class-comparison:113`。P1 の前のコードでも並列で 2/8 失敗する既存の不安定さ。単独で pass）
- 詳細は P1 Analysis §7

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Task | DRAFT → ANALYZING | Orchestrator | Human の依頼（調査のみ）。Analysis `5feb456` |
| 2026-11-30 | Task | ANALYZING | Reviewer | Round 1/3 PASS（Minor 3: ひねり・計測の再現性・Task の書式 → 修正）。Analysis の新版 |
| 2026-11-30 | P1 | APPROVED → IMPLEMENTING → TESTING → REVIEWING | Orchestrator | Human の P1 承認。Analysis `607922a` |
| 2026-11-30 | P1 | REVIEWING → DONE | Reviewer → Orchestrator | Round 1/3 PASS（Minor 1・Nit 4 → コメント・記録を修正）。Analysis `a48ebb3`。Human Review 待ち |
| 2026-12-01 | P2 | APPROVED → IMPLEMENTING → TESTING → REVIEWING | Orchestrator | Human の P2 指示。§0（relaxed-idle の例示値）を含む。`bc47bc4` |
| 2026-12-01 | P2 | REVIEWING → CHANGES_REQUIRED → REVIEWING | Reviewer → Implementer → Reviewer | Round 1/3 CHANGES_REQUESTED（Major 1: 坂の浮きで腕の形 → gate で修正・Minor 2・Nit 3）。修正 `9ef0ee8` |
| 2026-12-01 | P2 | REVIEWING → DONE | Reviewer → Orchestrator | Round 2/3 PASS（Nit 3: 1 件は許容として残課題へ、2 件は記録を修正）。Human Review 待ち |
| 2026-12-01 | P2 | DONE（Human Review PASS） | Human → Orchestrator | CI `f4d3f69` success。Decision 1: 腰の向きは別タスク。Decision 2: 剣士の前への出方は今のまま。P2 Analysis §10 |
| 2026-12-01 | P3 | — → DRAFT（設計の整理のみ） | Orchestrator | Human の指示「P3 は設計・対象範囲・干渉リスクの整理まで、実装はしない」。`.ai/reports/CHARACTER-POSE-001-P3-design.md` |
| 2026-12-01 | P3 | DRAFT（設計レビュー） | Orchestrator | Human の依頼「P3 設計レビュー準備」。`CHARACTER-POSE-001-P3-design-review.md`（branch `claude/character-pose-001-p3-review`） |
| 2026-12-01 | P3 | DRAFT（方針と現状調査を承認） | Human → Orchestrator | DEC-042（D1〜D4・H-1〜H-5）。H-4 の現状計測・画像 → `CHARACTER-POSE-001-P3-baseline.md`。実装は未承認 |
| 2026-12-01 | P3 | APPROVED（試作）→ IMPLEMENTING → TESTING → REVIEWING | Orchestrator | DEC-043。基本職 4 職の試作 `173b99e` |
| 2026-12-01 | P3 | REVIEWING → CHANGES_REQUIRED → REVIEWING | Reviewer → Implementer → Reviewer | Round 1/3 CHANGES_REQUESTED（M-1: busy に skillAnim）。修正 `a3c41bf`・`3f5a4ad` |
| 2026-12-01 | P3 | REVIEWING → DONE（試作） | Reviewer → Orchestrator | Round 2/3 PASS。関連 E2E 85/85。Human Review 待ち（上位職・PR は未承認） |
| 2026-12-01 | P3 | DONE（試作。見た目の最終確認待ち） | Human → Orchestrator | DEC-044: 剣士の左肘 5 cm を保つ、4 職の値を保つ（見た目の最終承認は保留）、魔法使いの肩当ては残課題、上位職は保留、PR は作らない。確認の画像は prototype §10-1 |
| 2026-12-01 | P3R | — → DRAFT（調査・設計） | Orchestrator | Human の依頼「P3 改訂」。比較案 5 つをゲーム内で撮影・計測（コードは変えない）。`CHARACTER-POSE-001-P3R-design.md` |
| 2026-12-01 | P3R | DRAFT → REVIEWING → DONE | Reviewer → Orchestrator | Round 1/3 CHANGES_REQUESTED（M-2: W-B・W-C の手が柄の上に無い → 推奨を W-A へ）→ Round 2/3 PASS。Human の判断待ち |
| 2026-12-01 | P3R | DRAFT（次の段階の設計） | Human → Orchestrator | DEC-045（W-A・R-A・方式 C、DEC-042 / 043 / 044 の改訂）、DEC-046（開発を速める）。W-A3・R-A4 の設計と、構え ↔ 攻撃の区間の計算。実装の承認待ち（Design §12-8） |
| 2026-12-01 | P3R | DRAFT（次の段階の設計。Reviewer PASS） | Reviewer → Orchestrator | §12 の Round 1/3 CHANGES_REQUESTED（上位職の構えの保ち方・重大度）→ Round 2/3 PASS。実装の承認待ち |
| 2026-12-01 | P3R | APPROVED → IMPLEMENTING → TESTING → BLOCKED | Orchestrator | Human の実装の承認。実装 `ea1b293`。関連 E2E 88/89（`jump-arm-pose:158`。P3R の前は成功）。停止の条件（保護対象 P2 の変更が要る）に当たるので報告 |
| 2026-12-01 | P3R | BLOCKED → IMPLEMENTING → BLOCKED | Human → Orchestrator | 案 a（跳躍の武器の手の補正を左右対称）を承認・実装。`jump-arm-pose:158` はまだ 0.0314。原因は Combat Idle の揺れ（両手の間隔が待機中に 3.7 cm 変わる）。承認の範囲の外なので報告（Design §13-6） |
| 2026-12-01 | P3R | BLOCKED → IMPLEMENTING → BLOCKED | Human → Orchestrator | 案 d（Combat Idle の揺れを両肩へ同じ量）を承認・実装 `023fbe7`。`jump-arm-pose:158` 成功（3/3）。揺れの間に左の前腕が衣装に入る（W-A3 の構え、案 d なしでも 17/30）。承認の範囲の外なので報告（Design §13-7） |
| 2026-12-01 | P3R | BLOCKED → IMPLEMENTING → TESTING → REVIEWING → DONE | Human → Orchestrator → Reviewer | 案 f（W-A3 の左肘の向き −0.15 rad）を承認・実装 `ba796db`。Review Round 1（M-1 ゲーム中の転身の腕の基準、m-1 サブ武器の型）→ Round 2（M-1b サブ武器を持ったまま転身）→ Round 3 PASS。関連 E2E 93/93。比較画像 4 種。Human Review 待ち |
| 2026-12-01 | P3R | DONE（Human Review PASS） | Human → Orchestrator | P3R を完了。既知の残課題: 構えたままの跳躍の左の前腕（P2 × W-A3、将来は独立した作業項目で別の承認）。許容: 攻撃中に手が柄から離れる（既存のクリップ）・待機の間隔の変化 1.6 cm・正面で刃が顔を隠す。Design §13-8-1 |
