/* GXR-005-3: 幽霊船の飾りを描く(置き場所と意味は core/ship-decor.js)。
   部屋ごとに 1 つへまとめる。区画(gsCell)の鍵を持たせ、今いる部屋と見える隣だけを描く。
     solid  頂点の色で塗り分ける 1 つの Material(影の側でも板の形が読める下限つき)
     mark   床の肌・汚れ・灯だまり。光の計算をしない半透明。怪異の予兆の輪より下・先に描く
     lamp   吊り灯(部屋ごとに 1 つの InstancedMesh)。船の揺れに合わせて揺れる
   点光源・画像は足さない。当たり判定にも触れない。 */
import * as THREE from 'three';
import { Pile, rgb } from './manor-decor.js';
import { decorRooms, ribs, portholes, wallProps, wallFace, wallRuns, hangingLamps, lampSwing, rollcallStands, PROP_W } from '../core/ship-decor.js';

const Y = 0.08, MARK = Y + 0.012, H = 1.15, RIB_H = 2.2;
const OAK = 0x6e543a, DARK = 0x3d2f24, PALE = 0x927a58, IRON = 0x5c6068, ROPE = 0x9a8660, CLOTH = 0x7f8a8e;
/* 深部へ下りるほど、木が冷えて湿った色になる */
const WET = [[1, 1, 1], [0.92, 0.94, 1.0], [0.70, 0.90, 1.12], [0.62, 0.86, 1.2]];
const A = (hex, k, a) => [...rgb(hex, k), a];

let mats = null;
export function shipDecorMaterials(){
  if(mats) return mats;
  const solid = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  solid.userData.noWorldSurface = true;
  solid.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.13;'); };
  solid.customProgramCacheKey = () => 'shipLift';
  mats = {
    solid,
    mark: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
  };
  return mats;
}

function flat(G, x0, z0, x1, z1, y, col){ G.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], col); }
function disc(G, x, z, r, y, hex, a, sq){
  const N = 12, at = i => { const t = i / N * Math.PI * 2; return [x + Math.cos(t) * r, y, z - Math.sin(t) * r * (sq || 1)]; }, C = A(hex, 1, a), E = A(hex, 1, 0);
  for(let i = 0; i < N; i++) G.quad([x, y, z], [x, y, z], at(i), at(i + 1), [C, C, E, E]);
}
function ring(G, x, z, r, w, y, col, gap, rnd){
  const N = 40; for(let i = 0; i < N; i++){ if(rnd() < gap) continue; const p = (k, q) => { const t = k / N * Math.PI * 2; return [x + Math.cos(t) * q, y, z - Math.sin(t) * q]; }; G.quad(p(i, r), p(i, r + w), p(i + 1, r + w), p(i + 1, r), col); }
}

/* 床の肌: 船の前後(z)に走る板。継ぎ目・色の違う板・壁ぎわの暗がり・人の歩いた筋 */
function floorGrain(G, r, rnd){
  const c = r.stage, y = Y + 0.005, seam = 0x040406;
  for(let x = r.x0; x < r.x1 - 0.1; x += 0.95) for(let z = r.z0 - rnd() * 4; z < r.z1;){
    const w = 3 + rnd() * 4, a = Math.max(r.z0, z), b = Math.min(r.z1, z + w - 0.05), e = Math.min(r.x1, x + 0.95), k = rnd();
    if(b > a){
      flat(G, x, a, x + 0.04, b, y, A(seam, 1, 0.5)); if(b < r.z1) flat(G, x, b, e, b + 0.05, y, A(seam, 1, 0.5));
      if(k < 0.55) flat(G, x + 0.04, a, e, b, y, k < 0.3 ? A(0x050608, 1, 0.12 + rnd() * 0.2) : A(c >= 2 ? 0x6f9ab0 : 0xc09a6c, 1, 0.05 + rnd() * 0.07));
      for(let q = 0; q < 2; q++){ const u = x + 0.12 + rnd() * 0.7, l = (b - a) * (0.3 + rnd() * 0.5), o = a + rnd() * (b - a - l); if(u < e - 0.03) flat(G, u, o, u + 0.022, o + l, y, A(0x050406, 1, 0.2 + rnd() * 0.12)); }   // 木目
    }
    z += w;
  }
  const D = A(0x020204, 1, 0.6), E = A(0x020204, 1, 0), m = r.cor || r.x1 - r.x0 < 8 ? 0.7 : 1.7;
  G.quad([r.x0, MARK, r.z0], [r.x0, MARK, r.z1], [r.x0 + m, MARK, r.z1], [r.x0 + m, MARK, r.z0], [D, D, E, E]);
  G.quad([r.x1 - m, MARK, r.z0], [r.x1 - m, MARK, r.z1], [r.x1, MARK, r.z1], [r.x1, MARK, r.z0], [E, E, D, D]);
  if(r.outside) return;
  G.quad([r.x0, MARK, r.z1 - m], [r.x0, MARK, r.z1], [r.x1, MARK, r.z1], [r.x1, MARK, r.z1 - m], [E, D, D, E]);
  G.quad([r.x0, MARK, r.z0], [r.x0, MARK, r.z0 + m], [r.x1, MARK, r.z0 + m], [r.x1, MARK, r.z0], [D, E, E, D]);
}

