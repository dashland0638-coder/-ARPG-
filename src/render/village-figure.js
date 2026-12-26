/* 宵待ちの村の敵の作り直した姿(ENEMY-REBUILD-001、GLB は tools/blender/nextgen/village.py)。
   建てる・被弾の色・影は foe-figure.js のまま。ここは 5 種の姿勢だけを持つ: AI の側(poseVillage*)が決めた腕・上体・首の軸を読み、
   全身の動きへ広げる。当たる時刻・届く所は読むだけで変えない */
import * as THREE from 'three';
import { clamp, createFoeFigure, placeLeg, sink, solveLegs, toward } from './foe-figure.js';
import { FOAM_FIGURE } from '../core/dusk-enemies.js';
import { DUTY } from '../core/foe-figures.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const wave = (t, w, p = 0) => Math.sin(t * w + p);

/* 足元へ向かって透ける。形(共有)へ 1 回だけ、静止の高さで濃さを書く */
export function fadeByHeight(node, fade){
  const g = node.geometry;
  if(g.attributes.color) return;
  const p = g.attributes.position, c = new Float32Array(p.count * 4);
  for(let i = 0; i < p.count; i++){
    const y = _v.fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld).y, k = clamp((y - fade[0]) / (fade[1] - fade[0]), 0, 1);
    c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = fade[2] + (1 - fade[2]) * k * k * (3 - 2 * k);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
}

export function createVillageFigure(entry, kind, spec, en){
  const M = en.mob;
  if(spec.fade) fadeByHeight(entry.nodes.get(kind), spec.fade);
  const F = createFoeFigure(entry, kind, spec, en, [M.reflection, M.ghostPool, M.copyOrb, M.observeMote]);
  F.pose = POSES[kind];
  F.glow = 0; F.tw = 0; F.sway = Math.random() * 6;
  if(spec.fade){ F.fade = true; const m = F.fig.material; m.vertexColors = true; m.transparent = true; m.needsUpdate = true; }
  if(M.copyOrb){   // 写しの光は右手の先に集まる
    const r = F.rig.at('handR'), w = new THREE.Group();
    w.quaternion.copy(r.rest).invert(); w.position.set(0, -0.26, 0.05).applyQuaternion(w.quaternion); w.scale.setScalar(1 / spec.k);
    M.copyOrb.position.set(0, 0, 0); w.add(M.copyOrb); r.b.add(w);
  }
  return F;
}

/* 骨の根元を、型の座標で d だけずらす */
export function shift(rig, n, x, y, z){
  const r = rig.at(n);
  r.b.position.copy(r.lp).add(_v.set(x, y, z).applyQuaternion(_q.copy(r.parent ? r.parent.rest : rig.base).invert()));
}
/* 裾: 進むと後ろへ流れ、体の捻りに少し遅れる */
function hem(F, dt, amount, turn = 0){
  const rig = F.rig, T = F.time;
  F.lag = toward(F.lag, clamp(F.vz * 0.09 * amount, -0.22, 0.42), 3.5, dt);
  F.lagX = toward(F.lagX || 0, clamp(-F.vx * 0.07 * amount, -0.25, 0.25), 3.5, dt);
  for(const [s, d] of [['L', -1], ['R', 1]]){
    rig.world('clothF' + s, F.lag * 0.55 + 0.025 * amount * wave(T, 1.3, d), turn, F.lagX + 0.02 * wave(T, 1.0, d * 2));
    rig.world('clothB' + s, F.lag + 0.035 * amount * wave(T, 1.1, d + 2), turn, F.lagX + 0.02 * wave(T, 0.9, d));
  }
}
const eyes = (rig) => rig.set('eyes');

