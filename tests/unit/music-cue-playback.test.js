/* 戦闘・ボスの曲への切り替え(MUSIC-AUDIO-REBUILD-001。src/audio/audio.js の setMusicCue)。
   audio.js を偽の AudioContext / fetch で動かし、「どの音源が、いつ、どの位置から、どの音量へ動くか」を確かめる。
     - 探索 → 戦闘: 場所の曲を 1 秒で下げ、戦闘の曲を頭から 0.8 秒で上げる(同時に鳴るのは 2 つまで)
     - 戦闘 → 探索: 戦闘の曲を 2.5 秒で下げ、場所の曲を「戦闘の間も鳴っていたとしたら」の位置から 2.5 秒で上げる
     - ボスのフェーズ: 同じ位置から 2 秒でクロスフェード
     - 手続き生成の場所: 止めずに音量だけを下げ、戻るときに上げる(頭から鳴り直さない)
     - 読めない戦闘の曲: 場所の曲のまま
     - 場所を移る: 0.6 秒のフェード(瞬断しない)。タイトル(stopBgm)は 0.08 秒のまま */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BGM_TRACK_OPTIONS, BGM_CUE_OPTIONS, BGM_CUES, BGM_TRACKS } from '../../src/audio/asset-manifest.js';

const RATE = 1000;
const URLS = ['explore-dusk', 'battle', 'boss-p1', 'boss-p2', 'tavern-6-complete'];
const LEN = { 'explore-dusk':62, battle:32, 'boss-p1':50, 'boss-p2':50, 'tavern-6-complete':49.766667 };

function harness({ fail = () => false, delay = () => 0 } = {}){
  const log = { fetches:[], sources:[], oscillators:0, gains:[] };
  let now = 0;
  const param = v=>({ value:v, events:[], cancelScheduledValues(){}, setValueAtTime(x, t){ this.events.push(['set', x, t]); this.value = x; },
    linearRampToValueAtTime(x, t){ this.events.push(['ramp', x, t]); this.value = x; }, exponentialRampToValueAtTime(x){ this.value = x; }, setTargetAtTime(){} });
  const node = ()=>({ connect(d){ this.to = d; return d; }, disconnect(){ this.disconnected = true; }, gain:param(1), frequency:param(0), detune:param(0), Q:param(0), type:'' });
  class Ctx {
    constructor(){ this.sampleRate = 44100; this.state = 'running'; this.destination = { name:'destination' }; Ctx.last = this; }
    get currentTime(){ return now; }
    createGain(){ const g = node(); log.gains.push(g); return g; }
    createBiquadFilter(){ return node(); }
    createConvolver(){ return node(); }
    createStereoPanner(){ return { ...node(), pan:param(0) }; }
    createOscillator(){ log.oscillators++; const o = { ...node(), stops:0, start(){}, stop(){ this.stops++; } }; (log.osc ||= []).push(o); return o; }
    createBuffer(chs, len, rate){
      const d = Array.from({ length:chs }, ()=>new Float32Array(len));
      return { getChannelData:c=>d[c], duration:len / (rate || this.sampleRate), length:len, numberOfChannels:chs, sampleRate:rate || this.sampleRate };
    }
    createBufferSource(){
      const s = { ...node(), buffer:null, loop:false, started:null, stopped:null, start(when, offset){ this.started = { when, offset }; }, stop(t){ this.stopped = t ?? 0; } };
      log.sources.push(s);
      return s;
    }
    decodeAudioData(data){
      const name = URLS[data.byteLength - 1], len = Math.round(LEN[name] * RATE);
      const ch = [0, 1].map(c=>Float32Array.from({ length:len }, (_, i)=>Math.sin(i / 9 + c)));
      return Promise.resolve({ duration:len / RATE, length:len, numberOfChannels:2, sampleRate:RATE, getChannelData:c=>ch[c], name });
    }
    resume(){ return Promise.resolve(); }
    suspend(){ return Promise.resolve(); }
  }
  globalThis.window = { AudioContext:Ctx };
  globalThis.fetch = async url=>{
    log.fetches.push(url);
    const ms = delay(url);
    if(ms) await new Promise(r=>setTimeout(r, ms));
    const name = URLS.find(n=>url.endsWith(`/${n}.mp3`));
    if(!name || fail(url)) return { ok:false, status:404, arrayBuffer:async ()=>new ArrayBuffer(0) };
    return { ok:true, status:200, arrayBuffer:async ()=>new ArrayBuffer(URLS.indexOf(name) + 1) };
  };
  log.at = t=>{ now = t; };
  return log;
}
const flush = async ()=>{ for (let i = 0; i < 6; i++) await new Promise(r=>setTimeout(r, 0)); };
const periodOf = (opts)=>Math.round((opts.loopEnd - opts.loopStart) * RATE);
const voicesOf = (log, opts)=>log.sources.filter(s=>s.buffer && s.buffer.length === periodOf(opts));
const lastRamp = s=>s.to.gain.events.filter(e=>e[0] === 'ramp').pop();
const isFading = s=>{ const r = lastRamp(s); return r && r[1] === 0; };

