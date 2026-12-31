/* GXR-005-1: 森の洋館の飾りを描く(配置は core/manor-decor.js)。

   部屋ごとに最大 2 つのメッシュへまとめる(どの部屋も描画 +2 回):
     solid   額・燭台・敷物・本・幕など。頂点の色で塗り分ける 1 つの Material
     glaze   床と壁の明暗(縁の暗がり・月明かり・灯りのにじみ)。頂点の色と濃さを持つ 1 つの Material。
             色 × 1 + 下地 × (1 - 濃さ) で重ねるので、濃さ 0 = 光を足す、色 0 = 影を落とす、を 1 回で描ける
   点光源は足さない。当たり判定にも触れない。 */
import * as THREE from 'three';
import { MANOR_DECOR, MANOR_FLOOR_Y, MANOR_OVERLAY_Y, manorWallDecor, wallSpans, decorRng } from '../core/manor-decor.js';

const _c = new THREE.Color();
export function rgb(hex, k){ _c.setHex(hex); return [_c.r * (k === undefined ? 1 : k), _c.g * (k === undefined ? 1 : k), _c.b * (k === undefined ? 1 : k)]; }

/* 頂点を積む入れ物。frame = {x, z, nx, nz}: 局所の u(壁に沿う)・v(上)・n(部屋の内側)を世界へ写す */
export class Pile {
  constructor(alpha){ this.p = []; this.n = []; this.c = []; this.alpha = alpha; this.f = null; }
  frame(f){ this.f = f; return this; }
  pt(u, v, n){ const f = this.f; return f ? [f.x + f.nz * u + f.nx * n, v, f.z - f.nx * u + f.nz * n] : [u, v, n]; }
  /* 4 点(反時計回りが表)。cols = 1 色か 4 色。濃さ付きなら [r,g,b,a] */
  quad(a, b, c, d, cols){
    const P = [a, b, c, d].map(q => this.pt(q[0], q[1], q[2]));
    const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const C = Array.isArray(cols[0]) ? cols : [cols, cols, cols, cols];
    for(const i of [0, 1, 2, 0, 2, 3]){ this.p.push(P[i][0], P[i][1], P[i][2]); this.n.push(nx, ny, nz); this.c.push(...C[i]); }
  }
  /* 箱。中心 (u, v, n)、大きさ、色、壁の面の中での傾き。裏(壁の側)は描かない */
  box(u, v, n, su, sv, sn, col, tilt){
    const ct = Math.cos(tilt || 0), st = Math.sin(tilt || 0), x = su / 2, y = sv / 2, z = sn / 2;
    const q = (a, b, c) => [u + a * ct - b * st, v + a * st + b * ct, n + c];
    const shade = k => col.map(t => t * k);
    this.quad(q(-x, -y, z), q(x, -y, z), q(x, y, z), q(-x, y, z), col);
    this.quad(q(-x, y, z), q(x, y, z), q(x, y, -z), q(-x, y, -z), shade(1.18));
    this.quad(q(-x, -y, -z), q(x, -y, -z), q(x, -y, z), q(-x, -y, z), shade(0.55));
    this.quad(q(x, -y, z), q(x, -y, -z), q(x, y, -z), q(x, y, z), shade(0.8));
    this.quad(q(-x, -y, -z), q(-x, -y, z), q(-x, y, z), q(-x, y, -z), shade(0.8));
  }
  mesh(mat, name){
    if(!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, this.alpha ? 4 : 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name; m.castShadow = false; m.receiveShadow = !this.alpha;
    m.matrixAutoUpdate = false;
    m.userData.noOutline = true;
    return m;
  }
}

/* ---- 材質(館に入り直しても作り直さない) ---- */
let mats = null;
export function manorDecorMaterials(){
  if(mats) return mats;
  const solid = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82 });
  const glaze = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, fog: false });
  glaze.blending = THREE.CustomBlending;
  glaze.blendSrc = THREE.OneFactor; glaze.blendDst = THREE.OneMinusSrcAlphaFactor;
  glaze.polygonOffset = true; glaze.polygonOffsetFactor = -1; glaze.polygonOffsetUnits = -1;
  mats = { solid, glaze };
  return mats;
}

