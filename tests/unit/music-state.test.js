/* ゲームの状態 → 鳴らす音楽の種類(MUSIC-AUDIO-REBUILD-001。src/core/music-state.js) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialMusicState, nextMusicState, bossVariant, MUSIC_ENTER, MUSIC_EXIT, CALM_HOLD, NO_COMBAT_MUSIC, HEAT_MAX, HEAT_COOL } from '../../src/core/music-state.js';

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

test('専用の曲を持つボスはその曲。段階と撃破の後の扱いは共通のボス曲と同じ', () => {
  let s = step(initialMusicState(), { target:0.9, boss:{ phase:1, key:'mansionBoss' } });
  assert.deepEqual([s.cue, s.variant], ['boss-lord', 'p1']);
  s = step(s, { target:0.9, boss:{ phase:2, key:'mansionBoss' } });
  assert.deepEqual([s.cue, s.variant], ['boss-lord', 'p2']);
  s = step(s, { target:0, boss:null });
  assert.equal(s.cue, 'boss-lord');
  for (let i = 0; i < CALM_HOLD * 10 + 2; i++) s = step(s, { target:0, boss:null });
  assert.equal(s.cue, 'explore');
  assert.equal(step(initialMusicState(), { target:0.9, boss:{ phase:1, key:'duskEcho' } }).cue, 'boss-echo');
  assert.equal(step(initialMusicState(), { target:0.9, boss:{ phase:1, key:'ghostCaptain' } }).cue, 'boss-captain');
  assert.equal(step(initialMusicState(), { target:0.9, boss:{ phase:1, key:'towerWarden' } }).cue, 'boss-warden');
  for (const key of ['capBoss', 'toString', undefined]) assert.equal(step(initialMusicState(), { target:0.9, boss:{ phase:1, key } }).cue, 'boss');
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

test('会話・演出の間は戦闘曲に切り替わらない。戦いが続く間は途切れない', () => {
  let s = initialMusicState();
  s = step(s, { target:1, inEvent:true });
  assert.equal(s.cue, 'explore', '会話の途中で戦闘曲にしない');
  s = step(s, { target:1 });
  assert.equal(s.cue, 'battle');
  // 戦いが続いている(敵が近い)会話の間は数えない。戦いが終わった後の演出では数える(MUSIC-AUDIO-REBUILD-001-B。
  // 以前の「会話の間は常に数えない」がボス撃破後もボス曲が鳴り続ける原因だった。DEC-053 に記録)
  for (let i = 0; i < 100; i++) s = step(s, { target:MUSIC_EXIT, inEvent:true });
  assert.equal(s.cue, 'battle', '戦いが続く会話の間は数えない');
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

/* MUSIC-AUDIO-REBUILD-001-B: ボス撃破後もボス曲が鳴り続ける不具合の再現と回帰テスト。
   撃破(onBossDefeated)は直ちに会話・演出(宵待ちの村の後日談 → 結果画面)へ入るので、
   「イベント中は今の曲を保つ」だけだと、戦闘が終わっているのに戦闘の曲を保ち続けた */
const bossFight = ()=>{
  let s = step(initialMusicState(), { target:0.9, boss:{ phase:1 } });
  s = step(s, { target:0.9, boss:{ phase:2 } });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p2']);
  return s;
};
const run = (s, sec, o)=>{ for (let i = 0; i < Math.round(sec * 10); i++) s = step(s, { dt:0.1, ...o }); return s; };

test('B-2/B-3: ボス(フェーズ 2 の変奏)を倒した直後から演出が続いても、CALM_HOLD 秒の静けさの後に探索へ戻る', () => {
  let s = bossFight();
  s = run(s, CALM_HOLD - 0.2, { target:0, boss:null, inEvent:true });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p2'], '撃破の演出の始め(4 秒未満)はボス曲のまま(早く切らない)');
  s = run(s, 0.4, { target:0, boss:null, inEvent:true });
  assert.deepEqual([s.cue, s.variant], ['explore', null], '4 秒の静けさで探索へ');
});

test('B-1: 通常戦闘の後に会話が始まっても、戦闘が終わっていれば探索へ戻る', () => {
  let s = step(initialMusicState(), { target:0.8 });
  s = run(s, 1, { target:0 });
  s = run(s, CALM_HOLD, { target:0, inEvent:true });
  assert.equal(s.cue, 'explore');
});

test('B-6: 演出の間も、戦いが続いている(ボスが生きている・敵が近い)なら今の曲を保つ。演出中に戦闘の曲へは入らない', () => {
  let s = bossFight();
  s = run(s, 20, { target:0, boss:{ phase:2 }, inEvent:true });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p2'], 'ボスの段階の会話の間はボス曲のまま');
  s = run(s, 20, { target:0, boss:{ phase:3 }, inEvent:true });
  assert.equal(s.variant, 'p2', '会話の間に変奏を替えない');
  let b = step(initialMusicState(), { target:0.8 });
  b = run(b, 20, { target:MUSIC_EXIT + 0.1, inEvent:true });
  assert.equal(b.cue, 'battle', '敵が近い会話の間は戦闘の曲のまま');
  let e = run(initialMusicState(), 5, { target:1, boss:{ phase:1 }, inEvent:true });
  assert.equal(e.cue, 'explore', '演出の間に戦闘・ボスの曲へは入らない');
});