function walls(S, L, r, rnd, tint){
  const T = (hex, k) => rgb(hex, k).map((v, i) => v * tint[i]);
  for(const side of ['S', 'N', 'W', 'E']){
    const f = wallFace(r, side), s = f.side === 'S' || f.side === 'E' ? 1 : -1;
    const at = t => s * t;   // 壁に沿った世界座標 → 面の u
    S.frame(f.vertical ? { x: f.line, z: 0, nx: f.nx, nz: 0 } : { x: 0, z: f.line, nx: 0, nz: f.nz });
    for(const [a, b] of wallRuns(r, side)){
      /* 外板 4 段。段ごとに途中で継ぐ */
      for(let j = 0; j < 4; j++) for(let t = a; t < b - 0.02;){ const w = Math.min(b - t, 2.4 + rnd() * 2.6); S.box(at(t + w / 2), Y + 0.13 + j * 0.265, 0.03, w - 0.03, 0.245, 0.06 + (j === 3 ? 0.03 : 0), T(OAK, 0.62 + rnd() * 0.3 - (j === 0 ? 0.2 : 0))); t += w; }
      S.box(at((a + b) / 2), H + 0.03, 0.04, b - a, 0.09, 0.2, T(PALE, 0.8));
    }
    if(!f.vertical) continue;
    ribs(r).filter(p => p.side === side).forEach(p => {
      const u = at(p.z);
      S.box(u, RIB_H / 2, 0.22, 0.3, RIB_H, 0.42, T(DARK, 1.35));
      S.box(u, RIB_H - 0.1, 0.72, 0.26, 0.24, 1.3, T(OAK, 0.95));                              // 折れ残った梁の端
      [0, 1, 2].forEach(k => S.box(u, RIB_H - 0.36 - k * 0.2, 0.52 - k * 0.12, 0.2, 0.22, 0.36 - k * 0.09, T(OAK, 0.72)));   // 曲がった受け木
      S.box(u, 0.62, 0.45, 0.07, 0.07, 0.04, T(IRON, 1.2)); S.box(u, 1.5, 0.45, 0.07, 0.07, 0.04, T(IRON, 1.2));
    });
    /* 舷窓。枠 8 辺、中は霧の空と、せり上がる海 */
    L.frame(S.f);
    portholes(r).filter(p => p.side === side).forEach(p => {
      const u = at(p.z), v = 0.7, R = 0.27, N = 10, pt = (i, q) => { const t = i / N * Math.PI * 2; return [u + Math.cos(t) * q, v + Math.sin(t) * q]; };
      const sky = p.sea >= 1 ? rgb(0x1d5a6c, 0.8) : rgb(0x9fc0cf, 0.9 - p.sea * 0.45), sea = rgb(0x1a5266, 0.75), line = v - R + 2 * R * p.sea, col = y => y < line ? sea : sky;
      for(let j = 0; j < 8; j++){ const y0 = v - R + 2 * R * j / 8, y1 = y0 + 2 * R / 8, w = y => Math.sqrt(Math.max(0, R * R - (y - v) * (y - v))); L.quad([u - w(y0), y0, 0.105], [u + w(y0), y0, 0.105], [u + w(y1), y1, 0.105], [u - w(y1), y1, 0.105], col((y0 + y1) / 2)); }
      for(let i = 0; i < N; i++){ const a = pt(i, R), b = pt(i + 1, R), c = pt(i + 1, R + 0.09), d = pt(i, R + 0.09); S.quad([d[0], d[1], 0.13], [c[0], c[1], 0.13], [b[0], b[1], 0.13], [a[0], a[1], 0.13], T(PALE, 1.15)); }
    });
    L.frame(null);
    wallProps(r).filter(p => p.side === side).forEach(p => prop(S, at(p.at), p, rnd, T));
  }
  S.frame(null);
}
function prop(S, u, p, rnd, T){
  const d = -p.drop, a = p.tilt, W = PROP_W[p.kind];
  if(p.kind === 'shelf'){
    [0.52, 0.94].forEach((y, k) => {
      S.box(u, y + d, 0.24, W, 0.05, 0.3, T(PALE, 0.95), a);
      for(let i = 0; i < 5; i++){ if((i + k) % 4 === 3) continue; const q = -W / 2 + 0.2 + i * 0.32, h = 0.13 + rnd() * 0.1; S.box(u + q, y + d + 0.03 + h / 2 + q * Math.tan(a), 0.24, 0.14, h, 0.14, T(i % 2 ? 0x8a7a5a : 0x5a7078, 1)); }
    });
  } else if(p.kind === 'hooks'){
    S.box(u, 1.06 + d, 0.12, W, 0.08, 0.06, T(PALE, 1), a);
    [-0.6, -0.1, 0.45].forEach((q, i) => { const h = 0.55 + rnd() * 0.15; S.box(u + q, 1.0 + d - h / 2 + q * Math.tan(a), 0.2, 0.32, h, 0.14, T([CLOTH, 0x4f5a68, 0x7a5a48][i], 0.9), a * 0.5); S.box(u + q, 0.98 + d + q * Math.tan(a), 0.22, 0.2, 0.12, 0.16, T([CLOTH, 0x4f5a68, 0x7a5a48][i], 1.1), a); });
  } else if(p.kind === 'bucket'){
    S.box(u, Y + 0.17, 0.32, 0.34, 0.34, 0.32, T(PALE, 0.85), a); S.box(u, Y + 0.28, 0.32, 0.37, 0.04, 0.35, T(IRON, 1.2), a); S.box(u, Y + 0.36, 0.32, 0.26, 0.02, 0.24, T(0x20404c, 1), a);
  } else if(p.kind === 'chest'){
    S.box(u, Y + 0.22, 0.33, W, 0.4, 0.5, T(OAK, 1.05), a * 0.4); S.box(u, Y + 0.46, 0.33, W + 0.05, 0.1, 0.54, T(PALE, 0.9), a * 0.6); [-0.35, 0.35].forEach(q => S.box(u + q, Y + 0.25, 0.34, 0.07, 0.5, 0.55, T(IRON, 1.1), a * 0.4));
  } else if(p.kind === 'coil'){
    for(let j = 0; j < 4; j++) for(let i = 0; i < 8; i++){ const t = i / 8 * Math.PI * 2; S.box(u + Math.cos(t) * 0.26, Y + 0.05 + j * 0.08, 0.33 + Math.sin(t) * 0.24, 0.2, 0.075, 0.1, T(ROPE, 0.75 + (i % 2) * 0.2)); }
  } else { S.box(u, 0.72, 0.2, 0.05, 1.3, 0.05, T(PALE, 1), 0.12 + a); S.box(u + 0.08, Y + 0.08, 0.24, 0.34, 0.16, 0.14, T(ROPE, 0.8)); }
}

