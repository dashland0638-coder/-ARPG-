// CHARACTER-REBUILD-NEXT: 新しい剣士の動きの層(core/motion-next.js、render/motion-next.js)。
// 判定・入力の時間に触らないこと、型の柄の位置に両手が届くこと、慣性・ばねがフレームレートで変わらないことを守る。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { ACT, AGILE, ARM, ATTACK_STEP, BLEND, DRAW, SHEATH, drawSlide, sheathFrame, sheathTilt, HEIGHT_RATE, HILT, NEXT_AUX, STANCE_GP, VICTORY_SWORD, attackFoot, attackLead, blendLeft, blendTime, buildNextClips, easeHeight, hangAngle, lungeOffRequested, motionNextRequested, nextGait, phaseDistance, settleShift, spring } from '../../src/core/motion-next.js';
import { createMotionNext } from '../../src/render/motion-next.js';
import { RIG_AUX_BONES } from '../../src/core/character-rig.js';
import { FACE_TEXTURE_EXPRESSIONS } from '../../src/core/face-texture-spec.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const STANCE = { waist: [0.1, 0.1, 0], wep: [0.1, -0.7, 0.7, 1, 0, 0], drop: 0.05, hipL: 0, hipR: 0, kneeL: 0.1, kneeR: 0.1 };
const clips = buildNextClips(STANCE);

test('URL: 新しい姿の時はいつも新しい動き。?dev=1 の motion=old・ほかの姿では以前の型', () => {
  const q = '?dev=1&body=sheet&costume=next';
  assert.equal(motionNextRequested(q), true);
  for (const s of ['', undefined, '?dev=1', '?dev=1&costume=next', '?motion=old']) assert.equal(motionNextRequested(s), true, String(s));
  for (const s of ['?dev=1&costume=old', '?dev=1&body=sheet&costume=review', '?dev=1&motion=old', q + '&motion=old']) assert.equal(motionNextRequested(s), false, String(s));
});

test('型: 4 段とも 0 で構えから始まり、時刻は単調、1 で終わる', () => {
  assert.deepEqual(Object.keys(clips).sort(), ['basic', 'basic2', 'skill2', 'spin']);
  for (const [n, c] of Object.entries(clips)) {
    assert.equal(c[0].t, 0); assert.equal(c.at(-1).t, 1);
    assert.deepEqual(c[0].gp, [...STANCE_GP], n);   // 実物の構えの表(STANCE.warrior)にも gp は無い
    for (let i = 1; i < c.length; i++) assert.ok(c[i].t > c[i - 1].t, n);
    for (const k of c) { assert.equal(k.grip, 'BOTH'); assert.equal(k.gp.length, 3); assert.equal(k.wep.length, 6); }
  }
});

test('型: どのコマでも、剣を寄せる量は 12 cm まで(両手が柄に届く)', () => {
  const reach = ARM.upper + ARM.fore + 0.105, sh = { R: ARM.shoulderX, L: -ARM.shoulderX };
  for (const [n, c] of Object.entries(clips)) for (const k of c) {
    const b = new THREE.Vector3(k.wep[0], k.wep[1], k.wep[2]).normalize();
    for (const s of ['R', 'L']) {
      const h = new THREE.Vector3(...k.gp).addScaledVector(b, HILT[s]).sub(new THREE.Vector3(sh[s], 2.0015 - 1.5727, 0));
      assert.ok(h.length() - reach < 0.12, `${n} t=${k.t} ${s} ${(h.length() - reach).toFixed(3)}`);
    }
  }
});

test('歩行: 速さは変えず、歩幅を詰めて歩数を増やし、上下と接地の時間を小さく。元の表は書き換えない', () => {
  const g = Object.freeze({ run: 1, stride: 2.7, stance: 0.3, lift: 0.16, bob: 0.035, crouch: 0.03, yaw: 0.1, speed: 6 });
  const r = nextGait(g), w = nextGait(Object.assign({}, g, { run: 0 }));
  assert.equal(r.speed, 6);
  for (const x of [r, w]) { assert.ok(x.stride < g.stride && x.stride > g.stride * 0.8); assert.ok(x.stance * x.stride < g.stance * g.stride); assert.ok(x.crouch <= g.crouch); }
  assert.ok(r.bob < g.bob && r.lift > w.lift);
});

