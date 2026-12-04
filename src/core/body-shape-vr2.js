/* VISUAL-REBUILD-001 VR-2a(DEC-049): 剣士の体の断面と段。state・THREE・DOM に依存しない純粋関数と表。

   今の体(makeBodyProfile)は 6 点の「角を切った四角」を 3〜4 段だけ重ねた棒で、胸郭の丸み・腰のくびれ・
   骨盤の腰骨・筋肉の山が無く、腰(胴の下端)から骨盤へ板の縁のような段差で張り出していた
   (.ai/design/VR-2-body-shape-design.md §2)。ここでは

   ・断面を 12〜14 点の超楕円にし、前と後ろで丸み(指数)と奥行きを変えられるようにする
     (胸の前の面・背中の肩甲骨の面・お尻・ふくらはぎの後ろの山)
   ・段を 6〜9 段にし、部位どうしのつながり(肩 → 胸郭 → 腰のくびれ → 骨盤の腰骨 → 太腿の付け根)を
     段で作る(Q-1)。骨盤の上端は胴の下端と同じ断面にして、段差を無くす

   骨の長さ・ピボット・BUILD の値は変えない(VISUAL-DIRECTION-002 §3-1)。表の倍率は今の Loft と同じ
   「部位の基準の太さ(width / depth)に対する倍率」で、上端・下端は今の値に近く、隣の部位・衣装との
   関係を保つ。対象は剣士の系列だけ(影の旅人・他の職は今の makeBodyProfile のまま)。 */

/** 超楕円の断面。hw = 左右の半幅、hd = 前後の半奥行き(+z が前)。
 *  n 点、巻き順は makeBodyProfile と同じ(x-z 平面で角度が増える向き、(-,-) の象限から始める)。
 *  opts.front / opts.back: 前(+z)・後ろ(-z)の奥行きの倍率。opts.pFront / opts.pBack: 前・後ろの指数
 *  (2 = 楕円、大きいほど面が平ら)。 */
export function roundSection(hw, hd, opts = {}){
  const n = opts.n || 14;
  const front = opts.front ?? 1, back = opts.back ?? 1;
  const pF = opts.pFront || opts.p || 2.4, pB = opts.pBack || opts.p || 2.4;
  const pts = [];
  for(let i = 0; i < n; i++){
    const th = -Math.PI*0.75 + Math.PI*2*i/n;
    const c = Math.cos(th), s = Math.sin(th);
    const p = s >= 0 ? pF : pB;
    const x = hw * Math.sign(c) * Math.pow(Math.abs(c), 2/p);
    const z = hd * (s >= 0 ? front : back) * Math.sign(s) * Math.pow(Math.abs(s), 2/p);
    pts.push([x, z]);
  }
  return pts;
}

/* 段の表。y = 部位の下端 0 → 上端 1、w / d = 基準の半幅・半奥行きに対する倍率、
   f / b = 前・後ろの奥行きの倍率(省略 1)、pF / pB = 前・後ろの指数(省略は部位の既定) */
