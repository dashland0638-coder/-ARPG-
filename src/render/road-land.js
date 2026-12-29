/* 道の景色の部品(GXR-005-5)。形と材質だけを作る。配置・当たり・地形は 14-dungeon-road2.js と core/road-map.js が持つ。

   以前の道は、草 = 四角い板の十字、道 = 縁の揃った板の列、木 = 円錐、岩 = 箱、屋根 = 四角錐だった。
   ここでは同じ場所・同じ大きさのまま形だけを替える。どれも 1 種類 1 回の描画(InstancedMesh か 1 枚の帯)で済むように、
   色の濃淡は頂点の色で持つ。点光源・テクスチャの画像は使わない。 */
import * as THREE from 'three';

function finish(p, n, c, ix){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  if(ix) g.setIndex(ix);
  if(n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); else g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
const rnd = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

/* 草の株。根元が y=0、丈がおよそ 0.9(風の揺れは高さに比例するので、以前の板と同じ寸法にする)。
   法線は上向き(地面と同じ明るさになり、裏が黒い板に見えない) */
export const TUFTS = Object.freeze({
  moor: { blades: 11, spread: 0.42, width: 0.055, bend: 0.9, seed: 11 },   // 風になびく細い草
  fern: { blades: 7, spread: 0.55, width: 0.13, bend: 1.5, seed: 23 },     // 葉の広いシダ
  reed: { blades: 9, spread: 0.24, width: 0.05, bend: 0.35, seed: 37 },    // まっすぐな葦
  high: { blades: 12, spread: 0.40, width: 0.04, bend: 1.0, seed: 41 },    // 高原の枯れ草
});
export function tuftGeometry(kind){
  const T = TUFTS[kind], r = rnd(T.seed), p = [], n = [], c = [];
  for(let b = 0; b < T.blades; b++){
    const a = b / T.blades * Math.PI * 2 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), h = 0.55 + r() * 0.4, w = T.width * (0.8 + r() * 0.5);
    const d0 = T.spread * 0.25 * r(), d1 = d0 + T.spread * 0.35 * T.bend, d2 = d0 + T.spread * T.bend, k = 0.85 + r() * 0.3;
    const at = (d, y, s) => [ca * d - sa * s, y, sa * d + ca * s];
    const L0 = at(d0, 0, -w), R0 = at(d0, 0, w), L1 = at(d1, h * 0.62, -w * 0.75), R1 = at(d1, h * 0.62, w * 0.75), tip = at(d2, h, 0);
    [[L0, R0, L1], [R0, R1, L1], [L1, R1, tip]].forEach(t => t.forEach(v => {
      p.push(...v); n.push(0, 1, 0); const q = (0.42 + 0.78 * v[1] / 0.95) * k; c.push(q, q, q * 0.92); }));
  }
  return finish(p, n, c);
}

/* 広葉樹の樹冠: 大小の塊を寄せる。上は明るく、下は暗い。以前の球(半径 1)と同じ箱 */
export function crownGeometry(){
  const p = [], c = [];
  [[0, 0.12, 0, 0.74], [0.5, -0.1, 0.18, 0.5], [-0.46, -0.04, 0.26, 0.52], [0.05, -0.12, -0.5, 0.5], [-0.12, 0.5, -0.08, 0.46], [0.3, 0.34, 0.3, 0.4]].forEach(([x, y, z, r], b) => {
    const g = new THREE.IcosahedronGeometry(r, 1), P = g.attributes.position;
    for(let i = 0; i < P.count; i += 3){
      const tri = [0, 1, 2].map(k => { const X = P.getX(i + k), Y = P.getY(i + k), Z = P.getZ(i + k), w = 0.9 + 0.2 * Math.abs(Math.sin(X * 9 + Y * 7 + Z * 11 + b)); return [x + X * w, y + Y * w * 0.86, z + Z * w]; });
      const my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, q = (0.62 + 0.42 * (my + 0.7) / 1.5) * (0.92 + 0.16 * ((i / 3 * 7) % 5) / 5);
      tri.forEach(v => { p.push(...v); c.push(q, q, q * 0.9); });
    }
    g.dispose();
  });
  return finish(p, null, c);
}

