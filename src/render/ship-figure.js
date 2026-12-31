/* 幽霊船の敵の作り直した姿(ENEMY-REBUILD-001、GLB は tools/blender/nextgen/ship.py)。
   今までの組み立て(16-foes-sea-clock.js の軸)は見えない骨組みとして残し、AI と今までの姿勢が動かした軸の行列をそのまま骨へ写す。
   だから当たる時刻・届く所・溜めの形は変わらない。ここで足すのは 3 つだけ:
     ・床に突く物(溺死船員の拳・異形の脚)は、踏み替えるまで床の同じ所に残す
     ・振る時に体ごと捻る・沈む
     ・霧と水へ透ける裾、目と刃の光、残像
   帰港を望む船長は軸が少ないので、姿勢ごとここで決める(updateCaptainFigure)。 */
import * as THREE from 'three';
import { clamp, createFoeFigure, dressMaterial, makeFigure, pieceOn, readTint, tint, toward, turnPiece } from './foe-figure.js';
import { fadeByHeight, shift } from './village-figure.js';
import { captainAttackPlan, CAPTAIN_SHIFT_SEC } from '../core/ghostship-captain.js';

const I = new THREE.Matrix4(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _g = new THREE.Matrix4(), _gi = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const _h = new THREE.Vector3(), _k = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _w = new THREE.Vector3();
const wave = (t, w, p = 0) => Math.sin(t * w + p);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* 骨の名前 → 今までの軸 */
const AXES = {
  phantom: M => ({ torso: M.foeTorso, neck: M.neck, skull: M.foeSkull, armR: M.foeArmR, elbow1: M.foeElbow1, elbow2: M.foeElbow2, blade: M.foeBlade, armL: M.foeArmL,
    ribbon0: M.foeRibbons[0].p, ribbon1: M.foeRibbons[1].p, cloak: M.foeStreamers[0].p, tail0: M.foeTail[0], tail1: M.foeTail[1], tail2: M.foeTail[2] }),
  drowned: M => ({ upper: M.foeCoat, torso: M.foeTorso, neck: M.neck, armL: M.foeArmL, elbowL: M.foeElbowL, armR: M.foeArmR, elbowR: M.foeElbowR, legL: M.foeLegs[0], legR: M.foeLegs[1],
    rag0: M.foeRags[0].p, rag1: M.foeRags[1].p, rag2: M.foeRags[2].p, anchor: M.foeAnchor, ...Object.fromEntries(M.foeWeed.map(w => ['weed' + w.i, w.p])) }),
  abyss: M => ({ neck: M.neck, lure: M.foeLure, bulb: M.foeBulb, ...Object.fromEntries([...M.foePlates.map((p, i) => ['plate' + i, p]), ...M.foeJaws.map((p, i) => ['jaw' + i, p]),
    ...M.foeTentacles.flatMap(c => [['tent' + c.i, c.p], ['tip' + c.i, c.q]]), ...M.foeArms.flatMap(a => [['hip' + a.i, a.sh], ['knee' + a.i, a.el]])]) }),
  crew: M => ({ neck: M.neck, armL: M.gsArmL, armR: M.gsArmR }),
};
const FAMILY = { phantomSailor: 'phantom', phantomEcho: 'phantom', drownedSailor: 'drowned', anchorDrowned: 'drowned', abyssCrawler: 'abyss', abyssMutant: 'abyss', deckhand: 'crew' };
const BASE = { phantom: 0.30, drowned: 0.15, abyss: 0.20, crew: 0.30 };   // 暗い船の中で、自分の模様の色のまま読める明るさ(光源は足さない)

const REACH = { anchorDrowned: 3.2, abyssCrawler: 1.6, abyssMutant: 1.6 };

export const rel = (o, top) => { const m = new THREE.Matrix4(); for(; o && o !== top; o = o.parent){ o.updateMatrix(); m.premultiply(o.matrix); } return m; };

export function createShipFigure(entry, kind, spec, en){
  const M = en.mob, family = FAMILY[kind], node = spec.node || kind;
  if(spec.fade) fadeByHeight(entry.nodes.get(node), spec.fade);
  const ax = AXES[family](M), trail = M.foeTrail || null;
  const F = createFoeFigure(entry, node, spec, en, [M.foeMist, M.foePuddle, M.foeWisp, ...(M.foeDrops || []).map(d => d.m)]);
  stripRaw(F);
  if(REACH[kind]) F.fig.boundingSphere.radius *= REACH[kind];   // 投げた錨・伸びる前脚も同じ 1 枚なので、体が画面の外でも描く
  F.sea = family; F.M = M; F.stamp = 0; F.w = 0;
  bindBones(F, ax, kind); const by = F.by;
  const m = F.fig.material;
  m.emissiveMap = m.map; F.glow = BASE[family];
  m.transparent = true; F.fade = true; m.needsUpdate = true;   // 壁越しの影の後に体を描く(先に描くと、長い腕や脚の後ろの自分の体に影の色が出る)
  if(spec.fade) m.vertexColors = true;
  const gl = entry.nodes.get(node + '_glow');
  if(gl) glowOn(F, gl, M.foeEyeMat ? new THREE.MeshBasicMaterial() : crewEyes());
  if(family === 'phantom'){
    const src = entry.nodes.get(node + '_blade');
    F.blade = pieceOn(F.rig, 'blade', src, dressMaterial(src, F.own));
    // 刃の縁の点(静止の座標)。振りで床へ入る分だけ、肩から腕ごと持ち上げる
    const q = F.blade.mesh.geometry.attributes.position, to = rel(F.blade.mesh, F.root), step = Math.max(1, Math.floor(q.count / 24));
    F.edge = Array.from({ length: Math.floor(q.count / step) }, (_, i) => new THREE.Vector3().fromBufferAttribute(q, i * step).applyMatrix4(to));
    F.arm = ['armR', 'elbow1', 'elbow2', 'blade'].map(n => by.get(n));
    if(M.foeWisp) wispOn(F, M);
    if(trail) F.trail = afterimages(F, trail);
  }
  if(family === 'drowned') F.limbs = ['L', 'R'].map((s, i) => limb(F, 'arm' + s, 'elbow' + s, -1, i ? 0.72 : 0.69, new THREE.Vector3((i ? 1 : -1) * 0.70, 0, 0.56), i, 'x'));
  if(family === 'abyss') F.limbs = M.foeArms.map(a => {
    const front = a.front, s = a.sh.userData.side, L = limb(F, 'hip' + a.i, 'knee' + a.i, 1, front ? 1.42 : a.i === 4 ? 1.10 : 1.27, null, [0, 1, 1, 0, 0, 1][a.i], 'z');
    L.home.set(s * (front ? 1.15 : [0, 0, 1.12, 1.12, 1.0, 1.05][a.i]), 0, [0.86, 0.86, 0.05, 0.05, -0.72, -0.78][a.i]); L.front = front;
    return L;
  });
  return F;
}

/* 骨ごとに、今までの軸の静止の行列(型に書いてある)と、骨の静止の行列を控える */
export function bindBones(F, ax, kind){
  const arm = F.root.children[0].userData.sf_foe ? F.root.children[0] : F.root.getObjectByProperty('type', 'Bone').parent, ud = arm.userData;
  F.base = rel(arm, F.root); F.baseInv = F.base.clone().invert();
  F.list = [];
  const by = new Map();
  for(const r of F.rig.order){
    const o = ax[r.name] || null, piv = ud['piv_' + r.name];
    if(o && !piv) throw new Error(kind + ': no rest for ' + r.name);
    const n = { r, name: r.name, o, inv: piv ? new THREE.Matrix4().fromArray(piv).invert() : null, piv: piv ? new THREE.Matrix4().fromArray(piv) : null, rest: rel(r.b, F.root), S: new THREE.Matrix4(), P: new THREE.Matrix4(), W: new THREE.Matrix4(), up: r.parent ? by.get(r.parent.name) : null };
    r.b.matrixAutoUpdate = false;
    by.set(r.name, n); F.list.push(n);
  }
  F.by = by; F.cache = new Map(); F.B = new THREE.Matrix4(); F.vel = new THREE.Vector3(); F.last = null;
  F.parents = F.parents || new Map();   // 絵として外した軸(歯車・針)の、外す前の親
}
/* 敵の群れの、今の向きと位置。solve / keepBladeUp / stepLimbs が読む */
export function world(g){ _g.compose(g.position, _q.setFromEuler(g.rotation), g.scale); _gi.copy(_g).invert(); return _g; }
/* 決めた行列(S = 静止からの動き)を骨へ書く */
export function toBones(F){
  for(const n of F.list){
    n.W.multiplyMatrices(n.S, n.rest);
    n.r.b.matrix.copy(n.up ? _a.copy(n.up.W).invert() : F.baseInv).multiply(n.W);
    n.r.b.matrixWorldNeedsUpdate = true;
  }
}

/* 型には光る所・帆も骨つきのまま入っている。複製で付いてきた塗る前の写しは外す(自分の材質で建て直す) */
export function stripRaw(B){
  const raw = [];
  B.root.traverse(o => { if(o.isSkinnedMesh && ![B.fig, B.far, B.proxy, B.xray].includes(o)) raw.push(o); });
  raw.forEach(o => { o.parent.remove(o); o.skeleton.dispose(); });
}

/* 頭頂の霊の炎: 三筋の細い炎。根元は濃く、先へ消える */
let _wispGeo = null;
function wispGeometry(){
  if(_wispGeo) return _wispGeo;
  const pos = [], col = [], idx = [], R = 7, N = 9;
  for(const [x, z, h, bend, r] of [[0, 0, 0.44, 0.055, 0.042], [0.035, 0.015, 0.30, 0.10, 0.028], [-0.032, -0.012, 0.25, -0.07, 0.026]]){
    const at = pos.length / 3;
    for(let i = 0; i <= N; i++){
      const t = i / N, q = r * Math.pow(1 - t, 0.8) * (0.55 + 1.5 * t * (1 - t) + 0.45 * (1 - t));
      const cx = x + bend * Math.sin(t * 4.2) * t, cz = z + bend * 0.5 * Math.sin(t * 5 + 1) * t, a = Math.pow(1 - t, 1.3) * Math.min(1, t * 6 + 0.35);
      for(let j = 0; j < R; j++){ const b = j / R * Math.PI * 2; pos.push(cx + q * Math.cos(b), -0.17 + h * t, cz + q * Math.sin(b)); col.push(1, 1, 1, a); }
      if(i < N) for(let j = 0; j < R; j++){ const a0 = at + i * R + j, a1 = at + i * R + (j + 1) % R; idx.push(a0, a0 + R, a1, a1, a0 + R, a1 + R); }
    }
  }
  _wispGeo = new THREE.BufferGeometry();
  _wispGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); _wispGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); _wispGeo.setIndex(idx); _wispGeo.computeVertexNormals();
  return _wispGeo;
}
/* 頭の骨に付ける(体を捻っても頭から離れない)。揺れ・伸びは今までの動きのまま */
function wispOn(F, M){
  const o = M.foeWisp, n = F.by.get('skull'), w = new THREE.Group();
  const m = o.material.clone(); m.vertexColors = true; m.side = THREE.DoubleSide; m.forceSinglePass = true; o.material = m; F.wisp = m;
  o.geometry = wispGeometry(); o.userData.foeFigure = true;
  _a.copy(n.rest).invert().multiply(_b.copy(n.inv).invert()).decompose(w.position, w.quaternion, w.scale);
  const at = new THREE.Group(); at.position.copy(o.position); o.position.set(0, 0, 0); at.add(o); w.add(at); n.r.b.add(w);
}

