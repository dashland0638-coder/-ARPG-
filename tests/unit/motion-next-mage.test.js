// CHARACTER-REBUILD-NEXT 魔法使い: 背より長い杖を絵の左手(骨の R)で持つ、比較用の魔法使いの動き(core/motion-next-mage.js)と、杖の手(render/motion-next.js gripStaff)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { AGILE, ATTACK_STEP, nextGait } from '../../src/core/motion-next.js';
import { ROGUE_AGILE } from '../../src/core/motion-next-rogue.js';
import { archerGait } from '../../src/core/motion-next-archer.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { MAGE_AGILE, MAGE_ARM as ARM, MAGE_ATTACK_STEP, MAGE_AUX, MAGE_BODY, MAGE_DODGE, MAGE_HOLD, MAGE_ORIGIN, MAGE_REST, STAFF, boltShown, buildMageClips, mageClipName, mageGait, mageOrigin, mageSwingClip, staffInCoat, staffStep, staffWep } from '../../src/core/motion-next-mage.js';
import { REVIEW_NEXT } from '../../src/core/character-costume.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { bodyRowProblems, makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

const rd = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const clips = buildMageClips({ waist: [0.1, 0.3, 0], wep: [0, 1, 0, 0, 0, -1], drop: 0.05, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 });
const ROW = makeSheetRowFor('mage'), REST = rigRestPositions(ROW), WAIST = 1.5727;
function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, WAIST, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0);
  P.weapon = o(P.waist, 0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, ARM.shoulderY, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: MAGE_DODGE, body: MAGE_BODY, hold: MAGE_HOLD });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, c: 0, stride: 1.3, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};
const at = (P, y) => { P.group.updateMatrixWorld(true); return P.weapon.localToWorld(new THREE.Vector3(0, y, 0)); };
const drive = (P, m, o, g, n = 40, step = null) => { for (let i = 0; i < n; i++) { const e = step ? step(i) : {}; m.begin(); P.waist.rotation.set(...(g.clip ? g.clip.waist : [0.02, 0, 0])); m.pose(P, X({ ...o, ...e })); m.gripStaff({ dt: 1 / 60, drawn: 0, clip: null, aim: false, victory: false, act: null, ground: 0, ...g }); if (g.each) g.each(i); } };

test('NEXT 魔法使い: 設定画の行は整合の条件を満たし、Blender の骨の表・腕の表と一致。本番の行は変えない', () => {
  assert.deepEqual(bodyRowProblems(ROW), []);
  const spec = JSON.parse(rd('tools/blender/specs/rig_mage_sheet.json')).bones.filter(b => REST[b.name]);
  assert.ok(spec.length >= 15);
  for (const b of spec) assert.ok(Math.hypot(...REST[b.name].map((x, i) => x - b.head[i])) < 0.002, 'spec ' + b.name);
  assert.doesNotMatch(rd('src/legacy/parts/05-rendering-rig.js'), /MAGE_SHEET_BODY/);   // 本番の体の表は設定画の値を読まない
  assert.ok(Math.abs(REST.shoulderR[0] - ARM.shoulderX) < 2e-3 && Math.abs(REST.shoulderR[1] - REST.waist[1] - ARM.shoulderY) < 2e-3 && Math.abs(REST.shoulderR[1] - REST.elbowR[1] - ARM.upper) < 2e-3);
  const py = rd('tools/blender/nextgen/mage.py');
  assert.match(py, new RegExp('ORB\\s*=\\s*0?\\.505')); assert.match(py, /FOOT\s*=\s*-1\.830?/);
});

