/* ゲームの状態 → 鳴らす音楽の種類(MUSIC-AUDIO-REBUILD-001。src/core/music-state.js) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialMusicState, nextMusicState, bossVariant, MUSIC_ENTER, MUSIC_EXIT, CALM_HOLD, NO_COMBAT_MUSIC } from '../../src/core/music-state.js';

const step = (s, o)=>nextMusicState(s, { worldKey:'mansion', dt:0.1, target:0, boss:null, inEvent:false, ...o });

test('探索から始まり、敵が近づく(目標値が ENTER 以上)と通常戦闘へ', () => {
  let s = initialMusicState();
  assert.deepEqual(s, { cue:'explore', variant:null, calm:0 });
  s = step(s, { target:MUSIC_ENTER - 0.01 });
  assert.equal(s.cue, 'explore', '遠くの敵では切り替えない');
  s = step(s, { target:MUSIC_ENTER });
  assert.equal(s.cue, 'battle');
});

test('戦闘の終わりは CALM_HOLD 秒静かな状態が続いてから(柱の陰に入っただけでは戻らない)', () => {
  let s = step(initialMusicState(), { target:0.8 });
  let t = 0;
  while (t < CALM_HOLD - 0.15) { s = step(s, { target:0, dt:0.1 }); t += 0.1; }
  assert.equal(s.cue, 'battle', `${t.toFixed(1)} 秒ではまだ戦闘`);
  // 途中で敵が少し近づくと数え直し
  s = step(s, { target:MUSIC_EXIT + 0.01 });
  assert.equal(s.calm, 0);
  for (let i = 0; i < CALM_HOLD * 10 + 2; i++) s = step(s, { target:0, dt:0.1 });
  assert.equal(s.cue, 'explore');
});

test('ボスが近いとボス戦。フェーズ 2 以降は変奏 p2。通常戦闘より優先', () => {
  let s = step(initialMusicState(), { target:0.9, boss:{ phase:1 } });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p1']);
  s = step(s, { target:0.9, boss:{ phase:2 } });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p2']);
  s = step(s, { target:0.9, boss:{ phase:3 } });
  assert.equal(s.variant, 'p2');
  assert.equal(bossVariant(undefined), 'p1');
  // ボスを倒した直後: 近くに雑魚がいなければ、ボス曲のまま静まるのを待ってから探索へ(戦闘の曲へ一度落とさない)
  s = step(s, { target:0, boss:null });
  assert.equal(s.cue, 'boss');
  for (let i = 0; i < CALM_HOLD * 10 + 2; i++) s = step(s, { target:0, boss:null });
  assert.equal(s.cue, 'explore');
});

test('会話・演出の間は今の音楽を保つ(戦闘曲に切り替わらない・途切れない)', () => {
  let s = initialMusicState();
  s = step(s, { target:1, inEvent:true });
  assert.equal(s.cue, 'explore', '会話の途中で戦闘曲にしない');
  s = step(s, { target:1 });
  assert.equal(s.cue, 'battle');
  for (let i = 0; i < 100; i++) s = step(s, { target:0, inEvent:true });
  assert.equal(s.cue, 'battle', '会話の間は数えない');
});

test('酒場・訓練場では戦闘曲を鳴らさない', () => {
  for (const worldKey of ['tavern', 'training']) {
    assert.ok(NO_COMBAT_MUSIC.has(worldKey));
    const s = nextMusicState({ cue:'battle', variant:null, calm:0 }, { worldKey, dt:0.1, target:1, boss:{ phase:2 } });
    assert.equal(s.cue, 'explore', worldKey);
  }
});

test('元の状態を書き換えない(純粋関数)', () => {
  const s = Object.freeze({ cue:'battle', variant:null, calm:1 });
  const n = step(s, { target:0, dt:0.5 });
  assert.equal(n.calm, 1.5);
  assert.equal(s.calm, 1);
});
