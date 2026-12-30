/* CHAPTER1-EXPERIENCE-REBUILD-001: 探索 / 戦闘 / 特殊俯瞰の3モードカメラ(core/explore-camera.js)と、
   13-update-loop.js への組み込み。
     ・戦闘カメラの値(battle-camera.js)は変えない。追従・俯瞰の重みが何であっても、戦闘に入りきれば同じ画
     ・モードの切り替えは連続(瞬間移動に見えない)
     ・壁に埋まらない(線分と箱の当たり)
     ・特殊俯瞰の区画は「空間を理解する必要がある場所」だけ */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FOLLOW_CAMERA, VISTA_CAMERA, VISTA_ZONES, vistaZoneAt, stepLookAhead, LOOK_AHEAD, OVERVIEW_CAMERA, CLASSIC_LOOK_Y, WORLD_CAMERA_POLICY, OVERVIEW_ZONES,
  worldCameraMode, overviewZoneAt, stepWeight, easeWeight, cameraRigAt,
  cameraRayFraction, collidedDistance, stepCollideDistance, CAMERA_MIN_DIST, liftAboveGround, collideRise, COLLIDE_RISE,
  FOLLOW_USER_HEIGHT_SCALE, followFarPlane, CAMERA_FAR_DEFAULT, FOG_CULL_K,
} from '../../src/core/explore-camera.js';
import { EXPLORE_CAMERA, EXPLORE_LOOK_Y, INDOOR_CAMERA_DIST, COMBAT_CAMERA } from '../../src/core/battle-camera.js';
import { FOREST_BEATS, FOREST_PATH, distToForestPath } from '../../src/core/mansion-forest.js';

const read = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('3モードの画: 追従は低く近い・俯瞰は高い・戦闘は既存の値のまま', () => {
  const f = cameraRigAt(1, 0, 0, 0, 0);
  assert.deepEqual(f, {dist: FOLLOW_CAMERA.dist, height: FOLLOW_CAMERA.height, lookY: FOLLOW_CAMERA.lookY});
  // 目線に近い高さ(俯角 30° 未満)で、全身が収まる距離
  const pitch = Math.atan2(FOLLOW_CAMERA.height - FOLLOW_CAMERA.lookY, FOLLOW_CAMERA.dist) * 180 / Math.PI;
  assert.ok(pitch > 8 && pitch < 30, `俯角 ${pitch}`);
  assert.ok(FOLLOW_CAMERA.dist >= 4.5);
  const o = cameraRigAt(1, 1, 0, 0, 0);
  assert.deepEqual(o, {dist: OVERVIEW_CAMERA.dist, height: OVERVIEW_CAMERA.height, lookY: OVERVIEW_CAMERA.lookY});
  assert.ok(OVERVIEW_CAMERA.height > COMBAT_CAMERA.height, '特殊俯瞰は戦闘より高い');
  // 旧来の見下ろし(追従なし)は battle-camera.js の EXPLORE_CAMERA のまま
  assert.deepEqual(cameraRigAt(0, 0, 0, 0, 0), {dist: EXPLORE_CAMERA.dist, height: EXPLORE_CAMERA.height, lookY: EXPLORE_LOOK_Y});
});

test('戦闘に入りきれば、追従・俯瞰の重みに関係なく既存の戦闘カメラと同じ画(戦闘の手触りを変えない)', () => {
  for (const fw of [0, 0.3, 1]) for (const ow of [0, 0.5, 1]) for (const uh of [-3, 0, 3]) {
    const r = cameraRigAt(fw, ow, 1, 0.7, uh);
    assert.ok(near(r.dist, COMBAT_CAMERA.dist + 0.7), `dist ${fw} ${ow}`);
    assert.ok(near(r.height, COMBAT_CAMERA.height + uh));
    assert.ok(near(r.lookY, CLASSIC_LOOK_Y));
  }
});

