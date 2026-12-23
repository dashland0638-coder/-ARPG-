// CHARACTER-REBUILD-NEXT 盗賊: 左右の手に 1 本ずつ逆手で持つ、比較用の盗賊の動き(core/motion-next-rogue.js)と、その 2 本の握り(render/motion-next.js gripPair)。
// 型の形・腕の届く範囲・足の表・歩行の表・元に戻すことを確かめる。判定・入力の値は触らない(motion-next.test.js)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { AGILE, ATTACK_STEP, nextGait, phaseDistance } from '../../src/core/motion-next.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { ROGUE_ARM as ARM, ROGUE_ATTACK_STEP, ROGUE_BODY, ROGUE_DODGE, ROGUE_HOLD, ROGUE_STOW, buildRogueClips, rogueClipName, ROGUE_AGILE, rogueBounce, rogueGait } from '../../src/core/motion-next-rogue.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

const STANCE = { waist: [0.12, 0.1, 0], wep: [0.1, -0.7, 0.7, 1, 0, 0], drop: 0.08, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 };
const clips = buildRogueClips(STANCE);
const REST = rigRestPositions(makeSheetRowFor('rogue'));

function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, 1.5727, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0);
  P.weapon = o(P.waist, 0.3, 0, 0.1); P.offhandWeapon = o(P.waist, -0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, ARM.shoulderY, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: ROGUE_DODGE, body: ROGUE_BODY, hold: ROGUE_HOLD, stow: ROGUE_STOW });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral' }, o);
const palmGap = (P, m, s) => {   // 手のひらと、その手の武器の握りの中心との距離
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  const p = P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
  return p.distanceTo((s === 'R' ? P.weapon : P.offhandWeapon).getWorldPosition(new THREE.Vector3()));
};
const setWep = (o, a) => { const b = new THREE.Vector3(a[0], a[1], a[2]).normalize(), e = new THREE.Vector3(a[3], a[4], a[5]); e.addScaledVector(b, -e.dot(b)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, b, e.clone().cross(b))); };

test('腕の表は、ゲームの骨(設定画の盗賊の行)と同じ', () => {
  assert.ok(Math.abs(REST.shoulderR[0] - ARM.shoulderX) < 2e-3);
  assert.ok(Math.abs(REST.shoulderR[1] - REST.waist[1] - ARM.shoulderY) < 2e-3);
  assert.ok(Math.abs(REST.shoulderR[1] - REST.elbowR[1] - ARM.upper) < 2e-3);
});

test('型: 通常攻撃 4 段と盗賊の技。0 で構えから始まり、時刻は単調、1 で終わる。両手の刃を持つ', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['barrier', 'basic', 'basic2', 'dash', 'retreat', 'skill2', 'spin']);
  assert.deepEqual(['basic', 'basic2', 'basic3', 'basic4', 'skill2'].map(rogueClipName), ['basic', 'basic2', 'spin', 'dash', 'skill2']);
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    assert.deepEqual([...c[0].gp, ...c[0].gpL], [...ROGUE_HOLD.guard.gp, ...ROGUE_HOLD.guard.gpL], n);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) for (const [f, len] of [['gp', 3], ['gpL', 3], ['wep', 6], ['wepL', 6]]) assert.ok(k[f].length === len && k[f].every(Number.isFinite), `${n} ${f}`);
  }
});

test('握り: どの型のどのコマ・構え・走り・勝利でも、左右の手のひらが自分の刃の握りから 3 cm 以内', () => {
  const bad = [];
  const check = (name, x, k) => {
    const P = parts(), m = layer(); m.begin(); m.pose(P, X(x));
    if (k) { setWep(P.weapon, k.wep); setWep(P.offhandWeapon, k.wepL); }
    m.gripPair({ drawn: 1, dt: 1 / 60, clip: !!k, gp: k && k.gp, gpL: k && k.gpL, victory: name === 'victory' });
    for (const s of ['R', 'L']) { const d = palmGap(P, m, s); if (!(d < 0.03)) bad.push(`${name} ${s} ${d.toFixed(3)}`); }
  };
  for (const [n, c] of Object.entries(clips)) for (const k of c) check(`${n} t=${k.t}`, { key: 'swing', swinging: true }, k);
  check('stance', {}); check('victory', { act: 'joy' }); for (const s of [-1, 0, 1]) check('run ' + s, { key: 'run', run: 1, move: 1, s });
  assert.deepEqual(bad, []);
});

test('層は 2 本の武器も含めて、次のフレームの初めに全部戻す', () => {
  const P = parts(), m = layer();
  const snap = () => ['waist', 'armL', 'armR', 'elbowL', 'elbowR', 'headLookPivot', 'legL', 'legR', 'kneeL', 'kneeR', 'weapon', 'offhandWeapon'].map(k => [...P[k].position.toArray(), ...P[k].quaternion.toArray()].map(v => +v.toFixed(9)));
  const before = snap();
  for (const o of [{}, { key: 'run', run: 1, move: 1, s: 0.7, drawn: 0 }, { key: 'run', run: 1, move: 1, drawn: 0.5 }, { key: 'dodge', dodgeK: 0.5 }]) {
    m.begin(); m.pose(P, X(o)); m.gripPair({ drawn: o.drawn ?? 1, dt: 1 / 60 });
    assert.notDeepEqual(snap(), before);
    m.begin(); assert.deepEqual(snap(), before);
  }
});

