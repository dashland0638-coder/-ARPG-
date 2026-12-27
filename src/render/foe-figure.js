/* 敵の作り直した姿(core/foe-figures.js の GLB)。今までの敵の組み立て(手足の軸・燭台・足元の影…)は見えない骨組みとしてそのまま残し、
   AI が動かした軸の向きを毎フレーム読んで、骨で曲がる 1 体へ写す。脚だけは床に着くように解き直す。
   three だけに依存する(state・シーンの共有変数には触れない) */
import { reactionAt } from '../core/hit-reaction.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { recordCostumeProblem, registerShadowProxy, makeSkinnedShadowProxy, makeSkinnedXray } from './character-glb.js';
import { attachCharacterShading, setCharacterShading, NEXT_SURFACE } from './character-shading.js';
import { DUTY, footAt, foeStride, solveLeg } from '../core/foe-figures.js';

const _sets = new Map();   // url -> { status, nodes, error, promise }

export function loadFoeSet(def){
  let e = _sets.get(def.url);
  if(e) return e.promise;
  e = { status: 'loading', nodes: new Map(), error: null, url: def.url };
  _sets.set(def.url, e);
  e.promise = import('three/examples/jsm/libs/meshopt_decoder.module.js').then(m => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(m.MeshoptDecoder);
    return loader.loadAsync(def.url);
  }).then(gltf => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if(o.name && !e.nodes.has(o.name)) e.nodes.set(o.name, o); });
    for(const k of Object.keys(def.foes)) for(const n of [...((q) => ['rig_' + q, q, q + '_S'])(def.foes[k].node || k), ...(def.foes[k].pieces || [])]) if(!e.nodes.has(n)) throw new Error('missing ' + n);
    gltf.scene.traverse(o => {
      const mt = o.isMesh && o.material;
      if(!mt) return;
      if(mt.map) mt.map.anisotropy = 4;
      mt.envMapIntensity = NEXT_SURFACE.envMapIntensity;
      if(mt.normalScale) mt.normalScale.setScalar(NEXT_SURFACE.normalScale);
    });
    e.status = 'ready';
    return e;
  }).catch(err => {
    e.status = 'error'; e.error = String(err && err.message || err);   // 読み直さない: 毎フレームの見回りから呼ばれるので、以前の姿のまま続ける
    recordCostumeProblem(def.url, e.error);
    return e;
  });
  return e.promise;
}
export function foeSetState(def){ return _sets.get(def.url) || null; }

/* 燭台の炎: 角錐だった形を、丸い根元から細く立つ形にする(色・大きさ・消え方は今までどおり AI の側が決める) */
let _flameGeo = null;
export function flameGeometry(){
  if(!_flameGeo) _flameGeo = new THREE.LatheGeometry([[0, -0.036], [0.011, -0.030], [0.017, -0.016], [0.016, 0.002], [0.010, 0.026], [0.004, 0.048], [0, 0.064]].map(p => new THREE.Vector2(p[0], p[1])), 10);
  return _flameGeo;
}

/* 壁越しの影。敵は靴・裾・影の房が重なって濃く見えるので、その分だけ薄くした 1 枚を敵どうしで共有する */
let _foeXray = null;
function foeXrayMaterial(base){
  if(!_foeXray){ _foeXray = base.clone(); if(_foeXray.uniforms.uOpacity) _foeXray.uniforms.uOpacity.value *= 0.45; }
  return _foeXray;
}

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const toward = (x, to, rate, dt) => x + (to - x) * (1 - Math.exp(-rate * dt));

/* 5 体が同じ骨の名前を持つので、読み込みが付けた番号(hipL_2)を外す */
const bone = (n) => n.replace(/_\d+$/, '');

