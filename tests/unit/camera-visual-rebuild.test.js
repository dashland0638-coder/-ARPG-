/* CAMERA-VISUAL-REBUILD-001: 壁際で寄りすぎない背面カメラ・壁の透過・狭い所の見下ろし・洋館の壁の部品。
     ・回り込み(chooseSwing)は開けた所では回さず、壁の側では開いた角度を選ぶ。最大角は SWING_MAX
     ・透かせる屋内では SEE_MIN_DIST より寄らない(従来は 0.8m まで寄った)
     ・狭さの判定はヒステリシスと継続時間を持つ(一瞬の柱では切り替わらない・往復しない)
     ・透過のシェーダは注視点より奥を透かさない(差し込み文字列で確かめる)
     ・洋館の壁: 当たり判定の帯は従来と同じ。見た目の部品は帯から最大 0.14m しか張り出さず、開口を狭めない */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FOLLOW_CAMERA, CAMERA_MIN_DIST, collidedDistance, cameraRayFraction,
  chooseSwing, stepSwing, SWING_MAX, SWING_STEPS, seeThroughDistance, SEE_MIN_DIST, SEE_RISE, COLLIDE_RISE,
  lateralClearance, stepCrampState, CRAMP_ENTER_TIME, CRAMP_EXIT_TIME, CRAMP_WIDTH, CRAMP_WIDTH_EXIT, CRAMP_ENTER, CRAMP_EXIT,
  stepSeeAmount, SEE_IN_TIME, SEE_OUT_TIME, clampBelowCeiling, CEILING_MARGIN,
  seeNearDistance, clearOfWalls, CAMERA_RADIUS, isSeeWall, isSolidWall,
} from '../../src/core/explore-camera.js';
import { createSeeThroughUniforms, injectSeeThrough, attachSeeThrough, setSeeThrough, SEE_THROUGH_KEY } from '../../src/render/see-through.js';
import {
  manorRoomPieces, manorLayoutPieces, manorWallPieces, manorOpeningPieces, manorRoomHeight, manorCeilingAt, pilasterStations,
  MANOR_WALL_T, MANOR_OUT, MANOR_HEIGHT, MANOR_HEADER_Y, MANOR_PILASTER_STEP,
} from '../../src/core/manor-architecture.js';

const read = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');

/* 部屋の箱: x -3..3 の通路の壁(東西 2 本)。カメラは南(+z)側 */
const wallE = { minX: 2.65, maxX: 3.35, minZ: -20, maxZ: 20 };
const wallW = { minX: -3.35, maxX: -2.65, minZ: -20, maxZ: 20 };

test('回り込み: 開けた所では回さない(角度 0)', () => {
  const r = chooseSwing(0, 0, 0, FOLLOW_CAMERA.dist, [], 0, 0);
  assert.equal(r.swing, 0);
  assert.equal(r.fraction, 1);
});

test('回り込み: 背後の真後ろだけを塞ぐ柱があると、開いた横の角度を選ぶ。最大 SWING_MAX', () => {
  const pillar = { minX: -0.55, maxX: 0.55, minZ: 3.0, maxZ: 4.1 };   // 幅 1.1m(細い柱 CAMERA_THIN より太い)
  const f0 = cameraRayFraction(0, 0, 0, FOLLOW_CAMERA.dist, [pillar]);
  assert.ok(f0 < 0.5);
  const r = chooseSwing(0, 0, 0, FOLLOW_CAMERA.dist, [pillar], 0, 0);
  assert.notEqual(r.swing, 0);
  assert.ok(Math.abs(r.swing) <= SWING_MAX + 1e-9);
  assert.ok(r.fraction > f0);
  assert.ok(SWING_STEPS.every(a => Math.abs(a) <= SWING_MAX + 1e-9));
});

test('回り込み: 今の角度に近い側を選び続ける(左右に振れない)', () => {
  const pillar = { minX: -0.55, maxX: 0.55, minZ: 3.0, maxZ: 4.1 };
  const a = chooseSwing(0, 0, 0, FOLLOW_CAMERA.dist, [pillar], 0, 0.42);
  const b = chooseSwing(0, 0, 0, FOLLOW_CAMERA.dist, [pillar], 0, -0.42);
  assert.ok(a.swing > 0 && b.swing < 0);
});

