/* GXR-005-4: 時計塔の飾りを描く(置き場所と意味は core/tower-decor.js)。
   階ごとに 1 つへまとめ、階と一緒に出し入れする(03 の towerTierObjs)。
     solid  頂点の色で塗り分ける 1 つの Material(影の側でも形が読める下限つき。船の飾りと共用)
     mark   床の肌・汚れ。光の計算をしない半透明。敵の床の印より下・先に描く
     hands  工房の時計の針、鐘楼の布だけが動く(どちらも 1 つの InstancedMesh)
   点光源・画像は足さない。当たり判定にも触れない。 */
import * as THREE from 'three';
import { Pile, rgb } from './manor-decor.js';
import { shipDecorMaterials } from './ship-decor.js';
import { wallFaces, wallOrnaments, clockAngles, PILLARS, flagSway, cutRug, ORN_W } from '../core/tower-decor.js';

const Y = 0.08, MARK = Y + 0.012, TAU = Math.PI * 2;
const BRASS = 0xb8903e, IRON = 0x565a62, OAK = 0x6e4d32, DARK = 0x33281f, PALE = 0xa89a80, FACE = 0xe8dcc0, INK = 0x2a2420;
const A = (hex, k, a) => [...rgb(hex, k), a];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function flat(G, x0, z0, x1, z1, y, c){ if(x1 - x0 > 0.01 && z1 - z0 > 0.01) G.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c); }
function disc(G, x, z, r, y, hex, a){
  const N = 12, at = i => { const t = i / N * TAU; return [x + Math.cos(t) * r, y, z - Math.sin(t) * r]; }, C = A(hex, 1, a), E = A(hex, 1, 0);
  for(let i = 0; i < N; i++) G.quad([x, y, z], [x, y, z], at(i), at(i + 1), [C, C, E, E]);
}
/* 輪。床の範囲からはみ出す所は描かない */
function ring(G, x, z, r, w, y, c, keep){
  const N = 72; for(let i = 0; i < N; i++){ const p = (k, q) => { const t = k / N * TAU; return [x + Math.cos(t) * q, y, z - Math.sin(t) * q]; }, m = p(i + 0.5, r); if(keep(m[0], m[2])) G.quad(p(i, r - w), p(i, r), p(i + 1, r), p(i + 1, r - w), c); }
}
/* 壁の面に平行な円盤と歯車(u, v = 面の上の中心) */
function plate(S, u, v, n, r, col, N = 16){ for(let i = 0; i < N; i++){ const a = i / N * TAU, b = (i + 1) / N * TAU; S.quad([u, v, n], [u + Math.cos(a) * r, v + Math.sin(a) * r, n], [u + Math.cos(b) * r, v + Math.sin(b) * r, n], [u, v, n], col); } }
function hoop(S, u, v, n, r0, r1, col, N = 16){ for(let i = 0; i < N; i++){ const a = i / N * TAU, b = (i + 1) / N * TAU, p = (t, r) => [u + Math.cos(t) * r, v + Math.sin(t) * r, n]; S.quad(p(a, r0), p(a, r1), p(b, r1), p(b, r0), col); } }
function gear(S, u, v, n, r, teeth, hex, k, tilt = 0){
  hoop(S, u, v, n, r * 0.66, r * 0.9, rgb(hex, k), 20); plate(S, u, v, n + 0.02, r * 0.24, rgb(hex, k * 0.8), 10);
  for(let i = 0; i < 5; i++){ const a = tilt + i / 5 * TAU; S.box(u + Math.cos(a) * r * 0.45, v + Math.sin(a) * r * 0.45, n - 0.02, r * 0.5, r * 0.13, 0.05, rgb(hex, k * 0.85), a); }
  for(let i = 0; i < teeth; i++){ const a = tilt + i / teeth * TAU; S.box(u + Math.cos(a) * r * 0.95, v + Math.sin(a) * r * 0.95, n - 0.03, r * 0.16, r * TAU / teeth * 0.5, 0.08, rgb(hex, k), a); }
}
function hand(S, u, v, n, len, w, turn, col){ const a = Math.PI / 2 - turn; S.box(u + Math.cos(a) * len * 0.42, v + Math.sin(a) * len * 0.42, n, len, w, 0.02, col, a); }
function dial(S, u, v, n, r, hands = true){
  plate(S, u, v, n, r, rgb(FACE, 0.8), 18); hoop(S, u, v, n + 0.03, r * 0.92, r * 1.12, rgb(BRASS, 1), 18);
  for(let i = 0; i < 12; i++){ const a = i / 12 * TAU; S.box(u + Math.cos(a) * r * 0.78, v + Math.sin(a) * r * 0.78, n + 0.01, r * (i % 3 ? 0.12 : 0.24), r * 0.07, 0.02, rgb(INK), a); }
  if(hands){ const c = clockAngles(2, 0); hand(S, u, v, n + 0.03, r * 0.72, r * 0.07, c.minute, rgb(INK)); hand(S, u, v, n + 0.04, r * 0.48, r * 0.11, c.hour, rgb(INK)); }
}

