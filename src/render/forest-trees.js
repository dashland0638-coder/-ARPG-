/* 森の木の描画(ENVIRONMENT-FIX-001)。core/mansion-forest.js の木の配置を、区画ごとの InstancedMesh で描く。

   以前は木 1 本ごとに Group + 幹・葉の 2 メッシュを作り、形(CylinderGeometry / ConeGeometry)も 1 本ごとに新しく作っていた
   (森の洋館の外の森だけで 500 を超えるメッシュ・1000 を超える形)。ここでは:
   ・形は樅(幹と葉)1・枯れ木 1 の 2 つだけを共有し(岩は makeForestRocks の 1 つ)、大きさは各木の行列(拡大)で変える。
     枯れ木だけは葉の無い枝の形(bare)を使う(GXR-005-1)
   ・葉の色(3 段 × 木の種類)はインスタンスの色で持つ(材質は 1 つ)
   ・区画(TILE m 四方)ごとに 1 つ(枯れ木がある区画は 2 つ)の InstancedMesh にまとめ、視錐台カリングを区画単位で効かせる
   ・影は落とさない(以前と同じ)。点光源は使わない

   返す: { objects: [InstancedMesh...], count: 木の数, dispose() } */
import * as THREE from 'three';

const TILE = 22;
// 葉の色: pine(穏やかな森)/ dark(森の奥)/ dead(枯れた木 = 灰褐色の細い円錐)
const LEAF_TONES = {
  pine: [0x2a5a34, 0x31653b, 0x386e42],
  dark: [0x1a3a26, 0x1f4229, 0x173322],
  dead: [0x3a342c, 0x332e27, 0x2c2822],
};

/* 樅の葉: 垂れた枝の段を 4 つ重ねる。段の縁は長短の枝先で刻み、枝先を明るく、幹の側と下を暗く塗る(形 1 つ・70 三角形・74 頂点。
   頂点は段の中で共有する: 森は約 500 本あり、1 本 306 頂点の版では森の描画時間が 1.4〜1.6 倍に延びた)。
   以前の円錐 1 つと同じ箱(半径 1・高さ 1・中心が原点)に収まるので、配置の表はそのまま使える */