/* 木箱: 今ある箱の上に、板の継ぎ目と縁木を重ねる。樽: 板と箍 */
function crate(S, c, rnd, T){
  const w = 1.2, h = c.h, e = 0.012, k = 0.8 + rnd() * 0.35;
  for(const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]){
    S.frame({ x: c.x + nx * (w / 2 + e), z: c.z + nz * (w / 2 + e), nx, nz });
    const n = Math.round(h / 0.3); for(let j = 0; j < n; j++) S.box(0, (j + 0.5) * h / n, 0.005, w - 0.04, h / n - 0.03, 0.02, T(OAK, k * (0.8 + rnd() * 0.25)));
    [-1, 1].forEach(s => S.box(s * (w / 2 - 0.08), h / 2, 0.03, 0.16, h, 0.05, T(PALE, k))); [0.08, h - 0.08].forEach(y => S.box(0, y, 0.03, w, 0.16, 0.05, T(PALE, k * 0.92)));
  }
  S.frame(null);
  for(let i = 0; i < 4; i++){ const x0 = c.x - w / 2 + i * w / 4 + 0.01, x1 = x0 + w / 4 - 0.03; S.quad([x0, h + e, c.z - w / 2], [x0, h + e, c.z + w / 2], [x1, h + e, c.z + w / 2], [x1, h + e, c.z - w / 2], T(PALE, k * (0.75 + rnd() * 0.3))); }
}
function barrel(S, b, rnd, T){
  const N = 10, k = 0.8 + rnd() * 0.3, Q = [[0, 0.43], [0.22, 0.5], [0.5, 0.54], [0.78, 0.5], [1.02, 0.43]], p = (i, y, r) => { const t = i / N * Math.PI * 2; return [b.x + Math.cos(t) * r, y, b.z - Math.sin(t) * r]; };
  for(let i = 0; i < N; i++){
    for(let j = 0; j < 4; j++) S.quad(p(i, Q[j][0], Q[j][1]), p(i + 1, Q[j][0], Q[j][1]), p(i + 1, Q[j + 1][0], Q[j + 1][1]), p(i, Q[j + 1][0], Q[j + 1][1]), T(OAK, k * (i % 2 ? 1.05 : 0.85)));
    [0.2, 0.74].forEach(y => S.quad(p(i, y, 0.525), p(i + 1, y, 0.525), p(i + 1, y + 0.08, 0.535), p(i, y + 0.08, 0.535), T(IRON, 1.15)));
    S.quad([b.x, 0.99, b.z], [b.x, 0.99, b.z], p(i, 1.0, 0.4), p(i + 1, 1.0, 0.4), T(PALE, k * 0.9));
  }
}

