/* 敵の攻撃の床の印の描画(GXR-004-1)。形と時刻は core/foe-marks.js。
   1 つの印 = 四角い板 1 枚・描画 1 回。板は細かく割ってあり、道の坂では地面に沿って曲がる(core/ground-drape.js)。形は板の中で塗り分けるので、範囲が変わっても作り直さない */
import * as THREE from 'three';
import { drapeHeights } from '../core/ground-drape.js';

const VS = `
uniform vec4 uBox;      // 中心 x, 中心 z, 幅の半分, 奥行きの半分(m)
attribute float aH;     // 中心の床からの高さ(m)
varying vec2 vP;
void main(){
  vP = uBox.xy + position.xz * uBox.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( vP.x, aH, vP.y, 1.0 );
}`;
const FS = `
uniform vec3 uColor;
uniform vec4 uShape;    // 届く距離, 内側の空き, 半角(扇) / 幅の半分(直線), 0 扇 1 直線 2 先の丸い直線
uniform float uK, uTime;
varying vec2 vP;
void main(){
  float reach = uShape.x, inner = uShape.y, k = uK, d, go, front;
  if ( uShape.w > 0.5 ) {
    float w = uShape.z, body = reach - ( uShape.w > 1.5 ? w : 0.0 );
    d = min( w - abs( vP.x ), vP.y );
    d = uShape.w > 1.5 ? ( vP.y > body ? w - length( vec2( vP.x, vP.y - body ) ) : d ) : min( d, reach - vP.y );
    go = vP.y; front = reach * k;
  } else {
    float r = length( vP ), a = abs( atan( vP.x, vP.y ) );
    d = reach - r;
    if ( inner > 0.0 ) d = min( d, r - inner );
    if ( uShape.z < 3.1 ) d = min( d, r * sin( clamp( uShape.z - a, -1.57, 1.57 ) ) );
    go = r; front = inner + ( reach - inner ) * k;
  }
  if ( d < 0.0 ) discard;
  float px = fwidth( go ) + 0.001;
  float rimW = min( 0.11, reach * 0.05 ) + px * 0.6;
  float rim = 1.0 - smoothstep( rimW, rimW + px, d );                  // 外の枠 = 当たる範囲
  float lit = 1.0 - smoothstep( front - px, front, go );                // 届いた所
  float edge = lit * smoothstep( front - 0.42, front, go );             // 塗りの先頭
  float hit = smoothstep( 0.82, 1.0, k );                               // 当たる直前: 全体が明るくなる
  float blink = hit * ( 0.5 + 0.5 * sin( uTime * 60.0 ) );
  vec3 dark = uColor * 0.10, hot = mix( uColor, vec3( 1.0, 0.86, 0.62 ), 0.55 );
  vec3 col = mix( dark, uColor, lit );
  float a = mix( 0.34, 0.54 + 0.14 * hit, lit );
  col = mix( col, hot, edge * 0.8 ); a = max( a, edge * 0.85 );
  col = mix( col, mix( uColor * 1.15, hot, blink ), rim ); a = max( a, rim * 0.95 );
  gl_FragColor = vec4( col, a * smoothstep( 0.0, 0.05, k + 0.02 ) );
  #include <colorspace_fragment>
}`;

export const MARK_GRID = 20;
let geo = null;
export function createFoeMark(){
  if(!geo){ geo = new THREE.PlaneGeometry(2, 2, MARK_GRID, MARK_GRID); geo.rotateX(-Math.PI / 2); }
  const own = new THREE.BufferGeometry();   // 点と面は共有、高さだけ印ごと
  own.setAttribute('position', geo.attributes.position); own.setIndex(geo.index);
  own.setAttribute('aH', new THREE.BufferAttribute(new Float32Array((MARK_GRID + 1) ** 2), 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uBox: { value: new THREE.Vector4() }, uShape: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color() }, uK: { value: 0 }, uTime: { value: 0 } },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const mesh = new THREE.Mesh(own, mat);
  mesh.userData.drape = '';
  mesh.frustumCulled = false;      // 板の大きさは頂点の中で決まる
  mesh.renderOrder = 1;            // 床の上、味方の光(3)の下
  mesh.userData.noOutline = mesh.userData.noWorldSurface = true;
  return mesh;
}
/* m: core/foe-marks.js の印。y = 中心の床の高さ、lift = 床からの浮き、ground(x, z) = 地面の高さ(null なら平ら) */
export function placeFoeMark(mesh, m, y, lift, ground, time){
  const U = mesh.material.uniforms, line = m.kind === 'lane';
  if(line) U.uBox.value.set(0, m.reach / 2, m.halfW, m.reach / 2);
  else U.uBox.value.set(0, 0, m.reach, m.reach);
  U.uShape.value.set(m.reach, m.inner || 0, line ? m.halfW : m.half, line ? (m.round ? 2 : 1) : 0);
  U.uColor.value.setHex(m.color); U.uK.value = m.k; U.uTime.value = time;
  mesh.position.set(m.x, y + lift, m.z);
  mesh.rotation.set(0, m.yaw, 0);
  // 高さは、場所・向き・大きさが変わった時だけ測り直す
  const key = ground ? `${m.x.toFixed(2)},${m.z.toFixed(2)},${m.yaw.toFixed(2)},${m.reach.toFixed(2)},${y.toFixed(2)}` : '';
  if(key !== mesh.userData.drape){
    mesh.userData.drape = key;
    const a = mesh.geometry.attributes.aH, b = U.uBox.value;
    if(ground) drapeHeights(ground, m.x, m.z, m.yaw, { cx: b.x, cz: b.y, hw: b.z, hd: b.w }, y, MARK_GRID, a.array);
    else a.array.fill(0);
    a.needsUpdate = true;
  }
  mesh.visible = true;
}
