/* CHARACTER-POSE-001 P2: 跳躍・着地の腕の層(src/core/jump-arms.js) */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_ARM_POSE, JUMP_ARM_RATE, JUMP_LAND_ENVELOPE, landEnvelope, jumpArmPhase, jumpArmTarget,
  stepJumpArmOffset, zeroJumpArm, jumpArmLead, jumpArmIsZero, isStaffHand, JOB_JUMP_ARM_ADJUST,
  jumpAirGate, JUMP_ARM_GATE, resetJumpArm,
} from '../../src/core/jump-arms.js';

const CLASSES = ['warrior', 'rogue', 'mage', 'archer'];
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const vals = o => [...o.shL, ...o.shR, o.elL, o.elR];

/* 跳躍の物理(10-input.js tryJump の初速 8.0、13-update-loop.js の重力 22)で 1 回跳び、着地後 1.2 秒まで進める */
function simulateJump(cls, { dt = 1 / 60, free = { L: 1, R: 1 }, fallback = { L: 0, R: 0 } } = {}) {
  const off = zeroJumpArm(), frames = [];
  let y = 0, v = 8, grounded = false, landT = 99, landK = 0, t = 0, tLand = null;
  while (tLand === null || t - tLand < 1.2) {
    if (!grounded) { v -= 22 * dt; y += v * dt; if (y <= 0) { y = 0; landK = Math.min(1, Math.abs(v) / 11); v = 0; grounded = true; landT = 0; tLand = t; } }
    else landT += dt;
    const target = jumpArmTarget(cls, jumpArmPhase(v, grounded, landT, landK), free, fallback);
    const prev = vals(off);
    stepJumpArmOffset(off, target, dt, jumpArmLead(cls));
    frames.push({ t, grounded, v, off: vals(off), step: Math.max(...vals(off).map((x, i) => Math.abs(x - prev[i]))), sinceLand: tLand === null ? null : t - tLand });
    t += dt;
  }
  return frames;
}

test('4 職に跳躍の腕の形があり、影の旅人には無い(従来の処理のまま)', () => {
  for (const c of CLASSES) {
    const P = JUMP_ARM_POSE[c];
    assert.ok(P && ['L', 'R'].includes(P.lead), c);
    for (const k of ['rise', 'apex', 'fall', 'land']) assert.equal(vals(P[k]).length, 8, `${c}.${k}`);
  }
  assert.equal(JUMP_ARM_POSE.wanderer, undefined);
  assert.deepEqual(vals(jumpArmTarget('wanderer', jumpArmPhase(8, false, 99, 0))), vals(zeroJumpArm()));
});

test('段階の重み: 空中は 上昇・頂点・下降 の和が 1、接地後は着地の山だけ', () => {
  assert.deepEqual(jumpArmPhase(8, false, 99, 0), { rise: 1, apex: 0, fall: 0, land: 0 });
  assert.deepEqual(jumpArmPhase(0, false, 99, 0), { rise: 0, apex: 1, fall: 0, land: 0 });
  assert.deepEqual(jumpArmPhase(-8, false, 99, 0), { rise: 0, apex: 0, fall: 1, land: 0 });
  for (let v = -12; v <= 12; v += 0.5) {
    const p = jumpArmPhase(v, false, 99, 0);
    assert.ok(near(p.rise + p.apex + p.fall, 1) && p.land === 0 && p.apex >= 0, `v ${v}`);
  }
  const g = jumpArmPhase(0, true, 0.1, 0.7);
  assert.equal(g.rise + g.apex + g.fall, 0);
  assert.ok(near(g.land, 0.7));
  assert.equal(jumpArmPhase(NaN, true, NaN, NaN).land, 0);
});

test('着地の山: 0 → 1 → 0 で、途中で跳ばない', () => {
  const E = JUMP_LAND_ENVELOPE, end = E.push + E.hold + E.release;
  assert.equal(landEnvelope(-0.1), 0);
  assert.equal(landEnvelope(0), 0);
  assert.equal(landEnvelope(E.push + E.hold / 2), 1);
  assert.equal(landEnvelope(end), 0);
  assert.equal(landEnvelope(end + 1), 0);
  assert.equal(landEnvelope(NaN), 0);
  let prev = 0;
  for (let t = 0; t <= end + 0.05; t += 0.005) { const e = landEnvelope(t); assert.ok(Math.abs(e - prev) < 0.12, `t ${t}`); prev = e; }
});