/* 1 体分の骨。D = 型の座標での回転(静止からの差)。親から順に決める */
class Rig {
  constructor(root, holder){
    this.bones = new Map(); this.order = [];
    const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    const s = new THREE.Vector3();
    root.traverse(b => {
      if(!b.isBone) return;
      const name = bone(b.name);
      const r = { b, name, parent: b.parent && b.parent.isBone ? this.bones.get(bone(b.parent.name)) : null, rest: new THREE.Quaternion(), pos: new THREE.Vector3(),
        lp: b.position.clone(), D: new THREE.Quaternion(), W: new THREE.Quaternion(), sy: 1 };
      _m.multiplyMatrices(inv, b.matrixWorld).decompose(r.pos, r.rest, s);
      this.bones.set(name, r); this.order.push(r);
    });
    this.base = new THREE.Quaternion();   // 一番上の骨の親(armature)の向き
    const top = this.order[0].b.parent;
    _m.multiplyMatrices(inv, top.matrixWorld).decompose(_v, this.base, s);
  }
  at(n){ return this.bones.get(n) || null; }
  /* 親に対する差(型の座標の Euler)。親の動きには付いていく */
  set(n, x = 0, y = 0, z = 0){
    const r = this.bones.get(n); if(!r) return;
    r.D.setFromEuler(_e.set(x, y, z, 'XYZ'));
    if(r.parent) r.D.premultiply(r.parent.D);
  }
  /* 型の座標でそのままの向き(親の動きを打ち消す) */
  world(n, x = 0, y = 0, z = 0, order = 'XYZ'){ const r = this.bones.get(n); if(r) r.D.setFromEuler(_e.set(x, y, z, order)); }
  apply(){
    for(const r of this.order){
      r.W.copy(r.D).multiply(r.rest);
      _q.copy(r.parent ? r.parent.W : this.base).invert();
      r.b.quaternion.copy(_q).multiply(r.W);
    }
  }
}

function leg(rig, hip, knee, ankle, bend){
  const h = rig.at(hip), k = rig.at(knee), a = rig.at(ankle);
  return { hip, knee, ankle, bend, side: Math.sign(h.pos.x), a: [k.pos.y - h.pos.y, k.pos.z - h.pos.z], b: [a.pos.y - k.pos.y, a.pos.z - k.pos.z],
    t: [a.pos.y - h.pos.y, a.pos.z - h.pos.z], h: h.pos, foot: a.pos, sx: 0, sz: 0, tx: 0, tz: 0, lift: 0 };
}

export function pieceOn(rig, bone, src, mat){
  const r = rig.at(bone), at = src.userData.at;
  const g = new THREE.Group();   // 型の座標と同じ向きの置き場
  const hold = new THREE.Group();
  hold.quaternion.copy(r.rest).invert();
  hold.position.set(at[0] - r.pos.x, at[1] - r.pos.y, at[2] - r.pos.z).applyQuaternion(hold.quaternion);
  hold.add(g);
  r.b.add(hold);
  const m = new THREE.Mesh(src.geometry, mat);
  src.matrixWorld.decompose(m.position, m.quaternion, m.scale);
  m.castShadow = false; m.userData.noOutline = true; m.userData.foeFigure = true;   // foe-shading の置き換えの対象外(塗りは dress が決める)
  g.add(m);
  return { g, mesh: m, bone: r };
}

/* キャラクターと同じ塗りの材質(1 体ごとの写し)。own = 被弾の色・透けを後で書くための控え */
export function dressMaterial(src, own){
  const m = src.material.clone();
  attachCharacterShading(m, (x, y, z) => new THREE.Vector3(x, y, z));
  setCharacterShading(m, 'atlasNext');
  m.emissive.setHex(0x000000);
  m.forceSinglePass = true;   // 透ける間も 1 回で描く
  own.push(m);
  return m;
}

/* 骨で曲がる 1 体(本体・影の代役・壁越しの影)を parent の中に建てる */
export function makeFigure(entry, kind, parent, spec){
  const root = new THREE.Group();
  root.name = 'foe-figure';
  const inst = cloneSkinned(entry.nodes.get('rig_' + kind));
  root.add(inst);
  root.updateMatrixWorld(true);
  let fig = null, far = null;
  inst.traverse(o => { if(o.isSkinnedMesh){ if(o.name === kind + '_S') far = o; else if(o.name === kind) fig = o; } });
  if(!fig || !far) throw new Error('foe figure ' + kind + ': no mesh');
  const rig = new Rig(inst, root);
  const own = [];
  fig.material = dressMaterial(fig, own);
  fig.castShadow = false; fig.receiveShadow = false;
  // 曲がっても収まる大きさの球で、画面の外の 1 体は描かない
  _m.copy(fig.matrixWorld).invert();
  fig.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spec.beast ? 0.8 : 1.35, 0), 2.6).applyMatrix4(_m);
  const proxy = makeSkinnedShadowProxy(far, far.skeleton), xray = makeSkinnedXray(far, far.skeleton);
  far.parent.add(proxy, xray);
  [proxy, xray].forEach(o => { o.position.copy(far.position); o.quaternion.copy(far.quaternion); o.scale.copy(far.scale); });
  xray.boundingSphere = fig.boundingSphere.clone().applyMatrix4(fig.matrixWorld).applyMatrix4(_m.copy(far.matrixWorld).invert());
  xray.frustumCulled = true;
  xray.material = foeXrayMaterial(xray.material);
  const legs = spec.soft ? [] : spec.beast
    ? [leg(rig, 'shoulderL', 'elbowL', 'handL', -1), leg(rig, 'shoulderR', 'elbowR', 'handR', -1), leg(rig, 'hipL', 'kneeL', 'ankleL', 1), leg(rig, 'hipR', 'kneeR', 'ankleR', 1)]
    : [leg(rig, 'hipL', 'kneeL', 'ankleL', 1), leg(rig, 'hipR', 'kneeR', 'ankleR', 1)].sort((a, b) => a.side - b.side);   // [影の側(-x), 人の側(+x)]
  root.scale.setScalar(spec.k);
  parent.add(root);
  return { kind, root, fig, far, proxy, xray, rig, own, spec, legs };
}