let _crewEyes = null;
function crewEyes(){ return _crewEyes || (_crewEyes = new THREE.MeshBasicMaterial({ color: 0x9ad0e8 })); }

/* 光る所(目・疑似餌・珊瑚)は別の 1 枚。色と明るさは、今までの姿勢が決めている材質(M.foeEyeMat)を毎フレーム写す(shine) */
export function glowOn(F, src, mat){
  const g = new THREE.SkinnedMesh(src.geometry, mat);
  F.fig.parent.add(g);
  g.position.copy(src.position); g.quaternion.copy(src.quaternion); g.scale.copy(src.scale);
  g.bind(F.fig.skeleton, src.bindMatrix);
  g.boundingSphere = F.fig.boundingSphere; g.castShadow = false; g.userData.noOutline = true; g.userData.foeFigure = true;
  F.eyes = g;
  return g;
}

/* 残像: 少し前の姿そのもの(骨の行列の控え)を、粗い形で世界に置く */
function afterimages(F, groups){
  const sk = F.fig.skeleton, len = 14, hist = Array.from({ length: len }, () => new Float32Array(sk.bones.length * 16));
  const T = { hist, n: 0, skeletons: [] };
  groups.forEach((tr, i) => {
    const mat = tr.children[0].material;
    while(tr.children.length) tr.remove(tr.children[0]);
    const s2 = new THREE.Skeleton(sk.bones, sk.boneInverses), m = new THREE.SkinnedMesh(F.far.geometry, mat);
    s2.update = function(){ const h = hist[(T.n - 1 - Math.min(T.n - 1, 5 + i * 6) + len * 1000) % len]; if(T.n > 0){ this.boneMatrices.set(h); if(this.boneTexture) this.boneTexture.needsUpdate = true; } };
    m.bind(s2, F.far.bindMatrix); m.bindMode = 'detached'; m.bindMatrixInverse.identity();
    m.updateMatrixWorld = function(){ this.matrixWorld.identity(); };   // 骨の行列が世界の座標を持っている
    m.frustumCulled = false; m.castShadow = false; m.userData.noOutline = true; m.userData.foeFigure = true;
    tr.add(m); T.skeletons.push(s2);
  });
  return T;
}

