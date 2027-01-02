/* BGM Composer Studio のコアと試作曲(MUSIC-AUDIO-REBUILD-001。tools/music-composer/studio/)。
   過去の試作の問題(旋律が見えない・環境音が大きすぎる・電子音的な旋律・楽器間の音量の偏り)が
   構造として再発しないことを確かめる。音そのものの確認は render-studio.mjs の stems(tests/unit/studio-bgm.test.js) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'tools/music-composer/studio');
await import(path.join(dir, 'studio-core.js'));
await import(path.join(dir, 'songs.js'));
const Core = globalThis.StudioCore, Songs = globalThis.StudioSongs;
const songs = Songs.DEFS.map(d=>Core.buildSong(d));
const byId = id=>songs.find(s=>s.id === id);

test('譜面の書き方: 音名・休符・和音・強さ・小節線', () => {
  const p = Core.parseLine('D5:2 r:1 F#4:.5@0.6 Bb3:.5 | [D3,A3]:4');
  assert.deepEqual(p.notes.map(n=>[n.t, n.d, n.m, n.v]), [[0, 2, 74, 0.8], [3, 0.5, 66, 0.6], [3.5, 0.5, 58, 0.8], [4, 4, 50, 0.8], [4, 4, 57, 0.8]]);
  assert.deepEqual(p.bars, [4, 4]);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(Core.parseLine('X9:1 D4').errors, ['X9:1', 'D4']);
  assert.equal(Core.noteToMidi('C4'), 60);
  assert.equal(Core.midiToName(70, true), 'Bb4');
});

test('試作曲は 11 曲(止刻の残響・館の主・船長・村の残響・探索アンビエント・通常戦闘・ボス戦・洋館・道・幽霊船・時計塔の探索)。譜面の検算に問題が無い', () => {
  assert.deepEqual(Songs.DEFS.map(d=>d.id), ['explore', 'battle', 'boss', 'manor', 'road', 'ship', 'tower', 'lord', 'mirror', 'echo', 'warden']);
  for (const d of Songs.DEFS) {
    assert.deepEqual(Core.validateSong(d), [], d.id);
    assert.deepEqual(Core.buildSong(d).errors, [], d.id);
  }
});

test('1 周の長さは 1/300 秒の整数倍(44.1kHz でも 48kHz でもサンプル数が整数。ゲームの継ぎ目の規則)', () => {
  const expect = { explore:60, battle:60, boss:48, manor:66, road:64, ship:60, tower:60, lord:48, mirror:50.4, echo:60, warden:160 / 3 };
  for (const s of songs) {
    const P = Core.durationSec(s);
    assert.equal(P, expect[s.id], s.id);
    assert.ok(Math.abs(P * 300 - Math.round(P * 300)) < 1e-9, s.id);
  }
});

test('テンポ・音楽の密度: 探索 < 通常戦闘、ボスは通常戦闘と違う曲(調・テンポ・長さ・楽器)', () => {
  const ex = byId('explore'), ba = byId('battle'), bo = byId('boss');
  const density = s=>Core.activeTracks(s, s.phases || 1).reduce((n, t)=>n + t.notes.length, 0) / Core.durationSec(s);
  assert.ok(ex.bpm < 80 && ba.bpm >= 120, 'テンポ');
  assert.ok(density(ex) * 4 < density(ba), `密度 探索 ${density(ex).toFixed(2)} / 戦闘 ${density(ba).toFixed(2)} 音/秒`);
  assert.notEqual(bo.key, ba.key);
  assert.notEqual(bo.bpm, ba.bpm);
  assert.ok(bo.tracks.some(t=>t.instrument === 'Bell') && !ba.tracks.some(t=>t.instrument === 'Bell'), 'ボスだけの鐘');
  // 探索は環境音が主体: 環境音のベッドがあり、旋律が無い小節(間)がある
  assert.ok(ex.ambience.some(a=>a.kind === 'wind'));
  const melodyBars = new Set();
  for (const t of ex.tracks.filter(t=>t.role === 'melody')) for (const n of t.notes) melodyBars.add(Math.floor(n.t / 4));
  assert.ok(melodyBars.size <= ex.bars - 3 && melodyBars.size >= ex.bars / 2, `旋律のある小節 ${melodyBars.size} / ${ex.bars}`);
});

test('旋律は手で書いた旋法の譜面(電子的な自動生成ではない): 音は調の音だけ、跳躍は 1 オクターブ以内', () => {
  // D ドリア + エオリアの Bb(旋法の混合)/ E エオリア(B 和音の D#、F の影)/ C 和声的短音階(+ Db のフリギア的な影、Ab・Bb の長和音)
  // 洋館は G 短調(導音 F# と自然な F、Ab のフリギア的な影)
  // 道は D ミクソリディア(C# は A の長和音だけ)。幽霊船は A 短調(導音 G# と、Bb のナポリの影)
  const scale = { explore:[2, 4, 5, 7, 9, 10, 11, 0], battle:[4, 6, 7, 9, 11, 0, 2, 3, 5], boss:[0, 2, 3, 5, 7, 8, 10, 11, 1], lord:[7, 9, 10, 0, 2, 3, 5, 6, 8], mirror:[2, 4, 5, 7, 9, 11, 0, 10, 1], echo:[5, 7, 9, 10, 0, 2, 4, 1], warden:[2, 4, 5, 7, 9, 10, 0, 1], manor:[7, 9, 10, 0, 2, 3, 5, 6, 8], road:[2, 4, 6, 7, 9, 11, 0, 1], ship:[9, 11, 0, 2, 4, 5, 7, 8, 10], tower:[2, 4, 5, 7, 9, 10, 0, 1] };
  for (const s of songs) {
    const pcs = new Set(scale[s.id]);
    for (const t of s.tracks.filter(t=>t.instrument !== 'Drums')) {
      for (const n of t.notes) assert.ok(pcs.has(n.m % 12), `${s.id}/${t.id}: ${Core.midiToName(n.m)} は調の外`);
    }
    for (const t of s.tracks.filter(t=>t.role === 'melody')) {
      for (let i = 1; i < t.notes.length; i++) assert.ok(Math.abs(t.notes[i].m - t.notes[i - 1].m) <= 12, `${s.id}/${t.id}: ${i} 番目の跳躍`);
    }
  }
});

test('音色は場面に必要なものだけ(アコースティックの楽器と環境音。シンセの音色は持たない)', () => {
  const allowed = new Set(['Flute', 'Viola', 'Cello', 'Bass', 'Harp', 'Guitar', 'Bell', 'Drums', 'Piano']);
  for (const s of songs) {
    for (const t of s.tracks) assert.ok(allowed.has(t.instrument), `${s.id}/${t.id}: ${t.instrument}`);
  }
  // 戦闘は SE の高い帯域を空ける(鐘を使わない。斬り合う間のフルートは G5 まで。DEC-109)。村と洋館の探索は太鼓を使わない(道は足音のフレームドラムを小さく)
  assert.ok(!byId('battle').tracks.some(t=>t.instrument === 'Bell'));
  for (const t of byId('battle').tracks.filter(t=>t.instrument === 'Flute')) assert.ok(t.phase === 2 && t.notes.every(n=>n.m <= 79), t.id);
  for (const id of ['explore', 'manor']) assert.ok(!byId(id).tracks.some(t=>t.instrument === 'Drums'), id);
  assert.deepEqual(songs.filter(s=>s.tracks.some(t=>t.instrument === 'Piano')).map(s=>s.id), ['manor', 'ship', 'tower', 'lord', 'echo', 'warden'], 'ピアノは洋館(探索・主)・村の残響・幽霊船(点呼)・時計塔(オルゴール)だけ');
});

test('幽霊船の曲: 2 回目の歌で抜けた声の所だけを、反対側の笛が埋める(同時には歌わない)', () => {
  const s = byId('ship'), v = s.tracks.find(t=>t.id === 'viola'), f = s.tracks.find(t=>t.id === 'flute');
  assert.ok(f.notes.length > 8);
  for (const n of f.notes) assert.ok(!v.notes.some(m=>m.t < n.t + n.d - 1e-6 && n.t < m.t + m.d - 1e-6), `${n.t} 拍: 声が重なる`);
  assert.ok(v.pan * f.pan < 0, '左右の反対側');
});

test('館の主の曲: 探索曲の主題で始まり、影の段ではフルートが同じ節を 1 拍遅れて追う', () => {
  const s = byId('lord'), v = s.tracks.find(t=>t.id === 'viola').notes, f = s.tracks.find(t=>t.id === 'shadow');
  const walk = byId('manor').tracks.find(t=>t.id === 'viola').notes.filter(n=>n.t < 22).map(n=>[n.t - 11, n.d, n.m]);
  assert.deepEqual(v.filter(n=>n.t < 11).map(n=>[n.t, n.d, n.m]), walk, '洋館の探索曲と同じ節');
  assert.equal(f.phase, 2);
  const same = f.notes.filter(n=>v.some(m=>Math.abs(m.t + 1 - n.t) < 1e-6 && m.m === n.m)).length;
  assert.ok(same / f.notes.length > 0.6, `${same} / ${f.notes.length}`);
  for(const n of f.notes) assert.ok(v.some(m=>Math.abs(m.t + 1 - n.t) < 1e-6), `${n.t} 拍: 1 拍前に旋律の音`);
});

test('止刻の残響の曲: 探索曲と同じ言いかけの節。節が止まる所は、第 1 段ではどの伴奏も鳴らない', () => {
  const w = byId('warden'), head = (id, track)=>byId(id).tracks.find(t=>t.id === track).notes.slice(0, 7).map(n=>n.m);
  assert.deepEqual(head('warden', 'viola'), head('tower', 'piano'));
  for(const bar of [4, 8, 32]) for(const t of w.tracks.filter(t=>!t.phase || t.phase < 2)){
    if(t.id === 'bell') continue;
    assert.ok(t.notes.every(n=>n.t + n.d <= (bar - 1) * 4 + 2 + 1e-6 || n.t >= bar * 4), `${t.id}: ${bar} 小節目の後ろ 2 拍`);
  }
});

test('村の残響の曲: 村の探索曲と同じ歌い出し。ひとりの歌の間はピアノだけが歌う', () => {
  const head = (id, track)=>byId(id).tracks.find(t=>t.id === track).notes.slice(0, 4).map(n=>n.m);
  assert.deepEqual(head('echo', 'piano'), head('explore', 'flute'));
  assert.ok(byId('echo').tracks.find(t=>t.id === 'viola').notes.every(n=>n.t >= 32));
});

test('道の曲: 影(フルート)は、旋律(ヴィオラ)と同じ節を半拍遅れて歩き、最後の節で追いつく', () => {
  const s = byId('road'), v = s.tracks.find(t=>t.id === 'viola').notes, f = s.tracks.find(t=>t.id === 'flute').notes;
  const late = f.filter(n=>n.t < 79.5), last = f.filter(n=>n.t >= 80);
  assert.ok(late.length > 20 && last.length > 3);
  for (const n of late) assert.ok(v.some(m=>m.m === n.m && Math.abs(m.t + 0.5 - n.t) < 1e-6), `${n.t} 拍: 半拍前に同じ音`);
  for (const n of last) assert.ok(v.some(m=>m.m === n.m && Math.abs(m.t - n.t) < 1e-6), `${n.t} 拍: 同時`);
});

test('旋律・伴奏・環境音は別の層。どの曲にも旋律の層がある(旋律が画面に出る前提)', () => {
  for (const s of songs) {
    for (const t of s.tracks) assert.ok(['melody', 'accomp'].includes(t.role), `${s.id}/${t.id}`);
    const mel = s.tracks.filter(t=>t.role === 'melody');
    assert.ok(mel.length >= 1 && mel.every(t=>t.notes.length > 0), s.id);
  }
  assert.deepEqual(Core.LAYERS, ['melody', 'accomp', 'ambience']);
});

test('バランスガード: 環境音は旋律の 0.5 倍(-6 dB)まで、伴奏は旋律まで。ガードを切ると自由', () => {
  let b = Core.busGains({ melody:0.8, accomp:1.2, ambience:1.0 });
  assert.equal(b.ambience, 0.4);
  assert.equal(b.accomp, 0.8);
  assert.deepEqual(b.limited, { ambience:true, accomp:true });
  b = Core.busGains({ melody:0.8, accomp:1.2, ambience:1.0 }, { guard:false });
  assert.deepEqual([b.melody, b.accomp, b.ambience], [0.8, 1.2, 1.0]);
  b = Core.busGains(Core.DEFAULT_MIX);
  assert.deepEqual(b.limited, {}, '既定値はガードに掛からない');
  assert.ok(b.ambience < b.accomp && b.accomp < b.melody, '既定は 旋律 > 伴奏 > 環境音');
});

test('トラックの音量: ミュート・ソロ・楽器の補正(同じスライダー値で同じくらいの大きさ)', () => {
  const t = { id:'a', instrument:'Guitar', volume:0.5 };
  assert.equal(Core.trackGain(t, {}), 0.5 * Core.INSTRUMENT_TRIM.Guitar);
  assert.equal(Core.trackGain(t, { mute:{ a:true } }), 0);
  assert.equal(Core.trackGain(t, { solo:{ b:true } }), 0);
  assert.equal(Core.trackGain(t, { solo:{ a:true }, volume:{ a:1 } }), Core.INSTRUMENT_TRIM.Guitar);
  for (const k of ['Flute', 'Viola', 'Cello', 'Bass', 'Harp', 'Guitar', 'Bell', 'Drums']) assert.ok(Core.INSTRUMENT_TRIM[k] > 0, k);
});

test('ボスのフェーズ 2: 対旋律(フルート)・鐘・裏拍の太鼓が加わる。フェーズ 1 の音はそのまま', () => {
  const s = byId('boss');
  assert.equal(s.phases, 2);
  const p1 = Core.activeTracks(s, 1).map(t=>t.id), p2 = Core.activeTracks(s, 2).map(t=>t.id);
  assert.ok(p1.every(id=>p2.includes(id)));
  assert.deepEqual(p2.filter(id=>!p1.includes(id)), ['flute', 'bell2', 'drums2']);
  assert.equal(Core.eventsInRange(s, 0, 96, 1).length < Core.eventsInRange(s, 0, 96, 2).length, true);
});

test('編集: 移調・移動・長さ・削除・追加と、書き出し → 読み込みで同じ曲に戻る', () => {
  const s = Core.buildSong(Songs.byId('explore'));
  const fl = s.tracks.find(t=>t.id === 'flute'), n = fl.notes[0], m0 = n.m;
  Core.transposeNote(n, 2); assert.equal(n.m, m0 + 2);
  Core.resizeNote(n, 0.5, s); Core.moveNote(n, -100, s); assert.equal(n.t, 0);
  const add = Core.addNote(fl, { t:10, d:1, m:74, v:0.7 });
  assert.ok(fl.notes.includes(add));
  const json = JSON.parse(JSON.stringify(Core.exportSong(s)));
  const back = Core.importSong(json, Core.buildSong(Songs.byId('explore')));
  assert.deepEqual(back.tracks.find(t=>t.id === 'flute').notes, fl.notes);
  Core.deleteNote(fl, add);
  assert.ok(!fl.notes.includes(add));
  assert.throws(()=>Core.importSong({ format:'x' }, s));
});

test('環境音の単発は小節ごとに決まった種(何周しても同じ小節で同じ音。書き出しのループが揃う)', () => {
  const s = byId('explore'), birds = s.ambience.find(a=>a.kind === 'birds');
  const a = Core.ambienceEvents(s, birds, 5), b = Core.ambienceEvents(s, birds, 5);
  assert.deepEqual(a, b);
  let total = 0;
  for (let bar = 0; bar < s.bars; bar++) total += Core.ambienceEvents(s, birds, bar).length;
  assert.ok(total >= 1 && total <= s.bars / 2, `鳥は控えめ(${total} 回 / ${s.bars} 小節)`);
});

test('画面: 再生・一時停止・停止は画面下部に固定。層ごと・楽器ごとの音量、タイムライン、旋律と伴奏の色分け', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /\.transport\{position:fixed;left:0;right:0;bottom:0/);
  for (const id of ['playBtn', 'stopBtn', 'toStart', 'timeline', 'layers', 'tracks', 'guard', 'srcSeg', 'editor']) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /--melody:#f39aae/);
  assert.match(html, /--accomp:#a9a2ec/);
  // 旧アプリと同じ CC0 サンプルエンジンを使う(作り直さない)
  assert.match(html, /<script src="\.\.\/sample-engine\.js"><\/script>/);
  assert.match(html, /<script src="\.\.\/samples\/manifest\.js"><\/script>/);
  const app = fs.readFileSync(path.join(dir, 'studio-app.js'), 'utf8');
  assert.match(app, /source:store\.get\('source', 'synth'\)/, '音源の既定は合成音(MUSIC-AUDIO-001 決定 #6 / 段階導入)');
});

test('旧アプリ(酒場 BGM の書き出し元)は変えていない', () => {
  const tavernMeta = JSON.parse(fs.readFileSync(path.join(root, 'tools/music-composer/exports/tavern-stages.json'), 'utf8'));
  const sha = (f)=>import('node:crypto').then(c=>c.createHash('sha256').update(fs.readFileSync(f)).digest('hex'));
  return sha(path.join(root, 'tools/music-composer', tavernMeta.source.html)).then(h=>assert.equal(h, tavernMeta.source.htmlSha256));
});

test('時計塔の曲: 節が止まる小節は後ろ 2 拍の秒針も止まり、言いかけの続き(主音 D)は一小節遅れてチェロが弾く', () => {
  const s = byId('tower'), tr = id=>s.tracks.find(t=>t.id === id).notes;
  for (const b of [6, 10, 22]) for (const id of ['piano', 'cellomel', 'drums', 'gears', 'bass']) assert.ok(!tr(id).some(n=>n.t >= (b - 1) * 4 + 2 && n.t < b * 4), `${b} 小節 ${id}`);
  const last = tr('piano').at(-1), ans = tr('cellomel').at(-1);
  assert.equal(last.m % 12, 4, '二度上の E で止まる'); assert.equal(ans.m % 12, 2); assert.ok(ans.t - last.t >= 4);
});
