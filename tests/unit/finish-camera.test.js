/* 決めの演出のカメラ(core/finish-camera.js、DEC-083) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FINISH_DANGER_PUSH, FINISH_SHOTS, finishPose, makeFinish, startFinish, stepFinish } from '../../src/core/finish-camera.js';

const AT = { x: 1, y: 0, z: 3 };
const pose = key => ({ key: key || 'lockOn', x: 0, y: 8, z: -6, lookX: 0, lookY: 1, lookZ: 1 });
const len = p => Math.hypot(p.x - p.lookX, p.y - p.lookY, p.z - p.lookZ);
const run = (s, sec, danger) => { for (let t = 0; t < sec; t += 1 / 60) stepFinish(s, 1 / 60, danger); return s; };

test('始まりと終わりで画が元のまま。途中だけ寄る', () => {
  for (const kind of Object.keys(FINISH_SHOTS)) {
    const s = makeFinish(); startFinish(s, kind, AT, 1);
    assert.deepEqual(finishPose(pose(), s), pose(), `${kind}: 始まり`);
    run(s, FINISH_SHOTS[kind].sec * 0.4);
    assert.ok(len(finishPose(pose(), s)) < len(pose()), `${kind}: 寄る`);
    run(s, FINISH_SHOTS[kind].sec);
    assert.equal(s.kind, null); assert.deepEqual(finishPose(pose(), s), pose(), `${kind}: 終わり`);
  }
});

test('画が跳ばない: 1 フレームの動きに上限がある', () => {
  for (const kind of Object.keys(FINISH_SHOTS)) {
    const s = makeFinish(); startFinish(s, kind, AT, 1);
    let prev = pose();
    for (let i = 0; i < 120; i++) { stepFinish(s, 1 / 60, i > 20 && i < 40); const p = finishPose(pose(), s); assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) < 0.6, `${kind} ${i}`); prev = p; }
  }
});

test('床の印が出ている間は回り込まず、寄りもごく浅い。途中で出たら 0.25 秒で戻す', () => {
  const s = makeFinish(); startFinish(s, 'execute', AT, 1); run(s, 0.3); run(s, 0.25, true);
  const p = finishPose(pose(), s), b = pose();
  assert.ok(len(p) >= len(b) * (1 - FINISH_DANGER_PUSH) - 1e-6);
  assert.equal(p.lookX, b.lookX); assert.equal(p.lookZ, b.lookZ);
  assert.ok(Math.abs(Math.atan2(p.x - p.lookX, p.z - p.lookZ) - Math.atan2(b.x - b.lookX, b.z - b.lookZ)) < 1e-9);
});

test('軽い演出は重い演出に割り込まない。2 回目から短い(ボス撃破は毎回同じ)', () => {
  const s = makeFinish(); assert.ok(startFinish(s, 'execute', AT, 1)); assert.ok(!startFinish(s, 'finish', AT, 1)); assert.ok(startFinish(s, 'bossDown', AT, 1));
  const first = s.sec; run(s, 3); startFinish(s, 'bossDown', AT, 1); assert.equal(s.sec, first);
  run(s, 3); startFinish(s, 'execute', AT, 1); assert.ok(s.sec < FINISH_SHOTS.execute.sec);
});

test('会話や場面の画には足さない。「控えめ」は寄りだけ', () => {
  const s = makeFinish(); startFinish(s, 'ult', AT, 1); run(s, 0.3);
  assert.deepEqual(finishPose(pose('dialogue'), s), pose('dialogue'));
  const q = finishPose(pose(), s, true); assert.equal(q.lookX, 0); assert.equal(q.x, 0); assert.ok(len(q) < len(pose()));
});

test('操作・時間・当たりに触らない: カメラの向きやゲームの時間へ書き込まない', () => {
  const src = readFileSync(new URL('../../src/core/finish-camera.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /camYaw|hitStop|timeScale|state\./);
});
