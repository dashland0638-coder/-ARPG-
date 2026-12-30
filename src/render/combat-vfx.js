/* 戦闘エフェクトの描画(EFFECT-REBUILD-001、設計 .ai/design/EFFECT-REBUILD-001-design.md §4)。

   値は core/vfx-profiles.js の表から。ここは形と動きだけ。

   ■ 作り
     筋(streaks)   … 速度の向きに伸びる細い光の筋。InstancedMesh 1 つ(加算、1 描画)
     破片(shards)  … 回りながら落ちて床で跳ねる小さな四面体。InstancedMesh 1 つ(陰影つき、1 描画)
     粒(motes)     … 柔らかい丸い粒。THREE.Points 2 つ(加算 = 火の粉・魔力・光 / 通常 = 毒の煙・影・土埃。各 1 描画)
     輪(rings)     … 床に広がる衝撃の輪・波紋・符の輪。メッシュ 14 個のプール(形は 4 種を共有)
     閃光(flashes) … 命中の芯の一瞬の光。Sprite 10 個のプール(放射状の図柄 1 枚を共有)
     三日月(crescents)… 剣筋の跡。メッシュ 10 個のプール(形は 1 つを共有、端が透ける頂点色)

   ■ 守ること
   ・全部を起動時に作り、scene に常駐させる(05b-render-warmup.js の renderer.compile が材質を事前に作る ――
     初めてのヒットでシェーダを作らない)。使っていない物は visible=false(描く回数に入らない)
   ・毎フレーム何も確保しない(状態は事前に確保した Float32Array。行列・色は使い回しの 1 個ずつ)
   ・点光源を使わない。深度を書かない(キャラクター・敵の形を隠さない)
   ・時間はゲームの dt で進む(ヒットストップ・ポーズ・演出に従う。requestAnimationFrame の独自ループを持たない)
   ・同時に動く数は画質の予算(VFX_QUALITY)で頭打ち。溢れたら古い物から入れ替える(新しく作らない) */
import * as THREE from 'three';
import { VFX_CAPACITY, vfxQuality, ELEMENT_VFX, INCOMING_VFX, DEATH_VFX, TELEGRAPH_TIERS , slashSpanScale, CRESCENT_HALF_ARC } from '../core/vfx-profiles.js';

const TAU = Math.PI * 2;
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 0, 1);
const _c = new THREE.Color();
const _e = new THREE.Euler();

/* 決まった並びの乱数(撮影の比較で同じ見た目になるように。Math.random は使わない) */
function makeRng(seed){
  let h = seed >>> 0;
  return ()=>{ h = (h * 1103515245 + 12345) >>> 0; return (h & 0xffffff) / 0x1000000; };
}

