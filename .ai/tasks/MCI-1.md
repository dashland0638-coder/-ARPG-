# MCI-1（進行条件の台帳と、洋館の判定の読み替え）

Status: DONE（MCI-1・MCI-2。PR #204 を merge）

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

### MCI-2（見せ方）
- `src/core/seal-progress.js`・`src/render/seal-device.js`: 大広間は南の扉の上に 4 つの受け皿、地下奥は階段の横の壁に 3 つ＋封の主の皿
- 倒した敵から光が飛び（0.7 秒）、届くと火が灯る。大広間・地下奥の扉は最後の光が届いてから開く
- 封の主（黒衣の執事）へ赤いアーチと菱形の印。入った直後に強く、戦闘中はほぼ消える
- 地図の下（横画面は左下）に「◆◆◇◇ 2 / 4」。数は灯った火の数

## Tests
- unit `seal-progress.test.js`、E2E: 火の数・HUD・台帳の一致と、扉が開く時
- unit `map-objective.test.js`
- E2E `map-objective.spec.js`: 1 体倒すごとに、以前の判定と一致する

## Next
- 装置の音は GXR-008-4 で入れた。初めて見た時の一言は台詞の対照表と一緒に扱う
- 執事の頭上の印は、縦画面の遠い位置では HP バーの裏に入る。見え方は iPhone で確かめる
- MCI-3〜6（村・幽霊船・時計塔・道）は ★1 の合格後
