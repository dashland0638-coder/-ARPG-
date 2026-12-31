/* GXR-005-2: 宵待ちの村の飾りを描く(置き場所と意味は core/village-decor.js)。

   以前は柵・草・木・屋根が 1 つずつ別の部品で、柵は黒い箱、草は葉 1 枚ごとに 1 回の描画だった。
   ここでは部屋ごとに 1 つへまとめ、柵を「杭と手すり」にして向こうの水が見えるようにする。
     solid  頂点の色で塗り分ける 1 つの Material(点光源を受ける)
     mark   床の印(踏み跡・轍・縁の暗がり・水たまり・市の跡)。光の計算をしない半透明。床 + MARK_LIFT に置き、
            光の面(+0.03)と怪異の予兆の輪(+0.06)より下・先に描く
   点光源・画像は足さない。当たり判定にも触れない。 */
import * as THREE from 'three';
import { Pile, rgb } from './manor-decor.js';
import { gableGeometry, tuftGeometry } from './road-land.js';
import { DUSK_FLOOR_Y, DUSK_ROOMS } from '../core/dusk-village-map.js';
import { PLAZA_PUDDLE } from '../core/village-puddle.js';
import { visibleRails, facesWater, buildingWindows, dreadAt, MARKET_TRACES, FOOT_PATHS, CART_TRACK, puddles, NET_RACKS, netPlace } from '../core/village-decor.js';

export const MARK_LIFT = 0.014;
const Y = DUSK_FLOOR_Y;
const WOOD = 0x6b5640, DARK = 0x43362a, PALE = 0x8a765a, STONE = 0x76726c, ROPE = 0x8c7a58, CLOTH = 0x8f8674;

/* 影の側でも形と板の色が読める下限(頂点の色のわずかな照り返し)。灯りは足さない */
function lift(m, k){
  m.userData.noWorldSurface = true;
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * ' + k.toFixed(3) + ';'); };
  m.customProgramCacheKey = () => 'villageLift' + k;
  return m;
}
let mats = null;
export function villageDecorMaterials(){
  if(mats) return mats;
  mats = {
    solid: lift(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), 0.11),
    mark: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    roof: new THREE.MeshLambertMaterial({ color: 0x5a4c46, vertexColors: true, emissive: 0x0b090d }),
    reed: new THREE.MeshLambertMaterial({ color: 0x8f9468, vertexColors: true, side: THREE.DoubleSide }),
    tuft: lift(new THREE.MeshLambertMaterial({ color: new THREE.Color(2.3, 1.7, 1.5), vertexColors: true, side: THREE.DoubleSide }), 0.35),   // 夕暮れの枯れかけた下草
  };
  return mats;
}
let shapes = null;
export function villageShapes(){ return shapes || (shapes = { reed: tuftGeometry('reed') }); }
export function villageRoofGeometry(){ return gableGeometry(); }
/* 切妻の置き方: 棟は東西。南から見下ろすカメラに瓦の面が向き、北の軒が低いので、家の裏にいる人が隠れにくい */
export function roofPlace(b){
  const over = 0.8;
  return { x: b.x, y: b.h - 0.02, z: b.z, ry: Math.PI / 2, sx: b.d + over, sy: b.h * 0.30, sz: b.w + over };
}

/* 6 面の箱(岸の柵のように、どちらからも見える物)。底は描かない */
function box(S, x, y, z, sx, sy, sz, col, ry){
  const c = Math.cos(ry || 0), s = Math.sin(ry || 0), a = sx / 2, b = sy / 2, d = sz / 2;
  const q = (i, j, k) => [x + i * a * c + k * d * s, y + j * b, z - i * a * s + k * d * c], sh = k => col.map(v => v * k);
  S.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), sh(1.15));
  S.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), sh(0.9)); S.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), sh(0.9));
  S.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), sh(0.78)); S.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), sh(0.78));
}
/* 2 点を結ぶ細い棒(4 面) */
function stick(S, A, B, r, col){
  const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(), u = new THREE.Vector3(0, 1, 0);
  if(Math.abs(d.y) > 0.95) u.set(1, 0, 0);
  const s = u.clone().cross(d).normalize().multiplyScalar(r), t = d.clone().cross(s).normalize().multiplyScalar(r);
  const at = (P, i) => { const a = i * Math.PI / 2, c = Math.cos(a), q = Math.sin(a); return [P[0] + s.x * c + t.x * q, P[1] + s.y * c + t.y * q, P[2] + s.z * c + t.z * q]; };
  for(let i = 0; i < 4; i++) S.quad(at(A, i), at(A, i + 1), at(B, i + 1), at(B, i), col.map(v => v * (0.8 + 0.1 * i)));
}