/* 手の持ち物の向きを、腕の動きに関わらず型の座標で決める */
export function turnPiece(rig, piece, x, y, z){
  _q.setFromEuler(_e.set(x, y, z, 'YXZ'));
  piece.g.quaternion.copy(_q2.copy(piece.bone.D).invert()).multiply(_q);
}

/* en.group の中に新しい姿を建て、今までの部品の絵を外す。返す物を毎フレーム update する */
export function createFoeFigure(entry, kind, spec, en, also = []){
  const M = en.mob, group = en.group;
  const B = makeFigure(entry, kind, group, spec), { root, fig, far, proxy, xray, rig, own } = B;
  const dress = (src) => dressMaterial(src, own);
  far.parent.remove(far);

  // 今までの部品の絵だけを外す(軸の Group は残す)。残す物: 足元の影・炎・手元の影・猟犬の光る目
  const keep = new Set([M.handShadow, ...(M.flames || []), ...(spec.beast && !spec.road && M.eyes || []), ...also].filter(Boolean));
  if(M.groundShadow) M.groundShadow.traverse(o => keep.add(o));
  const gone = [];
  const mine = new Set(); root.traverse(o => mine.add(o));
  group.traverse(o => { if(o.isMesh && !keep.has(o) && !mine.has(o) && o !== en.body) gone.push(o); });
  gone.forEach(o => { if(o.parent) o.parent.remove(o); });
  en.body.material.visible = false;   // 胴は当たりの半径・被弾の色・溜めの膨らみの基準なので、絵だけ消して残す
  en.body.castShadow = false;
  if(en.xrayShells){ en.xrayShells.length = 0; en.xrayShells.push(xray); }
  xray.visible = en.visLevel !== 'hidden';

  const F = { kind, root, fig, far, proxy, xray, rig, own, spec, beast: !!spec.beast, phase: Math.random(), walk: 0, vx: 0, vz: 0, px: group.position.x, pz: group.position.z,
    time: Math.random() * 9, bendR: 0.28, bendL: 0.2, crouch: 0, lag: 0, swing: 0, jaw: 0, pitch: 0, white: 0, cock: 0, keyring: null, candle: null, self: null, legs: B.legs };

  const kr = entry.nodes.get(kind + '_keyring');
  if(kr && M.keyring) F.keyring = pieceOn(rig, 'handR', kr, dress(kr));
  const cs = entry.nodes.get(kind + '_candle');
  if(cs && M.flames){
    F.candle = pieceOn(rig, 'handR', cs, dress(cs));
    const f = cs.userData.flames;
    M.flames.forEach((fl, i) => {
      const w = new THREE.Group();   // 炎の大きさは AI の側が毎フレーム書くので、縮尺だけ外で戻す
      w.position.set(f[i * 3], f[i * 3 + 1] + 0.05, f[i * 3 + 2]); w.scale.setScalar(1 / spec.k);
      fl.position.set(0, 0, 0); fl.geometry = flameGeometry(); w.add(fl); F.candle.g.add(w);
    });
    if(M.candleLight){ M.candleLight.position.set(0, 0.62, 0.12); F.candle.g.add(M.candleLight); }
  }
  if(M.handShadow){
    const r = rig.at('handR'), w = new THREE.Group();
    w.quaternion.copy(r.rest).invert(); w.position.set(0, -0.12, 0.04).applyQuaternion(w.quaternion); w.scale.setScalar(1 / spec.k);
    M.handShadow.position.set(0, 0, 0); w.add(M.handShadow); r.b.add(w);
  }
  if(F.beast && !spec.road && M.eyes){   // 猟犬の目は暗がりでも赤く見える(今までと同じ印)
    const r = rig.at('head');
    M.eyes.forEach((o, i) => {
      const w = new THREE.Group(), x = i === 0 ? -0.096 : 0.069;
      w.quaternion.copy(r.rest).invert(); w.position.set(x - r.pos.x, (i === 0 ? 1.262 : 1.268) - r.pos.y, (i === 0 ? 0.870 : 0.872) - r.pos.z).applyQuaternion(w.quaternion);
      o.position.set(0, 0, 0); o.scale.set(0.36, 0.26, 0.24); w.add(o); r.b.add(w);
    });
  }
  if(M.shadowSelf){
    const mt = new THREE.MeshBasicMaterial({ color: 0x0a0814, transparent: true, opacity: 0.62, depthWrite: false });
    own.push(mt);
    const pre = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });   // 先に奥行きだけ書き、重なった面が濃く見えないようにする
    own.push(pre);
    [pre, mt].forEach((mat, i) => {
      const s = new THREE.SkinnedMesh(far.geometry, mat);
      s.bind(far.skeleton, far.bindMatrix);
      s.bindMode = 'detached';
      s.bindMatrixInverse.identity();
      s.frustumCulled = false; s.userData.noOutline = true; s.renderOrder = i ? -0.01 : -0.02;   // 剣の軌跡など、手前の透ける物より先に描く
      s.updateMatrixWorld = function(){ if(this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, _m.copy(group.matrixWorld).invert()); };
      M.shadowSelf.add(s);
      F.self = s;
    });
  }
  return F;
}

