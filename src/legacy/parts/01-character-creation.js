// キャラメイクUI・ダイス割り振り
// (01-character-creation.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

  /* =========================================================
     CLASS DEFINITIONS

     修正案2(#28): 職業ごとの「攻撃力/HP/MP」を直接の固定値として持つのを
     やめ、体力(VIT)・力(STR)・魔力(MAG)・精神力(MND)・敏性(AGI)・
     集中力(FOC)の6基礎ステータスへ置き換えた。各職業の基礎値は
     どれも合計60ptの配分違いになっている(役割の違いを配分だけで表現)。
     実際のHP/MP/攻撃力は STAT_COEF の式でここから算出する
     (recomputeStats()、12-progression-ui.js参照)。
  ========================================================= */
  const CLASSES = {
    warrior:{
      key:'warrior', name:'剣士', icon:'⚔',
      // デザイン設定シート(Phase 6準拠)対応: 従来は色(0xb03a3a、赤系)・
      // trim(0xf0a05c、明るいオレンジ)だったが、シートのWarriorはメイン
      // が紺〜濃灰(#324458/#31465d系)、アクセントが落ち着いた金
      // (#ca9c47)。シートの実測値に合わせて差し替えた
      color:0x35455e, trim:0xc99c47,
      desc:'高いHPと広い攻撃範囲を誇る前衛。横薙ぎで複数の敵を巻き込める。',
      vit:18, str:16, mag:4, mnd:6, agi:8, foc:8, spd:5.0, range:'melee',
      atkCooldown:0.52, atkColorHex:'#e05a4a',
      meleeRange:3.6, meleeAngle:Math.PI/1.7, cleave:true, staggerMul:1.3,
      ult:{ name:'渾身の斬撃', icon:'💥', cd:20, radius:4.2, mult:3.2, vfxColor:0xe05a4a }
    },
    rogue:{
      key:'rogue', name:'盗賊', icon:'🗡',
      // デザイン設定シート(Phase 6準拠)対応: colorはシートのメイン
      // (暗い緑青系、#3d5350前後)に近いためほぼ据え置き、trimは従来の
      // 明るい金(0xc9a24b、Hood色問題の原因の一つだった値と同じ)から
      // シートのアクセント(落ち着いた紫、#60496c)へ差し替えた
      color:0x3d5350, trim:0x60496c,
      desc:'俊敏な身のこなしで急所を突く。攻撃速度に優れるが範囲は狭い。',
      vit:12, str:12, mag:4, mnd:6, agi:16, foc:10, spd:7.0, range:'melee',
      atkCooldown:0.38, atkColorHex:'#63c98a',
      meleeRange:2.8, meleeAngle:(Math.PI/2.3)/2, cleave:false, staggerMul:0.7,
      ult:{ name:'影閃乱舞', icon:'🌀', cd:16, radius:3.6, mult:3.6, vfxColor:0x63c98a }
    },
    mage:{
      key:'mage', name:'魔法使い', icon:'✦',
      // ユーザー指摘(色の再調整): デザイン設定シート準拠でcolor(ローブ)
      // をクリーム/タン、hatColorを濃いオリーブへ変更したが、「魔法使いの
      // カラーを水色(元々の配色に近い)、魔導士を紺、黒系に修正して」と
      // 明確な差し戻し指示があった。以前の「紫髪の魔女」参考画像基準の
      // 配色(ローブ0x3a5b9b=中間の青)より明るい水色寄りへ調整し、
      // hatColorは指定せずclothMat(ローブと同じ水色)へ落とす ――
      // ローブと帽子を同色にした単色の水色ウィザードにする。
      // hairColor(茶)/eyeColor(緑)はデザイン設定シート準拠のままで
      // 指摘が無かったため維持
      color:0x6cc4e8, trim:0x8260ab,
      hairColor:0x6b4a2f, eyeColor:0x4a9b64,
      // eyeSpacingMul: 見た目専用の追加フィールド(hairColor等と同じ扱い)。
      // Phase 7調査でEye X位置(±0.115*eyeScale)はheadR比で全クラス共通
      // (X/headR比は不変)と判明し、Mageの目が「離れて見える」のは数値
      // バグではなく意匠上の差別化要求(設定画で他クラスより目を寄せた
      // 可愛い顔にしたい)だったため、Eye X offsetにだけ掛ける倍率を
      // 追加した。未指定クラスは1.0(無変化)。Eye Geometry自体は不変
      eyeSpacingMul:0.82,
      desc:'魔力を纏い、遠距離から敵を撃つ。',
      vit:10, str:2, mag:19, mnd:15, agi:6, foc:8, spd:4.4, range:'ranged',
      atkCooldown:0.6, atkColorHex:'#7ec8ff', staggerMul:1.0,
      ult:{ name:'メテオフォール', icon:'☄️', cd:24, radius:3.6, mult:3.4, vfxColor:0x7ec8ff,
            // Placed at a fixed distance that stays on screen; holding grows
            // the blast and the damage rather than pushing the impact further
            // out of view. The channel costs MP the whole time it is open.
            aimed:true, aimDist:6.5, aimMax:2.2,
            aimRadiusMul:1.9, aimDmgMul:1.8, aimMpPerSec:16 }
    },
    archer:{
      key:'archer', name:'弓師', icon:'➶',
      // デザイン設定シート(Phase 6準拠)対応: 従来のcolor(0x8a6a2f、
      // カーキ)はシートのメイン(青系、#446887前後)と大きく異なり、
      // 全身が青系の要素を持たないカーキ一色に見えていた。シートの
      // 実測値(メイン=青、アクセント=茶)に合わせて差し替えた
      color:0x3f6080, trim:0x78512d,
      desc:'正確な射撃で距離を支配する。MPの代わりにスタミナで矢を放つ。',
      vit:11, str:8, mag:6, mnd:12, agi:10, foc:13, spd:5.6, range:'ranged',
      atkCooldown:0.5, atkColorHex:'#e8d38a',
      resourceLabel:'SP', resourceCost:4, regenMult:4.5, staggerMul:0.8,
      // 押している間に引き絞り、離すと直線上の敵をすべて貫く(BOW-ULT-001、core/bow-ult.js)。
      // radius はボウガンの必殺技(WEAPON_ULT_BY_KEY)が元にする値
      ult:{ name:'穿ちの一矢', icon:'🏹', cd:18, mult:2.6, vfxColor:0xffc45c, radius:7.5, ...BOW_ULT }
    },
    /* 5人目「影の旅人」(WORK 11)。

       **職業ではない。** 4職のどれの延長でもなく、上位職(8職体系)にも
       入らない ―― 「この世界の異常に関わる特殊なキャラクター」。
       UPPER_JOBS に載せていないので転身も起きない。

       kit(基礎職キー 'warrior')は、装備(WEAPON_TYPES・道の報酬)・配色・必殺技ゲージ・
       セーブの鍵として借りたまま(recomputeStats が state.classDef.key を kit に揃え、
       charKey に 'wanderer' を残す)。

       WANDERER-RENEWAL-001(AD-005)で、戦い方は自前になった ―― 「影と半拍ずれて
       戦う旅人」。素手で、戦っている間だけ右手の影が刃になり、3 段目・Skill 1・
       Skill 2 では足元の影が 0.45 秒遅れて同じ所をもう一度斬る。構え・クリップ・
       コンボ・Skill は charKey を鍵に引く(rigKeyOf、05-rendering-rig.js)。
       数値と型は core/wanderer-style.js、仕組みへの差し込みは 17-wanderer-style.js。
       下の meleeRange 等は kit(剣士)の値を上書きする(recomputeStats の
       Object.assign の順で own が勝つ)。
       Boss Ability を取得できるという特殊性は、既存の BOSS_ABILITIES の
       仕組みを壊さないことだけ確認してある(WORK 11 レポート §4)。

       hidden: テストモードの職業・同行ゲストの一覧には出さない
       (本編の進行でだけ現れる。道のテストモードでは出会いの場面で交代する) */
    wanderer:{
      key:'wanderer', name:'影の旅人', icon:'◐', kit:'warrior', hidden:true,
      // 酒場の片隅に座っていた姿(buildTavern の shadowGuide)と同じ配色 ――
      // 黒ずくめに、紫がかった影
      color:0x1a1622, trim:0x8a5ad6,
      hairColor:0x0a0810, eyeColor:0x8a5ad6,
      desc:'酒場の片隅にいた旅人。どこから来たのかは、本人にも分からない。',
      vit:13, str:13, mag:9, mnd:10, agi:11, foc:10, spd:5.3,
      /* 中間の間合い(剣士 3.6 / 半角 106° / 0.52 と 盗賊 2.8 / 39° / 0.38 の間)。
         影の刃は通り抜ける(cleave)。値は core/wanderer-style.js の WANDERER_COMBAT */
      range:WANDERER_COMBAT.range, meleeRange:WANDERER_COMBAT.meleeRange, meleeAngle:WANDERER_COMBAT.meleeAngle,
      cleave:WANDERER_COMBAT.cleave, atkCooldown:WANDERER_COMBAT.atkCooldown, staggerMul:WANDERER_COMBAT.staggerMul,
      /* 影の紫(表示のみ。HD-CR02-1 = a、DEC-005)。斬撃・軌跡・着地の光・影の刃・残像・
         影の追撃の弧はすべてこの色。衣服の紫(配色表の trim #654F86)とは別の値・別の
         Material(CHARACTER-VIS-001 P-D8) */
      atkColorHex:'#8a5ad6',
      ult:{ name:'影送り', icon:'◐', cd:20, radius:4.2, mult:3.2, vfxColor:0x8a5ad6 }
    }
  };
  /* 戦闘の骨格を借りている職のキー(影の旅人 → warrior)。
     4職はそれぞれ自分自身を返す */
  function kitKeyFor(classKey){
    const c = CLASSES[classKey];
    return (c && c.kit) || classKey;
  }
  /* 旧ハクスラ系(レベル・経験値・装備ドロップ・転身・パッシブ・スフィア・
     強化)が動いてよいか(WORK 12.1)。Chapter 1 の本編では動かさず、
     テストモード(開発用)だけで動く ―― 判定は core/chapter1-rules.js */
  /* 旧成長系が動くか。本編は常に偽。テストモードは開始画面で「旧成長システム」を選んだ時だけ
     (state.testRules。TEST-MODE-CURRENT-001。既定は本編と同じ現行ルール) */
  function legacyGrowth(){ return legacyGrowthEnabled(state.testMode, state.testRules); }
  /* 開発用 UI(テストモード入口・デバッグモード)を使ってよいか(UI-002-B)。
     URL に ?dev=1 がある時だけ true ―― 判定は core/dev-ui.js。起動時に
     1回だけ読み、どこにも保存しない(通常 URL で開き直せば本番扱い) */
  const DEV_UI = devUiEnabled(location.search);
  /* テスト専用のホーム画面アプリから開いたか(?dev=1&app=test、TEST-PWA-ENTRY-001。判定は
     core/pwa-entry.js)。この時はタイトルに通常のプレイの開始(「はじめる」= 通常のセーブを消して
     始める、「つづきから」)を出さない ―― テスト用のアイコンから通常のセーブを触らないため */
  const TEST_APP = isTestApp(location.search);

  // 基礎ステータス→実数値の変換係数と、武器種ごとの補正配分(#29)。
  // 魔法使いの杖はユーザー指示によりINT70%+MND30%(他クラスは主軸1本 or 2軸60/40)
  const STAT_KEYS = ['vit','str','mag','mnd','agi','foc'];
  const STAT_LABELS = {vit:'体力', str:'力', mag:'魔力', mnd:'精神力', agi:'敏性', foc:'集中力'};
  const STAT_COEF = { hpBase:18, hpPerVit:7.0, mpBase:8, mpPerMagMnd:2.4, atkCoef:1.6 };
  // レベルアップ成長は「その職業の基礎配分に比例」させる(#28)。フラット加算だと
  // 魔力/精神力に触れない職業までMPが際限なく伸びる等、職業間の役割が薄れるため、
  // 各ステータスは自分の基礎値に応じてだけ伸びる(=職業の得意分野がより伸びる)
  const STAT_GROWTH_RATE = 0.065;
  const WEAPON_AFFINITY = {
    warrior: {str:1.0},
    rogue:   {str:0.6, agi:0.4},
    mage:    {mag:0.7, mnd:0.3},
    archer:  {foc:0.6, mnd:0.4},
  };
  function affinityStatValue(classKey, stats){
    const aff = WEAPON_AFFINITY[classKey] || {str:1};
    return STAT_KEYS.reduce((sum,k)=> sum + (aff[k]||0)*(stats[k]||0), 0);
  }

  /* =========================================================
     上位ジョブ (#9 / Phase B)

     4基礎職はそれぞれレベル50到達で1つの上位職へ転身できる。
     資料の指示通り「親職と完全に別キャラクターにしない」方式を採り、
     state.classDef.key(warrior/rogue/mage/archer)自体は変更しない ――
     WEAPON_TYPES/STANCE/CLIPS/BOSS_ABILITIESなど、基礎職キーに紐づく
     大量の既存システムに一切触れずに済む。転身の実体は state.job
     (null|'battleKnight'|'berserker'|'archmage'|'hawkEye')という
     上乗せフラグで、以下だけに影響する:
       ・見た目(applyJobPromotionVisual, 06-player-enemy.js)
       ・ステータス(statBonusの加算 + JOB_PASSIVEの倍率、recomputeStats)
       ・表示名(jobLabel())
     セーブは v3(09-save-load.js)で state.job を追加。 */
  const UPPER_JOBS = {
    warrior: {key:'battleKnight', name:'戦騎士', icon:'🛡', unlockLv:50,
      trim:0xffcf6a, capeColor:0x6a1a1a,
      statBonus:{vit:10, str:6},
      flavor:'守るための剣。重装を纏い、大剣を掲げる者へ。'},
    rogue: {key:'berserker', name:'バーサーカー', icon:'🪓', unlockLv:50,
      trim:0xff5a3a, capeColor:0x3a0a10,
      statBonus:{str:10, agi:6},
      flavor:'盗賊の身軽さを残した狂戦士。防具を減らし、双武器を振るう。'},
    mage: {key:'archmage', name:'魔導士', icon:'🔮', unlockLv:50,
      // デザイン設定シート(Phase 6準拠)対応: trimをシートのArchmage
      // アクセント(青緑の結晶、#82c6d4)へ差し替えた(旧0xb08affは薄紫で
      // シートのメイン=紫と被って見分けが付きにくかった)。浮遊結晶・
      // 魔法陣のアクセントとして違和感が無いため、trimはそのまま維持。
      // capeColor(前開きローブの襟/合わせ、胸元の高さに乗る別Material)は
      // 「胸元とその他で色が違う、全く同じ色に」という指摘で発覚した
      // 見落とし ―― ローブ/帽子/胸当てを06-player-enemy.js側で単一の
      // ARCHMAGE_NAVY(0x1c2440)に統一した際、このcapeColorだけ更新し
      // 忘れており、無彩色寄りのダークグレー(0x242228、青みが無いため
      // 隣の紺と並ぶと黒っぽく浮いて見えていた)のまま取り残されていた。
      // ARCHMAGE_NAVYと全く同じ値に合わせる
      trim:0x82c6d4, capeColor:0x1c2440,
      statBonus:{mag:10, foc:6},
      flavor:'人間から魔法そのものへ近づいていく術者。'},
    archer: {key:'hawkEye', name:'鷹の目', icon:'🦅', unlockLv:50,
      trim:0x6adfc0, capeColor:0x0a3a30,
      statBonus:{foc:10, agi:6},
      flavor:'見ることを極限まで研ぎ澄ました狩人。傍らに鷹を伴う。'}
  };
  // 上位職の「役割を強める」常時倍率。statBonus(素の6ステータス加算)だけだと
  // レベル成長(STAT_GROWTH_RATE)の伸びに埋もれてしまうため、職業の個性が
  // 数字にもはっきり表れるよう、控えめな役割特化倍率を別途載せている。
  // 2026-08-30改訂: 「通常職と上位職の差が地味」という指摘を受け、atkMulを
  // 全職業+60〜80%まで引き上げた。atkは通常攻撃・スキル・必殺技すべての
  // ダメージが経由する唯一の派生値(recomputeStats参照)なので、この一項目
  // だけでDPS全体が体感できる水準まで底上げされる。各職の得意分野を示す
  // 副次ステータス(HP/MP)もあわせて引き上げ、「大きく強くなった」を
  // 攻撃力以外の数字にも表す
  const JOB_PASSIVE = {
    battleKnight: {hpMul:0.22, atkMul:0.65},              // 戦騎士: 守りを保ったまま、大剣の一撃も大幅に重くなる
    berserker:    {atkMul:0.80},                          // バーサーカー: 最も純粋な攻撃特化。上げ幅も職業中最大
    archmage:     {mpMul:0.28, atkMul:0.65},              // 魔導士: 魔力の器も、そこから放つ威力も大きく伸びる
    hawkEye:      {atkMul:0.70, mpMul:0.15}               // 鷹の目: 集中(SP)を伸ばしつつ、一射の重さを最大化する
  };
  function upperJobFor(classKey){ return UPPER_JOBS[classKey] || null; }
  // HUD/会話などでの表示名。転身前は基礎職名のまま
  function jobLabel(classDef, job){
    if(job){
      const uj = UPPER_JOBS[classDef.key];
      if(uj && uj.key === job) return uj.name;
    }
    return classDef.name;
  }
  function mergeStatPoints(base, pts){
    const out = {};
    STAT_KEYS.forEach(k=> out[k] = (base[k]||0) + (pts[k]||0));
    return out;
  }
  // キャラ作成のクラスカード・確認画面など、レベル/装備/スキルを考慮しない
  // 「素の状態」でのHP/攻撃力を見せたい場面向けの簡易プレビュー
  function previewClassStats(c){
    return {
      hp: Math.round(STAT_COEF.hpBase + c.vit*STAT_COEF.hpPerVit),
      atk: Math.round(affinityStatValue(c.key, c)*STAT_COEF.atkCoef),
    };
  }

  let selectedClass = null;
  let selectedGender = null;
  let selectedPersonality = null;
  let playerName = '';

  /* =========================================================
     固有キャラクター(2部制導入 #41)

     以前はここで職業・性別・性格・名前をプレイヤーが選び、ダイスを
     振ってステータス配分するキャラメイク画面を組み立てていた。2部制の
     原案(第一部は5人の固有キャラクターを巡る一本道の物語で、主人公と
     ゲストが章ごとに交代する)に合わせてキャラメイクは廃止し、
     タイトル画面からも該当のUI(職業/性別/性格カード・名前欄・
     ダイスパネル)を撤去した(index.html参照)。

     CHAPTER_CAST が新しい「キャラ作成」にあたる ―― 各章の主人公の
     性別・性格をあらかじめ固定してある。プレイヤーが名前を入力する
     欄はもう無いため、表示名は原案の台本と同じくクラス名そのものを
     使う(例:「剣士:「……」」)。
       chapter:      **Chapter 1 の中の進行段**(1-indexed)。名前は「章」だが、
                     ここに並んでいるのは第1章〜第5章ではなく、Chapter 1 の
                     Scenario 1〜5(＝主人公が交代する区切り)。Chapter 番号
                     そのものを表す runtime state ではない(WORK 9 で指摘、
                     WORK 10/11 の指示によりフィールド名は変えていない)
       classKey:     その段の主人公のクラス(CLASSESのキー)。5人目は
                     'wanderer'(影の旅人、WORK 11)。職業ではなく特殊な
                     キャラクターで、戦闘の骨格だけ既存の職から借りている
       gender/personality: 固定の性別・性格(既存のCLASSES/PERSONALITY_LINES
                     をそのまま使うための割り当て。原案には性別の指定が
                     ないため、既存システムと矛盾しない範囲でこちらで割り振った)
       guestClassKey: その章で同行するゲストの元クラス(将来のパーティ
                     メンバーAI実装で使う想定。まだ未実装 ―― ARCHITECTURE.md参照)。
                     第一章はnull ―― 原案では「①剣士＋？？？」だったが、
                     ？？？(5人目「影の旅人」)は最初から一緒にいる仲間には
                     せず、剣士が単身で始める形に変更した(彼が酒場の
                     謎めいたNPCから少しずつ姿を見せていく、という
                     talkToShadowGuide()側の演出との相性を優先した判断)
       dungeonKey:   その章のメインダンジョン(③④は原案では2つの
                     ダンジョームがまたがるが、章とダンジョンの1:1対応は
                     まだ実装していないため、代表的な1つだけを仮に載せてある)
     現時点で実際にプレイできるのは第一章(剣士、単独)のみ。第二章以降への
     自動進行・ゲストのパーティAI・シナリオ選択の章連動ロックは、
     別途スコープの大きい実装が必要なため未着手(次のフェーズで対応)。
  ========================================================= */
  const CHAPTER_CAST = [
    null, // 1-indexed
    {chapter:1, classKey:'warrior', gender:'male',   personality:'cautious', guestClassKey:null,     dungeonKey:'mansion'},
    {chapter:2, classKey:'mage',    gender:'female', personality:'cheerful', guestClassKey:'warrior', dungeonKey:'duskvillage'},
    {chapter:3, classKey:'archer',  gender:'female', personality:'calm',    guestClassKey:'mage',    dungeonKey:'ghostship'},
    {chapter:4, classKey:'rogue',   gender:'male',   personality:'brave',   guestClassKey:'archer',  dungeonKey:'clocktower'},
    /* 5人目(影の旅人)。道の途中で出会い、そこから主人公になる
       (core/chapter1-progress.js の MET_INSIDE)。性別の指定は原案に無い ――
       リグの体格を決めるためだけの割り当てで、台詞や設定では触れない */
    {chapter:5, classKey:'wanderer', gender:'male',  personality:'calm',    guestClassKey:'rogue',   dungeonKey:'road'},
  ];

  // 指定した章の固定キャストをselectedClass等へ反映する。classKeyが
  // 未実装(null)の章は何もせずfalseを返す ―― 呼び出し側はfalseの場合、
  // 章を進めてはいけない
  function applyChapterCast(n){
    const cast = CHAPTER_CAST[n];
    if(!cast || !cast.classKey) return false;
    selectedClass = cast.classKey;
    selectedGender = cast.gender;
    selectedPersonality = cast.personality;
    playerName = CLASSES[cast.classKey].name; // 名前入力欄が無いため、表示名はクラス名をそのまま使う
    return true;
  }

  // ステータス配分系(zeroAlloc/allocPoints/allocDraft/diceTotal等)は
  // ダイスキャラメイクの名残ではなく、鍛冶士の鑑定所パネルで使う
  // レベルアップ時の恒久ステータス振り分け機能(12-progression-ui.jsの
  // refreshAppraisal/[data-apstat]参照)が今も依存している共有基盤なので、
  // キャラメイクUIを撤去した後もそのまま残してある。diceTotalは以前は
  // キャラ作成時のダイス合計+12から始まっていたが、キャラメイクが
  // 無くなったため固定12から始まり、以後はレベルアップ時の+1のみで増える
  function zeroAlloc(){ const o={}; STAT_KEYS.forEach(k=>o[k]=0); return o; }
  let diceTotal = 12;
  let allocPoints = zeroAlloc();
  /* The +/- buttons used to edit allocPoints directly, which recomputeStats()
     reads - so points took effect whether or not 反映する was pressed. They
     now edit a draft, and only 反映する copies it across. */
  let allocDraft = zeroAlloc();
  function allocDraftDirty(){
    return STAT_KEYS.some(k=> allocDraft[k] !== allocPoints[k]);
  }
  function resetAllocDraft(){
    allocDraft = Object.assign(zeroAlloc(), allocPoints);
  }
  function commitAllocDraft(){
    allocPoints = Object.assign(zeroAlloc(), allocDraft);
  }
  function allocPointsSpent(pts){
    return STAT_KEYS.reduce((sum,k)=> sum + (pts[k]||0), 0);
  }

  /* Hold-to-repeat for the +/- buttons. Spending twenty points one click at a
     time is busywork, so a press that is held starts repeating after a short
     delay and then accelerates - slowly at first so a single tap is still
     exactly one point, faster the longer it is held. */
  function bindRepeatButton(btn, step){
    let timer = null, held = 0;
    function stop(){
      if(timer){ clearTimeout(timer); timer = null; }
      held = 0;
    }
    function tick(){
      held++;
      // 500ms before the first repeat, then 180ms easing down to 45ms
      const delay = held === 1 ? 500 : Math.max(45, 180 - (held - 2) * 14);
      timer = setTimeout(()=>{
        if(step() === false){ stop(); return; }   // nothing left to give
        tick();
      }, delay);
    }
    btn.addEventListener('pointerdown', e=>{
      e.preventDefault();
      try{ btn.setPointerCapture(e.pointerId); }catch(_){ }
      step();
      stop();
      tick();
    });
    ['pointerup','pointercancel','pointerleave'].forEach(evt=>
      btn.addEventListener(evt, stop));
    window.addEventListener('pointerup', stop);
    window.addEventListener('blur', stop);
  }

  // タイトル画面の「はじめる」。キャラメイクが無いので、常に第一章
  // (剣士)の固定キャストで新規開始する
  const startBtn = document.getElementById('cc-start-btn');
  startBtn.addEventListener('click', ()=>{
    if(TEST_APP) return;   // テスト専用アプリでは通常のプレイを始めない(ボタンも隠してある)
    if(!applyChapterCast(1)) return; // 安全側: 万一キャストが壊れていたら何もしない
    if(hasSaveGame()){
      askConfirm('新しく始める',
        '既存のセーブデータを上書きして、最初から始めます。<br>よろしいですか?',
        beginGame,
        {okLabel:'新しく始める', cancelLabel:'やめる'});
    } else {
      beginGame();
    }
  });

  // Shows/hides the "つづきから" banner on the title screen based on
  // whatever's currently in the save slot. Called at boot and again
  // whenever returnToTitle() might have just written a fresh save.
  function formatSaveSummary(data){
    const cls = CLASSES[data.selectedClass];
    const clsLabel = cls ? `${cls.icon} ${cls.name}` : '???';
    // Chapter 1 にはレベルが無いので、続きからの見出しにも出さない(WORK 12.1)
    return `${clsLabel} ｜ ${data.playerName || '名もなき冒険者'}`;
  }
  function refreshContinueBanner(){
    const banner = document.getElementById('continue-banner');
    if(!banner) return;
    if(TEST_APP){ banner.style.display = 'none'; return; }   // テスト専用アプリでは出さない
    banner.classList.remove('continue-error');
    const data = loadSaveData();
    if(data){
      document.getElementById('continue-summary').textContent = formatSaveSummary(data);
      banner.style.display = 'flex';
    } else {
      banner.style.display = 'none';
    }
  }
  // continueGame() falls back here on failure - the title screen has no HUD
  // for spawnToast() to render into, so the error has to live in the banner
  // itself rather than as a toast the player would never see.
  function showContinueError(message){
    const banner = document.getElementById('continue-banner');
    const summary = document.getElementById('continue-summary');
    if(!banner || !summary) return;
    banner.classList.add('continue-error');
    summary.textContent = message;
    banner.style.display = 'flex';
  }
  document.getElementById('cc-continue-btn').addEventListener('click', ()=>{ if(!TEST_APP) continueGame(); });
  /* テスト専用アプリのタイトル: 「はじめる」を隠し、テスト版であることと通常版の開き方を書く */
  if(TEST_APP){
    startBtn.hidden = true;
    const note = document.getElementById('testapp-note');
    if(note) note.hidden = false;
  }

  /* =========================================================
     TEST MODE(上位職デバッグ用、2026-08-31)
     タイトル画面から直接、職業・転身・レベルを指定してトレーニング空間
     (カカシ配置済み)へ入るための軽量な別画面。本来のキャラ作成
     (ダイス振り・ステータス配分)は経由しない。実際の状態リセット・
     ワールド遷移はbeginTestMode()(14-hud-boot.js)側で行い、ここは
     選択UIの組み立てだけを担当する

     SCENARIO TEST MODE(WORK 1)
     シナリオを選ぶと、トレーニング空間へ入った直後にそのダンジョンへ
     出撃する。本編のChapter進行(applyChapterCast/酒場イベント/加入順)は
     一切再現しない ―― 開発中のシナリオ・キャラクター・戦闘システムを
     本編を最初から遊ばずに検証するためだけの経路。セーブ保護は既存の
     state.testModeがそのまま効く(beginTestMode側のコメント参照)
  ========================================================= */
  (function setupTestModeScreen(){
    const titleScreen = document.getElementById('title-screen');
    const testScreen = document.getElementById('testmode-screen');
    const openBtn = document.getElementById('open-testmode-btn');
    const backBtn = document.getElementById('testmode-back-btn');
    const testClassGrid = document.getElementById('testmode-class-grid');
    const testJobGrid = document.getElementById('testmode-job-grid');
    const testGuestGrid = document.getElementById('testmode-guest-grid');
    const testChapterGrid = document.getElementById('testmode-chapter-grid');
    const testScenarioGrid = document.getElementById('testmode-scenario-grid');
    const testSummary = document.getElementById('testmode-summary');
    const testWaypointGrid = document.getElementById('testmode-waypoint-grid');
    const testLevelInput = document.getElementById('testmode-level');
    const testLevelVal = document.getElementById('testmode-level-val');
    const testStartBtn = document.getElementById('testmode-start-btn');
    if(!titleScreen || !testScreen || !openBtn || !testClassGrid) return; // DOM構成がずれていたら黙って何もしない(安全側)
    // 入口の行は index.html で hidden(初期非表示)。?dev=1 の時だけ出す(UI-002-B)
    const openRow = openBtn.closest('.testmode-link-row');
    if(DEV_UI && openRow) openRow.hidden = false;

    let tmClass = null, tmJob = null;   // tmJob: null=基礎職のまま(転身しない)
    let tmGuest = null;   // null=単独。ゲストのパーティメンバーAI(08-loot-equipment.jsのGUEST COMPANION)を
                           // 章の自動進行を待たずに直接検証できるようにするためのテストモード専用オプション
    let tmScenario = null;  // null=トレーニング空間。キーを選べばそのシナリオへ直接出撃する
    let tmWaypoint = null;  // null=そのシナリオの入口。指定すると途中から始める(WORK 4)
    let tmChapter = DEFAULT_TEST_CHAPTER;   // チャプターの内部 ID(TEST-CHAPTER-SELECT-001)
    /* ルール(TEST-MODE-CURRENT-001)。既定は本編の第一章と同じ。旧成長システムを選んだ時だけ、
       転身とレベルの欄を出す(本編に無いものを、本編の育成の画面のように見せない) */
    let tmRules = TEST_RULES.CURRENT;
    const testRulesGrid = document.getElementById('testmode-rules-grid');
    function applyRulesView(){
      const legacy = tmRules === TEST_RULES.LEGACY;
      ['testmode-job-section', 'testmode-level-section'].forEach(id=>{
        const el = document.getElementById(id);
        if(el) el.hidden = !legacy;
      });
      if(!legacy){ tmJob = null; renderJobGrid(); }
      if(testRulesGrid) testRulesGrid.querySelectorAll('[data-test-rules]').forEach(el=>
        el.classList.toggle('selected', el.dataset.testRules === tmRules));
      refreshStartLabel();
    }
    if(testRulesGrid){
      testRulesGrid.querySelectorAll('[data-test-rules]').forEach(card=>{
        card.addEventListener('click', ()=>{
          tmRules = normalizeTestRules(card.dataset.testRules);
          applyRulesView();
        });
      });
    }

    if(testGuestGrid){
      const noneCard = document.createElement('div');
      noneCard.className = 'testmode-job-card selected';
      noneCard.textContent = '単独(なし)';
      noneCard.addEventListener('click', ()=>{
        testGuestGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
        noneCard.classList.add('selected');
        tmGuest = null;
      });
      testGuestGrid.appendChild(noneCard);
      Object.values(CLASSES).forEach(c=>{
        if(c.hidden) return;   // 影の旅人は本編の進行でだけ現れる(WORK 11)
        const card = document.createElement('div');
        card.className = 'testmode-job-card';
        card.dataset.guestKey = c.key;
        card.textContent = `${c.icon} ${c.name}`;
        card.addEventListener('click', ()=>{
          testGuestGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
          card.classList.add('selected');
          tmGuest = c.key;
        });
        testGuestGrid.appendChild(card);
      });
    }

    /* シナリオ一覧(Scenario Test Mode)。一覧の情報源はSCENARIO_DEFSひとつだけ
       ―― ここに別の表を持たない。ワールド構築関数が無いもの(unlocked:false
       のpyramid/volcano)は出さない。

       組み立てをこのIIFEの中ではなく「テストモードを開いた瞬間」に遅らせて
       あるのは、SCENARIO_DEFSが12-progression-ui.jsのconst、つまり連結後
       このファイルより後ろで初期化されるため ―― 即時実行のこの関数から
       参照するとTDZ(Temporal Dead Zone)で落ちる。開いた時点なら全ファイルの
       評価が済んでいるので安全に読める。 */
    let scenarioGridBuilt = false;
    function buildScenarioGrid(){
      if(scenarioGridBuilt || !testScenarioGrid) return;
      scenarioGridBuilt = true;
      buildChapterGrid();
      renderScenarioCards();
    }

    /* チャプター(TEST-CHAPTER-SELECT-001)。並びと中身は core/test-scenario-select.js の
       TEST_CHAPTERS だけが決める ―― チャプターを足すときはそこに 1 行足す。
       始められるシナリオが 1 つも無いチャプターは出さない */
    function buildChapterGrid(){
      if(!testChapterGrid) return;
      testChapterGrid.innerHTML = '';
      TEST_CHAPTERS.forEach(ch=>{
        if(!testScenariosFor(ch.id, SCENARIO_DEFS).length) return;
        const card = document.createElement('div');
        card.className = 'testmode-job-card' + (ch.id === tmChapter ? ' selected' : '');
        card.dataset.chapterId = ch.id;
        card.textContent = ch.label;
        card.addEventListener('click', ()=>{
          if(tmChapter === ch.id) return;
          testChapterGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
          card.classList.add('selected');
          tmChapter = ch.id;
          renderScenarioCards();
        });
        testChapterGrid.appendChild(card);
      });
    }

    /* 選んだチャプターのシナリオ。表示名は SCENARIO_DEFS の name、選択の印は key
       (data-scenario-key)。チャプターを替えたら、選んでいたシナリオは外す
       (別のチャプターのシナリオを選んだまま出撃しないように) */
    function renderScenarioCards(){
      testScenarioGrid.innerHTML = '';
      const inChapter = testScenariosFor(tmChapter, SCENARIO_DEFS);
      if(tmScenario && !inChapter.some(sc=> sc.key === tmScenario)){
        tmScenario = null;
        renderWaypointGrid();
      }
      const noneCard = document.createElement('div');
      noneCard.className = 'testmode-job-card' + (tmScenario ? '' : ' selected');
      noneCard.dataset.scenarioKey = '';
      noneCard.textContent = '🛠 トレーニング空間';
      noneCard.addEventListener('click', ()=>{
        testScenarioGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
        noneCard.classList.add('selected');
        tmScenario = null;
        renderWaypointGrid();
        refreshStartLabel();
      });
      testScenarioGrid.appendChild(noneCard);
      inChapter.forEach(sc=>{
        const card = document.createElement('div');
        card.className = 'testmode-job-card' + (tmScenario === sc.key ? ' selected' : '');
        card.dataset.scenarioKey = sc.key;
        card.textContent = sc.name;
        // ボス戦直前から始められるシナリオには印を付ける(選ぶ前に分かるように)
        if(startOptionsFor(sc.key, waypointsFor).some(o=> o.kind === START_KIND.BOSS_PRE)){
          const tag = document.createElement('span');
          tag.className = 'tm-kind';
          tag.textContent = 'ボス直前可';
          card.appendChild(tag);
        }
        card.addEventListener('click', ()=>{
          testScenarioGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
          card.classList.add('selected');
          tmScenario = sc.key;
          presetChapter1Cast(sc.key);
          renderWaypointGrid();
          refreshStartLabel();
        });
        testScenarioGrid.appendChild(card);
      });
      refreshStartLabel();
    }

    /* Chapter 1 のシナリオを選んだら、そのシナリオの顔ぶれを選び直す
       (WORK 12.1)。宵待ちの村なら 魔法使い＋剣士。あとから職業・同行ゲストを
       選び直すこともできる(テストモードは開発用なので縛らない)。
       道は出会う前の顔ぶれ(盗賊＋弓師)。本編の進行・セーブには触らない */
    function presetChapter1Cast(scenarioKey){
      const stage = CHAPTER1_ORDER.indexOf(scenarioKey) + 1;
      if(stage < 1) return;
      const cast = resolveCast(stage, CHAPTER_CAST);
      if(!cast || !cast.classKey) return;
      const classCard = testClassGrid.querySelector(`.class-card[data-key="${cast.classKey}"]`);
      if(classCard) classCard.click();
      if(testGuestGrid){
        const guestCard = cast.guestClassKey
          ? testGuestGrid.querySelector(`.testmode-job-card[data-guest-key="${cast.guestClassKey}"]`)
          : testGuestGrid.querySelector('.testmode-job-card:not([data-guest-key])');
        if(guestCard) guestCard.click();
      }
    }

    /* 開始地点(WORK 4)。ヘッドレス/実機のどちらでも、村の奥のほうを
       確かめるのに入口から歩き直すのは現実的でないため、選んだシナリオに
       登録があれば途中から始められるようにしてある(core/scenario-waypoints.js)。
       登録の無いシナリオでも、入口(シナリオ開始)の 1 枚だけは出る(TEST-CHAPTER-SELECT-001) */
    function renderWaypointGrid(){
      if(!testWaypointGrid) return;
      testWaypointGrid.innerHTML = '';
      tmWaypoint = null;
      if(!tmScenario){ refreshStartLabel(); return; }
      /* 開始地点は core/test-scenario-select.js startOptionsFor が地点表
         (core/scenario-waypoints.js)から作る。先頭はシナリオの入口、次にボス戦直前。
         地点の登録が無いシナリオは入口だけ(ここに出ない地点からは始められない) */
      startOptionsFor(tmScenario, waypointsFor).forEach(opt=>{
        const card = document.createElement('div');
        card.className = 'testmode-job-card' + (opt.id ? '' : ' selected') +
          (opt.kind === START_KIND.BOSS_PRE || opt.kind === START_KIND.BOSS_START ? ' tm-boss' : '');
        card.dataset.waypointId = opt.id || '';
        card.dataset.startKind = opt.kind;
        card.textContent = opt.name;
        if(opt.kind === START_KIND.BOSS_PRE || opt.kind === START_KIND.BOSS_START){
          const tag = document.createElement('span');
          tag.className = 'tm-kind';
          tag.textContent = opt.kind === START_KIND.BOSS_PRE ? 'ボス戦直前' : 'ボス戦開始';
          card.appendChild(tag);
        }
        card.addEventListener('click', ()=>{
          testWaypointGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
          card.classList.add('selected');
          tmWaypoint = opt.id;
          refreshStartLabel();
        });
        testWaypointGrid.appendChild(card);
      });
      refreshStartLabel();
    }

    // 行き先が変わるボタンなので、押す前にどちらへ入るのかが分かるようにする
    function refreshStartLabel(){
      if(!testStartBtn) return;
      const sc = tmScenario ? SCENARIO_DEFS.find(s=>s.key===tmScenario) : null;
      testStartBtn.textContent = sc ? `🛠 ${sc.name} へ出撃` : '🛠 トレーニング開始';
      if(testSummary){
        const ch = sc ? TEST_CHAPTERS.find(c=> c.id === chapterOfScenario(sc.key)) : null;
        const opt = sc ? startOptionsFor(sc.key, waypointsFor).find(o=> o.id === tmWaypoint) : null;
        // 選んだルールも添える(横画面でルールの欄がスクロールで隠れても分かるように。TEST-MODE-CURRENT-001)
        const rules = tmRules === TEST_RULES.LEGACY ? '🧪 旧成長' : '📖 第一章ルール';
        testSummary.textContent = `${rules} ／ ` + (sc
          ? `${ch ? ch.label : ''} ／ ${sc.name} ／ ${opt ? opt.name : 'シナリオ開始'}`
          : 'トレーニング空間');
      }
    }

    openBtn.addEventListener('click', ()=>{
      if(!DEV_UI) return;   // 非表示でも念のため、通常 URL では開かない
      buildScenarioGrid();
      refreshStartLabel();
      titleScreen.style.display = 'none';
      testScreen.style.display = 'flex';
    });
    backBtn.addEventListener('click', ()=>{
      testScreen.style.display = 'none';
      titleScreen.style.display = 'flex';
    });

    function renderJobGrid(){
      testJobGrid.innerHTML = '';
      if(!tmClass) return;
      const base = CLASSES[tmClass];
      const uj = upperJobFor(tmClass);
      const baseCard = document.createElement('div');
      baseCard.className = 'testmode-job-card selected';
      baseCard.textContent = `${base.icon} ${base.name}(基礎)`;
      baseCard.addEventListener('click', ()=>{
        testJobGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
        baseCard.classList.add('selected');
        tmJob = null;
      });
      testJobGrid.appendChild(baseCard);
      if(uj){
        const ujCard = document.createElement('div');
        ujCard.className = 'testmode-job-card';
        ujCard.textContent = `${uj.icon} ${uj.name}(転身)`;
        ujCard.addEventListener('click', ()=>{
          testJobGrid.querySelectorAll('.testmode-job-card').forEach(el=>el.classList.remove('selected'));
          ujCard.classList.add('selected');
          tmJob = uj.key;
          preloadJobLook(tmClass, uj.key);
        });
        testJobGrid.appendChild(ujCard);
      }
    }

    Object.values(CLASSES).forEach(c=>{
      if(c.hidden) return;   // 影の旅人は職業ではないので、ここには並べない(WORK 11)
      const card = document.createElement('div');
      card.className = 'class-card';
      card.dataset.key = c.key;
      card.innerHTML = `
        <div class="class-icon">${c.icon}</div>
        <div class="class-name">${c.name}</div>
        <div class="class-desc">${c.desc}</div>
      `;
      card.addEventListener('click', ()=>{
        testClassGrid.querySelectorAll('.class-card').forEach(el=>el.classList.remove('selected'));
        card.classList.add('selected');
        tmClass = c.key;
        tmJob = null;
        renderJobGrid();
        testStartBtn.disabled = false;
      });
      testClassGrid.appendChild(card);
    });

    testLevelInput.addEventListener('input', ()=>{ testLevelVal.textContent = testLevelInput.value; });

    testStartBtn.addEventListener('click', ()=>{
      if(testStartBtn.disabled || !tmClass) return;
      // 画面に出ていない組み合わせは始めない(core の表で同じ判定をもう一度通す)
      const check = resolveTestStart({scenarioKey: tmScenario, waypointId: tmWaypoint}, SCENARIO_DEFS, waypointsFor);
      if(!check.ok){ console.error(`testmode: cannot start (${check.reason})`); return; }
      testScreen.style.display = 'none';
      // レベル・転身は旧成長システムの時だけ(現行ルールではステータスに乗らないので 1・基礎職で入る)
      const legacy = tmRules === TEST_RULES.LEGACY;
      beginTestMode(tmClass, legacy ? tmJob : null, legacy ? (Number(testLevelInput.value) || 1) : 1,
                    tmGuest, tmScenario, tmWaypoint, tmRules);
    });
  })();

  /* =========================================================
