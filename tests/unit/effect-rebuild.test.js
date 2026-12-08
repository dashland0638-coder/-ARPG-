/* 戦闘・環境エフェクト(EFFECT-REBUILD-001、設計 .ai/design/EFFECT-REBUILD-001-design.md)。
   固定すること:
     1. 表の整合(validateVfxProfiles が空)
     2. 8 職すべてに表現があり、命中の形・軌跡が職業ごとに違う(色違いだけの職が無い)
     3. 属性は既存のスキルに在る 8 種だけ。動き(motion)が全部違う ―― 色違いで済ませていない
     4. スキル → 属性は既存のスキルのキーだけ(新しい属性・スキルを足さない)
     5. 画質: 軽量でも閃光・衝撃の輪・最低限の筋は残る。粒は 軽量 ≤ 標準 ≤ 高。予算は確保数を超えない
     6. 予兆の見た目は輪の外へ出ない(scale = 1、内側の縁 < 1)。確定は commitAt から。ボス > 通常。着弾は 0.97 を跨いだ 1 回だけ
     7. 描画: 起動時に全部を作り、使っても数が増えない。時間が経てば全部畳まれる(リーク無し)。画質の上限を守る。点光源を作らない
     8. 繋ぎ込み: 判定・数値の関数に描画の値を混ぜていない(ソースの見張り)。必殺技・飛翔体の漏れを直した
   Run with `npm run test:unit`(node --test)。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  VFX_QUALITY, VFX_CAPACITY, vfxQuality, scaledCount, CLASS_VFX, EIGHT_JOBS, classVfxKey, classVfx,
  ELEMENT_VFX, ELEMENTS, SKILL_ELEMENT, skillElement, resolveImpact, TELEGRAPH_TIERS, telegraphLook,
  telegraphReleased, TELEGRAPH_RELEASE_AT, telegraphTierFor, validateVfxProfiles,
  slashSpanScale, CRESCENT_HALF_ARC, villageRingTier,
} from '../../src/core/vfx-profiles.js';
import { createCombatVfx } from '../../src/render/combat-vfx.js';

const read = (p) => fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

test('表の整合: validateVfxProfiles が空', () => {
  assert.deepEqual(validateVfxProfiles(), []);
});

test('8 職すべてに表現があり、形・軌跡の組み合わせが職業ごとに違う', () => {
  assert.equal(EIGHT_JOBS.length, 8);
  const kinds = new Set(), sigs = new Set();
  for (const k of EIGHT_JOBS) {
    const c = CLASS_VFX[k];
    assert.ok(c, k);
    kinds.add(c.impact.kind);
    sigs.add([c.impact.kind, c.trail.segs, c.trail.alpha, c.trail.echo, c.impact.ring, c.impact.crescent].join('/'));
  }
  assert.equal(kinds.size, 8, '命中の形(kind)が 8 職で全部違う');
  assert.equal(sigs.size, 8);
  // 重い武器ほど長く大きい(戦騎士・バーサーカー > 剣士 > 盗賊)
  assert.ok(CLASS_VFX.berserker.impact.life > CLASS_VFX.warrior.impact.life);
  assert.ok(CLASS_VFX.battleKnight.impact.life > CLASS_VFX.warrior.impact.life);
  assert.ok(CLASS_VFX.warrior.impact.life > CLASS_VFX.rogue.impact.life);
  assert.ok(CLASS_VFX.berserker.impact.ring > CLASS_VFX.warrior.impact.ring);
  // 素早い職は残像、近接は剣筋、遠隔は剣筋なし
  assert.equal(CLASS_VFX.rogue.trail.echo, true);
  assert.equal(CLASS_VFX.berserker.trail.echo, true);
  assert.ok(CLASS_VFX.warrior.trail.edge > 0.5);
  assert.equal(CLASS_VFX.mage.trail.edge, 0);
});

test('職業の鍵: 上位職 > 基礎職、影の旅人は自前、知らない鍵は剣士', () => {
  assert.equal(classVfxKey('warrior', null), 'warrior');
  assert.equal(classVfxKey('warrior', 'battleKnight'), 'battleKnight');
  assert.equal(classVfxKey('rogue', 'berserker'), 'berserker');
  assert.equal(classVfxKey('mage', 'archmage'), 'archmage');
  assert.equal(classVfxKey('archer', 'hawkEye'), 'hawkEye');
  assert.equal(classVfxKey('warrior', null, 'wanderer'), 'wanderer');
  assert.equal(classVfxKey('nope', null), 'warrior');
  assert.equal(classVfx('archer', 'hawkEye').impact.kind, 'pierce');
});

test('属性は既存の 8 種だけで、動きが全部違う(色違いで済ませていない)', () => {
  assert.deepEqual([...ELEMENTS].sort(), ['arcane', 'fire', 'light', 'lightning', 'physical', 'poison', 'shadow', 'water']);
  const motions = new Set(ELEMENTS.map(k => ELEMENT_VFX[k].motion));
  assert.equal(motions.size, ELEMENTS.length, '動きの型が属性ごとに違う');
  // 形の層も違う: 炎は昇る(負の重力)・水は落ちる・雷は重力なしで極短命・影と毒は光らない
  assert.ok(ELEMENT_VFX.fire.gravity < 0);
  assert.ok(ELEMENT_VFX.water.gravity > 0);
  assert.equal(ELEMENT_VFX.lightning.gravity, 0);
  assert.ok(ELEMENT_VFX.lightning.life < 0.2);
  assert.equal(ELEMENT_VFX.shadow.additive, false);
  assert.equal(ELEMENT_VFX.poison.additive, false);
  assert.equal(ELEMENT_VFX.fire.scorch, true);
});

test('スキル → 属性は既存のスキルのキーだけ', () => {
  const src = read('../../src/legacy/parts/12-progression-ui.js');
  for (const key of Object.keys(SKILL_ELEMENT)) {
    const [cls, skill] = key.split(':');
    if (cls === 'enemy' || cls === 'wanderer' || skill === 'ult' || skill === 'observe' || skill === 'skill2alt') continue;
    assert.match(src, new RegExp(`key:'${skill}'`), `${key} は CHARGE_VARIANTS_BY_CLASS に在るスキル`);
  }
  assert.equal(skillElement('mage', 'chain'), 'lightning');
  assert.equal(skillElement('rogue', 'poison'), 'poison');
  assert.equal(skillElement('warrior', 'spin'), 'physical', '回転斬りは物理(旋風 ≠ 風属性)');
  assert.equal(skillElement('wanderer', 'retreat'), 'shadow');
});

test('画質: 軽量でも閃光・衝撃の輪・最低限の筋は残り、粒は 軽量 ≤ 標準 ≤ 高', () => {
  for (const k of EIGHT_JOBS) {
    const at = (q) => resolveImpact({ classKey: k, job: null, weight: 1.2, qualityIdx: q, ...(CLASS_VFX[k] && ['battleKnight', 'berserker', 'archmage', 'hawkEye'].includes(k) ? { classKey: { battleKnight: 'warrior', berserker: 'rogue', archmage: 'mage', hawkEye: 'archer' }[k], job: k } : {}) });
    const lo = at(0), mid = at(1), hi = at(2);
    assert.equal(lo.classKey, k);
    assert.ok(lo.flash > 0, `${k}: 軽量でも閃光`);
    assert.equal(lo.ring, hi.ring, `${k}: 衝撃の輪は画質で変わらない`);
    assert.ok(lo.streaks >= 3, `${k}: 軽量でも筋 3 本以上`);
    assert.ok(lo.streaks <= mid.streaks && mid.streaks <= hi.streaks);
    assert.ok(lo.motes <= hi.motes && lo.shards <= hi.shards);
  }
  for (const q of VFX_QUALITY) {
    assert.ok(q.streakCap <= VFX_CAPACITY.streaks && q.shardCap <= VFX_CAPACITY.shards && q.moteCap <= VFX_CAPACITY.motes);
  }
  assert.equal(scaledCount(10, 0, 4), 5);
  assert.equal(scaledCount(2, 0, 4), 2, '最低数は元の数を超えない');
  assert.equal(vfxQuality(99), VFX_QUALITY[2]);
  assert.equal(vfxQuality(undefined), VFX_QUALITY[1]);
});

test('命中の解決: 重さ・フィニッシュ・処刑で大きく、上限あり。ガードは弾かれた表現、支援は控えめ', () => {
  const base = resolveImpact({ classKey: 'warrior', weight: 1, qualityIdx: 2 });
  const fin = resolveImpact({ classKey: 'warrior', weight: 1, isFinish: true, qualityIdx: 2 });
  const exe = resolveImpact({ classKey: 'warrior', weight: 2.2, isFinish: true, isCrit: true, executing: true, qualityIdx: 2 });
  assert.ok(fin.size > base.size && exe.size > fin.size);
  assert.ok(exe.size <= 1.9, '画面を覆わない上限');
  const guard = resolveImpact({ classKey: 'berserker', weight: 1, guard: true, qualityIdx: 2 });
  assert.equal(guard.kind, 'guard'); assert.equal(guard.crescent, 0); assert.equal(guard.shards, 0);
  const ally = resolveImpact({ classKey: 'warrior', weight: 1, isAlly: true, qualityIdx: 2 });
  assert.equal(ally.kind, 'ally'); assert.ok(ally.streaks <= base.streaks);
  const fire = resolveImpact({ classKey: 'mage', element: 'fire', weight: 1, qualityIdx: 2 });
  assert.equal(fire.element, 'fire'); assert.equal(fire.motion, 'rise'); assert.equal(fire.ringStyle, 'ragged');
  assert.equal(resolveImpact({ classKey: 'mage', element: 'ice', weight: 1 }).element, 'physical', '無い属性は物理へ');
});

test('予兆: 輪の外へ出ない・確定は commitAt から・ボスは通常より強い・着弾は 1 回だけ', () => {
  for (const tier of Object.keys(TELEGRAPH_TIERS)) {
    for (let k = 0; k <= 1.0001; k += 0.05) {
      for (const t of [0, 0.13, 0.5, 1.7]) {
        const L = telegraphLook(k, tier, t);
        assert.equal(L.scale, 1, '輪の大きさは変えない');
        assert.ok(L.innerRimScale < 1, '内側の縁は外周の内側');
        assert.ok(L.ringOpacityMul > 0 && L.ringOpacityMul <= 1.25);
        assert.ok(L.fillOpacityMul > 0 && L.fillOpacityMul <= 1.9);
        if (k <= TELEGRAPH_TIERS[tier].commitAt) assert.equal(L.commit, 0);
      }
    }
  }
  assert.ok(telegraphLook(1, 'normal', 0).commit === 1);
  assert.ok(TELEGRAPH_TIERS.boss.release > TELEGRAPH_TIERS.normal.release);
  assert.ok(TELEGRAPH_TIERS.bossUlt.release > TELEGRAPH_TIERS.boss.release);
  assert.ok(telegraphLook(0.95, 'boss', 0.1).innerRimOpacity > 0);
  assert.equal(telegraphLook(0.95, 'normal', 0.1).innerRimOpacity, 0);
  assert.equal(telegraphReleased(0.9, TELEGRAPH_RELEASE_AT), true);
  assert.equal(telegraphReleased(TELEGRAPH_RELEASE_AT, 1), false);
  assert.equal(telegraphReleased(NaN, 1), false);
  assert.equal(telegraphTierFor({ isBoss: true }, false), 'boss');
  assert.equal(telegraphTierFor({ isBoss: true }, true), 'bossUlt');
  assert.equal(telegraphTierFor({ midbossName: '水門守' }), 'elite');
  assert.equal(telegraphTierFor({}), 'normal');
});

/* ---------------- 描画(THREE だけで動かす。レンダラーは要らない) ---------------- */
function countObjects(scene) { let n = 0; scene.traverse(() => n++); return n; }
function countLights(scene) { let n = 0; scene.traverse(o => { if (o.isLight) n++; }); return n; }