export function disposeShipFigure(F){
  F.fig.skeleton.dispose(); F.far.skeleton.dispose();
  if(F.eyes && F.eyes.material !== _crewEyes) F.eyes.material.dispose();
  if(F.trail) F.trail.skeletons.forEach(s => s.dispose());
}

export function limb(F, a, b, su, lo, home, group, ref){
  const A = F.by.get(a), B = F.by.get(b);
  return { A, B, su, ref, group, up: A.r.pos.distanceTo(B.r.pos), lo, home: home || new THREE.Vector3(), p: null, from: new THREE.Vector3(), t: -1, w: 0, tip: new THREE.Vector3(0, -lo, 0) };
}

/* 今までの軸の行列(敵の群れの座標) */
export function axis(F, o){
  if(o === F.top) return I;
  let c = F.cache.get(o);
  if(!c){ c = { m: new THREE.Matrix4(), t: -1 }; F.cache.set(o, c); }
  if(c.t !== F.stamp){ c.t = F.stamp; o.updateMatrix(); c.m.multiplyMatrices(axis(F, o.parent || F.parents.get(o)), o.matrix); }
  return c.m;
}

/* 進み。ワープは数えない */
export function track(F, g, dt){
  const p = g.position;
  if(!F.last) F.last = p.clone();
  _d.copy(p).sub(F.last); _d.y = 0; F.last.copy(p);
  const far = _d.length() > 1.2, k = 1 - Math.exp(-10 * dt);
  if(far) F.vel.multiplyScalar(1 - k); else F.vel.lerp(_d.multiplyScalar(1 / dt), k);
  const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
  F.vx = F.vel.x * c - F.vel.z * s; F.vz = F.vel.x * s + F.vel.z * c;
  return far;
}

/* 足(拳)を床に残し、離れ過ぎたら組ごとに踏み替える */
export function stepLimbs(F, dt, floorY, warp, dur, near, lift){
  const L = F.limbs, sp = Math.hypot(F.vel.x, F.vel.z);
  const d0 = Math.min(dur, sp > 0.3 ? Math.max(0.10, 0.55 / sp) : dur);
  for(const l of L){
    _t.copy(l.home).applyMatrix4(_g); _t.y = floorY;
    if(!l.p || warp){ l.p = (l.p || new THREE.Vector3()).copy(_t); l.t = -1; }
    if(l.t < 0){
      const d = Math.hypot(_t.x - l.p.x, _t.z - l.p.z), other = L.some(q => q.group !== l.group && q.t >= 0);
      if(d > near && !other || d > near * 3.2){ l.t = 0; l.from.copy(l.p); }
    }
    if(l.t >= 0){
      l.t += dt / d0;
      _t.addScaledVector(F.vel, d0 * 0.85); _t.y = floorY;
      const e = smooth(l.t);
      l.p.lerpVectors(l.from, _t, e); l.p.y = floorY + Math.sin(Math.PI * Math.min(1, l.t)) * lift;
      if(l.t >= 1){ l.t = -1; l.p.y = floorY; }
    }
  }
}

/* 2 本の骨を、先が目標に着くように置く。out = 膝(肘)の張る向き(敵の群れの座標)。届かない分は先の骨が伸びる */
export function solve(F, l, out){
  const A = l.A, B = l.B;
  _h.setFromMatrixPosition(A.P);
  _k.copy(l.aim || l.tip); if(!l.aim) _k.applyMatrix4(B.P);   // 攻撃での先(今までの軸、または決めた所)
  _t.copy(l.p).lerp(_k.applyMatrix4(_g), l.w);
  _t.y = Math.max(_t.y, F.floor); _t.applyMatrix4(_gi);     // 床より下へは入れない
  _y.subVectors(_t, _h);
  const d = Math.max(0.05, _y.length()); _y.multiplyScalar(1 / d);
  const lo = Math.max(l.lo, d - l.up * 0.985), a = clamp((l.up * l.up + d * d - lo * lo) / (2 * l.up * d), -1, 1);
  _z.setFromMatrixPosition(B.P).sub(_h);                  // 攻撃では今までの膝の側へ
  _x.copy(out).lerp(_z, l.w * 0.9);
  _x.addScaledVector(_y, -_x.dot(_y));
  if(_x.lengthSq() < 1e-6) _x.set(0, 1, 0).addScaledVector(_y, -_y.y);
  _x.normalize();
  _k.copy(_h).addScaledVector(_y, l.up * a).addScaledVector(_x, l.up * Math.sqrt(Math.max(0, 1 - a * a)));
  place(l, A, _h, _w.subVectors(_k, _h).multiplyScalar(l.su), 1);
  _d.subVectors(_k, _t);
  place(l, B, _k, _d, Math.max(1, _d.length() / l.lo));
}
/* 骨の行列: 局所の y を dir へ向け、もう 1 本の軸は今までの軸から取る(ねじれない) */
const _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3(), _pm = new THREE.Matrix4();
export function place(l, n, at, dir, len){
  _c1.copy(dir).normalize();
  const i = l.ref === 'x' ? 0 : 2, e = n.P.elements;
  const v = i ? _c2 : _c0, w = i ? _c0 : _c2;
  v.set(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]); v.addScaledVector(_c1, -v.dot(_c1)).normalize();
  if(i) w.crossVectors(_c1, v); else w.crossVectors(v, _c1);
  _pm.makeBasis(_c0, _c1, _c2).scale(_s.set(1, len, 1)).setPosition(at);
  n.S.multiplyMatrices(_pm, n.inv); n.done = true;
}