export function castFoeFigure(F){ registerShadowProxy(F.proxy); }

/* AI が動かした軸を読んで骨へ写す。floorY = その敵の床の高さ */
export function updateFoeFigure(F, en, dt, floorY){
  if(!(dt > 0)) return;
  const M = en.mob, g = en.group, rig = F.rig, k = F.spec.k * g.scale.y;
  F.time += dt;
  // ---- 進んだ量(ワープは歩きに数えない) ----
  const dx = g.position.x - F.px, dz = g.position.z - F.pz;
  F.px = g.position.x; F.pz = g.position.z;
  const step = Math.hypot(dx, dz);
  const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
  const far = step > 1.2;
  F.vx = toward(F.vx, far ? 0 : (dx * c - dz * s) / dt, 14, dt);
  F.vz = toward(F.vz, far ? 0 : (dx * s + dz * c) / dt, 14, dt);
  const v = Math.hypot(F.vx, F.vz);
  F.walk = toward(F.walk, v > 0.12 ? 1 : 0, v > 0.12 ? 12 : 8, dt);
  const legLen = F.legs.length ? (F.legs[0].h.y - F.legs[0].foot.y) * k : 0.9;
  const stride = foeStride(v, legLen, F.beast);
  if(!far) F.phase = (F.phase + step / stride) % 1;
  const ux = v > 0.05 ? F.vx / v : 0, uz = v > 0.05 ? F.vz / v : 1;
  // ---- 体の上下の揺れは脚の側で作るので、床の高さへ戻す ----
  const off = (floorY - g.position.y) / g.scale.y;
  F.root.position.y = Math.abs(off) < 0.4 && Math.abs(g.rotation.x) < 0.5 ? off : 0;

  if(!F.pose && !F.spec.road) react(F, en, dt);   // 森の洋館の敵。道の敵は road-figure.js の brace
  if(F.pose) F.pose(F, en, M, dt, v, k, stride, ux, uz);   // 村の 5 種(village-figure.js)
  else if(F.beast) poseBeast(F, en, M, dt, v, k, stride, ux, uz);
  else posePerson(F, en, M, dt, v, k, stride, ux, uz);
  rig.apply();
  tint(F, en, M, dt);
}