/* ---- 床の肌 ---- */
function grain(G, s, tier, rnd){
  if(tier === 5) return;                 // 大時計の裏は、文字盤を囲む輪の石(floorMarks)
  const y = s.y + Y + 0.005, seam = A(0x040404, 1, 0.42);
  if(tier === 1 || tier === 3){          // 板張り。工房は東西、住まいは南北
    const ew = tier === 1, a0 = ew ? s.z0 : s.x0, a1 = ew ? s.z1 : s.x1, b0 = ew ? s.x0 : s.z0, b1 = ew ? s.x1 : s.z1, W = ew ? 0.8 : 0.6;
    const put = (a, b, c, d, col) => ew ? flat(G, c, a, d, b, y, col) : flat(G, a, c, b, d, y, col);
    for(let a = Math.ceil(a0 / W) * W - W; a < a1; a += W){ const p = Math.max(a0, a), q = Math.min(a1, a + W); if(q - p < 0.05) continue;
      for(let b = b0 - rnd() * 3; b < b1;){ const w = 2.2 + rnd() * 3, c = Math.max(b0, b), d = Math.min(b1, b + w), k = rnd(); b += w; if(d - c < 0.05) continue;
        put(p, Math.min(q, p + 0.035), c, d, seam); if(d < b1) put(p, q, d - 0.04, d, seam);
        put(p, q, c, d, k < 0.5 ? A(0x0a0604, 1, 0.08 + rnd() * 0.2) : A(tier === 1 ? 0xd09a58 : 0xe0a878, 1, 0.04 + rnd() * 0.08)); } }
    return;
  }
  const W = tier === 2 ? 2 : 1.6, D = tier === 2 ? 2 : 1.2;
  for(let z = Math.floor(s.z0 / D) * D, j = 0; z < s.z1; z += D, j++) for(let x = Math.floor(s.x0 / W) * W - (tier === 2 ? 0 : (Math.round(z / D) % 2 ? W / 2 : 0)); x < s.x1; x += W){
    const x0 = Math.max(s.x0, x), x1 = Math.min(s.x1, x + W), z0 = Math.max(s.z0, z), z1 = Math.min(s.z1, z + D), k = rnd(); if(x1 - x0 < 0.06 || z1 - z0 < 0.06) continue;
    flat(G, x0, z0, Math.min(x1, x0 + 0.045), z1, y, seam); flat(G, x0, z0, x1, Math.min(z1, z0 + 0.045), y, seam);
    flat(G, x0, z0, x1, z1, y, k < 0.5 ? A(0x060608, 1, 0.05 + rnd() * 0.16) : A([0xc8b08a, 0, 0xa8a090, 0, 0xf0e8d8, 0xb8a8e0, 0xf0e8d8][tier] || 0xc8b08a, 1, 0.04 + rnd() * 0.08));
    if(tier === 2 && x1 - x0 > 1.5 && z1 - z0 > 1.5) for(const [a, b] of [[0.2, 0.2], [0.2, 1.8], [1.8, 0.2], [1.8, 1.8]]){ flat(G, x0 + a - 0.06, z0 + b - 0.06, x0 + a + 0.06, z0 + b + 0.06, y + 0.004, A(0xd8c49a, 1, 0.4)); }
  }
}
const WAY = {   // 人の歩いた筋(床の明るい跡)。[x0,z0,x1,z1]
  0: [[-263.2, 46.6, -260.8, 71.5], [-275.6, 51, -261, 53.4]],
  3: [[-262.8, 47.6, -249, 49.2]], 4: [[-253, 24, -251, 57], [-275, 50, -252, 52]],
};
function floorMarks(G, tier, slabs, rnd){
  const on = (x, z) => slabs.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1), y = slabs[0].y + MARK;
  slabs.flatMap(s => cutRug(s, tier)).forEach(s => grain(G, s, tier, rnd));
  (WAY[tier] || []).forEach(([x0, z0, x1, z1]) => { const v = x1 - x0 < z1 - z0, C = A(tier === 4 ? 0xffffff : 0xe8cfa0, 1, 0.13), E = A(0xe8cfa0, 1, 0), m = v ? (x0 + x1) / 2 : (z0 + z1) / 2;
    if(v){ G.quad([x0, y, z0], [x0, y, z1], [m, y, z1], [m, y, z0], [E, E, C, C]); G.quad([m, y, z0], [m, y, z1], [x1, y, z1], [x1, y, z0], [C, C, E, E]); }
    else { G.quad([x0, y, z0], [x0, y, m], [x1, y, m], [x1, y, z0], [E, C, C, E]); G.quad([x0, y, m], [x0, y, z1], [x1, y, z1], [x1, y, m], [C, E, E, C]); } });
  const spots = (n, f) => { for(let i = 0, k = 0; i < n && k < n * 8; k++){ const s = slabs[Math.floor(rnd() * slabs.length)], r = 0.4 + rnd() * 0.9, x = s.x0 + rnd() * (s.x1 - s.x0), z = s.z0 + rnd() * (s.z1 - s.z0); if([[r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => !on(x + a, z + b))) continue; f(x, z, r); i++; } };
  if(tier === 1) spots(26, (x, z, r) => { const q = r * 0.16; ring(G, x, z, q, q * 0.45, y + 0.004, A(0xe0b050, 1, 0.5), () => true); });   // こぼれた小さな歯車
  if(tier === 2) spots(14, (x, z, r) => disc(G, x, z, r, y, 0x050403, 0.5));                                                              // 油
  if(tier === 4 || tier === 6) spots(16, (x, z, r) => disc(G, x, z, r, y, 0x3a4a34, 0.32));                                               // 雨だれと苔
  if(tier === 5){                                                                                                                       // 床いっぱいの目盛り
    const cx = -264, cz = 44, c = A(0xd8b868, 1, 0.34);
    for(let j = 0; j < 9; j++){ const q0 = 9.7 + j * 2.2, q1 = q0 + 2.2, N = 24 + j * 6; for(let i = 0; i < N * 3; i++){   // 輪に敷いた石(1 枚を 3 つに割り、床の外は描かない)
      const a = i / (N * 3) * TAU, b = (i + 1) / (N * 3) * TAU, p = (t, q) => [cx + Math.cos(t) * q, y - 0.007, cz - Math.sin(t) * q], m = p((a + b) / 2, (q0 + q1) / 2); if(!on(m[0], m[2]) || !on(p(a, q1)[0], p(a, q1)[2]) || !on(p(b, q1)[0], p(b, q1)[2])) continue;
      const k = Math.sin((Math.floor(i / 3) * 12.9 + j * 78.2)) * 43758.5 % 1, v = Math.abs(k);
      G.quad(p(a, q0), p(a, q1), p(b, q1), p(b, q0), v < 0.5 ? A(0x060610, 1, 0.06 + v * 0.4) : A(0xb8a8f0, 1, (v - 0.5) * 0.2)); G.quad(p(a, q1 - 0.05), p(a, q1), p(b, q1), p(b, q1 - 0.05), A(0x040408, 1, 0.45)); if(i % 3 === 0){ const e = 0.045 / q0; G.quad(p(a, q0), p(a, q1), p(a + e, q1), p(a + e, q0), A(0x040408, 1, 0.45)); } } }
    [10.6, 12.4, 12.8, 16].forEach(r => ring(G, cx, cz, r, r === 12.4 ? 0.06 : 0.12, y, c, on));
    for(let i = 0; i < 60; i++){ const a = i / 60 * TAU, L = i % 5 ? 0.6 : 1.7, w = i % 5 ? 0.04 : 0.1, dx = Math.sin(a), dz = -Math.cos(a), p = (q, o) => [cx + dx * q - dz * o, y, cz + dz * q + dx * o]; if(on(...[0, 2].map(k => p(10.7, 0)[k])) && on(...[0, 2].map(k => p(10.7 + L, 0)[k]))) G.quad(p(10.7, w), p(10.7, -w), p(10.7 + L, -w), p(10.7 + L, w), c); }
  }
}
/* 壁ぎわの暗がり。手すりの足元は細い明るい線(縦穴の縁) */
function skirts(G, faces){
  for(const f of faces){
    const y = f.y + MARK + 0.002, rail = f.kind === 'r', d = rail ? 0.16 : 1.1, C = rail ? A(0xe8c070, 1, 0.5) : A(0x020203, 1, 0.5), E = rail ? C : A(0x020203, 1, 0), l = f.line, q = l + (f.vertical ? f.nx : f.nz) * d;
    const P = f.vertical ? (n, t) => [n, y, t] : (n, t) => [t, y, n], flip = f.vertical ? f.nx < 0 : f.nz > 0;
    const v = [P(l, f.a), P(l, f.b), P(q, f.b), P(q, f.a)], c = [C, C, E, E];
    if(flip){ v.reverse(); c.reverse(); } G.quad(...v, c);
  }
}

