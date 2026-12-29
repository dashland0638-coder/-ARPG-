// 道の敵が近くで出す手(GXR-002-6): 全員が 2 手以上、予兆 0.45 秒以上、同じ手ばかりにならない
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROAD_NEAR_KINDS, ROAD_TELL_MIN, NEAR_REPEAT_MAX, roadNearKind, roadNearChoice, nearStart, pushMove } from '../../src/core/road-foes.js';
import { meleeProfile, meleeAttackPlan } from '../../src/core/enemy-profiles.js';
import { ROAD2_FIGHTS } from '../../src/core/road-map.js';
import { foeMarksFor } from '../../src/core/foe-marks.js';

const SRC = f => readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8');

test('道に出る敵は、全員が近くの手を持つ', () => {
  const kinds = new Set(ROAD2_FIGHTS.flatMap(f => f.waves.flat().map(e => e.kind)));
  for (const k of kinds) assert.ok(roadNearKind(k), k);
  for (const k of ['oldGuardian', 'bigHorn', 'bigHornCalm']) assert.ok(roadNearKind(k));
  assert.equal(roadNearKind('無い敵'), null);
});

test('どの手も予兆 0.45 秒以上・硬直 0.5 秒以上。まわり全部の手は予兆も隙も長い', () => {
  for (const k of ROAD_NEAR_KINDS) for (const [key, a] of Object.entries(meleeProfile('road_' + k).attacks)) {
    assert.ok(a.telegraph >= ROAD_TELL_MIN, `${k}.${key} の予兆`);
    assert.ok(a.recovery >= 0.5, `${k}.${key} の硬直`);
    if (a.halfAngle >= Math.PI) assert.ok(a.telegraph >= 0.8 && a.recovery >= 1, `${k}.${key} は長く見せる`);
    if (a.followUp) assert.ok(meleeProfile('road_' + k).attacks[a.followUp], `${k}.${key} の続き`);
  }
});

test('どの手にも床の印が出る', () => {
  for (const k of ROAD_NEAR_KINDS) for (const key of Object.keys(meleeProfile('road_' + k).attacks)) {
    const kind = 'road_' + k, en = { group: { position: { x: 0, y: 0, z: 0 } }, visLevel: 'visible', chargeState: 'idle',
      servantState: 'windup', servantFacing: { x: 0, y: 0, z: 1 }, meleeKind: kind, servantAttack: key, servantT: 0.2 };
    assert.equal(foeMarksFor(en, { x: 0, y: 0, z: 2 }, []).length, 1, `${k}.${key}`);
  }
});

test('始める距離は届く所の内側。近い手だけを続けず、突進・射撃を挟む', () => {
  for (const k of ROAD_NEAR_KINDS) {
    const kind = 'road_' + k, p = meleeProfile(kind);
    for (const key of [p.light, p.heavy]) { const a = meleeAttackPlan(kind, key); assert.ok(nearStart(a) < a.reach + (a.lunge || 0), `${k}.${key}`); }
    assert.equal(roadNearChoice(kind, 6, []), null, `${k} は離れていれば出さない`);
    let hist = [], seen = new Set(), same = 0, last = null, near = 0;
    for (let i = 0; i < 24; i++) {
      const pick = roadNearChoice(kind, 1.5, hist) || 'far';
      same = pick === last ? same + 1 : 1; last = pick; seen.add(pick);
      near = pick === 'far' ? 0 : near + 1;
      assert.ok(same <= NEAR_REPEAT_MAX, `${k}: ${pick} が ${same} 回続いた`);
      assert.ok(near <= NEAR_REPEAT_MAX + 1, `${k}: 近い手が ${near} 回続いた`);
      hist = pushMove(hist, pick);
    }
    assert.ok(seen.size >= 2 && seen.has('far'), `${k}: ${[...seen]}`);
  }
});

test('突進・射撃の AI は、手を出していない時は今までどおり。合図の音がある', () => {
  const ai = SRC('legacy/parts/07-ai-combat.js'), audio = SRC('audio/audio.js');
  assert.match(ai, /if\(!en\.nearMoves\) return false;/);
  for (const k of ROAD_NEAR_KINDS) for (const a of Object.values(meleeProfile('road_' + k).attacks)) assert.match(audio, new RegExp(`^    ${a.tellSfx}\\(`, 'm'));
});