test('描画: 起動時に全部を作り、使っても数が増えず、時間が経てば全部畳まれる', () => {
  const scene = new THREE.Scene();
  const fx = createCombatVfx(scene, { floorAt: () => 0 });
  const n0 = countObjects(scene);
  assert.equal(countLights(scene), 0, '点光源を作らない');
  assert.equal(fx.stats().active, 0);
  // どれも見えない(描く回数に入らない)
  scene.traverse(o => { if (o.userData.combatVfx) assert.equal(o.visible, false, o.type); });
  const pos = new THREE.Vector3(1, 1, 2);
  for (let i = 0; i < 200; i++) {
    const job = EIGHT_JOBS[i % 8];
    const cls = { battleKnight: 'warrior', berserker: 'rogue', archmage: 'mage', hawkEye: 'archer' }[job] || job;
    fx.impact(pos, { x: 0, z: 1 }, resolveImpact({ classKey: cls, job: cls === job ? null : job, element: ELEMENTS[i % ELEMENTS.length], weight: 2.2, isFinish: true, qualityIdx: 2 }));
    if (i % 7 === 0) fx.elementBurst(pos, ELEMENTS[i % ELEMENTS.length], 4, 1);
    if (i % 11 === 0) { fx.telegraphRelease(0, 0, 0, 3, 0xff5a3c, 'bossUlt'); fx.rimSparks(0, 0, 0, 3, 0xff5a3c, 5); }
    if (i % 13 === 0) { fx.incoming(pos, { x: 1, z: 0 }, 1.2); fx.death(pos, 0x88aacc, i % 26 === 0); fx.dust(pos, 1, { x: 0, z: 1 }); fx.sparkle(pos, 0xffe2a0, 14); }
    fx.trail(pos, { x: 0, z: 1 }, 0x9fd8ff, i % 2 ? 'mote' : 'precise');
    fx.update(1 / 60);
  }
  const s = fx.stats();
  assert.equal(countObjects(scene), n0, '使っても scene の物は増えない');
  assert.ok(s.streaks <= VFX_QUALITY[1].streakCap && s.shards <= VFX_QUALITY[1].shardCap, '画質(標準)の上限を守る');
  assert.ok(s.motesAdd <= VFX_QUALITY[1].moteCap && s.motesNormal <= VFX_QUALITY[1].moteCap);
  assert.ok(s.active > 0);
  // 位置・行列に NaN が無い
  scene.traverse(o => {
    if (o.isInstancedMesh && o.count) {
      for (let i = 0; i < o.count * 16; i++) assert.ok(Number.isFinite(o.instanceMatrix.array[i]), 'instanceMatrix');
    }
    if (o.isPoints) {
      const a = o.geometry.attributes.position.array;
      for (let i = 0; i < o.geometry.drawRange.count * 3; i++) assert.ok(Number.isFinite(a[i]), 'points');
    }
  });
  for (let i = 0; i < 240; i++) fx.update(1 / 30);   // 8 秒
  assert.equal(fx.stats().active, 0, '時間が経てば全部畳まれる');
  scene.traverse(o => { if (o.userData.combatVfx) assert.equal(o.visible, false, '使い終わった物は見えない'); });
  assert.equal(countLights(scene), 0);
});

