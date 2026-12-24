// CHARACTER-REBUILD-NEXT 鷹の目: 大弓の動き(core/motion-next-hawkeye.js)、背中に納める・鷹の止まる左腕(render/motion-next.js gripBow)、姿の登録(REVIEW_JOBS.hawkEye)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from 'three';
import { ARCHER_AGILE, archerGait } from '../../src/core/motion-next-archer.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { HAWKEYE_AGILE, HAWKEYE_ARM as ARM, HAWKEYE_ATTACK_STEP, HAWKEYE_AUX, HAWKEYE_BODY, HAWKEYE_BOW, HAWKEYE_DODGE, HAWKEYE_HOLD, HAWKEYE_REST, buildHawkeyeClips, hawkeyeClipName, hawkeyeGait } from '../../src/core/motion-next-hawkeye.js';
import { REVIEW_JOBS, REVIEW_NEXT, jobLookOn, reviewCostumeDef } from '../../src/core/character-costume.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { bodyRowProblems, makeSheetRowFor } from '../../src/core/body-proportion.js';
import { checkRigJoints, rigRestPositions } from '../../src/core/character-rig.js';

const rd = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const NEXT = '?dev=1&body=sheet&costume=next', D = REVIEW_JOBS.hawkEye;
const clips = buildHawkeyeClips({ waist: [0.1, 0.3, 0], wep: [0, 1, 0, 0, 0, -1], drop: 0.05, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 });
const ROW = makeSheetRowFor('hawkeye'), REST = rigRestPositions(ROW), WAIST = REST.waist[1];
function parts(){
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if(parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, WAIST, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0); P.weapon = o(P.waist, 0.3, 0, 0.1);
  for(const [s, k] of [['L', -1], ['R', 1]]){
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, REST.shoulderR[1] - WAIST, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: HAWKEYE_DODGE, body: HAWKEYE_BODY, hold: HAWKEYE_HOLD, aux: HAWKEYE_AUX, bow: HAWKEYE_BOW });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4()), q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};
const pose = (P, m, x, g, waist) => { m.begin(); P.waist.rotation.set(...(waist || [0.02, 0, 0])); m.pose(P, X(x)); return m.gripBow(Object.assign({ dt: 1 / 60, drawn: 1, clip: null, aim: false, draw: 0, victory: false, act: null, perchFree: 0 }, g)); };

test('体と弓の数値は Blender と一致', () => {
  assert.deepEqual(bodyRowProblems(ROW), []);
  const spec = JSON.parse(rd('tools/blender/specs/rig_hawkeye_sheet.json')).bones.filter(b => REST[b.name]); assert.ok(spec.length >= 15);
  for(const b of spec) assert.ok(Math.hypot(...REST[b.name].map((x, i) => x - b.head[i])) < 0.002, b.name);
  const m = rd('tools/blender/nextgen/hawkeye.py').match(/TIP = \{'up': \(([^)]+)\), 'down': \(([^)]+)\)\}/).slice(1).map(t => t.split(',').map(Number));
  assert.deepEqual(m, [[...HAWKEYE_BOW.up], [...HAWKEYE_BOW.down]]);
});

test('姿の登録: 通常プレイの姿(DEC-067 N-52)。dev=1 の時だけ、ほかの姿を選ぶ URL で今までの体', () => {
  for(const q of ['', undefined, '?costume=old', '?dev=1', '?dev=1&costume=next', NEXT]){ assert.equal(jobLookOn(q, 'hawkEye'), true, String(q)); assert.equal(reviewCostumeDef(q, 'archer', 'hawkEye'), D, String(q)); }
  for(const q of ['?dev=1&costume=old', '?dev=1&costume=legacy', '?dev=1&body=sheet']){ assert.equal(jobLookOn(q, 'hawkEye'), false, q); assert.equal(reviewCostumeDef(q, 'archer', 'hawkEye'), null, q); }
  assert.equal(reviewCostumeDef(NEXT, 'archer', null), REVIEW_NEXT.archer);
  assert.ok(D.status === 'ready' && D.url.startsWith('models/') && D.source.startsWith('public/') && !rd('vite.config.js').includes('hawkeye_next'));   // 公開版に含める
});

test('GLB: 版・容量・骨・上限・弓と鷹の節', () => {
  const buf = fs.readFileSync(new URL('../../' + D.source, import.meta.url));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), D.version); assert.equal(buf.length, D.bytes); assert.ok(buf.length <= D.budget.bytes);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const tris = re => json.meshes.filter(m => re.test(m.name)).reduce((n, m) => n + m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0), 0);
  assert.ok(tris(/^(?!.*_LOD)/) <= D.budget.tris && tris(/_LOD1$/) <= D.budget.lod1Tris && tris(/_LOD2$/) <= D.budget.lod2Tris);
  assert.ok(json.materials.length <= D.budget.materials && json.meshes.length <= D.budget.meshes, `${json.materials.length} ${json.meshes.length}`);
  for(const s of json.skins){ const r = checkRigJoints(s.joints.map(j => json.nodes[j].name)); assert.ok(r.ok, JSON.stringify(r)); }
  for(const n of [D.weaponNode, D.arrowNode, ...D.extraNodes]) assert.ok(json.nodes.some(x => x.name === n), n);
});