/* 水鏡の影: 腕を引くほど体が浮いて反り、一撃で全身ごと前へ流れ込む。首は水面を覗くように傾いだまま */
function poseMirror(F, en, M, dt, v, k){
  const rig = F.rig, T = F.time, st = en.mirrorState, wind = st === 'windup', hit = st === 'strike';
  const arm = M.armR.rotation.x, lean = M.upper.rotation.x, sp = M.vSpread || 0, n = M.neck.rotation;
  F.tw = toward(F.tw, wind ? 0.55 : hit ? -0.50 : 0.05 * wave(T, 0.7), hit ? 16 : 6, dt);
  F.pitch = toward(F.pitch, clamp(F.vz * 0.05, -0.08, 0.16) + (hit ? 0.20 : 0), hit ? 18 : 5, dt);
  shift(rig, 'root', 0.02 * wave(T, 0.9), wind ? 0.05 : 0, 0);
  rig.world('root', F.pitch * 0.4, F.tw * 0.35, 0.02 * wave(T, 0.8));
  rig.world('waist', lean * 1.3 + F.pitch, F.tw, 0.03 * wave(T, 0.8, 0.6));
  rig.world('spine', lean * 1.5 + F.pitch * 1.2, F.tw * 1.1, 0.03 * wave(T, 0.8, 1.0));
  rig.world('head', 0.10 + n.x * 0.5 + lean * 0.4 - F.pitch * 0.3, n.y + F.tw * 0.3, 0.13 + 0.05 * wave(T, 0.6));
  eyes(rig);
  F.bendR = toward(F.bendR, wind ? 0.85 : hit ? 0.06 : 0.26, hit ? 22 : 8, dt);
  F.over = toward(F.over || 0, wind ? Math.min(1, sp * 9) * (en.mirrorDepth != null ? en.mirrorDepth : 1) : 0, hit ? 26 : 12, dt);   // 右手だけ頭の上まで振りかぶる(引く深さは AI のまま。分身は浅い)
  for(const [s, d] of [['L', -1], ['R', 1]]){
    const lead = d === 1 ? 1 : 0.82, lift = wind ? 0.30 : hit ? 0.10 : 0;
    F['roll' + s] = toward(F['roll' + s] || 0, d * (0.10 + sp * 0.55 + lift), hit ? 20 : 8, dt);
    const o = d === 1 ? clamp(F.over, 0, 1) : 0;
    rig.set('shoulder' + s, (arm * lead) * (1 - o) - 2.75 * o + 0.05 * wave(T, 1.0, d) - F.pitch * 0.5, 0, F['roll' + s] * (1 - 0.4 * o));
    rig.set('elbow' + s, -F.bendR * (d === 1 ? 1 : 0.8), 0, 0);
    rig.set('hand' + s, wind ? -0.35 : hit ? 0.22 : 0.10 + 0.05 * wave(T, 1.4, d), 0, 0);
  }
  hem(F, dt, 1.35, F.tw * 0.25);
}

/* 写し身: 普段はほとんど動かない。写す間だけ、上げた手を見上げて体ごと伸び上がり、もう一方の袖が後ろへ引かれる */
function poseCopy(F, en, M, dt, v, k){
  const rig = F.rig, T = F.time, n = M.neck.rotation, raise = M.armR.rotation.x, up = clamp(-raise / 2.25, 0, 1);
  F.pitch = toward(F.pitch, clamp(F.vz * 0.05, -0.08, 0.16), 4, dt);
  shift(rig, 'root', 0, 0.05 * up + 0.012 * wave(T, 0.8), 0);
  rig.world('root', F.pitch * 0.4, 0.08 * up, 0);
  rig.world('waist', F.pitch - 0.10 * up, 0.20 * up, -0.05 * up);
  rig.world('spine', F.pitch - 0.14 * up, 0.30 * up, -0.07 * up);
  rig.world('head', 0.05 - 0.28 * up + n.x * 0.3, n.y * (1 - 0.4 * up), -0.09 + 0.05 * up + 0.02 * wave(T, 0.45));
  eyes(rig);
  rig.set('shoulderR', raise + 0.10 * up, 0, 0.06 + 0.16 * up);
  rig.set('elbowR', -(0.16 + 0.34 * Math.sin(Math.PI * up) + 0.10 * up), 0, 0);
  rig.set('handR', -0.30 * up, 0, 0);
  rig.set('shoulderL', 0.03 * wave(T, 0.7, 1.3) + 0.42 * up, 0, -0.06 - 0.22 * up);
  rig.set('elbowL', -0.14 - 0.30 * up, 0, 0);
  rig.set('handL', 0, 0, 0);
  hem(F, dt, 1.0, 0.10 * up);
}

