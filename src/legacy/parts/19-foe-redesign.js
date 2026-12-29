  /* =========================================================
     敵・ボスの造形の再設計(ROAD-ENEMY-DESIGN-001。設計 .ai/design/ROAD-ENEMY-DESIGN-001-design.md)

     道・神殿・水路・温室の通常の敵は、どれも buildEnemy の「丸い胴に四本の棒の脚」へ角・尾・葉を少し足しただけで、
     色を隠すとシルエットが同じだった(変更前の撮影)。ここでは種類(テーマ)ごとに体そのものを作り直す:
       獣(beast)  … 道の獣・大角(最終戦)・訓練場の既定。胸の深い胴・関節で曲がる脚・頭蓋と顎・耳・尾。見た目の型(look)で体型を変える
       石(stone)  … 神殿の石兵・道の遺構の番人・古き守り手。切り出した石の守衛獣(狛犬の型)。刻みの面・柱の脚・石の鬣
       水棲(eel)  … 水路の鰻・道の水辺の魔物・淵の大鰻。鎌首をもたげる長い胴・顎・背鰭。脚は無い
       植物(plant)… 温室の植物。根の脚で歩く球根・花の顎・葉の襟
     役割の印は今までと同じ約束をテーマの形で持つ: 突進 = 前を向いた角・牙(骨の色)、射撃 = 光る先端を高く掲げる(尾・疑似餌・莢)、
     守り = 前に構える盾(テーマの形。体幹で光る・崩れると垂れるのは金属の盾と同じ経路 M.guardVisual / M.guardMat)。

     変えないもの: 当たりの半径(M.hitRadius に作り直す前の値をそのまま渡す)・AI・攻撃・予兆の時間・数値・配置。
     胴(body)は被弾の白い光・溜めの膨らみが乗る物のまま(材質は buildEnemy の bodyMat)。脚は M.legs の腰の Group のまま
     (歩きの振り・怯みの折れ・押し倒しの戻しが今までどおり効く。腰の高さは legRoot で持ち上げる: 腰の y は毎フレーム 0.24 に置かれるため)。
     共有: 形(Geometry)は型ごとに 1 回だけ作って全個体で共有、色の材質は色ごとに共有。個体ごとの材質は胴と、予兆で光る部品だけ。
     点光源は使わない(旧い射撃の尾は 1 体に 2 個の点光源を足していた)。
  ========================================================= */
  const fdCache = new Map();
  function fdGeo(key, make){ let g = fdCache.get(key); if(!g){ g = make(); fdCache.set(key, g); } return g; }
  function fdMat(key, make){ return fdGeo('mat:' + key, make); }
  function fdStd(color, rough, metal){
    return fdMat(`std:${color}:${rough}:${metal || 0}`, ()=> new THREE.MeshStandardMaterial({color, roughness:rough, metalness:metal || 0}));
  }
  // 予兆で光る部品(個体ごと: 一体の予兆で全員が光らない)
  function fdGlow(color, base){ return new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:base == null ? 0.5 : base, roughness:0.45}); }
  function fdShade(hex, k){ const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); }
  function fdMix(a, b, t){ const c = new THREE.Color(a); c.lerp(new THREE.Color(b), t); return c.getHex(); }
  function fdPart(parent, geo, mat, x, y, z, o){
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    o = o || {};
    if(o.rx) m.rotation.x = o.rx; if(o.ry) m.rotation.y = o.ry; if(o.rz) m.rotation.z = o.rz;
    if(o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
    m.castShadow = !!o.shadow;
    if(o.outline) m.userData.villageOutline = true;   // 輪郭線・透視の殻は大きな部品にだけ(buildEnemy の filter)
    else m.userData.noOutline = true;
    parent.add(m);
    return m;
  }
  function fdPivot(parent, x, y, z){ const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; }
  const FD_BONE = 0xd9ccb0, FD_CLAW = 0x2a241e, FD_NOSE = 0x1a1410;

  /* 作り直す前の当たりの半径(buildEnemy の measureHitRadius が旧い胴から出していた値。unit で旧い式と照合する)。
     旧い胴: 球 0.36 を scale で伸ばす(石は箱 0.66×0.5×0.82)。半径 = 外接球の半径 × max(|sx|, |sz|) */
  const FD_LEGACY_HIT = {
    beast: 0.36 * 1.2,                                        // scale (1, 0.78, 1.2)
    eel:   0.36 * 1.1,                                        // scale (0.85, 0.8, 1.1)
    plant: 0.36 * 0.95,                                       // scale (0.95, 1.1, 0.95)
    stone: Math.hypot(0.33, 0.25, 0.41),                      // BoxGeometry(0.66, 0.5, 0.82)
  };
  const FD_THEMES = { beast:true, stone:true, eel:true, plant:true };
  /* dressEnemy から: このテーマを作り直すか(訓練用のカカシは buildEnemy の後処理で胴と頭だけを残すので、旧い形のまま) */
  function fdRedesigns(theme, variant){ return !!FD_THEMES[theme] && !variant.dummy; }

  /* buildEnemy が作った四本の棒の脚を外し、腰を持ち上げた新しい脚の受け口を作る。
     腰の Group は M.legs の順(BL, BR, FL, FR)。前と後ろで腰の高さを変えられるよう、根を 2 つに分ける */
  function fdLegRig(g, M, rearHipY, frontHipY){
    M.legs.forEach(l=>{ if(l.parent) l.parent.remove(l); });
    M.legs = [];
    const rear = fdPivot(g, 0, rearHipY - 0.24, 0), front = fdPivot(g, 0, frontHipY - 0.24, 0);
    M.legRoots = [rear, front];
    return { rear, front };
  }
  function fdAddLeg(root, M, x, z, geo, mat, outline){
    const hip = fdPivot(root, x, 0.24, z);
    fdPart(hip, geo, mat, 0, 0, 0, {shadow:true, outline});
    M.legs.push(hip);
    return hip;
  }

  /* ---- 獣の部品の形(長さ・太さで共有) ---- */
  function fdPaw(h, r, hoof){
    const y = -h;
    if(hoof) return sweptForm({pts:[[0, y + 0.09, 0.005, r * 0.62, r * 0.62], [0, y + 0.04, 0.012, r * 0.8, r * 0.85], [0, y + 0.012, 0.018, r * 0.86, r * 0.92]],
      radial:7, start:'open', end:'flat', up:[0, 0, 1], stations:5});
    return sweptForm({pts:[[0, y + 0.032, -0.02, r * 0.78, 0.034], [0, y + 0.034, 0.035, r * 0.95, 0.036], [0, y + 0.026, 0.085, r * 0.74, 0.024]],
      radial:7, start:'round', end:'round', squash:0.85, stations:6});
  }
  // 前脚: 肩(胴に埋まる)→ 前腕 → 手首 → 足先。背骨は下へ、断面の縦は前後(up = z)
  function fdFrontLegGeo(h, r, hoof){
    return fdGeo(`fd.fleg:${h.toFixed(2)}:${r.toFixed(3)}:${!!hoof}`, ()=> weldForms([
      [sweptForm({pts:[[0, 0.06, -0.01, r * 1.25, r * 1.5], [0, -h * 0.36, 0.012, r * 0.92, r * 1.08], [0, -h * 0.62, -0.006, r * 0.6, r * 0.7],
        [0, -h * 0.88, 0.012, r * 0.5, r * 0.56], [0, -h + (hoof ? 0.08 : 0.03), 0.02, r * 0.56, r * 0.5]], radial:7, start:'round', end:'flat', up:[0, 0, 1], stations:10}), 0, 0, 0],
      ...(hoof ? [] : [[fdPaw(h, r, false), 0, 0, 0]]),
    ]));
  }
  // 後脚: 腿(大きい)→ 飛節(後ろへ折れる)→ 足先。獣らしい「く」の字
  function fdRearLegGeo(h, r, hoof){
    return fdGeo(`fd.rleg:${h.toFixed(2)}:${r.toFixed(3)}:${!!hoof}`, ()=> weldForms([
      [sweptForm({pts:[[0, 0.08, 0.03, r * 1.55, r * 1.85], [0, -h * 0.3, -0.05, r * 1.05, r * 1.3], [0, -h * 0.58, -0.1, r * 0.6, r * 0.68],
        [0, -h * 0.86, -0.03, r * 0.5, r * 0.55], [0, -h + (hoof ? 0.08 : 0.03), 0.005, r * 0.56, r * 0.5]], radial:7, start:'round', end:'flat', up:[0, 0, 1], stations:10}), 0, 0, 0],
      ...(hoof ? [] : [[fdPaw(h, r, false), 0, 0, 0]]),
    ]));
  }

  /* 獣の型。数値はどれも見た目だけ(当たり・速さは配置の表のまま)。
     torso: 胴の長さ L・半径 rx/ry・前(胸)と後ろ(腰)の高さ fy/ry0・胸の大きさ chest・肩の瘤 hump
     legs: 前後の腰の高さ(= 脚の長さ)と太さ。head: 頭蓋 hr・鼻面の長さ ml と太さ mr・首の付け根 neck [y, z]
     ears / horn / mane / tail: 部品の型(下の fdBeast* が読む) */
  const FD_BEAST_LOOKS = {
    // 既定(道の山の獣 F2-2 / F4・訓練場の Arena): 狼と猪の間。首の鬣・前へ反る角
    beast:     {torso:{L:0.74, rx:0.2, ry:0.22, fy:0.04, ry0:0.0, chest:1.12, hump:0.03}, legs:{rearH:0.42, frontH:0.45, r:0.062},
                head:{hr:0.12, ml:0.17, mr:0.065, neck:[0.13, 0.4]}, ears:'point', horn:'curve', mane:'ruff', tail:'brush'},
    // 道喰らい(宿場): 低く長い鬣犬の型。肩が高く腰が落ちる・長い鼻面・首の古い革紐・ぼろぼろの耳・短い眉の角
    roadEater: {torso:{L:0.86, rx:0.18, ry:0.2, fy:0.07, ry0:-0.05, chest:1.15, hump:0.05}, legs:{rearH:0.34, frontH:0.42, r:0.058},
                head:{hr:0.11, ml:0.24, mr:0.06, neck:[0.12, 0.44]}, ears:'round', horn:'brow', mane:'crest', tail:'thin', strap:true},
    // 原野の群れ: 細身で脚が長い速い獣(羚羊と狼)。深い胸・細い腰・後ろへ流れる長い耳・細く鋭い角
    moorBeast: {torso:{L:0.68, rx:0.15, ry:0.18, fy:0.05, ry0:0.02, chest:1.18, hump:0.01}, legs:{rearH:0.52, frontH:0.54, r:0.05},
                head:{hr:0.1, ml:0.17, mr:0.05, neck:[0.17, 0.36]}, ears:'long', horn:'spike', mane:'none', tail:'flag'},
    // 岩陰の大牙(強敵): 猪。分厚い胴・高い肩の瘤・短く太い脚・下顎から上へ反る大きな牙・背に岩の板
    rockFang:  {torso:{L:0.82, rx:0.26, ry:0.27, fy:0.07, ry0:-0.03, chest:1.15, hump:0.08}, legs:{rearH:0.3, frontH:0.33, r:0.078},
                head:{hr:0.13, ml:0.15, mr:0.085, neck:[0.04, 0.44], low:0.1}, ears:'small', horn:'tusk', mane:'crest', tail:'thin', rock:true},
    // 大きな獣(森の外周): 熊のような重い体・肩から首の厚い毛・太く短い角
    bigBeast:  {torso:{L:0.8, rx:0.25, ry:0.26, fy:0.06, ry0:0.0, chest:1.15, hump:0.07}, legs:{rearH:0.4, frontH:0.42, r:0.078},
                head:{hr:0.13, ml:0.13, mr:0.08, neck:[0.1, 0.42]}, ears:'small', horn:'thick', mane:'shag', tail:'thin'},
    // 射撃の獣(宿場): 低く這う蜥蜴の型。平たい頭・膨らむ喉(光る)・背の棘の列・背へ高く反り上がる尾の先が光る
    spitBeast: {torso:{L:0.9, rx:0.2, ry:0.15, fy:0.02, ry0:0.0, chest:1.05, hump:0.0}, legs:{rearH:0.26, frontH:0.27, r:0.056, splay:0.06},
                head:{hr:0.11, ml:0.12, mr:0.075, neck:[0.05, 0.47], flat:true}, ears:'none', horn:'none', mane:'spines', tail:'stinger', throat:true},
    // 射撃の獣(旧道・谷・地下): 同じ這う型に、首の襟巻き(広がる鰭)
    spitter:   {torso:{L:0.9, rx:0.2, ry:0.15, fy:0.02, ry0:0.0, chest:1.05, hump:0.0}, legs:{rearH:0.26, frontH:0.27, r:0.056, splay:0.06},
                head:{hr:0.11, ml:0.12, mr:0.075, neck:[0.05, 0.47], flat:true}, ears:'none', horn:'none', mane:'frill', tail:'stinger', throat:true},
    // 高原の大角(道の最終戦。×2.1): 気高い高原の獣。長い脚と蹄・胸から垂れる長い毛・巻いた大きな角・穏やかな目
    bigHorn:   {torso:{L:0.8, rx:0.21, ry:0.24, fy:0.06, ry0:0.02, chest:1.15, hump:0.04}, legs:{rearH:0.5, frontH:0.53, r:0.06, hoof:true},
                head:{hr:0.11, ml:0.15, mr:0.068, neck:[0.2, 0.38]}, ears:'small', horn:'spiral', mane:'beard', tail:'flag', calmEyes:true},
  };
  const FD_RANGED = { fire:true, kite:true, turret:true };

  function fdBeastTorsoGeo(key, T){
    return fdGeo(`fd.torso:${key}`, ()=>{
      const z0 = -T.L / 2, z1 = T.L / 2;
      return sweptForm({pts:[
        [0, T.ry0, z0, T.rx * 0.62, T.ry * 0.62],
        [0, T.ry0 + 0.01, z0 + T.L * 0.2, T.rx * 0.95, T.ry * 0.9],
        [0, (T.ry0 + T.fy) / 2 - 0.01, 0, T.rx * 0.84, T.ry * 0.82],
        [0, T.fy + T.hump * 0.6, z1 - T.L * 0.24, T.rx * T.chest, T.ry * T.chest],
        [0, T.fy + T.hump * 0.4, z1 - 0.02, T.rx * 0.74 * T.chest, T.ry * 0.86 * T.chest],
      ], radial:10, start:'round', end:'round', squash:0.12, stations:12});
    });
  }

  /* 獣(道の獣・大角・既定)。look は variant.look(道の表)。無ければ既定の型 */
  function fdDressBeast(g, body, variant, atkType, M){
    const look = FD_BEAST_LOOKS[variant.look] ? variant.look : (variant.road2Look || 'beast');
    const L = FD_BEAST_LOOKS[look] || FD_BEAST_LOOKS.beast;
    const T = L.torso, LG = L.legs, H = L.head;
    const col = variant.color;
    const bodyMat = body.material;
    bodyMat.roughness = 0.82; bodyMat.emissiveIntensity = Math.min(bodyMat.emissiveIntensity, 0.06);
    const furDark = fdStd(fdShade(col, 0.55), 0.95);
    const bone = fdStd(FD_BONE, 0.55);
    const claw = fdStd(FD_CLAW, 0.6);
    M.fdKind = 'beast'; M.fdLook = look;
    M.noHorns = true; M.noFireTail = true; M.noEars = true;

    // ---- 胴: 胸が深く腰が細い。胴の中心の高さ = 後ろの腰の高さ + 少し ----
    const torsoY = LG.rearH + T.ry * 0.25;
    body.geometry = fdBeastTorsoGeo(look, T);
    body.scale.set(1, 1, 1);
    body.position.set(0, torsoY, 0);

    // ---- 脚 ----
    const rearHipY = torsoY + T.ry0 - T.ry * 0.25, frontHipY = torsoY + T.fy - T.ry * 0.2;
    const rig = fdLegRig(g, M, rearHipY, frontHipY);
    const fh = frontHipY, rh = rearHipY;
    const fGeo = fdFrontLegGeo(fh, LG.r, LG.hoof), rGeo = fdRearLegGeo(rh, LG.r, LG.hoof);
    const sx = T.rx * 0.6 + (LG.splay || 0);
    const zr = -T.L / 2 + T.L * 0.2, zf = T.L / 2 - T.L * 0.24;
    [[-sx, zr, rig.rear, rGeo], [sx, zr, rig.rear, rGeo], [-sx, zf, rig.front, fGeo], [sx, zf, rig.front, fGeo]].forEach(([x, z, root, geo])=>{
      const hip = fdAddLeg(root, M, x, z, geo, bodyMat, true);
      if(LG.splay) hip.children[0].rotation.z = (x < 0 ? -1 : 1) * 0.28;   // 這う獣は脚を外へ張る
      if(LG.hoof){
        const hoofGeo = fdGeo(`fd.hoof:${(root === rig.rear ? rh : fh).toFixed(2)}:${LG.r}`, ()=> fdPaw(root === rig.rear ? rh : fh, LG.r, true));
        fdPart(hip, hoofGeo, claw, 0, 0, 0);
      }
    });

    // ---- 首と頭 ----
    const neckY = torsoY + T.fy + H.neck[0], neckZ = H.neck[1];
    M.neck.position.set(0, neckY - (H.low || 0), neckZ);
    const hr = H.hr * 1.2;
    M.head.geometry = fdGeo(`fd.skull:${look}`, ()=> sweptForm({pts:[[0, 0.0, -hr * 0.95, hr * 0.7, hr * 0.72], [0, 0.02, -hr * 0.2, hr, hr * (H.flat ? 0.7 : 0.92)],
      [0, 0.0, hr * 0.55, hr * 0.82, hr * (H.flat ? 0.55 : 0.72)]], radial:9, start:'round', end:'round', stations:8}));
    M.head.position.set(0, 0, 0); M.head.scale.set(1, 1, 1);
    const ml = H.ml * 1.1, mr = H.mr * 1.2;
    M.snout.geometry = fdGeo(`fd.muzzle:${look}`, ()=> sweptForm({pts:[[0, 0, 0, mr * 1.15, mr * 1.0], [0, -0.008, ml * 0.55, mr * 0.9, mr * 0.78], [0, -0.016, ml, mr * 0.62, mr * 0.52]],
      radial:8, start:'round', end:'round', squash:0.25, stations:7}));
    M.snout.rotation.set(0, 0, 0); M.snout.scale.set(1, 1, 1);
    M.snout.position.set(0, -hr * 0.22, hr * 0.42);
    // 下顎(突進の溜めで開く: fdUpdateBeast)
    const jawPivot = fdPivot(M.neck, 0, -hr * 0.5, hr * 0.22);
    fdPart(jawPivot, fdGeo(`fd.jaw:${look}`, ()=> sweptForm({pts:[[0, 0, 0, mr * 0.9, mr * 0.45], [0, -0.01, ml * 0.6, mr * 0.72, mr * 0.38], [0, -0.004, ml * 1.02, mr * 0.45, mr * 0.28]],
      radial:7, start:'round', end:'round', stations:6})), bodyMat, 0, 0, 0, {rx:0.08});
    M.fdJaw = jawPivot;
    // 鼻先・眉(暗い色)。鼻は鼻面の先
    fdPart(M.neck, fdGeo('fd.nose', ()=> sweptForm({pts:[[0, 0, 0, 0.03, 0.022], [0, 0, 0.025, 0.026, 0.018]], radial:7, stations:3})), fdStd(FD_NOSE, 0.4),
      0, -hr * 0.22 + 0.005, hr * 0.42 + ml - 0.005);
    // 目: 頭蓋の前の横。突進の敵は赤(buildEnemy の約束)。大角は穏やかな琥珀
    M.eyes.forEach((e, i)=>{
      const s = i === 0 ? -1 : 1;
      e.position.set(s * hr * 0.6, hr * 0.28, hr * 0.42);
      e.scale.set(0.8, H.flat ? 0.55 : 0.75, 0.8);
      if(L.calmEyes){ e.material = fdMat('fd.calmEye', ()=> new THREE.MeshBasicMaterial({color:0x3a2a12})); }
    });
    // 眉の稜(目の上の影を作る: 獣の顔が「球に点」に見えない)
    fdPart(M.neck, fdGeo(`fd.brow:${look}`, ()=> sweptForm({pts:[[-hr * 0.75, 0, 0, 0.026, 0.02], [0, hr * 0.12, 0.02, 0.034, 0.024], [hr * 0.75, 0, 0, 0.026, 0.02]],
      radial:6, stations:7, up:[0, 1, 0]})), furDark, 0, hr * 0.42, hr * 0.32);

    // ---- 耳 ----
    const ear = (len, wid, tilt, back, rough)=> fdGeo(`fd.ears:${look}`, ()=>{
      const b = bladeForm({len, width:wid, thick:0.03, cup:0.25, bend:0.25, widest:rough ? 0.55 : 0.35, segL:4, segW:3});
      return weldForms([[b, -hr * 0.55, hr * 0.55, -hr * 0.25, -Math.PI / 2 + back, 0, tilt], [b, hr * 0.55, hr * 0.55, -hr * 0.25, -Math.PI / 2 + back, 0, -tilt]]);
    });
    const earGeo = L.ears === 'point' ? ear(0.12, 0.08, 0.35, 0.25)
                 : L.ears === 'round' ? ear(0.09, 0.09, 0.6, 0.15, true)
                 : L.ears === 'long' ? ear(0.17, 0.07, 0.75, 0.9)
                 : L.ears === 'small' ? ear(0.065, 0.06, 0.7, 0.4, true) : null;
    if(earGeo) M.fdEars = fdPart(M.neck, earGeo, bodyMat, 0, 0, 0);

    // ---- 突進の印: 前を向いた角・牙(骨の色) ----
    const hornGeo = fdBeastHornGeo(look, L.horn, hr, mr, ml);
    if(hornGeo) fdPart(M.neck, hornGeo, bone, 0, 0, 0, {shadow:L.horn === 'spiral'});

    // ---- 鬣・毛・棘(背の暗い色。胴の子: 溜めの膨らみと一緒に動く) ----
    const maneGeo = fdBeastManeGeo(look, L, T);
    if(maneGeo) fdPart(body, maneGeo, L.mane === 'spines' || L.mane === 'frill' ? fdStd(fdShade(col, 0.7), 0.7) : furDark, 0, 0, 0);
    if(L.rock){   // 岩陰の大牙: 背に食い込んだ岩の板
      fdPart(body, fdGeo('fd.rockplates', ()=> weldForms([
        [makeTrapezoidBox({topW:0.14, topD:0.12, botW:0.2, botD:0.18, height:0.09}), 0.05, T.fy + T.ry * 0.95, 0.12, 0.2, 0.4, 0.1],
        [makeTrapezoidBox({topW:0.12, topD:0.1, botW:0.18, botD:0.16, height:0.08}), -0.07, T.fy + T.ry * 0.9, -0.04, -0.15, -0.3, -0.2],
        [makeTrapezoidBox({topW:0.1, topD:0.09, botW:0.15, botD:0.13, height:0.07}), 0.03, T.ry * 0.85, -0.2, 0.1, 0.8, 0.15],
      ])), fdStd(0x6a665e, 0.95), 0, 0, 0);
    }
    if(L.strap){   // 道喰らい: 首の古い革紐と金具(人の道具の名残)
      fdPart(M.neck, fdGeo('fd.strap', ()=> new THREE.TorusGeometry(hr * 1.05, 0.018, 5, 12)), fdStd(0x3e2a1a, 0.9), 0, -hr * 0.35, -hr * 0.75, {rx:Math.PI / 2 + 0.35});
      fdPart(M.neck, fdGeo('fd.strapTag', ()=> new THREE.CylinderGeometry(0.03, 0.03, 0.012, 8)), fdStd(0x8a7a52, 0.45, 0.6), 0, -hr * 1.3, -hr * 0.45, {rx:Math.PI / 2 - 0.3});
    }

    // ---- 尾 ----
    const tailPivot = fdPivot(g, 0, torsoY + T.ry0 + T.ry * 0.35, -T.L / 2 + 0.04);
    const ranged = !!FD_RANGED[atkType];
    if(L.tail === 'stinger' || ranged){
      // 射撃の印: 背へ高く反り上がる尾、先に光る瘤(旧い「掲げた尾の光る先」と同じ約束)
      fdPart(tailPivot, fdGeo('fd.tail.stinger', ()=> sweptForm({pts:[[0, 0, 0, 0.07, 0.065], [0, 0.06, -0.2, 0.055, 0.05], [0, 0.26, -0.32, 0.042, 0.04], [0, 0.48, -0.26, 0.032, 0.03], [0, 0.58, -0.1, 0.026, 0.024]],
        radial:7, start:'round', end:'round', stations:12})), bodyMat, 0, 0, 0, {outline:true});
      const tip = fdPart(tailPivot, fdGeo('fd.tail.bulb', ()=> sweptForm({pts:[[0, 0, -0.03, 0.035, 0.035], [0, 0, 0.03, 0.06, 0.06], [0, 0, 0.09, 0.03, 0.03]], radial:8, stations:5, end:'point'})),
        fdGlow(variant.projColor || 0xff6a2a, 0.55), 0, 0.6, -0.08, {rx:-0.5});
      M.fdGlowParts = (M.fdGlowParts || []).concat([tip]);
    } else {
      const tg = L.tail === 'brush' ? ['fd.tail.brush', [[0, 0, 0, 0.05, 0.05], [0, -0.06, -0.14, 0.06, 0.06], [0, -0.16, -0.24, 0.055, 0.055], [0, -0.26, -0.28, 0.03, 0.03]]]
             : L.tail === 'flag' ? ['fd.tail.flag', [[0, 0, 0, 0.045, 0.04], [0, 0.05, -0.08, 0.05, 0.035], [0, 0.07, -0.15, 0.03, 0.02]]]
             : ['fd.tail.thin', [[0, 0, 0, 0.035, 0.035], [0, -0.08, -0.12, 0.025, 0.025], [0, -0.2, -0.18, 0.015, 0.015]]];
      fdPart(tailPivot, fdGeo(tg[0], ()=> sweptForm({pts:tg[1], radial:6, stations:8, end:L.tail === 'thin' ? 'point' : 'round'})), L.tail === 'thin' ? bodyMat : furDark, 0, 0, 0);
    }
    M.fdTail = tailPivot;
    // 喉(射撃の溜めで膨らんで光る)
    if(L.throat){
      M.fdThroat = fdPart(M.neck, fdGeo('fd.throat', ()=> sweptForm({pts:[[0, 0, -0.06, 0.05, 0.04], [0, -0.01, 0.02, 0.075, 0.06], [0, 0, 0.09, 0.04, 0.035]], radial:8, stations:6})),
        fdGlow(variant.projColor || 0xd8b060, 0.25), 0, -hr * 0.75, hr * 0.25);
    }
    M.hitRadius = FD_LEGACY_HIT.beast;
  }

  function fdBeastHornGeo(look, kind, hr, mr, ml){
    if(!kind || kind === 'none') return null;
    return fdGeo(`fd.horns:${look}`, ()=>{
      const pair = (geo, x, y, z, rx, ry, rz)=> [[geo, -x, y, z, rx, -ry, -rz], [geo, x, y, z, rx, ry, rz]];
      if(kind === 'curve'){   // 額から後ろへ伸び、先が前へ反る
        const h = hornForm({len:0.22, r0:0.034, curl:[0.2, 1.1], steps:5, radial:6});
        return weldForms(pair(h, hr * 0.45, hr * 0.6, -hr * 0.05, -0.9, 0.25, -0.35));
      }
      if(kind === 'brow'){    // 短い眉の角(前へ)
        const h = hornForm({len:0.1, r0:0.022, curl:[0, 0.6], steps:4, radial:6});
        return weldForms(pair(h, hr * 0.42, hr * 0.55, hr * 0.3, -0.4, 0.15, -0.25));
      }
      if(kind === 'spike'){   // 細く鋭い角(上と前へ)
        const h = hornForm({len:0.26, r0:0.02, curl:[0.05, 0.55], steps:5, radial:6});
        return weldForms(pair(h, hr * 0.35, hr * 0.62, 0, -0.35, 0.12, -0.18));
      }
      if(kind === 'thick'){   // 太く短く、横から前へ
        const h = hornForm({len:0.2, r0:0.05, curl:[0.4, 0.9], steps:5, radial:7});
        return weldForms(pair(h, hr * 0.6, hr * 0.45, -hr * 0.1, -0.6, 0.5, -1.0));
      }
      if(kind === 'tusk'){    // 下顎から上と前へ反る大きな牙
        const h = hornForm({len:0.2, r0:0.03, curl:[-0.25, 0.9], steps:5, radial:6});
        return weldForms(pair(h, mr * 0.8, -hr * 0.45, hr * 0.42 + ml * 0.55, 0.15, 0.2, -0.45));
      }
      if(kind === 'spiral'){  // 大角: 頭の横で後ろから下へ巻き、先が前を向く(遠目の印)
        const h = hornForm({len:0.3, r0:0.05, spiral:4.8, steps:10, radial:8});
        return weldForms(pair(h, hr * 0.55, hr * 0.5, -hr * 0.15, 0.25, 0.4, -0.75));
      }
      return null;
    });
  }

  function fdBeastManeGeo(look, L, T){
    const kind = L.mane;
    if(!kind || kind === 'none') return null;
    return fdGeo(`fd.mane:${look}`, ()=>{
      const parts = [];
      const z1 = T.L / 2;
      if(kind === 'ruff' || kind === 'shag' || kind === 'beard'){
        // 首から肩の毛: 前の上に重なる毛の房(後ろへ流れる)
        const n = kind === 'shag' ? 9 : 7;
        const tuft = bladeForm({len:kind === 'shag' ? 0.2 : 0.15, width:0.09, thick:0.03, bend:-0.3, cup:0.3, segL:4, segW:3});
        for(let i = 0; i < n; i++){
          const a = (i / (n - 1) - 0.5) * 2.4;
          parts.push([tuft, Math.sin(a) * T.rx * 0.9, T.fy + T.ry * (0.72 + Math.cos(a) * 0.25), z1 - 0.06 - Math.abs(a) * 0.02, -Math.PI + 0.5, a * 0.6, 0]);
        }
        if(kind === 'beard'){
          // 大角: 胸と腹から垂れる長い毛(高原の獣の「長い毛」)
          const long = bladeForm({len:0.26, width:0.15, thick:0.03, bend:0.15, cup:0.35, widest:0.3, segL:4, segW:3});
          for(let i = 0; i < 9; i++){
            const x = (i % 2 ? 1 : -1) * (0.03 + (i >> 1) * 0.045);
            const z = z1 - 0.06 - i * 0.07;
            parts.push([long, x, T.fy - T.ry * 0.55 - i * 0.004, z, Math.PI / 2 + 0.25, 0, x * 2]);
          }
        }
      } else if(kind === 'crest'){
        // 背の剛毛の列(首から腰へ、前ほど高い)
        const bristle = bladeForm({len:0.12, width:0.05, thick:0.02, bend:-0.4, segL:3, segW:2});
        for(let i = 0; i < 7; i++){
          const t = i / 6;
          const z = z1 - 0.04 - t * T.L * 0.8;
          const y = (T.fy + T.hump) * (1 - t) + T.ry0 * t + T.ry * (0.92 - t * 0.1);
          parts.push([bristle, 0, y, z, -Math.PI / 2 - 0.9, 0, 0, 1 - t * 0.5]);
        }
      } else if(kind === 'spines' || kind === 'frill'){
        // 背の棘の列(射撃の獣)
        const sp = hornForm({len:0.11, r0:0.022, curl:[0, -0.4], steps:3, radial:5});
        for(let i = 0; i < 6; i++){
          const t = i / 5;
          parts.push([sp, 0, T.ry * 0.85, T.L * 0.36 - t * T.L * 0.7, -0.35, 0, 0, 1 - Math.abs(t - 0.35) * 0.9]);
        }
        if(kind === 'frill'){
          // 首の襟巻き: 頭の後ろに扇に開く膜
          const fr = bladeForm({len:0.16, width:0.1, thick:0.012, cup:-0.2, widest:0.7, tipW:0.3, segL:3, segW:3});
          for(let i = 0; i < 5; i++){
            const a = (i / 4 - 0.5) * 2.6;
            parts.push([fr, Math.sin(a) * 0.08, T.fy + Math.cos(a) * 0.08, z1 + 0.04, -Math.PI / 2 + Math.cos(a) * 1.15, 0, -a]);
          }
        }
      }
      return parts.length ? weldForms(parts) : null;
    });
  }

  /* 毎フレーム(07 の updateMobAnim から): 尾の揺れ・耳・突進の溜めで顎を開く・射撃の溜めで喉と尾の先が光る。
     AI の状態を読むだけで、何も書かない */
  /* 宝箱の擬態: 胴を外した後に残る作り直しの部品(首から上・脚・尾など)を隠す。旧い形では胴と脚・頭だけだった */
  function fdHideForMimic(en){
    const M = en.mob;
    if(!M || !M.fdKind) return;
    (M.fdNodes || []).forEach(n => { n.visible = false; });
    if(M.neck) M.neck.visible = false;
    (M.legRoots || []).forEach(n => { n.visible = false; });
  }
  function fdUpdateMob(en, M, t, sw, moving, dt){
    if(M.fdKind === 'beast') fdUpdateBeast(en, M, t, sw, moving, dt);
    else if(M.fdKind === 'eel') fdUpdateEel(en, M, t, sw, moving, dt);
    else if(M.fdKind === 'plant') fdUpdatePlant(en, M, t, sw, moving, dt);
    else if(M.fdKind === 'stone') fdUpdateStone(en, M, t, sw, moving, dt);
  }
  function fdTelegraph(en){ return en.chargeState === 'telegraph' || (en.nearMoves && en.servantState === 'windup') ? 1 : 0; }
  function fdRangedCharge(en){ return en.fireCharging ? Math.min(1, (en.fireChargeT || 0) / 0.7 + 0.3) : 0; }
  function fdGlowPulse(M, k, base){
    if(!M.fdGlowParts) return;
    const P = M.fdGlowParts;   // 毎フレーム: 関数を作らない(for で回す)
    for(let i = 0; i < P.length; i++){ const m = P[i]; if(m.material && m.material.emissive) m.material.emissiveIntensity = base + k * 0.9; }
  }
  function fdUpdateBeast(en, M, t, sw, moving, dt){
    const tel = fdTelegraph(en), rc = fdRangedCharge(en);
    if(M.fdTail){
      M.fdTail.rotation.y = Math.sin(t * (moving ? 1.0 : 0.6)) * (moving ? 0.35 : 0.18);
      M.fdTail.rotation.x = -tel * 0.35 + (moving ? Math.sin(t * 2) * 0.05 : 0);
    }
    if(M.fdJaw){
      const want = tel * 0.42 + rc * 0.3;
      M.fdJaw.rotation.x += (want - M.fdJaw.rotation.x) * Math.min(1, dt * 10);
    }
    if(M.fdEars) M.fdEars.rotation.x = -tel * 0.25 + Math.sin(t * 0.7) * 0.02;   // 溜めで耳を伏せる
    if(M.fdThroat){
      const s = 1 + rc * 0.45;
      M.fdThroat.scale.set(s, s, 1 + rc * 0.2);
      M.fdThroat.material.emissiveIntensity = 0.25 + rc * 0.9;
    }
    fdGlowPulse(M, rc, 0.55);
  }

  /* dressEnemy から(fdRedesigns が真の時だけ) */
  function fdDress(theme, g, body, variant, atkType, M){
    const before = new Set(g.children);
    fdDressTheme(theme, g, body, variant, atkType, M);
    // 作り直しで群れに足した部品(脚の根・尾・背の板など)。宝箱の擬態(buildMimicVisual)が胴と一緒に隠す
    M.fdNodes = g.children.filter(c => !before.has(c) && c !== body);
  }
  function fdDressTheme(theme, g, body, variant, atkType, M){
    if(theme === 'beast') fdDressBeast(g, body, variant, atkType, M);
    else if(theme === 'stone') fdDressStone(g, body, variant, atkType, M);
    else if(theme === 'eel') fdDressEel(g, body, variant, atkType, M);
    else if(theme === 'plant') fdDressPlant(g, body, variant, atkType, M);
  }

  /* ---- 石: 切り出した石の守衛獣(神殿の石兵・道の遺構の番人・古き守り手) ----
     狛犬の型。刻んだ面(平らな陰影: 胴の材質を flatShading に)・柱の脚と台座の足・石の鬣・額の角(突進)・背に掲げた結晶の尾(射撃)・
     石の板の盾(守り)。目は細い光の筋(突進は赤のまま)。脇腹に細い文様の光。重く踏む(M.heavy) */
  const FD_STONE_LOOKS = {
    temple:      {torso:{L:0.78, rx:0.26, ry:0.24, fy:0.08, ry0:-0.02, chest:1.1, hump:0.04}, legs:{rearH:0.34, frontH:0.4, r:0.085}, hr:0.15},
    jumper:      {torso:{L:0.72, rx:0.22, ry:0.21, fy:0.0, ry0:0.06, chest:1.08, hump:0.02}, legs:{rearH:0.44, frontH:0.36, r:0.075}, hr:0.14, fin:true},
    warden:      {torso:{L:0.8, rx:0.27, ry:0.25, fy:0.08, ry0:-0.02, chest:1.12, hump:0.05}, legs:{rearH:0.35, frontH:0.41, r:0.09}, hr:0.15, cracks:true},
    mossStone:   {torso:{L:0.8, rx:0.28, ry:0.26, fy:0.08, ry0:-0.02, chest:1.12, hump:0.06}, legs:{rearH:0.35, frontH:0.41, r:0.092}, hr:0.15, moss:true},
    oldGuardian: {torso:{L:0.82, rx:0.28, ry:0.26, fy:0.1, ry0:-0.02, chest:1.14, hump:0.07}, legs:{rearH:0.36, frontH:0.43, r:0.095}, hr:0.16, moss:true, antlers:true, stele:true},
  };
  function fdStoneLook(variant, atkType){
    if(FD_STONE_LOOKS[variant.look]) return variant.look;
    if(atkType === 'jumper') return 'jumper';
    return 'temple';
  }
  function fdDressStone(g, body, variant, atkType, M){
    const look = fdStoneLook(variant, atkType);
    const L = FD_STONE_LOOKS[look], T = L.torso, LG = L.legs;
    const col = variant.color;
    const bodyMat = body.material;
    bodyMat.roughness = 0.92; bodyMat.flatShading = true; bodyMat.emissiveIntensity = Math.min(bodyMat.emissiveIntensity, 0.05); bodyMat.needsUpdate = true;
    const darkStone = fdMat(`fd.stoneDark:${col}`, ()=> new THREE.MeshStandardMaterial({color:fdShade(col, 0.62), roughness:0.95, flatShading:true}));
    const paleStone = fdMat(`fd.stonePale:${col}`, ()=> new THREE.MeshStandardMaterial({color:fdMix(col, 0xf2ead8, 0.35), roughness:0.88, flatShading:true}));
    const runeCol = variant.projColor || 0xffd27a;
    const rune = fdMat(`fd.rune:${runeCol}`, ()=> new THREE.MeshStandardMaterial({color:runeCol, emissive:runeCol, emissiveIntensity:0.55, roughness:0.5}));
    M.fdKind = 'stone'; M.fdLook = look;
    M.noHorns = true; M.noFireTail = true; M.noEars = true;
    M.heavy = true;

    const torsoY = LG.rearH + T.ry * 0.25;
    body.geometry = fdGeo(`fd.stoneTorso:${look}`, ()=>{
      const z0 = -T.L / 2, z1 = T.L / 2;
      return sweptForm({pts:[[0, T.ry0, z0, T.rx * 0.7, T.ry * 0.66], [0, T.ry0 + 0.01, z0 + T.L * 0.22, T.rx * 0.95, T.ry * 0.9], [0, (T.ry0 + T.fy) / 2, 0, T.rx * 0.86, T.ry * 0.84],
        [0, T.fy + T.hump * 0.6, z1 - T.L * 0.22, T.rx * T.chest, T.ry * T.chest], [0, T.fy + T.hump * 0.4, z1 - 0.02, T.rx * 0.8 * T.chest, T.ry * 0.88 * T.chest]],
        radial:6, start:'round', end:'round', squash:0.35, stations:8});
    });
    body.scale.set(1, 1, 1);
    body.position.set(0, torsoY, 0);

    // 柱の脚: 断面は六角(刻んだ面)、足は台座の形
    const rearHipY = torsoY + T.ry0 - T.ry * 0.25, frontHipY = torsoY + T.fy - T.ry * 0.25;
    const rig = fdLegRig(g, M, rearHipY, frontHipY);
    const legGeo = (h, r, rear)=> fdGeo(`fd.stoneLeg:${h.toFixed(2)}:${r}:${rear}`, ()=> weldForms([
      [sweptForm({pts: rear
        ? [[0, 0.06, 0.03, r * 1.5, r * 1.6], [0, -h * 0.35, -0.05, r * 1.05, r * 1.1], [0, -h * 0.62, -0.07, r * 0.8, r * 0.85], [0, -h + 0.07, -0.01, r * 0.85, r * 0.85]]
        : [[0, 0.06, 0, r * 1.3, r * 1.4], [0, -h * 0.45, 0.01, r * 0.95, r], [0, -h + 0.07, 0.015, r * 0.85, r * 0.85]],
        radial:6, start:'round', end:'flat', up:[0, 0, 1], stations:rear ? 7 : 6}), 0, 0, 0],
      [makeTrapezoidBox({topW:r * 2.0, topD:r * 2.1, botW:r * 2.5, botD:r * 2.9, height:0.075, botOffsetZ:r * 0.35}), 0, -h + 0.0375, 0.01],
    ]));
    const sx = T.rx * 0.62, zr = -T.L / 2 + T.L * 0.22, zf = T.L / 2 - T.L * 0.22;
    [[-sx, zr, rig.rear, true], [sx, zr, rig.rear, true], [-sx, zf, rig.front, false], [sx, zf, rig.front, false]].forEach(([x, z, root, rear])=>{
      fdAddLeg(root, M, x, z, legGeo(rear ? rearHipY : frontHipY, LG.r, rear), bodyMat, true);
    });

    // 頭: 四角い鼻面の狛犬の顔。額の稜・下顎と牙。目は光の筋
    const hr = L.hr;
    M.neck.position.set(0, torsoY + T.fy + 0.12, T.L / 2 - 0.02);
    M.head.geometry = fdGeo(`fd.stoneSkull:${look}`, ()=> sweptForm({pts:[[0, 0, -hr * 0.8, hr * 0.8, hr * 0.8], [0, 0.02, 0, hr * 1.05, hr * 0.95], [0, 0, hr * 0.5, hr * 0.9, hr * 0.78]],
      radial:6, start:'round', end:'flat', stations:5, twist:0}));
    M.head.position.set(0, 0, 0); M.head.scale.set(1, 1, 1);
    M.snout.geometry = fdGeo(`fd.stoneMuzzle:${look}`, ()=> sweptForm({pts:[[0, 0, 0, hr * 0.62, hr * 0.5], [0, -0.01, hr * 0.6, hr * 0.56, hr * 0.44], [0, -0.01, hr * 0.85, hr * 0.48, hr * 0.38]],
      radial:4, start:'flat', end:'flat', stations:4, twist:0, up:[0, 1, 0]}));
    M.snout.rotation.set(0, 0, Math.PI / 4); M.snout.scale.set(1, 1, 1);
    M.snout.position.set(0, -hr * 0.2, hr * 0.38);
    const jawPivot = fdPivot(M.neck, 0, -hr * 0.6, hr * 0.2);
    fdPart(jawPivot, fdGeo(`fd.stoneJaw:${look}`, ()=> weldForms([
      [makeTrapezoidBox({topW:hr * 1.05, topD:hr * 0.9, botW:hr * 0.85, botD:hr * 0.75, height:hr * 0.36, topOffsetZ:0.01}), 0, 0, hr * 0.42],
      ...[-1, 1].map(sd=> [hornForm({len:hr * 0.42, r0:hr * 0.09, curl:[0, 0.2], steps:3, radial:5}), sd * hr * 0.32, hr * 0.12, hr * 0.8, 0, 0, 0]),
    ])), paleStone, 0, 0, 0, {rx:0.06});
    M.fdJaw = jawPivot;
    fdPart(M.neck, fdGeo(`fd.stoneBrow:${look}`, ()=> makeTrapezoidBox({topW:hr * 2.0, topD:hr * 0.5, botW:hr * 1.9, botD:hr * 0.62, height:hr * 0.32})), darkStone,
      0, hr * 0.5, hr * 0.25, {rx:0.25});
    const charge = atkType === 'charge';
    const eyeMat = charge ? null : fdMat(`fd.stoneEye:${runeCol}`, ()=> new THREE.MeshBasicMaterial({color:runeCol}));
    M.eyes.forEach((e, i)=>{
      e.position.set((i ? 1 : -1) * hr * 0.45, hr * 0.24, hr * 0.5);
      e.scale.set(1.5, 0.42, 0.6);
      if(eyeMat) e.material = eyeMat;
    });
    // 石の鬣: 首の周りを巻く刻みの渦(暗い石)
    fdPart(M.neck, fdGeo(`fd.stoneMane:${look}`, ()=>{
      const curl = hornForm({len:hr * 0.85, r0:hr * 0.22, curl:[0, -0.9], steps:4, radial:5});
      const parts = [];
      for(let i = 0; i < 7; i++){
        const a = (i / 6 - 0.5) * 3.0;
        parts.push([curl, Math.sin(a) * hr * 0.95, Math.cos(a) * hr * 0.75 - hr * 0.05, -hr * 0.55, -1.2 + Math.cos(a) * 0.3, 0, -a * 0.9]);
      }
      return weldForms(parts);
    }), darkStone, 0, 0, 0, {shadow:true});

    // 突進の印: 額から前へ反る石の角(淡い石)。古き守り手は枝分かれした折れた角
    if(L.antlers){
      fdPart(M.neck, fdGeo('fd.stoneAntlers', ()=>{
        const main = hornForm({len:0.34, r0:0.04, curl:[0.35, -0.5], steps:5, radial:5});
        const tine = hornForm({len:0.14, r0:0.022, curl:[0, 0.5], steps:3, radial:5});
        const pair = [];
        [-1, 1].forEach(sd=>{
          pair.push([main, sd * hr * 0.5, hr * 0.6, -hr * 0.1, -0.2, 0, -sd * 0.55]);
          pair.push([tine, sd * hr * 0.85, hr * 0.95, -hr * 0.05, -0.6, 0, -sd * 0.2]);
          pair.push([tine, sd * hr * 1.1, hr * 1.3, -hr * 0.3, -0.2, 0, -sd * 0.9]);
        });
        return weldForms(pair);
      }), paleStone, 0, 0, 0, {shadow:true});
    } else if(charge){
      fdPart(M.neck, fdGeo('fd.stoneHorns', ()=>{
        const h = hornForm({len:0.22, r0:0.045, curl:[0.15, 0.9], steps:4, radial:5});
        return weldForms([[h, -hr * 0.45, hr * 0.62, hr * 0.1, -0.75, -0.2, 0.3], [h, hr * 0.45, hr * 0.62, hr * 0.1, -0.75, 0.2, -0.3]]);
      }), paleStone, 0, 0, 0);
    }

    // 背の石: 積み上げた板(胴の子)。強化種は肩に板の肩当て
    fdPart(body, fdGeo(`fd.stoneCrest:${look}:${!!variant.strongMob}`, ()=>{
      const slab = (w, d, h)=> makeTrapezoidBox({topW:w * 0.7, topD:d * 0.7, botW:w, botD:d, height:h});
      const parts = [
        [slab(0.2, 0.16, 0.08), 0, T.fy + T.ry * 0.95, T.L * 0.18, 0.08, 0, 0],
        [slab(0.17, 0.14, 0.07), 0, (T.fy + T.ry0) / 2 + T.ry * 0.95, -T.L * 0.05, -0.05, 0.3, 0],
        [slab(0.14, 0.12, 0.06), 0, T.ry0 + T.ry * 0.9, -T.L * 0.26, -0.12, -0.2, 0],
      ];
      if(L.fin) parts.push([bladeForm({len:0.26, width:0.16, thick:0.05, bend:-0.5, widest:0.3, segL:4, segW:3}), 0, T.ry * 0.95, T.L * 0.2, -Math.PI / 2 - 0.55, 0, 0]);
      if(variant.strongMob) [-1, 1].forEach(sd=> parts.push([slab(0.2, 0.26, 0.09), sd * T.rx * 0.9, T.fy + T.ry * 0.5, T.L * 0.26, 0, 0, sd * -0.55]));
      return weldForms(parts);
    }), darkStone, 0, 0, 0, {shadow:true});
    // 文様の光: 脇腹の細い筋(過剰に光らせない: 細く、低い強さ)
    fdPart(body, fdGeo(`fd.stoneRunes:${look}`, ()=>{
      const line = (sd)=> sweptForm({pts:[[sd * T.rx * 0.98, T.ry * 0.25, -T.L * 0.25, 0.012, 0.012], [sd * T.rx * 1.02, T.ry * 0.05, 0, 0.012, 0.012],
        [sd * T.rx * 1.06, T.fy + T.ry * 0.2, T.L * 0.24, 0.012, 0.012]], radial:4, stations:6});
      return weldForms([[line(-1), 0, 0, 0], [line(1), 0, 0, 0]]);
    }), rune, 0, 0, 0);
    if(L.cracks){
      fdPart(body, fdGeo('fd.stoneCracks', ()=>{
        const c = sweptForm({pts:[[0, 0, 0, 0.012, 0.012], [0.03, -0.06, 0.04, 0.01, 0.01], [0.0, -0.12, 0.09, 0.008, 0.008]], radial:4, stations:5});
        return weldForms([[c, T.rx * 0.9, T.ry * 0.5, 0.05, 0, 0, 0], [c, -T.rx * 0.85, T.ry * 0.6, -0.12, 0, Math.PI, 0], [c, 0.06, T.fy + T.ry * 1.0, 0.2, Math.PI / 2, 0, 0]]);
      }), fdStd(0x1a1814, 0.95), 0, 0, 0);
    }
    if(L.moss){   // 苔: 背と頭に乗る緑の房
      const moss = fdStd(0x4a6a30, 0.95);
      const tuft = bladeForm({len:0.1, width:0.09, thick:0.03, bend:0.4, cup:0.4, segL:3, segW:3});
      fdPart(body, fdGeo(`fd.moss:${look}`, ()=>{
        const parts = [];
        for(let i = 0; i < 9; i++){
          const t = i / 8, a = (i * 2.4) % 6.28;
          parts.push([tuft, Math.sin(a) * T.rx * 0.6, T.ry * (0.95 - Math.abs(Math.sin(a)) * 0.25) + (T.fy * (1 - t)), T.L * (0.3 - t * 0.6), -Math.PI / 2 + 0.3, a, 0]);
        }
        return weldForms(parts);
      }), moss, 0, 0, 0);
      fdPart(M.neck, fdGeo('fd.mossHead', ()=> weldForms([[tuft, -0.04, hr * 0.85, -hr * 0.2, -Math.PI / 2, 0.5, 0], [tuft, 0.05, hr * 0.8, -hr * 0.4, -Math.PI / 2, -0.8, 0]])), moss, 0, 0, 0);
    }
    if(L.stele){  // 古き守り手: 背に負った小さな碑(折れた石柱)
      fdPart(body, fdGeo('fd.stele', ()=> weldForms([
        [makeTrapezoidBox({topW:0.12, topD:0.08, botW:0.16, botD:0.11, height:0.34}), 0, T.ry + 0.12, -T.L * 0.1, -0.25, 0, 0.1],
      ])), paleStone, 0, 0, 0, {shadow:true});
    }

    // 尾: 射撃の敵は背の上へ反る石の節の尾と、先の結晶(光る)。他は短い石の尾
    const tailPivot = fdPivot(g, 0, torsoY + T.ry0 + T.ry * 0.3, -T.L / 2 + 0.05);
    if(FD_RANGED[atkType]){
      fdPart(tailPivot, fdGeo('fd.stoneTailUp', ()=> sweptForm({pts:[[0, 0, 0, 0.08, 0.075], [0, 0.12, -0.18, 0.065, 0.06], [0, 0.36, -0.22, 0.052, 0.05], [0, 0.55, -0.1, 0.04, 0.04]],
        radial:6, start:'round', end:'flat', stations:8})), bodyMat, 0, 0, 0, {outline:true, shadow:true});
      const crystal = fdPart(tailPivot, fdGeo('fd.crystal', ()=> new THREE.OctahedronGeometry(0.09, 0)), fdGlow(runeCol, 0.6), 0, 0.66, -0.06, {s:[0.8, 1.5, 0.8]});
      M.fdGlowParts = [crystal];
      M.fdSpin = crystal;
    } else {
      fdPart(tailPivot, fdGeo('fd.stoneTail', ()=> sweptForm({pts:[[0, 0, 0, 0.06, 0.06], [0, -0.06, -0.12, 0.045, 0.045], [0, -0.16, -0.16, 0.03, 0.03]], radial:6, stations:5, end:'point'})),
        bodyMat, 0, 0, 0);
    }
    M.fdTail = tailPivot;

    // 守り: 前に構える石の板(体幹で光る・崩れると垂れる経路は金属の盾と同じ: M.guardVisual / M.guardMat)
    if(variant.guardian){
      const gm = new THREE.MeshStandardMaterial({color:fdMix(col, 0xe8e0cc, 0.25), roughness:0.85, flatShading:true, emissive:0x3a5aff, emissiveIntensity:0});
      const sg = fdPivot(g, 0, torsoY + 0.04, T.L / 2 + 0.16);
      fdPart(sg, fdGeo('fd.stoneShield', ()=> makeTrapezoidBox({topW:0.5, topD:0.08, botW:0.4, botD:0.1, height:0.56})), gm, 0, 0, 0, {shadow:true, outline:true});
      fdPart(sg, fdGeo('fd.stoneShieldRune', ()=> new THREE.TorusGeometry(0.1, 0.014, 4, 12)), rune, 0, 0.04, 0.055);
      M.guardVisual = sg; M.guardMat = gm;
    }
    M.hitRadius = FD_LEGACY_HIT.stone;
  }
  function fdUpdateStone(en, M, t, sw, moving, dt){
    const tel = fdTelegraph(en), rc = fdRangedCharge(en);
    if(M.fdJaw){ const want = tel * 0.3 + rc * 0.25; M.fdJaw.rotation.x += (want - M.fdJaw.rotation.x) * Math.min(1, dt * 8); }
    if(M.fdSpin){ M.fdSpin.rotation.y = t * (0.8 + rc * 4); M.fdSpin.position.y = 0.66 + Math.sin(t * 1.3) * 0.02; }
    if(M.fdTail) M.fdTail.rotation.y = Math.sin(t * 0.5) * 0.06;
    fdGlowPulse(M, rc, 0.6);
  }

  /* ---- 水棲: 鎌首をもたげる鰻(水路・道の水辺)。脚は無い ----
     胴は後ろから前へ持ち上がる S 字、首の先に長い頭と開く顎。背に鰭の帯、横に胸鰭。尾は三節で地を這い、頭を追う(M.segs)。
     突進は額の前へ伸びる二本の骨の棘、射撃は額から前へ垂れる光る疑似餌。電気の個体は鰭の縁が淡く光る */
  function fdDressEel(g, body, variant, atkType, M){
    const col = variant.color;
    const bodyMat = body.material;
    bodyMat.roughness = 0.42; bodyMat.emissiveIntensity = Math.min(bodyMat.emissiveIntensity, 0.08);
    const belly = fdStd(fdMix(col, 0xe8e0c0, 0.45), 0.5);
    const finCol = fdMix(col, 0xffffff, 0.25);
    const fin = variant.isElectric
      ? fdMat(`fd.finE:${col}`, ()=> new THREE.MeshStandardMaterial({color:finCol, emissive:0x6ad8ff, emissiveIntensity:0.32, roughness:0.4, side:THREE.DoubleSide}))
      : fdMat(`fd.fin:${col}`, ()=> new THREE.MeshStandardMaterial({color:finCol, roughness:0.55, side:THREE.DoubleSide}));
    const bone = fdStd(FD_BONE, 0.5);
    const big = !!variant.midbossName, strong = !!variant.strongMob;
    M.fdKind = 'eel'; M.fdLook = variant.look || null;   // 道の谷の 3 種だけが名前を持つ
    M.noHorns = true; M.noFireTail = true; M.noEars = true;
    fdLegRig(g, M, 0.3, 0.3);   // 脚は作らない(M.legs は空: 歩きの振り・怯みの折れは脚を持つ敵だけに効く)

    // 胴: 後ろ(低い)→ 前(持ち上がる)。胴の中心は (0, 0.3, 0)
    body.geometry = fdGeo('fd.eelTrunk', ()=> sweptForm({pts:[[0, -0.12, -0.38, 0.19, 0.17], [0.03, -0.1, -0.17, 0.235, 0.21], [-0.02, -0.02, 0.04, 0.235, 0.22],
      [0, 0.13, 0.19, 0.2, 0.19], [0, 0.28, 0.27, 0.16, 0.16]], radial:9, start:'round', end:'round', squash:0.3, stations:12}));
    body.scale.set(1, 1, 1);
    body.position.set(0, 0.3, 0);
    // 腹の淡い帯
    fdPart(body, fdGeo('fd.eelBelly', ()=> sweptForm({pts:[[0, -0.2, -0.3, 0.1, 0.05], [0.03, -0.24, -0.14, 0.13, 0.05], [-0.02, -0.18, 0.06, 0.13, 0.06], [0, -0.02, 0.24, 0.1, 0.06]],
      radial:7, stations:9})), belly, 0, 0, 0);

    // 首と頭: 長い頭・上顎(鼻面)・開く下顎・歯・ひげ
    M.neck.position.set(0, 0.7, 0.38);
    const hr = big ? 0.19 : 0.165;
    M.head.geometry = fdGeo('fd.eelHead', ()=> sweptForm({pts:[[0, 0, -0.12, 0.11, 0.11], [0, 0.02, 0.0, 0.13, 0.115], [0, 0.0, 0.12, 0.11, 0.08]], radial:9, stations:7}));
    M.head.position.set(0, 0, 0); M.head.scale.set(hr / 0.13, hr / 0.13, hr / 0.13);
    M.snout.geometry = fdGeo('fd.eelSnout', ()=> sweptForm({pts:[[0, 0, 0, 0.1, 0.055], [0, -0.01, 0.1, 0.085, 0.045], [0, -0.025, 0.19, 0.05, 0.03]], radial:8, start:'round', end:'round', stations:6}));
    M.snout.rotation.set(0, 0, 0); M.snout.scale.set(hr / 0.13, hr / 0.13, hr / 0.13);
    M.snout.position.set(0, 0.0, 0.1);
    const jawPivot = fdPivot(M.neck, 0, -0.06, 0.02);
    fdPart(jawPivot, fdGeo('fd.eelJaw', ()=> weldForms([
      [sweptForm({pts:[[0, 0, 0, 0.09, 0.04], [0, -0.01, 0.12, 0.075, 0.035], [0, 0.0, 0.25, 0.04, 0.022]], radial:7, stations:6}), 0, 0, 0],
      ...[[-0.05, 0.08], [0.05, 0.08], [-0.035, 0.16], [0.035, 0.16], [0, 0.23]].map(([x, z])=> [hornForm({len:0.045, r0:0.012, curl:[0, 0.3], steps:2, radial:4}), x, 0.02, z, 0, 0, 0]),
    ])), belly, 0, 0, 0, {rx:0.18, s:[hr / 0.13, hr / 0.13, hr / 0.13]});
    M.fdJaw = jawPivot;
    // ひげ(上顎の先から垂れる 2 本)。大鰻は長く 4 本
    fdPart(M.neck, fdGeo(`fd.eelBarbels:${big}`, ()=>{
      const b = hornForm({len:big ? 0.32 : 0.18, r0:0.012, curl:[0.3, -0.6], steps:4, radial:4});
      const parts = [[b, -0.06, -0.02, 0.22, Math.PI - 0.5, 0, 0.3], [b, 0.06, -0.02, 0.22, Math.PI - 0.5, 0, -0.3]];
      if(big) parts.push([b, -0.1, 0.0, 0.1, Math.PI - 0.9, 0, 0.7], [b, 0.1, 0.0, 0.1, Math.PI - 0.9, 0, -0.7]);
      return weldForms(parts);
    }), fdStd(fdShade(col, 0.6), 0.6), 0, 0, 0);
    M.eyes.forEach((e, i)=>{ e.position.set((i ? 1 : -1) * 0.1 * hr / 0.13, 0.06, 0.05); e.scale.set(0.9, 0.9, 0.9); });
    // 鰓の切れ込み(暗い線)
    fdPart(M.neck, fdGeo('fd.eelGills', ()=>{
      const sl = sweptForm({pts:[[0, 0.04, 0, 0.008, 0.006], [0, -0.04, 0.01, 0.008, 0.006]], radial:4, stations:3, up:[0, 0, 1]});
      return weldForms([-1, 1].flatMap(sd=> [0, 1, 2].map(k=> [sl, sd * 0.125, 0, -0.04 - k * 0.03, 0, 0, 0])));
    }), fdStd(0x10161a, 0.8), 0, 0, 0);

    // 背の鰭の帯(胴の上を首から尾の根元まで)
    fdPart(body, fdGeo(`fd.eelDorsal:${big || strong}`, ()=>{
      const parts = [];
      const n = 6;
      for(let i = 0; i < n; i++){
        const t = i / (n - 1);
        const z = 0.22 - t * 0.56, y = 0.38 - t * 0.2 - (t > 0.6 ? (t - 0.6) * 0.1 : 0);
        parts.push([bladeForm({len:(big || strong) ? 0.16 : 0.12, width:0.11, thick:0.01, bend:-0.25, widest:0.25, tipW:0.15, segL:3, segW:3}), 0, y - 0.3 + 0.13, z, -Math.PI / 2 - 0.85, 0, 0]);
      }
      return weldForms(parts);
    }), fin, 0, 0, 0);
    // 胸鰭(M.fins: 歩きで羽ばたく)
    [-1, 1].forEach(sd=>{
      const f = fdPart(g, fdGeo('fd.eelPectoral', ()=> bladeForm({len:0.2, width:0.14, thick:0.012, bend:0.2, cup:0.2, widest:0.35, segL:4, segW:3})), fin,
        sd * 0.17, 0.3, 0.08, {ry:sd * 1.9, rz:sd * 0.35});
      M.fins.push({m:f, base:f.rotation.z, amp:0.35});
    });
    // 尾: 三節(M.segs: 頭を追って揺れる)。最後の節に尾鰭
    const segR = [0.16, 0.12, 0.085];
    for(let i = 1; i <= 3; i++){
      const r = segR[i - 1];
      const geo = fdGeo(`fd.eelSeg${i}`, ()=>{
        const tube = sweptForm({pts:[[0, 0, 0.14, r * 1.05, r * 0.9], [0, 0, 0, r, r * 0.85], [0, 0, -0.14, r * 0.8, r * 0.7]], radial:8, stations:5});
        return i === 3 ? weldForms([[tube, 0, 0, 0], [bladeForm({len:0.2, width:0.16, thick:0.012, widest:0.7, tipW:0.6, segL:3, segW:3}), 0, 0, -0.12, Math.PI, 0, Math.PI / 2]]) : tube;
      });
      const seg = fdPart(g, geo, bodyMat, 0, 0.2 - i * 0.03, -0.1 - i * 0.25, {shadow:i === 1, outline:i === 1});
      M.segs.push({m:seg, i, y:seg.position.y});
    }

    // 突進の印: 額から前へ伸びる二本の骨の棘
    if(atkType === 'charge'){
      fdPart(M.neck, fdGeo('fd.eelHorns', ()=>{
        const h = hornForm({len:0.18, r0:0.022, curl:[0, 0.5], steps:4, radial:5});
        return weldForms([[h, -0.05, 0.1, 0.0, -1.0, 0, 0.15], [h, 0.05, 0.1, 0.0, -1.0, 0, -0.15]]);
      }), bone, 0, 0, 0);
    }
    // 射撃の印: 額から前へ垂れる光る疑似餌
    if(FD_RANGED[atkType]){
      fdPart(M.neck, fdGeo('fd.eelLureStalk', ()=> sweptForm({pts:[[0, 0.1, -0.02, 0.014, 0.014], [0, 0.26, 0.06, 0.012, 0.012], [0, 0.3, 0.2, 0.01, 0.01], [0, 0.22, 0.3, 0.008, 0.008]],
        radial:4, stations:8, end:'flat'})), fdStd(fdShade(col, 0.7), 0.6), 0, 0, 0);
      const bulb = fdPart(M.neck, fdGeo('fd.eelLure', ()=> new THREE.SphereGeometry(0.05, 10, 8)), fdGlow(variant.projColor || 0x9a6ae0, 0.65), 0, 0.19, 0.31);
      M.fdGlowParts = [bulb];
      M.fdLure = bulb;
    }
    // 淵を這うもの・大鰻: 背から垂れる水草
    if(strong){
      fdPart(body, fdGeo('fd.eelWeed', ()=>{
        const w = bladeForm({len:0.22, width:0.05, thick:0.01, bend:-0.6, segL:4, segW:2});
        return weldForms([[w, 0.08, 0.1, 0.0, 0.6, 0.4, -0.5], [w, -0.09, 0.05, -0.12, 0.6, -0.5, 0.5], [w, 0.05, -0.02, -0.25, 0.5, 0.2, -0.3]]);
      }), fdStd(0x2f4a2a, 0.9), 0, 0, 0);
    }
    // 守り: 前に構える大きな貝殻の盾
    if(variant.guardian){
      const gm = new THREE.MeshStandardMaterial({color:fdMix(col, 0xe0d8c8, 0.55), roughness:0.6, emissive:0x3a5aff, emissiveIntensity:0});
      const sg = fdPivot(g, 0, 0.42, 0.5);
      fdPart(sg, fdGeo('fd.shellShield', ()=>{
        const disc = sweptForm({pts:[[0, 0, -0.02, 0.02, 0.02], [0, 0, 0.0, 0.3, 0.27], [0, 0, 0.04, 0.28, 0.25]], radial:12, start:'flat', end:'flat', stations:3, up:[0, 1, 0]});
        const rib = sweptForm({pts:[[0, -0.24, 0.045, 0.014, 0.014], [0, 0.22, 0.045, 0.014, 0.014]], radial:4, stations:3, up:[0, 0, 1]});
        return weldForms([[disc, 0, 0, 0], ...[-0.6, -0.3, 0, 0.3, 0.6].map(a=> [rib, 0, 0, 0, 0, 0, a])]);
      }), gm, 0, 0, 0, {shadow:true, outline:true});
      M.guardVisual = sg; M.guardMat = gm;
    }
    M.hitRadius = FD_LEGACY_HIT.eel;
  }
  function fdUpdateEel(en, M, t, sw, moving, dt){
    const tel = fdTelegraph(en), rc = fdRangedCharge(en);
    if(M.fdJaw){ const want = 0.1 + tel * 0.55 + rc * 0.3 + Math.max(0, Math.sin(t * 0.9)) * 0.06; M.fdJaw.rotation.x += (want - M.fdJaw.rotation.x) * Math.min(1, dt * 9); }
    if(M.fdLure) M.fdLure.position.y = 0.19 + Math.sin(t * 1.7) * 0.02;
    fdGlowPulse(M, rc, 0.65);
  }

  /* ---- 植物: 根の脚で歩く球根(温室) ----
     球根の胴を四本の根の脚で運ぶ(石像の砲台だけは根を張った台座)。前の上に花の顎(花弁が開くと牙の輪と暗い喉)、
     首の後ろに葉の襟(M.leaves: 息づく)、脇に垂れる蔓。突進は球根の前の二本の棘、射撃は背の上へ伸びる茎の光る莢 */
  function fdDressPlant(g, body, variant, atkType, M){
    const col = variant.color;
    const bodyMat = body.material;
    bodyMat.roughness = 0.7; bodyMat.emissiveIntensity = Math.min(bodyMat.emissiveIntensity, 0.06);
    const root = fdStd(fdMix(col, 0x4a3a22, 0.55), 0.92);
    const leaf = fdMat(`fd.leaf:${col}`, ()=> new THREE.MeshStandardMaterial({color:fdMix(col, 0x2f6b3c, 0.5), roughness:0.75, side:THREE.DoubleSide}));
    const petalCol = FD_RANGED[atkType] ? fdMix(0xd8c050, col, 0.25) : fdMix(0xc0507a, col, 0.25);
    const petal = fdMat(`fd.petal:${petalCol}`, ()=> new THREE.MeshStandardMaterial({color:petalCol, roughness:0.6, side:THREE.DoubleSide}));
    const maw = fdStd(0x3a0e1e, 0.5);
    const thorn = fdStd(0xd8d0a8, 0.55);
    const turret = atkType === 'turret';
    M.fdKind = 'plant';
    M.noHorns = true; M.noFireTail = true; M.noEars = true;
    M.rooted = turret;   // 石像の砲台だけ根を張る(動かない)。他は根の脚で歩く

    const legH = turret ? 0.3 : 0.32;
    const torsoY = legH + 0.16;
    body.geometry = fdGeo('fd.bulb', ()=> sweptForm({pts:[[0, -0.2, 0, 0.16, 0.16], [0, -0.08, 0, 0.29, 0.28], [0, 0.08, 0.0, 0.28, 0.27], [0, 0.22, 0.02, 0.16, 0.15], [0, 0.3, 0.03, 0.06, 0.06]],
      radial:10, start:'round', end:'point', up:[0, 0, 1], stations:10}));
    body.scale.set(1, 1, 1);
    body.position.set(0, torsoY, 0);
    // 球根の筋(縦の葉脈の稜)
    fdPart(body, fdGeo('fd.bulbRibs', ()=>{
      const rib = sweptForm({pts:[[0, -0.16, 0.2, 0.018, 0.018], [0, -0.04, 0.29, 0.022, 0.022], [0, 0.1, 0.27, 0.02, 0.02], [0, 0.22, 0.15, 0.014, 0.014]], radial:4, stations:7});
      return weldForms([0, 1, 2, 3, 4, 5].map(k=> [rib, 0, 0, 0, 0, k * Math.PI / 3 + 0.3, 0]));
    }), leaf, 0, 0, 0);

    const rig = fdLegRig(g, M, legH, legH);
    if(turret){
      // 根を張った台座: 割れた石の台と、台から床へ広がる根
      fdPart(g, fdGeo('fd.plinth', ()=> makeTrapezoidBox({topW:0.62, topD:0.62, botW:0.74, botD:0.74, height:0.26})), fdMat('fd.plinthStone', ()=> new THREE.MeshStandardMaterial({color:0x8a8a7a, roughness:0.95, flatShading:true})),
        0, 0.13, 0, {shadow:true, outline:true});
      fdPart(g, fdGeo('fd.plinthRoots', ()=>{
        const r = sweptForm({pts:[[0, 0.26, 0.2, 0.05, 0.05], [0, 0.18, 0.36, 0.04, 0.035], [0, 0.03, 0.5, 0.03, 0.025], [0, 0.0, 0.62, 0.015, 0.012]], radial:5, stations:7, end:'point'});
        return weldForms([0, 1, 2, 3, 4].map(k=> [r, 0, 0, 0, 0, k * 1.256 + 0.3, 0]));
      }), root, 0, 0, 0, {shadow:true});
    } else {
      // 根の脚: 胴から外へ張り出してから下へ曲がる、節のある根
      const legGeo = fdGeo('fd.rootLeg', ()=> weldForms([
        [sweptForm({pts:[[0, 0.06, 0, 0.065, 0.065], [0, -0.06, 0.06, 0.055, 0.055], [0, -0.2, 0.08, 0.042, 0.042], [0, -legH + 0.05, 0.03, 0.03, 0.03], [0, -legH + 0.01, 0.0, 0.022, 0.022]],
          radial:6, start:'round', end:'flat', up:[0, 0, 1], stations:9}), 0, 0, 0],
        [hornForm({len:0.09, r0:0.02, curl:[0, 0.6], steps:3, radial:4}), 0, -legH + 0.03, 0.0, Math.PI / 2 - 0.2, 0, 0],
        [hornForm({len:0.08, r0:0.018, curl:[0, 0.6], steps:3, radial:4}), 0, -legH + 0.03, 0.0, -Math.PI / 2 + 0.3, 0, 0],
      ]));
      [[-0.17, -0.12, rig.rear], [0.17, -0.12, rig.rear], [-0.17, 0.12, rig.front], [0.17, 0.12, rig.front]].forEach(([x, z, r])=>{
        const hip = fdAddLeg(r, M, x, z, legGeo, root, true);
        hip.children[0].rotation.y = Math.atan2(x, z);   // 根は外へ張る
      });
    }

    // 花の顎: 首(M.neck)の先。萼(頭)・暗い喉(鼻面の位置)・花弁の輪(突進の溜めで開く)・牙の輪
    M.neck.position.set(0, torsoY + 0.24, 0.12);
    M.head.geometry = fdGeo('fd.calyx', ()=> sweptForm({pts:[[0, 0, -0.1, 0.07, 0.07], [0, 0, 0.0, 0.16, 0.16], [0, 0, 0.07, 0.17, 0.17]], radial:10, start:'round', end:'open', stations:5}));
    M.head.position.set(0, 0, 0); M.head.scale.set(1, 1, 1); M.head.rotation.set(-0.35, 0, 0);
    M.snout.geometry = fdGeo('fd.plantMaw', ()=> new THREE.CircleGeometry(0.13, 12));
    M.snout.material = maw; M.snout.rotation.set(-0.35, 0, 0); M.snout.scale.set(1, 1, 1);
    M.snout.position.set(0, 0.025, 0.065);
    const petals = fdPivot(M.neck, 0, 0.02, 0.05);
    petals.rotation.x = -0.35;
    fdPart(petals, fdGeo('fd.petals', ()=>{
      const p = bladeForm({len:0.2, width:0.15, thick:0.015, bend:0.35, cup:0.3, widest:0.45, segL:4, segW:3});
      const parts = [];
      // 花弁は輪の周りに 6 枚、根元から外へ開いて前へ反る(刃の先 +z を、輪の外向きへ倒す)
      for(let i = 0; i < 6; i++){
        const a = (i / 6) * Math.PI * 2;
        // 回転の順 ZXY: まず x で起こし(先が +y へ)、次に z で輪の外向き(角度 a)へ回す
        parts.push([p, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0, -0.95, 0, a - Math.PI / 2, 1, 1, 1, 'ZXY']);
      }
      return weldForms(parts);
    }), petal, 0, 0, 0, {outline:true});
    M.fdPetals = petals;
    // 牙の輪: 喉の縁から内向きに(角の形の +y を輪の中心へ向ける)
    fdPart(petals, fdGeo('fd.mawTeeth', ()=>{
      const tooth = hornForm({len:0.06, r0:0.014, curl:[0, 0], steps:2, radial:4});
      return weldForms(Array.from({length:8}, (_, i)=>{
        const a = (i / 8) * Math.PI * 2;
        return [tooth, Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0.02, 0, 0, a + Math.PI / 2];
      }));
    }), thorn, 0, 0, 0);
    // 目: 喉の奥の二つの種(光らない)
    M.eyes.forEach((e, i)=>{ e.position.set((i ? 1 : -1) * 0.045, 0.045, 0.07); e.scale.set(0.8, 0.8, 0.8); });

    // 葉の襟(M.leaves: 息づく)
    for(let i = 0; i < 4; i++){
      const a = (i / 3 - 0.5) * 2.4 + Math.PI;
      const lf = fdPart(body, fdGeo('fd.plantLeaf', ()=> bladeForm({len:0.38, width:0.17, thick:0.016, bend:0.3, cup:0.25, widest:0.4, segL:5, segW:3})), leaf,
        Math.sin(a) * 0.14, 0.16, Math.cos(a) * 0.14, {shadow:true});
      lf.rotation.set(-0.9, a, 0);   // 襟は上と外へ開く(刃の先 +z を起こしてから外へ)
      M.leaves.push({m:lf, bz:lf.rotation.z, bx:lf.rotation.x, i});
    }
    // 垂れる蔓(脇)
    const vines = [];
    [-1, 1].forEach(sd=>{
      const v = fdPivot(body, sd * 0.24, 0.1, 0.05);
      fdPart(v, fdGeo('fd.vine', ()=> sweptForm({pts:[[0, 0, 0, 0.026, 0.026], [0.05, -0.1, 0.04, 0.022, 0.022], [0.04, -0.22, 0.0, 0.018, 0.018], [0.06, -0.3, -0.05, 0.012, 0.012]], radial:5, stations:8, end:'point'})),
        root, 0, 0, 0, {s:[sd, 1, 1]});
      vines.push(v);
    });
    M.fdVines = vines;

    // 突進の印: 球根の前の二本の棘(前を向く)。実験体は獣の頭骨の面と背の棘
    if(atkType === 'charge'){
      fdPart(body, fdGeo('fd.plantThorns', ()=>{
        const h = hornForm({len:0.2, r0:0.035, curl:[0, 0.5], steps:4, radial:5});
        return weldForms([[h, -0.12, 0.0, 0.24, Math.PI / 2 - 0.35, 0, 0.25], [h, 0.12, 0.0, 0.24, Math.PI / 2 - 0.35, 0, -0.25]]);
      }), thorn, 0, 0, 0);
    }
    if(variant.midbossName){
      fdPart(M.neck, fdGeo('fd.plantSkull', ()=> weldForms([
        [sweptForm({pts:[[0, 0, -0.04, 0.1, 0.09], [0, 0.0, 0.08, 0.13, 0.1], [0, -0.03, 0.2, 0.08, 0.06]], radial:7, stations:6}), 0, 0.17, 0.0],
        [hornForm({len:0.22, r0:0.035, curl:[0.4, -0.6], steps:4, radial:5}), -0.1, 0.22, 0.02, -0.4, 0, 0.6],
        [hornForm({len:0.22, r0:0.035, curl:[-0.4, -0.6], steps:4, radial:5}), 0.1, 0.22, 0.02, -0.4, 0, -0.6],
      ])), fdStd(0xd8ccb0, 0.6), 0, 0, 0, {shadow:true});
      fdPart(body, fdGeo('fd.plantBackThorns', ()=> weldForms([0, 1, 2, 3].map(k=> [hornForm({len:0.16, r0:0.03, curl:[0, -0.4], steps:3, radial:4}), 0, 0.12 - k * 0.04, -0.2 - k * 0.02, -0.9 - k * 0.15, 0, 0]))),
        thorn, 0, 0, 0);
    }
    // 射撃の印: 背から高く伸びて前へ垂れる茎、先の光る莢
    if(FD_RANGED[atkType]){
      fdPart(body, fdGeo('fd.podStalk', ()=> sweptForm({pts:[[0, 0.2, -0.12, 0.035, 0.035], [0, 0.48, -0.2, 0.028, 0.028], [0, 0.66, -0.06, 0.022, 0.022], [0, 0.66, 0.08, 0.018, 0.018]], radial:5, stations:9, end:'flat'})),
        leaf, 0, 0, 0, {shadow:true});
      const pod = fdPart(body, fdGeo('fd.pod', ()=> sweptForm({pts:[[0, 0, -0.06, 0.03, 0.03], [0, 0, 0.0, 0.07, 0.07], [0, 0, 0.07, 0.04, 0.04]], radial:8, stations:6, end:'point', up:[0, 0, 1]})),
        fdGlow(variant.projColor || 0xa8ff5a, 0.55), 0, 0.6, 0.12, {rx:Math.PI / 2});
      M.fdGlowParts = [pod];
      M.bud = pod;   // 07 の植物の息づき(大きさの脈)をそのまま使う
    }
    // 守り: 前に構える大きな葉の盾(樹皮の縁)
    if(variant.guardian){
      const gm = new THREE.MeshStandardMaterial({color:fdMix(col, 0x2f6b3c, 0.35), roughness:0.7, side:THREE.DoubleSide, emissive:0x3a5aff, emissiveIntensity:0});
      const sg = fdPivot(g, 0, torsoY, 0.36);
      fdPart(sg, fdGeo('fd.leafShield', ()=> bladeForm({len:0.62, width:0.5, thick:0.05, cup:-0.25, bend:-0.05, widest:0.5, segL:6, segW:4})), gm, 0, -0.3, 0, {rx:-Math.PI / 2, shadow:true, outline:true});
      fdPart(sg, fdGeo('fd.leafShieldVein', ()=> sweptForm({pts:[[0, -0.28, 0.03, 0.014, 0.014], [0, 0.0, 0.04, 0.016, 0.016], [0, 0.28, 0.035, 0.01, 0.01]], radial:4, stations:5, up:[0, 0, 1]})), root, 0, 0, 0);
      M.guardVisual = sg; M.guardMat = gm;
    }
    M.hitRadius = FD_LEGACY_HIT.plant;
  }
  function fdUpdatePlant(en, M, t, sw, moving, dt){
    const tel = fdTelegraph(en), rc = fdRangedCharge(en);
    if(M.fdPetals){
      const open = 1 + tel * 0.35 + rc * 0.15 + Math.sin(t * 1.2) * 0.03;
      const s = M.fdPetals.scale.x + (open - M.fdPetals.scale.x) * Math.min(1, dt * 8);
      M.fdPetals.scale.set(s, s, 1);
    }
    if(M.fdVines){ const V = M.fdVines; for(let i = 0; i < V.length; i++){ V[i].rotation.x = Math.sin(t * 0.9 + i * 1.7) * 0.25; V[i].rotation.z = Math.sin(t * 0.7 + i) * 0.15; } }
    fdGlowPulse(M, rc, 0.55);
  }

  /* ---- 守護神像(神殿のボス) ----
     「神になれなかった者」。箱を積んだ像から、神殿の神像の造形へ: 幅の広い胸から締まる腰・刻んだ肩当て・拳を前に構えた腕・
     柱の脚と台座の足・冠を戴いた仮面の頭(首は細く、頭が肩の上に浮く)。頭の周りを瓦礫の輪が回る(神格の光輪の代わり)。
     胸の結晶(力の在りか)と、仮面の額の光の筋(parts.eye)。数値・当たり(solidR)・攻撃・段の仕組みは変えない。
     07 の動き(colossus)が読む部品 armL / armR(肩を軸に回る腕の Group)・shoulderL / shoulderR(y = 3.7 / 3.6 で上下)・halo・shards・eye の名前と高さのまま */
  function fdBuildColossus(g, cfg, stoneMat){
    stoneMat.flatShading = true; stoneMat.needsUpdate = true;
    const deep = fdMat('fd.colDeep', ()=> new THREE.MeshStandardMaterial({color:0x4a3a1e, roughness:0.95, flatShading:true}));
    const gold = fdMat('fd.colGold', ()=> new THREE.MeshStandardMaterial({color:0xd8b048, roughness:0.38, metalness:0.65}));
    const runeMat = new THREE.MeshBasicMaterial({color:cfg.eyeColor});
    const add = (parent, geo, mat, x, y, z, o)=>{ const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); o = o || {};
      if(o.rx) m.rotation.x = o.rx; if(o.ry) m.rotation.y = o.ry; if(o.rz) m.rotation.z = o.rz; m.castShadow = o.shadow !== false; parent.add(m); return m; };

    // 胴: 胸が広く腰が締まる。断面は八角(刻んだ面)
    const body = add(g, fdGeo('fd.colTorso', ()=> sweptForm({pts:[[0, -1.05, 0.02, 0.95, 0.7], [0, -0.45, 0.05, 1.15, 0.8], [0, 0.3, 0.1, 1.5, 0.95], [0, 0.85, 0.04, 1.42, 0.9], [0, 1.15, -0.04, 0.85, 0.6]],
      radial:8, start:'flat', end:'round', up:[0, 0, 1], stations:10})), stoneMat, 0, 2.9, 0);
    // 胸の板(刻みの稜)と金の帯
    add(g, fdGeo('fd.colChestPlate', ()=> makeTrapezoidBox({topW:2.1, topD:0.22, botW:1.5, botD:0.2, height:1.05})), deep, 0, 3.35, 0.92, {rx:-0.12});
    add(g, fdGeo('fd.colBelt', ()=> sweptForm({pts:[[0, 0, 0, 1.0, 0.74], [0, 0.22, 0, 1.02, 0.76]], radial:12, start:'flat', end:'flat', up:[0, 0, 1], stations:2})), gold, 0, 1.78, 0.02);
    // 腰の布の板(前に垂れる)
    add(g, fdGeo('fd.colLoin', ()=> makeTrapezoidBox({topW:0.9, topD:0.14, botW:1.1, botD:0.1, height:1.05})), gold, 0, 1.25, 0.72, {rx:0.08});
    add(g, fdGeo('fd.colHips', ()=> makeTrapezoidBox({topW:1.95, topD:1.35, botW:2.3, botD:1.45, height:0.62})), stoneMat, 0, 1.55, 0);
    // 脚: 柱の脚・膝当て・台座の足
    const legGeo = fdGeo('fd.colLeg', ()=> sweptForm({pts:[[0, 1.3, 0, 0.5, 0.52], [0, 0.95, 0.03, 0.44, 0.46], [0, 0.65, 0.04, 0.4, 0.42], [0, 0.3, 0.02, 0.44, 0.46]],
      radial:8, start:'flat', end:'flat', up:[0, 0, 1], stations:6}));
    [-0.78, 0.78].forEach(x=>{
      add(g, legGeo, stoneMat, x, 0, 0);
      add(g, fdGeo('fd.colKnee', ()=> makeTrapezoidBox({topW:0.62, topD:0.3, botW:0.7, botD:0.36, height:0.42})), deep, x, 0.82, 0.38);
      add(g, fdGeo('fd.colFoot', ()=> makeTrapezoidBox({topW:0.85, topD:1.0, botW:1.05, botD:1.35, height:0.3, botOffsetZ:0.12})), stoneMat, x, 0.15, 0.12);
    });
    // 肩当て(07 が y を 3.7 / 3.6 の周りで揺らす)
    const pauldron = fdGeo('fd.colPauldron', ()=> sweptForm({pts:[[-0.7, -0.05, 0, 0.42, 0.62], [-0.2, 0.18, 0, 0.62, 0.78], [0.35, 0.12, 0, 0.62, 0.74], [0.75, -0.12, 0, 0.4, 0.55]],
      radial:8, start:'round', end:'round', squash:0.6, stations:8}));
    const shoulderL = add(g, pauldron, stoneMat, -1.9, 3.7, 0, {ry:Math.PI});
    const shoulderR = add(g, pauldron, stoneMat, 1.9, 3.6, 0);
    [shoulderL, shoulderR].forEach(sh=> add(sh, fdGeo('fd.colPauldronRim', ()=> sweptForm({pts:[[0.2, 0.05, -0.75, 0.05, 0.05], [0.55, 0.0, 0, 0.06, 0.06], [0.2, 0.05, 0.75, 0.05, 0.05]], radial:5, stations:7})), gold, 0, 0, 0, {shadow:false}));
    // 腕: 肩を軸に回る Group。上腕 → 肘 → 前へ構える前腕(腕甲)→ 拳
    const armGeo = fdGeo('fd.colArm', ()=> sweptForm({pts:[[0, 0.1, 0, 0.44, 0.44], [0, -0.6, 0.02, 0.4, 0.4], [0, -1.15, 0.05, 0.36, 0.38], [0, -1.65, 0.38, 0.44, 0.44], [0, -2.0, 0.78, 0.52, 0.5]],
      radial:8, start:'round', end:'flat', up:[0, 0, 1], stations:10}));
    const fistGeo = fdGeo('fd.colFist', ()=> weldForms([
      [makeTrapezoidBox({topW:0.82, topD:0.78, botW:0.95, botD:0.88, height:0.72}), 0, 0, 0],
      [makeTrapezoidBox({topW:0.86, topD:0.22, botW:0.9, botD:0.24, height:0.3}), 0, 0.08, 0.5],   // 指の節
    ]));
    const bracer = fdGeo('fd.colBracer', ()=> sweptForm({pts:[[0, 0, 0, 0.55, 0.55], [0, 0.18, 0, 0.56, 0.56]], radial:10, start:'flat', end:'flat', up:[0, 0, 1], stations:2}));
    const mkArm = (x)=>{
      const arm = fdPivot(g, x, 3.5, 0);
      add(arm, armGeo, stoneMat, 0, 0, 0);
      add(arm, bracer, gold, 0, -1.88, 0.62, {rx:-0.85, shadow:false});
      add(arm, fistGeo, stoneMat, 0, -2.3, 1.0, {rx:-0.4});
      return arm;
    };
    const armL = mkArm(-1.9), armR = mkArm(1.9);
    // 首と頭: 細い首の上に浮く冠の仮面
    add(g, fdGeo('fd.colNeck', ()=> sweptForm({pts:[[0, 0, 0, 0.32, 0.3], [0, 0.45, 0, 0.26, 0.24]], radial:8, start:'flat', end:'flat', stations:3})), deep, 0, 4.0, 0);
    const head = add(g, fdGeo('fd.colHead', ()=> sweptForm({pts:[[0, -0.42, 0.06, 0.42, 0.4], [0, -0.05, 0.08, 0.55, 0.5], [0, 0.32, 0.02, 0.52, 0.48], [0, 0.55, -0.02, 0.4, 0.38]],
      radial:8, start:'round', end:'flat', up:[0, 0, 1], stations:7})), stoneMat, 0, 4.75, 0);
    add(head, fdGeo('fd.colFace', ()=> makeTrapezoidBox({topW:0.8, topD:0.12, botW:0.62, botD:0.12, height:0.8})), fdMat('fd.colFaceMat', ()=> new THREE.MeshStandardMaterial({color:0xe8d8a8, roughness:0.6, metalness:0.15, flatShading:true})),
      0, -0.02, 0.5, {rx:-0.06});
    add(head, fdGeo('fd.colCrown', ()=>{
      const band = sweptForm({pts:[[0, 0, 0, 0.56, 0.52], [0, 0.18, 0, 0.6, 0.55]], radial:10, start:'flat', end:'flat', up:[0, 0, 1], stations:2});
      const spike = hornForm({len:0.55, r0:0.09, curl:[0, -0.1], steps:3, radial:5});
      return weldForms([[band, 0, 0.45, 0], ...[-1, -0.5, 0, 0.5, 1].map(k=> [spike, Math.sin(k * 0.9) * 0.52, 0.6, Math.cos(k * 0.9) * 0.46, -0.15 * Math.cos(k * 0.9), 0, -k * 0.35, 1, 1 - Math.abs(k) * 0.35, 1])]);
    }), gold, 0, 0, 0);
    // 目: 仮面の額の光の筋(07 の parts.eye)
    const eye = add(head, fdGeo('fd.colEye', ()=> new THREE.BoxGeometry(0.62, 0.09, 0.06)), runeMat, 0, 0.12, 0.58, {shadow:false});
    // 胸の結晶と台座の輪
    add(g, fdGeo('fd.colSocket', ()=> new THREE.TorusGeometry(0.42, 0.08, 6, 14)), gold, 0, 3.25, 1.04, {shadow:false});
    add(g, fdGeo('fd.colCore', ()=> new THREE.IcosahedronGeometry(0.32, 0)), new THREE.MeshStandardMaterial({color:cfg.eyeColor, emissive:cfg.eyeColor, emissiveIntensity:0.9, roughness:0.25, flatShading:true}),
      0, 3.25, 1.06, {shadow:false});
    // 文様の光の筋(胸の板から肩へ。細く)
    add(g, fdGeo('fd.colRunes', ()=>{
      const l = (sd)=> sweptForm({pts:[[sd * 0.5, 3.75, 0.98, 0.03, 0.03], [sd * 0.95, 3.9, 0.85, 0.03, 0.03], [sd * 1.3, 4.0, 0.6, 0.03, 0.03]], radial:4, stations:5});
      const v = sweptForm({pts:[[0, 2.75, 1.0, 0.03, 0.03], [0, 2.2, 0.95, 0.03, 0.03], [0, 1.95, 0.85, 0.03, 0.03]], radial:4, stations:4});
      return weldForms([[l(-1), 0, 0, 0], [l(1), 0, 0, 0], [v, 0, 0, 0]]);
    }), runeMat, 0, 0, 0, {shadow:false});
    // 瓦礫の輪: 頭の高さを回る石の塊(大きさの揃わない砕石)
    const halo = fdPivot(g, 0, 4.6, 0);
    const shards = [];
    const shardGeo = fdGeo('fd.colShard', ()=> new THREE.IcosahedronGeometry(0.36, 0));
    const shardSizes = [[1.5, 1.4, 1.3], [1.0, 1.7, 1.2], [1.4, 1.0, 1.5], [1.6, 1.2, 1.0], [1.1, 1.1, 1.8]];
    for(let i = 0; i < 5; i++){
      const a = (i / 5) * Math.PI * 2;
      const sh = add(halo, shardGeo, stoneMat, Math.cos(a) * 2.1, Math.sin(a * 1.7) * 0.3, Math.sin(a) * 2.1);
      sh.scale.set(...shardSizes[i]);
      sh.rotation.set(i * 0.37, i * 1.1, i * 0.23);
      shards.push(sh);
    }
    return { body, parts:{kind:'colossus', armL, armR, halo, shards, shoulderL, shoulderR, eye} };
  }
