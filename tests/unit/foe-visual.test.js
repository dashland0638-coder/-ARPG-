// ENEMY-VISUAL-UNIFY-001: 敵の箱の面取り(形を変えない・外向き・閉じている)と、素材の役割の選び方
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { chamferBoxArrays, chamferBoxGeometry, bevelFor, isPlainBox, FOE_BEVEL } from '../../src/render/foe-geometry.js';
import { foeShadeRole, FOE_SHADE_ROLES } from '../../src/render/foe-shading.js';
import { CHARACTER_SHADING } from '../../src/render/character-shading.js';

const SIZES = [[1, 1, 1], [0.3, 0.8, 0.2], [1.6, 0.4, 0.9], [0.05, 0.05, 0.6]];

test('面取りした箱: 大きさ(外接の箱)は元の箱と同じ', () => {
  for (const [w, h, d] of SIZES) {
    const r = bevelFor(w, h, d);
    const { position: P } = chamferBoxArrays(w, h, d, r);
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
    [w, h, d].forEach((s, k) => { assert.ok(Math.abs(mn[k] + s / 2) < 1e-9 && Math.abs(mx[k] - s / 2) < 1e-9, `${w},${h},${d} 軸 ${k}`); });
  }
});

test('面取りした箱: 三角形 44 枚・すべて外向き(巻きと法線が一致)・面積の合計は元の箱より少し小さい(角を削った分)', () => {
  for (const [w, h, d] of SIZES) {
    const r = bevelFor(w, h, d);
    const { position: P, normal: N } = chamferBoxArrays(w, h, d, r);
    assert.equal(P.length / 9, r > 0 ? 44 : 12);
    let area = 0;
    for (let t = 0; t < P.length; t += 9) {
      const v = k => [P[t + k * 3], P[t + k * 3 + 1], P[t + k * 3 + 2]];
      const [p0, p1, p2] = [v(0), v(1), v(2)];
      const e1 = p1.map((x, k) => x - p0[k]), e2 = p2.map((x, k) => x - p0[k]);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      area += Math.hypot(...cr) / 2;
      const nAvg = [0, 1, 2].map(k => N[t + k] + N[t + 3 + k] + N[t + 6 + k]);
      const c = [0, 1, 2].map(k => (p0[k] + p1[k] + p2[k]) / 3);
      assert.ok(cr[0] * nAvg[0] + cr[1] * nAvg[1] + cr[2] * nAvg[2] > 0, `巻きが法線と逆 ${w},${h},${d} tri ${t / 9}`);
      assert.ok(cr[0] * c[0] + cr[1] * c[1] + cr[2] * c[2] > 0, `内向きの面 ${w},${h},${d} tri ${t / 9}`);
    }
    const box = 2 * (w * h + h * d + w * d);
    assert.ok(area < box && area > box * 0.8, `面積 ${area} / ${box}`);
  }
});

test('面取りの幅: 一番短い辺 × frac、上限あり。薄い板は置き換えない', () => {
  assert.equal(bevelFor(1, 1, 1), FOE_BEVEL.max);
  assert.ok(Math.abs(bevelFor(0.2, 1, 1) - 0.2 * FOE_BEVEL.frac) < 1e-12);
  assert.equal(bevelFor(0.01, 1, 1), 0);
  assert.equal(chamferBoxGeometry(0.01, 1, 1), null);
});

test('同じ大きさの箱は 1 つの Geometry を共有し、translate した箱は置き換えの対象にしない', () => {
  assert.equal(chamferBoxGeometry(0.4, 0.5, 0.6), chamferBoxGeometry(0.4, 0.5, 0.6));
  assert.equal(isPlainBox(new THREE.BoxGeometry(0.4, 0.5, 0.6)), true);
  assert.equal(isPlainBox(new THREE.BoxGeometry(0.4, 0.5, 0.6).translate(0, 0.25, 0)), false);
  assert.equal(isPlainBox(new THREE.SphereGeometry(0.3)), false);
});

test('素材の役割: 金属・粗い(石・木・骨)・それ以外(皮・布)。透ける・光る・標準以外は触らない', () => {
  const std = o => Object.assign(new THREE.MeshStandardMaterial(), o);
  assert.equal(foeShadeRole(std({ metalness: 0.7 })), 'metal');
  assert.equal(foeShadeRole(std({ roughness: 0.9 })), 'foeHard');
  assert.equal(foeShadeRole(std({ roughness: 0.55 })), 'foeSoft');
  assert.equal(foeShadeRole(std({ transparent: true, opacity: 0.5 })), null);
  assert.equal(foeShadeRole(std({ emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.2 })), null);
  assert.equal(foeShadeRole(new THREE.MeshBasicMaterial()), null);
  assert.equal(foeShadeRole(new THREE.MeshLambertMaterial()), null);
});