export const VR2_SECTIONS = {
  // 胴: ベルト(腰)→ 腹 → 胸郭の下 → 胸 → 肩 → 肩の上の丸み(僧帽筋)→ 首の付け根
  torso: { n:14, p:2.5, rings:[
    { y:0.00, w:0.62, d:0.55 },
    { y:0.12, w:0.65, d:0.60 },
    { y:0.30, w:0.75, d:0.76, f:1.04, b:0.96 },
    { y:0.48, w:0.88, d:0.86 },
    { y:0.64, w:0.98, d:0.88, f:1.05, pF:3.0, pB:2.8 },   // 胸: 前は胸の面、後ろは肩甲骨の面
    { y:0.78, w:1.06, d:0.84, f:1.02, pF:3.0, pB:2.8 },
    { y:0.90, w:1.12, d:0.76, pF:2.8, pB:2.8 },            // 肩(腕の付け根の高さ)
    { y:0.97, w:1.00, d:0.64 },                            // 肩の上の丸み
    { y:1.00, w:0.66, d:0.48 },                            // 首の付け根へ流す(平らな上面にしない)
  ]},
  // 骨盤: 上端は胴の下端と同じ断面(段差なし。topW / topD を呼び出し側が渡す)→ 腰骨 → 大転子 → 脚の付け根
  pelvis: { n:14, p:2.4, rings:[
    { y:0.00, w:0.70, d:0.60 },
    { y:0.14, w:0.86, d:0.78, b:1.06 },
    { y:0.30, w:1.02, d:0.92, b:1.08 },                    // お尻の丸み
    { y:0.46, w:1.10, d:0.95, f:0.96, b:1.04 },            // 最も広い(今の最大幅のまま。太腿の付け根を覆う)
    { y:0.64, w:1.04, d:0.88 },                            // 腰骨
    { y:0.84, w:0.86, d:0.76 },
    { y:1.00, w:'top', d:'top' },
  ]},
  // 太腿: 付け根(太い)→ 前の張り → 膝の上で締まる
  thigh: { n:12, p:2.2, rings:[
    { y:0.00, w:0.70, d:0.62 },
    { y:0.12, w:0.73, d:0.66 },
    { y:0.30, w:0.82, d:0.74, f:1.04 },
    { y:0.50, w:0.93, d:0.84, f:1.06 },
    { y:0.70, w:1.02, d:0.92, f:1.06 },
    { y:0.86, w:1.09, d:0.96, f:1.03 },
    { y:1.00, w:1.10, d:0.95 },
  ]},
  // すね: 膝の下 → ふくらはぎの山(後ろ、上 1/3)→ 足首で細く
  calf: { n:12, p:2.2, rings:[
    { y:0.00, w:0.55, d:0.48 },
    { y:0.14, w:0.60, d:0.53 },
    { y:0.32, w:0.76, d:0.66, b:1.06 },
    { y:0.52, w:0.97, d:0.84, b:1.10 },
    { y:0.70, w:1.05, d:0.86, b:1.12 },
    { y:0.86, w:0.98, d:0.88, b:1.08 },
    { y:1.00, w:0.88, d:0.80 },
  ]},
  // 上腕: 三角筋の丸み → 上腕の山 → 肘で締まる
  upperArm: { n:12, p:2.2, rings:[
    { y:0.00, w:0.80, d:0.70 },
    { y:0.20, w:0.84, d:0.74 },
    { y:0.44, w:0.92, d:0.84, f:1.04 },
    { y:0.66, w:0.98, d:0.90, f:1.02 },
    { y:0.86, w:1.04, d:0.92 },
    { y:1.00, w:1.00, d:0.88 },
  ]},
  // 前腕: 肘の下の山 → 手首で細く
  forearm: { n:12, p:2.2, rings:[
    { y:0.00, w:0.64, d:0.58 },
    { y:0.18, w:0.70, d:0.62 },
    { y:0.40, w:0.82, d:0.72 },
    { y:0.64, w:0.96, d:0.82 },
    { y:0.84, w:1.04, d:0.88 },
    { y:1.00, w:0.98, d:0.86 },
  ]},
};

/** 表から Loft の断面の列を作る。width / depth / height = 部位の基準(今の makeCharacterX と同じ意味)。
 *  topW / topD: 'top' の段の実寸の半幅・半奥行き(骨盤の上端を胴の下端に揃える)。 */
export function vr2Sections(part, { width, depth, height, topW, topD }){
  const t = VR2_SECTIONS[part];
  if(!t) throw new Error(`VR-2 の断面の表に無い部位: ${part}`);
  const hh = height/2;
  return t.rings.map(r => {
    const hw = r.w === 'top' ? topW : width*r.w;
    const hd = r.d === 'top' ? topD : depth*r.d;
    return {
      y: -hh + height*r.y,
      points: roundSection(hw, hd, { n:t.n, front:r.f, back:r.b, pFront:r.pF || t.p, pBack:r.pB || t.p }),
    };
  });
}

/** 部位の最大の半奥行き(前・後ろの倍率を含む、基準の太さに対する倍率)。unit・設計の確認用 */
export function vr2MaxDepthMul(part){
  return Math.max(...VR2_SECTIONS[part].rings.filter(r => typeof r.d === 'number')
    .map(r => r.d * Math.max(r.f ?? 1, r.b ?? 1)));
}

/** 部位の最大の半幅(基準の太さに対する倍率)。unit・設計の確認用 */
export function vr2MaxWidthMul(part){
  return Math.max(...VR2_SECTIONS[part].rings.filter(r => typeof r.w === 'number').map(r => r.w));
}
