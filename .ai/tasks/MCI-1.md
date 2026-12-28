# MCI-1（進行条件の台帳と、洋館の判定の読み替え）

Status: REVIEWING

設計は `.ai/design/MAP-COMBAT-INTEGRATION-001-design.md`。

## Approval
- [x] Approved
- Approved by / date / where: Human / 2026-12-27 / 会話（M-1〜M-4 は推奨どおり、M-5 は対象外）

Implementation: ALLOWED

## Changes
- `src/core/map-objective.js`: 台帳（名前で数える、達成は一方通行、敵が出る前は「未開始」）
- 洋館の大広間と地下奥の扉・階段は台帳を読む。倒す相手と数は以前のまま。ほかの場所は以前の判定のまま
- 倒されずに消えた敵は 1 度だけ持ち場へ戻し、2 度目は数えて先へ進める
- `onProgress` は報酬システムのつなぎ口（今は誰も聞いていない）

## Tests
- unit `map-objective.test.js`
- E2E `map-objective.spec.js`: 1 体倒すごとに、以前の判定と一致する

## Next
- MCI-2: 燭台・光・赤いアーチ・HUD の進行数
