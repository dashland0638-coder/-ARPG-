  /* =========================================================
     CHARACTER-REBUILD-009: 剣士の顔(D 方式 = 顔テクスチャ)を通常プレイへ
       ・剣士(classDef.key 'warrior'、転身中でない)の姿(buildPlayer で組む主人公・支援・顔確認モードの姿)。
         表情が替わるのは主人公だけ(支援の剣士は通常の顔でまばたきする)。体・髪・帽子・衣装・武器・モーションは
         今のコードで組む姿のまま、頭のメッシュの形だけを UV 付きの頭(Blender、PR #171 の
         warrior_texface_head.glb、版 36fb2eb801de)に替え、目・眉・口は頭の面のテクスチャで描く
         (render/face-texture.js)。板の目(白目・黒目・光)と口の板は描かない
       ・表情 9 種(core/face-texture-spec.js)。決まり(docs/CHARACTER_FACE_TEXTURE.md、FINALIZATION-002):
           一時(被弾 = 苦痛 0.55 秒、勝利 = 喜び)> 台詞の expr > 会話の間 = 通常 > 戦闘の構え = 決意 > 通常
       ・ボス撃破の後、結果画面の前に 1.2 秒、顔と上半身へ寄って「喜び」(withVictoryFace)。剣士の顔がある時だけ。
         報酬・セーブ・画面遷移は呼び出し元(showClearScreen)のまま
       ・戻し方: WARRIOR_TEXFACE_ON を false にする(コードで組む今までの顔に戻る)。URL の ?face=legacy でも
         その場で今までの顔になる(比較・切り分け用。セーブには何も残らない)
       ・頭を読めなかった時: 今までの顔のまま(姿を消さない)。失敗は console.error と
         <html data-warrior-face="error">、?dev=1 の時は画面の上の赤い帯で知らせる(黙って隠さない)
       判定・数値・セーブには触らない(見た目だけ)
  ========================================================= */
  const WARRIOR_TEXFACE_ON = true;
  const WARRIOR_FACE = Object.freeze({
    url: 'models/characters/warrior_texface_head.glb', version: '36fb2eb801de', mesh: 'HeadTexFace', bytes: 100532,
  });
  var _warriorFaceStatus = 'off';   // off | loading | ready | error(var: buildPlayer が先に走ることがある)
  var _warriorFaceError = null;
  var _warriorFaceFigs;            // [{ group, drv }] 作った顔(捨てた姿の顔は次に作る時に片付ける)

  function warriorFaceEnabled(){
    if(!WARRIOR_TEXFACE_ON) return false;
    if(reviewModel()) return false;   // 比較(?dev=1 の A〜E、21-review-face.js)は、比べるモデルの顔をそのまま見る
    try { return new URLSearchParams(location.search).get('face') !== 'legacy'; } catch(e){ return true; }
  }
  function warriorFaceUrl(){
    const base = ((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
    return base + '/' + WARRIOR_FACE.url + '?v=' + WARRIOR_FACE.version;
  }
  function loadWarriorFace(){
    if(!warriorFaceEnabled()) return Promise.resolve(null);
    if(_warriorFaceStatus === 'off') _warriorFaceStatus = 'loading';
    return loadHybridHead(warriorFaceUrl(), WARRIOR_FACE.mesh).then(st => {
      if(st.status === 'ready') _warriorFaceStatus = 'ready';
      else if(_warriorFaceStatus !== 'error'){
        _warriorFaceStatus = 'error';
        _warriorFaceError = st.error || 'unknown';
        console.error('[warrior-face] ' + warriorFaceUrl() + ': ' + _warriorFaceError + ' (the code-built face is shown instead)');
      }
      document.documentElement.dataset.warriorFace = _warriorFaceStatus;
      return st;
    });
  }

  /* buildPlayer() の末尾。剣士の姿なら顔を差し替える(頭が読めてから。読めるまでは今までの顔) */
  function attachWarriorFace(group, P, classDef){
    // 場面から外れた前の姿の顔(テクスチャ・複製した Material)を捨てる。剣士でない姿を組む時も(レビュー 009 の指摘)
    _warriorFaceFigs = (_warriorFaceFigs || []).filter(f => {
      if(f.group.parent) return true;
      if(f.drv) f.drv.dispose();
      return false;
    });
    if(!warriorFaceEnabled() || !group || !P || !P.head || !classDef || classDef.key !== 'warrior' || classDef.charKey) return;
    /* 顔確認モードの頭の案の比較(前の版・案1、devHeadCompare)はコードで組む頭の形を見るもの。D の頭はゲームの頭(案2)から
       作ったので、比較の案では替えない(替えるとどの案も同じ頭になる) */
    if(devHeadCompare) return;
    const fig = { group, drv: null };
    _warriorFaceFigs.push(fig);
    group.userData.warriorFace = fig;
    const apply = st => {
      if(!st || st.status !== 'ready' || fig.applied || !group.parent && group !== player) return;
      fig.applied = true;
      applyHybridHead(P.head, st.geometry.clone(), []);   // 姿ごとに複製(姿を捨てる時の geometry.dispose が他の姿に及ばない)
      let drv = null;
      try { drv = createFaceTexture({ head: P.head, classKey: 'warrior' }); }
      catch(e){ _warriorFaceError = 'face texture: ' + (e && e.message || e); }
      if(!drv){
        _warriorFaceStatus = 'error';
        _warriorFaceError = _warriorFaceError || 'face texture: the head has no UV';
        document.documentElement.dataset.warriorFace = 'error';
        console.error('[warrior-face] ' + _warriorFaceError);
        return;   // 頭の形は替わっているが、板の目・口はそのまま見えている(顔が消えない)
      }
      // 目・眉・口はテクスチャ。板の目(白目・黒目・光、eyePivot の子)と口の線(faceParts[0])は描かない
      (P.eyePivot ? P.eyePivot.children : []).forEach(m => { if(m.isMesh) m.visible = false; });
      if(P.faceParts && P.faceParts[0]) P.faceParts[0].visible = false;
      fig.drv = drv;
      fig.hp = null; fig.hold = null;
    };
    /* 頭が読めていれば(起動時に先読み)その場で替える ―― buildPlayer が返す時には顔が付いている。
       後から替えると、姿を組んだ直後に頭の Material を覚える処理(顔確認モードの診断の色)と食い違った */
    const st = hybridHeadState(warriorFaceUrl());
    if(st && st.status === 'ready') apply(st);
    else loadWarriorFace().then(apply);
  }

  function warriorFaceOf(group){
    const f = group && group.userData && group.userData.warriorFace, ad = group && group.userData && group.userData.costume;
    if(ad && ad.mode === COSTUME_MAIN) return null;   // 新しい姿の顔は 20-character-costume.js が動かす(この頭は隠れている)
    return f && f.drv ? f : null;
  }

  /* 新しい姿(4 職)の顔が出ているか */
  function nextFaceOf(group){
    const ad = group && group.userData && group.userData.costume;
    return ad && ad.next && ad.mode === COSTUME_MAIN && ad.plateFace ? ad : null;
  }

  /* 表情を一時的に当てる(秒)。剣士の顔の無い姿は false */
  function holdWarriorExpression(group, expr, seconds){
    if(nextFaceOf(group)) return setCostumeExpression(group, expr, { hold: seconds });
    const f = warriorFaceOf(group);
    if(!f || !FACE_TEXTURE_EXPRESSIONS.includes(expr)) return false;
    f.hold = { expr, until: performance.now() + seconds * 1000 };
    f.drv.set(expr);
    return true;
  }

  /* 毎フレーム: 主人公の表情(上の決まり) */
  function syncWarriorFace(){
    if(!state.dialogueActive) state.dialogueExpr = null;   // 台詞の表情は会話の外へ持ち越さない
    const f = warriorFaceOf(player);
    if(!f) return;
    const now = performance.now();
    const hp = state.hp;
    if(f.hp != null && hp < f.hp) f.hold = { expr: 'pain', until: now + 550 };
    f.hp = hp;
    let want;
    if(f.hold && now < f.hold.until) want = f.hold.expr;
    else {
      f.hold = null;
      const line = state.dialogueActive && FACE_TEXTURE_EXPRESSIONS.includes(state.dialogueExpr) ? state.dialogueExpr : null;
      want = state.dialogueActive ? (line || 'neutral') : (state.combatStanceT || 0) > 0 ? 'determination' : 'neutral';
    }
    if(want !== f.drv.cur) f.drv.set(want);
  }

  /* ---- 勝利の顔(FINALIZATION-002 の決定): ボス撃破の後、結果画面の前に 1.2 秒 ---- */
  const VICTORY_FACE_SEC = 1.2;
  var _victoryTok = 0, _victoryShot = null;
  /* real: 本物のボス撃破の時だけ true(開発用の結果画面の見本は false = 待たずに出す) */
  function withVictoryFace(then, real){
    if(reviewFaceShots()) return reviewVictoryFace(then);   // 比較の D / E
    /* 主人公に剣士の顔がある時だけ。それ以外はすぐ(従来どおり) */
    if(!real || !(warriorFaceOf(player) || nextFaceOf(player))) return then();
    /* 寄りの 1.2 秒は入力を止める(会話の間と同じ分岐を通す)。洋館の再会・村の後日談の後は入力が戻った
       状態で結果画面へ来るので、ここで止めて、結果画面を出す直前に元へ戻す(結果画面の扱いは従来のまま) */
    const prevDlg = state.dialogueActive;
    state.dialogueActive = true;
    clearMovementInput(false);
    _victoryShot = { until: performance.now() + VICTORY_FACE_SEC * 1000, started: false };
    holdWarriorExpression(player, 'joy', VICTORY_FACE_SEC + 0.2);
    document.documentElement.dataset.faceShot = 'victory';
    const tok = ++_victoryTok;
    setTimeout(()=>{
      // 次の勝利が来た時は古い方を捨てる。待つ間にタイトルへ戻った時は結果画面を出さない
      if(tok !== _victoryTok) return;
      endVictoryShot();
      if(!state.started) return;
      state.dialogueActive = prevDlg;
      then();
    }, VICTORY_FACE_SEC * 1000);
  }
  function victoryFaceActive(){ return !!_victoryShot; }
  function cancelVictoryFace(){ _victoryTok++; if(_victoryShot) endVictoryShot(); }
  function endVictoryShot(){
    /* 寄りの場面カメラを外す。結果画面の間はカメラを動かさない(会話の間と同じ)ので、寄った絵のまま結果画面になり、
       遊びに戻った時にふだんの追従へ滑らかに戻る */
    if(_victoryShot && sceneShot && sceneShot.face) sceneShot = null;
    _victoryShot = null;
    delete document.documentElement.dataset.faceShot;
  }
  function victoryFaceDistance(){
    // 顔〜胸(縦 約 1.4 m)が画面の縦に収まる距離。縦長の画面は肩幅 約 1.1 m も入れる
    const half = THREE.MathUtils.degToRad(camera.fov / 2), aspect = camera.aspect || 1;
    const byH = 0.85 / Math.tan(half), byW = 0.55 / (Math.tan(half) * aspect);
    return THREE.MathUtils.clamp(Math.max(byH, byW), 1.7, 3.6);
  }
  /* 寄りのカメラを壁・柱の手前に置く: 顔の正面から左右へ 0.35 / 0.7 rad まで振り、壁まで一番遠い向きを選び、
     壁の 0.25 m 手前までに縮める。どの向きも 0.9 m 取れない時は寄らない(表情だけ。結果画面の時間は同じ) */
  const VICTORY_FACE_YAWS = [0, 0.35, -0.35, 0.7, -0.7];
  function victoryFaceFit(x, z, yaw0, D, y){
    if(!walls || !walls.length) return { yaw: yaw0, dist: D };
    let best = null;
    for(const dy of VICTORY_FACE_YAWS){
      const yaw = yaw0 + dy, fr = camRay(x, z, yaw, D, y);
      const dist = fr >= 1 ? D : D * fr - 0.25;
      if(!best || dist > best.dist + 0.05) best = { yaw, dist };
      if(dist >= D) break;
    }
    return best.dist >= 0.9 ? best : null;
  }
  const _vfHead = new THREE.Vector3();
  /* 毎フレーム(updateCamera の前): 勝利の寄りを場面カメラ(sceneCamShot)に乗せる。ほかの場面カメラが
     動いている間は割り込まない。自動カメラ OFF の人には寄らない(sceneCamShot の約束) */
  function warriorFaceFrame(){
    if(!_victoryShot) return;
    if(performance.now() >= _victoryShot.until || !player || !state.started){ endVictoryShot(); return; }
    if(_victoryShot.started || sceneShot) return;
    _victoryShot.started = true;
    const f = warriorFaceOf(player) || nextFaceOf(player), P = playerMixerParts;
    if(!f || !P || !P.head) return;
    P.head.getWorldPosition(_vfHead);
    const y0 = state.pos.y || 0;
    const fit = victoryFaceFit(_vfHead.x, _vfHead.z, player.rotation.y, victoryFaceDistance(), y0);
    if(!fit) return;   // 狭くて寄れない: いつものカメラのまま(表情は喜び)
    const lookY = _vfHead.y - 0.12;
    sceneCamShot(_vfHead.x, _vfHead.z, 0.4, {
      y: y0, height: lookY - y0 + 0.12, dist: fit.dist, yaw: fit.yaw, face: true,
      look: { x: _vfHead.x, y: lookY, z: _vfHead.z }, hold: false, holdDialogue: false, pan: 0.35,
    });
    if(sceneShot && sceneShot.face){
      sceneShot.dur = Math.max(0.4, (_victoryShot.until - performance.now()) / 1000);
      // 今のカメラから寄りの位置までの直線が壁を横切るなら、動かさずに切り替える(壁の中を通る絵を出さない)
      const tx = _vfHead.x + Math.sin(fit.yaw) * fit.dist, tz = _vfHead.z + Math.cos(fit.yaw) * fit.dist;
      if(walls && walls.length && cameraRayFraction(camera.position.x, camera.position.z, tx, tz, walls, undefined, y0) < 1) sceneShot.pan = 0.001;
    }
  }

  /* ?dev=1 の時だけ: 頭を読めなかったら画面の上に赤い帯(黙って今までの顔に戻さない) */
  var _warriorFaceBadge;
  function markWarriorFaceError(){
    if(_warriorFaceStatus !== 'error' || _warriorFaceBadge || !devUiEnabled(location.search)) return;
    _warriorFaceBadge = document.createElement('div');
    _warriorFaceBadge.id = 'warrior-face-error';
    _warriorFaceBadge.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:3px 8px;'
      + 'font:11px/1.35 monospace;pointer-events:none;white-space:pre-wrap;color:#fff;background:#a01818';
    _warriorFaceBadge.textContent = '[warrior face] ' + warriorFaceUrl() + ' — ' + _warriorFaceError + ' (the code-built face is shown)';
    document.body.appendChild(_warriorFaceBadge);
  }

  /* 開発用の口(テストモードだけ): 状態の確認と、表情を一時的に当てる */
  function warriorFaceDebug(){
    const f = warriorFaceOf(player);
    return {
      enabled: warriorFaceEnabled(), status: _warriorFaceStatus, error: _warriorFaceError, version: WARRIOR_FACE.version,
      applied: !!f, expression: f ? f.drv.cur : null, redraws: f ? f.drv.redraws : 0,
      platesHidden: !!(playerMixerParts && playerMixerParts.eyePivot && playerMixerParts.eyePivot.children.every(m => !m.isMesh || !m.visible)),
      faceShot: document.documentElement.dataset.faceShot || null,
    };
  }
  if(devUiEnabled(location.search)){
    window.__warriorFace = {
      info: warriorFaceDebug,
      hold(expr, seconds){ return holdWarriorExpression(player, expr, seconds || 2); },
    };
  }

  loadWarriorFace();   // 起動時に先読み(約 100 KB)。読み終わる前に剣士を組んだら、読めた時に替える
