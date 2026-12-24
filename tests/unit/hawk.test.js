// HAWKEYE-HAWK-001 鷹の目の鷹: 飛び方・狙う相手・印・必殺技の決まり(core/hawk.js)と、姿の組み立て(render/hawk.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HAWK_MARK, HAWK_SKILL, HAWK_ULT, ORBIT, divePoint, diveTime, hawkAloft, justRelease, orbitPoint, pickPrey, ultMarks } from '../../src/core/hawk.js';
import { BOW_ULT } from '../../src/core/bow-ult.js';
import { createHawk, createHawkMark } from '../../src/render/hawk.js';

test('止まるか飛ぶか: 納めて立つ・歩く・話す間は腕、抜く・走る・跳ぶ・仕事の間は空', () => {
  assert.equal(hawkAloft({ stow: 1, run: 0 }), false); assert.equal(hawkAloft({ stow: 1, run: 0.2 }), false);
  for(const x of [{ stow: 0, run: 0 }, { stow: 0.5, run: 0 }, { stow: 1, run: 1 }, { stow: 1, run: 0, air: true }, { stow: 1, run: 0, busy: true }]) assert.equal(hawkAloft(x), true, JSON.stringify(x));
  assert.equal(hawkAloft({ stow: 1, run: 1, talk: true }), false);
});

test('輪: 主人公の頭より高い所を回る。必殺技の間は射線の先の上', () => {
  for(let a = 0; a < 6.3; a += 0.3){ const p = orbitPoint(a, a); assert.ok(p[1] > 2.8 && Math.abs(Math.hypot(p[0], p[2]) - ORBIT.r) < 1e-9); }
  const p = orbitPoint(0, 0, { yaw: Math.PI / 2, d: 6 }); assert.ok(p[0] > 5.9 && p[1] > 3.5);
});

test('急降下: 初めと終わりが合い、途中で床の下・敵の先へ行かない', () => {
  const a = [0, 3, 0], b = [0, 1.15, 10]; assert.deepEqual(divePoint(a, b, 0), a); divePoint(a, b, 1).forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9));
  let z = -1; for(let u = 0; u <= 1; u += 0.05){ const p = divePoint(a, b, u); assert.ok(p[1] >= 1.1 && p[2] >= z && p[2] <= 10.001); z = p[2]; }
  assert.ok(diveTime(1) >= 0.26 && diveTime(100) <= 0.62);
});

test('相手: 向きの中・届く中だけ。同じ位なら印の無い敵。居なければ null', () => {
  let f = { x: 0, z: 6 }; const m = { x: 0, z: 5, marked: true };
  assert.equal(pickPrey(0, 0, 0, [m, f]), f); assert.equal(pickPrey(0, 0, 0, [{ x: 0, z: 2, marked: true }, f = { x: 6, z: 14 }]), f); assert.equal(pickPrey(0, 0, 0, [m]), m);
  assert.equal(pickPrey(0, 0, 0, [{ x: 0, z: -4 }]), null); assert.equal(pickPrey(0, 0, 0, [{ x: 0, z: HAWK_SKILL.range + 1 }]), null); assert.equal(pickPrey(0, 0, 0, []), null);
  const b = { x: -0.5, z: -5 }; assert.equal(pickPrey(0, 0, Math.PI - 0.1, [b]), b);   // 向きの境目(±π)をまたぐ
});

test('必殺技: 印は引き切る前に上限まで付く。引き切った直後の 0.35 秒だけ威力が上がる', () => {
  assert.equal(ultMarks(0.29), 0); assert.equal(ultMarks(HAWK_ULT.first), 1);
  assert.equal(ultMarks(BOW_ULT.aimMax), HAWK_ULT.max); assert.equal(ultMarks(9), HAWK_ULT.max);
  assert.equal(justRelease(1.24, 1.25), false); assert.equal(justRelease(1.25, 1.25), true); assert.equal(justRelease(1.61, 1.25), false);
  assert.ok(HAWK_MARK.mul > 1 && HAWK_ULT.justMul > 1);
});

test('姿: 羽は左右で対。止まった姿の無い時は簡単な形で飛ぶ。印は片付く', () => {
  const N = n => { const g = new THREE.Group(); g.name = n; g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.1))); return g; };
  const H = createHawk({ perched: N('p'), body: N('b'), wing: N('w'), tip: N('t') });
  assert.equal(H.canSit, true); H.pose({ sit: true });
  let v = 0; H.root.traverseVisible(o => { if(o.isMesh) v++; }); assert.equal(v, 1);
  H.pose({ sit: false, beat: 1, amp: 1 }); H.root.updateMatrixWorld(true);
  const xs = []; H.root.traverseVisible(o => { if(o.name === 't') xs.push(o.getWorldPosition(new THREE.Vector3())); });
  assert.equal(xs.length, 2); assert.ok(Math.abs(xs[0].x + xs[1].x) < 1e-9 && Math.abs(xs[0].y - xs[1].y) < 1e-9 && xs[0].x > 0.2);
  assert.equal(createHawk(null).canSit, false);
  const s = new THREE.Scene(), m = createHawkMark(0xffffff); s.add(m.root); m.dispose(); assert.equal(s.children.length, 0);
});
