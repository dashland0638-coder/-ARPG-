/* ROAD-ENEMY-DESIGN-001: 敵の造形の部品(純粋関数。three だけに依存し、ゲームの共有の変数には触らない)。
   箱・球・円錐の組み合わせから抜け出すための、たった一つの基本形 ―― 「背骨に沿って、楕円の断面を積んだ形」(sweptForm)。
   背骨の点と断面の半径(横・縦)を変えるだけで、胴(胸が深く腰が細い)・首・脚(関節で曲がる)・角(反って細くなる)・牙・
   尾・鰭・葉(とても平たい断面)まで同じ作りで作れる。断面は背骨の点の間を Catmull-Rom で滑らかに補い、端は丸める / 尖らせる / 平らに閉じる。
   法線は面から計算する(滑らかな陰影)。UV は u = 断面の周、v = 背骨の長さ(テクスチャ・素材の差し込みと同じ作法)。

   小さく動かない部品は weldForms で 1 つに溶接して共有する(描画の回数を増やさない)。
   どの関数も新しい Geometry を返すだけなので、呼ぶ側(legacy/parts/19-foe-redesign.js)が種類ごとに 1 回だけ作ってキャッシュする */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Catmull-Rom(一様)。a,b,c,d は同じ長さの数の配列。t は 0..1(b → c) */
