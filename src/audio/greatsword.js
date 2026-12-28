// 大剣の音(GXR-008-4、DEC-085)
//
// 風(刃が空気を押す。膨らんでから抜ける)・芯(刃が届く瞬間)・余韻(空気と鋼が収まる)の 3 層で組む。
// 時刻は「刃が届く瞬間」= 0。負の at は届く前。鳴らし始めは lead 秒前(core/weapon-sfx.js の SWING_SFX_LEAD)。
// 低い胴だけだと iPhone 本体のスピーカーでは消えるので、300〜800Hz に胴の倍音を必ず 1 本置く。
// 高い帯域の狭いノイズと高い三角波は使わない(鳥の鳴き声に聞こえる。tests/unit/greatsword-sfx.test.js)。

// air: 帯域ノイズ。at から rise 秒で膨らみ(f0→f1)、fall 秒で抜ける(f1→f2)
const air = (at, rise, fall, peak, f0, f1, f2, q) => Object.freeze({ kind: 'air', at, rise, fall, peak, f0, f1, f2, q });
// body: 音程のある短い胴。すぐ立ち上がって落ちる
const body = (type, at, dur, peak, f0, f1) => Object.freeze({ kind: 'body', type, at, dur, peak, f0, f1 });

export const GREATSWORD_CUES = Object.freeze({
  // 1 段目: 重い刃が動き出す。暗く短い
  gsSwing1: [
    air(-0.10, 0.10, 0.13, 0.48, 260, 760, 300, 0.9),
    air(-0.02, 0.02, 0.06, 0.16, 1500, 2100, 1300, 0.9),
    body('sine', 0, 0.17, 0.15, 112, 64), body('triangle', 0, 0.09, 0.07, 380, 230),
    air(0.05, 0.05, 0.20, 0.12, 340, 300, 160, 0.7),
  ],
  // 2 段目: 返す刃。速く明るい
  gsSwing2: [
    air(-0.09, 0.09, 0.12, 0.45, 380, 1150, 420, 0.9),
    air(-0.025, 0.025, 0.06, 0.15, 1900, 2700, 1500, 0.9),
    body('sine', 0, 0.16, 0.14, 124, 70), body('triangle', 0, 0.09, 0.07, 460, 280),
    air(0.05, 0.05, 0.18, 0.12, 460, 380, 200, 0.7),
  ],
  // 決め: 長く溜まり、振り抜き、低い尾が残る
  gsSwing3: [
    air(-0.18, 0.18, 0.24, 0.62, 180, 980, 220, 0.85),
    air(-0.10, 0.11, 0.26, 0.40, 110, 280, 100, 0.8),
    air(-0.02, 0.02, 0.09, 0.17, 1700, 2500, 1300, 0.9),
    body('sine', 0, 0.34, 0.19, 118, 46), body('triangle', 0, 0.15, 0.10, 380, 200),
    air(0.12, 0.12, 0.42, 0.18, 420, 340, 130, 0.6), body('sine', 0.10, 0.48, 0.045, 60, 41),
  ],
  // 崩し: 一拍引いてから、面で押し込む。風より圧が主役
  gsBreak: [
    air(-0.27, 0.16, 0.10, 0.24, 420, 240, 180, 0.7),
    air(-0.13, 0.13, 0.26, 0.75, 150, 620, 150, 0.8),
    air(-0.08, 0.09, 0.30, 0.50, 90, 210, 80, 0.8),
    body('sine', 0, 0.42, 0.22, 98, 38), body('triangle', 0, 0.18, 0.13, 390, 180),
    air(0.14, 0.12, 0.50, 0.18, 320, 260, 100, 0.6),
  ],
  // 命中(材質の音に重ねる)。刃が入る・押し切る・残る
  cut: [
    air(0, 0.003, 0.20, 1.40, 2600, 2000, 900, 0.8),
    body('triangle', 0, 0.20, 0.34, 540, 300), body('sine', 0, 0.16, 0.13, 104, 46),
    air(0.03, 0.02, 0.18, 0.60, 820, 680, 300, 0.8),
  ],
  cutFinish: [
    air(0, 0.003, 0.28, 1.70, 2700, 2000, 700, 0.8),
    body('triangle', 0, 0.28, 0.42, 520, 250), body('sine', 0, 0.34, 0.20, 100, 38),
    air(0.02, 0.03, 0.26, 0.60, 700, 540, 200, 0.8), air(0.12, 0.08, 0.34, 0.16, 360, 280, 120, 0.6),
  ],
  cutBreak: [
    air(0, 0.003, 0.24, 1.60, 1700, 1300, 480, 0.8),
    body('triangle', 0, 0.32, 0.46, 470, 210), body('sine', 0, 0.44, 0.24, 90, 34),
    body('triangle', 0.045, 0.20, 0.16, 360, 160),   // 二つ目の圧: 相手の足が崩れる
    air(0.03, 0.03, 0.36, 0.75, 540, 420, 150, 0.8),
  ],
});

