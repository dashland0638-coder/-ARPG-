/* 近接攻撃の斬撃の光(GXR-004-1)。武器の通り道に沿う、縁の硬い三日月。state・three.js に依存しない。
   外の縁の届く距離と左右の開きは、呼ぶ側が渡す当たる範囲(半径・半角)と同じ。ここで決めるのは通り道・色・時間だけ。 */

/* 型ごとの武器の通り道。ゲームの中で刃先を測った結果(.ai/tasks/GXR-004-1.md)
     sweep  横に振り抜く。dir -1 = +X 側から始まる / +1 = -X 側から。h0 → h1 = 始めと終わりの刃の高さ(m)
     down   頭の後ろから正面の床へ振り下ろす。lean = 弧の傾き(正 = +X 側へ)
     thrust 正面へ突く。h0 = 高さ
   鍵は 上位職の名前、無ければ型の鍵。別の武器種は「鍵:alt」 */
const sweep = (dir, h0, h1) => Object.freeze({ kind: 'sweep', dir, h0, h1 });
const down = lean => Object.freeze({ kind: 'down', dir: 0, lean });
const thrust = h0 => Object.freeze({ kind: 'thrust', dir: 0, h0 });
const PATHS = Object.freeze({
  warrior:       { basic: sweep(-1, 2.1, 0.6), basic2: sweep(1, 0.6, 2.2), basic4: down(0.55), dash: sweep(-1, 1.7, 1.3), spin: sweep(-1, 0.7, 2.0), crushSlash: sweep(-1, 1.0, 0.4) },
  'warrior:alt': { altBasic: thrust(1.3), altBasic2: thrust(1.4), dash: sweep(-1, 1.6, 1.2), spin: sweep(-1, 1.2, 1.7), crushSlash: sweep(-1, 1.0, 0.4) },
  battleKnight:  { basic: down(0.55), basic2: sweep(-1, 0.8, 2.3), basic4: down(-0.55), dash: down(0.55), spin: sweep(-1, 0.8, 2.2), crushSlash: sweep(-1, 1.0, 0.4) },
  rogue:         { basic: sweep(-1, 1.5, 0.9), basic2: sweep(1, 0.8, 1.7), basic3: sweep(-1, 0.8, 1.6), basic4: down(0.55), dash: down(0.55), spin: sweep(1, 0.8, 1.7) },
  'rogue:alt':   { altBasic: down(0.55), altBasic2: sweep(-1, 0.8, 2.1), dash: thrust(1.1), spin: sweep(-1, 0.9, 1.9) },
  berserker:     { basic: sweep(-1, 2.0, 0.8), basic2: sweep(1, 0.7, 1.7), basic3: sweep(-1, 1.9, 1.2), basic4: down(0.55), dash: down(-0.55), spin: sweep(-1, 1.8, 1.0) },
  'mage:alt':    { altBasic: sweep(-1, 1.6, 0.9), basic4: down(0.55), dash: down(0.55), spin: sweep(-1, 1.0, 1.8) },
});
const SPIN = sweep(-1, 0.9, 1.7), THRUST = thrust(1.2);
export function slashPath(kit, clip, alt){
  const row = (alt && PATHS[kit + ':alt']) || PATHS[kit];
  return (row && row[clip]) || (clip === 'spin' ? SPIN : THRUST);
}

/* 職ごとの色と形。color = 主の色、hot = 刃先の芯、shade = 内側の濃い色、band = 三日月の厚み(半径に対する割合)、
   edge = 形(0 なめらか / 1 二枚の刃 / 2 荒くちぎれる)、life = 出てから消えるまで(秒) */
const L = (color, hot, shade, band, edge, life) => Object.freeze({ color, hot, shade, band, edge, life });
export const SLASH_LOOKS = Object.freeze({
  warrior:      L(0xff9a2e, 0xfff6d8, 0xe0480c, 0.36, 0, 0.34),
  battleKnight: L(0x8cc4ff, 0xffffff, 0x2f6ad8, 0.48, 0, 0.38),
  rogue:        L(0x3cf290, 0xf0fff6, 0x0a9a5a, 0.40, 1, 0.30),
  berserker:    L(0xff3b22, 0xffe0b0, 0xa00a10, 0.46, 2, 0.36),
  mage:         L(0x58b8ff, 0xf0fbff, 0x2a5ae0, 0.32, 0, 0.32),
  archmage:     L(0x7a86ff, 0xffe9a0, 0x3a34c0, 0.32, 1, 0.32),
  archer:       L(0xffd84a, 0xfffbe0, 0xd08a10, 0.22, 0, 0.28),
  hawkEye:      L(0xffc638, 0xffffff, 0xc87808, 0.22, 1, 0.28),
  wanderer:     L(0xa874ff, 0xeee2ff, 0x5420b0, 0.38, 2, 0.34),
});
export function slashLook(kit){ return SLASH_LOOKS[kit] || SLASH_LOOKS.warrior; }

/* 段の強さ = 三日月の厚み。外の縁(届く距離)は変えない */
const POWER = Object.freeze({ 1: 0.85, 2: 0.95, 3: 1.05, finish: 1.4, dodge: 1.15 });
export function slashPower(styleKey){ return POWER[styleKey] || POWER[1]; }