/* ---- 壁の飾り ---- */
const GOLD = 0x9a7a3e, IRON = 0x3a3a42, WAX = 0xe8dcc0, FLAME = 0xffd890, WOOD = 0x5a4029;
/* 火そのもの。灯りの当たり方に関わらず同じ明るさ(にじみの側の、塗りつぶす部品として積む) */
function glow(G, u, v, n, su, sv, sn, hex, k){ G.box(u, v, n, su, sv, sn, [...rgb(hex, k || 1), 1]); }
/* 光のにじみ。n の面に平行 */
function halo(G, u, v, n, r, col, floor){
  const N = 14, ring = [[0, 1], [0.32, 0.52], [0.64, 0.15], [1, 0]];      // 中心から外へ、なだらかに消える
  for(let i = 0; i < N; i++){
    const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2;
    const P = (t, q) => floor ? [u + Math.cos(t) * r * q, v, n - Math.sin(t) * r * q * floor] : [u + Math.cos(t) * r * q, v + Math.sin(t) * r * q, n];
    for(let k = 0; k < 3; k++){ const [q0, w0] = ring[k], [q1, w1] = ring[k + 1], C0 = [...col.map(c => c * w0), 0], C1 = [...col.map(c => c * w1), 0];
      G.quad(P(a, q0), P(a, q1), P(b, q1), P(b, q0), [C0, C1, C1, C0]); }
  }
}
const DRAW = {
  portrait(S, G, d, rnd){
    const v = 2.12, W = d.w, H = 1.5, t = d.tilt;
    S.box(0, v, 0.05, W, H, 0.1, rgb(GOLD, 0.75), t);
    S.box(0, v, 0.075, W - 0.14, H - 0.14, 0.1, rgb(0x4a3a20), t);
    S.box(0, v, 0.085, W - 0.24, H - 0.24, 0.1, rgb([0x3a3a34, 0x40332e, 0x2f3638][Math.floor(rnd() * 3)]), t);
    /* 肩と頭だけが分かる。顔は一様に暗い(大広間の肖像画と同じ約束) */
    const ct = Math.cos(t), st = Math.sin(t), at = (a, b) => [a * ct - b * st, v + a * st + b * ct];
    let q = at(0, -0.36); S.box(q[0], q[1], 0.09, W * 0.52, 0.42, 0.1, rgb([0x5a3a3a, 0x3c465a, 0x4a4a3a][Math.floor(rnd() * 3)]), t);
    q = at(0, 0.06); S.box(q[0], q[1], 0.092, 0.27, 0.36, 0.1, rgb(0x17141a), t);
  },
  window(S, G, d){
    const v = 2.2, W = d.w, H = 1.9, moon = rgb(0x6f87ad, 0.72);
    S.box(0, v, 0.02, W, H, 0.06, moon);
    [-W / 2, 0, W / 2].forEach(u => S.box(u, v, 0.06, 0.1, H + 0.1, 0.12, rgb(WOOD, 0.8)));
    [-H / 2, -H / 6, H / 6, H / 2].forEach(q => S.box(0, v + q, 0.06, W + 0.1, 0.08, 0.1, rgb(WOOD, 0.8)));
    S.box(0, v - H / 2 - 0.08, 0.1, W + 0.3, 0.1, 0.24, rgb(WOOD, 1.1));
    [-1, 1].forEach(s => { for(let i = 0; i < 3; i++) S.box(s * (W / 2 + 0.06 + i * 0.13), v + 0.02, 0.1 + (i % 2) * 0.04, 0.14, H + 0.5, 0.08, rgb(0x5c2f3c, i % 2 ? 0.75 : 1.0)); });
    S.box(0, v + H / 2 + 0.3, 0.13, W + 0.9, 0.08, 0.08, rgb(GOLD, 0.7));
    /* 床に落ちる月明かり。桟の影で 2×3 に割れ、奥へ行くほど薄い */
    const y = MANOR_OVERLAY_Y, near = 0.7, step = 1.35, sl = 0.28;
    for(let r = 0; r < 3; r++) for(let c = 0; c < 2; c++){
      const n0 = near + r * step, n1 = n0 + step - 0.13, u0 = (c ? 0.05 : -W / 2), u1 = (c ? W / 2 : -0.05), k = r2 => Math.max(0, 0.20 - r2 * 0.042);
      const A = [0.52, 0.70, 1.0].map(q => q * k(r)).concat(0), B = [0.52, 0.70, 1.0].map(q => q * k(r + 1)).concat(0);
      const wd = 1 + n0 * 0.06, wd1 = 1 + n1 * 0.06;
      G.quad([u0 * wd + n0 * sl, y, n0], [u0 * wd1 + n1 * sl, y, n1], [u1 * wd1 + n1 * sl, y, n1], [u1 * wd + n0 * sl, y, n0], [A, B, B, A]);
    }
  },
  sconce(S, G, d){
    const v = 1.95;
    S.box(0, v, 0.04, 0.2, 0.42, 0.08, rgb(GOLD, 0.8));
    S.box(0, v - 0.1, 0.16, 0.06, 0.06, 0.22, rgb(GOLD));
    [-0.13, 0.13].forEach(u => { S.box(u, v - 0.02, 0.24, 0.13, 0.05, 0.13, rgb(GOLD)); S.box(u, v + 0.1, 0.24, 0.06, 0.2, 0.06, rgb(WAX, 0.85)); });
    if(d.lit){ [-0.13, 0.13].forEach(u => glow(G, u, v + 0.28, 0.24, 0.07, 0.17, 0.07, FLAME)); halo(G, 0, v + 0.25, 0.03, 1.5, [0.30, 0.165, 0.058]); halo(G, 0, MANOR_OVERLAY_Y, 1.0, 1.9, [0.13, 0.07, 0.022], 0.8); }
  },
  tapestry(S, G, d){ cloth(S, d, 0x5a2a34, 0x8a6a3a, 2.35, 2.0); },
  banner(S, G, d){ cloth(S, d, 0x4a1a2c, 0xa8854a, 2.2, 2.4); },
  shelfware(S, G, d, rnd){
    [1.55, 2.15].forEach(v => {
      S.box(0, v, 0.13, d.w, 0.07, 0.26, rgb(WOOD));
      for(let i = 0; i < 7; i++){ const q = rnd(); if(q < 0.22) continue; const h = 0.14 + rnd() * 0.2;
        S.box(-d.w / 2 + 0.2 + i * (d.w - 0.4) / 6, v + 0.035 + h / 2, 0.13, 0.12 + rnd() * 0.08, h, 0.15, rgb([0x8a7f6a, 0x5a6a62, 0x7a5236, 0x9a9284][Math.floor(rnd() * 4)])); }
    });
  },
  hooks(S, G, d, rnd){
    S.box(0, 2.1, 0.06, d.w, 0.1, 0.1, rgb(WOOD));
    for(let i = 0; i < 4; i++){ const u = -d.w / 2 + 0.25 + i * (d.w - 0.5) / 3, L = 0.45 + rnd() * 0.55;
      S.box(u, 2.02 - L / 2, 0.13, i % 2 ? 0.3 : 0.07, L, 0.07, rgb(i % 2 ? [0x8d8474, 0x5a5048][Math.floor(rnd() * 2)] : 0x55555c)); }
  },
  bracket(S, G, d){
    const v = 1.9; S.box(0, v, 0.05, 0.22, 0.3, 0.1, rgb(IRON)); S.box(0, v, 0.17, 0.05, 0.05, 0.2, rgb(IRON, 1.2)); S.box(0, v + 0.1, 0.25, 0.09, 0.42, 0.09, rgb(WOOD));
    if(d.lit){ glow(G, 0, v + 0.42, 0.25, 0.15, 0.26, 0.12, 0xffb45a); halo(G, 0, v + 0.38, 0.03, 1.6, [0.27, 0.12, 0.034]); halo(G, 0, MANOR_OVERLAY_Y, 1.0, 2.2, [0.15, 0.066, 0.018], 0.8); }
  },
  chain(S){ [-0.18, 0.18].forEach((u, k) => { for(let i = 0; i < 9; i++) S.box(u, 2.35 - i * 0.13 - k * 0.02, 0.08, i % 2 ? 0.035 : 0.09, 0.11, i % 2 ? 0.09 : 0.035, rgb(0x5a5a62, i % 2 ? 0.8 : 1.1)); S.box(u, 1.16 - k * 0.02, 0.1, 0.17, 0.09, 0.14, rgb(IRON, 1.3)); }); },
  /* 棚はあるのに、中身が一つも無い(保管庫の「棚の中身がすべて床に」) */
  rack(S, G, d){
    [0.7, 1.3, 1.9].forEach(v => S.box(0, v, 0.14, d.w, 0.06, 0.28, rgb(WOOD, 0.9)));
    [-d.w / 2, 0, d.w / 2].forEach(u => S.box(u, 1.12, 0.14, 0.08, 1.95, 0.28, rgb(WOOD, 0.75)));
  },
  /* 主の側の燭台。3 本の高さまで揃っていて、1 本も消えていない */
  candles(S, G){
    const v = 1.75; S.box(0, v, 0.05, 0.7, 0.1, 0.1, rgb(GOLD)); S.box(0, v - 0.2, 0.05, 0.12, 0.42, 0.1, rgb(GOLD, 0.8));
    [-0.28, 0, 0.28].forEach(u => { S.box(u, v + 0.05, 0.17, 0.12, 0.05, 0.14, rgb(GOLD)); S.box(u, v + 0.21, 0.17, 0.065, 0.27, 0.065, rgb(WAX, 0.9)); glow(G, u, v + 0.43, 0.17, 0.065, 0.17, 0.065, 0xd8c8ff); });
    halo(G, 0, v + 0.38, 0.03, 1.7, [0.22, 0.15, 0.34]); halo(G, 0, MANOR_OVERLAY_Y, 1.0, 2.2, [0.09, 0.06, 0.14], 0.8);
  },
};
function cloth(S, d, base, trim, v, H){
  const W = d.w, n = 6;
  S.box(0, v + H / 2 + 0.05, 0.12, W + 0.3, 0.07, 0.07, rgb(GOLD));
  for(let i = 0; i < n; i++){ const u = -W / 2 + W * (i + 0.5) / n, edge = i === 0 || i === n - 1, L = H - Math.abs(i - (n - 1) / 2) * 0.09;
    S.box(u, v + H / 2 - L / 2, 0.07 + (i % 2) * 0.035, W / n, L, 0.05, rgb(edge ? trim : base, (i % 2 ? 0.8 : 1.05) * (edge ? 0.8 : 1))); }
  /* 館の紋(菱形)。文字は使わない */
  S.box(0, v + 0.25, 0.115, 0.42, 0.42, 0.05, rgb(trim), Math.PI / 4); S.box(0, v + 0.25, 0.125, 0.24, 0.24, 0.05, rgb(base, 0.7), Math.PI / 4);
}

