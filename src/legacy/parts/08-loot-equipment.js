// ドロップ・装備・特殊効果・宝箱・コンパニオン
// (08-loot-equipment.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     LOOT / ITEM DROPS
  ========================================================= */
  const LOOT_TABLE = [
    {type:'gold',   name:'金貨',       icon:'🪙', color:0xdfc255, weight:40, amountMin:6, amountMax:14},
    {type:'shard',  name:'武具の欠片', icon:'🔩', color:0xb0a08a, weight:22, amountMin:1,  amountMax:2},
    {type:'gem',    name:'魔宝石',     icon:'💎', color:0x6fd1e6, weight:16, amountMin:1,  amountMax:2},
    {type:'potion', name:'薬草',       icon:'🧪', color:0x6ec96e, weight:14, amountMin:1,  amountMax:1},
    {type:'mppotion', name:'魔力の雫', icon:'🔷', color:0x6f9fd1, weight:8,  amountMin:1,  amountMax:1},
  ];
  /* Herbs weigh a little more when the player is hurt. Deliberately small -
     10% - so it reads as luck rather than as the game handing out charity,
     but over a long fight it meaningfully softens a death spiral.
     The weighted-pick itself is src/core/loot-math.js's pickWeighted(),
     unit tested in tests/unit/loot-math.test.js - this just supplies the
     situational weight bump. */
  /* 武具の欠片(武具強化)と魔宝石(パッシブの強化)は、どちらも Chapter 1 の
     本編には無い仕組みの材料 ―― 本編では落とさない(WORK 12.1)。
     金貨・薬草・魔力の雫はそのまま */
  const LEGACY_LOOT_TYPES = ['shard', 'gem'];
  function pickLoot(){
    const hurt = state.maxHp > 0 && (state.hp / state.maxHp) < 0.35;
    const legacy = legacyGrowth();
    return pickWeighted(LOOT_TABLE, Math.random, l => {
      if(!legacy && LEGACY_LOOT_TYPES.indexOf(l.type) >= 0) return 0;
      return (hurt && l.type === 'potion') ? l.weight * 1.1 : l.weight;
    });
  }

  /* =========================================================
     EQUIPMENT: random drops from chests, boss loot, and strong
     enemies, ranging from the player's current level up to +4.
     Rare pieces come unidentified until appraised.
  ========================================================= */
  const GEAR_WEAPON_NAMES_BY_CLASS = {
    warrior: ['剣','大剣','戦斧'],
    rogue:   ['短剣','双剣','鉤爪'],
    mage:    ['杖','魔導書','法杖'],
    archer:  ['弓','長弓','弩'],
  };
  const GEAR_WEAPON_ICON_BY_CLASS = {
    warrior: '⚔️', rogue: '🗡️', mage: '🪄', archer: '🏹',
  };
  // 「もう一つのメイン武器」の名前プール。通常の武器ドロップに一定確率で
  // こちら側が選ばれ、weaponType 属性としてアイテムに刻まれる(装備すると
  // モーション・数値がまるごとその武器種のものに切り替わる)
  const GEAR_WEAPON_NAMES_ALT_BY_CLASS = {
    warrior: ['槍','長槍','戦槍'],
    rogue:   ['刀','太刀','業物'],
    mage:    ['魔剣','妖刀','霊剣'],
    archer:  ['弩弓','石弓','強弩'],
  };
  const GEAR_WEAPON_ICON_ALT_BY_CLASS = {
    warrior: '🔱', rogue: '⚔️', mage: '🗡️', archer: '🏹',
  };
  // 武器ドロップのうち、どのくらいの割合で「もう一つの武器種」側が出るか
  const ALT_WEAPON_DROP_CHANCE = 0.35;
  // armour names per class per slot, so a mage never finds plate greaves
  const GEAR_UPPER_BY_CLASS = {
    warrior: ['胸当て','重鎧','鋼の胴当て'],
    rogue:   ['革の胴着','軽装の胸当て','忍びの上衣'],
    mage:    ['魔道のローブ','術士の上衣','星詠みの外套'],
    archer:  ['狩人の胴衣','軽鎧','革のベスト'],
  };
  const GEAR_LOWER_BY_CLASS = {
    warrior: ['具足','鋼の脛当て','重脚甲'],
    rogue:   ['革の脚衣','忍びの袴','軽脚甲'],
    mage:    ['魔道の裾衣','術士の袴','星詠みの裳'],
    archer:  ['狩人の脚衣','革の脛当て','旅装の袴'],
  };
  const GEAR_SLOT_ICON = { weapon:null, upper:'🎽', lower:'👖' };
  const GEAR_PREFIX_NORMAL = ['頑丈な','鍛えられた','熟練の','旅人の'];
  const GEAR_PREFIX_RARE = ['古の','秘めし','伝説の','忘却の'];

  /* =========================================================
     特殊効果武器(装備特殊効果システム)
     職業ごとに1本ずつ。ステータスは通常のレア武器と同程度だが、
     戦い方そのものを変える固有効果を1つ持つ。名前はひらがな・
     カタカナ中心で、漢字は1〜2文字までに抑えている。
  ========================================================= */
  const SPECIAL_WEAPONS = {
    warrior: {id:'chizome', name:'ちぞめの大剣', icon:'🩸',
      effect:'lowhp_atk', desc:'HPが30%以下になると攻撃力+40%。回避攻撃が瞬間移動斬りになる'},
    rogue:   {id:'kagenui', name:'かげぬいの小刀', icon:'🌑',
      effect:'dodge_crit', desc:'回避した直後の一撃は必ずクリティカル。コンボ3段目が突進攻撃になる'},
    mage:    {id:'kaijin',  name:'かいじんの杖', icon:'🔥',
      effect:'burn_on_hit', desc:'命中した敵を燃焼状態にする。通常攻撃が常に敵を貫通する'},
    archer:  {id:'hayate',  name:'はやての弓', icon:'💨',
      effect:'ranged_bonus', desc:'離れた敵を狙うほどダメージ+25%。回避攻撃が3方向に分裂する'},
  };
  function hasSpecialWeapon(id){
    return state.equipmentInventory.some(it=>it.specialId===id);
  }
  // 通常のレア武器と同じ土台を使い、名前と固有効果だけ差し替える。
  // 既に持っている特殊武器はもう出てこない(重複所持しても意味がないため)
  function rollSpecialWeapon(baseLevel){
    const clsKey = (state.classDef && state.classDef.key) || 'warrior';
    const def = SPECIAL_WEAPONS[clsKey];
    if(!def || hasSpecialWeapon(def.id)) return null;
    const item = rollEquipment(baseLevel, 1.0, 'weapon');
    item.name = def.name;
    item.icon = def.icon;
    item.specialId = def.id;
    item.specialDesc = def.desc;
    item.rarity = 'special';
    item.identified = false;   // 未鑑定のまま出す。正体が分かる瞬間を残すため
    // 特殊武器の固有アクション(瞬間移動斬り・3段目突進 等)はnative武器種の
    // コンボ構造に紐付けて調整済みのため、武器種は常にnativeに固定する
    item.weaponType = WEAPON_TYPES[clsKey].native.key;
    return item;
  }

  // Each boss drops one signature piece. The slot is rolled fresh every kill,
  // so farming the same boss is how you complete its set.
  const BOSS_SIGNATURE_GEAR = {
    mansionBoss:    {prefix:'館主の',   icon:'🕯️', atkMul:1.35, hpMul:1.35},
    ghostCaptain:   {prefix:'帰港を望む船長の', icon:'🧭', atkMul:1.45, hpMul:1.45},
    waterwayTurtle: {prefix:'水路の主の', icon:'⚡', atkMul:1.60, hpMul:1.60},
    templeGuardian: {prefix:'守護神像の', icon:'🏛️', atkMul:1.52, hpMul:1.52},
    conservatoryBloom: {prefix:'母樹の', icon:'🌿', atkMul:1.68, hpMul:1.68},
    towerWarden: {prefix:'時喰らいの', icon:'🕰️', atkMul:1.34, hpMul:1.34},
    duskEcho: {prefix:'村の残響の', icon:'🏮', atkMul:1.75, hpMul:1.75},
  };
  function rollBossSignatureGear(bossKey, baseLevel){
    const sig = BOSS_SIGNATURE_GEAR[bossKey];
    if(!sig) return rollEquipment(baseLevel, 0.5);
    const slots = ['weapon','upper','lower'];
    const slot = slots[Math.floor(Math.random()*slots.length)];
    const item = rollEquipment(baseLevel, 1.0, slot); // always rare-tier rolls
    item.name = sig.prefix + item.name.replace(/^(古の|秘めし|伝説の|忘却の)/, '');
    item.icon = sig.icon;
    item.atkBonus = Math.round(item.atkBonus * sig.atkMul);
    item.hpBonus  = Math.round(item.hpBonus  * sig.hpMul);
    item.rarity = 'rare';
    item.identified = false;   // still needs the blacksmith
    item.signature = bossKey;
    return item;
  }

  function rollEquipment(baseLevel, rareChance, forcedSlot){
    const itemLevel = baseLevel + Math.floor(Math.random()*5); // +0..+4
    const isRare = Math.random() < (rareChance!=null ? rareChance : 0.22);
    const slots = ['weapon','upper','lower'];
    const slot = forcedSlot || slots[Math.floor(Math.random()*slots.length)];
    const clsKey = (state.classDef && state.classDef.key) || 'warrior';
    // 武器スロットは一定確率で「もう一つの武器種」側が出る。weaponType を
    // アイテムに刻んでおき、装備した瞬間にモーション・数値が丸ごと切り替わる
    // (2武器切り替え: メイン/サブの区別はなく、どちらも対等なメイン武器)
    const useAltWeapon = slot==='weapon' && Math.random() < ALT_WEAPON_DROP_CHANCE;
    const weaponType = slot==='weapon'
      ? (useAltWeapon ? WEAPON_TYPES[clsKey].alt.key : WEAPON_TYPES[clsKey].native.key)
      : null;
    const pools = {
      weapon: useAltWeapon ? GEAR_WEAPON_NAMES_ALT_BY_CLASS : GEAR_WEAPON_NAMES_BY_CLASS,
      upper:  GEAR_UPPER_BY_CLASS,
      lower:  GEAR_LOWER_BY_CLASS,
    }[slot];
    const namePool = pools[clsKey] || pools.warrior;
    const baseName = namePool[Math.floor(Math.random()*namePool.length)];
    const prefixPool = isRare ? GEAR_PREFIX_RARE : GEAR_PREFIX_NORMAL;
    const prefix = prefixPool[Math.floor(Math.random()*prefixPool.length)];
    // weapons lead on attack, armour on HP - lower body a bit lighter than
    // upper. Formula lives in src/core/loot-math.js's equipmentStatBonus(),
    // unit tested in tests/unit/loot-math.test.js.
    const {atkBonus, hpBonus} = equipmentStatBonus(slot, itemLevel, isRare);
    const weaponIconPool = useAltWeapon ? GEAR_WEAPON_ICON_ALT_BY_CLASS : GEAR_WEAPON_ICON_BY_CLASS;
    return {
      id: 'eq_'+Date.now()+'_'+Math.floor(Math.random()*100000),
      slot, itemLevel, weaponType,
      name: prefix+baseName,
      icon: slot==='weapon' ? (weaponIconPool[clsKey]||'⚔️') : GEAR_SLOT_ICON[slot],
      atkBonus, hpBonus,
      rarity: isRare ? 'rare' : 'normal',
      identified: !isRare
    };
  }

  // every character starts with a plain, identified set in all three slots -
  // gives the equipment screen meaning from turn one and a baseline to
  // measure drops against
  function grantStarterGear(){
    const clsKey = (state.classDef && state.classDef.key) || 'warrior';
    const starters = {
      weapon: {warrior:'古びた剣', rogue:'古びた短剣', mage:'古びた杖', archer:'古びた弓'},
      upper:  {warrior:'擦り切れた胸当て', rogue:'擦り切れた胴着', mage:'擦り切れたローブ', archer:'擦り切れた胴衣'},
      lower:  {warrior:'擦り切れた具足', rogue:'擦り切れた脚衣', mage:'擦り切れた裾衣', archer:'擦り切れた脚衣'},
    };
    const stats = { weapon:{atk:2,hp:0}, upper:{atk:0,hp:5}, lower:{atk:0,hp:3} };
    ['weapon','upper','lower'].forEach(slot=>{
      const item = {
        id:'starter_'+slot,
        slot, itemLevel:1,
        weaponType: slot==='weapon' ? WEAPON_TYPES[clsKey].native.key : null,
        name: starters[slot][clsKey] || starters[slot].warrior,
        icon: slot==='weapon' ? (GEAR_WEAPON_ICON_BY_CLASS[clsKey]||'⚔️') : GEAR_SLOT_ICON[slot],
        atkBonus: stats[slot].atk, hpBonus: stats[slot].hp,
        rarity:'normal', identified:true, starter:true
      };
      state.equipmentInventory.push(item);
      state.equipped[slot] = item;
    });
  }

  function addEquipmentItem(item){
    state.equipmentInventory.push(item);
    spawnLog(item.identified ? `${item.icon} ${item.name} を手に入れた!` : '❓ 未鑑定の装備を手に入れた!');
  }

  // 装備が出る抽選に当たった時、さらに小さな確率で職業固有の特殊武器に差し替える。
  // maybeDropEquipmentAt(物理ドロップ)とmaybeGrantEquipmentInstant(即時付与)の
  // 両方から呼ぶ共通の抽選部分だけを切り出してある
  function rollDropEquipment(rareChance){
    // rollSpecialWeapon()はその職業の固有武器を既に持っていると null を返す
    // (hasSpecialWeapon参照)。一度手に入れた後は永久にこの分岐に来る可能性が
    // あるため、nullならではrollEquipment()に必ずフォールバックする。
    // 以前はここでnullをそのまま返してしまい、identified/itemLevel等が
    // 欠けた壊れたアイテムが持ち物に紛れ込むバグがあった
    if(Math.random() < 0.10){
      const special = rollSpecialWeapon(state.level);
      if(special) return special;
    }
    return rollEquipment(state.level, rareChance);
  }

  /* ランダムな装備ドロップ(未鑑定・Item Level・特殊武器・別武器種)は旧ハクスラ系。
     Chapter 1 の本編では落ちない(WORK 12.1) ―― 魔法使いの前に剣が落ちる、
     ということ自体を起こさない。テストモード(開発用)では従来どおり */
  function maybeDropEquipmentAt(pos, chance, rareChance){
    if(!legacyGrowth()) return;
    if(Math.random() > chance) return;
    const item = rollDropEquipment(rareChance);
    spawnItemDrop(pos, {
      type:'equipment',
      name: item.identified ? item.name : '未鑑定の装備',
      icon: item.identified ? item.icon : '❓',
      color: item.specialId ? 0xff9a4a : (item.rarity==='rare' ? 0xb08aff : 0xffd700),
      equipItem: item, amountMin:1, amountMax:1
    });
  }

  // 宝箱は開けた場でまとめて自動回収する(徒歩での拾い直しをさせない)ため、
  // 装備も物理ドロップではなく即時付与にする。敵撃破の装備ドロップは今まで
  // 通り物理ドロップのまま(そちらは意図的に手元で確認させたい)
  function maybeGrantEquipmentInstant(chance, rareChance){
    if(!legacyGrowth()) return;   // 宝箱の装備も同じ(WORK 12.1)
    if(Math.random() > chance) return;
    addEquipmentItem(rollDropEquipment(rareChance));
  }

  function identifyEquipment(item){
    // 鑑定は Chapter 1 に存在しない(UI-002-A WI-A3)。未鑑定品のデータは残す
    if(!legacyGrowth()) return false;
    const cost = 15 + item.itemLevel*3;
    if(state.inventory.gold < cost) return false;
    state.inventory.gold -= cost;
    item.identified = true;
    if(item.specialId){
      spawnLog(`⭐ ${item.icon} ${item.name} ―― ${item.specialDesc}`);
    } else {
      spawnLog(`✨ ${item.icon} ${item.name} と判明した!`);
    }
    return true;
  }

  // 一括鑑定: 未鑑定の装備をまとめて鑑定する。安い(=低レベル)ものから
  // 順に処理し、資金が尽きたところで打ち切る ―― 高額な1つで資金を
  // 使い切って残り全部が鑑定できない、という事故を避けるため。
  // 個別のトースト(spawnToast)は積み上げず、呼び出し側が結果を
  // まとめて1つのトーストで表示する
  function identifyAllEquipment(){
    if(!legacyGrowth()) return {total:0, count:0, spent:0};   // WI-A3: Chapter 1 に鑑定は無い
    const targets = state.equipmentInventory
      .filter(it=>!it.identified)
      .sort((a,b)=> a.itemLevel - b.itemLevel);
    let count = 0, spent = 0;
    targets.forEach(item=>{
      const cost = 15 + item.itemLevel*3;
      if(state.inventory.gold < cost) return;
      state.inventory.gold -= cost;
      item.identified = true;
      count++; spent += cost;
    });
    return {total:targets.length, count, spent};
  }

  // 未鑑定のまま売ると「実は特殊効果武器だった」を鑑定前に取り逃す事故に
  // つながるので、売却できるのは鑑定済み・かつ今装備していない品だけ。
  // 金額は src/core/loot-math.js の equipmentSellPrice() 参照
  function sellEquipment(item){
    if(!item.identified) return false;
    const equipped = ['weapon','upper','lower'].some(sl=> state.equipped[sl] && state.equipped[sl].id===item.id);
    if(equipped) return false;
    const idx = state.equipmentInventory.indexOf(item);
    if(idx < 0) return false;
    const price = equipmentSellPrice(item);
    state.equipmentInventory.splice(idx, 1);
    state.inventory.gold += price;
    spawnLog(`🪙 ${item.icon} ${item.name} を売却した (+${price})`);
    return true;
  }

  // まとめて売却: 特殊効果武器(specialId)は一つしかない上に見た目のオーラも
  // 付く思い入れの強い品なので誤って一括処理に巻き込まないよう対象から
  // 常に除外する。それ以外の鑑定済み・未装備の品だけをまとめて現金化する。
  // バグ修正: レベル未達でまだ装備できない上位装備(item.itemLevel >
  // state.level)も「未装備」というだけで一括売却に巻き込まれてしまい、
  // レベルが追いつくまで温存していた装備を誤って売ってしまう不具合が
  // あった。装備可能な品だけを対象にする(isSellableJunk()参照)
  function isSellableJunk(item){
    if(!item.identified || item.specialId) return false;
    if(!canEquipItem(item)) return false;
    return !['weapon','upper','lower'].some(sl=> state.equipped[sl] && state.equipped[sl].id===item.id);
  }
  function sellAllJunk(){
    const targets = state.equipmentInventory.filter(isSellableJunk);
    if(targets.length===0){ spawnToast('🪙 売却できる装備がない'); return; }
    const total = targets.reduce((s,it)=> s+equipmentSellPrice(it), 0);
    targets.forEach(item=>{
      const idx = state.equipmentInventory.indexOf(item);
      if(idx>=0) state.equipmentInventory.splice(idx,1);
    });
    state.inventory.gold += total;
    spawnLog(`🪙 装備${targets.length}個を売却した (+${total})`);
  }

  // 装備した武器の weaponType がそのままモーション・数値を決める
  // (2武器切り替え: メイン/サブの区別はなく、装備欄で選んだ方がそのまま
  // 「今の武器」になる)。武器スロット以外(上半身/下半身)は無関係
  /* 今の主人公が装備できるか(WORK 12.1)。武器はクラスの武器種だけ ――
     剣士=大剣 / 盗賊=双剣 / 魔法使い=杖 / 弓師=小弓。サブ武器は
     テストモード(開発用)だけ。Item Level の制限は旧ハクスラ系なので
     本編では見ない(本編にはレベルが無い) */
  function canEquipItem(item){
    if(!item) return false;
    if(legacyGrowth() && item.itemLevel > state.level) return false;
    if(item.slot !== 'weapon') return true;
    const kit = state.classDef ? state.classDef.key : kitKeyFor(selectedClass);
    return weaponUsableBy(kit, item.weaponType, WEAPON_TYPES, {allowAlt: legacyGrowth()});
  }

  function equipItem(item){
    if(!canEquipItem(item)){
      if(item && item.slot === 'weapon' && state.started) spawnToast(`${item.icon||'⚔️'} ${item.name} は今の主人公には扱えない`);
      return false;
    }
    const prevWeapon = state.equipped.weapon;
    state.equipped[item.slot] = item;
    let weaponTypeChanged = false;
    if(item.slot==='weapon' && state.classDef && item.weaponType){
      const wantAlt = item.weaponType === WEAPON_TYPES[state.classDef.key].alt.key;
      // 武器種(native/alt)が変わらなくても、特殊効果武器(ちぞめ等)を
      // 着脱したときは常時オーラの有無が変わるので見た目を作り直す
      weaponTypeChanged = wantAlt !== state.usingAltWeapon || item.specialId !== (prevWeapon && prevWeapon.specialId);
      state.usingAltWeapon = wantAlt;
    }
    recomputeStats();
    if(weaponTypeChanged){ swapPlayerWeaponVisual(); announceWeaponUlt(); }
    return true;
  }

  /* 武器を持ち替えたときに、その武器の必殺技を名乗る。
     サブ武器には専用の必殺技がある(WEAPON_ULT_BY_KEY、12-progression-ui.js)
     が、HUDのアイコンが黙って入れ替わるだけでは「今この必殺技を使いたい
     から武器を変更する」という判断材料にならない ―― 持ち替えた瞬間に
     何が撃てるようになったかを一行で伝える。recomputeStats() の後に
     呼ぶこと(state.classDef.ult はそこで入れ替わる)。 */
  function announceWeaponUlt(){
    const u = state.classDef && state.classDef.ult;
    if(!u || !state.started) return;
    spawnToast(`${u.icon} 必殺技「${u.name}」`);
  }

  function unequipSlot(slot){
    const prevWeapon = state.equipped.weapon;
    state.equipped[slot] = null;
    let weaponTypeChanged = false;
    if(slot==='weapon'){
      weaponTypeChanged = state.usingAltWeapon !== false || !!(prevWeapon && prevWeapon.specialId);
      state.usingAltWeapon = false;   // 武器を外すとnative武器種の構えに戻る
    }
    recomputeStats();
    if(weaponTypeChanged){ swapPlayerWeaponVisual(); announceWeaponUlt(); }
  }

  function spawnItemDrop(pos, forced){
    const loot = forced || pickLoot();
    const mat = new THREE.MeshStandardMaterial({color:loot.color, emissive:loot.color, emissiveIntensity:0.55, roughness:0.25, metalness:0.35});
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16,0), mat);
    // remember the floor this dropped on: on a stacked world the bob has to
    // hover above that storey, not above y=0
    const floorY = groundSlabs.length ? (groundYAt(pos.x, pos.z, pos.y) ?? 0) : 0;
    mesh.position.copy(pos); mesh.position.y = floorY + 0.5;
    mesh.castShadow = true;
    // プールから借りる(非必須演出なので、プールが空ならtryTakeLightがnullを
    // 返し光なしで続行する)。以前はここでnew THREE.PointLight()を直接
    // meshの子として都度生成していたため、弓師の「五月雨射ち」(五本の矢が
    // 別々の雑魚に同時ヒットしうる)のように複数体をまとめて倒すと、ドロップ
    // した分だけ動的ライト数が一気に跳ね上がり、全マテリアルのシェーダ
    // 再コンパイルが起きて1秒以上のカクツキになっていた
    // (spawnHitSpark/tryTakeLightの導入理由と同じ症状)。mesh の子にはせず
    // 借用中として別管理し、拾う/消える時に必ずgiveLightで返す
    const glow = tryTakeLight(loot.color, 0.5, 3);
    if(glow) glow.position.copy(mesh.position);
    scene.add(mesh);
    itemDrops.push({mesh, loot, light:glow, t:Math.random()*10, baseY:floorY});
  }

  function updateItemDrops(dt){
    for(let i=itemDrops.length-1;i>=0;i--){
      const d = itemDrops[i];
      d.t += dt;
      d.mesh.position.y = (d.baseY || 0) + 0.55 + Math.sin(d.t*2.4)*0.12;
      d.mesh.rotation.y += dt*1.6;
      if(d.light) d.light.position.copy(d.mesh.position);
      const dist = state.pos.distanceTo(d.mesh.position);
      if(dist < 1.15){
        addItem(d.loot);
        scene.remove(d.mesh);
        if(d.light) giveLight(d.light);
        itemDrops.splice(i,1); sfx('pickup');
      }
    }
  }

  // add a plain inventory item and keep its HUD chip in step
  // ゴールド獲得の唯一の入り口。ボス能力「船長の海図」(goldMul)をここで
  // 一括適用する(直接 state.inventory.gold += する箇所は無くしてある)
  function grantGold(amount){
    const mul = 1 + bossAbilityValue('goldMul');
    const final = Math.round(amount * mul);
    state.inventory.gold = (state.inventory.gold||0) + final;
    return final;
  }

  function grantItem(type, amount){
    /* 魔宝石・武具の欠片は Chapter 1 に存在しない素材(UI-002-A WI-A5)。
       本編では新しく増やさない ―― 旧セーブの所持数には触れない */
    if(!legacyGrowth() && LEGACY_LOOT_TYPES.indexOf(type) >= 0) return;
    state.inventory[type] = (state.inventory[type]||0) + amount;
    const chip = document.getElementById('loot-'+type);
    if(chip) chip.textContent = state.inventory[type];
  }

  function addItem(loot){
    if(!legacyGrowth() && LEGACY_LOOT_TYPES.indexOf(loot.type) >= 0) return;   // WI-A5(grantItem と同じ)
    if(loot.type==='equipment'){
      addEquipmentItem(loot.equipItem);
      spawnPickupPopup(loot, 1);
      return;
    }
    const min = loot.amountMin||1, max = loot.amountMax||1;
    const amount = min + Math.floor(Math.random()*(max-min+1));
    if(loot.type==='gold'){
      const final = grantGold(amount);
      const chip = document.getElementById('loot-gold');
      if(chip) chip.textContent = state.inventory.gold;
      spawnPickupPopup(loot, final);
      return;
    }
    state.inventory[loot.type] = (state.inventory[loot.type]||0) + amount;
    const chip = document.getElementById('loot-'+loot.type);
    if(chip) chip.textContent = state.inventory[loot.type];
    spawnPickupPopup(loot, amount);
  }

  function usePotion(){
    resumeAudioFromInput();   // ゲーム開始後は音の持ち主の調整を通す(14-hud-boot.js)
    if(!state.started || state.paused || state.dialogueActive) return;
    if(!state.inventory.potion || state.inventory.potion<=0){
      sfx('deny');
      spawnToast('🧪 薬草を持っていない……');
      return;
    }
    if(state.hp >= state.maxHp){
      spawnToast('❤️ HPは満タンだ');
      return;
    }
    noteLessonUse('potion');
    state.inventory.potion--;
    const chip = document.getElementById('loot-potion');
    if(chip) chip.textContent = state.inventory.potion;
    state.hp = Math.min(state.maxHp, state.hp + state.maxHp*0.2);
    sfx('potion');
    spawnLog('🧪 薬草を使った!HPが回復した');
  }

  function useMpPotion(){
    if(!state.started || state.paused || state.dialogueActive) return;
    if(!state.inventory.mppotion || state.inventory.mppotion<=0){
      sfx('deny');
      spawnToast('🔷 魔力の雫を持っていない……');
      return;
    }
    if(state.mp >= state.maxMp){
      spawnToast('🔷 MPは満タンだ');
      return;
    }
    state.inventory.mppotion--;
    const chip = document.getElementById('loot-mppotion');
    if(chip) chip.textContent = state.inventory.mppotion;
    state.mp = Math.min(state.maxMp, state.mp + state.maxMp*0.3);
    sfx('potion');
    spawnLog('🔷 魔力の雫を使った!MPが回復した');
  }

  /* =========================================================
     CHESTS
  ========================================================= */
  /* Chest kinds. A container the player can read at a glance beats a
     surprise: a green supply crate always holds herbs, an iron-banded
     armoury chest always holds a piece of gear, and the ordinary gold-trimmed
     one rolls as before. Mimics copy the common one exactly - the tell has to
     be the rumble, not the paint. */
  const CHEST_STYLE = {
    common:  {wood:0x5a3d22, trim:0xc9a24b, glow:0xffd27a},
    supply:  {wood:0x2f4a2a, trim:0x8fce6a, glow:0x9ad86a},
    armoury: {wood:0x3a3a44, trim:0xb9c2d0, glow:0x8fd9ff},
  };

  function buildChest(pos, isMimic, kind){
    kind = kind || 'common';
    const style = CHEST_STYLE[isMimic ? 'common' : kind] || CHEST_STYLE.common;
    const g = new THREE.Group();   // g.position.copy(pos) below carries the storey height
    const woodMat = new THREE.MeshStandardMaterial({color: isMimic ? 0x4a2a2a : style.wood, roughness:0.8});
    const trimMat = new THREE.MeshStandardMaterial({color:style.trim, roughness:0.4, metalness:0.5});
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.55,0.6), woodMat);
    base.position.y = 0.275; base.castShadow=true; base.receiveShadow=true;
    g.add(base);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.94,0.08,0.64), trimMat);
    band.position.y = 0.55;
    g.add(band);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0,0.55,-0.3);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.28,0.6), woodMat);
    lid.position.set(0,0.14,0.3);
    lid.castShadow = true;
    lidPivot.add(lid);
    g.add(lidPivot);
    // a kind-coloured mark on the lid, readable from across the room
    if(!isMimic && kind !== 'common'){
      const markMat = new THREE.MeshStandardMaterial({color:style.glow,
        emissive:style.glow, emissiveIntensity:0.75, roughness:0.35});
      if(kind === 'supply'){
        const armA = new THREE.Mesh(new THREE.BoxGeometry(0.36,0.05,0.09), markMat);
        armA.position.set(0,0.16,0.31); lid.add(armA);
        const armB = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.05,0.30), markMat);
        armB.position.set(0,0.16,0.31); lid.add(armB);
      } else {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.05,0.42), markMat);
        blade.position.set(0,0.16,0.31); lid.add(blade);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26,0.05,0.07), markMat);
        guard.position.set(0,0.16,0.22); lid.add(guard);
      }
    }
    g.position.copy(pos);
    scene.add(g);
    return {group:g, lidPivot, opened:false, lidAngle:0, pos:g.position.clone(),
            isMimic:!!isMimic, kind};
  }

  function spawnChests(){
    /* Each entry is [position, kind]. 'supply' and 'armoury' chests are
       guaranteed, and they sit where a guarantee matters: the room before a
       boss, and the dead ends that cost a detour to reach. Everything else
       rolls as before. */
    chests = [
      // ---- 囚われの洋館(最初のメインシナリオ) ----
      [new THREE.Vector3(24,1.2,-4)],                     // 森: 岩棚の上(跳ばないと届かない。yはFOREST_LEDGE.top)
      [new THREE.Vector3(-23,0,-6.5)],                    // 森: 荷車の脇(荷車 FOREST_BEATS.cart (-20,-10.6) の西。ENVIRONMENT-FIX-001)
      /* ENEMY-VISUAL-002: 回復結晶(洋館に 3 つ)と大広間の回復の姿見を撤去した分を、新しい回復の置物ではなく
         既存の宝箱の中身で埋める ―― 食堂と使用人区画の宝箱を supply(薬草 2・魔力の雫 1)へ。回復は自分で使う薬草として持つ */
      [new THREE.Vector3(-27,0,-63),  'supply'],          // 洋館: 食堂(寄り道。大広間の手前)
      [new THREE.Vector3(99,0,-80)],                      // 洋館: 客室
      [new THREE.Vector3(53,0,-56),   'supply'],          // 洋館: 書斎の奥
      [new THREE.Vector3(57,0,86),    'supply'],          // 洋館: 使用人区画(地下へ降りる前)
      [new THREE.Vector3(110.5,0,49.5)],                  // 洋館: 酒蔵(地下室の西の寄り道。CH1-MANSION-EXPLORATION)
      [new THREE.Vector3(166,0,88),   'armoury'],         // 洋館: 小礼拝室(保管庫の東の寄り道。保管庫から移した)
      [new THREE.Vector3(71,0,136),   'supply'],          // 洋館: ボス前
      ...(scenarioStars('mansion') >= MANSION_CRYPT_DEPTHS_STARS
        ? [[new THREE.Vector3(134,0,140), 'armoury']] : []), // 地下のさらに奥(周回★3+)
      ...(scenarioStars('mansion') >= MANSION_ATTIC_STARS
        ? [[new THREE.Vector3(155,0,-47), 'armoury']] : []), // 屋根裏(周回★4+)
      /* ---- 宵待ちの村(CH1-COMP W3)。今までは 1 つも無かった。寄り道の先に置き、
         本筋から外れる意味を作る。ボスの前に supply ---- */
      [new THREE.Vector3(-53,0,357)],                     // 村: 魚屋の裏(寄り道)
      [new THREE.Vector3(-38.5,0,307),'armoury'],         // 村: 船小屋の中(寄り道の行き止まり)
      [new THREE.Vector3(46,0,396.5)],                    // 村: 裏通りの物置場(本筋の脇の行き止まり)
      [new THREE.Vector3(-43,0,416),  'armoury'],         // 村: 見張り小屋(水門前の西の行き止まり)
      [new THREE.Vector3(18,0,492),   'supply'],          // 村: 村の奥、ボスの前
      [new THREE.Vector3(-5,0,113)],                      // ghost ship deck
      [new THREE.Vector3(5,0,90)],                        // ghost ship cabin
      [new THREE.Vector3(33,0,106),   'armoury'],         // cargo hold dead end
      [new THREE.Vector3(0,0,68.5)],                      // mess hall
      [new THREE.Vector3(0,0,48)],                        // crew quarters
      [new THREE.Vector3(-13.5,0,40), 'supply'],          // brig dead end
      [new THREE.Vector3(-38,0,107),  'supply'],          // the room before the captain
      ...(scenarioStars('ghostship') >= GHOSTSHIP_DEPTHS_STARS
        ? [[new THREE.Vector3(-32,0,150), 'armoury']] : []), // 船倉最深部(周回★4+)
      [new THREE.Vector3(-108,0,20)],                     // waterway underground
      [new THREE.Vector3(-108,0,-28), 'armoury'],         // pump room dead end
      ...(scenarioStars('waterway') >= WATERWAY_DEPTHS_STARS
        ? [[new THREE.Vector3(-92,0,-140), 'armoury']] : []), // waterway: 最深部(周回★4+)
      [new THREE.Vector3(-124,0,-86), 'supply'],          // drowned cistern, before the descent
      [new THREE.Vector3(-62,0,-196)],                    // temple: 石橋の間
      [new THREE.Vector3(-25,0,-186)],                    // temple: 滑石の回廊
      [new THREE.Vector3(100,0,-180)],                    // temple: 星読みの間
      [new THREE.Vector3(140,0,-150), 'armoury'],         // temple: 宝物庫 (branch)
      ...(scenarioStars('temple') >= TEMPLE_DEPTHS_STARS
        ? [[new THREE.Vector3(156,0,-118), 'armoury']] : []), // temple: 最深部(周回★4+)
      [new THREE.Vector3(88,0,-114),  'supply'],          // temple: 前室, before the guardian
      // 時計塔(CLOCKTOWER-001 で作り直し): 寄り道の小部屋と、ボスの手前に一つずつ
      [new THREE.Vector3(-248,0,41), 'armoury'],          // clocktower T0: 守衛の小部屋
      [new THREE.Vector3(-252,8,54)],                     // clocktower T1: 部品庫(長針の橋の向こう)
      [new THREE.Vector3(-247,26,55),'supply'],           // clocktower T3: 住まいの奥
      [new THREE.Vector3(-247,44,29.5),'supply'],         // clocktower T5: 大時計の前室, before the boss
      ...(scenarioStars('clocktower') >= TOWER_HOUSE1_DEPTHS_STARS
        ? [[new THREE.Vector3(-346,9,124), 'armoury']] : []), // clocktower: 隠し歯車庫(周回★3+)
      [new THREE.Vector3(184,0,-54)],                     // conservatory: 枯れた前庭
      [new THREE.Vector3(316,0,-52)],                     // conservatory: 日時計の間
      [new THREE.Vector3(290,0,-2)],                      // conservatory: 胞子の苗床
      [new THREE.Vector3(178,0,34)],                      // conservatory: 硝子の大広間
      [new THREE.Vector3(304,0,32),   'armoury'],         // conservatory: 種子の保管庫 (branch)
      [new THREE.Vector3(236,0,70),   'supply'],          // conservatory: before the bloom
      ...(scenarioStars('conservatory') >= CONSERVATORY_DEPTHS_STARS
        ? [[new THREE.Vector3(198,0,100), 'armoury']] : []), // conservatory: 最深部(周回★4+)
    ].filter(e=> worldKeyForPos(e[0])===_spawnWorldKey && !gsChapter1World())
     // 第一章の幽霊船は部屋の構造が違うので、配置は core/ghostship-map.js の GS_CHESTS(GHOSTSHIP-REBUILD-002)
     .concat(gsChapter1World() ? GS_CHESTS.map(c=> [new THREE.Vector3(c.x, 0, c.z), c.kind]) : [])
     .map(e=> buildChest(e[0], false, e[1]));
    // hp/atkは「他のモブとは一線を画す強さに」の要望を受け、同じダンジョンの
    // strongMob付き雑魚より明確に上回る水準まで底上げしてある(旧値からhp×1.6・
    // atk×1.35)。加えて突進の攻撃頻度を2倍にしてある(buildMimicChest参照)ので、
    // 数値以上に体感の脅威度が上がっている
    const mimics = [
      [new THREE.Vector3(65,0,-58), {color:0x6a2a3a, hp:176, atk:27, speed:2.6, xp:26, goldBonus:[10,16]}],   // crypt
      [new THREE.Vector3(35,0,113), {color:0x2c4a5a, hp:192, atk:30, speed:2.7, xp:35, goldBonus:[12,18]}],   // cargo hold
      [new THREE.Vector3(-13.5,0,74), {color:0x3a5a4a, hp:168, atk:26, speed:2.5, xp:27, goldBonus:[10,16]}], // storage closet
      [new THREE.Vector3(13.5,0,40), {color:0x8a6a2a, hp:224, atk:34, speed:2.8, xp:42, goldBonus:[15,22]}],  // treasury - the biggest pile is never real
      [new THREE.Vector3(-40,0,122), {color:0x4a6a8a, hp:208, atk:31, speed:2.6, xp:38, goldBonus:[13,19]}],  // boss chamber
      [new THREE.Vector3(-117,0,-18), {color:0x3ac0a8, hp:200, atk:32, speed:2.7, xp:40, goldBonus:[14,20]}], // waterway specimen room
      [new THREE.Vector3(146,0,-142), {color:0xc9a44a, hp:240, atk:38, speed:2.7, xp:48, goldBonus:[18,26]}],  // temple treasure vault - the shiniest pile is never real
      [new THREE.Vector3(314,0,24), {color:0x7a2f4a, hp:480, atk:70, speed:2.7, xp:150, goldBonus:[34,50]}],  // seed vault - the same trick, one tier up
    ];
    // 第一章の幽霊船は GS_MIMICS。数値は旧い船の船倉のミミックと同じ(GHOSTSHIP-REBUILD-002)
    mimics.filter(m=> worldKeyForPos(m[0])===_spawnWorldKey && !gsChapter1World())
          .concat(gsChapter1World() ? GS_MIMICS.map(m=> [new THREE.Vector3(m.x, 0, m.z),
                    {color:0x2c4a5a, hp:192, atk:30, speed:2.7, xp:35, goldBonus:[12,18]}]) : [])
          .forEach(m=> buildMimicChest(m[0], m[1]));
  }

  // a mimic chest is paired with a dormant "monster form" enemy, pre-built at
  // world-init time so revealing it never grows the enemies array on repeat
  // sorties (dormant/hidden until examined or attacked)
  /* ミミック専用グラフィック: 汎用の敵モデルを流用するのをやめ、
     「宝箱そのものから8本の脚が生えて襲いかかる」姿を組み立てる。
     buildEnemy() は数値(hp/atk/体幹等)の生成に使い続けるが、見た目は
     人型アニメーション(en.mob)を完全に無効化して差し替える
     ―― updateMobAnim() は en.mob が無ければ何もせず安全に素通りする。 */
  function buildMimicVisual(en){
    const g = en.group;
    g.remove(en.body);   // buildEnemy()が作った汎用の胴体を外す
    fdHideForMimic(en);  // 作り直した敵の形(ROAD-ENEMY-DESIGN-001)は首・脚・尾も群れにあるので一緒に隠す
    const woodMat = new THREE.MeshStandardMaterial({color:0x3a2418, roughness:0.85});
    const trimMat = new THREE.MeshStandardMaterial({color:0x8a6a2a, roughness:0.4, metalness:0.6});
    const fangMat = new THREE.MeshStandardMaterial({color:0xe8e0c8, roughness:0.3});
    const eyeMat  = new THREE.MeshStandardMaterial({color:0xff3322, emissive:0xff2211, emissiveIntensity:0.9});

    // 宝箱本体(下箱+開いた蓋、牙のように並ぶ縁取り)
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62,0.34,0.42), woodMat);
    base.position.y = 0.30;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0,0.47,-0.21);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62,0.30,0.42), woodMat);
    lid.position.set(0,0.15,0.21);
    lidPivot.add(lid);
    lidPivot.rotation.x = -1.9;   // 大きく開けっ放しの顎のように
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.66,0.05,0.46), trimMat);
    band1.position.y = 0.18;
    for(let i=0;i<5;i++){
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.035,0.13,4), fangMat);
      fang.position.set(-0.24 + i*0.12, 0.47, 0.19);
      fang.rotation.x = Math.PI;
      base.add(fang);
    }
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035,6,6), eyeMat);
    eyeL.position.set(-0.14, 0.36, 0.22);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.14;
    base.add(eyeL, eyeR);
    g.add(base, band1, lidPivot);

    // 8本脚: 左右4対、蜘蛛のように広がる関節脚。歩行アニメは行わず、
    // わずかに脚の角度をずらして「今にも動き出しそうな」静止ポーズにする
    const legs = [];
    const legPairs = [-0.30,-0.16,0.02,0.18];
    legPairs.forEach((lz,i)=>{
      [-1,1].forEach(side=>{
        const legGroup = new THREE.Group();
        legGroup.position.set(side*0.30, 0.22, lz);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.024,0.30,5), woodMat);
        upper.position.set(side*0.16, -0.02, 0);
        upper.rotation.z = side * 0.9;
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.014,0.26,5), woodMat);
        lower.position.set(side*0.30, -0.24, 0.02*(i%2?1:-1));
        lower.rotation.z = side * 1.7;
        legGroup.add(upper, lower);
        g.add(legGroup);
        legs.push(legGroup);
      });
    });
    en.mimicLegs = legs;
    en.body = base;         // ヒット時の潰れ演出はチェスト本体にかかるようにする
    en.bodyScale = new THREE.Vector3(1,1,1);
    en.mob = null;           // 人型歩行アニメーションを完全に無効化する
    en.mimicVisual = true;
  }

  // ミミックの脚をわずかに蠢かせる(歩行IKではなく、軽いノイズ揺れ)
  function updateMimicVisual(en, dt){
    if(!en.mimicLegs) return;
    en._mimicT = (en._mimicT||0) + dt*6;
    en.mimicLegs.forEach((leg,i)=>{
      leg.rotation.y = Math.sin(en._mimicT + i*0.8) * 0.12;
    });
  }

  function buildMimicChest(pos, monsterVariant){
    const chest = buildChest(pos, true);
    chests.push(chest);
    // 宝箱から足が生えて高速で襲いかかる、という設定に合わせて素早さを
    // 底上げする(呼び出し元の数値をベースに、最低でも2.6は出るようにする)
    const mon = buildEnemy(pos, Object.assign({atkType:'charge'}, monsterVariant, {
      speed: Math.max(2.6, monsterVariant.speed||0),
    }));
    // 他のモブとは一線を画す強さにする2点: 突進の再挑戦間隔を半分にして
    // 攻撃頻度を2倍にする(updateChargerAI参照)のと、撃破時ドロップを
    // 確定良ドロップにする目印(finishEnemyDeath参照)
    mon.chargeCooldownOverride = 1.2;
    mon.isMimicMonster = true;
    buildMimicVisual(mon);
    mon.dormant = true;
    mon.group.visible = false;
    enemies.push(mon);
    chest.mimicEnemy = mon;
    return chest;
  }

  function revealMimic(chest){
    if(!chest || chest.revealed) return null;
    chest.revealed = true;
    chest.group.visible = false;
    const en = chest.mimicEnemy;
    if(en){
      en.dormant = false;
      en.dead = false;
      en.hp = en.hpMax;
      en.group.visible = true;
      en.group.position.copy(chest.pos);
    }
    spawnToast('🎭 ミミックだ!正体を現した!');
    flashScreen();
    // 気づかずに調べた/突進で暴いた瞬間、至近距離にいると咬みつかれて
    // 動けなくなり持続ダメージを受ける ―― 油断すると痛い目を見る宝箱に
    // (「動けない」の実体は電撃麻痺と同じstate.paralyzeTに乗せ、
    //  ダメージのtickだけ専用のbiteTで管理する。13-update-loop.js参照)
    const GRAB_DIST = 2.2, BITE_DURATION = 1.4;
    if(!state.debugMode && !state.invulnerable && state.pos.distanceTo(chest.pos) < GRAB_DIST){
      state.paralyzed = true;
      state.paralyzeT = Math.max(state.paralyzeT||0, BITE_DURATION);
      state.biteT = BITE_DURATION;
      state.biteTick = 0.5;
      state.biteDmg = Math.round((en ? en.atk : 15) * 0.4);
      spawnToast('🦷 咬みつかれた!動けない!');
    }
    return en;
  }

  let nearbyChest = null;

  // 通常(ランダム)宝箱の中身: 以前は LOOT_TABLE から1種類だけを抽選していたが、
  // 「ポーション、装備、大金、強化素材」の4カテゴリに整理してほしいという
  // 要望に合わせ、各カテゴリを独立抽選する形にした。額はダンジョン内の
  // ランダム箱を全部開けたときの合計が旧仕様に近い量になるよう調整してある
  // (大金は旧: 40%×平均10枚=期待値4.0 → 新: 常時3〜6枚=期待値4.5、
  //  ポーションは旧: 薬草14%+魔力の雫8%=期待値0.22 → 新: 12%=期待値0.12と
  //  「少なめ」の要望通り半減させてある)。装備の抽選は従来通り呼び出し側で行う
  function rollCommonChestLoot(){
    const gold = 3 + Math.floor(Math.random()*4);   // 3〜6枚
    grantGold(gold);
    spawnLog(`🪙 金貨${gold}枚を手に入れた!`);

    // WI-A5: Chapter 1 では素材を出さない。別の報酬には置き換えない
    if(legacyGrowth() && Math.random() < 0.55){
      const isGem = Math.random() < 0.5;
      const type = isGem ? 'gem' : 'shard';
      grantItem(type, 1 + Math.floor(Math.random()*2));
      spawnLog(isGem ? '💎 魔宝石を手に入れた!' : '🔩 武具の欠片を手に入れた!');
    }

    if(Math.random() < 0.12){
      const useMp = state.maxMp > 0 && Math.random() < 0.5;
      grantItem(useMp ? 'mppotion' : 'potion', 1);
      spawnLog(useMp ? '🔷 魔力の雫を手に入れた!' : '🧪 薬草を手に入れた!');
    }
  }

  function updateChests(dt){
    let nearbyC = null;
    chests.forEach(c=>{
      if(c.isMimic){
        if(c.revealed) return; // now a live monster, handled by updateEnemies
        const dist = state.pos.distanceTo(c.pos);
        const waking = dist < 3.2;
        if(waking && !c.awake){ c.awake = true; }
        if(c.awake){
          // rumble in place to telegraph that this chest is not what it seems
          const shake = Math.sin(performance.now()*0.03) * 0.06;
          c.group.position.x = c.pos.x + shake;
          c.group.rotation.z = shake*0.5;
        }
        if(dist < 2.4 && !nearbyDoor && !nearbyStairs && !nearbyLore){ nearbyC = c; }
        return;
      }
      if(!c.opened){
        const dist = state.pos.distanceTo(c.pos);
        if(dist < 1.7){
          c.opened = true; sfx('chest');
          if(combatVfx) combatVfx.sparkle(c.pos, 0xffe2a0, 16);
          // 宝箱の中身は種類を問わず開封時にまとめて自動回収する(徒歩での
          // 拾い直しは要求しない)。確定箱(supply/armoury)の中身自体は
          // 従来通り変更していない
          if(c.kind === 'supply'){
            grantItem('potion', 2);
            spawnLog('🧪 薬草を2つ手に入れた!');
            if(state.maxMp > 0){ grantItem('mppotion', 1); spawnLog('🔷 魔力の雫を手に入れた!'); }
          } else if(c.kind === 'armoury'){
            maybeGrantEquipmentInstant(1.0);
            grantItem('potion', 1);
            spawnLog('🧪 薬草を手に入れた!');
          } else {
            rollCommonChestLoot();
            maybeGrantEquipmentInstant(0.2);
          }
        }
      }
      if(c.opened && c.lidAngle > -1.9){
        c.lidAngle = Math.max(-1.9, c.lidAngle - dt*4.5);
        c.lidPivot.rotation.x = c.lidAngle;
      }
    });
    nearbyChest = nearbyC;
    updateInteractPrompt();
  }

  /* =========================================================
     COMPANION (auto-follow, auto-attack ally)
  ========================================================= */
  function buildCompanion(){
    const g = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({color:0x9fe8ff, emissive:0x4fc3e8, emissiveIntensity:0.7, roughness:0.25, metalness:0.3});
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22,0), coreMat);
    core.castShadow = true;
    g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34,0.028,8,20), new THREE.MeshStandardMaterial({color:0xc9e8ff, emissive:0x8fe0ff, emissiveIntensity:0.4}));
    ring.rotation.x = Math.PI/2.3;
    g.add(ring);
    const light = new THREE.PointLight(0x8fe0ff, 0.5, 4);
    g.add(light);
    scene.add(g);
    // 壁や柱の裏へ回り込んでも位置を見失わないように(STEP 3-B)。
    // プレイヤー/敵/ボスと同じ addXrayShell(05-rendering-rig.js)をそのまま使う
    addXrayShell(g);
    return {group:g, ring, pos:new THREE.Vector3(), target:null, attackCD:0, bobT:Math.random()*10};
  }

  function updateCompanion(dt){
    if(!companion) return;
    const AGGRO=8.5, ATK_RANGE=1.6, ATK_CD=1.1, DMG=11;
    if(companion.attackCD>0) companion.attackCD -= dt;

    if(companion.target && companion.target.dead) companion.target = null;
    if(!companion.target){
      let best=null, bestDist=AGGRO;
      enemies.forEach(en=>{
        if(en.dead || en.dormant) return;
        if(!isBossAccessible(en)) return;
        /* サポートAIはパーティが敵対状態にした敵しか狙わない
           (core/enemy-aggro.js)。近いというだけで殴りに行くと、まだ
           起きていない strongMob / guardian を勝手に起こして戦線を
           広げてしまう ―― 戦闘を始めるかどうかはプレイヤーが決める */
        if(!isPartyHostile(en)) return;
        if(en.offFloor) return;   // 別の階の敵は狙わない(CLOCKTOWER-002)
        const d = companion.pos.distanceTo(en.group.position);
        if(d<bestDist){ bestDist=d; best=en; }
      });
      companion.target = best;
    } else if(companion.pos.distanceTo(companion.target.group.position) > AGGRO*1.4){
      companion.target = null;
    }

    if(companion.target){
      const dist = companion.pos.distanceTo(companion.target.group.position);
      if(dist > ATK_RANGE){
        const dir = new THREE.Vector3().subVectors(companion.target.group.position, companion.pos); dir.y=0;
        if(dir.lengthSq()>0.0001){ dir.normalize(); companion.pos.addScaledVector(dir, 4.4*dt); }
      } else if(companion.attackCD<=0){
        dealDamageToEnemy(companion.target, DMG + Math.round(Math.random()*4), true);
        companion.attackCD = ATK_CD;
        companion.ring.rotation.z += 0.6;
      }
    } else {
      const followPoint = state.pos.clone().add(new THREE.Vector3(
        -Math.sin(state.facing+0.9)*1.6, 0, -Math.cos(state.facing+0.9)*1.6
      ));
      const dist = companion.pos.distanceTo(followPoint);
      if(dist > 0.4){
        const dir = new THREE.Vector3().subVectors(followPoint, companion.pos); dir.y=0;
        if(dir.lengthSq()>0.0001){
          dir.normalize();
          const spd = Math.min(dist*3.2, state.classDef.spd*1.7);
          companion.pos.addScaledVector(dir, spd*dt);
        }
      }
    }

    companion.bobT += dt;
    if(groundSlabs.length) companion.pos.y = state.pos.y;   // 積み重ねた階では使い魔もプレイヤーの階に浮く
    companion.group.position.set(companion.pos.x, allyFloorY(companion.pos) + 0.75+Math.sin(companion.bobT*2.2)*0.08, companion.pos.z);
    companion.group.rotation.y += dt*0.6;
  }

  /* =========================================================
     GUEST COMPANION(2部制 #41 ―― 章ごとに交代するゲストの実体)

     原案は「主人公＋ゲスト」の2人で本編を攻略する構成。CHAPTER_CAST
     (01-character-creation.js)がゲストのクラスキーを章ごとに定義して
     いる。Chapter 1 の自動進行(洋館クリア→魔法使いへ交代、等)は
     WORK 10 で実装済み ―― advanceChapter1Cast(14-hud-boot.js)が
     酒場へ戻るたびに state.guestClassKey を書き換え、ここの
     syncAlliesToState() が実体を組み直す。

     見た目は上のCOMPANION(浮遊する球体の使い魔)とは別物 ――
     CLASSES[classKey]の色を纏った人型NPCで、酒場の店主/鍛冶士と同じ
     簡易な組み合わせ図形で作ってある(このゲームの装飾NPC共通の作法)。
     AIは追従・索敵・攻撃ともCOMPANIONと同じ骨格を流用しつつ、
     ダメージ量だけは主人公の実際の攻撃力(state.classDef.atk)に
     比例させてある ―― ゲストは装備やスフィアで個別に強化される
     存在ではなく、「主人公と一緒に育っていく」原案の思想に合わせた
  ========================================================= */
  /* GAME-VISUAL-REBUILD-001(DEC-051): 支援 AI の姿を、主人公と同じ本物の組み立て(buildPlayer)で作る。
     以前は円柱 + 球の簡易な姿で、CHARACTER-REBUILD-001 の主人公と並ぶと最も目立っていた(変更前の撮影)。
     組み立ては共有の変数(playerMixerParts / player / state.classDef / state.job / 装備)を書くので、
     顔確認モード(18-face-preview.js buildFacePreviewFigure)と同じく必ず戻す。武器の特別な見た目は
     主人公の装備から読まれるので、組み立ての間だけ装備を外す(支援は初期の武器の見た目)。
     動きは guestFigureAnimate(休め ↔ 構えの姿勢の表 + 歩きの脚・腕の振り + 攻撃の振り)。判定・AI は変えない */
  function buildGuestFigure(classKey){
    const saved = { parts: playerMixerParts, player, job: state.job, classDef: state.classDef,
                    equipped: state.equipped, alt: state.usingAltWeapon };
    const before = new Set(scene.children);
    let group = null, parts = null;
    try{
      playerMixerParts = {};
      const cd = Object.assign({}, CLASSES[classKey]);
      state.classDef = cd;
      state.job = null;
      state.equipped = {weapon:null, upper:null, lower:null};
      state.usingAltWeapon = false;
      group = buildPlayer(cd, typeof facePreviewGender === 'function' ? facePreviewGender(classKey) : 'male');
      parts = playerMixerParts;
    } finally {
      playerMixerParts = saved.parts;
      player = saved.player;
      state.job = saved.job;
      state.classDef = saved.classDef;
      state.equipped = saved.equipped;
      state.usingAltWeapon = saved.alt;
      // 組み立てがシーンへ足した物のうち、姿そのもの以外は使わない
      scene.children.filter(o=> !before.has(o) && o !== group).forEach(o=> scene.remove(o));
    }
    if(!group || !parts || !parts.waist) return null;
    if(group.parent !== scene) scene.add(group);
    if(parts.ring) parts.ring.visible = false;   // 足元の輪は主人公の目印
    compactGuestFigure(group, parts);
    const rigKey = rigKeyOf(CLASSES[classKey]);
    return { group, parts, rigKey };
  }

  /* 描画回数を抑える(VISUAL-DIRECTION-002 §6・設計 §5): 同じ骨(親)に付く、動かない部品(葉のメッシュ)を
     Material ごとに 1 つへ溶接する。輪郭線と X 線の殻も溶接した形で 1 枚ずつ付け直す。
     骨・握りの手など parts から名前で参照されるもの、子を持つもの、非表示のもの、頂点色を使うものは触らない。
     支援の姿は applyPose / updateGrip が骨の回転と武器の位置を書くだけなので、葉の形は変わらない */
  const GUEST_OUTLINE_MIN_R = 0.18, GUEST_SHADOW_MIN_R = 0.25, GUEST_XRAY_KEEP = 4;   // 支援の姿の小さな部品の扱い(m・個)
  function compactGuestFigure(root, parts){
    const named = new Set([root]);
    const addNamed = v=>{ if(!v) return; if(Array.isArray(v)) v.forEach(addNamed); else if(v.isObject3D) named.add(v); };
    Object.values(parts).forEach(addNamed);
    const isShell = c=> c.userData.isOutline || c.userData.isXray;
    root.updateMatrixWorld(true);
    // 部品ごとに「いちばん近い動く骨(名前の付いたもの)」を求める。途中に非表示の物があれば触らない
    const buckets = new Map();
    root.traverse(m=>{
      if(!m.isMesh || isShell(m) || named.has(m) || m.isSkinnedMesh || m.isInstancedMesh) return;
      if(Array.isArray(m.material) || !m.material || m.material.vertexColors || m.morphTargetInfluences) return;
      let a = m.parent, ok = m.visible;
      while(a && !named.has(a)){ if(!a.visible) ok = false; a = a.parent; }
      if(!a || !ok) return;
      const darks = m.children.filter(c=> c.userData.isOutline);
      if(darks.some(c=> c.userData.outlineKind !== 'dark')) return;
      const outl = darks[0] || null;
      const xr = m.children.find(c=> c.userData.isXray) || null;
      const key = a.uuid + '|' + [m.material.uuid, outl ? outl.material.uuid + (outl.visible ? 'v' : 'h') : '-', xr ? xr.material.uuid : '-',
                   m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, m.renderOrder, m.frustumCulled ? 1 : 0].join('|');
      if(!buckets.has(key)) buckets.set(key, {anchor:a, list:[], outl, xr});
      buckets.get(key).list.push(m);
    });
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4();
    const dropped = new Set();   // 外した部品の形。同じ形を他の部品が使っていれば捨てない(最後に確かめる)
    const removed = new Set();
    let merged = 0;
    buckets.forEach(b=>{
      if(b.list.length < 2) return;
      inv.copy(b.anchor.matrixWorld).invert();
      const geos = b.list.map(m=>{ rel.multiplyMatrices(inv, m.matrixWorld); return m.geometry.clone().applyMatrix4(rel); });
      const welded = weldGeometries(geos);
      geos.forEach(g=> g.dispose());
      if(!welded) return;
      const first = b.list[0];
      const mesh = new THREE.Mesh(welded, first.material);
      mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder; mesh.frustumCulled = first.frustumCulled;
      mesh.userData.guestWelded = true;
      [b.outl, b.xr].forEach(src=>{
        if(!src) return;
        const sh = new THREE.Mesh(welded, src.material);
        Object.assign(sh.userData, src.userData);
        sh.visible = src.visible; sh.castShadow = false; sh.receiveShadow = false;
        mesh.add(sh);
      });
      b.anchor.add(mesh);
      const ad = root.userData.costume;
      if(ad && ad.review) mesh.traverse(o=> ad.body.push(o));   // 比較用の姿: 溶接した部品も「古い体」として隠す(1 つ 1 つは組み立て直後に控えてある)
      b.list.forEach(m=> removed.add(m));
      merged += b.list.length - 1;
    });
    // 外す部品の子(殻以外。外さないもの)は、見た目の位置を保ったまま骨へ付け替える
    removed.forEach(m=>{
      m.children.slice().forEach(c=>{
        if(isShell(c) || removed.has(c)) return;
        let a = m.parent; while(a && !named.has(a)) a = a.parent;
        (a || root).attach(c);
      });
    });
    removed.forEach(m=>{
      if(m.parent) m.parent.remove(m);
      if(m.geometry) dropped.add(m.geometry);
      if(m.userData.xrayGeometry) dropped.add(m.userData.xrayGeometry);
    });
    /* 壁越しの影(X 線の殻)は、体の輪郭に効く大きな部品だけに残す(指・小物の殻は壁越しの塊に埋もれて見えない)。
       簡易な姿の頃も殻は体・頭・小物の 3 つだった */
    const smallXray = [];
    root.traverse(n=>{
      if(!n.isMesh || !n.userData.isXray || !n.parent || !n.parent.geometry) return;
      const g = n.parent.geometry;
      if(!g.boundingSphere) g.computeBoundingSphere();
      if(g.boundingSphere && g.boundingSphere.radius < 0.14) smallXray.push(n);
    });
    smallXray.forEach(n=> n.parent.remove(n));
    /* 支援は主人公より小さく画面に映る(少し後ろを付いて歩く)。描画回数の予算(設計 §5: 1 体 100 前後)に収めるため、
       小さな部品の輪郭線と影を落とすのをやめ、壁越しの影は体の輪郭を作る大きな部品 4 つだけに残す(主人公の姿は変えない) */
    const sized = [];
    root.traverse(n=>{
      if(!n.isMesh || n.userData.isOutline || n.userData.isXray || !n.geometry) return;
      if(!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
      sized.push([n, n.geometry.boundingSphere ? n.geometry.boundingSphere.radius : 0]);
    });
    sized.sort((a, b)=> b[1] - a[1]);
    sized.forEach(([n, r], i)=>{
      if(r < GUEST_OUTLINE_MIN_R) n.children.filter(c=> c.userData.isOutline).forEach(c=> n.remove(c));
      if(i >= GUEST_XRAY_KEEP) n.children.filter(c=> c.userData.isXray).forEach(c=> n.remove(c));
      if(r < GUEST_SHADOW_MIN_R) n.castShadow = false;
    });
    root.traverse(n=>{ if(n.geometry) dropped.delete(n.geometry); if(n.userData && n.userData.xrayGeometry) dropped.delete(n.userData.xrayGeometry); });
    dropped.forEach(g=> g.dispose());
    return merged;
  }

  const _guestPoseShift = new THREE.Vector3();
  function guestMixPose(a, b, w){
    const out = {};
    for(const k in b){
      const va = a[k], vb = b[k];
      if(k === 'wep' && va && vb){ out.wep = mixWep(va, vb, w); continue; }
      if(Array.isArray(vb) && Array.isArray(va)) out[k] = vb.map((v, i)=> va[i] + (v - va[i]) * w);
      else if(typeof vb === 'number' && typeof va === 'number') out[k] = va + (vb - va) * w;
      else out[k] = w < 0.5 && va !== undefined ? va : vb;
    }
    return out;
  }

  /* 毎フレーム(updateGuestCompanion の後)。位置と向きは AI が決めたもの。ここは見た目だけ */
  const GUEST_KNEEL_DROP = 0.42;
  function guestFigureAnimate(dt){
    updateGuestRing();
    allyFigureAnimate(guestCompanion, dt);
  }
  // 支援と同じ組み立ての姿を動かす(幽霊船の幻影 = 30-ship-echo.js も使う)
  function allyFigureAnimate(gc, dt){
    if(!gc || !gc.fig || !gc.group.visible) return;
    const A = gc.anim, P = gc.fig.parts, g = gc.group;
    const d = Math.max(1e-4, dt || 0.016);
    // 歩く速さ(見た目の位置の差から)
    let sp = Math.hypot(g.position.x - A.lastX, g.position.z - A.lastZ) / d;
    // 最初のフレーム・瞬間移動(呼び寄せ・待機地点への移動)は歩きではないので、速さ 0・向きはそのまま合わせる
    const jumped = !A.init || sp > 20;
    if(jumped){ sp = 0; A.yaw = g.rotation.y; A.init = true; }
    A.lastX = g.position.x; A.lastZ = g.position.z;
    A.speed += (Math.min(9, sp) - A.speed) * Math.min(1, d * 10);
    const moving = A.speed > 0.35;
    const runW = Math.min(1, A.speed / 5.5);
    A.phase += d * (moving ? 2.2 + A.speed * 1.35 : 0);
    // 構え(戦闘中) ↔ 休め
    const wantCombat = gc.target ? 1 : 0;
    A.combat += (wantCombat - A.combat) * Math.min(1, d * 4);
    // 向きを滑らかに(AI は向きを一度に書く)
    let want = g.rotation.y, diff = want - A.yaw;
    while(diff > Math.PI) diff -= Math.PI * 2;
    while(diff < -Math.PI) diff += Math.PI * 2;
    A.yaw += diff * Math.min(1, d * 12);
    g.rotation.y = A.yaw;
    // 攻撃の振り(攻撃の待ち時間が戻った瞬間)
    if(gc.attackCD > A.lastCD + 0.05) A.swing = 1;
    A.lastCD = gc.attackCD;
    A.swing = Math.max(0, A.swing - d * 3.2);

    A.kneel = (A.kneel || 0) + ((gc.life && allyKneeling(gc.life) ? 1 : 0) - (A.kneel || 0)) * Math.min(1, d * 7);
    A.hurt = Math.max(0, (A.hurt || 0) - d * 4);
    const relaxed = activeRelaxedStance(gc.fig.rigKey, false, null);
    const combat = activeStance(gc.fig.rigKey, false, null);
    const pose = guestMixPose(relaxed, combat, A.combat);
    const savedP = playerMixerParts, savedPlayer = player;
    _guestPoseShift.copy(_poseShift);
    try{
      playerMixerParts = P;
      player = g;
      applyPose(pose);
      // 歩き: 脚と腕の振り(主人公の歩きの層ほど細かくはない。支援は少し後ろを付いて歩く)
      const s = Math.sin(A.phase), c = Math.cos(A.phase);
      const amp = moving ? 0.32 + 0.28 * runW : 0;
      P.legL.rotation.x += s * amp;
      P.legR.rotation.x -= s * amp;
      P.kneeL.rotation.x += Math.max(0, -s) * amp * 1.4;
      P.kneeR.rotation.x += Math.max(0, s) * amp * 1.4;
      P.armL.rotation.x -= s * amp * 0.55;
      if(A.swing <= 0) P.armR.rotation.x += s * amp * 0.45;
      if(A.swing > 0){
        // 振り上げ → 振り下ろし(0.3 秒)
        const k = A.swing;
        const arc = k > 0.6 ? (1 - k) / 0.4 : k / 0.6;
        P.armR.rotation.x -= 1.5 * arc;
        P.waist.rotation.y += 0.35 * (k > 0.6 ? -1 : 1) * arc;
      }
      if(A.hurt > 0) P.waist.rotation.x -= 0.28 * A.hurt;
      if(A.kneel > 0.01){   // 膝をつく(GXR-002-8)。前の足は床、後ろの膝が床につく
        const w = A.kneel, to = (o, v)=>{ o.rotation.x += (v - o.rotation.x) * w; };
        to(P.legL, -1.45); to(P.kneeL, 1.45); to(P.legR, 0.05); to(P.kneeR, 1.5);
        P.waist.rotation.x += 0.3 * w; P.head.rotation.x += 0.35 * w;
        g.position.y -= GUEST_KNEEL_DROP * w;
      }
      // 呼吸(止まっている時)と、歩きの上下
      const breath = moving ? 0 : Math.sin(A.t * 1.6) * 0.012;
      A.t += d;
      g.updateMatrixWorld(true);
      updateGrip(P, { blend: 1 - A.combat });
      g.position.y += (moving ? Math.abs(c) * 0.05 * (0.5 + runW) : 0) + breath;
    } finally {
      playerMixerParts = savedP;
      player = savedPlayer;
      _poseShift.copy(_guestPoseShift);
    }
  }

  function buildGuestCompanion(classKey){
    const cdef = CLASSES[classKey];
    if(!cdef) return null;
    let fig = null;
    try{ fig = buildGuestFigure(classKey); }catch(err){ console.warn('buildGuestFigure failed, using the simple figure', err); fig = null; }
    if(fig){
      const pos = new THREE.Vector3();
      return {group:fig.group, head:fig.parts.head, fig, classKey, pos, target:null, attackCD:0, bobT:Math.random()*10,
              anim:{phase:0, speed:0, combat:0, yaw:0, swing:0, lastCD:0, lastX:0, lastZ:0, t:0}};
    }
    const skinMat = new THREE.MeshStandardMaterial({color:0xd8a878, roughness:0.7});
    const clothMat = new THREE.MeshStandardMaterial({color:cdef.color, roughness:0.8});
    const trimMat = new THREE.MeshStandardMaterial({color:cdef.trim, roughness:0.5, metalness:0.2});
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.46,1.1,10), clothMat);
    body.position.y = 0.9;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32,12,10), skinMat);
    head.position.y = 1.66;
    g.add(head);
    // 武器の代わりの簡易アクセント: クラスの攻撃色を纏った小さな柄。
    // プレイヤー本体のような専用リグは持たせない(装飾NPC相当の
    // 簡易ビルドで済ませる、という方針は酒場のNPC群と同じ)
    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.5,0.1), trimMat);
    accent.position.set(0.32, 1.0, 0);
    accent.rotation.z = 0.3;
    g.add(accent);
    scene.add(g);
    // 同行ゲストも遮蔽物の裏でシルエットが見えるようにする(STEP 3-B)。
    // 第2章の3人パーティでは味方が壁裏に入る場面が常態になるため、
    // 位置を見失わないことが前提になる
    addXrayShell(g);
    return {group:g, head, classKey, pos:new THREE.Vector3(), target:null, attackCD:0, bobT:Math.random()*10};
  }

  /* 支援AIの立ち位置(WORK 12.1)。プレイヤーの斜め後ろ、約2.4m。
     真横に貼り付かず、前にも出ない ―― 「少し後ろから同行している」見え方 */
  const GUEST_FOLLOW_DIST = 2.4;
  const GUEST_FOLLOW_SIDE = 0.55;   // 真後ろからどれだけ横へずらすか(rad)
  function guestFollowPoint(){
    const a = state.facing + Math.PI - GUEST_FOLLOW_SIDE;
    return state.pos.clone().add(new THREE.Vector3(Math.sin(a)*GUEST_FOLLOW_DIST, 0, Math.cos(a)*GUEST_FOLLOW_DIST));
  }

  /* 味方(支援・使い魔)の足元の高さ(CLOCKTOWER-002)。積み重ねた階では、自分の位置の床
     (pos.y から一段ぶんまでの、いちばん高い床)に立つ。以前は高さ 0 に描いていたので、
     二階より上では支援が地面の高さに取り残され、階段の後で付いてこないように見えていた */
  function allyFloorY(pos){
    if(!groundSlabs.length) return forestHopY(pos);
    const g = groundYAt(pos.x, pos.z, pos.y + 0.6);
    return g === null ? pos.y : g;
  }
  /* 積み重ねた階で、支援の一歩を床に沿わせる。高さの帯の壁に当て、床の無い所(縦穴・階の縁)へは
     出ない(プレイヤーの keepOnGround と同じ)。坂は段差 0.6 以内で上り下りできる */
  function stepAllyOnFloor(pos, prevX, prevZ){
    if(!groundSlabs.length) return;
    resolveWallCollisions(pos);
    const g = groundYAt(pos.x, pos.z, pos.y + 0.6);
    if(g === null || g < pos.y - 1.2){
      pos.x = prevX; pos.z = prevZ;
      // 戻した所にも足元の床が無い(動く足場が去った後など)なら、宙に残さずプレイヤーの所へ
      const h = groundYAt(pos.x, pos.z, pos.y + 0.6);
      if(guestCompanion && pos === guestCompanion.pos && (h === null || h < pos.y - 1.2)) placeGuestNearPlayer();
      return;
    }
    pos.y = g;
  }
  /* 階を越えた追従の共通処理(CLOCKTOWER-002)。階段・昇降機・坂のどれで階を移っても、
     支援がプレイヤーと別の階に 1 秒以上いる・遠く離れたままなら、プレイヤーの斜め後ろへ戻す
     (戦っていた相手も忘れる)。足元に床が無い時(昇降機の上など)はプレイヤーのすぐ隣 */
  let guestApartT = 0;
  function guestCatchUp(dt){
    if(!guestCompanion || guestCompanion.waitAt) return;
    const P = guestCompanion.pos;
    if(!groundSlabs.length) return;   // 積み重ねた階(時計塔)だけ。他のダンジョンの支援の歩き方は変えない
    const apart = !onSameFloor(P.y) || Math.hypot(P.x - state.pos.x, P.z - state.pos.z) > 16;
    guestApartT = apart ? guestApartT + dt : 0;
    if(guestApartT < 1.0) return;
    guestApartT = 0;
    placeGuestNearPlayer();
  }
  function placeGuestNearPlayer(){
    if(!guestCompanion) return;
    const P = guestCompanion.pos;
    P.copy(guestFollowPoint());
    if(groundSlabs.length){
      const g = groundYAt(P.x, P.z, state.pos.y + 0.6);
      if(g === null || Math.abs(g - state.pos.y) > 0.8 || insideAnyWall(P)){
        P.set(state.pos.x - Math.sin(state.facing)*0.9, state.pos.y, state.pos.z - Math.cos(state.facing)*0.9);
        const g2 = groundYAt(P.x, P.z, state.pos.y + 0.6);
        if(g2 === null || Math.abs(g2 - state.pos.y) > 0.8) P.copy(state.pos);
      } else P.y = g;
    }
    guestCompanion.target = null;
  }

  /* 支援の役割(GXR-002-8、判断は core/ally-role.js) */
  let allyClock = 0, guestPlayerHitAt = -Infinity;   // 主人公の攻撃が最後に当たった時刻
  const GUEST_STRIKE_SEC = 0.2;
  function guestStepStrike(dt){
    const s = guestCompanion.strike;
    if(!s) return;
    s.t -= dt;
    if(s.t > 0) return;
    guestCompanion.strike = null;
    if(!s.target.dead && enemies.includes(s.target)) dealDamageToEnemy(s.target, s.dmg, true);
  }
  /* 壁の中・主人公から見えない所へは下がらない。床の無い所は stepAllyOnFloor が戻す */
  const _guestStep = new THREE.Vector3();
  function guestTryStep(dx, dz, len){
    _guestStep.copy(guestCompanion.pos); _guestStep.x += dx*len; _guestStep.z += dz*len;
    if(insideAnyWall(_guestStep) || !hasLineOfSight(state.pos, _guestStep)) return false;
    guestCompanion.pos.x = _guestStep.x; guestCompanion.pos.z = _guestStep.z;
    return true;
  }
  /* 敵の床の印(updateFoeMarks)を読む。満ちて消えた瞬間に中にいたら受ける。戻り値は、今から出るべき印。
     村の残響は印の代わりに専用の輪を持つので、同じ半径の円として読む */
  let guestArmed = new Set();
  function guestUnderFire(L, joined){
    const P = guestCompanion.pos, armed = new Set(), hot = new Set(), at = allyDodgeAt(joined);
    let danger = null;
    const read = (m, en)=>{
      if(!en || m.color === MARK_HOLD_COLOR || !onSameFloor(enemyFloorY(en), P.y)) return;
      const inside = foeMarkAt(m, P.x, P.z) >= 0;
      if(m.k >= 0.8){ hot.add(en); if(inside) armed.add(en); }
      if(inside && m.k >= at && (!danger || m.k > danger.k)) danger = m;
    };
    _foeMarks.forEach(m=> read(m, m.en));
    enemies.forEach(en=>{
      if(en.key === 'duskEcho' && en.atkWindup && en.atkWindupDur && !en.dead)
        read({kind:'fan', x:en.group.position.x, z:en.group.position.z, yaw:0, reach:bossMeleeHitRadius(en.atkReach), inner:0, half:Math.PI, k:1 - en.atkWindupT/en.atkWindupDur}, en);
    });
    guestArmed.forEach(en=>{
      if(hot.has(en) || en.dead || en.knockedDown || en.bigFlinched || en.stunT > 0 || !enemies.includes(en)) return;   // まだ満ちている途中・外へ出た・潰れた
      const r = hurtAlly(L, Math.min(0.5, (en.atk || 0) / Math.max(1, state.maxHp)), joined);
      if(!r) return;
      if(guestCompanion.anim) guestCompanion.anim.hurt = 1;
      spawnHitSpark(P.clone().setY(P.y + 1.1), 0xffc9a0, 0.6, null);
      sfx('hit', {weight:0.5}, P);
    });
    guestArmed = armed;
    return danger;
  }
  /* 膝をついている間だけ、頭上に起き上がるまでの輪 */
  let guestRing = null;
  function updateGuestRing(){
    const L = guestCompanion && guestCompanion.group.visible && guestCompanion.life, on = !!L && allyKneeling(L);
    if(!on){ if(guestRing) guestRing.visible = false; return; }
    if(!guestRing){
      guestRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.21, 40, 1), new THREE.MeshBasicMaterial({color:0xcfeaff, transparent:true, opacity:0.95, depthTest:false, depthWrite:false, side:THREE.DoubleSide}));
      guestRing.renderOrder = 30;
    }
    if(guestRing.parent !== scene) scene.add(guestRing);
    guestRing.visible = true;
    guestRing.geometry.setDrawRange(0, 6 * Math.max(1, Math.round(40 * (1 - L.kneelT / KNEEL_SEC))));
    const g = guestCompanion.group.position;
    guestRing.position.set(g.x, g.y + 2.0, g.z);
    guestRing.quaternion.copy(camera.quaternion);
  }

  function updateGuestCompanion(dt){
    allyClock += dt;
    if(!guestCompanion) return;
    /* 合流待ち(WORK 12.1)。シナリオの途中から同行する支援AIは、その地点で
       待っている。プレイヤーが近づくか、その先へ進んだら同行を始める ――
       酒場から瞬間移動して付いてくるようには見せない */
    const W = guestCompanion.waitAt;
    if(W){
      const near = Math.hypot(state.pos.x - W.x, state.pos.z - W.z) < W.radius;
      const passed = W.passZ != null && state.pos.z > W.passZ;
      if(!near && !passed){
        guestCompanion.group.position.set(guestCompanion.pos.x, allyFloorY(guestCompanion.pos), guestCompanion.pos.z);
        return;
      }
      guestCompanion.waitAt = null;
      if(passed && !near) guestCompanion.pos.copy(guestFollowPoint());   // 地点ジャンプで追い越した場合
    }
    /* 時計塔の歯車の輪・昇降台に運ばれている間は、支援も同じ足場に乗る(足場が動いて落ちない) */
    if(typeof towerRiding === 'function' && towerRiding()){
      const a = state.facing + Math.PI;
      guestCompanion.pos.set(state.pos.x + Math.sin(a) * 0.9, state.pos.y, state.pos.z + Math.cos(a) * 0.9);
      const rs = towerRideSlab();   // 足場の上に収める(縁の外の宙に置かない)
      if(rs){
        guestCompanion.pos.x = Math.max(rs.x0 + 0.3, Math.min(rs.x1 - 0.3, guestCompanion.pos.x));
        guestCompanion.pos.z = Math.max(rs.z0 + 0.3, Math.min(rs.z1 - 0.3, guestCompanion.pos.z));
      }
      guestCompanion.target = null; guestApartT = 0;
      guestCompanion.group.position.copy(guestCompanion.pos);
      return;
    }
    const cdef = CLASSES[guestCompanion.classKey] || CLASSES.warrior;
    const ATK_RANGE=cdef.meleeRange||1.8, ATK_CD=(cdef.atkCooldown||0.6)*1.6, DMG_MUL=0.55;
    const shooter = cdef.range === 'ranged', P = guestCompanion.pos;
    // 積み重ねた階(時計塔)の射手は、矢の届く距離まで狙う(縦穴の向こう岸。CLOCKTOWER-002)
    const towerShot = !!groundSlabs.length && shooter;
    const AGGRO = towerShot ? GUEST_TOWER_SHOT_RANGE : shooter ? 10 : 8.5;
    const sinceHit = allyClock - guestPlayerHitAt, joined = allyJoined(sinceHit);
    if(guestCompanion.attackCD>0) guestCompanion.attackCD -= dt;

    /* テストモードの「支援AI: 休止」(PR #100 の実機確認用、14-training-ground.js)。付いて歩くだけにする。
       通常プレイでは guestMayFight は常に true(state.testMode が false) */
    const mayFight = guestMayFight({testMode: state.testMode, guestPaused: testGuestPaused});
    const foes = []; let fighting = false;
    if(mayFight) enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      if(!isBossAccessible(en)) return;
      if(!isPartyHostile(en)) return;   // 敵対済みの敵だけ(core/enemy-aggro.js)
      if(en.offFloor || !onSameFloor(enemyFloorY(en), P.y)) return;   // 別の階の敵は狙わない(CLOCKTOWER-002)
      /* 支援AIは斜め後ろ(約2.4m)を歩く(WORK 12.1)。自分の位置だけで
         索敵すると、プレイヤーが敵の手前で止まったときに支援だけ射程の外に
         なる ―― 「プレイヤーの近くの敵」も同じ距離で拾う */
      const own = P.distanceTo(en.group.position), d = Math.min(own, state.pos.distanceTo(en.group.position));
      if(d < 14) fighting = true;
      if(d < AGGRO || (en === guestCompanion.target && own < AGGRO*1.4))
        foes.push({en, dist:d, down:!!en.knockedDown, sinceHit: en.playerHitAt === undefined ? Infinity : allyClock - en.playerHitAt, hpK: en.hp / Math.max(1, en.hpMax), boss:!!en.isBoss || !!en.hornPhase});
    });
    guestCompanion.target = pickAllyTarget(foes, guestCompanion.target, joined);

    const L = guestCompanion.life || (guestCompanion.life = createAllyLife());
    if(stepAllyLife(L, dt, {near: P.distanceTo(state.pos) < KNEEL_NEAR, fighting}) === 'rise') spawnHitSpark(P.clone().setY(P.y + 1), 0xbfe6ff, 0.6, null);
    const danger = mayFight ? guestUnderFire(L, joined) : null;
    guestStepStrike(dt);
    if(allyKneeling(L)){
      guestCompanion.target = null; guestCompanion.strike = null;
      guestCompanion.group.position.set(P.x, allyFloorY(P), P.z);
      return;
    }
    const gPrevX = P.x, gPrevZ = P.z;
    if(danger){   // 床の印から出る。攻撃はその後
      const d = markExit(danger, P.x, P.z);
      guestTryStep(d.x, d.z, (cdef.spd||5)*dt);
    } else if(guestCompanion.target){
      const target = guestCompanion.target, targetPos = target.group.position;
      const dist = Math.hypot(targetPos.x - P.x, targetPos.z - P.z);
      const dir = new THREE.Vector3().subVectors(targetPos, P); dir.y=0;
      if(dir.lengthSq()>0.0001) guestCompanion.group.rotation.y = Math.atan2(dir.x, dir.z);
      const dmg = ()=> Math.max(joined ? 4 : 1, Math.round((state.classDef.atk*DMG_MUL + (Math.random()*4-2)) * allyDamageMul(sinceHit)));
      const advance = ()=>{ if(dir.lengthSq()>0.0001){ dir.normalize(); P.addScaledVector(dir, (cdef.spd||5)*dt); } };
      if(shooter){
        /* 弓師・魔法使いは離れて撃つ。積み重ねた階(時計塔)では、歩いて行けない縦穴の向こう岸の相手も射る(CLOCKTOWER-002) */
        const sees = hasLineOfSight(P, targetPos);
        let move = allyShotMove(dist, sees, guestCompanion.backing);
        if(move === 'in' && sees && towerShot && dist <= GUEST_TOWER_SHOT_RANGE) move = 'hold';
        guestCompanion.backing = move === 'out' && dir.lengthSq()>0.0001 && guestTryStep(-dir.x/dist, -dir.z/dist, (cdef.spd||5)*0.7*dt);
        if(move === 'in') advance();
        else if(guestCompanion.attackCD<=0){ guestShootArrow(target, dmg()); guestCompanion.attackCD = ATK_CD * 1.25; }
      } else if(dist > ATK_RANGE) advance();
      else if(guestCompanion.attackCD<=0){
        guestCompanion.strike = {t:GUEST_STRIKE_SEC, target, dmg:dmg()};   // 振り下ろした時に当てる
        guestCompanion.attackCD = ATK_CD;
      }
    } else {
      // COMPANION(浮遊球)とは反対の右後方に追従させ、二体が同じ位置で
      // 重ならないようにしてある
      const followPoint = guestFollowPoint();
      const dist = guestCompanion.pos.distanceTo(followPoint);
      if(dist > 0.4){
        const dir = new THREE.Vector3().subVectors(followPoint, guestCompanion.pos); dir.y=0;
        if(dir.lengthSq()>0.0001){
          dir.normalize();
          guestCompanion.group.rotation.y = Math.atan2(dir.x, dir.z);
          const spd = Math.min(dist*3.2, (cdef.spd||5)*1.7);
          guestCompanion.pos.addScaledVector(dir, spd*dt);
        }
      }
    }

    stepAllyOnFloor(guestCompanion.pos, gPrevX, gPrevZ);
    guestCatchUp(dt);
    guestCompanion.bobT += dt;
    guestCompanion.group.position.set(guestCompanion.pos.x, allyFloorY(guestCompanion.pos) + Math.sin(guestCompanion.bobT*8)*0.015, guestCompanion.pos.z);
  }

  /* 支援の矢・光の玉(弓師・魔法使い。上の updateGuestCompanion)。見た目は短い光の線が相手まで飛び、
     着いた時にダメージ。矢の当たりは相手に直接入れる(壁の判定は撃つ前の視線で済ませている) */
  const GUEST_TOWER_SHOT_RANGE = 22;
  const guestArrows = [];
  let guestArrowGeo = null, guestArrowMat = null, guestBoltGeo = null, guestBoltMat = null;
  function guestShootArrow(target, dmg){
    if(!guestArrowGeo){
      guestArrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.9);
      guestArrowMat = new THREE.MeshBasicMaterial({color:0xf2e2a8});
    }
    const bolt = guestCompanion.classKey === 'mage';
    if(bolt && !guestBoltGeo){
      guestBoltGeo = new THREE.SphereGeometry(0.13, 10, 8);
      guestBoltMat = new THREE.MeshBasicMaterial({color:0xa8dcff});
    }
    const m = new THREE.Mesh(bolt ? guestBoltGeo : guestArrowGeo, bolt ? guestBoltMat : guestArrowMat);
    const from = guestCompanion.group.position;
    m.position.set(from.x, from.y + 1.2, from.z);
    scene.add(m);
    guestArrows.push({mesh:m, target, dmg, t:0});
    sfx(bolt ? 'cast' : 'bowRelease', null, from);
  }
  function updateGuestArrows(dt){
    for(let i=guestArrows.length-1;i>=0;i--){
      const a = guestArrows[i];
      a.t += dt;
      const tp = a.target.group.position;
      const dx = tp.x - a.mesh.position.x, dy = (tp.y + 0.9) - a.mesh.position.y, dz = tp.z - a.mesh.position.z;
      const d = Math.hypot(dx, dy, dz);
      const step = 26 * dt;
      if(d <= step || a.t > 1.5 || a.target.dead){
        if(!a.target.dead && d <= step + 0.5) dealDamageToEnemy(a.target, a.dmg, true);
        scene.remove(a.mesh);
        guestArrows.splice(i, 1);
        continue;
      }
      a.mesh.position.x += dx/d*step; a.mesh.position.y += dy/d*step; a.mesh.position.z += dz/d*step;
      a.mesh.lookAt(tp.x, tp.y + 0.9, tp.z);
    }
  }
  function clearGuestArrows(){ guestArrows.forEach(a=> scene.remove(a.mesh)); guestArrows.length = 0; }

  // COMPANION/GUEST COMPANION、双方の「プレイヤーの近くへスナップする」
  // 処理をここへ一本化した。以前は世界遷移のたびに個別のif(companion){...}
  // ブロックが12-progression-ui.js/02-world-common.jsへ10箇所以上
  // コピーされており、ゲストを新設するたびに同じ複製を増やすのは
  // 保守性が悪い(実際、修正漏れも起きやすい)ため、共通ヘルパーへ
  // まとめてから両者を同時に扱えるようにした
  function repositionAlliesToPlayer(){
    if(companion){
      companion.pos.copy(state.pos).add(new THREE.Vector3(-1.6,0,1.2));
      companion.target = null;
    }
    // 合流待ちの支援AIは、その場で待たせたまま(WORK 12.1)
    if(guestCompanion && !guestCompanion.waitAt){
      guestCompanion.life = createAllyLife(); guestCompanion.strike = null; guestArmed.clear();   // 場所が変われば元気な状態から(GXR-002-8)
      placeGuestNearPlayer();   // 床の高さ・壁を見て置く(積み重ねた階で、別の階や壁の中に置かない)
      guestApartT = 0;
    }
    /* 洋館で同行している鍛冶屋(仕様 8)。戦闘には関与しないが、階段の
       テレポートで置いていかれると二度と追いつけないので、ここへ相乗り
       させる ―― 世界遷移ごとに個別の if を撒かない、という既存の方針 */
    repositionManorSmith();
  }

  // ワールド(再)入場のたびに呼び、state(=セーブから復元された可能性がある
  // 永続状態)と実際に画面上へ出ているCOMPANION/GUEST COMPANIONを
  // 一致させる。以前はfinishEnteringGame()がcompanionを問答無用で
  // 消すだけで、続きから再開すると「仲間を雇う」で買ったはずの
  // COMPANIONが二度と出てこないバグがあった(state.skills.companionは
  // セーブされているのに、それを見て再構築する経路が無かったため)
  function syncAlliesToState(){
    if(companion){ scene.remove(companion.group); companion = null; }
    // 第一章(本編)では、旧セーブに残る「仲間を雇う」で同行させない(PROGRESSION-002)。
    // 正式な支援AI(guestClassKey)は下でそのまま組み直す
    if(legacyGrowth() && state.skills && state.skills.companion>=1){
      companion = buildCompanion();
    }
    if(guestCompanion){
      scene.remove(guestCompanion.group);
      if(guestCompanion.fig){   // 本物の組み立ての姿(GAME-VISUAL-REBUILD-001)。roleMats は disposePlayerPartTree が残す(武器の掛け替え用)ので、ここで捨てる
        disposePlayerPartTree(guestCompanion.group, guestCompanion.fig.parts);
        Object.values(guestCompanion.fig.parts.roleMats || {}).forEach(m => m && m.dispose && m.dispose());
      }
      guestCompanion = null;
    }
    if(state.guestClassKey && CLASSES[state.guestClassKey]){
      guestCompanion = buildGuestCompanion(state.guestClassKey);
    }
    repositionAlliesToPlayer();
    refreshHudName();   // HUD に支援AIの名前を出している(WORK 12.1)
  }

  /* =========================================================