/* ---- 壁の肌 ---- */
function skin(S, f, rnd){
  const s = f.vertical ? -f.nx : f.nz, at = t => s * t, y = f.y, L = f.b - f.a, m = at((f.a + f.b) / 2);
  S.frame(f.vertical ? { x: f.line, z: 0, nx: f.nx, nz: 0 } : { x: 0, z: f.line, nx: 0, nz: f.nz });
  const each = (step, fn) => { const n = Math.max(1, Math.round(L / step)), w = L / n; for(let i = 0; i < n; i++) fn(at(f.a + (i + 0.5) * w), w, i); };
  if(f.kind === 'r'){                    // 手すり: 笠木と縦の棒
    S.box(m, y + 0.98, 0.03, L, 0.12, 0.1, rgb(BRASS, 0.95)); S.box(m, y + 0.2, 0.02, L, 0.1, 0.06, rgb(BRASS, 0.65)); S.box(m, y + 0.58, 0.004, L, 0.68, 0.01, rgb(DARK, 0.6));
    each(0.62, (u, w, i) => S.box(u, y + 0.58, 0.03, i % 4 ? 0.06 : 0.14, 0.7, 0.05, rgb(IRON, i % 4 ? 1.1 : 1.35))); return;
  }
  if(f.kind === 'd'){                    // 崩れて道を塞いだ棚・梁: 不揃いの板と、斜めに倒れた一本
    each(0.34, (u, w) => { const h = 1.5 + rnd() * 0.6; S.box(u, y + h / 2, 0.03 + rnd() * 0.05, w - 0.03, h, 0.06, rgb(OAK, 0.7 + rnd() * 0.45), (rnd() - 0.5) * 0.07); });
    [0.5, 1.35].forEach(v => S.box(m, y + v, 0.12, L, 0.13, 0.08, rgb(DARK, 1.5), (rnd() - 0.5) * 0.05)); each(3.4, (u, w, i) => S.box(u, y + 1.0, 0.17, 2.0, 0.17, 0.09, rgb(PALE, 0.65), i % 2 ? 0.55 : -0.5)); return;
  }
  if(f.kind === 'p'){                    // 胸壁: 笠石と石の継ぎ目
    S.box(m, y + 1.13, 0.04, L, 0.16, 0.2, rgb(PALE, 1.05));
    for(let j = 0; j < 2; j++) each(1.5, u => S.box(u, y + 0.3 + j * 0.46, 0.01, L / Math.max(1, Math.round(L / 1.5)) - 0.05, 0.42, 0.03, rgb(PALE, 0.62 + rnd() * 0.18))); return;
  }
  if(f.tier === 0){                      // 石の腰壁と付け柱
    for(let j = 0; j < 3; j++) each(1.3, (u, w) => S.box(u, y + 0.26 + j * 0.34, 0.03, w - 0.04, 0.31, 0.06, rgb(0x8a7c64, 0.62 + rnd() * 0.25)));
    S.box(m, y + 1.14, 0.05, L, 0.1, 0.14, rgb(PALE, 0.85)); S.box(m, y + 2.32, 0.05, L, 0.16, 0.16, rgb(PALE, 0.8));
  } else if(f.tier === 1){               // 木の羽目板と真鍮の見切り
    each(0.42, (u, w) => S.box(u, y + 0.66, 0.03, w - 0.025, 1.16, 0.05, rgb(OAK, 0.72 + rnd() * 0.32)));
    S.box(m, y + 1.28, 0.05, L, 0.08, 0.12, rgb(BRASS, 0.85)); S.box(m, y + 2.34, 0.04, L, 0.12, 0.12, rgb(OAK, 0.8));
  } else if(f.tier === 2){               // 鋲を打った鉄板
    each(2, (u, w) => { S.box(u, y + 1.18, 0.02, w - 0.06, 2.14, 0.04, rgb(IRON, 0.62 + rnd() * 0.2)); for(const dv of [0.24, 1.18, 2.12]) for(const du of [-w / 2 + 0.14, w / 2 - 0.14]) S.box(u + du, y + dv, 0.05, 0.08, 0.08, 0.04, rgb(PALE, 0.8)); });
    S.box(m, y + 2.32, 0.06, L, 0.14, 0.16, rgb(0x8a5a34, 0.85));
  } else if(f.tier === 3){               // 壁紙と腰板。ここだけ人の家
    each(0.5, (u, w, i) => S.box(u, y + 1.62, 0.012, w, 1.36, 0.02, i % 2 ? rgb(0x8a6a58, 0.86) : rgb(0xa88468, 0.86)));
    each(0.9, (u, w) => { S.box(u, y + 0.5, 0.03, w - 0.04, 0.84, 0.05, rgb(0x7a5a40, 0.9)); S.box(u, y + 0.52, 0.05, w - 0.3, 0.52, 0.04, rgb(0x8c6a4a, 0.95)); });
    S.box(m, y + 0.98, 0.05, L, 0.09, 0.12, rgb(0x9a7650, 0.95)); S.box(m, y + 2.34, 0.05, L, 0.12, 0.14, rgb(0x6a4c34, 0.95));
  } else if(f.tier === 5){               // 冷えた石の肋。間は暗い
    S.box(m, y + 1.2, 0.01, L, 2.2, 0.02, rgb(0x4a4660, 0.7)); each(3.2, u => { S.box(u - 0.02, y + 1.2, 0.1, 0.34, 2.36, 0.2, rgb(0x7a7690, 0.8)); }); S.box(m, y + 0.24, 0.08, L, 0.34, 0.16, rgb(0x6a6680, 0.7)); S.box(m, y + 2.3, 0.08, L, 0.18, 0.18, rgb(BRASS, 0.7));
  } else for(let j = 0; j < 4; j++) each(1.6, (u, w) => S.box(u, y + 0.32 + j * 0.56, 0.02, w - 0.05, 0.5, 0.04, rgb(PALE, 0.6 + rnd() * 0.2)));
}
function ornament(S, o, rnd, clocks){
  const s = o.vertical ? -o.nx : o.nz, u = s * o.at, y = o.y, v = y + 1.72, W = ORN_W[o.kind];
  S.frame(o.vertical ? { x: o.line, z: 0, nx: o.nx, nz: 0 } : { x: 0, z: o.line, nx: 0, nz: o.nz });
  if(o.kind === 'clock'){
    if(o.tier === 0) S.box(u, y + 1.6, 0.06, 0.92, 1.3, 0.1, rgb(OAK, 0.8));
    dial(S, u, v, 0.14, 0.36, o.tier !== 1); if(o.tier === 1) clocks.push(o);
  } else if(o.kind === 'plaque'){ S.box(u, v, 0.07, W, 0.6, 0.06, rgb(BRASS, 0.7)); S.box(u, v, 0.1, W - 0.12, 0.48, 0.03, rgb(0x5a4a30)); for(let i = 0; i < 3; i++) S.box(u - 0.06 * i, v + 0.14 - i * 0.14, 0.12, W * 0.62 - i * 0.12, 0.035, 0.02, rgb(FACE, 0.75)); }
  else if(o.kind === 'tools'){
    S.box(u, v, 0.08, W, 0.8, 0.06, rgb(OAK, 0.6));
    [-0.7, -0.42, -0.14, 0.16, 0.44, 0.7].forEach((q, i) => { const h = 0.36 + (i * 7 % 4) * 0.08; S.box(u + q, v + 0.3 - h / 2, 0.14, 0.05, h, 0.05, rgb(i % 2 ? PALE : OAK, 1.1)); S.box(u + q, v + 0.3 - h, 0.15, [0.2, 0.1, 0.16][i % 3], 0.1, 0.06, rgb(IRON, 1.5)); });
  } else if(o.kind === 'gear'){ gear(S, u - 0.22, y + 1.76, 0.14, 0.52, 12, BRASS, 0.9); gear(S, u + 0.54, y + 1.42, 0.2, 0.32, 9, o.tier === 2 ? IRON : 0xa06a3a, 1.2, 0.3); }
  else if(o.kind === 'biggear'){ gear(S, u, y + 1.26, 0.2, 1.12, 20, BRASS, 0.75, rnd()); gear(S, u + 1.28, y + 1.86, 0.28, 0.42, 10, 0x8a7ab0, 0.9, rnd()); }
  else if(o.kind === 'pipe'){ [-0.3, 0, 0.3].forEach((q, i) => { S.box(u + q, y + 1.2, 0.16, 0.16, 2.3, 0.18, rgb(i === 1 ? 0x9a5a34 : IRON, 1)); [0.5, 1.5, 2.1].forEach(k => S.box(u + q, y + k, 0.17, 0.23, 0.1, 0.24, rgb(BRASS, 0.8))); }); }
  else if(o.kind === 'gauge'){ S.box(u, y + 1.1, 0.12, 0.1, 0.7, 0.1, rgb(BRASS, 0.7)); plate(S, u, v, 0.18, 0.3, rgb(FACE, 0.8)); hoop(S, u, v, 0.2, 0.27, 0.35, rgb(IRON, 1.4)); hand(S, u, v, 0.21, 0.22, 0.04, 0, rgb(0xb03020)); }
  else if(o.kind === 'frame'){ S.box(u, v, 0.07, 0.8, 0.62, 0.06, rgb(BRASS, 0.75)); S.box(u, v, 0.1, 0.66, 0.48, 0.03, rgb(0x6a8296, 0.8)); S.box(u, v - 0.13, 0.115, 0.66, 0.22, 0.02, rgb(0x6a7a4a, 0.8)); S.box(u + 0.12, v + 0.02, 0.13, 0.08, 0.34, 0.02, rgb(PALE, 0.9)); }   // 塔の見える景色の絵
  else if(o.kind === 'window'){                        // 板で塞いだ小窓とカーテン(外は見せない)
    S.box(u, v - 0.06, 0.06, 1.0, 0.98, 0.06, rgb(0xf0c88a, 0.62)); S.box(u, v - 0.06, 0.1, 0.06, 0.98, 0.05, rgb(OAK, 0.9)); S.box(u, v - 0.06, 0.1, 1.0, 0.06, 0.05, rgb(OAK, 0.9)); S.box(u, v - 0.58, 0.14, 1.3, 0.08, 0.24, rgb(OAK, 1));
    [-1, 1].forEach(q => { for(let i = 0; i < 4; i++) S.box(u + q * (0.44 + i * 0.1), v - 0.08, 0.15 + (i % 2) * 0.04, 0.11, 1.14, 0.06, rgb(0xa05050, i % 2 ? 0.95 : 0.72)); }); S.box(u, v + 0.5, 0.17, 1.7, 0.07, 0.07, rgb(BRASS, 1));
  } else if(o.kind === 'plates'){ [1.34, 1.86].forEach((h, k) => { S.box(u, y + h, 0.2, W, 0.06, 0.3, rgb(OAK, 1.05)); for(let i = 0; i < 4; i++){ const q = u - 0.57 + i * 0.38; if((i + k) % 3 === 2) S.box(q, y + h + 0.13, 0.2, 0.14, 0.2, 0.14, rgb([0x5a7a8a, 0xb06a4a][k], 0.95)); else { plate(S, q, y + h + 0.2, 0.14, 0.16, rgb(FACE, 0.85), 10); hoop(S, q, y + h + 0.2, 0.15, 0.09, 0.12, rgb(0x5a7a9a, 0.9), 10); } } }); }
}

