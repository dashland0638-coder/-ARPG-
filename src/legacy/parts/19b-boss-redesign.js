  /* =========================================================
     章外のボスの造形(OUT-OF-CHAPTER-ENEMY-REBUILD-001。設計 .ai/design/OUT-OF-CHAPTER-ENEMY-REBUILD-001-design.md)

     ROAD-ENEMY-DESIGN-001(19-foe-redesign.js)で残した 2 体を、同じ作法(掃いた形・溶接・形のキャッシュ fdGeo・色ごとの共有材質 fdMat)で作る:
       水路の主(waterwayTurtle)  … 甲羅の竜骨・鋸の縁・鉤の嘴を持つ大亀。甲羅の谷に雷の結晶。前脚は水を掻く鰭の脚
       母樹(conservatoryBloom)  … 根の塚から伸びる捻れた幹・葉の襟・前へ傾いた花の頭(肉厚の花弁・歯の輪・光る雄蕊)・鉤の蔓 4 本

     変えないもの: 当たり(ボスは solidR)・AI・攻撃・予兆の時間・数値・配置。07 の動きが読む部品名(bloom の petals / vines / pistil / stem)。
     胴(body)は被弾の白い光(color を白 → baseColor へ戻す)・溜めの膨らみ(scale)・発光(emissiveIntensity)が乗る物 ──
     材質は個体ごとの MeshStandardMaterial で、color は cfg.bodyColor(戻した時に色が変わらない)。
     フェーズの変質(applyBossPhaseVisual)で見せる部品は、作る時に隠して置く(戦闘中に形・材質を作らない。材質は見えている部品と同じ物)。
     点光源は足さない(ボスの aura の 1 つだけ。05b の光源パッド・事前コンパイルの数え方を変えない)。
  ========================================================= */

  // 甲羅の断面の表: [y(中心の高さ), z, rx(横の半径), ry(縦の半径)]。甲羅の形と、鱗板・結晶の置き場所の両方に使う
  const TT_SHELL = [[1.35, -2.8, 0.9, 0.3], [1.55, -2.1, 2.0, 0.8], [1.7, -0.9, 2.6, 1.1], [1.72, 0.5, 2.65, 1.15], [1.62, 1.7, 2.2, 0.9], [1.45, 2.45, 1.2, 0.4]];
  const TT_SHELL_Y = 1.6;   // 胴(甲羅)の原点。溜めの膨らみが甲羅の中心から広がるように
  function ttShellAt(z){
    const T = TT_SHELL;
    if(z <= T[0][1]) return T[0];
    for(let i = 1; i < T.length; i++){
      if(z <= T[i][1]){
        const a = T[i - 1], b = T[i], k = (z - a[1]) / (b[1] - a[1]);
        return [a[0] + (b[0] - a[0]) * k, z, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
      }
    }
    return T[T.length - 1];
  }
  // 甲羅の上面の高さと、横の傾き(鱗板を面に沿わせる)
  function ttShellTop(x, z){
    const [yc, , rx, ry] = ttShellAt(z);
    const u = Math.min(0.97, Math.abs(x) / rx);
    const s = Math.sqrt(1 - u * u);
    const slope = -ry * (u / rx) / s * Math.sign(x || 1);
    return { y: yc + ry * s, tilt: Math.atan(slope) };
  }

  function fdBuildTurtle(g, cfg, eyeMat, eyeGeo){
    const shellMat = new THREE.MeshStandardMaterial({color:cfg.bodyColor, roughness:0.55, emissive:cfg.emissive, emissiveIntensity:0.22, flatShading:true});
    const scuteMat = fdMat('fd.ttScuteMat', ()=> new THREE.MeshStandardMaterial({color:0x163a30, roughness:0.7, flatShading:true}));
    const rimMat = fdMat('fd.ttRimMat', ()=> new THREE.MeshStandardMaterial({color:0x12302a, roughness:0.75, flatShading:true, side:THREE.DoubleSide}));
    const bellyMat = fdStd(0x8c8558, 0.8);
    const skinMat = fdMat('fd.ttSkinMat', ()=> new THREE.MeshStandardMaterial({color:0x3a5446, roughness:0.72, flatShading:true}));
    const jawMat = fdStd(0x2c4236, 0.75);
    const hornMat = fdStd(0x24221c, 0.5);
    const mossMat = fdMat('fd.ttMossMat', ()=> new THREE.MeshStandardMaterial({color:0x34502a, roughness:0.9, side:THREE.DoubleSide}));
    const glowMat = fdGlow(cfg.auraColor, 0.6);   // 雷の結晶(個体ごと: 衝撃波の溜めで強く光る)

    // 甲羅(胴): 前後に長い楕円の断面を背骨に沿って掃く。下は平ら、面は刻んだ平面(鱗板の面)
    const body = fdPart(g, fdGeo('fd.ttShell', ()=> sweptForm({pts: TT_SHELL.map(([y, z, rx, ry])=> [0, y - TT_SHELL_Y, z, rx, ry]), radial:14, squash:0.6, stations:16})),
      shellMat, 0, TT_SHELL_Y, 0, {shadow:true, outline:true});

    // 背の竜骨: 中央に角張った椎甲板の瘤、左右に低い肋甲板(ワニガメの三本の稜)
    fdPart(g, fdGeo('fd.ttScutes', ()=>{
      const list = [];
      const knob = new THREE.ConeGeometry(0.6, 0.55, 6), plate = new THREE.CylinderGeometry(0.34, 0.66, 0.3, 6);
      [-1.85, -0.85, 0.2, 1.25].forEach((z, i)=>{ const top = ttShellTop(0, z); list.push([knob, 0, top.y + 0.12, z, -0.1, i * 0.4, 0, 1, 1 - i * 0.05, 1.15]); });
      [-1, 1].forEach(sd=> [-1.4, -0.2, 1.0].forEach(z=>{ const x = sd * 1.4, top = ttShellTop(x, z); list.push([plate, x, top.y + 0.05, z, 0, 0.3, top.tilt, 1, 1, 1.1]); }));
      return weldForms(list);
    }), scuteMat, 0, 0, 0, {shadow:true});

    // 縁の板: 甲羅の一番広い所の少し下から外へ垂れる。後ろは鋸の歯(長く尖る)。前の首の出口と、脚の上は空ける
    fdPart(g, fdGeo('fd.ttRim', ()=>{
      const list = [];
      const n = 26;
      for(let i = 0; i < n; i++){
        const th = (i / n) * Math.PI * 2;
        const c = Math.cos(th), s = Math.sin(th);
        if(c > 0.86) continue;                                   // 首の出口
        const rear = c < -0.35;
        const z = c * (c > 0 ? 2.35 : 2.75), x = s * 2.62;
        const blade = bladeForm({len: rear ? 0.9 : 0.62, width: rear ? 0.62 : 0.6, thick:0.1, bend: rear ? -0.15 : -0.45, cup:0.1, segL:3, segW:2, tipW: rear ? 0 : 0.5, widest: rear ? 0.3 : 0.5});
        list.push([blade, x * 0.97, 1.55, z * 0.97, 0.25, th, 0, 1, 1, 1, 'YXZ']);
      }
      return weldForms(list);
    }), rimMat, 0, 0, 0, {shadow:true, outline:true});

    // 腹甲(下の平らな板。横から甲羅と腹の厚みの差が見える)
    fdPart(g, fdGeo('fd.ttBelly', ()=> sweptForm({pts:[[0, 0.98, -2.2, 1.6, 0.18], [0, 0.94, 0, 2.05, 0.22], [0, 0.98, 1.9, 1.5, 0.18]], radial:10, stations:6})), bellyMat, 0, 0, 0);

    // 雷の結晶: 鱗板の谷から斜めに生える(電撃の主であることを、光を足さずに形で)
    fdPart(g, fdGeo('fd.ttNodes', ()=>{
      const list = [];
      const cr = new THREE.OctahedronGeometry(0.2, 0);
      [[-0.72, -1.35], [0.72, -1.35], [-0.72, -0.35], [0.72, -0.35], [-0.72, 0.72], [0.72, 0.72], [-2.05, -0.55], [2.05, -0.55], [-2.0, 0.65], [2.0, 0.65]].forEach(([x, z], i)=>{
        const top = ttShellTop(x, z);
        list.push([cr, x, top.y + 0.18, z, 0, i * 0.7, top.tilt * 0.8, 0.8, 2.2 - (i % 3) * 0.35, 0.8]);
      });
      return weldForms(list);
    }), glowMat, 0, 0, 0);

    // 縁から垂れる藻(濡れた甲羅)
    fdPart(g, fdGeo('fd.ttMoss', ()=>{
      const list = [];
      const strand = bladeForm({len:0.75, width:0.14, thick:0.02, bend:0.1, segL:4, segW:1, tipW:0.2});
      [0.9, 1.2, 1.7, 2.1, 2.5, 3.6, 4.0, 4.5, 5.0, 5.4].forEach((th, i)=>{
        list.push([strand, Math.sin(th) * 2.7, 1.42, Math.cos(th) * 2.6, Math.PI / 2 - 0.15, th, 0, 1, 0.7 + (i % 3) * 0.25, 1, 'YXZ']);
      });
      return weldForms(list);
    }), mossMat, 0, 0, 0);

    // 首と頭: 甲羅の前から伸びる太い首、重い三角の頭、鉤の嘴、下顎(開く)
    const neck = fdPivot(g, 0, 1.3, 2.15);
    fdPart(neck, fdGeo('fd.ttNeck', ()=> sweptForm({pts:[[0, -0.05, -0.45, 0.64, 0.54], [0, 0.1, 0.25, 0.56, 0.48], [0, 0.36, 0.78, 0.5, 0.44]], radial:10, stations:6})),
      skinMat, 0, 0, 0, {shadow:true});
    const head = fdPivot(neck, 0, 0.42, 0.85);
    fdPart(head, fdGeo('fd.ttSkull', ()=>{
      const skull = sweptForm({pts:[[0, 0.02, -0.25, 0.5, 0.42], [0, 0.1, 0.25, 0.62, 0.46], [0, 0.05, 0.7, 0.46, 0.34], [0, -0.04, 0.98, 0.24, 0.2]], radial:10, stations:8, squash:0.4});
      const brow = hornForm({len:0.32, r0:0.09, curl:[0, 0.25], steps:3, radial:5});
      return weldForms([[skull, 0, 0, 0], [brow, 0.3, 0.3, 0.42, 1.2, 0, -0.9], [brow, -0.3, 0.3, 0.42, 1.2, 0, 0.9]]);
    }), skinMat, 0, 0, 0, {shadow:true, outline:true});
    fdPart(head, fdGeo('fd.ttBeak', ()=> hornForm({len:0.46, r0:0.17, curl:[0, 1.1], steps:5, radial:6})), hornMat, 0, 0.0, 0.92, {rx:Math.PI / 2});
    const jaw = fdPivot(head, 0, -0.2, 0.05);
    fdPart(jaw, fdGeo('fd.ttJaw', ()=> sweptForm({pts:[[0, 0, 0, 0.42, 0.14], [0, -0.03, 0.55, 0.36, 0.12], [0, 0.02, 0.95, 0.15, 0.08]], radial:8, stations:5})),
      jawMat, 0, 0, 0, {outline:true});
    [-0.4, 0.4].forEach(x=>{ const e = fdPart(head, eyeGeo, eyeMat, x, 0.2, 0.46); e.scale.setScalar(1.35); });

    // 脚: 前は水を掻く鰭の脚(平たい足・3 本の爪)、後ろは短く太い。右の形を作り、左は鏡(scale.x = -1)
    const legGeo = (front)=> fdGeo(front ? 'fd.ttLegF' : 'fd.ttLegR', ()=>{
      const h = front ? 1.02 : 0.97;
      const leg = sweptForm({pts:[[0, 0, 0, 0.52, 0.48], [0.25, -h * 0.45, front ? 0.12 : -0.05, 0.47, 0.43], [0.4, -h * 0.8, front ? 0.22 : -0.1, 0.44, 0.37], [0.45, -h + 0.06, front ? 0.28 : -0.12, 0.5, 0.24]],
        radial:9, up:[0, 0, 1], start:'round', end:'flat', stations:7});
      const foot = sweptForm({pts: front ? [[0.45, -h + 0.04, 0.05, 0.42, 0.09], [0.52, -h + 0.04, 0.55, 0.55, 0.1], [0.55, -h + 0.06, 0.9, 0.36, 0.07]]
                                         : [[0.45, -h + 0.04, -0.3, 0.4, 0.09], [0.48, -h + 0.04, 0.1, 0.46, 0.1], [0.5, -h + 0.05, 0.38, 0.3, 0.07]], radial:8, squash:0.8, stations:5});
      return weldForms([[leg, 0, 0, 0], [foot, 0, 0, 0]]);
    });
    const clawGeo = (front)=> fdGeo(front ? 'fd.ttClawF' : 'fd.ttClawR', ()=>{
      const h = front ? 1.02 : 0.97, cl = hornForm({len:0.3, r0:0.07, curl:[0, 0.6], steps:3, radial:5});
      const zf = front ? 0.92 : 0.4;
      return weldForms([-0.18, 0.02, 0.22].map(dx=> [cl, 0.53 + dx, -h + 0.08, zf, Math.PI / 2 - 0.25, 0, 0]));
    });
    const legs = [];
    [[1.75, 1.05, 1.45, true], [1.7, 1.0, -1.5, false]].forEach(([x, y, z, front])=>{
      [1, -1].forEach(sd=>{
        const hip = fdPivot(g, sd * x, y, z);
        hip.scale.x = sd;
        fdPart(hip, legGeo(front), skinMat, 0, 0, 0, {shadow:true});   // 輪郭・透視の殻なし(甲羅の下に隠れ、壁越しの影が甲羅の上に斑に出る)
        fdPart(hip, clawGeo(front), hornMat, 0, 0, 0);
        hip.userData.front = front;
        hip.userData.side = sd;
        legs.push(hip);
      });
    });

    // 尾: 太く短い、背に鋸の稜
    const tail = fdPivot(g, 0, 1.05, -2.55);
    fdPart(tail, fdGeo('fd.ttTail', ()=>{
      const t = sweptForm({pts:[[0, 0, 0, 0.42, 0.36], [0, -0.22, -0.45, 0.3, 0.26], [0, -0.45, -0.85, 0.16, 0.14], [0, -0.6, -1.1, 0.05, 0.05]], radial:8, end:'point', stations:6});
      const spike = new THREE.ConeGeometry(0.1, 0.26, 4);
      return weldForms([[t, 0, 0, 0], ...[[0.3, -0.2], [0.12, -0.45], [-0.1, -0.7]].map(([y, z])=> [spike, 0, y + 0.08, z, -0.3, 0, 0])]);
    }), skinMat, 0, 0, 0, {shadow:true, outline:true});

    // フェーズの変質: 甲羅の縁を走る電撃の弧(見えている結晶と同じ材質。作る時に隠す)
    const arcs = fdPivot(g, 0, 1.75, 0);
    const arcList = [];
    for(let i = 0; i < 3; i++){
      const a = fdPart(arcs, fdGeo('fd.ttArc', ()=> new THREE.TorusGeometry(2.95, 0.045, 4, 12, Math.PI * 0.55)), glowMat, 0, (i - 1) * 0.12, 0, {rx:Math.PI / 2, rz:(i / 3) * Math.PI * 2});
      a.visible = false;
      arcList.push(a);
    }
    return { body, parts:{kind:'turtle', neck, head, jaw, legs, tail, arcs, arcList, glowMat, glowBase:0.6} };
  }

  function fdBuildBloom(g, cfg){
    const bulbMat = new THREE.MeshStandardMaterial({color:cfg.bodyColor, roughness:0.55, emissive:cfg.emissive, emissiveIntensity:0.12});
    const petalCol = fdMix(cfg.bodyColor, 0xd87a98, 0.5);
    const petalMat = fdMat('fd.blPetalMat:' + petalCol, ()=> new THREE.MeshStandardMaterial({color:petalCol, roughness:0.6, side:THREE.DoubleSide}));
    const petalAlt = fdMat('fd.blPetalAlt:' + petalCol, ()=> new THREE.MeshStandardMaterial({color:fdShade(petalCol, 0.78), roughness:0.6, side:THREE.DoubleSide}));
    const barkMat = fdMat('fd.blBarkMat', ()=> new THREE.MeshStandardMaterial({color:0x34502e, roughness:0.85, flatShading:true}));
    const rootMat = fdMat('fd.blRootMat', ()=> new THREE.MeshStandardMaterial({color:0x3b3424, roughness:0.9, flatShading:true}));
    const leafMat = fdMat('fd.blLeafMat', ()=> new THREE.MeshStandardMaterial({color:0x3d7436, roughness:0.7, side:THREE.DoubleSide}));
    const mawMat = fdMat('fd.blMawMat', ()=> new THREE.MeshStandardMaterial({color:0x2a0912, roughness:0.45, emissive:0x6a0a20, emissiveIntensity:0.35}));
    const toothMat = fdStd(FD_BONE, 0.5);
    const podMat = fdStd(0x8aa04a, 0.65);
    const glowMat = fdGlow(cfg.eyeColor, 0.7);   // 雄蕊(個体ごと: 怒るほど強く光る)

    // 根の塚と、床へ這う張り根(長さ・向きを揃えない: 育った方向がある)
    fdPart(g, fdGeo('fd.blRoots', ()=>{
      const mound = sweptForm({pts:[[0, 0, 0, 1.9, 1.9], [0, 0.35, 0, 1.55, 1.5], [0, 0.75, 0, 1.12, 1.08]], radial:9, up:[0, 0, 1], start:'flat', end:'flat', stations:4});
      const list = [[mound, 0, 0, 0]];
      [[0.3, 2.9], [1.1, 2.2], [1.9, 3.3], [2.6, 2.0], [3.5, 2.7], [4.4, 3.1], [5.4, 2.4]].forEach(([a, L])=>{
        const dx = Math.sin(a), dz = Math.cos(a);
        list.push([sweptForm({pts:[[dx * 0.9, 0.55, dz * 0.9, 0.5, 0.42], [dx * 1.6, 0.42, dz * 1.6, 0.36, 0.3], [dx * L * 0.8, 0.16, dz * L * 0.8, 0.2, 0.15], [dx * L, -0.06, dz * L, 0.06, 0.05]], radial:6, end:'point', stations:5}), 0, 0, 0]);
      });
      return weldForms(list);
    }), rootMat, 0, 0, 0, {shadow:true, outline:true});

    // 葉の襟: 幹の根元に大きな鋸の葉が外へ垂れる
    fdPart(g, fdGeo('fd.blLeaves', ()=>{
      const leaf = bladeForm({len:2.4, width:1.0, thick:0.05, bend:-0.22, cup:0.25, segL:5, segW:3, widest:0.45});
      return weldForms([0.2, 1.25, 2.2, 3.0, 4.1, 5.2].map((a, i)=> [leaf, Math.sin(a) * 0.8, 0.72, Math.cos(a) * 0.8, -0.32 + (i % 2) * 0.12, a, 0, 1, 1, 0.85 + (i % 3) * 0.12, 'YXZ']));
    }), leafMat, 0, 0, 0, {shadow:true, outline:true});

    // 幹(stem: 07 が揺らす。頭は幹の子なので一緒に揺れる): 捻れながら前へ傾き、花の頭を差し出す。棘は外へ下向き
    const stem = fdPivot(g, 0, 0, 0);
    fdPart(stem, fdGeo('fd.blTrunk', ()=>{
      const trunk = sweptForm({pts:[[0, 0.5, 0, 1.05, 1.0], [0.08, 1.5, -0.12, 0.86, 0.82], [-0.05, 2.5, 0.05, 0.72, 0.7], [0, 3.3, 0.45, 0.64, 0.6], [0, 3.75, 0.85, 0.6, 0.56]],
        radial:9, up:[0, 0, 1], twist:0.5, start:'flat', end:'flat', stations:9});
      const thorn = hornForm({len:0.38, r0:0.08, curl:[0, -0.4], steps:2, radial:4});
      const list = [[trunk, 0, 0, 0]];
      for(let i = 0; i < 10; i++){
        const a = i * 2.4, y = 0.9 + (i % 5) * 0.55, r = 1.0 - (y - 0.5) * 0.12;
        list.push([thorn, Math.cos(a) * r * 0.95, y, Math.sin(a) * r * 0.95 + (y > 2.8 ? 0.3 : 0), 0, -a, -Math.PI / 2 - 0.35]);
      }
      return weldForms(list);
    }), barkMat, 0, 0, 0, {shadow:true, outline:true});
    // 種の莢(胞子の息の出どころ): 幹の上の方にぶら下がる
    fdPart(stem, fdGeo('fd.blPods', ()=>{
      const pod = sweptForm({pts:[[0, 0, 0, 0.05, 0.05], [0, -0.3, 0, 0.2, 0.2], [0, -0.62, 0, 0.16, 0.16], [0, -0.8, 0, 0.03, 0.03]], radial:7, up:[0, 0, 1], end:'point', stations:6});
      return weldForms([[0.62, 3.1, 0.2, 0.2], [-0.6, 2.9, 0.35, -0.25], [0.35, 2.6, -0.5, 0.15], [-0.4, 3.25, -0.2, -0.1]].map(([x, y, z, rz])=> [pod, x, y, z, 0, 0, rz]));
    }), podMat, 0, 0, 0, {shadow:true});

    // 花の頭: 前へ傾ける(正面のプレイヤーへ口を向ける)
    const head = fdPivot(stem, 0, 3.8, 0.75);
    head.rotation.x = 0.5;
    head.scale.setScalar(1.12);   // 母樹の格: 花の頭を少し大きく。前へ出し過ぎると、正面のプレイヤーと予兆の輪を花弁が覆う
    // 花托(胴): 被弾で光り、溜めで膨らむ
    const body = fdPart(head, fdGeo('fd.blBulb', ()=> sweptForm({pts:[[0, -0.9, 0, 0.55, 0.55], [0, -0.45, 0, 1.1, 1.1], [0, 0.05, 0, 1.3, 1.3], [0, 0.35, 0, 1.15, 1.15]], radial:12, up:[0, 0, 1], start:'round', end:'flat', stations:7})),
      bulbMat, 0, 0, 0, {shadow:true});   // 輪郭・透視の殻なし(花弁の裏に隠れ、壁越しの影が花弁の上に斑に出る)
    // 萼: 花托の下から後ろへ反る緑の細い葉
    fdPart(head, fdGeo('fd.blSepals', ()=>{
      const sep = bladeForm({len:1.2, width:0.45, thick:0.04, bend:0.3, segL:4, segW:2});
      return weldForms([0, 1, 2, 3, 4, 5].map(i=>{ const a = i / 6 * Math.PI * 2 + 0.3; return [sep, Math.sin(a) * 0.95, -0.45, Math.cos(a) * 0.95, 0.9, a, 0, 1, 1, 1, 'YXZ']; }));
    }), leafMat, 0, 0, 0);
    // 口: 花托の上の暗い漏斗と、内向きの歯の二重の輪
    fdPart(head, fdGeo('fd.blMaw', ()=> sweptForm({pts:[[0, 0.37, 0, 1.08, 1.08], [0, 0.0, 0, 0.55, 0.55], [0, -0.2, 0, 0.2, 0.2]], radial:12, up:[0, 0, 1], start:'open', end:'round', stations:4})),
      mawMat, 0, 0, 0);
    fdPart(head, fdGeo('fd.blTeeth', ()=>{
      const tooth = hornForm({len:0.34, r0:0.075, curl:[0, 0.3], steps:2, radial:4});
      const list = [];
      for(let i = 0; i < 12; i++){ const a = i / 12 * Math.PI * 2; list.push([tooth, Math.cos(a) * 1.0, 0.36, Math.sin(a) * 1.0, 0, -a, Math.PI / 2 + 0.5]); }
      for(let i = 0; i < 9; i++){ const a = (i + 0.5) / 9 * Math.PI * 2; list.push([tooth, Math.cos(a) * 0.68, 0.2, Math.sin(a) * 0.68, 0, -a, Math.PI / 2 + 0.7, 0.8, 0.8, 0.8]); }
      return weldForms(list);
    }), toothMat, 0, 0, 0);
    // 雄蕊(pistil: 07 が脈打たせる)。口の奥から立つ光る穂
    const pistil = fdPart(head, fdGeo('fd.blStamens', ()=>{
      const stalk = hornForm({len:0.9, r0:0.05, curl:[0.35, 0], steps:4, radial:5});
      const knob = new THREE.IcosahedronGeometry(0.11, 0);
      const list = [];
      for(let i = 0; i < 6; i++){
        const a = i / 6 * Math.PI * 2;
        list.push([stalk, 0, 0, 0, 0, -a, 0]);
        const tx = Math.cos(a) * 0.32, tz = Math.sin(a) * 0.32;
        list.push([knob, tx, 0.9, tz]);
      }
      return weldForms(list);
    }), glowMat, 0, 0.05, 0);
    // 内側の花弁(小さく立つ、暗い色)
    fdPart(head, fdGeo('fd.blPetalsIn', ()=>{
      const p = bladeForm({len:1.3, width:0.9, thick:0.06, bend:0.5, cup:0.4, segL:5, segW:3, widest:0.5});
      return weldForms([0, 1, 2, 3, 4].map(i=>{ const a = i / 5 * Math.PI * 2 + 0.6; return [p, Math.sin(a) * 0.75, 0.3, Math.cos(a) * 0.75, -1.0, a, 0, 1, 1, 1, 'YXZ']; }));
    }), petalAlt, 0, 0, 0, {shadow:true});
    // 外の花弁 7 枚(petals: 蝶番の Group。子の pivot の rotation.x を 07 が開け閉めする)
    const petalGeo = fdGeo('fd.blPetal', ()=> bladeForm({len:2.5, width:1.5, thick:0.12, bend:0.35, cup:0.45, segL:6, segW:4, widest:0.55}));
    const petals = [];
    for(let i = 0; i < 7; i++){
      const hinge = fdPivot(head, 0, 0.25, 0);
      hinge.rotation.y = (i / 7) * Math.PI * 2;
      const pv = fdPivot(hinge, 0, 0, 0.95);
      pv.rotation.x = -0.6;
      fdPart(pv, petalGeo, i % 2 ? petalAlt : petalMat, 0, 0, 0, {shadow:true, outline:true});
      petals.push(hinge);
    }
    // フェーズ 3 の「内部に灯る記憶の残滓」(雄蕊と同じ材質。作る時に隠す)
    const memories = fdPart(head, fdGeo('fd.blMemories', ()=>{
      const orb = new THREE.IcosahedronGeometry(0.1, 0);
      return weldForms([0, 1, 2, 3, 4, 5].map(i=>{ const a = i / 6 * Math.PI * 2; return [orb, Math.cos(a) * 0.62, 0.3 + Math.sin(a * 2) * 0.12, Math.sin(a) * 0.62]; }));
    }), glowMat, 0, 0, 0);
    memories.visible = false;

    // 鉤の蔓 4 本(vines: 07 が節ごとに曲げる。節は鎖で繋ぐ = 先ほど大きく巻く)。根の塚の縁から立ち上がる
    const vines = [];
    const vineAngles = [0.4, 1.95, 3.55, 5.1];
    for(let i = 0; i < 4; i++){
      const a = vineAngles[i];
      const vine = fdPivot(g, Math.sin(a) * 1.35, 0.55, Math.cos(a) * 1.35);
      vine.rotation.order = 'YXZ';   // 傾き(x)は蔓ごとの外向きに
      vine.rotation.y = a;
      const segs = [];
      let parent = vine;
      for(let k = 0; k < 4; k++){
        const seg = fdPivot(parent, 0, k === 0 ? 0 : 1.0, 0);
        const r0 = 0.36 - k * 0.065, r1 = r0 - 0.065;
        fdPart(seg, fdGeo('fd.blVine' + k, ()=>{
          const s = sweptForm({pts:[[0, 0, 0, r0, r0], [0, 0.55, 0.04, (r0 + r1) / 2, (r0 + r1) / 2], [0, 1.06, 0, r1, r1]], radial:6, up:[0, 0, 1], start:'flat', end:'flat', stations:3});
          const hook = hornForm({len:0.22, r0:0.05, curl:[0, -0.5], steps:2, radial:4});
          const list = [[s, 0, 0, 0], [hook, 0, 0.6, r0 * 0.9, Math.PI / 2 - 0.3, 0, 0], [hook, 0, 0.35, -r0 * 0.9, -Math.PI / 2 + 0.3, 0, 0]];
          if(k === 3) list.push([hornForm({len:0.7, r0:0.11, curl:[0, 1.0], steps:4, radial:5}), 0, 1.02, 0]);   // 先の鉤爪(掴む蔓)
          return weldForms(list);
        }), barkMat, 0, 0, 0, {shadow:k < 2, outline:k < 2});
        seg.rotation.x = 0.06 * (k + 1);
        segs.push(seg);
        parent = seg;
      }
      vine.rotation.x = 0.35;
      vine.userData.segs = segs;
      vines.push(vine);
    }
    return { body, parts:{kind:'bloom', petals, vines, pistil, stem, head, memories, glowMat, glowBase:0.7} };
  }

  /* 毎フレームの見た目(07 の updateBossAnim から)。状態(en.special / phase / hp)を読むだけで書かない。
     群れの位置(en.group.position)は動かさない(のしかかり・押し出しが持つ) */
  const _ttPrev = new WeakMap();
  function fdPoseTurtle(en, P, t, dt, rage){
    const g = en.group;
    let prev = _ttPrev.get(en);
    if(!prev){ prev = { x: g.position.x, z: g.position.z, v: 0, walk: 0 }; _ttPrev.set(en, prev); }
    const sp = dt > 0 ? Math.hypot(g.position.x - prev.x, g.position.z - prev.z) / dt : 0;
    prev.x = g.position.x; prev.z = g.position.z;
    prev.v += (Math.min(sp, 6) - prev.v) * Math.min(1, dt * 6);
    prev.walk += dt * (1.2 + prev.v * 1.1);
    const s = en.special;
    const leap = s === 'leap', shock = s === 'shock';
    const walkAmp = Math.min(1, prev.v / 2.2);
    // 脚: 歩くと対角の脚が交互に掻く。のしかかりの間は甲羅の下へ畳む
    for(let i = 0; i < P.legs.length; i++){
      const hip = P.legs[i];
      const ph = prev.walk * 2.2 + (i === 0 || i === 3 ? 0 : Math.PI);
      const sd = hip.userData.side;   // 左は鏡(scale.x = -1)なので、外へ開く向きの符号を合わせる
      if(leap){ hip.rotation.x = hip.userData.front ? 0.9 : -0.9; hip.rotation.z = -0.3 * sd; }   // 前脚は後ろへ・後脚は前へ振り、内へ寄せて甲羅の下へ畳む
      else {
        hip.rotation.x = Math.sin(ph) * 0.35 * walkAmp + (hip.userData.front ? Math.sin(t * 0.8 + i) * 0.04 : 0);
        hip.rotation.z = Math.max(0, Math.cos(ph)) * 0.18 * walkAmp * sd;
      }
    }
    // 首: 待機はゆっくり見回す。衝撃波の溜めでは首を引き、口を閉じる。のしかかりでは首を伸ばす
    const reach = shock ? -0.45 : leap ? 0.25 : 0;
    P.neck.position.z += ((2.15 + reach) - P.neck.position.z) * Math.min(1, dt * 8);
    P.neck.rotation.y = Math.sin(t * 0.55) * 0.18;
    P.neck.rotation.x = -0.05 + Math.sin(t * 0.9) * 0.05 + (shock ? 0.15 : 0);
    P.head.rotation.x = Math.sin(t * 0.7 + 1) * 0.06;
    const snap = Math.max(0, Math.sin(t * 0.6 * rage)) ** 6;   // 時々、顎を大きく開く
    P.jaw.rotation.x = shock ? 0 : 0.08 + snap * 0.5 + (leap ? 0.4 : 0);
    P.tail.rotation.y = Math.sin(t * 1.1 + prev.walk) * 0.22;
    // 雷の結晶: 呼吸のように光り、怒るほど速く、衝撃波の溜めでは強く
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 * rage);
    P.glowMat.emissiveIntensity = shock ? 1.4 + pulse * 0.6 : P.glowBase + pulse * 0.35 * rage;
    if(P.arcs) P.arcs.rotation.y = t * 1.6 * rage;
  }
  function fdPoseBloom(en, P, t, dt, rage){
    const s = en.special;
    const erupt = s === 'erupt', grab = s === 'grab';
    const hurt = 1 - (en.hp / en.hpMax);
    const phase = en.phase || 1;
    // 花弁: 呼吸のように開け閉め。傷むほど・フェーズが進むほど大きく開く。根の噴出の間は閉じて身を固める
    let open = 0.45 + Math.sin(t * 1.1 * rage) * 0.16 + hurt * 0.3 + (phase === 3 ? 0.2 : 0);
    if(erupt) open = 0.08;
    else if(grab) open = Math.max(open, 0.7);
    open = Math.max(0, Math.min(1.1, open));
    for(let i = 0; i < P.petals.length; i++){
      const h = P.petals[i];
      h.children[0].rotation.x = -1.05 + open * 1.0 - Math.sin(t * 1.1 * rage + i * 0.7) * 0.07;
      h.rotation.z = Math.sin(t * 0.7 + i) * 0.05;
    }
    P.head.rotation.x = 0.5 + Math.sin(t * 0.9) * 0.05 + (grab ? 0.15 : 0) - (erupt ? 0.12 : 0);
    P.stem.rotation.z = Math.sin(t * 0.8) * 0.04;
    P.stem.rotation.x = Math.sin(t * 0.6 + 1.3) * 0.025;
    // 蔓: 節ごとに位相をずらして巻く(先ほど大きく)。根の噴出の間は床へ潜るように外へ倒れる
    for(let i = 0; i < P.vines.length; i++){
      const v = P.vines[i];
      v.rotation.x = erupt ? 0.9 : 0.35 + Math.cos(t * 1.2 * rage + i * 0.9) * 0.18;
      v.rotation.z = Math.sin(t * 1.5 * rage + i * 1.6) * 0.22;
      const segs = v.userData.segs;
      for(let k = 0; k < segs.length; k++){
        segs[k].rotation.x = (erupt ? 0.25 : 0.12) * (k + 1) * 0.5 + Math.sin(t * 2.0 * rage + i + k * 0.8) * 0.16;
        segs[k].rotation.z = Math.cos(t * 1.7 * rage + i * 1.3 + k) * 0.1 * (k + 1) * 0.6;
      }
    }
    P.pistil.scale.setScalar(1 + Math.sin(t * 2.4 * rage) * 0.12);
    P.glowMat.emissiveIntensity = P.glowBase + (0.5 + 0.5 * Math.sin(t * 2.4 * rage)) * 0.4 * rage;
  }