/* 岩: 1×1×1 の箱に収まる、角の崩れた岩。上を向いた面に苔か草。当たりは箱なので、面は箱の縁から 1 割より内へ引かない */
export function craggyGeometry(moss){
  const src = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), P = src.attributes.position, p = [], c = [];
  const v = i => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), h = Math.sin(x * 23.1 + y * 17.7 + z * 31.3) * 0.5 + 0.5, h2 = Math.sin(x * 41 + y * 13 + z * 19 + 2) * 0.5 + 0.5;
    const e = (Math.abs(x) > 0.49) + (Math.abs(y) > 0.49) + (Math.abs(z) > 0.49), k = 1 - 0.05 * h - (e > 1 ? 0.07 + 0.05 * h2 : 0) - (y > 0.49 ? 0.04 * h2 : 0);
    return [x * k, y > 0 ? y * k : y, z * k]; };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for(let i = 0; i < P.count; i += 3){
    const T = [v(i), v(i + 1), v(i + 2)]; A.set(...T[0]); B.set(...T[1]).sub(A); C.set(...T[2]).sub(A); const up = B.cross(C).normalize().y;
    const s = 0.84 + 0.3 * ((i * 37) % 11) / 11, col = up > 0.6 ? moss.map(q => q * s) : [s, s * 0.98, s * 0.95];
    T.forEach(q => { p.push(...q); c.push(...(up > 0.6 || q[1] > -0.45 ? col : col.map(w => w * 0.7))); });
  }
  src.dispose();
  return finish(p, null, c);
}

/* 切妻の屋根: 1×1×1 の箱(底 y=0)。棟は z の向き。瓦の段を明暗の帯で見せる。軒の裏は暗い */
export function gableGeometry(){
  const p = [], c = [], N = 5, tri = (a, b, d, q) => { p.push(...a, ...b, ...d); for(let i = 0; i < 3; i++) c.push(q, q, q); };
  [-1, 1].forEach(s => {
    for(let i = 0; i < N; i++){
      const t0 = i / N, t1 = (i + 1) / N, x0 = s * 0.5 * (1 - t0), x1 = s * 0.5 * (1 - t1), y0 = t0 + 0.035, y1 = t1, q = 0.82 + 0.08 * (i % 2) + i * 0.035;
      const a = [x0, y0, -0.5], b = [x0, y0, 0.5], d = [x1, y1, 0.5], e = [x1, y1, -0.5];
      if(s > 0){ tri(a, e, b, q); tri(e, d, b, q); } else { tri(a, b, e, q); tri(b, d, e, q); }
      const f = [x0, y0 - 0.06, -0.5], g = [x0, y0 - 0.06, 0.5];   // 段の小口
      if(s > 0){ tri(f, a, g, 0.45); tri(a, b, g, 0.45); } else { tri(f, g, a, 0.45); tri(g, b, a, 0.45); }
    }
  });
  tri([-0.47, 0, 0.47], [0.47, 0, 0.47], [0, 0.95, 0.47], 1.25); tri([0.47, 0, -0.47], [-0.47, 0, -0.47], [0, 0.95, -0.47], 1.25);   // 妻壁
  tri([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], 0.35); tri([-0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], 0.35);
  return finish(p, null, c);
}

/* ---- 道の帯 ----
   道の折れ線に沿った 1 枚の布を地面に掛ける。縁の濃さ(aEdge: 1 = 芯、0 = 縁)は折れ線への近さで決めるので、
   帯が重なる曲がり角・分かれ道でも継ぎ目が出ない。縁は画素ごとのむらで草へ溶かす(半透明を使わない)。
   aPave: 0 = 土、1 = 敷石。routes: [{pts, width, wf, pave, color}]、heightAt(x, z)、skip(x, z) */
export function roadRibbonGeometry(routes, heightAt, skip){
  const p = [], c = [], e = [], pv = [], ix = [], col = new THREE.Color(), COLS = 6;
  const segs = []; routes.forEach(r => { for(let i = 0; i < r.pts.length - 1; i++) segs.push([r.pts[i], r.pts[i + 1], r.width / 2 * r.wf]); });
  const edgeAt = (x, z) => { let best = 0;
    for(const [a, b, hw] of segs){
      if(x < Math.min(a[0], b[0]) - hw * 1.3 || x > Math.max(a[0], b[0]) + hw * 1.3 || z < Math.min(a[1], b[1]) - hw * 1.3 || z > Math.max(a[1], b[1]) + hw * 1.3) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.max(best, 1 - Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) / (hw * 1.3)); }
    return best; };
  let order = 0;
  routes.forEach(r => {
    col.setHex(r.color);
    for(let i = 0; i < r.pts.length - 1; i++){
      const [x0, z0] = r.pts[i], [x1, z1] = r.pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / L, uz = (z1 - z0) / L, hw = r.width / 2 * r.wf * 1.3;
      const ext = Math.min(hw, 2), n = Math.max(1, Math.ceil((L + ext * 2) / 1.2)), base = p.length / 3, ok = [], lift = 0.03 + (order++ % 4) * 0.004;
      for(let k = 0; k <= n; k++) for(let j = 0; j <= COLS; j++){
        const s = -ext + (L + ext * 2) * k / n, w = (j / COLS * 2 - 1) * hw, x = x0 + ux * s - uz * w, z = z0 + uz * s + ux * w, y = heightAt(x, z);
        ok.push(y != null && !skip(x, z)); p.push(x, (y ?? 0) + lift, z); c.push(col.r, col.g, col.b); e.push(edgeAt(x, z)); pv.push(r.pave);
      }
      for(let k = 0; k < n; k++) for(let j = 0; j < COLS; j++){
        const a = k * (COLS + 1) + j, q = [a, a + 1, a + COLS + 1, a + COLS + 2];
        if(!q.every(v => ok[v])) continue;
        const ys = q.map(v => p[(base + v) * 3 + 1]); if(Math.max(...ys) - Math.min(...ys) > 0.9) continue;   // 段差に布を渡さない
        ix.push(base + q[0], base + q[1], base + q[2], base + q[1], base + q[3], base + q[2]);
      }
    }
  });
  const g = finish(p, null, c, ix);
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(e, 1));
  g.setAttribute('aPave', new THREE.Float32BufferAttribute(pv, 1));
  return g;
}