/* ---------------- 共有の形 ---------------- */
function streakGeometry(){
  // 原点から +Z へ長さ 1 の、十字に組んだ細い 2 枚(どの向きから見ても線に見える)
  const g = new THREE.BufferGeometry();
  const w = 0.5;
  const p = [
    -w, 0, 0,  w, 0, 0,  w, 0, 1,   -w, 0, 0,  w, 0, 1,  -w, 0, 1,
    0, -w, 0,  0, w, 0,  0, w, 1,   0, -w, 0,  0, w, 1,  0, -w, 1,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  // 先端ほど細く・明るく(頭が光り、尾が消える)
  const c = [];
  for(let i = 0; i < p.length; i += 3){ const z = p[i + 2]; const a = 0.25 + 0.75 * z; c.push(a, a, a); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}

/* 剣筋の三日月。弧の中央が太く、両端と内側の縁が透ける(頂点色の RGBA) */
function crescentGeometry(){
  const seg = 24, arc = CRESCENT_HALF_ARC * 2;   // 約 130°(扇の縮めの計算と同じ値。core/vfx-profiles.js)
  const pos = [], col = [], idx = [];
  for(let i = 0; i <= seg; i++){
    const f = i / seg;
    const a = -arc / 2 + arc * f;
    const taper = Math.sin(Math.PI * f);           // 両端で 0
    const thick = 0.06 + 0.22 * taper;
    const ro = 1.0, ri = 1.0 - thick;
    pos.push(Math.sin(a) * ro, 0, Math.cos(a) * ro);
    pos.push(Math.sin(a) * ri, 0, Math.cos(a) * ri);
    col.push(1, 1, 1, taper);                      // 外の縁: 光る
    col.push(1, 1, 1, 0);                          // 内の縁: 透ける
    if(i < seg){ const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/* 輪の形。plain = 内から外へ濃くなる帯 / ragged = 焦げた縁 / rune = 六芒の符 / ripple = 3 重の細い波紋 */
function ringGeometry(kind){
  const seg = 48;
  const pos = [], col = [], idx = [];
  const rnd = makeRng(kind === 'ragged' ? 91 : 7);
  const band = (inner, outer, aIn, aOut, jag)=>{
    const base = pos.length / 3;
    for(let i = 0; i <= seg; i++){
      const a = i / seg * TAU;
      const j = jag ? 1 + (rnd() - 0.5) * jag : 1;
      pos.push(Math.cos(a) * inner * j, 0, Math.sin(a) * inner * j);
      pos.push(Math.cos(a) * outer * j, 0, Math.sin(a) * outer * j);
      col.push(1, 1, 1, aIn, 1, 1, 1, aOut);
      if(i < seg){ const b = base + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  };
  if(kind === 'ripple'){
    band(0.90, 1.00, 0.0, 1.0, 0); band(0.66, 0.72, 0.0, 0.7, 0); band(0.40, 0.44, 0.0, 0.45, 0);
  } else if(kind === 'ragged'){
    band(0.70, 1.00, 0.0, 1.0, 0.16);
  } else if(kind === 'rune'){
    band(0.92, 1.00, 0.2, 1.0, 0); band(0.70, 0.74, 0.1, 0.8, 0);
    // 六芒(2 つの三角形)の細い線
    const tri = (off)=>{
      for(let k = 0; k < 3; k++){
        const a0 = off + k / 3 * TAU, a1 = off + (k + 1) / 3 * TAU;
        const x0 = Math.cos(a0) * 0.9, z0 = Math.sin(a0) * 0.9, x1 = Math.cos(a1) * 0.9, z1 = Math.sin(a1) * 0.9;
        const nx = -(z1 - z0), nz = x1 - x0, L = Math.hypot(nx, nz) || 1, w = 0.018;
        const ox = nx / L * w, oz = nz / L * w;
        const b = pos.length / 3;
        pos.push(x0 - ox, 0, z0 - oz, x0 + ox, 0, z0 + oz, x1 + ox, 0, z1 + oz, x1 - ox, 0, z1 - oz);
        col.push(1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0.8);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    };
    tri(Math.PI / 2); tri(-Math.PI / 2);
  } else {
    band(0.80, 1.00, 0.0, 1.0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/* 閃光の図柄: 放射状に柔らかく落ちる白(DataTexture。canvas を使わない ―― どこでも作れる) */
function flashTexture(){
  const N = 64, data = new Uint8Array(N * N * 4);
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){
    const dx = (x + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1;
    const d = Math.min(1, Math.hypot(dx, dy));
    // 芯は鋭く、裾は短い(画面を白く覆わない)
    const a = Math.pow(1 - d, 2.6) * 0.85 + Math.pow(Math.max(0, 1 - d * 3.2), 2) * 0.15;
    const i = (y * N + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.needsUpdate = true;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  return t;
}

/* ---------------- 粒(Points)の材質 ---------------- */
const MOTE_VS = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uPixel;
varying float vA;
varying vec3 vC;
void main(){
  vA = aAlpha;
  vC = aColor;
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPixel * ( 300.0 / max( 1.0, -mv.z ) );
  if ( aAlpha <= 0.0 ) gl_PointSize = 0.0;
}`;
const MOTE_FS = `
uniform float uSoft;
varying float vA;
varying vec3 vC;
void main(){
  float d = length( gl_PointCoord - 0.5 ) * 2.0;
  float a = 1.0 - smoothstep( uSoft, 1.0, d );
  a *= a * vA;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( vC, a );
}`;

function makeMotePoints(cap, additive){
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(cap * 3), 3);
  const size = new THREE.BufferAttribute(new Float32Array(cap), 1);
  const alpha = new THREE.BufferAttribute(new Float32Array(cap), 1);
  [pos, col, size, alpha].forEach(a=> a.setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('position', pos);
  g.setAttribute('aColor', col);
  g.setAttribute('aSize', size);
  g.setAttribute('aAlpha', alpha);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  g.setDrawRange(0, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uPixel: { value: 1 }, uSoft: { value: additive ? 0.15 : 0.0 } },
    vertexShader: MOTE_VS, fragmentShader: MOTE_FS,
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 7;
  pts.visible = false;
  return pts;
}

/* =========================================================
   本体
========================================================= */
export function createCombatVfx(scene, opts){
  opts = opts || {};
  const tilt = opts.tilt || (()=> false);            // 坂の傾きに合わせる(道)
  const floorAt = opts.floorAt || ((x, z, y)=> y);   // 床の高さ(破片の跳ね返り・輪の置き場所)
  const CAP = VFX_CAPACITY;
  let qIdx = 1;
  let Q = vfxQuality(qIdx);
  const rnd = makeRng(20261208);
  const root = new THREE.Group();
  root.name = 'combat-vfx';
  root.userData.noOutline = true;
  root.userData.noWorldSurface = true;
  scene.add(root);
  const objects = [];
  const own = (o)=>{ o.userData.noOutline = true; o.userData.noWorldSurface = true; o.userData.combatVfx = true; o.castShadow = false; o.receiveShadow = false; root.add(o); objects.push(o); return o; };

  /* ---------- 筋 ---------- */
  const stGeo = streakGeometry();
  const stMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const stMesh = own(new THREE.InstancedMesh(stGeo, stMat, CAP.streaks));
  stMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for(let i = 0; i < CAP.streaks; i++){ stMesh.setColorAt(i, _c.setRGB(0, 0, 0)); }
  stMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  stMesh.count = 0; stMesh.frustumCulled = false; stMesh.renderOrder = 8; stMesh.visible = false;
  // 1 本 = 16 個: x y z(頭の位置)vx vy vz t life len width grav drag r g b mode
  const ST = 16, st = new Float32Array(CAP.streaks * ST);
  let stN = 0;

  /* ---------- 破片 ---------- */
  const shGeo = new THREE.TetrahedronGeometry(1, 0);
  const shMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const shMesh = own(new THREE.InstancedMesh(shGeo, shMat, CAP.shards));
  shMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for(let i = 0; i < CAP.shards; i++){ shMesh.setColorAt(i, _c.setRGB(1, 1, 1)); }
  shMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  shMesh.count = 0; shMesh.frustumCulled = false; shMesh.visible = false;
  // x y z vx vy vz t life size floorY rx ry rz spin r g
  const SH = 17, sh = new Float32Array(CAP.shards * SH);
  let shN = 0;

  /* ---------- 粒 ---------- */
  const motes = [makeMotePoints(CAP.motes, true), makeMotePoints(CAP.motes, false)];
  motes.forEach(own);
  // x y z vx vy vz t life size grav drag motion cx cz ang rad angVel c0r c0g c0b c1r c1g c1b c2r c2g c2b alpha
  const MO = 28;
  const mo = [new Float32Array(CAP.motes * MO), new Float32Array(CAP.motes * MO)];
  const moN = [0, 0];
  const MOTION = { spray: 0, rise: 1, jag: 2, spiral: 3, billow: 4, ascend: 5, sink: 6, splash: 7 };

  /* ---------- 輪 ---------- */
  const ringGeos = { plain: ringGeometry('plain'), ragged: ringGeometry('ragged'), rune: ringGeometry('rune'), ripple: ringGeometry('ripple') };
  const rings = [];
  for(let i = 0; i < CAP.rings; i++){
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = own(new THREE.Mesh(ringGeos.plain, mat));
    m.visible = false; m.renderOrder = 6;
    rings.push({ mesh: m, mat, on: false, t: 0, life: 1, r0: 0, r1: 1, peak: 1, spin: 0, vertical: false });
  }
  let ringNext = 0;

  /* ---------- 閃光 ---------- */
  const fTex = flashTexture();
  const flashes = [];
  for(let i = 0; i < CAP.flashes; i++){
    const mat = new THREE.SpriteMaterial({ map: fTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const s = own(new THREE.Sprite(mat));
    s.visible = false; s.renderOrder = 9;
    flashes.push({ s, mat, on: false, t: 0, life: 0.1, size: 1, peak: 1 });
  }
  let flashNext = 0;

  /* ---------- 三日月 ---------- */
  const crGeo = crescentGeometry();
  const crescents = [];
  for(let i = 0; i < CAP.crescents; i++){
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const m = own(new THREE.Mesh(crGeo, mat));
    m.visible = false; m.renderOrder = 8;
    crescents.push({ mesh: m, mat, on: false, t: 0, life: 0.25, size: 1, peak: 1, dx: 0, dz: 0, kx: 1, drift: 1.2 });
  }
  let crNext = 0;

  /* ================= 生成 ================= */
  function addStreak(x, y, z, vx, vy, vz, life, len, width, grav, drag, color, jag){
    const cap = Math.min(CAP.streaks, Q.streakCap);
    let i;
    if(stN < cap) i = stN++;
    else i = Math.floor(rnd() * cap);   // 溢れた時は既存の 1 本を入れ替える(新しく作らない)
    const o = i * ST;
    _c.setHex(color);
    st[o] = x; st[o + 1] = y; st[o + 2] = z; st[o + 3] = vx; st[o + 4] = vy; st[o + 5] = vz;
    st[o + 6] = 0; st[o + 7] = Math.max(0.03, life); st[o + 8] = len; st[o + 9] = width; st[o + 10] = grav; st[o + 11] = drag;
    st[o + 12] = _c.r; st[o + 13] = _c.g; st[o + 14] = _c.b; st[o + 15] = jag === true ? 1 : (jag | 0);   // 0 = 通常 / 1 = 雷(明滅・長さ固定)/ 2 = 長さ固定
  }
  function addShard(x, y, z, vx, vy, vz, life, size, color){
    const cap = Math.min(CAP.shards, Q.shardCap);
    let i;
    if(shN < cap) i = shN++;
    else i = Math.floor(rnd() * cap);
    const o = i * SH;
    _c.setHex(color);
    sh[o] = x; sh[o + 1] = y; sh[o + 2] = z; sh[o + 3] = vx; sh[o + 4] = vy; sh[o + 5] = vz;
    sh[o + 6] = 0; sh[o + 7] = life; sh[o + 8] = size; sh[o + 9] = floorAt(x, z, y - 1.2);
    sh[o + 10] = rnd() * TAU; sh[o + 11] = rnd() * TAU; sh[o + 12] = rnd() * TAU; sh[o + 13] = 6 + rnd() * 10;
    sh[o + 14] = _c.r; sh[o + 15] = _c.g; sh[o + 16] = _c.b;
  }
  function addMote(add, x, y, z, vx, vy, vz, life, size, grav, drag, motion, layers, alpha, cx, cz, rad, angVel){
    const k = add ? 0 : 1;
    const cap = Math.min(CAP.motes, Q.moteCap);
    let i;
    if(moN[k] < cap) i = moN[k]++;
    else i = Math.floor(rnd() * cap);
    const a = mo[k], o = i * MO;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = vx; a[o + 4] = vy; a[o + 5] = vz;
    a[o + 6] = 0; a[o + 7] = Math.max(0.05, life); a[o + 8] = size; a[o + 9] = grav; a[o + 10] = drag; a[o + 11] = motion;
    a[o + 12] = cx || x; a[o + 13] = cz || z; a[o + 14] = Math.atan2(z - (cz || z), x - (cx || x)); a[o + 15] = rad || 0; a[o + 16] = angVel || 0;
    for(let j = 0; j < 3; j++){ _c.setHex(layers[j]); a[o + 17 + j * 3] = _c.r; a[o + 18 + j * 3] = _c.g; a[o + 19 + j * 3] = _c.b; }
    a[o + 26] = alpha;
  }
  function addRing(x, y, z, r0, r1, life, color, peak, style, opt){
    let r = null;
    for(let n = 0; n < rings.length; n++){ const c = rings[(ringNext + n) % rings.length]; if(!c.on){ r = c; ringNext = (ringNext + n + 1) % rings.length; break; } }
    if(!r){ r = rings[ringNext]; ringNext = (ringNext + 1) % rings.length; }   // 全部使用中: いちばん古い順に入れ替える
    r.on = true; r.t = 0; r.life = Math.max(0.05, life); r.r0 = Math.max(0.01, r0); r.r1 = Math.max(r.r0, r1); r.peak = peak;
    r.spin = (opt && opt.spin) || 0;
    r.mesh.geometry = ringGeos[style] || ringGeos.plain;
    r.mat.color.setHex(color);
    r.mat.blending = (opt && opt.normal) ? THREE.NormalBlending : THREE.AdditiveBlending;
    r.mesh.position.set(x, y, z);
    r.vertical = !!(opt && opt.dir);
    if(r.vertical){
      // 射線に垂直な輪(矢の穿ち): 輪の面の法線を射線の向きへ
      r.mesh.rotation.set(Math.PI / 2, 0, 0);
      r.mesh.rotation.y = 0;
      r.mesh.lookAt(x + opt.dir.x, y, z + opt.dir.z);
      r.mesh.rotateX(Math.PI / 2);
    } else {
      r.mesh.rotation.set(0, rnd() * TAU, 0);
      tilt(r.mesh, x, z);
    }
    r.mesh.scale.setScalar(r.r0);
    r.mat.opacity = peak;
    r.mesh.visible = true;
    return r;
  }
  function addFlash(x, y, z, size, life, color, peak){
    const f = flashes[flashNext]; flashNext = (flashNext + 1) % flashes.length;
    f.on = true; f.t = 0; f.life = Math.max(0.04, life); f.size = size; f.peak = peak;
    f.mat.color.setHex(color);
    f.mat.rotation = rnd() * TAU;
    f.s.position.set(x, y, z);
    f.s.scale.setScalar(size * 0.6);
    f.mat.opacity = peak;
    f.s.visible = true;
  }
  function addCrescent(x, y, z, yaw, roll, size, life, color, peak, flat, kx){
    const c = crescents[crNext]; crNext = (crNext + 1) % crescents.length;
    c.on = true; c.t = 0; c.life = Math.max(0.06, life); c.size = size; c.peak = peak;
    c.dx = Math.sin(yaw); c.dz = Math.cos(yaw);
    c.kx = kx > 0 ? Math.min(1, kx) : 1;
    c.drift = flat ? 0 : 1.2;   // 床の薙ぎ払いは進まない(扇の外へ出さない)
    c.mat.color.setHex(color);
    c.mesh.position.set(x, y, z);
    // 弧の膨らみを打撃の向きへ。少し起こして、上から見るカメラにも縦の面が見えるように(床の薙ぎ払いは寝かせる)
    if(flat) _e.set(0, yaw, 0, 'YXZ');
    else _e.set(-0.55 + roll * 0.4, yaw, roll, 'YXZ');
    c.mesh.rotation.copy(_e);
    c.mesh.scale.set(size * 0.35, size, size);
    c.mat.opacity = peak;
    c.mesh.visible = true;
  }

  /* 属性の粒をまとめて出す(属性ごとに動き・寿命・重力・色の層が違う) */
  function emitElement(x, y, z, elKey, n, power, dir){
    const el = ELEMENT_VFX[elKey] || ELEMENT_VFX.physical;
    const motion = MOTION[el.motion] ?? 0;
    const base = dir ? Math.atan2(dir.x, dir.z) : null;
    for(let i = 0; i < n; i++){
      const a = base == null ? rnd() * TAU : base + (rnd() - 0.5) * 2.2;
      const sp = (0.6 + rnd() * 1.4) * power;
      let vx = Math.sin(a) * sp, vz = Math.cos(a) * sp, vy = 0;
      let size = 0.18 + rnd() * 0.16, life = el.life * (0.7 + rnd() * 0.6), rad = 0, angVel = 0;
      switch(el.motion){
        case 'rise':   vy = 0.8 + rnd() * 1.4; size *= 1.1; break;
        case 'jag':    vx *= 3; vz *= 3; vy = (rnd() - 0.3) * 4; size *= 0.7; break;
        case 'spiral': rad = 0.25 + rnd() * 0.5 * power; angVel = (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 3); vy = 0.7 + rnd() * 0.9; vx *= 0.2; vz *= 0.2; break;
        case 'billow': vy = 0.15 + rnd() * 0.3; size = 0.55 + rnd() * 0.5; vx *= 0.8; vz *= 0.8; break;
        case 'ascend': vx *= 0.25; vz *= 0.25; vy = 1.0 + rnd() * 1.2; break;
        case 'sink':   vy = -0.2 - rnd() * 0.4; vx *= 1.3; vz *= 1.3; size *= 1.3; break;
        case 'splash': vy = 2.5 + rnd() * 2.5; vx *= 1.4; vz *= 1.4; size *= 0.8; break;
        default:       vy = 1 + rnd() * 2.5; vx *= 2; vz *= 2; break;
      }
      addMote(el.additive, x, y, z, vx, vy, vz, life, size, el.gravity, el.drag, motion, el.layers,
              el.additive ? 0.9 : 0.55, x, z, rad, angVel);
    }
  }

  /* ================= 公開の演出 ================= */
  /* 命中。p = resolveImpact(...) の値、dir = 打撃の向き(攻撃者 → 的、{x, z} 単位ベクトル or null) */
  function impact(pos, dir, p){
    if(!pos || !p) return;
    const x = pos.x, y = pos.y, z = pos.z;
    const yaw = dir ? Math.atan2(dir.x, dir.z) : rnd() * TAU;
    const life = p.life;
    // 閃光(芯)。重さのぶん少し長く。画質で消さない
    addFlash(x, y, z, p.flash * 1.4, 0.05 + 0.05 * p.size, p.hot, 0.95);
    addFlash(x, y, z, p.flash * 2.4, 0.10 + 0.06 * p.size, p.color, 0.45);
    // 形(職業)
    const crColor = p.color;
    switch(p.kind){
      case 'cut':
        addCrescent(x, y + 0.05, z, yaw, (rnd() - 0.5) * 0.7, p.crescent, life * 0.9, crColor, 0.95);
        break;
      case 'heavy':
        addCrescent(x, y, z, yaw, (rnd() - 0.5) * 0.4, p.crescent, life, crColor, 1);
        break;
      case 'quick':
        addCrescent(x, y + 0.05, z, yaw, 0.65, p.crescent, life, crColor, 0.9);
        addCrescent(x, y - 0.05, z, yaw, -0.65, p.crescent * 0.9, life * 0.85, p.hot, 0.8);
        break;
      case 'cleave':
        addCrescent(x, y, z, yaw, (rnd() - 0.5) * 0.3, p.crescent, life, crColor, 1);
        addCrescent(x, y + 0.12, z, yaw, 0.1, p.crescent * 0.75, life * 0.7, p.hot, 0.6);
        break;
      case 'shadow':
        addCrescent(x, y, z, yaw, (rnd() - 0.5) * 0.6, p.crescent, life, crColor, 0.7);
        break;
      case 'pierce': {
        // 的を貫く一筋: 射線の向きに、的の手前から奥まで
        const L = p.pierceLen || 2.4;
        const dx = dir ? dir.x : 0, dz = dir ? dir.z : 1;
        addStreak(x + dx * L * 0.65, y, z + dz * L * 0.65, dx * 0.001, 0, dz * 0.001, 0.16, L, 0.05, 0, 0, p.hot, 2);
        addStreak(x + dx * L * 0.4, y, z + dz * L * 0.4, dx * 6, 0, dz * 6, 0.22, L * 0.6, 0.09, 0, 3, p.color, 2);
        break;
      }
      default: break;
    }
    // 衝撃の輪(床、または矢の射線に垂直)
    if(p.ring > 0){
      if(p.kind === 'arrow' || p.kind === 'pierce'){
        addRing(x, y, z, p.ring * 0.3, p.ring, life * 0.8, p.color, 0.8, 'plain', { dir: dir || { x: 0, z: 1 } });
      } else {
        const fy = floorAt(x, z, y - 0.6) + 0.06;
        const style = p.ringStyle || 'plain';
        addRing(x, fy, z, p.ring * 0.25, p.ring, life * 1.2, p.color, style === 'rune' ? 0.8 : 0.7, style, { spin: style === 'rune' ? (p.kind === 'rune' ? 3.2 : 1.6) : 0 });
        if(p.kind === 'heavy' || p.kind === 'cleave'){
          // 重い一撃は床の土埃が輪の外縁から低く舞う(通常の粒 = 暗い土色)
          const n = Math.max(2, Math.round(p.shards * 1.2));
          for(let i = 0; i < n; i++){
            const a = rnd() * TAU, r = p.ring * (0.6 + rnd() * 0.35);
            addMote(false, x + Math.cos(a) * r, fy + 0.15, z + Math.sin(a) * r, Math.cos(a) * 1.2, 0.5 + rnd() * 0.6, Math.sin(a) * 1.2,
                    0.7 + rnd() * 0.4, 0.5 + rnd() * 0.4, -0.2, 2.4, MOTION.billow, DUST_LAYERS, 0.4);
          }
        }
      }
    }
    // 筋(打撃の向きへ円錐状に。重力・減速は属性の値)
    const base = dir ? yaw : null;
    const jag = p.motion === 'jag';
    for(let i = 0; i < p.streaks; i++){
      const spread = (i % 5 === 4) ? Math.PI : (p.kind === 'arrow' ? 0.5 : 0.9);
      const a = base == null ? rnd() * TAU : base + (rnd() - 0.5) * 2 * spread;
      const sp = (jag ? 9 : 5) + rnd() * 6 * Math.min(1.6, p.size);
      const up = jag ? (rnd() - 0.4) * 5 : 1 + rnd() * 3.5;
      addStreak(x, y, z, Math.sin(a) * sp, up, Math.cos(a) * sp,
                (jag ? 0.08 : 0.16) + rnd() * (jag ? 0.06 : 0.14), 0.25 + 0.2 * p.size, 0.035 + 0.02 * p.size,
                p.motion === 'spray' ? ELEMENT_VFX.physical.gravity : p.gravity * 0.6, 2.5, i % 3 === 0 ? p.hot : p.color, jag ? 1 : 0);
    }
    // 破片(重い武器・矢じりの欠け)
    for(let i = 0; i < p.shards; i++){
      const a = base == null ? rnd() * TAU : base + (rnd() - 0.5) * 2.4;
      const sp = 2.5 + rnd() * 3.5;
      addShard(x, y, z, Math.sin(a) * sp, 2 + rnd() * 3, Math.cos(a) * sp, 0.55 + rnd() * 0.35, 0.05 + rnd() * 0.06, SHARD_COLORS[i % SHARD_COLORS.length]);
    }
    // 相手の材質の破片と粒(core/hit-material.js)
    for(let i = 0; i < (p.chips || 0); i++){
      const a = base == null ? rnd() * TAU : base + (rnd() - 0.5) * 2.0, sp = 2 + rnd() * 3.5;
      addShard(x, y, z, Math.sin(a) * sp, 1.5 + rnd() * 2.8, Math.cos(a) * sp, 0.5 + rnd() * 0.3, 0.05 + rnd() * 0.05, p.chipColors[i % p.chipColors.length]);
    }
    if(p.fromMotes > 0) emitElement(x, y, z, p.fromElement, p.fromMotes, 0.9, dir);
    // 粒(属性・魔法の職業)
    if(p.motes > 0){
      const elKey = p.element !== 'physical' ? p.element : (p.kind === 'rune' || p.kind === 'arcane' ? 'arcane'
                  : p.kind === 'shadow' ? 'shadow' : p.kind === 'cleave' ? 'fire' : 'physical');
      emitElement(x, y, z, elKey, p.motes, 0.8 + 0.4 * p.size, dir);
    }
  }

  /* 範囲スキルの属性の弾け。radius は判定の半径(輪はその内側だけ ―― 判定の外を光らせない) */
  function elementBurst(pos, elKey, radius, power){
    const el = ELEMENT_VFX[elKey] || ELEMENT_VFX.physical;
    const x = pos.x, z = pos.z, fy = floorAt(x, z, pos.y) + 0.06;
    const R = Math.max(0.5, radius || 2);
    const style = el.ring === 'none' ? 'plain' : el.ring;
    addRing(x, fy, z, R * 0.2, R, el.motion === 'jag' ? 0.22 : 0.5, el.layers[1], el.additive ? 0.75 : 0.5, style,
            { spin: style === 'rune' ? 1.4 : 0, normal: !el.additive });
    addFlash(x, pos.y + 0.8, z, Math.min(3.2, R * 0.9), 0.12, el.layers[0], 0.6);
    const n = Math.round(Math.min(26, 8 + R * 3) * (power || 1) * Q.particleMul);
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU, r = R * Math.sqrt(rnd()) * 0.9;
      emitElement(x + Math.cos(a) * r, fy + 0.3 + rnd() * 0.5, z + Math.sin(a) * r, elKey, 1, 0.8, null);
    }
    if(el.motion === 'jag'){
      for(let i = 0; i < Math.max(3, Math.round(6 * Q.particleMul)); i++){
        const a = rnd() * TAU, r = R * (0.3 + rnd() * 0.6);
        boltLine({ x, y: pos.y + 1, z }, { x: x + Math.cos(a) * r, y: fy + 0.1, z: z + Math.sin(a) * r }, el.layers[1]);
      }
    }
  }

  /* 稲妻の折れ線(a → b)。重力なし・極短命の筋を、ずらしながら繋ぐ */
  function boltLine(a, b, color){
    const segs = 6;
    let px = a.x, py = a.y, pz = a.z;
    for(let i = 1; i <= segs; i++){
      const f = i / segs, j = i === segs ? 0 : 0.35;
      const nx = a.x + (b.x - a.x) * f + (rnd() - 0.5) * j, ny = a.y + (b.y - a.y) * f + (rnd() - 0.5) * j, nz = a.z + (b.z - a.z) * f + (rnd() - 0.5) * j;
      const dx = nx - px, dy = ny - py, dz = nz - pz, L = Math.hypot(dx, dy, dz) || 0.01;
      addStreak(nx, ny, nz, dx / L * 0.001, dy / L * 0.001, dz / L * 0.001, 0.1 + rnd() * 0.06, L, i % 2 ? 0.06 : 0.04, 0, 0, i % 2 ? 0xffffff : color, 1);
      px = nx; py = ny; pz = nz;
    }
  }

  /* 被弾(プレイヤーが受けた一撃)。from = 攻撃の来た向き({x, z}、敵 → プレイヤー)。暖色の自分の攻撃と混ざらない赤と黒 */
  function incoming(pos, from, power){
    const P = INCOMING_VFX, w = Math.max(0.6, Math.min(1.6, power || 1));
    const x = pos.x, y = pos.y + 1.0, z = pos.z;
    addFlash(x, y, z, P.flash * 1.6 * w, 0.08, P.hot, 0.7);
    const fy = floorAt(x, z, pos.y) + 0.06;
    addRing(x, fy, z, P.ring * w, P.ring * 0.35 * w, P.life * 1.3, P.color, 0.55, 'plain');   // 内向きに縮む(受けた衝撃)
    const base = from ? Math.atan2(from.x, from.z) : null;
    for(let i = 0; i < Math.max(3, Math.round(P.streaks * Q.particleMul)); i++){
      const a = base == null ? rnd() * TAU : base + (rnd() - 0.5) * 1.6;
      const sp = 4 + rnd() * 4;
      addStreak(x, y, z, Math.sin(a) * sp, 1 + rnd() * 2, Math.cos(a) * sp, 0.14 + rnd() * 0.1, 0.3, 0.04, 18, 2.5, i % 2 ? P.color : P.hot, 0);
    }
    for(let i = 0; i < Math.round(4 * Q.particleMul); i++){
      addMote(false, x, y - 0.3, z, (rnd() - 0.5) * 1.5, 0.4 + rnd(), (rnd() - 0.5) * 1.5, 0.5 + rnd() * 0.3, 0.35, -0.3, 2.0, MOTION.billow, INCOMING_LAYERS, 0.45);
    }
  }

  /* 撃破の散り際。color = その敵の色(または種類の色)。ボスはさらに大きく長い */
  function death(pos, color, isBoss){
    const D = isBoss ? DEATH_VFX.boss : DEATH_VFX.mob;
    const x = pos.x, z = pos.z, fy = floorAt(x, z, pos.y) + 0.06;
    _c.setHex(color || 0xd8c8b0);
    const layers = [0xffffff, color || 0xd8c8b0, 0x2a2a30];
    addRing(x, fy, z, D.ring * 0.15, D.ring, D.life * 0.6, color || 0xd8c8b0, 0.6, 'plain');
    if(isBoss) addRing(x, fy, z, D.ring * 0.1, D.ring * 0.65, D.life * 0.8, 0xffffff, 0.45, 'ripple');
    addFlash(x, pos.y + (isBoss ? 2 : 1), z, isBoss ? 4.5 : 1.8, isBoss ? 0.3 : 0.14, 0xffffff, isBoss ? 0.75 : 0.6);
    const n = Math.max(isBoss ? 16 : 6, Math.round(D.motes * Q.particleMul));
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU, r = rnd() * (isBoss ? 1.6 : 0.6);
      addMote(true, x + Math.cos(a) * r, pos.y + 0.3 + rnd() * (isBoss ? 3 : 1.4), z + Math.sin(a) * r,
              Math.cos(a) * 0.6, D.rise * (0.5 + rnd()), Math.sin(a) * 0.6, D.life * (0.6 + rnd() * 0.6), 0.2 + rnd() * 0.2,
              -0.4, 0.8, MOTION.ascend, layers, 0.85);
    }
  }

  /* 回避の踏み切り・着地の土埃(低く横へ) */
  function dust(pos, power, dir){
    const w = Math.max(0.3, Math.min(1.5, power || 1));
    const fy = floorAt(pos.x, pos.z, pos.y) + 0.12;
    const back = dir ? Math.atan2(-dir.x, -dir.z) : null;
    const n = Math.max(2, Math.round(6 * w * Q.particleMul));
    for(let i = 0; i < n; i++){
      const a = back == null ? rnd() * TAU : back + (rnd() - 0.5) * 1.8;
      const sp = 1 + rnd() * 1.6 * w;
      addMote(false, pos.x, fy, pos.z, Math.sin(a) * sp, 0.3 + rnd() * 0.5, Math.cos(a) * sp, 0.45 + rnd() * 0.35, 0.35 + rnd() * 0.3 * w,
              -0.2, 3.0, MOTION.billow, DUST_LAYERS, 0.35);
    }
  }

  /* きらめき(宝箱・拾得・閃き)。上へ柔らかく昇る光の粒と、小さな輪 */
  function sparkle(pos, color, n){
    const layers = [0xffffff, color || 0xffe2a0, 0x7a6030];
    const fy = floorAt(pos.x, pos.z, pos.y) + 0.06;
    addRing(pos.x, fy, pos.z, 0.2, 1.1, 0.55, color || 0xffe2a0, 0.55, 'plain');
    addFlash(pos.x, pos.y + 0.6, pos.z, 1.6, 0.16, 0xffffff, 0.55);
    const k = Math.max(4, Math.round((n || 14) * Q.particleMul));
    for(let i = 0; i < k; i++){
      const a = rnd() * TAU, r = rnd() * 0.5;
      addMote(true, pos.x + Math.cos(a) * r, pos.y + 0.3 + rnd() * 0.5, pos.z + Math.sin(a) * r,
              Math.cos(a) * 0.4, 1 + rnd() * 1.4, Math.sin(a) * 0.4, 0.8 + rnd() * 0.6, 0.16 + rnd() * 0.12, -0.6, 0.9, MOTION.ascend, layers, 0.9);
    }
  }

  /* 上達の見返り(GXR-002-10。見切り・隙への一撃・体幹崩し)。足元に開く輪と短い閃光、立ちのぼる少しの粒 */
  function reward(pos, color, size){
    const fy = floorAt(pos.x, pos.z, pos.y) + 0.07, layers = [0xffffff, color, color];
    addRing(pos.x, fy, pos.z, 0.35 * size, 1.2 * size, 0.32, color, 0.7, 'plain');
    addFlash(pos.x, pos.y + 1.1, pos.z, 1.5 * size, 0.12, color, 0.6);
    const n = Math.round(6 * size * Q.particleMul);
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU;
      addMote(true, pos.x + Math.cos(a) * 0.5 * size, pos.y + 0.3, pos.z + Math.sin(a) * 0.5 * size,
              Math.cos(a) * 0.5, 1.6 + rnd() * 1.2, Math.sin(a) * 0.5, 0.45 + rnd() * 0.25, 0.14, -0.4, 1.0, MOTION.ascend, layers, 0.9);
    }
  }
  /* 見切り(引きつけた回避)専用。一目で分かるように、床の色に負けない濃い縁の上へ大きな青い輪を二重に開き、
     体の前に立つ輪と、四方へ走る光の筋を重ねる。foe = 見切られた敵(無ければ null)。敵にも短い光を置く */
  function perfectDodge(pos, color, deep, foe){
    const x = pos.x, y = pos.y + 1.0, z = pos.z, fy = floorAt(x, z, pos.y) + 0.07;
    addRing(x, fy, z, 0.7, 2.7, 0.75, deep, 0.75, 'plain', {normal: true});
    addRing(x, fy + 0.02, z, 0.6, 2.6, 0.75, color, 1.0, 'plain');
    addRing(x, fy + 0.03, z, 0.4, 1.7, 0.6, color, 0.9, 'ripple');
    const dx = foe ? foe.x - x : 0, dz = foe ? foe.z - z : 1, l = Math.hypot(dx, dz) || 1;
    addRing(x, y, z, 0.5, 1.7, 0.45, color, 0.9, 'plain', {dir: {x: dx / l, z: dz / l}});
    addFlash(x, y, z, 3.6, 0.22, color, 0.85);
    addFlash(x, y, z, 1.8, 0.14, 0xffffff, 0.8);
    if(foe) addFlash(foe.x, foe.y + 1.1, foe.z, 2.2, 0.28, color, 0.7);
    const s = Math.max(8, Math.round(16 * Q.particleMul));
    for(let i = 0; i < s; i++){
      const a = (i + rnd() * 0.6) / s * TAU, sp = 7 + rnd() * 3;
      addStreak(x, y, z, Math.sin(a) * sp, 0.6 + rnd() * 1.4, Math.cos(a) * sp, 0.34 + rnd() * 0.12, 0.7, 0.06, 0, 2.2, i % 3 ? color : 0xffffff, 0);
    }
    const n = Math.max(6, Math.round(14 * Q.particleMul));
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU;
      addMote(true, x + Math.cos(a) * 0.7, pos.y + 0.2 + rnd() * 0.6, z + Math.sin(a) * 0.7,
              Math.cos(a) * 0.5, 1.8 + rnd() * 1.6, Math.sin(a) * 0.5, 0.6 + rnd() * 0.4, 0.24, -0.4, 1.0, MOTION.ascend, [0xffffff, color, deep], 1.0);
    }
  }
  /* 近接の振り終わりの火花。(dx, dz) = 武器の進む向き */
  function slashEnd(x, y, z, dx, dz, color, count){
    const n = Math.max(2, Math.round(count * Q.particleMul));
    for(let i = 0; i < n; i++){
      const sp = 3 + rnd() * 3.5, s = (rnd() - 0.5) * 1.6;
      addStreak(x, y, z, dx * sp - dz * s, 0.6 + rnd() * 1.6, dz * sp + dx * s, 0.16 + rnd() * 0.12, 0.32, 0.035, 7, 2, i % 3 ? color : 0xffffff, 0);
    }
  }
  /* 反撃が強くなっている間、手元から離れる光の粒 1 つ */
  function rewardReady(pos, color){
    addMote(true, pos.x + (rnd() - 0.5) * 0.4, pos.y + (rnd() - 0.5) * 0.4, pos.z + (rnd() - 0.5) * 0.4,
            0, 0.7, 0, 0.5, 0.26, -0.3, 1.0, MOTION.ascend, [0xffffff, color, color], 0.9);
  }

  /* 予兆の着弾(輪が満ちた瞬間)。判定の半径 radius の内側だけ ―― 0.55R から 1.0R へ広がって消える */
  function telegraphRelease(x, y, z, radius, color, tierKey){
    const tier = TELEGRAPH_TIERS[tierKey] || TELEGRAPH_TIERS.normal;
    const R = Math.max(0.3, radius);
    const k = tier.release;
    addRing(x, y + 0.02, z, R * 0.55, R, 0.22 + 0.08 * k, color, Math.min(1, 0.55 + 0.25 * k), 'plain');
    if(tier.innerRim) addRing(x, y + 0.03, z, R * 0.2, R * 0.9, 0.35 + 0.1 * k, 0xffffff, 0.4, 'ripple');
    // 土埃・石片は輪の内側から外縁へ(外へは飛ばさない: 速度 × 寿命 < 残りの距離)
    const n = Math.round((4 + 6 * k) * Q.particleMul);
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU, r0 = R * (0.3 + rnd() * 0.4), room = R - r0;
      const life = 0.35 + rnd() * 0.2, sp = Math.min(3.5, room / life * 0.8);
      addMote(false, x + Math.cos(a) * r0, y + 0.15, z + Math.sin(a) * r0, Math.cos(a) * sp, 0.6 + rnd() * 0.8, Math.sin(a) * sp,
              life, 0.4 + rnd() * 0.3 * k, -0.2, 0.5, MOTION.billow, DUST_LAYERS, 0.42);
    }
    if(k >= 1.3){
      // ボス: 縁から光の筋が立ち昇る(縦の要素。輪の内側)
      const m = Math.round(8 * k * Q.particleMul);
      for(let i = 0; i < m; i++){
        const a = rnd() * TAU, r = R * (0.85 + rnd() * 0.12);
        addStreak(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, 0, 5 + rnd() * 4, 0, 0.25 + rnd() * 0.15, 0.7 + rnd() * 0.6 * k, 0.05, -2, 1.5, i % 2 ? color : 0xffffff, 0);
      }
      addFlash(x, y + 0.4, z, Math.min(5, R * 0.9), 0.14, color, 0.4);
    }
  }

  /* 予兆の「確定」の間、縁から昇る火の粉(ボス・強敵)。n = この瞬間に出す数 */
  function rimSparks(x, y, z, radius, color, n){
    const layers = [0xffffff, color, 0x3a1a10];
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU, r = radius * (0.88 + rnd() * 0.1);
      addMote(true, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, 0, 1.2 + rnd() * 1.6, 0, 0.45 + rnd() * 0.3, 0.16 + rnd() * 0.1, -1, 0.6, MOTION.ascend, layers, 0.85);
    }
  }

  /* 飛翔体の尾。kind: 'mote'(魔弾: 漂って消える魔力の粒)/ 'streak'(矢: 射線に残る細い筋)/ 'precise'(鷹の目: 長く鋭い筋) */
  function trail(pos, dir, color, kind){
    if(kind === 'mote'){
      addMote(true, pos.x + (rnd() - 0.5) * 0.08, pos.y + (rnd() - 0.5) * 0.08, pos.z + (rnd() - 0.5) * 0.08,
              (rnd() - 0.5) * 0.4, 0.2 + rnd() * 0.3, (rnd() - 0.5) * 0.4, 0.35 + rnd() * 0.2, 0.18 + rnd() * 0.08, -0.4, 1.5, MOTION.spiral,
              [0xffffff, color, 0x1a2a5a], 0.8);
    } else {
      const L = kind === 'precise' ? 1.1 : 0.6;
      const dx = dir ? dir.x : 0, dz = dir ? dir.z : 1;
      addStreak(pos.x, pos.y, pos.z, dx * 0.001, 0, dz * 0.001, kind === 'precise' ? 0.2 : 0.12, L, kind === 'precise' ? 0.03 : 0.025, 0, 0, color, 2);
    }
  }

  /* 敵の薙ぎ払い(扇の攻撃)の振り抜きの軌跡。(x, y, z) = 扇の原点(敵の足元)、yaw = 向き、reach = 扇の半径、
     halfAngle = 扇の半角。三日月は扇の内側(半径 0.95 倍・端は半角に合わせて狭める)、土埃も扇の内側だけ */
  function groundSlash(x, y, z, yaw, reach, halfAngle, color, power){
    const R = Math.max(0.5, reach || 2), h = Math.max(0.1, Math.min(Math.PI, halfAngle || 1));
    const kx = slashSpanScale(h);   // 三日月の頂点が扇の半角の内側に収まる縮め(core/vfx-profiles.js)
    const w = Math.max(0.6, Math.min(2, power || 1));
    addCrescent(x, y + 0.05, z, yaw, 0, R * 0.95, 0.32 * w, color, 0.95, true, kx);
    addCrescent(x, y + 0.08, z, yaw, 0, R * 0.7, 0.22 * w, 0xffffff, 0.5, true, kx);
    const n = Math.round((5 + 4 * w) * Q.particleMul);
    for(let i = 0; i < n; i++){
      const a = yaw + (rnd() - 0.5) * 2 * h * 0.9, r = R * (0.45 + rnd() * 0.45);
      const room = R - r, life = 0.35 + rnd() * 0.2, sp = Math.min(2.5, room / life * 0.7);
      addMote(false, x + Math.sin(a) * r, y + 0.1, z + Math.cos(a) * r, Math.sin(a) * sp, 0.4 + rnd() * 0.6, Math.cos(a) * sp,
              life, 0.4 + rnd() * 0.3, -0.2, 0.5, MOTION.billow, DUST_LAYERS, 0.4);
    }
  }

  /* 詠唱(魔力の蓄積)。pos = 杖の先、dir = 向き。kind: 'gather'(魔法使い: 周りから粒が集まって弾ける)/
     'rune'(魔導士: 向きに垂直な符の輪 + 渦を巻く粒)。power = 段の強さ(フィニッシュで大きい) */
  function cast(pos, dir, color, kind, power){
    const w = Math.max(0.6, Math.min(1.6, power || 1));
    const layers = [0xffffff, color, 0x1a2a5a];
    addFlash(pos.x, pos.y, pos.z, 0.7 * w, 0.09, color, 0.7);
    const n = Math.max(3, Math.round((kind === 'rune' ? 8 : 6) * w * Q.particleMul));
    for(let i = 0; i < n; i++){
      const a = rnd() * TAU, r = 0.5 + rnd() * 0.3, h = (rnd() - 0.5) * 0.5;
      const sx = pos.x + Math.cos(a) * r, sy = pos.y + h, sz = pos.z + Math.sin(a) * r;
      const life = 0.18 + rnd() * 0.1;
      // 杖の先へ集まる(寿命のうちに中心へ届く速さ)。魔導士はさらに符の輪(下)
      addMote(true, sx, sy, sz, (pos.x - sx) / life, (pos.y - sy) / life, (pos.z - sz) / life, life, 0.12 + rnd() * 0.08, 0, 0,
              MOTION.spray, layers, 0.85);
    }
    if(kind === 'rune' && dir){
      addRing(pos.x + dir.x * 0.25, pos.y, pos.z + dir.z * 0.25, 0.15, 0.55 * w, 0.32, color, 0.85, 'rune', { dir });
    }
  }

  /* 引き絞りの一矢(BOW-ULT-001)。drawFull = 引き切った合図、greatShot = 放した瞬間と射線、pierce = 貫いた敵 */
  function drawFull(pos, dir, color){
    addFlash(pos.x, pos.y, pos.z, 1.3, 0.16, color, 0.9);
    addRing(pos.x, pos.y, pos.z, 1.0, 0.12, 0.22, color, 0.9, 'plain', { dir });
  }
  function greatShot(pos, dir, len, floorY, color, power){
    const w = Math.max(0.6, Math.min(1.3, power || 1));
    addFlash(pos.x, pos.y, pos.z, 2.0 * w, 0.14, color, 1);
    [0.5, 2.6, 5.4].forEach((d, i)=> addRing(pos.x + dir.x * d, pos.y - 0.10 * i, pos.z + dir.z * d, 0.15, (0.95 - i * 0.22) * w, 0.30 + i * 0.05, color, 0.85 - i * 0.18, 'plain', { dir }));
    // 射線に残る筋: 細い白の芯と、色の帯
    const n = Math.max(3, Math.round(len / 2.4 * Q.particleMul)), seg = len / n;
    for(let i = 0; i < n; i++){
      const d = (i + 1) * seg, x = pos.x + dir.x * d, z = pos.z + dir.z * d, y = pos.y + (floorY + 1.1 - pos.y) * Math.min(1, d / 8);
      addStreak(x, y, z, dir.x * 0.001, 0, dir.z * 0.001, 0.30 + 0.16 * (i / n), seg * 1.15, 0.20 * w, 0, 0, color, 1);
      addStreak(x, y, z, dir.x * 0.001, 0, dir.z * 0.001, 0.22 + 0.10 * (i / n), seg * 1.15, 0.07 * w, 0, 0, 0xffffff, 1);
      const s = rnd() < 0.5 ? -1 : 1, sp = 1.4 + rnd() * 1.6;     // 矢の風で、床の埃が左右へ割れる
      addMote(false, x, floorY + 0.12, z, dir.z * s * sp, 0.4 + rnd() * 0.5, -dir.x * s * sp, 0.45 + rnd() * 0.25, 0.45 + rnd() * 0.35, -0.2, 0.6, MOTION.billow, DUST_LAYERS, 0.42);
    }
  }
  /* 詠唱弾の着弾(GXR-004-7)。床の輪は巻き込む範囲そのもの。others = 巻き込んだ数。多いほど濃く、光の柱が立つ */
  function castBurst(pos, floorY, color, radius, others){
    const m = Math.min(3, others | 0), fy = floorY + 0.07;
    addRing(pos.x, fy, pos.z, radius * 0.25, radius, 0.34 + m * 0.06, color, 0.7 + m * 0.1, 'plain');
    if(!m) return;
    addRing(pos.x, fy + 0.02, pos.z, radius * 0.1, radius * 0.75, 0.42, color, 0.9, 'ripple');
    addFlash(pos.x, pos.y, pos.z, 1.8 + m * 0.5, 0.16, color, 0.9);
    const n = Math.max(4, Math.round((5 + m * 4) * Q.particleMul));
    for(let i = 0; i < n; i++){
      const a = (i + rnd()) / n * TAU;
      addStreak(pos.x + Math.cos(a) * radius * 0.5, fy + 0.1, pos.z + Math.sin(a) * radius * 0.5, Math.cos(a) * 1.5, 5 + rnd() * 3 + m, Math.sin(a) * 1.5, 0.3 + rnd() * 0.14, 0.8, 0.06, 6, 2, i % 3 ? color : 0xffffff, 0);
    }
  }
  function pierce(pos, dir, color, power){
    const w = Math.max(0.6, Math.min(1.4, power || 1));
    addFlash(pos.x, pos.y, pos.z, 1.5 * w, 0.12, 0xffffff, 1);
    addRing(pos.x + dir.x * 0.4, pos.y, pos.z + dir.z * 0.4, 0.15, 1.3 * w, 0.28, color, 0.95, 'ragged', { dir });
    const n = Math.max(3, Math.round(9 * w * Q.particleMul));
    for(let i = 0; i < n; i++){
      const sp = 7 + rnd() * 7, a = (rnd() - 0.5) * 0.7, c = Math.cos(a), s = Math.sin(a);
      addStreak(pos.x, pos.y, pos.z, (dir.x * c - dir.z * s) * sp, (rnd() - 0.35) * 3, (dir.z * c + dir.x * s) * sp, 0.22 + rnd() * 0.16, 0.55, 0.05, 6, 2, rnd() < 0.4 ? 0xffffff : color, 1);
    }
  }

  /* ================= 更新 ================= */
  let pixel = 1;
  function update(dt){
    dt = Math.max(0, Math.min(0.1, dt || 0));
    // --- 筋 ---
    for(let i = 0; i < stN; i++){
      const o = i * ST;
      st[o + 6] += dt;
      if(st[o + 6] >= st[o + 7]){
        // 末尾と入れ替えて詰める(配列は伸び縮みしない)
        stN--;
        if(i !== stN){ st.copyWithin(o, stN * ST, stN * ST + ST); }
        i--; continue;
      }
      const drag = Math.max(0, 1 - st[o + 11] * dt);
      st[o + 3] *= drag; st[o + 5] *= drag; st[o + 4] = st[o + 4] * drag - st[o + 10] * dt;
      st[o] += st[o + 3] * dt; st[o + 1] += st[o + 4] * dt; st[o + 2] += st[o + 5] * dt;
    }
    for(let i = 0; i < stN; i++){
      const o = i * ST;
      const k = st[o + 6] / st[o + 7];
      const vx = st[o + 3], vy = st[o + 4], vz = st[o + 5];
      const sp = Math.hypot(vx, vy, vz);
      _v.set(vx, vy, vz);
      if(sp > 1e-6) _v.divideScalar(sp); else _v.set(0, 0, 1);
      _q.setFromUnitVectors(_up, _v);
      // 頭が先、尾が後ろ: 位置から速度の逆へ長さぶん下げる
      const fixed = st[o + 15] > 0;
      const len = st[o + 8] * (fixed ? 1 : (0.5 + 0.5 * Math.min(1, sp / 6)) * (1 - 0.5 * k));
      const w = st[o + 9] * (1 - 0.6 * k);
      _s.set(w, w, len);
      _m4.compose(_v.set(st[o] - (sp > 1e-6 ? vx / sp : 0) * len, st[o + 1] - (sp > 1e-6 ? vy / sp : 0) * len, st[o + 2] - (sp > 1e-6 ? vz / sp : 1) * len), _q, _s);
      stMesh.setMatrixAt(i, _m4);
      // 雷は明滅(2 回瞬く)。他は芯から外へ冷める
      const fl = st[o + 15] === 1 ? (Math.sin(k * Math.PI * 4) > -0.2 ? 1 : 0.25) : 1;
      const f = (1 - k) * (1 - k) * fl;
      _c.setRGB(st[o + 12] * f, st[o + 13] * f, st[o + 14] * f);
      stMesh.setColorAt(i, _c);
    }
    stMesh.count = stN;
    stMesh.visible = stN > 0;
    if(stN > 0){ stMesh.instanceMatrix.needsUpdate = true; stMesh.instanceColor.needsUpdate = true; }

    // --- 破片 ---
    for(let i = 0; i < shN; i++){
      const o = i * SH;
      sh[o + 6] += dt;
      if(sh[o + 6] >= sh[o + 7]){
        shN--;
        if(i !== shN) sh.copyWithin(o, shN * SH, shN * SH + SH);
        i--; continue;
      }
      sh[o + 4] -= 24 * dt;
      sh[o] += sh[o + 3] * dt; sh[o + 1] += sh[o + 4] * dt; sh[o + 2] += sh[o + 5] * dt;
      if(sh[o + 1] < sh[o + 9] + 0.04){
        sh[o + 1] = sh[o + 9] + 0.04;
        if(sh[o + 4] < 0) sh[o + 4] *= -0.35;       // 床で跳ねる
        sh[o + 3] *= 0.6; sh[o + 5] *= 0.6; sh[o + 13] *= 0.7;
      }
      sh[o + 10] += sh[o + 13] * dt; sh[o + 11] += sh[o + 13] * 0.7 * dt;
    }
    for(let i = 0; i < shN; i++){
      const o = i * SH;
      const k = sh[o + 6] / sh[o + 7];
      const s = sh[o + 8] * (k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25);
      _e.set(sh[o + 10], sh[o + 11], sh[o + 12]);
      _q.setFromEuler(_e);
      _m4.compose(_v.set(sh[o], sh[o + 1], sh[o + 2]), _q, _s.set(s, s, s));
      shMesh.setMatrixAt(i, _m4);
      shMesh.setColorAt(i, _c.setRGB(sh[o + 14], sh[o + 15], sh[o + 16]));
    }
    shMesh.count = shN;
    shMesh.visible = shN > 0;
    if(shN > 0){ shMesh.instanceMatrix.needsUpdate = true; shMesh.instanceColor.needsUpdate = true; }

    // --- 粒 ---
    for(let k = 0; k < 2; k++){
      const a = mo[k], pts = motes[k];
      const P = pts.geometry.attributes.position.array, C = pts.geometry.attributes.aColor.array;
      const S = pts.geometry.attributes.aSize.array, A = pts.geometry.attributes.aAlpha.array;
      let n = moN[k];
      for(let i = 0; i < n; i++){
        const o = i * MO;
        a[o + 6] += dt;
        if(a[o + 6] >= a[o + 7]){
          n--;
          if(i !== n) a.copyWithin(o, n * MO, n * MO + MO);
          i--; continue;
        }
        const motion = a[o + 11];
        const drag = Math.max(0, 1 - a[o + 10] * dt);
        a[o + 3] *= drag; a[o + 5] *= drag;
        a[o + 4] = a[o + 4] * (motion === MOTION.billow ? drag : 1) - a[o + 9] * dt;
        if(motion === MOTION.spiral && a[o + 15] > 0){
          a[o + 14] += a[o + 16] * dt;
          a[o + 12] += a[o + 3] * dt; a[o + 13] += a[o + 5] * dt;
          a[o] = a[o + 12] + Math.cos(a[o + 14]) * a[o + 15];
          a[o + 2] = a[o + 13] + Math.sin(a[o + 14]) * a[o + 15];
          a[o + 15] *= Math.max(0, 1 - 0.8 * dt);
        } else {
          if(motion === MOTION.rise || motion === MOTION.billow){ a[o + 3] += Math.sin(a[o + 6] * 7 + i) * 0.6 * dt; }
          a[o] += a[o + 3] * dt; a[o + 2] += a[o + 5] * dt;
        }
        a[o + 1] += a[o + 4] * dt;
      }
      moN[k] = n;
      for(let i = 0; i < n; i++){
        const o = i * MO;
        const t = a[o + 6] / a[o + 7];
        P[i * 3] = a[o]; P[i * 3 + 1] = a[o + 1]; P[i * 3 + 2] = a[o + 2];
        // 色: 芯 → 中(前半)→ 外(後半)
        let r, g, b;
        if(t < 0.35){ const f = t / 0.35; r = a[o + 17] + (a[o + 20] - a[o + 17]) * f; g = a[o + 18] + (a[o + 21] - a[o + 18]) * f; b = a[o + 19] + (a[o + 22] - a[o + 19]) * f; }
        else { const f = (t - 0.35) / 0.65; r = a[o + 20] + (a[o + 23] - a[o + 20]) * f; g = a[o + 21] + (a[o + 24] - a[o + 21]) * f; b = a[o + 22] + (a[o + 25] - a[o + 22]) * f; }
        C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b;
        const grow = a[o + 11] === MOTION.billow ? 1 + t * 1.2 : 1 - 0.4 * t;
        S[i] = a[o + 8] * grow;
        const fadeIn = Math.min(1, a[o + 6] / 0.05);
        const fl = a[o + 11] === MOTION.rise ? 0.75 + 0.25 * Math.sin(a[o + 6] * 30 + i) : 1;
        A[i] = a[o + 26] * fadeIn * (1 - t) * fl;
      }
      pts.geometry.setDrawRange(0, n);
      pts.visible = n > 0;
      if(n > 0){
        pts.material.uniforms.uPixel.value = pixel;
        pts.geometry.attributes.position.needsUpdate = true;
        pts.geometry.attributes.aColor.needsUpdate = true;
        pts.geometry.attributes.aSize.needsUpdate = true;
        pts.geometry.attributes.aAlpha.needsUpdate = true;
      }
    }

    // --- 輪 ---
    for(let i = 0; i < rings.length; i++){
      const r = rings[i];
      if(!r.on) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.life);
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      r.mat.opacity = r.peak * Math.pow(1 - k, 1.4);
      if(r.spin && !r.vertical) r.mesh.rotateY(r.spin * dt);
      if(k >= 1){ r.on = false; r.mesh.visible = false; r.mat.opacity = 0; }
    }
    // --- 閃光 ---
    for(let i = 0; i < flashes.length; i++){
      const f = flashes[i];
      if(!f.on) continue;
      f.t += dt;
      const k = Math.min(1, f.t / f.life);
      // 一瞬で開き(最初の 20%)、すぐ萎む
      const open = k < 0.2 ? k / 0.2 : 1;
      f.s.scale.setScalar(f.size * (0.6 + 0.4 * open) * (1 + 0.15 * k));
      f.mat.opacity = f.peak * (k < 0.2 ? 1 : Math.pow(1 - (k - 0.2) / 0.8, 2));
      if(k >= 1){ f.on = false; f.s.visible = false; f.mat.opacity = 0; }
    }
    // --- 三日月 ---
    for(let i = 0; i < crescents.length; i++){
      const c = crescents[i];
      if(!c.on) continue;
      c.t += dt;
      const k = Math.min(1, c.t / c.life);
      // 振り抜く: 横幅が一気に開き(最初の 25%)、打撃の向きへ少し進みながら薄れる
      const open = k < 0.25 ? 1 - Math.pow(1 - k / 0.25, 3) : 1;
      c.mesh.scale.set(c.size * c.kx * (0.35 + 0.65 * open), c.size, c.size * (c.drift > 0 ? 1 + 0.1 * k : 1));
      c.mesh.position.x += c.dx * dt * c.drift; c.mesh.position.z += c.dz * dt * c.drift;
      c.mat.opacity = c.peak * (k < 0.3 ? 1 : Math.pow(1 - (k - 0.3) / 0.7, 1.6));
      if(k >= 1){ c.on = false; c.mesh.visible = false; c.mat.opacity = 0; }
    }
  }

  function clear(){
    stN = 0; shN = 0; moN[0] = 0; moN[1] = 0;
    stMesh.count = 0; stMesh.visible = false;
    shMesh.count = 0; shMesh.visible = false;
    motes.forEach(p=>{ p.geometry.setDrawRange(0, 0); p.visible = false; });
    rings.forEach(r=>{ r.on = false; r.mesh.visible = false; r.mat.opacity = 0; });
    flashes.forEach(f=>{ f.on = false; f.s.visible = false; f.mat.opacity = 0; });
    crescents.forEach(c=>{ c.on = false; c.mesh.visible = false; c.mat.opacity = 0; });
  }

  function setQuality(idx){
    qIdx = Number.isInteger(idx) ? idx : 1;
    Q = vfxQuality(qIdx);
    // 予算を下げた時は、上限を越えた分をその場で畳む(作り直さない)
    stN = Math.min(stN, Q.streakCap); shN = Math.min(shN, Q.shardCap);
    moN[0] = Math.min(moN[0], Q.moteCap); moN[1] = Math.min(moN[1], Q.moteCap);
  }
  function setPixelRatio(pr){ pixel = Number.isFinite(pr) && pr > 0 ? pr : 1; }

  /* 動いている数(E2E・計測・リークの確認) */
  function stats(){
    let r = 0, f = 0, c = 0;
    rings.forEach(x=>{ if(x.on) r++; }); flashes.forEach(x=>{ if(x.on) f++; }); crescents.forEach(x=>{ if(x.on) c++; });
    return { streaks: stN, shards: shN, motesAdd: moN[0], motesNormal: moN[1], rings: r, flashes: f, crescents: c,
             active: stN + shN + moN[0] + moN[1] + r + f + c, objects: objects.length, quality: qIdx };
  }

  /* 共有の形・材質(05b の事前準備・破棄しない一覧) */
  function geometries(){ return [stGeo, shGeo, crGeo, ringGeos.plain, ringGeos.ragged, ringGeos.rune, ringGeos.ripple].concat(motes.map(m=> m.geometry)); }

  return { root, objects, impact, elementBurst, cast, groundSlash, boltLine, incoming, death, dust, sparkle, reward, perfectDodge, rewardReady, slashEnd, drawFull, greatShot, pierce, castBurst, telegraphRelease, rimSparks, trail,
           update, clear, setQuality, setPixelRatio, stats, geometries,
           get quality(){ return qIdx; } };
}

const DUST_LAYERS = Object.freeze([0xb8ab98, 0x8a7d6a, 0x4a4238]);
const INCOMING_LAYERS = Object.freeze([0xff8a7a, 0x8a1a14, 0x1a0606]);
const SHARD_COLORS = Object.freeze([0x9a9488, 0x6e6a62, 0xb8b0a0, 0x58524a]);
