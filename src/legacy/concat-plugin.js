// A Vite plugin, not a game module. See "なぜ concatenation なのか" in
// ARCHITECTURE.md: the ~500 functions in src/legacy/parts/ still share
// roughly 90 top-level mutable variables (scene, camera, renderer, player,
// walls, doors, enemies, currentWorldKey, ...) that are reassigned directly
// from many different parts - not just mutated through a property, which
// ES modules would allow across files, but rebound outright (e.g.
// `currentWorldKey = 'tavern'`), which they don't. Splitting the source
// into ordered files while keeping them concatenated into one shared scope
// at build time sidesteps that without requiring every one of those
// variables to be threaded through a shared object first. Each part is
// still an ordinary chunk of the same script, not an independent module -
// see ARCHITECTURE.md before assuming a part can safely import/export on
// its own.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PARTS_DIR = path.join(__dirname, 'parts');
const VIRTUAL_SPECIFIER = 'virtual:legacy-core';
// Not the usual '\0'-prefixed opaque id: giving this a path that actually
// sits inside src/legacy/ (even though the file itself doesn't exist) lets
// Vite/Rollup resolve the parts' own relative imports (../core/state.js
// etc.) exactly as if this were legacy-core.js itself.
const RESOLVED_ID = path.join(__dirname, '__legacy-core-concatenated.js');

