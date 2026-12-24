// CHARACTER-REBUILD-NEXT バーサーカー: 斧と幅広の刃を左右の手に 1 本ずつ順手で持つ動き(core/motion-next-berserker.js)と、その握り(render/motion-next.js gripPair)。
// 型の形・腕の届く範囲・足の表・歩行の表・納める所・姿の登録を確かめる。判定・入力の値は触らない。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { AGILE, ATTACK_STEP, nextGait } from '../../src/core/motion-next.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { BERSERKER_ARM as ARM, BERSERKER_ATTACK_STEP, BERSERKER_AUX, BERSERKER_AGILE, BERSERKER_BODY, BERSERKER_DODGE, BERSERKER_HOLD, BERSERKER_STOW, berserkerClipName, berserkerGait, buildBerserkerClips } from '../../src/core/motion-next-berserker.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';
import { REVIEW_JOBS, reviewCostumeDef, REVIEW_NEXT } from '../../src/core/character-costume.js';

const STANCE = { waist: [0.12, 0.1, 0], wep: [0.1, -0.7, 0.7, 1, 0, 0], drop: 0.08, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 };
const clips = buildBerserkerClips(STANCE);
const REST = rigRestPositions(makeSheetRowFor('berserker'));

function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, 1.5727, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0);
  P.weapon = o(P.waist, 0.3, 0, 0.1); P.offhandWeapon = o(P.waist, -0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, REST.shoulderR[1] - REST.waist[1], 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ fore: true, arm: ARM, dodge: BERSERKER_DODGE, body: BERSERKER_BODY, hold: BERSERKER_HOLD, stow: BERSERKER_STOW });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral' }, o);
const palmGap = (P, m, s) => {   // 手のひらと、その手の武器の握りの中心との距離
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  const p = P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
  return p.distanceTo((s === 'R' ? P.weapon : P.offhandWeapon).getWorldPosition(new THREE.Vector3()));
};
const setWep = (o, a) => { const b = new THREE.Vector3(a[0], a[1], a[2]).normalize(), e = new THREE.Vector3(a[3], a[4], a[5]); e.addScaledVector(b, -e.dot(b)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(e, b, e.clone().cross(b))); };

test('腕の表は、ゲームの骨(設定画のバーサーカーの行)と同じ', () => {
  assert.ok(Math.abs(REST.shoulderR[0] - ARM.shoulderX) < 2e-3, REST.shoulderR.join());
  assert.ok(Math.abs(REST.shoulderR[1] - REST.elbowR[1] - ARM.upper) < 2e-3);
  assert.ok(ARM.shoulderX > rigRestPositions(makeSheetRowFor('rogue')).shoulderR[0] + 0.03);   // 盗賊より肩幅が広い
});

test('型: 通常攻撃 4 段・技・必殺技。構えから始まり、時刻は単調、1 で終わる。1 段目は斧、2 段目は幅広の刃が前を通る', () => {
  assert.deepEqual(['basic', 'basic2', 'basic3', 'basic4', 'ultBerserker', '知らない型'].map(berserkerClipName), ['basic', 'basic2', 'spin', 'dash', 'ultBerserker', 'dash']);
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) for (const [f, len] of [['gp', 3], ['gpL', 3], ['wep', 6], ['wepL', 6]]) assert.ok(k[f].length === len && k[f].every(Number.isFinite), `${n} ${f}`);
  }
  const far = (c, f) => Math.max(...c.map(k => k[f][2]));
  assert.ok(far(clips.basic, 'gp') > far(clips.basic, 'gpL')); assert.ok(far(clips.basic2, 'gpL') > far(clips.basic2, 'gp'));
  assert.ok(clips.ultBerserker.some(k => k.t === 0.42));   // 必殺技が当たる時刻(core/ult-clips.js)
});

test('握り: どの型のどのコマ・構え・走り・勝利でも、左右の手のひらが自分の武器の握りから 3 cm 以内', () => {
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

test('抜く・収める: 2 本とも途中で飛ばず、層は次のフレームの初めに全部戻す', () => {
  const P = parts(), m = layer(); let prev = null, most = 0;
  const before = [P.weapon, P.offhandWeapon, P.armL, P.elbowR].map(o => [...o.position.toArray(), ...o.quaternion.toArray()].join());
  for (let i = 0; i <= 60; i++) {
    m.begin(); m.pose(P, X({ drawn: i / 60 })); m.gripPair({ drawn: i / 60, dt: 1 / 60 });
    const now = [P.weapon, P.offhandWeapon].map(o => o.position.clone());
    if (prev) now.forEach((p, k) => { most = Math.max(most, p.distanceTo(prev[k])); });
    prev = now;
  }
  assert.ok(most < 0.12, most.toFixed(3));
  m.begin(); assert.deepEqual([P.weapon, P.offhandWeapon, P.armL, P.elbowR].map(o => [...o.position.toArray(), ...o.quaternion.toArray()].join()), before);
});

test('納める所は、モデルの留め具(berserker.py の STOW)と同じ', () => {
  const s = fs.readFileSync(new URL('../../tools/blender/nextgen/berserker.py', import.meta.url), 'utf8');
  const num = '(-?[\\d.]+), *(-?[\\d.]+), *(-?[\\d.]+)';
  const at = n => { const m = s.match(new RegExp(`'${n}': \\(\\(${num}\\), *\\(${num}\\), *\\(${num}\\)\\)`)); assert.ok(m, n); return m.slice(1).map(Number); };
  const near = (a, b, n) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 2e-3, `${n}[${i}] ${v} ${b[i]}`));
  for (const [n, gp, wep] of [['weapon_axe', BERSERKER_STOW.gp, BERSERKER_STOW.wep], ['weapon_blade', BERSERKER_STOW.gpL, BERSERKER_STOW.wepL]]) {
    const v = at(n); near([v[0], v[1] - REST.waist[1], v[2]], gp, n); near(v.slice(3), wep, n + ' 向き');
  }
});