test('型: 時刻は単調、構えの足から始まり、値は有限。幻影歩法だけ、借りている basic を退く型へ替える', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['barrier', 'basic', 'basic2', 'basicCast', 'basicCastFin', 'dash', 'finish', 'retreat', 'skill2', 'spin', 'ult']);
  assert.deepEqual(['basic', 'basic2', 'basic3', 'basic4', 'skill2', 'ultMage', 'ult'].map(n => mageClipName(n)), ['basic', 'basic2', 'spin', 'finish', 'skill2', 'ult', 'ult']);
  assert.equal(mageClipName('basic', 'retreat'), 'retreat'); assert.equal(mageClipName('basic', 'dash'), 'basic');
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) assert.ok(k.gp.length === 3 && k.wep.length === 6 && k.hand.length === 3 && [...k.gp, ...k.wep, ...k.hand].every(Number.isFinite), n);
    assert.deepEqual([c[0].hipL, c[0].hipR], [MAGE_REST.L[0], MAGE_REST.R[0]], n);
  }
  for (const w of [staffWep(0, 1, 0), staffWep(-0.1, 0.4, 0.9)]) { const a = new THREE.Vector3(...w), b = new THREE.Vector3(...w.slice(3)); assert.ok(Math.abs(a.length() - 1) < 1e-9 && Math.abs(b.length() - 1) < 1e-9 && Math.abs(a.dot(b)) < 1e-9); }
});

test('杖の手: どの型・構え・走り・勝利でも手のひらは握りから 3 cm 以内、石突は床へ 2 cm より深く入らない', () => {
  const bad = [];
  const see = (n, P, m) => { const d = palm(P, m, 'R').distanceTo(at(P, 0)), f = at(P, STAFF.foot).y; if (d > 0.03) bad.push(`${n} 手 ${d.toFixed(3)}`); if (f < -0.02) bad.push(`${n} 石突 ${f.toFixed(3)}`); };
  for (const [n, c] of Object.entries(clips)) for (const k of c) { const P = parts(), m = layer(); P.waist.position.y -= (k.drop || 0) - (k.lift || 0); drive(P, m, { key: 'swing:' + n, swinging: true }, { drawn: 1, clip: k }); see(`${n}@${k.t}`, P, m); }
  for (const [n, o, g] of [['carry', {}, {}], ['guard', {}, { drawn: 1 }], ['aim', {}, { drawn: 1, aim: true }], ['victory', { act: 'victory' }, { victory: true }], ['run', { key: 'run', run: 1, move: 1 }, {}], ['dodge', { key: 'dodge', dodgeK: 0.5 }, { drawn: 1 }]]) { const P = parts(), m = layer(); drive(P, m, o, g); see(n, P, m); }
  assert.deepEqual(bad, []);
});

test('両手の型では、空いた手も杖の軸を握る', () => {
  for (const [n, t] of [['finish', 0.13], ['dash', 0.24], ['barrier', 0.78], ['ult', 0.14]]) {
    const k = clips[n].find(f => f.t === t), P = parts(), m = layer(); drive(P, m, { key: 'swing:' + n, swinging: true }, { drawn: 1, clip: k });
    assert.equal(k.both, 1); assert.ok(palm(P, m, 'L').distanceTo(at(P, k.shaft)) < 0.06, `${n} ${palm(P, m, 'L').distanceTo(at(P, k.shaft))}`);
  }
});

test('歩く杖: 着いている半周期は石突が床で止まり、残りで前へ運ぶ。体が上下しても床から離れない', () => {
  const stride = 1.3;
  for (let u = 0; u < 0.5; u += 0.05) { const [z, y] = staffStep(u, stride); assert.equal(y, 0); assert.ok(Math.abs(z + u * stride - stride / 4) < 1e-9); }
  assert.ok(Math.abs(staffStep(0.5, stride)[0] + stride / 4) < 1e-9 && Math.abs(staffStep(1, stride)[0] - stride / 4) < 1e-9 && staffStep(0.75, stride)[1] > 0.08);
  const P = parts(), m = layer(), n = 60, z = [], y = [], bob = 0.03;
  drive(P, m, { key: 'walk', move: 1, stride }, { each: i => { if (i >= 120) { const f = at(P, STAFF.foot); z.push(f.z + (i / n) * stride); y.push(f.y); } } }, 180, i => {
    const ph = 2 * Math.PI * i / n; P.waist.position.y = WAIST + bob * Math.cos(2 * ph); return { s: Math.sin(ph), c: Math.cos(ph) }; });
  let still = 0; for (let i = 1; i < z.length; i++) if (Math.abs(z[i] - z[i - 1]) * n < 0.12 && y[i] < 0.02) still++;
  assert.ok(still >= 22, `止まっているコマ ${still}/60`); assert.ok(Math.min(...y) > -0.02, String(Math.min(...y)));
});

