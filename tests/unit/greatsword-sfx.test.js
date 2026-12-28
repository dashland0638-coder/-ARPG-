/* 大剣の音(GXR-008-4、DEC-085)。音の良し悪しは耳で確かめる。ここでは作りの約束だけを守る */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GREATSWORD_CUES, cutCue, greatswordVary, hitStackGain, playGreatsword } from '../../src/audio/greatsword.js';
import { weaponSwingCue, swingSfxLead, scheduledSwingSfxDelay, BREAK_SWING } from '../../src/core/weapon-sfx.js';
import { swingSfxDelay } from '../../src/core/swing-timing.js';
import { BREAK_HIT } from '../../src/core/break-attack.js';

const read = p => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SWINGS = ['gsSwing1', 'gsSwing2', 'gsSwing3', 'gsBreak'], HITS = ['cut', 'cutFinish', 'cutBreak'];
const tail = n => Math.max(...GREATSWORD_CUES[n].map(l => l.at + (l.kind === 'body' ? l.dur : l.rise + l.fall)));
const low = n => GREATSWORD_CUES[n].filter(l => l.kind === 'body' && l.f0 < 130).reduce((s, l) => s + l.peak * l.dur, 0);

test('どの音も 風・芯・余韻 を持ち、小さいスピーカーで聞こえる倍音(300〜550Hz から始まる胴)がある', () => {
  for (const n of [...SWINGS, ...HITS]) {
    const c = GREATSWORD_CUES[n];
    assert.ok(c.some(l => l.kind === 'air'), n + ' 風');
    assert.ok(c.some(l => l.kind === 'body' && l.at === 0 && l.f0 < 130), n + ' 芯');
    assert.ok(c.some(l => l.at > 0), n + ' 余韻');
    assert.ok(c.some(l => l.kind === 'body' && l.f0 >= 300 && l.f0 <= 550), n + ' 倍音');
  }
  for (const n of SWINGS) assert.ok(GREATSWORD_CUES[n].some(l => l.at < 0), n + ' は刃が届く前から膨らむ');
  for (const n of HITS) assert.ok(GREATSWORD_CUES[n].every(l => l.at >= 0), n + ' は当たった瞬間から');
});

test('鳥の鳴き声の構造(高域の狭いノイズ・1kHz 以上の音程)を使わない', () => {
  for (const [n, c] of Object.entries(GREATSWORD_CUES)) for (const l of c) {
    if (l.kind === 'air') assert.ok(l.q < 1.2 && Math.max(l.f0, l.f1, l.f2) <= 3000, n);
    else assert.ok(Math.max(l.f0, l.f1) < 1000, n);
  }
});

test('1 段 → 2 段 → 決め・崩しで、重さと余韻がはっきり変わる', () => {
  assert.ok(tail('gsSwing3') > tail('gsSwing1') * 1.5 && tail('gsBreak') > tail('gsSwing2') * 1.5);
  assert.ok(low('gsSwing3') > low('gsSwing1') * 2 && low('gsBreak') > low('gsSwing1') * 2);
  assert.ok(low('cut') < low('cutFinish') && low('cutFinish') < low('cutBreak'));
  assert.deepEqual([null, 'finish', 'break'].map(cutCue), HITS);
});

test('振りの芯が、刃の届く瞬間に来る(剣士の 3 段と崩し、戦騎士)', () => {
  // [クリップ, 振りの長さ]。0.12 / 0.11 / 0.21 秒で届く
  for (const [job, clip, dur] of [['warrior', 'basic', 0.36], ['warrior', 'basic2', 0.32], ['warrior', 'basic4', 0.5], ['battleKnight', 'basic4', 0.62]]) {
    const cue = weaponSwingCue('greatsword', clip), at = swingSfxDelay({ job, clip, swingDur: dur });
    assert.ok(Math.abs(scheduledSwingSfxDelay(at, cue) + swingSfxLead(cue) - at) < 1e-9, `${job} ${clip}: ${at}`);
  }
  assert.equal(weaponSwingCue('greatsword', BREAK_SWING), 'gsBreak');
  assert.equal(weaponSwingCue('spear', BREAK_SWING), null);
  assert.ok(BREAK_HIT - swingSfxLead('gsBreak') > 0);
  assert.match(read('src/legacy/parts/11-combat-actions.js'), /at: heavy \? BREAK_HIT - swingSfxLead\(heavy\) : BREAK_HIT \* 0\.8/);
});

test('毎回わずかに違うが、重さが変わるほどは動かない', () => {
  for (const r of [0, 0.5, 1]) { const v = greatswordVary(() => r); assert.ok(Math.abs(v.pitch - 1) <= 0.0501 && Math.abs(v.level - 1) <= 0.0801 && Math.abs(v.wind - 1) <= 0.1001); }
  assert.notDeepEqual(greatswordVary(() => 0.1), greatswordVary(() => 0.9));
});

test('一振りで大勢に当たっても、命中音の合計は 1 体の 3 倍を越えない', () => {
  let sum = 0; for (let i = 0; i < 10; i++) { sum += hitStackGain(i); if (i) assert.ok(hitStackGain(i) <= hitStackGain(i - 1)); }
  assert.ok(sum < 3, String(sum));
  assert.ok(read('src/audio/audio.js').includes('cueGain = hitStackGain(hitTimes.length)'));
});

test('短い前置きへ縮めても、芯の時刻は動かない(過去の時刻へ予約しない)', () => {
  const starts = [], param = () => ({ setValueAtTime(v, t) { starts.push(t); }, exponentialRampToValueAtTime() {}, value: 0 });
  const node = () => ({ connect() {}, start(t) { starts.push(t); }, stop() {}, gain: param(), frequency: param(), Q: { value: 0 } });
  const ctx = { currentTime: 5, createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node };
  for (const lead of [0, 0.07, 0.18]) { starts.length = 0; playGreatsword(ctx, {}, {}, 'gsSwing3', { lead }); assert.ok(Math.min(...starts) >= 5 - 1e-9); assert.ok(starts.some(t => Math.abs(t - 5 - lead) < 1e-9)); }
});

test('封印の装置: 火が灯る音は数で上がり、全部灯ると解ける音に替わる。数は装置と同じ値', () => {
  const a = read('src/audio/audio.js'), w = read('src/legacy/parts/02-world-common.js');
  assert.match(a, /sealFlame\(n\)/); assert.match(a, /sealRelease\(\)/);
  assert.match(w, /const lit = d\.dev\.lit\(\); if\(lit >= mapObjectives\.progress\(d\.id\)\.need\) sfx\('sealRelease'\); else sfx\('sealFlame', lit\)/);
});
