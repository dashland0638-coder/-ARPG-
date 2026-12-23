// CHARACTER-REBUILD-NEXT 戦騎士: 左の前腕に盾、右手に長剣の動き(core/motion-next-warknight.js)と、その手(render/motion-next.js gripShield)、上位職の新しい姿の登録(REVIEW_JOBS)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from 'three';
import { AGILE, ATTACK_STEP, nextGait } from '../../src/core/motion-next.js';
import { ROGUE_AGILE } from '../../src/core/motion-next-rogue.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { KNIGHT_AGILE, KNIGHT_ARM as ARM, KNIGHT_ATTACK_STEP, KNIGHT_AUX, KNIGHT_BODY, KNIGHT_DODGE, KNIGHT_DRAW, KNIGHT_HOLD, KNIGHT_REST, KNIGHT_SHEATH, buildKnightClips, knightClipName, knightGait } from '../../src/core/motion-next-warknight.js';
import { REVIEW_JOBS, REVIEW_NEXT, jobLookOn, reviewCostumeDef } from '../../src/core/character-costume.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { bodyRowProblems, makeSheetRowFor } from '../../src/core/body-proportion.js';
import { checkRigJoints, rigRestPositions } from '../../src/core/character-rig.js';

const rd = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const NEXT = '?dev=1&body=sheet&costume=next', D = REVIEW_JOBS.battleKnight;
const clips = buildKnightClips({ waist: [0.1, 0.3, 0], drop: 0.05, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 });
const ROW = makeSheetRowFor('warknight'), REST = rigRestPositions(ROW), WAIST = REST.waist[1];
function parts(){
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if(parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, WAIST, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0);
  P.weapon = o(P.waist, 0.3, 0, 0.1); P.shield = o(P.waist, 0.4, 0, 0.1);
  for(const [s, k] of [['L', -1], ['R', 1]]){
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, ARM.shoulderY, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: KNIGHT_DODGE, body: KNIGHT_BODY, hold: KNIGHT_HOLD, sheath: KNIGHT_SHEATH, draw: KNIGHT_DRAW });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, c: 0, stride: 1.3, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};
const drive = (P, m, o, g, n = 40) => { for(let i = 0; i < n; i++){ m.begin(); P.waist.rotation.set(...(g.clip ? g.clip.waist : [0.02, (o.key === 'stance' && g.drawn === 1) ? -0.46 : 0, 0])); m.pose(P, X(o)); m.gripShield(Object.assign({ dt: 1 / 60, drawn: 1, root: P.group, clip: null, aim: false, victory: false, act: null }, g)); } };

test('戦騎士の体: 整合の条件を満たし、Blender の骨の表・腕の表・鞘の数値と一致', () => {
  assert.deepEqual(bodyRowProblems(ROW), []);
  const spec = JSON.parse(rd('tools/blender/specs/rig_warknight_sheet.json')).bones.filter(b => REST[b.name]);
  assert.ok(spec.length >= 15);
  for(const b of spec) assert.ok(Math.hypot(...REST[b.name].map((x, i) => x - b.head[i])) < 0.002, 'spec ' + b.name);
  assert.ok(Math.abs(REST.shoulderR[0] - ARM.shoulderX) < 2e-3 && Math.abs(REST.shoulderR[1] - REST.elbowR[1] - ARM.upper) < 2e-3);
  const py = rd('tools/blender/nextgen/warknight.py');
  const v = [...py.match(/SHEATH_A, SHEATH_B, SHEATH_FACE = np\.array\(\[([^\]]+)\]\), np\.array\(\[([^\]]+)\]\), np\.array\(\[([^\]]+)\]\)/)].slice(1).map(t => t.split(',').map(Number));
  assert.deepEqual(v, [KNIGHT_SHEATH.a, KNIGHT_SHEATH.b, KNIGHT_SHEATH.face].map(a => [...a]));
  assert.deepEqual(py.match(/SWORD_ORIGIN, SWORD_GUARD, SHEATH_THROAT = ([\d.]+), ([\d.]+), ([\d.]+)/).slice(1).map(Number), [KNIGHT_SHEATH.origin, KNIGHT_SHEATH.guard, KNIGHT_SHEATH.throat]);
});

