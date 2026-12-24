// CHARACTER-REBUILD-NEXT 弓師: 弓を絵の左手(骨の R)で持ち、もう片方の手で弦を引く、比較用の弓師の動き(core/motion-next-archer.js)と、弓の手(render/motion-next.js gripBow)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { AGILE, ATTACK_STEP, nextGait } from '../../src/core/motion-next.js';
import { ROGUE_AGILE, rogueGait } from '../../src/core/motion-next-rogue.js';
import { GAIT_PROFILES, gaitParams } from '../../src/core/foot-gait.js';
import { ARCHER_AGILE, ARCHER_ARM as ARM, ARCHER_ATTACK_STEP, ARCHER_BODY, ARCHER_DODGE, ARCHER_HOLD, ARCHER_AUX, ARCHER_ORIGIN, ARCHER_ORIGIN_CHARGE, archerOrigin, ARCHER_REST, BOW, RELOAD, archerClipName, archerGait, arrowShowOffset, bowWep, buildArcherClips, nockAt, reloadHand } from '../../src/core/motion-next-archer.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { BODY_LEGACY_475, makeSheetRowFor } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

const clips = buildArcherClips({ waist: [0.1, 0.3, 0], wep: [0, 1, 0, 0, 0, -1], drop: 0.05, hipL: -0.2, hipR: 0.2, kneeL: 0.3, kneeR: 0.2 });
const REST = rigRestPositions(makeSheetRowFor('archer'));
function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, 1.5727, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0);
  P.weapon = o(P.waist, 0.3, 0, 0.1);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, ARM.shoulderY, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const layer = () => createMotionNext({ arm: ARM, dodge: ARCHER_DODGE, body: ARCHER_BODY, hold: ARCHER_HOLD });
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral', flip: 0 }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};

test('腕の表は、ゲームの骨(設定画の弓師の行)と同じ', () => {
  assert.ok(Math.abs(REST.shoulderR[0] - ARM.shoulderX) < 2e-3);
  assert.ok(Math.abs(REST.shoulderR[1] - REST.waist[1] - ARM.shoulderY) < 2e-3);
  assert.ok(Math.abs(REST.shoulderR[1] - REST.elbowR[1] - ARM.upper) < 2e-3);
});

test('型: 時刻は単調、構えの足から始まる。通常攻撃 4 段は 1 本ずつ引いて放し、4 段目は投擲ではなく弓', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['barrier', 'basic', 'basic2', 'dash', 'retreat', 'skill2', 'spin', 'ultHold', 'ultRelease', 'volley']);
  assert.deepEqual(['basic', 'basic2', 'basic3', 'basic4', 'skill2'].map(archerClipName), ['basic', 'basic2', 'spin', 'volley', 'skill2']);
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) assert.ok(k.gp.length === 3 && k.wep.length === 6 && [...k.gp, ...k.wep].every(Number.isFinite), n);
    if (n === 'ultRelease') { const h = clips.ultHold.at(-1); for (const k of ['gp', 'wep', 'waist', 'hipL', 'hipR', 'kneeL', 'kneeR', 'drop', 'push', 'draw']) assert.deepEqual(c[0][k], h[k], k); }   // 引き切った姿からそのまま放す
    else assert.deepEqual([c[0].hipL, c[0].hipR], [ARCHER_REST.L[0], ARCHER_REST.R[0]], n);
  }
  for (const n of ['basic', 'basic2', 'spin', 'volley', 'retreat']) { assert.ok(Math.max(...clips[n].map(k => k.draw)) > 0.8, n); assert.equal(clips[n].at(-1).draw, 0); }
});

test('次の矢は、続けて射る間隔(今の弓師で約 0.4〜0.5 秒)の中で番え終わる', () => {
  assert.ok(RELOAD.nock + 0.30 * 0.30 < 0.45);
  assert.equal(reloadHand(RELOAD.nock).k, 1); assert.equal(reloadHand(0).k, 0);
  assert.equal(nockAt(0), BOW.brace); assert.ok(Math.abs(nockAt(1) - BOW.brace - BOW.draw) < 1e-9);
});

