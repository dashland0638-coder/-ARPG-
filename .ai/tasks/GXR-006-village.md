# GXR-006-village（村の台詞と水たまり）

Status: REVIEWING

## Approval
- [x] Approved
- Approved by / date / where: Human / 2026-12-31 / 会話（「村の台詞と演出は対照表の通りでOK」）

Implementation: ALLOWED

## Changes
DEC-099 のとおり。`14-dungeon-duskvillage.js`・`12-progression-ui.js`・`14-hud-boot.js`・`walk-talk-ch1.js`（台詞）、`walk-talk.js`（長い行の表示時間）、`village-puddle.js`（core / render）

## 残り
水門の仕掛けの見せ方は MAP-COMBAT の村の分で

## Tests
- unit: sortie-lines・chapter1-mansion-to-village・walk-talk・cutscene-timing・village-puddle・village-decor
- E2E: duskvillage・chapter1-dusk-basics・dusk-village-route・walk-talk-ch1・chapter1-late-scenarios・chapter1-continuous