test('敵の役割の値は、キャラクターの表と同じ形で、暗所の下限(lift)と縁の光(sheen)を持つ', () => {
  for (const r of FOE_SHADE_ROLES) {
    const p = CHARACTER_SHADING[r];
    assert.ok(p, r);
    assert.ok(p.lift > 0 && p.lift <= 0.03, `${r} lift`);
    assert.ok(Math.max(...p.sheen) > 0 && Math.max(...p.sheen) <= 0.16, `${r} sheen`);
    assert.ok(p.hueKeep >= 0 && p.hueKeep <= 0.4, `${r} hueKeep`);
  }
});

import { smoothParams, smoothRoundGeometry, FOE_SMOOTH } from '../../src/render/foe-geometry.js';

test('丸い部品: 粗い球・円柱・円錐だけ分割を細かくし、形の引数(半径・高さ・角度)は同じ', () => {
  const s = smoothParams('SphereGeometry', { radius: 0.3, widthSegments: 7, heightSegments: 5, phiStart: 0, phiLength: Math.PI * 2, thetaStart: 0, thetaLength: Math.PI });
  assert.ok(s.widthSegments > 7 && s.widthSegments <= FOE_SMOOTH.sphere.capW && s.heightSegments > 5);
  assert.equal(s.radius, 0.3); assert.equal(s.thetaLength, Math.PI);
  assert.equal(smoothParams('SphereGeometry', { radius: 0.03, widthSegments: 7, heightSegments: 5 }), null, '小さな粒(目)は今のまま');
  assert.equal(smoothParams('SphereGeometry', { radius: 0.3, widthSegments: 16, heightSegments: 12 }), null, '細かい物は今のまま');
  assert.equal(smoothParams('ConeGeometry', { radius: 0.2, height: 0.5, radialSegments: 4 }), null, '四角錐(角張った意図)は今のまま');
  assert.equal(smoothParams('ConeGeometry', { radius: 0.2, height: 0.5, radialSegments: 7 }).radialSegments, FOE_SMOOTH.cone.to);
  const c = smoothParams('CylinderGeometry', { radiusTop: 0.05, radiusBottom: 0.062, height: 0.22, radialSegments: 6, heightSegments: 1, openEnded: false });
  assert.equal(c.radialSegments, FOE_SMOOTH.cylinder.to); assert.equal(c.height, 0.22);
  assert.equal(smoothParams('BoxGeometry', { width: 1 }), null);
});

test('丸い部品: 同じ引数は 1 つを共有し、translate / rotate された物は置き換えない。外接の箱は元とほぼ同じ', () => {
  const a = new THREE.SphereGeometry(0.36, 12, 10);
  assert.equal(smoothRoundGeometry(a), null, '分割 12 は対象外');
  const b1 = new THREE.CylinderGeometry(0.05, 0.062, 0.22, 6), b2 = new THREE.CylinderGeometry(0.05, 0.062, 0.22, 6);
  const g = smoothRoundGeometry(b1);
  assert.ok(g && g === smoothRoundGeometry(b2));
  assert.equal(smoothRoundGeometry(new THREE.CylinderGeometry(0.05, 0.062, 0.22, 6).translate(0, 0.1, 0)), null);
  assert.equal(smoothRoundGeometry(new THREE.ConeGeometry(0.115, 0.24, 7).rotateX(Math.PI / 2)), null);
  const s = new THREE.SphereGeometry(0.21, 10, 8), gs = smoothRoundGeometry(s);
  s.computeBoundingBox();
  for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(gs.boundingBox.max[k] - s.boundingBox.max[k]) < 0.02, k);
});

