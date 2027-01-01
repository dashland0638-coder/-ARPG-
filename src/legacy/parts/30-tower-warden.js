  /* =========================================================
     GXR-002-7: 止刻の残響の手(決まりと値は core/tower-warden.js、DEC-106)
       近づいて薙ぐ・歯車・投げ針・秒針・止刻・段階移行・報酬は今までのボス処理(07)のまま。ここは大きい手だけを進める。
       en.wardenMove = {kind:'hand'|'dial'|'rewind', step:'tell'|'go'|'rest', t, dur, hold, n, ...}。セーブには入らない。
  ========================================================= */
  let wardenHands = null;
  const wardenFit = (p)=> currentWorldKey === 'clocktower' ? wardenInRoom(p) : {x:p.x, z:p.z};
  function showWardenHands(en, n, yaw, k, held){
    if(!n && !wardenHands) return;
    if(!wardenHands) wardenHands = makeWardenHands(WARDEN_HAND.reach);
    if(n && wardenHands.root.parent !== scene) scene.add(wardenHands.root);
    if(!n && wardenHands.root.parent) wardenHands.root.parent.remove(wardenHands.root);
    poseWardenHands(wardenHands, n, en.group.position, baseYOf(en), yaw, k, held);
  }
  /* 手をやめる(段階が変わった・崩された・倒れた・仕切り直し) */
  function dropWardenMove(en){
    if(en.wardenMove && en.special === 'rewind') en.special = null;
    en.wardenMove = null;
    showWardenHands(en, 0, 0, 0, false);
  }
  function wardenRest(en, sec){
    Object.assign(en.wardenMove, {step:'rest', t:sec, dur:sec, hold:0});
    en.postAtkRecoveryT = sec; en.postAtkDriftDir = new THREE.Vector3();
  }
  function wardenAim(en){
    const m = en.wardenMove, P = en.group.position, b = wardenBeat(m.kind, m.n, en.phase || 1);
    const to = Math.atan2(state.pos.x - P.x, state.pos.z - P.z);
    m.last = m.kind === 'dial' && m.n > WARDEN_DIAL.times;
    m.from = {x:P.x, z:P.z};
    if(m.kind === 'dial' && !m.last){ if(m.n === 1) m.base = to; m.yaw = wardenDialYaw(m.base, m.n, m.spin); }
    else m.yaw = to;
    if(m.last) m.at = {x:state.pos.x, z:state.pos.z};
    m.step = 'tell'; m.t = m.dur = b.sec; m.hold = b.hold; m.wasHeld = false;
    if(m.kind !== 'dial' || m.last || m.n === 1) en.group.rotation.y = to;
    sfx('tick', null, P);
  }
  function wardenStart(en, kind){
    en.wardenCount = (en.wardenCount || 0) + 1;
    const m = en.wardenMove = {kind, n:1, spin:Math.random() < 0.5 ? -1 : 1}, P = en.group.position;
    if(kind !== 'rewind'){
      if(kind === 'dial') clockHands.forEach(h=>{ if(h.expire !== undefined) h.expire = 0; });   // 床を掃く秒針とは重ねない
      wardenAim(en); return;
    }
    m.from = {x:P.x, z:P.z}; m.to = wardenRewindTo(P, en.rewindHistory, state.pos, wardenFit);
    m.step = 'tell'; m.t = m.dur = WARDEN_REWIND.tell;
    en.special = 'rewind'; en.specialT = m.dur;   // 姿(render/clock-figure.js)が歯車を逆へ回す
    spawnToast('⚠️ 歯車が逆回転を始めた……!');
    sfx('chime', null, P);
  }

  /* 毎フレーム(07 の updateBossAI から)。true の間は、近づいて薙ぐ処理を止める */
  function updateWardenMoves(en, dt){
    const ph = en.phase || 1;
    if(en.wardenPhase !== ph){ dropWardenMove(en); en.postAtkRecoveryT = 0;   // 隙は段階をまたがない
      en.wardenPhase = ph; en.wardenCount = 0; en.wardenWaitT = WARDEN_WAIT[ph][0]; }
    const m = en.wardenMove;
    if(!m){
      if(en.special || en.atkWindup || en.postAtkRecoveryT > 0) return updateBossSpecial(en, dt);
      en.wardenWaitT -= dt * (en.arcaneBindT > 0 ? 0.5 : 1);
      if(en.wardenWaitT > 0 || en.stunT > 0) return updateBossSpecial(en, dt);
      wardenStart(en, wardenNextMove(ph, en.wardenCount || 0));
      return true;
    }
    m.t -= dt;
    if(m.step === 'rest'){
      if(m.t <= 0){ dropWardenMove(en); en.postAtkRecoveryT = 0; en.wardenWaitT = WARDEN_WAIT[ph][1]; }
      return true;
    }
    if(m.kind === 'rewind') wardenStepRewind(en, m); else wardenStepHand(en, m);
    return true;
  }
  function wardenStepHand(en, m){
    const k = wardenFill(m), held = wardenHeld(m), two = m.kind === 'dial' && !m.last;
    showWardenHands(en, two ? 2 : 1, m.yaw, k, held);
    if(held !== m.wasHeld){ m.wasHeld = held; sfx(held ? 'chime' : 'tick', null, en.group.position); }
    if(m.t > 0) return;
    const P = en.group.position, hit = m.last ? Math.hypot(state.pos.x - m.at.x, state.pos.z - m.at.z) <= WARDEN_DIAL.radius : wardenHandHit(P, m.yaw, two, state.pos);
    if(hit) bossHitPlayer(en, Math.round(en.atk * (m.last ? WARDEN_DIAL.lastDamage : m.kind === 'dial' ? WARDEN_DIAL.damage : WARDEN_HAND.damage)));
    const at = m.last ? m.at : {x:P.x + Math.sin(m.yaw) * 5, z:P.z + Math.cos(m.yaw) * 5}, p = new THREE.Vector3(at.x, P.y, at.z);
    sfx('groundBurst', null, p); addShake(m.last ? 0.2 : 0.12);
    if(combatVfx) combatVfx.dust(p, m.last ? 3 : 1.6, null);
    if(m.kind === 'dial' ? m.last : m.n >= WARDEN_HAND.times){ wardenRest(en, m.kind === 'dial' ? WARDEN_DIAL.rest : WARDEN_HAND.rest); return; }   // 針は床に刺さったまま
    m.n++; wardenAim(en);
  }
  function wardenStepRewind(en, m){
    const P = en.group.position;
    en.specialT = m.t;
    if(m.step === 'tell'){
      if(m.t <= 0){ m.step = 'go'; m.t = m.dur = WARDEN_REWIND.go; towerBossEcho(en, m.from); }   // 元の場所に残像が残り、少し後に弾ける
      return;
    }
    const k = Math.min(1, 1 - m.t / m.dur);
    P.x = m.from.x + (m.to.x - m.from.x) * k; P.z = m.from.z + (m.to.z - m.from.z) * k;
    if(m.t > 0) return;
    resolveWallCollisions(P);
    en.special = null; en.rewindHistory = [];
    if(Math.hypot(state.pos.x - m.to.x, state.pos.z - m.to.z) <= WARDEN_REWIND.radius){   // 先回りしていた
      wardenRest(en, WARDEN_REWIND.caught);
      if(!en.knockedDown) applyStaggerResult(en, WARDEN_REWIND.posture);
      paySkillReward('push', P, en);
      sfx('punishHit', {weight:2}); addShake(0.16);
      return;
    }
    const top = en.phase > 1 ? Math.ceil(en.hpMax * WARDEN_PHASE_HP[en.phase - 2]) - 1 : en.hpMax;
    en.hp = Math.max(en.hp, Math.min(top, en.hp + Math.round(en.hpMax * WARDEN_REWIND.heal)));
    spawnToast('🕰️ 止刻の残響が時を巻き戻した');
    sfx('chime', null, P);
    wardenRest(en, WARDEN_REWIND.rest);
  }
