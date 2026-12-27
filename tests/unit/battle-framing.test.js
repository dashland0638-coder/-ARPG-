/* 戦闘の構図(core/battle-framing.js、GXR-003-3 / 003-4)。
   「頭と足元が枠に収まる」を、画面の大きさ 3 種 × ボス 5 体の背丈 × 距離 3 つで確かめる */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  HERO_H, HERO_BAND, FIELD_ZOOM_MAX, BOSS_ZOOM_MAX, safeFrame, bossRig, choosePitch, allInFrame, neededZoom,
  chooseSlide, sideToTurn, stepZoom, stepPitch, PITCH_MAX_SPEED, turnCamToward, TURN_MAX_FIELD, TURN_MAX_BOSS, TURN_DEAD_BOSS,
} from '../../src/core/battle-framing.js';
import { viewFov, screenLayout } from '../../src/core/portrait-layout.js';
import { PLAYER_HEIGHT } from '../../src/core/foe-size.js';

// [名前, 窓, 上の HUD(px、ボスの体力の線の下端)]
const SCREENS = [['iPhone 横', { w: 844, h: 390 }, 62], ['iPhone 縦', { w: 390, h: 844 }, 140], ['PC', { w: 1280, h: 720 }, 62]];
// 実機の形を測った背の高さ(tools/baseline/autoplay.mjs の tall)と、体に入れない距離
const BOSSES = [['館の主', 4.0], ['村の残響', 4.1], ['船長', 5.1], ['時計塔の守り', 6.8], ['大角', 2.7]];

function view(s) {
  const lay = screenLayout({ ...s[1], started: true, isTouchDevice: s[0] !== 'PC' }), aspect = lay.viewW / lay.viewH;
  return { aspect, tanHalf: Math.tan(viewFov(aspect, lay.portrait) * Math.PI / 360), frame: safeFrame(lay.viewH, s[2]) };
}
function points(rig, k, d, h) {
  const D = rig.dist * k, H = rig.height * k;
  return [{ f: D, l: 0, v0: -H, v1: HERO_H - H }, { f: D + d, l: 0, v0: -H, v1: h - H }];
}

test('主人公の背丈は foe-size.js と同じ', () => assert.equal(HERO_H, PLAYER_HEIGHT));

test('5 ボス × 3 距離 × 3 画面: 頭・足元・自分が HUD を除いた枠に収まり、自分は画面の 12% 以上', () => {
  for (const s of SCREENS) for (const [name, h] of BOSSES) for (const d of [2.4, 5, 8]) {
    const v = view(s), rig = { ...bossRig(h), lookY: 0.75 }, foe = [{ x: 0, z: -d, y: 0, h }];
    const k = neededZoom(foe, 1, 0, rig, v.tanHalf, v.aspect, v.frame, BOSS_ZOOM_MAX);
    const pts = points(rig, k, d, h), p = choosePitch(pts, v.tanHalf, v.frame, Math.atan2(rig.lookY - rig.height * k, rig.dist * k));
    const at = `${s[0]} ${name} ${d}m zoom ${k.toFixed(2)}`;
    assert.ok(allInFrame(pts, v.tanHalf, v.aspect, v.frame, p), at);
    const y = q => Math.tan(Math.atan2(q, pts[0].f) - p) / v.tanHalf;
    assert.ok((y(pts[0].v1) - y(pts[0].v0)) / 2 > 0.12, '自分の大きさ ' + at);
  }
});

test('以前の画(距離 6・高さ 8・見る高さ 0.75)では、ボスの頭が枠から出ていた', () => {
  const v = view(SCREENS[0]), pts = points({ dist: 6, height: 8 }, 1, 5, 4.0);
  assert.equal(allInFrame(pts, v.tanHalf, v.aspect, v.frame, Math.atan2(0.75 - 8, 6)), false);
});

test('相手が居なければ引かない。引くのは上限まで。後ろの敵でも自分は画面の中央 60% に残る', () => {
  const v = view(SCREENS[1]), rig = { dist: 6, height: 8, lookY: 0.75 };
  assert.equal(neededZoom([], 0, 0, rig, v.tanHalf, v.aspect, v.frame, FIELD_ZOOM_MAX), 1);
  assert.equal(neededZoom([{ x: 0, z: -2, y: 0, h: 2.6 }], 1, 0, rig, v.tanHalf, v.aspect, v.frame, FIELD_ZOOM_MAX), 1, '近い敵では引かない');
  assert.equal(neededZoom([{ x: 40, z: 0, y: 0, h: 2.6 }], 1, 0, rig, v.tanHalf, v.aspect, v.frame, FIELD_ZOOM_MAX), FIELD_ZOOM_MAX);
  for (const z of [-30, -8, 4, 5.5]) {
    const pts = points(rig, 1, -z, 3), p = choosePitch(pts, v.tanHalf, v.frame, -0.88);
    const y = Math.tan(Math.atan2((pts[0].v0 + pts[0].v1) / 2, pts[0].f) - p) / v.tanHalf;
    assert.ok(Math.abs(y) <= HERO_BAND + 1e-9, `z ${z}: ${y}`);
  }
});

