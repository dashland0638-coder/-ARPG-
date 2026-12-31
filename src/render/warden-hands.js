/* 止刻の残響が振り下ろす長い針(DEC-106)。形と材質は 1 組、最大 2 本を使い回す。当たりは持たない */
import * as THREE from 'three';

const UP = 0.95;   // 振りかぶった時の傾き(rad)
export function makeWardenHands(reach){
  const s = new THREE.Shape();
  [[-0.2, 0], [-0.34, reach * 0.5], [-0.72, reach * 0.74], [-0.2, reach * 0.84], [0, reach], [0.2, reach * 0.84], [0.72, reach * 0.74], [0.34, reach * 0.5], [0.2, 0]]
    .forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  const hole = new THREE.Path();
  [[0, reach * 0.56], [0.34, reach * 0.73], [0, reach * 0.79], [-0.34, reach * 0.73]].forEach(([x, y], i) => i ? hole.lineTo(x, y) : hole.moveTo(x, y));
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }).rotateX(Math.PI / 2);   // 先が +Z、厚みが下
  const mat = new THREE.MeshStandardMaterial({ color: 0x9c7a34, roughness: 0.35, metalness: 0.75, emissive: 0xffc060, emissiveIntensity: 0.35 });
  const root = new THREE.Group();
  const hands = [0, 1].map(() => { const m = new THREE.Mesh(geo, mat); m.rotation.order = 'YXZ'; m.visible = false; m.castShadow = true; root.add(m); return m; });
  return { root, hands, mat };
}
/* n 本を yaw(2 本目は反対側)へ。k = 0 振りかぶり → 1 床。held = 時が止まっている */
export function poseWardenHands(H, n, at, y, yaw, k, held){
  H.hands.forEach((m, i) => {
    m.visible = i < n;
    if(!m.visible) return;
    m.position.set(at.x, y + 0.2, at.z);
    m.rotation.set(-UP * (1 - k * k * k), yaw + i * Math.PI, 0);
    m.scale.setScalar(Math.min(1, 0.35 + k * 1.6));
  });
  H.mat.emissive.setHex(held ? 0xb8a0ff : 0xffc060);
  H.mat.emissiveIntensity = held ? 1.1 : 0.25 + 0.6 * k;
}