test('面取りした箱の UV: 6 つの面それぞれで u・v とも 0..1 に広がる(ボスのテクスチャ・凹凸の地図が伸びない)', () => {
  for (const [w, h, d] of [[2.9, 3.0, 1.9], ...SIZES]) {
    const r = bevelFor(w, h, d);
    const { normal: N, uv: UV } = chamferBoxArrays(w, h, d, r);
    assert.equal(UV.length / 2, N.length / 3);
    const faces = {};
    for (let i = 0; i < N.length / 3; i++) {
      const n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
      const key = n.map(x => Math.round(x)).join(',');
      const f = faces[key] || (faces[key] = { u: [1e9, -1e9], v: [1e9, -1e9] });
      const u = UV[i * 2], v = UV[i * 2 + 1];
      assert.ok(u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9, `${w},${h},${d} uv ${u},${v}`);
      f.u = [Math.min(f.u[0], u), Math.max(f.u[1], u)]; f.v = [Math.min(f.v[0], v), Math.max(f.v[1], v)];
    }
    assert.equal(Object.keys(faces).length, 6);
    for (const [k, f] of Object.entries(faces)) {
      assert.ok(f.u[0] < 1e-9 && f.u[1] > 1 - 1e-9 && f.v[0] < 1e-9 && f.v[1] > 1 - 1e-9, `${w},${h},${d} 面 ${k} u ${f.u} v ${f.v}`);
    }
  }
});

test('丸い部品: 外接の箱が同じでも 180° 返した物(偶数の分割の円錐・先細りの円柱)は置き換えない', () => {
  assert.equal(smoothRoundGeometry(new THREE.ConeGeometry(0.06, 0.3, 6).rotateX(Math.PI)), null);
  assert.equal(smoothRoundGeometry(new THREE.CylinderGeometry(0.05, 0.1, 0.3, 8).rotateZ(Math.PI)), null);
  assert.ok(smoothRoundGeometry(new THREE.ConeGeometry(0.06, 0.3, 6)));
});

import { applyFoeVisual } from '../../src/render/foe-shading.js';

test('applyFoeVisual: 本体の箱は面取りへ。輪郭線の殻は稜で割れる 6 面だけ(輪郭の見え方を変えない)・透視の殻は本体と同じ', () => {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.4, 0.5, 0.6);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 }));
  const ol = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); ol.userData.isOutline = true;
  const xr = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); xr.userData.isXray = true;
  body.add(ol, xr); g.add(body);
  const out = applyFoeVisual(g, (x, y, z) => new THREE.Vector3(x, y, z));
  assert.equal(out.boxes, 1);
  assert.ok(body.geometry.userData.foeChamfer);
  assert.ok(ol.geometry.userData.foeChamferShell, '輪郭線は細い面を抜いた殻');
  assert.equal(ol.geometry.attributes.position.count, 36, '6 面 = 12 枚(稜で割れる元の箱と同じ)');
  assert.equal(xr.geometry, body.geometry, '透視の殻は本体と同じ形');
  assert.equal(applyFoeVisual(g), null, '2 回目は何もしない');
});

import { chamferShellGeometry } from '../../src/render/foe-geometry.js';
test('輪郭線の殻: 6 つの面は本体の面と同じ(内側に縮めた面)で、外接の箱の内側に収まる', () => {
  const g = chamferShellGeometry(0.4, 0.5, 0.6), b = chamferBoxGeometry(0.4, 0.5, 0.6);
  const P = g.attributes.position.array, Q = b.attributes.position.array;
  for (let i = 0; i < P.length; i++) assert.equal(P[i], Q[i]);
  assert.equal(chamferShellGeometry(0.01, 1, 1), null);
});

test('面取りした箱の UV: 面取りの幅 0 なら BoxGeometry と同じ(頂点・法線・UV の組が全部一致)', () => {
  const { position: P, normal: N, uv: U } = chamferBoxArrays(0.4, 0.5, 0.6, 0);
  const b = new THREE.BoxGeometry(0.4, 0.5, 0.6).toNonIndexed();
  const bp = b.attributes.position, bn = b.attributes.normal, bu = b.attributes.uv;
  const key = (x, y, z, nx, ny, nz) => [x, y, z, nx, ny, nz].map(v => v.toFixed(4)).join(',');
  const ref = new Map();
  for (let j = 0; j < bp.count; j++) ref.set(key(bp.getX(j), bp.getY(j), bp.getZ(j), bn.getX(j), bn.getY(j), bn.getZ(j)), [bu.getX(j), bu.getY(j)]);
  for (let i = 0; i < P.length / 3; i++) {
    const r = ref.get(key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]));
    assert.ok(r, `頂点 ${i}`);
    assert.ok(Math.abs(r[0] - U[i * 2]) < 1e-6 && Math.abs(r[1] - U[i * 2 + 1]) < 1e-6, `頂点 ${i} uv ${U[i * 2]},${U[i * 2 + 1]} / ${r}`);
  }
});
