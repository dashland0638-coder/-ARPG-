// メインループ・移動・カメラ演出
// (13-update-loop.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     UPDATE LOOP
  ========================================================= */
  const COMBAT_AUTO_CAMERA_ROTATION_FACTOR = 0.18;

  function updateInput(dt){
    let ix=0, iy=0;
    if(keys['KeyW']||keys['ArrowUp']) iy -= 1;
    if(keys['KeyS']||keys['ArrowDown']) iy += 1;
    if(keys['KeyA']||keys['ArrowLeft']) ix -= 1;
    if(keys['KeyD']||keys['ArrowRight']) ix += 1;

    // small deadzone so the virtual stick doesn't drift at rest
    const tmMag = Math.sqrt(touchMove.x*touchMove.x + touchMove.y*touchMove.y);
    if(tmMag > 0.18){ ix += touchMove.x; iy += touchMove.y; }

    // camera rotation: keyboard Q/E, touch buttons, gamepad right stick
    let camRot = 0;
    if(keys['KeyQ']) camRot -= 1;
    if(keys['KeyE']) camRot += 1;
    camRot += state.camRotateTouch || 0;

    const gp = pollGamepad();
    if(gp){
      const ax0 = gp.axes[0]||0, ax1 = gp.axes[1]||0;
      if(Math.abs(ax0)>0.15) ix += ax0;
      if(Math.abs(ax1)>0.15) iy += ax1;
      const rx = gp.axes[2]||0;
      if(Math.abs(rx)>0.15) camRot += rx;

      if(btnPressed(gp,0)) tryJump();      // A / Cross
      const atkNow = !!(gp.buttons[2] && gp.buttons[2].pressed);
      const atkWas = !!gpPrev[2];
      if(atkNow && !atkWas) attackInputDown();
      if(!atkNow && atkWas) attackInputUp();
      gpPrev[2] = atkNow;    // X / Square (tap = attack, hold = charge)
      const skillNow = !!(gp.buttons[3] && gp.buttons[3].pressed);
      const skillWas = !!gpPrev[3];
      if(skillNow && !skillWas) skillInputDown();
      if(!skillNow && skillWas) skillInputUp();
      gpPrev[3] = skillNow;  // Y / Triangle (skill button)
      if(btnPressed(gp,1)) tryDodge();     // B / Circle
      if(btnPressed(gp,7)) tryUltimate();   // R2 / RT (ultimate)
      if(btnReleased(gp,7)) releaseUltimate();
      if(btnPressed(gp,6)) castSkill2();   // L2 / LT (skill 2)
      if(btnPressed(gp,4)) interact();     // L1 / LB
      if(btnPressed(gp,5)) usePotion();    // R1 / RB
      if(btnPressed(gp,9) || btnPressed(gp,8)) toggleMenu(); // Start/Select
      if(btnPressed(gp,12)) toggleScenarioSelect(); // D-pad up
      if(btnPressed(gp,13)) toggleAppraisal();      // D-pad down
      if(btnPressed(gp,14)) castBossSkill3();       // D-pad left (skill 3)
      // D-pad右はゲームプレイ中どのアクションにも割り当てられていない
      // 空きボタン。Combat Test Arena専用(state.testMode以外は
      // arenaCycleSpawn()内で即return)の巡回スポーンに使う(#10)
      if(btnPressed(gp,15)) arenaCycleSpawn();
    }
    updateHoldInputs(dt);
    updateMageOrbs(dt);
    updatePhantomDecoys(dt);   // 幻影歩法が置いた幻影(WORK 4)
    updatePlatforms(dt);
    // カメラ左右反転設定: Q/E・タッチ・右スティック、どの入力元から来た
    // ものでも合算後にまとめて反転させれば済む
    if(camInvertOn) camRot = -camRot;
    const manualCamInput = Math.abs(camRot)>0.01;
    // ボス戦ロックオン中は手動回転を無視する(updateCamera側が
    // camYawを自動で操作するため、Q/E・タッチ・右スティックが
    // 割り込むと綱引きになって毎フレーム震える)
    if(manualCamInput && !findLockOnBoss()){ state.camYaw += camRot * 1.9 * dt; }

    ix = Math.max(-1,Math.min(1,ix));
    iy = Math.max(-1,Math.min(1,iy));
    state.moveInput.x = ix;
    state.moveInput.y = iy;

    // カメラ自動追従: 進行方向へゆっくりカメラを回し、ミニマップ頼みに
    // ならなくても先の様子・敵の有無が画面で見えるようにする。手動で
    // 回した直後(camAutoResumeT秒)・ボスロックオン中は割り込まない
    if(manualCamInput) camAutoResumeT = 1.4;
    else if(camAutoResumeT > 0) camAutoResumeT -= dt;
    const moveMag = Math.sqrt(ix*ix + iy*iy);
    // 幽霊船も含め、全ての場所で同じように進行方向へ回る(GXR-003-2、DEC-081)
    if(camAutoOn && !manualCamInput && camAutoResumeT<=0 && moveMag>0.35 && !TURN.hold && !findLockOnBoss() && !frameTurn){
      const combatAutoRotateFactor = shouldDampenAutoCameraRotationInCombat() ? COMBAT_AUTO_CAMERA_ROTATION_FACTOR : 1;
      const desiredYaw = state.facing + Math.PI;
      // 修正案3: 進む/下がる方向への小さな向き直しは違和感が出やすいので
      // ゆっくり、真横への大きな向き直しは今の速度(3倍速)のまま、という
      // 緩急を付ける。現在のcamYawとdesiredYawの角度差(0=前後、90°=真横)を
      // sinカーブに通し、前後で30%・真横で100%(=現行速度そのまま)になる
      // よう速度係数を作る。1-k^dtの収束レートをm倍にするには減衰定数kを
      // k^mへ置き換えればよい(k^(m*dt) = (k^m)^dt)
      //
      // 追加調整: 後ろに下がる(移動方向を反転する)瞬間、desiredYawが
      // 180°反転してcamYawとの差が0→90°→180°(=前後→真横→前後)を
      // 一気に横切るため、素のsinカーブだと中間の「真横」区間で
      // 一瞬フル速度(=3倍速)まで跳ね上がり、そこが体感の大部分を
      // 占めて「反転時だけ急に速く回る」ように見えていた。sinを3乗して
      // 0°/180°付近の緩やかな区間を大きく広げ、フル速度になるのは
      // 真横に近い狭い範囲だけに絞ることで、反転時の体感も含めて
      // 全体になめらかにした(真横への意図的な素早い振り向きの速さは
      // 変えていない)
      let diff = ((desiredYaw - state.camYaw + Math.PI) % (Math.PI*2) + Math.PI*2) % (Math.PI*2) - Math.PI;
      const speedFactor = 0.30 + 0.70*Math.pow(Math.sin(Math.abs(diff)), 3);   // diffは[-π,π]なのでsin(|diff|)は前後で0、真横(π/2)で最大の1
      const baseDecay = 0.82*0.82*0.82;   // 真横(=従来の基準速度)での減衰定数
      /* 戦闘の間は、自動で回る速さに上限を付ける(毎秒 60 度。core/battle-framing.js)。探索では今までどおり */
      const turnMax = cameraInFight() ? TURN_MAX_FIELD : Infinity;
      state.camYaw = turnCamToward(state.camYaw, desiredYaw, 1-Math.pow(baseDecay, speedFactor*combatAutoRotateFactor*dt), turnMax, dt);
    }
  }
  let camAutoResumeT = 0;

  function shouldDampenAutoCameraRotationInCombat(){
    const rangeSq = COMBAT_CAMERA_RANGE * COMBAT_CAMERA_RANGE;
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || en.dead || en.dormant || en.knockedDown || en.isBoss || !en.group || !en.group.position) continue;
      if(state.pos.distanceToSquared(en.group.position) > rangeSq) continue;
      const punish = punishWindowState(en);
      const activeThreat = punish.midWindup || en.chargeState==='dash' || en.jumpState==='air' || en.ghostState==='lunge';
      if(activeThreat) return true;
    }
    return false;
  }

  /* 攻撃ボタン(オートコンボ、STEP 3-A.2)

     タップでも長押しでも通常攻撃。押している間は、既存の attackCD が
     明けるたびに tryAttack() を1回だけ呼ぶ ―― これが「長押し＝
     オートコンボ」の実体で、新しいタイマーも新しい攻撃速度補正も
     持たない。攻撃間隔は従来どおり state.attackCD(剣士なら
     classDef.atkCooldown 0.52秒 × attackCooldownMul())だけが決める。

     以前ここにあった「0.5秒以上押し続けたら溜め攻撃へ昇格させる」
     tap/hold 判定(ATTACK_TAP_THRESHOLD / state.charging / chargeT /
     chargeCD / スタミナの継続消費)は廃止した。溜め技だった variant
     'dash' は、スキルボタン側の選択肢(state.skillChoice)へ移してある
     ―― 技の定義そのもの(威力・移動・VFX・CLIPS[].dash のモーション)は
     一切変えていない。renderSkillPanel(12-progression-ui.js)参照。

     スキルボタン側の溜め(state.skillCharging)は今回の対象外で、
     従来どおりそのまま残っている。 */
  let attackHeldStart = null;   // 押下中なら押し始めの時刻、離していれば null

  function attackInputDown(){
    resumeAudioFromInput();   // ゲーム開始後は音の持ち主の調整を通す(14-hud-boot.js)
    if(!state.started||state.paused||state.dialogueActive||state.paralyzed) return;
    /* 回避で転がっている間に押した攻撃は捨てずに預かり、転がり終わった所で回避攻撃として出す
       (以前は捨てていたので、早めに押すと不発だった。出すのは updateHoldInputs) */
    if(state.dodging){ state.dodgeAttackQueued = true; return; }
    if(attackHeldStart!=null) return; // already held (e.g. key auto-repeat)
    if(state.skillCharging || skillHeldStart!=null) return; // can't attack while a skill is in progress
    /* 処刑できる間は、攻撃の入力が処刑になる(CH1 中央メッセージ削減)。ボタンの表示は
       updateExecutePrompt() が「処刑」に切り替える。成立の条件は tryExecution() のまま。
       押しっぱなしのオートコンボは始めない(処刑の後に通常攻撃が勝手に出ないように) */
    if(tryExecution()) return;
    attackHeldStart = performance.now();
    // 押した瞬間に1発目。2発目以降は updateHoldInputs() が attackCD を
    // 見ながら繰り返す(以前は「離した時に1発」だったので、タップの
    // 入力レスポンス自体もここで1フレーム分速くなっている)
    tryAttack(true);
  }

  function attackInputUp(){
    attackHeldStart = null;   // オートコンボはここで止まる
  }

  /* 押しっぱなしの入力(攻撃ボタンのオートコンボ / スキルボタンの溜め)と、
     各種クールダウンの消化。旧 updateChargeHold() ―― 通常攻撃側の溜めが
     無くなったので、名前も実際の役割に合わせてある(呼び出しは
     updateInput() の1箇所だけ)。 */
  function updateHoldInputs(dt){
    if(state.skillCD>0) state.skillCD -= dt;
    if(state.skill2CD>0) state.skill2CD -= dt;
    // 観測の灯(魔法使いの Skill 2)。効いている残り時間。会話・ポーズ中は
    // 下の早期returnで止まるので、演出の間に勝手に切れることはない
    if(state.observeLightT>0) state.observeLightT = Math.max(0, state.observeLightT - dt);
    if(state.bossSkill3CD>0) state.bossSkill3CD -= dt;
    if(state.paused || state.dialogueActive || state.dodging){
      if(state.skillCharging){ state.skillCharging=false; state.skillChargeT=0; }
      attackHeldStart = null; skillHeldStart = null;
      if(!state.dodging) state.dodgeAttackQueued = false;   // 会話・ポーズをまたいでは出さない
      return;
    }
    if(state.dodgeAttackQueued){
      state.dodgeAttackQueued = false;
      if(!state.paralyzed && state.dodgeAttackWindowT > 0 && !tryExecution()) tryAttack(true);
    }
    /* オートコンボ(STEP 3-A.2)

       攻撃間隔は既存の state.attackCD がそのまま決める ―― ここは
       「クールダウンが明けたか」を見て tryAttack() を1回呼ぶだけで、
       毎フレーム呼んだりはしない。tryAttack() 自身も
       resolveGroundAttackAction() で attackCD を見るので二重に守られる。

       空中(切り上げ/落下攻撃)は「1入力につき1アクション」のままに
       したいので、接地している間だけ繰り返す ―― 押しっぱなしで
       ジャンプしても空中攻撃が勝手に出ることはなく、着地した時点で
       オートコンボが再開する。 */
    if(attackHeldStart!=null && state.grounded && !state.paralyzed && state.attackCD<=0){
      tryAttack();
    }
    if(state.skillCharging){
      state.skillChargeT = Math.min(state.skillChargeMax, state.skillChargeT + dt);
    }
  }

  // dedicated skill button: press to ready, release to unleash - unlike the
  // attack button there's no tap/hold ambiguity to resolve, so charging
  // starts immediately on press
  let skillHeldStart = null;

  function skillInputDown(){
    if(!state.started||state.paused||state.dialogueActive||state.dodging||state.paralyzed) return;
    if(state.executeT > 0) return;   // 処刑の再生中は他の行動を受け付けない(資料10章)
    if(blockedInAir('SKILL') || bowDrawing()) return;   // 空中スキル禁止(Phase 4)
    if(skillHeldStart!=null) return;
    if(state.skillCD>0) return; // longer recast keeps skills from being spammed faster than a normal attack
    /* ここには以前 `state.swinging || attackHeldStart!=null`(= 攻撃中は
       スキルを出せない)というガードがあった。STEP 3-A.2 でオートコンボに
       した時点で、この2つは意味が反転している:

         attackHeldStart!=null は旧仕様では「溜め技を溜めている最中」を
         指していた。溜めとスキルが同時に走ると技が二重に出るので塞ぐ
         必要があったが、今の長押しはただのオートコンボで、保留中の技を
         持たない。
         state.swinging は「振っている最中」。タップ攻撃だった頃は短い
         一瞬だったが、オートコンボでは常時これに近い ―― 剣士のクリップ長
         (0.36/0.32/0.52)と攻撃間隔(0.52)の比から、振っている時間が
         全体の約77%を占める。

       実測(押下12回、CDを待ち切る間隔): 両方あると受理 0/12、
       attackHeldStart だけ外しても 1/12(swinging が10回弾く)、
       両方外して 7/12(残り5回はいずれも正当な skillCD 待ち)。
       つまり片方だけの除去では「Jを押しながらスキル」が成立しない。

       スキルの押下は溜めを始めるだけでダメージも移動も発生しないので、
       振りの最中に重なっても二重発動は起きない(実際に撃つのは
       skillInputUp → releaseSkill の1経路のみ)。 */
    if(!hasRes('skill')){ warnNoRes(); return; }
    spendRes('skill');
    noteLessonUse('skill');
    skillHeldStart = performance.now();
    state.skillCharging = true;
    state.skillChargeT = 0;
  }

  function skillInputUp(){
    if(skillHeldStart==null) return;
    skillHeldStart = null;
    state.skillCharging = false;
    releaseSkill();
    state.skillChargeT = 0;
    state.skillCD = 1.6 * rankCD('skill') * Math.max(0.4, 1 + sphereValue('skillCDMul'));   // スフィア「見切りの経験」
  }

  // skill (dedicated skill button): swappable between the class's techniques
  // via the appraisal screen. STEP 3-A.2 で 'dash'(旧・攻撃ボタン長押しの
  // 溜め技)もこの選択肢に加わったので、溜め技専用だった
  // releaseChargeAttack() は不要になり削除した
  function releaseSkill(){
    const variant = activeSkill1Variant();
    executeVariant(variant, state.skillChargeT, state.skillChargeMax, 'skill');
  }

  function executeVariant(variant, chargeT, chargeMax, rankKey){
    const chargeRatio = Math.min(1, chargeT / chargeMax);
    // スフィア「会心の型」はスキル(専用ボタン、rankKey==='skill')だけに
    // 乗る ―― スキル2・必殺技など rankKey が違う経路には乗せない。
    // 一方、variantEffect(退き足の妙/旋風の心得/踏込みの型など)は
    // variant.key単位の強化なので、どの経路から撃っても該当すれば乗る
    // ―― 「あるバリアントに投資したら、それを使いたくなる」を成立させる
    const skillDmgBonus = rankKey==='skill' ? sphereValue('skillDmgSphereMul') : 0;
    const variantBonus = sphereVariantBonus(variant.key);
    const skillBonus = 1 + (legacyGrowth() ? (state.skills.chargeUp||0) : 0)*0.15 + skillDmgBonus + variantBonus;   // パッシブ「技の錬磨」は第一章(本編)では数えない(WORK 12.1)
    const rankBonus = rankKey ? rankDmg(rankKey) : 1;
    const mult = (variant.baseMult + chargeRatio*(variant.maxMult-variant.baseMult)) * skillBonus * rankBonus;
    const dmg = Math.round(state.classDef.atk * mult) + Math.round(Math.random()*5);
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    /* 影の旅人の技(variant.echo、core/wanderer-style.js): 動き出す前の位置と向きに
       影を残し、0.45 秒後に追撃させる(下の末尾で予約。17-wanderer-style.js) */
    const echoFrom = variant.echo ? {x:state.pos.x, z:state.pos.z, yaw:state.facing} : null;
    // 属性(EFFECT-REBUILD-001): 既存のスキルのキーから(core/vfx-profiles.js SKILL_ELEMENT)。見た目だけ
    const vfxEl = setSkillVfxElement(variant.key);

    state.swinging = true;
    beginMove(variant.key || 'basic');
    if(sequenceLocks.length) tryStrikeBell(state.pos); // was missing entirely - the charge/skill techniques never played the arm swing before this
    state.swingLockFacing = state.facing;
    if(variant.movement){
      state.skillAnim = {type:variant.movement, t:0, duration:variant.duration||0.3, fwd:fwd.clone(), dist:variant.dist||0};
    }

    if(variant.mode==='single'){
      const target = findMeleeTarget(state.classDef.meleeRange||2.6, state.classDef.meleeAngle||Math.PI/2.1) || findRangedTargetInLine(fwd, 9, 1.4);
      // 影の旅人(影残しの前への一撃)は斬撃の弧の代わりに影の手(見た目だけ。DEC-034)
      if(variant.echo && isWandererStyle()) spawnWandererQuickHand(WANDERER_HAND_SCALE.small);
      else spawnMeleeSwingVFX(state.classDef.meleeRange||2.6, state.classDef.meleeAngle||Math.PI/2.1, variant.vfxColor);
      if(target) dealDamageToEnemy(target, dmg, false);
      checkMimicRevealInRange(state.classDef.meleeRange||2.6, state.classDef.meleeAngle||Math.PI/2.1, dmg);
    } else if(variant.mode==='aoe'){
      spawnUltimateVFX(state.pos.clone(), {radius:variant.radius, vfxColor:variant.vfxColor});
      spawnSkillAreaVfx(state.pos, variant.radius, vfxEl);   // 判定と同じ半径の内側に、属性の形と動き
      enemies.forEach(en=>{
        if(en.dead || en.dormant) return;
        if(!isBossAccessible(en)) return;
        if(en.group.position.distanceTo(state.pos) <= variant.radius){
          dealDamageToEnemy(en, dmg, false);
          // 毒霧/業火の環: 命中した敵に継続ダメージを付与する。既存の
          // 火傷DoT(en.burnT/burnDmg、かいじんの杖と同じ経路)をそのまま
          // 流用しているので、敵側に新しい仕組みは増やしていない
          if(variant.dotFrac){
            en.burnT = Math.max(en.burnT||0, variant.dotDuration||3);
            en.burnDmg = Math.round(dmg * variant.dotFrac);
            en.burnTick = Math.min(en.burnTick||1, 1);
          }
        }
      });
    } else if(variant.mode==='chain'){
      // 連鎖雷撃: 最初の的に当てた後、その近くにいる別の敵へも減衰した
      // ダメージを飛ばす。新しい弾種を増やさず、ヒット判定だけ連鎖させてある
      const target = findMeleeTarget(state.classDef.meleeRange||2.6, state.classDef.meleeAngle||Math.PI/2.1) || findRangedTargetInLine(fwd, 12, 2.0);
      spawnPiercingLineVFX(fwd, 10, variant.vfxColor);
      if(target){
        dealDamageToEnemy(target, dmg, false);
        let second = null, bestD = variant.chainRadius || 6;
        enemies.forEach(en=>{
          if(en===target || en.dead || en.dormant) return;
          if(!isBossAccessible(en)) return;
          const d = en.group.position.distanceTo(target.group.position);
          if(d <= bestD){ bestD = d; second = en; }
        });
        if(second) dealDamageToEnemy(second, Math.round(dmg * (variant.chainMul||0.6)), false);
        // 稲妻の折れ線: 杖の先 → 最初の的 → 飛び移った的(見た目だけ。判定は上のまま)
        if(combatVfx){
          const from = motionNextOrb() || projectileOrigin(), tp = target.group.position;
          combatVfx.boltLine(from, {x:tp.x, y:tp.y + 1, z:tp.z}, 0x8ac8ff);
          if(second){ const sp = second.group.position; combatVfx.boltLine({x:tp.x, y:tp.y + 1, z:tp.z}, {x:sp.x, y:sp.y + 1, z:sp.z}, 0x8ac8ff); }
        }
      }
    } else if(variant.mode==='line'){
      /* 鷹の目(#14-18): 貫通の一射/天賦の一矢は即着弾(飛翔時間なし)なので、
         「未来の位置を狙う」を弾の誘導ではなく狙い筋そのものの補正で表現する。
         正面のゆるいコーン内に、既にAIが追える予兆状態(telegraphLead、
         core/predictive-aim.js)の敵がいれば、チャージした分だけ先まで
         「読んで」狙い筋をその着地点へ寄せる ―― 溜め時間そのものを「どれだけ
         先まで読むか」に使うことで、チャージ中を待ち時間で終わらせない(#18)。
         対象がいない/予兆していない場合は元のfwdのまま(自動追尾ではなく、
         あくまで既存の直進判定を寄せているだけ)。鷹の目以外の職業
         (通常の弓師が「貫通の一矢」を使う場合など)は一切影響を受けない */
      let lineFwd = fwd;
      let predictiveTarget = null;
      // 前方距離に比例したコーン判定(variant.length*1.4)は
      // 11-combat-actions.jsの通常射撃側と同じ形。探索処理自体は
      // hawkEyePredictiveAim()(11-combat-actions.js)に統一済み
      // (Combat Architecture Refactor Phase 2)。「溜めた長さぶんだけ
      // 先まで読む」というこの技固有のleadSeconds計算だけをここで渡す
      if(JOB_TRAITS[state.job] && JOB_TRAITS[state.job].onProjectileAim){
        const aim = JOB_TRAITS[state.job].onProjectileAim(fwd, variant.length*1.4, ()=> 0.9 * chargeRatio);
        if(aim){
          const dir = new THREE.Vector3(aim.predicted.x - state.pos.x, 0, aim.predicted.z - state.pos.z);
          if(dir.lengthSq() > 0.0001){ lineFwd = dir.normalize(); predictiveTarget = aim.target; }
        }
      }
      const right = new THREE.Vector3(lineFwd.z, 0, -lineFwd.x);
      spawnPiercingLineVFX(lineFwd, variant.length, variant.vfxColor);
      enemies.forEach(en=>{
        if(en.dead || en.dormant) return;
        if(!isBossAccessible(en)) return;
        const toE = new THREE.Vector3().subVectors(en.group.position, state.pos); toE.y=0;
        const forwardDist = toE.dot(lineFwd);
        const sideDist = Math.abs(toE.dot(right));
        if(forwardDist>0 && forwardDist<=variant.length && sideDist<=variant.width/2){
          // 予測が的中: 対象がまだ予兆状態のまま、狙い筋どおりに射抜けた場合は
          // 体幹への上乗せボーナス(#16/#28) - 自動追尾ではなく「読みが当たった」
          // ことへの報酬なので、対象がその後もう予兆から外れていれば発生しない
          const predictHit = en===predictiveTarget && isTelegraphing(en);
          dealDamageToEnemy(en, dmg, false, predictHit ? {staggerMul:3.0, ultGauge:8} : undefined);
          if(predictHit){
            spawnToast('🎯 未来を射抜いた!', '#6adfc0');
            sfx('predictiveHit');   // 予測射撃の的中(MUSIC-AUDIO-REBUILD-001)
          }
        }
      });
    } else if(variant.mode==='orb'){
      spawnChargeOrb(fwd, variant, dmg);
    } else if(variant.mode==='burst3'){
      // three arrows in quick succession while backing away. homing:true
      // (追尾弾/スキル2)は既存のfan5と同じ追尾フラグをそのまま渡すだけ
      [0,1,2].forEach(i=>{
        setTimeout(()=>{
          if(!state.started) return;
          const f = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
          spawnArrow(f, dmg, {color:variant.vfxColor, speed:24, hitR:1.15,
                              homing:!!variant.homing, homingTurn:2.6, homingRange:13});
        }, i*110);
      });
    } else if(variant.mode==='phantom'){
      /* 幻影歩法(MAGE-001 / WORK 4)。移動そのものは variant.movement が
         既存の state.skillAnim へ乗るので、ここでやるのは「いた場所に
         幻影を置く」ことだけ。ダメージ計算(上の dmg)は使わない */
      spawnPhantomDecoy(state.pos.x, state.pos.z);
    } else if(variant.mode==='barrier'){
      activateBarrier(variant);
    } else if(variant.mode==='fan5'){
      // five-way spread, each arrow homing onto whatever is nearest
      const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
      [-0.34,-0.17,0,0.17,0.34].forEach(spread=>{
        const dir = fwd.clone().addScaledVector(right, spread).normalize();
        spawnArrow(dir, dmg, {color:variant.vfxColor, speed:21, hitR:1.15,
                              homing:true, homingTurn:2.6, homingRange:13});
      });
    }
    if(echoFrom) queueWandererEcho(variant.echo, echoFrom, dmg);
    flashScreen();
  }

  /* =========================================================
     バリア(パリィしてHP吸収)
     発動中は無敵(state.invulnerable)にして、既存の被ダメ判定に何も
     手を入れずに素通りさせる。「素通りした」ことをジャストドッジと
     同じ検出経路(tryPerfectDodge、07-ai-combat.js)で受け取り、
     state.barrierActiveの時だけHPを吸収する側の処理を追加してある
     ―― ドッジと発動条件が排他なので、同じ関数に同居させても衝突しない。
  ========================================================= */
  function activateBarrier(variant){
    state.barrierActive = true;
    state.barrierT = variant.duration || 0.5;
    state.barrierHealFrac = (variant.healFrac || 0.12) * (1 + sphereValue('barrierHealSphereMul'));   // スフィア「反射の極意」
    state.barrierParryCD = 0;   // 念のため明示的に0から始める(undefinedだと<=0比較が常にfalseになる)
    state.invulnerable = true;
    spawnBarrierVFX(variant.vfxColor, state.barrierT);
  }

  function spawnBarrierVFX(colorHex, duration){
    const mat = new THREE.MeshBasicMaterial({color:colorHex, transparent:true, opacity:0.4, side:THREE.DoubleSide, depthWrite:false});
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), mat);
    mesh.position.copy(state.pos); mesh.position.y += 1.0;
    scene.add(mesh);
    const glow = takeLight(colorHex, 1.6, 6);
    glow.position.copy(mesh.position);
    let elapsed = 0, last = performance.now();
    const life = duration*1000;
    function tick(){
      const now = performance.now();
      if(!state.paused && !state.dialogueActive) elapsed += now-last;
      last = now;
      const t = Math.min(1, elapsed/life);
      if(state.started){
        mesh.position.copy(state.pos); mesh.position.y += 1.0;
        glow.position.copy(mesh.position);
        mesh.rotation.y += 0.12;
      }
      mat.opacity = 0.4 * (1 - t*t);
      if(t<1){ requestAnimationFrame(tick); }
      else { scene.remove(mesh); giveLight(glow); }
    }
    tick();
  }

  // a large, slow-moving magic bolt with an enlarged hit radius - explodes
  // into a small burst the moment it comes within range of any enemy
  function spawnChargeOrb(dir, variant, dmg){
    const radius = variant.orbRadius || 1.4;
    const geo = new THREE.SphereGeometry(radius*0.55, 14, 14);
    const mat = new THREE.MeshStandardMaterial({color:variant.vfxColor, emissive:variant.vfxColor, emissiveIntensity:0.7, transparent:true, opacity:0.88});
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(projectileOrigin());   // leaves the staff head...
    // ...then settles to chest height, so it crosses the room at the height
    // of the things it is meant to hit
    mesh.position.y = state.pos.y + 1.15;
    // pooled via takeLight (see its comment) - not a child of the mesh, so
    // removing/reusing the orb never changes the scene's light count
    const glow = takeLight(variant.vfxColor, 1.4, 6);
    glow.position.copy(mesh.position);
    scene.add(mesh);
    const speed = variant.orbSpeed || 11;
    const range = variant.orbRange || 15;
    projectiles.push({mesh, light: glow, dir: dir.clone(), speed, life: range/speed, dmg, isChargeOrb:true, hitRadius: radius});
  }

  function findRangedTargetInLine(fwd, length, width){
    const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
    let best=null, bestDist=Infinity;
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      if(!isBossAccessible(en)) return;
      const toE = new THREE.Vector3().subVectors(en.group.position, state.pos); toE.y=0;
      const forwardDist = toE.dot(fwd);
      const sideDist = Math.abs(toE.dot(right));
      if(forwardDist>0 && forwardDist<=length && sideDist<=width/2 && forwardDist<bestDist){ bestDist=forwardDist; best=en; }
    });
    return best;
  }

  function spawnPiercingLineVFX(dir, length, colorHex){
    const geo = new THREE.CylinderGeometry(0.1, 0.1, length, 8);
    const mat = new THREE.MeshBasicMaterial({color:colorHex, transparent:true, opacity:0.8});
    const shot = new THREE.Mesh(geo, mat);
    shot.rotation.z = -state.facing;
    shot.rotation.x = Math.PI/2;
    shot.position.copy(state.pos);
    shot.position.y = state.pos.y + 1.0;
    shot.position.addScaledVector(dir, length/2);
    scene.add(shot);
    const startT = performance.now();
    const duration = 240;
    function tick(){
      const t = Math.min(1, (performance.now()-startT)/duration);
      mat.opacity = 0.8*(1-t);
      if(t<1){ requestAnimationFrame(tick); } else { scene.remove(shot); }
    }
    tick();
  }
  function updatePlayer(dt){
    if(state.attackCD>0) state.attackCD = Math.max(0,state.attackCD-dt);
    updateCombatStance(dt);
    updateWeaponState(dt);    // 抜刀 / 納刀(core/weapon-state.js)。戦闘態勢の直後
    updatePendingUlt(dt); // 必殺技の一撃が届く瞬間(core/ult-clips.js)
    updatePendingExecution(dt);   // 処刑の一撃が届く瞬間(11-combat-actions.js、Phase 4)
    updatePendingSkill2(dt);      // 崩し斬りの刃が前を通過する瞬間(D-04)
    updateWandererEchoes(dt);     // 影の旅人の影の追撃(0.45 秒後。17-wanderer-style.js)
    updateUltBurst(dt);   // 多段必殺技の残りの段(サブ武器専用)
    if(state.dodgeCD>0) state.dodgeCD = Math.max(0,state.dodgeCD-dt);
    stepAttackCommit(dt);   // 崩しの一撃の受付と、決めの直後の回避待ち(11-combat-actions.js)
    if(state.ultLockT>0) state.ultLockT = Math.max(0,state.ultLockT-dt);   // 発動直後の保険的ロックアウトのみ(本体はゲージ制)
    updateStamina(dt);
    if(state.invulnExtraT>0){
      state.invulnExtraT -= dt;
      if(state.invulnExtraT<=0){ state.invulnExtraT=0; state.invulnerable=false; }
    }
    if(state.barrierActive){
      state.barrierT -= dt;
      if(state.barrierParryCD>0) state.barrierParryCD = Math.max(0, state.barrierParryCD-dt);
      if(state.barrierT<=0){ state.barrierT=0; state.barrierActive=false; state.invulnerable=false; }
    }
    // 性格・装備特殊効果まわりの補助タイマー。無傷継続(慎重)、直近ドッジ(かげぬいの小刀用)、
    // 撃破連鎖(陽気)の3つを毎フレーム進める。性格や装備が無関係でも害はない。
    state.cautiousTimer = (state.cautiousTimer||0) + dt;
    if(state.justDodgedT>0) state.justDodgedT = Math.max(0, state.justDodgedT - dt);
    if(state.dodgeAttackWindowT>0) state.dodgeAttackWindowT = Math.max(0, state.dodgeAttackWindowT - dt);
    if(state.perfectDodgeCD>0) state.perfectDodgeCD = Math.max(0, state.perfectDodgeCD - dt);
    if(state.perfectDodgeWindowT>0) state.perfectDodgeWindowT = Math.max(0, state.perfectDodgeWindowT - dt);
    if(state.braceCounterT>0) state.braceCounterT = Math.max(0, state.braceCounterT - dt);   // 戦騎士Perfect Braceの反撃猶予
    updateRogueSlip(dt); updateTurnStrike(dt);
    updateArcherEye(dt);      // 弓師の見切り: 急所の印(26-archer-eye.js)
    updateSkillReward(dt);    // 上達の見返りの光(07-ai-combat.js)
    updatePendingSwing(dt);   // 戦騎士のHitタイミング同期(11-combat-actions.js)
    updatePendingMoveSfx(dt); // 攻撃SEを刃の通過へ同期させる(05-rendering-rig.js)
    updateEnemyStep();        // Enemy Step: 突進中の敵を空中から踏む(07-ai-combat.js)
    if(state.jumpAttackCD>0) state.jumpAttackCD = Math.max(0, state.jumpAttackCD - dt);
    if(state.hawkAssistT>0) state.hawkAssistT = Math.max(0, state.hawkAssistT - dt);   // 鷹の目: 回避直後の広角猶予(Phase 3)
    if(state.airBlockToastT>0) state.airBlockToastT = Math.max(0, state.airBlockToastT - dt);   // 空中スキル警告の連打抑制(Phase 4)
    if(state.comboWindowT>0){
      state.comboWindowT = Math.max(0, state.comboWindowT - dt);
      if(state.comboWindowT<=0){ state.comboStage = 0; state.comboCount = 0; }
    }
    if(state.killStreakT>0){
      state.killStreakT -= dt;
      if(state.killStreakT<=0){ state.killStreakT = 0; state.killStreak = 0; }
    }
    if(state.mp < state.maxMp) state.mp = Math.min(state.maxMp, state.mp + state.maxMp*0.035*(REGEN_MULT[state.classDef.key]||1.6)*dt);

    if(state.paralyzeT>0){
      state.paralyzeT -= dt;
      if(state.paralyzeT<=0) state.paralyzed = false;
    }
    if(state.paralyzeInvulnT>0) state.paralyzeInvulnT = Math.max(0, state.paralyzeInvulnT-dt);

    // ミミックの咬みつき: 気づかず調べた/突進で暴いた瞬間に至近距離だと
    // 咬みつかれ、持続ダメージを受ける(revealMimic参照)。「動けない」の
    // 実体は既存のstate.paralyzeT(電撃麻痺と同じ機構)に任せ、ここでは
    // ダメージのtickだけを別軸(biteT)で管理する
    if(state.biteT>0){
      state.biteT -= dt;
      state.biteTick -= dt;
      if(state.biteTick<=0 && !state.debugMode){
        state.biteTick = 0.5;
        const dmg = applyIncomingDamageMul(state.biteDmg||0);
        state.hp = Math.max(0, state.hp-dmg);
        spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
        if(state.hp<=0) triggerPlayerDown();
      }
      if(state.biteT<=0) state.biteT = 0;
    }

    // コンボの振り中は踏み込みで身動きが取りにくくなる、という感覚を出すため
    // 移動速度を落とす(旋回速度は下のfacing補間側で別途絞る)
    const speed = state.classDef.spd * (state.swinging && !mageCastDone() ? 0.45 : bowDrawing() ? (state.classDef.ult.aimMove || 1) : 1);
    let moveVec = new THREE.Vector3();

    if(state.paralyzed){
      moveVec.set(0,0,0);
      state.vel.set(0,0,0);
    } else if(state.dodging){
      state.dodgeT -= dt;
      // 回避距離は移動速度ステータス(speed)に比例させない。
      // ステ振り/レベル成長で移動速度を上げるほど回避が伸びすぎる問題の修正で、
      // 常に職業ごとの基準速度(baseSpd)だけを使って距離を固定する
      const dashSpeed = (state.classDef.baseSpd || speed)*3.6;
      moveVec.copy(state.dodgeDir).multiplyScalar(dashSpeed*dt);
      stepRogueSlip(dt, moveVec);   // 盗賊の見切り: 敵の脇を抜けて背後へ(27-rogue-slip.js)
      state.vel.set(0,0,0);
      if(state.dodgeT<=0){
        state.dodging=false;
        const bonus = bossAbilityValue('dodgeInvuln') + sphereValue('dodgeInvulnSphereMul');   // ボス能力「亡霊の残影」+ スフィア「残影の一歩」
        if(bonus > 0) state.invulnExtraT = 0.2 * bonus;
        else state.invulnerable = false;
      }
    } else if(state.skillAnim){
      const anim = state.skillAnim;
      if(anim.type==='dash' || anim.type==='retreat'){
        const animSpeed = anim.dist / anim.duration;
        const sign = anim.type==='dash' ? 1 : -1;
        moveVec.copy(anim.fwd).multiplyScalar(animSpeed*dt*sign);
      } else {
        moveVec.set(0,0,0); // spin: rooted in place
      }
      state.vel.set(0,0,0);
      anim.t += dt;
      if(anim.t >= anim.duration){ state.skillAnim = null; }
    } else {
      const {x,y} = TURN.hold && state.classDef.meleeRange ? {x:0, y:0} : state.moveInput;   // 振り向き攻撃: 近接は踏みとどまる(28-turn-strike.js)
      const inputMag = Math.sqrt(x*x+y*y);
      let targetVel = new THREE.Vector3();
      if(inputMag>0.02){
        const dir = inputToWorldDir(x, y).normalize();
        targetVel.copy(dir).multiplyScalar(speed * Math.min(1,inputMag));
        const targetYaw = Math.atan2(dir.x, dir.z);
        let diff = targetYaw - state.facing;
        while(diff>Math.PI) diff-=Math.PI*2;
        while(diff<-Math.PI) diff+=Math.PI*2;
        // コンボ中は旋回もにぶらせる(踏み込み動作なので急な向き直しができない)
        const turnRate = state.swinging ? 5 : bowDrawing() ? 7 : 13;
        if(!TURN.hold) state.facing += diff * Math.min(1, dt*turnRate);
      }
      // acceleration / deceleration smoothing: snappier start, soft stop
      const accelRate = inputMag>0.02 ? 14 : 20;
      state.vel.lerp(targetVel, Math.min(1, dt*accelRate));
      moveVec.copy(state.vel).multiplyScalar(dt);
      // 近接の攻撃を続けている間は、進む先の敵の手前で足を止める(core/attack-lunge.js の walkFor)
      if(state.classDef.meleeRange && state.grounded && (state.swinging || attackHeldStart != null)){
        const step = moveVec.length();
        if(step > 1e-5) moveVec.multiplyScalar(walkFor(step, lungeGap(Math.atan2(moveVec.x, moveVec.z))) / step);
      }
    }

    /* バーサーカーのソフトロック(Combat Feel Phase 2)

       上の移動処理が決めた向きを、コンボが続いている間だけロック方向へ
       上書きする。移動ベクトル(moveVec)には触れていないので、どこへ
       スライドするかは最後までプレイヤーの入力が決めたまま ―― これが
       「横へずれながら、攻撃は敵へ」を成立させている実体。
       スライド中(skillAnim)も含めて毎フレーム効かせるため、移動の
       if/else の外に置いてある。 */
    const softLockYaw = (JOB_TRAITS[state.job] && JOB_TRAITS[state.job].getLockedFacing) ? JOB_TRAITS[state.job].getLockedFacing() : null;
    if(softLockYaw != null){
      state.facing = turnTowardAngle(state.facing, softLockYaw, SOFT_LOCK_TURN_RATE*dt);
    }

    /* 通常攻撃の踏み込み(STEP 5、core/attack-lunge.js)

       上の移動の if/else を「置き換えず」、決まった移動ベクトルへ足すだけ
       にしてある ―― スキル移動(state.skillAnim)は state.vel ごと奪う形
       なので、同じ作りにすると通常攻撃のたびにWASDが効かなくなる。
       足すだけなら、その場で振れば踏み込みぶんだけ前へ出て、前進しながら
       振れば従来どおり歩きに少し乗るだけで済む。

       向きは振り始めに固定した state.swingLockFacing 由来(anim.fwd)。
       毎フレーム敵を測り直さないので、横へ吸い寄せられることはない。
       ここは壁判定(下のサブステップ)より手前なので、壁へ向かって
       踏み込んでもめり込まない。 */
    if(state.attackLunge){
      const anim = state.attackLunge;
      if(state.paralyzed || state.dodging){
        state.attackLunge = null;   // 割り込まれたら踏み込みも止める
      } else {
        moveVec.addScaledVector(anim.fwd, lungeStep(anim, dt));
        if(lungeFinished(anim, dt)) state.attackLunge = null;
        else anim.t += dt;
      }
    }

    // apply movement in small substeps so a fast dash can never tunnel through a thin wall
    const totalMove = moveVec.length();
    const maxStep = 0.22;
    const steps = Math.max(1, Math.ceil(totalMove / maxStep));
    const stepVec = moveVec.clone().multiplyScalar(1/steps);
    for(let i=0;i<steps;i++){
      const wasX = state.pos.x, wasZ = state.pos.z;
      state.pos.add(stepVec);
      resolveWallCollisions(state.pos);
      keepOnGround(wasX, wasZ);
      resolveBossCollision(state.pos);
      // the boss shove is a hard reposition, so it can drop the player on the
      // far side of a wall. Re-solve walls afterwards, and if the player still
      // ends up inside solid geometry, fall back to the last good position.
      resolveWallCollisions(state.pos);
      if(insideAnyWall(state.pos)){
        // only rewind a local shove; a teleport is allowed to land anywhere
        if(state.safePos && state.safePos.distanceToSquared(state.pos) < 36)
          state.pos.copy(state.safePos);
        else if(state.safePos) state.safePos.copy(state.pos);
      } else if(state.safePos){
        state.safePos.copy(state.pos);
      }
    }

    clampToWorldBounds(state.pos);

    /* Waterway pier backstop. The global clamp is centred on the world
       origin and does not constrain this small outdoor zone, so the pier gets
       a rectangle of its own.

       This used to test coordinates alone. The clocktower was later built out
       west, and its entire third floor - x -296..-156, z 36..64 - sits inside
       that test, so anyone who climbed to the third floor was instantly
       dragged 168 units east into open sky and fell. A position test is not
       enough once more than one world can occupy the same coordinates: it has
       to name the world it belongs to. */
    if(currentWorldKey === 'waterway' &&
       state.pos.x < -70 && state.pos.z > 28 && state.pos.z < 70){
      state.pos.x = Math.max(-114.4, Math.min(-85.6, state.pos.x));
      state.pos.z = Math.max(34.6, Math.min(63.4, state.pos.z));
    }

    updateLaunchFlight(dt);

    // vertical / platform logic
    state.yVel -= 22*dt;
    state.pos.y += state.yVel*dt;

    // Worlds made of stacked slabs (the clocktower) report their own ground
    // height, and report nothing at all over open air - which is what makes
    // the leap off the roof possible.
    let floorY = 0, overVoid = false;
    if(groundSlabs.length){
      // reference height: where the player was before this frame's gravity,
      // so a fast fall never outruns the floor it is falling toward
      const refY = state.grounded ? state.pos.y : state.pos.y - state.yVel*dt;
      const g = groundYAt(state.pos.x, state.pos.z, refY);
      // a floor found overhead is a ceiling, not something to stand on
      if(g === null || g > refY + 0.6){ floorY = -9999; overVoid = true; }
      else floorY = g;
    }
    /* 森の岩棚(FOREST_LEDGE、03-dungeons-mansion-temple.js)。以前は範囲に
       入っただけで天板の高さを床にしていたので、横から歩き込むと勝手に
       持ち上がって登れてしまった ―― 上の宝箱も跳ばずに取れた。落ちてくる
       途中(yVel<=0)で、かつ天板の高さまで上がっているときだけ床として扱う。
       参照高さの取り方は上の groundSlabs と同じで、速い落下が床を追い越さない */
    if(currentWorldKey==='mansion' && typeof FOREST_LEDGE !== 'undefined' &&
       state.yVel <= 0 &&
       Math.abs(state.pos.x - FOREST_LEDGE.x) < FOREST_LEDGE.half &&
       Math.abs(state.pos.z - FOREST_LEDGE.z) < FOREST_LEDGE.half){
      const ledgeRefY = state.grounded ? state.pos.y : state.pos.y - state.yVel*dt;
      if(ledgeRefY >= FOREST_LEDGE.top - 0.25) floorY = FOREST_LEDGE.top;
    }
    if(platforms.length){
      const ph = floorHeightAt(state.pos.x, state.pos.z, state.pos.y);
      if(ph > floorY) floorY = ph;
    }
    if(groundSlabs.length){
      if(overVoid){
        voidT += dt;
      } else {
        voidT = 0;
        if(state.grounded){
          if(!lastSolid) lastSolid = state.pos.clone();
          else lastSolid.copy(state.pos);
        }
      }
      // Both must hold: out over open air long enough that a one-frame nudge
      // can't trigger it, and clearly below the floor they came from.
      const from = lastSolid ? lastSolid.y : 0;
      if(overVoid && voidT > VOID_GRACE && state.pos.y < from - voidDropLimit) handleVoidFall();
    }
    if(pits.length){
      const q = pitAt(state.pos.x, state.pos.z);
      if(q && Math.abs(floorY - (q.baseY||0)) < 0.5){
        // soft(森の谷)は浅いうちに落ちたと見なす。2.5 まで待つと、走ったまま落ちて向こう岸へ持ち上がり、跳ばずに渡れてしまう。
        // 回避・突進は速くて沈む前に渡れるので、地面から滑り出た時点で落ちたとする(跳んでからの空中の回避はよい)
        const slid = q.soft && (state.dodging || state.skillAnim) && state.pos.y < (q.baseY||0);
        if(slid || state.pos.y <= (q.baseY||0) - (q.soft ? 0.5 : 2.5)){ handlePitFall(q); }
        else { state.grounded = false; }   // nothing to stand on - keep falling
        floorY = -999;
      }
    }

    /* 新しい道(ROAD-VISUAL-003 R3-T1)の下り坂: 前のフレームで立っていた者が、跳んでおらず、
       床が 1.0 以内の下にあるなら床へ置く。置かないと、坂が重力より速く下がるので毎フレーム
       足が浮き(grounded が落ちる)、歩きの動きが止まって「滑る・震える」。道だけに効かせる
       (時計塔の坂は変えない。road2GroundSnapDown、14-dungeon-road2.js) */
    if(currentWorldKey === 'road2' && !overVoid && road2GroundSnapDown(floorY)) state.pos.y = floorY;
    if(state.pos.y <= floorY){
      state.pos.y = floorY;
      if(!state.grounded){
        state.landVel = Math.abs(state.yVel);
        sfx('land', Math.min(1, state.landVel/11));
        state.launch = null;   // whatever threw us, we have landed
        if(state.jumpAttacking) landJumpAttack();
      }
      state.yVel = 0;
      state.grounded = true;
      state.enemyStepDone = false;   // 着地でEnemy Stepの権利が戻る(Phase H)
      state.uppercutUsed = false;    // 着地で切り上げの権利も戻る(Phase 5)
    } else {
      state.grounded = false;
    }

    // Swing bookkeeping. The pose itself is applied in applyCombatPose(),
    // after the walk cycle has run, so an attack always overrides locomotion
    // instead of the two fighting over the same joints every frame.
    if(state.swinging){
      state.swingT += dt / (state.swingDur || 0.28);
      state.postSwingT = 0;      // 振っている間はゼロ。抜けた瞬間から数え始める
      // 歩き出しで余韻を切り上げる。姿勢をつなぐ層(motionNext)がある姿だけ: 以前の体は、型の途中で外すと腕が跳ぶ
      const moveOut = motionNext() && moveOutReady({job: state.job, clip: state.moveClip, t: state.swingT,
        moving: Math.hypot(state.moveInput.x, state.moveInput.y) > 0.3, attackHeld: attackHeldStart != null});
      if(state.swingT >= 1 || moveOut){
        state.swingT = 1;
        state.swinging = false;
        state.moveClip = null;
      }
    } else if(state.postSwingT < 10){
      // 振り終わってからの経過秒数。Combat Idle の「まだ収まっていない」
      // 上乗せ(core/combat-stance.js の settleBoost)が読む。
      // 上限で止めるのは、放置中に際限なく増えるのを避けるだけの用心
      state.postSwingT += dt;
    }

    // apply to mesh
    if(player){
      player.position.copy(state.pos);
      if(state.skillAnim && state.skillAnim.type==='spin'){
        const spinT = Math.min(1, state.skillAnim.t/state.skillAnim.duration);
        player.rotation.y = state.swingLockFacing + spinT*Math.PI*2;
      } else if(state.swinging){
        player.rotation.y = state.swingLockFacing + turnStrikeOffset();
        visualFacing = originFacing = state.swingLockFacing;
      } else {
        // Turn at a limited rate rather than snapping. Aiming still uses
        // state.facing, so this changes how the character reads, not how
        // attacks resolve.
        visualFacing = turnToward(visualFacing, state.facing, (motionNext() ? motionNextAgile().turnRate : 13) * dt);
        originFacing = turnToward(originFacing, state.facing, 13 * dt);
        player.rotation.y = visualFacing;
      }
      updateLocomotion(dt, dt > 0 ? moveVec.length() / dt : 0);   // metres per second
      updateJobDecor(dt);   // 上位ジョブ(#9): 浮遊魔法石/闘気オーラ/肩の鷹などの常時アニメーション
      updateUltAim(dt);
      updateUltSweep(dt);
      updateUltShot(dt);
      updateDecals(dt);
      if(playerMixerParts.ring){
        // 通常攻撃側のチャージリングは STEP 3-A.2 で廃止した(長押しは
        // オートコンボになり、溜める状態そのものが無い)。残っているのは
        // スキルボタン側の溜めリングだけ
        if(state.skillCharging){
          const chargeRatio = Math.min(1, state.skillChargeT/state.skillChargeMax);
          const variant = activeSkill1Variant();
          playerMixerParts.ring.material.color.setHex(variant.vfxColor);
          playerMixerParts.ring.material.opacity = 0.4 + chargeRatio*0.5;
          playerMixerParts.ring.scale.setScalar(1 + chargeRatio*0.9);
        } else if(state.paralyzed){
          playerMixerParts.ring.material.color.setHex(0x9a6ae0);
          playerMixerParts.ring.scale.setScalar(1 + Math.sin(performance.now()*0.03)*0.15);
          playerMixerParts.ring.material.opacity = 0.5+0.4*Math.abs(Math.sin(performance.now()*0.04));
        } else {
          playerMixerParts.ring.material.color.setHex(state.classDef.trim);
          playerMixerParts.ring.scale.setScalar(1);
          playerMixerParts.ring.material.opacity = state.invulnerable ? (0.2+0.5*Math.abs(Math.sin(performance.now()*0.02))) : 0.5;
        }
      }
    }
  }

  /* =========================================================
     LOCOMOTION - a stride, a lean, and a landing.
     Previously the player slid around with a sine bob and legs that never
     moved. The phase is driven by distance travelled, not by wall-clock
     time, so the stride stays locked to the feet at any speed.
  ========================================================= */
  let strideT = 0, leanX = 0, leanZ = 0, landSquash = 0, wasGrounded = true;
  let lastStrideHalf = -999, stepDustCD = 0;
  let armSwingAmp = 0;   // 腕の振れの大きさ。swing を ARM_SWING_SETTLE_RATE で追う(CH1 follow-up A)
  const _stepAt = new THREE.Vector3();
  let visualFacing = 0;
  let originFacing = 0;   // 今の速さ(13 rad/s)で向き直った体の向き。比較用の弓師の矢の出る所だけが使う(projectileOrigin)

  // shortest-path angular step, so turning past north never spins the long way
  function turnToward(from, to, maxStep){
    let d = (to - from) % (Math.PI*2);
    if(d >  Math.PI) d -= Math.PI*2;
    if(d < -Math.PI) d += Math.PI*2;
    if(Math.abs(d) <= maxStep) return to;
    return from + Math.sign(d)*maxStep;
  }


  /* Re-pins the weapon to the hand that is holding it. The weapon is authored
     in the waist's frame - which keeps the swing arcs readable - but its
     position is resolved from the hand every frame, so the two never drift
     apart mid-animation the way a fixed offset does.

     武器収納基盤(core/weapon-state.js)が入ってからは、行き先が2つある:
     握り手(HandGrip)と収納ソケット(背中・腰。WEAPON_SOCKET、
     05-rendering-rig.js)。どちらも同じ手順 ―― 基準ノードのワールド座標を
     腰ローカルへ落として、オフセットを足す ―― で出るので、あとは
     weaponBlend() で混ぜるだけで抜刀/納刀の途中の絵になる。

     parts / ws を引数で受けるのは Chapter 2 のため。プレイヤー以外の
     キャラクターが自分のリグと自分の武器状態を持って同じ関数を通れる
     ようにしてある(既定値は従来どおりプレイヤー)。 */
  const _gripW = new THREE.Vector3(), _gripW2 = new THREE.Vector3(), _gripW3b = new THREE.Vector3();
  const _stowW = new THREE.Vector3();
  const _wepMix = new Array(6);

  // ソケットの握り位置を腰ローカルで出す。node はリグのノード名
  function socketLocal(P, sock, out){
    const node = (sock.node === 'waist') ? P.waist
               : (sock.node === 'torso') ? (P.torso || P.waist)
               : (P[sock.node] || P.waist);
    node.getWorldPosition(out);
    P.waist.worldToLocal(out);
    out.x += sock.off[0]; out.y += sock.off[1]; out.z += sock.off[2];
    return out;
  }

  // 構えの向きと収納の向きを混ぜる。aimWeapon() が内部で再直交化するので、
  // 補間で直交でなくなった6値をそのまま渡してよい
  function mixWep(from6, to6, w){
    for(let i=0;i<6;i++) _wepMix[i] = from6[i] + (to6[i] - from6[i]) * w;
    return _wepMix;
  }

  function updateGrip(parts, ws){
    const P = parts || playerMixerParts;
    if(!P.weapon || !P.gripHand || !P.gripOff || !P.waist) return;
    player.updateMatrixWorld(true);
    const side = P.gripSide || P.handSide;
    if(side === 'BOTH' && P.handL && P.handR){
      P.handL.getWorldPosition(_gripW);
      P.handR.getWorldPosition(_gripW2);
      _gripW.add(_gripW2).multiplyScalar(0.5);
    } else {
      (side === 'L' ? P.handL : P.handR).getWorldPosition(_gripW);
    }
    P.waist.worldToLocal(_gripW);
    _gripW.add(P.gripOff);

    /* 収納側。ソケットを持たない職(杖)は blend を位置に効かせない ――
       「収納しない」が仕様なので、行き先が握り手しか無い。 */
    const sockets = P.weaponSockets;
    const blend = sockets ? weaponBlend(ws || state.weapon) : 0;
    if(blend > 0.0001 && sockets.main){
      socketLocal(P, sockets.main, _stowW);
      _gripW.lerp(_stowW, blend);
      // 収納の向きへ寄せる。構え側は applyPose が既に書いた今の向き
      if(sockets.main.wep && P.weaponAimedWep){
        aimWeapon(P.weapon, mixWep(P.weaponAimedWep, sockets.main.wep, blend));
      }
    }
    P.weapon.position.copy(_gripW);

    // 二刀流/両手斧のオフハンド(#39系): 逆の手に追従させるだけの、
    // 主武器より簡易な追従。コンボの振りアニメーションは主武器
    // (P.weapon)だけを直接動かす仕組みのため、オフハンドは常に
    // 「その手の今の位置」に留め置かれる ―― 振り自体には追従しない
    if(P.offhandWeapon && P.offhandGripHand && P.offhandGripOff){
      P.offhandGripHand.getWorldPosition(_gripW3b);
      P.waist.worldToLocal(_gripW3b);
      _gripW3b.add(P.offhandGripOff);
      if(blend > 0.0001 && sockets.off){
        socketLocal(P, sockets.off, _stowW);
        _gripW3b.lerp(_stowW, blend);
        // P3R: 左の短剣が自分の向き(wepL)を持つ時は、そこから収納の向きへ混ぜる
        const offFrom = P.offhandAimedWep || P.weaponAimedWep;
        if(sockets.off.wep && offFrom){
          aimWeapon(P.offhandWeapon, mixWep(offFrom, sockets.off.wep, blend));
        }
      }
      P.offhandWeapon.position.copy(_gripW3b);
    }
  }


  /* =========================================================
     BLADE TRAIL

     The choreography moves the weapon three metres in a tenth of a second,
     and at that speed the eye gets three or four discrete frames of it - the
     arc the animation is describing never actually reaches the viewer. A
     ribbon stretched between the grip and the tip over the last few frames
     puts the shape of the cut on screen.

     One reused mesh with a preallocated buffer: rebuilding geometry inside a
     swing is the one place per frame allocation would actually hurt.
  ========================================================= */
  const TRAIL_SEGS = 16;
  /* EFFECT-REBUILD-001: 軌跡は 3 層 ―― 帯(刃の上の柔らかい面)・剣筋(刃先の細く明るい線)・残像(素早い職だけ、
     数フレーム遅れて付いてくる剣筋)。太さ・長さ・濃さ・色は職業ごと(core/vfx-profiles.js CLASS_VFX.trail)。
     どの層も頂点色の透明度(RGBA)で、新しい所ほど濃く・古い所ほど細く薄い(時間で消える)。
     バッファは起動時に確保した固定長(毎フレーム確保しない)。material の色だけを振りごとに替える */
  const TRAIL_ECHO_LAG = 3;
  let trailMesh = null, trailPos = null, trailMat = null;
  let trailEdgeMesh = null, trailEcho = null;
  let trailSamples = [], trailFade = 0;
  const trailSpare = [];

  function makeTrailRibbon(){
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(TRAIL_SEGS * 6 * 3);   // two triangles per segment
    const col = new Float32Array(TRAIL_SEGS * 6 * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    /* Normal blending, not additive. Additive on a light floor pushed the
       ribbon towards white and made it the brightest thing on screen - which
       put the flourish above the arc that actually carries the hitbox. */
    const mat = new THREE.MeshBasicMaterial({color:0xffffff, vertexColors:true, transparent:true, opacity:0,
                                             side:THREE.DoubleSide, depthWrite:false});
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.noOutline = true;
    mesh.userData.noWorldSurface = true;
    scene.add(mesh);
    return {mesh, pos, col, mat};
  }
  function ensureTrail(){
    if(trailMesh){
      [trailMesh, trailEdgeMesh.mesh, trailEcho.mesh].forEach(m=>{ if(m.parent !== scene) scene.add(m); });
      return trailMesh;
    }
    const band = makeTrailRibbon();
    trailMesh = band.mesh; trailPos = band.pos; trailMat = band.mat;
    trailMesh.userData.ribbon = band;
    trailEdgeMesh = makeTrailRibbon();
    trailEcho = makeTrailRibbon();
    return trailMesh;
  }

  /* 1 本のリボンを書く。samples[from .. from+count) を、刃の上の tIn(古い所は tInOld へ寄る)〜 tOut の帯として。
     aOut / aIn = 外の縁 / 内の縁の濃さ、power = 古い所ほど薄くなる曲がり */
  function writeTrailRibbon(R, from, count, tIn, tInOld, tOut, aOut, aIn, power){
    const pos = R.pos, col = R.col;
    let w = 0, c = 0;
    const n = Math.max(0, count - 1);
    for(let i=0;i<TRAIL_SEGS;i++){
      const a = trailSamples[from + i], b = trailSamples[from + i + 1];
      if(i >= n || !a || !b){
        // collapse unused segments to a point rather than leaving stale data
        for(let k=0;k<18;k++) pos[w++] = 0;
        for(let k=0;k<24;k++) col[c++] = 0;
        continue;
      }
      // age: 0 = 新しい(先頭)、1 = 古い(尾)
      const ageA = 1 - i / n, ageB = 1 - (i + 1) / n;
      const ia = tIn + (tInOld - tIn) * ageA, ib = tIn + (tInOld - tIn) * ageB;
      const ax = a.gx + (a.tx-a.gx)*ia, ay = a.gy + (a.ty-a.gy)*ia, az = a.gz + (a.tz-a.gz)*ia;
      const bx = b.gx + (b.tx-b.gx)*ib, by = b.gy + (b.ty-b.gy)*ib, bz = b.gz + (b.tz-b.gz)*ib;
      const oax = a.gx + (a.tx-a.gx)*tOut, oay = a.gy + (a.ty-a.gy)*tOut, oaz = a.gz + (a.tz-a.gz)*tOut;
      const obx = b.gx + (b.tx-b.gx)*tOut, oby = b.gy + (b.ty-b.gy)*tOut, obz = b.gz + (b.tz-b.gz)*tOut;
      const fa = Math.pow(1 - ageA, power), fb = Math.pow(1 - ageB, power);
      const oa = aOut*fa, ob = aOut*fb, na = aIn*fa, nb = aIn*fb;
      pos[w++]=ax; pos[w++]=ay; pos[w++]=az;    col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=na;
      pos[w++]=oax; pos[w++]=oay; pos[w++]=oaz; col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=oa;
      pos[w++]=obx; pos[w++]=oby; pos[w++]=obz; col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=ob;
      pos[w++]=ax; pos[w++]=ay; pos[w++]=az;    col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=na;
      pos[w++]=obx; pos[w++]=oby; pos[w++]=obz; col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=ob;
      pos[w++]=bx; pos[w++]=by; pos[w++]=bz;    col[c++]=1; col[c++]=1; col[c++]=1; col[c++]=nb;
    }
    R.mesh.geometry.attributes.position.needsUpdate = true;
    R.mesh.geometry.attributes.color.needsUpdate = true;
  }
  function hideTrailRibbons(){
    if(!trailMesh) return;
    trailMat.opacity = 0; trailMesh.visible = false;
    trailEdgeMesh.mat.opacity = 0; trailEdgeMesh.mesh.visible = false;
    trailEcho.mat.opacity = 0; trailEcho.mesh.visible = false;
  }
  function releaseTrailSamples(keep){
    while(trailSamples.length > keep) trailSpare.push(trailSamples.shift());
  }

  const _tipW = new THREE.Vector3(), _gripW3 = new THREE.Vector3();
  function updateBladeTrail(dt){
    const P = playerMixerParts;
    const st = state.classDef ? activeStance(rigKeyOf(state.classDef), state.usingAltWeapon) : null;
    if(!P.weaponTip || !P.weapon || !st || st.trail === false || bookInHand()){ releaseTrailSamples(0); hideTrailRibbons(); return; }
    const prof = classVfx(state.classDef.key, state.job, vfxCharKey()).trail;
    const segs = Math.max(3, Math.min(TRAIL_SEGS, prof.segs));

    if(state.swinging){
      const trailWeapon = motionNextTrail() || P.weapon;   // 比較用の盗賊の 2 段目は、もう一方の手の刃
      if(trailWeapon !== P.trailWeapon){ P.trailWeapon = trailWeapon; releaseTrailSamples(0); }
      trailWeapon.localToWorld(_tipW.copy(P.weaponTip.position));
      trailWeapon.getWorldPosition(_gripW3);
      const s = trailSpare.pop() || {tx:0, ty:0, tz:0, gx:0, gy:0, gz:0};
      s.tx = _tipW.x; s.ty = _tipW.y; s.tz = _tipW.z;
      s.gx = _gripW3.x; s.gy = _gripW3.y; s.gz = _gripW3.z;
      trailSamples.push(s);
      releaseTrailSamples(segs + 1 + (prof.echo ? TRAIL_ECHO_LAG : 0));
      trailFade = 1;
    } else {
      trailFade = Math.max(0, trailFade - dt*5.5);
      if(trailFade <= 0){
        releaseTrailSamples(0);
        hideTrailRibbons();
        return;
      }
      if(trailSamples.length > 1) trailSpare.push(trailSamples.shift());   // the tail catches up
    }

    if(trailSamples.length < 3){ hideTrailRibbons(); return; }
    ensureTrail();
    const total = trailSamples.length;
    const lag = prof.echo ? Math.min(TRAIL_ECHO_LAG, Math.max(0, total - 3)) : 0;
    // 帯と剣筋は新しい側の segs+1 本、残像は lag だけ古い同じ長さ
    const bandCount = Math.min(segs + 1, total);
    const bandFrom = total - bandCount;
    const band = trailMesh.userData.ribbon;
    const b0 = prof.band[0], b1 = prof.band[1];
    // 帯: 内の縁は柔らかく透ける。古い所ほど刃先へ細る(最後は刃先の 15% だけ)
    writeTrailRibbon(band, bandFrom, bandCount, b0, b1 - (b1 - b0) * 0.15, b1, 1, 0.12, 1.3);
    trailMat.color.setHex(prof.color);
    trailMat.opacity = prof.alpha * trailFade;
    trailMesh.visible = true;
    // 剣筋: 刃先の細い線。振りの形(武器がどう動いたか)をはっきり見せる
    const E = trailEdgeMesh;
    if(prof.edge > 0){
      writeTrailRibbon(E, bandFrom, bandCount, 0.9, 0.94, 1.0, 1, 0.5, 2.0);
      E.mat.color.setHex(prof.edgeColor);
      E.mat.opacity = prof.edge * trailFade;
      E.mesh.visible = true;
    } else { E.mat.opacity = 0; E.mesh.visible = false; }
    // 残像(盗賊・バーサーカー・影の旅人): 少し遅れて付いてくる、薄い剣筋
    const C = trailEcho;
    if(lag > 0 && bandFrom - lag >= 0){
      writeTrailRibbon(C, bandFrom - lag, bandCount, 0.78, 0.9, 1.0, 1, 0.2, 1.6);
      C.mat.color.setHex(prof.color);
      C.mat.opacity = Math.min(0.5, prof.alpha * 1.4) * trailFade;
      C.mesh.visible = true;
    } else { C.mat.opacity = 0; C.mesh.visible = false; }
  }

  /* 修正案3: 職業ごとの回避/ジャンプモーション差別化。
     それまでは4職とも同じ「屈んで丸まる」ロールと同じ「膝を抱える」滞空
     ポーズを共有しており、剣士も魔法使いも空中では見分けがつかなかった。
     既存のwaist/knee/leg/torsoノードに掛かる係数だけを職業ごとに変え、
     ロール/滞空にかかる時間そのもの(回避の無敵窓など)は一切変更しない
     ―― 見た目だけの差別化に留めて、既存のバランスに触れないようにした。 */
  const DODGE_MOTION = {
    // 剣士: 重装らしく、大きく丸まって転がる正統派ロール
    warrior: {waistPitch:0.62, waistRoll:0.05, kneeCurl:1.50, legCurl:0.55, torsoSquash:0},
    // 盗賊: 低く速いタンブル、腰を横にひねって逃げる
    rogue:   {waistPitch:0.42, waistRoll:0.20, kneeCurl:1.85, legCurl:0.68, torsoSquash:0},
    // 魔法使い: ロールというより短い瞬き――脚はほとんど動かさず、
    // ローブ(torso)を一瞬だけ縮めて伸ばす「明滅」で誤魔化す
    mage:    {waistPitch:0.16, waistRoll:0.10, kneeCurl:0.45, legCurl:0.18, torsoSquash:0.12},
    // 弓師: 横っ跳びの回避。前後の丸まりより左右の傾きを強くする
    archer:  {waistPitch:0.34, waistRoll:0.26, kneeCurl:1.15, legCurl:0.50, torsoSquash:0}
  };
  const JUMP_AIR_MOTION = {
    // 剣士: 重量のぶん膝の抱え込みが浅い(装甲が畳むのを邪魔する)
    warrior: {tuckMul:0.75, armMul:0.85},
    // 盗賊: 軽装なぶん深く鋭く抱え込む
    rogue:   {tuckMul:1.25, armMul:1.10},
    // 魔法使い: 脚をほぼ動かさず、ローブに空気を孕ませるだけの滞空
    mage:    {tuckMul:0.35, armMul:0.60},
    // 弓師: 弓を構え続けられるよう、脚の抱え込みは控えめ・腕の流れは大きめ
    archer:  {tuckMul:0.85, armMul:1.20}
  };
  // 低HP時の「苦しんでいる」立ち姿・動きの差別化(ユーザー指摘「低HPでの
  // 動き、立ち姿の差分」)。DODGE_MOTION/JUMP_AIR_MOTIONと同じ考え方で、
  // 新規のアニメーション経路は作らず、既存のupdateLocomotionが毎フレーム
  // 書き込むpitch(前傾)・sway(左右の揺れ)・breath(胸の上下)へ職業ごとの
  // 係数を上乗せするだけに留めている
  const LOW_HP_RATIO = 0.3;   // ボスのphase切り替わり(07-ai-combat.js)の閾値と揃えた
  const LOW_HP_MOTION = {
    // 剣士: 肩で息をするように、前傾と呼吸の両方を強める
    warrior: {pitchBias:0.09, breathMul:1.9, swayMul:1.3},
    // 盗賊: 前傾は控えめだが、左右にふらつく(体重を移し替えるような)動き
    rogue:   {pitchBias:0.05, breathMul:1.6, swayMul:2.0},
    // 魔法使い: 姿勢そのものはあまり崩さず、呼吸の乱れで表現する
    mage:    {pitchBias:0.04, breathMul:2.3, swayMul:1.2},
    // 弓師: 弓を構える都合上あまり深く前傾できないため、呼吸と揺れで表現
    archer:  {pitchBias:0.06, breathMul:1.8, swayMul:1.6}
  };

  /* 戦闘態勢タイマー(core/combat-stance.js)。攻撃(beginMove)と被弾
     (applyIncomingDamageMul)が伸ばし、ここで減らす。加えて「こちらを
     見つけている敵が近くにいる」間も伸ばし続ける ―― 敵を前にして
     武器を下ろしてしまうと、攻撃していない時間がそのまま棒立ちに
     見えるため。距離はカメラの戦闘判定と同じ COMBAT_CAMERA_RANGE を
     使い、判定の基準を1つに揃えている。 */
  function updateCombatStance(dt){
    if(state.combatStanceT > 0) state.combatStanceT = Math.max(0, state.combatStanceT - dt);
    const rangeSq = COMBAT_CAMERA_RANGE * COMBAT_CAMERA_RANGE;
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || en.dead || en.dormant || !en.group) continue;
      if(!en.triggered && !en.isBoss) continue;
      if(state.pos.distanceToSquared(en.group.position) > rangeSq) continue;
      state.combatStanceT = refreshCombatStance(state.combatStanceT);
      return;
    }
  }

  /* =========================================================
     抜刀 / 納刀(core/weapon-state.js)

     状態機械そのものは core 側にあり、ここが持つのは3つだけ:
       1. 今フレームの「武器を手に持っていたいか」を決める
       2. 抜刀が完了した瞬間に、待たせていた入力を1回だけ流す
       3. 演出・会話・死亡のように「戦闘ではない」局面を除く

     wantsArmed を combatStanceT からしか作らないのが要点 ――
     戦闘状態の判断はすべて既存の1箇所(updateCombatStance)に残り、
     ここは「その結果、武器はどこにあるべきか」しか決めない。
  ========================================================= */
  function updateWeaponState(dt){
    const ws = state.weapon;
    if(!ws || !state.classDef) return;
    const prevPhase = ws.phase;

    /* 演出中・会話中は納刀を進めない ―― カットシーンの途中で武器が
       背中へ移ると、演出のために組んだ立ち位置と噛み合わなくなる。
       既に抜いているものはそのまま、収納しているものは収納のまま */
    if(cutsceneRunning() || state.dialogueActive){ return; }

    const times = drawTimesFor(rigKeyOf(state.classDef), state.job);
    stepWeaponState(ws, {
      dt,
      // 戦闘態勢が立っている = 武器を手に持っていたい。それだけ
      wantsArmed: (state.combatStanceT || 0) > 0,
      drawSec: times.draw,
      sheatheSec: times.sheathe,
    });

    // 抜刀が終わった瞬間だけ、待たせていた入力を1回流す(仕様 6)
    if(ws.phase === WEAPON.ARMED && prevPhase !== WEAPON.ARMED){
      const kind = takeQueued(ws);
      if(kind) dispatchQueuedAction(kind);
    }
  }

  /* 待たせていた入力の実行。抜刀を待っている間に押されたものだけが
     ここへ来る ―― 押した本人にとっては「押したら出た」に見える */
  function dispatchQueuedAction(kind){
    if(!state.started || state.paused || state.dialogueActive) return;
    if(kind === 'attack') tryAttack();
    else if(kind === 'skill2') castSkill2();
    else if(kind === 'ult'){
      const held = BOWU.held;
      tryUltimate();
      BOWU.held = held;
      if(!held && bowDrawing()) BOWU.release = true;   // 抜き終わる前に、もうボタンを離している
    }
  }

  /* 攻撃系の入口が最初に通る関門。武器が手に無ければ、入力を捨てずに
     キューへ入れて抜刀を始める ―― 捨ててしまうと、敵に出会った瞬間の
     1タップが「この基盤を入れたせいで」消えることになる。

     戻り値 true = 呼び出し元はそのまま return(まだ出せない)。 */
  function gateOnWeaponDrawn(kind){
    const ws = state.weapon;
    if(!ws) return false;
    if(canAttack(ws)) return false;
    const times = drawTimesFor(rigKeyOf(state.classDef), state.job);
    queueAction(ws, kind, queueTtlFor(times.draw));
    // 「抜きたい」という意思表示。これが無いと納刀したまま待ち続ける
    state.combatStanceT = refreshCombatStance(state.combatStanceT);
    return true;
  }

  /* 演出中・会話中の身体(CH1-EXP X-4)。プレイヤーの入力を取り上げている間は
     updatePlayer が回らないので、以前は主人公が最後の姿勢のまま固まり、演出で
     歩かせる(state.walkTo)と足を動かさずに滑っていた。ここでは見た目の歩行・
     待機だけを進める ―― 入力・移動・攻撃・カメラの処理は呼ばない。
     速さは演出の徒歩(walkTo)だけ。位置は呼び出しの時点の state.pos に置き直す
     (updateLocomotion は上下動を player.position.y へ足すので、置き直さないと
     フレームごとに積み上がる) */
  function updateBodyWhileScripted(dt){
    if(!player || !playerMixerParts || !playerMixerParts.waist || !state.classDef) return;
    player.position.copy(state.pos);
    player.rotation.y = state.facing;
    /* 見た目の向き(操作中に少しずつ回すもの)も合わせておく。合わせないと、
       会話が向きを変えている途中で開いたとき、操作に戻った瞬間に古い向きへ
       戻ってから回り直す */
    visualFacing = originFacing = state.facing;
    const w = state.walkTo;
    updateLocomotion(dt, w ? Math.hypot(w.vx || 0, w.vz || 0) : 0);
  }

  /* 足首の角度の規則(CHARACTER-BODY-001 A、core/foot-pose.js)。足首のピボットを持つ姿(4 職)だけ。
     手書きのクリップ・歩きの式が書いた股・膝の角度は読むだけで変えない。plant = 接地の重み(0 空中〜1 接地) */
  let footPlantW = 1;

  /* =========================================================
     VISUAL-REBUILD-001 VR-2m1(DEC-049 H-5 = A): 歩行・走行の接地の層(P.vr2Gait。CHARACTER-REBUILD-001 で 8 職へ、影の旅人以外)

     今の歩きは脚を正弦波で振るだけで、接地中の足が体と同じ速さで滑っていた(設計書 §15、前進 101%)。
     ここでは位相 φ を移動した距離 / 歩幅で進め(core/foot-gait.js)、足ごとに

       立脚: 足はワールドの杭(anchor)に止める
       遊脚: 離れた位置 → 次の着地点(骨盤の位置 + 速さ × 着地までの時間 + 立脚の半分)へ、弧を描いて運ぶ

     脚の角度は足首の目標へ届く股(前後・開き)と膝を閉じた式で解く(solveLegXYZ)。届く範囲を超える杭は
     体へ寄せる(IK で体を引っ張らない・脚を伸ばし切らない)。骨盤の上下・左右・回旋と、それに合わせた腕・胴の
     振り(strideT を φ から決める)は updateLocomotion。止まる時は、遊脚の足を待機の位置へ置いて終え、
     待機の位置から離れた足は置き直す 1 歩を出してから、層の重みを 0 へ戻す(待機・構えの姿勢は今のまま)。
     攻撃・スキル・回避・空中の間は層を外す(VR-2m2 で攻撃の踏み込み・全身の連鎖を入れる)。
     判定・移動の速さ・操作は変えない(見た目の脚の角度と root の見た目の位置・向きだけ)
     ========================================================= */
  /* 歩いている度合い(0..1、なめらか)。戦闘態勢のまま走る間の構えの緩め(05 applyCombatIdlePose)と、上位職の恒久の
     姿勢の緩め(updateLocomotion)が使う(CHARACTER-MOTION-REBUILD-001) */
  let gaitMoveK = 0;
  const vr2G = {
    w: 0, wl: 0, phi: 0, moving: false, stopping: false, stepPrev: false, eligPrev: false, eligible: false, g: null, speed: 0,
    vx: 0, vz: 0, dirX: 0, dirZ: 0, ax: 0, az: 0, px: null, pz: null,
    feet: {
      L: { anchor: new THREE.Vector3(), lift: new THREE.Vector3(), cur: new THREE.Vector3(), restS: new THREE.Vector3(), land: new THREE.Vector3(), landOk: false, planted: true, t: -1, rate: 5 },
      R: { anchor: new THREE.Vector3(), lift: new THREE.Vector3(), cur: new THREE.Vector3(), restS: new THREE.Vector3(), land: new THREE.Vector3(), landOk: false, planted: true, t: -1, rate: 5 },
    },
    debug: null,
    preZ: { L: 0, R: 0 }, preZOk: false, swingStill: false, rig: null,
  };
  const _gv = new THREE.Vector3(), _gHip = new THREE.Vector3(), _gRest = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  const _gNowH = { L: 0, R: 0 };
  const _gNow = { L: new THREE.Vector3(), R: new THREE.Vector3() }, _gAnk = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
  const _gLand = new THREE.Vector3(), _gQ = new THREE.Quaternion(), _gQp = new THREE.Quaternion(), _gQy = new THREE.Quaternion();
  const _gUp = new THREE.Vector3(0, 1, 0);
  const _gCarry = { x: 0, z: 0 };
  /* 足の世界座標の状態(杭・今の位置・離れた所・着地点・待機の位置)を、床に運ばれた分だけ一緒に動かす(ENVIRONMENT-FIX-001)。
     動かさないと、床の上で止まっている体だけが進み、置き去りの杭から「届かない」と判断して足を置き直す(足踏み)になる */
  function vr2GaitCarryFeet(dx, dz){
    // 毎フレーム(床に乗っている間)呼ぶので、配列を作らずに足ごと・状態ごとに直接動かす
    vr2GaitCarryFoot(vr2G.feet.L, dx, dz);
    vr2GaitCarryFoot(vr2G.feet.R, dx, dz);
  }
  function vr2GaitCarryFoot(F, dx, dz){
    F.anchor.x += dx; F.anchor.z += dz;
    F.cur.x += dx;    F.cur.z += dz;
    F.lift.x += dx;   F.lift.z += dz;
    F.land.x += dx;   F.land.z += dz;
    F.restS.x += dx;  F.restS.z += dz;
    if(F.shown){ F.shown.x += dx; F.shown.z += dz; }
  }
  const wrapAngle = x => { while(x > Math.PI) x -= Math.PI * 2; while(x < -Math.PI) x += Math.PI * 2; return x; };
  /* 体の組みが作り直されたら(職・上位職・影の旅人への切り替え)、前の組みの層の状態を捨てる
     (前の組みの股の開き・足の固定の位置を新しい組みへ書かない) */
  function vr2GaitSyncRig(P){
    if(vr2G.rig === P) return;
    vr2G.rig = P;
    vr2G.w = 0; vr2G.wl = 0; vr2G.preZOk = false; vr2G.px = null; vr2G.pz = null;
    vr2G.moving = false; vr2G.stopping = false; vr2G.swingStill = false; vr2G.idleOff = null;
    ['L', 'R'].forEach(sd => { const F = vr2G.feet[sd]; F.restOk = false; F.planted = true; F.t = -1; F.peel = 0; F.shownOk = false; });
  }
  /* 職の歩行の個性(CHARACTER-MOTION-REBUILD-001)。上位職の表があればそれ、無ければ基礎職。盗賊は null = 今のまま */
  function vr2GaitProfile(){
    const prof = gaitProfileFor(state.classDef && state.classDef.key, state.job);
    /* CHARACTER-REBUILD-004-C K5: 設定画の体(?dev=1&body=sheet)は脚が長い(股〜足首 ×1.11)。歩幅(m)が同じだと
       膝が曲がったまま小刻みに見えるので、職の歩幅を脚の長さの比で伸ばす。K8 で BUILD.warrior を切り替える時に
       GAIT_PROFILES の剣士・戦騎士の stride へ書き込む */
    const P = playerMixerParts, B = P && P.build;
    if(!prof || !B || P.bodySource !== 'sheet') return prof;
    const ref = BUILD[state.classDef.key] || BUILD.warrior;
    const k = (B.thighLen + B.calfLen) / (ref.thighLen + ref.calfLen);
    const c = vr2GaitProfile.cache;
    if(c && c.prof === prof && c.k === k) return c.out;
    const out = Object.freeze(Object.assign({}, prof, { stride: (prof.stride || 1) * k }));
    vr2GaitProfile.cache = { prof, k, out };
    return out;
  }
  /* 通常攻撃で体が前へ出る動き(見た目の足が読む): 踏み込み(attackLunge)か、バーサーカーの連撃のスライド(skillAnim の combo)。dist = 全体の距離、p = 進んだ割合 */
  function comboSlide(){ return state.skillAnim && state.skillAnim.combo && motionNext() ? state.skillAnim : null; }
  function attackAdvance(){
    const A = state.attackLunge, C = A ? null : comboSlide();
    return A ? { dist: A.dist, p: lungeProgress(A.t, A.duration) } : C ? { dist: C.dist, p: Math.min(1, C.t / C.duration) } : null;
  }
  function vr2GaitAdvance(dt, busy){
    const P = playerMixerParts;
    vr2GaitSyncRig(P);
    /* 移動床に運ばれた分は自分の移動に数えない(ENVIRONMENT-FIX-001、02-world-common.js externalCarry)。
       運ばれた分を引いた「床に対する」移動で歩き・走りを決め、着いている足は床と一緒に運ぶ。
       運ばれた分は毎フレーム必ず空にする(歩行の仕組みを持たない体 ―― 影の旅人 ―― の間も溜めない) */
    const carry = takeExternalCarry(_gCarry);
    if(!P.vr2Gait || !(dt > 0)){ vr2G.moving = false; vr2G.eligible = false; return null; }
    let dx = 0, dz = 0;
    const hadPrev = vr2G.px !== null;
    if(hadPrev){ dx = state.pos.x - vr2G.px - carry.x; dz = state.pos.z - vr2G.pz - carry.z; }
    vr2G.px = state.pos.x; vr2G.pz = state.pos.z;
    const jump = Math.hypot(dx, dz) > 1.5;   // 瞬間移動(場面の切り替え等)は移動として数えない
    if(jump){ dx = 0; dz = 0; vr2G.w = 0; vr2G.wl = 0; }
    // 前の位置が無い(体を作り直した直後)なら、足の状態もまだ無いので運ばない
    else if(hadPrev && (carry.x || carry.z)) vr2GaitCarryFeet(carry.x, carry.z);
    vr2G.rawX = dx / dt; vr2G.rawZ = dz / dt;   // なます前の速さ(止まる所の見込み)
    const k = 1 - Math.exp(-dt * 14);
    let nvx = vr2G.vx + (dx / dt - vr2G.vx) * k, nvz = vr2G.vz + (dz / dt - vr2G.vz) * k;
    // 比較用の姿: 回避が終わって体が歩きの速さに戻ったら、なまし(回避の速さの残り)を待たずに足を床へ着ける。待つ約 0.1 秒、足が体に引きずられて滑っていた
    if(motionNext() && !state.dodging && vr2G.speed > GAIT.maxSpeed && Math.hypot(dx, dz) / dt < GAIT.maxSpeed){ nvx = dx / dt; nvz = dz / dt; vr2G.vx = nvx; vr2G.vz = nvz; vr2G.ax = vr2G.az = 0; }
    const ka = 1 - Math.exp(-dt * 6);
    vr2G.ax += ((nvx - vr2G.vx) / dt - vr2G.ax) * ka; vr2G.az += ((nvz - vr2G.vz) / dt - vr2G.az) * ka;
    vr2G.vx = nvx; vr2G.vz = nvz;
    vr2G.speed = Math.hypot(nvx, nvz);
    // 走りより大きく速い間(回避の滑りの残り等)も層を外す(足を止めても体が離れていくだけ)
    vr2G.eligible = !!(state.grounded && !busy && !state.dodging && !state.paralyzed && !state.motionFreeze)
                    && vr2G.speed < Math.max(GAIT.maxSpeed, ((state.classDef && state.classDef.spd) || 0) * GAIT.maxOverSpd);
    // W7: その場での通常攻撃(移動の入力なし)は、踏み込み(attackLunge)で体が前へ出ても「歩き」にしない。
    // 足は攻撃の姿勢の足(踏み込み・引き足)へ置き直す 1 歩で付いていく(歩きの周期で体の下へ足を運ぶと、踏み込みの形が消えた)
    const mi = state.moveInput, noInput = !mi || Math.hypot(mi.x || 0, mi.y || 0) <= 0.02;
    vr2G.swingStill = !!(state.swinging && noInput);
    // 比較用の姿: 入力したまま切り返して体が一瞬止まる所では、歩きを切らない(切ると足の順番が初めからになり、立っている足が滑る)
    // 一瞬(0.15 秒)だけ。壁に押し付けた時・ごく遅い入力では普通に止まる
    vr2G.slowT = vr2G.speed > GAIT.minSpeed ? 0 : (vr2G.slowT || 0) + dt;
    const through = motionNext() && vr2G.moving && !noInput && vr2G.slowT < 0.15;
    vr2G.moving = vr2G.eligible && (vr2G.speed > GAIT.minSpeed || through) && !vr2G.swingStill;
    // 強い減速(入力を離した等): 歩幅の位相では遊脚が宙で止まるので、止まる所へ時間で置きに行く
    const along = vr2G.speed > 0.05 ? (vr2G.ax * vr2G.vx + vr2G.az * vr2G.vz) / vr2G.speed : 0;
    vr2G.stopping = vr2G.moving && (motionNext() ? noInput && !state.walkTo : along < -GAIT.stopDecel && vr2G.speed < GAIT.stopSpeed);   // 比較用の姿は、入力を離したらすぐ止まる 1 歩へ
    if(!vr2G.moving){ vr2G.ax *= Math.max(0, 1 - dt * 10); vr2G.az *= Math.max(0, 1 - dt * 10); }
    if(vr2G.moving){
      vr2G.g = motionNextGait(gaitParams(vr2G.speed, vr2GaitProfile()));   // CHARACTER-MOTION-REBUILD-001: 職ごとの歩幅・沈み・上下(core/foot-gait.js GAIT_PROFILES)
      const step = Math.hypot(dx, dz);
      vr2G.phi = advancePhase(vr2G.phi, motionNext() && (!noInput || state.walkTo) ? phaseDistance(step, vr2G.speed, Math.hypot(vr2G.ax, vr2G.az), dt, motionNextAgile(), vr2G.g.stride) : step, vr2G.g.stride);
    }
    return vr2G;
  }
  function vr2FootDebug(){
    if(vr2G.debug === null){
      let on = false;
      try { const q = new URLSearchParams(location.search); on = q.get('footdebug') === '1' && q.get('dev') === '1'; } catch(e){}
      vr2G.debug = on ? {} : false;
      if(on){
        ['L','R'].forEach(sd => {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color:0xff3030, depthTest:false }));
          const pin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color:0xffd000, depthTest:false }));
          m.renderOrder = pin.renderOrder = 999; scene.add(m, pin);
          vr2G.debug[sd] = { m, pin };
        });
      }
    }
    return vr2G.debug;
  }
  /* 立っている足を、つま先の付け根(かかとが上がっている時はつま先の先端)を支点に向き y1 へ回す(杭を動かす) */
  function vr2PivotFoot(F, D, y1, agile){
    const p = F.pitch || 0, tz = agile && p < -0.02 ? D.heelZ : D.toeZ * (agile && p > 0.12 ? 1 : 0.6), y0 = F.yaw;   // かかとで着いている間は、かかとを軸に回す
    F.anchor.x += tz * (Math.sin(y0) - Math.sin(y1)); F.anchor.z += tz * (Math.cos(y0) - Math.cos(y1));
    const y = F.cur.y; F.cur.copy(F.anchor); if(agile && F.peel) F.cur.y = y;
    F.yaw = y1;
  }
  function applyVr2GaitLayer(dt, walkPose){
    const P = playerMixerParts;
    if(!P.vr2Gait || !P.legDims || !player || !P.legL || !P.legR || !P.kneeL || !P.kneeR) return;
    const D = P.legDims, a = D.thigh, b = D.shin;
    const groundY = state.pos.y;
    player.updateMatrixWorld(true);
    const legs = { L: [P.legL, P.kneeL, P.ankleL], R: [P.legR, P.kneeR, P.ankleR] };
    // 待機の位置(止まった時に戻る所)= 今の(元の)姿勢の足の位置。元の姿勢がまだ歩きの正弦波(walkPose)の間は、
    // 股の真下を待機の位置とする(振っている途中の足を追わない)。_gNow = 元の姿勢の足の位置(層に入る時の杭)
    for(const sd of ['L','R']){
      const [leg, knee] = legs[sd];
      const f = legAnkleXYZ(a, b, leg.rotation.x, leg.rotation.z, knee.rotation.x);
      _gNow[sd].set(leg.position.x + f.x, leg.position.y + f.y - D.soleBelow, leg.position.z + f.z);
      player.localToWorld(_gNow[sd]); _gNowH[sd] = _gNow[sd].y - groundY; _gNow[sd].y = groundY;
      const fixed = !state.swinging && state.combatStanceT > 0.5 ? motionNextRest(sd) : null;   // 比較用の盗賊: 構えの足は初めから決まった所(姿勢が混ざる途中の足を追うと、着く直前に滑る)
      if(fixed){
        const o = legAnkleXYZ(a, b, fixed[0], fixed[1], fixed[2]);
        _gRest[sd].set(leg.position.x + o.x, 0, leg.position.z + o.z); player.localToWorld(_gRest[sd]); _gRest[sd].y = groundY;
      } else if(walkPose && motionNext() && vr2G.idleOff && vr2G.idleOff[state.combatStanceT > 0 ? 1 : 0]){
        const o = vr2G.idleOff[state.combatStanceT > 0 ? 1 : 0][sd];   // 前に立っていた時の足の位置(止まってから置き直さない)
        _gRest[sd].set(o.x, 0, o.z); player.localToWorld(_gRest[sd]); _gRest[sd].y = groundY;
      } else if(walkPose){ _gRest[sd].set(leg.position.x, 0, leg.position.z); player.localToWorld(_gRest[sd]); _gRest[sd].y = groundY; }
      else _gRest[sd].copy(_gNow[sd]);
    }
    if(motionNext() && !walkPose && vr2G.wl <= 0 && vr2G.eligible && !state.swinging && !vr2G.moving){
      const off = vr2G.idleOff || (vr2G.idleOff = {}), o = {};
      for(const sd of ['L','R']){ _gv.copy(_gNow[sd]); player.worldToLocal(_gv); o[sd] = { x: _gv.x, z: _gv.z }; }
      off[state.combatStanceT > 0 ? 1 : 0] = o;
    }
    const stepping = vr2G.moving && !vr2G.stopping;
    if(vr2G.stopping && vr2G.speed > 0.05){
      // 強く減速している間: 止まる所(今の速さ・減速から)の待機の位置へ置く
      const decel = Math.max(4, -(vr2G.ax * vr2G.vx + vr2G.az * vr2G.vz) / vr2G.speed);
      const k = motionNext() ? AGILE.stopTime : Math.min(0.9, vr2G.speed / (2 * decel));
      const raw = motionNext() && motionNextAgile().snapRest;   // 身軽な職は、なました速さだと行き過ぎた所へ足を出して戻すので、今の速さで見込む
      for(const sd of ['L','R']){ _gRest[sd].x += (raw ? vr2G.rawX : vr2G.vx) * k; _gRest[sd].z += (raw ? vr2G.rawZ : vr2G.vz) * k; }
    }
    // 置きに行く先(待機の位置)はなめらかに動かす(歩き → 止まるの切り替え・減速の見込みの変化で、着地の直前の足が跳ねない)
    const agile = !!motionNext();   // CHARACTER-REBUILD-NEXT の軽い足運び(比較用の姿だけ。core/motion-next.js AGILE)
    const AG = agile ? motionNextAgile() : AGILE;   // 職ごとの身軽さ
    const kr = 1 - Math.exp(-dt * (agile ? AG.settleRest : 10));
    for(const sd of ['L','R']){
      const F = vr2G.feet[sd];
      if(!F.restOk || vr2G.wl <= 0.001 || state.swinging){ F.restS.copy(_gRest[sd]); F.restOk = true; }   // 振りの間は攻撃の姿勢の足へ遅れずに
      else if(!(AG.snapRest && F.free && !F.planted && F.t > 0.6)) F.restS.lerp(_gRest[sd], kr);   // 着く直前は置く所を動かさない
    }
    // 置き直す 1 歩: 遠いほど時間をかけ、高く上げる(地面の近くで長く足を運ばない)
    const settleDur = (F) => {
      const d = Math.hypot(F.restS.x - F.cur.x, F.restS.z - F.cur.z);
      F.sLift = Math.min(GAIT.liftWalk * 1.6, GAIT.settleLift + d * 0.16);
      if(state.swinging) F.sLift = Math.max(F.sLift, motionNext() ? 0.13 : 0.06);   // 振りの間の速い 1 歩: 低いと地面の近くを運ぶ時間が長い
      F.sDist = d;
      return state.swinging ? GAIT.swingSettleTime + d * 0.10 : agile ? AG.settleTime + d * AG.settleDist : GAIT.settleTime + d * 0.25;
    };
    /* 身軽な職: 宙の足がまだ速く横へ動いている間は、床すれすれを通さない(切り返し・急な停止で、着く直前の足が床をこすらない) */
    const clearFloor = (F) => {
      if(!AG.clear || dt <= 0 || !F.shownOk) return;
      const v = Math.hypot(F.cur.x - F.shown.x, F.cur.z - F.shown.z) / dt;
      F.cur.y = Math.max(F.cur.y, groundY + Math.min(AG.clearMax, v * AG.clear) * Math.min(1, (1 - F.t) * 6));   // 着く所では 0 へ絞る(ストンと落とさない)
    };
    let want = vr2G.eligible ? 1 : 0;
    const chooseLead = () => {
      // 進む向きに対して後ろの足から遊脚を始める(立っている足は杭のまま)
      const g0 = vr2G.g, sp = Math.max(1e-3, vr2G.speed);
      const back = (sd) => ((vr2G.feet[sd].cur.x - state.pos.x) * vr2G.vx + (vr2G.feet[sd].cur.z - state.pos.z) * vr2G.vz) / sp;
      // 立つ足は「骨盤の真下 = 立脚の landLead の所」から始める(立脚の初めから始めると、立つ間に体が離れて届かなくなる)。
      // もう片方の足は遊脚の途中から(今の位置から、残りの遊脚で着地点へ運ぶ。swing の u0)
      const pStance = g0.stance * g0.landLead;
      // その場の攻撃の途中から歩き出す時は、宙にある足がそのまま遊脚を続ける(床へ落とさない)
      const air = agile && vr2G.planGap < 0.05 && vr2G.feet.L.planted !== vr2G.feet.R.planted;
      vr2G.phi = (air ? !vr2G.feet.L.planted : back('L') <= back('R')) ? (pStance + 0.5) % 1 : pStance;
      for(const sd of ['L','R']){ const F = vr2G.feet[sd]; if(!F.planted){ F.free = true; } }
    };
    if(stepping && !vr2G.stepPrev && vr2G.wl > 0.001) chooseLead();   // 止まる途中・置き直しの途中から、また歩き出す
    if(agile && stepping && vr2G.speed > 0.4){
      // 大きく向きを変えた: 新しい進む向きに対して後ろになった足から、すぐ踏み出し直す(遊脚の足があればその足が続ける)
      const ux = vr2G.vx / vr2G.speed, uz = vr2G.vz / vr2G.speed;
      if(vr2G.stepPrev && vr2G.wl > 0.5 && vr2G.dirX * ux + vr2G.dirZ * uz < AGILE.releadCos && vr2G.feet.L.planted && vr2G.feet.R.planted){ chooseLead(); vr2G.dirX = ux; vr2G.dirZ = uz; }
      else if(!vr2G.stepPrev || vr2G.feet.L.planted !== vr2G.feet.R.planted){ vr2G.dirX = ux; vr2G.dirZ = uz; }
    }
    vr2G.stepPrev = stepping;
    vr2G.walkGap = stepping ? 0 : (vr2G.walkGap === undefined ? 9 : vr2G.walkGap) + dt;   // 最後に歩いてからの時間
    const resumed = vr2G.eligible && !vr2G.eligPrev;   // 攻撃・回避・空中の後: 足の状態は古いので入り直す
    vr2G.eligPrev = vr2G.eligible;
    // 比較用の姿: 立ったまま姿勢が変わって足の置き場所が動いた(構え ↔ 待機)。滑らせず、今の所に据えてから 1 歩ずつ置き直す
    const restMoved = agile && vr2G.wl <= 0 && !resumed && ['L','R'].some(sd => vr2G.feet[sd].shownOk && vr2G.feet[sd].shown.distanceTo(_gNow[sd]) > AGILE.restMoved);
    // 比較用の姿: 足の重みが薄れて消えていく途中(見えている足は元の姿勢のほう)で振り始めた。古い杭へ跳ばさず、見えている所から入り直す
    const refade = agile && want && state.swinging && !vr2G.swingPrev && vr2G.wl < 0.5;
    vr2G.swingPrev = !!state.swinging;
    if(want && (vr2G.wl <= 0.001 || resumed || refade)){
      // 入る: 杭 = 元の姿勢の足の位置(脚の角度は入る前と同じになるので、脚の重みをすぐ 1 にしても跳ねない)。
      // 動いていれば、進む向きに対して後ろの足から遊脚を始める
      for(const sd of ['L','R']){ const F = vr2G.feet[sd]; F.anchor.copy(agile && F.shownOk && F.shown.distanceTo(_gNow[sd]) < 0.35 ? F.shown : _gNow[sd]); F.cur.copy(F.anchor); F.planted = true; F.t = -1; F.pitch = 0; F.liftPitch = 0; F.yawOk = false; F.free = false; F.u0 = 0; F.h0 = 0; F.peel = 0; }
      if(stepping) chooseLead();
    }
    const g = vr2G.g || gaitParams(GAIT.walkSpeed, vr2GaitProfile());
    const settled = [];
    // 比較用の姿の、その場での通常攻撃: 足は据え、体が前へ出た分だけ前足 → 後ろ足の順に詰める(core/motion-next.js ATTACK_STEP)
    const plan = agile && vr2G.swingStill && !state.usingAltWeapon && !state.dialogueActive ? motionNextStep(state.moveClip) : null;
    if(plan && (!vr2G.planOn || state.swingT < vr2G.planT)){
      const f = state.swingLockFacing, along = (F) => (F.cur.x - state.pos.x) * Math.sin(f) + (F.cur.z - state.pos.z) * Math.cos(f);
      const L = vr2G.feet.L, R = vr2G.feet.R, A = attackAdvance();
      vr2G.planLead = L.planted !== R.planted && vr2G.walkGap < 0.3 && !(vr2G.planGap < 0.4) ? (L.planted ? 'R' : 'L')   // 歩きの途中で宙にある足が、そのまま前足になる
        : attackLead(plan, along(L), along(R));
      vr2G.planDue = A ? A.dist * A.p : 0;
      for(const sd of ['L','R']) vr2G.feet[sd].stepped = false;
      vr2G.planX = state.pos.x; vr2G.planZ = state.pos.z;
    }
    vr2G.planGap = plan ? 0 : (vr2G.planGap === undefined ? 9 : vr2G.planGap) + dt;
    vr2G.planOn = !!plan; vr2G.planT = plan ? state.swingT : 0;
    // 振りの後の一瞬は足を踏み込んだ所に残す。この層の時間で数える(state.postSwingT は会話・演出の間は進まない)
    vr2G.holdT = state.swinging ? 0 : (vr2G.holdT === undefined ? 9 : vr2G.holdT) + dt;
    // 身軽な職は、その場で振った後だけ・短く据える(走りながら振って止まる時は、すぐ体の下へ足を出す)
    const quickPlan = agile && motionNextStep('basic').hold, holdFeet = agile && !state.swinging && vr2G.holdT < (quickPlan || ATTACK_STEP.hold) && !(quickPlan && vr2G.planGap > vr2G.holdT + 0.05);
    let lungeGot = 1;   // 踏み込みのうち、体が実際に進めた割合(壁・敵に止められたら、その分前足を手前に置く)
    let planMoved = 0;     // この段で体が前へ出た距離
    if(plan){
      const A = attackAdvance(), f = state.swingLockFacing, due = A ? A.dist * A.p - vr2G.planDue : 0;
      planMoved = (state.pos.x - vr2G.planX) * Math.sin(f) + (state.pos.z - vr2G.planZ) * Math.cos(f);
      if(due > 0.06) lungeGot = Math.max(0, Math.min(1, planMoved / due));
    }
    for(const sd of ['L','R']){
      const F = vr2G.feet[sd], [leg] = legs[sd];
      if(plan && vr2G.eligible){
        const at = attackFoot(plan, sd, vr2G.planLead), u = Math.min(1, state.swingT), [a0, a1] = at.span, A = attackAdvance();
        const O = vr2G.feet[sd === 'L' ? 'R' : 'L'];
        const rest = A ? A.dist * (1 - A.p) * lungeGot : 0, f = state.swingLockFacing, sn = Math.sin(f), cn = Math.cos(f), z = at.z + rest;
        _gLand.set(state.pos.x + at.x * cn + z * sn, groundY, state.pos.z - at.x * sn + z * cn);   // この段が終わった時の体から見た置き場所
        // 体が出て、置き場所から離れた足だけを運ぶ(壁・敵に止められた振りでは、最後の段の踏み込みのほかは据えたまま)。もう片方が着く頃から
        const due = u >= a0 && (plan.quick || planMoved > ATTACK_STEP.moved || (plan.lift > 0.05 && u > 0.2)) && F.anchor.distanceTo(_gLand) > (plan.min || ATTACK_STEP.min) && (O.planted || (O.stepped && O.t > 0.75));
        // 振りの途中から入った時(入力を途中で離した)は、上げた時からの時間で運ぶ
        if(!F.stepped && (!F.planted || due)){ F.stepped = true; F.sw0 = u; F.sw1 = Math.max(a1, u + (a1 - a0) * 0.8); F.lift.copy(F.planted ? F.anchor : F.cur); F.h0 = F.planted ? (F.peel || 0) : Math.max(0, F.cur.y - groundY); F.lift.y = groundY; F.peel = 0; F.planted = false; F.landOk = false; F.free = false; }
        if(F.stepped && !F.planted){
          const t = Math.min(1, (u - F.sw0) / (F.sw1 - F.sw0));
          if(!F.landOk){ F.land.copy(_gLand); F.landOk = true; } else F.land.lerp(_gLand, Math.max(landFollow(t, 0.4), lungeGot < 0.7 ? 0.3 : 0));
          const d = Math.hypot(F.land.x - F.lift.x, F.land.z - F.lift.z);
          F.cur.lerpVectors(F.lift, F.land, swingEase((t - 0.10) / 0.72));
          F.cur.y = groundY + F.h0 * (1 - swingEase(t)) + swingHeight(t, plan.hop ? Math.min(plan.hop, 0.05 + d * 0.25) : Math.min(plan.lift + 0.05, plan.lift * 0.5 + d * 0.10));
          F.t = t; F.pitch = (F.pitch || 0) * Math.max(0, 1 - dt * 20);
          if(t >= 1){ F.planted = true; F.h0 = 0; F.u0 = 0; F.anchor.copy(F.land); F.cur.copy(F.anchor); if(at.front && plan.lift > 0.05) vr2Touchdown(F.anchor, 1); }
        } else {
          // 立っている足。後ろ足は、前足が出るにつれてかかとを上げて床を押す
          F.cur.copy(F.anchor); if(F.peel) F.cur.y = groundY + F.peel;
          F.pitch = at.front || F.stepped ? (F.pitch || 0) * Math.max(0, 1 - dt * 14) : GAIT.heelPitch * (plan.lift > 0.05 ? 1.3 : 0.6) * swingEase((u - 0.08) / 0.30) * (plan.quick || planMoved > ATTACK_STEP.moved ? 1 : 0);
        }
        F.liftPitch = F.pitch; settled.push(true); F.release = false;
        continue;
      }
      leg.getWorldPosition(_gHip);
      if(stepping){
        const p = footPhase(vr2G.phi, sd), u = swingProgress(p, g.stance);
        if(u < 0){
          if(!F.planted){ F.planted = true; F.u0 = 0; F.h0 = 0; F.peel = 0; F.anchor.copy(F.cur); F.anchor.y = groundY; vr2Touchdown(F.anchor, g.run); }
          F.cur.copy(F.anchor); if(F.peel) F.cur.y = groundY + F.peel;
          // 立脚の初め: かかとで着いた傾きを平らへ下ろす(かかとが支点)。後半: かかとを上げる(つま先の先端が支点)
          const q = p / g.stance;
          const pitch = q < GAIT.rollIn ? GAIT.landPitch * (1 - swingEase(q / GAIT.rollIn)) : heelPitch(q);
          const p0 = F.pitch || 0, dp = dt * AGILE.heelDown;
          F.pitch = agile && p0 > pitch ? Math.max(pitch, p0 - dp) : agile && p0 < 0 ? Math.min(pitch, p0 + dp) : pitch;   // 足の順番が変わっても、かかと・つま先を一瞬で下ろさない
          F.liftPitch = F.pitch; F.free = false;
        } else {
          if(F.planted || F.free){
            // 遊脚の始まり。途中から始まる時(歩き出し・止まる途中からの再開)は、その u を 0 と読み替える(跳ねない)
            F.lift.copy(F.planted ? F.anchor : F.cur); F.h0 = F.planted ? (F.peel || 0) : Math.max(0, F.cur.y - groundY); F.peel = 0;
            F.lift.y = groundY; F.u0 = u < 0.9 ? u : 0; F.planted = false; F.free = false; F.landOk = false;
          }
          const cycle = g.stride / Math.max(0.5, vr2G.speed);
          const lead = (1 - p) * cycle + g.stance * cycle * g.landLead;
          // 着地点(骨盤の真下からの距離は landMax まで。回避の直後など、走りより速い間に脚の届かない所へ出さない)
          const ll = Math.min(vr2G.speed * lead, GAIT.landMax) / Math.max(1e-3, vr2G.speed);
          _gLand.set(_gHip.x + vr2G.vx * ll, groundY, _gHip.z + vr2G.vz * ll);
          const uu = Math.max(0, Math.min(1, (u - (F.u0 || 0)) / (1 - (F.u0 || 0))));
          // CHARACTER-MOTION-REBUILD-001: 移動しながらの通常攻撃の振りの間は、遊脚の後半に着地点を骨盤へ付いて行かせない
          // (振りの姿勢で骨盤が体の進みより速く回り、着く直前の足が地面の近くを引きずられていた。走りの定常は今のまま)
          if(!F.landOk){ F.land.copy(_gLand); F.landOk = true; } else F.land.lerp(_gLand, state.swinging || agile ? landFollow(uu, g.landLock) : 1);
          F.cur.lerpVectors(F.lift, F.land, swingEase(uu));
          F.cur.y = groundY + (F.h0 || 0) * (1 - swingEase(uu)) + swingHeight(uu, g.lift);
          // 遊脚: 離れた時の傾き → 着地の前につま先を少し上げる(かかとから着く)
          F.pitch = F.liftPitch + (GAIT.landPitch - F.liftPitch) * swingEase(uu);
          F.t = uu;
          clearFloor(F);
        }
      } else {
        // 止まる・置き直す: 時間で進める遊脚。着地点 = 待機の位置。足の裏は平らへ戻す
        const other = vr2G.feet[sd === 'L' ? 'R' : 'L'];
        // (待機の位置の杭で届かないのは、元の待機の姿勢の足が地面からわずかに浮いている時 = 魔法使いなど。置き直しても同じ所なので上げない)
        const farFromRest = F.anchor.distanceTo(_gRest[sd]) >= GAIT.settleDist;
        if(F.planted && F.reachOut && farFromRest && !F.free && !(holdFeet && !vr2G.stopping && vr2G.planGap < ATTACK_STEP.hold + 0.05) && (other.planted || other.t > (agile ? 0.75 : 0.5) || (vr2G.stopping && !agile))){   // もう片方が着く直前なら一瞬両足が浮いてよい(走りからの止まり)
          // 立っている足が届かなくなった(止まるまでに体が進んだ): 宙に浮かせたままにせず、持ち上げて置きに行く
          F.planted = false; F.free = true; F.lift.copy(F.anchor); F.h0 = F.peel || 0; F.peel = 0; F.t = 0; F.rate = 1 / settleDur(F);
        }
        if(!F.planted && !F.free){
          // 歩きの遊脚の途中で止まった: 今の位置・高さから置きに行く(離れた所へ戻らない)
          F.free = true; if(AG.snapRest) F.restS.copy(_gRest[sd]); F.lift.copy(F.cur); F.h0 = F.cur.y - groundY; F.lift.y = groundY; F.t = 0; F.rate = 1 / settleDur(F);
        }
        F.pitch = (F.pitch || 0) * Math.max(0, 1 - dt * 14);
        F.liftPitch = 0;
        if(!F.planted){
          F.t = Math.min(1, Math.max(0, F.t) + dt * F.rate);
          // 前後は足が上がってから運ぶ(地面の近くで足を引きずらない)
          const hi = (F.h0 || 0) > 0.03;   // 宙から置きに行く時は上げる所が無いので、すぐ運び始めて着地の前に終える
          // 前後・左右の移動は、下ろし切る前(高さが地面 + 3 cm を切る前)に終える(着く直前の足が地面の近くで横へ滑らない。W7)
          const e = swingEase(F.t), eh = swingEase(hi ? F.t / 0.75 : (F.t - 0.15) / 0.6);
          F.cur.lerpVectors(F.lift, F.restS, eh);
          F.cur.y = groundY + (F.h0 || 0) * (1 - e) + swingHeight(F.t, agile && (F.h0 || 0) > 0.05 ? 0.012 : (F.sLift || GAIT.settleLift));
          clearFloor(F);
          if(F.t >= 1){ F.planted = true; F.free = false; F.h0 = 0; F.peel = 0; F.u0 = 0; F.anchor.copy(F.restS); F.cur.copy(F.anchor); if(!state.swinging || (F.sDist || 0) > 0.18) vr2Touchdown(F.anchor, 0); }   // 振りの間の小さな 1 歩では土煙を出さない
        } else {
          F.cur.copy(F.anchor); if(F.peel) F.cur.y = groundY + F.peel;
        }
        const dr = F.anchor.distanceTo(_gRest[sd]);
        settled.push(F.planted && dr < (state.swinging ? GAIT.swingSettleDist : GAIT.settleDist));
        F.release = F.planted && dr < GAIT.releaseDist;
      }
    }
    let slowOut = false;
    if(!stepping && want && !plan && !holdFeet){
      const L = vr2G.feet.L, R = vr2G.feet.R;
      if(state.swinging && !vr2G.stopping && (L.planted || R.planted)){
        // W7: 通常攻撃の振りの間は、攻撃の姿勢の足(踏み込み・引き足)へ、離れた足をそれぞれすぐに置きに行く
        // (1 本ずつ・両足が着いてから待つと踏み込みに遅れ、両足が体の下に残って膝だけが深く曲がった)
        [['L', L, 0], ['R', R, 1]].forEach(([sd, F, i]) => {
          if(!F.planted || settled[i]) return;
          F.planted = false; F.free = true; F.h0 = F.peel || 0; F.peel = 0; F.lift.copy(F.anchor); F.t = 0; F.rate = 1 / settleDur(F);
        });
      } else if(L.planted && R.planted && !vr2G.stopping){
        // 両足が待機の位置のごく近く → 層を外す(残りの 1 cm 余りはゆっくり寄せる)。置き直すほどではないが離れている間は、
        // 足を杭に止めたまま(層を外すと足が地面の上を滑る)
        if(settled[0] && settled[1]){ if(L.release && R.release) want = 0; }
        else {
          // 待機の位置から遠い方の足を置き直す
          const dL = L.anchor.distanceTo(_gRest.L), dR = R.anchor.distanceTo(_gRest.R);
          const F = dL >= dR ? L : R;
          F.planted = false; F.free = true; F.h0 = F.peel || 0; F.peel = 0; F.lift.copy(F.anchor); F.t = 0; F.rate = 1 / settleDur(F);
        }
      }
      slowOut = true;
    }
    // 体の重み(骨盤の上下・左右・回旋、updateLocomotion)はなめらかに、脚の重みは歩いている間は 1
    const wantW = want && !(agile && !vr2G.moving) ? 1 : 0;   // 比較用の姿は、足を置いたまま立っている間に骨盤を沈めない(次の一歩で跳ね上がらない)
    vr2G.w += (wantW - vr2G.w) * Math.min(1, dt * (wantW ? GAIT.blendIn : GAIT.blendOut));
    if(wantW === 0 && vr2G.w < 0.01) vr2G.w = 0;
    if(want){
      // 歩いている間の脚の重みは 1。元の姿勢の足が地面から離れている時(回避の後に脚を抱えた姿勢)だけ、重みで混ぜて入る
      const nearGround = Math.max(_gNowH.L, _gNowH.R) < 0.15;
      // 通常攻撃の振りで止まったまま入る時も、足が地面の近くならすぐ 1(杭 = 今の姿勢の足なので跳ねない。重みで混ぜる間は
      // 攻撃の姿勢の足の速い動きが残り、振り始めに滑っていた。W7)
      vr2G.wl = (stepping || state.swinging) ? (nearGround ? 1 : vr2G.wl + (1 - vr2G.wl) * Math.min(1, dt * GAIT.blendIn)) : agile ? (vr2G.wl > 0 ? vr2G.wl + (1 - vr2G.wl) * Math.min(1, dt * GAIT.blendIn) : nearGround && restMoved ? 1 : 0) : Math.max(vr2G.wl, vr2G.w);   // 比較用の姿: 薄れかけた後の置き直しも、途中の重みのまま滑らせない
    }
    else {
      vr2G.wl += (0 - vr2G.wl) * Math.min(1, dt * (slowOut || vr2G.eligible ? GAIT.settleOut : GAIT.blendOut * 2));
      if(vr2G.wl < 0.01) vr2G.wl = 0;
      // W7: 回避(0.2 秒のロール)に入ったら脚の重みをすぐ 0 に。ロールの姿勢は一気に入るので、杭に止めた足を重みで
      // 残すと、その間だけ足が体(秒速 12〜17 m)に引きずられて余分に滑っていた(魔法使いの回避の最大 16.7 → 18.9)
      if(state.dodging) vr2G.wl = 0;
    }
    const dbg = vr2FootDebug();
    if(dbg) for(const sd of ['L','R']){ const F = vr2G.feet[sd];
      dbg[sd].m.position.copy(F.cur); dbg[sd].m.material.color.setHex(F.planted ? 0xff3030 : 0x3070ff);
      dbg[sd].pin.position.copy(F.anchor); dbg[sd].m.visible = dbg[sd].pin.visible = vr2G.wl > 0; }
    for(const sd of ['L','R']){ const F = vr2G.feet[sd]; (F.shown || (F.shown = new THREE.Vector3())).copy(vr2G.wl > 0.5 ? F.cur : _gNow[sd]).y = groundY; F.shownOk = true; }
    if(vr2G.wl <= 0) return;
    const w = vr2G.wl;
    vr2G.preZOk = true;
    for(const sd of ['L','R']){ const an = legs[sd][2]; if(an) _gAnk[sd].copy(an.quaternion); }   // 元の姿勢の足首(重みで混ぜる)
    for(const sd of ['L','R']){
      const F = vr2G.feet[sd], [leg, knee] = legs[sd];
      if(agile && F.planted && F.yawOk && F.yawOff !== undefined){   // ひねりの上限を超える分は、脚を決める前に回す(後で直すと、1 フレーム分つま先が床を滑る)
        const yn = player.rotation.y + F.yawOff, raw = wrapAngle(F.yaw - yn), dy = Math.max(-GAIT.twistMax, Math.min(GAIT.twistMax, raw));
        if(Math.abs(raw - dy) > 1e-5) vr2PivotFoot(F, D, yn + dy, true);
      }
      // 足首のピボット = 足の裏の点 + 足の裏からの高さ(体のローカルへ)。足を傾ける時は、地面に残る端(かかとを上げる =
      // つま先の先端、つま先を上げる = かかとの後ろの端)を同じ所に残して足首を動かす(足の裏が地面へ沈まない)
      const th = F.pitch || 0;
      _gv.copy(F.cur); player.worldToLocal(_gv);
      const Z = th >= 0 ? D.toeZ : D.heelZ;
      _gv.y += D.soleBelow * Math.cos(th) + Z * Math.sin(th);
      const zOff = Z - Z * Math.cos(th) + D.soleBelow * Math.sin(th);
      if(agile && F.yawOk){   // 支点(つま先)は足の向きに沿う。体の向きで計算すると、向き直る間につま先が床を滑る
        const rel = Math.max(-GAIT.twistMax, Math.min(GAIT.twistMax, wrapAngle(F.yaw - player.rotation.y)));
        _gv.x += Math.sin(rel) * zOff; _gv.z += Math.cos(rel) * zOff;
      } else _gv.z += zOff;
      const tx = _gv.x - leg.position.x, ty = _gv.y - leg.position.y, tz = _gv.z - leg.position.z;
      // 止まっている間は、待機の姿勢の脚の伸び(今の待機の姿勢は REACH より伸びている)まで届く
      const r = solveLegXYZ(a, b, tx, ty, tz, stepping ? g.reach : GAIT.reachIdle);
      F.reachOut = r.clamped;
      if(r.clamped && F.planted && (stepping || plan)){
        // 届く範囲を超えた杭は体へ寄せる(脚を伸ばし切らない)。滑りとして計測に出る(例外の時だけ)
        const back = legAnkleXYZ(a, b, r.hipX, r.hipZ, r.knee);
        _gv.set(leg.position.x + back.x, leg.position.y + back.y - D.soleBelow, leg.position.z + back.z);
        player.localToWorld(_gv); _gv.y = groundY;
        if(agile && F.anchor.distanceTo(_gv) > 0.004) F.peel = Math.min(AGILE.peelMax, (F.peel || 0) + dt * AG.peel);   // 引きずらず、つま先から離す
        F.anchor.copy(_gv); F.cur.copy(_gv);
      }
      else if(F.peel && F.planted && !stepping && (!plan || plan.lift > 0.05 || planMoved <= ATTACK_STEP.moved)) F.peel = Math.max(0, F.peel - dt * AG.peel);   // 届く所に戻ったら床へ下ろす
      vr2G.preZ[sd] = leg.rotation.z;   // 元の姿勢の股の開き(次のフレームの初めに戻す。下の updateLocomotion)
      leg.rotation.x += (r.hipX - leg.rotation.x) * w;
      leg.rotation.z += (r.hipZ - leg.rotation.z) * w;
      knee.rotation.x += (r.knee - knee.rotation.x) * w;
    }
    updateFootPose(P, footPlantW, null);   // 足首の向き(股の開きの補正を含む)を股・膝が決まった後で作り直す
    // 足の裏の地面に対する傾きを pitch にする(+ = かかとが上がる)。体の前傾・股の開きを含めたワールドの傾きから直す
    // (足首の規則は脛の傾きだけを見るので、前傾・膝を曲げた立脚で、つま先が地面へ刺さっていた)。最後に元の足首と重みで混ぜる
    for(const sd of ['L','R']){
      const an = legs[sd][2]; if(!an) continue;
      an.updateMatrixWorld(true);
      an.getWorldQuaternion(_gQ); _gv.set(0, 0, 1).applyQuaternion(_gQ);
      const now = Math.asin(Math.max(-1, Math.min(1, -_gv.y)));
      an.rotateX((vr2G.feet[sd].pitch || 0) - now);
      // 足の向き(ワールドの y): 立っている足は着いた時の向きのまま(体が回っても足の裏を地面の上で回さない。
      // 脚のねじれの上限 twistMax を超えた分だけ足が回る)。遊脚は離れた時の向き → 体の向きへ
      const F = vr2G.feet[sd];
      const yawNow = Math.atan2(_gv.x, _gv.z);
      F.yawOff = wrapAngle(yawNow - player.rotation.y);
      if(!F.yawOk){ F.yaw = yawNow; F.liftYaw = yawNow; F.yawOk = true; }
      let dYaw;
      if(F.planted){
        const raw = wrapAngle(F.yaw - yawNow);
        dYaw = Math.max(-GAIT.twistMax, Math.min(GAIT.twistMax, raw));
        const ex = raw - dYaw;   // 上限を超えて足が回る分: つま先の付け根を支点に回す(杭を動かす。次のフレームの脚に効く)
        if(Math.abs(ex) > 1e-5){
          vr2PivotFoot(F, D, F.yaw - ex, agile);
        }
        F.yaw = yawNow + dYaw; F.liftYaw = F.yaw;
      } else {
        dYaw = wrapAngle(F.liftYaw - yawNow) * (1 - swingEase(F.t));
        F.yaw = yawNow + dYaw;
      }
      if(Math.abs(dYaw) > 1e-5){
        an.parent.getWorldQuaternion(_gQp);
        _gQy.setFromAxisAngle(_gUp, dYaw);
        an.quaternion.premultiply(_gQp).premultiply(_gQy).premultiply(_gQp.invert());
      }
      if(w < 1) an.quaternion.copy(_gAnk[sd].slerp(an.quaternion, w));
    }
  }
  function vr2Touchdown(at, run){
    if(stepDustCD > 0) return;
    _stepAt.copy(at);
    if(!motionNext()) spawnLandingDust(_stepAt, 0.26 + run * 0.22);
    else if(run > 0.5 && !motionNextQuiet()) spawnLandingDust(_stepAt, 0.26 + run * 0.22, AGILE.dustRun);   // 軽い足運び: 歩きは煙を出さず、走りも小さく。影の旅人は足音も煙も立てない
    stepDustCD = 0.10;
    if(!state.dodging && !motionNextQuiet()) playFootstep(run);
  }
  /* groundY(root ローカルの地面の高さ)を渡したときだけ、接地の補正(B、core/leg-ik.js)をかける: 地面より下に沈んだ
     足だけ股・膝を直す(体の下降は変えない)。渡さない = 補正しない(空中・回避・顔確認モードの「接地off」)。
     補正の結果は P.legIKLast に残す(テスト・確認用) */
  const _footQa = new THREE.Quaternion(), _footQb = new THREE.Quaternion(), _footE = new THREE.Euler();
  function updateFootPose(P, plant, groundY){
    if(!P || !P.ankleL || !P.ankleR || !P.legL || !P.legR || !P.kneeL || !P.kneeR) return;
    const L = P.footHeelToToe || 0.33;
    const ankleOf = tilt => footAnklePitch(tilt, L, plant).ankle;
    const useIK = groundY !== undefined && groundY !== null && !!P.legDims;
    const last = P.legIKLast || (P.legIKLast = { L:null, R:null });
    [['L', P.legL, P.kneeL, P.ankleL], ['R', P.legR, P.kneeR, P.ankleR]].forEach(([side, leg, knee, ankle])=>{
      if(useIK){
        const r = groundLegIK(P.legDims, leg.rotation.x, knee.rotation.x, groundY, ankleOf);
        if(r.corrected){ leg.rotation.x = r.hip; knee.rotation.x = r.knee; }
        ankle.rotation.x = r.ankle;
        last[side] = r;
      } else {
        ankle.rotation.x = ankleOf(leg.rotation.x + knee.rotation.x);
        last[side] = null;
      }
      /* 再設計: 股関節の開き(z)がある時は、足の向きを「開きが無い時と同じ」(股・膝・足首の x の和で
         前後に傾くだけ)にする足首の回転を、股・膝の回転の逆から求める。膝が曲がっていても足の裏が
         左右に傾かない(z を逆へ回すだけでは、膝の曲げと順序が入れ替わって傾きが残る)。開きが 0 なら今までどおり */
      if(leg.rotation.z){
        _footQa.setFromEuler(leg.rotation).multiply(_footQb.setFromEuler(knee.rotation)).invert();
        _footE.set(leg.rotation.x + knee.rotation.x + ankle.rotation.x, 0, 0, 'XYZ');
        ankle.quaternion.copy(_footQa.multiply(_footQb.setFromEuler(_footE)));
      } else if(ankle.rotation.z || ankle.rotation.y){
        ankle.rotation.set(ankle.rotation.x, 0, 0);
      }
    });
  }

  /* =========================================================
     跳躍・着地の腕の層(CHARACTER-POSE-001 P2、core/jump-arms.js)

     updateLocomotion → applyCombatPose が腕の基準(歩き / 休め / 構え)を書き終えた後に、
     肩・肘のオフセットを足す。休めの重ね合わせ(applyRelaxedIdlePose)は接地中に腕を
     絶対値で書くので、着地の形はその後でなければ消えてしまう。空中はどちらの待機も
     手を出さない(grounded で戻る)ので、updateLocomotion の基準にそのまま乗る。

     ・攻撃・スキル・溜め・必殺技の構え(busy)の間は、クリップが腕を持つので 0 に戻して触らない
     ・回避の間は目標を 0 にして、足し続けたまま追従で消す(切り替えで跳ばない)
     ・武器の手: 収納しきっていれば職の形、抜刀中は従来の肩の前後の抱え込みだけ
       (weaponBlend で連続に混ぜる)。杖の右手は動かさない
     体の下降・着地のタイミング・脚・接地 IK には触れない(腕の回転だけ)。
  ========================================================= */
  /* 戦闘待機の肘の向き(CHARACTER-POSE-001 P3、段階的な試作。core/stance-elbow.js)。
     構え(STANCE)は変えず、静止中の戦闘待機の間だけ、手の位置を保って肘を外へ回す。
     量 stanceElbowK.x(0〜1)は臨界減衰のばねで出入りする(静止 ↔ 歩行・戦闘態勢の出入りは
     約 0.2 秒、攻撃・溜め・照準の始まりは速いばねで 0 へ)。1 フレームで肘を飛ばさないため、
     攻撃の最初の数フレームは、直前の静止の回し角(stanceElbowTurn)を量に比例して縮めながら
     回す(距離で解き直すと、クリップの形では角度が急に大きくなる)。手は動かないので武器の軌道は同じ。
     stanceElbowPre はこのフレームの回す前の肩・肘(検証で同じ時刻の現状と比べるため) */
  const stanceElbowK = { x: 0, v: 0 };
  const stanceElbowPre = { k: 0, shL: [0,0,0], shR: [0,0,0], elL: 0, elR: 0 };
  const stanceElbowTurn = { L: 0, R: 0, k: 0 };   // 最後の静止のフレームの回し角と、その時の量
  const _seQb = new THREE.Quaternion(), _seV = new THREE.Vector3();
  function applyStanceElbowLayer(dt, moving){
    const P = playerMixerParts;
    // 試作の範囲は基本職 4 職だけ(DEC-043)。上位職(state.job)と影の旅人(表に無い)は従来のまま
    const tab = state.job ? null : STANCE_ELBOW[rigKeyOf(state.classDef)];
    if(!P.armL || !P.armR || !P.elbowL || !P.elbowR || !P.handL || !P.handR || !P.waist) return;
    stanceElbowPre.shL[0] = P.armL.rotation.x; stanceElbowPre.shL[1] = P.armL.rotation.y; stanceElbowPre.shL[2] = P.armL.rotation.z;
    stanceElbowPre.shR[0] = P.armR.rotation.x; stanceElbowPre.shR[1] = P.armR.rotation.y; stanceElbowPre.shR[2] = P.armR.rotation.z;
    stanceElbowPre.elL = P.elbowL.rotation.x; stanceElbowPre.elR = P.elbowR.rotation.x;
    if(!tab){ stanceElbowK.x = 0; stanceElbowK.v = 0; stanceElbowPre.k = 0; return; }
    // 攻撃・スキルの動き(必殺技の回転などは振りより長く続く)・溜め・照準・回避・空中。P2 の層と同じく skillAnim を含める
    const busy = !!(state.swinging || state.skillAnim || state.skillCharging || state.ultAiming || state.dodging || !state.grounded);
    const t = stanceElbowTarget(combatStanceWeight(state.combatStanceT), moving, busy);
    // サブ武器の構えは対象外(D3): 静止 ↔ 歩行と同じ速さで 0 へ戻す
    stepStanceElbow(stanceElbowK, state.usingAltWeapon ? 0 : t.target, dt, t.rate);
    const k = stanceElbowK.x;
    stanceElbowPre.k = k;
    if(!(k > 1e-4)){ stanceElbowTurn.L = 0; stanceElbowTurn.R = 0; stanceElbowTurn.k = 0; return; }
    if(!busy) stanceElbowTurn.k = k;
    const root = P.waist.parent;
    for(const side of ['L', 'R']){
      const dist = (tab[side] || 0) * k, pre = preOffset(tab, side, k);
      if(!(dist > 0) && !pre) continue;
      const arm = P['arm' + side], el = P['elbow' + side], hand = P['hand' + side];
      if(pre){
        arm.rotation.x += pre.sh[0]; arm.rotation.y += pre.sh[1]; arm.rotation.z += pre.sh[2];
        el.rotation.x += pre.el;
      }
      if(dist > 0){
        const sh = [arm.rotation.x, arm.rotation.y, arm.rotation.z];
        const ep = [el.position.x, el.position.y, el.position.z], hp = [hand.position.x, hand.position.y, hand.position.z];
        let e;
        if(busy){
          // 攻撃などの始まり: 直前の静止の角度を、量の比で縮める
          const turn = stanceElbowTurn.k > 1e-4 ? stanceElbowTurn[side] * Math.min(1, k / stanceElbowTurn.k) : 0;
          e = swivelByTurn(sh, ep, el.rotation.x, hp, turn);
        } else {
          // 体の外向き(左 −x / 右 +x)を、肩の親の座標系へ。親から体の組み(root)までの
          // ローカルの回転を掛け合わせる(行列の更新をしない ―― 毎フレームの負荷を増やさない)
          // (外向きは視線のリグが腰を回す前の腰で求める。体幹の回転の分だけ外がわずかにずれる)
          _seQb.identity();
          for(let o = arm.parent; o && o !== root; o = o.parent) _seQb.premultiply(o.quaternion);
          _seV.set(side === 'L' ? -1 : 1, 0, 0).applyQuaternion(_seQb.invert());
          const r = swivelElbowOut(sh, ep, el.rotation.x, hp, [_seV.x, _seV.y, _seV.z], dist);
          stanceElbowTurn[side] = r.turn;
          e = r.euler;
        }
        arm.rotation.set(e[0], e[1], e[2]);
      }
    }
  }

  let jumpArmOff = zeroJumpArm();
  let jumpLandT = 99, jumpLandK = 0;
  // 滞空の時間・離地の上向きの速さ・その滞空の gate の最大(跳んでいない浮きで形を出さない。jumpAirGate)
  let jumpAirT = 0, jumpLiftV = 0, jumpGatePeak = 0;
  function applyJumpArmLayer(dt){
    const P = playerMixerParts;
    if(!P || !P.armL || !P.armR || !P.elbowL || !P.elbowR || !state.classDef) return;
    const rk = rigKeyOf(state.classDef);
    if(!JUMP_ARM_POSE[rk]) return;   // 影の旅人など、表の無い系列は従来の空中の処理のまま
    const d = dt > 0 ? dt : 0;
    jumpLandT += d;
    let gate = 1;
    if(!state.grounded){
      if(jumpAirT === 0){ jumpLiftV = state.yVel; jumpGatePeak = 0; }
      jumpAirT += d;
      gate = jumpAirGate(jumpAirT, jumpLiftV);
      jumpGatePeak = Math.max(jumpGatePeak, gate);
    } else if(jumpAirT > 0){
      jumpLandK *= jumpGatePeak;   // 坂の浮きのような短い滞空では着地の山を出さない
      jumpAirT = 0;
    }
    const busy = state.swinging || state.skillAnim || state.skillCharging || state.ultAiming;
    if(busy){ resetJumpArm(jumpArmOff); return; }
    const phase = state.dodging ? null : jumpArmPhase(state.yVel, state.grounded, jumpLandT, jumpLandK, 8, gate);
    // 抜刀中の武器の手の代わり: 従来の空中の肩の前後(updateLocomotion の旧式と同じ量)
    const jm = JUMP_AIR_MOTION[rk] || JUMP_AIR_MOTION.warrior;
    const rise = state.grounded ? 0 : Math.max(-1, Math.min(1, state.yVel/7));
    const tuck = (rise > 0 ? rise : rise*0.45) * jm.tuckMul;
    const mageStaff = rk === 'mage' && !state.usingAltWeapon;
    const stowed = P.weaponSockets ? weaponBlend(state.weapon) : 0;
    /* CHARACTER-POSE-001 P3R(Human 承認 2026-12-01、案 a): 剣士(基本職)が大剣を両手で抜いている間だけ、
       武器の手の量を左右で同じにし(平均 −0.315)、ばねの速さも左右で同じにする。両肩へ同じ角度を足せば
       両手の間隔は変わらない(肩の x の回転は親の座標系で前から掛かり、両肩は x 方向に並ぶ)。W-A3 の構えでは
       左右の差(−0.35 / −0.28)で間隔が 3 cm を超えていた。休めの跳躍・他の職・上位職・サブ武器は従来のまま */
    const twoHandDrawn = rk === 'warrior' && !state.job && !state.usingAltWeapon && stowed < 0.5;
    const fallback = twoHandDrawn
      ? { L: -0.315*tuck*jm.armMul, R: -0.315*tuck*jm.armMul }
      : { L: -0.35*tuck*jm.armMul, R: -0.28*tuck*jm.armMul };
    const free = mageStaff ? { L: 1, R: 1 } : { L: stowed, R: stowed };
    const target = phase ? jumpArmTarget(rk, phase, free, fallback, state.usingAltWeapon, state.job) : null;
    stepJumpArmOffset(jumpArmOff, target, dt, twoHandDrawn ? null : jumpArmLead(rk));
    // 目標が 0(回避中・待機)で、位置も速さも十分小さければ 0 にそろえる(待機に微小な値を残さない)
    if((!target || jumpArmIsZero(target)) && jumpArmIsZero(jumpArmOff)) resetJumpArm(jumpArmOff);
    const o = jumpArmOff;
    P.armL.rotation.x += o.shL[0]; P.armL.rotation.y += o.shL[1]; P.armL.rotation.z += o.shL[2];
    P.armR.rotation.x += o.shR[0]; P.armR.rotation.y += o.shR[1]; P.armR.rotation.z += o.shR[2];
    P.elbowL.rotation.x += o.elL;  P.elbowR.rotation.x += o.elR;
  }

  function updateLocomotion(dt, moveSpeed){
    motionNextBegin();   // 前のフレームで比較用の動きの層が書いた分を戻す
    const P = playerMixerParts;
    const moving = state.grounded && moveSpeed > 0.35;   // m/s
    const busy = state.swinging || state.skillAnim
              || state.skillCharging || state.ultAiming;
    /* CHARACTER-REBUILD-001 W7: 通常攻撃の振り(state.swinging)の間も歩行の層を外さない。外すと、層が地面に止めていた
       足が攻撃の姿勢の足へ重みで滑って戻り、振り始めの数フレームで足が地面の上を大きく滑っていた(計測: 弓師の攻撃の
       最大 9 m/s)。層の中では、動いていれば足を運び、止まっていれば攻撃の姿勢の足の位置へ「置き直す 1 歩」で移る。
       スキルの動作・溜め・必殺の狙いは今までどおり外す(体の動きが大きく、決まった脚の姿勢を持つ) */
    // バーサーカーの連撃のスライド(combo)は、新しい動きの時だけ通常攻撃の踏み込みと同じに扱う
    const gaitBusy = (state.skillAnim && !comboSlide()) || state.skillCharging || state.ultAiming;
    const gait = vr2GaitAdvance(dt, gaitBusy);          // VR-2m1: 8 職(影の旅人は null)
    const gaitMove = !!(gait && gait.moving);
    gaitMoveK += ((gaitMove && !gait.stopping ? 1 : 0) - gaitMoveK) * Math.min(1, (dt > 0 ? dt : 0) * (gaitMove ? 8 : 6));
    if(gaitMoveK < 1e-4) gaitMoveK = 0;
    const crun = combatRunFor(state.classDef && state.classDef.key, state.job);
    const postureK = 1 - (crun ? crun.postureRelief : 0) * gaitMoveK;   // 上位職の恒久の前傾・沈みを移動中に弱める
    // CHARACTER-MOTION-REBUILD-002: 恒久の前傾・沈みは構えの度合い(1 フレーム前の relaxCombatBlend)で強める。探索では自然に立つ
    const jobBias = jobPostureBiasAt(state.job, relaxCombatBlend);
    // state.maxHpが未確定(0)の間はhpRatio=1(苦しんでいない)扱いにする安全弁
    const hpRatio = state.maxHp>0 ? state.hp/state.maxHp : 1;
    const lhm = (hpRatio>0 && hpRatio<=LOW_HP_RATIO)
      ? ((state.classDef && LOW_HP_MOTION[rigKeyOf(state.classDef)]) || LOW_HP_MOTION.warrior) : null;

    // stride phase advances with ground covered
    // roughly 0.85 strides per metre covered, so the feet track the ground
    if(gaitMove) strideT = strideFromPhase(gait.phi, gait.g.stance);   // VR-2m1: 腕・胴の振りを実際の足の運びに合わせる
    else if(moving) strideT += moveSpeed * dt * 2.7;
    else       strideT += dt * 1.4;               // idle breathing keeps ticking

    const B = P.build || BUILD.warrior;   // T-2: BUILD はキャラクター系列キー
    const swing = moving ? Math.min(0.62, 0.045 + 0.085 * moveSpeed) * B.strideAmp : 0;
    const s = Math.sin(strideT);
    const run = Math.min(1, swing / 0.55);        // 0 at a walk, 1 at a sprint

    /* A footfall throws up dust. Now that the stride actually runs at a real
       cadence this is worth having: it is the cue that ties the character to
       the floor, and its absence is a large part of why a walk reads as a
       slide even once the legs are moving. Fired on the phase crossing, so
       each puff lands under the foot that is actually planting. */
    if(moving && state.grounded && !gaitMove && !(vr2G.swingStill && motionNext())){   // VR-2m1 の層は土煙・足音を実際の着地で出す(vr2Touchdown)。比較用の姿は、その場の攻撃で足音と煙を出さない(歩きに見える)
      const half = Math.floor(strideT / Math.PI);
      if(half !== lastStrideHalf){
        lastStrideHalf = half;
        const plant = (half % 2 === 0) ? P.kneeR : P.kneeL;
        if(plant && stepDustCD <= 0 && !motionNextQuiet()){
          plant.getWorldPosition(_stepAt);
          _stepAt.y = state.pos.y;
          spawnLandingDust(_stepAt, 0.26 + run*0.22);
          stepDustCD = 0.10;
        }
        /* 足音。土煙とまったく同じ瞬間に鳴らす ―― 鳴らす間隔を別に
           持たせるのではなく、既にここにある歩幅の位相(距離ベースで
           進み、速度が上がれば詰まり、止まれば -999 でリセットされる)を
           そのまま使う。踏んだ場所の材質は surfaceAt() が答え、材質が
           登録されていないダンジョンでは何も鳴らない
           (playFootstep、02-world-common.js) */
        if(!state.dodging && !motionNextQuiet()) playFootstep(run);
      }
    } else lastStrideHalf = -999;
    stepDustCD = Math.max(0, stepDustCD - dt);

    // legs: the hip swings the thigh, and the knee folds as that leg comes
    // through - a straight-legged swing is what reads as a puppet on sticks
    if(P.legL && P.legR){
      P.legL.rotation.x =  s * swing;
      P.legR.rotation.x = -s * swing;
      // VR-2m1: 前のフレームに歩行の層が書いた股の開きを、元の姿勢の値へ戻す(股の開きは構え applyPose だけが書き、
      // 書かない職・場面では前の値が残る。層の値が残ると、次のフレームの「待機の位置」がそれで決まり、
      // 魔法使い・弓師で足が置き直しを繰り返して浮いていた)
      vr2GaitSyncRig(P);
      if(vr2G.preZOk){ P.legL.rotation.z = vr2G.preZ.L; P.legR.rotation.z = vr2G.preZ.R; vr2G.preZOk = false; }
      // 再設計: 股関節の開き(z)は構え(applyPose)だけが書く。歩き・空中・休めでは毎フレーム 0 へ戻す
      // (なめらかに。踏み切り・着地の 1 フレームで脚が跳ばない)。構えの間は applyPose が毎フレーム書き直す
      const legZk = Math.exp(-(dt > 0 ? dt : 0) * 10);
      P.legL.rotation.z *= legZk; P.legR.rotation.z *= legZk;
      if(P.kneeL && P.kneeR){
        // バーサーカーの低い構え(ユーザー指摘: 既存の前傾バイアスだけでは
        // 足りない、「姿勢を低くした」蛮族らしい構えそのもの)。常時の
        // 膝の曲がりをベースラインへ上乗せする ―― ストライドで動く量
        // (swing起点の項)には触れず、+0.05だった静的なベースラインだけ
        // 職業分を追加するので、歩行アニメの形自体は変えていない
        // バーサーカーの低い構え。値の出どころは core/combat-stance.js の
        // JOB_POSTURE_BIAS 一箇所 ―― Combat Idle 側も同じ表を読むので、
        // 構えを当てた瞬間にここで書いた分が消える、という事故が起きない
        const jobKneeBias = jobBias.knee * postureK;
        P.kneeL.rotation.x = Math.max(0,  s) * swing * 1.55 * B.kneeLift + 0.05 + jobKneeBias;
        P.kneeR.rotation.x = Math.max(0, -s) * swing * 1.55 * B.kneeLift + 0.05 + jobKneeBias;
      }
    }
    /* 非戦闘の移動(CHARACTER-VIS-001 T-1)。腕の基準姿勢と上半身の
       run 由来項を、構え ↔ 休め(STANCE_RELAXED)で混ぜる。ウェイトは
       relaxCombatBlend(05-rendering-rig.js)で、stepRelaxedBlends() は
       この関数の後の applyCombatPose() で進むため **1フレーム前の値**。
       更新順は戦闘ポーズ全体へ波及するので変えていない。
       walkW = 1 のとき従来の armLBase / 係数そのもの。 */
    const walkW = relaxCombatBlend;
    const armBase = (P.armLBase && P.armRBase && P.elbowLBase && P.elbowRBase)
      ? locomotionArmBase(
          { shL:[P.armLBase.x, P.armLBase.y, P.armLBase.z],
            shR:[P.armRBase.x, P.armRBase.y, P.armRBase.z],
            elL:P.elbowLBase.x, elR:P.elbowRBase.x },
          /* 歩いている間の休め側は、腕を体の横へ下ろした形(CH1-EXP X-3)。
             止まっている度合い(relaxStopBlend、1 フレーム前の値)で休め姿勢と
             混ぜるので、歩き出しでも止まりでも基準が連続に変わる */
          relaxedWalkStance(activeRelaxedStance(rigKeyOf(state.classDef), state.usingAltWeapon, state.job), relaxStopBlend),
          walkW)
      : null;
    const runUpper = run * locomotionMix(RELAXED_WALK_UPPER.run, 1, walkW);
    P.walkArmW = moving ? walkW : null;   // Motion Panel の読み取り用(motionRigSnapshot)
    // arms counter-swing from the shoulder, elbows keeping a live bend
    /* 腕の振れは swing をそのまま使わず、なめらかに追わせる(CH1 follow-up A)。
       止まった瞬間に振り途中の腕が基準へ跳ばず、歩き出しも一気に振り出さない */
    armSwingAmp = stepArmSwingAmp(armSwingAmp, swing, dt);
    if(!busy && P.armL && P.armR && armBase){
      const stanceSwing = P.armSwing !== undefined ? P.armSwing : 1;
      const relaxedSwing = RELAXED_WALK_ARM_SWING[rigKeyOf(state.classDef)] ?? stanceSwing;
      const asw = locomotionMix(relaxedSwing, stanceSwing, walkW) * 0.62 * B.armSwing;
      P.armL.rotation.set(armBase.shL[0] - s * armSwingAmp * asw, armBase.shL[1], armBase.shL[2]);
      P.armR.rotation.set(armBase.shR[0] + s * armSwingAmp * asw, armBase.shR[1], armBase.shR[2]);
      if(P.elbowL && P.elbowR){
        /* 非戦闘は肘が肩の振れに追従して曲がり、構え(walkW = 1)は従来どおり
           (core/relaxed-idle.js locomotionElbowBend、CH1-EXP X-3 / follow-up A) */
        const bend = locomotionElbowBend(s, armSwingAmp, walkW, armSwingAmp * asw);
        P.elbowL.rotation.x = armBase.elL - bend.l;
        P.elbowR.rotation.x = armBase.elR - bend.r;
      }
    }
    // waist: the shoulders lead the hips through the stride and the chest
    // pitches forward as the pace picks up. Everything above the belt is
    // parented here, so this is the difference between walking and sliding.
    // While a strike owns the trunk we leave it alone entirely - it eases
    // back to the stride pose on its own once the swing releases.
    if(P.waist && !busy){
      /* VR-2m1: 骨盤(root)が前へ出る足の側へ回る分、胴は逆へ回る(右足が前 = 左の肩が前。腕の振りと同じ向き) */
      const twist = gaitMove ? s * (gait.g.yaw + 0.05 + 0.06 * gait.g.run) * B.shoulderRoll
                             : -s * swing * 0.30 * B.shoulderRoll;
      // 上位ジョブ「バーサーカー」の常時前傾姿勢(資料16.2番「常に敵へ
      // 飛びかかりそうなシルエット」)。以前はapplyJobPromotionVisual側で
      // P.waist.rotation.xへ一度だけ書いていたが、この関数が毎フレーム
      // pitchを上書きするため即座に消えてしまっていた。恒久的な前傾は
      // ここのpitch自体に加算する
      // バーサーカーの常時前傾。上の膝と同じく JOB_POSTURE_BIAS が出どころ
      const jobPitchBias = jobBias.waistPitch * postureK;
      // 低HP時の前傾(職業ごとの上乗せ、LOW_HP_MOTION参照)
      const lowHpPitchBias = lhm ? lhm.pitchBias : 0;
      const pitch = (moving ? 0.02 + runUpper*0.11 : Math.sin(strideT*0.8)*0.014) + jobPitchBias + lowHpPitchBias;
      const roll  = s * swing * 0.07 * B.shoulderRoll;
      P.waist.rotation.y += (twist - P.waist.rotation.y) * Math.min(1, dt*15);
      P.waist.rotation.x += (pitch - P.waist.rotation.x) * Math.min(1, dt*8);
      P.waist.rotation.z += (roll  - P.waist.rotation.z) * Math.min(1, dt*13);
      // hips travel laterally against the shoulders. This is the single
      // clearest read on how somebody walks, and it is where the two builds
      // differ most: a wider pelvis swings further for the same stride.
      // 低HP時のふらつき(職業ごとの上乗せ、LOW_HP_MOTION参照)
      const lowHpSwayMul = lhm ? lhm.swayMul : 1;
      const sway = (gaitMove ? 0   // VR-2m1: 骨盤の左右は root(脚ごと)で動かす(下)。胴はその上に乗る
                  : moving ? -s * swing * 0.055 * B.hipSway
                           : Math.sin(strideT*0.55) * 0.008 * B.idleShift) * lowHpSwayMul;
      /* Combat Idle の重心移動も「目標値」として合成してから同じ lerp に
         載せる。以前は lerp の後で position.x へ直接足していたため、
         足した分が収束率(dt*12)で割った分だけ積み上がり、振幅が fps に
         比例して膨らんでいた(30fps 3.4cm → 144fps 13.4cm、設計値 1.0cm)。
         combatIdleWaistTarget が 0 のときの計算は元の式と完全に一致する
         ので、移動中の既存モーションは変わらない。 */
      P.waist.position.x = stepWaistShift(P.waist.position.x, sway, combatIdleWaistTarget, dt);
    }

    // ---- airborne: knees tuck on the way up, legs reach on the way down ----
    if(!state.grounded && P.legL && P.legR && P.kneeL && P.kneeR){
      const jm = (state.classDef && JUMP_AIR_MOTION[rigKeyOf(state.classDef)]) || JUMP_AIR_MOTION.warrior;
      const rise = Math.max(-1, Math.min(1, state.yVel/7));
      const tuck = (rise > 0 ? rise : rise*0.45) * jm.tuckMul;
      P.legL.rotation.x = -0.30*tuck - 0.06;
      P.legR.rotation.x = -0.22*tuck + 0.10;
      P.kneeL.rotation.x = Math.max(0.05, 1.15*tuck);
      P.kneeR.rotation.x = Math.max(0.05, 0.85*tuck);
      /* 4 職の腕は applyJumpArmLayer(下、CHARACTER-POSE-001 P2)が段階ごとの形を追従で重ねる。
         ここで肩の前後を一気に書くのは、その表を持たない系列(影の旅人)だけ ―― 従来のまま */
      if(!busy && P.armL && P.armR && armBase && !JUMP_ARM_POSE[rigKeyOf(state.classDef)]){
        P.armL.rotation.x = armBase.shL[0] - 0.35*tuck*jm.armMul;
        P.armR.rotation.x = armBase.shR[0] - 0.28*tuck*jm.armMul;
      }
    }

    // ---- the dodge: tuck low and lean hard into the roll ----
    if(state.dodging && P.waist && P.kneeL && P.kneeR){
      const dm = (state.classDef && DODGE_MOTION[rigKeyOf(state.classDef)]) || DODGE_MOTION.warrior;
      const dodgeK = Math.max(0, Math.min(1, state.dodgeT/0.2));
      const curl = Math.sin(dodgeK*Math.PI);      // 0 -> 1 -> 0 across the roll
      // 横っ跳び系(盗賊/弓師)は入力方向に応じて左右どちらかへ傾ける。
      // 無入力(その場ロール)ならsignは0になり、waistRollは掛からない
      const sideSign = state.moveInput ? Math.sign(state.moveInput.x||0) : 0;
      P.waist.rotation.x = dm.waistPitch*curl;
      P.waist.rotation.z = dm.waistRoll*curl*sideSign;
      P.kneeL.rotation.x = 0.10 + dm.kneeCurl*curl;
      P.kneeR.rotation.x = 0.10 + dm.kneeCurl*curl;
      P.legL.rotation.x = -dm.legCurl*curl;
      P.legR.rotation.x = -dm.legCurl*curl;
      if(dm.torsoSquash && P.torso && P.torsoBaseScale){
        const sq = 1 - dm.torsoSquash*curl;
        P.torso.scale.set(P.torsoBaseScale.x*(1+dm.torsoSquash*curl*0.6), P.torsoBaseScale.y*sq, P.torsoBaseScale.z*(1+dm.torsoSquash*curl*0.6));
      }
    } else if(P.torso && P.torsoBaseScale && P.torso.scale.y !== P.torsoBaseScale.y){
      P.torso.scale.copy(P.torsoBaseScale);   // 魔法使いの明滅ロール後、次のロールに備えて確実に戻す
    }

    // グラフィック刷新(Hit反応): 被弾時に上半身がわずかに仰け反る。
    // state.playerHitReactT はapplyIncomingDamageMul(07-ai-combat.js、
    // 敵/ボス/罠すべての被ダメ経路が必ず通る一元的な関数)がセットする。
    // 上の通常移動/ジャンプ/ドッジのwaist.rotation.x決定より後にここで
    // 加算することで、他の姿勢に上書きされず一瞬だけ乗る(0.20秒で減衰)
    if(state.playerHitReactT > 0 && P.waist){
      const reactK = state.playerHitReactT / 0.20;   // 1(直後)->0(収まる)
      P.waist.rotation.x -= 0.18 * Math.sin(reactK*Math.PI);   // 負方向=後ろに仰け反る
      state.playerHitReactT = Math.max(0, state.playerHitReactT - dt);
    }

    // lean into the direction of travel, and out of it when stopping
    const targetLean = moving ? Math.min(0.13, moveSpeed*0.019) * locomotionMix(RELAXED_WALK_UPPER.lean, 1, walkW) : 0;
    const rel = state.facing;
    /* VR-2m1: 加速で前へ、減速で後ろへ重心を傾ける(加速度 × 0.012、上限 0.10 rad) */
    let accLX = 0, accLZ = 0;
    if(gait && gait.eligible){
      accLX = Math.max(-0.10, Math.min(0.10, gait.ax * 0.012));
      accLZ = Math.max(-0.10, Math.min(0.10, gait.az * 0.012));
    }
    leanX += ((Math.sin(rel)*targetLean + accLX) - leanX) * Math.min(1, dt*8);
    leanZ += ((Math.cos(rel)*targetLean + accLZ) - leanZ) * Math.min(1, dt*8);

    // landing: squash on the frame the feet touch down
    if(state.grounded && !wasGrounded){
      landSquash = Math.min(1, Math.abs(state.landVel || 6) / 11);
      jumpLandT = 0; jumpLandK = landSquash;   // 着地の腕の山(applyJumpArmLayer)。強さは膝の沈みと同じ
      spawnLandingDust(state.pos, landSquash);
      addShake(0.03 * landSquash);
    }
    wasGrounded = state.grounded;
    landSquash = Math.max(0, landSquash - dt*4.2);

    const airT = state.grounded ? 0 : Math.max(-1, Math.min(1, state.yVel/8));
    if(landSquash > 0.01 && P.kneeL && P.kneeR && state.grounded && !state.dodging){
      P.kneeL.rotation.x = Math.max(P.kneeL.rotation.x, landSquash*0.9);
      P.kneeR.rotation.x = Math.max(P.kneeR.rotation.x, landSquash*0.9);
    }
    const squash = 1 - landSquash*0.22 + airT*0.06;
    const stretch = 1 + landSquash*0.13 - airT*0.03;
    player.scale.set(stretch, squash, stretch);

    if(P.torso && P.torsoBaseScale){
      // 低HP時は息が乱れて呼吸の振幅が大きくなる(職業ごとの倍率、LOW_HP_MOTION参照)
      const lowHpBreathMul = lhm ? lhm.breathMul : 1;
      const breath = 1 + (moving ? 0.012 : 0.028) * lowHpBreathMul * Math.sin(strideT * (moving ? 1.0 : 0.62));
      P.torso.scale.set(P.torsoBaseScale.x*breath, P.torsoBaseScale.y, P.torsoBaseScale.z*breath);
    }
    const bob = gaitMove ? pelvisBob(strideT, gait.g) * gait.w   // VR-2m1: 立脚 / 遊脚に合わせた骨盤の上下(脚の層が足を地面に保つ)
              : (moving ? Math.abs(Math.sin(strideT))*(0.05 + runUpper*0.035)
                        : Math.sin(strideT)*0.022) * B.bobAmp;
    if(gaitMove && gait.w > 0){
      // 骨盤の左右(立脚の足の側へ)と回旋(前へ出る足の側の骨盤が前へ)。root の見た目だけ(判定・向きの state は変えない)
      const yaw = player.rotation.y, side = -gait.g.sway * Math.cos(strideT) * gait.w;
      player.position.x += Math.cos(yaw) * side; player.position.z -= Math.sin(yaw) * side;
      player.rotation.y = yaw - gait.g.yaw * Math.sin(strideT) * gait.w;
    }
    // バーサーカーの低い構え(続き): 膝の曲がりだけでなく、全身をわずかに
    // 沈めて姿勢そのものの低さを見せる。state.pos.y(当たり判定・接地)
    // には触れず、bobと同じくplayerメッシュの見た目のY位置だけを動かす
    const jobCrouchY = jobBias.bodyY * postureK;
    player.position.y += bob + jobCrouchY;
    player.rotation.x = -leanZ*0.55;
    player.rotation.z =  leanX*0.55;

    // dt と moving は非戦闘Idle(Exploration/Social)のクロスフェードが使う。
    // 攻撃・スキル・必殺技の分岐は従来どおりで、引数は見ていない
    applyCombatPose(dt, moving);   // an attack or a charge overrides the walk cycle
    motionNextShift(dt);   // CHARACTER-REBUILD-NEXT: 踏み込みの戻り(比較用の姿だけ)。足の接地の計算より先に決める
    applyJumpArmLayer(dt);         // 跳躍・着地の腕(CHARACTER-POSE-001 P2)。待機・構えの重ね合わせの後に足す
    applyStanceElbowLayer(dt, moving);   // 戦闘待機の肘の向き(CHARACTER-POSE-001 P3 試作)。静止中の構えだけ
    updateLookRig(dt, moving);   // 視線 → 頭 → 体幹 の配分(core/look-rig.js)。
                         // applyCombatPose の後、updateGrip の前 ―― 体幹の
                         // 角度が決まってからでないと手の位置が確定しない
    // 足首(CHARACTER-BODY-001 A): 股・膝の角度が全部決まった後に、足の裏を床へ沿わせる。空中では曲げない。
    // 回避(0.2 秒のロール)も曲げない: 脚を抱え込む(脛の傾き 60〜73°)ので、足の裏を床へ沿わせると背屈が上限を超えて
    // 足だけが水平に折れて見える。回避の間は今までどおり足が脛に沿う(Review Minor-1)。入るときは速く(30/s)外す
    const footPlantTarget = (state.grounded && !state.dodging) ? 1 : 0;
    footPlantW += (footPlantTarget - footPlantW) * Math.min(1, dt * (footPlantTarget ? 12 : 30));
    /* 接地の補正(B): 接地していて回避でない時だけ。地面 = 足元(state.pos.y、平らな地面)を体のローカルへ。体の高さは
       この後の applyPoseShift でクリップの drop / lift が足されるので、その分を先に入れる(体の下降は変えない) */
    let footGroundY = null;
    if(footPlantTarget && player){
      /* 見た目だけの体の下がり(待機の呼吸の上下 bob の下がる側、上位職の構えの沈み jobCrouchY。例: バーサーカー −0.045)は
         地面の計算から外す = 旧のとおり足がわずかに沈むのを許し、膝を屈伸させない(待機・構えの見た目を変えない。Review M-1)。
         上がる側(歩きの上下)はそのまま入れる(足が浮いて見える所を沈みと取り違えない) */
      const visualDown = Math.min(0, bob + jobCrouchY);
      const rootY = player.position.y - visualDown + _poseShift.y;
      footGroundY = (state.pos.y - rootY) / (player.scale.y || 1);
    }
    updateFootPose(playerMixerParts, footPlantW, footGroundY);
    applyPoseShift();    // the lunge and the sink that give a blow its weight
    applyVr2GaitLayer(dt, moving && !vr2G.swingStill);   // VR-2m1: 歩行・走行の接地(8 職、影の旅人以外)。体の位置が全部決まった後に脚を解く
    motionNextPose(dt, moving);   // CHARACTER-REBUILD-NEXT: 比較用の姿だけ(それ以外は何もしない)
    updateGrip();        // the weapon lands on wherever the hand ended up
    motionNextGrip(dt);
    updateBowDraw();     // and the string on wherever the drawing hand ended up
    updateBladeTrail(dt);
    /* Debug Motion Preview の Visual Freeze(05-rendering-rig.js)。
       モーションの連鎖が全部書き終わった最後に、見た目だけを書き戻す。
       通常プレイでは state.motionFreeze が false のまま即 return する */
    applyMotionFreeze();
  }

  /* =========================================================
     LOOK RIG ―― 「どこを見ているか」を身体へ配分する

     目/頭/体幹の可動域と配分の式そのものは core/look-rig.js(ユニット
     テスト済み)にあり、ここが担当するのは 2 つだけ:
       1. 今フレームの「見る相手」を決める
       2. 出てきた角度を three.js のピボットへ書く

     ■ 見る相手の決め方(引き継ぎ資料のターゲット方針を、この実装に
        実際にある状態へ対応付けたもの)
       資料は SOCIAL / EXPLORATION / DRAWING / COMBAT / POST_COMBAT /
       SHEATHING という状態機械を前提にしていたが、この実装にその状態機械は
       無い。代わりに、同じ意味を持つ既存の状態がそのまま使える:
         combat / drawing / post-combat → state.combatStanceT > 0
             (攻撃・被弾・敵の接近で立つ戦闘態勢。core/combat-stance.js)
             → 最も近い「見えている」生存敵を見る
         sheathing                      → 戦闘態勢が切れていく間
             → linger(0.45秒)が直前の方向を保持したまま薄れる
         exploration / social           → それ以外
             → 近くに仲間がいればそちら、いなければゆっくり見回す

     ■ 「見えている」敵しか見ない
       視界制限(core/enemy-visibility.js)で hidden の敵は、プレイヤーから
       見えていない。そちらへ顔を向けてしまうと、壁の向こうの敵の位置を
       視線が漏らしてしまう ―― せっかくの「壁の向こうに何かいるかも
       しれない」が台無しになるので、visLevel が hidden の敵は選ばない。
  ========================================================= */
  const LOOK_TARGET_RANGE = 22;       // これより遠い相手は見ない
  const LOOK_COMPANION_RANGE = 7;     // 探索中に仲間へ視線を向ける距離
  /* 見ている向き・linger・見回し・最終の角度の控え。1 フレームの更新は
     core/look-rig.js の stepLookRig(純粋関数。CH1-COMP W1-1) */
  let lookRigState = initialLookState();
  let lookTargetKindNow = null;       // 'enemy' / 'ally' / null(Motion Panel 用)
  const _lookAt = new THREE.Vector3();

  /* 今フレームの「見る相手」の位置。どの状態で誰を見るかは
     core/look-rig.js の lookTargetKind にまとめてある(CH1-COMP W1-1):
     戦闘態勢中・振り中は見えている敵だけ、移動中は仲間を見ない、
     会話・演出中と止まっている探索中は従来どおり 7m 以内の仲間 */
  function findLookTarget(moving){
    const combat = (state.combatStanceT||0) > 0 || !!state.swinging;
    // 戦闘態勢中は敵。見えている個体だけが対象(上のコメント参照)
    let enemyPos = null;
    if(combat){
      let bestD = LOOK_TARGET_RANGE;
      for(let i=0;i<enemies.length;i++){
        const en = enemies[i];
        if(!en || en.dead || en.dormant || !en.group) continue;
        if(en.visLevel === 'hidden') continue;
        const d = state.pos.distanceTo(en.group.position);
        if(d < bestD){ enemyPos = en.group.position; bestD = d; }
      }
    }
    // 近くの仲間。ゲスト(2部制)も同じ扱い
    const mate = companion || guestCompanion;
    const mateNear = !!(mate && mate.pos && state.pos.distanceTo(mate.pos) < LOOK_COMPANION_RANGE);
    lookTargetKindNow = lookTargetKind({
      dialogue: !!state.dialogueActive, combat, moving: !!moving,
      enemyVisible: !!enemyPos, companionNear: mateNear,
    });
    if(lookTargetKindNow === 'enemy') return enemyPos;
    if(lookTargetKindNow === 'ally') return mate.pos;
    return null;
  }

  function updateLookRig(dt, moving){
    const P = playerMixerParts;
    if(!P.eyePivot || !P.headLookPivot || !P.waist) return;
    /* 旋回する必殺技(阿修羅など)の最中は手を出さない。
       あの間 player.rotation.y は swingLockFacing + 回転量 で直接回され、
       visualFacing は入力時のまま固定される。その差を「見ている向きとの
       ずれ」として食わせると、首と腰が毎フレーム可動域いっぱいまで
       振り切れてしまう ―― 回っている間は正面を向いたままにする。
       配分の強さも 0 にしておく(回り終えた後、正面から追い始める) */
    if(state.skillAnim && state.skillAnim.type === 'spin'){
      P.headLookPivot.rotation.set(0,0,0);
      P.eyePivot.rotation.set(0,0,0);
      lookRigState.weight = 0;
      return;
    }

    const target = findLookTarget(moving);
    let targetAngles = null;
    if(target){
      _lookAt.subVectors(target, state.pos);
      // 見上げ/見下ろし。目の高さ(約1.5m)を基準にした仰角
      const flat = Math.hypot(_lookAt.x, _lookAt.z);
      targetAngles = {
        yaw: Math.atan2(_lookAt.x, _lookAt.z),
        pitch: flat > 0.2 ? Math.atan2((_lookAt.y + 0.9) - 1.5, flat) : 0,
      };
    }
    /* 追従・linger・見回し・配分(core/look-rig.js)。
       相手が居なくなると linger(0.45秒)が直前の向きを保ったまま薄れ、
       その後は進行方向を基準にゆっくり見回す。切り替わりで頭が
       1 フレームで跳ばないよう、配分の強さを追わせてある */
    lookRigState = stepLookRig(lookRigState, {
      target: targetAngles, bodyYaw: visualFacing,
      classKey: state.classDef && state.classDef.key, jobKey: state.job,
    }, dt);
    const look = lookRigState.out;

    /* 書き込み。waist は歩行・構え・被弾の仰け反りが既に書いた値へ
       「加算」する ―― 上書きするとそれらが消える。頭と目は Look Rig
       専用のピボットなので代入でよい。 */
    /* pitch の符号: この実装の waist.rotation.x は「正 = 前へ傾く(下を向く)」
       (updateLocomotion の走行時の前傾、被弾の仰け反りが -= なのと同じ向き)。
       look.*Pitch は「正 = 見上げる」なので、書き込む時に反転する。
       頭と目のピボットも three.js の +X 回転で顔が下を向くため同じ扱い。 */
    P.waist.rotation.y += look.waistYaw;
    P.waist.rotation.x -= look.waistPitch;
    P.headLookPivot.rotation.y = look.headYaw;
    P.headLookPivot.rotation.x = -look.headPitch;
    P.eyePivot.rotation.y = look.eyeYaw;
    P.eyePivot.rotation.x = -look.eyePitch;

    /* Debug Motion Preview 用の控え。デバッグモードでなければ一切
       触らない ―― 通常プレイでは毎フレームの if が1本増えるだけ。
       ここで取るのは「今フレーム実際に書いた値そのもの」で、パネルの
       ために計算をやり直さない(やり直すと表示と実物がずれる)。
       見る相手は 'enemy' / 'ally' を分けて出す(CH1-COMP W1-1) */
    if(state.debugMode){
      motionDebugLook.target = target ? lookTargetKindNow : lookRigState.mode;
      motionDebugLook.lookYaw = lookRigState.lookYaw;
      motionDebugLook.waistYaw = look.waistYaw;
      motionDebugLook.headYaw = look.headYaw;
      motionDebugLook.headPitch = look.headPitch;
      motionDebugLook.eyeYaw = look.eyeYaw;
      motionDebugLook.eyePitch = look.eyePitch;
    }
  }

  /* updateLookRig が毎フレーム書き、14-hud-boot.js の updateMotionPanel が
     0.5秒に1回読むだけの受け渡し用。デバッグモード以外では更新されない */
  const motionDebugLook = {
    target:'none', lookYaw:0, waistYaw:0, headYaw:0, headPitch:0, eyeYaw:0, eyePitch:0,
  };

  function spawnLandingDust(pos, power, size = 1){
    if(power < 0.25) return;
    const mat = nextSparkMat(0xcfc4ae, 0.45);
    const bits = [];
    const n = 5 + Math.round(power*4);
    for(let i=0;i<n;i++){
      const m = takeMesh(dustPool, DUST_GEO, mat);
      m.position.set(pos.x, pos.y+0.12*size, pos.z);
      const sc = (0.8 + Math.random()*0.6) * size;
      m.scale.set(sc, sc, sc);
      const a = (i/n)*Math.PI*2 + Math.random()*0.5, sp = (1.6 + Math.random()*2.2*power) * size;
      bits.push({mesh:m, vx:Math.cos(a)*sp, vy:0.9, vz:Math.sin(a)*sp});
    }
    sparks.push({bits, glow:null, mat, pool:dustPool, t:0, life:0.42});
  }

  const _shownArrow = new THREE.Vector3();
  function updateProjectiles(stepDt){
    /* 命中の処理(dealDamageToEnemy)の先で、ボス撃破 → endCombatPresentation()
       が飛翔体を全部片づけて projectiles を新しい空配列へ差し替えることがある。
       魔法使い(魔弾)でボスを倒すと必ずそうなる(WORK 12 で宵待ちの村の
       村の残響を倒したときに発覚)。差し替わったら、この回の更新はそこで
       やめる ―― 古い添字で新しい配列を読んだり、片づけ済みの灯りを
       もう一度プールへ返したりしないため */
    const list = projectiles;
    for(let i=list.length-1;i>=0;i--){
      if(projectiles !== list) return;
      const p = list[i];
      if(!p) continue;
      const dt = p.hostile ? stepDt / playPaceNow : stepDt;   // 敵の弾は等倍(DEC-076)
      if(p.spin) p.mesh.rotation.y += p.spin*dt;
      if(p.boomerang){
        /* The warden's hand flies out, stalls, and comes back along its own
           path, threatening the same ground twice.

           Steering the direction vector round doesn't work here: the hand is
           thrown straight at the player, so the return heading is exactly
           opposite, and interpolating between a vector and its negation
           passes through zero - which normalises straight back to where it
           started. The heading is left alone and the SPEED is what reverses,
           which also gives the stall at the far end for free. */
        const B = p.boomerang;
        B.t = (B.t || 0) + dt;
        p.speed = B.base * Math.cos(Math.PI * B.t / B.dur);
        if(B.t >= B.dur){ scene.remove(p.mesh); projectiles.splice(i,1); continue; }
      }
      if(p.homing){
        // steer gradually toward the nearest live target in range
        let best=null, bestD=p.homingRange;
        enemies.forEach(en=>{
          if(en.dead || en.dormant) return;
          if(!isBossAccessible(en)) return;
          const d = p.mesh.position.distanceTo(en.group.position);
          if(d < bestD){ bestD = d; best = en; }
        });
        if(best){
          const want = new THREE.Vector3().subVectors(best.group.position, p.mesh.position);
          want.y = 0; want.normalize();
          p.dir.lerp(want, Math.min(1, p.homingTurn*dt)).normalize();
          p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        }
      }
      if(p.seek) steerMageCast(p, dt);   // 詠唱弾(25-mage-cast.js)
      p.mesh.position.addScaledVector(p.dir, p.speed*dt);
      if(p.light){ if(p.shownAt) p.shownAt(p.light.position); else p.light.position.copy(p.mesh.position); }   // borrowed from the pool, not a child of the mesh - see spawnProjectileSingle()
      p.life -= dt;
      /* 飛翔体の尾(EFFECT-REBUILD-001): 魔弾は漂う魔力の粒、矢は射線に残る細い筋、鷹の目は長く鋭い筋。
         敵の弾も同じ筋で「どこから飛んで来るか」を残す。画質で間引く(VFX_QUALITY.projectileTrailStep)。見た目だけ */
      if(combatVfx){
        p.vfxStep = (p.vfxStep || 0) + 1;
        if(p.vfxStep >= vfxQuality(qualityIdx).projectileTrailStep){
          p.vfxStep = 0;
          const pm = p.mesh.material;
          combatVfx.trail(p.shownAt ? p.shownAt(_shownArrow) : p.mesh.position, p.dir, p.vfxColor || (pm && pm.color ? pm.color.getHex() : 0xffb070), p.vfxTrail || 'streak');
        }
      }

      let hitWall = false;
      for(const w of walls){
        if(w.y0 !== undefined && !wallApplies(w, p.mesh.position.y - 0.8)) continue;   // 高さの帯の壁(積み重ねた階)
        if(w.low) continue;   // 低い手すりの上は弾が通る
        if(p.mesh.position.x>=w.minX && p.mesh.position.x<=w.maxX && p.mesh.position.z>=w.minZ && p.mesh.position.z<=w.maxZ){
          hitWall = true; break;
        }
      }
      if(hitWall && p.seek) burstMageCast(p);
      if(hitWall){ scene.remove(p.mesh); if(p.light) giveLight(p.light); projectiles.splice(i,1); continue; }

      if(p.hostile){
        const flatPlayerPos = new THREE.Vector3(state.pos.x, p.mesh.position.y, state.pos.z);
        const d = p.mesh.position.distanceTo(flatPlayerPos);
        if(d < 0.75 && Math.abs(p.mesh.position.y - state.pos.y) < 1.8 &&
           !state.invulnerable && state.paralyzeInvulnT<=0){
          scene.remove(p.mesh); if(p.light) giveLight(p.light); projectiles.splice(i,1);
          if(!tryConsumeOrbShield()){
            const dmg = applyIncomingDamageMul(state.debugMode ? 0 : p.dmg);
            state.hp = Math.max(0, state.hp - dmg);
            spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
            flashScreen();
            if(p.isElectric && !state.debugMode){
              state.paralyzed = true; state.paralyzeT = 1.0; state.paralyzeInvulnT = 1.7;
              spawnToast('⚡ 体が痺れて動けない!');
            }
            if(state.hp<=0) triggerPlayerDown();
          }
          continue;
        } else if(d < 0.75 && Math.abs(p.mesh.position.y - state.pos.y) < 1.8 && state.paralyzeInvulnT<=0){
          tryPerfectDodge(null, p.from);   // 弾に発射元の敵を保持していないため、受け流し対象は無し
        }
      } else if(p.isChargeOrb){
        /* The orb was tested with a raw 3D distance against en.group.position,
           which is the enemy's FEET. Every other projectile flattens the
           comparison and applies a separate vertical tolerance, and for good
           reason: the orb leaves the staff head at about 1.8m while the
           target's origin is on the floor, so the vertical gap alone ate the
           whole 1.6m blast radius and the shot could never register - however
           well aimed it was. Flattened here to match the rest. */
        let hitAny = false;
        enemies.forEach(en=>{
          if(en.dead || en.dormant) return;
          if(!isBossAccessible(en)) return;
          const flat = Math.hypot(en.group.position.x - p.mesh.position.x,
                                  en.group.position.z - p.mesh.position.z);
          if(flat <= p.hitRadius && Math.abs(p.mesh.position.y - en.group.position.y) < 2.2){
            dealDamageToEnemy(en, p.dmg, false);
            hitAny = true;
          }
        });
        if(projectiles !== list) return;   // 命中でボスが倒れ、飛翔体はもう片づけ済み
        if(hitAny){
          spawnUltimateVFX(p.mesh.position.clone(), {radius:p.hitRadius, vfxColor:p.mesh.material.color.getHex()});
          scene.remove(p.mesh); if(p.light) giveLight(p.light); projectiles.splice(i,1); continue;
        }
      } else {
        let hit = false;
        let impactTarget = null;
        for(const en of enemies){
          if(en.dead || en.dormant) continue;
          if(!isBossAccessible(en)) continue;
          if(p.pierce && p.pierceHitSet && p.pierceHitSet.has(en)) continue; // 貫通済みの相手には当たらない
          const d = p.mesh.position.distanceTo(new THREE.Vector3(en.group.position.x, p.mesh.position.y, en.group.position.z));
          // height check is relative to the target, not to world y=0.5:
          // the old absolute form made arrows harmless on every upper storey
          if(d < (p.hitR || 0.6) && Math.abs(p.mesh.position.y - en.group.position.y) < 1.8){
            // 鷹の目(#5): 発射時に未来位置へ狙いを寄せた相手に、その狙い筋
            // どおり命中した場合だけ体幹ボーナス。矢は誘導されていない
            // (dirは発射時に一度曲げただけ)ので、相手がその後どこかへ
            // 動いていれば普通に外れる - 命中できた事実そのものが「読みが
            // 当たった」証拠になる
            if(p.seek) burstMageCast(p);
            const predictHit = p.predictiveTarget===en && isTelegraphing(en);
            const crowd = p.castK ? castCrowdHit(p, en) : 1;   // 魔法使い: 敵が集まった所ほど強い(25-mage-cast.js)
            const eye = p.eyeTarget === en;
            if(eye){ p.eyeTarget = null; hitArcherEye(p, en); }   // 急所に刺さった
            dealDamageToEnemy(en, Math.round(p.dmg * crowd * (eye ? ARCHER_EYE.mul : 1)), false, {staggerMul: (p.staggerMul||1) * (predictHit?3.0:1) * (eye ? ARCHER_EYE.stagger : 1), ultGauge: p.ultGauge, isFinish: p.isFinish, castK: p.castK});
            impactTarget = en;
            if(predictHit){
              spawnToast('🎯 未来を射抜いた!', '#6adfc0');
              sfx('predictiveHit');   // 予測射撃の的中(MUSIC-AUDIO-REBUILD-001)
              emitArenaFeedback('PREDICTIVE HIT', 'STAGGER ×3.0');
            }
            if(p.pierce){
              p.pierceHitSet.add(en);
              p.pierceLeft--;
              if(p.pierceLeft <= 0) hit = true;  // 貫通回数を使い切ったらここで消える
            } else {
              hit = true;
            }
            if(hit) break;
          }
        }
        /* 基本魔法使いのImpact AoE(core/mage-impact-aoe.js)。中心
           (impactTarget)は上のループで既に通常ダメージを受けているので、
           ここでは中心以外だけを走査して二重ダメージを防ぐ。命中点
           (p.mesh.position、着弾した弾自体の位置)を中心に、水平距離が
           半径内の敵へ減衰ダメージを追加する。既存のp.isChargeOrb分岐
           (このファイル上部)と同じ「水平距離のみで判定」方式に揃えて
           あるが、あちらは弾そのものがAoE専用の別種のためコードは
           共有せず、判定方式だけ揃えている(コピー&ペーストによる
           重複を避けつつ、実装は最小限の追加に留めた) */
        if(impactTarget && p.impactAoeRadius){
          enemies.forEach(en=>{
            if(en===impactTarget || en.dead || en.dormant) return;
            if(!isBossAccessible(en)) return;
            const flat = Math.hypot(en.group.position.x - p.mesh.position.x, en.group.position.z - p.mesh.position.z);
            if(Math.abs(p.mesh.position.y - en.group.position.y) >= 1.8) return;
            const splashDmg = mageImpactAoeDamage(flat, p.dmg * (p.castCrowd || 1), p.impactAoeRadius);
            if(splashDmg > 0) dealDamageToEnemy(en, splashDmg, false, p.castK ? {staggerMul: p.castK, ultGauge: Math.round(3*p.castK), castK: p.castK} : undefined);
          });
        }
        if(!hit){
          for(const c of chests){
            if(!c.isMimic || c.revealed) continue;
            const d = p.mesh.position.distanceTo(new THREE.Vector3(c.pos.x, p.mesh.position.y, c.pos.z));
            if(d < 0.7){
              const en = revealMimic(c);
              if(en) dealDamageToEnemy(en, p.dmg, false, {staggerMul: p.staggerMul, ultGauge: p.ultGauge});
              hit = true;
              break;
            }
          }
        }
        if(projectiles !== list) return;   // 命中でボスが倒れ、飛翔体はもう片づけ済み
        if(hit){ scene.remove(p.mesh); if(p.light) giveLight(p.light); projectiles.splice(i,1); continue; }
      }

      if(p.life<=0){ scene.remove(p.mesh); if(p.light) giveLight(p.light); projectiles.splice(i,1); }
    }
  }

  /* =========================================================
     GAME FEEL - hit stop, camera shake and impact sparks.
     A blow currently registers as a 90ms colour flash and a floating number.
     These three give it weight without touching any combat maths.
  ========================================================= */
  let wasPlayable = true;    // false while an overlay owns the screen
  let hitStopT = 0;          // 停止の残り(秒)
  let hitStopCD = 0;         // refuses to re-trigger until this expires
  let shakeAmp = 0, shakeT = 0;
  const shakeOffset = new THREE.Vector3();

  /* 命中の瞬間に、ゲームの時間をほぼ止める(core/hit-weight.js)。

     続けて当て続けても止まりっぱなしにならないよう、一度止めたら STOP_REFRACTORY の間は
     次を受け付けない(一振りで何体に当てても 1 回)。体幹崩し・必殺技・処刑は「今、大きな
     一撃が入った」を伝える側なので、opts.force で直前の通常ヒットの不応期を越える。
     opts.max は、設定の「強め」を掛ける前の上限 */
  function hitStop(seconds, opts){
    const o = opts || {};
    if(hitStopCD > 0 && !o.force) return;   // still inside the last one
    hitStopT = Math.max(hitStopT, Math.min(o.max != null ? o.max : seconds, seconds) * state.hitStopScale);
    hitStopCD = STOP_REFRACTORY;
  }
  function addShake(amount){
    if(state.shakeScale === 0) return;
    shakeAmp = Math.min(0.55, shakeAmp + amount * state.shakeScale);
    shakeT = Math.max(shakeT, 0.32);
  }
  function updateShake(dt){
    if(shakeT <= 0){ shakeOffset.set(0,0,0); shakeAmp = 0; return; }
    shakeT -= dt;
    const decay = Math.max(0, shakeT / 0.32);
    const a = shakeAmp * decay * decay;
    const t = performance.now() * 0.001;
    // three different frequencies so it reads as a knock rather than a wobble
    shakeOffset.set(Math.sin(t*47.3)*a, Math.sin(t*61.7)*a*0.7, Math.sin(t*53.1)*a);
    shakeAmp *= 0.94;
  }

  /* =========================================================
     COMBAT MUSIC - the ambient per-world drone (procedural-bgm.js) used to
     play at the same hush whether the room was empty or a boss was three
     steps away. This drives a 0..1 "intensity" into it every frame: the
     nearer an active enemy is (and more so if it's a boss), the higher it
     climbs, which procedural-bgm.js turns into a faster event density, a
     brighter filter, and a driving low pulse layer that's otherwise
     silent. No-ops harmlessly for a world playing a registered BGM file
     instead of the procedural fallback (see setBgmIntensity() in
     audio.js) - there's just nothing for it to shape yet.
  ========================================================= */
  let combatIntensity = 0;
  // 近くの敵の目標値(0〜1)。通常の敵は 8、ボスは 14 の距離から上がる
  function combatMusicTarget(){
    let target = 0;
    enemies.forEach(en=>{
      if(en.dead || en.dormant || en.offFloor) return;   // 別の階の敵では戦闘の曲にしない
      const range = en.isBoss ? 14 : 8;
      const d = state.pos.distanceTo(en.group.position);
      if(d >= range) return;
      const w = (1 - d/range) * (en.isBoss ? 1.4 : 1.0);
      if(w > target) target = w;
    });
    return Math.min(1, target);
  }
  function updateCombatMusic(dt){
    const target = combatMusicTarget();
    // rises quickly (a fight shouldn't take a second to announce itself)
    // but falls slowly, so ducking behind a pillar mid-fight doesn't
    // instantly drop the music back to a hush
    const rate = target > combatIntensity ? 2.2 : 0.6;
    combatIntensity += (target - combatIntensity) * Math.min(1, rate*dt);
    setBgmIntensity(combatIntensity);
    updateMusicCue(dt, target);
  }
  /* 戦闘・ボスの曲への切り替え(MUSIC-AUDIO-REBUILD-001。判定は core/music-state.js)。
     ボス = 生きていて BOSS_RANGE 以内のボス。フェーズ 2 以降は変奏(同じ位置からクロスフェード)。
     遊べる間(updateCombatMusic)だけでなく、会話・演出の間(14-hud-boot.js の会話の分岐)も毎フレーム呼ぶ。
     ボスの撃破は直ちに会話の状態(onBossDefeated → 後日談 → 結果画面)へ入るので、遊べる間だけだと
     撃破の瞬間の「ボス」のまま止まり、ボス曲が鳴り続けた(MUSIC-AUDIO-REBUILD-001-B) */
  function updateMusicCue(dt, target = combatMusicTarget()){
    const cm = camera.matrixWorld.elements;   // 1 列目 = 画面の右
    setSfxEar(state.pos.x, state.pos.y, state.pos.z, cm[0], cm[2]);
    setBgmTalkDuck(!!state.dialogueActive);
    let boss = null, bossD = BOSS_RANGE, bossAlive = false;
    enemies.forEach(en=>{
      if(!en.isBoss || en.dead || en.offFloor) return;   // 時計塔 5 層で、真上の 6 層のボスの曲が鳴っていた(GXR-008-1)
      bossAlive = true;   // 眠っている・遠いボスも「まだ倒していない」(演出の間に静けさを数えない)
      if(en.dormant) return;
      const d = state.pos.distanceTo(en.group.position);
      if(d < bossD){ bossD = d; boss = en; }
    });
    const clashes = (guestPlayerHitAt !== musicHitAt ? 1 : 0) + (state.hp < musicHp ? 1 : 0);   // 当てた・受けた
    musicHitAt = guestPlayerHitAt; musicHp = state.hp;
    musicState = nextMusicState(musicState, {
      worldKey: currentWorldKey, dt, target, clashes, boss: boss ? {phase: boss.phase || 1, key: boss.key} : null, bossAlive,
      inEvent: !!state.dialogueActive || !!cutscene,   // 会話と演出(場面カメラを含む)
    });
    setMusicCue(musicState.cue, musicState.variant);
  }
  let musicState = initialMusicState(), musicHitAt = 0, musicHp = 0;

  /* A burst of shards at the point of contact, plus a one-frame light.
     Everything here is pooled. Building a BoxGeometry per shard meant every
     sword swing allocated GPU buffers mid-combat, which is precisely when a
     hitch is most noticeable - the geometry and the meshes are now created
     once at boot and recycled. */
  let sparks = [];
  const SPARK_GEO = new THREE.BoxGeometry(0.13,0.13,0.34);
  const DUST_GEO  = new THREE.SphereGeometry(0.2, 6, 5);
  const sparkPool = [];   // free meshes, keyed by which geometry they use
  const dustPool  = [];
  const lightPool = [];

  function takeMesh(pool, geo, mat){
    let m = pool.pop();
    if(!m){ m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = true; }
    else   { m.material = mat; }
    m.visible = true;
    scene.add(m);
    return m;
  }
  function giveMesh(pool, m){
    scene.remove(m);
    if(pool.length < 160) pool.push(m);
  }
  /* Point lights are pooled by object reuse, but the first version of this
     fix only stopped take/giveLight from calling scene.add()/scene.remove()
     per borrow - it still let the pool grow lazily, one new PointLight at a
     time, the first time concurrent demand exceeded whatever peak it had
     hit so far. WebGL forward lighting bakes the active light count into
     every material's shader (as a #define), so each time that count reaches
     a value it has never been at before, three.js has to compile a fresh
     shader for every distinct material the renderer touches next - a real
     GPU stall, confirmed empirically via direct WebGL linkProgram
     instrumentation. Lazily growing the pool just meant that stall kept
     recurring: every time a fight produced a slightly bigger burst of
     simultaneous arrows/sparks/orbs than any before it, the pool hit a new
     peak and the game re-paid the recompile cost - i.e. "happens often, not
     just once", exactly matching the reported symptom. The real fix is to
     pre-warm the whole pool to its cap at boot (prewarmLightPool, called
     from initThree once the scene exists), so the light count the renderer
     sees is fixed from frame one and never has a new peak to discover. */
  // Every one of these stays live in the scene for the rest of the game
  // (see prewarmLightPool below), so its per-fragment cost is paid on every
  // material, every frame, all game long - not just during the burst that
  // needs it. 12 was carried over from the old lazy cap without checking
  // that cost: pre-warming all 12 measured out to roughly double real-world
  // build/frame time in this environment's software renderer, for headroom
  // far past what combat actually uses (empirically ~4 concurrent VFX
  // lights in a sustained rapid-fire burst - see spawnProjectileSingle's
  // comment). Sized to that measured peak plus a small margin instead.
  const LIGHT_POOL_SIZE = 6;
  function prewarmLightPool(){
    for(let i=0;i<LIGHT_POOL_SIZE;i++){
      const l = new THREE.PointLight(0xffffff, 0, 1);
      scene.add(l);
      lightPool.push(l);
    }
  }
  function takeLight(color, intensity, dist){
    let l = lightPool.pop();
    if(!l){ l = new THREE.PointLight(color, intensity, dist); scene.add(l); }
    else { l.color.setHex(color); l.intensity = intensity; l.distance = dist; }
    return l;
  }
  // 非必須な演出専用: プールが空なら新規作成せずnullを返す(呼び出し側は
  // 光なしで見た目を続行する)。ヒットスパークのように、1フレームに多数の
  // 敵をまとめて殴るAOEで同時発生しうる演出はこちらを使う - takeLight()の
  // ように新規PointLightで穴埋めすると、その瞬間だけでもシーンのライト数が
  // プールの想定ピークを超え、全マテリアルのシェーダ再コンパイル
  // (prewarmLightPoolの導入理由そのもの)を再び引き起こしてしまうため
  function tryTakeLight(color, intensity, dist){
    const l = lightPool.pop();
    if(!l) return null;
    l.color.setHex(color); l.intensity = intensity; l.distance = dist;
    return l;
  }
  function giveLight(l){
    l.intensity = 0;
    if(lightPool.length < LIGHT_POOL_SIZE) lightPool.push(l);
    // プール超過分(takeLight()が新規作成した分)はここで実際にシーンから
    // 取り除く。捨てずに残すと intensity=0 でも点光源としてカウントされ続け、
    // 以後ずっとシェーダのライト数が高いままになってしまう(魔法職の範囲
    // スキルで多数の敵に同時ヒットした後、体感のカクツキが戻らなくなる
    // 症状の原因だった)
    else scene.remove(l);
  }

  // A small ring of materials, reused in rotation. Opacity animates per burst,
  // so they can't be shared outright, but a handful cycling is enough - by the
  // time one comes round again its burst has long finished.
  const sparkMats = [];
  let sparkMatIdx = 0;
  function nextSparkMat(color, opacity){
    if(sparkMats.length < 12){
      const m = new THREE.MeshBasicMaterial({color, transparent:true, opacity});
      sparkMats.push(m);
      return m;
    }
    const m = sparkMats[sparkMatIdx = (sparkMatIdx+1) % sparkMats.length];
    m.color.setHex(color); m.opacity = opacity;
    return m;
  }

  /* dir, when given, is the direction the blow travelled. Sparks used to fly
     out in an even ring regardless, which reads as the target detonating
     rather than as something striking it from a particular side - and it
     threw away the one piece of information the impact already had. */

  /* =========================================================
     SCORCH DECALS

     A meteor, a ground split or a bomb used to leave a flash and then a floor
     that looked untouched a second later. A mark that lingers is what makes
     the ground read as something the fight happens ON rather than as a
     backdrop the effects play in front of.

     Pooled and capped: marks accumulate over a long fight, and an unbounded
     pile of transparent quads lying on the floor is a real cost.
  ========================================================= */
  const DECAL_MAX = 12;
  let decals = [], decalCircle = null, decalHotRing = null, decalAshRing = null;

  /* Ragged geometry, not circles.

     The first attempt used CircleGeometry and RingGeometry, and a perfect
     circle outline on the floor does not read as a burn - it reads as a UI
     marker, which is exactly what it looked like. Real scorching has an
     uneven edge, so the radius of every rim vertex is perturbed and a few
     variants are cut so two marks side by side are not identical.

     Built once and shared; the variants are picked at spawn. */
  const DECAL_VARIANTS = 4;
  let decalGeoSets = null;

  function raggedRadii(segments, seed, amount){
    const r = [];
    let s = seed;
    const rnd = ()=>{ s = (s*1103515245 + 12345) & 0x7fffffff; return (s%1000)/1000; };
    // two overlapping lobes of noise: broad dents plus a fine crumbly edge
    const bias = [], fine = [];
    for(let i=0;i<segments;i++){ bias.push(rnd()); fine.push(rnd()); }
    for(let i=0;i<segments;i++){
      const p = i/segments*Math.PI*2;
      const broad = Math.sin(p*2 + bias[0]*6)*0.5 + Math.sin(p*3 + bias[1]*6)*0.3;
      r.push(1 + broad*amount + (fine[i]-0.5)*amount*0.9);
    }
    return r;
  }

  function raggedDisc(segments, seed, amount){
    const r = raggedRadii(segments, seed, amount);
    const pos = [];
    for(let i=0;i<segments;i++){
      const j = (i+1)%segments;
      const a0 = i/segments*Math.PI*2, a1 = j/segments*Math.PI*2;
      pos.push(0,0,0);
      pos.push(Math.cos(a0)*r[i], Math.sin(a0)*r[i], 0);
      pos.push(Math.cos(a1)*r[j], Math.sin(a1)*r[j], 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  function raggedRing(inner, segments, seed, amount){
    const r = raggedRadii(segments, seed, amount);
    const pos = [];
    for(let i=0;i<segments;i++){
      const j = (i+1)%segments;
      const a0 = i/segments*Math.PI*2, a1 = j/segments*Math.PI*2;
      const o0x = Math.cos(a0)*r[i], o0y = Math.sin(a0)*r[i];
      const o1x = Math.cos(a1)*r[j], o1y = Math.sin(a1)*r[j];
      const i0x = Math.cos(a0)*r[i]*inner, i0y = Math.sin(a0)*r[i]*inner;
      const i1x = Math.cos(a1)*r[j]*inner, i1y = Math.sin(a1)*r[j]*inner;
      pos.push(i0x,i0y,0, o0x,o0y,0, o1x,o1y,0);
      pos.push(i0x,i0y,0, o1x,o1y,0, i1x,i1y,0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  function decalGeos(v){
    if(!decalGeoSets){
      decalGeoSets = [];
      for(let i=0;i<DECAL_VARIANTS;i++){
        const seed = 17 + i*911;
        decalGeoSets.push([
          raggedDisc(30, seed, 0.16),        // the charred core
          raggedRing(0.46, 30, seed+3, 0.18), // embers, while it is hot
          raggedRing(0.82, 30, seed, 0.16)    // the ash edge
        ]);
      }
    }
    return decalGeoSets[v % DECAL_VARIANTS];
  }

  /* A burn is three things - a charred core, embers while it is still hot,
     and a pale ash edge once it is not. The ash is what carries the read on a
     dark floor, because it is LIGHTER than what it sits on; but it is an edge,
     not the subject, so it stays well under the core. */
  function spawnScorch(pos, radius, colorHex, life){
    const [gCore, gHot, gAsh] = decalGeos(Math.floor(Math.random()*DECAL_VARIANTS));
    life = life || 7;
    const col = colorHex === undefined ? 0xffb257 : colorHex;

    const core = new THREE.MeshBasicMaterial({color:0x16100b, transparent:true, opacity:0, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-3});
    const hot  = new THREE.MeshBasicMaterial({color:col, transparent:true, opacity:0, depthWrite:false,
      blending:THREE.AdditiveBlending,
      polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4});
    const ash  = new THREE.MeshBasicMaterial({color:0x8a8072, transparent:true, opacity:0, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-5, polygonOffsetUnits:-5});

    const g = new THREE.Group();
    [[gCore, core], [gHot, hot], [gAsh, ash]].forEach(([geo, mat])=>{
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI/2;
      m.userData.noOutline = true;
      g.add(m);
    });
    const fy = floorHeightAt(pos.x, pos.z, pos.y + 3);
    g.position.set(pos.x, Math.max(fy, pos.y) + 0.05, pos.z);
    g.rotation.y = Math.random()*Math.PI*2;
    tiltToGround(g, pos.x, pos.z);
    g.scale.setScalar(radius*0.4);
    g.renderOrder = 2;
    scene.add(g);
    decals.push({group:g, core, hot, ash, t:0, life, grow:radius});
    while(decals.length > DECAL_MAX) removeDecal(decals.shift());
  }

  function removeDecal(d){
    scene.remove(d.group);
    d.core.dispose(); d.hot.dispose(); d.ash.dispose();
  }

  function updateDecals(dt){
    for(let i=decals.length-1;i>=0;i--){
      const d = decals[i];
      d.t += dt;
      // it spreads in a fifth of a second, then stays put
      const g = Math.min(1, d.t/0.20);
      d.group.scale.setScalar(d.grow * (0.4 + 0.6*g));
      // a short absolute fade-in, not a fraction of the lifetime: tying it to
      // the lifetime meant a seven second mark took most of a second to
      // appear, by which point the explosion that made it was over
      const inK = Math.min(1, d.t/0.08);
      const outK = Math.max(0, 1 - Math.max(0, d.t - d.life*0.55) / (d.life*0.45));
      d.core.opacity = 0.72 * inK * outK;
      // the ash is an edge, not the subject: at 0.52 of a near-white it was
      // the brightest thing on screen and read as a drawn circle
      d.ash.opacity  = 0.22 * inK * outK;
      // embers cool over the first second and a bit, but a burn keeps a faint
      // glow - which is also what keeps the mark readable on a black floor
      // once the flash is gone, without resorting to a loud pale rim
      d.hot.opacity = 0.95 * inK * Math.max(0.055, 1 - d.t/1.3) * outK;
      if(d.t >= d.life){ removeDecal(d); decals.splice(i,1); }
    }
  }
  function clearDecals(){
    decals.forEach(removeDecal);
    decals = [];
  }

  /* =========================================================
     戦闘エフェクト(EFFECT-REBUILD-001、設計 .ai/design/EFFECT-REBUILD-001-design.md)

     命中・属性・被弾・撃破・予兆の着弾を、形・動き・時間変化で描き分ける(render/combat-vfx.js、
     値は core/vfx-profiles.js)。既存の spawnHitSpark(火花 + プールの光)はそのまま残し、その上に重ねる。
     ・起動時(initThree)に全部を作って scene に常駐させる ―― 世界を作った後の renderer.compile
       (05b-render-warmup.js)で材質が事前に作られ、初めてのヒットでシェーダを作らない
     ・点光源を使わない(LIGHT_POOL_SIZE・foeLightPad の数は変わらない)
     ・見た目だけ。判定・ダメージ・ヒットストップ・揺れ・AI には何も書かない
  ========================================================= */
  let combatVfx = null;
  /* スキルの属性(executeVariant / 必殺技 / 観測の灯で決め、少しの間だけ命中の表現に乗る)。
     通常攻撃の振り(swingOnce)で消す ―― スキルの後の通常攻撃が属性を引きずらない */
  let vfxSkillElement = null, vfxSkillElementT = 0;
  function vfxFloorAt(x, z, y){
    if(currentWorldKey === 'road2'){ const g = road2SurfaceAt(x, z); if(g != null && Math.abs(g - y) <= 2.5) return g; }
    const f = telegraphFloorY(x, z, y);
    return (f == null || !Number.isFinite(f) || Math.abs(f - y) > 2.5) ? y : f;
  }
  function initCombatVfx(){
    if(combatVfx){ if(combatVfx.root.parent !== scene) scene.add(combatVfx.root); return combatVfx; }
    combatVfx = createCombatVfx(scene, {floorAt: vfxFloorAt, tilt: tiltToGround});
    combatVfx.setQuality(typeof qualityIdx === 'number' ? qualityIdx : 1);
    ensureTrail();   // 刃の軌跡も起動時に作る(材質を事前準備に含める)
    return combatVfx;
  }
  function vfxCharKey(){ return state.classDef && rigKeyOf(state.classDef) === 'wanderer' ? 'wanderer' : null; }
  function setSkillVfxElement(skillKey, life){
    const el = skillElement(vfxCharKey() || (state.classDef && state.classDef.key), skillKey);
    vfxSkillElement = el === 'physical' ? null : el;
    vfxSkillElementT = vfxSkillElement ? (life || 0.9) : 0;
    return el;
  }
  function clearSkillVfxElement(){ vfxSkillElement = null; vfxSkillElementT = 0; }
  function updateCombatVfx(dt){
    if(!combatVfx) return;
    if(combatVfx.quality !== qualityIdx) combatVfx.setQuality(qualityIdx);
    combatVfx.setPixelRatio(renderer ? renderer.getPixelRatio() * (dotOn() ? 0.5 : 1) : 1);
    if(vfxSkillElementT > 0){ vfxSkillElementT -= dt; if(vfxSkillElementT <= 0) vfxSkillElement = null; }
    stepTelegraphClock(dt / playPaceNow);   // 予兆の明滅の位相(07 applyTelegraphLook)。敵の側なので等倍
    updateThreatCues(dt / playPaceNow);   // 敵の側の時計。画面の外の攻撃を音で知らせる(31-threat-cue.js)
    combatVfx.update(dt);
  }
  function clearCombatVfx(){
    if(combatVfx) combatVfx.clear();
    clearSkillVfxElement();
  }
  /* 敵への命中(dealDamageToEnemy から)。o: {weight, isFinish, isCrit, guard, isAlly, isBoss, executing, element} */
  function spawnImpactVfx(pos, dir, o){
    if(!combatVfx || !pos) return null;
    const cd = state.classDef || {};
    const element = o.element || (o.isAlly ? null : vfxSkillElement) || null;
    const p = resolveImpact({
      classKey: cd.key, job: state.job, charKey: vfxCharKey(), element,
      weight: o.weight, isFinish: o.isFinish, isCrit: o.isCrit, executing: o.executing,
      guard: o.guard, isAlly: o.isAlly, isBoss: o.isBoss, qualityIdx, material: o.material,
    });
    combatVfx.impact(pos, dir, p);
    // 炎の一撃は床に小さな焦げ跡を残す(既存の焦げ跡のプール。上限 DECAL_MAX)
    if(p.scorch && !o.isAlly) spawnScorch(new THREE.Vector3(pos.x, pos.y - 1.2, pos.z), 0.9 * p.size, p.layers[1], 3.5);
    return p;
  }
  /* 撃破の散り際。色はその敵の体の色(baseColor)、無ければ淡い灰 */
  function spawnDeathVfx(en, isBoss){
    if(!combatVfx || !en || !en.group) return;
    const bc = en.baseColor;
    const col = bc == null ? 0xd8c8b0 : (typeof bc === 'number' ? bc : (bc.isColor ? bc.getHex() : new THREE.Color(bc).getHex()));
    combatVfx.death(en.group.position, col, !!isBoss);
  }
  /* プレイヤーが受けた一撃(spawnDamagePopup の isIncoming から)。暖色の自分の攻撃と混ざらない赤と黒 */
  function spawnIncomingVfx(amount){
    if(!combatVfx || !player || !(amount > 0)) return;
    const w = Math.min(1.6, 0.6 + amount / Math.max(20, (state.maxHp || 100) * 0.15));
    combatVfx.incoming(state.pos, null, w);
  }
  /* 魔力の蓄積(swingOnce の遠隔の発射から)。魔法使いは集まって弾ける粒、魔導士は符の輪と渦。弓師は弦の小さな閃き */
  const _castDir = new THREE.Vector3();
  function spawnCastVfx(styleKey){
    if(!combatVfx || !state.classDef) return;
    const prof = classVfx(state.classDef.key, state.job, vfxCharKey());
    const origin = projectileOrigin();
    _castDir.set(Math.sin(state.facing), 0, Math.cos(state.facing));
    const power = styleKey === 'finish' ? 1.5 : (styleKey === 3 ? 1.2 : 1);
    if(state.classDef.key === 'mage') combatVfx.cast(motionNextOrb() || origin, _castDir, prof.trail.color, state.job === 'archmage' ? 'rune' : 'gather', power);
    else if(state.classDef.key === 'archer') combatVfx.cast(origin, null, prof.trail.color, 'gather', 0.6 * power);
  }
  /* 範囲スキルの属性の弾け。radius は判定の半径(輪はその内側だけ) */
  function spawnSkillAreaVfx(center, radius, element){
    if(!combatVfx) return;
    combatVfx.elementBurst(center, element || vfxSkillElement || 'physical', radius, element === 'physical' || !element && !vfxSkillElement ? 0.6 : 1);
  }

  function spawnHitSpark(pos, color, power, dir){
    power = power || 1;
    const col = color || 0xffe6a0;
    const mat = nextSparkMat(col, 1);
    const n = Math.min(12, 5 + Math.round(power*4));
    const bits = [];
    const base = dir ? Math.atan2(dir.x, dir.z) : null;
    for(let i=0;i<n;i++){
      const m = takeMesh(sparkPool, SPARK_GEO, mat);
      m.position.copy(pos);
      // a cone about the impact heading, with the odd stray for looseness
      const spread = (i % 5 === 4) ? Math.PI : 0.85;
      const a = base === null ? Math.random()*Math.PI*2
                              : base + (Math.random()-0.5)*2*spread;
      const up = 0.4 + Math.random()*1.5;
      const sp = 3.5 + Math.random()*4.5*power;
      m.rotation.set(Math.random()*3, a, 0);
      m.scale.set(1,1,1);
      bits.push({mesh:m, vx:Math.sin(a)*sp, vy:up*3, vz:Math.cos(a)*sp});
    }
    // tryTakeLight(): 範囲スキルで多数の敵に同時ヒットしてプールを使い切って
    // いても、演出を続けるためだけに新規ライトを増やさない(下のコメント参照)。
    // 光が付かないヒットスパークが稀に混ざるだけで、視覚的にはほぼ気づかれない
    const glow = tryTakeLight(col, 2.2*power, 5.5);
    if(glow) glow.position.copy(pos);
    sparks.push({bits, glow, mat, pool:sparkPool, t:0, life:0.34, peak:2.2*power});
  }
  function updateSparks(dt){
    for(let i=sparks.length-1;i>=0;i--){
      const s = sparks[i];
      s.t += dt;
      const k = s.t / s.life;
      s.bits.forEach(b=>{
        b.mesh.position.x += b.vx*dt;
        b.mesh.position.y += b.vy*dt;
        b.mesh.position.z += b.vz*dt;
        b.vy -= 26*dt;
      });
      s.mat.opacity = Math.max(0, 1-k);
      if(s.glow) s.glow.intensity = Math.max(0, (s.peak||2.2)*(1-k*1.6));
      if(k>=1){
        s.bits.forEach(b=> giveMesh(s.pool, b.mesh));
        if(s.glow) giveLight(s.glow);
        sparks.splice(i,1);
      }
    }
  }
  /* 刃の軌跡のリボンを畳む。updateBladeTrail は state.swinging が落ちてから
     dt*5.5 で薄めていくが、演出中は updateLocomotion 自体が呼ばれないので
     「消える途中の形」で固まる ―― 撃破からイベントへ移る境界では、
     フェードを待たずにここで畳む(endCombatPresentation から呼ぶ)。 */
  function clearBladeTrail(){
    releaseTrailSamples(0);
    trailFade = 0;
    hideTrailRibbons();
  }

  function clearSparks(){
    clearCombatVfx();   // 戦闘エフェクト(EFFECT-REBUILD-001)も同じ境界で畳む
    sparks.forEach(s=>{
      s.bits.forEach(b=> giveMesh(s.pool, b.mesh));
      if(s.glow) giveLight(s.glow);
    });
    sparks = [];
  }



  /* camSwing: 背面カメラが壁を避けて横へ回り込む角(描くときだけ。移動の向き camYaw は変えない。
     CAMERA-VISUAL-REBUILD-001、core/explore-camera.js chooseSwing) */
  function getCamOffset(){
    const yaw = state.camYaw + camSwing;
    return new THREE.Vector3(
      Math.sin(yaw) * state.camDist,
      state.camHeight,
      Math.cos(yaw) * state.camDist
    );
  }

  /* =========================================================
     戦闘 / 非戦闘カメラ(core/battle-camera.js)

     動かすのは距離と高さだけで、camYaw(カメラがどちらに居るか)には
     触れない ―― 移動はカメラ相対なので、向きを変えると操作の対応
     関係まで変わってしまう。

     ■ camAutoOn とは独立(仕様 17)
     camAutoOn は「向きを自動で回すか」の設定。自動回転を切っている
     人にも、戦闘 / 非戦闘の距離の違いは効く。注視点のずらし
     (combatCamFocusOffset)が camAutoOn に紐づいているのとは別扱い。

     ■ 状態 enum を作らない理由
     EXPLORE / COMBAT_TRANSITION / COMBAT / COMBAT_EXIT を enum で
     持つと、抜けの途中で敵に再遭遇したときの場合分けが要る。
     0..1 のスカラー1本なら、目標値が入れ替わるだけで繋がる。

     ■ state.camHeight の書き手はこの関数だけ
     ユーザーのカメラ高さ設定(CAMHEIGHT_STEPS、14-hud-boot.js)は
     camHeightUserOffset として預かり、ここで一度だけ足す。設定側が
     state.camHeight を直接書くと二重加算になるため、書き手を1つに
     寄せてある。
  ========================================================= */
  let combatCamBlend = 0;       // 0 = 探索、1 = 戦闘
  let combatDistBonus = 0;      // ターゲットとの距離による追加(0〜+1.2m)
  let camHeightUserOffset = 0;  // 14-hud-boot.js の applyCamHeightSetting() が入れる

  /* =========================================================
     探索 / 戦闘 / 特殊俯瞰の3モード(CHAPTER1-EXPERIENCE-REBUILD-001、core/explore-camera.js)
       camFollowW   0..1  旧来の見下ろし → 探索の追従カメラ(世界ごとの方針 worldCameraMode)
       camOverviewW 0..1  特殊俯瞰(OVERVIEW_ZONES の区画の中だけ)
     戦闘(combatCamBlend)はその上に重ねる。戦闘の距離・高さは battle-camera.js のまま。
     モードの重みは世界を作り直した瞬間に目標値へ合わせる(入場で画が飛んで見えないように)。
  ========================================================= */
  let camFollowW = 0, camOverviewW = 0, camLookY = 0.75, camCollideDist = 0;
  let camBehindOn = false;      // 14-hud-boot.js の設定「探索カメラ」(俯瞰 = 既定 / 背後。GXR-003-2)
  let camLowRig = VISTA_CAMERA, camIndoorW = 0;   // 低い画の置き場所(見せ場 / 背後)と、天井のある屋内の重み
  const camAhead = {x: 0, z: 0};
  let camModeWorld = null;      // 最後にモードの重みを合わせた世界(入場の検出)
  const _camRig = {dist: 0, height: 0, lookY: 0};
  /* CAMERA-VISUAL-REBUILD-001(core/explore-camera.js):
       camSwing / camSwingTarget  壁を避ける横の回り込み(rad。描くときだけ)
       camCramp                  狭い・背後が無い状態の判定(ヒステリシス)。続けば見下ろしへ
       camSeeAmount              洋館の屋内で、カメラとキャラの間の壁を透かす強さ(render/see-through.js) */
  let camSwing = 0, camSwingTarget = 0, camSeeAmount = 0, camSeeNear = 0;
  const camSwingAt = {x: 0, z: 0};
  const camCramp = {cramped: false, t: 0};
  const _camPick = {swing: 0, fraction: 1};
  /* 透かせる場所 = 洋館の部屋の中(壁・天井の材質に透過を付けてある所)。天井の高さを返す(外なら null) */
  function cameraIndoorCeiling(){
    if(currentWorldKey !== 'mansion') return null;
    return manorCeilingAt(MANSION_ROOMS, state.pos.x, state.pos.z);
  }
  /* 狭さの判定(毎フレーム)。追従の世界でだけ数える。透かせる場所では背後の壁は透かすので、左右の幅だけで決める */
  /* 背後の線(長さ D)の届く割合。accept で数える箱を選ぶ */
  function camRay(px, pz, yaw, D, y, accept){
    return cameraRayFraction(px, pz, px + Math.sin(yaw) * D, pz + Math.cos(yaw) * D, walls, undefined, y, accept);
  }
  function updateCameraCramp(dt){
    if(!cameraWantsFollow() || typeof walls === 'undefined'){ camCramp.cramped = false; camCramp.t = 0; return; }
    const px = state.pos.x, pz = state.pos.z, y = state.pos.y;
    const see = cameraIndoorCeiling() !== null;
    const clear = see ? 1 : chooseSwing(px, pz, state.camYaw, FOLLOW_CAMERA.dist, walls, y, camSwingTarget, _camPick).fraction;
    stepCrampState(camCramp, clear, lateralClearance(px, pz, state.camYaw, walls, y), dt);
  }
  function cameraWantsFollow(){
    if(!camBehindOn) return !!vistaZoneAt(currentWorldKey, state.pos.x, state.pos.y, state.pos.z);   // 既定は広い俯瞰。見せ場の区画だけ低い画
    return worldCameraMode(currentWorldKey) === 'follow';   // 訓練場・闘技場は一覧に無いので従来の見下ろし
  }
  function cameraWantsOverview(){
    const zn = overviewZoneAt(currentWorldKey, state.pos.x, state.pos.z);
    return !!zn && (camBehindOn || !!zn.mechanism);   // 俯瞰の設定では、仕掛けの区画だけ(ほかは広い俯瞰で形が読める)
  }
  function updateCameraMode(dt){
    /* ボスのロックオン中(LOCK_ON_RANGE 40m)は追従へ落とさない。戦闘の構え(combatStanceT)は近づくか攻撃した時しか
       延びないので、距離を取って様子を見る魔法使い・弓師ではボス戦の途中で低い追従へ落ちてしまう(Review R1)。
       探索の側を従来の見下ろしにしておけば、構えが切れても高い画のまま */
    if(camModeWorld !== currentWorldKey){ camCramp.cramped = false; camCramp.t = 0; camSwing = camSwingTarget = 0; }
    else updateCameraCramp(dt);
    const boss = findLockOnBoss(), wantF = !boss && cameraWantsFollow(), wantO = !boss && cameraWantsOverview();
    if(wantF) camLowRig = camBehindOn ? FOLLOW_CAMERA : VISTA_CAMERA;
    /* 狭い所(camCramp)では背面の追従をやめ、従来の見下ろしへ(依頼の「B. 俯瞰カメラ」)。特殊俯瞰の区画はそのまま俯瞰 */
    const wantFollowRig = wantF && (!camCramp.cramped || wantO), wantIn = cameraIndoorCeiling() !== null;
    if(camModeWorld !== currentWorldKey){
      camModeWorld = currentWorldKey;
      camFollowW = wantFollowRig ? 1 : 0; camOverviewW = wantO ? 1 : 0; camIndoorW = wantIn ? 1 : 0; camCollideDist = 0; camAhead.x = camAhead.z = 0;
      updateCameraFar();
      return;
    }
    camFollowW = stepWeight(camFollowW, wantFollowRig, dt);
    camOverviewW = stepWeight(camOverviewW, wantO, dt);
    camIndoorW = stepWeight(camIndoorW, wantIn, dt);
    stepLookAhead(camAhead, state.vel.x, state.vel.z, state.camYaw, boss || state.dialogueActive ? 0 : (1 - combatCamBlend) * (1 - camOverviewW), dt);
    updateCameraFar();
  }
  /* 追従の間だけ、遠くの描画を霧で見えなくなる距離で切る(core/explore-camera.js followFarPlane)。
     投影行列の作り直しは値が 2m 以上変わった時だけ(霧の濃さは森の奥で少しずつ変わる) */
  function updateCameraFar(){
    const dens = scene.fog && scene.fog.isFogExp2 ? scene.fog.density : 0;
    const far = followFarPlane(camFollowW * (1 - camOverviewW), dens);
    if(Math.abs(camera.far - far) > 2){ camera.far = far; camera.updateProjectionMatrix(); }
  }

  function applyCameraProfile(dt){
    const fw = easeWeight(camFollowW), ow = easeWeight(camOverviewW);
    const prof = cameraRigAt(fw, ow, combatCamBlend, combatDistBonus, camHeightUserOffset, _camRig,
      camLowRig, EXPLORE_CAMERA.dist + (INDOOR_CAMERA_DIST - EXPLORE_CAMERA.dist) * easeWeight(camIndoorW));
    /* 追従カメラだけ、壁・木・建物に埋まらないよう距離を詰める(見下ろし・俯瞰・戦闘は壁の上から見るので詰めない) */
    let dist = prof.dist, rise = 0;
    const cw = fw * (1 - ow) * (1 - combatCamBlend);
    if(cw > 0.01 && typeof walls !== 'undefined'){
      const px = state.pos.x, pz = state.pos.z;
      /* 1. 横へ回り込む(開けている側の角度)。2. 透かせる屋内では SEE_MIN_DIST より寄らない(間の壁は透かす)。
         3. 透かせない所は従来どおり詰めて上げる */
      /* 同じ世界の中のテレポート(階段・場面の移動)では回り込みを持ち越さない(Review R1 Minor-2) */
      if(Math.abs(px - camSwingAt.x) + Math.abs(pz - camSwingAt.z) > 3){ camSwing = camSwingTarget = 0; }
      camSwingAt.x = px; camSwingAt.z = pz;
      const y = state.pos.y, D = prof.dist;
      const see = cameraIndoorCeiling() !== null;
      // 透かせる屋内では、透かせない箱(家具・柱)だけで回り込みを選ぶ(透かせる壁はどの角度でも当たるので比べない)
      chooseSwing(px, pz, state.camYaw, D, walls, y, camSwingTarget, _camPick, see ? isSolidWall : undefined);
      camSwingTarget = _camPick.swing;
      /* 距離は目標の角度と今の角度(回っている途中)の両方で測り、短い方を使う(Review R1 Minor-1) */
      const yawGoal = state.camYaw + camSwingTarget, yawNow = state.camYaw + camSwing;
      let allowed, solidCap = D;
      if(see){
        /* 透かせるのは洋館の壁と扉(see)だけ。書棚・柱・家具の前では従来どおり寄って上げる(Review R1 Major-1) */
        const fSee = Math.min(camRay(px, pz, yawGoal, D, y, isSeeWall), camRay(px, pz, yawNow, D, y, isSeeWall));
        const fSolid = Math.min(camRay(px, pz, yawGoal, D, y, isSolidWall), camRay(px, pz, yawNow, D, y, isSolidWall));
        solidCap = collidedDistance(D, fSolid);
        allowed = Math.min(seeThroughDistance(D, fSee), solidCap);
      } else {
        allowed = collidedDistance(D, Math.min(_camPick.fraction, camRay(px, pz, yawNow, D, y)));
      }
      camCollideDist = dt > 0 ? stepCollideDistance(camCollideDist, allowed, dt) : allowed;
      let d = Math.min(D, camCollideDist);
      // 壁の箱の中にカメラを置かない(透かせる屋内で壁の向こうへ下がる時。抜けるか手前へ戻す。透かせない箱の向こうへは抜けない)
      if(see) d = clearOfWalls(px, pz, yawNow, d, walls, y, undefined, solidCap);
      dist = D + (d - D) * cw;
      /* 透かせない箱で詰めた時は従来どおり上げる(頭越しに見る)。透かせる壁だけなら少しだけ */
      rise = collideRise(d, D, see && solidCap >= D - 1e-6 ? SEE_RISE : undefined) * cw;
    } else { camCollideDist = prof.dist; camSwingTarget = 0; }
    camSwing = dt > 0 ? stepSwing(camSwing, camSwingTarget * cw, dt) : camSwingTarget * cw;
    state.camDist = dist;
    state.camHeight = prof.height + rise;
    camLookY = prof.lookY;
  }
  /* 追従カメラが段差の床(積み重ねた床 groundSlabs)に潜らない。見下ろし・戦闘は高いので触らない */
  function liftCameraAboveGround(p){
    if(camFollowW < 0.01) return p;
    let g = null;
    if(groundSlabs.length) g = groundYAt(p.x, p.z, state.pos.y + 1);
    if(g !== null) p.y = liftAboveGround(p.y, g);
    /* 洋館の屋内: 背面カメラは天井より下に留める(天井は下からしか見えない片面の板。CAMERA-VISUAL-REBUILD-001)。
       見下ろし・戦闘・俯瞰へ移る間は留める量を同じ重みで緩める(天井の面を横切る瞬間は板が真横で見えない) */
    const ceil = cameraIndoorCeiling();
    if(ceil !== null){
      const cw = easeWeight(camFollowW) * (1 - easeWeight(camOverviewW)) * (1 - combatCamBlend);
      const y = clampBelowCeiling(p.y, ceil);
      p.y += (y - p.y) * cw;
    }
    return p;
  }
  /* 透過の uniform を書く(updateCamera の後。14-hud-boot.js の操作中・演出中の両方の分岐で呼ぶ)。洋館の屋内でだけ強さを上げる。
     円錐はカメラ → キャラの胸の高さ(camLookY)。キャラの向こうの壁は透かさない */
  function updateSeeThrough(dt){
    const ceil = cameraIndoorCeiling();
    const want = ceil !== null && !(state.dialogueBoss && !state.dialogueBoss.dead);
    camSeeAmount = dt > 0 ? stepSeeAmount(camSeeAmount, want, dt) : (want ? 1 : 0);
    const fy = state.pos.y + Math.max(1.0, Math.min(1.5, camLookY));   // 見る点は人物より上のことがある(探索の俯瞰)
    /* 壁の手前を全部抜くのは、カメラが天井より下(壁の高さの中)にいる時だけ。見下ろし・戦闘のカメラは壁の上から
       見ているので、間の壁は円錐の分だけ透かす(画面の下の壁の列を消さない) */
    const near = camSeeAmount > 0 && ceil !== null && camera.position.y < ceil && typeof walls !== 'undefined'
      ? seeNearDistance(state.pos.x, fy, state.pos.z, camera.position.x, camera.position.y, camera.position.z, walls, state.pos.y) : 0;
    /* 手前を抜く距離も短く追従させる(カメラが壁の面を越える瞬間に、まとめて現れたり消えたりしない。Review R1 Minor-3) */
    /* 天井より上(見下ろし・戦闘)や屋外では追従させずに 0(壁の上から見る画に断面を残さない) */
    const below = ceil !== null && camera.position.y < ceil;
    camSeeNear = !below ? 0 : (dt > 0 ? camSeeNear + (near - camSeeNear) * (1 - Math.exp(-dt / 0.15)) : near);
    if(near === 0 && camSeeNear < 0.05) camSeeNear = 0;
    setPlayerRimCut(camSeeAmount > 0.5 && cameraRayFraction(state.pos.x, state.pos.z, camera.position.x, camera.position.z, walls, 0, state.pos.y, isSeeWall) < 1);
    setSeeThrough(manorSeeUniforms, camera.position.x, camera.position.y, camera.position.z,
      state.pos.x, fy, state.pos.z, camSeeAmount, camSeeNear);
    /* 森の葉も、カメラとキャラの間に入った所だけ透かす(GXR-005-1。以前は木に隠れると黄色の影だけになった) */
    setSeeThrough(forestSeeUniforms, camera.position.x, camera.position.y, camera.position.z,
      state.pos.x, fy, state.pos.z, currentWorldKey === 'mansion' && ceil === null ? 1 : 0, 0);
  }

  /* 追加距離の相手。ボスは除く ―― ボスには専用のロックオンカメラが
     あり(findLockOnBoss)、そこへ別の距離調整を混ぜない(仕様 19)。
     「一番近い1体」しか見ないのが要点で、全敵の重心も外接箱も取らない
     (仕様 15) ―― 敵が増えるたびに引く設計にしないため。 */
  function combatCameraTarget(){
    let best = null, bestD = Infinity;
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || en.dead || en.dormant || en.isBoss || !en.group || !en.group.position) continue;
      if(!en.triggered) continue;
      const d = state.pos.distanceTo(en.group.position);
      if(d < bestD){ best = en; bestD = d; }
    }
    return best ? {enemy: best, dist: bestD} : null;
  }

  /* 戦闘の画にするか。構えている間に加えて、離れた敵が攻撃を始めた時から(構えは近づくか攻撃するまで付かないので、
     それだけだと最初の予兆を探索の画で受けることになる) */
  let camThreatT = 0;
  function cameraInFight(){ return (state.combatStanceT || 0) > 0 || camThreatT > 0; }
  function stepCameraThreat(dt){
    camThreatT = Math.max(0, camThreatT - dt);
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || !en.triggered || en.dormant || !en.group || !isAttacking(en)) continue;
      const p = en.group.position;
      if(Math.abs(p.y - state.pos.y) < 4 && Math.hypot(p.x - state.pos.x, p.z - state.pos.z) < THREAT_RANGE){ camThreatT = 1.2; return; }
    }
  }
  function updateBattleCamera(dt){
    stepCameraThreat(dt);
    const inCombat = cameraInFight();
    combatCamBlend = stepCombatCamBlend(combatCamBlend, inCombat, dt);

    let wantBonus = 0;
    if(inCombat){
      const t = combatCameraTarget();
      if(t){
        // 階層別の上限(仕様 19)。Chapter 1 では全階層が同じ値なので、
        // 実際の見え方は通常敵と変わらない ―― 差し替えられる形だけ残す
        const tier = cameraTierParams(enemyTier(t.enemy));
        wantBonus = targetDistanceBonus(t.dist, tier.distBonusMax);
      }
    }
    combatDistBonus = stepDistanceBonus(combatDistBonus, wantBonus, dt);
    updateCameraMode(dt);
    applyCameraProfile(dt);
    applyBattleFraming(dt);
  }

  /* 戦闘の構図(GXR-003-3 / 003-4、core/battle-framing.js)。自分と危ない相手の頭と足元を、HUD を除いた枠に収める。
     距離(zoom)はここで、上下の向き(framePitch)は framePose で決める。効かせる強さ frameW は戦闘の重みと同じ */
  let frameW = 0, bossRigW = 0, framePitch = null, frameSlide = 0, frameTurn = 0, frameTopPx = 30, frameTopT = 0, frameN = 0;
  const camZoom = {zoom:1, hold:0}, _frame = {top:0, bottom:0, x:0}, _bossRig = {dist:0, height:0};
  const _foes = Array.from({length:FRAME_MAX}, ()=>({x:0, z:0, y:0, h:0, d:0, hot:false})), _hot = [], _framePts = Array.from({length:FRAME_MAX+1}, ()=>({f:0, l:0, v0:0, v1:0}));
  /* 相手の背の高さ(m)。ボスは体の部品の箱から一度だけ測る(光・影・板は数えない) */
  const _tallBox = new THREE.Box3(), _tallOne = new THREE.Box3();
  function foeTall(en){
    if(en.sizeH) return en.sizeH * en.group.scale.y;
    if(en.camTall) return en.camTall;
    _tallBox.makeEmpty();
    en.group.updateMatrixWorld(true);
    en.group.traverse(o=>{
      if(!o.isMesh || !o.visible || (o.material && o.material.transparent)) return;
      _tallOne.setFromObject(o); _tallBox.union(_tallOne);
    });
    return en.camTall = _tallBox.isEmpty() ? 2.6 : Math.max(1, Math.min(7.5, _tallBox.max.y - en.group.position.y));
  }
  function addFrameFoe(en, d, hot){
    // 近い順に FRAME_MAX 体まで
    let i = frameN < FRAME_MAX ? frameN++ : FRAME_MAX - 1;
    if(i === FRAME_MAX - 1 && frameN === FRAME_MAX && _foes[i].d && _foes[i].d <= d) return;
    while(i > 0 && _foes[i-1].d > d){ const t = _foes[i]; _foes[i] = _foes[i-1]; _foes[i-1] = t; i--; }
    const o = _foes[i], p = en.group.position;
    o.x = p.x - state.pos.x; o.z = p.z - state.pos.z; o.y = p.y - state.pos.y; o.h = foeTall(en); o.d = d; o.hot = hot;
  }
  /* 収める相手を選ぶ: ボス(追尾中)、攻撃の最中の敵、無ければ近くの気づいている敵 */
  const _veilFoe = {position: new THREE.Vector3()}, _veilEn = {group: _veilFoe, camTall: 0};
  function collectFrameFoes(boss){
    frameN = 0;
    for(let i=0;i<FRAME_MAX;i++) _foes[i].d = 0;
    if(boss){
      addFrameFoe(boss, 0.01, false);   // ボスの向きは追尾が決める
      // 館の主の影が 3 つの間: 主と影の全部を同じ重さで収める(画の動きで本物が分からないように)
      const V = boss.lordVeil;
      if(V && V.up && boss.lordAnchor){
        const p = boss.group.position, add = (at, n)=>{ _veilFoe.position.set(at.x, p.y, at.z); addFrameFoe(_veilEn, 0.02 + n * 0.01, false); };
        _veilEn.camTall = foeTall(boss);
        add(boss.lordAnchor, 0);
        V.fakes.forEach((f, i)=> add(lordFakeAt(V, p, f.turn), i + 1));
      }
      if(boss.echoMove && boss.echoMove.look) echoClones(boss).forEach((c, i)=>{ if(c.echoHeld) addFrameFoe(c, 0.02 + i * 0.01, false); });   // 村の残響の分身も同じ重さで
      return;
    }
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || en.dead || en.dormant || !en.triggered || !en.group || !en.group.visible) continue;
      const p = en.group.position, d = Math.hypot(p.x - state.pos.x, p.z - state.pos.z);
      if(d < 0.01 || Math.abs(p.y - state.pos.y) > 4) continue;
      // 道の最後の大角(ボスの追尾は使わない)は、離れていても収める
      const hot = isAttacking(en) || en.road2Kind === 'bigHorn';
      if(d < NEAR_RANGE || (d < THREAT_RANGE && hot)) addFrameFoe(en, hot ? d * 0.5 : d, hot);   // 攻撃の最中を先に
    }
  }
  /* 上の HUD の高さ(px)。ボスの体力の線が出ている時は、その下端まで */
  function measureFrameTop(boss, dt){
    if((frameTopT -= dt) > 0) return;
    frameTopT = 1;
    const wrap = boss && document.getElementById('boss-bar-wrap');
    frameTopPx = wrap ? wrap.getBoundingClientRect().bottom : lastPortrait ? 84 : 30;
  }
  function applyBattleFraming(dt){
    const boss = findLockOnBoss(), inFight = !!boss || cameraInFight();
    frameW = stepCombatCamBlend(frameW, inFight, dt, 5, 4);
    bossRigW = stepWeight(bossRigW, !!boss, dt, 1.0, 1.0);
    if(frameW < 0.002){ frameW = 0; camZoom.zoom = 1; camZoom.hold = 0; framePitch = null; frameSlide = 0; frameN = 0; if(bossRigW <= 0) return; }
    measureFrameTop(boss, dt);
    collectFrameFoes(boss);
    if(boss) bossRig(foeTall(boss), _bossRig);
    if(bossRigW > 0 && _bossRig.dist > 0){
      // 戦闘の画(距離 6・高さ 8)から、ボスの大きさに合わせた画へ。利用者の高さの設定はそのまま足す
      const k = easeWeight(bossRigW);
      state.camDist += (_bossRig.dist - COMBAT_CAMERA.dist) * k;
      state.camHeight += (_bossRig.height - COMBAT_CAMERA.height) * k;
    }
    const v = gameView(), tanHalf = Math.tan(camera.fov * Math.PI / 360);
    safeFrame(v.h, frameTopPx, _frame);
    _frameRig.dist = state.camDist; _frameRig.height = state.camHeight; _frameRig.lookY = camLookY;
    const want = inFight ? neededZoom(_foes, frameN, state.camYaw + camSwing, _frameRig, tanHalf, camera.aspect, _frame, boss ? ((boss.lordVeil && boss.lordVeil.up) || (boss.echoMove && boss.echoMove.look) ? LORD_VEIL.camMax : BOSS_ZOOM_MAX) : FIELD_ZOOM_MAX) : 1;
    stepZoom(camZoom, want, dt);
    const z = 1 + (camZoom.zoom - 1) * frameW;
    state.camDist *= z; state.camHeight *= z;
  }
  const _frameRig = {dist:0, height:0, lookY:0};
  /* 遊んでいる間の画(ボス戦・通常戦)の、見る高さと横のずれを決め直す。左右の向きは変えない */
  function framePose(pose, dt, turnOk){
    if(frameW <= 0){ frameTurn = 0; return; }
    const dx = pose.lookX - pose.x, dz = pose.lookZ - pose.z, len = Math.hypot(dx, dz);
    if(len < 0.5) return;
    const fx = dx / len, fz = dz / len, P = state.pos;
    const put = (o, x, y, z, h)=>{ const rx = x - pose.x, rz = z - pose.z; o.f = rx*fx + rz*fz; o.l = rz*fx - rx*fz; o.v0 = y - pose.y; o.v1 = o.v0 + h; };
    put(_framePts[0], P.x, P.y, P.z, HERO_H);
    for(let i=0;i<frameN;i++){ const e = _foes[i]; put(_framePts[i+1], P.x + e.x, P.y + e.y, P.z + e.z, e.h); }
    const base = Math.atan2(pose.lookY - pose.y, len);
    const tanHalf = Math.tan(camera.fov * Math.PI / 360);
    const want = choosePitch(_framePts, tanHalf, _frame, base, frameN + 1);
    framePitch = framePitch === null ? base : stepPitch(framePitch, want, dt);
    pose.lookY = pose.y + len * Math.tan(base + (framePitch - base) * frameW);
    frameSlide = stepSlide(frameSlide, chooseSlide(_framePts, tanHalf, camera.aspect, _frame, want, frameN + 1), dt);
    /* それでも入らない攻撃は、向きを回して入れる(毎秒 60 度まで)。手で回した直後と、自動カメラを切っている人には回さない */
    frameTurn = 0;
    if(turnOk && camAutoOn && camAutoResumeT <= 0){
      for(let i=0;i<frameN;i++) _hot[i] = _foes[i].hot;
      frameTurn = sideToTurn(_framePts, tanHalf, camera.aspect, _frame, want, frameSlide, _hot, frameN + 1);
      state.camYaw -= frameTurn * TURN_MAX_FIELD * dt;
    }
    const s = frameSlide * frameW;
    pose.x -= fz * s; pose.z += fx * s; pose.lookX -= fz * s; pose.lookZ += fx * s;
  }

  const COMBAT_CAMERA_RANGE = 8;
  /* 注視点をプレイヤーからどれだけずらしてよいか。1.25 → 1.60 は
     「近くの1体と戦っているときだけ、もう少し相手側を見る」ための
     余地。上限であることに意味があるので、上げても上限は残す ――
     複数敵を収めるために引くのは相変わらずしない(仕様 15) */
  const COMBAT_CAMERA_MAX_OFFSET = 1.60;
  const COMBAT_CAMERA_DEADZONE = 0.42;
  const COMBAT_CAMERA_PLAYER_WEIGHT = 2.8;
  /* 非戦闘で俯角を寝かせたぶん、頭が画面下へ寄る。注視点を少し上げて
     相殺する(0.60 → 0.75) */
  const COMBAT_CAMERA_Y_OFFSET = 0.75;
  const COMBAT_CAMERA_ACTIVE_BONUS = 1.8;
  const COMBAT_CAMERA_ENGAGED_BONUS = 1.08;
  const COMBAT_CAMERA_ATTACK_LINE_PULL = 0.28;
  const combatCamFocusOffset = new THREE.Vector3();
  const _combatFocusCentroid = new THREE.Vector3();
  const _combatThreatFocus = new THREE.Vector3();
  const _combatToPlayer = new THREE.Vector3();

  function getCombatCameraFocusOffset(){
    let found = false, totalWeight = COMBAT_CAMERA_PLAYER_WEIGHT;
    _combatFocusCentroid.copy(state.pos).multiplyScalar(totalWeight);
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || en.dead || en.dormant || en.knockedDown || en.isBoss || !en.group || !en.group.position) continue;
      const ep = en.group.position;
      const d = state.pos.distanceTo(ep);
      if(d >= COMBAT_CAMERA_RANGE) continue;
      found = true;
      const proximity = 1 - d/COMBAT_CAMERA_RANGE;
      const punish = punishWindowState(en);
      const activeThreat = punish.midWindup || en.chargeState==='dash' || en.jumpState==='air' || en.ghostState==='lunge';
      let weight = 0.35 + proximity*proximity*2.25;
      if(activeThreat) weight *= COMBAT_CAMERA_ACTIVE_BONUS;
      else if(en.triggered) weight *= COMBAT_CAMERA_ENGAGED_BONUS;
      _combatThreatFocus.copy(ep);
      if(activeThreat){
        _combatToPlayer.subVectors(state.pos, ep);
        _combatToPlayer.y = 0;
        if(_combatToPlayer.lengthSq() > 0.0001){
          _combatToPlayer.normalize();
          _combatThreatFocus.addScaledVector(_combatToPlayer, Math.min(COMBAT_CAMERA_ATTACK_LINE_PULL, d*0.1));
        }
      }
      _combatThreatFocus.y = state.pos.y;
      _combatFocusCentroid.addScaledVector(_combatThreatFocus, weight);
      totalWeight += weight;
    }
    if(!found) return null;
    _combatThreatFocus.copy(_combatFocusCentroid).multiplyScalar(1/totalWeight).sub(state.pos);
    _combatThreatFocus.y = 0;
    const len = _combatThreatFocus.length();
    if(len <= COMBAT_CAMERA_DEADZONE) return _combatThreatFocus.set(0,0,0);
    _combatThreatFocus.setLength(Math.min(COMBAT_CAMERA_MAX_OFFSET, len - COMBAT_CAMERA_DEADZONE));
    return _combatThreatFocus;
  }

  /* =========================================================
     BOSS LOCK-ON CAMERA
     Trigger済みの生存ボスが射程内にいる間、camYawをボスの正反対側
     (プレイヤーを挟んでボスが画面奥に見える向き)へ自動で寄せ続け、
     注視点もプレイヤーとボスの中間へ寄せる。「もっと強いロックオン」
     を狙っているため、ロック中は手動回転(updateInput側)を完全に
     無視する ―― 綱引きにせず、カメラを丸ごとシステム任せにする。
  ========================================================= */
  const LOCK_ON_RANGE = 40;

  function findLockOnBoss(){
    let best = null, bestD = LOCK_ON_RANGE;
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en.isBoss || !en.triggered || en.dead) continue;
      const d = state.pos.distanceTo(en.group.position);
      if(d < bestD){ best = en; bestD = d; }
    }
    return best;
  }

  // 角度の最短経路で補間する(単純なlerpだと-πとπの境界で逆回りする)
  function lerpAngle(a, b, t){
    let diff = ((b - a + Math.PI) % (Math.PI*2) + Math.PI*2) % (Math.PI*2) - Math.PI;
    return a + diff * t;
  }

  function combatCameraLerpAlpha(decay, dt){
    return Math.max(0, Math.min(1, 1-Math.pow(decay, Math.max(0, dt))));
  }

  /* どの画を見せるかは core/camera-director.js の優先順で決まる(GXR-003-1)。状況を足す時は、候補をここへ 1 つ足し、
     CAMERA_ORDER に並べる。各候補は、出番なら pose を埋めて true を返す */
  const camPose = makePose();
  const cameraSources = {
    // ボスとの会話の寄り
    bossTalk(pose, dt){
      if(!(state.dialogueActive && state.dialogueBoss && !state.dialogueBoss.dead)) return false;
      bossTalkPose(pose, state.dialogueBoss.group.position, state.camYaw, dt);
      return true;
    },
    // 幽霊船(GHOSTSHIP-REBUILD-003): 空間を見せたい場面だけ、短く見せる。他のダンジョンは通らない
    shipShot(pose, dt){ return currentWorldKey === 'ghostship' && ghostShipCameraShot(pose, dt); },
    // 共通の場面カメラ。勝利の顔の寄り(22-warrior-face.js)だけは幽霊船でも使う
    sceneShot(pose, dt){
      return (currentWorldKey !== 'ghostship' || !!(sceneShot && sceneShot.face)) && sceneCameraShot(pose, dt);
    },
    lockOn(pose, dt){
      const lockBoss = findLockOnBoss();
      if(!lockBoss) return false;
      // 影が 3 つの間は、主(影を指している)を画の中心に置く。影を追うと、画の向きで本物が分かってしまう
      const veil = lockBoss.lordVeil && lockBoss.lordAnchor;
      const bp = veil ? {x:lockBoss.lordAnchor.x, y:lockBoss.group.position.y, z:lockBoss.lordAnchor.z}
        : lockBoss.echoMove && lockBoss.echoMove.look && lockBoss.echoMove.step === 'tell' ? {x:lockBoss.echoMove.look.x, y:baseYOf(lockBoss), z:lockBoss.echoMove.look.z} : lockBoss.group.position, P = state.pos;
      const dirX = P.x - bp.x, dirZ = P.z - bp.z;
      // プレイヤーとボスがほぼ重なる一瞬(ゼロベクトル)だけ向き変更を
      // 飛ばす。それ以外は毎フレーム、ボスの反対側へcamYawを寄せる
      if(Math.abs(dirX)>0.001 || Math.abs(dirZ)>0.001){
        const desiredYaw = Math.atan2(dirX, dirZ);
        state.camYaw = turnCamToward(state.camYaw, desiredYaw, 1-Math.pow(0.0006,dt), TURN_MAX_BOSS, dt, TURN_DEAD_BOSS);
      }
      // 注視点もプレイヤー側だけでなくボス側へ寄せ、画面内に両方収まる
      // 時間を長くする(「注視点も操作」の要望に対応)
      playPose(pose, playCameraSpot(), P.x + (bp.x - P.x) * LOCK_ON_LOOK, P.y + (bp.y - P.y) * LOCK_ON_LOOK,
        P.z + (bp.z - P.z) * LOCK_ON_LOOK, camLookY, dt);
      framePose(pose, dt);
      return true;
    },
    // 探索・通常戦闘。いつでも出番がある(最後の候補)
    field(pose, dt){
      if(!camAutoOn || camAutoResumeT > 0){
        combatCamFocusOffset.lerp(_combatThreatFocus.set(0,0,0), combatCameraLerpAlpha(0.00002, dt));
      } else {
        const desiredCombatFocus = getCombatCameraFocusOffset();
        if(desiredCombatFocus) combatCamFocusOffset.lerp(desiredCombatFocus, combatCameraLerpAlpha(0.0025, dt));
        else combatCamFocusOffset.lerp(_combatThreatFocus.set(0,0,0), combatCameraLerpAlpha(0.0009, dt));
      }
      const P = state.pos, F = combatCamFocusOffset;
      playPose(pose, playCameraSpot(), P.x + F.x + camAhead.x, P.y + F.y, P.z + F.z + camAhead.z, camLookY, dt);   // 見下ろし・戦闘は COMBAT_CAMERA_Y_OFFSET と同じ 0.75、追従は胸の高さ
      framePose(pose, dt, true);
      return true;
    },
  };
  /* 遊んでいる間のカメラの置き場所(ボス戦・探索・戦闘で共通)。時計塔の中では外壁の内側に留める
     (CLOCKTOWER-MAP-001。他の世界では何もしない)。段差の床にも潜らない */
  function playCameraSpot(){
    const p = new THREE.Vector3().copy(state.pos).add(getCamOffset());
    p.x += camAhead.x; p.z += camAhead.z;
    return liftCameraAboveGround(clampTowerCamera(p));
  }

  /* 決めの演出(GXR-003-5、core/finish-camera.js): 遊んでいる間の画に、寄りと回り込みを足す。
     床の印(_foeMarks、07-ai-combat.js)が自分の近くに出ている間は控える */
  let camFinishQuiet = false;   // 設定「大技の演出」(標準 / 控えめ)
  const camFinish = makeFinish();
  function playFinish(kind, en){
    const p = en && en.group ? en.group.position : state.pos;
    startFinish(camFinish, kind, p, Math.sin(state.camYaw - state.facing) < 0 ? -1 : 1);
  }
  function finishInDanger(){
    for(let i=0;i<_foeMarks.length;i++){ const m = _foeMarks[i]; if(m.k < 1 && Math.hypot(m.x - state.pos.x, m.z - state.pos.z) < m.reach + 2) return true; }
    return false;
  }
  function updateCamera(dt){
    // 距離と高さを先に決める。会話・ボスの画も getCamOffset() を通るので、ここ1箇所で全経路に効く
    updateBattleCamera(dt);
    directCamera(cameraSources, camPose, dt);
    stepFinish(camFinish, dt, finishInDanger());
    applyCameraPose(camera, finishPose(camPose, camFinish, camFinishQuiet), shakeOffset);
  }

  // keep the shadow-casting light (and its small frustum) centered on the
  // player instead of covering the whole spread-out world at once
  function updateSunShadow(){
    if(!sunLight) return;
    sunLight.position.set(state.pos.x + sunOffset[0], state.pos.y + sunOffset[1], state.pos.z + sunOffset[2]);
    sunLight.target.position.copy(state.pos);
    sunLight.target.updateMatrixWorld();
  }

  /* =========================================================
     見せてから話す(CAMERA-001、docs/DUNGEON_RENDERING.md §3)

     重要な物を、会話や一文より先にカメラで見せる。幽霊船(gsCamShot)と同じ考え方の、
     幽霊船以外で使う共通の短い場面カメラ。
       ・見せたい物の少し上・手前(今のカメラの向きの側)から見る。向き(camYaw)は変えない
       ・自動カメラ OFF の人には使わない(進行に要らない自動の演出なので。出来事はそのまま起きる)
       ・hold(既定): 演出(playCutscene)が続く間は見せたまま。終われば滑らかに追従へ戻る
       ・ボスの寄り・ボス戦の追尾より先には割り込まない(ボス戦中は使わない)
  ========================================================= */
  let sceneShot = null;   // {x, z, t, dur, height, dist, hold}
  function sceneCamShot(x, z, dur, opts){
    // 自動カメラ OFF の人には、進行に要らない自動のカメラ演出をしない(カメラは本人の操作のまま)
    if(!camAutoOn) return;
    opts = opts || {};
    // y: 見せる物の床の高さ(時計塔のように床が地面より高い所。既定 0)
    sceneShot = {x, z, y:opts.y || 0, t:0, dur:dur || 1.4, height:opts.height || 9.5, dist:opts.dist || 6.5, hold:opts.hold !== false, holdDialogue:!!opts.holdDialogue,
                 // look: 見る点を別に指定する(時計塔の縦穴を見上げる/見下ろす。CLOCKTOWER-002)
                 look:opts.look || null,
                 /* pan: 秒。0 より大きいと、カメラの位置と見る点を今の画からゆっくり移す(縦穴を見上げる場面。
                    既定の追い付き方は約 0.4 秒で、見上げる動きが速すぎて分かりにくかった) */
                 pan:opts.pan || 0, fromPos:null, fromLook:null,
                 // yaw: カメラを置く向き(既定は今の camYaw)。勝利の顔の寄り(CHARACTER-REBUILD-009、22-warrior-face.js)は顔の正面へ置く
                 yaw:opts.yaw != null ? opts.yaw : null, face:!!opts.face};
  }
  function clearSceneShot(){ sceneShot = null; }
  function sceneCameraShot(pose, dt){
    if(!sceneShot) return false;
    if(state.dialogueBoss || (typeof findLockOnBoss === 'function' && findLockOnBoss())){ sceneShot = null; return false; }
    const s = sceneShot;
    s.t += cutsceneRealDt > 0 ? Math.min(cutsceneRealDt, 0.1) : dt;
    if(s.t >= s.dur && !(s.hold && cutsceneRunning()) && !(s.holdDialogue && state.dialogueActive)){ sceneShot = null; return false; }
    shotPose(pose, s, s.yaw != null ? s.yaw : state.camYaw, 0.8, dt);
    if(s.face && groundSlabs.length){   // 勝利の顔の寄り: 坂・段の地面に潜らない
      const g = groundYAt(pose.x, pose.z, state.pos.y + 1);
      if(g !== null && pose.y < g + 0.4) pose.y = g + 0.4;
    }
    if(s.pan > 0){
      // 始めの画(今のカメラの位置とプレイヤー)から、ゆっくり加減速して移す
      if(!s.fromPos){ s.fromPos = camera.position.clone(); s.fromLook = new THREE.Vector3(state.pos.x, state.pos.y + 0.8, state.pos.z); }
      panPose(pose, s.fromPos, s.fromLook, s.t, s.pan);
    }
    return true;
  }


  /* =========================================================
