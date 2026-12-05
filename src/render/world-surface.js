/* 地面・壁の大きな濃淡と水面(GAME-VISUAL-REBUILD-001、設計 §2-2・§2-6)。

   ■ 何を直すか
   床・地面・壁は「繰り返しの小さなテクスチャ」か「色だけ」で、広い面ほど一色の板に見えていた
   (変更前の撮影: 温室の緑・水路の灰青・神殿の黄・道の砂色・村の赤茶)。
   ここでは標準のシェーダー(MeshStandardMaterial)に数行を差し込み、ワールド座標の低周波のノイズで
     ・色の濃淡(2 色 tintA / tintB の間。テクスチャの繰り返しを崩す)
     ・床の濡れ(上向きの面の低い所だけ、粗さを下げて灯りを映す)
   を足す。新しい Material の種類・メッシュは作らない。

   ■ 共有
   uniform は 1 つの入れ物(WS_UNIFORMS)を全 Material で共有する。場所を替えたら setWorldSurface で値を書くだけ。
   プログラムは customProgramCacheKey で 1 つの差し込みにまとまる(three は Material の他の設定ごとに
   プログラムを分けるので、差し込みの前と同じ数のプログラムになる)。

   ■ 水面
   attachWaterSurface: 水の Material に、ワールド座標で流れる 2 層の法線の揺れと、視線の角度で空の色へ寄せる
   項(フレネル)を足す。時刻は WS_UNIFORMS.wsTime(毎フレーム setWorldSurfaceTime)。

   キャラクターの Material(onBeforeCompile を既に持つもの)・半透明・発光する Material には付けない
   (worldSurfaceEligible)。 */
import * as THREE from 'three';

export const WORLD_SURFACE_KEY = 'gvr-world-surface-1';
export const WATER_SURFACE_KEY = 'gvr-water-surface-2';

export const WS_UNIFORMS = {
  wsTintA: { value: new THREE.Vector3(1, 1, 1) },
  wsTintB: { value: new THREE.Vector3(1, 1, 1) },
  wsScale: { value: new THREE.Vector2(0.05, 0.2) },
  wsStrength: { value: 0 },
  wsWet: { value: 0 },
  wsFloorBoost: { value: 1 },
  wsTime: { value: 0 },
  wsSky: { value: new THREE.Color(0x203040) },
};

const NOISE = `
float wsHash( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float wsNoise( vec2 p ){
  vec2 i = floor( p ); vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wsHash( i ), wsHash( i + vec2( 1.0, 0.0 ) ), u.x ),
              mix( wsHash( i + vec2( 0.0, 1.0 ) ), wsHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}`;

const VERT_HEAD = 'varying vec3 vWsPos;\nvarying vec3 vWsN;';
const VERT_BODY = `#include <project_vertex>
{
  vec4 wsP = vec4( transformed, 1.0 );
  vec3 wsN0 = objectNormal;
  #ifdef USE_INSTANCING
    wsP = instanceMatrix * wsP;
    wsN0 = mat3( instanceMatrix ) * wsN0;
  #endif
  wsP = modelMatrix * wsP;
  vWsPos = wsP.xyz;
  vWsN = normalize( mat3( modelMatrix ) * wsN0 );
}`;

const FRAG_HEAD = `varying vec3 vWsPos;
varying vec3 vWsN;
uniform vec3 wsTintA;
uniform vec3 wsTintB;
uniform vec2 wsScale;
uniform float wsStrength;
uniform float wsWet;
uniform float wsFloorBoost;
${NOISE}
float wsMacro( vec3 p, vec3 n ){
  vec3 an = abs( n );
  vec2 q = an.y > 0.6 ? p.xz : ( an.x > an.z ? p.zy : p.xy );
  float a = wsNoise( q * wsScale.x );
  float b = wsNoise( q * wsScale.y + 17.3 );
  float c = wsNoise( q * wsScale.y * 3.7 + 41.7 );
  return clamp( a * 0.5 + b * 0.36 + c * 0.14, 0.0, 1.0 );
}`;

const FRAG_MAP = `#include <map_fragment>
float wsUp = clamp( vWsN.y, 0.0, 1.0 );
float wsM = wsMacro( vWsPos, vWsN );
{
  float wsK = wsStrength * mix( 1.0, wsFloorBoost, smoothstep( 0.6, 0.9, wsUp ) );
  vec3 wsTint = mix( wsTintA, wsTintB, smoothstep( 0.25, 0.75, wsM ) );
  diffuseColor.rgb *= mix( vec3( 1.0 ), wsTint, clamp( wsK, 0.0, 1.0 ) );
}`;

