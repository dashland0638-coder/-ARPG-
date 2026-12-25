// CHARACTER-REBUILD-NEXT 影の旅人: 武器の無い両手の動き(core/motion-next-wanderer.js)と、その手(render/motion-next.js gripHands)、姿の登録(REVIEW_CHARS)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { nextGait } from '../../src/core/motion-next.js';
import { WANDERER_ARM as ARM, WANDERER_AUX, WANDERER_BODY, WANDERER_DODGE_NEXT, WANDERER_HOLD, buildWandererNextClips, wandererClipName, wandererGait } from '../../src/core/motion-next-wanderer.js';
import { buildWandererClips, WANDERER_CLIP_CONTACT, WANDERER_GRAB_CLOSE_FRAC, WANDERER_STANCE } from '../../src/core/wanderer-style.js';
import { REVIEW_CHARS, charLookDef } from '../../src/core/character-costume.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

const rd = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const WANDERER_CLIPS = buildWandererClips(WANDERER_STANCE), clips = buildWandererNextClips(WANDERER_STANCE), REST = rigRestPositions(makeSheetRowFor('wanderer')), WAIST = REST.waist[1];
const SH = [REST.shoulderR[0], REST.shoulderR[1] - WAIST];
function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, WAIST, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0); P.weapon = o(P.waist, 0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, SH[0] * k, SH[1], 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, c: 0, stride: 1.3, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const wristOf = (P, s) => { P.group.updateMatrixWorld(true); return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).sub(new THREE.Vector3(0, WAIST, 0)); };

test('型: 今の型の一覧がすべてあり、当たる瞬間に大きな姿勢のコマが来る(影の手の時刻は変えない)', () => {
  for (/* hold = 溜め: 型ではなく WANDERER_HOLD.aim */ const n of Object.keys(WANDERER_CLIPS).filter(k => Array.isArray(WANDERER_CLIPS[k]) && k !== 'hold')) {
    const c = clips[wandererClipName(n)]; assert.ok(c, n);
    assert.equal(c[0].t, 0); assert.equal(c[c.length - 1].t, 1);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    const key = wandererClipName(n);
    if (WANDERER_CLIP_CONTACT[key]) assert.ok(c.some(f => f.t === WANDERER_CLIP_CONTACT[key]), n);
    for (const f of c) for (const k of ['hL', 'bL', 'hR', 'bR']) { assert.equal(f[k].length, 3, n + k); assert.ok(f[k].every(Number.isFinite)); }
  }
  assert.ok(clips.basic3.some(f => f.t === WANDERER_GRAB_CLOSE_FRAC));
});

test('手: 腕の届く所だけ。胴の中へは入れない', () => {
  const all = Object.values(clips).flat().concat(Object.values(WANDERER_HOLD));
  for (const f of all) for (const [k, s] of [['hL', -1], ['hR', 1]]) {
    const h = new THREE.Vector3(...f[k]), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(f.waist || [0, 0, 0])));   // 腰のひねり・前傾で肩も回る
    const d = h.distanceTo(new THREE.Vector3(SH[0] * s, SH[1], 0).applyQuaternion(q)), b = h.clone().applyQuaternion(q.invert());
    assert.ok(d < ARM.upper + ARM.fore + 0.17, `${k} ${f[k]} 届かない ${d.toFixed(2)}`);
    assert.ok(b.z > 0.24 || b.z < -0.24 || Math.abs(b.x) > 0.27 || b.y > 0.62, `${k} ${f[k]} 胴の中 ${b.toArray().map(v => v.toFixed(2))}`);
  }
});

test('連撃: 突き上げは手が上がり、薙ぎ払いは右外へ抜け、握砕は開いてから握り下ろす', () => {
  const at = (n, t) => clips[n].find(f => f.t === t).hL, C = WANDERER_CLIP_CONTACT;
  assert.ok(at('basic', C.basic)[1] - at('basic', 0.12)[1] > 0.6);
  assert.ok(at('basic2', 0.12)[0] - at('basic2', C.basic2)[0] > 0.7);
  assert.ok(at('basic3', C.basic3)[1] - at('basic3', WANDERER_GRAB_CLOSE_FRAC)[1] > 0.4);
});

test('連撃は一続き: 段の終わりは次の段の始まりの近くで、構えへ戻って止まらない。腰は段ごとに逆へ返る', () => {
  const D = (a, b) => new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)), C = WANDERER_CLIP_CONTACT, at = (n, t) => clips[n].find(f => f.t === t);
  for (const [a, b] of [['basic', 'basic2'], ['basic2', 'basic3']]) {
    const e = clips[a].at(-1), s = clips[b][0];
    for (const k of ['hL', 'hR', 'waist']) assert.ok(D(e[k], s[k]) < 0.08, `${a}→${b} ${k}`);
    assert.ok(D(e.hL, WANDERER_HOLD.guard.hL) > 0.3, a);
  }
  assert.ok(at('basic', C.basic).waist[1] - at('basic', 0.12).waist[1] > 0.9 && at('basic2', 0.12).waist[1] - at('basic2', C.basic2).waist[1] > 0.9);
  assert.ok(at('basic3', WANDERER_GRAB_CLOSE_FRAC).drop - at('basic3', C.basic3).drop > 0.15);
});

