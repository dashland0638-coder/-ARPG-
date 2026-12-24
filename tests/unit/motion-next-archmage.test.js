// CHARACTER-REBUILD-NEXT 魔導士: 左手の本と右の素手(core/motion-next-archmage.js)と、本の手(render/motion-next.js gripBook)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { MAGE_REST, mageGait, mageOrigin } from '../../src/core/motion-next-mage.js';
import { ARCHMAGE_ARM as ARM, ARCHMAGE_AUX, ARCHMAGE_BODY, ARCHMAGE_DODGE, ARCHMAGE_HOLD, ARCHMAGE_ORIGIN, BOOK, archmageClipName, archmageGait, archmageOrigin, bookWep, buildArchmageClips, idlePage, openWep } from '../../src/core/motion-next-archmage.js';
import { REVIEW_JOBS, REVIEW_NEXT, jobLookOn, reviewCostumeDef } from '../../src/core/character-costume.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { bodyRowProblems, makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

const rd = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const clips = buildArchmageClips({ waist: [0.1, 0.3, 0], wep: [0, 1, 0, 0, 0, -1], drop: 0.05, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 });
const ROW = makeSheetRowFor('archmage'), REST = rigRestPositions(ROW), WAIST = REST.waist[1];
function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, WAIST, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0); P.weapon = o(P.waist, 0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, ARM.shoulderY, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: ARCHMAGE_DODGE, body: ARCHMAGE_BODY, hold: ARCHMAGE_HOLD });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, c: 0, stride: 1.3, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4()), q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};
const at = (P, x, y, z) => { P.group.updateMatrixWorld(true); return P.weapon.localToWorld(new THREE.Vector3(x, y, z)); };
function drive(P, m, o, g, n = 60, each = null) {
  let out; for (let i = 0; i < n; i++) { const u = typeof g.drawn === 'function' ? g.drawn(i) : g.drawn ?? 1; m.begin(); P.waist.rotation.set(...(g.clip ? g.clip.waist : [0.02, 0, 0])); m.pose(P, X({ ...o, drawn: u })); out = m.gripBook({ dt: 1 / 60, clip: null, aim: false, victory: false, act: null, ...g, drawn: u }); if (each) each(i, out, u); }
  return out;
}
const unitPair = w => { const a = new THREE.Vector3(...w), b = new THREE.Vector3(...w.slice(3)); return Math.abs(a.length() - 1) < 1e-6 && Math.abs(b.length() - 1) < 1e-6 && Math.abs(a.dot(b)) < 1e-6; };

test('設定画の行は整合の条件を満たし、Blender の骨の表と一致。本の寸法は Blender と同じ', () => {
  assert.deepEqual(bodyRowProblems(ROW), []);
  const spec = JSON.parse(rd('tools/blender/specs/rig_archmage_sheet.json')).bones.filter(b => REST[b.name]);
  assert.ok(spec.length >= 15); for (const b of spec) assert.ok(Math.hypot(...REST[b.name].map((x, i) => x - b.head[i])) < 0.002, b.name);
  assert.match(rd('tools/blender/nextgen/archmage.py'), new RegExp(`BOOK = dict\\(w=${String(BOOK.w).slice(1)}, h=${String(BOOK.h).slice(1)}, t=\\.050\\)`));
});

test('型: 時刻は単調、構えの足から始まり、値は有限。必殺技の名前(天変異変)と、借り物の退く型も当たる', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['barrier', 'basic', 'basic2', 'basicCast', 'basicCastFin', 'dash', 'finish', 'retreat', 'skill2', 'spin', 'ult']);
  assert.deepEqual(['basic', 'basic3', 'basic4', 'ultArchmage', 'ult'].map(n => archmageClipName(n)), ['basic', 'spin', 'finish', 'ult', 'ult']); assert.equal(archmageClipName('basic', 'retreat'), 'retreat');
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1); assert.deepEqual([c[0].hipL, c[0].hipR], [MAGE_REST.L[0], MAGE_REST.R[0]], n);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) { assert.ok([...k.gp, ...k.wep, ...k.hand, ...k.blade, k.open, k.page].every(Number.isFinite) && k.blade.length === 3, n); assert.ok(unitPair(k.wep), n); assert.ok(k.blade[0] > 0.2, n + ' 右手の向きは途中で裏返らない'); }
    assert.ok(c[0].page < 0.05 && c.at(-1).page > 0.98, n + ' 頁は寝た所から始まり、寝た所で終わる');
  }
  for (const w of [bookWep([0, 1, 0], [1, 0.3, 0]), openWep(0.4, -0.1)]) assert.ok(unitPair(w));
});

test('本の手: どの型・構え・歩き・走り・勝利でも、左の手のひらは本の背から離れない。開いた本は上を向く', () => {
  const bad = [];
  const see = (n, P, m, out) => {
    const under = Math.min(1, Math.max(0, (out.open - 0.15) / 0.6)), d = palm(P, m, 'R').distanceTo(at(P, -0.012 - 0.032 * under * under * (3 - 2 * under), -0.035 - 0.130 * under * under * (3 - 2 * under), 0)); if (d > 0.03) bad.push(`${n} 手 ${d.toFixed(3)}`);
    if (out.open > 0.9) { const up = new THREE.Vector3(1, 0, 0).applyQuaternion(P.weapon.getWorldQuaternion(new THREE.Quaternion())); if (up.y < 0.4) bad.push(`${n} 頁の面 ${up.y.toFixed(2)}`); }
  };
  for (const [n, c] of Object.entries(clips)) for (const k of c) { const P = parts(), m = layer(); see(`${n}@${k.t}`, P, m, drive(P, m, { key: 'swing:' + n, swinging: true }, { clip: k })); }
  for (const [n, o, g] of [['guard', {}, {}], ['aim', {}, { aim: true }], ['victory', { act: 'victory' }, { victory: true }], ['walk', { key: 'walk', move: 1 }, {}], ['run', { key: 'run', run: 1, move: 1 }, {}], ['dodge', { key: 'dodge', dodgeK: 0.5 }, {}]]) { const P = parts(), m = layer(); see(n, P, m, drive(P, m, o, g)); }
  assert.deepEqual(bad, []);
});