test('描画: 画質の予算 ―― 軽量は上限が小さく、下げた瞬間に溢れた分を畳む。clear で全部消える', () => {
  const scene = new THREE.Scene();
  const fx = createCombatVfx(scene, {});
  fx.setQuality(2);
  const p = new THREE.Vector3();
  for (let i = 0; i < 60; i++) fx.impact(p, null, resolveImpact({ classKey: 'rogue', job: 'berserker', element: 'fire', weight: 2.2, isFinish: true, qualityIdx: 2 }));
  fx.update(0.001);
  const hi = fx.stats();
  fx.setQuality(0);
  const lo = fx.stats();
  assert.ok(lo.streaks <= VFX_QUALITY[0].streakCap && lo.shards <= VFX_QUALITY[0].shardCap && lo.motesAdd <= VFX_QUALITY[0].moteCap);
  assert.ok(hi.streaks >= lo.streaks);
  for (let i = 0; i < 60; i++) fx.impact(p, null, resolveImpact({ classKey: 'rogue', job: 'berserker', weight: 2.2, qualityIdx: 0 }));
  fx.update(0.001);
  assert.ok(fx.stats().streaks <= VFX_QUALITY[0].streakCap);
  fx.clear();
  assert.equal(fx.stats().active, 0);
});

test('描画: 予兆の着弾は輪の半径の外へ粒を飛ばさない', () => {
  const scene = new THREE.Scene();
  const fx = createCombatVfx(scene, { floorAt: () => 0 });
  fx.setQuality(2);
  const R = 2.4;
  fx.telegraphRelease(0, 0, 0, R, 0xff5a3c, 'boss');
  let maxR = 0;
  const pts = scene.getObjectByName('combat-vfx').children.filter(o => o.isPoints);
  for (let i = 0; i < 40; i++) {
    fx.update(1 / 60);
    for (const p of pts) {
      const a = p.geometry.attributes.position.array, A = p.geometry.attributes.aAlpha.array;
      for (let j = 0; j < p.geometry.drawRange.count; j++) if (A[j] > 0.02) maxR = Math.max(maxR, Math.hypot(a[j * 3], a[j * 3 + 2]));
    }
  }
  assert.ok(maxR <= R + 0.05, `土埃は判定の半径の内側(最大 ${maxR.toFixed(2)} ≤ ${R})`);
  const ringScale = Math.max(...scene.getObjectByName('combat-vfx').children.filter(o => o.isMesh && !o.isInstancedMesh && o.geometry.index && o.visible).map(o => o.scale.x), 0);
  assert.ok(ringScale <= R + 1e-6, '着弾の輪も半径の内側');
});