/* 仰け反り(core/hit-reaction.js)。体ごと傾く分を打ち消して足を床に残し、上体・首・膝で受ける。倒れる時は体ごと */
export const NO_REACT = Object.freeze({ x: 0, z: 0, yaw: 0, head: 0, drop: 0, w: 0, px: 0, pz: 0 });
function react(F, en, dt){
  const g = en.group.rotation, alive = !en.knockedDown && !en.dead && en.hp > 0, r = en.react;
  if(r) r.t += dt;
  const w = alive && r ? reactionAt(r) * r.depth : 0;
  F.brace = alive && en.flinch > 0 ? 1 : toward(F.brace || 0, 0, alive ? 18 : 40, dt);
  if(F.brace < 0.01) F.root.quaternion.identity();
  else {
    const baseZ = en.mob.baseRotZ || 0;
    _q.setFromEuler(_e.set(0, g.y, baseZ, g.order));
    _q2.setFromEuler(g).invert().multiply(_q);
    F.root.quaternion.identity().slerp(_q2, F.brace);
  }
  const R = F.re || (F.re = { ...NO_REACT });
  R.w = w;
  if(!w){ R.x = R.z = R.yaw = R.drop = R.px = R.pz = 0; R.head = toward(R.head, 0, 12, dt); return; }
  R.x = (r.pz * 0.68 + r.fold * 0.80) * w; R.z = -r.px * 0.62 * w; R.yaw = clamp(r.twist * 1.15 * w, -1.1, 1.1);
  R.drop = r.drop * 0.27 * w; R.px = r.px * w; R.pz = r.pz * w;
  R.head = toward(R.head, R.x, 16, dt);   // 頭は体より少し遅れて付いてくる
}

/* 足を床に着けたまま腰の高さを決め、脚を解く。drop = 沈み(型の寸法) */
export function solveLegs(F, dt, k, stride, ux, uz, drop, phases, lift){
  const rig = F.rig, half = stride / k, w = F.walk;
  let need = drop;
  for(let i = 0; i < F.legs.length; i++){
    const L = F.legs[i], p = footAt(F.phase + phases[i]);
    const mv = Math.abs(L.sz - L.tz) + Math.abs(L.sx - L.tx);   // 構えの踏み替え。動く間だけ足を上げる
    L.sx = toward(L.sx, L.tx, 11, dt); L.sz = toward(L.sz, L.tz, 11, dt);
    L.fx = p.f * half * ux * w + L.sx; L.fz = p.f * half * uz * w + L.sz;
    L.up = p.up * lift * w + Math.min(0.10, mv * 0.45);
    L.roll = p.up * w;
    const len = (Math.hypot(L.a[0], L.a[1]) + Math.hypot(L.b[0], L.b[1])) * 0.995;
    const z = L.t[1] + L.fz, y = Math.sqrt(Math.max(0.01, len * len - z * z - L.fx * L.fx));
    need = Math.max(need, -(L.t[0] + L.up) - y);
  }
  return need;
}
export function placeLeg(F, L, drop, dir){
  const rig = F.rig;
  const y = L.t[0] + drop + L.up, z = L.t[1] + L.fz;
  const side = Math.atan2(L.fx, -y), yy = -Math.hypot(y, L.fx);
  const [a, b] = solveLeg(L.a, L.b, [yy, z], L.bend);
  rig.world(L.hip, a, 0, side, 'ZXY');
  rig.world(L.knee, b, 0, side, 'ZXY');
  rig.world(L.ankle, L.roll * 0.45 * dir, 0, 0);
  L.ang = a;
}