export function updateShipFigure(F, en, dt, floorY){
  if(!(dt > 0)) return;
  const M = en.mob, g = en.group;
  F.top = g; F.stamp++; F.time += dt;
  const warp = track(F, g, dt);
  F.floor = floorY - 0.03;
  world(g);
  const A = POSES[F.sea](F, en, M, dt);   // 体ごとの動き(F.B)を決め、床に突く重みを返す
  // ---- 軸 → 体を足した行列 ----
  for(const n of F.list){
    n.done = false;
    if(n.o){ n.P.multiplyMatrices(A.free && A.free.has(n.name) ? I : F.B, axis(F, n.o)); n.S.multiplyMatrices(n.P, n.inv); }
    else if(n.up && !A.own) n.S.copy(n.up.S);
    else n.S.copy(F.B);
  }
  if(F.edge) for(let i = 0; i < 3 && keepBladeUp(F); i++);   // 持ち上げると別の点が下がることがあるので、入らなくなるまで
  if(A.half) for(const [name, m] of A.half){ const n = F.by.get(name); n.S.premultiply(m); }
  if(F.limbs){
    const lying = Math.abs(g.rotation.x) > 0.7 || g.position.y - floorY > 0.9 || en.dead;
    stepLimbs(F, dt, floorY, warp, A.dur, A.near, A.lift);
    F.limbs.forEach((l, i) => {
      const want = lying ? 1 : A.w[i];
      l.w = want ? toward(l.w, 1, A.rate, dt) : toward(l.w, 0, 9, dt);
      if(l.w > 0.5){ if(l.aim) _k.copy(l.aim); else _k.copy(l.tip).applyMatrix4(l.B.P); _k.applyMatrix4(_g); l.p.set(_k.x, floorY, _k.z); l.t = -1; }
      solve(F, l, A.out(l, i));
      if(!want && l.w < 0.05) l.aim = null;
    });
    for(const n of F.list) if(!n.o && n.up && n.up.done) n.S.copy(n.up.S);
    for(const n of F.list) if(n.o && !n.done && n.up && n.up.done) n.S.multiplyMatrices(n.up.S, _a.copy(n.up.P).multiply(n.up.inv).invert()).multiply(_b.multiplyMatrices(n.P, n.inv));   // 腕に付いた物(錨・海藻)は、置き直した腕に付いていく
  }
  // ---- 骨へ ----
  toBones(F);
  shine(F, en, M, dt);
  if(F.trail){ const sk = F.fig.skeleton; F.trail.hist[F.trail.n % F.trail.hist.length].set(sk.boneMatrices.subarray(0, sk.bones.length * 16)); F.trail.n++; }
}

export function keepBladeUp(F){
  const S = F.arm[F.arm.length - 1].S;
  _h.setFromMatrixPosition(F.arm[0].P).applyMatrix4(_g);
  let turn = 0;
  for(const p of F.edge){
    _k.copy(p).applyMatrix4(S).applyMatrix4(_g).sub(_h);
    const d = _k.length(), lim = F.floor + 0.13 - _h.y;
    if(_k.y < lim && d > 0.05){ const a = Math.asin(clamp(lim / d, -1, 1)) - Math.asin(clamp(_k.y / d, -1, 1)); if(a > turn){ turn = a; _x.set(-_k.z, 0, _k.x); } }
  }
  if(turn < 1e-4 || _x.lengthSq() < 1e-8) return false;
  _c0.copy(_h); _x.normalize();                            // 肩を中心に、刃の向きの水平な軸で上へ
  _pm.makeRotationAxis(_x, turn); _c1.copy(_c0).applyMatrix4(_pm); _pm.setPosition(_c0.sub(_c1));
  _pm.premultiply(_gi).multiply(_g);
  for(const n of F.arm){ n.S.premultiply(_pm); n.P.premultiply(_pm); }
  return true;
}

/* 被弾の白・交戦の光は今までどおり。ふだんは自分の模様で薄く光る */
export function shine(F, en, M, dt){
  tint(F, en, M, dt);
  const m = F.fig.material;
  if(m.emissiveIntensity === 0){ m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = F.glow; }
  else if(F.white > 0 && F.white < 0.2) m.emissiveIntensity = 3.2;
  else m.emissiveIntensity += F.glow;
  if(F.blade && M.foeBladeMat){ const b = F.blade.mesh.material; b.emissive.copy(M.foeBladeMat.emissive); b.emissiveIntensity = M.foeBladeMat.emissiveIntensity * 0.55; }
  if(M.foeEyeMat && F.eyes) F.eyes.material.color.copy(M.foeEyeMat.emissive).multiplyScalar(Math.max(0.12, 0.45 + 0.75 * M.foeEyeMat.emissiveIntensity));
  if(F.wisp){ F.wisp.opacity = Math.min(1, M.foeGhostMat.opacity * 2.2); F.wisp.emissiveIntensity = Math.max(0.8, M.foeGhostMat.emissiveIntensity); }
  if(M.foeGhostMat){   // 実体化の間は濃く、崩れる間は薄く
    const o = clamp((M.foeGhostMat.opacity - 0.25) / 0.55, 0, 1);
    F.see = toward(F.see == null ? 0.9 : F.see, 0.86 + 0.14 * o - 0.40 * clamp(M.foeCollapse || 0, 0, 1), 14, dt);
    m.opacity = F.see;
  }
}

