  /* =========================================================
     描画の事前準備(ROAD-ENEMY-DESIGN-001 性能・章1 優先)

     iPhone で画質「軽」でも残っていた小さなカクつきの原因は、毎フレームの重さではなく「初めて見えた瞬間の一時の重さ」だった
     (.ai/reports/ROAD-ENEMY-DESIGN-001-perf.md):
       1) シェーダの作成: 世界を作った直後には、まだ一度も描いていない場所・物の材質(道の先のエリア・館の別の部屋・敵の輪郭線など)
          のシェーダが無い。初めて画面に入ったフレームで作られ、そのフレームが止まる(ヘッドレスの計測で 1 回 250〜550ms)
       2) 道の敵は戦闘の帯に入った時に作られる(buildEnemy)。作り直した形(19-foe-redesign.js)は見た目の型ごとに最初の 1 体で
          形を作るので、その出現のフレームが重い(1 体 8〜10ms。2 体目からは共有の形を使うので 1ms 前後)
     ここでは世界を作った後の最初の描画の前に、後から出る敵の試作を見えない所で 1 体ずつ作って形を用意し、
     世界全体(隠れているエリア・部屋も含む)と試作のシェーダを renderer.compile でまとめて作っておく。
     ゲームの挙動(敵の数・配置・AI・数値)には触れない: 試作は enemies に入れず、描かず、すぐ外す。
  ========================================================= */
  let renderWarmupPending = false;
  let lastRenderWarmup = null;   // 最後の事前準備の結果(計測の道具 perf-ch1.mjs が読む)
  /* 世界ごとの「後から作られる敵」の型(最初から置かれる敵は世界と一緒に作られているので要らない) */
  function warmupFoeVariants(key){
    if(key === 'road2'){
      const list = Object.keys(ROAD2_FOES).map(k => ROAD2_FOES[k]);
      list.push(ROAD2_GUARDIAN_FOE, ROAD2_BIGHORN);
      return list;
    }
    return [];
  }
  /* buildWorld の最後から: 次の描画の前に一度だけ行う(敵の見た目の差し込み foeVisualPass が当たった後) */
  function requestRenderWarmup(){ renderWarmupPending = true; resetFoeLightPad(); }
  const _warmV3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function runRenderWarmup(){
    renderWarmupPending = false;
    if(!renderer || !scene || !camera) return null;
    const t0 = performance.now();
    const p0 = renderer.info.programs ? renderer.info.programs.length : 0;
    const protos = [];
    const far = new THREE.Vector3(0, -500, 0);
    for(const v of warmupFoeVariants(currentWorldKey)){
      try{
        const en = buildEnemy(far, Object.assign({}, v));   // scene に足される。enemies には入れない
        en.group.visible = false;                           // 描かない(renderer.compile は見えない物の材質も作る)
        applyFoeVisual(en.group, _warmV3);                  // 戦闘で当たるのと同じ差し込みのシェーダにする
        protos.push(en.group);
      }catch(err){ console.warn('render warmup: foe', err); }
    }
    try{ renderer.compile(scene, camera); }catch(err){ console.warn('render warmup: compile', err); }
    /* 試作を外す。形(作り直しの共有の形は fdCache)と材質は破棄しない: 材質を dispose すると、使う物の無くなったシェーダが
       消され、戦闘で同じシェーダを作り直してしまう。試作の胴などの個別の形は一度も描いていない(GPU へ送っていない)ので、外すだけでよい */
    protos.forEach(gp => { if(gp.parent) gp.parent.remove(gp); });
    const res = { world: currentWorldKey, foes: protos.length, programs: [p0, renderer.info.programs ? renderer.info.programs.length : 0], ms: +(performance.now() - t0).toFixed(1) };
    lastRenderWarmup = res;
    if(state && state.debugMode) console.log('render warmup', res);
    return res;
  }

  /* =========================================================
     敵の点光源の数を据え置く(章1 のボス・中ボスの撃破、敵の消滅・湧き直し)

     three.js は「描画に集めた点光源の数」をシェーダに焼き込むので、数が 1 つ変わるだけで画面の全ての照らされる材質の
     シェーダが作り直される(02-world-common.js の館のランプ、13-update-loop.js の lightPool と同じ原因)。
     敵の体にも点光源がある(ボスのオーラ・射撃役の尾の火・燭台)。撃破で group.visible=false になる・湧き直しで戻る・
     召喚が外される たびに数が変わり、章1 の計測ではボス撃破の 1 フレームが 1.5〜4 秒(+10〜17 シェーダ)止まっていた
     (.ai/reports/ROAD-ENEMY-DESIGN-001-perf.md)。
     ここでは敵の点光源のうち、いま描画に数えられていない分だけ、強さ 0 の予備の点光源をシーンに点けて数を埋める。
     数はその世界で一度でも数えた最大から減らない。強さ 0 の光は見た目に何も足さない(館のランプの実測の通り)。
     敵の体・AI・判定・数値には触れない(敵の光そのものは動かさない)。
  ========================================================= */
  const foeLightPad = { seen: new Set(), spares: [], high: 0 };
  function foeLightCounted(l){
    if(!l.layers.test(camera.layers)) return false;
    for(let o = l; o; o = o.parent){ if(!o.visible) return false; if(o === scene) return true; }
    return false;   // シーンから外された
  }
  function resetFoeLightPad(){
    foeLightPad.spares.forEach(l => { if(l.parent) l.parent.remove(l); });
    foeLightPad.spares.length = 0; foeLightPad.seen.clear(); foeLightPad.high = 0;
  }
  function updateFoeLightPad(){
    if(!scene || !camera) return;
    const P = foeLightPad;
    for(let i = 0; i < enemies.length; i++){
      const en = enemies[i];
      if(!en || !en.group || en.__lightsSeen) continue;
      en.__lightsSeen = true;
      en.group.traverse(o => { if(o.isPointLight) P.seen.add(o); });
    }
    let n = 0;
    P.seen.forEach(l => { if(foeLightCounted(l)) n++; });
    if(n > P.high) P.high = n;
    const pad = P.high - n;
    while(P.spares.length < pad){
      const l = new THREE.PointLight(0xffffff, 0, 1);
      l.position.set(0, -200, 0);
      scene.add(l);
      P.spares.push(l);
    }
    for(let i = 0; i < P.spares.length; i++) P.spares[i].visible = i < pad;
  }
