/* CHARACTER-POSE-001 P3(段階的な試作、DEC-042 / DEC-043): 戦闘待機の肘の向き(core/stance-elbow.js)。
   ・肘のスイベルは手の位置を変えない(武器の位置・弦は手で決まる)
   ・距離を指定すると、その分だけ外へ動く。届かない時は角度の上限まで
   ・ばねは臨界減衰(行き過ぎない)・約 0.2 秒・フレームレートに依らない
   ・対象外の腕(杖の右手・弓の引き手)は 0、盗賊は他の職より小さい */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STANCE_ELBOW, STANCE_ELBOW_RATE, STANCE_ELBOW_MAX_TURN,
  stepStanceElbow, stanceElbowTarget, armPoints, swivelElbowOut, swivelByTurn, preOffset, closestEulerXYZ,
} from '../../src/core/stance-elbow.js';

const dist = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
// リグの寸法の仮の値(実寸の UA / FA / HAND_Y ではない。手の不変は寸法に依らない。肘は肩の下、手は肘の下)
const ELBOW = [0, -0.30, 0], HAND = [0, -0.30, 0];
// 4 職の構え(STANCE の肩・肘)
const POSES = {
  warrior: { L: [[-0.34, 0.12, 0.56], -1.82], R: [[0.22, -0.06, -0.14], -2.16] },
  rogue:   { L: [[-0.78, 0.10, 0.46], -1.35], R: [[-0.52, -0.08, -0.34], -1.00] },
  mage:    { L: [[-0.62, 0.06, 0.34], -0.90] },
  archer:  { L: [[-0.62, -0.10, 0.32], -0.70] },
};
const OUT = { L: [-1, 0, 0], R: [1, 0, 0] };

test('表: 基本職 4 職だけ。影の旅人は無い。杖の右手・弓の引き手は 0、盗賊は最も小さい', () => {
  // P3R(DEC-045): 剣士・盗賊は新しい構えで肘がめり込まないので 0(tests/combat-stance-p3r.spec.js で確かめる)
  for (const s of ['L', 'R']) { assert.equal(STANCE_ELBOW.warrior[s], 0); assert.equal(STANCE_ELBOW.rogue[s], 0); }
  assert.deepEqual(Object.keys(STANCE_ELBOW).sort(), ['archer', 'mage', 'rogue', 'warrior']);
  assert.equal(STANCE_ELBOW.wanderer, undefined);
  assert.equal(STANCE_ELBOW.mage.R, 0);
  assert.equal(STANCE_ELBOW.archer.R, 0);
  const others = ['warrior', 'archer'].flatMap(k => [STANCE_ELBOW[k].L, STANCE_ELBOW[k].R]).filter(v => v > 0);
  for (const v of [STANCE_ELBOW.rogue.L, STANCE_ELBOW.rogue.R]) assert.ok(v <= Math.min(...others), `盗賊 ${v}`);
  for (const k of Object.keys(STANCE_ELBOW)) for (const s of ['L', 'R']) {
    assert.ok(STANCE_ELBOW[k][s] >= 0 && STANCE_ELBOW[k][s] <= 0.06, `${k}.${s}`);
  }
});

test('スイベル: 手の位置は変わらず、肘だけが指定の距離だけ外へ動く(4 職の構え)', () => {
  for (const [cls, sides] of Object.entries(POSES)) for (const [side, [sh, el]] of Object.entries(sides)) {
    const before = armPoints(sh, ELBOW, el, HAND);
    for (const d of [0.02, 0.04]) {
      const r = swivelElbowOut(sh, ELBOW, el, HAND, OUT[side], d);
      const after = armPoints(r.euler, ELBOW, el, HAND);
      assert.ok(dist(before.hand, after.hand) < 1e-9, `${cls}.${side} 手が動いた ${dist(before.hand, after.hand)}`);
      const gain = (after.elbow[0] - before.elbow[0]) * OUT[side][0];
      assert.ok(Math.abs(gain - r.gain) < 1e-9, `${cls}.${side} gain の記録`);
      assert.ok(gain <= d + 1e-9, `${cls}.${side} 行き過ぎ ${gain}`);
      if (Math.abs(r.turn) < STANCE_ELBOW_MAX_TURN - 1e-6) assert.ok(Math.abs(gain - d) < 1e-6, `${cls}.${side} 届く距離 ${gain} / ${d}`);
      // 肘から手、肩から肘の長さは変わらない(2 関節の腕のまま)
      assert.ok(Math.abs(dist(after.elbow, after.hand) - dist(before.elbow, before.hand)) < 1e-9);
      assert.ok(Math.abs(Math.hypot(...after.elbow) - Math.hypot(...before.elbow)) < 1e-9);
    }
  }
});

test('スイベル: 届かない距離は角度の上限まで・0 以下の距離と伸びきった腕は何もしない', () => {
  const [sh, el] = POSES.archer.L;
  const r = swivelElbowOut(sh, ELBOW, el, HAND, OUT.L, 1.0);
  assert.ok(Math.abs(r.turn) <= STANCE_ELBOW_MAX_TURN + 1e-9);
  assert.ok(r.gain < 1.0 && r.gain > 0);
  assert.deepEqual(swivelElbowOut(sh, ELBOW, el, HAND, OUT.L, 0).euler, sh);
  const straight = swivelElbowOut([0.2, 0.1, 0.3], ELBOW, 0, HAND, OUT.L, 0.04);
  assert.equal(straight.turn, 0);
});