test('肘は曲げる向きだけ(伸ばしすぎない)、肩のオフセットは 0.9 rad 以内', () => {
  for (const c of CLASSES) for (const k of ['rise', 'apex', 'fall', 'land']) {
    const p = JUMP_ARM_POSE[c][k];
    assert.ok(p.elL <= 0 && p.elR <= 0 && p.elL >= -0.5 && p.elR >= -0.5, `${c}.${k} 肘`);
    assert.ok([...p.shL, ...p.shR].every(x => Math.abs(x) <= 0.9), `${c}.${k} 肩`);
  }
});

test('職ごとの形: 剣士は開く・盗賊は後ろへ流す・魔法使いは左だけ外へ・弓師は前後に分ける', () => {
  const W = JUMP_ARM_POSE.warrior, R = JUMP_ARM_POSE.rogue, M = JUMP_ARM_POSE.mage, A = JUMP_ARM_POSE.archer;
  // 剣士: 頂点で両腕が外(左 z −・右 z +)、接地で肘を曲げて受け止める(空中より深い)
  assert.ok(W.apex.shL[2] < -0.2 && W.apex.shR[2] > 0.2);
  assert.ok(W.land.elL < W.apex.elL && W.land.elR < W.apex.elR);
  // 盗賊: 踏み切り・頂点で両腕が後ろ(x +)
  for (const k of ['rise', 'apex']) assert.ok(R[k].shL[0] > 0.3 && R[k].shR[0] > 0.3, k);
  // 魔法使い: 杖の右手は全段階で 0、左手は外へ
  for (const k of ['rise', 'apex', 'fall', 'land']) { assert.deepEqual([...M[k].shR, M[k].elR], [0, 0, 0, 0]); assert.ok(M[k].shL[2] < 0); }
  // 弓師: 弓の手(左)が前・引き手(右)が後ろ
  for (const k of ['rise', 'apex', 'fall']) assert.ok(A[k].shL[0] < -0.2 && A[k].shR[0] > 0.1, k);
});

test('杖の右手・武器の手: 杖は常に 0、抜刀中の武器の手は従来の肩の前後だけ', () => {
  const ph = jumpArmPhase(0, false, 99, 0);
  assert.ok(isStaffHand('mage', 'R', false) && !isStaffHand('mage', 'L', false) && !isStaffHand('mage', 'R', true));
  const m = jumpArmTarget('mage', ph, { L: 1, R: 1 }, { L: -0.1, R: -0.1 });
  assert.deepEqual([...m.shR, m.elR], [0, 0, 0, 0]);
  // 持ち替え(サブ武器)の魔法使いは杖の例外に当たらない
  assert.ok(jumpArmTarget('mage', ph, { L: 0, R: 0 }, { L: -0.1, R: -0.1 }, true).shR[0] === -0.1);
  // free = 0: 職の形は使わず、肩の前後(fallback)だけ
  const w = jumpArmTarget('warrior', ph, { L: 0, R: 0 }, { L: -0.2, R: -0.15 });
  assert.deepEqual(vals(w), [-0.2, 0, 0, -0.15, 0, 0, 0, 0]);
  // free = 1: fallback を使わない
  const w1 = jumpArmTarget('warrior', ph, { L: 1, R: 1 }, { L: -0.2, R: -0.15 });
  assert.deepEqual(vals(w1), vals(JUMP_ARM_POSE.warrior.apex));
  // 途中(抜刀・納刀の途中)は連続に混ざる
  const wh = jumpArmTarget('warrior', ph, { L: 0.5, R: 0.5 }, { L: -0.2, R: -0.2 });
  assert.ok(near(wh.shL[0], (JUMP_ARM_POSE.warrior.apex.shL[0] - 0.2) / 2));
});

