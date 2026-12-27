// 音の経路(GXR-008-1、DEC-077)
//
//   BGM  → bgm(会話の間 / 重い一撃の時だけ下がる)──┐
//   SE   → fx ─┐                                       ├→ 全体のリミッター → 出力
//   環境 → amb ├→ sfx(「効果音」の音量設定)──────────┘
//   UI   → ui ─┘
//
// BGM の音量設定は、これまでどおり曲ごとの GainNode が持つ。環境音と UI は「効果音」の設定に従う
// (設定の項目とセーブの形は変えない)。

/* リミッター: −3dB を越えた所だけを抑える。DynamicsCompressorNode は仕様で、全体を
   (0dB の入力が出てくる大きさの逆数)^0.6 だけ持ち上げるので、その分を後ろで戻す。
   普段の音量は、直結していた時と変わらない(tests/audio-mix.spec.js) */
export const LIMIT_THRESHOLD = -3, LIMIT_RATIO = 20;
export const LIMIT_TRIM = Math.pow(10, (LIMIT_THRESHOLD - LIMIT_THRESHOLD / LIMIT_RATIO) * 0.6 / 20);

export const DUCK_TALK = 0.708;   // 会話の間 −3dB
export const DUCK_HIT = 0.75;     // 重い一撃 −2.5dB
export const HIT_ATTACK = 0.02, HIT_HOLD = 0.12, HIT_RELEASE = 0.35;
const TALK_IN = 0.4, TALK_OUT = 0.8;

export function createMix(ctx, sfxVolume, ambientMix){
  const gain = (v, to)=>{ const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  let out = ctx.destination;
  if(ctx.createDynamicsCompressor){
    const trim = gain(LIMIT_TRIM, out), c = ctx.createDynamicsCompressor();
    c.threshold.value = LIMIT_THRESHOLD; c.knee.value = 0; c.ratio.value = LIMIT_RATIO;
    c.attack.value = 0.001; c.release.value = 0.12;
    c.connect(trim); out = c;
  }
  const sfx = gain(sfxVolume, out);
  const hit = gain(1, out), bgm = gain(1, hit);
  return { bgm, hit, sfx, fx: gain(1, sfx), amb: gain(ambientMix, sfx), ui: gain(1, sfx), talking: false };
}

function rampFrom(g, t){ g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }

// 会話の間だけ BGM を下げる。毎フレーム呼んでよい(変わった時だけ動く)
export function duckForTalk(ctx, mix, on){
  if(mix.talking === !!on) return;
  mix.talking = !!on;
  const g = mix.bgm.gain, t = ctx.currentTime;
  rampFrom(g, t);
  g.linearRampToValueAtTime(on ? DUCK_TALK : 1, t + (on ? TALK_IN : TALK_OUT));
}

/* 重い一撃: BGM を一瞬だけ引いて、一撃を前へ出す。続けて当たっても DUCK_HIT より下がらない */
export function duckForHit(ctx, mix){
  const g = mix.hit.gain, t = ctx.currentTime;
  rampFrom(g, t);
  g.linearRampToValueAtTime(DUCK_HIT, t + HIT_ATTACK);
  g.setValueAtTime(DUCK_HIT, t + HIT_ATTACK + HIT_HOLD);
  g.linearRampToValueAtTime(1, t + HIT_ATTACK + HIT_HOLD + HIT_RELEASE);
}

/* 場所のある音の入口。mono の音を StereoPannerNode へ通すと中央で −3dB になるので √2 を掛けて戻す。
   古い Safari には StereoPannerNode が無いので、その時は大きさだけ */
export function placedInput(ctx, mix, place){
  if(!ctx.createStereoPanner){ const g = ctx.createGain(); g.gain.value = place.gain; g.connect(mix.fx); return { input: g, last: g }; }
  const pan = ctx.createStereoPanner(); pan.pan.value = place.pan; pan.connect(mix.fx);
  const g = ctx.createGain(); g.gain.value = place.gain * Math.SQRT2; g.connect(pan);
  return { input: g, last: pan };
}

export const UI_CUES = new Set(['ui', 'deny', 'levelUp']);
const HEAVY_CUES = new Set(['bigHit', 'punishHit', 'postureBreak', 'ultimate', 'groundBurst', 'bossWake']);
// ボスへの命中は弱い一撃でも bigHit なので、重さの分かる音は重い時だけ(連打で BGM が揺れ続けないように)
export function isHeavyCue(name, arg){
  if(!HEAVY_CUES.has(name)) return false;
  const w = arg && typeof arg === 'object' ? arg.weight : null;
  return w == null || w > 1.5;
}
