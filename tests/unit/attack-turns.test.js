// 敵の攻撃の順番と群れの気づき(GXR-002-5 / DEC-078)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTurns, stepTurns, askTurn, keepWaiting, isWaitingTurn, turnLane, waitMove, stepSquadAlert, isSquadmate, isAttacking, WAIT_RING, TURN_GAP_SEC } from '../../src/core/attack-turns.js';

const foe = (x, z, o = {}) => ({ group: { position: { x, y: o.y || 0, z } }, atkType: 'servant', ...o });
const DT = 1 / 60;
/* 予兆 0.4 秒・待ち 0.6 秒で攻撃し続ける敵たちを回す */
function battle(foes, sec){
  const turns = createTurns(), starts = foes.map(() => 0), left = foes.map(() => 0), cd = foes.map(() => 0);
  let both = 0; const lanes = { melee: 0, strong: 0, ranged: 0 };
  for (let i = 0; i < sec / DT; i++){
    stepTurns(turns, foes, DT);
    foes.forEach((en, k) => {
      if (en.servantState === 'windup'){ left[k] -= DT; if (left[k] <= 0){ en.servantState = 'idle'; cd[k] = 0.6; } return; }
      if (cd[k] > 0){ cd[k] -= DT; return; }
      if (askTurn(turns, en, foes)){ en.servantState = 'windup'; left[k] = 0.4; starts[k]++; }
    });
    const n = { melee: 0, strong: 0, ranged: 0 };
    foes.filter(isAttacking).forEach(en => n[turnLane(en)]++);
    for (const l in n) lanes[l] = Math.max(lanes[l], n[l]);
    both = Math.max(both, foes.filter(isAttacking).length);
  }
  return { starts, lanes, both };
}

test('枠: 近接・強敵・遠隔', () => {
  assert.equal(turnLane(foe(0, 0)), 'melee');
  assert.equal(turnLane(foe(0, 0, { strongMob: true })), 'strong');
  for (const a of ['fire', 'kite', 'turret', 'abyss']) assert.equal(turnLane(foe(0, 0, { atkType: a, strongMob: true })), 'ranged');
});

test('同じ枠は同時に一体。全員に同じくらい順番が回る', () => {
  const r = battle([foe(0, 0), foe(2, 0), foe(4, 0), foe(6, 0)], 30);
  assert.equal(r.lanes.melee, 1);
  assert.ok(Math.max(...r.starts) - Math.min(...r.starts) <= 1, r.starts.join());
  assert.ok(Math.min(...r.starts) >= 8, r.starts.join());
});

test('強敵と遠隔は別枠。近接は強敵込みで二体まで', () => {
  const r = battle([foe(0, 0), foe(2, 0), foe(4, 0, { strongMob: true }), foe(6, 0, { atkType: 'fire' })], 30);
  assert.deepEqual(r.lanes, { melee: 1, strong: 1, ranged: 1 });
});

test('一体だけの時は、必ずすぐ攻撃できる(ボス・的・倒れた敵・別の戦いは数えない)', () => {
  const turns = createTurns(), en = foe(0, 0);
  const busy = { servantState: 'windup' };
  const others = [foe(1, 0, { ...busy, isBoss: true }), foe(1, 0, { ...busy, dead: true }), foe(1, 0, { ...busy, dummy: true }), foe(80, 0, busy), foe(1, 0, { ...busy, y: 8 })];
  for (let i = 0; i < 20; i++){ stepTurns(turns, [en, ...others], DT); assert.equal(askTurn(turns, en, [en, ...others]), true); }
});

test('頼んだまま動けなくなった敵がいても、列は詰まらない', () => {
  const turns = createTurns(), a = foe(0, 0), b = foe(2, 0), list = [a, b];
  stepTurns(turns, list, DT);
  assert.ok(askTurn(turns, b, list)); b.servantState = 'windup'; b.turnGrantT = turns.t;
  assert.equal(askTurn(turns, a, list), false);
  assert.ok(isWaitingTurn(turns, a));
  assert.ok(keepWaiting(turns, a, list), '枠が空くまで列に残る');
  b.servantState = 'idle';
  stepTurns(turns, list, DT);
  assert.equal(askTurn(turns, b, list), false, '長く待っている a に譲る');
  a.knockedDown = true;
  for (let i = 0; i < 0.6 / DT; i++) stepTurns(turns, list, DT);
  assert.ok(0.6 > TURN_GAP_SEC && askTurn(turns, b, list));
});

test('待つ間は輪の上を回り、仲間とは反対へ動く', () => {
  const t = { x: 0, z: 0 }, en = foe(0, 8), mate = foe(1, 3);
  let m = waitMove(en, t, [en, mate]);
  assert.ok(m.z < 0, '遠ければ寄る');
  en.group.position.z = 1.5; en.turnSide = undefined;
  m = waitMove(en, t, [en, mate]);
  assert.ok(m.z > 0, '近ければ下がる');
  en.group.position.z = WAIT_RING; en.turnSide = undefined;
  assert.ok(waitMove(en, t, [en, mate]).x < 0, '仲間が右なら左へ');
  assert.ok(Math.hypot(m.x, m.z) <= 1.0001);
});

test('気づき: 同じ部屋と近くの仲間だけ。守護型・中ボスは起こさず、数珠つなぎにしない', () => {
  const a = foe(0, 0, { triggered: true }), b = foe(8, 0), c = foe(16, 0), g = foe(2, 0, { guardian: true }), mid = foe(3, 0, { midbossName: '甲板長' }), up = foe(1, 0, { y: 8 }), wall = foe(0, 5);
  const list = [a, b, c, g, mid, up, wall];
  stepSquadAlert(list, 0.1, () => true);
  assert.ok(!b.triggered, '一拍おく');
  for (let i = 0; i < 30; i++) stepSquadAlert(list, 0.1, (_, o) => o !== wall);
  assert.deepEqual(list.map(e => !!e.triggered), [true, true, false, false, false, false, false]);
  assert.ok(isSquadmate(foe(0, 0, { roomTag: 'r' }), foe(20, 0, { roomTag: 'r' })));
  assert.ok(!isSquadmate(foe(0, 0, { roomTag: 'r' }), foe(1, 0, { roomTag: 'q' })));
});

test('配置: 第一章の部屋の敵は、仲間と 8 以内に出る', () => {
  const combat = fs.readFileSync('src/legacy/parts/07-ai-combat.js', 'utf8');
  const pos = s => [...s.matchAll(/pos:new THREE\.Vector3\(\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\)/g)].map(m => [+m[1], +m[3]]);
  const lines = combat.split('\n');
  const groups = {
    manorHall: pos(lines.filter(l => l.includes("roomTag:'manorHall'")).join('\n')),
    manorDeep: pos(lines.filter(l => /\{pos:.*roomTag:'manorDeep'/.test(l)).join('\n')),
    servantAmbush: pos(combat.slice(combat.indexOf("spawnTaggedGroup('servantAmbush'"), combat.indexOf('function spawnManorWarden'))),
    forestAmbush: pos(combat.slice(combat.indexOf("spawnTaggedGroup('forestAmbush'"), combat.indexOf('function spawnServantAmbush'))),
  };
  for (const [k, g] of Object.entries(groups)){
    assert.ok(g.length >= 3, k);
    for (const p of g) assert.ok(Math.min(...g.filter(q => q !== p).map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))) <= 8, `${k} ${p}`);
  }
});