test('登録: 戦闘・ボスの曲(ボスはフェーズの変奏 p1 / p2、同じループ点)と宵待ちの村の探索曲', () => {
  assert.equal(BGM_CUES.battle.url, '/audio/bgm/battle.mp3');
  assert.deepEqual(BGM_CUES.boss.variants, { p1:'/audio/bgm/boss-p1.mp3', p2:'/audio/bgm/boss-p2.mp3' });
  assert.equal(BGM_TRACKS.duskvillage, '/audio/bgm/explore-dusk.mp3');
  for (const o of [BGM_CUE_OPTIONS.battle, BGM_CUE_OPTIONS.boss, BGM_TRACK_OPTIONS.duskvillage]) assert.ok(o.gain > 0 && o.gain <= 1 && o.loopEnd > o.loopStart);
});

test('探索 → 戦闘 → 探索: 場所の曲は下がって、戦闘の後は「鳴り続けていた」位置から戻る。戦闘の曲は頭から', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=cue1');
  audio.playBgm('duskvillage');
  await flush();
  const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  assert.equal(w.started.offset, 0);
  const origin = w.started.when;
  log.at(12.3);
  audio.setMusicCue('battle');
  await flush();
  const [b] = voicesOf(log, BGM_CUE_OPTIONS.battle);
  assert.equal(b.started.offset, 0, '戦闘の曲は頭から');
  const rb = lastRamp(b);
  assert.ok(Math.abs(rb[1] - 0.4 * BGM_CUE_OPTIONS.battle.gain) < 1e-9 && Math.abs(rb[2] - (b.started.when + 0.8)) < 1e-9, '0.8 秒で上がる');
  const rw = lastRamp(w);
  assert.deepEqual([rw[1], +(rw[2] - 12.3).toFixed(6)], [0, 1], '場所の曲は 1 秒で下がる');
  assert.equal(audio.bgmDebugInfo().cue, 'battle');
  // 同じ値を毎フレーム頼んでも何もしない
  const n = log.sources.length;
  audio.setMusicCue('battle'); audio.setMusicCue('battle');
  await flush();
  assert.equal(log.sources.length, n);
  // 戻る
  log.at(40.0);
  audio.setMusicCue('explore');
  await flush();
  const ws = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  assert.equal(ws.length, 2);
  const w2 = ws[1], P = periodOf(BGM_TRACK_OPTIONS.duskvillage) / RATE;
  const expected = ((w2.started.when - origin) % P + P) % P;
  assert.ok(Math.abs(w2.started.offset - expected) < 1e-6, `戻る位置 ${w2.started.offset} = ${expected}(頭からではない)`);
  const r2 = lastRamp(w2);
  assert.ok(Math.abs(r2[2] - (w2.started.when + 2.5)) < 1e-9, '2.5 秒で上がる');
  const rb2 = lastRamp(b);
  assert.deepEqual([rb2[1], +(rb2[2] - 40).toFixed(6)], [0, 2.5], '戦闘の曲は 2.5 秒で下がる');
  assert.equal(log.fetches.filter(u=>u.endsWith('explore-dusk.mp3')).length, 1, '場所の曲は読み直さない(戦闘の間も手放さない)');
  audio.stopBgm();
});