const FRAG_ROUGH = `#include <roughnessmap_fragment>
if ( wsWet > 0.0 ) {
  float wsPuddle = smoothstep( 0.42, 0.18, wsM ) * smoothstep( 0.85, 0.97, wsUp );
  roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.22 ), wsPuddle * wsWet );
  diffuseColor.rgb *= 1.0 - 0.28 * wsPuddle * wsWet;
}`;

/* シェーダーの文字列へ差し込む(純粋関数。unit テスト用)。差し込めない形なら null */
export function injectWorldSurface(vertexShader, fragmentShader){
  if(!vertexShader.includes('#include <project_vertex>') || !vertexShader.includes('void main()')) return null;
  if(!fragmentShader.includes('#include <map_fragment>') || !fragmentShader.includes('#include <roughnessmap_fragment>')) return null;
  const vs = vertexShader.replace('void main()', VERT_HEAD + '\nvoid main()').replace('#include <project_vertex>', VERT_BODY);
  const fs = fragmentShader.replace('void main()', FRAG_HEAD + '\nvoid main()')
    .replace('#include <map_fragment>', FRAG_MAP)
    .replace('#include <roughnessmap_fragment>', FRAG_ROUGH);
  return { vertexShader: vs, fragmentShader: fs };
}

/* 付けてよい Material か。キャラクター(既に差し込みを持つ)・半透明・発光・水は除く */
export function worldSurfaceEligible(mat){
  if(!mat || !mat.isMeshStandardMaterial) return false;
  if(mat.onBeforeCompile && mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
  if(mat.userData && (mat.userData.noWorldSurface || mat.userData.wsAttached || mat.userData.csUniforms)) return false;
  if(mat.transparent || mat.opacity < 1) return false;
  if(mat.emissive && mat.emissiveIntensity > 0 && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.3) return false;
  return true;
}

export function attachWorldSurface(mat){
  if(!worldSurfaceEligible(mat)) return false;
  mat.userData.wsAttached = true;
  mat.onBeforeCompile = (shader) => {
    const r = injectWorldSurface(shader.vertexShader, shader.fragmentShader);
    if(!r) return;
    shader.vertexShader = r.vertexShader;
    shader.fragmentShader = r.fragmentShader;
    shader.uniforms.wsTintA = WS_UNIFORMS.wsTintA;
    shader.uniforms.wsTintB = WS_UNIFORMS.wsTintB;
    shader.uniforms.wsScale = WS_UNIFORMS.wsScale;
    shader.uniforms.wsStrength = WS_UNIFORMS.wsStrength;
    shader.uniforms.wsWet = WS_UNIFORMS.wsWet;
    shader.uniforms.wsFloorBoost = WS_UNIFORMS.wsFloorBoost;
  };
  mat.customProgramCacheKey = () => WORLD_SURFACE_KEY;
  mat.needsUpdate = true;
  return true;
}

/* 作り終えたワールドの物へ付ける。戻り値は付けた Material の数 */
export function applyWorldSurface(roots){
  const done = new Set();
  let n = 0;
  roots.forEach(root => root && root.traverse && root.traverse(o => {
    if(!o.isMesh || !o.material || o.userData.noWorldSurface) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => { if(!done.has(m)){ done.add(m); if(attachWorldSurface(m)) n++; } });
  }));
  return n;
}

/* 場所の表(core/location-atmosphere.js の surface)の値を書く */
export function setWorldSurface(surface){
  const s = surface || {};
  const a = s.tintA || [1, 1, 1], b = s.tintB || [1, 1, 1], sc = s.scale || [0.05, 0.2];
  WS_UNIFORMS.wsTintA.value.set(a[0], a[1], a[2]);
  WS_UNIFORMS.wsTintB.value.set(b[0], b[1], b[2]);
  WS_UNIFORMS.wsScale.value.set(sc[0], sc[1]);
  WS_UNIFORMS.wsStrength.value = s.strength || 0;
  WS_UNIFORMS.wsWet.value = s.wet || 0;
  WS_UNIFORMS.wsFloorBoost.value = s.floorBoost || 1;
}