function posePerson(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, st = en.servantState, atk = en.servantAttack, T = F.time;
  const R = F.re || NO_REACT;
  const act = st === 'windup' || st === 'strike' || st === 'recover' || st === 'shift' || st === 'fade' || st === 'emerge';
  const left = atk === 'sweep' || atk === 'lash';
  const maidCast = M.mansionKind === 'maid' && (en.fireCharging || (en.shotRootT || 0) > 0);
  // ---- 踏み込み: 振る側の足を引いて溜め、振りで前へ ----
  let near = 0, away = 0, cr = 0.02;
  if(st === 'windup'){ near = -0.26; away = 0.14; cr = 0.07; }
  else if(st === 'strike'){ near = 0.30; away = -0.24; cr = 0.13; }
  else if(st === 'recover'){ near = 0.16; away = -0.14; cr = 0.09; }
  else if(maidCast){ near = 0.12; away = -0.06; cr = 0.03; }
  const still = 1 - F.walk;
  const [A, B] = left ? [F.legs[0], F.legs[1]] : [F.legs[1], F.legs[0]];
  A.tz = near * (0.35 + 0.65 * still); B.tz = away * (0.35 + 0.65 * still);
  A.tx = A.side * (act ? 0.05 : 0.015); B.tx = B.side * (act ? 0.05 : 0.015);
  const soft = M.mansionKind === 'maid' ? 0.35 : 1;   // 長い裾: 膝が前掛けを突き抜けないように浅く
  A.tz += R.pz * 0.30 * soft; B.tz -= R.pz * 0.08 * soft; A.tx += R.px * 0.16 * soft;   // 押された側へ片足が出る
  F.crouch = toward(F.crouch, cr + R.drop * soft, R.w > 0.05 ? 26 : st === 'strike' ? 18 : 8, dt);
  const skirt = M.mansionKind === 'maid';
  const drop = solveLegs(F, dt, k, stride * (skirt ? 0.999 : 1), ux, uz, F.crouch, [0, 0.5], 0.16 + Math.min(0.12, v * 0.03));
  const sw = Math.sin((F.phase + (0.5 - DUTY / 2)) * Math.PI * 2) * F.walk;   // + = -x 側の脚が前
  // 使用人の右腕の一撃は腕の振りが小さく読めないので、体ごと引いて振りかぶり、体ごと振り込む(時間は AI のまま)
  F.cock = toward(F.cock, M.mansionKind !== 'servant' || left ? 0 : st === 'windup' ? 1 : st === 'strike' ? -0.55 : 0, st === 'windup' ? 13 : st === 'strike' ? 24 : 7, dt);
  const tw = (M.twist || 0) + F.cock * 0.55 + R.yaw, lean = (en.body.rotation.x || 0) + R.x, br = Math.sin(T * 1.55);
  const run = clamp(v / (k * 4.2), 0, 1) * F.walk;
  F.pitch = toward(F.pitch, 0.05 + run * 0.20 * Math.max(0, uz) - run * 0.08 * Math.max(0, -uz), 7, dt);
  // ---- 腰 ----
  const hip = rig.at('root');
  rig.world('root', 0, tw * 0.25 - sw * 0.10, 0);
  hip.b.position.set(hip.lp.x, hip.lp.y, hip.lp.z); hip.drop = drop;
  F.rootDrop = drop;
  // ---- 上体。腕の向きは AI の軸のまま(届く所が変わらない)、体だけ付いていく ----
  rig.world('waist', F.pitch + lean - R.x * 0.45 + 0.012 * br, tw - R.yaw * 0.4 + sw * 0.12, R.z * 0.55);
  rig.world('spine', F.pitch + lean, tw, R.z);
  const n = M.neck.rotation;
  rig.world('head', 0.03 + n.x * 0.6 + (F.pitch + lean - R.x) * 0.35 + R.head * 1.25, tw * 0.45 + n.y, n.z * 0.6 + R.z * 1.3 + Math.sin(T * 0.47) * 0.015);
  rig.set('eyes');
  // ---- 右腕(人のまま) ----
  const A2 = M.armR.rotation, busy = act || maidCast;
  let bend = 0.34 + run * 0.7, rx = A2.x, rz = 0.05;
  if(busy){ rz = A2.z || 0.05; }
  if(st === 'windup' && !left) bend = M.mansionKind === 'servant' ? 1.45 : 0.95; else if(st === 'strike' && !left) bend = 0.12;
  else if(st === 'windup' || st === 'strike') bend = 0.7;
  if(M.candle && !(st === 'strike' && !left)) bend = Math.max(bend, 0.75);
  if(maidCast) bend = 0.10 - (M.foreR ? M.foreR.rotation.x : 0) * 0.6;
  F.bendR = toward(F.bendR, bend, st === 'strike' ? 22 : 9, dt);
  F.armR = busy ? (F.armR == null ? rx : toward(F.armR, rx, 26, dt)) : toward(F.armR == null ? 0 : F.armR, (M.candle ? -0.12 : 0.02) + sw * (0.34 + run * 0.35) * (M.candle ? 0.35 : 1) + 0.015 * br, 14, dt);
  rig.world('shoulderR', F.armR - Math.max(0, F.cock) * 1.05 + (F.pitch + lean) * 0.4, tw * (busy ? 1 : 0.8), rz + 0.03 + 0.62 * R.w * (busy ? 0.4 : 1));
  rig.set('elbowR', -F.bendR, 0, 0);
  rig.set('handR', 0, 0, 0);
  // ---- 左腕 ----
  if(M.shadowArm){
    const r = M.shadowArm.rotation, idle = act ? 0 : 1;
    F.swing = toward(F.swing, -sw * 0.22 * idle + (idle ? run * 0.35 : 0), 10, dt);
    let lb = 0.16 + 0.04 * Math.sin(T * 0.8);
    if(left && st === 'windup') lb = 0.85; else if(left && st === 'strike') lb = 0.05; else if(act) lb = 0.45;
    F.bendL = toward(F.bendL, lb, st === 'strike' ? 20 : 8, dt);
    // 影腕の大振りは、下げたままでなく体の外から前へ持ち上げて通す(振りの向き = AI の軸の yaw はそのまま)
    const up = !left ? 0 : st === 'windup' ? 0.95 * clamp(Math.abs(r.y - tw) / 1.2, 0, 1) : st === 'strike' ? 1.30 : 0;
    F.raise = toward(F.raise || 0, up, st === 'strike' ? 30 : st === 'recover' ? 5 : 12, dt);
    const high = clamp(F.raise / 0.9, 0, 1);
    rig.world('shoulderL', r.x * (1 - high * 0.6) - F.raise + F.swing + (F.pitch + lean) * 0.3, r.y, (r.z * 0.8 + 0.02) * (1 - high * 0.7), 'YXZ');
    rig.set('elbowL', -F.bendL, 0, 0);
    rig.set('handL', -F.bendL * 0.35 - 0.06, 0, 0);
    const sL = rig.at('shoulderL').b.scale; sL.set(1, M.shadowArm.scale.y, 1);
  } else {
    const cast = maidCast ? 1 : 0;
    F.swing = toward(F.swing, cast ? -0.62 : -sw * (0.30 + run * 0.3), 9, dt);
    F.bendL = toward(F.bendL, cast ? 1.25 : 0.34 + run * 0.6, 9, dt);
    rig.world('shoulderL', F.swing + 0.02 + R.x * 0.5, tw + cast * 0.25, -0.08 - 0.70 * R.w);
    rig.set('elbowL', -F.bendL, 0, 0);
    rig.set('handL', 0, 0, 0);
  }
  // ---- 脚と裾 ----
  F.lag = toward(F.lag, clamp(F.vz * 0.05, -0.18, 0.30), 4, dt);
  for(const L of F.legs){
    placeLeg(F, L, drop, 1);
    const sfx = L.hip.slice(-1);
    const flow = F.lag + 0.02 * Math.sin(T * 1.7 + L.side);
    rig.world('clothF' + sfx, Math.min(flow * 0.5, L.ang * 0.9), 0, 0);
    rig.world('clothB' + sfx, Math.max(flow, L.ang * 0.9), 0, 0);
  }
  // ---- 持ち物: 鍵束は手から下がり、燭台は立てて持つ ----
  if(F.keyring){
    const h = rig.at('handR'), K = M.keyring.rotation;
    const want = F.armR - F.bendR;
    F.hang = toward(F.hang == null ? 0 : F.hang, want * (act && !left ? 0.75 : 0.25), act ? 16 : 6, dt);
    _q.setFromEuler(_e.set(F.hang + K.x * 0.5, 0, K.z + Math.sin(T * 1.3) * 0.03));
    F.keyring.g.quaternion.copy(_q2.copy(h.D).invert()).multiply(_q);
  }
  if(F.candle){
    const h = rig.at('handR'), want = F.armR - F.bendR;
    const held = !left && (st === 'strike' || st === 'recover') ? 0.95 : !left && st === 'windup' ? 0.35 : 0;
    F.hang = toward(F.hang == null ? 0 : F.hang, (want + 1.2) * held, st === 'strike' ? 24 : 8, dt);
    _q.setFromEuler(_e.set(F.hang, tw, 0.04));
    F.candle.g.quaternion.copy(_q2.copy(h.D).invert()).multiply(_q);
  }
  sink(F, drop);
}