test('型: 時刻は単調、値は有限。4 段は別の名前の型へ、鷹襲(skill2)は弓を引かない', () => {
  for(const n of ['basic', 'basic2', 'basic3', 'basic4', 'skill2', 'dash', 'retreat', 'barrier', 'ultHold', 'ultRelease']) assert.ok(clips[hawkeyeClipName(n)], n);
  for(const [n, c] of Object.entries(clips)){
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    for(let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for(const k of c) assert.ok([...k.gp, ...k.wep, ...k.waist].every(Number.isFinite), n);
  }
  assert.ok(clips.skill2.every(k => !(k.draw > 0)));
});

test('弓の手: 抜いている間は、どの型でも弓の手のひらが握りから 3 cm 以内', () => {
  const bad = [];
  const see = (n, x, k) => { const P = parts(), m = layer(); pose(P, m, x, { clip: k || null }, k && k.waist); const d = palm(P, m, 'R').distanceTo(P.weapon.getWorldPosition(new THREE.Vector3())); if(!(d < 0.03)) bad.push(`${n} ${d.toFixed(3)}`); };
  for(const [n, c] of Object.entries(clips)) for(const k of c) see(`${n}@${k.t}`, { key: 'swing', swinging: true }, k);
  see('stance', {}); for(const s of [-1, 0, 1]) see('run ' + s, { key: 'run', run: 1, move: 1, s });
  assert.deepEqual(bad, []);
});

test('納めた弓は背中。左の前腕は体の前へ上がり(鷹の止まり木)、鷹が飛んでいる間は下がる。矢は出ない', () => {
  const at = perchFree => { const P = parts(), m = layer(); let out; for(let i = 0; i < 80; i++) out = pose(P, m, { drawn: 0 }, { drawn: 0, perchFree }); P.group.updateMatrixWorld(true); return { bow: P.weapon.getWorldPosition(new THREE.Vector3()), hand: palm(P, m, 'R'), out }; };
  const sit = at(0), fly = at(1);
  assert.ok(sit.bow.z < -0.15 && sit.bow.y > 1.4, sit.bow.toArray().join()); assert.equal(sit.out.arrow.visible, false);
  assert.ok(sit.hand.y > WAIST + 0.1 && sit.hand.z > 0.15); assert.ok(fly.hand.y < sit.hand.y - 0.25, `${fly.hand.y} ${sit.hand.y}`);
});

test('抜く・納める: 途中も弓は飛ばない(1 コマ 25 cm 以内)', () => {
  const P = parts(), m = layer(), p = new THREE.Vector3(), q = new THREE.Vector3(); let worst = 0;
  for(let i = 0; i < 30; i++) pose(P, m, { drawn: 0 }, { drawn: 0 });
  P.weapon.getWorldPosition(p);
  for(const dir of [1, -1]) for(let i = 0; i <= 27; i++){ const k = i / 27, u = dir > 0 ? k : 1 - k; pose(P, m, { drawn: u }, { drawn: u }); P.group.updateMatrixWorld(true); P.weapon.getWorldPosition(q); worst = Math.max(worst, q.distanceTo(p)); p.copy(q); }
  assert.ok(worst < 0.25, String(worst));
});

test('足: 弓の手の側が前で踏み替えない。向き直りは弓師より少し落ち着き、歩幅は同じか広い。走る速さは変えない', () => {
  for(const k of ['basic', 'basic2', 'basic3', 'basic4']) assert.ok(HAWKEYE_ATTACK_STEP[k].lead === 'R' && HAWKEYE_ATTACK_STEP[k].fwd > HAWKEYE_ATTACK_STEP[k].back, k);
  assert.ok(HAWKEYE_REST.L[0] > 0 && HAWKEYE_REST.R[0] < 0);
  const g = Object.freeze(gaitParams(5.4, GAIT_PROFILES.archer)), a = hawkeyeGait(g), b = archerGait(g); assert.equal(a.run, g.run); assert.ok(a.stride >= b.stride, `${a.stride} ${b.stride}`);
  assert.ok(HAWKEYE_AGILE.turnRate <= ARCHER_AGILE.turnRate && HAWKEYE_AGILE.turnRate > 20, `${HAWKEYE_AGILE.turnRate} ${ARCHER_AGILE.turnRate}`);
});
