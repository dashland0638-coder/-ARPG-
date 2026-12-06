# CHARACTER-MOTION-REBUILD-002 — 職業別の重心・基本姿勢・戦闘姿勢の再設計

Status: PR_OPEN
Base: `main` @ `ab577d8`（CHARACTER-MOTION-REBUILD-001 を含む）
Branch: `claude/visual-rebuild-001-crvz3j`（NEXT-DEVELOPMENT-001 の統合 PR #162 に含める）
Request: Human の追加指示 2026-12-06「CHARACTER-MOTION-REBUILD-002」（Human Decision 不要・既存の承認範囲内で自律実行と明記）

## Goal
盗賊の低い姿勢を基準（個性）として保ったまま、残り 7 職の重心・基本姿勢・戦闘待機・攻撃の姿勢に職業らしい個性を持たせる。
戦闘待機の腰の落としが他の職でも盗賊と同じ高さになっていた（剣士）、探索でも屈み込んでいた（バーサーカー）問題を直す。

## Scope
- 戦闘待機の構え（`05-rendering-rig.js` STANCE / STANCE_UPPER_ARMS の腰・脚・腰の落とし）
- 構えの微細な揺れの沈み（`core/combat-stance.js` CLASS_IDLE / JOB_IDLE_MUL の crouch）
- 上位職の恒久の姿勢（`JOB_POSTURE_BIAS`）と、探索で残す割合（新 `JOB_POSTURE_RELAX_KEEP` / `jobPostureBiasAt`）
- 戦闘態勢のまま走る間の上体（`core/foot-gait.js` COMBAT_RUN の runLean・postureRelief）
- 計測の道具 `tools/visual-capture/posture-measure.mjs`

## Out of Scope
- 盗賊の姿勢・モーション（全部今のまま）
- 移動の速さ・当たり判定・攻撃の時間・回避の性能・ダメージ・AI（数値と判定は触らない）
- 攻撃・スキル・必殺技のクリップの形（構えのキーフレームは STANCE を読むので、始めと終わりの姿勢だけが新しい構えへ揃う）
- 体型（5 頭身）・衣装・武器の形

## Acceptance
- 盗賊の全状態の計測が変更前と同じ
- 剣士・戦騎士・バーサーカー・弓師・鷹の目の戦闘待機の骨盤の高さが盗賊より高く、職ごとに差がある
- バーサーカーの探索の待機が自然に立つ（骨盤 / 脚が他の職と同じ範囲）。構えでは前傾と低さが戻る
- 戦闘態勢の走りで上体が後ろへ反らない
- 歩幅・足滑り（gait-measure）を悪化させない
- Build・Unit・Protocol・E2E が通る。テストを弱めない

## Approval
- [x] Approved
- Approval type: Human の指示で Agent が設計・判断（指示文「Human Decision は不要」）
- Escalation Check: None — E-1: 見た目の姿勢だけで、速さ・判定・時間・数値は変えない。E-6: セーブに触れない。E-7: 依存の追加なし
- Persistence: 許可（branch: `claude/visual-rebuild-001-crvz3j`）

## Files To Change
`src/legacy/parts/05-rendering-rig.js`・`src/legacy/parts/13-update-loop.js`・`src/legacy/concat-plugin.js`・`src/core/combat-stance.js`・`src/core/relaxed-idle.js`・`src/core/foot-gait.js`・`tests/unit/`・`tools/visual-capture/posture-measure.mjs`・`.ai/`

## Status History
| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-06 | Task | — → APPROVED → IMPLEMENTING | Agent | Human の追加指示（Human Decision 不要） |
| 2026-12-06 | Task | IMPLEMENTING → TESTING | Agent | 全 8 職の姿勢・歩行の計測、静止画・連続画 |
| 2026-12-06 | Task | TESTING → REVIEW | Agent | Independent Reviewer Round 1: CHANGES_REQUIRED（足滑りの報告・股関節の開きの跳び・前傾の重み） |
| 2026-12-06 | Task | REVIEW → IMPLEMENTING → REVIEW | Agent | Round 2・3: CHANGES_REQUIRED（報告の値・サブ武器の型）。修正 |
| 2026-12-06 | Task | REVIEW → PR_OPEN | Agent | Round 4: PASS。PR #162 へ統合（merge は Human） |