test('弓の手: どの型・構え・走り・勝利でも、弓の手のひらは握りから 3 cm 以内', () => {
  const bad = [];
  const check = (name, x, k) => {
    const P = parts(), m = layer(); m.begin(); m.pose(P, X(x)); if (k) P.waist.rotation.set(...k.waist);
    m.gripBow({ dt: 1 / 60, drawn: x.drawn ?? 1, clip: k || null, aim: false, draw: 0, victory: name === 'victory', act: null });
    const d = palm(P, m, 'R').distanceTo(P.weapon.getWorldPosition(new THREE.Vector3())); if (!(d < 0.03)) bad.push(`${name} ${d.toFixed(3)}`);
  };
  for (const [n, c] of Object.entries(clips)) for (const k of c) check(`${n} t=${k.t}`, { key: 'swing', swinging: true }, k);
  check('stance', {}); check('carry', { drawn: 0 }); check('victory', {}); for (const s of [-1, 0, 1]) check('run ' + s, { key: 'run', run: 1, move: 1, s });
  assert.deepEqual(bad, []);
});

test('引き切り: 弦を引く手が弦の上にあり、弦は手の所で折れる。放せば弦は真っすぐに戻り、矢は見えない', () => {
  const P = parts(), m = layer(), full = clips.basic[1], done = clips.basic[3]; let out;
  const step = k => { m.begin(); m.pose(P, X({ key: 'swing', swinging: true })); P.waist.rotation.set(...k.waist); out = m.gripBow({ dt: 1 / 60, drawn: 1, clip: k, aim: false, draw: 0 }); };
  for (let i = 0; i < 30; i++) step(full);
  assert.ok(out.arrow.visible);
  assert.ok(out.nock.x > nockAt(1) - 0.16, '弦 ' + out.nock.x.toFixed(3));
  const n = P.weapon.localToWorld(out.nock.clone()); assert.ok(palm(P, m, 'L').distanceTo(n) < 0.05);
  step(done);
  assert.ok(Math.abs(out.nock.x - BOW.brace) < 1e-6); assert.equal(out.arrow.visible, false);
});

test('層は弓も含めて、次のフレームの初めに全部戻す', () => {
  const P = parts(), m = layer();
  const snap = () => ['waist', 'armL', 'armR', 'elbowL', 'elbowR', 'headLookPivot', 'legL', 'legR', 'kneeL', 'kneeR', 'weapon'].map(k => [...P[k].position.toArray(), ...P[k].quaternion.toArray()].map(v => +v.toFixed(9)));
  const before = snap();
  for (const o of [{}, { key: 'run', run: 1, move: 1, s: 0.7, drawn: 0, flip: 0.4 }, { key: 'dodge', dodgeK: 0.5 }]) {
    m.begin(); m.pose(P, X(o)); m.gripBow({ drawn: o.drawn ?? 1, dt: 1 / 60, clip: null, aim: false, draw: 0 });
    assert.notDeepEqual(snap(), before);
    m.begin(); assert.deepEqual(snap(), before);
  }
});

test('矢の見た目のずれは 6 m で消え、当たりの位置の式には入らない', () => {
  assert.deepEqual(arrowShowOffset(6).map(Math.abs), [0, 0]); assert.ok(arrowShowOffset(0)[1] > 0.5);
  let last = 9; for (let d = 0; d <= 6; d += 0.5) { const y = arrowShowOffset(d)[1]; assert.ok(y <= last); last = y; }
  const rd = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
  assert.match(rd('11-combat-actions.js'), /weaponBlend\(state\.weapon\) > 0\.02\)\{[\s\S]{0,200}?\}\n    if\(node && player && state\.usingAltWeapon && P\.bodySource === 'sheet'\)\{[\s\S]{0,420}?\}\n    if\(node && player && \(cls === 'archer' \|\| cls === 'mage'\) && P\.bodySource === 'sheet' && !state\.usingAltWeapon\)/);   // 収納中の安全な位置が先
  assert.doesNotMatch(rd('13-update-loop.js'), /distanceTo\([^)]*shownAt/);
  assert.match(rd('13-update-loop.js'), /originFacing = turnToward\(originFacing, state\.facing, 13 \* dt\)/);   // 出る所の向きは今の速さで回る
});