/** 命中の層の名前。blow = 'finish' | 'break' | それ以外 */
export function cutCue(blow) { return blow === 'break' ? 'cutBreak' : blow === 'finish' ? 'cutFinish' : 'cut'; }

/** 毎回わずかに変える。高さ ±5%・大きさ ±8%・風の長さ ±10%。重さが変わって聞こえるほどは動かさない */
export function greatswordVary(rand = Math.random) {
  return { pitch: 0.95 + rand() * 0.10, level: 0.92 + rand() * 0.16, wind: 0.90 + rand() * 0.20 };
}

/** 鳴らす。t = 今、lead = 刃が届くまでの秒(届く前の層は、その長さへ縮める) */
export function playGreatsword(ctx, noiseBuffer, to, name, { t = ctx.currentTime, lead = 0, gain = 1, vary = greatswordVary() } = {}) {
  const layers = GREATSWORD_CUES[name]; if (!layers) return;
  const before = Math.max(0, ...layers.map(l => -l.at)), fit = before > 0 ? Math.min(1, lead / before) : 1;
  for (const l of layers) {
    const at = t + lead + (l.at < 0 ? l.at * fit : l.at), g = ctx.createGain(), peak = Math.max(0.0002, l.peak * gain * vary.level);
    g.gain.setValueAtTime(0.0001, at);
    g.connect(to);
    if (l.kind === 'body') {
      const o = ctx.createOscillator(); o.type = l.type;
      o.frequency.setValueAtTime(l.f0 * vary.pitch, at); o.frequency.exponentialRampToValueAtTime(l.f1 * vary.pitch, at + l.dur);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + l.dur);
      o.connect(g); o.start(at); o.stop(at + l.dur + 0.02);
      continue;
    }
    const rise = Math.max(0.003, l.rise * (l.at < 0 ? fit : 1)), end = at + rise + l.fall * vary.wind;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noiseBuffer; s.loop = true;
    f.type = 'bandpass'; f.Q.value = l.q;
    f.frequency.setValueAtTime(l.f0 * vary.pitch, at);
    f.frequency.exponentialRampToValueAtTime(l.f1 * vary.pitch, at + rise); f.frequency.exponentialRampToValueAtTime(l.f2 * vary.pitch, end);
    g.gain.exponentialRampToValueAtTime(peak, at + rise); g.gain.exponentialRampToValueAtTime(0.0001, end);
    s.connect(f); f.connect(g); s.start(at, (vary.pitch * 7) % 0.5); s.stop(end + 0.02);
  }
}

/* 一振りで何体にも当たった時、同じ命中音を満額で重ねない。n = 直前 HIT_STACK_SEC の間に鳴った数 */
export const HIT_STACK_SEC = 0.05;
export function hitStackGain(n) { return n <= 0 ? 1 : Math.max(0.12, 0.55 / n); }