test('抜く・収める: 2 本とも途中で飛ばない。収めた所は腰の後ろの外側で左右対称', () => {
  const P = parts(), m = layer(); let prev = null, most = 0;
  for (let i = 0; i <= 60; i++) {
    m.begin(); m.pose(P, X({ drawn: i / 60 })); m.gripPair({ drawn: i / 60, dt: 1 / 60 });
    const now = [P.weapon, P.offhandWeapon].map(o => o.position.clone());
    if (prev) now.forEach((p, k) => { most = Math.max(most, p.distanceTo(prev[k])); });
    prev = now;
  }
  assert.ok(most < 0.06, most.toFixed(3));
  assert.deepEqual([-ROGUE_STOW.gp[0], ROGUE_STOW.gp[1], ROGUE_STOW.gp[2]], [...ROGUE_STOW.gpL]);
  assert.ok(ROGUE_STOW.gp[2] < 0);
});

test('足: 1 段ごとに小さく踏み替え、最後の段だけ低く深く踏み込む。前後の足は入れ替えない。剣士の表は書き換えない', () => {
  const S = ROGUE_ATTACK_STEP, K = ['basic', 'basic2', 'basic3', 'basic4'];
  for (let i = 0; i < 4; i++) {
    const a = S[K[i]], b = S[K[(i + 1) % 4]];
    assert.ok(a.quick && a.lead === 'L' && a.fwd > a.back);
    assert.ok(Math.hypot(a.fwd - b.fwd, a.side - b.side) > a.min, K[i]);        // 次の段で前足が動く
    assert.ok(a.gather[1] < 0.7 && a.step[1] <= 0.4);                            // 振りの前半で踏み終える
  }
  assert.ok(S.basic4.fwd > Math.max(S.basic.fwd, S.basic2.fwd, S.basic3.fwd));
  assert.equal(S.hold, ATTACK_STEP.hold);
  for (const k of K) assert.equal(ATTACK_STEP[k].quick, undefined);
});

test('歩行: 剣士より 1 歩が短く(1 秒の歩数が多く)、上下が小さく、接地が短い。速さは変えない', () => {
  const cad = (g, v) => v / g.stride;
  for (const v of [1.5, 2.4, 3.4, 5.4, 7.6]) {
    const base = gaitParams(v, null), r = rogueGait(Object.freeze(base)), w = nextGait(gaitParams(v, GAIT_PROFILES.warrior));
    assert.ok(r.stride < w.stride && cad(r, v) > cad(w, v), `${v} ${r.stride} ${w.stride}`);
    assert.ok(r.stance * r.stride / v < w.stance * w.stride / v, `接地 ${v}`);
    assert.ok(r.bob < w.bob && r.stance < base.stance);
    assert.equal(r.run, base.run);
  }
});

test('身軽さ: 向き直り・置き直しが剣士より速い。剣士の値は書き換えない。遅い間も 1 周期の下限より速く足を回さない', () => {
  const A = ROGUE_AGILE;
  assert.ok(A.turnRate > AGILE.turnRate && A.settleTime < AGILE.settleTime && A.phaseSpeed > AGILE.phaseSpeed);
  for (const k of ['phaseCycle', 'snapRest', 'clear']) assert.equal(AGILE[k], undefined);
  const dt = 1 / 60;
  assert.ok(phaseDistance(0.005, 0.3, 60, dt, A, 0.4) <= 0.4 / A.phaseCycle * dt + 1e-9);
  assert.equal(phaseDistance(0.12, 7.6, 60, dt, A, 2.7), 0.12);
  assert.equal(phaseDistance(0.002, 0.1, 60, dt), phaseDistance(0.002, 0.1, 60, dt, AGILE, 0.4));
});

test('構えの弾み: 沈む側だけ・3 cm まで(足は床に着いたまま)', () => {
  for (let t = 0; t < 2; t += 0.01) { const y = rogueBounce(t); assert.ok(y >= 0 && y <= 0.03); }
});

test('ゲーム側: 盗賊の体・2 本目の武器は、新しい姿(基礎職)の時だけ', () => {
  const rd = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
  assert.match(rd('06-player-enemy.js'), /const nextBody = \(!state\.job \|\| !!jobLook\) && !sheetBodySuppressed && !devHeadCompare && \(!!jobLook \|\| !!REVIEW_NEXT\[buildKey\]\) && nextLookOn\(location\.search\)/);
  assert.match(rd('13-update-loop.js'), /motionNextTrail\(\) \|\| P\.weapon/);
});

test('別の武器に持ち替えたら、手首に逆手の向きを残さない', () => {
  const P = parts(), m = layer();
  m.begin(); m.pose(P, X({})); m.gripPair({ drawn: 1, dt: 1 / 60 });
  assert.ok(m.aux('handL') && m.aux('handR'));
  m.begin(); m.pose(P, X({})); m.releasePair();
  assert.equal(m.aux('handL'), null); assert.equal(m.aux('handR'), null);
});
