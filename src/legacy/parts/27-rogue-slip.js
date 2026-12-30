  /* =========================================================
     GXR-004-9: 盗賊・バーサーカーの見切り(決まりと値は core/rogue-slip.js)
       近い敵の攻撃を見切ると、回避の続きで敵の脇を抜けて背後へ出る。壁・谷・段差があれば普通の回避のまま。
       背後からの最初の一撃は、体勢を大きく崩す。セーブには入らない。
  ========================================================= */
  var SLIP = { path: null, t: 0, en: null, left: 0 };   // var: 先に走る部品から見られる(TDZ を避ける)
  function slipBlocked(x, z){
    if(pitAt(x, z) || Math.abs(floorHeightAt(x, z, state.pos.y + 0.4) - floorHeightAt(state.pos.x, state.pos.z, state.pos.y + 0.4)) > 0.5) return true;
    const py = state.pos.y || 0, r = 0.42;
    return walls.some(w => (w.y0 === undefined || wallApplies(w, py)) && x > w.minX - r && x < w.maxX + r && z > w.minZ - r && z < w.maxZ + r);
  }
  /* 見切った(07 の tryPerfectDodge から)。en = 近接で当てに来た敵 */
  function startRogueSlip(en){
    if(!state.dodging || !state.classDef || state.classDef.key !== 'rogue' || !en || en.dead || !en.group) return;
    const g = en.group;
    if(Math.abs(g.position.y - state.pos.y) > 1.2) return;
    const path = slipPath(state.pos.x, state.pos.z, { x: g.position.x, z: g.position.z, yaw: g.rotation.y, r: en.hitRadius || 0.35 });
    if(!path || !slipClear(path, slipBlocked)) return;
    SLIP.path = path; SLIP.t = 0;
    state.dodgeT = Math.max(state.dodgeT, ROGUE_SLIP.sec);
    SLIP.en = en; SLIP.left = en.slipT = en.isBoss ? ROGUE_SLIP.bossHold : ROGUE_SLIP.hold;
    SLIP.left += ROGUE_SLIP.sec; en.slipT += ROGUE_SLIP.sec;
    if(combatVfx) combatVfx.dust(state.pos, 0.6, state.dodgeDir);
  }
  /* 回避の移動(13 の updatePlayer から)。抜けている間だけ moveVec を書き換える */
  function stepRogueSlip(dt, moveVec){
    if(!SLIP.path) return;
    SLIP.t += dt;
    const k = Math.min(1, SLIP.t / ROGUE_SLIP.sec), p = SLIP.path.at(k);
    moveVec.set(p.x - state.pos.x, 0, p.z - state.pos.z);
    if(moveVec.lengthSq() > 1e-6) state.facing = Math.atan2(moveVec.x, moveVec.z);
    if(k >= 1){ state.facing = SLIP.path.yaw; SLIP.path = null; }
  }
  function updateRogueSlip(dt){
    if(SLIP.path && !state.dodging) SLIP.path = null;   // 演出・落下などで回避が終わった
    if(!SLIP.en) return;
    SLIP.left -= dt; SLIP.en.slipT = Math.max(0, SLIP.left);
    if(SLIP.left <= 0 || SLIP.en.dead) endRogueSlip();
  }
  function endRogueSlip(){ if(SLIP.en) SLIP.en.slipT = 0; SLIP.en = null; SLIP.left = 0; }
  /* 背後からの最初の一撃(07 の dealDamageToEnemy から)。体勢崩しの倍率を返し、使い切る */
  function rogueSlipStagger(en){
    if(SLIP.en !== en || !isBackAttack(en.group.rotation.y, en.group.position, state.pos)) return 1;
    endRogueSlip();
    if(combatVfx) combatVfx.pierce(new THREE.Vector3(en.group.position.x, state.pos.y + 1.1, en.group.position.z), { x: Math.sin(state.facing), z: Math.cos(state.facing) }, classVfx('rogue', state.job).trail.color, 1.2);
    const mul = ROGUE_SLIP.stagger[state.job === 'berserker' ? 'berserker' : 'rogue'];
    emitArenaFeedback('SLIP BACK ATTACK', `STAGGER ×${mul}`);
    return mul;
  }
