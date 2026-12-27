// ドット表現・体型・アウトライン・コンボ演出
// (05-rendering-rig.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     DOT MODE

     Renders the scene into a small off-screen WebGLRenderTarget, posterizes
     it (a fragment shader that quantizes each colour channel to a handful
     of steps - the "パレット化/セル画風" cel-shading approximation, cheap
     enough to run as one full-screen pass instead of swapping every
     material in the game to MeshToonMaterial), then draws that texture
     onto the actual canvas with nearest-neighbour sampling so it blows up
     into hard square blocks. Texture filtering inside the scene itself is
     also switched to nearest at the same time - otherwise the surfaces
     stay smoothly interpolated underneath and the result reads as a
     blurry photo behind a pixel grid rather than as art drawn at that
     resolution. Mipmaps stay on so distant floors don't crawl.

     The render target is deliberately NOT the main canvas shrunk down:
     the canvas's own WebGL context is created with antialias:true (see
     initThree()) and that setting is fixed for the lifetime of the
     context - shrinking and CSS-stretching that same canvas (the earlier
     approach) still smooths every edge inside the tiny buffer before the
     blow-up, which is exactly the "モザイク表現のようで見づらい" blur this
     was reported as. A WebGLRenderTarget has its own, independent (and by
     default zero) sample count, so rendering into one sidesteps the
     canvas's antialiasing entirely and produces genuinely crisp pixel
     edges - render target -> posterize -> nearest-neighbour blit, all at
     the canvas's normal full resolution so no CSS pixel tricks are needed.
  ========================================================= */
  const DOT_STEPS = [
    {label:'なし', px:1,   levels:0},   // levels:0 skips the render-target/posterize pipeline entirely
    {label:'弱',   px:2.5, levels:10},
    {label:'中',   px:4,   levels:7},
    {label:'強',   px:6,   levels:5},
  ];
  let dotIdx = 0;
  const NEAREST_MIP = THREE.NearestMipmapLinearFilter || THREE.NearestMipMapLinearFilter || THREE.NearestFilter;
  const LINEAR_MIP  = THREE.LinearMipmapLinearFilter  || THREE.LinearMipMapLinearFilter  || THREE.LinearFilter;

  function dotScale(){ return DOT_STEPS[dotIdx].px; }
  function dotOn(){ return dotIdx > 0; }

  // --- off-screen render target + posterize/blit pass, built lazily so a
  // player who never touches dot mode never pays for it ---
  let dotRenderTarget = null;
  let dotBlitScene = null, dotBlitCamera = null, dotBlitQuad = null;

  function ensureDotBlitPipeline(){
    if(dotBlitScene) return;
    dotBlitScene = new THREE.Scene();
    dotBlitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      depthTest:false, depthWrite:false,
      uniforms:{ map:{value:null}, levels:{value:6} },
      vertexShader:`
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader:`
        uniform sampler2D map;
        uniform float levels;
        varying vec2 vUv;
        void main(){
          // dotRenderTarget's texture already comes out tone-mapped and
          // sRGB-encoded (Three applies both per-object during the scene
          // render pass into the target, same as it would rendering
          // straight to the canvas) - no extra colour-space conversion
          // needed before posterizing.
          //
          // Quantizing R/G/B independently (floor(c.rgb*levels+0.5)/levels)
          // looks correct on a flat colour swatch, but this game's surfaces
          // are detailed procedural textures (wood grain, per-board shading,
          // mortar) sampled at a genuinely tiny resolution - three channels
          // that started only slightly apart can each round to a different
          // one of the handful of allowed steps, so neighbouring texels
          // that were nearly the same warm brown come out as visibly
          // different hues (green/magenta banding, not the intended flat
          // cel-shaded look). Posterizing luminance only - and scaling the
          // original colour to hit that quantized brightness - steps the
          // shading down the same way a toon shader would while leaving
          // each surface's own hue alone.
          //
          // Quantizing luma directly spends its bands evenly across the
          // full 0-1 range, which is fine for a brightly-lit room but ruins
          // a moody dungeon (waterway, ghostship, ...): most of what's on
          // screen there sits in the bottom ~15% of that range already, so
          // it all rounds down into the same one or two bands - anything
          // below half a band's width (0.5/levels, e.g. 0.1 at levels=5)
          // floors straight to 0, crushing shadow detail to solid black
          // rather than stepping it. Quantizing in a gamma-lifted space
          // instead spends more of those same bands on the shadow end and
          // fewer on the highlight end (roughly how a real cel-shader or a
          // perceptual/sRGB-ish curve would), then un-lifts back before
          // scaling the colour - a real improvement over plain-linear
          // quantizing, but the lift/unlift is still a round trip through
          // the same 0-1 range, so an originally-dim pixel that lands on a
          // low-but-nonzero band still unlifts back down to something not
          // far above true black - closer to "not literally invisible" than
          // "actually readable". MIN_LIT_LUMA is a floor on top of that:
          // anything that had ANY light on it at all (luma above the cutoff
          // that separates "dim" from "supposed to be void/deep shadow")
          // gets bumped up to at least this brightness, so a whole dark
          // dungeon doesn't read as a black rectangle with a character
          // standing in it.
          vec4 c = texture2D(map, vUv);
          float luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
          float lifted = pow(luma, 0.6);
          float qLifted = floor(lifted * levels + 0.5) / levels;
          float qLuma = pow(qLifted, 1.0/0.6);
          const float MIN_LIT_LUMA = 0.11;
          if(luma > 0.01) qLuma = max(qLuma, MIN_LIT_LUMA);
          vec3 q = c.rgb * (qLuma / max(luma, 0.0001));
          gl_FragColor = vec4(q, c.a);
        }
      `,
    });
    dotBlitQuad = new THREE.Mesh(geo, mat);
    dotBlitScene.add(dotBlitQuad);
  }

  // sized in real device pixels (not CSS pixels) so it matches whatever the
  // canvas itself is rendering at - px is "how many device pixels per dot"
  function resizeDotRenderTarget(px){
    const ratio = renderer.getPixelRatio();
    const w = Math.max(160, Math.round(lastViewW * ratio / px));
    const h = Math.max(120, Math.round(lastViewH * ratio / px));
    if(dotRenderTarget && dotRenderTarget.width === w && dotRenderTarget.height === h) return;
    if(dotRenderTarget) dotRenderTarget.dispose();
    dotRenderTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
    });
    ensureDotBlitPipeline();
    dotBlitQuad.material.uniforms.map.value = dotRenderTarget.texture;
  }

  /* Called once a frame instead of a bare renderer.render(scene, camera) -
     routes through the render-target/posterize/blit pipeline while dot
     mode is on, otherwise renders straight to the canvas as before. */
  function renderScene(){
    if(!renderer) return;
    updateWorldAtmosphere(atmFrameDt());   // 場所の空気(粒子・霧・接地の影。GAME-VISUAL-REBUILD-001)
    updateFoeLightPad();   // 敵の点光源の数を据え置く(撃破・湧き直しでシェーダを作り直さない。05b-render-warmup.js)
    if(renderWarmupPending) runRenderWarmup();   // 世界を作った後の最初の描画の前に、シェーダと後から出る敵の形を用意する(05b-render-warmup.js)
    syncCostumes(scene, camera);   // 新メイン衣装(GLB)の骨をレガシーのピボットへ合わせる(20-character-costume.js)
    if(dotOn()){
      resizeDotRenderTarget(dotScale());
      dotBlitQuad.material.uniforms.levels.value = DOT_STEPS[dotIdx].levels;
      renderer.setRenderTarget(dotRenderTarget);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(dotBlitScene, dotBlitCamera);
    } else {
      renderer.render(scene, camera);
    }
  }

  function applyDotFiltering(){
    const near = dotOn();
    // getMaxAnisotropy() lives in textures.js (a real ES module, not this
    // shared concatenated scope) - it used to be reached for here as a bare
    // `_maxAniso`, which only exists in that module's own closure. That
    // threw a ReferenceError every time this ran with near===false (i.e.
    // turning dot mode back OFF), aborting applyDotSetting() before it
    // reached refreshOutlines()/onResize() - dot mode would then look stuck
    // on, since the canvas's small backing-store resolution never got
    // reset even though the .dotty CSS class (set earlier in the same
    // function) did come off.
    const maxAniso = near ? 1 : getMaxAnisotropy(renderer);
    const seen = new Set();
    scene.traverse(n=>{
      if(!n.isMesh || !n.material) return;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      mats.forEach(m=>{
        if(!m || seen.has(m)) return;
        seen.add(m);
        ['map','bumpMap','emissiveMap'].forEach(slot=>{
          const t = m[slot];
          if(!t) return;
          const want = near ? THREE.NearestFilter : THREE.LinearFilter;
          if(t.magFilter !== want){
            t.magFilter = want;
            t.minFilter = near ? NEAREST_MIP : LINEAR_MIP;
            t.anisotropy = Math.min(4, maxAniso);
            t.needsUpdate = true;
          }
        });
      });
    });
  }

  function applyDotSetting(){
    if(!renderer) return;
    applyDotFiltering();
    refreshOutlines();
    onResize(true);
  }

  function viewportSize(){
    const vv = window.visualViewport;
    return {
      w: Math.round((vv && vv.width) || window.innerWidth),
      h: Math.round((vv && vv.height) || window.innerHeight)
    };
  }
  function onResize(force){
    const {w, h} = viewportSize();
    const lay = screenLayout({ w, h, started: state.started, isTouchDevice, gamepadConnected: gpIndex !== null });
    if(!force && w === lastViewW && lay.viewH === lastViewH && lay.panelH === lastPanelH && lay.portrait === lastPortrait) return;
    lastViewW = w; lastViewH = lay.viewH; lastPanelH = lay.panelH; lastPortrait = lay.portrait;
    /* 縦画面(GXR-007-0): 下の操作パネルの高さと印。配置は main.css の body.portrait-play */
    document.documentElement.style.setProperty('--pad-h', lay.panelH + 'px');
    document.body.classList.toggle('portrait-play', lay.portrait);
    if(!camera || !renderer) return;
    camera.fov = viewFov(w / Math.max(1, lay.viewH), lay.portrait);
    camera.aspect = w / Math.max(1, lay.viewH);
    camera.updateProjectionMatrix();
    // the canvas itself always renders at full resolution now - dot mode's
    // blockiness comes entirely from the render-target/blit pipeline in
    // renderScene(), not from shrinking this canvas, so there's no CSS
    // stretch trick here any more (see the DOT MODE comment above)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY_STEPS[qualityIdx].ratio));
    renderer.setSize(w, lay.viewH, true);
    if(dotOn()) resizeDotRenderTarget(dotScale());
  }
  /* ゲームの絵が映っている範囲の大きさ(px)。3D の点を画面の座標へ直す所はこれを使う
     (縦画面では窓の高さから操作パネルを引いた上側だけ。それ以外は窓の全体) */
  function gameView(){
    return lastPortrait ? { w:lastViewW, h:lastViewH } : { w:window.innerWidth, h:window.innerHeight };
  }




  /* =========================================================
     BODY BUILD

     The character was a stack of plain cylinders: same radius top to bottom,
     which is what reads as "logs". Every limb and the torso are now lathed
     from an explicit profile, so a thigh actually thickens at the hip and
     narrows at the knee, a calf has a belly, and a forearm tapers to a wrist.

     Cost is nothing: a lathe of ten profile points at ten segments is fewer
     triangles than the sphere already sitting on the character's shoulder,
     and it is built once per character rather than per frame.
  ========================================================= */

  /* prof entries are [radiusScale, u] with u=0 at the BOTTOM of the limb and
     u=1 at the top, ordered upward so the revolve winds outward. */
  function limbGeo(prof, radius, len, seg){
    const pts = prof.map(p => new THREE.Vector2(Math.max(0.005, p[0]*radius), (p[1]-0.5)*len));
    return new THREE.LatheGeometry(pts, seg || 10);
  }

  const LIMB_PROFILE = {
    // hip at the top, knee at the bottom, with the quad carrying the width
    thigh:   [[0.94,0.00],[0.96,0.18],[1.00,0.46],[0.94,0.74],[0.78,1.00]],
    // ankle at the bottom, calf belly about a third up
    calf:    [[0.62,0.00],[0.66,0.10],[0.80,0.26],[1.00,0.52],[0.96,0.76],[0.88,1.00]],
    upper:   [[0.80,0.00],[0.86,0.22],[0.97,0.52],[1.00,0.78],[0.90,1.00]],
    forearm: [[0.64,0.00],[0.70,0.16],[0.86,0.48],[1.00,0.80],[0.94,1.00]],
  };

  /* Torso profiles, belt (u=0) to collar (u=1). The difference between these
     two is most of what makes the two builds read as different people at a
     glance, since at this camera distance nobody is reading the face. */
  const TORSO_PROFILE = {
    male:   [[0.96,0.00],[0.93,0.10],[0.90,0.22],[0.93,0.36],[0.99,0.52],
             [1.00,0.66],[0.98,0.78],[0.86,0.88],[0.58,0.96],[0.26,1.00]],
    female: [[0.99,0.00],[0.90,0.10],[0.79,0.24],[0.86,0.37],[1.00,0.50],
             [1.02,0.60],[0.92,0.73],[0.81,0.85],[0.55,0.95],[0.24,1.00]],
  };

  /* =========================================================
     LOFT TORSO(グラフィック刷新: LatheGeometry脱却・第一弾)

     TORSO_PROFILEは今も残してある(templeGuardian等のボスがそのまま
     limbGeo(TORSO_PROFILE...)経由で使い続けているため、削除・変更禁止)。
     プレイヤーの胴体だけを、この新しいmakeCharacterTorso()に差し替える。

     limbGeo()(=LatheGeometry)は「その高さでの断面は必ず円」という
     数学的制約があり、プロファイルの半径をどう調整しても胴体は樽にしか
     ならない。ここでは断面そのものを高さごとに変えられるmakeLoft()
     (src/render/lowpoly-primitives.js)を使い、「肩は左右に広く前後に
     薄い」「胸は肩よりわずかに狭いが前後に厚い」「腰は最も細く薄い」と
     いう、回転体では表現できない人体らしいシルエットにする。

     最初の実装として、断面はWaist/Abdomen/Chest/Shoulderの4段・
     いずれも4点の矩形(左右幅と前後厚みを別々に持てる、最小限の凸多角形)
     に留めてある。断面を増やす/多角形にする改良は将来の課題。

     Phase 11-B: 上記「将来の課題」に対応。Diagonal/Side視点で4点矩形の
     平らな面・90°の鋭い稜線がそのまま見え、Torso/Pelvis/Thigh/Calf/
     UpperArm/Forearmが「箱の集合」に見える問題をPhase 11-Aで実機確認した
     (露出面積の大きいRogue/Berserker/Archerで特に顕著)。Headの
     HEAD_HEX_TEMPLATE(顔の向きを持つ非対称6点)とは別に、身体パーツ用の
     左右対称・前後対称な6点断面ヘルパーmakeBodyProfile()を新設し、
     矩形の4隅だけを斜めに落とす。makeLoft()自体は変更しない(既に任意
     点数の断面を受け付ける)。最大幅(hw)・最大奥行き(hd)はそのまま
     維持し(側面中央の点がhw、前後端中央の点がhd)、前後の辺の両端だけ
     BODY_PROFILE_CORNER_MUL倍だけ内側へ寄せて角を落とす。呼び出し側の
     width/depth基準値・Position/Rotation/接続部のサイズ計算は一切
     変更しない ―― 変わるのは断面の「点の並び」だけ。 */
  // 角を落とす量(前後端の辺の半幅を、最大幅hwの何倍に留めるか)。0.6は
  // 「四隅を斜めに落とす」程度の穏やかな値 ―― 1.0に近づけるほど矩形に
  // 戻り、0に近づけるほど菱形に近づく。全パーツ共通のまま様子を見て、
  // 明らかに不自然な部位があれば個別調整する方針(指示のとおり)
  const BODY_PROFILE_CORNER_MUL = 0.6;
  /* makeBodyProfile(hw, hd): 4点矩形[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]]の
     代わりに使う、身体パーツ共通の6点断面。左右対称・前後対称。巻き順は
     既存の矩形テンプレートと同じ経路(前方左→前方右→…→後方左→戻る)を
     保っており、間に側面の頂点を2つ挟んだだけなので、巻き方向(外向き
     法線・signedVolume)は矩形版と同じになる。 */
  function makeBodyProfile(hw, hd){
    const cw = hw*BODY_PROFILE_CORNER_MUL;
    return [
      [-cw,-hd], [cw,-hd],
      [hw, 0],
      [cw, hd], [-cw, hd],
      [-hw, 0],
    ];
  }

  // 肩→胸→腹→腰の比率(bodyR/bodyHに対する倍率)。chest(u=0.66)を
  // 「1.00倍」の基準にしてあるのは、旧TORSO_PROFILEの最大半径がここに
  // あった(=見た目の全体サイズをなるべく維持する)ため。
  const TORSO_SECTION_RATIOS = {
    waist:    { yFrac:0.00, widthMul:0.62, depthMul:0.55 },  // 腰(ベルト側、最も細く薄い)
    abdomen:  { yFrac:0.33, widthMul:0.80, depthMul:0.85 },  // 腹部
    chest:    { yFrac:0.66, widthMul:1.00, depthMul:0.90 },  // 胸(最も前後に厚い)
    shoulder: { yFrac:1.00, widthMul:1.15, depthMul:0.75 },  // 肩(最も左右に広く、前後は薄い)
  };

  /* makeCharacterTorso({width, depth, height}): 胴体専用のLoft生成ヘルパー。
     widthとdepthは「半幅・半厚み」の基準値(旧limbGeo()のradius引数と
     同じ意味)で、呼び出し側はbodyR/bodyHをそのまま渡せばよい ―― 数値を
     固定値にせず、クラス/性別ごとにbodyR/bodyHが変わっても自動的に
     追従する。内部でTORSO_SECTION_RATIOSを使ってmakeLoft()を呼ぶだけの
     薄いラッパーで、buildPlayer()側に断面の頂点リストを書かせない。
     Phase 11-B Step 1: 断面を4点矩形からmakeBodyProfile()の6点へ変更
     (このコミット時点ではTorsoのみ、Pelvis/Thigh/Calf/UpperArm/Forearmは
     次のStepで変更する)。 */
  function makeCharacterTorso(opts){
    const o = Object.assign({ width:0.35, depth:0.35, height:0.8 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(TORSO_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* Head, pelvis and pauldron profiles, added alongside the torso/limb ones
     above for the same reason: a lathe of a handful of points reads as a
     deliberately-shaped part, where a plain sphere reads as a placeholder.

     Chin (u=0) to crown (u=1) - narrow at both ends, widest at the
     cheekbone/jaw-hinge height. Lathed at low segment count (see
     buildPlayer()) on purpose: a faceted, gem-cut head matches the toon/
     posterized dot-mode shading better than a smooth sphere would, and
     reads as "sculpted" rather than "round" from across a room. */
  const HEAD_PROFILE = {
    male:   [[0.12,0.00],[0.52,0.10],[0.86,0.26],[1.00,0.46],
             [0.97,0.66],[0.82,0.84],[0.55,0.96],[0.20,1.00]],
    female: [[0.10,0.00],[0.46,0.09],[0.78,0.24],[0.96,0.44],
             [1.00,0.62],[0.86,0.82],[0.56,0.95],[0.22,1.00]],
  };

  /* Crotch (u=0) to waistline (u=1), where it meets the torso's belt. Radius
     scale is calibrated against B.hipR the same way TORSO_PROFILE is
     against bodyR, so the peaks below (1.06 male / 1.18 female) reproduce
     the same effective hip widths the old scaled-sphere pelvis had
     (B.hipR * old x-scale of 1.06 / 1.18) rather than introducing a new
     silhouette by accident. */
  const PELVIS_PROFILE = {
    male:   [[0.55,0.00],[0.80,0.20],[1.00,0.46],[1.06,0.60],[0.95,0.80],[0.78,1.00]],
    female: [[0.48,0.00],[0.85,0.18],[1.10,0.40],[1.18,0.58],[1.00,0.80],[0.76,1.00]],
  };

  /* =========================================================
     LOFT PELVIS(グラフィック刷新: LatheGeometry脱却・第二弾、Torsoに続く)

     PELVIS_PROFILE/limbGeo自体は削除・変更していない(他のCharacterが
     将来使う可能性に備えて残す、TORSO_PROFILEと同じ扱い)。差し替えるのは
     buildPlayer()側の呼び出し1箇所だけ。

     腰(Torsoの細いWaist)→骨盤(左右に張り出すHip)→脚の付け根
     (Lower Pelvis、再び絞る)という、旋盤では出せない「くびれ」を
     makeLoft()の3断面(いずれも矩形)で表現する。widthMul/depthMulは
     旧PELVIS_PROFILEと同じくB.hipR基準の倍率 ―― Hipの1.10/0.95は
     旧プロファイルの山(男1.06)とほぼ同じ実効幅になるよう合わせてある。
  ========================================================= */
  const PELVIS_SECTION_RATIOS = {
    upperWaist:  { yFrac:1.00, widthMul:0.85, depthMul:0.75 },  // Torsoの細いWaistと繋がる上端
    hip:         { yFrac:0.50, widthMul:1.10, depthMul:0.95 },  // 骨盤(最も左右に広がる)
    lowerPelvis: { yFrac:0.00, widthMul:0.70, depthMul:0.60 },  // 脚の付け根へ再び絞る下端
  };

  /* makeCharacterPelvis({width, depth, height}): makeCharacterTorso()と同じ
     考え方の、骨盤専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの基準値
     (旧limbGeo()のradius引数と同じ意味)で、呼び出し側はB.hipRをそのまま
     渡せばよい。 */
  // Phase 11-B Step 3: 断面を4点矩形からmakeBodyProfile()の6点へ変更。
  // Hip/Thigh側の実効サイズ・width/depth基準値・Position/回転は変更して
  // いないため、Torso/Thighとの接続関係はStep 1-2以前のまま。
  function makeCharacterPelvis(opts){
    const o = Object.assign({ width:0.265, depth:0.265, height:0.32 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(PELVIS_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* =========================================================
     LOFT THIGH(グラフィック刷新: LatheGeometry脱却・第三弾、Torso/Pelvisに続く)

     LIMB_PROFILE.thigh/limbGeo自体は削除・変更していない(Enemy/Bossが
     今後使う可能性に備えて残す、TORSO_PROFILE/PELVIS_PROFILEと同じ扱い)。
     差し替えるのはbuildPlayer()側のThigh生成呼び出し1箇所だけ。Calfは
     今回変更しない(引き続きlimbGeo(LIMB_PROFILE.calf,...)のまま)。

     Pelvis下端(比較的太い)→中央付近(自然な量感)→Knee(絞る)という、
     旋盤では出せないテーパーをmakeLoft()の4断面(いずれも矩形)で表現する。
     width/depthはB.thigh基準の倍率 ―― 全断面でwidthMul>depthMulにして
     あり(左右にやや広く、前後はやや薄い、非円形の太腿)、Kneeの断面は
     Knee関節の飾り球(SphereGeometry, B.calf*0.98)にほぼ収まる大きさに
     絞ってあるので、Calf側との段差は出ない。
  ========================================================= */
  const THIGH_SECTION_RATIOS = {
    upperThigh: { yFrac:1.00, widthMul:1.10, depthMul:0.95 },  // Pelvis下端と繋がる上端、最も太い
    midThigh:   { yFrac:0.62, widthMul:1.00, depthMul:0.88 },  // 自然な量感のピーク
    lowerThigh: { yFrac:0.30, widthMul:0.85, depthMul:0.74 },  // Kneeへ向けて絞り始める
    knee:       { yFrac:0.00, widthMul:0.70, depthMul:0.62 },  // Knee関節側の下端、さらに絞る
  };

  /* makeCharacterThigh({width, depth, height}): makeCharacterPelvis()と同じ
     考え方の、太腿専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの基準値
     (旧limbGeo()のradius引数と同じ意味)で、呼び出し側はB.thighを、
     heightにはB.thighLenをそのまま渡せばよい。ローカルy座標の範囲は
     旧limbGeo()と同じ-height/2〜+height/2(y=+height/2が股関節側=上、
     y=-height/2がKnee側=下)なので、呼び出し側のposition/回転は
     変更不要。
     Phase 11-B Step 3: 断面を4点矩形からmakeBodyProfile()の6点へ変更。
     Knee側の実効サイズ・width/depth基準値・Position/回転は変更していない
     ため、Pelvis/Calfとの接続関係はStep 1-2以前のまま。 */
  function makeCharacterThigh(opts){
    const o = Object.assign({ width:0.132, depth:0.132, height:0.56 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(THIGH_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* =========================================================
     LOFT CALF(グラフィック刷新: LatheGeometry脱却・第四弾、Torso/Pelvis/
     Thighに続く)

     LIMB_PROFILE.calf/limbGeo自体は削除・変更していない(Enemy/Bossが
     今後使う可能性に備えて残す、他の部位と同じ扱い)。差し替えるのは
     buildPlayer()側のCalf生成呼び出し1箇所だけ。Knee関節(飾り球)・
     Ankle関節・Foot(Boot)は今回変更しない。

     Thighとは違い、Calfは上から下への単調なテーパーにしない ―― Knee側
     (upperCalf)はほどほどの太さ、中央付近(midCalf)でふくらはぎらしい
     量感のピークを作り、そこからAnkle側(lowerCalf→ankle)へ絞る、
     という「山型」のシルエットにする(旧LIMB_PROFILE.calfも同じ向き:
     踝の細さ0.62→中腹の山1.00→膝側0.88で、この山型自体は踏襲している)。
     width/depthはB.calf基準の倍率 ―― 全断面でwidthMul>depthMulにしてあり
     (Torso/Pelvis/Thighと同じ、左右にやや広く前後は薄い非円形)、
     upperCalfの実効サイズはThigh側のknee断面(B.thigh*0.70/0.62)と
     近いオーダーになるよう合わせてあるので、Knee飾り球を挟んでThigh→
     Calfが自然に繋がる。ankleの断面はBoot(BoxGeometry, 半幅B.calf*0.81)
     の中に収まる大きさに絞ってあるので、Boot側との段差も出ない。
  ========================================================= */
  const CALF_SECTION_RATIOS = {
    upperCalf: { yFrac:1.00, widthMul:0.90, depthMul:0.80 },  // Knee側、Thigh下端と近いオーダー
    midCalf:   { yFrac:0.62, widthMul:1.05, depthMul:0.92 },  // ふくらはぎの量感のピーク
    lowerCalf: { yFrac:0.30, widthMul:0.78, depthMul:0.68 },  // Ankleへ向けて絞り始める
    ankle:     { yFrac:0.00, widthMul:0.55, depthMul:0.48 },  // Ankle側の下端、Boot内に収まる細さ
  };

  /* makeCharacterCalf({width, depth, height}): makeCharacterThigh()と同じ
     考え方の、脛専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの基準値
     (旧limbGeo()のradius引数と同じ意味)で、呼び出し側はB.calfを、
     heightにはB.calfLenをそのまま渡せばよい。ローカルy座標の範囲は
     旧limbGeo()と同じ-height/2〜+height/2(y=+height/2がKnee側=上、
     y=-height/2がAnkle側=下)なので、呼び出し側のposition/回転は
     変更不要。
     Phase 11-B Step 3: 断面を4点矩形からmakeBodyProfile()の6点へ変更。
     Ankle側の実効サイズ・width/depth基準値・Position/回転は変更していない
     ため、Thigh/Bootとの接続関係はStep 1-2以前のまま。 */
  function makeCharacterCalf(opts){
    const o = Object.assign({ width:0.106, depth:0.106, height:0.54 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(CALF_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* =========================================================
     LOFT UPPERARM(グラフィック刷新: LatheGeometry脱却・第五弾、Torso/
     Pelvis/Thigh/Calfに続く)

     LIMB_PROFILE.upper/limbGeo自体は削除・変更していない(Enemy/Bossが
     今後使う可能性に備えて残す、他の部位と同じ扱い)。差し替えるのは
     buildPlayer()側のUpperArm生成呼び出し1箇所だけ。Forearmは今回
     変更しない(引き続きlimbGeo(LIMB_PROFILE.forearm,...)のまま)。
     Shoulder Joint・Pauldron・Elbow Joint(飾り球)も変更しない。

     脚(Thigh/Calf)ほど太さの変化を大きくすると腕が太腿のように見えて
     しまうため、Shoulder側(upperArmTop)からElbow側へ「少し絞られる」
     程度の穏やかな単調テーパーに留めてある(倍率の振れ幅は脚の1/3程度)。
     width/depthはB.upper基準の倍率 ―― 全断面でwidthMul>depthMulにして
     あり(Torso/Pelvis/Thigh/Calfと同じ、左右にやや広く前後は薄い非円形)、
     elbowの実効サイズはElbow飾り球(SphereGeometry, B.forearm*1.06)や
     Forearm上端(LIMB_PROFILE.forearmのu=1側)と近いオーダーになるよう
     合わせてあるので、ElbowからForearmへの段差は出ない。
  ========================================================= */
  const UPPERARM_SECTION_RATIOS = {
    upperArmTop:   { yFrac:1.00, widthMul:1.00, depthMul:0.88 },  // Shoulder側、適度な量感
    midUpperArm:   { yFrac:0.62, widthMul:0.96, depthMul:0.84 },
    lowerUpperArm: { yFrac:0.30, widthMul:0.90, depthMul:0.78 },  // Elbowへ向けて緩やかに絞る
    elbow:         { yFrac:0.00, widthMul:0.82, depthMul:0.72 },  // Elbow側の下端、Forearm/飾り球と近いオーダー
  };

  /* makeCharacterUpperArm({width, depth, height}): makeCharacterCalf()と
     同じ考え方の、二の腕専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの
     基準値(旧limbGeo()のradius引数と同じ意味、B.upperをそのまま渡す)。
     heightは既存のUpperArm長(buildPlayer()側で使っているリテラル0.32、
     B.upperArmLenのような専用変数は存在しないため、呼び出し側の既存値を
     そのまま渡す)。ローカルy座標の範囲は旧limbGeo()と同じ-height/2〜
     +height/2(y=+height/2がShoulder側=上、y=-height/2がElbow側=下)
     なので、呼び出し側のposition/回転は変更不要。
     Phase 11-B Step 2: 断面を4点矩形からmakeBodyProfile()(Torsoと同じ
     ヘルパー、05-rendering-rig.js上部で定義)の6点へ変更。Elbow側の
     実効サイズ・width/depth基準値・Position/回転は一切変更していない
     ため、Elbow飾り球・Forearmとの接続関係はStep 1以前のまま。 */
  function makeCharacterUpperArm(opts){
    const o = Object.assign({ width:0.098, depth:0.098, height:0.32 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(UPPERARM_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* =========================================================
     LOFT FOREARM(グラフィック刷新: LatheGeometry脱却・第六弾、Torso/
     Pelvis/Thigh/Calf/UpperArmに続く)

     LIMB_PROFILE.forearm/limbGeo自体は削除・変更していない(Enemy/Bossが
     今後使う可能性に備えて残す、他の部位と同じ扱い)。差し替えるのは
     buildPlayer()側のForearm生成呼び出し1箇所だけ。Elbow Joint(飾り球)・
     Wrist・Hand・Vambraceは今回変更しない。

     UpperArm/Thigh/Calfとはあえて違うシルエットにする ―― Elbow側
     (upperForearm)は太さを保ち、MidForearmまではほぼ変化なし(ここが
     「ほぼ直線的」な部分)、そこからLowerForearm→Wristへ向けてだけ
     緩やかに絞る。Thigh/UpperArmのような全体にわたる単調な絞りにも、
     Calfのような中腹が盛り上がる山型にもしない。width/depthはB.forearm
     基準の倍率 ―― 全断面でwidthMul>depthMulにしつつ、その差はTorso/
     Pelvisほど極端にしていない(depthMulはwidthMulの約0.87倍程度に統一)。
     upperForearmの実効サイズはUpperArm側のelbow断面・Elbow飾り球と、
     wristの実効サイズはVambrace/Hand側と、それぞれ近いオーダーになる
     よう合わせてあるので、両端で段差は出ない。
  ========================================================= */
  const FOREARM_SECTION_RATIOS = {
    upperForearm: { yFrac:1.00, widthMul:1.00, depthMul:0.87 },  // Elbow側、UpperArm/飾り球と近いオーダー
    midForearm:   { yFrac:0.65, widthMul:0.97, depthMul:0.84 },  // upperForearmとほぼ同じ太さ(直線的)
    lowerForearm: { yFrac:0.32, widthMul:0.85, depthMul:0.74 },  // ここからWristへ向けて絞り始める
    wrist:        { yFrac:0.00, widthMul:0.68, depthMul:0.60 },  // Wrist側の下端、Hand/Vambraceと近いオーダー
  };

  /* makeCharacterForearm({width, depth, height}): makeCharacterUpperArm()と
     同じ考え方の、前腕専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの
     基準値(旧limbGeo()のradius引数と同じ意味、B.forearmをそのまま渡す)。
     heightは既存のForearm長(buildPlayer()側で使っているリテラル0.30)を
     そのまま渡す。ローカルy座標の範囲は旧limbGeo()と同じ-height/2〜
     +height/2(y=+height/2がElbow側=上、y=-height/2がWrist側=下)
     なので、呼び出し側のposition/回転は変更不要。
     Phase 11-B Step 2: 断面を4点矩形からmakeBodyProfile()の6点へ変更。
     Wrist側の実効サイズ・width/depth基準値・Position/回転は変更して
     いないため、Hand/Vambraceとの接続関係はStep 1以前のまま。 */
  function makeCharacterForearm(opts){
    const o = Object.assign({ width:0.083, depth:0.083, height:0.30 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(FOREARM_SECTION_RATIOS).map(r => {
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      return {
        y: -hh + o.height*r.yFrac,
        points: makeBodyProfile(hw, hd),
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* makeGarmentLoft(rings, opts): 衣服用の Loft(CHARACTER-VIS-001 T-4)。
     体の makeCharacter*() と同じ断面(makeBodyProfile)と makeLoft を使い、
     ring ごとに半幅 hw・半厚み hd と中心のずれ dx / dz を指定できるように
     しただけの薄いラッパー ―― 新しい衣服システムではない。rings は
     makeCharacter*() と同じく上から下の順(y の降順)で渡す(面の向きが揃う)。
     寸法はすべて呼び出し側で BUILD / headR 由来の式にする。 */
  /* VISUAL-REBUILD-001 VR-2a(DEC-049): 剣士の系列の体の部位。断面 12〜14 点・6〜9 段(core/body-shape-vr2.js の表)。
     引数は makeCharacterX と同じ基準(width / depth = 半幅・半奥行きの基準、height = 長さ)。骨盤だけ、上端を
     胴の下端に揃える topW / topD を渡す。法線は makeLoft の頂点の共有で滑らかになる */
  function makeVr2BodyLoft(part, opts){
    return makeLoft({ sections: vr2Sections(part, opts), closedTop:true, closedBottom:true });
  }
  /* CHARACTER-REBUILD-001 W6(DEC-050): プレイヤー 8 職の衣装は、体(VR-2a)と同じ丸い断面で作る。
     6 点の角を切った四角(makeBodyProfile)の衣装は、丸くなった体の上で箱に見えていた。
     ・断面: 12 点の超楕円(指数 GARMENT_ROUND_P)。左右の幅・前後の奥行きは同じ値で、6 点の角(0.6 hw, hd)の
       ほぼ外を通る(体が衣装の外へ出ない)。斜めの面はわずかに膨らむ = 布の厚み
     ・段: 指定の段の間に 1 段ずつ、隣の段を通る曲線(Catmull-Rom)で補った段を入れる(裾・袖の折れ線を曲線に)
     buildPlayer / applyJobPromotionVisual が、影の旅人以外のプレイヤーを作る間だけ withRoundGarments で有効にする
     (敵・NPC・影の旅人の衣装は今のまま) */
  const GARMENT_ROUND_P = 3.6, GARMENT_ROUND_N = 12;
  const GARMENT_LIMB_MAX = 0.12, GARMENT_LIMB_P = 2.5;   // 半幅・半奥行きがこれ未満 = 腕・脚の太さの衣装
  const GARMENT_CAP_N = 20, GARMENT_CAP_P = 2.6;   // 帽子の山
  let garmentRound = false;
  function withRoundGarments(on, fn){
    const prev = garmentRound; garmentRound = !!on;
    try { return fn(); } finally { garmentRound = prev; }
  }
  function catmullRom1(p0, p1, p2, p3, t){
    const t2 = t*t, t3 = t2*t;
    return 0.5*((2*p1) + (-p0 + p2)*t + (2*p0 - 5*p1 + 4*p2 - p3)*t2 + (-p0 + 3*p1 - 3*p2 + p3)*t3);
  }
  function garmentRingsSmooth(rings){
    if(rings.length < 3) return rings;
    const out = [];
    const cr = catmullRom1;
    const keys = ['y', 'hw', 'hd', 'dx', 'dz'];
    for(let i = 0; i < rings.length - 1; i++){
      const r0 = rings[Math.max(0, i - 1)], r1 = rings[i], r2 = rings[i + 1], r3 = rings[Math.min(rings.length - 1, i + 2)];
      out.push(r1);
      const m = {};
      keys.forEach(k => { m[k] = cr(r0[k] || 0, r1[k] || 0, r2[k] || 0, r3[k] || 0, 0.5); });
      // 補った段は隣の 2 段の間に収める(曲線が行き過ぎて、細い所で体へ食い込む・太い所で張り出すのを防ぐ)
      ['hw', 'hd'].forEach(k => {
        const lo = Math.min(r1[k], r2[k]), hi = Math.max(r1[k], r2[k]);
        m[k] = Math.max(lo, Math.min(hi, m[k]));
      });
      m.y = 0.5 * (r1.y + r2.y);
      out.push(m);
    }
    out.push(rings[rings.length - 1]);
    return out;
  }
  function makeGarmentLoft(rings, opts){
    const o = Object.assign({ closedTop:false, closedBottom:true }, opts || {});
    const round = garmentRound;
    let src = round ? garmentRingsSmooth(rings) : rings;
    // 腕・脚の太さの衣装(袖など)は円に近い断面(胴の衣装の角の張りは要らない)。上を塞ぐ袖は肩の上を丸く閉じる
    // (平らな蓋の縁が箱の角に見えていた)。蓋の前に、縮めた段を 2 段足す
    // o.pBack: 後ろ半分だけの指数(帽子など)。o.cap: 帽子の山(分割を増やし、円に近い断面。キャスケットの平らな頭頂はそのまま)
    const limbP = r => o.cap ? GARMENT_CAP_P : ((r.hw < GARMENT_LIMB_MAX && r.hd < GARMENT_LIMB_MAX) ? GARMENT_LIMB_P : GARMENT_ROUND_P);
    const ringN = round && o.cap ? GARMENT_CAP_N : GARMENT_ROUND_N;
    if(round && o.closedTop && src[0].y > src[src.length - 1].y && !o.cap && src[0].hw < GARMENT_LIMB_MAX && src[0].hd < GARMENT_LIMB_MAX){
      const t = src[0], R = Math.min(t.hw, t.hd);
      const dome = (dy, k) => Object.assign({}, t, { y: t.y + R*dy, hw: t.hw*k, hd: t.hd*k });
      src = [dome(0.42, 0.55), dome(0.22, 0.88)].concat(src);
    }
    const sections = src.map(r => ({
      y: r.y,
      points: (round ? roundSection(r.hw, r.hd, { n:ringN, pFront:limbP(r), pBack:o.pBack || limbP(r) }) : makeBodyProfile(r.hw, r.hd))
        .map(([x, z]) => [x + (r.dx || 0), z + (r.dz || 0)]),
    }));
    const geo = makeLoft({ sections, closedTop:o.closedTop, closedBottom:o.closedBottom });
    geo.userData.garment = true;   // 衣服の構築数の確認用(HDR-T4-14、motionBodySnapshot の cloth)
    if(round) geo.userData.garmentRound = true;
    return geo;
  }

  /* makeOpenGarmentLoft(rings): 前が開いた衣服(前開きのコート)用の Loft
     (CHARACTER-VIS-001 T-4 魔法使い)。makeGarmentLoft と同じく makeLoft を
     使い、各断面を「前に開口のある厚みを持った C 字」にしただけ ―― 新しい
     衣服システムではない。ring は { y, hw, hd, open(前の開口の半幅), t(厚み) }。
     外周は makeBodyProfile と同じ向き(左→後ろ→右)に並べ、内周は逆向きに
     戻るので、外周・内周とも面の向きが外(布の表面)を向く。上下は塞がない */
  const OPEN_GARMENT_SEGMENTS = 10;
  function makeOpenGarmentLoft(rings){
    // W6: プレイヤー(影の旅人以外)は分割を増やし、段の間を曲線で補う(makeGarmentLoft と同じ)
    const segs = garmentRound ? 18 : OPEN_GARMENT_SEGMENTS;
    const src = garmentRound ? garmentRingsSmooth(rings.map(r => Object.assign({}, r))).map((r, i, arr) => {
      // 補った段の開口・厚みは隣の段の平均
      if(r.open !== undefined) return r;
      const a = arr[i - 1], b = arr[i + 1];
      return Object.assign(r, { open: 0.5*(a.open + b.open), t: 0.5*(a.t + b.t) });
    }) : rings;
    const sections = src.map(r => {
      const a0 = Math.asin(Math.min(0.95, r.open / r.hw));
      const outer = [], inner = [];
      for(let i=0;i<=segs;i++){
        // 角度は前(+z)から測る。左前(2π - a0)から後ろを回って右前(a0)へ
        const th = (Math.PI*2 - a0) - (Math.PI*2 - 2*a0)*i/segs;
        outer.push([r.hw*Math.sin(th), r.hd*Math.cos(th)]);
        inner.push([(r.hw - r.t)*Math.sin(th), (r.hd - r.t)*Math.cos(th)]);
      }
      return { y: r.y, points: outer.concat(inner.reverse()) };
    });
    const geo = makeLoft({ sections, closedTop:false, closedBottom:false });
    geo.userData.garment = true;   // 衣服の構築数の確認用(HDR-T4-14)
    return geo;
  }

  /* =========================================================
     LOFT HEAD(グラフィック刷新: LatheGeometry脱却・第七弾、Torso/Pelvis/
     Thigh/Calf/UpperArm/Forearmに続く。Player人体部位としては最後の1つ)

     HEAD_PROFILE/limbGeo自体は削除・変更していない(buildBoss()が今も
     直接使っているため、他の部位と同じ扱い)。差し替えるのはbuildPlayer()
     側のPlayer Head生成呼び出し1箇所だけ。Hair(SphereGeometry)・Eye・
     Neck・Helmet/Hat/Hood・Animation・headScaleGroupは今回一切変更しない
     ―― 「頭が球に見える」原因はHead本体(Lathe)とHair(Sphere)の両方に
     あるが、今回はHead本体だけを切り分けて置き換える(Hairは別フェーズ)。

     他部位までの4点矩形と違い、Headは6点断面にする(4点だと箱型に
     見えすぎるため)。ただし正六角形にはしない ―― 顔の向きを持たない
     形になってしまうため、下記HEAD_HEX_TEMPLATEで意図的に非対称にした:
       - 顔側(+Z。既存Eyeが headR*0.90 のZ位置に張り出しているのと同じ
         向き)は、幅広く・ほぼ平らな1辺(P0-P1)。
       - 後頭部側(-Z)は、中心近くに寄った2点(P3-P4)による短い辺 ――
         正面から見た輪郭上は「頂点1つ」に近く読める、緩やかに絞った
         後頭部にする。
       - 左右の頬(P2/P5)がその断面のWidthそのもの(最大幅)を持つ。
     このテンプレート自体はどの断面でも共通で、断面ごとのwidth/depthで
     一様にスケールするだけ(Torso等のrectangleテンプレートと同じ考え方)。

     高さ方向はChin(顎、下端)→Jaw→Cheek(頬骨、最大幅)→UpperHead→
     Crown(頭頂、上端)の5段。Cheekの幅(widthMul=1.00)は旧HEAD_PROFILEの
     最大半径(u=0.46男/0.62女、値1.00×B.headR)とそのまま同じ実効値に
     している。Cheekの高さ(yFrac=0.52)がちょうどEye/Head中心付近に来る
     よう合わせてあり、CheekのFace側Z(depthMul0.88×テンプレート1.00倍)
     は headR×0.88 ―― 既存Eyeの headR*0.90 という基準値とほぼ同じ
     オーダーになるため、Eyeが新しい顔面から浮いたり埋まったりしない。
     Chinの幅(widthMul=0.38)もNeck半径(B.neck*1.15)より十分大きく、
     「首に刺さった棒」には見えない大きさを保っている。
  ========================================================= */
  // 点の並びは反時計回り(既存Torso等の矩形テンプレート
  // [[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]] と同じ巻き方向)。makeLoft()の
  // 面の向き(外向き法線)はこの並び順を前提にしているため、時計回りに
  // 並べると signedVolume が負になる(裏返る) ―― 実装時にテストで検出済み
  const HEAD_HEX_TEMPLATE = [
    [-0.78, 1.00],   // 顔側左(平らな顔の辺)
    [-1.00, 0.05],   // 頬(左)―― この断面の最大幅
    [-0.22,-1.15],   // 後頭部(左)―― 中心寄りに絞った短い辺
    [ 0.22,-1.15],   // 後頭部(右)―― 中心寄りに絞った短い辺
    [ 1.00, 0.05],   // 頬(右)―― この断面の最大幅
    [ 0.78, 1.00],   // 顔側右(平らな顔の辺)
  ];
  /* Face再設計フェーズ(Phase A): 鼻〜口のぷっくりした隆起。従来の
     HEAD_HEX_TEMPLATEは顔側が「faceR→faceL」の1本の平らな辺だけだった
     ため、そこに鼻〜口を表現する頂点が無かった。この2点(顔側右→
     鼻〜口右→鼻〜口左→顔側左、の順で挿入)を追加し、平らな1辺を
     「幅を持った浅い台形の隆起」に変える。1点(鋭い頂点、中央一点に
     収束するV字)ではなく左右2点にしているのは、指示の「シャープな
     稜線を作らず柔らかい印象に」「鼻先のような尖った頂点を作らない」を
     低ポリのまま満たすため。X係数は±0.30 ―― faceL/R(±0.78)より内側
     だが、極端に中央へ寄せず十分な横幅を残した「台形」にしてある。
     Z係数は顔側の面(faceL/R)と同じ1.00 ―― 実際の突出量は倍率では
     なく、makeCharacterHead()側でsectionごとのnosePush(前方への
     加算オフセット、後述)を足す方式にする(倍率方式は「断面ごとに
     Head全体のサイズ感が変わって見える」「nosePush=0で頂点が中心へ
     潰れて退化三角形になりやすい」というリスクがあるため不採用)。 */
  const HEAD_NOSE_TEMPLATE = [
    [ 0.30, 1.00],   // 鼻〜口(右)
    [-0.30, 1.00],   // 鼻〜口(左)
  ];
  /* Head / Hair / Headwear Global Visual Integration再修正フェーズ:
     過去2回、depthMulを断面ごとに個別の値で手打ちしていた(chin0.40/
     jaw0.62/cheek0.86/upperHead1.00→0.78/crown0.75)。1回目はupperHeadの
     depthMulが全断面中最大になっていて額と後頭部が同時に突き出る「こぶ」
     になっていたため0.78へ下げたが、その結果「cheekのdepthMul(0.86)が
     今度は全断面中最大になる」という同種の問題を別の断面へ移しただけに
     なっていた ―― 実機Playwright比較(Side View)で、頬・鼻口まわりが
     Helmetの下から丸い塊としてはみ出して見えることを確認した。

     個別断面を都度手で調整するやり方そのものが同じ見逃しを繰り返す
     原因と判断し、depthMulを断面ごとの独立値にするのをやめ、
     「depthMul = widthMul * DEPTH_TO_WIDTH_RATIO」という単一のルールに
     置き換えた。widthMulは各断面の顔の横幅そのもの(頬が最大、顎・頭頂が
     細い)を表す既存の値で、これに一定比率(0.80)を掛けるだけなので、
     どの断面also「幅に対して奥行きだけ突出する」ことが構造的に起こらない
     ―― 特定の断面だけが前後に「こぶ」状に飛び出す問題を、値の調整では
     なくルールの変更で根本的に防ぐ。実際の突出量(前方=鼻・後方=後頭部)
     は、この上にnosePush(鼻〜口点だけの前方加算オフセット)とHEAD_DEPTH_
     MUL(全断面共通の追加圧縮、06-player-enemy.js側で適用)を重ねて
     微調整する。nosePushはJaw/Cheekのみに残すが、Cheekは目の高さに近い
     ため以前より控えめ(0.07→0.04)にし、頬の膨らみがEyeより大きく前へ
     出すぎないようにした */
  const DEPTH_TO_WIDTH_RATIO = 0.80;
  const HEAD_SECTION_RATIOS = {
    chin:      { yFrac:0.00, widthMul:0.38, nosePush:0.03 },  // 顎、下端
    jaw:       { yFrac:0.22, widthMul:0.72, nosePush:0.08 },  // 口の高さ。鼻〜口の隆起がピーク
    cheek:     { yFrac:0.52, widthMul:1.06, nosePush:0.04 },  // 頬骨、最大幅。Eyeの高さに近いため控えめ
    upperHead: { yFrac:0.80, widthMul:0.92, nosePush:0.00 },  // 額〜生え際、隆起なし
    crown:     { yFrac:1.00, widthMul:0.60, nosePush:0.00 },  // 頭頂、上端。隆起なし
  };
  Object.values(HEAD_SECTION_RATIOS).forEach(r => { r.depthMul = r.widthMul * DEPTH_TO_WIDTH_RATIO; });

  /* CHARACTER-VIS-002 T-2R-3(DEC-038 H-1 = O1: 既存の頭のメッシュの拡張): 4職(と上位4職)の頭。
     T-1 の頭(HEAD_SECTION_RATIOS_SOFT、8 点 × 5 段・奥行きが幅の 0.68 倍・顔の前面が平らな 1 枚)は、
     Human Review B「顔が平面的で輪郭が不自然」の原因だった(.ai/reports/CHARACTER-VIS-002-T2-human-review.md §2)。
     ここでは同じ Loft の仕組みのまま、断面を 20 点 × 12 段にし(T-2R-3 の最初は 16 点 × 10 段、下の再修正で増やした)、各段を「前半分・後ろ半分で別の深さと丸みを持つ
     超楕円」で作る(headSectionPointsV2):
       widthMul … 半幅(headR 比)。頬・目の高さ(0.54)が最大。被り物の下(0.72 より上)は帽子の内側に収まる幅
       frontMul … 顔の中心線の前への深さ(headR 比)。額 → 鼻筋 → 口元 → 顎先の横顔の線
       backMul  … 後頭部の深さ(headR 比)。T-1 の 0.83 より深く、丸い頭蓋
       nf / nb  … 前 / 後ろの丸みの指数(2 = 楕円。大きいほど角が張る)。頬・口元の段は 2.5 で頬がふっくら、
                  額・頭頂・顎は 2.0〜2.2 で丸い。顔は平らな板にならず、単純な球にもならない
       socket   … 目の高さの段で、鼻筋の両側(11.25°・22.5°・33.75° に 0.5 / 1 / 0.6、目の中心のまわり)を奥へ下げる量(headR 比)。
                  鼻筋が残り、目のまわりに奥行きができる
     寸法はすべて o.width(= headR)基準で、o.depth(HEAD_DEPTH_MUL)は使わない(奥行きは frontMul / backMul で直接
     決める。HEAD_DEPTH_MUL を変えても 4職の頭は変わらない: T-2R-3 Review N-3)。
     影の旅人・敵・NPC は既定の HEAD_SECTION_RATIOS のまま(共通の関数の既定値は変えない: T-0)。
     髪の殻・顔の部品・被り物の判定は headSectionPoints / headOutlineAt / headRatioAt を通して自動で追従する */
  /* T-2R-3 再修正(Human Review 2026-11-28: 45° で頬の膨らみと奥行き、横顔で鼻・口元・顎の前後の立体が不足)。
     頭蓋・後頭部・正面の輪郭・下からの接続(Human が合格とした部分)は変えず、顔の部分だけを足す:
       center     … 顔の中心線(0°)を前へ出す量(headR 比)。横顔の線: 顎先 → 顎の窪み → 下唇 → 口元(膨らみ)→
                    鼻の下(鼻先より奥へ引っ込む段)→ 鼻先(最も前)→ 鼻の付け根(目の高さ)→ 眉 → 額
       centerSide … center のうち 11.25° に掛ける割合(22.5° にはその 2 乗)。口元は広く(0.55〜0.62)、鼻は細く(0.25)
       cheek      … 頬を外へ押し出す量(headR 比)。22.5°・33.75°・45°・67.5° に 0.35 / 0.75 / 1 / 0.45 で分ける
     重みは headV2Weights。顔の前側(67.5° まで)だけを動かすので、横(90°)・後ろ・帽子の下(0.66 より上は不変)の形と
     髪の殻の関係は変わらない(顎の下 0.00 は顔の中心線だけ少し前へ: 顎の底を丸める)。横顔の起伏は 1 つの段に曲がりを
     集めず、どの段でも曲がりがおよそ 30° 以内になるよう隣の段へ分ける(Round 2 Review M-1: 段の折れが折れ線・溝に見えた)。
     引っ込み(center が負)は centerSide 1.0 で幅広く掛け、中心線の点が隣の点より奥にならない(縦の溝を作らない)。
     下唇(0.24)と鼻の下(0.36)の段を足し(10 段 → 12 段)、Review M-1 で顔の前側だけ点を
     足した(16 → 20 点: ±11.25°・±33.75°)。追加の段の幅・後ろの深さ・指数は上下の段の中間(横・後ろの差 ≤ 0.005 headR) */
  const HEAD_SECTIONS_V2 = {
    chinBase:  { yFrac:0.00, widthMul:0.40, frontMul:0.34, backMul:0.30, nf:2.0, nb:2.0, socket:0,     center:0.05, centerSide:0.60, cheek:0     }, // 顎の下
    chin:      { yFrac:0.08, widthMul:0.64, frontMul:0.56, backMul:0.52, nf:2.2, nb:2.0, socket:0,     center:0.04, centerSide:0.60, cheek:0     }, // 顎先(小さく丸い)
    jaw:       { yFrac:0.18, widthMul:0.89, frontMul:0.70, backMul:0.70, nf:2.6, nb:2.1, socket:0,     center:-0.005, centerSide:1.00, cheek:0.02 }, // 顎の窪み(下唇と顎先の間、幅広く浅い)・下頬
    lowerLip:  { yFrac:0.24, widthMul:0.945, frontMul:0.73, backMul:0.77, nf:2.6, nb:2.1, socket:0,     center:0.035, centerSide:0.70, cheek:0.035 }, // 下唇
    mouth:     { yFrac:0.30, widthMul:1.00, frontMul:0.76, backMul:0.84, nf:2.6, nb:2.1, socket:0,     center:0.06, centerSide:0.62, cheek:0.055 }, // 口元(前への膨らみ)・頬
    subNose:   { yFrac:0.36, widthMul:1.025, frontMul:0.77, backMul:0.88, nf:2.5, nb:2.1, socket:0,     center:0.04, centerSide:0.60, cheek:0.065 }, // 鼻の下(鼻先より奥・口元とほぼ同じ深さで、口元と鼻をつなぐ)
    noseBase:  { yFrac:0.42, widthMul:1.05, frontMul:0.78, backMul:0.92, nf:2.4, nb:2.1, socket:0,     center:0.07, centerSide:0.30, cheek:0.065 }, // 鼻先の高さ(横顔で最も前)・頬骨
    eye:       { yFrac:0.54, widthMul:1.06, frontMul:0.76, backMul:0.95, nf:2.3, nb:2.1, socket:0.040, center:0.04, centerSide:0.20, cheek:0.035 }, // 鼻の付け根・眼窩(最大幅)
    brow:      { yFrac:0.66, widthMul:1.00, frontMul:0.74, backMul:0.93, nf:2.2, nb:2.1, socket:0.010, center:0,     centerSide:0,    cheek:0     }, // 眉の骨(眉は描かない: E-3 = B)
    forehead:  { yFrac:0.78, widthMul:0.88, frontMul:0.64, backMul:0.84, nf:2.1, nb:2.1, socket:0,     center:0,     centerSide:0,    cheek:0     }, // 額(帽子の内側)
    upperHead: { yFrac:0.89, widthMul:0.70, frontMul:0.46, backMul:0.64, nf:2.0, nb:2.0, socket:0,     center:0,     centerSide:0,    cheek:0     },
    crown:     { yFrac:1.00, widthMul:0.34, frontMul:0.18, backMul:0.26, nf:2.0, nb:2.0, socket:0,     center:0,     centerSide:0,    cheek:0     }, // 頭頂
  };

  /* =========================================================
     CHARACTER-VIS-002 T-2R-3 顔造形方針の再定義(DEC-039: Stylized Realism / Geometry + Texture)
     ローポリの可愛い顔から、骨格・顔面の凹凸・自然な横顔を持つスタイライズド・リアリズムへ。顔の立体
     (眉骨・眼窩・鼻筋と鼻先・鼻翼と鼻下・頬骨と頬・口元・顎)はメッシュの形で作り、テクスチャ・陰影に頼らない。
     作り方(O1 の延長):
       ・土台 … HEAD_SECTIONS_V2 の幅・深さ・丸み・頬の値をそのまま使う頭蓋(HEAD_V3_BASE)。正面の輪郭・67.5° より
         後ろの点・帽子の下(0.72 より上)は V2 と同じ形(眉骨だけ 0.66〜0.70 の前側にかかる)
       ・顔の起伏 … 土台の点に、顔の前側だけで効く連続した「骨格の場」(headV3FaceField: 眉骨・眼窩・鼻筋・鼻先・
         鼻翼・上唇・下唇・顎の窪み・顎先・頬骨・頬)を足す。どの角度・高さでも計算できる関数なので、点の密度に依らない
       ・点の密度 … 顔の前側だけ細かく(中心線の近くほど細かい角度 HEAD_V3_DEGS)、顔の高さだけ段を細かく
         (HEAD_V3_YFRACS)。横・後ろの角度(67.5° 以降)は V2 と同じ
     案(HEAD_V3_VARIANTS): A = 標準、B = 骨格を強めに。顔確認モード(?dev=1)で比較する。ゲームは A */
  /* 土台は T-2R-3 の前の版(HEAD_SECTIONS_V2)の幅・深さ・丸み・頬(cheek)の値をそのまま使う(Review M-2: 正面の輪郭・
     67.5° より後ろの点を前の版と同じにする。顔の中心線(center)と眼窩(socket)だけは骨格の場で作り直すので使わない) */
  const HEAD_V3_BASE = (()=>{
    const out = {};
    Object.entries(HEAD_SECTIONS_V2).forEach(([k, r])=>{ out[k] = { yFrac:r.yFrac, widthMul:r.widthMul, frontMul:r.frontMul, backMul:r.backMul, nf:r.nf, nb:r.nb, cheek:r.cheek }; });
    return out;
  })();
  // 顔の高さ(0.10〜0.60)は細かく。鼻先〜鼻の下(0.385〜0.45)は特に細かい
  const HEAD_V3_YFRACS = [0.00, 0.10, 0.18, 0.22, 0.255, 0.285, 0.315, 0.345, 0.37, 0.385, 0.40, 0.415,
    0.43, 0.45, 0.48, 0.52, 0.56, 0.60, 0.66, 0.72, 0.78, 0.89, 1.00];
  // 顔の中心線(0°)からの角度。中心線の近くほど細かい(超楕円は小さい角度で横へ大きく進むため)。67.5° 以降は V2 と同じ
  const HEAD_V3_DEGS_HALF = [0, 2.5, 5, 8, 12, 16, 21, 27, 33.75, 41, 50, 58, 67.5, 90, 112.5, 135, 157.5, 180];
  const HEAD_V3_DEGS = (()=>{ const a = [...HEAD_V3_DEGS_HALF]; for(let i=HEAD_V3_DEGS_HALF.length-2;i>=1;i--) a.push(360 - HEAD_V3_DEGS_HALF[i]); return a; })();
  /* 骨格の場の強さ(headR 比)。A = 標準、B = 骨格を強めに */
  const HEAD_V3_VARIANTS = {
    A: { brow:0.040, socket:0.065, bridge:0.095, tip:0.035, alar:0.026, upperLip:0.032, lowerLip:0.026, sulcus:0.020, chin:0.075, cheekbone:0.050, cheek:0.020 },
    B: { brow:0.055, socket:0.085, bridge:0.120, tip:0.040, alar:0.032, upperLip:0.036, lowerLip:0.030, sulcus:0.028, chin:0.090, cheekbone:0.068, cheek:0.016 },
  };
  let headV3Variant = 'A';   // 顔確認モードが案を切り替えるときだけ一時的に変える(ゲームは A)
  const gauss = a => Math.exp(-a*a);
  const smooth01 = t => { t = Math.max(0, Math.min(1, t)); return t*t*(3 - 2*t); };
  /* 骨格の場: 土台の点(角度 deg = 0〜180、横位置 xs = |x|/headR、高さ y = yFrac)に足す量。
     dz … 前(+Z)へ、dr … その点の向き(外)へ。顔の前側(〜67.5°)だけで効く */
  function headV3FaceField(deg, xs, y, V){
    const front = 1 - smooth01((deg - 45)/22.5);         // 45° まで 1、67.5° で 0(67.5° より後ろの点は前の版と同じ)
    if(front <= 0) return { dz:0, dr:0 };
    let dz = 0, dr = 0;
    // 眉骨: 目の上の横の張り(眉間も少し)
    dz += V.brow*gauss((y - 0.655)/0.032)*gauss((xs - 0.28)/0.34);
    // 眼窩: 目のまわりを奥へ(目の中心 x ≈ 0.365、y ≈ 0.545)
    dz -= V.socket*gauss((xs - 0.37)/0.15)*gauss((y - 0.545)/0.06);
    // 鼻筋: 眉間(0.58)から鼻先(0.43)へ高くなる細い稜線。鼻先の下(0.40 より下)で急に引っ込む
    {
      const t = Math.max(0, Math.min(1, (0.585 - y)/0.155));
      let h = 0.25 + 0.75*Math.pow(t, 1.2);                 // 付け根 0.25 → 鼻先 1
      if(y > 0.585) h *= gauss((y - 0.585)/0.035);          // 眉間へ消える
      if(y < 0.405) h *= gauss((y - 0.405)/0.042);          // 鼻の下(鼻柱)で引っ込む(急すぎると輪郭線が折れ目から覗く)
      const w = 0.050 + 0.030*t;                            // 稜線の幅(鼻先ほど広い)
      dz += V.bridge*h*gauss(xs/w);
    }
    // 鼻先の丸み
    dz += V.tip*gauss(xs/0.07)*gauss((y - 0.425)/0.024);
    // 鼻翼(小鼻): 鼻先の両脇・少し下
    dz += V.alar*gauss((xs - 0.115)/0.05)*gauss((y - 0.41)/0.028);
    // 上唇・下唇・顎の窪み・顎先(口元は鼻先より後ろ、顎先へ下がる)
    dz += V.upperLip*gauss(xs/0.18)*gauss((y - 0.305)/0.045);
    dz += V.lowerLip*gauss(xs/0.15)*gauss((y - 0.255)/0.032);
    dz -= V.sulcus*gauss(xs/0.22)*gauss((y - 0.205)/0.035);
    dz += V.chin*gauss(xs/0.19)*gauss((y - 0.12)/0.055);   // 顎先(適度にシャープ。下唇より少し後ろまで出す: Review S-1)
    // 頬骨(目の外下)と頬
    dr += V.cheekbone*gauss((deg - 50)/13)*gauss((y - 0.47)/0.06);
    dr += V.cheek*gauss((deg - 38)/16)*gauss((y - 0.33)/0.07);
    return { dz: dz*front, dr: dr*front };
  }
  /* 4職(T-2R-3 / DEC-039)の断面: 土台の超楕円 + 骨格の場。degs を渡すと、その角度の点だけ返す(髪の殻は V2 の
     20 点の角度で頭の点を求める) */
  function headSectionPointsV3(o, r, degs){
    const W = o.width, V = HEAD_V3_VARIANTS[headV3Variant] || HEAD_V3_VARIANTS.A;
    const hw = W*r.widthMul, hf = W*r.frontMul, hb = W*r.backMul;
    return (degs || HEAD_V3_DEGS).map(degFull=>{
      const th = -degFull*Math.PI/180, sn = Math.sin(th), cs = Math.cos(th);
      const front = cs >= 0;
      const e = 2/(front ? r.nf : r.nb);
      let x = hw*sgnPow(sn, e);
      let z = (front ? hf : hb)*sgnPow(cs, e);
      const deg = degFull > 180 ? 360 - degFull : degFull;
      // 前の版の頬の押し出し(土台の一部。67.5° の点にも 0.45 倍で効くので、横の点が前の版と同じになる)
      if(r.cheek){ const wc = headV2Weights(deg, r).cheek; if(wc){ const len = Math.hypot(x, z) || 1; x += x/len*W*r.cheek*wc; z += z/len*W*r.cheek*wc; } }
      const f = headV3FaceField(deg, Math.abs(x)/W, r.yFrac, V);
      if(f.dr){ const len = Math.hypot(x, z) || 1; x += x/len*W*f.dr; z += z/len*W*f.dr; }
      z += W*f.dz;
      return [x, z];
    });
  }
  /* 4職の頭の段の表(HEAD_V3_YFRACS の高さ。土台は HEAD_V3_BASE を補間、v3 = 1 の印) */
  const HEAD_SECTIONS_V3 = (()=>{
    const out = {};
    HEAD_V3_YFRACS.forEach((y, i)=>{ out['r' + i] = Object.assign(headRatioAt(y, HEAD_V3_BASE), { v3:1 }); });
    return out;
  })();

  /* =========================================================
     CHARACTER-VIS-002 T-2R-3 再設計(DEC-039 Head Redesign / Stylized Realism B)
     顔の部品だけでなく、頭蓋そのもののシルエットから設計し直す(.ai/tasks/CHARACTER-VIS-002.md「Head Redesign」)。
     領域ごとに形を分ける:
       頭頂 … 丸く膨らませすぎない(上の段を広く・低く: 0.89 / 0.95 / 1.00)
       額   … 前へ適度に丸く、眉骨との境に面の変化(骨格の場の眉骨)
       側頭(こめかみ)… 引き締める(headV4SkullField の temple: 横 80° 付近・高さ 0.64 を内へ)
       頬骨 … 張り出し(cheekbone: 52°・0.47 を外へ)と、その下の面の変化(subCheek: 55°・0.34 を内へ)
       下顎 … 顎の角(jaw: 95°・0.21 を外へ、後ろ半分の丸みの指数 2.3 で角を作る)から顎先へ細くなる
       顎先 … 丸みを残して適度にシャープ(0.08 の段を細く、骨格の場の chin)
       後頭部 … 帽子の下(0.72)より下で後ろへ張り出す(0.54〜0.66 の backMul 1.00〜1.02)。うなじ(0.30 より下)は細い
     顔の起伏は候補 B(Human 決定)の骨格の場(鼻筋・鼻先・鼻翼・眉骨・眼窩・唇・顎の窪み・顎先)を使い、頬骨・頬は
     上の頭蓋の場で作る。帽子の下(0.72 より上)は帽子の内側に収まる寸法(E2E の貫通の確認)。影の旅人は既定のまま */
  const HEAD_V4_BASE = {
    r00: { yFrac:0.00, widthMul:0.36, frontMul:0.30, backMul:0.26, nf:2.0, nb:2.0 },  // 顎の下
    r08: { yFrac:0.08, widthMul:0.54, frontMul:0.52, backMul:0.44, nf:2.2, nb:2.0 },  // 顎先
    r16: { yFrac:0.16, widthMul:0.78, frontMul:0.64, backMul:0.58, nf:2.4, nb:2.2 },  // 下顎
    r22: { yFrac:0.22, widthMul:0.88, frontMul:0.70, backMul:0.68, nf:2.6, nb:2.3 },  // 顎の角(後ろの角を張る)
    r30: { yFrac:0.30, widthMul:0.97, frontMul:0.75, backMul:0.80, nf:2.5, nb:2.2 },  // 口元・頬
    r36: { yFrac:0.36, widthMul:1.00, frontMul:0.77, backMul:0.88, nf:2.4, nb:2.1 },
    r42: { yFrac:0.42, widthMul:1.03, frontMul:0.78, backMul:0.94, nf:2.3, nb:2.1 },
    r48: { yFrac:0.48, widthMul:1.05, frontMul:0.78, backMul:0.98, nf:2.3, nb:2.1 },  // 頬骨の高さ(最大幅)
    r54: { yFrac:0.54, widthMul:1.04, frontMul:0.76, backMul:1.00, nf:2.3, nb:2.1 },
    r60: { yFrac:0.60, widthMul:1.01, frontMul:0.75, backMul:1.02, nf:2.2, nb:2.1 },  // 後頭部の張り出し
    r66: { yFrac:0.66, widthMul:0.98, frontMul:0.74, backMul:1.00, nf:2.2, nb:2.1 },
    r72: { yFrac:0.72, widthMul:0.94, frontMul:0.70, backMul:0.92, nf:2.2, nb:2.0 },  // 帽子の下端(帽子の内側)
    r78: { yFrac:0.78, widthMul:0.89, frontMul:0.64, backMul:0.84, nf:2.1, nb:2.0 },  // 額
    r89: { yFrac:0.89, widthMul:0.76, frontMul:0.48, backMul:0.66, nf:2.0, nb:2.0 },  // 頭頂(広く・低く)
    r95: { yFrac:0.95, widthMul:0.62, frontMul:0.36, backMul:0.52, nf:2.0, nb:2.0 },
    r100:{ yFrac:1.00, widthMul:0.40, frontMul:0.20, backMul:0.28, nf:2.0, nb:2.0 },
  };
  const HEAD_V4_YFRACS = [0.00, 0.08, 0.13, 0.18, 0.22, 0.255, 0.285, 0.315, 0.345, 0.37, 0.385, 0.40, 0.415,
    0.43, 0.45, 0.48, 0.52, 0.56, 0.60, 0.64, 0.68, 0.72, 0.78, 0.89, 0.95, 1.00];
  /* 頭蓋の領域の場(全周の角度で効く。dr = その点の向き(外)へ、headR 比) */
  function headV4SkullField(deg, y){
    let dr = 0;
    dr -= 0.045*gauss((deg - 82)/20)*gauss((y - 0.64)/0.06);   // こめかみを引き締める
    dr += 0.065*gauss((deg - 52)/14)*gauss((y - 0.47)/0.05);   // 頬骨の張り出し
    dr -= 0.025*gauss((deg - 56)/15)*gauss((y - 0.34)/0.05);   // 頬骨の下の面の変化
    dr += 0.012*gauss((deg - 95)/18)*gauss((y - 0.21)/0.04);   // 顎の角(正面の可愛らしさのため控えめ)
    return dr;
  }
  // 候補 B の顔の骨格の場(頬骨・頬は頭蓋の場で作るので 0)
  const HEAD_V4_FACE = Object.assign({}, HEAD_V3_VARIANTS.B, { cheekbone:0, cheek:0 });
  function headSectionPointsV4(o, r, degs){
    const W = o.width;
    const hw = W*r.widthMul, hf = W*r.frontMul, hb = W*r.backMul;
    return (degs || HEAD_V3_DEGS).map(degFull=>{
      const th = -degFull*Math.PI/180, sn = Math.sin(th), cs = Math.cos(th);
      const front = cs >= 0;
      const e = 2/(front ? r.nf : r.nb);
      let x = hw*sgnPow(sn, e);
      let z = (front ? hf : hb)*sgnPow(cs, e);
      const deg = degFull > 180 ? 360 - degFull : degFull;
      const f = headV3FaceField(deg, Math.abs(x)/W, r.yFrac, HEAD_V4_FACE);
      const dr = (r.v4 === 2 ? headV4BSkullField(deg, r.yFrac) : headV4SkullField(deg, r.yFrac)) + f.dr;
      if(dr){ const len = Math.hypot(x, z) || 1; x += x/len*W*dr; z += z/len*W*dr; }
      z += W*f.dz;
      return [x, z];
    });
  }
  const HEAD_SECTIONS_V4 = (()=>{
    const out = {};
    HEAD_V4_YFRACS.forEach((y, i)=>{ out['r' + i] = Object.assign(headRatioAt(y, HEAD_V4_BASE), { v3:1, v4:1 }); });
    return out;
  })();
  /* 案 2(Head Redesign Review M-1 / M-2): 頭の比率から変える。高さ(2 × headR、4.75 頭身)はそのまま、幅を細くして縦長に
     (最大の半幅 約 0.92 / 半分の高さ 1.00)。下顎は顎の角(0.22)で幅の傾きを折る。後頭部は 0.60 で張り出し、うなじ(0.30 より下)を
     細くして横から見て頭蓋と首を分ける。頭頂は広く低く。頬骨は斜めの稜、こめかみ・頬骨の下は縦にも広く緩やかな面の変化
     (横縞にしない)。顔の骨格の場は候補 B のまま */
  const HEAD_V4B_BASE = {
    r00: { yFrac:0.00, widthMul:0.30, frontMul:0.30, backMul:0.24, nf:2.0, nb:2.0 },
    r08: { yFrac:0.08, widthMul:0.43, frontMul:0.52, backMul:0.40, nf:2.2, nb:2.0 },  // 顎先(小さめ・適度にシャープ)
    r13: { yFrac:0.13, widthMul:0.54, frontMul:0.60, backMul:0.48, nf:2.3, nb:2.2 },
    r16: { yFrac:0.16, widthMul:0.60, frontMul:0.64, backMul:0.52, nf:2.4, nb:2.3 },
    r22: { yFrac:0.22, widthMul:0.76, frontMul:0.70, backMul:0.60, nf:2.6, nb:2.5 },  // 顎の角(ここで幅の傾きが折れる)
    r30: { yFrac:0.30, widthMul:0.82, frontMul:0.75, backMul:0.74, nf:2.5, nb:2.3 },
    r36: { yFrac:0.36, widthMul:0.85, frontMul:0.77, backMul:0.84, nf:2.4, nb:2.1 },
    r42: { yFrac:0.42, widthMul:0.87, frontMul:0.78, backMul:0.92, nf:2.3, nb:2.1 },
    r48: { yFrac:0.48, widthMul:0.88, frontMul:0.78, backMul:0.98, nf:2.3, nb:2.1 },
    r54: { yFrac:0.54, widthMul:0.875,frontMul:0.76, backMul:1.01, nf:2.3, nb:2.1 },
    r60: { yFrac:0.60, widthMul:0.86, frontMul:0.75, backMul:1.03, nf:2.2, nb:2.1 },  // 後頭部の張り出し
    r66: { yFrac:0.66, widthMul:0.84, frontMul:0.74, backMul:1.00, nf:2.2, nb:2.1 },
    r72: { yFrac:0.72, widthMul:0.82, frontMul:0.70, backMul:0.92, nf:2.2, nb:2.0 },
    r78: { yFrac:0.78, widthMul:0.78, frontMul:0.64, backMul:0.84, nf:2.1, nb:2.0 },
    r89: { yFrac:0.89, widthMul:0.68, frontMul:0.48, backMul:0.66, nf:2.0, nb:2.0 },  // 頭頂(広く・低く)
    r95: { yFrac:0.95, widthMul:0.55, frontMul:0.36, backMul:0.52, nf:2.0, nb:2.0 },
    r100:{ yFrac:1.00, widthMul:0.36, frontMul:0.20, backMul:0.28, nf:2.0, nb:2.0 },
  };
  /* 案 2 の頭蓋の場。角度は 120° を 1 として高さ(yFrac)と同じ尺度で距離を測る */
  function headV4BSkullField(deg, y){
    const u = deg/120;
    let dr = 0;
    // こめかみ: 縦にも広く緩やかに引き締める
    dr -= 0.035*gauss((deg - 85)/24)*gauss((y - 0.64)/0.09);
    // 頬骨: 目の外下(32°・0.47)から外下(64°・0.37)へ斜めに下がる、幅の広い低い膨らみ(稜からの距離で緩やかに減る、両端は滑らかに消える)。
    // 狭く高い稜は目の下の暗い横線と眼窩との溝になった(Round 2 Review M-2R)
    // 髪が側頭を覆う 70° より前で終える(その後ろで頭が髪の外に出ないように)
    {
      const ax = 32/120, ay = 0.47, bx = 64/120, by = 0.37;
      const dx = bx - ax, dy = by - ay, L2 = dx*dx + dy*dy;
      const t = Math.max(-0.2, Math.min(1.15, ((u - ax)*dx + (y - ay)*dy)/L2));
      const px = ax + dx*t, py = ay + dy*t;
      const d = Math.hypot(u - px, y - py);
      const ends = 1 - smooth01((Math.abs(t - 0.5) - 0.5)/0.15);
      dr += 0.048*gauss(d/0.065)*ends;
    }
    // 頬骨の下: 縦にも広い緩やかな面の変化
    dr -= 0.030*gauss((deg - 58)/20)*gauss((y - 0.31)/0.10);
    // 顎の角
    dr += 0.030*gauss((deg - 100)/14)*gauss((y - 0.20)/0.035);
    return dr;
  }
  const HEAD_SECTIONS_V4B = (()=>{
    const out = {};
    HEAD_V4_YFRACS.forEach((y, i)=>{ out['r' + i] = Object.assign(headRatioAt(y, HEAD_V4B_BASE), { v3:1, v4:2 }); });
    return out;
  })();
  /* 顔確認モードの比較(?dev=1 のみ): null = 案 2(ゲームと同じ)、'v4a' = 案 1、'prev' = 前の版(候補 B の V3)。
     組み立ての間だけ差し替えて戻す */
  let devHeadCompare = null;
  const devHeadSections = ()=> devHeadCompare === 'prev' ? HEAD_SECTIONS_V3 : devHeadCompare === 'v4a' ? HEAD_SECTIONS_V4 : HEAD_SECTIONS_V4B;
  const isHeadV2 = r => r && r.frontMul != null;
  const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  /* 断面の点の角度(顔の中心線からの度。巻き順は HEAD_HEX_TEMPLATE と同じ「前 → 左 → 後ろ → 右」)。
     T-2R-3 再修正(Review M-1): 顔の前側だけ点を足す(±11.25°・±33.75°)。横・後ろ(67.5° より後ろ)の角度は 16 点の時と同じ */
  const HEAD_V2_ANGLES = [0, 11.25, 22.5, 33.75, 45, 67.5, 90, 112.5, 135, 157.5, 180];
  const HEAD_V2_RING_DEGS = (()=>{ const a = [...HEAD_V2_ANGLES]; for(let i=HEAD_V2_ANGLES.length-2;i>=1;i--) a.push(360 - HEAD_V2_ANGLES[i]); return a; })();
  const HEAD_RING_POINTS_V2 = HEAD_V2_RING_DEGS.length;   // 20
  /* 角度ごとの重み(左右対称、度は 0〜180):
       center … 中心線を前へ(0° = 1、11.25° = centerSide、22.5° = centerSide の 2 乗: 鼻筋は細く、口元は広く)
       cheek  … 頬を外へ(22.5° = 0.35、33.75° = 0.75、45° = 1、67.5° = 0.45: 1 点に偏らず丸く。Review S-1)
       socket … 眼窩を奥へ(11.25° = 0.5、22.5° = 1、33.75° = 0.6) */
  function headV2Weights(deg, r){
    const cs = r.centerSide || 0;
    return {
      center: deg === 0 ? 1 : deg === 11.25 ? cs : deg === 22.5 ? cs*cs : 0,
      cheek:  deg === 22.5 ? 0.35 : deg === 33.75 ? 0.75 : deg === 45 ? 1 : deg === 67.5 ? 0.45 : 0,
      socket: deg === 11.25 ? 0.5 : deg === 22.5 ? 1 : deg === 33.75 ? 0.6 : 0,
    };
  }
  function headSectionPointsV2(o, r){
    const W = o.width;
    const hw = W*r.widthMul, hf = W*r.frontMul, hb = W*r.backMul;
    return HEAD_V2_RING_DEGS.map(degFull=>{
      const th = -degFull*Math.PI/180, sn = Math.sin(th), cs = Math.cos(th);
      const front = cs >= 0;
      const e = 2/(front ? r.nf : r.nb);
      let x = hw*sgnPow(sn, e);
      let z = (front ? hf : hb)*sgnPow(cs, e);
      const deg = degFull > 180 ? 360 - degFull : degFull;
      const w = headV2Weights(deg, r);
      if(r.socket) z -= W*r.socket*w.socket;
      // 顔の中心線を前へ: 鼻先・口元・顎の前後の起伏(T-2R-3 再修正)
      if(r.center) z += W*r.center*w.center;
      // 頬の膨らみ
      if(r.cheek && w.cheek){ const len = Math.hypot(x, z) || 1; x += x/len*W*r.cheek*w.cheek; z += z/len*W*r.cheek*w.cheek; }
      return [x, z];
    });
  }


  /* makeCharacterHead({width, depth, height}): makeCharacterForearm()と
     同じ考え方の、頭部専用Loft生成ヘルパー。widthとdepthは半幅・半厚みの
     基準値(旧limbGeo()のradius引数と同じ意味、B.headRをそのまま渡す)。
     heightは既存のHead高さ(buildPlayer()側で使っているB.headR*2)を
     そのまま渡す。ローカルy座標の範囲は旧limbGeo()と同じ-height/2〜
     +height/2(y=+height/2がCrown側=上、y=-height/2がChin側=下)なので、
     呼び出し側のposition/回転は変更不要。断面の点は
     HEAD_HEX_TEMPLATE(顔側の平らな面・頬・後頭部)の6点に、
     HEAD_NOSE_TEMPLATE(鼻〜口の隆起)の2点を「顔側右」の直後・
     「顔側左」の直前に挿入した計8点 ―― 反時計回りの巻き順を保っている
     (詳細はHEAD_NOSE_TEMPLATE側のコメント参照)。鼻〜口点のZだけ、
     顔側の面と同じ基準(hd*1.00)に、そのsectionのnosePush
     (o.depth基準の加算オフセット、倍率ではない)を足す。 */
  /* =========================================================
     Head Assembly 共通プロファイル(Single Source of Truth)

     Mesh識別Debug(全8クラス)で、額・側頭部・頬・後頭部下側の「外側
     シルエット」をSkin Head本体が形成し、Hair Capは頭頂の細い帯、Side
     Hairはほぼ埋没、Back Hairは完全埋没していることが判明した。原因は
     HeadとHairが別テンプレート(HEAD_HEX_TEMPLATE vs 旧HAIR_CAP_HEX_
     TEMPLATE)・別基準値(headR vs hairR)・別原点(頭の中心 vs 生え際)で
     生成されており、「HairがHeadの外側にある」ことがコード上どこにも
     保証されていなかったこと。実測でもHair Capの前面Zは全高さでHeadの
     前面Zより0.09〜0.18後方にあり、額を覆うことが構造的に不可能だった。

     そこで、Headの断面情報を唯一の基準(Single Source of Truth)にし、
     Hairはそこから導出する構造へ変更した。以下の3つのヘルパーが基準:
       headRatioAt(yFrac)      : 任意の高さの断面比率(断面間は線形補間)
       headSectionPoints(o,r)  : その断面の実際の輪郭点(8点)
       headOutlineAt(o,yFrac)  : その高さの実寸(半幅/前面Z/背面Z/側面Z)
     Hair Shell・Side Hair・Back Hair・Bangsはすべてこれらを経由して
     配置されるため、headR / HEAD_DEPTH_MUL / HEAD_SECTION_RATIOS を
     変更してもHairが自動的にHeadの外側へ追従する。 */
  // table: 断面の表(省略時は既定の HEAD_SECTION_RATIOS。4職は HEAD_SECTIONS_V2: T-2R-3)
  function headRatioAt(yFrac, table){
    const secs = Object.values(table || HEAD_SECTION_RATIOS);
    if(yFrac <= secs[0].yFrac) return Object.assign({}, secs[0], {yFrac});
    for(let i=0;i<secs.length-1;i++){
      const a = secs[i], b = secs[i+1];
      if(yFrac <= b.yFrac){
        const t = (yFrac - a.yFrac) / (b.yFrac - a.yFrac);
        // 表にある数値の列をすべて補間する(既定の表は widthMul / depthMul / nosePush、4職の表は T-2R-3 の列)
        const out = { yFrac };
        for(const key in a) if(key !== 'yFrac' && typeof a[key] === 'number') out[key] = a[key] + ((typeof b[key] === 'number' ? b[key] : a[key]) - a[key])*t;
        return out;
      }
    }
    return Object.assign({}, secs[secs.length-1], {yFrac});
  }
  function headSectionPoints(o, r){
    if(r && r.v4) return headSectionPointsV4(o, r);    // 4職(T-2R-3 再設計 / DEC-039 B)
    if(r && r.v3) return headSectionPointsV3(o, r);    // 4職(DEC-039 の最初の版)
    if(isHeadV2(r)) return headSectionPointsV2(o, r);   // T-2R-3 の前の版
    const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
    const facePts = HEAD_HEX_TEMPLATE.map(([fx,fz]) => [fx*hw, fz*hd]);
    const nosePts = HEAD_NOSE_TEMPLATE.map(([fx,fz]) => [fx*hw, fz*hd + o.depth*r.nosePush]);
    return [...facePts, ...nosePts];
  }
  /* headOutlineAt: その高さでのHeadの実寸。Hair/装飾の配置は必ずこれを
     基準にする(headRに独自係数を掛けた手打ち座標を使わない)。 */
  function headOutlineAt(o, yFrac){
    const r = headRatioAt(yFrac, o.sections);
    if(r && r.v3) return headOutlineAtV3(o, r, yFrac);
    if(isHeadV2(r)) return headOutlineAtV2(o, r, yFrac);
    const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
    return {
      y:         -o.height/2 + o.height*yFrac,
      halfWidth: hw*1.00,                       // 最大幅点(テンプレート|x|=1.00)
      sideZ:     hd*0.05,                       // その最大幅点のZ
      frontZ:    hd*1.00 + o.depth*r.nosePush,  // 鼻〜口点(最前面)
      backZ:     hd*(-1.15),                    // 後頭部点(最後面)
      backHalfWidth: hw*0.22,                   // 後頭部点のX
    };
  }
  /* 4職(T-2R-3)の headOutlineAt。項目の意味は既定と同じ。frontZ / backZ は顔の中心線上、
     backHalfWidth は既定と同じ「後頭部の点の X = 半幅 × 0.22」とその点の後ろの深さ(後ろ髪の房の位置)。
     frontZAt(x): その高さで、横位置 x の顔の前面の Z(実際に描かれる断面の多角形の上で補間)。目の板の奥行きに使う */
  function headOutlineAtV2(o, r, yFrac){
    const W = o.width, hw = W*r.widthMul, hb = W*r.backMul;
    const e = r.nb/2;
    const bx = 0.22, bs = Math.pow(bx, e), bc = Math.sqrt(Math.max(0, 1 - bs*bs));
    const pts = headSectionPointsV2(o, r);
    const n = pts.length;
    // 顔側(k = 0 → n/4 と k = 0 → 3n/4)の点を |x| の小さい順に並べた片側の列(左右対称)
    const half = []; HEAD_V2_RING_DEGS.forEach((d, k)=>{ if(d <= 90) half.push([Math.abs(pts[k][0]), pts[k][1]]); });
    half.sort((p, q)=> p[0] - q[0]);
    const frontZAt = (x)=>{
      const ax = Math.abs(x);
      for(let i=0;i<half.length-1;i++){
        const [x0,z0] = half[i], [x1,z1] = half[i+1];
        if(ax <= x1) return z0 + (z1 - z0)*((ax - x0)/Math.max(1e-9, x1 - x0));
      }
      return half[half.length-1][1];
    };
    return {
      y:         -o.height/2 + o.height*yFrac,
      halfWidth: hw,
      sideZ:     0,
      frontZ:    pts[0][1],   // 顔の中心線の点(center を含む)
      backZ:     -hb*Math.pow(bc, 2/r.nb),
      backHalfWidth: hw*bx,
      frontZAt,
    };
  }
  /* 4職(DEC-039)の headOutlineAt。frontZ / frontZAt は、上下の段の断面(実際に描かれる多角形)を高さで補間した値
     (メッシュと一致させる。段の間で骨格の場を直接計算するとメッシュとずれるため) */
  function headOutlineAtV3(o, r, yFrac){
    const W = o.width, hw = W*r.widthMul, hb = W*r.backMul;
    const ys = Object.values(o.sections).map(q => q.yFrac);   // V3 / V4 の段の高さ
    let i = 0; while(i < ys.length-2 && yFrac > ys[i+1]) i++;
    const y0 = ys[i], y1 = ys[i+1], t = Math.max(0, Math.min(1, (yFrac - y0)/Math.max(1e-9, y1 - y0)));
    const ringAt = y => { const q = headRatioAt(y, o.sections), dd = HEAD_V3_DEGS_HALF.filter(d => d <= 90); return q.v4 ? headSectionPointsV4(o, q, dd) : headSectionPointsV3(o, q, dd); };
    const p0 = ringAt(y0), p1 = ringAt(y1);
    const half = p0.map((a, k)=> [Math.abs(a[0] + (p1[k][0] - a[0])*t), a[1] + (p1[k][1] - a[1])*t]);
    const frontZAt = (x)=>{
      const ax = Math.abs(x);
      for(let k=0;k<half.length-1;k++){
        const [x0,z0] = half[k], [x1,z1] = half[k+1];
        if(ax <= x1) return z0 + (z1 - z0)*((ax - x0)/Math.max(1e-9, x1 - x0));
      }
      return half[half.length-1][1];
    };
    const e = r.nb/2, bx = 0.22, bs = Math.pow(bx, e), bc = Math.sqrt(Math.max(0, 1 - bs*bs));
    // 半幅は実際の断面の最大の |x|(こめかみの絞りなど頭蓋の場を含む。Review S-3)
    const ringW = y => { const q = headRatioAt(y, o.sections); const pts = q.v4 ? headSectionPointsV4(o, q, [67.5, 90, 112.5]) : headSectionPointsV3(o, q, [67.5, 90, 112.5]); return Math.max(...pts.map(p => Math.abs(p[0]))); };
    const halfW = ringW(y0) + (ringW(y1) - ringW(y0))*t;
    return {
      y:         -o.height/2 + o.height*yFrac,
      halfWidth: halfW,
      sideZ:     0,
      frontZ:    half[0][1],
      backZ:     -hb*Math.pow(bc, 2/r.nb),
      backHalfWidth: hw*bx,
      frontZAt,
    };
  }
  function makeCharacterHead(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.78 }, opts || {});
    const hh = o.height/2;
    const sections = Object.values(o.sections || HEAD_SECTION_RATIOS).map(r => ({
      y: -hh + o.height*r.yFrac,
      points: headSectionPoints(o, r),
    }));
    /* DEC-039 の頭(34 点): 上下のふたを 1 点からの扇形(makeLoft の既定)で閉じると、細長い三角形が並んで頂点の法線が
       乱れ、輪郭線の殻が頭頂の面から覗く(細い黒い線)。上下に小さく縮めた輪を足し、小さな丸いふたで閉じる */
    if(sections.length && Object.values(o.sections || {})[0] && Object.values(o.sections)[0].v3){
      const top = sections[sections.length-1], bot = sections[0];
      sections.push({ y: top.y + o.height*0.006, points: top.points.map(([x,z]) => [x*0.3, z*0.3]) });
      sections.unshift({ y: bot.y - o.height*0.004, points: bot.points.map(([x,z]) => [x*0.4, z*0.4]) });
    }
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* =========================================================
     Head / Posture Alignment再設計フェーズ

     Phase 0調査の結論: Head/Eye/Hair/Headwearのいずれにも明示的な
     「前方へのposition.zオフセット」は存在しなかった(Torso/Neck/Headは
     いずれもZ=0基準)。しかし、Head自身の前面Z(頬のnosePush込みで
     headR*0.93付近、Eyeの前面はheadR*0.94付近)が、Torso胸部の前面Z
     (bodyR*0.90、bodyR<headR)より明確に深く、細いNeck(円柱、B.neck
     基準)の上に「Torsoより出っ張ったHead」が乗る形になっていた。
     見下ろしカメラでこれが「猫背」「顔だけ前に突き出ている」という
     視覚的印象を生んでいた(ユーザー指摘)。

     Head/Eye/Hair Geometry自体は一切変更せず、Head/Eye/Hair/Headwear
     すべての既存Z座標に、この一つの共通オフセット(小さな負の値=後方)を
     加算するだけの、純粋なTransform(Position)修正で対応する。Torso/Neck
     側は変更しない(Body Geometryは維持する方針のため)。90%/50%/25%の
     候補をPlaywrightで比較検証した結果、-0.035(前後Z差のおよそ55%相当)
     で「猫背には見えないが、低頭身らしいごく僅かな前傾は残る」自然な
     バランスになったためこの値にした。全クラス共通(素の剣士〜鷹の目まで
     8クラス全て)のHead/Eye/Hair/Headwearの実際のZ座標定義箇所に、この
     定数を加算する形で反映してある(05-rendering-rig.js側はこの定数の
     定義のみ、実際の適用は06-player-enemy.js側の各position.set()参照)。 */
  const HEAD_BACK_Z = -0.05;

  /* =========================================================
     Player Character Head Silhouette Global Redesign Phase

     ユーザー指摘: 実際のゲーム画面で「額が前方へ突き出て見える」
     「後頭部が後方へ突き出て見える」「頭部が前後に長く見える」―― Head
     Geometry単体・Mesh貫通チェックでは問題が見えなかった箇所でも、
     Default Game Cameraの実機スクリーンショットでは明確な違和感が
     残っていた。

     3種類のCandidateをBare Head(Weapon/Hair/Helmet非表示)・Neutral
     Pose・Default/Front/3-4/Side/Back全視点で比較した:
       Candidate A: Uniform Scale(94%)のみ ―― 全体が一様に縮むだけで、
         「前後に長い」というシルエットの比率自体は変わらなかった。
       Candidate B: Depth Compression(88%)のみ ―― Side Viewで額・
         後頭部の突出感が明確に減り、丸みのある輪郭になった。
       Candidate C: Uniform Scale(95%)+追加Depth Compression(90%、
         合成で実質85.5%)―― Bと同様の丸みに加え、胴体に対する頭部の
         存在感も適度に抑えられ、最も「丸く低頭身な頭部」に近づいた。
     Default Game Camera・Side Viewともに、CandidateCが最も違和感が
     少なかったため採用した。Uniform成分(95%)は当時のBUILD.male/female側の
     headR/hairR自体を縮小することでHead/Hair/Eye/Headwear全てに自動的に
     反映済み(このファイル内、BUILD定義側のコメント参照)。この
     HEAD_DEPTH_MUL(Depth圧縮)は、Head本体の奥行き(makeCharacterHead()の
     depth引数)と、Eye/Bangs/Brow Guard/Hair Cap/Back Hairの前後(Z)方向の
     位置基準(いずれもheadR比の定数)にのみ適用し、Width/Height/横方向
     (X)には適用しない ―― 「前後にだけ長い」という指摘に対応するため、
     前後方向だけを狙って圧縮する設計。

     【再検証で判明した追加のRoot Cause】: 上記Candidate C(0.90)を適用・
     コミットした後、実際にDefault Game CameraでFull Character(Hair+
     Headwear込み)を確認したところ、額の突出はほぼ改善していなかった。
     Bare Head単体の検証だけで「改善した」と判断したのが誤りだった ――
     数値で前後Zを再計算した結果、HEAD_SECTION_RATIOSのupperHead
     (額〜生え際、Eyeのすぐ上)のdepthMulが1.00(全断面中最大、cheekの
     0.86さえ上回る)のままだったため、Depth圧縮(0.90)をかけてもなお
     「額が最も前へ・後頭部が最も後ろへ突き出る」というsection単位の
     構造的な「こぶ」が残り、Eyeの前面Zより額の前面Zの方が前に出てすら
     いた(Helmet Face Openingの実効前端より0.1超前に出ていたことも判明)。
     upperHead.depthMulを0.78へ引き下げて解消した(詳細はHEAD_SECTION_
     RATIOS側のコメント参照)。それに加え、Depth圧縮自体も0.90→0.85へ
     強め、額・後頭部双方に追加のマージンを持たせた。

     Headwear(Warrior Helm等)自体のGeometryはこの定数の対象外(Head/
     Hairが縮んだことでHeadwearとの間にわずかな余裕が生まれる方向にしか
     ならないため)。ただしBattle Knight Helmet(headScaleGroup経由の
     別実装)は、この再検証で「頭部の下半分がHelmetの被覆範囲から外れて
     露出する」実装上の位置バグが別途見つかったため、個別に修正した
     (06-player-enemy.js、battleKnight昇格処理側のコメント参照)。 */
  const HEAD_DEPTH_MUL = 0.85;

  /* =========================================================
     素の剣士(Warrior Base)のBase Helm: 球状シルエット改善

     旧HelmはTHREE.SphereGeometry(headR*1.16, ..., thetaLength=0.62π)
     ―― 中心(hY+0.03)から全方位(前後左右)へ均等に張り出す部分球だった。
     Head Loft化(makeCharacterHead())で作った頬(Cheek)・顎(Jaw)の
     非対称な顔シルエットも、Eye(sclera/pupil/highlight、+Z側=顔側に
     張り出す独立メッシュ)も、この球の内側にすっぽり埋もれてしまい、
     「黒い球を被ったキャラクター」に見える最大の原因になっていた
     (metalMatがmetalness:0.7で環境マップ無しのため、その球面自体も
     暗く見えやすい)。

     Head/Hair/Eyeは今回変更しない。Helmet側だけで対応するため、
     「Headを全方位から包む球」ではなく「上部・後頭部・左右側面だけを
     覆う馬蹄形(C字)の帯」にする ―― 顔側(+Z、Eyeと同じ向き)の1辺だけ
     意図的に繋がない開いた断面をmakeLoft()と同じ考え方(高さごとに
     断面リングを積む)で組む。makeLoft()自体は「閉じた輪」しか扱えない
     ため専用に組んだ小さな関数だが、頂点順序・側面/天板の巻き方向は
     既存のmakeLoft()ヘルパー群(Torso等)と同じCCW規則に揃えてあるので、
     ここも外向き法線になる。

     開口部の左右の縁(WARRIOR_HELM_ARC_TEMPLATEの最初と最後の点)の間の
     辺だけ側面を張らない ―― これがFace Opening。上端(crown)はn角形の
     ファン分割で塞ぐ(頭頂は完全に覆う設計)。下端は開放(既存の
     兜/帽子/フードと同じ、Headがそこから覗く前提)。
  ========================================================= */
  /* Phase 13-F: 顔側の縁のxを0.55→0.64へ。開口の縁の点と側面の最大幅点
     (-1.00,-0.05)を結ぶ直線が、Headの頬(最大幅点はfz=+0.05とやや前方)の
     外側を通れず、側面から見て頬が兜からはみ出していた(ユーザー指摘。
     Mesh Ownership DebugでHead本体であることを確認済み)。 */
  const WARRIOR_HELM_ARC_TEMPLATE = [
    [-0.64,  0.45],   // 顔側左(開口の縁)
    [-1.00, -0.05],   // 左側面(最大幅)
    [-0.60, -0.85],   // 後頭部左
    [ 0.00, -1.00],   // 後頭部中央(最も後ろ)
    [ 0.60, -0.85],   // 後頭部右
    [ 1.00, -0.05],   // 右側面(最大幅)
    [ 0.64,  0.45],   // 顔側右(開口の縁。ここと配列先頭の間は繋がない)
  ];
  // Headwear Silhouette Integration Phase(Priority B): 従来は中腹
  // (yFrac0.50, widthMul1.15/depthMul1.08)から頭頂(yFrac1.00,
  // widthMul0.70/depthMul0.65)へ一気に絞っていたため、その間の高さに
  // ある実際のHead本体(upperHead/crown断面、widthMul0.92〜0.60・
  // depthMul1.00〜0.75)やHair Cap(lowerCap/upperCap断面、生え際+headR*
  // 0.19〜+headR*0.79あたり)の背面の張り出しをHelmet側が追い越して
  // 覆いきれず、Head/Hair Capが兜の背面・頭頂から突き抜けて見える原因に
  // なっていた(Headwear + Head Silhouette Audit、Head/Hair/Headwear
  // Integration Auditで実機Playwright比較・Mesh単位のVisibility比較の
  // 両方で確認済み)。Face Opening自体(WARRIOR_HELM_ARC_TEMPLATE、
  // 下端・中腹のwidthMul/depthMul)には触れず、中腹から頭頂の間に
  // 中間リングを1段追加してHead/Hair Capの背面プロファイルに沿う
  // 緩やかな絞りにし、頭頂リング自体もわずかに緩めた(0.70/0.65→
  // 0.78/0.74)。中腹までの前面シルエット・Face Openingの見え方は不変
  // Phase 13-E: Face Openingを開けておく高さの上限(WARRIOR_HELM_RINGSの
  // yFrac基準)。この値以上のリング間は前面も閉じる
  const WARRIOR_HELM_OPENING_TOP_YFRAC = 0.50;
  /* faceZ: そのリングでの「顔側2点(テンプレート先頭/末尾)」のz。
     Phase 13-E: 開口より上を塞ぐにあたり、テンプレート既定の0.45のまま
     前面を張るとその壁がHead/Hair Shellの前面(この高さで約0.68〜0.74×
     headR相当)より内側を通り、髪が壁を突き抜けて黒い板として見えた。
     中腹以上のfaceZを頭の前面より前へ出すことで、前面の壁がHeadの外側を
     通るようにする ―― 開口の上端(中腹リング)が前へせり出すことで、
     兜の眉庇(まびさし)としても読める。 */
  const WARRIOR_HELM_RINGS = [
    { yFrac:0.00, widthMul:1.22, depthMul:1.14, faceZ:0.45 },  // 下端(耳・顎関節あたりの高さ)。Phase 13-F: 頬が側面からはみ出さない幅へ
    { yFrac:0.50, widthMul:1.26, depthMul:1.18, faceZ:0.75 },  // 中腹の膨らみ(最大幅)=開口の上端・眉庇
    { yFrac:0.78, widthMul:1.02, depthMul:0.98, faceZ:0.95 },  // Hair Cap後方の膨らみに沿う中間リング
    { yFrac:1.00, widthMul:0.78, depthMul:0.74, faceZ:0.95 },  // 頭頂
  ];

  /* makeWarriorBaseHelm({width, depth, height}): widthとdepthは半幅・
     半奥行きの基準値(呼び出し側はheadRを渡す)、heightはローカルy=0
     (下端)〜y=height(頭頂)の高さ。呼び出し側はposition.yを下端の
     世界座標に合わせて配置する(既存のCylinder系兜・フードと同じ、
     下端基準の置き方)。 */
  function makeWarriorBaseHelm(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.60 }, opts || {});
    const n = WARRIOR_HELM_ARC_TEMPLATE.length;
    const verts = [];
    const lastIdx = WARRIOR_HELM_ARC_TEMPLATE.length-1;
    WARRIOR_HELM_RINGS.forEach(r=>{
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      WARRIOR_HELM_ARC_TEMPLATE.forEach(([fx,fz], i)=>{
        // 顔側2点(開口の縁)だけリングごとのfaceZで上書きする
        const z = (r.faceZ != null && (i===0 || i===lastIdx)) ? r.faceZ : fz;
        verts.push(fx*hw, o.height*r.yFrac, z*hd);
      });
    });
    const idx = [];
    // 側面: 隣接する段同士を弧の各辺(0-1,1-2,...,n-2〜n-1)だけ繋ぐ。
    // 最後の点(n-1)から最初の点(0)への辺は繋がない(Face Opening)。
    // 段は下から上へ昇順に並んでいるので、makeLoft()の「昇順」の
    // 巻き方向(a,bTop,b, a,aTop,bTop)とそろえてある。
    /* Phase 13-E: ただし開口は下2段(下端〜中腹、yFrac0.00〜0.50)の
       間だけに限定し、それより上は前面も塞ぐ。Mesh Ownership Debugで、
       旧実装(全高で開口)ではFace Openingから見えるものの大半が
       「生え際より上のHair Shell(ほぼ黒)」になり、兜の中が空洞に
       見えていたことを確認した(ユーザー指摘の「兜から髪がはみ出る/
       中が真っ黒」)。開口を目の高さ(頭中心+0.05×headR)を含む下段に
       限ると、開口からは顔と目が見え、額から上の髪は兜の内側に隠れる。 */
    for(let ri=0; ri<WARRIOR_HELM_RINGS.length-1; ri++){
      const base = ri*n, next = (ri+1)*n;
      const closed = (WARRIOR_HELM_RINGS[ri].yFrac >= WARRIOR_HELM_OPENING_TOP_YFRAC);
      const edges = closed ? n : n-1;
      for(let i=0;i<edges;i++){
        const j=(i+1)%n;
        const a=base+i, b=base+j, aTop=next+i, bTop=next+j;
        idx.push(a,bTop,b, a,aTop,bTop);
      }
    }
    // 頭頂の天板(最上段をn角形としてファン分割、makeLoft()のcapと同じ
    // 手法)。開口部の「弦」(最後の点から最初の点)もこの天板だけは
    // 塞ぐ ―― 頭頂は完全に覆う設計のため
    const topBase = (WARRIOR_HELM_RINGS.length-1)*n;
    for(let i=1;i<n-1;i++) idx.push(topBase, topBase+i+1, topBase+i);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* =========================================================
     Hawk Eye Hood再設計フェーズ: 「黒い球」を低ポリの開いたフードへ

     旧HoodはTHREE.SphereGeometry(headR*1.35, 10,8, 0,2π, 0,0.68π) ――
     方位角(theta)が全周(2π)、極角(phi)が頭頂から0.68π(赤道より深い
     位置)までの回転対称なドームだった。前後左右どの向きから見ても
     同じ輪郭(=正面から見ても真っ黒な円)にしかならず、Face再設計/Eye
     再設計の成果が一切見えない、8クラス中唯一「黒い球」に見える
     Headwearになっていた。

     makeWarriorBaseHelm()と全く同じ技法(開いた弧のテンプレートを
     複数の高さの断面(リング)に積み、最後の点→最初の点の辺だけ繋がない
     ことでFace Openingを作る、頭頂だけファン分割で閉じる)をそのまま
     再利用する ―― 新しいGeometry Systemは追加していない。Warrior Helmは
     3リング・耳の高さで止まる短い帯だったのに対し、Hoodは「頭を包む布」
     を表現するため5リング(襟元→顎下→頬・こめかみ→頭頂へ絞り→頭頂)に
     増やし、開口の縁(前方のアーク点)もWarrior Helmよりわずかに前方
     (fz=0.55、Helmは0.45)にしてこめかみ〜頬まで囲む広めの開口にした。
     左右対称・前後非対称(後方ほど張り出す)という設計方針もWarrior Helm
     と共通。Eyeの実際のX位置(headR*0.44程度)・Z位置(headR*0.82系統)は
     この開口の範囲に収まるよう、Cheek/Templeリング(最大幅の断面)の
     開口前端ZがEye前面のZより手前(=Eyeより奥)になるよう設計してある
     (詳細な数値確認はtests/unit/lowpoly-primitives.test.js参照)。 */
  const HAWKEYE_HOOD_ARC_TEMPLATE = [
    [-0.62,  0.55],   // 顔側左(開口の縁、こめかみ〜頬)
    [-1.00, -0.05],   // 左側面(最大幅)
    [-0.62, -0.85],   // 後頭部左
    [ 0.00, -1.00],   // 後頭部中央(最も後ろ)
    [ 0.62, -0.85],   // 後頭部右
    [ 1.00, -0.05],   // 右側面(最大幅)
    [ 0.62,  0.55],   // 顔側右(開口の縁。ここと配列先頭の間は繋がない)
  ];
  // Phase 13-E: Warrior Helmと同じ考え方で、Face Openingを開けておく
  // 高さの上限。これ以上のリング間は前面も閉じる(頬・こめかみより上の
  // 額〜頭頂がフードの開口から素肌のまま見えていた問題への対応)
  const HAWKEYE_HOOD_OPENING_TOP_YFRAC = 0.52;
  const HAWKEYE_HOOD_RINGS = [
    { yFrac:0.00, widthMul:0.58, depthMul:0.58 },  // Neck Opening(襟元、最も絞る)
    { yFrac:0.25, widthMul:0.92, depthMul:0.90 },  // Lower Hood(顎下〜頬の下)
    { yFrac:0.52, widthMul:1.08, depthMul:1.04 },  // Cheek/Temple(最大幅)
    { yFrac:0.78, widthMul:0.82, depthMul:0.78 },  // Upper Hood(頭頂へ向け絞る)
    { yFrac:1.00, widthMul:0.50, depthMul:0.50 },  // Crown(頭頂、ファン分割で閉じる)
  ];

  /* makeHawkEyeHood({width, depth, height}): makeWarriorBaseHelm()と同じ
     引数規約(半幅・半奥行き基準値、高さはローカルy=0(下端=襟元)〜
     y=height(頭頂))。呼び出し側は下端の世界座標にposition.yを合わせる。 */
  /* CHARACTER-REBUILD-001 W5(DEC-050): smooth = 弧の点の間・段の間を、点を通る曲線(Catmull-Rom)で補う。
     7 点 × 5 段のままだと、丸いはずのフードの輪郭が八角形に見え、面の陰影も角張る。元の点はそのまま通る */
  function hoodSubdivide(list, div, keys){
    // 開いた列(端は端の点を繰り返す)。各区間を div 等分
    const out = [];
    for(let i = 0; i < list.length - 1; i++){
      const a = list[Math.max(0, i - 1)], b = list[i], c = list[i + 1], d = list[Math.min(list.length - 1, i + 2)];
      for(let k = 0; k < div; k++){
        const t = k / div;
        out.push(keys.map(key => catmullRom1(a[key], b[key], c[key], d[key], t)));
      }
    }
    out.push(keys.map(key => list[list.length - 1][key]));
    return out;
  }
  function makeHawkEyeHood(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.68, smooth:false }, opts || {});
    const arc = o.smooth ? hoodSubdivide(HAWKEYE_HOOD_ARC_TEMPLATE, 3, [0, 1]) : HAWKEYE_HOOD_ARC_TEMPLATE;
    const rings = o.smooth
      ? hoodSubdivide(HAWKEYE_HOOD_RINGS, 2, ['yFrac', 'widthMul', 'depthMul']).map(([yFrac, widthMul, depthMul]) => ({ yFrac, widthMul, depthMul }))
      : HAWKEYE_HOOD_RINGS;
    const n = arc.length;
    const verts = [];
    rings.forEach(r=>{
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      arc.forEach(([fx,fz])=>{
        verts.push(fx*hw, o.height*r.yFrac, fz*hd);
      });
    });
    const idx = [];
    for(let ri=0; ri<rings.length-1; ri++){
      const base = ri*n, next = (ri+1)*n;
      const closed = (rings[ri].yFrac >= HAWKEYE_HOOD_OPENING_TOP_YFRAC - 1e-6);
      const edges = closed ? n : n-1;
      for(let i=0;i<edges;i++){
        const j=(i+1)%n;
        const a=base+i, b=base+j, aTop=next+i, bTop=next+j;
        idx.push(a,bTop,b, a,aTop,bTop);
      }
    }
    const topBase = (rings.length-1)*n;
    for(let i=1;i<n-1;i++) idx.push(topBase, topBase+i+1, topBase+i);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* =========================================================
     Mage Hat再設計フェーズ: Brim(つば)の前後非対称Low Poly化

     旧BrimはTHREE.CylinderGeometry(headR*1.95, headR*1.95, 0.04, 8) ――
     全方位に均等に張り出す円盤だった。見下ろしゲームカメラでは、この
     円盤が頭部中心の真上(hY+headR*0.55)から前方(+Z、顔側)へも一様に
     headR*1.95まで張り出すため、Eye(headR*0.90付近)やFace再設計Phase A
     で作った鼻〜口の隆起(cheek/jaw付近)を含む顔全体が、カメラの視線上で
     ほぼ完全に隠れてしまっていた(魔法使い/魔導士で確認済みの問題)。

     単純にBrim全体を縮小すると「魔法使いらしい大きな帽子」という設計
     意図が失われるため、後方・側方の半径は据え置き、前方(θ=0、+Z方向)
     だけ半径を落とした12点の非対称リングにする ―― WARRIOR_HELM_ARC_
     TEMPLATE/HEAD_HEX_TEMPLATEと同じ「前→左→後→右→前」の巻き順
     (makeLoftのCCW規則、外向き法線)に揃えてある。前方→側方の遷移は
     3段階(0.58→0.72→0.92→1.00)で急激な段差(=不自然な穴)にならない
     よう緩やかにしてあり、左右は完全対称(θとπ2-θで同じ倍率)。

     Brim本体はmakeLoft()を2断面(厚みの上下)だけで薄く使う ――
     新しいGeometry Systemは追加していない。 */
  const MAGE_BRIM_RADIUS_MUL = [
    0.58, 0.72, 0.92, 1.00, 1.00, 1.00,   // 0°(正面)→90°(左)→180°(後方)
    1.00, 1.00, 1.00, 1.00, 0.92, 0.72,   // 180°(後方)→270°(右)→360°(正面)
  ];
  function makeMageHatBrimOutline(){
    const n = MAGE_BRIM_RADIUS_MUL.length;
    return MAGE_BRIM_RADIUS_MUL.map((mul, i) => {
      const a = (i/n)*Math.PI*2;
      return [-Math.sin(a)*mul, Math.cos(a)*mul];   // x=-sin,z=cos: 0°が正面(+Z)、増加で左(-X)へ回る
    });
  }
  function makeMageHatBrim(radius, thickness){
    const outline = makeMageHatBrimOutline();
    const half = thickness/2;
    const toPts = () => outline.map(([fx,fz]) => [fx*radius, fz*radius]);
    return makeLoft({
      sections: [ { y:half, points:toPts() }, { y:-half, points:toPts() } ],
      closedTop:true, closedBottom:true,
    });
  }

  /* =========================================================
     Headwear ↔ Hair Ownership: 共通Coverage API

     Head/Hair Assembly構造修正(Hair Shell = Head断面×HAIR_SHELL_MUL)は
     「HairがHeadより外側」だけを保証し、Headwear(Warrior Helm/Rogue
     Hood/Archer Cap/Mage Hat)との関係を一切見ていなかった。各Headwearは
     独立した半径・Ring定義で作られているため、同じY・Angleで
     Hair Surface RadiusがHeadwear Surface Radiusを超える領域が実在する
     (Mesh Ownership Debugで確認済み: Warriorは頭頂〜側頭部で部分的に、
     Rogue/Archerは先細るHood/Capの先端でHair Shellの頭頂に完全に埋没、
     Mageは現状Hair<Hatが成立していて問題は未確認)。

     ここではHeadwearごとに「そのY・Angle方向に実際に存在するSurface
     Radius」を返す関数を、各Headwearの生成に使っている既存定数
     (WARRIOR_HELM_RINGS/ARC_TEMPLATE、HAWKEYE_HOOD_*、MAGE_BRIM_
     RADIUS_MUL、Rogue Hood/Archer Cap・Peak/Mage Coneの既存radius/height)
     から直接導出する。新しいクラス別の手打ち補正値(WARRIOR_HAIR_FIX_Y
     のような今回専用の定数)は追加しない ―― Geometry生成に使っている
     値と、Coverage判定に使う値を完全に同じ定数にすることで、片方を
     変えればもう片方も自動的に追従する。

     yOffsetはheadOutlineAt()と同じ単位(Head中心=hYからの世界オフセット、
     headR比ではなく実際のワールド距離)。angleはHead中心を基準にした
     Local Space連続角度(atan2(x,z)、+Z=正面が0)。 */

  // 角度を(-PI, PI]へ正規化。±PIの境界をまたぐ判定を単純な
  // angle>start && angle<end で行うと誤判定するため、以降の判定は必ず
  // このnormalizeAngle/angleDelta経由で行う
  function normalizeAngle(a){
    a = a % (Math.PI*2);
    if(a > Math.PI) a -= Math.PI*2;
    if(a < -Math.PI) a += Math.PI*2;
    return a;
  }
  // aからbへの符号付き最短角度差、(-PI,PI]
  function angleDelta(a, b){
    return normalizeAngle(b - a);
  }
  /* arcSurfaceAt(template, hw, hd, angle, closed): WARRIOR_HELM_ARC_
     TEMPLATE/HAWKEYE_HOOD_ARC_TEMPLATEのような「開いた弧」のテンプレート
     (最後→最初の点の間だけ面を張らない、makeWarriorBaseHelm()と同じ
     規約)を使って、指定角度(atan2(x,z)基準)にHeadwear Surfaceが存在
     するか・存在するなら原点からの実際の半径はいくつかを返す。
     テンプレートの各点を(hw,hd)で実寸化し、隣接点間(0..n-2、Geometryで
     実際に面を張っている辺と同じ範囲。closed=trueならn-1→0の辺も含める
     ―― Mage Brimのような開口のない全周Headwear用)をangleDeltaで円環
     安全に判定する(単純なangle>start && angle<endではなく、境界(±PI)を
     またぐ場合も正しく扱う)。 */
  function arcSurfaceAt(template, hw, hd, angle, closed){
    const n = template.length;
    const pts = template.map(([fx, fz]) => {
      const x = fx*hw, z = fz*hd;
      return { angle: Math.atan2(x, z), radius: Math.hypot(x, z) };
    });
    const edges = closed ? n : n-1;
    for(let i=0; i<edges; i++){
      const a = pts[i], b = pts[(i+1)%n];
      const span = angleDelta(a.angle, b.angle);
      if(Math.abs(span) < 1e-9) continue;
      const off = angleDelta(a.angle, angle);
      const t = off/span;
      if(t >= -1e-6 && t <= 1+1e-6){
        return { inArc:true, radius: a.radius + (b.radius - a.radius)*t };
      }
    }
    return { inArc:false, radius:null };
  }
  // ring配列(既存のWARRIOR_HELM_RINGS/HAWKEYE_HOOD_RINGSと同じ形
  // {yFrac,widthMul,depthMul})から、任意のyFracでの{widthMul,depthMul}を
  // 線形補間する(headRatioAt()のHeadwear版、同じ考え方)
  function ringRatioAt(rings, yFrac){
    if(yFrac <= rings[0].yFrac) return rings[0];
    for(let i=0;i<rings.length-1;i++){
      const a=rings[i], b=rings[i+1];
      if(yFrac <= b.yFrac){
        const t = (yFrac-a.yFrac)/(b.yFrac-a.yFrac);
        return { widthMul:a.widthMul+(b.widthMul-a.widthMul)*t, depthMul:a.depthMul+(b.depthMul-a.depthMul)*t };
      }
    }
    return rings[rings.length-1];
  }
  /* arcHeadwearCoverage(): Warrior Helm/Hawk Eye Hoodのような「Ring配列 +
     開いた弧のテンプレート」で出来ているHeadwear共通の判定ロジック。
     bottomYOffset/heightは、そのHeadwearを実際に配置しているposition.
     set()呼び出しと全く同じ式で呼び出し側から渡すため、Geometry生成側の
     値とずれない。 */
  /* closedAboveYFrac: この高さより上ではテンプレートの開口(最後の点→
     最初の点の辺)も閉じているHeadwear用。省略時(undefined)は従来通り
     全高さで開口ありとして判定するため、既存クラスの挙動は変わらない。 */
  function arcHeadwearCoverage(template, rings, bottomYOffset, height, hwBase, hdBase, yOffset, angle, closedAboveYFrac){
    const yFrac = (yOffset - bottomYOffset) / height;
    if(yFrac < -1e-6 || yFrac > 1+1e-6) return { state:'NONE', surfaceRadius:null };
    const r = ringRatioAt(rings, Math.max(0, Math.min(1, yFrac)));
    const hw = hwBase*r.widthMul, hd = hdBase*r.depthMul;
    const closed = (closedAboveYFrac != null && yFrac >= closedAboveYFrac);
    const arc = arcSurfaceAt(template, hw, hd, angle, closed);
    if(!arc.inArc) return { state:'FACE_OPENING', surfaceRadius:null };
    return { state:'HEADWEAR', surfaceRadius:arc.radius };
  }
  /* cylinderHeadwearCoverage(): Rogue Hood/Archer Cap・Peak/Mage Coneの
     ような、開口(Face Opening)を持たない単純な円筒/円錐型Headwear共通の
     判定ロジック。全周を覆う形状なので角度には依存せず、高さだけで
     radiusを線形補間する(bottomR→topRの単純な円錐台)。角度依存なしは
     判定の簡略化ではなく、実際のGeometry(Cylinder/Cone系の、全周閉じた
     回転体)がそもそも角度に依存しない形をしているため。 */
  function cylinderHeadwearCoverage(bottomYOffset, height, bottomR, topR, yOffset){
    const yFrac = (yOffset - bottomYOffset) / height;
    if(yFrac < -1e-6 || yFrac > 1+1e-6) return { state:'NONE', surfaceRadius:null };
    const t = Math.max(0, Math.min(1, yFrac));
    return { state:'HEADWEAR', surfaceRadius: bottomR + (topR-bottomR)*t };
  }

  /* ---- Warrior / Battle Knight: Helm(WARRIOR_HELM_RINGS/ARC_TEMPLATE、
     このファイル上部のmakeWarriorBaseHelm()と同じ定数を再利用) ---- */
  const WARRIOR_HELM_BOTTOM_OFFSET_MUL = -0.50;   // helmBottomY = hY + headR*この値
  const WARRIOR_HELM_HEIGHT_MUL = 1.60;
  function warriorHelmCoverageAt(headR, yOffset, angle){
    return arcHeadwearCoverage(
      WARRIOR_HELM_ARC_TEMPLATE, WARRIOR_HELM_RINGS,
      headR*WARRIOR_HELM_BOTTOM_OFFSET_MUL, headR*WARRIOR_HELM_HEIGHT_MUL,
      headR, headR, yOffset, angle,
      WARRIOR_HELM_OPENING_TOP_YFRAC);   // Phase 13-E: 中腹より上は前面も閉じている
  }

  /* ---- Rogue: Hood(Phase 5でNape Opening付きのRing Loftへ変更、詳細は
     ROGUE_HOOD_ARC_TEMPLATE/RINGS側のコメント参照)。回転(rotation.x=
     -0.4)で生じるY方向の実効的な圧縮をcos(tilt)で近似する ―― 厳密な
     傾き込みの解析解ではないが、この近似誤差はCoverageの安全マージン
     (HAIR_HEADWEAR_INSET)の範囲に収まる */
  const ROGUE_HOOD_HEIGHT_MUL = 1.5;         // hoodH = headR*1.5
  const ROGUE_HOOD_CENTER_OFFSET_MUL = 0.28; // hood.position.y = hY + hoodH*0.28
  const ROGUE_HOOD_TILT_X = -0.4;
  /* Phase 5: Nape Opening ―― Rogue/Berserker共通のHoodを、単純な全周
     Cylinder(角度に依存しない円筒)から、Warrior Helm/Hawk Eye Hoodと
     同じ「開いた弧のRing Loft」技法へ変更した。旧実装のCylinder系
     Geometryは首元まで完全に閉じた回転体だったため、Back Hairの根元(+0.24×headR
     付近)がHoodの内側に収まってしまい、findCoverageExitAlongStrand()が
     見つけるHood外の区間がうなじ直下のごく短い範囲(-0.32〜-0.271×headR)
     に限られていた ―― Ownershipとしては正しいが、Hoodのデザインが
     「Back Hairの逃げ場」を持っていなかったことが実質的な原因。

     開口は前面(Warrior Helmと同じ位置)ではなく、真後ろ(angle≈PI、
     うなじ側)の狭い範囲だけに置く。前面はRogueのMask(鼻から下を覆う
     布)と役割が重なるため閉じたまま維持する。開口の角度幅は
     Back Hair 3本(中央 angle=PI、左右 angle=PI∓atan(backHalfWidth/
     |backTipZ|)、既存定数から計算すると概ね±10.8°)を確実に含む
     ±0.22(テンプレート単位)にしてあり、全周(360°)に対してごく
     狭い(約7%)ノッチに留めている。Ring/Cover生成の技法自体は
     makeWarriorBaseHelm()/warriorHelmCoverageAt()と全く同じ
     (arcHeadwearCoverage/arcSurfaceAtの再利用)で、新しいCoverage判定
     ロジックは追加していない。

     【実装中に判明した別問題への対応】このRing Loft化の実機QA中に、
     Rogue(およびa3d8315時点のPhase 4実装)で「Hair ShellではなくSkin
     Head本体がHoodの外側に出る」severe回帰を発見した。原因は、Phase 4の
     Coverage/Ownershipが一貫して検証していたのは「Hair Shell(Head×
     HAIR_SHELL_MUL=1.09)がHeadwearより内側か」だけで、「Skin Head本体
     (headRそのものの断面、cheekでwidthMul最大1.06)がHeadwearより内側か」
     は一度も保証されていなかったこと。旧実装のCylinder系Geometry(hoodR=headR×
     1.16の単純な線形テーパー)は、cheekの高さ(HeadのyFrac0.52)でheadR×
     0.93程度まで先細っており、Head自身の1.06×headRを下回っていた
     (実機スクショで確認、素材色ではなくSkin Head本体の色e8b98aが
     支配的だった)。

     再発防止のため、ARC_TEMPLATEの左右側面点をHead側と同じ規約
     (headSectionPoints/headOutlineAtの「最大幅点は|x|=1.00」)に揃え、
     RINGSのwidthMulをheadRatioAt()経由でHead自身の実測プロファイル
     (chin/jaw/cheek/upperHead/crown)にマージン(概ね+15%、Hair Shellの
     HAIR_SHELL_MUL=1.09さえも上回る値)を掛けた値として手計算で導出した
     ―― Hair ShellがheadSectionPoints()を直接呼んで構造的に追従するのと
     完全に同じ仕組みをHoodにも適用するのが理想だが、Hoodは開口・傾き・
     独自の襟元/頭頂テーパーを持つため、今回はHeadの実測値(cheek
     widthMul=1.06@yFrac0.52 등)をこの一覧のコメントとして明示し、値が
     Head自身を下回らないことを手計算で保証した(将来Head側の値を変えた
     場合はこのコメントの値と合わせて再計算が必要)。 */
  /* Phase 6: Nape Openingの角度をわずかに拡張(±0.22→±0.30)。Back Hair
     3本(中央/左/右)の実際の角度を計算すると、中央(angle=π)は元の
     開口(±atan(0.22)≈±12.4°)内に収まっていたが、左右(angle=π∓
     atan(backHalfWidth/|backTipZ|)≈π∓14.6°)はわずかに開口の外側に
     あり、findCoverageExitAlongStrand()がHood内部と判定してほぼ全長を
     切り詰めていた ―― 3本用意しているのに実質1本しか露出していなかった
     原因。±0.30(atan(0.30)≈16.7°)へ広げ、左右3本すべてを開口内へ
     収めた。「うなじに大きな穴を開ける」ためではなく、既存の3本を
     意図通り通すための最小限の是正。 */
  const ROGUE_HOOD_ARC_TEMPLATE = [
    [-0.30, -1.00],   // 後方左(開口の縁、うなじ)
    [-1.00,  0.10],   // 左側面(Headと同じ規約: 最大幅点|x|=1.00)
    [-0.60,  0.85],   // 前方左(顔側)
    [ 0.00,  1.00],   // 正面中央(最前面)
    [ 0.60,  0.85],   // 前方右(顔側)
    [ 1.00,  0.10],   // 右側面
    [ 0.30, -1.00],   // 後方右(開口の縁。ここと配列先頭の間は繋がない=Nape Opening)
  ];
  // yFracはHood自身のローカル高さ(0=襟元, 1=頭頂)。widthMulは
  // headRatioAt()が返すHeadの実測widthMul(chin0.38/jaw0.72/cheek1.06/
  // upperHead0.92/crown0.60)に、対応する世界オフセットで+15%前後の
  // マージンを掛けた値(Hair Shell以上、Headより確実に大きい)
  const ROGUE_HOOD_RINGS = [
    { yFrac:0.000, widthMul:1.02, depthMul:1.02 },  // 下端(襟元付近、Head jaw〜cheek境界相当)
    { yFrac:0.225, widthMul:1.42, depthMul:1.42 },  // Headのcheek高さ(widthMul1.06)+15%→+34%(実機で頬側面に地肌露出を確認、再調整)
    { yFrac:0.630, widthMul:1.06, depthMul:1.06 },  // HeadのupperHead高さ(widthMul0.92)+15%
    { yFrac:1.000, widthMul:0.12, depthMul:0.12 },  // 頭頂(先端、フードが布のように絞られる意匠を維持)
  ];
  /* 実機検証メモ(Rogue Hood色をclassDef.trimの明金/カーキから専用の
     暗い紺鼠へ変更、06-player-enemy.js参照): 色を変えた直後、頭部側面が
     肌色っぽい明るい色のまま残る回帰を観測した。原因はこのRINGSのマージン
     不足ではなく、新設したHood専用Material(rogueHoodMat)に既存の
     clothAcc(このRINGSの検証時から使われていたMaterial)が持っていた
     side:THREE.DoubleSideを引き継いでいなかったこと ―― 片面(FrontSide)
     のままだと、このHoodのLoft Geometryの面の向きによっては外側から
     見て背面カリングされ、Hood本体は消えてaddOutline()のリム用アウト
     ライン殻(BackSide、明るいベージュ0xdcd0b0)だけが見えてしまう
     (Mesh Ownership Debugで、Hoodを一時的に赤へ塗って確認 ――
     DoubleSide未設定だと赤自体がほぼ見えず、DoubleSideを足すと即座に
     全面が赤になった)。このRINGS自体(マージン量)はこの時点では無関係
     と判断し、元の値のまま据え置いていた。

     追記(ユーザー指摘「盗賊の頭の地肌が見えてる」): DoubleSide修正後、
     こめかみ付近(cheekリング、yFrac0.225)にHead本体の地肌が別途露出
     しているのを実機で確認した ―― こちらは上記のDoubleSide問題とは
     独立した、真にマージン不足によるもの(Mesh Ownership Debugで
     Hoodを目立つ色に差し替え、頬側面の縫い目状の隙間から地肌色が
     覗いているのを確認)。cheekリングのマージンを+15%(1.22)から
     +34%(1.42)へ広げ、Hood本体の色を差し替えて実機再検証した上で
     隙間が閉じたことを確認した。 */
  /* makeRogueHood({width,depth,height}): makeWarriorBaseHelm()と同じ
     引数規約だが、ローカルy座標はHead/Hair Shellと同じ「中心基準」
     (-height/2〜+height/2)にしてある ―― 旧実装のCylinder系Geometryが中心原点
     だったため、呼び出し側のposition.set()/rotation.xの値を一切変えずに
     置き換えられるようにするため。頭頂側だけmakeLoft式のファン分割で
     閉じ、襟元側(下端)は開いたまま(旧実装も襟元は開放だった)。 */
  function makeRogueHood(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.60 }, opts || {});
    const hh = o.height/2;
    const n = ROGUE_HOOD_ARC_TEMPLATE.length;
    const verts = [];
    ROGUE_HOOD_RINGS.forEach(r=>{
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      ROGUE_HOOD_ARC_TEMPLATE.forEach(([fx,fz])=>{
        verts.push(fx*hw, -hh + o.height*r.yFrac, fz*hd);
      });
    });
    const idx = [];
    for(let ri=0; ri<ROGUE_HOOD_RINGS.length-1; ri++){
      const base = ri*n, next = (ri+1)*n;
      for(let i=0;i<n-1;i++){
        const a=base+i, b=base+i+1, aTop=next+i, bTop=next+i+1;
        idx.push(a,bTop,b, a,aTop,bTop);
      }
    }
    const topBase = (ROGUE_HOOD_RINGS.length-1)*n;
    for(let i=1;i<n-1;i++) idx.push(topBase, topBase+i+1, topBase+i);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  /* CHARACTER-VIS-001 T-4 盗賊 A(Human Decision: 修正イメージ): 盗賊の
     フードを、うなじに開口を持つ makeRogueHood() から、顔側に開口を持ち
     後ろが閉じた丸いパーカーのフードへ替えた。形は鷹の目の既存フード
     (makeHawkEyeHood / HAWKEYE_HOOD_*、目の可視性をテストで保証済み)を
     そのまま使い、新しい Geometry System は足していない。大きさ・位置も
     鷹の目と同じ headR 比(幅 1.35、高さ 1.90、下端 -0.62)で、頭頂が
     髪・肌より上へ来る。Coverage も同じテンプレート・リング・開口の
     上限で判定する(Geometry と Coverage が同じ値を共有する)。
     旧 ROGUE_HOOD_*・makeRogueHood() は削除していない ―― バーサーカーの
     髪の房の位置計算(applyJobPromotionVisual)が参照しているため
     (上位職の調整は T-4 Step 6) */
  const ROGUE_PARKA_HOOD_WIDTH_MUL = 1.35;
  const ROGUE_PARKA_HOOD_HEIGHT_MUL = 1.90;
  const ROGUE_PARKA_HOOD_BOTTOM_OFFSET_MUL = -0.62;   // hoodBottomY = hY + headR*この値
  function rogueHoodCoverageAt(headR, yOffset, angle){
    return arcHeadwearCoverage(
      HAWKEYE_HOOD_ARC_TEMPLATE, HAWKEYE_HOOD_RINGS,
      headR*ROGUE_PARKA_HOOD_BOTTOM_OFFSET_MUL, headR*ROGUE_PARKA_HOOD_HEIGHT_MUL,
      headR*ROGUE_PARKA_HOOD_WIDTH_MUL, headR*ROGUE_PARKA_HOOD_WIDTH_MUL, yOffset, angle,
      HAWKEYE_HOOD_OPENING_TOP_YFRAC);
  }

  /* ---- Rogue/Berserker: Mask(鼻から下を覆う布) ----
     Phase 12-B Priority 1: 旧実装はBoxGeometry(headR*1.05 × headR*0.62 ×
     headR*0.5の直方体)そのままで、直角6面のため「顔に貼り付けた黒い板」
     に見えていた(Phase 12-A Root Cause: A. Geometry Shape、Position/
     Rotationの問題ではない)。makeLoft()を使い、上部(頬幅、旧Boxの全幅
     相当)→中央(わずかに絞りつつ奥行きを保つ)→下部(顎へ向けてさらに
     絞る)の3段・各段6点(Phase 11-BのmakeBodyProfile()と同じ「角を
     斜めに落とす」考え方、ただしBody用ヘルパーとは独立させた専用の
     小さな断面)の低ポリMaskへ置き換える。

     ローカルy座標はRogue Hood/Head/Hair Shellと同じ中心基準
     (-height/2〜+height/2)にしてあり、widthはheadR*0.525(旧Boxの半幅)、
     depthはheadR*0.25(旧Boxの半奥行き)を基準値としてそのまま踏襲した
     ―― 呼び出し側のposition.set()は変更不要(Ownership: group直下の
     独立Mesh、Hoodとは非連結という構造も維持)。全体の大きさ・
     覆う範囲(顎の高さ、maskBottomY=hY-headR*0.73)は据え置いたまま、
     断面の形状だけを改善している。 */
  const ROGUE_MASK_SECTIONS = [
    { yFrac:0.00, widthMul:0.68, depthMul:0.62 },  // 下端(顎、絞る)
    { yFrac:0.50, widthMul:0.92, depthMul:1.00 },  // 中央(鼻先付近、最大奥行き)
    { yFrac:1.00, widthMul:1.00, depthMul:0.80 },  // 上端(頬、旧Boxの全幅相当)
  ];
  function makeRogueMask(opts){
    const o = Object.assign({ width:0.20, depth:0.10, height:0.24 }, opts || {});
    const hh = o.height/2;
    const sections = ROGUE_MASK_SECTIONS.map(r=>{
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      const cw = hw*0.6;   // 角を斜めに落とす量(makeBodyProfileと同じ穏やかな比率)
      return {
        y: -hh + o.height*r.yFrac,
        points: [
          [-cw,-hd], [cw,-hd],
          [hw, 0],
          [cw, hd], [-cw, hd],
          [-hw, 0],
        ],
      };
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* ---- Archer: Cap(角ばった低ポリの縁なし帽、Phase 12-BでFace Opening
     付きに変更)+ Peak(Cone、独立した前方の三角装飾、開口なし)。

     Phase 5: Capの高さ・位置を見直した。旧ARCHER_CAP_HEIGHT_MUL(0.6)・
     旧ARCHER_CAP_CENTER_OFFSET_ABS(0.05、headR比ではない絶対値)では、
     Cap天面が実測で+0.161×headR相当にしかならず、Hair Shellの生え際
     (+0.44×headR)にすら届いていなかった ―― Ownership自体は正しく
     動いていたが、Capが「頭を覆う帽子」ではなく「髪の上に乗る小物」に
     しか見えない高さ不足だった。CENTER_OFFSETをheadR相対のMULへ改め、
     Capの天面が生え際を超えて頭頂寄り(+1.00×headR)まで届くように
     引き上げた。ただしWarrior Helm(height×1.60、天面+1.10)ほど深く
     はせず、「低めの縁なし帽」という既存デザイン意図は高さ・下端位置の
     両方で保っている(下端-0.30×headRはWarrior Helmの-0.50×headRより
     浅い)。PeakもCapの拡大に合わせて位置・前方張り出し量を見直した。

     【実装中に判明した別問題への対応】Rogue Hoodの実機QAで、Phase 4の
     Coverage/Ownershipが「Hair ShellがHeadwearより内側か」だけを検証し、
     「Skin Head本体がHeadwearより内側か」を一度も保証していなかった
     ことが判明した(詳細はROGUE_HOOD_RINGS側のコメント参照)。旧
     ARCHER_CAP_R_MUL(1.12)でも、CapのcheekY相当の高さでの半径が
     ≈1.04×headRとなり、Head自身のcheek widthMul(1.06)をわずかに
     下回っていた。1.25へ引き上げ、同じ高さで≈1.16×headRとなるよう
     マージンを確保した。 */
  /* Phase 13-E: Capを「頭を丸ごと飲み込むバケツ」から「頭に載る帽子」へ。
     Root Cause(Mesh Ownership Debugで確定): 旧CapはHEIGHT_MUL=1.45・
     CENTER_OFFSET_MUL=0.425、つまり下端が頭中心の-0.30×headR(目より
     下)から頭頂+1.15×headRまでを覆う筒だった。そのためFace Opening
     から見えるのは「目」ではなく生え際より下の額(Skin Head)が大半に
     なり、目はCap下縁ぎりぎりに押し出されていた ―― ユーザー指摘の
     「バケツ頭」「額のところだけ地肌が見えている」の直接の原因。
     設計指示画像の狩人帽と同じく、下端を生え際付近(+0.32×headR、
     Hair Shellの生え際 yFrac0.72 = +0.44×headR のすぐ下)に置き、顔は
     帽子の下に丸ごと露出させる。 */
  const ARCHER_CAP_R_MUL = 1.15;
  const ARCHER_CAP_TOP_R_MUL = 1.15*0.72;
  const ARCHER_CAP_HEIGHT_MUL = 0.80;              // Phase 13-E: 1.45→0.80(生え際〜頭頂を覆うだけの高さ)
  const ARCHER_CAP_CENTER_OFFSET_MUL = 0.72;       // Phase 13-E: 0.425→0.72。bottom=+0.32×headR(生え際直下)、top=+1.12×headR(頭頂のすぐ上)

  /* Phase 12-B Priority 2: Archer CapにFace Openingを追加。
     Phase 12-A Root Cause: 旧Capは全周閉じた円筒の回転体(openEnded)の
     ため、Warrior Helm/Rogue Hood/Hawk Eye Hoodと違い顔側の
     開口を一切持たず、目・顔が完全に隠れる「バケツ帽子」になっていた
     (Primary Cause: A. Geometry Shape)。

     Warrior Helm/Rogue Hood/Hawk Eye Hoodと同じ「開いた弧のRing Loft」
     技法(頂点順序・巻き方向の考え方のみ流用、ARCHER_CAP_ARC_TEMPLATE
     自体はArcher専用に新設 ―― 既存テンプレートの流用・コピーはしない)
     でCapの側面だけを作り直す。CapTop(頭頂の円盤)・Peak(前方の嘴状
     突起)はGeometry・Position・Rotationとも一切変更しない。

     旧Capは正円(width=depthの単純な円筒)・分割数7だったため、
     ARCHER_CAP_ARC_TEMPLATEも楕円化はせず7点のまま、開口をWarrior
     Helm(半角≈50.7°、全体約101°)より狭い半角約30°(全体約60°)に
     留めた ―― 「兜」や「フード」ではなく、あくまで「縁なし帽に
     控えめな顔窓が開いた」という、Archer Capらしい程度の開口にして
     ある。半径の補間(ARCHER_CAP_RINGS)は旧円筒のbottomR→topR
     (capR→capR*0.7)の単純な線形テーパーと完全に同じ値
     ―― Cap自体の高さ・太さ・シルエットは変えていない。 */
  const ARCHER_CAP_ARC_TEMPLATE = [
    [-0.50,  0.87],   // 顔側左(開口の縁)
    [-0.94,  0.34],   // 左前
    [-0.94, -0.50],   // 左後
    [ 0.00, -1.00],   // 後方中央(最も後ろ)
    [ 0.94, -0.50],   // 右後
    [ 0.94,  0.34],   // 右前
    [ 0.50,  0.87],   // 顔側右(開口の縁。ここと配列先頭の間は繋がない)
  ];
  const ARCHER_CAP_RINGS = [
    { yFrac:0.00, widthMul:1.00, depthMul:1.00 },                                            // 下端(旧Cylinderのbottom=capR相当)
    { yFrac:1.00, widthMul:ARCHER_CAP_TOP_R_MUL/ARCHER_CAP_R_MUL, depthMul:ARCHER_CAP_TOP_R_MUL/ARCHER_CAP_R_MUL },  // 上端(旧Cylinderのtop=capR*0.7相当、CapTopに接続)
  ];
  /* makeArcherCap({width,depth,height}): makeRogueHood()と同じ引数規約
     (半幅/半奥行き基準値、ローカルy座標は中心基準の-height/2〜
     +height/2)。呼び出し側はwidth=depth=capR(旧円筒のbottom半径)を
     渡せば、旧実装と同じ位置・同じテーパーになる。
     頭頂(CapTop)・下端(既存通り開放、Headがそこに続く)はどちらも
     このGeometry自体では閉じない ―― CapTopは既存の別メッシュのまま
     残す。 */
  function makeArcherCap(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.45 }, opts || {});
    const hh = o.height/2;
    const n = ARCHER_CAP_ARC_TEMPLATE.length;
    const verts = [];
    ARCHER_CAP_RINGS.forEach(r=>{
      const hw = o.width*r.widthMul, hd = o.depth*r.depthMul;
      ARCHER_CAP_ARC_TEMPLATE.forEach(([fx,fz])=>{
        verts.push(fx*hw, -hh + o.height*r.yFrac, fz*hd);
      });
    });
    const idx = [];
    /* Phase 13-E: Capが顔の上(生え際より上)に載るようになったため、
       Phase 12-Bで開けた前方のFace Openingは「顔を見せるための穴」では
       なく「帽子の前が欠けている切れ込み」にしかならない。側面は全周
       (n本すべての辺)を張って閉じた帽子に戻す ―― 顔の視認性は開口では
       なく、Cap自体が顔より上に載ることで確保する。 */
    for(let ri=0; ri<ARCHER_CAP_RINGS.length-1; ri++){
      const base = ri*n, next = (ri+1)*n;
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        const a=base+i, b=base+j, aTop=next+i, bTop=next+j;
        idx.push(a,bTop,b, a,aTop,bTop);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* Phase 6: PeakをDefault Game Camera(ほぼ真上からの見下ろし)でも
     視認できるようにした。Phase 5まではConeGeometryの軸がローカル+Y
     (鉛直)のままで、位置・高さをどれだけ調整してもカメラ視線とほぼ
     平行な軸のため断面(点)にしか見えなかった ―― 原因は位置ではなく
     軸の向きだったため、06-player-enemy.js側でpeak.rotation.xにより
     軸を前方(+Z)へ倒す(詳細は同ファイルのpeak生成コメント参照)。
     ここではその「前方へ倒した後」を前提に、半径を細く(0.85→0.38、
     鍔ではなく鳥の嘴のような細い突起にする)・長さ(倒した後は前後長に
     なる)を0.40→0.60へ延ばし、Cap前面から確実に突き出すようにした。
     ARCHER_PEAK_FRONT_Z_MULは「Peak中心のZ位置」ではなく、回転後は
     Peakの前後長の中心を意味するため、Cap前面の実測半径(yFrac0.75
     付近で≈0.979×headR)+新しい長さの半分(0.30)から1.28へ再計算した
     (Cap側の値=ARCHER_CAP_*は今回変更していない)。 */
  /* Phase 13-D Root Cause: ConeGeometry(radialSegments=4)は、rotation.x=
     PI/2で前方(+Z)へ倒した後、根本側(旧Peak中心Z=Cap前面ちょうど)の
     4頂点断面がFront視点で菱形として見える。ARCHER_PEAK_FRONT_Z_MUL
     (1.28)は「Peak中心=Cap前面(≈0.979×headR)+長さの半分」という、
     Capが全周閉じていた(Phase 12-B以前の)前提で調整された値で、根本
     (菱形の断面)がCap前面ちょうどに来るよう意図的に設計されており、
     Capが閉じている間はCap自体の陰に隠れて見えなかった。Phase 12-Bで
     CapにFace Openingが追加されたことで、この根本の断面がそのまま開口
     越しに見えるようになった(Phase 13-C/13-D接写調査で実機確認、Hawk
     EyeはPeak自体がarcherCapDecor経由で非表示のため発生しない)。

     Position(ARCHER_PEAK_FRONT_Z_MUL)を後退させる案を実機検証したが、
     根本をCap前面から奥へ十分離す(菱形をHead本体の陰に隠す)には
     Peakの前後長の半分近くまで後退させる必要があり、その量ではSideから
     見た「鳥の嘴」の前方への突き出しがほぼ消えてしまうことを確認した
     (Front/Side両方を接写比較、Sideでの嘴シルエット消失を確認)。
     Position/Rotation/Y位置/前後長(HEIGHT_MUL)・Cap前面のZは一切
     変更せず、菱形の一辺の長さそのものである半径(ARCHER_PEAK_R_MUL)
     だけを絞ることにした ―― Cone Apexは半径に依存しない単一点のため、
     この変更はApexの位置・前後長・Sideから見た輪郭の「長さ」には
     影響せず、菱形(根本の断面積)だけを縮小できる。Coverage System
     (archerCapCoverageAt/cylinderHeadwearCoverage)はPeakのY範囲・半径
     を見ているため、半径を絞るとCoverage判定上のPeak有効範囲もわずかに
     縮む方向に動くが、Cap側のFace Opening判定(Bangs等が経由する部分)
     には影響しない(Peak Coverageは他クラスのCoverage判定と独立)。 */
  /* Phase 13-E: Capが頭に載る帽子になったのに合わせ、Peakを「顔の中央に
     浮かぶ突起」から「帽子の前縁から前へ出るひさし(bill)」へ置き直す。
     旧Y(+0.75×headR)はCap中腹の高さで、見下ろしカメラでは目と目の間へ
     投影されて菱形の異物に見えていた。Cap下縁(+0.32×headR)のすぐ上へ
     下げ、Zもその高さのCap半径(≈1.11×headR)+前後長の半分に合わせる。 */
  /* Phase 13-E: PeakのGeometryをConeGeometry(細い円錐)からmakeWedge()の
     平たいひさし(bill)へ変更。見下ろしのDefault Game Cameraでは、前方へ
     倒した円錐は「顔の中央へ落ちる菱形/角」としてしか投影されず、幅を
     絞っても位置を変えても目と目の間に異物が残ることを実機で確認した
     (Phase 13-D/13-E)。実際の狩人帽と同じく、幅広で薄い板を眉の高さで
     前へ張り出させると、見下ろし視点では「額の上のひさし」として読め、
     目の高さより上に留まる。Side/Diagonalでも三角の断面が見えるため、
     鳥の嘴のような前方への張り出しというシルエットは維持される。 */
  /* Priority 1-1: Archer/Hawk Eyeのつば(Brim)。設計図(弓師/鷹の目
     イメージシート)は「幅の広いつばが下向きに垂れたハンター帽」だが、
     Phase 13-EでCapを生え際の上に載る帽子へ作り直した際、つば自体を
     一切作っていなかった(旧BoxGeometry製の水平なひさしは、見下ろし
     カメラで必ず目に重なるため過去に撤去済み ―― 下記コメント参照)。
     Mage Hatのつば(makeMageHatBrimOutline、正面だけ半径を落とした
     12点の非対称リング)がまさに同じ課題を解決済みの形状のため、
     新しいGeometryを追加せず、そのアウトラインをそのまま再利用する。
     Archer Capは既に生え際の上にあり、Mage Hatのような「顔の途中まで
     覆う」問題は無いため、旧brim2のような「目に重なる板」の再発はない
     ―― つばの下端(hairlineOut.y付近)はEyeの高さ(headR*0.02付近)より
     十分高い。 */
  /* ユーザー指摘(2巡目): 「頭から立ち上がるツノはいらないので削除」
     「弓師の帽子の周りに短いつばをつけて。バケットハットのような」
     「鷹の目の顔があんまり隠れておらず雰囲気が出てないのでつばの三角を
     もっと鈍角な横広のつばに修正。弓師の三角のつばも少し角度を広げて」。
     旧ARCHER_TRICORN_BRIM_MUL(正面1.55倍の鋭い主峰+左右後方1.00倍の
     副峰、その間を大きく窪ませた輪郭)は、前尖り自体は実現したが
     「鋭すぎる」「バケットハットらしい短い全周つばではない」という
     新たな指摘を受けた。全周をほぼ均一な短いつば(バケットハット)にし、
     正面だけ緩やかに(鈍角に)迫り出す形へ引き直す ―― 前後の差(旧1.55
     対0.48〜0.55)を大幅に縮め(新1.20対0.92)、かつ前後の遷移も
     30°/60°で緩やかにして「角」ではなく「緩い峰」にした。左右後方の
     副峰(旧1.00)も削除し全周ほぼ均一にした。 */
  const ARCHER_TRICORN_BRIM_MUL = [
    1.20, 1.10, 0.98,   // 0°(正面、緩やかな峰)→30°→60°
    0.92, 0.92, 0.92,   // 90°(左)→120°→150°
    0.92, 0.92,         // 180°(後方、全周ほぼ均一)
    0.92, 0.92, 0.92,   // 210°→240°→270°(右)
    0.98, 1.10,         // 300°→330°
  ];
  function makeArcherBrimOutline(){
    const n = ARCHER_TRICORN_BRIM_MUL.length;
    return ARCHER_TRICORN_BRIM_MUL.map((mul, i) => {
      const a = (i/n)*Math.PI*2;
      return [-Math.sin(a)*mul, Math.cos(a)*mul];
    });
  }
  function makeArcherBrim(radius, thickness){
    const outline = makeArcherBrimOutline();
    const half = thickness/2;
    const toPts = () => outline.map(([fx,fz]) => [fx*radius, fz*radius]);
    return makeLoft({
      sections: [ { y:half, points:toPts() }, { y:-half, points:toPts() } ],
      closedTop:true, closedBottom:true,
    });
  }
  /* バケットハットの「短いつば」は、Cap本体(ARCHER_CAP_R_MUL=1.15)より
     一回り外側にわずかに出る程度の短い張り出しにする ―― 全周均一の
     アウトライン基準値(0.92)にこの半径を掛けた値がCap半径(1.15×headR)
     を上回るよう1.45に設定(0.92×1.45=1.334×headR、Cap比+16%の短い
     張り出し)。正面(峰1.20)はさらにわずかに広がる(1.20×1.45=1.74×
     headR、Cap比+51%)。 */
  const ARCHER_BRIM_RADIUS_MUL = 1.45;
  const ARCHER_BRIM_THICKNESS = 0.05;
  const ARCHER_BRIM_Y_OFFSET_MUL = 0.30;            // Cap下端(0.32)のすぐ下、生え際のわずかに上
  // Phase 12-B Priority 2: CapがCylinder(角度に依存しない全周)から
  // Face Opening付きのArc Ring Loft(makeArcherCap()、ARCHER_CAP_ARC_
  // TEMPLATE/RINGS)へ変わったため、Coverage判定もarcHeadwearCoverage()
  // (Warrior Helm/Rogue Hoodと同じ関数を再利用、新規ロジックは追加
  // しない)へ切り替える。angle引数が新たに必要になったため、呼び出し元
  // (getHeadwearCoverage())からも渡すよう変更した。
  // ユーザー指摘(2巡目)でPeak(角/horn)を削除したため、Coverageは
  // Cap本体だけのcylinderHeadwearCoverage判定に戻す
  function archerCapCoverageAt(headR, yOffset, angle){
    const capH = headR*ARCHER_CAP_HEIGHT_MUL;
    // Phase 13-E: Capを閉じた帽子に戻したため、Coverageも角度非依存の
    // 円錐台判定(Phase 12-B以前と同じcylinderHeadwearCoverage)へ戻す
    return cylinderHeadwearCoverage(
      headR*ARCHER_CAP_CENTER_OFFSET_MUL - capH/2, capH,
      headR*ARCHER_CAP_R_MUL, headR*ARCHER_CAP_TOP_R_MUL, yOffset);
  }

  /* ---- Mage: Brim(角度依存、MAGE_BRIM_RADIUS_MULをそのまま利用) +
     Cone(単純な円錐、開口なし) ---- */
  const MAGE_BRIM_RADIUS_BASE_MUL = 1.95;
  const MAGE_BRIM_Y_OFFSET_MUL = 0.55;
  const MAGE_BRIM_THICKNESS = 0.04;
  const MAGE_CONE_R_MUL = 1.25;
  const MAGE_CONE_HEIGHT_ABS = 0.62;
  const MAGE_CONE_CENTER_OFFSET_MUL = 0.55;   // cone center = hY + headR*0.55 + 0.31(=height/2)
  /* CHARACTER-VIS-001 T-4 魔法使い(Human: 参考画像「E. ロングコート×ワイド
     パンツ」へ変更): 帽子を三角帽(つば + 円錐)からキャスケットへ。頭頂を
     覆う膨らんだ部分の断面(y と半径は headR 比、頭の中心 hY 基準、dz は
     前へのずれ)。Geometry(06、makeGarmentLoft)と Coverage(下)が同じ表を
     使う。値は候補値で、最終値は V-1 で Human が調整する。旧三角帽の定数
     (MAGE_BRIM_* / MAGE_CONE_*)と makeMageHatBrim() は削除していない */
  const MAGE_CAP_RINGS = [
    { y:1.24, r:0.50, dz:-0.16 },   // 頭頂(上から順に並べる)
    { y:1.06, r:1.02, dz:-0.14 },
    { y:0.82, r:1.10, dz:-0.10 },   // 最も膨らむ高さ
    { y:0.44, r:1.07, dz:-0.04 },   // かぶり口(額の上)。後ろへ深くかぶり、額と目を出す
  ];
  const MAGE_CAP_BRIM = { yTop:0.50, yBottom:0.45, hw:0.58, hd:0.12, dz:0.92 };
  // makeBodyProfile の断面の内接半径 / 半幅(角を落とした6点、CORNER 0.6 で
  // 1/√(1+0.4²) ≒ 0.928)。Coverage はこの内側で判定する(髪が帽子の外へ出ない側)
  const MAGE_CAP_INSCRIBED_MUL = 1/Math.hypot(1, 1 - BODY_PROFILE_CORNER_MUL);
  /* capRingsCoverageAt(rings, headR, yOffset): キャップ型の帽子(魔法使い・
     剣士)共通の Coverage。rings は MAGE_CAP_RINGS と同じ形式(上から順、headR 比)。
     makeBodyProfile の断面の内接半径から前後のずれ(dz)を引いた、帽子の表面より
     内側の半径を返す(髪がこの内側に収まり、帽子の外へ出ない側) */
  function capRingsCoverageAt(rings, headR, yOffset){
    const y = yOffset / headR;
    const top = rings[0], bottom = rings[rings.length-1];
    if(y > top.y + 1e-6 || y < bottom.y - 1e-6) return { state:'NONE', surfaceRadius:null };
    for(let i=0;i<rings.length-1;i++){
      const a = rings[i], b = rings[i+1];
      if(y <= a.y && y >= b.y){
        const t = (a.y - y) / (a.y - b.y);
        const r = a.r + (b.r - a.r)*t, dz = a.dz + (b.dz - a.dz)*t;
        return { state:'HEADWEAR', surfaceRadius: headR*(r*MAGE_CAP_INSCRIBED_MUL - Math.abs(dz)) };
      }
    }
    return { state:'NONE', surfaceRadius:null };
  }
  function mageHatCoverageAt(headR, yOffset, angle){
    return capRingsCoverageAt(MAGE_CAP_RINGS, headR, yOffset);
  }
  /* CHARACTER-VIS-001 T-4 剣士(Human: 参考画像の現代風リメイク、放浪騎士の
     キャップ + マウンテンパーカー): 兜(makeWarriorBaseHelm)をやめ、キャップ
     (丸い頭頂 + つば + 頭頂の小さな耳状の突起)にする。断面は headR 比の候補値
     (V-1 で Human が調整)。Geometry(06)と Coverage が同じ表を使う。
     旧 WARRIOR_HELM_* / makeWarriorBaseHelm() は削除していない(テストの複製と、
     戦騎士側の既存コメントが参照しているため) */
  const WARRIOR_CAP_RINGS = [
    { y:1.20, r:0.55, dz:-0.10 },   // 頭頂(上から順)
    { y:1.02, r:1.02, dz:-0.10 },
    { y:0.78, r:1.12, dz:-0.07 },
    { y:0.42, r:1.08, dz:-0.03 },   // かぶり口(額の上)
  ];
  const WARRIOR_CAP_BRIM = { yTop:0.48, yBottom:0.43, hw:0.62, hd:0.18, dz:1.00 };
  const WARRIOR_CAP_EAR = { yTop:1.38, yBottom:1.06, rTop:0.05, rBottom:0.20, dx:0.44, dz:-0.12 };
  function warriorCapCoverageAt(headR, yOffset, angle){
    return capRingsCoverageAt(WARRIOR_CAP_RINGS, headR, yOffset);
  }

  /* getHeadwearCoverage(classKey, o, yOffset, angle): 全クラス共通の
     ディスパッチ。classKeyは各クラスのbuildPlayer()内classDef.keyと同じ
     値(job promotion後もclassDef.key自体は基底クラスのまま ―― Battle
     Knight/Berserker/Hawk Eye/Archmageは基底クラスのHair生成コードを
     そのまま使うため、ここで未対応のキーはNONEを返し、現状の挙動を
     変えない)。oはheadOutlineAt()と同じ{width,depth,height}、
     widthがheadRに相当する。 */
  function getHeadwearCoverage(classKey, o, yOffset, angle){
    const headR = o.width;
    switch(classKey){
      case 'warrior': return warriorCapCoverageAt(headR, yOffset, angle);
      case 'rogue':   return rogueHoodCoverageAt(headR, yOffset, angle);
      case 'archer':  return archerCapCoverageAt(headR, yOffset, angle);
      case 'mage':    return mageHatCoverageAt(headR, yOffset, angle);
      default:        return { state:'NONE', surfaceRadius:null };
    }
  }
  // Hair Shell/Bangs/Side Hair/Back Hairが、Coverage境界を超えて
  // Headwearより外側に出ないための最小限のマージン(Z-fighting回避)。
  // クラス別に変えない単一の共通値
  const HAIR_HEADWEAR_INSET = 0.97;

  /* findCoverageExitAlongStrand(classKey, o, angle, yTip, yRoot):
     Bangs/Side Hair/Back Hairの「root(太い付け根、上)→tip(細い先、下)」
     という伸びる方向に沿って、Headwear Coverageが HEADWEAR から
     NONE/FACE_OPENING へ変わる境界(=Strandが実際に露出し始める高さ)を
     探す。tip側(yTip)は常にHeadwearの下端より下にある前提(Bangs/Side/
     Back Hairの現在のtipは顎・うなじの高さで、全クラスのHeadwearより
     低い)なので、tip側から見てcoverageがNONE/FACE_OPENINGであることを
     まず確認し、root側(yRoot)がHEADWEARなら二分探索で境界を求める。

     単純に「rootをHeadwear下端まで下げる」のではなく、実際にStrandが
     伸びる方向(この関数の引数であるangle固定・yを動かす経路)に沿って
     Coverageを追跡し、HEADWEARから抜け出す最初の点を境界として使う。 */
  function findCoverageExitAlongStrand(classKey, o, angle, yTip, yRoot){
    const stateAt = (y) => getHeadwearCoverage(classKey, o, y, angle).state;
    if(stateAt(yRoot) !== 'HEADWEAR') return { y:yRoot, covered:false };
    if(stateAt(yTip) === 'HEADWEAR') return { y:yTip, covered:true };   // Strand全体がHeadwearの内側
    let lo = yTip, hi = yRoot;   // stateAt(lo)!=='HEADWEAR', stateAt(hi)==='HEADWEAR'
    for(let i=0;i<18;i++){
      const mid = (lo+hi)/2;
      if(stateAt(mid) === 'HEADWEAR') hi = mid; else lo = mid;
    }
    return { y:lo, covered:false };
  }

  /* =========================================================
     Hair Shell(旧Hair Cap): Headプロファイルから導出する「外殻」

     旧実装は独自のHAIR_CAP_HEX_TEMPLATE(顔側の点がz=+0.35。Headの顔側
     はz=+1.00)と独自の基準値(B.hairR)・独自の原点(生え際)で作られて
     いたため、Hairの前面ZがHeadの前面Zより常に0.09〜0.18後方になり、
     額を覆うことが構造的に不可能だった(Mesh識別Debugで、額・側頭部の
     外側シルエットをSkin Headが形成していることを全8クラスで確認)。

     新実装は「Headの各断面の輪郭点を、そのまま HAIR_SHELL_MUL 倍
     (>1)した外殻」として生成する。Headと同じテンプレート・同じ断面
     比率・同じ原点・同じ引数(width/depth/height)を使うため:

       Hairの各頂点 = 対応するHeadの頂点 × HAIR_SHELL_MUL

     となり、断面が原点まわりのstar-convexである限り、生え際より上では
     「HeadがHairの外側に出る」ことが数学的に起こり得ない。headRや
     HEAD_DEPTH_MUL、HEAD_SECTION_RATIOSを将来変更しても、Hairは自動的に
     追従する(手打ち係数による偶然の一致に依存しない)。

     HAIR_HAIRLINE_YFRAC は生え際の高さ(Head断面のyFrac基準。0=顎、
     1=頭頂)。Eyeの上端(headR*0.26付近 ≒ yFrac0.63)のわずかに下に置き、
     額全体をHairが覆いつつ、瞳(Eye中心 yFrac0.53)は隠さない。
     HAIR_TOP_LIFT は頭頂側リングの持ち上げ量(髪のボリューム)。Headの
     頭頂キャップとの同一平面(Z-fighting)を避けつつ、Warrior Helmの
     天板(頭中心+headR*1.10)の内側に収まる値にしてある。 */
  const HAIR_SHELL_MUL = 1.09;
  /* 生え際の高さ。0.62(Eyeの上端すぐ下)まで下げると、急な見下ろし
     カメラでは頭の上面が支配的なため髪が顔まで覆い「黒い塊」に戻って
     しまうことを実機で確認した。眉の少し上(Eye上端 yFrac約0.63 の
     さらに上)に置き、額が顔として読める高さにしてある。生え際より上の
     外側シルエットはHair Shellが担当するので、額が肌色で見えること自体は
     設計通り(人間の額と同じ)―― 旧実装の問題は「額の"外側"をSkin Head
     が作っていた」ことであり、額が見えること自体ではない。 */
  const HAIR_HAIRLINE_YFRAC = 0.72;
  const HAIR_TOP_LIFT = 0.03;   // o.height に対する比率
  /* うなじ(後頭部下側)まで伸びる最下段リング。生え際(HAIR_HAIRLINE_
     YFRAC)より下は「顔」なので前方を髪で覆ってはいけないが、後頭部側は
     うなじまで髪があるのが自然 ―― Mesh識別DebugでもBack Hairの束の
     すきまからSkin Headが後頭部下側の外側シルエットを作っていた。
     そこでこのリングだけ、後方・側面の点はHAIR_SHELL_MUL倍(Headの外)、
     顔側の4点(faceL/R + 鼻〜口2点)はHAIR_NAPE_FRONT_MUL倍(Headの
     内側=顔の中に隠れて見えない)にする。結果として「前は生え際で
     終わり、後ろだけうなじまで伸びる髪」になる。 */
  const HAIR_NAPE_YFRAC = 0.34;
  const HAIR_NAPE_FRONT_MUL = 0.55;
  const HEAD_FRONT_POINT_IDX = new Set([0, 5, 6, 7]);   // faceL, faceR, noseR, noseL
  const HAIR_NAPE_SIDE_POINT_IDX = new Set([1, 4]);      // cheekL, cheekR(HEAD_HEX_TEMPLATE の最大幅の点)
  const HAIR_NAPE_SIDE_IN_MUL = 0.96;
  /* hairShellPointAt(classKey, o, x, z, yLocal, baseMul): うなじリングの
     前方4点(HAIR_NAPE_FRONT_MUL)と生え際〜頭頂の全点(HAIR_SHELL_MUL)の
     両方が経由する、Headwear Coverageを反映した頂点座標の決定。

     これはGeometry生成後の頂点クランプ(post process)ではない ――
     makeLoft()に渡すsections配列を組み立てている「その場」で、この点の
     最終的な座標を決めているだけで、既存のうなじリングが点ごとに
     HAIR_NAPE_FRONT_MUL/HAIR_SHELL_MULを使い分けているのと全く同じ
     タイミング・同じ仕組みの延長。

     baseMul(通常時に使うべき倍率)で決まる座標が、その(yLocal,angle)に
     おけるHeadwear Surfaceより外側にある場合だけ、Headwear Surface×
     HAIR_HEADWEAR_INSET(内側マージン)へ置き換える。Headwearが存在
     しない(NONE)/Face Openingの場合はbaseMulそのまま ―― Hair Shellの
     本来の「HeadよりHAIR_SHELL_MUL倍外側」という保証は変えない。 */
  function hairShellPointAt(classKey, o, x, z, yLocal, baseMul){
    const baseX = x*baseMul, baseZ = z*baseMul;
    if(!classKey) return [baseX, baseZ];
    const angle = Math.atan2(x, z);
    const cov = getHeadwearCoverage(classKey, o, yLocal, angle);
    if(cov.state !== 'HEADWEAR' || cov.surfaceRadius == null) return [baseX, baseZ];
    const baseR = Math.hypot(baseX, baseZ);
    let capR = cov.surfaceRadius*HAIR_HEADWEAR_INSET;
    if(baseR <= capR) return [baseX, baseZ];
    const headR2 = Math.hypot(x, z);
    if(headR2 < 1e-9) return [baseX, baseZ];
    /* 4職(T-2R-3、DEC-038 H-4): 被り物の内側へ寄せても、頭の面より内側には入れない(頭 × HAIR_NO_PENETRATE_MUL)。
       旧来は「被り物 × 0.97」まで寄せるだけで、頭がそれより太い高さでは髪が頭の中へ入り、帽子の下で地肌が
       見えていた(Human Review C-3)。下限が被り物の面を超える場合(頭そのものが帽子を突き抜ける)は寄せない
       ―― その場合は頭の形の問題で、E2E の貫通の確認が検出する */
    if(o.hairNoPenetrate && baseMul >= 1){
      const floor = headR2*HAIR_NO_PENETRATE_MUL;
      if(floor > capR && floor <= cov.surfaceRadius) capR = floor;
    }
    const k = capR/headR2;
    return [x*k, z*k];
  }
  const HAIR_NO_PENETRATE_MUL = 1.006;
  /* 4職(T-2R-3)の髪の殻の点の種類: 顔の中心線からの角度で決める(20 点の断面は既定の 8 点の番号の表が使えない)。
       front … 顔(70° より前)。うなじと途中の段では頭の内側へ隠す(HAIR_NAPE_FRONT_MUL)
       side  … こめかみ〜耳の前後(70°〜105°)。顎の高さ(0.45 未満)では頭のわずかに内側(頬の横に黒いくさびを
               出さない: T-1 の napeSideIn と同じ理由)、それより上は頭の外(髪が側頭部を覆う)
       back  … 後頭部(105° より後ろ)。頭 × HAIR_SHELL_MUL の外 */
  /* 4職の髪の殻の輪の高さ: うなじ 0.34・頭の noseBase / eye / brow の段(0.42・0.54・0.66。頭が最も広く深い)・
     生え際 0.72・頭の upperHead 0.89・頭頂 1.00。頭の forehead(0.78)の段は生え際と近いので置かない */
  const HAIR_V2_YFRACS = [0.34, 0.42, 0.54, 0.66, 0.72, 0.89, 1.00];
  const HAIR_V4_YFRACS = [0.34, 0.42, 0.48, 0.54, 0.66, 0.72, 0.89, 1.00];
  /* Head Redesign の頭の髪の殻の角度: V2 の 20 点に 78.75°(左右)を足す。細い頭(案 2)では 67.5°(顔側・頭の内側)と 90°(頭の外)の
     間で髪の面が頭の中を通り、こめかみの後ろ(80°)で頭が髪の外に出た(E2E)。間に点を置いて髪を側頭の曲面に沿わせる */
  const HAIR_V4_DEGS = (()=>{ const a = HEAD_V2_RING_DEGS.slice(); const i = a.indexOf(90), j = a.indexOf(270);
    a.splice(j + 1, 0, 281.25); a.splice(i, 0, 78.75); return a; })();   // 巻き順(0 → 180 → 360)を保つ位置に入れる
  const isHeadV4 = sections => !!(sections && Object.values(sections)[0] && Object.values(sections)[0].v4);
  const HAIR_V2_FRONT_DEG = 70, HAIR_V2_BACK_DEG = 105, HAIR_V2_SIDE_OUT_YFRAC = 0.45;
  function hairV2PointMul(x, z, yFrac){
    const deg = Math.atan2(Math.abs(x), z)*180/Math.PI;
    if(deg < HAIR_V2_FRONT_DEG) return HAIR_NAPE_FRONT_MUL;
    if(deg < HAIR_V2_BACK_DEG) return yFrac < HAIR_V2_SIDE_OUT_YFRAC ? HAIR_NAPE_SIDE_IN_MUL : HAIR_SHELL_MUL;
    return HAIR_SHELL_MUL;
  }
  function makeCharacterHairShell(opts){
    const o = Object.assign({ width:0.39, depth:0.39, height:0.78 }, opts || {});
    const classKey = opts && opts.classKey;
    const hh = o.height/2;
    const sections = [];
    /* 4職(T-2R-3、DEC-038 H-4): 20 点の頭に合わせた髪の殻。うなじ(0.34)と生え際(0.72)の間にも頭の段
       (0.42・0.54・0.66 = 頭が最も広く深い高さ)の輪を置き、後頭部・側頭部の点を頭 × HAIR_SHELL_MUL の外に出す。
       旧来はこの間が直線で、頭の膨らみが髪を突き抜けていた(Human Review C-1)。顔側の点は頭の内側に隠す。
       生え際より上は既定と同じく全点を頭の外(被り物の内側へ寄せるが、頭の内側には入れない: hairNoPenetrate) */
    if(isHeadV2(headRatioAt(0.5, o.sections))){
      const o2 = Object.assign({}, o, { hairNoPenetrate:true });
      // 輪は HAIR_V2_YFRACS の高さだけ(頭の 10 段すべてには置かない: 輪を 1 つ増やすごとに三角形が 32 ×
      // 4(本体・輪郭線 2 枚・X 線)増えるため)。どの段を抜いても髪が頭の外にあることは E2E が確かめる
      // DEC-039 Head Redesign の頭(v4)は頬骨の高さ(0.48)が最大幅なので、そこにも髪の輪を置く
      const yfs = isHeadV4(o.sections) ? HAIR_V4_YFRACS.slice() : HAIR_V2_YFRACS.slice();
      yfs.forEach((yf, i)=>{
        const yLocal = -hh + o.height*yf;
        const aboveHairline = yf >= HAIR_HAIRLINE_YFRAC - 1e-6;
        const rr = headRatioAt(yf, o.sections);
        // DEC-039 の頭は顔の前側の点が細かいが、髪の殻は V2 の 20 点の角度で頭の点を求める(顔側の点は頭の内側に隠れる)
        const headPts = rr.v4 ? headSectionPointsV4(o, rr, HAIR_V4_DEGS) : rr.v3 ? headSectionPointsV3(o, rr, HEAD_V2_RING_DEGS) : headSectionPoints(o, rr);
        const pts = headPts.map(([x,z]) =>
          hairShellPointAt(classKey, o2, x, z, yLocal, aboveHairline ? HAIR_SHELL_MUL : hairV2PointMul(x, z, yf)));
        const isTop = (i === yfs.length-1);
        sections.push({ y: yLocal + (isTop ? o.height*HAIR_TOP_LIFT : 0), points: pts });
      });
      return makeLoft({ sections, closedTop:true, closedBottom:true });
    }
    // うなじリング(後方・側面だけHeadの外、顔側はHeadの内側へ隠す)
    {
      const yLocal = -hh + o.height*HAIR_NAPE_YFRAC;
      sections.push({
        y: yLocal,
        points: headSectionPoints(o, headRatioAt(HAIR_NAPE_YFRAC, o.sections)).map(([x,z], i) => {
          /* opts.napeSideIn(CHARACTER-VIS-002 T-1、4職だけが選ぶ): うなじの輪の頬の2点を頭の面の
             わずかに内側へ入れる。既定(頭の外 HAIR_SHELL_MUL 倍)のままだと、頬の点(外)から顔側の点
             (内)へ向かう面が頬の横へ黒いくさびのように突き出す(丸い下顎で幅が増えて目立った)。
             殻がうなじで頭の外に出るのは後頭部の2点だけになる */
          const k = HEAD_FRONT_POINT_IDX.has(i) ? HAIR_NAPE_FRONT_MUL
                  : (o.napeSideIn && HAIR_NAPE_SIDE_POINT_IDX.has(i)) ? HAIR_NAPE_SIDE_IN_MUL : HAIR_SHELL_MUL;
          return hairShellPointAt(classKey, o, x, z, yLocal, k);
        }),
      });
    }
    // 生え際〜頭頂: Headの断面をそのままHAIR_SHELL_MUL倍した外殻
    const yfs = [HAIR_HAIRLINE_YFRAC];
    Object.values(o.sections || HEAD_SECTION_RATIOS).forEach(r => {
      if(r.yFrac > HAIR_HAIRLINE_YFRAC + 1e-6) yfs.push(r.yFrac);
    });
    yfs.forEach((yf, i) => {
      const yLocal = -hh + o.height*yf;
      const pts = headSectionPoints(o, headRatioAt(yf, o.sections)).map(([x,z]) => hairShellPointAt(classKey, o, x, z, yLocal, HAIR_SHELL_MUL));
      const isTop = (i === yfs.length-1);
      sections.push({ y: yLocal + (isTop ? o.height*HAIR_TOP_LIFT : 0), points: pts });
    });
    return makeLoft({ sections, closedTop:true, closedBottom:true });
  }

  /* CHARACTER-REBUILD-001 W5: 同じ親の下のメッシュ(同じ Material)の形を 1 つにまとめる(各メッシュの position・rotation・
     scale を頂点へ焼き込む)。面ごとの法線(房の角を残す)。描画の数を減らすためだけで、見た目は元と同じ */
  function mergeMeshGeometries(meshes){
    const pos = [];
    meshes.forEach(m => {
      m.updateMatrix();
      let g = m.geometry.clone().applyMatrix4(m.matrix);
      if(g.index) g = g.toNonIndexed();
      const a = g.attributes.position;
      for(let i = 0; i < a.count; i++) pos.push(a.getX(i), a.getY(i), a.getZ(i));
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /* CHARACTER-REBUILD-001 W5: 髪の殻(makeCharacterHairShell の Loft、輪ごとに同じ y)の、高さ y・左右 x での後ろの面の z
     (殻のローカル座標。最も後ろ = 最も小さい z)。輪の後ろ半分の辺と x の縦線の交点を取り、輪の間は y で補間する。
     y が殻の下端より下・上端より上なら端の輪の値。x が殻の幅の外なら null。後頭部の束を殻の面の上に置くために使う */
  function hairShellBackZ(geo, x, y){
    const pos = geo.attributes.position;
    const rings = new Map();
    for(let i = 0; i < pos.count; i++){
      const ry = Math.round(pos.getY(i) * 1e5) / 1e5;
      if(!rings.has(ry)) rings.set(ry, []);
      rings.get(ry).push([pos.getX(i), pos.getZ(i)]);
    }
    const zAt = pts => {
      let best = null, n = pts.length;
      for(let i = 0; i < n; i++){
        const a = pts[i], b = pts[(i + 1) % n];
        if((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
        const t = (x - a[0]) / (b[0] - a[0]);
        const z = a[1] + (b[1] - a[1]) * t;
        if(best === null || z < best) best = z;
      }
      return best;
    };
    const ys = [...rings.keys()].filter(ry => rings.get(ry).length >= 6).sort((p, q) => p - q);
    if(!ys.length) return null;
    if(y <= ys[0]) return zAt(rings.get(ys[0]));
    if(y >= ys[ys.length - 1]) return zAt(rings.get(ys[ys.length - 1]));
    for(let k = 0; k < ys.length - 1; k++){
      if(y >= ys[k] && y <= ys[k + 1]){
        const t = (y - ys[k]) / (ys[k + 1] - ys[k]);
        const a = zAt(rings.get(ys[k])), b = zAt(rings.get(ys[k + 1]));
        if(a === null || b === null) return null;
        return a * (1 - t) + b * t;
      }
    }
    return null;
  }

  /* Bangs(前髪束): 「トゲ」に見えるConeGeometry(円形断面・軸上の1点へ
     収束)ではなく、makePrism()(既存のLow Poly Primitive、断面を保った
     まま先細りにする押し出し)を六角形の小さな断面で使い、太さのある
     房として見せる。thick(付け根)側をscaleEnd、thin(毛先)側を
     scaleStartにして、毛先が下(呼び出し側でy=0を毛先の高さに置く)、
     付け根が上(y=lengthが生え際の高さ)になるよう組む。 */
  function makeHairBangShape(r){
    return [
      {x:0, z:r}, {x:r*0.75, z:r*0.4}, {x:r*0.75, z:-r*0.4},
      {x:0, z:-r}, {x:-r*0.75, z:-r*0.4}, {x:-r*0.75, z:r*0.4},
    ];
  }
  function makeHairBang(opts){
    const o = Object.assign({ rootR:0.045, tipR:0.022, length:0.09 }, opts || {});
    // makePrism()のshapeは付け根側(y=0=scaleStart)の断面形そのものなので、
    // rootRで六角形を作り、tip/root比をscaleStart/scaleEndに反映する
    return makePrism({
      shape: makeHairBangShape(o.rootR),
      length: o.length,
      scaleStart: o.tipR/o.rootR,   // y=0側(呼び出し側で毛先=下に置く)を細く
      scaleEnd: 1.0,                 // y=length側(呼び出し側で付け根=上に置く)を太く
    });
  }

  /* =========================================================
     Face再設計フェーズ Phase B: Eye(Sclera/Pupil/Highlight)の低ポリ化

     旧EyeはいずれもTHREE.SphereGeometryだった(Scleraはscale.set(1,1.15,
     0.6)で縦長・偏平にしていたが、Geometry自体は球のまま)。Head/Hairが
     Loft/Plate/Prismで低ポリ化された後も、Eyeだけ滑らかな球が顔に貼り
     付いている印象を作っていた。

     既存のmakePlate()(src/render/lowpoly-primitives.js、自由な2D輪郭+
     薄いExtrudeGeometry。cape/ローブ等で実績あり)をそのまま使い、正多角形
     ではなく「縦にやや長い8点(Sclera)/6点(Pupil)/4点(Highlight)の輪郭」を
     thickness>0で薄く押し出す。新しいGeometry Systemは追加していない。

     重要: 見下ろしカメラで「瞳をZ方向に強く潰す(scale.z<0.5)と、ほぼ
     真横から見ることになり消えて見える」という過去の実験結果があり
     (旧実装のコメント参照、Pupil/Highlightはそれを避けるため潰さず
     球のままにしていた)、この閾値を踏まえてPupil/Highlightの厚みも
     Scleraと同じ安全な比率(半径の0.6倍)にしてある ―― 完全な0厚みの
     Planeにはしていない。 */
  /* CHARACTER-REBUILD-001 W4: 目の板(makePlate)の UV を、形の半径 rx・ry で 0〜1 に合わせる(中心 0.5)。
     ExtrudeGeometry の UV は形の x, y そのまま(単位 m)なので、絵の中心と板の中心を揃える */
  function eyeTexFit(geo, rx, ry){
    const uv = geo.attributes.uv; if(!uv) return;
    const pos = geo.attributes.position;
    for(let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * rx), 0.5 + pos.getY(i) / (2 * ry));
    uv.needsUpdate = true;
  }
  const _eyeTexCache = new Map();
  function eyeCanvasTex(key, draw){
    if(_eyeTexCache.has(key)) return _eyeTexCache.get(key);
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
    draw(c.getContext('2d'), S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    _eyeTexCache.set(key, t);
    return t;
  }
  const _eyeHex = (hex, k, add) => {
    const r = Math.min(255, Math.round(((hex >> 16) & 255) * k + (add || 0)));
    const g = Math.min(255, Math.round(((hex >> 8) & 255) * k + (add || 0)));
    const b = Math.min(255, Math.round((hex & 255) * k + (add || 0)));
    return `rgb(${r},${g},${b})`;
  };
  /* 瞳: 外の暗い輪 → 虹彩(上は暗く、下ほど明るい)→ 中心の瞳孔(暗い)→ 右下の小さな光の点。
     暗い瞳(焦げ茶 0x241a14 など)でも虹彩が読めるよう、下の明るさは足し算(add)で持ち上げる */
  function makeIrisTexture(hex){
    return eyeCanvasTex('iris|' + hex, (cx, S) => {
      const h = S / 2;
      cx.fillStyle = _eyeHex(hex, 0.55); cx.fillRect(0, 0, S, S);
      const lin = cx.createLinearGradient(0, 0, 0, S);
      lin.addColorStop(0.0, _eyeHex(hex, 0.62));
      lin.addColorStop(0.5, _eyeHex(hex, 1.0, 6));
      lin.addColorStop(1.0, _eyeHex(hex, 1.55, 46));
      cx.fillStyle = lin; cx.beginPath(); cx.arc(h, h, h * 0.86, 0, Math.PI * 2); cx.fill();
      const rad = cx.createRadialGradient(h, h * 1.04, 0, h, h * 1.04, h * 0.5);
      rad.addColorStop(0.0, _eyeHex(hex, 0.18)); rad.addColorStop(0.75, _eyeHex(hex, 0.22)); rad.addColorStop(1.0, 'rgba(0,0,0,0)');
      cx.fillStyle = rad; cx.beginPath(); cx.arc(h, h * 1.04, h * 0.5, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = 'rgba(255,255,255,0.85)';
      cx.beginPath(); cx.arc(h * 1.42, h * 1.40, h * 0.11, 0, Math.PI * 2); cx.fill();
    });
  }
  /* 白目: 上のまぶたの影(上の 3 割ほどを灰色へ)。下は元の色 */
  function makeScleraTexture(hex){
    return eyeCanvasTex('sclera|' + hex, (cx, S) => {
      cx.fillStyle = _eyeHex(hex, 1.0); cx.fillRect(0, 0, S, S);
      const g = cx.createLinearGradient(0, S, 0, 0);   // canvas の y は下向き。UV の v は上向き(flipY)
      g.addColorStop(0.0, _eyeHex(hex, 1.0)); g.addColorStop(0.62, _eyeHex(hex, 0.97));
      g.addColorStop(0.86, _eyeHex(hex, 0.80)); g.addColorStop(1.0, _eyeHex(hex, 0.66));
      cx.fillStyle = g; cx.fillRect(0, 0, S, S);
    });
  }

  function makeEyeOutline(n, rx, ry){
    const pts = [];
    for(let i=0;i<n;i++){
      const a = (i/n)*Math.PI*2;
      pts.push({x:Math.cos(a)*rx, y:Math.sin(a)*ry});
    }
    return pts;
  }
  // Sclera(白目): 8点、縦にやや長い(ry>rx)。halfDepthは中心から前面
  // までのZ距離(呼び出し側のscleraFrontZ計算と対応させるため、
  // thickness=halfDepth*2で渡す)
  /* n: 外周の点の数(CHARACTER-VIS-002 T-1。省略時は既定の点数。4職は角が目立たない点数を渡す。
     大きさ・縦横比は呼び出し側の値のまま) */
  function makeEyeSclera(rx, ry, halfDepth, n){
    return makePlate(makeEyeOutline(n || 8, rx, ry), { thickness: halfDepth*2 });
  }
  // Pupil(瞳): 6点、六角形に近い形。Scleraより小さい
  function makeEyePupil(r, halfDepth, n){
    return makePlate(makeEyeOutline(n || 6, r, r), { thickness: halfDepth*2 });
  }
  // Highlight(ハイライト): 4点の小さな菱形。Pupilよりさらに小さい
  function makeEyeHighlight(r, halfDepth, n){
    return makePlate(makeEyeOutline(n || 4, r, r), { thickness: halfDepth*2 });
  }

  /* Pauldron: rim (u=0) to the crown of the dome (u=1). One shared profile
     for both genders - the shoulder-armor read is a class/armor thing, not
     a body-shape thing, and B.upper already differs by gender for sizing.
     Lathed at very low segment count for a hard, hex-cut "armor plate"
     look, contrasting on purpose with the softer cloth/skin lathes
     elsewhere on the rig. */
  const PAULDRON_PROFILE = [[0.92,0.00],[1.00,0.16],[0.90,0.46],[0.64,0.74],[0.18,1.00]];

  /* Cuff profiles (bottom rim u=0 to top rim u=1) for the vambrace/greave
     bands added on top of the forearm/calf lathes - a raised lip at each
     rim with a shallow waist between, so they read as a fitted armour cuff
     rather than a slid-on napkin ring. Low segment count, same hex-cut
     language as PAULDRON_PROFILE. */
  const CUFF_PROFILE = [[0.90,0.00],[1.00,0.10],[0.94,0.50],[1.00,0.90],[0.90,1.00]];

  /* One table for everything the two builds differ by - proportions and the
     way they move. Motion is deliberately in here too: a build that is only
     a different set of radii still walks identically, and that reads as one
     model scaled rather than as two characters. */
  /* CHARACTER-VIS-001 T-2(第3版): 体格はキャラクター系列ごとの固定 BUILD。
     性別で選ばない(各キャラクターの性別はゲーム内で固定 ―― 章の固定
     キャスト CHAPTER_CAST)。上位職は系列の BUILD をそのまま使う
     (battleKnight→warrior / archmage→mage / hawkEye→archer / berserker→rogue)。
     影の旅人(wanderer)は独立の行 BUILD.wanderer(CHARACTER-VIS-002 T-0。値は剣士の写しで固定)。

     すべて絶対値(m)。相対倍率は持たない。構造上の派生値は buildPlayer 側で
     計算し、次の整合を checkBuild() が検査する:
       hipY - hipJointDrop = thighLen + calfLen     (hipJointDrop が無い行は 0)
       stature = hipY + height + headGap + headR   (頭頂)
       headGap > headR                              (首が見える)
       stanceW + thigh <= hipR * 1.10               (脚の付け根が骨盤に収まる)

     目的は「華奢で、横幅が狭く、縦にスッとしたシルエット」(DEC-T2-9)。
     旧 male/female の表(頭身 約3.4、肩の外幅 / 全高 0.43)からの置き換え。

     頭身(CHARACTER-VIS-002 T-1、DEC-036、CHARACTER-BODY-001 Phase 2 で 5.0 へ置き換え): 4職は 4.75 頭身だった。
       頭身の定義 = stature / (2 × headR)。stature は足の裏(y = 0)から頭頂
       (hipY + height + headGap + headR)までの体の高さで、被り物・髪の盛り上がり・
       武器は含まない。頭の高さは headR × 2(makeCharacterHead の height)
       作り方: 全高(stature)は T-2 第3版の値のまま。headR = stature / 9.5。
       頭の半径の増分 dr の 2 倍(頭が大きくなった分 + 首の見える長さを保つために
       headGap も dr だけ伸ばした分)を、脚 6 割(thighLen / calfLen を元の比で)・
       胴 4 割(height)で短くする。hairR は headR と同じ比で拡大。肩幅・腰・手足の
       太さ・動きの係数は変えない。影の旅人の行は変えない(5.0 頭身のまま、DEC-034)

     頭身(CHARACTER-BODY-001 Phase 2、Human Gate 2): 4職は 5.0 頭身・4 職共通の骨格の基準。
       上の 4.75 頭身の行は core/body-proportion.js の BODY_LEGACY_475 に残し、4 職の行は
       makeBodyStandardRow(職) の値の写し(tests/unit/body-proportion.test.js が一致を検査)。
       股関節のピボットを骨盤の中へ下ろす(hipJointDrop: ベルトから股関節までの下げ幅、身長 2.54 で 0.20)。
       骨盤の下端 = 見える股下(剣士 43%。他の職は旧の行での剣士との差を保つ)。身長・動きの係数は旧のまま。
       torsoDepthMul は胴の奥行きの倍率(幅 chest に対して)。影の旅人の行は変えない。

     height は胴(ベルト〜襟)、hipY はベルト線、headGap は胴上端〜頭の中心、
     upperLen / foreLen は上腕 / 前腕の長さ、pelvisH / pelvisDrop は骨盤の
     高さとベルト線から骨盤中心までの下げ幅。chest / shoulderOut / hipR /
     thigh / calf / upper / forearm / neck は各部の半幅(断面の基準値)。
     strideAmp 以降は動きの係数で、各キャラクターの固定性別の旧値を
     そのまま写している(歩き方は変えない ―― T-1 の範囲)。 */
  const BUILD = {
    // 剣士: 4人の中では一番しっかりした体格。ただし旧 male のゴツさは削る
    warrior: {
      stature:2.54, headR:0.254, hairR:0.2735, headGap:0.294,
      height:0.6648, hipY:1.3272, thighLen:0.5749, calfLen:0.5523,
      upperLen:0.4177, foreLen:0.3856,
      chest:0.24, shoulderOut:0.06, hipR:0.208, pelvisH:0.2489, pelvisDrop:0.1105,
      stanceW:0.11, thigh:0.1026, calf:0.0795, upper:0.0714, forearm:0.0592, neck:0.065,
      hipJointDrop:0.2, torsoDepthMul:1,
      strideAmp:1, armSwing:1, hipSway:0.55, shoulderRoll:1.15,
      bobAmp:1.05, kneeLift:1, idleShift:0.7
    },
    // 魔法使い: 肩・胴が最も細く、縦長
    mage: {
      stature:2.4, headR:0.24, hairR:0.2585, headGap:0.2778,
      height:0.6019, hipY:1.2803, thighLen:0.5566, calfLen:0.5347,
      upperLen:0.4024, foreLen:0.3715,
      chest:0.2, shoulderOut:0.045, hipR:0.1976, pelvisH:0.2352, pelvisDrop:0.1028,
      stanceW:0.095, thigh:0.0918, calf:0.07, upper:0.0592, forearm:0.051, neck:0.056,
      hipJointDrop:0.189, torsoDepthMul:1,
      strideAmp:0.93, armSwing:1.18, hipSway:1.45, shoulderRoll:0.8,
      bobAmp:0.92, kneeLift:1.12, idleShift:1.35
    },
    // 弓師: 細身で腕と脚がやや長め。肩は広げすぎない
    archer: {
      stature:2.4, headR:0.24, hairR:0.2585, headGap:0.2778,
      height:0.5719, hipY:1.3103, thighLen:0.5719, calfLen:0.5494,
      upperLen:0.4024, foreLen:0.3715,
      chest:0.21, shoulderOut:0.05, hipR:0.1976, pelvisH:0.2352, pelvisDrop:0.1028,
      stanceW:0.1, thigh:0.095, calf:0.0721, upper:0.0612, forearm:0.053, neck:0.056,
      hipJointDrop:0.189, torsoDepthMul:1,
      strideAmp:0.93, armSwing:1.18, hipSway:1.45, shoulderRoll:0.8,
      bobAmp:0.92, kneeLift:1.12, idleShift:1.35
    },
    // 盗賊: 小柄寄りの細身。肩幅が狭く身軽
    rogue: {
      stature:2.42, headR:0.242, hairR:0.2605, headGap:0.2801,
      height:0.6279, hipY:1.27, thighLen:0.5505, calfLen:0.5289,
      upperLen:0.3973, foreLen:0.3668,
      chest:0.215, shoulderOut:0.045, hipR:0.1924, pelvisH:0.2372, pelvisDrop:0.1039,
      stanceW:0.1, thigh:0.0918, calf:0.07, upper:0.0612, forearm:0.053, neck:0.058,
      hipJointDrop:0.1906, torsoDepthMul:1,
      strideAmp:1, armSwing:1, hipSway:0.55, shoulderRoll:1.15,
      bobAmp:1.05, kneeLift:1, idleShift:0.7
    },
    /* 影の旅人(CHARACTER-VIS-002 T-0): DEC-034 で完成した体格を固定する独立の行。
       値は剣士の行(2026-11-24 時点)の写しで、見た目は変わらない。以前は剣士の行を
       共有していた(buildPlayer のフォールバック、加入前の姿 buildRoadTravelerFigure は
       BUILD.warrior を直接参照)ため、CHARACTER-VIS-002 で剣士の頭身・体格を変えると
       影の旅人まで変わる構造だった。剣士の行を変えてもこの行は変えない
       (tests/unit/wanderer-visual-freeze.test.js が値を固定) */
    wanderer: {
      stature:2.54, headR:0.254, hairR:0.2735, headGap:0.29,
      height:0.796, hipY:1.20, thighLen:0.615, calfLen:0.585,
      upperLen:0.42, foreLen:0.40,
      chest:0.24, shoulderOut:0.060, hipR:0.20, pelvisH:0.30, pelvisDrop:0.27,
      stanceW:0.110, thigh:0.095, calf:0.075, upper:0.070, forearm:0.058, neck:0.065,
      strideAmp:1.00, armSwing:1.00, hipSway:0.55, shoulderRoll:1.15,
      bobAmp:1.05, kneeLift:1.00, idleShift:0.7
    }
  };


  /* =========================================================
     SILHOUETTE OUTLINES

     At low resolution a character in muted greens standing on muted green
     ground has no readable edge - the eye cannot find where one ends and the
     other begins. This draws an inverted hull around the important actors:
     a back-faced copy of each mesh, pushed out along its own normals, so only
     the part that falls outside the real silhouette is ever visible.

     Two shells, not one. The outer is dark and the inner is bright, and
     because back faces sit on the far side of the object, the smaller shell
     lands nearer the camera and therefore inside the larger one. The result
     is a bright rim wrapped in a dark contour, which reads against both pale
     and dark backgrounds - a single dark line disappears on a dark floor and
     a single bright one disappears on a bright one.

     Written as an explicit ShaderMaterial rather than by patching a stock
     material: the built-in shaders only carry a normal attribute when some
     other feature happens to need it, and depending on that is how you get a
     silhouette that quietly stops working after a version bump.
  ========================================================= */
  const OUTLINE_VS = [
    'uniform float uWidth;',
    'void main(){',
    '  vec3 p = position + normalize(normal) * uWidth;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
    '}'
  ].join('\n');
  const OUTLINE_FS = [
    'uniform vec3 uColor;',
    'void main(){ gl_FragColor = vec4(uColor, 1.0); }'
  ].join('\n');

  /* CHARACTER-REBUILD-001 W4(DEC-050): プレイヤーの暗い輪郭線は、殻を視線の奥へ少し下げる。法線方向へ広げた殻は、
     頬と髪の付け根・顎の下のような凹んだ所で自分の表面より手前に出て、顔の上に細い暗い線(しわ)を描いていた。
     奥へ下げた殻は凹みでは表面に隠れ、外周(背景・離れた部位の手前)では今までどおり見える */
  const OUTLINE_VS_PUSH = [
    'uniform float uWidth;',
    'uniform float uPush;',
    'void main(){',
    '  vec3 p = position + normalize(normal) * uWidth;',
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
    '  mv.xyz += normalize(mv.xyz) * uPush;',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');
  function makeOutlineMat(width, color, push){
    if(push) return new THREE.ShaderMaterial({
      uniforms: {uWidth:{value:width}, uPush:{value:push}, uColor:{value:new THREE.Color(color)}},
      vertexShader: OUTLINE_VS_PUSH,
      fragmentShader: OUTLINE_FS,
      side: THREE.BackSide,
      fog: false
    });
    return new THREE.ShaderMaterial({
      uniforms: {uWidth:{value:width}, uColor:{value:new THREE.Color(color)}},
      vertexShader: OUTLINE_VS,
      fragmentShader: OUTLINE_FS,
      side: THREE.BackSide,
      fog: false
    });
  }
  // shared, so the whole cast costs two materials rather than two per actor
  let _outlineDark = null, _outlineRim = null;
  function outlineMats(){
    if(!_outlineDark){
      _outlineDark = makeOutlineMat(0.032, 0x0d0a12);
      _outlineRim  = makeOutlineMat(0.014, 0xdcd0b0);
    }
    return [_outlineDark, _outlineRim];
  }
  /* VISUAL-REBUILD-001 VR-1(DEC-048 E-1 = A): 剣士の細い暗色の輪郭線。明るい縁取りの線(rim)は付けず、
     暗い線だけを既定(0.022 / ドット 0.032)より細く・服の暗い色に寄せる。敵・影の旅人・他の職は
     従来の共有 Material(_outlineDark / _outlineRim)のまま */
  const PLAYER_OUTLINE_WIDTH = { normal: 0.015, dot: 0.026 };
  const PLAYER_OUTLINE_PUSH = 0.03;   // 殻を視線の奥へ下げる量(m)。凹みで殻が表面から出る高さ(幅 0.015〜0.026)より大きく
  let _outlinePlayerDark = null;
  function playerOutlineDarkMat(){
    if(!_outlinePlayerDark) _outlinePlayerDark = makeOutlineMat(dotOn() ? PLAYER_OUTLINE_WIDTH.dot : PLAYER_OUTLINE_WIDTH.normal, 0x15111c, PLAYER_OUTLINE_PUSH);
    return _outlinePlayerDark;
  }

  /* rim=false gives just the dark contour, which is what the common mobs get:
     a second shell per mesh across a screen full of enemies is a lot of draw
     calls for an edge nobody is looking at that closely.

     opts.always: prototype flag (2026-08-31, "参考画像のようなキャラデザを
     今の方式で再現できるのか" request) - normally the dark contour only
     shows in dot mode (see refreshOutlines() below for why: at full
     resolution it was judged to look like a filter rather than linework).
     That judgement predates this rig's current level of per-part detail
     (straps/rivets/fur spikes/etc. each being their own separate mesh, and
     therefore their own separate outlined shell) and is worth re-checking
     rather than assuming it still holds - opts.always keeps the dark shell
     visible outside dot mode too, scoped to whichever caller opts in
     (currently just the mage class, to test on one character before any
     wider rollout). */
  function addOutline(root, opts){
    opts = opts || {};
    const [sharedDark, rim] = outlineMats();
    const dark = opts.dark === 'player' ? playerOutlineDarkMat() : sharedDark;
    const targets = [];
    root.traverse(n=>{
      if(!n.isMesh || n.userData.isOutline || n.userData.noOutline) return;
      if(opts.filter && !opts.filter(n)) return;
      targets.push(n);
    });
    const on = dotOn();
    if(_outlineRim) _outlineRim.uniforms.uWidth.value = on ? 0.014 : 0.008;
    if(_outlineDark) _outlineDark.uniforms.uWidth.value = on ? 0.032 : 0.022;
    targets.forEach(m=>{
      const shells = opts.rim === false ? [['dark', dark]] : [['dark', dark], ['rim', rim]];
      shells.forEach(([kind, mat])=>{
        const shell = new THREE.Mesh(m.geometry, mat);
        shell.userData.isOutline = true;
        shell.userData.outlineKind = kind;
        shell.userData.outlineAlways = !!opts.always;
        shell.castShadow = false;
        shell.receiveShadow = false;
        shell.visible = (kind === 'rim') || on || (opts.always && kind === 'dark');
        m.add(shell);
      });
    });
  }

  /* X-ray silhouette: a translucent yellow shell that only ever draws where
     something else (a wall, a door, a tree, terrain) is already nearer to
     the camera at that pixel - i.e. exactly the parts of this character an
     occluder is currently hiding. depthFunc GreaterDepth is the trick:
     normally the depth test keeps the *nearer* fragment (LessEqual), so a
     shell drawn behind a wall just fails the test and never shows.
     Flipping to "greater" inverts that - the shell only passes where the
     depth buffer already holds something CLOSER than it, which can only be
     true where an occluder is in front. Sharing the target's own geometry
     (like addOutline above) means this costs one extra draw call per
     targeted mesh, no new geometry. The shell never writes depth
     (depthWrite:false), so it can't disturb anything drawn after it.

     ---- なぜ以前は画面に出なかったか(STEP 3-B、実測ベース) ----

     旧実装は viewPos.z += 3.0(ビュー空間での平行移動)だった。原因は
     「深度の精度」ではなく、次の2つ:

     1. 画面位置がずれていた。
        ビュー空間での平行移動は透視除算を通ると x / y まで動かす。
        つまりシェルは本体を拡大・オフセットした別位置へ描かれていた。
        実測(色と不透明度を最大にして計測): 森を12フレーム歩いて
        10フレームは描画 0px、描かれた2フレームも足元の外側に
        22px / 457px という、本体と無関係な位置だった。

     2. バイアス量は「キャラクター自身の厚み」で決まる。
        このリグは帯・鋲・毛先まで1つずつ別メッシュで、それぞれが自前の
        シェルを持つ。あるパーツのシェルにとって「手前にある自分の別の
        パーツ」も立派な遮蔽物なので、バイアスが薄いと自己遮蔽だけで
        シルエット全面が塗り潰される。開けた場所(遮蔽なし)での描画量を
        バイアス別に実測すると:
            0.15 → 8933px   0.3 → 7321px   0.5 → 4981px
            0.8  → 2564px   1.2 →   76px   2.0 →    0px
        見下ろし53度・身長約1.8mだと自分の厚みはビュー深度にして約1.7で、
        この測定値とよく一致する。3.0 という旧値自体は的外れではなく、
        「入れ方」だけが間違っていた。

     side も DoubleSide から FrontSide へ変えてある。同じジオメトリの
     裏面は本体の表面より必ず奥にあるので、DoubleSide だと 2. の自己遮蔽を
     さらに悪化させる(裏面はどんな姿勢でも必ず条件を満たす)。

     正しいバイアスは「画面位置を一切変えず、深度だけをずらす」もの ――
     本体と同じ clip.xy / clip.w を使い、z だけをビュー空間で uShrink
     ぶん手前へ寄せた値から逆算して入れる(XRAY_VS 参照)。ワールド単位の
     一定量なので、near/far が 0.1/500 という 5000:1 の非線形な深度分布に
     対しても距離依存しない。

     副作用として「uShrink より手前にある遮蔽物」しか発火しない。
     カメラは自機から約10ユニット離れているので、実際に体を隠すほどの
     遮蔽物(木・樹冠・建物)は常にこれを満たす。ただし本作の壁は高さ 2.3 で、
     この見下ろし角では密着しないと足元しか隠さない ―― 壁で発火しないのは
     X-ray 側ではなくレベル側の寸法による(STEP 3-B レポート参照)。 */
  const XRAY_VS = [
    'uniform float uShrink;',
    'void main(){',
    // 本体とまったく同じ clip 座標をまず作る。画面位置はここから
    // x / y / w をそのまま持ち出すので、シェルは本体と1pxもずれない。
    '  vec4 viewPos = modelViewMatrix * vec4(position, 1.0);',
    '  vec4 clip = projectionMatrix * viewPos;',
    // 深度だけを「ビュー空間で uShrink ワールド単位ぶんカメラ側」へ寄せた
    // 値に差し替える。ビュー空間ではカメラは -Z を向いているので、z を
    // 増やす(負の値を0へ近づける)とカメラに近づく。near より手前へ
    // 突き抜けると除算が壊れるのでクランプしておく。
    '  float zb = min(viewPos.z + uShrink, -0.1001);',
    // バイアス後の clip.z / clip.w は、投影行列の z 行と w 行だけで出せる
    // ―― mat4 をもう一度掛ける必要はない。ソフトウェア描画の環境では
    // 頂点段の mat4 乗算がそのままCPU負荷になるため、ここを削っておく
    // (実測: 2回掛けていた版はヘッドレスのタイミング依存テストを
    //  落とすほど重かった)
    '  float bz = projectionMatrix[2][2] * zb + projectionMatrix[3][2];',
    '  float bw = projectionMatrix[2][3] * zb + projectionMatrix[3][3];',
    // 透視除算後に bz/bw の NDC z になるよう、本体の w に合わせて逆算した
    // z を入れる。x / y / w は本体のまま ―― これが「画面位置は同じ、
    // 深度だけ手前」を成立させている核心。旧実装は viewPos ごと平行移動して
    // gl_Position を作っていたため、透視除算で x / y まで動いていた。
    '  gl_Position = vec4(clip.xy, bz * clip.w / bw, clip.w);',
    '}'
  ].join('\n');
  const XRAY_FS = [
    'uniform vec3 uColor;',
    'uniform float uOpacity;',
    'void main(){ gl_FragColor = vec4(uColor, uOpacity); }'
  ].join('\n');
  // バイアス量(ワールド単位)。上のコメント 2. の実測表から、開けた場所で
  // 描画量が 0 になる最小値として 2.0 を採っている
  const XRAY_DEPTH_BIAS = 2.0;
  /* シェルの不透明度(STEP 3-C)。同一フレーム上で候補値を差し替えて実測した
     「遮蔽物の色からの持ち上がり量」:

       暗い樹冠 (9,26,7)        0.08 → (+14,+9,+1)    0.16 → (+33,+21,+3)
       明るい壁 (181,162,135)   0.08 → (+12,+4,-15)   0.16 → (+21,+8,-29)

     0.08 はどちらの背景でも「滲み」にしか見えず、プレイ中に見落とす。
     0.24 まで上げるとシルエットが塗り絵のように立ってしまい、本体の描画と
     competing になる(明るい壁の上で特に顕著)。0.16 は暗い背景でも明るい
     背景でも人型として読め、かつ「奥にいる」感じを保てる最小値だった。
     色は 0xffe066 のまま ―― 不透明度だけで両方の背景に対応できたため。 */
  const XRAY_OPACITY = 0.16;
  /* 自分だけは縁を光らせる(GXR-003-6)。壁・木の向こうや、透かした壁の網点の間でも、人の形がはっきり読める。
     面がカメラから逸れるほど濃くなるので、中は塗りつぶさない。敵は今までどおり平らな影 */
  const XRAY_RIM_VS = XRAY_VS.replace('uniform float uShrink;', 'uniform float uShrink;\nvarying vec3 vN;\nvarying vec3 vV;')
    .replace('  vec4 clip =', '  vN = normalMatrix * normal; vV = -viewPos.xyz;\n  vec4 clip =');
  const XRAY_RIM_FS = [
    'uniform vec3 uColor;', 'uniform float uOpacity;', 'uniform float uRim;', 'varying vec3 vN;', 'varying vec3 vV;',
    'void main(){',
    '  float r = 1.0 - abs(dot(normalize(vN), normalize(vV)));',
    '  gl_FragColor = vec4(uColor, uOpacity + uRim * r * r);',
    '}'
  ].join('\n');
  let _xrayRimMat = null;
  function xrayRimMat(){
    if(!_xrayRimMat){
      _xrayRimMat = xrayMat().clone();
      _xrayRimMat.vertexShader = XRAY_RIM_VS; _xrayRimMat.fragmentShader = XRAY_RIM_FS;
      _xrayRimMat.uniforms.uRim = {value:XRAY_RIM};
    }
    return _xrayRimMat;
  }
  /* 壁を透かして見せている間(on)は、隠れていない所にも縁の光を出す。抜いた壁の奥は暗く、人物が沈むため */
  const XRAY_RIM = 0.6, XRAY_RIM_CUT = 0.42;
  function setPlayerRimCut(on){
    const m = _xrayRimMat;
    if(!m || (m.depthFunc === THREE.AlwaysDepth) === on) return;
    m.depthFunc = on ? THREE.AlwaysDepth : THREE.GreaterDepth;
    m.uniforms.uOpacity.value = on ? 0 : XRAY_OPACITY; m.uniforms.uRim.value = on ? XRAY_RIM_CUT : XRAY_RIM;
  }
  let _xrayMat = null;
  function xrayMat(){
    if(!_xrayMat){
      _xrayMat = new THREE.ShaderMaterial({
        uniforms: {uShrink:{value:XRAY_DEPTH_BIAS}, uColor:{value:new THREE.Color(0xffe066)}, uOpacity:{value:XRAY_OPACITY}},
        vertexShader: XRAY_VS,
        fragmentShader: XRAY_FS,
        transparent: true,
        depthTest: true, depthFunc: THREE.GreaterDepth, depthWrite: false,
        // FrontSide が必須(上のコメント 1.)。DoubleSide にすると裏面が
        // 常に本体より奥に来て、遮蔽されていなくても必ず描画されてしまう
        side: THREE.FrontSide, fog: false,
      });
    }
    return _xrayMat;
  }
  function addXrayShell(root, opts){
    opts = opts || {};
    const mat = opts.rim ? xrayRimMat() : xrayMat();
    const targets = [];
    root.traverse(n=>{
      if(!n.isMesh || n.userData.isOutline || n.userData.isXray || n.userData.noOutline) return;
      if(opts.filter && !opts.filter(n)) return;
      targets.push(n);
    });
    targets.forEach(m=>{
      // userData.xrayGeometry: 壁越しの黄色い影だけ粗い形で描く(DEC-039 の頭: 細かい顔の形は影には要らない)
      const shell = new THREE.Mesh(m.userData.xrayGeometry || m.geometry, mat);
      shell.userData.isXray = true; shell.renderOrder = -0.03;   // 透ける敵の影(-0.02 / -0.01)より先
      shell.castShadow = false;
      shell.receiveShadow = false;
      m.add(shell);
    });
  }

  /* The dark contour is normally a dot-mode device: at full resolution a
     hard black line around everything looks like a filter. The bright rim
     earns its place either way - it is what lifts a character off ground
     of the same tone - so it stays on, just narrower when the pixels are
     small enough to show it honestly. A shell built with addOutline's
     opts.always stays visible regardless of dot mode - see addOutline(). */
  function refreshOutlines(){
    const on = dotOn();
    if(_outlineRim) _outlineRim.uniforms.uWidth.value = on ? 0.014 : 0.008;
    if(_outlineDark) _outlineDark.uniforms.uWidth.value = on ? 0.032 : 0.022;
    if(_outlinePlayerDark) _outlinePlayerDark.uniforms.uWidth.value = on ? PLAYER_OUTLINE_WIDTH.dot : PLAYER_OUTLINE_WIDTH.normal;
    scene.traverse(n=>{
      const k = n.userData && n.userData.outlineKind;
      if(!k) return;
      n.visible = (k === 'rim') ? true : (on || n.userData.outlineAlways);
    });
  }

  /* =========================================================
     COMBAT CHOREOGRAPHY

     Every attack used to run one shared three-phase arc with the class name
     swapped in, which is why the greatsword read as a flat plank being
     slapped against the air square-on. Each move is now an explicit keyframe
     clip: waist, both shoulders, both elbows, both hips and knees, the
     weapon's own orientation, and which hand is carrying it.

     Angle conventions, all in the character's own frame (+Z forward, +Y up,
     +X to the character's right):
       shoulder/hip .x  negative swings the limb forward, positive backward
       shoulder    .z   positive swings the LEFT arm inward, the RIGHT arm out
       elbow       .x   negative folds the forearm up in front
       weapon      the weapon's local +Y is the blade / shaft / bow's upper limb
  ========================================================= */

  // resting stance per class - used both to build the character and as the
  // first and last keyframe of every clip, so moves always land back home
  const STANCE = {
    warrior: {            // greatsword shouldered, blade slung back over the right
      // CHARACTER-POSE-001 再設計(体全体): 上体を前へ丸め(x 0.03 → 0.18、参照の重量武器の構えの前傾)、大剣の重さを腰で受ける
      // CHARACTER-MOTION-REBUILD-002: 前傾を 0.18 → 0.12(胸を起こし、大剣を肩・胴・腰で支える堂々とした構え。重さは腰の前の低い刃で見せる)
      waist:[0.12,-0.14,0.02],
      // Phase 10 Priority 1-A: 両手持ち構えでUpper Arm(円柱)がTorsoの
      // シルエットへ深く重なって見える問題(実機QAで確認)への対処。
      // grip:'BOTH'自体・武器のサイズ/Geometry・Torso幅は変更しない。
      // shL.z(左肩の内向き回転)を0.66→0.56、shR.z(右肩の内向き回転、
      // 負値ほど内側)を-0.22→-0.14へそれぞれ弱め、両腕が胸中心へ
      // 寄り切る量を減らした。shL.x/shR.xをわずかに前方(負方向)へ
      // 振り、握り位置を胸面よりも少し前方へ逃がしている。elL/elRも
      // 深すぎる折り畳みを少し緩め、Forearmが胸内部へ埋まる量を減らした
      // ―― いずれも「両手で大剣を構えている」という読み取りを保った
      // ままの最小限の調整(Shoulder Pivot Positionは変更していない)
      // CHARACTER-POSE-001 P3R(DEC-045、W-A3 中段): 両手を大剣の柄の上へ、刃の軸に沿って
      // 並べる(柄は両手の中を通る)。切っ先は前・上・やや右 ―― 見下ろしでも攻撃の方向が分かる。
      // 肩・肘は手の位置から解き、溜め(basic の 2 つ目のキーフレーム)へのひねりが小さい向きを選んだ。
      // 旧値(Phase 10 の両手持ち)は上位職の構え(STANCE_UPPER)に残している。
      // 左肩(案 f、Human 承認 2026-12-01): 手の位置を保ったまま、肘の向きだけを肩→手の線の周りに −0.15 rad
      // 回した値(元は [-0.403, 1.130, 0.158])。Combat Idle の揺れの 1 周期(40 フレーム)で左の前腕が
      // パーカーの胸の面に入らない、最も小さい回し方の一つ(−0.10 でも入らないが、余裕を見た)
      // 再設計(参照: 重量武器の戦闘の動画): 胸の前で縦に立てる中段をやめ、腰の前・やや右で柄を両手で持つ
      // 下段(切っ先は前・下・右)。重さが体の輪郭の外・低い位置に出て、両肘は体の外へ開く。
      // 右手が鍔の側(上)、左手が柄頭の側(下)。肩・肘は手の目標(腰の座標系の柄の中心 (0.10, 0.14, 0.38))から解き、
      // 肘は体の横で締める向き(左 = 外・後ろ、右 = 後ろ)を選んだ。逆袈裟(basic2)の始めの形へ構えから入る時の
      // 肩の回転が P3R の W-A3 より小さい(左 80° / 右 79°、W-A3 は 84° / 85°)
      // P3R の W-A3 の値: shL:[-0.449, 1.253, 0.117], elL:-1.207, shR:[-0.050,-0.331,-0.123], elR:-1.564,
      // wep:[0.299,0.618,0.727,0.954,-0.193,-0.228]
      // 刃の向き(0.60, −0.30, 0.74): 後ろ上からのゲームのカメラでも切っ先が体の輪郭の外(右)に出る開き
      shL:[-0.377, 1.163, 0.016], elL:-1.290,
      shR:[-0.140,-0.282,-0.103], elR:-1.276,
      wep:[0.601,-0.300,0.741,0.189,0.954,0.233],
      // 再設計: 左足を前・右足を後ろへ開き(前後差)、両脚を外へ(hipLz / hipRz = 股関節の開き)、
      // 腰を落とす(drop。足は接地 IK で地面に着いたまま膝が曲がる)。低く安定した構え
      // CHARACTER-MOTION-REBUILD-002: 膝 0.22 / 0.30 → 0.12 / 0.17、腰の落とし 0.07 → 0.03。盗賊と同じ高さの中腰(骨盤 / 脚 0.93)に
      // 見えていたのを、足幅と前後差で安定させた中〜やや高めの重心へ。踏み込み・攻撃のキーフレームの沈み(drop)は今のまま
      hipL:-0.16, hipR:0.16, kneeL:0.12, kneeR:0.17, hipLz:-0.12, hipRz:0.12, drop:0.03,
      grip:'BOTH', armSwing:0.22, tip:1.55
    },
    rogue: {              // low knife guard, point forward, off hand raised
      // 再設計: 前傾を強め(x 0.05 → 0.14)、左肩を前へひねる(y 0.14 → 0.30)。受けの左手を前に出す半身
      waist:[0.14, 0.30, 0],
      // CHARACTER-POSE-001 P3R(DEC-045、R-A4 高低): 左の短剣は胸の前で受け、右の短剣は腰の前で
      // 攻撃に備える(左右の高さを変え、両手を胸の中心に集めない)。どちらも逆手。
      // wep = 右(主武器): 刃は手から下・後ろ。wepL = 左(もう一方): 刃を前腕に沿わせて後ろ・下・外。
      // 旧値は上位職の構え(STANCE_UPPER)に残している
      // 再設計: 両手を体の中心から外へ(左 = 胸の高さで外・前、右 = 腰の高さで外)。左右の役割を正面から読めるように
      shL:[-0.076, 0.336,-0.391], elL:-2.154,
      shR:[ 0.349,-0.315, 0.356], elR:-1.585,
      wep:[0.000,-0.800,-0.600,1.000,0.000,0.000],
      wepL:[-0.400,-0.550,-0.733,0.900,-0.250,-0.300],
      // 再設計: 左足を前・右足を後ろ(つま先寄りの軽い前後差)、脚を少し開き、腰を低く。すぐ動ける重心
      hipL:-0.20, hipR:0.24, kneeL:0.20, kneeR:0.26, hipLz:-0.07, hipRz:0.07, drop:0.05,
      grip:'R', armSwing:0.62, tip:0.45
    },
    mage: {               // staff carried at the right side, free hand ready
      waist:[0.01, 0.04, 0],
      shL:[-0.62, 0.06, 0.34], elL:-0.90,
      shR:[-0.12, 0.00,-0.10], elR:-0.34,
      wep:[0.100,0.994,0.050,-0.005,-0.050,0.999],
      hipL:0.03, hipR:-0.03, kneeL:0.06, kneeR:0.06,
      grip:'R', armSwing:0.85, tip:0.46
    },
    archer: {             // bladed stance, bow lowered and ready in the left hand
      waist:[0.02, 0.40, 0],
      shL:[-0.62,-0.10, 0.32], elL:-0.70,
      shR:[-0.10, 0.05,-0.35], elR:-0.75,
      // canted down and out; aimWorld keeps the shot line running down the
      // facing no matter how far the torso is turned under it
      wep:[0.340,0.940,0.000, 0.000,0.000,-1.000],
      // CHARACTER-MOTION-REBUILD-002: 膝 0.10 / 0.08 → 0.07 / 0.05(射撃の構えは脚で溜めず、骨盤・肩の向きで作る)
      hipL:0.06, hipR:-0.12, kneeL:0.07, kneeR:0.05,
      grip:'L', aimWorld:true, armSwing:0.65, tip:0.34, draw:0.0, trail:false
    }
  };

  /* 上位職(戦騎士・バーサーカー)の構え(CHARACTER-POSE-001 P3R、DEC-045)。
     剣士・盗賊の構えを W-A3 / R-A4 へ変えたが、上位職への展開は基本職の完成後なので、
     上位職は P3R の前の腕・武器の値のまま。腕と武器以外(腰・脚・握り・armSwing 等)は
     基本職の構えと同じ。activeStance() が state.job を見てこちらを返し、攻撃のクリップも
     最初と最後のフレームをこの値へ戻した複製(CLIPS_UPPER)を引く。wepL は持たない */
  const STANCE_UPPER_ARMS = {
    warrior: { shL:[-0.34, 0.12, 0.56], elL:-1.82, shR:[ 0.22,-0.06,-0.14], elR:-2.16,
               wep:[0.340,0.740,-0.580,-0.479,0.667,0.570],
               // 再設計の体(腰・脚・腰の落とし)も上位職は従来の値
               // CHARACTER-MOTION-REBUILD-002(戦騎士): 足幅を開いて(hipLz / hipRz)支持脚で安定させ、鎧の重さを少しの前傾と沈みで
               waist:[0.06,-0.14,0.02], hipL:0.05, hipR:-0.05, kneeL:0.07, kneeR:0.07, hipLz:-0.09, hipRz:0.09, drop:0 },
    rogue:   { shL:[-0.78, 0.10, 0.46], elL:-1.35, shR:[-0.52,-0.08,-0.34], elR:-1.00,
               wep:[0.120,0.281,0.952,-0.035,0.960,-0.278],
               waist:[0.05, 0.14, 0], hipL:0.09, hipR:-0.11, kneeL:0.14, kneeR:0.10, hipLz:0, hipRz:0, drop:0 },
  };
  const STANCE_UPPER = {};
  Object.keys(STANCE_UPPER_ARMS).forEach(k=>{
    const o = Object.assign({}, STANCE[k], STANCE_UPPER_ARMS[k]);
    delete o.wepL;
    STANCE_UPPER[k] = o;
  });

  // where the weapon's origin sits relative to the hand carrying it
  // Phase 10 Priority 1-A: warriorのZを0.02→0.07へ(武器の握り位置を胸面
  // からわずかに前方へ)。武器はhandL/handRの実座標から毎フレーム
  // 再計算される(updateGrip())ため、この値だけではArm自体の位置/
  // 貫通は変わらない ―― STANCE.warrior側のshL/shR/elL/elR調整(上記)が
  // Arm/Torso Intersectionの本体の対処、これは武器の見え方をその新しい
  // 腕の構えに合わせて微調整するだけ
  const GRIP_OFFSET = {
    warrior:[0, 0.02, 0.07], rogue:[0, 0.02, 0.03],
    mage:[0,-0.06, 0.02],    archer:[0, 0.02, 0.03]
  };

  /* ---- サブ武器専用の構え ----
     STANCEはクラスごとの初期武器を前提にしていたため、槍やボウガンの
     ような性質の違う武器を装備しても持ち方(構え)が変わらず、
     大剣の型のまま槍を担いだような違和感があった。
     weaponType(alt)ごとに個別の構えを用意し、activeStance() で
     どちらを使うか解決する。 */
  const STANCE_ALT = {
    spear: {              // 槍: 両手で斜め前に構える、大剣の「担ぐ」型とは別物
      waist:[0.02, 0.02, 0.01],
      shL:[-0.50, 0.10, 0.30], elL:-1.10,
      shR:[-0.30,-0.05,-0.15], elR:-1.40,
      wep:[0.060,0.180,0.982,-0.070,0.980,-0.185],
      hipL:0.04, hipR:-0.04, kneeL:0.06, kneeR:0.06,
      grip:'BOTH', armSwing:0.30, tip:1.30
    },
    katana: {              // 刀: 腰だめに構え、いつでも抜ける片手持ち
      waist:[0.04, 0.10, 0],
      shL:[-0.68, 0.08, 0.40], elL:-1.20,
      shR:[-0.30,-0.05,-0.20], elR:-0.60,
      wep:[0.560,0.680,-0.470,-0.520,0.760,0.390],
      hipL:0.08, hipR:-0.09, kneeL:0.12, kneeR:0.09,
      grip:'BOTH', armSwing:0.40, tip:0.85
    },
    spellblade: {          // 魔法の剣: 片手剣を前方低めに構える(杖の「掲げる」構えとは別物)
      waist:[0.02, 0.03, 0],
      shL:[-0.30, 0.05, 0.15], elL:-0.60,
      shR:[-0.55,-0.05,-0.30], elR:-0.55,
      wep:[0.020,0.319,0.947,0.063,0.945,-0.320],
      hipL:0.04, hipR:-0.04, kneeL:0.06, kneeR:0.06,
      grip:'R', armSwing:0.55, tip:0.70
    },
    crossbow: {            // ボウガン: 両手で抱え込むように構える(小弓の片手持ちとは別物)
      waist:[0.01, 0.06, 0],
      shL:[-0.55,-0.05, 0.20], elL:-1.00,
      shR:[-0.35, 0.05,-0.15], elR:-0.85,
      wep:[0.000,1.000,0.000, 0.000,0.000,-1.000],
      hipL:0.04, hipR:-0.05, kneeL:0.07, kneeR:0.06,
      grip:'BOTH', aimWorld:true, armSwing:0.30, tip:0.55, draw:0.0, trail:false
    }
  };
  /* モーションの鍵(WANDERER-RENEWAL-001、AD-005)。構え・休め・握り・収納・クリップの
     表を引くキー。影の旅人は kit(基礎職キー 'warrior')を装備・配色・セーブのために
     持ったまま、動きだけは自分の表(STANCE.wanderer / CLIPS.wanderer、
     17-wanderer-style.js)を引く。charKey を持たない 4 人と上位職は今までどおり
     classDef.key がそのまま返る(core/wanderer-style.js の wandererRigKey) */
  function rigKeyOf(cdef){
    return cdef ? wandererRigKey(cdef.key, cdef.charKey) : 'warrior';
  }
  // usingAlt が true かつ、そのクラスのサブ武器に専用の構えが用意されて
  // いればそれを返す。無ければ従来通りクラスの基本構え(STANCE)を返す
  // jobKey: 上位職(state.job)。剣士・盗賊の上位職は STANCE_UPPER(P3R の前の腕)を返す
  function activeStance(clsKey, usingAlt, jobKey = state.job){
    if(usingAlt){
      const wt = WEAPON_TYPES[clsKey];
      const altKey = wt && wt.alt && wt.alt.key;
      if(altKey && STANCE_ALT[altKey]) return STANCE_ALT[altKey];
    }
    if(jobKey && STANCE_UPPER[clsKey]) return motionNextStance(STANCE_UPPER[clsKey], jobKey);
    if(clsKey === 'wanderer') return motionNextStance(STANCE.wanderer, jobKey);   // 新しい姿の間だけ、足の前後を層に合わせる
    return STANCE[clsKey] || STANCE.warrior;
  }

  /* =========================================================
     EXPLORATION / SOCIAL IDLE ―― 武器を構えていないときの立ち姿

     調査で分かったのは「非戦闘の立ち姿が弱い」ではなく、**存在しない**
     ということだった。buildPlayer() は腕の基準姿勢 armLBase/armRBase/
     elbowLBase を activeStance()(= 戦闘の構え)から複製しており、
     updateLocomotion は停止中 swing=0 になるので腕・肘・脚・膝へ書く値が
     すべてその基準姿勢そのものになる ―― 酒場でも探索でも、キャラクターは
     戦闘の構えのまま1ミリも動かずに立っていた。動いていたのは呼吸・
     全身の上下(bob)・腰のごく小さな傾き/横移動だけで、腕と武器は完全に固定。

     STANCE_RELAXED はその欠けていた「休め」の姿勢。STANCE の同じ形で
     書いてあり、書いていないフィールド(grip / armSwing / tip / aimWorld /
     draw / trail)はクラスの構えから引き継ぐ。

     ■ 武器収納基盤の導入で変わったこと(2026-09)
     以前ここには「剣士だけ大剣を肩に担いだまま脱力する」という型が
     書いてあり、その理由は「大剣は tip=1.55m あるので切っ先を下へ
     向けると床を突き抜ける」だった。担ぐのは**収納機構が無かったこと
     による構造上の結果**であって、狙った絵ではない。

     WEAPON_SOCKET(下記)で武器を背中・腰へ移せるようになったので、
     剣士・戦騎士は「背中に背負って両手を自由にする」型へ差し替えた ――
     床の貫通は、武器が手から離れる以上そもそも起きない。
     弓師・鷹の目も同じく背中へ。盗賊・バーサーカーは左右の腰へ。

     ■ 魔法使い・魔導士だけ wep を書く理由が変わった
     以前ここが wep を書かなかったのは、projectileOrigin() が
     P.weaponTip / P.weapon のワールド座標を読むため「非戦闘で武器の
     向きを変えると初弾の発射位置が動く」ことを避けたかったから。

     今は canAttack()(core/weapon-state.js)が、武器が手に収まる前の
     発射をそもそも通さない ―― 非戦闘の向きから弾が出る経路が無い。
     そのうえで杖は唯一「収納しない」武器なので、非戦闘の見た目の差を
     出す手段が wep しか無い(前回監査で実測した dWEP 0.0° の正体が
     ここ)。杖だけは非戦闘用の向きを起こしてある。
  ========================================================= */
  /* CHARACTER-POSE-001 P1(Human 承認 2026-11-30): 腕の休め姿勢の再設計。
     旧は肩の開き z が内向き(左 +0.20〜0.24 / 右 −0.18〜−0.24 = 鉛直から内へ 10〜14°)で、肘の曲げ・前への回しと合わせて
     両手が股の前で合わさり、肘も胴・衣装の輪郭の中に入っていた(.ai/reports/CHARACTER-POSE-001-analysis.md)。
     新しい形は「肘を外へ逃がし、手は太腿の横に戻す」:
       ・開き z をわずかに外へ(剣士 9.7°・盗賊 左 6.9° / 右 4.6°・魔法使いの左 9.2°・弓師 左 7.4° / 右 6.9°)
       ・肩のひねり y を外へ回して肘の曲がる向きを外前へ(上腕は外、前腕は太腿の横へ戻る)
       ・肘の曲げは 15〜18°、肩の前後 x はほぼ 0〜わずかに後ろ(−0.02〜+0.08。手が体の前へ出ない)
     腕を横へ広げるだけにしない(開きだけを足すと、肩から一直線に開いた案山子になる)。目標: 衣装を着た正面で、肘が輪郭の
     2cm 以上外・手が 1cm 以上外(tests/arm-relaxed-pose.spec.js)。腰・膝(片足重心)・呼吸の揺れ・武器(wep)は変えない */
  const STANCE_RELAXED = {
    warrior: {            // 大剣は背中。両手を空けて、力の抜けた自然な立ち姿
      waist:[0.01,-0.05, 0.01],
      shL:[0.06, 0.40,-0.17], elL:-0.30,
      shR:[0.06,-0.40, 0.17], elR:-0.30,
      hipL:0.03, hipR:-0.03, kneeL:0.12, kneeR:0.05
    },
    rogue: {              // 双剣は左右の腰。両手を空け、片足へ体重を預ける。腕はコンパクトに、手は腰の短剣のすぐ前
      waist:[0.03, 0.09, 0.01],
      shL:[0.04, 0.10,-0.12], elL:-0.30,
      shR:[0.02,-0.20, 0.08], elR:-0.32,
      hipL:0.10, hipR:-0.04, kneeL:0.16, kneeR:0.05
    },
    mage: {               // 杖は収納しない。片手で軽く持ち、杖先を下へ向ける。空いた左手は体の横で柔らかく
      waist:[0.00, 0.03, 0],
      shL:[0.05, 0.30,-0.16], elL:-0.28,
      shR:[-0.05, 0.00,-0.08], elR:-0.24,      // 杖の右手は今の位置と握りのまま(P1 の例外)
      wep:[0.120,-0.960,0.250, -0.980,-0.140,0.140],
      hipL:0.04, hipR:-0.02, kneeL:0.09, kneeR:0.04
    },
    archer: {             // 弓は背中。半身を解き、両手を下ろす(手は太腿の横)
      waist:[0.01, 0.20, 0],
      shL:[0.06, 0.10,-0.13], elL:-0.26,
      shR:[0.00,-0.40, 0.12], elR:-0.30,
      hipL:0.05, hipR:-0.07, kneeL:0.10, kneeR:0.05
    }
  };

  /* 上位職の上書き。基礎職の休め姿勢へ部分的にかぶせるだけなので、
     8職ぶんキーを足していける(Combat Idle 側の JOB_IDLE_MUL と同じ作法)。
     ここで表現するのは「戦っていないときのその人物の癖」であって、
     戦闘の構えの強弱ではない。 */
  const JOB_RELAXED_STANCE = {
    // 戦騎士: 騎士らしく直立。重心をほとんど崩さない
    battleKnight: { waist:[0.01,-0.05, 0.00],
                    hipL:0.02, hipR:-0.02, kneeL:0.07, kneeR:0.05,
                    /* P1: 剣士のパーカーの上に上着を重ねて輪郭が広いので、肘をもう少し外へ(13°)。騎士らしく肘を張る */
                    shL:[0.08, 0.50,-0.23], elL:-0.30, shR:[0.08,-0.50, 0.23], elR:-0.30 },
    // バーサーカー: 足を広く、肩を落として腕をぶら下げる
    /* P1: 旧は肩 z が内へ 0.30 / 0.26(4 職で最も内向き)で、腕が胴の前に貼り付いていた。肩を落としてぶら下げる癖は、
       肩の前後(前へ少し)・肘をほとんど伸ばす形で残し、開きは外へ。
       右は腰のひねり(盗賊の休め waist y 0.09 + 前傾)で胴の右側が前・外へ出るので、肩を外へ大きくひねって(34°)
       肘を外へ逃がし、前腕は太腿の横へ戻す(開きだけで肘を出すと、手が 10cm 以上横へ離れる) */
    berserker:    { shL:[-0.02, 0.10,-0.13], elL:-0.22, shR:[-0.02,-0.60, 0.17], elR:-0.26,
                    hipL:0.13, hipR:-0.09, kneeL:0.18, kneeR:0.12 },
    /* 魔導士: 杖を身体の横で支える。魔法使いより端正・儀式的で、
       杖もより立てて持つ(魔法使いは杖先を大きく下げる)。 */
    /* P1: 左手は旧の内向き(z 0.24・肘 29°)から、魔法使いと同じく体の横へ。魔導士は肘を少し深く(儀式的な端正さ) */
    archmage:     { waist:[0.00, 0.02, 0], shL:[0.04, 0.30,-0.17], elL:-0.34,
                    wep:[0.060,-0.985,0.160, -0.995,-0.070,0.070] },
    // 鷹の目: 立ったまま遠くを見ている。足元は動かさない
    hawkEye:      { waist:[0.01, 0.16, 0],
                    hipL:0.04, hipR:-0.05, kneeL:0.08, kneeR:0.05 }
  };

  /* =========================================================
     WEAPON SOCKET ―― 非戦闘時に武器が収まる場所

     ■ 付け替え(reparent)ではなく「参照点の補間」
     武器(P.weapon)は waist の直接の子で、updateGrip() が毎フレーム
     握り手のワールド座標から腰ローカル座標を作り直して書き込んでいる。
     つまり three.js の親子関係は既に「位置の導出」に使われていない ――
     収納のために親を torso へ付け替えても、得られるものが無い。

     逆に失うものは具体的にある:
       ・aimWeapon() は武器の姿勢を**腰フレームの値として**書く。弓
         (aimWorld)に至っては waist の回転の逆を掛けている
       ・持ち替え(rebuildWeapon)は waist 直下を前提に position.y -= HIP_Y
         の補正を持つ
       ・付け替えは1フレームでワープする。0.26秒かけて移す設計と噛み合わない

     そこでソケットは「親」ではなく**位置と向きの導出元**として持つ。
     updateGrip() が HandGrip 側とソケット側の2点を出し、weaponBlend
     (core/weapon-state.js)で混ぜる。向きも同じ係数で混ぜるが、
     aimWeapon() は受け取った6値を内部で再直交化するので、補間で
     歪んだ基底がそのまま渡っても破綻しない。

     ■ 座標系
     node は位置の基準にするリグのノード名。そのワールド座標を
     waist.worldToLocal() で腰ローカルへ落とし、off を足したところが
     握りの位置になる(HandGrip の gripOff と全く同じ扱い)。
     off は腰ローカル: +x が右、+y が上(0 = ベルト線)、+z が前。

     wep は [刃の軸xyz, 刃の平xyz] で、STANCE の wep と同じ意味。

     ■ 杖(mage / archmage)にソケットが無い理由
     仕様上、杖は収納しない。ソケットが無い職は weaponBlend が
     位置に効かず(HandGrip のまま)、非戦闘の見た目の差は
     STANCE_RELAXED 側の wep が担う。
  ========================================================= */
  const WEAPON_SOCKET = {
    /* 大剣を背中へ斜めに背負う。握りは右腰の後ろ、刃は左肩の上へ抜ける。
       切っ先は腰ローカル y≈1.38(ワールド約2.48m)で、頭頂(約2.9m)より
       下に収まる ―― 床へ刺さらないのは、そもそも手から離れているため。 */
    /* CHARACTER-VIS-001 T-4(Human: 「背中の剣の向きが逆、刃が上を向いている」):
       握りを右肩の後ろ(柄が肩の上に出る)、刃を下 = 左腰の方へ向ける。
       旧: off [0.14,-0.42,-0.26] / wep [-0.420,0.900,-0.120, -0.900,-0.420,0.000]
       (握りが右腰の後ろ、刃が左肩の上へ)。武器の形状・攻撃中の位置は不変 */
    /* CHARACTER-BODY-001 Phase 2-D: 背中の収納は胴の中心からの相対値なので、5.0 頭身で胴が短くなると肩・頭へ
       近づく(戦騎士の柄が髪の殻へ入った)。肩との位置関係を旧と同じにするよう y を「胴の中心〜肩」の差だけ下げる
       (剣士・戦騎士 0.048、弓師・鷹の目 0.051 = 旧の行と新しい行の height × (0.90 - 0.50) の差)。x / z / 向きは変えない */
    warrior: {
      main: {node:'torso', off:[ 0.15, 0.252,-0.26],
             wep:[-0.420,-0.900,-0.050,  0.900,-0.420, 0.000]},
    },
    /* 戦騎士: 同じ大剣(×1.32)を、剣士より立てて背負う。騎士らしく
       斜めに流さない ―― 長いぶん、寝かせると切っ先が後ろへ出すぎる。 */
    /* T-4: 剣士と同じ理由で上下を逆に(握りが右肩の後ろ、刃が下)。大剣が剣士より
       長い(×1.32)ため、握りを少し高く・刃を少し寝かせて切っ先を床から離す
       (weapon-stow.spec の「切っ先が床を突き抜けない」)。
       旧: off [0.12,-0.46,-0.26] / wep [-0.260,0.955,-0.140, -0.955,-0.260,0.000] */
    battleKnight: {
      main: {node:'torso', off:[ 0.12, 0.372,-0.26],
             wep:[-0.450,-0.890,-0.050,  0.890,-0.450, 0.000]},
    },
    /* 双剣を左右の腰へ。主武器が右、オフハンドが左。
       切っ先は腰ローカル y≈-0.52(ワールド約0.58m)で床に届かない。 */
    /* CHARACTER-VIS-001 T-2: 細身化で骨盤の半幅が 0.2915 → 0.2035(盗賊の
       BUILD)になり、旧 x ±0.26 では短剣が腰から外へ浮いた(V-1 の正面で確認)。
       骨盤の表面との位置関係(表面の 0.0315 内側)を保つよう x だけ補正。
       旧値: ±0.26。武器・向き(wep)・y / z は変えない */
    /* CHARACTER-BODY-001 Phase 2-D: 5.0 頭身で骨盤の半幅が 0.2035 → 0.2116(BUILD.rogue.hipR × 1.10)。
       同じ関係(表面の 0.0315 内側)を保つよう x だけ ±0.172 → ±0.180 */
    rogue: {
      main: {node:'waist', off:[ 0.180,-0.10,-0.04],
             wep:[ 0.100,-0.940,-0.320,  0.000,-0.320, 0.940]},
      off:  {node:'waist', off:[-0.180,-0.10,-0.04],
             wep:[-0.100,-0.940,-0.320,  0.000, 0.320,-0.940]},
    },
    /* バーサーカー: 同じ双剣(×1.32)。盗賊より外へ開き、角度も荒い ――
       「きちんと鞘へ収めた」ではなく「腰へ引っ掛けてある」読み。 */
    /* T-2: 盗賊と同じ理由で x だけ補正。「盗賊より外へ開く」関係(骨盤の
       表面の 0.0185 外側)は保つ。旧値: ±0.31。CHARACTER-BODY-001 Phase 2-D: 骨盤の半幅 0.2116 に合わせ ±0.222 → ±0.230 */
    berserker: {
      main: {node:'waist', off:[ 0.230,-0.06,-0.09],
             wep:[ 0.260,-0.880,-0.400,  0.000,-0.414, 0.910]},
      off:  {node:'waist', off:[-0.230,-0.06,-0.09],
             wep:[-0.260,-0.880,-0.400,  0.000, 0.414,-0.910]},
    },
    /* 小弓を背中へ斜めに。弓幹は左下から右上へ流れ、弓の面は背中に沿う。 */
    archer: {
      main: {node:'torso', off:[-0.10,-0.151,-0.27],
             wep:[ 0.520, 0.840,-0.160, -0.840, 0.520, 0.000]},
    },
    /* 鷹の目: 大弓(×1.32)。長いぶん立てて背負う。 */
    hawkEye: {
      main: {node:'torso', off:[-0.09,-0.191,-0.27],
             wep:[ 0.420, 0.900,-0.140, -0.900, 0.420, 0.000]},
    },
  };

  /* 職 → ソケット。上位職のキーが優先、無ければ基礎職。
     どちらも無ければ null = その武器は収納しない(杖)。 */
  function weaponSocketFor(classKey, jobKey){
    return WEAPON_SOCKET[jobKey] || WEAPON_SOCKET[classKey] || null;
  }

  /* サブ武器(槍・刀・魔法剣・ボウガン)には休めの型を書いていない。
     そこだけ非戦闘で固まると持ち替えた瞬間に生き死にが変わって見えるので、
     構えを「腕を下ろした状態(回転0)」へ一定割合だけ引いた姿勢を機械的に
     作る。手で起こした4クラスほどの表情は出ないが、止まりはしない。
     wep は触らない ―― 上記のとおり発射位置に関わるものがあるため。 */
  const RELAX_TOWARD_REST = { sh:0.45, shRoll:0.25, el:0.45, waistPitch:0.45, waistYaw:0.40 };
  function deriveRelaxedStance(st){
    const f = RELAX_TOWARD_REST;
    return Object.assign({}, st, {
      waist:[st.waist[0]*(1-f.waistPitch), st.waist[1]*(1-f.waistYaw), st.waist[2]],
      shL:[st.shL[0]*(1-f.sh), st.shL[1], st.shL[2]*(1-f.shRoll)],
      shR:[st.shR[0]*(1-f.sh), st.shR[1], st.shR[2]*(1-f.shRoll)],
      elL: st.elL*(1-f.el), elR: st.elR*(1-f.el),
      // 片足重心。左右差を付けるだけで「休んでいる」に見える
      kneeL: st.kneeL*1.35, kneeR: st.kneeR*0.55
    });
  }

  /* 休めの姿勢は定数の合成でしかないので、組み上がったものを覚えておく
     (毎フレーム Object.assign を3回するのを避けるだけ)。 */
  const _relaxedStanceCache = new Map();
  function activeRelaxedStance(clsKey, usingAlt, jobKey){
    const ck = clsKey + '|' + (usingAlt ? 1 : 0) + '|' + (jobKey || '');
    const hit = _relaxedStanceCache.get(ck);
    if(hit) return hit;
    const combat0 = activeStance(clsKey, usingAlt, jobKey), combat = combat0.base || combat0;   // 新しい姿の構えの脚(motionNextStance)は休めへ引き継がない
    // 上位職の構え(STANCE_UPPER)も「その職の書いた休め」を使う(P3R の前と同じ)
    const authored = (combat === STANCE[clsKey] || combat === STANCE_UPPER[clsKey]) ? STANCE_RELAXED[clsKey] : null;
    let out = authored ? Object.assign({}, combat, authored) : deriveRelaxedStance(combat);
    // 再設計の構えだけの体(股関節の開き・腰の落とし)は休めへ引き継がない(P1 の休めのまま)
    if(out.hipLz || out.hipRz || out.drop) out = Object.assign({}, out, { hipLz:0, hipRz:0, drop:0 });
    const ov = JOB_RELAXED_STANCE[jobKey];
    if(ov) out = Object.assign({}, out, ov);
    _relaxedStanceCache.set(ck, out);
    return out;
  }

  /* Keyframes may name the easing of the segment that STARTS at them, and
     may displace the whole body:
       e:'slow'  a long loaded wind-up - the anticipation
       e:'snap'  the blow itself: almost all the travel in the first third
       e:'settle' the recovery, drifting back into the guard
       push  metres driven forward along the facing (visual only - it never
             touches state.pos, so it cannot walk the character through a wall)
       drop  metres the body sinks as the weight goes into the blow
       lift  metres the body rises (jumps into an overhead, say)
     A swing with none of these reads as an arm waving; these are most of the
     difference between "light" and "committed". */
  function F(t, o){ o = Object.assign({}, o); o.t = t; return o; }
  const S = k => STANCE[k];

  const CLIPS = {

    /* ---------------- WARRIOR: a greatsword has to travel ---------------
       Nothing here comes straight down the centre line square-on. The basic
       is a kesa cut off the shoulder, the return is the reverse cut back up,
       the skill is the overhead split, and the charge is a running iai draw
       that passes through the target. */
    warrior: {
      dur:{basic:0.36, basic2:0.32, skill2:0.52, dash:0.44, retreat:0.40, spin:0.46, ult:0.66, altBasic:0.30, altBasic2:0.34, barrier:0.5},

      // 袈裟斬り: off the right shoulder, down across to the left hip
      basic:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:-0.10})),
        F(0.20, {e:'snap', push:0.34, drop:0.10, waist:[-0.14, 0.66, 0.12], shL:[-0.16, 0.20, 0.90], elL:-2.10,
                 shR:[ 0.46,-0.14,-0.34], elR:-2.55, wep:[0.420,0.799,-0.430,-0.613,0.599,0.516],
                 hipL:0.22, hipR:-0.18, kneeL:0.10, kneeR:0.16, grip:'BOTH'}),
        F(0.44, {e:'settle', push:0.30, drop:0.16, waist:[ 0.30,-0.62,-0.16], shL:[-0.88,-0.12, 0.28], elL:-0.42,
                 shR:[-1.02, 0.16, 0.52], elR:-0.28, wep:[-0.703,-0.281,0.653,0.239,-0.958,-0.155],
                 hipL:-0.26, hipR:0.32, kneeL:0.32, kneeR:0.05, grip:'BOTH'}),
        F(0.66, {e:'settle', push:0.22, drop:0.08, waist:[ 0.34,-0.86,-0.22], shL:[-1.02,-0.16, 0.40], elL:-0.30,
                 shR:[-1.22, 0.20, 0.68], elR:-0.18, wep:[-0.820,-0.480,0.310,0.394,-0.868,-0.301],
                 hipL:-0.30, hipR:0.36, kneeL:0.36, kneeR:0.06, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // 逆袈裟: the return cut, back up from the left hip to the right
      basic2:[
        F(0.00, {e:'snap', push:0.20, drop:0.10, waist:[ 0.32,-0.82,-0.20], shL:[-1.00,-0.16, 0.40], elL:-0.30,
                 shR:[-1.20, 0.20, 0.66], elR:-0.20, wep:[-0.820,-0.480,0.310,0.160,0.327,0.931],
                 hipL:-0.28, hipR:0.34, kneeL:0.34, kneeR:0.06, grip:'BOTH'}),
        F(0.34, {e:'settle', push:0.30, drop:0.02, waist:[-0.12, 0.58, 0.16], shL:[-0.94, 0.22,-0.10], elL:-0.44,
                 shR:[-0.66,-0.20,-0.62], elR:-0.36, wep:[0.620,0.550,0.560,0.561,0.188,-0.806],
                 hipL:0.20, hipR:-0.24, kneeL:0.08, kneeR:0.22, grip:'BOTH'}),
        F(0.58, {e:'settle', push:0.24, waist:[-0.18, 0.74, 0.20], shL:[-1.06, 0.26,-0.20], elL:-0.52,
                 shR:[-0.50,-0.24,-0.78], elR:-0.60, wep:[0.720,0.620,0.310,0.372,0.032,-0.928],
                 hipL:0.24, hipR:-0.26, kneeL:0.06, kneeR:0.26, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      /* ---- 槍(サブ武器): 大剣の「薙ぐ」動きとは対照的に、体重を前へ乗せる
         「突く」動き。waist の回転を最小限にし、push(踏み込み量)を大剣より
         大きく取ることで、リーチの長さと直線的な軌道を表現している。 */
      altBasic:[    // 一の突き: 低く構えてまっすぐ押し出す
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:-0.06, drop:0.04})),
        F(0.16, {e:'snap', push:0.16, drop:0.14, waist:[ 0.06,-0.08, 0.02], shL:[-0.55, 0.06, 0.30], elL:-1.55,
                 shR:[-0.20,-0.10,-0.75], elR:-1.85, wep:[0.060,0.180,0.982,-0.070,0.980,-0.185],
                 hipL:0.10, hipR:-0.08, kneeL:0.20, kneeR:0.30, grip:'BOTH'}),
        F(0.34, {e:'settle', push:0.58, drop:0.06, waist:[ 0.10,-0.12, 0.02], shL:[-1.10, 0.04, 0.10], elL:-0.30,
                 shR:[-1.15,-0.06,-0.30], elR:-0.35, wep:[0.030,0.090,0.995,-0.035,0.994,-0.093],
                 hipL:-0.32, hipR:0.10, kneeL:0.40, kneeR:0.10, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],
      altBasic2:[   // 二の突き: 引いてすぐさま逆側から刺し直す
        F(0.00, {e:'snap', push:0.30, drop:0.06, waist:[ 0.10,-0.12, 0.02], shL:[-1.10, 0.04, 0.10], elL:-0.30,
                 shR:[-1.15,-0.06,-0.30], elR:-0.35, wep:[0.030,0.090,0.995,-0.035,0.994,-0.093],
                 hipL:-0.32, hipR:0.10, kneeL:0.40, kneeR:0.10, grip:'BOTH'}),
        F(0.20, {e:'snap', push:0.02, drop:0.18, waist:[-0.06, 0.10,-0.02], shL:[-0.30,-0.06,-0.70], elL:-1.80,
                 shR:[-0.55, 0.10,-0.30], elR:-1.55, wep:[-0.050,-0.170,0.984,0.062,0.983,0.170],
                 hipL:0.12, hipR:-0.10, kneeL:0.28, kneeR:0.18, grip:'BOTH'}),
        F(0.42, {e:'settle', push:0.62, drop:0.04, waist:[-0.10, 0.14,-0.02], shL:[-1.16,-0.04,-0.08], elL:-0.28,
                 shR:[-1.20, 0.06, 0.28], elR:-0.32, wep:[-0.028,-0.088,0.996,0.032,0.995,0.090],
                 hipL:0.10, hipR:-0.34, kneeL:0.10, kneeR:0.42, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // 地裂斬: pulled back over the head, then split straight down
      skill2:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:-0.14})),
        F(0.30, {e:'snap', push:0.10, lift:0.22, waist:[-0.34, 0.10, 0], shL:[ 0.10, 0.30, 0.75], elL:-2.45,
                 shR:[ 0.24,-0.30,-0.30], elR:-2.60, wep:[0.020,0.860,-0.510,0.087,0.507,0.858],
                 hipL:0.26, hipR:-0.20, kneeL:0.06, kneeR:0.24, grip:'BOTH'}),
        F(0.52, {e:'settle', push:0.46, drop:0.30, waist:[ 0.46, 0.02, 0], shL:[-1.42, 0.05, 0.22], elL:-0.18,
                 shR:[-1.42,-0.05,-0.22], elR:-0.16, wep:[0.020,-0.552,0.833,-0.087,-0.831,-0.549],
                 hipL:-0.34, hipR:0.40, kneeL:0.44, kneeR:0.04, grip:'BOTH'}),
        F(0.72, {e:'settle', push:0.40, drop:0.24, waist:[ 0.40, 0.02, 0], shL:[-1.30, 0.05, 0.24], elL:-0.26,
                 shR:[-1.30,-0.05,-0.24], elR:-0.24, wep:[0.020,-0.419,0.908,-0.083,-0.906,-0.416],
                 hipL:-0.30, hipR:0.34, kneeL:0.40, kneeR:0.05, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // 抜刀のように踏み込み、通り抜けざまに水平へ薙ぐ
      dash:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:0.05, drop:0.06})),
        F(0.22, {e:'snap', push:0.20, drop:0.22, waist:[ 0.24, 0.86, 0.10], shL:[-0.30, 0.26, 0.95], elL:-2.20,
                 shR:[ 0.30,-0.20,-0.55], elR:-2.60, wep:[0.819,0.220,-0.530,-0.203,0.975,0.090],
                 hipL:-0.42, hipR:0.30, kneeL:0.50, kneeR:0.08, grip:'BOTH'}),
        F(0.44, {e:'settle', push:0.34, drop:0.10, waist:[ 0.10,-0.95,-0.06], shL:[-1.05,-0.30, 0.10], elL:-0.20,
                 shR:[-1.05, 0.30,-0.10], elR:-0.18, wep:[-0.841,0.100,0.531,-0.067,-0.994,0.082],
                 hipL:-0.55, hipR:0.44, kneeL:0.16, kneeR:0.30, grip:'BOTH'}),
        F(0.70, {e:'settle', push:0.30, drop:0.04, waist:[ 0.06,-1.05,-0.04], shL:[-0.95,-0.34, 0.06], elL:-0.30,
                 shR:[-0.95, 0.34,-0.06], elR:-0.28, wep:[-0.920,0.050,0.390,-0.029,-0.998,0.058],
                 hipL:-0.30, hipR:0.24, kneeL:0.20, kneeR:0.18, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // 切り下がり: the mirror-side diagonal, then a hard step back
      retreat:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:-0.05})),
        F(0.24, {e:'snap', push:0.12, drop:0.12, waist:[-0.18,-0.70, 0.18], shL:[-1.05, 0.24,-0.16], elL:-1.35,
                 shR:[-0.30,-0.30,-0.80], elR:-1.90, wep:[-0.520,0.720,-0.460,0.563,0.694,0.450],
                 hipL:0.16, hipR:-0.28, kneeL:0.10, kneeR:0.28, grip:'BOTH'}),
        F(0.46, {e:'settle', push:-0.12, drop:0.06, waist:[ 0.28, 0.72,-0.16], shL:[-0.70, 0.30, 0.80], elL:-0.34,
                 shR:[-1.10,-0.20, 0.10], elR:-0.26, wep:[0.702,-0.381,0.602,-0.307,-0.924,-0.227],
                 hipL:0.34, hipR:-0.38, kneeL:0.14, kneeR:0.40, grip:'BOTH'}),
        F(0.72, {e:'settle', push:-0.22, waist:[ 0.10, 0.50,-0.10], shL:[-0.45, 0.24, 0.72], elL:-0.90,
                 shR:[-0.70,-0.14,-0.05], elR:-0.95, wep:[0.762,-0.241,0.601,-0.199,-0.970,-0.136],
                 hipL:0.44, hipR:-0.46, kneeL:0.20, kneeR:0.46, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // 回転斬り: the blade laid out flat and carried all the way round
      spin:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow', push:-0.06})),
        F(0.18, {e:'snap', push:0.12, drop:0.10, waist:[-0.10, 0.80, 0.08], shL:[-0.35, 0.20, 0.95], elL:-1.70,
                 shR:[ 0.10,-0.20,-0.60], elR:-2.20, wep:[0.842,0.140,-0.521,-0.184,0.982,-0.033],
                 hipL:0.18, hipR:-0.18, kneeL:0.12, kneeR:0.12, grip:'BOTH'}),
        F(0.55, {e:'settle', push:0.20, drop:0.14, waist:[ 0.06,-0.30, 0], shL:[-1.15,-0.10,-0.05], elL:-0.15,
                 shR:[-1.15, 0.10, 0.05], elR:-0.15, wep:[-0.862,0.080,0.501,-0.006,-0.989,0.147],
                 hipL:-0.14, hipR:0.16, kneeL:0.18, kneeR:0.18, grip:'BOTH'}),
        F(0.80, {e:'settle', push:0.14, drop:0.06, waist:[ 0.04,-0.10, 0], shL:[-1.00,-0.05,-0.02], elL:-0.35,
                 shR:[-1.00, 0.05, 0.02], elR:-0.35, wep:[-0.782,0.120,0.612,-0.027,-0.987,0.159],
                 hipL:-0.08, hipR:0.10, kneeL:0.14, kneeR:0.14, grip:'BOTH'}),
        F(1.00, S('warrior'))
      ],

      // バリア: 大剣を体の前に立てて構え、パリィの窓が終わるまで保持する
      barrier:[
        F(0.00, Object.assign({}, S('warrior'), {e:'snap',
          waist:[0.10,0,0], shL:[-0.10,0.35,0.85], elL:-2.05, shR:[0.15,-0.30,-0.60], elR:-2.05})),
        F(0.75, Object.assign({}, S('warrior'), {e:'settle',
          waist:[0.10,0,0], shL:[-0.10,0.35,0.85], elL:-2.05, shR:[0.15,-0.30,-0.60], elR:-2.05})),
        F(1.00, S('warrior'))
      ],

      // 必殺: a long wind-up over the shoulder, then everything at once
      /* 必殺技(ult)の型は core/ult-clips.js へ移した ―― 力の伝達と
         戻りの順序をユニットテストで縛るため。この表の直後で
         buildUltClips(S) の結果を CLIPS[cls] へ流し込んでいる。 */

      // ため: the blade wound right back, weight loaded onto the back foot
      hold:[
        F(0.00, Object.assign({}, S('warrior'), {e:'slow'})),
        F(1.00, {push:-0.12, drop:0.10, waist:[-0.20, 0.78, 0.14], shL:[-0.10, 0.24, 0.92], elL:-2.15,
                 shR:[ 0.52,-0.18,-0.40], elR:-2.62, wep:[0.500,0.720,-0.480,0.274,0.394,0.877],
                 grip:'BOTH'})
      ]
    },

    /* ---------------- ROGUE: short blade, everything is wrist and hip --- */
    rogue: {
      dur:{basic:0.22, basic2:0.20, skill2:0.34, dash:0.26, retreat:0.26, spin:0.30, ult:0.46, altBasic:0.24, altBasic2:0.26, barrier:0.5},

      basic:[   // 横薙ぎ: coiled out to the right, whipped across to the left
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:-0.04})),
        F(0.22, {e:'snap', push:0.30, drop:0.06, waist:[-0.06, 0.62,-0.10], shL:[-1.05,-0.15, 0.55], elL:-1.55,
                 shR:[-0.35, 0.20, 0.80], elR:-1.35, wep:[0.743,0.221,-0.632,-0.192,0.975,0.115],
                 hipL:0.16, hipR:-0.18, kneeL:0.12, kneeR:0.16, grip:'R'}),
        F(0.46, {e:'settle', push:0.36, drop:0.02, waist:[ 0.10,-0.72, 0.12], shL:[-0.55,-0.10, 0.20], elL:-0.75,
                 shR:[-1.25,-0.20,-0.50], elR:-0.35, wep:[-0.762,0.140,0.632,-0.085,-0.989,0.117],
                 hipL:-0.20, hipR:0.24, kneeL:0.22, kneeR:0.08, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      basic2:[  // 返し: the backhand coming straight back the other way
        F(0.00, {e:'snap', push:0.26, drop:0.04, waist:[ 0.08,-0.66, 0.10], shL:[-0.55,-0.10, 0.22], elL:-0.80,
                 shR:[-1.20,-0.20,-0.48], elR:-0.38, wep:[-0.762,0.140,0.632,0.647,0.191,0.738],
                 hipL:-0.18, hipR:0.22, kneeL:0.20, kneeR:0.08, grip:'R'}),
        F(0.42, {e:'settle', push:0.34, drop:0.02, waist:[-0.04, 0.70,-0.12], shL:[-1.10,-0.16, 0.50], elL:-1.50,
                 shR:[-0.60, 0.26, 0.90], elR:-1.05, wep:[0.782,0.160,0.602,0.623,-0.175,-0.763],
                 hipL:0.20, hipR:-0.22, kneeL:0.10, kneeR:0.20, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      /* ---- 刀(サブ武器): 双剣の「手数」とは対照的に、一太刀に体重を
         乗せ切る決着の型。grip を両手持ちに変え、waist の回転量・push・
         drop を双剣より大きく取り、「少ないが重い」一撃を表現している。 */
      altBasic:[    // 抜き打ち: 鞘元から一息に斬り上げる
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:-0.10, drop:0.02})),
        F(0.18, {e:'snap', push:0.20, drop:0.20, waist:[ 0.10,-0.55,-0.14], shL:[-0.70,-0.10, 0.30], elL:-1.20,
                 shR:[-0.15, 0.15, 0.65], elR:-1.05, wep:[0.560,0.680,-0.470,-0.520,0.760,0.390],
                 hipL:-0.30, hipR:0.40, kneeL:0.44, kneeR:0.10, grip:'BOTH'}),
        F(0.38, {e:'settle', push:0.44, drop:0.06, waist:[ 0.36, 0.58,-0.20], shL:[-1.25, 0.05, 0.10], elL:-0.20,
                 shR:[-1.30,-0.05,-0.16], elR:-0.18, wep:[-0.510,-0.640,0.575,0.470,-0.720,-0.510],
                 hipL:0.30, hipR:-0.34, kneeL:0.10, kneeR:0.30, grip:'BOTH'}),
        F(1.00, S('rogue'))
      ],
      altBasic2:[   // 逆袈裟の一閃: そのまま返して逆側へ斬り落とす
        F(0.00, {e:'snap', push:0.36, drop:0.06, waist:[ 0.36, 0.58,-0.20], shL:[-1.25, 0.05, 0.10], elL:-0.20,
                 shR:[-1.30,-0.05,-0.16], elR:-0.18, wep:[-0.510,-0.640,0.575,0.470,-0.720,-0.510],
                 hipL:0.30, hipR:-0.34, kneeL:0.10, kneeR:0.30, grip:'BOTH'}),
        F(0.20, {e:'snap', push:0.06, drop:0.18, waist:[-0.14, 0.40, 0.18], shL:[-0.30, 0.14,-0.60], elL:-1.30,
                 shR:[-0.85,-0.10, 0.35], elR:-0.95, wep:[0.480,-0.600,-0.640,-0.470,0.660,-0.585],
                 hipL:0.34, hipR:-0.30, kneeL:0.28, kneeR:0.10, grip:'BOTH'}),
        F(0.42, {e:'settle', push:0.48, drop:0.04, waist:[-0.40,-0.55, 0.24], shL:[-1.20,-0.08,-0.15], elL:-0.18,
                 shR:[-1.28, 0.08, 0.20], elR:-0.22, wep:[-0.560,0.560,0.610,0.505,0.640,0.580],
                 hipL:-0.32, hipR:0.28, kneeL:0.32, kneeR:0.08, grip:'BOTH'}),
        F(1.00, S('rogue'))
      ],

      skill2:[  // 投げナイフ: cocked past the ear, snapped out overhand
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:-0.08})),
        F(0.30, {e:'snap', push:0.18, drop:0.04, waist:[-0.14,-0.50, 0.08], shL:[-1.15, 0.10, 0.34], elL:-1.20,
                 shR:[ 0.15,-0.15,-0.40], elR:-2.55, wep:[0.280,0.600,-0.750,0.305,0.685,0.662],
                 hipL:0.18, hipR:-0.16, kneeL:0.10, kneeR:0.18, grip:'R'}),
        F(0.50, {e:'settle', push:0.30, waist:[ 0.22, 0.30,-0.06], shL:[-0.85, 0.05, 0.40], elL:-0.80,
                 shR:[-1.50, 0.05,-0.10], elR:-0.20, wep:[0.101,0.241,0.965,-0.402,-0.878,0.261],
                 hipL:-0.24, hipR:0.28, kneeL:0.26, kneeR:0.06, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      dash:[    // 疾風連撃: low lunge, blade held out to spear through
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:0.10, drop:0.08})),
        F(0.18, {e:'snap', push:0.25, drop:0.20, waist:[ 0.30,-0.40, 0.06], shL:[-1.30, 0.12, 0.20], elL:-1.10,
                 shR:[-0.20,-0.15,-0.60], elR:-1.75, wep:[0.240,-0.200,0.950,-0.904,0.312,0.294],
                 hipL:-0.48, hipR:0.34, kneeL:0.52, kneeR:0.10, grip:'R'}),
        F(0.46, {e:'settle', push:0.38, drop:0.08, waist:[ 0.34, 0.55,-0.10], shL:[-0.60, 0.10, 0.85], elL:-0.60,
                 shR:[-1.45, 0.10, 0.20], elR:-0.15, wep:[-0.722,0.201,0.662,-0.594,0.311,-0.742],
                 hipL:-0.60, hipR:0.46, kneeL:0.20, kneeR:0.34, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      retreat:[ // 影退きの一閃: one upward cut, then gone backwards
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:0.04, drop:0.04})),
        F(0.24, {e:'snap', push:0.10, drop:0.10, waist:[ 0.16,-0.55, 0.14], shL:[-1.10, 0.14, 0.28], elL:-1.40,
                 shR:[-0.85,-0.20,-0.55], elR:-1.60, wep:[0.519,-0.619,0.589,-0.218,0.570,0.792],
                 hipL:0.14, hipR:-0.16, kneeL:0.14, kneeR:0.18, grip:'R'}),
        F(0.46, {e:'settle', push:-0.25, waist:[-0.24, 0.48,-0.12], shL:[-0.70, 0.16, 0.70], elL:-1.05,
                 shR:[-1.55, 0.10,-0.30], elR:-0.55, wep:[-0.421,0.781,0.461,-0.375,0.313,-0.873],
                 hipL:0.40, hipR:-0.44, kneeL:0.22, kneeR:0.44, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      spin:[    // 双刃旋風: arms flung wide, blade swept flat all the way round
        F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:-0.04})),
        F(0.20, {e:'snap', push:0.10, drop:0.06, waist:[-0.08, 0.60, 0], shL:[-0.70,-0.10, 0.30], elL:-1.20,
                 shR:[-0.55, 0.15, 0.75], elR:-1.10, wep:[0.840,0.120,-0.530,-0.195,0.977,-0.088],
                 hipL:0.14, hipR:-0.14, kneeL:0.14, kneeR:0.14, grip:'R'}),
        F(0.58, {e:'settle', push:0.14, drop:0.02, waist:[ 0.04,-0.20, 0], shL:[-1.20,-0.05, 0.40], elL:-0.25,
                 shR:[-1.20, 0.05,-0.55], elR:-0.25, wep:[-0.862,0.080,0.501,0.021,-0.981,0.193],
                 hipL:-0.12, hipR:0.14, kneeL:0.18, kneeR:0.18, grip:'R'}),
        F(1.00, S('rogue'))
      ],

      // バリア: 両の短刀を交差させて構え、パリィの窓が終わるまで保持する
      barrier:[
        F(0.00, Object.assign({}, S('rogue'), {e:'snap',
          waist:[0.08,0.05,0], shL:[-0.60,0.15,0.70], elL:-1.60, shR:[-0.45,-0.15,-0.55], elR:-1.55})),
        F(0.75, Object.assign({}, S('rogue'), {e:'settle',
          waist:[0.08,0.05,0], shL:[-0.60,0.15,0.70], elL:-1.60, shR:[-0.45,-0.15,-0.55], elR:-1.55})),
        F(1.00, S('rogue'))
      ],

      /* 必殺技(ult)の型は core/ult-clips.js へ移した ―― 力の伝達と
         戻りの順序をユニットテストで縛るため。この表の直後で
         buildUltClips(S) の結果を CLIPS[cls] へ流し込んでいる。 */

      hold:[
        F(0.00, Object.assign({}, S('rogue'), {e:'slow'})),
        F(1.00, {push:-0.08, drop:0.12, waist:[-0.08,-0.66, 0.12], shL:[-1.10, 0.16, 0.30], elL:-1.50,
                 shR:[-0.30,-0.24,-0.90], elR:-1.45, wep:[0.762,0.241,-0.601,0.574,0.181,0.799],
                 grip:'R'})
      ]
    },

    /* ---------------- MAGE: the staff leads, the body follows ----------- */
    mage: {
      dur:{basic:0.30, basic2:0.28, skill2:0.50, dash:0.38, retreat:0.34, spin:0.48, ult:0.62, altBasic:0.26, altBasic2:0.30, barrier:0.5},

      basic:[   // 杖を引き、まっすぐ突き出す
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:-0.06})),
        F(0.26, {e:'snap', push:0.14, drop:0.04, waist:[-0.10,-0.34, 0], shL:[-0.85, 0.10, 0.40], elL:-1.30,
                 shR:[ 0.30,-0.10,-0.22], elR:-1.95, wep:[0.060,0.759,-0.649,0.045,0.647,0.761],
                 hipL:0.14, hipR:-0.12, kneeL:0.08, kneeR:0.16, grip:'R'}),
        F(0.50, {e:'settle', push:0.24, waist:[ 0.16, 0.26, 0], shL:[-1.15, 0.05, 0.30], elL:-0.40,
                 shR:[-1.35, 0.05,-0.05], elR:-0.20, wep:[0.020,0.319,0.947,-0.072,-0.945,0.320],
                 hipL:-0.20, hipR:0.24, kneeL:0.24, kneeR:0.06, grip:'R'}),
        F(1.00, S('mage'))
      ],

      basic2:[  // 返し: the off hand delivers the second bolt
        F(0.00, {e:'snap', push:0.18, drop:0.02, waist:[ 0.14, 0.22, 0], shL:[-1.10, 0.05, 0.30], elL:-0.45,
                 shR:[-1.30, 0.05,-0.05], elR:-0.24, wep:[0.020,0.319,0.947,0.063,0.945,-0.320],
                 hipL:-0.18, hipR:0.22, kneeL:0.22, kneeR:0.06, grip:'R'}),
        F(0.44, {e:'settle', push:0.22, waist:[ 0.10,-0.30, 0], shL:[-1.45, 0.05, 0.10], elL:-0.15,
                 shR:[-0.70, 0.05,-0.35], elR:-0.90, wep:[0.040,0.622,0.782,0.052,0.780,-0.623],
                 hipL:-0.10, hipR:0.14, kneeL:0.16, kneeR:0.08, grip:'R'}),
        F(1.00, S('mage'))
      ],

      /* ---- 魔法の剣(サブ武器): 杖の「詠唱の間合い」とは対照的に、片手剣で
         斬り込む近接攻撃。grip を片手('R')にし、杖では使わない waist の
         大きな回転を入れて、魔力を纏った剣戟らしい踏み込みにしている。 */
      altBasic:[    // 魔刃・一閃: 片手で斜めに斬り下ろす
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:-0.08, drop:0.02})),
        F(0.16, {e:'snap', push:0.20, drop:0.10, waist:[-0.10, 0.52, 0.08], shL:[-0.20, 0.10, 0.40], elL:-0.90,
                 shR:[ 0.35,-0.10,-0.30], elR:-2.05, wep:[0.380,0.700,-0.605,-0.170,0.900,0.400],
                 hipL:0.18, hipR:-0.14, kneeL:0.10, kneeR:0.20, grip:'R'}),
        F(0.34, {e:'settle', push:0.34, drop:0.02, waist:[ 0.24,-0.48,-0.10], shL:[-0.65,-0.08, 0.20], elL:-0.55,
                 shR:[-1.20, 0.10, 0.42], elR:-0.20, wep:[-0.560,-0.280,0.780,0.190,-0.960,-0.210],
                 hipL:-0.20, hipR:0.24, kneeL:0.22, kneeR:0.06, grip:'R'}),
        F(1.00, S('mage'))
      ],
      altBasic2:[   // 魔刃・返し: 逆袈裟に斬り上げる
        F(0.00, {e:'snap', push:0.28, drop:0.02, waist:[ 0.24,-0.48,-0.10], shL:[-0.65,-0.08, 0.20], elL:-0.55,
                 shR:[-1.20, 0.10, 0.42], elR:-0.20, wep:[-0.560,-0.280,0.780,0.610,0.260,-0.750],
                 hipL:-0.20, hipR:0.24, kneeL:0.22, kneeR:0.06, grip:'R'}),
        F(0.18, {e:'snap', push:0.04, drop:0.16, waist:[-0.18, 0.30, 0.12], shL:[-0.15, 0.06,-0.45], elL:-1.10,
                 shR:[-0.55,-0.08, 0.32], elR:-0.85, wep:[0.500,0.310,-0.810,-0.180,0.940,0.290],
                 hipL:0.16, hipR:-0.18, kneeL:0.18, kneeR:0.10, grip:'R'}),
        F(0.38, {e:'settle', push:0.32, drop:0.02, waist:[-0.30,-0.44, 0.14], shL:[-1.15,-0.05,-0.20], elL:-0.24,
                 shR:[-0.60, 0.08,-0.35], elR:-0.60, wep:[-0.400,0.470,0.790,0.360,-0.870,0.340],
                 hipL:-0.22, hipR:0.20, kneeL:0.20, kneeR:0.08, grip:'R'}),
        F(1.00, S('mage'))
      ],

      skill2:[  // 守護の魔陣: staff raised overhead, orbs spun out
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:-0.04, drop:0.08})),
        F(0.34, {e:'snap', push:0.02, lift:0.14, waist:[-0.22, 0.00, 0], shL:[-1.55, 0.10, 0.20], elL:-0.40,
                 shR:[-1.70,-0.10,-0.20], elR:-0.35, wep:[0.020,0.998,0.060,-0.316,0.064,-0.947],
                 hipL:0.08, hipR:-0.08, kneeL:0.04, kneeR:0.04, grip:'R'}),
        F(0.62, {e:'settle', push:0.02, lift:0.20, waist:[-0.16, 0.00, 0], shL:[-1.75, 0.12, 0.26], elL:-0.25,
                 shR:[-1.90,-0.12,-0.26], elR:-0.22, wep:[0.000,1.000,0.000,-0.316,0.000,-0.949],
                 hipL:0.05, hipR:-0.05, kneeL:0.03, kneeR:0.03, grip:'R'}),
        F(1.00, S('mage'))
      ],

      dash:[    // 巨大魔弾: both hands shape it, then shove it away
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:-0.10, drop:0.06})),
        F(0.30, {e:'snap', push:0.20, drop:0.02, waist:[-0.18,-0.20, 0], shL:[-1.20, 0.20, 0.55], elL:-1.55,
                 shR:[-0.95,-0.20,-0.45], elR:-1.70, wep:[0.060,0.721,-0.691,0.042,0.689,0.723],
                 hipL:0.16, hipR:-0.14, kneeL:0.14, kneeR:0.14, grip:'R'}),
        F(0.54, {e:'settle', push:0.34, waist:[ 0.24, 0.10, 0], shL:[-1.50, 0.05, 0.22], elL:-0.15,
                 shR:[-1.50,-0.05,-0.22], elR:-0.15, wep:[0.020,0.419,0.908,-0.070,-0.905,0.419],
                 hipL:-0.24, hipR:0.26, kneeL:0.28, kneeR:0.08, grip:'R'}),
        F(1.00, S('mage'))
      ],

      retreat:[ // 退避の魔陣: a sweep of the staff, then blink backwards
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:0.02})),
        F(0.26, {e:'snap', push:0.06, drop:0.04, waist:[ 0.10, 0.50, 0], shL:[-0.70, 0.12, 0.55], elL:-1.10,
                 shR:[-0.95,-0.15, 0.30], elR:-0.60, wep:[0.583,0.522,0.623,-0.358,0.853,-0.380],
                 hipL:0.10, hipR:-0.14, kneeL:0.12, kneeR:0.18, grip:'R'}),
        F(0.52, {e:'settle', push:-0.28, waist:[-0.22,-0.40, 0], shL:[-1.30, 0.10,-0.10], elL:-0.50,
                 shR:[-0.55,-0.10,-0.60], elR:-1.30, wep:[-0.621,0.421,-0.661,-0.287,-0.907,-0.308],
                 hipL:0.42, hipR:-0.46, kneeL:0.24, kneeR:0.44, grip:'R'}),
        F(1.00, S('mage'))
      ],

      // バリア: 杖を立てて護りの姿勢を取り、パリィの窓が終わるまで保持する
      barrier:[
        F(0.00, Object.assign({}, S('mage'), {e:'snap',
          waist:[0.05,0,0], shL:[-0.30,0.20,0.55], elL:-1.30, shR:[-0.20,-0.05,-0.20], elR:-0.55})),
        F(0.75, Object.assign({}, S('mage'), {e:'settle',
          waist:[0.05,0,0], shL:[-0.30,0.20,0.55], elL:-1.30, shR:[-0.20,-0.05,-0.20], elR:-0.55})),
        F(1.00, S('mage'))
      ],

      spin:[    // 魔導旋風: the staff swept in a flat circle overhead
        F(0.00, Object.assign({}, S('mage'), {e:'slow', push:-0.04, drop:0.04})),
        F(0.24, {e:'snap', push:0.06, lift:0.10, waist:[-0.14,-0.55, 0], shL:[-1.05, 0.15, 0.45], elL:-1.10,
                 shR:[-0.65,-0.20,-0.40], elR:-1.45, wep:[0.619,0.359,-0.699,-0.282,0.932,0.230],
                 hipL:0.14, hipR:-0.14, kneeL:0.12, kneeR:0.12, grip:'R'}),
        F(0.60, {e:'settle', push:0.08, lift:0.12, waist:[ 0.06, 0.30, 0], shL:[-1.35, 0.10, 0.65], elL:-0.35,
                 shR:[-1.55, 0.05, 0.15], elR:-0.30, wep:[-0.659,0.300,0.689,-0.165,-0.952,0.256],
                 hipL:-0.10, hipR:0.12, kneeL:0.16, kneeR:0.16, grip:'R'}),
        F(1.00, S('mage'))
      ],

      /* 必殺技(ult)の型は core/ult-clips.js へ移した ―― 力の伝達と
         戻りの順序をユニットテストで縛るため。この表の直後で
         buildUltClips(S) の結果を CLIPS[cls] へ流し込んでいる。 */

      hold:[
        F(0.00, Object.assign({}, S('mage'), {e:'slow'})),
        F(1.00, {push:-0.10, drop:0.08, waist:[-0.16,-0.22, 0], shL:[-1.15, 0.20, 0.55], elL:-1.50,
                 shR:[-0.90,-0.20,-0.42], elR:-1.65, wep:[0.060,0.740,-0.670,0.054,0.668,0.742],
                 grip:'R'})
      ],

      // 照準: the staff held overhead while the impact point is placed
      ultHold:[
        F(0.00, Object.assign({}, S('mage'), {e:'slow'})),
        F(1.00, {e:'slow', drop:0.06, waist:[-0.18, 0.00, 0], shL:[-1.62, 0.14, 0.26], elL:-0.32,
                 shR:[-1.86,-0.12,-0.22], elR:-0.26, wep:[0.000,1.000,0.000, 0.000,0.000,1.000],
                 hipL:0.06, hipR:-0.06, kneeL:0.10, kneeR:0.10, grip:'R'})
      ]
    },

    /* ---------------- ARCHER: the bow is aimed, drawn and released ------
       The bow lives in the LEFT hand and the string is pulled by the right,
       which is also where every arrow now leaves from. */
    archer: {
      dur:{basic:0.30, basic2:0.26, skill2:0.36, dash:0.40, retreat:0.34, spin:0.44, ult:0.85, barrier:0.5},

      basic:[   // 引き絞りから解き放ち、弓が跳ね返る
        F(0.00, {e:'snap', push:0.06, waist:[0.03, 0.62, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.15, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.10, hipR:-0.16, kneeL:0.10, kneeR:0.12, draw:1.00, grip:'L'}),
        F(0.16, {e:'settle', push:-0.10, waist:[0.01, 0.46, 0.00], shL:[-0.88,-0.18,0.32], elL:-0.20, shR:[-0.02,-0.08,-1.12], elR:-0.70, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.08, hipR:-0.14, kneeL:0.10, kneeR:0.08, draw:0.00, grip:'L'}),
        F(0.44, {e:'settle', push:-0.04, waist:[0.02, 0.42, 0.00], shL:[-0.72,-0.12,0.34], elL:-0.48, shR:[-0.08,0.02,-0.60], elR:-0.80, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:0.06, grip:'L'}),
        F(1.00, S('archer'))
      ],

      basic2:[  // 返し矢: a snap shot off a shallower draw
        F(0.00, {e:'snap', push:0.04, waist:[0.03, 0.62, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-2.10, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:0.82, grip:'L'}),
        F(0.20, {e:'settle', push:-0.08, waist:[0.01, 0.46, 0.00], shL:[-0.88,-0.18,0.32], elL:-0.20, shR:[-0.02,-0.08,-1.12], elR:-0.70, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:0.00, grip:'L'}),
        F(1.00, S('archer'))
      ],

      // バリア: 弓を体の前に構えて盾のように掲げ、パリィの窓が終わるまで保持する
      barrier:[
        F(0.00, Object.assign({}, S('archer'), {e:'snap',
          waist:[0.05,0.10,0], shL:[-0.35,-0.05,0.55], elL:-1.10, shR:[-0.25,0.10,-0.50], elR:-1.00})),
        F(0.75, Object.assign({}, S('archer'), {e:'settle',
          waist:[0.05,0.10,0], shL:[-0.35,-0.05,0.55], elL:-1.10, shR:[-0.25,0.10,-0.50], elR:-1.00})),
        F(1.00, S('archer'))
      ],

      skill2:[  // 爆弾投擲: the bow swings aside and the right arm throws
        F(0.00, Object.assign({}, S('archer'), {e:'slow', push:-0.06})),
        F(0.30, {e:'snap', push:0.16, drop:0.04, waist:[-0.10, -0.20, 0.00], shL:[-0.66,-0.06,0.60], elL:-0.85, shR:[0.24,0.10,-0.34], elR:-2.55, wep:[0.622,0.783,0.000, 0.000,0.000,-1.000], hipL:0.16, hipR:-0.14, kneeL:0.10, kneeR:0.18, draw:0.00, grip:'L'}),
        F(0.52, {e:'settle', push:0.26, waist:[0.24, 0.26, 0.00], shL:[-0.66,-0.06,0.66], elL:-0.95, shR:[-1.58,0.05,-0.05], elR:-0.20, wep:[0.702,0.712,0.000, 0.000,0.000,-1.000], hipL:-0.22, hipR:0.26, kneeL:0.26, kneeR:0.06, draw:0.00, grip:'L'}),
        F(1.00, S('archer'))
      ],

      dash:[    // 三連射: backing off, drawing and loosing over and over
        F(0.00, Object.assign({}, S('archer'), {e:'slow', push:-0.10})),
        F(0.22, {e:'snap', push:-0.18, waist:[0.03, 0.62, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.15, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.30, hipR:-0.36, kneeL:0.18, kneeR:0.38, draw:1.00, grip:'L'}),
        F(0.42, {e:'settle', push:-0.28, waist:[0.01, 0.46, 0.00], shL:[-0.88,-0.18,0.32], elL:-0.20, shR:[-0.02,-0.08,-1.12], elR:-0.70, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.36, hipR:-0.42, kneeL:0.20, kneeR:0.42, draw:0.00, grip:'L'}),
        F(0.68, {e:'settle', push:-0.34, waist:[0.03, 0.62, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.15, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.24, hipR:-0.30, kneeL:0.16, kneeR:0.32, draw:0.88, grip:'L'}),
        F(1.00, S('archer'))
      ],

      retreat:[ // 五月雨射ち: the bow laid over to fan the volley wide
        F(0.00, Object.assign({}, S('archer'), {e:'slow', push:-0.08})),
        F(0.26, {e:'snap', push:-0.16, waist:[0.03, 0.56, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.15, wep:[0.439,0.898,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:1.00, grip:'L'}),
        F(0.50, {e:'settle', push:-0.20, waist:[0.01, 0.40, 0.00], shL:[-0.88,-0.18,0.32], elL:-0.20, shR:[-0.02,-0.08,-1.12], elR:-0.70, wep:[0.639,0.769,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:0.00, grip:'L'}),
        F(1.00, S('archer'))
      ],

      spin:[    // 回転乱れ撃ち: turning on the spot, loosing all the way round
        F(0.00, Object.assign({}, S('archer'), {e:'slow', push:-0.04})),
        F(0.24, {e:'snap', push:0.04, waist:[0.02, 0.70, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.15, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.12, kneeR:0.12, draw:1.00, grip:'L'}),
        F(0.60, {e:'settle', push:0.06, waist:[0.00, 0.30, 0.00], shL:[-0.88,-0.18,0.32], elL:-0.20, shR:[-0.02,-0.08,-1.12], elR:-0.70, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:-0.10, hipR:0.10, kneeL:0.14, kneeR:0.14, draw:0.00, grip:'L'}),
        F(1.00, S('archer'))
      ],

      // 処刑の型(以前の必殺技「八方の矢」の型。今の必殺技は core/bow-ult.js の ultRelease): three nock-and-loose cycles carried round by the spin
      /* 必殺技(ult)の型は core/ult-clips.js へ移した ―― 力の伝達と
         戻りの順序をユニットテストで縛るため。この表の直後で
         buildUltClips(S) の結果を CLIPS[cls] へ流し込んでいる。 */

      // ため: the draw deepens with the hold, elbow climbing to the ear
      // ため: the draw deepens and the elbow climbs towards the ear
      // ため: the draw deepens and the elbow climbs towards the ear
      // ため: the draw deepens and the elbow climbs towards the ear
      hold:[
        F(0.00, Object.assign({}, S('archer'), {e:'slow'})),
        F(1.00, {push:-0.12, drop:0.06, waist:[0.04, 0.68, 0.00], shL:[-0.85,-0.15,0.35], elL:-0.25, shR:[-0.15,-0.30,-0.90], elR:-1.30, wep:[0.000,1.000,0.000, 0.000,0.000,-1.000], hipL:0.06, hipR:-0.12, kneeL:0.10, kneeR:0.08, draw:1.00, grip:'L'})
      ]
    }
  };

  /* ---- コンボ3段目・フィニッシュの型 ----
     以前は basic/basic2 の2クリップを交互に繰り返すだけで、3段目も
     フィニッシュも「どちらかの使い回し」にしか見えず、コンボの進行が
     視覚的に読めないという指摘を受けた。

     ゼロから4クリップ分の姿勢データを新規に書き起こすのではなく、
     各クラスが既に持つ「武器固有の型」を、コンボの文脈の中で
     再利用する方針にした:
       3段目   = そのクラスの回転技(spin)の型 ―― 1・2段目とは
                 明確に違う「大きく払う」シルエットになる
       フィニッシュ = そのクラスの大技(skill2 or dash)の型 ―― 締めの
                 一撃らしい、最も踏み込みの大きい型になる
     こうすることで、既に調整済みの(=不自然な姿勢になりにくい)データを
     流用しつつ、「この段はこの型」という明確な差別化が生まれる。
     ダメージ・体幹・VFXの数値側は comboDmgMul/comboStaggerMul/
     slashPower(core/slash-arc.js)側で段階ごとに変えてあるので、モーションと数値の
     両輪でコンボの進行が伝わるようにしてある。 */
  Object.keys(CLIPS).forEach(cls=>{
    const lib = CLIPS[cls];
    if(lib.spin) lib.basic3 = lib.spin;
  });
  CLIPS.warrior.basic4 = CLIPS.warrior.skill2;   // 地裂斬の型 ―― 大剣の「フィニッシュで大きく怯ませる」思想そのもの
  CLIPS.rogue.basic4   = CLIPS.rogue.dash;       // 疾風連撃の型 ―― 低く踏み込む鋭い一撃
  CLIPS.mage.basic4    = CLIPS.mage.skill2;      // 守護の魔陣の型 ―― 両手を掲げる大詠唱
  /* 詠唱弾(MAGE-CAST-001): 杖を引いて魔力を集め、満ちた所(core/mage-cast.js の release)で突き出す。以前の体の型 */
  [['basicCast', MAGE_CAST[1].release, CLIPS.mage.basic[1]], ['basicCastFin', MAGE_CAST[2].release, CLIPS.mage.skill2[1]]].forEach(([n, at, pull])=>{
    const [s0, , out, end] = CLIPS.mage.basic, at0 = (f, t, e)=> Object.assign({}, f, {t}, e ? {e} : null);
    CLIPS.mage[n] = [at0(s0, 0, 'smooth'), at0(pull, 0.24, 'smooth'), at0(pull, at - 0.10, 'snap'), at0(out, at + 0.03), at0(end, 1)];
  });
  CLIPS.archer.basic4  = CLIPS.archer.skill2;    // 爆弾投擲の型 ―― 弓を大きく振り抜く、通常の構えとは違う軌道
  Object.keys(CLIPS).forEach(cls=>{
    const lib = CLIPS[cls];
    if(!lib.dur) return;
    if(lib.dur.spin) lib.dur.basic3 = lib.dur.spin * 0.85;   // コンボの中では少し詰めて間延びさせない
  });
  /* =========================================================
     必殺技(メイン武器)の型 ―― core/ult-clips.js から流し込む

     ここだけ CLIPS の外(core)にキーフレームを置いてあるのは、
     「足 → 腰 → 胸郭 → 肩 → 腕 → 武器」という力の伝達と、その逆順の
     戻りが実際に守られているかをユニットテストで縛りたいため
     (tests/unit/ult-clips.test.js)。言葉のコメントだけでは、あとから
     1フレーム足した瞬間に「腕だけ動く振り」へ戻ってしまう。

     以前は ult クリップがクラスごとに1本しか無く、上位職4種は
     JOB_ATTACK_TEMPO(再生速度)だけを変えて同じ型を使い回していた。
     長剣・両手小斧・大弓・より大きな魔法という「一回り上の得物」に
     なっているのに振りの形が同じ、という状態だったので、上位職にも
     専用の型を用意した。 */
  {
    const ULT = buildUltClips(S);
    Object.keys(ULT).forEach(cls=>{
      if(!CLIPS[cls]) return;
      Object.keys(ULT[cls]).forEach(name=>{
        CLIPS[cls][name] = ULT[cls][name];
        if(ULT_DURATION[name] != null) CLIPS[cls].dur[name] = ULT_DURATION[name];
      });
    });
    // 基礎職の必殺技は従来どおり 'ult' という名前で引かれる(fireUltimate)。
    // core 側では職ごとに別名で持っているので、ここで 'ult' へ結び直す
    CLIPS.rogue.ult      = CLIPS.rogue.ultRogue;
    CLIPS.rogue.dur.ult  = CLIPS.rogue.dur.ultRogue;
    CLIPS.mage.ult       = CLIPS.mage.ultMage;
    CLIPS.mage.dur.ult   = CLIPS.mage.dur.ultMage;
    CLIPS.archer.ult     = CLIPS.archer.ultArcher;
    CLIPS.archer.dur.ult = CLIPS.archer.dur.ultArcher;
  }

  /* 今の装備・転身で再生すべき必殺技クリップ名。
       1. サブ武器の必殺技(WEAPON_ULT_BY_KEY)が型を指定していればそれ
       2. 上位職に転身していればその専用の型
       3. どちらでもなければクラスの 'ult'
     2 と 3 の切り替えは装備ではなく転身で決まるので、武器を持ち替えても
     必殺技のリキャスト(ゲージ)には一切触らない ―― 将来 D-pad で武器を
     切り替えるようになっても、この分岐はそのまま通用する。 */
  function ultClipName(ult){
    if(ult && ult.clip) return ult.clip;
    const lib = CLIPS[rigKeyOf(state.classDef)];
    const jobClip = JOB_ULT_CLIP[state.job];
    if(jobClip && lib && lib[jobClip]) return jobClip;
    return 'ult';
  }

  /* 武器別必殺技(WEAPON_ULT_BY_KEY、12-progression-ui.js)の型。
     新しいキーフレームは起こさず、そのサブ武器の通常攻撃の型をそのまま
     必殺技のクリップとして流用する。別名にしてあるのは applyCombatPose()
     が clip 名 /^(basic|altBasic)/ で「通常攻撃コンボ」を判定して上位職の
     振り幅増幅(JOB_SWING_AMPLIFY)を掛けているため ―― 必殺技にあの増幅は
     要らない。再生時間だけ必殺技らしく伸ばしてある(ダメージ判定は
     fireUltimate が入力の瞬間に解決するので、長さは手触りだけに効く)。 */
  CLIPS.warrior.ultSpear      = CLIPS.warrior.altBasic;
  CLIPS.warrior.dur.ultSpear  = CLIPS.warrior.dur.altBasic * 1.6;
  CLIPS.rogue.ultKatana       = CLIPS.rogue.altBasic2;
  CLIPS.rogue.dur.ultKatana   = CLIPS.rogue.dur.altBasic2 * 1.5;
  CLIPS.mage.ultSpellblade    = CLIPS.mage.altBasic;
  CLIPS.mage.dur.ultSpellblade = CLIPS.mage.dur.altBasic * 1.6;

  /* ---- 崩し斬り(D-04) ----
     キーフレームは core/crush-slash.js にある。なぜ CLIPS の中ではなく
     core に置いてあるかというと、仕様 6-2 の禁止事項(回転斬りにしない)を
     tests/unit/crush-slash.test.js が機械的に検査するため ―― 将来
     モーションを調整しても、身体が先に回ったり一周したりしたら落ちる。

     stance:true のフレームは「その職業の通常の構えそのまま」という意味。
     STANCE は描画側の定数なので core からは参照せず、ここで差し込む。 */
  CLIPS.warrior.crushSlash = CRUSH_SLASH_CLIP.map(f=>{
    if(!f.stance) return Object.assign({}, f);
    const out = Object.assign({}, S('warrior'), f);
    delete out.stance;
    return out;
  });
  // 長さは既存の skill2(地裂斬)と同じ枠。正式な数値は未確定(仕様 6-3)
  CLIPS.warrior.dur.crushSlash = CLIPS.warrior.dur.skill2;

  if(CLIPS.warrior.dur.skill2) CLIPS.warrior.dur.basic4 = CLIPS.warrior.dur.skill2 * 0.95;
  if(CLIPS.rogue.dur.dash)     CLIPS.rogue.dur.basic4   = CLIPS.rogue.dur.dash * 0.95;
  if(CLIPS.mage.dur.skill2)    CLIPS.mage.dur.basic4    = CLIPS.mage.dur.skill2 * 0.95;
  if(CLIPS.archer.dur.skill2)  CLIPS.archer.dur.basic4  = CLIPS.archer.dur.skill2 * 0.95;

  /* ---- 構えにつながる区間と、上位職の旧構えのクリップ(CHARACTER-POSE-001 P3R、DEC-045 方式 C) ----
     剣士・盗賊のクリップの「構えの腕を写したフレーム」(最初と最後。必殺技は 2 つ目も)を印で覚える
     (STANCE_ARM_FRAMES)。その印が付いたフレームにつながる区間だけ、sampleClip が肩を最短の回転で
     補間する(成分ごとの補間だと、構えのひねりと溜めのひねりの差で腕が回り込む)。時間・キーフレームの
     形・攻撃判定のフレームは変えない。
     盗賊のクリップには wepL(左の短剣の向き)を通す印(WEPL_TRACK_CLIPS)を付ける(攻撃の間も構えの向きを保つ)。
     上位職は、同じクリップの「構えの腕を写したフレーム」を P3R の前の値へ戻した複製(CLIPS_UPPER)を
     引く(印も wepL も無いので、上位職の攻撃は P3R の前と同じ)。複製はクリップを全部入れ終えた後に作る */
  // 構えの腕(shL / shR)か武器(wep)の配列をそのまま写したフレーム(wep だけ一致するフレーム = バリアの保持なども含む)
  const STANCE_ARM_FRAMES = new WeakSet();
  const WEPL_TRACK_CLIPS = new WeakSet();
  const CLIPS_UPPER = {};
  /* CHARACTER-MOTION-REBUILD-002: 戦騎士の構えの足の開き(STANCE_UPPER_ARMS.warrior の hipLz / hipRz)は上位職の構えだけ。
     サブ武器(槍・刀)の型も CLIPS_UPPER を引くが、サブ武器は対象外なので、開きと前傾を今までの値にした複製(CLIPS_ALT)を引く */
  const CLIPS_ALT = {};
  const UPPER_HIP_BEFORE = { warrior: { hipLz: 0, hipRz: 0, waist: [0.03, -0.14, 0.02] } };   // 戦騎士の構えで変えた値(足の開き・前傾)の変更前
  Object.keys(STANCE_UPPER_ARMS).forEach(cls=>{
    CLIPS_UPPER[cls] = buildUpperClips(cls, STANCE_UPPER_ARMS[cls]);
    if(UPPER_HIP_BEFORE[cls]) CLIPS_ALT[cls] = buildUpperClips(cls, Object.assign({}, STANCE_UPPER_ARMS[cls], UPPER_HIP_BEFORE[cls]));
  });
  function buildUpperClips(cls, old){
    const st = STANCE[cls], lib = CLIPS[cls];
    if(!lib) return undefined;
    const up = { dur: lib.dur };
    const seen = new Map();   // 別名(basic3 = spin 等)は同じ複製を共有する
    Object.keys(lib).forEach(name=>{
      const frames = lib[name];
      if(!Array.isArray(frames)) return;
      if(seen.has(frames)){ up[name] = seen.get(frames); return; }
      const copy = frames.map(f=>{
        const hit = f.shL === st.shL || f.shR === st.shR || f.wep === st.wep;
        if(!hit) return f;
        STANCE_ARM_FRAMES.add(f);
        const g = Object.assign({}, f);
        ['shL','shR','wep','waist'].forEach(k=>{ if(f[k] === st[k]) g[k] = old[k]; });
        // 数値のチャンネル(肘・脚・腰の落とし・股関節の開き)は、構えを写したフレームで値が同じものを戻す
        ['elL','elR','hipL','hipR','kneeL','kneeR','hipLz','hipRz','drop'].forEach(k=>{ if(f[k] !== undefined && f[k] === st[k]) g[k] = old[k]; });
        delete g.wepL;
        return g;
      });
      if(st.wepL) WEPL_TRACK_CLIPS.add(frames);
      seen.set(frames, copy);
      up[name] = copy;
    });
    return up;
  }
  /* 再設計(剣士の下段構え): 構え → 袈裟斬りの溜め(肩の上)は、下段からだと大剣を大きく持ち上げる。
     重い剣を持ち上げて溜めの頂点で止まる形にするため、基本職の basic の最初の区間の緩急を
     'slow'(終わりが最も速い)から 'smooth'(始めと終わりがゆっくり)へ替える。区間の時間・キーフレームは
     同じ(攻撃の時間・判定は変えない)。上位職の複製(CLIPS_UPPER、上で作った)は 'slow' のまま */
  CLIPS.warrior.basic[0].e = 'smooth';

  /* 再設計(攻撃のキーフレーム、基本職の剣士・盗賊の basic / basic2 だけ)。上位職・サブ武器は上で作った
     CLIPS_UPPER(元の配列)を引くので変わらない。キーフレームの時刻・dur は同じ(攻撃の時間・判定は
     core/swing-timing.js の時間で決まり、ポーズには依らない)。
     ・剣士(参照: 重量武器の動画): 溜めで重心を後ろへ深く巻き、打ちで前足を深く踏み込み(腰を落とす)、
       振り抜きで剣の重さに体が持っていかれる(腰が回りすぎ・剣先が下・左へ流れる)。腕の値は元の型のまま
     ・盗賊: 1 段目 = 右の短剣の横薙ぎ(右手が右 → 左)。その間に左手は胸の横へ引いて溜める(体の回転の反動)。
       2 段目 = 左の逆手のフック(左手が左 → 前・右、刃は前腕に沿う)。右手は腰の外へ引き戻す。左右で手の役割と軌道が違う
     左の短剣の向き(wepL)は、フレームが持っていればその値の間を補間し、持たなければ構えの向き(sampleClip) */
  (function redesignBaseAttacks(){
    const W = CLIPS.warrior, R = CLIPS.rogue;
    const reg = (lib, name, frames, track) => {
      const st = STANCE[lib === W ? 'warrior' : 'rogue'];
      frames.forEach(f => { if(f.shL === st.shL || f.shR === st.shR || f.wep === st.wep) STANCE_ARM_FRAMES.add(f); });
      if(track) WEPL_TRACK_CLIPS.add(frames);
      lib[name] = frames;
    };
    reg(W, 'basic', [
      F(0.00, Object.assign({}, S('warrior'), {e:'smooth', push:-0.10})),
      F(0.20, {e:'snap', push:0.06, drop:0.14, waist:[-0.14, 0.70, 0.12], shL:[-0.16, 0.20, 0.90], elL:-2.10,
               shR:[ 0.46,-0.14,-0.34], elR:-2.55, wep:[0.420,0.799,-0.430,-0.613,0.599,0.516],
               hipL:0.10, hipR:-0.30, kneeL:0.18, kneeR:0.24, grip:'BOTH'}),
      F(0.44, {e:'settle', push:0.44, drop:0.24, waist:[ 0.40,-0.74,-0.18], shL:[-0.88,-0.12, 0.28], elL:-0.42,
               shR:[-1.02, 0.16, 0.52], elR:-0.28, wep:[-0.703,-0.281,0.653,0.239,-0.958,-0.155],
               hipL:-0.40, hipR:0.42, kneeL:0.46, kneeR:0.05, grip:'BOTH'}),
      F(0.66, {e:'settle', push:0.36, drop:0.18, waist:[ 0.46,-1.02,-0.24], shL:[-1.02,-0.16, 0.40], elL:-0.30,
               shR:[-1.22, 0.20, 0.68], elR:-0.18, wep:[-0.800,-0.560,0.220,0.394,-0.868,-0.301],
               hipL:-0.42, hipR:0.44, kneeL:0.46, kneeR:0.06, grip:'BOTH'}),
      F(1.00, S('warrior'))
    ], false);
    /* 2 段目は構えから始める: 攻撃のクールダウン(剣士 0.52 秒・盗賊 0.38 秒)は 1 段目の長さ(0.36 / 0.22 秒)より
       長いので、2 段目はいつも構えへ戻った後に始まる。元の型の最初のフレーム(1 段目の打ちの形)だと、構えから
       そこへ 1 フレームで跳ぶ(下段の構えでは跳びが大きい)。下段から斬り上げる形になる */
    reg(W, 'basic2', [
      F(0.00, Object.assign({}, S('warrior'), {e:'snap', push:0.10, drop:0.10})),
      F(0.34, {e:'settle', push:0.36, drop:0.04, waist:[-0.22, 0.72, 0.18], shL:[-0.94, 0.22,-0.10], elL:-0.44,
               shR:[-0.66,-0.20,-0.62], elR:-0.36, wep:[0.620,0.550,0.560,0.561,0.188,-0.806],
               hipL:0.24, hipR:-0.30, kneeL:0.10, kneeR:0.28, grip:'BOTH'}),
      F(0.58, {e:'settle', push:0.28, waist:[-0.26, 0.86, 0.22], shL:[-1.06, 0.26,-0.20], elL:-0.52,
               shR:[-0.50,-0.24,-0.78], elR:-0.60, wep:[0.720,0.620,0.310,0.372,0.032,-0.928],
               hipL:0.28, hipR:-0.32, kneeL:0.08, kneeR:0.30, grip:'BOTH'}),
      F(1.00, S('warrior'))
    ], false);
    // 盗賊の左手の溜め(胸の横、肘は後ろ・外)とフック(前・やや右、胸の高さ)。肩・肘は手の目標から解いた
    const CH = { shL:[0.459,0.061,-0.755], elL:-2.288 };
    const HK = { shL:[0.450,1.312,-1.784], elL:-1.635, wepL:[-0.807,-0.265,-0.527,0.587,-0.455,-0.670], shR:[0.854,-0.464,0.822], elR:-1.683 };
    reg(R, 'basic', [
      F(0.00, Object.assign({}, S('rogue'), {e:'slow', push:-0.04})),
      F(0.22, {e:'snap', push:0.30, drop:0.08, waist:[-0.06, 0.62,-0.10], shL:[-1.05,-0.15, 0.55], elL:-1.55,
               shR:[-0.35, 0.20, 0.80], elR:-1.35, wep:[0.743,0.221,-0.632,-0.192,0.975,0.115],
               hipL:0.16, hipR:-0.18, kneeL:0.14, kneeR:0.18, grip:'R'}),
      F(0.46, {e:'settle', push:0.36, drop:0.06, waist:[ 0.10,-0.72, 0.12], shL:CH.shL, elL:CH.elL,
               shR:[-1.25,-0.20,-0.50], elR:-0.35, wep:[-0.762,0.140,0.632,-0.085,-0.989,0.117],
               hipL:-0.22, hipR:0.26, kneeL:0.26, kneeR:0.08, grip:'R'}),
      F(1.00, S('rogue'))
    ], true);
    reg(R, 'basic2', [
      F(0.00, Object.assign({}, S('rogue'), {e:'snap', push:0.08, drop:0.04})),
      F(0.42, {e:'settle', push:0.34, drop:0.06, waist:[-0.04, 0.70,-0.12], shL:HK.shL, elL:HK.elL, wepL:HK.wepL,
               shR:HK.shR, elR:HK.elR, wep:[0.000,-0.800,-0.600,1.000,0.000,0.000],
               hipL:0.22, hipR:-0.24, kneeL:0.12, kneeR:0.22, grip:'R'}),
      F(1.00, S('rogue'))
    ], true);
  })();

  /* ---- clip evaluation ------------------------------------------------ */
  function _smooth(k){ return k*k*(3-2*k); }
  const SHIFT_CH = {push:1, drop:1, lift:1};
  const EASE = {
    // loaded wind-up: creeps at first, gathers late
    slow:   k => k*k*(0.35 + 0.65*k),
    // the strike: most of the arc is gone in the first third
    snap:   k => 1 - Math.pow(1-k, 3.4),
    // recovery: overshoots slightly, then eases home
    settle: k => { const s = 1 - Math.pow(1-k, 2.2); return s + Math.sin(k*Math.PI)*0.10*(1-k); },
    smooth: _smooth
  };
  function sampleClip(frames, t){
    let i = 0;
    while(i < frames.length-1 && t > frames[i+1].t) i++;
    const a = frames[i], b = frames[Math.min(i+1, frames.length-1)];
    const span = Math.max(1e-4, b.t - a.t);
    const kraw = Math.max(0, Math.min(1, (t - a.t)/span));
    const k = (EASE[a.e] || _smooth)(kraw);
    const out = {};
    for(const key in a){
      if(key === 't') continue;
      // Displacement channels fall back to zero rather than holding: a push
      // that is only named on the contact frame must decay through the
      // recovery, or the character finishes the swing standing a third of a
      // metre from where the game thinks it is.
      const av = a[key];
      const bv = (b[key] !== undefined ? b[key] : (SHIFT_CH[key] ? 0 : av));
      // length-generic: joint channels are 3 long, the weapon channel is 6
      if(Array.isArray(av)){
        const o = new Array(av.length);
        for(let j=0;j<av.length;j++) o[j] = av[j] + ((bv[j] !== undefined ? bv[j] : av[j]) - av[j])*k;
        out[key] = o;
      }
      else if(typeof av === 'number') out[key] = av + (bv-av)*k;
      else out[key] = (k < 0.5 ? av : bv);
    }
    // P3R: 構えのフレームにつながる区間は、肩を最短の回転で補間する(成分ごとの値に近い Euler の枝を選ぶ)
    if(STANCE_ARM_FRAMES.has(a) || STANCE_ARM_FRAMES.has(b)){
      for(const key of ['shL', 'shR']){
        if(!Array.isArray(a[key]) || !Array.isArray(b[key]) || !out[key]) continue;
        out[key] = slerpShoulder(a[key], b[key], k, out[key]);
      }
    }
    /* P3R: 盗賊の左の短剣は、攻撃の間も構えの wepL の向きを保つ(体の座標系で一定)。
       途中のフレームで主武器の向き(右手用)へ寄せる案も試したが、横薙ぎ・返し・3 段目の途中で
       左の短剣が胴に入った(E2E の光線の判定)。P3R の前も左の短剣は振りに追従しない(向きは一定)ので、
       それと同じ扱いで、向きだけ構えの wepL にした */
    if(WEPL_TRACK_CLIPS.has(frames)){
      const v = STANCE.rogue.wepL;
      // 再設計: フレームが wepL を持つ型(基本職の盗賊の basic / basic2)は、その値の間を補間する(持たない側は構えの向き)
      const wa = a.wepL || v, wb = b.wepL || v;
      if(wa && wb && (a.wepL || b.wepL)){
        const o = new Array(6);
        for(let j=0;j<6;j++) o[j] = wa[j] + (wb[j] - wa[j])*k;
        out.wepL = o;
      } else if(v) out.wepL = v;
    }
    return out;
  }
  const _slQa = new THREE.Quaternion(), _slQb = new THREE.Quaternion(), _slE = new THREE.Euler();
  function slerpShoulder(ea, eb, k, linear){
    _slQa.setFromEuler(_slE.set(ea[0], ea[1], ea[2], 'XYZ'));
    _slQb.setFromEuler(_slE.set(eb[0], eb[1], eb[2], 'XYZ'));
    _slQa.slerp(_slQb, k);
    _slE.setFromQuaternion(_slQa, 'XYZ');
    return closestEulerXYZ([_slE.x, _slE.y, _slE.z], linear);
  }

  /* The weapon channel is [bladeX,bladeY,bladeZ, edgeX,edgeY,edgeZ]: which way
     the blade points and which way its cutting edge faces. Building the
     orientation from that frame is what stops a greatsword arriving flat-on -
     the sword's local +Y is the blade and its local +X is the edge, and both
     are now aimed explicitly instead of falling out of three guessed Euler
     angles. Interpolating two directions also avoids the gimbal snap you get
     from lerping Euler triples through a big arc. */
  const _bY = new THREE.Vector3(), _bX = new THREE.Vector3(), _bZ = new THREE.Vector3();
  const _bM = new THREE.Matrix4(), _bW = new THREE.Matrix4();
  const _bQ = new THREE.Quaternion(), _bQI = new THREE.Quaternion();
  /* aimWorld(弓)の補正をどれだけ効かせるか。1 = 従来どおり。
     背中へ収納している間は 0 ―― 収納中の弓は「本人の向き」ではなく
     「背中」に固定されていなければならず、腰の捻りの逆を掛け続けると
     背中の上で弓が滑って見える。updateGrip() が毎フレーム
     1 - weaponBlend を入れるので、抜刀の途中も連続して繋がる。 */
  let weaponAimWorldW = 1;
  function aimWeapon(w, v6){
    _bY.set(v6[0], v6[1], v6[2]);
    if(_bY.lengthSq() < 1e-8) return;
    _bY.normalize();
    _bX.set(v6[3], v6[4], v6[5]);
    // re-orthogonalise: interpolation between keyframes leaves the pair
    // slightly off square, and a skewed basis shears the blade
    _bX.addScaledVector(_bY, -_bX.dot(_bY));
    if(_bX.lengthSq() < 1e-6){
      _bX.set(Math.abs(_bY.z) < 0.9 ? 0 : 1, 0, Math.abs(_bY.z) < 0.9 ? 1 : 0);
      _bX.addScaledVector(_bY, -_bX.dot(_bY));
    }
    _bX.normalize();
    _bZ.crossVectors(_bX, _bY);
    _bM.makeBasis(_bX, _bY, _bZ);
    /* A bow has to point where the character is aiming no matter how far the
       torso is turned - an archer stands bladed, and the whole upper body
       rotates under the bow. The weapon hangs off the waist, so for aimWorld
       weapons the authored orientation is read as being in the character's
       frame and converted back into the waist's. Rotation matrices are
       orthonormal, so the inverse is just the transpose. */
    if(playerMixerParts.aimWorld && playerMixerParts.waist && weaponAimWorldW > 0.001){
      _bQ.setFromEuler(playerMixerParts.waist.rotation).invert();
      // 収納中(weaponAimWorldW < 1)は補正を無回転へ寄せる。1 のときは
      // slerp を通さないので、従来の transpose と完全に同じ結果になる
      if(weaponAimWorldW < 1) _bQ.slerp(_bQI.identity(), 1 - weaponAimWorldW);
      _bW.makeRotationFromQuaternion(_bQ);
      _bM.premultiply(_bW);
    }
    w.rotation.setFromRotationMatrix(_bM);
  }

  function applyPose(p){
    const P = playerMixerParts;
    if(!P.waist) return;
    if(p.waist) P.waist.rotation.set(p.waist[0], p.waist[1], p.waist[2]);
    if(p.shL) P.armL.rotation.set(p.shL[0], p.shL[1], p.shL[2]);
    if(p.shR) P.armR.rotation.set(p.shR[0], p.shR[1], p.shR[2]);
    if(p.elL !== undefined) P.elbowL.rotation.x = p.elL;
    if(p.elR !== undefined) P.elbowR.rotation.x = p.elR;
    if(p.hipL !== undefined) P.legL.rotation.x = p.hipL;
    if(p.hipR !== undefined) P.legR.rotation.x = p.hipR;
    if(p.kneeL !== undefined) P.kneeL.rotation.x = p.kneeL;
    if(p.kneeR !== undefined) P.kneeR.rotation.x = p.kneeR;
    // 再設計: 股関節の開き(z)。足の裏の傾きは updateFootPose が足首で打ち消す
    if(p.hipLz !== undefined) P.legL.rotation.z = p.hipLz;
    if(p.hipRz !== undefined) P.legR.rotation.z = p.hipRz;
    // P3R: 左の短剣の向き(盗賊)。組み立ての時の向きのままだったものを、ポーズの wepL で毎フレーム当てる
    if(p.wepL && P.offhandWeapon){
      aimWeapon(P.offhandWeapon, p.wepL);
      const keepL = P.offhandAimedWep || (P.offhandAimedWep = new Array(6));
      for(let i=0;i<6;i++) keepL[i] = p.wepL[i];
    }
    if(p.wep && P.weapon){
      aimWeapon(P.weapon, p.wep);
      /* 収納との補間の起点。updateGrip() が「今フレーム構えとして当てた
         向き」から収納の向きへ混ぜるので、ここで控えておく。渡された
         配列は sampleClip / blendPose が毎フレーム作り直すものなので、
         参照ではなく値で持つ(使い回しの配列を掴まない)。 */
      const keep = P.weaponAimedWep || (P.weaponAimedWep = new Array(6));
      for(let i=0;i<6;i++) keep[i] = p.wep[i];
    }
    if(p.grip) P.gripSide = p.grip;
    if(p.draw !== undefined) setBowDraw(p.draw);
    // body displacement, applied as a visual offset on top of state.pos
    _poseShift.set(0, (p.lift || 0) - (p.drop || 0), p.push || 0);
  }
  const _poseShift = new THREE.Vector3();
  /* Combat Idle が出す腰の横移動(重心)の「目標値」。_poseShift と同じく
     applyCombatPose が毎フレーム作り直し、別の場所 ―― ここでは
     updateLocomotion の waist.position.x の lerp ―― が消費する。

     以前はここで position.x へ直接足していたが、足す場所が lerp の後
     だったため収束率(dt*12)で割った分だけ積み上がり、振幅が fps に
     比例して膨らんでいた(30fps 3.4cm → 144fps 13.4cm、設計値 1.0cm)。
     目標値として渡して lerp に載せれば、どの fps でも同じ振幅になる。 */
  let combatIdleWaistTarget = 0;
  const _poseFwd = new THREE.Vector3();
  function applyPoseShift(){
    if(!player) return;
    if(_poseShift.lengthSq() < 1e-8) return;
    _poseFwd.set(Math.sin(visualFacing), 0, Math.cos(visualFacing));
    player.position.addScaledVector(_poseFwd, _poseShift.z);
    player.position.y += _poseShift.y;
  }

  /* The bow. The pose says how far the shot is drawn; where the string
     actually sits is derived from the drawing hand, the same way the weapon
     is derived from the gripping hand. Authoring a fixed draw depth is how
     you end up with a string the hand never reaches - the hand is wherever
     the shoulder and elbow put it, and no constant will agree with that
     across four different clips. */
  function setBowDraw(d){
    playerMixerParts.bowDraw = Math.max(0, Math.min(1, d));
  }

  const _drawHand = new THREE.Vector3();
  const _segA = new THREE.Vector3(), _segB = new THREE.Vector3();
  const _segX = new THREE.Vector3(), _segY = new THREE.Vector3(), _segZ = new THREE.Vector3();
  const _segM = new THREE.Matrix4();
  // stretches one string segment from a limb tip to the nocking point
  function fitSegment(mesh, ax, ay, az, bx, by, bz){
    _segA.set(ax, ay, az); _segB.set(bx, by, bz);
    _segY.subVectors(_segB, _segA);
    const len = _segY.length();
    if(len < 1e-5) return;
    _segY.multiplyScalar(1/len);
    _segX.set(0,0,1);
    if(Math.abs(_segY.z) > 0.9) _segX.set(1,0,0);
    _segX.addScaledVector(_segY, -_segX.dot(_segY)).normalize();
    _segZ.crossVectors(_segX, _segY);
    _segM.makeBasis(_segX, _segY, _segZ);
    mesh.rotation.setFromRotationMatrix(_segM);
    mesh.position.set((ax+bx)*0.5, (ay+by)*0.5, (az+bz)*0.5);
    mesh.scale.set(1, len, 1);      // the segment geometry is one unit long
  }

  function updateBowDraw(){
    const P = playerMixerParts;
    if(!P.bowString || !P.weapon || !P.handR || !player) return;
    if(motionNextBowOn()) return;   // CHARACTER-REBUILD-NEXT: 比較用の弓師は、弦と矢を motionNextGrip が置いた
    /* 背中へ収納している間は必ず番えていない状態(仕様「収納中は
       bowDraw = 0 を保証」)。弦の取り付け点は引き手のワールド座標から
       導いているので、弓だけが背中へ移ると弦が身体を横切って伸びる ――
       d に収納の進み具合を掛けて、抜き切るまで弦を張らせない */
    const d = (P.bowDraw || 0) * (1 - weaponBlend(state.weapon));
    player.updateMatrixWorld(true);
    P.handR.getWorldPosition(_drawHand);
    P.weapon.worldToLocal(_drawHand);          // into the bow's own frame
    // the nock travels from its resting place to wherever the hand is,
    // clamped so an odd pose cannot stretch the bow into a spike
    const next = player.userData.costume && player.userData.costume.arrowClone;   // CHARACTER-REBUILD-NEXT: 比較用の弓のまま今の動き(?motion=old)で見る時
    const rest = next ? BOW.brace : 0.05;
    const x = rest + (Math.max(rest, Math.min(0.52, _drawHand.x)) - rest) * d;
    const y = Math.max(-0.16, Math.min(0.16, _drawHand.y)) * d;
    const z = Math.max(-0.20, Math.min(0.20, _drawHand.z)) * d;
    P.bowString.position.set(x, y, z);
    const L = P.bowLimbY || 0.315;
    const LX = P.bowLimbX || 0;
    const LZ = P.bowLimbZ != null ? P.bowLimbZ : 0.22;
    if(P.bowSegs){
      if(P.bowTipUp && P.bowTipDown){
        // 非対称弓(鷹の目、武器設定画「大弓(和弓風)」対応): 上下で弓幹の
        // 長さが違うため、上下対称なbowLimbY一本では弦の取り付け点が
        // 実際の弓のGeometryとずれる。buildWeaponMesh()側で計算した
        // 上弦点/下弦点をそのまま使う(いずれか片方でも無ければ従来の
        // 対称ロジックへフォールバックする ―― 通常の弓/ボウガンは影響なし)
        fitSegment(P.bowSegs[0], P.bowTipUp.x,   P.bowTipUp.y,   P.bowTipUp.z,   x, y, z);
        fitSegment(P.bowSegs[1], P.bowTipDown.x, P.bowTipDown.y, P.bowTipDown.z, x, y, z);
      } else if(LX){
        // ボウガン: 弦は上下ではなく左右(弓腕の先)に張られている
        fitSegment(P.bowSegs[0],  LX, 0, LZ, x, y, z);
        fitSegment(P.bowSegs[1], -LX, 0, LZ, x, y, z);
      } else {
        fitSegment(P.bowSegs[0], 0,  L, 0, x, y, z);
        fitSegment(P.bowSegs[1], 0, -L, 0, x, y, z);
      }
    }
    if(P.nockArrow){
      P.nockArrow.visible = d > 0.12;
      P.nockArrow.position.set(x, y, z);
    }
    if(next){ next.visible = d > 0.12; next.position.set(x, y, z + BOW.side); next.quaternion.identity(); }
  }


  /* Which sound each technique makes. Keyed by class then by clip, so it
     lines up one-to-one with the choreography table rather than being a
     second, independently-drifting notion of what the character is doing. */
  const MOVE_SFX = {
    /* 剣士(大剣)。以前は3段とも slashHeavy が核で、1段目と2段目に至っては
       完全に同じ音だった ―― しかもその slashHeavy 自体が高域グリッサンド
       3本で「鳥の鳴き声のよう」だった(audio.js の gsSwing1 上のコメント)。
       いまは段ごとに別のキューを持ち、音量ではなく構造で差が付いている。
       溜め攻撃(dash)も同じ理由で slashDraw から専用キューへ移した ――
       あちらは抜刀の音で、高域を駆け上がる三角波が「ピィィン」と鳴っていた。
       槍(altBasic)・切り上げ(uppercut)・回転斬り(spin/basic3)は大剣の
       振りではないので据え置き(slashDraw もそのまま残っている)。 */
    warrior:{ basic:'gsSwing1', basic2:'gsSwing2', skill2:'gsOverhead',
              dash:'gsChargeRelease', retreat:'gsSwing1', spin:'slashSpin', ult:'gsOverhead',
              basic3:'slashSpin', basic4:'gsSwing3', uppercut:'slashDraw',
              /* 崩し斬り(D-04)は二拍で鳴る。ここは剣を後ろへ引く予備動作の
                 音だけで、薙ぎ抜けの重い一撃は判定と同じ瞬間に
                 11-combat-actions.js 側が鳴らす ―― 音・判定・VFX・剣の
                 軌道が全部同じフレームを指すようにするため */
              crushSlash:'slashDraw',
              altBasic:'slashDraw', altBasic2:'slashDraw' },   // 槍: 突きの音は抜刀のシャープなSEを流用
    rogue:{   basic:'slashLight', basic2:'slashLight', skill2:'knifeThrow',
              dash:'slashLight', retreat:'slashLight', spin:'slashSpin', ult:'slashSpin',
              basic3:'slashSpin', basic4:'slashLight', uppercut:'slashDraw',
              altBasic:'slashHeavy', altBasic2:'slashHeavy' }, // 刀: 双剣より重いSEにして一撃の質感を変える
    mage:{    basic:'cast', basic2:'cast', skill2:'castBig',
              dash:'castBig', retreat:'cast', spin:'castBig', ult:'meteor',
              basic3:'castBig', basic4:'castBig', uppercut:'castBig', basicCast:'cast', basicCastFin:'castBig',
              altBasic:'slashLight', altBasic2:'slashLight' }, // 魔法の剣: 詠唱音ではなく剣戟音にする
    archer:{  basic:'bowRelease', basic2:'bowRelease', skill2:'knifeThrow',
              dash:'bowVolley', retreat:'bowVolley', spin:'bowVolley', ult:'bowVolley',
              basic3:'bowVolley', basic4:'knifeThrow', uppercut:'slashLight' }       // 3段目=spin, フィニッシュ=skill2 のSEを流用
  };
  /* 鳴らす SE の名前。武器別の表(core/weapon-sfx.js。大剣の 3 段)が先で、表に無い組み合わせは
     従来の職業 × クリップ(MOVE_SFX)、それも無ければ 'swing'(MUSIC-AUDIO-REBUILD-001) */
  // 武器別の SE の表を引く鍵。影の旅人は武器を持たない(DEC-034。classDef.key は技の借り先の職)ので null = 従来の割り当て
  function heldWeaponKey(){
    if(!state.classDef || rigKeyOf(state.classDef) === 'wanderer') return null;
    return weaponDefFor(state.classDef.key, state.usingAltWeapon).key;
  }
  function classMoveSfx(name){
    const t = MOVE_SFX[rigKeyOf(state.classDef)];
    return (t && t[name]) || 'swing';
  }
  function moveSfxCue(name){ return weaponSwingCue(heldWeaponKey(), name) || classMoveSfx(name); }
  function moveSfx(name){
    weaponSwing(heldWeaponKey(), name, classMoveSfx(name));   // audio.js。表に無ければ第 3 引数(従来の割り当て)
  }

  // 上位ジョブ(#9)の攻撃モーション差別化(資料23番: 戦騎士=重量感/
  // バーサーカー=速度と前傾/魔導士=溜めと魔力/鷹の目=静止と精密さ)。
  // クリップそのもの(CLIPS)は基礎職と共有し、再生速度(swingDur)だけを
  // 職業ごとに伸縮させる ―― ダメージ判定はswingOnce()が入力の瞬間に
  // 即時処理するためswingDurの影響を受けず、atkCooldown(#28で調整済みの
  // DPS)にも一切触れない。純粋に見た目の間合い・重さだけが変わる。
  // 魔導士は基本攻撃ではなく詠唱チャージ側(updateJobDecorの浮遊石演出)で
  // 「溜めと魔力」を表現しているため、ここでは1.0(無変更)のまま。
  const JOB_ATTACK_TEMPO = {
    battleKnight: 1.25,   // 重量感: ワンテンポ長く、大剣の重さを見せる
    berserker:    0.82,   // 速度: コンボを畳みかけるように短く鋭く
    archmage:     1.0,
    hawkEye:      1.08    // 静止と精密さ: わずかに溜めて、狙いを外さない構え
  };

  // 通常攻撃のモーション大幅強化(2026-08-30、上位職差別化の続き):
  // JOB_ATTACK_TEMPOは再生速度だけを伸縮させていたため、動きの「形」自体は
  // 基礎職と全く同じままだった。新しいクリップを1本ずつ作る代わりに、
  // 通常攻撃(basic系クリップ)中の肩・肘の可動域を安全に底上げすることで
  // 「一目で違うと分かる」大振りの一撃に変える ―― applyPose()自体は
  // 触らず、渡す直前のポーズを差し替えるだけの追加処理なので、既存の
  // 全クリップ(スキル/回避/必殺技/持続ホールド)には一切影響しない
  const JOB_SWING_AMPLIFY = {
    battleKnight: 1.28,   // 大剣の一撃をひときわ大きく見せる
    berserker:    1.22,   // 双剣の振りをより鋭く、広く
    archmage:     1.12,   // 杖の一薙ぎをひとまわり大きく
    hawkEye:      1.15    // 弓の構え/リリースをひとまわり大きく
  };
  // 静→動のメリハリ(ユーザー指摘: 戦騎士は「落ち着いたモーションで
  // 振りが静→動のメリハリを極端に」)。JOB_ATTACK_TEMPOは全体を一律に
  // 間延びさせるだけで、静止している時間と振り抜く時間の「配分」自体は
  // 変わらない(クリップのキーフレーム比率がそのまま引き伸ばされるだけ)。
  // ここではsampleClip()へ渡す直前のt(0〜1の進行度)自体を指数カーブで
  // ゆがめ、前半をほぼ静止に近い状態のまま溜め、後半で一気に加速させる。
  // ダメージ判定はswingOnce()が入力の瞬間に即時処理するため
  // (JOB_ATTACK_TEMPOのコメント参照)、見た目の進み方をゆがめても
  // 当たり判定のタイミングには一切影響しない
  // JOB_SWING_ANTICIPATION / warpSwingT は core/swing-timing.js へ移した。
  // 見た目の歪み(この係数)・Hit判定の遅延・攻撃SEの遅延が、同じ1つの
  // タイムライン定義を共有しないと必ずズレるため(ユーザー報告:
  // 「攻撃SEが実際の剣振りより早い」)。

  function amplifyEuler(target, base, amp){
    return [
      base.x + (target[0]-base.x)*amp,
      base.y + (target[1]-base.y)*amp,
      base.z + (target[2]-base.z)*amp,
    ];
  }
  // 肩(shL/shR)・肘(elL/elR)を、buildPlayer()が記録した休め姿勢
  // (armLBase等)からの差分だけamp倍する。武器(wep)や体の押し出し(push等)
  // は手・武器位置の連動計算に任せ、ここでは触らない
  function amplifySwingPose(p, amp){
    const P = playerMixerParts;
    const out = Object.assign({}, p);
    if(p.shL && P.armLBase) out.shL = amplifyEuler(p.shL, P.armLBase, amp);
    if(p.shR && P.armRBase) out.shR = amplifyEuler(p.shR, P.armRBase, amp);
    if(p.elL !== undefined && P.elbowLBase) out.elL = P.elbowLBase.x + (p.elL - P.elbowLBase.x)*amp;
    if(p.elR !== undefined && P.elbowRBase) out.elR = P.elbowRBase.x + (p.elR - P.elbowRBase.x)*amp;
    return out;
  }

  // 鷹の目の「攻撃の度に打つ姿勢を変える」動的な射撃(ユーザー指摘)。
  // 素の弓師と同じクリップ(コンボ段ごとにbasic/basic2/spin/skill2を
  // 使い分ける既存の仕組み、CLIPS定義末尾のbasic3/basic4割り当て参照)
  // をそのまま使うので新しいクリップは作らず、鷹の目だけコンボ段の
  // 偶奇で腰の向き・踏み込み足を左右入れ替えることで、同じ段のクリップを
  // 引いても毎回微妙に違う立ち姿に見えるようにする
  function hawkEyeStanceVariant(p, stage){
    const odd = (stage % 2) === 1;
    const out = Object.assign({}, p);
    if(Array.isArray(p.waist)){
      out.waist = [p.waist[0], p.waist[1] + (odd ? 0.10 : -0.10), p.waist[2] + (odd ? 0.05 : -0.05)];
    }
    if(p.hipL != null) out.hipL = p.hipL + (odd ? 0.05 : -0.05);
    if(p.hipR != null) out.hipR = p.hipR + (odd ? -0.05 : 0.05);
    return out;
  }

  /* sfxName: 既存クリップを別の技として流用する時だけ渡す。切り上げ攻撃は
     各クラスの spin クリップ(振り上げ〜振り抜き)を借りているが、
     spin本来のSE(旋風・矢の連射)は「切り上げ」の音ではないので、
     ここだけ音を差し替える。省略時は今まで通りクリップ名で引く。 */
  function beginMove(name, sfxName, cast){   // cast = 詠唱弾の値(core/mage-cast.js castPlan)。長さと、音を鳴らす時を替える
    const lib = CLIPS[rigKeyOf(state.classDef)];
    // サブ武器装備中は basic/basic2 を altBasic/altBasic2 へ透過的に差し替える。
    // 呼び出し側(tryAttack等)は常に 'basic'/'basic2' を渡すだけでよく、
    // どちらの武器の型を再生するかはここで一括して決める
    state.breakT = 0;   // ほかの技を挟んだら、崩しの一撃の受付は閉じる(通常攻撃は tryAttack がこの後で開く)
    let want = name;
    if(state.usingAltWeapon){
      if(name==='basic') want = 'altBasic';
      else if(name==='basic2') want = 'altBasic2';
    }
    state.moveClip = (lib && lib[want]) ? want : 'basic';
    // 必殺技の時間伸縮(core/ult-clips.js の ultClipWarp)は fireUltimate が
    // クリップ長を見てから入れる。他の技へ持ち越さないよう毎回落とす
    state.ultHitFrac = 0;
    // 技を出した = 戦闘態勢。クリップが終わってもしばらく構えたままにする
    // (applyCombatIdlePose 参照)。全ての攻撃・スキル・必殺技クリップが
    // ここを通るので、更新点はこの1箇所だけで済む
    state.combatStanceT = refreshCombatStance(state.combatStanceT);
    const tempoMul = JOB_ATTACK_TEMPO[state.job] || 1;
    state.swingDur = ((lib && lib.dur && lib.dur[state.moveClip]) || 0.28) * tempoMul;
    if(cast) state.swingDur = cast.dur;
    state.swingT = 0;
    /* 攻撃SEのタイミング(Combat Feel Phase 1)

       the sound belongs to the technique, not the button ―― という方針は
       そのままだが、「技のどの瞬間か」を入力フレームに固定していたのが
       問題だった。戦騎士のように見た目の振り抜き(anticipation)と
       Hit判定(JOB_SWING_IMPACT_FRAC)が後ろへずらしてある職では、
       音だけが 0.26 秒早く鳴っていた。

       swingSfxDelay() が 0 を返す職・クリップ(=遅延を持たない大多数)は
       今まで通りその場で鳴らす。1フレームも変わらない。 */
    const sfxClip = sfxName || state.moveClip;
    /* 音の芯を判定の瞬間に合わせる: 前置き(振り抜きの加速)を持つ SE は、その分だけ早く鳴らし始める
       (core/weapon-sfx.js の SWING_SFX_LEAD。大剣のフィニッシュ gsSwing3 は 0.07 秒) */
    const sfxDelay = cast ? cast.at : scheduledSwingSfxDelay(
      swingSfxDelay({job: state.job || rigKeyOf(state.classDef), clip: state.moveClip, swingDur: state.swingDur}), moveSfxCue(sfxClip));
    if(sfxDelay > 0){
      state.pendingMoveSfx = {t: sfxDelay, clip: sfxClip};
    } else {
      state.pendingMoveSfx = null;
      moveSfx(sfxClip);
    }
  }

  /* 遅延させた攻撃SEの解決。updatePlayer(13-update-loop.js)から毎フレーム。
     判定側の updatePendingSwing と同じ理由・同じ条件で打ち切る ――
     ダイアログに入った、回避で振りを中断した、といった場合に
     「もう存在しない斬撃の音」だけが後から鳴るのを防ぐ。 */
  function updatePendingMoveSfx(dt){
    const ps = state.pendingMoveSfx;
    if(!ps) return;
    if(!state.started || state.dialogueActive || state.dodging){ state.pendingMoveSfx = null; return; }
    ps.t -= dt;
    if(ps.t <= 0){
      state.pendingMoveSfx = null;
      moveSfx(ps.clip);   // moveSfx はクリップ名だけを見るので、そのまま渡せばよい
    }
  }

  /* CHARACTER-MOTION-REBUILD-002: 股関節の開きの切り替わりの跳びを消す(core/combat-stance.js easeHipSpreadSwitch)。
     起点は前のフレームに構え・クリップが書いた値。どちらも書かなかったフレームの次は、リグの値 */
  const hipSpreadPrev = [0, 0];
  const hipSpreadMem = createHipSpreadMemory();
  let hipSpreadWrote = false, hipSwingTPrev = -1;
  function easeHipSpread(pose, dt, key, restart){
    const out = easeHipSpreadSwitch(pose, hipSpreadMem, key, restart, hipSpreadPrev[0], hipSpreadPrev[1], dt);
    if(out && out.hipLz !== undefined) hipSpreadPrev[0] = out.hipLz;
    if(out && out.hipRz !== undefined) hipSpreadPrev[1] = out.hipRz;
    hipSpreadWrote = true;
    return out;
  }

  /* Runs after locomotion, so an attack always wins over the walk cycle. */
  function applyCombatPose(dt, moving){
    if(!hipSpreadWrote){
      const Pm = playerMixerParts;
      hipSpreadPrev[0] = Pm.legL ? Pm.legL.rotation.z : 0;
      hipSpreadPrev[1] = Pm.legR ? Pm.legR.rotation.z : 0;
      hipSpreadMem.key = null;
    }
    hipSpreadWrote = false;
    if(!state.swinging) hipSwingTPrev = -1;
    const rk = rigKeyOf(state.classDef);
    // 上位職とサブ武器は P3R の前の構えのクリップ(CLIPS_UPPER)。時間(dur)は同じものを共有する。
    // サブ武器(槍・刀)の型も最初と最後が基本職の構えを写しているが、サブ武器は P3 の対象外(D3)なので P3R の前のまま
    const lib = (state.usingAltWeapon && CLIPS_ALT[rk]) || ((state.job || state.usingAltWeapon) && CLIPS_UPPER[rk]) || CLIPS[rk];
    if(!lib) return;
    /* 弓の aimWorld 補正のウェイト。このフレームの aimWeapon() 呼び出しは
       ここから updateGrip() までの間に全部起きるので、先頭で1回入れれば
       足りる ―― 収納しきっていれば 0(背中に固定)、手にあれば 1(従来) */
    weaponAimWorldW = 1 - weaponBlend(state.weapon);
    /* 収納先は 職 × サブ武器 で決まり、どちらも実行中に変わる(#9 の転身、
       装備の持ち替え)。引き当ては表引き2回なので、キャッシュを持って
       古くなるより毎フレーム引き直す方が安い ―― 転身の瞬間に大剣が
       基礎職のソケットへ残る、のような事故を構造的に起こさないため */
    playerMixerParts.weaponSockets = state.usingAltWeapon
      ? null : weaponSocketFor(rk, state.job);
    _poseShift.set(0,0,0);
    combatIdleWaistTarget = 0;   // Combat Idle の分岐に入ったときだけ入る
    /* 非戦闘 ↔ 戦闘 と 移動 ↔ 停止 のクロスフェード係数。どの分岐へ
       入っても必ず進める ―― 攻撃中に止めてしまうと、振り終わった瞬間に
       係数が古いままで脱力姿勢が一瞬だけ出てしまう */
    stepRelaxedBlends(dt, moving);
    if(state.swinging){
      const clip = motionNextClip(state.moveClip) || lib[state.moveClip] || lib.basic;
      const isBasicCombo = /^(basic|altBasic)/.test(state.moveClip);
      // 静→動のメリハリ(戦騎士のみ): クリップに渡すt自体をゆがめて
      // 溜め→急加速の配分に振る。JOB_SWING_AMPLIFYと同じくbasic系
      // (通常攻撃コンボ)にだけ効かせ、スキル/回避/必殺技には触れない
      // 見た目の進行度。Hit判定/攻撃SEと同じ core/swing-timing.js の
      // カーブを使うので、3つが必ず同じ瞬間を指す
      /* 必殺技は「見た目の接触フレーム」と「実際に当たる瞬間」を重ねるため、
         再生の進み方を折り曲げる(core/ult-clips.js)。state.ultHitFrac が
         0 のとき(必殺技以外・遅延なし)は何も歪まない */
      const nextT = motionNextTimed();   // 新しい戦騎士の型は、振りの経過の割合そのままで書いてある
      const sampleT = isBasicCombo
        ? clipFracAt(Math.min(1, state.swingT), nextT ? null : state.job)
        : (state.ultHitFrac > 0
            ? ultClipWarp(Math.min(1, state.swingT), ultImpactFrac(state.moveClip), state.ultHitFrac)
            : Math.min(1, state.swingT));
      let pose = sampleClip(clip, sampleT);
      // 上位職の通常攻撃モーション大幅強化: basic系クリップ(通常攻撃の
      // コンボ)にだけ効かせ、スキル/回避/必殺技の型には触れない
      const amp = (!nextT && state.job && JOB_SWING_AMPLIFY[state.job] && isBasicCombo)
        ? JOB_SWING_AMPLIFY[state.job] : null;
      if(amp) pose = amplifySwingPose(pose, amp);
      // 鷹の目の構え差し替え(上のコメント参照)。basic系のみ、コンボ段の
      // 偶奇で毎回わずかに構えを変える
      if(state.job==='hawkEye' && isBasicCombo) pose = hawkEyeStanceVariant(pose, state.comboStage || 1);
      // CHARACTER-MOTION-REBUILD-002: クリップの始めで股関節の開きが跳ばない(構えの開きから時間で寄せる)
      const swingRestart = hipSwingTPrev >= 0 && state.swingT < hipSwingTPrev;
      hipSwingTPrev = state.swingT;
      pose = easeHipSpread(pose, dt, 'clip:' + state.moveClip, swingRestart);
      applyPose(pose);
    } else if(bowDrawing()){
      applyPose(bowDrawPose(sampleClip(motionNextClip('ultHold') || lib.ultHold, drawPose(state.ultAimT, state.classDef.ult))));
    } else if(state.ultAiming && (lib.ultHold || lib.hold)){
      const r = Math.min(1, state.ultAimT / 0.35);   // the aim ramps in, then holds
      applyPose(sampleClip(state.classDef.key === 'archer' ? lib.hold : lib.ultHold || lib.hold, r));
    } else if(state.skillCharging && lib.hold){
      // 構えポーズはスキルボタン側の溜めだけが使う。通常攻撃側の溜め
      // (state.charging)は STEP 3-A.2 で廃止した
      const r = state.skillChargeT / Math.max(0.001, state.skillChargeMax);
      applyPose(sampleClip(lib.hold, Math.min(1, r)));
    } else if((state.combatStanceT||0) > 0){
      applyCombatIdlePose(dt);
      applyRelaxedIdlePose();   // 構えを解いていく途中だけ効く(下記)
    } else {
      if(state.classDef.key === 'archer') setBowDraw(STANCE.archer.draw);
      applyRelaxedIdlePose();
    }
  }

  /* =========================================================
     COMBAT IDLE ―― 構えたまま「完全に止まる」のを無くす

     解析メモ(最初の見立ての訂正を含む。詳細は core/combat-stance.js の
     冒頭):姿勢が飛んでいるわけではない。buildPlayer() が腕の基準姿勢
     armLBase/armRBase を activeStance() の構えそのものから取っており、
     クリップの終端フレームも同じ構えなので、振り終わりの接続は元々連続
     している。問題は時間の方で、剣士はクリップ 0.36 秒に対し攻撃CDが
     0.52 秒(swingGapSeconds() がこの差を返す)。applyCombatPose() は
     その 0.16 秒のあいだ何のポーズも当てておらず、立ち止まって連打すれば
     歩行サイクルも動かないので、文字どおり静止画になっていた。

     ここでは「今 updateLocomotion が書いた姿勢」から「その武器の構え +
     微細な揺れ」へ、戦闘態勢の残り時間に応じたウェイトで寄せる。

     - クリップ(CLIPS)にも STANCE にも一切触らない。攻撃・スキル・
       回避・必殺技の型も、攻撃間隔もダメージも変わらない
     - 振り終わった直後だけ揺れを大きくし(settleBoost)、
       attack → recovery → next attack という流れにする
     - 戦闘が終われば 0.75 秒かけてウェイトが 0 へ落ち、揺れが静かに
       消える(ぶつ切りにしない)
     - 歩行位相(strideT)をそのまま揺れの位相に使う。新しいタイマーを
       増やすと歩行・呼吸・構えが別々の周期で動いて気持ち悪くなる
  ========================================================= */
  function applyCombatIdlePose(dt){
    const P = playerMixerParts;
    if(!P.waist || !P.armL || !P.armR || !P.elbowL || !P.elbowR) return;
    /* 回避中と滞空中は手を出さない。どちらも updateLocomotion が全身の
       専用ポーズ(ロールの丸まり / 空中の膝の抱え込み)を書いており、
       そこへ構えを混ぜると回避もジャンプも別の動きになってしまう。
       構えは「地に足が着いていて、今すぐ動ける」状態のためのもの。 */
    if(state.dodging || !state.grounded) return;
    const w = combatStanceWeight(state.combatStanceT);
    if(w <= 0.001) return;

    // 今フレームの歩行/ジャンプ/回避の結果そのものを補間の起点にする。
    // こうしておくと、ウェイトが低い間は歩行の腕振りがそのまま残り、
    // 高いほど構えへ寄る ―― 歩きながら構える動きが自然に出る
    const cur = {
      waist:[P.waist.rotation.x, P.waist.rotation.y, P.waist.rotation.z],
      shL:[P.armL.rotation.x, P.armL.rotation.y, P.armL.rotation.z],
      shR:[P.armR.rotation.x, P.armR.rotation.y, P.armR.rotation.z],
      elL:P.elbowL.rotation.x, elR:P.elbowR.rotation.x,
      hipL:P.legL ? P.legL.rotation.x : 0, hipR:P.legR ? P.legR.rotation.x : 0,
      hipLz:P.legL ? P.legL.rotation.z : 0, hipRz:P.legR ? P.legR.rotation.z : 0,
      kneeL:P.kneeL ? P.kneeL.rotation.x : 0, kneeR:P.kneeR ? P.kneeR.rotation.x : 0,
    };

    const st = activeStance(rigKeyOf(state.classDef), state.usingAltWeapon);
    const prof = idleProfile(state.classDef.key, state.job);
    /* 構え + 微細な揺れ + 上位職の恒久バイアス。組み立ては
       core/combat-stance.js の buildCombatIdleTarget() に集約してある ――
       ユニットテストが「本番と同じ手順で作ったターゲット」を検査できる
       ようにするため。振り終わった直後は、まだ身体が収まっていない
       ぶんだけ揺れを大きく取る(settleBoost)。

       恒久バイアス(バーサーカーの前傾と低い膝)をここで載せ直すのが
       要点。この関数は構えを絶対値で当てるので、載せないと歩行側が
       書いた分をそのまま消してしまう ―― 実際その退行が起きていた。 */
    const built = buildCombatIdleTarget(st, prof, strideT, w,
                                        settleBoost(state.postSwingT), state.job);
    /* CHARACTER-POSE-001 P3R(Human 承認 2026-12-01、案 d): 剣士(基本職)が大剣を抜ききっている間だけ、
       武器の揺れ(weaponSway)を左肩にも右肩と同じ量・向きで足す(通常は左は −0.4 倍)。両肩の x へ同じ角度を
       足せば両手の間隔は変わらない ―― W-A3 は両手が柄の上に近く並ぶので、左右の差がそのまま両手が柄の上を
       滑る動き(待機中に最大 3.7 cm)になっていた。揺れの大きさ・周期は同じ。休め・抜刀と収納の途中・
       上位職・サブ武器・他の職は従来の式のまま */
    if(rigKeyOf(state.classDef) === 'warrior' && !state.job && !state.usingAltWeapon && weaponBlend(state.weapon) < 1e-3){
      built.target.shL = [st.shL[0] + built.idle.weaponSway, built.target.shL[1], built.target.shL[2]];
    }

    // 再設計: 構えの腰の落とし(drop)を、Combat Idle の沈み込みに足す(足は接地 IK で地面に着いたまま膝が曲がる)
    if(st.drop) built.target.drop = (built.target.drop || 0) + st.drop;

    /* CHARACTER-MOTION-REBUILD-001: 戦闘態勢のまま走る間は、構えの腰の落としを外し、腕・胴に歩行の振りを足す
       (core/foot-gait.js COMBAT_RUN。盗賊は null = 今のまま)。止まれば gaitMoveK が 0 へ戻り、構えは今までどおり */
    const pose = applyCombatRun(blendPose(cur, built.target, w), combatRunFor(state.classDef.key, state.job), gaitMoveK, w, Math.sin(strideT), jobPostureBiasAt(state.job, relaxCombatBlend).waistPitch * w);   // 外す前傾は、今載っている分(構えの重み × 構えの度合い)だけ(CHARACTER-MOTION-REBUILD-002)
    // 腰の横移動(重心)は applyPose が扱わないチャンネル。ここでは
    // 目標値を置くだけで、実際に動かすのは updateLocomotion の lerp
    combatIdleWaistTarget = built.idle.waistShift;
    // CHARACTER-MOTION-REBUILD-002: 振り終わりに構えへ戻る 1 フレームで股関節の開きが跳ばない
    applyPose(easeHipSpread(pose, dt, 'stance', false));
    /* 被弾の仰け反り(state.playerHitReactT)は updateLocomotion が
       waist.rotation.x へ加算しており、cur 経由で (1-w) 倍だけ残る。
       殴られた瞬間はちょうど戦闘態勢が満タン(w=1)に更新されるので、
       ここで w 倍を足し直さないと仰け反りが丸ごと消えてしまう。
       合計すると常に本来の量になる。タイマーの消費は updateLocomotion
       側の責任なので、ここでは読むだけで減らさない。 */
    if(state.playerHitReactT > 0){
      P.waist.rotation.x -= 0.18 * Math.sin((state.playerHitReactT/0.20)*Math.PI) * w;
    }
  }

  /* =========================================================
     EXPLORATION / SOCIAL IDLE の適用

     Combat Idle の「あと」に、もう1段だけ重ねる形にしてある。
     applyCombatIdlePose() には一切触れていない ―― 触らなければ、戦闘中の
     見え方が変わっていないことを読んだだけで保証できる。

     重ね方:
       1. applyCombatIdlePose() がリグへ「歩行姿勢 → 戦闘の構え」を書く
          (戦闘態勢が 0 ならそのまま何も書かずに戻る)
       2. ここがその結果を読み、「休めの姿勢」へ w だけ寄せる
          w = 停止しているか × (1 - 戦闘態勢)

     停止中の 1. の出力は、実質いつもクラスの構えそのものになる ――
     armLBase 等が構えから作られていて、停止中は歩行の腕振りが 0 だから。
     つまり w=0.5 のとき、リグは「構え 半分 : 休め 半分」に落ち着く。
     戦闘態勢が濃いときは w が 0 へ行くので、構えが必ず勝つ。

     ■ 武器の向き(wep)と腰の沈み(drop)を cur に入れてある理由
     blendPose は「片側にしか無いキーはそのまま採用する」ので、cur に
     入れておかないとウェイトがいくら小さくても休め側の値へ一足飛びに
     切り替わってしまう。剣士は休めで刃の角度が変わるため、そこだけ
     カクッと飛んで見える。今リグに出ている値を起点として渡せば、
     0.5〜0.8秒かけて回っていく。
  ========================================================= */
  // 0 = 移動中, 1 = 立ち止まっている。歩き出し/立ち止まりで姿勢が飛ばない
  // よう指数追従にする(移動の開始側は構えより気持ち速く抜ける)
  let relaxStopBlend = 0;
  // 0 = 完全に非戦闘, 1 = 完全に戦闘態勢。combatStanceWeight を追いかける
  let relaxCombatBlend = 0;
  function stepRelaxedBlends(dt, moving){
    const d = dt > 0 ? dt : 0;
    relaxCombatBlend = stepRestBlend(relaxCombatBlend, combatStanceWeight(state.combatStanceT), d);
    relaxStopBlend = stepRestBlend(relaxStopBlend, moving ? 0 : 1, d, REST_STOP_RATE);
    if(relaxCombatBlend < 0.0005) relaxCombatBlend = 0;
    if(relaxStopBlend < 0.0005) relaxStopBlend = 0;
  }

  function applyRelaxedIdlePose(){
    const P = playerMixerParts;
    if(!P.waist || !P.armL || !P.armR || !P.elbowL || !P.elbowR) return;
    /* 回避中と滞空中は Combat Idle と同じ理由で手を出さない ―― どちらも
       updateLocomotion が全身の専用ポーズを書いている */
    if(state.dodging || !state.grounded) return;
    const w = relaxStopBlend * (1 - relaxCombatBlend);
    if(w <= 0.002) return;

    const cur = {
      waist:[P.waist.rotation.x, P.waist.rotation.y, P.waist.rotation.z],
      shL:[P.armL.rotation.x, P.armL.rotation.y, P.armL.rotation.z],
      shR:[P.armR.rotation.x, P.armR.rotation.y, P.armR.rotation.z],
      elL:P.elbowL.rotation.x, elR:P.elbowR.rotation.x,
      hipL:P.legL ? P.legL.rotation.x : 0, hipR:P.legR ? P.legR.rotation.x : 0,
      hipLz:P.legL ? P.legL.rotation.z : 0, hipRz:P.legR ? P.legR.rotation.z : 0,
      kneeL:P.kneeL ? P.kneeL.rotation.x : 0, kneeR:P.kneeR ? P.kneeR.rotation.x : 0,
      // 上記「cur に入れてある理由」を参照
      wep: activeStance(rigKeyOf(state.classDef), state.usingAltWeapon).wep,
      drop: -_poseShift.y
    };

    const st = activeRelaxedStance(rigKeyOf(state.classDef), state.usingAltWeapon, state.job);
    const prof = relaxedIdleProfile(state.classDef.key, state.job);
    // 組み立ては core/relaxed-idle.js。揺れの式そのものは Combat Idle と
    // 共有しており(combatIdleOffsets)、振幅の表だけが別
    const built = buildRelaxedIdleTarget(st, prof, strideT, 1, state.job);
    applyPose(blendPose(cur, built.target, w));
    // 腰の横移動(重心)。applyPose が扱わないチャンネルなので、
    // Combat Idle が置いた目標値へ同じウェイトで寄せる
    combatIdleWaistTarget += (built.idle.waistShift - combatIdleWaistTarget) * w;
  }

  /* Debug Motion Preview 用の読み取り(14-hud-boot.js の
     motionPanelSnapshot から、デバッグモードのときだけ)。
     ここは何も書き換えない ―― 見るだけの関数。 */
  function motionRigSnapshot(){
    const P = playerMixerParts;
    if(!P || !P.armL || !P.armR || !P.elbowL || !P.elbowR) return null;
    return {
      relaxWeight: relaxStopBlend * (1 - relaxCombatBlend),
      stopBlend: relaxStopBlend,
      combatBlend: relaxCombatBlend,
      // 移動中の腕の基準ウェイト(0 = 休め, 1 = 構え)。停止中は null(13 の updateLocomotion)
      walkArmW: P.walkArmW != null ? P.walkArmW : null,
      ...motionBodySnapshot(P),
      shL:[P.armL.rotation.x, P.armL.rotation.y, P.armL.rotation.z],
      shR:[P.armR.rotation.x, P.armR.rotation.y, P.armR.rotation.z],
      elL: P.elbowL.rotation.x, elR: P.elbowR.rotation.x,
      wep: P.weapon ? [P.weapon.rotation.x, P.weapon.rotation.y, P.weapon.rotation.z] : null,
    };
  }

  /* 体格の読み取り(CHARACTER-VIS-001 T-2)。motionRigSnapshot と同じく
     見るだけ。頭身・全高・横幅は BUILD の絶対値から、手の高さは左右の手の
     ワールド Y の高い方を足元基準で測る。肩の外幅 = 2·(chest + shoulderOut
     + upper)、腰の外幅 = 2·hipR·1.10(PELVIS_SECTION_RATIOS.hip の widthMul) */
  const _bodyHandW = new THREE.Vector3();
  function motionBodySnapshot(P){
    const B = P.build;
    if(!B) return {};
    const top = B.hipY + B.height + B.headGap + B.headR;
    let handY = null;
    if(P.handL && P.handR && player){
      player.updateMatrixWorld(true);
      const yL = P.handL.getWorldPosition(_bodyHandW).y;
      const yR = P.handR.getWorldPosition(_bodyHandW).y;
      handY = Math.max(yL, yR) - player.position.y;
    }
    const shoulderW = 2 * (B.chest + B.shoulderOut + B.upper);
    const hipW = 2 * B.hipR * PELVIS_SECTION_RATIOS.hip.widthMul;
    /* 衣服の構築数(CHARACTER-VIS-001 T-4 HDR-T4-14)。makeGarmentLoft /
       makeOpenGarmentLoft で作った衣服のうち、実際に見えているメッシュの数
       (親まで含めて visible)。上位職で隠した部品は数えない */
    let cloth = null;
    if(player){
      cloth = 0;
      player.traverseVisible(o=>{ if(o.isMesh && o.geometry && o.geometry.userData && o.geometry.userData.garment) cloth++; });
    }
    /* 配色(CHARACTER-VIS-001 T-5)。applyPlayerPalette() が役割別 Material に
       書いた色(userData.paletteHex)を読む ―― 表の値ではなく Material の実際の値 */
    let pal = null;
    const R = playerMixerParts.roleMats;
    if(player && R){
      const v = m => (m && m.userData && m.userData.paletteHex != null) ? m.userData.paletteHex : null;
      pal = { key: playerMixerParts.paletteKey || null,
        main: v(R.main), sub: v(R.sub), accent: v(R.accent), layer: v(R.layer),
        hat: v(R.hat), trim: v(R.trim), boot: v(R.boot) };
    }
    /* 輪郭線の確認(CHARACTER-VIS-001 T-7、P-D7)。武器(オフハンド含む)と上位職の
       装飾のうち、見えているメッシュで輪郭線 / X 線シェルが付いていない数。
       エフェクト(userData.noOutline、特殊武器のオーラ)は対象外 ―― 全メッシュを
       機械的に数えるのではなく、T-7 の対象だけを数える */
    let outl = null;
    if(player){
      const P = playerMixerParts;
      const aura = P.weaponAura;
      const inAura = n => { for(let o = n; o; o = o.parent){ if(o === aura) return true; } return false; };
      const count = roots => {
        const seen = new Set();
        let target = 0, missing = 0, xrayMissing = 0;
        roots.forEach(r => {
          if(!r) return;
          r.traverseVisible(n => {
            if(!n.isMesh || seen.has(n)) return;
            seen.add(n);
            const u = n.userData || {};
            if(u.isOutline || u.isXray || u.noOutline || (aura && inAura(n))) return;
            target++;
            if(!n.children.some(c => c.userData && c.userData.isOutline)) missing++;
            if(!n.children.some(c => c.userData && c.userData.isXray)) xrayMissing++;
          });
        });
        return { target, missing, xrayMissing };
      };
      outl = { wep: count([P.weapon, P.offhandWeapon]), deco: count(P.jobDecorMeshes || []) };
    }
    /* 描画の量(CHARACTER-VIS-002 T-0)。player の中で見えているメッシュのうち、本体
       (輪郭線・X 線シェル以外)の数・全体の数(1 メッシュ = 1 回の描画)・三角形の数・
       本体の固有 Material の数。描画回数の予算を E2E で見張るための検証用 */
    let mesh = null;
    if(player){
      let body = 0, total = 0, tris = 0;
      const mats = new Set();
      player.traverseVisible(o=>{
        if(!o.isMesh || !o.geometry) return;
        if(!o.layers.isEnabled(0)) return;   // 描画の層から外したメッシュ(新メイン衣装の間のレガシーの体)は描かれない
        total++;
        const g = o.geometry;
        tris += g.index ? g.index.count/3 : (g.attributes.position ? g.attributes.position.count/3 : 0);
        if(o.userData && (o.userData.isOutline || o.userData.isXray)) return;
        body++;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m=>{ if(m) mats.add(m); });
      });
      mesh = { body, total, tris: Math.round(tris), mats: mats.size };
    }
    return {
      headsTall: top / (2 * B.headR), stature: top, handY, beltY: B.hipY,
      shoulderW, shoulderRatio: shoulderW / top, shoulderPerHead: shoulderW / (2 * B.headR),
      hipW, hipRatio: hipW / top, cloth, pal, outl, mesh,
    };
  }

  /* =========================================================
     VISUAL FREEZE ―― デバッグモード専用の「見た目だけの静止」

     目的は資料 4 章のとおり、Draw / Attack / Dodge / Sheathe のような
     一瞬しか映らない姿勢を目視することにある。

     ■ なぜ「ゲームを止める」のではなくこうしたか
     state.paused を立てれば確かに絵は止まるが、それは updateInput /
     updatePlayer / updateEnemies もろとも止める ―― つまり「止めた状態」
     そのものが通常プレイには存在しない状態で、そこで見えた姿勢が実際の
     プレイ中の姿勢である保証が無い。攻撃の途中で止めたければ、攻撃が
     途中のまま進行し続けていないと意味がない。

     そこでここでは **リグのローカル変換だけ** を捕まえて、毎フレーム
     書き戻す。state.swingT もヒット判定も敵 AI も一切止まらない ――
     裏ではダメージも入るし、クリップの時間も進む。凍っているのは
     player 以下の見た目だけで、ゲームロジックには何も足していない。

     ■ 何を凍らせ、何を凍らせないか
       凍らせる : player 以下の全ピボットの position / rotation / scale
                  (腰・肩・肘・頭・目・武器・弓の弦……漏れが出ないよう、
                   名前で列挙せず traverse で全部取る)
       凍らせない: player.position.x / z ―― ここは state.pos そのもので、
                  固定するとキャラクターが世界の中で動けなくなる。
                  「姿勢を見る」目的には要らない。y だけは踏み込みと
                  沈み込み(_poseShift)が乗るので凍らせる。

     デバッグモード(state.debugMode)が落ちた時点で自動的に解除する。
     通常プレイでは state.motionFreeze が常に false のまま一度も
     触られないので、captureMotionFreeze / applyMotionFreeze は
     最初の if で即 return する。
  ========================================================= */
  let motionFreezeSnapshot = null;

  function toggleMotionFreeze(){
    if(!state.debugMode) return;               // デバッグモード以外では何もしない
    state.motionFreeze = !state.motionFreeze;
    if(!state.motionFreeze) motionFreezeSnapshot = null;
    spawnToast(state.motionFreeze
      ? '❄️ Visual Freeze ON(見た目だけ固定 / ゲームは進行中)'
      : '❄️ Visual Freeze OFF');
  }

  function clearMotionFreeze(){
    state.motionFreeze = false;
    motionFreezeSnapshot = null;
  }

  /* updateLocomotion の最後(ポーズ・視線・グリップ・弓弦がすべて
     書き終わった後)から呼ばれる。凍結中でなければ何もしない。 */
  function applyMotionFreeze(){
    if(!state.motionFreeze || !player) return;
    if(!state.debugMode){ clearMotionFreeze(); return; }
    if(!motionFreezeSnapshot){
      // 凍結を始めた最初のフレーム。今の姿勢をそのまま捕まえる
      const snap = [];
      player.traverse(o=>{
        snap.push({
          o,
          px:o.position.x, py:o.position.y, pz:o.position.z,
          rx:o.rotation.x, ry:o.rotation.y, rz:o.rotation.z,
          sx:o.scale.x, sy:o.scale.y, sz:o.scale.z,
        });
      });
      motionFreezeSnapshot = snap;
      return;
    }
    for(let i=0;i<motionFreezeSnapshot.length;i++){
      const e = motionFreezeSnapshot[i];
      const o = e.o;
      if(o === player){
        // ルートは向きと高さだけ。x/z はワールド座標なので触らない(上記)
        o.position.y = e.py;
        o.rotation.set(e.rx, e.ry, e.rz);
        continue;
      }
      o.position.set(e.px, e.py, e.pz);
      o.rotation.set(e.rx, e.ry, e.rz);
      o.scale.set(e.sx, e.sy, e.sz);
    }
    player.updateMatrixWorld(true);
  }

  /* =========================================================
