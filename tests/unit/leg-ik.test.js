/* CHARACTER-BODY-001 接地の補正(B): 沈んだ足だけを脚の 2 関節 IK で地面へ(core/leg-ik.js)と、ゲーム側の接続 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { groundLegIK, legSoleLowest, solveTwoBone, GROUND_IK } from '../../src/core/leg-ik.js';
import { footAnklePitch } from '../../src/core/foot-pose.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
// 剣士(5.0 頭身)の脚: 股のピボット 1.1572・太腿 0.5749・膝〜足首のピボット(膝 0.5823 − 0.08)
const DIMS = { hipY: 1.1572, thigh: 0.5749, shin: 0.5823 - 0.08, soleBelow: 0.08, heelZ: -0.10, toeZ: 0.23, heelToToe: 0.33 };
const ankleOf = t => footAnklePitch(t, 0.33, 1).ankle;
const D = Math.PI / 180;

test('まっすぐ立つと足の裏は地面(0)', () => {
  const s = legSoleLowest(DIMS, 0, 0, 0);
  assert.ok(Math.abs(s.lowest - (DIMS.hipY - DIMS.thigh - DIMS.shin - 0.08)) < 1e-12);
  assert.ok(Math.abs(s.lowest - 0) < 1e-3, String(s.lowest));
});

test('2 関節 IK: 届く位置へ足首のピボットを置き、膝は前へ曲がる', () => {
  for (const [ty, tz] of [[0.3, 0], [0.2, 0.2], [0.35, -0.25], [0.5, 0.1]]) {
    const r = solveTwoBone(DIMS, ty, tz);
    const s = legSoleLowest(DIMS, r.hip, r.knee, 0);
    assert.ok(Math.abs(s.ankleY - ty) < 1e-9 && Math.abs(s.ankleZ - tz) < 1e-9, `${ty},${tz}`);
    assert.ok(r.knee >= 0, '膝は前へだけ曲がる');
  }
});

test('地面より上の足は変えない(浮き・踏み込みの浮き・立っている足はそのまま)', () => {
  const [h, k] = [0.2, 0.1], base = legSoleLowest(DIMS, h, k, ankleOf(h + k)).lowest;
  for (const above of [0, 0.001, 0.01, 0.05, 0.3]) {
    const r = groundLegIK(DIMS, h, k, base - above, ankleOf);
    assert.equal(r.corrected, false, `${above}`); assert.equal(r.hip, h); assert.equal(r.knee, k);
  }
  for (const [hh, kk, g] of [[0, 0, -0.05], [0.3, 0.6, 0], [-0.4, 0.2, -0.2]]) {
    const r = groundLegIK(DIMS, hh, kk, g, ankleOf);
    if (r.sinkBefore >= -GROUND_IK.sinkEps) { assert.equal(r.corrected, false); assert.equal(r.hip, hh); assert.equal(r.knee, kk); }
  }
  const r = groundLegIK(DIMS, 0.1, 0.2, -0.3, ankleOf);   // 地面が足より下 = 浮いている
  assert.equal(r.corrected, false);
});

test('沈んだ足: 足の裏の最も低い点を地面へ上げ、前後の位置は保ち、膝は曲げる方向だけ', () => {
  for (const sink of [0.03, 0.1, 0.2, 0.3]) {
    for (const [h, k] of [[0, 0.07], [-0.3, 0.36], [0.36, 0.06], [0.2, 0.1]]) {
      const before = legSoleLowest(DIMS, h, k, ankleOf(h + k));
      const g = before.lowest + sink;                       // 地面が足より sink だけ上 = 沈んでいる
      const r = groundLegIK(DIMS, h, k, g, ankleOf);
      assert.equal(r.corrected, true, `${sink} ${h} ${k}`);
      assert.ok(Math.abs(r.sinkAfter) < 1e-3, `接地 ${r.sinkAfter}`);
      assert.ok(r.knee >= k - 1e-9, '膝は伸ばさない');
      const after = legSoleLowest(DIMS, r.hip, r.knee, r.ankle);
      assert.ok(Math.abs(after.ankleZ - before.ankleZ) < 1e-6, '足首の前後の位置は元のまま(足が滑らない)');
      // 足首(A)との整合: 足の裏の傾きは元の姿勢の値のまま(足首の上限の中なら)。背屈は上限 40°(超える時はかかとの上限 10cm を優先)
      const phi0 = h + k + ankleOf(h + k), phi = r.hip + r.knee + r.ankle;
      if (!r.dorsiOver && -r.ankle < 40 * D - 1e-9) assert.ok(Math.abs(phi - phi0) < 1e-9 || phi > phi0, '足の裏の傾き');
      assert.ok(-r.ankle <= 40 * D + 1e-6 || r.dorsiOver, `背屈 ${-r.ankle / D}`);
      assert.ok(Math.sin(Math.max(0, phi)) * 0.33 <= 0.10 + 1e-9, 'かかと ≤ 10cm');
    }
  }
});

test('補正の量は沈みに対して連続(沈み始めで 0 から。刻みを細かくすると変化も小さくなる = 跳びは無い)', () => {
  for (const [h, k] of [[0.2, 0.1], [0, 0.07], [-0.3, 0.36]]) {
    const base = legSoleLowest(DIMS, h, k, ankleOf(h + k)).lowest;
    const r0 = groundLegIK(DIMS, h, k, base + 2e-4, ankleOf);
    assert.ok(Math.abs(r0.knee - k) < 1.0 * D && Math.abs(r0.hip - h) < 1.0 * D, `onset ${h},${k}`);
    const maxStep = step => { let prev = null, m = 0; for (let sink = 0; sink <= 0.3; sink += step) {
      const r = groundLegIK(DIMS, h, k, base + sink, ankleOf); if (prev) m = Math.max(m, Math.abs(r.knee - prev.knee), Math.abs(r.hip - prev.hip)); prev = r; } return m; };
    // 伸びた脚ほど沈み始めで膝が速く曲がる(膝の角度 ∝ √沈み、脚を縮める幾何)が、刻みを細かくすると差は小さくなる
    assert.ok(maxStep(0.000625) < maxStep(0.0025) && maxStep(0.0025) < maxStep(0.01), `${h},${k}`);
    assert.ok(maxStep(0.0025) < 5 * D, `${h},${k}: ${maxStep(0.0025) / D}`);
  }
});

test('ゲーム側: 接地していて回避でない時だけ地面を渡し、体の下降(drop)は変えない。4 職だけ', () => {
  const loop = read('src/legacy/parts/13-update-loop.js');
  const player = read('src/legacy/parts/06-player-enemy.js');
  // 見た目だけの体の下がり(呼吸の bob の下がる側・構えの沈み)は地面の計算から外す(待機・構えの見た目を変えない)
  assert.match(loop, /const visualDown = Math\.min\(0, bob \+ jobCrouchY\);\s*const rootY = player\.position\.y - visualDown \+ _poseShift\.y;\s*footGroundY = \(state\.pos\.y - rootY\) \/ \(player\.scale\.y \|\| 1\);/);
  assert.match(loop, /updateFootPose\(playerMixerParts, footPlantW, footGroundY\);/);
  // 体の位置(_poseShift)・player.position は書き換えない
  const fn = loop.slice(loop.indexOf('function updateFootPose('), loop.indexOf('function updateLocomotion('));
  assert.ok(!/_poseShift\.(set|copy|y\s*=)|player\.position/.test(fn));
  assert.match(player, /playerMixerParts\.legDims = useAnkle \?/);
});