test('ボス: フェーズ 2 で同じ位置から 2 秒のクロスフェード。戦闘 → ボスは別の曲として頭から', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=cue2');
  audio.playBgm('clocktower');
  log.at(3);
  audio.setMusicCue('battle');
  await flush();
  log.at(8);
  audio.setMusicCue('boss', 'p1');
  await flush();
  const [p1] = voicesOf(log, BGM_CUE_OPTIONS.boss);
  assert.equal(p1.started.offset, 0, 'ボスの曲は頭から');
  const [b] = voicesOf(log, BGM_CUE_OPTIONS.battle);
  assert.ok(isFading(b), '戦闘の曲は下がる');
  log.at(8 + 31.7);
  audio.setMusicCue('boss', 'p2');
  await flush();
  const all = voicesOf(log, BGM_CUE_OPTIONS.boss);
  assert.equal(all.length, 2);
  const p2 = all[1], P = 48;
  const expected = ((p2.started.when - p1.started.when) % P + P) % P;
  assert.ok(Math.abs(p2.started.offset - expected) < 1e-6, `同じ位置 ${p2.started.offset} = ${expected}`);
  const r = lastRamp(p1);
  assert.deepEqual([r[1], +(r[2] - p2.started.when).toFixed(6)], [0, 2], 'p1 は 2 秒で下がる');
  // 同時に鳴りうる(下げている最中でない)音源は 1 つ
  const live = log.sources.filter(s=>s.buffer && s.buffer.length > 10 * RATE && s.stopped === null && !isFading(s));
  assert.deepEqual(live, [p2]);
  audio.stopBgm();
});

test('手続き生成の場所: 戦闘の間は止めずに音量を 0 へ。戻るときに頭から鳴り直さない', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=cue3');
  audio.playBgm('clocktower');
  const osc = log.oscillators;
  assert.ok(osc > 0);
  // 手続き生成の出力: BGM の系統(2 段)を通って出力へつながり、playBgm の音量(0.4)で始まる GainNode
  const out = log.gains.find(g=>g.to && g.to.to && g.to.to.to && g.to.to.to.name === 'destination' && g.gain.value === 0.4 && g.gain.events.length === 0 && log.gains.indexOf(g) > 0);
  assert.ok(out);
  log.at(5);
  audio.setMusicCue('battle');
  await flush();
  assert.deepEqual(out.gain.events.filter(e=>e[0] === 'ramp').pop(), ['ramp', 0, 6], '1 秒で 0 へ');
  audio.setBgmVolume(0.7);
  assert.equal(out.gain.value, 0, '戦闘中に音量を変えても、下げた手続き生成の BGM は鳴り出さない');
  log.at(20);
  audio.setMusicCue('explore');
  await flush();
  assert.deepEqual(out.gain.events.filter(e=>e[0] === 'ramp').pop(), ['ramp', 0.7, 22.5], '2.5 秒で今の音量へ');
  assert.equal(log.oscillators, osc, '作り直さない');
  assert.ok(log.osc.every(o=>o.stops === 0), '止めていない');
  audio.stopBgm();
});

test('戦闘の曲が読めないときは場所の曲のまま(何も下げない)', async () => {
  const warn = console.warn; const warned = [];
  console.warn = (...a)=>warned.push(a.join(' '));
  try{
    const log = harness({ fail:url=>/battle\.mp3$/.test(url) });
    const audio = await import('../../src/audio/audio.js?case=cue4');
    audio.playBgm('duskvillage');
    await flush();
    const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
    log.at(4);
    audio.setMusicCue('battle');
    await flush();
    assert.ok(!isFading(w) && w.stopped === null, '場所の曲は鳴り続ける');
    assert.ok(warned.some(x=>/battle\.mp3/.test(x)));
    audio.stopBgm();
  }finally{ console.warn = warn; }
});

