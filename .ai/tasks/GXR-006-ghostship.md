# GXR-006-ghostship（幽霊船の台詞と探索曲）

Status: REVIEWING

## Approval
- [x] Approved
- Approved by / date / where: Human / 2026-12-31 / 会話（3 つの質問への「はい」）

Implementation: ALLOWED

## Changes
DEC-101 のとおり。`14-dungeon-ghostship.js`・`14-hud-boot.js`・`12-progression-ui.js`・`walk-talk-ch1.js`（台詞）、`tools/music-composer/`・`public/audio/bgm/explore-ship.mp3`・`src/audio/asset-manifest.js`（曲）

## 残り
ループの幻影は GXR-009-1

## Tests
- unit: ghostship-story・ghostship-runtime・sortie-lines・chapter1-mansion-to-village・studio-core・studio-bgm・tavern-bgm
- E2E: ghostship-chapter1・walk-talk-ch1・chapter1-late-scenarios・chapter1-tower-to-road・studio・bgm-regression・archer-skill2
