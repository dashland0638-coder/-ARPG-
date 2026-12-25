/* CHARACTER-BODY-001 足首(A): 足首の角度の規則(core/foot-pose.js)と、ゲーム側の接続(4 職だけ・影の旅人は対象外) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOOT_POSE, footAnklePitch, heelLiftMaxAngle } from '../../src/core/foot-pose.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const D = Math.PI / 180;
const L = 0.33;   // かかと〜つま先の先端(06 の footHeelToToe)

test('接地: 小さな脛の傾きは足首で吸収して足の裏を床と平行にする(前足・後ろ足)', () => {
  for (const deg of [-30, -10, -3, 0, 3, 10, 19.9]) {
    const r = footAnklePitch(deg * D, L, 1);
    assert.ok(Math.abs(r.footPitch) < 1e-9, `${deg}°`);
    assert.ok(Math.abs(r.ankle + deg * D) < 1e-9);
  }
});

test('後ろ足: かかとは脛の傾きに比例して上がり、上限は 10cm(常に上限まで上げない)', () => {
  const cap = heelLiftMaxAngle(L, FOOT_POSE.heelCapM);
  let prev = -1;
  for (let deg = 20; deg <= 60; deg += 2) {
    const r = footAnklePitch(deg * D, L, 1);
    assert.ok(r.heelLift <= FOOT_POSE.heelCapM + 1e-9, `${deg}°: ${r.heelLift}`);
    assert.ok(r.heelLift >= prev - 1e-12, '単調');
    prev = r.heelLift;
  }
  assert.ok(footAnklePitch(25 * D, L, 1).heelLift < 0.05, '25° ではまだ小さい');
  assert.ok(Math.abs(footAnklePitch(46 * D, L, 1).footPitch - cap) < 1e-9, '46°(盗賊の踏み込み)で上限');
  assert.ok(Math.abs(Math.sin(cap) * L - 0.10) < 1e-9);
});

test('背屈の上限 40°。かかとの上限と矛盾するときは足の裏(かかと 10cm)を優先し、背屈が上限を超える', () => {
  const cap = heelLiftMaxAngle(L);
  for (let deg = 20; deg <= 40 + cap / D - 0.1; deg += 1) {
    const r = footAnklePitch(deg * D, L, 1);
    assert.ok(-r.ankle <= FOOT_POSE.dorsiHard + 1e-9, `${deg}°`);
    assert.equal(r.dorsiOver, false);
  }
  const over = footAnklePitch((40 + cap / D + 5) * D, L, 1);
  assert.equal(over.dorsiOver, true);
  assert.ok(Math.abs(over.heelLift - 0.10) < 1e-9, 'かかとは上限のまま');
});

test('前足: 底屈で床と平行に戻す。上限 46° を超えた分だけつま先が上がる', () => {
  assert.ok(Math.abs(footAnklePitch(-23 * D, L, 1).footPitch) < 1e-9, '盗賊の前足 −23° は平ら');
  const r = footAnklePitch(-56 * D, L, 1);
  assert.ok(Math.abs(r.ankle - FOOT_POSE.plantarMax) < 1e-9);
  assert.ok(Math.abs(r.footPitch + 10 * D) < 1e-9);
});

test('空中(plant 0)は今までどおり足首を曲げない。接地との間は連続', () => {
  for (const deg of [-30, 0, 30, 50]) assert.equal(Math.abs(footAnklePitch(deg * D, L, 0).ankle), 0);
  const a = footAnklePitch(30 * D, L, 0.5).ankle, b = footAnklePitch(30 * D, L, 1).ankle;
  assert.ok(Math.abs(a - b / 2) < 1e-12);
  // 脛の傾きに対して連続(細かく刻んでも跳ばない)
  let prev = footAnklePitch(-60 * D, L, 1).ankle;
  for (let deg = -60; deg <= 70; deg += 0.25) { const v = footAnklePitch(deg * D, L, 1).ankle; assert.ok(Math.abs(v - prev) < 0.6 * D, `${deg}°`); prev = v; }
});

test('ゲーム側: 4 職だけ足首のピボット(影の旅人は膝の子のまま)、毎フレームの姿勢の最後に当てる', () => {
  const player = read('src/legacy/parts/06-player-enemy.js');
  const loop = read('src/legacy/parts/13-update-loop.js');
  assert.match(player, /const useAnkle = !oldWanderer;/);
  assert.match(player, /const oldWanderer = classDef\.charKey === 'wanderer' && !sheetBody;/);   // 今までの影の旅人の体だけ。新しい姿は足首を持つ
  assert.match(player, /playerMixerParts\.ankleL = useAnkle \? ankles\[0\] : null;/);
  assert.match(player, /playerMixerParts\.footHeelToToe = \(0\.18 \+ 0\.10\/2\) - \(0\.03 - 0\.26\/2\);/);
  // 回避の間は曲げない(接地の重みの目標が 0)
  assert.match(loop, /const footPlantTarget = \(state\.grounded && !state\.dodging\) \? 1 : 0;/);
  // updateLocomotion の中で、applyPoseShift(体の移動)と updateGrip(武器)の前
  const a = loop.indexOf('updateFootPose(playerMixerParts, footPlantW, footGroundY);');
  assert.ok(a > 0 && a < loop.indexOf('applyPoseShift();    // the lunge') && a > loop.indexOf('applyCombatPose(dt, moving);'));
  // 影の旅人の加入前の姿(14-dungeon-road.js)は足首を持たない
  assert.ok(!/ankle/i.test(read('src/legacy/parts/14-dungeon-road.js')));
});