let noiseTex = null;
function noiseTexture(){
  if(noiseTex) return noiseTex;
  const n = 64, d = new Uint8Array(n * n * 4), r = rnd(20261229);
  for(let i = 0; i < n * n; i++){ d[i * 4] = r() * 256; d[i * 4 + 1] = r() * 256; d[i * 4 + 2] = r() * 256; d[i * 4 + 3] = 255; }
  noiseTex = new THREE.DataTexture(d, n, n);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.needsUpdate = true;
  return noiseTex;
}
export function roadRibbonMaterial(){
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mat.userData.noWorldSurface = true;
  mat.onBeforeCompile = s => {
    s.uniforms.uRoadNoise = { value: noiseTexture() };
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aEdge;\nattribute float aPave;\nvarying float vEdge;\nvarying float vPave;\nvarying vec2 vRw;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vEdge = aEdge; vPave = aPave; vRw = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float vEdge;
varying float vPave;
varying vec2 vRw;
uniform sampler2D uRoadNoise;
float rdN( vec2 p ){ return texture2D( uRoadNoise, p / 64.0 ).r; }
/* 敷石: 列ごとにずらした石。x = 目地からの近さ(0 = 目地)、y = 石ごとの明るさ */
vec2 rdStone( vec2 p ){
  p += ( vec2( rdN( p * 1.7 ), rdN( p * 1.7 + 21.0 ) ) - 0.5 ) * 0.34;
  float row = floor( p.y / 0.92 ); float off = fract( sin( row * 12.9898 ) * 43758.5453 );
  vec2 q = vec2( p.x / 1.25 + off, p.y / 0.92 ); vec2 f = fract( q ); vec2 id = floor( q );
  vec2 d = min( f, 1.0 - f ) * vec2( 1.25, 0.92 );
  return vec2( min( d.x, d.y ), fract( sin( dot( id, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ) );
}
void main() {`).replace('#include <color_fragment>', `{
  float big = rdN( vRw * 0.5 ), mid = rdN( vRw * 2.1 + 9.0 ), fine = rdN( vRw * 9.0 );
  float e = vEdge + ( big - 0.5 ) * 0.34 + ( mid - 0.5 ) * 0.26 + ( fine - 0.5 ) * 0.16;
  vec3 earth = vColor * mix( 0.62, 1.02, mid * 0.5 + big * 0.5 ) * ( 0.88 + 0.24 * fine );
  if( vPave > 0.5 ){
    vec2 st = rdStone( vRw );
    float keep = step( st.y * 0.55, e + 0.10 );                      // 縁へ行くほど石が欠ける
    float face = smoothstep( 0.03, 0.10, st.x ) * keep;
    if( e < 0.16 && face < 0.5 ) discard;
    earth = mix( vColor * vec3( 0.40, 0.42, 0.30 ), vColor * ( 0.78 + 0.34 * st.y ) * ( 0.9 + 0.2 * fine ), face );
  } else {
    if( e < 0.20 ) discard;
    earth = mix( earth * vec3( 0.58, 0.68, 0.46 ), earth, smoothstep( 0.20, 0.48, e ) );
    earth *= 1.0 - 0.26 * smoothstep( 0.10, 0.0, abs( vEdge - 0.58 ) ) * ( 0.4 + 0.6 * big );      // 二筋の轍
    earth = mix( earth, vColor * 1.25, step( 0.82, fine ) * step( 0.6, mid ) * 0.6 );              // 小石
  }
  diffuseColor.rgb *= earth;
}`);
  };
  mat.customProgramCacheKey = () => 'road-ribbon-1';
  return mat;
}