function build(tris){
  const g = new THREE.BufferGeometry(), p = [], c = [];
  for(const [P, C] of tris) for(let i = 0; i < 3; i++){ p.push(...P[i]); c.push(...C[i]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
const grey = k => [k, k, k];
function firGeometry(){
  const p = [], c = [], ix = [], tiers = [[1.0, -0.5, -0.02, 9], [0.80, -0.27, 0.18, 8], [0.58, -0.03, 0.36, 7], [0.36, 0.17, 0.5, 6]];
  const put = (v, col) => { p.push(...v); c.push(...col); return p.length / 3 - 1; };
  tiers.forEach(([r, y0, y1, n], t) => {
    const top = put([0, y1, 0], grey(0.6 + t * 0.12)), first = top + 1;
    for(let i = 0; i < n * 2; i++){
      const a = (i / (n * 2) + t * 0.13) * Math.PI * 2, tip = i % 2 === 0, w = ((i * 7 + t * 5) % 5) / 5;
      const R = r * (tip ? 0.86 + w * 0.14 : 0.62), y = y0 + (tip ? -0.035 * w : 0.075);
      put([Math.cos(a) * R, y, Math.sin(a) * R], grey(tip ? 1.18 : 0.72));
    }
    for(let i = 0; i < n * 2; i++) ix.push(top, first + (i + 1) % (n * 2), first + i);
  });
  /* 上の段から先に描く(俯瞰では上の段が手前。下の段・幹の隠れる画素を塗らずに済む) */
  ix.reverse(); for(let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]];
  trunkInto(put, ix, 0.115, 0.05, 0.1, [2.1, 0.78, 1.0]);
  return indexed(p, c, ix);
}
/* 幹も同じ形の中に入れる(1 区画の木が 1 回で描ける)。葉の色を掛けて茶になる色を頂点に持つ。
   根元は箱の下(-0.92)まで伸ばす: 木ごとに丈の比が違っても必ず地面に届き、余りは地面の下に隠れる */
function trunkInto(put, ix, r0, r1, yTop, col){
  let base = -1;
  for(let i = 0; i < 5; i++){
    const a = i / 5 * Math.PI * 2, k = 0.8 + (i % 2) * 0.35, C = col.map(q => q * k);
    const lo = put([Math.cos(a) * r0, -0.92, Math.sin(a) * r0], C); put([Math.cos(a) * r1, yTop, Math.sin(a) * r1], C);
    if(base < 0) base = lo;
  }
  for(let i = 0; i < 5; i++){ const A = base + i * 2, B = base + ((i + 1) % 5) * 2; ix.push(A, A + 1, B, B, A + 1, B + 1); }
}
function indexed(p, c, ix){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
/* 枯れ木: 葉の無い枝。細い三角の枝を螺旋に出す(同じ箱に収める) */
function bareGeometry(){
  const p = [], c = [], ix = [], put = (v, col) => { p.push(...v); c.push(...col); return p.length / 3 - 1; };
  const limb = (a, b, w, k) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[2]) || 1, sx = -d[2] / L * w, sz = d[0] / L * w;
    const q = [[a[0] + sx, a[1], a[2] + sz], [a[0] - sx, a[1], a[2] - sz], [a[0], a[1] + w * 1.6, a[2]]].map(v => put(v, grey(k))), tip = put(b, grey(k * 1.3));
    for(let i = 0; i < 3; i++) ix.push(q[i], q[(i + 1) % 3], tip);
  };
  for(let i = 0; i < 11; i++){ const a = i * 2.4, y = -0.42 + i * 0.066, r = 1 - i * 0.065, m = [Math.cos(a) * r * 0.55, y + 0.10, Math.sin(a) * r * 0.55];
    limb([0, y, 0], [Math.cos(a) * r, y + 0.16, Math.sin(a) * r], 0.055, 0.85); limb(m, [Math.cos(a + 0.6) * r * 0.85, y + 0.24, Math.sin(a + 0.6) * r * 0.85], 0.035, 0.95); }
  trunkInto(put, ix, 0.12, 0.012, 0.5, [1, 1, 1]);
  return indexed(p, c, ix);
}
/* 岩: 角を崩した 20 面体を 1 回割り、上を向いた面に苔を置く */
function mossRockGeometry(){
  const src = new THREE.IcosahedronGeometry(1, 1), P = src.attributes.position, v = i => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = 0.86 + 0.2 * Math.abs(Math.sin(x * 5.1 + y * 3.7 + z * 4.3)); return [x * k * 1.05, y * k * 0.86, z * k]; };
  const T = [];
  for(let i = 0; i < P.count; i += 3){
    const A = v(i), B = v(i + 1), C = v(i + 2), up = ((B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]));
    const L = Math.hypot((B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), up, (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) || 1;
    const col = up / L > 0.55 ? [0.22, 0.30, 0.15] : [0.34, 0.33, 0.32].map(q => q * (0.85 + 0.3 * ((i * 37) % 10) / 10));
    T.push([[A, B, C], [col, col, col]]);
  }
  src.dispose();
  return build(T);
}

