// プレイヤー/敵のリグ構築
// (06-player-enemy.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     PLAYER CONSTRUCTION (stylized primitive character)
  ========================================================= */
  // '#rrggbb' for the canvas-based texture generators (textures.js) -
  // classDef/cfg colours are plain numeric hex (THREE's own convention),
  // not CSS strings. Shared by buildPlayer/buildEnemy/buildBoss.
  const hexStr = n => '#'+n.toString(16).padStart(6,'0');

  /* ---- 布のシワ・素材感(ユーザー指摘: マントが板っぽい) ----
     これまでマント/コート類は単色フラットのPlaneGeometry1枚で、光の
     当たり方が変わらないため「プラスチックの板」に見えていた。対策は
     2つを組み合わせる:
       1. 幾何形状: PlaneGeometryを縦に分割し、中央の列だけ緩いS字で
          前後にずらして、布の折り目(縦のひだ)を立体的に示唆する
          (両端は0のまま固定して「垂れた布の縁」の読みを保つ)
       2. 素材: 胴体のclothMatと同じ手法(makeLeatherTexture+applyBump)
          でバンプ入りの生地テクスチャを与え、しわ・質感の陰影を足す
     形状のみ(色は呼び出し側のclassDef/uj.trim等に依存するため)を返す
     ヘルパーで、マント/コート系の全箇所から共通で呼ぶ。 */
  function makeClothPanel(w, h, colorHex, opts){
    opts = opts || {};
    const rows = opts.rows || 6;
    const geo = new THREE.PlaneGeometry(w, h, 2, rows);   // 3列(左端/中央/右端) x (rows+1)行
    const pos = geo.attributes.position;
    const foldDepth = opts.foldDepth != null ? opts.foldDepth : w*0.16;
    const waves = opts.waves != null ? opts.waves : 2.2;
    const phase = opts.phase || 0;
    for(let i=0;i<pos.count;i++){
      if(Math.abs(pos.getX(i)) > w*0.001) continue;   // 中央列だけを動かす
      const rowT = (pos.getY(i)/h) + 0.5;   // 0(下端)〜1(上端)
      pos.setZ(i, Math.sin(rowT*Math.PI*waves + phase) * foldDepth);
    }
    geo.computeVertexNormals();
    const mat = applyBump(new THREE.MeshStandardMaterial({
      map: makeLeatherTexture(hexStr(colorHex), opts.rx||1, opts.ry||2, {bump:0.07}),
      roughness: opts.roughness != null ? opts.roughness : 0.82,
      side: THREE.DoubleSide,
      emissive: opts.emissive != null ? opts.emissive : undefined,
      emissiveIntensity: opts.emissiveIntensity || 0,
    }));
    return new THREE.Mesh(geo, mat);
  }

  /* ---- 武器メッシュ(見た目) ----
     weaponKey で武器種ごとに全く別の形状を組み立てる。位置は仮置きで、
     呼び出し側(buildPlayer / swapPlayerWeaponVisual)が握りの位置に
     合わせて必ず上書きする。弓系(shortbow/crossbow)だけ playerMixerParts
     に弦・矢の参照を残す(構えを引く演出に使うため)。 */
  /* 特殊効果武器(ちぞめ・かげぬい・かいじん・はやて)は今までステータスと
     説明文だけが違う「見た目は普通の武器」だった。武器そのものに常時
     まとうオーラを与え、装備した瞬間に一目でそれと分かるようにする。
     色は各武器の由来(血/影/火/風)に合わせた。 */
  const SPECIAL_WEAPON_AURA = {
    chizome: 0xdd1133,   // ちぞめの大剣: 血の赤
    kagenui: 0x6a2ad8,   // かげぬいの小刀: 影の紫
    kaijin:  0xff7a1a,   // かいじんの杖: 炎の橙
    hayate:  0x1ad0f0,   // はやての弓: 風の水色(暖色の照明下でも埋もれないよう、やや濃いめに)
  };
  function buildWeaponAura(color){
    // a top-down camera at typical gameplay distance sees a ring almost
    // edge-on (it can vanish to a hairline), so the main body of the aura
    // is a soft glowing orb - readable from any angle - with a ring and
    // orbiting shards layered on top for texture up close
    const g = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.5, blending:THREE.AdditiveBlending, depthWrite:false});
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat);
    g.add(glow);
    const ringMat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.7, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false});
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 6, 16), ringMat);
    g.add(ring);
    const shardMat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.9, blending:THREE.AdditiveBlending, depthWrite:false});
    const shards = [];
    for(let i=0;i<3;i++){
      const a = (i/3)*Math.PI*2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.055,0), shardMat);
      shard.position.set(Math.cos(a)*0.26, Math.sin(a*1.7)*0.08, Math.sin(a)*0.26);
      g.add(shard); shards.push(shard);
    }
    g.userData.glow = glow; g.userData.ring = ring; g.userData.shards = shards;
    return g;
  }
  function updateWeaponAura(dt){
    const aura = playerMixerParts.weaponAura;
    if(!aura) return;
    aura.rotation.y += dt*1.4;
    aura.userData.ring.rotation.x += dt*0.9;
    const t = performance.now()*0.001;
    aura.userData.glow.material.opacity = 0.4 + 0.15*Math.sin(t*2.2);
    aura.userData.shards.forEach((s,i)=>{
      s.material.opacity = 0.6 + 0.35*Math.sin(t*3 + i*2.1);
    });
  }
  function buildWeaponMesh(weaponKey, classDef, bodyR, bodyH, HIP_Y, specialId){
    const weapon = new THREE.Group();
    /* CHARACTER-VIS-001 T-7(S-2): 武器の質感は WEAPON_FINISH(player-palette.js、
       服の PLAYER_FINISH とは別の表)から。Material は武器ごとに新しく作り、
       本体の役割別 Material とは共有しない(差し替え時の破棄で本体を巻き込まない) */
    const steel = new THREE.MeshStandardMaterial({color:0xd8dce0, ...WEAPON_FINISH.steel});
    const darkSteel = new THREE.MeshStandardMaterial({color:0x9aa4ae, ...WEAPON_FINISH.darkSteel});
    const woodMat = new THREE.MeshStandardMaterial({color:0x3a2818, ...WEAPON_FINISH.wood});
    /* 武器設定画(8職業 武器設定画)対応: 8種の武器すべてで、鍔・柄金具・
       弓の弭・杖の環飾りが共通してゴールド系の金属で統一されている一方、
       石(ジェム)の色だけがクラスごとに違う(剣士/戦騎士=青、盗賊=水色、
       バーサーカー=赤、弓師/鷹の目=赤褐色のビーズ、魔法使い=青、
       魔導士=紫)。既存のtrimMat(呼び出し元でclassDef.trim/uj.trimを
       渡されるMaterial)は防具の差し色と共有のため、そのままでは魔法使い
       (紫)などで金属部が金色にならない。ここでは武器の金属部専用に
       固定のゴールドMaterial(goldTrim)を新設し、trimMatとは独立に
       全クラス共通で使う。ジェムはmakeGem()でクラスごとの色を都度指定する
       T-7(P-D1 / S-1): 武器装飾の色は全職共通の固定ゴールド(旧 0xc9a227)をやめ、
       配色表の各職の trim(転身中は上位職の行)にする。T-5 の Human Decision
       「武器装飾は palette の trim 系に統一」を引き継ぐ。変数名は既存のまま。
       T-7(S-6): 生成時(buildPlayer)と差し替え時(swapPlayerWeaponVisual)で
       作り方を分けないよう、槍・刀・魔法の剣・ボウガンの装飾(旧 引数 trimMat =
       呼び出し側の Material)もこの武器専用の trim に統一した */
    const weaponTrimHex = resolvePalette(paletteKeyFor(classDef.key, state.job, classDef.charKey)).trim;
    const goldTrim = new THREE.MeshStandardMaterial({color:weaponTrimHex, ...WEAPON_FINISH.trim});
    const trimMat = goldTrim;
    function makeGem(color, radius){
      return new THREE.Mesh(new THREE.OctahedronGeometry(radius || 0.035, 0),
        new THREE.MeshStandardMaterial({color, ...WEAPON_FINISH.gem, emissive:color}));
    }
    // 二刀流/両手斧のオフハンド(#39系)。dualblades以外では毎回nullに戻す
    // ―― swapPlayerWeaponVisual()で武器種を替えた時、前の武器の対が
    // 残ったままにならないようにするため
    playerMixerParts.offhandGeo = null;
    // 非対称弓(鷹の目)専用の弦取り付け点。鷹の目以外の武器では毎回
    // nullに戻す(残っていると他の弓/近接武器がupdateBowDraw()の
    // 非対称弓分岐に誤って入ってしまう)
    playerMixerParts.bowTipUp = null;
    playerMixerParts.bowTipDown = null;

    if(weaponKey==='greatsword'){
      if(state.job==='battleKnight'){
        // 戦騎士(#39系、意匠参考: 歴戦の騎士のエクスカリバー案): 大剣の
        // 重厚さではなく、細く長い装飾剣にする。刀身の幅を大剣の半分
        // 以下に絞り、長さを伸ばして「シュッとした」印象に寄せた
        //
        // グラフィック刷新: 平板2枚(blade+fuller)の組み合わせだった刀身を
        // 1本のPrism(先細りの六角断面押し出し)に置き換えた。断面自体が
        // 稜(鎬)のある形なので、fuller(添え板)無しでも「刀身に厚みが
        // ある」ことが伝わり、メッシュ数はむしろ1枚減っている
        const bladeGeo = makePrism({
          shape:[{x:0,z:0.020},{x:0.048,z:0.007},{x:0.048,z:-0.007},{x:0,z:-0.020},{x:-0.048,z:-0.007},{x:-0.048,z:0.007}],
          length:1.55, scaleStart:1, scaleEnd:0.42,
        });
        const blade = new THREE.Mesh(bladeGeo, steel);
        blade.position.y = 0.13;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.044,0.24,4), steel);
        tip.position.y = 1.79;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36,0.045,0.05), goldTrim);
        guard.position.y = 0.10;
        const guardTipL = new THREE.Mesh(new THREE.SphereGeometry(0.032,7,6), goldTrim);
        guardTipL.position.set(0.18,0.10,0);
        const guardTipR = guardTipL.clone(); guardTipR.position.x = -0.18;
        // 武器設定画: 柄は青系の巻き革(ジェムと同じ青系統)。柄の途中に
        // 金の帯を1本入れて「巻き模様」の区切りを示す
        const gripMat = new THREE.MeshStandardMaterial({color:0x1c2c54, roughness:0.7});
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026,0.028,0.36,8), gripMat);
        hilt.position.y = -0.10;
        const gripBand = new THREE.Mesh(new THREE.TorusGeometry(0.028,0.008,6,10), goldTrim);
        gripBand.position.y = -0.10; gripBand.rotation.x = Math.PI/2;
        const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.06,0), goldTrim);
        pommel.position.y = -0.30;
        // 鍔の中央に嵌まる青いジェム(設定画の意匠)。鍔の前面にわずかに
        // 突き出す位置に置く
        const gem = makeGem(0x2a6fd6, 0.042);
        gem.position.set(0, 0.10, 0.045);
        weapon.add(blade, tip, guard, guardTipL, guardTipR, hilt, gripBand, pommel, gem);
        weapon.position.set(0, HIP_Y+bodyH*0.55, 0.30);
      } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15,1.15,0.045), steel);
      blade.position.y = 0.72;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.108,0.26,4), steel);
      tip.position.y = 1.42; tip.rotation.y = Math.PI/4;
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.04,1.0,0.06), darkSteel);
      fuller.position.y = 0.72;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.07,0.09), goldTrim);
      guard.position.y = 0.12;
      // 武器設定画: 鍔の両端が外側へ尖った小さな翼状の意匠。フラットな
      // バーの両端に小さな三角錐を足すだけの軽い装飾
      const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.05,0.09,3), goldTrim);
      wingL.position.set(0.25,0.12,0); wingL.rotation.z = -Math.PI/2;
      const wingR = wingL.clone(); wingR.position.x = -0.25; wingR.rotation.z = Math.PI/2;
      // 柄は赤系の巻き革(設定画の意匠)
      const gripMat = new THREE.MeshStandardMaterial({color:0x5a1c1c, roughness:0.75});
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.3,6), gripMat);
      hilt.position.y = -0.06;
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.055,8,8), goldTrim);
      pommel.position.y = -0.22;
      // 鍔中央の青いジェム
      const gem = makeGem(0x2a6fd6, 0.05);
      gem.position.set(0, 0.12, 0.07);
      weapon.add(blade, tip, fuller, guard, wingL, wingR, hilt, pommel, gem);
      weapon.position.set(0, HIP_Y+bodyH*0.55, 0.30);
      }

    } else if(weaponKey==='spear'){
      // 大剣とは対照的に、細長い柄の先に小さな穂先。両手持ちで柄の中程を握る
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.032,1.55,7), woodMat);
      shaft.position.y = 0.15;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.075,0.42,4), steel);
      head.position.y = 1.05;
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.032,0.16,6), darkSteel);
      socket.position.y = 0.80;
      const wing1 = new THREE.Mesh(new THREE.ConeGeometry(0.05,0.16,3), trimMat);
      wing1.position.set(0.06,0.74,0); wing1.rotation.z = -Math.PI/2.3;
      const wing2 = wing1.clone(); wing2.position.x = -0.06; wing2.rotation.z = Math.PI/2.3;
      const butt = new THREE.Mesh(new THREE.ConeGeometry(0.03,0.14,4), darkSteel);
      butt.position.y = -0.62; butt.rotation.x = Math.PI;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.034,0.034,0.22,6), trimMat);
      grip.position.y = -0.15;
      weapon.add(shaft, head, socket, wing1, wing2, butt, grip);
      weapon.position.set(0, HIP_Y+bodyH*0.50, 0.30);

    } else if(weaponKey==='dualblades'){
      // 二刀流(#39系)。バーサーカー転身時は双剣ではなく両手斧(意匠参考:
      // 双斧の蛮族戦士案)に差し替える。片手分の形状をbuildDualUnit()に
      // まとめ、左右反転した対をplayerMixerParts.offhandGeoへ積んで
      // おくことで、呼び出し側(buildPlayer/swapPlayerWeaponVisual)が
      // 左手基準で配置する ―― 骨格・武器選択ロジックには触れず、
      // 「主武器と同じ形をもう一つ、逆の手に追加する」だけで二刀流の
      // シルエットを作っている
      const isAxe = state.job === 'berserker';
      function buildDualUnit(){
        const u = new THREE.Group();
        if(isAxe){
          // 武器設定画: 左右対称の双頭斧ではなく、片側だけに大きく張り出す
          // 三日月刃+反対側の小さな突起(石突)を持つ「隻頭の手斧」を
          // 対で構える意匠。柄は赤茶の革巻き、刃元に金の座金、赤いジェムを
          // 一つ添える
          const handleMat = new THREE.MeshStandardMaterial({color:0x4a2418, roughness:0.75});
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.026,0.46,6), handleMat);
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.20,0.11,3), darkSteel);
          blade.position.set(0.13,0.20,0); blade.rotation.z = -Math.PI/2;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028,0.13,4), darkSteel);
          spike.position.y = 0.32;
          const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.038,0.10,6), goldTrim);
          socket.position.set(0.02,0.20,0);
          const buttRing = new THREE.Mesh(new THREE.TorusGeometry(0.032,0.010,6,10), goldTrim);
          buttRing.position.y = -0.27;
          const gem = makeGem(0xc0392b, 0.026);
          gem.position.set(0.05,0.20,0.05);
          u.add(handle, blade, spike, socket, buttRing, gem);
        } else {
          // 武器設定画: 三角断面のまま幅を広げ奥行きを詰めて、細い錐状の
          // 刃から穂先(スピアヘッド)状の広い刃へ寄せる。柄頭は環状の
          // リングポメル(設定画の指ぬき状の意匠)にする
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.040,0.30,4), goldTrim);
          blade.scale.set(1.55, 1, 0.55);
          blade.position.y = 0.20;
          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12,0.024,0.03), goldTrim);
          guard.position.y = 0.03;
          const gem = makeGem(0x2a8f9e, 0.018);
          gem.position.set(0, 0.03, 0.025);
          const hiltMat = new THREE.MeshStandardMaterial({color:0x3a1e14, roughness:0.8});
          const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,0.14,6), hiltMat);
          hilt.position.y = -0.06;
          const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.026,0.009,6,10), goldTrim);
          pommelRing.position.y = -0.15;
          u.add(blade, guard, gem, hilt, pommelRing);
        }
        return u;
      }
      weapon.add(buildDualUnit());
      weapon.position.set(bodyR+0.12, HIP_Y+bodyH*(isAxe?0.62:0.72)+0.05, 0.05);
      const offUnit = buildDualUnit();
      offUnit.scale.x = -1;   // 左右反転(刃/斧頭の向きを揃える)
      playerMixerParts.offhandGeo = offUnit;

    } else if(weaponKey==='katana'){
      // 双剣の短い刃とは対照的に、長く反りのある一振り。鍔と柄糸を巻いた柄で
      // 「一撃の重み」のシルエットを作る
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075,0.78,0.028), steel);
      blade.position.y = 0.52; blade.rotation.z = 0.05; // わずかな反りの表現
      const backEdge = new THREE.Mesh(new THREE.BoxGeometry(0.02,0.74,0.028), darkSteel);
      backEdge.position.set(-0.03,0.52,0); backEdge.rotation.z = 0.05;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05,0.14,4), steel);
      tip.position.y = 0.95; tip.rotation.z = 0.05;
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.025,8), trimMat);
      tsuba.position.y = 0.10; tsuba.rotation.x = Math.PI/2;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.028,0.32,6), new THREE.MeshStandardMaterial({color:0x1a1410}));
      hilt.position.y = -0.08;
      weapon.add(blade, backEdge, tip, tsuba, hilt);
      weapon.position.set(bodyR+0.12, HIP_Y+bodyH*0.68, 0.05);

    } else if(weaponKey==='staff'){
      // 武器設定画: 魔法使い/魔導士とも黒っぽい柄軸+金の環飾りは共通で、
      // 石(ジェム)の色と柄の規模(長さ・石の大きさ・飾りの華やかさ)だけが
      // 違う ―― 魔導士は「地面に着きそうな長さ」の巨大な杖、頂部は
      // 星形のゴールドの意匠に紫の石、魔法使いは環に嵌まった青い石の
      // シンプルな杖
      const isArchmage = state.job === 'archmage';
      const shaftMat = new THREE.MeshStandardMaterial({color:0x1c1814, roughness:0.6});
      const shaftLen = isArchmage ? 1.05 : 0.85;
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(isArchmage?0.028:0.025, isArchmage?0.034:0.03, shaftLen, 6), shaftMat);
      const gemY = isArchmage ? 0.58 : 0.46;
      const gem = makeGem(isArchmage ? 0x8a3fd4 : 0x2a5bc4, isArchmage ? 0.12 : 0.095);
      gem.position.y = gemY;
      // 石を抱え込むゴールドの環(魔法使い)/星形の爪(魔導士)
      const parts = [staff, gem];
      if(isArchmage){
        for(let i=0;i<4;i++){
          const ang = i*Math.PI/2 + Math.PI/4;
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032,0.15,4), goldTrim);
          claw.position.set(Math.cos(ang)*0.10, gemY+Math.sin(ang)*0.10, 0);
          claw.rotation.z = ang - Math.PI/2;
          parts.push(claw);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13,0.018,6,12), goldTrim);
        ring.position.y = gemY;
        parts.push(ring);
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105,0.016,6,12), goldTrim);
        ring.position.y = gemY;
        parts.push(ring);
      }
      // 柄の途中の金の帯+小さなジェム(設定画の中程の飾り)
      const band = new THREE.Mesh(new THREE.TorusGeometry(isArchmage?0.036:0.032, 0.008, 6, 10), goldTrim);
      band.position.y = shaftLen*0.18; band.rotation.x = Math.PI/2;
      const smallGem = makeGem(isArchmage ? 0x8a3fd4 : 0x2a5bc4, isArchmage?0.036:0.03);
      smallGem.position.y = shaftLen*0.18;
      // 石突(杖の下端、尖った金具)
      const ferrule = new THREE.Mesh(new THREE.ConeGeometry(isArchmage?0.034:0.028, 0.11, 4), goldTrim);
      ferrule.position.y = -shaftLen/2 - 0.02; ferrule.rotation.x = Math.PI;
      parts.push(band, smallGem, ferrule);
      weapon.add(...parts);
      weapon.position.set(bodyR+(isArchmage?0.18:0.16), HIP_Y+bodyH*(isArchmage?0.40:0.42), 0.06);

    } else if(weaponKey==='spellblade'){
      // 杖の「掲げる」シルエットから、片手剣の「構える」シルエットへ。
      // 刃に魔力の発光(emissive)を入れて、杖と同じ魔法使いだと分かるようにする
      const glowMat = new THREE.MeshStandardMaterial({color:0xc9a8ff, emissive:0x8a5fe0, emissiveIntensity:0.55, roughness:0.35, metalness:0.4});
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.62,0.03), glowMat);
      blade.position.y = 0.40;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06,0.16,4), glowMat);
      tip.position.y = 0.77;
      const guard = new THREE.Mesh(new THREE.SphereGeometry(0.06,8,8), trimMat);
      guard.position.y = 0.08; guard.scale.set(1.4,0.5,1);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026,0.026,0.22,6), woodMat);
      hilt.position.y = -0.08;
      weapon.add(blade, tip, guard, hilt);
      weapon.position.set(bodyR+0.12, HIP_Y+bodyH*0.66, 0.05);

    } else if(weaponKey==='crossbow'){
      // 弓の弧形シルエットとは似ても似つかない、抱え込むように構える重量級の
      // ボウガン。台尻(肩に当てる後方部)・本体(銃身)・フォアグリップ・
      // スコープを組み合わせた「機体」のような塊にし、弓腕(prod)も
      // 厚みを持たせて機械的にした。弦・矢の駆動は既存の弓と同じ仕組み
      // (bowString/nockArrow)をそのまま使う
      const strMat = new THREE.MeshStandardMaterial({color:0xe8e0cc});
      const stockMat = new THREE.MeshStandardMaterial({color:0x2a1e14, roughness:0.75});
      // 台尻: 肩/脇に抱え込む後方のかたまり
      const stockBack = new THREE.Mesh(new THREE.BoxGeometry(0.10,0.15,0.30), stockMat);
      stockBack.position.z = -0.22;
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.075,0.06,0.18), stockMat);
      cheek.position.set(0,0.09,-0.18);
      // 本体(銃身): 前方のフォアグリップまで一体化した長い塊
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.08,0.10,0.66), darkSteel);
      body.position.z = 0.12;
      const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.034,0.17,6), stockMat);
      foregrip.position.set(0,-0.11,0.32); foregrip.rotation.x = Math.PI/2;
      const trigger = new THREE.Mesh(new THREE.TorusGeometry(0.045,0.013,6,10,Math.PI*1.3), darkSteel);
      trigger.position.set(0,-0.07,-0.04); trigger.rotation.x = Math.PI/2;
      // 弓腕(prod): 弓よりずっと厚みのある、機械的な水平バー
      const limb = new THREE.Mesh(new THREE.BoxGeometry(0.74,0.05,0.065), darkSteel);
      limb.position.z = 0.36;
      const limbCapR = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.075,0.09), trimMat);
      limbCapR.position.set(0.37,0,0.36);
      const limbCapL = limbCapR.clone(); limbCapL.position.x = -0.37;
      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.14,0.10,0.15), trimMat);
      riser.position.z = 0.36;
      // スコープ(小型): 上部に載せて「銃らしさ」を足す
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,0.22,8), darkSteel);
      scope.position.set(0,0.085,0.02); scope.rotation.x = Math.PI/2;
      const scopeGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.024,0.024,0.02,8),
        new THREE.MeshStandardMaterial({color:0x4fc3e8, emissive:0x2a8ab0, emissiveIntensity:0.5}));
      scopeGlass.position.set(0,0.085,0.13); scopeGlass.rotation.x = Math.PI/2;

      const strGeo = new THREE.CylinderGeometry(0.007,0.007,1,4);
      const nock = new THREE.Object3D();
      nock.position.set(0,0,-0.05);
      const segUp = new THREE.Mesh(strGeo, strMat);
      const segDn = new THREE.Mesh(strGeo, strMat);
      weapon.add(stockBack, cheek, body, foregrip, trigger, limb, limbCapR, limbCapL, riser, scope, scopeGlass, nock, segUp, segDn);
      playerMixerParts.bowString = nock;
      playerMixerParts.bowSegs = [segUp, segDn];
      playerMixerParts.bowLimbY = 0.0;   // ボウガンは弦が水平(bodyと平行)なので上下限は使わない
      playerMixerParts.bowLimbX = 0.37;  // 左右の弓腕の先(横方向の限界、limbの半幅と合わせる)
      playerMixerParts.bowLimbZ = 0.36;  // 弓腕(弦の固定点)の前後位置
      const arrow = new THREE.Group();
      const nshaft = new THREE.Mesh(new THREE.CylinderGeometry(0.010,0.010,0.34,5),
        new THREE.MeshStandardMaterial({color:0x5a4a3a, roughness:0.8, metalness:0.3}));
      const nhead = new THREE.Mesh(new THREE.ConeGeometry(0.026,0.07,4),
        new THREE.MeshStandardMaterial({color:0xb8bcc4, metalness:0.6, roughness:0.3}));
      nhead.position.y = 0.20;
      nshaft.rotation.x = Math.PI/2; nhead.rotation.x = Math.PI/2;
      arrow.add(nshaft, nhead);
      arrow.position.set(0,0,-0.05);
      arrow.visible = false;
      weapon.add(arrow);
      playerMixerParts.nockArrow = arrow;
      // 弓より低く、体に引き寄せた位置に構える(抱え込むような佇まいにする)
      weapon.position.set(0.02, HIP_Y+bodyH*0.46, 0.18);

    } else {
      // shortbow (デフォルト/初期武器)。鷹の目(#39系)は「小弓→大弓」の
      // 指示により、半径・弦・矢とも一回り大きい専用寸法にする。scaleで
      // はなく寸法そのものを変えているのは、上位職共通の1.32倍
      // (applyJobPromotionVisual)と掛け合わさっても不自然にならないよう
      // にするため
      const isHawkEye = state.job === 'hawkEye';
      // 武器設定画: 弓本体は両クラスとも茶色の木部(classDef.trim/uj.trimを
      // そのまま使うと、鷹の目はuj.trim=青緑になってしまい、設定画の
      // 茶色い弓と全く違う色になる)。木部は固定色にし、握り部分の赤茶の
      // ビーズだけジェム色(赤褐色)で差し色にする
      const bowWoodMat = new THREE.MeshStandardMaterial({color:0x5a3820, roughness:0.7});
      const bowBeadColor = 0xb0502a;
      // ユーザー指摘:「弦じゃなくて弓の方をきちんと持つように」―― 従来は
      // 弓のTorus Geometryが原点(=握りの手の位置)を中心とした「ドーナツの
      // 穴」になっており、手はリング材(弓本体)ではなく空洞(すぐそばの弦)
      // に重なって見えていた。握りの位置に弓本体の実体(グリップ材)を
      // 追加し、手が弓の木部を掴んでいるように見せる
      const gripMat = new THREE.MeshStandardMaterial({color:0x2a1c14, roughness:0.8});
      let bow, bowLimbY, bowTipUp = null, bowTipDown = null;
      if(isHawkEye){
        /* 武器設定画: 弓師の左右対称な小弓とは違い、鷹の目(大弓/和弓風)は
           握りが中心ではなく下から1/3の位置にある非対称な長弓 ――
           上の弓幹(弭まで)がずっと長く、下の弓幹は短い。対称なTorus
           一つでは表現できないため、半径の異なる2本のTorus Arc(弧、
           arc=Math.PIのちょうど半円)を、それぞれ「弧のちょうど反対側
           の点(θ=π)が武器原点(=握りの手の位置)に一致する」よう
           position/rotationを計算して継ぎ目なく配置する(半円なので
           θ=πは弧の終点そのもの ―― 計算はコード側のコメント参照)。
           弦の取り付け点(bowTipUp/bowTipDown)も、この2本の弧の実際の
           先端(θ=0側、原点から見て弧の反対の端)に正確に合わせて計算する。 */
        const rUp = 0.58, rDn = 0.28;
        const rotUp = Math.PI*0.38, rotDn = -Math.PI*0.62;
        const limbUp = new THREE.Mesh(new THREE.TorusGeometry(rUp,0.034,6,14,Math.PI), bowWoodMat);
        limbUp.rotation.z = rotUp;
        limbUp.position.set(rUp*Math.cos(rotUp), rUp*Math.sin(rotUp), 0);
        const limbDn = new THREE.Mesh(new THREE.TorusGeometry(rDn,0.034,6,14,Math.PI), bowWoodMat);
        limbDn.rotation.z = rotDn;
        limbDn.position.set(rDn*Math.cos(rotDn), rDn*Math.sin(rotDn), 0);
        bow = new THREE.Group();
        bow.add(limbUp, limbDn);
        // 弧の「原点でない方の端」(θ=0)の実座標 = position*2(半円のθ=π
        // が原点に来るよう位置決めしているため、θ=0側はその点対称)
        bowTipUp = {x: rUp*Math.cos(rotUp)*2, y: rUp*Math.sin(rotUp)*2, z: 0};
        bowTipDown = {x: rDn*Math.cos(rotDn)*2, y: rDn*Math.sin(rotDn)*2, z: 0};
        bowLimbY = rUp*0.9;   // 未使用(bowTipUp/Downがある場合はそちら優先)だが保険で残す
      } else {
        const bowR = 0.34;
        bow = new THREE.Mesh(new THREE.TorusGeometry(bowR,0.028,6,18,Math.PI*1.35), bowWoodMat);
        bow.rotation.z = Math.PI*0.32;
        bowLimbY = bowR*0.926;
      }
      // 握りの実体(グリップ)。弓の弧全体と同じ傾き(archerはbow.rotation.z、
      // 鷹の目は上下の弧の中間的な傾き)を持たせ、原点(手の位置)に沿わせる
      const gripTilt = isHawkEye ? (Math.PI*0.38 + -Math.PI*0.62)/2 : Math.PI*0.32;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.030,0.030, isHawkEye?0.22:0.16, 8), gripMat);
      grip.rotation.z = gripTilt;
      const bead = makeGem(bowBeadColor, isHawkEye?0.026:0.020);
      bead.position.z = 0.025;
      /* The string is two segments meeting at the nock, not one rigid bar.
         A single cylinder can only ever be pulled straight back along one
         axis, so the moment the drawing hand is anywhere off that axis the
         string stops touching it - and the hand is wherever the shoulder and
         elbow put it. Two segments running from each limb tip to the nock
         connect no matter where that point ends up, and give the drawn bow
         its V. */
      const strMat = new THREE.MeshStandardMaterial({color:0xe8e0cc});
      const strGeo = new THREE.CylinderGeometry(0.006,0.006,1,4);
      const nock = new THREE.Object3D();
      nock.position.set(isHawkEye?0.07:0.05,0,0);
      const segUp = new THREE.Mesh(strGeo, strMat);
      const segDn = new THREE.Mesh(strGeo, strMat);
      weapon.add(bow, grip, bead, nock, segUp, segDn);
      playerMixerParts.bowString = nock;        // the nocking point itself
      playerMixerParts.bowSegs = [segUp, segDn];
      playerMixerParts.bowLimbY = bowLimbY;     // where the string meets the limbs (対称弓のみ使用)
      playerMixerParts.bowTipUp = bowTipUp;     // 非対称弓(鷹の目)の上弦点(あればbowLimbYより優先)
      playerMixerParts.bowTipDown = bowTipDown; // 非対称弓(鷹の目)の下弦点
      // an arrow sitting on the string while the bow is drawn. It points
      // along the bow's local -X, which becomes the character's forward once
      // the bow is turned into the aiming plane.
      const arrow = new THREE.Group();
      const arrowLen = isHawkEye ? 0.80 : 0.62;
      const nshaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,arrowLen,5),
        new THREE.MeshStandardMaterial({color:0x6a5236, roughness:0.9}));
      const nhead = new THREE.Mesh(new THREE.ConeGeometry(0.032,0.10,4),
        new THREE.MeshStandardMaterial({color:0xc8ccd4, metalness:0.5, roughness:0.4}));
      nhead.position.y = arrowLen*0.56;
      const nfl = new THREE.Mesh(new THREE.BoxGeometry(0.005,0.09,0.07),
        new THREE.MeshStandardMaterial({color:0xd8c078, roughness:0.9}));
      nfl.position.y = -arrowLen*0.44;
      arrow.add(nshaft, nhead, nfl);
      arrow.rotation.z = Math.PI/2;      // lay the arrow along local -X
      arrow.position.set(isHawkEye?0.07:0.05, 0, 0);
      arrow.visible = false;
      weapon.add(arrow);
      playerMixerParts.nockArrow = arrow;
      weapon.position.set(0.06, HIP_Y+bodyH*0.62, isHawkEye?0.30:0.34);
    }
    /* VISUAL-REBUILD-001 VR-1(DEC-048)/ CHARACTER-REBUILD-001 W2(DEC-050): 武器の素材(形・寸法・位置は変えない)。
       8 職の全武器で、鋼 = 研いだ鋼、暗い鋼、金具 = 金属、木部 = 木、柄の巻き(艶の少ない Material)= 革。
       ジェム(発光)・オーラ・矢羽の布は対象外。影の旅人の行は 'wanderer'(対象外) */
    if(isVr1PaletteKey(paletteKeyFor(classDef.key, state.job, classDef.charKey))){
      const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const done = new Set();
      weapon.traverse(o => {
        const m = o.isMesh && o.material;
        if(!m || !m.isMeshStandardMaterial || done.has(m) || m.userData.vr1Finish) return;
        if(m.emissive && m.emissive.getHex() !== 0 && m !== goldTrim) return;   // ジェム
        if(m.transparent) return;
        done.add(m);
        let key, hex = null;
        if(m === steel) key = 'weaponSteel';
        else if(m === darkSteel) key = 'weaponDarkSteel';
        else if(m === goldTrim) key = 'weaponTrim';
        else if(m === woodMat) key = 'weaponWood';
        else if(m.metalness >= 0.3) key = 'weaponSteel';
        else if(m.roughness >= 0.85) return;   // 矢羽・布の飾り(従来のまま)
        else { key = 'leather'; hex = m.color.getHex(); }   // 柄の巻き
        attachCharacterShading(m, v3);
        vr1SetMaterial(m, hex, key);
      });
    }
    const auraColor = SPECIAL_WEAPON_AURA[specialId];
    if(auraColor){
      const aura = buildWeaponAura(auraColor);
      // 弓系は打撃武器と違い切っ先が定まらないので、武器全体の中心寄りに置く
      aura.position.y = (weaponKey==='shortbow' || weaponKey==='crossbow') ? 0 : 0.85;
      weapon.add(aura);
      playerMixerParts.weaponAura = aura;
    } else {
      playerMixerParts.weaponAura = null;
    }
    return weapon;
  }

  /* BUILD の絶対値同士の整合(CHARACTER-VIS-001 T-2)。外れていれば
     console.error で知らせるだけで、組み立ては続ける ―― E2E の watchErrors
     が拾う。正常時は何も出さない。キーごとに1回だけ。 */
  const _buildChecked = new Set();
  /* 股関節のピボットの高さ(world)。現行の行はベルトの線(hipY)の 0.03 上。
     hipJointDrop(CHARACTER-BODY-001 の体型の比較プロトタイプの行だけが持つ)は、そこから骨盤の中へ
     下げる量。既存の行には無い = 0 で、値は今までの hipY + 0.03 と完全に同じ */
  function hipJointY(B){
    return B.hipY + 0.03 - (B.hipJointDrop || 0);
  }
  /* 体の位置の基準(CHARACTER-BODY-001 Phase 2-C、衣装・装飾の装着位置の共通の基準)。world の高さ(m、足の裏 = 0)。
     衣装・装飾はこの名前で高さを決める(床からの絶対値で置かない)。部位の親(waist / 膝 / 頭のピボット)は今のまま:
       head      頭の中心(headLookPivot の原点)     neck      胴の上端(襟)
       shoulder  肩のピボット                        chest     胸(胸当ての中心、胴の 0.66)
       abdomen   腹(胴の断面 abdomen、胴の 0.33)    belt      ベルト線 = waist のピボット(hipY)
       hipJoint  股関節のピボット(骨盤の中)         crotch    骨盤の下端 = 見える股下
       knee      膝のピボット                        ankle     足首(脛の下端)       sole  足の裏(0) */
  function bodyAnchors(B){
    const hipJoint = hipJointY(B);
    return {
      head: B.hipY + B.height + B.headGap, neck: B.hipY + B.height,
      shoulder: B.hipY + B.height * 0.90, chest: B.hipY + B.height * 0.66, abdomen: B.hipY + B.height * 0.33,
      belt: B.hipY, hipJoint, crotch: B.hipY - B.pelvisDrop - B.pelvisH / 2,
      knee: hipJoint - B.thighLen, ankle: hipJoint - B.thighLen - B.calfLen, sole: 0,
    };
  }
  /* 素体の印(CHARACTER-BODY-001)。胴・骨盤・首・腕・手・脚・ブーツのメッシュに付ける。顔確認モードの
     「素体」(衣装を隠して体型だけを見る)が読むだけで、ゲームの見た目・動きには関わらない */
  function markBodyCore(...meshes){
    meshes.forEach(m=>{ if(m) m.userData.bodyCore = true; });
  }
  function checkBuild(key, B){
    if(_buildChecked.has(key)) return;
    _buildChecked.add(key);
    const EPS = 0.001, bad = [];
    if(Math.abs(B.hipY - (B.hipJointDrop || 0) - (B.thighLen + B.calfLen)) > EPS) bad.push('hipY - hipJointDrop != thighLen + calfLen');
    if(Math.abs(B.stature - (B.hipY + B.height + B.headGap + B.headR)) > EPS) bad.push('stature != hipY + height + headGap + headR');
    if(!(B.headGap - B.headR > 0)) bad.push('neck hidden (headGap <= headR)');
    if(B.stanceW + B.thigh > B.hipR * PELVIS_SECTION_RATIOS.hip.widthMul + EPS) bad.push('leg root outside pelvis (stanceW + thigh > hipR*1.10)');
    if(bad.length) console.error(`BUILD[${key}] inconsistent: ${bad.join('; ')}`);
  }

  /* 関節球の半径(CHARACTER-VIS-001 T-3 Step 1)。隣り合う2つの断面の
     端(05 の *_SECTION_RATIOS の widthMul)の大きい方 × JOINT_CAP_K。
     球が断面より大きく出っ張って「玉が挟まった」ように見えないよう、
     ほぼ断面と同じ太さで繋ぎ目だけを覆う。旧: 膝 calf×0.98(断面の約1.09倍)、
     肘 forearm×1.06(約1.06倍)。k の最終値は V-1 で Human が確認する */
  const JOINT_CAP_K = 1.02;
  function jointCapRadius(aHalfWidth, bHalfWidth){
    return Math.max(aHalfWidth, bHalfWidth) * JOINT_CAP_K;
  }

  /* CHARACTER-REBUILD-001 W6: 影の旅人以外のプレイヤーの衣装は丸い断面(makeGarmentLoft、05-rendering-rig.js) */
  function buildPlayer(classDef, gender){
    return withRoundGarments(classDef && classDef.charKey !== 'wanderer', () => buildPlayerParts(classDef, gender));
  }
  function buildPlayerParts(classDef, gender){
    const group = new THREE.Group();
    const isFemale = gender === 'female';   // 髪色など見た目の既存用途だけ(体格は BUILD)
    // CHARACTER-VIS-001 T-2: 体格はキャラクター系列ごとの固定 BUILD。上位職は
    // classDef.key が基礎職のままなので系列を継承し、表に無いキーは剣士の BUILD。
    // 影の旅人(charKey)は classDef.key が剣士(kit)のままでも独立の BUILD.wanderer
    // (CHARACTER-VIS-002 T-0: 剣士の体格の改善に巻き込まない。値は同じ)
    const buildKey = classDef.charKey === 'wanderer' ? 'wanderer' : classDef.key;
    const B = BUILD[buildKey] || BUILD.warrior;
    checkBuild(buildKey, B);
    /* CHARACTER-VIS-002 T-1(DEC-036): 4職だけが選ぶ頭・顔の改善(頭の下半分の丸い断面、
       角の目立たない目、頭へ埋まる首)。影の旅人(charKey)は既定のまま(DEC-034 の完成形、AD-3) */
    const softHead = classDef.charKey !== 'wanderer';
    /* VISUAL-REBUILD-001 VR-1(DEC-048): 剣士の系列だけが素材の差し込み(character-shading.js)と細い暗色の
       輪郭線を持つ。影の旅人(charKey)は対象外。どの質感を使うかは applyPlayerPalette() が配色表の行で
       決める(VR1_PALETTE_KEYS)。CHARACTER-REBUILD-001 W2(DEC-050)で 8 職すべてへ広げた */
    const vr1Build = classDef.charKey !== 'wanderer';   // CHARACTER-REBUILD-001 W2(DEC-050): 8 職すべて
    /* VISUAL-REBUILD-001 VR-2a(DEC-049 H-4 = A): 体の部位を 12〜14 点・6〜9 段の断面(core/body-shape-vr2.js)にし、
       手を 1 メッシュの握りの手にする。骨の長さ・ピボット・BUILD は変えない。CHARACTER-REBUILD-001 で剣士の系列から
       8 職へ広げた(影の旅人は今のまま) */
    const vr2Body = vr1Build;
    const headSections = softHead ? devHeadSections() : undefined;   // 4職 = 案 2(HEAD_SECTIONS_V4B)。顔確認モードの比較だけ差し替わる
    const bodyH = B.height;
    const HIP_Y = B.hipY;      // the belt line: legs below, torso above
    const A = bodyAnchors(B);  // 体の位置の基準(衣装・装飾の装着位置。CHARACTER-BODY-001 Phase 2-C)
    playerMixerParts.anchors = A;
    const bodyR = B.chest;
    playerMixerParts.build = B;

    /* CHARACTER-VIS-001 T-4(Human Decision: 「肌の色黒くない？各職業で肌色を分けて
       欲しい」): 職ごとの肌色(候補値)。剣士 = アジア系の色白 / 魔法使い = イギリス系の
       色白 / 盗賊 = 日本人の色白 / 弓師 = 日本人の色黒。上位職は基礎職の値を継承。
       値は Human 指定(「肌色そのものをリアルにするより、見下ろしのゲームカメラで
       自然な肌色に見える値」を優先。顔より手・腕の肌色が識別に効く)。
       影の旅人(charKey)は剣士と分け、やや青白く血色を抑えた肌(服を真っ黒に
       しなくても「普通の人間とは少し違う」感じ)。旧: 全職 0xe8b98a */
    const SKIN_COLOR = { warrior:0xffe6d2, mage:0xffeee5, rogue:0xffe7d4, archer:0xe8bd98, wanderer:0xe8dce0 };
    const skinKey = classDef.charKey === 'wanderer' ? 'wanderer' : classDef.key;
    const skinMat = new THREE.MeshStandardMaterial({color:SKIN_COLOR[skinKey] ?? 0xe8b98a, roughness:0.8});
    // cloth/leather and armor trim used to be flat colour fills - the same
    // procedural surface technique the world's walls/floors already use
    // (textures.js), pointed at the class's own colour instead of a fixed
    // stone/wood palette, so a "worked material" reads on the character too
    /* CHARACTER-VIS-001 T-5: 色はプレイヤー専用の配色表(player-palette.js)から
       取る。CLASSES の color / trim は支援AI・VFX・足元リングも読むため変えない。
       ここでは表の行の色で作り、最後に applyPlayerPalette() が全 role を上書きする */
    const palKey = paletteKeyFor(classDef.key, null, classDef.charKey);
    const pal = resolvePalette(palKey);
    const clothMat = applyBump(new THREE.MeshStandardMaterial({
      map: makeLeatherTexture(hexStr(pal.main), 2, 2), ...PLAYER_FINISH.cloth}));
    const trimMat = applyBump(new THREE.MeshStandardMaterial({
      map: makeMetalTexture(hexStr(pal.trim), 3, 1), ...PLAYER_FINISH.trim,
      emissive:pal.trim}));
    // Archmage昇格時、胸当てリング/ベルト/カフス/武器金具など「硬い金属
    // トリム」全般(このtrimMat一つで共有)も参考画像に合わせて暗色へ
    // 差し替えられるよう公開しておく(clothMat等と同じ差分方式)
    playerMixerParts.trimMat = trimMat;
    /* Flat-shaded twins for the lathed pelvis/pauldron/cuffs (armor and
       underlayers - the "hard plate" gem-cut look still suits those). The
       head used to get the same flatShading treatment, but the user asked
       for a rounder, softer face closer to a reference image, so the head
       now uses smooth skinMat directly instead of a flat-shaded twin - see
       the head lathe below. A low segment count alone doesn't read as
       faceted - LatheGeometry's default smooth vertex normals blend right
       through the facets, which is why the torso/limbs already read as
       smoothly round despite being lathed too. flatShading swaps that for
       per-face normals, which is what actually turns "a lathe with few
       segments" into a visible gem-cut. Cloned rather than set on
       clothMat/trimMat directly, since those are shared with the (still
       meant to be smooth) limbs, torso, weapon trim and so on. */
    const clothMatFlat = clothMat.clone(); clothMatFlat.flatShading = true;
    const trimMatFlat = trimMat.clone();  trimMatFlat.flatShading = true;
    /* T-5 の役割別 Material(P-D3)。sub = メインと分けたい層(パンツ・袖)、
       layer = 白系の中のレイヤー、hat = 帽子。flat の双子は、今 flat の Material を
       使っている部品を flat のまま保つためだけに作る */
    const subMat = applyBump(new THREE.MeshStandardMaterial({
      map: makeLeatherTexture(hexStr(pal.sub), 2, 2), ...PLAYER_FINISH.cloth}));
    const subMatFlat = subMat.clone(); subMatFlat.flatShading = true;
    // W6: 丸い断面の衣装は滑らかな陰影で(面の角を見せない)。箱の部品は面ごとの法線なので見え方は変わらない
    if(vr1Build){ clothMatFlat.flatShading = false; trimMatFlat.flatShading = false; subMatFlat.flatShading = false; }
    const layerMat = new THREE.MeshStandardMaterial({color:pal.layer, ...PLAYER_FINISH.layer});
    const hatMat = new THREE.MeshStandardMaterial({color:pal.hat, ...PLAYER_FINISH.hat, side:THREE.DoubleSide});
    // Archmage昇格時の色差し替え(clothMat/trimMat)は.clone()で複製した
    // これらのFlat版には伝播しない(.clone()はプロパティのコピーであって
    // 参照の共有ではないため、後から親のmapを差し替えても子には反映
    // されない) ―― Torso/Pelvis(clothMatFlat)・Pauldron(trimMatFlat)も
    // 同じ「差分方式」で個別に公開しておく
    // clothMat自体もここで公開しておく(以前はMageブロック内でのみ公開
    // していたため、他クラスの昇格処理(例: Hawk Eyeのボディ色差し替え)
    // からは参照できなかった)
    playerMixerParts.clothMat = clothMat;
    playerMixerParts.clothMatFlat = clothMatFlat;
    playerMixerParts.trimMatFlat = trimMatFlat;
    // 軽装(ユーザー指摘: 盗賊は「鎧の部位が少なめの軽装」に)。全クラス
    // 共通の脛当て/籠手を盗賊だけ外し、肩当ても一回り小さくして防具の
    // 面積そのものを減らす ―― 素肌・布の見える面積が増えることで
    // 身軽さを表現する
    const lightArmor = classDef.key==='rogue';

    // legs - hip and knee are separate pivots and the boot hangs off the
    // shin, so the whole leg articulates. Previously the thigh swung while
    // the foot stayed planted where it was, which is most of why the
    // character read as a scarecrow being slid across the floor.
    const bootMat = new THREE.MeshStandardMaterial({color:pal.boot, ...PLAYER_FINISH.boot});
    // グラフィック刷新: LatheGeometry(limbGeo/LIMB_PROFILE.thigh)から
    // makeCharacterThigh()(Loft、05-rendering-rig.js)へ置き換え。Pelvis下端
    // (太い)→中央(自然な量感)→Knee(絞る)というテーパーを、旋盤の
    // 「あらゆる高さで断面が円」という制約なしに表現している(詳細は
    // makeCharacterThigh()側のコメント参照)。LIMB_PROFILE.thigh/limbGeo自体
    // は削除していない
    const thighGeo = vr2Body
      ? makeVr2BodyLoft('thigh', {width:B.thigh, depth:B.thigh, height:B.thighLen})
      : makeCharacterThigh({width:B.thigh, depth:B.thigh, height:B.thighLen});
    // 同様にCalf(脛)もmakeCharacterCalf()(Loft)へ置き換え。ThighのLoftとは
    // 逆に単調なテーパーではなく、Knee側→中腹(ふくらはぎの量感)→Ankle側
    // (絞る)という山型のシルエットにしている(詳細はmakeCharacterCalf()側の
    // コメント参照)。LIMB_PROFILE.calf/limbGeo自体は削除していない。Knee飾り球・
    // Ankle・Boot(Foot)は今回変更しないため、以降のコードは従来通り
    const shinGeo  = vr2Body
      ? makeVr2BodyLoft('calf', {width:B.calf, depth:B.calf, height:B.calfLen})
      : makeCharacterCalf({width:B.calf, depth:B.calf, height:B.calfLen});
    const legL = new THREE.Group(), legR = new THREE.Group();
    const kneeL = new THREE.Group(), kneeR = new THREE.Group();
    /* 足首(CHARACTER-BODY-001 A): 4 職はブーツ・つま先・足首の帯を足首のピボットの子にし、毎フレームの姿勢の最後に
       足首の角度の規則(core/foot-pose.js、updateFootPose)を当てる。影の旅人は対象外(今までどおり膝の子)。
       ピボットは足首の高さ ANKLE_PIVOT_Y(world、ブーツの中)。ブーツの寸法・置き方(足の裏が床)は今のまま */
    const useAnkle = classDef.charKey !== 'wanderer';
    const ANKLE_PIVOT_Y = 0.08;
    const ankles = [];
    [[legL,kneeL,-B.stanceW],[legR,kneeR,B.stanceW]].forEach(([hip,knee,x])=>{
      hip.position.set(x, A.hipJoint, 0);
      const thigh = new THREE.Mesh(thighGeo, clothMat);
      thigh.position.y = -B.thighLen/2; thigh.castShadow = true;
      hip.add(thigh);
      markBodyCore(thigh);

      knee.position.y = -B.thighLen;
      const shin = new THREE.Mesh(shinGeo, clothMat);
      shin.position.y = -B.calfLen/2; shin.castShadow = true;
      knee.add(shin);
      markBodyCore(shin);
      // T-3: 太腿の下端(knee)とふくらはぎの上端(upperCalf)に揃える
      const kneeCapR = jointCapRadius(B.thigh*THIGH_SECTION_RATIOS.knee.widthMul,
                                      B.calf*CALF_SECTION_RATIOS.upperCalf.widthMul);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(kneeCapR,8,6), trimMat);
      cap.scale.set(1,0.72,0.92);
      knee.add(cap);
      markBodyCore(cap);

      // greave: a metal cuff on the shin, midway between the kneecap and
      // the boot - the calf alone read as a bare cloth leg with only the
      // kneepad marking it as armoured。盗賊は軽装のため省く
      if(!lightArmor){
        const greave = new THREE.Mesh(limbGeo(CUFF_PROFILE, B.calf*1.25, 0.13, 8), trimMatFlat);
        greave.position.y = -B.calfLen*0.62; greave.castShadow = true;
        knee.add(greave);
      }

      const bw = B.calf*1.62;
      /* Put the sole on the floor. The knee group sits at world
         hipJointY(B) - thighLen, so anything at world height h belongs at
         h - that, in knee-local terms. A 0.15-high boot has its centre at
         0.075 when its sole is on y = 0. */
      const kneeWorldY = A.knee;
      const bootY = 0.075 - kneeWorldY;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(bw,0.15,0.26), bootMat);
      boot.position.set(0, bootY, 0.03); boot.castShadow = true;
      knee.add(boot);
      const toe = new THREE.Mesh(new THREE.BoxGeometry(bw*0.88,0.09,0.10), bootMat);
      toe.position.set(0, 0.045 - kneeWorldY, 0.18); toe.castShadow = true;
      knee.add(toe);
      markBodyCore(boot, toe);
      // ankle strap: a thin metal band across the boot, echoing the greave
      // above it - without it the boot was one flat-coloured box with no
      // relation to the armour on the rest of the leg
      const strap = new THREE.Mesh(new THREE.BoxGeometry(bw*1.04,0.05,0.28), trimMatFlat);
      strap.position.set(0, bootY+0.02, 0.04); strap.castShadow = true;
      knee.add(strap);
      if(useAnkle){
        // 足首のピボット(膝ローカル)へ、ブーツ・つま先・帯を位置を保ったまま付け替える(world の位置は同じ)
        const ankle = new THREE.Group();
        ankle.position.y = ANKLE_PIVOT_Y - kneeWorldY;
        [boot, toe, strap].forEach(m=>{ knee.remove(m); m.position.y -= ankle.position.y; ankle.add(m); });
        knee.add(ankle);
        ankles.push(ankle);
      }

      hip.add(knee);
    });
    group.add(legL, legR);
    playerMixerParts.legL = legL;
    playerMixerParts.legR = legR;
    playerMixerParts.kneeL = kneeL;
    playerMixerParts.kneeR = kneeR;
    playerMixerParts.ankleL = useAnkle ? ankles[0] : null;
    playerMixerParts.ankleR = useAnkle ? ankles[1] : null;
    /* かかと〜つま先の先端の長さ(足の裏の長さ)。ブーツ(奥行き 0.26、中心 z 0.03)とつま先(奥行き 0.10、中心 z 0.18)から。
       足は 1 枚の板(つま先の関節は無い)なので、かかとを上げるとつま先の先端が支点になる。
       かかとの上がり(つま先の先端 = 床に着く点からの高さ)の上限 10cm を角度に直すのに使う(core/foot-pose.js) */
    playerMixerParts.footHeelToToe = (0.18 + 0.10/2) - (0.03 - 0.26/2);
    /* 接地の補正(B、core/leg-ik.js)の脚の寸法(root ローカル、m)。股のピボットの高さ・太腿・膝〜足首のピボット・
       足首のピボットから足の裏まで・かかと / つま先の先端の前後の位置(足首のピボットから)。足首を持つ 4 職だけ */
    /* VR-2m1(DEC-049 H-5 = A): 8 職(影の旅人以外、足首を持つ職)は歩行・走行の接地の層(13-update-loop.js applyVr2GaitLayer)を使う */
    playerMixerParts.vr2Gait = vr2Body && useAnkle;
    playerMixerParts.legDims = useAnkle ? {
      hipY: A.hipJoint, thigh: B.thighLen, shin: A.knee - ANKLE_PIVOT_Y, soleBelow: ANKLE_PIVOT_Y,
      heelZ: 0.03 - 0.26/2, toeZ: 0.18 + 0.10/2, heelToToe: playerMixerParts.footHeelToToe,
    } : null;

    // hips, so the thighs meet something instead of hanging off the tunic.
    // グラフィック刷新: LatheGeometry(limbGeo/PELVIS_PROFILE)から
    // makeCharacterPelvis()(Loft、05-rendering-rig.js)へ置き換え。Torsoの
    // 細いWaistから、左右に張り出すHipを経て、脚の付け根で再び絞る
    // ―― 旋盤の「あらゆる高さで断面が円」という制約では出せない、
    // 人体らしいくびれをつけている(詳細はmakeCharacterPelvis()側の
    // コメント参照)。PELVIS_PROFILE/limbGeo自体は削除していない。
    // 旧コードのpelvis.scale.z=0.94(円形断面を無理やり前後に潰す
    // ハック)は、新しいジオメトリ自体が幅≠厚みを持つため不要になった
    const pelvisH = B.pelvisH;   // T-2: 旧 性別の直値 0.30 / 0.34
    /* VR-2a: 骨盤の上端を胴の下端(TORSO の腰の段)と同じ形・わずかに内側にして、腰から骨盤への板の縁の段差を無くす */
    const pelvis = new THREE.Mesh(vr2Body
      ? makeVr2BodyLoft('pelvis', {width:B.hipR, depth:B.hipR, height:pelvisH,
          topW: bodyR*0.62*0.97, topD: bodyR*(B.torsoDepthMul || 1)*0.55*0.97})
      : makeCharacterPelvis({width:B.hipR, depth:B.hipR, height:pelvisH}), vr2Body ? clothMat : clothMatFlat);
    pelvis.position.y = HIP_Y - B.pelvisDrop;   // T-2: 旧直値 0.80(D-6: 親は root のまま)
    pelvis.castShadow = true;
    group.add(pelvis);
    markBodyCore(pelvis);

    // torso - グラフィック刷新: LatheGeometry(limbGeo/TORSO_PROFILE)から
    // makeCharacterTorso()(Loft、05-rendering-rig.js)へ置き換え。「あらゆる
    // 高さで断面が円」という旋盤の制約を外し、肩>胸>腰の非回転対称な
    // シルエットにした(詳細はmakeCharacterTorso()側のコメント参照)。
    // TORSO_PROFILE/limbGeo自体は削除していない ―― ボス(templeGuardian等)
    // が今も直接使っているため
    const torso = new THREE.Mesh(vr2Body
      ? makeVr2BodyLoft('torso', {width:bodyR, depth:bodyR * (B.torsoDepthMul || 1), height:bodyH})
      : makeCharacterTorso({width:bodyR, depth:bodyR * (B.torsoDepthMul || 1), height:bodyH}),
      vr2Body ? clothMat : clothMatFlat);   // VR-2a: 丸い断面は滑らかな陰影で(面の角を見せない)
    torso.position.y = HIP_Y + bodyH/2;
    torso.castShadow = true;
    group.add(torso);
    markBodyCore(torso);
    playerMixerParts.torso = torso;
    playerMixerParts.torsoBaseScale = torso.scale.clone();

    // chest plate accent
    const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(bodyR*0.82,bodyR*0.88,bodyH*0.42,10,1,false,-0.9,1.8), trimMat);
    chestPlate.position.y = HIP_Y + bodyH*0.66;
    chestPlate.scale.set(1.02,1,1.02);
    group.add(chestPlate);

    // a neck, so the head is joined to the body instead of hovering over it
    /* 4職(CHARACTER-VIS-002 T-1): 首の上端を顎の下面より NECK_INTO_HEAD だけ頭の中へ
       伸ばし、頭と首の境目に隙間・段差が見えないようにする(下端は既定と同じ襟の中)。
       頭は HEAD_BACK_Z だけ後ろにあるので、首の中心も半分だけ後ろへ寄せて、顎の下から
       首の前面が出ないようにする。断面の点の数は既定と同じ 8。影の旅人は既定のまま */
    const NECK_INTO_HEAD = 0.05;
    let neck;
    if(softHead){
      const neckBottom = HIP_Y + bodyH*0.925;
      const neckTop = HIP_Y + bodyH + B.headGap - B.headR + NECK_INTO_HEAD;
      /* VR-2a: 剣士の系列は、首の付け根を太くして肩(僧帽筋)へ流す(円柱を胴の上面に刺さない)。上端は今と同じ太さ */
      const neckLen = neckTop - neckBottom;
      neck = new THREE.Mesh(vr2Body
        ? makeLoft({ closedTop:true, closedBottom:true, sections:[
            { y:-neckLen/2,       points: roundSection(B.neck*1.70, B.neck*1.25, {n:10}) },
            { y:-neckLen/2 + neckLen*0.22, points: roundSection(B.neck*1.22, B.neck*1.10, {n:10}) },
            { y: neckLen*0.10,    points: roundSection(B.neck*1.02, B.neck*1.0, {n:10}) },
            { y: neckLen/2,       points: roundSection(B.neck, B.neck, {n:10}) },
          ]})
        : new THREE.CylinderGeometry(B.neck, B.neck*1.15, neckLen, 8), skinMat);
      neck.position.set(0, (neckTop + neckBottom)/2, HEAD_BACK_Z*0.5);
    } else {
      neck = new THREE.Mesh(
        new THREE.CylinderGeometry(B.neck*0.92, B.neck*1.15, bodyH*0.13, 8), skinMat);
      neck.position.y = HIP_Y + bodyH*0.99;
    }
    neck.castShadow = true;
    group.add(neck);
    markBodyCore(neck);

    // belt / trim - 新しい胴体(makeCharacterTorso)の腰は、旧Lathe胴体
    // (u=0で半径0.96bodyR、ほぼ胸と同じ太さ=樽の原因そのもの)よりも
    // 意図的にずっと細くなった。ベルトの半径を旧来のbodyR*0.97のままに
    // すると腰から大きく浮いてしまうため、TORSO_SECTION_RATIOS.waist
    // (胴体側と同じ比率定数)を基準に、幅・厚みの平均へ合わせ直した
    const waistR = TORSO_SECTION_RATIOS.waist;
    // Archmage昇格時、ベルト(丸い輪っかパーツ)だけ胸当て/肩当てとは別の
    // 色(白紫系)へ差し替えられるよう、trimMatをそのまま使わず.clone()した
    // 専用Materialを与えておく(色は複製時点でtrimMatと同じなので、
    // 他クラス・Mage本体の見た目は一切変わらない ―― clothMatFlat/
    // trimMatFlatと同じ「差分方式」)
    const beltMat = trimMat.clone();
    playerMixerParts.beltMat = beltMat;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(bodyR*(waistR.widthMul+waistR.depthMul)/2, 0.05, 6, 16), beltMat);
    belt.rotation.x = Math.PI/2;
    belt.position.y = HIP_Y;
    group.add(belt);

    // head - グラフィック刷新: LatheGeometry(limbGeo/HEAD_PROFILE)から
    // makeCharacterHead()(Loft、05-rendering-rig.js)へ置き換え。「頭が
    // 球に見える」原因はHead本体とHair(SphereGeometry)の両方にあるが、
    // 今回はHead本体だけを切り分けて置き換える(Hairは今回変更しない、
    // 別フェーズで検討)。Chin→Jaw→Cheek(最大幅)→UpperHead→Crownの
    // 5段・6点断面で、顔側(+Z)は平ら、後頭部側(-Z)は絞った非対称な
    // シルエットにしている(詳細はmakeCharacterHead()側のコメント参照)。
    // HEAD_PROFILE/limbGeo自体は削除していない ―― buildBoss()が今も
    // 直接使っているため。B.headRをそのままWidth/Depthの基準に渡している
    // ため、Eye/Neck/Helmet/Hat/Hood等、既存装備・パーツの位置計算
    // (いずれもheadRベース)には触れていない
    //
    // 顔をCanvasへ描いた絵としてUVマッピングする案(2026-08-31、「参考画像の
    // ようなキャラデザを今の方式で再現できるのか」への検証)も魔法使いで
    // 試作したが不採用: この見下ろしカメラでは頭の正面(u=0.5相当の高さ)が
    // ほぼ真横から見るグレージング角になり、球のような外向きに突き出た
    // ジオメトリでない限り、面上に描いた絵は極端に圧縮されて視認できない
    // ―― 縞模様のテクスチャで検証済み。既存の球3層アイが機能しているのは
    // 頭の表面そのものではなく、そこから外側へ張り出した独立した球だから
    // (かつMeshBasicMaterialで陰影の影響も受けない)。よって顔は今まで
    // 通り球の組み合わせのままとした
    // Head Silhouette Global Redesign Phase: 奥行き(depth)だけHEAD_DEPTH_MUL
    // (05-rendering-rig.js参照)で追加圧縮。width/heightは(Uniform成分の
    // 95%はBUILD.headR自体に反映済みなので)ここでは変更しない ――
    // 「前後にだけ長い」という指摘に対応するため、前後方向だけを狙って
    // 縮める
    const head = new THREE.Mesh(
      makeCharacterHead({width:B.headR, depth:B.headR*HEAD_DEPTH_MUL, height:B.headR*2, sections:headSections}), skinMat);
    /* DEC-039 の頭: 壁越しの影(addXrayShell)は細かい顔の形が要らないので、T-2R-3 の前の版(20 点 × 12 段)の形で描く
       (三角形を減らす。影の輪郭は頭とほぼ同じ) */
    if(softHead) head.userData.xrayGeometry = makeCharacterHead({width:B.headR, depth:B.headR*HEAD_DEPTH_MUL, height:B.headR*2, sections:HEAD_SECTIONS_V2});
    head.position.y = HIP_Y + bodyH + B.headGap;
    // Head/Posture Alignment再設計フェーズ: HEAD_BACK_Z(05-rendering-rig.js
    // 参照)ぶんだけHeadを後方(-Z)へ。Torso胸部の前面ZよりHead自身の前面Z
    // (nosePush込み)が明確に深く、「猫背/顔だけ前に突き出て見える」印象の
    // 原因になっていた。Head Geometry自体は変更せず、Position(Z)だけの
    // 調整。Eye/Hair/各クラスHeadwearにも同じHEAD_BACK_Zを適用し、
    // Headだけが後退してHair/Headwearが元の位置に取り残される事故を防ぐ
    head.position.z = HEAD_BACK_Z;
    head.castShadow = true;
    group.add(head);
    playerMixerParts.head = head;

    // 目(ユーザー指摘: 参考画像のような大きな瞳に)。以前は黒い点球
    // 1つだけだったのを、白目(強膜)+黒目(瞳)+ハイライトの3層に
    // 分けて、アニメ的な大きく丸い目にした。位置・向きを決める役割
    // (顔の正面を示す)は変えていない
    // グラフィック刷新(Face再設計フェーズ Phase B): 3層とも
    // THREE.SphereGeometryだったものを、makeEyeSclera()/makeEyePupil()/
    // makeEyeHighlight()(既存makePlate()を使った低ポリ多角形の薄板、
    // 05-rendering-rig.js)へ置き換え。Position/eyeScale/poke量の計算
    // 方針は維持し、Geometryの形状だけをSphereから多角形に差し替えた
    // (詳細は各ヘルパー側のコメント参照)。classDef.eyeColorによる瞳色・
    // MeshBasicMaterialの仕組みは変更していない
    const headR = B.headR;
    const eyeScale = headR/0.26;
    const scleraMat = new THREE.MeshBasicMaterial({color:0xfaf6ee});
    // 瞳の色: 既定は焦げ茶(0x241a14)だが、classDef.eyeColorが指定されて
    // いればそちらを使う(現状は参考画像に合わせた魔法使いの緑目のみ)
    const pupilMat = new THREE.MeshBasicMaterial({color: classDef.eyeColor!=null ? classDef.eyeColor : 0x241a14});
    const highlightMat = new THREE.MeshBasicMaterial({color:0xffffff});
    if(softHead){
      /* CHARACTER-REBUILD-001 W4(VISUAL-DIRECTION-002 §3-2): 目の形・大きさ・間隔・点数は T-1 の確定値のまま、
         瞳と白目に階調の絵を貼る(メッシュは増やさない)。瞳: 中心の暗い瞳孔・下ほど明るい虹彩・縁の暗い輪・
         右下の小さな光の点。白目: 上のまぶたの影(上ほど灰色)。板の前の面の UV は形の x, y(makePlate =
         ExtrudeGeometry)なので、半径で 0〜1 へ合わせる(下の eyeTexFit) */
      pupilMat.map = makeIrisTexture(pupilMat.color.getHex());
      pupilMat.color.setHex(0xffffff);
      scleraMat.map = makeScleraTexture(scleraMat.color.getHex());
      scleraMat.color.setHex(0xffffff);
    }
    // 見下ろし視点のカメラ(かなり上から見下ろす角度)で検証した結果、
    // 2つの落とし穴があった: (1) 瞳(pupil)を白目の中心と同じ奥行きに
    // 置くと、白目自体の膨らみの内側に収まってしまい隠れて見えなく
    // なる ―― 白目の前面(中心z + 半径*Z方向スケール)より手前(+Z)に
    // 出す必要がある。(2) 瞳をZ方向に強く潰す(scale.z<0.5)と、この
    // カメラ角度ではほぼ真横から見ることになり、潰した向きがカメラ
    // 視線とほぼ平行になって「消えて見える」。旧実装(球のまま)では
    // 潰さないことで解決していたが、今回Pupil/Highlightも低ポリ薄板に
    // する必要があるため、この閾値(0.5)より安全な0.6倍(Scleraと同じ
    // 比率)の厚みにして、消える問題を再発させないようにしてある。
    // ただしその時点では「白目の前面よりさらに手前」に球の中心その
    // ものを置いていたため、瞳が白目の表面から大きく浮き上がって
    // 見えてしまっていた(ユーザー指摘: 「目が飛び出てる」)。正しくは
    // 球の【表面】が白目の表面よりわずかに前へ出ればよいだけで、
    // 球の【中心】まで前に出す必要は無い ―― 中心は白目の表面より
    // 半径ぶん奥に置き、そこにpoke(ごくわずかな飛び出し量)だけ
    // 上乗せする形に直した(薄板化後もこの考え方は維持、「半径」を
    // 「Z方向の半厚み」に読み替えただけ)
    // Mage Hat再設計フェーズ(ユーザー指摘: 「目が出っ張って見える」):
    // Eye多角形化(Phase B)で白目が平らな板になったことで、球のときより
    // 前方への突出が硬い印象になっていた。Sclera/Pupil/Highlightの形状
    // (点数・輪郭)自体はPhase Bのまま一切変更せず、3層まとめての基準
    // Z位置(旧headR*0.90)だけをheadR*0.82へわずかに引き下げ、頬面
    // (headR*0.86付近、Face再設計Phase A参照)に対して目がわずかに
    // 沈み込む「眼窩に収まった」見た目にした。Pupil/HighlightがSclera
    // 前面よりpoke量だけ前へ出るという相対関係(下のscleraFrontZ経由の
    // 計算)は変えていないため、3層の前後関係・埋没しない設計はそのまま
    // Head/Posture Alignment再設計フェーズ: HEAD_BACK_Zを加算し、Headと
    // 同じ量だけEye全体(Sclera/Pupil/Highlightいずれも)を後方へ。Eye自身の
    // 前後関係(scleraFrontZ経由のpoke計算)・Z Position自体の設計方針
    // (headR*0.82系統)は変更しない
    // Head Silhouette Global Redesign Phase: Headの奥行きをHEAD_DEPTH_MULで
    // 圧縮したため、Eyeの前後基準もHead前面の新しい位置に合わせて同じ比率で
    // 引き寄せる(そうしないとEyeだけ古い深さのまま浮いてしまう)
    const eyeFrontZ = headR*0.82*HEAD_DEPTH_MUL + HEAD_BACK_Z;
    // Headwear Audit + Eye Size調整フェーズ(ユーザー指摘: 「目が大きすぎる」):
    // Low Poly化(Phase B)で輪郭がくっきりしたぶん、球のときより大きく
    // 目立って見えるようになっていた。Sclera/Pupil/Highlightの点数・輪郭
    // (Geometry Structure)は一切変更せず、3層すべての半径にこの一つの
    // 倍率(eyeSizeMul)を掛けるだけでUniform Scalingする ―― Scleraだけ
    // 縮小するとPupilが相対的に大きくなりすぎ、Pupilだけ縮小すると白目が
    // 強くなるため、必ず3層まとめて同じ比率で縮小する。eyeScale
    // (headR比例のスケール機構)自体は変更しないため、headRが変わっても
    // 引き続き比例してスケールする(固定サイズ化はしていない)。Visual
    // Checkで90%→85%の順に試し、85%で「目は見えるが顔の一部として自然」
    // な釣り合いになったためこの値にした
    /* CHARACTER-VIS-001 T-4(Human: 「頭身に対して全キャラ顔の見た目がおかしい。目が
       大きすぎるし離れすぎてる。もっと普通に」): 0.85 → 0.72(候補値、V-1 で調整)。
       左右の間隔は下の EYE_SPACING(旧 0.115)。目の点数・輪郭・3層構造は不変 */
    const eyeSizeMul = 0.72;
    const scleraR = 0.062*eyeSizeMul;
    const scleraZScale = 0.6;
    const scleraHalfDepth = scleraR*scleraZScale;
    /* 4職(T-2R-3): 顔の前面が平らな 1 枚ではなく曲面になったので、目の奥行きはその目の横位置の顔の面
       (headOutlineAt().frontZAt)から決める。目の中心(白目の板の中心)を、その位置の顔の面から headR × 0.018 奥に置く
       (旧来の平らな顔の面 0.715 と目の基準 0.697 の差と同じ量)。ただし顔が曲面になり目を外へ 0.28 rad 回すため、
       白目の前面は顔の面より 0.024〜0.033 headR 手前に出る(T-1 はほぼ面と同じ。沈み込まず浮きすぎない範囲、
       T-2R-3 Review N-1)。目の大きさ・間隔・高さ・点数・傾きは T-1 の確定値のまま */
    const EYE_RECESS_V3 = 0.043;   // DEC-039 の頭(4職)。T-2R-3 の前の版の 0.018 は使わない
    const eyeHeadDims = { width:headR, depth:headR*HEAD_DEPTH_MUL, height:headR*2, sections:headSections };
    const eyeFrontZAt = (x)=>{
      if(!softHead) return eyeFrontZ;
      const out = headOutlineAt(eyeHeadDims, 0.5 + 0.02/(headR*2));
      // DEC-039(Review M-1): 眼窩の中に目を収める。面からの沈み込みを 0.018 → 0.043(白目の縁が面から浮かない。案 A で眉骨と目の前面はほぼ同じ高さ。
      // 白目の内側下の縁は面に少し隠れる: 案 A 約 9%)
      return out.frontZAt ? out.frontZAt(x) - headR*EYE_RECESS_V3 + HEAD_BACK_Z : eyeFrontZ;
    };
    const scleraFrontZ0 = eyeFrontZ + scleraHalfDepth*eyeScale;
    /* T-4(Human: 「もう少し可愛く。黒目を大きくするか目を縦長に」): 目全体の大きさ・
       間隔(上の eyeSizeMul / 下の EYE_SPACING)は Human が OK とした値のまま、
       黒目の基準半径を 0.038 → 0.046、白目の縦横比を 1.15 → 1.28 にする(候補値) */
    const EYE_SCLERA_ASPECT = 1.28;
    const pupilR = 0.046*eyeSizeMul, pupilPoke = 0.008, pupilZScale = 0.6;
    const pupilHalfDepth = pupilR*pupilZScale;
    const highlightR = 0.013*eyeSizeMul, highlightPoke = 0.014, highlightZScale = 0.6;
    const highlightHalfDepth = highlightR*highlightZScale;
    // グラフィック刷新(戦騎士#低頭身化): 頭部一式(頭+髪+目)をまとめて
    // 縮小できるよう、目のメッシュをここで配列に集めておく。既存の
    // 「白目/瞳/ハイライトの3層」自体には一切手を加えていない
    const faceMeshes = [];
    // eyeSpacingMul: classDef.hairColor等と同じ「見た目専用の追加
    // フィールド」(Phase 7、詳細は01-character-creation.jsのmage側
    // コメント参照)。未指定クラスは1.0で従来通り無変化
    const eyeSpacingMul = classDef.eyeSpacingMul!=null ? classDef.eyeSpacingMul : 1.0;
    /* 目の外周の点の数(CHARACTER-VIS-002 T-1、AD-10)。4職は白目 14・瞳 12・ハイライト 8 で
       角を目立たなくする(既定は 8 / 6 / 4)。白目は 16(4 の倍数)で真上・真下と真横に頂点が来るので、
       描画上の縦横比も確定値 1.28 のまま。大きさ・間隔・瞳の色は上の確定値のまま。
       影の旅人は既定の点数 */
    const eyePts = softHead ? {sclera:16, pupil:12, highlight:8} : {};
    const EYE_SPACING = 0.095;   // T-4: 旧 0.115(目の中心の左右位置、eyeScale 倍)
    [-EYE_SPACING*eyeScale*eyeSpacingMul, EYE_SPACING*eyeScale*eyeSpacingMul].forEach(x=>{
      const sclera = new THREE.Mesh(
        makeEyeSclera(scleraR*eyeScale, scleraR*eyeScale*EYE_SCLERA_ASPECT, scleraHalfDepth*eyeScale, eyePts.sclera), scleraMat);
      const eyeZ = eyeFrontZAt(x), scleraFrontZ = softHead ? eyeZ + scleraHalfDepth*eyeScale : scleraFrontZ0;
      sclera.position.set(x, head.position.y+0.02, eyeZ);
      group.add(sclera);
      faceMeshes.push(sclera);
      const pupil = new THREE.Mesh(makeEyePupil(pupilR*eyeScale, pupilHalfDepth*eyeScale, eyePts.pupil), pupilMat);
      if(softHead){
        eyeTexFit(sclera.geometry, scleraR*eyeScale, scleraR*eyeScale*EYE_SCLERA_ASPECT);
        eyeTexFit(pupil.geometry, pupilR*eyeScale, pupilR*eyeScale);
      }
      pupil.position.set(x, head.position.y+0.02, scleraFrontZ - pupilHalfDepth*eyeScale + pupilPoke*eyeScale);
      group.add(pupil);
      faceMeshes.push(pupil);
      const highlight = new THREE.Mesh(makeEyeHighlight(highlightR*eyeScale, highlightHalfDepth*eyeScale, eyePts.highlight), highlightMat);
      highlight.position.set(x-0.016*eyeScale, head.position.y+0.035, scleraFrontZ - highlightHalfDepth*eyeScale + highlightPoke*eyeScale);
      group.add(highlight);
      faceMeshes.push(highlight);
      /* 4職(CHARACTER-VIS-002 T-1): 目の3枚は輪郭線・X 線シェルを付けない(薄い板の輪郭線が
         目のまわりに黒い点線の輪になり、板を貼った見た目の主因だった)。左右の目を白目の中心を
         軸に外へ EYE_TILT だけ回し、顔の曲面に沿わせる(位置・大きさ・間隔・瞳は同じ) */
      if(softHead){
        const EYE_TILT = 0.28;
        const th = Math.sign(x)*EYE_TILT, c = Math.cos(th), sn = Math.sin(th);
        const cx = sclera.position.x, cz = sclera.position.z;
        const pupilX0 = pupil.position.x;
        [sclera, pupil, highlight].forEach(m=>{
          m.userData.noOutline = true;
          const dx = m.position.x - cx, dz = m.position.z - cz;
          m.position.x = cx + dx*c + dz*sn;
          m.position.z = cz - dx*sn + dz*c;
          m.rotation.y = th;
        });
        // 回すと白目より手前の瞳が外へずれ、左右の瞳の間隔が開く(T-4 で「離れすぎ」と指摘された方向)。
        // 3枚をまとめて横へ戻し、瞳の左右の位置を回す前と同じにする
        const back = pupil.position.x - pupilX0;
        [sclera, pupil, highlight].forEach(m=>{ m.position.x -= back; });
      }
    });

    // hair - グラフィック刷新(Hair再設計 Phase 1): SphereGeometry(滑らかな
    // 部分球)から、Hair Shell(makeCharacterHairShell()、閉じたLoft。
    // 後頭部を覆い、生え際付近で止まる非対称な断面)+ Bangs(前髪束、
    // makeHairBang()、Center/Left/Rightの3束)へ置き換え。設定画のように
    // 頭部シルエットを複数の髪の塊で作る狙い(詳細はmakeCharacterHairShell()/
    // makeHairBang()側のコメント参照)。Head/Eye Geometry、髪色
    // (hairColor)自体は変更していない。
    // 髪色: 既定は性別ごとの黒〜焦げ茶だが、classDef.hairColorが指定されて
    // いればそちらを使う(現状は参考画像に合わせた魔法使いの紫髪のみ)
    const hairColor = classDef.hairColor!=null ? classDef.hairColor : (isFemale?0x2c1e14:0x1b140f);
    const hairMat = new THREE.MeshStandardMaterial({color:hairColor, roughness:0.7});
    // Archmage昇格時、Hatの下から覗く地毛(hairline付近)も銀髪へ差し替え
    // られるよう、他のPromotion専用Material(clothMat等)と同じ「差分方式」
    // でMaterial Objectを公開しておく(06-player-enemy.jsのarchmageブロック参照)
    playerMixerParts.hairMat = hairMat;

    /* Head Assembly構造修正フェーズ: Hair一式をHeadプロファイル由来にする

       Mesh識別Debug(全8クラス)で、額・側頭部・頬・後頭部下側の外側
       シルエットをSkin Head本体が形成し、Hair Capは頭頂の帯だけ、Side
       Hairはほぼ埋没、Back Hairは完全埋没していることを確認した。原因は
       Hairの各パーツがheadRに独自係数を掛けた手打ち座標で置かれており、
       Headの実際の輪郭と一致する保証が無かったこと。

       ここから下のHairはすべて headOutlineAt()(05-rendering-rig.js、
       Headの断面から実寸を返す共通API)を経由して配置する。HEAD_DIMSは
       Head本体の生成に渡したものと同一 ―― Head/Hairが同じ原点・同じ
       基準値・同じ断面プロファイルを共有する。 */
    const HEAD_DIMS = { width:B.headR, depth:B.headR*HEAD_DEPTH_MUL, height:B.headR*2, sections:headSections };
    const headOut = (yFrac) => headOutlineAt(HEAD_DIMS, yFrac);

    /* 顔のパーツ(CHARACTER-VIS-002 T-1、Human Decision E-3 = B / DEC-037): 4職だけに控えめな口と小さな鼻。
       眉は足さない。目はそのまま(瞳孔・上まぶたは足さない)。どちらも頭のメッシュの子にして頭と一緒に
       動かし、輪郭線・X 線シェルは付けない(小さな部品の輪郭線は黒い点の塊になるため)。位置と大きさは
       頭の断面(headOutlineAt = HEAD_SECTIONS_V3、DEC-039)と headR から導く(職ごとの頭の大きさに追従) */
    if(softHead){
      const yAt = yf => -headR + 2*headR*yf;
      /* 鼻: DEC-039(T-2R-3 顔造形方針の再定義)で、鼻筋・鼻先・鼻翼は頭のメッシュの形(headV3FaceField)で作る。
         以前の別部品の四角錐(E-3 = B の小さな鼻)は作らない */
      // 口: 小さな微笑みの弧(幅 headR × 0.26、濃い赤茶、陰影を受けない)。上唇と下唇の間(yFrac 0.285)の前面に沿わせる
      const MOUTH_W = headR*0.13, mouthPts = [];
      for(let i=0;i<=8;i++){ const t = -1 + 2*i/8; mouthPts.push({x:t*MOUTH_W, y:-(1 - t*t)*MOUTH_W*0.35}); }
      for(let i=8;i>=0;i--){ const t = -1 + 2*i/8; mouthPts.push({x:t*MOUTH_W*0.9, y:-(1 - t*t)*MOUTH_W*0.35 + MOUTH_W*0.16}); }
      const mouthGeo = makePlate(mouthPts, {thickness:0.004});
      /* 4職(T-2R-3 再修正、Review S-2): 顔の面は中心線から左右へ奥へ回るので、平らな板のままでは両端が面から浮く。
         板の頂点を、その横位置の顔の面の深さ(frontZAt)に合わせて奥へ曲げる */
      const MOUTH_YFRAC = 0.285;
      const mouthOut = headOut(MOUTH_YFRAC);
      if(mouthOut.frontZAt){
        const pa = mouthGeo.attributes.position;
        // 横だけでなく縦にも: 頂点の高さの顔の面に合わせる(唇の上下で面の深さが変わる。Review S-3)
        for(let i=0;i<pa.count;i++){
          const o2 = headOut(MOUTH_YFRAC + pa.getY(i)/(headR*2));
          pa.setZ(i, pa.getZ(i) + (o2.frontZAt ? o2.frontZAt(pa.getX(i)) : o2.frontZ) - mouthOut.frontZ);
        }
        pa.needsUpdate = true;
        mouthGeo.computeVertexNormals();
      }
      const mouth = new THREE.Mesh(mouthGeo, new THREE.MeshBasicMaterial({color:0x6a2e2a}));
      mouth.position.set(0, yAt(MOUTH_YFRAC), mouthOut.frontZ + 0.002);
      mouth.userData.noOutline = true;
      head.add(mouth);
      playerMixerParts.faceParts = [mouth];
    }

    // ---- Hair Shell(旧Hair Cap): Headの外殻。原点・引数はHead本体と同一 ----
    // classKeyを渡すことで、makeCharacterHairShell()内部でHeadwear
    // Coverageを参照し、Headwearが存在する(Y,angle)ではHairの生成半径
    // 自体をHeadwear Surfaceの内側に収める(Geometry生成後の頂点クランプ
    // ではない ―― 詳細はhairShellPointAt()のコメント参照)
    /* CHARACTER-VIS-001 T-4 Step 6: 髪の隠れ判定(Coverage)のキー。影の旅人は
       classDef.key が剣士(kit)のまま charKey で区別される(recomputeStats)。
       影の旅人は帽子を被らない(Human: 操作時デザイン案)ので、剣士のキャップの
       判定を使わず、表に無いキー(= 被り物なし)で髪を作る */
    const hairCoverageKey = classDef.charKey === 'wanderer' ? 'wanderer' : classDef.key;
    const hair = new THREE.Mesh(makeCharacterHairShell({...HEAD_DIMS, classKey: hairCoverageKey, napeSideIn: softHead}), hairMat);
    hair.position.set(0, head.position.y, HEAD_BACK_Z);
    hair.castShadow = true;
    group.add(hair);

    const hairlineOut = headOut(HAIR_HAIRLINE_YFRAC);   // 生え際リムの実寸

    /* ---- Bangs(前髪束): Hair Shellの生え際リムから額へ垂れる装飾 ----
       Hair ShellがHeadの外殻として額の外側シルエットを担当するように
       なったため、Bangsは「Headを隠すための応急処置」ではなく、生え際の
       輪郭に凹凸を与える装飾に戻した。Zは頭の実際の前面(frontZ)から
       導出し、独自係数(旧 headR*1.20)は廃止。毛先はEye中心
       (yFrac約0.53)より上で止める。 */
    // BANG_FRONT_MUL: Headの実際の前面(frontZ)からどれだけ前へ出すか。
    // Hair Shell自体の前面はfrontZ*HAIR_SHELL_MUL(1.09)なので、それより
    // さらに前に出さないと房として視認できない(1.06ではMesh識別Debugで
    // 細い線にしかならず、装飾として機能していなかった)。
    const BANG_FRONT_MUL = 1.18;
    // Phase 12-B Priority 4ではWarrior専用にBangs Rootをclampして対応した
    // (生え際からの落差を制限)が、Phase 13-B接写調査で「Rootの高さを
    // 制限してもBang自体は兜前面のFace Opening内に残り、中央〜左右の
    // 3本がツノ状の突起として見え続ける」ことが判明した。Warrior Helmの
    // 開口(耳〜頭頂まで縦に大きい馬蹄形)は3本のBang角度(中央0°、左右
    // 約45°)すべてを内側に含む実効幅を持つため、Root位置の調整だけでは
    // 「Face Opening内に突起が残らない」という目標を達成できない。
    // Phase 13-C: Warrior/Archer(→Hawk Eyeへ継承)は、Bangsそのものを
    // 生成しない(下記forEach先頭のclassDef.key判定)。Archerは元々Cap
    // 全周に開口が無くBangs自体一度も生成されていなかったが、Phase 12-B
    // Priority2でCapにFace Openingを追加した結果、同じ理由(Capが顔全体
    // 高さを覆う縁なし帽で、3本の角度すべてが開口の実効幅に収まる)で
    // Bangsが新たに露出するようになっていた(Phase 13-B調査で実機確認
    // 済み、特に中央のBangはRoot探索がclamp無しのため生え際まで完全に
    // 露出し最も目立っていた)。Coverage System本体
    // (findCoverageExitAlongStrand/getHeadwearCoverage等)・Warrior Helm/
    // Archer Cap Geometryはどちらも変更せず、Bangs生成ループの入口で
    // Warrior/Archerだけ早期returnする(Mage/Archmage/Rogue/Berserkerの
    // Bangs生成には一切影響しない)。Side Hair/Back Hairは対象外(今回
    // Face Visibility問題として報告されていないため変更しない)
    const bangMeshes = [];
    /* CHARACTER-REBUILD-001 W5(VISUAL-DIRECTION-002 §3-3): 8 職の前髪は、太い 3 本(額の上の黒い台形の塊に見え、
       眉の位置で目を隠していた)から、細い 5 本の束へ。長さを互い違いにし(中央が短い分け目、その隣が長い)、
       毛先は目(高さ 0.53)より上で止める。束は前後に薄くして(scale.z)額に沿わせる。外側ほど外へ流す */
    (softHead ? [
      { x:0,             tipYFrac:0.640, rootR:headR*0.130, tipR:headR*0.035, tiltZ: 0.00 },
      { x:-headR*0.22,   tipYFrac:0.600, rootR:headR*0.140, tipR:headR*0.035, tiltZ:-0.10 },
      { x: headR*0.22,   tipYFrac:0.600, rootR:headR*0.140, tipR:headR*0.035, tiltZ: 0.10 },
      { x:-headR*0.46,   tipYFrac:0.615, rootR:headR*0.130, tipR:headR*0.032, tiltZ:-0.24 },
      { x: headR*0.46,   tipYFrac:0.615, rootR:headR*0.130, tipR:headR*0.032, tiltZ: 0.24 },
    ] : [
      { x:0,             tipYFrac:0.550, rootR:headR*0.20, tipR:headR*0.090, tiltZ: 0.00 },
      { x:-headR*0.42,   tipYFrac:0.585, rootR:headR*0.18, tipR:headR*0.080, tiltZ:-0.18 },
      { x: headR*0.42,   tipYFrac:0.585, rootR:headR*0.18, tipR:headR*0.080, tiltZ: 0.18 },
    ]).forEach(b=>{
      // Warrior/Archer(Hawk Eyeはこの時点でclassDef.key==='archer'固定
      // のためここに含まれる)は、Face Openingの実効角度幅に3本すべてが
      // 収まるため、生成自体を行わない
      if((classDef.key==='warrior' && hairCoverageKey!=='wanderer') || classDef.key==='archer') return;
      const tipOut = headOut(b.tipYFrac);
      const bangZ = tipOut.frontZ*BANG_FRONT_MUL;
      const bangAngle = Math.atan2(b.x, bangZ);
      // Headwear Coverage: rootは本来生え際(hairlineOut.y)だが、将来の
      // Full Face Helm/Mask等でその領域がHEADWEARになった場合に備え、
      // Strandが伸びる方向(root→tip)に沿ってHEADWEARから抜け出す境界を
      // 探索し、そこを実際のrootにする(現状4クラスはFace Openingの
      // ためほぼ無変更のはず ―― Phase 5 QAで確認する)
      const exit = findCoverageExitAlongStrand(hairCoverageKey, HEAD_DIMS, bangAngle, tipOut.y, hairlineOut.y);
      if(exit.covered) return;   // Bangs全体がHeadwearの内側 ―― 生成しない
      const tipY = head.position.y + tipOut.y;
      const rootY = head.position.y + exit.y;
      const bang = new THREE.Mesh(
        makeHairBang({rootR:b.rootR, tipR:b.tipR, length:rootY-tipY}), hairMat);
      bang.position.set(b.x, tipY, bangZ + HEAD_BACK_Z);
      bang.rotation.z = b.tiltZ;
      if(softHead){
        // 額の曲面に沿わせる: 束の位置の顔の面(frontZAt)の少し前。前後に薄く(0.62)
        const fz = tipOut.frontZAt ? tipOut.frontZAt(b.x) : tipOut.frontZ;
        bang.position.z = fz*BANG_FRONT_MUL + HEAD_BACK_Z;
        bang.scale.z = 0.62;
      }
      bang.castShadow = true;
      group.add(bang);
      bangMeshes.push(bang);
    });
    // W5: 8 職の前髪の束は 1 つのメッシュに(描画の数を増やさない)
    if(softHead && bangMeshes.length > 1){
      const merged = mergeMeshGeometries(bangMeshes);
      bangMeshes.forEach(m => { group.remove(m); m.geometry.dispose(); });
      const bm = new THREE.Mesh(merged, hairMat);
      bm.castShadow = true; group.add(bm);
      bangMeshes.length = 0; bangMeshes.push(bm);
    }

    /* ---- Side Hair(左右の髪束): 側頭部〜頬の外側シルエットを担当 ----
       旧実装は X=headR*0.98(頬の実半幅0.393より内側)・Z=headR*0.12
       (頬の前面0.28より遥かに後ろ)でHeadの内部に埋没していた。頭の
       実際の最大幅(halfWidth)とそのZ(sideZ)から位置を導出し、
       SIDE_OUT_MUL 倍だけ外側に置く。頭が上ほど広い(顎→頬)テーパーに
       合わせて、根元が外へ開くよう傾きも実寸から計算する。 */
    const SIDE_ROOT_YFRAC = 0.70, SIDE_TIP_YFRAC = 0.28, SIDE_OUT_MUL = 1.10;
    const sRootOut = headOut(SIDE_ROOT_YFRAC), sTipOut = headOut(SIDE_TIP_YFRAC);
    const sideRootX = sRootOut.halfWidth*SIDE_OUT_MUL, sideTipX = sTipOut.halfWidth*SIDE_OUT_MUL;
    const sideLenFull = sRootOut.y - sTipOut.y;
    const sideTilt = Math.atan2(sideRootX - sideTipX, sideLenFull);   // 上ほど外へ開く角度(anatomical root/tip基準、Coverageで短縮しても向きはこのまま)
    const sideZ = (sRootOut.sideZ + sTipOut.sideZ)/2;
    const sideHairMeshes = [];
    [-1, 1].forEach(s=>{
      const angle = Math.atan2(s*sideTipX, sideZ);
      // root(頬上部)がHeadwear Coverageの内側にある場合、Strandが伸びる
      // 方向(root→tip)に沿ってHEADWEARから抜け出す境界を探し、そこを
      // 実際のrootにする(rootを単純にHeadwear下端まで下げるのではない)
      const exit = findCoverageExitAlongStrand(hairCoverageKey, HEAD_DIMS, angle, sTipOut.y, sRootOut.y);
      if(exit.covered) return;   // Side Hair全体がHeadwearの内側 ―― 生成しない
      const sideLen = exit.y - sTipOut.y;
      const sideHair = new THREE.Mesh(
        makeHairBang({rootR:headR*0.20, tipR:headR*0.105, length:sideLen}), hairMat);
      sideHair.position.set(s*sideTipX, head.position.y + sTipOut.y, sideZ + HEAD_BACK_Z);
      sideHair.rotation.set(0, 0, -s*sideTilt);
      /* 4職(CHARACTER-VIS-002 T-1、joint analysis J-3): 横の髪の房が頬の横で黒い板のように
         見え、横顔の印象を崩していた。房を細く(太さ 0.62 倍)・短く(0.78 倍、毛先側を基準に
         付け根を下げる)し、頬の後ろ(headR × 0.16)・少し上(× 0.10)へ寄せる。形と数は同じ */
      if(softHead){
        sideHair.scale.set(0.62, 0.78, 0.62);
        sideHair.position.z -= headR*0.16;
        sideHair.position.y += headR*0.10;
      }
      sideHair.castShadow = true;
      group.add(sideHair);
      sideHairMeshes.push(sideHair);
    });

    /* ---- Back Hair(後頭部の髪束): 生え際より下(うなじ)の外側を担当 ----
       旧実装は根元が生え際より上にありHair Capの内側へ完全に埋没して
       いた(全8クラスのMesh識別Debugで一度も画面に現れなかった)。
       Hair Shellが覆う範囲より下(生え際〜うなじ)に移し、頭の実際の
       後頭部点(backZ / backHalfWidth)から BACK_OUT_MUL 倍だけ外側に
       置く。後頭部も上ほど深いテーパーに合わせて傾きを実寸から計算。 */
    /* CHARACTER-REBUILD-001 W5(VISUAL-DIRECTION-002 §3-3): 8 職は、うなじの毛先を少し下(0.34 → 0.27)まで伸ばし、
       束を 5 本(中央・左右・その間)の太い束にする。帽子の下から見える後頭部が、1 色の殻の面だけで黒い塊に
       見えていた ―― 束の間の影と毛先のぎざぎざで、髪の流れ(後頭部 → うなじ)が読めるようにする */
    const BACK_ROOT_YFRAC = 0.62, BACK_TIP_YFRAC = softHead ? 0.27 : 0.34, BACK_OUT_MUL = 1.08;
    const bRootOut = headOut(BACK_ROOT_YFRAC), bTipOut = headOut(BACK_TIP_YFRAC);
    const backLenFull = bRootOut.y - bTipOut.y;
    const backRootZ = bRootOut.backZ*BACK_OUT_MUL, backTipZ = bTipOut.backZ*BACK_OUT_MUL;
    const backTilt = Math.atan2(backTipZ - backRootZ, backLenFull);   // 上ほど後方へ(anatomical root/tip基準)
    // Phase 6: Rogue/Berserkerの実機QAで、Back Hair 3本のうち左右2本が
    // Nape Openingの角度(旧±0.22テンプレート単位)よりわずかに外側
    // (実測±14.6°、開口は±12.4°)にあり、findCoverageExitAlongStrand()で
    // ほぼ切り詰められていたことが判明した(ROGUE_HOOD_ARC_TEMPLATE側で
    // 開口を±0.30へ拡張、詳細は同定数のコメント参照)。この拡張により
    // 3本とも露出するようになったため、視認性を上げる目的でrootR/tipRを
    // 太くし、左右2本には軽微な外向きY回転(BACK_HAIR_SPLAY)を追加して
    // 「わずかに外側・後方へ流れる」自然な広がりにした(左右対称、
    // b.xMulの符号をそのまま使うため中央は回転0のまま)。
    const BACK_HAIR_SPLAY = 0.16;   // ラジアン(約9°)、翼のように大きく開かない程度
    const backHairMeshes = [];
    (softHead ? [
      { xMul: 0.00, rootR:headR*0.230, tipR:headR*0.095, tipDrop:0.00 },
      { xMul:-0.50, rootR:headR*0.215, tipR:headR*0.090, tipDrop:0.04 },
      { xMul: 0.50, rootR:headR*0.215, tipR:headR*0.090, tipDrop:0.04 },
      { xMul:-0.95, rootR:headR*0.190, tipR:headR*0.080, tipDrop:0.10 },
      { xMul: 0.95, rootR:headR*0.190, tipR:headR*0.080, tipDrop:0.10 },
    ] : [
      { xMul: 0.00, rootR:headR*0.185, tipR:headR*0.090 },
      { xMul:-1.00, rootR:headR*0.150, tipR:headR*0.072 },
      { xMul: 1.00, rootR:headR*0.150, tipR:headR*0.072 },
    ]).forEach(b=>{
      // W5: 8 職の束は髪の殻の幅(頭の幅 × 0.58)に広げて並べる(旧の backHalfWidth は 4.5 cm で、5 本が中央に重なった)
      const bx = softHead ? b.xMul*headR*0.58 : b.xMul*bTipOut.backHalfWidth;
      const angle = Math.atan2(bx, backTipZ);
      // root(生え際下)がHeadwear Coverageの内側にある場合、Strandが
      // 伸びる方向(root→tip)に沿ってHEADWEARから抜け出す境界を探す
      const exit = findCoverageExitAlongStrand(hairCoverageKey, HEAD_DIMS, angle, bTipOut.y, bRootOut.y);
      if(exit.covered) return;   // Back Hair全体がHeadwearの内側 ―― 生成しない
      const tipY = bTipOut.y + (b.tipDrop || 0)*headR;   // W5: 外側の束ほど毛先が上(うなじの中央が最も長い)
      const backLen = exit.y - tipY;
      if(backLen <= headR*0.04) return;
      let backHair;
      if(softHead){
        /* W5: 束は髪の殻の後ろの面の上に置く(頭の輪郭 × 倍率で置くと、殻(後頭部ほど頭より大きく外へ出る)の内側に
           埋もれ、うなじの下に毛先が数 mm 見えるだけだった)。付け根・毛先の z = その高さの殻の後ろの面から、
           束の太さの 0.45 倍だけ外。毛先は殻の下端より下(うなじ)なので、殻の下端の面を使う */
        // 外側の束は、殻の幅に収まる所まで内へ寄せる(殻の幅の外では面が無い)
        let x = bx, zR0 = null, zT0 = null;
        for(let k = 0; k < 8; k++){
          zR0 = hairShellBackZ(hair.geometry, x, exit.y); zT0 = hairShellBackZ(hair.geometry, x, tipY);
          if(zR0 !== null && zT0 !== null && zR0 < -headR*0.3 && zT0 < -headR*0.3) break;
          x *= 0.85; zR0 = null;
        }
        if(zR0 === null || zT0 === null) return;
        const zR = zR0 - b.rootR*0.45;
        const zT = zT0 - b.tipR*0.45;
        const dy = exit.y - tipY, dz = zR - zT;
        backHair = new THREE.Mesh(makeHairBang({rootR:b.rootR, tipR:b.tipR, length:Math.hypot(dy, dz)}), hairMat);
        backHair.position.set(x, head.position.y + tipY, zT + HEAD_BACK_Z);
        backHair.rotation.set(Math.atan2(dz, dy), b.xMul*BACK_HAIR_SPLAY*0.6, 0);
      } else {
        backHair = new THREE.Mesh(
          makeHairBang({rootR:b.rootR, tipR:b.tipR, length:backLen}), hairMat);
        backHair.position.set(b.xMul*bTipOut.backHalfWidth, head.position.y + tipY,
                              backTipZ + HEAD_BACK_Z);
        backHair.rotation.set(backTilt, b.xMul*BACK_HAIR_SPLAY, 0);
      }
      backHair.userData.backHair = true;
      backHair.castShadow = true;
      group.add(backHair);
      backHairMeshes.push(backHair);
    });
    /* W5: 8 職の後頭部の束(5 本)は 1 つのメッシュにまとめる(描画の数を増やさない: 輪郭線・X 線を含めて 1 本ごとに
       3 つずつ増えていた。まとめると旧の 3 本より少ない) */
    if(softHead && backHairMeshes.length > 1){
      const merged = mergeMeshGeometries(backHairMeshes);
      backHairMeshes.forEach(m => { group.remove(m); m.geometry.dispose(); });
      const bh = new THREE.Mesh(merged, hairMat);
      bh.userData.backHair = true; bh.castShadow = true;
      group.add(bh);
      backHairMeshes.length = 0; backHairMeshes.push(bh);
    }

    // Phase 8設計方針(8職業の独自性強化): Mageは「長髪キャラクターでは
    // ない」―― 髪は帽子の下に収まっている設定に統一し、Phase 7で追加した
    // Mage限定Long Hair Strandはここでは生成しない(Priority 1)。Mageの
    // 髪は上のBangs/Side Hair/Back Hair(全クラス共通の短い房)のみとし、
    // 長髪はArchmage昇格時のみapplyJobPromotionVisual()側で追加する
    // (詳細は同関数のuj.key==='archmage'分岐のコメント参照)。これにより
    // MageとArchmageが「HatとHairの関係性」で明確に差別化される。

    // グラフィック刷新(戦騎士#低頭身化): 頭+髪+Bangs/Side/Back Hair+目を
    // applyJobPromotionVisual側からまとめて縮小できるよう、参照を
    // playerMixerPartsに残しておく(既存クラスの見た目・挙動には一切
    // 影響しない、参照の追加のみ)。髪飾り一式はhairの直後・faceMeshesの
    // 直前に挿入 ―― battleKnight昇格時のheadGroupParts.slice(2)(目を
    // 隠す処理)がこれらも一緒に隠すようになる(完全に頭を覆うbattleKnight
    // 兜の下から髪束だけ突き出て見える事故を防ぐ)。盗賊(faceMeshesを
    // 直接参照)や他クラスの挙動には影響しない
    /* headGroupParts の実体は Look Rig のピボットを組んだ後(waist への
       付け替えの直後)で入れる。目6枚のかわりに eyePivot を1つ入れるので、
       ここではまだ存在しない ―― 下の LOOK RIG ブロックを参照 */

    /* Look Rig(core/look-rig.js)用: 頭と一緒に回るべき被り物だけを集める。
       このすぐ下の headgear ブロックは「頭のもの(兜・フード・帽子・つば)」と
       「首から下のもの(襟・マント・矢筒・ポーチ)」が同じ流れで並んでいるので、
       Y座標などで機械的に振り分けず、頭のものだけを作った場所で明示的に
       push する。首の襟・マフラーの尾・ローブ等は入れない ―― 頭が向きを
       変えるたびに襟まで回ると人形が首から上を捻っているようにしか見えない */
    const headwearMeshes = [];

    /* ---------- class-specific headgear & flourishes ---------- */
    const hY = head.position.y;
    const metalMat = new THREE.MeshStandardMaterial({color:0x9aa0a8, ...PLAYER_FINISH.knife});
    const darkMat  = new THREE.MeshStandardMaterial({color:0x2a2420, roughness:0.7});
    // T-5: 布のアクセント(role accent)。色は配色表から(classDef.trim ではない)
    const clothAcc = new THREE.MeshStandardMaterial({color:pal.accent, ...PLAYER_FINISH.accent, side:THREE.DoubleSide});
    // Archmage昇格時、帽子の丸い輪っか(band、下記classDef.key==='mage'
    // ブロック参照)を白紫系へ差し替えられるよう公開しておく。Mage本体・
    // 他クラス(clothAccはwarrior/archerの装飾にも使われる共有Material)
    // には影響しない ―― 昇格していないクラスの見た目はこの追加行だけでは
    // 変化しない
    playerMixerParts.clothAcc = clothAcc;
    // 意匠参考(ユーザー提示の4枚のイメージボード、#39系): フードの魔女杖術士
    // →魔法使い、鷹を連れた狩人→弓師/鷹の目、毛皮縁の甲冑騎士→剣士/戦騎士、
    // 双斧の蛮族戦士→盗賊/バーサーカーに対応させた。以前は「怪異の影+
    // 重厚甲冑」という全クラス共通のオーバーレイ(発光する縫い目+ボロマント、
    // updateBaseDecor)で量感を足していたが、クラスごとの意匠を均してしまう
    // (ユーザー指摘)ため撤去し、代わりに各クラス固有の意匠へ寄せる方向で
    // 個別に足す。既存の骨格・関節・武器選択ロジックには一切触れず、この
    // if/elseブロック(既存リグへの追加メッシュ)に収めた
    const furMat = new THREE.MeshStandardMaterial({color:0xe6dcc6, roughness:0.9});

    /* CHARACTER-VIS-001 T-4 Step 6(HDR-T4-7 = W-a): 影の旅人は classDef.key が
       剣士(kit)のままなので、この剣士の分岐で剣士の衣服の作り方を使い、
       charKey で形を変える(下の isWanderer)。色は classDef の色(T-5) */
    if(classDef.key==='warrior'){
      // グラフィック刷新(戦騎士): 以下で作る素の剣士の兜・襟巻・毛皮・
      // 革帯・短いマントは、戦騎士へ転身した際にapplyJobPromotionVisual側で
      // まとめて非表示にし、代わりに一回り大きい低ポリ専用の意匠に差し替える
      // (2章で解析した「既存キャラクター構造と競合しない」ための差分方式)。
      // ここではその対象を1配列に集めておくだけで、素の剣士の見た目・挙動は
      // 一切変えていない
      const warriorBaseDecor = [];
      /* CHARACTER-VIS-001 T-4 剣士(Human: 参考画像「放浪騎士」の現代風リメイク
         へ大幅変更): 兜・前立て・眉当て・襟巻・毛皮・棘・革帯・留め具・腰帯
         プレート・短いマント(旧 素の剣士の意匠)と、剣士 A 初版の短丈上着・
         大判ストール・ロングブーツをやめ、キャップ + ネックゲイター + 背中に
         下ろしたフード + ロング丈のマウンテンパーカー(ポケット・長袖)+
         裾を短く切ったワイドパンツ + 短いブーツの胴にする。顔は見せる。
         寸法はすべて BUILD / headR 由来の候補値(V-1 で Human が調整)。
         Material は既存インスタンスの流用のみ(色は T-5)。新しい部品はすべて
         戦騎士への転身で隠す対象(warriorBaseDecor)に入れる(上位職は Step 6) */
      // T-5: キャップは role hat(布のキャップとしてマット)
      const warriorHelmMat = hatMat;
      const addDecor = (mesh, parent, isHeadwear)=>{
        mesh.castShadow = true; (parent || group).add(mesh);
        warriorBaseDecor.push(mesh);
        if(isHeadwear) headwearMeshes.push(mesh);
        return mesh;
      };
      // 戦騎士への転身で兜に差し替える(隠す)部品。パーカー・パンツ等は戦騎士も
      // 着たまま(HDR-T4-7 = P-a、Step 6)
      const warriorKnightHidden = [];
      playerMixerParts.warriorKnightHidden = warriorKnightHidden;
      /* 影の旅人(Human: 操作時デザイン案「ショートコート × レイヤード」): 剣士と
         同じ部品の作り方で、キャップ無し(髪と顔を見せる)・短いコート・中に
         レイヤード・裾まで長いワイドパンツにする */
      const isWanderer = classDef.charKey === 'wanderer';
      /* T-5: 影の旅人のコート・背中のフード・袖は role main(T-4 で先行した専用の
         wandererCoatMat は配色表の影の旅人の行へ統合)。パンツは role sub */
      if(!isWanderer){
      // キャップ(WARRIOR_CAP_*、warriorCapCoverageAt と共有、05-rendering-rig.js)
      warriorKnightHidden.push(addDecor(new THREE.Mesh(makeGarmentLoft(WARRIOR_CAP_RINGS.map(r => (
        { y:hY + headR*r.y, hw:headR*r.r, hd:headR*r.r, dz:headR*r.dz + HEAD_BACK_Z }))
      , {closedTop:true, cap:true}), warriorHelmMat), null, true));
      warriorKnightHidden.push(addDecor(new THREE.Mesh(makeGarmentLoft([
        { y:hY + headR*WARRIOR_CAP_BRIM.yTop,    hw:headR*WARRIOR_CAP_BRIM.hw, hd:headR*WARRIOR_CAP_BRIM.hd, dz:headR*WARRIOR_CAP_BRIM.dz + HEAD_BACK_Z },
        { y:hY + headR*WARRIOR_CAP_BRIM.yBottom, hw:headR*WARRIOR_CAP_BRIM.hw, hd:headR*WARRIOR_CAP_BRIM.hd, dz:headR*WARRIOR_CAP_BRIM.dz + HEAD_BACK_Z },
      ], {closedTop:true}), warriorHelmMat), null, true));
      [-1, 1].forEach(sx=>{
        const e = WARRIOR_CAP_EAR;
        warriorKnightHidden.push(addDecor(new THREE.Mesh(makeGarmentLoft([
          { y:hY + headR*e.yTop,    hw:headR*e.rTop,    hd:headR*e.rTop,    dx:sx*headR*e.dx, dz:headR*e.dz + HEAD_BACK_Z },
          { y:hY + headR*e.yBottom, hw:headR*e.rBottom, hd:headR*e.rBottom, dx:sx*headR*e.dx, dz:headR*e.dz + HEAD_BACK_Z },
        ], {closedTop:true}), warriorHelmMat), null, true));
      });
      }
      if(!isWanderer){
      /* ネックゲイター: 肩から顎の上まで首を覆う。CHARACTER-VIS-002 T-2: 上端を口元の下
         (headR × 0.55 下)から顎の上(× 0.74 下)へ下げ、T-1 の丸い顎と口(E-3 = B)を見せる。
         上端の輪は顎の幅に合わせる */
      addDecor(new THREE.Mesh(makeGarmentLoft([
        { y:hY - headR*0.74,     hw:headR*0.82, hd:headR*0.80, dz:HEAD_BACK_Z },
        { y:hY - headR*1.02,     hw:headR*0.96, hd:headR*0.92, dz:HEAD_BACK_Z },
        { y:HIP_Y + bodyH*0.96,  hw:bodyR*0.82, hd:bodyR*0.72 },
      ], {closedTop:true}), clothAcc));
      // 背中に下ろしたフード(パーカーの一部)。頭と一緒に回らないよう waist 側。
      // 戦騎士では背中の2枚のマントに役割を譲る(隠す)
      warriorKnightHidden.push(addDecor(new THREE.Mesh(makeGarmentLoft([
        { y:hY - headR*0.55,     hw:headR*0.70, hd:headR*0.30, dz:-headR*0.85 + HEAD_BACK_Z },
        { y:hY - headR*0.95,     hw:headR*0.95, hd:headR*0.40, dz:-headR*0.95 + HEAD_BACK_Z },
        { y:HIP_Y + bodyH*0.84,  hw:bodyR*0.74, hd:bodyR*0.22, dz:-bodyR*0.98 },
      ], {closedTop:true}), clothMat)));
      // ロング丈のマウンテンパーカー: 肩から膝まで。前はファスナー程度に細く
      // 開け、裾だけ広く開けて(A 字)歩行で脚が前へ出ても突き抜けにくくする
      const parkaHemY = A.knee + 0.02;
      addDecor(new THREE.Mesh(makeOpenGarmentLoft([
        { y:HIP_Y + bodyH*1.00, hw:bodyR*1.24, hd:bodyR*0.90, open:bodyR*0.12, t:bodyR*0.08 },
        { y:HIP_Y + bodyH*0.62, hw:bodyR*1.14, hd:bodyR*1.04, open:bodyR*0.12, t:bodyR*0.08 },
        // CHARACTER-VIS-002 T-2: 腰を少し絞り(1.10 → 1.04)、裾を少し広げる(1.36 → 1.44)A ライン
        { y:HIP_Y,              hw:bodyR*1.04, hd:bodyR*1.04, open:bodyR*0.14, t:bodyR*0.08 },
        { y:HIP_Y - 0.25,       hw:bodyR*1.26, hd:bodyR*1.22, open:bodyR*0.30, t:bodyR*0.08 },
        { y:parkaHemY,          hw:bodyR*1.44, hd:bodyR*1.32, open:bodyR*0.45, t:bodyR*0.08 },
      ]), clothMat));
      // ポケット(胸に1つ、腰の左右に1つずつ)。パーカーの前面に重ねる薄い板
      [[-1, bodyH*0.78, bodyH*0.60, 0.45, 0.95, 0.22], [-1, -0.02, -0.20, 0.62, 1.02, 0.28], [1, -0.02, -0.20, 0.62, 1.02, 0.28]]
        .forEach(([sx, yT, yB, xMul, zMul, wMul])=>{
          const pocket = addDecor(new THREE.Mesh(makeGarmentLoft([
            { y:HIP_Y + yT, hw:bodyR*wMul, hd:bodyR*0.05, dx:sx*bodyR*xMul, dz:bodyR*zMul },
            { y:HIP_Y + yB, hw:bodyR*wMul, hd:bodyR*0.05, dx:sx*bodyR*xMul, dz:bodyR*zMul },
          ], {closedTop:true}), clothMat));
          // CHARACTER-VIS-002 T-2(joint analysis J-8): 外形を作らない内側の小さな部品なので輪郭線・
          // X 線シェルを付けない(縁の黒い線が継ぎ接ぎに見えていた)
          pocket.userData.noOutline = true;
        });
      } else {
        /* 影の旅人(DEC-034「影の旅人・最終キャラクター設計書」、WANDERER-RENEWAL-002):
           加入前のフード外套姿が基本デザイン。加入前と同じ部品(buildWandererHoodParts、
           17-wanderer-style.js)で、フードを少し後ろへずらした形(目元が見え、顔の上半分に
           フードの影)。腰丈の外套・暗い灰紫のインナー・明るい紫のマフラー。色は配色表の
           影の旅人の行(外套 #654F86。影の手の紫 #8A5AD6 とは別の Material) */
        const shadeMat = new THREE.MeshBasicMaterial({color:0x000000, transparent:true, opacity:0.42, depthWrite:false});
        const parts = buildWandererHoodParts((geo, mat, x, y, z, role)=>{
          const m = addDecor(new THREE.Mesh(geo, mat), null, role === 'head');
          m.position.set(x || 0, y || 0, z || 0);
          if(mat === shadeMat){ m.castShadow = false; m.userData.noOutline = true; }
          return m;
        }, {headY:hY, headR, headBackZ:HEAD_BACK_Z, sh:HIP_Y + bodyH, hipY:HIP_Y, chest:bodyR, deep:false,
            mats:{cloak:clothMat, inner:layerMat, scarf:clothAcc, shade:shadeMat}});
        playerMixerParts.wandererCloth = parts;
        /* 髪: 共通の髪(低ポリの殻 + 前髪・横・後ろの房)の外側に、薄く平たい
           尖った毛束(板状の毛束、makePlate)を重ねる(Human: 太い円錐の房はドレッドに
           見えた → 細く平たい毛束)。フードを被っているので、見えるのはフードの縁から
           覗く前髪だけ(DEC-034「前髪は少しだけ見える」) */
        const hairCard = (w, L) => makePlate([
          {x:-w, y:0}, {x:w, y:0}, {x:w*0.55, y:-L*0.55}, {x:w*0.08, y:-L}, {x:-w*0.40, y:-L*0.60},
        ], { thickness: headR*0.035 });
        [
          [ 0.30, 0.66, 0.20, 0.52, 0.30], [-0.30, 0.66, 0.20, 0.52, 0.30], [0.00, 0.70, 0.22, 0.46, 0.25],
          [ 0.80, 0.60, 0.20, 0.58, 0.40], [-0.80, 0.60, 0.20, 0.58, 0.40],
        ].forEach(([ang, yMul, wMul, lenMul, splay])=>{
          const pivot = new THREE.Group();
          pivot.position.set(Math.sin(ang)*headR*1.0, hY + headR*yMul, Math.cos(ang)*headR*0.95 + HEAD_BACK_Z);
          pivot.rotation.y = ang;
          const card = new THREE.Mesh(hairCard(headR*wMul, headR*lenMul), hairMat);
          card.rotation.x = -splay;
          card.castShadow = true;
          pivot.add(card);
          group.add(pivot); headwearMeshes.push(pivot);
        });
      }
      /* 裾を短く切ったワイドパンツ(太腿側は股関節ピボット、すね側は膝ピボット)。
         裾はすねの中ほど。左右の脚の内側で重ならないよう、stanceW を超える分
         だけ断面の中心を外側へずらす(P-R25) */
      const WARRIOR_PANTS_INNER_LIMIT = B.stanceW - 0.004;
      const warriorPantsRing = (y, hw, hd, outSign) =>
        ({ y, hw, hd, dx: outSign*Math.max(0, hw - WARRIOR_PANTS_INNER_LIMIT) });
      [[legL, kneeL, -1], [legR, kneeR, 1]].forEach(([hip, knee, outSign])=>{
        addDecor(new THREE.Mesh(makeGarmentLoft([
          warriorPantsRing(0.04,            B.thigh*1.20, B.thigh*1.15, outSign),
          warriorPantsRing(-B.thighLen*0.5, B.thigh*1.40, B.thigh*1.32, outSign),
          warriorPantsRing(-B.thighLen,     B.thigh*1.50, B.thigh*1.40, outSign),
        ], {closedTop:true}), subMatFlat), hip);
        // 剣士はすねの中ほどで切る。影の旅人は裾まで長く、足首で少し絞る
        const wandererHemY = 0.14 - (A.knee);
        addDecor(new THREE.Mesh(makeGarmentLoft(isWanderer ? [
          warriorPantsRing(0,                B.thigh*1.50, B.thigh*1.40, outSign),
          warriorPantsRing(wandererHemY*0.5, B.thigh*1.55, B.thigh*1.45, outSign),
          warriorPantsRing(wandererHemY,     B.thigh*1.30, B.thigh*1.30, outSign),
        ] : [
          /* CHARACTER-VIS-002 T-2(joint analysis J-7): 膝を曲げると太腿側とすね側の境目が開いて
             段差が見えていた。すね側の最初の輪を膝より上(太腿の長さ × 0.06)から始め、太腿側の裾
             (1.50 / 1.40)より少し細く・浅くして内側へ差し込む(点・段の数は同じ)。輪が膝より上に
             あるほど、膝を曲げたときに輪の前が太腿側の前面から突き出すので、高さ 0.06・奥行き 1.24
             にして、膝を 5〜30° 曲げても太腿側の裾の奥行きの内側に収める(Review T-2 S-2) */
          warriorPantsRing(B.thighLen*0.06, B.thigh*1.44, B.thigh*1.24, outSign),
          warriorPantsRing(-B.calfLen*0.30, B.thigh*1.55, B.thigh*1.45, outSign),
          warriorPantsRing(-B.calfLen*0.58, B.thigh*1.55, B.thigh*1.45, outSign),
        ], {closedTop:true}), subMatFlat), knee);
      });
      /* 短いブーツの胴: 既存のブーツ(BoxGeometry、全職共通)は変えず、足首から
         パンツの裾の内側まで。Material は既存のブーツのもの */
      const warriorKneeWorldY = A.knee;
      [kneeL, kneeR].forEach(knee=>{
        addDecor(new THREE.Mesh(makeGarmentLoft([
          { y:-B.calfLen*0.52,              hw:B.calf*1.46, hd:B.calf*1.52 },
          { y:0.13 - warriorKneeWorldY,     hw:B.calf*1.40, hd:B.calf*1.50 },
        ], {closedTop:true}), bootMat), knee);
      });
      playerMixerParts.warriorBaseDecor = warriorBaseDecor;

    } else if(classDef.key==='rogue'){
      // フード+マスク(ユーザー指摘「兜/帽子/フードで差別化」、意匠参考:
      // 月夜の暗殺者案)。以前の鉢巻+長髪(角兜を避けて軽装に振った経緯)
      // から、フードを主役にする方向へ変更。ただし「軽装・敏捷」の方針
      // 自体は維持 ―― 鎧のような硬質さではなく、頭を浅く覆うだけの柔らかい
      // 布のフードにして、剣士の兜(重装)とは対照的な軽さを出している。
      // Phase 5: 旧CylinderGeometry(全周閉じた回転体、開口なし)から、
      // makeRogueHood()(05-rendering-rig.js、Warrior Helm/Hawk Eye Hoodと
      // 同じ「開いた弧のRing Loft」技法、うなじ側にNape Openingを持つ)へ
      // 置き換えた。position/rotationの値・意味は旧実装から変えていない
      // (makeRogueHood()のローカルy座標はHead/Hair Shellと同じ中心基準の
      // ため、旧CylinderGeometryと同じposition.set()がそのまま使える)。
      // 天板を塞ぐ役割だった旧hoodCap(CircleGeometry)は、makeRogueHood()
      // 自体が頭頂側をファン分割で閉じるため不要になり削除した。
      // rogueHoodCoverageAt()(05-rendering-rig.js)と同じROGUE_HOOD_*
      // 定数を使う ―― Geometry生成とCoverage判定が同じ値を共有するため
      // Priority 2(設計図との差分レポート、長らく未対応だった指摘):
      // HoodがclothAcc(=classDef.trim、盗賊は0xc9a24b=明るい金/カーキ)
      // で塗られており、「月夜の暗殺者」の意匠(Mask=0x1c1a20の暗い布)と
      // 噛み合わず、頭部だけ明るい黄土色の塊に見えていた。clothAccは
      // classDef.trimを直接参照する共有Materialで、Rogueの足元リング・
      // 武器・戦闘VFX色にも同じ値が使われているため、classDef.trim自体を
      // 変更すると影響範囲が広すぎる(Berserker昇格時のコメント参照)。
      // Hood専用のMaterial(rogueHoodMat)を新設した ―― 一度は「暗殺者の
      // 頭巾」に寄せて紺鼠(0x2b2f3a)にしたが、ユーザーから「フード
      // パーツは色黄色系」と明確な指定があったため、黄色寄りのマスタード
      // (0xc9a83a)へ差し替えた。Berserker昇格時の
      // P.rogueHood.material.color.set(uj.capeColor)はMaterial Objectを
      // 参照しているだけなので、このMaterial差し替え後もそのまま機能する
      // T-5: 帽子は role hat(色は配色表の盗賊の行)
      const rogueHoodMat = hatMat;
      /* CHARACTER-VIS-001 T-4 盗賊 A(Human Decision: 修正イメージ): 顔側が
         開き、後ろが閉じた丸いパーカーのフード。形は鷹の目の既存フード
         (makeHawkEyeHood)をそのまま使い、大きさ・位置は ROGUE_PARKA_HOOD_*
         (rogueHoodCoverageAt() と同じ値、05-rendering-rig.js)。頭頂が髪・肌
         より上に来る。旧 makeRogueHood(うなじ側が開き、後ろへ傾けた形)は
         使わない */
      const hood = new THREE.Mesh(
        makeHawkEyeHood({width:headR*ROGUE_PARKA_HOOD_WIDTH_MUL, depth:headR*ROGUE_PARKA_HOOD_WIDTH_MUL,
                         height:headR*ROGUE_PARKA_HOOD_HEIGHT_MUL, smooth:vr1Build}), clothAcc);
      hood.position.set(0, hY + headR*ROGUE_PARKA_HOOD_BOTTOM_OFFSET_MUL, HEAD_BACK_Z);
      hood.castShadow = true; group.add(hood); headwearMeshes.push(hood);
      playerMixerParts.rogueParkaHood = hood;   // バーサーカーでフードを大きくする(Step 6)
      /* フードの中の帽子(つば付き)。頭頂を覆う部分は髪の殻より外・フードより
         内側、つばは額の上から短く前へ出す(長く出すと見下ろしカメラで目に
         重なるため短く)。Material は既存インスタンスの流用(色は T-5)。
         仮の割り当て: パーカー部(フード・胴・袖)= clothAcc、帽子 =
         rogueHoodMat(今の黄色)、オーバーオール部 = clothMat / clothMatFlat
         ―― Human が示した色分けの部品のまとまりに合わせてある */
      const capCrown = new THREE.Mesh(makeGarmentLoft([
        { y:hY + headR*1.05, hw:headR*0.60, hd:headR*0.60, dz:HEAD_BACK_Z },
        { y:hY + headR*0.75, hw:headR*1.05, hd:headR*1.05, dz:HEAD_BACK_Z },
        { y:hY + headR*0.30, hw:headR*1.20, hd:headR*1.20, dz:HEAD_BACK_Z },
      ], {closedTop:true, pBack:2.2}), rogueHoodMat);   // W5: 帽子の山の後ろ半分は円に近い断面(角の張りがフードの外へ出ない)
      capCrown.castShadow = true; group.add(capCrown); headwearMeshes.push(capCrown);
      const capBrim = new THREE.Mesh(makeGarmentLoft([
        { y:hY + headR*0.44, hw:headR*0.62, hd:headR*0.23, dz:headR*1.22 + HEAD_BACK_Z },
        { y:hY + headR*0.38, hw:headR*0.62, hd:headR*0.23, dz:headR*1.22 + HEAD_BACK_Z },
      ], {closedTop:true}), rogueHoodMat);
      capBrim.castShadow = true; group.add(capBrim); headwearMeshes.push(capBrim);
      // Phase 12-B Priority 3: Berserker昇格時にHoodのMaterial Colorだけを
      // 差し替えられるよう参照を保持しておく(battleKnightのwarriorBaseDecor/
      // archerCapDecorと同じ「差分方式」)。Rogue自身の見た目には影響しない
      // T-4: フードは共有の clothAcc(足元のリング・VFX と共用)になったため、
      // バーサーカーの色差し替え(material.color.set)が clothAcc を書き換え
      // ないよう、rogueHoodMat を持つ帽子を指す。上位職の調整は T-4 Step 6
      playerMixerParts.rogueHood = capCrown;
      /* CHARACTER-VIS-001 T-4(HDR-T4-2 = F-b、HDR-T4-5 盗賊 A): 盗賊は顔を
         見せる。鼻から下のマスク(makeRogueMask)を付けず、マスクに合わせて
         既存の目(faceMeshes)を隠していた処理もやめる ―― 顔の造形は足さず、
         既存の目をそのまま表示するだけ(HDR-T4-15) */
      // 長髪: 頭頂の短い髪(hair)の下から、背中を伝って垂れる房を追加
      const longHairMat = new THREE.MeshStandardMaterial({color:isFemale?0x2c1e14:0x1b140f, roughness:0.7});
      // W5: 8 職は髪の Material(質感の表の hair・暗所の下限)を共有し、断面を 12 分割に(真っ黒な七角錐に見えていた)
      const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.075, bodyH*0.5, vr1Build ? 12 : 7), vr1Build ? hairMat : longHairMat);
      ponytail.position.set(0, hY-headR*1.9, -headR*0.85);
      ponytail.rotation.set(-0.32, 0, 0);
      ponytail.castShadow = true; group.add(ponytail);
      playerMixerParts.roguePonytail = ponytail;   // W6: バーサーカーの上着の外へ出す(applyJobPromotionVisual)
      // knife stock + pouch on the belt, one each side(軽装ゆえの最小限の防具)
      /* CHARACTER-BODY-001 Phase 2-C: 旧は床からの絶対値(0.72 / 0.86 / 0.70)。5.0 頭身で骨盤が上がると太腿の中ほどに
         浮くので、ベルト〜股下の間の同じ割合の位置に置く(旧の行: ベルト 1.1248・股下 0.7348 での割合)。形・大きさは同じ */
      const beltToCrotch = t => A.belt - (A.belt - A.crotch) * t;
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.22,0.07), darkMat);
      stock.position.set(-bodyR-0.06, beltToCrotch(1.038), 0.02); group.add(stock);
      [0.05,-0.05].forEach(o=>{
        const kn = new THREE.Mesh(new THREE.ConeGeometry(0.025,0.16,4), metalMat);
        kn.position.set(-bodyR-0.06+o, beltToCrotch(0.679), 0.02); group.add(kn);
      });
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,0.1),
        new THREE.MeshStandardMaterial({color:0x5a4630, roughness:0.85}));
      pouch.position.set(bodyR+0.07, beltToCrotch(1.089), 0.02); group.add(pouch);

      /* パーカーの胴(胸元の上着部分): 胴を一周し、胸当て・腰まわりの内側へ
         入る。フードの背面に別パーツは置かない(Human Decision: 修正イメージ)。
         Material はフードと同じ既存インスタンス(パーカー部、色は T-5) */
      const hoodieBody = new THREE.Mesh(makeGarmentLoft([
        { y:HIP_Y + bodyH*1.00, hw:bodyR*1.20, hd:bodyR*0.82 },
        { y:HIP_Y + bodyH*0.80, hw:bodyR*1.08, hd:bodyR*0.98 },
        { y:HIP_Y + bodyH*0.45, hw:bodyR*0.92, hd:bodyR*0.93 },
      ], {closedTop:true, pBack:2.4}), clothAcc);   // W6: 背中は円に近く(超楕円の斜め後ろの張りが、バーサーカーの上着の外へ出ていた)
      hoodieBody.castShadow = true; group.add(hoodieBody);

      /* CHARACTER-VIS-001 T-4 盗賊 A(Human Decision: オーバーオール案):
         パーカー的フード + オーバーオール。弓師(胴を一周する短丈上着 + 袖 +
         ワイドパンツ)と違い、袖は付けず、胸の前の胸当て・前側の肩ベルト・
         腰まわり・パンツで「胸から足首まで縦に続く一体型の服」に見せる
         (オーバーオール部。パーカー部とは別の部品で、Material も別の既存
         インスタンスにしてある ―― 色分けは T-5)。
         胴と脚は別の可動部(waist / 股関節 / 膝)なので、継ぎ目はベルト線に
         置き、腰まわりの布とパンツ上端を重ねて隠す。寸法はすべて BUILD
         由来の候補値(V-1 で Human が調整)。Material は既存インスタンスの
         流用のみ(値は T-5)。股の布・背中の肩ベルト・ポケットは作らない */
      // 胸当て: 胸の前だけの薄い板(胴の前面より少し前)。group → waist
      const overallBib = new THREE.Mesh(makeGarmentLoft([
        { y:HIP_Y + bodyH*0.86, hw:bodyR*0.62, hd:bodyR*0.07, dz:bodyR*0.94 },
        { y:HIP_Y + bodyH*0.66, hw:bodyR*0.66, hd:bodyR*0.07, dz:bodyR*1.01 },
        { y:HIP_Y + bodyH*0.48, hw:bodyR*0.70, hd:bodyR*0.07, dz:bodyR*1.00 },
      ], {closedTop:true}), clothMatFlat);
      overallBib.castShadow = true; group.add(overallBib);
      // 腰まわり: 胸当ての下からベルト線の下までを一周(胴→腰を連続した面に)
      const overallWaist = new THREE.Mesh(makeGarmentLoft([
        { y:HIP_Y + bodyH*0.52, hw:bodyR*0.98, hd:bodyR*0.99 },
        { y:HIP_Y + bodyH*0.20, hw:bodyR*0.88, hd:bodyR*0.86 },
        { y:HIP_Y - 0.06,       hw:bodyR*0.94, hd:bodyR*0.88 },
      ], {closedTop:true}), clothMatFlat);
      overallWaist.castShadow = true; group.add(overallWaist);
      // 前側の肩ベルト(左右): 胸当ての上端から肩の上へ。背中側はフードの
      // 垂れで隠れるため作らない
      [-1, 1].forEach(sx=>{
        const strap = new THREE.Mesh(makeGarmentLoft([
          { y:HIP_Y + bodyH*1.02, hw:bodyR*0.09, hd:bodyR*0.05, dx:sx*bodyR*0.50, dz:bodyR*0.38 },
          { y:HIP_Y + bodyH*0.93, hw:bodyR*0.09, hd:bodyR*0.05, dx:sx*bodyR*0.50, dz:bodyR*0.92 },
          { y:HIP_Y + bodyH*0.82, hw:bodyR*0.09, hd:bodyR*0.05, dx:sx*bodyR*0.50, dz:bodyR*1.03 },
        ], {closedTop:true}), clothMatFlat);
        strap.castShadow = true; group.add(strap);
      });
      /* パンツ(太腿側は股関節ピボット、すね側は膝ピボット)。上端はベルト線
         の上まで延ばして腰まわりの布の内側へ差し込む。双剣(waist の横)と
         重ならないよう上端の横幅は抑え、太腿の中ほどから広げる(Human
         Decision 3)。横より前後へ厚くしてワイド寄りに見せ、裾は足首で軽く
         絞る。左右の脚の内側で重ならないよう、stanceW を超える分だけ断面の
         中心を外側へずらす(P-R25) */
      const ROGUE_PANTS_INNER_LIMIT = B.stanceW - 0.004;
      const roguePantsRing = (y, hw, hd, outSign) =>
        ({ y, hw, hd, dx: outSign*Math.max(0, hw - ROGUE_PANTS_INNER_LIMIT) });
      const rogueKneeWorldY = A.knee;
      const rogueHemY = -rogueKneeWorldY + 0.17;   // 膝ローカル。ブーツ(高さ 0.15)の上の足首で止める
      [[legL, kneeL, -1], [legR, kneeR, 1]].forEach(([hip, knee, outSign])=>{
        const upper = new THREE.Mesh(makeGarmentLoft([
          roguePantsRing(0.06,            B.thigh*1.15, B.thigh*1.15, outSign),
          roguePantsRing(-B.thighLen*0.5, B.thigh*1.30, B.thigh*1.50, outSign),
          roguePantsRing(-B.thighLen,     B.thigh*1.35, B.thigh*1.45, outSign),
        ], {closedTop:true}), clothMat);
        upper.castShadow = true; hip.add(upper);
        const lower = new THREE.Mesh(makeGarmentLoft([
          roguePantsRing(0,              B.thigh*1.35, B.thigh*1.45, outSign),
          roguePantsRing(rogueHemY*0.45, B.calf*1.45,  B.calf*1.55,  outSign),
          roguePantsRing(rogueHemY,      B.calf*1.20,  B.calf*1.20,  outSign),
        ], {closedTop:true}), clothMat);
        lower.castShadow = true; knee.add(lower);
      });

    } else if(classDef.key==='mage'){
      // wide-brimmed pointed hat。ユーザー提示の参考画像(緑目・紫髪・
      // 薄紫の三角帽子の魔女)を受けて、帽子だけclothMat(ローブと共通の
      // クラス色=青系)から切り離し、classDef.hatColorの薄紫専用素材に
      // 変更した。ローブ本体・袖は「そのまま」の指示を尊重し従来のまま
      // グラフィック刷新: 三角帽(cone)には単色べた塗りをやめ、既存の
      // 手続きテクスチャ(makeLeatherTexture+applyBump、他パーツ・他
      // クラスで実績のある技法)を適用した。clothMatと同じ質感の作り方に
      // 揃えている。
      // ただしCylinderGeometryの上下キャップ(brim=薄い円盤)はUVが中心
      // から放射状に広がる特殊な貼り方になり、タイル張り前提のこの
      // テクスチャを乗せると(バンプの有無に関わらず)白く飛んで見える
      // 不具合を確認した(側面が主体のConeGeometry/円柱側面では問題
      // ない)。円盤面は素材変更前の単色のまま据え置いている
      // T-5: キャスケットは role hat(コートの clothMat から独立、P-D6)
      const hatMatCone = hatMat;
      const hatMatBrim = hatMat;
      // デザイン設定シート(Phase 6準拠)対応: Archmage昇格時、帽子
      // (hatMatCone/hatMatBrim)の色を差し替えられるよう参照を保持して
      // おく(rogueHood/rogueMaskと同じ「差分方式」)。clothMat自体は
      // 共通コード側で既に公開済み。Mage自身の見た目には影響しない
      playerMixerParts.hatMatCone = hatMatCone;
      playerMixerParts.hatMatBrim = hatMatBrim;
      /* CHARACTER-VIS-001 T-4 魔法使い(Human: 参考画像「E. ロングコート×
         ワイドパンツ」へ変更): 三角帽(つば・円錐・帯)をやめ、キャスケット
         (膨らんだ頭頂 + 短いつば)にする。断面は MAGE_CAP_RINGS / MAGE_CAP_BRIM
         (mageHatCoverageAt と共有、05-rendering-rig.js)。つばは見下ろし
         カメラで目に重ならないよう短く。Material は既存の帽子のもの
         (hatMatCone / hatMatBrim、魔導士の色差し替えもそのまま効く) */
      const capCrown = new THREE.Mesh(makeGarmentLoft(MAGE_CAP_RINGS.map(r => (
        { y:hY + headR*r.y, hw:headR*r.r, hd:headR*r.r, dz:headR*r.dz + HEAD_BACK_Z }))
      , {closedTop:true, cap:true}), hatMatCone);
      capCrown.castShadow = true; group.add(capCrown); headwearMeshes.push(capCrown);
      const capBrim = new THREE.Mesh(makeGarmentLoft([
        { y:hY + headR*MAGE_CAP_BRIM.yTop,    hw:headR*MAGE_CAP_BRIM.hw, hd:headR*MAGE_CAP_BRIM.hd, dz:headR*MAGE_CAP_BRIM.dz + HEAD_BACK_Z },
        { y:hY + headR*MAGE_CAP_BRIM.yBottom, hw:headR*MAGE_CAP_BRIM.hw, hd:headR*MAGE_CAP_BRIM.hd, dz:headR*MAGE_CAP_BRIM.dz + HEAD_BACK_Z },
      ], {closedTop:true}), hatMatBrim);
      capBrim.castShadow = true; group.add(capBrim); headwearMeshes.push(capBrim);
      // 前髪(参考画像: 額にかかる紫の前髪)は、Hair再設計Phase 1で全クラス
      // 共通のBangs(Center/Left/Right、makeHairBang())へ統合されたため、
      // ここにあった魔法使い専用の球ジオメトリ製の前髪(SphereGeometry3個)は
      // 削除した ―― 残すと共通Bangsと同じ位置に二重に表示されてしまうため。
      // 髪色(hairColor)は共通Bangs側にそのまま引き継がれている
      // Phase 10 Priority 1-B: 長い袖(sleeve)はここでは生成しない ――
      // 旧実装はgroup直下の固定座標(HIP_Y+bodyH*0.5)に置いていたため、
      // STANCE.mageの腕の回転(shL/shR)に一切追従せず、実際のArm/Handが
      // 動くと袖だけがその場に取り残され、手がローブの横腹から唐突に
      // 出現しているように見えていた(実機QAで確認、Archmageも同一
      // 問題)。Geometry(CylinderGeometry 0.1→0.21、長さ0.4)は変更せず、
      // 肩ピボット(armL/armR、以下の腕構築コードで生成される)の子として
      // Upper Armと同じローカル位置に付け直す ―― 詳細は腕構築コード側の
      // 「Phase 10 Priority 1-B」コメント参照
      /* T-4 魔法使い(参考画像 E): ローブ・ストール・裾のほつれ布をやめ、
         タートルネック + 前開きのロングコート + ワイドパンツにする。
         寸法はすべて BUILD / headR 由来の候補値(V-1 で Human が調整)。
         Material は既存インスタンスの流用のみ(色は T-5) */
      // タートルネック: 首を覆う筒(胴の上端から顎の下まで)。group → waist
      const turtleneck = new THREE.Mesh(makeGarmentLoft([
        { y:hY - headR*0.82,     hw:B.neck*1.75, hd:B.neck*1.70 },
        { y:HIP_Y + bodyH*0.98,  hw:B.neck*2.10, hd:B.neck*2.00 },
      ], {closedTop:true}), layerMat);   // T-5: role layer
      turtleneck.castShadow = true; group.add(turtleneck);
      /* 前開きのロングコート: 肩からすねの中ほどまで。前が開いているので
         歩行で脚が前へ出ても裾を突き抜けにくい。group → waist(胴と一緒に動く) */
      const coatHemY = A.knee - B.calfLen*0.40;
      const coat = new THREE.Mesh(makeOpenGarmentLoft([
        { y:HIP_Y + bodyH*1.00, hw:bodyR*1.22, hd:bodyR*0.86, open:bodyR*0.30, t:bodyR*0.08 },
        { y:HIP_Y + bodyH*0.66, hw:bodyR*1.12, hd:bodyR*1.00, open:bodyR*0.38, t:bodyR*0.08 },
        { y:HIP_Y,              hw:bodyR*1.02, hd:bodyR*0.96, open:bodyR*0.46, t:bodyR*0.08 },
        { y:HIP_Y - 0.25,       hw:bodyR*1.16, hd:bodyR*1.16, open:bodyR*0.62, t:bodyR*0.08 },
        { y:coatHemY,           hw:bodyR*1.34, hd:bodyR*1.30, open:bodyR*0.80, t:bodyR*0.08 },
      ]), clothMat);
      coat.castShadow = true; group.add(coat);
      /* ワイドパンツ(裾まで広い)。付け方は弓師・盗賊と同じ(太腿側は股関節
         ピボット、すね側は膝ピボット)。形は裾まで広がったまま足首より下の
         ブーツの上で止める。左右の脚の内側で重ならないよう、stanceW を
         超える分だけ断面の中心を外側へずらす(P-R25) */
      const MAGE_PANTS_INNER_LIMIT = B.stanceW - 0.004;
      const magePantsRing = (y, hw, hd, outSign) =>
        ({ y, hw, hd, dx: outSign*Math.max(0, hw - MAGE_PANTS_INNER_LIMIT) });
      const mageKneeWorldY = A.knee;
      const mageHemY = -mageKneeWorldY + 0.12;   // 膝ローカル。ブーツ(高さ 0.15)にかぶせる
      [[legL, kneeL, -1], [legR, kneeR, 1]].forEach(([hip, knee, outSign])=>{
        const upper = new THREE.Mesh(makeGarmentLoft([
          magePantsRing(0.04,            B.thigh*1.20, B.thigh*1.15, outSign),
          magePantsRing(-B.thighLen*0.5, B.thigh*1.40, B.thigh*1.32, outSign),
          magePantsRing(-B.thighLen,     B.thigh*1.50, B.thigh*1.40, outSign),
        ], {closedTop:true}), subMatFlat);   // T-5: パンツは role sub
        upper.castShadow = true; hip.add(upper);
        const lower = new THREE.Mesh(makeGarmentLoft([
          magePantsRing(0,              B.thigh*1.50, B.thigh*1.40, outSign),
          magePantsRing(mageHemY*0.5,   B.thigh*1.62, B.thigh*1.50, outSign),
          magePantsRing(mageHemY,       B.thigh*1.72, B.thigh*1.58, outSign),
        ], {closedTop:true}), subMatFlat);
        lower.castShadow = true; knee.add(lower);
      });

    } else if(classDef.key==='archer'){
      // hunting cap: shallow dome + a forward peak。
      // グラフィック刷新(ユーザー指摘「兜/帽子/フードで差別化」): 分割数の
      // 多い球(旧cap)は、面ごとの陰影はともかく輪郭は分割数を上げても
      // 丸いまま(戦騎士の兜と同じ問題)。低分割の開放型CylinderGeometry+
      // 上面キャップ(戦騎士の兜と同じ技法)に置き換え、角ばった狩人帽の
      // 輪郭にした
      const capSegs = 7;
      // archerCapCoverageAt()(05-rendering-rig.js)と同じARCHER_CAP_*
      // 定数を使う ―― Geometry生成とCoverage判定が同じ値を共有するため
      const capR = headR*ARCHER_CAP_R_MUL, capH = headR*ARCHER_CAP_HEIGHT_MUL;
      const capCenterY = hY + headR*ARCHER_CAP_CENTER_OFFSET_MUL;
      // Head/Posture Alignment再設計フェーズ: Cap/CapTop/PeakにもHEAD_BACK_Z
      // を適用し、Headと一緒に後方へ
      // Phase 12-B Priority 2: 旧CylinderGeometry(開口なし、Peak12-A Root
      // Cause)から、makeArcherCap()(05-rendering-rig.js、顔側にFace
      // Openingを持つArc Ring Loft)へ置き換え。width/depth=capR・
      // height=capHは旧Cylinderの引数と同じ値のまま ―― position/
      // CapTop/Peakは変更していない
      const cap = new THREE.Mesh(makeArcherCap({width:capR, depth:capR, height:capH}), clothMat);
      cap.position.set(0, capCenterY, HEAD_BACK_Z); cap.castShadow = true; group.add(cap); headwearMeshes.push(cap);
      const capTop = new THREE.Mesh(new THREE.CircleGeometry(headR*ARCHER_CAP_TOP_R_MUL, capSegs), clothMat);
      capTop.rotation.x = -Math.PI/2;
      capTop.position.set(0, capCenterY+capH/2, HEAD_BACK_Z); capTop.castShadow = true; group.add(capTop); headwearMeshes.push(capTop);
      // W5: 平らな円板の輪郭線の殻は、法線(真上)へずれた板として帽子の上に浮いて見えていた。帽子の山の殻が外周を描く
      if(vr1Build) capTop.userData.noOutline = true;
      // Priority 1-1(設計図との差分レポート): 幅の広いつば(Brim)。
      // makeArcherBrim()(05-rendering-rig.js、Mage Hatのつばアウトラインを
      // そのまま再利用)を、Capの下端(生え際のすぐ上)のさらに少し下に
      // 重ねる。CapのGeometry/Positionは変更していない
      const brim = new THREE.Mesh(
        makeArcherBrim(headR*ARCHER_BRIM_RADIUS_MUL, ARCHER_BRIM_THICKNESS), clothMat);
      brim.position.set(0, hY+headR*ARCHER_BRIM_Y_OFFSET_MUL, HEAD_BACK_Z);
      brim.castShadow = true; group.add(brim); headwearMeshes.push(brim);
      // ユーザー指摘:「鷹の目の方が下位職っぽい見た目になってしまってる」
      // 「帽子のつばの透過はあまり意味なく輪郭自体は残ってる。つばハマった
      // 方がいいので目にめり込まないように上にシフトして存在させて」
      // Root Cause: 旧実装ではBrimもarcherCapDecorに含めてHawk Eye昇格時に
      // 完全非表示にしていたため、AddOutline()のアウトラインシェル(輪郭線)
      // だけがGeometry上に残る「実体の無い縁取り」に見えていた。Brimは
      // archerCapDecorから外し、Hawk Eyeでも実体として存在させたまま、
      // 昇格時にY位置とMaterialだけ差し替える(下記hawkEye昇格処理参照)
      playerMixerParts.archerBrim = brim;
      // Phase 9: Hawk Eye再設計フェーズ。昇格時にCap/CapTop/Peakを隠して
      // 専用Deep Hoodへ差し替えるための参照(battleKnightのwarriorBaseDecor
      // と同じ「差分方式」)。Archer自身の見た目・Coverageには一切影響しない
      // ―― ここでは参照を配列に集めるだけ(Brimは上記の理由で含めない)
      // ユーザー指摘(2巡目):「頭から立ち上がるツノはいらないので削除」。
      // 旧Peak(makeWedge、ridgeW=0の角錐、前方斜め上へ突き上げる意匠)を
      // 完全に削除した。Cap/CapTopのGeometry/Positionは変更していない。
      // Coverage側(archerCapCoverageAt)もPeak分の判定を削除済み
      // (05-rendering-rig.js参照)。
      const archerCapDecor = [cap, capTop];
      playerMixerParts.archerCapDecor = archerCapDecor;
      // Priority 1-2(設計図との差分レポート): 鼻から下を覆う布マスク。
      // Rogueのmakeロジックと全く同じ形状(makeRogueMask、makeLoft3段の
      // 低ポリ布)を再利用し、Position式もRogueと同一(Head基準、Cap/Hoodの
      // 高さには依存しない)にしてある。ただしarcherCapDecorには入れない
      // ―― Hawk Eyeへ昇格してもCap/CapTop/Peakだけを隠しHoodへ差し替える
      // 一方、マスクはArcher段階で生成されたまま引き継がれる
      // (Bangs停止の仕組みと同じ「Archerで作ったものをHawk Eyeが継承する」
      // 構造)。素材色はRogueの黒(0x1c1a20、覆面の暗殺者)ではなく、
      // 既存のarcherCollar(毛皮襟)と同じ配色(0xa89068系の革)にして、
      // 隠密ではなく「毛皮縁の狩人」という方向性に合わせた
      // 実機確認: 0x6b4f34(暗い革)は影に沈んでRogueの黒マスクと
      // 区別がつかず、0xc9b285(明るい生成り)は肌色(skinMat=0xe8b98a)に
      // 近すぎて輪郭が消えた。肌より明確に暗く、かつCapの影(ほぼ黒)より
      // 明確に明るい中間の革色(0x8a5a35)にして、明暗どちらの背景でも
      // マスクの輪郭が読めるようにした
      /* CHARACTER-VIS-001 T-4 Step 2(HDR-T4-2 = F-b): 弓師は顔を見せる。
         口元のマスク(makeRogueMask の流用)を付けない ―― 顔の造形は
         足さず、被り物の構成だけで顔の見え方を変える(HDR-T4-15) */
      // 以前はここに水平なひさし(brim2、BoxGeometry)があったが、頭身を
      // 上げた際(#39系「参考画像のような頭身に」)、見下ろし視点の
      // カメラ角度では前方へ張り出す水平な板が必ず目の上に重なって見える
      // ことが分かった(headR連動のオフセットに直しても解決しなかった)。
      // 帽子のシルエット自体はcap+peakで十分読めるため、大きくした新しい
      // 目(下記)を隠さないよう、ひさし自体を撤去した
      // quiver slung across the back, arrows poking out
      const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.12,0.5,10),
        new THREE.MeshStandardMaterial({color:0x5a4028, roughness:0.85}));
      quiver.position.set(-0.14, HIP_Y+bodyH*0.55, -bodyR-0.1);
      quiver.rotation.set(0.25, 0, 0.42); quiver.castShadow = true; group.add(quiver);
      [-0.05,0,0.05].forEach(o=>{
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.34,5), darkMat);
        shaft.position.set(-0.14+o, HIP_Y+bodyH*0.9, -bodyR-0.16);
        shaft.rotation.set(0.25, 0, 0.42); group.add(shaft);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.035,0.09,4), clothAcc);
        fl.position.set(-0.14+o-0.06, HIP_Y+bodyH*1.02, -bodyR-0.19);
        fl.rotation.set(0.25, 0, 0.42); group.add(fl);
      });
      // 毛皮縁のフード襟(意匠参考: 鷹を連れた狩人案)。ハンチング帽の下、
      // 首回りに毛羽立った襟を足し、フード付きの狩人らしいシルエットに
      // 寄せる。鷹の目転身の非対称マント(applyJobPromotionVisual)とは
      // 役割が被らないよう、襟だけに留めてある
      const archerFurMat = new THREE.MeshStandardMaterial({color:0xa89068, roughness:0.9});
      // T-4 Step 1(HDR-T4-3 = H-a): 毛皮の襟の太さを headR 比へ(旧 0.075 直値 = 旧 headR 0.3705 の 0.2024 倍)
      const archerCollar = new THREE.Mesh(new THREE.TorusGeometry(headR*0.95, headR*0.2024, 6, 12, Math.PI*1.6), archerFurMat);
      archerCollar.rotation.set(Math.PI/2, 0, -Math.PI*0.75);
      archerCollar.position.set(0, hY-headR*1.0, -0.03);
      archerCollar.castShadow = true; group.add(archerCollar);

      /* CHARACTER-VIS-001 T-4 Step 4 弓師パイロット(HDR-T4-5 弓師 A、HDR-T4-12):
         「中世×現代リバイバルファッション」のワイドパンツ + 短丈上着。
         細身の体(T-2 BUILD は不変)に衣服の量感で外形を作る(HDR-T4-4 = S-a)。
         寸法はすべて BUILD 由来。Material は既存インスタンスの流用のみ
         (値は T-5)。新しい衣服システムは作らず、Loft(makeGarmentLoft)を
         既存の可動部へ付ける:
           パンツ上 → 股関節ピボット(legL/R)、パンツ下 → 膝ピボット(kneeL/R)
           上着     → group(下の付け替えループで waist へ移る)
         左右の脚の間隔が狭い(stanceW)ため、パンツは内側へは広げず、
         断面の中心を外側へずらして広げる(左右の裾が重ならない) */
      const PANTS_INNER_LIMIT = B.stanceW - 0.004;
      const pantsRing = (y, hwMul, hdMul, outSign) => {
        const hw = B.thigh*hwMul;
        return { y, hw, hd:B.thigh*hdMul, dx: outSign*Math.max(0, hw - PANTS_INNER_LIMIT) };
      };
      const archerKneeWorldY = A.knee;
      const pantsHemY = -archerKneeWorldY + 0.17;   // 膝ローカル。ブーツ(高さ 0.15)の上で止める
      [[legL, kneeL, -1], [legR, kneeR, 1]].forEach(([hip, knee, outSign])=>{
        const upper = new THREE.Mesh(makeGarmentLoft([
          pantsRing(0,             1.20, 1.10, outSign),
          pantsRing(-B.thighLen*0.5, 1.35, 1.20, outSign),
          pantsRing(-B.thighLen,   1.45, 1.28, outSign),
        ], {closedTop:true}), subMat);   // T-5: パンツは role sub
        upper.castShadow = true; hip.add(upper);
        const lower = new THREE.Mesh(makeGarmentLoft([
          pantsRing(0,              1.45, 1.28, outSign),
          pantsRing(pantsHemY*0.5,  1.55, 1.34, outSign),
          pantsRing(pantsHemY,      1.60, 1.38, outSign),
        ], {closedTop:true}), subMat);
        lower.castShadow = true; knee.add(lower);
      });
      // 短丈上着: 襟〜胸下で止める(ベルト線の上)。胴の断面より一回り外側
      const jacket = new THREE.Mesh(makeGarmentLoft([
        // W6: 肩の上の段(首の付け根へ絞る)。上端を水平に切った筒の肩が、箱の角に見えていた
        ...(vr1Build ? [{ y:HIP_Y + bodyH*1.04, hw:bodyR*0.80, hd:bodyR*0.74 }] : []),
        { y:HIP_Y + bodyH*0.97, hw:bodyR*1.20, hd:bodyR*0.95 },
        { y:HIP_Y + bodyH*0.70, hw:bodyR*1.10, hd:bodyR*1.02 },
        { y:HIP_Y + bodyH*0.42, hw:bodyR*1.08, hd:bodyR*1.02 },
      ]), clothMatFlat);
      jacket.castShadow = true; group.add(jacket);
    }

    // arms - shoulder and elbow pivots, with the pauldron on the shoulder
    // and the hand on the forearm, so both travel with the limb instead of
    // hanging in space while the arm rotates out from under them
    // グラフィック刷新: UpperArm(二の腕)をLatheGeometry(limbGeo/
    // LIMB_PROFILE.upper)からmakeCharacterUpperArm()(Loft、
    // 05-rendering-rig.js)へ置き換え。Shoulder側で適度な量感、Elbowへ
    // 向けて緩やかに絞るテーパーを、旋盤の円形断面の制約なしに表現している
    // (詳細はmakeCharacterUpperArm()側のコメント参照)。LIMB_PROFILE.upper/
    // limbGeo自体は削除していない。Forearmは今回変更しないため、foreGeoは
    // 従来通り
    // CHARACTER-VIS-001 T-2: 腕長は BUILD の絶対値(upperLen / foreLen)。
    // 配置は旧直値(上腕 0.32 / 前腕 0.30)と同じ比の式 ―― 旧値なら旧座標に一致する
    const UA = B.upperLen, FA = B.foreLen, HAND_Y = -(FA + 0.02);
    const upperGeo = vr2Body
      ? makeVr2BodyLoft('upperArm', {width:B.upper, depth:B.upper, height:UA})
      : makeCharacterUpperArm({width:B.upper, depth:B.upper, height:UA});
    // 同様にForearm(前腕)もmakeCharacterForearm()(Loft)へ置き換え。
    // UpperArm/Thigh/Calfとは違い、Elbow側からMidForearmまでほぼ太さを
    // 保ち、そこからWristへ向けてだけ緩やかに絞るシルエットにしている
    // (詳細はmakeCharacterForearm()側のコメント参照)。LIMB_PROFILE.forearm/
    // limbGeo自体は削除していない。Elbow飾り球・Vambrace・Hand(Wrist)は
    // 今回変更しないため、以降のコードは従来通り
    const foreGeo  = vr2Body
      ? makeVr2BodyLoft('forearm', {width:B.forearm, depth:B.forearm, height:FA})
      : makeCharacterForearm({width:B.forearm, depth:B.forearm, height:FA});
    const armL = new THREE.Group(), armR = new THREE.Group();
    const elbowL = new THREE.Group(), elbowR = new THREE.Group();
    const handL = new THREE.Mesh(new THREE.SphereGeometry(B.forearm*1.12,8,8), skinMat);
    const handR = new THREE.Mesh(new THREE.SphereGeometry(B.forearm*1.12,8,8), skinMat);
    handL.scale.set(1,1.12,0.82); handR.scale.set(1,1.12,0.82);
    const shoulderY = HIP_Y + bodyH*0.90;
    [[armL,elbowL,handL,-1],[armR,elbowR,handR,1]].forEach(([sh,el,hand,s])=>{
      sh.position.set(s*(bodyR+B.shoulderOut), shoulderY, 0);
      const upper = new THREE.Mesh(upperGeo, clothMat);
      upper.position.y = -UA/2; upper.castShadow = true;
      sh.add(upper);
      markBodyCore(upper);

      el.position.y = -UA;
      const fore = new THREE.Mesh(foreGeo, clothMat);
      fore.position.y = -FA/2; fore.castShadow = true;
      el.add(fore);
      // T-3: 上腕の下端(elbow)と前腕の上端(upperForearm)に揃える
      const elbowCapR = jointCapRadius(B.upper*UPPERARM_SECTION_RATIOS.elbow.widthMul,
                                       B.forearm*FOREARM_SECTION_RATIOS.upperForearm.widthMul);
      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(elbowCapR,8,6), clothMat);
      el.add(elbowCap);
      markBodyCore(fore, elbowCap, hand);
      // vambrace: a metal cuff banded around the forearm just above the
      // hand, lathed the same way as the pauldron - the forearm alone read
      // as a bare cloth sleeve with nothing marking it as armoured。
      // 盗賊は軽装のため省く
      /* CHARACTER-VIS-002 T-2(joint analysis J-4): 剣士・戦騎士は長袖のパーカーの袖口から籠手が出て
         手袋の縁のように見えていたので作らない(影の旅人・他職は今のまま) */
      const noVambrace = classDef.key === 'warrior' && classDef.charKey !== 'wanderer';
      if(!lightArmor && !noVambrace){
        const vambrace = new THREE.Mesh(limbGeo(CUFF_PROFILE, B.forearm*1.2, 0.11, 8), trimMatFlat);
        vambrace.position.y = -FA*0.9; vambrace.castShadow = true;
        el.add(vambrace);
      }
      hand.position.y = HAND_Y; hand.castShadow = true;
      el.add(hand);
      if(vr2Body){
        /* VR-2a(AD-16): 手のひら + 3 本の指 + 親指を 1 つのメッシュ(握りの手)へ。大きさ・位置・向きは今の部品と同じ
           (手のひらの楕円・指の位置と角度をジオメトリへ焼き込む)。指のカプセルは段を減らす(遠目で指は見えない) */
        const parts = [];
        const palm = new THREE.SphereGeometry(B.forearm*1.12, 8, 7);
        palm.scale(1, 1.12, 0.82); parts.push(palm);
        const fg = () => new THREE.CapsuleGeometry(B.forearm*0.16, B.forearm*0.42, 2, 5);
        const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
        const bake = (geo, pos, rot, sc) => {
          _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
          _m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), _q, new THREE.Vector3(sc, sc, sc));
          geo.applyMatrix4(_m); return geo;
        };
        [-0.6, 0, 0.6].forEach(fxMul => parts.push(bake(fg(),
          [fxMul*B.forearm, -B.forearm*0.55, B.forearm*0.35], [-Math.PI*0.42, 0, 0], 1)));
        parts.push(bake(fg(), [s*B.forearm*0.85, -B.forearm*0.15, B.forearm*0.15], [-Math.PI*0.18, 0, s*Math.PI*0.32], 0.85));
        const handGeo = weldGeometries(parts);   // 法線は各部品のまま(焼き込みで変換済み)
        handGeo.userData.vr2Hand = true;
        hand.geometry.dispose();
        hand.geometry = handGeo;
        hand.scale.set(1, 1, 1);
      }
      // fingers: a bare scaled sphere read as a mitten from any distance
      // closer than the previous armor pass's camera - three short fingers
      // plus a thumb, angled to close around a grip, is enough to break
      // that read without the cost of a fully articulated hand
      const fingerGeo = new THREE.CapsuleGeometry(B.forearm*0.16, B.forearm*0.42, 3, 5);
      /* CHARACTER-VIS-001 T-7(S-7、Human Decision): 指の左右位置は手の大きさ
         (B.forearm)に比例させる。旧 ±0.16 の絶対値は T-2 で手を細くした後も
         そのままで、外側の2本が手の球(半径 forearm×1.12)から離れて浮いていた */
      if(!vr2Body) [-0.6, 0, 0.6].forEach(fxMul=>{
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        finger.position.set(fxMul*B.forearm, HAND_Y - B.forearm*0.55, B.forearm*0.35);
        finger.rotation.x = -Math.PI*0.42;
        finger.castShadow = true;
        el.add(finger);
        markBodyCore(finger);
      });
      if(!vr2Body){
        const thumb = new THREE.Mesh(fingerGeo, skinMat);
        thumb.scale.setScalar(0.85);
        thumb.position.set(s*B.forearm*0.85, HAND_Y - B.forearm*0.15, B.forearm*0.15);
        thumb.rotation.set(-Math.PI*0.18, 0, s*Math.PI*0.32);
        thumb.castShadow = true;
        el.add(thumb);
        markBodyCore(thumb);
      }
      sh.add(el);

      // lathed hex-cut dome instead of a squashed sphere - see
      // PAULDRON_PROFILE's comment for why the low segment count is
      // deliberate (a hard "armor plate" read, not a soft one)
      // 盗賊は軽装のため肩当ても一回り小さく(#39系)
      // CHARACTER-VIS-001 T-3 Step 2(DEC-T3-5): 全職共通の係数で少し縮小。
      // 細い体に対して肩の塊が大きすぎないよう、肩の繋ぎ目を覆う大きさへ。
      // 旧: 半径 upper×1.52 / 高さ upper×2.1。盗賊の 0.6 倍は維持
      const pauldronScale = lightArmor ? 0.6 : 1.0;
      const pauldron = new THREE.Mesh(
        limbGeo(PAULDRON_PROFILE, B.upper*1.30*pauldronScale, B.upper*1.80*pauldronScale, vr1Build ? 12 : 6), trimMatFlat);   // W6: 8 職は丸い肩当て
      pauldron.position.y = -0.02;
      pauldron.castShadow = true;
      sh.add(pauldron);
      // グラフィック刷新(戦騎士): 素の丸い肩当てを転身時に隠して、より
      // 大きい低ポリの肩鎧(Wedge)に差し替えられるよう参照を残しておく
      if(s < 0) playerMixerParts.pauldronL = pauldron; else playerMixerParts.pauldronR = pauldron;
    });
    group.add(armL, armR);
    playerMixerParts.armR = armR;
    playerMixerParts.armL = armL;
    playerMixerParts.elbowL = elbowL;
    playerMixerParts.elbowR = elbowR;
    playerMixerParts.handL = handL;
    playerMixerParts.handR = handR;

    /* Phase 10 Priority 1-B: Mage/Archmageの長い袖(sleeve)。旧実装は
       group直下の固定座標に置かれ、腕の実際の回転(STANCE.mage)に一切
       追従しなかった(詳細は上のclassDef.key==='mage'ブロック側の
       コメント参照)。ここでは肩ピボット(armL/armR、'候補2'のシルエット:
       Shoulder Pivotの直接の子としてUpper Armと並列に置く ―― Forearm/
       Elbowの階層は変更しない)の子にし、Upper Armと全く同じローカル
       位置(y=-0.16)へ揃える。これにより肩の回転(shL/shR)には完全に
       追従し、肘の折り畳み(elL/elR)までは追従しない(候補1ほど厳密では
       ない)が、既存のElbow/Forearm階層には一切手を入れずに済み、
       実機QAで「腕からいきなり手だけが生えて見える」問題を十分に解消
       できることを確認した(詳細はVisual QA参照)。Geometry
       (CylinderGeometry、半径0.1→0.21、長さ0.4)自体は変更していない。
       X位置は肩ピボット自身が既に左右オフセット済みのローカル座標系の
       ため0(Upper Armと同じ)にしている。 */
    /* T-4 弓師パイロット: 短丈上着の袖。肩ピボットの子(魔法使いの袖と同じ
       付け方)で、Pauldron(T-3、不変)の下から上腕の中ほどまで。
       肘から先は付けない(前腕の動きと干渉しないため) */
    if(classDef.key === 'archer'){
      [armL, armR].forEach(sh=>{
        const sleeve = new THREE.Mesh(makeGarmentLoft([
          { y:-0.04,              hw:B.upper*1.45, hd:B.upper*1.40 },
          { y:-B.upperLen*0.35,   hw:B.upper*1.55, hd:B.upper*1.48 },
          { y:-B.upperLen*0.62,   hw:B.upper*1.50, hd:B.upper*1.44 },
        ], {closedTop:true}), subMatFlat);   // T-5: 袖は role sub
        sleeve.castShadow = true;
        sh.add(sleeve);
      });
    }
    /* T-4 剣士(参考画像の現代風リメイク): パーカーの長袖。上腕は肩ピボット、
       前腕は肘ピボットの子(肘で曲がる)。肩当て(T-3、不変)を上から覆う。
       戦騎士への転身で隠す対象に入れる(上位職は Step 6) */
    if(classDef.key === 'warrior' && playerMixerParts.warriorBaseDecor){
      // パーカー(影の旅人はコート)と同じ role main
      const sleeveMat = clothMat;
      [[armL, elbowL], [armR, elbowR]].forEach(([sh, el])=>{
        const upperSleeve = new THREE.Mesh(makeGarmentLoft([
          { y:0.05,      hw:B.upper*1.55, hd:B.upper*1.50 },
          { y:-UA*0.50,  hw:B.upper*1.62, hd:B.upper*1.55 },
          { y:-UA,       hw:B.upper*1.52, hd:B.upper*1.46 },
        ], {closedTop:true}), sleeveMat);
        upperSleeve.castShadow = true; sh.add(upperSleeve);
        const lowerSleeve = new THREE.Mesh(makeGarmentLoft([
          { y:0,         hw:B.forearm*1.75, hd:B.forearm*1.70 },
          { y:-FA*0.50,  hw:B.forearm*1.70, hd:B.forearm*1.65 },
          { y:-FA*0.80,  hw:B.forearm*1.55, hd:B.forearm*1.50 },
        ], {closedTop:true}), sleeveMat);
        lowerSleeve.castShadow = true; el.add(lowerSleeve);
        playerMixerParts.warriorBaseDecor.push(upperSleeve, lowerSleeve);
      });
    }
    /* T-4 盗賊 A(Human Decision: 修正イメージ): パーカーの長袖。上腕は肩
       ピボット、前腕は肘ピボットの子(肘で曲がる)。手首の少し上で止める。
       Material はフード・胴と同じパーカー部の既存インスタンス(色は T-5) */
    if(classDef.key === 'rogue'){
      const hoodieMat = clothAcc;
      [[armL, elbowL], [armR, elbowR]].forEach(([sh, el])=>{
        const upperSleeve = new THREE.Mesh(makeGarmentLoft([
          { y:-0.03,     hw:B.upper*1.55, hd:B.upper*1.50 },
          { y:-UA*0.50,  hw:B.upper*1.60, hd:B.upper*1.55 },
          { y:-UA,       hw:B.upper*1.50, hd:B.upper*1.45 },
        ], {closedTop:true}), hoodieMat);
        upperSleeve.castShadow = true; sh.add(upperSleeve);
        const lowerSleeve = new THREE.Mesh(makeGarmentLoft([
          { y:0,         hw:B.forearm*1.70, hd:B.forearm*1.65 },
          { y:-FA*0.50,  hw:B.forearm*1.65, hd:B.forearm*1.60 },
          { y:-FA*0.82,  hw:B.forearm*1.40, hd:B.forearm*1.35 },
        ], {closedTop:true}), hoodieMat);
        lowerSleeve.castShadow = true; el.add(lowerSleeve);
      });
    }
    if(classDef.key === 'mage'){
      [armL, armR].forEach(sh=>{
        /* W6: 8 職(vr1Build)は、肩から袖口へなだらかに広がるベル形の袖。袖口は厚みを持って内側へ折り返す
           (円錐の筒の縁が紙のように薄く見えていた)。大きさ・位置(半径 0.1 → 0.21、長さ 0.4)は同じ */
        const sleeveGeo = vr1Build
          ? new THREE.LatheGeometry([
              [0.180, -0.185], [0.198, -0.204], [0.212, -0.198], [0.204, -0.175], [0.172, -0.085],
              [0.140, 0.020], [0.114, 0.120], [0.100, 0.200], [0.060, 0.214], [0.000, 0.218],   // 肩の上は閉じる(背面から袖の中の暗い穴が見えていた)
            ].map(([r, y]) => new THREE.Vector2(r, y)), 16)
          : new THREE.CylinderGeometry(0.1,0.21,0.4,10);
        const sleeve = new THREE.Mesh(sleeveGeo, clothMat);
        sleeve.position.set(0, -0.16, 0);
        sleeve.castShadow = true;
        sh.add(sleeve);
      });
    }

    // class stance, straight out of the choreography table
    // (rigKeyOf: 影の旅人は自分の構え。4 人は classDef.key のまま。05-rendering-rig.js)
    const rigKey = rigKeyOf(classDef);
    {
      const s0 = activeStance(rigKey, state.usingAltWeapon);
      armL.rotation.set(s0.shL[0], s0.shL[1], s0.shL[2]);
      armR.rotation.set(s0.shR[0], s0.shR[1], s0.shR[2]);
      elbowL.rotation.x = s0.elL;
      elbowR.rotation.x = s0.elR;
    }

    // weapon / focus item, attached to right arm
    const activeWeaponKey = weaponDefFor(classDef.key, state.usingAltWeapon).key;
    const equippedWeapon = state.equipped && state.equipped.weapon;
    /* 影の旅人は武器を一切持たない(DEC-034)。リグの仕組み(握り・抜刀の状態)が
       武器の枠を前提にしているので、何も描かない空の枠を入れる(17-wanderer-style.js) */
    const weapon = rigKey === 'wanderer'
      ? buildWandererEmptyWeapon()
      : buildWeaponMesh(activeWeaponKey, classDef, bodyR, bodyH, HIP_Y, equippedWeapon && equippedWeapon.specialId);
    // Sit the weapon where the hands actually ended up, rather than at a
    // hard-coded offset that goes stale the moment the rig is retuned.
    group.updateMatrixWorld(true);
    const _hL = new THREE.Vector3(), _hR = new THREE.Vector3();
    handL.getWorldPosition(_hL); handR.getWorldPosition(_hR);
    // The resting stance and the weapon's resting orientation both come from
    // STANCE, which is also the first and last keyframe of every clip - so a
    // move can never end anywhere but back in the character's guard.
    const st = activeStance(rigKey, state.usingAltWeapon);
    const go = GRIP_OFFSET[rigKey] || [0,0,0];
    const gripOff = new THREE.Vector3(go[0], go[1], go[2]);
    const gripHand = st.grip === 'L' ? handL : handR;
    aimWeapon(weapon, st.wep);
    // seed the position from the hand; updateGrip() re-derives it every frame
    const _seed = new THREE.Vector3();
    if(st.grip === 'BOTH'){
      _seed.copy(_hL).add(_hR).multiplyScalar(0.5);
    } else {
      _seed.copy(st.grip === 'L' ? _hL : _hR);
    }
    weapon.position.copy(_seed).add(gripOff);

    // a marker at the business end, used to line up effects and to let the
    // rig tests measure where a blade actually travels during a swing
    const tipNode = new THREE.Object3D();
    tipNode.position.y = st.tip || 0.4;
    weapon.add(tipNode);
    playerMixerParts.weaponTip = tipNode;

    weapon.traverse(child => { if(child.isMesh) child.castShadow = true; });
    group.add(weapon);

    // 二刀流/両手斧のオフハンド(#39系): 主武器と同じ手順(手の位置から
    // 座標を出し、GRIP_OFFSETを左右反転して適用)で、逆の手を基準に
    // 配置する。updateGrip()が毎フレーム位置だけ追従させ続けるが、
    // コンボの振り自体には追従しない(主武器のようにアニメーションで
    // 直接動かされることはない)割り切りとした ―― 待機姿勢で「二刀流に
    // 見える」ことを優先している
    if(playerMixerParts.offhandGeo){
      const offG = playerMixerParts.offhandGeo;
      const offHand = st.grip === 'L' ? handR : handL;
      const offGripOff = new THREE.Vector3(-go[0], go[1], go[2]);
      aimWeapon(offG, st.wepL || st.wep);   // P3R: 盗賊の構えは左の短剣の向き(wepL)を持つ
      offG.position.copy(offHand === handL ? _hL : _hR).add(offGripOff);
      offG.traverse(c=>{ if(c.isMesh) c.castShadow = true; });
      group.add(offG);
      playerMixerParts.offhandWeapon = offG;
      playerMixerParts.offhandGripHand = offHand;
      playerMixerParts.offhandGripOff = offGripOff;
      playerMixerParts.offhandAimedWep = st.wepL ? st.wepL.slice() : null;   // P3R: 収納の補間の起点
    } else {
      playerMixerParts.offhandWeapon = null;
      playerMixerParts.offhandGripHand = null;
      playerMixerParts.offhandGripOff = null;
      playerMixerParts.offhandAimedWep = null;
    }

    /* Everything above the belt moves onto a waist pivot, so the torso can
       counter-rotate against the stride instead of the whole body turning as
       one rigid post. The legs, the pelvis and the footing ring stay on the
       root, where they belong. */
    const waist = new THREE.Group();
    waist.position.y = HIP_Y;
    group.children.slice().forEach(ch=>{
      if(ch===legL || ch===legR || ch===pelvis) return;
      ch.position.y -= HIP_Y;
      waist.add(ch);
    });
    group.add(waist);
    playerMixerParts.waist = waist;

    /* =====================================================
       LOOK RIG ―― 頭ピボットと目ピボット(core/look-rig.js)

       目(白目/瞳/ハイライト)は今まで head と兄弟のメッシュとして直に
       置かれていたため、「どこを見ているか」を表現する手段が一切無かった
       (顔の正面を示す固定の飾りでしかなかった)。ここで2段のピボットを
       作り、頭と目をそれぞれ独立して回せるようにする:

         waist
          └ headLookPivot   … 頭の回転。頭+髪+その職の被り物ごと回る
              ├ head / hair / bangs / sideHair / backHair / headwear
              └ eyePivot    … 目だけの回転(頭の中でさらに動く)
                  └ sclera / pupil / highlight ×2

       ピボットの原点は頭の中心(waist基準で bodyH + headGap)。これは
       戦騎士の昇格処理(applyJobPromotionVisual)が頭部縮小のために
       作っていた headPivot とまったく同じ位置なので、あちらはこの
       ピボットへ scale を掛けるだけになり、付け替えの往復が消える。

       目ピボットは頭ピボットと同じ原点に置く(オフセット0)。目は頭の
       中心から前方へ張り出しているので、頭の中心を軸に回すと「眼球が
       眼窩の中で回る」のに近い弧を描く ―― 目だけを目自身の位置で回すと
       その場で自転するだけで、視線の向きとして読めない。
    ===================================================== */
    const headLookPivot = new THREE.Group();
    headLookPivot.position.set(0, bodyH + B.headGap, 0);   // = head.position.y(waist基準)
    waist.add(headLookPivot);
    const eyePivot = new THREE.Group();
    headLookPivot.add(eyePivot);
    [head, hair, ...bangMeshes, ...sideHairMeshes, ...backHairMeshes, ...headwearMeshes]
      .forEach(m=>{
        if(!m || m.parent !== waist) return;
        m.position.sub(headLookPivot.position);
        headLookPivot.add(m);
      });
    faceMeshes.forEach(m=>{
      if(!m || m.parent !== waist) return;
      m.position.sub(headLookPivot.position);   // eyePivot は headLookPivot と同原点
      eyePivot.add(m);
    });
    playerMixerParts.headLookPivot = headLookPivot;
    playerMixerParts.eyePivot = eyePivot;

    /* 頭部一式の参照(戦騎士昇格時の縮小・目隠しが使う)。目6枚のかわりに
       eyePivot を1つ入れてある ―― Group の visible=false は子ごと隠すので、
       headGroupParts.slice(2)(髪飾りと目を隠す処理)の意味は変わらない。
       盗賊のマスク処理は faceMeshes を直接参照しているのでそちらも不変 */
    playerMixerParts.headGroupParts =
      [head, hair, ...bangMeshes, ...sideHairMeshes, ...backHairMeshes, eyePivot];
    playerMixerParts.bangMeshes = bangMeshes;
    playerMixerParts.sideHairMeshes = sideHairMeshes;
    playerMixerParts.backHairMeshes = backHairMeshes;
    // the reparent shifted everything down by the waist height; the grip
    // offset is a difference of two points, so it survives unchanged

    /* CHARACTER-VIS-001 T-4(影の旅人は素手)→ WANDERER-RENEWAL-002(DEC-034): 大剣を
       隠すのをやめ、武器の枠そのものを空にした(上の buildWandererEmptyWeapon)。
       攻撃の見た目は地面から出る影の手(17-wanderer-style.js) */
    playerMixerParts.weapon = weapon;
    playerMixerParts.gripHand = gripHand;
    playerMixerParts.gripHandB = st.grip === 'BOTH' ? handL : null;
    playerMixerParts.gripOff = gripOff;
    playerMixerParts.gripSide = st.grip;
    playerMixerParts.aimWorld = !!st.aimWorld;
    playerMixerParts.armSwing = st.armSwing;
    playerMixerParts.handSide = st.grip;
    playerMixerParts.weaponBasePos = weapon.position.clone();
    playerMixerParts.weaponBaseRot = weapon.rotation.clone();
    /* 武器収納(core/weapon-state.js + WEAPON_SOCKET)。ソケットを持たない
       職(杖)は null のままで、updateGrip() は握り手だけを見る。
       weaponAimedWep は構え ↔ 収納の向きを混ぜる起点で、最初のフレームで
       applyPose がまだ走っていなくても updateGrip が使えるよう種を入れる */
    playerMixerParts.weaponSockets = state.usingAltWeapon
      ? null : weaponSocketFor(rigKey, state.job);
    playerMixerParts.weaponAimedWep = st.wep ? st.wep.slice() : null;
    playerMixerParts.armLBase = armL.rotation.clone();
    playerMixerParts.armRBase = armR.rotation.clone();
    playerMixerParts.elbowLBase = elbowL.rotation.clone();
    playerMixerParts.elbowRBase = elbowR.rotation.clone();

    // shadow-catcher friendly small base ring (visual footing indicator)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35,0.42,20), new THREE.MeshBasicMaterial({color:classDef.trim, transparent:true, opacity:0.5, side:THREE.DoubleSide}));
    ring.rotation.x = -Math.PI/2;
    ring.position.y = 0.16;   // local to the player group, so this is correct as-is
    group.add(ring);
    playerMixerParts.ring = ring;

    // The footing ring is a flat decal on the floor; an inverted hull around
    // it would just be a dark disc.
    if(playerMixerParts.ring) playerMixerParts.ring.userData.noOutline = true;
    // always: 常時アウトライン(2026-08-31指示、addOutlineのコメント参照)。
    // 魔法使い1体で試作・検証した結果、パーツ数が多くても線がうるさく
    // ならず、参考画像に近い「線画+ベタ塗り」の質感が得られたため、
    // プレイヤー全クラスへ展開した(敵・ボスは別途指示があるまで従来通り
    // ドットモード時のみ)
    /* T-5: 役割別 Material(P-D3)を公開し、配色表の行で全 role を上書きする。
       転身・解除でも同じ関数を呼ぶので、結果は行のキーだけで決まる(HDR-T5-10) */
    playerMixerParts.roleMats = {
      main:clothMat, mainFlat:clothMatFlat, sub:subMat, subFlat:subMatFlat,
      accent:clothAcc, layer:layerMat, hat:hatMat,
      trim:trimMat, trimFlat:trimMatFlat, belt:beltMat, boot:bootMat,
    };
    if(vr1Build){
      // VR-1: 肌・髪も役割に入れる(質感の表で書き、武器の差し替え・転身の解除で破棄しない)
      playerMixerParts.roleMats.skin = skinMat;
      playerMixerParts.roleMats.hair = hairMat;
      const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
      Object.values(playerMixerParts.roleMats).forEach(m => attachCharacterShading(m, v3));
    }
    playerMixerParts.vr1Build = vr1Build;
    playerMixerParts.basePaletteKey = palKey;
    applyPlayerPalette(playerMixerParts, palKey);
    // E-1 = A(DEC-048): 剣士の系列は明るい縁取りの線を付けず、細い暗色の線だけ。後から足す武器・装飾も同じ
    playerMixerParts.outlineOpts = vr1Build ? {always:true, rim:false, dark:'player'} : {always:true};
    addOutline(group, playerMixerParts.outlineOpts);
    addXrayShell(group);   // visible through walls/terrain when they occlude the player

    group.position.set(0,0,4);
    group.castShadow = true;
    scene.add(group);
    return group;
  }

  /* CHARACTER-VIS-001 T-5: 配色表(player-palette.js)の行 key を、プレイヤーの
     役割別 Material(P.roleMats)すべてへ書き込む。差分ではなく全 role の上書き
     なので、呼ぶ前にどの職の色だったかに依存しない(転身・解除で前の職の色が
     残らない、HDR-T5-10)。leather / metal の色はテクスチャに焼き込まれている
     (.color では変わらない)ため、map を同じ作り方(textures.js のキャッシュ)で
     差し替え、bump も付け直す */
  /* VR-1: 金属の映り込み。空(上)・地平・地面(下)の 3 段の中立な灰色のグラデーションを 1 回だけ作る。
     色と明るさは場面の半球光の空の色で染める(character-shading.js の envTint)ので、夜に金属だけが
     光らない。場面の environment には入れない(プレイヤーの金属の Material だけが参照する) */
  let _charEnvMap = null;
  function characterEnvMap(){
    if(_charEnvMap || !renderer) return _charEnvMap;
    const c = document.createElement('canvas'); c.width = 64; c.height = 32;
    const cx = c.getContext('2d');
    const g = cx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0.00, '#d8dce2'); g.addColorStop(0.42, '#9aa0a8');
    g.addColorStop(0.50, '#c8c4bc'); g.addColorStop(0.58, '#55524e'); g.addColorStop(1.00, '#2a2826');
    cx.fillStyle = g; cx.fillRect(0, 0, 64, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer);
    _charEnvMap = pm.fromEquirectangular(tex).texture;
    pm.dispose(); tex.dispose();
    return _charEnvMap;
  }

  /* VR-1: 素材の質感の表(PLAYER_FINISH_VR1)で役割の Material を書く。色は配色表の値(テクスチャの色)のまま */
  /* srgb: 従来は無地の色だった Material(帽子・ゲイター・ブーツ・レイヤー)は、テクスチャの色を sRGB として
     読み、無地の時と同じ色の見え方に保つ。従来から革・金属のテクスチャだった Material(パーカー・パンツ・
     ベルト・金属)は従来と同じ読み方(承認済みの配色の見え方を変えない) */
  function vr1TexFor(kind, hex, rep, srgb){
    const h = hexStr(hex);
    if(kind === 'cloth') return makeClothTexture(h, rep, rep, {srgb});
    if(kind === 'fur') return makeFurTexture(h, rep, rep, {srgb});
    if(kind === 'leather') return makeLeatherTexture(h, rep, rep, {srgb});
    if(kind === 'metal') return makeMetalTexture(h, rep, 1);
    return null;
  }
  function vr1SetMaterial(mat, hex, finishKey){
    if(!mat) return;
    const F = PLAYER_FINISH_VR1[finishKey];
    if(mat.userData.vr1Srgb === undefined){
      mat.userData.vr1Srgb = !mat.map;   // 最初に書く時の、従来の状態
      // 従来の map・bump を覚えておき、戦騎士(従来の行)へ戻る時にそのまま戻す(列挙しない: 複製・JSON に入れない)
      Object.defineProperty(mat.userData, 'vr1Legacy', { value: { map: mat.map, bumpMap: mat.bumpMap, bumpScale: mat.bumpScale,
        envMap: mat.envMap, envMapIntensity: mat.envMapIntensity, roughness: mat.roughness, metalness: mat.metalness,
        emissive: mat.emissive ? mat.emissive.clone() : null, color: mat.color.clone() }, enumerable: false, configurable: true });
    }
    if(F.tex){
      mat.map = vr1TexFor(F.tex, hex, F.rep, mat.userData.vr1Srgb);
      mat.color.setHex(0xffffff);
      mat.bumpMap = null; applyBump(mat, F.bump);
    } else {
      mat.map = null; mat.bumpMap = null;
      if(hex != null) mat.color.setHex(hex);
    }
    if(F.minLight){
      const hsl = {}; mat.color.getHSL(hsl, THREE.SRGBColorSpace);
      if(hsl.l < F.minLight) mat.color.setHSL(hsl.h, Math.min(hsl.s, 0.45), F.minLight, THREE.SRGBColorSpace);
    }
    mat.roughness = F.roughness; mat.metalness = F.metalness;
    if(mat.emissive) mat.emissive.setHex(0x000000);
    mat.envMap = F.envMapIntensity ? characterEnvMap() : null;
    if(F.envMapIntensity) mat.envMapIntensity = F.envMapIntensity;
    setCharacterShading(mat, F.shade);
    if(hex != null) mat.userData.paletteHex = hex;
    mat.userData.vr1Finish = finishKey;
    mat.needsUpdate = true;
  }
  // VR-1 の行から従来の行へ戻る時(剣士 → 戦騎士の転身)、VR-1 が付けたものを外す。値は従来の setter が書き直す
  function vr1Reset(mat, legacy){
    if(!mat || !mat.userData.vr1Finish) return;
    setCharacterShading(mat, 'none');
    const L = mat.userData.vr1Legacy;
    if(L){
      mat.map = L.map; mat.bumpMap = L.bumpMap; mat.bumpScale = L.bumpScale; mat.envMap = L.envMap;
      mat.envMapIntensity = L.envMapIntensity; mat.roughness = L.roughness; mat.metalness = L.metalness;
      if(L.emissive && mat.emissive) mat.emissive.copy(L.emissive);
      mat.color.copy(L.color);   // 色は従来の setter が配色表の値で書き直す(肌・髪は作成時の色)
    } else { mat.map = null; mat.bumpMap = null; mat.envMap = null; }
    if(legacy) Object.assign(mat, legacy);
    delete mat.userData.vr1Finish;
    mat.needsUpdate = true;
  }

  function applyPlayerPalette(P, key){
    const R = P && P.roleMats;
    const pal = resolvePalette(key);
    if(!R || !pal) return;
    if(isVr1PaletteKey(key) && R.main && R.main.userData.csUniforms){
      const RF = vr1RoleFinish(key);   // 職ごとの role → 素材(player-palette.js VR1_ROLE_FINISH)
      vr1SetMaterial(R.main, pal.main, RF.main); vr1SetMaterial(R.mainFlat, pal.main, RF.main);
      vr1SetMaterial(R.sub, pal.sub, RF.sub);   vr1SetMaterial(R.subFlat, pal.sub, RF.sub);
      vr1SetMaterial(R.layer, pal.layer, RF.layer);
      vr1SetMaterial(R.accent, pal.accent, RF.accent);
      vr1SetMaterial(R.hat, pal.hat, RF.hat);
      vr1SetMaterial(R.trim, pal.trim, RF.trim); vr1SetMaterial(R.trimFlat, pal.trim, RF.trim);
      vr1SetMaterial(R.belt, pal.trim, RF.belt);        // ベルトは革(色は従来どおり trim の色。素材だけ金属 → 革)
      vr1SetMaterial(R.boot, pal.boot, RF.boot);
      vr1SetMaterial(R.skin, null, 'skin');             // 肌の色は職ごとの SKIN_COLOR のまま
      vr1SetMaterial(R.hair, null, 'hair');             // 髪の色は CLASSES の hairColor のまま
      P.paletteKey = key;
      return;
    }
    [R.main, R.mainFlat, R.sub, R.subFlat, R.layer, R.accent, R.hat, R.trim, R.trimFlat, R.belt, R.boot].forEach(m => vr1Reset(m));
    vr1Reset(R.skin);   // 作成時の値(vr1Legacy)へ戻る
    vr1Reset(R.hair);
    const setLeather = (mat, hex)=>{
      if(!mat) return;
      mat.map = makeLeatherTexture(hexStr(hex), 2, 2);
      mat.color.setHex(0xffffff);
      applyBump(mat);
      Object.assign(mat, PLAYER_FINISH.cloth);
      mat.userData.paletteHex = hex;
    };
    const setMetal = (mat, hex)=>{
      if(!mat) return;
      mat.map = makeMetalTexture(hexStr(hex), 3, 1);
      mat.color.setHex(0xffffff);
      applyBump(mat);
      Object.assign(mat, PLAYER_FINISH.trim);
      mat.emissive.setHex(hex);
      mat.userData.paletteHex = hex;
    };
    const setPlain = (mat, hex, finish)=>{
      if(!mat) return;
      mat.color.setHex(hex);
      Object.assign(mat, finish);
      mat.userData.paletteHex = hex;
    };
    setLeather(R.main, pal.main); setLeather(R.mainFlat, pal.main);
    setLeather(R.sub, pal.sub);   setLeather(R.subFlat, pal.sub);
    setPlain(R.accent, pal.accent, PLAYER_FINISH.accent);
    setPlain(R.layer, pal.layer, PLAYER_FINISH.layer);
    setPlain(R.hat, pal.hat, PLAYER_FINISH.hat);
    setMetal(R.trim, pal.trim); setMetal(R.trimFlat, pal.trim); setMetal(R.belt, pal.trim);
    setPlain(R.boot, pal.boot, PLAYER_FINISH.boot);
    P.paletteKey = key;
  }

  /* CHARACTER-VIS-001 T-7(S-5): 武器・上位職の装飾を外すときの破棄。輪郭線・X 線の
     シェル(userData.isOutline / isXray)は元メッシュと geometry を共有し、Material は
     全メッシュ共有(outlineMats() / xrayMat())なので破棄しない。本体の役割別
     Material(P.roleMats)も本体が使い続けるので破棄しない */
  function disposePlayerPartTree(root, P){
    const keep = new Set(Object.values((P && P.roleMats) || {}));
    root.traverse(c=>{
      if(!c.isMesh || c.userData.isOutline || c.userData.isXray) return;
      if(c.geometry) c.geometry.dispose();
      if(c.userData.xrayGeometry) c.userData.xrayGeometry.dispose();   // DEC-039 の頭の壁越しの影の粗い形
      if(c.material && !keep.has(c.material)) c.material.dispose();
    });
  }

  /* CHARACTER-VIS-001 T-7(S-3 / S-4): buildPlayer() の後から足す武器・上位職の装飾にも、
     本体と同じ既存の輪郭線(addOutline、常時表示)と X 線シェル(addXrayShell)を付ける。
     buildPlayer() 末尾の1回の付与では、後から足したメッシュに線が付かなかった。
     方式・Material は既存のまま(呼び出し箇所を増やすだけ)。
     対象外(P-D4): userData.noOutline の付いたメッシュ(魔法エフェクト系)と、
     skip(n) が true を返すメッシュ(特殊武器のオーラ等)。同じメッシュに二重に
     付けないよう、1回の呼び出しの中で処理済みを覚える */
  function addPartOutlines(roots, skip){
    const doneO = new Set(), doneX = new Set();
    const pick = done => n => {
      if(done.has(n) || (skip && skip(n))) return false;
      done.add(n); return true;
    };
    roots.forEach(r=>{
      if(!r) return;
      addOutline(r, Object.assign({}, playerMixerParts.outlineOpts || {always:true}, {filter:pick(doneO)}));
      addXrayShell(r, {filter:pick(doneX)});
    });
  }

  /* 腕の基準(armLBase / armRBase / elbowLBase / elbowRBase)を、今の職の構えから作り直す
     (CHARACTER-POSE-001 P3R)。buildPlayer は組み立ての時の構えから作るが、ゲーム中の転身では
     組み立て直さないので、構えの値が基本職と上位職で違う剣士・盗賊はここで合わせる。
     基準はいつも主武器の構え(activeStance(..., false, job))から作る ―― buildPlayer も主武器の構えから
     作る(呼ぶ前に usingAltWeapon を false にしている)ので、サブ武器を持ったまま転身して後で主武器に
     戻した場合も、上位職の基準(P3R の前の値)になる。サブ武器の持ち替えで作り直さないのは従来どおり */
  function resetArmBasesFromStance(){
    const P = playerMixerParts;
    if(!P || !P.armLBase || !P.armRBase || !P.elbowLBase || !P.elbowRBase || !state.classDef) return;
    const st = activeStance(rigKeyOf(state.classDef), false, state.job);
    if(!st || !st.shL || !st.shR) return;
    P.armLBase.set(st.shL[0], st.shL[1], st.shL[2]);
    P.armRBase.set(st.shR[0], st.shR[1], st.shR[2]);
    P.elbowLBase.x = st.elL; P.elbowRBase.x = st.elR;
  }

  /* 装備欄で武器種を持ち替えた時、プレイヤーの手元の見た目を差し替える。
     buildPlayer() で作った腕・waist などのリグはそのまま使い回し、
     武器メッシュだけを buildWeaponMesh() で作り直して同じ握り位置に
     据え直す。ダンジョン中は装備欄そのものを開けない(酒場限定)ため、
     戦闘中にこれが呼ばれることはない。 */
  function swapPlayerWeaponVisual(){
    const P = playerMixerParts;
    if(!player || !P.weapon || !P.waist || !P.handL || !P.handR) return;
    const old = P.weapon;
    P.waist.remove(old);
    disposePlayerPartTree(old, P);
    // 弓系の参照は一旦クリアしておく(次の武器が弓系でなければ古い参照を残さない)
    P.bowString = null; P.bowSegs = null; P.nockArrow = null; P.bowLimbX = 0; P.bowLimbZ = 0;
    // 二刀流/両手斧のオフハンド(#39系)も、次の武器が二刀流でなければ
    // 古い対が残ったままにならないよう先に外す
    if(P.offhandWeapon){
      P.waist.remove(P.offhandWeapon);
      disposePlayerPartTree(P.offhandWeapon, P);
      P.offhandWeapon = null;
    }

    const classDef = state.classDef;
    const B = P.build;
    const bodyH = B.height, HIP_Y = B.hipY, bodyR = B.chest;
    // T-7(S-6): 武器の Material(装飾の trim 色を含む)は buildWeaponMesh() が生成時と同じ規則で作る
    const weaponKey = weaponDefFor(classDef.key, state.usingAltWeapon).key;
    const equippedWeapon = state.equipped && state.equipped.weapon;
    const rigKey = rigKeyOf(classDef);
    const weapon = rigKey === 'wanderer'
      ? buildWandererEmptyWeapon()   // 影の旅人は持ち替えても武器を持たない(DEC-034)
      : buildWeaponMesh(weaponKey, classDef, bodyR, bodyH, HIP_Y, equippedWeapon && equippedWeapon.specialId);

    const st = activeStance(rigKey, state.usingAltWeapon);
    // 武器の向きだけでなく、腕そのものの構え(肩・肘の角度)も持ち替え先の
    // 型に更新する。これを忘れると「新しい武器を古い構えのまま握る」
    // 違和感が残ってしまう。手の位置をサンプリングする前に必ず適用する
    if(P.armL && P.armR && P.elbowL && P.elbowR){
      P.armL.rotation.set(st.shL[0], st.shL[1], st.shL[2]);
      P.armR.rotation.set(st.shR[0], st.shR[1], st.shR[2]);
      P.elbowL.rotation.x = st.elL;
      P.elbowR.rotation.x = st.elR;
    }
    P.aimWorld = !!st.aimWorld;
    P.armSwing = st.armSwing;
    player.updateMatrixWorld(true);
    const _hL = new THREE.Vector3(), _hR = new THREE.Vector3();
    P.handL.getWorldPosition(_hL); P.handR.getWorldPosition(_hR);
    const go = GRIP_OFFSET[rigKey] || [0,0,0];
    const gripOff = new THREE.Vector3(go[0], go[1], go[2]);
    aimWeapon(weapon, st.wep);
    const _seed = new THREE.Vector3();
    if(st.grip === 'BOTH') _seed.copy(_hL).add(_hR).multiplyScalar(0.5);
    else _seed.copy(st.grip === 'L' ? _hL : _hR);
    weapon.position.copy(_seed).add(gripOff);
    weapon.position.y -= HIP_Y;   // waist自体がHIP_Y分オフセットされているため、その分を差し引く

    const tipNode = new THREE.Object3D();
    tipNode.position.y = st.tip || 0.4;
    weapon.add(tipNode);
    P.weaponTip = tipNode;

    weapon.traverse(c=>{ if(c.isMesh) c.castShadow = true; });
    P.waist.add(weapon);

    P.weapon = weapon;
    P.weaponBasePos = weapon.position.clone();
    P.weaponBaseRot = weapon.rotation.clone();
    // 持ち替えでも収納先は職業で決まる(サブ武器はまだ表を持たないので、
    // その場合 null = 手に持ったまま。仕様の範囲外 ―― P3 の課題)
    P.weaponSockets = state.usingAltWeapon ? null : weaponSocketFor(rigKey, state.job);
    P.weaponAimedWep = st.wep ? st.wep.slice() : null;

    // 二刀流/両手斧のオフハンド(#39系): buildPlayer()と同じ手順
    if(P.offhandGeo){
      const offG = P.offhandGeo;
      const offHand = st.grip === 'L' ? P.handR : P.handL;
      const offGripOff = new THREE.Vector3(-go[0], go[1], go[2]);
      aimWeapon(offG, st.wepL || st.wep);   // P3R: 盗賊の構えは左の短剣の向き(wepL)を持つ
      offG.position.copy(offHand === P.handL ? _hL : _hR).add(offGripOff);
      offG.position.y -= HIP_Y;
      offG.traverse(c=>{ if(c.isMesh) c.castShadow = true; });
      P.waist.add(offG);
      P.offhandWeapon = offG;
      P.offhandGripHand = offHand;
      P.offhandGripOff = offGripOff;
      P.offhandAimedWep = st.wepL ? st.wepL.slice() : null;   // P3R: 収納の補間の起点
    } else {
      P.offhandWeapon = null; P.offhandGripHand = null; P.offhandGripOff = null; P.offhandAimedWep = null;
    }
    // T-7(S-3): 持ち替えた武器・オフハンドにも輪郭線と X 線シェル。特殊武器のオーラ
    // (エフェクト)は対象外 ―― buildPlayer() の生成時の武器は本体と一緒に付与される
    const auraRoot = P.weaponAura;
    const inAura = n => { for(let o = n; o; o = o.parent){ if(o === auraRoot) return true; } return false; };
    addPartOutlines([weapon, P.offhandWeapon], auraRoot ? inAura : null);

    // 上位ジョブ(#9)転身済みなら、持ち替えた新しい武器(オフハンド含む)にも
    // 「一回り大きい」拡大を掛け直す(素のweapon.scaleは常に1で作られる
    // ため、素直に上書きでよい)
    const uj = upperJobFor(classDef.key);
    if(uj && state.job === uj.key){
      weapon.scale.setScalar(1.32);
      if(P.offhandWeapon) P.offhandWeapon.scale.setScalar(1.32);
    }
  }

  /* =========================================================
     上位ジョブ(#9 / Phase B)の見た目差分

     資料(Canvasキャラクター描画刷新指示書)の「上位職は基本職と完全に
     別キャラクターにしない。基本職の装備やシルエットを残しながら進化
     したデザインにする」という方針を、Three.jsの実際のリグに対して
     "差分だけ追加"する形で実装した。buildPlayer()が組んだ既存メッシュは
     一切壊さず、waist(上半身の親グループ)や各腕グループへ新しい
     メッシュを継ぎ足すだけ ―― 全身を作り直すより低リスクで、資料が
     禁止する「既存システムを理由なく作り直す」ことも避けられる。
     二重付与を防ぐため、before何か付いていれば先に外してから組み直す。 */
  function clearJobPromotionVisual(){
    const P = playerMixerParts;
    // 戦騎士の頭部縮小は headLookPivot(Look Rig のピボット)への scale
    // だけなので、等倍へ戻せば済む。以前のように中身を waist へ付け替えて
    // 戻す必要は無い ―― dispose も当然しない(中身は本体の頭/髪/目そのもの)
    if(P.headLookPivot) P.headLookPivot.scale.setScalar(1);
    // 戦騎士転身時に隠した素の剣士装飾(兜・毛皮・革帯・肩当て)を可視に戻す。
    // battleKnight以外はそもそもこれらを隠さないので、他クラスには無関係
    if(P.warriorBaseDecor) P.warriorBaseDecor.forEach(m=>{ m.visible = true; });
    if(P.pauldronL) P.pauldronL.visible = true;
    if(P.pauldronR) P.pauldronR.visible = true;
    // Phase 9: 鷹の目転身時に隠した素の弓師のCap/CapTop/Peakを可視に戻す。
    // hawkEye以外はそもそもこれらを隠さないので、他クラスには無関係
    if(P.archerCapDecor) P.archerCapDecor.forEach(m=>{ m.visible = true; });
    // T-4 Step 6: バーサーカーで大きくした盗賊のフードを元の大きさへ戻す
    if(P.rogueParkaHood){
      P.rogueParkaHood.scale.setScalar(1);
      if(P.rogueParkaHoodBaseMat) P.rogueParkaHood.material = P.rogueParkaHoodBaseMat;
    }
    if(P.roguePonytail && P.roguePonytailBaseZ != null) P.roguePonytail.position.z = P.roguePonytailBaseZ;
    // 戦騎士の兜で隠した球目(sclera/pupil/highlight)も可視へ戻す。
    // head/hairも含め一括で可視にしておく(誤って隠れたまま残る事故を防ぐ)
    if(P.headGroupParts) P.headGroupParts.forEach(m=>{ m.visible = true; });
    /* T-5(HDR-T5-10): 役割別 Material を基礎職(影の旅人は自分)の配色表の行へ
       戻す。全 role の上書きなので、どの上位職の色だったかに依存せず残らない */
    if(P.basePaletteKey) applyPlayerPalette(P, P.basePaletteKey);

    if(!P.jobDecorMeshes) return;
    // 上位職の装飾が共有して使う役割別 Material(白いレイヤー等)・輪郭線・X 線の
    // 共有 Material は破棄しない(disposePlayerPartTree、T-7 S-5)
    P.jobDecorMeshes.forEach(m=>{
      if(m.parent) m.parent.remove(m);
      disposePlayerPartTree(m, P);
    });
    P.jobDecorMeshes = null;
    P.jobDecorAnim = null;
    _jobDecorLastFacing = null;   // 再構築直後の1フレーム目に見せかけの急旋回を検出しないようにする
  }

  function applyJobPromotionVisual(){
    const P = playerMixerParts;
    clearJobPromotionVisual();
    if(!player || !P.waist || !P.build || !state.job) return;
    const uj = upperJobFor(state.classDef.key);
    if(!uj || uj.key !== state.job) return;
    // W6: 上位職の装飾の衣装も丸い断面(影の旅人以外。終わりで戻す)
    const garmentPrev = garmentRound; garmentRound = !!P.vr1Build;
    try {   // 途中で例外が出ても、敵・NPC の衣装を丸い断面のまま作らないよう必ず戻す

    const B = P.build;
    const A = P.anchors || bodyAnchors(B);   // 体の位置の基準(buildPlayer と同じ)
    const bodyH = B.height, HIP_Y = B.hipY, bodyR = B.chest;
    const meshes = [];
    const anim = {};

    /* Look Rig(core/look-rig.js): 上位職の被り物・髪・髭も頭ピボットへ載せる。

       これらは長らく P.waist へ直付けされていて、頭ピボット(buildPlayer の
       LOOK RIG ブロック)には乗っていなかった。頭だけ回すとフードの中で
       素頭が回る絵になるため、上位職は頭の可動域を落として凌いでいた
       (JOB_HEAD_LOOK_MUL)。ここで頭のものだけをピボット側へ移し、
       上位職でも頭が普通に動くようにする。

       位置は各ブロックが headYLocal(waist基準)で組み立てているので、
       ピボットの原点ぶんだけ引いて頭ローカルへ移す。どちらの親に付いても
       jobDecorMeshes の後始末(clearJobPromotionVisual)は parent.remove()
       なのでそのまま動く。

       戦騎士(battleKnight)だけは例外で waist のまま。あの職は頭ピボット
       自体へ 0.86 の scale を掛けて頭身を詰めており、同じピボットへ兜を
       載せると兜まで二重に縮んでしまう。全面を覆う兜なので頭の回転が
       そもそも見えない職でもあり、JOB_HEAD_LOOK_MUL は 0 のまま据え置く。 */
    const headPivotY = bodyH + B.headGap;
    function addHeadPart(m){
      if(P.headLookPivot){
        m.position.y -= headPivotY;
        P.headLookPivot.add(m);
      } else {
        P.waist.add(m);
      }
      meshes.push(m);
      return m;
    }
    /* T-5: 上位職の色は配色表の上位職の行(CLASSES / UPPER_JOBS の trim・capeColor は
       VFX などが読むので変えない)。役割別 Material へ全 role を書き込む(基本 Material を
       個別に書き換えない、HDR-T5-10) */
    const upPalKey = paletteKeyFor(state.classDef.key, uj.key, state.classDef.charKey);
    applyPlayerPalette(P, upPalKey);
    const upPal = resolvePalette(upPalKey);
    const trimMat = new THREE.MeshStandardMaterial({color:upPal.trim, ...PLAYER_FINISH.upperTrim,
      emissive:upPal.trim});
    /* CHARACTER-VIS-001 T-4(Human Decision: 上位職 + 影の旅人の色だけ T-4 で先行、
       「上位職は白いレイヤードが強調されるとわかりやすい」): 上位職の白い
       レイヤー用の専用 Material。転身の間だけ作り、解除時に破棄される
       (jobDecorMeshes の後始末)。基礎4職の Material は変えない */
    // T-5: 白いレイヤーは role layer(色は配色表の上位職の行。HDR-T5-5)
    const layerWhite = (P.roleMats && P.roleMats.layer) || new THREE.MeshStandardMaterial({color:upPal.layer, ...PLAYER_FINISH.layer});

    // 武器はどの上位職も「一回り大きく、格が上がって見える」ことを最優先
    // にする(資料 3.優先順位: シルエット>人体比率>ポーズ>武器)。
    // scaleを掛けるだけなので、GRIP_OFFSET/aimWeapon()等の既存の武器配置
    // ロジックには一切触れない
    if(P.weapon) P.weapon.scale.setScalar(1.32);
    if(P.offhandWeapon) P.offhandWeapon.scale.setScalar(1.32);

    if(uj.key === 'battleKnight'){
      /* CHARACTER-VIS-001 T-4 Step 6(Human: 上位職4職デザイン案「戦騎士」):
         重い鎧・兜ではなく、剣士の現代テック系の装い(キャップ・ネックゲイター・
         背中のフード・パーカー・パンツ・ブーツ)をそのまま引き継ぎ(P-a)、
         強化した肩パーツ・胸のハーネス・ベルトで「守りと突進の専門家」に
         進化させる。顔は見せる。旧 兜・面頬・眉庇・前立て・首の毛皮・胸甲・
         腰鎧・2枚のマントは作らない。寸法は候補値(V-1 で Human が調整) */
      const KNIGHT_HEAD_SCALE = 1.0;   // D-8 の再調整(旧 0.86)。頭を縮めない
      if(P.headLookPivot) P.headLookPivot.scale.setScalar(KNIGHT_HEAD_SCALE);
      // 素の肩当て(T-3)は強化した肩パーツへ差し替える
      if(P.pauldronL) P.pauldronL.visible = false;
      if(P.pauldronR) P.pauldronR.visible = false;
      // T-5: 強化肩 = Muted Silver、ハーネスの金具 = Warm Gold(配色表)。質感は PLAYER_FINISH
      const knightSteelHex = upPal.steel != null ? upPal.steel : 0x6a6f78;
      const knightGoldHex = upPal.gold != null ? upPal.gold : upPal.trim;
      const knightSteel = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(knightSteelHex), 2, 2), ...PLAYER_FINISH.knightSteel, flatShading:true}));
      const knightGold = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(knightGoldHex), 2, 1), ...PLAYER_FINISH.knightGold,
        emissive:knightGoldHex, flatShading:true}));
      const knightDark = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(0x241d18), 1, 1), ...PLAYER_FINISH.knightDark, flatShading:true}));
      // 強化肩パーツ(左を大きく、右を小さく ―― 旧 肩鎧 bigL / smallR と同じ形)
      if(P.armL){
        const bigL = new THREE.Mesh(makeWedge({
          baseW:B.upper*2.2, baseD:B.upper*2.0, height:B.upper*1.5,
          ridgeW:B.upper*0.9, ridgeOffsetZ:B.upper*0.35,
        }), knightSteel);
        bigL.rotation.set(Math.PI, 0, -0.30);
        bigL.position.set(-B.upper*0.35, 0.08, 0); bigL.castShadow = true;
        P.armL.add(bigL); meshes.push(bigL);
      }
      if(P.armR){
        const smallR = new THREE.Mesh(makeWedge({
          baseW:B.upper*1.7, baseD:B.upper*1.6, height:B.upper*1.15,
          ridgeW:B.upper*0.7, ridgeOffsetZ:B.upper*0.28,
        }), knightSteel);
        smallR.rotation.set(Math.PI, 0, 0.26);
        smallR.position.set(B.upper*0.28, 0.06, 0); smallR.castShadow = true;
        P.armR.add(smallR); meshes.push(smallR);
      }
      // 胸のハーネス: パーカーの前面で交差する2本のベルト(左肩→右腰、右肩→左腰)
      [-1, 1].forEach(s=>{
        const strap = new THREE.Mesh(makeGarmentLoft([
          { y:bodyH*0.95, hw:bodyR*0.09, hd:bodyR*0.04, dx: s*bodyR*0.55, dz:bodyR*1.00 },
          { y:bodyH*0.65, hw:bodyR*0.09, hd:bodyR*0.04, dx: s*bodyR*0.05, dz:bodyR*1.16 },
          { y:bodyH*0.35, hw:bodyR*0.09, hd:bodyR*0.04, dx:-s*bodyR*0.45, dz:bodyR*1.10 },
        ], {closedTop:true}), knightDark);
        strap.castShadow = true; P.waist.add(strap); meshes.push(strap);
      });
      /* 白いレイヤー: パーカーの上に羽織る白いテック系ジャケット(前開きで
         紺のパーカーを見せる)と、その袖(上腕・前腕) */
      const whiteJacket = new THREE.Mesh(makeOpenGarmentLoft([
        { y:bodyH*1.02, hw:bodyR*1.32, hd:bodyR*0.98, open:bodyR*0.34, t:bodyR*0.07 },
        { y:bodyH*0.62, hw:bodyR*1.22, hd:bodyR*1.12, open:bodyR*0.42, t:bodyR*0.07 },
        { y:0,          hw:bodyR*1.18, hd:bodyR*1.12, open:bodyR*0.48, t:bodyR*0.07 },
        { y:-0.18,      hw:bodyR*1.30, hd:bodyR*1.24, open:bodyR*0.58, t:bodyR*0.07 },
      ]), layerWhite);
      whiteJacket.castShadow = true; P.waist.add(whiteJacket); meshes.push(whiteJacket);
      [[P.armL, P.elbowL], [P.armR, P.elbowR]].forEach(([sh, el])=>{
        if(sh){
          const up = new THREE.Mesh(makeGarmentLoft([
            { y:0.04,             hw:B.upper*1.70, hd:B.upper*1.64 },
            { y:-B.upperLen*0.50, hw:B.upper*1.76, hd:B.upper*1.70 },
            { y:-B.upperLen,      hw:B.upper*1.66, hd:B.upper*1.60 },
          ], {closedTop:true}), layerWhite);
          up.castShadow = true; sh.add(up); meshes.push(up);
        }
        if(el){
          const lo = new THREE.Mesh(makeGarmentLoft([
            { y:0,              hw:B.forearm*1.92, hd:B.forearm*1.86 },
            { y:-B.foreLen*0.72, hw:B.forearm*1.80, hd:B.forearm*1.74 },
          ], {closedTop:true}), layerWhite);
          lo.castShadow = true; el.add(lo); meshes.push(lo);
        }
      });
      // ベルト(白いジャケットの外側を一周)と留め金
      const belt = new THREE.Mesh(makeGarmentLoft([
        { y:0.05,  hw:bodyR*1.24, hd:bodyR*1.18 },
        { y:-0.02, hw:bodyR*1.25, hd:bodyR*1.19 },
      ], {closedTop:true}), knightDark);
      belt.castShadow = true; P.waist.add(belt); meshes.push(belt);
      const buckle = new THREE.Mesh(makeGarmentLoft([
        { y:0.06,  hw:bodyR*0.16, hd:bodyR*0.04, dz:bodyR*1.20 },
        { y:-0.03, hw:bodyR*0.16, hd:bodyR*0.04, dz:bodyR*1.20 },
      ], {closedTop:true}), knightGold);
      P.waist.add(buckle); meshes.push(buckle);

    } else if(uj.key === 'berserker'){
      /* CHARACTER-VIS-001 T-4 Step 6(Human: 上位職4職デザイン案「バーサーカー」):
         盗賊のパーカー・オーバーオールを引き継ぎ(P-a)、フードを大きくし、
         半袖の上着を重ねる(上半身レイヤー)。旧 逆立つ髪の房・長髪・髭・
         素肌の板・肩 / 腰 / 足首の毛皮は作らない(フードの中の顔を見せる)。
         足元のオーラは既存のまま。寸法は候補値。
         T-5: 帽子の色は配色表の hat(旧 uj.capeColor の直接書き換えは廃止) */
      if(P.rogueParkaHood){
        P.rogueParkaHood.scale.setScalar(1.14);   // 大型フード
        // 白いレイヤー: 大きなフードを白に(共有の clothAcc は変えず、フードの
        // 割り当てだけ差し替える。解除時に元の Material へ戻す)
        P.rogueParkaHoodBaseMat = P.rogueParkaHoodBaseMat || P.rogueParkaHood.material;
        P.rogueParkaHood.material = layerWhite;
      }
      const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 16),
        new THREE.MeshBasicMaterial({color:0xff3a1a, transparent:true, opacity:0.55, side:THREE.DoubleSide}));
      auraRing.rotation.x = -Math.PI/2;
      auraRing.position.y = 0.02;
      auraRing.userData.noOutline = true;   // T-7(P-D4): エフェクトは輪郭線の対象外
      scene.add(auraRing); meshes.push(auraRing);   // player直下ではなくscene直下: 毎フレームworld座標へ同期する(下のupdateJobDecor)
      anim.auraRing = auraRing;
      // 半袖の上着: パーカー・胸当ての上に羽織る前開きの上着(胴 → waist)
      const outerMat = layerWhite;   // 白いレイヤー(半袖の上着)
      const outer = new THREE.Mesh(makeOpenGarmentLoft([
        { y:bodyH*1.02, hw:bodyR*1.30, hd:bodyR*0.96, open:bodyR*0.40, t:bodyR*0.07 },
        { y:bodyH*0.66, hw:bodyR*1.22, hd:bodyR*1.14, open:bodyR*0.52, t:bodyR*0.07 },
        // W6: 分割 10 → 18 で裾の横の点が幅どおりに出る(旧は横の点が間引かれて約 3% 内側)。
        // 休め姿勢の肘(裾の高さ)との隙間を旧と同じに保つため、裾の幅を 1.12 → 1.09
        { y:bodyH*0.28, hw:bodyR*1.09, hd:bodyR*1.10, open:bodyR*0.56, t:bodyR*0.07 },
      ]), outerMat);
      outer.castShadow = true; P.waist.add(outer); meshes.push(outer);
      // W6: 盗賊の後ろ髪(円錐)は上着の背中を突き抜けていた。上着の厚みの分だけ後ろへ出す(戻すのは上の解除)
      if(P.roguePonytail){
        if(P.roguePonytailBaseZ == null) P.roguePonytailBaseZ = P.roguePonytail.position.z;
        P.roguePonytail.position.z = P.roguePonytailBaseZ - bodyR*0.16;
      }
      [P.armL, P.armR].forEach(arm=>{
        if(!arm) return;
        const sleeve = new THREE.Mesh(makeGarmentLoft([
          { y:0.07,          hw:B.upper*1.72, hd:B.upper*1.66 },
          { y:-B.upperLen*0.25, hw:B.upper*1.80, hd:B.upper*1.72 },
          { y:-B.upperLen*0.48, hw:B.upper*1.78, hd:B.upper*1.70 },
        ], {closedTop:true}), outerMat);
        sleeve.castShadow = true; arm.add(sleeve); meshes.push(sleeve);
      });

    } else if(uj.key === 'archmage'){
      /* T-5(HDR-T5-10): 旧 ARCHMAGE_NAVY の matchRobeLook() による clothMat /
         clothMatFlat / trimMat / trimMatFlat / 帽子 / beltMat / clothAcc の直接書き換えは
         廃止。色は上の applyPlayerPalette(P, 'archmage') が配色表の魔導士の行
         (Deep Blue / Indigo Purple / Off White / Muted Gold)で役割別 Material に入れる。
         髪の色の書き換え(下)は髪 = T-5 の範囲外のため既存のまま(P-D4) */
      // 参考画像は帽子の下から覗く髪も銀髪(白髪)。Mage本体のhairMat
      // (classDef.hairColor由来、通常は茶色)をArchmageだけ銀髪へ差し替える
      // ―― hairlineから覗く僅かな地毛もHat/archHairMatと統一した色にするため
      if(P.hairMat){
        P.hairMat.color.set(0xcac6d2);
      }
      // 大型化した帽子の房飾り(既存の帽子の上に追加)
      // Head/Posture Alignment再設計フェーズ: bigCone/strandにもHEAD_BACK_Z
      // を適用し、Mage Hat(既にHEAD_BACK_Z適用済み)と一緒に後方へ
      // T-4 Step 6: 魔法使いの帽子をキャスケット(MAGE_CAP_RINGS)へ替えたため、
      // 房飾りはキャスケットの頭頂に小さく載せる(旧: 三角帽の上、bodyH*1.42)
      const bigCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 12), trimMat);
      bigCone.scale.setScalar(0.55);
      bigCone.position.set(0, bodyH + B.headGap + B.headR*MAGE_CAP_RINGS[0].y + 0.34*0.55/2,
                           B.headR*MAGE_CAP_RINGS[0].dz + HEAD_BACK_Z);
      addHeadPart(bigCone);
      /* Phase 8: Mage/Archmage差別化 ―― 「帽子から伸びる細い縦棒(旧
         ConeGeometry×4、蛍光ライトブルー)」を、まとまりのある低ポリ
         毛束(Root→Middle→Tipで位置・角度を変える2セグメント構成)へ
         全面差し替え。Mage本体(buildPlayer())からはPhase 7のLong Hair
         Strandを削除済み(髪はHatの下に収まる設定へ統一)、長髪は昇格時の
         ここでのみ追加する ―― 「Mage: 髪はHat内部」「Archmage: Hatの
         下から自然に流れる長髪」という関係性そのものが差別化ポイント。

         位置はbuildPlayer()のHead/Hair配置と同じ単一の基準
         (headOutlineAt()、05-rendering-rig.js)から導出する ―― 独自の
         手打ち座標(旧実装のx:-0.09〜0.09、y:bodyH*1.06)は使わない。
         P.waist基準のローカルY(headYLocal=bodyH+B.headGap)がbuildPlayer
         側のhead.position.yに相当するため、headOutlineAt()が返すy
         (Head中心からのオフセット)をそのまま加算すれば同じ基準で置ける。

         Root(頭部側面/後頭部、yFrac0.60〜0.66 ―― 既存Side/Back Hairの
         根元と同程度の高さ)は、Mage Hat(Brim/Cone、Y範囲はもっと上)の
         Coverageに掛からないことをfindCoverageExitAlongStrand()で確認
         した上で生成する(Hat/Coverage判定自体は一切変更しない)。
         Middle(首〜肩)でRootよりさらに外側へ張り出し、Tip(肩〜背中)で
         Middleよりやや内側(体に沿う)へ戻す ―― 「頭から真下へ一直線」
         ではなく体の輪郭に沿って流れる形にする2点。オフセットは
         Root位置からの絶対量(headR比)で指定する ―― 断面幅(halfWidth)
         基準にすると顎に向かって狭くなるHeadの先細りに引きずられて
         Middle/TipのX位置がRootより内側に戻ってしまい、意図した「外へ
         張り出す」曲がりが相殺されてしまうため(実機QAで確認)。
         各SegmentはmakeHairBang()(既存のmakePrism ベース低ポリ房
         Geometry、6点断面)をそのまま再利用し、Root/Middle/Tipそれぞれの
         3D位置からtiltX/tiltZを算出して繋ぐ(Phase 7のSide/Back Hair
         延長で検証済みの計算方法と同じ)。「細い縦棒」に戻らないよう、
         半径はHead自身のサイズに対して明確に太く(Root≈headR*0.30)取り、
         極端な先細りを避けるためTip半径はRoot半径の35%前後に留めている。 */
      const archHeadR = B.headR;
      // 魔導士は必ず魔法使い(4職)なので 4職の頭の断面。ここは buildPlayer の外(転身)で headSections は見えない
      const archHeadDims = { width:archHeadR, depth:archHeadR*HEAD_DEPTH_MUL, height:archHeadR*2, sections:devHeadSections() };
      const archHeadYLocal = bodyH + B.headGap;   // P.waist基準でのHead中心Y(buildPlayerのhead.position.yに相当)
      const archHeadOut = (yFrac) => headOutlineAt(archHeadDims, yFrac);
      // Hair色: 参考画像(ダークソウル風の白髪術者)指摘により、紫の
      // 発光ヘアから銀髪(白髪)へ変更。参考画像の髪は光ってはいない
      // ため、発光(emissive)は付けず、roughnessだけ低めにして絹のような
      // 光沢感を出す(P.hairMat=hairline付近の地毛も同じ色へ統一済み、
      // 上のarchmageブロック参照)
      const archHairMat = new THREE.MeshStandardMaterial({
        color:0xcac6d2, roughness:0.5});
      archHairMat.userData.decorRole = 'hair';
      function archSeg(rootP, tipP, rootR, tipR){
        const len = rootP.y - tipP.y;
        const tiltX = Math.atan2(tipP.z-rootP.z, len);
        const tiltZ = Math.atan2(tipP.x-rootP.x, len);
        const seg = new THREE.Mesh(makeHairBang({rootR, tipR, length:len}), archHairMat);
        seg.position.set(tipP.x, tipP.y, tipP.z);
        seg.rotation.set(tiltX, 0, -tiltZ);
        seg.castShadow = true;
        addHeadPart(seg);
      }
      [-1, 1].forEach(s=>{
        const oR = archHeadOut(0.66), oM = archHeadOut(0.10), oT = archHeadOut(-0.55);
        const rootX = s*oR.halfWidth*1.05, rootZ = oR.sideZ + HEAD_BACK_Z;
        const angle = Math.atan2(rootX, rootZ);
        const exit = findCoverageExitAlongStrand(state.classDef.key, archHeadDims, angle, oT.y, oR.y);
        if(exit.covered) return;
        const root = { x:rootX, y:archHeadYLocal+exit.y, z:rootZ };
        // Middle/TipはRoot基準のheadR比オフセット(断面幅基準ではない、
        // 詳細は上のコメント参照)。外へ張り出してから体に沿って内側へ
        // 戻る、緩やかなS字の流れにする
        const mid  = { x:rootX + s*archHeadR*0.42, y:archHeadYLocal+oM.y, z:rootZ-archHeadR*0.22 };
        const tip  = { x:rootX + s*archHeadR*0.20, y:archHeadYLocal+oT.y, z:rootZ-archHeadR*0.48 };
        archSeg(root, mid, archHeadR*0.30, archHeadR*0.20);
        archSeg(mid, tip, archHeadR*0.20, archHeadR*0.11);
      });
      {
        const oR = archHeadOut(0.60), oM = archHeadOut(0.05), oT = archHeadOut(-0.60);
        const rootZ = oR.backZ*1.05 + HEAD_BACK_Z;
        const angle = Math.atan2(0, rootZ);
        const exit = findCoverageExitAlongStrand(state.classDef.key, archHeadDims, angle, oT.y, oR.y);
        if(!exit.covered){
          const root = { x:0, y:archHeadYLocal+exit.y, z:rootZ };
          // 左右の毛束と同じ考え方(Root基準のheadR比オフセット)。後方
          // 中央は左右非対称にする必要が無いためx=0のまま、Zだけ段階的に
          // 後方へ流す(指示の「Hatの下→首の後ろ→背中上部」に対応)
          const mid  = { x:0, y:archHeadYLocal+oM.y, z:rootZ-archHeadR*0.28 };
          const tip  = { x:0, y:archHeadYLocal+oT.y, z:rootZ-archHeadR*0.55 };
          archSeg(root, mid, archHeadR*0.27, archHeadR*0.18);
          archSeg(mid, tip, archHeadR*0.18, archHeadR*0.10);
        }
      }
      /* CHARACTER-VIS-001 T-4 Step 6(Human: 上位職4職デザイン案「魔導士」):
         魔法使いのコート・ワイドパンツ・キャスケットを引き継ぎ(P-a)、肩から
         胸の下までの短い上掛け(二重コート)と、手首で広がる袖口(袖レイヤー)を
         重ねる。旧 ローブの前開きの襟(makeClothPanel 2枚)は作らない(魔法使い
         のローブを廃止したため)。寸法は候補値 */
      const archCoatMat = P.clothMat || P.clothMatFlat;
      const capelet = new THREE.Mesh(makeOpenGarmentLoft([
        { y:bodyH*1.03, hw:bodyR*1.34, hd:bodyR*1.00, open:bodyR*0.30, t:bodyR*0.07 },
        { y:bodyH*0.80, hw:bodyR*1.34, hd:bodyR*1.12, open:bodyR*0.36, t:bodyR*0.07 },
        { y:bodyH*0.56, hw:bodyR*1.30, hd:bodyR*1.16, open:bodyR*0.42, t:bodyR*0.07 },
      ]), archCoatMat);
      capelet.castShadow = true; P.waist.add(capelet); meshes.push(capelet);
      // 白いレイヤー: コートの前開きから見える白いドレス(胸から膝下まで)
      const kneeLocal = (A.knee) - HIP_Y;
      const whiteDress = new THREE.Mesh(makeGarmentLoft([
        { y:bodyH*0.80,        hw:bodyR*0.98, hd:bodyR*0.93 },
        { y:bodyH*0.30,        hw:bodyR*0.92, hd:bodyR*0.95 },
        { y:-0.20,             hw:bodyR*1.12, hd:bodyR*1.12 },
        { y:kneeLocal - 0.12,  hw:bodyR*1.24, hd:bodyR*1.20 },
      ], {closedTop:true}), layerWhite);
      whiteDress.castShadow = true; P.waist.add(whiteDress); meshes.push(whiteDress);
      [P.elbowL, P.elbowR].forEach(el=>{
        if(!el) return;
        const FA = B.foreLen;
        const cuff = new THREE.Mesh(makeGarmentLoft([
          { y:-FA*0.40, hw:B.forearm*1.90, hd:B.forearm*1.85 },
          { y:-FA*0.62, hw:B.forearm*2.25, hd:B.forearm*2.15 },
          { y:-FA*0.86, hw:B.forearm*2.65, hd:B.forearm*2.50 },
        ], {closedTop:true}), archCoatMat);
        cuff.castShadow = true; el.add(cuff); meshes.push(cuff);
      });
      // 浮遊魔法石: 身体の周囲を巡る発光する石(2→4個に増量、ユーザー指摘)
      const crystalGeo = new THREE.OctahedronGeometry(0.09, 0);
      const crystalMat = new THREE.MeshStandardMaterial({color:uj.trim, emissive:uj.trim, emissiveIntensity:0.9, roughness:0.3});
      const crystals = [0, Math.PI*0.5, Math.PI, Math.PI*1.5].map(offset=>{
        const c = new THREE.Mesh(crystalGeo, crystalMat);
        c.userData.noOutline = true;   // T-7(P-D4): 魔法エフェクトは輪郭線の対象外
        scene.add(c); meshes.push(c);   // player直下ではなくscene直下: 顔の向きに引きずられず円軌道を保つ
        return {mesh:c, offset};
      });
      anim.crystals = crystals;
      // 足元の魔法陣(ゆっくり回転するリング。地面に張り付く決まりごとなので
      // waistではなくgroup直下に置き、上半身の傾きに引きずられないようにする)
      const circleMat = new THREE.MeshBasicMaterial({color:uj.trim, transparent:true, opacity:0.4, side:THREE.DoubleSide});
      const circle = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 24), circleMat);
      circle.userData.noOutline = true;   // T-7(P-D4): 魔法陣は輪郭線の対象外
      circle.rotation.x = -Math.PI/2;
      circle.position.y = 0.03;
      scene.add(circle); meshes.push(circle);   // player直下ではなくscene直下: 上半身の傾き・向きに引きずられない
      anim.circle = circle;

    } else if(uj.key === 'hawkEye'){
      /* T-5(HDR-T5-10): 旧 HAWKEYE_BODY による clothMat / clothMatFlat の map の
         直接書き換えは廃止。ボディは弓師を継承した配色表の鷹の目の行(Forest Green) */
      // 長いマント(片側だけ、鷹師の非対称なシルエット)。バネ追従+揺れの
      // 対象としてanim.capesへ登録(戦騎士のケースと共有、updateJobDecor参照)。
      // 板っぽさ対策(ユーザー指摘)としてmakeClothPanelで素材感を出す
      // Phase 8 Priority 3: 旧position/rotationだとケープが真後ろ
      // (-bodyR-0.05、ほぼX=0相当)に近く、Front/Diagonalでは体に完全に
      // 隠れてArcherとの差が読めなかった(実機QA)。Geometry(makeClothPanel
      // の輪郭・折り数)は変更せず、X方向へさらに外側へ・rotation.yを
      // わずかに追加して、非対称マントの端がFront/Diagonalでも覗くように
      // した。anim.capesのbaseRotY/baseRotZも新しい初期姿勢に合わせている
      /* CHARACTER-VIS-001 T-4 Step 6(Human: 上位職4職デザイン案「鷹の目」):
         弓師の帽子・短丈上着・ワイドパンツを引き継ぎ(P-a)、背中に下ろした
         フードと、ポケット付きのベスト(ユーティリティベスト)を重ねる。
         弓師の帽子は隠さない(顔を見せる)。旧 深いフード・眼帯・ひさし・
         マントは作らない。鷹(肩に乗る)は職の記号として残す。寸法は候補値 */
      const hawk = new THREE.Group();
      const featherMat = new THREE.MeshStandardMaterial({color:0x5a4530, roughness:0.7});
      featherMat.userData.decorRole = 'fur';
      const hawkBody = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), featherMat);
      hawkBody.scale.set(1, 0.85, 1.3);
      hawk.add(hawkBody);
      const hawkHead = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), featherMat);
      hawkHead.position.set(0, 0.05, 0.11);
      hawk.add(hawkHead);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 4), new THREE.MeshStandardMaterial({color:0xd8a030, roughness:0.5}));
      beak.rotation.x = Math.PI/2; beak.position.set(0, 0.04, 0.16);
      hawk.add(beak);
      [-1, 1].forEach(s=>{
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.16, 4), featherMat);
        wing.rotation.set(0, 0, s*Math.PI*0.42);
        wing.position.set(s*0.09, 0.01, -0.02);
        hawk.add(wing);
      });
      if(P.armL) P.armL.add(hawk);
      hawk.position.set(0, 0.32, 0);   // 肩の少し上、pauldronの外側
      meshes.push(hawk);
      anim.hawk = hawk;
      const headYLocal = bodyH + B.headGap;
      // T-5: 背中のフード = Deep Green(配色表の cape。旧 uj.capeColor)
      const hoodMat = new THREE.MeshStandardMaterial({color:upPal.cape != null ? upPal.cape : uj.capeColor, ...PLAYER_FINISH.accent});
      // 背中に下ろしたフード(胴と一緒に動く waist 側)
      const hoodDown = new THREE.Mesh(makeGarmentLoft([
        { y:headYLocal - B.headR*0.55, hw:B.headR*0.72, hd:B.headR*0.30, dz:-B.headR*0.85 + HEAD_BACK_Z },
        { y:headYLocal - B.headR*0.95, hw:B.headR*0.98, hd:B.headR*0.40, dz:-B.headR*0.95 + HEAD_BACK_Z },
        { y:bodyH*0.84,                hw:bodyR*0.76,   hd:bodyR*0.22,   dz:-bodyR*0.98 },
      ], {closedTop:true}), hoodMat);
      hoodDown.castShadow = true; P.waist.add(hoodDown); meshes.push(hoodDown);
      // ユーティリティベスト: 弓師の短丈上着の上から腰まで。前開き
      const vest = new THREE.Mesh(makeOpenGarmentLoft([
        { y:bodyH*0.96, hw:bodyR*1.26, hd:bodyR*1.02, open:bodyR*0.32, t:bodyR*0.06 },
        { y:bodyH*0.70, hw:bodyR*1.18, hd:bodyR*1.10, open:bodyR*0.40, t:bodyR*0.06 },
        { y:bodyH*0.28, hw:bodyR*1.14, hd:bodyR*1.08, open:bodyR*0.45, t:bodyR*0.06 },
      ]), layerWhite);   // 白いレイヤー(ユーティリティベスト)
      vest.castShadow = true; P.waist.add(vest); meshes.push(vest);
      [-1, 1].forEach(s=>{
        const pocket = new THREE.Mesh(makeGarmentLoft([
          { y:bodyH*0.74, hw:bodyR*0.22, hd:bodyR*0.05, dx:s*bodyR*0.62, dz:bodyR*0.95 },
          { y:bodyH*0.54, hw:bodyR*0.22, hd:bodyR*0.05, dx:s*bodyR*0.62, dz:bodyR*0.95 },
        ], {closedTop:true}), layerWhite);
        P.waist.add(pocket); meshes.push(pocket);
      });
    }

    // CHARACTER-REBUILD-001 W2: 上位職の装飾にも VR-1 の質感の項(色相の保持・暗所の下限・斜めの面の光)。
    // 従来の map・色はそのまま(装飾は職ごとの意匠)。光るもの(宝石・結晶・オーラ)と半透明は除く
    if(P.vr1Build){
      const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const seen = new Set();
      meshes.forEach(root => root.traverse(o => {
        if(!o.isMesh || o.userData.noOutline) return;
        const m = o.material;
        if(!m || !m.isMeshStandardMaterial || seen.has(m) || m.userData.vr1Finish) return;
        seen.add(m);
        if(m.transparent) return;
        if(m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05 && m.emissiveIntensity > 0) return;
        attachCharacterShading(m, v3);
        const role = (m.metalness >= 0.2 || m.metalnessMap) ? 'metal'
          : (m.userData.decorRole || (m.roughness >= 0.9 ? 'fur' : 'cloth'));
        setCharacterShading(m, role);
        m.needsUpdate = true;
      }));
    }
    // T-7(S-4): 上位職の装飾にも輪郭線と X 線シェル(エフェクトは noOutline で除外)
    addPartOutlines(meshes);
    P.jobDecorMeshes = meshes;
    P.jobDecorAnim = anim;
    } finally { garmentRound = garmentPrev; }
  }

  // 浮遊魔法石・闘気オーラ・肩の鷹・マント・逆立つ髪など、常時アニメーション
  // が要る上位職装飾の更新。updateLocomotion()と同じ場所(13-update-loop.js
  // のメインループ)から毎フレーム呼ばれる。state.jobが無ければ即return
  let _jobDecorT = 0;
  let _jobDecorLastFacing = null;
  function updateJobDecor(dt){
    const P = playerMixerParts;
    if(!state.job || !P.jobDecorAnim || !player) return;
    /* Visual Freeze(デバッグモード専用、05-rendering-rig.js)の間は
       上位職の常時アニメーションも止める。浮遊魔法石と魔法陣は player の
       下ではなくシーン直下(ワールド座標)に置かれていて applyMotionFreeze
       の traverse が届かず、髪とマントは applyMotionFreeze より後に書かれる
       ―― どちらも「姿勢を止めて見る」ためには止まっている必要がある。
       通常プレイでは state.motionFreeze が常に false */
    if(state.motionFreeze && state.debugMode) return;
    _jobDecorT += dt;
    const a = P.jobDecorAnim;
    if(a.crystals){
      const _wp = new THREE.Vector3(); player.getWorldPosition(_wp);
      // 魔導士の詠唱中(charging/skillCharging)は「溜めと魔力」(資料23番)を
      // 視覚化するため、公転速度と上下動を一時的に速める
      const casting = state.job==='archmage' && state.skillCharging;
      const spinMul = casting ? 2.4 : 1;
      a.crystals.forEach(c=>{
        const ang = _jobDecorT*1.4*spinMul + c.offset;
        c.mesh.position.set(_wp.x + Math.cos(ang)*0.62, _wp.y + 1.15 + Math.sin(_jobDecorT*2.2*spinMul)*0.08, _wp.z + Math.sin(ang)*0.62);
        c.mesh.material.emissiveIntensity = casting ? 1.4 : 0.9;
      });
    }
    if(a.circle){
      const casting = state.job==='archmage' && state.skillCharging;
      a.circle.rotation.z += dt*(casting ? 2.2 : 0.5);
      const _wp = new THREE.Vector3(); player.getWorldPosition(_wp);
      a.circle.position.set(_wp.x, 0.03, _wp.z);
    }
    if(a.auraRing){
      a.auraRing.rotation.z += dt*0.8;
      const _wp = new THREE.Vector3(); player.getWorldPosition(_wp);
      a.auraRing.position.set(_wp.x, 0.02, _wp.z);
    }
    if(a.hawk){
      a.hawk.position.y = 0.32 + Math.sin(_jobDecorT*2.6)*0.012;   // 呼吸のような小さな上下動
    }
    if(a.hairSpikes){
      // 資料20番「髪の揺れ」: ごく小さく、常時ばらばらの位相でジッターさせる
      a.hairSpikes.forEach(h=>{
        h.mesh.rotation.z = h.baseRotZ + Math.sin(_jobDecorT*5 + h.phase)*0.025;
      });
    }
    if(a.capes){
      // 資料26番「キャラクター回転に少し遅れてついてくる動き」: 向きの
      // 変化量を臨界減衰バネに入力し、追従の遅れ+収まる揺れを安価に作る。
      // 常時の「揺れ」(資料20番)も同じ角度に上乗せする
      const facing = player.rotation.y;
      let dFacing = _jobDecorLastFacing==null ? 0 : facing - _jobDecorLastFacing;
      dFacing = ((dFacing + Math.PI) % (Math.PI*2) + Math.PI*2) % (Math.PI*2) - Math.PI;
      const turnRate = dt>0 ? dFacing/dt : 0;
      a.capes.forEach(c=>{
        c.springVel += (-turnRate*0.55 - c.springAngle*16) * dt;
        c.springAngle += c.springVel * dt;
        c.springVel *= Math.max(0, 1 - 7*dt);
        const sway = Math.sin(_jobDecorT*1.5 + c.swayPhase)*0.035;
        c.mesh.rotation.y = c.baseRotY + c.springAngle + sway;
        c.mesh.rotation.z = c.baseRotZ + sway*0.4;
      });
      _jobDecorLastFacing = facing;
    }
  }

  /* =========================================================
     ENEMIES (wandering, respawning)
  ========================================================= */
  /* =========================================================
     DIFFICULTY STARS
     Every scenario remembers how many times it has been cleared. Each clear
     adds a star, to a maximum of five, and each star makes that scenario's
     whole roster tougher - and worth proportionally more.
  ========================================================= */
  // レベルバランス調整(2026-08-27): 表示上のレベル目安と実際の適正
  // レベルが噛み合っていない、シナリオ中の最高難度がLv80クラスの
  // キャラでも歯応えがあるくらいまで伸びていない、という指摘を受けて
  // 見直した。★5止まりだった周回難易度の天井を★8まで延ばし、成長率も
  // 併せて引き上げてある(旧: ★5でhp3.22倍/atk1.98倍 → 新: ★8で
  // hp5.82倍/atk3.26倍)。硝子の温室(全シナリオ中もっとも敵の素の
  // ステータスが高い=最高難度)を★8まで周回し切った状態が、Lv80前後の
  // キャラでも押し切られずに苦戦できる基準になるよう狙った数値。
  // SCENARIO_DEFSのlevelRange表示もこの想定に合わせて併せて修正済み
  // (12-progression-ui.js参照)。実際の適正レベルは装備やスフィア盤の
  // 育ち具合にも左右されるため、プレイして違和感があれば追って調整する。
  const MAX_STARS = 8;

  function scenarioClears(key){ return (state.scenarioClears && state.scenarioClears[key]) || 0; }
  function scenarioStars(key){ return Math.min(MAX_STARS, 1 + scenarioClears(key)); }
  function starLabel(n){ return '★'.repeat(n) + '☆'.repeat(MAX_STARS - n); }

  // t counts stars beyond the first, so a first run is exactly as balanced as
  // it always was. HP climbs hardest, attack more gently and speed barely at
  // all: a max-star run should be a longer, more punishing fight rather than
  // one whose tells are too fast to read.
  //
  // COMBAT_REBALANCE: コンボ・体幹(怯み・ダウン)・回避攻撃・ジャンプ攻撃の
  // 追加によりプレイヤー側の実効火力が底上げされたため、敵側のHP・攻撃力を
  // 全体的に補正する。個々の敵データを一つずつ触るのではなく、難易度計算
  // そのものに掛け合わせることで、洋館以外の全シナリオにも一括で効かせる。
  const COMBAT_REBALANCE = { hp: 1.20, atk: 1.10 };
  function difficultyFor(key){
    const stars = scenarioStars(scenarioKeyForWorld(key)), t = stars - 1;   // 道: ワールド 'road2' → シナリオ 'road' のクリアで★(DEC-032)
    return { stars, hp:(1 + t*0.55)*COMBAT_REBALANCE.hp, atk:(1 + t*0.28)*COMBAT_REBALANCE.atk, speed:1 + t*0.06,
             xp:1 + t*0.34, gold:1 + t*0.30 };
  }


  /* =========================================================
     THORN GATES and SPORE POOLS - the conservatory's hazards.
     A thorn gate is a briar barrier that sinks below the floor and rises
     again on a fixed cycle, so a corridor is crossed by reading timing
     rather than by fighting or jumping. A spore pool is a patch of floor
     that hurts to stand in.
  ========================================================= */
  let thornGates = [];
  let sporeZones = [];
  let thornTime = 0;
  let sporeTickT = 0;

  function addThornGate(cx, cz, sizeX, sizeZ, period, phase, openFrac, mats, baseY){
    baseY = baseY || 0;
    const g = new THREE.Group();
    const barMat = mats.bar, spikeMat = mats.spike;
    const along = sizeZ > sizeX ? 'z' : 'x';
    const span = along === 'z' ? sizeZ : sizeX;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 0.4, sizeZ), barMat);
    bar.position.y = 0.2; g.add(bar);
    // a bank of briars: dense enough to read as impassable at a glance
    // The briars move as one rigid bank, so they weld into a single mesh -
    // a corridor of four gates was otherwise ~100 draw calls of tiny cones.
    const n = Math.max(6, Math.round(span / 1.1));
    const parts = [];
    for(let i=0;i<n;i++){
      const t = (i + 0.5) / n - 0.5;
      const h = 1.7 + Math.random()*0.9;
      parts.push({
        geo: new THREE.ConeGeometry(0.28, h, 5),
        x: along==='z' ? (Math.random()-0.5)*0.5 : t*span,
        y: 0.3 + h/2,
        z: along==='z' ? t*span : (Math.random()-0.5)*0.5,
        rz: (Math.random()-0.5)*0.35
      });
    }
    g.add(weldParts(parts, spikeMat));
    g.position.set(cx, baseY, cz);
    scene.add(g);
    const gate = {
      group:g, spikeMat, period, phase, openFrac, open:false, baseY,
      box:{minX:cx-sizeX/2, maxX:cx+sizeX/2, minZ:cz-sizeZ/2, maxZ:cz+sizeZ/2}
    };
    walls.push(gate.box);        // barriers start raised
    thornGates.push(gate);
    return gate;
  }

  function addSporeZone(cx, cz, radius, mats, baseY){
    baseY = baseY || 0;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 22), mats.haze);
    disc.rotation.x = -Math.PI/2;
    disc.position.set(cx, baseY + 0.09, cz);
    scene.add(disc);
    const puffs = [];
    for(let i=0;i<5;i++){
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.5+Math.random()*0.4, 7, 6), mats.puff);
      const a = Math.random()*Math.PI*2, d = Math.random()*radius*0.75;
      puff.position.set(cx+Math.cos(a)*d, baseY + 0.5+Math.random(), cz+Math.sin(a)*d);
      scene.add(puff);
      puffs.push({mesh:puff, base:puff.position.y, off:Math.random()*6});
    }
    sporeZones.push({x:cx, z:cz, r:radius, baseY, puffs});
  }

  function updateThornGates(dt){
    if(!thornGates.length) return;
    thornTime += dt;
    thornGates.forEach(g=>{
      const frac = ((thornTime / g.period) + g.phase) % 1;
      const shouldOpen = frac < g.openFrac;
      if(shouldOpen !== g.open){
        g.open = shouldOpen;
        const i = walls.indexOf(g.box);
        if(shouldOpen){
          if(i>=0) walls.splice(i,1);
        } else {
          if(i<0) walls.push(g.box);
          // caught in the closing briars: the push-out handles the geometry,
          // this is the sting that teaches you to read the warning glow
          const inBox = state.pos.x > g.box.minX-0.45 && state.pos.x < g.box.maxX+0.45 &&
                        state.pos.z > g.box.minZ-0.45 && state.pos.z < g.box.maxZ+0.45;
          if(inBox && Math.abs(state.pos.y - g.baseY) < 2.5 &&
             !state.invulnerable && !state.debugMode){
            const dmg = applyIncomingDamageMul(Math.max(6, Math.round(state.maxHp*0.07)));
            state.hp = Math.max(0, state.hp - dmg);
            spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
            flashScreen();
            spawnToast('🌿 茨に挟まれた!');
            sfx('thorn');
            if(state.hp<=0) triggerPlayerDown();
          }
        }
      }
      // sink out of sight when open, and flash a warning just before closing
      const targetY = g.baseY + (shouldOpen ? -2.7 : 0);
      g.group.position.y += (targetY - g.group.position.y) * Math.min(1, dt*10);
      const untilShut = shouldOpen ? (g.openFrac - frac) * g.period : -1;
      const warning = untilShut >= 0 && untilShut < 1.0;
      g.spikeMat.emissiveIntensity = warning
        ? 0.5 + 0.5*Math.abs(Math.sin(thornTime*20))
        : 0.16;
    });
  }

  function updateSporeZones(dt){
    if(!sporeZones.length) return;
    let standing = false;
    sporeZones.forEach(s=>{
      s.puffs.forEach(p=>{
        p.mesh.position.y = p.base + Math.sin(thornTime*1.2 + p.off)*0.45;
      });
      if(Math.hypot(state.pos.x - s.x, state.pos.z - s.z) < s.r &&
         Math.abs(state.pos.y - s.baseY) < 2.5) standing = true;
    });
    if(!standing){ sporeTickT = 0; return; }
    sporeTickT += dt;
    if(sporeTickT < 0.8) return;
    sporeTickT = 0;
    if(state.invulnerable || state.debugMode) return;
    const dmg = applyIncomingDamageMul(Math.max(3, Math.round(state.maxHp*0.035)));
    state.hp = Math.max(0, state.hp - dmg);
    spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
    sfx('spore');
    if(state.hp<=0) triggerPlayerDown();
  }

  // Doors for every doorway of a sealed room, sharing one tag. Extracted from
  // the temple so any dungeon can declare a trap room without re-deriving the
  // doorway geometry by hand.
  function buildSealedRoomDoors(roomById, seals, color, baseYOfRoom){
    const INSET = 2.5;   // stand this far in before the doors drop
    seals.forEach(seal=>{
      const r = roomById[seal.room];
      const bounds = {tag:seal.tag,
        x0:r.x0+INSET, x1:r.x1-INSET, z0:r.z0+INSET, z1:r.z1-INSET};
      ['N','S','E','W'].forEach(side=>{
        const g = r.gaps[side];
        if(!g || g === 'full') return;
        const mid = (g[0]+g[1])/2, w = g[1]-g[0];
        let door;
        const by = baseYOfRoom ? baseYOfRoom(r) : 0;
        if(side==='N')      door = buildDoor(seal.tag+'-N', mid, r.z1, w, color, 'EW', by);
        else if(side==='S') door = buildDoor(seal.tag+'-S', mid, r.z0, w, color, 'EW', by);
        else if(side==='E') door = buildDoor(seal.tag+'-E', r.x1, mid, w, color, 'NS', by);
        else                door = buildDoor(seal.tag+'-W', r.x0, mid, w, color, 'NS', by);
        door.seal = bounds;
        door.clearTag = seal.tag;
        resetDoorState(door);   // trap-room doors are born open
      });
    });
  }


  /* =========================================================
     CLOCKTOWER MECHANISMS
     Three devices, all driven from the main loop so they stop when the game
     does: sweeping clock hands, a sequence lock (floor plates or bells that
     must be triggered in order), and a launch pad that throws the player off
     the roof toward the floating island.
  ========================================================= */
  let clockHands = [];
  let sequenceLocks = [];
  let mechTime = 0;

  function addClockHand(cx, cz, length, period, phase, mats, baseY){
    baseY = baseY || 0;
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, length), mats.arm);
    arm.position.set(0, 0.7, length/2);
    arm.castShadow = true;
    g.add(arm);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 4), mats.tip);
    tip.position.set(0, 0.7, length - 0.4);
    tip.rotation.x = Math.PI/2;
    g.add(tip);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.0, 12), mats.hub);
    hub.position.y = 0.5; hub.castShadow = true;
    g.add(hub);
    g.position.set(cx, baseY, cz);
    scene.add(g);
    walls.push({minX:cx-1.3, maxX:cx+1.3, minZ:cz-1.3, maxZ:cz+1.3});  // the hub is solid
    clockHands.push({group:g, cx, cz, baseY, length, period, phase, hitCD:0});
  }

  function updateClockHands(dt){
    if(!clockHands.length) return;
    // hands summoned during a fight are temporary; the corridor's are not
    for(let i=clockHands.length-1;i>=0;i--){
      const h = clockHands[i];
      if(h.expire === undefined) continue;
      h.expire -= dt;
      if(h.expire <= 0){
        scene.remove(h.group);
        const wi = walls.indexOf(h.box);
        if(wi >= 0) walls.splice(wi, 1);
        clockHands.splice(i, 1);
      }
    }
    clockHands.forEach(h=>{
      const a = ((mechTime / h.period) + h.phase) * Math.PI * 2;
      h.group.rotation.y = a;
      if(h.hitCD > 0){ h.hitCD -= dt; return; }
      // distance from the player to the arm segment, pivot to tip
      const tx = Math.sin(a) * h.length, tz = Math.cos(a) * h.length;
      const vx = state.pos.x - h.cx, vz = state.pos.z - h.cz;
      const L2 = tx*tx + tz*tz;
      let u = (vx*tx + vz*tz) / L2;
      u = Math.max(0, Math.min(1, u));
      const dx = vx - tx*u, dz = vz - tz*u;
      /* The arm rides at 0.7 with a 0.4 body, so its top is about 0.9. A
         strike ceiling of 1.15 sits just inside a jump (apex 1.45), leaving
         a third of a second of air in which the sweep passes underneath -
         timing a jump is the intended counterplay. */
      const heightOver = state.pos.y - h.baseY;
      if(Math.hypot(dx, dz) < 1.1 && heightOver > -2.2 && heightOver < 1.15){
        h.hitCD = 0.6;
        if(state.invulnerable || state.debugMode) return;
        const dmg = applyIncomingDamageMul(Math.max(6, Math.round(state.maxHp*0.09)));
        state.hp = Math.max(0, state.hp - dmg);
        spawnDamagePopup(state.pos.clone(), dmg, false, false, true);
        // flung outward, away from the pivot
        const ox = state.pos.x - h.cx, oz = state.pos.z - h.cz;
        const L = Math.hypot(ox, oz) || 1;
        pushPlayer(ox/L * 1.6, oz/L * 1.6);
        flashScreen(); addShake(0.16); sfx('bigHit');
        if(state.hp<=0) triggerPlayerDown();
      }
    });
  }

  /* A lock that opens when its nodes are triggered in the right order.
     Plates trigger by being stood on, bells by being struck - the ordering
     logic is identical, so both share this. */
  function addSequenceLock(cfg){
    const lock = {
      kind: cfg.kind,                 // 'plate' | 'bell'
      nodes: cfg.nodes,               // [{x,z,label,mesh,litMat,dimMat}]
      solution: cfg.solution,
      doorKey: cfg.doorKey,
      progress: 0,
      solved: false,
      lastNode: -1,
      hintName: cfg.hintName,
      failToast: cfg.failToast,
      stepToast: cfg.stepToast,
      doneToast: cfg.doneToast
    };
    sequenceLocks.push(lock);
    return lock;
  }

  function lockNodeTriggered(lock, index){
    if(lock.solved) return;
    if(index === lock.solution[lock.progress]){
      lock.progress++;
      setNodeLit(lock, index, true);
      sfx(lock.kind === 'bell' ? 'chime' : 'ui');
      if(lock.progress >= lock.solution.length){
        lock.solved = true;
        const d = getDoor(lock.doorKey);
        if(d){ unlockDoor(d); swingOpen(d, true); }
        sfx('seal'); addShake(0.10);
        spawnToast(lock.doneToast, null, 'story');
      } else {
        spawnToast(lock.stepToast.replace('{n}', lock.progress).replace('{t}', lock.solution.length), null, 'feedback');
      }
    } else {
      if(lock.progress === 0) return;   // a wrong first touch is just a touch
      lock.progress = 0;
      lock.nodes.forEach((n,i)=> setNodeLit(lock, i, false));
      sfx('deny');
      spawnToast(lock.failToast, null, 'alert');
    }
  }

  function setNodeLit(lock, index, lit){
    const n = lock.nodes[index];
    if(!n || !n.mesh) return;
    n.mesh.material = lit ? n.litMat : n.dimMat;
    n.lit = lit;
  }

  function updateSequenceLocks(dt){
    sequenceLocks.forEach(lock=>{
      if(lock.solved || lock.kind !== 'plate') return;
      let on = -1;
      lock.nodes.forEach((n,i)=>{
        if(Math.hypot(state.pos.x - n.x, state.pos.z - n.z) < 1.9 &&
           (n.baseY === undefined || Math.abs(state.pos.y - n.baseY) < 2.5)) on = i;
      });
      if(on === lock.lastNode) return;      // still standing on the same plate
      lock.lastNode = on;
      if(on >= 0) lockNodeTriggered(lock, on);
    });
  }

  // bells are struck rather than stood on, so the attack code hands off here
  function tryStrikeBell(pos){
    let hit = false;
    sequenceLocks.forEach(lock=>{
      if(lock.solved || lock.kind !== 'bell') return;
      lock.nodes.forEach((n,i)=>{
        if(Math.hypot(pos.x - n.x, pos.z - n.z) < 2.6 &&
           (n.baseY === undefined || Math.abs(pos.y - n.baseY) < 3.0)){
          hit = true;
          if(n.mesh) n.mesh.position.y = n.meshBaseY + 0.25;   // a visible knock
          lockNodeTriggered(lock, i);
        }
      });
    });
    return hit;
  }

  /* =========================================================
     THE FALL
     Setting foot on the lookout hands the player straight over to a cutscene:
     the character crosses to the open edge, looks down, and jumps. Nothing is
     asked of the player here - being made to hunt for the right tile at the
     top of a collapsing tower was exactly the wrong note to end on.
  ========================================================= */
  let lookout = null;        // {x0,x1,z0,z1,y,jumpFrom} - the deck that starts it
  let onSeaEntry = ()=>{};
  let seaY = -999;
  let finaleStarted = false;

  /* finaleLines(省略可): 終幕の台詞を差し替える関数。呼んだ時点で
     {opening:[...], atLip:[...]} を返せばその台詞、null なら既存の台詞。
     各要素は文字列(名前欄は主人公)か {name, text}。仕組み(甲板に乗った
     瞬間に始まる・縁まで歩く・跳ぶ・着水で終わる)は変えない
     (第一章④の跳ぶ瞬間、docs/CHAPTER1_STORY.md §4-5、CT-03) */
  function setLookout(box, y, seaLevel, jumpFrom, onSea, finaleLines){
    lookout = Object.assign({}, box, {y, jumpFrom, finaleLines: finaleLines || null});
    seaY = seaLevel;
    onSeaEntry = onSea;
    finaleStarted = false;
  }

  // being anywhere on the deck is enough; there is no tile to find
  function updateLookout(dt){
    if(!lookout || finaleStarted || cutscene) return;
    if(state.pos.y < lookout.y - 2 || state.pos.y > lookout.y + 3) return;
    if(state.pos.x < lookout.x0 || state.pos.x > lookout.x1) return;
    if(state.pos.z < lookout.z0 || state.pos.z > lookout.z1) return;
    finaleStarted = true;
    beginFinale();
  }

  function beginFinale(){
    const lip = lookout.jumpFrom;
    const from = {x:state.pos.x, z:state.pos.z};
    const walk = 1.8;
    const custom = lookout.finaleLines ? lookout.finaleLines() : null;
    const opening = custom ? custom.opening : ['見晴台に出た。眼下には雲が流れ、その裂け目に海が光っている。'];
    const atLip = custom ? custom.atLip : ['足元で塔が軋む。……降りる道は、無い。'];
    const say = l => typeof l === 'string' ? cutsceneLine(l) : cutsceneLine(l.text, l.name);
    // 台詞は1行ずつ送られるまで待つ(cutsceneLine)。2行目以降は直前の行の後に続ける
    const lines = (arr, gap) => arr.slice(1).map(l=> ({t:gap, run:()=> say(l)}));
    playCutscene([
      {t:0.0, run:()=>{
        state.facing = Math.atan2(lip.x - from.x, lip.z - from.z);
        say(opening[0]);
      }},
      ...lines(opening, 0.4),
      {t:2.6, run:()=>{
        cutsceneHideLine();
        state.walkTo = {vx:(lip.x-from.x)/walk, vz:(lip.z-from.z)/walk};
      }},
      {t:walk, run:()=>{
        state.walkTo = null;
        state.pos.x = lip.x; state.pos.z = lip.z;
        say(atLip[0]);
      }},
      ...lines(atLip, 0.4),
      {t:2.2, run:()=>{
        cutsceneHideLine();
        state.escapeFalling = true;
        state.grounded = false;
        state.yVel = 4.0;
        state.launch = {vx:0, vz:9.0, t:99};
        addShake(0.35);
        sfx('jump');
        cutsceneLine('――跳んだ。');
      }},
      {t:1.4, run:()=> cutsceneHideLine()},
      {t:999, run:()=>{}}      // the sea ends this, not the clock
    ]);
  }

  function updateEscapeFall(dt){
    if(!state.escapeFalling) return;
    if(state.pos.y > seaY) return;
    state.escapeFalling = false;
    state.launch = null;
    state.yVel = 0;
    stopCutscene();
    addShake(0.4);
    sfx('land', 1);
    onSeaEntry();
  }

  // while falling the player is on rails horizontally; control returns when
  // whatever started the fall says so
  function updateLaunchFlight(dt){
    if(!state.launch) return false;
    state.launch.t -= dt;
    state.pos.x += state.launch.vx * dt;
    state.pos.z += state.launch.vz * dt;
    if(!state.escapeFalling && state.launch.t <= 0) state.launch = null;
    return true;
  }

  /* =========================================================
     MOB THEMES
     Every scenario used to field the same four-legged beast in a different
     colour. Each now has its own silhouette, built from the same rig so the
     animation, hitboxes and tells are unchanged - only the dressing differs.

       mansion      : 亡霊  - a hunched wraith trailing rags, no legs
       ghostship    : 水死者 - bloated, barnacled, dragging seaweed
       waterway     : electric - a segmented eel-thing on stubby fins
       temple       : 石兵  - blocky stone, angular, cracked
       clocktower   : 機械  - gear-plated, a pendulum swinging beneath
       conservatory : 植物  - a bulb with leaves, rooted stance
  ========================================================= */
  const MOB_THEME = {
    mansion:      'wraith',
    ghostship:    'drowned',
    waterway:     'eel',
    temple:       'stone',
    clocktower:   'clockwork',
    conservatory: 'plant',
    // Phase D(#37): 濡れた村人/影の子供は、既存の'wraith'(フード付き・
    // 輪郭が曖昧・脚が隠れ浮遊するように見える)がそのまま「顔の見えない
    // 元村人」という資料の意図と噛み合うため、新規テーマは起こさず流用
    duskvillage:  'wraith',
  };


  /* =========================================================
     森の洋館の「影」表現(Phase 5-A)

     3種に共通するテーマは「影が普通ではない」こと。ただし画面全体を
     暗くすると既存のランプ演出・X-ray(壁越しの黄色い輪郭)と喧嘩するので、
     異常はすべて**局所**にとどめる ―― 片腕・顔・足元・身体の一部だけ。
     発光させないのも同じ理由で、Break/Execution の光と取り違えさせない。
  ========================================================= */
  function mansionShadowMat(col){
    return new THREE.MeshStandardMaterial({
      color: col != null ? col : 0x0d0b15, roughness:0.98, metalness:0,
      transparent:true, opacity:0.94});
  }
  /* 足元の影。少しだけ遅れて追従する(updateMansionMobExtras)。
     影そのものは既存のシャドウマップとは別物の「作り物」なので、
     castShadow は持たせず、輪郭・X-ray の対象からも外しておく */
  function mansionGroundShadow(g, r, col){
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14),
      new THREE.MeshBasicMaterial({color: col != null ? col : 0x0a0812, transparent:true,
        opacity:0.46, side:THREE.DoubleSide, depthWrite:false}));
    m.rotation.x = -Math.PI/2;
    m.position.y = 0.04;
    m.scale.z = 1.2;
    m.userData.noOutline = true;
    g.add(m);
    return m;
  }
  // 手足を1本ぶん。既存の4脚トロットに乗らない人型/獣型のための最小の部品
  function mansionLimb(parent, x, y, z, len, thick, mat, opts){
    opts = opts || {};
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick*(opts.taper||0.85), len, 6), mat);
    seg.position.y = -len/2;
    seg.castShadow = true;
    pivot.add(seg);
    if(opts.foot){
      const foot = new THREE.Mesh(new THREE.BoxGeometry(thick*2.4, thick*1.5, opts.foot), mat);
      foot.position.set(0, -len - thick*0.6, opts.foot*0.22);
      foot.castShadow = true;
      pivot.add(foot);
    }
    parent.add(pivot);
    return pivot;
  }

  /* Scenario dressing. The rig underneath is identical for every theme, so
     nothing about collision, animation or the charge tell changes - this only
     adds silhouette. */
  function dressEnemy(g, body, theme, variant, atkType, M){
    M = M || {segs:[], leaves:[], fins:[], trail:[]};
    /* 宵待ちの村の敵(CH1-COMP W3-E)。作りは 14-dungeon-duskvillage.js の dressVillageEnemy
       (村の 5 種で共有する部品のキャッシュもそちら)。ここでは下の汎用の材質を作らずに渡すだけ */
    if(theme === 'village'){ dressVillageEnemy(g, body, variant, M); return; }
    // 第一章の幽霊船の乗組員の残影(GHOSTSHIP-REBUILD-002、14-dungeon-ghostship.js)
    if(theme === 'shipCrew'){ dressShipCrew(g, body, variant, M); return; }
    // 幽霊船・時計塔の敵(ENEMY-VISUAL-001、16-foes-sea-clock.js)
    if(theme === 'foe'){ dressFoe(g, body, variant, M); return; }
    const col = variant.color;
    const soft = new THREE.MeshStandardMaterial({color:col, roughness:0.85});
    const hard = new THREE.MeshStandardMaterial({color:col, roughness:0.45, metalness:0.55});
    const glow = new THREE.MeshStandardMaterial({color:col, roughness:0.4,
                   emissive:col, emissiveIntensity:0.6});

    if(theme === 'wraith'){
      // hunched, legless, trailing rags: it hovers rather than walks
      body.scale.set(0.95, 1.05, 0.9);
      body.position.y = 0.52;
      const shroudMat = new THREE.MeshStandardMaterial({color:col, roughness:0.95,
                          transparent:true, opacity:0.72});
      for(let i=0;i<5;i++){
        const rag = new THREE.Mesh(new THREE.ConeGeometry(0.24 - i*0.03, 0.55, 5), shroudMat);
        rag.position.set((Math.random()-0.5)*0.36, 0.24 - i*0.03, (Math.random()-0.5)*0.36);
        rag.rotation.z = (Math.random()-0.5)*0.5;
        g.add(rag);
      }
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.42, 7), shroudMat);
      hood.position.set(0, 0.78, 0.06); g.add(hood);
      M.hover = true;            // it drifts; the legs are hidden

    } else if(theme === 'drowned'){
      // bloated and barnacled, with weed hanging off it
      body.scale.set(1.25, 0.9, 1.15);
      for(let i=0;i<6;i++){
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.11,0.09,6), hard);
        const a = Math.random()*Math.PI*2, r = 0.28 + Math.random()*0.1;
        shell.position.set(Math.cos(a)*r, 0.42 + Math.random()*0.22, Math.sin(a)*r*1.2);
        shell.rotation.set(Math.random()*2, 0, Math.random()*2);
        g.add(shell);
      }
      const weedMat = new THREE.MeshStandardMaterial({color:0x2f5a3a, roughness:0.9});
      for(let i=0;i<4;i++){
        const weed = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.5,0.02), weedMat);
        weed.position.set((Math.random()-0.5)*0.5, 0.28, -0.3 - Math.random()*0.2);
        weed.rotation.z = (Math.random()-0.5)*0.7;
        M.trail.push({m:weed, base:weed.rotation.z, amp:0.22});
        g.add(weed);
      }
      M.lurch = 0.07;            // waterlogged, rolls as it walks

    } else if(theme === 'eel'){
      // a segmented body on stubby fins, tapering to a tail
      body.scale.set(0.85, 0.8, 1.1);
      for(let i=1;i<=3;i++){
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.30 - i*0.06, 8, 6), soft);
        seg.position.set(0, 0.34 - i*0.02, -0.34 - i*0.26);
        seg.scale.set(1, 0.8, 1.1);
        seg.castShadow = true;
        M.segs.push({m:seg, i:i, y:seg.position.y});
        g.add(seg);
      }
      [-1,1].forEach(s=>{
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 4), glow);
        fin.position.set(s*0.3, 0.38, -0.1);
        fin.rotation.z = s*1.35;
        M.fins.push({m:fin, base:fin.rotation.z, amp:0.3});
        g.add(fin);
      });

    } else if(theme === 'stone'){
      // blocky and cracked, carved rather than grown
      body.geometry = new THREE.BoxGeometry(0.66, 0.5, 0.82);
      body.scale.set(1,1,1);
      const slabMat = new THREE.MeshStandardMaterial({color:col, roughness:0.95});
      [[-0.36,0.30,0.1],[0.36,0.30,0.1]].forEach(([x,y,z])=>{
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.2,0.3,0.34), slabMat);
        pad.position.set(x,y+0.16,z); pad.castShadow = true; g.add(pad);
      });
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.5), slabMat);
      crown.position.set(0,0.68,0.06); g.add(crown);
      M.heavy = true;            // carved: it stomps rather than trots

    } else if(theme === 'clockwork'){
      // gear-plated, with a small pendulum swinging under the chassis
      body.scale.set(1.0, 0.85, 1.1);
      const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.08,10), hard);
      gear.rotation.x = Math.PI/2;
      gear.position.set(0, 0.52, -0.12);
      g.add(gear);
      for(let i=0;i<8;i++){
        const a=(i/8)*Math.PI*2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,0.1), hard);
        tooth.position.set(Math.cos(a)*0.33, 0.52 + Math.sin(a)*0.33, -0.12);
        g.add(tooth);
      }
      M.gear = gear;
      // the pendulum hangs off its own pivot, so it can actually swing
      const pend = new THREE.Group();
      pend.position.set(0, 0.28, -0.2);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,0.3,5), hard);
      rod.position.y = -0.16; pend.add(rod);
      const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.04,10), glow);
      bob.rotation.x = Math.PI/2; bob.position.y = -0.30; pend.add(bob);
      g.add(pend);
      M.pend = pend;

    } else if(theme === 'plant'){
      // a bulb on a short stem, leaves fanned, rooted stance
      body.scale.set(0.95, 1.1, 0.95);
      body.position.y = 0.48;
      const leafMat = new THREE.MeshStandardMaterial({color:0x2f6b3c, roughness:0.8});
      for(let i=0;i<5;i++){
        const a=(i/5)*Math.PI*2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 4), leafMat);
        leaf.position.set(Math.cos(a)*0.28, 0.26, Math.sin(a)*0.28);
        leaf.rotation.z = Math.cos(a)*0.9;
        leaf.rotation.x = -Math.sin(a)*0.9;
        leaf.castShadow = true;
        M.leaves.push({m:leaf, bz:leaf.rotation.z, bx:leaf.rotation.x, i:i});
        g.add(leaf);
      }
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 6), glow);
      bud.position.set(0, 0.86, 0.06); g.add(bud);
      M.bud = bud;
      M.rooted = true;           // it doesn't walk, it sways on the spot

    } else if(theme === 'servant'){
      /* ---- 影に侵された使用人 ----
         「怪物」ではなく「人間だったもの」に見せる。仕着せ・シャツ・
         カフスまで作り込んでおいてから、片腕だけを影へ落とす ―― 整った
         服装と、そこから伸びる長すぎる影の腕との落差そのものが不気味さ。 */
      const livery = new THREE.MeshStandardMaterial({color:col, roughness:0.74});
      const linen  = new THREE.MeshStandardMaterial({color:variant.accentColor||0xc9c0ad, roughness:0.88});
      const shade  = mansionShadowMat(variant.shadowColor);
      M.mansionKind = 'servant';
      M.limbs = [];
      M.legs.forEach(l=>{ l.visible = false; });   // 四つ足の脚は使わない
      if(M.snout) M.snout.visible = false;         // 獣の鼻先も

      // 胴: 既存の body をそのまま人型の胴へ作り替える。被弾のスカッシュも
      // 白フラッシュも「胴体」に乗ったままになる(materialは差し替えない)
      body.geometry = makeTrapezoidBox({topW:0.50, topD:0.30, botW:0.38, botD:0.25, height:0.62});
      body.scale.set(1,1,1);
      body.position.set(0, 1.26, 0);

      // 頭は胴の上へ。首(neck)ごと動かすので、頭の追従・被弾の首振りは
      // 既存のまま効く
      M.neck.position.set(0, 1.60, 0.02);
      M.head.scale.setScalar(1.12);
      M.eyes.forEach((e,i)=>{ e.position.set(i===0?-0.085:0.085, 0.045, 0.225); });
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.20, 0.06),
                     new THREE.MeshStandardMaterial({color:0xbfae9c, roughness:0.9}));
      face.position.set(0, 0.015, 0.205);
      M.neck.add(face);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.28),
                     new THREE.MeshStandardMaterial({color:0x1b1822, roughness:0.95}));
      hair.position.set(0, 0.16, -0.02);
      M.neck.add(hair);

      // シャツの前立てと襟 ―― 使用人の服が「きちんとしている」ことの印
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.06), linen);
      shirt.position.set(0, 1.30, 0.155);
      g.add(shirt);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.07, 8), linen);
      collar.position.set(0, 1.545, 0.01);
      g.add(collar);

      // 燕尾: 腰から後ろへ垂れる2枚
      [-0.12, 0.12].forEach(x=>{
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.46, 0.05), livery);
        tail.position.set(x, 0.80, -0.14);
        tail.castShadow = true;
        g.add(tail);
      });
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.16, 8), livery);
      waist.position.set(0, 0.93, 0);
      waist.castShadow = true;
      g.add(waist);

      // 脚。既存の4脚アニメには乗らないので、自前の振り子として登録する
      [-0.12, 0.12].forEach((x,i)=>{
        const leg = mansionLimb(g, x, 0.88, 0, 0.78, 0.075, livery, {foot:0.22});
        M.limbs.push({m:leg, axis:'x', base:0, amp:0.62, phase:i*Math.PI, walk:true, idle:0.035});
      });

      // 右腕(人間のまま)。歩けば振れるし、通常打撃はこの腕で振る
      const armR = mansionLimb(g, 0.31, 1.48, 0, 0.34, 0.062, livery);
      const foreR = mansionLimb(armR, 0, -0.34, 0, 0.32, 0.055, livery);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 7), linen);
      cuff.position.y = -0.30; foreR.add(cuff);
      M.armR = armR; M.foreR = foreR;
      M.limbs.push({m:armR, axis:'x', base:0.06, amp:0.34, phase:Math.PI, walk:true, idle:0.05});

      /* 左腕だけが影。通常の腕(0.34+0.32=0.66)より明確に長く作り、
         薙ぎのあいだはさらに伸びる(updateMansionMobExtras)。
         「近いから安全」ではなく「影腕は届く」を、形そのもので予告する */
      const shadowArm = new THREE.Group();
      /* 肩は胴(上端の半幅0.25)と腰(半径0.24)の外側へ置き、傾きも外向きに
         する ―― 内向き(+z回転)にすると腕が胴に埋まる。回転は
         R_z(θ)·(0,-1,0) = (sinθ, -cosθ, 0) なので、左腕(-X側)を外へ
         逃がすのは負の角度 */
      shadowArm.position.set(-0.31, 1.48, 0.01);
      shadowArm.rotation.z = -0.16;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.44, 6), shade);
      upper.position.y = -0.22; upper.castShadow = true; shadowArm.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), shade);
      elbow.position.y = -0.44; shadowArm.add(elbow);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.05, 0.48, 6), shade);
      fore.position.y = -0.69; fore.castShadow = true; shadowArm.add(fore);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 6), shade);
      claw.position.y = -1.03; claw.rotation.x = Math.PI; shadowArm.add(claw);
      // 肩の侵食: 服の上から影が這い上がっている
      const creep = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), shade);
      creep.scale.set(1, 0.8, 0.85);
      creep.position.set(-0.27, 1.47, 0);
      g.add(creep);
      g.add(shadowArm);
      M.shadowArm = shadowArm;
      // 肩の定位置。胴をひねったとき、肩ごと回すために控えておく
      M.shadowArmHome = {x:-0.31, y:1.48, z:0.01};

      M.groundShadow = mansionGroundShadow(g, 0.46, variant.shadowColor);
      M.shadowLag = {x:0, z:0, rate:5.0, amount:0.55};

    } else if(theme === 'maid'){
      /* ---- 顔のない侍女 ----
         幽霊にはしない。衣装も手足も人のままで、顔だけが無い ――
         「影に顔を奪われた人間」。動きは使用人より静かで、足元の影は
         もう一段遅れて付いてくる(M.shadowLag)。 */
      const dress = new THREE.MeshStandardMaterial({color:col, roughness:0.82});
      const apron = new THREE.MeshStandardMaterial({color:variant.accentColor||0xd8d4c6, roughness:0.9});
      const shade = mansionShadowMat(variant.shadowColor);
      M.mansionKind = 'maid';
      M.limbs = [];
      M.legs.forEach(l=>{ l.visible = false; });
      if(M.snout) M.snout.visible = false;
      M.eyes.forEach(e=>{ e.visible = false; });   // 顔が無いので目も無い

      // 細身の胴
      body.geometry = makeTrapezoidBox({topW:0.38, topD:0.24, botW:0.30, botD:0.21, height:0.56});
      body.scale.set(1,1,1);
      body.position.set(0, 1.24, 0);

      M.neck.position.set(0, 1.56, 0.01);
      M.head.scale.setScalar(1.02);
      /* 顔の影: 頭より前へ出す。頭(半径0.21×1.02=0.214)の前面より
         さらに手前に来るよう z と厚みを取ってあり、埋まって見えない
         (Visual Validation の確認項目) */
      const voidFace = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 8),
                         new THREE.MeshBasicMaterial({color:variant.shadowColor||0x07060d}));
      voidFace.scale.set(1.0, 1.18, 0.55);
      voidFace.position.set(0, 0.01, 0.135);
      voidFace.userData.noOutline = true;
      M.neck.add(voidFace);
      M.faceVoid = voidFace;
      const hairM = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.17, 0.26),
                      new THREE.MeshStandardMaterial({color:0x14121c, roughness:0.95}));
      hairM.position.set(0, 0.15, -0.04);
      M.neck.add(hairM);
      // ヘッドドレス
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.05, 8), apron);
      cap.position.set(0, 0.24, -0.02);
      M.neck.add(cap);

      // 長い衣装。裾は床すれすれまで
      const skirt = new THREE.Mesh(makeLoft({sections:[
        {y:0.98, points:[[-0.24,-0.18],[0.24,-0.18],[0.24,0.18],[-0.24,0.18]]},
        {y:0.55, points:[[-0.34,-0.26],[0.34,-0.26],[0.34,0.26],[-0.34,0.26]]},
        {y:0.10, points:[[-0.42,-0.32],[0.42,-0.32],[0.42,0.32],[-0.42,0.32]]},
      ], closedTop:true, closedBottom:true}), dress);
      skirt.castShadow = true;
      g.add(skirt);
      M.skirt = skirt;
      // エプロン
      const ap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.62, 0.04), apron);
      ap.position.set(0, 0.90, 0.30);
      g.add(ap);
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.04), apron);
      bib.position.set(0, 1.28, 0.125);
      g.add(bib);

      // 裾から覗く脚
      [-0.09, 0.09].forEach((x,i)=>{
        const leg = mansionLimb(g, x, 0.30, 0, 0.26, 0.05, dress, {foot:0.16});
        M.limbs.push({m:leg, axis:'x', base:0, amp:0.30, phase:i*Math.PI, walk:true, idle:0.02});
      });

      // 細い腕。影弾はこの右腕を上げて撃つ
      [[-1,'armL'],[1,'armR']].forEach(([sgn, name])=>{
        const arm = mansionLimb(g, sgn*0.25, 1.46, 0, 0.30, 0.05, dress);
        const fore = mansionLimb(arm, 0, -0.30, 0, 0.24, 0.044, dress);
        M[name] = arm;
        M[name === 'armR' ? 'foreR' : 'foreL'] = fore;
        M.limbs.push({m:arm, axis:'x', base:0.05, amp:0.16, phase:sgn>0?Math.PI:0, walk:true, idle:0.03});
      });
      // 手元に集まる影(溜めのあいだだけ現れる)
      const gather = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7),
                       new THREE.MeshStandardMaterial({color:variant.projColor||0x9a6ae0,
                         emissive:variant.projColor||0x9a6ae0, emissiveIntensity:0.55,
                         transparent:true, opacity:0.85}));
      gather.position.y = -0.28;
      gather.visible = false;
      gather.userData.noOutline = true;
      M.foreR.add(gather);
      M.handShadow = gather;

      M.groundShadow = mansionGroundShadow(g, 0.50, variant.shadowColor);
      // 侍女の影はもう一段遅れて動く(rate が小さいほど遅れる)
      M.shadowLag = {x:0, z:0, rate:2.6, amount:0.85};

    } else if(theme === 'hound'){
      /* ---- 館の猟犬 ----
         四つ足だが、既存の獣リグ(短い脚・丸い胴)のままでは「犬」に
         見えない。胴を長く低く取り直し、脚・尾を自前で回す。
         影の侵食は顔の半分と前肩だけに留める。 */
      const pelt  = new THREE.MeshStandardMaterial({color:col, roughness:0.86});
      const shade = mansionShadowMat(variant.shadowColor);
      M.mansionKind = 'hound';
      M.noHorns = true;                  // 突進タイプだが角は生やさない
      M.limbs = [];
      M.legs.forEach(l=>{ l.visible = false; });

      // 胴を前後に長く、地面に近く
      body.geometry = new THREE.SphereGeometry(0.34, 12, 9);
      body.scale.set(1.0, 0.92, 1.72);
      body.position.set(0, 0.62, -0.06);
      // 胸と尻を足して、ただの楕円に見せない
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), pelt);
      chest.scale.set(1.05, 0.95, 0.9);
      chest.position.set(0, 0.64, 0.34);
      chest.castShadow = true;
      g.add(chest);
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), pelt);
      haunch.scale.set(1.1, 1.05, 0.95);
      haunch.position.set(0, 0.62, -0.50);
      haunch.castShadow = true;
      g.add(haunch);

      // 首を前へ低く出す。頭と鼻先は獣のまま使う
      M.neck.position.set(0, 0.76, 0.62);
      M.neck.rotation.x = 0.22;
      M.head.scale.set(1.0, 0.92, 1.15);
      if(M.snout){ M.snout.scale.set(1.0, 0.85, 1.5); M.snout.position.set(0, -0.04, 0.24); }
      M.eyes.forEach((e,i)=>{ e.position.set(i===0?-0.10:0.10, 0.06, 0.19); });
      // 垂れ耳
      [-1,1].forEach(sgn=>{
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 5), pelt);
        ear.position.set(sgn*0.15, 0.09, -0.06);
        ear.rotation.set(0.5, 0, sgn*0.45);
        ear.castShadow = true;
        M.neck.add(ear);
      });
      // 顔の半分だけを影が覆う(局所的な異常)
      const mask = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 7), shade);
      mask.scale.set(0.62, 1.0, 1.1);
      mask.position.set(-0.09, 0.0, 0.05);
      M.neck.add(mask);
      const shoulderShade = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 7), shade);
      shoulderShade.scale.set(1.05, 0.8, 0.8);
      shoulderShade.position.set(-0.08, 0.72, 0.28);
      g.add(shoulderShade);

      // 四肢。前脚は真っ直ぐ、後脚は腿を付けて踏ん張って見せる
      [[-0.18, 0.42, 'f'], [0.18, 0.42, 'f'], [-0.20, -0.52, 'b'], [0.20, -0.52, 'b']].forEach(([x,z,kind], i)=>{
        const len = kind === 'f' ? 0.50 : 0.46;
        const leg = mansionLimb(g, x, 0.54, z, len, 0.062, pelt, {foot:0.20});
        M.limbs.push({m:leg, axis:'x', base:kind === 'f' ? 0 : -0.12,
                      amp:0.78, phase:(i===0||i===3) ? 0 : Math.PI, walk:true, idle:0.03});
      });
      // 尾
      const tail = new THREE.Group();
      tail.position.set(0, 0.70, -0.72);
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.34, 5), pelt);
      t1.position.y = -0.17; t1.castShadow = true; tail.add(t1);
      const t2 = new THREE.Group();
      t2.position.y = -0.34;
      const t2m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.28, 5), shade);
      t2m.position.y = -0.14; t2.add(t2m);
      tail.add(t2);
      tail.rotation.x = -0.9;
      g.add(tail);
      M.tail = tail; M.tailTip = t2;

      M.groundShadow = mansionGroundShadow(g, 0.62, variant.shadowColor);
      M.shadowLag = {x:0, z:0, rate:4.0, amount:0.7};

    } else if(theme === 'warden'){
      /* ---- 鍵束の番人(Strong Mob / Phase 5-B) ----
         「影に侵された使用人」と同じ系統に見えたうえで、並べた瞬間に
         格上と分かること。差は色ではなく骨格で出す:
           ・肩幅と胴が明確に太く、脚も太い(使用人は細身)
           ・左半身が丸ごと影に呑まれ、影腕は使用人のそれより一回り大きい
           ・右手に巨大な鍵束 ―― これが守護型の「盾」を兼ねる
             (buildEnemy 側が M.guardVisual をそのまま shieldGroup として
              使い、体幹の溜まり具合とガードブレイクの予兆で光る)
           ・お仕着せは残っているが裾が裂けている
           ・顔は残す。怪物ではなく「役割だけが残った使用人」 */
      const livery = new THREE.MeshStandardMaterial({color:col, roughness:0.78});
      const linen  = new THREE.MeshStandardMaterial({color:variant.accentColor||0xb0a48c, roughness:0.88});
      const shade  = mansionShadowMat(variant.shadowColor);
      const brass  = new THREE.MeshStandardMaterial({
        color:variant.keyColor||0xb9a45c, roughness:0.38, metalness:0.72,
        emissive:variant.keyColor||0xb9a45c, emissiveIntensity:0});
      M.mansionKind = 'warden';
      M.limbs = [];
      M.legs.forEach(l=>{ l.visible = false; });
      if(M.snout) M.snout.visible = false;

      // 胴: 肩が広く腰がすぼまる。既存の body を作り替えるので、被弾の
      // スカッシュも白フラッシュも今までどおり胴に乗る
      body.geometry = makeTrapezoidBox({topW:0.74, topD:0.42, botW:0.50, botD:0.32, height:0.70});
      body.scale.set(1,1,1);
      body.position.set(0, 1.34, 0);

      M.neck.position.set(0, 1.74, 0.02);
      M.head.scale.setScalar(1.24);
      M.eyes.forEach((e,i)=>{ e.position.set(i===0?-0.10:0.10, 0.03, 0.245); });
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.21, 0.06),
                     new THREE.MeshStandardMaterial({color:0xa89482, roughness:0.92}));
      face.position.set(0, 0.0, 0.225);
      M.neck.add(face);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.32),
                     new THREE.MeshStandardMaterial({color:0x17141d, roughness:0.96}));
      hair.position.set(0, 0.17, -0.02);
      M.neck.add(hair);
      // 左半分だけ影が顔に這い上がっている(完全な怪物にはしない)
      const faceCreep = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7), shade);
      faceCreep.scale.set(0.5, 1.0, 1.0);
      faceCreep.position.set(-0.13, 0.0, 0.03);
      M.neck.add(faceCreep);

      // 襟と前立て。使用人と同じ仕立てだが一回り大きい
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.09, 8), linen);
      collar.position.set(0, 1.685, 0.01);
      g.add(collar);
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.06), linen);
      shirt.position.set(0.02, 1.36, 0.215);
      g.add(shirt);
      // 腰。太い
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.20, 8), livery);
      waist.position.set(0, 0.98, 0);
      waist.castShadow = true;
      g.add(waist);
      // 裂けた裾。三角形を不揃いに垂らして「破れている」を作る
      [[-0.20,-0.10,0.52],[0.04,-0.16,0.40],[0.22,-0.08,0.46]].forEach(([x,z,len])=>{
        const rag = new THREE.Mesh(new THREE.ConeGeometry(0.15, len, 4), livery);
        rag.position.set(x, 0.90 - len*0.5, z);
        rag.rotation.x = Math.PI;
        rag.rotation.z = x * 0.6;
        rag.castShadow = true;
        g.add(rag);
      });
      // 左肩に掛かった外套。半分が影に呑まれている
      const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.52, 6), shade);
      mantle.position.set(-0.22, 1.50, -0.06);
      mantle.rotation.x = Math.PI;
      mantle.rotation.z = -0.22;
      mantle.castShadow = true;
      g.add(mantle);

      // 太い脚
      [-0.19, 0.19].forEach((x,i)=>{
        const leg = mansionLimb(g, x, 0.92, 0, 0.82, 0.105, livery, {foot:0.30});
        M.limbs.push({m:leg, axis:'x', base:0, amp:0.46, phase:i*Math.PI, walk:true, idle:0.028});
      });

      /* 右腕(人間のまま、ただし太い)。鍵束はこの手に提げる */
      const armR = mansionLimb(g, 0.42, 1.62, 0, 0.36, 0.090, livery);
      const foreR = mansionLimb(armR, 0, -0.36, 0, 0.34, 0.080, livery);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.08, 7), linen);
      cuff.position.y = -0.31; foreR.add(cuff);
      M.armR = armR; M.foreR = foreR;
      M.limbs.push({m:armR, axis:'x', base:0.05, amp:0.26, phase:Math.PI, walk:true, idle:0.045});

      /* 巨大な鍵束。守護型の「盾」の実体でもある(M.guardVisual)。
         buildEnemy がこれを en.shieldGroup / en.shieldMat として受け取り、
         体幹の溜まり具合(青→橙)とガードブレイクの予兆(白熱)を
         既存の経路そのままで光らせる ―― 新しいUIは作らない。 */
      const keyring = new THREE.Group();
      keyring.position.set(0, -0.38, 0.02);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 12), brass);
      ring.rotation.x = Math.PI/2;
      ring.castShadow = true;
      keyring.add(ring);
      // 鍵を数本ぶら下げる。長さと角度を散らして「束」に見せる
      [[-0.12,-0.02,0.34],[-0.04,0.06,0.44],[0.05,-0.05,0.38],[0.12,0.04,0.30],[0.0,-0.09,0.48]]
        .forEach(([x,z,len])=>{
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.045), brass);
          shaft.position.set(x, -0.10 - len*0.5, z*0.6);
          shaft.castShadow = true;
          keyring.add(shaft);
          const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 5, 9), brass);
          bow.rotation.y = Math.PI/2;
          bow.position.set(x, -0.10, z*0.6);
          keyring.add(bow);
          const bit = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.035), brass);
          bit.position.set(x + 0.04, -0.12 - len, z*0.6);
          keyring.add(bit);
        });
      foreR.add(keyring);
      M.guardVisual = keyring;
      M.guardMat = brass;
      M.keyring = keyring;

      /* 左腕だけが影 ―― 使用人の影腕(上腕0.44/前腕0.48、半径0.085/0.068)
         より、長さでも太さでも一回り大きい。並べたときに「同じ侵食の、
         もっと進んだ姿」に見えることを狙っている */
      const shadowArm = new THREE.Group();
      shadowArm.position.set(-0.44, 1.60, 0.01);
      shadowArm.rotation.z = -0.18;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.135, 0.54, 7), shade);
      upper.position.y = -0.27; upper.castShadow = true; shadowArm.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), shade);
      elbow.position.y = -0.54; shadowArm.add(elbow);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.58, 7), shade);
      fore.position.y = -0.85; fore.castShadow = true; shadowArm.add(fore);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.34, 6), shade);
      claw.position.y = -1.27; claw.rotation.x = Math.PI; shadowArm.add(claw);
      g.add(shadowArm);
      M.shadowArm = shadowArm;
      M.shadowArmHome = {x:-0.44, y:1.60, z:0.01};
      // 肩から胸へ這い上がった影(左半身の侵食)
      const creep = new THREE.Mesh(new THREE.SphereGeometry(0.26, 9, 7), shade);
      creep.scale.set(1, 0.9, 0.8);
      creep.position.set(-0.34, 1.54, 0.02);
      g.add(creep);

      M.groundShadow = mansionGroundShadow(g, 0.66, variant.shadowColor);
      M.shadowLag = {x:0, z:0, rate:3.4, amount:0.7};

    } else if(theme === 'butler'){
      /* ---- 黒衣の執事(Midboss / Phase 5-C) ----
         番人が「太く大きい」で格上を示すのに対し、執事は
         「細く高い」で示す。並べたとき、同じ屋敷の住人でありながら
         役割が違うことがシルエットだけで分かることを狙っている。
           番人  : 肩幅0.74 / 脚半径0.105 / 素の高さ約2.0(×1.5)
           執事  : 肩幅0.42 / 脚半径0.058 / 素の高さ約1.95(×1.7)
         右手に燭台、左半身が影。影は身体から少し離れた位置に、
         もう一体ぶんの薄い人形(M.shadowSelf)として付いてくる ――
         通常敵「侵食されている」/ 番人「巨大な影腕」から一段進んで、
         「影そのものが独立しかけている」段階を見せる(仕様17)。 */
      const coat  = new THREE.MeshStandardMaterial({color:col, roughness:0.62});
      const linen = new THREE.MeshStandardMaterial({color:variant.accentColor||0xe2ded2, roughness:0.82});
      const shade = mansionShadowMat(variant.shadowColor);
      const flameCol = variant.candleColor || 0xffc978;
      const flameMat = new THREE.MeshBasicMaterial({color:flameCol});
      const brassMat = new THREE.MeshStandardMaterial({color:0x8a7340, roughness:0.4, metalness:0.7});
      M.mansionKind = 'butler';
      M.limbs = [];
      M.legs.forEach(l=>{ l.visible = false; });
      if(M.snout) M.snout.visible = false;

      // 胴: 肩が狭く、腰へ向けてさらに絞る
      body.geometry = makeTrapezoidBox({topW:0.42, topD:0.24, botW:0.28, botD:0.19, height:0.64});
      body.scale.set(1,1,1);
      body.position.set(0, 1.30, 0);

      M.neck.position.set(0, 1.66, 0.01);
      M.head.scale.setScalar(1.02);          // 頭を小さく保つ = 背が高く見える
      M.eyes.forEach((e,i)=>{ e.position.set(i===0?-0.075:0.075, 0.03, 0.215); });
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.05),
                     new THREE.MeshStandardMaterial({color:0xb9a894, roughness:0.9}));
      face.position.set(0, 0.0, 0.198);
      M.neck.add(face);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.25),
                     new THREE.MeshStandardMaterial({color:0x0e0c14, roughness:0.85}));
      hair.position.set(0, 0.155, -0.02);
      M.neck.add(hair);
      // 顔の左側だけに影がかかる。人間らしさは残す(仕様3)
      const faceShade = new THREE.Mesh(new THREE.SphereGeometry(0.185, 8, 7), shade);
      faceShade.scale.set(0.42, 1.0, 1.0);
      faceShade.position.set(-0.115, 0.0, 0.03);
      M.neck.add(faceShade);

      // 立ち襟・白シャツ・蝶ネクタイ
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.09, 8), linen);
      collar.position.set(0, 1.60, 0.01);
      g.add(collar);
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.05), linen);
      shirt.position.set(0, 1.33, 0.13);
      g.add(shirt);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.04), coat);
      tie.position.set(0, 1.545, 0.15);
      g.add(tie);
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.14, 8), coat);
      waist.position.set(0, 0.96, 0);
      waist.castShadow = true;
      g.add(waist);

      // 長い燕尾。細長い板を2枚、膝下まで垂らす
      [-0.10, 0.10].forEach(x=>{
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.70, 0.04), coat);
        tail.position.set(x, 0.60, -0.13);
        tail.castShadow = true;
        g.add(tail);
      });

      // 細い脚
      [-0.095, 0.095].forEach((x,i)=>{
        const leg = mansionLimb(g, x, 0.92, 0, 0.84, 0.058, coat, {foot:0.20});
        M.limbs.push({m:leg, axis:'x', base:0, amp:0.52, phase:i*Math.PI, walk:true, idle:0.03});
      });

      /* 右腕(人間のまま)。燭台をこの手に持つ */
      const armR = mansionLimb(g, 0.26, 1.54, 0, 0.32, 0.052, coat);
      const foreR = mansionLimb(armR, 0, -0.32, 0, 0.30, 0.046, coat);
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), linen);
      glove.position.y = -0.30; foreR.add(glove);
      M.armR = armR; M.foreR = foreR;
      M.limbs.push({m:armR, axis:'x', base:0.05, amp:0.30, phase:Math.PI, walk:true, idle:0.05});

      /* 燭台。装飾ではなく戦闘の核(仕様4) ―― Phase 1 の主武器であり、
         予兆で炎が強まり、フェーズ移行で一度消えかけ、Phase 2 では
         冷たい色で灯り直す。光源は生成時に1つだけ足して以後は強さだけを
         変える(動的な add/remove はシェーダ再コンパイルを誘発するため、
         既存の takeLight() のコメントと同じ判断) */
      const candle = new THREE.Group();
      candle.position.set(0, -0.36, 0.02);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 0.40, 6), brassMat);
      stem.position.y = -0.20; stem.castShadow = true; candle.add(stem);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.035, 8), brassMat);
      foot.position.y = -0.40; candle.add(foot);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.022), brassMat);
      arm.position.y = -0.05; candle.add(arm);
      M.flames = [];
      [-0.13, 0, 0.13].forEach((x,i)=>{
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.024, 0.09, 6), brassMat);
        cup.position.set(x, i===1 ? 0.03 : -0.005, 0); candle.add(cup);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.10, 6), flameMat);
        flame.position.set(x, (i===1 ? 0.03 : -0.005) + 0.09, 0);
        flame.userData.noOutline = true;
        candle.add(flame);
        M.flames.push(flame);
      });
      const candleLight = new THREE.PointLight(flameCol, 0.85, 5);
      candleLight.position.y = 0.06;
      candle.add(candleLight);
      foreR.add(candle);
      M.candle = candle;
      M.candleLight = candleLight;
      M.flameMat = flameMat;

      /* 左腕だけが影。番人の影腕(上腕0.54 半径0.16)より細く長い ――
         「重い」ではなく「速くて遠い」ことを形で示す */
      const shadowArm = new THREE.Group();
      shadowArm.position.set(-0.26, 1.54, 0.01);
      shadowArm.rotation.z = -0.14;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.48, 6), shade);
      upper.position.y = -0.24; upper.castShadow = true; shadowArm.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), shade);
      elbow.position.y = -0.48; shadowArm.add(elbow);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.040, 0.56, 6), shade);
      fore.position.y = -0.76; fore.castShadow = true; shadowArm.add(fore);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.30, 6), shade);
      claw.position.y = -1.14; claw.rotation.x = Math.PI; shadowArm.add(claw);
      g.add(shadowArm);
      M.shadowArm = shadowArm;
      M.shadowArmHome = {x:-0.26, y:1.54, z:0.01};

      /* 身体から離れて動く影(仕様17)。もう一体ぶんの薄い人形を、
         平常時はわずかに後ろへ、Phase 2 ではもっと離して置く。
         影移動(fade)のあいだは行き先の方向へ伸びて、どこへ出るかを示す。 */
      const self = new THREE.Group();
      const sTorso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.10), shade);
      sTorso.position.y = 1.30; self.add(sTorso);
      const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 7), shade);
      sHead.scale.set(1, 1, 0.5); sHead.position.y = 1.70; self.add(sHead);
      const sLegs = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.86, 0.09), shade);
      sLegs.position.y = 0.50; self.add(sLegs);
      const sArm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.66, 0.08), shade);
      sArm.position.set(-0.24, 1.22, 0); sArm.rotation.z = -0.16; self.add(sArm);
      self.traverse(o=>{ if(o.isMesh) o.userData.noOutline = true; });
      self.position.set(-0.14, 0, -0.26);
      g.add(self);
      M.shadowSelf = self;
      M.shadowSelfHome = {x:-0.14, z:-0.26};

      M.groundShadow = mansionGroundShadow(g, 0.48, variant.shadowColor);
      // 執事の影はいちばん遅れて付いてくる(独立しかけている)
      M.shadowLag = {x:0, z:0, rate:2.2, amount:0.9};
    }
  }

  /* 近接判定用の「体の水平半径」(Combat Design Audit 2 / Phase C)。
     bodyメッシュのバウンディング球から実測し、XZ方向のスケールを掛ける。
     テーマごとの体格差(石兵の大型化やボスの巨体)がそのまま反映されるので、
     敵を1体足すたびに手で数値を書く必要が無い。findMeleeTarget()系が
     「敵の表面まで」で射程を測るのに使う(core/melee-hit.js)。 */
  function measureHitRadius(body){
    if(!body || !body.geometry) return 0.45;
    if(!body.geometry.boundingSphere) body.geometry.computeBoundingSphere();
    const bs = body.geometry.boundingSphere;
    if(!bs) return 0.45;
    const sx = Math.abs(body.scale.x), sz = Math.abs(body.scale.z);
    return bs.radius * Math.max(sx, sz);
  }

  function buildEnemy(pos, variant){
    const _D = difficultyFor(_spawnWorldKey);
    const _gb = variant.goldBonus || [3,8];
    const g = new THREE.Group();
    const theme = variant.theme || MOB_THEME[_spawnWorldKey] || 'beast';
    const atkType = variant.atkType || 'passive';
    const bodyMat = new THREE.MeshStandardMaterial({color:variant.color, roughness:0.55, emissive:variant.color, emissiveIntensity:atkType==='fire'?0.35:0.1});
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36,12,10), bodyMat);
    body.scale.set(1,0.78,1.2);
    body.position.y = 0.36;
    body.castShadow = true;
    g.add(body);

    // a neck pivot, so the head can turn and dip independently of the body
    const neck = new THREE.Group();
    neck.position.set(0, 0.5, 0.32);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21,10,8), bodyMat);
    head.castShadow = true;
    neck.add(head);
    // a short snout, which is what gives the silhouette a front
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.24, 7), bodyMat);
    snout.rotation.x = Math.PI/2;
    snout.position.set(0, -0.02, 0.19);
    snout.castShadow = true;
    neck.add(snout);
    g.add(neck);

    // named limbs, so this mob can be animated instead of sliding along
    const M = {legs:[], segs:[], leaves:[], fins:[], trail:[],
               neck, head, snout, gear:null, pend:null, bud:null,
               // 人型テーマ(森の洋館の使用人/侍女)が鼻先を隠し、
               // 独自の手足を回すための受け口。既定は空で、既存テーマは
               // 一切通らない
               limbs:null, mansionKind:null, noHorns:false, eyes:[],
               hover:false, rooted:false, heavy:false, lurch:0, theme,
               // poses the idle pass records so the flinch can layer over them
               // by assignment rather than by accumulating offsets
               legBaseX:[0,0,0,0], baseY:0, baseRotZ:0, baseNeckX:0, neckYaw:0};

    // four legs, each on a hip pivot at the top of the limb
    const legMat = new THREE.MeshStandardMaterial({color:variant.color, roughness:0.65});
    const legGeo = new THREE.CylinderGeometry(0.05,0.062,0.22,6);
    const footGeo = new THREE.SphereGeometry(0.065,7,5);
    // index order is BL, BR, FL, FR - the gait below leans on that
    [[-0.17,-0.1],[0.17,-0.1],[-0.17,0.14],[0.17,0.14]].forEach(([x,z])=>{
      const hip = new THREE.Group();
      hip.position.set(x, 0.24, z);
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.y = -0.11;
      leg.castShadow = true;
      hip.add(leg);
      const foot = new THREE.Mesh(footGeo, legMat);
      foot.position.set(0, -0.22, 0.02);
      foot.scale.set(1, 0.7, 1.3);
      hip.add(foot);
      M.legs.push(hip);
      g.add(hip);
    });

    const eyeMat = new THREE.MeshBasicMaterial({color: atkType==='charge' ? 0xff3322 : 0x1a1108});
    const eyeGeo = new THREE.SphereGeometry(0.04,6,6);
    const eyeL = new THREE.Mesh(eyeGeo,eyeMat); eyeL.position.set(-0.09,0.03,0.15);
    const eyeR = new THREE.Mesh(eyeGeo,eyeMat); eyeR.position.set(0.09,0.03,0.15);
    neck.add(eyeL, eyeR);       // eyes ride the head, so a head turn reads
    // 人型テーマは頭の大きさも位置も作り変えるので、目の置き場所も
    // テーマ側に委ねられるようにしておく(顔を持たない個体は消す)
    M.eyes = [eyeL, eyeR];

    dressEnemy(g, body, theme, variant, atkType, M);
    // legless themes: hide the walking gear rather than leaving it poking out
    if(M.hover || M.rooted) M.legs.forEach(l=>{ l.visible = false; });
    // M.noHorns: 突進タイプでも角を生やさないテーマ(館の猟犬)。
    // 角は「突進してくる」ことの既存のテルだが、犬の頭に生えると
    // 獣に見えなくなる ―― 猟犬は身を低くする予兆と影の侵食で読ませる
    if(atkType==='charge' && !M.noHorns){
      // large forward-swept horns - the tell for a charging enemy
      const hornGeo = new THREE.ConeGeometry(0.11,0.62,6);
      const hornMat = new THREE.MeshStandardMaterial({color:0xe8e0d0, roughness:0.5});
      [-0.19,0.19].forEach(x=>{
        const horn = new THREE.Mesh(hornGeo, hornMat);
        horn.position.set(x,0.74,0.26);
        horn.rotation.x = -1.05;
        horn.rotation.z = x>0 ? -0.24 : 0.24;
        horn.castShadow = true;
        g.add(horn);
      });
      [0,1,2].forEach(i=>{
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045,0.17,4), hornMat);
        spike.position.set(0, 0.55, -0.08 - i*0.12);
        spike.rotation.x = 0.3;
        g.add(spike);
      });
    }
    // M.noFireTail: 射撃でも尾と光源を付けないテーマ(幽霊船の見張り。角灯から撃つ)
    if(atkType==='fire' && !M.noFireTail){
      const glow = new THREE.PointLight(variant.projColor||0xff6a2a, 0.7, 4);
      glow.position.y = 0.5;
      g.add(glow);
      const flameMat = new THREE.MeshStandardMaterial({color:variant.projColor||0xff6a2a, emissive:variant.projColor||0xff6a2a, emissiveIntensity:0.6});
      // a raised, tapering tail - the tell for a ranged/breath attacker
      const tailMat = new THREE.MeshStandardMaterial({color:variant.color, roughness:0.55});
      const seg = [[0.30,-0.42,0.16],[0.24,-0.72,0.34],[0.18,-0.96,0.56]];
      seg.forEach(([r,z,y])=>{
        const s = new THREE.Mesh(new THREE.SphereGeometry(r*0.42,8,7), tailMat);
        s.position.set(0, 0.34+y, z);
        s.castShadow = true;
        g.add(s);
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13,0.34,7), flameMat);
      tip.position.set(0, 1.06, -1.12);
      tip.rotation.x = -0.5;
      g.add(tip);
      const tipGlow = new THREE.PointLight(variant.projColor||0xff6a2a, 0.6, 3.5);
      tipGlow.position.set(0, 1.06, -1.12);
      g.add(tipGlow);
    }
    if(atkType==='passive'){
      [-0.24,0.24].forEach(x=>{
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1,8,6), bodyMat);
        ear.scale.set(0.5,1.3,0.3);
        ear.position.set(x,0.58,0.22);
        ear.rotation.z = x>0 ? -0.4 : 0.4;
        g.add(ear);
      });
    }
    // ガード持ち(variant.guardian)の「タンク持ち」の目印: 胴体の前に
    // 大きな金属の盾を構える。突進の角、火吹きの尾と同じ「見た瞬間に
    // 戦い方が分かる」役割の外見(dealDamageToEnemy側の減衰ロジックとは
    // 独立した、純粋な視覚的テル)
    let shieldGroup = null, shieldMat = null;
    if(variant.guardian){
      if(M.guardVisual){
        /* テーマが自前の「守りの意匠」を持っている場合はそれを使う
           (鍵束の番人の鍵束)。既に自分の親へ足されているので g.add はしない。
           updateEnemies 側の扱い ―― 体幹が溜まるほど光り、70%で橙、
           ガードブレイクの予兆で白熱、崩れると垂れ下がる ―― は
           金属の盾と全く同じ経路のまま */
        shieldGroup = M.guardVisual;
        shieldMat = M.guardMat;
      } else {
        shieldMat = new THREE.MeshStandardMaterial({color:0xb8c4d8, roughness:0.35, metalness:0.75,
                      emissive:0x3a5aff, emissiveIntensity:0});
        shieldGroup = new THREE.Group();
        shieldGroup.position.set(0, 0.42, 0.34);
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.30,0.34,0.09,8), shieldMat);
        shield.rotation.z = Math.PI/2;
        shield.castShadow = true;
        shieldGroup.add(shield);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.09,8,6), shieldMat);
        boss.position.set(0, 0, 0.05);
        shieldGroup.add(boss);
        g.add(shieldGroup);
      }
    }

    // Contour only, and only the big forms: outlining every rag, fin and
    // gear on twenty enemies at once costs far more than it reads.
    // 村の敵(CH1-COMP W3)は、輪郭を決める大きな部品(外套・帽子のつば・網の束など)にだけ
    // userData.villageOutline を立てる ―― 印の無い部品は今までどおり線を付けない
    addOutline(g, {rim:false, filter:n=> n === body || n === head || n === snout || n.userData.villageOutline ||
                                          M.legs.some(l=> l.children.indexOf(n) >= 0)});
    // same "big forms only" filter as the outline above - a full silhouette
    // per rag/fin on a screen full of enemies isn't worth the draw calls
    addXrayShell(g, {filter:n=> n === body || n === head || n === snout || n.userData.villageOutline ||
                                 M.legs.some(l=> l.children.indexOf(n) >= 0)});

    // Phase C(#36): 名前付き中ボス級の個体は、既存のstrongMob(1.5倍)より
    // もう一段大きくして「ただの強い雑魚ではない」ことをシルエットで示す
    if(variant.midbossName) g.scale.setScalar(1.7);
    else if(variant.strongMob) g.scale.setScalar(1.5); // visually larger, doesn't affect hitboxes

    // テストモードのカカシ(訓練用の的、2026-08-31指示: 「上位職のデバッグ
    // がしづらいのでテストモードをタイトルから入れるように新装しましょう。
    // トレーニング空間とカカシを配置」)。獣型の見た目(脚・鼻先・テーマ
    // ごとの装飾)をすべて隠し、胴体(body)と頭(head)の2つだけを straw
    // 色のまま残して藁人形のシルエットに仕立て直す。ダメージ判定・被弾
    // 演出・体幹・ノックバックなど戦闘まわりの仕組みはここより上の
    // 通常の敵構築ロジックをそのまま使う(このブロックは見た目だけを
    // 差し替える後処理で、buildEnemy()の他の分岐には一切触れていない)
    if(variant.dummy){
      g.traverse(o=>{ if(o.isMesh) o.visible = false; });
      body.visible = true; head.visible = true; eyeL.visible = true; eyeR.visible = true;
      const woodMat = new THREE.MeshStandardMaterial({color:0x6a4a2e, roughness:0.85});
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.06,1.0,8), woodMat);
      post.position.y = 0.5; post.castShadow = true;
      g.add(post);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.9,6), woodMat);
      beam.rotation.z = Math.PI/2; beam.position.y = 0.55; beam.castShadow = true;
      g.add(beam);
      const hatMat = new THREE.MeshStandardMaterial({color:0xc9a24b, roughness:0.9});
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26,0.2,10), hatMat);
      hat.position.y = 0.26; hat.castShadow = true;
      neck.add(hat);
    }

    /* 視界制限(core/enemy-visibility.js)用に、この個体のxrayシェルを
       集めておく。addXrayShell() が付ける「壁の向こうでも光る輪郭」は
       今まで無条件に表示されていて、「壁の向こうに敵がいるかもしれない」
       という探索の緊張感を丸ごと打ち消していた。個体ごとに on/off する
       ために参照を持つ ―― マテリアルは全個体で共有されている
       (xrayMat() のシングルトン)ので、不透明度では個体差を出せない */
    const xrayShells = [];
    g.traverse(n=>{ if(n.userData.isXray) xrayShells.push(n); });

    g.position.copy(pos);
    // 飛行敵は基準高度そのものを上げる。updateMobAnim が baseYOf(en)
    // = basePos.y を土台に描くので、AIには一切触らずに浮かせられる
    if(variant.flying) g.position.y = variant.flyHeight || 1.6;
    scene.add(g);
    return {
      group:g, body, mob:M, flinch:0, hitDir:null,
      // 視界制限の状態(updateEnemyVisibility が毎フレーム更新する)
      xrayShells, visLevel:'visible', visAlpha:1, visMemoryT:0, visCheckT:0, visLos:true,
      finishable:false,
      // Phase C(#36): 名前付き中ボス。近づいた瞬間に一度だけ名乗り(update
      // Enemies)、撃破時に一度だけ短い余韻(finishEnemyDeath)を出す。
      // 本家ボスのようなdialogueOverlay/ゲートは使わず、既存のstrongMob/
      // guardianフラグの上に「名前と台詞」だけを足す軽量な仕組みにしてある
      midbossName: variant.midbossName || null, midbossAnnounced:false,
      midbossFlavor: variant.midbossFlavor || null,
      // the themes rescale the body, and hit/charge/breath reactions used to
      // stamp over that with hard-coded numbers - everything scales relative
      // to this now, so a stone mob stays blocky after it gets hit
      bodyScale:body.scale.clone(), strideT:Math.random()*6.28,
      // 近接判定を「敵の表面」基準にするため(Phase C)。村の敵(CH1-COMP W3)は胴の外接球では
      // 背丈に引っ張られるので、見た目の足元の広がり(M.hitRadius)をテーマ側が渡す
      hitRadius:M.hitRadius != null ? M.hitRadius : measureHitRadius(body),
      baseColor:variant.color,
      hpMax:Math.max(1, Math.round(variant.hp*_D.hp)), hp:Math.max(1, Math.round(variant.hp*_D.hp)),
      atk:Math.round(variant.atk*_D.atk), speed:variant.speed*_D.speed,
      dead:false, respawnT:0,
      basePos:g.position.clone(), wanderTarget:pos.clone(), wanderT:0,
      flashTO:null,
      // xp:0を明示した個体(Combat Test Arenaの検証用敵など)は0のまま扱う。
      // `variant.xp||10`だと0が10に化けてしまい、調整セッション中に
      // レベルが勝手に上がってしまっていた
      atkType, xp: variant.xp===0 ? 0 : Math.max(1, Math.round((variant.xp||10)*_D.xp)),
      goldBonus:[Math.round(_gb[0]*_D.gold), Math.round(_gb[1]*_D.gold)], projColor:variant.projColor, strongMob:!!variant.strongMob, isElectric:!!variant.isElectric, gateTag:variant.gateTag||null, roomTag:variant.roomTag||null,
      chargeState:'idle', chargeT:0, chargeDir:new THREE.Vector3(), hitCD:0, atkCD:0,
      /* パーティに対する敵対状態(core/enemy-aggro.js)。既存の en.triggered を
         そのまま使う ―― これまではボスにしか立っておらず、視界(交戦中の気配)・
         ハイライト・Combat Idle・コンバットカメラの「交戦中」分岐が通常モブに
         対して働いていなかった。
         訓練用のカカシ(variant.dummy)だけは最初から敵対済みで置く: 打ち込む
         ために存在する的であり、「プレイヤーが殴るまでサポートAIも打たない」
         という一般敵のルールを当てはめる対象ではないため */
      triggered: !!variant.dummy,
      // Leash(core/enemy-aggro.js)の猶予タイマー。敵対中に「十分遠い」
      // 状態が続いた秒数で、条件が外れると0へ戻る
      leashT:0,
      // 大怯み(体幹70%)による短い硬直の残り時間。通常敵だけが立てる
      // (core/enemy-tier.js、applyBigFlinchInterrupt)
      stunT:0,
      // 突進タイプの間合い/溜めの個体差(未指定ならupdateChargerAI側の
      // 既定値0.65秒/1.5秒が使われる)。Combat Test Arenaの
      // 「Windup Enemy」が振りかぶりを長く見せるために使う
      chargeTelegraphOverride: variant.chargeTelegraphOverride||null,
      chargeCooldownOverride: variant.chargeCooldownOverride||null,
      fireCharging:false, fireChargeT:0,
      // 体幹(怯み・ダウン): 数値インフレとは別軸のリソース。HPと違い技倆で削る。
      // ガード持ち(guardian)は削り合いのフェーズそのものが長い前提の敵なので、
      // 体幹ゲージも一回り大きくしてある(dealDamageToEnemyのガード減衰参照)
      posture:0, postureMax:mobPostureMax(variant, _D.hp),   // 55 / 強敵130 / ガード持ち×1.3(core/stagger-math.js、値は不変)
      knockedDown:false, knockdownT:0, postureGraceT:0, postureRecoveryDelayT:0, bigFlinched:false,
      /* Break → Execution Window(core/break-window.js、Phase 4)。
         体幹を崩した直後だけ開く短い窓。既存の knockedDown/knockdownT の
         内側に時間を切るだけで、新しいAIステートは足していない */
      execLeadT:0, execWindowT:0, execConsumed:false, executing:false, execBreakId:0,
      guardian:!!variant.guardian, shieldGroup, shieldMat, shieldBaseRot:0,
      /* 守護型強モブ(guardian && strongMob)のガードブレイク(core/guardian-break.js)。
         specialKind は将来 A突進型 / C異形型 を足す時の受け口で、今回は
         守護型('guard')だけが値を持つ。新しいAIステートは足していない ――
         guardBreak は既存の突進サイクル(telegraph→dash→cooldown)が
         「今回はガードブレイクである」ことを示すフラグにすぎない */
      specialKind: (variant.guardian && variant.strongMob) ? 'guard' : null,
      guardHoldT:0, guardBreakCD:0, guardBreak:false,
      // 新規敵タイプ用のフラグ(敵デザイン強化 #21): turret=台座固定・
      // ノックバック無効、turretRange=砲台の索敵距離(未指定なら既定値)
      turret:!!variant.turret, turretRange:variant.turretRange||null,
      /* 森の洋館の3種(Phase 5-A)が使う個体差。どれも既存AIの中の
         1行ぶんの分岐で、指定の無い敵(既存の全個体)は今までどおり
         素通りする ―― 新しいAIステートを増やさずに役割差を付けるための
         受け口(core/mansion-enemies.js が値を決める):
           shotWindupSec … 引き撃ちの溜めの長さ(侍女は影が集まるぶん長い)
           shotRootSec   … 撃った直後に動けない時間(侍女のパニッシュ窓)
           shotSfx/dashSfx … 既存SEキーの割り当て */
      shotWindupSec: variant.shotWindupSec || null,
      shotRootSec: variant.shotRootSec || null, shotRootT: 0,
      shotSfx: variant.shotSfx || null, dashSfx: variant.dashSfx || null,
      /* 使用人(atkType:'servant')の攻撃相。updateShadowServantAI が
         進める(既存の chargeState/ghostState と同じ位置づけ) */
      servantState: variant.atkType === 'servant' ? 'idle' : null,
      servantT:0, servantAttack:null, servantSweepCD:0, servantAtkCD:0, servantHit:false,
      servantRecoverOverride:0,
      /* 近接2択のプロファイル名(core/mansion-enemies.js MELEE_PROFILES)。
         未指定なら使用人。鍵束の番人だけ 'warden' を指す ―― 状態機械は
         同じで、攻撃表と間合いだけが別になる */
      meleeKind: variant.meleeKind || null,
      /* 黒衣の執事(Midboss / Phase 5-C)のフェーズと影移動。
         ボスの en.phase と同じ「HP閾値で1つ上がるだけ」の値で、
         フェーズを持たない敵では常に 1 のまま使われない */
      butlerPhase: variant.meleeKind === 'butler' ? 1 : 0,
      butlerStepCD:0, butlerStepTo:null, butlerStepSide:1, butlerFaded:false,
      candleColor: variant.candleColor || null,
      candleColorP2: variant.candleColorP2 || null,
      /* 旋回速度(core/enemy-facing.js resolveTurnRate)。未指定(null)は
         従来どおり既定値。番人だけ鈍くして「側面へ回る」を有効にする */
      turnRate: variant.turnRate != null ? variant.turnRate : null,
      /* 飛行敵インターフェース(Combat Feel Phase 5 / core/uppercut.js)。
         現時点で flying を立てる敵は Combat Test Arena の検証用個体だけ
         ―― 「将来飛行敵が追加された時に切り上げが対応できる」ための
         受け口を用意しておくのが目的で、本編に飛行敵は増やしていない。
         敵側は variant.flyHeight を指定するだけでこの仕組みに乗る */
      flying:!!variant.flying, flyHeight:variant.flying ? (variant.flyHeight||1.6) : 0,
      flyDropT:0, flyDropFrom:0,
      // 切り上げで浮いている間の状態(基準高度への上乗せ量と経過時間)
      liftPeak:0, liftT:0, liftDur:0
    };
  }

  function buildBoss(pos, cfg){
    cfg = Object.assign({
      /* 館の主(Phase 5-D)。HP・攻撃力・XP・報酬は既存のまま
         ―― フェーズが3つあるぶん戦闘時間は伸びるので、HPは増やさない(仕様21) */
      key:'mansionBoss', bodyColor:0x201c2c, emissive:0x140f1e, eyeColor:0xe8dcc0, auraColor:0xb08aff,
      projColor:0x9a6ae0,
      hpMax:620, atk:26, speed:1.6, xp:150,
      /* 洋館の主。何が起きたのかを説明する役ではない ―― 本人にも
         分かっていない、という一点だけをはっきりさせて退場させる。
         「怪異とは何だったのか」はこのシナリオの最後まで明かさない */
      dialogueName:'屋敷の主',
      dialogueLines:[
        '椅子に、人のかたちをした何かが座っている。よく仕立てられた上着を着ている。',
        '……客か。すまないな、もてなせる状態ではない。',
        'いつからこうなのか、聞かないでくれ。私にも分からんのだ。',
        '……ただ、ここから先へは通せない。それだけは、はっきりしている。'
      ],
      ambushDialogueLines:[
        '……そうか。話す気は、無いのだな。',
        'ならば構わん。どのみち、私に選べることは残っていない。'
      ],
      repeatDialogueLines:[
        '椅子の上で、見覚えのある影がゆっくりと顔を上げる。',
        '……また来たのか。私はまだ、ここに座っている。',
        '何度尋ねられても、答えは持っていないというのに。'
      ],
      clearName:'屋敷の主', clearFlavor:'上着だけが椅子に残された。中身がどこへ行ったのかは、誰にも分からない。',
      rewardLoot:{type:'gem', name:'主の袖飾り', icon:'💎', color:0xb08aff}
    }, cfg||{});
    const _D = difficultyFor(_spawnWorldKey);
    const g = new THREE.Group();
    // hide/metal texture (textures.js) instead of a flat colour fill - see
    // the same treatment on the player rig (buildPlayer() above). Bosses
    // are seen at a much bigger scale than the player, so a flat fill (or
    // a barely-tapered cylinder - see the HUMANOID branch below) reads even
    // cruder here than it did there.
    const bodyMat = applyBump(new THREE.MeshStandardMaterial({
      map: makeLeatherTexture(hexStr(cfg.bodyColor), 3, 3), roughness:0.5,
      emissive:cfg.emissive, emissiveIntensity:0.22}));
    const trimMat = applyBump(new THREE.MeshStandardMaterial({
      map: makeMetalTexture('#241018', 3, 1), roughness:0.6}));
    const eyeMat = new THREE.MeshBasicMaterial({color:cfg.eyeColor});
    const eyeGeo = new THREE.SphereGeometry(0.09,6,6);
    let body;
    let parts = null;   // named limbs, so each boss can have its own idle

    if(cfg.key==='ghostCaptain' && cfg.shipCh1){
      // 第一章の幽霊船の船長(GHOSTSHIP-REBUILD-002)。外套の人影・角灯・錨の鎖
      const fig = buildShipCaptainFigure(g, cfg, trimMat, eyeMat, eyeGeo);
      body = fig.body; parts = fig.parts;
    } else if(cfg.key==='ghostCaptain'){
      // --- GHOST: no legs, a torn trailing shroud, translucent ---
      const ghostMat = new THREE.MeshStandardMaterial({color:cfg.bodyColor, roughness:0.4,
        emissive:cfg.emissive, emissiveIntensity:0.5, transparent:true, opacity:0.72});
      body = new THREE.Mesh(new THREE.SphereGeometry(1.15,14,12), ghostMat);
      body.scale.set(1,1.35,1);
      body.position.y = 2.3; body.castShadow = true;
      g.add(body);
      // tattered hem: cones fanning down to a point instead of a base
      for(let i=0;i<7;i++){
        const a = (i/7)*Math.PI*2;
        const rag = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5+Math.random()*0.7, 5), ghostMat);
        rag.position.set(Math.cos(a)*0.62, 0.85, Math.sin(a)*0.62);
        rag.rotation.x = Math.PI;
        g.add(rag);
      }
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.6,12,10), ghostMat);
      head.position.y = 3.5; g.add(head);
      // captain's tricorn, so it still reads as the captain
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.85,0.42,3), trimMat);
      hat.position.y = 4.0; hat.rotation.y = Math.PI/6; g.add(hat);
      [-0.22,0.22].forEach(x=>{
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 3.55, 0.5); g.add(eye);
      });
      // a hooked hand where a drowned captain's arm trails off into the
      // shroud, and a scabbarded cutlass at the hip - the dialogue calls
      // him barnacled and armed, neither of which the body alone showed
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16,0.045,6,10,Math.PI*1.4), trimMat);
      hook.position.set(0.85, 2.55, 0.3); hook.rotation.set(0,0.3,Math.PI*0.65); g.add(hook);
      const cutlass = new THREE.Mesh(new THREE.BoxGeometry(0.08,1.1,0.22), trimMat);
      cutlass.position.set(-0.7, 2.2, 0.4); cutlass.rotation.z = 0.5; g.add(cutlass);
      // barnacles: small pale bumps scattered on the body/shroud
      const barnacleMat = new THREE.MeshStandardMaterial({color:0x9aa898, roughness:0.9});
      const barnacleSpots = [[0.5,2.7,0.75],[-0.6,2.9,0.6],[0.3,1.9,0.85],[-0.35,1.6,0.7],[0.55,3.3,0.4]];
      barnacleSpots.forEach(([x,y,z])=>{
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.09+Math.random()*0.05,6,5), barnacleMat);
        b.position.set(x,y,z); g.add(b);
      });

    } else if(cfg.key==='waterwayTurtle'){
      // --- TURTLE: wide domed shell, four stubby legs, long low neck ---
      const shellMat = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(cfg.bodyColor), 4, 4), roughness:0.65,
        emissive:cfg.emissive, emissiveIntensity:0.3}));
      body = new THREE.Mesh(new THREE.SphereGeometry(2.1,16,12), shellMat);
      body.scale.set(1,0.55,1.15);
      body.position.y = 1.5; body.castShadow = true;
      g.add(body);
      // shell plates
      const plateMat = applyBump(new THREE.MeshStandardMaterial({map: makeMetalTexture('#0f2a24', 2, 2), roughness:0.8}));
      for(let i=0;i<6;i++){
        const a=(i/6)*Math.PI*2;
        const pl = new THREE.Mesh(new THREE.ConeGeometry(0.42,0.42,6), plateMat);
        pl.position.set(Math.cos(a)*1.15, 2.35, Math.sin(a)*1.3);
        g.add(pl);
      }
      // legs/neck lathed from the player's calf/forearm profiles instead of
      // barely-tapered cylinders - see the HUMANOID branch above for why
      const limbMat = applyBump(new THREE.MeshStandardMaterial({map: makeLeatherTexture('#1e5a4a', 3, 2), roughness:0.7}));
      const clawGeo = new THREE.ConeGeometry(0.09,0.28,5);
      [[-1.3,1.3],[1.3,1.3],[-1.3,-1.3],[1.3,-1.3]].forEach(([x,z])=>{
        const leg = new THREE.Mesh(limbGeo(LIMB_PROFILE.calf, 0.46, 1.1, 8), limbMat);
        leg.position.set(x,0.55,z); leg.castShadow = true; g.add(leg);
        // a bare rounded stump for a foot read as a leg cut off mid-air -
        // three splayed claws give each leg something to actually stand on
        [-0.16,0,0.16].forEach(dx=>{
          const claw = new THREE.Mesh(clawGeo, trimMat);
          claw.position.set(x+dx, 0.05, z + (z>0?0.2:-0.2));
          claw.rotation.x = z>0 ? Math.PI*0.42 : -Math.PI*0.42;
          g.add(claw);
        });
      });
      const neck = new THREE.Mesh(limbGeo(LIMB_PROFILE.forearm, 0.44, 1.5, 8), limbMat);
      neck.position.set(0,1.5,1.9); neck.rotation.x = 0.85; g.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.62,12,10), limbMat);
      head.position.set(0,2.0,2.6); head.castShadow = true; g.add(head);
      // beak: without it the head was just a smooth ball, indistinguishable
      // from the shell plates at a glance
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.22,0.5,6), trimMat);
      beak.position.set(0, 1.94, 3.14); beak.rotation.x = Math.PI/2; g.add(beak);
      [-0.24,0.24].forEach(x=>{
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 2.15, 3.1); g.add(eye);
      });

    } else if(cfg.key==='templeGuardian'){
      // --- COLOSSUS: cut from the temple itself. Blocky, no neck, carved
      //     runes, and a ring of broken masonry orbiting where a head should be.
      // makeMetalTexture's scratches/speckle double as a passable weathered-
      // rock surface here - there's no dedicated stone generator at
      // character scale, and this reads close enough to cracked, worn stone
      const stoneMat = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(cfg.bodyColor), 3, 3), roughness:0.85,
        emissive:cfg.emissive, emissiveIntensity:0.2}));
      const runeMat = new THREE.MeshBasicMaterial({color:cfg.eyeColor});
      body = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.0, 1.9), stoneMat);
      body.position.y = 2.7; body.castShadow = true; g.add(body);
      // shoulders are two slabs, deliberately mismatched like broken stone
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(1.3,1.3,1.5), stoneMat);
      shoulderL.position.set(-1.9, 3.7, 0); shoulderL.castShadow = true; g.add(shoulderL);
      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(1.5,1.1,1.5), stoneMat);
      shoulderR.position.set( 1.9, 3.6, 0); shoulderR.castShadow = true; g.add(shoulderR);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.95,2.6,0.95), stoneMat);
      armL.position.set(-1.9, 2.1, 0); armL.castShadow = true; g.add(armL);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(1.1,2.8,1.1), stoneMat);
      armR.position.set( 1.9, 2.0, 0); armR.castShadow = true; g.add(armR);
      [-0.75,0.75].forEach(x=>{
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95,1.4,1.0), stoneMat);
        leg.position.set(x,0.7,0); leg.castShadow = true; g.add(leg);
      });
      // no head: a carved rune-eye set into the chest slab, with a glowing
      // crystal core behind it - the flat rune alone read as a decal on a
      // stone box rather than something with the boss's power inside it
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.8,0.22,0.1), runeMat);
      eye.position.set(0, 3.3, 0.98); g.add(eye);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32,0), new THREE.MeshStandardMaterial({
        color:cfg.eyeColor, emissive:cfg.eyeColor, emissiveIntensity:0.9, roughness:0.25, flatShading:true}));
      core.position.set(0, 2.7, 1.02); g.add(core);
      for(let i=0;i<3;i++){
        const band = new THREE.Mesh(new THREE.BoxGeometry(2.0,0.12,0.08), runeMat);
        band.position.set(0, 1.9 + i*0.45, 0.96); g.add(band);
      }
      // corner chips: small dark notches let into the body/shoulder edges,
      // so the stone reads as broken/weathered instead of factory-cut
      const chipMat = new THREE.MeshStandardMaterial({color:0x1a1712, roughness:0.95});
      const chipSpots = [[-1.35,3.9,0.7],[1.55,4.0,-0.6],[-1.0,1.7,0.85],[0.95,3.6,0.85],[-1.85,2.4,0.4]];
      chipSpots.forEach(([x,y,z])=>{
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.22+Math.random()*0.16,0.18+Math.random()*0.14,0.16), chipMat);
        chip.position.set(x,y,z); chip.rotation.y = Math.random()*Math.PI; g.add(chip);
      });
      // orbiting masonry, animated later - irregular sizes/proportions
      // instead of uniform cubes, so it reads as rubble rather than blocks
      const halo = new THREE.Group();
      halo.position.y = 4.6; g.add(halo);
      const shards = [];
      const shardSizes = [[0.6,0.6,0.6],[0.42,0.7,0.5],[0.55,0.4,0.62],[0.68,0.5,0.4],[0.46,0.46,0.75]];
      for(let i=0;i<5;i++){
        const a = (i/5)*Math.PI*2;
        const sh = new THREE.Mesh(new THREE.BoxGeometry(...shardSizes[i]), stoneMat);
        sh.position.set(Math.cos(a)*2.1, Math.sin(a*1.7)*0.3, Math.sin(a)*2.1);
        sh.rotation.set(Math.random()*0.6, Math.random()*Math.PI, Math.random()*0.6);
        halo.add(sh); shards.push(sh);
      }
      parts = {kind:'colossus', armL, armR, halo, shards, shoulderL, shoulderR, eye};

    } else if(cfg.key==='conservatoryBloom'){
      // --- BLOOM: rooted, no legs. Petals that open and shut, a lamprey maw,
      //     and vines that writhe instead of arms.
      // makeLeatherTexture's mottling/creases double as a passable organic
      // skin here - close enough to a fleshy petal/stalk surface, and it's
      // the same generator the player's cloth already uses
      const petalMat = applyBump(new THREE.MeshStandardMaterial({
        map: makeLeatherTexture(hexStr(cfg.bodyColor), 2, 2), roughness:0.55,
        emissive:cfg.emissive, emissiveIntensity:0.25, side:THREE.DoubleSide}));
      const stemMat = applyBump(new THREE.MeshStandardMaterial({map: makeLeatherTexture('#2f6b3c', 2, 3), roughness:0.8}));
      const mawMat = new THREE.MeshStandardMaterial({color:0x3a0e1e, roughness:0.4,
        emissive:0x8a1030, emissiveIntensity:0.5});
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.9,1.6,2.6,10), stemMat);
      stem.position.y = 1.3; stem.castShadow = true; g.add(stem);
      // thorns down the stem - a bare tapered cylinder read as a tree
      // trunk rather than something carnivorous
      const thornGeo = new THREE.ConeGeometry(0.1,0.4,5);
      for(let i=0;i<8;i++){
        const a = (i/8)*Math.PI*2 + (i%2)*0.3;
        const y = 0.3 + (i%3)*0.7;
        const r = 0.9 + (2.6-y)*0.27;   // matches the stem's own taper
        const thorn = new THREE.Mesh(thornGeo, stemMat);
        thorn.position.set(Math.cos(a)*r, y, Math.sin(a)*r);
        thorn.rotation.z = Math.PI/2; thorn.rotation.y = -a;
        g.add(thorn);
      }
      // a low ring of budding sprouts around the base, so the bloom looks
      // like it grew out of something rather than floating on a bare cone
      for(let i=0;i<6;i++){
        const a = (i/6)*Math.PI*2 + 0.5;
        const bud = new THREE.Mesh(new THREE.ConeGeometry(0.28,0.7,5), petalMat);
        bud.position.set(Math.cos(a)*1.7, 0.35, Math.sin(a)*1.7);
        bud.rotation.x = Math.PI*0.12; bud.rotation.y = a;
        bud.castShadow = true; g.add(bud);
      }
      body = new THREE.Mesh(new THREE.SphereGeometry(1.5,14,12), mawMat);
      body.position.y = 3.2; body.castShadow = true; g.add(body);
      // ring of petals, each hinged so they can close over the maw - every
      // other petal gets a slightly darker tint of the same material so the
      // ring doesn't read as one uniform stamped shape repeated seven times
      const petalMatAlt = petalMat.clone();
      petalMatAlt.color.multiplyScalar(0.8);
      const petals = [];
      for(let i=0;i<7;i++){
        const a = (i/7)*Math.PI*2;
        const hinge = new THREE.Group();
        hinge.position.set(0, 3.2, 0);
        hinge.rotation.y = a;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.9, 5), i%2 ? petalMatAlt : petalMat);
        petal.position.set(0, 0.9, 1.5);
        petal.rotation.x = -0.75;
        petal.castShadow = true;
        hinge.add(petal);
        g.add(hinge);
        petals.push(hinge);
      }
      // teeth around the maw
      for(let i=0;i<10;i++){
        const a=(i/10)*Math.PI*2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.14,0.6,4), petalMat);
        tooth.position.set(Math.cos(a)*1.25, 3.9, Math.sin(a)*1.25);
        tooth.rotation.x = Math.PI;
        g.add(tooth);
      }
      const pistil = new THREE.Mesh(new THREE.SphereGeometry(0.42,10,8), eyeMat);
      pistil.position.y = 3.6; g.add(pistil);
      // vines, animated later
      const vines = [];
      for(let i=0;i<4;i++){
        const a = (i/4)*Math.PI*2 + 0.4;
        const vine = new THREE.Group();
        vine.position.set(Math.cos(a)*1.3, 0.5, Math.sin(a)*1.3);
        for(let k=0;k<4;k++){
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.26-k*0.04, 0.3-k*0.04, 1.0, 6), stemMat);
          seg.position.set(0, 0.5 + k*0.9, 0);
          seg.castShadow = true;
          vine.add(seg);
        }
        g.add(vine); vines.push(vine);
      }
      parts = {kind:'bloom', petals, vines, pistil, stem};

    } else if(cfg.key==='towerWarden'){
      // --- CLOCKWORK: a gear for a torso, clock hands for arms, a pendulum
      //     where legs would be, and a working face that keeps the wrong time.
      const brass = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture(hexStr(cfg.bodyColor), 4, 1), roughness:0.35,
        metalness:0.8, emissive:cfg.emissive, emissiveIntensity:0.25}));
      const ironMat = applyBump(new THREE.MeshStandardMaterial({map: makeMetalTexture('#2a2620', 3, 1), roughness:0.7, metalness:0.5}));
      const faceMat = new THREE.MeshStandardMaterial({color:0xf0e2b0, roughness:0.3,
        emissive:0xffd27a, emissiveIntensity:0.45});
      body = new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,0.6,16), brass);
      body.rotation.x = Math.PI/2;
      body.position.y = 2.6; body.castShadow = true; g.add(body);
      // gear teeth around the torso
      for(let i=0;i<12;i++){
        const a=(i/12)*Math.PI*2;
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.34,0.34,0.5), brass);
        t.position.set(Math.cos(a)*1.75, 2.6 + Math.sin(a)*1.75, 0);
        t.rotation.z = a;
        body.parent === g && g.add(t);
      }
      // an inner gear ring, smaller and set slightly forward, so the torso
      // reads as layered machinery instead of one flat disc with teeth
      const innerGear = new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.05,0.5,12), ironMat);
      innerGear.rotation.x = Math.PI/2; innerGear.position.set(0, 2.6, 0);
      innerGear.castShadow = true; g.add(innerGear);
      // pendulum instead of legs - a chained rod, not a bare cylinder
      const pend = new THREE.Group();
      pend.position.y = 2.4; g.add(pend);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,2.2,6), ironMat);
      rod.position.y = -1.1; pend.add(rod);
      const linkGeo = new THREE.TorusGeometry(0.13,0.045,6,10);
      for(let i=0;i<5;i++){
        const link = new THREE.Mesh(linkGeo, ironMat);
        link.position.y = -0.15 - i*0.42;
        link.rotation.x = i%2 ? Math.PI/2 : 0;
        pend.add(link);
      }
      const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.75,0.75,0.22,14), brass);
      bob.rotation.x = Math.PI/2; bob.position.y = -2.2; bob.castShadow = true; pend.add(bob);
      // a rivet ring set into the bob's front face, echoing the torso's
      // gear teeth - the bob is a cylinder rotated to face the camera, so
      // the ring sits in its local XY plane, just proud of the face
      for(let i=0;i<8;i++){
        const a=(i/8)*Math.PI*2;
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.06,6,5), ironMat);
        rivet.position.set(Math.cos(a)*0.6, -2.2 + Math.sin(a)*0.6, 0.13);
        pend.add(rivet);
      }
      // arms are clock hands
      const handL = new THREE.Group(); handL.position.set(-1.5, 2.9, 0.4); g.add(handL);
      const handR = new THREE.Group(); handR.position.set( 1.5, 2.9, 0.4); g.add(handR);
      [[handL,2.2,0.16],[handR,3.0,0.13]].forEach(([grp,len,w])=>{
        const arm = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, len), brass);
        arm.position.z = len/2; arm.castShadow = true; grp.add(arm);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(w*1.9, 0.5, 4), brass);
        tip.position.z = len; tip.rotation.x = Math.PI/2; grp.add(tip);
      });
      // the face, with hands that keep moving
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.85,0.85,0.22,18), faceMat);
      face.rotation.x = Math.PI/2; face.position.set(0, 4.2, 0.35);
      face.castShadow = true; g.add(face);
      const dialH = new THREE.Mesh(new THREE.BoxGeometry(0.09,0.5,0.06), ironMat);
      dialH.position.set(0, 4.45, 0.5); g.add(dialH);
      const dialM = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.72,0.06), ironMat);
      dialM.position.set(0, 4.56, 0.5); g.add(dialM);
      [-0.3,0.3].forEach(x=>{
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 4.25, 0.52); g.add(eye);
      });
      parts = {kind:'clockwork', pend, handL, handR, face, dialH, dialM, gear:body};
      // 止刻の残響(時計塔のボス)だけ: 背の歯車の光輪と、遅れて付いてくる管理人の影(ENEMY-VISUAL-001)
      if(cfg.key === 'towerWarden') Object.assign(parts, dressWardenFlair(g, cfg));

    } else if(cfg.key==='mansionBoss'){
      /* --- 館の主(Boss / Phase 5-D) ---
         森の洋館の「影が人から離れていく」を完成させるボス。怪物にはしない
         (仕様2): 顔も人のかたちも最後まで残し、巨大化もさせない。格は
         体格ではなく仕立ての良さで示す ―― 執事(黒衣・細身)の延長線上に
         いることが一目で分かるシルエットにする。

         影(M.lordShade)は本体と同じグループの子として持つ。Phase 2 で
         **en.group そのものが影の側へ移り**、本体は世界に固定された
         見た目だけの分身として残る(07-ai-combat.js updateMansionLordAI)。
         敵オブジェクトは最後までひとつなので、影を殴っても本体を殴っても
         同じ en.hp が減る(仕様23)し、ターゲット・HPバー・当たり判定は
         既存のまま影へ付いてくる(仕様24)。 */
      const coatMat = applyBump(new THREE.MeshStandardMaterial({
        map: makeLeatherTexture(hexStr(cfg.bodyColor), 3, 4), roughness:0.52,
        emissive:cfg.emissive, emissiveIntensity:0.18}));
      const coatFlat = coatMat.clone(); coatFlat.flatShading = true;
      const silkMat = applyBump(new THREE.MeshStandardMaterial({
        map: makeMetalTexture('#b8ae90', 3, 2), roughness:0.45, metalness:0.25}));
      const goldMat = new THREE.MeshStandardMaterial({color:0xb8943f, roughness:0.32, metalness:0.78});
      const skinMat = new THREE.MeshStandardMaterial({color:0xc2ae98, roughness:0.88});
      const shadeMat = mansionShadowMat(0x08060e);

      /* ---- 本体(館の主) ---- */
      const lord = new THREE.Group();
      body = new THREE.Mesh(limbGeo(TORSO_PROFILE.male, 0.70, 1.65, 12), coatMat);
      body.position.y = 2.05; body.castShadow = true;
      lord.add(body);
      // 装飾帯とボタン列。仕立ての良さはここで出す
      const sash = new THREE.Mesh(limbGeo(CUFF_PROFILE, 0.78, 0.22, 10), goldMat);
      sash.position.y = 1.52; sash.castShadow = true; lord.add(sash);
      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.30, 1.35, 0.10), silkMat);
      placket.position.set(0, 2.10, 0.52); lord.add(placket);
      for(let i=0;i<4;i++){
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.055,0.035,8), goldMat);
        btn.rotation.x = Math.PI/2;
        btn.position.set(0, 1.62 + i*0.34, 0.60); lord.add(btn);
      }
      // 高い立ち襟
      const collar = new THREE.Mesh(limbGeo(CUFF_PROFILE, 0.48, 0.42, 10), silkMat);
      collar.position.y = 2.92; collar.castShadow = true; lord.add(collar);
      // 床すれすれまで届く長いコート。裾が広がるぶんで solidR 2.0 を満たす
      const skirt = new THREE.Mesh(makeLoft({sections:[
        {y:1.70, points:[[-0.62,-0.40],[0.62,-0.40],[0.62,0.40],[-0.62,0.40]]},
        {y:0.90, points:[[-0.95,-0.62],[0.95,-0.62],[0.95,0.62],[-0.95,0.62]]},
        {y:0.06, points:[[-1.28,-0.86],[1.28,-0.86],[1.28,0.86],[-1.28,0.86]]},
      ], closedTop:true, closedBottom:true}), coatFlat);
      skirt.castShadow = true; lord.add(skirt);
      // 後ろへ流れる裾。歩かなくても「布を纏っている」ことが読める
      [-0.42, 0.42].forEach(x=>{
        const trail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.08), coatFlat);
        trail.position.set(x, 0.86, -0.92);
        trail.rotation.x = -0.12;
        trail.castShadow = true; lord.add(trail);
      });
      // 腕。杖を持つ右腕は肘から先を別ピボットにして振れるようにする
      const armPivots = {};
      [[-1,'L'],[1,'R']].forEach(([sgn,tag])=>{
        const shoulder = new THREE.Group();
        shoulder.position.set(sgn*0.66, 2.70, 0);
        const upper = new THREE.Mesh(limbGeo(LIMB_PROFILE.upper, 0.20, 0.80, 9), coatMat);
        upper.position.y = -0.40; upper.castShadow = true; shoulder.add(upper);
        const fore = new THREE.Group();
        fore.position.y = -0.80;
        const foreMesh = new THREE.Mesh(limbGeo(LIMB_PROFILE.upper, 0.17, 0.74, 9), coatMat);
        foreMesh.position.y = -0.37; foreMesh.castShadow = true; fore.add(foreMesh);
        const cuff = new THREE.Mesh(limbGeo(CUFF_PROFILE, 0.21, 0.13, 8), silkMat);
        cuff.position.y = -0.68; fore.add(cuff);
        shoulder.add(fore);
        lord.add(shoulder);
        armPivots['arm'+tag] = shoulder;
        armPivots['fore'+tag] = fore;
      });
      /* 杖。Phase 1 の主武器で、振り上げが予兆になる(仕様6-A)。
         装飾の握りに小さな宝玉を付け、予兆で光らせる */
      const cane = new THREE.Group();
      cane.position.set(0, -0.72, 0.04);
      const caneRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.95, 7), goldMat);
      caneRod.position.y = -0.80; caneRod.castShadow = true; cane.add(caneRod);
      const caneHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat);
      caneHead.position.y = 0.16; cane.add(caneHead);
      const caneGemMat = new THREE.MeshBasicMaterial({color:cfg.auraColor});
      const caneGem = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), caneGemMat);
      caneGem.position.y = 0.16; caneGem.userData.noOutline = true; cane.add(caneGem);
      armPivots.foreR.add(cane);
      // 頭。顔・髪・わずかな影の侵食。怪物にはしない
      const head = new THREE.Mesh(limbGeo(HEAD_PROFILE.male, 0.52, 0.95, 9), skinMat);
      head.position.y = 3.42; head.castShadow = true; lord.add(head);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.34, 0.68), coatFlat);
      hair.position.set(0, 3.82, -0.04); lord.add(hair);
      [-0.19,0.19].forEach(x=>{
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 3.44, 0.42); lord.add(eye);
      });
      const faceShade = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 8), shadeMat);
      faceShade.scale.set(0.40, 0.9, 0.9);
      faceShade.position.set(-0.30, 3.40, 0.06);
      lord.add(faceShade);
      g.add(lord);

      /* ---- 影 ----
         「黒い半透明の人形が横にいるだけ」にはしない(仕様4):
         本体より一回り大きく、姿勢が低く、腕が長い。腕は本体とは
         別のピボットで動くので、同じ動きを真似るのではなく
         「影だけが先に動く/遅れて動く」が作れる。 */
      const shade = new THREE.Group();
      const shTorso = new THREE.Mesh(limbGeo(TORSO_PROFILE.male, 0.84, 1.55, 10), shadeMat);
      shTorso.position.y = 1.62; shade.add(shTorso);
      const shHead = new THREE.Mesh(new THREE.SphereGeometry(0.50, 10, 8), shadeMat);
      shHead.scale.set(1, 0.92, 0.82);
      shHead.position.y = 2.72; shade.add(shHead);
      // 低い姿勢: 腰から下は地面へ溶ける裾にして、脚は作らない
      const shSkirt = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.30, 8), shadeMat);
      shSkirt.position.y = 0.62; shSkirt.rotation.x = Math.PI; shade.add(shSkirt);
      const shArms = {};
      [[-1,'L'],[1,'R']].forEach(([sgn,tag])=>{
        const pivot = new THREE.Group();
        pivot.position.set(sgn*0.80, 2.30, 0);
        pivot.rotation.z = sgn * -0.12;
        const up = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.155, 1.05, 7), shadeMat);
        up.position.y = -0.52; shade.add(pivot); pivot.add(up);
        const elb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 7), shadeMat);
        elb.position.y = -1.05; pivot.add(elb);
        const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.10, 1.20, 7), shadeMat);
        lo.position.y = -1.66; pivot.add(lo);
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.46, 6), shadeMat);
        claw.position.y = -2.48; claw.rotation.x = Math.PI; pivot.add(claw);
        shArms['arm'+tag] = pivot;
      });
      shade.traverse(o=>{ if(o.isMesh) o.userData.noOutline = true; });
      shade.scale.setScalar(1.12);        // 本体より一回り大きい
      shade.position.set(0, 0, -0.30);    // Phase 1 は足元(やや後ろ)
      g.add(shade);
      // 足元の影。既存の洋館ヘルパーをそのまま使う
      const shadeDisc = mansionGroundShadow(g, 1.55, 0x07060c);

      parts = {kind:'lord', lord, shade, shadeDisc, cane, caneGem, caneGemMat,
               head, faceShade, shadeMat,
               armL:armPivots.armL, armR:armPivots.armR,
               foreL:armPivots.foreL, foreR:armPivots.foreR,
               shArmL:shArms.armL, shArmR:shArms.armR,
               shTorso, shHead,
               lordHome:{x:0, y:0, z:0}, shadeHome:{x:0, y:0, z:-0.30}};

    } else if(cfg.key==='duskEcho'){
      /* --- 村の残響(宵待ちの村 / CH1-COMP W3): 水の裾から起き上がる、村の記憶が重なった人の形 ---
         作りは 14-dungeon-duskvillage.js の buildDuskEchoBody(分身と共有する部品の名前もそちら)。
         汎用の人型(角・鎧・革)は使わない。マットで、光源は足さない(オーラは下の 1 つのまま) */
      const echo = buildDuskEchoBody(g, cfg, eyeMat, eyeGeo);
      body = echo.body;
      parts = echo.parts;

    } else {
      // --- HUMANOID: shoulders, arms and legs, a clear person silhouette ---
      // Lathed from the same profile tables the player rig uses
      // (05-rendering-rig.js) instead of near-uniform cylinders - at boss
      // scale a barely-tapered cylinder reads as a log even more than it
      // did on the player before that same fix. flatShading on the head
      // for the same reason the player's is: a low-segment lathe needs
      // per-face normals to actually look faceted rather than smoothly
      // round (see the comment on skinMatFlat in buildPlayer()).
      const bodyMatFlat = bodyMat.clone(); bodyMatFlat.flatShading = true;
      // trimMat's own faceted-armor twin (see bodyMatFlat above) - shared by
      // every hard-edged accessory added below instead of the smoothly
      // rounded default, so pauldron/vambrace/greave/belt actually read as
      // plate rather than blending into the cloth they sit on
      const trimMatFlat = trimMat.clone(); trimMatFlat.flatShading = true;
      body = new THREE.Mesh(limbGeo(TORSO_PROFILE.male, 0.95, 1.9, 12), bodyMat);
      body.position.y = 2.0; body.castShadow = true;
      g.add(body);
      // waist belt: the same lathed cuff the player's vambrace/greave use,
      // just wider - without it the torso was one bare tapered shape from
      // collar to hip with nothing to break up the silhouette
      const belt = new THREE.Mesh(limbGeo(CUFF_PROFILE, 1.0, 0.24, 10), trimMatFlat);
      belt.position.y = 1.35; belt.castShadow = true; g.add(belt);
      const shoulders = new THREE.Mesh(new THREE.BoxGeometry(2.5,0.5,0.9), trimMat);
      shoulders.position.y = 2.85; shoulders.castShadow = true; g.add(shoulders);
      [-1.15,1.15].forEach(x=>{
        const arm = new THREE.Mesh(limbGeo(LIMB_PROFILE.upper, 0.28, 1.7, 9), bodyMat);
        arm.position.set(x,1.9,0); arm.rotation.z = x>0 ? 0.16 : -0.16;
        arm.castShadow = true; g.add(arm);
        // pauldron: the player's own hex-cut shoulder dome (buildPlayer()),
        // reused here at boss scale - the shoulder bar alone left both arms
        // bare from socket to wrist
        const pauldron = new THREE.Mesh(limbGeo(PAULDRON_PROFILE, 0.5, 0.68, 6), trimMatFlat);
        pauldron.position.set(x, 2.62, 0); pauldron.castShadow = true; g.add(pauldron);
        // vambrace: same cuff as the player's forearm, near the wrist
        const vambrace = new THREE.Mesh(limbGeo(CUFF_PROFILE, 0.32, 0.16, 8), trimMatFlat);
        vambrace.position.set(x, 1.32, 0); vambrace.castShadow = true; g.add(vambrace);
        const leg = new THREE.Mesh(limbGeo(LIMB_PROFILE.thigh, 0.36, 1.2, 10), trimMat);
        leg.position.set(x*0.42,0.6,0); leg.castShadow = true; g.add(leg);
        // greave: same cuff as the player's shin, midway to the ankle
        const greave = new THREE.Mesh(limbGeo(CUFF_PROFILE, 0.4, 0.18, 8), trimMatFlat);
        greave.position.set(x*0.42, 0.32, 0); greave.castShadow = true; g.add(greave);
      });
      const head = new THREE.Mesh(limbGeo(HEAD_PROFILE.male, 0.62, 1.1, 8), bodyMatFlat);
      head.position.y = 3.35; head.castShadow = true; g.add(head);
      const hornGeo = new THREE.ConeGeometry(0.14,0.7,6);
      [-0.34,0.34].forEach(x=>{
        const horn = new THREE.Mesh(hornGeo, trimMat);
        horn.position.set(x, 3.85, 0.1); horn.rotation.x = -0.3; g.add(horn);
      });
      [-0.24,0.24].forEach(x=>{
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(x, 3.4, 0.55); g.add(eye);
      });
    }
    const aura = new THREE.PointLight(cfg.auraColor, 1.3, 9);
    aura.position.y = 2;
    g.add(aura);
    g.position.copy(pos);
    scene.add(g);
    addOutline(g);   // a boss is the thing you must be able to read
    addXrayShell(g); // ...including when a pillar or wall gets between you

    return {
      group:g, body, parts,
      bodyScale:body.scale.clone(),   // shells and shrouds aren't 1:1:1
      baseColor:cfg.bodyColor,
      hpMax:Math.round(cfg.hpMax*_D.hp), hp:Math.round(cfg.hpMax*_D.hp),
      atk:Math.round(cfg.atk*_D.atk), speed:cfg.speed*_D.speed,
      dead:false, respawnT:0,
      basePos:g.position.clone(), wanderTarget:pos.clone(), wanderT:0,
      flashTO:null,
      isBoss:true, solidR:cfg.solidR || 2.0, gateTag:cfg.gateTag || null,
      /* 近接判定用の体の半径(Phase C)。ボスは resolveBossCollision() の
         押し出しにより solidR より内側へ入れないので、「プレイヤーが立てる
         一番近い位置」= 体の表面そのもの。atkReach がボス側の間合いを
         solidR から導いているのと対称に、プレイヤー側の間合いも表面から
         測る。これが無いと、巨体に密着しているのに原点までの距離で弾かれ、
         盗賊(射程2.8)などはボスにほとんど攻撃が通らなかった */
      hitRadius: cfg.solidR || 2.0,
      // most bosses end their scenario; the clocktower's does not - beating it
      // only opens the way to the roof, and the leap is the real ending
      endsRun: cfg.endsRun !== false,
      // a boss that hands off to a set piece names it here; the victory
      // screen then rolls straight into that instead of offering the town
      afterDefeat: cfg.afterDefeat || null,
      // A boss can only strike from outside its own body. The push-out radius
      // is the closest the player can ever stand, so reach must clear it -
      // otherwise the boss shoves the player around forever and never attacks.
      // +0.2 reproduces the long-standing 2.2 for a normal 2.0-radius boss, so
      // no existing fight changes; only an oversized body needs more.
      atkReach: cfg.atkReach || Math.max(2.2, (cfg.solidR || 2.0) + 0.2),
      triggered:false, sneakAttacked:false, atkCD:0, xp:Math.round(cfg.xp*_D.xp), isElectric:!!cfg.isElectric,
      // 影弾の色(spawnEnemyFireball が読む)。未指定のボスは従来どおり既定色
      projColor: cfg.projColor || null,
      key:cfg.key, bossDoorKey:cfg.bossDoorKey || null,
      dialogueName:cfg.dialogueName, dialogueLines:cfg.dialogueLines,
      repeatDialogueLines:cfg.repeatDialogueLines,
      ambushDialogueLines:cfg.ambushDialogueLines,
      clearName:cfg.clearName, clearFlavor:cfg.clearFlavor, rewardLoot:cfg.rewardLoot,
      // 体幹(怯み・ダウン): ボスはHPに対して割合を小さく取り、短時間だけ大きな隙が生まれる
      posture:0, postureMax:bossPostureMax(cfg.hpMax, _D.hp),   // HPインフレを体幹ゲージの長さに直結させない(core/stagger-math.js)
      knockedDown:false, knockdownT:0, postureGraceT:0, postureRecoveryDelayT:0, bigFlinched:false,
      /* Break → Execution Window(core/break-window.js、Phase 4)。
         体幹を崩した直後だけ開く短い窓。既存の knockedDown/knockdownT の
         内側に時間を切るだけで、新しいAIステートは足していない */
      execLeadT:0, execWindowT:0, execConsumed:false, executing:false, execBreakId:0,
    };
  }

  /* =========================================================
     ボスPhase遷移の見た目演出(Phase C / #36)

     triggerBossPhaseSkill()(07-ai-combat.js)はHPが65%/30%を切った瞬間に
     「発光を上げる+範囲攻撃+トースト」という全ボス共通の演出を出すが、
     これだと戦騎士も母樹も同じ「光って強くなった」にしか見えず、新資料
     (敵・中ボス・ボスキャラクターデザイン刷新指示書)が求める
     「Phase2で身体が変質し、Phase3でその場所そのものと一体化していく」
     体験にならない。ここではbuildBoss()が返すen.parts(colossus/bloom/
     clockworkの名前付きサブパーツ)を使って、ボスごとに異なる変質を
     一度だけ加える。en.parts が無い(humanoid/ghost/turtle)ボストも、
     en.groupへ新しいメッシュを継ぎ足す形で対応した。
     ボスは撃破/ステージ遷移のたびにワールドごと作り直されるため、
     プレイヤーのjobDecorのような明示的な破棄(clearJobPromotionVisual
     相当)は不要 ―― シーン全体の再構築で自然に片付く。 */
  function applyBossPhaseVisual(en, phase){
    const g = en.group, p = en.parts;
    /* 館の主(mansionBoss)はここを通らない ―― フェーズ移行は
       triggerBossPhaseSkill() ではなく専用AI(updateMansionLordAI)の
       split/merge が受け持つ。以前ここにあった「触手腕を生やす」
       「影の爪と床の輪を静的に置く」は、Phase 5-D の
       「影そのものが身体から離れる」という見せ方と両立しないので外した。 */
    if(en.key==='ghostCaptain'){
      if(phase===2){
        // Phase2: 「背中から海洋生物が出現」―― 触手状のシルエットを背に生やす
        const tentMat = new THREE.MeshStandardMaterial({color:0x1a3a48, roughness:0.5,
          emissive:0x2a5a68, emissiveIntensity:0.4, transparent:true, opacity:0.8});
        for(let i=0;i<3;i++){
          const a = -0.5 + i*0.5;
          const tent = new THREE.Mesh(new THREE.ConeGeometry(0.13,1.3,5), tentMat);
          tent.position.set(Math.sin(a)*0.5, 2.6, -0.5);
          tent.rotation.set(-0.5+a*0.3, a, 0);
          g.add(tent);
        }
      } else if(phase===3){
        // Phase3: 「船長+海洋怪物+船の残骸が融合、巨大異形」―― 一回り大きくし、残骸を漂わせる
        g.scale.setScalar(1.22);
        const debrisMat = new THREE.MeshStandardMaterial({color:0x241e28, roughness:0.9});
        [[-1.4,2.0,0.6],[1.3,3.0,-0.5]].forEach(([x,y,z])=>{
          const plank = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.16,0.3), debrisMat);
          plank.position.set(x,y,z); plank.rotation.set(Math.random()*0.6,Math.random()*Math.PI,Math.random()*0.4);
          g.add(plank);
        });
      }

    } else if(en.key==='waterwayTurtle'){
      // 水路の主は資料でも既存の「悪意なき番人」路線が踏襲されているため
      // 大改造はせず、甲羅の発光と電撃の走りだけをPhaseごとに強める
      const arcMat = new THREE.MeshBasicMaterial({color:0x9a6ae0, transparent:true, opacity:0.7});
      const arcCount = phase===3 ? 3 : 2;
      for(let i=0;i<arcCount;i++){
        const a = (i/arcCount)*Math.PI*2 + phase;
        const arc = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.03, 4, 8, Math.PI*0.6), arcMat);
        arc.position.set(0, 1.2, 0);
        arc.rotation.set(Math.PI/2, 0, a);
        g.add(arc);
      }

    } else if(en.key==='templeGuardian' && p){
      if(phase===2){
        // Phase2: 「身体に古代文字が発光」―― 核の発光を強め、肩に発光ルーンを追加
        const runeMat = new THREE.MeshBasicMaterial({color:0xfff0a0});
        [[-1.9,3.9,0.6],[1.9,3.8,-0.6]].forEach(([x,y,z])=>{
          const rune = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.06), runeMat);
          rune.position.set(x,y,z); rune.rotation.y = x<0 ? 0.4 : -0.4;
          g.add(rune);
        });
        if(p.eye && p.eye.material) p.eye.material.color.set(0xffffff);
      } else if(phase===3){
        // Phase3: 「神殿と融合」―― 頭上の瓦礫(halo)を増やし、範囲を広げる
        if(p.halo && p.shards){
          for(let i=0;i<4;i++){
            const a = (i/4)*Math.PI*2 + 0.3;
            const sh = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.5), p.shards[0].material);
            sh.position.set(Math.cos(a)*3.0, Math.sin(a*1.5)*0.4, Math.sin(a)*3.0);
            sh.rotation.set(Math.random()*0.6, Math.random()*Math.PI, Math.random()*0.6);
            p.halo.add(sh);
          }
        }
        if(p.armL) p.armL.scale.set(1.1,1.1,1.1);
        if(p.armR) p.armR.scale.set(1.1,1.1,1.1);
      }

    } else if(en.key==='conservatoryBloom' && p){
      if(phase===2 && p.vines){
        // Phase2: 「根が腕のようになる」―― 蔓を長く太く、より腕らしく伸ばす
        p.vines.forEach(vine=>{ vine.scale.set(1.25, 1.4, 1.25); });
      } else if(phase===3){
        // Phase3: 「花が大きく開き、内部に無数の人間の顔」―― 花弁をさらに開き、
        // 内部に小さな発光する球(記憶の残滓を抽象化。生々しい顔は描かない)を灯す
        if(p.petals) p.petals.forEach(hinge=>{ hinge.rotation.x = -0.35; });
        const memMat = new THREE.MeshStandardMaterial({color:0xf0e8d0, emissive:0xf0e8d0, emissiveIntensity:0.8});
        for(let i=0;i<6;i++){
          const a = (i/6)*Math.PI*2;
          const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1,6,6), memMat);
          glow.position.set(Math.cos(a)*0.65, 3.3+Math.sin(a*2)*0.2, Math.sin(a)*0.65);
          g.add(glow);
        }
      }

    } else if(en.key==='towerWarden' && p){
      if(phase===2 && p.face){
        // Phase2: 「文字盤が割れる、中央に巨大な目」―― 文字盤を暗く染め、目を追加
        if(p.face.material) p.face.material.color.set(0x5a4a3a);
        const eyeCore = new THREE.Mesh(new THREE.SphereGeometry(0.22,10,8), new THREE.MeshStandardMaterial({
          color:0xffd27a, emissive:0xffd27a, emissiveIntensity:1.0}));
        eyeCore.position.set(0, 4.2, 0.62);
        g.add(eyeCore);
      } else if(phase===3){
        // Phase3: 「針が腕になる、巨大人型時計怪物に」―― 針(=腕)を長く太く伸ばす
        if(p.handL) p.handL.scale.set(1.35, 1.35, 1.5);
        if(p.handR) p.handR.scale.set(1.35, 1.35, 1.5);
      }

    } else if(en.key==='duskEcho'){
      /* 村の残響(宵待ちの村 / WORK 7)。humanoidデフォルト形状(parts無し)を
         そのまま使う。Phase2 で「村の記憶がいくつも混ざっている」ことを
         淡い球で見せ、Phase3 でその中心にもう一つだけ灯る ――
         誰か一人の姿にはしない(黒幕を作らない) */
      const memMat = new THREE.MeshStandardMaterial({color:0xd8ccc0, emissive:0xd8ccc0, emissiveIntensity:0.7, transparent:true, opacity:0.75});
      if(phase===2){
        for(let i=0;i<5;i++){
          const a = (i/5)*Math.PI*2;
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13,7,6), memMat);
          orb.position.set(Math.cos(a)*0.9, 2.2+Math.sin(i*1.7)*0.6, Math.sin(a)*0.9);
          g.add(orb);
        }
      } else if(phase===3){
        for(let i=0;i<8;i++){
          const a = (i/8)*Math.PI*2 + 0.3;
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15,7,6), memMat);
          orb.position.set(Math.cos(a)*1.15, 1.6+Math.sin(i*1.3)*0.9, Math.sin(a)*1.15);
          g.add(orb);
        }
        // 中心に小さな子供の輪郭(撃破直前、最終形態でここに焦点が合う)
        const childMat = new THREE.MeshStandardMaterial({color:0xf0e8dc, emissive:0xf0e8dc, emissiveIntensity:0.5});
        const child = new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.55,4,8), childMat);
        child.position.set(0, 2.0, 0);
        g.add(child);
      }
    }
  }

  // Classifies a world position into its owning scenario. Bounds are kept
  // deliberately tight so the mansion's 2F annex (x:-84..-56) and the
  // waterway (x:-123..-86) can't be confused with one another.
  /* The world used to be clamped to a single circle of radius groundSize/2
     centred on the origin - fine when everything lived around the mansion,
     but a dungeon placed far out gets silently sliced by it, and the symptom
     is an invisible wall with no collision box behind it.

     Bounds are now per world, and for the data-driven dungeons they are
     derived from the room tables themselves, so a room can never again be
     laid out somewhere the player is not allowed to stand. */
  let worldBounds = null;

  function boundsFromRooms(rooms, pad){
    let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity;
    rooms.forEach(r=>{
      x0=Math.min(x0,r.x0); x1=Math.max(x1,r.x1);
      z0=Math.min(z0,r.z0); z1=Math.max(z1,r.z1);
    });
    return {x0:x0-pad, x1:x1+pad, z0:z0-pad, z1:z1+pad};
  }

  function setWorldBounds(key){
    if(key==='conservatory')  worldBounds = boundsFromRooms(CONS_ROOMS, 6);
    else if(key==='temple')   worldBounds = boundsFromRooms(TEMPLE_ROOMS, 6);
    // 時計塔は床(slab)の表から: 部屋の表に無い隠し歯車庫(★3)・屋上・島も含める(CLOCKTOWER-001 のレビュー指摘)
    else if(key==='clocktower') worldBounds = boundsFromRooms(TOWER_SLABS, 10);
    else if(key==='duskvillage') worldBounds = boundsFromRooms(DUSK_ROOMS, 6);
    // 第一章の幽霊船(GHOSTSHIP-REBUILD-002)。部屋の表から
    else if(key==='ghostship' && gsActive) worldBounds = boundsFromRooms(GS_ROOMS, 4);
    // 道(WORK 11)。部屋の表を持たない屋外の一本道なので、直接座標で
    else if(key==='road2') worldBounds = Object.assign({}, ROAD2_BOUNDS);
    // テストモード(上位職デバッグ用)のトレーニング空間。他のどのダンジョン
    // とも重ならない、ずっと東(x>400)の未使用領域に置いてある
    // (worldKeyForPos参照)。専用の部屋テーブルは無いので直接座標を指定
    else if(key==='training') worldBounds = {x0:420, x1:490, z0:-26, z1:26};
    else                      worldBounds = null;   // fall back to the circle
  }

  function clampToWorldBounds(pos){
    if(worldBounds){
      const b = worldBounds;
      pos.x = Math.max(b.x0, Math.min(b.x1, pos.x));
      pos.z = Math.max(b.z0, Math.min(b.z1, pos.z));
      return;
    }
    const r = Math.sqrt(pos.x*pos.x + pos.z*pos.z);
    const maxR = groundSize/2 - 1.5;
    if(r > maxR){ pos.x *= maxR/r; pos.z *= maxR/r; }
  }

  function worldKeyForPos(p){
    const x = p.x, z = p.z;
    // テストモードのトレーニング空間: 他のどのダンジョンとも重ならない、
    // ずっと東(x>400)の未使用領域。conservatory側のx>170判定より先に
    // 判定しないと吸われてしまうため、他のどの分岐よりも先に置く
    // 道 — その先へ(ワールド 'road2')はトレーニング空間よりさらに東(x>900)。training の判定より先に
    if(x > 900) return 'road2';   // 道 — その先へ(ROAD-VISUAL-003、x 1000〜1200)
    if(x > 400) return 'training';
    // Phase D(#37): 宵待ちの村は他のどのダンジョンとも重ならない、
    // ずっと南(z>260)の未使用領域に置いてある。最初にこれだけ判定すれば、
    // x帯を気にせず(x>-46&&x<42&&z>28のghostship判定などと)衝突しない
    if(z > 260) return 'duskvillage';
    // the conservatory owns everything east of x=170; nothing else reaches it
    // (the temple's easternmost room ends at x=152)
    if(x > 170) return 'conservatory';
    // the clocktower owns the far west; the waterway stops at x=-135
    if(x < -150) return 'clocktower';
    // the temple owns everything north of z=-100 in this x band; nothing
    // else reaches it (the waterway's deepest level stops at x=-77.7)
    if(z < -100 && x > -76 && x < 160) return 'temple';
    if(x>-135 && x<-84) return 'waterway';          // pier, restroom and the whole underground (incl. the deeper level)
    if(x>-46 && x<42 && z>28) return 'ghostship';   // deck, hull, cargo hold, boss hold
    if(x>-10 && x<10 && z>4 && z<26) return 'tavern';
    return 'mansion';                               // forest, mansion, basement, 2F
  }

  /* =========================================================