/* ---- 岸の柵。以前の箱と同じ線・同じ高さ(0.9)。杭と手すりの間から水が見える ---- */
function rail(S, seg, rnd){
  const P = (t, n, y) => seg.vertical ? [seg.at + n, y, t] : [t, y, seg.at + n], L = seg.b - seg.a, stone = seg.room === 'plaza' || seg.room === 'gate', wild = seg.room === 'forest';
  const put = (t, y, len, h, w, col) => { const p = P(t, 0, y); box(S, p[0], p[1], p[2], seg.vertical ? w : len, h, seg.vertical ? len : w, col); };
  const n = Math.max(1, Math.round(L / 2.3)), mid = (seg.a + seg.b) / 2;
  /* 足元の縁。床の板の切り口と、水に落ちる側面を隠す */
  if(stone) for(let t = seg.a, i = 0; t < seg.b - 0.02; i++){ const w = Math.min(seg.b - t, 1.1 + rnd() * 0.6); put(t + w / 2, 0.0, w - 0.03, 0.62 + rnd() * 0.06, 0.6, rgb(STONE, 0.8 + rnd() * 0.3)); t += w; }
  else put(mid, -0.06, L, wild ? 0.34 : 0.46, 0.5, rgb(wild ? DARK : WOOD, 0.75));
  const tops = [];
  for(let i = 0; i <= n; i++){
    const t = seg.a + 0.12 + (L - 0.24) * i / n, h = (wild ? 0.72 : 0.92) + rnd() * 0.08, lean = (rnd() - 0.5) * (wild ? 0.12 : 0.05), p = P(t, 0, 0), top = P(t + lean, lean, h);
    stick(S, [p[0], -0.5, p[2]], top, wild ? 0.07 : 0.09, rgb(DARK, 1 + rnd() * 0.3)); tops.push(P(t + lean, lean, h - 0.12));
  }
  for(let i = 0; i < n; i++){
    if(stone){ const A = tops[i], B = tops[i + 1], M = [(A[0] + B[0]) / 2, Math.min(A[1], B[1]) - 0.17, (A[2] + B[2]) / 2]; stick(S, A, M, 0.03, rgb(ROPE)); stick(S, M, B, 0.03, rgb(ROPE)); }
    else if(!wild || rnd() > 0.3) stick(S, tops[i], tops[i + 1], 0.045, rgb(PALE, 0.75 + rnd() * 0.3));
  }
}