test('ユーザーのカメラ高さ設定: 見下ろしではそのまま、追従では 1/4(地面に潜らない)', () => {
  assert.ok(near(cameraRigAt(0, 0, 0, 0, 3).height, EXPLORE_CAMERA.height + 3));
  assert.ok(near(cameraRigAt(1, 0, 0, 0, -3).height, FOLLOW_CAMERA.height - 3 * FOLLOW_USER_HEIGHT_SCALE));
  assert.ok(cameraRigAt(1, 0, 0, 0, -3).height > FOLLOW_CAMERA.lookY, '一番低い設定でも注視点より上');
});

test('切り替えは連続: 重みを少しずつ動かすと距離・高さ・注視点も少しずつしか動かない', () => {
  let w = 0, prev = cameraRigAt(0, 0, 0, 0, 0);
  for (let i = 0; i < 240; i++) {
    w = stepWeight(w, true, 1 / 60);
    const r = cameraRigAt(easeWeight(w), 0, 0, 0, 0);
    assert.ok(Math.abs(r.height - prev.height) < 0.35, '1フレームで 35cm 以上跳ばない');
    assert.ok(Math.abs(r.dist - prev.dist) < 0.1);
    prev = r;
  }
  assert.ok(w > 0.98, '4秒以内に寄りきる');
  // 追従 → 特殊俯瞰(一番高さの差が大きい切り替え)も、加減速つきで 1 フレーム 35cm 未満
  let o = 0; prev = cameraRigAt(1, 0, 0, 0, 0);
  for (let i = 0; i < 240; i++) {
    o = stepWeight(o, true, 1 / 60);
    const r = cameraRigAt(1, easeWeight(o), 0, 0, 0);
    assert.ok(Math.abs(r.height - prev.height) < 0.35, `俯瞰へ ${i}`);
    prev = r;
  }
  assert.equal(easeWeight(0), 0); assert.equal(easeWeight(1), 1); assert.ok(near(easeWeight(0.5), 0.5));
  // 途中で向きを変えても繋がる(enum を持たない)
  let x = 0.5; x = stepWeight(x, false, 1 / 60); assert.ok(x < 0.5 && x > 0.45);
  assert.equal(stepWeight(0.3, true, 0), 0.3);
});

test('世界ごとの方針: 洋館・村・船は追従、道・酒場・時計塔・訓練場は見下ろしのまま', () => {
  for (const k of ['mansion', 'duskvillage', 'ghostship']) assert.equal(worldCameraMode(k), 'follow', k);
  // 道は景色の描画回数の上限(road2.spec.js の 60)を守るため見下ろし(DEC-052)
  for (const k of ['road2', 'tavern', 'clocktower', 'training', 'waterway', 'temple', null]) assert.equal(worldCameraMode(k), 'classic', String(k));
  assert.equal(worldCameraMode('mansion', {followEnabled: false}), 'classic', '設定で見下ろしを選べる');
  assert.ok(Object.isFrozen(WORLD_CAMERA_POLICY));
});

