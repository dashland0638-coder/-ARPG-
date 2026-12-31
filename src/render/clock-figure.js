/* 時計塔の敵の作り直した姿(ENEMY-REBUILD-001、GLB は tools/blender/nextgen/clock.py)。
   今までの組み立て(16-foes-sea-clock.js・06-player-enemy.js の軸)は見えない骨組みとして残し、AI と今までの姿勢が動かした軸を読む。
   当たる時刻・届く所・数値は変わらない。ここで足すのは、
     ・機械の足: 踏み替えるまで床の同じ所に残し、膝を曲げて支える
     ・機械の腕: 手の先は今までの所へ行き、肘がそれに合わせて曲がる
     ・振る時に腰から上だけが回る(時計仕掛けなので、一回転もできる)
     ・残響: 体が輪切りになっていて、時々ずれる。消える・現れる時は切れ目ごとに散る */
import { wardenFill } from '../core/tower-warden.js';
import * as THREE from 'three';
import { clamp, createFoeFigure, dressMaterial, makeFigure, pieceOn, readTint, toward } from './foe-figure.js';
import { fadeByHeight } from './village-figure.js';
import { axis, bindBones, body, glowOn, keepBladeUp, limb, place, rel, shine, solve, stepLimbs, stripRaw, toBones, track, world } from './ship-figure.js';
import { meleeAttackPlan, meleeWindupProgress } from '../core/enemy-profiles.js';
import { TIME_ECHO } from '../core/sea-clock-foes.js';

const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _gi = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const _h = new THREE.Vector3(), _k = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _w = new THREE.Vector3(), _out = new THREE.Vector3();
const _cool = new THREE.Color();
const TAU = Math.PI * 2;
const wave = (t, w, p = 0) => Math.sin(t * w + p);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

const legAxes = M => Object.fromEntries(M.foeLegs.flatMap((L, i) => [['hip' + i, L.hip], ['knee' + i, L.knee]]));
const AXES = {
  gear: M => ({ gear: M.foeGear, gear2: M.foeGear2, pend: M.foePend, neck: M.neck, handM: M.foeHandM, armR: M.foeArmR, armL: M.foeArmL, ...(M.foeRotors ? { rotor: M.foeRotors[0] } : {}), ...legAxes(M) }),
  guardian: M => ({ handM: M.foeHandM, neck: M.neck, armR: M.foeArmR, armL: M.foeArmL, ...legAxes(M) }),
  time: M => ({ neck: M.neck, armR: M.foeArmR, armL: M.foeArmL }),
};
const FAMILY = { gearSoldier: 'gear', gearSprinter: 'gear', gearGunner: 'gear', clockGuardian: 'guardian', timeEcho: 'time', echoTwin: 'time' };
const GLOW = { gear: 0.16, guardian: 0.18, time: 0.42 };
const FOOT = { gear: 0.08, guardian: 0.10 };
export const isClockFoe = (kind) => kind in FAMILY;

export function createClockFigure(entry, kind, spec, en){
  const M = en.mob, family = FAMILY[kind], node = (n) => entry.nodes.get(kind + '_' + n);
  if(spec.fade) fadeByHeight(entry.nodes.get(kind), spec.fade);
  const ax = AXES[family](M), parents = new Map(), shade = M.foeTwinShade || null, shadeMat = shade ? shade.children[0].material : null;
  for(const o of Object.values(ax)) for(let p = o; p && p !== en.group; p = p.parent) parents.set(p, p.parent);
  const F = createFoeFigure(entry, kind, spec, en);
  stripRaw(F);
  F.clock = family; F.M = M; F.stamp = 0; F.parents = parents; F.G = new THREE.Matrix4(); F.L = new THREE.Matrix4(); F.tw = 0; F.lean = 0; F.dz = 0; F.dip = 0; F.s = {};
  bindBones(F, ax, kind);
  if(family === 'guardian') F.fig.boundingSphere.radius *= 1.5;   // 長針と、振り回す振り子まで
  const m = F.fig.material;
  m.emissiveMap = m.map; F.glow = GLOW[family]; F.fade = true; m.transparent = true;
  if(spec.fade) m.vertexColors = true;
  m.needsUpdate = true;
  glowOn(F, node('glow'), new THREE.MeshBasicMaterial());
  if(M.foeBlade && node('blade')){
    F.blade = pieceOn(F.rig, 'blade', node('blade'), dressMaterial(node('blade'), F.own));
    const q = F.blade.mesh.geometry.attributes.position, to = rel(F.blade.mesh, F.root), step = Math.max(1, Math.floor(q.count / 24));
    F.edge = Array.from({ length: Math.floor(q.count / step) }, (_, i) => new THREE.Vector3().fromBufferAttribute(q, i * step).applyMatrix4(to));
    F.arm = ['armR', 'elbowR', ...(family === 'guardian' ? ['handR'] : []), 'blade'].map(n => F.by.get(n));
  }
  if(node('bolt')){ F.bolt = pieceOn(F.rig, 'nock', node('bolt'), dressMaterial(node('bolt'), F.own)); F.bolt.mesh.material.emissive.setHex(0xffd08a); F.bolt.mesh.material.emissiveIntensity = 0; }   // 引く間に光る矢
  if(M.foeLegs) F.limbs = [0, 1].map(i => {
    const l = limb(F, 'hip' + i, 'knee' + i, -1, 0, null, i, 'x'), x = l.A.r.pos.x;
    l.lo = l.B.r.pos.distanceTo(F.by.get('foot' + i).r.pos); l.tip.set(0, -l.lo, 0); l.foot = F.by.get('foot' + i);
    l.home.set(x * 1.08, 0, 0.02);
    return l;
  });
  if(shade) F.shade = shadeOn(F, shade, shadeMat);
  return F;
}