test('両手: 手は狙った所へ届き、武器の枠が無くても動く。会話の手ぶりは右手(L の骨)だけ', () => {
  const run = (o, g) => {
    const P = parts(), m = createMotionNext({ arm: ARM, dodge: WANDERER_DODGE_NEXT, body: WANDERER_BODY, hold: WANDERER_HOLD, aux: WANDERER_AUX });
    for (let i = 0; i < 60; i++) { const G = { dt: 1 / 60, drawn: 1, clip: null, aim: false, victory: false, act: null, ...g }; m.begin(); P.waist.rotation.set(0.02, 0, 0); m.pose(P, X({ ...o, drawn: G.drawn })); m.gripHands(G); }
    return { L: wristOf(P, 'L'), R: wristOf(P, 'R') };
  };
  const f = clips.basic.find(x => x.t === WANDERER_CLIP_CONTACT.basic), hit = run({ key: 'clip:basic', swinging: true }, { clip: f }), rest = run({}, { drawn: 0 });
  for (const v of [hit.L, hit.R, rest.L, rest.R]) assert.ok(v.toArray().every(Number.isFinite));
  assert.ok(hit.L.y - rest.L.y > 0.4, `${hit.L.y} ${rest.L.y}`);
  assert.ok(hit.R.z < rest.R.z - 0.2, `左手は後ろへ流れて釣り合う ${hit.R.z} ${rest.R.z}`);
  const talk = run({}, { drawn: 0, act: { el: -1.0 } });
  assert.ok(talk.L.y - rest.L.y > 0.05); assert.ok(talk.R.distanceTo(rest.R) < 0.01);
});

test('切り替わり: 手の位置も向きも 1 コマで跳ばない', () => {
  const C = WANDERER_CLIP_CONTACT, f3 = clips.basic3.find(x => x.t === WANDERER_GRAB_CLOSE_FRAC), first = clips.shadowPass[0];
  for (const [k0, g0, k1, g1] of [['clip:basic3', { clip: f3 }, 'dodge', {}], ['stance', { aim: true }, 'clip:shadowPass', { clip: first }], ['stance', {}, 'clip:shadowPass', { clip: first }]]) {
    const P = parts(), m = createMotionNext({ arm: ARM, dodge: WANDERER_DODGE_NEXT, body: WANDERER_BODY, hold: WANDERER_HOLD, aux: WANDERER_AUX });
    const step = (key, g) => { m.begin(); P.waist.rotation.set(0.02, 0, 0); m.pose(P, X({ key })); m.gripHands({ dt: 1 / 60, drawn: 1, clip: null, aim: false, victory: false, act: null, ...g }); };
    for (let i = 0; i < 60; i++) step(k0, g0);
    const at = s => { const w = wristOf(P, s); return { w, q: P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()) }; }, a = { L: at('L'), R: at('R') };
    step(k1, g1);
    for (const s of ['L', 'R']) { const b = at(s); assert.ok(b.w.distanceTo(a[s].w) < 0.05, `${k0}→${k1} ${s} ${b.w.distanceTo(a[s].w)}`); assert.ok(b.q.angleTo(a[s].q) < 0.45, `${k0}→${k1} ${s} ${b.q.angleTo(a[s].q)}`); }
  }
  assert.ok(C.basic3);
});

test('歩行: 上下動が小さく、足を高く上げない。移動の速さは変えない。裾は体より遅れて付いて来る', () => {
  for (const v of [1.5, 2.7, 5.4]) { const g = Object.freeze(gaitParams(v, GAIT_PROFILES.warrior)), a = wandererGait(g), b = nextGait(g); assert.ok(a.bob < b.bob * 0.6 && a.lift <= g.lift && a.run === g.run); }
  assert.ok(WANDERER_AUX.clothBL.w < 6);
});

test('姿の登録: 通常プレイの姿(DEC-067 N-56)。dev=1 の時だけ、ほかの姿を選ぶ URL で今までの体', () => {
  const D = REVIEW_CHARS.wanderer, NEXT = '?dev=1&body=sheet&costume=next';
  for (const q of ['', undefined, '?costume=old', '?dev=1', '?dev=1&costume=next', NEXT]) assert.equal(charLookDef(q, 'wanderer'), D, String(q));
  for (const q of ['?dev=1&costume=old', '?dev=1&costume=legacy', '?dev=1&body=sheet']) assert.equal(charLookDef(q, 'wanderer'), null, q);
  for (const k of [undefined, null, 'warrior', 'toString']) assert.equal(charLookDef(NEXT, k), null);
  assert.ok(D.status === 'ready' && D.source === 'public/' + D.url && !rd('vite.config.js').includes('wanderer_next'));
  assert.equal(D.weaponNode, undefined);                                     // 剣は持たせない
  assert.ok(D.bytes <= D.budget.bytes && fs.statSync(new URL('../../' + D.source, import.meta.url)).size === D.bytes);
});