/* ---- 床 ---- */
/* 色は、紺・黒の敵の服と、赤い予兆の印のどちらとも離す(広い敷物の地は灰みの砂色、主の間の赤は暗く沈める) */
const RUG = { runner: [0x4e2a2e, 0x8a7044, 0x3e2428], carpet: [0x4a3034, 0x86703f, 0x6a5c4e], royal: [0x471522, 0x9a7c46, 0x35101a] };
/* 織り模様: 菱形の格子と、中央の大きな紋。敷物の面のすぐ上に平たく置く */
function lozenge(S, x, y, z, a, b, col){ S.quad([x - a, y, z], [x, y, z + b], [x + a, y, z], [x, y, z - b], col); }
function rug(S, q, order, rnd){
  const [main, trim, inner] = RUG[q.kind], w = q.x1 - q.x0, l = q.z1 - q.z0;
  /* 帯: 外の房 → 金の線 → 地 → 金の線 → 内の地。帯の境で割り、中は 1m ごとに擦り切れの濃淡 */
  const cuts = [0, 0.14, 0.28, 0.62, 0.72], cols = [main, trim, main, trim, inner];
  const axis = L => { const s = new Set(); cuts.forEach(c => { if(c < L / 2){ s.add(c); s.add(L - c); } }); const m = cuts[4], k = Math.max(1, Math.round((L - m * 2) / 1.0));
    for(let i = 1; i < k; i++) s.add(m + (L - m * 2) * i / k); return [...s].sort((a, b) => a - b); };
  const U = axis(w), V = axis(l), wear = U.map(() => V.map(() => 1 - rnd() * 0.30 * (1.15 - order)));
  const y = MANOR_FLOOR_Y + (q.kind === 'carpet' ? 0.012 : 0.018);
  const path = (u, v) => order < 0.9 ? 1 - 0.22 * Math.exp(-Math.pow((w < l ? u - w / 2 : v - l / 2) / 0.9, 2)) : 1;   // よく歩かれた筋
  for(let i = 0; i < U.length - 1; i++) for(let j = 0; j < V.length - 1; j++){
    const mu = (U[i] + U[i + 1]) / 2, mv = (V[j] + V[j + 1]) / 2, e = Math.min(mu, w - mu, mv, l - mv);
    let b = 0; while(b < 4 && e > cuts[b + 1]) b++;
    const C = (a, c) => rgb(cols[b], wear[a][c] * path(U[a], V[c]));
    S.quad([q.x0 + U[i], y, q.z0 + V[j]], [q.x0 + U[i], y, q.z0 + V[j + 1]], [q.x0 + U[i + 1], y, q.z0 + V[j + 1]], [q.x0 + U[i + 1], y, q.z0 + V[j]], [C(i, j), C(i, j + 1), C(i + 1, j + 1), C(i + 1, j)]);
  }
  const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, yp = y + 0.004;
  if(q.kind === 'carpet'){
    const iw = w - 2.4, il = l - 2.4, nu = Math.max(1, Math.round(iw / 1.7)), nv = Math.max(1, Math.round(il / 1.7)), R = Math.min(w, l) * 0.27;
    for(let i = 0; i <= nu; i++) for(let j = 0; j <= nv; j++){
      const x = cx - iw / 2 + iw * i / nu, z = cz - il / 2 + il * j / nv;
      if(Math.abs(x - cx) / (R * 1.5) + Math.abs(z - cz) / R < 1.12 || rnd() < 0.10 * (1 - order)) continue;     // 中央の紋の下と、すり切れた所は抜く
      lozenge(S, x, yp, z, 0.30, 0.30, rgb(0x4a3034, 0.9)); lozenge(S, x, yp + 0.003, z, 0.15, 0.15, rgb(0x86703f, 0.8));
    }
    [[1.5, 1, 0x86703f, 0.8], [1.42, 0.92, 0x4a3034, 1], [1.12, 0.70, 0x86703f, 0.7], [1.04, 0.63, 0x5a4c44, 1], [0.5, 0.3, 0x4a3034, 1]].forEach(([a, b, c, k], i) => lozenge(S, cx, yp + i * 0.003, cz, R * a, R * b, rgb(c, k)));
  } else {
    const along = l >= w, L = along ? l : w, n = Math.max(1, Math.round((L - 2) / 1.8)), s = Math.min(w, l) * 0.13;
    for(let i = 0; i <= n; i++){ const t = -L / 2 + 1 + (L - 2) * i / n; lozenge(S, cx + (along ? 0 : t), yp, cz + (along ? t : 0), s, s, rgb(trim, 0.62)); lozenge(S, cx + (along ? 0 : t), yp + 0.003, cz + (along ? t : 0), s * 0.55, s * 0.55, rgb(main, 0.9)); }
  }
}
/* 壁ぎわの暗がり(床と壁が接している所に影が溜まる)と、戦う部屋の中央の明かり */
function floorShade(G, room, spec){
  const y = MANOR_OVERLAY_Y - 0.004, D = spec.arena ? 2.4 : 1.7, dark = spec.arena ? 0.50 : 0.62, A = [0, 0, 0, dark], B = [0, 0, 0, 0];
  for(const s of ['N', 'S', 'W', 'E']) for(const [a, b] of wallSpans(room, s)){
    const f = s === 'N' ? { x: 0, z: room.z1 - 0.35, nx: 0, nz: -1 } : s === 'S' ? { x: 0, z: room.z0 + 0.35, nx: 0, nz: 1 } : s === 'W' ? { x: room.x0 + 0.35, z: 0, nx: 1, nz: 0 } : { x: room.x1 - 0.35, z: 0, nx: -1, nz: 0 };
    const sg = s === 'N' || s === 'S' ? f.nz : -f.nx, u0 = Math.min(a * sg, b * sg), u1 = Math.max(a * sg, b * sg);
    G.frame(f).quad([u0, y, 0], [u0, y, D], [u1, y, D], [u1, y, 0], [A, B, B, A]);
  }
  G.frame(null);
  if(spec.arena){
    const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2, r = Math.min(room.x1 - room.x0, room.z1 - room.z0) * 0.62;
    const cold = room.id[0] === 'b';
    halo(G, cx, y, cz, r, cold ? [0.050, 0.042, 0.075] : [0.085, 0.062, 0.040], 1);
  }
}

