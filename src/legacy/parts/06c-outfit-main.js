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
      /* remap(parent, tag) -> {parent, dy}: 組み立て後(上位職)は体の root(group)が waist / 頭ピボットへ
         分かれているので、group に置いた部品をそちらの座標へ移す。arrays が無ければ配列へは入れない */
      flush(arrays, remap){
        const out = [];
        batches.forEach(b=>{
          const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
          if(b.geos.length > 1) b.geos.forEach(g=> g.dispose());
          if(!geo) return;
          let parent = b.parent;
          if(remap){
            const r = remap(b.parent, b.tag);
            if(r){ parent = r.parent; if(r.dy) geo.translate(0, r.dy, 0); }
          }
          geo.computeBoundingSphere();
          const m = new THREE.Mesh(geo, b.mat);
          m.castShadow = true;
          m.userData.mainOutfit = true;
          parent.add(m);
          if(arrays){
            if(b.tag === 'hair') arrays.bangMeshes.push(m);
            else if(b.tag === 'head') arrays.headwearMeshes.push(m);
          }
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
  function mainHair(c, kit, mats, key, locksExtra){
    const H = c.headR;
    const hairDef = mainHairFor(key || c.classDef.key);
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
    P.mainHidePauldron = !keepPauldron;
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

  /* ---- 衣装の共通の形(職の組み立てから使う) ---- */
  /* 上着の段。o.hem: 裾の y、o.k: 幅の倍率、o.open: 前の開き(× bodyR、0 = 閉じた服)、o.flare: 裾の広がり、
     o.shoulder: 肩の張り(オーバーサイズ = 1.36) */
  function mainJacketRings(c, o){
    const R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A, k = o.k || 1, op = o.open || 0, t = o.t || 0.04;
    const fl = o.flare || 0, sh = o.shoulder || 1.36;
    const rings = [
      { y: A.neck + 0.01,   hw: R * 0.78 * k, hd: R * 0.70 * k, open: R * op * 0.85, t },
      { y: Y0 + Hb * 0.975, hw: R * (0.62 + sh * 0.40) * k, hd: R * 0.90 * k, open: R * op * 0.92, t },   // 肩の傾斜(落ちた肩)
      { y: Y0 + Hb * 0.88,  hw: R * sh * k,   hd: R * 1.04 * k, open: R * op, t },
      { y: Y0 + Hb * 0.62,  hw: R * (sh - 0.08) * k, hd: R * 1.06 * k, open: R * op * 0.95, t },
      { y: Y0 + Hb * 0.22,  hw: R * (sh - 0.12) * k, hd: R * 1.07 * k, open: R * op, t },
    ];
    const hem = o.hem != null ? o.hem : Y0 - Hb * 0.20;
    if(hem < Y0 - Hb * 0.35){
      // 長い裾(コート): 腰の下で一度段を置いてから広げる
      rings.push({ y: Y0 - Hb * 0.22, hw: R * (sh - 0.02 + fl * 0.4) * k, hd: R * (1.14 + fl * 0.3) * k, open: R * (op + fl * 0.3), t });
    }
    rings.push({ y: hem, hw: R * (sh - 0.02 + fl) * k, hd: R * (1.14 + fl * 0.8) * k, open: R * (op + fl * 0.6 + (op ? 0.1 : 0)), t });
    return rings;
  }
  function mainJacket(c, kit, mat, o){
    const rings = mainJacketRings(c, o);
    if(o.open) kit.add(makeOpenGarmentLoft(rings), mat, c.group);
    else kit.add(makeGarmentLoft(rings.map(r=> ({ y: r.y, hw: r.hw, hd: r.hd })), {closedTop: false}), mat, c.group);
    return rings;
  }
  /* インナー(首元・前の開きから見える) */
  function mainInner(c, kit, mat, o){
    const R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A, opt = o || {};
    kit.add(makeGarmentLoft([
      { y: A.neck + (opt.collar || 0.03), hw: R * 0.62, hd: R * 0.58 },
      { y: Y0 + Hb * 0.85, hw: R * 1.04, hd: R * 0.86 },
      { y: Y0 + Hb * 0.30, hw: R * 0.98, hd: R * 0.88 },
      { y: opt.hem != null ? opt.hem : Y0 - Hb * 0.06, hw: R * 1.02, hd: R * 0.92 },
    ], {closedTop: false}), mat, c.group);
  }
  /* 前の開きの縁(前立て)。rings は上着の段 */
  function mainPlackets(c, kit, mat, rings, w){
    const top = rings[0].y - 0.02, bot = rings[rings.length - 1].y + 0.01;
    [-1, 1].forEach(sx=>{
      const pts = [];
      for(let i = 0; i <= 8; i++){
        const y = top - (top - bot) * i / 8;
        const r = mainRingAt(rings, y), x = sx * r.open * 0.92;
        pts.push([x, y, mainEllZ(r.hw, r.hd, x) + 0.012]);
      }
      kit.add(mainStrap(pts, w || 0.03, 0.012, 1), mat, c.group);
    });
  }
  /* 斜めの帯(ハーネス・たすき)。from / to = [x 倍率(× bodyR), y]。前後の 2 本 */
  function mainSash(c, kit, mat, rings, from, to, w, back){
    const R = c.bodyR, F = [], Bk = [];
    for(let i = 0; i <= 8; i++){
      const t = i / 8, y = from[1] + (to[1] - from[1]) * t, x = R * (from[0] + (to[0] - from[0]) * t);
      const r = mainRingAt(rings, y);
      F.push([x, y, mainEllZ(r.hw, r.hd, x) + 0.016]);
      Bk.push([x, y, -mainEllZ(r.hw, r.hd, x) - 0.016]);
    }
    kit.add(mainStrap(F, w || 0.045, 0.012, 1), mat, c.group);
    if(back !== false) kit.add(mainStrap(Bk, w || 0.045, 0.012, -1), mat, c.group);
    return F;
  }
  /* 首に巻く布(マフラー・ネックゲイター)。big: 大きさ */
  function mainMuffler(c, kit, mat, big){
    const R = c.bodyR, A = c.A, b = big || 1;
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.16 * b, hw: R * 0.60 * b, hd: R * 0.58 * b },
      { y: A.neck + 0.09 * b, hw: R * 0.80 * b, hd: R * 0.78 * b },
      { y: A.neck + 0.00,     hw: R * 0.94 * b, hd: R * 0.86 * b, dz: 0.01 },
      { y: A.neck - 0.06 * b, hw: R * 0.84 * b, hd: R * 0.78 * b, dz: 0.015 },
    ], {closedTop: false}), mat, c.group);
  }
  /* 背中に下ろしたフード + 縁 */
  function mainHoodDown(c, kit, mat, rimMat){
    const R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    kit.add(makeGarmentLoft([
      { y: A.neck - 0.03, hw: R * 0.70, hd: R * 0.22, dz: -R * 0.86 },
      { y: Y0 + Hb * 0.86, hw: R * 0.78, hd: R * 0.26, dz: -R * 1.02 },
      { y: Y0 + Hb * 0.70, hw: R * 0.62, hd: R * 0.22, dz: -R * 1.08 },
      { y: Y0 + Hb * 0.60, hw: R * 0.26, hd: R * 0.12, dz: -R * 1.08 },
    ], {closedTop: true}), mat, c.group);
    kit.add(makeGarmentLoft([
      { y: A.neck - 0.01, hw: R * 0.74, hd: R * 0.24, dz: -R * 0.86 },
      { y: A.neck - 0.05, hw: R * 0.74, hd: R * 0.24, dz: -R * 0.88 },
    ], {closedTop: false}), rimMat || mat, c.group);
  }
  /* 腰のポーチ。list = [[x 倍率, z 倍率, 大きさ]] */
  function mainPouches(c, kit, mats, list, y){
    const R = c.bodyR, Y = y != null ? y : c.HIP_Y;
    list.forEach(([xm, zm, sc])=>{
      const s = sc || 1, x = R * xm, z = R * zm, ry = Math.atan2(xm, zm) * 0.5;
      kit.add(mainRoundBox(0.09 * s, 0.11 * s, 0.07 * s, 0.014), mats.leather, c.group, [x, Y - 0.075 * s, z], [0, ry, 0]);
      kit.add(mainRoundBox(0.095 * s, 0.035 * s, 0.075 * s, 0.01), mats.leather, c.group, [x, Y - 0.025 * s, z], [0, ry, 0]);
      kit.add(new THREE.BoxGeometry(0.02, 0.025, 0.01), mats.metal, c.group,
        [x + Math.sin(ry + Math.PI / 2 * Math.sign(zm || 1)) * 0.0, Y - 0.04 * s, z + 0.038 * s * Math.sign(zm || 1)], [0, ry, 0]);
    });
  }
  /* 頭の中心(group 座標)と寸法 */
  function mainHeadFrame(c){
    return { H: c.headR, y: c.hY, z: c.head.position.z };
  }
  /* 頭に巻く帯(額当て・バンダナ・ゴーグルのベルト)。y: 頭の中心からの高さ(× headR) */
  function mainHeadBand(c, kit, mat, yk, wk, thick){
    const f = mainHeadFrame(c), H = f.H, y = f.y + H * yk, w = wk || 1.08, th = thick || 0.07;
    kit.add(makeGarmentLoft([
      { y: y + th / 2, hw: H * w, hd: H * HEAD_DEPTH_MUL * w * 1.12, dz: f.z + HEAD_BACK_Z * 0.4 },
      { y: y - th / 2, hw: H * w * 1.01, hd: H * HEAD_DEPTH_MUL * w * 1.13, dz: f.z + HEAD_BACK_Z * 0.4 },
    ], {closedTop: false}), mat, c.group, null, null, null, 'head');
    return { y, front: f.z + HEAD_BACK_Z * 0.4 + H * HEAD_DEPTH_MUL * w * 1.12 };
  }
  /* つば帽(弓師)。crown の色 = mat、つば = brimMat */
  function mainBrimCap(c, kit, mat, brimMat){
    const f = mainHeadFrame(c), H = f.H, z0 = f.z + HEAD_BACK_Z * 0.4;
    kit.add(makeGarmentLoft([
      { y: f.y + H * 1.05, hw: H * 0.50, hd: H * 0.46, dz: z0 - H * 0.04 },
      { y: f.y + H * 0.80, hw: H * 0.96, hd: H * 0.90, dz: z0 - H * 0.02 },
      { y: f.y + H * 0.40, hw: H * 1.12, hd: H * HEAD_DEPTH_MUL * 1.26, dz: z0 },
      { y: f.y + H * 0.22, hw: H * 1.13, hd: H * HEAD_DEPTH_MUL * 1.27, dz: z0 },
    ], {closedTop: true, cap: true}), mat, c.group, null, null, null, 'head');
    kit.add(new THREE.CylinderGeometry(H * 1.0, H * 1.02, 0.022, 18, 1, false, -Math.PI / 2, Math.PI), brimMat || mat, c.group,
      [0, f.y + H * 0.26, z0 + H * 0.62], [0.16, 0, 0], [1.0, 1, 0.85], 'head');
    return { top: f.y + H * 1.05, z0 };
  }
  /* 折れた三角帽(魔法使い) */
  function mainWitchHat(c, kit, mat, bandMat){
    const f = mainHeadFrame(c), H = f.H, z0 = f.z + HEAD_BACK_Z * 0.4, y0 = f.y + H * 0.50;
    kit.add(new THREE.CylinderGeometry(H * 1.78, H * 1.84, 0.026, 22), mat, c.group, [0, y0, z0], [-0.07, 0, 0], null, 'head');
    kit.add(makeGarmentLoft([
      { y: y0 + H * 1.62, hw: H * 0.07, hd: H * 0.07, dz: z0 - H * 0.92 },
      { y: y0 + H * 1.40, hw: H * 0.20, hd: H * 0.20, dz: z0 - H * 0.55 },
      { y: y0 + H * 1.05, hw: H * 0.42, hd: H * 0.40, dz: z0 - H * 0.16 },
      { y: y0 + H * 0.55, hw: H * 0.76, hd: H * 0.72, dz: z0 - H * 0.03 },
      { y: y0 + H * 0.02, hw: H * 1.08, hd: H * HEAD_DEPTH_MUL * 1.28, dz: z0 },
    ], {closedTop: true, cap: true}), mat, c.group, null, null, null, 'head');
    kit.add(makeGarmentLoft([
      { y: y0 + H * 0.24, hw: H * 0.98, hd: H * HEAD_DEPTH_MUL * 1.18, dz: z0 - H * 0.01 },
      { y: y0 + H * 0.06, hw: H * 1.09, hd: H * HEAD_DEPTH_MUL * 1.29, dz: z0 },
    ], {closedTop: false}), bandMat, c.group, null, null, null, 'head');
    return { y0, z0 };
  }
  /* ベレー帽(魔導士) */
  function mainBeret(c, kit, mat, bandMat){
    const f = mainHeadFrame(c), H = f.H, z0 = f.z + HEAD_BACK_Z * 0.4;
    kit.add(new THREE.SphereGeometry(H * 1.2, 16, 8), mat, c.group, [-H * 0.14, f.y + H * 0.82, z0 - H * 0.04], [0.12, 0, 0.2], [1, 0.36, 1], 'head');
    mainHeadBand(c, kit, bandMat, 0.56, 1.06, 0.05);
  }
  /* 被ったフード(盗賊)。頭の上は閉じ、顔の前は開ける */
  function mainHoodUp(c, kit, mat, rimMat){
    const f = mainHeadFrame(c), H = f.H, z0 = f.z + HEAD_BACK_Z * 0.6, D = H * HEAD_DEPTH_MUL;
    kit.add(makeGarmentLoft([
      { y: f.y + H * 1.16, hw: H * 0.46, hd: D * 0.50, dz: z0 - H * 0.16 },
      { y: f.y + H * 1.00, hw: H * 0.92, hd: D * 1.06, dz: z0 - H * 0.08 },
      { y: f.y + H * 0.70, hw: H * 1.12, hd: D * 1.28, dz: z0 - H * 0.02 },
      { y: f.y + H * 0.56, hw: H * 1.14, hd: D * 1.30, dz: z0 },
    ], {closedTop: true, cap: true}), mat, c.group, null, null, null, 'head');
    // 顔の周りの縁(前は開いた輪)と、頬から首へ落ちる横・後ろの布
    kit.add(makeOpenGarmentLoft([
      { y: f.y + H * 0.60, hw: H * 1.14, hd: D * 1.30, open: H * 0.70, t: 0.035 },
      { y: f.y - H * 0.20, hw: H * 1.13, hd: D * 1.30, open: H * 0.86, t: 0.035 },
      { y: f.y - H * 0.85, hw: H * 0.98, hd: D * 1.14, open: H * 0.64, t: 0.035 },
    ].map(r=> Object.assign(r, { y: r.y }))), mat, c.group, [0, 0, z0], null, null, 'head');
    kit.add(makeGarmentLoft([
      { y: f.y + H * 0.64, hw: H * 1.17, hd: D * 1.33, dz: z0 },
      { y: f.y + H * 0.54, hw: H * 1.17, hd: D * 1.33, dz: z0 },
    ], {closedTop: false}), rimMat || mat, c.group, null, null, null, 'head');
  }
  /* ゴーグル(鷹の目、額に上げる) */
  function mainGoggles(c, kit, mats){
    const band = mainHeadBand(c, kit, mats.leather, 0.48, 1.09, 0.06);
    const H = c.headR;
    [-1, 1].forEach(sx=>{
      const p = [sx * H * 0.34, band.y + H * 0.04, band.front - H * 0.06];
      kit.add(new THREE.CylinderGeometry(H * 0.22, H * 0.24, H * 0.20, 12), mats.metal, c.group, p, [Math.PI / 2 - 0.35, 0, 0], null, 'head');
      kit.add(new THREE.CylinderGeometry(H * 0.17, H * 0.17, 0.01, 12), mats.orn, c.group,
        [p[0], p[1] + H * 0.035, p[2] + H * 0.10], [Math.PI / 2 - 0.35, 0, 0], null, 'head');
    });
  }
  /* 肩当て(金属の板 2 枚、肩のピボットの子)。k: 大きさ */
  function mainPauldrons(c, kit, mat, k, edgeMat){
    const B = c.B, s = k || 1;
    [[c.armL, -1], [c.armR, 1]].forEach(([sh, sx])=>{
      kit.add(new THREE.SphereGeometry(B.upper * 2.5 * s, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), mat, sh,
        [sx * 0.012, 0.035, 0], [0, 0, sx * -0.35], [1.05, 0.72, 1.0]);
      kit.add(new THREE.SphereGeometry(B.upper * 2.2 * s, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), edgeMat || mat, sh,
        [sx * 0.03, -0.035, 0], [0, 0, sx * -0.55], [1.0, 0.6, 0.98]);
    });
  }
  /* 背中の外套(帯の形の板、肩から下へ) */
  function mainBackCape(c, kit, mat, len, w){
    const R = c.bodyR, A = c.A, Y0 = c.HIP_Y;
    const L = len || 0.9, W = w || R * 2.0, pts = [];
    for(let i = 0; i <= 6; i++){
      const t = i / 6, y = A.shoulder + 0.02 - L * t;
      pts.push([0, y, -R * (1.10 + 0.25 * t) - (y < Y0 ? (Y0 - y) * 0.15 : 0)]);
    }
    kit.add(mainStrap(pts, W, 0.02, -1), mat, c.group);
  }
  /* 鷹(鷹の目、左肩に乗る) */
  function mainFalcon(c, kit, mats){
    const R = c.bodyR, A = c.A, F = 1.6;
    const x = -R * 1.12, y = A.shoulder + 0.15, z = -0.02;
    const at = (dx, dy, dz)=> [x + dx * F, y + dy * F, z + dz * F];
    kit.add(new THREE.SphereGeometry(0.07 * F, 10, 8), mats.leather, c.group, at(0, 0, 0), [0.3, 0, 0], [0.82, 1.0, 1.25]);
    kit.add(new THREE.SphereGeometry(0.052 * F, 10, 8), mats.fur, c.group, at(0, 0.005, 0.04), null, [0.9, 1.05, 0.7]);
    kit.add(new THREE.SphereGeometry(0.045 * F, 10, 8), mats.leather, c.group, at(0, 0.085, 0.04));
    kit.add(new THREE.ConeGeometry(0.014 * F, 0.04 * F, 6), mats.metal, c.group, at(0, 0.08, 0.09), [Math.PI / 2 + 0.4, 0, 0]);
    [-1, 1].forEach(sx=> kit.add(mainRoundBox(0.03 * F, 0.06 * F, 0.15 * F, 0.012), mats.leather, c.group, at(sx * 0.06, 0, -0.03), [0.5, sx * 0.15, 0]));
    kit.add(mainRoundBox(0.06 * F, 0.016 * F, 0.10 * F, 0.006), mats.leather, c.group, at(0, -0.05, -0.10), [0.7, 0, 0]);
    // 止まり木の肩当て(革)
    kit.add(mainRoundBox(0.16, 0.03, 0.16, 0.012), mats.leather, c.group, [x * 0.9, A.shoulder + 0.02, 0], [0, 0, 0.25]);
  }

  /* ---- 職ごとの新衣装 ---- */
  const MAIN_BUILDERS = {};

  /* 剣士(基準モデル): バランス / 実用性。跳ねる髪・生成りのオーバーサイズの上着(紺の切り替え)・
     赤いマフラーと背中のフード・胸のハーネス・ベルトとポーチ・紺のカーゴ・トレッキングブーツ */
  MAIN_BUILDERS.warrior = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat);
    const jacket = mainJacket(c, kit, mats.clothMat, { open: 0.32 });
    // 肩のヨーク(紺の切り替え)
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.02, hw: R * 0.82, hd: R * 0.74 },
      { y: Y0 + Hb * 0.93, hw: R * 1.39, hd: R * 1.05 },
      { y: Y0 + Hb * 0.80, hw: R * 1.36, hd: R * 1.07 },
    ], {closedTop: false}), mats.layerMat, c.group, [0, 0, -0.004], null, [1, 1, 0.98]);
    mainPlackets(c, kit, mats.layerMat, jacket);
    // 胸ポケット(左)
    { const y = Y0 + Hb * 0.62, r = mainRingAt(jacket, y), x = -R * 0.72;
      kit.add(mainRoundBox(0.11, 0.12, 0.03, 0.01), mats.clothMat, c.group, [x, y, mainEllZ(r.hw, r.hd, x) + 0.02], [0, -0.35, 0]);
      kit.add(new THREE.BoxGeometry(0.115, 0.03, 0.035), mats.layerMat, c.group, [x, y + 0.055, mainEllZ(r.hw, r.hd, x) + 0.024], [0, -0.35, 0]); }
    mainSleeves(c, kit, mats, {cuffMat: mats.layerMat});
    [c.armL, c.armR].forEach(sh=> kit.add(makeGarmentLoft([
      { y: -c.UA * 0.30, hw: B.upper * 2.0, hd: B.upper * 1.93 }, { y: -c.UA * 0.44, hw: B.upper * 1.98, hd: B.upper * 1.91 },
    ], {closedTop: false}), mats.layerMat, sh));
    mainMuffler(c, kit, mats.accent);
    kit.add(mainStrap([[-R * 0.36, A.neck - 0.02, R * 0.84], [-R * 0.42, A.neck - 0.14, R * 0.98], [-R * 0.40, A.neck - 0.28, R * 1.04]], 0.075, 0.018, 1), mats.accent, c.group);
    mainHoodDown(c, kit, mats.clothMat, mats.layerMat);
    const hf = mainSash(c, kit, mats.leather, jacket, [0.62, A.shoulder + 0.02], [-0.68, Y0 + 0.02]);
    kit.add(mainRoundBox(0.05, 0.05, 0.014, 0.006), mats.metal, c.group, [hf[3][0], hf[3][1], hf[3][2] + 0.012], [0, 0, 0.6]);
    const br = mainRingAt(jacket, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    mainPouches(c, kit, mats, [[0.95, 0.30], [1.18, -0.25]]);
    kit.add(mainRoundBox(0.06, 0.09, 0.05, 0.01), mats.leather, c.group, [-R * 1.16, Y0 - 0.07, -R * 0.1], [0, -0.3, 0]);
    mainCargo(c, kit, mats);
    kit.add(makeGarmentLoft([{ y: -B.calfLen * 0.58, hw: B.calf * 1.42, hd: B.calf * 1.38 }, { y: -B.calfLen * 0.66, hw: B.calf * 1.38, hd: B.calf * 1.34 }], {closedTop: false}), mats.leather, c.kneeL);
    mainBoots(c, kit, mats);
    mainGloves(c, kit, mats);
  };

  /* 戦騎士(剣士の上位職): 防御 / 重厚感。白のロングコート(紺の切り替え)・鋼の肩当て 2 枚・胸板・
     額当て・紺の外套・脛当て。剣士と同じ人物(顔・髪)のまま、守りの装備で厚くする */
  MAIN_BUILDERS.battleKnight = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat, { collar: 0.07 });
    const coat = mainJacket(c, kit, mats.clothMat, { open: 0.30, hem: A.knee + 0.06, flare: 0.30, shoulder: 1.30 });
    mainPlackets(c, kit, mats.trimMat, coat, 0.026);
    // 胸板(鋼)+ 金の縁
    kit.add(makeGarmentLoft([
      { y: Y0 + Hb * 0.96, hw: R * 0.92, hd: R * 0.98, dz: 0.03 },
      { y: Y0 + Hb * 0.60, hw: R * 1.06, hd: R * 1.10, dz: 0.04 },
      { y: Y0 + Hb * 0.36, hw: R * 0.94, hd: R * 1.02, dz: 0.03 },
    ], {closedTop: false}), mats.metal, c.group, [0, 0, 0], null, [1, 1, 1]);
    kit.add(makeGarmentLoft([
      { y: Y0 + Hb * 0.38, hw: R * 0.96, hd: R * 1.04, dz: 0.03 }, { y: Y0 + Hb * 0.33, hw: R * 0.96, hd: R * 1.04, dz: 0.03 },
    ], {closedTop: false}), mats.trimMat, c.group);
    mainSleeves(c, kit, mats, {cuffMat: mats.cape, mat: mats.clothMat});
    mainPauldrons(c, kit, mats.metal, 1.15, mats.cape);
    mainMuffler(c, kit, mats.cape, 0.9);
    mainBackCape(c, kit, mats.cape, 1.02, R * 2.2);
    const br = mainRingAt(coat, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    mainPouches(c, kit, mats, [[1.12, 0.10]]);
    // 額当て(鋼 + 金の前飾り)
    const band = mainHeadBand(c, kit, mats.metal, 0.46, 1.08, 0.075);
    kit.add(mainRoundBox(c.headR * 0.42, c.headR * 0.26, 0.03, 0.01), mats.trimMat, c.group, [0, band.y, band.front + 0.006], null, null, 'head');
    mainCargo(c, kit, mats, { puff: 0.95 });
    // 脛当て(膝のピボット)
    [c.kneeL, c.kneeR].forEach(k=>{
      kit.add(makeGarmentLoft([
        { y: 0.03, hw: B.calf * 1.70, hd: B.calf * 1.66, dz: 0.012 },
        { y: -B.calfLen * 0.50, hw: B.calf * 1.55, hd: B.calf * 1.52, dz: 0.012 },
      ], {closedTop: true}), mats.metal, k, null, null, [1, 1, 1]);
    });
    mainBoots(c, kit, mats, { top: 0.26 });
    mainGloves(c, kit, mats, { big: 1.15 });
  };

  /* 盗賊: 軽快 / 機動性。被ったフード・大きく巻いたマフラー(口元まで)・短い前開きのジャケット・
     X のハーネス・短いカーゴと太腿のポーチ・左腕だけの当て(非対称) */
  MAIN_BUILDERS.rogue = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat);
    const jk = mainJacket(c, kit, mats.clothMat, { open: 0.38, hem: Y0 + Hb * 0.02, k: 0.96, shoulder: 1.30 });
    mainPlackets(c, kit, mats.leather, jk, 0.024);
    mainSleeves(c, kit, mats, { k: 0.92, cuffMat: mats.layerMat });
    mainHoodUp(c, kit, mats.clothMat, mats.leather);
    mainMuffler(c, kit, mats.accent, 1.22);
    kit.add(mainStrap([[R * 0.30, A.neck - 0.04, R * 0.92], [R * 0.44, A.neck - 0.20, R * 1.06], [R * 0.52, A.neck - 0.40, R * 1.10]], 0.085, 0.018, 1), mats.accent, c.group);
    // X のハーネス
    mainSash(c, kit, mats.leather, jk, [0.66, A.shoulder + 0.02], [-0.62, Y0 + Hb * 0.10], 0.04);
    mainSash(c, kit, mats.leather, jk, [-0.66, A.shoulder + 0.02], [0.62, Y0 + Hb * 0.10], 0.04);
    kit.add(new THREE.CylinderGeometry(0.03, 0.03, 0.016, 10), mats.metal, c.group, [0, Y0 + Hb * 0.52, R * 1.10], [Math.PI / 2, 0, 0]);
    // 腰: 2 本のベルト(斜め)+ 背中の短剣のケース
    mainBelt(c, kit, mats, R * 1.22, R * 1.10, Y0);
    kit.add(makeGarmentLoft([{ y: Y0 - 0.02, hw: R * 1.26, hd: R * 1.13 }, { y: Y0 - 0.07, hw: R * 1.28, hd: R * 1.15 }], {closedTop: false}), mats.leather, c.group, null, [0, 0, 0.12]);
    kit.add(mainRoundBox(0.16, 0.05, 0.05, 0.012), mats.leather, c.group, [0, Y0 + 0.03, -R * 1.20], [0, 0, 0.5]);
    mainCargo(c, kit, mats, { short: true, puff: 1.04 });
    // 太腿のポーチ(右)とストラップ(左右)
    [[c.legL, -1], [c.legR, 1]].forEach(([hip, sx])=>{
      kit.add(makeGarmentLoft([{ y: -B.thighLen * 0.60, hw: B.thigh * 1.74, hd: B.thigh * 1.66 }, { y: -B.thighLen * 0.70, hw: B.thigh * 1.72, hd: B.thigh * 1.64 }], {closedTop: false}), mats.leather, hip);
      if(sx > 0) kit.add(mainRoundBox(0.05, 0.12, 0.11, 0.014), mats.leather, hip, [sx * B.thigh * 1.78, -B.thighLen * 0.60, 0.02]);
    });
    // 脛の巻き布(膝下)
    [c.kneeL, c.kneeR].forEach(k=> kit.add(makeGarmentLoft([
      { y: -0.02, hw: B.calf * 1.40, hd: B.calf * 1.36 }, { y: -B.calfLen * 0.62, hw: B.calf * 1.28, hd: B.calf * 1.24 },
    ], {closedTop: false}), mats.layerMat, k));
    // 左腕だけの当て(非対称)
    kit.add(makeGarmentLoft([{ y: -c.FA * 0.30, hw: B.forearm * 2.0, hd: B.forearm * 1.9 }, { y: -c.FA * 0.66, hw: B.forearm * 1.85, hd: B.forearm * 1.76 }], {closedTop: false}), mats.leather, c.elbowL);
    mainBoots(c, kit, mats, { top: 0.18, cuff: false });
    mainGloves(c, kit, mats);
  };

  /* バーサーカー(盗賊の上位職): ワイルド / タフ。逆立つ赤い髪と額の布・毛皮の大きな襟・
     革の前開きのベスト(半袖のシャツ)・赤い腰布・大きな手袋・ふくらんだカーゴ */
  MAIN_BUILDERS.berserker = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat);
    const vest = mainJacket(c, kit, mats.clothMat, { open: 0.40, hem: Y0 - Hb * 0.10, shoulder: 1.30 });
    mainPlackets(c, kit, mats.leather, vest, 0.026);
    mainSleeves(c, kit, mats, { short: true, mat: mats.layerMat, k: 1.04 });
    // 毛皮の襟(肩まで覆う)
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.10, hw: R * 0.86, hd: R * 0.80 },
      { y: A.neck + 0.01, hw: R * 1.30, hd: R * 1.10 },
      { y: A.neck - 0.08, hw: R * 1.48, hd: R * 1.16 },
      { y: A.neck - 0.15, hw: R * 1.36, hd: R * 1.08 },
    ], {closedTop: false}), mats.fur, c.group);
    // 額の布(赤)+ 後ろの結び目の垂れ
    const band = mainHeadBand(c, kit, mats.accent, 0.36, 1.10, 0.075);
    const f = mainHeadFrame(c);
    kit.add(mainStrap([[0.02, band.y, f.z - c.headR * 1.0], [0.05, band.y - 0.10, f.z - c.headR * 1.12], [0.07, band.y - 0.20, f.z - c.headR * 1.10]], 0.05, 0.014, -1), mats.accent, c.group, null, null, null, 'head');
    // 赤い腰布(前と後ろの垂れ)+ 太いベルト
    mainBelt(c, kit, mats, R * 1.30, R * 1.16, Y0);
    kit.add(makeGarmentLoft([{ y: Y0 + 0.05, hw: R * 1.34, hd: R * 1.20 }, { y: Y0 - 0.05, hw: R * 1.36, hd: R * 1.22 }], {closedTop: false}), mats.leather, c.group);
    [[1, R * 1.24], [-1, -R * 1.24]].forEach(([f2, z])=>{
      kit.add(mainStrap([[R * 0.22, Y0 - 0.02, z], [R * 0.26, Y0 - 0.26, z + f2 * 0.03], [R * 0.30, Y0 - 0.50, z + f2 * 0.05]], 0.26, 0.014, f2), mats.accent, c.group);
    });
    kit.add(new THREE.SphereGeometry(0.035, 8, 6), mats.metal, c.group, [R * 0.6, Y0, R * 1.22]);
    mainCargo(c, kit, mats, { puff: 1.16 });
    [c.kneeL, c.kneeR].forEach(k=> kit.add(makeGarmentLoft([
      { y: -B.calfLen * 0.50, hw: B.calf * 1.46, hd: B.calf * 1.42 }, { y: -B.calfLen * 0.60, hw: B.calf * 1.42, hd: B.calf * 1.38 },
    ], {closedTop: false}), mats.leather, k));
    // 前腕の包帯(左右)
    [c.elbowL, c.elbowR].forEach(el=> kit.add(makeGarmentLoft([
      { y: -0.02, hw: B.forearm * 1.36, hd: B.forearm * 1.32 }, { y: -c.FA * 0.70, hw: B.forearm * 1.30, hd: B.forearm * 1.26 },
    ], {closedTop: false}), mats.fur, el));
    mainBoots(c, kit, mats, { top: 0.25 });
    mainGloves(c, kit, mats, { big: 1.38 });
    // 手袋の鋲(金属)
    [c.elbowL, c.elbowR].forEach(el=> kit.add(mainRoundBox(B.forearm * 1.6, B.forearm * 0.5, 0.02, 0.006), mats.metal, el, [0, -(c.FA + 0.02) + B.forearm * 0.2, B.forearm * 1.32]));
  };

  /* 魔法使い: 軽やか / 個性。折れた三角帽(生成りの帯と光る留め具)・フード付きのオーバーサイズの上着・
     光る留め具の列・巻きスカート(前で重ねる)・短いブーツ */
  MAIN_BUILDERS.mage = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.cape, { collar: 0.05 });
    const jk = mainJacket(c, kit, mats.clothMat, { open: 0.24, hem: Y0 - Hb * 0.10, shoulder: 1.34, k: 1.02 });
    mainPlackets(c, kit, mats.cape, jk, 0.04);
    // 光る留め具の列(右の前立て)
    for(let i = 0; i < 3; i++){
      const y = Y0 + Hb * (0.78 - i * 0.24), r = mainRingAt(jk, y), x = r.open * 0.92 + 0.02;
      kit.add(new THREE.OctahedronGeometry(0.022, 0), mats.orn, c.group, [x, y, mainEllZ(r.hw, r.hd, x) + 0.028]);
    }
    mainSleeves(c, kit, mats, { k: 1.12, cuffMat: mats.cape });
    // 大きな襟(生成り)+ 背中のフード
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.08, hw: R * 0.70, hd: R * 0.66 },
      { y: A.neck - 0.02, hw: R * 1.10, hd: R * 0.96 },
      { y: A.neck - 0.08, hw: R * 1.24, hd: R * 1.04 },
    ], {closedTop: false}), mats.cape, c.group);
    mainHoodDown(c, kit, mats.clothMat, mats.cape);
    mainWitchHat(c, kit, mats.hatMat, mats.cape);
    { const f = mainHeadFrame(c), H = f.H;
      kit.add(new THREE.OctahedronGeometry(H * 0.12, 0), mats.orn, c.group, [H * 0.62, f.y + H * 0.66, f.z + H * 0.80], null, null, 'head'); }
    // 巻きスカート(前で重ねる、左が長い)+ 細いベルト
    mainBelt(c, kit, mats, R * 1.18, R * 1.06, Y0 + 0.01);
    kit.add(makeOpenGarmentLoft([
      { y: Y0 + 0.02, hw: R * 1.20, hd: R * 1.08, open: R * 0.10, t: 0.03 },
      { y: Y0 - Hb * 0.30, hw: R * 1.42, hd: R * 1.24, open: R * 0.18, t: 0.03 },
      { y: Y0 - Hb * 0.62, hw: R * 1.62, hd: R * 1.40, open: R * 0.30, t: 0.03 },
    ]), mats.hatMat, c.group);
    kit.add(mainStrap([[-R * 0.12, Y0, R * 1.12], [-R * 0.34, Y0 - Hb * 0.32, R * 1.30], [-R * 0.52, Y0 - Hb * 0.70, R * 1.46]], R * 0.55, 0.02, 1), mats.hatMat, c.group);
    // 腰の小さな本(革)
    kit.add(mainRoundBox(0.10, 0.12, 0.04, 0.008), mats.leather, c.group, [R * 1.16, Y0 - 0.06, R * 0.10], [0, Math.PI / 2 - 0.2, 0]);
    mainBoots(c, kit, mats, { top: 0.20 });
    mainGloves(c, kit, mats);
  };

  /* 魔導士(魔法使いの上位職): 知的 / 複合装備。ベレー帽・白いロングコート(紺の肩のケープ)・
     金の縁取り・光る徽章・本のホルスター・長い髪 */
  MAIN_BUILDERS.archmage = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat, { collar: 0.06 });
    const coat = mainJacket(c, kit, mats.clothMat, { open: 0.26, hem: A.knee - 0.02, flare: 0.36, shoulder: 1.30 });
    mainPlackets(c, kit, mats.trimMat, coat, 0.03);
    mainSleeves(c, kit, mats, { k: 1.06, cuffMat: mats.layerMat });
    // 肩のケープ(紺)+ 金の縁
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.05, hw: R * 0.80, hd: R * 0.74 },
      { y: A.neck - 0.05, hw: R * 1.42, hd: R * 1.14 },
      { y: Y0 + Hb * 0.62, hw: R * 1.62, hd: R * 1.28 },
    ], {closedTop: false}), mats.cape, c.group);
    kit.add(makeGarmentLoft([
      { y: Y0 + Hb * 0.64, hw: R * 1.63, hd: R * 1.29 }, { y: Y0 + Hb * 0.58, hw: R * 1.65, hd: R * 1.30 },
    ], {closedTop: false}), mats.trimMat, c.group);
    // 光る徽章(胸の左)
    kit.add(new THREE.CylinderGeometry(0.04, 0.04, 0.014, 6), mats.trimMat, c.group, [-R * 0.62, Y0 + Hb * 0.74, R * 1.30], [Math.PI / 2, 0, 0]);
    kit.add(new THREE.OctahedronGeometry(0.024, 0), mats.orn, c.group, [-R * 0.62, Y0 + Hb * 0.74, R * 1.33]);
    mainBeret(c, kit, mats.hatMat, mats.trimMat);
    // 本のホルスター(右腰、革の帯 + 紺の本 + 金の角)
    const br = mainRingAt(coat, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    kit.add(mainRoundBox(0.05, 0.17, 0.14, 0.01), mats.cape, c.group, [br.hw * 1.04 + 0.03, Y0 - 0.10, 0.02]);
    kit.add(mainRoundBox(0.056, 0.05, 0.15, 0.006), mats.leather, c.group, [br.hw * 1.04 + 0.03, Y0 - 0.06, 0.02]);
    kit.add(new THREE.OctahedronGeometry(0.02, 0), mats.orn, c.group, [br.hw * 1.04 + 0.06, Y0 - 0.12, 0.02]);
    mainCargo(c, kit, mats, { puff: 0.9, pocket: false });
    mainBoots(c, kit, mats, { top: 0.24 });
    mainGloves(c, kit, mats);
  };

  /* 弓師: フィールド / 機能性。羽根付きのつば帽・三つ編み・短いジャケット(切り替え)・左の胸当て・
     ストラップ付きの矢筒(背中)・左の弓懸け・黄土のカーゴ */
  MAIN_BUILDERS.archer = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat);
    const jk = mainJacket(c, kit, mats.clothMat, { open: 0.20, hem: Y0 - Hb * 0.06, shoulder: 1.30, k: 0.98 });
    mainPlackets(c, kit, mats.layerMat, jk, 0.028);
    mainSleeves(c, kit, mats, { k: 0.96, cuffMat: mats.layerMat });
    // 左の胸当て(革)
    { const y = Y0 + Hb * 0.66, r = mainRingAt(jk, y), x = -R * 0.55;
      kit.add(mainRoundBox(0.20, 0.22, 0.03, 0.02), mats.leather, c.group, [x, y, mainEllZ(r.hw, r.hd, x) + 0.02], [0, -0.30, 0]); }
    // 矢筒のストラップ(右肩 → 左腰)+ 矢筒(背中、右肩の上に矢羽)
    mainSash(c, kit, mats.leather, jk, [0.66, A.shoulder + 0.02], [-0.70, Y0 + 0.04], 0.04);
    { const qx = R * 0.30, qy = Y0 + Hb * 0.62, qz = -R * 1.30, tilt = -0.42;
      kit.add(new THREE.CylinderGeometry(0.075, 0.065, 0.46, 10), mats.leather, c.group, [qx, qy, qz], [0.10, 0, tilt]);
      kit.add(new THREE.CylinderGeometry(0.082, 0.082, 0.04, 10), mats.metal, c.group, [qx - Math.sin(tilt) * 0.21, qy + Math.cos(tilt) * 0.21, qz + 0.02], [0.10, 0, tilt]);
      for(let i = 0; i < 4; i++){
        const ox = (i % 2 ? 0.025 : -0.025), oz = (i < 2 ? 0.02 : -0.02);
        kit.add(new THREE.BoxGeometry(0.012, 0.10, 0.04), mats.accent, c.group,
          [qx - Math.sin(tilt) * 0.30 + ox, qy + Math.cos(tilt) * 0.30, qz + oz], [0.10, 0, tilt]);
      } }
    // つば帽 + 赤い羽根
    const cap = mainBrimCap(c, kit, mats.hatMat, mats.hatMat);
    { const H = c.headR;
      kit.add(mainStrap([[-H * 0.80, cap.top - H * 0.42, cap.z0 - H * 0.10], [-H * 1.05, cap.top - H * 0.15, cap.z0 - H * 0.40], [-H * 1.12, cap.top + H * 0.15, cap.z0 - H * 0.75]], H * 0.24, 0.01, 1), mats.accent, c.group, null, null, null, 'head'); }
    // 三つ編み(後ろへ垂れる)
    { const f = mainHeadFrame(c), H = f.H;
      for(let i = 0; i < 5; i++){
        const t = i / 4;
        kit.add(new THREE.SphereGeometry(H * (0.20 - t * 0.05), 8, 6), mats.hair, c.group,
          [0, f.y - H * 0.55 - t * H * 1.1, f.z - H * (0.95 + t * 0.22)], null, [1, 1.25, 0.9], 'hair');
      }
      kit.add(new THREE.CylinderGeometry(H * 0.10, H * 0.10, H * 0.10, 8), mats.accent, c.group, [0, f.y - H * 1.75, f.z - H * 1.18], null, null, 'hair'); }
    const br = mainRingAt(jk, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    mainPouches(c, kit, mats, [[1.10, 0.25], [-1.08, 0.20, 0.85]]);
    mainCargo(c, kit, mats);
    // 左の弓懸け(前腕)
    kit.add(makeGarmentLoft([{ y: -c.FA * 0.25, hw: B.forearm * 1.9, hd: B.forearm * 1.8 }, { y: -c.FA * 0.70, hw: B.forearm * 1.75, hd: B.forearm * 1.66 }], {closedTop: false}), mats.leather, c.elbowL);
    mainBoots(c, kit, mats);
    mainGloves(c, kit, mats);
  };

  /* 鷹の目(弓師の上位職): 観察 / 追跡。額に上げたゴーグル・右が長いポンチョ外套・フード・
     望遠鏡の筒(腰)・左肩の鷹 */
  MAIN_BUILDERS.hawkEye = function(c, kit, mats, key){
    const B = c.B, R = c.bodyR, Hb = c.bodyH, Y0 = c.HIP_Y, A = c.A;
    mainHideBaseArmor(c, false);
    mainHair(c, kit, mats, key);
    mainInner(c, kit, mats.layerMat);
    const jk = mainJacket(c, kit, mats.clothMat, { open: 0.20, hem: Y0 - Hb * 0.12, shoulder: 1.30 });
    mainPlackets(c, kit, mats.layerMat, jk, 0.028);
    mainSleeves(c, kit, mats, { k: 0.98, cuffMat: mats.layerMat });
    // ポンチョ外套: 肩から胸の下まで、右は腰の下まで長い(非対称)
    kit.add(makeGarmentLoft([
      { y: A.neck + 0.05, hw: R * 0.80, hd: R * 0.76 },
      { y: A.neck - 0.04, hw: R * 1.20, hd: R * 1.06 },
      { y: A.neck - 0.14, hw: R * 1.56, hd: R * 1.26 },
      { y: Y0 + Hb * 0.40, hw: R * 1.74, hd: R * 1.38 },
      { y: Y0 + Hb * 0.22, hw: R * 1.78, hd: R * 1.42 },
    ], {closedTop: false}), mats.cape, c.group);
    kit.add(mainStrap([[R * 0.95, A.neck - 0.10, R * 0.95], [R * 1.20, Y0 + Hb * 0.30, R * 1.15], [R * 1.30, Y0 - Hb * 0.25, R * 1.10]], R * 0.80, 0.02, 1), mats.cape, c.group);
    kit.add(mainStrap([[R * 0.95, A.neck - 0.10, -R * 0.95], [R * 1.20, Y0 + Hb * 0.30, -R * 1.15], [R * 1.30, Y0 - Hb * 0.25, -R * 1.10]], R * 0.80, 0.02, -1), mats.cape, c.group);
    mainHoodDown(c, kit, mats.cape, mats.leather);
    mainGoggles(c, kit, mats);
    const br = mainRingAt(jk, Y0);
    mainBelt(c, kit, mats, br.hw * 1.03, br.hd * 1.04, Y0);
    // 望遠鏡の筒(左腰、真鍮の 3 段)
    [[0.040, 0.10, 0], [0.034, 0.08, 0.085], [0.028, 0.06, 0.15]].forEach(([r, h, o])=>{
      kit.add(new THREE.CylinderGeometry(r, r, h, 10), mats.metal, c.group, [-br.hw * 1.04 - 0.02, Y0 - 0.06, -0.06 + o], [Math.PI / 2, 0, 0]);
    });
    kit.add(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 10), mats.orn, c.group, [-br.hw * 1.04 - 0.02, Y0 - 0.06, 0.12], [Math.PI / 2, 0, 0]);
    mainPouches(c, kit, mats, [[1.10, 0.25]]);
    mainFalcon(c, kit, mats);
    mainCargo(c, kit, mats);
    kit.add(makeGarmentLoft([{ y: -c.FA * 0.25, hw: B.forearm * 1.9, hd: B.forearm * 1.8 }, { y: -c.FA * 0.70, hw: B.forearm * 1.75, hd: B.forearm * 1.66 }], {closedTop: false}), mats.leather, c.elbowL);
    mainBoots(c, kit, mats, { top: 0.27 });
    mainGloves(c, kit, mats);
  };

  /* ---- 入口(06 buildPlayerParts から) ---- */
  function buildMainOutfit(c){
    const P = playerMixerParts;
    const mm = mainMakeMats();
    P.mainMats = mm;
    const mats = Object.assign({}, c.mats, mm, { accent: c.mats.clothAcc, hair: c.mats.hairMat });
    c.mats = mats;
    const kit = makeMainKit();
    const key = c.classDef.key;
    const fn = MAIN_BUILDERS[key] || MAIN_BUILDERS.warrior;
    fn(c, kit, mats, key);
    mainFaceDetails(c, kit, mats);
    P.mainBaseHidden = [];
    P.mainParts = kit.flush(c);
    P.mainCtx = c;   // 上位職の新衣装を後から組むため(ピボット・寸法・Material)
  }

  /* ---- 上位職(06 applyJobPromotionVisual から、新衣装のとき) ----
     基礎職の新衣装の部品を隠し、上位職の新衣装を丸ごと組む(clearJobPromotionVisual が外して戻す)。
     組み立て後なので、体の root に置く部品は waist / 頭ピボットの座標へ移す */
  function applyMainJobVisual(jobKey){
    const P = playerMixerParts, c = P.mainCtx;
    if(!c) return;
    // 武器は旧衣装の上位職と同じく一回り大きく(見た目だけ、配置の計算は変えない)
    if(P.weapon) P.weapon.scale.setScalar(1.32);
    if(P.offhandWeapon) P.offhandWeapon.scale.setScalar(1.32);
    applyPlayerPalette(P, jobKey);
    const fn = MAIN_BUILDERS[jobKey];
    if(!fn) return;
    const prev = garmentRound; garmentRound = !!P.vr1Build;
    try {
      P.mainBaseHidden = (P.mainParts || []).filter(m=> m.visible);
      P.mainBaseHidden.forEach(m=>{ m.visible = false; });
      const kit = makeMainKit();
      fn(c, kit, c.mats, jobKey);
      const headY = c.A.head;
      const meshes = kit.flush(null, (parent, tag)=>{
        if(parent !== c.group) return null;
        if((tag === 'hair' || tag === 'head') && P.headLookPivot) return { parent: P.headLookPivot, dy: -headY };
        return { parent: P.waist, dy: -c.HIP_Y };
      });
      addPartOutlines(meshes);
      P.jobDecorMeshes = meshes;
      P.jobDecorAnim = {};
    } finally { garmentRound = prev; }
  }

  /* ---- 衣装の切り替え(メニュー「衣装」) ----
     見た目だけ組み直す。位置・向きと上位職は保つ。セーブは通常の規則(テストモードは書かない) */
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