/* 歩く 2 種の脚と腰。turn = 腰の向き */
function walkBase(F, dt, k, stride, ux, uz, crouch, rate, turn, lift){
  const rig = F.rig;
  F.crouch = toward(F.crouch, crouch, rate, dt);
  const drop = solveLegs(F, dt, k, stride, ux, uz, F.crouch, [0, 0.5], lift);
  rig.world('root', 0, turn, 0);
  return drop;
}
function walkLegs(F, dt, drop){
  const T = F.time, rig = F.rig;
  F.lag = toward(F.lag, clamp(F.vz * 0.05, -0.18, 0.30), 4, dt);
  for(const L of F.legs){
    placeLeg(F, L, drop, 1);
    const s = L.hip.slice(-1), flow = F.lag + 0.03 * wave(T, 1.5, L.side);
    const out = Math.atan2(L.fx, 0.8);   // 開いた足に裾が付いていく
    rig.world('clothF' + s, Math.min(flow * 0.5, L.ang * 1.05), 0, out);
    rig.world('clothB' + s, Math.max(flow, L.ang * 0.9), 0, out);
  }
  sink(F, drop);
}
const legSwing = (F) => Math.sin((F.phase + (0.5 - DUTY / 2)) * Math.PI * 2) * F.walk;

/* 記憶漁師: 背を丸めて長い腕を引きずる。投網は後ろ足に乗って腰から振りかぶり、前足へ踏み込んで放る。近接は両腕を広げて溜め、体ごと一回転 */
function poseFisher(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, n = M.neck.rotation, m = en.fisherMelee;
  const net = (en.netWindupT || 0) > 0, thrown = (M.throwT || 0) > 0;
  const wind = !!m && m.windupT > 1e-4, spin = !wind && !!m && m.recoverT > 0;
  const act = net || thrown || wind || spin, still = 1 - F.walk;
  const [A, B] = [F.legs[1], F.legs[0]];
  A.tz = (net ? -0.26 : thrown ? 0.30 : 0) * (0.35 + 0.65 * still); B.tz = (net ? 0.20 : thrown ? -0.22 : 0) * (0.35 + 0.65 * still);
  A.tx = 0.03 + (wind || spin ? 0.08 : 0); B.tx = -A.tx;
  const tw = M.upper.rotation.y, tu = Math.atan2(Math.sin(tw), Math.cos(tw)), hipTurn = clamp(tw * 0.30, -0.4, 0.7);
  const drop = walkBase(F, dt, k, stride * 0.9, ux, uz, wind ? 0.17 : spin ? 0.10 : net ? 0.11 : thrown ? 0.13 : 0.06, act ? 14 : 7, hipTurn, 0.12);
  const sw = legSwing(F), lean = M.upper.rotation.x;
  F.pitch = toward(F.pitch, (net ? -0.14 : thrown ? 0.26 : wind ? 0.12 : 0) + clamp(F.vz * 0.03, 0, 0.12), thrown ? 18 : 8, dt);
  rig.world('waist', lean * 1.0 + F.pitch * 0.7, tw * 0.75 + sw * 0.10, 0.02 * wave(T, 0.8), 'YXZ');
  rig.world('spine', lean * 2.0 + F.pitch, tw + sw * 0.14, 0.03 * wave(T, 0.8, 0.5), 'YXZ');
  rig.world('head', lean * 0.75 + F.pitch * 0.4 + n.x * 0.5, tw - tu * 0.55 + n.y * (act ? 0.4 : 1), 0.07 + 0.03 * wave(T, 0.6), 'YXZ');
  eyes(rig);
  F.bendR = toward(F.bendR, net ? 0.95 : thrown ? 0.05 : wind || spin ? 0.12 : 0.24, thrown || spin ? 24 : 9, dt);
  F.bendL = toward(F.bendL, net ? 0.55 : wind || spin ? 0.12 : 0.24, spin ? 24 : 9, dt);
  const hang = act ? 0 : -lean * 1.7;   // 丸めた背でも腕は真下へ垂れる
  rig.set('shoulderR', M.armR.rotation.x + hang, 0, M.armR.rotation.z + (net ? 0.25 : 0));
  rig.set('shoulderL', M.armL.rotation.x + hang, 0, M.armL.rotation.z);
  rig.set('elbowR', -F.bendR, 0, 0); rig.set('elbowL', -F.bendL, 0, 0);
  const fling = spin ? 0.5 : wind ? -0.3 : 0;
  F.fling = toward(F.fling || 0, fling, spin ? 20 : 8, dt);
  rig.set('handR', thrown ? 0.35 : -0.05, 0, F.fling); rig.set('handL', -0.05, 0, -F.fling);
  walkLegs(F, dt, drop);
}