/* 分身する残響の「もう一人」: 少し前の自分の形を、脇にずらして薄く置く */
function shadeOn(F, group, mat){
  const sk = F.fig.skeleton, LEN = 10, hist = Array.from({ length: LEN }, () => new Float32Array(sk.bones.length * 16)), T = { group, n: 0, off: new THREE.Vector3(), skeletons: [] };
  const s2 = new THREE.Skeleton(sk.bones, sk.boneInverses), m = new THREE.SkinnedMesh(F.fig.geometry, mat);   // 裾の薄れ(頂点の色)と手は、近い方の形だけが持つ
  mat.opacity = 0.30; mat.userData.opacityBase = null; mat.vertexColors = true; mat.needsUpdate = true;
  s2.update = function(){ if(T.n > 0){ this.boneMatrices.set(hist[(T.n > LEN ? T.n : 0) % LEN]); if(this.boneTexture) this.boneTexture.needsUpdate = true; } };
  m.bind(s2, F.fig.bindMatrix); m.bindMode = 'detached'; m.bindMatrixInverse.identity();
  m.updateMatrixWorld = function(){ this.matrixWorld.makeTranslation(T.off.x, T.off.y, T.off.z); };   // 骨の行列が世界の座標を持っている
  m.frustumCulled = false; m.castShadow = false; m.userData.noOutline = true; m.userData.foeFigure = true;
  group.add(m);
  T.keep = () => { hist[T.n % LEN].set(sk.boneMatrices.subarray(0, sk.bones.length * 16)); T.n++; };
  T.skeletons.push(s2);
  F.trail = T;   // disposeShipFigure が一緒に捨てる
  return T;
}

/* 攻撃の相と進み(16-foes-sea-clock.js の foeAttackPhase と同じ読み方) */
function phaseOf(en){
  const st = en.servantState, atk = en.servantAttack, kind = en.meleeKind;
  if(!st || st === 'idle' || !atk) return { st: 'idle', k: 0, atk: null };
  if(st === 'windup') return { st, atk, k: clamp(meleeWindupProgress(kind, atk, en.servantT), 0, 1) };
  const plan = meleeAttackPlan(kind, atk);
  return { st, atk, k: 1 - clamp(en.servantT / Math.max(0.001, st === 'strike' ? plan.active : plan.recovery), 0, 1) };
}

/* 腕: 肩から手の目標まで、肘を曲げて届かせる。out = 肘の張る向き。目標は敵の群れの座標 */
const BOB = 0.27;   // 番人の振り子の円盤の半径
const REFX = { ref: 'x' };
function arm(F, s, target, out){
  const A = F.by.get('arm' + s), B = F.by.get('elbow' + s), H = F.by.get(s === 'R' && F.by.get('handR') ? 'handR' : s === 'R' ? 'blade' : 'handL');
  const up = A.r.pos.distanceTo(B.r.pos), lo = B.r.pos.distanceTo(H.r.pos);
  _h.setFromMatrixPosition(A.P); _y.subVectors(target, _h);
  let d = Math.max(0.05, _y.length()); _y.multiplyScalar(1 / d); d = Math.min(d, (up + lo) * 0.995);
  _t.copy(_h).addScaledVector(_y, d);
  const c = clamp((up * up + d * d - lo * lo) / (2 * up * d), -1, 1);
  _x.copy(out).addScaledVector(_y, -out.dot(_y)); if(_x.lengthSq() < 1e-5) _x.set(0, 0, -1).addScaledVector(_y, _y.z); _x.normalize();
  _k.copy(_h).addScaledVector(_y, up * c).addScaledVector(_x, up * Math.sqrt(Math.max(0, 1 - c * c)));
  place(REFX, A, _h, _w.subVectors(_h, _k), 1); A.P.multiplyMatrices(A.S, A.piv);
  B.P.copy(A.P); place(REFX, B, _k, _d.subVectors(_k, _t), 1); B.P.multiplyMatrices(B.S, B.piv);
  return _t;
}
function setBone(F, n, q, at){ n.P.compose(at, q, _s.set(1, 1, 1)); n.S.multiplyMatrices(n.P, n.inv); n.done = true; }
/* 手の行列。q は敵の群れの座標での向き */
function handAt(F, name, q){ const n = F.by.get(name); setBone(F, n, q, _t); return n; }
function follow(F, name, x = 0, y = 0, z = 0, dx = 0, dy = 0, dz = 0){   // 親に付いた部品を、付け根のまわりで回す・ずらす
  const n = F.by.get(name);
  n.P.multiplyMatrices(n.up.S, n.piv).multiply(_a.makeRotationFromEuler(_e.set(x, y, z, 'XYZ')).setPosition(dx, dy, dz));
  n.S.multiplyMatrices(n.P, n.inv); n.done = true;
}

