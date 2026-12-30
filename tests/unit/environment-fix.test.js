/* ENVIRONMENT-FIX-001: 神殿の移動床の足踏み(外から運ばれた分を歩きに数えない)と、森の洋館の森の作り直し。
   .ai/design/ENVIRONMENT-FIX-001-design.md */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../../src/core/mansion-forest.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const world = read('src/legacy/parts/02-world-common.js');
const manor = read('src/legacy/parts/03-dungeons-mansion-temple.js');
const loop = read('src/legacy/parts/13-update-loop.js');
const combat = read('src/legacy/parts/07-ai-combat.js');
const loot = read('src/legacy/parts/08-loot-equipment.js');
const hud = read('src/legacy/parts/14-hud-boot.js');

// 03 の isBlockedZone をそのまま取り出して使う(表を二重に持たない)
const blockedSrc = manor.slice(manor.indexOf('function isBlockedZone(x,z){'), manor.indexOf('\n  }\n', manor.indexOf('function isBlockedZone(x,z){')) + 4);
const isBlockedZone = new Function(`${blockedSrc}; return isBlockedZone;`)();

/* ---------------- 移動床 ---------------- */
test('移動床: 乗っている間の床の移動は「外から運ばれた分」として記録され、歩きの速さから引かれる', () => {
  const upd = world.slice(world.indexOf('function updatePlatforms'), world.indexOf('function updatePlatforms') + 3000);
  assert.match(upd, /if\(riding\)\{ state\.pos\.x \+= dx; state\.pos\.z \+= dz; addExternalCarry\(dx, dz\); \}/);
  assert.match(world, /function takeExternalCarry\(out\)\{[^}]*externalCarry\.x = 0; externalCarry\.z = 0;/);
  const gait = loop.slice(loop.indexOf('function vr2GaitAdvance'), loop.indexOf('function vr2GaitAdvance') + 2500);
  assert.match(gait, /const carry = takeExternalCarry\(_gCarry\);/);
  assert.match(gait, /dx = state\.pos\.x - vr2G\.px - carry\.x; dz = state\.pos\.z - vr2G\.pz - carry\.z;/);
  // 着いている足も床と一緒に運ぶ(足の位置を世界に残すと、床が動いた分だけ足が踏み直す)
  assert.match(gait, /vr2GaitCarryFeet\(carry\.x, carry\.z\)/);
  // Review R1: 運ばれた分は早期 return より前に必ず取り出す(歩行の仕組みを持たない体の間も溜めない)。
  // 前の位置が無い(体を作り直した直後)フレームは足を運ばない
  assert.ok(gait.indexOf('const carry = takeExternalCarry(_gCarry);') < gait.indexOf('if(!P.vr2Gait'), '早期 return より前');
  assert.match(gait, /else if\(hadPrev && \(carry\.x \|\| carry\.z\)\) vr2GaitCarryFeet\(carry\.x, carry\.z\);/);
  // 足を運ぶ処理は毎フレーム呼ぶので配列を作らない
  const feet = loop.slice(loop.indexOf('function vr2GaitCarryFeet'), loop.indexOf('const wrapAngle'));
  assert.doesNotMatch(feet, /\[|new /);
});

test('移動床: 運ばれた分の受け渡しは 1 フレームで空になる(次のフレームへ持ち越さない)', () => {
  const src = world.slice(world.indexOf('const externalCarry'), world.indexOf('function updatePlatforms'));
  const api = new Function(`${src}; return {addExternalCarry, takeExternalCarry};`)();
  api.addExternalCarry(0.3, -0.1); api.addExternalCarry(0.1, 0);
  const o = api.takeExternalCarry({});
  assert.ok(Math.abs(o.x - 0.4) < 1e-9 && Math.abs(o.z + 0.1) < 1e-9);
  assert.deepEqual(api.takeExternalCarry({}), { x: 0, z: 0 });
});

/* ---------------- 森 ---------------- */
test('森: 出撃地点と玄関は以前のまま、道は玄関へ届き、洋館の各階・離れ島を通らない', () => {
  assert.deepEqual([...F.FOREST_PATH[0]], [0, 2]);
  const strict = (x, z) => (x > -42 && x < 40 && z < -38 && z > -110) || (x > -10 && x < 10 && z > 4 && z < 26) ||
    (x > 40 && x < 116 && z < -14 && z > -106);
  assert.deepEqual(F.validateForest(strict), []);
  assert.deepEqual(F.validateForest(), []);
});

test('森: 道は引き延ばしではなく出来事で埋まる(道のり 210〜250m、出来事の間は 30m 未満。GXR-005-6)', () => {
  const L = F.forestPathLength();
  assert.ok(L > 210 && L < 250, `道のり ${L}`);
  const beats = Object.values(F.FOREST_BEATS).sort((a, b) => a.order - b.order);
  // 本道の上の進み(脇道の出来事は付け根の進み)
  const side = id => F.FOREST_SIDE_PATHS.find(s => s.id === id).pts[0];
  const prog = Object.entries(F.FOREST_BEATS).sort((a, b) => a[1].order - b[1].order).map(([k, b]) => {
    const p = (k === 'graves' || k === 'hollow') ? side(k) : [b.x, b.z];
    return F.forestProgress(p[0], p[1]);
  });
  for(let i = 1; i < prog.length; i++) assert.ok(prog[i] >= prog[i - 1] - 0.01, `出来事の順 ${i}`);
  for(let i = 1; i < prog.length; i++) assert.ok((prog[i] - prog[i - 1]) * L < 30, `出来事の間 ${i}: ${((prog[i] - prog[i - 1]) * L).toFixed(1)}m`);
  assert.equal(beats[0].x, 0); assert.equal(beats[0].z, -6);   // 「森へ入った」は門のすぐ先のまま
});

test('森: 入口は穏やかで、奥ほど暗く、前庭で少し戻る。霧は予兆の輪が読める上限を超えない', () => {
  const B = F.FOREST_BEATS;
  const d = k => F.forestDepthAt(B[k].x, B[k].z);
  assert.ok(d('entry') < 0.1 && d('cart') < 0.4);
  assert.ok(d('deep') > 0.85 && d('sighting') > 0.85);
  assert.ok(d('yard') < d('sighting') && d('yard') > 0.4);
  for(let x = -118; x <= 12; x += 2) for(let z = -40; z <= 4; z += 2){
    const m = F.forestMood(F.forestDepthAt(x, z));
    assert.ok(m.fog >= F.FOREST_MOOD_LIMITS.fogMin && m.fog <= F.FOREST_MOOD_LIMITS.fogMax);
    assert.ok(m.hemiMul > 0.7 && m.hemiMul <= 1.15 && m.sunMul > 0.7 && m.sunMul <= 1.05);
  }
  assert.deepEqual(F.forestMood(NaN), F.forestMood(0));
  // Review R1: 毎フレーム呼ぶ側のために、渡した入れ物へ書ける(割り当てない)
  const out = {};
  assert.equal(F.forestMood(0.5, out), out);
  assert.deepEqual(out, F.forestMood(0.5));
  assert.match(manor, /forestMood\(forestDepthAt\(x, z\), _forestMoodOut\)/);
});

test('森: 木の配置は決まった並び(毎回同じ)で、道の上・洋館の各階に木を立てない', () => {
  const a = F.planForestTrees(isBlockedZone), b = F.planForestTrees(isBlockedZone);
  assert.deepEqual(a, b);
  for(const t of [...a.border, ...a.fill, ...a.background]){
    assert.ok(F.forestClearance(t.x, t.z) > -0.25, `道の上の木 ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
    assert.ok(!isBlockedZone(t.x, t.z));
  }
  // 背景は道から見える帯の中だけ
  for(const t of a.background) assert.ok(F.forestClearance(t.x, t.z) <= F.BACKGROUND_BAND.far + 0.01);
  // 奥ほど暗い木・枯れ木
  const near = a.border.filter(t => F.forestDepthAt(t.x, t.z) < 0.2), deep = a.border.filter(t => F.forestDepthAt(t.x, t.z) > 0.8);
  assert.ok(near.every(t => t.kind === 'pine' || F.inSightline(t.x, t.z)));
  assert.ok(deep.some(t => t.kind === 'dead') && deep.every(t => t.kind !== 'pine'));
});

test('森: 通れる所の縁は当たり判定つきの木で閉じている(抜けられる隙間が無い)', () => {
  const plan = F.planForestTrees(isBlockedZone);
  const boxes = plan.border.map(t => ({ minX: t.x - 0.55, maxX: t.x + 0.55, minZ: t.z - 0.55, maxZ: t.z + 0.55 }));
  // 手で並べた囲い(門・岩棚の脇道・前庭の東)も 03 の数字から足す
  const hand = manor.slice(manor.indexOf('const handTree = (x, z)=>'), manor.indexOf("addForestDraw(makeForestTrees(plan.border.concat(hand)"));
  const xs = [];
  const handTree = (x, z) => xs.push({ minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55 });
  const handWalls = [];
  new Function('handTree', 'walls', hand.slice(hand.indexOf('// 門の開口')))(handTree, handWalls);
  boxes.push(...xs, ...handWalls, ...F.forestChasmRails());
  const PLAYER_R = 0.35;
  let worst = 0, at = null;
  for(let x = -120; x <= 15; x += 0.25) for(let z = -40; z <= 0.5; z += 0.25){
    const c = F.forestClearance(x, z);
    if(F.inForestChasm(x, z)) continue;   // 谷の中は立てない(forestPits)
    if(c < 0.3 || c > 0.9 || isBlockedZone(x, z)) continue;
    if(x > 0 && z > -10.5) continue;   // 岩棚の脇道への入口(わざと開けてある。囲いは手で並べた木と壁)
    if(z < -36.5 && Math.abs(x) < 12) continue;   // 前庭の奥(外周の木立 buildMansionForestWall が閉じる。E2E で歩いて確かめる)
    let m = Infinity;
    for(const b of boxes) m = Math.min(m, Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ, 0));
    if(m > worst){ worst = m; at = [x, z]; }
  }
  // 縁の点から最寄りの箱までが半径未満なら、箱と箱の隙間は直径(0.7)未満 ―― プレイヤーは抜けられない
  assert.ok(worst < PLAYER_R, `縁の隙間 ${worst.toFixed(2)} at ${at}`);
});

test('森: 初見の場所から塔への視線にかかる木は低い(木々の切れ間)', () => {
  const plan = F.planForestTrees(isBlockedZone);
  const S = F.FOREST_BEATS.sighting, T = F.MANSION_TOWER;
  for(const t of [...plan.border, ...plan.fill, ...plan.background]){
    if(!F.inSightline(t.x, t.z)) continue;
    const dist = Math.hypot(t.x - S.x, t.z - S.z), total = Math.hypot(T.x - S.x, T.z - S.z);
    const rayY = 2.3 + (T.h - 3 - 2.3) * dist / total;   // 低いカメラ(高さ 2.3)から塔の上(高さ T.h - 3)への線
    assert.ok(t.h + t.ch * 0.96 < rayY + 2.5, `視線を塞ぐ木 ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
  }
});

test('森: 減らした物 ―― 世界の縁の円筒を外し、木・岩は区画ごとの InstancedMesh、形は共有して世界の破棄で捨てない', () => {
  const forest = manor.slice(manor.indexOf('  function buildForest(){'), manor.indexOf('  function buildForestBeats(){'));
  assert.doesNotMatch(forest, /CylinderGeometry\(groundSize/);
  assert.doesNotMatch(forest, /new THREE\.Group\(\)/);
  assert.match(forest, /addForestDraw\(makeForestTrees\(/);
  assert.match(forest, /addForestDraw\(makeForestRocks\(/);
  const wall = manor.slice(manor.indexOf('  function buildMansionForestWall(){'), manor.indexOf('const MANSION_1F_INNER'));
  assert.doesNotMatch(wall, /new THREE\.Mesh\(/);
  assert.match(wall, /addForestDraw\(makeForestTrees\(ring, \{name:'mansionRing'\}\)\);/);
  assert.match(world, /const ft = forestTreeSharedAssets\(\); keep\.add\(ft\.leaf\); keep\.add\(ft\.bare\); keep\.add\(ft\.rock\);/);
  assert.match(world, /disposeMansionForestDraw\(\);/);
  // 光源は足さない
  assert.doesNotMatch(forest, /Light\(/);
});

test('森: 出来事 ―― 入口・荷車・人影・戦闘①・前庭の文言は承認済みの表のとおり(GXR-006-2)、墓標・森の奥・角灯・塔の初見を足した', () => {
  const beats = manor.slice(manor.indexOf('  function buildForestBeats(){'), manor.indexOf('  function buildForestGraves('));
  for(const s of ['🌲 森へ入った。町の音が、もう聞こえない', '🛒 荷車が一台。荷は、積んだままだ', '🏚️ 木々の切れ間に、洋館の影が見えた',
                  '玄関まで、草が踏まれている。どの足跡も、館へ向かっている。', '返事は無かった。'])
    assert.ok(beats.includes(s), s);
  assert.match(beats, /spawnForestAmbush\(\);/);
  assert.match(beats, /spawnApparition\(fv\(FOREST_OMEN_POS\)/);
  for(const k of ['graves', 'deep', 'hollow']) assert.match(beats, new RegExp(`registerProximityEvent\\(fv\\(FOREST_BEATS\\.${k}\\)`));
  assert.match(beats, /onEnter: playForestSighting/);
  // 手記(8 点)は増やさない
  assert.doesNotMatch(beats, /buildLoreNote\(/);
  // 初見のカメラは自動カメラ OFF の人には使わない
  assert.match(manor, /if\(!camAutoOn\)\{ line\(\); return; \}/);
});

test('森: 戦闘①の敵は数・種類・強さが以前のまま、位置は表と同じで道の上', () => {
  const body = combat.slice(combat.indexOf('function spawnForestAmbush(){'), combat.indexOf("spawnToast('🌿 道の先の茂みが、揺れた');"));
  const pts = [...body.matchAll(/new THREE\.Vector3\((-?[\d.]+),0,(-?[\d.]+)\)/g)].map(m => ({ x: +m[1], z: +m[2] }));
  assert.deepEqual(pts, F.FOREST_AMBUSH.map(p => ({ x: p.x, z: p.z })));
  assert.equal((body.match(/mansionEnemyVariant\('servant', \{hp:58, atk:12, xp:16, goldBonus:\[4,8\]\}\)/g) || []).length, 2);
  assert.equal((body.match(/mansionEnemyVariant\('maid',    \{hp:48, atk:11, xp:18, goldBonus:\[4,8\]\}\)/g) || []).length, 1);
  for(const p of pts) assert.ok(F.forestClearance(p.x, p.z) < -0.3);
  const F0 = F.FOREST_BEATS.fight;
  for(const p of pts) assert.ok(Math.hypot(p.x - F0.x, p.z - F0.z) < 12);
});

test('森: 荷車の脇の宝箱は荷車について動き、道の上(通れる所)にある', () => {
  const m = loot.match(/\[new THREE\.Vector3\((-?[\d.]+),0,(-?[\d.]+)\)\],\s*\/\/ 森: 荷車の脇/);
  assert.ok(m);
  const x = +m[1], z = +m[2], C = F.FOREST_BEATS.cart;
  assert.ok(Math.hypot(x - C.x, z - C.z) < 6);
  assert.ok(F.forestClearance(x, z) < -0.5);
});

test('森: ミニマップの区画と場所の名前は森の奥(西)まで覆い、他の区画と重ならない', () => {
  assert.match(hud, /\{minX:-120, maxX:44, {3}minZ:-38, {2}maxZ:31 {2}\}/);
  assert.match(hud, /\{x0:-120, x1:45, z0:-38, {2}z1:4, {4}name:'古い森道'\}/);
  let minX = Infinity;
  for(const p of F.FOREST_PATH) minX = Math.min(minX, p[0] - F.FOREST_HALF_WIDTH);
  for(const s of F.FOREST_SIDE_PATHS) if(s.clearing) minX = Math.min(minX, s.clearing.x - s.clearing.r);
  assert.ok(minX > -120);
});

test('森: 深さの空気は毎フレーム滑らかに寄せ、屋敷の中・離れ島では基準の値へ戻す。光源の数は変えない', () => {
  const a0 = manor.indexOf('function updateForestMood(dt){'); const fn = manor.slice(a0, manor.indexOf('\n  }\n', a0) + 4);
  assert.match(fn, /const base = WORLD_MOOD\.mansion;/);
  assert.match(fn, /!mansionRoomAt\(x, z\) && !mansionOutdoorHidden/);
  assert.match(fn, /scene\.fog\.density = forestMoodNow\.fog;/);
  assert.doesNotMatch(fn, /new THREE\./);
  assert.equal((hud.match(/updateForestMood\(dt\);/g) || []).length, 2);
  // PR #167 CI: 空気の移り変わりは実時間で寄せる(シミュレーションの dt は 50ms で頭打ち・自動操作 1/4 倍・ヒットストップで縮む)
  assert.match(fn, /const k = 1 - Math\.pow\(0\.25, cutsceneRealDt > 0 \? cutsceneRealDt : Math\.min\(dt \|\| 0, 0\.1\)\);/);
  // 実時間 6 秒で入口の値へ 99.9% 以上寄る(1 フレームが 0.25 秒以内 = 4fps 以上なら。それより遅い端末では 1 フレーム 0.25 秒分しか寄らない)
  for (const step of [1 / 60, 0.25]) {
    let v = 0.0235; const target = 0.0145;
    for (let t = 0; t < 6 - 1e-9; t += step) v += (target - v) * (1 - Math.pow(0.25, step));
    assert.ok(Math.abs(v - target) < 0.001 * 0.009, `step ${step}: ${v}`);
  }
});

test('森 Review R1: 道の中に当たり判定の無い岩を置かない(素通りになる)。道の縁に掛かる岩は当たり判定を持つ', () => {
  const { rocks } = F.planForestDressing(isBlockedZone, {});
  assert.ok(rocks.length >= 12, `岩 ${rocks.length}`);
  for (const r of rocks) {
    const c = F.forestClearance(r.x, r.z);
    if (!r.solid) assert.ok(c >= r.s * 0.6, `当たり判定の無い岩が道に掛かる (${r.x.toFixed(1)}, ${r.z.toFixed(1)}) c=${c.toFixed(2)} s=${r.s.toFixed(2)}`);
  }
  // 指摘のあった、館の初見の地点の大岩(-53.6, -24.2)の辺りに素通りの岩が無い
  assert.ok(!rocks.some(r => !r.solid && Math.hypot(r.x + 53.6, r.z + 24.2) < 1.5));
});

test('森の谷: 跳ばないと渡れない。切れ目は一番遅い職でも一度で跳べる幅で、立てる所のほかは必ず落ちる(GXR-005-6)', () => {
  const pits = F.forestPits(), slow = 4.4 * 2 * 8 / 22;   // 魔法使いが 1 回の跳躍で進む距離
  for(const c of F.FOREST_CHASMS){
    const gaps = pits.filter(p => p.chasm === c.id && !p.side);
    assert.equal(gaps.length, c.decks.length - 1);
    for(const g of gaps){ const w = g.maxX - g.minX; assert.ok(w > 1.5 && w < slow - 0.7, `${c.id} ${w}`); }
    for(let x = c.x0 + 0.05; x < c.x1; x += 0.1) for(let z = c.z0 + 0.05; z < c.z1; z += 0.35){
      const deck = c.decks.some(d => x >= d.x0 && x <= d.x1) && Math.abs(z - c.z) <= F.FOREST_DECK_HALF;
      const pit = pits.some(p => x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ);
      if(deck) assert.ok(!pits.some(p => x > p.minX + 0.06 && x < p.maxX - 0.06 && z > p.minZ + 0.06 && z < p.maxZ - 0.06), `橋の上に穴 ${x},${z}`);
      else assert.ok(pit, `穴でも橋でもない ${x.toFixed(2)},${z.toFixed(2)}`);
    }
    // 落ちた時の戻り先は立てる所で、その切れ目より手前
    for(const p of pits.filter(p => p.chasm === c.id)){
      assert.ok(!pits.some(q => p.respawn[0] > q.minX && p.respawn[0] < q.maxX && p.respawn[1] > q.minZ && p.respawn[1] < q.maxZ));
      if(!p.side) assert.ok(c.near === c.x1 ? p.respawn[0] > p.maxX : p.respawn[0] < p.minX);
    }
  }
  const t = F.planForestTrees(() => false), d = F.planForestDressing(() => false);
  for(const o of [...t.border, ...t.fill, ...t.background, ...d.rocks, ...d.tufts]) assert.ok(!F.inForestChasm(o.x, o.z), '谷の上に木・岩・草');
});

test('森の戦闘 1・2: 表と同じ位置で道の上。弱く、金は出さない(GXR-005-6)', () => {
  const body = combat.slice(combat.indexOf('function spawnForestFirst(){'), combat.indexOf('function spawnForestAmbush(){'));
  const pts = [...body.matchAll(/new THREE\.Vector3\((-?[\d.]+),0,(-?[\d.]+)\)/g)].map(m => ({ x: +m[1], z: +m[2] }));
  assert.deepEqual(pts, [...F.FOREST_FIRST, ...F.FOREST_SECOND].map(p => ({ x: p.x, z: p.z })));
  assert.equal((body.match(/goldBonus:\[0,0\]/g) || []).length, 4);
  for(const hp of [...body.matchAll(/hp:(\d+), atk:(\d+)/g)]) assert.ok(+hp[1] < 58 && +hp[2] < 12);
  for(const p of pts) assert.ok(!F.inForestChasm(p.x, p.z, 1));
});