/* その部屋だけの床の跡 */
function traces(G, r, rnd){
  const y = MARK + 0.004, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, dark = a => A(0x030305, 1, a);
  const src = r.copyOf || r.id;
  if(src === 'gsHold'){ for(let i = 0; i < 5; i++){ const x = cx - 2.4 + i * 1.1 + rnd() * 0.4; flat(G, x, r.z0 + 4 + rnd() * 8, x + 0.07, r.z1 - 5 - rnd() * 8, y, A(0xd8b88c, 1, 0.10)); } }   // 荷を引きずった筋
  if(src === 'gsBilge') for(let i = 0; i < 16; i++) disc(G, r.x0 + 1 + rnd() * (r.x1 - r.x0 - 2), r.z0 + 1 + rnd() * (r.z1 - r.z0 - 2), 0.5 + rnd() * 1.1, y, 0x14301f, 0.4, 0.7);   // 苔と油
  if(src === 'gsCabin'){ const x0 = cx - 3.2, x1 = cx + 1.6, z0 = r.z0 + 2.6, z1 = r.z0 + 6.4, red = r.stage ? 0x24303c : 0x5c211c; flat(G, x0, z0, x1, z1, y, A(red, 1, 0.8)); [[0.18, 0.1], [0.42, 0.05]].forEach(([o, w]) => { const g = A(r.stage ? 0x5a7482 : 0xb08a4a, 1, 0.65); flat(G, x0 + o, z0 + o, x1 - o, z0 + o + w, y + 0.002, g); flat(G, x0 + o, z1 - o - w, x1 - o, z1 - o, y + 0.002, g); flat(G, x0 + o, z0 + o, x0 + o + w, z1 - o, y + 0.002, g); flat(G, x1 - o - w, z0 + o, x1 - o, z1 - o, y + 0.002, g); }); }
  if(r.id === 'xRollcall') rollcallStands().forEach(p => { disc(G, p.x, p.z, 0.5, y, 0xb9d4e0, 0.16); [-0.13, 0.13].forEach(o => flat(G, p.x - 0.17, p.z + o - 0.055, p.x + 0.17, p.z + o + 0.055, y + 0.002, dark(0.75))); });
  if(r.id === 'xAnchor'){ [1.6, 3.4, 5.6, 8.2].forEach((q, i) => ring(G, cx, cz, q, i ? 0.09 : 0.34, y, i ? A(0x9fc4d4, 1, 0.24) : dark(0.8), i ? 0.28 : 0, rnd)); for(let i = 0; i < 9; i++){ const t = i / 9 * Math.PI * 2 + 0.2, c = Math.cos(t), s = Math.sin(t), w = 0.05; G.quad([cx + c * 2 + s * w, y, cz - s * 2 + c * w], [cx + c * 2 - s * w, y, cz - s * 2 - c * w], [cx + c * 9.5 - s * w, y, cz - s * 9.5 - c * w], [cx + c * 9.5 + s * w, y, cz - s * 9.5 + c * w], A(0x9fc4d4, 1, 0.13)); } }
}