test('姿の登録: 採用前は比較の URL の時だけ。通常プレイの戦騎士は今の姿のまま、ほかの上位職は変わらない', () => {
  for(const s of ['', undefined, '?dev=1', '?costume=next', '?dev=1&costume=next', '?dev=1&costume=old', '?dev=1&body=sheet']){ assert.equal(jobLookOn(s, 'battleKnight'), false, String(s)); assert.equal(reviewCostumeDef(s, 'warrior', 'battleKnight'), null, String(s)); }
  assert.equal(jobLookOn(NEXT, 'battleKnight'), true);
  assert.equal(reviewCostumeDef(NEXT, 'warrior', 'battleKnight'), D);
  assert.equal(reviewCostumeDef(NEXT, 'warrior', null), REVIEW_NEXT.warrior);
  assert.equal(reviewCostumeDef(NEXT, 'warrior'), REVIEW_NEXT.warrior);
  for(const j of ['berserker', 'archmage', 'hawkEye']) assert.equal(jobLookOn(NEXT, j), false, j);
  assert.ok(D.url.startsWith('dev-review/') && !D.source.startsWith('public/'));   // 採用までは公開版に含めない
});

test('GLB: 版・容量・骨・上限', () => {
  const buf = fs.readFileSync(new URL('../../' + D.source, import.meta.url));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), D.version); assert.equal(buf.length, D.bytes); assert.ok(buf.length <= D.budget.bytes);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const tris = re => json.meshes.filter(m => re.test(m.name)).reduce((n, m) => n + m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0), 0);
  assert.ok(tris(/^(?!.*_LOD)/) <= D.budget.tris && tris(/_LOD1$/) <= D.budget.lod1Tris && tris(/_LOD2$/) <= D.budget.lod2Tris);
  assert.ok(json.materials.length <= D.budget.materials && json.meshes.length <= D.budget.meshes);
  for(const s of json.skins){ const r = checkRigJoints(s.joints.map(j => json.nodes[j].name)); assert.ok(r.ok, JSON.stringify(r)); }
  const names = json.nodes.map(n => n.name);
  for(const n of [D.weaponNode, D.offhandNode]) assert.ok(names.some(x => x && x.startsWith(n)), n);
  assert.ok(json.nodes.some(n => n.extras && n.extras.sf_costume === D.id));
});

test('型: 時刻は単調、構えの足から始まり、値は有限。当たりの時刻(0.45、必殺 0.40、砕く 0.32)で刃が前へ出ている', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['barrier', 'basic', 'basic2', 'crushSlash', 'cut', 'dash', 'finish', 'rise', 'skill2', 'ultBattleKnight']);
  for(const n of ['basic', 'basic2', 'basic3', 'basic4', 'spin', 'retreat', 'dash', 'skill2', 'crushSlash', 'barrier', 'ultBattleKnight', '未知']) assert.ok(clips[knightClipName(n)], n);
  for(const [n, c] of Object.entries(clips)){
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    for(let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for(const k of c){
      assert.ok(k.gp.length === 3 && k.wep.length === 6 && k.sp.length === 3 && k.sw.length === 6 && [...k.gp, ...k.wep, ...k.sp, ...k.sw].every(Number.isFinite), n);
      assert.ok(k.sp[2] > -0.01 && k.sp[0] > k.gp[0], `${n} ${k.t} 盾は体の前・左`);
    }
    assert.deepEqual([c[0].hipL, c[0].hipR], [KNIGHT_REST.L[0], KNIGHT_REST.R[0]], n);
  }
  for(const [n, t] of [['basic', 0.44], ['basic2', 0.45], ['cut', 0.45], ['finish', 0.45], ['ultBattleKnight', 0.40], ['crushSlash', 0.32]]){ const k = clips[n].find(f => f.t === t); assert.ok(k && k.gp[2] > 0.6 && k.wep[2] > 0.95, n); }
});

test('剣と盾の手: どの型・構え・走り・回避・勝利でも、手のひらは握りから 4 cm 以内', () => {
  const bad = [];
  const see = (n, P, m, sword = true) => { P.group.updateMatrixWorld(true);
    const a = sword ? palm(P, m, 'L').distanceTo(P.weapon.getWorldPosition(new THREE.Vector3())) : 0, b = palm(P, m, 'R').distanceTo(P.shield.getWorldPosition(new THREE.Vector3()));
    if(a > 0.04) bad.push(`${n} 剣 ${a.toFixed(3)}`); if(b > 0.04) bad.push(`${n} 盾 ${b.toFixed(3)}`); };
  for(const [n, c] of Object.entries(clips)) for(const k of c){ const P = parts(), m = layer(); drive(P, m, { key: 'swing:' + n, swinging: true }, { clip: k }); see(`${n}@${k.t}`, P, m); }
  for(const [n, o, g, sw] of [['guard', {}, {}, 1], ['carry', {}, { drawn: 0 }, 0], ['run', { key: 'run', run: 1, move: 1 }, {}, 1], ['dodge', { key: 'dodge', dodgeK: 0.6 }, {}, 1], ['victory', { act: 'victory' }, { victory: true }, 1], ['aim', {}, { aim: true }, 1]]){ const P = parts(), m = layer(); drive(P, m, o, g); see(n, P, m, !!sw); }
  assert.deepEqual(bad, []);
});