export function setWorldSurfaceTime(t, skyColor){
  WS_UNIFORMS.wsTime.value = t;
  if(skyColor) WS_UNIFORMS.wsSky.value.copy(skyColor);
}

/* ---------------- 水面 ---------------- */
const WATER_FRAG_HEAD = `varying vec3 vWsPos;
varying vec3 vWsN;
uniform float wsTime;
uniform vec3 wsSky;
uniform float wvStrength;
uniform float wvScale;
uniform float wvFres;
${NOISE}
vec2 wvGrad( vec2 p ){
  float e = 0.35;
  float c = wsNoise( p );
  return vec2( wsNoise( p + vec2( e, 0.0 ) ) - c, wsNoise( p + vec2( 0.0, e ) ) - c ) / e;
}`;
const WATER_FRAG_NORMAL = `#include <normal_fragment_maps>
{
  vec2 wq = vWsPos.xz * wvScale;
  vec2 g = wvGrad( wq + vec2( wsTime * 0.31, wsTime * 0.17 ) ) * 0.6 + wvGrad( wq * 2.3 - vec2( wsTime * 0.23, -wsTime * 0.29 ) ) * 0.4;
  vec3 wn = normalize( vec3( -g.x * wvStrength, 1.0, -g.y * wvStrength ) );
  normal = normalize( mix( normal, ( viewMatrix * vec4( wn, 0.0 ) ).xyz, 0.85 ) );
  // 揺らした法線で鋭い映り込みが点光源ごとの細かい斑点にならないよう、面の粗さに下限を置く(柔らかい光の帯にする)
  roughnessFactor = max( roughnessFactor, 0.34 );
}`;
const WATER_FRAG_TAIL = `{
  vec3 wv = normalize( vViewPosition );
  float wf = pow( 1.0 - clamp( abs( dot( normalize( normal ), wv ) ), 0.0, 1.0 ), 3.0 );
  outgoingLight = mix( outgoingLight, wsSky * 0.9 + outgoingLight * 0.3, clamp( wf * wvFres, 0.0, 0.85 ) );
}`;

export function injectWaterSurface(vertexShader, fragmentShader){
  if(!vertexShader.includes('#include <project_vertex>') || !fragmentShader.includes('#include <normal_fragment_maps>')) return null;
  const tailAt = fragmentShader.includes('#include <opaque_fragment>') ? '#include <opaque_fragment>'
    : (fragmentShader.includes('#include <output_fragment>') ? '#include <output_fragment>' : null);
  if(!tailAt) return null;
  const vs = vertexShader.replace('void main()', VERT_HEAD + '\nvoid main()').replace('#include <project_vertex>', VERT_BODY);
  const fs = fragmentShader.replace('void main()', WATER_FRAG_HEAD + '\nvoid main()')
    .replace('#include <normal_fragment_maps>', WATER_FRAG_NORMAL)
    .replace(tailAt, WATER_FRAG_TAIL + '\n' + tailAt);
  return { vertexShader: vs, fragmentShader: fs };
}

/* 水の Material に揺れとフレネルを付ける。opts: strength(揺れ 0.3〜1.2)・scale(波の細かさ)・fres(空の映り込み) */
export function attachWaterSurface(mat, opts){
  if(!mat || !mat.isMeshStandardMaterial || (mat.userData && mat.userData.wvAttached)) return false;
  const o = opts || {};
  const u = { wvStrength: { value: o.strength ?? 0.7 }, wvScale: { value: o.scale ?? 0.35 }, wvFres: { value: o.fres ?? 0.6 } };
  mat.userData.wvAttached = true;
  mat.userData.noWorldSurface = true;
  mat.userData.wvUniforms = u;
  mat.onBeforeCompile = (shader) => {
    const r = injectWaterSurface(shader.vertexShader, shader.fragmentShader);
    if(!r) return;
    shader.vertexShader = r.vertexShader;
    shader.fragmentShader = r.fragmentShader;
    shader.uniforms.wsTime = WS_UNIFORMS.wsTime;
    shader.uniforms.wsSky = WS_UNIFORMS.wsSky;
    Object.assign(shader.uniforms, u);
  };
  mat.customProgramCacheKey = () => WATER_SURFACE_KEY;
  mat.needsUpdate = true;
  return true;
}
