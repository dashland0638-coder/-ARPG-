// Three.js初期化・ワールド共通処理(壁/扉/階段/当たり判定/カットシーン)
// (02-world-common.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     THREE.JS SETUP
  ========================================================= */
  let scene, camera, renderer, clock;
  let sunLight = null;
  /* 太陽の位置 = プレイヤー + sunOffset(13-update-loop.js updateSunShadow)。既定は (30, 45, 20)。
     道(新)だけが時間帯で替える(ROAD-VISUAL-004 §5-3)。ワールドを替える時に既定へ戻す(disposeWorld) */
  const SUN_OFFSET_DEFAULT = Object.freeze([30, 45, 20]);
  let sunOffset = SUN_OFFSET_DEFAULT.slice();
  let player, playerMixerParts = {};
  let hemiLight = null, rimLight = null;
  let enemies = [];
  let chests = [];
  let anomalyRifts = [];        // メインダンジョン内に浮かぶ、入ると異空間へ転送する裂け目
  let inAnomalyRoom = false;
  let anomalyReturnPos = null;
  let anomalyRoomState = null;  // {group, wallList, returnRift, mons, rewardGiven}
  let itemDrops = [];
  let companion = null;
  let guestCompanion = null;  // 2部制(#41)のゲスト実体。state.guestClassKeyに追従(08-loot-equipment.js参照)
  let projectiles = [];
  let walls = []; // {minX,maxX,minZ,maxZ} solid collision boxes (mansion walls)
  let groundSize = 480;   // grown again so the ancient temple fits south of the mansion
  let platform;

  const wrap = document.getElementById('canvas-wrap');


  function initThree(){
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    scene.fog = new THREE.FogExp2(0x0d1117, 0.014);
    // fills the VFX light pool (see takeLight/giveLight below) to its cap right
    // away, so the scene's active point-light count never changes again after
    // this - see the comment on prewarmLightPool for why that matters
    prewarmLightPool();
    // 戦闘エフェクト(EFFECT-REBUILD-001)。起動時に全部を作って常駐させる(13-update-loop.js initCombatVfx)
    initCombatVfx();

    camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 500);

    installLightRange(THREE);   // 届かない点光源の計算を飛ばす(最初の描画の前に)
    renderer = new THREE.WebGLRenderer({antialias:true});
    renderer.setSize(window.innerWidth, window.innerHeight);
    /* 画質は QUALITY_STEPS(14-hud-boot.js)を唯一の基準にする。以前はここで
       1.5/1024/28 を直接書いていて、それがたまたま QUALITY_STEPS[1](既定の
       qualityIdx)と同じ値だったから合っていただけだった ―― 保存された設定が
       無い初回起動では loadAndApplySettings() が早期returnして
       applyQualitySetting() を通らないので、表に書いた値と実際の初期状態が
       静かにずれる余地が残っていた。onResize() が既に同じ引き方をしている
       (05-rendering-rig.js)ので、作法もそちらに揃う。 */
    const q0 = QUALITY_STEPS[qualityIdx];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, q0.ratio));
    // Renders linear by default, which leaves everything looking washed out
    // and grey. Writing sRGB and running a filmic curve costs nothing and is
    // the single largest visual change available.
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Every point/spot light intensity in this file (the many lamp()/brazier()
    // helpers scattered through the world builders) was hand-tuned against
    // r128's non-physical falloff. r155 switched that math on by default and
    // would dim every one of them - staying on the library's own opt-out
    // keeps the existing lighting exactly as tuned. Migrating to physical
    // units is a real improvement, but it means re-tuning every light in
    // every dungeon, which belongs in its own dedicated pass, not folded
    // silently into a version bump.
    renderer.useLegacyLights = true;
    renderer.toneMappingExposure = 0.78;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    wrap.appendChild(renderer.domElement);

    // lights
    const hemi = new THREE.HemisphereLight(0x8fa8c9, 0x1a140f, 0.42);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe3b0, 1.1);
    sun.position.set(30,45,20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(q0.shadowSize, q0.shadowSize);
    // small frustum that follows the player each frame (see updateSunShadow)
    // instead of covering the whole spread-out world at once - this is the
    // single biggest performance lever, since the old huge frustum forced a
    // full re-render of every room/tree/rock into the shadow map every frame
    sun.shadow.camera.left = -q0.shadowSpan; sun.shadow.camera.right = q0.shadowSpan;
    sun.shadow.camera.top = q0.shadowSpan; sun.shadow.camera.bottom = -q0.shadowSpan;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0015;
    scene.add(sun);
    scene.add(sun.target);
    sunLight = sun;
    hemiLight = hemi;

    // a dim light from behind and opposite the sun, purely to separate the
    // silhouette from the background - characters currently sink into it
    const rim = new THREE.DirectionalLight(0xff9a5a, 0.16);
    rim.position.set(-26, 16, -22);
    scene.add(rim);
    rimLight = rim;


    // Worlds are no longer all built at boot. buildWorld() constructs exactly
    // one at a time and disposeWorld() tears it down on switch, so only the
    // scenario the player is actually in exists in the scene.
    buildWorld('tavern');

    clock = new THREE.Clock();
    onResize(true);
    window.addEventListener('resize', ()=> onResize());
    window.addEventListener('orientationchange', ()=> setTimeout(()=>onResize(true), 250));
    if(window.visualViewport){
      window.visualViewport.addEventListener('resize', ()=> onResize());
      window.visualViewport.addEventListener('scroll', ()=> onResize());
    }
    document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) onResize(true); });
  }

  /* =========================================================
     WORLD MANAGER

     Each scenario is its own self-contained world: only one is ever
     built at a time. Switching disposes the current world's meshes and
     per-world collision/interaction arrays, then builds the target.

     This is what makes scenarios independent - no cross-world collision
     leaking, nothing visible from a neighbouring area, and only one
     world's objects being rendered/updated at any moment.

     Rather than rewriting every scene.add() call across the builders, we
     snapshot scene.children before/after a build and record the delta as
     that world's objects.
  ========================================================= */
  const WORLD_DEFS = {
    tavern:   { build: ()=>{ buildTavern(); checkJobPromotion(true); } },
    mansion:  { build: ()=>{
      /* 最初のメインシナリオ。森 → 一階 → 二階 → 一階奥 → 地下 → 主の間 と
         一本道で繋がる区画を、階ごとにまとめて建てる。当たり判定は二次元
         なので、階が違う区画はx/z上でも離れた場所に置き、行き来は階段の
         テレポート(前進方向はauto)で繋いである。間取りは MANSION_ROOMS
         (03-dungeons-mansion-temple.js)の1枚の表が唯一の情報源。 */
      /* 屋内の壁・柱・什器は動かないので、区画ごとに1回だけ静的バッチへ
         溶かす(描画だけ。当たり判定の walls 配列は addWallBox が今まで
         通り積むので、ゲーム側は何も変わらない)。世界全体を1メッシュに
         せず区画単位で切っているのは、視錐台カリングを効かせたままに
         するため。森は屋外で壁がほとんど無いので素のまま。 */
      const beforeForest = new Set(scene.children);
      buildForest();
      mansionOutdoor = scene.children.filter(o=> !beforeForest.has(o));   // 離れ島の中では描かない(03 updateMansionRoof)
      /* 今いる部屋を中心に描く(CAMERA-001)。壁のバッチは部屋ごとに分ける(roomCellBatch) */
      const beforeManor = new Set(scene.children);
      const cellBatch = fn=> ()=> roomCellBatch(MANSION_ROOMS, fn);
      mansionZone('hall',     cellBatch(buildMansion));
      mansionZone('upper',    cellBatch(buildMansionUpper));
      mansionZone('servant',  cellBatch(buildMansionServantWing));
      /* 異常空間(D-01)。鍛冶屋と分かれた扉の向こう ―― 見覚えのある部屋に
         違う繋がり方で出る一本道。バッチしないのは、ボス撃破後の正常化で
         この区画だけを丸ごと消すため(normalizeMansionStructure) */
      mansionZone('anomaly',  buildMansionAnomaly);
      mansionZone('basement', cellBatch(buildMansionBasement));
      mansionZone('lord',     cellBatch(buildMansionLordsRoom));
      buildManorDecor();   // 飾り・敷物・床の明暗(見た目だけ。GXR-005-1)
      liftManorShadows(mansionOutdoor.filter(o=> !(o.material && o.material.map)), MANOR_SHADOW_LIFT * 0.7);   // 荷車・墓標・門(地面は除く)
      liftManorShadows(scene.children.filter(o=> !beforeManor.has(o) && !(manorSmith && o === manorSmith.group)), MANOR_SHADOW_LIFT);
      initRoomCells('mansion', MANSION_ROOMS, scene.children.filter(o=> !beforeManor.has(o)));
      initMansionLamps();
      /* 背面カメラとキャラの間に入った扉も、壁と同じく透かす(CAMERA-VISUAL-REBUILD-001。閉じた扉が画面を塞いでいた) */
      doors.forEach(d=>{ d.entry.see = true; d.group.traverse(o=>{ if(o.isMesh && o.material) attachSeeThrough(o.material, manorSeeUniforms); }); });
    } },
    /* 第一章の本編は「帰れない」船(GHOSTSHIP-REBUILD-002、14-dungeon-ghostship.js)。
       テストモードの旧成長・周回は既存の船のまま */
    ghostship:{ build: ()=>{ if(ghostShipChapter1()) buildGhostShipCh1(); else { gsActive = false; buildGhostShip(); } } },
    waterway: { build: ()=>{ buildWaterwayPier(); buildWaterwayUnderground(); } },
    temple:   { build: ()=>{ buildTemple(); } },
    conservatory: { build: ()=>{ buildConservatory(); } },
    /* 部屋ごとの区画(CLOCKTOWER-001): 今いる部屋 ＋ 開口・開いている扉の先だけを描く(洋館と同じ部品)。
       静的バッチを部屋ごとに分けるので、描画の呼び出しもまとまる(以前は壁・床が一枚ずつ別のメッシュ) */
    /* 時計塔(CLOCKTOWER-002): 中央の縦穴の周りに階を積んだ塔。描画は「今の階と、その下に見える階」
       だけ(階ごとの静的バッチ。towerTierBatch / updateTowerTiers、03-dungeons-mansion-temple.js) */
    clocktower:   { build: ()=>{ buildClocktower(); } },
    duskvillage:  { build: ()=>{
      const beforeDusk = new Set(scene.children);
      buildDuskVillage();
      initDuskCells(scene.children.filter(o=> !beforeDusk.has(o)));   // 入れる建物の中と外(CAMERA-001)
    } },
    road2:        { build: ()=>{ buildRoad2(); } },  // 道 — その先へ(Chapter 1 の最後。シナリオ 'road' が建てる、scenarioWorldKey。DEC-032)
    // テストモード(タイトル画面 → 🛠テストモード)専用。上位職のデバッグ
    // 用に、職業/転身/レベルを直接指定してここへ入る(14-training-ground.js
    // /14-hud-boot.jsのbeginTestMode参照)
    training: { build: ()=>{ buildTrainingGround(); } },
  };
  /* Every scenario used to share one dark blue fog, which flattened them into
     the same place with different props. Each now owns its sky, fog density,
     sun colour and a rim light in a complementary hue - the cheapest way to
     make five dungeons feel like five locations. */
  const WORLD_MOOD = {
    tavern:       {sky:0x0d1117, fog:0.016, sun:0xffe3b0, sunI:0.62, hemi:0.34, hemiSky:0x8fa8c9, hemiGnd:0x1a140f, rim:0xff9a5a, rimI:0.16, exp:0.80},
    // GAME-VISUAL-REBUILD-001: 夜の森。主光は彩度を抑えた冷たい白の月光(以前は昼の暖色の太陽で、夜に見えなかった。青く寄せすぎると煉瓦・木の色が消える)。灯り・窓の暖色は点光源のまま
    mansion:      {sky:0x0b0e18, fog:0.018, sun:0xc8cede, sunI:0.60, hemi:0.26, hemiSky:0x66708e, hemiGnd:0x16110c, rim:0x7a86d8, rimI:0.22, exp:0.78},
    ghostship:    {sky:0x0e1620, fog:0.026, sun:0xbcd6ea, sunI:0.46, hemi:0.26, hemiSky:0x6f8cae, hemiGnd:0x101a22, rim:0x7ecbe8, rimI:0.26, exp:0.74},
    waterway:     {sky:0x050b10, fog:0.034, sun:0x9fd4e0, sunI:0.34, hemi:0.22, hemiSky:0x4f7a92, hemiGnd:0x081014, rim:0x9a6ae0, rimI:0.30, exp:0.72},
    // GAME-VISUAL-REBUILD-001: 昼の光が差し込む遺跡。日向は暖色の太陽、影は空の青み(以前は空の光も黄色で、画面全体が黄一色)
    temple:       {sky:0x1a160e, fog:0.013, sun:0xffecc8, sunI:0.78, hemi:0.26, hemiSky:0x9a8a6a, hemiGnd:0x2e2014, rim:0xffb347, rimI:0.18, exp:0.76},
    // GAME-VISUAL-REBUILD-001: 硝子越しの月光(冷たい白)+ 緑の靄。以前は光も空も緑で、床・壁・植物が同じ緑の板に見えた
    conservatory: {sky:0x0b150f, fog:0.022, sun:0xc8dce8, sunI:0.62, hemi:0.26, hemiSky:0x5a8a80, hemiGnd:0x121a12, rim:0xa8ff5a, rimI:0.26, exp:0.78},
    // GAME-VISUAL-REBUILD-001: 時計塔(七時十三分の夕暮れ)。以前は表に行が無く洋館の値で照らされていた。空・霧・露出は高さの帯(ALTITUDE_BANDS)
    clocktower:   {sky:0x0d1016, fog:0.020, sun:0xffa868, sunI:0.72, hemi:0.27, hemiSky:0x6a6aa0, hemiGnd:0x22160e, rim:0xff9a50, rimI:0.22, exp:0.78},
    // duskvillageの基準値(入口=夕焼け)。実際の色はupdateDuskProgress()が
    // 進行度に応じて夕焼け→夜へ毎フレーム補間する(DUSK_BANDS参照、
    // 15-dungeon-duskvillage.js) ―― ここはワールド構築直後、補間が
    // 最初に走るまでの一瞬だけ使われる暫定値
    duskvillage:  {sky:0x2a1a28, fog:0.020, sun:0xff9a5a, sunI:0.5, hemi:0.30, hemiSky:0x8a5a6a, hemiGnd:0x1a1018, rim:0xff8a4a, rimI:0.22, exp:0.78},
    // 道(WORK 11): 宵待ちの村の夜明けのあと、次の土地へ向かう朝。
    // これまでのどのシナリオよりも明るく、霧も薄い
    // 新しい道(ROAD-VISUAL-003)。R3-0 は今の道と同じ。エリアごとの時間帯の補間は後の段(露出は固定。DEC-025)
    road2:        {sky:0x9ab8d0, fog:0.0048, sun:0xfff0d0, sunI:0.95, hemi:0.52, hemiSky:0xcfe0ee, hemiGnd:0x4a5a3a, rim:0xffd9a0, rimI:0.16, exp:0.96},
    // テストモード: 色味の判断を邪魔しない、明るく中立なライティング
    training:     {sky:0x181c22, fog:0.006, sun:0xf2f4f8, sunI:0.85, hemi:0.42, hemiSky:0xaeb8c8, hemiGnd:0x22262e, rim:0x8fb0d0, rimI:0.14, exp:0.86},
  };

  /* =========================================================
     ALTITUDE
     The clocktower is the one world where the player's height means
     something, so the sky answers to it: at the base the fog is thick and
     the light is dim, at the lookout the air is thin and blue and the cloud
     deck is somewhere below. Interpolated every frame from the player's own
     height, so climbing a stair is visibly a climb.
  ========================================================= */
  const ALTITUDE_BANDS = [
    {y:  0, sky:0x0d1016, fog:0.020, exp:0.70},   // the base, in the tower's own shadow
    {y: 18, sky:0x1d2836, fog:0.015, exp:0.78},   // level with the cloud deck
    {y: 32, sky:0x46617f, fog:0.009, exp:0.90},   // breaking through it
    {y: 45, sky:0x8fbadf, fog:0.005, exp:1.04},   // above the clouds
  ];
  let altSkyColor = null, altFog = null;

  function updateAltitude(dt){
    if(currentWorldKey !== 'clocktower' || !scene.fog) return;
    const y = state.pos.y;
    let a = ALTITUDE_BANDS[0], b = ALTITUDE_BANDS[ALTITUDE_BANDS.length-1];
    for(let i=0;i<ALTITUDE_BANDS.length-1;i++){
      if(y >= ALTITUDE_BANDS[i].y && y <= ALTITUDE_BANDS[i+1].y){
        a = ALTITUDE_BANDS[i]; b = ALTITUDE_BANDS[i+1]; break;
      }
    }
    if(y < ALTITUDE_BANDS[0].y){ a = b = ALTITUDE_BANDS[0]; }
    if(y > ALTITUDE_BANDS[ALTITUDE_BANDS.length-1].y){
      a = b = ALTITUDE_BANDS[ALTITUDE_BANDS.length-1];
    }
    const t = (b.y === a.y) ? 0 : Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
    if(!altSkyColor) altSkyColor = new THREE.Color();
    altSkyColor.setHex(a.sky).lerp(new THREE.Color(b.sky), t);
    const fog = a.fog + (b.fog - a.fog) * t;
    const exp = a.exp + (b.exp - a.exp) * t;
    scene.background = altSkyColor;
    scene.fog.color.copy(altSkyColor);
    scene.fog.density = fog;
    if(renderer) renderer.toneMappingExposure = exp * (state.brightness || 1);
  }

  function applyWorldMood(key){
    const m = WORLD_MOOD[key] || WORLD_MOOD.mansion;
    scene.background = new THREE.Color(m.sky);
    scene.fog = new THREE.FogExp2(m.sky, m.fog);
    if(sunLight){ sunLight.color.setHex(m.sun); sunLight.intensity = m.sunI; }
    if(hemiLight){
      hemiLight.color.setHex(m.hemiSky);
      hemiLight.groundColor.setHex(m.hemiGnd);
      hemiLight.intensity = m.hemi;
    }
    if(rimLight){ rimLight.color.setHex(m.rim); rimLight.intensity = m.rimI; }
    if(renderer) renderer.toneMappingExposure = m.exp * (state.brightness || 1);
    // 道(新)は時間帯の光を持つ(ROAD-VISUAL-004)。入る時・設定の明るさを変えた時も、今の時間帯の値へ戻す
    if(key === 'road2' && typeof road2ApplyDaylight === 'function') road2ApplyDaylight();
  }

  let currentWorldKey = null;
  let currentWorldObjects = [];

  /* =========================================================
     ワールド専用ジオメトリの解放

     scene.remove() はGPU側のバッファを離さない。ワールドを建て直す
     たびに前の世界のジオメトリが積み上がっていて、実測では酒場と洋館を
     3往復しただけで renderer.info.memory.geometries が
     154 → 808 → 863 → 1526 → 1581 → 2259 まで増えていた(1回の洋館で
     約670)。iPhoneの発熱はここも効いている。

     とはいえ「scene を全部たどって dispose」は禁じ手で、この
     コードベースには世界を跨いで使い回すジオメトリがある:
       SPARK_GEO / DUST_GEO   … 火花・土埃のプール(13-update-loop.js)
       swingGeoCache          … 斬撃の扇(10-input.js)
       magicCircleGeo         … 魔法陣の輪(10-input.js)
       projGeoCache           … 弾(11-combat-actions.js)
     これらを間違って捨てると、次のワールドの戦闘で描画が壊れる。

     そこで「捨ててよい」の判定を推測ではなく到達性で行う。世界の
     オブジェクトをシーンから外したあとで、
       ・まだシーンのどこかから辿れる → 誰かが使っている。触らない
       ・上のキャッシュ/プールに入っている → 使い回す。触らない
       ・どちらでもない → この世界のためだけに作られ、もう誰も
                          参照していない。ここだけ dispose する
     Set で持つので、同じジオメトリを複数のメッシュが共有していても
     dispose は1回だけになる。 */
  function collectGeometries(roots, into){
    roots.forEach(r=>{
      if(!r || !r.traverse) return;
      r.traverse(n=>{ if(n.geometry) into.add(n.geometry); });
    });
    return into;
  }

  // 世界を跨いで使い回すジオメトリ。プールに退避中(シーンから外れて
  // いる)メッシュのぶんも含めて、まとめて「触らない」側に入れる
  function sharedGeometries(){
    const keep = new Set([SPARK_GEO, DUST_GEO,
      magicCircleGeo.outer, magicCircleGeo.inner, magicCircleGeo.rune]);
    swingGeoCache.forEach(g=> keep.add(g));
    for(const k in projGeoCache) keep.add(projGeoCache[k]);
    /* 宵待ちの村の敵の共有部品(CH1-COMP W3)。敵の group は世界の破棄で dispose の候補に
       入るので、全個体で共有している頭巾・帽子・鎖・泡・残響の写しなどのジオメトリをここで守る。
       足元の輪(07 groundTelegraphGeoCache)と網(07 memoryNetGeoCache)も同じく共有 */
    villageGeoCache.forEach(g=> keep.add(g));
    /* 敵・ボスの造形の共有部品(ROAD-ENEMY-DESIGN-001 19-foe-redesign.js)。全個体が同じ形を使うので世界の破棄で捨てない */
    fdCache.forEach(g=>{ if(g && g.isBufferGeometry) keep.add(g); });
    // 幽霊船の乗組員の残影の共有部品(GHOSTSHIP-REBUILD-002)。材質も同じ表にあるので、ジオメトリだけ守る
    gsCrewCache.forEach(g=>{ if(g && g.isBufferGeometry) keep.add(g); });
    groundTelegraphGeoCache.forEach(g=>{ keep.add(g.ring); keep.add(g.fill); });
    // 森の木・岩の共有の形(render/forest-trees.js)。全区画の InstancedMesh が同じ形を使う
    { const ft = forestTreeSharedAssets(); keep.add(ft.leaf); keep.add(ft.bare); keep.add(ft.rock); }
    memoryNetGeoCache.forEach(g=>{ keep.add(g.net); keep.add(g.ring); keep.add(g.fill); });
    collectGeometries(sparkPool, keep);
    collectGeometries(dustPool, keep);
    collectGeometries(swingPool, keep);
    magicCirclePool.forEach(e=> e && e.group && collectGeometries([e.group], keep));
    return keep;
  }

  /* シーンから外し終えた roots のジオメトリのうち、もうどこからも
     参照されていないものだけを解放する。戻り値は解放した数(計測用)。 */
  function disposeDetachedGeometries(roots){
    const cands = collectGeometries(roots, new Set());
    if(!cands.size) return 0;
    scene.traverse(n=>{ if(n.geometry) cands.delete(n.geometry); });
    sharedGeometries().forEach(g=> cands.delete(g));
    let n = 0;
    cands.forEach(g=>{ g.dispose(); n++; });
    return n;
  }

  function disposeWorld(){
    /* 静的バッチのメッシュは、この世界のためだけに endStaticBatch() が
       new した BufferGeometry を1つずつ抱えている。GPUバッファの解放は
       この関数の最後の disposeDetachedGeometries() にまとめて任せる
       ので、ここでは参照を落とすだけにして二重disposeを避ける。
       マテリアルは各ビルダーが使い回す共有物なので絶対に触らない。
       batching / batchBuckets は、ビルダーが途中で例外を投げたときに
       「バッチ中」のまま次の世界へ持ち越さないためのリセット。 */
    const batchRoots = batchedMeshes;
    batchedMeshes = [];
    batching = false; batchBuckets = null;
    /* ランプの実体は scene に直接足したので currentWorldObjects 側の
       remove で外れる。ここでは参照だけ落として、世界を跨いで古い
       ライトや区画表が残らないようにする */
    mansionLampSpecs = []; mansionLampPool = [];
    mansionLampZones = null; mansionLampZone = null; mansionBuildZone = null;
    /* 洋館だけが持つ実体(同行中の鍛冶屋・異常空間・瓦礫)。メッシュは
       currentWorldObjects 側の remove で外れるので、ここでは参照と
       出撃中だけの進行状態を落とす ―― 次の出撃へ持ち越さないため */
    resetMansionSortieState();
    sunOffset = SUN_OFFSET_DEFAULT.slice();   // 道(新)の時間帯で替えた太陽の向きを既定へ戻す
    if(sunLight) sunLight.shadow.normalBias = 0;   // 道(新)の低い太陽の時だけの値を戻す
    resetGhostShipSortieState();   // 幽霊船の出撃中の参照を手放す(GHOSTSHIP-REBUILD-002)
    /* この世界のためだけに建てたものを控えておく。どれもこの関数の中で
       シーンから外れるので、最後にまとめてGPUバッファを返しにいく
       (敵・宝箱・足場・鍵も、世界ごとに作り直される) */
    const disposedRoots = batchRoots.concat(
      currentWorldObjects,
      enemies.map(e=>e.group), chests.map(c=>c.group),
      platforms.map(p=>p.mesh),
      keyPickups.map(k=>k.group)).filter(Boolean);
    batchRoots.forEach(m=> scene.remove(m));
    currentWorldObjects.forEach(o=>scene.remove(o));
    currentWorldObjects = [];
    // per-world state - rebuilt fresh by the next world
    walls = [];
    doors = [];
    stairs = [];
    townReturnPoints = [];
    townReturnBusy = false;
    loreObjects = [];
    proximityEvents = [];
    clearApparitions();
    clearPreJoinFigures();   // 加入前の人物の遅れる影(14-dungeon-road.js)
    stallTriggers = [];
    road2DropFigures();
    enemies.forEach(en=>{ dropFoeFigure(en); if(en.shockRing) scene.remove(en.shockRing); if(en.chargeLane) scene.remove(en.chargeLane); if(en.meleeTelegraphMesh) removeTelegraphMesh(en.meleeTelegraphMesh); scene.remove(en.group); });
    clearFoeMarks();      // 敵の攻撃の床の印(07)
    clearFoeFx();         // 幽霊船・時計塔の敵の床の輪・残像(ENEMY-VISUAL-001)。敵の表を空にする前に(残像は敵ごとに持つ)
    enemies = [];
    clearMapObjectives();
    chests.forEach(c=>{ if(c.group) scene.remove(c.group); });
    chests = [];
    // 異空間の裂け目/部屋: enemies配列の一括クリア(上)で中の雑魚は既に
    // 取り除かれているので、ここでは部屋自体の見た目とマップ上の裂け目
    // だけ後始末すればいい。walls配列自体は下でまとめてリセットされる
    anomalyRifts.forEach(r=>{ if(r.group) scene.remove(r.group); });
    anomalyRifts = [];
    if(anomalyRoomState){
      if(anomalyRoomState.group) scene.remove(anomalyRoomState.group);
      if(anomalyRoomState.returnRift && anomalyRoomState.returnRift.group) scene.remove(anomalyRoomState.returnRift.group);
      anomalyRoomState = null;
    }
    inAnomalyRoom = false;
    anomalyReturnPos = null;
    // 借用中のプールライトを返し忘れると、そのままシーンに残り続けて
    // (intensityをリセットする者がいなくなる)実質プールが恒久的に縮む。
    // 世界の切り替え中に飛行中の魔弾/矢や、拾われる前のドロップが
    // あってもここで必ず返却する
    projectiles.forEach(p=>{ scene.remove(p.mesh); if(p.light) giveLight(p.light); }); projectiles = [];
    itemDrops.forEach(d=>{ scene.remove(d.mesh); if(d.light) giveLight(d.light); }); itemDrops = [];
    if(state.mageOrbs){ state.mageOrbs.forEach(orb=>scene.remove(orb.mesh)); state.mageOrbs = []; }
    state.observeLightT = 0;   // 観測の灯は世界をまたいで持ち越さない
    clearPhantomDecoys();      // 幻影も世界をまたいで残さない(WORK 4)
    clearWandererEchoes();     // 影の旅人の影の追撃・残像も(WANDERER-RENEWAL-001)
    state.attackSnapshot = null;
    if(state.posHistory) state.posHistory.length = 0;   // 足取りも持ち越さない(WORK 5)
    clearMemoryNets();
    clearKeeperEchoes();       // 残響も世界をまたいで残さない(WORK 6)
    clearBossPhaseBursts();    // 段階移行の爆発の予兆も世界をまたいで残さない(CH1-COMP W2-4a)
    clearDecals();   // scorches belong to the room that got burned
    nearbyDoor = null; nearbyStairs = null; nearbyLore = null;
    autoStairBusy = false; stairAutoArmed = true;   // auto階段の状態は世界ごとに素の状態へ
    surfaces = []; defaultSurfaceFn = null; resetAmbience();   // 足元の材質と環境音も世界ごと
    platforms.forEach(p=>scene.remove(p.mesh)); platforms = []; pits = [];
    // 止刻の残響の残像の輪は en.vfx に載せていないので、ここで一緒に外す(時計塔、CLOCKTOWER-001)
    enemies.forEach(en=>{ if(en.isBoss){ clearBossVfx(en); if(en.key === 'towerWarden') clearTowerBossFx(en); } });
    clearGuestArrows();   // 支援の矢(時計塔)を次のワールドへ持ち越さない
    clearTowerMech();     // 時計塔の機構(動く床・昇降の乗り手)の参照を捨てる
    thornGates = []; sporeZones = []; thornTime = 0; sporeTickT = 0;
    groundSlabs = []; voidRespawn = null; voidT = 0; lastSolid = null;
    lookout = null; onSeaEntry = ()=>{}; seaY = -999; finaleStarted = false;
    state.escapeFalling = false;
    state.walkTo = null;
    collapsing = false; collapseT = 0;
    stopCutscene();
    clockHands = []; sequenceLocks = []; mechTime = 0; foeTime = 0;
    state.launch = null;
    keyPickups.forEach(k=>{ if(!k.taken) scene.remove(k.group); });
    keyPickups = []; nearbyKey = null; state.hasBossKey = false;
    state.routePath = [];
    state.routeNode = null;
    state.bossMods = [];
    state.chandelierUsed = false;
    clearMobBars(); clearSparks(); clearSwingVFX(); clearMagicCircleVFX();
    bossBarChip = 100;
    document.getElementById('boss-bar-wrap').classList.remove('show');
    noticeHudChanged();   // 上の帯の通知をボスバーの下から戻す(UI-VISUAL-001)
    nearbyChest = null; nearbyStallTrigger = null; nearbyBartender = false; nearbySmith = false; nearbyShadowGuide = false; nearbyRoad2Camp = null;
    mansionRoof = null; restroomRoof = null; platform = null;
    mansionOutdoor = null; mansionOutdoorHidden = false; mansionIslands = [];
    disposeMansionForestDraw();   // 森の木・岩の InstancedMesh(共有の形・材質は残す。ENVIRONMENT-FIX-001)
    mansionShell = null; mansionShellHidden = false;
    roomCells = null; clearSceneShot();
    currentWorldKey = null;
    /* ここまでで、この世界のものはすべてシーンから外れている。
       外れたものだけを対象に、共有物を避けてGPUバッファを返す */
    disposeDetachedGeometries(disposedRoots);
  }

  function buildWorld(key){
    if(currentWorldKey===key) return;
    disposeWorld();
    const def = WORLD_DEFS[key];
    if(!def) return;
    const before = new Set(scene.children);
    try{
      def.build();
      currentWorldObjects = scene.children.filter(o=>!before.has(o));
      applySurfaceDetail(currentWorldObjects, qualityIdx > 0, renderer);
      applyDotFiltering();
      currentWorldKey = key;
      if(!state.routePath || !state.routePath.length) routeReset(); // disposeWorld が潰した分を戻す
      setWorldBounds(key);
      applyWorldMood(key);
      initWorldAtmosphere(key);   // 場所の空気: 地面の濃淡・粒子・地表の霧・影の向き(GAME-VISUAL-REBUILD-001、02-world-atmosphere.js)
      if(!shadowOn) applyShadowSetting();   // new meshes default to casting
      spawnEnemiesForWorld(key);
      spawnChestsForWorld(key);
      spawnAnomalyRiftForWorld(key);
      setupWalkTalkForWorld(key);   // 歩きながらの掛け合い(第一章のシナリオの帯・話題の列を作り直す。14-walk-talk.js)
      playBgm(key, bgmVariantForWorld(key));   // procedural music if this world has no track registered (asset-manifest.js)
      combatIntensity = 0; setBgmIntensity(0);   // fresh room, not still "loud" from the last one
      /* 戦闘・ボスの曲(MUSIC-AUDIO-REBUILD-001): 新しい場所は探索の曲から。戦闘のある場所では戦闘の曲を先に読み、
         ボスがいる場所ではボスの曲(フェーズ 1)も読んでおく(戦闘が始まった瞬間に鳴るように)。前の場所の分は手放す */
      musicState = initialMusicState();
      releaseMusicCues();
      if(!NO_COMBAT_MUSIC.has(key)){
        preloadMusicCue('battle');
        enemies.forEach(en=>{ if(en.isBoss) preloadMusicCue(bossCue(en.key), 'p1'); });
      }
      requestRenderWarmup();   // 初めて見える場所・後から出る敵のシェーダを最初の描画の前にまとめて作る(05b-render-warmup.js)
    }catch(err){
      console.error(`buildWorld(${key}) failed:`, err);
      // def.build() may have thrown partway through - it doesn't get to write
      // currentWorldObjects, so any meshes it did add would otherwise be
      // orphaned (untracked by any cleanup path) rather than merely leaked.
      // walls/doors/enemies/... arrays are fine as-is: the fallback rebuild
      // below runs its own disposeWorld() and reassigns them from scratch.
      scene.children.filter(o=>!before.has(o)).forEach(o=>scene.remove(o));
      currentWorldObjects = [];
      currentWorldKey = null;
      if(key !== 'tavern'){
        spawnLog('⚠️ 読み込みに失敗しました。街へ戻ります', '#c25a6b');
        buildWorld('tavern');
      }
    }
  }

  /* =========================================================
     WALL COLLISION (mansion)
  ========================================================= */

  /* =========================================================
     STATIC GEOMETRY BATCHING
     Every wall segment, pillar and planter used to be its own mesh, so a
     dungeon cost 150-700 draw calls before a single enemy was drawn - and
     the shadow pass paid all of them again. None of that geometry ever
     moves, so it can be welded into one buffer per material at build time.

     BufferGeometryUtils isn't part of the three.js core build this file
     loads (it's a separate examples/jsm module), so the merge is done by
     hand: bake each box's transform into its own vertices, then concatenate
     the attribute arrays.
  ========================================================= */
  let batching = false;
  let batchBuckets = null;      // material -> {geos:[], mesh:null}
  let batchedMeshes = [];

  /* Boxes weld through the fast path above. Everything else - cones, spheres,
     cylinders - goes through here: bake the transform into the vertices with
     applyMatrix4, drop the index so differently-indexed shapes concatenate
     cleanly, then join the attribute arrays. Used both for static scenery and
     for clusters that move as one rigid group, like a bank of briars. */
  function weldGeometries(geos){
    if(!geos.length) return null;
    const flat = geos.map(g=> g.index ? g.toNonIndexed() : g);
    let total = 0;
    flat.forEach(g=> total += g.attributes.position.count);
    const pos = new Float32Array(total*3);
    const nor = new Float32Array(total*3);
    const uv  = new Float32Array(total*2);
    let vo = 0;
    flat.forEach(g=>{
      const p = g.attributes.position.array;
      const n = g.attributes.normal ? g.attributes.normal.array : null;
      const t = g.attributes.uv ? g.attributes.uv.array : null;
      pos.set(p, vo*3);
      if(n) nor.set(n, vo*3);
      if(t) uv.set(t, vo*2);
      vo += g.attributes.position.count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal',   new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv',       new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    flat.forEach((g,i)=>{ if(g !== geos[i]) g.dispose(); });
    return out;
  }

  // convenience: build one mesh from a list of {geo, x,y,z, rx,ry,rz, s}
  function weldParts(parts, mat){
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const geos = parts.map(pt=>{
      const g = pt.geo.clone();
      e.set(pt.rx||0, pt.ry||0, pt.rz||0);
      m.makeRotationFromEuler(e);
      m.scale(new THREE.Vector3(pt.s||1, pt.s||1, pt.s||1));
      m.setPosition(pt.x||0, pt.y||0, pt.z||0);
      g.applyMatrix4(m);
      pt.geo.dispose();
      return g;
    });
    const welded = weldGeometries(geos);
    geos.forEach(g=>g.dispose());
    const mesh = new THREE.Mesh(welded, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  /* =========================================================
     館のランプ(区画ごとの点光源)

     洋館は区画どうしがテレポートで繋がった離れ島で、プレイヤーが2つの
     区画を同時に見ることはない。それなのに 22 個のランプが常時シーンに
     居るため、three.js は全区画ぶんの点光源を毎フレーム全マテリアルの
     シェーダに畳み込んでいた(実測: 洋館の点光源は42個)。

     効くのは「レンダラーが集めるライトの数」を減らすことだけで、
     intensity=0 では減らない ―― 実測(programs の数と1フレームの時間):
       intensity=0   : programs 28→28、フレーム時間も変わらず
       visible=false : programs 20→28、その直後の1フレームが 1220ms
       scene.remove  : visible=false と同じ扱い
     つまり visible/remove は本当にライト数を減らせる代わりに、
     ライト数が変わるたびに全マテリアルのシェーダを作り直す
     (点光源の数が変わると全マテリアルのシェーダーが組み直され、数秒固まる)。区画を移るたびにこれを
     起こしては本末転倒になる。

     そこで lightPool と同じ作法を採る: 1区画に必要な最大数ぶんだけ
     PointLight を作って据え置き、区画が変わったらその実体に今の区画の
     ランプの色・強さ・距離・位置を割り当て直す。ライトの数はワールド
     生成から最後まで一定なので、シェーダの作り直しは一度も起きない。
     見た目は、いま居る区画のランプが以前と同じ値で点いたままになる。 */
  let mansionLampSpecs = [];      // {zone,x,z,color,intensity,dist}
  let mansionLampPool  = [];      // 実体の PointLight(数は据え置き)
  let mansionLampZones = null;    // zone -> {specs, x0,x1,z0,z1}
  let mansionLampZone  = null;    // いま点けている区画
  let mansionBuildZone = null;    // ビルド中の区画(mansionLamp が見る)

  // ビルダー1つぶんを「この区画のランプ」として登録しながら建てる
  function mansionZone(name, fn){
    const prev = mansionBuildZone;
    mansionBuildZone = name;
    try{ fn(); } finally { mansionBuildZone = prev; }
  }

  // 03-dungeons-mansion-temple.js の mansionLamp() から呼ばれる。
  // ここでは実体を作らず、どの区画のどんなランプかだけ控えておく
  function registerMansionLamp(x, z, color, intensity, dist){
    mansionLampSpecs.push({zone: mansionBuildZone || 'hall', x, z, color, intensity, dist});
  }

  /* 区画ごとにランプをまとめ、その区画のランプが張る矩形も出しておく
     (区画の判定に使う)。座標を別表に書き写さずランプ自身から作るので、
     間取りを動かしてもここが取り残されることがない。 */
  function initMansionLamps(){
    if(!mansionLampSpecs.length) return;
    const {zones, budget} = groupMansionLamps(mansionLampSpecs);
    mansionLampZones = zones;
    for(let i=0;i<budget;i++){
      const l = new THREE.PointLight(0xffffff, 0, 1);
      l.position.set(0, 3.2, 0);
      scene.add(l);
      mansionLampPool.push(l);
    }
    mansionLampZone = null;
    updateMansionLamps(true);
  }

  /* 区画が変わったときだけランプを割り当て直す。毎フレーム走るのは
     区画の数(6つ)ぶんの矩形判定だけで、ライトには触らない */
  function updateMansionLamps(force){
    if(!mansionLampZones || !mansionLampPool.length) return;
    const best = pickMansionLampZone(mansionLampZones, state.pos.x, state.pos.z);
    if(!force && best === mansionLampZone) return;
    mansionLampZone = best;
    const specs = mansionLampZones.get(best).specs;
    for(let i=0;i<mansionLampPool.length;i++){
      const l = mansionLampPool[i], sp = specs[i];
      if(sp){
        l.position.set(sp.x, 3.2, sp.z);
        l.color.setHex(sp.color);
        l.intensity = sp.intensity;
        l.distance = sp.dist;
      } else {
        // 余りは消しておく。数は変えないのでシェーダは作り直されない
        l.intensity = 0;
        l.distance = 1;
      }
    }
  }

  /* 1区画ぶんのビルダーを静的バッチで包む。途中で例外が出ても finally で
     必ず閉じるので、「バッチ中」のフラグが次の世界へ漏れることはない */
  function batchStatic(fn){
    beginStaticBatch();
    try{ fn(); } finally { endStaticBatch(); }
  }

  function beginStaticBatch(){
    batching = true;
    batchBuckets = new Map();
  }

  // queue a box instead of adding it to the scene
  function batchBox(sizeX, sizeY, sizeZ, cx, cy, cz, mat){
    let b = batchBuckets.get(mat);
    if(!b){ b = []; batchBuckets.set(mat, b); }
    b.push({sizeX, sizeY, sizeZ, cx, cy, cz});
  }

  function endStaticBatch(){
    batching = false;
    if(!batchBuckets) return 0;
    let merged = 0;
    batchBuckets.forEach((boxes, mat)=>{
      if(!boxes.length) return;
      // 24 unique verts / 36 indices per box, same as BoxGeometry
      const vCount = boxes.length * 24;
      const pos = new Float32Array(vCount*3);
      const nor = new Float32Array(vCount*3);
      const uv  = new Float32Array(vCount*2);
      const idx = (vCount > 65535) ? new Uint32Array(boxes.length*36)
                                   : new Uint16Array(boxes.length*36);
      let vo = 0, io = 0;
      const tmp = new THREE.BoxGeometry(1,1,1);
      const tp = tmp.attributes.position.array;
      const tn = tmp.attributes.normal.array;
      const tu = tmp.attributes.uv.array;
      const ti = tmp.index.array;
      boxes.forEach(bx=>{
        const base = vo/3/1;                 // vertex index of this box
        for(let i=0;i<24;i++){
          pos[vo + i*3    ] = tp[i*3    ]*bx.sizeX + bx.cx;
          pos[vo + i*3 + 1] = tp[i*3 + 1]*bx.sizeY + bx.cy;
          pos[vo + i*3 + 2] = tp[i*3 + 2]*bx.sizeZ + bx.cz;
          nor[vo + i*3    ] = tn[i*3    ];
          nor[vo + i*3 + 1] = tn[i*3 + 1];
          nor[vo + i*3 + 2] = tn[i*3 + 2];
        }
        // scale UVs with the face so a shared texture doesn't smear on
        // long wall runs
        for(let i=0;i<24;i++){
          const n0 = tn[i*3], n1 = tn[i*3+1];
          const su = Math.abs(n0) > 0.5 ? bx.sizeZ : bx.sizeX;
          const sv = Math.abs(n1) > 0.5 ? bx.sizeZ : bx.sizeY;
          uv[(vo/3)*2 + i*2    ] = tu[i*2    ] * su * 0.5;
          uv[(vo/3)*2 + i*2 + 1] = tu[i*2 + 1] * sv * 0.5;
        }
        const vBase = vo/3;
        for(let i=0;i<36;i++) idx[io + i] = ti[i] + vBase;
        vo += 24*3;
        io += 36;
      });
      tmp.dispose();

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal',   new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv',       new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
      batchedMeshes.push(mesh);
      merged += boxes.length;
    });
    batchBuckets = null;
    return merged;
  }

  function addWallBox(cx, cz, sizeX, sizeZ, mat){
    const h = 2.3;
    if(batching){
      batchBox(sizeX, h, sizeZ, cx, h/2, cz, mat);
    } else {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX, h, sizeZ), mat);
      mesh.position.set(cx, h/2, cz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    walls.push({minX:cx-sizeX/2, maxX:cx+sizeX/2, minZ:cz-sizeZ/2, maxZ:cz+sizeZ/2});
  }

  // a solid decorative box that also blocks movement (pillars, planters, crates)
  function addStaticBox(cx, cy, cz, sizeX, sizeY, sizeZ, mat, collide){
    if(batching){
      batchBox(sizeX, sizeY, sizeZ, cx, cy, cz, mat);
    } else {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX, sizeY, sizeZ), mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    if(collide) walls.push({minX:cx-sizeX/2, maxX:cx+sizeX/2, minZ:cz-sizeZ/2, maxZ:cz+sizeZ/2});
  }

  // a short railing instead of a full wall - keeps the same collision
  // footprint but stays low enough that the ocean is visible over the top,
  // for boundaries that face open water (docks, ship's edge, etc.)
  function addLowRailBox(cx, cz, sizeX, sizeZ, mat){
    const h = 0.9;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX, h, sizeZ), mat);
    mesh.position.set(cx, h/2, cz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    // rail: 視界を遮らない低い手すり(背面カメラの狭さの判定だけが読む。左右の壁として数えない。CAMERA-VISUAL-REBUILD-001)。
    // low(弾・敵の視線が通る)とは別の印: 戦闘の当たり判定を変えない(Review R2 Major-1)
    walls.push({minX:cx-sizeX/2, maxX:cx+sizeX/2, minZ:cz-sizeZ/2, maxZ:cz+sizeZ/2, rail:true});
  }

  // pure collision, no visible mesh at all - for boundaries that should be
  // completely unobstructed to look at (e.g. a wharf's edge over open water)
  /* =========================================================
     ATHLETICS: raised platforms, pits and moving platforms.
     Used by the ancient temple. Platforms are just rectangles with a
     height; pits are rectangles with no floor that drop you back to the
     room entrance with a bit of damage.
  ========================================================= */
  let platforms = [];   // {minX,maxX,minZ,maxZ,y,mesh,move}
  let pits = [];        // {minX,maxX,minZ,maxZ,respawn:Vector3}

  // Standing height for every athletics platform. The jump apex is
  // v0^2/(2g) = 8^2/44 = 1.45, so anything at or above that is decorative:
  // the player physically cannot land on it. The old temple used 1.5 and 2.2
  // and its first pit was uncrossable for every class except the rogue.
  // The longest hop the slowest class (mage, 4.4 u/s) clears in one jump is
  // 2*v0/g * spd = 3.20 units, so layouts keep every gap under 2.6.
  const PLATFORM_Y = 0.9;

  function addPlatform(cx, cz, sx, sz, y, mat, move){
    const h = 0.6;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat);
    mesh.position.set(cx, y - h/2, cz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    const p = {minX:cx-sx/2, maxX:cx+sx/2, minZ:cz-sz/2, maxZ:cz+sz/2, y, mesh, sx, sz,
               move: move || null, baseX:cx, baseZ:cz,
               t: (move && move.phase != null) ? move.phase : Math.random()*Math.PI*2};
    platforms.push(p);
    return p;
  }

  // A stone rail spanning a sliding platform's whole travel, so the motion
  // reads as "this slab runs along a groove" instead of "this slab floats".
  function addSlideRail(p, mat){
    if(!p.move) return null;
    const r = p.move.range || 6;
    const alongX = p.move.axis === 'x';
    const len = r*2 + (alongX ? p.sx : p.sz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(
      alongX ? len : p.sx*0.42, 0.22, alongX ? p.sz*0.42 : len), mat);
    rail.position.set(p.baseX, p.y - 0.8, p.baseZ);
    rail.receiveShadow = true;
    scene.add(rail);
    return rail;
  }

  // A floor with rectangular holes genuinely cut out of it. Painting a dark
  // rectangle on top of an intact floor - which is what pits used to do - is
  // why they read as a rug rather than a hole.
  // A hole must not touch the outline or there is nothing to triangulate, so
  // pits are inset half a unit from their room's walls. That leftover strip is
  // narrower than the player's collision radius, so it can never be stood on.
  /* =========================================================
     SURFACES ―― 足元の材質

     足音を「森なら草、洋館なら木」と座標で決め打ちすると、間取りを
     動かすたびに音だけが取り残される。代わりに walls/doors/stairs と
     同じ「矩形の登録簿」にしてあり、床を実際に建てる関数がその場で
     材質を宣言する ―― 床と音が同じ1行から生まれるので、ずれようがない。

     後から登録したものが勝つ(後ろから探す)ので、部屋の木床を敷いた後に
     絨毯を1枚重ねる、といった上書きが自然に書ける。

     surfaceAt() が null を返す場所では足音を鳴らさない。まだ音の設計を
     していないダンジョン(幽霊船・神殿・水路・時計塔・温室・宵待ちの村)は
     何も登録しないので、今回の変更で音が変わることはない。
  ========================================================= */
  let surfaces = [];
  let defaultSurfaceFn = null;   // 矩形に当たらなかった場所を答える関数(任意)

  function addSurface(x0, x1, z0, z1, mat){
    surfaces.push({minX:Math.min(x0,x1), maxX:Math.max(x0,x1),
                   minZ:Math.min(z0,z1), maxZ:Math.max(z0,z1), mat});
  }
  // 部屋テーブル(MANSION_ROOMS等)の1行をそのまま床として登録する
  function addRoomSurface(r, mat){ addSurface(r.x0, r.x1, r.z0, r.z1, mat); }

  function surfaceAt(x, z){
    for(let i=surfaces.length-1; i>=0; i--){
      const s = surfaces[i];
      if(x>=s.minX && x<=s.maxX && z>=s.minZ && z<=s.maxZ) return s.mat;
    }
    return defaultSurfaceFn ? defaultSurfaceFn(x, z) : null;
  }

  // 材質 -> 足音のキュー名。キュー名を分けてあるので、将来この材質だけを
  // 録音SEへ差し替える(asset-manifest.js の SFX_FILES)こともできる
  const STEP_CUE = {
    grass:'stepGrass', dirt:'stepDirt', gravel:'stepGravel',
    wood:'stepWood', stone:'stepStone', wetStone:'stepWetStone',
  };
  /* 足を踏み出した瞬間に呼ばれる(updateLocomotion、13-update-loop.js)。
     鳴らす間隔は向こうが持っている歩幅の位相そのものなので、ここでは
     「今どこを踏んだか」だけを見ればよい */
  function playFootstep(run){
    const mat = surfaceAt(state.pos.x, state.pos.z);
    const cue = mat && STEP_CUE[mat];
    if(cue) sfx(cue, {run});
  }

  /* =========================================================
     AMBIENCE ―― 場所の環境音

     一定間隔で鳴らし続けるのではなく、区画ごとに「何を、どれくらいの
     間隔で」だけを宣言し、次に鳴るまでの時間は毎回その範囲で引き直す。
     間隔を十数秒〜数十秒に取ってあるのは、音と音の間の無音がこの場所の
     情報そのものだから ―― 主の間(lord)にいたっては一切鳴らさない。

     ambienceHold() は「風が一瞬止まる」ためのもの。人影に気づいた瞬間、
     怪異を説明する音を足す代わりに、鳴っていたはずのものを数秒だけ
     黙らせる。
  ========================================================= */
  const AMBIENCE_ZONES = {
    forest: [ {cue:'forestWind',  min:11, max:24},
              {cue:'leafRustle',  min:8,  max:19},
              {cue:'distantBird', min:17, max:40} ],
    // 前庭。屋敷を前にして、森の音がすこし遠のく
    yard:   [ {cue:'forestWind',  min:16, max:32},
              {cue:'leafRustle',  min:20, max:44} ],
    manor:  [ {cue:'houseCreak',  min:14, max:34},
              {cue:'floorTick',   min:18, max:44} ],
    basement:[{cue:'waterDrip',   min:9,  max:22},
              {cue:'caveBreath',  min:20, max:46} ],
    lord:   [],                                    // ボス前と主の間は無音
    tavern: [ {cue:'tavernMurmur', min:10, max:22} ],
    /* 宵待ちの村(DEC-001)。水の村なので、風・家鳴り・水音を薄く敷く。
       ボスエリアだけは主の間と同じく無音(duskAmbienceZone が null を返す) */
    duskShore:  [ {cue:'forestWind',  min:13, max:27},
                  {cue:'leafRustle',  min:11, max:24},
                  {cue:'distantBird', min:21, max:46} ],
    duskVillage:[ {cue:'houseCreak',  min:12, max:29},
                  {cue:'waterDrip',   min:14, max:33},
                  {cue:'floorTick',   min:20, max:48} ],
    duskDeep:   [ {cue:'waterDrip',   min:10, max:26},
                  {cue:'distantStir', min:24, max:52},
                  {cue:'forestWind',  min:22, max:46} ],
    /* 第一章の幽霊船(GHOSTSHIP-REBUILD-002)。区画は core/ghostship-map.js の zone。
       往路は軋み・水滴・床板。帰還不能の後は間隔が詰まり、遠い物音が混じる。
       錨の間は無音。鎖を手放した後は、軋みが波の音に変わる */
    shipSea:    [ {cue:'seaSwell',    min:6,  max:12},
                  {cue:'hullGroan',   min:14, max:30} ],
    shipHull:   [ {cue:'houseCreak',  min:10, max:24},
                  {cue:'waterDrip',   min:8,  max:18},
                  {cue:'floorTick',   min:16, max:36},
                  {cue:'hullGroan',   min:20, max:40} ],
    shipWrong:  [ {cue:'houseCreak',  min:7,  max:15},
                  {cue:'waterDrip',   min:6,  max:14},
                  {cue:'distantStir', min:14, max:30} ],
    shipDeep:   [ {cue:'waterDrip',   min:5,  max:12},
                  {cue:'caveBreath',  min:14, max:30},
                  {cue:'hullGroan',   min:12, max:26} ],
    shipCalm:   [ {cue:'seaSwell',    min:6,  max:12},
                  {cue:'waterDrip',   min:14, max:28} ],
    shipDeck:   [ {cue:'seaSwell',    min:5,  max:10},
                  {cue:'forestWind',  min:10, max:20},
                  {cue:'distantBird', min:18, max:40} ],
  };

  let ambienceZone = null;
  let ambienceTimers = [];
  let ambienceHoldT = 0;

  function resetAmbience(){ ambienceZone = null; ambienceTimers = []; ambienceHoldT = 0; }
  // 数秒だけ環境音を止める。「音が途中で消える」ための唯一の操作
  function ambienceHold(sec){ ambienceHoldT = Math.max(ambienceHoldT, sec || 3); }

  function rollAmbienceTimer(def){ return def.min + Math.random()*(def.max - def.min); }

  function updateAmbience(dt){
    if(!state.started || state.paused) return;
    updateMansionLamps();   // 区画が変わった時だけランプを割り当て直す
    updateManorOddities();
    const zone = currentAmbienceZone();
    if(zone !== ambienceZone){
      ambienceZone = zone;
      const defs = AMBIENCE_ZONES[zone] || [];
      // 区画に入った直後にいきなり鳴らさない。最初の1回も間を置く
      ambienceTimers = defs.map(d=> rollAmbienceTimer(d) * 0.6);
    }
    if(ambienceHoldT > 0){ ambienceHoldT -= dt; return; }
    const defs = AMBIENCE_ZONES[ambienceZone] || [];
    for(let i=0;i<defs.length;i++){
      ambienceTimers[i] -= dt;
      if(ambienceTimers[i] <= 0){
        ambienceTimers[i] = rollAmbienceTimer(defs[i]);
        if(!state.dialogueActive) ambient(defs[i].cue);
      }
    }
  }

  function addFloorWithHoles(x0, x1, z0, z1, holes, mat, y){
    const shape = new THREE.Shape();
    shape.moveTo(x0, -z0); shape.lineTo(x1, -z0);
    shape.lineTo(x1, -z1); shape.lineTo(x0, -z1);
    shape.closePath();
    (holes || []).forEach(h=>{
      const path = new THREE.Path();
      path.moveTo(h.minX, -h.minZ); path.lineTo(h.minX, -h.maxZ);
      path.lineTo(h.maxX, -h.maxZ); path.lineTo(h.maxX, -h.minZ);
      path.closePath();
      shape.holes.push(path);
    });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    mesh.rotation.x = -Math.PI/2;    // shape (x,y) maps to world (x,-z)
    mesh.position.y = y;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  // The hole itself: collision, the shaft you look down into, and a warning
  // kerb that is flat. The kerb used to be a raised box with no collision,
  // which is precisely the look/feel mismatch this is meant to remove.
  function addPit(cx, cz, sx, sz, respawn, opts){
    opts = opts || {};
    const baseY = opts.baseY || 0;   // the floor this pit is cut into
    pits.push({minX:cx-sx/2, maxX:cx+sx/2, minZ:cz-sz/2, maxZ:cz+sz/2,
               respawn:respawn.clone(), baseY});
    const depth    = opts.depth || 11;
    const shaftMat = opts.shaftMat || new THREE.MeshStandardMaterial({color:0x241f18, roughness:1});
    const kerbMat  = opts.kerbMat  || new THREE.MeshStandardMaterial({color:0x9c854f, roughness:0.7});
    const voidMat  = opts.voidMat  || new THREE.MeshStandardMaterial({color:0x05040a, roughness:1});
    const t = 0.6;
    [[cx, cz-sz/2+t/2, sx, t], [cx, cz+sz/2-t/2, sx, t],
     [cx-sx/2+t/2, cz, t, sz], [cx+sx/2-t/2, cz, t, sz]].forEach(([bx,bz,bw,bd])=>{
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, depth, bd), shaftMat);
      m.position.set(bx, baseY + 0.08 - depth/2, bz);
      m.receiveShadow = true;
      scene.add(m);
    });
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), voidMat);
    bottom.rotation.x = -Math.PI/2;
    bottom.position.set(cx, baseY + 0.08 - depth, cz);
    scene.add(bottom);
    // flat kerb, level with the floor - visible warning, nothing to trip on
    const kw = 0.9;
    [[cx, cz-sz/2-kw/2, sx+kw*2, kw], [cx, cz+sz/2+kw/2, sx+kw*2, kw],
     [cx-sx/2-kw/2, cz, kw, sz], [cx+sx/2+kw/2, cz, kw, sz]].forEach(([bx,bz,bw,bd])=>{
      const m = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), kerbMat);
      m.rotation.x = -Math.PI/2;
      m.position.set(bx, baseY + 0.1, bz);
      scene.add(m);
    });
  }

  /* 外から運ばれた分(ENVIRONMENT-FIX-001)。移動床に乗っている間の座標の変化は、プレイヤー自身の移動ではない。
     足の運び(13-update-loop.js vr2GaitAdvance)は「位置の変化 − 運ばれた分」を自分の移動として数え、
     地面に着いている足の杭も同じだけ一緒に運ぶ ―― 乗っているだけで歩き出したり、置いてきた足を
     取りに行く足踏みをしたりしない。足の運びが読むたびに 0 へ戻す(読まれない間は溜まり、その間の
     位置の変化と一緒に次の 1 回で差し引かれる)。ノックバックなどは今まで通り(ここへ足さない) */
  const externalCarry = { x: 0, z: 0 };
  function addExternalCarry(dx, dz){ externalCarry.x += dx; externalCarry.z += dz; }
  function takeExternalCarry(out){ out.x = externalCarry.x; out.z = externalCarry.z; externalCarry.x = 0; externalCarry.z = 0; return out; }

  function updatePlatforms(dt){
    platforms.forEach(p=>{
      if(!p.move) return;
      p.t += dt * (p.move.speed || 0.6);
      const off = Math.sin(p.t) * (p.move.range || 6);
      const nx = p.baseX + (p.move.axis==='x' ? off : 0);
      const nz = p.baseZ + (p.move.axis==='z' ? off : 0);
      // carry the player if they're standing on it
      const riding = state.grounded && Math.abs(state.pos.y - p.y) < 0.25 &&
                     state.pos.x>=p.minX-0.4 && state.pos.x<=p.maxX+0.4 &&
                     state.pos.z>=p.minZ-0.4 && state.pos.z<=p.maxZ+0.4;
      const dx = nx - (p.minX+p.maxX)/2, dz = nz - (p.minZ+p.maxZ)/2;
      p.minX+=dx; p.maxX+=dx; p.minZ+=dz; p.maxZ+=dz;
      p.mesh.position.x = nx; p.mesh.position.z = nz;
      if(riding){ state.pos.x += dx; state.pos.z += dz; addExternalCarry(dx, dz); }
    });
  }

  // highest platform the player is currently standing over (0 = ground)
  /* =========================================================
     STACKED GROUND SLABS
     Collision is two-dimensional, so a world's floors have to live in
     different patches of x/z - but nothing stops them sitting at different
     heights. A slab is one storey's footprint plus the height it stands at,
     which lets a tower actually be a tower, and lets the space between two
     slabs be genuinely empty air.
  ========================================================= */
  let groundSlabs = [];
  /* How far below the floor they left counts as lost. A single world-wide
     line does not work on a tower: from the ground floor the line may sit
     below the whole world, so a player who steps off it falls forever, while
     from the roof they have to fall three storeys before anything happens.
     The distance is measured from the ground they were last standing on. */
  let voidDropLimit = 14;
  let voidRespawn = null;        // fallback recovery point (the world entrance)
  let voidT = 0;                 // how long we have been over open air
  let lastSolid = null;          // the last spot the player actually stood on

  /* Two rules make a fall recoverable rather than run-ending.

     First, being over open air must be sustained: a single frame in which
     some other system has nudged the player past an edge is not a fall, so
     the timer has to run out before anything happens. That removes a whole
     class of false positive.

     Second, the recovery point is the last ground the player genuinely stood
     on, not the dungeon entrance. Even if a fall does happen, it costs a few
     seconds rather than the whole climb. */
  const VOID_GRACE = 0.45;

  /* The ground under a point.

     An earlier version filtered slabs by the asker's height, to stop someone
     stepping off the ground floor being caught by the storey above. That was
     a mistake with a nasty failure mode: storeys never overlap in plan, so a
     point has exactly one floor, and the filter could only ever turn that one
     floor into "nothing". A few frames into any fall the player is more than
     the tolerance below the floor they left, the floor stops existing, and
     they can never land on it again - the fall becomes permanent.

     The height argument is kept for callers that want the nearest floor at or
     below them, but a floor is never hidden outright: if the only floor here
     is overhead, it is still the floor, and the player lands on it. */
  /* 床の高さ。傾斜(ramp)を持つ床は、軸に沿って y0 → y1 へ一様に上がる(CLOCKTOWER-002 の
     歩いて登る坂)。{axis:'x'|'z', a0, a1, y0, y1}: 座標 a0 で y0、a1 で y1 */
  function slabHeightAt(s, x, z){
    const r = s.ramp;
    if(!r) return s.y;
    const a = r.axis === 'x' ? x : z;
    const t = Math.max(0, Math.min(1, (a - r.a0) / (r.a1 - r.a0)));
    return r.y0 + (r.y1 - r.y0) * t;
  }
  function groundYAt(x, z, fromY){
    let below = null, any = null;
    for(let i=0;i<groundSlabs.length;i++){
      const s = groundSlabs[i];
      if(s.off) continue;                  // 今は無い床(回っている針・動いていない足場)
      if(x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const sy = s.ramp ? slabHeightAt(s, x, z) : s.y;
      if(any === null || sy < any) any = sy;
      if(fromY === undefined || sy <= fromY + 0.6){
        if(below === null || sy > below) below = sy;
      }
    }
    return below !== null ? below : any;
  }

  /* =========================================================
     階層(CLOCKTOWER-002)

     床を積み重ねた世界(groundSlabs を持つ ―― 今は時計塔だけ)では、同じ平面の位置に
     別の階がある。次の共通の決まりで、別の階のものを混ぜない:
       ・壁は高さの帯(y0〜y1)を持てる。帯の外の者には無いのと同じ(wallApplies)
       ・同じ階 = 足元の高さの差が FLOOR_SAME_DY 未満(onSameFloor)
       ・別の階の敵は描かず、動かさず、プレイヤーにも気づかない(07 の updateEnemies)
       ・敵は自分の階から出ない(坂・縁を越えない。keepEnemyOnFloor)
       ・支援は床の高さに立ち、別の階の敵を狙わず、離れたらプレイヤーの所へ戻る(08)
     積み重ねの無い世界(他のダンジョン)では、どれも今までと同じに振る舞う。
  ========================================================= */
  const FLOOR_SAME_DY = 4.0;
  function stackedWorld(){ return groundSlabs.length > 0; }
  function onSameFloor(y, refY){
    if(!groundSlabs.length) return true;
    return Math.abs(y - (refY === undefined ? state.pos.y : refY)) < FLOOR_SAME_DY;
  }
  // 壁 w は高さ y の者に効くか。帯の無い壁(他のダンジョンのすべての壁)はいつも効く
  function wallApplies(w, y){
    return w.y0 === undefined || (y >= w.y0 - 0.5 && y < w.y1);
  }

  /* Anything that moves the player by writing to their position - a clock
     hand flinging them clear, a vine hauling them in - bypasses wall
     collision entirely. On a stacked world that can deposit them a step
     past the edge of a storey, where there is nothing to land on. Every
     such push goes through here, which refuses to leave them over a void.
  */
  /* 積み重ねた階で、立っている者が一歩で行ってよい所か: 足元に床があり、その床が頭上でなく
     (足元 +0.6 以下)、一段より深く落ちない(足元 -1.0 以上)。縦穴の縁・歯車の足場の脇・坂の口から
     下の階へ落ちない(CLOCKTOWER-002)。groundYAt は真上の床しか無い所では頭上の床を返すので、それも弾く */
  function standableAt(x, z, y){
    const g = groundYAt(x, z, y);
    return g !== null && g <= y + 0.6 && g >= y - 1.0;
  }
  function pushPlayer(dx, dz){
    const nx = state.pos.x + dx, nz = state.pos.z + dz;
    const y = state.pos.y;
    if(groundSlabs.length && !standableAt(nx, nz, y)){
      // try the axes separately: sliding along the edge is fine, leaving isn't
      if(standableAt(nx, state.pos.z, y)){ state.pos.x = nx; return; }
      if(standableAt(state.pos.x, nz, y)){ state.pos.z = nz; return; }
      return;                       // nowhere safe to go: stay put
    }
    state.pos.x = nx; state.pos.z = nz;
  }

  /* On a stacked world the edge of a storey is treated as a wall for anyone
     standing on it. Nothing in the clocktower is meant to be walked off - the
     only intended airborne moment is the launch pad, which sets state.launch -
     so rather than keep hunting for whichever system nudges a player over an
     edge, walking off is simply not possible. Sliding along an edge still
     works, because each axis is tried on its own. */
  function keepOnGround(prevX, prevZ){
    if(!groundSlabs.length) return;
    if(state.launch) return;              // the escape leap is meant to be airborne
    if(!state.grounded) return;           // already falling: let physics finish
    const y = state.pos.y;
    if(standableAt(state.pos.x, state.pos.z, y)) return;
    if(standableAt(state.pos.x, prevZ, y)){ state.pos.z = prevZ; return; }
    if(standableAt(prevX, state.pos.z, y)){ state.pos.x = prevX; return; }
    state.pos.x = prevX; state.pos.z = prevZ;
  }

  /* =========================================================
     異空間の裂け目(ANOMALY RIFT) ―― 周回のたびに毎回同じにならない
     よう、ダンジョン探索中にランダムで裂け目が出現し、入ると隔離された
     小部屋(専用の敵2体+確定良質ドロップ)へ転送する。

     専用の「ワールド」としては作っていない: buildWorld()は同じキーへの
     再突入だと何もしないが、違うキーに一度でも切り替えると
     disposeWorld()でそのダンジョンの状態(倒した敵・開けた宝箱)が
     丸ごとリセットされてしまう。「ちょっと寄り道して戻ってくる」を
     壊さないよう、現在のワールドキーは変えずに、既存のどのダンジョンの
     座標範囲とも重ならない専用の隔離座標(ANOMALY_HUB)へ直接
     state.posを移し、その場に部屋のジオメトリ・壁・敵を都度組み立てて
     いる(walls/enemies配列は共有だが、戻る際に自分が足した分だけ
     正確に取り除く)。

     床の高さ判定(groundYAt)は「多層構造(groundSlabs持ち)のダンジョン
     だけ床が要求される」仕組みなので、groundSlabsを使わない単層の
     ダンジョン(時計塔以外の全て)でだけ対象にしてある。時計塔は
     多層構造の分岐が複雑なため今回は対象外(follow-up)
  ========================================================= */
  const ANOMALY_HUB = new THREE.Vector3(3000, 0, 3000);
  const ANOMALY_SPAWN_CHANCE = 0.4;
  // clampToWorldBounds()(06-player-enemy.js)は毎フレームstate.posを現在の
  // ダンジョンの合法範囲(部屋ベースの矩形、無指定なら原点中心の円)へ
  // 引き戻す。ANOMALY_HUBはそのどちらにも収まらないほど遠いため、訪問中は
  // 一時的にworldBoundsをこの隔離エリアを覆う矩形に差し替え、退出時に
  // 元のダンジョンの範囲へ戻す
  let anomalySavedWorldBounds;
  // 各ダンジョンの、歩けることが分かっている場所(宝箱と同じ
  // 発想で、既存の確定枠でない宝箱の近くを選んである)
  const ANOMALY_RIFT_SPOTS = {
    mansion:       new THREE.Vector3(-25.5, 0, -61.5),    // mansion 食堂 (chest -27,0,-63 の隣)
    ghostship:     new THREE.Vector3(-3.8, 0, 111.8),    // ghost ship deck (chest -5,0,113 の隣)
    waterway:      new THREE.Vector3(-106.8, 0, 19.0),   // waterway underground (chest -108,0,20 の隣)
    temple:        new THREE.Vector3(76.4, 0, -56.0),    // crypt (chest 75,0,-58 の隣)
    conservatory:  new THREE.Vector3(183.4, 0, -52.8),   // conservatory 枯れた前庭 (chest 184,0,-54 の隣)
  };

  function buildRift(pos){
    const g = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({color:0xa855f7, transparent:true, opacity:0.9, side:THREE.DoubleSide});
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.11, 8, 24), ringMat);
    ring.position.y = 1.1;
    g.add(ring);
    const coreMat = new THREE.MeshBasicMaterial({color:0x1c1030, transparent:true, opacity:0.92, side:THREE.DoubleSide});
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), coreMat);
    core.position.y = 1.1;
    g.add(core);
    const glow = new THREE.PointLight(0xa855f7, 1.3, 6);
    glow.position.y = 1.1;
    g.add(glow);
    g.position.copy(pos);
    scene.add(g);
    return {group:g, ring, pos:g.position.clone(), t:Math.random()*10};
  }
  function updateRiftVisual(r, dt){
    r.t += dt;
    r.ring.rotation.y += dt*1.4;
    const pulse = 1 + Math.sin(r.t*3)*0.06;
    r.ring.scale.set(pulse, pulse, 1);
  }

  function spawnAnomalyRiftForWorld(key){
    if(!legacyGrowth()) return;   // 第一章(本編)に異空間は存在しない(PROGRESSION-008)。本体は第二章以降のために残す
    const spot = ANOMALY_RIFT_SPOTS[key];
    if(!spot) return;
    if(Math.random() < ANOMALY_SPAWN_CHANCE) anomalyRifts.push(buildRift(spot));
  }

  function buildAnomalyRoom(){
    const g = new THREE.Group();
    const floorMat = new THREE.MeshStandardMaterial({color:0x241a38, roughness:0.85});
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(13,13,0.4,8), floorMat);
    floor.position.set(ANOMALY_HUB.x, -0.2, ANOMALY_HUB.z);
    floor.receiveShadow = true;
    g.add(floor);
    // 8角形の壁。既存の壁と同じ軸並行AABBに相乗りさせる(回転を無視した
    // 外接矩形になるが、部屋が十分広いので実用上気にならない)
    const wallMat = new THREE.MeshStandardMaterial({color:0x160f24, roughness:0.9});
    const wallList = [];
    for(let i=0;i<8;i++){
      const a = i/8*Math.PI*2;
      const wx = ANOMALY_HUB.x + Math.sin(a)*13, wz = ANOMALY_HUB.z + Math.cos(a)*13;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.4,5,0.6), wallMat);
      wall.position.set(wx, 2.4, wz);
      wall.rotation.y = a;
      wall.castShadow = true;
      g.add(wall);
      const half = 3.2;
      const box = {minX:wx-half, maxX:wx+half, minZ:wz-half, maxZ:wz+half};
      walls.push(box);
      wallList.push(box);
    }
    const crystalMat = new THREE.MeshStandardMaterial({color:0xa855f7, emissive:0x7c3aed, emissiveIntensity:0.8, transparent:true, opacity:0.85});
    for(let i=0;i<5;i++){
      const a = Math.random()*Math.PI*2, r = 4+Math.random()*7;
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.3+Math.random()*0.3, 1.2+Math.random()*1.5, 5), crystalMat);
      crystal.position.set(ANOMALY_HUB.x+Math.sin(a)*r, 0.6, ANOMALY_HUB.z+Math.cos(a)*r);
      crystal.rotation.z = (Math.random()-0.5)*0.3;
      g.add(crystal);
    }
    const glow = new THREE.PointLight(0x9a5ad0, 1.6, 22);
    glow.position.set(ANOMALY_HUB.x, 5, ANOMALY_HUB.z);
    g.add(glow);
    scene.add(g);

    // 帰還用の裂け目: 常時出現。クリア前に帰っても構わないが報酬は逃す
    const returnRift = buildRift(new THREE.Vector3(ANOMALY_HUB.x, 0, ANOMALY_HUB.z+9));

    // 「歪んだ」雑魚2体。既存のbuildEnemy/updateEnemiesにそのまま乗せる
    const mons = [
      buildEnemy(new THREE.Vector3(ANOMALY_HUB.x-3, 0, ANOMALY_HUB.z-4), {color:0x8a3ad0, hp:140, atk:24, speed:2.8, atkType:'charge', xp:45, goldBonus:[16,24]}),
      buildEnemy(new THREE.Vector3(ANOMALY_HUB.x+3, 0, ANOMALY_HUB.z-4), {color:0x8a3ad0, hp:140, atk:24, speed:2.8, atkType:'charge', xp:45, goldBonus:[16,24]}),
    ];
    mons.forEach(m=>{ m.isAnomalyMonster = true; enemies.push(m); });

    anomalyRoomState = {group:g, wallList, returnRift, mons, rewardGiven:false};
  }

  function enterAnomalyRoom(){
    if(!legacyGrowth()) return;   // 同上。裂け目が残っていても第一章では入らない
    if(inAnomalyRoom) return;
    inAnomalyRoom = true;   // 即座にガードを立てる。フェード中(約230ms)は
                            // 毎フレーム裂け目との距離判定が再実行されるため
    const savedPos = state.pos.clone();
    fadeTransition(()=>{
      buildAnomalyRoom();
      anomalyReturnPos = savedPos;
      anomalySavedWorldBounds = worldBounds;
      worldBounds = {x0:ANOMALY_HUB.x-16, x1:ANOMALY_HUB.x+16, z0:ANOMALY_HUB.z-16, z1:ANOMALY_HUB.z+16};
      state.pos.set(ANOMALY_HUB.x, 0, ANOMALY_HUB.z);
      state.vel.set(0,0,0);
      state.yVel = 0; state.grounded = true;
      voidT = 0; lastSolid = state.pos.clone();
      if(state.safePos) state.safePos.copy(state.pos);
      camera.position.copy(state.pos).add(getCamOffset());
      spawnLog('🌀 異空間に迷い込んだ……');
    });
  }

  function grantAnomalyReward(){
    spawnLog('✨ 異空間の宝を手に入れた!');
    /* 確定装備(レア率40%、通常22%)。ランダム装備は第一章の本編では出さない
       (装備は固定・少数。PROGRESSION-006) ―― 宝箱と同じ本編ゲート付きの入口を通す。
       テストモードでは従来どおり必ず1つ */
    maybeGrantEquipmentInstant(1.0, 0.4);
    const isGem = Math.random() < 0.5;
    addItem({type: isGem?'gem':'shard', name: isGem?'魔宝石':'武具の欠片', icon: isGem?'💎':'🔩',
      color: isGem?0x6fd1e6:0xb0a08a, amountMin:2, amountMax:4});
    grantGold(20 + Math.floor(Math.random()*20));
    sfx('levelUp');
  }

  function exitAnomalyRoom(){
    if(!inAnomalyRoom || !anomalyRoomState) return;
    inAnomalyRoom = false;   // 即座にガード。フェード中(約230ms)は毎フレーム
                             // 帰還用の裂け目との距離判定が再実行されるため
    const rs = anomalyRoomState;
    anomalyRoomState = null;
    fadeTransition(()=>{
      scene.remove(rs.group);
      scene.remove(rs.returnRift.group);
      rs.wallList.forEach(w=>{ const idx = walls.indexOf(w); if(idx>=0) walls.splice(idx,1); });
      // 倒した敵も雑魚と同じ復活タイマー(en.respawnT)持ちでenemies配列に
      // 残り続ける仕組みなので、生死を問わず必ず取り除く。生きていた分だけ
      // 見た目もまだ残っているのでscene.removeする
      rs.mons.forEach(m=>{
        if(!m.dead) scene.remove(m.group);
        const idx = enemies.indexOf(m);
        if(idx>=0) enemies.splice(idx,1);
      });
      worldBounds = anomalySavedWorldBounds;
      state.pos.copy(anomalyReturnPos);
      state.vel.set(0,0,0);
      state.yVel = 0; state.grounded = true;
      voidT = 0; lastSolid = state.pos.clone();
      if(state.safePos) state.safePos.copy(state.pos);
      camera.position.copy(state.pos).add(getCamOffset());
      spawnLog('🌀 元の場所へ戻った');
    });
  }

  function updateAnomalyRifts(dt){
    anomalyRifts.forEach(r=> updateRiftVisual(r, dt));
    if(!inAnomalyRoom){
      for(let i=anomalyRifts.length-1;i>=0;i--){
        if(state.pos.distanceTo(anomalyRifts[i].pos) < 1.6){
          scene.remove(anomalyRifts[i].group);
          anomalyRifts.splice(i,1);
          enterAnomalyRoom();
          return;
        }
      }
    } else if(anomalyRoomState){
      updateRiftVisual(anomalyRoomState.returnRift, dt);
      if(!anomalyRoomState.rewardGiven && anomalyRoomState.mons.every(m=>m.dead)){
        anomalyRoomState.rewardGiven = true;
        grantAnomalyReward();
      }
      if(state.pos.distanceTo(anomalyRoomState.returnRift.pos) < 1.6) exitAnomalyRoom();
    }
  }

  /* =========================================================
     CUTSCENES
     A short queue of timed steps. Each step is {t, run} - run() fires once,
     t seconds after the previous one. While a cutscene is playing the player
     has no input; the sequence itself decides when to give it back. Driven
     from the main loop, so it slows with hit stop and stops with the menu.
  ========================================================= */
  let cutscene = null;

  /* 会話の送りと、始まりの間(WORK 12.1)。

     ・台詞(cutsceneLine)は **プレイヤーが送るまで次へ進まない**。時間で
       勝手に次の台詞へ行かない。送ると、次の手順はすぐ走る ―― 台詞の後ろに
       置いてあった待ち時間は「読む時間」だったので、送りがその代わりになる
     ・最初の台詞までの前置き(歩く・振り向く・人影が出る)は、合計
       CUTSCENE_FIRST_LINE_SEC 以内に縮める。低FPSで「イベントに入ったら
       数秒止まってから会話が出る」ように見えていたのを直す。演出の順番は
       変えず、間だけを詰める。台詞の無い演出(階段の自動移動など)は対象外
     送りの入力は既存の会話と同じ(dialogue-overlay のクリック/決定) */
  /* 待ち時間の決め方は core/cutscene-timing.js(CH1-EXP X-2):
       ・最初の台詞までの前置きは合計 opts.firstLineSec(既定 0.8 秒)まで
       ・opts.gapSec を渡すと、台詞を送った後、次の台詞までの間もそこまで詰める
       ・keep:true の手順(見せ場)は詰めない(1 区間 3.5 秒まで)。ゲーム内の時間で数える
       ・opts.realtime を渡した演出だけ、それ以外の待ちを実時間で数える(低 fps で延びない)。
         演出で体を動かしている間はゲーム内の時間のまま */
  function stepShowsLine(step){ return /cutsceneLine\(/.test(String(step && step.run)); }
  let cutsceneRealDt = 0;   // 実時間のフレーム間隔(14-hud-boot.js の animate が毎フレーム書く)
  function playCutscene(steps, opts){
    const plan = planCutsceneTiming(steps, steps.map(stepShowsLine), opts);
    cutscene = {steps:steps.map((s, i)=> Object.assign({}, s, plan[i])), i:0, t:0, waiting:false};
    state.dialogueActive = true;      // no input while it runs
    state.cutsceneTurn = null;        // 前の演出の振り返りを持ち越さない
    clearMovementInput(false);
  }
  // 台詞を出して、送りを待っているか
  function cutsceneWaitingForInput(){ return !!(cutscene && cutscene.waiting); }
  // 送られた。次の手順を今すぐ走らせる(台詞の後の「読む時間」は送りが代わる)
  function releaseCutsceneLine(){
    if(!cutscene || !cutscene.waiting) return false;
    cutscene.waiting = false;
    const next = cutscene.steps[cutscene.i];
    if(!next){
      // 台詞で終わる演出。送ったら閉じて操作を返す(閉じ忘れで止まらないように)
      cutscene = null;
      cutsceneHideLine();
      state.dialogueActive = false;
      clearMovementInput(false);
      return true;
    }
    cutscene.t = next.t || 0;
    return true;
  }
  function updateCutscene(dt){
    if(!cutscene) return;
    if(cutscene.waiting) return;      // 送られるまで進まない
    const cur = cutscene.steps[cutscene.i];
    // 演出で体を動かしている間はゲーム内の時間(動きと時計をそろえる。CH1-EXP X-2)
    const scriptedMotion = !!(state.walkTo || state.cutsceneTurn
      || (typeof duskGuestWalk !== 'undefined' && duskGuestWalk));
    cutscene.t += cutsceneStepDelta(dt, cutsceneRealDt, !!(cur && cur.realtime), scriptedMotion);
    while(cutscene && cutscene.i < cutscene.steps.length &&
          cutscene.t >= cutscene.steps[cutscene.i].t){
      const step = cutscene.steps[cutscene.i];
      cutscene.t -= step.t;
      cutscene.i++;
      try{ step.run(); }
      catch(err){
        console.error('cutscene step failed:', err);
        cutscene = null;
        state.dialogueActive = false;
        clearMovementInput(false);
        return;
      }
      if(!cutscene) return;           // a step ended it
      if(cutscene.waiting) return;    // 台詞を出した ―― 送られるまで次へ進まない
    }
    // 最後の手順が台詞なら、送られるまで演出は終わらない
    if(cutscene && !cutscene.waiting && cutscene.i >= cutscene.steps.length) cutscene = null;
  }
  function stopCutscene(){ cutscene = null; state.cutsceneTurn = null; }
  /* 演出中かどうか。cutscene はこのファイルのモジュールスコープ変数で、
     state には出ていない ―― 連結後は同じスコープなので他の part からも
     読めるが、意図が伝わる名前を1つ置いておく方が事故が少ない
     (実際、武器の収納を足したとき state.cutsceneActive という
     存在しないフラグを見に行きかけた)。 */
  function cutsceneRunning(){ return !!cutscene; }

  /* 演出中に振り返らせる。角度は最短方向へ回す(π を跨いでも遠回りしない)。
     camYaw を渡すと、カメラも同じ時間で同じように回る ―― 本人が見て
     いるものを画面に入れたいときに使う。 */
  function shortestTurn(from, to){
    let d = to - from;
    while(d >  Math.PI) d -= Math.PI*2;
    while(d < -Math.PI) d += Math.PI*2;
    return from + d;
  }
  function cutsceneTurnTo(toYaw, dur, toCamYaw){
    state.cutsceneTurn = {
      from: state.facing, to: shortestTurn(state.facing, toYaw),
      t: 0, dur: Math.max(0.05, dur || 0.6),
    };
    if(toCamYaw !== undefined){
      state.cutsceneTurn.camFrom = state.camYaw;
      state.cutsceneTurn.camTo = shortestTurn(state.camYaw, toCamYaw);
    }
  }

  /* Gravity, the scripted arc and the sea, for the frames where the player
     has no control. Deliberately a small subset of updatePlayer: no input, no
     wall sliding, no edge guard - a cutscene decides where the body goes. */
  function updateCutscenePhysics(dt){
    if(state.launch){
      state.launch.t -= dt;
      state.pos.x += state.launch.vx * dt;
      state.pos.z += state.launch.vz * dt;
    }
    /* 演出中の徒歩。行き先ではなく速度で持たせてあるので、止めるのは
       常にステップ側の責任(state.walkTo = null)。auto階段の「階段口まで
       数歩あるく」と、時計塔の見晴台へ歩み出る演出が使っている */
    if(state.walkTo){
      state.pos.x += state.walkTo.vx * dt;
      state.pos.z += state.walkTo.vz * dt;
      if(player) player.rotation.y = state.facing;
    }
    /* 演出中の振り返り。walkTo と同じ考え方で、行き先(to)ではなく
       残り時間で持たせる ―― カットシーンのステップは離散的なので、
       向きを段々に書くと首が飛ぶ。ここで毎フレーム補間する。
       洋館の分離(剣士が振り返る)が使っている */
    if(state.cutsceneTurn){
      const ct = state.cutsceneTurn;
      ct.t = Math.min(ct.dur, ct.t + dt);
      const k = ct.dur > 0 ? ct.t / ct.dur : 1;
      const eased = k*k*(3-2*k);              // smoothstep。振り向きに勢いを付けない
      state.facing = ct.from + (ct.to - ct.from) * eased;
      /* カメラも一緒に回す場合(camTo を持つとき)。見下ろし固定の
         カメラは camYaw の方向に居てプレイヤーを見るので、向きを
         変えるだけでは「本人が何を見ているか」が画面に入らない ――
         洋館の分離で、振り返った先の壁を見せるのに要る */
      if(ct.camTo !== undefined){
        state.camYaw = ct.camFrom + (ct.camTo - ct.camFrom) * eased;
      }
      if(ct.t >= ct.dur) state.cutsceneTurn = null;
    }
    state.yVel -= 22*dt;
    state.pos.y += state.yVel*dt;
    if(state.escapeFalling){
      updateEscapeFall(dt);
    } else if(groundSlabs.length){
      const g = groundYAt(state.pos.x, state.pos.z, state.pos.y);
      if(g !== null && state.pos.y <= g){
        state.pos.y = g; state.yVel = 0; state.grounded = true;
      }
    } else if(state.pos.y <= 0){
      state.pos.y = 0; state.yVel = 0; state.grounded = true;
    }
    if(player){
      player.position.copy(state.pos);
      player.rotation.y = state.facing;
    }
  }

  // a line of narration on its own, without waiting for a click
  /* 演出中の一行。name を渡すと話者名を差し替えられる ―― 洋館は主人公
     ひとりの独白だったので既定(state.name)で足りていたが、宵待ちの村は
     魔法使いと剣士の二人組なので、どちらが喋っているかを出す必要がある。
     省略時の挙動は今までどおり */
  function cutsceneLine(text, name){
    if(cutscene) cutscene.waiting = true;   // 送られるまで次の手順へ進まない(WORK 12.1)
    state.dialogueActive = true;
    state.dialogueKind = null;
    state.dialogueBoss = null;
    state.dialogueLines = null;
    document.getElementById('dialogue-name').textContent = name != null ? name : (state.name || '');
    document.getElementById('dialogue-text').textContent = text;
    document.getElementById('dialogue-overlay').classList.add('active');
  }
  function cutsceneHideLine(){
    document.getElementById('dialogue-overlay').classList.remove('active');
  }

  /* =========================================================
     THE COLLAPSE
     Killing the warden does not end the scenario - it starts the ending. The
     tower begins to come apart, there is no way down, and the only way out is
     over the north lip of the lookout. Driven automatically, so the player is
     never left wondering what the game wants of them.
  ========================================================= */
  let collapsing = false, collapseT = 0;

  function beginTowerCollapse(){
    collapsing = true;
    collapseT = 0;
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'towerCollapse';
    /* 第一章の本編(CLOCKTOWER-001、docs/CHAPTER1_STORY.md §4-4): 管理人が自分の手で針を進め、
       時間が動き出す。過去は変えられないが、抱えて進むことはできる ―― 説教にせず、手の動きで見せる。
       止まっていた機構が一か月分の時間を取り戻そうとして塔が崩れ始め、管理人は鐘楼に残って鐘を鳴らす
       (屋上から跳ぶ時に鳴る鐘 / 翌朝、自分の足で降りてくる)。テストモードは従来の台詞 */
    const ch1 = typeof clocktowerChapter1 === 'function' && clocktowerChapter1();
    if(ch1 && typeof setTowerClock === 'function') setTowerClock(7, 13);
    const R = CLASSES.rogue.name, A = CLASSES.archer.name, K = '管理人';
    state.dialogueLines = ch1 ? [
      '止刻の残響が砕け、文字盤の針が、かすかに震えた。',
      {name:K, text:'「……動かせば、あの子が出ていく」'},
      {name:R, text:'「もう出てったよ。鍵を、二度掛け直してな」'},
      {name:K, text:'「……二度」'},
      {name:A, text:'「落ちないように、です」'},
      {name:'', text:'管理人は、震える手で長針に触れた。七時十四分。塔じゅうの歯車が、一斉に回り出した。'},
      {name:'', text:'足元が大きく傾いだ。止まっていた機構が、ひと月分の時間を取り戻そうとしている。'},
      {name:K, text:'「下の階段は、もう持たん。屋上の非常台へ行け。……鐘は、わしが鳴らす」'},
      {name:R, text:'「あんたは」'},
      {name:K, text:'「裏に梯子がある。……鳴らさんと、あの子が時間を間違える」'},
      {name:'', text:'見上げた螺旋の果てに、見晴台への口が開いていた。'}
    ] : [
      '止刻の残響が砕けると同時に、足元が大きく傾いだ。',
      '歯車の軋みが、塔じゅうの壁を伝って降りてくる。',
      '――塔が、こちらを拒んでいる。',
      '「降りる階段は無い。……ならば、上だ」',
      '見上げた螺旋の果てに、見晴台への口が開いていた。'
    ];
    state.dialogueIndex = 0;
    document.getElementById('dialogue-name').textContent = ch1 ? '' : (state.name || '');   // 本編の一行目は地の文
    document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
    document.getElementById('dialogue-overlay').classList.add('active');
    sfx('bossWake');
  }

  // a low tremor that builds for as long as the player is still inside
  function updateCollapse(dt){
    if(!collapsing) return;
    collapseT += dt;
    const intensity = Math.min(1, collapseT/25) * (state.escapeFalling ? 0 : 1);
    if(Math.random() < dt*2.2) addShake(0.04 + intensity*0.11);
    if(Math.random() < dt*0.6) sfx('tick');
  }

  function handleVoidFall(){
    markPerfEvent('FALL');   // 比較対象(計測はデバッグモード時のみ)
    state.launch = null;
    voidT = 0;
    // prefer the last ground actually stood on; the entrance is the fallback
    const back = lastSolid || voidRespawn;
    if(!back) return;
    state.pos.copy(back);
    state.yVel = 0;
    state.grounded = true;
    if(!state.debugMode){
      const dmg = applyIncomingDamageMul(Math.max(5, Math.round(state.maxHp*0.10)));
      state.hp = Math.max(0, state.hp - dmg);
      spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
    }
    flashScreen();
    sfx('hurt');
    spawnToast('💨 足を踏み外した……手前の床からやり直しだ');
    if(state.hp<=0) triggerPlayerDown();
  }

  function floorHeightAt(x, z, playerY){
    let best = 0;
    platforms.forEach(p=>{
      if(x<p.minX || x>p.maxX || z<p.minZ || z>p.maxZ) return;
      // only land on it when coming down from at or above its surface
      if(playerY >= p.y - 0.35 && p.y > best) best = p.y;
    });
    return best;
  }

  function pitAt(x, z){
    for(const q of pits){
      if(x>=q.minX && x<=q.maxX && z>=q.minZ && z<=q.maxZ) return q;
    }
    return null;
  }

  function handlePitFall(pit){
    markPerfEvent('FALL');
    if(!pit.soft){   // soft: 操作を覚える場所(森の谷)。やり直しだけで、傷つかない
      const dmg = applyIncomingDamageMul(Math.max(4, Math.round(state.maxHp*0.08)));
      state.hp = Math.max(1, state.hp - dmg);
      spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
    }
    flashScreen();
    fadeTransition(()=>{
      state.pos.copy(pit.respawn);
      state.yVel = 0; state.grounded = true;
      state.vel.set(0,0,0);
      // 落ちる前の回避・突進の勢いを、戻った先へ持ち越さない(残すと、また谷へ滑り込む)。終わらせる処理は今までの所に任せる
      if(state.dodging){ state.dodgeT = 0; state.dodgeDir = new THREE.Vector3(); }
      if(state.skillAnim && state.skillAnim.fwd) state.skillAnim.fwd = new THREE.Vector3();
      camera.position.copy(state.pos).add(getCamOffset());
      spawnToast('🕳️ 落下した……手前の足場からやり直しだ');
    });
  }

  function addInvisibleWallBox(cx, cz, sizeX, sizeZ){
    walls.push({minX:cx-sizeX/2, maxX:cx+sizeX/2, minZ:cz-sizeZ/2, maxZ:cz+sizeZ/2});
  }

  // bosses are big enough that walking through them looks broken - push the
  // player back out to the edge of their body instead
  function resolveBossCollision(pos){
    for(const en of enemies){
      if(!en.isBoss || en.dead || en.dormant) continue;
      if(!en.triggered) continue;            // dormant bosses stay non-solid
      const bp = en.group.position;
      const dx = pos.x - bp.x, dz = pos.z - bp.z;
      const d = Math.hypot(dx, dz);
      const r = en.solidR || 2.0;
      if(d < r && d > 0.0001){
        pos.x = bp.x + (dx/d)*r;
        pos.z = bp.z + (dz/d)*r;
      }
    }
  }

  // true when a point is strictly inside a wall box - the state the player
  // should never be able to reach, whatever pushed them there
  function insideAnyWall(pos){
    const py = pos.y || 0;
    for(const w of walls){
      if(w.y0 !== undefined && !wallApplies(w, py)) continue;
      if(pos.x > w.minX && pos.x < w.maxX && pos.z > w.minZ && pos.z < w.maxZ) return true;
    }
    return false;
  }

  function resolveWallCollisions(pos){
    const r = 0.4;
    const py = pos.y || 0;
    for(const w of walls){
      if(w.y0 !== undefined && !wallApplies(w, py)) continue;
      const closestX = Math.max(w.minX, Math.min(pos.x, w.maxX));
      const closestZ = Math.max(w.minZ, Math.min(pos.z, w.maxZ));
      const dx = pos.x - closestX, dz = pos.z - closestZ;
      const distSq = dx*dx + dz*dz;
      if(distSq < r*r){
        if(distSq > 1e-6){
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          pos.x += (dx/dist)*overlap;
          pos.z += (dz/dist)*overlap;
        } else {
          // pos is dead-on the box (distSq~0 - most often a bad teleport
          // target landing fully inside a wall's AABB, not just grazing its
          // edge). The closest-point vector is (0,0) here, so it carries no
          // escape direction and the player would sit embedded forever
          // (this was exactly the "stairs backtrack -> stuck in the wall"
          // bug report). Push out through whichever face of the box is
          // nearest instead of relying on that vector.
          const pushW = pos.x - w.minX, pushE = w.maxX - pos.x;
          const pushS = pos.z - w.minZ, pushN = w.maxZ - pos.z;
          const minPush = Math.min(pushW, pushE, pushS, pushN);
          if(minPush === pushW) pos.x = w.minX - r;
          else if(minPush === pushE) pos.x = w.maxX + r;
          else if(minPush === pushS) pos.z = w.minZ - r;
          else pos.z = w.maxZ + r;
        }
      }
    }
  }

  // samples points along the segment a->b and checks each against every wall
  // AABB; used to stop enemies from noticing/attacking the player through walls
  function hasLineOfSight(a, b){
    // 積み重ねた世界: 別の階どうしは見えない(床と床の間の空を、平面の線が素通りしていた)
    const ay = a.y || 0, by = b.y || 0;
    if(groundSlabs.length && Math.abs(ay - by) >= FLOOR_SAME_DY) return false;
    const dist = Math.hypot(b.x-a.x, b.z-a.z);
    const steps = Math.max(6, Math.ceil(dist/0.5));
    for(let i=1;i<steps;i++){
      const t = i/steps;
      const x = a.x + (b.x-a.x)*t;
      const z = a.z + (b.z-a.z)*t;
      const y = ay + (by-ay)*t;
      for(const w of walls){
        if(w.y0 !== undefined && !wallApplies(w, y)) continue;
        if(w.low) continue;   // 低い手すり(時計塔の縦穴の縁)の上は見通せる
        if(x>=w.minX && x<=w.maxX && z>=w.minZ && z<=w.maxZ) return false;
      }
    }
    return true;
  }

  /* =========================================================
     DEBUG MODE (collider visualization, zero incoming damage)
  ========================================================= */
  let debugColliderMeshes = [];
  let debugRefreshCounter = 0;

  function toggleDebugMode(){
    // 開発用 UI の門番(UI-002-B)。` キーとバージョン表記5連打の両方がここを通る
    if(!DEV_UI) return;
    state.debugMode = !state.debugMode;
    if(state.debugMode){
      showDebugColliders();
      spawnToast('🐛 デバッグモード ON (被ダメージ0・当たり判定を表示)');
    } else {
      hideDebugColliders();
      clearMotionFreeze();   // Visual Freeze もここで必ず解ける(05-rendering-rig.js)
      spawnToast('🐛 デバッグモード OFF');
    }
    const badge = document.getElementById('debug-badge');
    if(badge) badge.classList.toggle('show', state.debugMode);
  }

  function showDebugColliders(){
    hideDebugColliders();
    // solid walls / rocks / closed doors: red boxes
    walls.forEach(w=>{
      const sx = w.maxX-w.minX, sz = w.maxZ-w.minZ;
      const cx = (w.minX+w.maxX)/2, cz = (w.minZ+w.maxZ)/2;
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(sx, 2.6, sz));
      const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({color:0xff2244}));
      line.position.set(cx, (w.y0 || 0) + 1.3, cz);
      scene.add(line);
      debugColliderMeshes.push(line);
    });
    // door / stairs / lore interaction radii: cyan rings
    [...doors.filter(d=>!d.opened), ...stairs, ...loreObjects].forEach(obj=>{
      const r = obj.triggerRadius || obj.radius || 2.2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r-0.05, r, 32),
        new THREE.MeshBasicMaterial({color:0x22ddff, side:THREE.DoubleSide, transparent:true, opacity:0.55}));
      ring.rotation.x = -Math.PI/2;
      ring.position.set(obj.pos.x, 0.06, obj.pos.z);
      scene.add(ring);
      debugColliderMeshes.push(ring);
    });
    // enemy melee/aggro ranges: orange rings
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      const r = en.isBoss ? (en.atkReach || 2.2) : (en.atkType==='charge' ? 6 : en.atkType==='fire' ? 13 : 0);
      if(r<=0) return;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r-0.06, r, 40),
        new THREE.MeshBasicMaterial({color:0xffa022, side:THREE.DoubleSide, transparent:true, opacity:0.25}));
      ring.rotation.x = -Math.PI/2;
      ring.position.set(en.group.position.x, 0.05, en.group.position.z);
      scene.add(ring);
      debugColliderMeshes.push(ring);
    });
  }

  function hideDebugColliders(){
    debugColliderMeshes.forEach(m=>scene.remove(m));
    debugColliderMeshes = [];
  }

  /* =========================================================
     DOORS (visible, collide when closed, open via center button
     or automatically for the entrance once a scenario is chosen)
  ========================================================= */
  let doors = [];

  function getDoor(key){ return doors.find(d=>d.key===key); }

  // `baseY` lifts the whole door onto its storey; without it every door in a
  // stacked world is drawn at ground level, under the floor it belongs to
  function buildDoor(key, cx, cz, gapWidth, color, orientation, baseY){
    orientation = orientation || 'EW'; // 'EW': wall runs east-west, gap along X (existing). 'NS': wall runs north-south, gap along Z (for corridor side-branches)
    const doorMat = new THREE.MeshStandardMaterial({color:color||0x3a2818, roughness:0.7, metalness:0.15});
    const h = 2.1;
    const panelW = gapWidth/2;
    const group = new THREE.Group();

    const leftPivot = new THREE.Group();
    const rightPivot = new THREE.Group();
    let leftPanel, rightPanel;

    if(orientation==='EW'){
      leftPivot.position.set(cx - gapWidth/2, 0, cz);
      leftPanel = new THREE.Mesh(new THREE.BoxGeometry(panelW, h, 0.15), doorMat);
      leftPanel.position.set(panelW/2, h/2, 0);
      leftPivot.add(leftPanel);

      rightPivot.position.set(cx + gapWidth/2, 0, cz);
      rightPanel = new THREE.Mesh(new THREE.BoxGeometry(panelW, h, 0.15), doorMat);
      rightPanel.position.set(-panelW/2, h/2, 0);
      rightPivot.add(rightPanel);
    } else {
      leftPivot.position.set(cx, 0, cz - gapWidth/2);
      leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, panelW), doorMat);
      leftPanel.position.set(0, h/2, panelW/2);
      leftPivot.add(leftPanel);

      rightPivot.position.set(cx, 0, cz + gapWidth/2);
      rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, panelW), doorMat);
      rightPanel.position.set(0, h/2, -panelW/2);
      rightPivot.add(rightPanel);
    }
    leftPanel.castShadow = true; leftPanel.receiveShadow = true;
    rightPanel.castShadow = true; rightPanel.receiveShadow = true;
    group.add(leftPivot, rightPivot);
    group.position.y = baseY || 0;   // stand on this storey, not on the ground
    scene.add(group);

    const entry = orientation==='EW'
      ? {minX:cx-gapWidth/2, maxX:cx+gapWidth/2, minZ:cz-0.4, maxZ:cz+0.4}
      : {minX:cx-0.4, maxX:cx+0.4, minZ:cz-gapWidth/2, maxZ:cz+gapWidth/2};
    walls.push(entry); // starts closed: solid collision

    const door = {
      key, group, leftPivot, rightPivot, entry, orientation,
      pos:new THREE.Vector3(cx, baseY || 0, cz),
      opened:false, openT:0, triggerRadius:3.2
    };
    doors.push(door);
    return door;
  }

  function openDoor(door){
    if(!door || door.opened) return;
    if(door.clearTag && !isObjectiveDone(door.clearTag)){
      sfx('deny');
      spawnToast('🔒 部屋の魔物を全て倒すまで開かない!');
      return;
    }
    if(door.needsKey && !state.hasBossKey){
      sfx('deny');
      spawnToast('🔒 固く施錠されている。どこかに鍵があるはずだ……');
      return;
    }
    if(door.needsKey){ spawnLog('🗝️ 鍵を使って解錠した!'); }
    door.opened = true;
    const idx = walls.indexOf(door.entry);
    if(idx>=0) walls.splice(idx,1); // clear collision immediately
    sfx('door');
    spawnLog('🚪 扉を開いた……');
  }

  function closeDoor(door){
    if(!door || !door.opened) return;
    door.opened = false;
    door.openT = 0;
    door.leftPivot.rotation.y = 0;
    door.rightPivot.rotation.y = 0;
    if(walls.indexOf(door.entry)<0) walls.push(door.entry); // restore collision
  }

  // Swings a door open without any of openDoor()'s permission checks or toasts.
  // Used for trap-room doors, which the room itself operates rather than the
  // player: they stand open, slam shut behind you, and reopen once you win.
  function swingOpen(door, animate){
    if(!door || door.opened) return;
    door.opened = true;
    door.openT = animate ? 0 : 1;
    if(!animate){
      door.leftPivot.rotation.y  = -Math.PI/1.9;
      door.rightPivot.rotation.y =  Math.PI/1.9;
    }
    const idx = walls.indexOf(door.entry);
    if(idx>=0) walls.splice(idx,1);
  }

  // The resting state a door returns to on a reset. Ordinary doors rest shut;
  // a trap-room door rests OPEN, otherwise its room can never be entered and
  // therefore never cleared.
  function resetDoorState(door){
    door.locked = false;
    if(door.seal){
      door.sealed = false; door.sealWait = 0;
      door.sealSprung = false;
      closeDoor(door);
      swingOpen(door, false);
    } else {
      closeDoor(door);
    }
  }

  // seals a door for boss containment: closed AND not interactable, so the
  // player can't just walk up and press interact to let themselves back out
  function lockDoorForFight(door){
    if(!door) return;
    closeDoor(door);
    door.locked = true;
  }

  function unlockDoor(door){
    if(door) door.locked = false;
  }

  function closeAllDoors(){ doors.forEach(resetDoorState); }

  // 扉の当たりの箱までの距離(扉の端に体を当てても開くように。中心からの距離では幅 6 の扉の端が開かなかった)
  function doorBoxDist(d){
    const e = d.entry, x = state.pos.x, z = state.pos.z;
    return Math.hypot(Math.max(e.minX - x, 0, x - e.maxX), Math.max(e.minZ - z, 0, z - e.maxZ));
  }
  function updateDoors(dt){
    updateSealedRooms(dt);
    updateSealDevices(dt);
    doors.forEach(d=>{
      if(d.opened && d.openT<1){
        d.openT = Math.min(1, d.openT + dt/0.55);
        d.leftPivot.rotation.y = -Math.PI/1.9 * d.openT;
        d.rightPivot.rotation.y = Math.PI/1.9 * d.openT;
      }
    });

    let nearby = null;
    doors.forEach(d=>{
      if(!d.opened && !d.locked){
        const dist = state.pos.distanceTo(d.pos);
        /* 室内の扉(autoOpen)は、近づくと体で押して開ける。一度開けたら閉じない(CAMERA-001)。
           調べる操作に頼らないので、同行する人物・支援・敵の通り道も塞がない */
        if(d.autoOpen && doorBoxDist(d) < 0.9){ swingOpen(d, true); sfx('door'); return; }
        if(!d.autoOpen && dist < d.triggerRadius) nearby = d;
      }
    });
    nearbyDoor = nearby;
    updateInteractPrompt();
  }

  // Trap rooms: every doorway of the room carries a door sharing one seal tag.
  // They stand open until the player is properly inside, then all of them slam
  // at once, and all of them reopen when the last occupant falls.
  function updateSealedRooms(dt){
    syncMapObjectives();
    const sprung = new Set(), released = new Set();
    doors.forEach(d=>{
      if(!d.seal) return;
      const s = d.seal;
      if(!d.sealSprung){
        const inside = state.pos.x > s.x0 && state.pos.x < s.x1 &&
                       state.pos.z > s.z0 && state.pos.z < s.z1;
        if(inside && isObjectiveOpen(s.tag)){
          d.sealSprung = true; d.sealed = true;
          lockDoorForFight(d);
          sprung.add(s.tag);
        }
      } else if(d.sealed && isObjectiveDone(s.tag)){
        // 装置のある部屋は、最後の光が届いてから開く
        if(dt && sealDevices.some(q=> q.id === s.tag) && (d.sealWait = (d.sealWait||0) + dt) < SEAL_OPEN_DELAY) return;
        d.sealed = false;
        unlockDoor(d);
        swingOpen(d, true);
        released.add(s.tag);
      }
    });
    if(sprung.size){  spawnToast('🚪 石扉が背後で落ちた……!'); sfx('seal'); addShake(0.12); }
    if(released.size){ spawnLog('🔓 石扉の封が解けた'); sfx('door'); }
  }

  let nearbyDoor = null;

  /* =========================================================
     STAIRCASES (teleport-based extra floors: basement / 2F)
  ========================================================= */
  let stairs = [];
  let nearbyStairs = null;

  function makeStairDownTexture(){
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0,0,size,size);
    const steps = 6;
    for(let i=0;i<steps;i++){
      const t = i/steps;
      const y0 = t*size;
      const bandH = size/steps;
      const shade = Math.round(75 - t*65); // lighter near the entrance, darker with depth
      ctx.fillStyle = `rgb(${shade+18},${shade+12},${shade+22})`;
      ctx.fillRect(0, y0, size, bandH*0.82);
      ctx.fillStyle = `rgba(255,235,200,${0.22*(1-t)})`;
      ctx.fillRect(0, y0, size, 2.5); // step-edge highlight, fading with depth
    }
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  function buildStairs(pos, targetPos, label, color, direction, gateKey){
    direction = direction || 'up'; // 'up': rises toward a lit platform (3D steps). 'down': a flat painted decal depicting a descent - avoids ever being hidden under a room's floor plane
    const baseColor = new THREE.Color(color || 0x2a2018);
    if(direction==='down'){
      const group = new THREE.Group();
      const decalMat = new THREE.MeshBasicMaterial({map:makeStairDownTexture()});
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), decalMat);
      decal.rotation.x = -Math.PI/2;
      decal.position.set(0, 0.10, -1.3); // just above the room floor, recedes toward -Z like the old steps did
      group.add(decal);
      const pitGlow = new THREE.PointLight(0x223344, 0.5, 5);
      pitGlow.position.set(0, 0.4, -2.4);
      group.add(pitGlow);
      group.position.copy(pos);
      scene.add(group);
      const entry = {pos:pos.clone(), targetPos:targetPos.clone(), label, radius:2.8, gateKey};
      stairs.push(entry);
      return entry;
    }
    const stepMat = new THREE.MeshStandardMaterial({color:baseColor, roughness:0.85});
    const group = new THREE.Group();
    for(let i=0;i<4;i++){
      const stepH = 0.34 + i*0.34; // climbing toward a platform
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, stepH, 1.8), stepMat); // square footprint
      step.position.set(0, stepH/2, -i*0.55); // tighter spacing -> steeper angle
      step.castShadow = true; step.receiveShadow = true;
      group.add(step);
    }
    group.position.copy(pos);
    scene.add(group);
    const entry = {pos:pos.clone(), targetPos:targetPos.clone(), label, radius:2.8, gateKey};
    stairs.push(entry);
    return entry;
  }

  /* ---- 進行条件の台帳(core/map-objective.js、MCI-1) ----
     表(MAP_OBJECTIVES)に載っている部屋は台帳だけを見る。載っていない部屋は以前の判定のまま */
  const mapObjectives = createObjectiveLedger();
  let objectiveFoes = [];
  let sealDevices = [];     // 封印の装置(render/seal-device.js、MCI-2)
  function clearMapObjectives(){
    mapObjectives.clear(); objectiveFoes = [];
    sealDevices.forEach(d=> d.dev.dispose()); sealDevices = [];
    updateObjectiveChip(null);
  }
  // 敵を置き終えた後に呼ぶ。名前は置いた順(部屋-1、部屋-2 …)
  function beginMapObjectives(){
    clearMapObjectives();
    const byTag = {};
    enemies.forEach(en=>{ if(en.roomTag && mapObjectives.known(en.roomTag)) (byTag[en.roomTag] = byTag[en.roomTag] || []).push(en); });
    Object.keys(byTag).forEach(id=>{
      const list = byTag[id].map((foe, i)=> ({id, name:id+'-'+(i+1), foe, retried:false}));
      mapObjectives.begin(id, list.map(t=> t.name));
      objectiveFoes = objectiveFoes.concat(list);
      const spec = SEAL_DEVICES[id], room = spec && mansionRoomById(spec.room);
      if(!room) return;
      const dev = createSealDevice(spec); scene.add(dev.group);
      sealDevices.push({id, dev, room, enterT:0, gainT:99, wasIn:false, told:false, note:spec.note, noteNeedsMaster:!!spec.noteNeedsMaster});
    });
  }
  function resetMapObjectives(){ mapObjectives.reset(); sealDevices.forEach(d=>{ d.dev.reset(); d.enterT = 0; d.gainT = 99; d.wasIn = false; }); objectiveFoes.forEach(t=>{ t.retried = false; }); }
  function syncMapObjectives(){
    if(!objectiveFoes.length) return;
    syncObjectiveFoes(mapObjectives, objectiveFoes, {
      present: en=> enemies.includes(en) && Number.isFinite(en.group.position.x) && Number.isFinite(en.group.position.z),
      restore: en=>{
        en.hp = en.hpMax; en.group.position.copy(en.basePos); en.group.visible = true;
        if(!en.group.parent) scene.add(en.group);
        if(!enemies.includes(en)) enemies.push(en);
      },
      giveUp: t=> console.warn('[objective] 対象が消えたので数えて先へ進める', t.name),
    });
  }
  const isSealMaster = foe=> !!foe && !!foe.butlerPhase;
  mapObjectives.onProgress(p=>{
    const d = sealDevices.find(q=> q.id === p.id), t = objectiveFoes.find(q=> q.name === p.name);
    if(!d || !t) return;
    const at = t.foe.group.position;
    d.dev.send(Number.isFinite(at.x) ? [at.x, at.y + 1.1, at.z] : null, isSealMaster(t.foe));
  });
  function updateSealDevices(dt){
    let chip = null;
    sealDevices.forEach(d=>{
      const r = d.room, inRoom = state.pos.x > r.x0 - 1 && state.pos.x < r.x1 + 1 && state.pos.z > r.z0 - 1 && state.pos.z < r.z1 + 1;
      d.enterT = inRoom ? d.enterT + dt : 0; d.gainT += dt;
      const foes = objectiveFoes.filter(t=> t.id === d.id), m = foes.find(t=> !t.foe.dead && isSealMaster(t.foe));
      const mp = m && m.foe.group.visible ? m.foe.group.position : null;
      const n = d.dev.update(dt, {inRoom, sinceEnter:d.enterT, fighting:foes.some(t=> !t.foe.dead && t.foe.triggered),
        master:mp ? [mp.x, mp.y + 2.55, mp.z] : null, cam:camera.position});
      if(n){ d.gainT = 0; const lit = d.dev.lit(); if(lit >= mapObjectives.progress(d.id).need) sfx('sealRelease'); else sfx('sealFlame', lit); }
      // 初めて見た時だけ、気づきを一言(GXR-006-2)。印の要る装置は、必須の敵が見えてから
      if(!d.told && d.note && d.enterT > 1.2 && (!d.noteNeedsMaster || mp) && !state.dialogueActive){ d.told = true; spawnLog(d.note); }
      const c = chipState({inRoom, need:mapObjectives.progress(d.id).need, lit:d.dev.lit(), sinceGain:d.gainT});
      if(c.show) chip = c;
    });
    updateObjectiveChip(chip || updateTowerTrain(dt));   // 時計塔は欠けた歯車(03)
  }
  // 地図の下の進行数。灯った火の数(装置と同じ数)を、塗りつぶしと抜きの菱形と数字で出す
  let _chipKey = '';
  function updateObjectiveChip(c){
    const key = c ? c.text + (c.strong ? '!' : '') : '';
    if(key === _chipKey) return; _chipKey = key;
    const el = document.getElementById('objective-chip'); if(!el) return;
    el.classList.toggle('show', !!c); el.classList.toggle('strong', !!c && c.strong);
    if(c){ const [a, b] = c.text.split(' / ').map(Number); el.textContent = '◆'.repeat(a) + '◇'.repeat(b - a) + ' ' + c.text; }
  }
  function isObjectiveDone(tag){ return mapObjectives.known(tag) ? mapObjectives.progress(tag).complete : isRoomCleared(tag); }
  // まだ済んでいない(扉を落としてよい)。敵が出る前の「未開始」では落とさない
  function isObjectiveOpen(tag){
    if(!mapObjectives.known(tag)) return !isRoomCleared(tag);
    const p = mapObjectives.progress(tag); return p.started && !p.complete;
  }

  // true once every enemy tagged into this room has been killed
  function isRoomCleared(tag){
    return !enemies.some(en=> en.roomTag===tag && !en.dead);
  }

  // a gate may be held by more than one enemy - every one of them must fall
  function isGateEnemyDead(key){
    if(mapObjectives.known(key)) return mapObjectives.progress(key).complete;
    const tagged = enemies.filter(e=>e.gateTag===key);
    return tagged.length>0 ? tagged.every(e=>e.dead) : true;
  }

  /* ---- 疑似シームレスな階層移動(auto階段) ----
     エントリに `auto` を立てると、決定ボタンを押さなくても、近づいた
     時点で「階段の方へ数歩あるく → 短い暗転 → 到着」まで自動で流れる。
     見た目のうえでは階段を上って次の階へ出ただけに見えるが、内部では
     従来どおり座標のテレポートをしている。

     二重発火・到着直後の逆走・auto同士の無限往復は、次の2つで止める:
       autoStairBusy   … 演出が走っている間はいっさい再入しない
       stairAutoArmed  … 一度どの階段の判定圏からも離れるまで再発火しない
     さらに到着地点はどの階段からも5以上離してあるので、到着した足元で
     いきなり次のautoが噛む、ということも起きない。 */
  let autoStairBusy = false;
  let stairAutoArmed = true;

  function updateStairs(){
    let nearby = null, standingOnGated = false;
    if(!nearbyDoor){
      stairs.forEach(s=>{
        if(s.hidden) return;   // まだ現れていない通路(幽霊船のループの後の扉など)
        const inRange = state.pos.distanceTo(s.pos) < s.radius;
        // e.g. the floor only gives way once the mid-boss falls
        // gateMsg を持つ通路は、塞がっている間も調べられる(理由の一文を出す。幽霊船)
        if(s.gateKey && !isGateEnemyDead(s.gateKey) && !s.gateMsg){ if(inRange) standingOnGated = true; return; }
        if(inRange) nearby = s;
      });
    }
    nearbyStairs = nearby;
    /* まだ塞がっている階段の上で戦っている間は、autoを「解除済み」に倒して
       おく。洋館の地下奥(戦闘④)は中ボス「燭台を提げた影」が階段のほぼ
       真上に立っているため、これが無いと**倒した瞬間に**床が抜けて主の間へ
       運ばれ、倒した余韻(影がほどけ、燭台が落ちる短い静寂)がまるごと
       飛んでしまう。判定圏から一歩出て入り直せば従来どおりautoで流れるし、
       その場で進みたければ通常の階段プロンプト(nearbyStairs)から進める。 */
    if(standingOnGated){
      stairAutoArmed = false;
    } else if(!nearby){
      stairAutoArmed = true;              // 判定圏の外に出た = 次のautoを許可
    } else if(nearby.auto && stairAutoArmed && !autoStairBusy && !cutscene &&
              !state.dialogueActive && !state.paused){
      triggerAutoStairs(nearby);   // 演出に入るので、下のプロンプト更新で消える
    }
    updateInteractPrompt();
  }

  function triggerAutoStairs(s){
    if(autoStairBusy) return;
    autoStairBusy = true;
    stairAutoArmed = false;
    const from = {x:state.pos.x, z:state.pos.z};
    const dx = s.pos.x - from.x, dz = s.pos.z - from.z;
    const walk = 0.55;                     // 階段口まで歩く時間(秒)
    playCutscene([
      {t:0, run:()=>{
        state.facing = Math.atan2(dx, dz);
        state.walkTo = {vx:dx/walk, vz:dz/walk};
        sfx('land', 0.3);
      }},
      {t:walk, run:()=>{
        state.walkTo = null;
        state.pos.x = s.pos.x; state.pos.z = s.pos.z;
        fadeTransition(()=> stairMoveTo(s));
      }},
      {t:0.8, run:()=>{                    // 暗転(230ms)+復帰(60ms)より後
        state.dialogueActive = false;      // 操作を返す
        clearMovementInput(false);
        autoStairBusy = false;
      }}
    ]);
  }

  /* =========================================================
     LORE OBJECTS (readable notes/diaries that unfold the story
     a little at a time as you explore)
  ========================================================= */
  let loreObjects = [];
  let nearbyLore = null;


  /* =========================================================
     BOSS KEY - the mansion's boss door is locked, and a key sits at the
     end of both the crypt (basement) and the sealed study (2F). Only one
     of the two is ever reachable in a given sortie now (see the branch
     lock in useStairs), so placing a key in both keeps every choice
     completable without needing to know the choice in advance.
  ========================================================= */
  let keyPickups = [];
  let nearbyKey = null;

  function buildBossKey(pos){
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({color:0xe8c860, emissive:0xe8c860, emissiveIntensity:0.5, roughness:0.35, metalness:0.6});
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.75,8), mat);
    shaft.position.y = 0.9; g.add(shaft);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16,0.05,8,14), mat);
    ring.position.y = 1.32; g.add(ring);
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.22,0.09,0.06), mat);
    tooth.position.set(0.11, 0.6, 0); g.add(tooth);
    const glow = new THREE.PointLight(0xe8c860, 0.7, 6);
    glow.position.y = 1.0; g.add(glow);
    g.position.copy(pos);
    scene.add(g);
    keyPickups.push({group:g, pos:pos.clone(), radius:2.0, taken:false});
  }

  function updateKeyPickups(dt){
    let near = null;
    keyPickups.forEach(k=>{
      if(k.taken) return;
      k.group.rotation.y += dt*1.5;
      k.group.position.y = k.pos.y + 0.15*Math.sin(performance.now()*0.003);
      if(!nearbyDoor && !nearbyStairs && state.pos.distanceTo(k.pos) < k.radius) near = k;
    });
    nearbyKey = near;
    updateInteractPrompt();
  }

  function takeBossKey(k){
    k.taken = true;
    scene.remove(k.group);
    state.hasBossKey = true;
    nearbyKey = null;
    spawnLog('🗝️ 錆びた鍵を手に入れた!');
  }

  /* Readable objects come in three shapes, because a letter, a journal and a
     public notice are not the same thing and shouldn't look identical:

       letter : a loose sheet lying on the floor where it was dropped
       book   : a torn volume, splayed open, spine broken
       sign   : a board at reading height, nailed to a wall (opts.wall) or on
                its own post where there's nothing to fix it to
  */
  function buildLoreNote(pos, title, lines, opts){
    opts = opts || {};
    const kind = opts.kind || 'letter';
    const paperMat = new THREE.MeshStandardMaterial({color:0xd8c9a0, roughness:0.75,
                       emissive:0xd8c9a0, emissiveIntensity:0.18});
    const agedMat  = new THREE.MeshStandardMaterial({color:0xbfae86, roughness:0.85,
                       emissive:0xbfae86, emissiveIntensity:0.10});
    const woodMat  = new THREE.MeshStandardMaterial({color:0x3a2818, roughness:0.8});
    const leatherMat = new THREE.MeshStandardMaterial({color:0x5a2a1e, roughness:0.7});
    const g = new THREE.Group();

    if(kind === 'sign'){
      if(!opts.wall){
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,1.9,6), woodMat);
        post.position.y = 0.95; post.castShadow = true; g.add(post);
      }
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.09), woodMat);
      board.position.y = 1.85; board.castShadow = true; g.add(board);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.03), paperMat);
      sheet.position.set(0, 1.85, 0.07); g.add(sheet);
      [[-0.5,0.28],[0.5,0.28],[-0.5,-0.28],[0.5,-0.28]].forEach(([x,y])=>{
        const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.06,5), woodMat);
        nail.rotation.x = Math.PI/2;
        nail.position.set(x, 1.85+y, 0.10); g.add(nail);
      });
      g.rotation.y = opts.facing || 0;

    } else if(kind === 'book'){
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.30, 0.62), leatherMat);
      spine.position.y = 0.16; spine.castShadow = true; g.add(spine);
      [-1, 1].forEach(side=>{
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.66), leatherMat);
        cover.position.set(side*0.33, 0.06, 0);
        cover.rotation.z = side*0.30; cover.castShadow = true; g.add(cover);
        for(let i=0;i<3;i++){
          const page = new THREE.Mesh(new THREE.BoxGeometry(0.44-i*0.05, 0.02, 0.60-i*0.04), agedMat);
          page.position.set(side*(0.30+i*0.02), 0.11+i*0.025, (Math.random()-0.5)*0.05);
          page.rotation.z = side*(0.26 - i*0.05);
          page.rotation.y = (Math.random()-0.5)*0.12;
          g.add(page);
        }
      });
      for(let i=0;i<2;i++){   // pages torn free, lying beside it
        const loose = new THREE.Mesh(new THREE.BoxGeometry(0.34,0.015,0.44), agedMat);
        loose.position.set((Math.random()-0.5)*1.3, 0.02, (Math.random()-0.5)*1.3);
        loose.rotation.y = Math.random()*3;
        g.add(loose);
      }
      g.rotation.y = opts.facing !== undefined ? opts.facing : Math.random()*Math.PI*2;

    } else {
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.68), paperMat);
      sheet.position.y = 0.03; sheet.castShadow = true; g.add(sheet);
      const curl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.18), paperMat);
      curl.position.set(0, 0.08, 0.30); curl.rotation.x = -0.55; g.add(curl);
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,0.02,8), leatherMat);
      seal.position.set(0.14, 0.05, -0.18); g.add(seal);
      g.rotation.y = opts.facing !== undefined ? opts.facing : Math.random()*Math.PI*2;
    }

    g.position.set(pos.x, pos.y, pos.z);
    scene.add(g);
    loreObjects.push({pos:pos.clone(), title, lines,
                      radius: kind==='sign' ? 2.6 : 2.2, read:false, kind});
  }

  /* =========================================================
     APPARITIONS: a translucent human silhouette that fades in, holds
     while the player is at a distance, then fades out fast the moment
     they get close - "a figure that was there a second ago" rather than
     a scripted cutscene actor. Built for the "誰もいないはずなのに人影が
     見える" beats (シナリオ改修), but generic enough for any dungeon:
     build*()側はどこに立たせるかだけ決めればよく、フェードイン/ホールド/
     消失の面倒はすべてここで完結する。
  ========================================================= */
  let apparitions = [];
  function spawnApparition(pos, opts){
    opts = opts || {};
    const mat = new THREE.MeshBasicMaterial({color: opts.color!=null ? opts.color : 0x3a3a55,
                  transparent:true, opacity:0, depthWrite:false});
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 10), mat);
    body.position.y = 0.75;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat);
    head.position.y = 1.62;
    g.add(head);
    g.position.set(pos.x, pos.y, pos.z);
    if(opts.facing != null) g.rotation.y = opts.facing;
    scene.add(g);
    apparitions.push({group:g, mat, state:'in',
      fadeIn: opts.fadeIn!=null ? opts.fadeIn : 0.9,
      fadeOut: opts.fadeOut!=null ? opts.fadeOut : 1.6,
      maxOpacity: opts.maxOpacity!=null ? opts.maxOpacity : 0.55,
      vanishDist: opts.vanishDist!=null ? opts.vanishDist : 5.5});
    return g;
  }
  function updateApparitions(dt){
    if(!apparitions.length) return;
    for(let i=apparitions.length-1;i>=0;i--){
      const a = apparitions[i];
      if(a.state==='in'){
        a.mat.opacity = Math.min(a.maxOpacity, a.mat.opacity + dt*a.fadeIn);
        if(a.mat.opacity >= a.maxOpacity) a.state = 'hold';
      } else if(a.state==='hold'){
        if(state.pos.distanceTo(a.group.position) < a.vanishDist) a.state = 'out';
      } else {
        a.mat.opacity = Math.max(0, a.mat.opacity - dt*a.fadeOut);
        if(a.mat.opacity <= 0){
          scene.remove(a.group);
          apparitions.splice(i,1);
        }
      }
    }
  }
  // シナリオを抜ける・入り直す際、前回分の人影を残さないための掃除
  function clearApparitions(){
    apparitions.forEach(a=> scene.remove(a.group));
    apparitions = [];
  }

  /* =========================================================
     PROXIMITY EVENTS: a one-time ambient beat that fires automatically
     when the player walks near a given point - no interaction needed.
     Reuses the same dialogue overlay as boss/lore dialogue.
  ========================================================= */
  let proximityEvents = [];
  // `lines` may be an array, or a function returning one. The function form is
  // resolved at the moment the event fires, so a line can reflect what the
  // player is actually carrying or how many times they have been here before.
  /* opts.onEnter を渡すと、会話を開く代わりにそれを呼ぶ。「近づいたら
     演出が始まる」ビートのための口で、会話を出すだけの既存の使い方は
     何も変わらない(onEnter を渡さなければ従来どおり lines を開く)。
     酒場に帰ってきた鍛冶士との再会が使っている ―― あの会話は「鍛冶屋の
     前まで歩いてから」始めたいので、会話そのものではなく歩く演出を起動する。 */
  function registerProximityEvent(pos, radius, speakerName, lines, opts){
    opts = opts || {};
    proximityEvents.push({pos:pos.clone(), radius, speakerName, lines, fired:false,
                          condition:opts.condition||null, kind:opts.kind||null,
                          area:opts.area||null, onEnter:opts.onEnter||null,
                          // 見せてから話す(CAMERA-001): {x, z, y?, wait?, height?, dist?}。先にカメラで見せる(y は床の高さ)
                          show:opts.show||null,
                          // ミニマップに「!」を出すか(WORK 12.1)。既定で出す
                          marker: opts.marker !== false});
  }

  /* A circle in the middle of a large room is trivially walked around, which
     meant most dungeon beats simply never played. A room-shaped trigger fires
     the moment the player is inside it, so a beat on the route cannot be
     skipped. */
  function registerRoomEvent(room, y, speakerName, lines, opts){
    opts = opts || {};
    const inset = opts.inset === undefined ? 0.3 : opts.inset;
    const area = {x0:room.x0+inset, x1:room.x1-inset, z0:room.z0+inset, z1:room.z1-inset};
    // band: [下, 上] 床の高さ y からの帯(積み重ねた階で、上下の階の同じ平面の位置を混ぜない)
    if(opts.band){ area.y0 = (y||0) + opts.band[0]; area.y1 = (y||0) + opts.band[1]; }
    const pos = new THREE.Vector3((room.x0+room.x1)/2, y||0, (room.z0+room.z1)/2);
    registerProximityEvent(pos, 1, speakerName, lines, Object.assign({}, opts, {area}));
  }

  // true from the second sortie into a scenario onward
  function isRepeatRun(key){ return scenarioClears(key || state.scenarioKey) > 0; }
  function updateProximityEvents(){
    if(state.dialogueActive || state.paused || !state.started) return;
    for(const ev of proximityEvents){
      if(ev.fired) continue;
      if(ev.condition && !ev.condition()) continue;
      const inside = ev.area
        ? (state.pos.x > ev.area.x0 && state.pos.x < ev.area.x1 &&
           state.pos.z > ev.area.z0 && state.pos.z < ev.area.z1 &&
           // 高さの帯を持つ範囲(積み重ねた階。CLOCKTOWER-002)は、その階に立っている時だけ
           (ev.area.y0 === undefined || (state.pos.y >= ev.area.y0 && state.pos.y < ev.area.y1)))
        : (state.pos.distanceTo(ev.pos) < ev.radius);
      if(inside){
        // 見せてから話す: 先にカメラで対象を見せ、短い間の後でいつもの会話・一文を出す
        // (自動カメラ OFF の人には見せる演出をせず、すぐ出来事を起こす。操作を止めない)
        if(ev.show && camAutoOn){ ev.fired = true; playShowThenEvent(ev); break; }
        if(fireProximityEvent(ev)) break; // only one at a time
      }
    }
  }
  // 出来事の中身(演出の起動・会話・一文)。会話を開いたら true
  function fireProximityEvent(ev){
    // 演出を起動するだけのイベント(会話は演出の側が開く)
    if(ev.onEnter){ ev.fired = true; ev.onEnter(); return true; }
    const lines = (typeof ev.lines === 'function') ? ev.lines() : ev.lines;
    ev.fired = true;
    if(!lines || !lines.length) return false;
    state.dialogueActive = true;
    state.dialogueKind = ev.kind || null;
    state.dialogueLines = lines;
    state.dialogueIndex = 0;
    document.getElementById('dialogue-name').textContent = ev.speakerName;
    if(typeof lines[0] === 'string') document.getElementById('dialogue-text').textContent = lines[0];
    else renderDialogueLine(lines[0]);   // 最初の行から話者を替えてよい
    document.getElementById('dialogue-overlay').classList.add('active');
    return true;
  }
  /* 見せてから話す(CAMERA-001、docs/DUNGEON_RENDERING.md §3)。
     1. 対象が画面に入る(sceneCamShot) 2. 特徴が分かる位置へ 3. 短い間 4. 会話・一文。
     会話が開いている間も見せたまま(holdDialogue)。閉じたら追従へ戻り、操作が戻る */
  function playShowThenEvent(ev){
    const sh = ev.show, wait = sh.wait || 1.3;
    playCutscene([
      // 見せたままにするのは、この出来事の会話の間だけ(後に続く別の演出までは引っ張らない)
      {t:0.05, run:()=> sceneCamShot(sh.x, sh.z, wait + 0.4, {y:sh.y, height:sh.height, dist:sh.dist, hold:false, holdDialogue:true})},
      {t:wait, keep:true, run:()=>{
        state.dialogueActive = false;
        clearMovementInput(false);
        fireProximityEvent(ev);
      }},
    ]);
  }

  /* =========================================================
     今いる空間を中心に描く(CAMERA-001、docs/DUNGEON_RENDERING.md §2)

     幽霊船(14-dungeon-ghostship.js の区画)と同じ考え方を、部屋の表を持つ他のダンジョンで
     使えるようにしたもの。今は森の洋館が使う。
       ・壁(静的バッチの箱)は触れる部屋すべて(境の壁は両側から見える)、それ以外の物は
         中心のある部屋の区画に入る。部屋の外の物は近い部屋へ(遠ければ常に描く)
       ・描くのは、今いる部屋 ＋ 扉の無い開口の先 ＋ 開いている扉の先(距離は問わない。一度開けた扉は
         閉じないので、開けた先は扉の両側から見え続ける) ＋ 見せる場面のカメラが映す部屋。
         閉じている扉の先は描かない。部屋の外(境の上)では直前の部屋と、境から 2.5 以内の部屋
       ・表示の切り替えは描画の層(layers)で行う。visible・親子関係・当たり・敵の行動には触れない
         (既存の仕組みが visible を使い、scene.remove で物を外すため)
       ・光源は対象にしない(層を外すと光らなくなる)。rcAlways を付けた物(外観など)は常に描く
  ========================================================= */
  let roomCells = null;   // {worldKey, rooms, cells:[{ids, objs, on}], neighbors}
  const RC_TOUCH = 0.7, RC_NEAR = 6, RC_THRESH = 2.5;
  function rcIds(ids){ return ids.length ? ids.slice().sort().join('|') : '*'; }
  function rcNearest(rooms, x, z){
    let best = null, bd = RC_NEAR;
    rooms.forEach(r=>{
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
      if(d < bd){ bd = d; best = r; }
    });
    return best;
  }
  function rcKeyRect(rooms, x0, x1, z0, z1){
    const T = RC_TOUCH;
    const ids = rooms.filter(r=> x1 > r.x0 - T && x0 < r.x1 + T && z1 > r.z0 - T && z0 < r.z1 + T).map(r=> r.id);
    if(!ids.length){ const n = rcNearest(rooms, (x0 + x1)/2, (z0 + z1)/2); if(n) ids.push(n.id); }
    return rcIds(ids);
  }
  function rcKeyPoint(rooms, x, z){
    const T = 0.3;
    const ids = rooms.filter(r=> x >= r.x0 - T && x <= r.x1 + T && z >= r.z0 - T && z <= r.z1 + T).map(r=> r.id);
    if(!ids.length){ const n = rcNearest(rooms, x, z); if(n) ids.push(n.id); }
    return rcIds(ids);
  }
  const _rcBox = new THREE.Box3(), _rcV = new THREE.Vector3();
  function rcKeyObject(rooms, o){
    o.updateMatrixWorld(true);
    _rcBox.setFromObject(o);
    if(_rcBox.isEmpty()) return rcKeyPoint(rooms, o.position.x, o.position.z);
    _rcBox.getCenter(_rcV);
    return rcKeyPoint(rooms, _rcV.x, _rcV.z);
  }
  // 静的バッチを部屋ごとに分けてまとめる(batchStatic の代わりに使う)
  function roomCellBatch(rooms, fn){
    beginStaticBatch();
    try{ fn(); }
    finally{
      const buckets = batchBuckets;
      batching = false; batchBuckets = null;
      const byCell = new Map();
      if(buckets) buckets.forEach((boxes, mat)=> boxes.forEach(b=>{
        const k = rcKeyRect(rooms, b.cx - b.sizeX/2, b.cx + b.sizeX/2, b.cz - b.sizeZ/2, b.cz + b.sizeZ/2);
        let m = byCell.get(k); if(!m){ m = new Map(); byCell.set(k, m); }
        let a = m.get(mat); if(!a){ a = []; m.set(mat, a); }
        a.push(b);
      }));
      byCell.forEach((m, k)=>{
        const before = new Set(scene.children);
        batching = true; batchBuckets = m;
        endStaticBatch();
        scene.children.forEach(o=>{ if(!before.has(o)) o.userData.rcCell = k; });
      });
    }
  }
  // 開口(gaps)で繋がる二つの部屋の、開口の中心(無ければ null)。'full' はその辺の全部
  function rcOpening(a, b){
    const E = 0.01, ga = a.gaps || {}, gb = b.gaps || {};
    const seg = (g, lo, hi)=> g === 'full' ? [lo, hi] : (Array.isArray(g) ? g : null);
    const ov = (p, q)=> p && q && Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > 0.5 ? [Math.max(p[0], q[0]), Math.min(p[1], q[1])] : null;
    let o;
    if(Math.abs(a.z1 - b.z0) < E && (o = ov(seg(ga.N, a.x0, a.x1), seg(gb.S, b.x0, b.x1)))) return {x:(o[0] + o[1])/2, z:a.z1};
    if(Math.abs(a.z0 - b.z1) < E && (o = ov(seg(ga.S, a.x0, a.x1), seg(gb.N, b.x0, b.x1)))) return {x:(o[0] + o[1])/2, z:a.z0};
    if(Math.abs(a.x1 - b.x0) < E && (o = ov(seg(ga.E, a.z0, a.z1), seg(gb.W, b.z0, b.z1)))) return {x:a.x1, z:(o[0] + o[1])/2};
    if(Math.abs(a.x0 - b.x1) < E && (o = ov(seg(ga.W, a.z0, a.z1), seg(gb.E, b.z0, b.z1)))) return {x:a.x0, z:(o[0] + o[1])/2};
    return null;
  }
  /* 区画を作る。objs はその世界の物(scene の子)。光源・rcAlways の物・森など外の物は渡さないか除く */
  function initRoomCells(worldKey, rooms, objs){
    const byKey = new Map();
    objs.forEach(o=>{
      if(!o || o.isLight || o.userData.rcAlways) return;
      const k = o.userData.rcCell || rcKeyObject(rooms, o);
      if(k === '*') return;
      let c = byKey.get(k); if(!c){ c = {ids:k.split('|'), objs:[], on:true}; byKey.set(k, c); }
      c.objs.push(o);
    });
    const neighbors = {};
    rooms.forEach(a=>{
      neighbors[a.id] = [];
      rooms.forEach(b=>{
        if(a === b) return;
        const op = rcOpening(a, b);
        if(op) neighbors[a.id].push({id:b.id, x:op.x, z:op.z});
      });
    });
    const byId = {}; rooms.forEach(q=>{ byId[q.id] = q; });
    roomCells = {worldKey, rooms, byId, cells:[...byKey.values()], neighbors, vis:new Set(), shotRoom:null, shotLinger:0, lastId:null};
  }
  function rcRoomAt(rooms, x, z){
    for(let i=0;i<rooms.length;i++){ const r = rooms[i]; if(x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r; }
    return null;
  }
  function rcDoorClosedAt(x, z){
    for(let i=0;i<doors.length;i++){
      const d = doors[i];
      if(!d.opened && Math.hypot(d.pos.x - x, d.pos.z - z) < 1.6) return true;
    }
    return false;
  }
  function rcSetLayer(o, on){ o.traverse(n=>{ if(n.isLight) return; if(on) n.layers.enable(0); else n.layers.disable(0); }); }
  function updateRoomCells(dt){
    const rc = roomCells;
    if(!rc || rc.worldKey !== currentWorldKey) return;
    const x = state.pos.x, z = state.pos.z;
    const vis = rc.vis; vis.clear();
    /* 今いる部屋 ＋ 扉の無い開口の先 ＋ 開いている扉の先(距離は問わない)。閉じている扉の先は描かない。
       プレイヤーがどの部屋にいるかだけで決める(カメラの位置は使わない)。境の上は直前の部屋 */
    const here = rcRoomAt(rc.rooms, x, z);
    if(here) rc.lastId = here.id;
    let r = here || (rc.lastId ? rc.byId[rc.lastId] : null);
    if(!here && r){
      // 部屋の外(前庭・ワープ先など)へ離れたら、前の部屋は描かない(境の上の一瞬だけ保つ)
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
      if(d > RC_THRESH){ rc.lastId = null; r = null; }
    }
    if(r){
      vis.add(r.id);
      const ns = rc.neighbors[r.id];
      for(let i=0;i<ns.length;i++){
        const n = ns[i];
        if(rcDoorClosedAt(n.x, n.z)) continue;
        vis.add(n.id);
      }
    }
    if(!here){
      // 部屋の外(戸口・前庭など): 境のすぐそばの部屋だけ
      for(let i=0;i<rc.rooms.length;i++){
        const q = rc.rooms[i];
        const d = Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1));
        if(d < RC_THRESH && !rcDoorClosedAt(Math.max(q.x0, Math.min(q.x1, x)), Math.max(q.z0, Math.min(q.z1, z)))) vis.add(q.id);
      }
    }
    // 見せる場面のカメラが映す部屋(カメラが戻る間も少しだけ残す)
    if(sceneShot){ const t = rcRoomAt(rc.rooms, sceneShot.x, sceneShot.z); if(t){ rc.shotRoom = t.id; rc.shotLinger = 1.2; } }
    if(rc.shotLinger > 0){ rc.shotLinger -= dt || 0; if(rc.shotRoom) vis.add(rc.shotRoom); }
    for(let i=0;i<rc.cells.length;i++){
      const c = rc.cells[i];
      let on = false;
      for(let j=0;j<c.ids.length;j++) if(vis.has(c.ids[j])){ on = true; break; }
      if(on !== c.on){ c.on = on; c.objs.forEach(o=> rcSetLayer(o, on)); }
    }
    // 宝箱・敵も、見えていない部屋のものは描かない(気づいている敵・近い敵は描く)
    rcHideUnseen(rc, chests, vis, false); rcHideUnseen(rc, enemies, vis, true);
  }
  function rcHideUnseen(rc, list, vis, isEnemy){
    for(let i=0;i<list.length;i++){
      const it = list[i];
      if(!it || !it.group) continue;
      const p = it.group.position;
      const r = rcRoomAt(rc.rooms, p.x, p.z);
      const engaged = isEnemy && onSameFloor(p.y) && (it.triggered || Math.hypot(p.x - state.pos.x, p.z - state.pos.z) < 12);
      const hide = !!r && !vis.has(r.id) && !engaged;
      if(it.rcUnseen === hide) continue;
      it.rcUnseen = hide;
      rcSetLayer(it.group, !hide);
    }
  }

  function updateLore(){
    let nearby = null;
    if(!nearbyDoor && !nearbyStairs){
      loreObjects.forEach(l=>{
        if(state.pos.distanceTo(l.pos) < l.radius) nearby = l;
      });
    }
    nearbyLore = nearby;
    updateInteractPrompt();
  }

  // the leftmost restroom stall: interacting here plays a short "you doze
  // off" sequence, then wakes the player in the underground waterway
  let stallTriggers = [];
  let nearbyStallTrigger = null;
  function registerLeftmostStallTrigger(pos){
    stallTriggers.push({pos:pos.clone(), radius:1.1}); // stalls are only 2.5 wide - a larger radius bleeds into the neighbor
  }
  function updateStallTrigger(){
    let nearby = null;
    if(!nearbyDoor && !nearbyStairs){
      stallTriggers.forEach(s=>{
        if(state.pos.distanceTo(s.pos) < s.radius) nearby = s;
      });
    }
    nearbyStallTrigger = nearby;
    updateInteractPrompt();
  }

  function updateBartenderProximity(){
    if(!state.started || currentWorldKey!=='tavern'){
      nearbyBartender = false; nearbySmith = false; nearbyShadowGuide = false; updateInteractPrompt(); return;
    }
    const serviceFree = !nearbyDoor && !nearbyStairs && !nearbyStallTrigger;
    const talkFree = !nearbyStairs && !nearbyStallTrigger;
    nearbyBartender = serviceFree && !state.sortied && state.pos.distanceTo(BARTENDER_POS) < 3;
    // 鍛冶士の加入前(剣士だけの序盤)は、そこに施設が無い(PROGRESSION-004)
    // 再会の会話が済むまでは、鑑定・強化を出さない(近づくと先に再会の会話が始まる。CAMERA-001)
    nearbySmith = serviceFree && !nearbyBartender && smithFacilityAvailable(state) && !smithGreetingPending()
               && state.pos.distanceTo(SMITH_POS) < 3;
    // 酒場の片隅は扉の判定と少し重なる。謎のNPCに近づいたのに、扉が
    // 優先されて会話できないままだと「そこに居るのに話せない」感触になる
    // ため、影の旅人だけは扉の近接中でも少し広めに拾う
    nearbyShadowGuide = talkFree && !nearbyBartender && !nearbySmith && shadowGuideSeated()
      && state.pos.distanceTo(SHADOW_GUIDE_POS) < 4.5;
    updateInteractPrompt();
  }
  function updateWaterwayColdTimer(dt){
    if(state.waterwayColdTimerFired || state.waterwayColdTimerT<=0) return;
    if(state.dialogueActive || state.paused) return; // don't count down while a dialogue/menu already has focus
    state.waterwayColdTimerT -= dt;
    if(state.waterwayColdTimerT<=0){
      state.waterwayColdTimerFired = true;
      state.dialogueActive = true;
      state.dialogueBoss = null;
      state.dialogueKind = null;
      state.dialogueLines = isRepeatRun('waterway')
        ? getWaterwayRepeatLines(WATERWAY_COLD_REPEAT)
        : getWaterwayLines(WATERWAY_COLD_LINES);
      state.dialogueIndex = 0;
      document.getElementById('dialogue-name').textContent = state.name || '';
      document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
      document.getElementById('dialogue-overlay').classList.add('active');
    }
  }
  function triggerStallSleep(){
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'waterwaySleep';
    state.dialogueLines = isRepeatRun('waterway')
      ? getWaterwayRepeatLines(WATERWAY_SLEEP_REPEAT)
      : getWaterwayLines(WATERWAY_SLEEP_LINES);
    state.dialogueIndex = 0;
    document.getElementById('dialogue-name').textContent = state.name || '';
    document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
    document.getElementById('dialogue-overlay').classList.add('active');
  }

  function readLore(lore){
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = null;
    state.dialogueLines = lore.lines;
    state.dialogueIndex = 0;
    lore.read = true;
    document.getElementById('dialogue-name').textContent = lore.title;
    document.getElementById('dialogue-text').textContent = lore.lines[0];
    document.getElementById('dialogue-overlay').classList.add('active');
  }

  // single interact prompt shared by doors, staircases and lore notes: shows
  // a plain message, not a flashy call-to-action button
  function updateInteractPrompt(){
    const target = nearbyShadowGuide || nearbyDoor || nearbyStairs || nearbyKey || nearbyLore || nearbyChest || nearbyStallTrigger || nearbyBartender || nearbySmith || nearbyRoad2Camp;
    const el = document.getElementById('interact-btn');
    if(!el) return;
    el.classList.toggle('show', !!target && !state.paused && !state.dialogueActive);
    el.classList.remove('branch-warn','branch-locked'); // 毎フレーム見直すので、まず消してから必要なら付け直す
    if(nearbyShadowGuide) el.textContent = '💬 話しかける';
    else if(nearbyDoor) el.textContent = '扉を開ける';
    else if(nearbyStairs && nearbyStairs.promptText){
      // 扉・梯子・昇降口として見せる通路(幽霊船)。文言は通路の側が決める
      el.textContent = typeof nearbyStairs.promptText === 'function' ? nearbyStairs.promptText() : nearbyStairs.promptText;
    }
    else if(nearbyStairs){
      const s = nearbyStairs;
      const def = s.routeNode ? routeNodeDef(s.routeNode) : null;
      if(!def){
        el.textContent = '階段を使う';
      } else if(!routeCanEnter(s.routeNode)){
        el.textContent = def.name + '(閉ざされている)';
        el.classList.add('branch-locked');
      } else if(routeVisited(s.routeNode)){
        el.textContent = def.name + 'へ向かう';
      } else {
        el.textContent = def.name + 'へ(後戻りできません)';
        el.classList.add('branch-warn');
      }
    }
    else if(nearbyKey) el.textContent = '鍵を拾う';
    else if(nearbyLore) el.textContent = nearbyLore.promptText || (nearbyLore.read ? 'もう一度読む' : '読む');   // 壁の模様などは「調べる」(道(新) R3-4b)
    else if(nearbyChest) el.textContent = '調べる';
    else if(nearbyStallTrigger) el.textContent = '個室に入る';
    else if(nearbyBartender) el.textContent = '🗺️ 店主と話す(出撃)';
    /* 第一章の鍛冶屋は装備を管理する場所(HD-2)。鑑定・強化はテストモードにだけある。
       仮設の作業台はテストモードにしか建たない(PROGRESSION-004) */
    else if(nearbySmith) el.textContent = state.smithJoined
      ? (legacyGrowth() ? '🔨 鍛冶士と話す(鑑定・強化)' : '🔨 鍛冶士と話す(装備の管理)')
      : '🧰 仮設の作業台(鑑定・強化)';
    else if(nearbyRoad2Camp) el.textContent = '🔥 支援を選ぶ';   // 道(新)の野営地(R3-4、DEC-025 E-2)
  }

  /* インタラクトの対象のワールド座標(UI-002-D WI-D6: 表示を対象の上に出すため)。
     対象の選び方は updateInteractPrompt() と同じ順。店主・鍛冶士・影の旅人は距離の判定に
     使っている位置の定数、それ以外は各オブジェクトの .pos。無ければ null(プレイヤーの上に出す) */
  function interactTargetWorldPos(){
    if(nearbyShadowGuide) return SHADOW_GUIDE_POS;
    const obj = nearbyDoor || nearbyStairs || nearbyKey || nearbyLore || nearbyChest || nearbyStallTrigger;
    if(obj && obj.pos) return obj.pos;
    if(nearbyBartender) return BARTENDER_POS;
    if(nearbySmith) return SMITH_POS;
    if(nearbyRoad2Camp) return new THREE.Vector3(nearbyRoad2Camp.x, nearbyRoad2Camp.y + 1, nearbyRoad2Camp.z);   // 野営地の焚き火(R3-4)
    return null;
  }

  function interact(){
    /* 処刑(Phase 4)を最優先で見る。窓は 1.6 秒しか開かないのに対して
       扉や調べ物は逃げないので、競合したら処刑を優先するのが正しい。
       成立しなければ false が返り、以降は従来どおり */
    if(tryExecution()) return;
    if(nearbyShadowGuide){ talkToShadowGuide(); }
    else if(nearbyDoor){ openDoor(nearbyDoor); }
    else if(nearbyStairs){ useStairs(); }
    else if(nearbyKey){ takeBossKey(nearbyKey); }
    else if(nearbyLore){ readLore(nearbyLore); }
    else if(nearbyChest){ revealMimic(nearbyChest); }
    else if(nearbyStallTrigger){ triggerStallSleep(); }
    else if(nearbyBartender){ toggleScenarioSelect(); }   // 鍛冶士の再会を待つ間の止め方は toggleScenarioSelect の中(CAMERA-001)
    else if(nearbySmith){ toggleAppraisal(); }
    else if(nearbyRoad2Camp){ road2OpenSupportPicker(); }
  }

  // wraps any instant relocation in a short fade so the cut isn't jarring
  let fadeBusy = false;
  function fadeTransition(midFn){
    if(fadeBusy){ midFn(); return; }
    fadeBusy = true;
    const el = document.getElementById('screen-fade');
    if(!el){ midFn(); fadeBusy = false; return; }
    el.classList.add('on');
    setTimeout(()=>{
      midFn();
      setTimeout(()=>{ el.classList.remove('on'); fadeBusy = false; }, 60);
    }, 230);
  }

  // 実際の移動そのもの。手動(useStairs)からも自動(triggerAutoStairs)からも
  // 同じものを呼ぶので、どちらの経路でも着地の後始末が食い違わない
  function stairMoveTo(s){
    state.pos.copy(s.targetPos);
    state.vel.set(0,0,0);
    // land cleanly: no stale fall speed, no stale "safe" spot on the floor
    // below, and no void timer carried across the transition
    state.yVel = 0;
    state.grounded = true;
    voidT = 0;
    lastSolid = state.pos.clone();
    if(state.safePos) state.safePos.copy(state.pos);
    repositionAlliesToPlayer();
    camera.position.copy(state.pos).add(getCamOffset());
    spawnLog('🪜 ' + s.label);
    if(s.routeNode && routeEnter(s.routeNode)){
      const def = routeNodeDef(s.routeNode);
      if(def && def.commitMsg) spawnLog(def.commitMsg);
      if(ROUTE_ONCOMMIT_EFFECTS[s.routeNode]) ROUTE_ONCOMMIT_EFFECTS[s.routeNode]();
    }
    // 着いた向き(幽霊船の通路)と、着いた後の処理
    if(s.arriveFace != null){ state.facing = s.arriveFace; if(player) player.rotation.y = s.arriveFace; }
    if(s.onArrive) s.onArrive(s);
  }

  function useStairs(){
    if(!nearbyStairs) return;
    const s = nearbyStairs;
    // ルート分岐: 同じ分岐グループの別の道を既に選んでいれば、この階段は塞がれている
    if(s.routeNode && !routeCanEnter(s.routeNode)){
      const def = routeNodeDef(s.routeNode);
      spawnToast((def && def.lockedMsg) || '🔒 こちらの道は、もう選べないようだ……', null, 'deny');
      return;
    }
    stairAutoArmed = false;   // 手動で移動した先で、いきなりautoが噛まないように
    /* 塞がっている通路(gateMsg)。調べると理由の一文だけを出す */
    if(s.gateKey && s.gateMsg && !isGateEnemyDead(s.gateKey)){ sfx('deny'); spawnToast(s.gateMsg, null, 'deny'); return; }
    /* 行き先がその時々で変わる通路(幽霊船: 帰還不能の後は船の奥へ繋がる)。
       resolve() は {blocked:'一文'} か {targetPos, label, arriveFace, onArrive} か {run:fn} を返す */
    if(s.resolve){
      const r = s.resolve(s);
      if(!r) return;
      if(r.blocked){ sfx('deny'); spawnToast(r.blocked, null, 'deny'); return; }
      if(r.run){ r.run(); return; }
      s.targetPos.copy(r.targetPos);
      s.label = r.label || s.label;
      s.arriveFace = r.arriveFace != null ? r.arriveFace : null;
      s.onArrive = r.onArrive || null;
    }
    fadeTransition(()=> stairMoveTo(s));
  }

  /* =========================================================
     TOWN RETURN PORTAL(「山を登る」拡張の各ボーナス部屋専用)
     洋館の屋根裏・幽霊船/神殿/水路の最深部は、主を倒した後にしか
     入れない追加エリア。既存の退却(performRetreat)は「まだ終えて
     いない周回を早めに切り上げる」ためのもので、報酬は7割になり
     トーストも「撤退」表現になる ―― だがここに来る時点で主の撃破
     報酬はすでに受け取り済みなので、退却の文脈は適切ではない
     (「クリア条件が不明」「戻る=途中離脱扱いになる」という報告の対応)。
     撤退とは別に、探索を終えて素直に酒場へ戻るための入口を用意し、
     returnToTown()を直接呼ぶ
  ========================================================= */
  let townReturnPoints = [];
  function registerTownReturnPoint(pos, radius){
    townReturnPoints.push({pos: pos.clone(), radius: radius || 1.8});
  }
  function buildTownReturnPortal(pos){
    const ringMat = new THREE.MeshStandardMaterial({color:0xfff0c0, emissive:0xffe6a0, emissiveIntensity:0.9, roughness:0.3, metalness:0.4});
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.11, 8, 24), ringMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.set(pos.x, 0.14, pos.z);
    scene.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({color:0xffe6a0, transparent:true, opacity:0.35, side:THREE.DoubleSide}));
    core.rotation.x = -Math.PI/2;
    core.position.set(pos.x, 0.11, pos.z);
    scene.add(core);
    const glow = new THREE.PointLight(0xffe6a0, 1.1, 11);
    glow.position.set(pos.x, 1.6, pos.z);
    scene.add(glow);
    registerTownReturnPoint(pos, 1.8);
  }
  let townReturnBusy = false;   // 異空間の裂け目と同じ理由: フェード中(約230ms)は
                                 // 毎フレーム距離判定が再実行されるため、同期的に立てる
  function updateTownReturnPoints(){
    if(townReturnBusy || !townReturnPoints.length) return;
    for(const p of townReturnPoints){
      if(state.pos.distanceTo(p.pos) < p.radius){
        townReturnBusy = true;
        spawnLog('🏠 探索を終えて酒場へ戻った');
        returnToTown(false);
        return;
      }
    }
  }

  /* =========================================================