/* 足: 踏み替え、膝、床に平らな足 */
function legs(F, en, dt, floorY, warp, o){
  const g = en.group, ah = FOOT[F.clock] * g.scale.y;
  const lying = Math.abs(g.rotation.x) > 0.7 || en.dead;
  stepLimbs(F, dt, floorY, warp, o.dur, o.near, o.lift);
  _gi.copy(F.G).invert();
  for(const l of F.limbs){
    l.w = toward(l.w, lying ? 1 : 0, lying ? 12 : 9, dt);
    l.p.y += ah; solve(F, l, _out.set(Math.sign(l.home.x) * 0.10, 0.05, 1)); l.p.y -= ah;
    const n = l.foot;
    n.P.multiplyMatrices(l.B.S, n.piv);
    if(l.w < 0.5){   // 足の裏は床と平ら。離れる時はつま先が残り、着く時は踵から
      const pitch = l.t >= 0 ? mix(0.55, -0.40, smooth(l.t)) * Math.sin(Math.PI * clamp(l.t, 0, 1)) : 0;
      _k.setFromMatrixPosition(n.P).applyMatrix4(F.G);
      _b.compose(_k, _q.setFromEuler(_e.set(pitch, g.rotation.y + Math.sign(l.home.x) * 0.12, 0, 'YXZ')), g.scale).premultiply(_gi);
      n.P.copy(_b);
    }
    n.S.multiplyMatrices(n.P, n.inv); n.done = true;
  }
}

const HIPS = new Set(['hip0', 'hip1', 'knee0', 'knee1']);
export function updateClockFigure(F, en, dt, floorY){
  if(!(dt > 0)) return;
  if(F.boss){ updateWarden(F, en, dt); return; }
  const M = en.mob, g = en.group;
  F.top = g; F.stamp++; F.time += dt;
  const warp = track(F, g, dt);
  F.floor = floorY - 0.03; F.G.copy(world(g));
  POSES[F.clock](F, en, M, dt, warp, floorY);
  toBones(F);
  shine(F, en, M, dt);
  if(F.clock === 'time') veil(F, en);
}
/* 軸 → 腰から上は F.B、脚は F.L を足した行列 */
function fromAxes(F){
  for(const n of F.list){
    n.done = false;
    if(n.o){ n.P.multiplyMatrices(HIPS.has(n.name) ? F.L : F.B, axis(F, n.o)); n.S.multiplyMatrices(n.P, n.inv); }
    else if(n.up){ n.S.copy(n.up.S); if(n.piv) n.P.multiplyMatrices(n.S, n.piv); }
    else n.S.copy(F.B);
  }
}
const _r = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3();
const eul = (x, y, z) => _r.setFromEuler(_e.set(x, y, z, 'YXZ'));
/* 上半身の向き。一回転する攻撃では、終わりで 2π 戻しても同じ向き */
function turn(F, want, rate, dt){ F.tw = toward(F.tw, want, rate, dt); }
function unwind(F){ while(F.tw > Math.PI) F.tw -= TAU; while(F.tw < -Math.PI) F.tw += TAU; }