test('カメラの向きに関係なく、画面の奥・手前・左右を正しく見る', () => {
  const v = view(SCREENS[0]), rig = { dist: 6, height: 8, lookY: 0.75 };
  for (const yaw of [0, 1, Math.PI / 2, -2.5]) {
    const f = d => [{ x: -Math.sin(yaw) * d, z: -Math.cos(yaw) * d, y: 0, h: 2.6 }];
    assert.equal(neededZoom(f(3), 1, yaw, rig, v.tanHalf, v.aspect, v.frame, 1.2), neededZoom([{ x: 0, z: -3, y: 0, h: 2.6 }], 1, 0, rig, v.tanHalf, v.aspect, v.frame, 1.2));
  }
});

test('縦画面: 真横の敵は横へずらして入れる。それでも入らない攻撃の側だけ、向きを回すと答える', () => {
  const v = view(SCREENS[1]), D = 7, H = 9.4;
  const at = l => [{ f: D, l: 0, v0: -H, v1: HERO_H - H }, { f: D, l, v0: -H, v1: 2.6 - H }];
  const solve = l => { const p = at(l), pitch = choosePitch(p, v.tanHalf, v.frame, -0.9); return [p, pitch, chooseSlide(p, v.tanHalf, v.aspect, v.frame, pitch)]; };
  assert.equal(solve(2)[2], 0, '入っている間はずらさない');
  for (const s of [1, -1]) {
    const [p, pitch, slide] = solve(5.5 * s);
    assert.ok(slide * s > 0.3 && allInFrame(p, v.tanHalf, v.aspect, v.frame, pitch, 2, slide), `ずらす量 ${slide}`);
    assert.equal(sideToTurn(p, v.tanHalf, v.aspect, v.frame, pitch, slide, [true]), 0);
    const [q, pitch2, slide2] = solve(12 * s);
    assert.equal(sideToTurn(q, v.tanHalf, v.aspect, v.frame, pitch2, slide2, [true]), s);
    assert.equal(sideToTurn(q, v.tanHalf, v.aspect, v.frame, pitch2, slide2, [false]), 0, '攻撃していない敵のためには回さない');
  }
});

test('引くのは速く、戻すのは一拍おいてゆっくり。目標が小さく揺れる間は動かない', () => {
  const dt = 1 / 60, s = { zoom: 1, hold: 0 };
  for (let i = 0; i < 30; i++) stepZoom(s, 1.2, dt);
  assert.ok(s.zoom > 1.16, `0.5 秒(予兆の長さの内)で引く ${s.zoom}`);
  const z = s.zoom;
  for (let i = 0; i < 40; i++) stepZoom(s, 1, dt);
  assert.equal(s.zoom, z, '一拍は戻さない');
  for (let i = 0; i < 400; i++) stepZoom(s, 1, dt);
  assert.ok(s.zoom < 1.05);
  const q = { zoom: 1.1, hold: 0 };
  for (let i = 0; i < 120; i++) stepZoom(q, 1.1 + (i % 2 ? 0.02 : -0.02), dt);
  assert.equal(q.zoom, 1.1);
});

test('向きの速さの上限: 通常戦は毎秒 60 度、ボスは 100 度。小さなずれでは回さない', () => {
  const dt = 1 / 60;
  assert.ok(Math.abs(TURN_MAX_FIELD - Math.PI / 3) < 1e-9);
  for (const max of [TURN_MAX_FIELD, TURN_MAX_BOSS]) {
    let y = 3; for (let i = 0; i < 300; i++) { const n = turnCamToward(y, -2, 1, max, dt); assert.ok(Math.abs(n - y) <= max * dt + 1e-9); y = n; }
    assert.ok(Math.abs(Math.sin(y + 2)) < 1e-6, '最短の回り方で着く');
  }
  assert.equal(turnCamToward(1, 1 + TURN_DEAD_BOSS * 0.9, 1, TURN_MAX_BOSS, dt, TURN_DEAD_BOSS), 1);
  let p = 0; for (let i = 0; i < 60; i++) { const n = stepPitch(p, 1, dt); assert.ok(n - p <= PITCH_MAX_SPEED * dt + 1e-9); p = n; }
});

test('つなぎ込み: ボスの追尾と通常戦の両方で使い、探索の間は効かない', () => {
  const loop = fs.readFileSync(new URL('../../src/legacy/parts/13-update-loop.js', import.meta.url), 'utf8');
  assert.equal((loop.match(/\n {6}framePose\(pose, dt(, true)?\);/g) || []).length, 2);
  assert.match(loop, /if\(frameW <= 0\)\{ frameTurn = 0; return; \}/);
  assert.match(loop, /!findLockOnBoss\(\) && !frameTurn\)/, '回す仕組みが重なって速くならない');
  assert.match(loop, /TURN_MAX_BOSS, dt, TURN_DEAD_BOSS\)/);
});