test('足運び: 位相を多めに進めるのは、体が遅くて加速が大きい間だけ。戻ることはない', () => {
  const dt = 1 / 60;
  assert.equal(phaseDistance(0.09, 5.4, 60, dt), 0.09);          // 定常の走り
  assert.equal(phaseDistance(0.02, 1.2, 2, dt), 0.02);           // ゆっくり歩く
  const d = phaseDistance(0.002, 0.1, 60, dt);
  assert.ok(d > 0.002 && d <= AGILE.phaseSpeed * dt + 1e-9);
  for (let a = 0; a < 80; a += 5) assert.ok(phaseDistance(0.03, 1.8, a, dt) >= 0.03);
});

test('攻撃の足: 1〜3 段目は構えの足に据え、前後を入れ替えない。最後の段だけ深く踏み込む', () => {
  for (const k of ['basic', 'basic2', 'basic3', 'basic4']) {
    const p = ATTACK_STEP[k], f = attackFoot(p, p.lead), b = attackFoot(p, p.lead === 'L' ? 'R' : 'L');
    assert.ok(f.front && !b.front && f.z > 0 && b.z < 0, k);
    assert.ok(f.span[0] >= 0 && f.span[0] < b.span[0] && f.span[1] < b.span[1], k);   // 前足 → 後ろ足
    assert.ok(attackFoot(p, 'R').x > 0 && attackFoot(p, 'L').x < 0);
    if (k !== 'basic4') { assert.ok(b.span[1] <= 0.5 && p.lift <= 0.05, k); assert.deepEqual([p.fwd, p.back, p.side], [ATTACK_STEP.basic.fwd, ATTACK_STEP.basic.back, ATTACK_STEP.basic.side]); }   // 振りの後半は据える
  }
  assert.ok(ATTACK_STEP.basic4.fwd > ATTACK_STEP.basic.fwd + 0.2);
  const p = ATTACK_STEP.basic;
  assert.equal(attackLead(p, 0.4, -0.3), 'L'); assert.equal(attackLead(p, -0.3, 0.4), 'R');   // 前にある足が前のまま
  assert.equal(attackLead(p, 0.05, 0), p.lead);                  // ほぼ並んでいる
  assert.equal(attackFoot(p, 'R', 'R').front, true);
});