test('回り込みの追従は滑らか(1 フレームで目標へ飛ばない)', () => {
  const s = stepSwing(0, 0.42, 1 / 60);
  assert.ok(s > 0 && s < 0.05);
  assert.equal(stepSwing(0.2, 0.42, 0), 0.2);
});

test('透かせる屋内では SEE_MIN_DIST より寄らない(従来は CAMERA_MIN_DIST まで寄った)', () => {
  const d = FOLLOW_CAMERA.dist;
  assert.equal(collidedDistance(d, 0), CAMERA_MIN_DIST);
  assert.equal(seeThroughDistance(d, 0), SEE_MIN_DIST);
  assert.ok(SEE_MIN_DIST >= 4 && SEE_MIN_DIST < d);
  assert.equal(seeThroughDistance(d, 1), d);
  assert.equal(seeThroughDistance(d, 0.9), d * 0.9);
  assert.ok(SEE_RISE < COLLIDE_RISE * 0.5);
});

test('左右の空き: 通路の幅を測る(カメラの向きに直角)', () => {
  const w = lateralClearance(0, 0, 0, [wallE, wallW], 0);
  assert.ok(Math.abs(w - 2 * 2.65) < 1e-6);
  assert.equal(lateralClearance(0, 0, 0, [], 0), 6);
});

test('狭さの判定: 継続時間を満たすまで入らない(一瞬の柱では切り替わらない)', () => {
  const s = { cramped: false, t: 0 };
  for (let i = 0; i < Math.floor(CRAMP_ENTER_TIME * 60) - 2; i++) stepCrampState(s, 0.1, 6, 1 / 60);
  assert.equal(s.cramped, false);
  stepCrampState(s, 1, 6, 1 / 60);            // 一瞬開ける → 数え直し
  assert.equal(s.t, 0);
  for (let i = 0; i < Math.ceil(CRAMP_ENTER_TIME * 60) + 1; i++) stepCrampState(s, 0.1, 6, 1 / 60);
  assert.equal(s.cramped, true);
});

test('狭さの判定: 幅が狭いだけでも入る。戻るのは広い閾値を CRAMP_EXIT_TIME 続けた時だけ(往復しない)', () => {
  const s = { cramped: false, t: 0 };
  for (let i = 0; i < 60; i++) stepCrampState(s, 1, CRAMP_WIDTH - 0.2, 1 / 60);
  assert.equal(s.cramped, true);
  // 入る閾値と戻る閾値の間(ヒステリシスの帯)では戻らない
  for (let i = 0; i < 600; i++) stepCrampState(s, 1, (CRAMP_WIDTH + CRAMP_WIDTH_EXIT) / 2, 1 / 60);
  assert.equal(s.cramped, true);
  for (let i = 0; i < 600; i++) stepCrampState(s, (CRAMP_ENTER + CRAMP_EXIT) / 2, 6, 1 / 60);
  assert.equal(s.cramped, true);
  for (let i = 0; i < Math.floor(CRAMP_EXIT_TIME * 60) - 2; i++) stepCrampState(s, 1, 6, 1 / 60);
  assert.equal(s.cramped, true);
  for (let i = 0; i < 4; i++) stepCrampState(s, 1, 6, 1 / 60);
  assert.equal(s.cramped, false);
  assert.ok(CRAMP_EXIT > CRAMP_ENTER && CRAMP_WIDTH_EXIT > CRAMP_WIDTH && CRAMP_EXIT_TIME > CRAMP_ENTER_TIME);
});

test('透過の強さ: 入りは SEE_IN_TIME、戻りは SEE_OUT_TIME(戻りの方がゆっくり)', () => {
  assert.ok(SEE_OUT_TIME > SEE_IN_TIME);
  let a = 0;
  for (let i = 0; i < Math.ceil(SEE_IN_TIME * 60) + 1; i++) a = stepSeeAmount(a, true, 1 / 60);
  assert.equal(a, 1);
  a = stepSeeAmount(a, false, 1 / 60);
  assert.ok(a > 0.9 && a < 1);
});

