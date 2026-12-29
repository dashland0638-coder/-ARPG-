// 敵の攻撃の床の印(GXR-004-1): 枠 = 当たる範囲、塗りが枠へ届く瞬間 = 当たる時刻
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../../src/core/foe-marks.js';
import { captainAttackPlan } from '../../src/core/ghostship-captain.js';
import { LORD_ATTACKS, lordAttackPlan } from '../../src/core/mansion-enemies.js';
import { createFoeMark, placeFoeMark } from '../../src/render/foe-mark.js';

const { foeMarksFor, foeMarkAt } = M;
const SRC = f => readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
const at = (x, z) => ({ position: { x, y: 0, z } });
const YOU = { x: 0, y: 0, z: 5 }, F = { x: 0, y: 0, z: 1 };
const one = en => { const r = foeMarksFor({ group: at(0, 0), visLevel: 'visible', ...en }, YOU, []); assert.equal(r.length, 1); return r[0]; };

/* [名前, 残り時間 t(当たる時刻 = 0)から敵を作る, 全長, 枠の中の点, 外の点] */
const CASES = [
  ['突進', t => ({ chargeState: 'telegraph', chargeDir: F, chargeT: t, chargeTelegraphDur: 0.65 }), 0.65, [[0, 4.4], [1.1, 2]], [[0, 5.7], [1.3, 2], [0, -1]]],
  ['洋館の薙ぎ', t => ({ servantState: 'windup', servantFacing: F, meleeKind: 'servant', servantAttack: 'sweep', servantT: t }), 0.84, [[0, 3.2], [3.2, 0.1]], [[0, 3.4], [0, -1]]],
  ['跳びかかり', t => ({ jumpState: 'air', jumpDir: F, jumpSpeed: 10, jumpDur: 0.55, jumpT: t }), 0.55, [], []],
  ['背後からの突き', t => ({ ghostState: 'phaseIn', ghostT: t }), 0.35, [[0, 3.7]], [[0, 3.9], [1.2, 2]]],
  ['触手の薙ぎ', t => ({ abyssState: 'lashTell', abyssFacing: 0, abyssT: t, foeLash: { reach: 2.4, halfAngle: 1.2, telegraph: 0.62 } }), 0.62, [[0, 2.3]], [[0, 2.5], [0, -1]]],
  ['残響の一太刀', t => ({ echoState: 'slashTell', echoFacing: 0, echoT: t, foeLash: { reach: 2.2, halfAngle: 0.95 } }), 0.55, [[0, 2.1]], [[0, 2.3], [0, -1]]],
  ['砲台の射撃', t => ({ turret: true, fireCharging: true, fireChargeT: t, markShotDur: 0.7 }), 0.7, [[0, 5]], [[1, 5]]],
  ['ボスの近接', t => ({ isBoss: true, atkWindup: true, atkWindupDur: 0.55, atkWindupT: t, atkReach: 3 }), 0.55, [[0, 3.3]], [[0, 3.5]]],
  ['のしかかり', t => ({ isBoss: true, special: 'leap', specialT: t, leapTo: { x: 0, z: 4 } }), 0.75, [[0, 8.9]], [[0, 9.1]]],
  ['身固めの爆発', t => ({ isBoss: true, special: 'guard', specialT: t }), 2.6, [[6.9, 0]], [[7.1, 0]]],
  ['薙ぎ払い', t => ({ isBoss: true, special: 'arc', specialT: t + 0.4, arcWind: 1, arcR: 6, arcHalf: 0.8, arcFacing: 0 }), 1, [[0, 5.9]], [[0, -2], [5, 0.5]]],
  ['止刻', t => ({ isBoss: true, special: 'stopTime', specialT: t, stopAt: { x: 0, z: 0 } }), 1.1, [[3.1, 0]], [[3.3, 0]]],
  ['船長の鎖', t => ({ isBoss: true, capState: 'windup', capAttack: 'chainPull', capFacing: F, capT: t }), captainAttackPlan('chainPull').telegraph, [[0.6, 10.9]], [[0.8, 5], [0, 11.1]]],
  ['船長の薙ぎ払い', t => ({ isBoss: true, capState: 'windup', capAttack: 'chainSweep', capFacing: F, capT: t }), captainAttackPlan('chainSweep').telegraph, [[0, 7.3]], [[0, 1.1], [0, 7.5]]],
  ['館の主の杖', t => ({ isBoss: true, lordState: 'windup', lordAttack: 'cane', lordFacing: F, lordT: t }), lordAttackPlan('cane').telegraph, [[0, 3.5]], [[0, 3.7], [0, -1]]],
  ['館の主の影突進', t => ({ isBoss: true, lordState: 'windup', lordAttack: 'rush', lordFacing: F, lordT: t }), lordAttackPlan('rush').telegraph, [[1.8, 3], [0, 7]], [[2, 3], [0, 7.9]]],
];
for (const [name, mk, dur, inside, outside] of CASES) test(`${name}: 枠 = 当たる範囲、満ちる = 当たる時刻`, () => {
  assert.ok(one(mk(dur)).k < 0.001, '始まりは空');
  assert.ok(Math.abs(one(mk(dur / 2)).k - 0.5) < 0.001, '時間に比例して満ちる');
  const full = one(mk(0));
  assert.equal(full.k, 1);
  for (const [x, z] of inside) assert.equal(foeMarkAt(full, x, z), 1, `中 ${x},${z}`);
  for (const [x, z] of outside) assert.equal(foeMarkAt(full, x, z), -1, `外 ${x},${z}`);
});
test('跳びかかりの印は着地点に留まり、敵が宙を進んでも動かない', () => {
  const a = one({ jumpState: 'air', jumpDir: F, jumpSpeed: 10, jumpDur: 0.5, jumpT: 0.5 });
  const b = one({ group: at(0, 3), jumpState: 'air', jumpDir: F, jumpSpeed: 10, jumpDur: 0.5, jumpT: 0.2 });
  assert.ok(Math.abs(a.z - 5) < 1e-9 && Math.abs(b.z - 5) < 1e-9);
});
test('噴出は全ての場所に、当たる半径で出る', () => {
  const r = foeMarksFor({ group: at(0, 0), isBoss: true, special: 'erupt', eruptR: 1.7, eruptWind: 1, specialT: 1.05, eruptSpots: [{ x: 1, z: 0 }, { x: 4, z: 0 }] }, YOU, []);
  assert.equal(r.length, 2);
  assert.ok(Math.abs(r[0].reach - 2.1) < 1e-9 && Math.abs(r[0].k - 0.5) < 1e-9);
});
test('出さない時: 倒れた・別の階・壁の向こう・ダウン中・当たった後・構えていない', () => {
  const tele = { chargeState: 'telegraph', chargeDir: F, chargeT: 0.3, visLevel: 'visible' };
  const none = o => assert.deepEqual(foeMarksFor({ group: at(0, 0), ...o }, YOU, []), []);
  none({ ...tele, dead: true }); none({ ...tele, offFloor: true }); none({ ...tele, visLevel: 'hidden' }); none({ ...tele, knockedDown: true });
  none({ fireCharging: true, fireChargeT: 0.3, visLevel: 'visible' });   // 弾を撃つ敵: 弾そのものが見えるので床の印は出さない
  none({ isBoss: true, lordState: 'windup', lordAttack: Object.keys(LORD_ATTACKS).find(k => LORD_ATTACKS[k].projectile), lordFacing: F, lordT: 0.3 });
  none({ chargeState: 'dash', chargeDir: F, chargeT: 0.3 }); none({});
  none({ isBoss: true, special: 'arc', arcFired: true, specialT: 0.2, arcWind: 1, arcR: 5, arcHalf: 1, arcFacing: 0 });
});
test('村: 分身と本体を見分けさせない決まりのまま、別の印を足さない', () => {
  for (const o of [{ isBoss: true, key: 'duskEcho', atkWindup: true, atkWindupDur: 0.5, atkWindupT: 0.2 }, { atkType: 'mirror' }, { atkType: 'foam' }])
    assert.deepEqual(foeMarksFor({ group: at(0, 0), visLevel: 'visible', ...o }, YOU, []), []);
});
test('判定の側の数字と同じ', () => {
  const s = SRC('07-ai-combat.js');
  assert.match(s, new RegExp(`chargeState='dash'; en\\.chargeT=${M.CHARGE_DASH.sec};`));
  assert.match(s, new RegExp(`addScaledVector\\(en\\.chargeDir, ${M.CHARGE_DASH.speed}\\*dt\\)`));
  assert.match(s, new RegExp(`chargeHitRadius\\(en, ${M.CHARGE_DASH.hitR}\\)`));
  const G = M.GHOST_LUNGE;
  assert.match(s, new RegExp(`ghostState = 'phaseIn'; en\\.ghostT = ${G.tell};`)); assert.match(s, new RegExp(`ghostState = 'lunge'; en\\.ghostT = ${G.sec};`));
  assert.match(s, new RegExp(`ghostLungeDir, ${G.speed}\\*dt`)); assert.match(s, new RegExp(`d<${G.hitR} && !en\\.ghostHit`));
  assert.match(s, new RegExp(`if\\(d<${M.JUMP_HIT_R} && !en\\.jumpHit`));
  assert.match(s, new RegExp(`const total = ${M.LEAP.sec};`));
  assert.match(s, new RegExp(`special='guard'; en\\.specialT = ${M.GUARD_BURST.sec};`));
  assert.match(s, new RegExp(`special = 'stopTime'; en\\.specialT = ${M.STOP_TIME.sec};`));
  assert.match(s, new RegExp(`TOWER_STOP_R = ${M.STOP_TIME.r};`)); assert.match(s, /TOWER_ECHO_R = 3\.0;/); assert.equal(M.TOWER_ECHO.r, 3);
  assert.match(s, new RegExp(`< en\\.eruptR \\+ ${M.ERUPT_PAD}`)); assert.match(s, new RegExp(`remain <= ${M.ERUPT_REST_SEC}\\)`)); assert.match(s, new RegExp(`!en\\.arcFired && remain <= ${M.ARC_REST_SEC}\\)`));
  assert.match(s, new RegExp(`grabPhase='lash'; en\\.specialT=${M.GRAB.sec};`)); assert.match(s, new RegExp(`d < ${M.GRAB.reach} && hasLineOfSight`));
  assert.match(s, /< 5\.0\) bossHitPlayer/); assert.match(s, /< 7\.0\) bossHitPlayer/);
});
test('毎フレーム読み直し、いなければ隠す。場所を替える時は外す。板 1 枚を使い回す', () => {
  const s = SRC('07-ai-combat.js');
  assert.match(s, /updateBossPhaseBursts\(dt\);\n    updateFoeMarks\(\);\n  \}/);
  assert.match(SRC('14-hud-boot.js'), /if\(state\.dialogueActive \|\| cutscene\) clearFoeMarks\(\);/);
  assert.match(SRC('02-world-common.js'), /clearFoeMarks\(\);/);
  assert.ok(+s.match(/FOE_MARK_LIFT = ([\d.]+)/)[1] > 0.12, '洋館の敷物より上');
  assert.match(s, /currentWorldKey === 'road2' \? road2SurfaceAt\(x, z\)/, '道(新)は地形の高さ');
  const a = createFoeMark(), b = createFoeMark();
  assert.equal(a.geometry.index, b.geometry.index);
  assert.equal(a.geometry.attributes.position, b.geometry.attributes.position);
  const m = one({ chargeState: 'telegraph', chargeDir: F, chargeT: 0.3 });
  placeFoeMark(a, m, 0.1, 0.15, null, 0);
  assert.equal(a.material.uniforms.uShape.value.x, m.reach);
});
