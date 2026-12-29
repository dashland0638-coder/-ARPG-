/* 道の敵の作り直した姿(ENEMY-REBUILD-001、GLB は tools/blender/nextgen/road.py)。
   AI の状態(溜め・突進・射撃・ガード)と、今までの軸(首の向き・尾・盾・目の色)を読んで骨へ写す。当たる時刻・届く所・数値は変わらない。
     beast … 四つ足の獣。溜めで前脚が地面を掻き、突進は体を伸び縮みさせて走り、終わると頭を振る
     crawl … 這う射撃の獣。背骨が左右にうねり、溜めで胸を起こして喉と尾の先が光る
     stone … 石の守衛。体は積んだ石のまま、継ぎ目ごとにずれて重く踏む。盾は今までの軸に付いて垂れる・光る
     eel   … 脚の無い長い体。尾は頭が通った向きを少し遅れて追う */
import * as THREE from 'three';
import { clamp, createFoeFigure, dressMaterial, makeFigure, toward, updateFoeFigure } from './foe-figure.js';
import { glowOn } from './ship-figure.js';
import { footAt, solveLeg } from '../core/foe-figures.js';
import { meleeWindupProgress } from '../core/enemy-profiles.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

/* 種類ごとの癖。paw = 溜めで地面を掻く、low = 溜めで沈む深さ、head = 溜めで頭を下げる角度(角を前へ)、jaw = 口を開く、bound = 走りの伸び縮み、stomp = 踏み込みの重さ */
const HABIT = {
  roadEater: { paw: 1, low: 0.12, head: 0.30, jaw: 0.42, bound: 1.0 }, moorBeast: { paw: 0, low: 0.20, head: 0.22, jaw: 0.34, bound: 1.25 },
  roadBeast: { paw: 1, low: 0.12, head: 0.42, jaw: 0.34, bound: 1.0 }, bigBeast: { paw: 1, low: 0.10, head: 0.34, jaw: 0.40, bound: 0.7, stomp: 0.03 },
  rockFang: { paw: 1, low: 0.08, head: 0.26, jaw: 0.22, bound: 0.6, stomp: 0.03 }, bigHorn: { paw: 1, low: 0.10, head: 0.62, jaw: 0.06, bound: 0.8 },
};

export function createRoadFigure(entry, kind, spec, en){
  const M = en.mob, node = (n) => entry.nodes.get(kind + '_' + n);
  const F = createFoeFigure(entry, kind, spec, en);
  F.road = spec.road; F.group = en.group; F.ch = 0; F.shake = 0; F.kneel = 0; F.go = 0; F.lift = 0; F.fire = 0; F.spit = 0; F.yaw0 = en.group.rotation.y; F.lags = [0, 0, 0, 0]; F.at = {};
  F.pose = { beast: poseBeast, crawl: poseCrawl, stone: poseStone, eel: poseEel }[spec.road];
  F.fig.boundingSphere.radius *= 1.35;   // 長い尾・掲げた尾の先まで
  F.xray.boundingSphere.radius *= 1.35;
  const eyes = node('glow');
  if(eyes){
    const m = new THREE.MeshBasicMaterial();
    if(spec.road === 'stone'){ m.vertexColors = true; markEyes(eyes); }
    glowOn(F, eyes, m);
    F.eyeColor = spec.road === 'stone' ? new THREE.Color(0xffffff) : new THREE.Color(M.eyes && M.eyes[0] ? M.eyes[0].material.color : 0xff4422);   // 突進の敵は赤、の約束は今までの目の色から
  }
  const skin = (n) => { const e = F.eyes, src = node(n), g = glowOn(F, src, dressMaterial(src, F.own)); F.eyes = e; return g; };
  if(spec.road === 'crawl'){
    F.lamp = skin('lamp').material; F.lamp.emissiveMap = F.lamp.map; F.lamp.needsUpdate = true;
    const from = M.fdGlowParts && M.fdGlowParts[0];
    F.lamp.emissive.copy(from ? from.material.emissive : new THREE.Color(0xd8b060)).lerp(new THREE.Color(0xffffff), 0.25);
  }
  if(spec.road === 'stone') F.slab = skin('shield').material;
  return F;
}