test('天井より下に留める', () => {
  assert.equal(clampBelowCeiling(5, 3.6), 3.6 - CEILING_MARGIN);
  assert.equal(clampBelowCeiling(2.7, 3.6), 2.7);
  assert.equal(clampBelowCeiling(5, null), 5);
});

test('壁の向こうのカメラ: 部屋の側の壁の面までの距離(手前を全部抜く)。壁が無ければ 0', () => {
  const wallN = { minX: -10, maxX: 10, minZ: 1.65, maxZ: 2.35, see: true };   // キャラの 2m 後ろの壁(透かせる壁)
  assert.equal(seeNearDistance(0, 1.3, 0, 0, 2.8, 4.5, [], 0), 0);
  assert.equal(seeNearDistance(0, 1.3, 0, 0, 2.8, 4.5, [{ ...wallN, see: false }], 0), 0);   // 透かせない箱は抜かない
  const near = seeNearDistance(0, 1.3, 0, 0, 2.8, 4.5, [wallN], 0);
  const f = (1.65 - CAMERA_RADIUS) / 4.5, full = Math.hypot(4.5, 1.5);
  assert.ok(Math.abs(near - (1 - f) * full) < 1e-9);
  assert.ok(near > 2.35 && near < full);
});

test('めり込まない: 壁の箱の中の点は、近ければ向こう側へ抜け、遠ければ手前へ戻す', () => {
  const wallN = { minX: -10, maxX: 10, minZ: 4.2, maxZ: 4.9 };
  const d = clearOfWalls(0, 0, 0, 4.5, [wallN], 0);
  assert.ok(Math.abs(d - (4.9 + CAMERA_RADIUS + 0.05)) < 1e-9);   // 0.9m 以内で抜ける
  const thick = { minX: -10, maxX: 10, minZ: 4.2, maxZ: 8 };
  const d2 = clearOfWalls(0, 0, 0, 4.5, [thick], 0);
  assert.ok(Math.abs(d2 - (4.2 - CAMERA_RADIUS - 0.05)) < 1e-9);   // 厚い壁は手前へ
  assert.equal(clearOfWalls(0, 0, 0, 4.5, [], 0), 4.5);
  assert.equal(clearOfWalls(0, 0, 0, 4.5, [{ ...wallN, noCamera: true }], 0), 4.5);
});

test('透過シェーダ: 差し込みはフラグメントの最初。注視点より奥(t >= 0.97)は透かさない。影の深度シェーダには入らない', () => {
  const v = 'void main() {\n#include <begin_vertex>\n#include <project_vertex>\n}';
  const f = 'void main() {\n#include <clipping_planes_fragment>\ngl_FragColor = vec4(1.0);\n}';
  const r = injectSeeThrough(v, f);
  assert.match(r.vertexShader, /varying vec3 vStWorld;\s*void main/);
  assert.match(r.vertexShader, /vStWorld = \( modelMatrix \* stW \)\.xyz;/);
  assert.match(r.fragmentShader, /if \( stT < 0\.97 \)/);
  assert.match(r.fragmentShader, /smoothstep\( stNear - 0\.3, stNear, stDepth \)/);
  assert.match(r.fragmentShader, /discard;/);
  assert.ok(r.fragmentShader.indexOf('discard') < r.fragmentShader.indexOf('gl_FragColor'));
  // 差し込み先の無いシェーダ(深度など)は元のまま
  const d = injectSeeThrough('void main() {}', 'void main() {}');
  assert.equal(d.fragmentShader, 'void main() {}');
});

test('透過: 同じ素材に二度付けない・uniform は共有・既存の onBeforeCompile の後に続く', () => {
  const u = createSeeThroughUniforms();
  let prevCalled = 0;
  const m = { userData: {}, onBeforeCompile(){ prevCalled++; }, customProgramCacheKey(){ return 'base'; } };
  attachSeeThrough(m, u);
  const first = m.onBeforeCompile;
  attachSeeThrough(m, u);
  assert.equal(m.onBeforeCompile, first);
  assert.equal(m.customProgramCacheKey(), 'base|' + SEE_THROUGH_KEY);
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <project_vertex>\n}', fragmentShader: 'void main() {\n#include <clipping_planes_fragment>\n}' };
  m.onBeforeCompile(shader);
  assert.equal(prevCalled, 1);
  assert.equal(shader.uniforms.stAmount, u.stAmount);
  setSeeThrough(u, 1, 2, 3, 4, 5, 6, 2, 1.5);
  assert.equal(u.stNear.value, 1.5);
  assert.deepEqual(u.stCam.value, { x: 1, y: 2, z: 3 });
  assert.deepEqual(u.stFocus.value, { x: 4, y: 5, z: 6 });
  assert.equal(u.stAmount.value, 1);
});