/* 沈みは骨の根元の位置で入れる(足は placeLeg が床に残す) */
export function sink(F, drop){
  const r = F.rig.at('root');
  _v.set(0, -drop, 0).applyQuaternion(_q.copy(F.rig.base).invert());
  r.b.position.copy(r.lp).add(_v);
}

function poseBeast(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, cs = en.chargeState, R = F.re || NO_REACT;
  const n = M.neck.rotation;
  const crouch = cs === 'telegraph' || cs === 'dash' ? clamp((n.x - 0.22) / 0.42, 0, 1) : 0;
  F.crouch = toward(F.crouch, crouch * (cs === 'dash' ? 0.16 : 0.36) + R.drop, R.w > 0.05 ? 26 : 12, dt);
  F.jaw = toward(F.jaw, cs === 'telegraph' ? 0.30 : cs === 'dash' ? 0.46 : 0.03 + 0.03 * Math.sin(T * 2.4), 10, dt);
  const run = clamp((v / k - 3) / 4, 0, 1) * F.walk;
  F.gallop = toward(F.gallop || 0, run, 6, dt);
  // 歩きは対角、走りは前後の組へ寄せる
  const p = [0, 0.5 - 0.36 * F.gallop, 0.5 + 0.05 * F.gallop, 0 + 0.62 * F.gallop];
  F.legs.forEach((L, i) => { L.tz = crouch ? (i < 2 ? 0.12 : -0.06) * crouch : 0; L.tx = L.side * 0.03 * crouch; });
  const drop = Math.min(solveLegs(F, dt, k, stride, ux, uz, F.crouch, p, 0.13 + 0.10 * F.gallop), Math.max(F.crouch, 0.20));   // 走りで腹が床に着くほど沈まない(脚は伸び切って床を離れる)
  const wave = Math.sin(F.phase * Math.PI * 2) * F.walk;
  const pitch = 0.10 * crouch * (cs === 'telegraph' ? 1 : 0.4) + wave * 0.12 * F.gallop + Math.sin(T * 1.6) * 0.006;
  rig.world('root', 0, 0, R.z * 0.4);
  rig.world('waist', R.x * 0.25, R.yaw * 0.5, R.z + Math.sin(F.phase * Math.PI * 2) * 0.03 * F.walk);
  rig.world('head', (n.x - 0.22) * 0.9 - pitch * 0.4 + R.head * 0.8 + 0.02 * Math.sin(T * 1.6), n.y * 0.9 + R.yaw, R.z * 1.3);
  rig.set('jaw', F.jaw, 0, 0);
  const t = M.tail.rotation, tt = M.tailTip.rotation;
  rig.world('tail', (t.x + 0.9) * 1.1 - 0.25 * F.gallop, t.z * 0.6, t.z * 0.35);
  rig.set('tail2', 0.12 * Math.sin(T * 1.9), tt.z * 0.7, 0);
  for(const L of F.legs) placeLeg(F, L, drop, 1.6);
  sink(F, drop);
}