/* ---- 家具(今ある箱の上に重ねる)。p = {x,y,z,sx,sy,sz,kind} ---- */
function sides(S, p, fn){ [[0, 1, p.sx, p.sz], [0, -1, p.sx, p.sz], [1, 0, p.sz, p.sx], [-1, 0, p.sz, p.sx]].forEach(([nx, nz, w, d], i) => { S.frame({ x: p.x + nx * d / 2, z: p.z + nz * d / 2, nx, nz }); fn(w, i); }); S.frame(null); }
function board(S, p, over, hex, k){ S.box(p.x, p.y + p.sy + 0.04, p.z, p.sx + over, 0.08, p.sz + over, rgb(hex, k)); }
function furniture(S, p, rnd){
  const { x, y, z, sx, sy, sz, kind } = p, top = y + sy + 0.08;
  if(kind === 'desk' || kind === 'bench' || kind === 'table'){
    sides(S, p, w => { const n = Math.max(1, Math.round(w / 1.1)); for(let i = 0; i < n; i++){ const u = -w / 2 + w * (i + 0.5) / n; S.box(u, y + sy * 0.76, 0.02, w / n - 0.1, sy * 0.3, 0.05, rgb(OAK, 1.15)); S.box(u, y + sy * 0.76, 0.06, 0.16, 0.05, 0.05, rgb(BRASS, 1)); S.box(u, y + sy * 0.3, 0.012, w / n - 0.1, sy * 0.48, 0.02, rgb(DARK, 0.55)); } });
    board(S, p, 0.16, OAK, 1.25);
    if(kind === 'bench') for(let i = 0; i < sx * 1.4; i++){ const u = x - sx / 2 + 0.3 + rnd() * (sx - 0.6), q = z - sz / 2 + 0.25 + rnd() * (sz - 0.5), k = i % 4; if(k === 0) S.box(u, top + 0.012, q, 0.5, 0.015, 0.36, rgb(FACE, 0.75)); else if(k === 1) S.box(u, top + 0.05, q, 0.32, 0.08, 0.1, rgb(IRON, 1.4)); else if(k === 2) S.box(u, top + 0.09, q, 0.18, 0.18, 0.18, rgb(BRASS, 0.9)); else S.box(u, top + 0.14, q, 0.1, 0.28, 0.1, rgb(0x7a9a8a, 0.9)); }
    if(kind === 'desk'){ S.box(x - sx * 0.2, top + 0.012, z, 0.6, 0.015, 0.42, rgb(FACE, 0.8)); S.box(x + sx * 0.3, top + 0.1, z - 0.2, 0.3, 0.2, 0.22, rgb(0x7a3a34, 0.9)); S.box(x + sx * 0.1, top + 0.13, z + 0.2, 0.09, 0.26, 0.09, rgb(FACE, 0.95)); }
    if(kind === 'table'){ S.box(x, top + 0.008, z, sx * 0.3, 0.012, sz + 0.24, rgb(0x9a4a48, 0.9)); S.box(x, top + 0.13, z, 0.24, 0.26, 0.24, rgb(0x5a7a8a, 1)); S.box(x + 0.5, top + 0.17, z - 0.4, 0.08, 0.34, 0.08, rgb(FACE, 1)); }
  } else if(kind === 'chair'){ S.box(x, top - 0.02, z, sx + 0.04, 0.06, sz + 0.04, rgb(0x9a4a48, 0.95)); const d = x < -258 ? -1 : 1; S.box(x + d * (sx / 2 - 0.04), y + sy + 0.4, z, 0.1, 0.8, sz, rgb(OAK, 1.1)); }
  else if(kind === 'bed'){ S.box(x, y + sy + 0.03, z, sx, 0.08, sz, rgb(0xd8ccb8, 0.85)); S.box(x + 0.5, y + sy + 0.08, z, sx - 1.1, 0.08, sz + 0.1, rgb(0x8a5a66, 1)); S.box(x + 0.5, y + sy + 0.13, z, 0.3, 0.03, sz + 0.1, rgb(0xd0a878, 0.95)); S.box(x - sx / 2 + 0.45, y + sy + 0.14, z, 0.6, 0.16, 1.2, rgb(FACE, 0.95)); S.box(x - sx / 2 - 0.05, y + 0.6, z, 0.12, 1.2, sz + 0.1, rgb(OAK, 1.1)); }
  else if(kind === 'crate'){
    sides(S, p, w => { const n = Math.round(sy / 0.3); for(let j = 0; j < n; j++) S.box(0, y + (j + 0.5) * sy / n, 0.01, w - 0.04, sy / n - 0.03, 0.03, rgb(OAK, 0.8 + rnd() * 0.3)); [-1, 1].forEach(q => S.box(q * (w / 2 - 0.09), y + sy / 2, 0.035, 0.18, sy, 0.05, rgb(PALE, 0.75))); [0.09, sy - 0.09].forEach(v => S.box(0, y + v, 0.035, w, 0.17, 0.05, rgb(PALE, 0.68))); });
    board(S, p, 0.04, OAK, 1.1);
  } else if(kind === 'shelf' || kind === 'keys'){
    sides(S, p, w => { S.box(0, y + sy / 2, 0.01, w - 0.12, sy - 0.12, 0.02, rgb(DARK, 0.7)); [0.06, 0.36, 0.66, 0.96].forEach(k => S.box(0, y + sy * k, 0.05, w, 0.07, 0.12, rgb(OAK, 1.15))); [-1, 1].forEach(q => S.box(q * (w / 2 - 0.04), y + sy / 2, 0.05, 0.09, sy, 0.12, rgb(OAK, 1)));
      for(let k = 0; k < 3; k++) for(let i = 0; i < Math.floor(w / 0.24); i++){ if(rnd() < 0.2) continue; const u = -w / 2 + 0.16 + i * 0.24; if(kind === 'keys') S.box(u, y + sy * (0.36 + k * 0.3) - 0.2, 0.06, 0.05, 0.22, 0.03, rgb(BRASS, 1.1)); else { const h = 0.16 + rnd() * 0.2; S.box(u, y + sy * (0.06 + k * 0.3) + 0.04 + h / 2, 0.05, 0.15, h, 0.1, rgb([BRASS, IRON, 0x7a4a3a, FACE][Math.floor(rnd() * 4)], 0.85)); } } });
    board(S, p, 0.12, OAK, 1.2);
  } else if(kind === 'tallclock'){
    sides(S, p, (w, i) => { S.box(0, y + sy * 0.4, 0.03, w - 0.2, sy * 0.56, 0.05, rgb(OAK, 1.1)); if(w > 1.1 || sx < 1.5) { dial(S, 0, y + sy * 0.82, 0.05, Math.min(0.42, w * 0.36)); S.box(0, y + sy * 0.4, 0.06, 0.05, sy * 0.36, 0.03, rgb(BRASS, 0.9)); plate(S, 0, y + sy * 0.22, 0.09, 0.17, rgb(BRASS, 1.1), 12); } });
    board(S, p, 0.2, OAK, 1.25);
  } else if(kind === 'candelabra'){ sides(S, p, w => { [0.2, 0.7, 1.5, 2.05].forEach(h => S.box(0, y + h, 0.04, w + 0.06, 0.1, 0.1, rgb(BRASS, 1.15))); S.box(0, y + 1.1, 0.02, w * 0.3, 0.6, 0.05, rgb(BRASS, 0.55)); }); for(const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35], [0, 0]]) S.box(x + a, y + sy + 0.2, z + b, 0.14, 0.4, 0.14, rgb(FACE, 1)); }
  else if(kind === 'fallengear'){ const N = 12, R = sx * 0.55, h = sy, a0 = rnd() * TAU, P = (t, q, v) => [x + Math.cos(t) * q, y + v + Math.cos(t) * q * 0.12, z - Math.sin(t) * q];   // 傾いて落ちた歯車
    for(let i = 0; i < N; i++){ const a = a0 + i / N * TAU, b = a0 + (i + 1) / N * TAU, t = (a + b) / 2, d = 0.13; S.quad(P(a, R * 0.45, h), P(a, R, h), P(b, R, h), P(b, R * 0.45, h), rgb(BRASS, 1)); S.quad(P(a, R, 0), P(b, R, 0), P(b, R, h), P(a, R, h), rgb(BRASS, 0.6)); S.quad(P(b, R * 0.45, 0), P(a, R * 0.45, 0), P(a, R * 0.45, h), P(b, R * 0.45, h), rgb(BRASS, 0.45));
      S.quad(P(t - d, R, h), P(t - d, R * 1.22, h), P(t + d, R * 1.22, h), P(t + d, R, h), rgb(BRASS, 1.05)); S.quad(P(t - d, R * 1.22, 0), P(t + d, R * 1.22, 0), P(t + d, R * 1.22, h), P(t - d, R * 1.22, h), rgb(BRASS, 0.65)); } }
  else if(kind === 'standgear'){ const R = sy / 2, t = rnd(); [1, -1].forEach(n => { S.frame({ x: x + n * sx / 2, z, nx: n, nz: 0 }); gear(S, -n * z, y + R, 0, R * 0.95, 18, BRASS, 0.9, n * t); }); S.frame(null); S.box(x, y + 0.14, z, sx + 0.5, 0.28, sz * 0.7, rgb(IRON, 0.9)); S.box(x, y + R, z, sx + 0.3, 0.3, 0.3, rgb(IRON, 1.2)); }
  else if(kind === 'weight'){ sides(S, p, w => { [0.12, sy / 2, sy - 0.12].forEach(h => S.box(0, y + h, 0.04, w + 0.05, 0.16, 0.08, rgb(BRASS, 0.8))); S.box(0, y + sy * 0.3, 0.02, w * 0.5, 0.36, 0.04, rgb(PALE, 0.6)); }); S.box(x, y + sy + 0.6, z, 0.12, 1.2, 0.12, rgb(IRON, 1)); }
}