test('B-10: 酒場・訓練場・探索のままの演出に副作用がない', () => {
  let s = run(initialMusicState(), 10, { target:0, inEvent:true });
  assert.deepEqual(s, { cue:'explore', variant:null, calm:0 });
  for (const worldKey of NO_COMBAT_MUSIC) assert.equal(run(initialMusicState(), 5, { worldKey, target:1, inEvent:true }).cue, 'explore');
});

test('B-2: 演出・会話の間(ボス撃破の後日談・結果画面)もフレームごとに音楽の状態を進める', async () => {
  const fs = await import('node:fs');
  const hud = fs.readFileSync(new URL('../../src/legacy/parts/14-hud-boot.js', import.meta.url), 'utf8');
  // 撃破の後の演出(宵待ちの村の後日談・幽霊船の解放・洋館の再会)は演出の分岐、結果画面などは会話の分岐を通る
  const cut = hud.slice(hud.indexOf('} else if(state.started && cutscene){'), hud.indexOf('} else if(state.started && state.dialogueActive){'));
  assert.ok(cut.length > 0, '演出の分岐');
  assert.match(cut, /\bupdateMusicCue\(dt\)/, '演出の分岐で updateMusicCue を呼ぶ');
  const branch = hud.slice(hud.indexOf('} else if(state.started && state.dialogueActive){'), hud.indexOf('} else if(state.started && state.paused){'));
  assert.ok(branch.length > 0, '会話の分岐');
  assert.match(branch, /\bupdateMusicCue\(dt\)/, '会話の分岐で updateMusicCue を呼ぶ');
  // ボス撃破の経路: onBossDefeated → playDuskEpilogue → playCutscene(cutscene を置く)
  const prog = fs.readFileSync(new URL('../../src/legacy/parts/12-progression-ui.js', import.meta.url), 'utf8');
  assert.match(prog, /function onBossDefeated[\s\S]*?playDuskEpilogue\(/);
  const dusk = fs.readFileSync(new URL('../../src/legacy/parts/14-dungeon-duskvillage.js', import.meta.url), 'utf8');
  assert.match(dusk, /function playDuskEpilogue[\s\S]*?playCutscene\(/);
  const loop = fs.readFileSync(new URL('../../src/legacy/parts/13-update-loop.js', import.meta.url), 'utf8');
  const fn = loop.slice(loop.indexOf('function updateCombatMusic(dt){'), loop.indexOf('let musicState = initialMusicState();'));
  assert.match(fn, /function updateCombatMusic\(dt\)\{[\s\S]*?updateMusicCue\(dt, target\);/, '遊べる間も同じ updateMusicCue');
  assert.match(fn, /function updateMusicCue\(dt[^{]*\{[\s\S]*?nextMusicState\([\s\S]*?inEvent:[\s\S]*?setMusicCue\(musicState\.cue, musicState\.variant\)/);
});

test('B-6: 演出の間、倒していないボスがいれば(18m の外・眠っている)静けさを数えない。撃破した後だけ数える', () => {
  let s = bossFight();
  s = run(s, 20, { target:0, boss:null, bossAlive:true, inEvent:true });
  assert.deepEqual([s.cue, s.variant, s.calm], ['boss', 'p2', 0], '段階の演出でボスから離れてもボス曲のまま(戻った後に頭から鳴り直さない)');
  s = run(s, CALM_HOLD + 0.2, { target:0, boss:null, bossAlive:false, inEvent:true });
  assert.equal(s.cue, 'explore', '倒した後は 4 秒で探索へ');
  // 演出の外は従来どおり(遠いボスは数える: 戦闘の場を離れたら戻る)
  let o = bossFight();
  o = run(o, CALM_HOLD + 0.2, { target:0, boss:null, bossAlive:true });
  assert.equal(o.cue, 'explore');
});

test('通常戦闘: 近づいただけなら p1。斬り合いが続くと p2、離れて冷めると p1 へ戻る(DEC-109)', () => {
  let s = step(initialMusicState(), { target:0.8 });
  assert.deepEqual([s.cue, s.variant], ['battle', 'p1']);
  s = step(s, { target:0.8, clashes:1 });
  assert.equal(s.variant, 'p1', '一度当てただけでは変えない');
  s = step(step(s, { target:0.8, clashes:1 }), { target:0.8, clashes:1 });
  assert.equal(s.variant, 'p2');
  for (let i = 0; i < 20; i++) s = step(s, { target:0.8, clashes:1 });
  let t = 0;
  while (s.variant === 'p2' && t < 30) { s = step(s, { target:0.8 }); t += 0.1; }
  assert.ok(t > 5 && t <= HEAT_MAX / HEAT_COOL + 0.2, `${t.toFixed(1)} 秒で静まる`);
  assert.equal(s.cue, 'battle', '敵が近い間は戦闘の曲のまま');
  s = step(s, { target:0.8, boss:{ phase:1 }, clashes:1 });
  assert.deepEqual([s.cue, s.variant], ['boss', 'p1']);
});
