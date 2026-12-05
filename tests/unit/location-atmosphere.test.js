/* 場所の空気(GAME-VISUAL-REBUILD-001、設計 §2)。
   固定すること:
     1. 表の整合: 全部の場所が粒子・霧・接地の影の上限の中(敵の予兆を隠さない濃さ)
     2. 第一章・追加シナリオ・拠点の全部の場所に行がある(無い場所が訓練場の中立に落ちない)
     3. 訓練場は色の判断の基準なので、濃淡が弱く粒子も霧も無い
     4. 戦闘中は粒子・霧が薄くなる(上限を超えない・単調に減る)
     5. 道の太陽の向きは時間帯の表(road-daylight.js)が決めるので、ここでは持たない
     6. 地面の濃淡の差し込みは標準のシェーダーに 1 回だけ入り、キャラクター・半透明・発光・水の Material には付かない
     7. 水面の差し込みは法線とフレネルの 2 か所に入る
     8. 光の数は増えない(この仕組みは THREE の光を作らない) */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  LOCATION_ATMOSPHERE, ATMOSPHERE_LIMITS, PARTICLE_KINDS, atmosphereFor, validateAtmosphere,
  mistOpacity, particleOpacity, DEFAULT_ATMOSPHERE,
} from '../../src/core/location-atmosphere.js';
import {
  injectWorldSurface, worldSurfaceEligible, attachWorldSurface, injectWaterSurface, attachWaterSurface,
  setWorldSurface, WS_UNIFORMS, WORLD_SURFACE_KEY, WATER_SURFACE_KEY,
} from '../../src/render/world-surface.js';
import {
  makeParticleField, makeGroundMist, makeContactShadows, setContactShadow, commitContactShadows, CONTACT_MAX, makeLightShafts,
} from '../../src/render/atmosphere-fx.js';

const WORLDS = ['tavern', 'training', 'mansion', 'duskvillage', 'ghostship', 'clocktower', 'road2', 'temple', 'waterway', 'conservatory'];

test('表の整合: validateAtmosphere が空', () => {
  assert.deepEqual(validateAtmosphere(), []);
});

test('validateAtmosphere は上限を超えた行を見つける(検査が空回りしていない)', () => {
  const bad = validateAtmosphere({
    x: { surface: { tintA: [1, 1, 1], tintB: [1, 1, 1], strength: 2, wet: 0 },
         particles: [{ kind: 'smoke', count: 5000, opacity: 1.5 }],
         mist: { opacity: 0.9 }, contact: { strength: 0.95 }, sunDir: [0, -1, 0] },
  });
  for (const k of ['surface strength', 'particle kind', 'particle count', 'particle opacity', 'mist opacity', 'contact', 'sunDir']) {
    assert.ok(bad.some(b => b.includes(k)), `${k} が検出されない: ${bad.join(' / ')}`);
  }
});

test('全部の場所に行がある', () => {
  for (const w of WORLDS) assert.ok(LOCATION_ATMOSPHERE[w], `${w} の行が無い`);
  assert.equal(atmosphereFor('no-such-world'), DEFAULT_ATMOSPHERE);
  assert.equal(DEFAULT_ATMOSPHERE, LOCATION_ATMOSPHERE.training);
});

test('場所ごとに空気が違う(粒子の種類・時間帯が全部同じではない)', () => {
  const kinds = new Set(), tods = new Set();
  for (const w of WORLDS) {
    const a = LOCATION_ATMOSPHERE[w];
    tods.add(a.timeOfDay);
    for (const p of a.particles) { kinds.add(p.kind); assert.ok(PARTICLE_KINDS.includes(p.kind)); }
  }
  assert.ok(kinds.size >= 6, `粒子の種類 ${[...kinds]}`);
  assert.ok(tods.size >= 8, `時間帯 ${[...tods]}`);
});

test('訓練場は中立(濃淡が弱く、粒子・霧なし、太陽は既定)', () => {
  const t = LOCATION_ATMOSPHERE.training;
  assert.ok(t.surface.strength <= 0.3);
  assert.equal(t.particles.length, 0);
  assert.equal(t.mist, null);
  assert.equal(t.sunDir, null);
});

test('道・酒場・水路の太陽は既定(道は road-daylight.js、酒場は既定の向きをテストが固定)', () => {
  for (const w of ['road2', 'tavern', 'waterway', 'training']) assert.equal(LOCATION_ATMOSPHERE[w].sunDir, null, w);
});

test('戦闘中は粒子・霧が薄くなり、上限を超えない', () => {
  for (const w of WORLDS) {
    const a = LOCATION_ATMOSPHERE[w];
    for (const p of a.particles) {
      const o0 = particleOpacity(p, 0), o1 = particleOpacity(p, 1);
      assert.ok(o1 < o0 && o0 <= ATMOSPHERE_LIMITS.particleOpacity, `${w} ${p.kind}`);
    }
    if (a.mist) {
      const m0 = mistOpacity(a.mist, 0), m1 = mistOpacity(a.mist, 1);
      assert.ok(m1 < m0 && m0 <= ATMOSPHERE_LIMITS.mistOpacity, `${w} mist`);
    }
  }
  assert.equal(mistOpacity(null, 0), 0);
  assert.equal(particleOpacity(null, 0), 0);
  assert.equal(mistOpacity({ opacity: 0.2 }, NaN), 0.2);
});