/* 被弾の白・交戦の光は、今までどおり胴の材質へ書かれる。それを読んで全身へ薄く写す */
export function tint(F, en, M, dt){
  readTint(F, en, F.fig.material, dt);
  for(const o of F.own) if(o.isMeshStandardMaterial){   // 消える・現れる間だけ透ける描き方にする
    const see = o.opacity < 0.999 || !!F.fade;
    if(o.transparent !== see){ o.transparent = see; o.needsUpdate = true; }
  }
  if(F.keyring && en.shieldMat){ const p = F.keyring.mesh.material; p.emissive.copy(en.shieldMat.emissive); p.emissiveIntensity = en.shieldMat.emissiveIntensity * 0.7; }
}
export function readTint(F, en, m, dt){
  const b = en.body.material;
  const white = b.color.r > 0.99 && b.color.g > 0.99 && b.color.b > 0.99;
  F.white = white ? F.white + dt : 0;   // 倒した一撃の白は胴に残ったままになるので、長さで切る(湧き直しても光らない)
  if(white && F.white < 0.2){ m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 0.62; }
  else if(en.hlOn){ m.emissive.copy(b.emissive); m.emissiveIntensity = clamp((b.emissiveIntensity - (en.baseEmissiveI || 0)) * 0.30, 0, 0.4); }
  else m.emissiveIntensity = 0;
}

/* この 1 体だけの物(骨のテクスチャ)を捨てる。形とテクスチャは共有。材質は捨てない: 最後の 1 つを捨てると次に作る時に組み直しで止まる */
export function disposeFoeFigure(F){ F.fig.skeleton.dispose(); F.far.skeleton.dispose(); }