test('特殊俯瞰の区画: 分かれ道・高低差・仕掛けだけ。森の初見の地点と戦闘の場所は入らない', () => {
  assert.ok(OVERVIEW_ZONES.length <= 8, '常時俯瞰にしない');
  for (const z of OVERVIEW_ZONES) assert.match(z.why, /branch|height|crossroads|mechanism|plates/);
  const beat = id => FOREST_BEATS[id];
  // 分かれ道の口と、跳んで渡る橋は区画の中
  assert.ok(overviewZoneAt('mansion', -54, -10) && overviewZoneAt('mansion', -76, -31));
  assert.ok(overviewZoneAt('mansion', -27, -10));
  assert.ok(overviewZoneAt('mansion', -105, -20));
  // 館が初めて見える地点・森の待ち伏せ・前庭は区画の外(その場の画は場面カメラと戦闘カメラが持つ)
  for (const id of ['sighting', 'fight', 'yard', 'entry']) {
    const b = beat(id); assert.ok(b, id);
    // 出来事の輪の中のどこにも区画が掛からない
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2;
      assert.equal(overviewZoneAt('mansion', b.x + Math.cos(a) * b.r, b.z + Math.sin(a) * b.r), null, id);
    }
    assert.equal(overviewZoneAt('mansion', b.x, b.z), null, id);
  }
  // 区画は本道に掛かる(道から外れた所に置いても意味がない)
  for (const z of OVERVIEW_ZONES.filter(z => z.world === 'mansion' && z.why.startsWith('forest-branch'))) {
    const cx = (z.minX + z.maxX) / 2, cz = (z.minZ + z.maxZ) / 2;
    assert.ok(distToForestPath(cx, cz) < 6, z.why);
  }
  assert.equal(overviewZoneAt('tavern', -27, -10), null, '世界が違えば当たらない');
  assert.ok(FOREST_PATH.length > 2);
});

test('壁との当たり: 線分と箱。当たらなければ 1、手前の壁で止まる、立っている箱は無視、高さの帯の外は無視', () => {
  const walls = [{minX: 2, maxX: 3, minZ: -1, maxZ: 1}];
  assert.equal(cameraRayFraction(0, 0, 0, 5, walls, 0), 1, '別の方向');
  const f = cameraRayFraction(0, 0, 5, 0, walls, 0);
  assert.ok(near(f, 0.4), String(f));
  assert.ok(cameraRayFraction(0, 0, 5, 0, walls, 0.35) < f, '半径ぶん手前');
  assert.equal(cameraRayFraction(2.5, 0, 6, 0, walls, 0), 1, '注視点を含む箱は無視');
  assert.equal(cameraRayFraction(0, 0, 5, 0, [{...walls[0], noCamera: true}], 0), 1);
  const band = [{minX: 2, maxX: 3, minZ: -1, maxZ: 1, y0: 10, y1: 14}];
  assert.equal(cameraRayFraction(0, 0, 5, 0, band, 0, 0), 1, '別の階の壁');
  assert.ok(cameraRayFraction(0, 0, 5, 0, band, 0, 11) < 1, '同じ階の壁');
  // 2つの壁なら近い方
  assert.ok(near(cameraRayFraction(0, 0, 10, 0, [{minX: 6, maxX: 7, minZ: -1, maxZ: 1}, ...walls], 0), 0.2));
  assert.equal(cameraRayFraction(0, 0, 5, 0, null), 1);
  // 細い柱(幹・杭)では詰めない。細くても長い壁(柵の列)では詰める
  assert.equal(cameraRayFraction(0, 0, 5, 0, [{minX: 2, maxX: 2.6, minZ: -0.3, maxZ: 0.3}], 0), 1);
  assert.ok(cameraRayFraction(0, 0, 5, 0, [{minX: 2, maxX: 2.6, minZ: -3, maxZ: 3}], 0) < 1);
});

test('詰めた距離: 最短距離を割らない・詰めるのは速く戻すのはゆっくり', () => {
  assert.equal(collidedDistance(5.4, 1), 5.4);
  assert.ok(near(collidedDistance(5.4, 0.5), 2.7));
  assert.equal(collidedDistance(5.4, 0), CAMERA_MIN_DIST);
  const inStep = stepCollideDistance(5.4, 2, 1 / 60), outStep = stepCollideDistance(2, 5.4, 1 / 60);
  assert.ok(5.4 - inStep > outStep - 2, '詰める方が速い');
  assert.equal(stepCollideDistance(0, 3, 1 / 60), 3, '初回はそのまま');
  // 詰めたぶんだけ上がる(壁際では頭越し)。詰めていなければ上げない
  assert.equal(collideRise(5.4, 5.4), 0);
  assert.ok(near(collideRise(0, 5.4), COLLIDE_RISE));
  assert.ok(collideRise(2, 5.4) > collideRise(4, 5.4));
});