test('場所を移る: 前の曲は 0.6 秒で下がる(瞬断しない)。戦闘の状態も探索に戻る。タイトル(stopBgm)は 0.08 秒', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=cue5');
  audio.playBgm('duskvillage');
  await flush();
  const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  log.at(10);
  audio.setMusicCue('battle');
  await flush();
  const [b] = voicesOf(log, BGM_CUE_OPTIONS.battle);
  log.at(15);
  audio.playBgm('tavern', 'complete');
  assert.equal(audio.bgmDebugInfo().cue, 'explore');
  const rb = lastRamp(b);
  assert.deepEqual([rb[1], +(rb[2] - 15).toFixed(6)], [0, 0.6]);
  assert.ok(w.stopped !== null, '下げていた場所の曲も止まっている');
  await flush();
  const [t] = voicesOf(log, BGM_TRACK_OPTIONS.tavern);
  assert.ok(t, '酒場の曲');
  // 酒場が読み込まれた後も、戦闘の曲は 0.6 秒のフェードのまま(短いフェードで上書きしない)
  assert.deepEqual([lastRamp(b)[1], +(lastRamp(b)[2] - 15).toFixed(6)], [0, 0.6]);
  log.at(30);
  audio.stopBgm();
  const rt = lastRamp(t);
  assert.ok(rt[1] === 0 && rt[2] <= 30.08 + 1e-9, 'stopBgm は 0.08 秒');
  audio.setMusicCue('battle');
  await flush();
  assert.equal(voicesOf(log, BGM_CUE_OPTIONS.battle).length, 1, 'タイトルでは戦闘の曲を鳴らさない');
});

/* 独立 Reviewer の指摘(Round 1)の再発防止 */
test('R-1: 戦闘の曲が読めないまま探索へ戻っても、場所の曲は鳴り続ける', async () => {
  const warn = console.warn; console.warn = ()=>{};
  try{
    const log = harness({ fail:url=>/battle\.mp3$/.test(url) });
    const audio = await import('../../src/audio/audio.js?case=r1');
    audio.playBgm('duskvillage');
    await flush();
    const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
    log.at(4); audio.setMusicCue('battle'); await flush();
    log.at(9); audio.setMusicCue('explore'); await flush();
    assert.ok(!isFading(w) && w.stopped === null, '場所の曲は下げない・止めない');
    assert.equal(voicesOf(log, BGM_TRACK_OPTIONS.duskvillage).length, 1, '作り直さない');
    // 読み込み中に戻った場合も同じ
    audio.stopBgm();
  }finally{ console.warn = warn; }
});

test('R-2: 場所の曲より先に戦闘の曲が読めた: 場所の曲は戦闘の間は鳴らさず、戦闘の曲を切らない。戻ると場所の曲が上がる', async () => {
  const log = harness({ delay:url=>/explore-dusk\.mp3$/.test(url) ? 30 : 0 });
  const audio = await import('../../src/audio/audio.js?case=r2');
  audio.playBgm('duskvillage');
  log.at(0.5);
  audio.setMusicCue('battle');
  await flush();
  const [b] = voicesOf(log, BGM_CUE_OPTIONS.battle);
  assert.ok(b, '戦闘の曲');
  await new Promise(r=>setTimeout(r, 60)); await flush();
  assert.equal(voicesOf(log, BGM_TRACK_OPTIONS.duskvillage).length, 0, '戦闘の間は場所の曲を鳴らさない');
  assert.ok(!isFading(b) && b.stopped === null, '戦闘の曲は切れない');
  log.at(20);
  audio.setMusicCue('explore');
  await flush();
  const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  assert.ok(w, '戻ると場所の曲が鳴る');
  assert.ok(w.started.offset > 0, '頭からではなく、読み終わってからの時計の位置');
  assert.deepEqual([lastRamp(b)[1], +(lastRamp(b)[2] - 20).toFixed(6)], [0, 2.5]);
  audio.stopBgm();
});

