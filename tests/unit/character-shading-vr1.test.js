// VISUAL-REBUILD-001 VR-1(DEC-048)の単体テスト: src/render/character-shading.js の差し込みと、
// player-palette.js の VR-1 の質感表。ゲームを起動せずに確かめる。Run with `npm run test:unit`。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CHARACTER_SHADING, CHARACTER_SHADING_KEY, injectCharacterShading,
  attachCharacterShading, setCharacterLining, setCharacterShading, WORLD_MATCH_SURFACE, injectCharacterVertex,
} from '../../src/render/character-shading.js';
import { PLAYER_FINISH_VR1, VR1_PALETTE_KEYS, isVr1PaletteKey, PLAYER_PALETTE, vr1RoleFinish } from '../../src/render/player-palette.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const standardFrag = THREE.ShaderLib.standard.fragmentShader;
const standardVert = THREE.ShaderLib.standard.vertexShader;

test('three の MeshStandardMaterial の fragmentShader へ差し込める(最後の段・光の段・uniform)', () => {
  const fs = injectCharacterShading(standardFrag);
  assert.ok(fs, '差し込めた');
  const decl = { csHueKeep:'float', csLift:'float', csSss:'vec3', csSheen:'vec3', csSheenPow:'float', csEnvTint:'float', csBand:'vec3', csBandRange:'vec3' };
  for (const [u, t] of Object.entries(decl)) {
    assert.ok(fs.includes(`uniform ${t} ${u};`), `uniform ${t} ${u} の宣言がある`);
  }
  assert.ok(fs.indexOf('uniform float csHueKeep;') < fs.indexOf('void main()'), 'uniform は main の前');
  const tail = fs.indexOf('csHueKeep )');
  const opaque = fs.indexOf('#include <opaque_fragment>');
  assert.ok(tail > 0 && opaque > tail, '項は最後の段(opaque_fragment)の直前');
  assert.ok(fs.indexOf('hemisphereLights[ 0 ].skyColor') > fs.indexOf('#include <lights_fragment_end>'), '映り込みの色は光の段の後');
  assert.equal(fs.split('#include <opaque_fragment>').length, 2, '最後の段は 1 回だけ');
});

test('差し込む場所が無い文字列には何もしない(null)', () => {
  assert.equal(injectCharacterShading('void main(){ gl_FragColor = vec4(1.0); }'), null);
});

test('古い three の <output_fragment> にも差し込める', () => {
  const old = standardFrag.replace('#include <opaque_fragment>', '#include <output_fragment>');
  const fs = injectCharacterShading(old);
  assert.ok(fs && fs.indexOf('csHueKeep )') < fs.indexOf('#include <output_fragment>'));
});

test('attach は 1 回だけ。プログラムは全素材で共有(cache key)。uniform は列挙されない', () => {
  const m = new THREE.MeshStandardMaterial();
  attachCharacterShading(m, v3);
  const u = m.userData.csUniforms;
  attachCharacterShading(m, v3);
  assert.equal(m.userData.csUniforms, u, '2 回目は同じ入れ物');
  assert.equal(m.customProgramCacheKey(), CHARACTER_SHADING_KEY);
  assert.ok(!Object.keys(m.userData).includes('csUniforms'), 'userData の複製・JSON に入らない');
  const shader = { vertexShader: standardVert, fragmentShader: standardFrag, uniforms: {} };
  m.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('csSheen'));
  assert.ok(shader.vertexShader.includes('csObjY = position.y;'), '頂点にも高さの varying が入る(fragment と対)');
  assert.equal(shader.uniforms.csLift, u.csLift, 'uniform は Material の入れ物と同じもの');
});

test('setCharacterShading は役割の値を書く。知らない役割は 0(元の MeshStandardMaterial と同じ)', () => {
  const m = attachCharacterShading(new THREE.MeshStandardMaterial(), v3);
  assert.ok(setCharacterShading(m, 'skin'));
  const u = m.userData.csUniforms;
  assert.equal(u.csHueKeep.value, CHARACTER_SHADING.skin.hueKeep);
  assert.equal(u.csSss.value.x, CHARACTER_SHADING.skin.sss[0]);
  setCharacterShading(m, 'nope');
  assert.equal(u.csHueKeep.value, 0); assert.equal(u.csLift.value, 0); assert.equal(u.csEnvTint.value, 0);
  assert.equal(u.csSheen.value.length(), 0);
  assert.equal(setCharacterShading(new THREE.MeshStandardMaterial(), 'skin'), false, '差し込みの無い Material には何もしない');
});

test('役割の値: 肌が最も色相を保ち、肌だけが暖かい SSS を持つ。金属だけが映り込みを空の色で染める', () => {
  const S = CHARACTER_SHADING;
  for (const r of Object.keys(S)) if (r !== 'skin') assert.ok(S.skin.hueKeep > S[r].hueKeep, `肌 > ${r}`);
  assert.ok(S.skin.sss[0] > S.skin.sss[1] && S.skin.sss[1] > S.skin.sss[2], '肌の SSS は赤 > 緑 > 青');
  for (const r of Object.keys(S)) assert.equal(S[r].envTint > 0, r === 'metal', `${r} の envTint`);
  for (const r of Object.keys(S)) assert.ok(S[r].lift < 0.1, `${r}: 下限は小さく(肌を単純に明るくしない)`);
});

