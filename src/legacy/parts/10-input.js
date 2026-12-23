// タッチ/ゲームパッド入力・オーバーレイ管理
// (10-input.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     TOUCH CONTROLS (iOS / mobile)
  ========================================================= */
  const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const touchMove = {x:0, y:0};
  const stickRaw  = {x:0, y:0, held:false};   // what the finger is actually doing
  let clearMovementInput = ()=>{};            // filled in by setupJoystick

  /* Single source of truth for the on-screen pad.

     This used to be flipped from four separate places with raw classList
     calls, and returnToTitle() added 'gamepad-min' as its way of hiding the
     pad - except the base rule for that class is display:block, and it hides
     the stick, jump and dodge while setting pointer-events:none on the
     ability buttons. Starting a second character then only added 'active'
     back on top, never clearing 'gamepad-min', so the pad came back visible
     but dead: no stick, no jump, no dodge, unresponsive ability buttons, and
     only the menu and tap-to-attack still working. Deriving both classes
     from the current state every time makes that combination unreachable. */
  function refreshTouchControls(){
    const tc = document.getElementById('touch-controls');
    if(!tc) return;
    const camL = document.getElementById('btn-cam-left');
    const camR = document.getElementById('btn-cam-right');
    // a physical controller drives movement, so the pad drops back to just
    // the ability buttons and their cooldown rings. 条件は
    // core/combat-hud-visibility.js(UI-002-D WI-D1。結果は従来と同じ)
    const mode = touchControlsMode({ started: state.started, isTouchDevice, gamepadConnected: gpIndex !== null });
    tc.classList.toggle('active', mode.active);
    tc.classList.toggle('gamepad-min', mode.gamepadMin);
    if(camL) camL.classList.toggle('active', mode.cameraButtons);
    if(camR) camR.classList.toggle('active', mode.cameraButtons);
    syncActionZoneLayout();
    syncDialogueHint();
  }
  // 会話の「続ける」の表記を入力デバイスに合わせる(UI-002-H H-D5。表記だけで、操作は変えない)
  function syncDialogueHint(){
    const el = document.querySelector('#dialogue-overlay .dialogue-next');
    if(!el) return;
    const hint = dialogueAdvanceHint({ isTouchDevice, gamepadConnected: gpIndex !== null });
    el.textContent = hint.text;
    el.dataset.input = hint.device;
  }

  /* Action Zone の表示モード(UI-002-D WI-D3。条件は core/combat-hud-visibility.js の
     actionZoneLayout)。PC(非タッチ)ではタッチ用ボタンの代わりに能力の表示を
     戦闘態勢中だけ出すため、戦闘態勢の出入りに合わせて毎フレーム(14-hud-boot.js)
     も呼ばれる。クラスは値が変わった時だけ付け替える */
  let actionZoneLayoutKey = '';
  function syncActionZoneLayout(){
    const tc = document.getElementById('touch-controls');
    if(!tc) return;
    const az = actionZoneLayout({ started: state.started, isTouchDevice, gamepadConnected: gpIndex !== null,
      inCombat: (state.combatStanceT || 0) > 0 });
    const key = `${az.layout}|${az.indicatorsVisible}|${az.keyLabels}`;
    if(key === actionZoneLayoutKey) return;
    actionZoneLayoutKey = key;
    tc.classList.toggle('pc-indicators', az.layout === 'indicators');
    document.body.classList.toggle('pc-indicators-on', az.layout === 'indicators');   // 入力の理由の通知の位置(UI-VISUAL-001。:has の無いブラウザでも効く)
    tc.classList.toggle('in-combat', az.indicatorsVisible);
    tc.classList.toggle('key-labels', az.keyLabels);
  }

  function checkOrientation(){
    const overlay = document.getElementById('rotate-overlay');
    const portrait = window.innerHeight > window.innerWidth;
    if(isTouchDevice && state.started && portrait){
      overlay.classList.add('active');
    } else {
      overlay.classList.remove('active');
    }
  }
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', ()=>setTimeout(checkOrientation,200));

  (function setupJoystick(){
    const zone = document.getElementById('joy-zone');
    const base = document.getElementById('joy-base');
    const knob = document.getElementById('joy-knob');
    const maxR = 42;
    let activeId = null, baseRect = null;

    function updateFromEvent(e){
      const cx = baseRect.left + baseRect.width/2;
      const cy = baseRect.top + baseRect.height/2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const dist = Math.sqrt(dx*dx+dy*dy);
      if(dist > maxR){ dx = dx/dist*maxR; dy = dy/dist*maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      stickRaw.x = dx/maxR; stickRaw.y = dy/maxR; stickRaw.held = true;
      touchMove.x = stickRaw.x; touchMove.y = stickRaw.y;
    }
    function reset(){
      knob.style.transform = 'translate(0px,0px)';
      touchMove.x = 0; touchMove.y = 0; activeId = null;
      stickRaw.x = 0; stickRaw.y = 0; stickRaw.held = false;
    }

    /* An overlay opening mid-stride used to leave the stick stuck: the
       dialogue takes the pointer, no pointerup ever reaches the zone, and
       touchMove kept its last value forever. The raw finger position is now
       tracked separately, so gameplay input can be zeroed while an overlay is
       up and restored exactly when it closes. */
    clearMovementInput = function(restore){
      touchMove.x = (restore && stickRaw.held) ? stickRaw.x : 0;
      touchMove.y = (restore && stickRaw.held) ? stickRaw.y : 0;
    };
    // a release anywhere counts, even if an overlay swallowed the event
    ['pointerup','pointercancel'].forEach(evt=>{
      window.addEventListener(evt, e=>{ if(e.pointerId===activeId) reset(); });
    });
    window.addEventListener('blur', reset);
    zone.addEventListener('pointerdown', e=>{
      if(activeId!==null) return;
      activeId = e.pointerId;
      baseRect = base.getBoundingClientRect();
      updateFromEvent(e);
      try{ zone.setPointerCapture(e.pointerId); }catch(_){}
    });
    zone.addEventListener('pointermove', e=>{ if(e.pointerId===activeId) updateFromEvent(e); });
    ['pointerup','pointercancel','pointerleave'].forEach(evt=>{
      zone.addEventListener(evt, e=>{ if(e.pointerId===activeId) reset(); });
    });
  })();

  function bindTouchButton(id, action, release){
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', e=>{
      e.preventDefault();
      el.classList.add('pressed');
      action();
    });
    ['pointerup','pointercancel','pointerleave'].forEach(evt=>{
      el.addEventListener(evt, ()=>{
        el.classList.remove('pressed');
        if(release) release();
      });
    });
  }

  // hold-to-rotate camera buttons (continuous, not single-trigger)
  function bindHoldButton(id, onDown, onUp){
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', e=>{ e.preventDefault(); el.classList.add('pressed'); onDown(); });
    ['pointerup','pointercancel','pointerleave'].forEach(evt=>{
      el.addEventListener(evt, ()=>{ el.classList.remove('pressed'); onUp(); });
    });
  }
  bindHoldButton('btn-cam-left',  ()=>{ state.camRotateTouch = -1; }, ()=>{ if(state.camRotateTouch<0) state.camRotateTouch = 0; });
  bindHoldButton('btn-cam-right', ()=>{ state.camRotateTouch = 1; },  ()=>{ if(state.camRotateTouch>0) state.camRotateTouch = 0; });

  bindTouchButton('btn-jump', tryJump);
  bindHoldButton('btn-attack', attackInputDown, attackInputUp);
  bindHoldButton('btn-charge', skillInputDown, skillInputUp); // dedicated skill button
  bindTouchButton('btn-skill2', castSkill2);
  bindTouchButton('btn-skill3', castBossSkill3);
  bindTouchButton('btn-dodge', tryDodge);
  bindTouchButton('btn-ult', tryUltimate, releaseUltimate);
  document.getElementById('loot-menu-btn').addEventListener('pointerdown', e=>{ e.preventDefault(); toggleMenu(); });

  document.getElementById('menu-resume').addEventListener('click', ()=> setOverlay('none'));
  document.getElementById('menu-save').addEventListener('click', ()=>{
    // テストモードでは通常のセーブに書かない(失敗ではないので、そう伝える。TEST-CHAPTER-SELECT-001)
    if(state.testMode){ spawnLog('🛠 テストモード中は通常のセーブに書き込みません'); sfx('ui'); return; }
    const ok = saveGame();
    spawnLog(ok ? '💾 セーブしました' : '⚠️ セーブに失敗しました', ok ? undefined : '#c25a6b');
    sfx('ui');
  });
  document.getElementById('menu-town').addEventListener('click', ()=>{
    // leaving mid-sortie throws away the run's progress through the dungeon,
    // so it gets the same treatment as returning to the title - except the
    // player keeps a retreat bonus based on how much they'd already done
    if(currentWorldKey === 'tavern'){ setOverlay('none'); return; }
    const bonus = retreatBonusPreview();
    const bonusLine = bonus.kills > 0
      ? `<br><br>撤退ボーナス: <b>${legacyGrowth() ? `XP+${bonus.xp} ` : ''}🪙+${bonus.gold}</b>(このダンジョンでの撃破数から算出)`
      : '';
    askConfirm('撤退する',
      '探索を切り上げて街に戻ります。<br>このダンジョンの進行はここまでになります。' + bonusLine,
      ()=>{ setOverlay('none'); performRetreat(); },
      {okLabel:'撤退する', cancelLabel:'続ける'});
  });
  document.getElementById('menu-title').addEventListener('click', ()=>{
    askConfirm('タイトルへ戻る',
      state.testMode
        ? 'タイトル画面に戻ります。<br>テストモードを終了します。通常のセーブは変更されません。'
        : 'タイトル画面に戻ります。<br>進行状況は自動的にセーブされます。',
      ()=>{ saveGame(); returnToTitle(); refreshContinueBanner(); },
      {okLabel:'戻る', cancelLabel:'やめる'});
  });

  /* =========================================================
     OVERLAY MANAGER (single source of truth: state.activeOverlay)
     Replaces fragile per-overlay boolean checks so nothing can
     get stuck open. Escape / close-buttons always work.
  ========================================================= */
  function setOverlay(name){
    document.getElementById('menu-overlay').classList.remove('active');
    document.getElementById('appraisal-overlay').classList.remove('active');
    document.getElementById('scenario-overlay').classList.remove('active');
    state.activeOverlay = name;
    state.paused = (name !== 'none');
    // 道(新)の野営地の支援の選択(R3-4)。他の画面へ切り替わる時は必ず閉じる
    const road2Support = document.getElementById('road2-support');
    if(road2Support) road2Support.classList.toggle('active', name === 'road2support');
    if(name==='menu'){
      setMenuTab('adventure');   // UI-002-F: 開いた時は常に「冒険」(キャラクター情報・セーブ等)
      document.getElementById('menu-overlay').classList.add('active');
      try{ refreshMenuStats(); }catch(err){ console.error('refreshMenuStats failed:', err); }
      // 衣装の表示は今の職で決まる(起動時の表示はまだ職が無い。CHARACTER-PIPELINE-001)
      const costumeBtn = document.getElementById('set-costume');
      if(costumeBtn) costumeBtn.textContent = currentCostumeLabel();
    } else if(name==='appraisal'){
      resetAllocDraft();   // always open with a clean draft matching what's committed
      document.getElementById('appraisal-overlay').classList.add('active');
      try{ refreshAppraisal(); }catch(err){ console.error('refreshAppraisal failed:', err); }
    } else if(name==='scenario'){
      // 出撃画面のレベル表示(WORK 12.1: Chapter 1 の本編には無い)
      const lvWrap = document.getElementById('scenario-char-level');
      if(lvWrap){
        lvWrap.textContent = state.level;
        if(lvWrap.parentElement) lvWrap.parentElement.style.display = legacyGrowth() ? '' : 'none';
      }
      try{ renderScenarioList(); }catch(err){ console.error('renderScenarioList failed:', err); }
      document.getElementById('scenario-overlay').classList.add('active');
    }
  }

  /* UI-002-F: メニューの「冒険」「設定」「操作」のしおりタブ。区画を出し分けるだけで、
     中の項目(id・文言・動き)は以前と同じ */
  function setMenuTab(name){
    document.querySelectorAll('#menu-overlay [data-menu-tab]').forEach(t=>{
      const on = t.dataset.menuTab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('#menu-overlay [data-menu-section]').forEach(sec=>{
      sec.hidden = sec.dataset.menuSection !== name;
    });
    if(name === 'log') renderNoticeHistory();
  }
  /* 「記録」タブ(UI-VISUAL-001): 上の帯とログに出た通知を新しい順に(noticeHistory、11-combat-actions.js)。
     頭の上の行動の結果・入力の理由は一時的な物なので残さない(入力の理由は、背の低い画面で 1 行に収まらず切れた時だけ残す) */
  function renderNoticeHistory(){
    const box = document.getElementById('menu-notice-log');
    if(!box) return;
    box.textContent = '';
    const rows = noticeHistory.concat(noticeLogHistory).sort((a, b)=> b.at - a.at);
    if(!rows.length){
      const e = document.createElement('div'); e.className = 'menu-notice-empty'; e.textContent = 'まだ記録はない';
      box.appendChild(e); return;
    }
    rows.forEach(h=>{
      const row = document.createElement('div');
      row.className = 'menu-notice-row notice-' + h.kind;
      row.textContent = h.text;
      box.appendChild(row);
    });
  }
  document.querySelectorAll('#menu-overlay [data-menu-tab]').forEach(t=>{
    t.addEventListener('click', ()=>{ setMenuTab(t.dataset.menuTab); sfx('ui'); });
  });

  // safety net: clicking the dimmed backdrop (outside the box) also closes the overlay
  ['menu-overlay','appraisal-overlay','scenario-overlay'].forEach(id=>{
    const el = document.getElementById(id);
    el.addEventListener('click', e=>{ if(e.target===el) setOverlay('none'); });
  });

  function toggleMenu(){
    if(state.dialogueActive) return;
    if(state.activeOverlay==='menu'){ setOverlay('none'); return; }
    if(state.activeOverlay!=='none') return; // a different overlay owns the screen right now
    setOverlay('menu');
  }

  /* =========================================================
     ゲームパッドのメニュー操作(#25)
     これまでゲームパッドはワールド移動と一部のD-pad開閉トグルにしか
     対応しておらず、メニュー/シナリオ選択/鑑定所などの画面内では
     何も選べなかった。実DOMのfocus()には寄せず(PCでゲームパッドを
     挿したままだとクリックが暴発する既存の対策=クリック後に
     activeElementをblurする仕組みと衝突するため)、専用の
     .gp-focusedクラスで「今選んでいる項目」だけを管理する。
     D-pad/左スティックで移動、A(0)で決定=クリック、B(1)で戻る。
     どのオーバーレイも開いていない(=ゲームプレイ中)場合はnullを
     返す。呼び出し元は14-hud-boot.jsのanimate()で、state.pausedまたは
     state.dialogueActiveの間だけ毎フレーム呼ばれる(通常のゲームプレイ中は
     そもそもこのブロック自体が実行されないので、既存のジャンプ/回避等の
     ゲームパッド操作と衝突しない)。
  ========================================================= */
  // .skill-subtab: 鍛冶屋のスキルのサブタブ(Skill 1 / Skill 2 / 必殺技)は div なので、以前は
  // パッドで選べなかった(UI-002-F F-D7。順次ナビゲーションのまま対象に足しただけ)
  const GP_NAV_SELECTOR = 'button:not([disabled]), .class-card, .gender-card, .personality-card, .ap-tab, .skill-subtab, .menu-btn';

  function gpNavContext(){
    if(document.getElementById('confirm-overlay').classList.contains('active')) return document.getElementById('confirm-overlay');
    if(document.getElementById('clear-overlay').classList.contains('active')) return document.getElementById('clear-overlay');
    if(document.getElementById('down-overlay').classList.contains('active')) return document.getElementById('down-overlay');
    if(state.activeOverlay==='menu') return document.getElementById('menu-overlay');
    if(state.activeOverlay==='road2support') return document.getElementById('road2-support');   // 道(新)の野営地の支援の選択(R3-4)
    if(state.activeOverlay==='appraisal') return document.getElementById('appraisal-overlay');
    if(state.activeOverlay==='scenario') return document.getElementById('scenario-overlay');
    return null;
  }

  function gpNavItems(container){
    return Array.from(container.querySelectorAll(GP_NAV_SELECTOR))
      .filter(el => el.offsetParent !== null && !el.disabled);
  }

  function gpNavClearHighlight(){
    document.querySelectorAll('.gp-focused').forEach(el=> el.classList.remove('gp-focused'));
  }

  let gpNavIndex = 0, gpNavContainerEl = null, gpNavStickCD = 0;

  // 画面が切り替わった/初めて開いた瞬間にも、操作前からどこかに
  // ハイライトが出ているようにする(でないと「どこを触れば良いか
  // わからない」状態になる)
  function gpNavEnsureHighlight(container){
    const items = gpNavItems(container);
    if(!items.length) return;
    if(container !== gpNavContainerEl){ gpNavContainerEl = container; gpNavIndex = 0; }
    gpNavIndex = Math.min(gpNavIndex, items.length-1);
    if(!container.querySelector('.gp-focused')){
      gpNavClearHighlight();
      items[gpNavIndex].classList.add('gp-focused');
    }
  }

  function gpNavMove(dir){
    const container = gpNavContext();
    if(!container) return;
    const items = gpNavItems(container);
    if(!items.length) return;
    if(container !== gpNavContainerEl) gpNavContainerEl = container;
    gpNavIndex = ((gpNavIndex + dir) % items.length + items.length) % items.length;
    gpNavClearHighlight();
    const el = items[gpNavIndex];
    el.classList.add('gp-focused');
    el.scrollIntoView({block:'nearest'});
  }

  function gpNavConfirm(){
    const container = gpNavContext();
    if(!container) return;
    const items = gpNavItems(container);
    if(!items.length) return;
    items[Math.min(gpNavIndex, items.length-1)].click();
  }

  function gpNavCancel(){
    if(document.getElementById('confirm-overlay').classList.contains('active')){ sfx('ui'); closeConfirm(false); return; }
    // クリア/戦闘不能の結果画面には「戻る」概念が無いので何もしない
    if(document.getElementById('clear-overlay').classList.contains('active')) return;
    if(document.getElementById('down-overlay').classList.contains('active')) return;
    if(state.activeOverlay !== 'none'){ setOverlay('none'); sfx('ui'); }
  }

  // 14-hud-boot.jsのanimate()から、state.paused中とstate.dialogueActive中の
  // それぞれで毎フレーム呼ばれる。D-pad/左スティック/A/Bを丸ごとここで
  // 処理する。クリア/戦闘不能画面はdialogueActive=trueかつ専用オーバーレイが
  // 開いている状態なので、gpNavContext()が拾って選択肢のナビゲーションに
  // 回す(旧実装はA=常にclear-return-btnを叩いていたため、「探索を続ける」
  // ボタンが出ている周回中クリアで押し間違えると強制的に街へ戻ってしまう
  // 不具合があった)。選択肢の無い素の会話文だけは、コンテナが無い
  // (=gpNavContext()がnullを返す)ので、A=advanceDialogueにフォールバックする
  // スフィア盤の操作性改善: 奥義の環タブが開いている間は、汎用の
  // フラットリストナビゲーション(gpNavMove、1次元の前後移動)ではなく
  // ノードの実座標を使った2次元方向移動に切り替える。汎用ナビだと
  // 個々の.sphere-node(<div>でボタンではない)がそもそも対象に入らず、
  // 解放済み/リセットの2つのボタンしか選べなかったため専用化した
  let sphereGpStickCD = 0;
  function updateSphereGamepadNav(gp, dt){
    sphereGpStickCD = Math.max(0, sphereGpStickCD - dt);
    if(btnPressed(gp,4)){ cycleApTab(-1); return; }   // L1: 前のタブ(gear等)へ
    if(btnPressed(gp,5)){ cycleApTab(1); return; }    // R1: 次のタブへ
    let dx = 0, dy = 0;
    if(btnPressed(gp,14)) dx = -1;   // D-pad 左
    if(btnPressed(gp,15)) dx = 1;    // D-pad 右
    if(btnPressed(gp,12)) dy = -1;   // D-pad 上
    if(btnPressed(gp,13)) dy = 1;    // D-pad 下
    if(dx===0 && dy===0 && sphereGpStickCD<=0){
      const ax0 = gp.axes[0]||0, ax1 = gp.axes[1]||0;
      if(Math.abs(ax0)>0.5 || Math.abs(ax1)>0.5){
        dx = Math.abs(ax0)>0.35 ? Math.sign(ax0) : 0;
        dy = Math.abs(ax1)>0.35 ? Math.sign(ax1) : 0;
        sphereGpStickCD = 0.22;
      }
    }
    if(dx!==0 || dy!==0) sphereMoveSelection(dx, dy);
    if(btnPressed(gp,0)) sphereTryQuickUnlock();   // A: 選択中ノードを即解放
    if(btnPressed(gp,1)) gpNavCancel();            // B: 鑑定所を閉じる(他画面と同じ挙動)
  }

  function updateGamepadMenuNav(gp, dt){
    gpNavStickCD = Math.max(0, gpNavStickCD - dt);
    if(state.activeOverlay==='appraisal' && currentApTab()==='sphere'){
      updateSphereGamepadNav(gp, dt);
      return;
    }
    const container = gpNavContext();
    if(!container){
      if(state.dialogueActive && btnPressed(gp,0)) advanceDialogue();
      return;
    }
    gpNavEnsureHighlight(container);
    let dir = 0;
    if(btnPressed(gp,12) || btnPressed(gp,14)) dir = -1;   // D-pad 上/左
    if(btnPressed(gp,13) || btnPressed(gp,15)) dir = 1;    // D-pad 下/右
    if(dir===0 && gpNavStickCD<=0){
      const ax0 = gp.axes[0]||0, ax1 = gp.axes[1]||0;
      if(ax1 < -0.5 || ax0 < -0.5){ dir = -1; gpNavStickCD = 0.22; }
      else if(ax1 > 0.5 || ax0 > 0.5){ dir = 1; gpNavStickCD = 0.22; }
    }
    if(dir !== 0) gpNavMove(dir);
    if(btnPressed(gp,0)) gpNavConfirm();
    if(btnPressed(gp,1)) gpNavCancel();
  }

  function refreshMenuStats(){
    document.getElementById('menu-name').textContent = state.name;
    document.getElementById('menu-class').textContent = legacyGrowth()
      ? `${state.classDef.name} (Lv.${state.level})` : state.classDef.name;
    document.getElementById('menu-hp').textContent = `${Math.ceil(state.hp)} / ${state.maxHp}`;
    document.getElementById('menu-mp').textContent = `${Math.ceil(state.mp)} / ${state.maxMp}`;
    document.getElementById('menu-atk').textContent = state.classDef.atk;
    document.getElementById('menu-spd').textContent = state.classDef.spd.toFixed(1);
    document.getElementById('menu-gold').textContent = state.inventory.gold;
    document.getElementById('menu-gem').textContent = state.inventory.gem;
    document.getElementById('menu-shard').textContent = state.inventory.shard;
    // WI-A5: 魔宝石・武具の欠片は Chapter 1 では出さない(所持数は保持)
    ['menu-gem','menu-shard'].forEach(id=>{
      const el = document.getElementById(id);
      if(el && el.parentElement) el.parentElement.style.display = legacyGrowth() ? '' : 'none';
    });
    document.getElementById('menu-ult').textContent = `${state.classDef.ult.icon} ${state.classDef.ult.name}`;
    const xpEl = document.getElementById('menu-xp');
    if(xpEl){
      xpEl.textContent = `${state.xp} / ${state.xpToNext}`;
      // 経験値の行ごと隠す(WORK 12.1: Chapter 1 の本編には経験値が無い)
      if(xpEl.parentElement) xpEl.parentElement.style.display = legacyGrowth() ? '' : 'none';
    }
  }

  function returnToTitle(){
    cancelVictoryFace();   // 勝利の顔の寄りの待ちを次のゲームへ持ち越さない(22-warrior-face.js)
    state.paused = false;
    state.started = false;
    /* テストモードはタイトルへ戻ったところで終わる(TEST-CHAPTER-SELECT-001)。
       テストの間の職業・所持品・進行は state に残るが、通常のセーブには一度も
       書かれていない(saveGame が弾く)。「つづきから」は applySaveData がそれを
       セーブの値で全部置き直し、「はじめる」は beginGame が初期化する。
       ここで印を下ろしておくのは、タイトルに戻った後もテストの印が残ったまま
       別の経路へ進まないようにするため(入場時は finishEnteringGame が立て直す) */
    state.testMode = false;
    state.testRules = TEST_RULES.CURRENT;   // テストのルール・強さも下ろす(TEST-MODE-CURRENT-001)
    state.testStatScale = 1;
    state.dialogueActive = false;
    state.activeOverlay = 'none';
    // バグ報告対応: フォーカス喪失でkeyup漏れが起きたキー入力が残ったまま
    // タイトルへ戻ると、次のプレイ開始時にも歩き続けてしまっていた。
    // タイトルへ戻る際は保持中の入力を必ず全部クリアする
    for(const k in keys) keys[k] = false;
    clearMovementInput(false);
    state.camRotateTouch = 0;
    if(state.debugMode){ state.debugMode = false; hideDebugColliders(); clearMotionFreeze(); document.getElementById('debug-badge').classList.remove('show'); }
    document.getElementById('menu-overlay').classList.remove('active');
    document.getElementById('appraisal-overlay').classList.remove('active');
    document.getElementById('scenario-overlay').classList.remove('active');
    { const r2 = document.getElementById('road2-support'); if(r2) r2.classList.remove('active'); }
    document.getElementById('dialogue-overlay').classList.remove('active');
    document.getElementById('clear-overlay').classList.remove('active');
    document.getElementById('down-overlay').classList.remove('active');
    document.getElementById('hud').classList.remove('active');
    refreshTouchControls();   // state.started is already false, so this clears it out
    document.getElementById('title-screen').style.display = 'flex';
    /* タイトルではゲームの BGM を鳴らさない(MUSIC-BGM-REGRESSION-001)。クロスフェード中の音も含めて
       全部止め、BGM の状態を空にする(効果音・音量設定・AudioContext はそのまま)。
       次に「はじめる」「つづきから」で入ると、finishEnteringGame の buildWorld がその時点の BGM を鳴らす */
    stopBgm();
    if(player){ detachCostume(player); scene.remove(player); player=null; }
    if(companion){ scene.remove(companion.group); companion=null; }
  }

  /* =========================================================
     GAMEPAD
  ========================================================= */
  let gpIndex = null;
  const gpPrev = {};
  window.addEventListener('gamepadconnected', e=>{
    gpIndex = e.gamepad.index;
    document.getElementById('gamepad-badge').classList.add('show');
    // a physical controller (Backbone One, MFi controllers, etc.) is active -
    // the on-screen stick just gets in the way, so fall back to the rings
    refreshTouchControls();
  });
  window.addEventListener('gamepaddisconnected', ()=>{
    gpIndex = null;
    document.getElementById('gamepad-badge').classList.remove('show');
    refreshTouchControls();
  });

  function pollGamepad(){
    if(gpIndex===null) return null;
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    return gps[gpIndex] || null;
  }

  function btnPressed(gp, i){
    const now = !!(gp.buttons[i] && gp.buttons[i].pressed);
    const was = !!gpPrev[i];
    gpPrev[i] = now;
    return now && !was;
  }
  // the rising edge is consumed by btnPressed, so releases need their own
  // read of the same slot - held aiming is meaningless without it
  const gpHeld = {};
  function btnReleased(gp, i){
    const now = !!(gp.buttons[i] && gp.buttons[i].pressed);
    const was = !!gpHeld[i];
    gpHeld[i] = now;
    return was && !now;
  }

  /* =========================================================
     GAME ACTIONS
  ========================================================= */
  /* =========================================================
     GAME ACTIONS
  ========================================================= */
  function tryJump(){
    if(!state.started||state.paused||state.dialogueActive) return;
    if((state.jumpAttackCD||0) > 0) return;  // ジャンプ攻撃の着地直後は再ジャンプ不可(連発防止)
    if(state.grounded){
      if(!hasStamina('jump')){ spawnToast('⚠ スタミナが足りない!'); return; }
      spendStamina('jump');
      state.yVel = 8.0;
      sfx('jump');
      state.grounded = false;
    }
  }

  // converts raw stick/key input into a world-space direction relative to the
  // current camera yaw, so rotating the camera keeps controls feeling intuitive
  function inputToWorldDir(ix, iy){
    const camF = new THREE.Vector3(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
    const camR = new THREE.Vector3(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
    return new THREE.Vector3().addScaledVector(camR, ix).addScaledVector(camF, -iy);
  }

  function tryDodge(){
    resumeAudioFromInput();   // ゲーム開始後は音の持ち主の調整を通す(14-hud-boot.js)
    if(!state.started||state.paused||state.dialogueActive||state.dodging||state.paralyzed) return;
    if(state.executeT > 0) return;   // 処刑の再生中は他の行動を受け付けない(資料10章)
    /* 空中では回避できない(Combat Design Audit 2 / Phase G)。
       ジャンプ → 空中回避 → さらに空中移動、という自由な空中機動を
       作りたいわけではなく、空中は「特定攻撃の見切り」「Enemy Step」
       「落下攻撃」という限定されたアクションのための状態にする。
       接地していない間はドッジのクールダウンもスタミナも消費しない。 */
    if(!state.grounded) return;
    if(state.dodgeCD>0) return;
    // 回避はMPではなくスタミナで管理する(roadmap: 「スタミナ=戦闘技術、MP=戦略リソース」)。
    // 旧実装ではMPをごくわずか(2〜2.5)消費していたが、スタミナに一本化した
    if(!hasStamina('dodge')){ spawnToast('⚠ スタミナが足りない!'); return; }
    spendStamina('dodge');
    let dx=state.moveInput.x, dz=state.moveInput.y;
    let dir;
    if(Math.abs(dx)<0.05 && Math.abs(dz)<0.05){
      dir = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    } else {
      dir = inputToWorldDir(dx, dz).normalize();
    }
    /* 保留中の攻撃判定(戦騎士のHitタイミング同期)は回避で打ち切る。
       残しておくと、回避で転がった先から無敵のまま0.2秒後に当たる */
    state.pendingSwing = null; state.pendingMoveSfx = null;
    /* 鷹の目のターンアシスト猶予(Phase 3)。回避してから短い間だけ、
       抜けていった敵を拾える角度を広げる。他クラスでは参照されない */
    state.hawkAssistT = TURN_ASSIST_DODGE_WINDOW;
    // 影の旅人: 元の位置に小さな影の手が一瞬(見た目だけ。距離・無敵は共通。17-wanderer-style.js、DEC-034)
    if(isWandererStyle()) spawnDodgeShadowHand();
    state.dodging = true; sfx('dodge');
    state.dodgeT = 0.2;
    state.dodgeDir = dir;
    if(combatVfx) combatVfx.dust(state.pos, 0.8, dir);   // 見た目だけ(EFFECT-REBUILD-001)
    state.dodgeCD = 0.75;
    state.invulnerable = true;
    state.comboWindowT = 0; state.comboStage = 0; state.comboCount = 0; // 回避で通常コンボは打ち切る
    state.justDodgedT = 1.0;   // 「回避直後」の判定窓。かげぬいの小刀のクリティカルに使う
    // 回避攻撃の判定窓。ロール中(0.2秒)+直後の余裕(0.35秒)。
    // スフィア「残影I」「疾風II」(dodgeAtkWindowSphereMul)はこの受付時間
    // 自体を伸ばすモーション変化
    state.dodgeAttackWindowT = 0.55 * (1 + sphereValue('dodgeAtkWindowSphereMul'));
    if(state.personality==='calm'){
      // 冷静: 回避すると少しMPが戻る
      state.mp = Math.min(state.maxMp, state.mp + state.maxMp*0.08);
    }
  }

  /* The swing arc used to build a THREE.Shape, triangulate it and upload a
     fresh buffer on every single attack - twice per attack once the follow-up
     unlocks - and then animate the fade on its own requestAnimationFrame.
     That triangulation is what the hitch on each swing was.

     The geometry now depends only on (range, angle), of which there are a
     handful, so it is built once per shape and cached. Meshes and materials
     come from a small pool, and the fade runs on the main loop so it slows
     with hit stop and stops when paused. */
  const swingGeoCache = new Map();
  const swingPool = [];
  let activeSwings = [];

  function swingGeometryFor(range, angleMax){
    const key = range.toFixed(2) + ':' + angleMax.toFixed(3);
    let geo = swingGeoCache.get(key);
    if(geo) return geo;
    const segments = 16;
    const shape = new THREE.Shape();
    shape.moveTo(0,0);
    for(let i=0;i<=segments;i++){
      const a = -angleMax + (angleMax*2)*(i/segments);
      shape.lineTo(Math.sin(a)*range, Math.cos(a)*range);
    }
    shape.lineTo(0,0);
    geo = new THREE.ShapeGeometry(shape);
    swingGeoCache.set(key, geo);
    return geo;
  }

  // styleKey: 1/2/3(進行度) または 'finish'(フィニッシュ、段数はクラスで違う) または
  // 'dodge'(回避攻撃)。段が進むほど色・明るさ・大きさが積み上がって見えるようにし、
  // 「今どの段にいるか」を一目で読めるようにする。フィニッシュだけ白く大きく光る。
  const SWING_VFX_STYLE = {
    1:{color:null, peak:0.40, scale:1.00, mirror:false},
    2:{color:null, peak:0.54, scale:1.10, mirror:true},
    3:{color:0xffd9a0, peak:0.66, scale:1.20, mirror:false},
    finish:{color:0xffffff, peak:0.90, scale:1.40, mirror:true},
    dodge:{color:0x8fe0ff, peak:0.70, scale:1.15, mirror:false},
  };
  function spawnMeleeSwingVFX(range, angleMax, colorHex, styleKey){
    if(!player) return;
    const geo = swingGeometryFor(range, angleMax);
    let entry = swingPool.pop();
    if(!entry){
      const mat = new THREE.MeshBasicMaterial({transparent:true, side:THREE.DoubleSide, depthWrite:false,
                                               polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
      entry = {mesh:new THREE.Mesh(geo, mat), mat};
    }
    entry.mesh.geometry = geo;
    entry.mesh.material = entry.mat;   // reuse the pooled material, never a new one
    const st = SWING_VFX_STYLE[styleKey] || SWING_VFX_STYLE[1];
    // 職ごとの見え方は、衣装の縁の色で出す扇だけ(段・技で決まった色はそのまま)
    const look = colorHex === state.classDef.trim ? swingFanLook(state.classDef.key, state.job) : null;
    entry.mat.color.setHex(st.color!=null ? st.color : look ? look.color : (colorHex||0xffffff));
    entry.peak = look && st.color==null ? Math.min(0.9, st.peak * look.peakMul) : st.peak;
    entry.mat.opacity = entry.peak;
    entry.baseScale = st.scale;
    entry.mesh.scale.set(st.scale, st.scale, st.mirror ? -st.scale : st.scale);
    entry.mesh.userData.mirror = st.mirror;
    entry.range = range;
    entry.t = 0;
    // 0.2s was barely two frames of visible arc at speed. The hit itself is
    // the thing the player needs to read, so it holds at full strength for a
    // moment before it starts to go. フィニッシュはさらに長く見せる。
    entry.life = styleKey==='finish' ? 0.58 : look ? look.life : 0.46;
    entry.hold = styleKey==='finish' ? 0.20 : look ? look.hold : 0.14;
    player.add(entry.mesh);   // child of the player: tracks position and locked facing
    seatSwingOnFloor(entry);
    activeSwings.push(entry);
  }

  /* 扇を床に置く。プレイヤーの体は攻撃の沈み・歩きの上下で動くので、その分を打ち消して床の高さに留める
     (そのまま子に付けておくと、腰を落とした瞬間に床の下へ隠れる)。坂では床に沿って傾ける。見た目だけ */
  const SWING_FAN_LIFT = 0.15;   // 洋館の床は 0.08、敷物・文字盤は 0.12 までに張ってある。同じ高さだとちらついて欠ける
  function seatSwingOnFloor(s){
    if(!player) return;
    const p = state.pos, floor = vfxFloorAt(p.x, p.z, p.y);
    const y0 = state.grounded ? Math.max(p.y, floor) : floor;   // 台の上(床の計算に無い足場)では足元の高さ
    const reach = s.range, sin = Math.sin(player.rotation.y), cos = Math.cos(player.rotation.y);
    const onSlab = groundSlabs.length > 0 && Math.abs(y0 - floor) < 0.3;
    const at = onSlab ? swingFanPlane(y0, reach, side => {
      const lx = side * reach / 2;
      return groundYAt(p.x + sin*reach + cos*lx, p.z + cos*reach - sin*lx, y0 + reach*0.5);
    }) : swingFanPlane(y0, 0);
    s.mesh.position.set(0, at.y + SWING_FAN_LIFT - player.position.y, 0);
    s.mesh.rotation.set(Math.PI/2 - at.pitch, at.roll, 0);
  }

  function updateSwingVFX(dt){
    for(let i=activeSwings.length-1;i>=0;i--){
      const s = activeSwings[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.life);
      // hold, then fall away on a curve rather than linearly - a linear fade
      // spends most of its time as a faint smear nobody registers
      const hold = (s.hold || 0) / s.life;
      const f = k <= hold ? 1 : 1 - (k - hold) / (1 - hold);
      s.mat.opacity = s.peak * f * f;
      // and it swells slightly as it goes, which reads as the blow expanding
      const base = s.baseScale || 1;
      s.mesh.scale.setScalar(base * (1 + (1 - f) * 0.12));
      s.mesh.scale.z *= (s.mesh.userData.mirror ? -1 : 1);
      seatSwingOnFloor(s);
      if(k >= 1){
        if(s.mesh.parent) s.mesh.parent.remove(s.mesh);
        if(swingPool.length < 8) swingPool.push(s);
        activeSwings.splice(i, 1);
      }
    }
  }

  function clearSwingVFX(){
    activeSwings.forEach(s=>{ if(s.mesh.parent) s.mesh.parent.remove(s.mesh); });
    activeSwings = [];
  }

  /* 魔導士の攻撃時に足元へ出す魔法陣(ユーザー指摘: 「攻撃の度に魔法陣が
     床や目の前に出現するように」)。spawnMeleeSwingVFX/updateSwingVFXと
     同じ「ジオメトリはキャッシュ、メッシュ/マテリアルはプールして使い
     回す」設計を丸ごと踏襲している ―― 新しい仕組みを作らず、実績のある
     パターンをもう一系統増やすだけに留めた。
     外側のリング+内側のリング+放射状の符(小さな菱形6枚)の3パーツで、
     単純な円1枚よりも「魔法陣」らしいシルエットにしてある。 */
  const magicCircleGeo = (() => {
    const outer = new THREE.RingGeometry(0.62, 0.70, 32);
    const inner = new THREE.RingGeometry(0.34, 0.40, 32);
    const runeShape = new THREE.Shape();
    runeShape.moveTo(0, 0.09); runeShape.lineTo(0.045, 0); runeShape.lineTo(0, -0.09); runeShape.lineTo(-0.045, 0);
    runeShape.closePath();
    const rune = new THREE.ShapeGeometry(runeShape);
    return {outer, inner, rune};
  })();
  const magicCirclePool = [];
  let activeMagicCircles = [];
  function spawnMagicCircleVFX(colorHex){
    if(!player) return;
    let entry = magicCirclePool.pop();
    if(!entry){
      const mat = new THREE.MeshBasicMaterial({transparent:true, side:THREE.DoubleSide, depthWrite:false});
      const group = new THREE.Group();
      const outerMesh = new THREE.Mesh(magicCircleGeo.outer, mat);
      const innerMesh = new THREE.Mesh(magicCircleGeo.inner, mat);
      const runes = [];
      for(let i=0;i<6;i++){
        const r = new THREE.Mesh(magicCircleGeo.rune, mat);
        const ang = (i/6) * Math.PI*2;
        r.position.set(Math.sin(ang)*0.52, 0, Math.cos(ang)*0.52);
        r.rotation.z = -ang;
        group.add(r);
        runes.push(r);
      }
      group.add(outerMesh, innerMesh);
      entry = {group, mat, outerMesh, innerMesh, runes};
    }
    entry.mat.color.setHex(colorHex!=null ? colorHex : 0x5fd8ff);
    entry.mat.opacity = 0.85;
    entry.group.rotation.set(-Math.PI/2, 0, 0);   // lay flat, facing up
    entry.group.position.set(0, 0.04, 0.55);      // 目の前の床
    entry.group.scale.setScalar(0.4);
    entry.spin = 0;
    entry.t = 0;
    entry.life = 0.62;
    entry.hold = 0.14;
    player.add(entry.group);
    activeMagicCircles.push(entry);
  }
  function updateMagicCircleVFX(dt){
    for(let i=activeMagicCircles.length-1;i>=0;i--){
      const s = activeMagicCircles[i];
      s.t += dt;
      s.spin += dt;
      const k = Math.min(1, s.t / s.life);
      // 出現(scale伸び)→保持→フェードアウト、というswingVFXと同じ
      // 「保持してから落ちる」カーブ。加えて常時ゆっくり回転させ、
      // 静止画の円1枚に見えないようにする
      const hold = (s.hold || 0) / s.life;
      const grow = Math.min(1, s.t / (s.hold || 0.001));
      const fade = k <= hold ? 1 : 1 - (k - hold) / (1 - hold);
      s.mat.opacity = 0.85 * fade * fade;
      s.group.scale.setScalar(0.4 + 0.6*Math.min(1, grow));
      s.outerMesh.rotation.z = s.spin * 0.9;
      s.innerMesh.rotation.z = -s.spin * 1.3;
      if(k >= 1){
        if(s.group.parent) s.group.parent.remove(s.group);
        if(magicCirclePool.length < 4) magicCirclePool.push(s);
        activeMagicCircles.splice(i, 1);
      }
    }
  }
  function clearMagicCircleVFX(){
    activeMagicCircles.forEach(s=>{ if(s.group.parent) s.group.parent.remove(s.group); });
    activeMagicCircles = [];
  }

  // checks unrevealed mimic chests within the attack's reach; if found, the
  // mimic reveals itself and takes the damage that would have opened it
  function checkMimicRevealInRange(range, angleMax, dmg){
    const fwd = new THREE.Vector3(Math.sin(state.facing),0,Math.cos(state.facing));
    for(const c of chests){
      if(!c.isMimic || c.revealed) continue;
      const toC = new THREE.Vector3().subVectors(c.pos, state.pos); toC.y=0;
      const dist = toC.length();
      if(dist>range) continue;
      if(angleMax!=null){
        const angle = fwd.angleTo(toC.clone().normalize());
        if(angle>=angleMax) continue;
      }
      const en = revealMimic(c);
      if(en) dealDamageToEnemy(en, dmg, false);
    }
  }

  /* =========================================================