/* 体ごとの動き: (0, py, 0) を中心に回し、ずらす */
export function body(out, py, x, y, z, dx, dy, dz){
  out.makeRotationFromEuler(_e.set(x, y, z, 'YXZ')).setPosition(0, 0, 0);
  _p.set(0, py, 0).applyMatrix4(out);
  return out.setPosition(dx - _p.x, py + dy - _p.y, dz - _p.z);
}
const _up = new THREE.Vector3(0, 1, 0);
const _half = new THREE.Matrix4(), _tail = new THREE.Matrix4();
const TAIL_FREE = new Set(['tail0', 'tail1', 'tail2']), LEGS_FREE = new Set(['legL', 'legR']);
const OUT = new THREE.Vector3();
const POSES = {
  /* 亡霊船員: 溜めで右肩ごと後ろへ引き、振りで体ごと投げ出す。尾は半分だけ付いてくる */
  phantom(F, en, M, dt){
    const st = en.servantState, T = F.time, wind = st === 'windup', hit = st === 'strike', rec = st === 'recover';
    F.tw = toward(F.tw || 0, wind ? 0.55 : hit ? -0.50 : rec ? -0.20 : 0.08 * wave(T, 0.7), hit ? 20 : wind ? 9 : 5, dt);
    F.dip = toward(F.dip || 0, wind ? -0.05 : hit ? 0.10 : 0, hit ? 18 : 6, dt);
    F.lagZ = toward(F.lagZ || 0, clamp(-F.vz * 0.05, -0.20, 0.20), 4, dt);
    body(F.B, 1.0, F.dip * 0.8, F.tw, 0, 0, F.dip * 1.2, F.dip * 0.6);   // 振り抜きは少し浮いて、刃を床に沈めない
    const h = F.half || (F.half = new Map());
    h.set('tail0', body(_half, 1.0, F.lagZ, F.tw * 0.35, 0, 0, -F.dip * 0.5, F.dip * 0.3)); h.set('tail1', _half); h.set('tail2', _half);
    return { free: TAIL_FREE, half: h };
  },
  /* 溺死した船員: 拳を交互に床へ突いて体を引く。突いた側へ重みが乗る */
  drowned(F, en, M, dt){
    const st = en.servantState, T = F.time, act = st === 'windup' || st === 'strike';   // 打った後の拳は、当たった所の床に残ってから構えへ戻る
    const L = F.limbs, sp = clamp(Math.hypot(F.vx, F.vz) / 1.6, 0, 1), roll = L[0].t >= 0 ? 1 : L[1].t >= 0 ? -1 : 0;
    F.roll = toward(F.roll || 0, act ? 0 : roll * 0.10, 7, dt);
    F.haul = toward(F.haul || 0, act ? 0 : roll ? 0.05 : 0, 7, dt);
    F.tw = toward(F.tw || 0, act ? 0 : -roll * 0.13, 6, dt);
    body(F.B, 0.7, 0.02 * wave(T, 1.1) + 0.05 * sp, F.tw, F.roll, F.roll * 0.35, F.haul + 0.012 * wave(T, 1.1), 0);
    return { free: LEGS_FREE, w: act ? [1, 1] : [0, 0], rate: 22, dur: 0.36, near: 0.20, lift: 0.20, out: l => OUT.set(l.group ? 0.65 : -0.65, 0.25, -0.75) };
  },
  /* 深海の異形: 六本の脚を三本ずつ踏み替える。疑似餌と首は体の後から付いてくる */
  abyss(F, en, M, dt){
    const S = en.abyssState || 'crawl', T = F.time, spike = S === 'spikeTell' || S === 'spikeHit', lash = S === 'lashTell' || S === 'lashHit';
    // 突き立て: 前脚を頭より高く掲げて体を起こし、輪が満ちる瞬間に体ごと床へ落とす
    const p = S === 'spikeTell' ? 1 - (en.abyssT || 0) / Math.max(0.01, en.abyssDur || 1) : 1, up = smooth(clamp(p / 0.55, 0, 1)), down = S === 'spikeHit' ? 1 : clamp((p - 0.86) / 0.14, 0, 1) ** 2;
    F.slam = toward(F.slam || 0, spike ? down : 0, spike ? 40 : 5, dt); F.rear = toward(F.rear || 0, spike ? up * (1 - down) : 0, spike ? 24 : 6, dt);
    if(spike) for(const l of F.limbs) if(l.front){
      const x = Math.sign(l.home.x);
      (l.aim = l.aim || new THREE.Vector3()).set(x * mix(mix(1.15, 0.62, up), 0.50, down), mix(mix(0, 2.05, up) + 0.05 * up * wave(T, 9, x), 0, down), mix(mix(0.86, 1.05, up), 1.45, down));
    }
    else if(lash) for(const l of F.limbs) l.aim = null;
    F.rx = toward(F.rx || 0, spike ? -0.42 * F.rear + 0.16 * F.slam : S === 'lashTell' ? -0.14 : S === 'lashHit' ? 0.16 : clamp(F.vz * 0.03, -0.06, 0.08), lash ? 14 : spike ? 30 : 7, dt);
    F.ry = toward(F.ry || 0, S === 'lashTell' ? 0.42 : S === 'lashHit' ? -0.38 : 0.05 * wave(T, 0.9), S === 'lashHit' ? 18 : 7, dt);
    const n = F.limbs.filter(l => l.t >= 0 && l.group === 0).length - F.limbs.filter(l => l.t >= 0 && l.group === 1).length;
    F.rz = toward(F.rz || 0, clamp(n, -1, 1) * 0.05, 9, dt);
    body(F.B, 0.62, F.rx, F.ry, F.rz + 0.02 * wave(T, 1.3), F.rz * 0.6, 0.015 * wave(T, 1.7) + 0.16 * F.rear - 0.14 * F.slam, 0.12 * F.slam);
    const w = F.limbs.map((l, i) => (spike && l.front) || (lash && i === 1) ? 1 : 0);
    return { w, rate: 26, dur: 0.20, near: 0.17, lift: 0.17, out: l => OUT.set(Math.sign(l.home.x) * 0.55, 1.0, l.home.z * 0.12) };
  },
  /* 水夫の残影: 振りかぶって突っ込む。裾は遅れる */
  crew(F, en, M, dt){
    const T = F.time, tell = en.chargeState === 'telegraph', dash = en.chargeState === 'dash';
    F.lean = toward(F.lean || 0, tell ? -0.16 : dash ? 0.42 : clamp(F.vz * 0.05, -0.08, 0.16), dash ? 16 : 7, dt);
    F.tw = toward(F.tw || 0, tell ? 0.45 : dash ? -0.30 : 0.06 * wave(T, 0.8), dash ? 14 : 6, dt);
    F.lagZ = toward(F.lagZ || 0, clamp(F.vz * 0.10, -0.2, 0.55), 4, dt);
    const by = 0.05 + 0.03 * wave(T, 1.3);
    body(F.B, 0.85, F.lean, F.tw, 0.03 * wave(T, 0.9), 0, by, 0);
    body(_half, 0.85, F.lagZ * 0.7 + F.lean * 0.3, F.tw * 0.4, 0.05 * wave(T, 1.1), 0, by, 0);
    body(_tail, 0.48, F.lagZ, F.tw * 0.2, 0.10 * wave(T, 1.4, 1), 0, by, -F.lagZ * 0.26);
    const h = F.half || (F.half = new Map([['hem', new THREE.Matrix4()], ['tail', new THREE.Matrix4()]]));
    _a.copy(F.B).invert(); h.get('hem').multiplyMatrices(_half, _a); h.get('tail').multiplyMatrices(_tail, _a);
    return { half: h };
  },
};