/* ---- 建物の壁の飾り。窓の灯り(硝子)は lit に返し、村の灯具と同じ部品で描く ---- */
function building(S, G, b, rnd, lit){
  const t = b.door ? 0.15 : 0, X = b.w / 2 + t, Z = b.d / 2 + t, beam = rgb(WOOD, 0.85);
  for(const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(S, b.x + sx * X, b.h / 2, b.z + sz * Z, 0.26, b.h, 0.26, beam);
  for(const [side, nx, nz] of [['S', 0, -1], ['N', 0, 1], ['W', -1, 0], ['E', 1, 0]]){
    const W = nz ? b.w : b.d, f = { x: b.x + nx * X, z: b.z + nz * Z, nx, nz }; if(nz){ f.x = b.x; } else f.z = b.z;
    S.frame(f);
    S.box(0, b.h - 0.16, 0.05, W, 0.2, 0.14, beam);
    for(const [p, q] of b.door === side ? [[-W / 2, -1.1], [1.1, W / 2]] : [[-W / 2, W / 2]]) S.box((p + q) / 2, 0.24, 0.06, q - p, 0.42, 0.16, rgb(STONE, 0.62));
    if(b.door === side){ [-1.14, 1.14].forEach(u => S.box(u, 1.15, 0.06, 0.16, 2.3, 0.2, beam)); S.box(0, 2.36, 0.06, 2.5, 0.18, 0.2, beam); }
    /* 壁ぎわの暗がり */
    G.frame(f); const D = [0.02, 0.015, 0.04, 0.5], N = [0.02, 0.015, 0.04, 0], y = Y + MARK_LIFT;
    for(const [p, q] of b.door === side ? [[-W / 2, -1.1], [1.1, W / 2]] : [[-W / 2, W / 2]]) G.quad([p, y, 0], [p, y, 1.15], [q, y, 1.15], [q, y, 0], [D, N, N, D]);
    /* 伏せた桶。水を汲みに行く人がいない */
    if(rnd() < 0.55 && b.door !== side){ const u = (rnd() - 0.5) * (W - 1.4), k = 0.8 + rnd() * 0.3; [0, 0.42].slice(0, rnd() < 0.5 ? 2 : 1).forEach(o => { S.box(u + o, Y + 0.17, 0.24, 0.34, 0.34, 0.32, rgb(PALE, k)); S.box(u + o, Y + 0.3, 0.25, 0.37, 0.04, 0.35, rgb(DARK, 0.8)); }); }
  }
  G.frame(null);
  for(const w of buildingWindows(b)){
    S.frame(w); const H = 1.05, W = 0.95, y = w.y, k = 0.85 + rnd() * 0.3;
    S.box(0, y, 0.02, W + 0.2, H + 0.2, 0.08, beam); S.box(0, y - H / 2 - 0.12, 0.09, W + 0.36, 0.08, 0.2, beam);
    if(w.state === 'open'){
      const on = rnd() < 0.62; S.box(0, y, 0.045, W, H, 0.06, rgb(on ? 0x8a5a2c : 0x2c3350));
      if(on) lit.push({ x: w.x + w.nx * 0.085, y, z: w.z + w.nz * 0.085, ry: Math.atan2(w.nx, w.nz), w: W - 0.06, h: H - 0.06 });
      S.box(0, y, 0.085, 0.05, H, 0.05, beam); S.box(0, y + 0.08, 0.085, W, 0.05, 0.05, beam);
      [-1, 1].forEach(s => S.box(s * (W / 2 + 0.3), y, 0.07, 0.46, H + 0.06, 0.06, rgb(0x5b6a5e, k)));
    } else {
      [-1, 1].forEach(s => { S.box(s * W / 4, y, 0.07, W / 2 - 0.02, H, 0.06, rgb(0x4c584e, k)); [-0.3, 0, 0.3].forEach(q => S.box(s * W / 4, y + q, 0.09, W / 2 - 0.1, 0.05, 0.06, rgb(0x3a443c, k))); });
      if(w.state === 'boarded') [[0.27, 0.10], [-0.06, -0.14], [-0.36, 0.05]].forEach(([q, a]) => S.box((rnd() - 0.5) * 0.1, y + q, 0.13, W + 0.42 + rnd() * 0.2, 0.17, 0.05, rgb(PALE, 0.85 + rnd() * 0.35), a + (rnd() - 0.5) * 0.1));
    }
  }
  S.frame(null);
}

/* ---- 床の印 ---- */
const A = (hex, k, a) => [...rgb(hex, k), a];
function ribbon(G, pts, w, col, a, y, taper){
  const V = pts.map(p => new THREE.Vector3(p[0], 0, p[1])), cv = new THREE.CatmullRomCurve3(V, false, 'centripetal'), n = Math.ceil(cv.getLength() / 1.1);
  const P = cv.getSpacedPoints(n), row = i => { const p = P[i], q = P[Math.min(n, i + 1)], o = P[Math.max(0, i - 1)], dx = q.x - o.x, dz = q.z - o.z, L = Math.hypot(dx, dz) || 1; return [p.x, p.z, -dz / L, dx / L]; };
  const cols = taper ? [-1, -0.45, 0.45, 1] : [-1, 1], aOf = j => taper && (j === 0 || j === cols.length - 1) ? 0 : a;
  for(let i = 0; i < n; i++){
    const r0 = row(i), r1 = row(i + 1), at = (r, c) => [r[0] + r[2] * c * w / 2, y, r[1] + r[3] * c * w / 2], e0 = Math.min(1, i / 3, (n - i) / 3), e1 = Math.min(1, (i + 1) / 3, (n - i - 1) / 3);
    for(let j = 0; j < cols.length - 1; j++) G.quad(at(r0, cols[j]), at(r0, cols[j + 1]), at(r1, cols[j + 1]), at(r1, cols[j]), [A(col, 1, aOf(j) * e0), A(col, 1, aOf(j + 1) * e0), A(col, 1, aOf(j + 1) * e1), A(col, 1, aOf(j) * e1)]);
  }
}
function blob(G, x, z, r, squash, a, hex, alpha, y, rnd){
  const N = 12, c = Math.cos(a), s = Math.sin(a), R = Array.from({ length: N }, () => 0.78 + rnd() * 0.36), at = (i, q) => { const t = i / N * Math.PI * 2, u = Math.cos(t) * r * R[i % N] * q, v = Math.sin(t) * r * squash * R[i % N] * q; return [x + u * c - v * s, y, z + u * s + v * c]; };
  const C = A(hex, 1, alpha), E = A(hex, 1, 0);
  for(let i = 0; i < N; i++){ G.quad([x, y, z], [x, y, z], at(i + 1, 0.8), at(i, 0.8), C); G.quad(at(i, 0.8), at(i + 1, 0.8), at(i + 1, 1), at(i, 1), [C, C, E, E]); }
}
/* 床の肌: 板張りは長い継ぎ目と色の違う板、石畳は色の違う敷石。広い無地に見えないだけの薄さ(予兆の輪より必ず弱い) */
function floorGrain(G, r, rnd){
  const y = Y + 0.006, W = r.x1 - r.x0, L = r.z1 - r.z0, stone = r.id === 'plaza' || r.id === 'gate', calm = r.id === 'bossArea' ? 0.6 : 1;
  const q = (x, z, w, d, hex, a) => { const x0 = Math.max(r.x0, x), z0 = Math.max(r.z0, z), x1 = Math.min(r.x1, x + w), z1 = Math.min(r.z1, z + d); if(x1 > x0 && z1 > z0) G.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], A(hex, 1, a * calm)); };
  if(stone){ for(let i = 0, n = W * L * 0.11; i < n; i++){ const s = 0.9 + rnd() * 0.9; q(r.x0 + Math.floor(rnd() * W / 1.3) * 1.3, r.z0 + Math.floor(rnd() * L / 1.1) * 1.1, 1.24 * (s > 1.5 ? 2 : 1), 1.04, ...(rnd() < 0.72 ? [0x0a0810, 0.06 + rnd() * 0.08] : [0xb0a498, 0.045])); } return; }
  for(let z = r.z0 + 0.6; z < r.z1; z += 1.2) for(let x = r.x0 - rnd() * 4; x < r.x1;){
    const w = 3 + rnd() * 4; q(x, z - 0.02, w - 0.06, 0.045, 0x05040a, 0.42); q(x + w - 0.05, z, 0.045, 1.2, 0x05040a, 0.42);
    const k = rnd(); if(k < 0.4) q(x, z, w - 0.05, 1.18, k < 0.28 ? 0x07060c : 0xa89a8a, k < 0.28 ? 0.10 + rnd() * 0.14 : 0.05);
    x += w;
  }
}
function marketTrace(S, G, m, rnd){
  const c = Math.cos(m.ry), s = Math.sin(m.ry), at = (u, v) => [m.x + u * c + v * s, m.z - u * s + v * c], y = Y + MARK_LIFT + 0.004, a = m.w / 2, b = m.d / 2;
  const q = (u0, v0, u1, v1, col) => { const P = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]].map(p => { const w = at(...p); return [w[0], y, w[1]]; }); G.quad(P[0], P[1], P[2], P[3], col); };
  q(-a, -b, a, b, A(0xb8a890, 1, 0.13));                                                     // 屋台の下だけ日に焼けていない
  [[-a, -b, a, -b + 0.1], [-a, b - 0.1, a, b], [-a, -b, -a + 0.1, b], [a - 0.1, -b, a, b]].forEach(e => q(...e, A(0x0c0a10, 1, 0.42)));
  [[-a, -b], [a, -b], [a, b], [-a, b]].forEach(p => { const w = at(...p); blob(G, w[0], w[1], 0.24, 1, 0, 0x060508, 0.75, y + 0.002, rnd); });   // 柱の穴
  if(!m.awning) return;
  /* 畳まずに置いていった天幕。床に落ちて、くたびれた縞 */
  const nU = 10, nV = 5, hy = (i, j) => Y + 0.03 + 0.12 * Math.abs(Math.sin(i * 1.7 + j * 0.9)) * (i % nU ? 1 : 0.2) * (j % nV ? 1 : 0.2);
  for(let i = 0; i < nU; i++) for(let j = 0; j < nV; j++){
    const P = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([u, v]) => { const w = at((u / nU - 0.5) * m.w * 0.86 + Math.sin(v * 1.3) * 0.12, (v / nV - 0.5) * m.d * 0.8 + Math.sin(u * 0.9) * 0.14); return [w[0], hy(u, v), w[1]]; });
    S.quad(P[0], P[1], P[2], P[3], rgb(i % 2 ? CLOTH : 0x7a4238, 0.85 + 0.2 * rnd()));
  }
}
function net(S, n, rnd){
  const p = netPlace(n), W = 3.4, top = 2.05, at = (u, y, o = 0) => p.vertical ? [p.x + o, y, p.z + u] : [p.x + u, y, p.z + o];
  [-1, 1].forEach(s => stick(S, at(s * W / 2, -0.6), at(s * W / 2 + s * 0.06, top + 0.12), 0.07, rgb(DARK, 1.2)));
  stick(S, at(-W / 2 - 0.2, top), at(W / 2 + 0.2, top), 0.05, rgb(PALE, 0.8));
  const N = 12, M = 7, sag = Array.from({ length: N + 1 }, (_, i) => 1.35 + 0.22 * Math.sin(i * 0.9 + n.t) + rnd() * 0.1), g = (i, j) => at(-W / 2 + 0.1 + (W - 0.2) * i / N, top - sag[i] * j / M, 0.05 * Math.sin(i * 1.3 + j * 0.6));
  const line = (P, Q, r) => { const c = rgb(ROPE, 0.85 + rnd() * 0.3), a = [P[0], P[1] - r * 1.4, P[2]], b = [Q[0], Q[1] - r * 1.4, Q[2]], d = [Q[0], Q[1] + r * 1.4, Q[2]], e = [P[0], P[1] + r * 1.4, P[2]]; S.quad(a, b, d, e, c); S.quad(e, d, b, a, c); };   // 細い糸は表と裏の 2 枚
  for(let i = 0; i <= N; i++) for(let j = 0; j < M; j++){ if(rnd() < 0.1) continue; if(i < N){ line(g(i, j), g(i + 1, j + 1), 0.011); line(g(i + 1, j), g(i, j + 1), 0.011); } }
  for(let i = 1; i < N; i += 3){ const q = g(i, M); box(S, q[0], q[1], q[2], 0.13, 0.13, 0.13, rgb(0x9a6a3c)); }   // 浮き
}

