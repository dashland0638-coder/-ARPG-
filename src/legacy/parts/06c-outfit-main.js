// 新メイン衣装(第二世代)の組み立て
// (06c-outfit-main.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)
/* =========================================================
   CHARACTER-VISUAL-REBUILD-002(DEC-055、設計書 .ai/design/CHARACTER-VISUAL-REBUILD-002-design.md)

   方向性: 現代ファッション × 職業装備(オーバーサイズ・レイヤード・テック装備・大容量ギア・非対称・素材の混在)。
   PS1 の親しみのある顔(大きな目・太い髪の房)と 5 頭身(DEC-040)はそのまま。

   buildPlayerParts(06)が骨格・体・顔の土台を組んだ後、新衣装(state.outfit === 'main')のときだけ
   ここが呼ばれる。旧衣装の職の装飾は 06 が外してから呼ぶ(mainStripLegacyDecor)。

   描画の数: 部品は「親(ピボット)× Material」ごとに 1 つのメッシュへ結合する(MainKit)。輪郭線・X 線の
   シェルは 1 メッシュに 1 つずつ付くので、部品をいくつ足しても描画の数は親 × Material の数で決まる。

   衣装は見た目だけ。判定・ステータス・武器・モーション・ピボットには触れない。
   ========================================================= */

  /* ---- 旧衣装の装飾を外す(06 から呼ぶ) ---- */
  function mainTreeSnapshot(root){
    const s = new Set();
    root.traverse(o=> s.add(o));
    return s;
  }
  /* ranges: [[前の snapshot, 後の snapshot], ...]。その間に足された物を外す(体・腕・脚は範囲の外で作られる) */
  function mainStripLegacyDecor(group, ranges, hair){
    const added = new Set();
    ranges.forEach(([a, b])=> b.forEach(o=>{ if(!a.has(o)) added.add(o); }));
    added.forEach(o=>{ if(o.parent && !added.has(o.parent)) o.parent.remove(o); });
    // 旧衣装の髪の房(前髪・横・後ろ)。新衣装は 06c の房で組む。配列は空にして新しい房を入れる
    ['bangMeshes', 'sideHairMeshes', 'backHairMeshes'].forEach(k=>{
      const arr = hair[k];
      arr.forEach(m=>{ if(m.parent) m.parent.remove(m); });
      arr.length = 0;
    });
    const hw = hair.headwearMeshes;
    for(let i = hw.length - 1; i >= 0; i--) if(added.has(hw[i])) hw.splice(i, 1);
    playerMixerParts.mainStripped = added.size;
  }

  /* ---- 部品の結合(親 × Material ごとに 1 メッシュ) ---- */
  const _mkM = new THREE.Matrix4(), _mkQ = new THREE.Quaternion(), _mkE = new THREE.Euler(), _mkS = new THREE.Vector3(), _mkP = new THREE.Vector3();
  function mainGeoPrep(geo){
    let g = geo.index ? geo.toNonIndexed() : geo;
    if(g !== geo) geo.dispose();
    if(!g.attributes.normal) g.computeVertexNormals();
    if(!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    Object.keys(g.attributes).forEach(k=>{ if(k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); });
    g.morphAttributes = {};
    return g;
  }
  function makeMainKit(){
    const batches = new Map();
    let nextId = 0;
    const idOf = o => (o.userData.mainKitId ??= ++nextId);
    return {
      /* geo を p(位置)・r(回転、Euler XYZ)・s(拡大)で置いて、parent × mat の束へ入れる。tag: 'hair' | 'head' | null */
      add(geo, mat, parent, p, r, s, tag){
        if(!geo || !mat || !parent) return;
        _mkE.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
        _mkQ.setFromEuler(_mkE);
        _mkP.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
        if(typeof s === 'number') _mkS.set(s, s, s); else _mkS.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
        _mkM.compose(_mkP, _mkQ, _mkS);
        const g = mainGeoPrep(geo);
        g.applyMatrix4(_mkM);
        const key = idOf(parent) + ':' + mat.uuid + ':' + (tag || '');
        if(!batches.has(key)) batches.set(key, {parent, mat, tag, geos: []});
        batches.get(key).geos.push(g);
      },
      /* 束ごとに 1 メッシュ。tag の付いた束は頭と一緒に回るよう、06 の配列へ入れる(Look Rig のピボットへ移る) */
      flush(arrays){
        const out = [];
        batches.forEach(b=>{
          const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
          if(b.geos.length > 1) b.geos.forEach(g=> g.dispose());
          if(!geo) return;
          geo.computeBoundingSphere();
          const m = new THREE.Mesh(geo, b.mat);
          m.castShadow = true;
          m.userData.mainOutfit = true;
          b.parent.add(m);
          if(b.tag === 'hair') arrays.bangMeshes.push(m);
          else if(b.tag === 'head') arrays.headwearMeshes.push(m);
          out.push(m);
        });
        batches.clear();
        return out;
      },
    };
  }

  /* ---- 形の部品 ---- */
  /* 超楕円(指数 3.6、衣装の断面と同じ)の前面 / 背面の z。x が半幅の外なら 0 */
  function mainEllZ(hw, hd, x){
    const u = Math.min(1, Math.abs(x) / Math.max(1e-6, hw));
    return hd * Math.pow(Math.max(0, 1 - Math.pow(u, 3.6)), 1 / 3.6);
  }
  /* 段の表(y の降順)を y で補間した {hw, hd, dz} */
  function mainRingAt(rings, y){
    if(y >= rings[0].y) return rings[0];
    for(let i = 0; i < rings.length - 1; i++){
      const a = rings[i], b = rings[i + 1];
      if(y >= b.y){
        const t = (a.y - y) / Math.max(1e-6, a.y - b.y);
        return { y, hw: a.hw + (b.hw - a.hw) * t, hd: a.hd + (b.hd - a.hd) * t, dz: (a.dz || 0) + ((b.dz || 0) - (a.dz || 0)) * t, open: (a.open || 0) + ((b.open || 0) - (a.open || 0)) * t };
      }
    }
    return rings[rings.length - 1];
  }
  /* 帯(ストラップ・ハーネス)。pts = [[x, y, z], ...] の線に沿う、幅 w・厚み t の帯。面は facing(+1 前 / -1 後ろ)を向く */
  function mainStrap(pts, w, t, facing){
    const pos = [], idx = [];
    const f = facing || 1;
    for(let i = 0; i < pts.length; i++){
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const nx = -dy * w / 2, ny = dx * w / 2;
      const [x, y, z] = pts[i];
      pos.push(x + nx, y + ny, z + f * t, x - nx, y - ny, z + f * t, x + nx, y + ny, z - f * 0.002, x - nx, y - ny, z - f * 0.002);
      if(i > 0){
        const o = (i - 1) * 4, n = i * 4;
        const quad = (p, q, r, s)=> f > 0 ? idx.push(p, q, r, q, s, r) : idx.push(p, r, q, q, r, s);
        quad(o, o + 1, n, n + 1);           // 外の面
        quad(o + 2, o, n + 2, n);           // 縁
        quad(o + 1, o + 3, n + 1, n + 3);   // 縁
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  /* 角を丸めた箱(ポーチ・ケース)。BoxGeometry の分割点を半径 r の角へ寄せる */
  function mainRoundBox(w, h, d, r){
    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    const p = g.attributes.position, v = new THREE.Vector3();
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    for(let i = 0; i < p.count; i++){
      v.fromBufferAttribute(p, i);
      const c = new THREE.Vector3(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      const dvec = v.clone().sub(c);
      if(dvec.lengthSq() > 1e-12) v.copy(c.add(dvec.normalize().multiplyScalar(r)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  /* ---- 髪の房(大きな束、6 角の断面) ----
     locks: outfit-pattern.js MAIN_HAIR の [th, ph, len, wid, lift, back]。頭の外殻の楕円体の上に根元を置き、
     外へ出てから先端を lift(上下)・back(後ろ)へ曲げる。1 つの geometry にまとめる(描画 1 つ) */
  function mainHairGeometry(locks, c, R, headR){
    const pos = [], idx = [];
    const SEG = [0, 0.3, 0.62, 0.86, 1], SCALE = [0.9, 1.05, 0.82, 0.46, 0.05], SIDES = 6;
    const v3 = (x, y, z)=> new THREE.Vector3(x, y, z);
    locks.forEach(([th, ph, len, wid, lift, back])=>{
      const dir = v3(Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph));
      const base = v3(c.x + dir.x * R.x * 0.9, c.y + dir.y * R.y * 0.9, c.z + dir.z * R.z * 0.9);
      const n = v3(dir.x / R.x, dir.y / R.y, dir.z / R.z).normalize();
      const L = len * headR, W = wid * headR * 1.75;
      const tipDir = n.clone().add(v3(0, Math.tan(lift), 0)).add(v3(0, 0, -Math.tan(back))).normalize();
      const p0 = base, p1 = base.clone().addScaledVector(n, L * 0.16).addScaledVector(tipDir, L * 0.30), p2 = base.clone().addScaledVector(tipDir, L);
      const start = pos.length / 3;
      SEG.forEach((t, k)=>{
        const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, cc = t * t;
        const C = v3(0, 0, 0).addScaledVector(p0, a).addScaledVector(p1, b).addScaledVector(p2, cc);
        const T = v3(0, 0, 0).addScaledVector(p1.clone().sub(p0), 2 * (1 - t)).addScaledVector(p2.clone().sub(p1), 2 * t).normalize();
        let S = v3(0, 0, 0).crossVectors(T, n); if(S.lengthSq() < 1e-8) S.set(1, 0, 0); S.normalize();
        const N = v3(0, 0, 0).crossVectors(S, T).normalize();
        const w = W * SCALE[k] / 2;
        for(let i = 0; i < SIDES; i++){
          const ang = (i / SIDES) * Math.PI * 2;
          const q = C.clone().addScaledVector(S, Math.cos(ang) * w).addScaledVector(N, Math.sin(ang) * w * 0.42);
          pos.push(q.x, q.y, q.z);
        }
      });
      for(let k = 0; k < SEG.length - 1; k++){
        for(let i = 0; i < SIDES; i++){
          const a = start + k * SIDES + i, b = start + k * SIDES + (i + 1) % SIDES;
          const a2 = a + SIDES, b2 = b + SIDES;
          idx.push(a, a2, b, b, a2, b2);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* ---- 新衣装の Material(役割を増やす: 革・金属・外套・毛皮・装飾) ----
     色・質感は applyMainPalette() が配色表の行で書く。ここでは入れ物だけ作る */
  function mainMakeMats(){
    const std = (o)=> new THREE.MeshStandardMaterial(Object.assign({color: 0xffffff, roughness: 0.8}, o || {}));
    return {
      leather: std(), metal: std({metalness: 0.6}), cape: std({side: THREE.DoubleSide}),
      fur: std(), orn: std({metalness: 0.5}),
    };
  }

  /* ---- 配色・質感(06 applyPlayerPalette から、新衣装のときに呼ぶ) ---- */
  function applyMainPalette(P, key){
    const R = P.roleMats;
    const pal = resolveMainPalette(key) || resolveMainPalette('warrior');
    const RF = mainRoleFinish(key) || mainRoleFinish('warrior');
    const set = (m, hex, f)=>{ if(m) vr1SetMaterial(m, hex, f); };
    set(R.main, pal.main, RF.main); set(R.mainFlat, pal.main, RF.main);
    set(R.sub, pal.sub, RF.sub); set(R.subFlat, pal.sub, RF.sub);
    set(R.layer, pal.layer, RF.layer);
    set(R.accent, pal.accent, RF.accent);
    set(R.hat, pal.hat, RF.hat);
    set(R.trim, pal.trim, RF.trim); set(R.trimFlat, pal.trim, RF.trim);
    set(R.belt, pal.leather, RF.belt);       // 新衣装: ベルトは革の色(旧衣装は金具の色)
    set(R.boot, pal.boot, RF.boot);
    set(R.leather, pal.leather, RF.leather);
    set(R.metal, pal.metal, RF.metal);
    set(R.cape, pal.cape, RF.cape);
    set(R.fur, pal.fur, RF.fur);
    set(R.orn, pal.orn, RF.orn);
    set(R.skin, null, 'skin');
    // 髪: 新衣装は配色表の髪の色(旧衣装は CLASSES の hairColor)
    set(R.hair, pal.hair, 'hair');
    // 発光の魔術素子(魔法使い・魔導士の留め具・徽章・結晶、鷹の目のレンズ)。他の職は金具の光沢だけ
    if(R.orn && R.orn.emissive){
      const glow = key === 'mage' || key === 'archmage' || key === 'hawkEye';
      R.orn.emissive.setHex(glow ? pal.orn : 0x000000);
      R.orn.emissiveIntensity = glow ? 0.9 : 0;
      if(glow){ R.orn.map = null; R.orn.color.setHex(pal.orn); R.orn.metalness = 0.1; R.orn.roughness = 0.3; R.orn.needsUpdate = true; }
    }
    P.paletteKey = key;
  }

  /* ---- 顔: 目尻の上げ下げ・眉 ---- */
  function mainFaceDetails(c, kit, mats){
    const face = mainFaceFor(c.classDef.key);
    const fm = c.faceMeshes;
    for(let e = 0; e + 2 < fm.length; e += 3){
      const [sclera, pupil, highlight] = [fm[e], fm[e + 1], fm[e + 2]];
      const sg = Math.sign(sclera.position.x) || 1, roll = sg * face.roll;
      if(roll){
        const cx = sclera.position.x, cy = sclera.position.y, cs = Math.cos(roll), sn = Math.sin(roll);
        [pupil, highlight].forEach(m=>{
          const dx = m.position.x - cx, dy = m.position.y - cy;
          m.position.x = cx + dx * cs - dy * sn; m.position.y = cy + dx * sn + dy * cs;
        });
        [sclera, pupil, highlight].forEach(m=>{ m.rotation.z += roll; });
      }
      // 眉: 髪の色の小さな板。頭の子(頭と一緒に回る)。輪郭線は付けない(小さな部品の輪郭線は黒い点になる)
      sclera.geometry.computeBoundingBox();
      const bb = sclera.geometry.boundingBox, hh = (bb.max.y - bb.min.y) / 2;
      const br = face.brow, H = c.headR;
      const brow = new THREE.Mesh(mainRoundBox(br.len * H, br.thick * H, 0.012, br.thick * H * 0.45), mats.hair);
      const tilt = -sg * br.tilt;   // 眉尻(外側)を上げる = +
      brow.position.set(sclera.position.x + sg * H * 0.02, sclera.position.y + hh + br.lift * H * 0.55, sclera.position.z + 0.004);
      brow.rotation.set(0, sclera.rotation.y, -tilt);
      brow.userData.noOutline = true;
      brow.position.sub(c.head.position);
      c.head.add(brow);
    }
  }

  /* ---- 髪 ---- */
  function mainHair(c, kit, mats, locksExtra){
    const H = c.headR, B = c.B;
    const hairDef = mainHairFor(c.classDef.key);
    const locks = hairDef.locks.concat(locksExtra || []);
    const center = new THREE.Vector3(0, c.hY + H * 0.08, HEAD_BACK_Z * 0.6);
    const R = new THREE.Vector3(H * 1.06, H * 1.04, H * HEAD_DEPTH_MUL * 1.16);
    kit.add(mainHairGeometry(locks, center, R, H), mats.hair, c.group, null, null, null, 'hair');
  }

  /* ---- 体の部品の共通(新衣装の全職) ---- */
  /* 旧衣装の箱のブーツ・脛当て・膝の球・肩の球を外す(新衣装はトレッキングブーツ・カーゴ・上着の肩で組む) */
  function mainHideBaseArmor(c, keepPauldron){
    const P = playerMixerParts;
    [P.ankleL, P.ankleR].forEach(an=>{ if(an) an.children.slice().forEach(m=>{ if(m.isMesh) an.remove(m); }); });
    [c.kneeL, c.kneeR].forEach(k=> k.children.slice().forEach(m=>{
      if(m.isMesh && (m.material === c.mats.trimMat || m.material === c.mats.trimMatFlat)) k.remove(m);
    }));
    if(!keepPauldron){ if(P.pauldronL) P.pauldronL.visible = false; if(P.pauldronR) P.pauldronR.visible = false; }
  }
  /* トレッキングブーツ(足首のピボットの子)。足の裏の位置・大きさは旧衣装の箱と同じ(接地の計算を変えない) */
  function mainBoots(c, kit, mats, o){
    const P = playerMixerParts, B = c.B, opt = o || {};
    const bw = B.calf * 1.62;
    const top = opt.top || 0.24, cuff = opt.cuff !== false;
    [P.ankleL, P.ankleR].forEach(an=>{
      if(!an) return;
      // 足首のピボットは world 0.08。足の裏 = -0.08
      kit.add(mainRoundBox(bw * 1.14, 0.045, 0.37, 0.016), mats.leatherDark || mats.bootMat, an, [0, -0.0575, 0.062]);   // 靴底(厚い)
      kit.add(makeGarmentLoft([
        { y: top,  hw: B.calf * 1.18, hd: B.calf * 1.16, dz: -0.005 },
        { y: 0.10, hw: B.calf * 1.02, hd: B.calf * 1.04, dz: 0 },
        { y: 0.02, hw: bw * 0.56, hd: 0.13, dz: 0.03 },
        { y: -0.035, hw: bw * 0.56, hd: 0.175, dz: 0.062 },
      ], {closedTop: true}), mats.bootMat, an);
      kit.add(new THREE.SphereGeometry(bw * 0.52, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.bootMat, an, [0, -0.035, 0.17], null, [1, 0.62, 0.95]);   // つま先の丸み
      if(cuff) kit.add(makeGarmentLoft([
        { y: top + 0.02, hw: B.calf * 1.30, hd: B.calf * 1.28 },
        { y: top - 0.05, hw: B.calf * 1.26, hd: B.calf * 1.24 },
      ], {closedTop: false}), mats.leather, an);
      // 甲のストラップ 2 本 + 金具(テック装備)
      [[0.035, 0.11], [-0.005, 0.14]].forEach(([y, z])=>{
        kit.add(new THREE.BoxGeometry(bw * 1.18, 0.022, 0.05), mats.leather, an, [0, y, z], [-0.5, 0, 0]);
        kit.add(new THREE.BoxGeometry(0.03, 0.03, 0.012), mats.metal, an, [bw * 0.5, y, z + 0.012], [-0.5, 0, 0]);
      });
    });
  }
  /* カーゴ(ふくらんだボトム、膝下で絞る)。太腿 = 股のピボット、脛 = 膝のピボット */
  function mainCargo(c, kit, mats, o){
    const B = c.B, opt = o || {};
    const puff = opt.puff || 1, mat = opt.mat || mats.subMat;
    [[c.legL, c.kneeL, -1], [c.legR, c.kneeR, 1]].forEach(([hip, knee, sx])=>{
      kit.add(makeGarmentLoft([
        { y: 0.06, hw: B.thigh * 1.55 * puff, hd: B.thigh * 1.50 * puff },
        { y: -B.thighLen * 0.55, hw: B.thigh * 1.70 * puff, hd: B.thigh * 1.62 * puff },
        { y: -B.thighLen * 1.02, hw: B.thigh * 1.62 * puff, hd: B.thigh * 1.58 * puff },
      ], {closedTop: true}), mat, hip);
      if(!opt.short){
        kit.add(makeGarmentLoft([
          { y: 0.02, hw: B.calf * 1.95 * puff, hd: B.calf * 1.90 * puff },
          { y: -B.calfLen * 0.40, hw: B.calf * 1.85 * puff, hd: B.calf * 1.80 * puff },
          { y: -B.calfLen * 0.66, hw: B.calf * 1.30, hd: B.calf * 1.28 },
        ], {closedTop: false}), mat, knee);
      }
      if(opt.pocket !== false){
        // 太腿の外側のカーゴポケット + かぶせ(大容量ギア)
        const px = sx * B.thigh * 1.62 * puff;
        kit.add(mainRoundBox(0.035, 0.15, 0.13, 0.012), mat, hip, [px, -B.thighLen * 0.58, 0.0]);
        kit.add(mainRoundBox(0.04, 0.045, 0.14, 0.01), mats.leather, hip, [px + sx * 0.004, -B.thighLen * 0.49, 0.0]);
      }
    });
  }
  /* 腰のベルト + バックル */
  function mainBelt(c, kit, mats, hw, hd, y){
    kit.add(makeGarmentLoft([
      { y: y + 0.035, hw, hd }, { y: y - 0.035, hw, hd },
    ], {closedTop: false}), mats.leather, c.group);
    kit.add(mainRoundBox(0.085, 0.07, 0.024, 0.008), mats.metal, c.group, [0, y, hd + 0.006]);
  }
  /* オーバーサイズの袖(上腕 = 肩のピボット、前腕 = 肘のピボット)+ 袖口 */
  function mainSleeves(c, kit, mats, o){
    const B = c.B, opt = o || {};
    const k = opt.k || 1, mat = opt.mat || mats.clothMat;
    [[c.armL, c.elbowL, -1], [c.armR, c.elbowR, 1]].forEach(([sh, el, sx])=>{
      if(opt.only && opt.only !== sx) return;
      kit.add(makeGarmentLoft([
        { y: 0.07, hw: B.upper * 2.05 * k, hd: B.upper * 1.95 * k },
        { y: -c.UA * 0.50, hw: B.upper * 1.95 * k, hd: B.upper * 1.88 * k },
        { y: -c.UA * 1.02, hw: B.upper * 1.85 * k, hd: B.upper * 1.80 * k },
      ], {closedTop: true}), mat, sh);
      if(opt.short) return;
      kit.add(makeGarmentLoft([
        { y: 0.03, hw: B.forearm * 2.25 * k, hd: B.forearm * 2.15 * k },
        { y: -c.FA * 0.45, hw: B.forearm * 2.15 * k, hd: B.forearm * 2.05 * k },
        { y: -c.FA * 0.74, hw: B.forearm * 1.85 * k, hd: B.forearm * 1.80 * k },
      ], {closedTop: false}), mat, el);
      // 袖口(リブ・絞り)
      kit.add(makeGarmentLoft([
        { y: -c.FA * 0.72, hw: B.forearm * 1.62, hd: B.forearm * 1.58 },
        { y: -c.FA * 0.86, hw: B.forearm * 1.45, hd: B.forearm * 1.42 },
      ], {closedTop: false}), opt.cuffMat || mats.layerMat, el);
    });
  }
  /* 指なし手袋: 手首の帯 + 手の甲の当て(肘のピボットの子。手の形は変えない) */
  function mainGloves(c, kit, mats, o){
    const B = c.B, opt = o || {};
    const HAND_Y = -(c.FA + 0.02), big = opt.big || 1;
    [c.elbowL, c.elbowR].forEach(el=>{
      kit.add(makeGarmentLoft([
        { y: -c.FA * 0.84, hw: B.forearm * 1.42 * big, hd: B.forearm * 1.38 * big },
        { y: HAND_Y + B.forearm * 0.35, hw: B.forearm * 1.36 * big, hd: B.forearm * 1.30 * big },
      ], {closedTop: false}), mats.leather, el);
      kit.add(mainRoundBox(B.forearm * 1.5 * big, B.forearm * 1.1 * big, 0.02, 0.008), mats.leather, el, [0, HAND_Y, B.forearm * 0.95]);
    });
  }

  /* ---- 職ごとの新衣装 ---- */
  const MAIN_BUILDERS = {};

  /* 剣士(基準モデル): バランス / 実用性。跳ねる髪・生成りのオーバーサイズの上着(紺の切り替え)・
     赤いマフラーと背中のフード・胸のハーネス・ベルトとポーチ・紺のカーゴ・トレッキングブーツ */
  MAIN_BUILDERS.warrior = function(c, kit, mats){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats);
    // インナー(紺): 首元と前の開きから見える
    const inner = [
      { y: A.neck + 0.03, hw: R * 0.62, hd: R * 0.58 },
      { y: Y0 + Hb * 0.85, hw: R * 1.04, hd: R * 0.86 },
      { y: Y0 + Hb * 0.30, hw: R * 0.98, hd: R * 0.88 },
      { y: Y0 - Hb * 0.06, hw: R * 1.02, hd: R * 0.92 },
    ];
    kit.add(makeGarmentLoft(inner, {closedTop: false}), mats.layerMat, c.group);
    // オーバーサイズの上着(前開き)。肩を落とし、裾は腰の下まで
    const jacket = [
      { y: A.neck + 0.01, hw: R * 0.78, hd: R * 0.70, open: R * 0.30, t: 0.035 },
      { y: Y0 + Hb * 0.93, hw: R * 1.36, hd: R * 1.02, open: R * 0.34, t: 0.04 },
      { y: Y0 + Hb * 0.62, hw: R * 1.28, hd: R * 1.06, open: R * 0.32, t: 0.04 },
      { y: Y0 + Hb * 0.22, hw: R * 1.24, hd: R * 1.07, open: R * 0.34, t: 0.04 },
      { y: Y0 - Hb * 0.20, hw: R * 1.34, hd: R * 1.14, open: R * 0.44, t: 0.04 },
    ];
    kit.add(makeOpenGarmentLoft(jacket), mats.clothMat, c.group);
    // 切り替えのパネル(紺): 肩のヨーク(前後)
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.02, hw: R * 0.82, hd: R * 0.74 },
      { y: Y0 + Hb * 0.93, hw: R * 1.39, hd: R * 1.05 },
      { y: Y0 + Hb * 0.80, hw: R * 1.36, hd: R * 1.07 },
    ], {closedTop: false}), mats.layerMat, c.group, [0, 0, -0.004], null, [1, 1, 0.98]);
    // 上着の前立て(開きの縁の厚み)と胸ポケット(左)
    [-1, 1].forEach(sx=>{
      const pts = [];
      for(let i = 0; i <= 6; i++){
        const y = A.neck - 0.01 - (A.neck - 0.01 - (Y0 - Hb * 0.19)) * i / 6;
        const r = mainRingAt(jacket, y), x = sx * r.open * 0.92;
        pts.push([x, y, mainEllZ(r.hw, r.hd, x) + 0.012]);
      }
      kit.add(mainStrap(pts, 0.03, 0.012, 1), mats.layerMat, c.group);
    });
    { const y = Y0 + Hb * 0.62, r = mainRingAt(jacket, y), x = -R * 0.72;
      kit.add(mainRoundBox(0.11, 0.12, 0.03, 0.01), mats.clothMat, c.group, [x, y, mainEllZ(r.hw, r.hd, x) + 0.02], [0, -0.35, 0]);
      kit.add(new THREE.BoxGeometry(0.115, 0.03, 0.035), mats.layerMat, c.group, [x, y + 0.055, mainEllZ(r.hw, r.hd, x) + 0.024], [0, -0.35, 0]); }
    mainSleeves(c, kit, mats, {cuffMat: mats.layerMat});
    // 二の腕の切り替えの帯(紺)
    [c.armL, c.armR].forEach(sh=> kit.add(makeGarmentLoft([
      { y: -c.UA * 0.30, hw: B.upper * 2.0, hd: B.upper * 1.93 }, { y: -c.UA * 0.44, hw: B.upper * 1.98, hd: B.upper * 1.91 },
    ], {closedTop: false}), mats.layerMat, sh));
    // 赤いマフラー(太く巻く)+ 背中に下ろしたフード
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.16, hw: R * 0.60, hd: R * 0.58, dz: 0.0 },
      { y: A.neck + 0.09, hw: R * 0.80, hd: R * 0.78, dz: 0.0 },
      { y: A.neck + 0.00, hw: R * 0.94, hd: R * 0.86, dz: 0.01 },
      { y: A.neck - 0.06, hw: R * 0.84, hd: R * 0.78, dz: 0.015 },
    ], {closedTop: false}), mats.accent, c.group);
    // マフラーの垂れ(前の左、結び目から)
    kit.add(mainStrap([[-R * 0.36, A.neck - 0.02, R * 0.84], [-R * 0.42, A.neck - 0.14, R * 0.98], [-R * 0.40, A.neck - 0.28, R * 1.04]], 0.075, 0.018, 1), mats.accent, c.group);
    kit.add(makeGarmentLoft([
      { y: A.neck - 0.03, hw: R * 0.70, hd: R * 0.22, dz: -R * 0.86 },
      { y: Y0 + Hb * 0.86, hw: R * 0.78, hd: R * 0.26, dz: -R * 1.02 },
      { y: Y0 + Hb * 0.70, hw: R * 0.62, hd: R * 0.22, dz: -R * 1.08 },
      { y: Y0 + Hb * 0.60, hw: R * 0.26, hd: R * 0.12, dz: -R * 1.08 },
    ], {closedTop: true}), mats.clothMat, c.group);
    // フードの縁(紺)
    kit.add(makeGarmentLoft([
      { y: A.neck - 0.01, hw: R * 0.74, hd: R * 0.24, dz: -R * 0.86 },
      { y: A.neck - 0.05, hw: R * 0.74, hd: R * 0.24, dz: -R * 0.88 },
    ], {closedTop: false}), mats.layerMat, c.group);
    // 胸のハーネス(右肩 → 左腰の斜めの帯、前後)+ 金具
    const harnessF = [], harnessB = [];
    for(let i = 0; i <= 8; i++){
      const t = i / 8, y = A.shoulder + 0.02 - (A.shoulder + 0.02 - (Y0 + 0.02)) * t;
      const x = R * (0.62 - 1.30 * t), r = mainRingAt(jacket, y);
      harnessF.push([x, y, mainEllZ(r.hw, r.hd, x) + 0.016]);
      harnessB.push([x, y, -mainEllZ(r.hw, r.hd, x) - 0.016]);
    }
    kit.add(mainStrap(harnessF, 0.045, 0.012, 1), mats.leather, c.group);
    kit.add(mainStrap(harnessB, 0.045, 0.012, -1), mats.leather, c.group);
    { const p = harnessF[3]; kit.add(mainRoundBox(0.05, 0.05, 0.014, 0.006), mats.metal, c.group, [p[0], p[1], p[2] + 0.012], [0, 0, 0.6]); }
    // ベルト + 右腰のポーチ 2 つ + 左腰の小さなケース
    const br = mainRingAt(jacket, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    [[R * 0.95, 0.30], [R * 1.18, -0.25]].forEach(([x, z])=>{
      kit.add(mainRoundBox(0.09, 0.11, 0.07, 0.014), mats.leather, c.group, [x, Y0 - 0.075, z * R], [0, Math.sign(z) * 0.5, 0]);
      kit.add(mainRoundBox(0.095, 0.035, 0.075, 0.01), mats.leather, c.group, [x, Y0 - 0.025, z * R], [0, Math.sign(z) * 0.5, 0]);
      kit.add(new THREE.BoxGeometry(0.02, 0.025, 0.01), mats.metal, c.group, [x + 0.03 * Math.cos(z), Y0 - 0.04, z * R + 0.04 * Math.sign(z)], [0, Math.sign(z) * 0.5, 0]);
    });
    kit.add(mainRoundBox(0.06, 0.09, 0.05, 0.01), mats.leather, c.group, [-R * 1.16, Y0 - 0.07, -R * 0.1], [0, -0.3, 0]);
    mainCargo(c, kit, mats);
    // 膝下の絞りのストラップ(片脚だけ、非対称)
    kit.add(makeGarmentLoft([{ y: -c.B.calfLen * 0.58, hw: B.calf * 1.42, hd: B.calf * 1.38 }, { y: -c.B.calfLen * 0.66, hw: B.calf * 1.38, hd: B.calf * 1.34 }], {closedTop: false}), mats.leather, c.kneeL);
    mainBoots(c, kit, mats);
    mainGloves(c, kit, mats);
  };

  /* ---- 入口(06 buildPlayerParts から) ---- */
  function buildMainOutfit(c){
    const P = playerMixerParts;
    const mm = mainMakeMats();
    P.mainMats = mm;
    const mats = Object.assign({}, c.mats, mm, { accent: c.mats.clothAcc, hair: c.mats.hairMat });
    const kit = makeMainKit();
    const fn = MAIN_BUILDERS[c.classDef.key] || MAIN_BUILDERS.warrior;
    fn(c, kit, mats);
    mainFaceDetails(c, kit, mats);
    P.mainBaseHidden = [];
    P.mainParts = kit.flush(c);
  }

  /* ---- 上位職(06 applyJobPromotionVisual から、新衣装のとき) ---- */
  function applyMainJobVisual(jobKey){
    const P = playerMixerParts;
    if(P.basePaletteKey) applyPlayerPalette(P, jobKey);
  }

  /* ---- 衣装の切り替え(メニュー「衣装」) ----
     見た目だけ組み直す。位置・向き・武器の持ち替えの状態・上位職は保つ。セーブは通常の規則(テストモードは書かない) */
  function setPlayerOutfit(v){
    const next = normalizeOutfit(v);
    if(state.outfit === next && player) return;
    state.outfit = next;
    if(!player || !state.classDef) return;
    const pos = player.position.clone(), rotY = player.rotation.y;
    scene.remove(player);
    playerMixerParts = {};
    player = buildPlayer(state.classDef, selectedGender);
    player.position.copy(pos);
    player.rotation.y = rotY;
    if(state.job) applyJobPromotionVisual();
    saveGame();
  }
