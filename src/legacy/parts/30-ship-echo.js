  /* =========================================================
     GXR-009-1 幽霊船のループの幻影。台本は core/ship-echo.js、判断は DEC-102。

     本物の支援(guestCompanion)とは別の体で、見た目だけ。当たり・AI・敵の狙い・保存を持たず、
     gsFlags・gsEvents・state には一切書かない。読むのは「どの部屋か」「場面が済んだか」だけ。
     本物の足元にだけ輪を出すので、見失わない */
  const SHIP_ECHO_READY = {xQuarters:'wrongA', xMess:'wrongB', xBilge:'wrongD'};

  function shipEchoNew(){
    return {figs:{}, on:false, who:null, room:null, spent:false, track:[], pos:new THREE.Vector3(), clock:0, selfT:0,
            walkT:0, stillT:0, stepQ:0, stepT:0, lastX:0, lastZ:0, nooks:{}, ring:null};
  }
  function clearShipEcho(){
    if(!shipEcho) return;
    Object.values(shipEcho.figs).forEach(f=>{
      if(!f) return;
      scene.remove(f.group);
      disposePlayerPartTree(f.group, f.fig.parts);
      Object.values(f.fig.parts.roleMats || {}).forEach(m=> m && m.dispose && m.dispose());
    });
    if(shipEcho.ring){ scene.remove(shipEcho.ring); shipEcho.ring.geometry.dispose(); shipEcho.ring.material.dispose(); }
    shipEcho = null;
  }
  /* 体は要る段階になってから 1 度だけ作る(会話の間に作るので、引っかかりが見えない) */
  function shipEchoFigure(who){
    if(who in shipEcho.figs) return shipEcho.figs[who];
    const key = who === 'self' ? (state.job ? null : state.classDef && state.classDef.key) : (guestCompanion && guestCompanion.classKey);
    let f = null;
    if(key){
      f = buildGuestCompanion(key);
      if(f && !f.fig){ scene.remove(f.group); f = null; }   // 簡易な姿では「同じ人」に見えないので出さない
      if(f){ f.echo = true; f.group.visible = false; }
    }
    return (shipEcho.figs[who] = f);
  }
  function shipEchoVanish(f){
    if(shipEcho.on && f){
      const p = f.group.position;
      spawnApparition(p, {color:0x9fb8c4, maxOpacity:0.3, fadeIn:9, fadeOut:0.9, vanishDist:0, facing:f.group.rotation.y});
      const a = apparitions[apparitions.length - 1];
      if(a && a.group.position.distanceTo(p) < 0.01){ a.mat.opacity = 0.3; a.state = 'out'; }   // 現れずに、薄れていくだけ
      ambient('windGust');
    }
    if(f) f.group.visible = false;
    shipEcho.on = false; shipEcho.track.length = 0;
  }
  function shipEchoCalm(){
    return !enemies.some(e=> !e.dead && e.triggered && e.group && e.group.position.distanceTo(state.pos) < 16);
  }

  function updateShipEcho(dt, room){
    if(!shipEcho) shipEcho = shipEchoNew();
    const S = shipEcho;
    S.clock += dt;
    const id = room ? room.id : null, busy = !!(state.dialogueActive || cutsceneRunning());
    if(id !== S.room){
      if(S.on) shipEchoVanish(S.figs[S.who]);
      S.room = id; S.spent = false; S.selfT = 0; S.who = null;
    }
    // 会話の間に体を用意する
    if(busy && gsFlags.phase === 'post'){
      shipEchoFigure('ally');
      if(gsFlags.loopDone) shipEchoFigure('self');
    }
    shipEchoSteps(dt, id, busy);
    shipEchoNook(id);
    const ev = gsEvents[SHIP_ECHO_READY[id]];
    const sc = shipEchoScene({phase:gsFlags.phase, loopDone:gsFlags.loopDone, roomId:id, ready:!!(ev && ev.fired) && !busy});
    const f = sc ? shipEchoFigure(sc.who) : null;
    if(!sc || !f || S.spent || !shipEchoCalm() || (sc.who === 'ally' && (!guestCompanion || !guestCompanion.group.visible))){
      if(S.on && !busy) shipEchoVanish(S.figs[S.who]);
      shipEchoRing(false);
      if(S.on) shipEchoPose(S.figs[S.who], dt);
      return;
    }
    if(S.on && S.who !== sc.who) shipEchoVanish(S.figs[S.who]);
    S.who = sc.who;
    const src = sc.who === 'self' ? {x:state.pos.x, z:state.pos.z, yaw:player ? player.rotation.y : state.facing}
                                  : {x:guestCompanion.pos.x, z:guestCompanion.pos.z, yaw:guestCompanion.group.rotation.y};
    const past = echoTrack(S.track, S.clock, src);
    const place = window.innerHeight > window.innerWidth ? ECHO_PLACE.tall : ECHO_PLACE.wide;
    if(!S.on || sc.move === 'lag'){
      const m = echoMirror(id, past.x, past.z, place), to = gsV(m.x, m.z);
      const clear = !insideAnyWall(to);
      if(!S.on){
        if(!clear || to.distanceTo(state.pos) < place.show) return;
        S.on = true; S.pos.copy(to); f.group.visible = true;
        f.anim.init = false;
        f.group.rotation.y = -past.yaw;
      } else if(clear){
        // 物を越える時は瞬間移動させない。歩く速さで追う
        const d = to.distanceTo(S.pos), step = Math.min(d, 7.5 * dt);
        if(d > 1e-4) S.pos.addScaledVector(to.sub(S.pos).multiplyScalar(1 / d), step);
      }
      if(sc.move === 'lag') f.group.rotation.y = -past.yaw;   // 左右の鏡写し
    }
    if(sc.move === 'stand') f.group.rotation.y = Math.atan2(state.pos.x - S.pos.x, state.pos.z - S.pos.z);   // こちらを見ている
    if(sc.who === 'self') S.selfT += dt;
    if(S.pos.distanceTo(state.pos) < place.near || S.selfT > ECHO_SELF_SEC){ S.spent = true; shipEchoVanish(f); shipEchoRing(false); return; }
    shipEchoPose(f, dt);
    shipEchoRing(sc.who === 'ally');
  }
  function shipEchoPose(f, dt){
    if(!f || !f.group.visible) return;
    f.group.position.copy(shipEcho.pos);
    allyFigureAnimate(f, dt);
  }
  /* 本物の足元の輪(幻影が居る間だけ) */
  function shipEchoRing(on){
    const S = shipEcho;
    if(!on || !guestCompanion){ if(S.ring) S.ring.visible = false; return; }
    if(!S.ring){
      S.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 36), new THREE.MeshBasicMaterial({color:0x9fd8ff, transparent:true, opacity:0.6, depthWrite:false}));
      S.ring.rotation.x = -Math.PI/2;
      scene.add(S.ring);
    }
    S.ring.visible = true;
    S.ring.position.set(guestCompanion.group.position.x, allyFloorY(guestCompanion.pos) + 0.24, guestCompanion.group.position.z);
  }
  /* 足音の兆し: 歩く間は板を踏む音。止まっても、もう一、二歩だけ続く */
  function shipEchoSteps(dt, id, busy){
    const S = shipEcho;
    const sp = Math.hypot(state.pos.x - S.lastX, state.pos.z - S.lastZ) / Math.max(1e-4, dt);
    S.lastX = state.pos.x; S.lastZ = state.pos.z;
    if(busy || !OMEN_ROOMS.includes(id) || sp > 30){ S.walkT = 0; S.stepQ = 0; return; }
    const walking = sp > 1.2;
    if(walking){ S.walkT += dt; S.stillT = 0; S.stepQ = 0; }
    else {
      S.stillT += dt;
      if(S.walkT > 0 && S.stillT > 0.12){ S.stepQ = trailingSteps(S.walkT); S.walkT = 0; S.stepT = ECHO_LAG; }
    }
    S.stepT -= dt;
    if(S.stepT <= 0 && (walking || S.stepQ > 0)){
      sfx('plankStep', walking ? 0.5 : 1);
      S.stepT = ECHO_STEP_GAP;
      if(!walking) S.stepQ--;
    }
  }
  /* 戻るたびに変わる景色。部屋の区画に入れるので、見えない部屋では描かれない */
  function shipEchoNook(id){
    // 船員室……? の 1 回目は扉から歩いて入る(通路の到着として数えられない)
    const visit = Math.max(1, (gsRoomEntered[id] || 0) + (id === 'xQuarters' ? 1 : 0));
    if(!echoNooks().includes(id) || shipEcho.nooks[id] && shipEcho.nooks[id].visit === visit) return;
    const s = echoScenery(id, visit);
    let n = shipEcho.nooks[id];
    if(!n){
      const M = gsMaterials(), g = new THREE.Group();
      n = shipEcho.nooks[id] = {lamps:[], stool:new THREE.Group(), visit:0};
      for(let i = 0; i < ECHO_LAMPS_MAX; i++){ const l = gsLanternProp(0, 0.36, 0); scene.remove(l); l.position.set(s.lamps[0].x, 0.36, s.lamps[0].z + i * 0.62); g.add(l); n.lamps.push(l); }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), M.wood); seat.position.y = 0.6;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.06), M.woodDark); back.position.set(0, 0.88, 0.2);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.34), M.woodDark); legs.position.y = 0.32;
      n.stool.add(seat, back, legs); n.stool.position.set(s.stool.x, 0, s.stool.z); g.add(n.stool);
      gsAddToRoom(id, g);
    }
    n.visit = visit;
    n.lamps.forEach((l, i)=>{ l.visible = i < s.lamps.length; });
    n.stool.rotation.y = s.stool.yaw;
  }