const HEADER = `// Generated at build/dev time by src/legacy/concat-plugin.js, by
// concatenating src/legacy/parts/*.js (in filename order) into one shared
// scope. Do not edit this output directly - edit the files in parts/.
import * as THREE from 'three';
import { state } from '../core/state.js';
import {
  makePlankTexture, makeMasonryTexture, makeCobbleTexture, makeWallpaperTexture,
  makeStoneTileTexture, makeGrassTexture, applySurfaceDetail, makeNoiseTexture, makeTileTexture,
  getMaxAnisotropy, makeLeatherTexture, makeMetalTexture, makeClothTexture, makeFurTexture, applyBump,
} from '../textures/textures.js';
import { setSfxEar, setSfxHere, setBgmTalkDuck, suspendAudio, bgmDebugInfo, initAudio, resumeAudio, setSfxVolume, sfx, ambient, setBgmVolume, setBgmIntensity, playBgm, setBgmVariant, stopBgm, weaponSwing, setMusicCue, preloadMusicCue, releaseMusicCues } from '../audio/audio.js';
import { initialMusicState, nextMusicState, bossCue, NO_COMBAT_MUSIC, BOSS_RANGE } from '../core/music-state.js';
// 酒場 BGM の加入段階(MUSIC-BGM-TAVERN-002)
import { tavernBgmStage, TAVERN_BGM_STAGES } from '../core/tavern-bgm.js';
import { groupsFromGraph, allCombos, comboKey, comboKeyFromPath, comboProgress, suggestUnseenCombo } from '../core/route-combos.js';
import { applyIncomingDamage, applyOutgoingDamage } from '../core/damage-math.js';
import { NOTICE_KINDS, NOTICE_TOP_MAX, NOTICE_QUEUE_MAX, NOTICE_QUEUE_STALE_MS, NOTICE_REPEAT_MS, NOTICE_HISTORY_MAX, NOTICE_LOG_HISTORY_MAX, noticeRepeatSuppressed, classifyNotice, noticeSpec, noticeAdmit, noticeOrder } from '../core/notice-rules.js';   // 通知の分類・優先度(UI-VISUAL-001)
import { pickWeighted, equipmentStatBonus, equipmentSellPrice } from '../core/loot-math.js';
import { timeLimitForStars } from '../core/scenario-timer.js';
import { groupMansionLamps, pickMansionLampZone } from '../core/mansion-lamp-zones.js';
import { FOREST_PATH, FOREST_HALF_WIDTH, FOREST_SIDE_PATHS, FOREST_BEATS, FOREST_OMEN_POS, MANSION_TOWER, distToForestPath, forestClearance, forestDepthAt, forestMood, planForestTrees, planForestDressing, makeForestRng, FOREST_CHASMS, forestPits, forestChasmRails, forestPathPieces } from '../core/mansion-forest.js';   // 森の洋館の森(ENVIRONMENT-FIX-001)
import { tuftGeometry, crownGeometry, craggyGeometry, gableGeometry, roadRibbonGeometry, roadRibbonMaterial } from '../render/road-land.js';
import { makeForestTrees, makeForestRocks, forestTreeSharedAssets, forestPathMaterial, paintForestPath, forestTuftMaterial, makeForestTufts } from '../render/forest-trees.js';
import { turnTowardAngle, turnBudget, resolveTurnRate, angleDiff } from '../core/enemy-facing.js';
import {
  punishWindowMultiplier, staggerGain, canGainPosture, gainPosture, stepPostureRecovery,
  mobPostureMax, bossPostureMax, postureDecayPerSec, POSTURE_RECOVERY_DELAY_SEC,
} from '../core/stagger-math.js';
import { punishWindowState, POST_ATTACK_RECOVERY_SEC } from '../core/punish-window.js';
import { enemyTier, shouldInterruptOnBigFlinch, bigFlinchInterrupt, TIER } from '../core/enemy-tier.js';
import { isGuardianType, shouldUseGuardianBreak, stepGuardHold, guardBreakPlan, guardBreakCancel, chargeHitRadius, chargeDamage, isFrontAttack, guardianAbsorbs, guardianDamage, GUARD_BREAK_TELEGRAPH_SEC, GUARD_BREAK_COOLDOWN_SEC, GUARD_FRONT_DAMAGE_MUL, GUARD_HOLD_SEC } from '../core/guardian-break.js';
import { isPartyHostile, aggroOnDetect, aggroOnDamage, stepLeash } from '../core/enemy-aggro.js';
import { createTurns, stepTurns, askTurn, keepWaiting, waitMove, stepSquadAlert, isAttacking } from '../core/attack-turns.js';   // 敵の攻撃の順番と群れの気づき(GXR-002-5)
import { resolveStaggerReaction } from '../core/combat-result.js';
import { buildCheckAction, versionLabel, reloadMarker, reloadUrl, titleIsIdle } from '../core/build-check.js';
import { playPerfEnabled, createPlayPerf, playPerfFrame, playPerfLine, playPerfSummary } from '../core/play-perf.js';   // 通常プレイの性能の記録(?perf=1。CHAPTER-1-FINALIZATION-002)
import { telegraphLead, isTelegraphing, predictLeadPosition, canTurnAssist, assistedAimYaw, TURN_ASSIST_DODGE_WINDOW } from '../core/predictive-aim.js';
import { meleeHitTest, surfaceDistance } from '../core/melee-hit.js';
import { canEnemyStep, isStompableState, ENEMY_STEP_STAGGER, ENEMY_STEP_BOUNCE_VY } from '../core/enemy-step.js';
import { isBasicComboClip, clipFracAt, impactFrac, moveOutReady, swingSfxDelay } from '../core/swing-timing.js';
import { ACT, AGILE, ATTACK_STEP, attackFoot, attackLead, buildNextClips, nextGait, lungeOffRequested, phaseDistance, motionNextRequested, SHEATH, VICTORY_SWORD } from '../core/motion-next.js';
import { ROGUE_ARM, ROGUE_ATTACK_STEP, ROGUE_BODY, ROGUE_DODGE, ROGUE_HOLD, ROGUE_STOW, buildRogueClips, rogueClipName, rogueGait, ROGUE_AGILE, rogueBounce } from '../core/motion-next-rogue.js';   // CHARACTER-REBUILD-NEXT(比較用の姿だけ)
import { ARCHER_AGILE, ARCHER_ARM, ARCHER_ATTACK_STEP, ARCHER_AUX, ARCHER_BODY, ARCHER_DODGE, ARCHER_HOLD, archerOrigin, arrowShowOffset, ARCHER_REST, BOW, archerClipName, archerGait, buildArcherClips } from '../core/motion-next-archer.js';
import { createMotionNext } from '../render/motion-next.js';
import { weaponSwingCue, scheduledSwingSfxDelay, swingSfxLead, BREAK_SWING } from '../core/weapon-sfx.js';
import { pickSoftLockTarget, holdsSoftLock, SOFT_LOCK_TURN_RATE } from '../core/soft-lock.js';
import { MAGE_AGILE, MAGE_ARM, MAGE_ATTACK_STEP, MAGE_AUX, MAGE_BODY, MAGE_DODGE, MAGE_HOLD, MAGE_REST, STAFF, boltShown, buildMageClips, mageClipName, mageGait, mageOrigin, mageSwingClip } from '../core/motion-next-mage.js';
import { WANDERER_AGILE, WANDERER_ARM, WANDERER_ATTACK_STEP, WANDERER_AUX, WANDERER_BODY, WANDERER_DODGE_NEXT, WANDERER_HOLD, WANDERER_REST, buildWandererNextClips, wandererClipName, wandererGait } from '../core/motion-next-wanderer.js';
import { BERSERKER_AGILE, BERSERKER_ARM, BERSERKER_ATTACK_STEP, BERSERKER_AUX, BERSERKER_BODY, BERSERKER_DODGE, BERSERKER_HOLD, BERSERKER_REST, BERSERKER_SHEATH, BERSERKER_STOW, berserkerClipName, berserkerGait, buildBerserkerClips } from '../core/motion-next-berserker.js';
import { KNIGHT_AGILE, KNIGHT_ARM, KNIGHT_ATTACK_STEP, KNIGHT_AUX, KNIGHT_BODY, KNIGHT_DODGE, KNIGHT_DRAW, KNIGHT_HOLD, KNIGHT_REST, KNIGHT_SHEATH, buildKnightClips, knightClipName, knightGait } from '../core/motion-next-warknight.js';
import { archerDistanceBonusMul } from '../core/archer-distance.js';
import { HAWKEYE_AGILE, HAWKEYE_ARM, HAWKEYE_ATTACK_STEP, HAWKEYE_AUX, HAWKEYE_BODY, HAWKEYE_BOW, HAWKEYE_DODGE, HAWKEYE_HOLD, HAWKEYE_REST, buildHawkeyeClips, hawkeyeClipName, hawkeyeGait, hawkeyeOriginShift } from '../core/motion-next-hawkeye.js';
import { ARCHMAGE_AGILE, ARCHMAGE_ARM, ARCHMAGE_ATTACK_STEP, ARCHMAGE_AUX, ARCHMAGE_BODY, ARCHMAGE_DODGE, ARCHMAGE_HOLD, ARCHMAGE_REST, BOOK, archmageClipName, archmageGait, archmageOrigin, archmageSwingClip, buildArchmageClips } from '../core/motion-next-archmage.js';
import { HAWK_MARK, HAWK_SKILL, HAWK_ULT, ORBIT, diveTime, divePoint, hawkAloft, justRelease, orbitPoint, pickPrey, ultMarks } from '../core/hawk.js';
import { createHawk, createHawkMark } from '../render/hawk.js';
import { FOLK_SCALE, folkDef, folkStride } from '../core/tavern-folk.js';
import { createFolk, folkSetState, loadFolkSet } from '../render/tavern-folk.js';
import { foeFigureSet, roadFoeKind } from '../core/foe-figures.js';
import { createGuardianStatue, createRoadFigure, updateRoadFigure } from '../render/road-figure.js';
import { createClockFigure, createWardenFigure, isClockFoe, updateClockFigure } from '../render/clock-figure.js';
import { createCaptainFigure, createShipFigure, disposeShipFigure, throwCaptainChain, updateCaptainFigure, updateShipFigure } from '../render/ship-figure.js';
import { FOE_SIZE, foeBarHeight, foeSizeKind, foeSizeScale } from '../core/foe-size.js';
import { castFoeFigure, createFoeFigure, disposeFoeFigure, foeSetState, loadFoeSet, updateFoeFigure } from '../render/foe-figure.js';
import { createVillageFigure } from '../render/village-figure.js';
import { createEchoFigure, disposeEchoFigure, updateEchoFigure } from '../render/echo-figure.js';
import { installLightRange } from '../render/light-range.js';
import { castLordFigure, createLordFigure, disposeLordFigure, updateLordFigure } from '../render/lord-figure.js';
import { ECHO_MIRROR, ECHO_FLOW, ECHO_CHAIN, ECHO_WAIT, ECHO_HOME, echoNextMove, echoInRoom, echoHideMul, echoPostureMul, echoHoldDamage, echoFlowLine, echoOnLine } from '../core/echo-rhythm.js';
import { TRAIN_ID, TRAIN_NAMES, GEAR_DROP_SEC, trainStation, trainDone } from '../core/tower-train.js';
import { makeTowerTrain } from '../render/tower-train.js';
import { WARDEN_HAND, WARDEN_DIAL, WARDEN_REWIND, WARDEN_WAIT, WARDEN_PHASE_HP, wardenNextMove, wardenGuardMul, wardenPostureMul, wardenHoldDamage, wardenBeat, wardenFill, wardenHeld, wardenDialYaw, wardenHandHit, wardenInRoom, wardenRewindTo } from '../core/tower-warden.js';
import { makeWardenHands, poseWardenHands } from '../render/warden-hands.js';
import { TURN_STRIKE, spinOffset, stickUnchanged, turnStrikeAim } from '../core/turn-strike.js';
import { ROGUE_SLIP, slipClear, slipPath } from '../core/rogue-slip.js';
import { ARCHER_EYE, eyeAimYaw, eyeMarkLook } from '../core/archer-eye.js';
import { CAST_CROWD, CAST_HASTE_SEC, castCrowdMul, MAGE_CAST, CAST_CANCEL_CD, CAST_CHAIN, CAST_CYCLE_K, isCastClip, CAST_SEEK, castGrow, castPlan, castSink, castSteer, castTarget } from '../core/mage-cast.js';
import { BOW_ULT, ASSIST, drawRatio, drawPose, assistYaw, shotReach } from '../core/bow-ult.js';
import { MAGE_IMPACT_AOE_RADIUS, mageImpactAoeDamage } from '../core/mage-impact-aoe.js';
import { DUSK_ENTRY, DUSK_ROOMS, duskRoomById, duskRoomAt, duskAmbienceZoneFor, DUSK_SLUICE_Z, DUSK_SLUICE_BLOCKS, DUSK_FLOOR_Y, duskFloorYAt } from '../core/dusk-village-map.js';
import { planCutsceneTiming, cutsceneStepDelta } from '../core/cutscene-timing.js';
import { duskBandPosAtZ, duskLight, advanceDuskTarget, stepDuskBandPos } from '../core/dusk-light.js';
import {
  shouldSplit as mirrorShouldSplit, tellContrast as mirrorTellContrast,
  rippleInterval as mirrorRippleInterval, turnRate as mirrorTurnRate,
  windupPlan as mirrorWindupPlan, stepRipple as mirrorStepRipple,
  stepReform as mirrorStepReform, observeReaches,
  PROVISIONAL_CLONE_COUNT, PROVISIONAL_SPLIT_RADIUS, PROVISIONAL_REFORM_SEC,
  OBSERVE_LIGHT_SEC, OBSERVE_RADIUS,
} from '../core/mirror-shade.js';
import {
  aggroTarget, pickLureTarget, stepDecoyLife, decoyPullFor,
  PROVISIONAL_PHANTOM_LIFE_SEC, PROVISIONAL_PHANTOM_LURE_RADIUS,
} from '../core/decoy.js';
import {
  makeAttackSnapshot, replayPlan, consumeSnapshot, isCopyable as isCopyableAttack,
  PROVISIONAL_COPY_DELAY_SEC, PROVISIONAL_COPY_POWER_MUL,
} from '../core/attack-snapshot.js';
import {
  canGrow as foamCanGrow, stepGrowth as foamStepGrowth, growthOffset as foamGrowthOffset,
  foamCapFor, PROVISIONAL_FOAM_START, PROVISIONAL_FOAM_MAX,
} from '../core/foam-swarm.js';
import { waypointsFor, findWaypoint } from '../core/scenario-waypoints.js';
import {
  TEST_CHAPTERS, DEFAULT_TEST_CHAPTER, START_KIND, chapterOfScenario, testScenariosFor,
  startOptionsFor, resolveTestStart, canWriteNormalSave, canDeleteNormalSave,
} from '../core/test-scenario-select.js';
import {
  recordPosition, positionAt, pruneHistory, historySpan,
  PROVISIONAL_HISTORY_SEC, PROVISIONAL_HISTORY_STEP,
} from '../core/position-history.js';
import {
  planNet, stepNet, netHits, canThrow as canThrowNet, netLookback, netArmSec,
  PROVISIONAL_NET_CD, PROVISIONAL_NET_RANGE, PROVISIONAL_NET_RADIUS,
  FISHER_MELEE_RANGE, fisherMeleeDamage, createFisherMelee,
  fisherMeleeWindingUp, fisherMeleeProgress, stepFisherMelee, tickFisherMeleeRecovery, cancelFisherMelee, netTelegraph,
} from '../core/memory-fisher.js';
import {
  PROVISIONAL_MARKET_WAVES, dueWaves, allWavesFired,
} from '../core/encounter-waves.js';
import {
  CHAPTER1_ORDER, stageFor as chapter1Stage, nextScenario as chapter1Next,
  isMainline as isMainlineScenario, mainlineAvailable, chapter1Complete,
  offeredScenarios, resolveCast, castAfterMeeting, shouldSwitchCast, isForwardSwitch,
} from '../core/chapter1-progress.js';
import {
  legacyGrowthEnabled, TEST_RULES, normalizeTestRules, weaponUsableBy, defaultSkill1For, hudLabel, joinSceneReady, smithFacilityAvailable,
} from '../core/chapter1-rules.js';
// 帰還と交代の一幕(CH1-EXP X-5)
import { retiredCastKeys } from '../core/chapter1-rules.js';
import {
  PHASE_BURST_TELEGRAPH_SEC, phaseBurstTelegraphed,
  createPhaseBurstQueue, enqueuePhaseBurst, advancePhaseBurst, cancelPhaseBurst,
} from '../core/phase-burst.js';
import { threatOf, hasOwnTell, onScreen, threatGain } from '../core/threat-cue.js';
import { devUiEnabled, uiProtoEnabled } from '../core/dev-ui.js';
import { isTestApp } from '../core/pwa-entry.js';
import { uiProtoIcon, uiProtoWeaponIcon } from '../core/ui-proto-icons.js';
import {
  phaseFor as villageEchoPhase, 
  nextSummon as villageNextSummon,
  defersResultScreen,
  PHASE_2_HP as VILLAGE_PHASE_2_HP, PHASE_3_HP as VILLAGE_PHASE_3_HP,
} from '../core/village-echo.js';
/* テストモードのボスの分身の確認(PR #100 の実機確認用。テストモードの間だけ効く) */
import { guestMayFight, phase3TestHp, bossDamageHeld, nextBossPhaseTarget } from '../core/test-boss-check.js';
/* PR ごとの実機確認プレビュー(DEV-PREVIEW-001)。プレビューのセーブ・設定のキーを分ける */
import { previewInfo, previewStorageKey } from '../core/dev-preview.js';
/* テストモードのデバッグ用の強さ(TEST-MODE-CURRENT-001。テストモードの間だけ効く) */
import { applyTestStatScale, nextTestStatScale, normalizeTestStatScale, testStatScaleLabel,
  testModeGrowthState, applyXpGain, xpToNextForLevel } from '../core/test-debug.js';
import {
  phaseFor as wardenPhaseFor, echoCountFor, echoDelay, recordAction,
  dueEchoes, pruneRecords, stepEcho, echoStrikes, actorTell,
  PROVISIONAL_ECHO_LIFE_SEC, PROVISIONAL_ECHO_RADIUS, PROVISIONAL_ECHO_WINDUP_SEC,
  PROVISIONAL_OPERATE_SEC, PROVISIONAL_MOVE_SEC,
  KEEPER_STRIKE_FRAC, KEEPER_ECHO_SOURCE, echoHarmAt, keeperTelegraphProgress, keeperTelegraphFor,
  echoHasTelegraph, echoTelegraphProgress, BOSS_ECHO_SOURCE,
} from '../core/warden-echo.js';
/* 観測の灯の見え方(CH1-DUSK-IMMERSION C) */
import { OBSERVE_CUE, OBSERVE_MOTE_Y, observeFade, showObserveMote, observePulse } from '../core/observe-light-cues.js';
/* 宵待ちの村の夜の灯り(CH1-DUSK-IMMERSION B) */
import { DUSK_NIGHT_LIGHTS, DUSK_NIGHT_LAMP_PLAN, WALL_LAMP_OUT, lampAnchor } from '../core/dusk-night-lights.js';
/* 宵待ちの村の敵の見た目(CH1-COMP W3-E)。配色・体つき・足元の輪の半径(= 判定の半径)・姿勢 */
import {
  VILLAGE_PALETTE, VILLAGE_FINISH, VILLAGE_PROPORTIONS, VILLAGE_GHOST, FOAM_FIGURE, FOAM_CLUSTER, FOAM_SCALE, WARDEN_SCALE, VILLAGE_RING_MIN_Y,
  foamHitRadius, villageHitRadius, MIRROR_STRIKE_RADIUS, MIRROR_STRIKE_SEC, FOAM_CONTACT_RADIUS, bossMeleeHitRadius,
  DUSK_BOSS_ECHO_SCALE, RING_COLORS, RING_STYLE, ECHO_FIGURE_COLOR, ECHO_OPACITY,
  mirrorRingProgress, foamRingVisible, bossMeleeRingProgress,
  mirrorPose, keeperPose, echoPose, copyMimicProgress,
  BOSS_CLONE_TELL, bossCloneHitRadius, ECHO_BOSS_LOOK, ECHO_BOSS_NET_PROFILE, echoBossLayerSpread, echoBossHeadTwitch,
  ECHO_BOSS_TIME, echoBossDelayScale, echoBossSink, echoBossStepDue, echoHistPush, echoHistAt, echoDropShells,
} from '../core/dusk-enemies.js';
/* 第一章③ 幽霊船(GHOSTSHIP-REBUILD-002)。部屋・通路・帰還不能の規則と、船長の攻撃表 */
import {
  GS_ENTRY, GS_ROOMS, gsRoomById, gsRoomAt, GS_ARRIVALS, GS_PASSAGES, GS_ANCHOR_DOOR, gsPassageById, gsPassageState,
  GS_DECKS, gsCopyOffset, GS_DOORS, GS_GATES, gsRoomLabel, GS_MESS_TABLE, gsRoomPresent, gsOpening,
  GS_PLATES_BEFORE, GS_PLATES_AFTER, gsRollcallTags, gsPlateSeat, GS_MARKS, GS_CHAIN, gsLightFor, gsAmbienceZoneFor, GS_CHESTS, GS_MIMICS,
} from '../core/ghostship-map.js';
import {
  captainPhaseFor, CAPTAIN_SHIFT_SEC, CAPTAIN_BREATH_SEC, CAPTAIN_ATTACKS, captainAttackPlan, captainAttackCooldown,
  captainAttackChoice, captainFanHit, chainLineHit, chainPullDest,
  captainGuardMul, captainPostureMul, captainHoldDamage, captainRecovery, CAPTAIN_STUCK_SEC,
} from '../core/ghostship-captain.js';
/* 新しい「道 — その先へ」(ROAD-VISUAL-003)。作業中はテストモードの「道(新)」だけ */
import {
  ROAD2_X0, ROAD2_X1, ROAD2_CX, ROAD2_Z0, ROAD2_Z1, ROAD2_AREAS, ROAD2_ENTRY, ROAD2_CAMPS, ROAD2_ROUTES, ROAD2_FIGHTS, ROAD2_GUARDIAN, ROAD2_MOOR, ROAD2_VALE, ROAD2_FINALE, road2HollowInterior,
  ROAD2_LANDMARKS, ROAD2_RING, ROAD2_RUIN, areaById as road2AreaById, areaAt as road2AreaAt,
  visibleAreaIds as road2VisibleAreaIds, blockedRects as road2BlockedRects,
  road2Slabs, road2Obstacles, road2GroundAt, road2SurfaceAt, ROAD2_STAIR, ROAD2_TERRAIN, ROAD2_VISTAS, ROAD2_LANTERNS, ROAD2_GUIDEPOSTS, ROAD2_BANDS,
  ROAD2_WATER, ROAD2_OUTER_Y,
} from '../core/road-map.js';
import { ROAD2_BELLS, BELL_DELAY, BELL_CALM_R, bellSwing, bellCalm, dawnStretch, DAWN_LEN } from '../core/road-bells.js';
import { compassStep, roadDirectionAt, compassMainXAt, compassNextDestination, compassDestination, ROAD2_ANOMALIES } from '../core/road-compass.js';
import { roadDaylight, roadDaylightTarget, roadDaylightStart, advanceRoadDaylight, stepRoadDaylight, stepRoadWeight } from '../core/road-daylight.js';
import { ROAD2_CHESTS, roadChestReward } from '../core/road-rewards.js';
import { scenarioWorldKey, scenarioKeyForWorld } from '../core/scenario-world.js';
import { ROAD2_WALL_SHADOW, ROAD2_ECHO_ZONES, ROAD2_ECHO_NOTICE_SEP, shadowLightDir, shadowCastable, echoZoneAt, nearEchoZone, echoLineFor, pushPoseFrame, pickPoseFrame } from '../core/road-wall-shadow.js';
import { newBanterState, queueBanter, stepBanter, walkTalkBlock, walkTalkPartyOk, walkTalkLines, WALK_TALK_STALE_SEC } from '../core/walk-talk.js';
import { WALK_TALK_CH1 } from '../core/walk-talk-ch1.js';
import { HORN_CHARGE, HORN_LEAP, HORN_TELL, HORN_REST, HORN_CRASH, HORN_CHAIN, HORN_RANGE, HORN_EXECUTE_CAP, hornHideMul, hornPostureMul, hornHoldDamage, hornPhaseFor, hornNext, hornOpening, hornLanding, hornHitsPillar } from '../core/bighorn.js';   // 高原の大角
import { roadNearKind, roadNearChoice, pushMove } from '../core/road-foes.js';   // 道の敵が近くで出す手(GXR-002-6)
import { allyJoined, allyDamageMul, pickAllyTarget, allyShotMove, markExit, allyDodgeAt, createAllyLife, allyKneeling, hurtAlly, stepAllyLife, KNEEL_SEC, KNEEL_NEAR } from '../core/ally-role.js';   // 支援の役割(GXR-002-8)
import { createLessons, stepLessons, lessonText } from '../core/forest-lessons.js';   // 森で操作を覚える案内(GXR-005-6)
import { groundWithHoles, makeForestChasms, forestChasmMaterial } from '../render/forest-chasm.js';
import { GUARDIAN_FOCUS_SEC, canFocusAlly, stepGuardianFocus, guardianFacingTarget, guardianMayWake, foesFit, GUARDIAN_MAX_FOES } from '../core/road-guardian.js';
import {
  WANDERER_KEY, WANDERER_ECHO, WANDERER_COMBAT, WANDERER_COMBO_LENGTH, WANDERER_COMBO_CLIPS, WANDERER_LUNGE,
  WANDERER_SKILL1, WANDERER_SKILL2, WANDERER_STANCE, WANDERER_RELAXED, WANDERER_GRIP_OFFSET,
  WANDERER_ECHO_LAG, WANDERER_STRIKE, WANDERER_HAND_SCALE, SHADOW_HAND_SHAPE,
  wandererRigKey, buildWandererClips, planEcho, planStrike, handTargetPoint, pushEcho, stepEchoes, echoArcHit, echoCircleHit, lineHit, shadowPassEnd,
} from '../core/wanderer-style.js';   // 影の旅人の戦い方(WANDERER-RENEWAL-001、17-wanderer-style.js)
import { ROAD_JOINER, ROAD_JOIN_AREA, roadSupportOptions, roadCompanions, recordRoadArea, roadJoinedFromArea, roadStartCamp, sanitizeRoadArea } from '../core/road-party.js';
import { isBackAttack, rogueBackAttackDamageMul } from '../core/rogue-back-attack.js';
import { attackLungeDistance, walkFor, lungeFor, lungeSeconds, lungeStep, lungeFinished, lungeProgress } from '../core/attack-lunge.js';
import {
  airAttackKind, isRising, enemyWeightClass, isFlying, upliftFor, upliftOffset,
  uppercutStaggerMul, UPPERCUT_DMG_MUL, UPPERCUT_HEAVY_FLINCH, UPLIFT_DURATION, FLYER_DROP_TIME,
} from '../core/uppercut.js';
import {
  combatStanceWeight, refreshCombatStance, idleProfile, combatIdleOffsets, blendPose,
  settleBoost, buildCombatIdleTarget, jobPostureBias, jobPostureBiasAt, createHipSpreadMemory, easeHipSpreadSwitch, stepWaistShift,
  hasDedicatedIdleProfile,
  COMBAT_STANCE_HOLD, COMBAT_STANCE_FADE, SETTLE_SECONDS,
} from '../core/combat-stance.js';
// Debug Motion Preview の行の組み立て(デバッグモード時のみ呼ばれる)
import { motionDebugLines, motionStateLabel } from '../core/motion-preview.js';
/* 体型(頭身)の比較プロトタイプ(CHARACTER-BODY-001 Phase 1。?dev=1 の顔確認モードだけ、18-face-preview.js) */
import { BODY_PROTO_SPECS, BODY_LEGACY_475, BODY_STANDARD_KEY, makeBodyProtoRow, makeSheetRowFor, bodyMetrics, pickProtoPoseFrames } from '../core/body-proportion.js';
/* 足首の角度の規則(CHARACTER-BODY-001 A。13-update-loop.js の updateFootPose・18-face-preview.js) */
import { FOOT_POSE, footAnklePitch, heelLiftMaxAngle } from '../core/foot-pose.js';
/* 接地の補正(CHARACTER-BODY-001 B。沈んだ足だけ脚の 2 関節 IK) */
import { groundLegIK, legSoleLowest, solveTwoBone } from '../core/leg-ik.js';
// 非戦闘時(酒場・探索)の待機。揺れの式は combat-stance.js と共有し、
// 振幅の表と「休めの姿勢」だけが別 ―― Combat Idle 側の計算は変えていない
import {
  buildRelaxedIdleTarget, relaxedIdleProfile, stepRestBlend, REST_STOP_RATE,
  locomotionArmBase, locomotionMix, RELAXED_WALK_ARM_SWING, RELAXED_WALK_UPPER,
  relaxedWalkStance, locomotionElbowBend, stepArmSwingAmp,
} from '../core/relaxed-idle.js';
/* 跳躍・着地の腕の層(CHARACTER-POSE-001 P2。13-update-loop.js の applyJumpArmLayer) */
import {
  JUMP_ARM_POSE, jumpArmPhase, jumpArmTarget, stepJumpArmOffset, zeroJumpArm, jumpArmLead, jumpArmIsZero,
  jumpAirGate, resetJumpArm,
} from '../core/jump-arms.js';
/* 戦闘待機の肘の向き(CHARACTER-POSE-001 P3、基本職 4 職の段階的な試作。DEC-042 / DEC-043) */
import {
  STANCE_ELBOW, stepStanceElbow, stanceElbowTarget, swivelElbowOut, swivelByTurn, preOffset, closestEulerXYZ,
} from '../core/stance-elbow.js';
/* 武器の収納・抜刀・納刀。combatStanceT(= 戦闘状態)はそのままで、
   「武器がどこにあるか」だけを別の軸として持つ。キャラクター単位の
   状態なので Chapter 2 の 3 人パーティでもそのまま使える */
import {
  WEAPON, createWeaponState, stepWeaponState, weaponBlend, canAttack,
  queueAction, takeQueued, clearQueued, resetWeaponState,
  drawTimesFor, queueTtlFor, isStowed, armWeaponNow,
} from '../core/weapon-state.js';
/* 撃破 → イベント演出 の境界で落とす戦闘状態。メッシュの取り外しは
   legacy 側(endCombatPresentation)で、ここは「どのキーを落とすか」の表 */
import {
  clearTransientCombatState, hasTransientCombat,
  PENDING_COMBAT_KEYS, ATTACK_ANIM_KEYS,
} from '../core/combat-cleanup.js';
/* 戦闘 / 非戦闘のカメラ。距離と高さのプロファイルを1つのスカラーで
   混ぜるだけで、向き(camYaw)には触れない */
import {
  EXPLORE_CAMERA, INDOOR_CAMERA_DIST, COMBAT_CAMERA, stepCombatCamBlend, cameraProfileAt,
  targetDistanceBonus, stepDistanceBonus, cameraTierParams,
  COMBAT_CAM_IN_RATE, COMBAT_CAM_OUT_RATE, COMBAT_DIST_BONUS_MAX,
} from '../core/battle-camera.js';
/* 戦闘の構図(GXR-003-3 / 003-4)。自分と危ない相手の頭と足元を、HUD を除いた枠に収める */
import {
  safeFrame, bossRig, choosePitch, neededZoom, stepZoom, stepPitch, chooseSlide, stepSlide, sideToTurn, turnCamToward,
  HERO_H, FIELD_ZOOM_MAX, BOSS_ZOOM_MAX, THREAT_RANGE, NEAR_RANGE, FRAME_MAX, TURN_MAX_FIELD, TURN_MAX_BOSS, TURN_DEAD_BOSS,
} from '../core/battle-framing.js';
/* カメラの司令塔(GXR-003-1)。どの画を見せるかの優先順と、カメラへの当て方 */
import {
  makePose, directCamera, applyCameraPose, bossTalkPose, shotPose, panPose, playPose, LOCK_ON_LOOK,
} from '../core/camera-director.js';
/* 探索 / 戦闘 / 特殊俯瞰の3モード(CHAPTER1-EXPERIENCE-REBUILD-001) */
import {
  worldCameraMode, overviewZoneAt, vistaZoneAt, stepLookAhead, VISTA_CAMERA, stepWeight, easeWeight, cameraRigAt,
  cameraRayFraction, collidedDistance, stepCollideDistance, liftAboveGround, collideRise, followFarPlane,
  FOLLOW_CAMERA, chooseSwing, stepSwing, seeThroughDistance, lateralClearance, stepCrampState, stepSeeAmount, clampBelowCeiling, SEE_RISE, seeNearDistance, clearOfWalls, isSeeWall, isSolidWall,
} from '../core/explore-camera.js';
/* CAMERA-VISUAL-REBUILD-001: 洋館の壁の部品(見た目だけ)と、背面カメラの前の壁を透かすシェーダの差し込み */
import { manorLayoutPieces, manorRoomHeight, manorCeilingAt } from '../core/manor-architecture.js';
import { makeManorFacade, makeManorRoomDecor, manorDecorMaterials, booksOnShelf, liftManorShadows } from '../render/manor-decor.js';   // 洋館の飾り(GXR-005-1)
import { decorRng } from '../core/manor-decor.js';
import {
  shipEchoScene, echoMirror, echoTrack, echoScenery, echoNooks, trailingSteps,
  ECHO_LAG, ECHO_PLACE, ECHO_SELF_SEC, ECHO_STEP_GAP, ECHO_LAMPS_MAX, OMEN_ROOMS,
} from '../core/ship-echo.js';   // 幽霊船のループの幻影(GXR-009-1)
import { makeTowerDecor, poseTowerHands, poseTowerFlags } from '../render/tower-decor.js';   // 時計塔の飾り(GXR-005-4)
import { makeShipDecor, swingLamps } from '../render/ship-decor.js';   // 幽霊船の飾り(GXR-005-3)
import { shoreTrees, shoreTufts } from '../core/village-decor.js';   // 宵待ちの村の飾り(GXR-005-2)
import { makeVillageDecor, villageDecorMaterials, villageRoofGeometry, villageShapes, roofPlace } from '../render/village-decor.js';
import { PLAZA_PUDDLE, newPuddleState, stepPuddle, dawnPuddles } from '../core/village-puddle.js';   // 水たまりに映るもの(GXR-006-village)
import { makePuddleFolk, makeDawnPuddles, setPuddle } from '../render/village-puddle.js';
import { createSeeThroughUniforms, attachSeeThrough, setSeeThrough } from '../render/see-through.js';
import {
  stepVisibility, minimapVisible, threatHighlight, bearingLabel,
  SIGHT_RANGE, THREAT_SENSE_RANGE,
} from '../core/enemy-visibility.js';
import {
  isFinishable, canExecute, executionStyle, executionDamage,
  EXECUTION_HP_RATIO, EXECUTION_ULT_BONUS, EXECUTION_HITSTOP_MAX,
} from '../core/execution.js';
/* Break → Execution Window(Phase 4)。体幹を崩した直後の短い窓と、
   その窓で成立する処刑のダメージ。既存の knockedDown の内側に時間を
   切るだけで、新しいステートマシンは足していない */
import {
  BREAK_STATE, BREAK_LEAD_SEC, EXECUTION_WINDOW_SEC, EXECUTION_AIM_ANGLE,
  openExecutionWindow, stepExecutionWindow, clearExecutionWindow,
  isExecutable, breakState, pickExecutionTarget, executionRange,
  executionBreakDamage, consumeExecutionWindow, endExecution, shouldFinishOff,
  BREAK_HITSTOP, BREAK_HITSTOP_MAX,
} from '../core/break-window.js';
/* normalizeAngle は 05-rendering-rig.js が同名の関数を既に持っている
   (連結後は1つのスコープなので二重宣言になる)。look-rig 側の
   normalizeAngle は distributeLook が内部で使うだけなので import しない */
import {
  lookTargetKind, stepLookRig, initialLookState,
} from '../core/look-rig.js';
import {
  buildUltClips, ultImpactDelay, ultImpactFrac, ultClipWarp, JOB_ULT_CLIP, ULT_DURATION,
  ULT_IMPACT_SHAKE, ULT_IMPACT_HITSTOP, ULT_IMPACT_HITSTOP_MAX,
} from '../core/ult-clips.js';
import { makeTrapezoidBox, makeWedge, makePlate, makePrism, makeLoft } from '../render/lowpoly-primitives.js';
/* プレイヤー専用の配色表・質感表(CHARACTER-VIS-001 T-5)。CLASSES の color / trim は
   支援AI・VFX・足元リングも読むため変えず、プレイヤーの服の色だけをこの表から取る */
import { PLAYER_FINISH, WEAPON_FINISH, paletteKeyFor, resolvePalette, PLAYER_FINISH_VR1, isVr1PaletteKey, vr1RoleFinish } from '../render/player-palette.js';
/* VISUAL-REBUILD-001 VR-1: キャラクターの素材の見え方(MeshStandardMaterial への小さな差し込み) */
import { attachCharacterShading, setCharacterLining, setCharacterShading, WORLD_MATCH_SURFACE, NEXT_SURFACE } from '../render/character-shading.js';
/* ENEMY-VISUAL-UNIFY-001: 敵・ボスの素材・面取り */
import { applyFoeVisual } from '../render/foe-shading.js';
/* ROAD-ENEMY-DESIGN-001: 敵の造形の部品(背骨に沿った形・刃・角・溶接) */
import { sweptForm, bladeForm, hornForm, weldForms } from '../render/foe-forms.js';
// 場所の空気(GAME-VISUAL-REBUILD-001): 表(core)・地面の濃淡と水面(render)・粒子 / 地表の霧 / 接地の影 / 光の筋(render)
import { atmosphereFor, particleOpacity, mistOpacity } from '../core/location-atmosphere.js';
import { applyWorldSurface, setWorldSurface, setWorldSurfaceTime, attachWaterSurface } from '../render/world-surface.js';
import { makeParticleField, makeGroundMist, makeContactShadows, setContactShadow, commitContactShadows, CONTACT_MAX, makeLightShafts, shaftMaterials } from '../render/atmosphere-fx.js';
// 戦闘・環境エフェクト(EFFECT-REBUILD-001)。表は core、形と動きは render
import { resolveImpact, classVfx, classVfxKey, skillElement, telegraphLook, telegraphReleased, telegraphTierFor, villageRingTier, vfxQuality } from '../core/vfx-profiles.js';
import { slashPath, slashLook, slashPower, slashAt, slashShape, slashEnd } from '../core/slash-arc.js';
import { createSlashMaterial, createSlashGeometry } from '../render/slash-arc.js';
import { foeMarkAt, foeMarksFor, MARK_HOLD_COLOR } from '../core/foe-marks.js';
import { groundNormal, handLift } from '../core/ground-drape.js';
import { createFoeMark, placeFoeMark } from '../render/foe-mark.js';
import { createCombatVfx } from '../render/combat-vfx.js';
/* VISUAL-REBUILD-001 VR-2a: 剣士の系列の体の断面(12〜14 点・6〜9 段) */
import { vr2Sections, roundSection } from '../core/body-shape-vr2.js';
/* VISUAL-REBUILD-001 VR-2m1: 歩行・走行の接地(距離で進む立脚 / 遊脚、脚の 2 関節 + 開きの閉じた式) */
import { GAIT, gaitParams, gaitProfileFor, combatRunFor, applyCombatRun, landFollow, advancePhase, footPhase, swingProgress, swingHeight, swingEase, strideFromPhase, pelvisBob, solveLegXYZ, legAnkleXYZ, heelPitch } from '../core/foot-gait.js';
/* Chapter 1 のスキル進行(全体基本仕様 §17-19)。Skill 1 だけで出発し、
   ダンジョン中盤で同行者の行動から Skill 2 を閃いて自動装備する ―― その
   「閃いたか」と「今それを組み替えていいか」だけを持つ。既存のスキル基盤
   (SKILL2_BY_CLASS / castSkill2 / 鑑定所のスキルタブ)には手を触れていない */
import {
  CHAPTER1_SKILL_SLOTS, hasSkill2, loadedSkill2Flag, learnSkill2,
  loadoutChangeState, canChangeLoadout, LOADOUT_BLOCK_MESSAGES,
} from '../core/chapter1-skills.js';
/* 崩し斬り(D-04)。モーションのキーフレームと前方扇の判定、そして
   「回転斬りにしない」の機械検査。数値は正式決定まで暫定(PROVISIONAL_*) */
import {
  CRUSH_SLASH, CRUSH_SLASH_CLIP, CRUSH_SLASH_STRIKE_T, CRUSH_SLASH_SWEEP_T,
  CRUSH_SLASH_ARC, CRUSH_SLASH_RANGE, crushSlashHit,
} from '../core/crush-slash.js';
/* 森の洋館の空間異常(D-01)と鍛冶屋との分離(D-02)。段階・照明の狂い・
   分離/再会の成立条件・同行の追従だけを持つ。座標は MANSION_ROOMS が本体 */
import {
  ANOMALY, ESCORT, roomAnomalyStage, isAnomalyRoom, anomalyLampMods, coolShift,
  shouldSeparate, shouldReunite, escortFollows, escortFollowStep,
  ESCORT_STOP_DIST, ESCORT_WARP_DIST,
} from '../core/mansion-anomaly.js';
/* 敵プロファイルの汎用基盤(ダンジョン非依存)。攻撃表の引き方・予兆の
   進行度・variant の組み立てだけを持ち、どのダンジョンの敵もここへ登録する。
   既存の戦闘基盤(体幹/パニッシュ窓/Break/Execution)には一切触れていない */
import {
  meleeProfile, meleeAttackChoice, meleeAttackPlan, meleeWindupProgress, meleeHeavyCooldown,
  meleeTelegraphShape, groundFanRotationZ, isProfileMeleeWindup,
} from '../core/enemy-profiles.js';
/* 森の洋館の敵(Phase 5-A〜5-D)。上の基盤へ洋館の数値を登録し、
   洋館固有のもの(執事のフェーズ・影移動、館の主の専用AI)を足す */
import { SEAL_DEVICES, SEAL_OPEN_DELAY, chipState } from '../core/seal-progress.js';
import { createSealDevice } from '../render/seal-device.js';
import { plateMayReturn, chairMayTurn } from '../core/manor-oddities.js';
import { createObjectiveLedger, syncObjectiveFoes } from '../core/map-objective.js';
import { makeFinish, startFinish, stepFinish, finishPose } from '../core/finish-camera.js';
import { LORD_VEIL, LORD_CHAIN, lordHoldDamage, lordCloakMul, lordPostureMul, lordVeilReady, lordVeilSpots, lordBodySpot, lordFakeAt, lordFakeStruck, lordChains } from '../core/lord-rhythm.js';
import {
  MAID_SHOT_WINDUP_SEC, MAID_SHOT_ROOT_SEC, WARDEN_BASE_STATS, BUTLER_BASE_STATS,
  BUTLER_PHASE_SHIFT_SEC, BUTLER_FADE_SEC, BUTLER_EMERGE_SEC, BUTLER_STEP_COOLDOWN_SEC,
  BUTLER_PHASE2_HP_RATIO,
  mansionEnemyVariant,
  butlerPhaseFor, butlerShouldShiftPhase, butlerCanShadowStep, butlerStepTarget,
  LORD_ATTACKS, LORD_ECHO, LORD_ECHO_DELAY_SEC, LORD_SPLIT_SEC, LORD_MERGE_SEC,
  LORD_ATTACK_BREATH_SEC, LORD_SHADOW_REPOSITION_SEC, LORD_SHADOW_CREEP_MAX,
  LORD_PHASE2_HP_RATIO, LORD_PHASE3_HP_RATIO,
  lordPhaseFor, lordShouldShiftPhase, lordAttackChoice, lordAttackPlan,
  lordAttackCooldown, lordShadowTarget, lordShadowCreep, LORD_SHADOW_ROOM_RADIUS,
} from '../core/mansion-enemies.js';
/* 幽霊船・時計塔の敵(ENEMY-VISUAL-001)。近接の器へ登録し、固有の AI(異形・残響)の数値を持つ */
import {
  ABYSS, ABYSS_MUTANT, abyssSpikeTargets, TIME_ECHO, TIME_ECHO_TWIN, FOE_SPECS,
} from '../core/sea-clock-foes.js';
import { UI_GLYPH_VIEWBOX, uiGlyph, resolveSwordsmanGlyphIds } from '../core/ui-icons.js';
import {
  legacyHudVisible, skill2ButtonVisible, skill3ButtonVisible, minimapPanelVisible,
  touchControlsMode, actionZoneLayout, staminaVisible, unlockedPcHintOps, stepPcHint,
  dialogueAdvanceHint,
} from '../core/combat-hud-visibility.js';
import { ndcToScreen, placeAnchoredPrompt } from '../core/combat-prompt-layout.js';
import { screenLayout, viewFov } from '../core/portrait-layout.js';
import { hitReaction, replacesReaction } from '../core/hit-reaction.js';
import { weaponTouch } from '../core/hit-material.js';
import { BOSS_SHAKE_MUL, HEAVY, HIT_WEIGHT, STOP_REFRACTORY, hitWeightLevel, stepHitStop } from '../core/hit-weight.js';
import { BREAK_CD_MUL, BREAK_DMG, BREAK_DUR, BREAK_HIT, BREAK_STAGGER, FINISH_COMMIT, breakLeft, breakOpen, breakTimer, pushOutcome } from '../core/break-attack.js';
import { SKILL_REWARD, admitLight, canPayHit, hitRewardKind } from '../core/skill-reward.js';
import { simDeltaSeconds, simTimeScale, playPace } from '../core/sim-time.js';
/* Blender 製キャラクター(CHARACTER-PIPELINE-001)。衣装の登録・選び方と、GLB をレガシーのリグへ載せる仕組み */
import {
  COSTUME_MAIN, COSTUME_LEGACY, MAIN_COSTUMES, defaultCostume, hasMainCostume, sanitizeCostumes,
  selectedCostume, activeCostume, toggledCostumes, mainCostumeRequested, costumeLabel, costumeAssetPath, costumeMarker,
  REVIEW_COSTUMES, REVIEW_NEXT, REVIEW_JOBS, jobLookOn, charLookDef, sculptFaceDef, reviewCostumeRequested, reviewNextRequested, nextLookOn, reviewCostumeDef, REVIEW_FACES, REVIEW_TEXFACES, REVIEW_MODELS, reviewModelRequested,
} from '../core/character-costume.js';
import { loadHybridHead, hybridHeadState, applyHybridHead } from '../render/hybrid-head.js';
import { createPlateFace } from '../render/plate-face.js';
import { createFaceTexture } from '../render/face-texture.js';
import { createAtlasFace } from '../render/atlas-face.js';
import { FACE_TEXTURE_EXPRESSIONS, FACE_TEXTURE_LABELS } from '../core/face-texture-spec.js';
import { RIG_BONES, rigRestMismatch } from '../core/character-rig.js';
import { EXPRESSIONS, ALL_EXPRESSIONS, EXPRESSION_LABELS, createExpressionState } from '../core/character-expression.js';
import {
  loadCostumeAsset, costumeAssetState, instantiateCostume, setCostumeLod, pickCostumeLod, createPivotDriver, createFaceDriver,
  makeSkinnedOutline, makeSkinnedXray, makeSkinnedShadowProxy, registerShadowProxy, clearShadowProxies, withShadowProxies, skinnedOutlineMaterial, costumeStats,
  costumeAssetProblems, recordCostumeProblem,
} from '../render/character-glb.js';

`;

function partFiles() {
  return fs.readdirSync(PARTS_DIR).filter(f => f.endsWith('.js')).sort();
}

function concatenatedSource() {
  return HEADER + partFiles().map(f => fs.readFileSync(path.join(PARTS_DIR, f), 'utf8')).join('\n');
}

export default function legacyConcat() {
  return {
    name: 'legacy-concat',
    resolveId(id) {
      if (id === VIRTUAL_SPECIFIER) return RESOLVED_ID;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      // rebuild (and, in dev, hot-reload) whenever any part file changes
      for (const f of partFiles()) this.addWatchFile(path.join(PARTS_DIR, f));
      return concatenatedSource();
    },
  };
}
