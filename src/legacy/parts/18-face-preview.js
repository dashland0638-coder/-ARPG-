  /* =========================================================
     顔の確認のプレビュー(CHARACTER-VIS-002 T-2R-2 / DEC-038。?dev=1 の時だけ)
     T-2R-3 以降の顔の立体の変更を、Human が iPhone で正確な角度から確かめるための画面。
       ・8 職(4 基礎職 + 4 上位職)を切り替える
       ・正面 / 斜め45° / 横 / 下から / 後頭部 の 5 方向。ドラッグで左右に回せる(方向のボタンで正確な角度に戻る)
       ・顔の拡大 / 全身
       ・診断: 頭 = 赤・髪の殻 = 明るい緑・髪の房(前髪 / 横髪 / 後ろ髪)= 濃い緑(頭と髪の貫通を見る)。
         「帽子」(表示の切り替え。診断の色と別に使える: T-2R-3)を外すと、頭のピボットの子で頭・髪・目以外(帽子・フード、上位職で頭に載せた髪飾り・髭も)を隠す
         (戦騎士の装飾は waist に付くので隠れない)。武器は既定で隠す(顔の前に来るため)
       ・開いている間はキー入力をゲームへ渡さない(Esc で閉じる)
       ・比較(DEC-039 Head Redesign): 案2(縦長、ゲームと同じ)/ 案1 / 前の版(候補 B の V3)。組み立ての間だけ devHeadCompare・
         headV3Variant を差し替えて戻す(ゲームの姿は常に新しい頭)
       ・頭蓋単体(髪・帽子・首から下を隠す)・ワイヤー(頭の面を線で)・均一照明(陰影で形をごまかさない)
     ゲームのシーン・プレイヤー・カメラには触れない: 自分のシーンとレンダラーを持ち、確認用の姿は
     buildPlayer()(本物の組み立て)で作る。buildPlayer / applyJobPromotionVisual が書く共有変数
     (playerMixerParts・player・state.job・state.classDef)は組み立ての間だけ差し替えて必ず戻し
     (applyJobPromotionVisual は _jobDecorLastFacing も null にするが、ゲームの旋回の検出が 1 フレーム止まるだけ)、
     ゲームのシーンへ足された部品は確認用のシーンへ移す。影の旅人は対象外(8 職に含めない)。
     本番の URL では入口も出さない(DEV_UI)。
     体型の比較(CHARACTER-BODY-001。Phase 1 の比較 → Phase 2 で 5.0 を採用): 旧 4.75 / 4.5 / 5.0(採用 = ゲームの BUILD)/ 5.5 頭身。
       組み立ての間だけ BUILD[基礎職] を core/body-proportion.js の行へ差し替えて戻す(ゲームの BUILD は変わらない。
       影の旅人は 8 職に含めないので差し替わらない)。姿勢 = 組み立てたまま / A ポーズ / 待機(STANCE)/ 踏み込み・
       ひねり・跳躍(その職の CLIPS から機械的に選んだ 1 フレーム。新しいモーションは作らない)。「並べる」で 4 体を横に並べる */
  const FACE_PREVIEW_VIEWS = [
    // yaw: 姿の正面(+Z)からの角度、elev: 見上げ / 見下ろし(度、負 = 下から)
    { key:'front', label:'正面',  yaw:0,   elev:4 },
    { key:'q45',   label:'45°',   yaw:45,  elev:4 },
    { key:'side',  label:'横',    yaw:90,  elev:2 },
    { key:'below', label:'下から', yaw:20,  elev:-32 },
    { key:'back',  label:'後頭部', yaw:180, elev:8 },
  ];
  const FACE_PREVIEW_CLASSES = ['warrior', 'mage', 'archer', 'rogue'];
  let facePreview = null;   // 開いている間だけ { overlay, renderer, scene, camera, fig, ... }
  // 'current' = ゲームの BUILD(Phase 2 の 5.0 頭身)。'legacy' = 旧 4.75 頭身の行。4.5 / 5.5 は旧の行から作る比較の案
  const FACE_PREVIEW_BODIES = [
    { key:'legacy', label:'旧4.75' }, { key:'4.5', label:'4.5' }, { key:'current', label:'5.0採用' }, { key:'5.5', label:'5.5' },
  ];
  function facePreviewBodyRow(classKey, bodyKey){
    const legacy = BODY_LEGACY_475[classKey];
    if(!legacy || bodyKey === 'current') return null;
    if(bodyKey === 'legacy') return Object.assign({}, legacy);
    if(!BODY_PROTO_SPECS[bodyKey] || bodyKey === BODY_STANDARD_KEY) return null;
    return makeBodyProtoRow(legacy, BODY_PROTO_SPECS[bodyKey], BODY_LEGACY_475.warrior);
  }
  const FACE_PREVIEW_POSES = [
    { key:'rest',  label:'組立のまま' },
    { key:'apose', label:'Aポーズ' },
    { key:'idle',  label:'待機' },
    { key:'lunge', label:'踏み込み' },
    { key:'twist', label:'ひねり' },
    { key:'jump',  label:'跳躍' },
  ];
  const FACE_PREVIEW_LINEUP_GAP = 1.6;   // 並べる時の間隔(m)

  function facePreviewJobs(){
    const list = [];
    FACE_PREVIEW_CLASSES.forEach(key=>{
      const c = CLASSES[key];
      if(!c) return;
      list.push({ id:key, classKey:key, job:null, label:c.name });
      const uj = upperJobFor(key);
      if(uj) list.push({ id:uj.key, classKey:key, job:uj.key, label:uj.name });
    });
    return list;
  }
  function facePreviewGender(classKey){
    const cast = CHAPTER_CAST.find(c => c && c.classKey === classKey);
    return cast ? cast.gender : 'male';
  }

  /* 確認用の姿を本物の組み立てで作る。共有変数は必ず戻す */
  function buildFacePreviewFigure(entry, previewScene, bodyKey){
    const saved = { parts: playerMixerParts, player, job: state.job, classDef: state.classDef, variant: headV3Variant, compare: devHeadCompare };
    const before = new Set(scene.children);
    let group = null, parts = null, savedRow = null, moved = [];
    const bk = entry.classKey;   // 基礎職の BUILD のキー(上位職も同じ。影の旅人はここに来ない)
    try{
      // 体型の比較: 組み立ての間だけ BUILD[基礎職] を試作の行へ。本物の行の整合は先に確かめる
      // (checkBuild はキーごとに 1 回なので、試作の行で本物のキーに印を付けない)
      const row = bodyKey ? facePreviewBodyRow(bk, bodyKey) : null;
      if(row && BUILD[bk]){
        checkBuild(bk, BUILD[bk]);
        savedRow = BUILD[bk];
        checkBuild(`${bk}@${bodyKey}`, row);
        BUILD[bk] = row;
        sheetBodySuppressed = true;   // 比べる試作の行を ?body=sheet(設定画の体)で上書きしない
      }
      playerMixerParts = {};
      // 比較(DEC-039 Head Redesign、顔確認モードだけ): 'prev' = 前の版(候補 B の V3)、それ以外 = 新しい頭(V4)
      devHeadCompare = facePreview && (facePreview.compare === 'prev' || facePreview.compare === 'v4a') ? facePreview.compare : null;
      headV3Variant = 'B';
      const cd = Object.assign({}, CLASSES[entry.classKey]);
      state.classDef = cd;
      state.job = entry.job;
      group = buildPlayer(cd, facePreviewGender(entry.classKey));
      player = group;
      if(entry.job) applyJobPromotionVisual();
      // 比較(試作の体型・前の版の頭)はレガシーの体の違いを見るもの。新メイン衣装で覆わない
      if((row || devHeadCompare) && group.userData.costume) group.userData.costume.forceLegacy = true;
      parts = playerMixerParts;
    } finally {
      sheetBodySuppressed = false;
      playerMixerParts = saved.parts;
      player = saved.player;
      state.job = saved.job;
      state.classDef = saved.classDef;
      headV3Variant = saved.variant;
      devHeadCompare = saved.compare;
      if(savedRow) BUILD[bk] = savedRow;
      // ゲームのシーンへ足された部品(姿そのもの・上位職のオーラ等)を確認用のシーンへ移す。組み立ての途中で
      // 例外が出ても、ゲームのシーンに残さない(T-2R-2 Review S-1)
      moved = scene.children.filter(o => !before.has(o));
      moved.forEach(o=>{ scene.remove(o); previewScene.add(o); });
    }
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    // X 線シェル(壁越しの表示用)は確認用のシーンでは使わない
    group.traverse(n=>{ if(n.userData && n.userData.isXray) n.visible = false; });
    group.updateMatrixWorld(true);
    return { group, parts, extras: moved.filter(o => o !== group), bodyKey: bodyKey || 'current' };
  }
  function disposeFacePreviewFigure(fp){
    (fp.figs || []).forEach(f=>{
      // 全身ワイヤーの複製: 元の Material へ戻してから(元は下の片付けで解放される)複製だけを解放する(Review Minor-1)
      f.group.traverse(n=>{
        if(n.userData.fpBaseMat){ n.material = n.userData.fpBaseMat; n.userData.fpBaseMat = null; }
        if(n.userData.fpWireMat){ n.userData.fpWireMat.dispose(); n.userData.fpWireMat = null; }
      });
      [f.group, ...f.extras].forEach(o=>{
        if(o.parent) o.parent.remove(o);
        disposePlayerPartTree(o, f.parts);
      });
      if(f.wireMat) f.wireMat.dispose();
    });
    fp.figs = [];
    fp.fig = null;
  }

  const pivotOf = P => P && P.headLookPivot;
  /* 診断の表示: 頭 = 赤、髪の殻 = 緑。帽子・フード(頭のピボットの子で、頭・髪・目以外)を隠す */
  function applyFacePreviewDiag(fp){
    (fp.figs || []).forEach(f => applyFacePreviewFigDiag(fp, f));
  }
  function applyFacePreviewFigDiag(fp, fig){
    const P = fig.parts, hg = P.headGroupParts || [];
    const head = hg[0], hair = hg[1];
    // 髪の房(前髪・横髪・後ろ髪)。殻(明るい緑)と区別できるよう濃い緑にする(T-2R-2 Review S-2)
    const strands = [...(P.bangMeshes || []), ...(P.sideHairMeshes || []), ...(P.backHairMeshes || [])];
    if(!fig.diagMats){
      fig.diagMats = new Map();
      [head, hair, ...strands].forEach(m=>{ if(m) fig.diagMats.set(m, m.material); });
    }
    if(!fp.diagRed){
      fp.diagRed = new THREE.MeshBasicMaterial({ color:0xff2020 });
      fp.diagGreen = new THREE.MeshBasicMaterial({ color:0x20d040 });
      fp.diagStrand = new THREE.MeshBasicMaterial({ color:0x0a7a28 });
    }
    const on = fp.diag !== 'off';
    if(head) head.material = on ? fp.diagRed : fig.diagMats.get(head);
    if(hair) hair.material = on ? fp.diagGreen : fig.diagMats.get(hair);
    strands.forEach(m=>{ if(m) m.material = on ? fp.diagStrand : fig.diagMats.get(m); });
    // 頭蓋単体: 髪(殻・房)も隠す。ワイヤー: 頭の面を線で(頭の Material は確認用の姿だけのもの)
    [hair, ...strands].forEach(m=>{ if(m) m.visible = !fp.skull; });
    // 頭蓋単体: 首から下(胴・襟・腕・脚・武器)も隠す。頭のピボットの外のメッシュ(Review M-3: 襟が顎を隠していた)
    if(pivotOf(P)){
      const inPivot = new Set(); pivotOf(P).traverse(n => inPivot.add(n));
      fig.group.traverse(n=>{
        if(!n.isMesh || inPivot.has(n) || n.userData.isOutline || n.userData.isXray) return;
        if(n.userData.facePreviewBodyVisible == null) n.userData.facePreviewBodyVisible = n.visible;
        // 素体(体型の比較): 衣装(コート・パンツ・肩当て・ベルト等)を隠し、体のメッシュ(buildPlayer の markBodyCore)だけ残す
        n.visible = (fp.skull || (fp.bare && !n.userData.bodyCore)) ? false : n.userData.facePreviewBodyVisible;
      });
    }
    if(head && fp.wire && !on){
      // 肌の Material は首・手と共有なので、頭だけ複製した Material を線にする
      if(!fig.wireMat){ fig.wireMat = fig.diagMats.get(head).clone(); fig.wireMat.wireframe = true; }
      head.material = fig.wireMat;
    }
    // 素体: シーン直下の装飾(上位職のオーラ等)も隠す
    fig.extras.forEach(e=>{
      if(e.userData.fpExtraVisible == null) e.userData.fpExtraVisible = e.visible;
      e.visible = fp.bare ? false : e.userData.fpExtraVisible;
    });
    // 体型の比較のワイヤー: 全身の形(胴・骨盤・脚・腕)を線で見る。Material は確認用の姿の複製だけを線にする
    applyFacePreviewBodyWire(fp, fig);
    const pivot = P.headLookPivot;
    if(pivot){
      const keepSet = new Set([...hg]);
      pivot.children.forEach(c=>{
        if(keepSet.has(c) || c.userData.isOutline || c.userData.isXray) return;
        if(c.userData.facePreviewVisible == null) c.userData.facePreviewVisible = c.visible;
        c.visible = (fp.hat && !fp.skull && !fp.bare) ? c.userData.facePreviewVisible : false;
      });
    }
  }

  function facePreviewTarget(fp){
    const P = fp.fig.parts, B = P.build || BUILD.warrior;
    const head = (P.headGroupParts || [])[0];
    if(fp.zoom === 'mask' && head){
      // 表情一覧: 目・口が読めるよう、顔(目から顎)が枠の縦の 約 70%(頭の中心より少し下を見る)
      const p = new THREE.Vector3();
      head.getWorldPosition(p);
      p.y -= B.headR * 0.40;
      // 横・45°: 頭の中心のままだと顔が枠の外へ出る。見る角度の分だけ顔の側(頭の +Z)へ寄せる
      const v = FACE_PREVIEW_VIEWS.find(x => x.key === fp.view) || FACE_PREVIEW_VIEWS[0];
      const k = Math.abs(Math.sin(THREE.MathUtils.degToRad(v.yaw + (fp.yawOffset || 0))));
      if(k > 0.01){
        const q = new THREE.Quaternion();
        head.getWorldQuaternion(q);
        p.add(new THREE.Vector3(0, 0, B.headR * 0.45 * k).applyQuaternion(q));
      }
      return { target:p, dist: 0.55 * B.headR * 2 / 0.40 / (2*Math.tan(THREE.MathUtils.degToRad(fp.camera.fov/2))) };
    }
    if(fp.zoom === 'face' && head){
      const p = new THREE.Vector3();
      head.getWorldPosition(p);
      // 頭の高さ(2 × headR)が画面の縦の 約 40%
      return { target:p, dist: B.headR * 2 / 0.40 / (2*Math.tan(THREE.MathUtils.degToRad(fp.camera.fov/2))) };
    }
    const h = B.stature || 2.5;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fp.camera.fov/2));
    let dist = h * 1.15 / (2*tanHalf);
    let cx = 0;
    if(fp.lineup && fp.figs.length > 1){
      // 4 体の横幅が画面に収まる距離(縦長の iPhone では横幅で決まる)
      const span = FACE_PREVIEW_LINEUP_GAP * (fp.figs.length - 1) + 1.0;
      dist = Math.max(dist, span * 1.08 / (2*tanHalf*Math.max(0.2, fp.camera.aspect)));
      cx = FACE_PREVIEW_LINEUP_GAP * (fp.figs.length - 1) / 2;
    }
    return { target:new THREE.Vector3(cx, h*0.5, 0), dist };
  }
  function placeFacePreviewCamera(fp){
    if(!fp.fig) return;
    const v = FACE_PREVIEW_VIEWS.find(x => x.key === fp.view) || FACE_PREVIEW_VIEWS[0];
    const { target, dist } = facePreviewTarget(fp);
    /* 並べる時: 横に並んだ 4 体を横・45° から見ると重なるので、カメラは正面に置いたまま 4 体を同じ角度だけ回す
       (姿に対する見る角度は 1 体の時と同じ) */
    const lineup = fp.lineup && fp.figs.length > 1;
    const figYaw = lineup ? THREE.MathUtils.degToRad(v.yaw + fp.yawOffset) : 0;
    fp.figs.forEach(f=>{ f.group.rotation.y = -figYaw; f.group.updateMatrixWorld(true); });
    if(fp.floor){
      fp.floor.position.x = target.x;
      fp.floor.scale.x = lineup ? (FACE_PREVIEW_LINEUP_GAP * (fp.figs.length - 1) + 2.0) / 2.8 : 1;
    }
    const yaw = lineup ? 0 : THREE.MathUtils.degToRad(v.yaw + fp.yawOffset), elev = THREE.MathUtils.degToRad(v.elev);
    fp.camera.position.set(
      target.x + Math.sin(yaw)*Math.cos(elev)*dist,
      target.y + Math.sin(elev)*dist,
      target.z + Math.cos(yaw)*Math.cos(elev)*dist);
    fp.camera.lookAt(target);
    fp.label.textContent = `${fp.entry.label} / ${v.label}${fp.yawOffset ? ` ${fp.yawOffset > 0 ? '+' : ''}${Math.round(fp.yawOffset)}°` : ''}`
      + ` / ${fp.compare === 'prev' ? '前の版' : fp.compare === 'v4a' ? '案1' : '案2'} / ${fp.zoom === 'face' ? '顔' : '全身'}${fp.diag === 'off' ? '' : ' / 診断'}${fp.skull ? ' / 頭蓋' : fp.hat ? '' : ' / 帽子なし'}${fp.wire ? ' / 線' : ''}${fp.flat ? ' / 均一' : ''}`;
    // 体型の比較の読み取り(頭身・股下・姿勢の出どころ)は別の行に出す(上の行は 1 行で省略されるため)
    fp.bodyInfo.textContent = facePreviewBodyLabel(fp) + facePreviewReviewLabel(fp);
  }
  function setFacePreviewEntry(fp, entry){
    closeExpressionSheet(fp);   // 一覧は撮った時の姿のもの。姿を変えたら閉じる
    disposeFacePreviewFigure(fp);
    fp.entry = entry;
    try{
      const keys = fp.lineup ? FACE_PREVIEW_BODIES.map(b => b.key) : [fp.body];
      keys.forEach((k, i)=>{
        const f = buildFacePreviewFigure(entry, fp.scene, k);
        f.slot = i;
        fp.figs.push(f);
        applyFacePreviewPose(fp, f);
      });
      fp.fig = fp.figs.find(f => f.bodyKey === fp.body) || fp.figs[0];
    }catch(err){
      // 組み立てに失敗した: 途中で移した部品を片付け、上端に出す(黙って空にしない)
      fp.scene.children.filter(o => o.userData.facePreviewFixed !== true).forEach(o => fp.scene.remove(o));
      fp.label.textContent = `${entry.label}: 組み立てに失敗 (${err && err.message || err})`;
      console.error(err);
      return;
    }
    applyFacePreviewDiag(fp);
    applyFacePreviewWeapon(fp);
    placeFacePreviewCamera(fp);
    fp.root.querySelectorAll('[data-fp-job]').forEach(b => b.classList.toggle('selected', b.dataset.fpJob === entry.id));
  }
  function resizeFacePreview(fp){
    const w = fp.stage.clientWidth || window.innerWidth, h = fp.stage.clientHeight || 300;
    fp.renderer.setSize(w, h, false);
    fp.camera.aspect = w / h;
    fp.camera.updateProjectionMatrix();
    placeFacePreviewCamera(fp);
  }

  /* CHARACTER-REBUILD-004-G: 実機確認 URL の時、姿に付いた作業用 GLB の名前・commit・版・状態 */
  function facePreviewReviewLabel(fp){
    const ad = fp.fig && fp.fig.group && fp.fig.group.userData.costume;
    if(!ad || !ad.review) return '';
    const st = costumeAssetState(ad.url);
    const s = ad.failed || (st && st.status === 'error') ? 'ERROR' : ad.mode === COSTUME_MAIN ? 'OK' : (st ? st.status : 'loading');
    fp.bodyInfo.style.whiteSpace = 'pre-line';   // 縦向きでも省略されないよう 2 行目に
    fp.bodyInfo.style.overflow = 'visible';
    return `\n[REVIEW] ${ad.def.file} ${ad.def.commit} v${ad.def.version} ${s}`;
  }

  function openFacePreview(){
    if(!DEV_UI || facePreview) return;
    const root = document.createElement('div');
    root.id = 'face-preview';
    root.innerHTML = `
      <div class="fp-head"><span class="fp-label"></span><button type="button" class="fp-btn fp-close" data-fp-close>閉じる</button></div>
      <div class="fp-body-info"></div>
      <div class="fp-stage"></div>
      <div class="fp-controls">
        <div class="fp-row fp-jobs"></div>
        <div class="fp-row fp-views"></div>
        <div class="fp-row fp-exprs"></div>
        <div class="fp-row">
          <button type="button" class="fp-btn" data-fp-compare="new">頭 案2(縦長・ゲーム)</button>
          <button type="button" class="fp-btn" data-fp-compare="v4a">頭 案1</button>
          <button type="button" class="fp-btn" data-fp-compare="prev">前の版(候補B)</button>
          <button type="button" class="fp-btn" data-fp-skull>頭蓋単体</button>
          <button type="button" class="fp-btn" data-fp-wire>ワイヤー</button>
          <button type="button" class="fp-btn" data-fp-flat>均一照明</button>
        </div>
        <div class="fp-row">
          <button type="button" class="fp-btn" data-fp-zoom="face">顔</button>
          <button type="button" class="fp-btn" data-fp-zoom="body">全身</button>
          <button type="button" class="fp-btn" data-fp-diag="off">通常</button>
          <button type="button" class="fp-btn" data-fp-diag="on">頭赤・髪緑</button>
          <button type="button" class="fp-btn" data-fp-hat>帽子</button>
          <button type="button" class="fp-btn" data-fp-weapon>武器</button>
        </div>
        <div class="fp-row fp-bodies" aria-label="体型"></div>
        <div class="fp-row fp-poses" aria-label="姿勢"></div>
      </div>`;
    document.body.appendChild(root);
    const stage = root.querySelector('.fp-stage');
    const renderer = new THREE.WebGLRenderer({ antialias:true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;      // ゲームのレンダラーと同じ色の扱い(02-world-common.js)
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    stage.appendChild(renderer.domElement);
    const pscene = new THREE.Scene();
    pscene.background = new THREE.Color(0x30353f);
    // 顔の立体(頬・鼻筋・顎)の陰影が読めるよう、環境光を控えめにして主光の差を付ける(T-2R-3)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x404858, 0.9);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 5, 4);
    const rim = new THREE.DirectionalLight(0xbfd0ff, 0.6);
    rim.position.set(-3, 3, -4);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32), new THREE.MeshBasicMaterial({ color:0x262a32 }));
    floor.rotation.x = -Math.PI/2;
    [hemi, key, rim, floor].forEach(o=>{ o.userData.facePreviewFixed = true; pscene.add(o); });
    const fp = facePreview = {
      root, stage, renderer, scene:pscene, camera:new THREE.PerspectiveCamera(30, 1, 0.02, 100),
      label: root.querySelector('.fp-label'), bodyInfo: root.querySelector('.fp-body-info'), fig:null, entry:null,
      view:'front', zoom:'face', diag:'off', hat:true, weapon:false, compare:'new', skull:false, wire:false, flat:false, yawOffset:0, raf:0, drag:null,
      figs:[], body:'current', pose:'rest', lineup:false, bare:false, bodyWire:false, noAnkle:false, noIK:false,
      lights:{ hemi, key, rim }, floor,
    };
    const jobs = facePreviewJobs();
    const jobRow = root.querySelector('.fp-jobs'), viewRow = root.querySelector('.fp-views');
    jobs.forEach(j=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpJob = j.id; b.textContent = j.label;
      b.addEventListener('click', ()=> setFacePreviewEntry(fp, j));
      jobRow.appendChild(b);
    });
    FACE_PREVIEW_VIEWS.forEach(v=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpView = v.key; b.textContent = v.label;
      b.addEventListener('click', ()=>{ fp.view = v.key; fp.yawOffset = 0; refreshFacePreviewButtons(fp); placeFacePreviewCamera(fp); });
      viewRow.appendChild(b);
    });
    // CHARACTER-REBUILD-005 Phase C: 表情(顔の骨のある GLB の姿だけ動く。レガシーの姿は変わらない)
    const exprRow = root.querySelector('.fp-exprs');
    exprRow.hidden = true;   // 顔の骨のある姿(作業用 GLB)が出た時だけ見せる(レガシーの姿では表示の領域を狭めない)
    ALL_EXPRESSIONS.forEach(e=>{   // 基本 6 表情 + 派生(苦痛)。一覧は基本 6 表情だけ
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpExpr = e; b.textContent = EXPRESSION_LABELS[e];
      b.addEventListener('click', ()=>{ fp.expr = e; closeExpressionSheet(fp); refreshFacePreviewButtons(fp); });
      exprRow.appendChild(b);
    });
    // CHARACTER-REBUILD-007: 顔のテクスチャ(D)だけにある表情(目閉じ・ダメージ)。D の姿の時だけ見せる
    FACE_TEXTURE_EXPRESSIONS.filter(e => !ALL_EXPRESSIONS.includes(e)).forEach(e=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpExpr = e; b.dataset.fpExprExtra = '1'; b.hidden = true;
      b.textContent = FACE_TEXTURE_LABELS[e];
      b.addEventListener('click', ()=>{ fp.expr = e; closeExpressionSheet(fp); refreshFacePreviewButtons(fp); });
      exprRow.appendChild(b);
    });
    {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpExprSheet = '1'; b.textContent = '表情一覧';
      b.addEventListener('click', ()=>{ if(fp.sheetEl) closeExpressionSheet(fp); else openExpressionSheet(fp); refreshFacePreviewButtons(fp); });
      exprRow.appendChild(b);
    }
    const bodyRow = root.querySelector('.fp-bodies'), poseRow = root.querySelector('.fp-poses');
    FACE_PREVIEW_BODIES.forEach(bd=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpBody = bd.key; b.textContent = bd.label;
      // 体型を選んだら全身で見る(顔の拡大のままだと体型が見えない)
      b.addEventListener('click', ()=>{ fp.body = bd.key; fp.zoom = 'body'; refreshFacePreviewButtons(fp); setFacePreviewEntry(fp, fp.entry); });
      bodyRow.appendChild(b);
    });
    [['lineup', '並べる'], ['bare', '素体'], ['bodyWire', '全身ワイヤー']].forEach(([key, label])=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpToggle = key; b.textContent = label;
      b.addEventListener('click', ()=>{
        fp[key] = !fp[key];
        if(key === 'lineup' && fp.lineup) fp.zoom = 'body';
        refreshFacePreviewButtons(fp);
        if(key === 'lineup') setFacePreviewEntry(fp, fp.entry);
        else { applyFacePreviewDiag(fp); placeFacePreviewCamera(fp); }
      });
      bodyRow.appendChild(b);
    });
    FACE_PREVIEW_POSES.forEach(ps=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpPose = ps.key; b.textContent = ps.label;
      b.addEventListener('click', ()=>{ fp.pose = ps.key; refreshFacePreviewButtons(fp); setFacePreviewEntry(fp, fp.entry); });
      poseRow.appendChild(b);
    });
    /* 足の比較(CHARACTER-BODY-001 A / B。ゲームには関係しない): 1 つのボタンで「足首 + 接地の補正」→「足首だけ」→「どちらも無し」を
       切り替える(縦画面で姿勢の行を 1 行に収めるため)。fp.noIK = 接地の補正なし、fp.noAnkle = 足首(と接地の補正)なし */
    {
      const FEET = [['ab', '足 A+B'], ['a', '足 A'], ['none', '足 off']];
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'fp-btn'; b.dataset.fpFeet = 'ab'; b.textContent = FEET[0][1];
      b.addEventListener('click', ()=>{
        const i = (FEET.findIndex(f => f[0] === b.dataset.fpFeet) + 1) % FEET.length;
        b.dataset.fpFeet = FEET[i][0]; b.textContent = FEET[i][1];
        fp.noIK = FEET[i][0] !== 'ab'; fp.noAnkle = FEET[i][0] === 'none';
        refreshFacePreviewButtons(fp); setFacePreviewEntry(fp, fp.entry);
      });
      poseRow.appendChild(b);
    }
    root.querySelectorAll('[data-fp-zoom]').forEach(b => b.addEventListener('click', ()=>{
      fp.zoom = b.dataset.fpZoom; refreshFacePreviewButtons(fp); placeFacePreviewCamera(fp);
    }));
    root.querySelectorAll('[data-fp-diag]').forEach(b => b.addEventListener('click', ()=>{
      fp.diag = b.dataset.fpDiag; refreshFacePreviewButtons(fp); applyFacePreviewDiag(fp); placeFacePreviewCamera(fp);
    }));
    root.querySelectorAll('[data-fp-compare]').forEach(b => b.addEventListener('click', ()=>{
      fp.compare = b.dataset.fpCompare; refreshFacePreviewButtons(fp); setFacePreviewEntry(fp, fp.entry);
    }));
    root.querySelector('[data-fp-skull]').addEventListener('click', ()=>{ fp.skull = !fp.skull; refreshFacePreviewButtons(fp); applyFacePreviewDiag(fp); placeFacePreviewCamera(fp); });
    root.querySelector('[data-fp-wire]').addEventListener('click', ()=>{ fp.wire = !fp.wire; refreshFacePreviewButtons(fp); applyFacePreviewDiag(fp); placeFacePreviewCamera(fp); });
    root.querySelector('[data-fp-flat]').addEventListener('click', ()=>{ fp.flat = !fp.flat; refreshFacePreviewButtons(fp); applyFacePreviewLights(fp); placeFacePreviewCamera(fp); });
    root.querySelector('[data-fp-hat]').addEventListener('click', ()=>{
      fp.hat = !fp.hat; refreshFacePreviewButtons(fp); applyFacePreviewDiag(fp); placeFacePreviewCamera(fp);
    });
    root.querySelector('[data-fp-weapon]').addEventListener('click', ()=>{
      fp.weapon = !fp.weapon; refreshFacePreviewButtons(fp); applyFacePreviewWeapon(fp);
    });
    root.querySelector('[data-fp-close]').addEventListener('click', closeFacePreview);
    // 一覧を出している間に他のボタン(向き・寄り・診断・体型など)を押したら、一覧を閉じてから効かせる
    // (一覧は撮った時の姿・向きのもの。覆ったままだとボタンが効いていないように見える)
    root.addEventListener('click', e=>{
      const b = e.target.closest && e.target.closest('.fp-btn');
      if(b && fp.sheetEl && !b.hasAttribute('data-fp-expr-sheet') && !b.hasAttribute('data-fp-close')){
        closeExpressionSheet(fp); refreshFacePreviewButtons(fp);
      }
    }, true);
    // ドラッグで左右に回す(方向のボタンで 0 に戻る)
    const cv = renderer.domElement;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e=>{ fp.drag = { x:e.clientX, base:fp.yawOffset }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e=>{
      if(!fp.drag) return;
      fp.yawOffset = Math.max(-180, Math.min(180, fp.drag.base - (e.clientX - fp.drag.x) * 0.5));
      placeFacePreviewCamera(fp);
    });
    const endDrag = ()=>{ fp.drag = null; };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);
    /* 開いている間はキーをゲームへ渡さない(メニューの上で開いて Esc を押すとゲームが再開しうる)。Esc で閉じる */
    fp.onKey = e=>{
      e.stopPropagation();
      if(e.key === 'Escape'){ e.preventDefault(); closeFacePreview(); }
    };
    document.addEventListener('keydown', fp.onKey, true);
    fp.onResize = ()=> resizeFacePreview(fp);   // 一覧は閉じない(Safari はスクロールでアドレスバーが出入りし resize が来る)
    window.addEventListener('resize', fp.onResize);
    refreshFacePreviewButtons(fp);
    setFacePreviewEntry(fp, jobs[0]);
    resizeFacePreview(fp);
    const loop = ()=>{
      if(facePreview !== fp) return;
      let hasFace = false;
      let texFace = false;
      (fp.figs || []).forEach(f => {
        const pf = f.group.userData.costume && f.group.userData.costume.plateFace;
        if(pf && pf.kind === 'texture') texFace = true;
        if(setCostumeExpression(f.group, fp.expr || 'neutral')) hasFace = true;   // 表情(顔の骨の無い姿は何もしない)
      });
      if(exprRowOf(fp).hidden === hasFace){ exprRowOf(fp).hidden = !hasFace; resizeFacePreview(fp); }
      exprRowOf(fp).querySelectorAll('[data-fp-expr-extra]').forEach(b => { if(b.hidden === texFace) b.hidden = !texFace; });
      syncCostumes(fp.scene, fp.camera, fp.renderer);   // 新メイン衣装の骨(20-character-costume.js)
      if(!fp.sheetEl) fp.renderer.render(fp.scene, fp.camera);   // 一覧が前を覆っている間は描かない(iPhone の負荷)
      // 実機確認: 作業用 GLB の状態(loading → OK / ERROR)を情報行へ 0.5 秒ごとに反映
      const t = performance.now();
      if(!fp.reviewT || t - fp.reviewT > 500){
        fp.reviewT = t;
        const rl = facePreviewReviewLabel(fp);
        if(rl){ fp.bodyInfo.textContent = facePreviewBodyLabel(fp) + rl; document.documentElement.dataset.reviewCostumePreview = rl.includes(' OK') ? 'OK' : rl.includes('ERROR') ? 'ERROR' : 'loading'; }
      }
      fp.raf = requestAnimationFrame(loop);
    };
    loop();
    window.__facePreview = fp;   // E2E 用の参照(?dev=1 の時だけ)
  }
  /* CHARACTER-REBUILD-005 Phase C: 表情一覧(6 表情 × 正面・45°・横)。今の姿・今の照明のまま 1 枚ずつ描いて並べる。
     顔の骨のある姿だけ。撮り終えたら元の向き・表情・大きさへ戻す */
  const EXPRESSION_SHEET_VIEWS = ['front', 'q45', 'side'];
  function openExpressionSheet(fp){
    const fig = fp.fig;
    const cos = fig && fig.group.userData.costume;
    if(fp.lineup || !fig || !cos || !(cos.face || cos.plateFace)) return false;   // 顔の骨(B)か板の顔(A / C、CHARACTER-REBUILD-006)
    fp.sheetLods = [];
    const saved = { view: fp.view, yaw: fp.yawOffset, zoom: fp.zoom, expr: fp.expr || 'neutral' };
    // 顔のテクスチャ(D)は 9 表情(基本 6 + 目閉じ・ダメージ・苦痛)、他は基本 6 表情
    const sheetExprs = cos.plateFace && cos.plateFace.kind === 'texture' ? FACE_TEXTURE_EXPRESSIONS : EXPRESSIONS;
    const cols = EXPRESSION_SHEET_VIEWS.length, rows = sheetExprs.length;
    const sw = fp.stage.clientWidth || 360;
    const tile = Math.max(96, Math.floor(sw / cols));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const label = Math.round(16 * dpr);
    const cv = document.createElement('canvas');
    cv.width = tile * cols * dpr; cv.height = (tile * dpr + label) * rows;
    const g = cv.getContext('2d');
    g.fillStyle = '#30353f'; g.fillRect(0, 0, cv.width, cv.height);
    g.font = `${Math.round(12 * dpr)}px sans-serif`; g.textBaseline = 'middle';
    fp.zoom = 'mask'; fp.yawOffset = 0;
    fp.renderer.setSize(tile, tile, false);
    fp.camera.aspect = 1; fp.camera.updateProjectionMatrix();
    try{
      sheetExprs.forEach((e, r)=>{
        setCostumeExpression(fig.group, e, { instant: true });
        const y0 = r * (tile * dpr + label);
        g.fillStyle = '#e8e8e8'; g.fillText(`${EXPRESSION_LABELS[e] || FACE_TEXTURE_LABELS[e]} (${e})`, 6 * dpr, y0 + label / 2);
        EXPRESSION_SHEET_VIEWS.forEach((vk, c)=>{
          fp.view = vk;
          placeFacePreviewCamera(fp);
          // LOD は画面に映る大きさで選ぶ(costumeScreenFrac)。カメラの行列を今の位置へ更新してから選ばないと、
          // 前の枠の位置で計算して近景でも LOD1 になる
          fp.camera.updateMatrixWorld(true);
          syncCostumes(fp.scene, fp.camera, fp.renderer);
          fp.sheetLods.push(cos.inst ? cos.inst.lod : null);   // 板の顔(A / C)は GLB の衣装を持たない
          fp.renderer.render(fp.scene, fp.camera);
          g.drawImage(fp.renderer.domElement, c * tile * dpr, y0 + label, tile * dpr, tile * dpr);
        });
      });
    } finally {
      fp.view = saved.view; fp.yawOffset = saved.yaw; fp.zoom = saved.zoom;
      setCostumeExpression(fig.group, saved.expr, { instant: true });
      resizeFacePreview(fp);
    }
    const wrap = document.createElement('div');
    wrap.className = 'fp-sheet';
    const head = document.createElement('div');
    head.className = 'fp-sheet-head';
    head.textContent = EXPRESSION_SHEET_VIEWS.map(k => (FACE_PREVIEW_VIEWS.find(v => v.key === k) || {}).label).join(' / ');
    cv.style.width = `${tile * cols}px`;
    wrap.appendChild(head); wrap.appendChild(cv);
    fp.stage.appendChild(wrap);
    fp.sheetEl = wrap;
    document.documentElement.dataset.expressionSheetRows = String(rows);
    document.documentElement.dataset.expressionSheet = 'ready';
    return true;
  }
  function closeExpressionSheet(fp){
    if(!fp.sheetEl) return;
    fp.sheetEl.remove(); fp.sheetEl = null;
    delete document.documentElement.dataset.expressionSheet;
  }
  function exprRowOf(fp){ return fp.exprRow || (fp.exprRow = fp.root.querySelector('.fp-exprs')); }
  function refreshFacePreviewButtons(fp){
    fp.root.querySelectorAll('[data-fp-view]').forEach(b => b.classList.toggle('selected', b.dataset.fpView === fp.view));
    fp.root.querySelectorAll('[data-fp-expr]').forEach(b => b.classList.toggle('selected', b.dataset.fpExpr === (fp.expr || 'neutral')));
    fp.root.querySelectorAll('[data-fp-expr-sheet]').forEach(b => b.classList.toggle('selected', !!fp.sheetEl));
    fp.root.querySelectorAll('[data-fp-zoom]').forEach(b => b.classList.toggle('selected', b.dataset.fpZoom === fp.zoom));
    fp.root.querySelectorAll('[data-fp-diag]').forEach(b => b.classList.toggle('selected', b.dataset.fpDiag === fp.diag));
    fp.root.querySelector('[data-fp-weapon]').classList.toggle('selected', fp.weapon);
    fp.root.querySelector('[data-fp-hat]').classList.toggle('selected', fp.hat);
    fp.root.querySelectorAll('[data-fp-compare]').forEach(b => b.classList.toggle('selected', b.dataset.fpCompare === fp.compare));
    fp.root.querySelector('[data-fp-skull]').classList.toggle('selected', fp.skull);
    fp.root.querySelector('[data-fp-wire]').classList.toggle('selected', fp.wire);
    fp.root.querySelector('[data-fp-flat]').classList.toggle('selected', fp.flat);
    fp.root.querySelectorAll('[data-fp-body]').forEach(b => b.classList.toggle('selected', b.dataset.fpBody === fp.body));
    fp.root.querySelectorAll('[data-fp-pose]').forEach(b => b.classList.toggle('selected', b.dataset.fpPose === fp.pose));
    fp.root.querySelectorAll('[data-fp-toggle]').forEach(b => b.classList.toggle('selected', !!fp[b.dataset.fpToggle]));
  }
  /* 均一照明: 陰影で形をごまかさないよう、主光を弱め環境光を強くした一様な照明(形は輪郭と面の明るさの差だけで見る) */
  function applyFacePreviewLights(fp){
    const L = fp.lights;
    L.hemi.intensity = fp.flat ? 2.4 : 0.9;
    L.key.intensity = fp.flat ? 0.6 : 2.2;
    L.rim.intensity = fp.flat ? 0.0 : 0.6;
  }
  /* 武器: 既定は隠す(待機の姿では剣・杖・弓が顔の前に来るため)。「武器」で出す */
  function applyFacePreviewWeapon(fp){
    // A ポーズは体の形を見る姿勢なので、武器は出さない
    const show = fp.weapon && fp.pose !== 'apose';
    (fp.figs || []).forEach(f=>{
      const P = f.parts;
      [P.weapon, P.offhandWeapon].forEach(w=>{ if(w) w.visible = show; });
    });
  }

  /* ---- 体型の比較(CHARACTER-BODY-001 Phase 1) ---- */

  /* 比べる姿勢。ゲームのデータ(STANCE・CLIPS)から作る。null = 組み立てたまま */
  function facePreviewPoseFor(fp, entry){
    if(fp.pose === 'rest') return null;
    const rk = rigKeyOf(CLASSES[entry.classKey]);
    // 上位職は P3R の前の構え(STANCE_UPPER / CLIPS_UPPER。ゲームと同じ)
    const stance = (entry.job && STANCE_UPPER[rk]) || STANCE[rk] || STANCE.warrior;
    if(fp.pose === 'apose'){
      // A ポーズ: 腕を体から約 35° 開き、肘をわずかに曲げ、足を少し開く(体の形と関節の位置を見る)
      return { waist:[0,0,0], shL:[0,0,-0.62], shR:[0,0,0.62], elL:-0.10, elR:-0.10,
               hipL:0, hipR:0, kneeL:0, kneeR:0, legSpread:0.06 };
    }
    if(fp.pose === 'idle') return Object.assign({}, stance);
    const clips = (entry.job && CLIPS_UPPER[rk]) || CLIPS[rk] || CLIPS.warrior;
    const pick = pickProtoPoseFrames(clips)[fp.pose];
    if(pick){
      // 選んだフレームに書かれていないチャンネルは構え(STANCE)で埋める
      const frame = clips[pick.clip][pick.index];
      const pose = Object.assign({}, stance, frame);
      pose.source = `${rk}.${pick.clip}[${pick.index}]`;
      return pose;
    }
    // 跳ぶクリップの無い職: 着地(両膝を深く曲げて沈む)を構えから作る
    return Object.assign({}, stance, { waist:[0.28, stance.waist[1], stance.waist[2]],
      hipL:-0.62, hipR:-0.40, kneeL:1.05, kneeR:0.85, drop:0.20, source:'着地(構えから作成)' });
  }
  /* 姿勢を確認用の姿へ当てる。applyPose / updateGrip が読む共有変数(playerMixerParts・player)は
     その間だけ差し替えて戻し、applyPose が書く体の移動量(_poseShift)もゲームの値へ戻す */
  function applyFacePreviewPose(fp, fig){
    const x = fp.lineup ? fig.slot * FACE_PREVIEW_LINEUP_GAP : 0;
    fig.group.position.set(x, 0, 0);
    // シーン直下の装飾(上位職のオーラの輪・魔法の玉等)も姿と同じだけ横へずらす(Review Minor-2)
    fig.extras.forEach(e=>{
      if(e.userData.fpBaseX == null) e.userData.fpBaseX = e.position.x;
      e.position.x = e.userData.fpBaseX + x;
    });
    const pose = facePreviewPoseFor(fp, fp.entry);
    fig.poseSource = pose ? (pose.source || fp.pose) : null;
    if(!pose){ fig.group.updateMatrixWorld(true); return; }
    const saved = { parts: playerMixerParts, player, shift: _poseShift.clone() };
    try{
      playerMixerParts = fig.parts;
      player = fig.group;
      applyPose(pose);
      if(pose.legSpread){ fig.parts.legL.rotation.z = -pose.legSpread; fig.parts.legR.rotation.z = pose.legSpread; }
      // 足首(CHARACTER-BODY-001 A): ゲームと同じ規則。体が浮く姿勢(lift)は空中として曲げない。「足首off」で比べる
      // 接地の補正(B): 地面(world 0)を姿のローカルへ(姿は lift − drop だけ上下する)。空中・「接地off」は補正しない
      const airborne = (pose.lift || 0) > 0;
      if(!fp.noAnkle) updateFootPose(fig.parts, airborne ? 0 : 1, (airborne || fp.noIK) ? null : -((pose.lift || 0) - (pose.drop || 0)));
      fig.parts.weaponSockets = null;   // 構えの位置に置く(収納へ寄せない)
      updateGrip(fig.parts);
    } finally {
      playerMixerParts = saved.parts;
      player = saved.player;
      _poseShift.copy(saved.shift);
    }
    // 上下の移動(lift / drop、m)だけ当てる。前後の踏み込み(push)は位置を比べにくくなるので当てない
    fig.group.position.y = (pose.lift || 0) - (pose.drop || 0);
    fig.group.updateMatrixWorld(true);
  }
  /* 全身ワイヤー: 頭以外の体のメッシュを線で(Material は姿ごとに複製し、元へ戻せるよう控える) */
  function applyFacePreviewBodyWire(fp, fig){
    fig.group.traverse(n=>{
      if(!n.isMesh || n.userData.isOutline || n.userData.isXray || !n.material || Array.isArray(n.material)) return;
      if(fig.diagMats && fig.diagMats.has(n)) return;   // 頭・髪は診断 / 頭のワイヤーの側で扱う
      if(!n.userData.fpBaseMat) n.userData.fpBaseMat = n.material;
      if(fp.bodyWire){
        if(!n.userData.fpWireMat){ n.userData.fpWireMat = n.userData.fpBaseMat.clone(); n.userData.fpWireMat.wireframe = true; }
        n.material = n.userData.fpWireMat;
      } else n.material = n.userData.fpBaseMat;
    });
  }
  function facePreviewBodyLabel(fp){
    if(!fp.fig) return '';
    const pose = FACE_PREVIEW_POSES.find(p => p.key === fp.pose);
    let head;
    if(fp.lineup && fp.figs.length > 1){
      // 並べる時は 4 体それぞれの値(左から)
      const ms = fp.figs.map(f => bodyMetrics(f.parts.build || BUILD.warrior));
      head = `並べる(左から) ${ms.map(m => m.heads.toFixed(2)).join(' / ')}頭身・股下 ${ms.map(m => Math.round(m.crotchFrac*100)).join(' / ')}%`;
    } else {
      const m = bodyMetrics(fp.fig.parts.build || BUILD.warrior);
      const bd = FACE_PREVIEW_BODIES.find(b => b.key === fp.body);
      head = `体型 ${bd ? bd.label : fp.body} ${m.heads.toFixed(2)}頭身・股下${Math.round(m.crotchFrac*100)}%`;
    }
    return head
      + (fp.pose !== 'rest' ? ` / ${pose ? pose.label : fp.pose}${fp.fig.poseSource && fp.fig.poseSource !== fp.pose ? `(${fp.fig.poseSource})` : ''}` : '')
      + (fp.bare ? ' / 素体' : '') + (fp.bodyWire ? ' / 全身線' : '') + (fp.noAnkle ? ' / 足首off' : '') + (fp.noIK ? ' / 接地off' : '');
  }
  function closeFacePreview(){
    const fp = facePreview;
    if(!fp) return;
    closeExpressionSheet(fp);
    facePreview = null;
    cancelAnimationFrame(fp.raf);
    window.removeEventListener('resize', fp.onResize);
    disposeFacePreviewFigure(fp);
    if(fp.diagRed) fp.diagRed.dispose();
    if(fp.diagGreen) fp.diagGreen.dispose();
    if(fp.diagStrand) fp.diagStrand.dispose();
    document.removeEventListener('keydown', fp.onKey, true);
    fp.renderer.dispose();
    try{ fp.renderer.forceContextLoss(); }catch(e){}
    fp.root.remove();
    delete window.__facePreview;
  }

  /* 入口(?dev=1 の時だけ出す): タイトルのテストモードの入口の下と、設定タブの行 */
  function bindFacePreviewEntry(){
    if(!DEV_UI) return;
    const titleBtn = document.getElementById('open-face-preview-btn');
    if(titleBtn) titleBtn.addEventListener('click', ()=>{ sfx('ui'); openFacePreview(); });
    const row = document.getElementById('set-face-preview-row'), btn = document.getElementById('set-face-preview');
    if(row && btn){
      row.style.display = '';
      btn.addEventListener('click', ()=>{ sfx('ui'); openFacePreview(); });
    }
  }
  bindFacePreviewEntry();
  /* 実機確認の入口: ?dev=1&fp=expressions で顔確認モードを開き、顔の骨のある姿が出たら表情一覧を出す */
  function autoOpenExpressionSheet(){
    if(!DEV_UI || new URLSearchParams(location.search).get('fp') !== 'expressions') return;
    openFacePreview();
    const t0 = performance.now();
    const tick = ()=>{
      const fp = facePreview;
      if(!fp) return;
      if(fp.sheetEl) return;
      if(openExpressionSheet(fp)){ refreshFacePreviewButtons(fp); return; }
      if(performance.now() - t0 < 30000) setTimeout(tick, 300);
    };
    setTimeout(tick, 300);
  }
  if(document.readyState === 'complete') autoOpenExpressionSheet();
  else window.addEventListener('load', autoOpenExpressionSheet, { once: true });