test('R-4: 戦闘の始まりの直後に場所を移っても、同時に鳴りうる BGM は 2 つまで', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=r4');
  audio.playBgm('duskvillage');
  await flush();
  log.at(10); audio.setMusicCue('battle'); await flush();
  log.at(10.3); audio.playBgm('tavern', 'complete'); await flush();
  const now = 10.3;
  const audible = log.sources.filter(s=>s.buffer && s.started && (s.stopped === null || s.stopped > now + 0.08 + 0.05 + 1e-9));
  assert.ok(audible.length <= 2, `鳴りうる音源 ${audible.length}`);
  assert.ok(audio.bgmDebugInfo().total <= 4);   // 切った音源は台帳に 0.08 秒だけ残る
  audio.stopBgm();
});

test('R-7: タイトル(stopBgm)では、場所の移動で下がっている途中の手続き生成の BGM も 0.08 秒で止める', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=r7');
  audio.playBgm('clocktower');
  const osc = log.osc.slice();
  log.at(3); audio.playBgm('clocktower');
  log.at(3.1); audio.stopBgm();
  await new Promise(r=>setTimeout(r, 150));
  assert.ok(osc.every(o=>o.stops > 0), '前の場所の手続き生成も止まっている');
});

test('R-5: 場所を移っても、全ての場所で共通の戦闘の曲は読み直さない。前の場所のボスの曲は手放す', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=r5');
  audio.playBgm('duskvillage');
  audio.releaseMusicCues(); audio.preloadMusicCue('battle'); audio.preloadMusicCue('boss', 'p1');
  await flush();
  audio.playBgm('clocktower');
  audio.releaseMusicCues(); audio.preloadMusicCue('battle');
  await flush();
  assert.equal(log.fetches.filter(u=>u.endsWith('/battle.mp3')).length, 1, '戦闘の曲は 1 回だけ読む');
  audio.playBgm('clocktower');
  audio.releaseMusicCues(); audio.preloadMusicCue('battle'); audio.preloadMusicCue('boss', 'p1');
  await flush();
  assert.equal(log.fetches.filter(u=>u.endsWith('/boss-p1.mp3')).length, 2, 'ボスのいない場所を挟むとボスの曲は手放している');
  audio.stopBgm();
});

test('N-1: 場所の曲の読み込み中に戦闘 → 探索と戻っても、場所の曲は 1 つだけ', async () => {
  const log = harness({ delay:url=>/explore-dusk\.mp3$/.test(url) ? 60 : 0 });
  const audio = await import('../../src/audio/audio.js?case=n1');
  audio.playBgm('duskvillage');
  log.at(0.5); audio.setMusicCue('battle'); await flush();
  log.at(6); audio.setMusicCue('explore'); await flush();
  await new Promise(r=>setTimeout(r, 100)); await flush();
  const ws = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage).filter(s=>s.stopped === null && !isFading(s));
  assert.equal(ws.length, 1, '場所の曲は 1 つ');
  assert.ok(audio.bgmDebugInfo().voices <= 2);
  audio.stopBgm();
});

/* MUSIC-AUDIO-REBUILD-001-B: ボス撃破後の BGM のライフサイクル(audio.js の側) */
const audibleAt = (log, t)=>log.sources.filter(s=>s.buffer && s.started && (s.stopped === null || s.stopped > t + 1e-9));

