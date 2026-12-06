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

/* CHARACTER-MOTION-REBUILD-001: 職ごとの歩行の個性(GAIT_PROFILES)と、戦闘態勢で走る間の構えの緩め(COMBAT_RUN) */
import { GAIT_PROFILES, gaitProfileFor, COMBAT_RUN, combatRunFor, applyCombatRun, landFollow } from '../../src/core/foot-gait.js';

const JOBS = [['warrior', null], ['warrior', 'battleKnight'], ['rogue', null], ['rogue', 'berserker'],
              ['mage', null], ['mage', 'archmage'], ['archer', null], ['archer', 'hawkEye']];
// 職の速さ(01-character-creation.js の spd。計測では体の速さはこの 1.08〜1.09 倍)
const SPD = { warrior: 5.0, rogue: 7.0, mage: 4.4, archer: 5.6 };

test('盗賊は今のまま: 個性の表は null で、歩行・構えの値は変わらない', () => {
  assert.equal(gaitProfileFor('rogue', null), null);
  assert.equal(combatRunFor('rogue', null), null);
  for (const v of [1.2, 3, 5, 7, 7.6]) assert.deepEqual(gaitParams(v, gaitProfileFor('rogue', null)), gaitParams(v));
  const pose = { shL: [0.1, 0, 0], shR: [0.2, 0, 0], waist: [0, 0, 0], drop: 0.05 };
  assert.equal(applyCombatRun(pose, null, 1, 1, 1), pose);
});

test('上位職の表が優先され、無い上位職は基礎職の表', () => {
  assert.equal(gaitProfileFor('warrior', 'battleKnight'), GAIT_PROFILES.battleKnight);
  assert.equal(gaitProfileFor('mage', 'unknownJob'), GAIT_PROFILES.mage);
  assert.equal(combatRunFor('archer', 'hawkEye'), COMBAT_RUN.hawkEye);
});

test('全職(盗賊以外): 走りの歩幅が伸び歩数が減る。立脚の脚が着地・蹴り出しで伸びる(常時屈膝にならない)、届かない所が無い', () => {
  // 剣士の脚(計測の寸法): 太腿 0.5749・すね 0.5023・足首の下 0.08、待機の股の高さ 1.136、つま先 0.23
  const a = 0.5749, b = 0.5023, sole = 0.08, H = 1.136;
  for (const [cls, job] of JOBS) {
    const prof = gaitProfileFor(cls, job);
    if (!prof) continue;
    const v = SPD[cls] * 1.08;
    const g0 = gaitParams(v), g = gaitParams(v, prof);
    assert.ok(g.stride > g0.stride * 1.05, `${job || cls}: 歩幅 ${g.stride.toFixed(2)} > 今 ${g0.stride.toFixed(2)}`);
    assert.ok(2 * v / g.stride < Math.min(5.2, 0.88 * 2 * v / g0.stride), `${job || cls}: 歩数 ${(2 * v / g.stride).toFixed(2)} /s(今 ${(2 * v / g0.stride).toFixed(2)})`);
    assert.ok(g.crouch < g0.crouch, '常時の沈みは小さい');
    assert.ok(g.reach > GAIT.reach && g.reach < 1, '立脚の脚は今より伸びる(伸び切りの手前まで)');
    const Sd = g.stride * g.stance, knees = [];
    for (let i = 0; i <= 20; i++) {
      const q = i / 20, strideT = strideFromPhase(q * g.stance, g.stance);
      const hy = H + pelvisBob(strideT, g);
      const rel = Sd * g.landLead - Sd * q;
      const ty = -(hy - sole - ankleRiseAtPitch(heelPitch(q), 0.23, sole));
      const d = Math.hypot(rel, ty), dMax = (a + b) * g.reach;
      assert.ok(d <= dMax + 0.012, `${job || cls}: q=${q} 届かない ${(d - dMax).toFixed(3)} m`);
      const dd = Math.min(d, dMax);
      knees.push(Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - dd * dd) / (2 * a * b)))));
    }
    const deg = x => x * 180 / Math.PI;
    assert.ok(deg(knees[0]) < 25, `${job || cls}: 着地の膝 ${deg(knees[0]).toFixed(1)}°`);
    assert.ok(deg(knees[20]) < 35, `${job || cls}: 蹴り出しの膝 ${deg(knees[20]).toFixed(1)}°`);
    assert.ok(deg(knees[10]) > 30 && deg(knees[10]) < 55, `${job || cls}: 立脚の中央の膝 ${deg(knees[10]).toFixed(1)}°(走りの自然な屈曲)`);
  }
});