/* =========================================================
   帰港を望む船長
   ========================================================= */
export function createCaptainFigure(entry, def, en){
  const P = en.parts, group = en.group, spec = def.foes.captain;
  fadeByHeight(entry.nodes.get('captain'), spec.fade);
  const glass = P.lantern.children[1], gone = [];
  group.traverse(o => { if(o.isMesh && o !== en.body && o !== glass) gone.push(o); });
  const B = makeFigure(entry, 'captain', group, spec), rig = B.rig, own = B.own;
  const node = (n) => entry.nodes.get('captain_' + n), piece = (bone, n) => pieceOn(rig, bone, node(n), dressMaterial(node(n), own));
  stripRaw(B);
  const lit = (p, v) => { const m = p.mesh.material; m.emissiveMap = m.map; m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = v; };   // 暗い船倉でも、手の物の形が読める
  const lantern = piece('handL', 'lantern'), sword = piece('handR', 'cutlass'), hip = piece('waist', 'cutlass');
  hip.mesh.parent.parent.position.set(0.70 - hip.bone.pos.x, 1.90 - hip.bone.pos.y, 0.24 - hip.bone.pos.z).applyQuaternion(_q.copy(hip.bone.rest).invert());
  lit(lantern, 0.35); lit(sword, 0.9); lit(hip, 0.4);
  gone.forEach(o => { if(o.parent) o.parent.remove(o); });
  en.body.material.visible = false; en.body.castShadow = false;
  B.far.parent.remove(B.far);
  if(en.xrayShells){ en.xrayShells.length = 0; en.xrayShells.push(B.xray); }
  B.xray.visible = en.visLevel !== 'hidden';
  // 角灯の火は今までの材質のまま、作り直した枠の中へ。足元に置く角灯・床を薙ぐ鎖・引き寄せの鎖も同じ型から
  const mount = (src, mat) => { const m = new THREE.Mesh(src.geometry, mat); src.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = false; m.userData.noOutline = true; m.userData.foeFigure = true; const g = new THREE.Group(); g.add(m); return g; };
  glass.position.set(0, -0.51, 0); glass.scale.set(1.05, 1.02, 1.05); glass.castShadow = false; glass.userData.noOutline = true;
  const g2 = glass.clone(); lantern.g.add(glass);
  while(P.lanternDown.children.length) P.lanternDown.remove(P.lanternDown.children[0]);
  const down = mount(node('lantern'), lantern.mesh.material); down.add(g2); down.position.set(0, 0.805 - P.lanternDown.position.y, 0); P.lanternDown.add(down);
  const iron = dressMaterial(node('chain'), own); iron.emissiveMap = iron.map; iron.emissive.setRGB(1, 1, 1); iron.emissiveIntensity = 0.35;
  while(P.sweep.children.length) P.sweep.remove(P.sweep.children[0]);
  P.sweep.add(mount(node('chain'), iron));
  const whip = mount(node('chain'), iron); whip.visible = false; group.add(whip);
  const F = Object.assign(B, { captain: true, lantern, sword, hip, whip, iron, whipT: 0, time: Math.random() * 6, white: 0, vel: new THREE.Vector3(), last: null, vx: 0, vz: 0, s: { yR: 0.1, xR: 0, zR: 0.1, bR: 0.2, yL: -0.1, xL: -0.3, zL: -0.1, bL: 0.6, tw: 0, lean: 0, dip: 0, nod: 0, turn: 0, flare: 0 } });
  glowOn(F, node('glow'), P.eyeGlow);
  const sail = entry.nodes.get('captain_sail'), sm = dressMaterial(sail, own), mesh = glowOn(F, sail, sm);
  F.eyes = null; F.sail = mesh; sm.emissiveMap = sm.map; sm.side = THREE.DoubleSide;
  const m = B.fig.material; m.emissiveMap = m.map; m.vertexColors = true; m.transparent = true; m.needsUpdate = true;
  F.sailBase = P.sailMat.color.clone();
  return F;
}

/* 引き寄せの鎖(14-dungeon-ghostship.js gsChainWhip): 手から、当たりの線の先まで */
export function throwCaptainChain(F, length, sec){ F.whipT = sec; F.whipLen = length; }

