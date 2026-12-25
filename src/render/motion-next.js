/* CHARACTER-REBUILD-NEXT: core/motion-next.js の表を、レガシーのピボットと GLB の揺れる骨へ当てる層(比較用の姿だけ)。

   1 フレームの順:
     begin()  前のフレームでこの層が書いた分を戻す(ゲームの処理は、いつも自分の書いた姿勢の続きから始まる)
     pose()   ゲームの姿勢 + 走りの上体・加減速・被弾・切り替わりの慣性
     (ゲームの updateGrip が剣を手の間へ置く)
     grip()   剣を型の位置へ置き、両腕を柄へ届かせる(2 関節 + 手首)
     aux()    GLB の骨を合わせる直前: 胴の下半分・手首・揺れる骨の回転
   state には触らない(値は呼ぶ側が渡す) */
import * as THREE from 'three';
import { BOW as BOW_ARCHER, RELOAD, reloadHand } from '../core/motion-next-archer.js';
import { staffInCoat, staffStep, STAFF } from '../core/motion-next-mage.js';
import { idlePage } from '../core/motion-next-archmage.js';
import { ACT, AGILE, DODGE as DODGE_SWORD, ARM as ARM_SWORD, BODY as BODY_SWORD, HILT, DRAW as DRAW_SWORD, SHEATH as SHEATH_SWORD, NEXT_AUX, blendTime, blendLeft, drawSlide, easeHeight, hangAngle, settleShift, sheathFrame, sheathTilt, spring } from '../core/motion-next.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1), I = Q();
const CH = ['waist', 'armL', 'armR', 'elbowL', 'elbowR', 'headLookPivot'];
const LEGS = ['legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];

/* cfg: 職ごとの値 { arm, dodge, body, stow, hold, aux, sheath, draw, bow }。無ければ剣士 */
export function createMotionNext(cfg = {}){
  const ARM = cfg.arm || ARM_SWORD, DODGE = cfg.dodge || DODGE_SWORD, B0 = cfg.body || BODY_SWORD, SHEATH = cfg.sheath || SHEATH_SWORD, DRAW = cfg.draw || DRAW_SWORD, BOW = cfg.bow || BOW_ARCHER;
  const nockAt = v => BOW.brace + BOW.draw * Math.max(0, Math.min(1, v));
  let P = null, saved = null;
  const last = {}, off = {}, wLast = { p: V(), q: Q(), ok: false }, wOff = { p: V(), q: Q() };
  CH.forEach(k => { last[k] = Q(); off[k] = Q(); });
  let lead = 'R', now = null;
  let key = '', bt = 1, bT = 0, clock = 0, hitPrev = 0, hitSide = 1, haveLast = false, wBlend = 1;
  const sp = { pitch: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, hit: { x: 0, v: 0 }, hitYaw: { x: 0, v: 0 } };
  const shift = { x: 0, y: 0, z: 0 };
  let turnS = 0;
  const act = { w: V(), h: V(), arm: V(), el: 0, sh: 0 };
  const miss = V(), gq = { R: Q(), L: Q(), eR: 0, eL: 0 };
  const wrist = { L: Q(), R: Q() }, wristW = { L: 0, R: 0 };
  const sim = {}, auxOut = {};
  const a = V(), b = V(), c = V(), d = V(), e = V(), f = V(), tv = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4();

  function keep(o){ return { o, r: [o.rotation.x, o.rotation.y, o.rotation.z], p: o.position.clone() }; }
  function begin(){
    if(!saved) return;
    for(const s of saved){ s.o.rotation.set(s.r[0], s.r[1], s.r[2]); s.o.position.copy(s.p); }
    saved = null;
  }

  /* x: { dt, key, run 0..1, move 0..1, s = sin(歩行の位相), drawn 0..1, af / al = 前後・左右の加速度(体の向き、m/s²), hitT, swinging, dead } */
  function pose(parts, x){
    P = parts; now = x;
    if(!P.waist || !P.headLookPivot) return;
    if(saved) begin();
    saved = CH.concat(LEGS, ['weapon', 'offhandWeapon']).filter(k => P[k]).map(k => keep(P[k]));
    const dt = Math.max(0, Math.min(0.1, x.dt || 0));
    clock += dt;
    const free = 1 - x.drawn;
    const W = P.waist.rotation, H = P.headLookPivot.rotation;
    if(x.flip){ W.y += x.flip; H.y -= x.flip; }                              // 弓: 今の構えと逆の半身(設定画の弓を持つ手が前)。頭の向きは変えない
    if(!x.swinging && x.key !== 'dodge' && !x.dead){
      const r = x.run * x.move, s = x.s;
      // 走り: 前傾・肩の回旋・腕の振りと肘(抜いていない時)。頭は前を向いたまま
      const lean = B0.lean * x.move + (B0.runLean + B0.runLeanFree * free) * r, tw = s * (0.03 * x.move + 0.09 * r);
      W.x += lean; W.y += tw;
      H.x -= lean * 0.75; H.y -= W.y * 0.45 * x.move;
      const sw = s * (B0.armWalk * x.move + B0.armRun * r) * free;
      P.armL.rotation.x += -sw + 0.10 * r * free; P.armR.rotation.x += sw + 0.10 * r * free;
      P.elbowL.rotation.x -= (0.12 * x.move + (B0.elbowRun + 0.25 * s) * r) * free;
      P.elbowR.rotation.x -= (0.12 * x.move + (B0.elbowRun - 0.25 * s) * r) * free;
      // 立っている間: 息(胸が起き、肩が上がる)と、ゆっくりした重心の移動
      const idle = 1 - x.move, br = Math.sin(clock * 1.75), shiftW = Math.sin(clock * B0.idleRate);
      W.x -= B0.idleBreath * br * idle; H.x += 0.014 * br * idle;
      W.z += B0.idleSway * shiftW * idle; H.z -= 0.012 * shiftW * idle; H.y += 0.05 * Math.sin(clock * 0.41 + 1) * idle * free;
      if(B0.armOut){ const o = B0.armOut * (1 - 0.6 * r) * free; P.armR.rotation.z += o; P.armL.rotation.z -= o; }
      P.armL.position.y += 0.007 * br * idle; P.armR.position.y += 0.007 * br * idle;
    }
    // 演技: 表情に合わせた体の角度へ、ゆっくり寄せる
    {
      const A = ACT[x.act] || ACT.neutral, k = 1 - Math.exp(-dt * 6);
      act.w.lerp(a.fromArray(A.w), k); act.h.lerp(a.fromArray(A.h), k); act.arm.lerp(a.fromArray(A.arm), k);
      act.el += (A.el - act.el) * k; act.sh += (A.sh - act.sh) * k;
      const on = x.swinging || x.key === 'dodge' ? 0 : 1;
      if(on){
        W.x += act.w.x; W.y += act.w.y; W.z += act.w.z; H.x += act.h.x; H.y += act.h.y; H.z += act.h.z;
        P.armL.position.y += act.sh; P.armR.position.y += act.sh;
        P.armR.rotation.x += act.arm.x * free; P.armR.rotation.z += act.arm.z * free; P.elbowR.rotation.x += act.el * free;
      }
    }
    // 回避: 低い踏み切り
    if(x.key === 'dodge' && P.legL && P.kneeL){
      const k = Math.sin(Math.PI * Math.max(0, Math.min(1, x.dodgeK))), D = DODGE;
      if(key !== 'dodge') lead = x.s >= 0 ? 'R' : 'L';                          // 前の脚は踏み切りの時に決め、回避の間は替えない
      const f0 = lead, b0 = f0 === 'R' ? 'L' : 'R';
      W.x += (D.waist - W.x) * k; H.x += D.head * k;
      P['leg' + f0].rotation.x += (D.hipF - P['leg' + f0].rotation.x) * k; P['knee' + f0].rotation.x += (D.kneeF - P['knee' + f0].rotation.x) * k;
      P['leg' + b0].rotation.x += (D.hipB - P['leg' + b0].rotation.x) * k; P['knee' + b0].rotation.x += (D.kneeB - P['knee' + b0].rotation.x) * k;
    }
    // 振りの間: 胴が回っても、頭は相手の側に残る
    if(x.swinging){ q1.copy(P.waist.quaternion).invert(); q2.copy(I).slerp(q1, B0.headHold || 0.5); P.headLookPivot.quaternion.premultiply(q2); }
    // 向き直り: 頭 → 胸 → 腰と足の順に回る
    const tn = x.swinging || x.key === 'dodge' ? 0 : Math.max(-AGILE.leadMax, Math.min(AGILE.leadMax, (x.turn || 0) * AGILE.lead));
    turnS += (tn - turnS) * (1 - Math.exp(-dt * 22));
    W.y += turnS; H.y += turnS * 0.6;
    // 加減速・曲がる時の上体(ばね)。止まる時は胴が前へ少し残り、揺れ戻さずに起きる
    const clampA = (v, m) => Math.max(-m, Math.min(m, v));
    const live = x.swinging || x.key === 'dodge' ? 0 : 1;
    const pt = live * (x.af < 0 ? clampA(-x.af * 0.008, 0.12) : clampA(x.af * 0.006, 0.10));
    spring(sp.pitch, pt, 17, 0.85, dt);
    spring(sp.roll, live * clampA(-x.al * 0.010, 0.13), 16, 0.8, dt);
    if(x.hitT > hitPrev + 1e-4){ hitSide = -hitSide; sp.hit.v = -4.6; sp.hitYaw.v = 3.0 * hitSide; }
    hitPrev = x.hitT;
    spring(sp.hit, 0, 11, 0.55, dt); spring(sp.hitYaw, 0, 11, 0.6, dt);
    W.x += sp.pitch.x + sp.hit.x; W.z += sp.roll.x; W.y += sp.hitYaw.x;
    H.x -= sp.pitch.x * 0.6 - sp.hit.x * 0.5; H.z -= sp.roll.x * 0.6;
    // 切り替わりの慣性
    if(haveLast && x.key !== key){
      bT = blendTime(key, x.key); bt = 0;
      for(const k of CH) off[k].copy(last[k]).multiply(q1.copy(P[k].quaternion).invert());
      wOff.pending = pair.R.pending = pair.L.pending = true;
    } else { bt += dt; }
    key = x.key;
    wBlend = blendLeft(bt, bT);
    for(const k of CH){
      if(wBlend > 0) P[k].quaternion.premultiply(q1.copy(I).slerp(off[k], wBlend));
      last[k].copy(P[k].quaternion);
    }
    haveLast = true;
  }

  /* 腰の座標系で、手 side の手首を W・手の向きを H へ。w = 効かせる割合 */
  /* turn = 肘の向きの回る速さの上限 { v, cur, ok, max }。肘の向きの見込みが腕の線と重なる所を通っても、1 コマで裏返らない(背中の柄へ手を伸ばす時) */
  const turnP = V(), turnC = V(), g0 = V(), risen = V();
  function arm(side, hilt, blade, w, pole = null, turn = null, point = null){
    const S = side === 'R' ? 1 : -1, sh = P['arm' + side], el = P['elbow' + side];
    // 前腕の向きの初めの見込み = 肩 → 柄
    f.copy(hilt).sub(sh.position).normalize();
    for(let i = 0; i < 3; i++){
      // 手: 指の筒(手の z)が刃の軸、手の甲から指の付け根(−y)が前腕にいちばん近い向き
      g0.copy(f); if(point) g0.add(point).normalize();                       // point = 指先を前腕の先から起こす向き(開いた手)
      b.copy(g0).addScaledVector(blade, -g0.dot(blade));
      if(b.lengthSq() < 1e-5) b.set(0, -1, 0).addScaledVector(blade, blade.y);
      b.normalize().negate();
      a.crossVectors(b, blade).normalize();
      m1.makeBasis(a, b, blade); q1.setFromRotationMatrix(m1);
      // 手首の曲がる上限を超える分は、手のほうを前腕へ傾ける(握りは斜めになるが、手のひらは柄の上に残る)
      const beta = Math.acos(Math.max(-1, Math.min(1, -f.dot(b))));
      if(beta > ARM.wristMax){ d.copy(b).negate(); e.crossVectors(d, f); if(e.lengthSq() > 1e-8) q1.premultiply(q3.setFromAxisAngle(e.normalize(), beta - ARM.wristMax)); }
      c.set(ARM.palm[0] * S, ARM.palm[1], ARM.palm[2]).applyQuaternion(q1);
      c.subVectors(hilt, c).sub(sh.position);                                 // 肩 → 手首
      const L = Math.max(0.29, Math.min((ARM.upper + ARM.fore) * 0.995, c.length()));
      miss.copy(c); c.setLength(L); miss.negate().add(c);                    // 届かなかった分(腕の側から見た剣のずれ)
      // 肘: 外・下・後ろへ
      const cosA = (ARM.upper * ARM.upper + L * L - ARM.fore * ARM.fore) / (2 * ARM.upper * L);
      const ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
      d.copy(c).normalize();
      if(pole) e.copy(pole); else e.set(0.55 * S, -0.75, -0.45);
      e.addScaledVector(d, -d.dot(e)); e.normalize();
      if(turn){
        turnP.copy(turn.v).addScaledVector(d, -d.dot(turn.v));
        if(turn.ok && turnP.lengthSq() > 1e-6){
          turnP.normalize(); const t = Math.atan2(turnC.crossVectors(turnP, e).dot(d), turnP.dot(e));
          if(Math.abs(t) > turn.max) e.copy(turnP).applyAxisAngle(d, Math.sign(t) * turn.max);
        }
        turn.cur.copy(e);
      }
      e.multiplyScalar(Math.sin(ang)).addScaledVector(d, Math.cos(ang));      // 上腕の向き
      f.copy(c).addScaledVector(e, -ARM.upper).normalize();                   // 前腕の向き
    }
    // 上腕: ローカルの −y = e、+z = 前腕が曲がる側
    b.copy(e).negate();
    c.copy(f).addScaledVector(e, -f.dot(e));
    if(c.lengthSq() < 1e-6) c.set(0, 0, 1).addScaledVector(e, -e.z);
    c.normalize();
    a.crossVectors(b, c);
    m1.makeBasis(a, b, c); q2.setFromRotationMatrix(m1);
    const flex = Math.acos(Math.max(-1, Math.min(1, e.dot(f))));
    sh.quaternion.slerp(q2, w);
    el.rotation.set(el.rotation.x + (-flex - el.rotation.x) * w, 0, 0);
    // 手首 = 前腕の向きから手の向きへ(曲がる上限まで)
    q3.copy(sh.quaternion).multiply(el.quaternion).invert().multiply(q1);
    wrist[side].copy(I).slerp(q3, w); wristW[side] = w;
  }

  /* x: { twoHand, drawn 0..1(1 = 手), gp(型の柄の位置、無ければ null), hand = { p, b, e }(構えの位置・刃・刃の幅の向き、腰の座標系), root = キャラクターの Group, dt } */
  function grip(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !saved) return;
    const w = P.weapon;
    if(x.twoHand && x.drawn > 0.999 && x.gp) w.position.set(x.gp[0], x.gp[1], x.gp[2]);
    const sheathed = x.twoHand && x.drawn < 0.999 && !!x.root && !!x.hand;
    drawU = sheathed ? x.drawn : 1; gripped = true;
    if(sheathed) drawPath(x);
    const inSheath = sheathed && x.drawn <= DRAW.clear;                         // 刃が鞘の中: 剣は鞘の軸から動かさない
    // 切り替わりの慣性(剣)
    if(wOff.pending && wLast.ok){ wOff.p.copy(wLast.p).sub(w.position); wOff.q.copy(wLast.q).multiply(q1.copy(w.quaternion).invert()); wOff.on = x.drawn > 0.999; }
    wOff.pending = false;
    if(wBlend > 0 && wOff.on && x.drawn > 0.999){ w.position.addScaledVector(wOff.p, wBlend); w.quaternion.premultiply(q1.copy(I).slerp(wOff.q, wBlend)); }
    if(x.twoHand && x.drawn > 0.001){
      const wl = smooth(0.01, DRAW.start, x.drawn), wr = smooth(DRAW.clear, 0.97, x.drawn);   // 抜く手が先、もう片方は構えの直前
      const blade = V().set(0, 1, 0).applyQuaternion(w.quaternion).normalize(), h = V();
      gq.R.copy(P.armR.quaternion); gq.L.copy(P.armL.quaternion); gq.eR = P.elbowR.rotation.x; gq.eL = P.elbowL.rotation.x;
      const reach = ARM.upper + ARM.fore + 0.105, free = V().copy(w.position);
      if(!inSheath) for(let i = 0; i < 4; i++) for(const s of ['R', 'L']){      // 届かない分は剣を体へ寄せる
        if((s === 'R' ? wr : wl) < 0.5) continue;
        h.copy(w.position).addScaledVector(blade, HILT[s]).sub(P['arm' + s].position);
        const over = h.length() - reach;
        if(over > 0) w.position.addScaledVector(h.normalize(), -over);
      }
      // 腕を解いて、まだ届かない(近すぎて畳めない)分は剣のほうを寄せて解き直す
      for(let i = 0; i < 5; i++){
        let far = 0;
        for(const s of ['R', 'L']){
          const k = s === 'R' ? wr : wl;
          arm(s, h.copy(w.position).addScaledVector(blade, HILT[s]), blade, 1);
          if(!inSheath && k > 0.5 && miss.lengthSq() > 1e-5){ far++; w.position.addScaledVector(miss, k); }
        }
        if(!far) break;
      }
      if(sheathed && !inSheath) w.position.lerp(free, 1 - smooth(DRAW.clear, DRAW.clear + 0.24, x.drawn));   // 鞘を出た直後に、体へ寄せる分が一度に効いて剣が跳ねないように
      P.armR.quaternion.copy(gq.R); P.armL.quaternion.copy(gq.L); P.elbowR.rotation.x = gq.eR; P.elbowL.rotation.x = gq.eL;
      if(inSheath){                                                             // もう片方の手は鞘口を押さえる
        const hold = smooth(0.01, DRAW.start, x.drawn) * (1 - smooth(0.46, DRAW.clear, x.drawn));
        arm('R', h.copy(w.position).addScaledVector(blade, SHEATH.throat + 0.06 - SHEATH.origin + drawSlide(x.drawn, DRAW)), blade.clone().negate(), hold);
      } else arm('R', h.copy(w.position).addScaledVector(blade, HILT.R), blade, wr);
      arm('L', h.copy(w.position).addScaledVector(blade, HILT.L), blade, wl);
      last.armL.copy(P.armL.quaternion); last.armR.copy(P.armR.quaternion);
      last.elbowL.copy(P.elbowL.quaternion); last.elbowR.copy(P.elbowR.quaternion);
    }
    wLast.p.copy(w.position); wLast.q.copy(w.quaternion); wLast.ok = true;
    P.waist.updateMatrixWorld(true);
  }
  /* 左右の手に 1 本ずつ(盗賊)。どちらも逆手: 刃は小指の側。
     x: { drawn, gp, gpL(型の位置、無ければ null), clip(型・スキルの途中か), victory, dt } */
  const one2 = () => ({ p: V(), q: Q(), ok: false, op: V(), oq: Q(), pending: false, on: false });
  const pair = { R: one2(), L: one2() };
  const tp = V(), tq = Q(), sp0 = V(), sq0 = Q(), bl = V();
  function aim(q, w6){                                                         // [刃 3, 幅 3] → 回転
    b.set(w6[0], w6[1], w6[2]).normalize(); c.set(w6[3], w6[4], w6[5]).addScaledVector(b, -(w6[3] * b.x + w6[4] * b.y + w6[5] * b.z)).normalize();
    d.crossVectors(c, b); return q.setFromRotationMatrix(m1.makeBasis(c, b, d));
  }
  function gripPair(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !P.offhandWeapon || !saved || !now) return;
    const HO = cfg.hold, ST = cfg.stow, u = x.drawn, run = now.run * now.move, walk = now.move, s0 = now.s;
    const dodge = now.key === 'dodge' || now.key === 'air' ? 1 : 0;
    const low = Math.max(run, dodge, walk * 0.55);
    for(const s of ['R', 'L']){
      const w = s === 'R' ? P.weapon : P.offhandWeapon, S = s === 'R' ? 1 : -1, o = pair[s], sfx = s === 'R' ? '' : 'L';
      const gp = s === 'R' ? x.gp : x.gpL;
      let k = 1;                                                               // 腕を柄へ届かせる割合
      let slide = 0, pole = null;                                             // 柄の原点から手までの長さ(抜く間だけ)・肘の向き
      if(x.clip && gp){ tp.fromArray(gp); tq.copy(w.quaternion); }
      else if(x.clip){ tp.copy(w.position); tq.copy(w.quaternion); }           // この層の型が無い動き(必殺技など): 今の型の手に付いて行く
      else {
        const A = x.victory ? HO.victory : HO.guard;
        tp.fromArray(A['gp' + sfx]); aim(tq, A['wep' + sfx]);
        if(low > 0){
          a.fromArray(HO.run['gp' + sfx]); a.z += S * s0 * (B0.holdWalk * walk + B0.holdRun * run);   // 腕は反対の脚と一緒に前へ
          a.y += Math.abs(s0) * 0.03 * run;
          tp.lerp(a, low); tq.slerp(aim(q2, HO.run['wep' + sfx]), low);
        }
        tp.y += 0.010 * Math.sin(clock * 1.75 + (s === 'R' ? 0 : 0.8)) * (1 - walk);
      }
      if(u < 0.999){
        sp0.fromArray(ST['gp' + sfx]); aim(sq0, ST['wep' + sfx]);
        const m = smooth(ST.reach, 1, u);
        k = smooth(0.02, ST.reach, u);
        tp.lerpVectors(sp0, tp, m);
        if(s === 'R' && ST.over) tp.addScaledVector(a.fromArray(ST.over), Math.sin(Math.PI * m));   // 背中の武器: 肩の外を回す
        else { tp.x += S * ST.out * Math.sin(Math.PI * m) * 0.7; tp.z += ST.out * Math.sin(Math.PI * m) * 0.3; }
        if(s === 'R' && ST.grab){ slide = ST.grab * (1 - m) - (ST.low || 0) * Math.sin(Math.PI * m); pole = b.fromArray(ST.pole).clone(); }
        tq.slerpQuaternions(sq0, q3.copy(tq), m);
        if(s === 'R' && ST.tilt) tq.premultiply(q1.setFromAxisAngle(AX, ST.tilt * Math.sin(Math.PI * m)));
      }
      // 切り替わりの慣性
      if(o.pending && o.ok){ o.op.copy(o.p).sub(tp); o.oq.copy(o.q).multiply(q1.copy(tq).invert()); o.on = u > 0.999; }
      o.pending = false;
      if(wBlend > 0 && o.on && u > 0.999){ tp.addScaledVector(o.op, wBlend); tq.premultiply(q1.copy(I).slerp(o.oq, wBlend)); }
      w.position.copy(tp); w.quaternion.copy(tq);
      if(k > 0){
        bl.set(0, cfg.fore ? 1 : -1, 0).applyQuaternion(tq).normalize();       // 手の筒の向き。逆手(盗賊)= 刃の逆、順手(バーサーカー)= 刃の向き
        const h = V(), reach = ARM.upper + ARM.fore + 0.105, sh = P['arm' + s], qs = sh.quaternion.clone(), ex = P['elbow' + s].rotation.x;
        for(let i = 0; i < 5; i++){
          if(u > ST.reach){ h.copy(w.position).addScaledVector(bl, slide).sub(sh.position); const over = h.length() - reach; if(over > 0) w.position.addScaledVector(h.normalize(), -over); }
          arm(s, h.copy(w.position).addScaledVector(bl, slide), bl, 1, pole);
          if(u <= ST.reach || miss.lengthSq() < 1e-5) break;
          w.position.add(miss);
        }
        sh.quaternion.copy(qs); P['elbow' + s].rotation.x = ex;
        arm(s, h.copy(w.position).addScaledVector(bl, slide), bl, k, pole);
        last['arm' + s].copy(sh.quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion);
      }
      o.p.copy(w.position); o.q.copy(w.quaternion); o.ok = true;
    }
    P.waist.updateMatrixWorld(true);
  }

  /* 弓(弓師): R の手(絵の左手)が弓、L の手が弦。x: { dt, drawn, clip(この表の型の 1 コマ、無ければ null), aim(型の無い狙い・必殺技の途中か), draw, victory, act }。
     戻り値 = 弓の座標系での弦の位置(nock)と矢(arrow: 見えるか・位置・向き)。描くのは呼ぶ側 */
  const bowS = { rel: 9, dPrev: 0, uPrev: 0, hand: V(), handOk: false, hOff: V(), hOn: false, on: 0 };
  const bowOut = { nock: V(), arrow: { visible: false, p: V(), q: Q() } };
  const bp = V(), bq = Q(), hp = V(), ht = V(), wi = Q(), pole = V(), mv = V(), aq = Q();
  function bowAt(def, p, q){                                                   // 表の持ち方 → 腰の座標系
    p.fromArray(def.gp); aim(q, def.wep);
    if(def.root){ p.applyQuaternion(wi); q.premultiply(wi); }
  }
  const BACK_GRAB = 0.38;                                                      // 背中の弓: 抜く動きのうち、手を握りへ伸ばす割合
  function gripBow(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !saved || !now) return null;
    const HO = cfg.hold, u = x.drawn, w = P.weapon, o = pair.R, B = bowS, dt = Math.max(0, Math.min(0.1, x.dt || 0));
    const run = now.run * now.move, walk = now.move, s0 = now.s, busy = !!x.clip || x.aim;
    const low = busy ? 0 : Math.max(run, now.key === 'dodge' || now.key === 'air' ? 1 : 0, walk * 0.8), g = u * (1 - low);
    wi.copy(P.waist.quaternion).invert();
    let d = 0;
    if(x.clip){ bowAt({ gp: x.clip.gp, wep: x.clip.wep, root: true }, bp, bq); d = x.clip.draw || 0; }
    else if(x.aim){ bowAt(HO.aim, bp, bq); d = x.draw || 0; }
    else {
      bowAt(x.victory ? HO.victory : HO.carry, bp, bq);
      if(HO.back && !x.victory){                                               // 大弓: 納めている間は背中。手が背中の握りに届いてから(〜 BACK_GRAB)、肩の外を回して前へ
        bowAt(HO.guard, a, q2); const k = smooth(BACK_GRAB, 1, u), m = 4 * k * (1 - k);
        bp.lerp(a, k); bp.addScaledVector(b.fromArray(HO.over), m); bq.slerp(q2, k); d = HO.guard.draw * g * k;
      } else if(u > 0 && !x.victory){ bowAt(HO.guard, a, q2); bp.lerp(a, u); bq.slerp(q2, u); d = HO.guard.draw * g; }
      const lk = HO.back ? low * smooth(BACK_GRAB, 1, u) : low;
      if(lk > 0){ bowAt(HO.run, a, q2); a.z += s0 * B0.bowRun * walk; bp.lerp(a, lk); bq.slerp(q2, lk); }
      bp.y += 0.008 * Math.sin(clock * 1.75) * (1 - walk);
      if(lk > 0) bq.premultiply(q1.setFromAxisAngle(AX, B0.bowSway * (1.243 * s0 * (now.c || 0) - 0.783 * (1 - 2 * s0 * s0)) * lk * walk));       // 走る弓は、足の着くのに少し遅れて上下に揺れる
    }
    // 放した瞬間から数える(次の矢を番えるまで)。武器を構え始めた時は、矢を取る所から
    if(B.dPrev > 0.45 && d < B.dPrev - 0.05 && d < 0.5 && busy) B.rel = 0;
    else if(!busy && u > 0.05 && B.uPrev <= 0.05) B.rel = 0.06;
    else B.rel += dt * (x.clip && x.clip.reload || 1);
    B.uPrev = u;
    if(d > B.dPrev || B.rel === 0 || !busy) B.dPrev = d;
    // 切り替わりの慣性(弓)
    if(o.pending && o.ok){ o.op.copy(o.p).sub(bp); o.oq.copy(o.q).multiply(q1.copy(bq).invert()); o.on = true; }
    const fresh = o.pending; o.pending = false;
    if(wBlend > 0 && o.on){ bp.addScaledVector(o.op, wBlend); bq.premultiply(q1.copy(I).slerp(o.oq, wBlend)); }
    w.position.copy(bp); w.quaternion.copy(bq);
    const ax = V().set(0, 1, 0).applyQuaternion(bq), reach = ARM.upper + ARM.fore + 0.105;
    const held = !HO.back || busy || x.victory ? 1 : smooth(0, BACK_GRAB, u);   // 背中の弓へ伸ばした手が、握りに着いている割合
    if(held < 1){                                                              // 弓は背中のまま。左腕(R)は鷹を止まらせる腕 → 背中の握り
      const N0 = HO.perch, r = run, fr = x.perchFree ?? r;   // fr = 腕を下ろす割合(鷹が離れるまでは、走り出しても腕を上げておく)
      ht.fromArray(N0.gp).lerp(a.fromArray(N0.run), fr); ht.y += 0.006 * Math.sin(clock * 1.75); ht.z += s0 * B0.holdRun * r * fr + s0 * B0.holdWalk * 0.4 * walk;
      c.fromArray(N0.axis).normalize(); if(fr > 0) c.lerp(a.set(0.1, 0.1, 1), fr * r).normalize();
      ht.lerp(bp, held); bl.copy(c).lerp(ax, held).normalize();
      arm('R', hp.copy(ht), bl.clone(), 1, pole.fromArray(N0.pole).clone());
    } else for(let i = 0; i < 4; i++){                                                // 届かない分は弓を体へ寄せる
      hp.copy(w.position).sub(P.armR.position); const over = hp.length() - reach; if(over > 0) w.position.addScaledVector(hp.normalize(), -over);
      arm('R', hp.copy(w.position), ax, 1);
      if(miss.lengthSq() < 1e-5) break;
      w.position.add(miss);
    }
    o.p.copy(w.position); o.q.copy(w.quaternion); o.ok = true;
    // 弦を引く手
    const rel = B.rel < RELOAD.nock ? reloadHand(B.rel) : null, own = x.clip && x.clip.hand;
    let on = own || x.victory ? 0 : busy ? 1 : g;                              // 弦に掛かっている割合
    const string = V().set(nockAt(d), 0, 0).applyQuaternion(w.quaternion).add(w.position);
    const FR = (x.victory ? HO.victory : low > 0.5 ? HO.run : HO.carry).free;
    if(own) ht.fromArray(x.clip.hand).applyQuaternion(wi);
    else {
      ht.fromArray((HO.back && !busy ? HO.back : HO.carry).free).lerp(a.fromArray(HO.run.free), low); if(x.victory) ht.fromArray(FR);
      ht.z += -s0 * (B0.holdWalk * walk + B0.holdRun * run); ht.y += Math.abs(s0) * 0.05 * run;
      if(!busy && u < 0.5 && x.act){ ht.y -= x.act.el * 0.20; ht.z -= x.act.el * 0.16; ht.x -= x.act.el * -0.05; }
      if(on > 0){
        a.copy(string);
        if(rel && (busy || u > 0)){ b.fromArray(rel.p).applyQuaternion(wi); a.copy(b).lerp(string, rel.k); }
        ht.lerp(a, on);
      }
    }
    const nocked = on * (rel ? rel.k : 1);
    if(fresh && B.handOk && !(nocked > 0.98 && B.on > 0.98)){ B.hOff.copy(B.hand).sub(ht); B.hOn = true; } else if(fresh) B.hOn = false;
    // 射る型では、手は弓より先に弦へ着く。手がまだ弦から離れている間は、弦も矢も手に付けない(attach)
    const late = B.hOn ? (busy && !own ? Math.max(0, wBlend * 2 - 1) : Math.max(0, wBlend)) : 0;
    if(late > 0) ht.addScaledVector(B.hOff, late);
    const attach = nocked * (1 - Math.min(1, late * B.hOff.length() / 0.12));
    // 手の筒の向き: 弦の上では弓の軸、離れている時は前
    c.set(0.10, 0.10, 1).normalize(); bl.copy(c).lerp(ax, smooth(0.2, 0.9, nocked)).normalize();
    // 引く腕の肘は体の右の外へ。後ろへ向けると腕の線とほぼ重なって上へ回り、広い袖が顔に掛かる
    pole.set(-0.55, -0.75, -0.45).lerp(mv.set(-0.80, -0.10 - 0.20 * (1 - d), 0.35), Math.max(on, own ? 0.6 : 0));
    const blade = bl.clone(), pl = pole.clone(), hh = ht.clone();
    arm('L', hh, blade, 1, pl); ht.add(miss);
    B.hand.copy(ht); B.handOk = true; B.on = nocked;
    for(const s of ['R', 'L']){ last['arm' + s].copy(P['arm' + s].quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion); }
    // 弦と矢(弓の座標系)
    q2.copy(w.quaternion).invert();
    const N = bowOut.nock, A = bowOut.arrow;
    hp.copy(ht).sub(w.position).applyQuaternion(q2);
    N.set(BOW.brace, 0, 0);
    if(nocked > 0.9 && attach > 0 && (d > 0.02 || !busy)) N.lerp(e.set(Math.max(BOW.brace, Math.min(nockAt(1), hp.x)), hp.y, hp.z), Math.min(smooth(0.9, 1, nocked), attach) * (B.rel < 0.02 ? 0 : 1));
    A.visible = !own && !x.victory && held === 1 && low < 0.3 && (busy || u > 0.3) && B.rel >= RELOAD.arrow && (attach > 0.5 || (!!rel && late === 0));
    A.p.copy(N); A.p.z += BOW.side; A.q.identity();
    if(rel && A.visible && rel.k < 1){                                         // 手の中の矢: 矢先が下 → 前へ回って弦へ
      A.p.copy(hp).lerp(e.copy(N).setZ(N.z + BOW.side), rel.k);
      aq.setFromUnitVectors(a.set(-1, 0, 0), b.set(0.10, -0.80, 0.55).normalize().applyQuaternion(wi).applyQuaternion(q2));
      A.q.copy(aq).slerp(I, smooth(0, 0.8, rel.k));
    }
    bowOut.held = held; P.waist.updateMatrixWorld(true);
    return bowOut;
  }

  /* 杖(魔法使い): R の手(絵の左手)が杖、L の手は空いている。立つ時・歩く時は石突が床に着く(手の高さと杖の傾きを床から決める)。
     x: { dt, drawn, clip(この表の型の 1 コマ、無ければ null), aim(型の無い溜め・狙いの途中か), victory, act, ground(床の高さ、体の座標系) } */
  const fq = Q(), up = V(), wd = V();
  function planted(def, x, off, p, q){                                          // 石突の位置(root)→ 手と杖
    const A = def.wep, len = -STAFF.foot;
    a.set(def.gp[0] - A[0] * len, 0, def.gp[2] - A[2] * len + off[0]);           // 石突(腰の真下から)
    p.set(def.gp[0], 0, def.gp[2] + off[0] * 0.34);
    const dx = p.x - a.x, dz = p.z - a.z, fy = x.ground - P.waist.position.y + off[1];
    p.y = fy + Math.sqrt(Math.max(0.01, len * len - dx * dx - dz * dz)); a.y = fy;
    up.subVectors(p, a).normalize(); wd.set(1, 0, 0).addScaledVector(up, -up.x).normalize();
    d.crossVectors(wd, up); q.setFromRotationMatrix(m1.makeBasis(wd, up, d));
  }
  const staffPole = V(); let tuck = 0, lowK = 0;
  function gripStaff(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !saved || !now) return;
    const HO = cfg.hold, u = x.drawn, w = P.weapon, o = pair.R, C = x.clip, fr = pair.L;
    const run = now.run * now.move, walk = now.move, s0 = now.s, busy = !!C || x.aim;
    const low = busy ? 0 : Math.max(run, now.key === 'dodge' || now.key === 'air' ? 1 : 0), slow = busy ? 0 : walk * (1 - low);
    wi.copy(P.waist.quaternion).invert();
    if(busy){ const D = C || HO.aim; bp.fromArray(D.gp); aim(bq, D.wep); ht.fromArray(D.hand); }
    else {
      const rest = x.victory ? HO.victory : HO.carry;
      const g = u * (1 - walk) * (x.victory ? 0 : 1);                            // 構え。歩く間は杖をつく
      let ph = (Math.atan2(s0, now.c || 0) - Math.PI / 2) / (2 * Math.PI); ph -= Math.floor(ph);
      const st = staffStep(ph, now.stride || 1.3), lift = Math.min(0.07, Math.abs(now.turn || 0) * 0.14);
      planted(rest, x, [0, lift], bp, bq);
      if(slow > 0 || low > 0){ planted(HO.walk, x, st, tp, tq); bp.lerp(tp, walk); bq.slerp(tq, walk); }
      ht.fromArray(rest.hand).lerp(e.fromArray(HO.walk.hand), walk);
      if(g > 0){ tp.fromArray(HO.guard.gp); aim(tq, HO.guard.wep); bp.lerp(tp, g); bq.slerp(tq, g); ht.lerp(e.fromArray(HO.guard.hand), g); bp.y += 0.010 * Math.sin(clock * 1.75) * g; }
      if(low > 0){
        tp.fromArray(HO.run.gp); aim(tq, HO.run.wep); tp.z += s0 * B0.staffRun * walk;
        tq.premultiply(fq.setFromAxisAngle(AX, B0.staffSway * (1 - 2 * s0 * s0) * walk));
        bp.lerp(tp, low); bq.slerp(tq, low); ht.lerp(e.fromArray(HO.run.hand), low);
      }
      ht.z += -s0 * (B0.holdWalk * walk + B0.holdRun * run); ht.y += Math.abs(s0) * 0.05 * run;
      ht.y += 0.008 * Math.sin(clock * 1.75 + 0.8) * (1 - walk);
      if(x.act && !x.victory){ ht.y -= x.act.el * 0.20; ht.z -= x.act.el * 0.16; ht.x += x.act.el * 0.05; }
    }
    // 切り替わりの慣性(杖と空いた手。root の座標系)
    if(o.pending && o.ok){ o.op.copy(o.p).sub(bp); o.oq.copy(o.q).multiply(q1.copy(bq).invert()); o.on = true; fr.op.copy(fr.p).sub(ht); }
    o.pending = false;
    if(wBlend > 0 && o.on){ bp.addScaledVector(o.op, wBlend); bq.premultiply(q1.copy(I).slerp(o.oq, wBlend)); ht.addScaledVector(fr.op, wBlend); }
    tuck += ((busy ? 0 : Math.max(low, u * (1 - walk))) - tuck) * (1 - Math.exp(-(x.dt || 0) * 14));   // 構え・走り: 肘を体へ寄せ、袖を柄と外套の間に垂らす
    // 柄は外套の外を通す(手を軸に杖を傾ける)。石突を床に着けている間は、着く所が決まっているので触らない
    // 切り替わりの途中(走り → 止まる等)は、着く所が決まるまで同じ補正を残す
    const free = busy ? 1 : Math.max(Math.min(1, low * 4), x.victory ? 0 : smooth(0, 0.25, 1 - walk), wBlend), gap = Math.max(low, u * (1 - walk));
    lowK += (low - lowK) * (1 - Math.exp(-(x.dt || 0) * 14));
    const hf = Math.min(P.legL.rotation.x, P.legR.rotation.x), hb = Math.max(P.legL.rotation.x, P.legR.rotation.x);   // 脚が押し出す裾の分
    const sw = (n, ax) => { const q = sim[n] && sim[n].out.q; return q ? 2 * Math.atan2(q[ax], q.w) : 0; };                    // 揺れて開いた裾の分(1 つ前のコマ)
    const open = [0.06 + Math.max(0.45 * Math.max(0, -Math.sin(hf)), 0.60 * Math.max(0, -sw('clothFL', 'x'), -sw('clothFR', 'x'))),
      0.06 + Math.max(0.45 * Math.max(0, Math.sin(hb)), 0.60 * Math.max(0, sw('clothBL', 'x'), sw('clothBR', 'x'))), 0.50 * Math.max(0, sw('clothFR', 'z'), sw('clothBR', 'z'))];
    for(let i = 0; i < 4 && free > 0.01; i++){
      const ax = V().set(0, 1, 0).applyQuaternion(bq), C1 = staffInCoat([bp.x, bp.y + P.waist.position.y, bp.z], [ax.x, ax.y, ax.z], busy ? 0.03 : 0.22 * gap + 0.10 * low, open);
      if(!C1) break;
      const to = V().copy(ax).multiplyScalar(-C1.s).add(V().set(C1.dx * free, 0, C1.dz * free)).normalize().negate();
      bq.premultiply(q1.setFromUnitVectors(ax, to));
    }
    o.p.copy(bp); o.q.copy(bq); o.ok = true; fr.p.copy(ht);
    // 腰の座標系へ
    w.position.copy(bp).applyQuaternion(wi); w.quaternion.copy(bq).premultiply(wi);
    const ax = V().set(0, 1, 0).applyQuaternion(w.quaternion), reach = ARM.upper + ARM.fore + 0.105;
    for(let i = 0; i < 4; i++){                                                // 届かない分は杖を体へ寄せる
      hp.copy(w.position).sub(P.armR.position); const over = hp.length() - reach; if(over > 0) w.position.addScaledVector(hp.normalize(), -over);
      arm('R', hp.copy(w.position), ax, 1, staffPole.set(0.55 - 0.65 * tuck, -0.75, -0.45));
      if(miss.lengthSq() < 1e-5) break;
      w.position.add(miss);
    }
    // 空いた手: 前へ向ける。両手の型では杖の軸を握る
    const both = C ? C.both || 0 : 0, blade = V();
    ht.applyQuaternion(wi); if(x.victory && !busy) c.fromArray(HO.victory.blade); else c.set(0.25, 0.55, 0.80).normalize();
    c.applyQuaternion(wi); blade.copy(c);
    if(both > 0){ ht.lerp(e.copy(w.position).addScaledVector(ax, C.shaft), both); blade.lerp(ax, both).normalize(); }
    arm('L', V().copy(ht), blade, 1, pole.set(-0.70, -0.70, -0.20));
    for(const s of ['R', 'L']){ last['arm' + s].copy(P['arm' + s].quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion); }
    P.waist.updateMatrixWorld(true);
  }

  /* 本と素手(魔導士): R の手(絵の左手)が本、L の手が術を放つ。納めている間は閉じて右腰。右手で取り上げ、左手に渡して開く。
     x: { dt, drawn, clip(この表の型の 1 コマ、無ければ null), aim, victory, act } → { open 0..1, page 0..1 }(本の部品は呼ぶ側が動かす) */
  const bkOut = { open: 0, page: 1 }, hb = V(), hbL = V(), bx = V(), by = V(), bz = V(), hold = V(), holdQ = Q(), bkPole = V(), bkPoleL = V();
  let bkOpen = 0;
  function gripBook(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !saved || !now) return null;
    const HO = cfg.hold, u = x.drawn, w = P.weapon, o = pair.R, C = x.clip, fr = pair.L, HP = HO.hip;
    const run = now.run * now.move, walk = now.move, s0 = now.s, busy = !!C || x.aim;
    const low = busy ? 0 : Math.max(run, now.key === 'dodge' || now.key === 'air' ? 1 : 0);
    wi.copy(P.waist.quaternion).invert();
    // 手に持っている時の本(hold / holdQ)・右手(ht、親指の側 hb)・開き
    let open = 1, page = 1, rise = 0;
    if(busy){ const D = C || HO.aim; hold.fromArray(D.gp); aim(holdQ, D.wep); ht.fromArray(D.hand); hb.fromArray(D.blade); rise = D.rise || 0; open = D.open; page = C ? C.page : (clock * 1.3) % 1; }
    else {
      const g = x.victory ? HO.victory : HO.guard, vk = x.victory ? 0 : 1;
      hold.fromArray(g.gp); aim(holdQ, g.wep); ht.fromArray(g.hand); hb.fromArray(g.blade); open = g.open; page = vk ? idlePage(clock) : 1;
      if(vk && walk > 0){ hold.lerp(e.fromArray(HO.walk.gp), walk); aim(tq, HO.walk.wep); holdQ.slerp(tq, walk); ht.lerp(e.fromArray(HO.walk.hand), walk); }
      if(vk && low > 0){ hold.lerp(e.fromArray(HO.run.gp), low); aim(tq, HO.run.wep); holdQ.slerp(tq, low); ht.lerp(e.fromArray(HO.run.hand), low); open += (HO.run.open - open) * low; }
      const br = Math.sin(clock * 1.5) * (1 - walk);
      hold.y += 0.006 * br; ht.y += 0.010 * Math.sin(clock * 1.5 + 0.9) * (1 - walk);
      ht.z += -s0 * (B0.holdWalk * walk + B0.holdRun * run) * vk; ht.y += Math.abs(s0) * 0.04 * run;
      if(x.act && !x.victory){ ht.y -= x.act.el * 0.12; ht.z -= x.act.el * 0.08; }
    }
    // 腰に下げた本: 前へ出る腿と裾に押される
    const hip = 1 - smooth(0.02, 0.50, u), hf = Math.max(0, -P.legL.rotation.x), hb0 = Math.max(0, -P.legR.rotation.x);
    if(u < 0.999){
      tp.fromArray(HP.gp); aim(tq, HP.wep);
      const kick = 0.09 * Math.sin(Math.min(1.2, hf)) + 0.05 * Math.sin(Math.min(1.2, hb0));
      tp.z += kick - s0 * 0.030 * walk; tp.y += kick * 0.10; tp.x -= kick * 0.20; tq.premultiply(fq.setFromAxisAngle(AX, -0.55 * kick));
      // 腰 → 体の前 → 左手(2 次の曲線)
      const k = smooth(0, 1, u); bp.copy(tp).multiplyScalar((1 - k) * (1 - k)).addScaledVector(e.fromArray(HO.carryMid), 2 * k * (1 - k)).addScaledVector(hold, k * k);
      bq.copy(tq).slerp(holdQ, smooth(0.15, 0.80, u)); open *= smooth(0.55, 1, u);
    } else { bp.copy(hold); bq.copy(holdQ); }
    // 切り替わりの慣性(本と右手。root の座標系)
    if(o.pending && o.ok){ o.op.copy(o.p).sub(bp); o.oq.copy(o.q).multiply(q1.copy(bq).invert()); o.on = true; fr.op.copy(fr.p).sub(ht); }
    o.pending = false;
    if(wBlend > 0 && o.on){ bp.addScaledVector(o.op, wBlend); bq.premultiply(q1.copy(I).slerp(o.oq, wBlend)); ht.addScaledVector(fr.op, wBlend); }
    o.p.copy(bp); o.q.copy(bq); o.ok = true; fr.p.copy(ht);
    bkOpen += (open - bkOpen) * (1 - Math.exp(-(x.dt || 0) * 16));
    // 腰の座標系へ
    w.position.copy(bp).applyQuaternion(wi); w.quaternion.copy(bq).premultiply(wi);
    const axes = () => { bx.set(1, 0, 0).applyQuaternion(w.quaternion); by.set(0, 1, 0).applyQuaternion(w.quaternion); bz.set(0, 0, 1).applyQuaternion(w.quaternion); };
    axes();
    // 左手: 開いた本は背の下に手のひら(親指は外)、閉じた本は背を握る。納めている間は体の横
    const got = smooth(0.35, 0.72, u), under = smooth(0.15, 0.75, bkOpen);
    const freeL = V().fromArray(HP.free); freeL.z += s0 * (B0.holdWalk * 1.3 * walk + B0.holdRun * 1.1 * run); freeL.y += Math.abs(s0) * 0.04 * run; freeL.x += 0.02 * low; freeL.applyQuaternion(wi);
    const reach = ARM.upper + ARM.fore + 0.105, bladeL = V(), at = V();
    for(let i = 0; i < 4; i++){
      at.copy(w.position).addScaledVector(bx, -0.046 * under - 0.012 * (1 - under)).addScaledVector(by, -0.035 - 0.130 * under);   // 開いた本は手前寄りを支える(袖口が表紙の下へ入らない)
      if(got > 0.99){ hp.copy(at).sub(P.armR.position); const over = hp.length() - reach; if(over > 0){ hp.normalize(); w.position.addScaledVector(hp, -over); at.addScaledVector(hp, -over); } }
      bladeL.copy(by).lerp(bz, under).normalize();
      if(got < 1){ at.lerp(freeL, 1 - got); hbL.set(-0.10, -0.25, 1).normalize().applyQuaternion(wi); bladeL.lerp(hbL, 1 - got).normalize(); }
      arm('R', at, bladeL, 1, bkPole.set(0.50, -0.80, -0.35));
      if(got < 0.99 || miss.lengthSq() < 1e-5) break;
      w.position.add(miss);
    }
    // 右手: 納めている間は本の上の端に添え、取り上げて左手へ渡し、離れて構える
    const mine = 1 - smooth(0.60, 0.92, u), top = HP.top;
    ht.applyQuaternion(wi); hb.normalize().applyQuaternion(wi);
    if(mine > 0){
      e.copy(w.position).addScaledVector(bx, top[0]).addScaledVector(by, top[1]).addScaledVector(bz, top[2]);
      ht.lerp(e, mine); b.fromArray(HP.blade).normalize().applyQuaternion(wi); hb.lerp(b, mine).normalize();
    }
    arm('L', at.copy(ht), bladeL.copy(hb), 1, bkPoleL.set(-0.55, -0.80, -0.25), null, rise > 0.01 ? risen.set(0, 3 * rise * (1 - mine), 0).applyQuaternion(wi) : null);
    for(const s of ['R', 'L']){ last['arm' + s].copy(P['arm' + s].quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion); }
    P.waist.updateMatrixWorld(true);
    bkOut.open = bkOpen; bkOut.page = page; return bkOut;
  }

  /* 武器の無い両手(影の旅人)。x: { dt, drawn(構えの度合い), clip(この表の型の 1 コマ、無ければ null), aim(型の無い溜め・狙いの途中か), victory, act } */
  const hdA = { L: V(), R: V() }, hdB = { L: V(), R: V() }, hdPole = { L: V().set(-0.62, -0.72, -0.30), R: V().set(0.62, -0.72, -0.30) }, hdW = V();
  function gripHands(x){
    wristW.L = wristW.R = 0;
    if(!P || !saved || !now) return;
    const HO = cfg.hold, u = x.drawn, C = x.clip, busy = !!C || x.aim, run = now.run * now.move, walk = now.move, s0 = now.s;
    const low = busy ? 0 : Math.max(run, now.key === 'dodge' || now.key === 'air' ? 1 : 0), still = (1 - walk) * (1 - low);
    wi.copy(P.waist.quaternion).invert();
    for(const s of ['L', 'R']){
      const S = s === 'R' ? 1 : -1, o = pair[s], h = hdA[s], t = hdB[s], hk = 'h' + s, bk = 'b' + s, rk = 'r' + s;
      let rise = 0;
      if(busy){ const D = C || HO.aim; h.fromArray(D[hk]); t.fromArray(D[bk]); rise = D[rk]; }
      else if(x.victory){ h.fromArray(HO.victory[hk]); t.fromArray(HO.victory[bk]); }
      else {
        h.fromArray(HO.rest[hk]).lerp(e.fromArray(HO.guard[hk]), u); t.fromArray(HO.rest[bk]).lerp(e.fromArray(HO.guard[bk]), u);
        if(low > 0){ h.lerp(e.fromArray(HO.run[hk]), low); t.lerp(e.fromArray(HO.run[bk]), low); }
        h.z += -S * s0 * (B0.holdWalk * walk + B0.holdRun * run);                 // 腕は脚と逆に、わずかに
        h.y += 0.007 * Math.sin(clock * 1.4 + S * 0.5) * still;
        if(x.act && s === 'L') { h.y -= x.act.el * 0.10; h.z -= x.act.el * 0.10; }   // 会話の手ぶりは右手だけ
      }
      // 切り替わりの慣性(手の位置と向き、指先の起こし)
      t.normalize();
      if(o.pending && o.ok){ o.op.copy(o.p).sub(h); o.oq.setFromUnitVectors(t, o.t || t); o.or = (o.r || 0) - rise; o.on = true; }
      o.pending = false;
      if(wBlend > 0 && o.on){ h.addScaledVector(o.op, wBlend); t.applyQuaternion(q1.copy(I).slerp(o.oq, wBlend)); rise += o.or * wBlend; }
      o.p.copy(h); (o.t || (o.t = V())).copy(t); o.r = rise; o.ok = true;
      arm(s, h.applyQuaternion(wi), t.applyQuaternion(wi), 1, hdPole[s], null, rise > 0.01 ? hdW.set(0, 3 * rise, 0).applyQuaternion(wi) : null);
      last['arm' + s].copy(P['arm' + s].quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion);
    }
    P.waist.updateMatrixWorld(true);
  }

  /* 盾と片手剣(戦騎士): R の手(絵の左手)が盾、L の手が剣。剣は背中の留め具から抜く。
     x: { dt, drawn, root, clip(この表の型の 1 コマ、無ければ null), aim(型の無い溜め・狙いの途中か), victory, act } */
  const shP = V(), shQ = Q(), shX = V(), swP = V(), swQ = Q(), kPole = V(), kPoleL = V(), kHand = { p: [0, 0, 0], b: [0, 1, 0], e: [1, 0, 0] };
  function gripShield(x){
    wristW.L = wristW.R = 0;
    if(!P || !P.weapon || !P.shield || !saved || !now) return;
    const HO = cfg.hold, u = x.drawn, w = P.weapon, sh = P.shield, C = x.clip, o = pair.L, fr = pair.R;
    const run = now.run * now.move, walk = now.move, s0 = now.s, busy = !!C || x.aim, air = now.key === 'dodge' || now.key === 'air' ? 1 : 0;
    wi.copy(P.waist.quaternion).invert();
    drawU = u; gripped = true;
    // 剣と盾の行き先(root)
    if(busy){ const D = C || HO.aim; swP.fromArray(D.gp); aim(swQ, D.wep); shP.fromArray(D.sp); face(shQ, D.sw); }
    else {
      const low = Math.max(run, walk * 0.7);
      const A = x.victory ? HO.victory : HO.guard, rest = x.victory ? HO.victory : HO.carry, up = smooth(0.50, 1, u);
      swP.fromArray(A.gp); aim(swQ, A.wep);
      shP.fromArray(rest.sp).lerp(a.fromArray(A.sp), up); face(shQ, rest.sw).slerp(face(q2, A.sw), up);
      if(low > 0){ swP.lerp(a.fromArray(HO.run.gp), low); swQ.slerp(aim(q2, HO.run.wep), low); }
      const lowS = Math.max(run, walk * 0.7 * u);                              // 納めて歩く間は、盾は休めのまま
      if(lowS > 0){ shP.lerp(a.fromArray(HO.run.sp), lowS); shQ.slerp(face(q2, HO.run.sw), lowS); }
      if(air){ swP.fromArray(HO.dodge.gp); aim(swQ, HO.dodge.wep); shP.fromArray(HO.dodge.sp); face(shQ, HO.dodge.sw); }
      swP.z -= s0 * (B0.holdWalk * walk + B0.holdRun * run); shP.z += s0 * B0.shieldRun * walk; shP.y += Math.abs(s0) * 0.018 * run;
      if(B0.shieldTurn){ const k = Math.min(1, Math.abs(x.turn || 0) * 1.4) * walk; shP.x += B0.shieldTurn[0] * k; shP.y += B0.shieldTurn[1] * k; }   // 向き直る間は、開く裾から盾を離す
      const br = Math.sin(clock * 1.75) * (1 - walk); swP.y += 0.008 * br; shP.y += 0.006 * br;
      if(x.act && !x.victory && u < 0.5){ shP.y -= x.act.el * 0.05; }
    }
    // 切り替わりの慣性(root の座標系。盾は抜いていない間も)
    for(const [f0, p, q, ok] of [[fr, shP, shQ, true], [o, swP, swQ, u > 0.999]]){
      if(f0.pending && f0.ok){ f0.op.copy(f0.p).sub(p); f0.oq.copy(f0.q).multiply(q1.copy(q).invert()); f0.on = ok; }
      f0.pending = false;
      if(wBlend > 0 && f0.on && ok){ p.addScaledVector(f0.op, wBlend); q.premultiply(q1.copy(I).slerp(f0.oq, wBlend)); }
      f0.p.copy(p); f0.q.copy(q); f0.ok = true;
    }
    // 腰の座標系へ
    sh.position.copy(shP).applyQuaternion(wi); sh.quaternion.copy(shQ).premultiply(wi);
    w.position.copy(swP).applyQuaternion(wi); w.quaternion.copy(swQ).premultiply(wi);
    const inSheath = u <= DRAW.clear, wl = smooth(0.01, DRAW.start, u), h = V(), reach = ARM.upper + ARM.fore + 0.105;
    if(u < 0.999 && x.root){
      const p0 = w.position.clone(), q0 = w.quaternion.clone();
      kHand.p = p0.toArray(); kHand.b = a.set(0, 1, 0).applyQuaternion(q0).toArray(); kHand.e = a.set(1, 0, 0).applyQuaternion(q0).toArray();
      drawPath({ drawn: u, root: x.root, hand: kHand });
    }
    // 盾の腕: 握りの棒は盾の横(-x が親指の側)
    for(let i = 0; i < 4; i++){
      h.copy(sh.position).sub(P.armR.position); const over = h.length() - reach; if(over > 0) sh.position.addScaledVector(h.normalize(), -over);
      shX.set(-1, 0, 0).applyQuaternion(sh.quaternion);
      arm('R', h.copy(sh.position), shX, 1, kPole.set(0.62, -0.72, -0.25));
      if(miss.lengthSq() < 1e-5) break;
      sh.position.add(miss);
    }
    // 剣の腕
    if(turnL) turnL.max = TURN_MAX * Math.min(0.05, x.dt || 0.016);
    if(u > 0.001){
      const ql = P.armL.quaternion.clone(), ex = P.elbowL.rotation.x, blade = V(), over1 = DRAW.pole ? 1 - smooth(0.45, 0.95, u) : 0;
      const lp = over1 > 0 ? kPoleL.set(-0.55, -0.75, -0.45).lerp(e.fromArray(DRAW.pole), over1) : null;   // 背中の柄へは、肘を上げて肩越しに
      for(let i = 0; i < 5; i++){
        blade.set(0, 1, 0).applyQuaternion(w.quaternion).normalize();
        if(!inSheath){ h.copy(w.position).sub(P.armL.position); const over = h.length() - reach; if(over > 0) w.position.addScaledVector(h.normalize(), -over); }
        arm('L', h.copy(w.position), blade, 1, lp, turnL);
        if(inSheath || miss.lengthSq() < 1e-5) break;
        w.position.add(miss);
      }
      P.armL.quaternion.copy(ql); P.elbowL.rotation.x = ex;
      arm('L', h.copy(w.position), blade, wl, lp, turnL);
      if(turnL){ turnL.v.copy(turnL.cur); turnL.ok = true; }
    } else if(turnL) turnL.ok = false;
    if(turnL){                                                                 // 柄と体の横の行き来は遠い。補間が逆回りになっても跳ばない
      if(turnL.on && u < DRAW.clear) P.armL.quaternion.copy(q3.copy(turnL.arm).rotateTowards(P.armL.quaternion, ARM_MAX * Math.min(0.05, x.dt || 0.016)));
      turnL.arm.copy(P.armL.quaternion); turnL.on = true;
    }
    for(const s of ['R', 'L']){ last['arm' + s].copy(P['arm' + s].quaternion); last['elbow' + s].copy(P['elbow' + s].quaternion); }
    P.waist.updateMatrixWorld(true);
  }
  function face(q, w6){                                                        // [上 3, 表 3] → 盾の回転(表が優先)
    d.set(w6[3], w6[4], w6[5]).normalize(); b.set(w6[0], w6[1], w6[2]); b.addScaledVector(d, -b.dot(d)).normalize();
    c.crossVectors(b, d); return q.setFromRotationMatrix(m1.makeBasis(c, b, d));
  }

  /* 鞘の中の剣(root 基準)。rest = 休めの行列、tilt = 引き抜く向きへ鞘を傾ける回転、swing = 揺れる骨の今の回転 */
  const F = sheathFrame(SHEATH), piv = V().fromArray(SHEATH.pivot);
  const seatRest = new THREE.Matrix4().makeBasis(V().fromArray(F.x), V().fromArray(F.y), V().fromArray(F.z)).setPosition(F.p[0], F.p[1], F.p[2]);
  const tiltQ = Q().setFromUnitVectors(V().fromArray(F.y).negate(), V().fromArray(DRAW.pull).normalize());
  const swingQ = Q(), qa = Q(), qb = Q(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const a2 = V(), TURN_MAX = 12, ARM_MAX = 45, turnL = DRAW.pole ? { v: V(), cur: V(), arm: Q(), ok: false, on: false, max: 0 } : null;   // 肘は毎秒 12 rad まで
  let drawU = 1, gripped = false;   // gripped: この姿で一度でも grip を通ったか(付け替えた直後の 1 コマは、まだ度合いを知らない)
  /* 鞘に沿って d だけ引き抜いた剣を、腰の座標系へ */
  function seated(u, rootM, pos, quat){
    if(SHEATH.ride){                                                           // 背中: 胴に付いている
      m2.copy(seatRest).multiply(m3.makeTranslation(0, -drawSlide(u, DRAW), 0)).premultiply(m3.makeTranslation(0, -SHEATH.ride, 0)).decompose(pos, quat, tv);
      return;
    }
    qa.copy(swingQ).slerp(tiltQ, sheathTilt(u) * (DRAW.tilt ?? 1));
    m2.compose(piv, qa, one).multiply(m3.makeTranslation(-piv.x, -piv.y, -piv.z)).multiply(seatRest).multiply(m3.makeTranslation(0, -drawSlide(u, DRAW), 0));
    m2.premultiply(m3.copy(P.waist.matrixWorld).invert().multiply(rootM));
    m2.decompose(pos, quat, tv);
  }
  function drawPath(x){
    const w = P.weapon, u = x.drawn;
    if(u <= DRAW.clear){ seated(u, x.root.matrixWorld, w.position, w.quaternion); return; }
    seated(DRAW.clear, x.root.matrixWorld, a, qb);
    let k = smooth(DRAW.clear, 1, u);
    if(DRAW.via){                                                              // 背中から: 体の右の外を回す
      const D = DRAW.via; aim(qa, [D[3], D[4], D[5], D[6], D[7], D[8]]); a2.set(D[0], D[1], D[2]);
      if(k < 0.45){ w.quaternion.copy(qb).slerp(qa, k / 0.45); w.position.copy(a).lerp(a2, k / 0.45); return; }
      k = (k - 0.45) / 0.55; a.copy(a2); qb.copy(qa);
    }
    b.fromArray(x.hand.b).normalize(); c.fromArray(x.hand.e).addScaledVector(b, -b.dot(d.fromArray(x.hand.e))).normalize(); d.crossVectors(c, b);
    q2.setFromRotationMatrix(m1.makeBasis(c, b, d));
    w.quaternion.copy(qb).slerp(q2, k);
    w.position.copy(a).lerp(d.fromArray(x.hand.p), k);
  }
  /* 描く直前に剣を鞘の骨へぴったり合わせるための値: 鞘の休めの剣の行列と、引き抜いた長さ(鞘から出ていれば null) */
  function seat(u = drawU){ return u <= DRAW.clear ? { rest: seatRest, slide: drawSlide(u, DRAW) } : null; }

  /* 踏み込み・沈み(05 の _poseShift)の戻りをなめらかに。v は書き換える */
  let height = null;
  function shiftStep(v, swinging, dt, base = null){                           // base = 地面からの体の高さ(足す前)。空中・回避は null
    v.z = shift.z = settleShift(shift.z, v.z, swinging, dt);
    v.y = shift.y = settleShift(shift.y, v.y, swinging, dt);
    if(base === null){ height = null; return; }
    height = height === null ? base + v.y : easeHeight(height, base + v.y, Math.max(0, Math.min(0.1, dt)));
    v.y = height - base;
  }

  /* 揺れる骨の回転。D = 親の骨の差分の行列(root 基準)、rootM = キャラクターの world。createPivotDriver.sync から 1 回ずつ */
  const root = { pos: V(), ok: false };
  let auxDt = 0, lastT = 0;
  function auxBegin(rootM, nowMs){
    auxDt = lastT ? Math.max(0, Math.min(0.05, (nowMs - lastT) / 1000)) : 0; lastT = nowMs;
    a.setFromMatrixPosition(rootM);
    root.jump = !root.ok || a.distanceTo(root.pos) > 1.2;                     // 瞬間移動・初回: 揺らさない
    root.pos.copy(a); root.ok = true;
  }
  const ax1 = V();
  function aux(name, restPos, parentD, rootM){
    if(name === 'handL' || name === 'handR'){
      const s = name.slice(-1);
      if(wristW[s] <= 0) return null;
      return { q: wrist[s], p: [ARM.shoulderX * (s === 'R' ? 1 : -1), ARM.wristY, 0] };
    }
    const A = (cfg.aux && cfg.aux[name]) || NEXT_AUX[name];
    if(!A || (name === 'sheath' && SHEATH.ride)) return null;                  // 背中の留め具: 胴に付いて動くだけ
    const S = sim[name] || (sim[name] = { x: V(), v: V(), out: { q: Q(), p: null }, hang: 0 });
    // 休めの先端の向き(裾は垂れる分を足す)
    b.fromArray(A.dir).normalize();
    let h = 0;
    if(A.fall){ m1.copy(parentD); ax1.set((A.side || 0) - (A.sideRun || 0) * lowK, -1, 0).normalize().applyQuaternion(q1.setFromRotationMatrix(m1).invert()); ax1.lerp(b, 1 - A.fall).normalize(); }   // 布の袋: 腕の向きによらず下へ垂れる
    if(A.hang && P){
      const leg = name.endsWith('L') ? P.legL : P.legR;
      h = hangAngle(leg.rotation.x, A.hang);
      if(A.knee){ const kn = name.endsWith('L') ? P.kneeL : P.kneeR; h += A.knee * Math.max(0, leg.rotation.x + kn.rotation.x - 0.35); }   // 後ろへ上げた足に裾を乗せる
      b.applyAxisAngle(AX, h);
    }
    m1.multiplyMatrices(rootM, parentD);
    c.fromArray(restPos).applyMatrix4(m1);                                     // 付け根(world)
    q1.setFromRotationMatrix(m1);
    d.copy(A.fall ? ax1 : b).applyQuaternion(q1).multiplyScalar(A.len).add(c);                // 目標の先端(world)
    if(root.jump || !S.ok){ S.x.copy(d); S.v.set(0, 0, 0); S.ok = true; S.d = (S.d || V()).copy(d); }
    if(auxDt > 0) tv.copy(d).sub(S.d).divideScalar(auxDt); else tv.set(0, 0, 0);   // 目標の速さ。ばねの減衰はこれに対して、空気の抵抗だけ world に対して効かせる
    let left = auxDt; const n = Math.max(1, Math.ceil(left * 120)), hh = left / n;
    for(let i = 1; i <= n && left > 0; i++){
      e.copy(S.d).lerp(d, i / n).sub(S.x);
      const zw = 2 * A.z * A.w;
      S.v.addScaledVector(e, A.w * A.w * hh).addScaledVector(tv, zw * hh).multiplyScalar(1 / (1 + (zw + A.drag) * hh));
      S.x.addScaledVector(S.v, hh);
    }
    S.d.copy(d);
    // 先端の向き(親の座標系)→ 休めの向きからの回転
    e.copy(S.x).sub(c); if(e.lengthSq() < 1e-8) e.copy(d).sub(c);
    e.normalize().applyQuaternion(q2.copy(q1).invert());
    q3.setFromUnitVectors(f.copy(b), e);
    const t = 2 * Math.acos(Math.min(1, Math.abs(q3.w)));
    const max = A.stowed == null ? A.max : A.stowed + (A.max - A.stowed) * drawU;
    if(t > max) q3.copy(q2.copy(I).slerp(q3, max / t));
    if(A.right != null){ const zr = 2 * Math.atan2(q3.z, q3.w); if(zr > A.right) q3.premultiply(q2.setFromAxisAngle(AZ, A.right - zr)); }   // +x の側へはこれより寄らない(腰の本を突き抜けない)
    if(A.ahead != null){ const xr = 2 * Math.atan2(q3.x, q3.w); if(xr < -A.ahead) q3.premultiply(q2.setFromAxisAngle(AX, -A.ahead - xr)); }   // 前へもこれより振れない(腰の本を持つ手の前後が入れ替わらない)
    q3.multiply(q2.setFromAxisAngle(AX, h));
    if(A.hang){                                                                 // 裾は脚の側へ入らない
      const x = 2 * Math.atan2(q3.x, q3.w), lim = 0.03;
      const bad = A.hang === 'front' ? x - lim : -x - lim;
      if(bad > 0) q3.premultiply(q2.setFromAxisAngle(AX, A.hang === 'front' ? -bad : bad));
      if(A.inner != null){                                                       // 横も、体の中心の側へは少ししか寄らない
        const sd = name.endsWith('R') ? 1 : -1, zr = 2 * Math.atan2(q3.z, q3.w) * sd;
        if(zr < -A.inner) q3.premultiply(q2.setFromAxisAngle(AZ, (-A.inner - zr) * sd));
        else if(A.outer != null && zr > A.outer) q3.premultiply(q2.setFromAxisAngle(AZ, (A.outer - zr) * sd));   // 外へも(旋回で盾の前へ出ない)
      }
    }
    S.out.q.copy(q3); S.out.p = restPos;
    S.out.pre = A.follow && sim[A.follow] ? sim[A.follow].out : null;            // 束ね髪の先: 根元の骨の揺れに乗ってから、さらに遅れて曲がる
    if(name === 'sheath'){ swingQ.copy(q3); S.out.q.slerp(tiltQ, sheathTilt(drawU) * (DRAW.tilt ?? 1)); }
    return S.out;
  }
  /* 2 本持ちの手を放す(別の武器に持ち替えた時)。手首の向きと、切り替わりの慣性を残さない */
  function releasePair(){ bkOpen = 0; bowS.handOk = bowS.hOn = false; bowS.rel = 9; wristW.L = wristW.R = 0; if(turnL) turnL.ok = turnL.on = false; if(SHEATH.ride) drawU = 0; for(const s of ['R', 'L']) pair[s].ok = pair[s].on = pair[s].pending = false; }
  function reset(){
    begin(); P = null; haveLast = false; bkOpen = 0; bowS.handOk = bowS.hOn = false; bowS.rel = 9; bowS.dPrev = 0; if(turnL) turnL.ok = turnL.on = false; drawU = 1; gripped = false; swingQ.identity(); wLast.ok = false; wOff.on = wOff.pending = false; for(const s of ['R', 'L']) pair[s].ok = pair[s].on = pair[s].pending = false; now = null; root.ok = false; key = ''; height = null; turnS = 0; shift.y = shift.z = 0; wristW.L = wristW.R = 0;
    for(const k of Object.keys(sim)) delete sim[k];
  }
  return { begin, pose, grip, gripPair, gripBow, gripStaff, gripBook, gripHands, gripShield, releasePair, seat, get gripped(){ return gripped; }, shiftStep, auxBegin, aux, reset };
}