test('歩行: 歩数は剣士より多く盗賊より少なく、上下の揺れは小さい。速さは変えない', () => {
  for (const v of [1.5, 2.7, 5.4, 6.1]) {
    const base = gaitParams(v, GAIT_PROFILES.archer), a = archerGait(Object.freeze(base)), w = nextGait(gaitParams(v, GAIT_PROFILES.warrior)), r = rogueGait(gaitParams(v, GAIT_PROFILES.rogue));
    assert.ok(a.stride < w.stride && a.stride > r.stride, `歩幅 ${v}`);
    assert.ok(a.bob < w.bob, `上下 ${v}`);
    assert.equal(a.run, base.run);
  }
  assert.ok(ARCHER_AGILE.turnRate > AGILE.turnRate && ARCHER_AGILE.turnRate < ROGUE_AGILE.turnRate);
});

test('射る足: 弓の手の側が前。前後は入れ替えず、4 段目だけ深い。剣士の表は書き換えない', () => {
  const S = ARCHER_ATTACK_STEP, K = ['basic', 'basic2', 'basic3', 'basic4'];
  for (const k of K) { assert.ok(S[k].lead === 'R' && S[k].fwd > S[k].back); assert.equal(ATTACK_STEP[k].quick, undefined); }
  assert.ok(S.basic4.fwd > Math.max(S.basic.fwd, S.basic2.fwd, S.basic3.fwd));
  const [x, y, z] = bowWep(0); assert.ok(Math.abs(x) < 1e-9 && y > 0.99 && Math.abs(z) < 1e-9);
});

/* 今の弓師(通常プレイ)の体と型から、矢の出る所を解く: 弓は手の先、握りから 18 cm 前(projectileOrigin と同じ式) */
function legacyOrigin(p) {
  const R0 = rigRestPositions(BODY_LEGACY_475.archer), g = (par, a, b) => { const o = new THREE.Group(); o.position.set(...a.map((v, i) => v - (b ? b[i] : 0))); if (par) par.add(o); return o; };
  const root = g(null, [0, -(p.drop || 0), p.push || 0]), w = g(root, R0.waist, R0.root), s = g(w, R0.shoulderL, R0.waist), e = g(s, R0.elbowL, R0.shoulderL), h = g(e, R0.handL, R0.elbowL);
  w.rotation.set(...p.waist); s.rotation.set(...p.shL); e.rotation.x = p.elL; root.updateMatrixWorld(true);
  const v = w.worldToLocal(h.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0.02, 0.03)); w.localToWorld(v); v.z += 0.18; return v.toArray();
}
test('矢の出る所: 構えは今の弓師の構えから解いた値と 5 cm 以内。溜め・三連射は、今の型の途中の値へ動く', () => {
  const want = legacyOrigin({ waist: [0.02, 0.4, 0], shL: [-0.62, -0.1, 0.32], elL: -0.7 });
  ARCHER_ORIGIN.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 0.05, `${i}: ${v} ${want[i]}`));
  assert.deepEqual(archerOrigin(null, 0, 0), ARCHER_ORIGIN); assert.deepEqual(archerOrigin('basic', 0.1, 0), ARCHER_ORIGIN);
  archerOrigin('dash', 0, 1).forEach((v, i) => assert.ok(Math.abs(v - ARCHER_ORIGIN_CHARGE[i]) < 1e-9)); assert.deepEqual([...archerOrigin('dash', 0, 0.2)], [...ARCHER_ORIGIN]);
  const second = archerOrigin('dash', 0.11, 0), third = archerOrigin('dash', 0.22, 0);                  // 本番の実測: 2 本目・3 本目
  assert.ok(Math.abs(second[2] - 0.47) < 0.03 && Math.abs(third[2] - 0.34) < 0.04, `${second} ${third}`);
});

