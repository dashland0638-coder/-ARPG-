// 場所の空気(GAME-VISUAL-REBUILD-001)。
// 注意: 連結の都合で、このファイルの先頭は 01 の最後の行が開いたコメントの続き、
// 最後の行は 02-world-common.js の先頭のコメントの書き出し(どの part も同じ作法)。
     場所の空気(GAME-VISUAL-REBUILD-001、設計 .ai/design/GAME-VISUAL-REBUILD-001-design.md §2)

     ワールドを建てた直後(buildWorld)に、場所の表(core/location-atmosphere.js)から
       ・地面・壁の大きな濃淡と床の濡れ(render/world-surface.js。既存の Material へ差し込み)
       ・漂う粒(1 つの Points で 1 描画)と地表の霧(1 枚の面)
       ・太陽の方向(影の長さ。夕暮れ・時計塔は低く長い影)
     を用意する。接地の影(InstancedMesh 1 つ)はワールドを跨いで使い回す。
     毎フレーム(renderScene の前)に updateWorldAtmosphere が中心・時刻・濃さを書く。

     どれも見た目だけ。当たり判定・敵の行動・イベントには触らない(DUNGEON_RENDERING §2 の最後)。
     点光源は使わない。外側を描かない場所(屋内)では地表の霧を出さない(outdoorOnly、§1)。
  ========================================================= */
  let worldFx = { key: null, particles: [], mist: null, shafts: [], time: 0, atm: null };
  let contactShadowMesh = null;
  let atmLastGroundY = 0;
  let atmCombatW = 0;
  const _atmCam = new THREE.Vector3();
  let atmLastMs = 0;
  /* 演出の時刻用の実時間の間隔(シミュレーションの clock は読まない: getDelta が進んでしまうため) */
  function atmFrameDt(){
    const now = performance.now();
    const d = atmLastMs ? Math.min(0.1, Math.max(0, (now - atmLastMs) / 1000)) : 0;
    atmLastMs = now;
    return d;
  }

  function teardownWorldAtmosphere(){
    worldFx.particles.forEach(p=>{ if(p.parent) p.parent.remove(p); p.geometry.dispose(); p.material.dispose(); });
    if(worldFx.mist){ if(worldFx.mist.parent) worldFx.mist.parent.remove(worldFx.mist); worldFx.mist.geometry.dispose(); worldFx.mist.material.dispose(); }
    worldFx.shafts.forEach(sh=>{ if(sh.mesh.parent) sh.mesh.parent.remove(sh.mesh); sh.mesh.geometry.dispose(); });
    worldFx = { key: null, particles: [], mist: null, shafts: [], time: worldFx.time, atm: null };
  }

  /* buildWorld の中、世界の物を作り終えた後に呼ぶ。足した演出は currentWorldObjects に入れない
     (teardownWorldAtmosphere が片付ける。disposeWorld の到達性の判定に任せない) */
  function initWorldAtmosphere(key){
    teardownWorldAtmosphere();
    const atm = atmosphereFor(key);
    worldFx.key = key;
    worldFx.atm = atm;
    // 動く足場には付けない(ワールド座標の濃淡が足場の上を滑って見えるため)
    platforms.forEach(p=>{ if(p.mesh) p.mesh.traverse(n=>{ n.userData.noWorldSurface = true; }); });
    applyWorldSurface(currentWorldObjects);
    setWorldSurface(atm.surface);
    (atm.particles || []).forEach(spec=>{
      const pts = makeParticleField(spec);
      scene.add(pts);
      worldFx.particles.push(pts);
    });
    if(atm.mist){
      worldFx.mist = makeGroundMist(atm.mist, 36);
      scene.add(worldFx.mist);
    }
    if(!contactShadowMesh) contactShadowMesh = makeContactShadows();
    if(contactShadowMesh.parent !== scene) scene.add(contactShadowMesh);   // 前の buildWorld が失敗して外されていても戻す
    contactShadowMesh.material.uniforms.uStrength.value = atm.contact ? atm.contact.strength : 0.5;
    applyAtmosphereSun(atm);
    buildLocationShafts(key);
  }

  /* 光の筋(設計 §2-7)。点光源は使わない(加算合成の面だけ)。
     ・古代神殿: 天井の裂け目から差す昼の光。広間ごとに 1〜3 本(穴の上には置かない)。神殿は全体を描くので常に出す
     ・森の洋館: 窓から差す月光。部屋ごとに 1 本、月の側(西)の壁際から斜めに。部屋ごとの描画(DUNGEON_RENDERING §2)に
       合わせ、今いる部屋の筋だけを出す(描いていない部屋の筋が黒い所に浮かないように) */
  function shaftRand(seed){ let h = seed * 2654435761 >>> 0; return ()=>{ h = (h * 1103515245 + 12345) >>> 0; return (h & 0xffff) / 0xffff; }; }
  function buildLocationShafts(key){
    if(key === 'temple' && typeof TEMPLE_ROOMS !== 'undefined'){
      const list = [];
      const inPit = (x, z)=> TEMPLE_PITS.some(p=> x > p.x0 - 1.5 && x < p.x1 + 1.5 && z > p.z0 - 1.5 && z < p.z1 + 1.5);
      TEMPLE_ROOMS.forEach((r, i)=>{
        if(r.cor) return;
        const area = (r.x1 - r.x0) * (r.z1 - r.z0);
        const n = Math.max(1, Math.min(3, Math.round(area / 320)));
        const rnd = shaftRand(i + 11);
        for(let k = 0; k < n; k++){
          const x = r.x0 + (r.x1 - r.x0) * (0.25 + 0.5 * rnd()), z = r.z0 + (r.z1 - r.z0) * (0.25 + 0.5 * rnd());
          if(inPit(x, z)) continue;
          list.push({x, y: 0, z, w: 2.6 + rnd() * 1.6, h: 10, tilt: 0.16, yaw: -0.5 + rnd() * 0.3});
        }
      });
      if(list.length){
        const mesh = makeLightShafts(list, 0xffe0a0, 0.12);
        scene.add(mesh);
        worldFx.shafts.push({mesh, rect: null});
      }
    }
    if(key === 'mansion' && typeof MANSION_ROOMS !== 'undefined'){
      MANSION_ROOMS.forEach((r, i)=>{
        if(r.cor) return;
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        if(w * d < 60) return;
        const rnd = shaftRand(i + 101);
        const x = r.x0 + Math.min(2.2, w * 0.2), z = r.z0 + d * (0.3 + 0.4 * rnd());
        const mesh = makeLightShafts([{x, y: 0, z, w: Math.min(2.6, d * 0.35), h: 7, tilt: -0.32, yaw: Math.PI / 2}], 0x9fb4ff, 0.14);
        mesh.visible = false;
        scene.add(mesh);
        worldFx.shafts.push({mesh, rect: r});
      });
    }
  }
  function updateLocationShafts(){
    const x = state.pos.x, z = state.pos.z;
    for(let i=0;i<worldFx.shafts.length;i++){
      const sh = worldFx.shafts[i];
      if(!sh.rect) continue;
      const r = sh.rect;
      sh.mesh.visible = x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && Math.abs(state.pos.y) < 3;
    }
  }

  /* 太陽の方向(影の長さ)。道は時間帯の表が毎フレーム決めるので触らない */
  function applyAtmosphereSun(atm){
    if(!atm || !atm.sunDir || currentWorldKey === 'road2') return;
    sunOffset[0] = atm.sunDir[0]; sunOffset[1] = atm.sunDir[1]; sunOffset[2] = atm.sunDir[2];
    const elev = Math.atan2(atm.sunDir[1], Math.hypot(atm.sunDir[0], atm.sunDir[2]));
    // 低い太陽では影が床に斜めに伸び、面のちらつきが出やすい(道(新)と同じ対処)
    if(sunLight) sunLight.shadow.normalBias = elev < 0.4 ? 0.03 : 0;
  }

  /* 今いる所が屋外か(地表の霧・屋外だけの粒)。洋館は離れ島(屋内)の外、幽霊船は船の外(小舟・甲板) */
  function atmosphereOutdoor(){
    if(currentWorldKey === 'mansion') return !mansionOutdoorHidden;
    if(currentWorldKey === 'ghostship') return gsActive ? !!gsOutsideShown : true;
    return true;
  }

  function updateWorldAtmosphere(dt){
    if(!worldFx.atm || !camera) return;
    worldFx.time += Math.min(0.1, dt || 0);
    const t = worldFx.time;
    // 戦闘の重み(カメラの戦闘 / 探索の混ぜ具合。粒・霧を少し薄くして予兆を見やすく)
    atmCombatW = typeof combatCamBlend === 'number' ? combatCamBlend : 0;
    const outdoor = atmosphereOutdoor();
    const px = state.pos.x, pz = state.pos.z;
    if(state.grounded) atmLastGroundY = state.pos.y;
    const floorY = state.grounded ? state.pos.y : atmLastGroundY;
    const pr = renderer ? renderer.getPixelRatio() * (dotOn() ? 0.5 : 1) : 1;
    // 粒: 注視点(プレイヤー)の周り。カメラの側へ少し寄せて、画面の手前にも漂わせる
    _atmCam.set(camera.position.x - px, 0, camera.position.z - pz);
    const camLen = Math.hypot(_atmCam.x, _atmCam.z) || 1;
    for(let i=0;i<worldFx.particles.length;i++){
      const p = worldFx.particles[i], spec = p.userData.spec, u = p.material.uniforms;
      const want = spec.outdoor ? outdoor : (spec.indoor ? !outdoor : true);
      p.visible = want;
      if(!want) continue;
      // 画質で数を減らす(Points は 1 描画のまま。EFFECT-REBUILD-001 core/vfx-profiles.js VFX_QUALITY.atmosphereMul)
      const nWant = Math.max(1, Math.round(spec.count * vfxQuality(qualityIdx).atmosphereMul));
      if(p.geometry.drawRange.count !== nWant) p.geometry.setDrawRange(0, nWant);
      u.uTime.value = t;
      u.uPixel.value = pr;
      u.uCenter.value.set(px + _atmCam.x / camLen * 3, floorY + spec.box[1] * 0.5 - 0.3, pz + _atmCam.z / camLen * 3);
      u.uOpacity.value = particleOpacity(spec, atmCombatW);
    }
    if(worldFx.mist){
      const m = worldFx.mist, spec = m.userData.spec;
      const want = !spec.outdoorOnly || outdoor;
      m.visible = want;
      if(want){
        m.position.set(px, floorY + spec.height, pz);
        const u = m.material.uniforms;
        u.uTime.value = t;
        u.uCenter.value.set(px, 0, pz);
        u.uOpacity.value = mistOpacity(spec, atmCombatW);
      }
    }
    updateContactShadows(floorY);
    foeVisualPass();
    updateLocationShafts();
    shaftMaterials().forEach(mt=>{ mt.uniforms.uTime.value = t; });
    setWorldSurfaceTime(t, scene.background && scene.background.isColor ? scene.background : null);
  }

  /* 敵・ボスの見た目をキャラクターの作法へ揃える(ENEMY-VISUAL-UNIFY-001、render/foe-shading.js)。
     敵はいろいろな所で作られ、後から足される(召喚・分身・残像)ので、作る所ではなく毎フレームの見回りで 1 体 1 回だけ当てる */
  const _foeV3 = (x, y, z) => new THREE.Vector3(x, y, z);
  /* 敵の作り直した姿(ENEMY-REBUILD-001、core/foe-figures.js)。読めたフレームで今までの絵と入れ替える。読めない時・対象外は今までの姿 */
  function wearFoeFigure(e){
    const lord = !!(e.parts && e.parts.kind === 'lord');
    const village = e.mob && e.mob.villageKind;
    const echo = !!(e.echoParts || (e.parts && e.parts.kind === 'echo')), owner = echo && e.mirrorCloneOf || null;   // 村の残響と、その分身
    if(owner && owner.figure === undefined) return;   // 分身は本体の姿が決まってから
    if(owner && !owner.figure){ e.figure = null; return; }
    const captain = !!(e.parts && e.parts.kind === 'captain');
    const clockwork = !!(e.parts && e.parts.kind === 'clockwork' && e.parts.halo);   // 止刻の残響
    const sea = e.mob && (e.mob.foeKind || (e.mob.shipRole === 'deckhand' ? 'deckhand' : null));   // 幽霊船の敵と、船長が呼ぶ水夫の残影
    const kind = echo ? 'echo' : lord ? 'lord' : captain ? 'captain' : clockwork ? 'clockWarden' : sea ? sea : village ? (village === 'warden' ? 'keeper' : village) : e.mob && (e.mob.mansionKind || roadFoeKind(e.mob.fdLook, e.atkType, !!e.shieldGroup));   // 最後は道の敵
    const def = kind ? foeFigureSet(location.search, kind) : null;
    if(!def){ e.figure = null; return; }
    const set = foeSetState(def);
    if(!set){ loadFoeSet(def); return; }
    if(set.status === 'loading') return;
    e.figure = null;
    if(set.status !== 'ready') return;
    try { e.figure = echo ? createEchoFigure(set, def, e, owner && owner.figure) : lord ? createLordFigure(set, def, e) : captain ? createCaptainFigure(set, def, e) : clockwork ? createWardenFigure(set, def, e) : (def.foes[kind].road ? createRoadFigure : isClockFoe(kind) ? createClockFigure : sea ? createShipFigure : village ? createVillageFigure : createFoeFigure)(set, kind, def.foes[kind], e); poseFoeFigure(e, 1 / 60); }
    catch(err){ console.error('[foe-figure] ' + kind, err); }
    if(e.figure && e.offFloor) e.group.traverse(n=>{ if(!n.isLight) n.layers.disable(0); });   // 別の階にいる間に着た姿も、階が合うまで描かない(updateEnemyFloorPresence は切り替わった時だけ見る)
  }
  /* 作り直した姿を、ここまでに決まった軸・位置へ合わせる */
  function poseFoeFigure(e, dt){
    if(e.figure.lordly) updateLordFigure(e.figure, e, dt, baseYOf(e));
    else if(e.figure.echo) updateEchoFigure(e.figure, e, dt);
    else if(e.figure.captain) updateCaptainFigure(e.figure, e, dt);
    else if(e.figure.road) updateRoadFigure(e.figure, e, dt, baseYOf(e));
    else if(e.figure.clock) updateClockFigure(e.figure, e, dt, baseYOf(e));
    else if(e.figure.sea) updateShipFigure(e.figure, e, dt, baseYOf(e));
    else updateFoeFigure(e.figure, e, dt, baseYOf(e));
  }
  function dropFoeFigure(e){ if(!e.figure) return; if(e.figure.lordly) disposeLordFigure(e.figure); else if(e.figure.echo) disposeEchoFigure(e.figure); else if(e.figure.sea || e.figure.clock || e.figure.road) disposeShipFigure(e.figure); else disposeFoeFigure(e.figure); }
  function castFoeFigures(){
    for(let i=0;i<enemies.length;i++){ const e = enemies[i]; if(e && e.figure && e.group.visible && !e.offFloor && e.group.position.distanceToSquared(state.pos) < 3600){ if(e.figure.lordly) castLordFigure(e.figure); else if(e.figure.proxy) castFoeFigure(e.figure); } }
    const y = road2Finale && road2Finale.yielderEn;   // 道を譲って去る大角は、もう敵の表に居ない
    if(y && y.figure && y.figure.proxy) castFoeFigure(y.figure);
  }
  function foeVisualPass(){
    for(let i=0;i<enemies.length;i++) if(enemies[i] && enemies[i].figure === undefined) wearFoeFigure(enemies[i]);
    for(let i=0;i<enemies.length;i++){
      const e = enemies[i];
      if(e && e.group && !e.group.userData.foeVisual) applyFoeVisual(e.group, _foeV3);
    }
  }

  /* 接地の影: プレイヤー・支援・敵。跳ぶと小さく薄く */
  function updateContactShadows(floorY){
    const mesh = contactShadowMesh;
    if(!mesh) return;
    let n = 0;
    const hide = !state.started || (player && !player.visible);
    if(!hide){
      const h = Math.max(0, state.pos.y - floorY);
      const k = Math.max(0, 1 - h / 2.2);
      setContactShadow(mesh, n++, state.pos.x, floorY, state.pos.z, 0.62 * (0.6 + 0.4 * k), 0.95 * k);
      if(guestCompanion && guestCompanion.group && guestCompanion.group.visible){
        const g = guestCompanion.group.position;
        setContactShadow(mesh, n++, g.x, allyFloorY(guestCompanion.pos), g.z, 0.6, 0.9);   // 見た目の上下の揺れでなく床に置く
      }
      for(let i=0;i<enemies.length && n < CONTACT_MAX;i++){
        const e = enemies[i];
        if(!e || !e.group || !e.group.visible || e.hp <= 0 || e.dead) continue;
        const ep = e.group.position;
        if(Math.abs(ep.x - state.pos.x) > 40 || Math.abs(ep.z - state.pos.z) > 40) continue;
        const fy = enemyFloorY(e);
        const lift = Math.max(0, ep.y - fy);
        const r = Math.max(0.45, Math.min(2.6, (e.radius || e.hitRadius || 0.6) * 1.05)) * (e.isBoss ? 1.2 : 1);
        const a = Math.max(0, 1 - lift / 3);
        if(a <= 0.02) continue;
        setContactShadow(mesh, n++, ep.x, fy, ep.z, r * (0.7 + 0.3 * a), 0.85 * a);
      }
    }
    commitContactShadows(mesh, n);
  }

  /* =========================================================