test('環境: 森・村・水路・館・神殿・塔に場所の空気の粒が足され、種類は既存の表の中だけ', async () => {
  const { LOCATION_ATMOSPHERE, PARTICLE_KINDS, validateAtmosphere } = await import('../../src/core/location-atmosphere.js');
  assert.deepEqual(validateAtmosphere(), []);
  const want = { road2: 'leaf', duskvillage: 'dust', waterway: 'mist', mansion: 'leaf', temple: 'mote', clocktower: 'gust' };
  for (const [w, kind] of Object.entries(want)) {
    const ps = LOCATION_ATMOSPHERE[w].particles;
    assert.ok(ps.length >= 2, `${w}: 層が 2 つ以上`);
    assert.ok(ps.some(p => p.kind === kind), `${w}: ${kind}`);
    for (const p of ps) assert.ok(PARTICLE_KINDS.includes(p.kind));
  }
  // 霧の粒は予兆を隠さない薄さ(地表の霧の上限 0.3 より薄い)
  for (const p of LOCATION_ATMOSPHERE.waterway.particles) if (p.kind === 'mist') assert.ok(p.opacity <= 0.3);
  const fx = read('../../src/render/atmosphere-fx.js');
  for (const k of ['leaf: 8', 'mote: 9', 'gust: 10']) assert.ok(fx.includes(k), k);
  assert.ok(/uKind < 8\.5/.test(fx) && /uKind < 9\.5/.test(fx), '新しい動きの分岐がある');
});