export function updateCaptainFigure(F, en, dt){
  if(!(dt > 0)) return;
  const P = en.parts, rig = F.rig, s = F.s, T = (F.time += dt), g = en.group;
  track(F, g, dt);
  const st = en.capState || 'idle', plan = en.capAttack ? captainAttackPlan(en.capAttack) : null, key = plan && st !== 'idle' && st !== 'shift' ? plan.pose || plan.key : null, ph = en.phase || 1;
  const wind = st === 'windup', hit = st === 'strike', rec = st === 'recover';
  const k = !key ? 0 : wind ? 1 - clamp(en.capT / plan.telegraph, 0, 1) : hit ? 1 - clamp(en.capT / Math.max(0.01, plan.active), 0, 1) : 1 - clamp(en.capT / (en.capRest || plan.recovery), 0, 1);
  const br = wave(T, 1.2), both = ph >= 3;
  // 目標。x = 肩の前後(-で前)、y = 肩の向き(+で右へ)、z = 開き、b = 肘
  const w = { xR: -0.10 + 0.03 * br, yR: 0, zR: 0.14, bR: 0.24, xL: -0.34 + 0.03 * br, yL: 0, zL: -0.16, bL: 0.72, tw: 0.04 * wave(T, 0.5), lean: 0.05 + 0.015 * br, dip: 0, nod: 0.04, turn: 0.05 * wave(T, 0.37), flare: 0 };
  let rate = 6;
  if(both) Object.assign(w, { xR: -0.72 + 0.04 * br, yR: -0.42, zR: 0, bR: 0.72, xL: -0.72 + 0.04 * br, yL: 0.42, zL: 0, bL: 0.72, lean: 0.18 + 0.02 * br, dip: 0.08 });   // 鎖を両手で
  if(st === 'shift'){
    const q = Math.sin(Math.PI * clamp(1 - en.capT / CAPTAIN_SHIFT_SEC, 0, 1));
    if(ph === 2) Object.assign(w, { xL: -0.4 - 2.2 * q, bL: 0.6 - 0.4 * q, lean: -0.12 * q, nod: -0.22 * q, flare: q });
    else Object.assign(w, { lean: w.lean + 0.34 * q, dip: 0.08 + 0.30 * q, xL: -0.95 * q - 0.3, bL: 0.35, yL: -0.35 * q, nod: 0.20 * q, flare: q * 0.6 });
    rate = 8;
  } else if(key === 'cutlass'){
    if(wind){ const q = smooth(k * 1.2); Object.assign(w, { xR: mix(w.xR, -1.62, q), yR: mix(w.yR, 1.05, q), zR: 0, bR: mix(0.2, 0.55, q), tw: 0.62 * q, lean: -0.05 * q, dip: 0.06 * q, turn: -0.30 * q, xL: w.xL + 0.45 * q, flare: 0.3 * q }); rate = 14; }
    else if(hit){ const q = smooth(k * 1.5); Object.assign(w, { xR: -1.42, yR: mix(1.05, -0.95, q), zR: 0, bR: 0.06, tw: mix(0.62, -0.60, q), lean: 0.26 * q, dip: 0.16, turn: 0.35 * q, xL: 0.35, bL: 0.5, flare: 0.8 }); rate = 40; }
    else { const q = smooth(k * 1.4 - 0.3); Object.assign(w, { xR: mix(-1.05, w.xR, q), yR: mix(-0.95, w.yR, q), bR: mix(0.25, w.bR, q), tw: mix(-0.55, 0, q), lean: mix(0.24, w.lean, q), dip: mix(0.14, w.dip, q), flare: 0.3 * (1 - q) }); rate = 7; }
  } else if(key === 'chainPull'){
    if(wind){ const q = smooth(k * 1.15); Object.assign(w, { xR: mix(w.xR, -2.75, q), yR: mix(w.yR, 0.35, q), zR: 0.1, bR: mix(w.bR, 1.15, q), tw: 0.58 * q, lean: -0.20 * q, dip: 0.04 * q, turn: -0.36 * q, xL: -0.55, flare: 0.4 * q }); rate = 13; }
    else if(hit){ const q = smooth(k * 1.6); Object.assign(w, { xR: mix(-2.75, -1.40, q), yR: mix(0.35, -0.20, q), zR: 0, bR: mix(1.15, 0.02, q), tw: mix(0.58, -0.42, q), lean: mix(-0.20, 0.34, q), dip: 0.18 * q, turn: 0.25 * q, xL: 0.30, flare: 0.9 }); rate = 40; }
    else { const q = smooth(k * 1.6); Object.assign(w, { xR: mix(-1.35, -0.72, q), yR: mix(-0.2, 0.15, q), bR: mix(0.05, 1.35, Math.sin(Math.min(1, k * 1.6) * Math.PI / 2)), tw: mix(-0.40, 0.30, q) * (1 - smooth(k * 2 - 1)), lean: mix(0.30, 0.02, q), dip: 0.10, flare: 0.3 * (1 - q) }); rate = 10; }   // 手繰り寄せる
  } else if(key === 'rollcall'){
    const q = wind ? smooth(k * 1.6) : rec ? 1 - smooth(k * 1.3) : 1;
    Object.assign(w, { xL: mix(w.xL, -1.95, q), yL: mix(w.yL, -0.35, q), zL: mix(w.zL, -0.1, q), bL: mix(w.bL, 0.30, q), xR: mix(w.xR, -0.35, q), zR: mix(w.zR, 0.62, q), lean: mix(w.lean, -0.14, q), nod: -0.24 * q, dip: -0.10 * q, flare: q }); rate = 9;
  } else if(key === 'chainSweep'){
    if(wind){ const q = smooth(k * 1.15); Object.assign(w, { yR: mix(w.yR, -1.45, q), yL: mix(w.yL, -0.55, q), xR: mix(w.xR, -1.10, q), xL: mix(w.xL, -0.95, q), bR: mix(w.bR, 0.55, q), bL: mix(w.bL, 0.30, q), tw: -0.85 * q, lean: 0.10, dip: 0.06 + 0.16 * q, turn: 0.45 * q, flare: 0.3 * q }); rate = 12; }
    else if(hit){ const q = k; Object.assign(w, { yR: mix(-1.45, 0.85, q), yL: mix(-0.55, 1.35, q), xR: -1.05, xL: -1.15, bR: 0.10, bL: 0.25, tw: mix(-0.85, 0.85, q), lean: 0.30, dip: 0.24, turn: mix(0.45, -0.35, q), flare: 1 }); rate = 34; }
    else { const q = smooth(k * 1.5 - 0.5); Object.assign(w, { yR: mix(0.70, w.yR, q), yL: mix(1.20, w.yL, q), xR: mix(-0.80, w.xR, q), xL: mix(-0.9, w.xL, q), bR: mix(0.2, w.bR, q), bL: mix(0.3, w.bL, q), tw: mix(0.70, 0, q), lean: mix(0.36, w.lean, q), dip: mix(0.24, w.dip, q) }); rate = 5; }
  }
  for(const n in w) s[n] = toward(s[n], w[n], rate, dt);
  // ---- 体。足は無く、裾の水の上に浮く ----
  const lead = clamp(F.vz * 0.05, -0.08, 0.14), side = clamp(-F.vx * 0.05, -0.08, 0.08), tw = s.tw, lean = s.lean + lead;
  shift(rig, 'root', 0, 0.05 + 0.045 * wave(T, 0.9) - s.dip, s.lean * 0.25);
  rig.world('root', lean * 0.25, tw * 0.25, side * 0.4);
  rig.world('waist', lean * 0.7, tw * 0.60, side * 0.7 + 0.012 * wave(T, 0.7));
  rig.world('chest', lean, tw, side + 0.016 * wave(T, 0.7, 0.5));
  rig.world('neck', lean * 0.7 + s.nod * 0.5, tw * 0.7 + s.turn * 0.4, 0);
  rig.world('head', lean * 0.35 + s.nod, tw * 0.45 + s.turn, 0.03 * wave(T, 0.5));
  rig.world('armR', s.xR + lean * 0.4, s.yR + tw, s.zR, 'YXZ'); rig.set('elbowR', -s.bR, 0, 0); rig.set('handR', 0, 0, 0);
  rig.world('armL', s.xL + lean * 0.4, s.yL + tw, s.zL, 'YXZ'); rig.set('elbowL', -s.bL, 0, 0); rig.set('handL', 0, 0, 0);
  // ---- 裾・帆・霧は遅れて付いてくる ----
  F.lag = toward(F.lag || 0, clamp(F.vz * 0.11, -0.20, 0.34), 3, dt); F.lagX = toward(F.lagX || 0, clamp(-F.vx * 0.09, -0.24, 0.24), 3, dt);
  F.lagT = toward(F.lagT || 0, tw, 4, dt); F.air = toward(F.air || 0, s.flare, 4, dt);
  for(const [n, d, b] of [['skFL', -1, 0], ['skFR', 1, 0], ['skBL', -1, 1], ['skBR', 1, 1]])
    rig.world(n, F.lag * (b ? 1 : 0.6) + (b ? 0.10 : -0.10) * F.air + 0.035 * wave(T, 1.0, d + b * 2), F.lagT * 0.45, F.lagX + d * 0.07 * F.air + 0.025 * wave(T, 0.8, d * 2 + b));
  for(let i = 0; i < 3; i++){
    const d = i - 1, a = F.lag * 0.9 + 0.16 * F.air + 0.05 * wave(T, 0.9, i) + lean * 0.35, z = F.lagX + d * (0.05 + 0.22 * F.air) + 0.03 * wave(T, 0.7, i * 2);
    rig.world('sail' + i, a, mix(tw, F.lagT, 0.6), z);
    rig.world('tip' + i, a * 1.5 + 0.12 * wave(T, 1.4, i * 1.7), F.lagT * 0.8, z * 1.5 + 0.06 * wave(T, 1.1, i));
  }
  rig.world('mist', F.lag * 1.1, 0.25 * wave(T, 0.6), F.lagX * 1.2 + 0.05 * wave(T, 1.2));
  // ---- 腕から床の穴へ続く鎖 ----
  F.root.updateMatrixWorld(true);
  rig.set('trail'); rig.apply(); F.root.updateMatrixWorld(true);
  const tr = rig.at('trail');
  _h.setFromMatrixPosition(tr.b.matrixWorld); F.root.worldToLocal(_h);
  _d.set(1.35, -0.05, -0.75).sub(_h); const len = _d.length();
  tr.D.setFromUnitVectors(_y.set(0, -1, 0), _d.multiplyScalar(1 / len)); tr.b.scale.set(1, clamp(len / 1.60, 0.4, 1.55), 1);
  // 薙ぎの間は、床へ垂れる鎖の代わりに、手から当たりの先まで一本の鎖が張る
  const link = P.sweep.children[0];
  if(P.sweep.visible && hit){
    const r = P.sweep.rotation.y, R0 = 7.3 / g.scale.y;
    tr.b.scale.setScalar(0.001);
    _w.set(Math.sin(r) * R0, 0.25 / g.scale.y - P.sweep.position.y, Math.cos(r) * R0); _k.copy(_h); _k.y -= P.sweep.position.y; _w.sub(_k); const L = _w.length();
    link.position.copy(_k).applyAxisAngle(_up, -r); link.quaternion.setFromUnitVectors(_z.set(0, 0, 1), _w.multiplyScalar(1 / L).applyAxisAngle(_up, -r)); link.scale.set(1, 1, L / 7.3);
  }
  rig.apply();
  // ---- 持ち物 ----
  const armed = key === 'cutlass' && !(wind && k < 0.22) && !(rec && k > 0.62);
  F.sword.mesh.visible = armed; F.hip.mesh.visible = !armed;
  turnPiece(rig, F.sword, wind ? -0.75 * smooth(k * 1.4) : 0.06, s.yR + tw, hit || rec ? 1.35 : 0.5);
  turnPiece(rig, F.hip, 2.25 + lean, tw * 0.6 + 0.2, 0);
  F.swing = toward(F.swing || 0, clamp(F.vz * 0.10, -0.25, 0.30) + 0.05 * wave(T, 1.9), 3, dt);
  turnPiece(rig, F.lantern, F.swing, tw * 0.5, 0.05 * wave(T, 1.5));
  F.lantern.g.visible = P.lantern.visible;
  // ---- 引き寄せの鎖 ----
  F.whipT = Math.max(0, F.whipT - dt); F.whip.visible = F.whipT > 0;
  if(F.whip.visible){
    const sc = g.scale.y; _w.set(0, 0.55 / sc, F.whipLen / sc).sub(_h); const L = _w.length();
    F.whip.position.copy(_h); F.whip.quaternion.setFromUnitVectors(_z.set(0, 0, 1), _w.multiplyScalar(1 / L)); F.whip.scale.set(1, 1, L / 7.3);
  }
  // ---- 色: 段が進むと帆が海の色になる(色・明るさは今までの材質から) ----
  const m = F.fig.material, sm = F.sail.material, c = P.sailMat.color, b0 = F.sailBase;
  readTint(F, en, m, dt);
  const white = F.white > 0 && F.white < 0.2;
  if(m.emissiveIntensity === 0){ m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 0.30; } else if(white) m.emissiveIntensity = 3.2; else m.emissiveIntensity += 0.30;
  sm.color.setRGB(c.r / b0.r, c.g / b0.g, c.b / b0.b); sm.emissive.copy(white ? m.emissive : sm.color); sm.emissiveIntensity = white ? 3.2 : 0.10 + P.sailMat.emissiveIntensity * 1.3;
}