export function catmull(a, b, c, d, t){
  const t2 = t * t, t3 = t2 * t;
  return b.map((_, i) => 0.5 * ((2 * b[i]) + (-a[i] + c[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t2 + (-a[i] + 3 * b[i] - 3 * c[i] + d[i]) * t3));
}

/* 背骨の点・断面を滑らかに補って stations 個に(純粋関数)。点は [x,y,z, rx, ry] */
export function resampleSpine(pts, stations){
  const n = pts.length;
  if(n < 2) return pts.slice();
  if(!(stations > n)) return pts.map(p => p.slice());
  // 背骨の長さに比例して点を配る(短い区間に点が固まらない)
  const seg = [];
  let total = 0;
  for(let i = 0; i < n - 1; i++){
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) || 1e-6;
    seg.push(l); total += l;
  }
  const out = [];
  for(let k = 0; k < stations; k++){
    let s = total * k / (stations - 1);
    let i = 0;
    while(i < n - 2 && s > seg[i]){ s -= seg[i]; i++; }
    const t = Math.min(1, s / seg[i]);
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    const p = catmull(a, b, c, d, t);
    p[3] = Math.max(0, p[3]); p[4] = Math.max(0, p[4]);
    out.push(p);
  }
  return out;
}

const _v = (x, y, z) => new THREE.Vector3(x, y, z);

/* 背骨に沿った形。
   opts.pts      [[x,y,z, rx, ry], ...] 背骨の点と、その点の断面の半径(rx: 横 / ry: 縦。ry を省くと rx と同じ)
   opts.radial   断面の点の数(既定 8)
   opts.stations 背骨の点を補った後の数(既定: 点の数 × 3、最大 24)
   opts.up       断面の「縦」の向きの手掛かり(既定 [0,1,0]。背骨が縦に走る脚などは [0,0,1])
   opts.start / opts.end  端の閉じ方 'round'(丸く) / 'point'(尖る) / 'flat'(平ら) / 'open'(閉じない)。既定 'round'
   opts.squash   断面の下側だけを平らにする割合 0..1(腹・足の裏)。既定 0
   opts.twist    背骨に沿ったねじれ(ラジアン、端から端まで) */
export function sweptForm(opts){
  const o = Object.assign({ radial: 8, up: [0, 1, 0], start: 'round', end: 'round', squash: 0, twist: 0 }, opts || {});
  const raw = (o.pts || []).map(p => [p[0], p[1], p[2], p[3], p[4] == null ? p[3] : p[4]]);
  if(raw.length < 2) return new THREE.BufferGeometry();
  const stations = o.stations || Math.min(24, raw.length * 3);
  const P = resampleSpine(raw, Math.max(raw.length, stations));
  const R = Math.max(3, o.radial | 0);
  const pos = [], uv = [], idx = [];
  const up0 = _v(o.up[0], o.up[1], o.up[2]).normalize();
  const tangents = P.map((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const t = _v(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return t.lengthSq() > 1e-12 ? t.normalize() : _v(0, 0, 1);
  });
  // 断面の向き: 縦(N)は up を接線に直交させた物。隣の断面の N を引き継いで、ねじれの飛びを防ぐ
  let prevN = null;
  const frames = tangents.map((T) => {
    let N = prevN ? prevN.clone() : up0.clone();
    N.sub(T.clone().multiplyScalar(N.dot(T)));
    if(N.lengthSq() < 1e-8){
      N = Math.abs(T.y) < 0.9 ? _v(0, 1, 0) : _v(0, 0, 1);
      N.sub(T.clone().multiplyScalar(N.dot(T)));
    }
    N.normalize();
    prevN = N;
    const B = new THREE.Vector3().crossVectors(N, T).normalize();   // 横
    return { T, N, B };
  });
  const ringAt = (p, F, sx, sy, shift, k) => {
    const tw = o.twist * k;
    for(let j = 0; j <= R; j++){
      const a = (j / R) * Math.PI * 2 + tw;
      const ca = Math.cos(a);
      let sa = Math.sin(a);
      if(sa < 0) sa *= (1 - o.squash);
      const x = p[0] + F.B.x * ca * sx + F.N.x * sa * sy + F.T.x * shift;
      const y = p[1] + F.B.y * ca * sx + F.N.y * sa * sy + F.T.y * shift;
      const z = p[2] + F.B.z * ca * sx + F.N.z * sa * sy + F.T.z * shift;
      pos.push(x, y, z);
      uv.push(j / R, k);
    }
  };
  const rings = [];
  const addRing = (p, F, sx, sy, shift, k) => { rings.push(pos.length / 3); ringAt(p, F, sx, sy, shift, k); };
  const capRings = (which) => {
    const i = which === 'start' ? 0 : P.length - 1;
    const p = P[i], F = frames[i];
    const dir = which === 'start' ? -1 : 1;
    const mode = which === 'start' ? o.start : o.end;
    const r = Math.max(p[3], p[4]);
    if(mode === 'round'){
      // 半球に近い 2 段(端の断面の大きさの 0.8 / 0.45、背骨の向きへ半径の 0.45 / 0.8)
      return [[0.8, 0.45 * r * dir], [0.45, 0.8 * r * dir]].map(([s, sh]) => ({ p, F, sx: p[3] * s, sy: p[4] * s, shift: sh }));
    }
    return [];
  };
  const startCap = capRings('start').reverse();
  startCap.forEach(c => addRing(c.p, c.F, c.sx, c.sy, c.shift, 0));
  P.forEach((p, i) => addRing(p, frames[i], p[3], p[4], 0, i / (P.length - 1)));
  capRings('end').forEach(c => addRing(c.p, c.F, c.sx, c.sy, c.shift, 1));
  for(let r = 0; r < rings.length - 1; r++){
    const a0 = rings[r], b0 = rings[r + 1];
    for(let j = 0; j < R; j++){
      const a = a0 + j, b = a0 + j + 1, c = b0 + j + 1, d = b0 + j;
      idx.push(a, b, d, b, c, d);
    }
  }
  const tip = (which) => {
    const mode = which === 'start' ? o.start : o.end;
    if(mode === 'open') return;
    const ring = which === 'start' ? rings[0] : rings[rings.length - 1];
    const i = which === 'start' ? 0 : P.length - 1;
    const p = P[i], F = frames[i];
    const dir = which === 'start' ? -1 : 1;
    const r = Math.max(p[3], p[4]);
    let shift = 0;
    if(mode === 'round') shift = r * dir;
    else if(mode === 'point') shift = Math.max(r * 2.2, 0.01) * dir;
    const c = pos.length / 3;
    pos.push(p[0] + F.T.x * shift, p[1] + F.T.y * shift, p[2] + F.T.z * shift);
    uv.push(0.5, which === 'start' ? 0 : 1);
    for(let j = 0; j < R; j++){
      if(which === 'start') idx.push(c, ring + j + 1, ring + j);
      else idx.push(c, ring + j, ring + j + 1);
    }
  };
  tip('start'); tip('end');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.foeForm = true;
  return g;
}

/* 平たい刃の形(葉・鰭・耳・羽・甲殻の板)。長さ len・幅 width・厚み thick。
   bend: 長さ方向の反り(先が +y へ)、cup: 幅方向の窪み(縁が +y へ)。根元が原点、先が +z */
export function bladeForm(opts){
  const o = Object.assign({ len: 0.5, width: 0.2, thick: 0.02, bend: 0, cup: 0, segL: 6, segW: 4, tipW: 0, widest: 0.4 }, opts || {});
  const pos = [], uv = [], idx = [];
  const L = o.segL, W = o.segW;
  const widthAt = t => {   // 根元 0 → 一番広い所 widest → 先(tipW)
    const w = t < o.widest ? Math.sin((t / o.widest) * Math.PI / 2) : Math.cos(((t - o.widest) / (1 - o.widest)) * Math.PI / 2);
    return Math.max(o.tipW, w * (1 - o.tipW) + o.tipW * (t > o.widest ? 1 : 0)) * o.width / 2 + 0.003;
  };
  for(const side of [1, -1]){
    const base = pos.length / 3;
    for(let i = 0; i <= L; i++){
      const t = i / L;
      const hw = widthAt(t);
      for(let j = 0; j <= W; j++){
        const s = (j / W) * 2 - 1;
        const x = s * hw;
        const z = t * o.len;
        const y = o.bend * t * t * o.len + o.cup * s * s * hw + side * o.thick / 2 * (1 - s * s) * (1 - t * 0.7);
        pos.push(x, y, z);
        uv.push(j / W, t);
      }
    }
    for(let i = 0; i < L; i++) for(let j = 0; j < W; j++){
      const a = base + i * (W + 1) + j, b = a + 1, c = a + W + 2, d = a + W + 1;
      if(side > 0) idx.push(a, d, b, b, d, c); else idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.foeForm = true;
  return g;
}

/* 角・牙・爪・棘: 根元の半径 r0 から先へ細くなり、curl だけ反る(根元が原点、先は +y が既定の向き)。
   curl は [x 方向の反り, z 方向の反り]。spiral を与えると、巻き角(大角の羊の角)になる */
export function hornForm(opts){
  const o = Object.assign({ len: 0.4, r0: 0.05, curl: [0, 0.3], radial: 7, steps: 6, spiral: 0, flat: 1 }, opts || {});
  const pts = [];
  for(let i = 0; i <= o.steps; i++){
    const t = i / o.steps;
    let x, y, z;
    if(o.spiral){
      // 巻き角: 根元から外へ回りながら前へ下りる螺旋(半径は先へ向けて少しずつ縮む)
      const a = t * o.spiral;
      const rad = o.len * 0.42 * (1 - t * 0.35);
      x = t * o.len * 0.35;
      y = Math.sin(a) * rad;
      z = (1 - Math.cos(a)) * rad * -1;
    } else {
      x = o.curl[0] * t * t * o.len;
      y = t * o.len;
      z = o.curl[1] * t * t * o.len;
    }
    const r = o.r0 * Math.pow(1 - t, 0.85) + 0.004;
    pts.push([x, y, z, r, r * o.flat]);
  }
  return sweptForm({ pts, radial: o.radial, start: 'flat', end: 'point', up: o.spiral ? [1, 0, 0] : [0, 0, 1], stations: o.steps * 2 + 2 });
}

/* 位置・回転・大きさを付けて複製した Geometry をまとめて 1 つに(全部 index 付き・同じ属性に揃える)。
   parts: [[geo, x, y, z, rx, ry, rz, sx, sy, sz, order], ...](order は回転の順。既定 'XYZ') */
export function weldForms(parts){
  const e = new THREE.Euler(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const list = parts.map(([geo, x, y, z, rx, ry, rz, sx, sy, sz, order]) => {
    let c = geo.clone();
    if(!c.index) c = c.toNonIndexed();
    if(!c.attributes.uv){
      c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    }
    ['color', 'uv2', 'tangent', 'skinIndex', 'skinWeight'].forEach(a => { if(c.attributes[a]) c.deleteAttribute(a); });
    if(!c.attributes.normal) c.computeVertexNormals();
    e.set(rx || 0, ry || 0, rz || 0, order || 'XYZ');
    q.setFromEuler(e);
    m4.compose(_v(x || 0, y || 0, z || 0), q, _v(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz));
    c.applyMatrix4(m4);
    if(!c.index){
      const n = c.attributes.position.count;
      c.setIndex(Array.from({ length: n }, (_, i) => i));
    }
    return c;
  });
  const g = mergeGeometries(list, false) || new THREE.BufferGeometry();
  list.forEach(c => c.dispose());
  g.computeBoundingSphere();
  g.userData.foeForm = true;
  return g;
}

/* 三角形の数(計測用) */
export function triCount(geo){
  if(!geo || !geo.attributes || !geo.attributes.position) return 0;
  return (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
}
