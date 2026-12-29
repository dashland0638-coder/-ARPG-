# GXR-002-7-road（道の最終ボス「高原の大角」）

Status: REVIEWING

決定は DEC-089。

## Approval
- [x] Approved
- Approved by / date / where: Human / 2026-12-29 / 会話（「全部合格、段階3の「道」に進めて」）

Implementation: ALLOWED

## Changes
`src/core/bighorn.js`（数値と判断）、`14-dungeon-road2.js`（`updateBigHornAI`・柱への激突・段階の移り変わり）、`07-ai-combat.js`（減り方・体勢・段を越える所）、`foe-marks.js`（長い突進・跳びかかりの印）、`road-foes.js`（近くの手）

## Tests
- unit: bighorn（段階・減り方・手の順・印と判定・12 本の柱すべてに届く）
- E2E: road2-bighorn（柱 → 段階 → 跳びかかり → 三連 → 撃破）、road2-finale・ending・clear-reset

## Known Limitations
- 人が遊んだ時の時間は未計測
