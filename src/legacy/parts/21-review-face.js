  /* =========================================================
     CHARACTER-REBUILD-006: 旧・新・ハイブリッドの比較(テストモードだけ)
       A = 本番の剣士(コードで組むレガシーの姿)                ?dev=1&costume=legacy
       B = 作業用の再構築モデル(既存: 20-character-costume.js)   ?dev=1&body=sheet&costume=review
       C = ハイブリッド: A の姿そのまま(体・衣装・髪・目・口・質感・輪郭線)で、頭のメッシュだけ
           Blender で顔を作り直した版に替える(render/hybrid-head.js)       ?dev=1&face=hybrid
     ・出荷の資産・登録・通常プレイは変えない。C の頭は dev-review/ から読む(main の公開版には入らない)
     ・C の頭を読めない間・失敗した時は、剣士の姿を出さない(A の頭を黙って代わりに出さない)。失敗は赤い帯
     ・画面の下に A / B / C の切り替え(同じ表示の URL へ移る)、上の帯にモデル名・版・読み込みの状態
  ========================================================= */
  /* var + 関数: buildPlayer / syncCostumes はこの部品より先(連結順)に走ることがある(TDZ を避ける) */
  var _reviewModel;
  function reviewModel(){
    if(_reviewModel === undefined) _reviewModel = devUiEnabled(location.search) ? reviewModelRequested(location.search) : null;
    return _reviewModel;
  }
  var _reviewFace;   // { def, url, figs: [{group, P, hidden: [{o, mask}], done}] }
  /* A / C / D: 剣士はコードで組む姿(出荷用の剣士 GLB は読まない) */
  function reviewLegacyFace(){ const rm = reviewModel(); return rm === 'A' || rm === 'C' || rm === 'D'; }
  /* C = REVIEW_FACES(板の目・口のまま頭だけ)、D = REVIEW_TEXFACES(UV 付きの頭 + 顔のテクスチャ) */
  function reviewFaceDef(){ return reviewModel() === 'D' ? REVIEW_TEXFACES.warrior : REVIEW_FACES.warrior; }
  function reviewFaceUrl(){
    const d = reviewFaceDef();
    return costumeAssetUrl(d.url + '?v=' + d.version);
  }

  /* buildPlayer() の末尾(attachCostume の後)。C の時だけ剣士の頭を差し替える */
  function attachReviewFace(group, P, classDef){
    const rm = reviewModel();
    if(!reviewLegacyFace() || !group || !P || !P.head || !classDef || classDef.key !== 'warrior' || classDef.charKey) return;
    if(rm === 'A'){ attachPlateFace(group, P); return; }
    if(!_reviewFace) _reviewFace = { def: reviewFaceDef(), url: reviewFaceUrl(), figs: [], applied: 0, move: 0 };
    const fig = { group, P, hidden: [], done: false };
    _reviewFace.figs.push(fig);
    // 読めるまで姿を隠す(層。A の頭を代わりに見せない)
    group.traverse(o => {
      if(!o.isMesh) return;
      fig.hidden.push({ o, mask: o.layers.mask });
      o.layers.mask = COSTUME_HIDE_MASK;
    });
    loadHybridHead(_reviewFace.url, _reviewFace.def.mesh || 'HeadHybrid').then(st => {
      if(st.status !== 'ready' || fig.done) return;
      fig.done = true;
      if(rm === 'D'){
        // D: 目・眉・口は顔の面のテクスチャ。板の目(白目・黒目・光)と口の板は隠したまま(層)にする
        applyHybridHead(P.head, st.geometry, []);
        const plates = new Set([...(P.eyePivot ? P.eyePivot.children.filter(m => m.isMesh) : []), ...((P.faceParts || []).slice(0, 1))]);
        fig.hidden = fig.hidden.filter(h => !plates.has(h.o));
        const ad = group.userData.costume;
        let drv = null;
        try { drv = createFaceTexture({ head: P.head, classKey: 'warrior' }); }
        catch(e){ _reviewFace.error = 'face texture: ' + (e && e.message || e); return; }   // 姿は隠したまま(赤い帯)
        if(!drv){ _reviewFace.error = 'face texture: the head has no UV'; return; }
        if(ad) ad.plateFace = drv;
      } else {
        _reviewFace.move = applyHybridHead(P.head, st.geometry, P.faceParts || []);
        attachPlateFace(group, P);   // 口の形は差し替えた頭の面へ沿わせる(頭を替えた後に作る)
      }
      _reviewFace.applied++;
      fig.hidden.forEach(h => { h.o.layers.mask = h.mask; });
      fig.hidden.length = 0;
    });
  }

  /* 表情(A / C): 板の目・口の形を替える(render/plate-face.js)。顔確認モードの表情ボタン・表情一覧が使う */
  function attachPlateFace(group, P){
    const ad = group.userData.costume;
    const kids = P.eyePivot ? P.eyePivot.children.filter(m => m.isMesh) : [];
    const mouth = (P.faceParts || [])[0];
    if(!ad || kids.length < 6 || !mouth) return;
    const eyes = [kids.slice(0, 3), kids.slice(3, 6)].map(([sclera, pupil, highlight]) => ({ sclera, pupil, highlight }))
      .sort((a, b) => a.sclera.position.x - b.sclera.position.x);
    ad.plateFace = createPlateFace({ head: P.head, eyes, mouth, makePlate });
  }

  /* 顔の寄り(CHARACTER-REBUILD-008、Human 決定 1): 会話・重要な出来事・勝利で、カメラを顔と上半身が見える所まで寄せる。
     ・今は D(顔テクスチャ、?dev=1&face=texture)だけ。通常プレイ・A / B / C のカメラは変えない
     ・既存の場面カメラ(sceneCamShot、CAMERA-001)の仕組みに乗せる: 顔の正面(主人公の向き)から、
       顔〜胸が画面の縦に収まる距離。自動カメラ OFF の人には寄らない(sceneCamShot の約束)
     ・ほかの場面カメラ(見せてから話す・ボスの寄り)が動いている間は割り込まない
     ・終われば、ふだんの追従へ滑らかに戻る(camYaw は変えないので、元の視点へそのまま戻る)
     会話(ボスの台詞以外)は自動。出来事・勝利は requestFaceShot(kind, 秒) で呼ぶ(呼ぶ場所は未接続: 報告書) */
  var _faceShotReq = null, _faceShotKind = null;
  const _faceHead = new THREE.Vector3();
  /* 勝利の顔(FINALIZATION-002 の決定): ボス撃破の後、結果画面の前に 1.2 秒、顔と上半身へ寄って「喜び」。
     比較の D / E だけ。通常プレイの剣士は 22-warrior-face.js の withVictoryFace(そこから D / E の時だけここへ来る)。
     報酬・セーブ・画面遷移は then(既存の処理)のまま */
  const REVIEW_VICTORY_SEC = 1.2;
  let _reviewVictoryTok = 0;
  function reviewVictoryFace(then){
    /* 撃破の流れ(入力を止めた状態)の時だけ。開発用の結果画面の見本(会話中でない時だけ開ける)は待たずに出す */
    if(!state.dialogueActive || !requestFaceShot('victory', REVIEW_VICTORY_SEC)) return then();
    setCostumeExpression(player, 'joy', { hold: REVIEW_VICTORY_SEC + 0.2 });
    const tok = ++_reviewVictoryTok;
    setTimeout(()=>{
      // 待つ間にタイトルへ戻った・撃破の流れを抜けた・次の勝利が来た時は、古い結果画面を出し直さない(レビューの指摘)
      if(tok !== _reviewVictoryTok || !state.started || !state.dialogueActive) return;
      then();
    }, REVIEW_VICTORY_SEC * 1000);
  }
  /* 顔の寄りのあるモデル: D(顔テクスチャ)と E(新世代、CHARACTER-REBUILD-010) */
  function reviewFaceShots(){ const rm = reviewModel(); return rm === 'D' || rm === 'E'; }
  function requestFaceShot(kind, seconds){
    if(!reviewFaceShots()) return false;
    _faceShotReq = { kind: kind || 'event', until: performance.now() + (seconds || 2.5) * 1000 };
    return true;
  }
  function faceShotWanted(){
    if(!reviewFaceShots() || !player || !state.started) return null;
    /* 会話の窓が開いている素の会話だけ(クリア・戦闘不能の画面、演出、幽霊船の専用カメラの間は寄らない。レビュー 008 の指摘) */
    const talk = state.dialogueActive && !state.dialogueBoss && !cutscene && currentWorldKey !== 'ghostship'
      && document.getElementById('dialogue-overlay').classList.contains('active');
    if(talk) return 'dialogue';
    if(_faceShotReq && performance.now() < _faceShotReq.until) return _faceShotReq.kind;
    _faceShotReq = null;
    return null;
  }
  function faceShotDistance(){
    // 顔〜胸(縦 約 1.4 m)が画面の縦に収まる距離。縦長の画面(iPhone の縦持ち)は横幅で決まるので、肩幅 約 1.1 m も入れる
    const half = THREE.MathUtils.degToRad(camera.fov / 2), aspect = camera.aspect || 1;
    const byH = 0.85 / Math.tan(half), byW = 0.55 / (Math.tan(half) * aspect);
    return THREE.MathUtils.clamp(Math.max(byH, byW), 1.7, 3.6);
  }
  /* 寄りのカメラを壁・柱の手前に置く(レビュー 008 の指摘、FINALIZATION-002)。
     顔の正面から左右へ 0.35 / 0.7 rad まで振って、壁まで一番遠い向きを選び、壁の 0.25 m 手前までに縮める。
     どの向きも 0.9 m 取れない時は寄らない(null) */
  const FACE_SHOT_YAWS = [0, 0.35, -0.35, 0.7, -0.7];
  function faceShotFit(x, z, yaw0, D, y){
    if(typeof walls === 'undefined' || !walls || !walls.length) return { yaw: yaw0, dist: D };
    let best = null;
    for(const dy of FACE_SHOT_YAWS){
      const yaw = yaw0 + dy, f = camRay(x, z, yaw, D, y);
      const dist = f >= 1 ? D : D * f - 0.25;
      if(!best || dist > best.dist + 0.05) best = { yaw, dist };
      if(dist >= D) break;
    }
    return best.dist >= 0.9 ? best : null;
  }
  function reviewFaceFrame(){
    const kind = faceShotWanted();
    const ours = sceneShot && sceneShot.face;
    if(kind && !sceneShot){
      const ad = player.userData && player.userData.costume, P = ad && ad.P;
      if(!P || !P.head) return;
      P.head.getWorldPosition(_faceHead);
      const y0 = state.pos.y || 0;
      const fit = faceShotFit(_faceHead.x, _faceHead.z, player.rotation.y, faceShotDistance(), y0);
      if(!fit) return;   // 狭くて寄れない: いつものカメラのまま
      const facing = fit.yaw;   // 主人公の顔の向き(+z が前)。壁が近ければ左右へ少し回す
      const lookY = _faceHead.y - 0.12;   // 顔の少し下(会話の窓が画面の下を覆うので、顔を画面の上寄りの中央へ)
      sceneCamShot(_faceHead.x, _faceHead.z, 0.4, {
        y: y0, height: lookY - y0 + 0.12, dist: fit.dist, yaw: facing, face: true,
        look: { x: _faceHead.x, y: lookY, z: _faceHead.z }, hold: false, holdDialogue: kind === 'dialogue',
        pan: kind === 'victory' ? 0.35 : 0,   // 勝利は 1.2 秒しか無いので、0.35 秒で確実に寄る(会話はふつうの追い付き)
      });
      if(sceneShot && sceneShot.face && typeof walls !== 'undefined' && walls && walls.length){
        /* 今のカメラから寄りの位置までの直線が壁を横切るなら、動かさずに切り替える(壁の中を通る絵を出さない。レビューの指摘) */
        const tx = _faceHead.x + Math.sin(facing) * fit.dist, tz = _faceHead.z + Math.cos(facing) * fit.dist;
        if(cameraRayFraction(camera.position.x, camera.position.z, tx, tz, walls, undefined, y0) < 1) sceneShot.pan = 0.001;
      }
      if(sceneShot && sceneShot.face){
        if(kind !== 'dialogue') sceneShot.dur = Math.max(0.4, (_faceShotReq.until - performance.now()) / 1000);
        _faceShotKind = kind;
        document.documentElement.dataset.faceShot = kind;
      }
    } else if(!kind && ours){
      sceneShot = null;   // ふだんの追従へ(滑らかに戻る)
    }
    if(!sceneShot || !sceneShot.face){
      if(_faceShotKind){ _faceShotKind = null; delete document.documentElement.dataset.faceShot; }
    }
  }

  /* 上の帯: A / C の時(B は markReviewCostume)。モデル名・版・状態・読み込みの時間・FPS・描画 */
  var _reviewModelBadge, _reviewModelBadgeT;
  function markReviewModel(){
    const now = performance.now();
    if(_reviewModelBadge && now - _reviewModelBadgeT < 500) return;
    _reviewModelBadgeT = now;
    if(!_reviewModelBadge){
      _reviewModelBadge = document.createElement('div');
      _reviewModelBadge.id = 'review-model';
      _reviewModelBadge.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:3px 8px;'
        + 'font:11px/1.35 monospace;pointer-events:none;white-space:pre-wrap;color:#fff';
      document.body.appendChild(_reviewModelBadge);
    }
    const ps = (typeof perfStats === 'function') ? perfStats() : null;
    const info = renderer && renderer.info ? renderer.info.render : null;
    const tail = (ps && ps.fps ? ' · ' + ps.fps.toFixed(0) + 'fps' : '')
      + (info ? ' · ' + info.calls + ' draws · ' + (info.triangles / 1000).toFixed(1) + 'k tris' : '');
    let status = 'OK', line = '', err = null;
    if(reviewModel() === 'A'){
      line = '[REVIEW A] 本番の剣士(コードで組む姿・出荷中と同じ) · build ' + appBuildId() + ' · OK';
    } else {
      const d = reviewFaceDef(), st = hybridHeadState(reviewFaceUrl());
      err = st && st.status === 'error' ? st.error : (_reviewFace && _reviewFace.error) || null;
      status = err ? 'ERROR' : (st && st.status === 'ready' && _reviewFace && _reviewFace.applied) ? 'OK' : 'loading';
      line = '[REVIEW ' + reviewModel() + '] ' + d.file + ' · v ' + d.version + ' · ' + status + (st && st.ms ? ' · load ' + Math.round(st.ms) + 'ms' : '');
    }
    const lines = [line + tail];
    if(err) lines.push(reviewFaceUrl() + ' — ' + err + ' (nothing shown in its place)');
    _reviewModelBadge.textContent = lines.join('\n');
    _reviewModelBadge.style.background = err ? '#a01818' : 'rgba(20,40,70,0.78)';
    document.documentElement.dataset.reviewModel = reviewModel() + ':' + status;
  }

  /* 画面の下: A / B / C の切り替え(今のモデルは押せない)。顔確認モードの上にも出る */
  function mountReviewModelSwitch(){
    if(!reviewModel() || document.getElementById('review-model-switch')) return;
    const bar = document.createElement('div');
    bar.id = 'review-model-switch';
    bar.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:100000;display:flex;gap:4px;'
      + 'font:12px/1 sans-serif;padding-bottom:env(safe-area-inset-bottom)';
    REVIEW_MODELS.forEach(m => {
      const a = document.createElement(m.key === reviewModel() ? 'span' : 'a');
      a.textContent = m.label;
      a.dataset.reviewModel = m.key;
      if(m.key !== reviewModel()){
        const fp = new URLSearchParams(location.search).get('fp');
        a.href = location.pathname + m.query + (fp ? '&fp=' + encodeURIComponent(fp) : '');
      }
      a.style.cssText = 'padding:6px 9px;border-radius:6px;text-decoration:none;color:#fff;'
        + (m.key === reviewModel() ? 'background:#2d6cdf;font-weight:bold' : 'background:rgba(20,30,50,0.8)');
      bar.appendChild(a);
    });
    document.body.appendChild(bar);
  }
  if(reviewModel()){
    if(reviewModel() === 'C' || reviewModel() === 'D') loadHybridHead(reviewFaceUrl(), reviewFaceDef().mesh || 'HeadHybrid');
    if(document.body) mountReviewModelSwitch();
    else window.addEventListener('DOMContentLoaded', mountReviewModelSwitch);
  }
