  /* =========================================================
     GXR-004-10: 振り向き攻撃(決まりと値は core/turn-strike.js)
       見切った敵を覚えておき、次の攻撃をその敵へ振り向いて出す。影の旅人は背を向けたまま、影の手が後ろを打つ。
       カメラは回さない。セーブには入らない。
  ========================================================= */
  var TURN = { en: null, t: 0, stick: {x:0, y:0}, hold: false, holdT: 0, off: 0, offT: 9 };   // var: 先に走る部品から見られる(TDZ を避ける)
  function closeTurnStrike(){ TURN.en = null; TURN.t = 0; TURN.hold = false; TURN.offT = 9; }
  /* 見切った(07 の tryPerfectDodge から) */
  function openTurnStrike(en){
    if(!en || en.dead || !en.group) return;
    TURN.en = en; TURN.t = TURN_STRIKE.sec; TURN.stick = {x: state.moveInput.x, y: state.moveInput.y}; TURN.hold = false;
  }
  /* 攻撃が出る直前(11 の tryAttack から)。振り向くなら {yaw, step} を返し、使い切る */
  function takeTurnStrike(){
    const en = TURN.en; if(!en) return null;
    TURN.en = null;
    if(TURN.t <= 0 || en.dead || en.dormant || !en.group.parent || !isBossAccessible(en)) return null;
    if(!stickUnchanged(TURN.stick, state.moveInput)) return null;
    const p = en.group.position;
    if(Math.abs(p.y - state.pos.y) > 3 || !hasLineOfSight(state.pos, p)) return null;
    return turnStrikeAim(p.x - state.pos.x, p.z - state.pos.z, en.hitRadius || 0.4,
      state.classDef.range === 'melee' ? (state.classDef.meleeRange || 2.6) * attackRangeMul() : 0);
  }
  function beginTurnStrike(aim){
    TURN.off = visualFacing - aim.yaw; TURN.offT = 0; TURN.hold = true; TURN.holdT = 0;
    state.facing = aim.yaw;
    emitArenaFeedback('TURN STRIKE', `${Math.abs(angleDiff(TURN.off, 0)*180/Math.PI).toFixed(0)}°`);
  }
  /* 毎フレーム(13 の updatePlayer の先頭)。hold = 避けた方向へ倒したままでも、敵を向いて踏みとどまる */
  function updateTurnStrike(dt){
    if(TURN.t > 0){ TURN.t -= dt; if(TURN.t <= 0) TURN.en = null; }
    TURN.offT += dt;
    if(TURN.hold){
      TURN.holdT += dt;
      TURN.hold = !state.dodging && state.grounded && TURN.holdT < TURN_STRIKE.holdMax
        && (state.swinging || attackHeldStart != null) && stickUnchanged(TURN.stick, state.moveInput);
    }
  }
  function turnStrikeOffset(){ return TURN.offT < TURN_STRIKE.spin ? spinOffset(TURN.off, TURN.offT) : 0; }
