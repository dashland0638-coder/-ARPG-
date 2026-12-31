/* 水たまりに映るもの(GXR-006-village §16)。床に貼る 1 枚の半透明。点光源・画像は足さない。
   人影は水面の映り込みなので、足が奥(+Z)・頭が手前(−Z)の逆さに寝かせる。岸の上には何も立てない。 */
import * as THREE from 'three';
import { DUSK_FLOOR_Y } from '../core/dusk-village-map.js';
import { MARK_LIFT } from './village-decor.js';

const Y = DUSK_FLOOR_Y + MARK_LIFT + 0.011;   // 飾りの水たまりのすぐ上。光の面・予兆の輪より下
function meshOf(P, C, name){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  const u = { uT: { value: 0 }, uBreak: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uT;\nuniform float uBreak;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.x += sin(position.z * 5.0 + uT * 2.2) * (0.025 + 0.22 * uBreak);');
  };
  mat.customProgramCacheKey = () => 'villagePuddle';
  const m = new THREE.Mesh(g, mat); m.name = name; m.renderOrder = -1.5; m.visible = false;
  m.userData.rcAlways = true; m.userData.noOutline = true; m.userData.uniforms = u;
  return m;
}
const rgba = (hex, a) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, a]; };
function tri(P, C, a, b, c, ca, cb, cc){ P.push(...a, ...b, ...c); C.push(...ca, ...cb, ...cc); }

/* 立ち話をする二人。x = 横、h = 地面からの高さ(床では手前へ伸びる) */
const BODY = [[0, 0.20], [0.42, 0.30], [0.82, 0.23], [1.12, 0.19], [1.36, 0.25], [1.47, 0.10], [1.53, 0.09], [1.62, 0.145], [1.74, 0.15], [1.84, 0.08], [1.87, 0]];
export function makePuddleFolk(p){
  const P = [], C = [], z0 = p.z + p.r * p.squash * 0.62;
  [[-0.62, 0x9fb6cc, 1, 1], [0.60, 0xc2a78e, 0.9, -1]].forEach(([cx, hex, s, face]) => {
    const at = (x, h) => [p.x + cx + x * s, Y, z0 - h * s], col = h => rgba(hex, 0.22 + 0.52 * Math.min(1, h / 1.1));
    for(let i = 1; i < BODY.length; i++){
      const [h0, w0] = BODY[i - 1], [h1, w1] = BODY[i], l = h0 > 1.5 ? face * 0.04 : 0, a = at(-w0 + l, h0), b = at(w0 + l, h0), c = at(w1 + l, h1), d = at(-w1 + l, h1);
      tri(P, C, a, b, c, col(h0), col(h0), col(h1)); tri(P, C, a, c, d, col(h0), col(h1), col(h1));
    }
    /* 相手へ差し出した手 */
    const arm = [[0.15, 1.30], [0.15, 1.14], [0.47, 1.02], [0.47, 1.12]].map(([x, h]) => at(x * face, h)), k = col(1.2);
    tri(P, C, arm[0], arm[1], arm[2], k, k, k); tri(P, C, arm[0], arm[2], arm[3], k, k, k);
  });
  return meshOf(P, C, 'villagePuddleFolk');
}
/* 明けていく空の色。奥が淡い桃色、手前が水色 */
export function makeDawnPuddles(list){
  const P = [], C = [], N = 28, far = new THREE.Color(0xf0b48c), near = new THREE.Color(0x7fa6c4), q = new THREE.Color();
  list.forEach((p, j) => {
    const edge = (i, k) => { const t = i / N * Math.PI * 2, w = 1 + 0.10 * Math.sin(t * 3 + j * 1.7) + 0.06 * Math.sin(t * 5 + j); return [p.x + Math.cos(t) * p.r * w * k, Y, p.z + Math.sin(t) * p.r * p.squash * w * k]; };
    const col = (v, a) => { q.copy(near).lerp(far, Math.max(0, Math.min(1, 0.5 + (v[2] - p.z) / (2 * p.r * p.squash)))); return [q.r, q.g, q.b, a]; };
    for(let i = 0; i < N; i++){
      const o = [p.x, Y, p.z], a = edge(i, 0.86), b = edge(i + 1, 0.86), c = edge(i + 1, 1), d = edge(i, 1);
      tri(P, C, o, b, a, col(o, 0.8), col(b, 0.8), col(a, 0.8)); tri(P, C, a, b, c, col(a, 0.8), col(b, 0.8), col(c, 0)); tri(P, C, a, c, d, col(a, 0.8), col(c, 0), col(d, 0));
    }
  });
  return meshOf(P, C, 'villageDawnPuddles');
}
/* k: 見え方 0〜1、t: 時計、brk: 波紋で崩れる量 0〜1 */
export function setPuddle(m, k, t, brk){
  m.visible = k > 0.004; m.material.opacity = k;
  m.userData.uniforms.uT.value = t; m.userData.uniforms.uBreak.value = brk || 0;
}