test('VR-1 の質感表: 対象は 8 職の行(影の旅人は対象外)。布は艶を抑え、革は布より艶、金属だけが金属', () => {
  // CHARACTER-REBUILD-001 W2(DEC-050): 剣士だけ → 8 職(上位職を含む)。影の旅人は従来のまま
  for (const k of Object.keys(PLAYER_PALETTE)) assert.equal(isVr1PaletteKey(k), k !== 'wanderer', `${k}`);
  assert.equal(VR1_PALETTE_KEYS.size, 8);
  for (const k of VR1_PALETTE_KEYS) {
    const RF = vr1RoleFinish(k);
    assert.ok(RF, `${k} の role → 素材`);
    for (const role of ['main', 'sub', 'layer', 'accent', 'hat', 'trim', 'belt', 'boot']) assert.ok(PLAYER_FINISH_VR1[RF[role]], `${k}.${role} = ${RF[role]} は質感表にある`);
  }
  assert.equal(vr1RoleFinish('wanderer'), null);
  const F = PLAYER_FINISH_VR1;
  for (const k of ['skin', 'hair', 'cloth', 'inner', 'hat', 'fur', 'leather', 'canvas', 'knit', 'weaponWood']) assert.equal(F[k].metalness, 0, `${k} は金属でない`);
  for (const k of ['metal', 'weaponSteel', 'weaponDarkSteel', 'weaponTrim']) assert.ok(F[k].metalness >= 0.8, `${k} は金属`);
  assert.ok(F.cloth.roughness >= 0.9 && F.inner.roughness >= 0.9, '布は艶を抑える');
  assert.ok(F.leather.roughness < F.cloth.roughness - 0.3, '革は布とはっきり違う艶');
  assert.ok(F.leather.roughness > F.metal.roughness, '革はプラスチック・金属ほど艶を出さない');
  assert.ok(F.metal.roughness >= 0.25, '金属は鏡面にしない');
  for (const k of Object.keys(F)) assert.ok(CHARACTER_SHADING[F[k].shade], `${k} の shade は表にある`);
});

test('W5: 髪だけ上面の光沢の帯(エンジェルリング)を持つ。他の役割は帯 0(元の見え方)', () => {
  const m = attachCharacterShading(new THREE.MeshStandardMaterial(), v3);
  setCharacterShading(m, 'hair');
  const u = m.userData.csUniforms;
  assert.ok(u.csBand.value.x > 0 && u.csBandRange.value.x < u.csBandRange.value.y && u.csBandRange.value.y <= 1);
  for (const role of Object.keys(CHARACTER_SHADING).filter(r => r !== 'hair')) {
    setCharacterShading(m, role);
    assert.equal(u.csBand.value.x + u.csBand.value.y + u.csBand.value.z, 0, role);
  }
  const fs = injectCharacterShading(standardFrag);
  assert.ok(fs.includes('viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 )'), '帯はワールドの上に対する面の向きで決める(カメラが回っても頭の上面に残る)');
});

test('REBUILD-005: 世界に合わせる役割(atlasWorld。新世代の atlasNext は次の行で確かめる)だけが色の mip の偏りと色の整えを持つ。他の役割は元のまま', () => {
  const m = attachCharacterShading(new THREE.MeshStandardMaterial(), v3);
  const u = m.userData.csUniforms;
  for (const role of Object.keys(CHARACTER_SHADING).filter(r => r !== 'atlasWorld' && r !== 'atlasNext')) {
    setCharacterShading(m, role);
    assert.equal(u.csTexBias.value, 0, role);
    assert.deepEqual([u.csAlbedo.value.x, u.csAlbedo.value.y, u.csAlbedo.value.z], [1, 1, 1], role);
    assert.equal(u.csRoughMin.value, 0, role);
  }
  // CHARACTER-REBUILD-010 E: 色の細かさは焼いたまま(偏り 0)、暗い布だけを持ち上げ、粗さの差(革・金具の艶)を残す低い下限
  setCharacterShading(m, 'atlasNext');
  assert.equal(u.csTexBias.value, 0);
  assert.ok(u.csAlbedo.value.x >= 1 && u.csAlbedo.value.z < 1);
  assert.ok(u.csRoughMin.value > 0 && u.csRoughMin.value < 0.5);
  setCharacterShading(m, 'atlasWorld');
  assert.ok(u.csTexBias.value > 0 && u.csTexBias.value <= 1, '細かい汚れをならす。島の小さいアトラスなので 1 段まで(Phase A review R1)');
  assert.ok(u.csBiasFade.value.x < u.csBiasFade.value.y && u.csBiasFade.value.y <= 2.2, '頭(顎 2.212 m から上)には偏りを掛けない');
  assert.ok(u.csRoughMin.value >= 0.8, '粗さの下限は地形・敵の粗さ(0.8〜0.95)');
  assert.ok(u.csAlbedo.value.x > 1 && u.csAlbedo.value.z < 1, '暗い焼き込みの色を持ち上げる');
  const fs = injectCharacterShading(standardFrag);
  assert.ok(fs.includes('texture2D( map, vMapUv, csTexBias * csBody )'), '色のテクスチャは偏りつきで読む(頭は 0)');
  assert.ok(fs.includes('roughnessFactor = max( roughnessFactor, csRoughMin );'), '粗さの下限は map を掛けた後に');
  assert.ok(fs.includes('if ( csAlbedo != vec3( 1.0 ) )'), '既定値では色を整える計算を飛ばす');
  assert.ok(fs.includes('diffuseColor.rgb = mix( diffuseColor.rgb, csG, csBody );'), '色の整えも頭には掛けない');
  assert.ok(!fs.includes('#include <map_fragment>'), '標準の読み込みは置き換わる(2 回掛けない)');
  assert.ok(WORLD_MATCH_SURFACE.normalScale > 0 && WORLD_MATCH_SURFACE.normalScale < 1);
});

