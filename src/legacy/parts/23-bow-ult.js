  /* =========================================================
     BOW-ULT-001: 弓師系の必殺技「引き絞りの一矢」
       押している間に引き絞り、離すと直線上の敵をすべて貫く。計算と型は core/bow-ult.js、段の値は
       01-character-creation.js(弓師)/ 12-progression-ui.js(鷹の目)。照準の開始・中断・発射の入口は
       11-combat-actions.js の AIMED ULTIMATE のまま(ult.drawShot の時だけここへ分かれる)
  ========================================================= */
  function bowDrawing(){ return !!(state.ultAiming && state.classDef && state.classDef.ult && state.classDef.ult.drawShot); }

  /* 引きながら歩く間は、脚と腰の高さを歩きの動きに任せる(型の開いた脚のまま滑らないように) */
  function bowDrawPose(p){
    const k = 1 - gaitMoveK, P = playerMixerParts, out = Object.assign({}, p);
    if(k > 0.999) return out;
    [['hipL', P.legL], ['hipR', P.legR], ['kneeL', P.kneeL], ['kneeR', P.kneeR]].forEach(([n, j])=>{ if(out[n] !== undefined) out[n] = j.rotation.x + (out[n] - j.rotation.x)*k; });
    if(out.drop) out.drop *= k;
    if(out.push) out.push *= k;
    return out;
  }

  const BOWU = { line: null, mat: null, geo: null, on: false, held: false, release: false, full: false, moteT: 0, lock: null };
  /* 足元から伸びる狙いの帯。幅 = 当たる幅、長さ = 壁までの長さ。加算合成なので、黒い端は見えない */
  function bowUltLine(color){
    if(!BOWU.line){
      const g = new THREE.PlaneGeometry(1, 1, 12, 8); g.rotateX(-Math.PI/2); g.translate(0, 0, 0.5);
      const p = g.attributes.position, c = new Float32Array(p.count * 3);
      for(let i=0;i<p.count;i++){
        const edge = Math.abs(p.getX(i)) * 2, far = p.getZ(i);
        const v = (0.10 + 0.55*Math.pow(edge, 6) + 0.45*Math.pow(1 - edge, 5)) * (1 - far*far*0.8) * Math.min(1, far*6);   // 両端の線と、真ん中の細い線
        c[i*3] = c[i*3+1] = c[i*3+2] = v;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      BOWU.geo = g;
      BOWU.mat = new THREE.MeshBasicMaterial({color, vertexColors:true, transparent:true, opacity:0, blending:THREE.AdditiveBlending,
        side:THREE.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4});
      BOWU.line = new THREE.Mesh(g, BOWU.mat); BOWU.line.renderOrder = 3; BOWU.line.frustumCulled = false;
    }
    if(BOWU.line.parent !== scene) scene.add(BOWU.line);
    BOWU.mat.color.setHex(color); BOWU.line.visible = true;
    return BOWU.line;
  }
  function hideBowUltLine(){ if(BOWU.line) BOWU.line.visible = false; }

  /* 壁までの長さ。普通の矢と同じ決まり(低い手すりは越える・階の違う壁は見ない) */
  function bowUltLength(yaw, max){
    const sx = Math.sin(yaw), cz = Math.cos(yaw), y = state.pos.y + 0.2;
    const near = walls.filter(w => !w.low && (w.y0 === undefined || wallApplies(w, y))
      && w.maxX > state.pos.x - max && w.minX < state.pos.x + max && w.maxZ > state.pos.z - max && w.minZ < state.pos.z + max);
    if(!near.length) return max;
    for(let d=0.3; d<max; d+=0.25){
      const x = state.pos.x + sx*d, z = state.pos.z + cz*d;
      if(near.some(w => x>=w.minX && x<=w.maxX && z>=w.minZ && z<=w.maxZ)) return d;
    }
    return max;
  }
  function bowUltTargets(){
    return enemies.filter(en => !en.dead && !en.dormant && isBossAccessible(en) && Math.abs(en.group.position.y - state.pos.y) < 3
      && en.group.position.distanceTo(state.pos) < 24 && hasLineOfSight(state.pos, en.group.position)).map(en => en.group.position);
  }
  /* 矢の先(見た目の位置)。新しい姿では、弓の高さ */
  const _bowTip = new THREE.Vector3();
  function bowUltTip(ahead){
    const p = projectileOrigin(), o = motionNextBowOn() ? arrowShowOffset(0) : [0, 0], f = state.facing;
    return _bowTip.set(p.x + Math.cos(f)*o[0] + Math.sin(f)*ahead, p.y + o[1], p.z - Math.sin(f)*o[0] + Math.cos(f)*ahead);
  }

  function beginBowUlt(){
    const ult = state.classDef.ult;
    BOWU.release = false; BOWU.full = false; BOWU.moteT = 0;
    bowUltLine(ult.vfxColor);
    // 引き始めだけ、近くの見えている敵へ大きく向き直る(スティックを倒していない時)
    const still = Math.hypot(state.moveInput.x, state.moveInput.y) < 0.2;
    BOWU.lock = still ? assistYaw(state.pos.x, state.pos.z, state.facing, bowUltTargets(), ult.length, ASSIST.first) : null;
    sfx('bowGreatDraw');
    if(ult.hawk) hawkUltBegin();
  }
  function updateBowUlt(dt){
    const ult = state.classDef.ult, was = state.ultAimT;
    state.ultAimT += dt;
    const r = drawRatio(state.ultAimT, ult);
    state.combatStanceT = refreshCombatStance(state.combatStanceT);
    if(Math.hypot(state.moveInput.x, state.moveInput.y) < 0.2){
      // 立ち止まって引いている間は、狙っている敵を緩やかに追う
      const a = BOWU.lock != null && state.ultAimT < 0.35 ? BOWU.lock
        : assistYaw(state.pos.x, state.pos.z, state.facing, bowUltTargets(), ult.length, ASSIST.hold);
      if(a != null) state.facing = turnTowardAngle(state.facing, a, 6 * dt);
    } else BOWU.lock = null;
    const line = bowUltLine(ult.vfxColor), len = bowUltLength(state.facing, ult.length);
    line.position.set(state.pos.x, state.pos.y + 0.14, state.pos.z);
    line.rotation.y = state.facing;
    const flick = r >= 1 ? 0.10*Math.sin(state.ultAimT*26) : 0;
    line.scale.set(ult.width * rankArea('ult') * (1.6 - 0.6*Math.min(1, state.ultAimT/(ult.aimMax||1))), 1, len);   // 引くほど、当たる幅へ絞り込む
    BOWU.mat.opacity = 0.22 + 0.58*r + flick;
    if(ult.hawk) hawkUltAim(ult, len);
    BOWU.moteT -= dt;
    if(combatVfx && BOWU.moteT <= 0){
      BOWU.moteT = 0.11 - 0.05*r;
      combatVfx.cast(bowUltTip(0.55), null, ult.vfxColor, 'gather', 0.6 + 0.5*r);
    }
    if(!BOWU.full && r >= 1){   // 引き切った合図
      BOWU.full = true; sfx('bowGreatFull'); addShake(0.05);
      if(combatVfx) combatVfx.drawFull(bowUltTip(0.6), {x:Math.sin(state.facing), z:Math.cos(state.facing)}, ult.vfxColor);
    } else if(!BOWU.full && Math.floor(state.ultAimT*3) !== Math.floor(was*3)) sfx('bowDraw');
    if(BOWU.release && state.ultAimT >= (ult.aimMin || 0)) fireBowUlt();
  }
  /* ボタンを離した。引き始めたばかりなら、aimMin まで引いてから放つ(updateBowUlt) */
  function releaseBowUlt(){
    // 会話・ポーズ・倒れた後に離した分は、放たずに中断する(ゲージを減らさない)
    if(!state.started || state.paused || state.dialogueActive || state.dodging || state.paralyzed || state.hp <= 0){ cancelUltAim(); return; }
    BOWU.release = true; if(state.ultAimT >= (state.classDef.ult.aimMin || 0)) fireBowUlt(); }
  function fireBowUlt(){
    const ult = state.classDef.ult, r = drawRatio(state.ultAimT, ult);
    const a = assistYaw(state.pos.x, state.pos.z, state.facing, bowUltTargets(), ult.length, ASSIST.release);
    if(a != null) state.facing = a;
    state.ultAiming = false; hideBowUltLine();
    BOWU.just = !!ult.hawk && justRelease(state.ultAimT, ult.aimMax);
    if(ult.hawk) hawkUltFire();
    fireUltimate({charge: r}, r);
  }

  /* 放たれた矢。当たりは、矢が敵の所へ着いた時(速いので、20 m 先でも約 0.3 秒) */
  function launchBowUlt(ult, charge, dmgMul, areaMul){
    const yaw = state.swingLockFacing, from = bowUltTip(0.4).clone();
    const just = BOWU.just; BOWU.just = false;
    if(just){ dmgMul *= HAWK_ULT.justMul; if(combatVfx) combatVfx.drawFull(from, {x:Math.sin(yaw), z:Math.cos(yaw)}, 0xffffff); sfx('bowGreatFull'); }   // 鷹の目: 引き切った瞬間に放した
    const S = state.ultShot = { t:0, yaw, ox:state.pos.x, oz:state.pos.z, at:state.pos.clone(), y:state.pos.y, len:bowUltLength(yaw, ult.length), width:ult.width*areaMul,
      speed:ult.shotSpeed || 70, charge, hit:new Set(), color:ult.vfxColor, from, mesh:null,
      dmg:()=> Math.round(state.classDef.atk * ult.mult * dmgMul) + Math.round(Math.random()*8) };
    if(ult.hawk) hawkUltDamage(Math.round(state.classDef.atk * ult.mult * dmgMul * HAWK_ULT.strike));
    S.mesh = bowUltArrow(ult.vfxColor, 0.8 + 0.7*charge); S.mesh.position.copy(from); S.mesh.rotation.y = yaw; scene.add(S.mesh);
    sfx('bowGreatRelease', charge); addShake(0.10 + 0.22*charge);
    if(combatVfx) combatVfx.greatShot(from, {x:Math.sin(yaw), z:Math.cos(yaw)}, S.len, state.pos.y, ult.vfxColor, 0.6 + 0.6*charge);
  }
  let _bowUltGeo = null;
  function bowUltArrow(color, k){
    if(!_bowUltGeo){
      // 尾の光は後ろへ行くほど消える(色を 0 へ。加算合成)
      const shaft = new THREE.CylinderGeometry(0.030, 0.016, 2.4, 6); shaft.rotateX(Math.PI/2); shaft.translate(0, 0, -0.9);
      const head = new THREE.ConeGeometry(0.11, 0.60, 6); head.rotateX(Math.PI/2); head.translate(0, 0, 0.55);
      const halo = new THREE.ConeGeometry(0.24, 4.6, 10, 5, true); halo.rotateX(Math.PI/2); halo.translate(0, 0, -1.40);
      const p = halo.attributes.position, c = new Float32Array(p.count * 3);
      for(let i=0;i<p.count;i++){ const u = Math.max(0, Math.min(1, (p.getZ(i) + 3.7)/4.6)); c[i*3] = c[i*3+1] = c[i*3+2] = u*u; }
      halo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      _bowUltGeo = { shaft, head, halo };
    }
    const g = new THREE.Group(), core = new THREE.MeshBasicMaterial({color:0xfffbe8}),
      glow = new THREE.MeshBasicMaterial({color, vertexColors:true, transparent:true, opacity:0.55, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide});
    g.add(new THREE.Mesh(_bowUltGeo.shaft, core), new THREE.Mesh(_bowUltGeo.head, core), new THREE.Mesh(_bowUltGeo.halo, glow));
    g.scale.set(k, k, k); g.userData.mats = [core, glow];
    return g;
  }
  function clearUltShot(){
    const S = state.ultShot; state.ultShot = null;
    if(S && S.mesh){ if(S.mesh.parent) S.mesh.parent.remove(S.mesh); S.mesh.userData.mats.forEach(m => m.dispose()); }
  }
  function updateUltShot(dt){
    const S = state.ultShot;
    if(!S) return;
    S.t += dt;
    const d = Math.min(S.len, S.t * S.speed), sx = Math.sin(S.yaw), cz = Math.cos(S.yaw);
    const k = Math.min(1, d/8), y = S.from.y + (S.y + 1.1 - S.from.y)*k*k*(3 - 2*k), side = 1 - k;   // 弓の高さから、当たりの線へ寄せる
    const fx = S.from.x - S.ox, fz = S.from.z - S.oz, along = fx*sx + fz*cz, off = fx*cz - fz*sx;
    S.mesh.position.set(S.ox + sx*Math.max(d, along) + cz*off*side, y, S.oz + cz*Math.max(d, along) - sx*off*side);
    enemies.forEach(en=>{
      if(en.dead || en.dormant || S.hit.has(en) || !isBossAccessible(en)) return;
      const p = en.group.position; if(Math.abs(p.y - S.y) > 3) return;
      const at = shotReach(S.ox, S.oz, S.yaw, p.x, p.z, S.len, S.width, en.hitRadius || 0.35);
      if(at === null || at > d + 0.4) return;
      if(!hasLineOfSight(S.at, p)) return;   // 壁際を射た時、壁の向こうの敵には当てない
      S.hit.add(en);
      if(combatVfx) combatVfx.pierce({x:p.x, y:p.y + 1.1, z:p.z}, {x:sx, z:cz}, S.color, 0.7 + 0.6*S.charge);
      dealDamageToEnemy(en, S.dmg(), false, {staggerMul: 1 + 1.5*S.charge});
      if(state.ultShot !== S) return;
    });
    if(state.ultShot === S && d >= S.len) clearUltShot();
  }