test('右の素手: 型の決めた所へ届き、放つ瞬間は手のひらが相手を向く', () => {
  for (const [n, t] of [['basic', 0], ['basic', 0.18], ['finish', 0.15], ['dash', 0.24], ['barrier', 0.12], ['ult', 0.34]]) {
    const k = clips[n].find(f => f.t === t), P = parts(), m = layer(); drive(P, m, { key: 'swing:' + n, swinging: true }, { clip: k });
    const h = palm(P, m, 'L').sub(P.waist.position), d = h.distanceTo(new THREE.Vector3(...k.hand)); assert.ok(d < 0.09, `${n}@${t} ${d.toFixed(3)}`);
    if (n !== 'ult') { const w = m.aux('handL', [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4()), f = new THREE.Vector3(1, 0, 0).applyQuaternion(P.elbowL.getWorldQuaternion(new THREE.Quaternion()).multiply(w.q)); assert.ok(f.z > 0.45, `${n}@${t} 手のひら ${f.z.toFixed(2)}`); }
  }
});

test('腰の本: 納めている間は閉じて右の前。抜き差しは 1 コマに 14 cm より大きく動かず、手から手へ渡る間は閉じている', () => {
  const P = parts(), m = layer(); let last = null, max = 0, early = 0, late = 0; const o = drive(P, m, {}, { drawn: 0 }); const p = P.weapon.position;
  assert.ok(o.open < 0.01 && p.x < -0.2 && p.y < -0.15 && p.z > 0.25);
  for (const dir of [1, -1]) drive(P, m, {}, { drawn: i => Math.max(0, Math.min(1, dir > 0 ? i / 12 : 1 - i / 14)) }, 40, (i, out, u) => { const q = P.weapon.position.clone(); if (last) max = Math.max(max, q.distanceTo(last)); last = q; if (u < 0.5) early = Math.max(early, dir > 0 ? out.open : 0); if (dir < 0 && i > 34) late = Math.max(late, out.open); });
  assert.ok(max < 0.14, `1 コマ ${max.toFixed(3)}`); assert.ok(early < 0.1); assert.ok(late < 0.02);
});

test('魔弾の出る所: 溜めの無い時は今までの魔導士の構えの値。魔法使いの値とは別', () => {
  assert.deepEqual(archmageOrigin(), [...ARCHMAGE_ORIGIN]); assert.deepEqual(archmageOrigin(9), archmageOrigin(1.2)); assert.ok(archmageOrigin()[1] - mageOrigin()[1] > 0.1);
  for (const c of ['basic', 'basic4', 'skill2', 'dash', 'spin', 'barrier', 'ult', 'ultArchmage']) { const v = archmageOrigin(0, c, 0.1); assert.ok(v.every(Number.isFinite) && v.some((x, i) => Math.abs(x - ARCHMAGE_ORIGIN[i]) > 1e-3), c); }
  assert.match(rd('src/legacy/parts/11-combat-actions.js'), /state\.job === 'archmage' \? archmageOrigin : mageOrigin/);
});

test('歩行: 魔法使いより歩幅が細かく、上下の揺れが小さい。速さは変えない。待機の頁は 7 秒に 1 枚', () => {
  for (const v of [1.5, 2.7, 5.4]) { const g = Object.freeze(gaitParams(v, GAIT_PROFILES.archmage)), a = archmageGait(g), b = mageGait(g); assert.ok(a.stride < b.stride && a.bob < b.bob && a.run === g.run); }
  assert.equal(idlePage(0), 0); assert.equal(idlePage(3), 1); assert.ok(idlePage(7.45) > 0.3 && idlePage(7.45) < 0.7);
});

test('姿の登録: 通常プレイの姿(DEC-067 N-54)。dev=1 の時だけ、ほかの姿を選ぶ URL で今までの体', () => {
  const NEXT = '?dev=1&body=sheet&costume=next', D = REVIEW_JOBS.archmage;
  for (const q of ['', undefined, '?costume=old', '?dev=1', '?dev=1&costume=next', NEXT]) { assert.equal(jobLookOn(q, 'archmage'), true, String(q)); assert.equal(reviewCostumeDef(q, 'mage', 'archmage'), D, String(q)); }
  for (const q of ['?dev=1&costume=old', '?dev=1&costume=legacy', '?dev=1&body=sheet']) { assert.equal(jobLookOn(q, 'archmage'), false, q); assert.equal(reviewCostumeDef(q, 'mage', 'archmage'), null, q); }
  assert.equal(reviewCostumeDef(NEXT, 'mage', null), REVIEW_NEXT.mage);
  assert.ok(D.status === 'ready' && D.url.startsWith('models/') && D.source.startsWith('public/') && !rd('vite.config.js').includes('archmage_next'));   // 公開版に含める
  const py = rd('tools/blender/nextgen/build_next.py'), am = rd('tools/blender/nextgen/archmage.py');
  for (const k of Object.keys(ARCHMAGE_AUX)) assert.ok(py.includes(`'${k}'`), k);
  for (const n of [D.weaponNode, ...D.extraNodes]) assert.ok(am.includes(`'${n}'`), n);
});