test('角度で回す(攻撃の始まり): 手の位置は変わらない・角度 0 は元のまま', () => {
  for (const [cls, sides] of Object.entries(POSES)) for (const [side, [sh, el]] of Object.entries(sides)) {
    const before = armPoints(sh, ELBOW, el, HAND);
    for (const t of [-0.5, 0.3, 0.8]) {
      const after = armPoints(swivelByTurn(sh, ELBOW, el, HAND, t), ELBOW, el, HAND);
      assert.ok(dist(before.hand, after.hand) < 1e-9, `${cls}.${side}`);
    }
    assert.deepEqual(swivelByTurn(sh, ELBOW, el, HAND, 0), sh);
  }
  // 同じ角度なら、距離で解いた結果と同じ肩になる
  const [sh, el] = POSES.warrior.L;
  const r = swivelElbowOut(sh, ELBOW, el, HAND, OUT.L, 0.04);
  const e = swivelByTurn(sh, ELBOW, el, HAND, r.turn);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(e[i] - r.euler[i]) < 1e-9);
});

test('ばね: 行き過ぎない・約 0.2 秒で 9 割・フレームレートに依らない', () => {
  const run = (fps, secs, target = 1, rate = STANCE_ELBOW_RATE.follow) => {
    const o = { x: 0, v: 0 }; let t90 = null, max = 0;
    for (let i = 1; i <= fps * secs; i++) { stepStanceElbow(o, target, 1 / fps, rate); max = Math.max(max, o.x); if (t90 === null && o.x >= 0.9) t90 = i / fps; }
    return { o, t90, max };
  };
  const a = run(60, 1), b = run(20, 1);
  assert.ok(a.max <= 1 + 1e-9 && b.max <= 1 + 1e-9, '行き過ぎ');
  assert.ok(a.t90 >= 0.15 && a.t90 <= 0.25, `9 割の時間 ${a.t90}`);
  assert.ok(Math.abs(a.o.x - b.o.x) < 1e-6, 'fps');
  // 攻撃の始まり(速いばね)は 0 へ下がり、負へ行き過ぎない
  const o = { x: 1, v: 0 }; let min = 1;
  for (let i = 0; i < 30; i++) { stepStanceElbow(o, 0, 1 / 60, STANCE_ELBOW_RATE.attack); min = Math.min(min, o.x); }
  assert.ok(min >= 0 && o.x < 0.01);
  // dt 0 では動かない
  const z = { x: 0.3, v: 0.1 }; stepStanceElbow(z, 1, 0, 20); assert.deepEqual(z, { x: 0.3, v: 0.1 });
});

test('目標: 静止中の戦闘待機だけ。歩行・攻撃などは 0(攻撃は速いばね)', () => {
  assert.deepEqual(stanceElbowTarget(1, false, false), { target: 1, rate: STANCE_ELBOW_RATE.follow });
  assert.deepEqual(stanceElbowTarget(1, true, false), { target: 0, rate: STANCE_ELBOW_RATE.follow });
  assert.deepEqual(stanceElbowTarget(1, false, true), { target: 0, rate: STANCE_ELBOW_RATE.attack });
  assert.equal(stanceElbowTarget(0.4, false, false).target, 0.4);
  assert.equal(stanceElbowTarget(2, false, false).target, 1);
  assert.equal(stanceElbowTarget(undefined, false, false).target, 0);
});

test('回す前の差分(魔法使いの左手の例外)は量に比例・無い職は null', () => {
  const p = preOffset(STANCE_ELBOW.mage, 'L', 0.5);
  assert.ok(p && p.sh.length === 3);
  STANCE_ELBOW.mage.pre.shL.forEach((v, i) => assert.ok(Math.abs(p.sh[i] - v * 0.5) < 1e-12));
  assert.ok(Math.abs(p.el - STANCE_ELBOW.mage.pre.elL * 0.5) < 1e-12);
  assert.equal(preOffset(STANCE_ELBOW.mage, 'R', 1), null);
  assert.equal(preOffset(STANCE_ELBOW.warrior, 'L', 1), null);
  assert.equal(preOffset(STANCE_ELBOW.mage, 'L', 0), null);
});

test('closestEulerXYZ(P3R): 同じ回転のまま、基準に近い Euler の表し方を選ぶ', () => {
  const R = e => { const [x, y, z] = e; const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
    // three.js の 'XYZ'(Rx・Ry・Rz)の行列
    return [cy*cz, -cy*sz, sy, cx*sz + sx*sy*cz, cx*cz - sx*sy*sz, -sx*cy, sx*sz - cx*sy*cz, sx*cz + cx*sy*sz, cx*cy]; };
  const same = (a, b) => R(a).every((v, i) => Math.abs(v - R(b)[i]) < 1e-9);
  const cases = [[[0.3, 0.4, -0.2], [0.3, 0.4, -0.2]], [[0.3, 0.4, -0.2], [0.3 + Math.PI, Math.PI - 0.4, -0.2 + Math.PI]], [[-2.9, 1.2, 3.0], [0.1, 1.9, 0.0]], [[1.0, -0.5, 0.2], [1.0 + 2 * Math.PI, -0.5, 0.2]]];
  for (const [e, ref] of cases) {
    const out = closestEulerXYZ(e, ref);
    assert.ok(same(out, e), '同じ回転');
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(out[i] - ref[i]) <= Math.PI + 1e-9, `成分 ${i} が基準から ±π`);
  }
  // 基準と同じ回転の別表現からは、基準そのものに戻る
  const ref = [0.3, 0.4, -0.2];
  const back = closestEulerXYZ([0.3 + Math.PI, Math.PI - 0.4, -0.2 + Math.PI], ref);
  back.forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 1e-9));
});