test('追従: 目標が切り替わっても速さ 0 から途中を通る・lead の腕が先に動く・フレームレートに依らない', () => {
  assert.ok(JUMP_ARM_RATE.lead > JUMP_ARM_RATE.follow);
  for (const c of CLASSES) {
    const t = jumpArmTarget(c, jumpArmPhase(8, false, 99, 0));
    const o = stepJumpArmOffset(zeroJumpArm(), t, 1 / 60, jumpArmLead(c));
    vals(o).forEach((x, i) => assert.ok(Math.abs(x) < Math.abs(vals(t)[i]) || vals(t)[i] === 0, `${c} 1 フレームで目標へ跳ばない`));
    const lead = jumpArmLead(c), fol = lead === 'L' ? 'R' : 'L';
    const ratio = s => Math.abs(o['sh' + s][0]) / Math.max(1e-9, Math.abs(t['sh' + s][0]));
    if (t['sh' + fol][0] !== 0) assert.ok(ratio(lead) > ratio(fol), `${c}: ${lead} が先`);
  }
  // 60fps と 30fps で 0.5 秒後がほぼ同じ
  const t = jumpArmTarget('warrior', jumpArmPhase(0, false, 99, 0));
  const a = zeroJumpArm(), b = zeroJumpArm();
  for (let i = 0; i < 30; i++) stepJumpArmOffset(a, t, 1 / 60, 'L');
  for (let i = 0; i < 15; i++) stepJumpArmOffset(b, t, 1 / 30, 'L');
  vals(a).forEach((x, i) => assert.ok(near(x, vals(b)[i], 1e-9)));
  // 非数・負の dt では動かない
  const z = stepJumpArmOffset(zeroJumpArm(), t, NaN, 'L');
  assert.ok(jumpArmIsZero(z));
});

/* 旧(P2 の前)は踏み切りで肩の前後を 1 フレームで書いていた(盗賊 0.47 rad = 60fps で 28 rad/s)。
   ここでは最大の角速度が 6 rad/s 未満(どのフレームレートでも) */
test('1 回の跳躍(4 職): 腕は連続に動き、着地後 0.9 秒で休め姿勢(オフセット 0)へ戻る', () => {
  for (const c of CLASSES) for (const dt of [1 / 60, 1 / 30, 0.05]) {
    const f = simulateJump(c, { dt });
    const maxRate = Math.max(...f.map(x => x.step / dt));
    assert.ok(maxRate < 6, `${c} dt ${dt.toFixed(3)}: 最大 ${maxRate.toFixed(2)} rad/s`);
    const after = f.filter(x => x.sinceLand !== null && x.sinceLand >= 0.9);
    assert.ok(after.length && after.every(x => x.off.every(v => Math.abs(v) < 0.01)), `${c}: 戻りきらない`);
    // 頂点付近では頂点の形に寄っている(固まって見えない)
    const apex = f.reduce((m, x) => (!x.grounded && Math.abs(x.v) < Math.abs(m.v) ? x : m), { v: 99 });
    const big = Math.max(...apex.off.map(Math.abs));
    assert.ok(big > 0.15, `${c}: 頂点の腕の動き ${big.toFixed(3)}`);
  }
});

test('抜刀中(free 0)の跳躍は、従来の肩の前後の量に収まる', () => {
  const f = simulateJump('warrior', { free: { L: 0, R: 0 }, fallback: { L: -0.2, R: -0.16 } });
  for (const x of f) {
    assert.ok([1, 2, 4, 5, 6, 7].every(i => x.off[i] === 0), 'x 以外は動かない');
    assert.ok(x.off[0] <= 0 && x.off[0] >= -0.2 - 1e-9);
  }
});

test('上位職の補正: バーサーカーだけ右腕の開きを足す(他の職・基礎職は職の形のまま)', () => {
  const ph = jumpArmPhase(0, false, 99, 0);
  const base = jumpArmTarget('rogue', ph), bz = jumpArmTarget('rogue', ph, undefined, undefined, false, 'berserker');
  assert.ok(bz.shR[2] > base.shR[2] + 0.1);
  assert.deepEqual(bz.shL, base.shL);
  assert.deepEqual(vals(jumpArmTarget('warrior', ph, undefined, undefined, false, 'battleKnight')), vals(jumpArmTarget('warrior', ph)));
  assert.deepEqual(Object.keys(JOB_JUMP_ARM_ADJUST), ['berserker']);
  // 着地の段階には補正が無い(休めへ戻る形は基礎職と同じ)
  assert.deepEqual(vals(jumpArmTarget('rogue', jumpArmPhase(0, true, 0.1, 1), undefined, undefined, false, 'berserker')), vals(jumpArmTarget('rogue', jumpArmPhase(0, true, 0.1, 1))));
});