test('地面に潜らない', () => {
  assert.equal(liftAboveGround(2, null), 2);
  assert.equal(liftAboveGround(2, 0), 2);
  assert.ok(near(liftAboveGround(2, 1.8), 2.6));
});

test('組み込み: 戦闘の距離・高さの書き手は applyCameraProfile のまま。毎フレームの割り当てを足さない', () => {
  const loop = read('13-update-loop.js');
  const a = loop.indexOf('function applyCameraProfile(');
  const body = loop.slice(a, loop.indexOf('\n  }\n', a));
  assert.match(body, /const fw = easeWeight\(camFollowW\), ow = easeWeight\(camOverviewW\);/);
  assert.match(body, /cameraRigAt\(fw, ow, combatCamBlend, combatDistBonus, camHeightUserOffset, _camRig,\s+camLowRig, /);
  assert.doesNotMatch(body, /new THREE|\{dist:|\[\]/, '割り当てなし');
  // 壁で詰めるのは追従の重みだけ(見下ろし・俯瞰・戦闘は詰めない)
  assert.match(body, /const cw = fw \* \(1 - ow\) \* \(1 - combatCamBlend\);/);
  // 入場の瞬間は目標に合わせる(画が飛んで見えない)
  const m = loop.slice(loop.indexOf('function updateCameraMode('), loop.indexOf('function applyCameraProfile('));
  assert.match(m, /if\(camModeWorld !== currentWorldKey\)/);
  // Review R1: ボスのロックオン中は追従へ落とさない(構えが切れても高い画のまま)
  assert.match(m, /const boss = findLockOnBoss\(\), wantF = !boss && cameraWantsFollow\(\), wantO = !boss && cameraWantsOverview\(\);/);
  // 注視点の高さは見下ろし・戦闘では従来の 0.75(CLASSIC_LOOK_Y)
  assert.equal((loop.match(/playPose\(pose, playCameraSpot\(\),[^;]*, camLookY, dt\);/g) || []).length, 2, 'ボスのロックオンと通常の追従');
  assert.equal(CLASSIC_LOOK_Y, 0.75);
  assert.match(loop, /const COMBAT_CAMERA_Y_OFFSET = 0\.75;/);
  // 地面の持ち上げは追従の時だけ
  assert.match(loop, /function liftCameraAboveGround\(p\)\{\n\s+if\(camFollowW < 0\.01\) return p;/);
});

test('設定とセーブ: 探索カメラ(俯瞰 / 背後)は設定に残る。以前の camFollowOn は読まず、既定は広い俯瞰', () => {
  const save = read('09-save-load.js');
  assert.match(save, /camAutoOn, camInvertOn, camHeightIdx, camBehindOn/);
  assert.match(save, /if\(typeof data\.camBehindOn === 'boolean'\)\{ camBehindOn = data\.camBehindOn; \}/);
  assert.doesNotMatch(save, /data\.camFollowOn/);
  assert.match(read('13-update-loop.js'), /let camBehindOn = false;/);
  const hud = read('14-hud-boot.js');
  assert.match(hud, /set-camfollow/);
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="set-camfollow"/);
});

test('移動・攻撃・回避の操作は変えない: 移動はカメラ相対のまま、自動回転は updateInput だけ', () => {
  const loop = read('13-update-loop.js');
  const mode = loop.slice(loop.indexOf('function updateCameraMode('), loop.indexOf('function liftCameraAboveGround('));
  assert.doesNotMatch(mode, /state\.camYaw\s*=/, 'カメラのモード側は向きを書かない');
  assert.doesNotMatch(mode, /moveInput|state\.facing\s*=/);
});

test('追従の遠くの描画は霧で見えなくなる距離で切る(見下ろし・俯瞰は今までどおり)', () => {
  assert.equal(followFarPlane(0, 0.02), CAMERA_FAR_DEFAULT);
  assert.equal(followFarPlane(1, 0), CAMERA_FAR_DEFAULT, '霧が無ければ切らない');
  const far = followFarPlane(1, 0.02);
  assert.ok(near(far, 100));
  // 切る距離での霧の透過は 2% 未満(霧の色に溶けて見えない)
  assert.ok(Math.exp(-Math.pow(0.02 * far, 2)) < 0.02);
  assert.ok(followFarPlane(1, 0.5) >= 60, '近すぎない');
  assert.equal(FOG_CULL_K, 2.0);
  const loop = read('13-update-loop.js');
  assert.match(loop, /const far = followFarPlane\(camFollowW \* \(1 - camOverviewW\), dens\);/);
  assert.match(loop, /if\(Math\.abs\(camera\.far - far\) > 2\)\{ camera\.far = far; camera\.updateProjectionMatrix\(\); \}/);
});

test('GXR-003-2: 見せ場は短い区画だけ。低く引いた画で、塔では階の高さも見る', () => {
  assert.equal(VISTA_ZONES.length, 5);
  for (const z of VISTA_ZONES) assert.ok(z.maxX - z.minX <= 36 && z.maxZ - z.minZ <= 36, z.why);
  assert.equal(vistaZoneAt('clocktower', -260, 0, 40), null, '下の階では効かない');
  assert.equal(vistaZoneAt('clocktower', -260, 34, 40).why, 'tower-belfry');
  assert.equal(vistaZoneAt('mansion', 0, 0, -36).why, 'manor-front');
  assert.equal(vistaZoneAt('mansion', 0, 0, -60), null);
  assert.equal(vistaZoneAt('tavern', 0, 0, 0), null);
  const v = cameraRigAt(1, 0, 0, 0, 0, null, VISTA_CAMERA);
  assert.deepEqual(v, { ...VISTA_CAMERA });
  assert.ok(VISTA_CAMERA.height < EXPLORE_CAMERA.height / 2);
  assert.equal(cameraRigAt(0, 0, 0, 0, 0, null, VISTA_CAMERA, INDOOR_CAMERA_DIST).dist, INDOOR_CAMERA_DIST);
  assert.ok(INDOOR_CAMERA_DIST < EXPLORE_CAMERA.dist, '屋内は近づく');
  assert.equal(OVERVIEW_ZONES.filter(z => z.mechanism).length, 2, '俯瞰の設定で真上から見るのは仕掛けだけ');
});

test('GXR-003-2: 走る先を多く見せる。どの向きでも進む向きへ寄り、止まれば戻る。横は控えめ', () => {
  const run = (vx, vz, yaw, w = 1) => { const c = { x: 0, z: 0 }; for (let i = 0; i < 600; i++) stepLookAhead(c, vx, vz, yaw, w, 1 / 60); return c; };
  for (const yaw of [0, 1, -2.4]) {
    const f = [-Math.sin(yaw), -Math.cos(yaw)], a = run(f[0] * 5, f[1] * 5, yaw), s = run(-f[1] * 5, f[0] * 5, yaw);
    assert.ok(near(a.x, f[0] * LOOK_AHEAD, 1e-3) && near(a.z, f[1] * LOOK_AHEAD, 1e-3));
    assert.ok(s.x * -f[1] + s.z * f[0] > 1 && Math.hypot(s.x, s.z) < LOOK_AHEAD * 0.6);
  }
  assert.deepEqual(run(5, 0, 0, 0), { x: 0, z: 0 }, '戦闘中は効かない');
  const c = { x: 2, z: 0 }; for (let i = 0; i < 400; i++) stepLookAhead(c, 0, 0, 0, 1, 1 / 60); assert.ok(Math.abs(c.x) < 0.01);
  const d = { x: 0, z: 0 }; stepLookAhead(d, 0, -5, 0, 1, 1 / 60); assert.ok(Math.abs(d.z) < 0.08, '急にずれない');
});