export const SLASH_SWEEP = 0.07;     // 先頭が走り切るまで(秒)
export const SLASH_TAIL_AT = 0.06;   // 尾がちぎれ始める時刻(秒)
/* 出てから t 秒の姿。head / tail = 通り道の上の先頭と尾(0..1)。from = 出した瞬間の先頭
   (当たる瞬間を持つ職は、武器がもう体の前まで来ているので 0.5) */
export function slashAt(t, life, from){
  const f = Math.max(0, Math.min(1, from || 0)), T = Math.max(0, t || 0), end = Math.max(SLASH_TAIL_AT + 0.05, life || 0.3);
  const s = Math.min(1, T / (SLASH_SWEEP * (1 - f) || 1e-6));
  const k = Math.max(0, Math.min(1, (T - SLASH_TAIL_AT) / (end - SLASH_TAIL_AT)));
  return { head: f + (1 - f) * s, tail: 1 - (1 - k) * (1 - k), done: T >= end };
}

/* 三日月の厚み。尾は針のように細く、先頭の手前が一番厚く、刃先で切れる */
function thick(u){ return u < 0.7 ? Math.pow(Math.sin(Math.PI / 2 * u / 0.7), 1.2) : 1 - 0.7 * Math.pow((u - 0.7) / 0.3, 2); }

/* 形を作る。座標は 足元が原点、+Z が正面、+Y が上。uv = (通り道の上の位置, 内 0 → 外 1)、layer 0 = 武器の光 / 1 = 床を走る衝撃
   (振り下ろしは正面にしか光が無いので、左右の当たる範囲は床の衝撃が見せる。槍のように狭い突きには要らない) */
const SEG = 40, FLOOR_Y = 0.17;
export function slashShape(path, range, angle, band, twin){
  const pos = [], uv = [], layer = [], index = [];
  const grid = (n, cols, at, lay) => {
    const base = layer.length;
    for(let i = 0; i <= n; i++) for(let c = 0; c < cols.length; c++){
      const p = at(i / n, cols[c]);
      pos.push(p[0], p[1], p[2]); uv.push(i / n, p[3]); layer.push(lay);
    }
    const w = cols.length;
    for(let i = 0; i < n; i++) for(let c = 0; c < w - 1; c++){
      const a = base + i * w + c;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  };
  if(path.kind === 'sweep'){
    /* 狭い角度の職は、尾だけを振り始めの側へ伸ばす(武器は当たる範囲の外から入ってくる)。伸びた所は針のように細い。
       twin = 二枚刃。少し下・少し内側を、もう一枚が並んで走る */
    const wind = Math.max(0, 1.5 - angle) * 0.8, w = wind / (2 * angle + wind);
    const thin = u => (u < w ? 0.12 * u / w : 0.12 * (1 - (u - w) / (1 - w)) + thick((u - w) / (1 - w)));
    for(const b of twin ? [[1, 0], [0.8, -0.38]] : [[1, 0]]) grid(SEG, [0, 0.5, 1], (u, v) => {
      const a = path.dir * (-angle - wind + (2 * angle + wind) * u), R = range * b[0], r = R * (1 - band * thin(u) * (1 - v));
      const e = u * u * (3 - 2 * u), h = path.h0 + (path.h1 - path.h0) * e;
      return [Math.sin(a) * r, Math.max(FLOOR_Y, h + b[1] + (1.1 - h) * (1 - r / R)), Math.cos(a) * r, v];
    }, 0);
  } else if(path.kind === 'down'){
    const up = Math.min(range * 0.75, 2.5), hc = 1.0;
    grid(SEG, [0, 0.5, 1], (u, v) => {
      const a = 2.6 - u * 3.0, r = 1 - band * thick(u) * (1 - v), y = Math.max(FLOOR_Y, hc + Math.sin(a) * r * up);
      return [(y - hc) * path.lean, y, Math.cos(a) * r * range, v];
    }, 0);
  } else {
    grid(SEG, [-1, 0, 1], (u, v) => {
      const w = Math.min(0.42, range * 0.13) * (band / 0.36) * Math.sin(Math.PI * Math.pow(u, 1.9));
      return [v * w, path.h0 + v * w * 0.5, 0.35 + (range - 0.35) * u, 1 - Math.abs(v)];
    }, 0);
  }
  if(path.kind !== 'sweep' && angle > 0.5){
    grid(32, [0, 1], (u, v) => {
      const a = (2 * u - 1) * angle, r = range * (1 - 0.16 * (1 - v) * Math.sqrt(Math.sin(Math.PI * u)));
      return [Math.sin(a) * r, FLOOR_Y, Math.cos(a) * r, v];
    }, 1);
  }
  return { pos, uv, layer, index };
}
/* 光の終わりの点(火花を出す所)と、武器の進む向き。形と同じ座標 */
export function slashEnd(path, range, angle){
  if(path.kind !== 'sweep') return { x: 0, y: path.kind === 'down' ? 0.3 : path.h0, z: range * 0.95, dx: 0, dz: 1 };
  const a = path.dir * angle * 0.94;
  return { x: Math.sin(a) * range * 0.95, y: path.h1, z: Math.cos(a) * range * 0.95, dx: Math.cos(a) * path.dir, dz: -Math.sin(a) * path.dir };
}
