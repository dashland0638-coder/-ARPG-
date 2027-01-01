// HUD・ミニマップ・起動処理
// (14-hud-boot.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     HEALTH READOUTS
     A floating bar over any mob that has been hit recently, and a permanent
     bar for whichever boss is currently engaged - with notches on the two
     phase thresholds so the fight's structure is legible.
  ========================================================= */
  const mobBars = new Map();   // enemy -> element
  const mobPostureBars = new Map();   // enemy -> element (guardian/elite only)

  function mobBarFor(en){
    let el = mobBars.get(en);
    if(!el){
      el = document.createElement('div');
      el.className = 'mob-hp' + (en.strongMob ? ' elite' : '');
      el.innerHTML = '<i></i>';
      document.body.appendChild(el);
      mobBars.set(en, el);
    }
    return el;
  }

  // 体幹(崩し)ゲージ持ちの雑魚(ガード持ち・強敵)にだけ、HPバーの下に
  // 追加で細いバーを出す。ザコ全員に付けると画面が煩雑になるだけなので、
  // 「崩す駆け引きが実際に意味を持つ相手」だけに絞ってある
  function mobPostureBarFor(en){
    let el = mobPostureBars.get(en);
    if(!el){
      el = document.createElement('div');
      el.className = 'mob-posture' + (en.strongMob ? ' elite' : '');
      el.innerHTML = '<i></i>';
      document.body.appendChild(el);
      mobPostureBars.set(en, el);
    }
    return el;
  }

  function updateMobBars(){
    const showAll = !!state.debugMode;
    enemies.forEach(en=>{
      const engaged = !en.dead && !en.dormant && !en.isBoss &&
                      (showAll || (en.barT||0) > 0) && en.hp < en.hpMax;
      const showPosture = engaged && en.postureMax && (en.guardian || en.strongMob);
      if(!engaged){
        const old = mobBars.get(en);
        if(old) old.style.opacity = '0';
        const oldP = mobPostureBars.get(en);
        if(oldP) oldP.style.opacity = '0';
        return;
      }
      const v = en.group.position.clone(); v.y += foeBarHeight(en.sizeH, en.group.scale.y, en.strongMob);
      v.project(camera);
      const el = mobBarFor(en);
      if(v.z > 1 || v.y < -1){   // カメラの後ろ / 画面の下の外(縦画面では操作パネルの上に出てしまう)
        el.style.opacity = '0';
        const oldP = mobPostureBars.get(en);
        if(oldP) oldP.style.opacity = '0';
        return;
      }
      const left = (v.x*0.5+0.5)*gameView().w;
      const top  = (-v.y*0.5+0.5)*gameView().h;
      el.style.left = left + 'px';
      el.style.top  = top + 'px';
      el.style.opacity = '1';
      el.firstChild.style.width = Math.max(0, en.hp/en.hpMax*100) + '%';
      if(showPosture){
        const pel = mobPostureBarFor(en);
        pel.style.left = left + 'px';
        pel.style.top  = (top + (en.strongMob ? 7 : 6)) + 'px';
        pel.style.opacity = '1';
        const ratio = en.knockedDown ? 1 : (en.posture / en.postureMax);
        pel.firstChild.style.width = Math.max(0, ratio*100) + '%';
        pel.classList.toggle('brk', ratio >= 0.7);
      } else {
        const oldP = mobPostureBars.get(en);
        if(oldP) oldP.style.opacity = '0';
      }
    });
  }

  function tickMobBarTimers(dt){
    enemies.forEach(en=>{ if(en.barT > 0) en.barT -= dt; });
  }

  function hideMobBars(){
    mobBars.forEach(el=> el.style.opacity = '0');
    mobPostureBars.forEach(el=> el.style.opacity = '0');
    const wrap = document.getElementById('boss-bar-wrap');
    if(wrap && wrap.classList.contains('show')){ wrap.classList.remove('show'); noticeHudChanged(); }
    const lbl = document.getElementById('minimap-label');
    if(lbl) lbl.classList.remove('show');
  }

  function clearMobBars(){
    mobBars.forEach(el=> el.remove());
    mobBars.clear();
    mobPostureBars.forEach(el=> el.remove());
    mobPostureBars.clear();
  }

  let bossBarChip = 100;
  function updateBossBar(dt){
    const wrap = document.getElementById('boss-bar-wrap');
    const boss = enemies.find(e=>e.isBoss && e.triggered && !e.dead);
    if(!boss || state.paused || state.activeOverlay!=='none'){
      if(wrap.classList.contains('show')){ wrap.classList.remove('show'); noticeHudChanged(); }
      return;
    }
    if(!wrap.classList.contains('show')){ wrap.classList.add('show'); noticeHudChanged(); }   // 上の帯の通知はボスバーの下へ(UI-VISUAL-001)
    const pct = Math.max(0, boss.hp/boss.hpMax*100);
    document.getElementById('boss-bar-name').textContent = boss.dialogueName || '強敵';
    document.getElementById('boss-bar-fill').style.width = pct + '%';
    // the pale chip catches up slowly, so the size of a hit is readable
    bossBarChip = Math.max(pct, bossBarChip - dt*38);
    document.getElementById('boss-bar-chip').style.width = bossBarChip + '%';
    const phase = boss.phase || 1;
    document.getElementById('boss-bar-phase').textContent = '第' + phase + '形態';
    // 体幹ゲージ: ボスも雑魚と同じpostureMax/postureを持つので、HPバーの
    // 下にもう一段。崩し目前(70%)で橙に変わり、崩れた瞬間は満タンの
    // まま知覚できる長さだけ止まる(トリガー元はdealDamageToEnemy参照)
    if(boss.postureMax){
      const postureEl = document.getElementById('boss-bar-posture-fill');
      const ratio = boss.knockedDown ? 1 : (boss.posture / boss.postureMax);
      postureEl.style.width = Math.max(0, ratio*100) + '%';
      postureEl.classList.toggle('brk', ratio >= 0.7);
    }
  }

  /* Settings the player can actually reach. Shake in particular is a comfort
     control, not a preference - anyone prone to motion sickness needs to be
     able to switch it off without giving up the rest of the feedback. */
  const SFX_STEPS    = [{v:0,   label:'オフ'}, {v:0.25, label:'小'}, {v:0.5, label:'中'}, {v:0.85, label:'大'}];
  const BGM_STEPS    = [{v:0,   label:'オフ'}, {v:0.2,  label:'小'}, {v:0.4, label:'中'}, {v:0.7,  label:'大'}];
  const SHAKE_STEPS  = [{v:0,   label:'オフ'}, {v:0.5,  label:'控えめ'}, {v:1, label:'標準'}, {v:1.5, label:'強め'}];
  const BRIGHT_STEPS = [{v:0.78, label:'暗め'}, {v:1, label:'標準'}, {v:1.25, label:'明るめ'}];
  const HITSTOP_STEPS = [{v:0, label:'オフ'}, {v:0.6, label:'控えめ'}, {v:1, label:'標準'}, {v:1.5, label:'強め'}];
  const QUALITY_STEPS = [
    {label:'軽量', ratio:1.0,  shadowSize:512,  shadowSpan:20},
    {label:'標準', ratio:1.5,  shadowSize:1024, shadowSpan:28},
    {label:'高',   ratio:2.0,  shadowSize:2048, shadowSpan:34},
  ];
  let sfxIdx = 2, bgmIdx = 2, shakeIdx = 2, brightIdx = 1, qualityIdx = 1, hitStopIdx = 2, shadowOn = true;
  // カメラ自動追従: 進行方向へゆっくりカメラを回し、先の様子や敵の有無を
  // ミニマップ頼みにせず見られるようにする(手動回転・ロックオン中は
  // 干渉しない。updateCamera側で実際の補間を行う)。
  // カメラ左右反転: Q/E・右スティック・タッチの左右回転ボタンの符号を
  // まとめて反転させるプレイヤー設定
  let camAutoOn = true, camInvertOn = false;
  /* カメラの高さ(#21): 見下ろし角度を好みで変えられるように。
     基準(0)は戦闘カメラの高さ ―― COMBAT_CAMERA.height(core/battle-camera.js)
     が 8.0 で、この5段はそこからの相対値。高さだけを前後させ、距離は
     動かさない(距離を変えると「画面に映る範囲」まで変わってしまうため、
     角度だけを動かす)という元の意味はそのまま。

     戦闘 / 非戦闘の距離切り替えが入ったので、実際に state.camHeight を
     書くのは applyCameraProfile()(13-update-loop.js)ただ1箇所にした。
     ここは「ユーザーの好み」を預けるだけ ―― 両方が書くと二重加算になる。 */
  const CAMHEIGHT_STEPS = [
    {v:-3,   label:'低め'},
    {v:-1.5, label:'やや低め'},
    {v:0,    label:'標準'},
    {v:1.5,  label:'やや高め'},
    {v:3,    label:'高め'},
  ];
  let camHeightIdx = 2; // 標準 = 現在の値を基準
  function applyCamHeightSetting(){
    camHeightUserOffset = CAMHEIGHT_STEPS[camHeightIdx].v;
    applyCameraProfile();   // 設定画面を閉じる前に、その場で反映させる
  }

  function refreshSettingLabels(){
    document.getElementById('set-sfx').textContent = SFX_STEPS[sfxIdx].label;
    document.getElementById('set-bgm').textContent = BGM_STEPS[bgmIdx].label;
    document.getElementById('set-shake').textContent = SHAKE_STEPS[shakeIdx].label;
    document.getElementById('set-shadow').textContent = shadowOn ? 'あり' : 'なし';
    document.getElementById('set-costume').textContent = currentCostumeLabel();   // 衣装(CHARACTER-PIPELINE-001)
    document.getElementById('set-bright').textContent = BRIGHT_STEPS[brightIdx].label;
    document.getElementById('set-quality').textContent = QUALITY_STEPS[qualityIdx].label;
    document.getElementById('set-dot').textContent = DOT_STEPS[dotIdx].label;
    document.getElementById('set-hitstop').textContent = HITSTOP_STEPS[hitStopIdx].label;
    document.getElementById('set-camfollow').textContent = camBehindOn ? '背後' : '俯瞰';
    document.getElementById('set-camfinish').textContent = camFinishQuiet ? '控えめ' : '標準';
    document.getElementById('set-camauto').textContent = camAutoOn ? 'あり' : 'なし';
    document.getElementById('set-caminvert').textContent = camInvertOn ? 'あり' : 'なし';
    document.getElementById('set-camheight').textContent = CAMHEIGHT_STEPS[camHeightIdx].label;
    saveSettings();
  }

  // Turning shadowMap.enabled off on its own leaves the already-compiled
  // materials sampling a stale shadow map, so the shadows appear to stay.
  // The light has to stop casting, every mesh has to stop taking part, and
  // every material has to be told to recompile.
  function applyShadowSetting(){
    renderer.shadowMap.enabled = shadowOn;
    if(sunLight) sunLight.castShadow = shadowOn;
    scene.traverse(o=>{
      if(o.isMesh){
        if(o.userData.castShadowDefault === undefined){
          o.userData.castShadowDefault = o.castShadow;
          o.userData.receiveShadowDefault = o.receiveShadow;
        }
        o.castShadow    = shadowOn && o.userData.castShadowDefault;
        o.receiveShadow = shadowOn && o.userData.receiveShadowDefault;
      }
      if(o.material){
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(mt=>{ mt.needsUpdate = true; });
      }
    });
    renderer.shadowMap.needsUpdate = true;
  }

  function applyQualitySetting(){
    const q = QUALITY_STEPS[qualityIdx];
    if(!dotOn()) renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.ratio));
    if(sunLight){
      sunLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if(sunLight.shadow.map){ sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
      const s = q.shadowSpan;
      sunLight.shadow.camera.left = -s; sunLight.shadow.camera.right = s;
      sunLight.shadow.camera.top  =  s; sunLight.shadow.camera.bottom = -s;
      sunLight.shadow.camera.updateProjectionMatrix();
    }
  }
  function bindSettings(){
    document.getElementById('set-sfx').addEventListener('click', ()=>{
      sfxIdx = (sfxIdx+1) % SFX_STEPS.length;
      resumeAudio();
      setSfxVolume(SFX_STEPS[sfxIdx].v);
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-bgm').addEventListener('click', ()=>{
      bgmIdx = (bgmIdx+1) % BGM_STEPS.length;
      resumeAudio();
      setBgmVolume(BGM_STEPS[bgmIdx].v);
      refreshSettingLabels();
      sfx('ui');
    });
    /* 通知の表示の確認用(UI-VISUAL-001。?dev=1 の時だけ)。E2E が種類ごとの表示先・優先度・まとめを確かめる */
    if(DEV_UI) window.__uiNotice = (text, color, kind)=> spawnToast(text, color, kind);
    // 確認用の段階の切り替え(?dev=1 の時だけ出す)。押すたびに 自動 → 剣士 → … → 完成版 → 自動
    if(DEV_UI){
      const row = document.getElementById('set-bgm-stage-row'), btn = document.getElementById('set-bgm-stage');
      row.style.display = '';
      btn.addEventListener('click', ()=>{
        const order = [null, ...TAVERN_BGM_STAGES];
        bgmStageOverride = order[(order.indexOf(bgmStageOverride) + 1) % order.length];
        btn.textContent = bgmStageOverride ? BGM_STAGE_LABELS[bgmStageOverride] : '自動';
        resumeAudio();
        updateTavernBgmStage();   // メニューを開いたままでもすぐ切り替わる(酒場にいる時だけ)
        sfx('ui');
      });
    }
    document.getElementById('set-shake').addEventListener('click', ()=>{
      shakeIdx = (shakeIdx+1) % SHAKE_STEPS.length;
      state.shakeScale = SHAKE_STEPS[shakeIdx].v;
      refreshSettingLabels();
      addShake(0.12);   // preview the new strength immediately
      sfx('ui');
    });
    document.getElementById('set-shadow').addEventListener('click', ()=>{
      shadowOn = !shadowOn;
      applyShadowSetting();
      refreshSettingLabels();
      sfx('ui');
    });
    /* 衣装(CHARACTER-PIPELINE-001): 今の職の 新メイン(Blender の GLB) ↔ レガシー(今までの姿)。見た目だけで、
       モーション・判定・数値は変わらない。上位職の転身中・新メインの無い職はレガシーのまま(押しても選択だけ残る) */
    if(mainCostumeRequested(location.search)) document.getElementById('set-costume-row').style.display = '';   // 通常は出さない(DEC-067 N-42)
    document.getElementById('set-costume').addEventListener('click', ()=>{
      toggleCurrentCostume();
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-bright').addEventListener('click', ()=>{
      brightIdx = (brightIdx+1) % BRIGHT_STEPS.length;
      state.brightness = BRIGHT_STEPS[brightIdx].v;
      applyWorldMood(currentWorldKey);   // re-derive exposure from the scenario
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-hitstop').addEventListener('click', ()=>{
      hitStopIdx = (hitStopIdx+1) % HITSTOP_STEPS.length;
      state.hitStopScale = HITSTOP_STEPS[hitStopIdx].v;
      hitStopT = 0;
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-dot').addEventListener('click', ()=>{
      dotIdx = (dotIdx+1) % DOT_STEPS.length;
      applyDotSetting();
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-quality').addEventListener('click', ()=>{
      qualityIdx = (qualityIdx+1) % QUALITY_STEPS.length;
      applyQualitySetting();
      if(currentWorldObjects.length) applySurfaceDetail(currentWorldObjects, qualityIdx > 0, renderer);
      refreshSettingLabels();
      sfx('ui');
    });
    /* 探索カメラ(CHAPTER1-EXPERIENCE-REBUILD-001): 広い俯瞰(既定)/ 背後の追従。戦闘カメラは変わらない */
    document.getElementById('set-camfollow').addEventListener('click', ()=>{
      camBehindOn = !camBehindOn;
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-camfinish').addEventListener('click', ()=>{
      camFinishQuiet = !camFinishQuiet;
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-camauto').addEventListener('click', ()=>{
      camAutoOn = !camAutoOn;
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-caminvert').addEventListener('click', ()=>{
      camInvertOn = !camInvertOn;
      refreshSettingLabels();
      sfx('ui');
    });
    document.getElementById('set-camheight').addEventListener('click', ()=>{
      camHeightIdx = (camHeightIdx+1) % CAMHEIGHT_STEPS.length;
      applyCamHeightSetting();
      refreshSettingLabels();
      sfx('ui');
    });
    bindVersionTap();
    checkForNewerBuild();
    refreshSettingLabels();
  }

  /* ---- バージョン表記の連打でデバッグモード ----
     iPhone実機だけでテストしていると、キーボードのバッククォート
     (09-save-load.js の keydown)に手が届かず、計測パネルを出せない。
     そこでメニュー下端のバージョン表記を素早く5回叩いたときだけ、
     キーボードと同じ toggleDebugMode() を呼ぶ。切り替えの中身
     (トースト・バッジ・当たり判定表示・#perf-panel)は一切いじって
     いないので、PC操作との差はここの入口だけになる。

     pointerup だけを見る。touchend と click の両方を拾うと iOS では
     1タップが2回数えられてしまうため、イベントは1種類に絞っている
     (pointer event は iOS Safari 13 以降で使える)。 */
  const VERSION_TAP_COUNT = 5;
  const VERSION_TAP_GAP_MS = 1500;   // これ以上間が空いたら数え直し
  let versionTaps = 0;
  let versionTapLast = 0;
  function appBuildId(){ return typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : 'dev'; }

  /* 公開中のビルドが新しければ、タイトル画面のうちに 1 回だけ読み直す(core/build-check.js)。
     開発サーバー(build 'dev')・プレイ中・version.json が読めない時は何もしない。
     読み直した印は URL(?build=)に持つ ―― sessionStorage が使えない端末でも繰り返さない。
     印のあるページでは読み直さない(読み直しは最大 1 回) */
  /* タイトル画面だけが出ているか。テストモードの職業選択(#testmode-screen。出ている間は
     #title-screen が消える)・確認・メニュー等の画面が開いていれば false */
  function titleScreenIdle(){
    const title = document.getElementById('title-screen');
    const testScreen = document.getElementById('testmode-screen');
    const confirmEl = document.getElementById('confirm-overlay');
    const otherScreenOpen = !!(testScreen && testScreen.style.display && testScreen.style.display !== 'none')
      || !!(confirmEl && confirmEl.classList.contains('active'))
      || !!(state.activeOverlay && state.activeOverlay !== 'none')
      || !!state.dialogueActive;
    return titleIsIdle({started: !!state.started, titleDisplay: title ? title.style.display : '', otherScreenOpen});
  }
  let buildCheckLastMs = -Infinity;
  function checkForNewerBuild(){
    const local = appBuildId();
    if(local === 'dev' || typeof fetch !== 'function') return;
    if(reloadMarker(location.search)) return;   // 1 回読み直したページでは見ない
    const now = performance.now();
    if(now - buildCheckLastMs < 30000) return;   // 復帰のたびに読みに行かない
    buildCheckLastMs = now;
    fetch('version.json?t=' + Date.now(), {cache:'no-store'})
      .then(r=> r.ok ? r.json() : null)
      .then(data=>{
        const remote = data && data.build;
        // 返ってきた時点の画面で判定する(読みに行った後にゲームを始めた・別の画面を開いた時は読み直さない)
        const action = buildCheckAction({localBuild: local, remoteBuild: remote,
          reloadedFor: reloadMarker(location.search), started: !!state.started, onTitle: titleScreenIdle()});
        if(action === 'reload') location.replace(reloadUrl(location.href, remote));
      })
      .catch(()=>{});
  }
  /* ホーム画面アプリは閉じずにバックグラウンドから戻ることが多い。タイトル画面に戻ってきた時も見る */
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState === 'visible' && titleScreenIdle()) checkForNewerBuild();
  });

  function bindVersionTap(){
    const el = document.getElementById('menu-version');
    if(!el) return;
    // build(公開時の commit)を添える。実機で動いているビルドを見分けるため(UI-002-H 追補 2)
    el.textContent = versionLabel(typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0', appBuildId());
    el.addEventListener('pointerup', ()=>{
      const now = performance.now();
      versionTaps = (now - versionTapLast > VERSION_TAP_GAP_MS) ? 1 : versionTaps + 1;
      versionTapLast = now;
      if(versionTaps >= VERSION_TAP_COUNT){
        versionTaps = 0;
        toggleDebugMode();
      }
    });
  }

  // メイン武器なら「M」、サブ武器なら「S」を表示。サブは色も変えて一目で分かるようにする
  // 現在の武器種のアイコンをバッジとして表示する(メイン=通常色、サブ=強調色)
  /* ---- 階層表示 ----
     ARPG開発アイデアまとめ 9番「1ステージ=3〜5階層」の例(1F通常戦闘・
     2F特殊イベント・3F回復整理・4F強敵・5Fボス)に、洋館の既存構造
     (玄関→分岐→大広間→第2分岐→ボス。大広間の休憩ポイント=回復の姿見は ENEMY-VISUAL-002 で撤去)をそのまま
     当てはめている。新しい階層を物理的に作るのではなく、既存の
     ルートグラフ(state.routeNode)にラベルを乗せるだけの軽量な実装。
     他のダンジョンに横展開する時は、このマップにシナリオを追加すればよい。 */
  const FLOOR_LABELS = {
    mansion: {
      hall:'1F 玄関ホール', crypt:'2F 地下納骨堂', study:'2F 二階書斎', court:'2F 荒れた中庭',
      greathall:'3F 大広間', grand:'4F 本館大階段', servant:'4F 使用人通路', boss:'5F 主の間',
    },
  };
  function updateFloorLabel(){
    const el = document.getElementById('hud-floor');
    if(!el) return;
    const map = FLOOR_LABELS[state.scenarioKey];
    const label = map && state.routeNode ? map[state.routeNode] : null;
    el.style.display = label ? 'block' : 'none';
    if(label) el.textContent = label;
  }

  /* 承認済み glyph があれば inline SVG、無ければ従来どおりの文字(UI-002-E WI-EPI-2)。
     今回の Production Integration の fallback 専用で、アイコン全体の仕組みではない。
     el の属性・クラス(ボタンの状態)には触れず、中身だけを差し替える。
     updateHUD から毎回呼ばれるので、表示中の ID が同じなら作り直さない。 */
  const GLYPH_SVG_NS = 'http://www.w3.org/2000/svg';
  function setGlyphOrText(el, glyphId, fallbackText){
    if(!el) return;
    const glyph = uiGlyph(glyphId);
    if(!glyph){
      if(el.dataset.glyph) delete el.dataset.glyph;
      el.textContent = fallbackText;
      return;
    }
    if(el.dataset.glyph === glyphId) return;
    const svg = document.createElementNS(GLYPH_SVG_NS, 'svg');
    svg.setAttribute('viewBox', UI_GLYPH_VIEWBOX);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'ui-glyph');
    for(const d of glyph.paths){
      const path = document.createElementNS(GLYPH_SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'currentColor');
      svg.appendChild(path);
    }
    el.replaceChildren(svg);
    el.dataset.glyph = glyphId;
  }

  /* いまの剣士の装備から glyph の semantic ID を決める(既存の key を読むだけ)。
     剣士本人以外(影の旅人・上位職・他職業)は全部 null になる(ui-icons.js) */
  function currentSwordsmanGlyphIds(){
    const cdef = state.classDef;
    if(!cdef) return resolveSwordsmanGlyphIds(null);
    const variant = activeSkill1Variant();
    const skill2 = activeSkill2Def(rigKeyOf(cdef));
    return resolveSwordsmanGlyphIds({
      classKey: cdef.key,
      charKey: cdef.charKey,
      job: state.job,
      weaponKey: weaponDefFor(cdef.key, state.usingAltWeapon).key,
      skillChoice: variant && variant.key,
      skill2Key: skill2 && skill2.key,
    });
  }

  function updateWeaponBadge(){
    const el = document.getElementById('weapon-badge');
    if(!el || !state.classDef) return;
    const def = weaponDefFor(state.classDef.key, state.usingAltWeapon);
    setGlyphOrText(el, currentSwordsmanGlyphIds().weapon, def.icon);
    el.title = def.name;
    el.classList.toggle('secondary', state.usingAltWeapon);
  }

  /* 攻撃ボタンの glyph(「攻撃」の文字は index.html のまま残す)。
     glyph が無いときは空 = 従来どおり文字だけ */
  function updateAttackGlyph(){
    const el = document.getElementById('btn-attack-glyph');
    if(!el || !state.classDef) return;
    setGlyphOrText(el, currentSwordsmanGlyphIds().attack, '');
  }

  /* HUD の表示条件(UI-002-D WI-D1)。条件そのものは core/combat-hud-visibility.js。
     ここは結果を DOM に写すだけで、位置・大きさ・見た目は変えない。

     updateHUD() は animate() の通常プレイ分岐からしか呼ばれず、導入会話など
     会話中は動かない ―― そのため HUD を出した時点と主人公の交代時に
     syncHudDisplay() で一度合わせる(武器バッジの初期文字「M」や、未習得の
     Skill 2・本編の Skill 3 が会話中に見えていた件。D0 §15.2.6) */
  const pcHintState = { seen: [], shownAtSec: null };   // セッション内だけ。セーブしない(HD-D23)
  let hudStaminaPrev = null, hudStaminaLastUseSec = null;
  function hudNowSec(){ return performance.now() / 1000; }

  /* 旧成長系(XP バー・操作ヒントの Skill 3 表記)。本編は出さない(UI-002-A) */
  function applyLegacyHudVisibility(){
    const legacy = legacyHudVisible(state);
    const xpTrack = document.getElementById('xp-fill');
    if(xpTrack && xpTrack.parentElement) xpTrack.parentElement.style.display = legacy ? '' : 'none';   // WI-A1
    const hintSkill3 = document.getElementById('hud-hint-skill3');
    if(hintSkill3) hintSkill3.style.display = legacy ? '' : 'none';   // WI-A2
  }

  /* スタミナ(HD-D25)と PC 操作ヒント(HD-D23 / D24)。
     allowNewHint が false のとき(会話が始まる前の同期)は新しいヒントを出さない ――
     会話中は updateHUD() が止まって 5 秒で消せないため、ヒントは通常プレイに戻ってから出す */
  function updateHudVisibility(allowNewHint){
    const now = hudNowSec();
    // スタミナは値を読むだけ(減ったら「使った」とみなす)。ロジックには触れない
    if(hudStaminaPrev !== null && state.stamina < hudStaminaPrev) hudStaminaLastUseSec = now;
    hudStaminaPrev = state.stamina;
    const staTrack = document.getElementById('sta-fill');
    const staRow = staTrack && staTrack.parentElement;
    if(staRow){
      const show = staminaVisible({
        stamina: state.stamina, maxStamina: state.maxStamina,
        sinceLastUseSec: hudStaminaLastUseSec === null ? null : now - hudStaminaLastUseSec,
      });
      // 並びを動かさないよう visibility で隠す(配置の変更は D2 / D4)
      const v = show ? '' : 'hidden';
      staRow.style.visibility = v;
      if(staRow.previousElementSibling) staRow.previousElementSibling.style.visibility = v;   // 「スタミナ」の見出し
    }
    const hint = document.getElementById('hud-hint');
    if(hint){
      const r = stepPcHint({
        isTouchDevice, nowSec: now,
        unlocked: allowNewHint ? unlockedPcHintOps(state) : [],
        seen: pcHintState.seen, shownAtSec: pcHintState.shownAtSec,
      });
      pcHintState.seen = r.seen; pcHintState.shownAtSec = r.shownAtSec;
      hint.style.display = r.visible ? '' : 'none';
    }
  }

  /* HUD を今の state に合わせて一度だけ同期する。武器バッジ・攻撃 / Skill の
     glyph は E の既存経路(updateWeaponBadge / updateAttackGlyph /
     updateSkillButtonIcon)のまま使い、ここから icon の DOM を直接書かない */
  function syncHudDisplay(){
    if(!state.classDef) return;
    updateWeaponBadge();
    updateAttackGlyph();
    updateSkillButtonIcon();
    updateCooldownRings();
    applyLegacyHudVisibility();
    updateHudVisibility(false);
  }

  function updateHUD(){
    document.getElementById('hp-fill').style.width = `${Math.max(0,state.hp/state.maxHp*100)}%`;
    document.getElementById('mp-fill').style.width = `${Math.max(0,state.mp/state.maxMp*100)}%`;
    document.getElementById('sta-fill').style.width = `${Math.max(0,state.stamina/state.maxStamina*100)}%`;
    updateWeaponBadge();
    updateAttackGlyph();
    updateFloorLabel();
    document.getElementById('xp-fill').style.width = `${Math.max(0,Math.min(100,state.xp/state.xpToNext*100))}%`;
    updateUltHUD();
    updateCooldownRings();
    syncActionZoneLayout();   // PC の能力表示は戦闘態勢中だけ(UI-002-D WI-D3)
    updateHudVisibility(true);
    if(state.paused) refreshMenuStats();
  }

  /* =========================================================
     MINIMAP
     Camera-aligned (the player always faces "up"), so what's drawn
     matches what's on screen. The compass letters rotate around the rim
     instead, which is what actually tells you which way you're facing.
  ========================================================= */
  // A single world can still contain several physically separate areas that
  // are only linked by stairs/teleports (the mansion world holds the forest
  // and every floor of the manor; the tavern world holds its own upstairs).
  // Without this, the minimap would happily draw a neighbouring floor's rooms.
  const MINIMAP_SUBZONES = [
    // 囚われの洋館。森 → 一階 → 二階 → 一階奥 → 地下 → 主の間 の6区画と、
    // 酒場の二階、周回★4の屋根裏。どれも互いに重ならず、他ダンジョンの
    // 区画とも重ならないことを確認してある(重なると他所のミニマップが壊れる)
    {minX:46,   maxX:66,   minZ:4,    maxZ:26  },  // 酒場2階(宿場)
    {minX:-120, maxX:44,   minZ:-38,  maxZ:31  },  // 森 / 前庭 / 酒場1階(森の奥 x -68 まで)
    {minX:-34,  maxX:34,   minZ:-102, maxZ:-39 },  // 洋館 一階前半
    {minX:46,   maxX:110,  minZ:-100, maxZ:-20 },  // 洋館 二階
    {minX:52,   maxX:102,  minZ:36,   maxZ:102 },  // 洋館 一階奥(使用人区画)
    {minX:112,  maxX:161,  minZ:-18,  maxZ:35  },  // 洋館 異常空間(D-01)
    {minX:104,  maxX:169,  minZ:36,   maxZ:122 },  // 洋館 地下(西の酒蔵 x108〜・東の小礼拝室 〜x168 を含む)
    {minX:128,  maxX:152,  minZ:122,  maxZ:146 },  // 洋館 地下のさらに奥(周回★3+)
    {minX:54,   maxX:106,  minZ:128,  maxZ:184 },  // 洋館 主の間
    {minX:146,  maxX:174,  minZ:-56,  maxZ:-24 },  // 洋館 屋根裏(周回★4+)
    {minX:15,   maxX:50,   minZ:88,   maxZ:142 },  // ghost ship cargo hold
    {minX:-62,  maxX:-18,  minZ:88,   maxZ:142 },  // ghost ship boss hold
    {minX:-22,  maxX:21,   minZ:32,   maxZ:130 },  // ghost ship hull + deck
    {minX:-120, maxX:-80,  minZ:28,   maxZ:70  },  // waterway pier + restroom
    {minX:-150, maxX:-85,  minZ:-62,  maxZ:28  },  // waterway underground (upper)
    {minX:-160, maxX:-80,  minZ:-135, maxZ:-62 },  // waterway deeper level
    // ancient temple - generated from the room table, one zone per room so
    // neighbouring rooms can't bleed in. Rooms come first so standing in a
    // room always resolves to that room; corridors get a wider pad so their
    // minimap isn't an empty box.
    ...TEMPLE_ROOMS.filter(r=>!r.cor).map(r=>({minX:r.x0-2, maxX:r.x1+2, minZ:r.z0-2, maxZ:r.z1+2})),
    ...TEMPLE_ROOMS.filter(r=> r.cor).map(r=>({minX:r.x0-7, maxX:r.x1+7, minZ:r.z0-7, maxZ:r.z1+7})),
    // the glass conservatory, same treatment
    ...CONS_ROOMS.filter(r=>!r.cor).map(r=>({minX:r.x0-2, maxX:r.x1+2, minZ:r.z0-2, maxZ:r.z1+2})),
    ...CONS_ROOMS.filter(r=> r.cor).map(r=>({minX:r.x0-7, maxX:r.x1+7, minZ:r.z0-7, maxZ:r.z1+7})),
    // the clocktower, storey by storey
    // 積み重ねた層は高さの帯も持つ(minimapSubZone が同じ平面の別の層の部屋を選ばない。CLOCKTOWER-002)
    ...TOWER_ROOMS.filter(r=>!r.cor).map(r=>({minX:r.x0-2, maxX:r.x1+2, minZ:r.z0-2, maxZ:r.z1+2, y0:r.y, y1:r.y + (r.h || 7.5)})),
    ...TOWER_ROOMS.filter(r=> r.cor).map(r=>({minX:r.x0-7, maxX:r.x1+7, minZ:r.z0-7, maxZ:r.z1+7, y0:r.y, y1:r.y + (r.h || 7.5)})),
  ];
  function minimapSubZone(x,z){
    for(const b of MINIMAP_SUBZONES){
      if(b.y0 !== undefined && (state.pos.y < b.y0 - 0.5 || state.pos.y >= b.y1)) continue;
      if(x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ) return b;
    }
    return null;
  }
  function inSubZone(b,x,z){
    if(!b) return true; // unknown area - don't hide anything
    return x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ;
  }

  /* Names for wherever the player is standing. The scenario gives the
     headline; the room table beneath it gives the specific chamber, and for
     the clocktower the storey, since "which floor am I on" is the one thing
     a stacked dungeon constantly makes you wonder. */
  const AREA_NAMES = {
    tavern:'港町の酒場', mansion:'囚われの洋館', ghostship:'幽霊船',
    waterway:'埠頭の地下水路', temple:'古代神殿',
    clocktower:'狂いの時計塔', conservatory:'硝子の温室',
    duskvillage:'宵待ちの村',
    road2:'道 — その先へ',
  };
  // 「山を登る」拡張の各部屋(周回★でしか現れず、テーブル駆動の部屋一覧
  // には乗っていない)にも、迷わないよう固有の場所名を出す。星条件を
  // 満たすまでは誰もこの座標に立てないので、ここでは無条件でよい
  const EXTRA_ROOM_NAMES = [
    {x0:129, x1:151, z0:123,  z1:145,  name:'地下のさらに奥'},    // 洋館 (周回★3+)
    {x0:148, x1:172, z0:-52,  z1:-28,  name:'屋根裏の間'},        // 洋館 (周回★4+)
    {x0:-120, x1:45, z0:-38,  z1:4,    name:'古い森道'},          // 洋館シナリオの森(西の森の奥 x -68 まで。ENVIRONMENT-FIX-001)
    {x0:46,  x1:66,  z0:4,    z1:26,   name:'酒場の二階'},
    {x0:-44, x1:-20, z0:132,  z1:158,  name:'船倉・最深部'},      // 幽霊船 (周回★4+)
    {x0:152, x1:161, z0:-131, z1:-105, name:'神殿・最深部'},      // 神殿 (周回★4+)
    {x0:-99, x1:-85, z0:-149, z1:-131, name:'水路・最深部'},      // 水路 (周回★4+)
    {x0:-361, x1:-331, z0:107, z1:133, name:'隠し歯車庫'},        // 時計塔 (周回★3+)
  ];
  function roomNameAt(x, z){
    // 第一章の幽霊船(GHOSTSHIP-REBUILD-002)。「……?」の部屋の名前で、別の部屋だと分かる
    if(currentWorldKey === 'ghostship' && gsActive){ return gsRoomLabel(gsRoomAt(x, z, gsFlags.phase)); }
    if(currentWorldKey === 'road2') return road2AreaNameAt(x, z);   // 新しい道: エリアの名前
    const tables = [
      {rooms: typeof MANSION_ROOMS !== 'undefined' ? MANSION_ROOMS : null},
      {rooms: typeof TOWER_ROOMS !== 'undefined' ? TOWER_ROOMS : null, floors:true},
      {rooms: typeof CONS_ROOMS !== 'undefined' ? CONS_ROOMS : null},
      {rooms: typeof TEMPLE_ROOMS !== 'undefined' ? TEMPLE_ROOMS : null},
      {rooms: typeof DUSK_ROOMS !== 'undefined' ? DUSK_ROOMS : null},
    ];
    for(const t of tables){
      if(!t.rooms) continue;
      for(const r of t.rooms){
        // 積み重ねた階の部屋(時計塔、CLOCKTOWER-002)は、その階の高さにいる時だけ
        if(r.y !== undefined && (state.pos.y < r.y - 0.5 || state.pos.y >= r.y + (r.h || 7.5))) continue;
        if(x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1){
          if(r.cor) return null;              // corridors keep the last room's name
          if(t.floors && typeof TOWER_FLOORS !== 'undefined'){
            const f = TOWER_FLOORS.find(fl=> fl.fl === r.fl);
            if(f) return f.name.split(' ')[0] + ' ' + r.name;
          }
          return r.name;
        }
      }
    }
    for(const r of EXTRA_ROOM_NAMES){
      if(x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1) return r.name;
    }
    return null;
  }
  let lastRoomName = '';
  let lastRoomWorld = null;
  function updateMinimapLabel(){
    const areaEl = document.getElementById('minimap-area');
    const roomEl = document.getElementById('minimap-room');
    if(!areaEl || !roomEl) return;
    areaEl.textContent = AREA_NAMES[currentWorldKey] || '';
    /* 場所名はワールドをまたいで持ち越さない。小道では「さっきいた部屋」を
       出し続ける仕様(下の行)だが、それは同じワールドの中での話 ――
       ダンジョンから酒場へ戻った時まで残ると、酒場に「水鏡の跡」と
       出たままになる */
    if(lastRoomWorld !== currentWorldKey){ lastRoomWorld = currentWorldKey; lastRoomName = ''; }
    const rn = roomNameAt(state.pos.x, state.pos.z);
    if(rn) lastRoomName = rn;      // a corridor shows the room you came from
    roomEl.textContent = lastRoomName;
    updateNamedBearing();
  }

  /* ネームドモンスターの「方向だけ」の反応(core/enemy-visibility.js の
     bearingLabel)。正確な位置をマップに出してしまうと、探索が
     「点へ歩くだけ」になって寄り道の理由が消える。8方位だけを返す
     関数なので距離も漏れない。

     姿が見えている間は何も出さない ―― 見えているものを指し示すのは
     ただのノイズで、反応が意味を持つのは「まだ見つけていない」時だけ。 */
  const NAMED_SENSE_RANGE = 90;
  function updateNamedBearing(){
    const el = document.getElementById('minimap-named');
    if(!el) return;
    let best = null, bestD = NAMED_SENSE_RANGE;
    for(let i=0;i<enemies.length;i++){
      const en = enemies[i];
      if(!en || !en.midbossName || en.dead || en.dormant || !en.group) continue;
      if(en.visLevel === 'visible') continue;   // 見えているなら反応は要らない
      // 各シナリオは80単位以上離して並んでいるだけで、座標としては
      // 地続きになっている。ワールドキーで絞らないと、隣のダンジョンの
      // ネームドを拾って幻の反応が出る
      if(worldKeyForPos(en.group.position) !== currentWorldKey) continue;
      const d = state.pos.distanceTo(en.group.position);
      if(d < bestD){ best = en; bestD = d; }
    }
    if(!best){ el.classList.remove('show'); el.textContent = ''; return; }
    const dir = bearingLabel(state.pos.x, state.pos.z, best.group.position.x, best.group.position.z);
    if(!dir){ el.classList.remove('show'); el.textContent = ''; return; }
    el.textContent = `◆ ネームド反応 → ${dir}`;
    el.classList.add('show');
  }

  const MINIMAP_RANGE = 30;   // world units from player to the rim (smaller = more zoomed in)
  let minimapFrame = 0;

  function drawMinimap(){
    const wrap = document.getElementById('minimap-wrap');
    const canvas = document.getElementById('minimap');
    const label = document.getElementById('minimap-label');
    if(!wrap || !canvas) return;
    // 現行の条件のまま(HD-D21。「必要な状態」は未決定なので needed は渡さない)
    const visible = minimapPanelVisible(state);
    wrap.classList.toggle('show', visible);
    if(label) label.classList.toggle('show', visible);
    if(!visible) return;
    updateMinimapLabel();
    if((minimapFrame++ % 2) !== 0) return; // redraw every other frame - plenty smooth, half the cost

    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const cx = W/2, cy = H/2;
    const R = W/2 - 16;                 // inner radius (leaves room for the compass ring)
    const scale = R / MINIMAP_RANGE;    // world units -> px

    const yaw = state.camYaw;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const px = state.pos.x, pz = state.pos.z;
    const zone = minimapSubZone(px, pz);
    function proj(wx, wz){
      const dx = wx - px, dz = wz - pz;
      return { x: cx + (dx*cosY - dz*sinY)*scale,
               y: cy + (dx*sinY + dz*cosY)*scale };
    }

    ctx.clearRect(0,0,W,H);

    ctx.save();
    ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.clip();
    ctx.fillStyle = 'rgba(14,12,20,0.55)';
    ctx.fillRect(0,0,W,H);

    // walls - their negative space reads as the walkable floor plan
    ctx.fillStyle = 'rgba(150,160,185,0.5)';
    walls.forEach(w=>{
      if(w.y0 !== undefined && !wallApplies(w, state.pos.y)) return;   // 別の階の壁は描かない(積み重ねた階)
      const midX = (w.minX+w.maxX)/2, midZ = (w.minZ+w.maxZ)/2;
      if(!inSubZone(zone, midX, midZ)) return;
      if(Math.abs(midX-px) > MINIMAP_RANGE+40 || Math.abs(midZ-pz) > MINIMAP_RANGE+40) return;
      const c = [proj(w.minX,w.minZ), proj(w.maxX,w.minZ), proj(w.maxX,w.maxZ), proj(w.minX,w.maxZ)];
      ctx.beginPath();
      ctx.moveTo(c[0].x,c[0].y);
      for(let i=1;i<4;i++) ctx.lineTo(c[i].x,c[i].y);
      ctx.closePath(); ctx.fill();
    });

    // returns the projected point when actually drawn (so callers can layer
    // extra decoration - a boss pulse ring, say), null when skipped
    function blip(wx, wz, color, size, shape){
      if(!inSubZone(zone, wx, wz)) return null;
      const p = proj(wx,wz);
      if(Math.hypot(p.x-cx,p.y-cy) > R-2) return null;
      ctx.fillStyle = color;
      if(shape==='square'){ ctx.fillRect(p.x-size,p.y-size,size*2,size*2); }
      else if(shape==='diamond'){
        ctx.beginPath();
        ctx.moveTo(p.x,p.y-size); ctx.lineTo(p.x+size,p.y);
        ctx.lineTo(p.x,p.y+size); ctx.lineTo(p.x-size,p.y);
        ctx.closePath(); ctx.fill();
      } else if(shape==='chest'){
        // a diamond outline with a bright core - a plain gold square read too
        // close to the door's yellow square at this size, so a chest now
        // differs by silhouette, not just by color
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x,p.y-size); ctx.lineTo(p.x+size,p.y);
        ctx.lineTo(p.x,p.y+size); ctx.lineTo(p.x-size,p.y);
        ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x,p.y,size*0.4,0,Math.PI*2); ctx.fill();
        ctx.restore();
      } else { ctx.beginPath(); ctx.arc(p.x,p.y,size,0,Math.PI*2); ctx.fill(); }
      return p;
    }

    doors.forEach(d=> blip(d.pos.x, d.pos.z, d.opened?'rgba(150,220,150,0.9)':'#e0b050', 4, 'square'));
    stairs.forEach(s=> blip(s.pos.x, s.pos.z, '#7ec8ff', 5, 'diamond'));
    loreObjects.forEach(l=> blip(l.pos.x, l.pos.z, l.read?'rgba(220,220,220,0.4)':'#f0ead8', 3));
    chests.forEach(c=> blip(c.pos.x, c.pos.z, c.opened?'rgba(180,150,80,0.35)':'#ffd24a', 5, 'chest'));
    anomalyRifts.forEach(r=> blip(r.pos.x, r.pos.z, '#a855f7', 5));
    /* まだ起きていないイベントの地点に「!」(WORK 12.1)。判定は既存の
       近接/部屋イベント(registerProximityEvent)そのもので、起きたら消える。
       条件付きのもの(道の丘など)は、条件が満ちてから出す */
    proximityEvents.forEach(ev=>{
      if(ev.fired || !ev.marker) return;
      if(ev.condition && !ev.condition()) return;
      if(!inSubZone(zone, ev.pos.x, ev.pos.z)) return;
      const p = proj(ev.pos.x, ev.pos.z);
      if(Math.hypot(p.x-cx, p.y-cy) > R-4) return;   // 「!」の大きさぶんだけ縁から内側
      ctx.save();
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,14,8,0.9)';
      ctx.strokeText('!', p.x, p.y);
      ctx.fillStyle = '#ffcf4a';
      ctx.fillText('!', p.x, p.y);
      ctx.restore();
    });
    enemies.forEach(en=>{
      if(en.dead || en.dormant) return;
      /* 視界制限(core/enemy-visibility.js): 今まではミニマップが生きている
         敵を全て正確な位置で描いていて、「壁の向こうに何かいるかもしれない」
         という探索の緊張感を丸ごと打ち消していた。見えている敵だけを出す
         ―― 追跡してくる敵の「気配」は3D側の輪郭が担当する。
         visLevel を持たない個体(遠方でAI更新が止まっている等)は
         従来どおり描く */
      if(en.visLevel && !minimapVisible(en.visLevel)) return;
      const isBoss = !!en.isBoss;
      const p = blip(en.group.position.x, en.group.position.z, isBoss?'#ff5a4a':'#e0574a', isBoss?7:4);
      // a slow pulsing ring so the boss dot can't be mistaken for a strong
      // regular enemy at a glance - it's the one dot on this map you plan
      // your whole approach around
      if(isBoss && p){
        const t = performance.now()*0.003;
        ctx.strokeStyle = 'rgba(255,90,74,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 9 + Math.sin(t)*2.5, 0, Math.PI*2); ctx.stroke();
      }
    });
    if(companion) blip(companion.pos.x, companion.pos.z, '#8ae0c0', 4);
    if(guestCompanion) blip(guestCompanion.pos.x, guestCompanion.pos.z, '#ffd27a', 4);

    // off-map arrow: the stairs are the one thing you always want to be able
    // to find, but once they're outside MINIMAP_RANGE the dot above just
    // silently stops drawing - which reads as "gone", not "far". Point an
    // arrow at the ring's edge toward the nearest unopened one instead, so
    // the map still tells you which way to walk even from across the level.
    let nearestStairs = null, nearestStairsD = Infinity;
    stairs.forEach(s=>{
      if(!inSubZone(zone, s.pos.x, s.pos.z)) return;
      const d = Math.hypot(s.pos.x-px, s.pos.z-pz);
      if(d < nearestStairsD){ nearestStairsD = d; nearestStairs = s; }
    });
    if(nearestStairs){
      const p = proj(nearestStairs.pos.x, nearestStairs.pos.z);
      const d = Math.hypot(p.x-cx, p.y-cy);
      if(d > R-2){
        const ang = Math.atan2(p.y-cy, p.x-cx);
        const ex = cx + Math.cos(ang)*(R-10), ey = cy + Math.sin(ang)*(R-10);
        ctx.save();
        ctx.translate(ex,ey); ctx.rotate(ang);
        ctx.fillStyle = '#7ec8ff';
        ctx.beginPath();
        ctx.moveTo(7,0); ctx.lineTo(-4,-5); ctx.lineTo(-4,5);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    // player arrow - stays centred, but now rotates to show which way the
    // body is actually facing relative to the (camera-aligned) map
    ctx.save();
    ctx.translate(cx,cy);
    const facingRel = state.facing - yaw;
    ctx.rotate(Math.atan2(Math.sin(facingRel), -Math.cos(facingRel)));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0,-9); ctx.lineTo(6.5,7); ctx.lineTo(0,3.5); ctx.lineTo(-6.5,7);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // compass ring
    ctx.strokeStyle = 'rgba(200,190,220,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx,cy,R+5,0,Math.PI*2); ctx.stroke();
    // diagonal tick marks (NE / SE / SW / NW) pointing outward
    ctx.strokeStyle = 'rgba(200,190,220,0.55)';
    ctx.lineWidth = 2;
    const inv = 1/Math.SQRT2;
    [[inv,-inv],[inv,inv],[-inv,inv],[-inv,-inv]].forEach(([wx,wz])=>{
      const mx = (wx*cosY - wz*sinY), my = (wx*sinY + wz*cosY);
      ctx.beginPath();
      ctx.moveTo(cx + mx*(R+2), cy + my*(R+2));
      ctx.lineTo(cx + mx*(R+10), cy + my*(R+10));
      ctx.stroke();
    });
    const dirs = [['N',0,-1],['E',1,0],['S',0,1],['W',-1,0]];
    ctx.font = 'bold 16px "Cinzel", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    dirs.forEach(([label,wx,wz],i)=>{
      const mx = (wx*cosY - wz*sinY), my = (wx*sinY + wz*cosY);
      ctx.fillStyle = (i===0) ? '#ff8a6a' : 'rgba(224,216,240,0.9)';
      ctx.fillText(label, cx + mx*(R+9), cy + my*(R+9));
    });
  }

  function updateCooldownRings(){
    const skillEl = document.getElementById('btn-charge');
    if(skillEl) skillEl.style.setProperty('--cd-pct', state.skillCD>0 ? Math.max(0,1-state.skillCD/1.6) : 1);
    // 実際に振る技のクールダウンでリングを回す(剣士は崩し斬り、D-04)
    const skill2 = activeSkill2Def(rigKeyOf(state.classDef));
    const skill2El = document.getElementById('btn-skill2');
    /* Chapter 1 は Skill 1 だけで出発する(全体基本仕様 §18)。ボタンを
       薄く出して「まだ無い枠」を見せるのではなく、閃くまで存在しない ――
       ダンジョン中盤でいきなり現れること自体が習得の合図になる */
    if(skill2El) skill2El.classList.toggle('locked', !skill2ButtonVisible(state));
    if(skill2El && skill2) skill2El.style.setProperty('--cd-pct', state.skill2CD>0 ? Math.max(0,1-state.skill2CD/skill2.cd) : 1);
    const ultEl = document.getElementById('btn-ult');
    // 必殺技は待ち時間ではなくゲージ充填率(戦闘performanceで貯まる)。
    // リング表示の仕組みはそのまま流用し、値の意味だけ変えてある
    if(ultEl) ultEl.style.setProperty('--cd-pct', Math.max(0, Math.min(1, state.ultGauge / ULT_GAUGE_MAX)));
    const skill3El = document.getElementById('btn-skill3');
    // WI-A2: Chapter 1 では Skill 3 ボタンを出さない(Skill 2 の未習得と同じ .locked)
    if(skill3El) skill3El.classList.toggle('locked', !skill3ButtonVisible(state));
    if(skill3El){
      const activeDef = state.equippedBossActiveSkill && BOSS_ACTIVE_SKILLS[state.equippedBossActiveSkill];
      skill3El.classList.toggle('unequipped', !activeDef);   // 何も装着していない間は薄く表示するだけ
      const icon = document.getElementById('btn-skill3-icon');
      if(icon) icon.textContent = activeDef ? activeDef.icon : '👑';
      if(activeDef) skill3El.style.setProperty('--cd-pct', state.bossSkill3CD>0 ? Math.max(0,1-state.bossSkill3CD/activeDef.cd) : 1);
    }
  }

  // 通常攻撃コンボの段数と、次の一撃までに残っている接続猶予(comboWindowT)
  // を画面下中央に出す。ピップは段数が変わった時だけ作り直し、毎フレームは
  // 猶予バーの幅だけ更新する(DOM再構築を攻撃のたびに繰り返さないため)
  let comboIndicatorShownFor = 0; // 直近に組み立てたコンボの長さ(0=未構築)
  /* 処刑プロンプト(Phase 4)。

     体幹を崩した敵に短い窓(core/break-window.js)が開いている間だけ
     出す。常時表示しない・数字を足さない・既存の情報階層(ターゲットHP /
     強敵 / ボス)に割り込まない、という既存HUDの方針(資料22章)に
     合わせて、文字は1語だけにしてある。

     押すのは既存の「調べる」と同じ R キー / 同じ位置のボタンで、
     新しい入力体系は増やしていない(interact() が処刑を先に見る)。
     PC専用キーだけにしないため、この要素自体がタップできる。 */
  function updateExecutePrompt(){
    const el = document.getElementById('execute-prompt');
    if(!el) return;
    const show = !!currentExecutionTarget();
    if(show !== executePromptShown){
      el.classList.toggle('show', show);
      executePromptShown = show;
      setAttackButtonExecute(show);
    }
  }
  let executePromptShown = false;

  /* 処刑できる間は、攻撃ボタンを「処刑」に切り替える(CH1 中央メッセージ削減)。
     ダウンや処刑可能の中央トーストを出さない代わりに、押すボタンそのもので伝える。
     押した時の処理は attackInputDown() が tryExecution() を先に見る */
  function setAttackButtonExecute(on){
    const btn = document.getElementById('btn-attack');
    if(!btn) return;
    btn.classList.toggle('is-execute', on);
    const label = Array.from(btn.childNodes).find(n=> n.nodeType === 3 && n.textContent.trim());
    if(label) label.textContent = on ? '処刑' : '攻撃';
  }

  /* 処刑・インタラクトの表示位置(UI-002-D WI-D6。HD-D16)。以前は画面下中央の 1 列に
     コンボと並んでいた。いまは対象(処刑できる敵・インタラクトの対象)を画面へ投影した点の
     上に出し、置き場所は画面中央 60%×60% の中に限る(core/combat-prompt-layout.js)。
     投影はダメージ数値(spawnDamagePopup)と同じ Vector3.project(camera)。
     判定(どれを対象にするか)と .show には触れず、出ている間の left / top だけを書く。
     処刑が出ている間はインタラクトが処刑を避ける(interact() も処刑を先に見る) */
  const _promptVec = new THREE.Vector3();
  const EXECUTE_PROMPT_LIFT = 2.6;    // 敵の足元から頭上まで(ダメージ数値の 2.1 より上)
  const INTERACT_PROMPT_LIFT = 1.6;
  /* 押している間は動かさない(UI-002-D WI-D7。統合監査 F-3)。処刑・インタラクトは click で
     実行され、click は押した要素と離した要素が同じ時だけ出る。押している間にカメラが動いて
     プロンプトが指の下から外れると押し損ねるため、押した指が離れるまで位置を書き換えない */
  const heldPrompts = new Map();   // 要素 → 押している pointerId
  ['execute-prompt', 'interact-btn'].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.addEventListener('pointerdown', e=>{ heldPrompts.set(el, e.pointerId); });
  });
  ['pointerup', 'pointercancel'].forEach(evt=>{
    window.addEventListener(evt, e=>{
      heldPrompts.forEach((id, el)=>{ if(id === e.pointerId) heldPrompts.delete(el); });
    });
  });
  /* プロンプトが避ける入力領域(UI-002-D WI-D7。統合監査 F-1)。844×390 のスティック領域は
     中央の領域の左下に入っていて、その上に出たプロンプトはスティックを押す指を受け取ってしまう
     (分岐の階段は確認なしで進む)。見えていて押せるスティック・Action ボタンを避ける */
  function promptInputAvoidRects(){
    const out = [];
    const tc = document.getElementById('touch-controls');
    if(!tc) return out;
    tc.querySelectorAll('#joy-zone, .action-btn').forEach(el=>{
      const cs = getComputedStyle(el);
      if(cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
      const r = el.getBoundingClientRect();   // 祖先が display:none なら大きさ 0
      if(r.width > 0 && r.height > 0) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    });
    return out;
  }
  function placePromptOverWorld(el, worldPos, lift, avoid){
    if(heldPrompts.has(el)){
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
    _promptVec.set(worldPos.x, (worldPos.y || 0) + lift, worldPos.z).project(camera);
    const { w: vw, h: vh } = gameView();
    // offsetWidth は整数に切り捨てる(実際の幅は 176.297 など)。右側の矩形を避け損ねないよう、実際の幅を切り上げる(TF-03)
    const br = el.getBoundingClientRect();
    const size = { w: Math.max(el.offsetWidth, Math.ceil(br.width)), h: Math.max(el.offsetHeight, Math.ceil(br.height)) };
    const p = placeAnchoredPrompt({ anchor: ndcToScreen(_promptVec, vw, vh), size, viewport: { w: vw, h: vh }, avoid });
    el.style.left = p.left + 'px';
    el.style.top = p.top + 'px';
    return { left: p.left, top: p.top, right: p.left + size.w, bottom: p.top + size.h };
  }
  function updateCombatPromptPositions(){
    // コンボは右下の固定位置で、844×390 では中央の領域の右下に少し入る。出ている間は処刑・
    // インタラクトがコンボを避ける(Review Round 1)
    const combo = document.getElementById('combo-indicator');
    const it = document.getElementById('interact-btn');
    const itShown = !!(it && it.classList.contains('show'));
    if(!executePromptShown && !itShown) return;
    const avoid = promptInputAvoidRects();   // 位置を書く前にまとめて読む
    if(combo && combo.classList.contains('show')){
      const r = combo.getBoundingClientRect();
      avoid.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    /* タッチ操作中(DEC-070): インタラクトは対象の上ではなく、攻撃ボタンのそばの決まった位置に出す
       (位置は main.css の #interact-btn.docked)。処刑はこれを避ける */
    const docked = document.getElementById('touch-controls').classList.contains('active');
    if(it) it.classList.toggle('docked', docked);
    if(docked && itShown){
      it.style.left = it.style.top = '';
      const r = it.getBoundingClientRect();
      avoid.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    if(executePromptShown){
      const target = currentExecutionTarget();
      const el = document.getElementById('execute-prompt');
      if(target && target.group && el) avoid.push(placePromptOverWorld(el, target.group.position, EXECUTE_PROMPT_LIFT, avoid.slice()));
    }
    if(itShown && !docked){
      placePromptOverWorld(it, interactTargetWorldPos() || state.pos, INTERACT_PROMPT_LIFT, avoid);
    }
  }

  /* 844×390 のボスバー・制限時間の左端(UI-002-D WI-D7。統合監査 F-2)。Character パネルは
     洋館の階層表示(4 列目、WI-D4)で横に広がる(「5F 主の間」で右端 x 364 → 409。名前は最長の
     組でもバーの列 3 つ分に収まる)ので、固定の幅ではなくパネルの実際の右端を CSS 変数に渡す。
     書くのはパネルの大きさ・画面の大きさが変わった時だけ */
  {
    const panel = document.querySelector('.hud-topleft');
    const writePanelRight = ()=>{
      const r = panel.getBoundingClientRect();
      if(r.width > 0) document.documentElement.style.setProperty('--hud-tl-right', r.right + 'px');
    };
    if(panel){
      if(typeof ResizeObserver === 'function') new ResizeObserver(writePanelRight).observe(panel);
      window.addEventListener('resize', writePanelRight);
    }
  }

  function updateComboIndicator(){
    const wrap = document.getElementById('combo-indicator');
    if(!wrap) return;
    const stage = state.comboStage || 0, brk = breakLeft(state.breakT);   // brk = 今押すと崩しの一撃
    wrap.classList.toggle('break', brk > 0);
    if(brk > 0){
      document.getElementById('combo-window-fill').style.transform = `scaleX(${brk})`;
      wrap.classList.add('show');
      return;
    }
    if(stage <= 0){
      wrap.classList.remove('show');
      comboIndicatorShownFor = 0;
      return;
    }
    const len = state.comboLen || stage;
    if(comboIndicatorShownFor !== len){
      const pipsEl = document.getElementById('combo-pips');
      pipsEl.innerHTML = '';
      for(let i=1;i<=len;i++){
        const pip = document.createElement('div');
        pip.className = 'combo-pip' + (i===len ? ' finisher' : '');
        pip.dataset.stage = i;
        pipsEl.appendChild(pip);
      }
      comboIndicatorShownFor = len;
    }
    document.querySelectorAll('#combo-pips .combo-pip').forEach(pip=>{
      const i = parseInt(pip.dataset.stage);
      pip.classList.toggle('filled', i <= stage);
      pip.classList.toggle('current', i === stage);
    });
    const fill = document.getElementById('combo-window-fill');
    if(fill){
      const pct = state.comboWindowMax>0 ? Math.max(0, Math.min(1, (state.comboWindowT||0)/state.comboWindowMax)) : 0;
      fill.style.transform = `scaleX(${pct})`;
    }
    wrap.classList.add('show');
  }

  function updateUltHUD(){
    const ready = ultReady();
    const btn = document.getElementById('btn-ult');
    const btnCd = document.getElementById('ult-btn-cd');
    if(btn) btn.classList.toggle('ready', ready);
    if(btnCd){
      if(ready){ btnCd.style.display = 'none'; }
      else { btnCd.style.display = 'flex'; btnCd.textContent = Math.floor(Math.min(99, state.ultGauge / ULT_GAUGE_MAX * 100)) + '%'; }
    }
  }

  /* =========================================================
     PERFORMANCE DIAGNOSTIC (デバッグモード専用)

     iPhoneでの発熱・突然の停止を「推測せずに見る」ための計測。通常プレイ
     では一切表示せず、パネルのDOMにも触れない。

     ■ なぜ実時間で測るのか
     メインループの dt は `simDeltaSeconds(clock.getDelta(), SIM_TIME_SCALE)`
     (通常のプレイは `Math.min(0.05, フレーム間隔 × 速さ)`、core/sim-time.js)で50msに
     頭打ちされている。シミュレーションを安定させるための正しい処理だが、
     そのぶん 2秒のフリーズも dt の上では 50ms にしか見えない ―― つまり
     dt を眺めていても停止は永遠に見つからない。ここでは performance.now()
     の素の差分だけを使い、クランプの外側で本当の経過時間を測る。

     ■ 自分自身が重くならないこと
     毎フレームやるのは「数値を1つ引き算してリングバッファへ書く」だけ。
     文字列の組み立てとDOMの書き換えは0.5秒に1回に間引いてある。
  ========================================================= */
  const PERF_SAMPLES = 120;              // 直近2秒ぶんの実フレーム時間
  const perfFrames = new Float32Array(PERF_SAMPLES);
  let perfIdx = 0, perfCount = 0, perfLastNow = 0;
  let perfPanelT = 0;

  /* イベント直後の数フレームを捕まえるためのモニタ。イベントの瞬間では
     なく、その2〜3フレーム後にシェーダのコンパイルやGPUの待ちが出る
     ケースがあるので、後続フレームまで見る。 */
  const PERF_EVENT_FRAMES = 8;
  let perfEventCapture = null;           // 取得中のイベント
  let perfEventLast = null;              // 直近の完了したイベント
  const perfEventWorst = new Map();      // イベント名 -> これまでの最大frame time

  /* 計測したいイベントの発生地点から呼ぶ。捕獲中に新しいイベントが来たら
     そちらへ乗り換える ―― テスト中は「いま起こしたこと」が見たいため。 */
  function markPerfEvent(name){
    if(!state.debugMode) return;
    perfEventCapture = {name, frames:[], left:PERF_EVENT_FRAMES};
  }

  function perfTick(now){
    // 最初の1フレームは基準が無いので捨てる。タブが背面に回った直後の
    // 巨大な差分も同じ扱いで、計測を汚さないように上限で切る
    const raw = perfLastNow ? now - perfLastNow : 0;
    perfLastNow = now;
    if(raw <= 0 || raw > 10000) return;
    perfFrames[perfIdx] = raw;
    perfIdx = (perfIdx + 1) % PERF_SAMPLES;
    if(perfCount < PERF_SAMPLES) perfCount++;

    const cap = perfEventCapture;
    if(cap){
      cap.frames.push(raw);
      if(--cap.left <= 0){
        perfEventCapture = null;
        const max = cap.frames.reduce((a,b)=>Math.max(a,b), 0);
        perfEventLast = {name:cap.name, frames:cap.frames, max};
        const prev = perfEventWorst.get(cap.name) || 0;
        if(max > prev) perfEventWorst.set(cap.name, max);
        // イベントが終わった時だけ、1行。毎フレームは出さない
        if(state.debugMode) console.debug(`[perf] ${cap.name} max=${max.toFixed(1)}ms`,
          cap.frames.map(f=>+f.toFixed(1)));
      }
    }
  }

  function perfStats(){
    if(!perfCount) return {fps:0, avg:0, max:0};
    let sum = 0, max = 0;
    for(let i=0;i<perfCount;i++){ const v = perfFrames[i]; sum += v; if(v > max) max = v; }
    const avg = sum / perfCount;
    return {fps: avg > 0 ? 1000/avg : 0, avg, max};
  }

  function updatePerfPanel(dt){
    const el = document.getElementById('perf-panel');
    if(!el) return;
    if(!state.debugMode){
      if(el.classList.contains('show')){ el.classList.remove('show'); el.textContent = ''; }
      return;
    }
    el.classList.add('show');
    perfPanelT -= dt;
    if(perfPanelT > 0) return;
    perfPanelT = 0.5;                    // 文字列とDOMは0.5秒に1回だけ

    const st = perfStats();
    const info = renderer && renderer.info ? renderer.info.render : null;
    const lines = [
      'PERF',
      'FPS   ' + st.fps.toFixed(0),
      'AVG   ' + st.avg.toFixed(1) + 'ms',
      'MAX   ' + st.max.toFixed(1) + 'ms',
      '',
      'DRAW  ' + (info ? info.calls : '-'),
      'TRIS  ' + (info ? (info.triangles >= 1000
                  ? (info.triangles/1000).toFixed(1) + 'k' : String(info.triangles)) : '-'),
      '',
      'DPR   ' + (renderer ? renderer.getPixelRatio().toFixed(2) : '-'),
      'SHDW  ' + (renderer && renderer.shadowMap.enabled ? 'ON' : 'OFF'),
      'QLTY  ' + QUALITY_STEPS[qualityIdx].label,
    ];
    if(perfEventLast){
      lines.push('', 'EVENT', perfEventLast.name);
      perfEventLast.frames.forEach((f,i)=>{
        lines.push(' F' + (i+1) + '  ' + f.toFixed(1) + 'ms');
      });
      lines.push(' MAX ' + perfEventLast.max.toFixed(1) + 'ms');
    }
    if(perfEventWorst.size){
      lines.push('', 'WORST');
      perfEventWorst.forEach((v, k)=>{ lines.push(' ' + k + ' ' + v.toFixed(0) + 'ms'); });
    }
    el.textContent = lines.join('\n');
  }

  /* =========================================================
     PLAY PERF(通常プレイの性能の記録。?perf=1 の時だけ。CHAPTER-1-FINALIZATION-002 §9)

     iPhone 17 の実機で、各ステージの fps・最長フレーム・長時間の安定性を Human が記録するための表示。
     上の PERFORMANCE DIAGNOSTIC(デバッグモード専用)とは別に、通常プレイのままで出す:
     デバッグの UI・テストモードの入口は出さず、ゲームの状態・セーブ・進行には一切書かない(読むだけ)。
     ?perf=1 が無ければ最初の if で即 return し、要素も作らない。

     - 毎フレーム: 実時間のフレーム間隔をワールドごとに積む(core/play-perf.js)
     - 0.5 秒に 1 回: 画面の 1 行(fps・最長フレーム・draw・tri・メモリ・経過時間)を書き換える
     - 表示をタップ: ステージごとのまとめを開く / 閉じる(スクリーンショット用)
     - 表示を長押し(0.6 秒): まとめをクリップボードへコピー(記録用紙 §11 にそのまま貼る)
  ========================================================= */
  const playPerfOn = playPerfEnabled(location.search);
  const playPerf = playPerfOn ? createPlayPerf() : null;
  let playPerfEl = null, playPerfLastNow = 0, playPerfShownAt = 0, playPerfOpen = false, playPerfDownAt = 0;

  function playPerfSummaryText(){
    return playPerfSummary(playPerf, '性能(?perf=1) ' + location.pathname + ' / ' + navigator.userAgent);
  }
  function playPerfCopy(){
    const text = playPerfSummaryText();
    const done = ok=> spawnToast(ok ? '📋 性能のまとめをコピーした' : '📋 コピーできなかった。表示をタップしてまとめを撮影する', null, 'system');
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(()=> done(true), ()=> done(false));
        return;
      }
    }catch(_){ /* 下の手段へ */ }
    done(false);
  }
  function playPerfMakeEl(){
    playPerfEl = document.createElement('div');
    playPerfEl.id = 'play-perf';
    playPerfEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(playPerfEl);
    /* タッチは表示の上だけで受ける(ゲームの入力へは流さない)。長押しで離した時にコピー
       (Safari のクリップボードは、利用者の操作の中でしか書けない) */
    const stop = e=>{ e.stopPropagation(); if(e.cancelable) e.preventDefault(); };
    playPerfEl.addEventListener('pointerdown', e=>{ stop(e); playPerfDownAt = performance.now(); });
    playPerfEl.addEventListener('pointerup', e=>{
      stop(e);
      if(!playPerfDownAt) return;
      const held = performance.now() - playPerfDownAt;
      playPerfDownAt = 0;
      if(held >= 600) playPerfCopy();
      else { playPerfOpen = !playPerfOpen; playPerfShownAt = 0; }
    });
    playPerfEl.addEventListener('pointercancel', e=>{
      stop(e);
      /* iOS が長押しを取り消し(pointercancel)にした時は、コピーできなかったことを伝えて、
         代わりにまとめを開く(スクリーンショットで残せるように) */
      const held = playPerfDownAt ? performance.now() - playPerfDownAt : 0;
      playPerfDownAt = 0;
      if(held >= 600){ playPerfOpen = true; playPerfShownAt = 0; spawnToast('📋 コピーできなかった。開いたまとめを撮影する', null, 'system'); }
    });
    playPerfEl.addEventListener('touchstart', stop, {passive:false});
    playPerfEl.addEventListener('touchend', stop, {passive:false});
  }
  function playPerfTick(now){
    if(!playPerfOn) return;
    const raw = playPerfLastNow ? now - playPerfLastNow : 0;
    playPerfLastNow = now;
    playPerfFrame(playPerf, raw, state.started ? currentWorldKey : 'title');
    if(now - playPerfShownAt < 500) return;   // 文字列と DOM は 0.5 秒に 1 回だけ
    playPerfShownAt = now;
    if(!playPerfEl) playPerfMakeEl();
    const mem = performance.memory && performance.memory.usedJSHeapSize ? performance.memory.usedJSHeapSize / 1048576 : null;
    const line = playPerfLine(perfStats(), renderer && renderer.info ? renderer.info.render : null, mem, playPerf.totalMs);
    playPerfEl.classList.toggle('open', playPerfOpen);
    playPerfEl.textContent = playPerfOpen ? line + '\n' + playPerfSummary(playPerf) : line;   // 画面には端末の情報を出さない(コピーの方にだけ付ける)
  }

  /* =========================================================
     DEBUG MOTION PREVIEW(資料 3/24 章)

     モーションを実機で見ながら「今どの職が、どの構えで、どの局面に
     いて、どこを見ているか」を確認するためだけのパネル。
     #perf-panel と完全に同じ作法で動く:

       - state.debugMode のときだけ .show が付き、中身が組み立てられる
       - 文字列と DOM の書き換えは 0.5 秒に1回だけ
       - pointer-events:none なので操作を一切邪魔しない
       - 通常プレイでは最初の if で即 return し、textContent は '' のまま

     行の中身そのものは core/motion-preview.js(three.js にもこの
     ファイルにも依存しない純粋関数)が作る ―― ユニットテストが本番と
     同じ関数で表示を検査できるようにするため。 */
  let motionPanelT = 0;
  /* パネルを出しているか。DOM の classList を毎フレーム読み書きしない
     ための控え(通常プレイでは false のまま一度も反転しない) */
  let motionPanelShown = false;
  /* 通った局面の記録(上記 SEEN)。デバッグモードに入った時に空にする */
  let motionSeenStates = [];

  /* 処刑まわりのデバッグ用の読み取り。何も書き換えない。
     対象は「今決められる敵」を優先し、居なければ一番近い崩れた敵 ――
     窓が閉じた後の RECOVERY まで追えるようにするため。 */
  function motionExecSnapshot(){
    const picked = currentExecutionTarget();
    /* 窓は開いているのに押せない、という状態の切り分けに要る ――
       間合いの外なのか、向いていないのか、行動中なのかが数字で読める */
    let nearest = null;
    executionCandidates().forEach(c=>{
      if(!nearest || Math.abs(c.angle) < Math.abs(nearest.angle)) nearest = c;
    });
    let en = picked;
    if(!en){
      let best = Infinity;
      enemies.forEach(e=>{
        if(e.dead || e.dormant || !e.knockedDown) return;
        const d = state.pos.distanceTo(e.group.position);
        if(d < best){ best = d; en = e; }
      });
    }
    return {
      target: picked ? (picked.midbossName || (picked.isBoss ? 'BOSS' : (picked.strongMob ? 'elite' : 'normal'))) : null,
      reach: nearest ? {dist: nearest.dist, angle: nearest.angle} : null,
      canInput: canTryExecution(),
      breakState: en ? breakState(en) : BREAK_STATE.NORMAL,
      windowT: en ? (en.execWindowT || 0) : null,
      leadT: en ? (en.execLeadT || 0) : 0,
      finishable: !!(en && isExecutable(en)),
      executeT: state.executeT || 0,
    };
  }

  function motionPanelSnapshot(){
    const cls = state.classDef ? state.classDef.key : null;
    const wt = cls ? WEAPON_TYPES[cls] : null;   // 05-rendering-rig.js。連結後は同じスコープ
    const prof = cls ? idleProfile(cls, state.job) : null;
    return {
      classKey: cls,
      jobKey: state.job,
      altKey: wt && wt.alt ? wt.alt.key : null,
      usingAlt: !!state.usingAltWeapon,
      dodging: !!state.dodging,
      swinging: !!state.swinging,
      skillCharging: !!state.skillCharging,
      ultAiming: !!state.ultAiming,
      dialogueActive: !!state.dialogueActive,
      combatStanceT: state.combatStanceT || 0,
      postSwingT: state.postSwingT || 0,
      moveClip: state.moveClip,
      freeze: !!state.motionFreeze,
      lookTarget: motionDebugLook.target,
      lookYaw: motionDebugLook.lookYaw,
      waistYaw: motionDebugLook.waistYaw,
      headYaw: motionDebugLook.headYaw,
      headPitch: motionDebugLook.headPitch,
      eyeYaw: motionDebugLook.eyeYaw,
      eyePitch: motionDebugLook.eyePitch,
      idleProfile: prof,
      dedicatedIdle: hasDedicatedIdleProfile(state.job),
      stanceWeight: combatStanceWeight(state.combatStanceT || 0),
      seen: motionSeenStates,
      rig: motionRigSnapshot(),   // 05-rendering-rig.js。デバッグモード時だけ読む
      exec: motionExecSnapshot(),  // Break / Execution Window(Phase 4)
      stow: motionStowSnapshot(),  // 武器の収納(core/weapon-state.js)
      cam: motionCameraSnapshot(), // 戦闘/非戦闘カメラ(core/battle-camera.js)
    };
  }

  /* 武器の収納の実測値。実機確認のために足した読み取り専用の窓で、
     デバッグモードでしか呼ばれない(motionPanelSnapshot の他の項目と
     同じ扱い)。絵から判定しにくいもの ―― 背中の大剣の切っ先が床へ
     刺さっていないか、収納の補間が本当に進んでいるか ―― を数字で
     確かめるためのもの。何も書き換えない。 */
  function motionStowSnapshot(){
    const ws = state.weapon;
    if(!ws || !state.classDef) return null;
    const P = playerMixerParts;
    const sock = state.usingAltWeapon
      ? null : weaponSocketFor(rigKeyOf(state.classDef), state.job);
    const out = {
      phase: ws.phase,
      blend: weaponBlend(ws),
      canAttack: canAttack(ws),
      queued: ws.queued ? ws.queued.kind : null,
      socket: sock ? (sock.main.node === 'torso' ? 'back' : 'waist') : 'none',
      pos: null, tipY: null, gripY: null,
    };
    if(P && P.weapon){
      const q = P.weapon.position;
      out.pos = [q.x, q.y, q.z];
      const w = new THREE.Vector3();
      P.weapon.getWorldPosition(w);
      out.gripY = w.y;
      if(P.weaponTip){ P.weaponTip.getWorldPosition(w); out.tipY = w.y; }
      /* 新しい剣士は、見えている剣が左腰の鞘にある(P.weapon は隠した以前の大剣)。納めている間は鞘の先を測る */
      const ad = player && player.userData.costume, bone = ad && ad.inst && ad.def.hipSword && ad.inst.bones.sheath;
      if(bone && ws.phase === 'stowed'){
        w.fromArray((ad.def.job ? KNIGHT_SHEATH : SHEATH).b).applyMatrix4(new THREE.Matrix4().copy(ad.driver.rest.sheath).invert());
        out.tipY = bone.localToWorld(w).y;
      }
    }
    return out;
  }

  function motionCameraSnapshot(){
    return {
      blend: combatCamBlend, bonus: combatDistBonus,
      dist: state.camDist, height: state.camHeight,
      shot: camPose.key,   // 今の画(core/camera-director.js の CAMERA_ORDER)
    };
  }

  function updateMotionPanel(dt){
    /* デバッグモードでない間は DOM にも触らない ―― この関数は
       animate() から毎フレーム呼ばれるので、通常プレイでの仕事量は
       この if 1本だけに留める */
    if(!state.debugMode || !state.started){
      if(!motionPanelShown) return;
      const off = document.getElementById('motion-panel');
      if(off){ off.classList.remove('show'); off.textContent = ''; }
      motionPanelShown = false;
      motionSeenStates = [];   // 次にデバッグモードへ入った時は新しい確認セッション
      return;
    }
    const el = document.getElementById('motion-panel');
    if(!el) return;
    if(!motionPanelShown){ el.classList.add('show'); motionPanelShown = true; }
    /* 局面の記録は毎フレーム。文字列と DOM の書き換えだけが0.5秒に1回。
       ATTACK/DODGE は 0.5 秒より短く終わるので、ここを間引くと
       「通ったのに一度も出ない」ことになる */
    const snap = motionPanelSnapshot();
    const label = motionStateLabel(snap);
    if(motionSeenStates.indexOf(label) < 0) motionSeenStates.push(label);
    motionPanelT -= dt;
    if(motionPanelT > 0) return;
    motionPanelT = 0.5;
    el.textContent = motionDebugLines(snap).join('\n');
  }

  /* 自動テストで操作されているブラウザ(navigator.webdriver)だけ、ゲーム内の時間を実時間の
     1/4 に固定する(CI-001、core/sim-time.js)。GPU の無い CI では描画の速さが機械ごとに違い、
     50ms の頭打ちのせいでゲーム内の時間の進み方まで run ごとに変わっていた。通常のプレイは 1 */
  const SIM_TIME_SCALE = simTimeScale(typeof navigator !== 'undefined' ? navigator : null);
  let playPaceNow = 1;           // いまの速さ。敵と、読ませる掛け合いはこれで割って等倍に戻す
  let cutsceneLastFrameMs = 0;   // 演出の実時間(CH1-EXP X-2)
  function animate(){
    onResize();   // cheap: two reads, and only acts when the viewport moved
    requestAnimationFrame(animate);
    /* 実時間のフレーム間隔。下の dt はシミュレーション用に50msで頭打ちに
       されるので、本当の停止時間はここでしか見えない(PERFORMANCE
       DIAGNOSTICのコメント参照) */
    perfTick(performance.now());
    playPerfTick(performance.now());   // ?perf=1 の時だけ(通常プレイの性能の記録)
    /* 演出の「待たせるための間ではない待ち」は実時間で数える(CH1-EXP X-2)。
       タブを離れていた後の 1 フレームで手順を飛ばさないよう 0.25 秒で頭打ち */
    const frameNowMs = performance.now();
    cutsceneRealDt = cutsceneLastFrameMs ? Math.min(0.25, Math.max(0, (frameNowMs - cutsceneLastFrameMs) / 1000)) : 0;
    cutsceneLastFrameMs = frameNowMs;
    // 遊んでいる間だけ速い(core/sim-time.js の PLAY_PACE)。会話・メニュー・演出は等倍
    playPaceNow = playPace(typeof navigator !== 'undefined' ? navigator : null, state.started && !state.paused && !state.dialogueActive && !cutscene);
    let dt = simDeltaSeconds(clock.getDelta(), SIM_TIME_SCALE * playPaceNow);
    if(hitStopCD > 0) hitStopCD = Math.max(0, hitStopCD - dt);
    // hit stop: real time still advances, the simulation just eases
    if(hitStopT > 0){
      const s = stepHitStop(hitStopT, dt);
      hitStopT = s.left; dt = s.dt;
    }
    // 計測パネルもポーズ中/メニュー中に更新される(止まっている間の
    // フレーム時間も、それはそれで知りたいため)。通常プレイでは
    // state.debugMode が false なので即座に return する
    updatePerfPanel(dt);
    updateMotionPanel(dt);   // Debug Motion Preview。通常プレイでは即return
    drawMinimap(); // top-level so it also hides itself while paused / in menus
    syncWarriorFace();      // 剣士の顔の表情(CHARACTER-REBUILD-009。22-warrior-face.js)。剣士の顔が無ければ即 return
    warriorFaceFrame();     // ボス撃破の後の勝利の顔の寄り(updateCamera の前)。それ以外は即 return
    markWarriorFaceError(); // ?dev=1 の時だけ、頭を読めなかった失敗を帯で出す
    updatePendingJoinScene();   // 酒場が描かれてから交代の会話を開く(WORK 12.1)
    /* 影の旅人の影の追撃・残像は、会話・演出が始まったら落とす(WANDERER-RENEWAL-001)。
       会話の間は下の updatePlayer が呼ばれないので、ここで見る(閉じた後に追撃が飛ばないように) */
    if(state.dialogueActive || cutscene) clearFoeMarks();   // 会話・演出の間は敵が止まるので、床の印を残さない
    if(state.dialogueActive){ clearWandererEchoes(); if(state.ultShot) clearUltShot(); }
    if(state.started && !state.paused && state.job === 'hawkEye' || HK) updateHawk(state.paused ? 0 : dt);
    if(state.dialogueActive || state.paused) updateMageCast(0);   // 会話が始まったら詠唱を終える
    if(state.started && !state.paused && !state.dialogueActive){
      updateInput(dt);
      updatePlayer(dt);
      updateMageCast(dt);   // 育つ弾は、姿勢が決まった手元へ
      /* 数秒ぶんの足取りを控える(WORK 5)。記憶漁師が「少し前にいた場所」を
         引くためのもの。updatePlayer の直後・updateEnemies の直前に置いて
         あるので、敵が見るのは必ず「このフレームまでの足取り」になる */
      recordPosition(state.posHistory, foeTime, state.pos.x, state.pos.y, state.pos.z);
      updateProjectiles(dt);
      // 敵と敵の弾・胞子は等倍(DEC-076)。速いのは自分の側だけ
      const foeDt = dt / playPaceNow;
      updateEnemies(foeDt);
      keepFoesOffChasm();
      updateGauntlet(dt);
      updateThornGates(dt);
      updateSporeZones(foeDt);
      if(!wasPlayable){ clearMovementInput(true); wasPlayable = true; }
      mechTime += dt;
      foeTime += foeDt;
      updateClockHands(dt);
      updateTowerDecor(dt);   // 時計塔の機構(針の橋・歯車の昇降・鐘の足場。CLOCKTOWER-002)
      updateSequenceLocks(dt);
      updateLookout(dt);
      updateEscapeFall(dt);
      updateCollapse(dt);
      updateAltitude(dt);
      updateDuskVillage(dt);   // Phase D(#37): 昼夜進行+ランタン近接+ボスの光ギミック
      updateChapter1JoinFigure(dt);   // 交代の一幕で次の主人公が歩み寄る(X-5)。他では即 return
      updateTavernBgmStage();   // 酒場 BGM の加入段階(交代の会話・第一章の最後の会話の後で次の段へ)。他では即 return
      updatePreJoinFigures(dt); // 影の旅人の加入前の姿の遅れる影(時計塔の島・酒場・道)。ワールドを問わない
      updateRoad2(dt);         // 新しい道(ROAD-VISUAL-003)。他のワールドでは即return
      updateWalkTalk(dt);      // 歩きながらの掛け合い(第一章の村・幽霊船・時計塔。14-walk-talk.js)。道(新)は updateRoad2 が流す
      updateGhostShip(dt);     // 第一章の幽霊船(GHOSTSHIP-REBUILD-002)。他のワールドでは即return
      updateCutscene(dt);
      updateSwingVFX(dt);
      updateMagicCircleVFX(dt);
      updateWeaponAura(dt);
      updateSparks(dt);
      updateCombatVfx(dt);   // 戦闘エフェクト(EFFECT-REBUILD-001)。ゲーム時間で進む
      updateShake(dt);
      updateCombatMusic(dt);
      tickMobBarTimers(dt);
      updateMobBars();
      updateBossBar(dt);
      updateChests(dt);
      updateAnomalyRifts(dt);
      updateTownReturnPoints();
      updateItemDrops(dt);
      updateCompanion(dt);
      updateGuestCompanion(dt);
      guestFigureAnimate(dt);   // 支援の姿の歩き・構え・振り(見た目だけ。GAME-VISUAL-REBUILD-001)
      updateGuestArrows(dt);   // 支援の矢(時計塔。CLOCKTOWER-002)
      updateManorSmith(dt);   // 洋館で同行中の鍛冶屋(仕様 8)。戦闘には関与しない
      updateCamera(dt);
      updateSeeThrough(dt);   // 背面カメラとキャラの間の壁を透かす(CAMERA-VISUAL-REBUILD-001。洋館の屋内だけ)
      updateSunShadow();
      updateHUD();
      updateExecutePrompt();   // 処刑の窓が開いている間だけ出る(Phase 4)
      updateComboIndicator();
      updateArenaPanel(dt);   // Combat Test Arena専用。state.testMode以外では即return
      updateDoors(dt);
      updateMansionRoof();
      updateForestMood(dt); updateForestLessons();   // 森の深さで霧・光を変える(ENVIRONMENT-FIX-001)
      updateRoomCells(dt);
      updateTowerTiers();   // 時計塔: 今の階と、その下に見える階だけを描く(CLOCKTOWER-002)
      updateRestroomRoof();
      updateStairs();
      updateLore();
      updateKeyPickups(dt);
      updateStallTrigger();
      updateBartenderProximity();
      updateProximityEvents();
      updateApparitions(dt);
      updateAmbience(dt);   // 場所の環境音(区画ごとに間隔を空けて単発で鳴らす)
      updateWaterwayColdTimer(dt);
      updateScenarioTimer(dt);
      updateCombatPromptPositions();   // 処刑・インタラクトを対象の上へ(UI-002-D WI-D6)。近接の判定の後
      if(state.debugMode){
        debugRefreshCounter = (debugRefreshCounter+1)%30;
        if(debugRefreshCounter===0) showDebugColliders();
      }
    } else if(state.started && cutscene){
      /* A cutscene owns the screen, but the world still has to move: the
         character falls, the tower shakes, the camera follows. Only player
         input is taken away. */
      hideMobBars();
      clearMovementInput(false); wasPlayable = false;
      updateCutscene(dt);
      updateCutscenePhysics(dt);
      updateBodyWhileScripted(dt);   // 演出中も呼吸・歩きを止めない(CH1-EXP X-4)
      updateCollapse(dt);
      updateAltitude(dt);
      updateTowerDecor(dt);   // 時計塔: 演出の中で歩く残像・鐘の波紋(乗り物は演出中は止める。CLOCKTOWER-002)
      /* 時計塔の管理人と娘の影は、どれも演出の中で現れて演出の中で消える。人影の濃さ(現れる・消える)を
         演出の間も進めないと、濃さ 0 のまま消える手順に入り、一度も見えなかった(CLOCKTOWER-003 の原因)。
         他のダンジョンの演出には効かせない(時計塔だけ) */
      if(currentWorldKey === 'clocktower') updateApparitions(dt);
      /* 屋根の出し入れは演出中も要る。ここを止めていると、カットシーンで
         別の階へ飛ばした直後に屋根が前の階のままになり、プレイヤーが
         屋根の下に埋まって X-ray(壁越しの輪郭)で描かれる ―― 実機で
         「再会イベントの冒頭でシルエット・透過状態になる」と報告された
         のがこれ。判定は state.pos を見るだけなので、演出中に呼んでも
         副作用は無い */
      updateMansionRoof();
      updateForestMood(dt); updateForestLessons();   // 森の深さで霧・光を変える(ENVIRONMENT-FIX-001)
      updateRoomCells(dt);
      updateTowerTiers();   // 時計塔: 今の階と、その下に見える階だけを描く(CLOCKTOWER-002)
      updateRestroomRoof();
      updateManorSmith(dt);   // 再会演出で鍛冶屋が歩み寄る(仕様 7)
      /* 宵待ちの村(WORK 3): 演出中も村は動かす ―― 水面・小舟・洗濯物が
         止まると、その瞬間だけ世界が書き割りになる。同行者を歩かせる
         スクリプト(stepDuskGuestWalk)もここから進む。
         他のワールドでは即returnするので、コストも副作用も無い */
      updateDuskVillage(dt);
      updateChapter1JoinFigure(dt);   // 交代の一幕で次の主人公が歩み寄る(X-5)
      updateTavernBgmStage();
      updatePreJoinFigures(dt);
      updateRoad2(dt);
      updateWalkTalkBlocked(dt);   // 演出の間は掛け合いを隠す
      updateGhostShip(dt);
      updateShake(dt);
      updateSparks(dt);
      updateCombatVfx(dt);   // 戦闘エフェクト(EFFECT-REBUILD-001)。ゲーム時間で進む
      /* 戦闘・ボスの曲の終わりも演出の間に進める。ボス撃破の後の演出(宵待ちの村の後日談・幽霊船の解放・
         洋館の再会)はこの分岐を通るので、ここで呼ばないとボス曲が鳴り続ける(MUSIC-AUDIO-REBUILD-001-B) */
      updateMusicCue(dt);
      /* 斬撃の弧と魔法陣のフェードも進める。どちらも opacity を下げて
         消えたらメッシュを外すだけで、判定にもゲーム状態にも触らない ――
         ここを止めていると、演出へ入る直前の一撃が「消える途中の形」で
         画面に固まる(撃破の境界では endCombatPresentation が畳むが、
         分離のように戦闘直後から始まる他の演出もここを通る) */
      updateSwingVFX(dt);
      updateMagicCircleVFX(dt);
      updateCamera(dt);
      updateSeeThrough(dt);   // 背面カメラとキャラの間の壁を透かす(CAMERA-VISUAL-REBUILD-001。洋館の屋内だけ)
      /* 描画とミニマップは、この関数の先頭(drawMinimap)と末尾(renderScene)で毎フレーム一度だけ行う。
         以前はこの分岐でも呼んでいたので、演出の間だけ一フレームに二回描画していた(CLOCKTOWER-002 の計測:
         演出中に FPS が約半分。仕掛けを「見せてから話す」場面ほど重く見えた原因) */
    } else if(state.started && state.dialogueActive){
      hideMobBars();
      clearMovementInput(false); wasPlayable = false;   // never leave the stick held
      updateBodyWhileScripted(dt);   // 会話中も呼吸を止めない(CH1-EXP X-4)
      updateCombatVfx(dt);   // 撃破の散り際など、会話の直前に出た戦闘エフェクトを消える途中で固めない(EFFECT-REBUILD-001)
      updateMusicCue(dt);   // 戦闘・ボスの曲の終わりも会話・演出の間に進める(ボス撃破の後日談でボス曲が鳴り続けない。MUSIC-AUDIO-REBUILD-001-B)
      /* 島の遠景の人影(showIslandStranger)は、島の地の文を読んでいる間に
         歩いていく。加入前の人物を動かすだけで、他のワールドでは何もしない */
      updatePreJoinFigures(dt);
      updateWalkTalkBlocked(dt);   // 会話の窓の間は掛け合いを隠す(道(新)の行も。止めた所から会話の後に続ける)
      /* 勝利の顔の寄り(CHARACTER-REBUILD-009): 撃破の流れは会話の間の分岐を通るので、ここでだけカメラを動かす。
         寄りが無い時は従来どおり動かさない。寄りの間は揺れを 0 に(撃破の前の揺れを固めて足し続けない) */
      if((sceneShot && sceneShot.face) || camFinish.kind === 'bossDown'){   // ボス撃破の寄り(GXR-003-5)も、会話へ入った後に続く
        shakeOffset.set(0, 0, 0); updateCamera(dt);
      }
      // controller support for reading dialogue/lore notes and the clear/down screens
      // (#25: クリア/戦闘不能画面はボス報酬選択・ステータス振り分け・
      // 「探索を続ける」等の選択肢を持つため、単なるA=決定固定ではなく
      // gpNavで項目移動できるようにしてある。updateGamepadMenuNav()参照)
      const gp = pollGamepad();
      if(gp) updateGamepadMenuNav(gp, dt);
    } else if(state.started && state.paused){
      hideMobBars();
      walkTalkHide();   // 一時停止の間は掛け合いを隠す(W-2。止めた所から再開後に続ける)
      clearMovementInput(false); wasPlayable = false;
      const gp = pollGamepad();
      if(gp){
        if(btnPressed(gp,9) || btnPressed(gp,8)){
          // Start/Select closes whichever menu screen is currently open
          if(state.activeOverlay==='menu') toggleMenu();
          else if(state.activeOverlay==='appraisal') toggleAppraisal();
          else if(state.activeOverlay==='scenario') toggleScenarioSelect();
        }
        // #25: D-pad/左スティックで項目移動、Aで決定、Bで戻る
        // (confirm-overlayが開いている時はBがそちらのキャンセルを優先する)
        updateGamepadMenuNav(gp, dt);
      }
    }
    renderScene();
  }

  /* =========================================================
     GAME START
  ========================================================= */
  function beginGame(){
    state.gender = selectedGender;
    state.name = playerName || '名もなき冒険者';
    state.personality = selectedPersonality;
    state.cautiousTimer = 0; state.killStreak = 0; state.killStreakT = 0; state.justDodgedT = 0; state.dodgeAttackWindowT = 0;
    state.perfectDodgeWindowT = 0; state.perfectDodgeCD = 0; state.braceCounterT = 0;
    state.comboStage = 0; state.comboCount = 0; state.comboWindowT = 0; state.jumpAttacking = false; state.jumpAttackCD = 0;
    state.equipLevel = 0;
    state.equipmentInventory = []; state.equipped = {weapon:null, upper:null, lower:null};
    state.bossClears = {};
    state.learnedBossAbilities = []; state.equippedBossAbilities = []; state.learnedBossSkills = [];
    // バグ修正: 【スキル3】(ボス撃破で習得するアクティブスキル)の習得/装着
    // 状態がここで初期化されておらず、新規キャラ作成時に前のキャラの
    // 習得済みスキル3がそのまま引き継がれてしまっていた
    state.learnedBossActiveSkills = []; state.equippedBossActiveSkill = null; state.bossSkill3CD = 0;
    state.unlockedSphereNodes = ['root']; state.spherePoints = 0;
    state.skill2Choice = 'default'; state.ultChoice = 'default';
    state.unlockedSkill1Alt = false; state.unlockedSkill2Alt = false; state.unlockedUltAlt = false;
    state.scenarioClears = {};
    state.routeCombosSeen = {};   // 分岐の組み合わせ踏破記録(scenarioClearsと同じく、キャラ単位で保持)
    state.skills = {atkUp:0, hpUp:0, ultUp:0, companion:0, chargeUp:0};
    state.ranks = {skill:0, skill2:0, ult:0};
    state.freeRanks = 0;
    // キャラメイク廃止(#41)により、以前はダイスロール直後のfinishRoll()が
    // 毎回ここをリセットしていた。今は新規開始のたびにここで明示的に
    // 初期値へ戻さないと、上書き前のキャラが鑑定所で振っていた
    // allocPoints/diceTotalがそのまま引き継がれてしまう
    diceTotal = 12; allocPoints = zeroAlloc(); allocDraft = zeroAlloc();
    state.clearedScenarios = {};
    state.shadowGuideMet = false; state.shadowGuideTalks = 0;   // 5人目「影の旅人」の酒場会話進行
    state.roadArea = 0;   // 道(新)の到達(R3-4)。新しい冒険は最初から
    state.smithJoined = false; state.smithGreeted = false;      // 鍛冶士は洋館クリアまで酒場に居ない
    /* Chapter 1 は Skill 1 だけで始まる。Skill 2 は洋館の瓦礫イベントで
       閃くまでボタンごと出ない(core/chapter1-skills.js) */
    state.learnedSkill2 = false;
    state.smithEscort = ESCORT.NONE; state.mansionNormalized = false;
    state.smithToolsRecovered = false;   // 洋館の工具はまだ持ち帰っていない
    /* 同行者(支援AI)は進行から導く(WORK 10、core/chapter1-progress.js)。
       ここは新規開始の経路で、すぐ上で scenarioClears を空にしている
       ので必ず段1 ―― 剣士ひとり(#41 の頃から結果は同じ)。式で書いて
       あるのは、進行と支援の決め方を1箇所にまとめておくため */
    state.guestClassKey = chapter1GuestKey();
    state.skillAnim = null; state.attackLunge = null; state.moveClip = null; state.pendingSwing = null; state.pendingMoveSfx = null; state.berserkerLock = null;
    state.executeT = 0; state.executeTarget = null; state.pendingExecution = null;   // 処刑の保留(Phase 4)
    state.skillChoice = 'retreat'; state.skillCharging = false; state.skillChargeT = 0;
    state.level = 1; state.xp = 0; state.xpToNext = xpToNextForLevel(1);
    state.levelGrowth = zeroAlloc();
    state.job = null;   // 上位ジョブ(#9)は新規キャラでは常に未転身から始まる
    state.costumes = {};   // 衣装の選択(CHARACTER-PIPELINE-001): 新規キャラは既定(新メインのある職は新メイン)
    state.maxHp = 0; state.maxMp = 0; // force a full heal on the first recompute
    recomputeStats();          // establishes state.classDef
    grantStarterGear();        // needs classDef to pick class-appropriate gear
    recomputeStats();          // fold the starter bonuses in
    state.usingAltWeapon = false;   // 初期装備(grantStarterGearでnative武器種を装備する)に合わせる
    state.inventory = {gold:0, gem:0, potion:0, shard:0, mppotion:0};

    deleteSaveGame();          // a fresh character replaces whatever was saved
    finishEnteringGame({showIntro:true});
  }

  // Loads the one save slot and resumes play with it. Returns false (and
  // leaves the title screen untouched) if there is nothing valid to load.
  function continueGame(){
    const data = loadSaveData();
    if(!data) return false;
    try{
      applySaveData(data);
      finishEnteringGame({showIntro:false});
      spawnLog(`🌙 ${state.name} として再開しました`);
      return true;
    }catch(err){
      // Leaves the title screen exactly as it was - a malformed save
      // shouldn't take the whole page down with it. The save itself is
      // left alone (not deleted): whatever broke might be a one-off, and
      // silently discarding someone's progress on an exception is worse
      // than asking them to try again.
      console.error('continueGame failed:', err);
      showContinueError('⚠️ セーブデータの読み込みに失敗しました');
      return false;
    }
  }

  // テストモード(2026-08-31、上位職デバッグ用)。タイトル画面の
  // 「🛠テストモード」から、職業・転身・レベルを直接指定してカカシの
  // あるトレーニング空間へ入る。実際のキャラ作成(ダイス振り・ステータス
  // 配分)は経由せず、beginGame()の状態リセット相当をここで再現しつつ、
  // deleteSaveGame()は呼ばない(既存のセーブに一切触れない約束)。
  // state.testModeを立てておけば、以降のsaveGame()呼び出しは
  // (自動セーブ含め)すべて何もしなくなる(09-save-load.js参照)ので、
  // うっかり上書きされる心配もない。
  //
  // scenarioKey(Scenario Test Mode / WORK 1): 指定するとトレーニング空間へ
  // 入った直後にそのシナリオへ出撃する。本編のChapter進行は再現しない
  function beginTestMode(classKey, jobKey, level, guestKey, scenarioKey, waypointId, testRules){
    /* ルール(TEST-MODE-CURRENT-001): 既定は本編の第一章と同じ。旧成長系(レベル・転身・スフィア盤・
       ドロップ)は 'legacy' を選んだ時だけ動く(legacyGrowth())。セーブには書かない。
       recomputeStats より前に決める(ステータスの計算がこれを見る) */
    state.testRules = normalizeTestRules(testRules);
    state.testStatScale = 1;   // テスト用の強さ(Arena の 💪)。入るたびに本編どおり ×1 へ戻す
    selectedClass = classKey;
    selectedGender = 'male';
    selectedPersonality = 'brave';
    playerName = 'テスト冒険者';
    // state.testMode自体はfinishEnteringGame()側でopts.world==='training'
    // から立てる(下記)。ここで直接立てないのは、beginGame()/continueGame()
    // 経由で本当のセーブへ戻った際に確実にfalseへ戻すため ―― 片方でだけ
    // trueにして戻し忘れると、以後ずっと本セーブが保存されなくなる事故に
    // なるので、単一の場所でしか書き換えないようにしてある

    state.gender = selectedGender;
    state.name = playerName;
    state.personality = selectedPersonality;
    state.cautiousTimer = 0; state.killStreak = 0; state.killStreakT = 0; state.justDodgedT = 0; state.dodgeAttackWindowT = 0;
    state.perfectDodgeWindowT = 0; state.perfectDodgeCD = 0; state.braceCounterT = 0;
    state.comboStage = 0; state.comboCount = 0; state.comboWindowT = 0; state.jumpAttacking = false; state.jumpAttackCD = 0;
    state.equipLevel = 0;
    state.equipmentInventory = []; state.equipped = {weapon:null, upper:null, lower:null};
    state.bossClears = {};
    state.learnedBossAbilities = []; state.equippedBossAbilities = []; state.learnedBossSkills = [];
    state.learnedBossActiveSkills = []; state.equippedBossActiveSkill = null; state.bossSkill3CD = 0;
    /* テストモード(Combat Design Audit 2 / Phase K): スキル入れ替えと
       スフィア盤をすぐ検証できるよう、旧成長ルールの時だけ派生スキルは最初から全解放し、
       スフィアのポイントも潤沢に持たせる(第一章ルールでは本編と同じ値。TEST-MODE-CURRENT-002)(消費自体も
       sphereCanUnlock/unlockSphereNode 側で免除される)。
       この状態は saveGame() が state.testMode で必ず弾くので、通常プレイの
       セーブ・成長・解放状況には一切書き戻らない。 */
    /* ルールで分ける(TEST-MODE-CURRENT-002、core/test-debug.js testModeGrowthState)。旧成長の値
       (スフィアのポイント 999・派生の全解放)は旧成長ルールの時だけ。第一章ルールは本編の第一章と同じ値で入る。
       振り分け(ダイスの合計・配分)も、前のセーブ・前のテストの値を持ち越さないよう初期値へ戻す */
    const seed = testModeGrowthState(state.testRules, level);
    state.unlockedSphereNodes = ['root']; state.spherePoints = seed.spherePoints;
    state.skill2Choice = 'default'; state.ultChoice = 'default';
    state.unlockedSkill1Alt = seed.unlockedSkill1Alt; state.unlockedSkill2Alt = seed.unlockedSkill2Alt; state.unlockedUltAlt = seed.unlockedUltAlt;
    diceTotal = seed.diceTotal; allocPoints = zeroAlloc(); allocDraft = zeroAlloc();
    state.scenarioClears = {};
    state.routeCombosSeen = {};
    state.skills = {atkUp:0, hpUp:0, ultUp:0, companion:0, chargeUp:0};
    state.ranks = {skill:0, skill2:0, ult:0};
    state.freeRanks = seed.freeRanks;
    state.clearedScenarios = {};
    state.shadowGuideMet = false; state.shadowGuideTalks = 0;
    state.roadArea = 0;   // 道(新)の到達(R3-4)。テストは最初から。通常のセーブへは書かない
    state.smithJoined = false; state.smithGreeted = false;
    state.learnedSkill2 = false;   // Chapter 1 は Skill 1 だけで始まる
    state.smithEscort = ESCORT.NONE; state.mansionNormalized = false;
    state.smithToolsRecovered = false;
    // テストモード画面の「同行ゲスト」で選ばれていれば、
    // GUEST COMPANION(08-loot-equipment.js)の検証用にそのクラスを立てる。
    // 本編の支援AIは chapter1GuestKey() が決めるが(WORK 10)、
    // テストモードは進行から独立した構成なので、ここでは選択を優先する
    state.guestClassKey = (guestKey && CLASSES[guestKey]) ? guestKey : null;
    resetTestDebugState();   // デバッグ操作(支援AIの休止・ボスの段階・ボタンの表記)は入るたびに戻す(14-training-ground.js)
    state.skillAnim = null; state.attackLunge = null; state.moveClip = null; state.pendingSwing = null; state.pendingMoveSfx = null; state.berserkerLock = null;
    state.executeT = 0; state.executeTarget = null; state.pendingExecution = null;   // 処刑の保留(Phase 4)
    state.skillChoice = 'retreat'; state.skillCharging = false; state.skillChargeT = 0;

    // レベル: grantXP()の成長式(12-progression-ui.js)と同じ計算を、
    // XP/レベルアップ演出/ダイス追加ポイントといった副作用抜きに、
    // 指定レベル分だけまとめて適用する
    level = seed.level;   // 第一章ルールでは 1(レベルはステータスに乗らない)
    state.level = level; state.xp = seed.xp; state.xpToNext = xpToNextForLevel(level);
    state.levelGrowth = zeroAlloc();
    const base = CLASSES[classKey];
    for(let lv=1; lv<level; lv++){
      STAT_KEYS.forEach(k=>{
        state.levelGrowth[k] = +(state.levelGrowth[k] + base[k]*STAT_GROWTH_RATE).toFixed(3);
      });
    }
    // 上位職: 酒場での転身ダイアログ(applyPendingJobPromotion、
    // 12-progression-ui.js)を経由せず直接指定する。recomputeStats()より
    // 前にstate.jobを立てる必要がある(職業補正が最初の計算に乗るよう)
    const uj = upperJobFor(classKey);
    state.job = (jobKey && uj && uj.key===jobKey) ? jobKey : null;

    state.maxHp = 0; state.maxMp = 0; // force a full heal on the first recompute
    recomputeStats();          // establishes state.classDef
    grantStarterGear();        // needs classDef to pick class-appropriate gear
    recomputeStats();          // fold the starter bonuses in
    state.usingAltWeapon = false;
    // 道具の残数を気にせず試せるよう、テストモードでは潤沢に持たせる
    state.inventory = {gold:0, gem:0, potion:99, shard:0, mppotion:99};

    finishEnteringGame({showIntro:false, world:'training'});

    /* Scenario Test Mode(WORK 1)

       必ず「training で入場 → launchScenario()」の順で行う。
       finishEnteringGame({world:'duskvillage'}) のようにシナリオのworld keyで
       直接入場してはいけない ―― state.testMode は finishEnteringGame の
       `state.testMode = (world==='training')` という1行だけで決まるので、
       そこへシナリオを渡すと testMode が false になり、以降の自動セーブが
       本物のセーブデータを上書きしてしまう。

       launchScenario() は本編の出撃と全く同じ経路(scenarioKey設定 →
       routeReset → buildWorld → 入場座標/カメラ/味方の再配置)で、
       レベル制限の判定は持たない(それは酒場のUI側=renderScenarioList /
       startScenarioTavernDialogue の担当)ため、ここから直接呼べる。
       finishEnteringGame 側にシナリオ固有の分岐は一切足していない。 */
    if(scenarioKey){
      /* 始められるかは core/test-scenario-select.js の表で確かめる
         (TEST-CHAPTER-SELECT-001)。未実装・どのチャプターにも無いシナリオ、
         そのシナリオに無い開始地点は始めない(トレーニング空間に留まる) */
      const start = resolveTestStart({scenarioKey, waypointId}, SCENARIO_DEFS, waypointsFor);
      if(start.ok){
        launchScenario(scenarioKey);
        /* 開始地点(WORK 4)。launchScenario は fadeTransition を挟むので、
           入場処理が済んでから運ぶ ―― ワールド構築と入場座標の設定を
           上書きしないよう、同じ暗転の後ろに置いている。
           運ぶのは座標だけで、進行状態(フラグ・敵・イベント)には触らない */
        const wp = start.waypointId ? findWaypoint(scenarioKey, start.waypointId) : null;
        if(wp) setTimeout(()=> teleportTestModeTo(wp), 400);
      }
      else console.error(`beginTestMode: cannot start "${scenarioKey}" / "${waypointId}" (${start.reason})`);
    }
  }

  /* =========================================================
     Chapter 1 の主人公交代(WORK 10 / WORK 11)

     **新しい進行状態は1つも持たない。** 誰が主人公で誰が支援AIかは、
     既にセーブされている scenarioClears から毎回導く
     (core/chapter1-progress.js + CHAPTER_CAST)。

       洋館クリア → 魔法使い＋剣士 → 宵待ちの村
       村クリア   → 弓師＋魔法使い → 幽霊船
       幽霊船     → 盗賊＋弓師     → 時計塔
       時計塔     → 盗賊＋弓師     → 道(途中で影の旅人と出会う)
       道の出会い → 影の旅人＋盗賊 → 道を終えて酒場へ(Chapter 1 の終わり)

     交代が起きるのは**酒場に戻った時**(仕様 §19)と、道の出会いの一幕
     (WORK 11 §22 ―― 5人目は道の途中で見つかるので、そこから主人公になる)
     だけ。メニューから選ぶ画面は作らない。
  ========================================================= */
  function chapter1CastNow(){
    return resolveCast(chapter1Stage(state.scenarioClears), CHAPTER_CAST);
  }
  function chapter1GuestKey(){
    const cast = chapter1CastNow();
    const key = cast && cast.guestClassKey;
    return (key && CLASSES[key]) ? key : null;
  }

  /* 酒場へ戻ったところで呼ぶ。進行が一段進んでいれば主人公が入れ替わる。

     opts.rebuild … リグを組み直す(酒場へ戻ったとき)。false はセーブから
                    入り直すときで、この直後に finishEnteringGame が組む
     opts.announce … 加入の一幕を出してよいか(死亡で戻ったときは false)。
                    出すのは前へ進んだ交代のときだけ ―― 道の途中で撤退・
                    全滅して影の旅人から盗賊へ戻るのは「戻るだけ」 */
  function advanceChapter1Cast(opts){
    opts = opts || {};
    if(state.testMode) return false;          // テストモードの構成は進行に触らせない
    const cast = chapter1CastNow();
    if(!shouldSwitchCast(selectedClass, cast)) {
      state.guestClassKey = chapter1GuestKey();   // 支援だけ変わる場合もある
      return false;
    }
    const prevClass = selectedClass;
    const forward = isForwardSwitch(prevClass, cast.classKey, CHAPTER_CAST);
    /* 帰還と交代の一幕(CH1-EXP X-5、DEC-006 EX-1 = A・(2))。シナリオをクリアして
       前へ進む交代は、暗転の最中に操作キャラクターを入れ替えない ―― 帰ってきた
       主人公のまま酒場に立たせ、帰還の会話 → 次の主人公の登場 → 交代の会話の
       あとで入れ替える(finishChapter1Switch)。ここでは予約するだけ。
       顔ぶれ(支援)もそのまま。進行は scenarioClears から導くので、この間に
       セーブされても、次に入れば交代は済む(一幕だけが出ない。今までと同じ) */
    if(opts.rebuild && forward && opts.announce !== false && CHAPTER_CAST[castIndexFor(cast.classKey)]){
      queueChapter1JoinScene(prevClass, cast.classKey, cast);
      return true;
    }
    if(!switchProtagonist(cast, opts.rebuild)) return false;
    state.guestClassKey = chapter1GuestKey();
    if(opts.rebuild){
      syncAlliesToState();
      refreshTouchControls();
      refreshRetiredCastFigures();   // 全滅で道から戻ったとき等。支援から外れた人の姿(X-5)
    }
    refreshHudName();
    return true;
  }

  /* 古いセーブを Chapter 1 の今の仕様へ寄せる(WORK 12.1)。

     セーブ自体は壊さない(レベル・経験値・振り分けなどの値は残る。本編では
     使われないだけ ―― recomputeStats / legacyGrowth)。ここで直すのは、
     残っていると本編の見た目や操作が仕様と食い違うものだけ:
       ・上位職(state.job) … Chapter 1 では転身しない
       ・装備中の武器 … 今の主人公が扱えない武器種なら、その主人公の武器へ
     テストモードは開発用なので触らない */
  function normalizeChapter1Load(){
    /* テストモードは、ここで初めて state.testMode が立つ(finishEnteringGame)。
       beginTestMode が先に計算したステータスは「本編扱い(レベル成長なし)」の
       ままなので、指定したレベルの値で計算し直す(WORK 12.1 で E2E の
       mansion-butler が発見: Lv.50 のはずが基礎値で戦っていた) */
    if(state.testMode){
      recomputeStats();
      state.hp = state.maxHp; state.mp = state.maxMp;
      return;
    }
    state.job = null;
    const w = state.equipped && state.equipped.weapon;
    if(!w || !canEquipItem(w)){
      const keepUpper = state.equipped.upper, keepLower = state.equipped.lower;
      grantStarterGear();
      ['upper','lower'].forEach(slot=>{
        const keep = slot === 'upper' ? keepUpper : keepLower;
        if(!keep) return;
        const fresh = state.equipped[slot];
        state.equipped[slot] = keep;
        const i = state.equipmentInventory.indexOf(fresh);
        if(i >= 0) state.equipmentInventory.splice(i, 1);
      });
    }
    state.usingAltWeapon = false;
    recomputeStats();
  }

  /* 加入の一幕の順番待ち(WORK 12.1)。

     正しい順序:
       returnToTown → 酒場のワールド構築 → プレイヤー配置 → HUD →
       (暗転が明けて、酒場が実際に描かれる) → 交代の会話

     暗転(screen-fade)が外れ、酒場が数フレーム描かれてから始める。
     時間では待たない ―― 低FPSでも、画面に酒場が出た次の瞬間に会話が出る */
  let pendingJoinScene = null;
  /* 鍛冶士との再会が、まだ済んでいない(洋館から帰った夜。剣士の場面) */
  function smithGreetingPending(){ return !!state.smithJoined && !state.smithGreeted; }
  /* 洋館の後の交代の一幕が、鍛冶士との再会を待っている間。出撃(店主)を止める */
  function chapter1SortieHeld(){
    return !!pendingJoinScene && pendingJoinScene.nextKey === 'mage' && smithGreetingPending();
  }
  function queueChapter1JoinScene(prevKey, nextKey, cast){
    pendingJoinScene = {prevKey, nextKey, cast: cast || null, frames: 0};
  }
  function updatePendingJoinScene(){
    if(!pendingJoinScene) return;
    const fade = document.getElementById('screen-fade');
    const ctx = {
      pending: true, started: state.started, paused: state.paused,
      dialogueActive: state.dialogueActive, world: currentWorldKey,
      fading: (typeof fadeBusy !== 'undefined' && fadeBusy) || !!(fade && fade.classList.contains('on')),
      /* 洋館の後は、帰ってきた剣士が鍛冶士の前まで行って話す(既存の再会)のが先。
         再会は本人が鍛冶士に近づくと始まる(CAMERA-001)ので、済むまで交代の一幕を待たせる(X-5)。
         待っている間は出撃させない(chapter1SortieHeld) */
      blocked: chapter1SortieHeld(),
    };
    // 酒場が見えている間だけ数える(暗転中・会話中のフレームは数えない)
    if(ctx.started && !ctx.paused && !ctx.dialogueActive && ctx.world === 'tavern' && !ctx.fading && !ctx.blocked) pendingJoinScene.frames++;
    ctx.framesShown = pendingJoinScene.frames;
    if(!joinSceneReady(ctx)) return;
    const j = pendingJoinScene;
    pendingJoinScene = null;
    playChapter1ReturnScene(j);
  }

  /* 主人公を cast の顔ぶれへ持ち替える(酒場の交代と、道の出会いで共用)。

     レベル・所持金・スフィア・インベントリ・防具は引き継ぐ ―― 原案の
     「主人公と一緒に育っていく」に合わせてある。持ち替えるのは
     クラスと武器、それに Skill 1 の選択だけ。 */
  function switchProtagonist(cast, rebuild){
    const stage = castIndexFor(cast.classKey);
    if(!stage || !applyChapterCast(stage)) return false;   // 表に無いクラスへはすり替えない
    /* 名前・性別・性格も新しい主人公のものへ。applyChapterCast が書くのは
       selectedClass 系の共有変数だけで、会話や HUD が読む state 側は
       beginGame/applySaveData でしか写されない ―― WORK 10 ではここが
       抜けていて、交代後も会話の話者名が前の主人公のままだった */
    state.gender = selectedGender;
    state.name = playerName || '名もなき冒険者';
    state.personality = selectedPersonality;
    /* 上位職(#9)は「その人」のもの。前の主人公が転身していても、
       次の主人公へは持ち越さない(持ち越すと、次の主人公がレベル50に
       なっても state.job が埋まっていて転身イベントが起きない) */
    const uj = upperJobFor(selectedClass);
    if(state.job && !(uj && uj.key === state.job)) state.job = null;

    /* 見た目とステータスを差し替える。

       rebuild:
         true  … 酒場で交代したとき・道の出会い。ここでリグを組み直す
         false … セーブから入り直したとき。この直後に
                 finishEnteringGame が同じ手順で組むので、ここでは
                 クラスと装備だけ決めておく(buildPlayer は
                 共有変数を書くので、二度呼ばない) */
    state.usingAltWeapon = false;
    recomputeStats();                 // ここで state.classDef が新しいクラスになる
    if(rebuild){
      if(player){ detachCostume(player); scene.remove(player); }
      playerMixerParts = {};
      player = buildPlayer(state.classDef, selectedGender);
      if(state.job) applyJobPromotionVisual();
    }
    /* 新しい主人公の得物へ持ち替える。武器はクラス固有なので必ず差し替える
       ――が、**防具はそのまま引き継ぐ**。前の主人公が拾った胸当てを
       「擦り切れた〜」へ戻してしまうのは、レベルも所持品も引き継ぐという
       この交代の考え方に合わない。前の武器は持ち物には残る(捨てない) */
    const keepUpper = state.equipped.upper, keepLower = state.equipped.lower;
    grantStarterGear();
    ['upper','lower'].forEach(slot=>{
      const keep = slot === 'upper' ? keepUpper : keepLower;
      if(!keep) return;
      const fresh = state.equipped[slot];
      state.equipped[slot] = keep;
      // 使わなかった初期防具は持ち物にも残さない(交代のたびに増えていく)
      const i = state.equipmentInventory.indexOf(fresh);
      if(i >= 0) state.equipmentInventory.splice(i, 1);
    });
    recomputeStats();
    state.hp = state.maxHp; state.mp = state.maxMp;
    /* Skill 1 はクラスごとの正式な技へ(WORK 12.1)。以前は全職共通で
       'retreat' に戻していたため、魔法使いが幻影歩法ではなく「退避の魔陣」を
       持って宵待ちの村へ出ていた(core/chapter1-rules.js の defaultSkill1For) */
    state.skillChoice = defaultSkill1For(selectedClass);
    updateSkillButtonIcon();
    /* Skill 2 は「その人」がシナリオの中盤で閃くもの(全体基本仕様)。
       前の主人公の閃き(洋館で剣士が閃いた崩し斬り)を次の主人公へ
       持ち越さない ―― 魔法使いは宵待ちの村の中で「観測の灯」を閃く */
    state.learnedSkill2 = false;
    state.skillCD = 0; state.skill2CD = 0;
    /* 上位職は Chapter 1 では使わない(WORK 12.1)。転身の状態も持ち越さない */
    if(!legacyGrowth()) state.job = null;
    /* 鍛冶士との再会(洋館から帰った夜)は剣士の場面。交代したあとの主人公に
       再会の会話をさせない(WORK 12.1)。鍛冶士は酒場に残る */
    if(state.smithJoined) state.smithGreeted = true;
    resetWeaponState(state.weapon);
    // 交代の一幕(会話)の間も、HUD が前の主人公のままにならないように(UI-002-D WI-D1)
    syncHudDisplay();
    return true;
  }
  function castIndexFor(classKey){
    for(let i = 1; i < CHAPTER_CAST.length; i++){
      if(CHAPTER_CAST[i] && CHAPTER_CAST[i].classKey === classKey) return i;
    }
    return 0;
  }

  /* 道の出会いの一幕から呼ぶ(14-dungeon-road.js)。
     表の5段目(影の旅人＋盗賊)へ持ち替えて、支援AIも組み直す。
     進行(scenarioClears)には触らない ―― 道を終えるまでに撤退・全滅
     すれば、酒場で盗賊＋弓師へ戻り、道はもう一度最初から */
  function meetChapter1Protagonist(stage){
    const cast = castAfterMeeting(stage, CHAPTER_CAST);
    if(!cast || !switchProtagonist(cast, true)) return false;
    state.guestClassKey = (cast.guestClassKey && CLASSES[cast.guestClassKey]) ? cast.guestClassKey : null;
    syncAlliesToState();
    refreshTouchControls();
    return true;
  }

  /* 帰還と交代の一幕(CH1-EXP X-5、DEC-006 EX-1 = A・(2))。長いイベントにはしない
     (仕様 §11)。順番:

       (洋館の後) 鍛冶士との再会 … 酒場の近接イベントが先に済ませている
       帰還の会話        … CHAPTER1_RETURN_LINES(行がある遷移だけ)
       次の主人公の登場   … 姿(buildCastFigure)が帰ってきた主人公の前まで歩み寄る
       交代の会話        … CHAPTER1_JOIN_LINES
       切り替え          … 会話を閉じてから(finishChapter1Switch)

     会話の送りは今までの会話と同じ(タップ/クリック/ゲームパッド)。 */
  let chapter1Switch = null;   // 進行中の一幕 {prevKey, nextKey, cast, figure}
  function playChapter1ReturnScene(j){
    const prev = CLASSES[j.prevKey], next = CLASSES[j.nextKey];
    if(!next || !j.cast){
      // 表に無い交代は一幕を出さず、今までどおりその場で入れ替える
      if(j.cast) switchNow(j.cast);
      return;
    }
    chapter1Switch = {prevKey: j.prevKey, nextKey: j.nextKey, cast: j.cast, figure: null};
    const ret = CHAPTER1_RETURN_LINES[j.nextKey];
    if(!ret){ playChapter1Arrival(); return; }
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'chapter1Return';
    state.dialogueLines = ret(prev ? prev.name : '');
    state.dialogueIndex = 0;
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  }
  // 帰還の会話を閉じたら(12-progression-ui.js advanceDialogue)
  function onChapter1ReturnTalkClosed(){ playChapter1Arrival(); }

  /* 次の主人公の登場。カウンターの脇から、帰ってきた主人公の前まで歩いてくる。
     歩く間も操作は返さない(演出)。姿は酒場のワールドの物として登録するので、
     出撃で酒場を畳めば一緒に消える */
  const JOIN_FIGURE_FROM = {x: 2.2, z: 17.2};
  const JOIN_FIGURE_SPEED = 2.4;   // m/s
  let joinFigureWalk = null;       // {fig, from, to, t, dur}
  function playChapter1Arrival(){
    const sw = chapter1Switch;
    if(!sw) return;
    const next = CLASSES[sw.nextKey];
    spawnLog(`${next.icon} ${next.name}が酒場にいる`);
    sfx('chime');
    const fig = buildCastFigure(sw.nextKey);
    fig.position.set(JOIN_FIGURE_FROM.x, 0, JOIN_FIGURE_FROM.z);
    scene.add(fig);
    if(Array.isArray(currentWorldObjects)) currentWorldObjects.push(fig);
    sw.figure = fig;
    // 帰ってきた主人公の 1.5m 手前(歩いてくる側)で止まる
    const dx = JOIN_FIGURE_FROM.x - state.pos.x, dz = JOIN_FIGURE_FROM.z - state.pos.z;
    const d = Math.max(0.001, Math.hypot(dx, dz));
    const stop = Math.min(1.5, d);
    const to = {x: state.pos.x + dx / d * stop, z: state.pos.z + dz / d * stop};
    const dist = Math.hypot(to.x - JOIN_FIGURE_FROM.x, to.z - JOIN_FIGURE_FROM.z);
    const dur = dist / JOIN_FIGURE_SPEED;
    joinFigureWalk = {fig, from: {...JOIN_FIGURE_FROM}, to, t: 0, dur};
    fig.rotation.y = Math.atan2(to.x - JOIN_FIGURE_FROM.x, to.z - JOIN_FIGURE_FROM.z);
    const faceFig = Math.atan2(to.x - state.pos.x, to.z - state.pos.z);
    playCutscene([
      /* 帰ってきた主人公が、歩いてくる人のほうへ顔を向ける。歩いてくる人(物語の演出なので維持)は
         カメラの視線誘導で見せる(CAMERA-001。交代の会話の間も見せたまま。自動カメラ OFF では動かない) */
      {t:0.2, run:()=>{
        cutsceneTurnTo(faceFig, 0.5);
        sceneCamShot((to.x + state.pos.x)/2, (to.z + state.pos.z)/2, Math.max(1.2, dur) + 0.4, {height:7, dist:7, holdDialogue:true});
      }},
      // 歩み寄るのを待ってから、交代の会話
      {t:Math.max(0.3, dur), run:()=>{
        if(joinFigureWalk){ finishJoinFigureWalk(); }
        if(sw.figure) sw.figure.rotation.y = Math.atan2(state.pos.x - to.x, state.pos.z - to.z);
        openChapter1JoinTalk();
      }},
    ]);
  }
  function finishJoinFigureWalk(){
    const w = joinFigureWalk;
    if(!w) return;
    w.fig.position.set(w.to.x, 0, w.to.z);
    joinFigureWalk = null;
  }
  /* 酒場 BGM の加入段階(MUSIC-BGM-TAVERN-002、core/tavern-bgm.js)。
     buildWorld('tavern') がこの段階で鳴らし始め、酒場にいる間は毎フレーム見直す ――
     交代の会話を閉じて主人公が替わった瞬間・第一章の最後の会話を閉じた瞬間に、次の段へ
     同じ位置からクロスフェードする(audio.js setBgmVariant。同じ段なら何もしない)。
     セーブ・ロードでは、ロードした進行と主人公から同じ式で決まる。
     テストモードは進行を持たない(scenarioClears が空)ので、今までどおり完成版 */
  /* 確認用: 酒場 BGM の段階を手で替える(?dev=1 の設定タブの「BGM 段階(確認用)」。MUSIC-BGM-REGRESSION-001)。
     null = 自動(進行から決める)。セーブしない。シナリオをクリアせずに段階の切り替え(同じ位置からの
     2 秒のクロスフェード)とタイトルでの停止を実機で確かめるため。本番の判定には触れない */
  let bgmStageOverride = null;
  const BGM_STAGE_LABELS = { swordsman:'剣士', mage:'魔法使い', archer:'弓師', thief:'盗賊', shadow:'影の旅人', complete:'完成版' };
  function bgmVariantForWorld(key){
    if(key !== 'tavern') return undefined;
    if(DEV_UI && bgmStageOverride) return bgmStageOverride;
    if(state.testMode) return 'complete';
    return tavernBgmStage({
      clears: state.scenarioClears, classKey: selectedClass, cast: CHAPTER_CAST,
      finaleActive: roadPendingFinale || state.dialogueKind === 'chapter1Finale',
    });
  }
  function updateTavernBgmStage(){
    if(currentWorldKey !== 'tavern') return;
    setBgmVariant('tavern', bgmVariantForWorld('tavern'));
  }

  // 毎フレーム(14-hud-boot.js の操作中・演出中の両方から)。他の場面では即 return
  function updateChapter1JoinFigure(dt){
    const w = joinFigureWalk;
    if(!w) return;
    w.t = Math.min(w.dur, w.t + dt);
    const k = w.dur > 0 ? w.t / w.dur : 1;
    w.fig.position.set(w.from.x + (w.to.x - w.from.x) * k,
                       Math.abs(Math.sin(w.t * 8)) * 0.04,   // 歩く上下動(支援 AI と同じ程度)
                       w.from.z + (w.to.z - w.from.z) * k);
    if(k >= 1) finishJoinFigureWalk();
  }

  function openChapter1JoinTalk(){
    const sw = chapter1Switch;
    if(!sw) return;
    const prev = CLASSES[sw.prevKey];
    const lines = CHAPTER1_JOIN_LINES[sw.nextKey];
    if(!lines){ finishChapter1Switch(); return; }
    state.dialogueActive = true;
    state.dialogueBoss = null;
    // 'town' だと会話の終わりに出撃(pendingScenario)を拾いに行くので、専用の種類にする
    state.dialogueKind = 'chapter1Join';
    state.dialogueLines = lines(prev ? prev.name : '');
    state.dialogueIndex = 0;
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  }
  // 交代の会話を閉じたら(12-progression-ui.js advanceDialogue)
  function onChapter1JoinTalkClosed(){ finishChapter1Switch(); }

  /* 会話の後で操作キャラクターを切り替える。短い暗転の間に:
       次の主人公 … 歩み寄った姿の位置に、操作キャラクターとして立つ(姿は消す)
       前の主人公 … 支援 AI として、今まで立っていた位置に残る
       支援から外れた人 … 別の卓のそばへ(refreshRetiredCastFigures)
     進行・装備・Skill の持ち替えは今までどおり switchProtagonist が行う */
  function finishChapter1Switch(){
    const sw = chapter1Switch;
    if(!sw) return;
    fadeTransition(()=>{
      // 暗転の間にタイトルへ戻った(または酒場を離れた)ら何もしない。進行は scenarioClears
      // から導くので、次に入れば交代は済んでいる
      if(!state.started || currentWorldKey !== 'tavern'){ chapter1Switch = null; joinFigureWalk = null; return; }
      const prevPos = {x: state.pos.x, z: state.pos.z, facing: state.facing};
      const fig = sw.figure;
      const at = fig ? {x: fig.position.x, z: fig.position.z, ry: fig.rotation.y} : null;
      chapter1Switch = null;
      if(fig){ scene.remove(fig); }
      joinFigureWalk = null;
      if(!switchNow(sw.cast)) return;
      if(at){
        state.pos.set(at.x, 0, at.z);
        state.facing = at.ry;
        if(player){ player.position.copy(state.pos); player.rotation.y = state.facing; }
      }
      // 前の主人公(いまの支援)は、さっきまで立っていた位置に
      if(guestCompanion && guestCompanion.pos){
        guestCompanion.pos.set(prevPos.x, 0, prevPos.z);
        guestCompanion.group.position.set(prevPos.x, 0, prevPos.z);
        guestCompanion.group.rotation.y = prevPos.facing;
      }
      camera.position.copy(state.pos).add(getCamOffset());
      saveGame();
    });
  }
  // その場で入れ替える(顔ぶれ・HUD・支援・元主人公の姿まで)
  function switchNow(cast){
    if(!switchProtagonist(cast, true)) return false;
    state.guestClassKey = chapter1GuestKey();
    syncAlliesToState();
    refreshTouchControls();
    refreshRetiredCastFigures();
    refreshHudName();
    return true;
  }

  /* 支援から外れた元主人公(DEC-006 EX-1 の (2))。酒場の卓B のそばに立たせる。
     会話は無い。道を終えた後は、既存の buildChapter1TavernTrace が隅の卓に3人を
     立たせるので出さない(core/chapter1-rules.js retiredCastKeys)。
     テストモードの酒場には出さない */
  const RETIRED_CAST_SPOTS = [
    {x: 6.6, z: 16.4}, {x: 3.5, z: 16.6}, {x: 5.0, z: 13.2},   // 卓B の椅子(半径 1.45)を避ける
  ];
  let retiredCastFigures = [];
  // building: buildTavern の中から呼ぶとき(currentWorldKey はまだ 'tavern' になっていない。disposeWorld が null にしている)
  function refreshRetiredCastFigures(building){
    retiredCastFigures.forEach(f=> scene.remove(f));
    retiredCastFigures = [];
    if(!(building || currentWorldKey === 'tavern') || state.testMode) return;
    const keys = retiredCastKeys(selectedClass, state.guestClassKey, CHAPTER_CAST, scenarioClears('road') > 0);
    keys.forEach((key, i)=>{
      const spot = RETIRED_CAST_SPOTS[i % RETIRED_CAST_SPOTS.length];
      const f = buildCastFigure(key);
      f.position.set(spot.x, 0, spot.z);
      f.rotation.y = Math.atan2(5 - spot.x, 15 - spot.z);   // 卓B(5, 15)のほうを向く
      scene.add(f);
      // 酒場を建てている最中なら、ワールドの差分として自動で登録される
      if(!building && Array.isArray(currentWorldObjects)) currentWorldObjects.push(f);
      retiredCastFigures.push(f);
    });
  }

  /* 幽霊船から酒場へ帰った時の会話(GHOSTSHIP-REBUILD-003)。「帰れない」船から、帰ってこられた。
     弓師の「……ただいま、戻りました。」を真ん中に、魔法使いが振り返り、主人が迎える。短く、余韻だけ。
     本編では帰還の会話(下の CHAPTER1_RETURN_LINES)として、テストモード(交代の一幕が無い)では
     脱出の直後に同じ行を出す(14-dungeon-ghostship.js gsPlayHomecoming) */
  const GHOSTSHIP_HOMECOMING_LINES = (archerName)=> [
    {name:'酒場の主人', text:'一人、二人。よし、数は合ってるな。'},
    {name:archerName || '弓師', text:'……ただいま、戻りました。'},
    {name:'酒場の主人', text:'おう。飯は、お前さんの皿でいいか。'},
    {name:archerName || '弓師', text:'私の?'},
    {name:'酒場の主人', text:'出る前に使った、縁の欠けたやつだ。ほかの奴には出しとらん。'},
    {name:'魔法使い', text:'……よかったですね。'},
    {name:'酒場の主人', text:'その角灯は、棚に置いていけ。もう、点けて待たなくていい灯だ。'},
  ];

  /* 帰還の会話(CH1-EXP X-5、DEC-006 で採用した4行)。帰ってきた主人公と酒場の主人。
     洋館の後は、鍛冶士との再会がこの役をする(行は持たない) */
  const CHAPTER1_RETURN_LINES = {
    // 宵待ちの村から帰る(魔法使い)。次は弓師
    archer: (prevName)=> [
      {name:'酒場の主人', text:'戻ったか。湖の、ええと……どこだったかな。'},
      {name:prevName, text:'宵待ちの村です。木札を拾いました。字は消えていたので、裏に書いておきます。'}
    ],
    /* 幽霊船から帰る(弓師)。次は盗賊。帰る場所が無いと言っていた弓師が、
       酒場へ「ただいま」と戻る(GHOSTSHIP-REBUILD-002、E-1 = 案 A)。
       船と時計塔は結ばない ―― 船長からの頼みごとは無い */
    rogue: (prevName)=> GHOSTSHIP_HOMECOMING_LINES(prevName),
  };

  /* 交代の台詞。どれも3往復まで ―― 説明しない(第一章の物語で足す行は
     docs/CHAPTER1_STORY.md §4 のとおり。向かう理由を一言ずつ置くだけ)。
     「次はあなたが行く」とも言わせない(行き先は酒場の主人が出す) */
  const CHAPTER1_JOIN_LINES = {
    mage: (prevName)=> [
      {name:'酒場の主人', text:'そこの嬢ちゃんが、湖の村のことを三度も聞きに来てな。'},
      {name:'魔法使い', text:'二度です。三度目は、聞き方を変えました。'},
      {name:prevName, text:'泳げるのか。'},
      {name:'魔法使い', text:'泳ぎません。水には入らない予定なので。'},
      {name:prevName, text:'なら、足元は俺が見る。'}
    ],
    /* 幽霊船へ(docs/CHAPTER1_STORY.md §4-1)。噂を持ち込むのは弓師、
       もう一度確かめたいのは魔法使い。剣士は酒場に残り、村で自分が
       していたことを返す */
    archer: (prevName)=> [
      {name:'酒場の主人', text:'霧の港で船が見つかったそうだ。乗員は、ひとりも。'},
      {name:'弓師', text:'灯は点きます。三晩見て、三晩とも、同じ頃に。'},
      {name:prevName, text:'無人の船に、ですか。'},
      {name:'弓師', text:'ええ。だから、近くで見てきます。'},
      {name:prevName, text:'私も行きます。見るだけ、ですよね。'},
      {name:'剣士', text:'見るだけで済んだことが、あったか。'},
      {name:prevName, text:'……ありません。'}
    ],
    /* 時計塔へ(docs/CHAPTER1_STORY.md §4-3)。向かう理由は、塔の管理人が七日戻らない
       という噂だけ(GHOSTSHIP-REBUILD-002、E-1 = 案 A)。船で「待つ人・帰れない人」を
       見てきた弓師が、待っている人のいる塔へ向かう。幽霊船と塔は結ばない */
    rogue: (prevName)=> [
      {name:'酒場の主人', text:'塔の管理人が、七日戻らないそうだ。鐘も、止まったままでな。'},
      {name:prevName, text:'七日分の食べ物は、持って上がったんですか。'},
      {name:'酒場の主人', text:'いや。弁当ひとつだ。'},
      {name:'盗賊', text:'なら急ぎだな。開いてる窓なら、三つ知ってる。'},
      {name:prevName, text:'……どうして、知っているんですか。'},
      {name:'盗賊', text:'眺めがいいんだよ、あの塔は。'}
    ],
  };

  /* Scenario Test Mode の開始地点へ運ぶ(WORK 4)。テストモード以外からは
     呼ばれない ―― 通常プレイの進行・セーブ・UIには一切現れない。
     座標だけを動かし、味方の再配置とカメラの置き直しは既存の関数に任せる */
  function teleportTestModeTo(wp){
    if(!state.testMode || !state.started) return;
    /* 第一章の幽霊船(GHOSTSHIP-REBUILD-002)は部屋の構造が違う。地点を引き直し、
       帰還不能の後の地点なら、その段階へ進めてから運ぶ(テストモードだけ) */
    if(currentWorldKey === 'ghostship') wp = gsTestWaypoint(wp);
    if(!wp) return;
    // 上の階の地点は y(床の高さ)を持つ(時計塔の最上階など。TEST-CHAPTER-SELECT-001)
    state.pos.set(wp.x, wp.y || 0, wp.z);
    state.vel.set(0,0,0);
    state.yVel = 0; state.grounded = true;
    // 道(新)の「加入後」の開始地点: 一幕なしで正規の加入処理(R3-N-FIX-01。テストモードだけ)
    if(wp.road2Join && currentWorldKey === 'road2') road2ForceJoin();
    // 階段の移動(stairMoveTo)と同じく、落下の時計と「最後に立っていた所」を着いた場所に置き直す
    voidT = 0; lastSolid = state.pos.clone();
    if(state.safePos) state.safePos.copy(state.pos);
    /* 運ぶ前に持っていた戦闘の残りを落とす(WORK 5)。前の場所に置いた
       幻影・飛んでいる網・直前の一撃の記録・足取りが残っていると、
       着いた瞬間に「誰もいない場所から網が落ちてくる」ようなことが起きる。
       進行フラグ・敵・イベント登録には触らない ―― 消すのは一時状態だけ */
    clearPhantomDecoys();
    clearWandererEchoes();   // 影の旅人の影の追撃・残像(WANDERER-RENEWAL-001)
    clearMemoryNets();
    clearKeeperEchoes();
    clearBossPhaseBursts();
    state.attackSnapshot = null;
    if(state.posHistory) state.posHistory.length = 0;
    repositionAlliesToPlayer();
    camera.position.copy(state.pos).add(getCamOffset());
    spawnLog(`🛠 ${wp.name} から開始`);
  }

  // テストモード(2026-08-31)のスポーン地点。トレーニング空間はタヴァン
  // とは無関係の座標(x>400、14-training-ground.js参照)にあるため、
  // カカシの並び(x:455〜463, z:0付近)を正面に見る位置から始める
  const TESTMODE_SPAWN = {x:455, z:-14, camYaw:Math.PI};

  /* Shared tail for both beginGame() and continueGame(): reset combat-
     transient state, drop the player in the tavern, and show the HUD.
     Everything that differs between "brand new character" and "resume a
     save" (level, gear, inventory, ...) is already written onto `state`
     and the character-creation module vars before this runs.

     opts.world: どのワールドへ入るか('tavern'既定、テストモードは
     'training')。位置・カメラ向きはワールドごとに異なるため、下の
     2箇所(仮位置→buildWorld→実位置)ともopts.worldで分岐している */
  function finishEnteringGame(opts){
    opts = opts || {};
    const world = opts.world || 'tavern';
    pendingJoinScene = null;   // タイトルへ戻る前の順番待ちを持ち越さない
    cancelVictoryFace();       // 勝利の顔の寄りの待ちも持ち越さない(22-warrior-face.js)
    chapter1Switch = null; joinFigureWalk = null; retiredCastFigures = [];   // 帰還と交代の一幕(X-5)
    // state.testModeを立てる唯一の場所(下ろすのはここと returnToTitle()〔10-input.js、
    // TEST-CHAPTER-SELECT-001〕。14-training-ground.js の結果画面のプレビューは描く間だけ外して戻す)。beginGame()/continueGame()
    // (world==='tavern')経由なら必ずfalseに戻るので、テストモードを
    // 経由した後で本当のセーブへ戻ってもsaveGame()が黙って止まったまま
    // にはならない(09-save-load.js参照)
    state.testMode = (world==='training');
    const spawn = world==='training' ? TESTMODE_SPAWN : {x:0, z:10, camYaw:Math.PI*0.75};
    state.pos.set(spawn.x, 0, spawn.z);
    state.vel.set(0,0,0);
    state.yVel = 0; state.grounded = true;
    state.facing = 0;
    state.camYaw = spawn.camYaw; // southeast in town, per fixed per-scenario camera directions
    camera.position.copy(state.pos).add(getCamOffset());
    state.dodgeCD = 0; state.attackCD = 0; state.dodging=false; state.invulnerable=false;
    /* ロード直後は必ず収納状態から(仕様 20)。セーブに武器の状態は
       入っていないので、前回どこで終わったかに関わらず、酒場へは
       武器を背負って現れる */
    state.combatStanceT = 0; resetWeaponState(state.weapon);
    state.perfectDodgeWindowT = 0; state.perfectDodgeCD = 0; state.braceCounterT = 0;
    state.barrierActive = false; state.barrierT = 0; state.barrierParryCD = 0;
    state.paralyzed=false; state.paralyzeT=0; state.paralyzeInvulnT=0;
    state.ultGauge = 0; state.ultLockT = 0; state.ultBurst = null; state.pendingUlt = null;
    state.stamina = state.maxStamina; state.staminaRegenDelayT = 0;
    state.dialogueActive = false; state.dialogueBoss = null;
    ['potion','mppotion'].forEach(k=>{
      const chip = document.getElementById('loot-'+k); if(chip) chip.textContent = String(state.inventory[k]||0);
    });

    projectiles.forEach(p=>scene.remove(p.mesh)); projectiles = [];
    itemDrops.forEach(d=>scene.remove(d.mesh)); itemDrops = [];
    /* A new character starts in town, not partway through somebody else's
       run. state.sortied gates the bartender - it is set on launching a
       scenario and only ever cleared by returnToTown(), so a character
       created after quitting to the title from a dungeon inherited it and
       could never talk to the keeper. The smith has no such gate, which is
       why only the keeper went quiet. */
    state.sortied = false;
    state.scenarioKey = null;
    state.hasBossKey = false;
    state.routePath = [];
    state.routeNode = null;
    state.bossMods = [];
    state.chandelierUsed = false;
    state.lastDefeatedBossKey = null;

    // beginGame()/continueGame() both reach here directly from a button
    // click, so this is the earliest point that's reliably a user gesture -
    // unlock audio here rather than waiting for the player's first attack/
    // dodge/potion, otherwise buildWorld() below starts the world's BGM on
    // a still-suspended AudioContext and it never becomes audible until
    // one of those later actions happens to fire.
    resumeAudio();
    /* 続きから入った場合、セーブに残っているクラスは「その時に操作して
       いた主人公」だが、正しい主人公は進行(scenarioClears)から決まる
       (WORK 10)。リグを組む前にここで合わせておく ―― 交代の一幕は
       酒場へ戻った時のものなので、ここでは出さない */
    advanceChapter1Cast({rebuild:false});
    normalizeChapter1Load();
    currentWorldKey = null; // force a full rebuild even if we're already nominally in the tavern
    buildWorld(world);

    if(player){ detachCostume(player); scene.remove(player); }
    playerMixerParts = {};
    player = buildPlayer(state.classDef, selectedGender);
    if(state.job) applyJobPromotionVisual();   // 上位ジョブ(#9)転身済みなら見た目を再度乗せる

    document.getElementById('title-screen').style.display = 'none';
    document.getElementById('hud').classList.add('active');
    document.getElementById('menu-overlay').classList.remove('active');

    state.started = true;      // the pad derives from this, so set it first
    audioGameStarted();        // このページが音の持ち主(他のページの BGM を止める。T-2R-1 追加調査)
    refreshTouchControls();
    if(isTouchDevice) document.getElementById('hud-hint').style.display = 'none';
    /* Chapter 1 に無い旧成長系の HUD 表示(UI-002-A)。state.testMode は
       この関数の冒頭で確定しているので、ここで一度だけ合わせればよい。
       XP の値そのもの(state.xp)には触れない */
    applyLegacyHudVisibility();
    // 導入会話の前に HUD の中身を今の主人公へ合わせる(UI-002-D WI-D1)
    syncHudDisplay();
    // 画面の分け方(縦画面の操作パネル)は refreshTouchControls → onResize が決める

    // Put the player inside the tavern (or the training ground - see
    // TESTMODE_SPAWN above). The state default is (0,0,4), which is south
    // of the tavern's own wall at z=6 - every other route into town sets
    // this explicitly and this one did not, so a new character was
    // spawned outside the room and walled out of it.
    state.pos.set(spawn.x, 0, spawn.z);
    state.vel.set(0,0,0);
    state.yVel = 0; state.grounded = true;
    state.facing = 0;
    state.camYaw = spawn.camYaw;
    if(state.safePos) state.safePos.copy(state.pos);
    syncAlliesToState();   // COMPANION/GUEST COMPANIONをセーブの内容に合わせて再構築する

    camera.position.copy(state.pos).add(getCamOffset());
    camera.lookAt(state.pos.x, state.pos.y+0.6, state.pos.z);

    state.paused = false;      // state.started was set above, before the pad refresh
    // 酒場の到着セリフはタヴァン専用の内容なので、トレーニング空間では
    // showIntroの値に関係なく出さない
    if(world==='tavern' && opts.showIntro !== false) triggerTownIntroEvent();
    saveGame();   // テストモード中はstate.testModeによりsaveGame()自体が何もしない(09-save-load.js)
  }

  function triggerTownIntroEvent(){
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = null;
    state.dialogueLines = [
      'ようやく、噂に聞いていた街に辿り着いた。',
      '道中、老いた旅人からこんな話を聞いた。「この土地では、あまりに強い想いは、死してなお消えず、居座り続けるのだ」と。',
      'まずは酒場で情報を集めるとしよう。'
    ];
    state.dialogueIndex = 0;
    document.getElementById('dialogue-name').textContent = state.name || '';
    document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
    document.getElementById('dialogue-overlay').classList.add('active');
  }

  /* ページが裏に回ったときの音(CHARACTER-VIS-002 T-2R-1 / DEC-038 H-3)。iOS Safari は裏のタブ・
     ホーム画面のアプリの AudioContext を止めないので、別のタブで開いたゲームのタイトルに前のタブの
     BGM が重なって聞こえる。裏に回ったら(visibilitychange hidden / pagehide)音を一時停止し、戻ったら
     ゲームを始めた後だけ再開する(タイトルでは鳴らさない: DEC-015)。曲は止めないので同じ位置から続く。
     bfcache から戻ったタイトル(pageshow persisted)は念のため BGM を止める。戻ったときの resume が
     iOS で拒まれた場合は、次のタップで再開する(pointerdown)。音響の仕組み自体は変えない */
  /* 音の持ち主(T-2R-1 追加調査: iOS のアプリ内ブラウザで BGM が重なる)。
     ・このページの中では AudioContext は 1 つ、BGM は 1 系統(audio.js)。タイトルでは鳴らさない
     ・それでもタイトルで BGM が聞こえる = このページの外(前に開いた同じゲームのページ)が鳴らしている。
       アプリ内ブラウザは、閉じる・チャットへ戻るときに visibilitychange / pagehide を出さないことがある
       ので、上の対策だけでは前のページが止まらない
     そこで「同じ origin で BGM を鳴らすのは最後に操作したページ 1 つ」とする: ゲームを始めた・戻った・
     タップしたページが BroadcastChannel で claim を送り、受け取った他のページは自分の音を一時停止する
     (止められた側は、表に戻ってタップすれば claim し直して鳴る)。描画が止まった(requestAnimationFrame が
     3 秒来ない。見えないのに visibilitychange が来ない WebView)ときも一時停止し、描画が戻れば開始後だけ再開。
     この修正を含まない古いビルドのページは claim を受け取らない(iPhone の確認の手順で閉じる) */
  const AUDIO_CHANNEL_NAME = 'soulforge-audio';
  const audioInstanceId = Math.random().toString(36).slice(2, 10);   // このページの区別だけ(保存しない)
  let audioChannel = null;
  const lifeDiag = { hidden:0, visible:0, pagehide:0, pageshow:0, renderStop:0, claimsIn:0, others:0 };
  let audioSuspendedFor = null;   // 'hidden' | 'pagehide' | 'other-instance' | 'render-stopped' | null
  function claimAudio(){
    if(audioChannel) try{ audioChannel.postMessage({type:'claim', id:audioInstanceId}); }catch(e){}
  }
  function pauseAudioFor(reason){ audioSuspendedFor = reason; suspendAudio(reason); }
  let audioLastFrame = performance.now();
  /* ゲーム開始後・表のページで音を再開する唯一の入口: 一時停止の理由を消し、再開し、持ち主になる(claim)。
     描画の停止の判定も今からやり直す(裏から戻った直後に、裏にいた間の古い時刻で止めない。Review S-1) */
  function resumeIfPlaying(reason){
    if(!state.started || document.visibilityState !== 'visible') return;
    audioSuspendedFor = null;
    audioLastFrame = performance.now();
    resumeAudio(reason);
    claimAudio();
  }
  /* 操作(攻撃・回避・回復薬。キーボード・パッド・タップ)からの再開(T-2R-1 Review M-1)。ゲーム開始後は
     持ち主の調整を通す(通さないと、止められた側のページがキー操作で鳴り出して 2 ページが重なる)。
     開始前(タイトル)は今までどおり効果音のための再開だけ */
  function resumeAudioFromInput(){
    if(state.started) resumeIfPlaying('input');
    else resumeAudio();
  }
  function bindAudioLifecycle(){
    document.addEventListener('visibilitychange', ()=>{
      if(document.visibilityState === 'hidden'){ lifeDiag.hidden++; pauseAudioFor('hidden'); }
      else { lifeDiag.visible++; resumeIfPlaying('visible'); }
    });
    window.addEventListener('pagehide', ()=>{ lifeDiag.pagehide++; pauseAudioFor('pagehide'); });
    window.addEventListener('pageshow', ev=>{
      if(!ev.persisted) return;
      lifeDiag.pageshow++;
      if(!state.started) stopBgm();
      resumeIfPlaying('pageshow');
    });
    document.addEventListener('pointerdown', ()=> resumeIfPlaying('tap'), {passive:true});
    // 他のページ(同じ origin)との持ち主の調整
    if(typeof BroadcastChannel === 'function'){
      try{ audioChannel = new BroadcastChannel(AUDIO_CHANNEL_NAME); }catch(e){ audioChannel = null; }
    }
    if(audioChannel){
      const pongs = new Set();
      audioChannel.onmessage = ev=>{
        const m = ev.data || {};
        if(!m.id || m.id === audioInstanceId) return;
        if(m.type === 'claim'){ lifeDiag.claimsIn++; pauseAudioFor('other-instance'); }
        else if(m.type === 'ping') try{ audioChannel.postMessage({type:'pong', id:audioInstanceId, to:m.id}); }catch(e){}
        else if(m.type === 'pong' && m.to === audioInstanceId) pongs.add(m.id);
      };
      // 生きている他のページの数(診断の表示用。2 秒ごと)
      if(DEV_UI) setInterval(()=>{
        lifeDiag.others = pongs.size; pongs.clear();
        try{ audioChannel.postMessage({type:'ping', id:audioInstanceId}); }catch(e){}
      }, 2000);
    }
    // 描画が止まったら一時停止(見えなくなったのに visibilitychange が来ない WebView)
    let lastTick = performance.now();
    const RENDER_STALL_MS = 3000;
    setInterval(()=>{
      const now = performance.now();
      const blocked = now - lastTick > RENDER_STALL_MS;   // この間隔自体が遅れた = 重い処理でスレッドが詰まっただけ
      lastTick = now;
      requestAnimationFrame(()=>{
        audioLastFrame = performance.now();
        if(audioSuspendedFor === 'render-stopped') resumeIfPlaying('render');
      });
      if(!blocked && state.started && audioSuspendedFor == null && now - audioLastFrame > RENDER_STALL_MS){
        lifeDiag.renderStop++;
        pauseAudioFor('render-stopped');
      }
    }, 1000);
  }
  /* 開始(beginGame / continueGame の state.started = true の直後)に呼ぶ: このページが持ち主になる */
  function audioGameStarted(){ audioSuspendedFor = null; audioLastFrame = performance.now(); claimAudio(); }
  function uaKind(){
    // 実行環境の大まかな区別だけ(userAgent そのものは出さない・保存しない)。
    // SFSafariViewController は Safari と区別できない
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if(!ios) return /Chrome\//.test(ua) ? 'chromium' : 'other';
    if(/CriOS|FxiOS|EdgiOS/.test(ua)) return 'ios-other-browser';
    return /Safari\//.test(ua) ? 'ios-safari' : 'ios-webview';
  }
  /* ?dev=1 の時だけ: BGM の数と音の状態を画面の左下に出す(iPhone で重複を目で確かめるため)。
     1 行目「BGM 1 tavern/complete running」。2 以上が 3 秒より長く続けば重複(切り替えの 2 秒のクロスフェード中は 2)。
     2 行目: 実行環境・表示状態・AudioContext を作った数・BGM の開始 / 停止の呼び出し数・裏 / 表 / pagehide /
     pageshow / 描画停止の回数・他のページの数(他)・受け取った claim の数・最後の音の状態の変更 */
  function startBgmDebugReadout(){
    if(!DEV_UI) return;
    const el = document.createElement('div');
    el.id = 'dev-bgm-count';
    el.style.cssText = 'position:fixed;left:calc(4px + env(safe-area-inset-left));bottom:calc(4px + env(safe-area-inset-bottom));'
      + 'z-index:9999;pointer-events:none;max-width:70vw;'
      + 'font:10px/1.3 monospace;color:#fff;background:rgba(0,0,0,.55);padding:2px 5px;border-radius:3px';
    const l1 = document.createElement('div'), l2 = document.createElement('div');
    l2.id = 'dev-audio-diag';
    el.append(l1, l2);
    document.body.appendChild(el);
    const kind = uaKind();
    const tick = ()=>{
      const i = bgmDebugInfo(), d = lifeDiag;
      l1.textContent = `BGM ${i.total} ${i.key || '-'}${i.variant ? '/' + i.variant : ''} ${i.ctx}`
        + (i.procedural ? ' proc' : '') + (i.el ? ' el' : '')
        // 戦闘・ボスの曲と、探索へ戻るまでの静けさの秒数(MUSIC-AUDIO-REBUILD-001-B)
        + (i.cue && i.cue !== 'explore' ? ` cue:${i.cue}${i.cueVariant ? '/' + i.cueVariant : ''}` : '')
        + (musicState.cue !== 'explore' && musicState.calm > 0 ? ` calm:${musicState.calm.toFixed(1)}` : '');
      l2.textContent = `${kind} ${document.visibilityState} ctx#${i.ctxCreated} play${i.playCalls} stop${i.stopCalls}`
        + ` hid${d.hidden} vis${d.visible} ph${d.pagehide} ps${d.pageshow} rs${d.renderStop}`
        + ` 他${audioChannel ? d.others : '?'} claim${d.claimsIn} ${i.last}`;
      el.style.background = (i.total > 1 || d.others > 0) ? 'rgba(170,20,20,.8)' : 'rgba(0,0,0,.55)';
    };
    tick();
    setInterval(tick, 500);
  }

  /* =========================================================
     BOOT
  ========================================================= */
  try{
    initThree(); // builds the tavern world, which spawns its own enemies/chests
    // 起動時のタイトルでもゲームの BGM は鳴らさない(MUSIC-BGM-REGRESSION-001)。酒場を組んだ buildWorld が
    // 頼んだ BGM を止める(読み込んだ音はキャッシュに残るので、入場したときすぐ鳴る)
    stopBgm();
    bindAudioLifecycle();
    startBgmDebugReadout();
    loadAndApplySettings();
    bindSettings();
    refreshContinueBanner();
    document.getElementById('boot-msg').style.display = 'none';
    document.getElementById('title-screen').style.display = 'flex';
    animate();
  }catch(err){
    document.getElementById('boot-msg').textContent = '読み込みに失敗しました: ' + err.message;
    console.error(err);
  }