test('REBUILD-005: 置き換える three の段の中身を固定する(three を上げた時に気付く)', () => {
  const chunk = THREE.ShaderChunk;
  assert.equal(chunk.map_fragment.replace(/\s+/g, ' ').trim(), '#ifdef USE_MAP diffuseColor *= texture2D( map, vMapUv ); #endif',
    'map_fragment が変わったら FRAG_MAP を見直す');
  assert.ok(chunk.roughnessmap_fragment.includes('float roughnessFactor = roughness;'), 'roughnessFactor の名前が変わったら FRAG_ROUGH を見直す');
  assert.ok(standardVert.includes('#include <begin_vertex>'));
  assert.equal(injectCharacterVertex('void main(){}'), null, 'begin_vertex の無い頂点には入れない');
});

test('布の裏の色: 呼んだ素材だけが両面になる。呼ばない素材は今までどおり(値は無効、面は片側、色は変わらない)', () => {
  const a = attachCharacterShading(new THREE.MeshStandardMaterial(), v3), b = attachCharacterShading(new THREE.MeshStandardMaterial(), v3);
  assert.equal(setCharacterLining(a, [0.1, 0.05, 0.2], THREE.DoubleSide), true);
  assert.equal(a.side, THREE.DoubleSide); assert.deepEqual(a.userData.csUniforms.csLining.value.toArray(), [0.1, 0.05, 0.2]);
  assert.equal(b.side, THREE.FrontSide); assert.ok(b.userData.csUniforms.csLining.value.x < 0);
  assert.equal(a.userData.csUniforms.csLiningRed.value, 0);   // 既定は白い布の裏。赤い布の裏は、指定した姿(バーサーカー)だけ
  { const r = new THREE.MeshStandardMaterial(); attachCharacterShading(r, (x, y, z) => new THREE.Vector3(x, y, z)); setCharacterLining(r, [0.1, 0.05, 0.2], THREE.DoubleSide, true); assert.equal(r.userData.csUniforms.csLiningRed.value, 1); }
  assert.equal(setCharacterLining(b, null, THREE.DoubleSide), false); assert.equal(b.side, THREE.FrontSide);
  const fs = injectCharacterShading(standardFrag), i = fs.indexOf('csLining.r >= 0.0');
  assert.ok(fs.lastIndexOf('#ifdef DOUBLE_SIDED', i) > 0 && fs.indexOf('#endif', i) > i);
});

test('肌を明るくする段: atlasNext だけに効き、ほかの役割は 1 倍のまま。差し込みは 1 回だけ', () => {
  const m = attachCharacterShading(new THREE.MeshStandardMaterial(), v3), u = m.userData.csUniforms;
  assert.ok(setCharacterShading(m, 'atlasNext')); assert.ok(u.csSkinGain.value > 1);
  for (const role of Object.keys(CHARACTER_SHADING)) {
    if (role === 'atlasNext') continue;
    setCharacterShading(m, role);
    assert.equal(u.csSkinGain.value, 1, `${role} の肌の倍率は 1`);
  }
  const fs = injectCharacterShading(standardFrag);
  assert.equal(fs.split('#include <metalnessmap_fragment>').length, 2, '金属の段は 1 回だけ');
  assert.ok(fs.indexOf('if ( csSkinGain != 1.0 )') > fs.indexOf('#include <metalnessmap_fragment>'), '金属かどうかを読んだ後に肌を選ぶ');
  assert.ok(THREE.ShaderChunk.metalnessmap_fragment.includes('float metalnessFactor = metalness;'), 'metalnessFactor の名前が変わったら FRAG_SKIN を見直す');
});
