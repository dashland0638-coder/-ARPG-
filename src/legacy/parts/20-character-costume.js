  /* =========================================================
     CHARACTER-PIPELINE-001: 新メイン衣装(Blender で造形した GLB)をレガシーの姿へ載せる
     (方式: .ai/decisions/DEC-055-character-pipeline.md / docs/CHARACTER_PIPELINE.md)

     ・buildPlayer() はいつも通りレガシーの姿(リグ = ピボットの Group)を組む。末尾で attachCostume() が
       その姿に「衣装の枠」(group.userData.costume)を付けるだけ。モーション・判定・タイミングのコードは触らない
     ・syncCostumes(シーン, カメラ) を描画の直前に呼ぶ。枠ごとに今の衣装(core/character-costume.js activeCostume)を決め、
         新メイン: GLB の複製をその姿の子に置き、骨をピボットの差分で動かす(render/character-glb.js createPivotDriver)。
                   レガシーのメッシュは描画の層 31 へ移して見えなくする(消さない・作り直さない。戻せば元の層へ)
         レガシー: GLB を外し、層を元へ戻す
     ・武器: 衣装の武器(大剣)と同じ種類の武器を持っている時だけ、レガシーの武器の枠(P.weapon)の中身を GLB の剣に
       差し替える。握りの位置・向き・収納は P.weapon をそのまま使う(updateGrip)。別の武器へ持ち替えたらレガシーの武器
     ・上位職の転身中・影の旅人・GLB の読み込み前 / 失敗はいつもレガシー(壊れても元の姿で遊べる)
     ・.visible ではなく層で隠す: ほかのコードが部位の .visible を切り替える(帽子・装飾 …)ので、戻した時に
       その状態を壊さない。影の描画も層を見る(three の WebGLShadowMap)
  ========================================================= */
  const COSTUME_HIDE_LAYER = 31;
  const NEXT_WAIT_MS = 2500;   // 新しい姿の読み込みを、姿を隠して待つ上限
  const COSTUME_HIDE_MASK = (1 << COSTUME_HIDE_LAYER) | 0;
  const _costumeV3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* CHARACTER-REBUILD-NEXT: 新しい剣士の動き(比較用の姿 E の、基本職の剣士だけ。判定・入力には触れない見た目の層)。
     ほかの姿・通常のプレイでは motionNext() が null を返し、呼ぶ側は今までどおり */
  const MOTION_NEXT_ON = motionNextRequested(location.search), MOTION_NEXT_NO_LUNGE = lungeOffRequested(location.search);
  const _mageSwing = { t: 0, n: '', name: '' };   // 魔法使い: 振り始めに決めた型(振り終わったら捨てる)
  const _mageLast = { clip: null, t: 0 };         // 魔法使い: 最後に描いた型と経過(弾は、今までと同じく最後に描いた杖の先から出る)
  /* 職ごとの表(core/motion-next.js = 剣士、core/motion-next-rogue.js = 盗賊)。層は職ごとに 1 つ */
  const NEXT_CLASS = {
    warrior: { cfg: {}, clips: () => buildNextClips(STANCE.warrior), name: n => n === 'basic3' ? 'spin' : n === 'basic4' ? 'skill2' : n, gait: nextGait, step: ATTACK_STEP },
    rogue: { cfg: { arm: ROGUE_ARM, dodge: ROGUE_DODGE, body: ROGUE_BODY, hold: ROGUE_HOLD, stow: ROGUE_STOW }, pair: true,
             clips: () => buildRogueClips(STANCE.rogue), name: rogueClipName, gait: rogueGait, step: ROGUE_ATTACK_STEP, agile: ROGUE_AGILE, bounce: rogueBounce },
    archer: { cfg: { arm: ARCHER_ARM, dodge: ARCHER_DODGE, body: ARCHER_BODY, hold: ARCHER_HOLD, aux: ARCHER_AUX }, bow: true, rest: ARCHER_REST,
              clips: () => buildArcherClips(STANCE.archer), name: archerClipName, gait: archerGait, step: ARCHER_ATTACK_STEP, agile: ARCHER_AGILE },
    mage: { cfg: { arm: MAGE_ARM, dodge: MAGE_DODGE, body: MAGE_BODY, hold: MAGE_HOLD, aux: MAGE_AUX }, staff: true, rest: MAGE_REST,
            clips: () => buildMageClips(STANCE.mage), name: n => state.swinging ? mageSwingClip(_mageSwing, n, state.swingT * (state.swingDur || 0.28), state.skillAnim) : mageClipName(n), gait: mageGait, step: MAGE_ATTACK_STEP, agile: MAGE_AGILE },
  };
  // 戦騎士(剣士の上位職): 左の前腕に盾、右手に片手の長剣。real = 型の時刻が振りの経過そのまま
  NEXT_CLASS.warknight = { cfg: { arm: KNIGHT_ARM, dodge: KNIGHT_DODGE, body: KNIGHT_BODY, hold: KNIGHT_HOLD, aux: KNIGHT_AUX, sheath: KNIGHT_SHEATH, draw: KNIGHT_DRAW }, shield: true, real: true, rest: KNIGHT_REST,
    clips: () => buildKnightClips(STANCE_UPPER.warrior), name: knightClipName, gait: knightGait, step: KNIGHT_ATTACK_STEP, agile: KNIGHT_AGILE };
  // バーサーカー(盗賊の上位職): 左手に背中の斧、右手に腰の幅広の刃。順手(fore)
  NEXT_CLASS.berserker = { cfg: { arm: BERSERKER_ARM, dodge: BERSERKER_DODGE, body: BERSERKER_BODY, aux: BERSERKER_AUX, hold: BERSERKER_HOLD, stow: BERSERKER_STOW, sheath: BERSERKER_SHEATH, fore: true }, pair: true, wide: true, drop: 0.07, rest: BERSERKER_REST,
    clips: () => buildBerserkerClips(STANCE_UPPER.rogue), name: berserkerClipName, gait: berserkerGait, step: BERSERKER_ATTACK_STEP, agile: BERSERKER_AGILE };
  // 鷹の目(弓師の上位職): 大弓。納めている間は背中、左腕は鷹の止まり木(24-hawk.js)
  NEXT_CLASS.hawkeye = { cfg: { arm: HAWKEYE_ARM, dodge: HAWKEYE_DODGE, body: HAWKEYE_BODY, hold: HAWKEYE_HOLD, aux: HAWKEYE_AUX, bow: HAWKEYE_BOW }, bow: true, rest: HAWKEYE_REST,
    clips: () => buildHawkeyeClips(STANCE.archer), name: hawkeyeClipName, gait: hawkeyeGait, step: HAWKEYE_ATTACK_STEP, agile: HAWKEYE_AGILE };
  // 影の旅人: 武器の無い両手。腰から手へ流れる動きを、影の手が大きくなぞる
  NEXT_CLASS.wanderer = { cfg: { arm: WANDERER_ARM, dodge: WANDERER_DODGE_NEXT, body: WANDERER_BODY, hold: WANDERER_HOLD, aux: WANDERER_AUX }, hands: true, drop: 0.02, rest: WANDERER_REST,
    clips: () => buildWandererNextClips(WANDERER_STANCE), name: wandererClipName, gait: wandererGait, step: WANDERER_ATTACK_STEP, agile: WANDERER_AGILE };
  // 魔導士(魔法使いの上位職): 杖ではなく、左手の本と右の素手。納めている間は閉じて右腰
  NEXT_CLASS.archmage = { cfg: { arm: ARCHMAGE_ARM, dodge: ARCHMAGE_DODGE, body: ARCHMAGE_BODY, hold: ARCHMAGE_HOLD, aux: ARCHMAGE_AUX }, staff: true, book: true, rest: ARCHMAGE_REST,
    clips: () => buildArchmageClips(STANCE.mage), name: n => state.swinging ? archmageSwingClip(_mageSwing, n, state.swingT * (state.swingDur || 0.28), state.skillAnim) : archmageClipName(n), gait: archmageGait, step: ARCHMAGE_ATTACK_STEP, agile: ARCHMAGE_AGILE };
  var _motionNext = null; const _nextLayers = {}, _nextClips = {};
  /* 今の主人公の表の名前。上位職は、新しい姿のある職だけ(無ければ null) */
  function motionNextKey(){ return !state.classDef ? null : state.classDef.charKey ? (charLookDef(location.search, state.classDef.charKey) ? state.classDef.charKey : null) : state.job ? (jobLookOn(location.search, state.job) ? REVIEW_JOBS[state.job].look : null) : state.classDef.key; }
  function motionNextClass(){ return NEXT_CLASS[motionNextKey()] || null; }
  /* 新しい影の旅人は、足音も土煙も立てない(設計仕様「足音の無い滑る歩き」) */
  function motionNextQuiet(){ return !!motionNext() && motionNextClass().agile === WANDERER_AGILE; }
  /* 新しい戦騎士の構えの脚(広い足幅、盾の側が前)。元の構えの表は書き換えない。base = 元の表 */
  const _nextStance = new Map();
  function motionNextStance(st, job){
    const C = MOTION_NEXT_ON && job === state.job ? motionNextClass() : null;
    if(!C || !(C.shield || C.wide || C.hands) || !motionNext()) return st;
    let o = _nextStance.get(st);
    if(!o){ const { L, R } = C.rest; _nextStance.set(st, o = Object.assign({}, st, { hipL: L[0], hipLz: L[1], kneeL: L[2], hipR: R[0], hipRz: R[1], kneeR: R[2], drop: C.drop || 0.03, base: st })); }
    return o;
  }
  function motionNextTimed(){ return !state.usingAltWeapon && !!(motionNext() && motionNextClass().real); }
  function motionNextLayer(){
    const C = MOTION_NEXT_ON ? motionNextClass() : null;
    if(!C) return null;
    const k = motionNextKey(), L = _nextLayers[k] || (_nextLayers[k] = createMotionNext(C.cfg));
    if(_motionNext && _motionNext !== L) _motionNext.reset();
    return (_motionNext = L);
  }
  function motionNext(){
    if(!MOTION_NEXT_ON || !player || !state.classDef || !motionNextClass()) return null;
    const ad = player.userData.costume;
    return (ad && ad.mode === COSTUME_MAIN && ad.def.id === motionNextKey() + '_next') ? motionNextLayer() : null;
  }
  function motionNextClip(name){
    if(state.usingAltWeapon || !motionNext()) return null;
    const k = motionNextKey(), C = NEXT_CLASS[k];
    return (_nextClips[k] || (_nextClips[k] = C.clips()))[C.name(name)] || null;
  }
  /* 転身・衣装の切り替えで外れた時は、覚えた姿勢・手首・揺れを捨てる */
  function motionNextBegin(){ if(_motionNext){ if(motionNext()) _motionNext.begin(); else _motionNext.reset(); } }
  function motionNextAgile(){ const C = motionNextClass(); return C && C.agile || AGILE; }
  /* 構えて立っている間の、つま先での小さな弾み(職の表に有る時だけ)。沈む側だけ = 足は床に着いたまま */
  const _nextBounce = { t: 0, k: 0 };
  function motionNextBounce(dt){
    const B = motionNextClass().bounce; if(!B) return;
    const on = (state.combatStanceT || 0) > 0 && !state.swinging && !state.dodging && state.grounded && !vr2G.moving && !state.usingAltWeapon && !state.dialogueActive
      && !state.skillCharging && !state.ultAiming && !state.skillAnim && !state.paralyzed;
    _nextBounce.t += dt; _nextBounce.k += ((on ? 1 : 0) - _nextBounce.k) * (1 - Math.exp(-dt * 9));
    _poseShift.y -= B(_nextBounce.t) * _nextBounce.k;
  }
  function motionNextShift(dt){ const M = motionNext(); if(M) motionNextBounce(dt); if(M) M.shiftStep(_poseShift, !!state.swinging, dt, state.grounded && !state.dodging ? player.position.y - state.pos.y : null); }
  function motionNextGait(g){ return motionNext() ? motionNextClass().gait(g) : g; }
  function motionNextStep(clip){ return motionNextClass().step[clip]; }   // その場での通常攻撃の足(motionNext() の時だけ呼ぶ)
  function motionNextRest(sd){   // 構えの脚 [股の前後, 股の開き, 膝](左右の手に 1 本ずつ持つ職だけ)
    if(!motionNext() || state.usingAltWeapon) return null;
    const C = motionNextClass(); if(C.rest) return C.rest[sd];
    if(!C.pair) return null;
    const s = STANCE[state.classDef.key]; return sd === 'L' ? [s.hipL, s.hipLz, s.kneeL] : [s.hipR, s.hipRz, s.kneeR];
  }
  function bookInHand(){ const ad = player && player.userData.costume; return !!(ad && ad.book) && !state.usingAltWeapon; }   // 本は振る武器ではない: 刃の軌跡を出さない
  function motionNextTrail(){ return motionNext() && motionNextClass().pair && !state.usingAltWeapon && state.moveClip === 'basic2' ? playerMixerParts.offhandWeapon : null; }
  /* 上半身の演技: 勝利の寄り > 会話の表情(core/motion-next.js ACT) */
  function motionNextAct(){
    if(faceShotWanted() === 'victory' || victoryFaceActive()) return 'victory';
    return state.dialogueActive ? (state.dialogueExpr || 'neutral') : 'neutral';
  }
  const _nextSwing = { n: 0, t: 0 };   // 同じ型を続けて振り直したことを、進みが戻ったことで知る
  /* 弓: 今の構え・型の腰のひねり(骨の L の手が弓)を、設定画の弓を持つ手(R)の半身へ替える差。この表の型の間は 0(型が腰を決める) */
  function motionNextFlip(drawn){
    const C = motionNextClass();
    if(C.staff && !state.usingAltWeapon){   // 杖: 構えている間だけ、杖の側を前へ出す半身
      if(state.swinging) return motionNextClip(state.moveClip) ? 0 : -2 * playerMixerParts.waist.rotation.y;
      return (state.ultAiming || state.skillCharging ? C.cfg.hold.aim.waistY - playerMixerParts.waist.rotation.y : C.cfg.hold.guard.waistY * drawn * (1 - gaitMoveK));
    }
    if(C.shield && !state.usingAltWeapon){   // 盾: 構えは盾の側の肩を前へ
      if(state.swinging) return 0;
      const y = playerMixerParts.waist.rotation.y;
      return state.ultAiming || state.skillCharging ? KNIGHT_HOLD.aim.waistY - y : state.dodging || !state.grounded ? 0 : (KNIGHT_HOLD.guard.waistY - y) * drawn * (1 - gaitMoveK) - y * gaitMoveK;
    }
    if(!C.bow || state.usingAltWeapon) return 0;
    if(state.swinging) return motionNextClip(state.moveClip) ? 0 : -2 * playerMixerParts.waist.rotation.y;
    if(bowDrawing()) return 0;
    if(state.ultAiming || state.skillCharging) return C.cfg.hold.aim.waistY - playerMixerParts.waist.rotation.y;
    const rel = (STANCE_RELAXED[state.job] || STANCE_RELAXED.archer).waist[1], now = rel + (STANCE.archer.waist[1] - rel) * drawn, w0 = C.cfg.hold.back ? 0 : -0.12;
    return w0 + (C.cfg.hold.guard.waistY - w0) * drawn - now;
  }
  /* 弓の弦と矢を、層の決めた所へ置く(core/motion-next-archer.js)。新しい弓を持っていない間は何もしない */
  function motionNextBow(out){
    const P = playerMixerParts, ad = player.userData.costume, A = ad && ad.arrowClone;
    if(P.bowString) P.bowString.position.copy(out.nock);
    if(P.bowSegs && P.bowTipUp){
      const n = out.nock;
      fitSegment(P.bowSegs[0], P.bowTipUp.x, P.bowTipUp.y, P.bowTipUp.z, n.x, n.y, n.z);
      fitSegment(P.bowSegs[1], P.bowTipDown.x, P.bowTipDown.y, P.bowTipDown.z, n.x, n.y, n.z);
    }
    if(A){ A.visible = out.arrow.visible; A.position.copy(out.arrow.p); A.quaternion.copy(out.arrow.q); }
  }
  function motionNextBowOn(){ return !!(motionNext() && motionNextClass().bow && !state.usingAltWeapon); }   // 弦・矢はこの層が置く(updateBowDraw は休む)
  /* 矢の絵だけを弓の高さから出す(p.mesh.position = 当たりの位置はそのまま。描く直前に行列だけずらす) */
  function motionNextArrow(p){
    if(motionNext() && motionNextClass().staff && !state.usingAltWeapon){ motionNextBolt(p); return; }
    if(!motionNextBowOn()) return;
    const from = p.mesh.position.clone(), rx = Math.cos(state.facing), rz = -Math.sin(state.facing);
    p.shownAt = (out) => {
      const o = arrowShowOffset(Math.hypot(p.mesh.position.x - from.x, p.mesh.position.z - from.z));
      return out.copy(p.mesh.position).add({ x: rx * o[0], y: o[1], z: rz * o[0] });
    };
    const v = new THREE.Vector3();
    p.mesh.onBeforeRender = () => { p.shownAt(v); const m = p.mesh.matrixWorld.elements; m[12] = v.x; m[13] = v.y; m[14] = v.z; };
  }
  /* 見た目だけの玉の位置(発射の粒・稲妻の始まり)。新しい杖を持っていない時は null = 今までの所 */
  function motionNextOrb(){
    const w = playerMixerParts.weapon;
    if(!w || state.usingAltWeapon || !motionNext() || !motionNextClass().staff) return null;
    player.updateMatrixWorld(true);
    if(motionNextClass().book) return playerMixerParts.elbowL.localToWorld(new THREE.Vector3(0, -0.36, 0.02));   // 魔導士: 右の手のひらの先
    return w.localToWorld(new THREE.Vector3(0, STAFF.orb, 0));
  }
  /* 魔弾の絵だけを新しい杖の玉から出し、飛ぶうちに当たりの線へ寄せる(当たりの位置 = p.mesh.position はそのまま) */
  function motionNextBolt(p){
    const off = motionNextOrb(); if(!off) return;
    const from = p.mesh.position.clone(); off.sub(from);
    p.shownAt = (out) => out.copy(p.mesh.position).addScaledVector(off, boltShown(Math.hypot(p.mesh.position.x - from.x, p.mesh.position.z - from.z)));
    const v = new THREE.Vector3();
    p.mesh.onBeforeRender = () => { p.shownAt(v); const m = p.mesh.matrixWorld.elements; m[12] = v.x; m[13] = v.y; m[14] = v.z; };
  }
  function motionNextPose(dt, moving){
    _mageLast.clip = state.swinging ? state.moveClip : null; _mageLast.t = !state.swinging ? 0 : (state.swingDur || 0.28)
      * (state.ultHitFrac > 0 ? ultClipWarp(Math.min(1, state.swingT), ultImpactFrac(state.moveClip), state.ultHitFrac) : state.swingT);   // 必殺技は型の進みを当たる時刻に合わせて折り曲げている
    if(!state.swinging) _mageSwing.name = '';
    const M = motionNext(); if(!M) return;
    if(state.swinging && state.swingT < _nextSwing.t) _nextSwing.n++;
    _nextSwing.t = state.swinging ? state.swingT : 0;
    const drawn = state.usingAltWeapon ? 1 : 1 - weaponBlend(state.weapon), f = state.facing, sx = Math.sin(f), cx = Math.cos(f);
    const key = state.swinging ? 'swing:' + state.moveClip + ':' + _nextSwing.n : state.dodging ? 'dodge' : !state.grounded ? 'air'
      : ((state.skillAnim && !comboSlide()) || state.skillCharging || state.ultAiming) ? 'skill'   // 連撃のスライドの残りは技ではない(構えへ戻す)
      : ((drawn === 1 || motionNextClass().staff || motionNextClass().hands) && motionNextAct() === 'victory') ? 'victory' : 'loco';
    M.pose(playerMixerParts, {
      dt, key, run: vr2G.g ? vr2G.g.run : 0, move: gaitMoveK, s: Math.sin(strideT), c: Math.cos(strideT), drawn,
      af: vr2G.ax * sx + vr2G.az * cx, al: vr2G.ax * cx - vr2G.az * sx, turn: state.swinging ? 0 : wrapAngle(state.facing - visualFacing),
      stride: vr2G.g ? vr2G.g.stride : 0, dodgeK: (state.dodgeT || 0) / 0.2, act: motionNextAct(),
      hitT: state.playerHitReactT || 0, swinging: !!state.swinging, dead: state.hp <= 0, flip: motionNextFlip(drawn),
    });
  }
  function motionNextGrip(dt){
    if(motionFreezeSnapshot && state.motionFreeze && state.debugMode) return;   // Visual Freeze の間: 手首の向きは骨へ直に渡る(体の書き戻しが届かない)ので、計算ごと止める
    const M = motionNext(); if(!M) return;
    if(motionNextClass().pair){
      if(state.usingAltWeapon){ M.releasePair(); return; }
      const c = state.swinging ? motionNextClip(state.moveClip) : null, p = c ? sampleClip(c, clipFracAt(Math.min(1, state.swingT), null)) : null;
      const q = p && state.ultHitFrac > 0 ? sampleClip(c, ultClipWarp(Math.min(1, state.swingT), ultImpactFrac(state.moveClip), state.ultHitFrac)) : p;
      M.gripPair({ dt, drawn: 1 - weaponBlend(state.weapon), gp: q && q.gp, gpL: q && q.gpL, clip: !!(state.swinging || (state.skillAnim && !comboSlide()) || state.skillCharging || state.ultAiming), victory: motionNextAct() === 'victory' });
      return;
    }
    if(motionNextClass().bow){
      const C0 = motionNextClass();
      if(state.usingAltWeapon){ M.releasePair(); return; }
      const c = state.swinging ? motionNextClip(state.moveClip) : null, u = Math.min(1, state.swingT);
      const p = bowDrawing() && !state.swinging ? sampleClip(motionNextClip('ultHold'), drawPose(state.ultAimT, state.classDef.ult))
        : c ? sampleClip(c, state.ultHitFrac > 0 ? ultClipWarp(u, ultImpactFrac(state.moveClip), state.ultHitFrac) : clipFracAt(u, null)) : null;
      const out = M.gripBow({ dt, drawn: 1 - weaponBlend(state.weapon), clip: p, aim: !p && !!(state.swinging || state.skillCharging || state.ultAiming),
                              draw: playerMixerParts.bowDraw || 0, victory: motionNextAct() === 'victory', act: ACT[motionNextAct()], perchFree: C0.cfg.hold.perch ? hawkPerchFree() : 0 });
      if(out) motionNextBow(out);
      return;
    }
    if(motionNextClass().staff){
      if(state.usingAltWeapon){ M.releasePair(); return; }
      const c = state.swinging ? motionNextClip(state.moveClip) : null, p = c ? sampleClip(c, clipFracAt(Math.min(1, state.swingT), null)) : null;
      const ult = p && state.ultHitFrac > 0 ? sampleClip(c, ultClipWarp(Math.min(1, state.swingT), ultImpactFrac(state.moveClip), state.ultHitFrac)) : p;
      if(motionNextClass().book){
        const out = M.gripBook({ dt, drawn: 1 - weaponBlend(state.weapon), clip: ult, aim: !p && !!(state.swinging || state.skillCharging || state.ultAiming), victory: motionNextAct() === 'victory', act: ACT[motionNextAct()] });
        const ad = player.userData.costume; if(out && ad && ad.book) poseBook(ad.book, out.open, out.page);
        return;
      }
      M.gripStaff({ dt, drawn: 1 - weaponBlend(state.weapon), clip: ult, aim: !p && !!(state.swinging || state.skillCharging || state.ultAiming),
                    victory: motionNextAct() === 'victory', act: ACT[motionNextAct()], ground: state.pos.y - player.position.y });
      return;
    }
    if(motionNextClass().shield){
      if(state.usingAltWeapon){ M.releasePair(); shieldOnArm(playerMixerParts); return; }
      const c = state.swinging ? motionNextClip(state.moveClip) : null, t = Math.min(1, state.swingT);
      M.gripShield({ dt, drawn: 1 - weaponBlend(state.weapon), root: player, aim: !c && !!(state.swinging || state.skillCharging || state.ultAiming),
                     clip: c ? sampleClip(c, state.ultHitFrac > 0 ? ultClipWarp(t, ultImpactFrac(state.moveClip), state.ultHitFrac) : t) : null,
                     victory: motionNextAct() === 'victory', act: ACT[motionNextAct()] });
      return;
    }
    if(motionNextClass().hands){
      if(state.usingAltWeapon){ M.releasePair(); return; }
      const c = state.swinging ? motionNextClip(state.moveClip) : null, u = Math.min(1, state.swingT);
      M.gripHands({ dt, drawn: 1 - weaponBlend(state.weapon), aim: !c && !!(state.swinging || state.skillCharging || state.ultAiming),
                    clip: c ? sampleClip(c, state.ultHitFrac > 0 ? ultClipWarp(u, ultImpactFrac(state.moveClip), state.ultHitFrac) : clipFracAt(u, null)) : null,
                    victory: motionNextAct() === 'victory', act: ACT[motionNextAct()] });
      return;
    }
    const P = playerMixerParts, twoHand = P.gripSide === 'BOTH' && !state.usingAltWeapon;
    const drawn = state.usingAltWeapon ? 1 : 1 - weaponBlend(state.weapon);
    const x = { dt, twoHand, drawn, gp: null, hand: null, root: player };
    if(state.swinging && twoHand){ const c = motionNextClip(state.moveClip); if(c) x.gp = sampleClip(c, clipFracAt(Math.min(1, state.swingT), null)).gp || null; }
    if(twoHand && drawn === 1 && P.weapon && motionNextAct() === 'victory'){ x.gp = VICTORY_SWORD.gp; aimWeapon(P.weapon, VICTORY_SWORD.wep); }
    if(twoHand && drawn < 1 && P.weaponAimedWep){   // 左腰の鞘 ↔ 手
      const h = P.weaponAimedWep;
      x.hand = { p: [0.09, 0.16, 0.42], b: h.slice(0, 3), e: h.slice(3, 6) };
    }
    M.grip(x);
  }

  /* 盾を左の前腕の外側に付ける(両手の武器に持ち替えた時・今までの動きで見る時)。gripShield の代わり */
  const _shieldQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)));
  function shieldOnArm(P){
    if(!P.shield || !P.armR || !P.elbowR) return;
    P.armR.updateMatrix(); P.elbowR.updateMatrix();
    P.shield.position.set(0.06, -0.10, 0).applyMatrix4(P.elbowR.matrix).applyMatrix4(P.armR.matrix);
    P.shield.quaternion.copy(P.armR.quaternion).multiply(P.elbowR.quaternion).multiply(_shieldQ);
  }

  function costumeAssetUrl(rel){
    // (import.meta.env は Vite のもの。audio.js resolveAssetUrl と同じ規則)
    const base = ((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
    return base + '/' + String(rel).replace(/^\//, '');
  }

  /* 新メインの GLB を読む(版の印つきの URL、衣装の名前を確かめる)。DESIGN-SOURCE-OF-TRUTH-001 */
  function loadMainCostume(def){
    return loadCostumeAsset(costumeAssetUrl(costumeAssetPath(def)), { expectId: def.id, meshopt: !!def.meshopt });
  }

  /* 基礎職・影の旅人の新しい姿の登録(先読み用) */
  function baseLookDef(k){ return k === 'wanderer' ? charGameLookDef(k) : gameLookDef(k, null); }
  /* その職の姿の登録。比較用の顔(?dev=1&face=…)が読めなかった後は、その職の通常の姿(公開版には比較用の顔が無い) */
  var _faceBroken = {};
  function gameLookDef(k, job){
    const d = reviewCostumeDef(location.search, k, job);
    return d && d.sculpt && _faceBroken && _faceBroken[job || k] ? (job ? REVIEW_JOBS[job] : REVIEW_NEXT[k]) : d;
  }
  /* 主人公が替わる前に、その人の新しい姿を読んでおく(替わった瞬間に体が消えないように)。以前の姿の URL では何もしない */
  function preloadBaseLook(k){ const d = baseLookDef(k); if(d) loadMainCostume(d); }
  /* セーブの主人公の職(セーブが無ければ剣士、上位職は null)。先読みに使うだけ */
  function savedClassKey(){
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      return !d ? 'warrior' : !d.job && (REVIEW_NEXT[d.selectedClass] || d.selectedClass === 'wanderer') ? d.selectedClass : null;
    } catch(e){ return 'warrior'; }
  }

  /* 起動時に先読み(新メインのある職だけ。読み終わる前はレガシーで表示される) */
  function preloadMainCostumes(){
    // 実機確認(?dev=1&body=sheet&costume=review): 出荷用 GLB は先読みせず、作業用 GLB だけ先に読む
    const rd = baseLookDef(savedClassKey());
    if(rd){ loadMainCostume(rd); return; }   // 続きの主人公の分だけ(ほかの職は、その姿を組む時に読む)
    // 比較の A / C(CHARACTER-REBUILD-006): 剣士はコードで組む姿なので、出荷用の剣士 GLB は読まない
    if(!mainCostumeRequested(location.search)) return;   // 新メインは ?dev=1&costume=main の時だけ(DEC-067 N-42)
    Object.keys(MAIN_COSTUMES).forEach(k => {
      if(k === 'warrior' && reviewLegacyFace()) return;
      if(hasMainCostume(k)) loadMainCostume(MAIN_COSTUMES[k]);
    });
  }

  /* 転身が決まった時に、上位職の新しい姿を先に読む(組み替えの瞬間に主人公が消えないように)。無い職・以前の姿の URL では何もしない */
  function preloadJobLook(classKey, jobKey){
    const d = jobKey && jobLookOn(location.search, jobKey) ? gameLookDef(classKey, jobKey) : null;
    if(d) loadMainCostume(d);
  }

  /* 新しい姿を出せなかった職(読み込み・骨の対応の失敗。比較の URL を除く)。以後その職は今までの体で組む */
  const _nextBroken = new Set();
  function nextLookBroken(classKey){ return _nextBroken.has(classKey); }
  /* 出せなかった姿を、今までの体で組み直す(設定画の寸法のまま古い部品を出さない)。毎フレームの同期の外で呼ぶ */
  function giveUpNextLook(ad){
    if(ad.gaveUp || !ad.next || (ad.strict && !ad.def.sculpt)) return;
    ad.gaveUp = true;
    if(ad.def.sculpt) _faceBroken[ad.def.job || ad.def.char || ad.classKey] = true;
    else _nextBroken.add(ad.def.look || ad.classKey);
    setTimeout(()=>{
      if(ad.group === player && (state.job || null) === (ad.def.job || null)){ rebuildPlayerBody(); if(state.job) applyJobPromotionVisual(); }
      else if(guestCompanion && ad.group === guestCompanion.group) syncAlliesToState();
    }, 0);
  }
  /* 主人公の姿が出た後に、章で次に主人公になる職の GLB を通信の控えへ入れておく(交代の時に待たせない。画像の展開はしない) */
  var _nextFetched = false;
  function prefetchNextCast(classKey){
    if(_nextFetched) return;
    _nextFetched = true;
    const i = CHAPTER_CAST.findIndex(c => c && c.classKey === classKey), n = i >= 0 && CHAPTER_CAST[i + 1], d = n && baseLookDef(n.classKey);
    if(d) setTimeout(()=>{ fetch(costumeAssetUrl(costumeAssetPath(d)), { priority: 'low' }).then(r => r.blob()).catch(()=>{}); }, 4000);
  }

  /* buildPlayer() の末尾: 衣装の枠を付ける(新メインの無い職・影の旅人には付けない) */
  function charGameLookDef(k){
    const d = charLookDef(location.search, k);
    return d && !_faceBroken?.[k] && sculptFaceDef(location.search, d.classKey, k) || d;
  }
  function attachCostume(group, P, classDef){
    if(!group || !P || !classDef) return null;
    const classKey = classDef.key;
    // CHARACTER-REBUILD-004-G: ?dev=1&body=sheet&costume=review の時だけ、設定画の体の剣士へ作業用の GLB(実機確認)
    //   ?costume=next は新世代の GLB(CHARACTER-REBUILD-010、比較の E)
    const reviewDef = P.bodySource !== 'sheet' ? null : classDef.charKey ? charGameLookDef(classDef.charKey) : gameLookDef(classKey, state.job || null);
    const review = !!reviewDef;
    // 新メインは ?dev=1&costume=main の時だけ(DEC-067 N-42)。reviewModel() = 比較の A / C / D はレガシーのまま枠だけ使う
    if((classDef.charKey && !review) || (!review && !(hasMainCostume(classKey) && (mainCostumeRequested(location.search) || reviewModel())))) return null;
    const def = reviewDef || MAIN_COSTUMES[classKey];
    const ad = {
      group, P, classKey, def, charKey: classDef.charKey || null,
      job: state.job || null,          // 組み立てた時の上位職(顔確認モード・支援の姿)。主人公は state.job を毎回読む
      url: costumeAssetUrl(costumeAssetPath(def)),
      mode: COSTUME_LEGACY,
      inst: null, driver: null, outline: null, outlineNear: null, xray: null, shadowProxy: null,
      hidden: [],                       // [{o, mask}] 隠したレガシーのメッシュと元の層
      body: [],                         // 組み立てた直後のレガシーの体のメッシュ(後から足された効果は隠さない)
      forceLegacy: false,               // 顔確認モードの比較(試作の体型・前の版の頭)はレガシーで見せる
      failed: null,                     // 複製・骨の対応に失敗した理由(以後この姿はレガシーのまま。毎フレーム再試行しない)
      swordHost: null, swordClone: null, swordHidden: [], swordXray: [],
      next: !!reviewDef && (reviewDef === REVIEW_NEXT[classKey] || !!reviewDef.job || !!reviewDef.char || !!reviewDef.sculpt),   // 採用した新しい姿(通常プレイ)
      strict: !!reviewDef && !!reviewModel(),   // 比較(B / E の URL)の間は、読めなくても古い姿を代わりに出さない
      since: performance.now(),
      review, reviewHidden: [],          // 実機確認: 作業用 GLB が出るまで姿を隠す(古い姿を代わりに出さない)
    };
    // K2: 設定画の体(?dev=1&body=sheet)には今の GLB の骨格が合わない(K0 で拒否される)ので、初めからレガシーで見せる
    if(P.bodySource === 'sheet' && !review) ad.forceLegacy = true;
    // CHARACTER-REBUILD-006: 比較の A(本番の姿)・C(A の姿 + 顔を作り直した頭)はレガシーで見せる
    if(classKey === 'warrior' && reviewLegacyFace()) ad.forceLegacy = true;
    group.userData.costume = ad;
    group.traverse(o => { if(o.isMesh && !costumeKeepSubtree(ad, o)) ad.body.push(o); });
    if(!(classKey === 'warrior' && reviewLegacyFace())) loadMainCostume(def).then(st => {   // A / C は剣士の GLB を読まない
      if(st.status === 'error') giveUpNextLook(ad);
      else if(ad.next && !ad.strict && group === player) prefetchNextCast(classKey);
    });
    return ad;
  }

  /* 姿を捨てる時: 新メインを外し、複製の骨(Skeleton の骨テクスチャ)を解放する。geometry / Material は
     読み込みの控え(全インスタンス共有)なので解放しない(costumeShared の印 → disposePlayerPartTree が飛ばす) */
  function detachCostume(group){
    const ad = group && group.userData && group.userData.costume;
    if(!ad) return;
    if(HK && HK.owner === group) dropHawk();
    disableMainCostume(ad);
    if(ad.inst && ad.inst.skeleton) ad.inst.skeleton.dispose();   // 殻(輪郭線・X 線・影の代役)も同じ Skeleton を使う
    if(ad.plateFace && typeof ad.plateFace.dispose === 'function') ad.plateFace.dispose();   // 顔のテクスチャ(D、007)・板の顔(A / C)の GPU 資源とまばたきの timer
    ad.plateFace = null;
    ad.inst = null; ad.driver = null; ad.face = ad.expr = null; ad.outline = ad.outlineNear = ad.xray = ad.shadowProxy = null;
    ad.body.length = 0;
    group.userData.costume = null;
  }

  /* 描画の直前に 1 回。root(シーン)の直下の姿だけを見る(主人公・支援の姿・顔確認モードの姿はシーン直下に置かれる)。
     cam: そのシーンを描くカメラ(画面に映る大きさで LOD を選ぶ) */
  function syncCostumes(root, cam, rend){
    if(!root) return;
    if(root === scene){ clearShadowProxies(); castFolkShadows(); castFoeFigures(); }   // 影の描画が無いフレームでも、捨てた姿の代役を持ち続けない
    withShadowProxies(rend || (root === scene ? renderer : null));   // 影の代役(LOD2)を影の描画の間だけ見せる
    const ch = root.children;
    for(let i = 0; i < ch.length; i++){
      const ad = ch[i].userData && ch[i].userData.costume;
      if(ad) syncCostume(ad, root, cam);
    }
    if(root === scene && HK) placeHawk();   // 鷹(24-hawk.js)
    if(root === scene) markCostume();   // このフレームで決めた衣装を印にする(1 フレーム遅れない)
  }

  /* 画面の高さに対する姿の高さ(足元 → 頭の上)。カメラが無ければ 0(= ゲームの距離の LOD) */
  const _costumeLo = new THREE.Vector3(), _costumeHi = new THREE.Vector3();
  function costumeScreenFrac(ad, cam){
    if(!cam) return 0;
    const top = (ad.P.build && ad.P.build.stature) || 2.54;
    _costumeLo.set(0, 0, 0).applyMatrix4(ad.group.matrixWorld).project(cam);
    _costumeHi.set(0, top, 0).applyMatrix4(ad.group.matrixWorld).project(cam);
    return Math.abs(_costumeHi.y - _costumeLo.y) * 0.5;
  }

  function costumeWanted(ad){
    if(ad.review){
      // 実機確認: 選択・セーブに関係なく作業用 GLB。読めるまで・失敗したら出さない(syncCostume が姿を隠す)
      const st = costumeAssetState(ad.url);
      return (!ad.failed && st && st.status === 'ready') ? COSTUME_MAIN : COSTUME_LEGACY;
    }
    if(ad.failed || ad.forceLegacy) return COSTUME_LEGACY;
    const job = (ad.group === player) ? (state.job || null) : ad.job;
    const st = costumeAssetState(ad.url);
    return activeCostume({
      costumes: state.costumes, classKey: ad.classKey, job, charKey: ad.charKey,
      assetReady: !!(st && st.status === 'ready'),
    });
  }

  function syncCostume(ad, root, cam){
    if(ad.plateFace) syncPlateExpression(ad);   // 板の顔(A / C)・顔のテクスチャ(D)の自動の表情(テストモードだけにある)
    const want = costumeWanted(ad);
    if(want !== ad.mode){
      if(want === COSTUME_MAIN){ if(!enableMainCostume(ad)) return; }
      else disableMainCostume(ad);
    }
    if(ad.review && ad.mode !== COSTUME_MAIN){
      // 読み込みの間は姿を隠す(古い姿が一瞬見えて入れ替わらない)。通常プレイでは、失敗・NEXT_WAIT_MS を超えた時は今までの姿で遊べる
      const st = costumeAssetState(ad.url), broken = ad.failed || !st || st.status === 'error';
      if(ad.strict || (!broken && performance.now() - ad.since < NEXT_WAIT_MS)) reviewHideAll(ad);
      else if(ad.reviewHidden.length) reviewShowAll(ad);
      if(broken) giveUpNextLook(ad);
      return;
    }
    if(ad.mode !== COSTUME_MAIN) return;
    // 層を毎フレーム置き直す(ほかのコードが層 0 を足しても、新メインの間はレガシーを出さない)
    for(let i = 0; i < ad.hidden.length; i++) ad.hidden[i].o.layers.mask = COSTUME_HIDE_MASK;
    syncCostumeWeapon(ad);
    for(let i = 0; i < ad.swordHidden.length; i++) ad.swordHidden[i].o.layers.mask = COSTUME_HIDE_MASK;
    // 輪郭線の幅(レガシーの主人公の暗い線と同じ値)と、壁越しの影はゲームのシーンだけ
    const om = skinnedOutlineMaterial();
    om.uniforms.uWidth.value = ((root === scene && dotOn()) ? PLAYER_OUTLINE_WIDTH.dot : PLAYER_OUTLINE_WIDTH.normal) * (ad.def.outline || 1);
    // 壁越しの影は、ゲームのシーンだけ(顔確認モードは X 線シェルを隠す約束: 18-face-preview.js)
    const xv = root === scene;
    if(ad.xray) ad.xray.visible = xv;
    for(let i = 0; i < ad.swordXray.length; i++) ad.swordXray[i].visible = xv;
    ad.driver.sync();
    if(ad.P.shield && !(ad.group === player && motionNext())) shieldOnArm(ad.P);
    if(ad.def.hipSword) syncHipSword(ad);
    if(ad.face) syncCostumeExpression(ad);
    if(ad.shadowProxy) registerShadowProxy(ad.shadowProxy);
    // LOD: ゲームのカメラの距離は LOD1、近景(会話の寄り・顔確認モード)は LOD0
    const lod = setCostumeLod(ad.inst, pickCostumeLod(ad.inst.lod, costumeScreenFrac(ad, cam)));
    ad.outline.visible = lod !== 0;
    ad.outlineNear.visible = lod === 0;
  }

  /* 表情(Phase C): 手で選んだ表情(顔確認モード・イベント)が無ければ、主人公は戦闘の構え = 決意、被弾 = 苦痛(一時)。
     攻撃・移動・当たりには触らない(顔の骨を動かすだけ) */
  function syncCostumeExpression(ad){
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - (ad.exprT || now)) / 1000));
    ad.exprT = now;
    if(ad.exprManual) ad.expr.set(ad.exprManual);
    else if(ad.group === player && dialogueExprNow() && ALL_EXPRESSIONS.includes(state.dialogueExpr)) ad.expr.set(state.dialogueExpr);   // 台詞の表情(008。顔の骨の表情に無い名前は使わない)
    else if(ad.group === player){
      const hp = state.hp;
      if(ad.exprHp != null && hp < ad.exprHp) ad.expr.set('pain', { hold: 0.55 });
      ad.exprHp = hp;
      ad.expr.set(!state.dialogueActive && (state.combatStanceT || 0) > 0 ? 'determination' : 'neutral');   // 戦闘の構え = 決意(会話の間は通常。FINALIZATION-002)
    }
    ad.face.apply(ad.expr.step(dt));
  }
  /* 板の顔・顔のテクスチャ(A / C / D)の表情。顔の骨(B)の syncCostumeExpression と同じ決まり(docs/CHARACTER_EXPRESSION_SPEC.md §3):
     一時(hold)> 手で選んだ表情 > 台詞の表情 > 主人公の自動(被弾 = 苦痛 0.55 秒、戦闘の構え = 決意、他 = 通常)。
     支援の姿・顔確認モードの姿は、手で選んだ表情だけ(自動は主人公だけ) */
  /* 台詞の表情(008)。会話が終わったら捨てる(renderDialogueLine を通らない会話へ持ち越さない) */
  function dialogueExprNow(){
    if(!state.dialogueActive){ state.dialogueExpr = null; return null; }
    return state.dialogueExpr || null;
  }
  function syncPlateExpression(ad){
    const now = performance.now();
    let want = null;
    if(ad.group === player){
      const hp = state.hp;
      if(ad.exprHp != null && hp < ad.exprHp) ad.plateHold = { expr: 'pain', until: now + 550 };
      ad.exprHp = hp;
    }
    if(ad.plateHold && now < ad.plateHold.until) want = ad.plateHold.expr;
    else {
      ad.plateHold = null;
      if(ad.exprManual) want = ad.exprManual;
      /* 会話の間(開始・終了も)は通常、台詞に表情があればそれ(FINALIZATION-002 の決まり)。戦闘の構えの決意は会話の外だけ */
      else if(ad.group === player){
        const line = dialogueExprNow();   // 会話の外では捨てる(持ち越さない)
        want = state.dialogueActive ? (line || 'neutral') : (state.combatStanceT || 0) > 0 ? 'determination' : 'neutral';
      }
    }
    if(want && want !== ad.plateFace.cur) ad.plateFace.set(want);   // 同じ表情を毎フレーム当て直さない
  }
  /* 表情を選ぶ(null = 自動へ戻す)。hold 秒だけの一時的な表情は { hold }。顔の骨の無い姿は false */
  function setCostumeExpression(group, expr, opts){
    const ad = group && group.userData && group.userData.costume;
    if(ad && ad.plateFace){   // 板の顔(A / C、006)・顔のテクスチャ(D、007)
      if(opts && opts.hold){ ad.plateHold = { expr, until: performance.now() + opts.hold * 1000 }; return ad.plateFace.set(expr, opts); }
      ad.exprManual = expr || null;
      return ad.plateFace.set(expr || 'neutral', opts);
    }
    if(!ad || !ad.expr) return false;
    if(opts && opts.hold) return ad.expr.set(expr, opts);
    ad.exprManual = expr || null;
    if(!expr) return true;
    const ok = ad.expr.set(expr);
    // instant: 遷移を飛ばしてすぐ当てる(表情一覧の撮影用。ゲームでは使わない)
    if(ok && opts && opts.instant && ad.face){ ad.expr.step(1); ad.face.apply(ad.expr.pose); }
    return ok;
  }

  /* 共有の Material(全インスタンスで 1 つ)を 1 回だけ整える */
  //   world: 設定画準拠の作業用 GLB(実機確認)は、地形・敵と同じ世界の質感へ(CHARACTER-REBUILD-005)
  //   role: 役割を直接指定する時(新世代の GLB: 素材ごとの粗さ・法線を焼いたまま使う)
  function prepareCostumeMaterial(mat, world, role, lining, liningRed){
    if(!mat || mat.userData.costumePrepared) return;
    mat.userData.costumePrepared = true;
    const env = characterEnvMap();
    if(role){
      if(env){ mat.envMap = env; mat.envMapIntensity = NEXT_SURFACE.envMapIntensity; }
      attachCharacterShading(mat, _costumeV3);
      setCharacterShading(mat, role);
      if(lining) setCharacterLining(mat, lining, THREE.DoubleSide, !!liningRed);
      if(mat.normalScale) mat.normalScale.multiplyScalar(NEXT_SURFACE.normalScale);
      mat.needsUpdate = true;
      return;
    }
    if(env){ mat.envMap = env; mat.envMapIntensity = world ? WORLD_MATCH_SURFACE.envMapIntensity : 0.75; }
    attachCharacterShading(mat, _costumeV3);
    setCharacterShading(mat, world ? 'atlasWorld' : 'atlas');
    if(world){
      if(mat.normalScale) mat.normalScale.multiplyScalar(WORLD_MATCH_SURFACE.normalScale);
    }
    mat.needsUpdate = true;
  }

  function costumeKeepSubtree(ad, o){
    const P = ad.P;
    for(let n = o; n && n !== ad.group; n = n.parent){
      if(n === (ad.inst && ad.inst.root) || n === P.weapon || n === P.offhandWeapon || n === P.ring) return true;
    }
    return false;
  }

  /* 実機確認: 作業用 GLB が出せない間(読み込み中・失敗)は、姿(レガシーの体と武器)を全部隠す */
  //   毎フレーム見直す(読み込みの間・失敗の後に足されたメッシュ = 武器の持ち替えなども隠す)
  function reviewHideAll(ad){
    ad.group.traverse(o => {
      if(!o.isMesh || o.layers.mask === COSTUME_HIDE_MASK) return;
      ad.reviewHidden.push({ o, mask: o.layers.mask });
      o.layers.mask = COSTUME_HIDE_MASK;
    });
  }
  function reviewShowAll(ad){
    ad.reviewHidden.forEach(h => { h.o.layers.mask = h.mask; });
    ad.reviewHidden.length = 0;
  }

  function enableMainCostume(ad){
    const st = costumeAssetState(ad.url);
    if(!st || st.status !== 'ready') return false;
    if(!ad.inst){
      try{
        ad.inst = instantiateCostume(st, { weaponNode: ad.def.weaponNode, offhandNode: ad.def.offhandNode || ad.def.arrowNode, extraNodes: ad.def.extraNodes });
        prepareCostumeMaterial(ad.inst.material, ad.review, ad.def.shading, ad.def.lining, ad.def.liningRed);
        // CHARACTER-REBUILD-010: 顔が表情の絵を持つ別メッシュの GLB(表情の入口は板の顔・顔テクスチャと同じ plateFace)
        if(ad.def.atlasFace){
          if(!ad.inst.faceMesh) throw new Error('the face mesh is missing');
          ad.plateFace = createAtlasFace(ad.inst.faceMesh);
          prepareCostumeMaterial(ad.inst.faceMesh.material, ad.review, ad.def.shading);
        }
        const pivots = {};
        RIG_BONES.forEach(b => { if(b.legacy) pivots[b.name] = ad.P[b.legacy]; });
        const missing = RIG_BONES.filter(b => b.legacy && !pivots[b.name]).map(b => b.name);
        if(missing.length) throw new Error('legacy pivots missing: ' + missing.join(','));
        ad.driver = createPivotDriver(ad.inst, pivots, ad.group, ad.group === player ? motionNextLayer() : null, ad.def.follow);
        // CHARACTER-REBUILD-005 Phase C: 顔の骨がある GLB だけ表情を出す(無ければ null = これまで通り)
        ad.face = createFaceDriver(ad.inst);
        ad.expr = ad.face ? createExpressionState(ad.job || state.job || ad.classKey, ad.face.unit) : null;
        // K0(CHARACTER-REBUILD-004-C): GLB の骨格がこの体の行と合わなければ付けない(裂けた姿を黙って出さない)
        if(ad.P.build){
          const bad = rigRestMismatch(ad.driver.restPos, ad.P.build);
          if(bad.length) throw new Error('rest pose does not match the body: ' +
            bad.map(m => m.bone + ' ' + m.d.toFixed(3) + 'm').join(', '));
        }
        // 殻は軽い形(輪郭だけなので細部は要らない)。壁越しの影 = LOD2。輪郭線:
        //   ゲームの距離 = LOD2 の殻、近景(本体 LOD0)= LOD1 の殻(髪の房の輪郭を残す)。syncCostume で LOD と一緒に切り替える
        // 殻を視線の奥へ下げる量はレガシーの 2 倍: 間引いた LOD の殻が袖と胴の隙間から楔の形で見えた(顔確認モードの撮影)
        const oo = { width: PLAYER_OUTLINE_WIDTH.normal, push: ad.def.outlinePush || PLAYER_OUTLINE_PUSH * 2 };
        const farSrc = ad.inst.lod2 || ad.inst.lod1 || ad.inst.body;
        ad.outline = makeSkinnedOutline(farSrc, ad.inst.skeleton, oo);
        ad.outlineNear = makeSkinnedOutline(ad.inst.lod1 || ad.inst.body, ad.inst.skeleton, oo);
        ad.xray = makeSkinnedXray(farSrc, ad.inst.skeleton);
        ad.inst.body.parent.add(ad.outline);
        ad.inst.body.parent.add(ad.outlineNear);
        ad.inst.body.parent.add(ad.xray);
        // 影: 本体の LOD の代わりに LOD2 の代役が落とす(影はぼけるので粗い形で足りる。三角形を減らす)
        if(ad.inst.lod2){
          ad.inst.body.castShadow = false;
          if(ad.inst.lod1) ad.inst.lod1.castShadow = false;
          ad.shadowProxy = makeSkinnedShadowProxy(ad.inst.lod2, ad.inst.skeleton);
          ad.inst.body.parent.add(ad.shadowProxy);
        }
        ad.inst.body.userData.costumeBody = true;
        // 共有の geometry / Material(読み込みの控え)を、レガシーの片付け(disposePlayerPartTree)が解放しない印
        ad.inst.root.traverse(o => { if(o.isMesh) o.userData.costumeShared = true; });
      }catch(err){
        console.error('[costume] could not attach the main costume ' + ad.url +
          (ad.strict ? '; review mode: nothing shown in its place' : '; showing the legacy body instead'), err);
        if(ad.plateFace && ad.def.atlasFace){ ad.plateFace.dispose(); ad.plateFace = null; }
        if(ad.inst && ad.inst.skeleton) ad.inst.skeleton.dispose();   // 途中まで作った複製の骨テクスチャ(殻も同じ Skeleton)
        ad.inst = null; ad.driver = null; ad.face = ad.expr = null; ad.outline = ad.outlineNear = ad.xray = ad.shadowProxy = null;
        ad.failed = String(err && err.message || err);
        recordCostumeProblem(ad.url, 'attach failed: ' + ad.failed, { log: false });   // 問題の記録(帯・E2E が読む)
        return false;
      }
    }
    if(ad.review) reviewShowAll(ad);   // 付け終わってから(失敗した時はレガシーの姿を 1 フレームも出さない)
    ad.group.add(ad.inst.root);
    // レガシーの体(武器・オフハンド・足元の輪の外)を層 31 へ
    ad.hidden.length = 0;
    ad.body.forEach(o => {
      if(!o.parent || costumeKeepSubtree(ad, o)) return;   // 外された部品・後から武器の枠へ移ったものは触らない
      ad.hidden.push({ o, mask: o.layers.mask });
      o.layers.mask = COSTUME_HIDE_MASK;
    });
    ad.mode = COSTUME_MAIN;
    return true;
  }

  function disableMainCostume(ad){
    releaseCostumeSword(ad);
    ad.hidden.forEach(h => { h.o.layers.mask = h.mask; });
    ad.hidden.length = 0;
    if(ad.inst && ad.inst.root.parent) ad.inst.root.parent.remove(ad.inst.root);
    ad.mode = COSTUME_LEGACY;
  }

  /* レガシーの武器の枠(P.weapon)が衣装の武器と同じ種類なら、中身を GLB の剣へ。持ち替え(P.weapon の作り直し)を見張る */
  function syncCostumeWeapon(ad){
    const host = ad.P.weapon || null;
    if(host === ad.swordHost) return;
    releaseCostumeSword(ad);
    ad.swordHost = host;
    if(ad.def.shield && ad.inst && ad.inst.offhand){   // 盾: 今のゲームに相手の部品が無いので、専用の枠を腰の下に作る。武器を持ち替えても腕に残る
      ad.P.shield = new THREE.Group(); ad.P.waist.add(ad.P.shield);
      ad.offhandClone = dressCostumeWeapon(ad, ad.P.shield, ad.inst.offhand); ad.offhandClone.position.z = ad.def.offhandOut || 0; shieldOnArm(ad.P);
    }
    if(!host || !ad.inst || !ad.inst.weapon || host.userData.weaponKey !== ad.def.weaponKey) return;
    ad.swordClone = dressCostumeWeapon(ad, host, ad.inst.weapon);
    if(ad.def.book) dressCostumeBook(ad, host);
    if(ad.def.arrowNode && ad.inst.offhand) dressCostumeBow(ad, host);
    else if(!ad.def.shield && ad.inst.offhand && ad.P.offhandWeapon) {
      ad.offhandClone = dressCostumeWeapon(ad, ad.P.offhandWeapon, ad.inst.offhand);
      if(ad.def.offhandTrue) ad.offhandClone.scale.x = Math.sign(ad.P.offhandWeapon.scale.x) || 1;   // 左手側の入れ物は左右反転(以前の双剣用)。刃に表裏のある武器は元の形へ戻す
    }
  }
  /* 本: 背(武器の部品)の枠へ、片側 2 つ(2 つめは縦の軸を保って裏返す)とめくれる頁を足す。開きは poseBook */
  function dressCostumeBook(ad, host){
    const E = ad.inst.extra || {}, B = ad.book = { a: new THREE.Group(), b: new THREE.Group(), leaf: null };
    const put = (src, to)=>{
      const m = src.clone(); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.name = 'costume-book';
      m.traverse(o => { if(o.isMesh){ o.castShadow = true; o.receiveShadow = false; o.userData.costumeWeapon = o.userData.costumeShared = true; } });
      to.add(m); return m;
    };
    if(E.book_half) [B.a, B.b].forEach(g => {
      const m = put(E.book_half, g), shell = costumeShellGeometry(E.book_half); if(g === B.b) m.rotation.x = Math.PI;
      addOutline(m, ad.P.outlineOpts || { always: true });
      m.traverse(o => { if(o.userData.outlineKind === 'dark' && ad.swordLine) o.material = ad.swordLine; if(shell && o.userData.isOutline) o.geometry = shell; });
      host.add(g);
    });
    if(ad.P.weaponAura){ B.aura = ad.P.weaponAura; B.auraY = B.aura.position.y; B.aura.position.y = 0; }   // 特別な武器のオーラは、杖の先の高さではなく本に付ける
    if(E.book_page){ B.leaf = put(E.book_page, host); B.leaf.castShadow = false; }
    poseBook(B, 0, 1);
  }
  /* open = 開き(0..1)、page = 頁のめくれ(0..1。右の頁から左の頁へ) */
  function poseBook(B, open, page){
    const f = BOOK.open * open, dx = BOOK.lift * Math.sin(f);
    B.a.rotation.y = f; B.b.rotation.y = -f; B.a.position.x = B.b.position.x = dx;
    if(B.leaf){ B.leaf.visible = open > 0.6 && page > 0.02 && page < 0.98; B.leaf.position.x = dx + 0.004; B.leaf.rotation.y = -f * (1 - 2 * page); }
  }
  /* 弓: 番える矢を弓の枠へ足し、弦(2 本の線)は今のものを新しい弓の先へ張り直す */
  function dressCostumeBow(ad, host){
    const a = ad.arrowClone = ad.inst.offhand.clone(), P = ad.P;
    a.position.set(0, 0, 0); a.quaternion.identity(); a.scale.set(1, 1, 1); a.name = 'costume-arrow'; a.visible = false;
    a.traverse(o => { if(o.isMesh){ o.castShadow = true; o.receiveShadow = false; o.userData.costumeWeapon = o.userData.costumeShared = true; } });
    host.add(a);
    ad.bowTips = { up: P.bowTipUp, down: P.bowTipDown };
    const B = (NEXT_CLASS[ad.def.look || ad.classKey].cfg.bow) || BOW, up = B.up || [B.tip.x, B.tip.y], dn = B.down || [B.tip.x, -B.tip.y];
    P.bowTipUp = { x: up[0], y: up[1], z: 0 }; P.bowTipDown = { x: dn[0], y: dn[1], z: 0 };
    (P.bowSegs || []).forEach(m => {
      const i = ad.swordHidden.findIndex(h => h.o === m); if(i >= 0){ m.layers.mask = ad.swordHidden[i].mask; ad.swordHidden.splice(i, 1); }
      fitSegment(m, ...(m === P.bowSegs[0] ? up : dn), 0, B.brace, 0, 0);
    });
  }
  /* 武器の輪郭線・壁越しの影の殻だけに使う粗い形(tools/blender/nextgen/shell_lod.mjs)。頂点は武器と共有し、面の並びだけ別。
     1 キャラクター 35,000 三角形の上限(DEC-048 E-2)を守るため。無い武器は null(武器と同じ形の殻)。GLB ごとに 1 度だけ作る */
  const _shellGeos = new WeakMap();
  function costumeShellGeometry(node){
    const b64 = node.isMesh && node.userData.sf_shell;
    if(!b64) return null;
    let g = _shellGeos.get(node.geometry);
    if(!g){
      g = new THREE.BufferGeometry();
      for(const k in node.geometry.attributes) g.setAttribute(k, node.geometry.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer), 1));
      _shellGeos.set(node.geometry, g);
    }
    return g;
  }
  function dressCostumeWeapon(ad, host, node){
    const sword = node.clone();
    sword.position.set(0, 0, 0); sword.rotation.set(0, 0, 0); sword.scale.set(1, 1, 1);
    sword.name = 'costume-weapon';
    sword.traverse(o => { if(o.isMesh){ o.castShadow = true; o.receiveShadow = false; o.userData.costumeWeapon = true; o.userData.costumeShared = true; } });
    const shellGeo = costumeShellGeometry(node);
    // レガシーの武器のメッシュを隠す(特別な武器のオーラ = P.weaponAura と、魔法などの効果 noOutline は残す)
    host.traverse(o => {
      if(!o.isMesh) return;
      for(let n = o; n && n !== host; n = n.parent){ if(n === ad.P.weaponAura || n.userData.noOutline) return; }
      ad.swordHidden.push({ o, mask: o.layers.mask });
      o.layers.mask = COSTUME_HIDE_MASK;
    });
    host.add(sword);
    addOutline(sword, ad.P.outlineOpts || { always: true });
    if(ad.def.outline){   // 体の輪郭線と同じ倍率で剣の暗い線も細くする(材質はこの剣だけの複製)
      sword.traverse(o => {
        if(o.userData.outlineKind !== 'dark' || !o.material.uniforms) return;
        if(!ad.swordLine){ ad.swordLine = o.material.clone(); ad.swordLine.uniforms.uWidth.value *= ad.def.outline; }
        o.material = ad.swordLine;
      });
    }
    addXrayShell(sword);
    if(shellGeo) sword.traverse(o => { if(o.userData.isOutline || o.userData.isXray) o.geometry = shellGeo; });
    sword.traverse(o => { if(o.userData.isXray) ad.swordXray.push(o); });
    return sword;
  }

  /* CHARACTER-REBUILD-NEXT: 左腰の剣。鞘(体のメッシュ)の骨が決まった後に、納めた剣を鞘へぴったり合わせる。
     ほかの武器を持っている間は、剣は鞘に納めたまま見せる(鞘だけにならない) */
  const _hipM = new THREE.Matrix4(), _hipM2 = new THREE.Matrix4();
  function syncHipSword(ad){
    const bone = ad.inst.bones.sheath, M = (ad.group === player && motionNextLayer()) || (ad.hipRest || (ad.hipRest = createMotionNext(ad.def.look ? NEXT_CLASS[ad.def.look].cfg : {})));
    if(!bone) return;
    // 剣を隠している間(顔の確認画面)は、鞘に納めた別の剣を見せる
    let s = ad.swordClone && ad.swordHost && ad.swordHost.visible !== false ? ad.swordClone : null, seat = null;
    if(s){
      if(ad.group !== player) seat = null;   // 支援・見本の姿は、主人公の抜刀・納刀に合わせない(剣は手に持つ)
      else if(motionNext()) seat = M.gripped ? M.seat() : M.seat(1 - weaponBlend(state.weapon));
      else if(!state.usingAltWeapon && weaponBlend(state.weapon) > 0.5) seat = M.seat(0);   // 今の型で見る時(motion=old)は途中を作らず、半分で切り替える
    } else {
      if(!ad.swordSpare){
        ad.swordSpare = ad.inst.weapon.clone(); ad.swordSpare.name = 'costume-weapon-hip';
        ad.swordSpare.traverse(o => { if(o.isMesh){ o.castShadow = true; o.receiveShadow = false; o.userData.costumeWeapon = o.userData.costumeShared = true; } });
        ad.inst.root.add(ad.swordSpare);
      }
      s = ad.swordSpare; seat = M.seat(0);
    }
    if(ad.swordSpare) ad.swordSpare.visible = s === ad.swordSpare;
    if(!seat){ s.position.set(0, 0, 0); s.quaternion.identity(); s.scale.set(1, 1, 1); return; }
    bone.updateWorldMatrix(true, false);
    _hipM.copy(bone.matrixWorld).multiply(_hipM2.copy(ad.driver.rest.sheath).invert()).multiply(seat.rest).multiply(_hipM2.makeTranslation(0, -seat.slide, 0));
    s.parent.updateWorldMatrix(true, false);
    _hipM.premultiply(_hipM2.copy(s.parent.matrixWorld).invert()).decompose(s.position, s.quaternion, s.scale);
  }

  function releaseCostumeSword(ad){
    ad.swordHidden.forEach(h => { h.o.layers.mask = h.mask; });
    ad.swordHidden.length = 0;
    if(ad.swordClone && ad.swordClone.parent) ad.swordClone.parent.remove(ad.swordClone);
    ad.swordClone = null;
    if(ad.offhandClone && ad.offhandClone.parent) ad.offhandClone.parent.remove(ad.offhandClone);
    ad.offhandClone = null;
    if(ad.P.shield){ if(ad.P.shield.parent) ad.P.shield.parent.remove(ad.P.shield); ad.P.shield = null; }
    if(ad.book){ if(ad.book.aura) ad.book.aura.position.y = ad.book.auraY; [ad.book.a, ad.book.b, ad.book.leaf].forEach(g => { if(g && g.parent) g.parent.remove(g); }); ad.book = null; }
    if(ad.arrowClone){ if(ad.arrowClone.parent) ad.arrowClone.parent.remove(ad.arrowClone); ad.arrowClone = null; }
    if(ad.bowTips){ if(ad.P.weapon === ad.swordHost){ ad.P.bowTipUp = ad.bowTips.up; ad.P.bowTipDown = ad.bowTips.down; } ad.bowTips = null; }
    if(ad.swordLine){ ad.swordLine.dispose(); ad.swordLine = null; }
    ad.swordXray.length = 0;
    ad.swordHost = null;
  }

  /* 設定メニューの切り替え(今の職の 新メイン ↔ レガシー)。セーブへ純追加の項目で残る */
  function toggleCurrentCostume(){
    const ck = state.classDef && state.classDef.key;
    if(!ck || !hasMainCostume(ck) || !mainCostumeRequested(location.search)) return false;
    state.costumes = toggledCostumes(state.costumes, ck);
    saveGame();
    return true;
  }
  function currentCostumeLabel(){
    const cd = state.classDef;
    if(!cd || cd.charKey || !hasMainCostume(cd.key)) return 'レガシー';
    return costumeLabel(selectedCostume(state.costumes, cd.key));
  }

  /* 検証用(E2E・性能計測。?dev=1 の時だけ window.__costume で公開) */
  function costumeDebugInfo(){
    const ad = player && player.userData && player.userData.costume;
    const out = { active: ad ? ad.mode : COSTUME_LEGACY, attached: !!ad, selected: null, asset: null, stats: null,
                  hidden: 0, sword: false, failed: null, bones: null, review: null };
    if(state.classDef) out.selected = selectedCostume(state.costumes, state.classDef.key);
    if(!ad) return out;
    const st = costumeAssetState(ad.url);
    out.asset = st ? { status: st.status, ms: Math.round(st.ms), error: st.error, url: ad.url } : null;
    out.stats = costumeStats(st);
    out.hidden = ad.hidden.length;
    out.sword = !!ad.swordClone;
    out.lod = ad.inst ? ad.inst.lod : null;
    out.failed = ad.failed || null;
    out.next = ad.next;
    out.review = ad.strict ? { file: ad.def.file, commit: ad.def.commit, version: ad.def.version, hidden: ad.reviewHidden.length } : null;
    out.face = ad.face ? { bones: ad.face.names.slice(), unit: +ad.face.unit.toFixed(4), expression: ad.expr.cur, target: ad.expr.target } : null;
    out.plateFace = ad.plateFace ? { expression: ad.plateFace.cur } : null;   // CHARACTER-REBUILD-006: 板の顔の表情(A / C)
    if(ad.inst && ad.mode === COSTUME_MAIN){
      out.bones = {};
      const v = new THREE.Vector3();
      ad.group.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(ad.group.matrixWorld).invert();
      Object.keys(ad.inst.bones).forEach(k => {
        ad.inst.bones[k].getWorldPosition(v).applyMatrix4(inv);
        out.bones[k] = [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
      });
      out.pivots = {};
      RIG_BONES.forEach(b => {
        const pv = b.legacy && ad.P[b.legacy];
        if(!pv) return;
        pv.getWorldPosition(v).applyMatrix4(inv);
        out.pivots[b.name] = [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
      });
    }
    return out;
  }
  if(DEV_UI){
    window.__costume = {
      info: costumeDebugInfo,
      toggle: toggleCurrentCostume,
      set(id){ const ck = state.classDef && state.classDef.key; if(!ck) return false;
               state.costumes = sanitizeCostumes(Object.assign({}, state.costumes, { [ck]: id })); return true; },
      ready(){ return loadMainCostume(MAIN_COSTUMES.warrior).then(e => e.status); },
      problems: costumeAssetProblems,
      expression(expr, opts){ return setCostumeExpression(player, expr, opts); },
      faceShot(kind, seconds){ return typeof requestFaceShot === 'function' ? requestFaceShot(kind, seconds) : false; },   // 008: 顔の寄り(D / E だけ)
      // 比較用(同じ場面で前後を撮る): 作業用 GLB の質感を、世界に合わせる前(atlas)/ 後(atlasWorld)へ切り替える
      world(on){
        const ad = player && player.userData && player.userData.costume;
        const mat = ad && ad.inst && ad.inst.material;
        if(!mat || !ad.review || ad.def.shading) return false;
        if(!mat.userData.worldBase) mat.userData.worldBase = { ns: mat.normalScale ? mat.normalScale.x : 1, env: mat.envMapIntensity };
        const wb = mat.userData.worldBase, k = on ? 1 : 1 / WORLD_MATCH_SURFACE.normalScale;
        if(on !== (mat.userData.csRole === 'atlasWorld')){
          if(mat.normalScale) mat.normalScale.setScalar(wb.ns * (on ? 1 : k));
          mat.envMapIntensity = on ? WORLD_MATCH_SURFACE.envMapIntensity : 0.75;
          setCharacterShading(mat, on ? 'atlasWorld' : 'atlas');
        }
        return mat.userData.csRole;
      },
    };
  }

  /* 表示中の衣装の印: <html data-costume="main:<id>:<design>:<version>" | "legacy">。通常プレイとテストモードの両方で
     書く(E2E が両方で読み、同じ版が出ていることを確かめる)。開発用 UI(?dev=1)では、新メインを選んでいるのに
     読み込み・取り付けに失敗してレガシーを出している時、画面の上に帯で知らせる(黙って旧い姿へ戻さない) */
  var _costumeMarkPrev = null, _costumeBanner = null;   // var: syncCostumes がこの行より先に走る(連結順)ので TDZ を避ける
  function markCostume(){
    const ad = player && player.userData && player.userData.costume;
    const mark = ad ? costumeMarker(ad.mode, ad.def) : COSTUME_LEGACY;
    if(mark !== _costumeMarkPrev){
      document.documentElement.dataset.costume = mark;
      _costumeMarkPrev = mark;
    }
    if(!DEV_UI) return;
    if(ad && ad.strict){ if(reviewModel() === 'E') reviewFaceFrame(); markReviewCostume(ad); return; }
    if(reviewLegacyFace()){ reviewFaceFrame(); markReviewModel(); return; }
    let msg = '';
    if(ad && ad.mode !== COSTUME_MAIN && (ad.next || selectedCostume(state.costumes, ad.classKey) === COSTUME_MAIN)){
      const st = costumeAssetState(ad.url);
      if(ad.failed) msg = 'costume attach failed: ' + ad.url + ' — ' + ad.failed;
      else if(st && st.status === 'error') msg = 'costume load failed: ' + ad.url + ' — ' + st.error;
    }
    if(msg && !_costumeBanner){
      _costumeBanner = document.createElement('div');
      _costumeBanner.id = 'costume-error';
      _costumeBanner.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:6px 10px;'
        + 'background:#a01818;color:#fff;font:12px/1.4 monospace;pointer-events:none;white-space:pre-wrap';
      document.body.appendChild(_costumeBanner);
    }
    if(_costumeBanner){
      _costumeBanner.textContent = msg ? '[DEV] ' + msg + ' (legacy body shown)' : '';
      _costumeBanner.style.display = msg ? 'block' : 'none';
    }
  }
  /* 実機確認の帯: 使っている GLB(ファイル名・commit・版)・読み込みの状態と時間・FPS。失敗は赤 */
  var _reviewBadge = null, _reviewBadgeT = 0;
  function markReviewCostume(ad){
    const now = performance.now();
    if(_reviewBadge && now - _reviewBadgeT < 500) return;
    _reviewBadgeT = now;
    if(!_reviewBadge){
      _reviewBadge = document.createElement('div');
      _reviewBadge.id = 'review-costume';
      _reviewBadge.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:3px 8px;'
        + 'font:11px/1.35 monospace;pointer-events:none;white-space:pre-wrap;color:#fff';
      document.body.appendChild(_reviewBadge);
    }
    const st = costumeAssetState(ad.url), d = ad.def;
    const err = ad.failed ? 'attach failed: ' + ad.failed : (st && st.status === 'error' ? st.error : null);
    const status = err ? 'ERROR' : ad.mode === COSTUME_MAIN ? 'OK' : 'loading';
    const ps = (typeof perfStats === 'function') ? perfStats() : null;
    const info = renderer && renderer.info ? renderer.info.render : null;
    const lines = ['[REVIEW] ' + d.file + ' · commit ' + d.commit + ' · v ' + d.version + ' · ' + status +
      (st && st.ms ? ' · load ' + Math.round(st.ms) + 'ms' : '') +
      (ad.inst ? ' · LOD' + ad.inst.lod : '') +
      (ps && ps.fps ? ' · ' + ps.fps.toFixed(0) + 'fps' : '') +
      (info ? ' · ' + info.calls + ' draws · ' + (info.triangles / 1000).toFixed(1) + 'k tris' : '')];
    if(err) lines.push(ad.url + ' — ' + err + ' (nothing shown in its place)');
    _reviewBadge.textContent = lines.join('\n');
    _reviewBadge.style.background = err ? '#a01818' : 'rgba(20,40,70,0.78)';
    document.documentElement.dataset.reviewCostume = status;
  }
  preloadMainCostumes();