const POSES = {
  /* 歯車機兵・回転機兵・射手: 一拍ごとに足を置き、胸の歯車が回り上がって止まり、腰から上で振る */
  gear(F, en, M, dt, warp, floorY){
    const A = phaseOf(en), T = F.time, sp = Math.hypot(F.vx, F.vz), quick = !!M.foeRotors, bow = !!M.foeBow, L = F.limbs;
    const wind = A.st === 'windup', hit = A.st === 'strike', rec = A.st === 'recover', heavy = A.atk === 'wind' || A.atk === 'spin', aim = bow && en.fireCharging ? 1 : 0;
    const step = L[0].t >= 0 ? 1 : L[1].t >= 0 ? -1 : 0, tick = Math.floor(T * 1.0) % 2 ? 1 : -1;
    if(A.atk === 'spin' && hit){ F.spun = true; F.tw = mix(0.9, 0.9 - TAU, smooth(A.k)); }   // 腰から上だけの一回転
    else { if(F.spun){ F.spun = false; unwind(F); }
      turn(F, wind ? (heavy ? 0.75 : 0.42) * smooth(A.k * 1.4) : hit ? (heavy ? -0.62 : -0.40) : rec ? -0.28 * (1 - A.k) : aim ? 0.10 : -step * 0.13 + 0.03 * tick, hit ? 34 : wind ? 12 : 9, dt); }
    F.dip = toward(F.dip, hit ? 0.075 : wind && heavy ? 0.035 : rec && heavy ? 0.065 * (1 - A.k) : step ? 0.012 : 0.034, hit ? 26 : 10, dt);
    F.dz = toward(F.dz, hit ? 0.09 : wind ? -0.05 : 0, hit ? 30 : 9, dt);
    F.roll = toward(F.roll || 0, wind || hit ? 0 : -step * 0.045, 12, dt);
    F.lean = toward(F.lean, clamp(F.vz * 0.05, -0.06, quick ? 0.20 : 0.10), 6, dt);
    body(F.B, 0.84, F.lean + (hit ? 0.10 : 0), F.tw, F.roll, F.roll * 0.4, -F.dip, F.dz);
    body(F.L, 0.84, 0, F.spun ? 0 : F.tw * 0.18, F.roll * 0.5, F.roll * 0.4, -F.dip, F.dz * 0.7);
    fromAxes(F);
    F.B.decompose(_bp, _bq, _bs);
    // 頭: 秒ごとに小さく首が送られる。体が回っても、顔は相手を見ている
    const nk = F.by.get('neck');
    F.look = toward(F.look || 0, F.spun ? 0 : clamp(-F.tw * 0.75, -0.7, 0.7) + (A.st === 'idle' ? 0.10 * tick : 0), 22, dt);
    F.nod = toward(F.nod || 0, rec && heavy && A.k < 0.78 ? 0.42 : wind ? -0.10 : 0.02, 9, dt);   // 止まった後はうなだれる
    nk.P.multiply(_a.makeRotationFromEuler(_e.set(F.nod, F.look, 0.05 * tick * (A.st === 'idle' ? 1 : 0), 'YXZ'))); nk.S.multiplyMatrices(nk.P, nk.inv);
    const hm = F.by.get('handM'); hm.P.multiplyMatrices(nk.S, hm.piv).multiply(_a.makeRotationZ(M.foeHandM.rotation.z)); hm.S.multiplyMatrices(hm.P, hm.inv);
    // 右腕: 刃(弓)の軸は今までの所と向きのまま、肘が合わせる
    F.aim = toward(F.aim || 0, aim, aim ? 9 : 5, dt);
    const old = bow ? M.foeBow : M.foeBlade;
    _b.multiplyMatrices(F.B, axis(F, old)); _b.decompose(_w, _q2, _s);
    if(bow){
      _k.set(0.10, 1.36 + 0.008 * wave(T, 9), 0.44).applyMatrix4(F.B); _w.lerp(_k, smooth(F.aim));
      _q2.slerp(eul(0, 0, 0).premultiply(_bq), smooth(F.aim));
    }
    // 回転突進: 刃を外へ水平に伸ばし、腰の一回転で一周を薙ぐ
    F.flat = toward(F.flat || 0, A.atk === 'spin' && (hit || (wind && A.k > 0.35)) ? 1 : 0, hit ? 30 : 9, dt);
    if(F.flat > 0.001){ _k.set(0.74, 1.20, 0.06).applyMatrix4(F.B); _w.lerp(_k, F.flat); _q2.slerp(eul(0.05, Math.PI * 0.42, 0).premultiply(_bq), F.flat); }
    _x.set(0.55, -0.10, -1).applyQuaternion(_bq); arm(F, 'R', _d.copy(_w), _out.copy(_x)); handAt(F, 'blade', _q2);
    // 左腕: 盾板は溜めの間、前へ立てる。射手は弦をつまむ
    if(bow){
      F.pull = toward(F.pull || 0, aim, aim ? 5 : 40, dt);
      follow(F, 'nock', 0, 0, 0, 0, 0, -0.19 * F.pull);
      F.bolt.mesh.material.emissiveIntensity = 1.8 * smooth(F.pull);
      _k.set(0, 0.034, 0.045).applyMatrix4(F.by.get('nock').P);
      _w.set(-0.33, 0.91 + 0.01 * wave(T, 2), 0.10).applyMatrix4(F.B).lerp(_k, smooth(F.aim * 1.2));
      _x.set(-0.6, -0.5, -0.5).applyQuaternion(_bq); arm(F, 'L', _d.copy(_w), _out.copy(_x)); handAt(F, 'handL', eul(0, 0, -0.3 * F.aim).premultiply(_bq));
    } else {
      F.guard = toward(F.guard || 0, wind ? 1 : hit ? 0.2 : 0, 10, dt);
      const swing = sp > 0.3 ? 0.10 * step : 0;
      _w.set(mix(-0.37, -0.24, F.guard), mix(0.92, 1.20, F.guard), mix(0.08 + swing, 0.33, F.guard)).applyMatrix4(F.B);
      _x.set(-0.7, -0.25, -0.8).applyQuaternion(_bq); arm(F, 'L', _d.copy(_w), _out.copy(_x)); handAt(F, 'handL', eul(-0.10 * F.guard, mix(-0.35, 0.10, F.guard), 0).premultiply(_bq));
      for(let i = 0; i < 3 && keepBladeUp(F); i++);
    }
    legs(F, en, dt, floorY, warp, { dur: quick ? 0.20 : 0.26, near: quick ? 0.16 : 0.13, lift: quick ? 0.16 : 0.12 });
    if(quick) for(const i of [0, 1]) follow(F, 'rotor' + i, 0, M.foeRotors[i + 1].rotation.y, 0);
  },
  /* 時計仕掛けの番人: 長針を立てて立ち、突く前に水平へ倒す。振り子は腰から上ごと一回転 */
  guardian(F, en, M, dt, warp, floorY){
    const A = phaseOf(en), T = F.time, s = F.s, L = F.limbs, step = L[0].t >= 0 ? 1 : L[1].t >= 0 ? -1 : 0;
    const wind = A.st === 'windup', hit = A.st === 'strike', rec = A.st === 'recover', thrust = A.atk === 'thrust', pend = A.atk === 'pendulum', br = wave(T, 1.1);
    // x, y, z = 右手、p = 長針の傾き(負で上)、w = 長針の横の向き、l* = 左手、run = 振り子の竿の伸び、up = 振り子の上がり
    const w = { x: 0.66, y: 0.98 + 0.01 * br, z: 0.30, p: -1.18, w: 0.10, lx: -0.66, ly: 0.90, lz: 0.20, run: 0, up: 0 };
    let tw = -step * 0.10 + 0.02 * br, rate = 6, lean = 0.03 + clamp(F.vz * 0.04, -0.03, 0.06), dip = 0.03 + 0.008 * br, dz = 0;
    if(thrust && wind){ const q = smooth(A.k * 1.25); Object.assign(w, { x: mix(w.x, 0.84, q), y: mix(w.y, 1.16, q), z: mix(w.z, -0.20, q), p: mix(w.p, 0.03, smooth(A.k * 1.7)), w: mix(w.w, -0.05, q), lx: mix(w.lx, -0.42, q), ly: mix(w.ly, 1.26, q), lz: mix(w.lz, 0.64, q) }); tw = 0.36 * q; dip = 0.10 * q; dz = -0.10 * q; lean = -0.04 * q; rate = 12; }
    else if(thrust && hit){ Object.assign(w, { x: 0.82, y: 1.22, z: 0.42, p: 0.04, w: -0.10, lx: -0.80, ly: 1.05, lz: -0.10 }); tw = -0.42; dip = 0.13; dz = 0.15; lean = 0.16; rate = 38; }
    else if(thrust && rec){ const q = smooth(A.k * 1.5 - 0.5); Object.assign(w, { x: mix(0.82, w.x, q), y: mix(1.18, w.y, q), z: mix(0.42, w.z, q), p: mix(0.08, w.p, q), w: mix(0, w.w, q) }); tw = -0.36 * (1 - q); dip = mix(0.11, dip, q); dz = 0.12 * (1 - q); lean = mix(0.13, lean, q); rate = 7; }
    else if(pend && wind){ const q = smooth(A.k * 1.15); Object.assign(w, { x: mix(w.x, 0.86, q), y: mix(w.y, 1.34, q), p: mix(w.p, -1.42, q), lx: mix(w.lx, -0.95, q), ly: mix(w.ly, 1.36, q), run: 0.25 * q, up: 0.95 * q }); tw = 0.95 * q; dip = 0.07 * q; rate = 10; }
    else if(pend && hit){ Object.assign(w, { x: 0.92, y: 1.36, p: -1.42, lx: -1.0, ly: 1.38, run: 0.95, up: 1.36 }); dip = 0.10; lean = 0; rate = 30; }
    else if(pend && rec){ const q = smooth(A.k * 1.2); Object.assign(w, { x: mix(0.88, w.x, q), y: mix(1.24, w.y, q), p: mix(-1.3, w.p, q), lx: mix(-0.92, w.lx, q), ly: mix(1.2, w.ly, q), run: 0.4 * (1 - smooth(A.k * 3)), up: 0.75 * (1 - smooth(A.k * 1.6)) * Math.cos(A.k * 9) }); tw = 0.32 * Math.sin(A.k * 8) * (1 - A.k); dip = 0.06; rate = 6; }
    for(const n in w) s[n] = s[n] == null ? w[n] : toward(s[n], w[n], rate, dt);
    if(pend && hit){ F.spun = true; F.tw = mix(0.95, 0.95 - TAU, A.k); }
    else { if(F.spun){ F.spun = false; unwind(F); } turn(F, tw, rate, dt); }
    F.dip = toward(F.dip, dip, rate, dt); F.dz = toward(F.dz, dz, rate, dt); F.lean = toward(F.lean, lean, rate, dt); F.roll = toward(F.roll || 0, wind || hit ? 0 : -step * 0.05, 8, dt);
    body(F.B, 0.82, F.lean, F.tw, F.roll, F.roll * 0.5, -F.dip, F.dz);
    body(F.L, 0.82, 0, F.spun ? 0 : clamp(F.tw, -0.6, 0.6) * 0.2, F.roll * 0.5, F.roll * 0.5, -F.dip, F.dz * 0.75);
    fromAxes(F);
    F.B.decompose(_bp, _bq, _bs);
    const nk = F.by.get('neck');
    F.look = toward(F.look || 0, F.spun ? 0 : clamp(-F.tw * 0.8, -0.8, 0.8) + (A.st === 'idle' ? 0.22 * wave(T, 0.45) : 0), 9, dt);
    nk.P.multiply(_a.makeRotationFromEuler(_e.set(rec ? 0.16 * (1 - A.k) : 0.03, F.look, 0, 'YXZ'))); nk.S.multiplyMatrices(nk.P, nk.inv);
    const hm = F.by.get('handM'); hm.P.multiplyMatrices(F.B, hm.piv).multiply(_a.makeRotationZ(M.foeHandM.rotation.z)); hm.S.multiplyMatrices(hm.P, hm.inv);
    _w.set(s.x, s.y, s.z).applyMatrix4(F.B); _x.set(0.9, -0.35, -0.6).applyQuaternion(_bq); arm(F, 'R', _d.copy(_w), _out.copy(_x));
    // 長針は体の捻りに付いて行かず、相手の方を向く(回る間だけ体と一緒)
    _q2.copy(eul(s.p, s.w, 0)); if(F.spun || pend) _q2.premultiply(_bq);
    handAt(F, 'handR', _q2); setBone(F, F.by.get('blade'), _q2, _t);
    _w.set(s.lx, s.ly, s.lz).applyMatrix4(F.B); _x.set(-0.9, -0.35, -0.6).applyQuaternion(_bq); arm(F, 'L', _d.copy(_w), _out.copy(_x)); handAt(F, 'handL', eul(0, 0, 0).premultiply(_bq));
    for(let i = 0; i < 3 && keepBladeUp(F); i++);
    // 振り子: ふだんは左右に振れ、大回転では竿が伸びて体ごと水平に回る
    F.swing = toward(F.swing || 0, pend ? 0 : 0.24 * wave(T, 1.4) - clamp(F.vx * 0.08, -0.2, 0.2), 8, dt);
    follow(F, 'pend', -s.up - (pend ? 0 : clamp(F.vz * 0.10, -0.1, 0.25)), 0, F.swing);
    const run = Math.min(s.run, Math.max(0, (0.95 - F.dip - BOB - 0.05) / Math.max(0.05, Math.cos(s.up)) - 0.60));   // 竿は、円盤が床に着かない所まで
    follow(F, 'bob', 0, 0, 0, 0, -run, 0);
    legs(F, en, dt, floorY, warp, { dur: 0.42, near: 0.17, lift: 0.15 });
  },
  /* 時間の残響: 切れ目ごとに少しずつずれた人。斬る手だけが今にある */
  time(F, en, M, dt){
    const S = en.echoState || 'drift', T = F.time, tell = S === 'slashTell', hit = S === 'slashHit', gone = S === 'fade' || S === 'appear' || S === 'hidden', s = F.s;
    const p = tell ? 1 - clamp((en.echoT || 0) / TIME_ECHO.slash.telegraph, 0, 1) : 0, q = smooth(p * 1.3), br = wave(T, 1.0);
    const jump = F.px0 != null && Math.hypot(en.group.position.x - F.px0, en.group.position.z - F.pz0) > 0.25; F.px0 = en.group.position.x; F.pz0 = en.group.position.z;   // 巻き戻り
    const w = { x: 0.33, y: 0.83 + 0.012 * br, z: 0.10, lx: -0.33, ly: 0.83 - 0.012 * br, lz: 0.08 };
    let tw = 0.05 * wave(T, 0.7), lean = clamp(F.vz * 0.05, -0.05, 0.14), rate = 6;
    if(tell){ Object.assign(w, { x: mix(0.33, 0.66, q), y: mix(0.83, 1.72, q), z: mix(0.10, -0.20, q), lx: mix(-0.33, -0.30, q), ly: mix(0.83, 1.20, q), lz: mix(0.08, 0.50, q) }); tw = 0.62 * q; lean = -0.10 * q; rate = 14; }
    else if(hit){ Object.assign(w, { x: -0.16, y: 1.02, z: 0.58, lx: -0.62, ly: 1.02, lz: -0.20 }); tw = -0.66; lean = 0.24; rate = 32; }
    else if(S === 'rest'){ Object.assign(w, { x: 0.02, y: 0.86, z: 0.34, lx: -0.44, ly: 0.86, lz: -0.02 }); tw = -0.34; lean = 0.15; rate = 5; }
    for(const n in w) s[n] = s[n] == null ? w[n] : toward(s[n], w[n], rate, dt);
    turn(F, tw, rate, dt); F.lean = toward(F.lean, lean, rate, dt); F.lag = toward(F.lag || 0, clamp(F.vz * 0.08, -0.12, 0.26), 3, dt); F.lagT = toward(F.lagT || 0, F.tw, 4, dt);
    body(F.B, 1.0, F.lean, F.tw, 0.02 * wave(T, 0.6), 0, 0.012 * br, F.lean * 0.3);
    F.L.copy(F.B);
    fromAxes(F);
    F.B.decompose(_bp, _bq, _bs);
    // ---- ずれ: ふだんは一か所ずつ短く飛ぶ。巻き戻りと、消える・現れる間は全部が散る ----
    F.tick = (F.tick || 0) - dt;
    if(jump) F.burst = 1;
    F.burst = toward(F.burst || 0, gone ? 1 : 0, gone ? 9 : tell ? 24 : 8, dt);
    if(F.tick <= 0){ F.tick = F.slip ? 0.35 + Math.random() * 0.9 : 0.07 + Math.random() * 0.09; F.slip = F.slip ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.05); F.cut = Math.floor(Math.random() * 5); }
    ['cut0', 'cut1', 'cut2', 'cut3', 'crown'].forEach((name, i) => {
      const n = F.by.get(name), low = i < 4 ? (i + 1) / 4 : 0, away = (i % 2 ? 1 : -1) * F.burst * 0.07, part = F.burst * (0.10 - 0.05 * i);   // 横へは少しだけ、縦に離れる
      const dx = 0.010 * wave(T, 0.9, i * 1.9) + (F.cut === i ? F.slip : 0) + away, tw2 = (F.lagT - F.tw) * low * 0.9;
      n.P.multiplyMatrices(i < 4 ? F.B : n.up.S, n.piv).multiply(_a.makeRotationFromEuler(_e.set(low * (F.lag * 0.9 - F.lean * 0.8), tw2 + away, 0, 'YXZ')).setPosition(dx, i < 4 ? part : 0, -low * F.lag * 0.35 + (F.cut === i ? F.slip * 0.4 : 0)));
      n.S.multiplyMatrices(n.P, n.inv);
    });
    const nk = F.by.get('neck');
    nk.P.multiply(_a.makeRotationFromEuler(_e.set(0.06 + 0.03 * br, -F.tw * 0.7, 0.10 * wave(T, 0.5) + (F.cut === 0 ? F.slip * 2 : 0), 'YXZ'))); nk.S.multiplyMatrices(nk.P, nk.inv);
    { const c = F.by.get('crown'); c.P.multiplyMatrices(nk.S, c.piv).multiply(_a.makeTranslation((F.cut === 4 ? F.slip * 0.7 : 0) + 0.006 - F.burst * 0.05, F.burst * 0.09, 0)); c.S.multiplyMatrices(c.P, c.inv); }
    _w.set(s.x, s.y, s.z).applyMatrix4(F.B); _x.set(0.6, -0.4, -0.7).applyQuaternion(_bq); arm(F, 'R', _d.copy(_w), _out.copy(_x)); hang(F, 'handR', tell ? 0.5 * q : hit ? -0.4 : 0.1);
    _w.set(s.lx, s.ly, s.lz).applyMatrix4(F.B); _x.set(-0.6, -0.4, -0.7).applyQuaternion(_bq); arm(F, 'L', _d.copy(_w), _out.copy(_x)); hang(F, 'handL', 0.1);
    if(F.shade){ const g = en.group; F.shade.off.set(0.5, 0, -0.4).applyQuaternion(g.quaternion).multiplyScalar(g.scale.y); F.shade.keep(); }
  },
};
/* 手は前腕の先に付き、手首だけ少し曲がる */
function hang(F, name, x){ const n = F.by.get(name); n.P.multiplyMatrices(n.up.S, n.piv).multiply(_a.makeRotationX(x)); n.S.multiplyMatrices(n.P, n.inv); }
/* 透け: 消える・現れるは今までの胴の濃さ(foeSetOpacity)を写す。割れた時計の光も一緒に */
function veil(F, en){
  const b = en.body.material, a = clamp(b.opacity / (b.userData.opacityBase || 0.6), 0, 1), m = F.fig.material;
  m.opacity = 0.84 * a; F.eyes.visible = a > 0.12;
}