/* ---- 洋館の壁 ---- */
const MANSION_SRC = read('03-dungeons-mansion-temple.js');
function mansionRooms(){
  const a = MANSION_SRC.indexOf('const MANSION_ROOMS = [');
  const b = MANSION_SRC.indexOf('];', a);
  const body = MANSION_SRC.slice(a + 'const MANSION_ROOMS = '.length, b + 1);
  return new Function('return ' + body)();
}
const ROOMS = mansionRooms();

test('洋館: 部屋の表を読めた(第一章の全区画)', () => {
  assert.ok(ROOMS.length >= 25);
  assert.ok(ROOMS.find(r => r.id === 'mFoyer'));
});

test('洋館: 部品は当たり判定の帯から最大 0.14m だけ張り出す(歩ける範囲・見た目の当たりを変えない)', () => {
  const maxOut = Math.max(...Object.values(MANOR_OUT));
  assert.ok(maxOut <= 0.14 + 1e-9);
  ROOMS.forEach(r => manorRoomPieces(r).forEach(p => {
    const thick = Math.min(p.sx, p.sz);
    assert.ok(thick <= MANOR_WALL_T + 2 * maxOut + 1e-9, `${r.id} ${p.kind} ${thick}`);
    assert.ok(p.cy - p.sy / 2 >= -1e-9, `${r.id} ${p.kind} below floor`);
    assert.ok(p.cy + p.sy / 2 <= manorRoomHeight(r) + 1e-9, `${r.id} ${p.kind} above ceiling`);
  }));
});

test('洋館: 開口(gaps)の中に、頭の高さより下の部品を置かない(扉・通り道を狭めない)', () => {
  ROOMS.forEach(r => {
    const pieces = manorRoomPieces(r);
    const check = (gap, vertical, fixed) => {
      if (!Array.isArray(gap)) return;
      pieces.forEach(p => {
        const lo = vertical ? p.cz - p.sz / 2 : p.cx - p.sx / 2, hi = vertical ? p.cz + p.sz / 2 : p.cx + p.sx / 2;
        const onLine = vertical ? Math.abs(p.cx - fixed) < 0.01 : Math.abs(p.cz - fixed) < 0.01;
        if (!onLine) return;
        const overlap = Math.min(hi, gap[1]) - Math.max(lo, gap[0]);
        if (overlap > 0.01) assert.ok(p.cy - p.sy / 2 >= MANOR_HEADER_Y - 1e-9, `${r.id} ${p.kind} blocks the opening`);
      });
    };
    check(r.gaps.N, false, r.z1); check(r.gaps.S, false, r.z0);
    check(r.gaps.W, true, r.x0); check(r.gaps.E, true, r.x1);
  });
});

test('洋館: 壁紙は付け柱の間ごとに 1 枚(4.2m 以下)。模様が部屋の長さで引き伸ばされない', () => {
  ROOMS.forEach(r => manorRoomPieces(r).filter(p => p.kind === 'body').forEach(p => {
    assert.ok(Math.max(p.sx, p.sz) <= MANOR_PILASTER_STEP + 1e-9);
  }));
  assert.deepEqual(pilasterStations(0, 8.4), [0, 4.2, 8.4]);
  assert.equal(pilasterStations(0, 0).length, 0);
});