/* 村の飾りを作る。buildings: [{x, z, w, d, h, door?, shell?}](shell = 入れる建物の番号。外形と一緒に消す)
   返り値: { meshes: [Mesh], lit: [窓の硝子] } */
export function makeVillageDecor(buildings, rnd){
  const M = villageDecorMaterials(), meshes = [], lit = [], piles = new Map();
  const pileOf = id => { if(!piles.has(id)) piles.set(id, { S: new Pile(false), G: new Pile(true) }); return piles.get(id); };
  const roomOf = (x, z) => { let best = null, bd = Infinity; for(const r of DUSK_ROOMS){ const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)); if(d < bd){ bd = d; best = r; } } return best.id; };
  for(const s of visibleRails()){
    const { S, G } = pileOf(s.room); rail(S, s, rnd);
    const inn = s.side === 'N' || s.side === 'E' ? -1 : 1, y = Y + MARK_LIFT, D = A(0x05060c, 1, 0.42), E = A(0x05060c, 1, 0), P = (t, n) => s.vertical ? [s.at + n * inn, y, t] : [t, y, s.at + n * inn];
    const q = [P(s.a, 0.25), P(s.a, 1.7), P(s.b, 1.7), P(s.b, 0.25)], up = s.vertical === (inn > 0) ? [0, 3, 2, 1] : [0, 1, 2, 3], C = [D, E, E, D];
    G.quad(...up.map(i => q[i]), up.map(i => C[i]));
  }
  DUSK_ROOMS.forEach(r => { if(r.id !== 'forest') floorGrain(pileOf(r.id).G, r, rnd); });
  FOOT_PATHS.forEach(p => { const G = pileOf('paths').G; ribbon(G, p.pts, p.w, 0xa08c78, 0.055, Y + MARK_LIFT + 0.002, true); });
  [-0.62, 0.62].forEach(o => {
    const pts = CART_TRACK.map((p, i, L) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dx, dz) || 1; return [p[0] - dz / q * o, p[1] + dx / q * o]; });
    ribbon(pileOf('paths').G, pts, 0.15, 0x08060a, 0.24, Y + MARK_LIFT + 0.006, false);
  });
  MARKET_TRACES.forEach(m => { const { S, G } = pileOf('plaza'); marketTrace(S, G, m, rnd); });
  puddles(rnd).forEach(p => { const G = pileOf(roomOf(p.x, p.z)).G; blob(G, p.x, p.z, p.r * 1.25, p.squash, p.a, 0x04060c, 0.45, Y + MARK_LIFT + 0.003, rnd); blob(G, p.x, p.z, p.r, p.squash, p.a, 0x33405f, 0.55, Y + MARK_LIFT + 0.006, rnd); blob(G, p.x + p.r * 0.2, p.z - p.r * 0.12, p.r * 0.5, p.squash * 0.45, 0.1, 0x8c6a80, 0.3, Y + MARK_LIFT + 0.008, rnd); });
  { const p = PLAZA_PUDDLE, G = pileOf('plaza').G, r = (() => { let i = 0; return () => 0.5 + 0.34 * Math.sin(++i * 1.9); })(); blob(G, p.x, p.z, p.r * 1.14, p.squash, 0, 0x04060c, 0.5, Y + MARK_LIFT + 0.007, r); blob(G, p.x, p.z, p.r, p.squash, 0, 0x26324c, 0.8, Y + MARK_LIFT + 0.009, r); }   // 昔の村人が映る水たまり(GXR-006-village)
  NET_RACKS.forEach(n => net(pileOf(n.room).S, n, rnd));
  buildings.forEach(b => {
    if(b.shell === undefined){ const { S, G } = pileOf(roomOf(b.x, b.z)); building(S, G, b, rnd, lit); return; }
    const S = new Pile(false); building(S, pileOf(roomOf(b.x, b.z)).G, b, rnd, lit);
    const m = S.mesh(M.solid, 'villageShell:' + b.shell); m.userData.duskShell = b.shell; meshes.push(m);
  });
  piles.forEach((p, id) => { const s = p.S.mesh(M.solid, 'villageDecor:' + id), g = p.G.mesh(M.mark, 'villageMark:' + id); if(s) meshes.push(s); if(g){ g.renderOrder = -2; meshes.push(g); } });
  meshes.forEach(m => { m.userData.rcAlways = m.userData.duskShell === undefined; });
  return { meshes, lit };
}