/* =========================================================
   止刻の残響: 大歯車の胴、針の腕、床の上で振れる振り子、間違った時を指す顔
   ========================================================= */
export function createWardenFigure(entry, def, en){
  const P = en.parts, group = en.group, spec = def.foes.clockWarden, node = (n) => entry.nodes.get('clockWarden_' + n);
  const [big, small] = P.halo.children, ax = { gear: P.gear, pend: P.pend, handL: P.handL, handR: P.handR, halo: big, haloS: small, shade: P.shade };
  const parents = new Map();
  for(const o of Object.values(ax)) for(let p = o; p && p !== group; p = p.parent) parents.set(p, p.parent);
  const gone = [];
  group.traverse(o => { if(o.isMesh && o !== en.body) gone.push(o); });
  const F = makeFigure(entry, 'clockWarden', group, spec);
  stripRaw(F);
  gone.forEach(o => { if(o === big || o === small) o.visible = false; else if(o.parent) o.parent.remove(o); });   // 光輪の歯車は AI の側が毎フレーム回すので、絵だけ消す
  en.body.material.visible = false; en.body.castShadow = false;
  F.far.parent.remove(F.far);
  if(en.xrayShells){ en.xrayShells.length = 0; en.xrayShells.push(F.xray); }
  F.xray.visible = en.visLevel !== 'hidden';
  F.fig.boundingSphere.center.y += 1.4; F.fig.boundingSphere.radius *= 2.4;
  Object.assign(F, { boss: true, clock: 'warden', parents, stamp: 0, time: Math.random() * 6, white: 0, G: new THREE.Matrix4(), L: new THREE.Matrix4(), s: { ry: 0, rx: 0, ly: 0, lx: 0, own: 0, tw: 0, lean: 0, dip: 0, spin: 0 }, side: 1, cd: 0, throwT: 0 });
  bindBones(F, ax, 'clockWarden');
  const m = F.fig.material; m.emissiveMap = m.map; F.glow = 0.14;
  F.lamp = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  glowOn(F, node('glow'), F.lamp);
  F.eye = pieceOn(F.rig, 'root', node('eye'), dressMaterial(node('eye'), F.own)); F.eye.g.visible = false; F.open = 0;   // 割れた文字盤の中央の巨大な目(フェーズ 2 から)
  { const em = F.eye.mesh.material; em.emissiveMap = em.map; em.emissive.setRGB(1, 1, 1); }
  { const eyes = F.eyes; F.seam = new THREE.MeshBasicMaterial(); glowOn(F, node('seam'), F.seam); F.eyes = eyes; }
  const sm = dressMaterial(node('shade'), F.own); sm.emissiveMap = sm.map; sm.transparent = true;
  const eyes = F.eyes; F.keeper = glowOn(F, node('shade'), sm); F.eyes = eyes;
  return F;
}

