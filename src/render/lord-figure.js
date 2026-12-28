/* 館の主と、その影の作り直した姿(ENEMY-REBUILD-001)。骨組み・材質・足の接地は foe-figure.js の物を使い、動きだけをここで決める。
   AI(updateMansionLordAI)と今までの姿勢(updateBossAnim)が動かす軸・位置を読むだけで、時間・当たり・間合いには触れない。
   主は P.lord(分離中は世界に留まる)、影は P.shade(分離中は敵そのもの)の中に建てる */
import * as THREE from 'three';
import { makeFigure, pieceOn, dressMaterial, solveLegs, placeLeg, sink, toward, clamp, readTint, turnPiece, castFoeFigure } from './foe-figure.js';
import { DUTY, foeStride } from '../core/foe-figures.js';
import { lordAttackPlan, LORD_SPLIT_SEC, LORD_MERGE_SEC } from '../core/mansion-enemies.js';
import { LORD_VEIL } from '../core/lord-rhythm.js';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);
const LORD_GLOW = 0.42, SHADE_GLOW = 1.5;
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function createLordFigure(entry, def, en){
  const P = en.parts, group = en.group;
  const keep = new Set([P.caneGem, en.body]);
  P.shadeDisc.traverse(o => keep.add(o));
  const gone = [];
  group.traverse(o => { if(o.isMesh && !keep.has(o)) gone.push(o); });
  const L = makeFigure(entry, 'lord', P.lord, def.foes.lord), S = makeFigure(entry, 'shade', P.shade, def.foes.shade);
  gone.forEach(o => { if(o.parent) o.parent.remove(o); });   // 組み立てが済んでから外す(失敗したら今までの姿のまま)
  en.body.material.visible = false;   // 被弾の色・溜めの光の書き先なので、絵だけ消して残す
  en.body.castShadow = false;
  L.far.parent.remove(L.far); S.far.parent.remove(S.far);
  S.xray.parent.remove(S.xray);   // 壁越しの影は今までどおり主の側だけ
  // 影: 主の後ろに透けて立つ。先に奥行きだけを書き、重なった面が濃く見えないようにする
  const sm = S.fig.material;
  sm.transparent = true; sm.depthWrite = false; sm.opacity = 0.9;
  const pre = new THREE.SkinnedMesh(S.fig.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: sm.side, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  pre.bind(S.fig.skeleton, S.fig.bindMatrix);
  pre.position.copy(S.fig.position); pre.quaternion.copy(S.fig.quaternion); pre.scale.copy(S.fig.scale);
  pre.boundingSphere = S.fig.boundingSphere; pre.userData.noOutline = true; pre.renderOrder = -0.02; S.fig.renderOrder = -0.01;   // 剣の軌跡など、手前の透ける物より先に描く
  S.fig.parent.add(pre);
  /* 影を見分ける(段階 2): 同じ骨の写しを、プレイヤーのまわりに回した所へ描く。骨は世界の座標で動くので、
     写しの行列は「世界をどう回すか」だけになる。姿勢・材質は本物と同じ物 */
  const fakes = [0, 1].map(() => [pre, S.fig].map(src => {
    const m = new THREE.SkinnedMesh(src.geometry, src.material);
    m.bindMode = 'detached';
    m.bind(S.fig.skeleton, S.fig.bindMatrix); m.bindMatrixInverse.identity();
    m.updateMatrixWorld = () => {}; m.updateWorldMatrix = () => {}; m.matrixAutoUpdate = false;
    m.frustumCulled = false; m.visible = false; m.userData.noOutline = true; m.renderOrder = src.renderOrder;
    S.fig.parent.add(m);
    return m;
  }));

  // 主の間は暗いので、自分の模様の色でうっすら光らせて顔と仕立てを読ませる(今までの姿も外套がわずかに光っていた。光源は足さない)
  L.fig.material.emissiveMap = L.fig.material.map; sm.emissiveMap = sm.map;
  sm.emissive.setHex(0xa988ff); sm.emissiveIntensity = SHADE_GLOW;
  sm.userData.csUniforms.csSheen.value.set(0.58, 0.40, 1.0); sm.userData.csUniforms.csSheenPow.value = 2.2;   // 影は縁だけ紫に光らせ、暗い床の上でも腕と頭の向きを読ませる
  const src = entry.nodes.get('lord_cane'), own = L.own;
  const cane = pieceOn(L.rig, 'handR', src, dressMaterial(src, own));
  P.caneGem.position.set(0, 0.166, 0); P.caneGem.castShadow = false;
  const gem = new THREE.Group(); gem.scale.setScalar(0.40 / def.foes.lord.k);   // 石の大きさは予兆の光として AI の側が毎フレーム書く
  gem.position.set(0, 0.166, 0); P.caneGem.position.set(0, 0, 0); gem.add(P.caneGem); cane.g.add(gem);
  return { lordly: true, L, S, cane, fakes, own: own.concat(S.own), x: null, z: 0, phase: Math.random(), walk: 0, vx: 0, vz: 0, time: 0, white: 0,
    crouch: 0, lag: 0, pitch: 0, tw: 0, aR: 0.1, bR: 0.4, oR: 0.3, aL: 0.05, bL: 0.3, oL: -0.1, tip: 0, head: 0,
    s: { x: null, z: 0, yaw: 0, back: 0.55, lean: 0, tw: 0, bend: 0.35, side: 0, sway: 0, op: 0.6, glow: 0, raise: 0, arm: 0, out: 0, pull: 0 } };
}

export function castLordFigure(F){ castFoeFigure(F.L); castFoeFigure(F.S); }
export function disposeLordFigure(F){ for(const f of [F.L, F.S]){ f.fig.skeleton.dispose(); f.far.skeleton.dispose(); } }

/* 型の座標(P.lord / P.shade の向き)での速さ。離れた・戻った瞬間の飛びは数えない */
function motion(o, x, z, yaw, dt, rate){
  if(o.x === null){ o.x = x; o.z = z; o.vx = o.vz = 0; }
  const dx = x - o.x, dz = z - o.z, step = Math.hypot(dx, dz), far = step > 1.2;
  o.x = x; o.z = z;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  o.vx = toward(o.vx, far ? 0 : (dx * c - dz * s) / dt, rate, dt);
  o.vz = toward(o.vz, far ? 0 : (dx * s + dz * c) / dt, rate, dt);
  return far ? 0 : step;
}

export function updateLordFigure(F, en, dt, floorY){
  if(!(dt > 0)) return;   // 同じ時刻のコマが続くと速さが 0/0 になる
  const P = en.parts, st = en.lordState, plan = en.lordAttack ? lordAttackPlan(en.lordAttack) : null;
  F.time += dt;
  let k = 0;
  if(plan && st === 'windup') k = 1 - clamp(en.lordT / plan.telegraph, 0, 1);
  else if(plan && st === 'strike') k = 1 - clamp(en.lordT / plan.active, 0, 1);
  poseLord(F, en, P, st, plan ? plan.key : null, k, dt, floorY);
  poseShade(F, en, P, st, plan, k, dt);
  placeFakes(F, en);
  F.L.rig.apply(); F.S.rig.apply();
  P.shadeDisc.visible = Math.abs(en.group.rotation.x) < 0.35;   // 倒れる間、床の円が体と一緒に立ち上がって見えないように
  const m = F.L.fig.material;
  readTint(F, en, m, dt);
  if(m.emissiveIntensity === 0){ m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = LORD_GLOW; }
  else if(F.white > 0) m.emissiveIntensity = 3.2;   // 模様を通して光るので、その分だけ強く
  else m.emissiveIntensity += LORD_GLOW;
}

function placeFakes(F, en){
  const V = en.lordVeil;
  F.fakes.forEach((pair, i) => {
    const f = V && V.up ? V.fakes[i] : null, on = !!f && !f.gone;
    for(const m of pair){
      m.visible = on;
      if(!on) continue;
      const c = Math.cos(f.turn), s = Math.sin(f.turn);   // 中心(V)のまわりに回す。core/lord-rhythm.js lordFakeAt と同じ向き
      m.matrixWorld.set(c, 0, s, V.x - V.x * c - V.z * s, 0, 1, 0, 0, -s, 0, c, V.z + V.x * s - V.z * c, 0, 0, 0, 1);
    }
  });
}

/* ---- 主: 杖を突いて立つ。振りは体ごと、影を使う時は影の側の手で命じる ---- */
function poseLord(F, en, P, st, key, k, dt, floorY){
  const G = F.L, rig = G.rig, T = F.time, g = en.group;
  // 今までの姿勢は全身を足元から傾ける。足を床に残すため、その傾きは戻して腰から曲げる
  G.root.quaternion.copy(_q.copy(P.lord.quaternion).invert()).multiply(_q2.setFromAxisAngle(_y, P.lord.rotation.y));
  const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), lp = P.lord.position;
  const step = motion(F, g.position.x + lp.x * c + lp.z * s, g.position.z - lp.x * s + lp.z * c, g.rotation.y + P.lord.rotation.y, dt, 12);
  const off = floorY - g.position.y;
  G.root.position.y = Math.abs(off) < 0.4 && Math.abs(g.rotation.x) < 0.5 ? off : 0;
  const v = Math.hypot(F.vx, F.vz), scale = G.spec.k;
  F.walk = toward(F.walk, v > 0.12 ? 1 : 0, v > 0.12 ? 10 : 7, dt);
  const stride = foeStride(v, (G.legs[0].h.y - G.legs[0].foot.y) * scale, false);
  F.phase = (F.phase + step / stride) % 1;
  const ux = v > 0.05 ? F.vx / v : 0, uz = v > 0.05 ? F.vz / v : 1, still = 1 - F.walk;
  const wind = st === 'windup', hit = st === 'strike', rec = st === 'recover', br = Math.sin(T * 1.35);

  // 目標の姿勢。a = 肩の前後(-で前)、o = 肩の外、b = 肘、tip = 杖の向き(0 = 真下、-π/2 = 前、-π より先 = 背中の側)
  let aR = -0.42 + 0.015 * br, oR = 0.30, bR = 0.62, tip = 0, aL = 0.10 + 0.02 * br, oL = -0.10, bL = 0.34, tw = 0, lean = 0.02 + 0.012 * br;
  let near = 0.05, away = -0.04, cr = 0.012, rate = 8, nod = 0;
  if(key === 'cane' && wind){
    const q = smooth(k * 1.15);
    aR = mix(aR, -2.55, q); oR = mix(oR, 0.34, q); bR = mix(bR, 0.95, q); tip = -3.75 * q; tw = 0.62 * q; lean = -0.10 * q;
    aL = -0.55 * q; bL = 0.34 + 0.5 * q; near = -0.30 * q; away = 0.18 * q; cr = 0.05 * q; rate = 16;
  } else if(key === 'cane' && hit){
    const q = smooth(k * 1.5);
    aR = mix(-2.55, -0.62, q); oR = mix(0.34, 0.02, q); bR = mix(0.95, 0.10, q); tip = mix(-3.75, -1.02, smooth(k * 1.35)); tw = mix(0.62, -0.62, q); lean = mix(-0.10, 0.34, q);
    aL = mix(-0.55, 0.62, q); bL = 0.5; near = 0.42; away = -0.30; cr = 0.13; rate = 34;
  } else if(rec && en.lordSpent && !(en.lordEchoT > 0)){   // 段階 3 の連撃を撃ち終えた: 杖へ体を預け、頭を垂れる
    aR = -0.80; oR = 0.05; bR = 0.95; tip = -0.10; tw = 0.05; lean = 0.42 + 0.05 * Math.sin(T * 5); nod = 0.30; aL = 0.35; oL = -0.05; bL = 0.15; near = 0.20; away = -0.20; cr = 0.12; rate = 6;
  } else if(key === 'cane' && rec){
    aR = -0.60; oR = 0.04; bR = 0.22; tip = -0.95; tw = -0.42; lean = 0.24; aL = 0.40; near = 0.30; away = -0.22; cr = 0.09; rate = 5;
  } else if((key === 'lash' || key === 'sweep') && wind){   // 影の側の手を外へ引いて溜め、
    const q = smooth(k * 1.2);
    aL = -0.75 * q; oL = mix(oL, -1.30, q); bL = mix(0.34, 0.75, q); tw = -0.55 * q; lean = -0.05 * q; near = 0.05; away = -0.04; cr = 0.03 * q; rate = 14;
  } else if((key === 'lash' || key === 'sweep') && hit){    // 体の前を払う
    const q = smooth(k * 1.4);
    aL = mix(-0.75, -1.45, q); oL = mix(-1.30, 0.72, q); bL = mix(0.75, 0.05, q); tw = mix(-0.55, 0.60, q); lean = mix(-0.05, 0.18, q); near = -0.12; away = 0.22; cr = 0.07; rate = 34;
  } else if((key === 'lash' || key === 'sweep') && rec){
    aL = -1.05; oL = 0.50; bL = 0.30; tw = 0.40; lean = 0.12; cr = 0.05; away = 0.16; rate = 5;
  } else if(key === 'bolt' && wind){
    const q = smooth(k * 1.3);
    aL = -2.05 * q; oL = mix(oL, -0.35, q); bL = mix(0.34, 1.25, q); tw = -0.28 * q; lean = -0.07 * q; nod = -0.05 * q; rate = 14;
  } else if(key === 'bolt' && (hit || rec)){
    aL = -1.48; oL = 0.06; bL = 0.05; tw = 0.24; lean = 0.10; away = 0.12; cr = 0.03; rate = hit ? 36 : 12;
  } else if(st === 'split' || st === 'merge'){              // 離れていく(戻ってくる)影へ手を伸ばす。立っているのがやっと
    const kk = 1 - clamp(en.lordT / (st === 'split' ? LORD_SPLIT_SEC : LORD_MERGE_SEC), 0, 1), q = Math.sin(Math.PI * kk);
    aL = -0.35 * q; oL = mix(oL, -1.35, q); bL = 0.20; tw = -0.75 * q; lean = 0.10 * q; nod = 0.12 * q; cr = 0.10 * q; F.head = toward(F.head, -0.55 * q, 6, dt);
    aR = mix(aR, -0.62, q);
  } else if(en.lordVeil && en.lordVeil.up){                 // 影が 3 つの間: 本物の影をまっすぐ指す
    aR = -0.55; bR = 0.70; aL = -1.55; oL = 0.02; bL = 0.02; lean = 0.10; tw = 0.18; cr = 0.03; rate = 12;
  } else if(P.lord.position.lengthSq() > 0.05){             // 影が離れている間: 杖へ体を預け、片手で胸を押さえる
    aR = -0.55; bR = 0.70; aL = -0.78; oL = 0.42; bL = 1.75; lean = 0.17 + 0.02 * br; nod = 0.18; tw = 0.10; cr = 0.055; near = 0.08; away = -0.06; rate = 4;
  }
  if(st !== 'split' && st !== 'merge') F.head = toward(F.head, 0.10 * Math.sin(T * 0.43) * still, 3, dt);
  const run = clamp(v / (scale * 3.4), 0, 1) * F.walk, busy = wind || hit || rec;
  const [B, A] = G.legs;   // [左(影の側), 右]
  A.tz = near * (0.35 + 0.65 * still); B.tz = away * (0.35 + 0.65 * still);
  A.tx = A.side * (busy ? 0.05 : 0.01); B.tx = B.side * (busy ? 0.05 : 0.01);
  F.crouch = toward(F.crouch, cr, hit ? 18 : 8, dt);
  const M = Object.assign(G, { phase: F.phase, walk: F.walk });
  const drop = solveLegs(M, dt, scale, stride, ux, uz, F.crouch, [0, 0.5], 0.13 + Math.min(0.08, v * 0.02));
  const sw = Math.sin((F.phase + (0.5 - DUTY / 2)) * Math.PI * 2) * F.walk;
  F.tw = toward(F.tw, tw, rate, dt); F.pitch = toward(F.pitch, lean + run * 0.07 * uz, rate, dt);
  rig.world('root', 0, F.tw * 0.28 - sw * 0.09, 0);
  rig.world('waist', F.pitch, F.tw + sw * 0.08, 0);
  rig.world('spine', F.pitch * 0.9, F.tw, 0);
  rig.world('head', 0.02 + nod + F.pitch * 0.30, F.tw * 0.30 + F.head, 0.012 * Math.sin(T * 0.6));   // 顔は相手を見たまま
  rig.set('eyes');
  // 歩く間、杖は 1 周期に 1 回、左足と一緒に前へ出て床を突く(反対の足と釣り合う)
  const beat = busy ? 0 : sw;
  F.aR = toward(F.aR, aR - beat * 0.16, rate + 4, dt); F.oR = toward(F.oR, oR, rate, dt); F.bR = toward(F.bR, bR + Math.max(0, beat) * 0.34, rate + 4, dt);
  F.aL = toward(F.aL, aL + (busy ? 0 : sw * (0.26 + run * 0.2)), rate + 4, dt); F.oL = toward(F.oL, oL, rate, dt); F.bL = toward(F.bL, bL, rate, dt);
  rig.world('shoulderR', F.aR + F.pitch * 0.4, F.tw * 0.9, F.oR, 'YXZ'); rig.set('elbowR', -F.bR, 0, 0); rig.set('handR', 0, 0, 0);
  rig.world('shoulderL', F.aL + F.pitch * 0.4, F.tw * 0.9, F.oL, 'YXZ'); rig.set('elbowL', -F.bL, 0, 0); rig.set('handL', -F.bL * 0.1, 0, 0);
  F.tip = toward(F.tip, tip - beat * 0.20, rate + 10, dt);
  turnPiece(rig, F.cane, F.tip, F.tw * clamp(-F.tip, 0, 1), 0.05);
  F.lag = toward(F.lag, clamp(F.vz * 0.05, -0.12, 0.26), 4, dt);
  for(const l of G.legs){
    placeLeg(M, l, drop, 1);
    const sfx = l.hip.slice(-1), flow = F.lag + 0.022 * Math.sin(T * 1.3 + l.side) + F.tw * 0.05 * l.side + sw * 0.035 * l.side;
    rig.world('clothF' + sfx, Math.min(flow * 0.5, 0.02), 0, 0);   // 裾の下に足は無い。床を滑る裾が遅れてなびくだけ
    rig.world('clothB' + sfx, Math.max(flow, -0.02), 0, 0);
  }
  sink(G, drop);
}

