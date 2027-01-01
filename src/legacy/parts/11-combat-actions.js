// 攻撃・必殺技・武器切替
// (11-combat-actions.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     BASIC ATTACK MASTERY
     The basic attack grows with level, but not by adding a flat damage
     number - the stat panel already does that. What changes is the shape of
     the attack: a wider arc, then a second follow-up swing, then a faster
     recovery. The result is more damage per second, expressed as motion the
     player can see rather than a bigger number.

       Lv.10  刃風   - the arc widens and reaches further
       Lv.20  二連撃 - every swing is followed by a returning cut
       Lv.30  疾撃   - recovery shortens, so the pair comes round faster
  ========================================================= */
  const ATTACK_TIERS = [
    {level:10, key:'arc',    name:'刃風',   desc:'攻撃範囲が広がる'},
    {level:20, key:'double', name:'二連撃', desc:'一振りごとに返しの一撃が入る'},
    {level:30, key:'swift',  name:'疾撃',   desc:'硬直が縮み、手数が増える'},
  ];
  function attackTier(){
    let n = 0;
    // Chapter 1 の本編にはレベルが無い ―― 通常攻撃はクラスの基本の型のまま(WORK 12.1)
    if(!legacyGrowth()) return 0;
    ATTACK_TIERS.forEach(t=>{ if(state.level >= t.level) n++; });
    return n;   // 0..3
  }
  // スフィア「剛力II」「薙ぎ払い」(atkRangeSphereMul/atkAngleSphereMul)は
  // 数値ではなく実際のヒットボックス(間合い/扇角)を広げるモーション変化
  // なので、レベル依存の基礎倍率へ加算する形で乗せている
  /* 上位職の間合い(Combat Design Audit 2 / Phase E)。
     戦騎士は剣士と同じクリップ・同じ判定式のままでは「より広く、より重く」
     という設計(4-1)が数値のどこにも出ていなかった。振りの見た目だけ
     大きくしても当たり方は剣士と同一だったので、間合いと扇そのものを
     一回り広げる。バーサーカーは「速さで位置を変える」職なので広げない。 */
  const JOB_MELEE_REACH = {
    battleKnight: {range:1.18, angle:1.12},
  };
  function jobReachMul(kind){
    const m = JOB_MELEE_REACH[state.job];
    return m ? (m[kind] || 1) : 1;
  }
  function attackRangeMul(){ return ((attackTier() >= 1 ? 1.22 : 1) + sphereValue('atkRangeSphereMul')) * jobReachMul('range'); }
  function attackAngleMul(){ return ((attackTier() >= 1 ? 1.18 : 1) + sphereValue('atkAngleSphereMul')) * jobReachMul('angle'); }
  // 陽気: 連続で敵を倒すほど攻撃間隔が縮む(最大-20%)。倒してから4秒で連鎖が切れる
  function personalityAtkSpeedMul(){
    if(state.personality!=='cheerful' || !state.killStreak) return 1;
    return 1 - Math.min(0.20, state.killStreak*0.04);
  }
  function attackCooldownMul(){
    return (attackTier() >= 3 ? 0.78 : 1) * personalityAtkSpeedMul() * (1 + sphereValue('atkCooldownMul'));   // スフィア「疾風」
  }

  /* ---- コンボ(入力駆動、クラスごとに段数と型を変える) ----
     猶予窓は「そのクールダウン + 0.5秒」で動的に計算し、クールダウンが
     明けてから必ず0.5秒の余裕があるようにしてある(連打で確実に繋がる)。

     段数そのものもクラス固定の4段ではなく、武器思想(ARPG開発アイデア
     まとめ 2.1)に合わせて変えている:
       大剣(剣士)  : 1→2→フィニッシュ の3段。少ない攻撃回数、重い一撃。
                      3段目は使わず、2の次で即フィニッシュ(地裂斬の型)へ。
       双剣(盗賊)  : 1→2→3→フィニッシュ の4段。高速多段で手数を稼ぐ
                      ―― 段数を増やすのではなく、盗賊は元々クールダウンが
                      最速(0.38秒)なので、同じ4段でも実時間あたりの
                      手数は他クラスよりずっと多くなる。
       杖(魔法使い): 1→フィニッシュ の2段。「コンボよりMP・スキル管理を
                      重視」なので、コンボ自体を素早く貫通弾まで到達させ、
                      本命はスキル2やMP管理側に置く設計にした。
       弓(弓師)    : 1→2→3→フィニッシュ の4段(3連射)。加えて、接近戦では
                      弱いというロードマップの思想を damage 側で直接反映
                      している(applyOutgoingDamageMods を参照)。 */
  /* 影の旅人: 払い → 返し → 踏み込みの振り下ろし(+ 影の追撃)の 3 段
     (core/wanderer-style.js、WANDERER-RENEWAL-001) */
  const COMBO_LENGTH = { warrior:3, rogue:4, mage:2, archer:4, wanderer:WANDERER_COMBO_LENGTH };
  const COMBO_CLIP_BY_STAGE = {
    wanderer: WANDERER_COMBO_CLIPS,
    warrior: {1:'basic', 2:'basic2', 3:'basic4'},               // spin(basic3)は使わず、フィニッシュへ直行
    rogue:   {1:'basic', 2:'basic2', 3:'basic3', 4:'basic4'},
    mage:    {1:'basic', 2:'basic4'},                           // 2段目がそのままフィニッシュ(貫通弾)
    archer:  {1:'basic', 2:'basic2', 3:'basic3', 4:'basic4'},
  };
  function comboDmgMul(stage, isFinish){
    if(isFinish) return attackTier() >= 2 ? 1.40 : 1.28;   // Lv20到達(旧「二連撃」)でフィニッシュがさらに強化される
    const TABLE = {1:1.00, 2:1.08, 3:1.16};
    return TABLE[stage] || 1;
  }
  function comboStaggerMul(stage, isFinish){
    if(isFinish) return 1.6;
    const TABLE = {1:1.0, 2:1.15, 3:1.15};
    return TABLE[stage] || 1;
  }

  /* =========================================================
     2武器切り替え ―― メイン/サブという上下関係ではなく、対等な
     「もう一つのメイン武器」として扱う。武器はすべて通常の装備ドロップ
     (rollEquipment)から出て、アイテムに刻まれた weaponType がそのまま
     モーション・数値を決める。装備した瞬間に切り替わり、外すと
     native武器種の構えに戻る(equipItem/unequipSlotを参照)。
       剣士: 大剣(初期) or 槍
       盗賊: 双剣(初期) or 刀
       魔法使い: 杖(初期) or 魔法の剣(近接に化ける)
       弓師: 小弓(初期) or ボウガン(遅いが重い一撃)
     どちらの武器種も2段コンボ(altBasic/altBasic2)のような区別はなく、
     ARPG開発アイデアまとめ 2.1 の思想どおりクラスごとの段数をそのまま使う。
     ただし alt 側は基本 altBasic/altBasic2 の新規モーションを使う
     (弓師のボウガンだけは既存の弓モーションを流用し数値のみ変える)。 */
  const WEAPON_TYPES = {
    warrior: {
      native: {key:'greatsword', name:'大剣', icon:'🗡️'},
      alt:    {key:'spear', name:'槍', icon:'🔱',
        meleeRange:4.6, meleeAngle:Math.PI/8, cleave:false, atkCooldown:0.44, staggerMul:1.05, atkMul:0.92},
    },
    rogue: {
      native: {key:'dualblades', name:'双剣', icon:'🗡️'},
      alt:    {key:'katana', name:'刀', icon:'⚔️',
        meleeRange:3.0, meleeAngle:Math.PI/3.2, cleave:false, atkCooldown:0.5, staggerMul:1.2, atkMul:1.32},
    },
    mage: {
      native: {key:'staff', name:'杖', icon:'🪄'},
      alt:    {key:'spellblade', name:'魔法の剣', icon:'🗡️', range:'melee',
        meleeRange:2.6, meleeAngle:Math.PI/2.3, cleave:false, atkCooldown:0.42, staggerMul:1.0, atkMul:0.85},
    },
    archer: {
      native: {key:'shortbow', name:'小弓', icon:'➶'},
      alt:    {key:'crossbow', name:'ボウガン', icon:'🏹', range:'ranged',
        atkCooldown:0.95, staggerMul:1.3, atkMul:1.7},
    },
  };
  const ALT_COMBO_LENGTH = 2;   // alt武器のコンボは常に2段(1→フィニッシュ)

  function weaponDefFor(clsKey, useAlt){
    const wt = WEAPON_TYPES[clsKey];
    return useAlt ? wt.alt : wt.native;
  }

  /* 剣が実際に敵へ届くまでの待ちは core/swing-timing.js の
     JOB_SWING_IMPACT_FRAC(= impactFrac)へ集約した。攻撃SEと見た目の
     振り抜きカーブが同じ値を参照するので、3つが必ず同じ瞬間で揃う。
     戦騎士の 0.45(0.45秒のクリップで約0.20秒)という値そのものは
     据え置き ―― 既に手触りが良いと確認済みなので動かさない。 */

  // updatePlayer(13-update-loop.js)から毎フレーム。時間が来たら本来の
  // swingOnce()(ダメージ判定+範囲表示)をここで実行する
  function updatePendingSwing(dt){
    const ps = state.pendingSwing;
    if(!ps) return;
    if(!state.started || state.dialogueActive){ state.pendingSwing = null; return; }
    if(ps.cast){
      if(mageCastBroken(ps)){ cancelMageCast(); state.pendingSwing = null; state.pendingMoveSfx = null; return; }
      ps.facing = state.swingLockFacing = state.facing;   // 詠唱の間は、放つまで向きを変えられる
    }
    // 刃が届く前に回避したら、その一振りは当たらない(音も同じ条件で鳴らない。updatePendingMoveSfx)
    else if(state.dodging){ state.pendingSwing = null; return; }
    ps.t -= dt;
    if(ps.t <= 0){
      state.pendingSwing = null;
      /* 判定は「入力した瞬間の向き」で解決する。見た目のモデルは
         swingLockFacing に固定されている一方、state.facing は振り中も
         毎秒5radで動き続けるため、そのまま解決すると当たり判定と
         範囲表示だけが見えている剣から最大60度近くずれる ――
         このズレを直すのが目的の機能なので、ここで取り違えては本末転倒 */
      const cur = state.facing;
      state.facing = ps.facing;
      try { ps.turn ? dodgeStrike() : ps.brk ? breakStrike() : swingOnce(ps.stage, ps.len, ps.cast); }
      finally { state.facing = cur; }
    }
  }

  /* 鷹の目のターンアシスト(Combat Design Audit 2 / Phase F)

     攻撃入力の瞬間に一度だけ、「直前に読める行動(突進/跳躍)をした敵」が
     近距離かつ角度内にいれば、そちらへ向きを合わせる。突進を回避した直後に
     背後へ抜けられて振り向き直す往復を減らすのが目的で、以下は行わない:
       ・180度の自動ターン(角度上限 約99度)
       ・遠距離の自動ロックオン(距離上限 14)
       ・画面内の敵を勝手に選ぶ(予兆状態の敵に限る)
       ・ホーミング化(向きを変えるだけで、矢は従来どおり直進する)
     向きを合わせた後は既存の未来位置予測(spawnProjectileSingle)が乗る。 */
  function applyHawkEyeTurnAssist(){
    // (呼び出し元がJOB_TRAITS.hawkEye.onAttackInput経由でこの職の時だけ呼ぶ)
    /* 回避直後だけ角度上限を広げる(Phase 3)。突進を跳んで避けた敵が
       側面〜後方へ抜けきった直後は、130度では届かないことが多い */
    const justDodged = (state.hawkAssistT||0) > 0;
    let best = null, bestAngle = Infinity, bestDist = 0;
    enemies.forEach(en=>{
      if(en.dead || en.dormant || !isTelegraphing(en)) return;
      if(!isBossAccessible(en)) return;
      const dx = en.group.position.x - state.pos.x, dz = en.group.position.z - state.pos.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(dx, dz);
      const angle = Math.abs(angleDiff(state.facing, targetYaw));
      if(!canTurnAssist({angleToTarget:angle, distance:dist, justDodged})) return;
      if(angle < bestAngle){ bestAngle = angle; bestDist = dist; best = {targetYaw}; }
    });
    if(!best) return;
    const yaw = assistedAimYaw({facing:state.facing, targetYaw:best.targetYaw, angleToTarget:bestAngle, distance:bestDist, justDodged});
    if(yaw !== state.facing){
      state.facing = yaw;
      emitArenaFeedback('TURN ASSIST', `${(bestAngle*180/Math.PI).toFixed(0)}° 補正${justDodged ? ' (回避直後)' : ''}`);
    }
  }

  /* 鷹の目のPredictive Aim(共通探索処理、Combat Architecture Refactor
     Phase 2で抽出): 「正面のゆるいコーン内で、予兆状態(telegraphLead、
     core/predictive-aim.js)の敵を1体探す」処理そのものは、通常攻撃の
     直進弾(spawnProjectileSingle)と貫通スキルのlineモード
     (13-update-loop.jsのexecuteVariant)の2箇所で全く同じロジックが
     独立に実装されていた。探索部分だけをここへ集約する。

     「どれだけ先を読むか」(leadSeconds)は技によって意味が異なる ――
     通常攻撃は矢が届くまでの飛翔時間、貫通スキルは溜めた長さ ――
     ため、探索側では扱わず呼び出し側がleadSecondsFn(forwardDist)として
     渡す。数式・定数(コーン幅0.5、各技のmaxForwardDist)は元の実装から
     一切変更していない。 */
  function findHawkEyePredictiveTarget(fwd, maxForwardDist){
    const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let best = null, bestFwdDist = Infinity;
    enemies.forEach(en=>{
      if(en.dead || en.dormant || !isTelegraphing(en)) return;
      if(!isBossAccessible(en)) return;
      const toE = new THREE.Vector3().subVectors(en.group.position, state.pos); toE.y = 0;
      const fDist = toE.dot(fwd);
      if(fDist <= 0 || fDist > maxForwardDist) return;
      if(Math.abs(toE.dot(right)) > fDist*0.5) return;   // 正面のゆるい「コーン」(自動ロックオンにしない)
      if(fDist < bestFwdDist){ bestFwdDist = fDist; best = en; }
    });
    return best ? {target: best, forwardDist: bestFwdDist} : null;
  }

  // JOB_TRAITS.hawkEye.onProjectileAim本体。見つからなければnull ――
  // 呼び出し側は「元のfwdのまま、自動追尾ではない」という既存の前提を
  // そのまま保てる。
  function hawkEyePredictiveAim(fwd, maxForwardDist, leadSecondsFn){
    const found = findHawkEyePredictiveTarget(fwd, maxForwardDist);
    if(!found) return null;
    const lead = telegraphLead(found.target);
    const predicted = predictLeadPosition(
      {x:found.target.group.position.x, z:found.target.group.position.z},
      lead, leadSecondsFn(found.forwardDist));
    if(!predicted) return null;
    return {predicted, target: found.target};
  }

  /* 空中スキルの禁止(Combat Feel Phase 4)

     空中は「地上戦闘の延長で何でもできる状態」にはしない。空中で選べる
     のは、状況を見て使う少数の行動だけにする:
       上昇中 : 切り上げ攻撃 / Enemy Step
       落下中 : 落下攻撃 / Enemy Step
     プレイヤーが能動的に発動する戦闘スキル ―― スキル(専用ボタン)・
     スキル2・スキル3(ボス技)・必殺技・溜め技 ―― は一律で禁止する。

     Enemy Step や落下攻撃のような「空中に入ったからこそ成立する専用
     アクション」はここを通らないので、当然そのまま使える。

     トーストは短いクールダウンを噛ませる ―― 空中で連打された時に
     同じ警告が積み上がるのを防ぐため(禁止そのものは毎回効く)。 */
  function blockedInAir(label){
    if(state.grounded) return false;
    if((state.airBlockToastT||0) <= 0){
      state.airBlockToastT = 0.6;
      spawnToast('⚠ 空中ではスキルを使えない');
    }
    emitArenaFeedback('AIR SKILL BLOCKED', label);
    return true;
  }

  /* バーサーカーのソフトロック(Combat Feel Phase 2)

     コンボの1段目で近距離・正面寄りの敵を1体だけ候補にし、そのコンボの
     間だけ攻撃方向をそちらへ保つ。移動(どこへスライドするか)は最後まで
     プレイヤーの入力が決める ―― updatePlayer 側では state.facing を
     ロック方向へ寄せるだけで、移動ベクトルには一切触れていない。

     解除は「コンボが途切れる」「対象が死ぬ/離れる」の2つだけ。向きでは
     解除しない ―― 横や後ろへ入力している最中こそ保ってほしい場面なので、
     そこで切ると要求そのものを壊してしまう。手を止めれば約0.7秒(コンボ
     受付時間)で完全な自由が戻る。 */
  function updateBerserkerSoftLock(chaining){
    const lock = state.berserkerLock;
    if(chaining && lock && lock.en && !lock.en.dead && !lock.en.dormant && isBossAccessible(lock.en)){
      const dx = lock.en.group.position.x - state.pos.x, dz = lock.en.group.position.z - state.pos.z;
      const dist = Math.max(0, Math.hypot(dx, dz) - (lock.en.hitRadius || 0));
      if(holdsSoftLock({dead:false, distance:dist})){
        lock.yaw = Math.atan2(dx, dz);   // 動く相手には追従する(狙い直しを要求しない)
        return;
      }
    }
    state.berserkerLock = null;
    if(chaining) return;   // 連撃の途中で外れたら、そのコンボ中は取り直さない
    const cands = [];
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      if(!isBossAccessible(en)) return;
      const dx = en.group.position.x - state.pos.x, dz = en.group.position.z - state.pos.z;
      const yaw = Math.atan2(dx, dz);
      cands.push({
        ref: en, yaw,
        distance: Math.max(0, Math.hypot(dx, dz) - (en.hitRadius || 0)),
        angleToTarget: Math.abs(angleDiff(yaw, state.facing)),
      });
    });
    const best = pickSoftLockTarget(cands);
    state.berserkerLock = best ? {en: best.ref, yaw: best.yaw} : null;
    if(best) emitArenaFeedback('SOFT LOCK', `${(best.angleToTarget*180/Math.PI).toFixed(0)}° / ${best.distance.toFixed(1)}m`);
  }

  // ロック方向(ラジアン)。ロックしていなければ null。updatePlayer からも使う
  function berserkerLockYaw(){
    const lock = state.berserkerLock;
    if(!lock || !lock.en || lock.en.dead || lock.en.dormant) return null;
    // コンボが途切れたら解除 ―― 攻撃の手を止めれば完全に自由へ戻る
    if((state.comboWindowT||0) <= 0){ state.berserkerLock = null; return null; }
    return lock.yaw;
  }

  /* Job Trait Registry(Combat Architecture Refactor Phase 2)

     監査で判明した実態: 戦闘ロジック上の if(state.job==='xxx') が
     tryAttack()・dealDamageToEnemy()・tryPerfectDodge()・updatePlayer()・
     spawnProjectileSingle()・executeVariant() の6箇所に散らばっていた。
     ここではTrait本体の計算式(applyBattleKnightBrace/
     updateBerserkerSoftLock/applyHawkEyeTurnAssist/hawkEyePredictiveAim/
     applyArchmageTurnSlow、いずれも既存のまま1文字も変更していない)を
     どこから呼ぶかだけを1つのテーブルへ集約する。

     対象は「戦闘ロジック」のみ(指示5-1/5-2)。装備・見た目・リグ・
     ポーズ・ボーン姿勢のための job 分岐(05/06/13の演出コード)は
     このテーブルの対象外のまま残してある ―― 無理に統合すると、
     戦闘とは無関係な描画コードまでこの抽象化に巻き込まれてしまうため。

     Sphere BoardはこのテーブルへJOB_TRAITSへ直接結合していない(指示
     5-6)。将来Sphereで各Traitの数値を強化する場合も、この呼び出し口
     (onXxx)はそのまま使えるはずだが、今回はその実装自体は行わない。 */
  const JOB_TRAITS = {
    battleKnight: {
      // Just Dodge / バリアパリィが成立した瞬間に呼ぶ(tryPerfectDodge)。
      // 数式・Counter Window等はapplyBattleKnightBrace本体のまま
      onPerfectDodge: applyBattleKnightBrace,
    },
    berserker: {
      // コンボの1段目〜継続中に呼ぶ(tryAttack)。ロックできた方向を
      // 返し、呼び出し側がstate.facingへ適用する
      onComboStart(chaining){
        updateBerserkerSoftLock(chaining);
        return state.berserkerLock ? state.berserkerLock.yaw : null;
      },
      // 毎フレームの移動更新(updatePlayer)から、現在ロック中の方向を
      // 問い合わせるためだけの読み取り専用フック
      getLockedFacing: berserkerLockYaw,
    },
    hawkEye: {
      // 攻撃入力のたびに呼ぶ(tryAttack)。向きを予兆中の敵へ寄せる
      onAttackInput: applyHawkEyeTurnAssist,
      // 弾を発射する瞬間に呼ぶ(spawnProjectileSingle/executeVariant)。
      // 予測位置が見つかればその方向とターゲットを返す
      onProjectileAim: hawkEyePredictiveAim,
    },
    archmage: {
      // 敵への命中が確定した瞬間に呼ぶ(dealDamageToEnemy)
      onHitLanded: applyArchmageTurnSlow,
    },
  };

  /* Combat Action Resolver(Combat Architecture Refactor Phase 3)

     tryAttack()から「今回の攻撃入力が何になるか」の判定部分だけを
     抜き出したもの。優先順位は一切変更していない:
       1. 何も出ない(クールダウン中、かつ回避攻撃の猶予も無い)
       2. 回避攻撃(dodgeAttackWindowT中は通常のクールダウンを見ない)
       3. 通常コンボ
     空中側は既存の tryAirAttack()(内部で airAttackKind() を使って
     切り上げ/落下攻撃を振り分けている)がこれと同じ役割を既に果たして
     いるため、そちらを重複して作り直してはいない ―― tryAttack() 側で
     「接地していなければ tryAirAttack() へ」という1行の分岐がそのまま
     Air側のResolver呼び出しに相当する。

     Enemy Stepはこの解決対象に含まない(指示7参照)。Enemy Stepは
     「空中にいる間の常時判定」(updateEnemyStep、07-ai-combat.js)で
     あり、攻撃ボタンの入力を起点にしないため、Attack Input Resolverの
     対象外のまま維持する。 */
  function resolveGroundAttackAction(){
    const willDodgeAttack = state.dodgeAttackWindowT > 0;
    if(!willDodgeAttack && state.attackCD > 0) return 'blocked';
    return willDodgeAttack ? 'dodgeAttack' : 'combo';
  }

  function tryAttack(pressed){   // pressed = 今押した(長押しの続きではない)
    if(!state.started||state.paused||state.dialogueActive||state.dodging) return;
    if(state.executeT > 0) return;   // 処刑の再生中は通常攻撃を受け付けない(資料10章)
    if(bowDrawing()) return;         // 弓を引き絞っている間は、弦が塞がっている
    /* 空中の攻撃入力は必ず空中アクションへ落とす(Phase 5/7)。

       以前は `!state.grounded && !state.jumpAttacking` という条件だったため、
       急降下(jumpAttacking)に入った後の攻撃入力がこの分岐をすり抜け、
       そのまま地上コンボが空中で振れてしまっていた。空中は「選択肢を
       絞った状態」にするのが今回の設計なので、接地していない間の
       攻撃入力は例外なく tryAirAttack() が引き受ける。 */
    if(!state.grounded){
      /* 空中は抜刀を待てない。ジャンプはゲーム内 約0.73秒しかなく、
         0.26秒の抜刀を挟む余地が無い ―― キューに回すと、抜き終わる頃には
         滞空が終わっていて「着地後の地上攻撃」という別の行動が出る。
         押していないものが出るのは、キューが防ごうとしていた失敗そのもの
         (core/weapon-state.js の armWeaponNow のコメント参照) */
      if(!canAttack(state.weapon)){
        state.combatStanceT = refreshCombatStance(state.combatStanceT);
        armWeaponNow(state.weapon);
      }
      tryAirAttack(); return;
    }
    /* 地上。武器が手に無ければ、ここで抜刀を始めて入力をキューへ回す
       (仕様 6)。発射音もVFXもこの先にしか無いので、「音だけ鳴って
       何も出ない」は構造的に起きない ―― 抜刀が終わった瞬間に
       updateWeaponState がこの関数をもう一度呼ぶ */
    if(gateOnWeaponDrawn('attack')) return;

    /* ここから先は「実際に何かが出る」入力だけが通る。resolveGroundAttackAction()
       で先に「何も出ない入力」を弾いてから、鷹の目のターンアシストを掛ける
       ―― ターンアシスト自体は攻撃の種類を決める前に走らせる必要がある
       (Combat Feel Phase 3。以前は回避攻撃(dodgeAttackWindowT)の分岐が
       その呼び出しより手前にあったため、鷹の目の狙いどおりの流れ「突進を
       回避してすぐ撃つ」では補助が一度も走っていなかった)。ただし単純に
       順序を入れ替えるだけだと、クールダウン中の連打でも向きだけが回って
       しまう(=攻撃が出ないのに勝手に振り向く)ため、判定自体は先に行う。 */
    const action = resolveGroundAttackAction();
    if(action === 'blocked') return;
    /* 見切った後の最初の攻撃は、通り過ぎた敵へ振り向く(28-turn-strike.js) */
    const turn = takeTurnStrike();
    if(turn && isWandererStyle() && !state.usingAltWeapon){   // 影の旅人: 体は背を向けたまま、影の手が後ろの敵を打つ
      const cur = state.facing; state.facing = turn.yaw;
      try { tryAttack(pressed); } finally { state.facing = state.swingLockFacing = cur; state.attackLunge = null; }
      return;
    }
    if(turn) beginTurnStrike(turn);
    noteLessonUse('attack');

    // 向きを決めてから以降の判定/発射方向を作る(鷹の目のみ、JOB_TRAITS経由)
    if(!turn && JOB_TRAITS[state.job] && JOB_TRAITS[state.job].onAttackInput) JOB_TRAITS[state.job].onAttackInput();

    if(action === 'dodgeAttack'){ tryDodgeAttack(turn); return; }
    if(pressed && breakOpen(state.breakT)){ tryBreakAttack(); return; }

    /* 段数・クリップ・踏み込みはモーションの鍵で引く(影の旅人は 3 段の自分の型。
       WANDERER-RENEWAL-001。4 人は classDef.key のまま) */
    const clsKey = rigKeyOf(state.classDef);
    // サブ武器は常に2段(1→フィニッシュ)。メインはクラス/武器思想ごとの段数
    const len = state.usingAltWeapon ? ALT_COMBO_LENGTH : (COMBO_LENGTH[clsKey] || 4);
    const chaining = (state.comboWindowT||0) > 0;
    state.comboStage = chaining ? (state.comboStage % len) + 1 : 1;   // 1→2→…→フィニッシュ→1…
    state.comboLen = len;   // HUDのコンボ表示(updateComboIndicator, 14-hud-boot.js)用

    /* バーサーカー: 攻撃方向を決める(Phase 2)。移動でどれだけ体が
       回っていても、コンボ中は捕まえた相手へ振る。ここで state.facing を
       合わせておけば、以降の判定・範囲表示・スライドの基準がすべて
       一括で揃う(swingLockFacing も直後にこの値を読む) */
    if(JOB_TRAITS[state.job] && JOB_TRAITS[state.job].onComboStart){
      const lockYaw = JOB_TRAITS[state.job].onComboStart(chaining);
      if(lockYaw != null) state.facing = lockYaw;
    }

    const cast = mageCasts() ? castPlan(state.comboStage, state.classDef.atkCooldown * attackCooldownMul(), takeCastHaste()) : null;   // 魔法使い・魔導士: 詠唱弾(25-mage-cast.js)
    const swingCD = cast ? cast.cd : state.classDef.atkCooldown * attackCooldownMul();
    state.attackCD = swingCD;
    state.comboWindowT = swingCD + (cast ? CAST_CHAIN : 0.15);   // 詠唱弾は core/mage-cast.js。ほかは クールダウンが明けてから確実に猶予が残る程度に引き締めた(前回+0.5は緩すぎた)
    state.comboWindowMax = state.comboWindowT;   // 上と同じくHUDの残り時間バー用の基準値

    // clipMap は常に 'basic'/'basic2'/... を指すだけでよい。サブ武器なら
    // beginMove() 側が altBasic/altBasic2 へ透過的に差し替えてくれる
    const clipMap = COMBO_CLIP_BY_STAGE[clsKey] || {1:'basic', 2:'basic2', 3:'basic3', 4:'basic4'};
    state.swinging = true; beginMove(cast ? cast.clip : clipMap[state.comboStage] || 'basic', null, cast);
    state.breakT = breakTimer(swingCD);
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    state.swingLockFacing = state.facing;

    /* 通常攻撃の踏み込み(STEP 5、core/attack-lunge.js)

       1段ごとに、振り始めに固定した向きへ少しだけ前へ出る。狙いは
       「最大間合いで1段目が出た後、ノックバックで2段目が届かなくなる」
       という STEP 4 の実測(P1: 0/2、P1b: 4/4)を埋めること。

       敵の位置は一切見ない ―― 向きは state.swingLockFacing だけで決まる
       ので、当たらない方向へ振れば当たらないまま前へ出る(吸い付かない)。
       踏み込みは振りの長さ(state.swingDur、beginMove が今設定した値)に
       沿って進むので、瞬間移動にもならない。

       バーサーカーは除外する ―― すぐ下でコンボのスライド(skillAnim dash)
       を自前で持っており、そちらは移動を丸ごと置き換える別系統。二重に
       掛けると既存の間合いが変わってしまう。
       遠隔職(魔法使い・弓師)は踏み込む動作自体が噛み合わないので、
       ATTACK_LUNGE_BY_CLASS 側で 0 にしてある。 */
    const lungeDist = state.job==='berserker' || (MOTION_NEXT_NO_LUNGE && motionNext()) ? 0
      : (clsKey === 'wanderer' ? WANDERER_LUNGE : attackLungeDistance(clsKey));
    if(lungeDist > 0 && state.grounded){
      state.attackLunge = {
        t: 0,
        duration: lungeSeconds(state.swingDur, impactFrac(state.job || clsKey, state.moveClip)),
        dist: lungeFor(lungeDist, state.moveClip, lungeGap()),
        fwd: new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing)),
      };
    }
    /* Hit Timing(Phase E / 4-2)

       従来は入力フレームでそのまま swingOnce() を実行していたため、
       「判定 → Hit → その後に剣が振られる」という順序で見えていた。
       戦騎士は JOB_SWING_ANTICIPATION(3.2)で見た目の振りが大きく
       後ろ倒しになっているぶん、このズレが最も目立つ(ユーザー指摘)。

       入力レスポンス(モーション開始・SE・コンボ受付)は今まで通り
       即座に走らせたまま、ダメージ判定と範囲表示だけを
       「剣が敵へ届く頃合い」= クリップ長(state.swingDur、beginMove が
       たった今設定した値)の一定割合まで遅らせる。遅延を持つのは
       core/swing-timing.js の表に載っている職(戦騎士・剣士)だけで、
       他クラスの手触りは1フレームも変わらない。 */
    const hitDelay = impactFrac(state.job || clsKey, state.moveClip) * (state.swingDur || 0);
    if(cast) beginMageCast(cast, state.comboStage, len);   // state.castSlack を決める
    else if(hitDelay > 0){
      state.pendingSwing = {t:hitDelay, stage:state.comboStage, len, facing:state.facing};
    } else {
      swingOnce(state.comboStage, len);
    }

    /* バーサーカー(Combat Design Audit 2 / Phase D)

       「攻撃しながら高速に位置を変えられる職」であって、「自動的に敵の
       周囲を回る職」ではない。前回の接線方向オート移動は、実プレイで
       「どちらへ動くのか分からない」「ゲームに動かされている感覚」に
       なっていたため撤去した(接線計算モジュールごと削除)。

       今回の仕様はこれだけ:
         ・移動入力が無い → ほぼその場で振る(わずかな踏み込みのみ)
         ・移動入力がある → その入力方向へ短くスライドしながら振る
       つまり位置取りは常にプレイヤーの入力が決める。自動追尾も、
       敵中心の強制周回も、コンボ段数による勝手な方向決めもしない。
       無敵・スーパーアーマーも付与しない(防御は「そこに居続けない」
       こと自体に委ねる)。

       移動は既存のスキル/溜め技と同じ state.skillAnim に乗せるだけで、
       新しい移動処理は増やしていない。既に別の技の移動演出が進行中なら
       上書きしない。 */
    if(state.job==='berserker' && !state.skillAnim){
      const {x:ix, y:iy} = state.moveInput;
      const inputMag = Math.sqrt(ix*ix + iy*iy);
      const isFinish = state.comboStage === len;
      if(inputMag > 0.15){
        // 入力方向へスライド。フィニッシュだけ気持ち大きく踏み込む
        const dir = inputToWorldDir(ix, iy).normalize();
        state.skillAnim = {type:'dash', t:0, duration: swingCD*0.8, fwd:dir, dist: isFinish ? 2.2 : 1.5, combo:true};
      } else {
        // 無入力ならその場。振り抜きの重心移動ぶんだけ前へ出る
        // (state.facing は上でロック方向へ揃えてあるので、相手へ踏み込む)
        const dir = new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing));
        state.skillAnim = {type:'dash', t:0, duration: swingCD*0.8, fwd:dir, dist: isFinish ? 0.75 : 0.4, combo:true};
      }
    }
  }

  /* 向いている先(左右 0.9m)で一番近い敵の、体の表面までの距離。踏み込みと攻撃中の歩きを短くするためだけに使う */
  function lungeGap(yaw = state.facing){
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let best = Infinity;
    for(const en of enemies){
      if(en.dead || !en.group || Math.abs(en.group.position.y - state.pos.y) > 3) continue;
      const dx = en.group.position.x - state.pos.x, dz = en.group.position.z - state.pos.z, f = dx * fx + dz * fz;
      if(f <= 0 || Math.abs(dx * fz - dz * fx) > 0.9) continue;
      best = Math.min(best, f - (en.hitRadius || 0.4));
    }
    return best;
  }

  /* 崩しの一撃(GXR-002-3、core/break-attack.js)。通常攻撃の後、一拍置いて押すと出る。決めの段の型を、溜めて遅く振る */
  function tryBreakAttack(){
    const clsKey = rigKeyOf(state.classDef), cd = state.classDef.atkCooldown * attackCooldownMul() * BREAK_CD_MUL;
    state.castSlack = 0; state.attackCD = Math.max(cd, BREAK_DUR);
    state.comboWindowT = 0; state.comboStage = 0;
    const clipMap = COMBO_CLIP_BY_STAGE[clsKey] || {}, clip = state.usingAltWeapon ? 'basic2' : clipMap[COMBO_LENGTH[clsKey]] || 'basic4';
    const heavy = weaponSwingCue(heldWeaponKey(), BREAK_SWING);   // 崩し専用の音を持つ武器(大剣)は、音の芯を当たる瞬間に合わせる
    state.swinging = true; beginMove(clip, heavy ? BREAK_SWING : null, {dur: BREAK_DUR, at: heavy ? BREAK_HIT - swingSfxLead(heavy) : BREAK_HIT * 0.8});
    state.swingLockFacing = state.facing;
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    const lunge = state.job === 'berserker' ? 0.6 : clsKey === 'wanderer' ? WANDERER_LUNGE : attackLungeDistance(clsKey);
    if(lunge > 0) state.attackLunge = {t:0, duration:BREAK_HIT, dist:lungeFor(lunge * 1.4, null, lungeGap()), fwd:new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing))};
    state.pendingSwing = {t:BREAK_HIT, brk:true, facing:state.facing};
  }
  function breakStrike(){
    const opts = {staggerMul: BREAK_STAGGER, ultGauge: 6, isFinish: true, breaker: true};
    clearSkillVfxElement();
    state.commitT = FINISH_COMMIT;
    if(state.classDef.range !== 'melee'){
      spawnCastVfx('finish');
      spawnProjectile(false, {dmgMul:BREAK_DMG, staggerMul:BREAK_STAGGER, hitRMul:1.2, styleKey:'finish', ultGauge:6, isFinish:true, breaker:true});
      return;
    }
    const range = (state.classDef.meleeRange || 2.6) * attackRangeMul(), angle = (state.classDef.meleeAngle || Math.PI/2.1) * attackAngleMul();
    const dmg = Math.round((state.classDef.atk + Math.round(Math.random()*4)) * BREAK_DMG);
    if(isWandererStyle() && !state.usingAltWeapon) spawnWandererQuickHand(WANDERER_HAND_SCALE.basic);
    else spawnMeleeSwingVFX(range, angle, null, 'finish', {from:0.5});
    if(state.classDef.cleave) findMeleeTargetsInArc(range, angle).forEach(t=> dealDamageToEnemy(t, dmg, false, opts));
    else { const t = findMeleeTarget(range, angle); if(t) dealDamageToEnemy(t, dmg, false, opts); }
    checkMimicRevealInRange(range, angle, dmg);
  }
  /* 毎フレーム(updatePlayer)。受付が開いた瞬間、近くに敵がいれば手元が一度光る */
  function stepAttackCommit(dt){
    if(state.breakT > 0){
      const was = breakOpen(state.breakT);
      state.breakT = Math.max(0, state.breakT - dt);
      if(!was && breakOpen(state.breakT) && combatVfx && enemies.some(en=> !en.dead && !en.dormant && en.group.position.distanceTo(state.pos) < 9)){
        const p = projectileOrigin();
        for(let i = 0; i < 5; i++) combatVfx.rewardReady(p, SKILL_REWARD.push.color);
      }
    }
    if(state.commitT > 0){
      state.commitT = Math.max(0, state.commitT - dt);
      if(state.commitT <= 0 && state.dodgeQueued){ state.dodgeQueued = false; tryDodge(); }
    } else state.dodgeQueued = false;
  }

  /* 回避攻撃: 回避のロール中〜直後(dodgeAttackWindowT)に攻撃を入力すると、
     通常より大きく踏み込み、ダメージ+50%・体幹削り+150%(通常の2.5倍)の
     一撃が出る。既存の「ダッシュ斬り」系クリップ(dash)をそのまま流用し、
     踏み込みモーションとして違和感がないようにしている。 */
  function tryDodgeAttack(turn){
    state.dodgeAttackWindowT = 0;
    state.castSlack = 0; state.attackCD = state.classDef.atkCooldown * attackCooldownMul();
    state.comboWindowT = 0; state.comboStage = 0; // 回避攻撃はコンボと独立
    state.swinging = true; beginMove(turn && state.job === 'battleKnight' ? 'basic2' : 'dash');   // 戦騎士の振り向きは、振り下ろしでなく横薙ぎ
    state.breakT = breakTimer(state.attackCD);   // 回避攻撃からも、一拍置いて崩しへつながる
    state.swingLockFacing = state.facing;
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    if(turn){   // 体が回り切る頃に当てる。近接は、離れていれば少し詰める
      if(turn.step > 0) state.attackLunge = {t:0, duration:TURN_STRIKE.at, dist:turn.step, fwd:new THREE.Vector3(Math.sin(turn.yaw), 0, Math.cos(turn.yaw))};
      state.pendingSwing = {t:TURN_STRIKE.at, facing:state.facing, turn:true};
      return;
    }
    dodgeStrike();
  }
  function dodgeStrike(){

    if(state.classDef.range==='melee'){
      const range = (state.classDef.meleeRange || 2.6) * attackRangeMul();
      const angle = (state.classDef.meleeAngle || Math.PI/2.1) * attackAngleMul();
      // ちぞめの大剣(武器固有アクション): 回避攻撃が瞬間移動斬りになる。
      // 前方へ短く跳んでから斬りつけるので、間合いの外にも届く
      if(equippedSpecialId()==='chizome'){
        const blinkDir = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
        state.pos.addScaledVector(blinkDir, 3.5);
        resolveWallCollisions(state.pos);
      }
      const base = state.classDef.atk + Math.round(Math.random()*4);
      const dmg = Math.round(base * 1.5);
      const staggerOpts = {staggerMul: 2.5, ultGauge: 6};
      // 影の旅人は斬撃の弧の代わりに影の手(見た目だけ。判定は従来どおり)
      if(isWandererStyle()) spawnWandererQuickHand(WANDERER_HAND_SCALE.basic);
      else spawnMeleeSwingVFX(range, angle, null, 'dodge');
      if(state.classDef.cleave){
        findMeleeTargetsInArc(range, angle).forEach(t=> dealDamageToEnemy(t, dmg, false, staggerOpts));
      } else {
        const target = findMeleeTarget(range, angle);
        // 盗賊は回避攻撃でも、背後からなら強い(通常攻撃と同じ core/rogue-back-attack.js)
        const back = target && state.classDef.key==='rogue' && state.job!=='berserker' ? rogueBackAttackDamageMul(target.group.rotation.y, target.group.position, state.pos) : 1;
        if(target) dealDamageToEnemy(target, Math.round(dmg * back), false, staggerOpts);
      }
      checkMimicRevealInRange(range, angle, dmg);
    } else {
      // はやての弓(武器固有アクション): 回避攻撃が3方向へ分裂する
      const hayate = equippedSpecialId()==='hayate';
      spawnProjectile(false, {dmgMul:1.5, staggerMul:2.5, hitRMul:1.2, volley:hayate, styleKey:'dodge', ultGauge:6});
    }
    flashScreen();   // 技名の中央トーストは出さない(CH1 中央メッセージ削減)
  }

  /* 空中攻撃の振り分け(Combat Feel Phase 5)

     新しいボタンは追加しない ―― 攻撃ボタンの意味を、垂直速度で
     読み替えるだけにする。タッチ操作でもコントローラーでも、
     「ジャンプしてから攻撃を押す」以上のことは要求しない。

       上昇中(まだ切り上げを使っていない) → 切り上げ攻撃
       それ以外(頂点付近・落下中・使用済み) → 既存の落下攻撃 */
  function tryAirAttack(){
    const kind = airAttackKind({grounded: state.grounded, yVel: state.yVel, alreadyUsed: state.uppercutUsed});
    if(kind === 'uppercut') tryUppercut();
    else tryJumpAttack();
  }

  /* 切り上げ攻撃(Combat Feel Phase 5 / 指示 8)

     コンボの一部ではない。通常コンボの4段目に繋がる必須操作でもない
     ―― 「戦場を見て使う選択肢」として独立している:
       ・飛んでいる敵を落とす
       ・軽量の敵を少し浮かせて行動を乱す
       ・重量敵/ボスには通常攻撃より重い体幹を通す

     1回の滞空につき1度だけ(state.uppercutUsed、着地で戻る)。
     通常攻撃と同じクールダウン(attackCD)も踏むので、ジャンプの
     往復ぶんだけ通常攻撃より遅い ―― 連打が最適解にならないのは
     この構造で担保している(core/uppercut.js のコメント参照)。

     無敵もスーパーアーマーも付けない。既存の空中判定(Enemy Step)も
     そのまま生きているので、切り上げを出しながら踏むこともできる。 */
  function tryUppercut(){
    if(state.attackCD > mageCastAirSlack()) return;   // 詠唱弾で延びた間隔の分は、空中では待たせない
    state.castSlack = 0; state.uppercutUsed = true;
    state.attackCD = state.classDef.atkCooldown * attackCooldownMul();
    state.comboWindowT = 0; state.comboStage = 0;   // 切り上げはコンボの外
    // 既存の spin クリップ(振り上げ〜振り抜き)を流用し、SEだけ差し替える
    // ―― 抜刀の立ち上がりの鋭さが、切り上げの「下から掬い上げる」動きに合う
    state.swinging = true; beginMove('spin', 'uppercut');
    state.swingLockFacing = state.facing;
    if(sequenceLocks.length) tryStrikeBell(state.pos);

    const cdef = state.classDef;
    /* 射程は通常攻撃と同じ間合いを使い、扇は上下に振り抜く動きなので
       水平方向にはやや狭く取る。遠隔職(魔法使い/弓師)も同じ間合いで
       「杖/弓を振り上げる」近接の一撃として扱う ―― 空中で弾を撒ける
       ようにすると、空中スキル禁止の意図が抜けてしまうため。 */
    const range = (cdef.meleeRange || 2.6) * attackRangeMul();
    const angle = (cdef.meleeAngle || Math.PI/2.1) * attackAngleMul() * 0.85;
    const targets = findMeleeTargetsInArc(range, angle);
    const base = cdef.atk + Math.round(Math.random()*4);
    const dmg = Math.round(base * UPPERCUT_DMG_MUL);

    if(isWandererStyle()) spawnWandererQuickHand(WANDERER_HAND_SCALE.basic);   // 影の旅人は影の手(DEC-034)
    else spawnMeleeSwingVFX(range, angle, null, 3);
    let landed = 0, lifted = 0, grounded = 0;
    targets.forEach(en=>{
      const weight = enemyWeightClass(en);
      dealDamageToEnemy(en, dmg, false, {staggerMul: uppercutStaggerMul(weight), ultGauge: 3});
      if(en.dead) { landed++; return; }
      landed++;
      // 飛行敵は落とす(将来の飛行敵のためのインターフェース。core/uppercut.js参照)
      if(isFlying(en)){ groundFlyingEnemy(en); grounded++; }
      const peak = upliftFor(weight);
      if(peak > 0){
        // 軽量敵: 少しだけ浮かせて行動を乱す。打ち上げではない
        en.liftT = 0; en.liftPeak = peak; en.liftDur = UPLIFT_DURATION;
        lifted++;
      } else {
        // 重量敵/大型/ボス: 浮かせず、短い怯みだけ返す
        en.flinch = Math.min(1.6, (en.flinch||0) + UPPERCUT_HEAVY_FLINCH);
      }
    });
    checkMimicRevealInRange(range, angle, dmg);

    // 技名の中央トーストは出さない(CH1 中央メッセージ削減)。結果はテストモードの記録だけ
    if(landed) addShake(0.10);
    emitArenaFeedback('UPPERCUT',
      landed ? `HIT ${landed} / 浮かせ ${lifted} / 落下させた ${grounded}` : 'MISS');
  }

  /* 飛行敵を地上へ降ろす。en.flying を落とし、基準高度(basePos.y)を
     地面へ向けて詰めていく ―― updateMobAnim が毎フレーム
     baseYOf(en) を土台に描くので、AIには一切触らずに着地させられる。 */
  function groundFlyingEnemy(en){
    en.flying = false;
    en.flyDropT = FLYER_DROP_TIME;
    en.flyDropFrom = en.basePos ? en.basePos.y : 0;
  }

  /* ジャンプ攻撃: 空中で攻撃を入力すると急降下する。着地時の演出はクラスで
     分けてある ―― 剣士・盗賊は物理的な踏み込み(斬撃/急所突き)、
     魔法使いは落下しながらの魔弾(呪撃)、弓師は落下しながらの矢の雨。
     いずれも着地点中心の全方位判定(findMeleeTargetsInArc + 全周角)を
     共有しつつ、SE・VFX色をクラスごとに変えて説得力を持たせた(技名の中央トーストは出さない)。
     着地直後は jumpAttackCD の間だけ再ジャンプを禁じ、「ジャンプ攻撃→
     即ジャンプ→ジャンプ攻撃」の連発を防ぐ(攻撃や回避は制限しない)。 */
  function tryJumpAttack(){
    if(state.jumpAttacking) return;
    state.jumpAttacking = true;
    state.comboWindowT = 0; state.comboStage = 0; // ジャンプ攻撃はコンボの外
    state.yVel = Math.min(state.yVel, -16);  // 急降下: 落下を一気に加速する
    sfx('dodge');
    emitArenaFeedback('DIVE', state.classDef && state.classDef.key);   // 技名の中央トーストは出さない(CH1 中央メッセージ削減)
  }

  // 着地の瞬間に呼ばれる(重力更新側のフック)
  function landJumpAttack(){
    state.jumpAttacking = false;
    state.jumpAttackCD = 1.0;   // この間は再ジャンプ不可(他の行動は制限しない)
    const cdef = state.classDef;
    const dmg = Math.round((cdef.atk + Math.round(Math.random()*4)) * 1.8);
    const staggerOpts = {staggerMul: 3.0, ultGauge: 6};
    const vfxColor = new THREE.Color(cdef.atkColorHex).getHex();

    if(cdef.range==='melee'){
      // 剣士・盗賊: 物理的な踏み込みそのものが攻撃になる
      const range = (cdef.meleeRange||2.6) * 1.3;
      findMeleeTargetsInArc(range, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, staggerOpts));
      checkMimicRevealInRange(range, Math.PI*2, dmg);
      spawnUltimateVFX(state.pos.clone(), {radius:range, vfxColor});
      addShake(0.24); flashScreen(); sfx('bigHit');
    } else if(cdef.key==='mage'){
      // 魔法使い: 素手で叩きつけるのではなく、落下しながら魔弾を撃ち込む「落下呪撃」
      const radius = 3.4;
      findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, staggerOpts));
      checkMimicRevealInRange(radius, Math.PI*2, dmg);
      spawnUltimateVFX(state.pos.clone(), {radius, vfxColor});
      addShake(0.14); flashScreen(); sfx('castBig');
    } else if(cdef.key==='archer'){
      // 弓師: 着地の衝撃ではなく、落下しながら矢の雨を放つ
      const radius = 3.8;
      findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, staggerOpts));
      checkMimicRevealInRange(radius, Math.PI*2, dmg);
      spawnUltimateVFX(state.pos.clone(), {radius, vfxColor});
      addShake(0.14); flashScreen(); sfx('bowVolley');
    }
  }

  function swingOnce(stage, comboLen, cast){
    comboLen = comboLen || 4;
    const isFinish = stage === comboLen;
    const styleKey = isFinish ? 'finish' : stage;
    const comboMul = comboDmgMul(stage, isFinish);
    const staggerMul = comboStaggerMul(stage, isFinish);
    const specialId = equippedSpecialId();
    if(isFinish) state.commitT = FINISH_COMMIT;
    clearSkillVfxElement();   // 通常攻撃はスキルの属性を引きずらない(EFFECT-REBUILD-001。見た目だけ)
    if(state.classDef.range==='melee'){
      const range = (state.classDef.meleeRange || 2.6) * attackRangeMul();
      const angle = (state.classDef.meleeAngle || Math.PI/2.1) * attackAngleMul();
      // かげぬいの小刀(武器固有アクション): 3段目が突進攻撃になる。
      // 短く踏み込んでから斬りつけるので、間合いより少し先まで届く
      if(specialId==='kagenui' && stage===3){
        const lungeDir = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
        state.pos.addScaledVector(lungeDir, 2.4);
        resolveWallCollisions(state.pos);
      }
      const base = state.classDef.atk + Math.round(Math.random()*4);
      const dmg = Math.round(base * comboMul);
      // isFinish は処刑(core/execution.js)の発動条件。コンボの最終段で
      // 当てた一撃だけが瀕死の敵を「決められる」
      const staggerOpts = {staggerMul, ultGauge: isFinish ? 6 : 3, isFinish};
      /* 影の旅人(DEC-034): 斬撃の弧は出さない。少し遅れて地面から影の手が現れ、
         手が当たる瞬間に判定する(突き上げ / 薙ぎ払い / 握砕。17-wanderer-style.js) */
      if(isWandererStyle() && !state.usingAltWeapon){
        castWandererCombo(stage, comboLen, dmg, staggerOpts);
        return;
      }
      spawnMeleeSwingVFX(range, angle, null, styleKey);
      let hitTarget = null;
      if(state.classDef.cleave){
        findMeleeTargetsInArc(range, angle).forEach(t=>{ dealDamageToEnemy(t, dmg, false, staggerOpts); if(!hitTarget) hitTarget = t; });
      } else {
        const target = findMeleeTarget(range, angle);
        if(target){
          /* 基本盗賊のCombat Identity: Back Attack(core/rogue-back-
             attack.js)。命中対象が確定した「今」の敵の向き・位置で判定
             する(攻撃開始時点ではなく、実際に命中する瞬間 ―― 盗賊は
             hitDelayが無く入力と同時に解決するクラスなので、この
             findMeleeTarget()の瞬間がそのまま「命中の瞬間」にあたる)。
             対象は基本盗賊のみ ―― バーサーカーは既にSoft Lock/Slideという
             別のIdentityを持つため対象外にする。正面からの通常攻撃は
             弱体化せず(倍率1のまま)、背後から命中した一撃にだけ
             ボーナスが乗る報酬型 */
          let backAttackMul = 1;
          if(state.classDef.key==='rogue' && state.job!=='berserker'){
            backAttackMul = rogueBackAttackDamageMul(target.group.rotation.y, target.group.position, state.pos);
          }
          const atkDmg = backAttackMul > 1 ? Math.round(dmg * backAttackMul) : dmg;
          dealDamageToEnemy(target, atkDmg, false, staggerOpts);
          if(backAttackMul > 1) emitArenaFeedback('BACK ATTACK', `×${backAttackMul.toFixed(2)}`);
          hitTarget = target;
        }
      }
      checkMimicRevealInRange(range, angle, dmg);
      if(isFinish && hitTarget){
        triggerBossSkills('onFinishHit');
        triggerBossSkills('onFinishHit2', {target: hitTarget});
      }
    } else {
      // 魔導士の攻撃時魔法陣(ユーザー指摘: 「攻撃の度に魔法陣が床や目の
      // 前に出現するように」)。弾の発射そのものには影響しない演出のみの
      // 追加で、魔導士(archmage)昇格時だけ足元に出す
      if(state.job==='archmage' && !cast) spawnMagicCircleVFX(state.classDef.trim);
      // 魔力の蓄積(EFFECT-REBUILD-001): 杖の先に魔力が集まって弾ける。魔法使いは素朴な粒、魔導士は魔法陣と渦
      spawnCastVfx(styleKey);
      // 魔法使いのフィニッシュ(杖)は貫通弾、弓師のフィニッシュは武器種で分かれる
      // ―― 小弓=正面3連射、ボウガン=重い貫通ボルト(「遅いが重い」という思想)。
      // かいじんの杖(武器固有アクション)は通常攻撃(全段)が常に貫通する
      if(cast) releaseMageCast(cast, {dmgMul: comboMul, staggerMul, ultGauge: isFinish ? 6 : 3, isFinish, pierce: isFinish || specialId==='kaijin'});
      else spawnProjectile(false, {
        dmgMul: comboMul, staggerMul, styleKey, ultGauge: isFinish ? 6 : 3, isFinish,
        pierce: (isFinish && state.classDef.key==='mage') ||
                (isFinish && state.classDef.key==='archer' && state.usingAltWeapon) ||
                specialId==='kaijin',
        volley: isFinish && state.classDef.key==='archer' && !state.usingAltWeapon,
      });
      // 遠隔は着弾が非同期のため、発射の瞬間にフィニッシュフックを発火する(近似)
      if(isFinish) triggerBossSkills('onFinishHit', {gaugeMul: cast ? CAST_CYCLE_K : 1});
    }
    /* 以前はここで中央トースト「✨ フィニッシュ!」を出していた(CH1-COMP W1-3)。
       通常コンボを締めるたびに出て、戦闘中の画面中央をふさぎ、同時 3 件の枠から
       ボスの段階変化などの重要な通知を押し出しうるため出さない。フィニッシュ段は
       専用の振りと弾の見た目(styleKey 'finish')と、上のダメージ・体幹・Ult ゲージ・
       onFinishHit のとおり。処刑・Break・段階変化・撃破の通知は別の経路で残っている */
  }

  /* Projectile shapes are the same three every time, so they are built once
     and shared. Materials still vary by colour, but a mesh reusing a cached
     geometry costs nothing on the GPU - a new geometry per shot did. */
  const projGeoCache = {};
  const projMatCache = new Map();
  function projectileMaterial(colorHex){
    const key = String(colorHex);
    let m = projMatCache.get(key);
    if(!m){ m = new THREE.MeshBasicMaterial({color:new THREE.Color(colorHex)}); projMatCache.set(key, m); }
    return m;
  }
  function projGeometry(kind){
    if(projGeoCache[kind]) return projGeoCache[kind];
    let g;
    if(kind === 'orb') g = new THREE.SphereGeometry(0.14,10,10);
    else if(kind === 'orbBig') g = new THREE.IcosahedronGeometry(0.24,0);   // 魔法使いのフィニッシュ(貫通弾)専用: 球ではなく多面体にして「格の違う一撃」と分かるようにする
    else {
      g = new THREE.ConeGeometry(0.06,0.4,6);
      if(kind === 'arrow') g.rotateX(Math.PI/2);  // bake it to point along local +Z
    }
    projGeoCache[kind] = g;
    return g;
  }

  /* ---- 弾のコンボ段階演出 ----
     近接クラスは spawnMeleeSwingVFX の斬撃の光(core/slash-arc.js)で段階ごとに
     厚みが変わるが、魔法使い・弓師の弾は今までダメージ数値以外
     見た目が変わらず、コンボの進行がまったく読めなかった。
     段が進むほど弾が大きく・明るく・速くなるようにし、魔法使いの
     フィニッシュ(貫通弾)だけは形そのもの(球→多面体)を変えて、通常の
     魔弾と一目で区別できるようにしている。弓師は矢の形状は変えず
     (矢は矢のままの方が説得力がある)、輝きと速度の変化に留めた。 */
  const PROJECTILE_VFX_STYLE = {
    1:{scale:1.00, glow:0.55, speedMul:1.00},
    2:{scale:1.14, glow:0.75, speedMul:1.05},
    3:{scale:1.30, glow:0.95, speedMul:1.10},
    finish:{scale:1.55, glow:1.5, speedMul:1.22},
    dodge:{scale:1.35, glow:1.1, speedMul:1.15},
  };

  function spawnProjectile(isFollowUp, opts){
    opts = opts || {};
    // 弓師のフィニッシュ: 正面3連射(roadmap「弓: 遠距離3連射」)
    if(opts.volley){
      [-0.16, 0, 0.16].forEach(off=> spawnProjectileSingle(opts, off));
      return;
    }
    spawnProjectileSingle(opts, 0);
  }

  function spawnProjectileSingle(opts, angleOffset){
    opts = opts || {};
    const cls = state.classDef.key;
    const st = PROJECTILE_VFX_STYLE[opts.styleKey] || PROJECTILE_VFX_STYLE[1];
    // 魔法使いのフィニッシュ(貫通弾)だけは球ではなく多面体 ―― 「魔弾→貫通弾」の
    // 質的な違いを、色や大きさだけでなく形そのものにも出す
    const useBigOrb = cls==='mage' && opts.styleKey==='finish';
    const geo = projGeometry(useBigOrb ? 'orbBig' : (cls==='mage' ? 'orb' : cls==='archer' ? 'arrow' : 'bolt'));
    /* 材質は色ごとに 1 つを使い回す(EFFECT-REBUILD-001)。以前は毎発 new して、外す時に dispose して
       いなかった(撃つたびに Material が溜まる漏れ)。弾の材質は誰も書き換えないので共有してよい */
    const mat = projectileMaterial(state.classDef.atkColorHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(projectileOrigin());
    mesh.position.y = Math.min(mesh.position.y, state.pos.y + 1.55);   // 掲げた杖の先から水平に飛ぶと、同じ床の敵の頭上(当たりは 1.8 m まで)を抜ける
    mesh.scale.setScalar(st.scale);
    const facing = state.facing + (angleOffset||0);
    const dir = new THREE.Vector3(Math.sin(facing),0,Math.cos(facing));
    let predictiveTarget = null;
    /* 鷹の目(#5フェーズ4/デフォルト戦闘体験化): 通常の一射そのものが
       「未来を読む」対象になる ―― 特定スキルの選択を要らなくするため、
       ここ(通常攻撃の弾生成)に予兆読みを組み込んだ。矢はあくまで直進する
       だけ(homing:trueにはしない)なので、発射の瞬間に狙い筋を予測位置へ
       ほんの少し寄せるだけ。敵がその後に予兆と違う動きをすれば普通に
       外れる ―― 自動追尾・必中ではない(#5の要求どおり)。対象は正面の
       ゆるいコーン内かつ予兆状態(telegraphLead、core/predictive-aim.js)の
       敵に限る。フィーバー(volley)の左右にずらした矢は角度がすでに
       付いているため、その角度を基準にそれぞれ独立に判定する */
    if(state.classDef.key==='archer' && JOB_TRAITS[state.job] && JOB_TRAITS[state.job].onProjectileAim){
      const arrowSpeed = 20*st.speedMul;
      // 現在の距離を飛び切るのに要る時間だけ先を読む(矢は直進、飛翔時間ぶんの先読み)
      const aim = JOB_TRAITS[state.job].onProjectileAim(dir, 24, (fDist)=> fDist / arrowSpeed);
      if(aim){
        const bentDir = new THREE.Vector3(aim.predicted.x - state.pos.x, 0, aim.predicted.z - state.pos.z);
        if(bentDir.lengthSq() > 0.0001){ dir.copy(bentDir.normalize()); predictiveTarget = aim.target; }
      }
    }
    const eyeTarget = cls==='archer' && !angleOffset ? aimArcherEye(dir) : null;   // 見切った敵の急所へ(26-archer-eye.js)
    if(state.classDef.key==='archer'){
      mesh.rotation.y = Math.atan2(dir.x, dir.z); // 予測で狙い筋が曲がった分も反映する
    }
    // 段階が進むほど輝きが強くなる後光(魔法使いは魔力の輝き、弓師は矢の煌めき)。
    // takeLight()のプールから借りる - meshの子にせず(=シーングラフに出入り
    // させず)、updateProjectiles()で毎フレーム座標だけ追従させる。以前は
    // 発射のたびnew THREE.PointLight()してmeshの子にしていたため、矢が
    // 消えるたびにシーンの点光源の数が変わり、その都度マテリアルの
    // シェーダー再コンパイルが走っていた(連射中の一斉重量落ちの原因-
    // takeLight/giveLightのコメント参照)
    const glow = takeLight(state.classDef.atkColorHex, st.glow, 2.6 + st.scale);
    glow.position.copy(mesh.position);
    scene.add(mesh);
    // arrows get a noticeably larger hit radius - the archer's whole identity
    // is landing shots at range, so it shouldn't feel finicky
    const hitR = (state.classDef.key==='archer' ? 1.15 : 0.6) * (opts.hitRMul || 1) * st.scale;
    const baseDmg = state.classDef.atk+Math.round(Math.random()*5);
    // 3連射は1発ごとのダメージを抑える(合計で妥当な威力になるよう)
    const volleyMul = opts.volley ? 0.6 : 1;
    /* 基本弓師のCombat Identity: Distance Bonus(core/archer-distance.js)。
       発射時のプレイヤー→ターゲット距離が一定以上離れていれば小さな
       ボーナスが乗る、近距離を弱くしない報酬型。対象は基本弓師のみ
       ―― 鷹の目(hawkEye)は既にTurn Assist/Predictive Aimという別の
       Identityを持つため対象外にする。ターゲットは既存の
       findRangedTargetInLine()(単発/連鎖スキルの命中先探索と同じ関数)を
       流用して求める。見つからなければボーナス無し(狙う相手がいない
       空撃ちに報酬を与えない) */
    let distanceMul = 1;
    if(cls==='archer' && state.job!=='hawkEye'){
      const aimTarget = findRangedTargetInLine(dir, 30, 1.4);
      if(aimTarget) distanceMul = archerDistanceBonusMul(state.pos.distanceTo(aimTarget.group.position));
    }
    const dmg = Math.round(baseDmg * (opts.dmgMul || 1) * volleyMul * distanceMul);
    // life*speed is the effective range (~44 at speedMul 1 before this) -
    // shortened a bit per feedback that arrows/bolts carried too far
    const proj = {mesh, light: glow, dir, speed:20*st.speedMul, life:1.6, hitR, dmg, staggerMul: opts.staggerMul, ultGauge: opts.ultGauge, isFinish: !!opts.isFinish, predictiveTarget,
                  vfxTrail: cls==='mage' ? 'mote' : (state.job==='hawkEye' ? 'precise' : 'streak'), vfxColor: classVfx(cls, state.job).trail.color};
    if(eyeTarget){ proj.eyeTarget = eyeTarget; EYE.shot = proj; }
    if(predictiveTarget) emitArenaFeedback('PREDICTIVE AIM', '狙い筋を未来位置へ補正');
    if(distanceMul > 1) emitArenaFeedback('DISTANCE BONUS', `×${distanceMul.toFixed(2)}`);
    // 魔法使いのフィニッシュ: 貫通弾(roadmap「杖: 魔弾→貫通弾」)
    if(opts.pierce){ proj.pierce = true; proj.pierceLeft = 3; proj.pierceHitSet = new Set(); }
    /* 基本魔法使いのCombat Identity: Impact AoE(core/mage-impact-aoe.js)。
       命中点周辺の別の敵も巻き込む、「敵集団を見て撃つ」報酬型。対象は
       基本魔法使いのみ ―― 魔導士(archmage)は既にTurn Slowという別の
       Identityを持つため対象外にする。貫通弾(pierce、フィニッシュ)は
       1フレームで複数の敵を直接貫通するため、AoE併用は「中心」が
       フレーム内で入れ替わり二重ダメージになりうる(updateProjectiles参照)。
       安全のため貫通弾には適用しない ―― 貫通そのものが既に「複数の敵を
       巻き込む」役割を果たしている */
    if(cls==='mage' && state.job!=='archmage' && !opts.pierce){
      proj.impactAoeRadius = MAGE_IMPACT_AOE_RADIUS;
    }
    motionNextArrow(proj);
    projectiles.push(proj);
    /* Attack Snapshot(WORK 4)。写し身が「直前の一撃」を1回だけ返せるよう、
       撃った形だけを控えておく ―― 記録するのは種類・位置・向き・威力の4つで、
       装備やスフィアの育成分は写さない(core/attack-snapshot.js)。
       写せない攻撃(近接・矢など)は makeAttackSnapshot が null を返すので、
       ここでは種類名を渡すだけでよい。魔法弾以外はまだ写せない */
    recordAttackSnapshot('magicBolt', dir, dmg);
  }

  /* 直前の攻撃の記録。写し身(07-ai-combat.js)がこれを消費する。
     未対応の攻撃種別では何も起きない(null は上書きせず、そのまま保持) */
  function recordAttackSnapshot(kind, dir, power){
    const snap = makeAttackSnapshot({
      kind, x: state.pos.x, z: state.pos.z,
      dirX: dir.x, dirZ: dir.z, power, at: foeTime,
    });
    if(snap) state.attackSnapshot = snap;
  }

  // one arrow, optionally homing onto whatever is nearest in front

  /* Where a shot actually leaves from. Arrows used to spawn at the player's
     chest, which read as the archer firing out of their own ribcage with the
     bow held off to one side doing nothing. */
  const _muzzle = new THREE.Vector3();
  /* =========================================================
     戦闘演出の終了 ―― 撃破からイベントへ移る境界

     ボスを倒すと、ゲームは「戦闘」から「イベント演出」へ移る。ところが
     演出中のフレームループ(14-hud-boot.js の cutscene 分岐)は
     updatePlayer も updateSwingVFX も呼ばない ―― プレイヤーの入力を
     取り上げるのが目的の分岐で、攻撃の後始末までは見ていなかった。

     結果、最後の一撃の斬撃エフェクト・魔法陣・飛んでいる矢が、その場で
     時間ごと止まって画面に残り続ける。フェードで消える仕組みはあるのに、
     フェードを進める関数が呼ばれない ―― 実機で報告された「ボス撃破時の
     攻撃エフェクトが鍛冶屋再開イベントまで残る」の正体がこれ。

     そこで境界で明示的に畳む。呼ぶのは onBossDefeated(12-progression-ui.js)
     ただ1箇所で、通常戦闘・通常のスキル・ボス以外の敵には一切効かない。
     エフェクトの生成側(spawnMeleeSwingVFX / spawnSparks / 魔法陣)にも
     触っていないので、技そのものの見た目は変わらない。

     state 側に落とすキーの一覧は core/combat-cleanup.js にある(取りこぼしが
     いちばん起きやすいところなので、表として外に出してユニットテストで縛る)。
     ここが持つのは three.js を触る側 ―― メッシュの取り外しだけ。
  ========================================================= */
  function endCombatPresentation(){
    // 斬撃の弧・魔法陣・火花・刃の軌跡。どれも「消える途中」で固まるもの
    clearSwingVFX();
    clearMagicCircleVFX();
    clearSparks();
    clearBladeTrail();
    // 飛んでいる最中の矢・魔弾。空中で止まったまま残る
    calmHawk(); clearHawkMarks();
    clearUltShot();
    projectiles.forEach(p=>{ scene.remove(p.mesh); if(p.light) giveLight(p.light); });
    projectiles = [];
    // 保留している判定・SE と、再生中の攻撃アニメーション(core/combat-cleanup.js)
    clearTransientCombatState(state);
    // 必殺技の照準マーカーが出たままなら畳む
    if(typeof hideUltMarker === 'function') hideUltMarker();
  }

  const ALT_ORIGIN = { archer: [0.05, 1.33, 0.72], mage: [0.08, 1.41, 1.36] };
  function projectileOrigin(){
    const P = playerMixerParts;
    const cls = state.classDef.key;
    const node = (cls === 'archer') ? P.weapon : (cls === 'mage') ? P.weaponTip : null;
    /* 二重防御。主たる防御は攻撃入口の gateOnWeaponDrawn() で、収納中は
       そもそもここへ来ない。それでも将来どこかの経路が漏れたときに
       「背中から矢が出る」だけは絶対に作らないため、武器が手から
       離れている間は身体の中心へ落とす ―― ここで発射そのものを
       握りつぶすと「音だけ鳴って弾が出ない」別の不整合になるので、
       止めるのではなく位置を安全側へ倒す */
    if(node && player && weaponBlend(state.weapon) > 0.02){
      const safe = state.pos.clone(); safe.y += 1.1; return safe;
    }
    if(node && player && state.usingAltWeapon && P.bodySource === 'sheet'){   // サブ武器(弩・魔法剣)も、出る所は以前の体の構えの位置(実測。右・上・前、m)
      const o = cls === 'mage' ? ALT_ORIGIN.mage : ALT_ORIGIN.archer, sn = Math.sin(state.facing), cn = Math.cos(state.facing);
      return new THREE.Vector3(state.pos.x + o[0]*cn + o[2]*sn, state.pos.y + o[1], state.pos.z - o[0]*sn + o[2]*cn);
    }
    if(node && player && (cls === 'archer' || cls === 'mage') && P.bodySource === 'sheet' && !state.usingAltWeapon){   // CHARACTER-REBUILD-NEXT: 比較用の体は寸法も構えも違うので、矢・魔弾の出る所は今の弓師・魔法使いの値のまま(当たり方を変えない)
      let o = cls === 'mage' ? (state.job === 'archmage' ? archmageOrigin : mageOrigin)(state.skillChargeT || 0, _mageLast.clip, _mageLast.t) : archerOrigin(state.swinging ? state.moveClip : null, state.swingT * (state.swingDur || 0.28), state.skillChargeT || 0);
      const jo = state.job === 'hawkEye' && state.swinging ? hawkeyeOriginShift(state.moveClip) : null; if(jo){ o = [o[0] + jo[0], o[1], o[2] + jo[1]]; }
      const yaw = state.swinging && state.swingT > 0 ? player.rotation.y : originFacing, sn = Math.sin(yaw), cn = Math.cos(yaw);   // 今の弓と同じく、見えている体の向き(今の速さで向き直ったもの)で
      const z = o[2] - 0.18;   // 下の「弓から 0.18 m 前へ出す」分は、体ではなく狙いの向きへ
      return new THREE.Vector3(state.pos.x + o[0]*cn + z*sn + 0.18*Math.sin(state.facing), state.pos.y + o[1], state.pos.z - o[0]*sn + z*cn + 0.18*Math.cos(state.facing));
    }
    if(node && player){
      player.updateMatrixWorld(true);
      node.getWorldPosition(_muzzle);
      // nudge it clear of the bow riser / staff head so it doesn't clip
      const f = new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing));
      _muzzle.addScaledVector(f, 0.18);
      return _muzzle.clone();
    }
    const p = state.pos.clone(); p.y += 1.1; return p;
  }

  function spawnArrow(dir, dmg, opts){
    opts = opts || {};
    const geo = projGeometry('arrow');
    const mat = new THREE.MeshBasicMaterial({color:new THREE.Color(opts.color || state.classDef.atkColorHex)});
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(projectileOrigin());
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    scene.add(mesh);
    projectiles.push({
      mesh, dir: dir.clone(), speed: opts.speed || 22, life: opts.life || 2.0,
      hitR: opts.hitR != null ? opts.hitR : 1.15, dmg,
      homing: !!opts.homing, homingTurn: opts.homingTurn || 3.2, homingRange: opts.homingRange || 14,
    });
    motionNextArrow(projectiles[projectiles.length - 1]);
  }

  function castSkill2(){
    if(!state.started||state.paused||state.dialogueActive||state.dodging||state.paralyzed) return;
    if(state.executeT > 0) return;   // 処刑の再生中は他の行動を受け付けない(資料10章)
    if(blockedInAir('SKILL 2') || bowDrawing()) return;
    if(state.skill2CD>0) return;
    if(gateOnWeaponDrawn('skill2')) return;   // 抜刀待ち(仕様 6)
    /* Chapter 1 は Skill 1 だけで出発する(全体基本仕様 §18)。洋館の
       瓦礫イベントで閃くまで、このボタン自体が HUD に出ていない ――
       キーボード / ゲームパッドから直接来た入力だけがここへ届く */
    if(!hasSkill2(state)) return;
    if((state.swinging && !mageCastDone()) || state.skillCharging) return; // can't overlap with other attack actions
    if(!hasRes('skill2')){ warnNoRes(); return; }
    const cdef = state.classDef;
    const skill2 = activeSkill2Def(rigKeyOf(cdef));
    if(!skill2) return;
    spendRes('skill2');
    state.skill2CD = skill2.cd * rankCD('skill2') * Math.max(0.4, 1 + sphereValue('skill2CDSphereMul'));   // スフィア「神速の一撃」
    // スフィア盤で解放した新スキル2(SKILL2_ALT_BY_CLASS)は、専用のcast関数を
    // 増やさずexecuteVariant()の汎用モードにそのまま乗せてある(mode持ちで
    // 判定)。既存のスキル2(地裂斬など)は今まで通り専用cast関数を使う
    if(skill2.mode){
      executeVariant(skill2, 1, 1, 'skill2');
      return;
    }
    state.swinging = true;
    beginMove(skill2.key === 'crushSlash' ? 'crushSlash' : skill2.key === 'shadowPass' ? 'shadowPass' : 'skill2');
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    state.swingLockFacing = state.facing;
    const dmg = Math.round(cdef.atk * skill2.mult * rankDmg('skill2') * (1 + sphereValue('skill2DmgSphereMul'))) + Math.round(Math.random()*5);   // スフィア「二の太刀」
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    if(skill2.key === 'crushSlash') castCrushSlash(dmg, fwd, skill2);
    else if(skill2.key === 'shadowPass') castShadowPass(dmg, skill2);   // 影の旅人「影渡り」(17-wanderer-style.js)
    else if(cdef.key==='warrior') castGroundSplit(dmg, fwd);
    else if(cdef.key==='rogue') castKnifeBarrage(dmg, fwd);
    else if(cdef.key==='mage') castObserveLight();
    else if(skill2.key === 'hawkDive') castHawkDive(dmg, fwd, skill2);   // 鷹の目(24-hawk.js)
    else if(cdef.key==='archer') castBombThrow(dmg, fwd);
    flashScreen();
  }

  /* ---- ボス「スキル3」―― BOSS_ACTIVE_SKILLS(12-progression-ui.js)を
     ボタンで能動的に発動する。クラス固有のskill/skill2とは独立した
     専用クールダウン(state.bossSkill3CD)を持つ。MP/スタミナは消費しない
     - ボスから借りた力という位置づけで、代わりに長めの再使用時間で
     律速している。効果自体はdealDamageToEnemy/posture/invulnExtraTなど
     既存の仕組みに乗せてあり、新しいダメージ経路は増やしていない */
  function castBossSkill3(){
    /* Skill 3 は Chapter 1 に存在しない(UI-002-A WI-A2)。U・十字キー左・
       タップはすべてここへ来るので、入口で止めればトースト・警告・発動が
       まとめて出なくなる。旧セーブの装着データには触れない */
    if(!legacyGrowth()) return;
    if(!state.started||state.paused||state.dialogueActive||state.dodging||state.paralyzed) return;
    if(state.executeT > 0) return;   // 処刑の再生中は他の行動を受け付けない(資料10章)
    if(blockedInAir('SKILL 3') || bowDrawing()) return;
    if(!state.equippedBossActiveSkill){ spawnToast('💥 スキル3が装着されていない(鑑定所で装着できます)'); return; }
    if(state.bossSkill3CD>0) return;
    if((state.swinging && !mageCastDone()) || state.skillCharging) return;
    const def = BOSS_ACTIVE_SKILLS[state.equippedBossActiveSkill];
    if(!def) return;
    state.bossSkill3CD = def.cd;
    state.swinging = true; beginMove('ult');   // 専用モーションは無いので、必殺技の構えを流用する
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    state.swingLockFacing = state.facing;
    applyBossActiveSkillEffect(state.equippedBossActiveSkill);
  }

  function applyBossActiveSkillEffect(bossKey){
    const cdef = state.classDef;
    const dmg = Math.round((cdef.atk + Math.round(Math.random()*6)) * 1.6);
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    const radius = 5.5;
    switch(bossKey){
      case 'mansionBoss': {
        // 亡霊の一閃: 一瞬無敵になりながら周囲を強く斬りつける
        state.invulnerable = true;
        state.invulnExtraT = Math.max(state.invulnExtraT||0, 0.8);
        findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, {staggerMul:2.0, ultGauge:6}));
        checkMimicRevealInRange(radius, Math.PI*2, dmg);
        spawnUltimateVFX(state.pos.clone(), {radius, vfxColor:0xb08aff});
        addShake(0.2); flashScreen(); sfx('bigHit');
        spawnToast('👻 亡霊の一閃!');
        break;
      }
      case 'ghostCaptain': {
        // 斉射: 5方向に砲弾をまとめて放つ(弓師のfan5と同じ扇状パターン)
        const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
        [-0.34,-0.17,0,0.17,0.34].forEach(spread=>{
          const dir = fwd.clone().addScaledVector(right, spread).normalize();
          spawnArrow(dir, dmg, {color:0x7ec8ff, speed:22, hitR:1.2});
        });
        flashScreen(); sfx('bowVolley');
        spawnToast('🧭 斉射!');
        break;
      }
      case 'waterwayTurtle': {
        // 甲羅ダイブ: 叩きつけて周囲を強制ダウンさせ、自分も少し回復する
        findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=>{
          dealDamageToEnemy(t, Math.round(dmg*0.7), false, {staggerMul:0});
          if(t.postureMax && !t.knockedDown) triggerKnockdown(t);
        });
        checkMimicRevealInRange(radius, Math.PI*2, dmg);
        state.hp = Math.min(state.maxHp, state.hp + Math.round(state.maxHp*0.08));
        spawnUltimateVFX(state.pos.clone(), {radius, vfxColor:0x3ac0a8});
        addShake(0.22); flashScreen(); sfx('bigHit');
        spawnToast('🐢 甲羅ダイブ!');
        break;
      }
      case 'templeGuardian': {
        // 地烈の一撃: ダメージ+特大の体幹崩し(ガード持ち敵への対抗手段として機能する)
        findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, {staggerMul:5.0, ultGauge:6}));
        checkMimicRevealInRange(radius, Math.PI*2, dmg);
        spawnUltimateVFX(state.pos.clone(), {radius, vfxColor:0xc9a44a});
        addShake(0.24); flashScreen(); sfx('bigHit');
        spawnToast('🗿 地烈の一撃!');
        break;
      }
      case 'towerWarden': {
        // 刻の一撃: 攻撃しつつ他スキルの再使用時間を短縮する
        findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, dmg, false, {staggerMul:1.5, ultGauge:6}));
        checkMimicRevealInRange(radius, Math.PI*2, dmg);
        state.skillCD = Math.max(0, state.skillCD - 3);
        state.skill2CD = Math.max(0, state.skill2CD - 3);
        spawnUltimateVFX(state.pos.clone(), {radius, vfxColor:0x9a5a3a});
        addShake(0.2); flashScreen(); sfx('bigHit');
        spawnToast('⏱️ 刻の一撃! スキルの再使用時間を短縮した');
        break;
      }
      case 'conservatoryBloom': {
        // 癒しの開花: 自分を回復しつつ周囲にダメージ
        findMeleeTargetsInArc(radius, Math.PI*2).forEach(t=> dealDamageToEnemy(t, Math.round(dmg*0.8), false, {staggerMul:1}));
        checkMimicRevealInRange(radius, Math.PI*2, dmg);
        state.hp = Math.min(state.maxHp, state.hp + Math.round(state.maxHp*0.15));
        spawnUltimateVFX(state.pos.clone(), {radius, vfxColor:0x8a9c3a});
        addShake(0.16); flashScreen(); sfx('bigHit');
        spawnToast('🌸 癒しの開花!');
        break;
      }
    }
  }

  // warrior: 地裂斬 - a long-range ground-splitting slash, giving a melee
  // class rare reach
  /* 崩し斬り(D-04 / 仕様 6)。

     主目的は火力ではなく、**足元を崩して姿勢(体幹)を大きく削ること**。
     そのため:

       ・判定は前方の扇だけ(半扇角 1.15rad)。背後には届かない ――
         「周囲全方向を攻撃するようなモーション」を判定側からも禁じる
       ・ダメージは控えめ、ダウン値は通常攻撃の数倍
       ・吹き飛ばさない。敵を遠くへ飛ばす技ではないので、
         ノックバックには一切触れていない
       ・短い踏み込みを1回だけ。既存の踏み込み(core/attack-lunge.js)と
         同じく「移動を奪わず、移動ベクトルへ足すだけ」の扱い

     体幹・大怯み・ダウン・Break・Execution は既存の共通経路
     (applyStaggerResult)をそのまま通る ―― 新しい戦闘基盤は作らない。
     数値(倍率・ダウン値・踏み込み距離)は正式決定まで暫定(仕様 6-3)。 */
  function castCrushSlash(dmg, fwd, def){
    /* 一歩ぶんの踏み込みは入力フレームで始める ―― 踏み込みは「振る前の
       動作」なので、ここだけは待たせない。移動そのものは奪わず、通常攻撃
       の踏み込みと同じ仕組み(core/attack-lunge.js)に乗せてあるので、
       壁抜けも間合いの作り直しも起きない */
    if(state.grounded){
      state.attackLunge = {
        t: 0,
        duration: Math.max(0.12, (state.swingDur || 0.5) * 0.45),
        dist: def.lunge,
        fwd: fwd.clone(),
      };
    }
    /* 判定と VFX は「刃が前を通過する瞬間」まで待つ。

       実機レビューで「剣の軌道と攻撃判定/VFX が一致していない」と
       指摘された点がここ ―― 以前は入力フレームで即座に判定していた
       ため、当たってから剣が振られる順序で見えていた。既存の
       pendingUlt / pendingSwing と同じ「一撃が届く瞬間まで保留する」型。

       向きは発生時の state.swingLockFacing(振っている間ロックされる)を
       使うので、判定・VFX・剣の軌道が必ず同じ方向を指す。 */
    const delay = Math.max(0, (state.swingDur || 0.5) * CRUSH_SLASH_STRIKE_T);
    state.pendingSkill2 = {t: delay, fire: ()=> crushSlashStrike(dmg, def)};
  }

  /* 刃が前を通過した瞬間。判定 → VFX の順で、同じ向き・同じ射程・
     同じ扇角を使う(VFX で判定のズレを隠さない、という方針) */
  function crushSlashStrike(dmg, def){
    const yaw = state.swinging ? state.swingLockFacing : state.facing;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let hits = 0;
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      if(!isBossAccessible(en)) return;
      const r = crushSlashHit(en.group.position.x - state.pos.x,
                              en.group.position.z - state.pos.z,
                              yaw, def.range, def.arc);
      if(!r.hit) return;
      hits++;
      dealDamageToEnemy(en, dmg, false);
      /* ここがこの技の本体。通常の一撃ぶんのダウン値へ倍率を掛けて渡す。
         倍率は敵の階層で変えていない ―― 強モブ・中ボス・ボスへの補正は
         まだ確定していないので(仕様 6-3)、既存の体幹上限の差
         (core/stagger-math.js)がそのまま効き目の差になる */
      applyStaggerResult(en, staggerGain({
        staggerMul: (state.classDef && state.classDef.staggerMul) || 1,
        abilityMul: def.staggerMul,
      }));
    });
    // 低く、前方だけを薙ぐ軌跡。判定と同じ角度・射程の扇(通常攻撃と同じ仕組み)。円を描くVFXは使わない(回転斬りに見せない)
    spawnMeleeSwingVFX(def.range, def.arc, null, 'finish', {yaw, clip:'crushSlash', from:0.5});
    sfx('slashHeavy');
    if(hits) addShake(0.06);
  }

  /* 崩し斬りの判定保留。pendingUlt と同じ形で、会話や世界遷移が
     挟まったら落とす(当たり判定だけが後から飛ばないように) */
  function updatePendingSkill2(dt){
    const ps = state.pendingSkill2;
    if(!ps) return;
    if(!state.started || state.dialogueActive){ state.pendingSkill2 = null; return; }
    ps.t -= dt;
    if(ps.t > 0) return;
    state.pendingSkill2 = null;
    try{ ps.fire(); }
    catch(err){ console.error('crush slash strike failed:', err); }
  }

  function castGroundSplit(dmg, fwd){
    const length = 14 * rankArea('skill2'), width = 2.2 * rankArea('skill2');
    spawnPiercingLineVFX(fwd, length, 0xffcf7a);
    // a torn line rather than one crater: overlapping marks down the split
    for(let i=1;i<=5;i++){
      const p = state.pos.clone().addScaledVector(fwd, length*(i/6));
      spawnScorch(p, width*0.75, 0xffcf7a, 6.5);
    }
    const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      if(!isBossAccessible(en)) return;
      const toE = new THREE.Vector3().subVectors(en.group.position, state.pos); toE.y=0;
      const forwardDist = toE.dot(fwd);
      const sideDist = Math.abs(toE.dot(right));
      if(forwardDist>0 && forwardDist<=length && sideDist<=width/2) dealDamageToEnemy(en, dmg, false);
    });
  }

  // rogue: 三連投げナイフ - three knives thrown in a quick spread
  function castKnifeBarrage(dmg, fwd){
    const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
    [-0.18, 0, 0.18].forEach((spread,i)=>{
      setTimeout(()=>{
        if(!state.started) return;
        const dir = fwd.clone().addScaledVector(right, spread).normalize();
        const geo = new THREE.ConeGeometry(0.05,0.35,6);
        geo.rotateX(Math.PI/2);
        const mat = new THREE.MeshBasicMaterial({color:0x63c98a});
        const mesh = new THREE.Mesh(geo, mat);
        const startPos = state.pos.clone(); startPos.y += 1.0;
        mesh.position.copy(startPos);
        mesh.rotation.y = Math.atan2(dir.x, dir.z);
        scene.add(mesh);
        projectiles.push({mesh, dir, speed:22, life:1.8, dmg});
      }, i*90);
    });
  }

  // archer: 爆弾投げ - a wide-area bomb lobbed in front, exploding on landing
  function castBombThrow(dmg, fwd){
    const targetPos = state.pos.clone().addScaledVector(fwd, 6);
    const bombMat = new THREE.MeshStandardMaterial({color:0x2a2a28, roughness:0.6});
    const bomb = new THREE.Mesh(new THREE.SphereGeometry(0.3,10,10), bombMat);
    const startPos = state.pos.clone(); startPos.y += 1.2;
    bomb.position.copy(startPos);
    scene.add(bomb);
    const flightTime = 450;
    const t0 = performance.now();
    function arc(){
      const t = Math.min(1, (performance.now()-t0)/flightTime);
      bomb.position.lerpVectors(startPos, targetPos, t);
      bomb.position.y = startPos.y + Math.sin(t*Math.PI)*2.2;
      if(t<1){ requestAnimationFrame(arc); }
      else {
        scene.remove(bomb);
        const radius = 5;
        sfx('groundBurst');   // the same earth-breaking hit as the ground split
        spawnScorch(targetPos, radius, 0x1a120a, 8);
        spawnUltimateVFX(targetPos.clone(), {radius, vfxColor:0xe8d38a});
        enemies.forEach(en=>{
          if(en.dead || en.dormant) return;
          if(!isBossAccessible(en)) return;
          if(en.group.position.distanceTo(targetPos) <= radius) dealDamageToEnemy(en, dmg, false);
        });
      }
    }
    arc();
  }

  /* mage: 護りの魔球 - two orbs hover at the player's front sides. Each
     auto-charges into any enemy that gets close and explodes; taking a hit
     while orbs remain consumes one to negate the damage entirely.

     **現在この関数を呼ぶ経路は無い**(WORK 3 で Skill 2 の座を観測の灯へ
     譲ったため)。消していないのは、将来また使う可能性があるのと、
     被弾側の tryConsumeOrbShield() が20箇所の被ダメージ経路から
     呼ばれている共有処理で、そちらは空配列に対して false を返すだけで
     安全に動いているから(WORK 8 で参照を確認済み)。 */
  function castOrbGuard(){
    const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    [-1, 1].forEach(side=>{
      const orbMat = new THREE.MeshStandardMaterial({color:0x9a6ae0, emissive:0x8a5ad0, emissiveIntensity:0.7, roughness:0.3});
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22,10,10), orbMat);
      // pooled via takeLight (see its comment), not a child of the mesh -
      // this orb hangs around and gets consumed/thrown far more than a
      // regular shot, so a raw per-cast light here was another source of
      // the same shader-recompile stutter
      const glow = takeLight(0x9a6ae0, 0.5, 4);
      const spawnPos = state.pos.clone().addScaledVector(right, side*0.9).addScaledVector(fwd, 0.8);
      spawnPos.y = state.pos.y + 1.3;   // relative: the floor is not always y=0
      mesh.position.copy(spawnPos);
      glow.position.copy(mesh.position);
      scene.add(mesh);
      state.mageOrbs.push({mesh, light: glow, side, target:null, charging:false});
    });
  }

  function updateMageOrbs(dt){
    if(state.mageOrbs.length===0) return;
    const right = new THREE.Vector3(Math.cos(state.facing),0,-Math.sin(state.facing));
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    for(let i=state.mageOrbs.length-1;i>=0;i--){
      const orb = state.mageOrbs[i];
      if(!orb.charging){
        // hover near the player's front sides
        const hoverPos = state.pos.clone()
          .addScaledVector(right, orb.side*0.9)
          .addScaledVector(fwd, 0.8);
        hoverPos.y = state.pos.y + 1.3;
        orb.mesh.position.lerp(hoverPos, 0.15);
        orb.light.position.copy(orb.mesh.position);
        // look for a nearby enemy to lock onto
        let nearest = null, nearestD = 3;   // was 6 - locked on from much too far
        enemies.forEach(en=>{
          if(en.dead || en.dormant) return;
          if(!isBossAccessible(en)) return;
          const d = orb.mesh.position.distanceTo(en.group.position);
          if(d < nearestD){ nearestD = d; nearest = en; }
        });
        if(nearest){ orb.charging = true; orb.target = nearest; }
      } else {
        if(!orb.target || orb.target.dead){
          scene.remove(orb.mesh);
          giveLight(orb.light);
          state.mageOrbs.splice(i,1);
          continue;
        }
        orb.mesh.position.lerp(orb.target.group.position, 0.12);  // was 0.35 - closed distance far too fast
        orb.light.position.copy(orb.mesh.position);
        if(orb.mesh.position.distanceTo(orb.target.group.position) < 1){
          const dmg = Math.round(state.classDef.atk*1.4) + Math.round(Math.random()*5);
          dealDamageToEnemy(orb.target, dmg, false);
          spawnUltimateVFX(orb.mesh.position.clone(), {radius:2.2, vfxColor:0x9a6ae0});
          scene.remove(orb.mesh);
          giveLight(orb.light);
          state.mageOrbs.splice(i,1);
        }
      }
    }
  }

  /* =========================================================
     幻影歩法(魔法使いの Skill 1、WORK 4 / MAGE-001)

     いた場所に自分の輪郭を残して退く。敵は幻影のほうへ向かうが、
     **命中判定はプレイヤーの座標のまま**なので、敵は幻影に向かって
     攻撃して自然に空振りする ―― 「デコイが攻撃を受け止める」処理を
     新設していないのはそのため。

     誰がどれくらい釣られるかは敵ごとに違う(core/decoy.js の DECOY_PULL)。
     全員が必ず釣られるようにすると、幻影歩法が必須の攻略法になってしまう。

     見た目は buildPlayer() を使わない ―― player と playerMixerParts は
     連結スコープの共有変数で、2回目の buildPlayer() はプレイヤー本体の
     リグ参照を壊す(ARCHITECTURE.md)。薄い輪郭で足りる。
  ========================================================= */
  function spawnPhantomDecoy(x, z){
    const color = (state.classDef && state.classDef.trim) || 0x9fd8ff;
    const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.42, depthWrite:false});
    const g = new THREE.Group();
    /* 大きさはプレイヤーの見た目に寄せる ―― 小さいと「置いた印」に見えて
       しまい、敵がそれを人影と取り違えている画に読めない */
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.6, 10), mat);
    body.position.y = 0.80;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), mat);
    head.position.y = 1.78;
    g.add(head);
    g.position.set(x, 0, z);
    g.rotation.y = state.facing;
    scene.add(g);
    state.decoys.push({x, z, group:g, mat, life:PROVISIONAL_PHANTOM_LIFE_SEC,
                       maxLife:PROVISIONAL_PHANTOM_LIFE_SEC, kind:'phantom'});
    // 足元の水面が応える(村では波紋、それ以外では何も起きない)
    if(currentWorldKey === 'duskvillage' && typeof spawnDuskRipple === 'function'){
      spawnDuskRipple(x, z, 0.9);
    }
    sfx('dodge');
  }

  function updatePhantomDecoys(dt){
    if(!state.decoys || !state.decoys.length) return;
    for(let i=state.decoys.length-1;i>=0;i--){
      const d = state.decoys[i];
      const step = stepDecoyLife(d, dt);
      d.life = step.life;
      // 消える間際に薄くなる。残り時間が読めるので、引きつけが切れる瞬間が分かる
      const k = d.maxLife > 0 ? d.life / d.maxLife : 0;
      d.mat.opacity = 0.42 * Math.min(1, k * 2.2);
      if(step.expired){
        scene.remove(d.group);
        state.decoys.splice(i, 1);
      }
    }
  }

  function clearPhantomDecoys(){
    if(!state.decoys) { state.decoys = []; return; }
    state.decoys.forEach(d=> scene.remove(d.group));
    state.decoys = [];
  }

  /* 観測の灯(魔法使いの Skill 2、WORK 3 / DEC-001)

     魔法使いの戦い方は「敵の状態を観察し、行動を誘導し、有利な距離を作る」
     こと。このスキルはその観察の側を助ける ―― 一定時間 state.observeLightT
     を立てるだけで、実際に何が見やすくなるかは敵の側が決める
     (水鏡の影なら波紋の間隔・向き直り・予兆の差が広がる。
     core/mirror-shade.js と updateMirrorShadeAI を参照)。

     **答えは表示しない。** 本体に印を付ける・色を変える・名前を出すといった
     ことは一切しない。灯りが無くても同じ差は観察できるので、他職でも同じ敵を
     攻略できる ―― 魔法使いは「観察しやすい」だけ。

     属性は持たない(そもそもこのゲームに属性は無い)。ダメージも無い。 */
  function castObserveLight(){
    state.observeLightT = OBSERVE_LIGHT_SEC;
    sfx('chime');
    spawnToast('🔍 灯りを掲げた ―― 周りの動きがよく見える');
    spawnObserveLightVFX();
  }

  // 掲げた灯りそのもの。プレイヤーの頭上に短く留まる静かな光
  function spawnObserveLightVFX(){
    spawnObservePulse();
    if(combatVfx){ const _p = state.pos.clone(); _p.y += 2.0; combatVfx.elementBurst(_p, 'light', 0.9, 0.7); }
    const mat = new THREE.MeshBasicMaterial({color:OBSERVE_CUE.color, transparent:true, opacity:0.5, depthWrite:false});
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), mat);
    mesh.position.copy(state.pos); mesh.position.y += 2.0;
    scene.add(mesh);
    const glow = takeLight(0xbfe6ff, 1.1, OBSERVE_RADIUS);
    glow.position.copy(mesh.position);
    let elapsed = 0, last = performance.now();
    const life = OBSERVE_LIGHT_SEC * 1000;
    function tick(){
      const now = performance.now();
      if(!state.paused && !state.dialogueActive) elapsed += now - last;
      last = now;
      const t = Math.min(1, elapsed / life);
      if(state.started){
        mesh.position.copy(state.pos); mesh.position.y += 2.0 + Math.sin(elapsed*0.004)*0.08;
        glow.position.copy(mesh.position);
      }
      // 最後の1/4で静かに落ちる ―― 切れる瞬間が分かるように(怪異の頭上の粒も同じ式。core/observe-light-cues.js)
      const fade = t < 0.75 ? 1 : (1 - (t-0.75)/0.25);
      mat.opacity = 0.5 * fade;
      glow.intensity = 1.1 * fade;
      if(t < 1 && state.started){ requestAnimationFrame(tick); }
      else { scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); giveLight(glow); }
    }
    tick();
  }

  /* 届く範囲の輪(CH1-DUSK-IMMERSION C)。掲げた瞬間、足元から半径 OBSERVE_RADIUS まで
     淡い寒色の輪が一度だけ広がって消える ―― どこまで灯りが届いたかを見せる。
     敵の予兆の輪(暖色・その場で満ちる)とは、色と動き(広がって消える)で分ける */
  function spawnObservePulse(){
    const mat = new THREE.MeshBasicMaterial({color:OBSERVE_CUE.color, transparent:true, opacity:OBSERVE_CUE.pulseOpacity,
      depthWrite:false, side:THREE.DoubleSide});
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), mat);
    ring.rotation.x = -Math.PI/2;
    /* 床の高さ + 0.05(村の部屋の床は 0.08 で不透明。床より下だと見えない。floorYForMarks)。
       村の予兆の輪(床 + 0.06 = 0.14)より下に置き、
       先に描く ―― 敵の予兆を隠さない */
    const gy = floorYForMarks(state.pos.x, state.pos.z, state.pos.y || 0);
    ring.position.set(state.pos.x, gy + OBSERVE_CUE.pulseLift, state.pos.z);
    ring.renderOrder = -1;
    ring.userData.noOutline = true;
    scene.add(ring);
    const cx = state.pos.x, cz = state.pos.z;
    let elapsed = 0, last = performance.now();
    function tick(){
      const now = performance.now();
      if(!state.paused) elapsed += (now - last) / 1000;
      last = now;
      const p = observePulse(elapsed, OBSERVE_RADIUS);
      ring.scale.setScalar(p.radius);
      ring.position.x = cx; ring.position.z = cz;
      mat.opacity = p.opacity;
      if(!p.done && state.started) requestAnimationFrame(tick);
      else { scene.remove(ring); ring.geometry.dispose(); mat.dispose(); }
    }
    tick();
  }

  // returns true if a hit was absorbed by a mage orb (damage should not apply)
  // (護りの魔球は WORK 3 で Skill 2 の座を観測の灯へ譲ったので、現在この
  //  配列を積む経路は無い。空配列に対しては false を返すだけなので、
  //  各被弾経路の呼び出しはそのままで安全 ―― 将来また使う可能性があるため
  //  実装ごと残してある)
  function tryConsumeOrbShield(){
    if(state.mageOrbs.length===0) return false;
    const orb = state.mageOrbs.shift();
    scene.remove(orb.mesh);
    giveLight(orb.light);
    spawnToast('🔮 魔球が身代わりになった!');
    return true;
  }

  /* =========================================================
     RESOURCE COSTS (MP for the mage, SP/stamina for everyone else)
     Actions are now gated on actually having the resource, so skills
     can't be spammed and potions have a reason to exist.
  ========================================================= */
  // Only skill 1, skill 2 and dodge draw on the bar. Basic attacks and the
  // ultimate are free (the ultimate is gated by its long cooldown instead).
  const RESOURCE_COSTS = {
    warrior: {attack:0, skill:11, skill2:13, ult:0},
    rogue:   {attack:0, skill:10, skill2:12, ult:0},
    mage:    {attack:0, skill:15, skill2:17, ult:0},
    archer:  {attack:0, skill:11, skill2:13, ult:0},
  };
  const REGEN_MULT = { warrior:4.0, rogue:4.4, mage:2.0, archer:4.8 };

  function resCost(kind){
    const t = RESOURCE_COSTS[state.classDef && state.classDef.key] || RESOURCE_COSTS.warrior;
    return t[kind] || 0;
  }
  function hasRes(kind){ return state.mp >= resCost(kind); }
  function spendRes(kind){ state.mp = Math.max(0, state.mp - resCost(kind)); }
  function warnNoRes(){
    const label = (state.classDef && state.classDef.resourceLabel) || 'MP';
    spawnToast(`⚠ ${label}が足りない!`);
  }


  /* =========================================================
     AIMED ULTIMATE  (mage)

     Holding the button opens an aiming state: a marker sits on the floor at
     the impact point and the character turns with it, so the meteor is
     placed rather than simply fired down whatever direction the stick
     happened to be pointing at the instant of the press. Range creeps out
     while the button is held, which gives the hold something to do beyond
     waiting.
  ========================================================= */
  let ultMarker = null;
  function ensureUltMarker(color){
    if(ultMarker){ ultMarker.visible = true; return ultMarker; }
    const g = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.85,
                                                 side:THREE.DoubleSide, depthWrite:false,
                                                 // pull it towards the camera in depth so a
                                                 // coplanar floor cannot win the test
                                                 polygonOffset:true, polygonOffsetFactor:-4,
                                                 polygonOffsetUnits:-4});
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.10, 40), ringMat);
    outer.rotation.x = -Math.PI/2;
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.20, 0.30, 24), ringMat);
    inner.rotation.x = -Math.PI/2;
    g.add(outer, inner);
    // cross hairs, so the centre is readable against a busy floor
    for(let i=0;i<4;i++){
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.5), ringMat);
      bar.rotation.x = -Math.PI/2;
      bar.rotation.z = i*Math.PI/2;
      bar.position.set(Math.sin(i*Math.PI/2)*0.62, 0, Math.cos(i*Math.PI/2)*0.62);
      g.add(bar);
    }
    const beam = new THREE.PointLight(color, 1.6, 8);
    beam.position.y = 1.2;
    g.add(beam);
    g.renderOrder = 3;
    ultMarker = g;
    scene.add(g);
    return g;
  }
  function hideUltMarker(){ if(ultMarker) ultMarker.visible = false; hideBowUltLine(); }

  // how far into the channel we are, 0..1
  function ultAimRatio(){
    const ult = state.classDef.ult;
    return Math.min(1, state.ultAimT / (ult.aimMax || 2.2));
  }
  function ultAimPoint(){
    const ult = state.classDef.ult;
    const fwd = new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing));
    const p = state.pos.clone().addScaledVector(fwd, ult.aimDist || 6.5);
    /* The marker used to sit at the player's own floor height. Aim at a step,
       a dais or any raised platform and the ring ends up buried inside it -
       which is exactly the "床によっては見えない" case. Sample the floor at
       the point being aimed at instead, from above so a platform underfoot
       still counts. */
    p.y = currentWorldKey === 'road2' ? castFloorY(p.x, p.z) : Math.max(state.pos.y, floorHeightAt(p.x, p.z, state.pos.y + 3));
    return p;
  }
  function ultAimRadius(){
    const ult = state.classDef.ult;
    return (ult.radius || 3.6) * rankArea('ult') * (1 + (ult.aimRadiusMul - 1) * ultAimRatio());
  }

  function beginUltAim(){
    // no point opening a channel with nothing to feed it
    if(state.mp < (state.classDef.ult.aimMpPerSec || 0) * 0.35){ sfx('deny'); return; }
    state.ultAiming = true;
    state.ultAimT = 0;
    BOWU.on = !!state.classDef.ult.drawShot;
    if(BOWU.on){ beginBowUlt(); return; }   // 弓師系: 引き絞り(23-bow-ult.js)
    ensureUltMarker(state.classDef.ult.vfxColor);
    sfx('castAim');
  }
  function cancelUltAim(){ hawkUltCancel(); state.ultAiming = false; hideUltMarker(); }
  // 引いている途中で武器を持ち替え、必殺技の種類(引き絞り / 照準)が変わった
  function ultAimSwapped(){ return BOWU.on !== !!state.classDef.ult.drawShot; }
  function updateUltAim(dt){
    if(!state.ultAiming) return;
    // an interruption drops the aim without burning the cooldown
    if(state.paused || state.dialogueActive || state.dodging || state.paralyzed || !state.started || ultAimSwapped()){
      cancelUltAim(); return;
    }
    const ult = state.classDef.ult;
    if(ult.drawShot){ updateBowUlt(dt); return; }
    // the channel burns MP for as long as it is held; running dry releases it
    const cost = (ult.aimMpPerSec || 0) * dt;
    if(state.mp < cost){
      state.mp = 0;
      releaseUltAim();
      return;
    }
    state.mp -= cost;

    state.ultAimT += dt;
    const p = ultAimPoint();
    const m = ensureUltMarker(ult.vfxColor);
    m.position.copy(p);
    m.position.y = p.y + 0.14;   // clear of floor decals and their z-fighting
    m.quaternion.identity(); tiltToGround(m, p.x, p.z);
    const pulse = 1 + Math.sin(performance.now()*0.006)*0.05;
    m.scale.setScalar(ultAimRadius() * pulse);
    // the marker brightens as the charge builds, so the growth is readable
    m.children.forEach(ch=>{
      if(ch.material) ch.material.opacity = 0.55 + 0.4*ultAimRatio();
      if(ch.isPointLight) ch.intensity = 1.2 + 1.6*ultAimRatio();
    });
    if(state.ultAimT > 0.2 && Math.floor(state.ultAimT*4) !== Math.floor((state.ultAimT-dt)*4)) sfx('castAim');
  }
  function releaseUltAim(){
    if(!state.ultAiming) return;
    if(ultAimSwapped()){ cancelUltAim(); return; }
    if(BOWU.on){ releaseBowUlt(); return; }
    const target = ultAimPoint();
    const charge = ultAimRatio();
    state.ultAiming = false;
    hideUltMarker();
    fireUltimate(target, charge);
  }

  /* =========================================================
     SWEEPING ULTIMATE  (archer)

     Eight arrows appearing at once read as a single burst. This turns on the
     spot instead, loosing as it goes, and each enemy is struck at the moment
     the sweep crosses their bearing - so the damage is identical to the old
     instant version but arrives in the order the shots are actually fired.
  ========================================================= */
  function updateUltSweep(dt){
    const S = state.ultSweep;
    if(!S) return;
    const TAU = Math.PI*2;
    const prev = S.t;
    S.t = Math.min(S.dur, S.t + dt);
    // Everything is measured as a turn from the starting facing, in 0..2π.
    // The previous version unwrapped absolute bearings with a one-directional
    // `while (bearing < a0) bearing += 2π`, which silently gave up whenever
    // state.facing had drifted more than a full turn away from atan2's range -
    // and state.facing accumulates without ever being wrapped, so after enough
    // turning in play the sweep stopped connecting with anything.
    const p0 = (prev / S.dur) * TAU;
    const p1 = (S.t  / S.dur) * TAU;

    // loose an arrow every so many degrees of turn
    const step = TAU / S.arrows;
    while(S.next <= p1){
      spawnSweepArrow(S.start + S.next, S.radius, S.color);
      if(S.next > p0) sfx('bowVolley');
      S.next += step;
    }

    // and strike whatever the sweep has just passed over
    enemies.forEach(en=>{
      if(en.dead || en.dormant || S.hit.has(en)) return;
      if(!isBossAccessible(en)) return;
      if(en.group.position.distanceTo(state.pos) > S.radius) return;
      const bearing = Math.atan2(en.group.position.x - state.pos.x,
                                 en.group.position.z - state.pos.z);
      const rel = ((bearing - S.start) % TAU + TAU) % TAU;   // 0..2π, always
      if(rel >= p0 && rel <= p1){
        S.hit.add(en);
        dealDamageToEnemy(en, S.dmg(), false);
      }
    });

    if(S.t >= S.dur) state.ultSweep = null;
  }

  function spawnSweepArrow(angle, radius, color){
    const geo = new THREE.ConeGeometry(0.08, 0.5, 6);
    geo.rotateX(Math.PI/2);
    const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.9});
    const arrow = new THREE.Mesh(geo, mat);
    const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const origin = state.pos.clone(); origin.y += 1.0;
    arrow.position.copy(origin);
    arrow.rotation.y = angle;
    scene.add(arrow);
    const start = performance.now(), dur = 340;
    (function tick(){
      const t = Math.min(1, (performance.now()-start)/dur);
      arrow.position.copy(origin).addScaledVector(dir, t*radius);
      mat.opacity = 0.9*(1-t);
      if(t < 1) requestAnimationFrame(tick);
      else { scene.remove(arrow); geo.dispose(); mat.dispose(); }
    })();
  }

  // pressing the button: an aimed ultimate opens the marker, everything else
  // fires straight away
  function tryUltimate(){
    BOWU.held = true;
    if(!state.started||state.paused||state.dialogueActive||state.dodging||state.paralyzed) return;
    if(state.executeT > 0) return;   // 処刑の再生中は他の行動を受け付けない(資料10章)
    if(blockedInAir('ULTIMATE')) return;
    if(!ultReady() || state.ultAiming) return;
    if(gateOnWeaponDrawn('ult')) return;      // 抜刀待ち(仕様 6)
    if(state.classDef.ult.aimed){ beginUltAim(); return; }
    fireUltimate(null);
  }
  // releasing it: only an aimed ultimate cares
  function releaseUltimate(){ BOWU.held = false; releaseUltAim(); }

  function fireUltimate(aimTarget, charge){
    if(!ultReady()) return;
    const ult = state.classDef.ult;
    charge = charge || 0;
    // a held channel buys area and damage, not range
    const chargeArea = 1 + ((ult.aimRadiusMul || 1) - 1) * charge;
    const chargeDmg  = 1 + ((ult.aimDmgMul || 1) - 1) * charge;
    const ultDmgMul  = rankDmg('ult') * (1 + (legacyGrowth() ? state.skills.ultUp : 0)*0.10) * chargeDmg;   // パッシブ「必殺の奥義」は第一章(本編)では数えない(WORK 12.1)
    const ultAreaMul = rankArea('ult') * chargeArea;
    state.ultGauge = 0;
    state.ultLockT = 1.5;   // 理論上の即時連続発動を防ぐ保険的な最短ロックアウト
    triggerBossSkills('onUltCast');
    /* 再生するクリップは ultClipName()(05-rendering-rig.js)が決める:
       サブ武器の型 → 上位職の専用の型 → クラスの 'ult' の優先順。 */
    const clipName = ultClipName(ult);
    state.swinging = true; beginMove(clipName, 'ult');
    if(sequenceLocks.length) tryStrikeBell(state.pos);
    state.swingLockFacing = state.facing;

    /* 一撃が届く瞬間まで、ダメージ・VFX・SE・画面の閃光を保留する。

       通常攻撃は core/swing-timing.js が「判定・SE・見た目」を1点へ
       揃えているが、必殺技はその対象外で、入力した瞬間に全部が出て
       モーションだけが後から振られていた。予備動作が大きい技ほどズレが
       目立ち、剣士の渾身の斬撃は剣が当たりに行くより 0.3 秒早く敵が
       吹き飛んでいた。

       入力レスポンス(ゲージ消費・ロックアウト・モーション開始)は
       今までどおり即座に走らせ、解決だけを遅らせる ―― 押した手応えは
       変えずに、見た目と結果の時刻だけを合わせる。 */
    const resolve = ()=> resolveUltimate(ult, aimTarget, ultDmgMul, ultAreaMul);
    const delay = ultImpactDelay(clipName, state.swingDur);
    if(delay > 0){
      // 遅延には上限があるので、長く溜める技ほど「クリップの接触フレーム」より
      // 早く当たることになる。applyCombatPose がこの比率でクリップの進み方を
      // 折り曲げ、刃が届く絵をちょうどこの瞬間へ持ってくる
      state.ultHitFrac = state.swingDur > 0 ? delay / state.swingDur : 0;
      state.pendingUlt = {t: delay, fire: resolve};
      return;
    }
    resolve();
  }

  /* 保留した必殺技の解決。updatePlayer(13-update-loop.js)から毎フレーム。
     updatePendingSwing / updateUltBurst と同じ理由・同じ条件で打ち切る。 */
  function updatePendingUlt(dt){
    const pu = state.pendingUlt;
    if(!pu) return;
    if(!state.started || state.dialogueActive){ state.pendingUlt = null; return; }
    pu.t -= dt;
    if(pu.t > 0) return;
    state.pendingUlt = null;
    pu.fire();
  }

  /* =========================================================
     EXECUTION ―― 崩した敵を決めに行く(Phase 4)

     既存のものを作り直していない。体幹を削る/崩す(triggerKnockdown)も、
     処刑の所作・SE・カメラ(core/execution.js の EXECUTION_STYLE)も、
     ダメージを通す経路(dealDamageToEnemy)も元からある。ここが足すのは
     「崩れた敵へ、プレイヤーが自分の意思で決めに行く入力」1つだけ。

     それまでの処刑は dealDamageToEnemy の中で条件(HP10%以下 + コンボの
     フィニッシュ段)が揃ったときに勝手に乗る倍率で、押した覚えの無いまま
     決まっていた。体幹を崩したこととも繋がっていない。窓・入力・専用の型を
     足して、「崩した → 今だ → 押す → 決まる」を1本の因果にする。

     ■ フィニッシャーの型
     新しいキーフレームは起こさない。その職の**必殺技の型**をそのまま
     流用する(資料11章)。必殺技の型は8職ぶん既に描き分けられていて、
     接触フレーム(core/ult-clips.js の ULT_IMPACT_FRAC)まで定義済み ――
     剣士は踏み込んで振り下ろし、盗賊は低く沈んで一息に、魔法使いは
     掲げてから振り下ろし、弓師は引き絞って放つ。資料12章が求める
     職ごとの見え方と、そのまま一致する。通常攻撃(basic/basic2)とは
     長さも軌道も明確に違うので、見間違えようがない。
     音と衝撃だけは処刑専用のもの(EXECUTION_STYLE)を鳴らすので、
     必殺技とも手応えが分かれる。
  ========================================================= */
  function executionClipName(){
    const lib = CLIPS[rigKeyOf(state.classDef)];
    const jobClip = JOB_ULT_CLIP[state.job];
    if(jobClip && lib && lib[jobClip]) return jobClip;   // 上位職の専用の型
    return (lib && lib.ult) ? 'ult' : 'basic';
  }

  /* 窓が開いている敵を {en, 距離, 正面からの角度} に均す。
     選ぶ規則そのものは core/break-window.js の pickExecutionTarget()
     ―― THREE をあちらへ持ち込まないための分担で、ここは座標を測るだけ。 */
  function executionCandidates(){
    const out = [];
    if(!state.classDef) return out;
    enemies.forEach(en=>{
      if(!isExecutable(en)) return;
      if(!isBossAccessible(en)) return;
      const dx = en.group.position.x - state.pos.x;
      const dz = en.group.position.z - state.pos.z;
      const d = Math.sqrt(dx*dx + dz*dz);
      out.push({
        en,
        // 間合いは既存の近接判定と同じく「敵の表面」基準で測る
        dist: Math.max(0, d - (en.hitRadius || 0)),
        angle: normalizeAngle(Math.atan2(dx, dz) - state.facing),
      });
    });
    return out;
  }

  // 今この瞬間に決められる敵(居なければ null)。HUD の表示もこれを見る
  function currentExecutionTarget(){
    if(!canTryExecution()) return null;
    return pickExecutionTarget(executionCandidates(), {
      range: executionRange(state.classDef && state.classDef.key,
        state.classDef && state.classDef.range === 'melee' ? (state.classDef.meleeRange || 2.6) * attackRangeMul() : 0),
      aim: EXECUTION_AIM_ANGLE,
    });
  }

  function canTryExecution(){
    if(!state.started || state.paused || state.dialogueActive) return false;
    if(state.activeOverlay && state.activeOverlay !== 'none') return false;
    if(state.executeT > 0) return false;          // 既に決めに行っている
    if(state.dodging || !state.grounded) return false;
    /* 通常攻撃の「振っている最中」は止めない。

       実機で分かったこと: 窓が開くのは体幹を削り切った瞬間 ―― つまり
       プレイヤーが攻撃を押しっぱなしにしている真っ最中で、state.swinging は
       ほぼ常に真になっている。ここで弾くと、資料18章の「通常攻撃 →
       Break → EXECUTE 表示 → 入力」がそもそも成立しない(実際、
       プロンプトが一度も出なかった)。

       振りかけの通常攻撃は処刑で打ち切る ―― そのぶんの一撃は失うが、
       決めに行ったのだからそれでよい。打ち切りの後始末は tryExecution()。

       一方、溜め・必殺技の構え・必殺技の再生中は割り込ませない。
       どれもゲージやスタミナを既に握っていて、途中で消すと
       「押した資源が消えた」になるため。 */
    if(state.skillCharging || state.ultAiming || state.skillAnim) return false;
    if(state.pendingUlt) return false;
    return true;
  }

  /* 入力の入口。成立したら true を返す ―― interact() が
     「処刑が出たなら扉は開けない」を判断するために使う。 */
  function tryExecution(){
    const target = currentExecutionTarget();
    if(!target) return false;
    /* 多重発火の最終防壁。窓を閉じてから何をするかを決めるので、
       同じフレームに2回呼ばれても2回目は false で弾かれる
       (core/break-window.js の consumeExecutionWindow) */
    if(!consumeExecutionWindow(target)) return false;

    state.executeTarget = target;
    /* 振りかけの通常攻撃を打ち切る。保留していたダメージ(戦騎士の
       Hitタイミング同期)と保留SEを捨てるだけで、既に当たった分は
       そのまま ―― 処刑が二重に当たることはない */
    state.pendingSwing = null;
    state.pendingMoveSfx = null;
    // 決める相手を必ず正面に置く(背中を向けたまま処刑しない)
    const dx = target.group.position.x - state.pos.x;
    const dz = target.group.position.z - state.pos.z;
    if(dx*dx + dz*dz > 0.0001) state.facing = Math.atan2(dx, dz);

    const clip = executionClipName();
    state.swinging = true;
    beginMove(clip);          // SE は接触の瞬間に処刑専用のものを鳴らす
    state.swingLockFacing = state.facing;
    /* 決めている間は通常の攻撃・スキル・必殺技・回避を受け付けない
       (資料10章「Execution中に通常攻撃が重複発火しないこと」)。
       クリップ長 + 余韻。CDも同じ長さだけ伸ばして、クリップが終わった
       瞬間に通常攻撃が飛び出さないようにする */
    state.executeT = state.swingDur + 0.12;
    state.attackCD = Math.max(state.attackCD || 0, state.executeT);
    state.comboWindowT = 0; state.comboStage = 0;   // 通常コンボとは独立

    /* 一撃が届く瞬間まで、ダメージと演出を保留する。必殺技
       (pendingUlt)と同じ仕組みで、applyCombatPose が ultHitFrac を
       見てクリップの進み方を折り曲げ、見た目の接触と結果を重ねる */
    playFinish('execute', target);
    const base = (state.classDef.atk || 1) + Math.round(Math.random()*4);
    const delay = ultImpactDelay(clip, state.swingDur);
    state.ultHitFrac = state.swingDur > 0 ? delay / state.swingDur : 0;
    const fire = ()=> resolveExecution(target, base);
    if(delay > 0) state.pendingExecution = {t: delay, fire};
    else fire();
    emitArenaFeedback('EXECUTION', executionStyle(state.classDef.key, state.job).label);
    return true;
  }

  function resolveExecution(en, base){
    endExecution(en);
    if(state.executeTarget === en) state.executeTarget = null;
    if(!en || en.dead || en.dormant) return;   // 決めに行く間に倒れた/消えた
    /* 演出(火花・カメラ・閃光・SE・トースト・必殺ゲージ)は
       dealDamageToEnemy の処刑分岐がそのまま鳴らす ―― 既存の
       EXECUTION_STYLE をここで二重に鳴らさない */
    dealDamageToEnemy(en, base, false, {execution:true, isFinish:true, ultGauge:6});
  }

  function updatePendingExecution(dt){
    if(state.executeT > 0){
      state.executeT = Math.max(0, state.executeT - dt);
      if(state.executeT === 0 && state.executeTarget){
        endExecution(state.executeTarget);
        state.executeTarget = null;
      }
    }
    const pe = state.pendingExecution;
    if(!pe) return;
    if(!state.started || state.dialogueActive){
      // ダンジョンを出た/会話に入った ―― 保留を捨て、敵側の印も戻す
      state.pendingExecution = null;
      if(state.executeTarget) endExecution(state.executeTarget);
      state.executeTarget = null;
      state.executeT = 0;
      return;
    }
    pe.t -= dt;
    if(pe.t > 0) return;
    state.pendingExecution = null;
    pe.fire();
  }

  function resolveUltimate(ult, aimTarget, ultDmgMul, ultAreaMul){
    /* 必殺技の瞬間だけ、通常攻撃よりはっきり分かる光とカメラを出す。
       通常ヒット(hitStop 0.016 / shake 0.06)→ 必殺技 → 処刑、という
       順に強くなる階層を作るのが狙いで、常時派手にはしない。 */
    flashScreen();
    addShake(ULT_IMPACT_SHAKE);
    hitStop(ULT_IMPACT_HITSTOP, {force:true, max:ULT_IMPACT_HITSTOP_MAX});
    playFinish('ult', aimTarget && aimTarget.group ? aimTarget : null);

    const fwd = new THREE.Vector3(Math.sin(state.swingLockFacing),0,Math.cos(state.swingLockFacing));

    if(ult.drawShot){ launchBowUlt(ult, (aimTarget && aimTarget.charge) || 0, ultDmgMul, ultAreaMul); return; }

    if(ult.radial){
      const radius = (ult.radius || 7.5) * ultAreaMul;
      const dmgFn = ()=> Math.round(state.classDef.atk * ult.mult * ultDmgMul) + Math.round(Math.random()*8);
      if(ult.sweep){
        // turn on the spot and loose as the sweep comes round
        state.skillAnim = {type:'spin', t:0, duration: ult.sweepDur || 0.85};
        // 旋回の基準は入力時に固定した向き。updatePlayer の回転
        // (swingLockFacing + spinT*2π)と同じ値を使わないと、
        // 振り抜くあいだに向きが少し動いた分だけ矢の向きがずれる
        state.ultSweep = {t:0, dur: ult.sweepDur || 0.85, start: state.swingLockFacing,
                          next: 0, arrows: ult.sweepArrows || 22,
                          radius, color: ult.vfxColor, hit: new Set(), dmg: dmgFn};
        return;
      }
      spawnRadialArrowsVFX(radius, ult);
      enemies.forEach(en=>{
        if(en.dead || en.dormant) return;
        if(!isBossAccessible(en)) return;
        if(en.group.position.distanceTo(state.pos) <= radius) dealDamageToEnemy(en, dmgFn(), false);
      });
      return;
    }

    // 踏み込む距離。槍のように「突き抜ける」武器は ult.reach で前へ伸ばす
    const reach = ult.reach != null ? ult.reach
                                    : (state.classDef.range==='melee' ? 1.6 : 6.5);
    const center = aimTarget ? aimTarget.clone()
                             : state.pos.clone().addScaledVector(fwd, reach);
    // the aimed version already carries the floor height it was placed on
    if(!aimTarget) center.y = currentWorldKey === 'road2' ? castFloorY(center.x, center.z) : floorHeightAt(center.x, center.z, state.pos.y + 3) || state.pos.y;

    const ultRadius = ult.radius * ultAreaMul;
    spawnScorch(center, ultRadius, 0x1a1208, 9);

    /* 多段の必殺技(刀の二段・魔法の剣の三連)。総ダメージは1発ぶんを
       分割するので、段数を増やしてもDPSは変わらない ―― 変わるのは
       「畳み掛けている」手触りだけ。判定そのものは単発と同じコードを
       そのまま繰り返す(新しい当たり判定の形は増やさない方針)。 */
    const hits = Math.max(1, Math.round(ult.hits || 1));
    const perHit = 1 / hits;
    // 影の旅人: 範囲のまわりから複数の巨大な影の手が一斉に襲いかかる(見た目だけ。DEC-034)
    if(isWandererStyle()) spawnWandererUltHands(center, ultRadius);
    // 属性の見た目(EFFECT-REBUILD-001。見た目だけ。範囲は ultRadius のまま)
    const ultEl = setSkillVfxElement('ult', 1.4);
    if(ultEl && ultEl !== 'physical') spawnSkillAreaVfx(center, ultRadius, ultEl);
    const applyUltHit = ()=>{
      spawnUltimateVFX(center, Object.assign({}, ult, {radius:ultRadius}));
      enemies.forEach(en=>{
        if(en.dead || en.dormant) return;
        if(!isBossAccessible(en)) return;
        const d = en.group.position.distanceTo(center);
        if(d <= ultRadius){
          let dmg = Math.round(state.classDef.atk * ult.mult * ultDmgMul * perHit) + Math.round(Math.random()*8);
          // 処刑人の一撃: 残りHPが閾値を下回っている敵に超過ダメージを与える
          if(ult.executeMul && en.hpMax>0 && (en.hp/en.hpMax) < (ult.executeThreshold||0.3)){
            dmg = Math.round(dmg * ult.executeMul);
          }
          dealDamageToEnemy(en, dmg, false);
        }
      });
    };
    applyUltHit();
    if(hits > 1){
      const interval = ult.hitInterval || 0.14;
      state.ultBurst = {left: hits - 1, t: interval, interval, fire: applyUltHit};
    }
  }

  /* 多段必殺技の残りの段。updatePlayer(13-update-loop.js)から毎フレーム。
     updatePendingSwing / updatePendingMoveSfx と同じ理由・同じ条件で
     打ち切る ―― ダイアログへ入った後に「もう存在しない斬撃」だけが
     後から当たるのを防ぐ。 */
  function updateUltBurst(dt){
    const b = state.ultBurst;
    if(!b) return;
    if(!state.started || state.dialogueActive){ state.ultBurst = null; return; }
    b.t -= dt;
    if(b.t > 0) return;
    b.t = b.interval;
    b.left--;
    b.fire();
    if(b.left <= 0) state.ultBurst = null;
  }

  function spawnRadialArrowsVFX(radius, ult){
    const count = ult.arrowCount || 8;
    const arrows = [];
    for(let i=0;i<count;i++){
      const angle = (i/count) * Math.PI*2;
      const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const geo = radialArrowGeo();   // 共有(毎回作って捨てずに残していた。EFFECT-REBUILD-001)
      const mat = new THREE.MeshBasicMaterial({color:ult.vfxColor, transparent:true, opacity:0.9});
      const arrow = new THREE.Mesh(geo, mat);
      arrow.position.copy(state.pos); arrow.position.y = state.pos.y + 1.0;
      arrow.rotation.y = angle;
      scene.add(arrow);
      arrows.push({mesh:arrow, mat, dir});
    }
    const startT = performance.now();
    const duration = 380;
    function tick(){
      const t = Math.min(1, (performance.now()-startT)/duration);
      arrows.forEach(a=>{
        a.mesh.position.copy(state.pos);
        a.mesh.position.y = state.pos.y + 1.0;
        a.mesh.position.addScaledVector(a.dir, t*radius);
        a.mat.opacity = 0.9*(1-t);
      });
      if(t<1){ requestAnimationFrame(tick); }
      else { arrows.forEach(a=>{ scene.remove(a.mesh); a.mat.dispose(); }); }
    }
    tick();
  }
  let _radialArrowGeo = null;
  function radialArrowGeo(){
    if(!_radialArrowGeo){
      _radialArrowGeo = new THREE.ConeGeometry(0.08, 0.5, 6);
      _radialArrowGeo.rotateX(Math.PI/2); // bake the cone to point along local +Z
    }
    return _radialArrowGeo;
  }
  let _ultRingGeo = null;

  function spawnUltimateVFX(center, ult){
    const ringMat = new THREE.MeshBasicMaterial({color:ult.vfxColor, transparent:true, opacity:0.85, side:THREE.DoubleSide});
    if(!_ultRingGeo) _ultRingGeo = new THREE.RingGeometry(0.1,0.4,32);   // 共有(毎回の生成・未解放をやめた)
    const ring = new THREE.Mesh(_ultRingGeo, ringMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.copy(center); ring.position.y = center.y + 0.18;   // just above the room floor
    tiltToGround(ring, center.x, center.z);
    scene.add(ring);

    // 修正案3: 毎回new THREE.PointLight()していたため、必殺技/ボスの
    // フェイズ移行/レベルアップ演出のたびにライト数がプールの想定ピークを
    // 超え、シェーダ再コンパイルによる一瞬のカクツキが起きていた
    // (画質「標準」以上でシェーダ数・解像度が増えるほど体感しやすい)。
    // takeLight()/giveLight()のプールに乗せて使い回す
    const glow = takeLight(ult.vfxColor, 3, ult.radius*2.2);
    glow.position.copy(center); glow.position.y = center.y + 1.2;

    let elapsed = 0, last = performance.now();
    const duration = 550;
    function tick(){
      const now = performance.now();
      // advance on game time, not wall-clock: a menu or dialogue should stop
      // the shockwave mid-flight rather than let it finish out of sight
      if(!state.paused && !state.dialogueActive) elapsed += now - last;
      last = now;
      const t = Math.min(1, elapsed/duration);
      const scale = 0.4 + t*ult.radius*2.2;
      ring.scale.set(scale, scale, scale);
      ringMat.opacity = 0.85*(1-t);
      glow.intensity = 3*(1-t);
      if(t<1){ requestAnimationFrame(tick); }
      else { scene.remove(ring); ringMat.dispose(); giveLight(glow); }
    }
    tick();
  }

  function flashScreen(){
    const el = document.getElementById('screen-flash');
    el.classList.remove('flash');
    void el.offsetWidth; // restart animation
    el.classList.add('flash');
  }

  /* Damage numbers used to build and destroy a DOM node per hit, several a
     second in a busy fight. They are pooled now, and the projection uses one
     scratch vector instead of cloning. */
  const _scratchVec = new THREE.Vector3();
  const dmgPool = [];
  // isIncoming: this hit landed ON the player, not one the player (or their
  // companion) dealt. Both used to render in the same gold, so in a busy
  // fight the only way to tell "I hit them" from "they hit me" apart was the
  // popup's screen position - easy to lose track of mid-dodge. Incoming hits
  // now get their own red tone and a leading "-", independent of isCrit/isAlly.
  function spawnDamagePopup(worldPos, amount, isAlly, isCrit, isIncoming){
    // 受けた一撃の形(EFFECT-REBUILD-001)。数字が画面の外でも、体に当たった衝撃は出す
    if(isIncoming) spawnIncomingVfx(amount);
    _scratchVec.set(worldPos.x, worldPos.y + 2.1, worldPos.z);
    _scratchVec.project(camera);
    if(_scratchVec.z > 1) return;                 // behind the camera
    const x = (_scratchVec.x*0.5+0.5)*gameView().w;
    const y = (-_scratchVec.y*0.5+0.5)*gameView().h;
    let el = dmgPool.pop();
    if(!el){
      el = document.createElement('div');
      document.getElementById('hud').appendChild(el);
    }
    el.className = 'dmg-pop' + (isCrit ? ' crit' : '') + (isIncoming ? ' incoming' : '');
    el.style.color = (!isIncoming && isAlly) ? '#9fe8ff' : '';
    el.style.left = x+'px'; el.style.top = y+'px';
    el.style.display = '';
    el.textContent = (isIncoming ? '-' : '') + amount + (isCrit ? '!' : '');
    // Restarting the animation used to read offsetWidth, which forces a
    // synchronous layout of the whole HUD on every hit. Clearing the
    // animation and setting it again on the next frame does the same job
    // without stalling the frame we are in the middle of drawing.
    el.classList.remove('dmg-pop-run');
    el.style.animation = 'none';
    requestAnimationFrame(()=>{
      el.style.animation = '';
      el.classList.add('dmg-pop-run');
      // 片づけは表示を始めてから数える。出した時から数えると、1 コマが 0.82 秒を超えた時に、表示の前に片づけられて
      // 次の数字に使い回され、受けた数字が一度も出なかった
      setTimeout(()=>{
        el.classList.remove('dmg-pop-run');
        el.style.display = 'none';
        if(dmgPool.length < 40) dmgPool.push(el);
      }, 820);
    });
  }

  function spawnPickupPopup(loot, amount){
    const vec = state.pos.clone(); vec.y += 1.9;
    vec.project(camera);
    const x = (vec.x*0.5+0.5)*gameView().w;
    const y = (-vec.y*0.5+0.5)*gameView().h;
    const el = document.createElement('div');
    el.className = 'item-pop';
    el.style.left = x+'px'; el.style.top = y+'px';
    el.style.color = '#'+loot.color.toString(16).padStart(6,'0');
    el.textContent = amount && amount>1 ? `${loot.icon} ${loot.name} ×${amount}` : `${loot.icon} ${loot.name}`;
    document.getElementById('hud').appendChild(el);
    setTimeout(()=>el.remove(), 1150);
  }

  /* 通知(UI-VISUAL-001。分類・優先度・寿命の表は core/notice-rules.js)。
     画面中央はプレイヤー・敵・攻撃の予兆のために空ける。spawnToast は種類ごとに一つの表示先へ出す
     (UI-002-D の HD-D17: 同じ情報を二か所へ出さない):
       上の帯(#notice-band) … 危険・物語・出現・節目。左上のパネルとミニマップの間、ボスバー・制限時間の下。
                              同時に 3 件まで。強い通知ほど上。満ちていれば弱い通知を押し出し、押し出せなければ短く待つ
       頭の上               … 自分の行動の結果(技・パリィ・ジャストドッジ)。小さく、すぐ消える
       操作ボタンのそば      … 入力を受け付けなかった理由。一件だけ(新しい理由で置き換える)
     同じ文言が出ている間に同じ通知が来たら、積まずに「×n」にまとめて寿命を延ばす。
     上の帯とログに出た物はメニューの「記録」に残る(noticeHistory。消えても後で読める)。
     要素はどれも .item-pop.is-toast(見た目のプレートと、テストの観測を UI-002-H のまま使う)
       spawnLog   … 左下ログ(6.5 秒・最大 6 行)。獲得・売買・鑑定・使用の結果、探索・物語の
                    描写、システムの記録 ―― 続けて出やすく、文が長く、読み返せる方がよいもの */
  const TOAST_LIFE_MS = NOTICE_KINDS.deny.lifeMs;   // 入力の理由(UI-002-H H-D2 の 1.7 秒)
  let noticeTop = [];          // 上の帯に出ている通知 {el, text, kind, priority, born, count, timer}
  let noticeQueue = [];        // 上の帯の待ち行列 {text, color, kind, at}
  let noticeBottom = null;     // 下の帯の通知
  const noticeActor = [];      // 頭の上の通知
  const noticeRecent = new Map();   // 消えたばかりの出現通知(text → 消えた時刻)
  const noticeHistory = [];    // メニューの「記録」: 上の帯の物(新しい順)
  const noticeLogHistory = []; // メニューの「記録」: ログの物(新しい順。上の帯の物を押し出さないよう別に数える)
  let noticeBandEl = null;
  let noticeTopMax = NOTICE_TOP_MAX;
  function noticeBand(){
    if(!noticeBandEl){
      noticeBandEl = document.createElement('div');
      noticeBandEl.id = 'notice-band';
      document.getElementById('hud').appendChild(noticeBandEl);
    }
    return noticeBandEl;
  }
  function recordNotice(text, kind){
    const list = kind === 'log' ? noticeLogHistory : noticeHistory;
    list.unshift({text, kind, at:Date.now()});
    const max = kind === 'log' ? NOTICE_LOG_HISTORY_MAX : NOTICE_HISTORY_MAX;
    if(list.length > max) list.length = max;
  }
  function noticeEl(text, color, kind, lifeMs){
    const el = document.createElement('div');
    el.className = 'item-pop is-toast notice-' + kind;
    el.style.color = color || '';
    el.style.animationDuration = lifeMs + 'ms';
    el.dataset.text = text;
    el.textContent = text;
    return el;
  }
  // 同じ通知をまとめる: 「×n」を付け、アニメーションと寿命を最初からやり直す
  function noticeBump(n, lifeMs, onEnd){
    n.count++;
    n.el.textContent = n.text + '  ×' + n.count;
    n.el.style.animation = 'none';
    void n.el.offsetWidth;
    n.el.style.animation = '';
    n.el.style.animationDuration = lifeMs + 'ms';
    clearTimeout(n.timer);
    n.timer = setTimeout(onEnd, lifeMs);
  }
  /* 上の帯の位置: 左右は左上のパネルとミニマップの間(CSS)、上はボスバー・制限時間の下(見えている時だけ) */
  function layoutNoticeBand(){
    const band = noticeBand();
    let top = 0;
    // ボスバーは「出ている」印(.show。透明度は 0.35 秒かけて上がるので見ない)、制限時間は display で判断する
    const bar = document.getElementById('boss-bar-wrap'), timer = document.getElementById('scenario-timer');
    [[bar, bar && bar.classList.contains('show')], [timer, timer && getComputedStyle(timer).display !== 'none']].forEach(([e, on])=>{
      if(!on) return;
      const r = e.getBoundingClientRect();
      if(r.width > 0 && r.height > 0) top = Math.max(top, r.bottom);
    });
    band.style.setProperty('--notice-under', top > 0 ? (top + 6) + 'px' : '');
    /* 背の低い画面(iPhone の横持ち): 出す数を 2 件に減らす(帯が画面の中ほどへ下りないように)。
       ボスバー・制限時間に押し下げられて左上のパネルより下へ来た時は、帯を左へ広げる(ログの右から) */
    const short = window.innerHeight <= 500;
    const panel = document.querySelector('.hud-topleft');
    const low = top > 0 && short && (!panel || top > panel.getBoundingClientRect().bottom);
    band.classList.toggle('is-low', low);
    /* ボス戦(ボスバーの下へ下がった時)は 1 件(ボスの動きを隠さない)。強い通知が押し出して出る */
    const barOn = !!(bar && bar.classList.contains('show'));
    noticeTopMax = !short ? NOTICE_TOP_MAX : barOn ? 1 : NOTICE_TOP_MAX - 1;
    while(noticeTop.length > noticeTopMax){
      const out = noticeTop.slice().sort(noticeOrder).pop();   // 一番弱い通知を外す(記録には残っている)
      clearTimeout(out.timer); out.el.remove(); noticeTop = noticeTop.filter(x=> x !== out);
    }
    /* 強いほど上。並べ替えは flex の order で(要素を付け直すと、同じ通知が「新しく出た」ように見える ――
       DOM の追加を数える観測や読み上げが二重になる) */
    noticeTop.sort(noticeOrder).forEach((n, i)=>{ n.el.style.order = i; if(n.el.parentNode !== band) band.appendChild(n.el); });
  }
  /* ボスバー・制限時間が出入りした時(14-hud-boot.js / 12-progression-ui.js から)。通知が出ている時だけ並べ直す */
  function noticeHudChanged(){ if(noticeTop.length) layoutNoticeBand(); }
  function removeTopNotice(n){
    clearTimeout(n.timer);
    n.el.remove();
    noticeTop = noticeTop.filter(x=> x !== n);
    if(noticeRepeatSuppressed(n.text)) noticeRecent.set(n.text, performance.now());
    // 空いた所へ、待っていた通知(古すぎない物)を入れる
    const now = performance.now();
    noticeQueue = noticeQueue.filter(q=> now - q.at < NOTICE_QUEUE_STALE_MS);
    if(noticeQueue.length && noticeTop.length < noticeTopMax){
      noticeQueue.sort((a, b)=> noticeSpec(a.kind).priority - noticeSpec(b.kind).priority || a.at - b.at);
      const q = noticeQueue.shift();
      if(!noticeTop.some(n=> n.text === q.text)) showTopNotice(q.text, q.color, q.kind);
    }
    layoutNoticeBand();
  }
  function showTopNotice(text, color, kind){
    const spec = noticeSpec(kind);
    const n = {text, kind, priority:spec.priority, born:performance.now(), count:1, el:noticeEl(text, color, kind, spec.lifeMs)};
    noticeTop.push(n);
    n.timer = setTimeout(()=> removeTopNotice(n), spec.lifeMs);
    layoutNoticeBand();
  }
  // 待ち行列は NOTICE_QUEUE_MAX まで。あふれたら一番弱い(同じなら一番古い)物を捨てる
  function trimNoticeQueue(){
    while(noticeQueue.length > NOTICE_QUEUE_MAX){
      let worst = 0;
      noticeQueue.forEach((q, i)=>{
        const a = noticeSpec(q.kind).priority, b = noticeSpec(noticeQueue[worst].kind).priority;
        if(a > b || a === b && q.at < noticeQueue[worst].at) worst = i;
      });
      noticeQueue.splice(worst, 1);
    }
  }
  function spawnTopNotice(text, color, kind){
    const spec = noticeSpec(kind);
    const same = noticeTop.find(n=> n.text === text);
    if(same){ noticeBump(same, spec.lifeMs, ()=> removeTopNotice(same)); return; }
    // 同じ敵が繰り返す気配(瞬間移動・分身・号笛など)は、消えた直後に同じ物が来ても続けて出さない
    const gone = noticeRecent.get(text);
    if(gone != null && performance.now() - gone < NOTICE_REPEAT_MS && noticeRepeatSuppressed(text)) return;
    const queued = noticeQueue.some(q=> q.text === text);
    if(!queued) recordNotice(text, kind);   // 待っている間の繰り返しは記録を増やさない
    layoutNoticeBand();   // ボスバー・制限時間の出入りで、帯の位置と出せる数が変わる
    const adm = noticeAdmit(noticeTop.map(n=> ({priority:n.priority, born:n.born})), spec.priority, noticeTopMax);
    // 待っていた同じ通知が、空いた所へ直接出る時は、待ち行列から外す(後で二重に出ない)
    if(queued && adm.action !== 'queue') noticeQueue = noticeQueue.filter(q=> q.text !== text);
    if(adm.action === 'queue'){
      if(!queued) noticeQueue.push({text, color, kind, at:performance.now()});
      trimNoticeQueue();
      return;
    }
    if(adm.action === 'replace'){
      // 押し出された弱い通知は、まだ新しければ待ち行列へ戻す(強い通知が消えた後に出る)
      const out = noticeTop[adm.index];
      const lifeLeft = noticeSpec(out.kind).lifeMs - (performance.now() - out.born);
      clearTimeout(out.timer); out.el.remove();
      noticeTop = noticeTop.filter(x=> x !== out);
      if(lifeLeft > 600 && !noticeQueue.some(q=> q.text === out.text)){
        noticeQueue.push({text:out.text, color:out.el.style.color, kind:out.kind, at:performance.now()});
        trimNoticeQueue();
      }
    }
    showTopNotice(text, color, kind);
  }
  function spawnBottomNotice(text, color){
    const life = NOTICE_KINDS.deny.lifeMs;
    if(noticeBottom && noticeBottom.text === text){ noticeBump(noticeBottom, life, endBottom(noticeBottom)); return; }
    if(noticeBottom){ clearTimeout(noticeBottom.timer); noticeBottom.el.remove(); }
    const n = {text, kind:'deny', count:1, el:noticeEl(text, color, 'deny', life)};
    n.el.classList.add('notice-bottom');
    document.getElementById('hud').appendChild(n.el);
    n.timer = setTimeout(endBottom(n), life);
    noticeBottom = n;
    // 背の低い画面では 1 行に収める。切れて読めない部分がある時だけ、全文を「記録」へ残す(情報を失わない)
    // 同じ理由を続けて押した時は、記録を増やさない(上の帯の危険・物語の記録を押し出さない)
    if(n.el.scrollWidth > n.el.clientWidth + 1 && !(noticeHistory[0] && noticeHistory[0].text === text)) recordNotice(text, 'deny');
  }
  function endBottom(n){ return ()=>{ n.el.remove(); if(noticeBottom === n) noticeBottom = null; }; }
  // 頭の上: プレイヤーの頭の少し上(拾った物の表示 spawnPickupPopup と同じ投影)。同じ文言は一つにまとめる
  function spawnActorNotice(text, color){
    const life = NOTICE_KINDS.feedback.lifeMs;
    const same = noticeActor.find(n=> n.text === text);
    if(same){ noticeBump(same, life, ()=> endActor(same)); return; }
    const vec = state.pos.clone(); vec.y += 2.5;
    vec.project(camera);
    const n = {text, kind:'feedback', count:1, el:noticeEl(text, color, 'feedback', life)};
    n.el.classList.add('notice-actor');
    n.el.style.left = ((vec.x*0.5+0.5)*gameView().w) + 'px';
    n.el.style.top = ((-vec.y*0.5+0.5)*gameView().h - 22 * noticeActor.length) + 'px';
    document.getElementById('hud').appendChild(n.el);
    noticeActor.push(n);
    n.timer = setTimeout(()=> endActor(n), life);
  }
  function endActor(n){ n.el.remove(); const i = noticeActor.indexOf(n); if(i >= 0) noticeActor.splice(i, 1); }
  /* 戦闘・危険・出現などの通知。kind を省くと文言から分類する(core/notice-rules.js の classifyNotice) */
  function spawnToast(text, color, kind){
    kind = NOTICE_KINDS[kind] ? kind : classifyNotice(text);
    const zone = noticeSpec(kind).zone;
    if(zone === 'bottom') spawnBottomNotice(text, color);
    else if(zone === 'actor') spawnActorNotice(text, color);
    else spawnTopNotice(text, color, kind);
  }
  let msgLogEl = null;
  const MSG_LOG_MAX = 6;
  function pushMsgLog(text, color){
    if(!msgLogEl){
      msgLogEl = document.createElement('div');
      msgLogEl.id = 'msg-log';
      document.getElementById('hud').appendChild(msgLogEl);
    }
    const line = document.createElement('div');
    line.className = 'msg-log-line';
    if(color) line.style.color = color;
    line.textContent = text;
    msgLogEl.appendChild(line);
    setTimeout(()=>{ if(line.parentNode) line.parentNode.removeChild(line); }, 6500);
    while(msgLogEl.children.length > MSG_LOG_MAX){
      msgLogEl.removeChild(msgLogEl.firstChild);
    }
  }
  function spawnLog(text, color){
    pushMsgLog(text, color);
    recordNotice(text, 'log');
  }

  /* =========================================================
