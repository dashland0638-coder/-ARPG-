// 音の場所と経路(GXR-008-1、DEC-077): core/sound-space.js・audio/mix-bus.js と、そのつなぎ込み
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeSound, PAN_MAX, SOUND_FLOOR, OTHER_FLOOR_GAIN } from '../../src/core/sound-space.js';
import { createMix, duckForTalk, duckForHit, placedInput, isHeavyCue, UI_CUES, DUCK_TALK, DUCK_HIT, LIMIT_TRIM } from '../../src/audio/mix-bus.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const part = f=> fs.readFileSync(path.join(root, 'src/legacy/parts', f), 'utf8');
const ear = { x:0, y:0, z:0, rx:1, rz:0 };

test('左右: 画面の右の敵は右、左の敵は左。カメラが回れば入れ替わる。片耳だけにはしない', () => {
  assert.ok(placeSound({x:5, y:0, z:0}, ear).pan > 0.2);
  assert.ok(placeSound({x:-5, y:0, z:0}, ear).pan < -0.2);
  assert.equal(placeSound({x:0, y:0, z:9}, ear).pan, 0);
  assert.ok(placeSound({x:5, y:0, z:0}, {...ear, rx:-1}).pan < -0.2);
  assert.equal(placeSound({x:500, y:0, z:0}, ear).pan, PAN_MAX);
  assert.ok(PAN_MAX < 1);
});

test('距離: 近くは元の大きさ、遠いほど小さい。ただし消えない。別の階はさらに小さい', () => {
  const g = d=> placeSound({x:0, y:0, z:d}, ear).gain;
  assert.equal(g(0), 1); assert.equal(g(6), 1);
  assert.ok(g(12) < 1 && g(20) < g(12));
  assert.equal(g(999), SOUND_FLOOR);
  assert.ok(Math.abs(placeSound({x:0, y:8, z:3}, ear).gain - OTHER_FLOOR_GAIN) < 1e-9);
  assert.equal(placeSound({x:0, y:1.5, z:3}, ear).gain, 1, 'ジャンプの高さでは変わらない');
  assert.equal(placeSound(null, ear), null);
  assert.equal(placeSound({x:1, z:1}, null), null);
  assert.equal(placeSound({x:NaN, z:1}, ear), null);
});

function fakeCtx({ panner = true, limiter = true } = {}){
  const param = v=> ({ value:v, events:[], cancelScheduledValues(){}, setValueAtTime(x, t){ this.events.push(['set', x, t]); this.value = x; }, linearRampToValueAtTime(x, t){ this.events.push(['ramp', x, t]); this.value = x; } });
  const node = o=> ({ connect(d){ this.to = d; }, disconnect(){ this.to = null; }, ...o });
  const c = { currentTime:0, destination:{ name:'out' }, createGain:()=> node({ gain:param(1) }) };
  if(panner) c.createStereoPanner = ()=> node({ pan:param(0) });
  if(limiter) c.createDynamicsCompressor = ()=> node({ limiter:true, threshold:param(0), knee:param(0), ratio:param(0), attack:param(0), release:param(0) });
  return c;
}
const chain = n=>{ const r = []; while(n){ r.push(n); n = n.to; } return r; };

test('経路: BGM・SE・環境・UI の 4 系統が、全て同じリミッターを通って出る。効果音の設定は BGM に掛からない', () => {
  const ctx = fakeCtx(), m = createMix(ctx, 0.5, 0.7);
  for(const k of ['bgm', 'fx', 'amb', 'ui']){
    const c = chain(m[k]);
    assert.equal(c.at(-1).name, 'out', k);
    assert.equal(c.filter(n=> n.limiter).length, 1, k);
    assert.equal(c.at(-2).gain.value, LIMIT_TRIM, k);
    assert.equal(c.includes(m.sfx), k !== 'bgm', k);
  }
  assert.equal(m.sfx.gain.value, 0.5); assert.equal(m.amb.gain.value, 0.7);
  // リミッターや左右の仕組みが無い古い環境でも鳴る
  const old = fakeCtx({ panner:false, limiter:false }), n = createMix(old, 0.5, 0.7);
  assert.equal(chain(n.bgm).at(-1).name, 'out');
  assert.equal(chain(placedInput(old, n, { pan:0.5, gain:0.5 }).input).at(-1).name, 'out');
});

test('BGM を下げる: 会話の間だけ約 3dB。毎フレーム呼んでも 1 度だけ。重い一撃は一瞬で、必ず元へ戻る', () => {
  const ctx = fakeCtx(), m = createMix(ctx, 0.5, 0.7);
  for(let i=0;i<5;i++) duckForTalk(ctx, m, true);
  assert.equal(m.bgm.gain.events.filter(e=> e[0] === 'ramp').length, 1);
  assert.equal(m.bgm.gain.value, DUCK_TALK);
  duckForTalk(ctx, m, false);
  assert.equal(m.bgm.gain.value, 1);
  duckForHit(ctx, m); duckForHit(ctx, m);
  const r = m.hit.gain.events.filter(e=> e[0] === 'ramp');
  assert.deepEqual([...new Set(r.map(e=> e[1]))], [DUCK_HIT, 1]);
  assert.equal(m.hit.gain.value, 1);
  assert.ok(r.at(-1)[2] < 0.6);
  for(const v of [DUCK_TALK, DUCK_HIT]){ const db = -20 * Math.log10(v); assert.ok(db >= 2 && db <= 3.1, String(db)); }
});

test('重い一撃: ボスへの弱い連打(bigHit でも重さ 1)では BGM が揺れない', () => {
  assert.ok(isHeavyCue('bigHit')); assert.ok(isHeavyCue('bigHit', {weight:2})); assert.ok(isHeavyCue('postureBreak', null));
  assert.ok(!isHeavyCue('bigHit', {weight:1})); assert.ok(!isHeavyCue('hit', {weight:2})); assert.ok(!isHeavyCue('stepStone', {run:0}));
  assert.ok(UI_CUES.has('ui') && !UI_CUES.has('hit'));
});

test('つなぎ込み: 別の階の敵とボスでは曲を替えない。敵の音は場所を渡し、自分の一撃は中央', () => {
  const loop = part('13-update-loop.js');
  assert.match(loop, /if\(en\.dead \|\| en\.dormant \|\| en\.offFloor\) return;/);
  assert.match(loop, /if\(!en\.isBoss \|\| en\.dead \|\| en\.offFloor\) return;/);
  assert.match(loop, /setSfxEar\(state\.pos\.x, state\.pos\.y, state\.pos\.z, cm\[0\], cm\[2\]\)/);
  assert.match(loop, /setBgmTalkDuck\(!!state\.dialogueActive\)/);
  assert.match(part('07-ai-combat.js'), /materialOf\(en\),[\s\S]{0,200}\}, isAlly \? en\.group\.position : null\)/);
  const audio = fs.readFileSync(path.join(root, 'src/audio/audio.js'), 'utf8');
  assert.doesNotMatch(audio, /connect\((audioCtx|ctx)\.destination\)|startProceduralBgm\(ctx, ctx\.destination/, '出力へ直結しない');
});