test('地面の濃淡の差し込み: 標準のシェーダーへ 1 回だけ、必要な箇所に入る', () => {
  const vs = THREE.ShaderLib.standard.vertexShader, fs = THREE.ShaderLib.standard.fragmentShader;
  const r = injectWorldSurface(vs, fs);
  assert.ok(r);
  assert.equal(r.vertexShader.split('vWsPos').length > 2, true);
  assert.ok(r.fragmentShader.includes('wsMacro'));
  // 元の処理は残し、その直後に足す(テクスチャ・粗さの既存の計算を置き換えない)
  assert.equal(r.fragmentShader.split('#include <map_fragment>').length, 2);
  assert.equal(r.fragmentShader.split('#include <roughnessmap_fragment>').length, 2);
  assert.ok(r.fragmentShader.indexOf('wsMacro( vWsPos') > r.fragmentShader.indexOf('#include <map_fragment>'));
  assert.equal(r.fragmentShader.split('uniform vec3 wsTintA').length, 2, 'uniform の宣言は 1 回');
  assert.equal(injectWorldSurface('void main(){}', fs), null, '差し込み先が無ければ何もしない');
});

test('付けてよい Material: 標準の不透明だけ。キャラクター・半透明・発光・水・他の種類は除く', () => {
  assert.equal(worldSurfaceEligible(new THREE.MeshStandardMaterial({ color: 0x806040 })), true);
  assert.equal(worldSurfaceEligible(new THREE.MeshLambertMaterial()), false);
  assert.equal(worldSurfaceEligible(new THREE.MeshBasicMaterial()), false);
  assert.equal(worldSurfaceEligible(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 })), false);
  assert.equal(worldSurfaceEligible(new THREE.MeshStandardMaterial({ emissive: 0xffaa00, emissiveIntensity: 1 })), false);
  const ch = new THREE.MeshStandardMaterial(); ch.onBeforeCompile = () => {};
  assert.equal(worldSurfaceEligible(ch), false, 'キャラクターの差し込み(onBeforeCompile)を上書きしない');
  const cs = new THREE.MeshStandardMaterial(); cs.userData.csUniforms = {};
  assert.equal(worldSurfaceEligible(cs), false);
  const w = new THREE.MeshStandardMaterial(); attachWaterSurface(w, {});
  assert.equal(worldSurfaceEligible(w), false, '水は地面の濃淡の対象外');
  assert.equal(w.customProgramCacheKey(), WATER_SURFACE_KEY);
});

test('attachWorldSurface は 1 回だけ付き、プログラムのキーと共有 uniform を使う', () => {
  const m = new THREE.MeshStandardMaterial();
  assert.equal(attachWorldSurface(m), true);
  assert.equal(attachWorldSurface(m), false);
  assert.equal(m.customProgramCacheKey(), WORLD_SURFACE_KEY);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.wsTintA, WS_UNIFORMS.wsTintA, 'uniform は共有の入れ物');
  setWorldSurface(LOCATION_ATMOSPHERE.temple.surface);
  assert.equal(WS_UNIFORMS.wsStrength.value, LOCATION_ATMOSPHERE.temple.surface.strength);
  setWorldSurface(LOCATION_ATMOSPHERE.training.surface);
});

test('水面の差し込みは法線とフレネルの 2 か所', () => {
  const r = injectWaterSurface(THREE.ShaderLib.standard.vertexShader, THREE.ShaderLib.standard.fragmentShader);
  assert.ok(r);
  assert.ok(r.fragmentShader.includes('wvFres'));
  assert.ok(r.fragmentShader.includes('wvStrength'));
});

test('粒子・霧・接地の影・光の筋はそれぞれ 1 描画で、光を作らない', () => {
  const p = makeParticleField(LOCATION_ATMOSPHERE.mansion.particles[0]);
  assert.ok(p.isPoints);
  assert.equal(p.geometry.attributes.position.count, LOCATION_ATMOSPHERE.mansion.particles[0].count);
  const m = makeGroundMist(LOCATION_ATMOSPHERE.mansion.mist);
  assert.ok(m.isMesh);
  const c = makeContactShadows();
  assert.ok(c.isInstancedMesh);
  for (let i = 0; i < CONTACT_MAX + 4; i++) setContactShadow(c, i, i, 0, 0, 0.5, 0.5);   // 範囲外の番号は書かない
  commitContactShadows(c, CONTACT_MAX + 4);
  assert.ok(c.count <= CONTACT_MAX, '上限を超えて描かない');
  const s = makeLightShafts([{ x: 0, y: 4, z: 0, w: 2, h: 8, tilt: 0.2, yaw: 0 }, { x: 4, y: 4, z: 0, w: 2, h: 8, tilt: 0.2, yaw: 1 }], 0xffe0a0, 0.12);
  assert.ok(s.isMesh, '光の筋は 1 つのメッシュへ溶接');
  for (const o of [p, m, c, s]) {
    let lights = 0; o.traverse(x => { if (x.isLight) lights++; });
    assert.equal(lights, 0);
  }
});
