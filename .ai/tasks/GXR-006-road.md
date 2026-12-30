# GXR-006-road（道の台詞と探索曲）

Status: REVIEWING

## Approval
- [x] Approved
- Approved by / date / where: Human / 2026-12-29 / 会話（「対照表の通りに直してOK」「曲もOK」）

Implementation: ALLOWED

## Changes
DEC-090 のとおり。`12-progression-ui.js`・`14-dungeon-road.js`・`14-dungeon-road2.js`（台詞）、`tools/music-composer/`・`public/audio/bgm/explore-road.mp3`・`src/audio/asset-manifest.js`（曲）

## 残り
道標の鈴と朝日の影は GXR-009-5、マップは GXR-005-5

## Tests
- unit: sortie-lines・clocktower-finale・road2-join・road-stranger・studio-core・studio-bgm・tavern-bgm
- E2E: road2-inn・moor・vale・fights・compass・join・finale・ending、chapter1-tower-to-road、shadow-guide、studio、bgm-regression
