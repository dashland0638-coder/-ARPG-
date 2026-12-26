  /* =========================================================
     HAWKEYE-HAWK-001: 鷹の目の鷹(決まりと値は core/hawk.js、姿は render/hawk.js)
       ・見た目: 武器を納めて立つ・歩く・話す間は左腕(今までの姿では肩)、武器を抜く・走る・跳ぶと飛んで主人公の上を回る
       ・スキル 2「鷹襲」と必殺技の追撃。ダメージは dealDamageToEnemy を通す(新しい経路は作らない)
       ・印は敵の en.hawkMarkT(秒)。セーブには入らない
  ========================================================= */
  var HK = null;   // var: 先に走る部品から見られる(TDZ を避ける)
  const _hkA = new THREE.Vector3(), _hkB = new THREE.Vector3(), _hkC = new THREE.Vector3(), _hkP = new THREE.Vector3(), _hkM = new THREE.Matrix4(), _hkQ = new THREE.Quaternion(), _hkUp = new THREE.Vector3(0, 1, 0);
  const HAWK_COLOR = 0xffb45a, HAWK_STAND = 0.30, HAWK_FIST = 0.040, HAWK_LOOK = -1.05;   // STAND: 止まった時の、足から胴の中ほどまで(m)
  function hawkOn(){ return !!(state.job === 'hawkEye' && player && state.classDef); }

  /* 今の主人公の姿に合った鷹を用意する。新しい姿の GLB が出てから組み替える */
  function hawkView(){
    const ad = player.userData.costume, glb = ad && ad.mode === COSTUME_MAIN && ad.inst && ad.inst.extra && ad.inst.extra.hawk_body ? ad : null;
    if(HK && HK.owner === player && HK.glb === glb) return HK;
    const old = HK; dropHawk(true);
    const E = glb && glb.inst.extra;
    const H = createHawk(E ? { perched: E.hawk_perched, body: E.hawk_body, wing: E.hawk_wing, tip: E.hawk_tip } : null, glb ? (o)=> finishHawkPart(glb, o) : null);
    HK = { owner: player, glb, H, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ang: 0, t: 0, sit: true, settle: 1, off: new THREE.Vector3(), wait: 0, beat: 0, amp: 0, fold: 0, bank: 0,
           dive: null, chain: null, scout: null, last: state.pos.clone(), marks: old ? old.marks : new Map() };
    if(old){ HK.p.copy(old.p); HK.v.copy(old.v); HK.q.copy(old.q); HK.sit = old.sit; HK.settle = old.settle; HK.off.copy(old.off); HK.dive = old.dive; HK.chain = old.chain; HK.scout = old.scout; HK.ang = old.ang; }
    else HK.p.copy(state.pos).y += 1.9;
    scene.add(HK.H.root);
    return HK;
  }
  function finishHawkPart(ad, o){
    const shell = costumeShellGeometry(o);
    o.traverse(m => { if(m.isMesh){ m.castShadow = true; m.receiveShadow = false; m.userData.costumeWeapon = m.userData.costumeShared = true; } });
    addOutline(o, ad.P.outlineOpts || { always: true });
    o.traverse(m => {
      if(m.userData.outlineKind === 'dark' && m.material.uniforms && ad.def.outline){
        if(!ad.hawkLine){ ad.hawkLine = m.material.clone(); ad.hawkLine.uniforms.uWidth.value *= ad.def.outline; }
        m.material = ad.hawkLine;
      }
      if(shell && m.userData.isOutline) m.geometry = shell;
    });
  }
  function dropHawk(keepMarks){
    if(!HK) return;
    HK.H.dispose(); if(HK.glb && HK.glb.hawkLine){ HK.glb.hawkLine.dispose(); HK.glb.hawkLine = null; }
    if(!keepMarks) clearHawkMarks();
    const a = playerMixerParts && playerMixerParts.jobDecorAnim; if(a && a.hawk) a.hawk.visible = true;
    HK = null;
  }

  /* ---- 印 ---- */
  function markPrey(en, t){
    if(!HK || en.dead) return;
    en.hawkMarkT = Math.max(en.hawkMarkT || 0, t || HAWK_MARK.time);
    if(HK.marks.has(en)) return;
    // 背丈の分かる敵はそれを使う(骨で曲がる姿は、箱を測ると頂点を全部計算する上に高さもずれる)
    const h = en.sizeH ? en.sizeH * en.group.scale.y : en.figure ? 3.6 : new THREE.Box3().setFromObject(en.group).max.y - en.group.position.y;
    const m = createHawkMark(HAWK_COLOR);
    m.y = Math.max(1.2, Math.min(4.6, h || 2)) + 0.34; m.age = 0;
    scene.add(m.root); HK.marks.set(en, m);
  }
  function unmarkPrey(en){ const m = HK && HK.marks.get(en); if(m){ m.dispose(); HK.marks.delete(en); } en.hawkMarkT = 0; }
  function clearHawkMarks(){ if(HK) Array.from(HK.marks.keys()).forEach(unmarkPrey); }
  function updateHawkMarks(dt){
    HK.marks.forEach((m, en)=>{
      en.hawkMarkT -= dt; m.age += dt;
      if(en.dead || en.hawkMarkT <= 0 || !en.group.parent){ unmarkPrey(en); return; }
      const inK = Math.min(1, m.age / 0.18), p = en.group.position;
      m.root.visible = en.group.visible && !en.offFloor && !en.dormant;
      m.root.position.set(p.x, p.y + m.y, p.z); m.root.quaternion.copy(camera.quaternion);
      m.root.scale.setScalar(1 + 1.1*(1 - inK)*(1 - inK));
      m.mat.opacity = 0.9 * inK * (en.hawkMarkT < 1.2 ? 0.45 + 0.45*Math.cos(en.hawkMarkT*16) : 1);
    });
  }
  /* 印の付いた敵への矢の倍率(dealDamageToEnemy から) */
  function hawkMarkMul(en, opts){ return state.job === 'hawkEye' && en.hawkMarkT > 0 && !opts.hawk ? HAWK_MARK.mul : 1; }

  /* ---- 鷹襲 ---- */
  function hawkCanHit(en){ return !en.dead && !en.dormant && !!en.group.parent && isBossAccessible(en) && Math.abs(en.group.position.y - state.pos.y) < 3; }
  function hawkPreyList(range){
    return enemies.filter(en => hawkCanHit(en)
      && en.group.position.distanceTo(state.pos) < range && hasLineOfSight(state.pos, en.group.position))
      .map(en => ({ x: en.group.position.x, z: en.group.position.z, marked: en.hawkMarkT > 0, ref: en }));
  }
  function castHawkDive(dmg, fwd, def){
    if(!hawkOn()) return;
    hawkView();
    const prey = pickPrey(state.pos.x, state.pos.z, state.facing, hawkPreyList(def.range), def);
    let at = null;
    if(!prey){ at = state.pos.clone().addScaledVector(fwd, bowUltLength(state.facing, def.ahead)); at.y += 0.7; }
    sfx('hawkCall');
    startDive(prey ? prey.ref : null, at, 0.10, (p)=>{
      const area = def.area * rankArea('skill2'); let hit = 0;
      enemies.forEach(en=>{
        if(!hawkCanHit(en)) return;
        const e = en.group.position;
        if(Math.hypot(e.x - p.x, e.z - p.z) > area + (en.hitRadius || 0.35)) return;
        if(!(prey && prey.ref === en) && !hasLineOfSight(state.pos, e)) return;
        hit++; dealDamageToEnemy(en, dmg, false, { staggerMul: def.staggerMul, hawk: true });
        if(HK) markPrey(en);
      });
      hawkImpact(p, hit ? 1 : 0.6);
    });
  }
  function hawkImpact(p, power){
    sfx('hawkStrike'); if(power >= 1) addShake(0.08);
    if(combatVfx) combatVfx.pierce({ x: p.x, y: p.y, z: p.z }, { x: Math.sin(HK ? HK.yaw || 0 : 0), z: Math.cos(HK ? HK.yaw || 0 : 0) }, HAWK_COLOR, 0.8 * power);
  }
  function startDive(en, at, delay, hit){
    const K = HK; if(K.dive && K.dive.quick && K.chain) K.chain.i--;   // 追撃の途中で鷹襲: 襲い損ねた敵は、その後でもう一度
    if(K.sit){ K.sit = false; K.v.set(0, 2.5, 0); }
    K.dive = { en, at, wait: delay, a: null, t: 0, T: 0, hit };
  }

  /* ---- 必殺技(23-bow-ult.js から) ---- */
  function hawkUltBegin(){ if(!hawkOn()) return; hawkView(); HK.scout = { yaw: state.facing, d: 5, list: [], was: new Map() }; HK.sit = false; sfx('hawkCall'); }
  function hawkUltAim(ult, len){
    if(hawkOn() && !(HK && HK.scout)) hawkUltBegin();   // 引いたまま会話などで鷹だけ戻った後
    const S = HK && HK.scout; if(!S) return;
    S.yaw = state.facing; S.list = S.list.filter(en => !en.dead); S.list.forEach(en => { if(en.hawkMarkT > 0) en.hawkMarkT = HAWK_MARK.time; });   // 引いている間は切れない
    const want = ultMarks(state.ultAimT);
    if(S.list.length < want && state.ultAimT >= (S.next || 0)){
      S.next = state.ultAimT + 0.08;   // 敵が足りない時に毎フレーム探さない
      let best = null, bd = Infinity;
      hawkPreyList(len + 1).forEach(t=>{
        if(S.list.includes(t.ref)) return;
        const d = shotReach(state.pos.x, state.pos.z, state.facing, t.x, t.z, len, HAWK_ULT.side*2, t.ref.hitRadius || 0.35);
        if(d !== null && d < bd){ bd = d; best = t.ref; }
      });
      if(best){ S.list.push(best); S.was.set(best, best.hawkMarkT || 0); markPrey(best, HAWK_MARK.time); S.d = Math.max(3, Math.min(12, bd)); sfx('hawkMark', S.list.length); }
    }
  }
  /* 放した。矢が通り過ぎてから、印の敵を順に襲う */
  function hawkUltFire(){
    const S = HK && HK.scout; if(!S) return;
    HK.scout = null;
    if(S.list.length) HK.chain = { list: S.list, wait: 0.32, i: 0, dmg: 0 };
  }
  function hawkUltCancel(){ const S = HK && HK.scout; if(!S) return; HK.scout = null; S.list.forEach(en => { if(S.was.get(en) > 0) en.hawkMarkT = S.was.get(en); else unmarkPrey(en); }); }   // 鷹襲で付いていた印は戻す
  function hawkUltDamage(dmg){ if(HK && HK.chain) HK.chain.dmg = dmg; }

  /* 会話・演出・倒れた時: 当たりの残った動きを捨てる(鷹は飛んで戻る) */
  function calmHawk(){ if(!HK) return; HK.dive = HK.chain = null; hawkUltCancel(); }

  /* ---- 毎フレーム ---- */
  function hawkPerchFree(){ return HK && !HK.sit ? Math.min(1 - HK.settle, 2 * (1 - (HK.landing || 0))) : 0; }   // 腕に居ない間、左腕を下ろす割合
  function hawkPerchPoint(out){
    const L = HK.glb && motionNext();
    if(L){                                                                     // 左の拳の上。手首の先は骨の差分(motion-next の aux)で曲がるので、同じ計算で手のひらを求める
      player.updateMatrixWorld(true); const b = HK.glb.P.elbowR, h = L.aux('handR');
      _hkQ.setFromRotationMatrix(b.matrixWorld); if(h) _hkQ.multiply(h.q);
      return out.set(0, -HAWKEYE_ARM.fore, 0).applyMatrix4(b.matrixWorld).add(_hkP.fromArray(HAWKEYE_ARM.palm).applyQuaternion(_hkQ)).addScaledVector(_hkUp, HAWK_FIST);
    }
    const a = playerMixerParts.jobDecorAnim && playerMixerParts.jobDecorAnim.hawk;
    if(a && !HK.glb) return a.getWorldPosition(out);
    return null;
  }
  function updateHawk(dt){
    if(!hawkOn()){ if(HK) dropHawk(); return; }
    const K = hawkView(); K.t += dt;
    if(state.dialogueActive || state.hp <= 0) calmHawk();
    updateHawkMarks(dt);
    const talk = !!state.dialogueActive, run = vr2G.g ? vr2G.g.run * gaitMoveK : 0;
    /* 止まり木 = 前のコマで描いた時の腕(ここではまだ、このコマの腕の動きが乗っていない)+ 体の進んだ分 */
    const perch = K.perch ? _hkC.copy(K.perch).add(state.pos).sub(K.last) : hawkPerchPoint(_hkC), aloft = !perch || hawkAloft({ stow: state.usingAltWeapon ? 1 : weaponBlend(state.weapon), run, air: !state.grounded || state.dodging,
      busy: !!(K.dive || K.chain || K.scout || (!talk && (state.swinging || state.skillCharging || (state.combatStanceT || 0) > 0))), talk });
    K.wait = aloft ? 0 : K.wait + dt;
    const jump = _hkB.copy(state.pos).sub(K.last).length(); if(jump > 6){ K.p.add(_hkB); if(perch && !aloft) K.sit = true; }   // 場所の移動: 一緒に移る
    const pv = dt > 0 && jump <= 6 ? _hkB.divideScalar(dt).clone() : new THREE.Vector3(); K.last.copy(state.pos);
    K.landing = 0;
    // settle 0..1 = 翼を広げた姿 → 腕の上でたたんだ姿。飛び立つ時は逆に短く
    K.settle = Math.max(0, Math.min(1, (K.settle || 0) + (K.sit && !aloft ? dt / 0.30 : -dt / 0.16)));
    if(K.sit){
      if(!aloft){ K.p.copy(perch).y += HAWK_STAND; K.v.set(0, 0, 0); K.fold = 0; K.amp *= Math.exp(-dt * 6); K.beat += dt * 12; return; }
      K.sit = false; K.v.copy(pv).y += 4.4; K.beat = 1.2; K.free = 0.32;
      if(perch){ const ox = perch.x - state.pos.x, oz = perch.z - state.pos.z, l = Math.hypot(ox, oz) || 1; K.v.x += 1.6 * ox / l; K.v.z += 1.6 * oz / l; }   // 腕の側へ、体から離れて上がる(顔の前を通らない)
      K.p.copy(perch || K.p); if(perch) K.p.y += HAWK_STAND; K.ang = visualFacing + 1.2; K.amp = 1;
    }
    if(K.chain && !K.dive){
      const C = K.chain; C.wait -= dt;
      if(C.wait <= 0 && !state.ultShot){
        let en = null; while(C.i < C.list.length && !en){ const e = C.list[C.i++]; if(hawkCanHit(e) && hasLineOfSight(state.pos, e.group.position)) en = e; else unmarkPrey(e); }
        if(!en) K.chain = null;
        else { C.wait = HAWK_ULT.gap; startDive(en, null, 0, (p)=>{ if(hawkCanHit(en)){ dealDamageToEnemy(en, C.dmg, false, { staggerMul: 1.4, hawk: true, ultGauge: 0 }); hawkImpact(p, 1); } if(HK) unmarkPrey(en); }); K.dive.quick = true; }
      }
    }
    const D = K.dive; let want = 0;
    _hkB.copy(K.p);
    if(D && (D.wait -= dt) <= 0){
      const e = D.en && !D.en.dead && D.en.group.parent ? D.en.group.position : null;
      const to = D.at = e ? new THREE.Vector3(e.x, e.y + 1.15, e.z) : (D.at || K.p.clone());
      if(!D.a){ D.a = K.p.toArray(); D.T = D.quick ? Math.min(0.24, diveTime(to.distanceTo(K.p))) : diveTime(to.distanceTo(K.p)); }
      D.t += dt; const u = Math.min(1, D.t / D.T);
      K.p.fromArray(divePoint(D.a, [to.x, to.y, to.z], u)); want = Math.min(1, u * 2.2);
      if(dt > 0) K.v.copy(K.p).sub(_hkB).divideScalar(dt).clampLength(0, 34);
      if(u >= 1){
        K.dive = null; K.yaw = Math.atan2(K.v.x, K.v.z); K.v.set(K.v.x*0.35, 6.5, K.v.z*0.35); K.ang = Math.atan2(K.p.x - state.pos.x, K.p.z - state.pos.z);
        D.hit(K.p);
        if(!HK || HK !== K) return;
      }
    } else {
      // 輪・着地へ、ばねで寄る
      const land = !aloft && K.wait > 0.35 && perch, S = K.scout;
      K.ang += dt * ORBIT.w;
      if(land) _hkA.copy(perch).y += HAWK_STAND + 0.45 * Math.min(1, Math.hypot(perch.x - K.p.x, perch.z - K.p.z) / 0.6);   // 上から降りる(腕を抜けない)
      else { const o = orbitPoint(K.ang, K.t, S && { yaw: S.yaw, d: S.d }); _hkA.set(state.pos.x + o[0], state.pos.y + o[1], state.pos.z + o[2]); }
      K.free = Math.max(0, (K.free || 0) - dt);
      const w = land ? 7.5 : (S ? 5.5 : 4.2) * (1 - 0.9 * Math.min(1, K.free / 0.2)), n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      const tv = land ? pv : pv.add(new THREE.Vector3(Math.cos(K.ang), 0, -Math.sin(K.ang)).multiplyScalar(ORBIT.r * ORBIT.w));
      for(let i=0;i<n;i++){ K.v.addScaledVector(_hkA.clone().sub(K.p), w*w*h).addScaledVector(K.v.clone().sub(tv), -2*w*0.95*h).clampLength(0, 22); K.p.addScaledVector(K.v, h); }
      const near = perch ? Math.hypot(K.p.x - perch.x, K.p.y - perch.y - HAWK_STAND, K.p.z - perch.z) : 9;
      if(land){ K.landing = Math.max(0, 1 - near / 1.2); if(near < 0.16 || K.wait > 2.2){ K.sit = true; K.off.copy(K.p).sub(perch).y -= HAWK_STAND; return; } }
      const lift = Math.max(0, Math.min(1, (K.v.y + 0.4) / 2.2)), burst = Math.max(0, Math.sin(K.t * 1.1));   // 輪の間は、羽ばたきと滑空が交じる
      const amp = land ? 0.9 : Math.max(lift, 0.18 + 0.62 * burst * burst, Math.min(1, K.v.length() / 9));
      K.amp += (amp - K.amp) * (1 - Math.exp(-dt * 7));
    }
    want = Math.max(want, 0.45 * K.landing);   // 降りる間は羽をすぼめる(顔にかからない)
    K.fold += (want - K.fold) * (1 - Math.exp(-dt * (want > K.fold ? 16 : 9)));
    K.beat += dt * (9 + 9 * K.amp);
    // 向き: 進む向き。曲がる側へ傾く
    const sp = Math.hypot(K.v.x, K.v.z);
    if(sp > 0.4 || K.dive){
      const y0 = K.yaw === undefined ? Math.atan2(K.v.x, K.v.z) : K.yaw, y1 = turnTowardAngle(y0, Math.atan2(K.v.x, K.v.z), (K.dive ? 30 : 8) * dt);
      const rate = dt > 0 ? angleDiff(y0, y1) / dt : 0;
      K.bank += (Math.max(-0.9, Math.min(0.9, -rate * 0.22)) - K.bank) * (1 - Math.exp(-dt * 6)); K.yaw = y1;
    }
    const pitch = Math.max(-1.25, Math.min(0.75, -Math.atan2(K.v.y, Math.max(sp, K.dive ? 0.5 : 2.5)))) * (K.dive ? 1 : 0.6);
    _hkQ.setFromEuler(new THREE.Euler(K.landing ? pitch * (1 - K.landing) - 0.75 * K.landing : pitch, K.yaw || 0, K.dive ? 0 : K.bank, 'YXZ'));
    K.q.slerp(_hkQ, 1 - Math.exp(-dt * (K.dive ? 30 : 12)));
  }
  /* 描く直前(骨が決まった後)に置く。腕に止まっている間は、その時の腕に合わせる */
  function placeHawk(){
    if(!HK || !HK.H.root.parent) return;
    const K = HK, a = playerMixerParts.jobDecorAnim, old = a && a.hawk;
    const hidden = !hawkOn() || !player.visible || (K.owner !== player);
    const at = K.owner === player && hawkOn() ? hawkPerchPoint(_hkA) : null; K.perch = at ? (K.perch || new THREE.Vector3()).copy(at) : null;
    const sit = K.sit && K.H.canSit && K.settle >= 0.85, e = K.settle * K.settle * (3 - 2 * K.settle);
    K.H.root.visible = !hidden && (K.H.canSit || !K.sit);
    if(old) old.visible = !K.glb && K.sit;
    if(!K.H.root.visible) return;
    if(sit){
      if(at) K.p.copy(at);
      const look = 0.10 * Math.sin(K.t * 0.7) + 0.05 * Math.sin(K.t * 2.3);
      K.H.root.quaternion.setFromEuler(new THREE.Euler(0.10 + 0.02 * Math.sin(K.t * 1.75), visualFacing + HAWK_LOOK + look * 0.4, 0, 'YXZ')); K.q.copy(K.H.root.quaternion); K.yaw = visualFacing;
      K.H.root.scale.setScalar(1.12);
    } else {                                                                   // 飛ぶ姿。腕の近くでは、体を起こして翼をたたむ(settle)
      K.H.root.quaternion.copy(K.q); if(e > 0) K.H.root.quaternion.slerp(_hkQ.setFromEuler(new THREE.Euler(-1.16, visualFacing + HAWK_LOOK, 0, 'YXZ')), e);
      K.H.root.scale.setScalar(1.2 - 0.08 * e);
      if(K.sit && at) K.p.copy(at).addScaledVector(K.off, 1 - e).y += HAWK_STAND;
    }
    K.H.root.position.copy(K.p);
    K.H.pose({ sit, fold: Math.max(K.fold, e), close: e, beat: K.beat, amp: K.amp });
  }