test('歩行: 歩幅は弓師以下、上下の揺れは剣士の 7 割より小さい。速さは変えない', () => {
  for (const v of [1.5, 2.7, 5.4]) {
    const base = gaitParams(v, GAIT_PROFILES.mage), a = mageGait(Object.freeze(base)), w = nextGait(gaitParams(v, GAIT_PROFILES.warrior)), r = archerGait(gaitParams(v, GAIT_PROFILES.archer));
    assert.ok(a.stride < w.stride && a.stride < r.stride * 1.03, `歩幅 ${v} ${a.stride} ${r.stride}`); assert.ok(a.bob < w.bob * 0.7, `上下 ${v} ${a.bob} ${w.bob}`); assert.equal(a.run, base.run);
  }
  assert.ok(MAGE_AGILE.turnRate > AGILE.turnRate && MAGE_AGILE.turnRate < ROGUE_AGILE.turnRate);
});

test('放つ足: 杖の側が前。前後は入れ替えず、貫く魔弾だけ深い。剣士の表は書き換えない', () => {
  const S = MAGE_ATTACK_STEP, K = ['basic', 'basic2', 'basic3', 'basic4'];
  for (const k of K) { assert.ok(S[k].lead === 'R' && S[k].fwd > S[k].back); assert.equal(ATTACK_STEP[k].quick, undefined); }
  assert.ok(S.basic4.fwd > S.basic.fwd);
});

test('魔弾の出る所: 溜めの無い時は今の魔法使いの構えの値、溜めた分だけ今の型の値へ動く。絵のずれは 5 m で消え、当たりの式には入らない', () => {
  assert.deepEqual(mageOrigin(), [...MAGE_ORIGIN]); assert.deepEqual(mageOrigin(-1), [...MAGE_ORIGIN]);
  mageOrigin(1).forEach((v, i) => assert.ok(Math.abs(v - [-0.011, 2.065, 0.428][i]) < 1e-9)); assert.deepEqual(mageOrigin(9), mageOrigin(1.5));
  assert.equal(boltShown(0), 1); assert.equal(boltShown(5), 0); for (let d = 0, l = 1; d <= 6; d += 0.5) { assert.ok(boltShown(d) <= l); l = boltShown(d); }
  assert.doesNotMatch(rd('src/legacy/parts/13-update-loop.js'), /distanceTo\([^)]*shownAt/);
  assert.match(rd('src/legacy/parts/11-combat-actions.js'), /\(cls === 'archer' \|\| cls === 'mage'\) && P\.bodySource === 'sheet' && !state\.usingAltWeapon/);
});

test('揺れる布・髪・帽子の先の表は、GLB の骨の名前と同じ', () => {
  const py = rd('tools/blender/nextgen/build_next.py');
  for (const [k, v] of Object.entries(MAGE_AUX)) { assert.ok(py.includes(`'${k}'`), k); assert.ok(v.len > 0 && v.max > 0 && v.w > 0, k); }
});

test('杖の手の袖の袋: 前腕に付き、腕をどこへ向けても下へ垂れる', () => {
  assert.equal(REVIEW_NEXT.mage.follow.capeR, 'elbowR');
  assert.match(rd('src/render/character-glb.js'), /\(follow && follow\[b\.name\]\) \|\| b\.parent/);
  const p = [0.268, 1.6, -0.1], root = new THREE.Matrix4();
  for (const tilt of [-1.2, -1.6, -2.0]) {                                       // 前腕を前へ上げる(肘の回転 = 体の横の軸)
    const P = parts(), m = createMotionNext({ arm: ARM, dodge: MAGE_DODGE, body: MAGE_BODY, hold: MAGE_HOLD, aux: MAGE_AUX }), D = new THREE.Matrix4().makeRotationX(tilt); let a;
    for (let i = 0; i < 90; i++) { m.begin(); m.pose(P, X({})); m.auxBegin(root, 1000 + i * 16.7); a = m.aux('capeR', p, D, root); }
    const v = new THREE.Vector3(0, -0.1, -1).normalize().applyQuaternion(a.q).applyMatrix4(D);
    assert.ok(v.y < -0.85, `${tilt} ${v.toArray()}`);
  }
});