/* 石の守衛の光る所: 頭に付いた物(目)は赤、体と盾の文様は金。形は全個体で共有なので 1 度だけ塗る */
function markEyes(src){
  const g = src.geometry;
  if(g.attributes.color) return;
  const n = g.attributes.position.count, c = new Float32Array(n * 3), S = g.attributes.skinIndex, W = g.attributes.skinWeight, names = src.skeleton.bones.map(b => b.name.replace(/_\d+$/, ''));
  const red = new THREE.Color(0xff5a38), gold = new THREE.Color(0xffc866);
  for(let i = 0; i < n; i++){
    let best = 0, at = 0;
    for(const c of ['getX', 'getY', 'getZ', 'getW']){ const w = W[c](i); if(w > best){ best = w; at = S[c](i); } }
    (names[at] === 'head' ? red : gold).toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

/* 眠っている古き守り手の石像: 目覚めた後と同じ姿の、動かない 1 体。目と文様の灯りは付けない */
export function createGuardianStatue(entry, spec){
  const g = new THREE.Group();
  g.updateMatrixWorld(true);
  const B = makeFigure(entry, 'oldGuardian', g, spec), src = entry.nodes.get('oldGuardian_shield');
  B.xray.visible = false; B.far.visible = false; B.proxy.visible = false;
  B.fig.castShadow = true;
  const s = glowOn(B, src, dressMaterial(src, B.own)); s.castShadow = true;
  for(const r of B.rig.order) B.rig.set(r.name, r.name === 'head' ? 0.22 : 0);   // 頭を少し垂れて眠る
  B.rig.apply();
  g.userData.figure = B;
  return g;
}

/* 当たって体ごと傾く分を打ち消し、足を床に残す。傾きは腰・胸・首の骨へ渡す(F.hx / F.hz)。倒れる時は今までどおり体ごと */
const _e = new THREE.Euler(), _q2 = new THREE.Quaternion();
function brace(F, en, dt){
  const g = en.group.rotation, hit = en.flinch > 0 && !en.knockedDown && !en.dead && en.hp > 0;
  F.brace = hit ? 1 : toward(F.brace || 0, 0, 18, dt);
  const w = F.brace < 0.01 ? 0 : F.brace, z = g.z - (en.mob.baseRotZ || 0);
  F.hx = g.x * w; F.hz = z * w;
  if(!w){ F.root.quaternion.identity(); return; }
  _q.setFromEuler(_e.set(0, g.y, en.mob.baseRotZ || 0, g.order));
  _q2.setFromEuler(g).invert().multiply(_q);
  F.root.quaternion.identity().slerp(_q2, w);
}
export function updateRoadFigure(F, en, dt, floorY){
  if(!(dt > 0)) return;
  brace(F, en, dt);
  near(F, en, dt);
  updateFoeFigure(F, en, dt, floorY);
  if(F.turn) F.root.quaternion.multiply(_q.setFromAxisAngle(UP, F.turn));   // 尾の一払い・一回し: 体ごと回る
  light(F, en, dt);
}

/* 近くで出す手(core/road-foes.js)の進み。wind = 振りかぶり(0〜1)、hit = 当てた勢い(当たる瞬間に 1、硬直で抜ける)、move = 手の名前 */
const UP = new THREE.Vector3(0, 1, 0), WHIRL_SEC = 0.36;
function near(F, en, dt){
  const st = en.nearMoves ? en.servantState : null, down = en.knockedDown || en.dead || en.hp <= 0;
  if(st === 'windup' && en.servantAttack && !down) F.move = en.servantAttack;
  const w = st === 'windup' && !down ? 0.25 + 0.75 * meleeWindupProgress(en.meleeKind, en.servantAttack, en.servantT) : 0;
  F.wind = toward(F.wind || 0, w, st === 'strike' ? 34 : 13, dt);
  if(st === 'strike' && F.wasNear === 'windup') F.whirl = 0;
  F.hit = toward(F.hit || 0, st === 'strike' && !down ? 1 : 0, st === 'strike' ? 40 : 5.5, dt);
  F.wasNear = st;
  const round = F.move === 'coil' || F.move === 'tail';
  if(F.whirl != null){ F.whirl += dt; if(F.whirl >= WHIRL_SEC || down || !round) F.whirl = null; }
  F.turn = !round || down ? 0 : F.whirl != null ? -0.9 + (TAU + 0.9) * (1 - Math.pow(1 - F.whirl / WHIRL_SEC, 3)) : -0.9 * F.wind * (st === 'windup' ? 1 : 0);
}
const NO_MOVE = Object.freeze({ w: 0, h: 0 });
const as = (F, key) => F.move === key ? { w: F.wind || 0, h: F.hit || 0 } : NO_MOVE;

/* 目・灯り・盾の明るさ */
function light(F, en, dt){
  const down = en.knockedDown || en.dead || en.hp <= 0;
  F.lit = toward(F.lit == null ? 1 : F.lit, down ? 0.18 : 1 + 0.7 * Math.max(F.ch, F.wind || 0) + 0.6 * F.fire, 8, dt);
  if(F.eyes) F.eyes.material.color.copy(F.eyeColor).multiplyScalar(F.road === 'stone' ? F.lit * (0.62 + 0.75 * Math.max(F.ch, F.wind || 0)) : F.lit);   // 守衛は溜めで目と文様がはっきり明るくなる
  const flash = F.white > 0 && F.white < 0.2;
  if(F.lamp) F.lamp.emissiveIntensity = (flash ? 1.6 : 0) + (down ? 0.05 : 0.35 + 1.5 * F.fire * (0.85 + 0.15 * Math.sin(F.time * 22)) + 0.9 * F.spit);
  if(F.slab){
    const p = F.slab;
    if(flash){ p.emissive.setRGB(1, 1, 1); p.emissiveIntensity = 0.62; }
    else if(en.shieldMat){ p.emissive.copy(en.shieldMat.emissive); p.emissiveIntensity = en.shieldMat.emissiveIntensity * 0.55; }
  }
}

/* AI の状態 → 溜めの進み(0〜1)・突進・終わりの頭振り */
function mood(F, en, dt){
  const cs = en.chargeState, dur = en.chargeTelegraphDur || 0.65;
  const k = cs === 'telegraph' ? clamp(1 - (en.chargeT || 0) / dur, 0, 1) : 0;
  F.ch = toward(F.ch, cs === 'telegraph' ? 0.45 + 0.55 * k : 0, cs === 'dash' ? 22 : 11, dt);
  F.go = toward(F.go, cs === 'dash' ? 1 : 0, cs === 'dash' ? 26 : 6, dt);
  if(cs === 'cooldown' && F.was === 'dash') F.shake = 0.85;
  F.was = cs;
  F.shake = en.knockedDown ? 0 : Math.max(0, F.shake - dt);
  return cs;
}
/* 突進の後、頭を振って構え直す */
const headShake = (F) => F.shake > 0 ? Math.sin((0.85 - F.shake) * 26) * Math.sin(Math.PI * F.shake / 0.85) : 0;

/* 親の向きが決まった後の、骨の根元の位置(型の座標)。体を曲げても足を床に残すために使う */
function moved(F, r, out){
  if(!r.parent) return out.copy(r.pos).add(_v.set(F.at.x || 0, -(F.at.drop || 0), F.at.z || 0));
  const q = r.parent;
  moved(F, q, out);
  return out.add(_v.copy(r.pos).sub(q.pos).applyQuaternion(q.D));
}
/* 足の行き先を決め、脚を解く。届かない時は体を下げる */
function legs(F, dt, k, stride, ux, uz, phases, lift, roll){
  F.at.z = (F.at.z || 0) + F.hx * 0.16; F.at.x = (F.at.x || 0) - F.hz * 0.16;   // 打たれた分だけ体重が逃げる
  // その場で向きを変える時も踏み替える: 着いている足は床の同じ所に残り(体から見ると逆へ回る)、上げた足が追い付く
  const yaw = F.group.rotation.y, spin = Math.abs(yaw - F.yaw0) > 1.2 ? 0 : wrap(yaw - F.yaw0); F.yaw0 = yaw;
  let left = 0; for(let i = 0; i < F.legs.length; i++) left = Math.max(left, Math.abs(F.legs[i].tw || 0));   // 向き終わっても、ねじれた足が残っていれば踏み直す
  F.spin = toward(F.spin || 0, Math.abs(spin) > 0.25 * dt || left > 0.04 ? 1 : 0, 10, dt);
  F.phase = (F.phase + Math.max(Math.abs(spin) / 0.55, left > 0.04 ? dt * 1.5 : 0) * (1 - 0.8 * F.walk)) % 1;
  const half = stride / k, w = F.walk, on = Math.max(w, F.spin), H = F.hips || (F.hips = F.legs.map(() => new THREE.Vector3()));
  for(let i = 0; i < F.legs.length; i++){
    const L = F.legs[i], p = footAt(F.phase + phases[i]), mv = Math.abs(L.sz - L.tz) + Math.abs(L.sx - L.tx);   // 構えの踏み替え。動く間だけ足を上げる
    L.sx = toward(L.sx, L.tx, 13, dt); L.sz = toward(L.sz, L.tz, 13, dt);
    L.fx = p.f * half * ux * w + L.sx; L.fz = p.f * half * uz * w + L.sz;
    L.up = p.up * lift * on + Math.min(0.09, mv * 0.45) + (L.air || 0);   // air = 手で上げている足
    L.roll = p.up * on;
    L.tw = p.up > 0 && on > 0.1 ? (L.tw || 0) * Math.exp(-16 * dt) : clamp((L.tw || 0) - spin, -0.32, 0.32);
    const X = L.foot.x + L.fx, Z = L.foot.z + L.fz, c = Math.cos(L.tw), n = Math.sin(L.tw);
    L.fx = X * c + Z * n - L.foot.x; L.fz = Z * c - X * n - L.foot.z;
  }
  const len = (L) => (Math.hypot(L.a[0], L.a[1]) + Math.hypot(L.b[0], L.b[1])) * 0.995;
  for(let n = 0; n < 2; n++){   // 腰・肩の位置は体の傾きと沈みで動くので、2 回で合わせる
    let more = 0;
    F.legs.forEach((L, i) => {
      const h = moved(F, F.rig.at(L.hip), H[i]), z = L.foot.z + L.fz - h.z, x = L.foot.x + L.fx - h.x, rx = L.foot.x - L.h.x;
      const y = Math.sqrt(Math.max(0.01, len(L) ** 2 - z * z + rx * rx - x * x));
      if(L.roll < 0.05 && !(L.air > 0.02)) more = Math.max(more, h.y - (L.foot.y + L.up) - y);
    });
    F.at.drop = Math.min((F.at.drop || 0) + more, 0.34);
  }
  F.legs.forEach((L, i) => {
    const h = moved(F, F.rig.at(L.hip), H[i]);
    const y = L.foot.y + L.up - h.y, z = L.foot.z + L.fz - h.z, x = L.foot.x + L.fx - h.x, rx = L.foot.x - L.h.x;   // rx = 脚が静止の時から横へ開いている分
    const d = Math.sqrt(Math.max(0.01, y * y + x * x - rx * rx));
    const side = Math.atan2(x, -y) - Math.atan2(rx, d), [a, b] = solveLeg(L.a, L.b, [-d, z], L.bend);
    F.rig.world(L.hip, a, 0, side, 'ZXY'); F.rig.world(L.knee, b, 0, side, 'ZXY');
    F.rig.world(L.ankle, L.roll * roll + (L.curl || 0), 0, 0);
  });
  const r = F.rig.at('root');
  _v.set(F.at.x || 0, -F.at.drop, F.at.z || 0).applyQuaternion(_q.copy(F.rig.base).invert());
  r.b.position.copy(r.lp).add(_v);
}
/* 前の右脚が地面を掻く: 前へ出して、床を引き、また上げる。返り値 = その脚の前後 */
function paw(F, en, L, amount){
  const t = ((en.chargeTelegraphDur || 0.65) - (en.chargeT || 0)) * 3.2 % 1;
  const back = t < 0.6;
  L.tz += amount * (back ? 0.20 - 0.42 * (t / 0.6) : -0.22 + 0.42 * ((t - 0.6) / 0.4));
  return back ? 0 : amount * 0.10;
}

function poseBeast(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, h = HABIT[F.kind], cs = mood(F, en, dt), n = M.neck.rotation, kn = smooth(F.kneel);
  F.gallop = toward(F.gallop || 0, clamp((v / k - 3.2) / 4, 0, 1) * F.walk, 7, dt);
  const G = F.gallop, a = F.phase * TAU, breath = Math.sin(T * 1.7);
  const bound = Math.sin(a + 0.6) * G * 0.13 * h.bound;
  // 歩きは対角、走りは前後の組へ寄せる
  const p = [0, 0.5 - 0.37 * G, 0.5 + 0.06 * G, 0.62 * G];
  const bite = as(F, 'bite'), rake = as(F, 'rake'), rip = as(F, 'rip'), gore = as(F, 'gore'), stomp = as(F, 'stomp');
  F.legs.forEach((L, i) => { const front = i < 2; L.tz = front ? 0.10 * F.ch - 0.30 * kn : -0.07 * F.ch; L.tx = L.side * 0.035 * F.ch; L.curl = front ? 0.9 * kn : 0;
    L.air = front ? 0.62 * stomp.w + (i === 1 ? 0.46 * rake.w : 0) : 0;
    if(i === 1) L.tz += 0.34 * rake.h - 0.12 * rake.w; });
  const lift = h.paw && cs === 'telegraph' ? paw(F, en, F.legs[1], F.ch) : 0;
  F.lift = toward(F.lift, lift, 18, dt);
  F.at.drop = h.low * F.ch * 1.6 + 0.10 * F.go + 0.30 * kn + (h.stomp || 0) * F.walk * (0.5 + 0.5 * Math.cos(a * 2)) + 0.006 * breath - 0.05 * G * Math.max(0, Math.sin(a * 1 + 2.2));
  F.at.drop += 0.10 * bite.w + 0.14 * gore.w + 0.15 * stomp.h - 0.10 * stomp.w;
  F.at.x = 0; F.at.z = -0.10 * F.ch + 0.05 * F.go   // 溜めは体を引く
    - 0.16 * (bite.w + gore.w) + 0.30 * (bite.h + gore.h) - 0.10 * stomp.w;
  const pitch = 0.10 * F.ch + bound + 0.30 * kn - 0.05 * F.go - 0.42 * stomp.w + 0.16 * stomp.h + 0.10 * gore.w - 0.14 * gore.h;
  const twist = -0.30 * rake.w + 0.46 * rake.h - 0.16 * rip.w + 0.22 * rip.h;   // 薙ぎは体をひねってから戻す
  rig.world('root', pitch * 0.55 - bound * 1.4 + 0.25 * F.hx, Math.sin(a) * 0.05 * F.walk * (1 - G), Math.sin(a) * 0.035 * F.walk * (1 - G) + 0.3 * F.hz);
  rig.world('waist', pitch * 1.1 + 0.6 * F.hx, twist - Math.sin(a) * 0.05 * F.walk * (1 - G), -Math.sin(a) * 0.03 * F.walk * (1 - G) + 0.7 * F.hz);
  const shake = headShake(F);
  const nod = (n.x - (M.baseNeckX || 0)) * 0.8 + 0.05 * Math.sin(a * 2 + 0.5) * F.walk * (1 - G) - pitch * 0.45;
  rig.world('head', nod + h.head * (F.ch + 0.75 * F.go) + 0.02 * breath + 0.42 * kn - 0.40 * bite.w + 0.34 * bite.h + 0.55 * gore.w - 0.62 * gore.h + 0.24 * stomp.h,
    n.y * 0.8 + shake * 0.32 + twist - 0.62 * rip.w + 0.80 * rip.h, shake * 0.30 + Math.sin(T * 0.6) * 0.03 + 0.30 * rip.w - 0.36 * rip.h);
  const bared = Math.max(bite.w, 0.5 * (rake.w + rip.w + stomp.w));   // 噛む前に口を開き、当たる瞬間に閉じる
  F.jaw = toward(F.jaw, bared > 0.05 ? Math.max(0.12, h.jaw) * 1.5 * bared : bite.h > 0.4 ? 0 : cs === 'telegraph' ? h.jaw : cs === 'dash' ? h.jaw * 1.2 : (0.03 + 0.03 * Math.sin(T * 2.4)) * Math.min(1, h.jaw * 4) + (F.shake > 0 ? h.jaw * 0.4 : 0), bite.h > 0.4 ? 34 : 10, dt);
  rig.set('jaw', F.jaw, 0, 0);
  const wag = Math.sin(T * (F.walk > 0.5 ? 5 : 1.6));
  rig.world('tail', -0.30 * F.ch - 0.35 * G + 0.05 * wag, wag * (0.24 - 0.14 * F.ch), 0);
  rig.set('tail2', -0.10 * G + 0.06 * Math.sin(T * 1.9), Math.sin(T * (F.walk > 0.5 ? 5 : 1.6) - 0.9) * 0.30, 0);
  legs(F, dt, k, stride, ux, uz, p, 0.13 + 0.09 * G, 0.75);
  if(F.lift > 0.004) raise(F, F.legs[1], F.lift);
}
/* 解き終えた脚を少し持ち上げる(掻く脚の戻り) */
function raise(F, L, up){
  const h = moved(F, F.rig.at(L.hip), _r);
  const y = L.foot.y + L.up + up - h.y, z = L.foot.z + L.fz - h.z, [a, b] = solveLeg(L.a, L.b, [y, z], L.bend);
  F.rig.world(L.hip, a); F.rig.world(L.knee, b); F.rig.world(L.ankle, 0.5);
}
const _r = new THREE.Vector3();

function poseCrawl(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, n = M.neck.rotation, a = F.phase * TAU;
  mood(F, en, dt);
  const was = F.fire;
  F.fire = toward(F.fire, en.fireCharging ? 1 : 0, en.fireCharging ? 5 : 16, dt);
  if(F.charging && !en.fireCharging && was > 0.5) F.spit = 1;   // 撃った瞬間: 頭を突き出して口を開く
  F.charging = !!en.fireCharging;
  F.spit = Math.max(0, F.spit - dt * 2.6);
  const f = smooth(F.fire), s = smooth(F.spit), sway = Math.sin(a) * F.walk, idle = Math.sin(T * 1.1);
  F.legs.forEach((L, i) => { L.tz = i < 2 ? 0.05 * f : -0.04 * f; L.tx = L.side * 0.03 * f; });
  F.at.drop = 0.03 * f + 0.02 * s + 0.008 * Math.sin(T * 1.9); F.at.z = -0.10 * f + 0.10 * s; F.at.x = 0;
  rig.world('root', -0.05 * f + 0.2 * F.hx, sway * 0.17, sway * 0.04 + 0.25 * F.hz);
  rig.world('waist', -0.20 * f + 0.08 * s + 0.5 * F.hx, -sway * 0.15, -sway * 0.04 + 0.6 * F.hz);
  rig.world('head', (n.x - (M.baseNeckX || 0)) * 0.8 + 0.06 * f + 0.10 * s + 0.03 * idle, n.y * 0.8 - sway * 0.10, 0);
  F.jaw = toward(F.jaw, s > 0.05 ? 0.62 : 0.05 + 0.10 * f + 0.03 * Math.max(0, idle), s > 0.05 ? 30 : 9, dt);
  rig.set('jaw', F.jaw, 0, 0);
  const swell = 1 + 0.55 * f + 0.04 * Math.sin(T * 3.1);
  const th = rig.at('throat'); if(th){ rig.set('throat'); th.b.scale.setScalar(swell); }
  const fr = rig.at('frill');
  if(fr){ F.open = toward(F.open == null ? 0 : F.open, en.fireCharging || s > 0.1 ? 1 : 0, 9, dt); fr.b.scale.setScalar(0.62 + 0.42 * F.open + 0.02 * F.open * Math.sin(T * 40)); rig.set('frill', -0.30 * (1 - F.open), 0, 0); }
  // 尾: 体のうねりの続き。溜めで灯りを頭の上へ寄せ、撃つと前へ振る
  const w = (i) => Math.sin(a - 0.7 * i) * 0.13 * F.walk + Math.sin(T * 1.3 - 0.6 * i) * 0.06;
  rig.world('tail', 0.02 * idle, w(1), 0);
  rig.set('tail2', 0.08 * f + 0.10 * s, w(2), 0); rig.set('tail3', 0.14 * f + 0.16 * s, w(3), 0); rig.set('tail4', 0.14 * f + 0.22 * s + 0.04 * idle, w(4), 0);
  legs(F, dt, k, stride * 0.8, ux, uz, [0, 0.5, 0.5, 0], 0.09, 0.4);
}

function poseStone(F, en, M, dt, v, k, stride, ux, uz){
  const rig = F.rig, T = F.time, cs = mood(F, en, dt), n = M.neck.rotation, a = F.phase * TAU;
  const slam = en.guardBreak ? 1.5 : 1;   // ガードを崩しに来る時は、前を高く起こして溜める
  F.up = toward(F.up || 0, cs === 'telegraph' ? F.ch * slam : 0, cs === 'dash' ? 24 : 8, dt);
  // 重い踏み: 足が着くたびに体が沈み、継ぎ目が順にずれる
  const beat = (o) => { const t = ((F.phase * 2 + o) % 1 + 1) % 1; return Math.exp(-7 * t) * F.walk; };
  const bash = as(F, 'bash'), sweep = as(F, 'sweep'), stomp = as(F, 'stomp');
  F.legs.forEach((L, i) => { L.tz = i < 2 ? -0.10 * F.go : -0.02 * F.up; L.tx = 0; L.air = i < 2 ? 0.55 * stomp.w : 0; });
  F.lift = toward(F.lift, cs === 'telegraph' ? paw(F, en, F.legs[1], F.ch * 0.7) : 0, 14, dt);
  F.at.drop = 0.03 * beat(0) + 0.05 * F.go + 0.13 * stomp.h - 0.08 * stomp.w; F.at.z = -0.04 * F.up + 0.05 * F.go - 0.30 * bash.w + 0.52 * bash.h; F.at.x = Math.sin(a) * 0.025 * F.walk;
  const roll = Math.sin(a) * 0.045 * F.walk, g = (o) => 0.028 * beat(o) * (Math.sin(a) > 0 ? 1 : -1);
  const rear = -0.36 * stomp.w + 0.12 * stomp.h, tw = -0.42 * sweep.w + 0.58 * sweep.h, push = -0.20 * bash.w + 0.30 * bash.h;
  rig.world('root', -0.02 * F.up + 0.03 * F.go + rear * 0.6, tw * 0.2, roll * 0.6);
  rig.world('rump', 0.03 * F.up + rear * 0.6, g(0.10) + tw * 0.2, roll + g(0.0));
  rig.world('waist', -0.09 * F.up + 0.04 * F.go + 0.25 * F.hx + rear + push * 0.6, g(0.30) + tw * 0.6, roll * 0.3 + 0.25 * F.hz);
  rig.world('chest', -0.13 * F.up + 0.05 * F.go + 0.45 * F.hx + rear * 1.1 + push, g(0.45) + tw, -roll * 0.4 + 0.45 * F.hz);
  const shake = headShake(F);
  rig.world('head', (n.x - (M.baseNeckX || 0)) * 0.8 + 0.22 * F.up + 0.18 * F.go + 0.02 * Math.sin(T * 0.9) + push + 0.25 * stomp.h, n.y * 0.7 + shake * 0.12 + tw * 1.4, shake * 0.10 - 0.25 * (sweep.h - sweep.w));
  F.jaw = toward(F.jaw, cs === 'telegraph' || F.wind > 0.2 ? 0.26 : cs === 'dash' ? 0.32 : 0.02, 8, dt);
  rig.set('jaw', F.jaw, 0, 0);
  rig.set('tail', 0, Math.sin(T * 0.7) * 0.05, 0); rig.set('tail2', 0, Math.sin(T * 0.7 - 0.8) * 0.07, 0);
  // 盾: 崩れると垂れる軸は今までの盾のまま。突進は前へ押し出す
  const S = M.guardVisual;
  rig.set('shield', S ? -S.rotation.x * 0.55 - 0.10 * F.up : 0, 0, 0);
  legs(F, dt, k, stride * 0.9, ux, uz, [0, 0.5, 0.5, 0], 0.11, 0.25);
  if(F.lift > 0.004) raise(F, F.legs[1], F.lift);
}

const TAIL = ['tail', 'tail2', 'tail3', 'tail4'];
function poseEel(F, en, M, dt, v, k){
  const rig = F.rig, T = F.time, cs = mood(F, en, dt), n = M.neck.rotation, yaw = en.group.rotation.y;
  F.slide = (F.slide || 0) + (v / k * 1.35 + 0.9) * dt;   // 進んだ分だけうねりが後ろへ流れる
  const s = F.slide, w = F.walk, amp = 0.10 + 0.24 * w - 0.05 * F.ch;
  const bite = as(F, 'bite'), sweep = as(F, 'sweep'), coil = as(F, 'coil'), tw = -0.55 * sweep.w + 0.75 * sweep.h;
  F.up = toward(F.up || 0, Math.max(F.ch, bite.w, 0.6 * sweep.w), 10, dt);
  // 尾は体の向きが変わっても、少し前の向きに残って後から付いてくる
  const turn = clamp(wrap(yaw - F.yaw0), -0.6, 0.6); F.yaw0 = yaw;
  for(let i = 0; i < 4; i++) F.lags[i] = clamp(toward(F.lags[i] + turn, 0, [7, 4.5, 3.2, 2.4][i], dt), -1.1 - i * 0.2, 1.1 + i * 0.2);
  const strong = F.kind === 'waterMob' ? 1 : 0.8, breath = Math.sin(T * 1.3) * strong;
  F.at.drop = 0; F.at.x = Math.sin(s) * 0.05 * (0.4 + w);
  rig.world('root', 0, Math.sin(s + 0.3) * amp * 0.35, 0);
  TAIL.forEach((b, i) => rig.world(b, 0, -F.lags[i] + Math.sin(s - 0.85 * (i + 1)) * amp * (1.1 + 0.35 * i), 0));
  // 鎌首: 溜めで後ろへ引いて高く、突進で前へ低く伸びる
  const lean = -0.34 * F.up + 0.52 * F.go + 0.60 * bite.h + 0.30 * sweep.h + 0.40 * coil.w + 0.30 * coil.h, shake = headShake(F);
  rig.world('waist', lean * 0.55 + 0.02 * breath + 0.4 * F.hx, -Math.sin(s + 0.6) * amp * 0.30 + n.y * 0.15 + tw * 0.6, Math.sin(s + 0.6) * 0.06 + 0.4 * F.hz);
  rig.world('neck', lean + 0.04 * breath + 0.9 * F.hx, -Math.sin(s + 1.2) * amp * 0.45 + n.y * 0.40 + tw, Math.sin(s + 1.2) * 0.05 + 0.9 * F.hz);
  rig.world('head', (n.x - (M.baseNeckX || 0)) * 0.7 + 0.30 * F.up + 0.06 * F.go - 0.03 * breath, n.y * 0.85 + shake * 0.30 + tw * 1.2, shake * 0.22 - Math.sin(s + 1.2) * 0.04);
  F.jaw = toward(F.jaw, bite.h > 0.4 ? 0.02 : cs === 'telegraph' || bite.w > 0.1 ? 0.52 : cs === 'dash' ? 0.66 : 0.06 + 0.06 * Math.max(0, Math.sin(T * 0.9)), 10, dt);
  rig.set('jaw', F.jaw, 0, 0);
  const flap = Math.sin(T * 2.4) * 0.12 + Math.sin(s) * 0.15 * w, flare = 0.45 * F.up - 0.35 * F.go;
  rig.set('finL', 0, 0, flap + flare); rig.set('finR', 0, 0, -flap - flare);
  const r = rig.at('root');
  _v.set(F.at.x, 0, 0).applyQuaternion(_q.copy(rig.base).invert());
  r.b.position.copy(r.lp).add(_v);
}