test('職の個性: 戦騎士は剣士より接地が長く足が低い、魔導士は魔法使いより歩幅が長く上下が小さい、鷹の目は弓師より左右・上下が小さい', () => {
  const P = GAIT_PROFILES;
  assert.ok(P.battleKnight.stance > P.warrior.stance && P.battleKnight.lift < P.warrior.lift);
  assert.ok(P.archmage.stride > P.mage.stride && P.archmage.bob < P.mage.bob);
  assert.ok(P.hawkEye.sway < P.archer.sway && P.hawkEye.bob < P.archer.bob);
  assert.ok(P.berserker.bob >= P.warrior.bob, 'バーサーカーは上下が大きい(力強さ)');
});

test('戦闘態勢で走る間: 構えの腰の落としを外し、腕を振る。両手持ちは両肩を同じ向きに振る(両手の間隔を保つ)', () => {
  const pose = { shL: [-0.4, 1.1, 0], shR: [-0.1, -0.3, 0], waist: [0.05, 0, 0], drop: 0.07 };
  const w = applyCombatRun(pose, COMBAT_RUN.warrior, 1, 1, 1);
  assert.equal(w.drop, 0);
  assert.ok(near(w.shL[0] - pose.shL[0], w.shR[0] - pose.shR[0]), '両手持ち: 同じ角度');
  assert.ok(Math.abs(w.waist[1]) > 0.1, '胴で連動');
  const m = applyCombatRun(pose, COMBAT_RUN.mage, 1, 1, 1);
  assert.ok((m.shL[0] - pose.shL[0]) * (m.shR[0] - pose.shR[0]) < 0, '片手持ち: 左右逆に振る');
  assert.ok(Math.abs(m.shL[0] - pose.shL[0]) > Math.abs(m.shR[0] - pose.shR[0]), '杖を持つ右手は小さく');
  const a = applyCombatRun(pose, COMBAT_RUN.archer, 1, 1, 1);
  assert.ok(Math.abs(a.shL[0] - pose.shL[0]) < Math.abs(a.shR[0] - pose.shR[0]), '弓を持つ左手は小さく');
  const still = applyCombatRun(pose, COMBAT_RUN.warrior, 0, 1, 1);
  assert.equal(still, pose, '止まっている間は構えのまま');
  const bz = applyCombatRun(pose, COMBAT_RUN.berserker, 1, 1, 0, 0.10);
  assert.ok(near(bz.waist[0], 0.05 - 0.10 * COMBAT_RUN.berserker.postureRelief), 'バーサーカーの前傾は移動中に弱める');
  assert.equal(pose.drop, 0.07, '元の姿勢は書き換えない');
});

test('着地点の追従(landFollow): 職の表がある職だけ、遊脚の後半で 1 → 0 へ下がる。盗賊(表なし)は常に 1', () => {
  const lock = gaitParams(5.4, gaitProfileFor('warrior')).landLock;
  assert.ok(lock > 0 && lock < 1);
  assert.equal(gaitParams(7.6, gaitProfileFor('rogue')).landLock, 0, '盗賊は今のまま');
  assert.equal(gaitParams(7.6).landLock, 0);
  for (const u of [0, 0.3, lock]) assert.equal(landFollow(u, lock), 1, '前半は今の着地点へそのまま');
  for (let u = 0, prev = 1; u <= 1.0001; u += 0.05) { const k = landFollow(u, lock); assert.ok(k <= prev + 1e-12 && k >= 0); prev = k; }
  assert.equal(landFollow(1, lock), 0, '着く瞬間は着地点を動かさない');
  for (const u of [0, 0.7, 0.99]) assert.equal(landFollow(u, 0), 1);
});