/* 吊り灯の形。原点は梁の端(綱の上端) */
let lampGeo = null;
function lampGeometry(){
  if(lampGeo) return lampGeo;
  const S = new Pile(false), side = (nx, nz) => { S.frame({ x: nx * 0.1, z: nz * 0.1, nx, nz }); S.box(0, -0.62, 0, 0.17, 0.24, 0.02, rgb(0xffffff)); [-0.1, 0.1].forEach(u => S.box(u, -0.62, 0.02, 0.03, 0.3, 0.04, rgb(IRON, 0.25))); [-0.48, -0.77].forEach(v => S.box(0, v, 0.02, 0.26, 0.05, 0.06, rgb(IRON, 0.3))); };
  [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(n => side(...n)); S.frame(null); S.box(0, -0.42, 0, 0.16, 0.06, 0.16, rgb(IRON, 0.3)); S.box(0, -0.2, 0, 0.025, 0.4, 0.025, rgb(ROPE, 0.4));
  lampGeo = S.mesh(null, 'x').geometry; return lampGeo;
}

/* crates: [{x, z, h}]、barrels: [{x, z}](当たりのある、今ある荷)。
   返り値: { meshes, lamps }。mesh.userData.shipRoom = 部屋の id */
export function makeShipDecor(crates, barrels, rnd){
  const M = shipDecorMaterials(), meshes = [], lamps = [], inR = (r, o) => o.x > r.x0 && o.x < r.x1 && o.z > r.z0 && o.z < r.z1;
  decorRooms().forEach(r => {
    const S = new Pile(false), G = new Pile(true), L = new Pile(false), tint = WET[r.stage], T = (hex, k) => rgb(hex, k).map((v, i) => v * tint[i]);
    floorGrain(G, r, rnd); traces(G, r, rnd);
    if(!r.outside) walls(S, L, r, rnd, tint);
    crates.filter(c => inR(r, c)).forEach(c => { crate(S, c, rnd, T); disc(G, c.x, c.z, 1.15, MARK + 0.002, 0x020203, 0.65); });
    barrels.filter(c => inR(r, c)).forEach(c => { barrel(S, c, rnd, T); disc(G, c.x, c.z, 0.9, MARK + 0.002, 0x020203, 0.65); });
    const H0 = hangingLamps(r);
    H0.filter(l => l.lit).forEach(l => disc(G, l.x, l.z, 2.1, MARK + 0.006, l.cold ? 0x5fa8c8 : 0xffa850, l.cold ? 0.17 : 0.2));
    [[S.mesh(M.solid, 'shipDecor:' + r.id), 0], [G.mesh(M.mark, 'shipMark:' + r.id), -2], [L.mesh(M.glow, 'shipPort:' + r.id), 0]].forEach(([m, o]) => { if(!m) return; m.renderOrder = o; m.userData.shipRoom = r.id; meshes.push(m); });
    if(H0.length){
      const m = new THREE.InstancedMesh(lampGeometry(), M.glow, H0.length); m.name = 'shipLamp:' + r.id; m.frustumCulled = false; m.castShadow = false; m.userData.noOutline = true; m.userData.shipRoom = r.id;
      const c = new THREE.Color(); H0.forEach((l, i) => m.setColorAt(i, l.lit ? c.setHex(l.cold ? 0x8fdcf4 : 0xffc070) : c.setHex(0x2a3238)));
      const e = { mesh: m, list: H0 }; lamps.push(e); swingLamps(e, 0); meshes.push(m);
    }
  });
  return { meshes, lamps };
}
const _m = new THREE.Matrix4();
export function swingLamps(e, t){
  e.list.forEach((l, i) => { _m.makeRotationZ(lampSwing(t, i, l.against)); _m.setPosition(l.x, RIB_H - 0.2, l.z); e.mesh.setMatrixAt(i, _m); });
  e.mesh.instanceMatrix.needsUpdate = true;
}
