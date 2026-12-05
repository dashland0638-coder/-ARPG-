// VISUAL-REBUILD-001 VR-2m1(DEC-049)の単体テスト: src/core/foot-gait.js。Run with `npm run test:unit`。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  GAIT, gaitParams, advancePhase, footPhase, swingProgress, swingHeight, strideFromPhase,
  pelvisBob, solveLegXYZ, legAnkleXYZ, runFactor, heelPitch, ankleRiseAtPitch,
} from '../../src/core/foot-gait.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('solveLegXYZ: three の階層(股 Euler XYZ → 膝 x)の足首が目標に一致する', () => {
  const a = 0.575, b = 0.47;
  const hip = new THREE.Object3D(), knee = new THREE.Object3D(), ankle = new THREE.Object3D();
  knee.position.y = -a; ankle.position.y = -b; hip.add(knee); knee.add(ankle);
  const v = new THREE.Vector3();
  for (const [tx, ty, tz] of [[0, -0.95, 0.2], [0.12, -0.9, -0.35], [-0.08, -0.85, 0.42], [0.2, -0.8, 0], [0, -1.0, 0.05]]) {
    const r = solveLegXYZ(a, b, tx, ty, tz);
    assert.ok(!r.clamped, '届く目標');
    hip.rotation.set(r.hipX, 0, r.hipZ); knee.rotation.set(r.knee, 0, 0);
    hip.updateMatrixWorld(true); ankle.getWorldPosition(v);
    assert.ok(near(v.x, tx, 1e-6) && near(v.y, ty, 1e-6) && near(v.z, tz, 1e-6), `(${tx},${ty},${tz}) → ${v.toArray()}`);
    assert.ok(r.knee >= 0, '膝は前へだけ曲がる');
    const f = legAnkleXYZ(a, b, r.hipX, r.hipZ, r.knee);
    assert.ok(near(f.x, tx) && near(f.y, ty) && near(f.z, tz), 'legAnkleXYZ は逆');
  }
});

test('solveLegXYZ: 届かない目標は reach で止める(脚を伸ばし切らない・体を引っ張らない)', () => {
  const a = 0.575, b = 0.47;
  const r = solveLegXYZ(a, b, 0, -1.2, 0.6);
  assert.ok(r.clamped);
  assert.ok(near(r.d, (a + b) * GAIT.reach, 1e-9));
  assert.ok(r.knee > 0.1, '膝は少し曲がったまま');
});

test('位相は距離で進む(時間・fps に依存しない)。左右は半周期ずれる', () => {
  const g = gaitParams(5);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < 60; i++) p1 = advancePhase(p1, 5 / 60, g.stride);
  for (let i = 0; i < 144; i++) p2 = advancePhase(p2, 5 / 144, g.stride);
  assert.ok(near(p1, p2, 1e-9), '同じ距離なら同じ位相');
  assert.ok(near(footPhase(0.1, 'R'), 0.6));
  assert.equal(swingProgress(0.3, 0.6), -1);
  assert.ok(near(swingProgress(0.8, 0.6), 0.5));
});

test('速さの表: 走りほど歩幅が長く・立脚が短く・足を高く上げる。立脚の割合は歩き > 0.5 > 走り', () => {
  const w = gaitParams(1.5), r = gaitParams(5.2);
  assert.ok(r.stride > w.stride && r.stance < w.stance && r.lift > w.lift);
  assert.ok(w.stance > 0.5 && r.stance < 0.5);
  assert.equal(runFactor(0.5), 0); assert.equal(runFactor(9), 1);
  // 立脚の間に足が体に対して動く前後の幅(= 立脚の割合 × 歩幅 / 2)が、骨盤を下げた高さで脚の届く前後の範囲に収まる
  // (剣士の脚: 太腿 0.575・すね 0.47、股の高さ 1.127、足首のピボットは足の裏の 0.08 上。立った脚はほぼ伸び切っている)
  const a = 0.575, b = 0.47, hipY = 1.127, sole = 0.08;
  for (const v of [0.5, 1.5, 3, 5.2, 6, 7.0, 8.5]) {   // 7.0・8.5: 盗賊・成長した速さ
    const g = gaitParams(v);
    const vert = hipY - g.crouch - g.bob - sole;          // 両足の時(最も低い所ではない側で厳しめに: 下げ量は crouch だけでも可)
    const vertSafe = hipY - g.crouch - sole;
    const reach = Math.sqrt(((a + b) * GAIT.reach) ** 2 - vertSafe ** 2);
    const E = g.stance * g.stride;                        // 立脚の間に足が体に対して動く前後の幅
    const front = E * GAIT.landLead, back = E * (1 - GAIT.landLead);
    assert.ok(front + 0.005 <= reach, `v=${v}: 前 ${front.toFixed(3)} m ≤ 届く ${reach.toFixed(3)} m`);
    const reachBack = Math.sqrt(((a + b) * GAIT.reach) ** 2 - (vertSafe - GAIT.heelMax) ** 2);
    assert.ok(back <= reachBack, `v=${v}: 後ろ ${back.toFixed(3)} m ≤ かかとを上げて届く ${reachBack.toFixed(3)} m`);
    assert.ok(vert > 0);
  }
});

test('骨盤の上下: 移動中は下がる側(脚を伸ばし切らない)。歩きは立脚の中央で高く、走りは低い', () => {
  const w = gaitParams(1.5), r = gaitParams(5.2);
  for (let i = 0; i < 32; i++) {
    const t = i / 32 * Math.PI * 2;
    assert.ok(pelvisBob(t, w) <= 0 && pelvisBob(t, r) <= 0);
  }
  assert.ok(pelvisBob(0, w) > pelvisBob(Math.PI / 2, w), '歩き: 立脚の中央が高い');
  assert.ok(pelvisBob(0, r) < pelvisBob(Math.PI / 2, r), '走り: 立脚の中央が低い');
  assert.ok(near(strideFromPhase(0.31, 0.62), 0), '左足の立脚の中央で strideT = 0');
  assert.equal(swingHeight(0, 0.1), 0); assert.equal(swingHeight(1, 0.1), 0);
  assert.ok(swingHeight(0.5, 0.1) > 0.09);
});

test('かかとの上がり: 立脚の前半は 0、離れる時に上限。上限の傾きで足首が heelMax 以上上がる(後ろへ届く範囲の確認の前提)', () => {
  assert.equal(heelPitch(0), 0); assert.equal(heelPitch(0.4), 0);
  assert.ok(near(heelPitch(1), GAIT.heelPitch));
  assert.ok(heelPitch(0.8) > heelPitch(0.6));
  assert.ok(ankleRiseAtPitch(GAIT.heelPitch, 0.23, 0.08) >= GAIT.heelMax);
  assert.equal(ankleRiseAtPitch(0, 0.23, 0.08), 0);
});

test('走りより速い間: 立脚の間に体が進む距離(歩幅 × 割合)は走りと同じ。歩幅は伸び、周期は速くなりすぎない', () => {
  const r = gaitParams(GAIT.runSpeed), f = gaitParams(7.0);
  assert.ok(near(f.stride * f.stance, r.stride * r.stance));
  assert.ok(f.stride > r.stride);
  assert.ok(7.0 / f.stride < 3.2, '1 秒あたりの周期(2 歩)');
  assert.ok(GAIT.maxOverSpd > 1 && GAIT.maxOverSpd < 3.6 / 2);
});