/* 水門守: 足を開いて鎖を掴み、背を反らせてから、腰を落として体重ごと引き下ろす */
function poseKeeper(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, n = M.neck.rotation, st = en.keeperState, wind = st === 'windup', op = st === 'operate', act = wind || op;
  const pull = op ? clamp((M.armR.rotation.x + 2.6) / 1.9, 0, 1) : 0, reach = act ? clamp(-M.armR.rotation.x / 0.7, 0, 1) : 0;
  F.legs[1].tx = 0.05 + 0.12 * reach; F.legs[0].tx = -F.legs[1].tx;
  F.legs[1].tz = act ? (wind ? 0.12 : 0.18) : 0; F.legs[0].tz = act ? -0.16 : 0;
  F.tw = toward(F.tw, act ? 0.18 - 0.42 * pull : 0, op ? 16 : 6, dt);
  const drop = walkBase(F, dt, k, stride * 0.95, ux, uz, wind ? 0.03 : op ? 0.04 + 0.26 * pull : 0.05, op ? 18 : 7, F.tw * 0.4, 0.15);
  const sw = legSwing(F);
  F.pitch = toward(F.pitch, wind ? -0.16 : op ? -0.10 + 0.52 * pull : 0.05, op ? 18 : 7, dt);
  rig.world('waist', F.pitch * 0.8, F.tw + sw * 0.13, sw * 0.045, 'YXZ');
  rig.world('spine', F.pitch * 1.15 + 0.012 * wave(T, 1.3), F.tw * 1.2 + sw * 0.16, 0, 'YXZ');
  rig.world('head', 0.06 + n.x * 0.5 + (wind ? -0.30 : 0) * reach + F.pitch * 0.35, n.y * (act ? 0.4 : 1) + F.tw * 0.4, 0.04 * wave(T, 0.5), 'YXZ');
  eyes(rig);
  F.bendR = toward(F.bendR, wind ? 0.42 : op ? 0.30 + 0.80 * Math.sin(Math.PI * clamp(pull, 0, 1) * 0.62) : 0.30, op ? 20 : 8, dt);
  for(const [s, d] of [['L', -1], ['R', 1]]){
    const a = M['arm' + s].rotation;
    rig.set('shoulder' + s, a.x - F.pitch * (act ? 0.5 : 0.9), 0, a.z * (act ? 0.4 : 1) - d * 0.10 * reach);
    rig.set('elbow' + s, -F.bendR * (d === 1 ? 1 : 0.88), 0, 0);
    rig.set('hand' + s, 0, 0, d === 1 ? 1.45 * reach : -0.25 * reach);   // 把手は顔の前へ来ないよう外へ倒す
  }
  walkLegs(F, dt, drop);
}

/* 泡沫: 泡は別々に膨らみ、中の人影は少し遅れて揺れる。弾けた直後は泡へ沈む */
function poseFoam(F, en, M, dt){
  const rig = F.rig, T = F.time, b0 = en.body.scale, B = en.bodyScale || b0;
  rig.world('root', 0.04 * wave(T, 1.1), 0.05 * wave(T, 0.6), 0.04 * wave(T, 0.9, 1));
  rig.at('root').b.scale.set(b0.x / B.x, b0.y / B.y, b0.z / B.z);
  const g = en.triggered ? clamp((en.foamGrowT || 0) / 6.5, 0, 1) : 0, g3 = g * g * g, shake = g3 * 0.05 * Math.sin(T * 34);   // 増える直前: 大きく張って震える
  M.foamBubbles.forEach((b, i) => { const r = rig.at('b' + (i + 1)); if(r) r.b.scale.setScalar(b.m.scale.x / b.r * (b.grows ? 1 + 0.26 * g3 + shake : 1 + 0.10 * g3 - shake * 0.5)); });
  const H = M.foamFigure.head.position, down = FOAM_FIGURE.head.y - H.y;
  shift(rig, 'neck', H.x * 0.7, -down * 1.1, 0);
  const near = M.neck.rotation.y;
  rig.set('neck', 0.05 * wave(T, 1.6, -0.9), near * 0.35, -H.x * 1.6);
  rig.set('head', -0.16 + 0.10 * wave(T, 1.2, -0.5), near * 0.8, 0.20 + 0.10 * wave(T, 0.9, -0.9));
}

const POSES = { mirror: poseMirror, copy: poseCopy, fisher: poseFisher, keeper: poseKeeper, foam: poseFoam };