/* ---- 道と下草 ---- */
let pathMat = null, tuftMat = null;
/* 道のむら(64×64 の乱数、線形補間・繰り返し)。画素ごとに乱数を計算し直すより、読むだけの方が軽い */
function pathNoiseTexture(){
  const n = 64, d = new Uint8Array(n * n * 4); let s = 20261228;
  for(let i = 0; i < n * n; i++){ s = (s * 1664525 + 1013904223) >>> 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = s >>> 24; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/* 土の道。縁は草へ溶ける(頂点の濃さ × 画素ごとのむら)。同じ高さに重なる帯なので、濃さは重ねず画素の捨て方(ディザ)で出す */
export function forestPathMaterial(){
  if(pathMat) return pathMat;
  pathMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  pathMat.userData.noWorldSurface = pathMat.userData.shadowLift = true;
  const noise = pathNoiseTexture();
  pathMat.onBeforeCompile = s => {
    s.uniforms.uPathNoise = { value: noise };
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aEdge;\nvarying float vEdge;\nvarying vec2 vPw;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vEdge = aEdge; vPw = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float vEdge;
varying vec2 vPw;
uniform sampler2D uPathNoise;
float fpN( vec2 p ){ return texture2D( uPathNoise, p / 64.0 ).r; }
void main() {`).replace('#include <map_fragment>', `{
  float big = fpN( vPw * 0.55 ), mid = fpN( vPw * 2.3 + 9.0 ), fine = fpN( vPw * 11.0 );
  float e = vEdge + ( big - 0.5 ) * 0.42 + ( mid - 0.5 ) * 0.30 + ( fine - 0.5 ) * 0.22;   // 1 = 道の芯、0 = 縁
  if( e < 0.20 ) discard;
  vec3 earth = mix( vec3( 0.105, 0.078, 0.052 ), vec3( 0.235, 0.178, 0.120 ), mid * 0.55 + big * 0.45 );
  earth = mix( vec3( 0.060, 0.072, 0.040 ), earth, smoothstep( 0.20, 0.46, e ) );                       // 縁は土と草が混ざる
  earth *= 0.86 + 0.28 * fine;
  earth = mix( earth, vec3( 0.30, 0.28, 0.25 ), step( 0.80, fine ) * step( 0.62, mid ) * 0.6 );         // 小石
  earth *= 1.0 - 0.32 * smoothstep( 0.10, 0.0, abs( abs( vEdge - 0.72 ) - 0.0 ) ) * ( 0.4 + 0.6 * big ); // 二筋の轍
  diffuseColor.rgb = earth;
}`);
  };
  pathMat.customProgramCacheKey = () => 'forest-path-2';
  return pathMat;
}
/* 頂点ではなく、道の折れ線への近さから縁の濃さを決める(帯と円が重なる所も同じ値になる)。lines: [{pts, w}]、clearings: [{x, z, r}] */
export function paintForestPath(geo, lines, clearings){
  /* 帯は幅いっぱいの大きな三角形なので、縁の濃さを頂点で持てるように細かく割る */
  const P = geo.attributes.position, out = [], cut = (a, b, c, d) => {
    const l = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), m = (p, q) => [(p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2], ab = l(a, b), bc = l(b, c), ca = l(c, a), M = Math.max(ab, bc, ca);
    if(M < 1.3 || d > 12){ out.push(a, b, c); return; }
    if(M === ab){ const q = m(a, b); cut(a, q, c, d + 1); cut(q, b, c, d + 1); } else if(M === bc){ const q = m(b, c); cut(a, b, q, d + 1); cut(a, q, c, d + 1); } else { const q = m(c, a); cut(a, b, q, d + 1); cut(q, b, c, d + 1); }
  };
  const g3 = i => [P.getX(i), P.getY(i), P.getZ(i)];
  for(let i = 0; i < P.count; i += 3) cut(g3(i), g3(i + 1), g3(i + 2), 0);
  const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const edge = out.map(([x, , z]) => { let e = -1;
    for(const L of lines) for(let i = 0; i < L.pts.length - 1; i++) e = Math.max(e, 1 - seg(x, z, L.pts[i], L.pts[i + 1]) / (L.w * 1.25));
    for(const c of clearings) e = Math.max(e, Math.min(1, 1.5 * (1 - Math.hypot(x - c.x, z - c.z) / c.r)));
    return e; });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.map(() => [0, 1, 0]).flat(), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.map(q => [q[0], q[2]]).flat(), 2));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.computeBoundingSphere();
  return geo;
}
export function forestTuftMaterial(){
  if(!tuftMat) tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, side: THREE.DoubleSide });
  return tuftMat;
}
/* 下草。1 房 = 根元から広がる 6 枚の細い葉。法線は上向き(地面と同じ明るさになり、黒い板に見えない) */
export function makeForestTufts(tufts){
  if(!tufts.length) return null;
  const p = [], n = [], c = [];
  tufts.forEach((t, k) => {
    const x0 = t.x + t.jx, z0 = t.z + t.jz, tone = 0.8 + ((k * 31) % 10) / 22, dry = k % 7 === 0;
    for(let b = 0; b < 6; b++){
      const a = t.a + b * 1.05, h = t.h * (0.65 + ((k * 13 + b * 7) % 10) / 22), sp = t.w * (0.35 + (b % 3) * 0.12), w = 0.035 + t.w * 0.05, ca = Math.cos(a), sa = Math.sin(a);
      p.push(x0 - sa * w, 0, z0 + ca * w, x0 + sa * w, 0, z0 - ca * w, x0 + ca * sp, h, z0 + sa * sp);
      const root = dry ? [0.10, 0.085, 0.045] : [0.045, 0.085, 0.040], tip = dry ? [0.34, 0.29, 0.16] : [0.17, 0.30, 0.13];
      c.push(...root.map(q => q * tone), ...root.map(q => q * tone), ...tip.map(q => q * tone));
      for(let i = 0; i < 3; i++) n.push(0, 1, 0);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeBoundingSphere();
  return g;
}

let shared = null;
function sharedAssets(){
  if(shared) return shared;
  const leaf = firGeometry();                     // 中心が原点(半径・高さは拡大)
  const bare = bareGeometry();
  const rock = mossRockGeometry();
  shared = {
    leaf, bare, rock,
    rockMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }),
    leafMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true, emissive: 0x040906 }),
  };
  return shared;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

/* trees: core/mansion-forest.js の木の配列。opts.name = 区画の名前の頭 */
export function makeForestTrees(trees, opts){
  opts = opts || {};
  const A = sharedAssets();
  const tiles = new Map();
  for(const t of trees){
    const key = Math.floor(t.x / TILE) + ',' + Math.floor(t.z / TILE);
    if(!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(t);
  }
  const objects = [];
  for(const [key, list] of tiles){
    const nBare = list.filter(t => t.kind === 'dead').length;
    const leaves = list.length > nBare ? new THREE.InstancedMesh(A.leaf, A.leafMat, list.length - nBare) : null;
    const bares = nBare ? new THREE.InstancedMesh(A.bare, A.leafMat, nBare) : null;
    let iL = 0, iB = 0;
    list.forEach(t => {
      _q.setFromAxisAngle(_up, t.rot || 0);
      /* 葉は幹の途中から始める(以前は幹の先に円錐が載り、棒の上の傘に見えた)。先端の高さは変えない */
      const dead = t.kind === 'dead', im = dead ? bares : leaves, j = dead ? iB++ : iL++, top = t.h + t.ch * 0.96, low = t.h * (dead ? 0.35 : 0.42);
      _m.compose(_p.set(t.x, (top + low) / 2, t.z), _q, _s.set(t.r * (dead ? 1.5 : 1.22), top - low, t.r * (dead ? 1.5 : 1.22)));
      im.setMatrixAt(j, _m);
      const tones = LEAF_TONES[t.kind] || LEAF_TONES.pine;
      im.setColorAt(j, _c.setHex(tones[(t.tone | 0) % tones.length]));
    });
    for(const im of [leaves, bares].filter(Boolean)){
      im.instanceMatrix.needsUpdate = true;
      if(im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();        // 区画の範囲(カリングを区画単位で効かせる)
      im.castShadow = false; im.receiveShadow = false;
      im.name = (opts.name || 'forest') + ':' + key;
      im.userData.forestTrees = true;
      im.userData.noOutline = true;
      objects.push(im);
    }
  }
  return {
    objects,
    count: trees.length,
    // 区画ごとのインスタンスの容れ物だけを捨てる(共有の形・材質は残す。次に森を建てる時にそのまま使う)
    dispose(){ objects.forEach(o => o.dispose && o.dispose()); },
  };
}

/* 道端の岩。rocks = [{x, z, s(大きさ), rx, ry, rz}]。区画ごとに 1 つの InstancedMesh(以前は岩 1 つごとに形を作っていた) */
const _e = new THREE.Euler();
export function makeForestRocks(rocks, opts){
  opts = opts || {};
  const A = sharedAssets();
  const tiles = new Map();
  for(const r of rocks){
    const key = Math.floor(r.x / TILE) + ',' + Math.floor(r.z / TILE);
    if(!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(r);
  }
  const objects = [];
  for(const [key, list] of tiles){
    const im = new THREE.InstancedMesh(A.rock, A.rockMat, list.length);
    list.forEach((r, i) => {
      _q.setFromEuler(_e.set(r.rx || 0, r.ry || 0, r.rz || 0));
      _m.compose(_p.set(r.x, (r.y !== undefined ? r.y : r.s * 0.4), r.z), _q, _s.set(r.s, r.s, r.s));
      im.setMatrixAt(i, _m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = false; im.receiveShadow = true;
    im.name = (opts.name || 'forestRocks') + ':' + key;
    objects.push(im);
  }
  return { objects, count: rocks.length, dispose(){ objects.forEach(o => o.dispose && o.dispose()); } };
}

/* 共有の形・材質(事前準備・破棄しない一覧に載せる時用) */
export function forestTreeSharedAssets(){ return sharedAssets(); }