/* 1 部屋の飾りを作る。extra(S, G) で部屋に固有の物(本・食器など)を足せる */
export function makeManorRoomDecor(room, blockers, extra){
  const spec = MANOR_DECOR[room.id];
  if(!spec) return [];
  const M = manorDecorMaterials(), S = new Pile(false), G = new Pile(true), rnd = decorRng(room.id.length * 977 + Math.round(room.x0 * 13 + room.z0 * 7) + 100000);
  floorShade(G, room, spec);
  (spec.rug || []).forEach(q => rug(S, q, spec.order, rnd));
  manorWallDecor(room, blockers).forEach(d => { S.frame(d); G.frame(d); DRAW[d.kind](S, G, d, rnd); });
  S.frame(null); G.frame(null);
  if(extra) extra(S, G, rnd, { rgb, glow, halo });
  const out = [S.mesh(M.solid, 'manorDecor:' + room.id), G.mesh(M.glaze, 'manorGlaze:' + room.id)].filter(Boolean);
  return out;
}

/* 館の正面(前庭から見る南の壁)。窓はどれも暗い: 硝子は夜空をわずかに返すだけで、内からの灯りは無い */
export function makeManorFacade(x0, x1, z, h){
  const S = new Pile(false), rnd = decorRng(40961), stone = rgb(0x5a5260), dark = rgb(0x14161f);
  S.frame({ x: 0, z, nx: 0, nz: 1 });
  S.box((x0 + x1) / 2, 0.35, 0.08, x1 - x0, 0.7, 0.3, rgb(0x4a4450)); S.box((x0 + x1) / 2, h - 0.15, 0.12, x1 - x0, 0.36, 0.4, stone); S.box((x0 + x1) / 2, 3.55, 0.06, x1 - x0, 0.16, 0.2, rgb(0x4a4450));
  for(let x = x0 + 1; x <= x1 - 0.9; x += 5){
    if(Math.abs(x) > 3.4) S.box(x, h / 2, 0.09, 0.6, h, 0.28, stone);
    const u = x + 2.5; if(u > x1 - 1.5) continue;
    for(const [v, H] of [[1.95, 1.9], [5.0, 1.8]]){
      if(v < 3 && Math.abs(u) < 4.6) continue;                     // 玄関の扉の前は空ける
      S.box(u, v, 0.03, 1.7, H + 0.3, 0.14, stone); S.box(u, v, 0.05, 1.4, H, 0.14, dark);
      S.box(u - 0.33, v + H * 0.22, 0.055, 0.5, H * 0.34, 0.14, rgb(0x232c40));                 // 夜空の映り込み
      S.box(u, v, 0.08, 0.08, H, 0.14, rgb(0x2e2822)); S.box(u, v + 0.1, 0.08, 1.4, 0.07, 0.14, rgb(0x2e2822));
      const hang = rnd() < 0.35 ? 0.13 : 0;
      [-1, 1].forEach(s => S.box(u + s * 1.12, v - Math.abs(hang), 0.08, 0.5, H + 0.1, 0.1, rgb(0x34303a), s > 0 ? hang : 0));   // 鎧戸。所々で蝶番が落ちている
    }
  }
  for(let k = 0; k < 150; k++){                                        // 蔦。角と付け柱の脇を這い上がる
    const base = [x0 + 1.6, x0 + 11.8, 6.6, x1 - 2.2][k % 4], q = rnd(), v = q * q * h * 0.95, w = 0.22 + rnd() * 0.3;
    S.box(base + (rnd() - 0.5) * (2.6 - q * 1.6), v, 0.24 + rnd() * 0.06, w, w * 0.8, 0.06, rgb([0x24382a, 0x2c4430, 0x1c2c22][k % 3]), rnd() * 3);
  }
  [-3.9, 3.9].forEach(u => { S.box(u, 2.2, 0.3, 0.3, 0.5, 0.3, rgb(0x2a2a30)); S.box(u, 2.2, 0.31, 0.2, 0.34, 0.3, rgb(0x4a4a44)); });    // 火の消えた角灯
  S.frame(null);
  return S.mesh(manorDecorMaterials().solid, 'manorFacade');
}