test('環境: 粒の数は画質で減る(drawRange。Points の数・描画数は変えない)', () => {
  const src = read('../../src/legacy/parts/02-world-atmosphere.js');
  assert.match(src, /spec\.count \* vfxQuality\(qualityIdx\)\.atmosphereMul/);
  assert.match(src, /p\.geometry\.setDrawRange\(0, nWant\)/);
  assert.ok(VFX_QUALITY[0].atmosphereMul < VFX_QUALITY[2].atmosphereMul);
  assert.ok(VFX_QUALITY[0].atmosphereMul >= 0.5, '軽量でも半分は残す(場所の読み)');
});

test('漏れの修正: 必殺技の輪・放射の矢・灯りは形を共有し、材質を解放する', () => {
  const src = read('../../src/legacy/parts/11-combat-actions.js');
  const ult = src.slice(src.indexOf('function spawnUltimateVFX'), src.indexOf('function flashScreen'));
  assert.ok(!/new THREE\.RingGeometry/.test(ult.replace('_ultRingGeo = new THREE.RingGeometry', '')), '輪の形を毎回作らない');
  assert.match(ult, /ringMat\.dispose\(\)/);
  const radial = src.slice(src.indexOf('function spawnRadialArrowsVFX'), src.indexOf('function radialArrowGeo'));
  assert.ok(!/new THREE\.ConeGeometry/.test(radial), '矢の形を毎回作らない');
  assert.match(radial, /a\.mat\.dispose\(\)/);
  const light = src.slice(src.indexOf('function spawnObserveLightVFX'), src.indexOf('function spawnObservePulse'));
  assert.match(light, /mesh\.geometry\.dispose\(\); mat\.dispose\(\)/);
  assert.match(src, /function projectileMaterial\(/);
});

test('繋ぎ込み: 回避の土煙・宝箱の輝きは見た目だけ(判定・数値の行の後に足しただけ)', () => {
  const input = read('../../src/legacy/parts/10-input.js');
  assert.match(input, /state\.dodgeDir = dir;\n\s*if\(combatVfx\) combatVfx\.dust\(state\.pos, 0\.8, dir\);/);
  assert.match(input, /state\.dodgeT = 0\.2;/, '回避の長さは変えない');
  assert.match(input, /state\.dodgeCD = 0\.75;/, '回避のクールダウンは変えない');
  for (const p of ['../../src/legacy/parts/08-loot-equipment.js', '../../src/legacy/parts/14-dungeon-road2.js']) {
    assert.match(read(p), /c\.opened = true; sfx\('chest'\);\n\s*if\(combatVfx\) combatVfx\.sparkle\(c\.pos, 0xffe2a0, 16\);/, p);
  }
  const ca = read('../../src/legacy/parts/11-combat-actions.js');
  assert.match(ca, /const ultEl = setSkillVfxElement\('ult', 1\.4\);/);
});

test('Review R1 Critical-1: 村の輪の段階 ―― 水鏡の影・分身・同じ色のボスの近接は同じ「通常」(段階の見た目で本体を教えない)', async () => {
  const { RING_COLORS } = await import('../../src/core/dusk-enemies.js');
  const boss = { isBoss: true }, mob = {};
  assert.equal(RING_COLORS.bossMelee, RING_COLORS.mirror, '前提: ボスの近接は分身と同じ色');
  assert.equal(villageRingTier('bossMelee', boss), villageRingTier('mirror', { atkType: 'mirror' }));
  assert.equal(villageRingTier('bossMelee', boss), 'normal');
  assert.equal(villageRingTier('mirror', boss), 'normal');
  assert.equal(villageRingTier('foam', mob), telegraphTierFor(mob));
  const src = read('../../src/legacy/parts/07-ai-combat.js');
  assert.match(src, /RING_COLORS\.bossMelee, RING_STYLE\.bossMelee, 'bossMelee'\)/);
  assert.match(src, /RING_COLORS\.mirror, RING_STYLE\.mirror, 'mirror'\)/);
  assert.match(src, /tier: villageRingTier\(ringKind, en\)/);
});

