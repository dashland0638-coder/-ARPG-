# MUSIC-AUDIO-REBUILD-001-B — Review (Round 1)

- Reviewer: independent Reviewer (read-only)
- Scope: commit `5f76114` (base `29b2dea` = PR #169)
- Verdict: **CHANGES_REQUIRED**

## Checks run

- `node --test tests/unit/music-state.test.js tests/unit/music-cue-playback.test.js` → 26/26 pass
- `npm run build` → OK
- Playwright was not run (the Orchestrator runs it). Finding 1 predicts that `tests/boss-defeat-bgm.spec.js` fails.

## Root cause

Half of the claimed root cause is real:
- `nextMusicState` held the cue with no condition while `inEvent` was true. The old line was `if (input.inEvent) return { ...s };`.
- `updateCombatMusic` ran only in the playable branch (`14-hud-boot.js:1417`, which requires `!paused && !dialogueActive`).

But the analysis says the duskvillage epilogue is "all in the dialogue state". That is wrong. `playDuskEpilogue` calls `playCutscene` (`14-dungeon-duskvillage.js:1671`), and `playCutscene` sets the module variable `cutscene` (`02-world-common.js:1426`). So the frame loop takes the **cutscene branch** (`14-hud-boot.js:1492`, `else if(state.started && cutscene)`), which comes before the dialogue branch (`:1545`). The fix calls `updateMusicCue` only in the dialogue branch.

## Findings

### 1. [important] The fix does not run during the duskvillage epilogue. Boss BGM still plays through it.

Locations: `src/legacy/parts/14-hud-boot.js:1492-1544` (the cutscene branch has no `updateMusicCue`) and `:1550`.

Failure scenario, which is the reported iPhone bug:
1. The duskvillage boss dies. `finishEnemyDeath` calls `onBossDefeated`, which calls `playDuskEpilogue` and then `playCutscene`.
2. On the death frame, `updateCombatMusic` runs one last time. calm becomes about 0.01.
3. From the next frame on, `cutscene != null`, so only the cutscene branch runs. The music state is frozen at `{cue:'boss', variant:'p2'}`.
4. Each `cutsceneLine` sets `cutscene.waiting = true` (`02-world-common.js:1564`), so the epilogue waits for taps for as long as the player takes. The boss BGM plays the whole time.
5. On the last step, `state.dialogueActive = false` and `showBossResultScreen` runs (`14-dungeon-duskvillage.js:1698-1700`). `showBossResultScreen` does not set `dialogueActive` or `paused`, so the **playable** branch runs under the result screen. The pre-fix code would already count 4 s there and return to explore.

So the audible behaviour in duskvillage is the same before and after the fix.

The same miss applies to:
- the ghostship release: `gsPlayRelease` calls `playCutscene` (`14-dungeon-ghostship.js:2408`)
- the mansion reunion: `playMansionReunion` calls `playCutscene` (`03-dungeons-mansion-temple.js:4419`)
- any other cutscene-based defeat ending

The fix only works for the non-deferred bosses, where the result screen opens with `dialogueActive` true and `cutscene` null.

Effect on `tests/boss-defeat-bgm.spec.js`:
- After the attack loop breaks, the test waits for the epilogue without tapping.
- The cutscene stops at the 「……ありがとう。」 line and the cue stays `boss`.
- So `expect.poll(... /cue:/ ... toBe(false))` should time out at 120 s.
- If the readout catches the tiny death-frame calm (`calm:0.0`), `defeated` becomes true and the poll times out.
- If it does not, the loop clicks through epilogue lines until "ありがとう" appears, then `expect(defeated).toBe(true)` fails.

Required change:
- Advance the music state in the cutscene branch too (one `updateMusicCue(dt)` per frame; the branches are exclusive, so there is no double update).
- Extend test B-2 (`tests/unit/music-state.test.js:117-125`) to assert the cutscene branch, not just the dialogue branch.
- Re-check that the event rule is safe for cutscenes (see Finding 2).

### 2. [important] Once the update runs during cutscenes, "no boss within 18 m" is too weak a signal that the fight is over.

Location: `src/core/music-state.js:44`, with the `boss` input built at `src/legacy/parts/13-update-loop.js:2533-2540`.

The rule `!input.boss && target < MUSIC_EXIT` means "no living, awake boss within `BOSS_RANGE`". Cutscenes move the camera and the player. Failure scenarios once Finding 1 is fixed:
- **Boss phase cutscene with the boss more than 18 m away.** Boss is null and target is 0 (the boss is beyond 14 m), so calm counts. After 4 s the boss BGM fades to explore. When the cutscene ends, `boss` comes back, and `setMusicCue('boss', ...)` from explore starts a **new** boss voice from the top. The boss music is cut mid-fight.
- **Player teleported away during a cutscene, then back.** Same result.

The same edge already exists in the dialogue branch in this commit. If a boss phase dialogue opens while the boss is 18-20 m away, the boss BGM drops after 4 s of reading, and the player cannot move closer during the dialogue. Outside events the same range rule applies, but there the player can close the distance.

Suggested change: during events, count calm only when the fight has really ended. For example:
- no non-dead boss exists in `enemies` at all (dormant counts as alive, so the dusk prelude holds), or
- an explicit "boss defeated" signal.

Then add unit cases for "living boss beyond range during an event → hold".

### 3. [important] The tests do not exercise the real defeat path.

Location: `tests/unit/music-state.test.js:117-125` (B-2).

B-2 is a source-text check that `updateMusicCue(dt)` appears in the dialogue branch. It cannot see that the epilogue runs in a different branch, so it passes while the bug remains. The B-* tests in music-state and music-cue-playback check the pure function and audio.js. They are fine for what they cover, but none of them ties `onBossDefeated`'s actual frame-loop state (`cutscene != null`) to a music update.

The E2E is the only real coverage, and it should fail (Finding 1). Please add a check that covers the cutscene branch. A source-text check on the cutscene branch is the minimum. Better: a unit or integration check that simulates `{dialogueActive:true, cutscene:{...}}`.

### 4. [nit] The analysis table in the Task is wrong.

Location: `.ai/tasks/MUSIC-AUDIO-REBUILD-001-B.md`, Analyzer table, row 「撃破の演出中に終了判定を取りこぼすか」.

It says the epilogue and the result screen are "all in the dialogue state". In fact the epilogue runs in the cutscene branch, and the dusk result screen opens with `dialogueActive=false` (playable branch). Correct this, and the matching sentence in the DEC-053 addendum ("音楽の状態は遊べる間と会話の間の両方で毎フレーム進める").

### 5. [nit] The game-over screen next to a living boss keeps the boss BGM.

Location: `12-progression-ui.js` `triggerPlayerDown` (around line 1262).

`triggerPlayerDown` sets `dialogueActive`. The boss is alive and within range, so the event rule holds `boss` until return or retry, when `buildWorld` calls `playBgm` and `resetMusicCue`. This is not stale (it ends on the world change), and it matches PR #169. Mention it only if the "all combat-end paths" requirement is meant to include defeat by the boss.

## Items checked and OK

- **Default param `target = combatMusicTarget()`** (`13-update-loop.js:2532`): it is evaluated at call time, and `combatMusicTarget` is a function declaration in the same concat scope. Safe.
- **Readout `musicState`** (`14-hud-boot.js:2596`): `let musicState` (`13-update-loop.js:2544`) comes earlier in concat order, and the readout ticks only after boot. No TDZ.
- **`setMusicCue` with `bgmKey == null`** (`audio.js:1107`): it only records the cue. The dialogue branch needs `state.started`, so it never runs at title. In NO_COMBAT_MUSIC worlds (tavern, training ground) it returns explore. In exploration dialogues the cue stays explore with calm 0 (B-10). No side effects.
- **No duplicate fades:** `setMusicCue` is a no-op for an unchanged cue, and the death frame runs the playable-branch update once, then the dialogue branch takes over. The B-2..B-9 audio tests show one 2.5 s fade, resume from the clock position, at most 2 voices, and no revival from a late p2 load or the `killVoice` timer. `audio.js` is unchanged.
- **`returnToTown` / `buildWorld` during the epilogue:** `buildWorld` resets `musicState`, and `playBgm` calls `resetMusicCue()`. No stale state.
- **Narrowed expectation** (`music-state.test.js:44-54`): legitimate. The old assertion "never count during an event" encoded the bug. The new one keeps the intent (no cut while enemies are near during an event). B-6 adds coverage for a living boss, phase variants and no entry during events. Thresholds (4 s / 2.5 s / 0.35 / 0.05 / 18 m) are unchanged.
- **MUSIC-AUDIO-004..007 and v5:** untouched.

---

# Round 2

- Scope: `5f76114..HEAD`. The fixes are in `e37f3cb`; `6bae18c` only adds `console.log(summary)` to the E2E.
- Verdict: **PASS**

## Checks run

- `node --test tests/unit/music-state.test.js tests/unit/music-cue-playback.test.js` → 27/27 pass
- `npm run build` → OK
- I did not run Playwright. I relied on the Orchestrator's report: `tests/boss-defeat-bgm.spec.js` passes in 58 s on the fixed code, and on the pre-fix code the readout stayed at `cue:boss/p2` through the epilogue.

## Round 1 findings

1. **F1 (resolved).** `updateMusicCue(dt)` is now called in the cutscene branch (`14-hud-boot.js:1534-1536`). The playable, cutscene and dialogue branches are exclusive, so there is still exactly one music update per frame. On the death frame, the playable branch's `updateCombatMusic` runs once, and the cutscene branch takes over from the next frame. The duskvillage epilogue, ghostship release and mansion reunion now count calm and return to explore after 4 s.
2. **F2 (resolved).** `bossAlive` counts any non-dead boss, including dormant or far ones (`13-update-loop.js:2533-2539`). During events it suppresses calm (`music-state.js:47`).
   - A boss phase cutscene or dialogue more than 18 m from the boss keeps the boss BGM, so the boss track no longer restarts from the top after the event.
   - The dusk prelude with the boss dormant holds.
   - A defeated boss (`dead = true`) is excluded at once, so the end-of-fight path works.
   - Behaviour outside events is unchanged: walking away from a far boss still returns to explore, as in PR #169 (covered by the second half of B-6).
   - Each scenario world spawns exactly one `buildBoss` (`07-ai-combat.js:417-548`), so a defeat always clears `bossAlive` in those worlds.
3. **F3 (resolved).** The structural test B-2 now checks the cutscene branch and pins the `onBossDefeated → playDuskEpilogue → playCutscene` path, so a regression of F1 would fail it. The new B-6 covers the `bossAlive` hold and release. Together with the E2E, which actually kills the dusk boss, the real defeat path is covered.
4. **F4 (resolved).** The Task's analysis table and plan, and the DEC-053 addendum, now describe the cutscene branch and the result screen in the playable branch correctly.
5. **F5 (accepted as a residual).** On the game-over screen with the boss alive, the boss BGM keeps playing until `buildWorld`/`playBgm` resets it. This is the same as PR #169 and is not stale.

## New observations (nit, non-blocking)

- **N1.** In a boss world, if the player fights normal enemies (battle cue) and then any event starts while the boss is still undefeated somewhere, the battle BGM is held through the whole event. It counts calm only after the event ends. This matches PR #169's "hold during events" behaviour, so it is not a regression.
- **N2.** The combat test arena can spawn several `buildBoss` dummies (`07-ai-combat.js:725,733`). There, `bossAlive` can stay true after one is defeated. This only matters during an event in the arena; outside events the behaviour is unchanged. Arena only, so no action needed.

## Requirement check (Round 2)

- Every combat-end path that goes through an event (cutscene or dialogue) now runs the common BGM end.
- Kept unchanged: 4 s calm, 2.5 s fade, resume from the clock position, at most 2 voices, no duplicate fades or stale revival.
- No changes to `src/audio/*`, the thresholds or MUSIC-AUDIO-004..007 / v5.
- The narrowed test expectation remains legitimate.
- Tavern and training ground: unaffected (NO_COMBAT_MUSIC). Normal exploration and normal battle: unaffected (outside-event logic unchanged).