/* Review Major-1: 坂を下ると毎フレーム足が浮く(grounded が落ちる)。跳んでいない浮きでは形も着地の山も出さない。
   13-update-loop.js と同じ手順(滞空の時間・離地の速さ → gate、接地で着地の強さ × その滞空の gate の最大)で、
   坂の上を下る足取りを再現する: 毎フレーム重力で落ち、坂の面(下る速さ vs で下がる)より下へ行けば接地して yVel = 0 */
function simulateSlope(cls, vs, dt = 1 / 60, seconds = 3) {
  const off = zeroJumpArm();
  let y = 0, v = 0, grounded = true, airT = 0, liftV = 0, peak = 0, landT = 99, landK = 0, maxAbs = 0, airFrames = 0, n = 0;
  for (let t = 0; t < seconds; t += dt) {
    const floor = -vs * (t + dt);
    v -= 22 * dt; y += v * dt;
    if (y <= floor) { if (!grounded) { landK = Math.min(1, Math.abs(v) / 11); landT = 0; } y = floor; v = 0; grounded = true; }
    else grounded = false;
    landT += dt;
    let gate = 1;
    if (!grounded) { if (airT === 0) { liftV = v; peak = 0; } airT += dt; gate = jumpAirGate(airT, liftV); peak = Math.max(peak, gate); airFrames++; }
    else if (airT > 0) { landK *= peak; airT = 0; }
    stepJumpArmOffset(off, jumpArmTarget(cls, jumpArmPhase(v, grounded, landT, landK, 8, gate)), dt, jumpArmLead(cls));
    maxAbs = Math.max(maxAbs, ...vals(off).map(Math.abs)); n++;
  }
  return { maxAbs, airRatio: airFrames / n };
}

test('跳んでいない浮き(坂を下る)では腕の形も着地の山も出ない(Review Major-1)', () => {
  for (const c of CLASSES) for (const vs of [1, 2, 3]) for (const dt of [1 / 60, 0.05]) {
    const r = simulateSlope(c, vs, dt);
    assert.ok(r.maxAbs <= 0.03, `${c} 下る速さ ${vs} m/s dt ${dt.toFixed(3)}: ${r.maxAbs.toFixed(3)} rad(空中 ${(r.airRatio * 100).toFixed(0)}%)`);
  }
  // 跳躍(離地の上向きの速さ ≥ launchVel)はすぐ 1、段差から落ちたときは滞空 fallDelay を過ぎてから
  assert.equal(jumpAirGate(0.01, 7.6), 1);
  assert.equal(jumpAirGate(JUMP_ARM_GATE.fallDelay, 0), 0);
  assert.equal(jumpAirGate(JUMP_ARM_GATE.fallDelay + JUMP_ARM_GATE.fallRamp, 0), 1);
  assert.equal(jumpAirGate(NaN, NaN), 0);
  // gate は空中の重みだけを縮める(接地の着地の山には効かない)
  const p = jumpArmPhase(0, false, 99, 0, 8, 0.5);
  assert.ok(near(p.apex, 0.5) && p.rise === 0 && p.fall === 0);
  assert.ok(near(jumpArmPhase(0, true, 0.1, 0.7, 8, 0).land, 0.7));
});

test('resetJumpArm: その場で位置も速さも 0 にする', () => {
  const o = stepJumpArmOffset(zeroJumpArm(), jumpArmTarget('warrior', jumpArmPhase(0, false, 99, 0)), 0.1, 'L');
  assert.ok(!jumpArmIsZero(o));
  assert.equal(resetJumpArm(o), o);
  assert.ok(jumpArmIsZero(o));
});