/* ---- 影: 足は無く、裾が床を滑る。重なっている間は主の後ろから覆いかぶさり、離れると前へ出て自分の腕で襲う ---- */
function poseShade(F, en, P, st, plan, k, dt){
  const o = F.s, G = F.S, rig = G.rig, T = F.time, g = en.group, sp = P.shade.position;
  const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
  motion(o, g.position.x + sp.x * c + sp.z * s, g.position.z - sp.x * s + sp.z * c, g.rotation.y, dt, 9);
  const alone = P.lord.position.lengthSq() > 0.05, ph = en.phase || 1, key = plan && plan.key;
  const act = alone || (ph === 3 && plan && plan.by === 'shadow') || st === 'split' || st === 'merge';
  const wind = st === 'windup', hit = st === 'strike', rec = st === 'recover';
  o.pull = 0;
  G.root.position.y = -sp.y / Math.max(0.5, P.shade.scale.x);   // 低い姿勢は前屈みで見せ、裾は床の上に出しておく
  // HP が減るほど濃くなる。離れた後は人より濃い
  const hp = clamp(en.hp / en.hpMax, 0, 1);
  /* 影の衣(core/lord-rhythm.js): 攻撃の後の隙と崩れている間は、深く入る合図に影が薄れる(離れている間は影が敵そのものなので、白く光る) */
  const open = rec || en.knockedDown;
  o.op = toward(o.op, open && !alone ? 0.22 : act || ph >= 2 ? 0.93 : 0.62 + (1 - hp) * 0.6, open ? 12 : 3, dt);
  G.fig.material.opacity = Math.min(0.93, o.op);
  o.glow = toward(o.glow, open && alone ? 1 : 0, open ? 14 : 5, dt);
  G.fig.material.emissiveIntensity = SHADE_GLOW * (1 + 1.6 * o.glow);
  // 腕の軸(今までの姿勢): 下げて 0.1、振り上げて 1.6
  const up = Math.max(0, -(P.shArmR ? P.shArmR.rotation.x : 0) / 0.75);
  if(en.lordVeil && !en.lordVeil.up){ o.op = Math.max(0, en.lordT / LORD_VEIL.sink) * 0.93; G.fig.material.opacity = o.op; G.root.position.y -= (1 - o.op / 0.93) * 1.2; }   // 床へ沈んで消える
  let raise = up, side = 0.03 + 0.04 * Math.sin(T * 0.7), bend = 0.06 + 0.06 * Math.sin(T * 0.9), tw = 0, lean = 0.04 * Math.sin(T * 0.6), rate = 7, aL = 0, aR = 0;
  if(alone || ph === 3){
    if(key === 'sweep' && wind){ const q = smooth(k * 1.15); side = 1.15 * q; raise = 0.75 * q; bend = 0.9 * q; tw = 0.75 * q; lean = -0.12 * q; rate = 13; }
    else if(key === 'sweep' && hit){ const q = smooth(k * 1.4); side = mix(1.15, -0.30, q); raise = mix(0.75, 1.25, q); bend = 0.08; tw = mix(0.75, -0.90, q); lean = 0.32; rate = 34; }
    else if(key === 'sweep' && rec){ side = -0.10; raise = 0.80; bend = 0.35; tw = -0.45; lean = 0.26; rate = 4; }
    else if(key === 'rush' && wind){ const q = smooth(k * 1.3); raise = -1.05 * q; side = 0.55 * q; bend = 0.25; lean = -0.34 * q; o.pull = 0.55 * q; rate = 13; }   // 打つ時と逆に、体と両腕を後ろへ引く
    else if(key === 'rush' && hit){ raise = 1.75; side = 0.18; bend = 0.10; lean = 0.62; rate = 26; }
    else if(key === 'rush' && rec){ raise = 0.55; side = 0.22; bend = 0.35; lean = 0.46; rate = 4; }
    else if(key === 'bolt' && wind){ const q = smooth(k * 1.3); raise = 2.05 * q; side = 0.42 * q; bend = 0.75 * q; lean = -0.12 * q; rate = 13; }
    else if(key === 'bolt' && (hit || rec)){ raise = 1.45; side = 0.02; bend = 0.05; lean = 0.20; rate = hit ? 34 : 6; }
    else if(st === 'windup' || st === 'strike') bend = hit ? 0.1 : 0.8;
    if(en.lordEchoFlash > 0){ raise = 1.55; side = 0.05; bend = 0.05; lean = 0.28; tw = 0.5; rate = 30; }   // 主の一撃を遅れてなぞる
  }
  if(st === 'split' || st === 'merge'){ side = 0.55; bend = 0.65; lean = st === 'split' ? -0.16 : 0.14; rate = 5; }
  if(!act && ph === 1){ aL = 0.10 * Math.sin(T * 0.8); aR = 0.10 * Math.sin(T * 0.63 + 1.4); }   // 主とは別の間合いで動く
  // 主が左手で命じる技は、影の同じ側の腕が大きく伸びて届く(影弾は両腕で放つ)
  let arm = 0, out = 0;
  if(!alone && key === 'lash'){
    if(wind){ const q = smooth(k * 1.2); arm = 0.95 * q; out = 1.15 * q; tw = -0.45 * q; rate = 14; }
    else if(hit){ const q = smooth(k * 1.4); arm = mix(0.95, 1.50, q); out = mix(1.15, -0.60, q); bend = 0.05; tw = mix(-0.45, 0.55, q); lean = 0.26; rate = 34; }
    else if(rec){ arm = 1.10; out = -0.35; bend = 0.25; tw = 0.35; lean = 0.16; rate = 5; }
  } else if(!alone && ph < 3 && key === 'bolt'){
    if(wind){ const q = smooth(k * 1.3); raise = 1.90 * q; side = 0.50 * q; bend = 0.60 * q; rate = 13; }
    else if(hit || rec){ raise = 1.40; side = 0.04; bend = 0.05; lean = 0.16; rate = hit ? 34 : 6; }
  }
  o.arm = toward(o.arm, arm, rate, dt); o.out = toward(o.out, out, rate, dt);
  o.back = toward(o.back, (alone ? 0 : ph === 3 ? 0.98 : 0.66) + o.pull, o.pull ? 9 : 5, dt);
  G.root.position.z = -o.back / Math.max(0.5, P.shade.scale.x);
  o.raise = toward(o.raise, raise, rate, dt); o.side = toward(o.side, side, rate, dt); o.bend = toward(o.bend, bend, rate, dt);
  o.tw = toward(o.tw, tw, rate, dt); o.lean = toward(o.lean, lean + clamp(o.vz * 0.045, -0.10, 0.25), rate, dt);
  o.sway = toward(o.sway, clamp(o.vx * 0.05, -0.2, 0.2), 5, dt);
  rig.world('root', o.lean * 0.25, o.tw * 0.35, -o.sway * 0.5);
  rig.world('waist', o.lean, o.tw, -o.sway + 0.035 * Math.sin(T * 0.6));
  rig.world('spine', o.lean, o.tw, -o.sway + 0.035 * Math.sin(T * 0.6));
  rig.world('head', o.lean * 0.35 + 0.05, o.tw * 0.35 + (P.shHead ? P.shHead.rotation.y * 0.6 : 0), 0.10 * Math.sin(T * 0.37));
  const low = clamp(1 - o.raise / 1.2, 0, 1);
  for(const [n, sg, a] of [['L', -1, aL], ['R', 1, aR]]){
    const m = sg < 0 ? 1 : 0;
    rig.world('shoulder' + n, -o.raise - o.arm * m + a + o.lean * 0.3, o.tw, sg * (o.side + o.out * m + 0.02 * low), 'YXZ');
    rig.set('elbow' + n, -o.bend, 0, 0);
    rig.set('hand' + n, -o.bend * 0.3 + 0.08 * Math.sin(T * 1.1 + sg), 0, 0);
  }
  const drag = clamp(o.vz * 0.085, -0.25, key === 'rush' && (hit || rec) ? 0.10 : 0.45) + 0.035 * Math.sin(T * 1.2), roll = clamp(-o.vx * 0.06, -0.25, 0.25);
  rig.world('clothBL', Math.max(drag, 0), 0, roll); rig.world('clothBR', Math.max(drag + 0.02 * Math.sin(T * 1.7), 0), 0, roll);
  rig.world('clothFL', drag * 0.5, 0, roll); rig.world('clothFR', drag * 0.5, 0, roll);
}