test('足: 盾の側が前のまま踏み替えず、4 段目だけ深い。剣士の表は書き換えない', () => {
  for(const k of ['basic', 'basic2', 'basic3', 'basic4']){ const S = KNIGHT_ATTACK_STEP[k]; assert.ok(S.lead === 'R' && S.fwd > S.back, k); assert.notEqual(S, ATTACK_STEP[k]); }
  assert.ok(KNIGHT_ATTACK_STEP.basic4.fwd > KNIGHT_ATTACK_STEP.basic.fwd * 1.5);
});

test('重さ: 走りの接地は剣士より長く、上下は小さい。向き直りは剣士・盗賊よりゆっくり。速さの値は変えない', () => {
  for(const v of [2.7, 5.4]){
    const g = Object.freeze(gaitParams(v, GAIT_PROFILES.warrior)), a = knightGait(g), w = nextGait(g);
    assert.ok(a.stance > w.stance, `接地 ${v} ${a.stance} ${w.stance}`); assert.ok(a.stride > w.stride, `歩幅 ${v}`); assert.equal(a.run, g.run);
  }
  assert.ok(KNIGHT_AGILE.turnRate < AGILE.turnRate && AGILE.turnRate < ROGUE_AGILE.turnRate);
});

test('揺れる布の表は GLB の骨の名前と同じ。動きの表は状態を書かない', () => {
  const py = rd('tools/blender/nextgen/build_next.py');
  for(const [k, v] of Object.entries(KNIGHT_AUX)){ assert.ok(py.includes(`'${k}'`), k); assert.ok(v.len > 0 && v.max > 0 && v.w > 0, k); }
  assert.ok(!/\bstate\.\w+\s*(=|\+=|-=)[^=]/.test(rd('src/core/motion-next-warknight.js')));
});

test('鞘は自分では揺れず、覆っている左(+x)の裾の点を追う(外套を抜けない)', () => {
  const m = createMotionNext({ arm: ARM, dodge: KNIGHT_DODGE, body: KNIGHT_BODY, hold: KNIGHT_HOLD, aux: KNIGHT_AUX, sheath: KNIGHT_SHEATH, draw: KNIGHT_DRAW });
  const root = new THREE.Matrix4(), I = new THREE.Matrix4(), U = KNIGHT_AUX.sheath.under, at = new THREE.Vector3(...U.at);
  assert.ok(U.at[0] > 0 && KNIGHT_SHEATH.b[0] > 0); assert.deepEqual(Object.keys(U.by), ['clothFR', 'clothBR']);   // この骨組みの R は +x = 体の左
  for(const lift of [-0.7, 0, 0.6]){                                 // 左の脚を前へ / そのまま / 後ろへ
    m.reset();
    const pv = [0.1687, 1.2844, 0], D = new THREE.Matrix4().makeTranslation(...pv).multiply(new THREE.Matrix4().makeRotationX(lift)).multiply(new THREE.Matrix4().makeTranslation(...pv.map(v => -v)));
    const P = parts(), rest = { clothFR: [0.1, 1.5, 0.13], clothBR: [0.1, 1.5, -0.14] }, q = {};
    for(let i = 0; i < 120; i++){
      m.begin(); m.pose(P, X({})); P.legL.rotation.x = P.legR.rotation.x = lift; m.auxBegin(root, 1000 + i * 16.7);
      for(const n in rest) q[n] = m.aux(n, rest[n], D, root).q.clone();
      q.s = m.aux('sheath', KNIGHT_SHEATH.pivot, I, root).q.clone();
    }
    const cloth = new THREE.Vector3(); let left = 1;
    for(const n in U.by){ const r = new THREE.Vector3(...rest[n]); cloth.addScaledVector(at.clone().sub(r).applyQuaternion(q[n]).add(r).applyMatrix4(D), U.by[n]); left -= U.by[n]; }
    cloth.addScaledVector(at, left);
    const v = new THREE.Vector3(...KNIGHT_SHEATH.pivot), dir = at.clone().sub(v).applyQuaternion(q.s).normalize();
    assert.ok(dir.angleTo(cloth.sub(v).normalize()) < 1e-3, `lift ${lift}`);
    if(lift > 0) assert.ok(q.s.angleTo(new THREE.Quaternion()) > 0.05, `脚と一緒に動く: ${lift}`);
  }
});