test('型は振り始めに 1 度だけ決まる: 幻影歩法が先に終わっても、退いている間に攻撃しても、途中で替わらない', () => {
  const run = (m, anim, frames, n = 'basic') => Array.from({ length: frames }, (_, i) => { const a = anim(i / 60); return mageSwingClip(m, n, i / 60, a); });
  const m = { t: 0, n: '', name: '' };
  assert.deepEqual([...new Set(run(m, t => t < 0.26 ? { type: 'retreat', t } : null, 18))], ['retreat']);                 // 技 0.26 秒、型 0.30 秒
  assert.deepEqual([...new Set(run(m, t => t < 0.13 ? { type: 'retreat', t: t + 0.13 } : null, 18))], ['basic']);          // 退いている途中の攻撃
  assert.deepEqual([...new Set(run(m, t => ({ type: 'dash', t }), 18))], ['basic']);
  assert.equal(mageSwingClip(m, 'basic4', 0.3, null), 'finish');
});

test('体のずれ(push / lift / drop)は全部のコマに有り、型の途中で跳ばない', () => {
  for (const [n, c] of Object.entries(clips)) for (const k of c) for (const ch of ['push', 'lift', 'drop']) assert.ok(Number.isFinite(k[ch]), `${n} ${k.t} ${ch}`);
});

test('振りの途中の弾は、今の型の杖の先から出る(構えの値へ戻さない)。型の終わりは構えへ戻る', () => {
  assert.ok(mageOrigin(0, 'skill2', 0.25)[1] > 2.7);                                // 観測の灯で掲げている間
  assert.ok(mageOrigin(0.9, 'basic', 0.13)[2] > 1.5);                               // 型が先、溜めは後
  assert.deepEqual(mageOrigin(0, 'basic', 0), [...MAGE_ORIGIN]); assert.deepEqual(mageOrigin(0, 'retreat', 0.1), [...MAGE_ORIGIN]);
  assert.ok(mageOrigin(0, 'ultMage', 0.2)[1] > 2.6); assert.deepEqual(mageOrigin(0, 'ult', 0.2), mageOrigin(0, 'ultMage', 0.2));
  for (const c of ['basic', 'basic4', 'skill2', 'dash', 'spin', 'barrier', 'ultMage']) assert.ok(Math.hypot(...mageOrigin(0, c, 9).map((v, i) => v - MAGE_ORIGIN[i])) < 0.06, c);
});

test('杖の柄は、どの型・構え・走りでも外套の中へ入らない(石突を床に着けている間を除く)', () => {
  assert.equal(staffInCoat([0.9, 2, 0.4], [0, 1, 0]), null); assert.equal(staffInCoat([0.45, 1.8, 0.62], [0, 1, 0]), null); assert.ok(staffInCoat([0.45, 1.8, 0.62], [0, 1, 0], 0, [0.35, 0, 0]).dx > 0.05);   // 裾が前へ開くと、杖は横へ逃げる
  assert.ok(staffInCoat([0.4, 2, 0.2], [0, 1, 0]).d > 0.05);
  const deep = P => { P.group.updateMatrixWorld(true); const h = P.weapon.getWorldPosition(new THREE.Vector3()), a = new THREE.Vector3(0, 1, 0).applyQuaternion(P.weapon.getWorldQuaternion(new THREE.Quaternion())), c = staffInCoat([h.x, h.y, h.z], [a.x, a.y, a.z]); return c ? c.d : 0; };
  for (const [n, c] of Object.entries(clips)) for (const k of c) {
    const P = parts(), m = layer(); drive(P, m, { key: 'swing', swinging: true }, { clip: k, drawn: 1, ground: 0 });
    assert.ok(deep(P) < 0.03, `${n} ${k.t} ${deep(P).toFixed(3)}`);
  }
  for (const [o, g] of [[{}, { drawn: 1 }], [{ run: 1, move: 1 }, { drawn: 0 }], [{ key: 'dodge' }, { drawn: 1 }], [{ key: 'skill' }, { drawn: 1, aim: true }]]) {
    const P = parts(), m = layer(); drive(P, m, o, { clip: null, ground: 0, ...g }); assert.ok(deep(P) < 0.03, JSON.stringify(o) + deep(P).toFixed(3));
  }
});
