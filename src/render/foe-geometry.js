/* ENEMY-VISUAL-UNIFY-001: 敵・ボスの箱の部品を、同じ大きさの「角を面取りした箱」へ置き換える。
   形(幅・高さ・奥行き・中心)は変えない。角の 12 本の稜に細い面(面取り)と 8 隅の三角を足すだけ(三角形 12 → 44)。
   面取りの面の法線は隣り合う 2 つの面の法線の間を補間するので、稜に柔らかい光が乗り、箱の硬い角が丸く見える。
   輪郭線の殻は chamferShellGeometry(面取りの細い面を持たない 6 面だけ)にして、輪郭の見え方を元の箱と同じにする(foe-shading.js)。THREE はここで import する(render の他の部品と同じ) */
import * as THREE from 'three';

export const FOE_BEVEL = Object.freeze({
  frac: 0.16,     // 面取りの幅 = 一番短い辺 × frac
  max: 0.06,      // 面取りの幅の上限(m)。大きな箱(ボスの胴)が丸くなりすぎない
  minSide: 0.025, // これより薄い箱(板・紐)は置き換えない(面取りが潰れる)
});

/* 面取りの幅(純粋関数。unit テスト用) */
export function bevelFor(w, h, d){
  const m = Math.min(w, h, d);
  if(!(m >= FOE_BEVEL.minSide)) return 0;
  return Math.min(FOE_BEVEL.max, m * FOE_BEVEL.frac);
}

/* 面取りした箱の頂点・法線(純粋関数。非 index の三角形の並び)。r = 0 なら普通の箱と同じ 12 枚 */
export function chamferBoxArrays(w, h, d, r){
  const a = w / 2, b = h / 2, c = d / 2;
  const P = [], N = [], UV = [];
  // UV は頂点の法線の向いた面(BoxGeometry と同じく面ごと)へ投げる: 内側に縮めた面の 2 つの軸で 0..1。
  // 稜と隅の頂点も法線の向いた面の端(0 か 1)になるので、面取りの細い面は両隣の面の端を繋ぐだけ(模様は伸びない)
  const span = [Math.max(1e-6, w - 2 * r), Math.max(1e-6, h - 2 * r), Math.max(1e-6, d - 2 * r)];
  const uvOf = (p, n) => {
    const ax = n[0] !== 0 ? 0 : (n[1] !== 0 ? 1 : 2);
    const [, j, k] = [[0, 2, 1], [1, 0, 2], [2, 0, 1]][ax];
    const s = n[ax] > 0 ? 1 : -1;
    const u = p[j] / span[j] + 0.5, v = p[k] / span[k] + 0.5;
    // BoxGeometry と同じ向き(±x: u は z を反転/そのまま、±y: v を反転/そのまま、±z: u は x をそのまま/反転)
    if(ax === 1) return [u, s > 0 ? 1 - v : v];
    if(ax === 2) return [s > 0 ? u : 1 - u, v];
    return [s > 0 ? 1 - u : u, v];
  };
  const tri = (p0, n0, p1, n1, p2, n2) => { P.push(...p0, ...p1, ...p2); N.push(...n0, ...n1, ...n2); UV.push(...uvOf(p0, n0), ...uvOf(p1, n1), ...uvOf(p2, n2)); };
  const quad = (p0, n0, p1, n1, p2, n2, p3, n3) => { tri(p0, n0, p1, n1, p2, n2); tri(p0, n0, p2, n2, p3, n3); };
  // 6 つの面(内側に r だけ縮めた四角)。軸 ax の向き s の面
  const axes = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  const ext = [a, b, c];
  const pt = (ax, s, u, v) => { const p = [0, 0, 0]; const [i, j, k] = axes[ax]; p[i] = s * ext[i]; p[j] = u; p[k] = v; return p; };
  const nrm = (ax, s) => { const n = [0, 0, 0]; n[axes[ax][0]] = s; return n; };
  for(let ax = 0; ax < 3; ax++){
    const [, j, k] = axes[ax];
    const U = ext[j] - r, V = ext[k] - r;
    for(const s of [1, -1]){
      const n = nrm(ax, s);
      const p00 = pt(ax, s, -U, -V), p10 = pt(ax, s, U, -V), p11 = pt(ax, s, U, V), p01 = pt(ax, s, -U, V);
      if(s > 0) quad(p00, n, p10, n, p11, n, p01, n); else quad(p00, n, p01, n, p11, n, p10, n);
    }
  }
  if(r > 0){
    // 12 本の稜: 2 つの軸 i, j の符号 si, sj、もう 1 つの軸 k に沿う細い四角
    for(let i = 0; i < 3; i++) for(let j = i + 1; j < 3; j++){
      const k = 3 - i - j;
      for(const si of [1, -1]) for(const sj of [1, -1]){
        const ni = [0, 0, 0]; ni[i] = si;
        const nj = [0, 0, 0]; nj[j] = sj;
        const mk = (onI, z) => {   // onI: 面 i の側の端 / 面 j の側の端
          const p = [0, 0, 0];
          p[i] = si * (onI ? ext[i] : ext[i] - r);
          p[j] = sj * (onI ? ext[j] - r : ext[j]);
          p[k] = z;
          return p;
        };
        const K = ext[k] - r;
        const p0 = mk(true, -K), p1 = mk(true, K), p2 = mk(false, K), p3 = mk(false, -K);
        // 外向きの巻き: 面 i から面 j へ回る向きと k の向きで決まる
        const cr = (si * sj) * ((j - i === 1) ? 1 : -1);
        if(cr > 0) quad(p0, ni, p3, nj, p2, nj, p1, ni); else quad(p0, ni, p1, ni, p2, nj, p3, nj);
      }
    }
    // 8 隅の三角
    for(const sx of [1, -1]) for(const sy of [1, -1]) for(const sz of [1, -1]){
      const px = [sx * a, sy * (b - r), sz * (c - r)], nx = [sx, 0, 0];
      const py = [sx * (a - r), sy * b, sz * (c - r)], ny = [0, sy, 0];
      const pz = [sx * (a - r), sy * (b - r), sz * c], nz = [0, 0, sz];
      if(sx * sy * sz > 0) tri(px, nx, py, ny, pz, nz); else tri(px, nx, pz, nz, py, ny);
    }
  }
  return { position: P, normal: N, uv: UV };
}