test('走り・回避・技から続けて射っても、弦と矢は手に引かれて横へ伸びない。三連射の途中でもう一度引く', () => {
  const EA = { snap: k => 1 - (1 - k) ** 3, smooth: k => k * k * (3 - 2 * k), settle: k => 1 - (1 - k) ** 2 };
  const samp = (fr, t) => { let i = 0; while (i < fr.length - 2 && t > fr[i + 1].t) i++; const a = fr[i], b = fr[i + 1], k = (EA[a.e] || EA.smooth)(Math.min(1, (t - a.t) / (b.t - a.t))), o = {};
    for (const q in a) { const v = a[q], w = b[q] ?? v; o[q] = Array.isArray(v) ? v.map((x, j) => x + (w[j] - x) * k) : typeof v === 'number' ? v + (w - v) * k : v; } return o; };
  const plan = [['stance', 0.5], ['basic', 0.3], ['stance', 0.2], ['volley', 0.34], ['run', 0.6], ['basic', 0.3], ['run', 0.3], ['dodge', 0.2], ['dash', 0.38], ['stance', 0.4], ['skill2', 0.5], ['stance', 0.4], ['barrier', 0.5], ['stance', 0.4]];
  for (const fps of [20, 60, 120]) {
    const P = parts(), m = layer(), dt = 1 / fps, bad = []; let n = 0, draws = 0, up = false;
    for (const [name, dur] of plan) {
      n++; const c = clips[name], run = name === 'run' ? 1 : 0;
      for (let t = dt; t <= dur + 1e-9; t += dt) {
        const k = c ? samp(c, Math.min(1, t / dur)) : null;
        m.begin(); P.waist.rotation.set(...(k ? k.waist : [0.02, -0.42, 0]));
        m.pose(P, X({ dt, key: c ? 'swing:' + n : name === 'dodge' ? 'dodge' : 'loco', run, move: run, s: Math.sin(t * 12), swinging: !!c, dodgeK: 0.5 }));
        const { nock, arrow } = m.gripBow({ dt, drawn: 1, clip: k, aim: false, draw: 0, victory: false, act: null });
        if (Math.abs(nock.y) > 0.05 || Math.abs(nock.z) > 0.05 || nock.x > nockAt(1) + 1e-6) bad.push(`${fps} ${name} ${t.toFixed(3)}`);
        if (name === 'dash' && fps === 60) { const d = nock.x > 0.4 && arrow.visible; if (d && !up) draws++; up = d; }
      }
    }
    assert.deepEqual(bad, []); if (fps === 60) assert.ok(draws >= 1);
  }
});

test('束ねた髪: 先の骨は根元の骨の揺れに乗る(つなぎ目が離れない)', () => {
  const P = parts(), m = createMotionNext({ arm: ARM, dodge: ARCHER_DODGE, body: ARCHER_BODY, hold: ARCHER_HOLD, aux: ARCHER_AUX }), root = new THREE.Matrix4(), one = new THREE.Matrix4();
  const A = [0, 2.54, -0.15], B = [-0.15, 2.26, -0.345]; let a, b, bend = 0;
  for (let i = 0; i < 90; i++) {
    root.makeTranslation(0, 0, i < 60 ? i * 0.1 : 6); m.begin(); m.pose(P, X({ key: 'run', run: 1, move: 1 })); m.auxBegin(root, 1000 + i * 16.7);
    a = m.aux('hairB', A, one, root); b = m.aux('ahoge', B, one, root);
    assert.ok(b.pre.q === a.q && b.pre.p === a.p); assert.deepEqual(b.p, B); assert.ok(!a.pre); bend = Math.max(bend, 2 * Math.acos(Math.min(1, Math.abs(a.q.w))));
  }
  assert.ok(bend > 0.05 && bend <= 0.63, String(bend));
});
