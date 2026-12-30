  /* =========================================================
     MAGE-CAST-001: 魔法使い・魔導士の通常攻撃「詠唱弾」
       押すと詠唱に入り、杖の玉(魔導士は右の手のひら)の前で魔力の弾が育つ。満ちると放たれ、近くの敵をゆっくり追う。
       段の値・狙い・追い方は core/mage-cast.js。当たり・貫通・巻き込みは今までの魔弾と同じ所(updateProjectiles)が見る。
       回避攻撃・スキル・必殺技・サブ武器(魔法の剣)・支援の仲間の攻撃は変えない
  ========================================================= */
  function mageCasts(){ return !!state.classDef && rigKeyOf(state.classDef) === 'mage' && !state.usingAltWeapon; }

  const MCAST = { geo: null, mats: new Map(), orb: null, orbFin: false, orbColor: 0, moteT: 0 };
  /* 光の玉の絵: 白い芯 → 色 → 縁のうすい輪 → 透明 */
  function mageCastGlow(c){
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64), rgb = (l, a) => { const q = c.clone().lerp(new THREE.Color(0xffffff), l); return `rgba(${q.r*255|0},${q.g*255|0},${q.b*255|0},${a})`; };
    [[0, 0.95, 1], [0.16, 0.70, 0.95], [0.34, 0.15, 0.70], [0.54, 0, 0.42], [0.62, 0.25, 0.50], [0.68, 0, 0.24], [1, 0, 0]].forEach(([t, l, al]) => k.addColorStop(t, rgb(l, al)));
    g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }
  function mageCastMats(color){
    let m = MCAST.mats.get(color);
    if(!m){
      const c = new THREE.Color(color), add = {transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, fog:false};
      c.offsetHSL(0, 0.25, -0.16);   // 加算で白く飛ばないよう、濃い色から始める
      m = { core: new THREE.MeshBasicMaterial(Object.assign({color: c.clone().lerp(new THREE.Color(0xffffff), 0.25), opacity: 0.55}, add)),
            glow: new THREE.SpriteMaterial(Object.assign({map: mageCastGlow(c)}, add)),
            ring: new THREE.MeshBasicMaterial(Object.assign({color: c.clone().lerp(new THREE.Color(0xffffff), 0.30), opacity: 0.9}, add)) };
      MCAST.mats.set(color, m);
    }
    return m;
  }
  /* 半径 1 の弾: 回る結晶の芯・光の玉・傾いた 2 本の輪。形と材質は使い回す */
  function buildCastOrb(color, fin){
    const G = MCAST.geo || (MCAST.geo = { core: new THREE.OctahedronGeometry(0.50, 0), coreFin: new THREE.IcosahedronGeometry(0.60, 0), ring: new THREE.TorusGeometry(1.08, 0.030, 5, 32) });
    const M = mageCastMats(color), g = new THREE.Group();
    const core = new THREE.Mesh(fin ? G.coreFin : G.core, M.core), glow = new THREE.Sprite(M.glow), a = new THREE.Mesh(G.ring, M.ring), b = new THREE.Mesh(G.ring, M.ring);
    glow.scale.setScalar(3.1); a.rotation.set(1.1, 0.3, 0); b.rotation.set(-0.7, 0.9, 0); b.scale.setScalar(0.84);
    g.add(glow, core, a, b); g.userData.spin = [core, a, b]; g.name = 'mage-cast-orb';
    return g;
  }
  function spinCastOrb(g, dt, r, t){
    const [core, a, b] = g.userData.spin;
    core.rotation.y += dt*2.2; core.rotation.x += dt*1.3; a.rotation.z += dt*3.4; a.rotation.y += dt*1.5; b.rotation.z -= dt*2.8; b.rotation.x += dt*1.7;
    g.scale.setScalar(Math.max(0.001, r * (1 + 0.05*Math.sin(t*11))));
  }
  /* 弾の中心。r = 今の半径。手・杖の先に触れる所から、体の向きの前へ */
  function mageCastPoint(r){
    const p = (motionNextOrb() || projectileOrigin()).clone(), k = state.job === 'archmage' ? r + 0.05 : r*0.45;
    p.x += Math.sin(state.facing)*k; p.z += Math.cos(state.facing)*k;
    return p;
  }

  function beginMageCast(cast, stage, len){
    state.pendingSwing = {t: cast.at, stage, len, facing: state.facing, cast};
    CKEEP.stage = CKEEP.resume = 0;
    MCAST.moteT = 0; state.castSlack = cast.cd * (1 - 1/cast.k);
    sfx(stage === len ? 'castGatherBig' : 'castGather');   // 押した手応え。放つ音は、弾が出る時
    if(state.job === 'archmage') spawnMagicCircleVFX(state.classDef.trim);   // 魔導士の足元の魔法陣は、詠唱の始まりに
  }
  /* 詠唱を続けられない時は、弾を放たずに終える */
  function mageCastBroken(ps){ return state.hp <= 0 || state.paralyzed || state.usingAltWeapon || state.moveClip !== ps.cast.clip; }
  /* 弾を放つ前に中断した時(回避・スキル・会話)は、長い間隔を待たせない */
  function cancelMageCast(){ if(state.pendingSwing && state.pendingSwing.cast){ state.attackCD = Math.min(state.attackCD, CAST_CANCEL_CD); state.castSlack = 0; } }

  /* 弾を放った後の余韻(まだ振りの途中)。スキル 2・3 と、歩く速さは、ここから元へ戻す */
  function mageCastDone(){ return isCastClip(state.moveClip) && !state.pendingSwing; }
  /* 切り上げが待つのは、以前の間隔(0.6 秒)まで */
  function mageCastAirSlack(){ return mageCasts() ? (state.castSlack || 0) : 0; }

  /* ---- 見切った後の詠唱(GXR-004-7) ----
     回避は今までどおり詠唱を止める。その回避がジャストドッジになったら、次の詠唱は半分の時間で満ち、
     詠唱の途中だったなら、転がった先で同じ段をそのまま続ける(押し直さなくてよい)。回避攻撃を選んだ時は、そちらが先 */
  const CKEEP = { stage: 0, hasteT: 0, resume: 0 };
  function keepCastForDodge(){ const ps = state.pendingSwing; CKEEP.stage = ps && ps.cast ? ps.stage : 0; CKEEP.resume = 0; }
  function hasteMageCast(){ if(!mageCasts()) return; CKEEP.hasteT = CAST_HASTE_SEC; if(CKEEP.stage){ CKEEP.resume = CKEEP.stage; CKEEP.stage = 0; } }
  function takeCastHaste(){ const q = CKEEP.hasteT > 0; CKEEP.hasteT = 0; return q; }
  function stepCastKeep(dt){
    if(CKEEP.hasteT > 0) CKEEP.hasteT = Math.max(0, CKEEP.hasteT - dt);
    if(!CKEEP.resume || state.dodging) return;
    const stage = CKEEP.resume; CKEEP.resume = 0;
    if(state.dodgeAttackQueued || state.pendingSwing || (state.swinging && !isCastClip(state.moveClip)) || !state.grounded || state.skillAnim || state.skillCharging || !mageCasts() || !(CKEEP.hasteT > 0)) return;
    state.comboStage = stage - 1; state.comboWindowT = stage > 1 ? 1 : 0;
    state.dodgeAttackWindowT = 0; state.attackCD = 0;
    tryAttack(false);
  }
  /* 弾が当たった時の倍率。巻き込む弾は着弾の周りの数、貫く弾は先に貫いた数で決まる。範囲を床の輪で見せる */
  function castCrowdHit(p, hit){
    const at = p.mesh.position;
    const others = p.pierce ? (p.pierceHitSet ? p.pierceHitSet.size : 0)
      : enemies.filter(en => en !== hit && !en.dead && !en.dormant && isBossAccessible(en) && Math.abs(at.y - en.group.position.y) < 1.8
          && Math.hypot(en.group.position.x - at.x, en.group.position.z - at.z) <= (p.impactAoeRadius || 0)).length;
    p.castCrowd = castCrowdMul(others);
    if(combatVfx) combatVfx.castBurst(at, hit.group.position.y, p.vfxColor, p.impactAoeRadius || 1.0, others);
    if(others > 0) addShake(0.05 + 0.03 * Math.min(3, others));
    return p.castCrowd;
  }

  function hideCastOrb(){ if(MCAST.orb && MCAST.orb.parent) MCAST.orb.parent.remove(MCAST.orb); }
  /* 毎フレーム、体の姿勢が決まった後に呼ぶ: 育つ弾を手元へ置く */
  function updateMageCast(dt){
    let ps = state.pendingSwing;
    if(!(state.attackCD > 0)) state.castSlack = 0;
    stepCastKeep(dt); ps = state.pendingSwing;
    if(!ps || !ps.cast){ hideCastOrb(); return; }
    if(state.dialogueActive || !state.started){ cancelMageCast(); state.pendingSwing = null; state.pendingMoveSfx = null; hideCastOrb(); return; }   // 閉じた後に、弾も音も出ない
    const fin = ps.stage === ps.len, color = classVfx('mage', state.job).trail.color, t = ps.cast.at - ps.t, r = ps.cast.r * castGrow(ps.cast.quick ? ps.cast.at*0.35 + t*0.65 : t, ps.cast.at);   // 見切った後は、もう育っている所から
    if(!MCAST.orb || MCAST.orbFin !== fin || MCAST.orbColor !== color){ hideCastOrb(); MCAST.orb = buildCastOrb(color, fin); MCAST.orbFin = fin; MCAST.orbColor = color; }
    if(MCAST.orb.parent !== scene) scene.add(MCAST.orb);
    spinCastOrb(MCAST.orb, dt, r, t); MCAST.orb.position.copy(mageCastPoint(r));
    MCAST.moteT -= dt;
    if(MCAST.moteT <= 0 && ps.t > 0.12 && combatVfx && dt > 0){ MCAST.moteT = 0.14; combatVfx.cast(MCAST.orb.position, null, color, 'gather', fin ? 1 : 0.8); }   // 周りの魔力が集まる
  }

  function mageCastPrey(from, yaw, skip){
    const list = enemies.filter(en => !en.dead && !en.dormant && isBossAccessible(en) && !(skip && skip.has(en))
      && Math.abs(en.group.position.y - state.pos.y) < 4 && hasLineOfSight(from, en.group.position));
    const i = castTarget(list.map(en => en.group.position), from, yaw);
    return i < 0 ? null : list[i];
  }
  /* 満ちた弾を放つ(swingOnce から)。o = { dmgMul, staggerMul, ultGauge, isFinish, pierce } */
  function releaseMageCast(cast, o){
    const color = classVfx('mage', state.job).trail.color, yaw = state.facing, from = mageCastPoint(cast.r);
    if(!hasLineOfSight(state.pos, from)){ from.x = state.pos.x; from.z = state.pos.z; }   // 壁の向こう側からは出さない
    const mesh = buildCastOrb(color, o.isFinish); mesh.position.copy(from); mesh.scale.setScalar(cast.r); scene.add(mesh);
    const light = takeLight(color, o.isFinish ? 1.6 : 1.1, 5); light.position.copy(from);
    const dmg = Math.round((state.classDef.atk + Math.round(Math.random()*5)) * o.dmgMul * cast.k), dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const p = {mesh, light, dir, speed: cast.speed, life: cast.life, hitR: cast.hitR, dmg, staggerMul: o.staggerMul * cast.k, ultGauge: Math.round(o.ultGauge * cast.k), isFinish: o.isFinish, castK: cast.k,
               vfxTrail: 'mote', vfxColor: color, seek: {yaw, turn: cast.turn, r: cast.r, y: state.pos.y + CAST_SEEK.aimY, t: 0, prey: mageCastPrey(from, yaw), retryT: 0.2}};
    if(o.pierce){ p.pierce = true; p.pierceLeft = 3; p.pierceHitSet = new Set(); }
    else if(state.job !== 'archmage') p.impactAoeRadius = CAST_CROWD.radius;   // 基本の魔法使いの巻き込み(貫通弾には付けない)
    projectiles.push(p);
    hideCastOrb();
    recordAttackSnapshot('magicBolt', dir, Math.round(dmg / cast.k));   // 写し身が返す一撃の強さは、今までの魔弾のまま
  }
  /* 飛んでいる弾: 相手へ少しずつ向きを変え、高さを合わせる(updateProjectiles から) */
  function steerMageCast(p, dt){
    const S = p.seek, pos = p.mesh.position, lost = !S.prey || S.prey.dead || S.prey.dormant || (p.pierceHitSet && p.pierceHitSet.has(S.prey));
    S.t += dt; S.retryT -= dt;
    if(lost && S.retryT <= 0){ S.prey = mageCastPrey(pos, S.yaw, p.pierceHitSet); S.retryT = 0.2; }
    else if(lost) S.prey = null;
    if(S.prey){ const g = S.prey.group.position; S.yaw = castSteer(S.yaw, g.x - pos.x, g.z - pos.z, S.turn, dt); S.y = g.y + CAST_SEEK.aimY; }
    p.dir.set(Math.sin(S.yaw), 0, Math.cos(S.yaw)); pos.y = castSink(pos.y, S.y, dt);
    spinCastOrb(p.mesh, dt, S.r * Math.min(1, p.life / 0.25), S.t);   // 消える前は小さくしぼむ
  }
  function burstMageCast(p){ if(combatVfx) combatVfx.pierce(p.mesh.position, p.dir, p.vfxColor, p.isFinish ? 1.3 : 1.0); }