test('洋館: 部屋ごとの高さ(広間 4.4・部屋 3.6・廊下 3.2)。キャラ(約 1.7m)の 2 倍前後', () => {
  assert.equal(manorRoomHeight(ROOMS.find(r => r.id === 'mHall')), MANOR_HEIGHT.hall);
  assert.equal(manorRoomHeight(ROOMS.find(r => r.id === 'mCor1')), MANOR_HEIGHT.corridor);
  assert.equal(manorRoomHeight(ROOMS.find(r => r.id === 'mDining')), MANOR_HEIGHT.room);
  assert.equal(manorCeilingAt(ROOMS, 0, -57), MANOR_HEIGHT.hall);
  assert.equal(manorCeilingAt(ROOMS, 0, -10), null);
  assert.ok(MANOR_HEIGHT.corridor > 3 && MANOR_HEIGHT.hall < 5);
});

test('洋館: 広すぎる開口(8m 超)には上の壁を架けない', () => {
  assert.equal(manorOpeningPieces(0, 0, 10, false, 4.4).length, 0);
  assert.ok(manorOpeningPieces(0, 0, 6, false, 4.4).some(p => p.kind === 'header'));
  assert.equal(manorWallPieces(0, 0, 0, false, 3.6).length, 0);
});

test('組み込み: 当たり判定は従来の帯(厚み 0.7m)を walls へ積む。透過・天井・回り込み・狭さの判定が繋がっている', () => {
  const fn = MANSION_SRC.slice(MANSION_SRC.indexOf('function buildMansionWalls('), MANSION_SRC.indexOf('function manorArchMats('));
  assert.match(fn, /const sx = vertical \? 0\.7 : b-a, sz = vertical \? b-a : 0\.7;/);
  assert.match(fn, /walls\.push\(w\);/);
  assert.match(fn, /addStaticBox\(p\.cx, p\.cy, p\.cz, p\.sx, p\.sy, p\.sz, M\[p\.kind\], false\)/);   // 見た目の部品は当たり判定を持たない
  assert.match(MANSION_SRC, /c\.rotation\.x = Math\.PI\/2;/);   // 天井は下向きの片面
  assert.match(MANSION_SRC, /buildMansionWalls\(r, wallMat, manorAnomalyGroup\)/);   // 異常空間も同じ部品・正常化で畳める
  const loop = read('13-update-loop.js');
  assert.match(loop, /const yaw = state\.camYaw \+ camSwing;/);
  assert.match(loop, /chooseSwing\(px, pz, state\.camYaw, D, walls, y, camSwingTarget, _camPick, see \? isSolidWall : undefined\)/);
  // 透かせる壁(see)だけ 4.5m の下限。透かせない箱では従来どおり寄る(Review R1 Major-1)
  assert.match(loop, /allowed = Math\.min\(seeThroughDistance\(D, fSee\), solidCap\);/);
  assert.match(loop, /clearOfWalls\(px, pz, yawNow, d, walls, y, undefined, solidCap\)/);
  assert.match(MANSION_SRC, /see:true/);
  assert.match(loop, /const wantFollowRig = wantF && \(!camCramp\.cramped \|\| wantO\), wantIn = /);
  assert.match(loop, /camFollowW = stepWeight\(camFollowW, wantFollowRig, dt\);/);
  const boot = read('14-hud-boot.js');
  assert.equal((boot.match(/updateCamera\(dt\);\n\s+updateSeeThrough\(dt\);/g) || []).length, 2, '操作中と演出中');
  // camYaw(移動の向き)の書き手は増やさない: 回り込みは camSwing だけ
  assert.doesNotMatch(loop, /state\.camYaw \+?= *camSwing/);
});

/* ---- Review Round 1 の回帰 ---- */
test('透かせない箱(書棚・柱)の前では従来どおり寄る。透かせる壁だけ 4.5m の下限', () => {
  const D = FOLLOW_CAMERA.dist;
  const shelf = { minX: -1, maxX: 1, minZ: 1.4, maxZ: 1.8 };            // 背中の 1.4m 後ろの書棚(see 無し)
  const wall = { ...shelf, see: true };
  const fS = cameraRayFraction(0, 0, 0, D, [shelf], undefined, 0, isSolidWall);
  const fW = cameraRayFraction(0, 0, 0, D, [wall], undefined, 0, isSeeWall);
  assert.ok(fS < 0.3 && fW < 0.3);
  assert.equal(cameraRayFraction(0, 0, 0, D, [shelf], undefined, 0, isSeeWall), 1);   // 選別が効く
  assert.equal(cameraRayFraction(0, 0, 0, D, [wall], undefined, 0, isSolidWall), 1);
  const solidCap = collidedDistance(D, fS);
  assert.ok(Math.min(seeThroughDistance(D, 1), solidCap) < SEE_MIN_DIST);   // 書棚: 寄る
  assert.equal(Math.min(seeThroughDistance(D, fW), D), SEE_MIN_DIST);      // 壁: 4.5m を保つ
  // 透かせない箱の向こうへは抜けない(maxD)
  assert.ok(clearOfWalls(0, 0, 0, solidCap, [shelf], 0, undefined, solidCap) <= solidCap + 1e-9);
});