const _cache = new Map();

/* 同じ大きさの面取りした箱(大きさごとに 1 つを共有)。置き換えない大きさなら null */
export function chamferBoxGeometry(w, h, d){
  const r = bevelFor(w, h, d);
  if(!(r > 0)) return null;
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`;
  let g = _cache.get(key);
  if(g) return g;
  const { position, normal, uv } = chamferBoxArrays(w, h, d, r);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  // UV は面ごと(ボスの石・金属のテクスチャと凹凸の地図が、6 面とも元の箱と同じ広がりで乗る)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData.foeChamfer = true;
  _cache.set(key, g);
  return g;
}

const _shellCache = new Map();
/* 輪郭線の殻(addOutline: 法線方向に押し出して裏面を描く)用。面取りした箱の内側の 6 面だけ(三角形 12)。
   元の箱の殻は稜で法線が割れて「大きな面の縁だけに出る線」だった。面取りの細い面ごと押し出すと稜が繋がって
   全部の箱に閉じた線が出る(輪郭の付け方が変わる)ので、細い面を抜いて元と同じ割れ方にする。
   面は面取りの幅だけ内側に縮むので、殻の角が丸めた本体の角から飛び出さない(線の端は角で面取りの幅だけ短くなる) */
export function chamferShellGeometry(w, h, d){
  const r = bevelFor(w, h, d);
  if(!(r > 0)) return null;
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`;
  let g = _shellCache.get(key);
  if(g) return g;
  const { position, normal, uv } = chamferBoxArrays(w, h, d, r);
  const n = 12 * 9;   // 最初の 12 枚が 6 つの面(chamferBoxArrays の並び)
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position.slice(0, n), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal.slice(0, n), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.slice(0, n / 9 * 6), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData.foeChamferShell = true;
  _shellCache.set(key, g);
  return g;
}

