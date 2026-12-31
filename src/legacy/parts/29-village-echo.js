  /* =========================================================
     GXR-002-7: 村の残響の手(決まりと値は core/echo-rhythm.js)
       近づいて薙ぐ・段階移行・報酬は今までのボス処理(07 の updateBossAI)のまま。ここは大きい手だけを進める。
       en.echoMove = {kind:'mirror'|'flow'|'chain', step:'sink'|'tell'|'go'|'rest', t, dur, ...}。セーブには入らない。
  ========================================================= */
  const echoRoomOf = ()=> currentWorldKey === 'duskvillage';
  const echoFit = (p)=> echoRoomOf() ? echoInRoom(p) : {x:p.x, z:p.z};
  function echoClones(en){ return (en.mirrorClones || []).filter(c=> !c.dead); }
  /* 手をやめる(段階が変わった・崩された・仕切り直し) */
  function dropEchoMove(en){
    const m = en.echoMove;
    en.echoMove = null;
    if(!m) return;
    en.group.position.y = baseYOf(en);
    echoReleaseClones(en);
  }
  function echoReleaseClones(en){
    echoClones(en).forEach(c=>{
      if(!c.echoHeld) return;
      c.echoHeld = false; c.mirrorState = 'chase'; c.mirrorT = 0; c.mirrorAtkCD = 1.5; c.group.position.y = baseYOf(en);
    });
  }
  function echoRest(en, sec){
    en.echoMove = Object.assign(en.echoMove, {step:'rest', t:sec, dur:sec});
    en.postAtkRecoveryT = sec; en.postAtkDriftDir = new THREE.Vector3();
    en.group.position.y = baseYOf(en);
    echoReleaseClones(en);
  }
  /* 振りかぶりの進み具合(姿勢)。null = 振りかぶっていない */
  function echoMoveWind(en){ const m = en.echoMove; return m && m.step === 'tell' ? 1 - Math.max(0, m.t) / m.dur : null; }
  function echoFace(en, x, z){ const P = en.group.position; if(Math.hypot(x - P.x, z - P.z) > 0.05) en.group.rotation.y = Math.atan2(x - P.x, z - P.z); }

  function echoStart(en, kind){
    en.echoCount = (en.echoCount || 0) + 1;
    en.echoMove = {kind, n:1, spots:[]};
    if(kind === 'mirror'){ Object.assign(en.echoMove, {step:'sink', t:ECHO_MIRROR.sink, dur:ECHO_MIRROR.sink}); sfx('dodge', null, en.group.position); }
    else if(kind === 'flow') echoAimFlow(en, ECHO_FLOW.tell);
    else echoAimChain(en, ECHO_CHAIN.tell);
  }
  function echoAimFlow(en, sec){
    const m = en.echoMove;
    m.line = echoFlowLine(en.group.position, state.pos, echoRoomOf());
    m.step = 'tell'; m.t = m.dur = sec; m.hit = false;
    en.group.rotation.y = m.line.yaw;
    sfx('bossSwing', null, en.group.position);
  }
  function echoAimChain(en, sec){
    const m = en.echoMove, P = en.group.position, at = echoFit(state.pos);
    const dx = at.x - P.x, dz = at.z - P.z, d = Math.hypot(dx, dz) || 1, go = Math.max(0, d - 2.2);   // 腕の届く手前まで
    m.x = at.x; m.z = at.z; m.from = {x:P.x, z:P.z}; m.to = {x:P.x + dx / d * go, z:P.z + dz / d * go};
    m.step = 'tell'; m.t = m.dur = sec;
    m.spots.push({x:at.x, z:at.z, facing:Math.atan2(dx, dz), kind:'operate'});
    echoFace(en, at.x, at.z);
  }
  /* 水から 3 つ立つ。分身が足りなければここで足す */
  function echoRise(en){
    const m = en.echoMove, c = {x:state.pos.x, z:state.pos.z}, P = en.group.position;
    const toBody = Math.atan2(P.x - c.x, P.z - c.z);
    const s = lordVeilSpots(c, toBody, echoRoomOf() ? ECHO_HOME : c, ECHO_MIRROR.room, Math.floor(Math.random() * 3) % 3, Math.random() < 0.5);
    while(echoClones(en).length < s.turns.length) spawnBossMirrorClone(en, Math.random() * Math.PI * 2);
    m.look = {x:c.x + Math.sin(toBody) * 4.3, z:c.z + Math.cos(toBody) * 4.3};
    const real = s.real;
    P.x = real.x; P.z = real.z; resolveWallCollisions(P);
    m.x = P.x; m.z = P.z;
    echoFace(en, c.x, c.z);
    echoClones(en).forEach((k, i)=>{
      if(i >= s.turns.length){ dispelMirrorClone(k); return; }
      const at = lordFakeAt(c, real, s.turns[i]);
      k.group.position.x = at.x; k.group.position.z = at.z; resolveWallCollisions(k.group.position);
      k.group.rotation.y = Math.atan2(c.x - at.x, c.z - at.z);
      k.echoHeld = true;
    });
    m.step = 'tell'; m.t = m.dur = ECHO_MIRROR.tell; m.rippleT = 0;
    sfx('bossWake', null, P);
  }
  /* 分身は、ボスが映る手の間だけ動きをそろえる(07 の updateMirrorShadeAI から)。攻撃はしない */
  function holdEchoClone(c, boss){
    const m = boss.echoMove;
    if(!m || m.kind !== 'mirror' || m.step === 'rest'){ if(c.echoHeld) echoReleaseClones(boss); return false; }
    if(m.step === 'sink') c.echoHeld = true;
    c.group.position.y = boss.group.position.y;
    c.mirrorState = m.step === 'tell' ? 'windup' : 'chase'; c.mirrorT = m.t; c.mirrorWindupDur = m.dur; c.mirrorDepth = 1;
    return true;
  }
  /* 沈んで消え、立ち上がる高さ */
  function echoDepth(en){
    const m = en.echoMove;
    const k = m.step === 'sink' ? 1 - Math.max(0, m.t) / m.dur : Math.max(0, 1 - (m.dur - m.t) / 0.3);
    en.group.position.y = baseYOf(en) - ECHO_MIRROR.depth * k * k;
  }
  /* 振る前の本物を斬った(07 の dealDamageToEnemy から) */
  function echoCounter(en){
    const m = en.echoMove;
    if(!m || m.kind !== 'mirror' || m.step !== 'tell') return;
    echoClones(en).forEach(dispelMirrorClone);
    echoRest(en, ECHO_MIRROR.counterRest);
    if(!en.knockedDown) applyStaggerResult(en, ECHO_MIRROR.counterPosture);
    paySkillReward('push', en.group.position, en);
    sfx('punishHit', {weight:2}); addShake(0.16);
  }

  /* 毎フレーム(07 の updateBossAI から)。true の間は、近づいて薙ぐ処理を止める */
  function updateDuskEchoMoves(en, dt){
    const ph = en.phase || 1;
    if(en.echoPhase !== ph){ dropEchoMove(en); en.postAtkRecoveryT = 0;   // 隙は段階をまたがない(残すと、次の段階も深く入り続けて一瞬で終わる)
      en.echoPhase = ph; en.echoCount = 0; en.echoWaitT = ECHO_WAIT[ph][0]; }
    updateBossBark(en, en.hp / en.hpMax);
    const m = en.echoMove, P = en.group.position;
    if(!m){
      if(en.atkWindup || en.postAtkRecoveryT > 0) return false;
      en.echoWaitT -= dt * (en.arcaneBindT > 0 ? 0.5 : 1);
      if(en.echoWaitT > 0 || en.stunT > 0) return false;
      echoStart(en, echoNextMove(ph, en.echoCount || 0));
      return true;
    }
    m.t -= dt;
    if(m.step === 'rest'){
      if(m.spots.length && m.kind === 'chain') echoReplay(en, m);
      if(m.t <= 0){ en.echoMove = null; en.postAtkRecoveryT = 0; en.echoWaitT = ECHO_WAIT[ph][1]; }
      return true;
    }
    if(m.kind === 'mirror') echoStepMirror(en, m, dt);
    else if(m.kind === 'flow') echoStepFlow(en, m);
    else echoStepChain(en, m);
    return true;
  }
  function echoStepMirror(en, m, dt){
    const P = en.group.position;
    echoDepth(en);
    if(m.step === 'sink'){ if(m.t <= 0) echoRise(en); return; }
    const lamp = state.observeLightT > 0 && observeReaches(state.pos.distanceTo(P));
    if(lamp && m.dur - m.t > ECHO_MIRROR.lamp) echoClones(en).forEach(dispelMirrorClone);   // 灯の下では、写しは立っていられない
    m.rippleT -= dt;
    if(m.rippleT <= 0 && echoRoomOf()){   // 水が波立つのは本物の足元だけ
      m.rippleT = 0.3;
      const y = floorYForMarks(P.x, P.z, null);
      const n = duskRipples.length;
      spawnDuskRipple(P.x, P.z, 3.4, true, y != null ? y + OBSERVE_CUE.rippleLift + 0.06 : undefined);
      const r = duskRipples[n];   // 戦いながら見分けられる明るさにする(既定の波紋は薄い)
      if(r){ r.mat.color.setHex(0x9fe8ff); r.base = r.mat.opacity = 0.95; r.mat.blending = THREE.AdditiveBlending; r.life = 0.8; }
    }
    if(m.t > 0) return;
    if(Math.hypot(state.pos.x - P.x, state.pos.z - P.z) <= ECHO_MIRROR.reach) bossHitPlayer(en, Math.round(en.atk * ECHO_MIRROR.damage));
    echoImpact(en, P, ECHO_MIRROR.reach);
    echoRest(en, ECHO_MIRROR.rest);
  }
  function echoStepFlow(en, m){
    const P = en.group.position, L = m.line;
    if(m.step === 'tell'){
      if(m.t <= 0){ m.step = 'go'; m.t = m.dur = ECHO_FLOW.sec; sfx('dodge', null, P); }
      return;
    }
    const k = Math.min(1, 1 - m.t / m.dur);
    P.x = L.x + (L.ex - L.x) * k; P.z = L.z + (L.ez - L.z) * k;
    const along = (state.pos.x - L.x) * Math.sin(L.yaw) + (state.pos.z - L.z) * Math.cos(L.yaw);
    if(!m.hit && along <= L.len * k + 0.6 && echoOnLine(L, state.pos)){ m.hit = true; bossHitPlayer(en, Math.round(en.atk * ECHO_FLOW.damage)); addShake(0.14); }
    if(m.t > 0) return;
    if(echoRoomOf()) spawnDuskRipple(P.x, P.z, 2.2);
    if(m.n < ECHO_FLOW.times){ m.n++; echoAimFlow(en, ECHO_FLOW.again); } else echoRest(en, ECHO_FLOW.rest);
  }
  function echoStepChain(en, m){
    const P = en.group.position, k = Math.max(0, Math.min(1, 1 - m.t / ECHO_CHAIN.slide));
    P.x = m.from.x + (m.to.x - m.from.x) * k; P.z = m.from.z + (m.to.z - m.from.z) * k;
    if(m.t > 0) return;
    if(Math.hypot(state.pos.x - m.x, state.pos.z - m.z) <= ECHO_CHAIN.radius) bossHitPlayer(en, Math.round(en.atk * ECHO_CHAIN.damage));
    echoImpact(en, m, ECHO_CHAIN.radius);
    if(m.n < ECHO_CHAIN.times){ m.n++; echoAimChain(en, ECHO_CHAIN.again); } else { m.replay = 0; echoRest(en, ECHO_CHAIN.rest); }
  }
  /* 叩いた 3 か所を、同じ順に残響がなぞる(輪が満ちると当たる。水門守と同じ残響) */
  function echoReplay(en, m){
    if(m.replay >= m.spots.length || m.dur - m.t < ECHO_CHAIN.echoFirst + m.replay * ECHO_CHAIN.echoGap) return;
    spawnKeeperEcho(en, m.spots[m.replay++], {scale: DUSK_BOSS_ECHO_SCALE, source: BOSS_ECHO_SOURCE});
  }
  function echoImpact(en, at, r){
    const p = new THREE.Vector3(at.x, en.group.position.y, at.z);
    sfx('groundBurst', null, p); addShake(0.14);
    if(combatVfx) combatVfx.dust(p, r * 0.8, null);
    if(echoRoomOf()) spawnDuskRipple(p.x, p.z, r * 0.8);
  }
