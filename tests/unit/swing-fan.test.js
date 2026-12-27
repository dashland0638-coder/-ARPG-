// 近接の振りの扇(攻撃範囲の表示)が、攻撃の沈みで床の下へ隠れないこと
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { swingFanPlane } from '../../src/core/vfx-profiles.js';
import { swingPath, swingFanLook, swingFanPower, swingFanAt, SWING_FAN_LOOKS } from '../../src/core/swing-fan.js';
import { createSwingFanMaterial } from '../../src/render/swing-fan.js';
import { impactFrac } from '../../src/core/swing-timing.js';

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
const SRC = f => readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
test('扇は体の子にせず、出した時と毎フレーム、振った瞬間の原点(判定と同じ state.pos)の床へ置き直す', () => {
  const s = SRC('10-input.js');
  assert.equal((s.match(/seatSwingOnFloor\((entry|s)\);/g) || []).length, 2);
  assert.match(s, /s\.mesh\.position\.set\(p\.x, at\.y \+ SWING_FAN_LIFT, p\.z\)/);
  assert.match(s, /entry\.facing = state\.facing;/);
  assert.match(s, /entry\.at = \{ x: state\.pos\.x, y: state\.pos\.y, z: state\.pos\.z/);
  assert.match(s, /const p = s\.at,/);
});
test('扇の大きさ = 当たる範囲: 描く値と判定の値が同じで、段や職で拡大しない', () => {
  const s = SRC('10-input.js');
  const block = s.slice(s.indexOf('function spawnMeleeSwingVFX'), s.indexOf('function clearSwing'));
  assert.doesNotMatch(block, /\.scale/);
  assert.match(block, /swingGeometryFor\(range, angleMax\)/);
  assert.match(block, /U\.uRange\.value = range; U\.uAngle\.value = angleMax;/);
  const a = SRC('11-combat-actions.js');
  assert.ok(a.match(/spawnMeleeSwingVFX\(range, angle,/g).length >= 3);
  assert.match(a, /findMeleeTargetsInArc\(range, angle\)/);
  assert.match(a, /spawnMeleeSwingVFX\(def\.range, def\.arc, null, 'finish', \{yaw,/);   // 崩し斬りも同じ扇。判定(crushSlashHit)と同じ yaw・射程・角度
  assert.match(a, /yaw, def\.range, def\.arc\)/);
  assert.match(SRC('13-update-loop.js'), /spawnMeleeSwingVFX\(state\.classDef\.meleeRange\|\|2\.6, state\.classDef\.meleeAngle\|\|Math\.PI\/2\.1,/);
});
test('職ごとに色と形が違う', () => {
  const all = Object.values(SWING_FAN_LOOKS);
  assert.equal(all.length, 9);
  assert.equal(new Set(all.map(l => l.color)).size, 9);
  assert.ok(swingFanLook('battleKnight').band > swingFanLook('warrior').band && swingFanLook('warrior').band > swingFanLook('rogue').band);
  assert.equal(swingFanLook('知らない職'), SWING_FAN_LOOKS.warrior);
});
test('決めの段は、途中のどの段よりも濃い', () => {
  assert.ok(swingFanPower(1) < swingFanPower(2) && swingFanPower(2) < swingFanPower(3) && swingFanPower(3) < swingFanPower('finish'));
});
test('先頭から順に現れ、後ろから消える。戻らない', () => {
  for (const from of [0, 0.5]) {
    let p = swingFanAt(0, 0.44, from);
    assert.deepEqual([p.head, p.tail, p.fade, p.done], [from, 0, 1, false]);
    for (let t = 0.01; t < 0.44; t += 0.01) {
      const k = swingFanAt(t, 0.44, from);
      assert.ok(k.head >= p.head && k.tail >= p.tail && k.fade <= p.fade && k.head >= k.tail);
      p = k;
    }
    assert.ok(swingFanAt(0.11, 0.44, from).head === 1);
    assert.ok(swingFanAt(0.44, 0.44, from).done);
  }
});
test('振りの向き: 1 段目と 2 段目は逆、突きと振り下ろしは前へ伸びる', () => {
  for (const k of ['warrior', 'rogue', 'berserker']) assert.equal(swingPath(k, 'basic'), -swingPath(k, 'basic2'));
  assert.equal(swingPath('warrior', 'basic4'), 0);
  assert.equal(swingPath('warrior', 'altBasic', true), 0);
  assert.equal(swingPath('知らない職', 'basic'), 0);
  assert.ok(impactFrac('warrior', 'basic') > 0);
});
test('1 振り = 板 1 枚・材質 1 つ。使い回しは 8 枚まで', () => {
  const m = createSwingFanMaterial();
  assert.ok(m.isShaderMaterial && m.transparent && !m.depthWrite);
  const s = SRC('10-input.js');
  assert.match(s, /swingPool\.length < 8/);
  assert.match(SRC('05b-render-warmup.js'), /warmSwingFan\(\)/);
});
test('扇は、床より上に張った面(洋館の床 0.08・敷物 0.12)と同じ高さにしない', () => {
  const s = readFileSync(new URL('../../src/legacy/parts/10-input.js', import.meta.url), 'utf8');
  assert.ok(+s.match(/SWING_FAN_LIFT = ([\d.]+)/)[1] > 0.12);
});
test('坂に置いた扇の端が床の面に乗る(10-input.js と同じ回転)', () => {
  const g = (x, z) => 0.3 * z - 0.2 * x, R = 2.8, yaw = 0.7, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const W = (lx, lz) => [sin * lz + cos * lx, cos * lz - sin * lx];
  const p = swingFanPlane(0, R, s => g(...W(s * R / 2, R)));
  const m = new THREE.Object3D();
  m.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - p.pitch, p.roll, 0))); m.updateMatrixWorld(true);
  for (const a of [-0.68, 0, 0.68]) { const v = new THREE.Vector3(Math.sin(a) * R, Math.cos(a) * R, 0).applyMatrix4(m.matrixWorld); assert.ok(Math.abs(v.y - g(v.x, v.z)) < 0.06, `${a}: ${v.y - g(v.x, v.z)}`); }
});
