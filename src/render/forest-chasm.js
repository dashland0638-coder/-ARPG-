/* 森の道を横切る谷と、落ちた橋(GXR-005-6)。配置は core/mansion-forest.js FOREST_CHASMS。見た目だけ(当たりは pits と walls) */
import * as THREE from 'three';
import { FOREST_CHASMS, FOREST_DECK_HALF, makeForestRng } from '../core/mansion-forest.js';

/* 穴の空いた地面。size 四方の板から holes の矩形を抜く。UV は 1 枚の板の時と同じ */
export function groundWithHoles(size, holes){
  const h = size / 2, cuts = k => [...new Set([-h, h, ...holes.flatMap(q => k === 'x' ? [q.x0, q.x1] : [q.z0, q.z1])])].sort((a, b) => a - b);
  const xs = cuts('x'), zs = cuts('z'), p = [], u = [], n = [];
  for(let i = 0; i < xs.length - 1; i++) for(let k = 0; k < zs.length - 1; k++){
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[k], z1 = zs[k + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if(holes.some(q => cx > q.x0 && cx < q.x1 && cz > q.z0 && cz < q.z1)) continue;
    for(const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]){ p.push(x, 0, z); n.push(0, 1, 0); u.push((x + h) / size, (h - z) / size); }
  }
  return geo(p, n, null, u);
}
function geo(p, n, c, u){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  if(n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  if(c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  if(u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  if(!n) g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const DEPTH = 9;
/* 谷の壁。縁は明るい土と石、下ほど暗く沈む。底は霧に溶ける暗さ */
function cliffs(c, rnd){
  const p = [], col = [], rows = [0, 0.5, 1.6, 3.4, 6, DEPTH];
  const tone = y => { const k = Math.min(1, y / 5.5), m = 1 - k; return [0.055 + 0.30 * m * m, 0.050 + 0.255 * m * m, 0.050 + 0.20 * m * m]; };
  const wall = (ax, az, bx, bz, nx, nz) => {
    const len = Math.hypot(bx - ax, bz - az), N = Math.max(2, Math.round(len / 1.1)), g = [];
    for(let r = 0; r < rows.length; r++){ g.push([]);
      for(let i = 0; i <= N; i++){
        const t = i / N, out = r === 0 ? 0 : (0.1 + rnd() * 0.5) * Math.min(1, r * 0.6);   // 縁は地面の切り口にそろえ、下は奥へえぐれる
        g[r].push([ax + (bx - ax) * t - nx * out, -rows[r], az + (bz - az) * t - nz * out]);
      } }
    for(let r = 0; r < rows.length - 1; r++) for(let i = 0; i < N; i++){
      const a = g[r][i], b = g[r + 1][i], d = g[r][i + 1], e = g[r + 1][i + 1], j = 0.82 + rnd() * 0.36;
      for(const v of [a, b, e, a, e, d]){ p.push(...v); col.push(...tone(-v[1]).map(q => q * j)); }
    }
  };
  wall(c.x0, c.z1, c.x0, c.z0, 1, 0); wall(c.x1, c.z0, c.x1, c.z1, -1, 0);
  wall(c.x0, c.z0, c.x1, c.z0, 0, 1); wall(c.x1, c.z1, c.x0, c.z1, 0, -1);
  for(const [x, z] of [[c.x0 - 1, c.z0 - 1], [c.x0 - 1, c.z1 + 1], [c.x1 + 1, c.z1 + 1], [c.x0 - 1, c.z0 - 1], [c.x1 + 1, c.z1 + 1], [c.x1 + 1, c.z0 - 1]]){ p.push(x, -DEPTH, z); col.push(0.02, 0.022, 0.03); }
  return { p, col };
}
/* 箱を 1 つ足す。rot は y・z・x の順の傾き */
function box(o, x, y, z, w, h, d, tone, ry = 0, rz = 0, rx = 0){
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YZX')).setPosition(x, y, z));
  const P = g.attributes.position;
  for(let i = 0; i < P.count; i++){ const y0 = P.getY(i), k = Math.max(0.12, 1 + Math.min(0, y0) / 5); o.p.push(P.getX(i), y0, P.getZ(i)); o.col.push(tone[0] * k, tone[1] * k, tone[2] * k); }
  g.dispose();
}
const WOOD = [0.40, 0.31, 0.20], STONE = [0.42, 0.42, 0.39];
function decks(c, rnd){
  const o = { p: [], col: [] }, H = FOREST_DECK_HALF, t = (b, k) => b.map(v => v * k);
  for(const d of c.decks){
    const w = d.x1 - d.x0, cx = (d.x0 + d.x1) / 2, onNear = Math.abs(d.x0 - c.x0) < 0.01, onFar = Math.abs(d.x1 - c.x1) < 0.01;
    const torn = [!onNear, !onFar];   // 切れた端(x0 側・x1 側)
    if(d.kind === 'wood'){
      // 桁の上に、道を横切る踏み板。切れた端の板は折れて長さがそろわない
      const n = Math.round(w / 0.36);
      for(let i = 0; i < n; i++){
        const x = d.x0 + (i + 0.5) * w / n, end = (torn[0] && i === 0) || (torn[1] && i === n - 1);
        box(o, x, -0.05, c.z + (rnd() - 0.5) * 0.12, w / n - 0.04, 0.12, H * 2 + 0.3 - (end ? 0.5 * rnd() : 0), t(WOOD, 0.82 + rnd() * 0.36), (rnd() - 0.5) * (end ? 0.12 : 0.03));
      }
      for(const s of [-1, 1]) box(o, cx, -0.26, c.z + s * H * 0.72, w, 0.3, 0.26, t(WOOD, 0.6));
      const ex = torn[1] ? d.x1 : d.x0, dir = torn[1] ? 1 : -1;
      box(o, ex + dir * 0.12, -0.62, c.z + 0.8, 0.14, 1.2, 0.3, t(WOOD, 0.75), 0.2, dir * 0.28);     // 垂れ下がった板
      box(o, ex + dir * 0.10, -0.5, c.z - 0.9, 0.14, 0.9, 0.28, t(WOOD, 0.9), -0.2, dir * 0.4);
      const bx = torn[1] ? d.x0 : d.x1;
      for(const s of [-1, 1]){
        box(o, bx, 0.5, c.z + s * (H + 0.12), 0.2, 1.3, 0.2, t(WOOD, 0.95), 0, dir * 0.03);           // 岸の親柱
        box(o, (bx + ex) / 2, 0.78, c.z + s * (H + 0.12), w, 0.09, 0.09, t(WOOD, 0.85), 0, -dir * 0.16);  // 手すりの残り
      }
    } else {
      const pier = torn[0] && torn[1], tall = pier ? DEPTH : 1.5;
      box(o, cx, -tall / 2 - 0.2, c.z, w - 0.24, tall, H * 2 - 0.1, t(STONE, 0.72));
      const nx = Math.max(1, Math.round(w / 0.95)), nz = 4;
      for(let i = 0; i < nx; i++) for(let k = 0; k < nz; k++)
        box(o, d.x0 + (i + 0.5) * w / nx, -0.11 - rnd() * 0.03, c.z - H + (k + 0.5) * H * 2 / nz, w / nx - 0.04, 0.26, H * 2 / nz - 0.04, t(STONE, 0.86 + rnd() * 0.34));
      for(const s of [-1, 1]) if(pier || rnd() < 0.8) box(o, cx + (rnd() - 0.5) * 0.4, 0.2, c.z + s * (H + 0.02), Math.min(w * 0.7, 1.2), 0.44, 0.34, t(STONE, 0.95), rnd() * 0.1);   // 欄干の残り
    }
  }
  return o;
}
let mat = null;
export function forestChasmMaterial(){
  if(!mat) mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, side: THREE.DoubleSide });
  return mat;
}
/* 谷ごとに 1 メッシュ(壁・底・橋を溶接) */
export function makeForestChasms(){
  return FOREST_CHASMS.map((c, i) => {
    const rnd = makeForestRng(9100 + i), a = cliffs(c, rnd), b = decks(c, rnd);
    const m = new THREE.Mesh(geo(a.p.concat(b.p), null, a.col.concat(b.col)), forestChasmMaterial());
    m.name = 'forestChasm:' + c.id; m.receiveShadow = true; m.castShadow = false;
    return m;
  });
}