test('足: 前後の足は入れ替えず、最後の段だけ深く踏み込む。剣士の表は書き換えない', () => {
  const T = BERSERKER_ATTACK_STEP, K = ['basic', 'basic2', 'basic3', 'basic4'];
  for (const k of K) { assert.ok(T[k].quick && T[k].lead === 'L' && T[k].fwd > T[k].back && T[k].gather[1] < 0.7); assert.equal(ATTACK_STEP[k].quick, undefined); }
  assert.ok(T.basic4.fwd > Math.max(T.basic.fwd, T.basic2.fwd, T.basic3.fwd));
});

test('重さ: 同じ速さで盗賊より歩幅が広く歩数が少なく、向き直りは剣士より遅い。速さの表(run)は変えない', async () => {
  const { rogueGait } = await import('../../src/core/motion-next-rogue.js');
  for (const v of [1.5, 3.4, 7.6]) {
    const base = Object.freeze(gaitParams(v, GAIT_PROFILES.rogue)), b = berserkerGait(base), r = rogueGait(base);
    assert.ok(b.stride > r.stride && b.yaw > r.yaw && b.bob > r.bob, String(v)); assert.equal(b.run, base.run);
  }
  assert.ok(BERSERKER_AGILE.turnRate < AGILE.turnRate && BERSERKER_AGILE.settleDist > AGILE.settleDist);
});

test('姿の登録: 通常プレイの姿(DEC-067 N-55)。dev=1 の時だけ、ほかの姿を選ぶ URL で今までの体。盗賊の姿は変わらない', () => {
  const NEXT = '?dev=1&body=sheet&costume=next', D = REVIEW_JOBS.berserker;
  for (const q of ['', undefined, '?costume=old', '?dev=1', '?dev=1&costume=next', NEXT]) assert.equal(reviewCostumeDef(q, 'rogue', 'berserker'), D, String(q));
  for (const q of ['?dev=1&costume=old', '?dev=1&costume=legacy', '?dev=1&body=sheet']) assert.equal(reviewCostumeDef(q, 'rogue', 'berserker'), null, q);
  assert.equal(reviewCostumeDef(NEXT, 'rogue', null), REVIEW_NEXT.rogue);
  assert.ok(D.status === 'ready' && D.url.startsWith('models/') && D.source.startsWith('public/') && !fs.readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8').includes('berserker_next'));   // 公開版に含める
  assert.ok(D.bytes <= D.budget.bytes, `容量 ${D.bytes}`);
});

test('ゲーム側: 連撃のスライドを足の踏み込みとして読むのは、新しい動きの時だけ', () => {
  const rd = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
  assert.match(rd('13-update-loop.js'), /function comboSlide\(\)\{ return state\.skillAnim && state\.skillAnim\.combo && motionNext\(\) \?/);
  assert.equal((rd('11-combat-actions.js').match(/combo:true\}/g) || []).length, 2);
  // 段と段の間(振りが終わってスライドだけ残る時)は技として扱わず、武器を構えへ戻す
  assert.equal((rd('20-character-costume.js').match(/state\.skillAnim && !comboSlide\(\)/g) || []).length, 2);
});

test('刃の向き: 振り抜きの間に手首が裏返らない(2 段目・3 段目は刃の側を先にして振る)。上着の骨は脚の内側へ寄らない', () => {
  const C = buildBerserkerClips({}), dot = (a, b) => a[3] * b[3] + a[4] * b[4] + a[5] * b[5];
  for (const n of ['basic', 'basic2', 'spin']) { const k = C[n], e = k.length; for (const w of ['wep', 'wepL']) assert.ok(dot(k[e - 1][w], k[e - 2][w]) > 0.5, `${n} ${w}`); }
  for (const w of ['wep', 'wepL']) assert.deepEqual(C.spin[0][w], C.basic2[C.basic2.length - 1][w], w);   // 前の段の終わりから始まる
  for (const n of ['clothFL', 'clothFR', 'clothBL', 'clothBR']) assert.ok(BERSERKER_AUX[n].inner <= 0.03 && BERSERKER_AUX[n].outer > 0, n);
});

test('左手側の入れ物は左右反転しているので、表裏のある刃だけ元の形へ戻す。上着は 1 枚の布で、裏の色は描く時に付ける', () => {
  assert.equal(REVIEW_JOBS.berserker.offhandTrue, true);
  assert.equal(REVIEW_JOBS.berserker.lining.length, 3);
  assert.match(fs.readFileSync(new URL('../../src/legacy/parts/20-character-costume.js', import.meta.url), 'utf8'), /def\.offhandTrue\) ad\.offhandClone\.scale\.x = Math\.sign\(ad\.P\.offhandWeapon\.scale\.x\)/);
  assert.equal(REVIEW_NEXT.rogue.offhandTrue, undefined);   // 盗賊の短剣は左右対称で、今までどおり
});