function updateWarden(F, en, dt){
  const P = en.parts, g = en.group, s = F.s, T = (F.time += dt), ph = en.phase || 1;
  F.top = g; F.stamp++; track(F, g, dt); F.G.copy(world(g));
  const M = en.wardenMove, tell = !!M && M.kind !== 'rewind' && M.step === 'tell', wind = !!en.atkWindup || tell, rec = !wind && en.postAtkRecoveryT > 0, stop = en.special === 'stopTime', back = en.special === 'rewind', k = tell ? smooth(wardenFill(M) * 1.6) : wind ? smooth(1 - en.atkWindupT / Math.max(0.01, en.atkWindupDur)) : 0;
  if(wind && !F.was) F.side = -F.side;   // 左右の針を交互に
  F.was = wind;   // 大きい手(core/tower-warden.js)の振りかぶりも同じ腕で見せる
  if((en.specialCD || 0) > F.cd + 2 && !stop && !back && !F.held) F.throwT = 0.55; F.cd = en.specialCD || 0; F.held = stop || back;   // 針・歯車・秒針を放った
  F.throwT = Math.max(0, F.throwT - dt);
  // own: 今までのゆっくりした振れから、ここで決めた針の向きへどれだけ寄せるか。y = 外へ開く、x = 負で上
  const w = { ry: 0.25, rx: 0, ly: 0.25, lx: 0, own: 0, tw: 0, lean: clamp(F.vz * 0.02, -0.03, 0.06), dip: 0 };
  let rate = 5;
  const R = F.side > 0;
  if(wind){ Object.assign(w, { own: 1, tw: 0.34 * F.side * k, lean: -0.10 * k, dip: 0.06 * k }, R ? { ry: 1.15, rx: -0.95 * k, ly: 0.1, lx: 0.12 } : { ly: 1.15, lx: -0.95 * k, ry: 0.1, rx: 0.12 }); rate = 14; }
  else if(rec){ Object.assign(w, { own: 1, tw: -0.36 * F.side, lean: 0.15, dip: 0.12 }, R ? { ry: -0.75, rx: 0.34, ly: 0.6, lx: -0.1 } : { ly: -0.75, lx: 0.34, ry: 0.6, rx: -0.1 }); rate = 26; }
  else if(stop){ const q = smooth(1 - (en.specialT || 0) / 1.1); Object.assign(w, { own: 1, ry: -0.42, ly: -0.42, rx: -1.38 * smooth(q * 2.2), lx: -1.38 * smooth(q * 2.2), lean: -0.06 }); rate = 10; }   // 二本の針が十二時で重なる
  else if(back){ Object.assign(w, { own: 1, ry: 1.2, ly: 1.2, rx: -0.3, lx: -0.3, lean: -0.12 }); rate = 9; }
  else if(F.throwT > 0){ const q = F.throwT / 0.55; Object.assign(w, { own: 1, ry: 0, rx: 0.15, ly: q > 0.6 ? 0.9 : -0.35, lx: q > 0.6 ? -0.7 : 0.1, tw: q > 0.6 ? -0.3 : 0.28, lean: 0.08 }); rate = 24; }
  for(const n in w) s[n] = toward(s[n], w[n], rate, dt);
  const pz = P.pend.rotation.z;
  body(F.B, 2.4, s.lean, s.tw, -pz * 0.09, pz * 0.10, -s.dip, s.lean * 0.5);   // 振り子と釣り合って揺れる
  F.L.copy(F.B);
  fromAxes(F);
  for(const [n, o, y, x] of [['handR', P.handR, s.ry, s.rx], ['handL', P.handL, -s.ly, s.lx]]){
    const b = F.by.get(n);
    _q.setFromEuler(o.rotation).slerp(eul(x, y, 0), s.own);
    b.P.copy(F.B).multiply(_a.compose(o.position, _q, o.scale)).multiply(_a.makeRotationZ(s.own * (n === 'handR' ? -0.8 : 0.8))); b.S.multiplyMatrices(b.P, b.inv);
  }
  s.spin = toward(s.spin, back ? 1 : 0, 6, dt); F.rev = (F.rev || 0) + s.spin * dt * 9;   // 巻き戻りの間は、歯車も針も逆へ回る
  const more = (n, a, yAxis) => { const b = F.by.get(n); b.P.multiply(yAxis ? _a.makeRotationY(a) : _a.makeRotationZ(a)); b.S.multiplyMatrices(b.P, b.inv); };
  for(const [n, o] of [['dialH', P.dialH], ['dialM', P.dialM]]){ const b = F.by.get(n); b.P.multiplyMatrices(F.B, b.piv).multiply(_a.makeRotationZ(o.rotation.z)); b.S.multiplyMatrices(b.P, b.inv); }
  more('gear', -F.rev, true); more('halo', -F.rev * 0.5, true); more('haloS', F.rev, true); more('dialM', F.rev * 1.4); more('dialH', F.rev * 0.3);
  // 振り子は真下へ、足として床に近い所を振れる。管理人の影は床に座ったまま(体の揺れに付いて行かない)
  { const b = F.by.get('pend'); b.P.multiplyMatrices(F.B, axis(F, P.pend)).multiply(_a.makeRotationX(-s.lean + clamp(F.vz * 0.05, -0.1, 0.18))); b.S.multiplyMatrices(b.P, b.inv); }
  { const b = F.by.get('shade'); b.P.copy(axis(F, P.shade)); b.S.multiplyMatrices(b.P, b.inv); }
  toBones(F);
  const m = F.fig.material;
  readTint(F, en, m, dt);
  if(m.emissiveIntensity === 0){ m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = F.glow; } else if(F.white > 0 && F.white < 0.2) m.emissiveIntensity = 3.2; else m.emissiveIntensity += F.glow;
  F.lamp.color.copy(P.haloMat.emissive).multiplyScalar(stop || wind ? 1.5 : 0.9 + 0.12 * wave(T, 2.1));
  F.seam.color.copy(P.haloMat.emissive).multiplyScalar((ph >= 3 ? 1.25 : ph === 2 ? 0.8 : 0.45) * (0.9 + 0.1 * wave(T, 2.1)) + (stop || wind ? 0.7 : 0));   // 段階が進むほど、歯車と針の割れ目が光る。最後は青白い
  if(ph >= 2){   // 今までの光る球(applyBossPhaseVisual が足す)の代わりに、絞りの羽根の奥の目が開く
    if(F.open === 0) for(const o of g.children) if(o.isMesh && o !== en.body && !o.userData.foeFigure && Math.abs(o.position.y - 4.2) < 0.01) o.visible = false;
    F.open = toward(F.open, 1, 3, dt); F.eye.g.visible = true; F.eye.g.scale.setScalar(0.25 + 0.75 * smooth(F.open)); F.eyes.visible = false;
    F.eye.mesh.material.emissiveIntensity = (stop || wind ? 0.95 : 0.6 + 0.10 * wave(T, 2.1)) + (F.white > 0 && F.white < 0.2 ? 2 : 0);
  }
  if(ph >= 2) F.eye.mesh.material.emissive.lerp(_cool.setHex(ph >= 3 ? 0xa8ccff : 0xffffff), Math.min(1, dt * 2));
  const sm = F.keeper.material; sm.opacity = Math.min(0.75, P.shadeMat.opacity * 2.0); sm.emissive.setRGB(1, 1, 1); sm.emissiveIntensity = 0.45;
}