test('攻撃の足: 体が出ない振り(壁・敵)では足踏みせず、足音と煙も出さない。lunge=0 は ?dev=1 だけ', () => {
  const s = read('src/legacy/parts/13-update-loop.js');
  assert.match(s, /\(plan\.quick \|\| planMoved > ATTACK_STEP\.moved \|\| \(plan\.lift > 0\.05 && u > 0\.2\)\) && F\.anchor\.distanceTo\(_gLand\) > \(plan\.min \|\| ATTACK_STEP\.min\) && \(O\.planted \|\| \(O\.stepped && O\.t > 0\.75\)\)/);
  assert.match(s, /air \? !vr2G\.feet\.L\.planted : back/);
  assert.match(s, /!\(holdFeet && !vr2G\.stopping && vr2G\.planGap/);
  assert.match(s, /!gaitMove && !\(vr2G\.swingStill && motionNext\(\)\)/);
  assert.equal(lungeOffRequested('?dev=1&body=sheet&costume=next&lunge=0'), true);
  for (const q of ['', '?lunge=0', '?dev=1&costume=old&lunge=0', '?dev=1&body=sheet&costume=next', '?dev=1&body=sheet&costume=next&motion=old&lunge=0']) assert.equal(lungeOffRequested(q), false, q);
  assert.match(read('src/legacy/parts/11-combat-actions.js'), /\(MOTION_NEXT_NO_LUNGE && motionNext\(\)\) \? 0/);
});

test('体の高さ: 1 フレームで跳ねない。止まれば目標に着く', () => {
  assert.ok(Math.abs(easeHeight(0, 0.3, 1 / 60) - HEIGHT_RATE.up / 60) < 1e-9);
  assert.ok(Math.abs(easeHeight(0, -0.3, 1 / 60) + HEIGHT_RATE.down / 60) < 1e-9);
  assert.equal(easeHeight(0.1, 0.11, 1 / 60), 0.11);
  const M = createMotionNext(), v = { x: 0, y: 0, z: 0 };
  M.shiftStep(v, false, 1 / 60, -0.08); assert.ok(Math.abs(v.y) < 1e-9);
  v.y = 0; M.shiftStep(v, true, 1 / 60, 0.02); assert.ok(-0.08 + HEIGHT_RATE.up / 60 - (0.02 + v.y) < 1e-6 && 0.02 + v.y < -0.04);
  v.y = 0; M.shiftStep(v, false, 1 / 60, null); v.y = 0; M.shiftStep(v, false, 1 / 60, 0.5); assert.ok(Math.abs(v.y) < 1e-9);   // 空中の後は、その高さから
});

test('比較用の姿でない時は、足運び・向き・土煙が今の値のまま(13-update-loop.js)', () => {
  const s = read('src/legacy/parts/13-update-loop.js');
  assert.match(s, /motionNext\(\) \? motionNextAgile\(\)\.turnRate : 13/);
  assert.match(s, /const agile = !!motionNext\(\);/);
  assert.match(s, /const plan = agile && vr2G\.swingStill/);
  assert.match(s, /if\(!motionNext\(\)\) spawnLandingDust\(_stepAt, 0\.26 \+ run \* 0\.22\);/);
});

test('レビューの指摘の再発防止: 演出の歩き・会話・宙の足・浮いた足の持ち越し(13-update-loop.js)', () => {
  const s = read('src/legacy/parts/13-update-loop.js');
  assert.match(s, /motionNext\(\) \? noInput && !state\.walkTo :/);                       // 入力なしで体が進む演出も歩く
  assert.match(s, /!state\.dialogueActive \? motionNextStep\(state\.moveClip\)/);             // 会話の間は swingT が止まる
  assert.match(s, /if\(!F\.stepped && \(!F\.planted \|\| /);                               // 宙の足は古い杭へ戻さず、そのまま踏み込む
  assert.match(s, /A\.dist \* A\.p - vr2G\.planDue/);                    // 途中から入った分は「止められた」に数えない
  const i = s.indexOf('function applyVr2GaitLayer'), body = s.slice(i, s.indexOf('updateFootPose(P, footPlantW, null)', i));
  assert.equal((body.match(/F\.h0 = 0; F\.t = 0;|F\.h0 = 0; F\.lift\.copy/g) || []).length, 0);   // 離れる時は浮いた高さから
});

test('慣性: 1 → 0 で両端の速さは 0。振り始めは短い', () => {
  assert.equal(blendLeft(0, 0.2), 1); assert.equal(blendLeft(0.2, 0.2), 0); assert.equal(blendLeft(0, 0), 0);
  let p = 1; for (let t = 0; t <= 0.2; t += 0.01) { const v = blendLeft(t, 0.2); assert.ok(v <= p + 1e-9); p = v; }
  assert.ok(1 - blendLeft(0.002, 0.2) < 0.001);
  assert.equal(blendTime('idle', 'swing1'), BLEND.swing); assert.equal(blendTime('swing1', 'stance'), BLEND.afterSwing);
  assert.equal(blendTime('stance', 'dodge'), BLEND.dodge);
});

test('ばね・踏み込みの戻り: 30 / 60 / 120 fps でほぼ同じ', () => {
  const run = fps => { const s = { x: 0, v: 0 }; let p = 0.5; for (let i = 0; i < fps * 0.3; i++) { spring(s, 1, 12, 0.5, 1 / fps); p = settleShift(p, 0, false, 1 / fps); } return [s.x, p]; };
  const [a, b, c] = [30, 60, 120].map(run);
  for (const i of [0, 1]) { assert.ok(Math.abs(a[i] - c[i]) < 0.03); assert.ok(Math.abs(b[i] - c[i]) < 0.03); }
  assert.equal(settleShift(0.1, 0.4, true, 1 / 60), 0.4);   // 踏み込みは遅れない
});

test('踏み込み: 目標が 0 をまたぐ時は飛ばない', () => {
  assert.ok(Math.abs(settleShift(-0.05, 0.05, true, 1 / 60) + 0.05) < 0.04);
});

test('実物の構えの表に gp が無いこと(柄の初めの位置は STANCE_GP が持つ)', () => {
  const s = read('src/legacy/parts/05-rendering-rig.js'), i = s.indexOf('const STANCE = {');
  assert.ok(!/\bgp:/.test(s.slice(i, s.indexOf('const STANCE_UPPER_ARMS'))));
});

test('揺れる骨: core の表・リグの一覧・Blender の一覧が同じ', () => {
  const names = RIG_AUX_BONES.map(b => b.name);
  assert.deepEqual(names.filter(n => n !== 'spine').sort(), Object.keys(NEXT_AUX).sort());
  const py = read('tools/blender/nextgen/build_next.py').match(/^AUX = \[([\s\S]*?)\]\n/m)[1];
  const got = [...py.matchAll(/\('(\w+)', '(\w+)', \(/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(got, RIG_AUX_BONES.map(b => [b.name, b.parent]));
  assert.ok(hangAngle(0.5, 'front') < 0 && hangAngle(-0.5, 'front') === 0 && hangAngle(-0.5, 'back') > 0);
});

test('演技: 9 表情すべてに体の角度があり、大きすぎない', () => {
  for (const e of [...FACE_TEXTURE_EXPRESSIONS, 'victory']) assert.ok(ACT[e], e);
  for (const [n, a] of Object.entries(ACT)) for (const v of [...a.w, ...a.h]) assert.ok(Math.abs(v) <= 0.25, n);
  assert.ok(VICTORY_SWORD.wep[1] > 0.5 && VICTORY_SWORD.gp[0] + VICTORY_SWORD.wep[0] * 1.1 > 0.5);   // 刃は体の横へ立てる(顔にかからない)
});

function parts() {
  const o = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };
  const P = {}; P.group = o(null, 0, 0, 0); P.waist = o(P.group, 0, 1.5727, 0); P.headLookPivot = o(P.waist, 0, 0.7, 0); P.weapon = o(P.waist, 0, 0.1, 0.4);
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    P['arm' + s] = o(P.waist, ARM.shoulderX * k, 0.4288, 0); P['elbow' + s] = o(P['arm' + s], 0, -ARM.upper, 0);
    P['leg' + s] = o(P.group, 0.1687 * k, 1.2844, 0); P['knee' + s] = o(P['leg' + s], 0, -0.4973, 0); P['ankle' + s] = o(P['knee' + s], 0, -0.6, 0);
  }
  return P;
}
const X = o => Object.assign({ dt: 1 / 60, key: 'stance', run: 0, move: 0, s: 0, drawn: 1, af: 0, al: 0, hitT: 0, swinging: false, dead: false, dodgeK: 0, act: 'neutral' }, o);
const palm = (P, m, s) => {
  P.group.updateMatrixWorld(true);
  const w = m.aux('hand' + s, [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4());
  const q = P['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).multiply(w.q);
  return P['elbow' + s].localToWorld(new THREE.Vector3(0, -ARM.fore, 0)).add(new THREE.Vector3(ARM.palm[0] * (s === 'R' ? 1 : -1), ARM.palm[1], ARM.palm[2]).applyQuaternion(q));
};

test('腕: どの段のどのコマでも、両方の手のひらが柄の上(3 cm 以内)にある', () => {
  const bad = [];
  for (const [n, c] of Object.entries(clips)) for (const k of c) {
    const P = parts(), m = createMotionNext();
    m.begin(); m.pose(P, X({ key: 'swing', swinging: true }));
    const b = new THREE.Vector3(k.wep[0], k.wep[1], k.wep[2]).normalize();
    P.weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b);
    m.grip({ twoHand: true, drawn: 1, gp: k.gp, dt: 1 / 60 });
    for (const s of ['R', 'L']) {
      const want = P.weapon.localToWorld(new THREE.Vector3(0, HILT[s], 0));
      const got = palm(P, m, s), d = got.distanceTo(want);
      if (!(d < 0.03)) bad.push(`${n} t=${k.t} ${s} ${d.toFixed(3)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('層は自分が書いた分を次のフレームの初めに全部戻す(ゲーム側の姿勢に残らない)', () => {
  const P = parts(), m = createMotionNext();
  const snap = () => ['waist', 'armL', 'armR', 'elbowL', 'elbowR', 'headLookPivot', 'legL', 'legR', 'kneeL', 'kneeR', 'weapon'].map(k => [...P[k].position.toArray(), P[k].rotation.x, P[k].rotation.y, P[k].rotation.z]);
  const before = snap();
  for (const o of [{ key: 'run', run: 1, move: 1, s: 0.7, drawn: 0, af: 9 }, { key: 'dodge', dodgeK: 0.5 }, { act: 'joy', drawn: 0 }, { hitT: 0.2 }]) {
    m.begin(); m.pose(P, X(o)); m.grip({ twoHand: true, drawn: o.drawn ?? 1, gp: [0, 0.1, 0.4], dt: 1 / 60, hand: { p: [0, 0.1, 0.4], b: [0, 0, 1], e: [1, 0, 0] }, root: P.group });
    assert.notDeepEqual(snap(), before);
    m.begin(); assert.deepEqual(snap(), before);
  }
});

test('ゲーム側: 層は比較用の剣士・盗賊(基礎職)だけ。判定・入力・無敵の値へ書き込まない', () => {
  for (const f of ['src/core/motion-next.js', 'src/core/motion-next-rogue.js', 'src/render/motion-next.js']) assert.ok(!/\bstate\.\w+\s*(=|\+=|-=)[^=]/.test(read(f)), f);
  const c = read('src/legacy/parts/20-character-costume.js');
  const block = c.slice(c.indexOf('MOTION_NEXT_ON'));
  assert.match(block, /motionNextRequested\(location\.search\)/);
  assert.match(c, /const NEXT_CLASS = \{\n\s*warrior: [^\n]*\n\s*rogue: /);
  assert.match(block, /!motionNextClass\(\)\) return null;/);
  assert.match(c, /state\.classDef\.charKey \? \(charLookDef\(location\.search, state\.classDef\.charKey\) \? state\.classDef\.charKey : null\)/);   // 影の旅人は、新しい姿が出る時だけ
  assert.match(c, /state\.job \? \(jobLookOn\(location\.search, state\.job\) \? REVIEW_JOBS\[state\.job\]\.look : null\) : state\.classDef\.key/);   // 転身後は、その職の新しい姿が出る時だけ
  assert.match(block, /ad\.def\.id === motionNextKey\(\) \+ '_next'/);
  assert.ok(!/\bstate\.(swing|dodgeT|iframes|attack|combo|hp|pos)\w*\s*(=|\+=|-=)[^=]/.test(block));
});

test('回避: 前の脚は途中で入れ替わらない', () => {
  const P = parts(), m = createMotionNext(), hip = [];
  for (let i = 0; i < 12; i++) { m.begin(); m.pose(P, X({ key: 'dodge', dodgeK: 1 - i / 12, s: Math.sin(0.5 + i * 0.8) })); hip.push(P.legR.rotation.x); }
  assert.ok(hip.every(v => v <= 1e-9), hip.map(v => v.toFixed(2)).join(' '));
});

test('揺れる骨: 一定の速さで進む間、上限に張り付かない', () => {
  for (const [name, A] of Object.entries(NEXT_AUX)) {
    const m = createMotionNext(), M = new THREE.Matrix4(), D = new THREE.Matrix4(); let ang = 0;
    for (let i = 0; i < 180; i++) { M.setPosition(0, 0, i * 5 / 60); m.auxBegin(M, 1000 + i * 1000 / 60); const r = m.aux(name, [0, 1, 0], D, M); ang = 2 * Math.acos(Math.min(1, Math.abs(r.q.w))); }
    assert.ok(ang < A.max * 0.98, `${name} ${ang.toFixed(2)} / ${A.max}`);
  }
});

test('reset: 手首の角度と前の姿を捨てる', () => {
  const P = parts(), m = createMotionNext();
  m.begin(); m.pose(P, X({})); m.grip({ twoHand: true, drawn: 1, gp: [0, 0.1, 0.4], dt: 1 / 60 });
  assert.ok(m.aux('handR', [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4()));
  m.reset();
  assert.equal(m.aux('handR', [0, 0, 0], new THREE.Matrix4(), new THREE.Matrix4()), null);
});

test('腰の剣: 鞘の線は Blender の造形と同じ。軸は直交する', () => {
  const py = read('tools/blender/nextgen/garment.py');
  const v = [...py.match(/SHEATH_A, SHEATH_B = np\.array\(\[([^\]]+)\]\), np\.array\(\[([^\]]+)\]\)/)].slice(1).map(t => t.split(',').map(Number));
  assert.deepEqual(v, [SHEATH.a, SHEATH.b].map(a => [...a]));
  assert.deepEqual(py.match(/SWORD_ORIGIN, SWORD_GUARD, SHEATH_THROAT = ([\d.]+), ([\d.]+), ([\d.]+)/).slice(1).map(Number), [SHEATH.origin, SHEATH.guard, SHEATH.throat]);
  const { x, y, z } = sheathFrame(), dot = (a, b) => a.reduce((q, t, i) => q + t * b[i], 0);
  for (const [a, b, w] of [[x, x, 1], [y, y, 1], [z, z, 1], [x, y, 0], [y, z, 0], [z, x, 0]]) assert.ok(Math.abs(dot(a, b) - w) < 1e-9);
});

test('抜刀: 刃は鞘の軸に沿って抜け、刃の大半が出るまで軸から外れない。途中で飛ばない', () => {
  const len = Math.hypot(...SHEATH.a.map((v, i) => SHEATH.b[i] - v));
  assert.equal(drawSlide(0), 0); assert.equal(sheathTilt(0), 0); assert.equal(sheathTilt(1), 0);
  assert.ok(DRAW.slide > (len - SHEATH.throat) * 0.8);
  const P = parts(), m = createMotionNext(), p = [], hand = { p: [0.09, 0.16, 0.42], b: [0.2, 0.3, 0.9], e: [-0.9, 0, 0.2] };
  const far = [];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60; m.begin(); m.pose(P, X({ drawn: u })); P.group.updateMatrixWorld(true); m.grip({ twoHand: true, drawn: u, gp: hand.p, dt: 1 / 60, hand, root: P.group });
    P.group.updateMatrixWorld(true);
    p.push(P.weapon.getWorldPosition(new THREE.Vector3()));
    if (u >= DRAW.start) far.push(palm(P, m, 'L').distanceTo(P.weapon.localToWorld(new THREE.Vector3(0, HILT.L, 0))));
    assert.equal(m.seat() !== null, u <= DRAW.clear);
  }
  for (let i = 1; i < p.length; i++) assert.ok(p[i].distanceTo(p[i - 1]) < 0.10, `u=${(i / 60).toFixed(2)} ${p[i].distanceTo(p[i - 1]).toFixed(3)}`);
  assert.ok(Math.max(...far) < 0.05, 'grip ' + far.map(v => v.toFixed(2)).join(' '));
});

test('抜刀: 腰が振れていても、鞘を出る瞬間に剣が跳ねない', () => {
  const hand = { p: [0.09, 0.16, 0.42], b: [0.2, 0.3, 0.9], e: [-0.9, 0, 0.2] };
  for (const yaw of [-0.5, -0.2, 0, 0.3]) {
    const at = u => { const P = parts(), m = createMotionNext(); m.begin(); m.pose(P, X({ drawn: u })); P.waist.rotation.y = yaw; P.group.updateMatrixWorld(true);
      m.grip({ twoHand: true, drawn: u, gp: hand.p, dt: 1 / 60, hand, root: P.group }); P.group.updateMatrixWorld(true); return P.weapon.getWorldPosition(new THREE.Vector3()); };
    assert.ok(at(DRAW.clear - 1e-4).distanceTo(at(DRAW.clear + 1e-4)) < 0.005, `yaw ${yaw}`);
  }
});
