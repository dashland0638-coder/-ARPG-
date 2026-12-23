// 近接の振りの扇(攻撃範囲の表示)が、攻撃の沈みで床の下へ隠れないこと
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { swingFanPlane, swingFanLook, CLASS_VFX } from '../../src/core/vfx-profiles.js';

test('平らな床では傾けず、足元の床の高さに置く', () => {
  assert.deepEqual(swingFanPlane(1.5, 2.6, () => 1.5), { y: 1.5, pitch: 0, roll: 0 });
});
test('坂では床に沿って傾く(前の上り = pitch、+X 側の上り = roll)', () => {
  const p = swingFanPlane(0, 2, s => 0.4 + s * 0.1);
  assert.ok(Math.abs(Math.tan(p.pitch) - 0.2) < 1e-9);
  assert.ok(Math.abs(Math.tan(p.roll) - 0.1) < 1e-9);   // 左右の差 0.2 m / 間隔 2 m
});
test('段差・床の無い所では傾けない', () => {
  for (const h of [3, null, undefined, NaN]) assert.deepEqual(swingFanPlane(0, 2, s => (s === 0 ? h : 0)), { y: 0, pitch: 0, roll: 0 });
});
test('扇は出した時と毎フレーム、体の上下を打ち消して床へ置き直す', () => {
  const s = readFileSync(new URL('../../src/legacy/parts/10-input.js', import.meta.url), 'utf8');
  assert.equal((s.match(/seatSwingOnFloor\((entry|s)\);/g) || []).length, 2);
  assert.match(s, /at\.y \+ SWING_FAN_LIFT - player\.position\.y/);
});
test('盗賊の扇は刃の軌跡と同じ明るい色で長めに残る。ほかの職・転身後は今までどおり', () => {
  const r = swingFanLook('rogue', null);
  assert.equal(r.color, CLASS_VFX.rogue.trail.color);
  assert.ok(r.hold > 0.14 && r.life > 0.46);
  for (const [k, j] of [['warrior', null], ['mage', null], ['archer', null], ['rogue', 'berserker']]) assert.equal(swingFanLook(k, j), null);
});
test('扇は、床より上に張った面(洋館の床 0.08・敷物 0.12)と同じ高さにしない', () => {
  const s = readFileSync(new URL('../../src/legacy/parts/10-input.js', import.meta.url), 'utf8');
  assert.ok(+s.match(/SWING_FAN_LIFT = ([\d.]+)/)[1] > 0.12);
});
test('坂に置いた扇の端が床の面に乗る(10-input.js と同じ回転)', () => {
  const g = (x, z) => 0.3 * z - 0.2 * x, R = 2.8, yaw = 0.7, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const W = (lx, lz) => [sin * lz + cos * lx, cos * lz - sin * lx];
  const p = swingFanPlane(0, R, s => g(...W(s * R / 2, R)));
  const o = new THREE.Object3D(), m = new THREE.Object3D(); o.rotation.y = yaw; o.add(m);
  m.rotation.set(Math.PI / 2 - p.pitch, p.roll, 0); o.updateMatrixWorld(true);
  for (const a of [-0.68, 0, 0.68]) { const v = new THREE.Vector3(Math.sin(a) * R, Math.cos(a) * R, 0).applyMatrix4(m.matrixWorld); assert.ok(Math.abs(v.y - g(v.x, v.z)) < 0.06, `${a}: ${v.y - g(v.x, v.z)}`); }
});