/* 棚の面に本を詰める。face: 棚の手前の面の枠、W = 棚の幅、rows = 段の高さ */
export function booksOnShelf(S, rnd, face, W, rows, gapChance){
  S.frame(face);
  for(const v of rows){
    S.box(0, v - 0.03, 0.03, W - 0.06, 0.05, 0.12, rgb(WOOD));
    let u = -W / 2 + 0.1;
    while(u < W / 2 - 0.12){
      const t = 0.06 + rnd() * 0.07, h = 0.3 + rnd() * 0.16;
      if(rnd() > (gapChance || 0.12)) S.box(u + t / 2, v + h / 2, 0.02 + rnd() * 0.02, t * 0.92, h, 0.1, rgb([0x6a3432, 0x3f4a62, 0x4a5a42, 0x7a6238, 0x54405a, 0x6a5a48][Math.floor(rnd() * 6)], 1.15 + rnd() * 0.55), rnd() < 0.06 ? 0.16 : 0);
      u += t;
    }
  }
  S.frame(null);
}

/* 影の中でも形が読める下限。館の動かない物の Material に、自分の色のわずかな照り返しを持たせる
   (明るさの設定・空の光は変えないので、キャラクターの見え方は変わらない) */
export function liftManorShadows(roots, k){
  const done = new Set(); let n = 0;
  roots.forEach(root => root.traverse(o => {
    if(!o.isMesh || o.isInstancedMesh || !o.material || o.userData.noShadowLift) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if(done.has(m)) return; done.add(m);
      if(!m.isMeshStandardMaterial || m.transparent || m.userData.shadowLift || m.userData.csUniforms || m.vertexColors) return;
      if(m.emissiveMap || m.emissive.r + m.emissive.g + m.emissive.b > 0.001) return;   // 光る物はそのまま
      m.userData.shadowLift = true;
      if(m.map){ m.emissive.setRGB(k, k, k); m.emissiveMap = m.map; } else { m.emissive.copy(m.color).multiplyScalar(k * 1.6); m.emissive.r += 0.010; m.emissive.g += 0.009; m.emissive.b += 0.012; }   // 黒に近い色の家具・階段も形が残る
      m.emissiveIntensity = 1; m.needsUpdate = true; n++;
    });
  }));
  return n;
}