/* args: {walls, slabs, props, blockers, rnd}。返り値 {meshes:[[tier, mesh]], hands, flags} */
export function makeTowerDecor({ walls, slabs, props, blockers, rnd }){
  const M = shipDecorMaterials(), faces = wallFaces(walls, slabs), meshes = [], clocks = [];
  const orn = wallOrnaments(faces, blockers);
  for(let tier = 0; tier <= 6; tier++){
    const S = new Pile(false), G = new Pile(true), own = slabs.filter(s => s.tier === tier), F = faces.filter(f => f.tier === tier);
    floorMarks(G, tier, own, rnd); skirts(G, F);
    F.forEach(f => skin(S, f, rnd)); orn.filter(o => o.tier === tier).forEach(o => ornament(S, o, rnd, clocks)); S.frame(null);
    props.filter(p => p.tier === tier && p.kind).forEach(p => furniture(S, p, rnd));
    if(tier === 4) PILLARS.forEach(([x, z]) => { for(const [h, w] of [[0.18, 1.3], [0.42, 1.14], [6.2, 1.14]]) S.box(x, 34 + h, z, w, 0.24, w, rgb(PALE, 1.05)); });
    [[S.mesh(M.solid, 'towerDecor:' + tier), 0], [G.mesh(M.mark, 'towerMark:' + tier), -2]].forEach(([m, o]) => { if(!m) return; m.renderOrder = o; meshes.push([tier, m]); });
  }
  /* 工房の時計の針(長針・短針を 1 つに) */
  const H = new Pile(false); H.box(0, 0.42, 0, 0.09, 1, 0.05, rgb(INK));
  const hm = new THREE.InstancedMesh(H.mesh(null, 'x').geometry, M.glow, Math.max(1, clocks.length * 2));
  const FG = new Pile(false); for(let j = 0; j < 5; j++) for(const s of [1, -1]) FG.box(0, -0.3 - j * 0.6, 0, 0.9 - j * 0.05, 0.6, 0.04, rgb(j === 4 ? 0xc8a050 : 0x7a3a44, 0.9 - j * 0.04));
  const fm = new THREE.InstancedMesh(FG.mesh(null, 'x').geometry, M.solid, PILLARS.length);
  [[hm, 'towerHands', 1], [fm, 'towerFlags', 4]].forEach(([m, n, t]) => { m.name = n; m.frustumCulled = false; m.castShadow = false; m.userData.noOutline = true; meshes.push([t, m]); });
  const out = { meshes, hands: { mesh: hm, list: clocks }, flags: { mesh: fm } };
  poseTowerHands(out.hands, 0); poseTowerFlags(out.flags, 0);
  return out;
}
const _b = new THREE.Matrix4(), _r = new THREE.Matrix4(), _s = new THREE.Matrix4();
export function poseTowerHands(e, t){
  e.list.forEach((o, i) => { const c = clockAngles(i, t);
    _b.makeRotationY(Math.atan2(o.nx, o.nz)); _b.setPosition(o.x + o.nx * 0.19, o.y + 1.72, o.z + o.nz * 0.19);
    [[c.minute, 0.28, 0.36], [c.hour, 0.18, 0.5]].forEach(([a, len, w], k) => { _r.makeRotationZ(-a); _s.makeScale(w, len, 1); e.mesh.setMatrixAt(i * 2 + k, _r.premultiply(_b).multiply(_s)); }); });
  e.mesh.instanceMatrix.needsUpdate = true;
}
/* 布は柱の内側に下がり、風で内へふくらむ */
export function poseTowerFlags(e, t){
  PILLARS.forEach(([x, z], i) => { const nx = Math.abs(x + 262) > 10 ? -Math.sign(x + 262) : 0, nz = nx ? 0 : -Math.sign(z - 40), a = flagSway(t, i);
    _b.makeRotationY(Math.atan2(nx, nz)); _b.setPosition(x + nx * 0.6, 34 + 5.9, z + nz * 0.6); _r.makeRotationX(-clamp(a, 0, 0.5)); e.mesh.setMatrixAt(i, _r.premultiply(_b)); });
  e.mesh.instanceMatrix.needsUpdate = true;
}
