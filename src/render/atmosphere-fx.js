/* 場所の空気の演出(GAME-VISUAL-REBUILD-001、設計 §2-3〜§2-5・§2-7)。

   ・makeParticleField  漂う粒(塵・蛍・胞子・霧の粒・滴・花粉・火の粉)。1 つの THREE.Points(1 描画)を GPU で動かす。
                        粒は注視点の周りの箱の中を mod で巡回するので、数は一定のまま、プレイヤーと一緒に移る
   ・makeGroundMist     地表の霧。注視点の周りの 1 枚の面に、ワールド座標で流れるノイズの透明度
   ・makeContactShadows 接地の影。柔らかい円を InstancedMesh 1 つ(1 描画)で、体ごとに置く
   ・makeLightShaft     光の筋。加算合成の縦長の面 2 枚(十字)。中心が明るく、縁・上下・視線と平行な向きで消える

   どれも光(点光源)を使わず、影を落とさず、深度を書かない(重なった物の見え方を変えない)。
   値は core/location-atmosphere.js の表から。 */
import * as THREE from 'three';

const KIND_ID = { dust: 0, firefly: 1, spore: 2, mist: 3, drip: 4, pollen: 5, ember: 6, snow: 7, leaf: 8, mote: 9, gust: 10 };

const PARTICLE_VS = `
attribute vec4 aSeed;
uniform vec3 uCenter;
uniform vec3 uBox;
uniform float uTime;
uniform float uSize;
uniform float uPixel;
uniform float uKind;
varying float vAlpha;
void main(){
  vec3 s = aSeed.xyz;
  float r = aSeed.w;
  vec3 vel = vec3( 0.0 );
  vec3 sway = vec3( 0.0 );
  float t = uTime;
  float tw = 1.0;
  if ( uKind < 0.5 ) {                // 塵: ゆっくり漂う
    vel = vec3( 0.06, 0.015, 0.04 );
    sway = vec3( sin( t * 0.3 + r * 30.0 ), sin( t * 0.21 + r * 17.0 ) * 0.5, cos( t * 0.27 + r * 23.0 ) ) * 0.35;
  } else if ( uKind < 1.5 ) {         // 蛍: ふらふら飛び、明滅する
    sway = vec3( sin( t * 0.7 + r * 40.0 ), sin( t * 0.9 + r * 13.0 ) * 0.6, cos( t * 0.6 + r * 29.0 ) ) * 1.2;
    tw = smoothstep( 0.2, 0.9, 0.5 + 0.5 * sin( t * ( 1.2 + r * 1.5 ) + r * 60.0 ) );
  } else if ( uKind < 2.5 ) {         // 胞子: ゆっくり昇る
    vel = vec3( 0.03, 0.12, 0.02 );
    sway = vec3( sin( t * 0.4 + r * 21.0 ), 0.0, cos( t * 0.35 + r * 11.0 ) ) * 0.5;
  } else if ( uKind < 3.5 ) {         // 霧の粒: 大きく薄く、横に流れる
    vel = vec3( 0.45, 0.0, 0.18 );
    sway = vec3( 0.0, sin( t * 0.2 + r * 9.0 ) * 0.3, 0.0 );
  } else if ( uKind < 4.5 ) {         // 滴: 落ちる
    vel = vec3( 0.0, -3.2 - r * 1.5, 0.0 );
  } else if ( uKind < 5.5 ) {         // 花粉: 風に流れる
    vel = vec3( 0.55, 0.05, 0.25 );
    sway = vec3( sin( t * 0.8 + r * 33.0 ), sin( t * 1.1 + r * 7.0 ) * 0.4, cos( t * 0.7 + r * 19.0 ) ) * 0.6;
  } else if ( uKind < 6.5 ) {         // 火の粉: 昇りながら消える
    vel = vec3( 0.05, 0.9 + r * 0.6, 0.03 );
    sway = vec3( sin( t * 2.0 + r * 50.0 ), 0.0, cos( t * 1.7 + r * 31.0 ) ) * 0.25;
    tw = 0.6 + 0.4 * sin( t * 9.0 + r * 80.0 );
  } else if ( uKind < 7.5 ) {         // 雪
    vel = vec3( 0.1, -0.6, 0.05 );
    sway = vec3( sin( t * 0.6 + r * 21.0 ), 0.0, cos( t * 0.5 + r * 15.0 ) ) * 0.5;
  } else if ( uKind < 8.5 ) {         // 木の葉: 大きく揺れながら舞い落ち、裏返るたびに明滅する(EFFECT-REBUILD-001)
    vel = vec3( 0.35, -0.42 - r * 0.2, 0.15 );
    float ph = t * ( 0.9 + r * 0.6 ) + r * 37.0;
    sway = vec3( sin( ph ), sin( ph * 2.0 ) * 0.25, cos( ph * 0.8 ) ) * 0.9;
    tw = 0.45 + 0.55 * abs( sin( t * ( 1.6 + r * 1.2 ) + r * 41.0 ) );
  } else if ( uKind < 9.5 ) {         // 光の粒: 差し込む光の中をゆっくり昇り、瞬く(神殿)
    vel = vec3( 0.02, 0.16 + r * 0.08, 0.015 );
    sway = vec3( sin( t * 0.25 + r * 27.0 ), 0.0, cos( t * 0.22 + r * 19.0 ) ) * 0.3;
    tw = smoothstep( 0.35, 1.0, 0.5 + 0.5 * sin( t * ( 0.8 + r * 1.4 ) + r * 70.0 ) );
  } else {                            // 吹き込む風: 速く横に流れ、波のように強まって消える(塔)
    vel = vec3( 2.4 + r * 1.2, 0.05, 0.8 );
    sway = vec3( 0.0, sin( t * 1.3 + r * 23.0 ) * 0.35, 0.0 );
    tw = smoothstep( 0.4, 1.0, sin( t * 0.7 + s.x * 5.0 + s.y * 2.0 ) );
  }
  vec3 lo = uCenter - uBox * 0.5;
  vec3 p = mod( s * uBox + vel * t + sway - lo, uBox ) + lo;
  // 箱の縁(特に上下)で消して、巡回の継ぎ目を見せない
  vec3 q = ( p - lo ) / uBox;
  float edge = smoothstep( 0.0, 0.12, q.x ) * smoothstep( 1.0, 0.88, q.x ) * smoothstep( 0.0, 0.12, q.z ) * smoothstep( 1.0, 0.88, q.z )
             * smoothstep( 0.0, 0.15, q.y ) * smoothstep( 1.0, 0.8, q.y );
  vAlpha = edge * tw * ( 0.55 + 0.45 * r );
  vec4 mv = viewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixel * ( 300.0 / max( 1.0, -mv.z ) ) * ( 0.6 + 0.8 * r );
}`;
const PARTICLE_FS = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSoft;
varying float vAlpha;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length( c ) * 2.0;
  float a = 1.0 - smoothstep( uSoft, 1.0, d );
  a *= a;
  if ( a * vAlpha < 0.01 ) discard;
  gl_FragColor = vec4( uColor, a * vAlpha * uOpacity );
}`;

/* spec: 表の particles の 1 行 */
export function makeParticleField(spec){
  const n = Math.max(1, Math.min(700, spec.count | 0));
  const seeds = new Float32Array(n * 4);
  // 決まった並びの乱数(撮影の比較で同じ配置になるように)
  let h = 1234567 + n * 31 + (KIND_ID[spec.kind] || 0) * 977;
  const rnd = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h / 0x7fffffff; };
  for(let i = 0; i < n * 4; i++) seeds[i] = rnd();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);   // 位置はシェーダーで決めるので、視錐台で切らない
  const kind = KIND_ID[spec.kind] ?? 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(spec.box[0], spec.box[1], spec.box[0]) },
      uTime: { value: 0 },
      uSize: { value: spec.size },
      uPixel: { value: 1 },
      uKind: { value: kind },
      uColor: { value: new THREE.Color(spec.color) },
      uOpacity: { value: spec.opacity },
      uSoft: { value: kind === 3 ? 0.0 : (kind === 1 || kind === 6 || kind === 9 ? 0.15 : (kind === 8 ? 0.55 : 0.35)) },
    },
    vertexShader: PARTICLE_VS,
    fragmentShader: PARTICLE_FS,
    transparent: true,
    depthWrite: false,
    blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.userData.atmosphereFx = true;
  pts.userData.noWorldSurface = true;
  pts.userData.spec = spec;
  return pts;
}

/* ---------------- 地表の霧 ---------------- */
const MIST_VS = `
varying vec3 vW;
void main(){
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const MIST_FS = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uScale;
uniform vec2 uSpeed;
uniform float uTime;
uniform vec3 uCenter;
uniform float uRadius;
varying vec3 vW;
float h2( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n2( vec2 p ){ vec2 i = floor( p ); vec2 f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h2( i ), h2( i + vec2( 1.0, 0.0 ) ), u.x ), mix( h2( i + vec2( 0.0, 1.0 ) ), h2( i + vec2( 1.0, 1.0 ) ), u.x ), u.y ); }
void main(){
  vec2 p = vW.xz * uScale;
  float a = n2( p + uSpeed * uTime ) * 0.6 + n2( p * 2.7 - uSpeed.yx * uTime * 1.3 + 7.1 ) * 0.4;
  a = smoothstep( 0.32, 0.85, a );
  float d = length( vW.xz - uCenter.xz ) / uRadius;
  float fade = 1.0 - smoothstep( 0.55, 1.0, d );
  float nearP = mix( 0.55, 1.0, smoothstep( 0.04, 0.16, d ) );   // 足元(注視点の近く)は薄く
  float al = a * fade * nearP * uOpacity;
  if ( al < 0.004 ) discard;
  gl_FragColor = vec4( uColor, al );
}`;

export function makeGroundMist(spec, radius){
  const R = radius || 36;
  const geo = new THREE.PlaneGeometry(R * 2, R * 2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(spec.color) },
      uOpacity: { value: spec.opacity },
      uScale: { value: spec.scale },
      uSpeed: { value: new THREE.Vector2(spec.speed[0], spec.speed[1]) },
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uRadius: { value: R },
    },
    vertexShader: MIST_VS,
    fragmentShader: MIST_FS,
    transparent: true,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  m.userData.atmosphereFx = true;
  m.userData.noWorldSurface = true;
  m.userData.spec = spec;
  return m;
}

/* ---------------- 接地の影 ---------------- */
const CONTACT_VS = `
attribute float aAlpha;
varying vec2 vUv;
varying float vA;
void main(){
  vUv = uv;
  vA = aAlpha;
  vec4 p = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
}`;
const CONTACT_FS = `
uniform float uStrength;
varying vec2 vUv;
varying float vA;
void main(){
  float d = length( vUv - 0.5 ) * 2.0;
  float a = 1.0 - smoothstep( 0.15, 1.0, d );
  a = a * a * ( 3.0 - 2.0 * a );
  float al = a * vA * uStrength;
  if ( al < 0.003 ) discard;
  gl_FragColor = vec4( 0.0, 0.0, 0.0, al );
}`;

export const CONTACT_MAX = 48;

export function makeContactShadows(){
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(CONTACT_MAX), 1);
  alpha.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlpha', alpha);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uStrength: { value: 0.5 } },
    vertexShader: CONTACT_VS,
    fragmentShader: CONTACT_FS,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, CONTACT_MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.userData.atmosphereFx = true;
  mesh.userData.noWorldSurface = true;
  return mesh;
}

/* 影を 1 つ書く。i 番目に x, y(床), z、半径 r、濃さ a(0..1) */
const _m4 = new THREE.Matrix4();
export function setContactShadow(mesh, i, x, y, z, r, a){
  if(!(i >= 0 && i < CONTACT_MAX)) return;
  _m4.makeScale(r * 2, 1, r * 2);
  _m4.setPosition(x, y + 0.035, z);
  mesh.setMatrixAt(i, _m4);
  mesh.geometry.attributes.aAlpha.array[i] = a;
}
export function commitContactShadows(mesh, count){
  mesh.count = Math.max(0, Math.min(CONTACT_MAX, count | 0));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.attributes.aAlpha.needsUpdate = true;
}

/* ---------------- 光の筋 ---------------- */
const SHAFT_VS = `
varying vec2 vUv;
varying float vFace;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vec3 n = normalize( mat3( modelMatrix ) * normal );
  vec3 v = normalize( cameraPosition - w.xyz );
  vFace = abs( dot( n, v ) );
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SHAFT_FS = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vFace;
void main(){
  float x = abs( vUv.x - 0.5 ) * 2.0;
  float a = ( 1.0 - smoothstep( 0.2, 1.0, x ) ) * smoothstep( 0.0, 0.35, vUv.y ) * smoothstep( 1.0, 0.75, vUv.y );
  a *= 0.8 + 0.2 * sin( uTime * 0.7 + vUv.y * 6.0 );
  a *= smoothstep( 0.05, 0.45, vFace );
  gl_FragColor = vec4( uColor * a * uOpacity, 1.0 );
}`;

const _shaftMats = new Map();
export function shaftMaterial(color, opacity){
  const k = color + ':' + opacity;
  if(_shaftMats.has(k)) return _shaftMats.get(k);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: SHAFT_VS,
    fragmentShader: SHAFT_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  _shaftMats.set(k, mat);
  return mat;
}
export function shaftMaterials(){ return Array.from(_shaftMats.values()); }

/* 光の筋の形(十字の 2 枚)を 1 つのジオメトリで。shafts: [{x, y, z, w, h, tilt, yaw}] をまとめて 1 メッシュにする */
export function makeLightShafts(shafts, color, opacity){
  const pos = [], uv = [], nor = [], idx = [];
  let base = 0;
  const e = new THREE.Euler(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  shafts.forEach(s => {
    for(let k = 0; k < 2; k++){
      e.set(s.tilt || 0, (s.yaw || 0) + k * Math.PI / 2, 0, 'YXZ');
      m.makeRotationFromEuler(e);
      const hw = s.w / 2;
      const fn = new THREE.Vector3(0, 0, 1).applyMatrix4(m);
      // 面の下端が床(y)、上端が y + h。傾けると上の端が光源の方へずれる
      const corners = [[-hw, 0], [hw, 0], [hw, s.h], [-hw, s.h]];
      corners.forEach(([cx, cy], ci) => {
        v.set(cx, cy, 0).applyMatrix4(m);
        pos.push(s.x + v.x, s.y + v.y, s.z + v.z);
        uv.push(ci === 1 || ci === 2 ? 1 : 0, ci >= 2 ? 1 : 0);
        nor.push(fn.x, fn.y, fn.z);
      });
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      base += 4;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, shaftMaterial(color, opacity));
  mesh.renderOrder = 6;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.atmosphereFx = true;
  mesh.userData.noWorldSurface = true;
  mesh.userData.noOutline = true;
  return mesh;
}