test('B-2〜B-5・B-7・B-9: ボスのフェーズ 2 の変奏の最中に撃破 → 探索: p1 / p2 とも消え、ボス曲は 2.5 秒で下がり、場所の曲が戦闘前の位置から戻る。フェードは 1 回', async () => {
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=b1');
  audio.playBgm('duskvillage');
  await flush();
  const [w] = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  const origin = w.started.when;
  log.at(10); audio.setMusicCue('boss', 'p1'); await flush();
  const [p1] = voicesOf(log, BGM_CUE_OPTIONS.boss);
  log.at(40); audio.setMusicCue('boss', 'p2'); await flush();
  const p2 = voicesOf(log, BGM_CUE_OPTIONS.boss)[1];
  log.at(41);   // クロスフェード(2 秒)の途中で撃破 → 4 秒の静けさの後に探索
  audio.setMusicCue('explore'); await flush();
  assert.equal(audio.bgmDebugInfo().cue, 'explore');
  const r2 = lastRamp(p2);
  assert.deepEqual([r2[1], +(r2[2] - 41).toFixed(6)], [0, 2.5], 'ボス曲(p2)は 2.5 秒で下がる');
  assert.ok(p1.stopped !== null && p1.stopped <= 41 + 0.08 + 0.05 + 1e-9, '下がっていく途中の p1 は短く切る');
  const ws = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage);
  assert.equal(ws.length, 2);
  const w2 = ws[1], P = periodOf(BGM_TRACK_OPTIONS.duskvillage) / RATE;
  assert.ok(Math.abs(w2.started.offset - (((w2.started.when - origin) % P + P) % P)) < 1e-6, '戦闘前からの時計の位置');
  assert.ok(Math.abs(lastRamp(w2)[2] - (w2.started.when + 2.5)) < 1e-9 && lastRamp(w2)[1] > 0, '2.5 秒で上がる');
  assert.ok(audibleAt(log, 41.2).length <= 2, '同時に鳴るのは 2 つまで(戻る場所の曲 + 下がっていくボス曲)');
  // 毎フレーム「探索」を頼んでもフェードは重ならない(ランプが増えない)
  const n2 = p2.to.gain.events.length, nw = w2.to.gain.events.length, ns = log.sources.length;
  for (let i = 0; i < 30; i++) audio.setMusicCue('explore');
  await flush();
  assert.equal(p2.to.gain.events.length, n2);
  assert.equal(w2.to.gain.events.length, nw);
  assert.equal(log.sources.length, ns);
  audio.stopBgm();
});

test('B-8: 撃破の直前に頼んだボス曲(p2)の読み込みが探索へ戻った後に終わっても、ボス曲は鳴り出さない', async () => {
  const log = harness({ delay:url=>/boss-p2\.mp3$/.test(url) ? 50 : 0 });
  const audio = await import('../../src/audio/audio.js?case=b2');
  audio.playBgm('duskvillage');
  await flush();
  log.at(5); audio.setMusicCue('boss', 'p1'); await flush();
  log.at(30); audio.setMusicCue('boss', 'p2');      // p2 は読み込み中
  log.at(31); audio.setMusicCue('explore'); await flush();
  await new Promise(r=>setTimeout(r, 120)); await flush();
  const boss = voicesOf(log, BGM_CUE_OPTIONS.boss);
  assert.equal(boss.length, 1, 'p2 の音源は作らない');
  assert.ok(isFading(boss[0]), 'p1 は下がっていく');
  assert.equal(audio.bgmDebugInfo().cue, 'explore');
  const live = voicesOf(log, BGM_TRACK_OPTIONS.duskvillage).filter(s=>s.stopped === null && !isFading(s));
  assert.equal(live.length, 1, '場所の曲だけが鳴る');
  audio.stopBgm();
});

test('B-8: 下げたボス曲の後始末のタイマーが走っても、ボス曲・戦闘の曲は戻らない(台帳から消えるだけ)', async (t) => {
  t.mock.timers.enable({ apis:['setTimeout'] });
  const log = harness();
  const audio = await import('../../src/audio/audio.js?case=b3');
  audio.playBgm('duskvillage');
  for (let i = 0; i < 6; i++){ t.mock.timers.tick(0); await Promise.resolve(); await Promise.resolve(); }
  await flushReal(t);
  log.at(5); audio.setMusicCue('boss', 'p1'); await flushReal(t);
  log.at(20); audio.setMusicCue('explore'); await flushReal(t);
  const before = log.sources.length;
  log.at(30);
  t.mock.timers.tick(10_000);   // killVoice の後始末のタイマー
  await flushReal(t);
  assert.equal(log.sources.length, before, '新しい音源を作らない');
  assert.equal(audio.bgmDebugInfo().voices, 1, '場所の曲だけが台帳に残る');
  assert.equal(audio.bgmDebugInfo().cue, 'explore');
  audio.stopBgm();
});
async function flushReal(t){ for (let i = 0; i < 10; i++){ t.mock.timers.tick(1); await new Promise(r=>setImmediate(r)); } }