test('Review R1 Major-1: 床の扇の斬撃の三日月は、どの半角でも全頂点が扇の内側(半角・半径)に収まる', () => {
  for (const h of [0.2, 0.3, 0.42, 1.0, 1.15, 1.75, 3.1]) {
    const kx = slashSpanScale(h);
    for (let a = -CRESCENT_HALF_ARC; a <= CRESCENT_HALF_ARC + 1e-9; a += CRESCENT_HALF_ARC / 50) {
      assert.ok(Math.atan2(kx * Math.abs(Math.sin(a)), Math.cos(a)) <= h + 1e-9, `h=${h} a=${a}`);
    }
    const scene = new THREE.Scene();
    const fx = createCombatVfx(scene, { floorAt: () => 0 });
    const crGeo = fx.geometries()[2];
    const yaw = 0.7, R = 3, ox = 2, oz = -1;
    fx.groundSlash(ox, 0, oz, yaw, R, h, 0xff8a5a, 2);
    const v = new THREE.Vector3();
    let checked = 0;
    for (let step = 0; step < 40; step++) {
      fx.update(1 / 60);
      scene.updateMatrixWorld(true);
      for (const o of fx.objects) {
        if (!o.visible || o.geometry !== crGeo) continue;
        const pa = o.geometry.attributes.position;
        for (let i = 0; i < pa.count; i++) {
          v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
          const dx = v.x - ox, dz = v.z - oz;
          let d = Math.atan2(dx, dz) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          assert.ok(Math.abs(d) <= h + 1e-4, `h=${h}: 頂点の角度 ${Math.abs(d).toFixed(3)} が半角を超える`);
          assert.ok(Math.hypot(dx, dz) <= R + 1e-4, `h=${h}: 半径を超える`);
          checked++;
        }
      }
    }
    assert.ok(checked > 0, '三日月が描かれた');
  }
  assert.match(read('../../src/render/combat-vfx.js'), /const kx = slashSpanScale\(h\);/);
});

test('Review R1 Minor-1・2: 予兆の複製した材質は外す時に解放し、見た目の倍率は毎フレーム新しい物を作らない', () => {
  const out = {};
  assert.equal(telegraphLook(0.5, 'boss', 0.1, out), out, 'out を渡すとそれへ書いて返す');
  assert.deepEqual(telegraphLook(0.5, 'boss', 0.1), out, '値は同じ');
  const src = read('../../src/legacy/parts/07-ai-combat.js');
  assert.match(src, /function removeTelegraphMesh\(obj\)/);
  assert.match(src, /\[u\.ring, u\.fill, u\.inner\]\.forEach\(m=>\{ if\(m && m\.material\) m\.material\.dispose\(\); \}\)/);
  for (const p of ['../../src/legacy/parts/07-ai-combat.js', '../../src/legacy/parts/02-world-common.js', '../../src/legacy/parts/14-dungeon-ghostship.js']) {
    assert.ok(!/scene\.remove\(\w+\.meleeTelegraphMesh\)/.test(read(p)), `${p}: 予兆は removeTelegraphMesh で外す`);
  }
  assert.ok(!/telegraphLook\([^)]*telegraphClock\)/.test(src + read('../../src/legacy/parts/14-dungeon-ghostship.js')), '呼び出しは書き込み先を渡す');
});
