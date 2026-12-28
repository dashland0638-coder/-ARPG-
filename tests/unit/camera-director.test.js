/* カメラの司令塔(GXR-003-1): 優先順と、移す前の計算との一致 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {
  CAMERA_ORDER, makePose, directCamera, applyCameraPose, bossTalkPose, shotPose, panPose, playPose, LOCK_ON_LOOK,
} from '../../src/core/camera-director.js';

const loop = fs.readFileSync(new URL('../../src/legacy/parts/13-update-loop.js', import.meta.url), 'utf8');
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const cam = () => { const c = new THREE.PerspectiveCamera(); c.position.set(3, 9, -4); return c; };
const SHAKE = V(0.03, -0.02, 0.05), NONE = V(0, 0, 0);
function same(a, b, msg) {
  assert.ok(a.position.distanceTo(b.position) < 1e-9, msg + ': 位置');
  assert.ok(1 - Math.abs(a.quaternion.dot(b.quaternion)) < 1e-12, msg + ': 向き');
}
const DTS = [0, 1 / 120, 1 / 60, 0.05, 0.3];

test('優先順: 上から聞き、最初に出番のある候補だけを使う。下の候補は聞かれない(時間が進まない)', () => {
  assert.deepEqual(CAMERA_ORDER, ['bossTalk', 'shipShot', 'sceneShot', 'lockOn', 'field']);
  for (let i = 0; i < CAMERA_ORDER.length; i++) {
    const asked = [];
    const src = Object.fromEntries(CAMERA_ORDER.map((k, n) => [k, () => { asked.push(k); return n >= i; }]));
    assert.equal(directCamera(src, makePose(), 0.016).key, CAMERA_ORDER[i]);
    assert.deepEqual(asked, CAMERA_ORDER.slice(0, i + 1));
  }
  assert.throws(() => directCamera({ bossTalk: () => false }, makePose(), 0.016), /shipShot/);
});

test('前のコマの画の設定(揺れ・寄せる量)が次の画へ残らない', () => {
  const pose = makePose();
  const no = () => false;
  directCamera({ bossTalk: p => { bossTalkPose(p, V(0, 0, 0), 0, 0.016); return true; } }, pose, 0.016, ['bossTalk']);
  assert.equal(pose.shake, false);
  directCamera({ bossTalk: no, field: () => true }, pose, 0.016, ['bossTalk', 'field']);
  assert.equal(pose.shake, true); assert.equal(pose.follow, 1);
});

test('会話の寄り・場面カメラ・ボス戦・探索: 移す前の計算と一致する', () => {
  for (const dt of DTS) for (const yaw of [0, 1.1, -2.7]) {
    const boss = V(5, 1.5, -7), P = V(2, 0.4, 1);
    let a = cam(), b = cam();
    // ボスとの会話(揺れは足さない)
    a.position.lerp(boss.clone().add(V(Math.sin(yaw) * 3.5, 2.2, Math.cos(yaw) * 3.5)), 1 - Math.pow(0.00002, dt)); a.lookAt(boss.x, boss.y + 1.6, boss.z);
    applyCameraPose(b, bossTalkPose(makePose(), boss, yaw, dt), SHAKE);
    // makePose の shake は true なので、bossTalkPose 自身が落としている
    same(a, b, 'bossTalk');
    // 場面カメラ(コマ落ちでも 0.1 秒ぶんまで)
    a = cam(); b = cam();
    a.position.lerp(V(8 + Math.sin(yaw) * 6.5, 2 + 9.5, 3 + Math.cos(yaw) * 6.5), 1 - Math.pow(0.004, Math.min(dt, 0.1))); a.lookAt(8, 2.8, 3); a.position.add(SHAKE);
    applyCameraPose(b, shotPose(makePose(), { x: 8, y: 2, z: 3, height: 9.5, dist: 6.5 }, yaw, 0.8, dt), SHAKE);
    same(a, b, 'shot');
    // ゆっくり移す場面カメラ
    a = cam(); b = cam();
    const from = V(1, 8, 2), look0 = V(0, 1, 0), look = V(4, 12, 4), t = dt * 2, k = Math.min(1, t / 0.5), e = k * k * (3 - 2 * k);
    a.position.lerpVectors(from, V(8 + Math.sin(yaw) * 6.5, 9.5, 3 + Math.cos(yaw) * 6.5), e); a.lookAt(look0.clone().lerp(look, e));
    const p = shotPose(makePose(), { x: 8, z: 3, height: 9.5, dist: 6.5, look }, yaw, 0.8, dt);
    applyCameraPose(b, panPose(p, from, look0, t, 0.5), NONE);
    same(a, b, 'pan');
    // ボス戦・探索
    a = cam(); b = cam();
    const spot = P.clone().add(V(Math.sin(yaw) * 6, 8, Math.cos(yaw) * 6)), l = P.clone().lerp(boss, 0.3);
    a.position.lerp(spot, 1 - Math.pow(0.001, dt)); a.lookAt(l.x, l.y + 0.75, l.z); a.position.add(SHAKE);
    applyCameraPose(b, playPose(makePose(), spot, P.x + (boss.x - P.x) * LOCK_ON_LOOK, P.y + (boss.y - P.y) * LOCK_ON_LOOK, P.z + (boss.z - P.z) * LOCK_ON_LOOK, 0.75, dt), SHAKE);
    same(a, b, 'play');
  }
});

test('配線: updateCamera は司令塔へ渡すだけ。全ての候補が登録されている', () => {
  const fn = loop.slice(loop.indexOf('function updateCamera(dt){'), loop.indexOf('function updateSunShadow('));
  assert.match(fn, /updateBattleCamera\(dt\);\n\s+directCamera\(cameraSources, camPose, dt\);\n\s+stepFinish\(camFinish, dt, finishInDanger\(\)\);\n\s+applyCameraPose\(camera, finishPose\(camPose, camFinish, camFinishQuiet\), shakeOffset\);/);
  assert.doesNotMatch(fn, /\bif\(/, '状況の分岐は候補の側へ置く');
  const src = loop.slice(loop.indexOf('const cameraSources = {'), loop.indexOf('function playCameraSpot(){'));
  for (const k of CAMERA_ORDER) assert.match(src, new RegExp(`\\n    ${k}\\(pose, dt\\)\\{`));
});
