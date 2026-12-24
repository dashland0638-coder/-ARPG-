/* BOW-ULT-001: 弓師系の必殺技「引き絞りの一矢」の計算と型(core/bow-ult.js) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASSIST, BOW_ULT, RELEASE_IMPACT, assistYaw, buildBowUltClips, drawPose, drawRatio, shotReach } from '../../src/core/bow-ult.js';
import { ULT_IMPACT_FRAC, buildUltClips } from '../../src/core/ult-clips.js';

test('引き具合: 軽く押しただけなら 0、引き切ると 1、押し続けても 1 のまま', () => {
  assert.equal(drawRatio(0, BOW_ULT), 0); assert.equal(drawRatio(BOW_ULT.aimMin, BOW_ULT), 0);
  assert.equal(drawRatio(BOW_ULT.aimMax, BOW_ULT), 1); assert.equal(drawRatio(9, BOW_ULT), 1);
  let p = -1; for (let t = 0; t <= 1.5; t += 0.05) { const v = drawPose(t, BOW_ULT); assert.ok(v >= p && v <= 1); p = v; }
  assert.equal(drawPose(0, BOW_ULT), 0); assert.equal(drawPose(BOW_ULT.aimMax, BOW_ULT), 1);
});

test('狙いの補助: 角度の中の近い相手へ。外れた相手・遠すぎる相手・真後ろには寄せない。向きは ±180° をまたいでよい', () => {
  const near = assistYaw(0, 0, 0, [{ x: 1, z: 8 }, { x: -6, z: 8 }], 22, ASSIST.hold);
  assert.ok(Math.abs(near - Math.atan2(1, 8)) < 1e-9);
  assert.equal(assistYaw(0, 0, 0, [{ x: 8, z: 1 }], 22, ASSIST.hold), null);
  assert.equal(assistYaw(0, 0, 0, [{ x: 0, z: 23 }], 22, ASSIST.hold), null);
  assert.equal(assistYaw(0, 0, 0, [{ x: 0, z: -3 }], 22, ASSIST.first), null);
  assert.ok(assistYaw(0, 0, Math.PI - 0.05, [{ x: -0.5, z: -8 }], 22, ASSIST.hold) !== null);
  assert.equal(assistYaw(0, 0, 0, [], 22, 1), null);
  assert.ok(ASSIST.release < ASSIST.hold && ASSIST.hold < ASSIST.first);
});

test('当たり: 線の幅 + 敵の体。後ろ・横・先は外れる', () => {
  const at = (x, z, r = 0.4) => shotReach(0, 0, 0, x, z, 20, 1.6, r);
  assert.equal(at(0, 10), 10); assert.ok(Math.abs(at(1.19, 5) - 5) < 1e-9); assert.equal(at(1.21, 5), null);
  assert.equal(at(0, -0.5), null); assert.equal(at(0, 20.3), 20.3); assert.equal(at(0, 20.5), null);
  assert.ok(Math.abs(shotReach(2, 3, Math.PI / 2, 8, 3, 20, 1.6) - 6) < 1e-9);
});

test('型: 引き切った姿と放つ姿がつながり、矢は引き切った所で出る。終わりは構え', () => {
  const a = { waist: [0, 0, 0], drop: 0 }, c = buildBowUltClips(a), h = c.ultHold.at(-1), r = c.ultRelease;
  for (const k of ['waist', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'drop', 'push', 'draw']) assert.deepEqual(r[0][k], h[k], k);
  for (const f of [c.ultHold, r]) for (let i = 1; i < f.length; i++) assert.ok(f[i].t > f[i - 1].t);
  assert.ok(RELEASE_IMPACT > 0 && RELEASE_IMPACT < r[1].t && r[1].draw === 0);
  assert.equal(r.at(-1).t, 1); assert.deepEqual(r.at(-1).waist, a.waist);
  assert.equal(ULT_IMPACT_FRAC.ultRelease, RELEASE_IMPACT);
  assert.equal(typeof buildUltClips, 'function');
});