/* 箱の Geometry が、作られたままの中心・大きさか(translate / scale されていないか) */
export function isPlainBox(geo){
  if(!geo || geo.type !== 'BoxGeometry' || !geo.parameters) return false;
  const { width: w, height: h, depth: d } = geo.parameters;
  if(!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox, e = 1e-4;
  return Math.abs(bb.min.x + w / 2) < e && Math.abs(bb.max.x - w / 2) < e &&
         Math.abs(bb.min.y + h / 2) < e && Math.abs(bb.max.y - h / 2) < e &&
         Math.abs(bb.min.z + d / 2) < e && Math.abs(bb.max.z - d / 2) < e;
}

/* 丸い部品(球・円柱・円錐)の分割が粗くて面が見える物を、同じ形(同じ引数)で分割だけ細かくする。
   角張った意図の物(分割 4 以下の円錐・角柱、小さな目の粒)は今のまま。三角形の増え方は計測で確かめる */
export const FOE_SMOOTH = Object.freeze({
  sphere:   { minW: 6, maxW: 11, minR: 0.07, mul: 1.6, capW: 16, capH: 12 },
  cylinder: { minS: 5, maxS: 9, minR: 0.04, to: 12 },
  cone:     { minS: 5, maxS: 9, minR: 0.05, to: 12 },
});

/* 置き換える引数(純粋関数。null = 置き換えない)。引数は THREE の各 Geometry の parameters と同じ名前 */
export function smoothParams(type, p){
  if(!p) return null;
  if(type === 'SphereGeometry'){
    const S = FOE_SMOOTH.sphere;
    if(!(p.widthSegments >= S.minW && p.widthSegments <= S.maxW && p.radius >= S.minR)) return null;
    return { ...p, widthSegments: Math.min(S.capW, Math.round(p.widthSegments * S.mul)), heightSegments: Math.min(S.capH, Math.max(p.heightSegments, Math.round(p.heightSegments * S.mul))) };
  }
  if(type === 'CylinderGeometry'){
    const S = FOE_SMOOTH.cylinder;
    if(!(p.radialSegments >= S.minS && p.radialSegments <= S.maxS && Math.max(p.radiusTop, p.radiusBottom) >= S.minR)) return null;
    return { ...p, radialSegments: S.to };
  }
  if(type === 'ConeGeometry'){
    const S = FOE_SMOOTH.cone;
    if(!(p.radialSegments >= S.minS && p.radialSegments <= S.maxS && p.radius >= S.minR)) return null;
    return { ...p, radialSegments: S.to };
  }
  return null;
}

function buildRound(type, p){
  if(type === 'SphereGeometry') return new THREE.SphereGeometry(p.radius, p.widthSegments, p.heightSegments, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
  if(type === 'CylinderGeometry') return new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, p.radialSegments, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength);
  if(type === 'ConeGeometry') return new THREE.ConeGeometry(p.radius, p.height, p.radialSegments, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength);
  return null;
}

const _roundCache = new Map();
/* 細かくした丸い部品(引数ごとに 1 つを共有)。作られたままでない(translate / rotate / scale された)物・対象外は null */
export function smoothRoundGeometry(geo){
  if(!geo || !geo.parameters) return null;
  const np = smoothParams(geo.type, geo.parameters);
  if(!np) return null;
  const key = geo.type + JSON.stringify(geo.parameters);
  if(_roundCache.has(key)) {
    const hit = _roundCache.get(key);
    return hit && sameBounds(geo, hit.ref) ? hit.geo : null;
  }
  const ref = buildRound(geo.type, geo.parameters);   // 作られたままの形(位置の比較用)
  ref.computeBoundingBox();
  const g = buildRound(geo.type, np);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.foeSmooth = true;
  const hit = { ref, geo: g };
  _roundCache.set(key, hit);
  return sameBounds(geo, ref) ? g : null;
}

/* 作られたままか: 外接の箱に加え、頂点の並び(同じ引数なら同じ順)も比べる。
   偶数の分割の円錐・先細りの円柱を 180° 返した物は外接の箱が同じなので、頂点で見分ける */
function sameBounds(geo, ref){
  if(!geo.boundingBox) geo.computeBoundingBox();
  const pa = geo.attributes && geo.attributes.position, pb = ref.attributes.position;
  if(!pa || pa.count !== pb.count) return false;
  for(let i = 0; i < pa.count; i++){
    if(Math.abs(pa.getX(i) - pb.getX(i)) > 1e-4 || Math.abs(pa.getY(i) - pb.getY(i)) > 1e-4 || Math.abs(pa.getZ(i) - pb.getZ(i)) > 1e-4) return false;
  }
  const a = geo.boundingBox, b = ref.boundingBox, e = 1e-4;
  return Math.abs(a.min.x - b.min.x) < e && Math.abs(a.min.y - b.min.y) < e && Math.abs(a.min.z - b.min.z) < e &&
         Math.abs(a.max.x - b.max.x) < e && Math.abs(a.max.y - b.max.y) < e && Math.abs(a.max.z - b.max.z) < e;
}