test('横の空き(lateralClearance)は低い手すり(rail)を壁と数えない。手すりの箱に low(弾・敵の視線が通る)は付けない', () => {
  const rail = { minX: 0.9, maxX: 1.0, minZ: -5, maxZ: 5, rail: true };
  assert.equal(lateralClearance(0, 0, 0, [rail], 0), lateralClearance(0, 0, 0, [], 0));
  const src = read('02-world-common.js');
  const fn = src.slice(src.indexOf('function addLowRailBox('), src.indexOf('function addLowRailBox(') + 1200);
  assert.match(fn, /rail:true\}\);/);
  assert.doesNotMatch(fn, /low:true/);   // 戦闘の当たり判定(low)を変えない(Review R2 Major-1)
});

test('回り込み: 透かせる屋内では透かせない箱(家具)だけで角度を選ぶ', () => {
  const D = FOLLOW_CAMERA.dist;
  const seeWall = { minX: -10, maxX: 10, minZ: 1.65, maxZ: 2.35, see: true };
  const desk = { minX: -0.8, maxX: 0.8, minZ: 3.2, maxZ: 4.2 };   // 調理台ほどの箱(細すぎる箱は数えない)
  assert.equal(chooseSwing(0, 0, 0, D, [seeWall], 0, 0, undefined, isSolidWall).swing, 0);   // 透かせる壁だけなら回さない
  const r = chooseSwing(0, 0, 0, D, [seeWall, desk], 0, 0, undefined, isSolidWall);
  assert.notEqual(r.swing, 0);
  assert.ok(r.fraction > 0.97);
});

test('洋館: 境の壁は 1 回だけ建てる。同じ面で重なる部品が 0 組(Review R1 Major-2: z-fighting)', () => {
  const all = [];
  manorLayoutPieces(ROOMS).forEach(list => list.forEach(p => all.push(p)));
  // 4 つの縦の面(壁の面と、戸口に見える端の面)ごとに、同じ平面・同じ向きで面積が重なる別の部品を数える
  // (背中合わせの接触は向きが逆なので数えない。Review R2 Major-2: 戸口の付け柱と帯の端の面も 0 組)
  const faces = p => [['x+', p.cx + p.sx / 2], ['x-', p.cx - p.sx / 2], ['z+', p.cz + p.sz / 2], ['z-', p.cz - p.sz / 2]];
  const span = (p, ax) => ax[0] === 'x'
    ? [p.cz - p.sz / 2, p.cz + p.sz / 2, p.cy - p.sy / 2, p.cy + p.sy / 2]
    : [p.cx - p.sx / 2, p.cx + p.sx / 2, p.cy - p.sy / 2, p.cy + p.sy / 2];
  const byPlane = new Map();
  all.forEach((p, i) => faces(p).forEach(([ax, v]) => {
    const k = ax + Math.round(v * 1000);
    if (!byPlane.has(k)) byPlane.set(k, []);
    byPlane.get(k).push([i, span(p, ax)]);
  }));
  let overlaps = 0;
  byPlane.forEach(list => {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const A = list[a][1], B = list[b][1];
      const o1 = Math.min(A[1], B[1]) - Math.max(A[0], B[0]), o2 = Math.min(A[3], B[3]) - Math.max(A[2], B[2]);
      if (o1 > 0.001 && o2 > 0.001) overlaps++;
    }
  });
  assert.equal(overlaps, 0);
  // 全部屋に部品がある(owner でない部屋も天井下の蛇腹を持つ)
  assert.ok(all.length > 200);
});
