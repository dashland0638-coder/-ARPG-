/* MUSIC-AUDIO-REBUILD-001: Studio の試作曲(3 曲)。手で書いた譜面。書き方は studio-core.js の冒頭

   方向性「控えめな中世ファンタジー」(PS / PS2 時代の音数の少なさ):
     1. 探索アンビエント「黄昏の小径」 D ドリア(Bb の和音でエオリアを混ぜる)、64 BPM、16 小節(60 秒)
        環境音(風・木の葉・遠くの鳥)と低いドローンが主体。旋律(フルート)は 3〜6・9〜15 小節だけで、
        7〜8 小節はリュートが短く答える。1〜2 小節と 16 小節は旋律を置かない(間)
     2. 通常戦闘「三つ足の剣」 E エオリア(B 和音の導音、F のフリギア的な影)、128 BPM、32 小節(60 秒)
        低音が 3・3・2 で踏み込むリフが曲の顔。小さいスピーカーでも動きが分かるように、リュートと低いチェロが重ねる。
        フェーズ 1 = 間合いを計る間、フェーズ 2 = 斬り合う間(刻み・打ち込み・裏拍・フルートの対旋律が加わる。GXR-008-2)
     3. ボス戦「黒鐘の主」 C 和声的短音階(Db のフリギア的な影)、120 BPM、24 小節(48 秒)
        鐘の弔鐘・低弦のオクターブの刻み・重い太鼓。フェーズ 2 でフルートの対旋律・太鼓の裏拍・鐘の追加が加わる
        (同じテンポ・同じ長さなので、ゲームでは同じ位置からクロスフェードできる)

   1 周の長さは 1/300 秒の整数倍(44.1 kHz でも 48 kHz でもサンプル数が整数。MUSIC-BGM-TAVERN-002 と同じ規則)。
     60 秒 = 16 小節 × 4 拍 × 60 / 64、60 秒 = 128 × 60 / 128、48 秒 = 96 × 60 / 120 */
(function(root, factory){
  const api = factory(root.StudioCore || (typeof require === 'function' ? require('./studio-core.js') : null));
  if(typeof module === 'object' && module.exports) module.exports = api;
  root.StudioSongs = api;
})(typeof window !== 'undefined' ? window : globalThis, function(Core){
  'use strict';
  const N = Core.noteToMidi, name = m=>Core.midiToName(m, true);

  const rest = bars=>Array.from({ length:bars }, ()=>'r:4').join(' | ');

  /* 低弦の刻み(8 分音符 × 8)。pattern は根音からの半音、third はその和音の 3 度 */
  function ostinato(chords, pattern, vel){
    return chords.map(([root, quality])=>{
      const r = N(root), third = quality === 'm' ? 3 : 4;
      return pattern.map((p, i)=>{
        const semi = p === 'third' ? third : p;
        const accent = i === 0 ? vel + 0.12 : i === 4 ? vel + 0.04 : vel;
        return `${name(r + semi)}:.5@${accent.toFixed(2)}`;
      }).join(' ');
    }).join(' | ');
  }
  /* 太鼓。hits = [[拍, 'K' | 'S', 強さ], ...] を小節ごとに。extra(小節番号 → 追加の hits) */
  function drums(bars, hits, extra){
    const notes = [];
    for(let b = 0; b < bars; b++){
      const list = hits.concat((extra && extra[b + 1]) || []);
      for(const [t, k, v] of list) notes.push({ t:b * 4 + t, d:Math.min(0.5, 4 - t), m:k === 'K' ? 36 : 38, v });
    }
    return notes;
  }

  /* ---- 1. 探索アンビエント -------------------------------------------- */
  const explore = {
    id:'explore', title:'黄昏の小径', subtitle:'探索アンビエント', scene:'探索',
    key:'D ドリア(Bb の和音でエオリアを混ぜる)', bpm:64, beatsPerBar:4, bars:16,
    mood:'環境音が主役。旋律は時々だけ現れ、長く聴いても疲れない',
    sections:[{ bar:1, label:'空気' }, { bar:3, label:'旋律 A' }, { bar:7, label:'答え' }, { bar:9, label:'旋律 B' }, { bar:13, label:'結び' }, { bar:16, label:'間' }],
    game:{ name:'explore-dusk', worlds:['duskvillage'] },
    tracks:[
      { id:'flute', instrument:'Flute', role:'melody', volume:0.95, pan:0.05, reverb:0.38, score:[
        'r:4 | r:4 | r:1 A4:1@0.62 D5:1.5@0.74 E5:.5@0.66 | F5:3@0.8 E5:1@0.66 | D5:2@0.72 C5:1@0.64 A4:1@0.62 | G4:4@0.6 |',
        'r:4 | r:4 |',
        'A4:1@0.62 B4:1@0.7 D5:2@0.76 | E5:1.5@0.8 F5:.5@0.74 E5:1@0.7 D5:1@0.66 | C5:2@0.7 A4:1@0.62 C5:1@0.66 | G4:4@0.6 |',
        'D5:3@0.7 C5:1@0.62 | A4:2@0.62 G4:2@0.58 | A4:4@0.56 | r:4'
      ] },
      { id:'lute', name:'リュート', instrument:'Guitar', role:'melody', volume:0.8, pan:-0.25, reverb:0.3, score:[
        rest(6) + ' |', 'r:1 F4:.5@0.6 G4:.5@0.62 A4:1@0.7 Bb4:1@0.66 | G4:3@0.64 E4:1@0.56 |', rest(8)
      ] },
      { id:'harp', instrument:'Harp', role:'accomp', volume:0.5, pan:0.3, reverb:0.45, vel:0.5, score:[
        'r:4 D3:1 A3:1 E4:2',
        'D3:1 A3:1 E4:1 F4:5  C3:1 G3:1 D4:1 E4:5',
        'Bb2:1 F3:1 C4:2  C3:1 G3:1 D4:2',
        'D3:1 A3:1 E4:1 F4:5  F2:1 C3:1 G3:2  C3:1 G3:1 E4:2',
        'Bb2:1 F3:1 D4:2  C3:1 G3:1 E4:2  D3:1 A3:1 F4:6'
      ] },
      { id:'cello', name:'チェロ(ドローン)', instrument:'Cello', role:'accomp', volume:0.5, pan:-0.1, reverb:0.35, vel:0.55, score:[
        'D2:8 D2:8 C2:8 Bb1:4 C2:4 D2:8 F2:4 C2:4 Bb1:4 C2:4 D2:8'
      ] },
      { id:'viola', name:'ヴィオラ(5 度の持続)', instrument:'Viola', role:'accomp', volume:0.4, pan:0.15, reverb:0.45, vel:0.45, score:[
        'A3:8 r:48 A3:8'
      ] },
      { id:'bell', name:'遠い鐘', instrument:'Bell', role:'accomp', volume:0.45, pan:-0.35, reverb:0.6, score:[ 'r:32 D5:4@0.35 r:28' ] }
    ],
    ambience:[
      { kind:'wind', volume:1.0 },
      { kind:'leaves', volume:0.8 },
      { kind:'birds', volume:0.45, density:0.8 }
    ]
  };

  /* ---- 2. 通常戦闘 ----
     3 + 3 + 2 の低音のリフが曲の顔。フェーズ 1 = 間合いを計る間(リフと旋律)、
     フェーズ 2 = 斬り合う間(刻み・和音の打ち込み・裏拍・対旋律が加わる)。同じ拍・同じ長さで、同じ位置から移れる */
  const battleChords = [
    ['E2','m'],['E2','m'],['C2',''],['D2',''],['E2','m'],['E2','m'],['C2',''],['B1',''],
    ['E2','m'],['G1',''],['A1','m'],['C2',''],['E2','m'],['C2',''],['D2',''],['B1',''],
    ['G1',''],['D2',''],['E2','m'],['C2',''],['G1',''],['D2',''],['A1','m'],['B1',''],
    ['E2','m'],['E2','m'],['F1',''],['F1',''],['E2','m'],['C2',''],['D2',''],['B1','']];
  const battleQuiet = [25, 26, 27, 28];   // 息を継ぐ 4 小節
  const battleStop = [8, 16, 24];         // 節の終わり: 後ろの 2 拍を空ける
  const battleEach = fn=>battleChords.flatMap(([r, q], i)=>fn(N(r), q === 'm' ? 3 : 4, i + 1).map(([t, d, m, v])=>({ t:i * 4 + t, d, m, v })));
  const battle = {
    id:'battle', title:'三つ足の剣', subtitle:'通常戦闘', scene:'通常戦闘',
    key:'E エオリア(F の影)', bpm:128, beatsPerBar:4, bars:32, phases:2,
    mood:'低音が 3・3・2 で踏み込む。間合いを計る間は隙間を残し、斬り合うと刻みと裏拍が加わる',
    sections:[{ bar:1, label:'踏み込み' }, { bar:9, label:'応え' }, { bar:17, label:'開ける' }, { bar:25, label:'息を継ぐ' }, { bar:29, label:'戻り' }],
    game:{ name:'battle', cue:'battle' },
    tracks:[
      { id:'viola', name:'ヴィオラ(主旋律)', instrument:'Viola', role:'melody', volume:1.12, pan:0.08, reverb:0.24, score:[
        'E4:1.5@0.8 G4:1.5@0.84 B4:1@0.88 | A4:1.5@0.84 G4:.5@0.74 F#4:1@0.78 E4:1@0.76 | G4:1.5@0.8 E4:1.5@0.78 C5:1@0.88 | B4:.5@0.78 A4:1.5@0.84 F#4:1@0.76 A4:1@0.8 |',
        'E4:1.5@0.8 G4:1.5@0.84 B4:1@0.88 | D5:1.5@0.9 C5:.5@0.78 B4:1@0.82 G4:1@0.76 | C5:1.5@0.88 B4:.5@0.78 A4:1@0.8 G4:1@0.76 | F#4:2.5@0.84 r:1.5 |',
        'B4:1.5@0.84 E5:1.5@0.92 D5:1@0.84 | D5:1.5@0.88 B4:.5@0.78 G4:2@0.8 | C5:1.5@0.86 A4:1.5@0.82 E5:1@0.92 | D5:.5@0.82 C5:1.5@0.86 G4:2@0.78 |',
        'B4:1.5@0.86 G4:.5@0.74 E4:1@0.76 G4:1@0.8 | A4:1@0.82 G4:1@0.78 E4:1@0.74 G4:1@0.8 | F#4:1.5@0.82 A4:1.5@0.86 D5:1@0.9 | D#5:2.5@0.94 r:1.5 |',
        'D5:3@0.92 B4:1@0.8 | A4:2@0.84 D5:1@0.86 F#5:1@0.94 | E5:3@0.94 D5:.5@0.82 B4:.5@0.78 | G4:2@0.8 C5:1@0.86 E5:1@0.9 |',
        'D5:1.5@0.9 E5:.5@0.84 D5:1@0.86 B4:1@0.8 | A4:3@0.86 F#4:1@0.76 | C5:1@0.86 B4:1@0.82 A4:1@0.8 C5:1@0.86 | B4:2.5@0.88 r:1.5 |',
        'r:4 | r:2 E4:.5@0.66 F#4:.5@0.68 G4:1@0.74 | A4:1.5@0.78 G4:.5@0.7 F4:2@0.74 | r:2 C4:.5@0.68 F4:.5@0.74 A4:1@0.8 |',
        'B4:1.5@0.9 G4:1.5@0.84 E4:1@0.8 | C5:1.5@0.9 G4:1.5@0.84 E4:1@0.8 | D5:1.5@0.92 A4:1.5@0.86 F#4:1@0.8 | D#4:1@0.78 F#4:1@0.82 A4:1@0.86 B4:1@0.9'
      ] },
      { id:'flute', name:'フルート(対旋律・激)', instrument:'Flute', role:'melody', volume:0.6, pan:-0.25, reverb:0.32, phase:2, score:[
        'r:32', 'r:28', 'r:2.5 F#5:.5@0.7 D#5:.5@0.7 B4:.5@0.7 |',
        'B4:2@0.7 D5:2@0.74 | F#5:4@0.74 | G5:3@0.78 F#5:1@0.72 | E5:4@0.74 | G5:3@0.78 F#5:1@0.74 | D5:4@0.72 | E5:2@0.74 C5:2@0.72 | D#5:2.5@0.78 F#5:.5@0.74 D#5:.5@0.7 B4:.5@0.7 |',
        'r:16', 'G5:3@0.78 E5:1@0.72 | E5:3@0.76 C5:1@0.7 | F#5:3@0.8 D5:1@0.72 | F#5:2@0.78 D#5:2@0.74' ] },
      { id:'bass', name:'コントラバス(踏み込み)', instrument:'Bass', role:'accomp', volume:0.6, pan:0, reverb:0.08, score:[],
        notes:battleEach((m, t3, bar)=>{ const r = m < 28 ? m + 12 : m, lo = r - 12 >= 28 ? r - 12 : r;
          if(battleQuiet.includes(bar)) return [[0, 2.5, lo, 0.72], [3, 0.9, lo, 0.56]];
          return battleStop.includes(bar) ? [[0, 1.3, lo, 0.88], [1.5, 0.9, lo, 0.8]] : [[0, 1.3, lo, 0.88], [1.5, 1.3, lo, 0.8], [3, 0.9, lo + 7, 0.74]]; }) },
      /* 小さいスピーカーでも低音の動きが分かるように、同じリフを 1 オクターブ上のリュートと低いチェロが重ねる */
      { id:'riff', name:'リュート(リフの輪郭)', instrument:'Guitar', role:'accomp', volume:0.4, pan:0.2, reverb:0.12, score:[],
        notes:battleEach((m, t3, bar)=>{ const r = m < 36 ? m + 12 : m;
          if(battleQuiet.includes(bar)) return [[0, 0.45, r, 0.6], [1.5, 0.45, r + 7, 0.52], [3, 0.45, r + 12, 0.56]];
          const head = [[0, 0.45, r, 0.86], [0.5, 0.4, r, 0.5], [1, 0.4, r + 7, 0.6], [1.5, 0.45, r, 0.82]];
          return battleStop.includes(bar) ? head : head.concat([[2, 0.4, r, 0.5], [2.5, 0.4, r + (t3 === 4 && r % 12 !== 11 ? 9 : 10), 0.6], [3, 0.45, r + 12, 0.8], [3.5, 0.4, r + 7, 0.6]]); }) },
      { id:'cellolow', name:'チェロ(踏み込み)', instrument:'Cello', role:'accomp', volume:0.48, pan:-0.12, reverb:0.14, score:[],
        notes:battleEach((m, t3, bar)=>{ const r = m < 36 ? m + 12 : m;
          if(battleQuiet.includes(bar)) return [[0, 4, r, 0.5]];
          return battleStop.includes(bar) ? [[0, 1.2, r, 0.76], [1.5, 1, r, 0.7]] : [[0, 1.2, r, 0.76], [1.5, 1.2, r, 0.7], [3, 0.9, r + 7, 0.66]]; }) },
      { id:'cello', name:'チェロ(刻み・激)', instrument:'Cello', role:'accomp', volume:0.46, pan:-0.3, reverb:0.14, phase:2, score:[],
        notes:battleEach((m, t3, bar)=>{ const r = (m < 36 ? m + 12 : m) + 12, n = battleStop.includes(bar) ? 4 : 8;
          return [0, 7, 12, 0, 7, 12, 0, t3].slice(0, n).map((p, k)=>[k * 0.5, 0.42, r + p, [0, 3, 6].includes(k) ? 0.68 : 0.46]); }) },
      { id:'stabs', name:'ヴィオラ(打ち込み・激)', instrument:'Viola', role:'accomp', volume:0.34, pan:-0.34, reverb:0.2, phase:2, score:[],
        notes:battleEach((m, t3, bar)=>{ const r = (m < 36 ? m + 12 : m) + 12; if(battleQuiet.includes(bar)) return [];
          return [[0, 0.4, 0.7], [1.5, 0.4, 0.66]].concat(battleStop.includes(bar) ? [] : [[3, 0.4, 0.62]]).flatMap(([t, d, v])=>[[t, d, r + t3, v], [t, d, r + 7, v]]); }) },
      { id:'drums', name:'太鼓(踏み込み)', instrument:'Drums', role:'accomp', volume:0.78, pan:0, reverb:0.1, score:[],
        notes:drums(32, [[0,'K',0.95],[1.5,'K',0.8],[3,'K',0.66],[2,'S',0.44]]).filter(n=>{ const b = Math.floor(n.t / 4) + 1, t = n.t % 4; return !(battleStop.includes(b) && t >= 2) && !(battleQuiet.includes(b) && t !== 0); })
          .concat([[30, 0.5], [30.5, 0.4], [31, 0.6], [62.5, 0.44], [63, 0.52], [63.5, 0.62], [94.5, 0.44], [95, 0.52], [95.5, 0.62], [110, 0.36], [110.5, 0.42], [111, 0.5], [111.5, 0.6], [127, 0.5], [127.5, 0.6]].map(([t, v])=>({ t, d:0.4, m:38, v }))) },
      { id:'drums2', name:'太鼓(裏拍・激)', instrument:'Drums', role:'accomp', volume:0.7, pan:0.12, reverb:0.1, phase:2, score:[],
        notes:drums(32, [[1,'S',0.6],[3,'S',0.66],[0.5,'S',0.26],[2.5,'S',0.3],[3.5,'S',0.34],[2.5,'K',0.56]]).filter(n=>{ const b = Math.floor(n.t / 4) + 1, t = n.t % 4; return !(battleStop.includes(b) && t >= 2) && !(battleQuiet.includes(b) && t % 1); }) }
    ],
    ambience:[]
  };

  /* ---- 3. ボス戦 ------------------------------------------------------ */
  const bossChords = [['C2','m'],['C2','m'],['Ab2',''],['G2',''],['C2','m'],['C2','m'],['Db2',''],['G2',''],
                      ['F2','m'],['F2','m'],['C2','m'],['C2','m'],['Ab2',''],['Bb1',''],['G2',''],['G2',''],
                      ['C2','m'],['Ab2',''],['Db2',''],['Db2',''],['C2','m'],['Ab2',''],['G2',''],['G2','']];
  const bossBassRoot = { C2:'C2', Ab2:'Ab1', G2:'G1', Db2:'Db2', F2:'F1', Bb1:'Bb1' };
  const bossBass = bossChords.map(([r])=>`${bossBassRoot[r]}:2.5@0.82 ${bossBassRoot[r]}:1.5@0.7`).join(' | ');
  const bellTolls = (bars)=>{
    const notes = [];
    for(const [bar, n, v] of bars) notes.push({ t:(bar - 1) * 4, d:4, m:N(n), v });
    return notes;
  };
  const boss = {
    id:'boss', title:'黒鐘の主', subtitle:'ボス戦', scene:'ボス戦',
    key:'C 短調(和声的)', bpm:120, beatsPerBar:4, bars:24, phases:2,
    mood:'弔鐘と低弦のオクターブで存在感を出す。フェーズ 2 で対旋律と裏拍が加わる',
    sections:[{ bar:1, label:'鐘' }, { bar:3, label:'主題' }, { bar:9, label:'展開' }, { bar:17, label:'頂点' }],
    game:{ name:'boss', cue:'boss' },
    tracks:[
      { id:'viola', name:'ヴィオラ(主題)', instrument:'Viola', role:'melody', volume:0.95, pan:0.05, reverb:0.3, score:[
        'r:4 | r:4 | Eb4:1@0.74 Ab4:1@0.8 C5:2@0.86 | B4:1.5@0.84 D5:.5@0.76 G4:2@0.78 |',
        'C5:1.5@0.86 D5:.5@0.78 Eb5:1@0.88 D5:1@0.8 | C5:2@0.84 G4:2@0.76 | Ab4:1@0.8 F4:1@0.74 Db5:1.5@0.9 C5:.5@0.78 | B4:3@0.86 r:1 |',
        'F4:1@0.76 Ab4:1@0.8 C5:1@0.84 F5:1@0.9 | Eb5:1.5@0.88 Db5:.5@0.78 C5:2@0.82 | G4:1@0.76 C5:1@0.82 Eb5:1.5@0.9 D5:.5@0.8 | C5:3@0.84 r:1 |',
        'Eb5:1@0.88 C5:1@0.8 Ab4:1@0.78 C5:1@0.82 | D5:1.5@0.88 F5:.5@0.84 Bb4:2@0.8 | B4:1@0.84 D5:1@0.88 G5:2@0.94 | F5:1@0.9 D5:1@0.84 B4:2@0.82 |',
        'G5:2@0.96 Eb5:1@0.88 C5:1@0.84 | Ab4:1@0.82 C5:1@0.86 Eb5:2@0.9 | F5:1.5@0.94 Eb5:.5@0.86 Db5:2@0.88 | C5:1@0.84 Db5:1@0.88 F5:2@0.94 |',
        'Eb5:1.5@0.92 D5:.5@0.84 C5:2@0.88 | C5:1@0.84 Eb5:1@0.88 Ab4:2@0.84 | G4:1@0.8 B4:1@0.86 D5:2@0.9 | B4:2@0.84 r:2'
      ] },
      { id:'flute', name:'フルート(対旋律・P2)', instrument:'Flute', role:'melody', volume:0.7, pan:-0.2, reverb:0.4, phase:2, vel:0.6, score:[
        'r:64 G5:4 Ab5:4 Ab5:4 F5:4 G5:4 Eb5:4 D5:4 D5:4'
      ] },
      { id:'cello', name:'チェロ(刻み)', instrument:'Cello', role:'accomp', volume:0.72, pan:-0.12, reverb:0.2,
        score:[ ostinato(bossChords, [0, 0, 12, 0, 'third', 0, 7, 0], 0.55) ] },
      { id:'bass', name:'コントラバス', instrument:'Bass', role:'accomp', volume:0.66, pan:0, reverb:0.12, score:[ bossBass ] },
      { id:'pad', name:'ヴィオラ(頂点の和声)', instrument:'Viola', role:'accomp', volume:0.4, pan:-0.32, reverb:0.38, vel:0.52,
        score:[ 'r:64 Eb4:4 Eb4:4 F4:8 Eb4:4 C4:4 D4:8' ] },
      { id:'bell', name:'黒鐘', instrument:'Bell', role:'accomp', volume:0.55, pan:0.25, reverb:0.55, score:[],
        notes:bellTolls([[1,'C4',0.62],[5,'C4',0.58],[9,'F4',0.56],[11,'C4',0.56],[17,'C4',0.66],[21,'C4',0.62]]) },
      { id:'bell2', name:'黒鐘(P2)', instrument:'Bell', role:'accomp', volume:0.45, pan:-0.25, reverb:0.55, phase:2, score:[],
        notes:bellTolls([[3,'C5',0.5],[7,'F4',0.5],[13,'C5',0.5],[15,'G4',0.5],[19,'F4',0.5],[23,'G4',0.52]]) },
      { id:'drums', name:'太鼓', instrument:'Drums', role:'accomp', volume:0.7, pan:0, reverb:0.15,
        notes:drums(24, [[0,'K',0.95],[1,'S',0.48],[1.75,'K',0.6],[2,'K',0.85],[3,'S',0.58],[3.5,'K',0.55]]), score:[] },
      { id:'drums2', name:'太鼓(裏拍・P2)', instrument:'Drums', role:'accomp', volume:0.5, pan:0.1, reverb:0.15, phase:2,
        notes:drums(24, [[0.5,'K',0.5],[2.5,'S',0.44]], { 8:[[3.25,'S',0.4],[3.75,'S',0.5]], 16:[[3.25,'S',0.4],[3.75,'S',0.5]], 24:[[3.25,'S',0.42],[3.75,'S',0.55]] }), score:[] }
    ],
    ambience:[ { kind:'rumble', volume:0.45 } ]
  };


  /* ---- 森の洋館の探索曲(試作)。3 + 3 + 3 + 2 拍 = 11 拍を 1 つの節にしたワルツ。4 つ目の小節だけ 1 拍足りない */
  const MANOR_BARS = [3, 3, 3, 2];
  // [根音(低音), 上の 2 音]
  const manorChords = [
    ['G1','D3','Bb3'],['G1','D3','Bb3'],['Eb2','G3','Bb3'],['D2','F#3','A3'],
    ['G1','D3','Bb3'],['C2','Eb3','G3'],['D2','F#3','C4'],['G1','D3','Bb3'],
    ['G1','D3','Bb3'],['Eb2','G3','Bb3'],['C2','Eb3','G3'],['D2','F#3','A3'],
    ['G1','D3','Bb3'],['Ab1','Eb3','C4'],['Ab1','Eb3','C4'],['D2','F#3','A3'],
    ['Bb1','D3','F3'],['G1','D3','Bb3'],['Eb2','G3','Bb3'],['F1','C3','A3'],
    ['Bb1','D3','F3'],['Eb2','G3','Bb3'],['Ab1','Eb3','C4'],['D2','F#3','C4'],
    ['G1','D3','Bb3'],['C2','Eb3','G3'],['D2','F#3','C4'],['G1','D3','Bb3'],
    ['G1','D3','Bb3'],['Ab1','Eb3','C4'],['G1','D3','Bb3'],['D2','F#3','A3']];
  const manorEach = fn=>{ const o = []; let t = 0; manorChords.forEach((c, i)=>{ const d = MANOR_BARS[i % 4]; o.push(...fn(c, t, d, i)); t += d; }); return o; };
  /* ---- 道の探索曲(試作)。歩く速さの低音の上を旋律が行き、後半は影が半拍遅れて同じ節を歩く。最後の節で追いつく */
  const roadChords = [['D3','A3','F#4'],['D3','A3','F#4'],
    ['D3','A3','F#4'],['C3','G3','E4'],['G2','D3','B3'],['D3','A3','F#4'],['D3','A3','F#4'],['B2','F#3','D4'],['C3','G3','E4'],['A2','E3','C#4'],
    ['G2','D3','B3'],['D3','A3','F#4'],['E3','B3','G4'],['B2','F#3','D4'],['G2','D3','B3'],['C3','G3','E4'],['E3','B3','G4'],['A2','E3','C#4'],
    ['D3','A3','F#4'],['C3','G3','E4'],['G2','D3','B3'],['D3','A3','F#4'],['D3','A3','F#4'],['D3','A3','F#4']];
  const roadLow = m=>{ let n = N(m) - 12; if(n < 28) n += 12; return n; };
  const roadA = 'A4:1@0.68 D5:1.5@0.78 E5:.5@0.68 F#5:1@0.8 | E5:2@0.78 D5:1@0.68 C5:1@0.66';
  const roadB = 'B4:1@0.7 D5:1@0.76 G5:2@0.86 | F#5:1.5@0.82 E5:.5@0.7 D5:2@0.74 | E5:1@0.74 F#5:1@0.78 G5:1@0.84 E5:1@0.74 | F#5:3@0.8 r:1 | G5:1.5@0.84 F#5:.5@0.72 D5:1@0.72 B4:1@0.68 | C5:1@0.7 E5:1@0.76 G5:2@0.84 | F#5:1@0.78 E5:1@0.74 B4:1@0.68 D5:1@0.72 | E5:3@0.76 r:1';
  const roadEnd = 'B4:1@0.7 D5:1@0.76 E5:1@0.78 D5:1@0.72 | D5:4@0.7';
  const road = {
    id:'road', title:'半拍遅れの足音', subtitle:'道・探索', scene:'探索',
    key:'D ミクソリディア', bpm:90, beatsPerBar:4, bars:24,
    mood:'歩く速さの低音。後半は影が半拍遅れて同じ節を歩き、最後の節で追いつく',
    sections:[{ bar:1, label:'歩き出し' }, { bar:3, label:'道の歌' }, { bar:11, label:'遅れる影' }, { bar:21, label:'追いつく' }, { bar:23, label:'間' }],
    game:{ name:'explore-road', worlds:['road2'] },
    tracks:[
      { id:'viola', name:'ヴィオラ(道の歌)', instrument:'Viola', role:'melody', volume:0.95, pan:0.08, reverb:0.3, score:[
        'r:4 | r:4 |', roadA + ' |', 'B4:1.5@0.72 C5:.5@0.66 D5:1@0.74 B4:1@0.68 | A4:3@0.68 r:1 |', 'A4:1@0.68 D5:1.5@0.78 E5:.5@0.68 F#5:1@0.8 | F#5:1@0.78 E5:1@0.72 D5:2@0.72 | E5:1.5@0.76 D5:.5@0.68 C5:1@0.68 G4:1@0.62 | A4:3@0.68 r:1 |',
        roadB + ' |', roadA + ' |', roadEnd + ' |', 'r:4 | r:4'
      ] },
      { id:'flute', name:'フルート(遅れる影)', instrument:'Flute', role:'melody', volume:0.5, pan:-0.3, reverb:0.5, score:[
        'r:40 r:.5 ' + roadB.replace(/\|/g, ' ') + ' ' + roadA.replace(/\|/g, ' ').replace(/C5:1@0\.66$/, 'C5:.5@0.6'), roadEnd.replace(/\|/g, ' '), 'r:8'
      ] },
      { id:'guitar', name:'リュート(歩み)', instrument:'Guitar', role:'accomp', volume:0.62, pan:0.25, reverb:0.2, score:[
        roadChords.map(([r, f, t], i)=>`${r}:.5@0.62 ${f}:.5@0.46 ${t}:.5@0.52 ${f}:.5@0.42 ${name(N(r) + 12)}:.5@0.56 ${f}:.5@0.42 ${t}:.5@0.5 ${f}:.5@0.42`).join(' | ')
      ] },
      { id:'bass', name:'コントラバス(足取り)', instrument:'Bass', role:'accomp', volume:0.62, pan:0, reverb:0.1, score:[
        roadChords.map(([r])=>{ const m = roadLow(r); return `${name(m)}:2@0.72 ${name(m + 7)}:1.5@0.6 ${name(m)}:.5@0.5`; }).join(' | ')
      ] },
      { id:'cello', name:'チェロ(持続)', instrument:'Cello', role:'accomp', volume:0.42, pan:-0.15, reverb:0.35, score:[
        'r:40 ' + roadChords.slice(10, 22).map(([, f])=>`${f}:4@0.5`).join(' ') + ' r:8'
      ] },
      { id:'drums', name:'フレームドラム(足音)', instrument:'Drums', role:'accomp', volume:0.4, pan:0, reverb:0.15,
        notes:drums(24, [[0,'K',0.6],[2,'K',0.42]], Object.fromEntries(Array.from({ length:10 }, (_, k)=>[k + 11, [[0.5,'S',0.2],[2.5,'S',0.18]]]))), score:[] }
    ],
    ambience:[ { kind:'wind', volume:0.5 } ]
  };

  /* ---- 幽霊船の探索「数の合わない舟歌」。8 分の 6(1 拍 = 8 分音符)。
     1 回目は一人で最後まで歌い、2 回目はところどころ声が抜けて、抜けた音だけを反対側の笛が同じ時に埋める */
  const shipChords = [['A2','E3','C4'],['A2','E3','C4'],
    ['A2','E3','C4'],['F2','C3','A3'],['G2','D3','B3'],['A2','E3','C4'],['F2','C3','A3'],['C3','G3','E4'],['Bb2','F3','D4'],['E2','B2','G#3'],
    ['A2','E3','C4'],['F2','C3','A3'],['G2','D3','B3'],['A2','E3','C4'],['F2','C3','A3'],['C3','G3','E4'],['Bb2','F3','D4'],['E2','B2','G#3'],
    ['A2','E3','C4'],['Bb2','F3','D4'],['F2','C3','A3'],['E2','B2','G#3'],['A2','E3','C4'],['A2','E3','C4']];
  const shipSong = ['A4:2@0.74 C5:1@0.66 E5:2@0.8 D5:1@0.7','C5:3@0.74 A4:3@0.64','B4:2@0.72 D5:1@0.68 G5:2@0.86 F5:1@0.74','E5:5@0.76 r:1',
    'F5:2@0.84 E5:1@0.74 C5:2@0.74 A4:1@0.64','G4:2@0.66 C5:1@0.68 E5:3@0.78','D5:2@0.74 Bb4:1@0.66 F5:2@0.82 D5:1@0.7','E5:2@0.76 D5:1@0.68 B4:3@0.66'];
  const shipGone = ['A4:2@0.74 C5:1@0.66 r:3','C5:3@0.72 A4:3@0.62','B4:2@0.72 D5:1@0.68 r:3','E5:3@0.72 r:3','r:3 C5:2@0.7 A4:1@0.62','G4:2@0.64 C5:1@0.66 r:3','r:6','E5:2@0.72 D5:1@0.64 r:3'];
  const shipOther = ['r:3 E5:2@0.62 D5:1@0.54','r:6','r:3 G5:2@0.66 F5:1@0.58','r:3 E5:3@0.52','F5:2@0.64 E5:1@0.56 r:3','r:3 E5:3@0.6','D5:2@0.58 Bb4:1@0.52 F5:2@0.64 E5:1@0.56','r:3 C5:3@0.52'];
  const ship = {
    id:'ship', title:'数の合わない舟歌', subtitle:'幽霊船・探索', scene:'探索',
    key:'A 短調(Bb の影)', bpm:144, beatsPerBar:6, bars:24,
    mood:'揺れる船の舟歌。2 回目は声が抜け、抜けた音だけを反対側の誰かが歌う',
    sections:[{ bar:1, label:'揺れ' }, { bar:3, label:'一人の歌' }, { bar:11, label:'反対側の声' }, { bar:19, label:'点呼' }, { bar:23, label:'間' }],
    game:{ name:'explore-ship', worlds:['ghostship'] },
    tracks:[
      { id:'viola', name:'ヴィオラ(舟歌)', instrument:'Viola', role:'melody', volume:0.95, pan:0.3, reverb:0.34, score:['r:6 | r:6 |', shipSong.join(' | ') + ' |', shipGone.join(' | ') + ' |', 'r:6 | r:6 | r:6 | r:6 | r:6 | r:6'] },
      { id:'flute', name:'笛(反対側の誰か)', instrument:'Flute', role:'melody', volume:0.62, pan:-0.62, reverb:0.6, score:['r:60', shipOther.join(' '), 'r:36'] },
      { id:'piano', name:'ピアノ(点呼)', instrument:'Piano', role:'melody', volume:0.9, pan:0, reverb:0.55, score:['r:108', 'E5:2@0.78 C5:1@0.7 A4:3@0.7 | F5:2@0.78 D5:1@0.7 Bb4:3@0.7 | A4:2@0.7 C5:1@0.68 E5:3@0.76 | B4:5@0.68 r:1 |', 'r:12'] },
      { id:'harp', name:'ハープ(波)', instrument:'Harp', role:'accomp', volume:0.375, pan:0.2, reverb:0.4, score:[],
        notes:shipChords.flatMap(([r, f, t], b)=>[r, f, t, name(N(f) + 12), t, f].map((n, i)=>({ t:b * 6 + i, d:1, m:N(n) < 45 ? N(n) + 12 : N(n), v:[0.6, 0.42, 0.5, 0.46, 0.46, 0.4][i] - (b < 2 || b > 21 ? 0.06 : 0) }))) },
      { id:'bass', name:'コントラバス(船底)', instrument:'Bass', role:'accomp', volume:0.555, pan:0, reverb:0.14, score:[],
        notes:shipChords.flatMap(([r], b)=>{ const m = N(r) >= 40 ? N(r) - 12 : N(r); return [{ t:b * 6, d:2.8, m, v:0.7 }, { t:b * 6 + 3, d:2.6, m:m + 7, v:0.54 }]; }) },
      { id:'cello', name:'チェロ(低い持続)', instrument:'Cello', role:'accomp', volume:0.32, pan:-0.15, reverb:0.35, score:[],
        notes:shipChords.map(([r], b)=>({ t:b * 6, d:6, m:N(r) < 36 ? N(r) + 12 : N(r), v:b < 2 || b > 21 ? 0.4 : 0.5 })) },
      { id:'bell', name:'船鐘', instrument:'Bell', role:'accomp', volume:0.32, pan:0.45, reverb:0.75, score:[],
        notes:[[0, 0.44], [54, 0.34], [102, 0.38], [120, 0.4], [126, 0.32]].map(([t, v])=>({ t, d:4, m:N('A4'), v })) },
      { id:'drums', name:'槌(船のどこか)', instrument:'Drums', role:'accomp', volume:0.305, pan:-0.35, reverb:0.5, score:[],
        notes:shipChords.flatMap((c, b)=>b < 2 || b > 21 ? [] : [{ t:b * 6, d:0.5, m:36, v:0.5 }, { t:b * 6 + 3, d:0.5, m:36, v:0.3 }]) }
    ],
    ambience:[ { kind:'water', volume:0.5 }, { kind:'wind', volume:0.35 } ]
  };

  const manor = {
    id:'manor', title:'一拍足りない円舞曲', subtitle:'森の洋館・探索', scene:'探索',
    key:'G 短調(Ab の影)', bpm:80, beatsPerBar:11, bars:8,
    mood:'整いすぎた館のワルツ。4 小節目だけ 1 拍足りず、後半は遠い鐘が旋律を 1 拍遅れて追う',
    sections:[{ bar:1, label:'誰もいない広間' }, { bar:2, label:'円舞' }, { bar:4, label:'影' }, { bar:5, label:'暮らしの記憶' }, { bar:7, label:'遅れる影' }, { bar:8, label:'間' }],
    game:{ name:'explore-manor', worlds:['mansion'] },
    tracks:[
      { id:'viola', name:'ヴィオラ(主題)', instrument:'Viola', role:'melody', volume:0.95, pan:0.08, reverb:0.38, score:[
        'r:11 |',
        'D5:2@0.76 Bb4:1@0.62 Eb5:2@0.8 D5:1@0.66 C5:1@0.7 Bb4:1@0.64 A4:1@0.62 G4:2@0.6 |',
        'D5:2@0.76 Bb4:1@0.62 G5:2@0.86 F5:1@0.7 Eb5:1@0.74 D5:1@0.68 C5:1@0.64 D5:2@0.62 |',
        'r:11 |',
        'r:11 |',
        'D5:2@0.76 Eb5:1@0.7 G5:2@0.84 Eb5:1@0.7 C5:1@0.72 Eb5:1@0.72 Ab4:1@0.64 F#4:2@0.6 |',
        'D5:2@0.76 Bb4:1@0.62 Eb5:2@0.8 D5:1@0.66 C5:1@0.68 Bb4:1@0.62 A4:1@0.58 G4:2@0.56 |',
        'r:11' ] },
      { id:'piano', name:'ピアノ(答え)', instrument:'Piano', role:'melody', volume:1.0, pan:-0.22, reverb:0.5, score:[
        'r:6 D5:1@0.60 Bb4:1@0.54 r:1 A4:2@0.54 |', 'r:11 |', 'r:11 |',
        'r:1 G5:1@0.93 D5:1@0.81 Eb5:2@0.95 C5:1@0.81 Ab4:2@0.90 C5:1@0.78 A4:2@0.75 |',
        'r:11 |', 'r:11 |', 'r:11 |',
        'r:3 C5:1@0.66 Eb5:1@0.69 Ab4:1@0.60 G4:3@0.66 r:2' ] },
      { id:'cellomel', name:'チェロ(暮らしの記憶)', instrument:'Cello', role:'melody', volume:0.9, pan:-0.1, reverb:0.35, score:[
        'r:44', 'Bb3:2@0.74 C4:1@0.64 D4:2@0.78 G3:1@0.62 Bb3:2@0.72 G3:1@0.6 A3:2@0.64', 'r:33' ] },
      { id:'echo', name:'遠い鐘(1 拍遅れる影)', instrument:'Bell', role:'accomp', volume:0.4, pan:0.42, reverb:0.7, score:[],
        notes:[[1,'D5'],[3,'Bb4'],[4,'Eb5'],[6,'D5'],[7,'C5'],[8,'Bb4'],[9,'A4']].map(([b, n], i)=>({ t:66 + b, d:2, m:N(n), v:0.42 - i * 0.02 }))
          .concat([{ t:66 + 11.5, d:3, m:N('G4'), v:0.34 }, { t:0, d:4, m:N('D5'), v:0.3 }]) },
      { id:'harp', name:'ハープ(ワルツの 2・3 拍)', instrument:'Harp', role:'accomp', volume:0.36, pan:0.28, reverb:0.4, score:[],
        notes:manorEach(([, a, b], t, d, i)=>{ const o = []; for(let k = 1; k < d; k++) for(const n of [a, b]) o.push({ t:t + k, d:1, m:N(n), v:(k === 1 ? 0.5 : 0.4) - (i < 4 || i > 27 ? 0.08 : 0) }); return o; }) },
      { id:'bass', name:'コントラバス(1 拍目)', instrument:'Bass', role:'accomp', volume:0.62, pan:0, reverb:0.16, score:[],
        notes:manorEach(([r], t, d)=>[{ t, d:d === 2 ? 1.6 : 2.2, m:Math.max(28, N(r)), v:0.66 }]) },
      { id:'cello', name:'チェロ(低い持続)', instrument:'Cello', role:'accomp', volume:0.3, pan:-0.18, reverb:0.35, score:[],
        notes:manorEach(([r], t, d, i)=>(i >= 16 && i < 20 ? [] : [{ t, d, m:N(r) + 12, v:0.5 }])) }
    ],
    ambience:[ { kind:'wind', volume:0.7 }, { kind:'rumble', volume:0.4 } ]
  };

  /* ---- 時計塔の探索「言いかけの螺旋」。低音が一段ずつ上がる階段の上で、オルゴールの節が最後の一音の手前で止まる。
     止まっている間は秒針(軽い太鼓)も止まる。中ほどはチェロ(父)が歌い、言いかけの続きは最後に一小節遅れてチェロが弾く */
  const towerChords = [['D2','A3','F4'],['D2','A3','F4'],
    ['D2','A3','F4'],['E2','G3','E4'],['F2','A3','F4'],['G2','Bb3','D4'],['A2','A3','F4'],['Bb2','Bb3','F4'],['C3','G3','E4'],['C#3','A3','E4'],
    ['F2','A3','C4'],['D2','A3','F4'],['Bb2','Bb3','D4'],['C3','G3','E4'],['A2','A3','C4'],['Bb2','Bb3','F4'],['G2','Bb3','D4'],['A2','A3','C#4'],
    ['D2','A3','F4'],['E2','G3','E4'],['F2','A3','F4'],['A2','A3','E4'],['D2','A3','F4'],['D2','A3','F4']];
  const towerStop = [6, 10, 22];         // 節が止まる小節(後ろ 2 拍は、秒針も鳴らない)
  const tower = {
    id:'tower', title:'言いかけの螺旋', subtitle:'時計塔・探索', scene:'探索',
    key:'D 短調', bpm:96, beatsPerBar:4, bars:24,
    mood:'階段を上がる低音と、最後の一音の手前で止まるオルゴールの節。続きは、一小節遅れてチェロが弾く',
    sections:[{ bar:1, label:'秒針' }, { bar:3, label:'言いかけの節' }, { bar:11, label:'父の歌' }, { bar:19, label:'もう一度' }, { bar:23, label:'続き' }],
    game:{ name:'explore-tower', worlds:['clocktower'] },
    tracks:[
      { id:'piano', name:'ピアノ(オルゴールの節)', instrument:'Piano', role:'melody', volume:1.0, pan:0.12, reverb:0.45, score:[
        'r:4 | r:4 |',
        'D5:1@0.8 F5:.5@0.72 E5:.5@0.68 D5:1@0.76 A4:1@0.68 | C5:1@0.74 E5:.5@0.72 D5:.5@0.66 C5:1@0.72 G4:1@0.64 |',
        'A4:1@0.7 C5:.5@0.68 D5:.5@0.7 F5:1.5@0.84 E5:.5@0.7 | D5:2@0.74 r:2 |',
        'F5:1@0.82 A5:.5@0.84 G5:.5@0.74 F5:1@0.8 D5:1@0.72 | D5:1@0.76 F5:.5@0.74 E5:.5@0.7 D5:1@0.74 Bb4:1@0.68 |',
        'C5:1@0.74 E5:.5@0.72 D5:.5@0.68 G5:1.5@0.9 F5:.5@0.74 | E5:2@0.78 r:2 |',
        'r:4 | r:2 A5:.5@0.6 F5:.5@0.54 D5:1@0.54 | r:4 | r:2 E5:.5@0.58 D5:.5@0.54 C5:1@0.54 | r:4 | r:4 | r:2 D5:.5@0.58 E5:.5@0.6 F5:1@0.62 | r:3 E5:1@0.62 |',
        'D5:1@0.78 F5:.5@0.72 E5:.5@0.68 D5:1@0.74 A4:1@0.66 | C5:1@0.72 E5:.5@0.7 D5:.5@0.64 C5:1@0.7 G4:1@0.62 | A4:1@0.68 C5:.5@0.66 D5:.5@0.68 F5:1.5@0.8 E5:.5@0.66 | E5:2@0.72 r:2 |',
        'r:4 | r:4' ] },
      { id:'cellomel', name:'チェロ(父の歌)', instrument:'Cello', role:'melody', volume:1.0, pan:-0.2, reverb:0.35, score:[
        'r:40', 'A3:1.5@0.76 Bb3:.5@0.68 C4:2@0.8 | A3:1@0.74 F3:1@0.68 D3:2@0.7 | D3:1@0.68 F3:1@0.7 Bb3:1.5@0.8 A3:.5@0.7 | G3:3@0.72 r:1',
        'C4:1.5@0.8 Bb3:.5@0.7 A3:1@0.72 F3:1@0.68 | Bb3:1@0.74 D4:1@0.8 F4:1.5@0.88 D4:.5@0.74 | Bb3:1@0.76 A3:1@0.7 G3:2@0.7 | A3:2@0.72 C#4:1@0.7 r:1',
        'r:16', 'r:1 D4:3@0.74 | r:4' ] },
      { id:'gears', name:'ハープ(歯車)', instrument:'Harp', role:'accomp', volume:0.36, pan:0.34, reverb:0.3, score:[],
        notes:towerChords.flatMap(([r, a, b], i)=>[a, b, name(N(a) + 12), b, a, b, name(N(a) + 12), b].map((n, k)=>({ t:i * 4 + k * 0.5, d:0.45, m:N(n), v:(k % 4 ? 0.4 : 0.52) - (i < 2 || i > 21 ? 0.06 : 0) }))
          .filter(q=>!(towerStop.includes(i + 1) && q.t >= i * 4 + 2))) },
      { id:'bass', name:'コントラバス(階段)', instrument:'Bass', role:'accomp', volume:0.6, pan:0, reverb:0.14, score:[],
        notes:towerChords.flatMap(([r], i)=>[{ t:i * 4, d:1.8, m:N(r), v:0.7 }, ...(towerStop.includes(i + 1) ? [] : [{ t:i * 4 + 2, d:1.6, m:N(r), v:0.52 }])]) },
      { id:'viola', name:'ヴィオラ(空気)', instrument:'Viola', role:'accomp', volume:0.26, pan:-0.3, reverb:0.45, score:[],
        notes:towerChords.map(([, a], i)=>({ t:i * 4, d:4, m:N(a), v:i < 2 || i > 21 ? 0.36 : 0.46 })) },
      { id:'bell', name:'鐘(七時十三分)', instrument:'Bell', role:'accomp', volume:0.36, pan:0.4, reverb:0.75, score:[],
        notes:[[0, 'D5', 0.42], [22, 'A4', 0.34], [38, 'A4', 0.36], [86, 'A4', 0.36], [92, 'D5', 0.34]].map(([t, n, v])=>({ t, d:3, m:N(n), v })) },
      { id:'drums', name:'秒針', instrument:'Drums', role:'accomp', volume:0.34, pan:0.05, reverb:0.12, score:[],
        notes:drums(24, [[0,'S',0.24],[1,'S',0.15],[2,'S',0.2],[3,'S',0.15],[0,'K',0.34]]).filter(n=>!towerStop.some(b=>n.t >= (b - 1) * 4 + 2 && n.t < b * 4)) }
    ],
    ambience:[ { kind:'wind', volume:0.35 }, { kind:'rumble', volume:0.3 } ]
  };

  /* ---- 館の主の曲(DEC-110)。探索曲「一拍足りない円舞曲」の主題を、165 BPM の荒い円舞にする。11 拍の節もそのまま。
     フェーズ 2(影が増えてから)は、影のフルートが主題を 1 拍遅れて追う */
  const lordChords = [['G','m'],['C','m'],['D',''],['G','m'], ['G','m'],['Eb',''],['C','m'],['D',''], ['G','m'],['Ab',''],['Ab',''],['D',''], ['G','m'],['C','m'],['D',''],['G','m'],
    ['Bb',''],['F',''],['Eb',''],['D',''], ['Bb',''],['Eb',''],['Ab',''],['D',''], ['C','m'],['G','m'],['Ab',''],['Ab',''], ['C','m'],['Eb',''],['D',''],['D',''],
    ['G','m'],['G','m'],['Ab',''],['Ab',''], ['G','m'],['Ab',''],['D',''],['D',''], ['Eb',''],['Bb',''],['C','m'],['D',''], ['G','m'],['Ab',''],['D',''],['D','']];
  const lordLow = n=>{ let m = N(n + '2'); while(m > 43) m -= 12; return m; };   // G2 = 43 まで(G2・Ab1・Bb1・C2…F2)
  const lordEach = fn=>{ const o = []; let t = 0; lordChords.forEach(([r, q], i)=>{ const d = MANOR_BARS[i % 4];
    o.push(...fn(lordLow(r), q === 'm' ? 3 : 4, d, Math.floor(i / 4) + 1, i).map(([at, len, m, v])=>({ t:t + at, d:len, m, v }))); t += d; }); return o; };
  const lordTheme = [
    'D5:2@0.9 Bb4:1@0.76 Eb5:2@0.92 D5:1@0.8 C5:1@0.84 Bb4:1@0.78 A4:1@0.76 G4:2@0.82',
    'D5:2@0.9 Bb4:1@0.76 G5:2@0.96 F5:1@0.84 Eb5:1@0.88 D5:1@0.82 C5:1@0.78 D5:2@0.84',
    'D5:2@0.9 Eb5:1@0.82 Ab5:2@0.98 G5:1@0.86 Eb5:1@0.88 C5:1@0.8 Ab4:1@0.76 F#4:2@0.8',
    'D5:1@0.88 Bb4:1@0.76 D5:1@0.82 Eb5:2@0.92 D5:1@0.8 C5:1@0.84 A4:1@0.78 F#4:1@0.76 G4:2@0.84'];
  const lordPeak = 'G5:2@0.96 Eb5:1@0.84 D5:2@0.9 F5:1@0.86 Eb5:1@0.9 C5:1@0.82 G5:1@0.92 F#5:2@0.96';
  const lord = {
    id:'lord', title:'主の円舞', subtitle:'館の主', scene:'ボス戦',
    key:'G 短調(Ab の影)', bpm:165, beatsPerBar:11, bars:12, phases:2,
    mood:'探索曲と同じ節が、踏み鳴らす速さで戻ってくる。影が増えると、旋律も 1 拍遅れて影を引く',
    sections:[{ bar:1, label:'円舞' }, { bar:5, label:'暮らしの記憶' }, { bar:9, label:'床下' }, { bar:11, label:'頂点' }],
    game:{ name:'boss-lord', cue:'boss' },
    tracks:[
      { id:'viola', name:'ヴィオラ(主題)', instrument:'Viola', role:'melody', volume:1.1, pan:0.06, reverb:0.26, score:[
        lordTheme.join(' | ') + ' |',
        'F5:2@0.92 D5:1@0.8 C5:2@0.86 A4:1@0.76 Bb4:1@0.82 G4:1@0.76 Bb4:1@0.8 A4:2@0.82 | F5:2@0.92 D5:1@0.8 G5:2@0.96 Eb5:1@0.84 C5:1@0.84 Eb5:1@0.88 Ab5:1@0.94 F#5:2@0.94 |',
        'G5:2@0.96 Eb5:1@0.84 D5:2@0.9 Bb4:1@0.78 C5:3@0.86 Eb5:2@0.88 | Eb5:1@0.88 D5:1@0.84 C5:1@0.8 Bb4:2@0.84 G4:1@0.76 A4:3@0.84 r:2 |',
        'r:11 | r:6 A4:1@0.8 C5:1@0.84 F#5:1@0.92 D5:2@0.88 |',
        lordPeak + ' | G5:2@0.96 D5:1@0.84 Ab5:2@0.98 Eb5:1@0.86 F#5:1@0.94 D5:1@0.86 C5:1@0.82 A4:1@0.8 F#4:1@0.8' ] },
      { id:'cellomel', name:'チェロ(床下の歌)', instrument:'Cello', role:'melody', volume:1.15, pan:-0.1, reverb:0.28, score:[
        'r:88', 'G3:2@0.9 Bb3:1@0.8 D4:2@0.92 Bb3:1@0.8 C4:1@0.86 Ab3:1@0.8 Eb4:1@0.9 C4:2@0.84 | D4:2@0.9 Bb3:1@0.8 Eb4:2@0.92 C4:1@0.82 A3:3@0.86 r:2', 'r:22' ] },
      { id:'shadow', name:'フルート(1 拍遅れる影・影の段)', instrument:'Flute', role:'melody', volume:0.72, pan:-0.45, reverb:0.5, phase:2, score:[
        'r:1', lordTheme.join(' ').replace(/G4:2@0\.82/, 'G4:2@0.6').replace(/F#4/g, 'C5').replace(/Ab4/g, 'C5').replace(/G4:2/g, 'D5:2').replace(/A4/g, 'D5').replace(/@0\.\d+/g, '@0.66'),
        'r:66', lordPeak.replace(/@0\.\d+/g, '@0.68'), 'r:10' ] },
      { id:'bass', name:'コントラバス(踏み鳴らし)', instrument:'Bass', role:'accomp', volume:0.64, pan:0, reverb:0.1, score:[],
        notes:lordEach((m, t3, d, bar)=>{ const lo = m - 12 >= 28 ? m - 12 : m; return d === 2 ? [[0, 0.8, lo, 0.92], [1, 0.8, lo, 0.86]] : bar === 9 ? [[0, 2.6, lo, 0.8]] : [[0, 1.5, lo, 0.92], [2, 0.8, lo + 7, 0.66]]; }) },
      { id:'riff', name:'チェロ(低い円舞)', instrument:'Cello', role:'accomp', volume:0.56, pan:-0.16, reverb:0.14, score:[],
        notes:lordEach((m, t3, d, bar)=>d === 2 ? [[0, 0.7, m, 0.84], [1, 0.7, m + 12, 0.78]] : bar === 9 ? [[0, 2.8, m, 0.56]] : [[0, 0.9, m, 0.84], [1, 0.45, m + 12, 0.56], [1.5, 0.45, m + 7, 0.5], [2, 0.8, m + 12, 0.62]]) },
      { id:'piano', name:'ピアノ(二拍目・三拍目)', instrument:'Piano', role:'accomp', volume:0.5, pan:0.28, reverb:0.22, score:[],
        notes:lordEach((m, t3, d, bar)=>(bar === 9 ? [] : d === 2 ? [1] : [1, 2]).flatMap(k=>[m + 24 + t3 - 12, m + 19, m + 24].map(n=>[k, 0.5, n, k === 1 ? 0.62 : 0.54]))) },
      { id:'bell', name:'広間の鐘', instrument:'Bell', role:'accomp', volume:0.4, pan:0.35, reverb:0.6, score:[],
        notes:[[0, 'G4', 0.6], [44, 'D5', 0.5], [88, 'G4', 0.62], [99, 'Ab4', 0.56], [110, 'G4', 0.6]].map(([t, n, v])=>({ t, d:4, m:N(n), v })) },
      { id:'saw', name:'ヴィオラ(刻み・影の段)', instrument:'Viola', role:'accomp', volume:0.8, pan:-0.3, reverb:0.16, phase:2, score:[],
        notes:lordEach((m, t3, d)=>Array.from({ length:d * 2 }, (_, k)=>[k / 2, 0.42, (m < 36 ? m + 12 : m) + [12, 19, 12 + t3, 19, 12, 19][k] , k === 0 ? 0.7 : 0.5])) },
      { id:'drums', name:'太鼓(足踏み)', instrument:'Drums', role:'accomp', volume:0.8, pan:0, reverb:0.12, score:[],
        notes:lordEach((m, t3, d, bar)=>d === 2 ? [[0, 0.4, 36, 0.95], [1, 0.4, 36, 0.9], [1.5, 0.4, 38, 0.5]] : bar === 9 ? [[0, 0.4, 36, 0.7]] : [[0, 0.4, 36, 0.95], [1, 0.4, 38, 0.36], [2, 0.4, 38, 0.48]]) },
      { id:'drums2', name:'太鼓(裏・影の段)', instrument:'Drums', role:'accomp', volume:1.2, pan:0.14, reverb:0.12, phase:2, score:[],
        notes:lordEach((m, t3, d)=>d === 2 ? [[0.5, 0.4, 38, 0.5]] : [[1.5, 0.4, 36, 0.6], [2.5, 0.4, 38, 0.42]]) }
    ],
    ambience:[ { kind:'rumble', volume:0.4 } ]
  };

  /* ---- 幽霊船の船長の曲(DEC-113)。8 分の 12(1 拍 = 8 分音符)。歌と、水に映ったさかさまの歌が呼び合う(村の探索曲の節から書いた。Human 2027-01-02 に船長の曲と決定)。
     第 1 段は歌と映りが交互。水夫が現れてから(フェーズ 2)は、同じ時に左右で鳴る */
  const echoChords = [['D','m'],['F',''],['A','m'],['G',''], ['A','m'],['A','m'],['F',''],['G',''], ['D','m'],['F',''],['A','m'],['C',''],
    ['Bb',''],['C',''],['D','m'],['A','m'], ['Bb',''],['C',''],['F',''],['A',''], ['A','m'],['A','m'],['F',''],['G',''], ['D','m'],['F',''],['Bb',''],['A','']];
  const echoLow = n=>{ let m = N(n + '2'); while(m > 43) m -= 12; return m; };
  const echoEach = fn=>echoChords.flatMap(([r, q], i)=>fn(echoLow(r), q === 'm' ? 3 : 4, i + 1).map(([at, d, m, v])=>({ t:i * 12 + at, d, m, v })));
  const echoStill = b=>b >= 21 && b <= 24;   // 水面(打楽器が引く)
  const echoSong = 'A4:3@0.8 D5:5@0.92 E5:1@0.8 F5:3@0.94 | F5:3@0.9 E5:3@0.86 D5:3@0.84 C5:3@0.8 | D5:3@0.86 C5:3@0.8 A4:6@0.82 | ';
  const echoMirror = 'A4:3@0.82 E4:5@0.92 D4:1@0.8 C4:3@0.9 | C4:3@0.86 D4:3@0.84 E4:3@0.86 F4:3@0.88 | E4:3@0.84 F4:3@0.86 A4:6@0.9 | B4:9@0.88 r:3';
  const up = line=>line.replace(/([A-G][#b]?)(\d):/g, (_, p, o)=>`${p}${+o + 1}:`).replace(/@0\.\d+/g, '@0.7');
  const mirrorSong = {
    id:'mirror', title:'水に映る歌', subtitle:'幽霊船の船長', scene:'ボス戦',
    key:'D ドリア(Bb と C# を混ぜる)', bpm:400, beatsPerBar:12, bars:28, phases:2,
    mood:'村の歌と、水に映ったさかさまの歌が呼び合う。水夫が現れると、同じ時に重なって、どちらが本物か分からなくなる',
    sections:[{ bar:1, label:'歌' }, { bar:5, label:'映り' }, { bar:9, label:'歌' }, { bar:13, label:'流れ' }, { bar:21, label:'水面' }, { bar:25, label:'重なり' }],
    game:{ name:'boss-captain', cue:'boss' },
    tracks:[
      { id:'viola', name:'ヴィオラ(歌)', instrument:'Viola', role:'melody', volume:1.12, pan:0.25, reverb:0.3, score:[
        echoSong + 'G4:9@0.84 r:3 |', 'r:12 | r:12 | r:12 | r:12 |', echoSong + 'G4:3@0.8 A4:3@0.84 C5:6@0.9 |',
        'D5:6@0.9 F5:3@0.9 D5:3@0.82 | E5:6@0.92 G5:3@0.92 E5:3@0.84 | F5:3@0.9 A5:6@0.98 G5:3@0.88 | E5:9@0.9 r:3 |',
        'F5:3@0.9 D5:6@0.9 F5:3@0.86 | G5:3@0.94 E5:6@0.92 C5:3@0.82 | A5:3@0.98 G5:3@0.92 F5:3@0.9 C5:3@0.84 | E5:6@0.94 C#5:3@0.88 A4:3@0.84 |',
        'r:12 | r:12 | r:12 | r:12 |',
        'D5:3@0.9 F5:5@0.96 G5:1@0.86 A5:3@0.98 | A5:3@0.96 G5:3@0.92 F5:3@0.9 E5:3@0.88 | D5:3@0.9 E5:3@0.9 F5:6@0.96 | E5:3@0.94 C#5:3@0.9 A4:3@0.86 r:3' ] },
      { id:'mirror', name:'チェロ(映りの歌)', instrument:'Cello', role:'melody', volume:1.15, pan:-0.25, reverb:0.38, score:[
        'r:48', echoMirror, 'r:144', echoMirror, 'r:48' ] },
      { id:'flute', name:'フルート(重なる映り・水夫の段)', instrument:'Flute', role:'melody', volume:0.7, pan:-0.5, reverb:0.5, phase:2, score:[
        up(echoMirror) + ' |', 'r:12 | r:12 | r:12 | r:12 |', up(echoMirror.replace('B4:9@0.88 r:3', 'G4:6@0.8 E4:6@0.8')) + ' |',
        'r:12 | r:12 | r:12 | r:3 A5:3@0.7 G5:3@0.66 E5:3@0.64 | r:12 | r:12 | r:12 | r:3 C#6:3@0.7 A5:3@0.68 E5:3@0.64 |',
        'r:12 | r:12 | r:12 | r:12 |', 'F5:3@0.7 D5:5@0.72 C5:1@0.64 A4:3@0.66 | C5:3@0.68 D5:3@0.68 F5:3@0.7 G5:3@0.7 | F5:3@0.7 G5:3@0.7 D5:6@0.7 | C#5:3@0.7 E5:3@0.7 A5:3@0.72 r:3' ] },
      { id:'harp', name:'ハープ(流れる水)', instrument:'Harp', role:'accomp', volume:0.44, pan:0.3, reverb:0.35, score:[],
        notes:echoEach((m, t3)=>[12, 19, 24, 24 + t3, 24, 19, 12, 19, 24, 24 + t3, 24, 19].map((x, k)=>[k, 1, m + x, k % 3 ? 0.5 : 0.66])) },
      { id:'bass', name:'コントラバス(底)', instrument:'Bass', role:'accomp', volume:0.64, pan:0, reverb:0.1, score:[],
        notes:echoEach((m, t3, b)=>{ const lo = m - 12 >= 28 ? m - 12 : m; return echoStill(b) ? [[0, 11, lo, 0.7]] : [[0, 5, lo, 0.92], [6, 2.5, lo, 0.8], [9, 2.5, lo + 7, 0.7]]; }) },
      { id:'riff', name:'チェロ(うねり)', instrument:'Cello', role:'accomp', volume:0.5, pan:-0.12, reverb:0.16, score:[],
        notes:echoEach((m, t3, b)=>echoStill(b) ? [[0, 11, m, 0.5]] : [[0, 2, m, 0.84], [2, 1, m + 7, 0.6], [3, 2, m + 12, 0.74], [5, 1, m + 7, 0.6], [6, 2, m, 0.78], [8, 1, m + 7, 0.6], [9, 3, m + 12, 0.72]]) },
      { id:'bell', name:'しずく', instrument:'Bell', role:'accomp', volume:0.36, pan:-0.4, reverb:0.7, score:[],
        notes:[[0, 'D5', 0.5], [48, 'A5', 0.5], [96, 'D5', 0.5], [144, 'F5', 0.46], [240, 'A5', 0.54], [264, 'C6', 0.44], [288, 'D5', 0.56]].map(([t, n, v])=>({ t, d:9, m:N(n), v })) },
      { id:'saw', name:'ヴィオラ(刻み・水夫の段)', instrument:'Viola', role:'accomp', volume:0.62, pan:-0.3, reverb:0.16, phase:2, score:[],
        notes:echoEach((m, t3)=>Array.from({ length:12 }, (_, k)=>[k, 0.8, (m < 36 ? m + 12 : m) + [12, 19, 12 + t3][k % 3], k % 3 ? 0.5 : 0.7])) },
      { id:'drums', name:'太鼓(脈)', instrument:'Drums', role:'accomp', volume:0.8, pan:0, reverb:0.14, score:[],
        notes:echoEach((m, t3, b)=>echoStill(b) ? [[0, 0.8, 36, 0.6]] : [[0, 0.8, 36, 0.95], [5, 0.8, 36, 0.56], [6, 0.8, 36, 0.8], [3, 0.8, 38, 0.4], [9, 0.8, 38, 0.6]].concat(b % 4 ? [] : [[10, 0.8, 38, 0.44], [11, 0.8, 38, 0.54]])) },
      { id:'drums2', name:'太鼓(追い立て・水夫の段)', instrument:'Drums', role:'accomp', volume:1.1, pan:0.16, reverb:0.14, phase:2, score:[],
        notes:echoEach((m, t3, b)=>echoStill(b) ? [[0, 0.8, 36, 0.5], [6, 0.8, 36, 0.5]] : [[2, 0.8, 36, 0.46], [8, 0.8, 36, 0.5], [11, 0.8, 38, 0.46]]) }
    ],
    ambience:[ { kind:'rumble', volume:0.35 } ]
  };

  /* ---- 村の残響の曲(DEC-111)。村の探索曲と同じ歌い出しを、人のいなくなった後の懐かしさで歌う。
     第 1 段はピアノがひとりで歌い、ヴィオラが受ける。フェーズ 2 は、いない誰かの返事(フルート)と刻みが加わる */
  const homeChords = [['Bb',''],['C',''],['A','m'],['D','m'], ['G','m'],['C',''],['F',''],['A',''], ['Bb',''],['C',''],['A','m'],['D','m'], ['G','m'],['C',''],['D','m'],['D','m'],
    ['Bb',''],['F',''],['G','m'],['D','m'], ['Bb',''],['C',''],['A',''],['A','']];
  const homeEach = fn=>homeChords.flatMap(([r, q], i)=>fn(echoLow(r), q === 'm' ? 3 : 4, i + 1, r).map(([at, d, m, v])=>({ t:i * 4 + at, d, m, v })));
  const homeSong = [
      'A4:1@0.82 D5:1.5@0.92 E5:.5@0.8 F5:1@0.94 | E5:2@0.88 D5:1@0.8 C5:1@0.78 | C5:1@0.8 A4:1@0.74 E5:2@0.88 | D5:3@0.84 r:1 |',
      'Bb4:1@0.8 D5:1.5@0.88 E5:.5@0.8 G5:1@0.96 | F5:1@0.9 E5:1@0.84 D5:1@0.8 C5:1@0.78 | A4:1@0.76 C5:1@0.82 F5:2@0.94 | E5:2@0.88 C#5:1@0.8 r:1 |',
      'r:4 | r:4 | r:4 | r:2 A5:1@0.76 F5:1@0.7 | r:4 | r:4 | r:2 D5:1@0.72 F5:1@0.76 | A5:2@0.84 r:2 |',
      'r:4 | r:4 | r:4 | r:2 A5:1@0.78 D6:1@0.84 | r:4 | r:4 | r:4 | r:4' ];
  const down = line=>line.replace(/([A-G][#b]?)(\d):/g, (_, p, o)=>`${p}${o - 1}:`);
  const first = (b, k)=>(b <= 8 ? k : 1);   // ひとりの歌の間は伴奏を引く
  const echo = {
    id:'echo', title:'だれもいない帰り道', subtitle:'村の残響', scene:'ボス戦',
    key:'ヘ長調とニ短調のあいだ', bpm:96, beatsPerBar:4, bars:24, phases:2,
    mood:'帰る人のいなくなった村の、懐かしい歌。戦いは鼓動と低い弦が運び、歌は急がない。写しが増えると、いない誰かが返事をする',
    sections:[{ bar:1, label:'ひとりの歌' }, { bar:9, label:'受ける歌' }, { bar:17, label:'思い出' }, { bar:21, label:'帰り道' }],
    game:{ name:'boss-echo', cue:'boss' },
    tracks:[
      { id:'piano', name:'ピアノ(ひとりの歌)', instrument:'Piano', role:'melody', volume:1.5, pan:0.05, reverb:0.45, score:homeSong },
      { id:'pianolow', name:'ピアノ(歌の 1 オクターブ下)', instrument:'Piano', role:'melody', volume:1.4, pan:-0.05, reverb:0.4, score:homeSong.map(down) },
      { id:'viola', name:'ヴィオラ(受ける歌)', instrument:'Viola', role:'melody', volume:1.1, pan:0.12, reverb:0.38, score:[
        'r:32', 'A4:1@0.8 D5:1.5@0.9 E5:.5@0.78 F5:1@0.92 | G5:2@0.94 E5:1@0.82 C5:1@0.78 | A5:1.5@0.96 G5:.5@0.82 E5:2@0.86 | F5:1@0.88 E5:1@0.82 D5:2@0.82 |',
        'Bb4:1@0.8 D5:1@0.84 G5:1.5@0.94 F5:.5@0.82 | E5:1@0.86 D5:1@0.8 C5:1@0.78 E5:1@0.84 | D5:4@0.84 | r:2 A4:1@0.78 C5:1@0.82 |',
        'D5:1.5@0.86 F5:.5@0.84 Bb5:2@0.98 | A5:1.5@0.96 G5:.5@0.86 F5:1@0.86 C5:1@0.8 | Bb4:1@0.8 D5:1@0.84 G5:1@0.92 A5:1@0.96 | F5:3@0.92 E5:1@0.82 |',
        'D5:1@0.84 F5:1@0.88 A5:2@0.96 | G5:1.5@0.94 F5:.5@0.84 E5:1@0.86 C5:1@0.8 | E5:2@0.9 A5:1@0.96 G5:1@0.9 | E5:1@0.88 C#5:2@0.84 r:1' ] },
      { id:'flute', name:'フルート(いない誰かの返事・写しの段)', instrument:'Flute', role:'melody', volume:0.72, pan:-0.45, reverb:0.6, phase:2, score:[
        'r:4 | r:4 | r:4 | r:2 A5:1@0.68 F5:1@0.62 | r:4 | r:4 | r:4 | r:2 A5:1@0.68 E5:1@0.62 |',
        'r:2 D6:1@0.7 C6:1@0.66 | r:4 | r:2 C6:1@0.7 A5:1@0.66 | r:4 | r:4 | r:2 G5:1@0.66 C6:1@0.72 | A5:2@0.7 F5:1@0.66 E5:1@0.64 | D5:2@0.64 r:2 |',
        'D6:4@0.72 | C6:3@0.7 A5:1@0.66 | Bb5:2@0.7 D6:2@0.72 | A5:4@0.68 | D6:4@0.74 | C6:2@0.7 G5:2@0.66 | C#6:4@0.74 | A5:3@0.68 r:1' ] },
      { id:'keys', name:'ピアノ(めぐる足取り)', instrument:'Piano', role:'accomp', volume:0.5, pan:-0.18, reverb:0.35, score:[],
        notes:homeEach((m, t3, b, r)=>[12, 19, 24, r === 'A' ? 22 : 26, 24 + t3, r === 'A' ? 22 : 26, 24, 19].map((x, k)=>[k / 2, 0.5, m + x, k % 4 ? 0.5 : 0.64])) },
      { id:'bass', name:'コントラバス(鼓動)', instrument:'Bass', role:'accomp', volume:0.66, pan:0, reverb:0.12, score:[],
        notes:homeEach((m, t3, b)=>{ const lo = m - 12 >= 28 ? m - 12 : m; return [[0, 1.9, lo, 0.9 * first(b, 0.68)], [2, 0.9, lo, 0.72 * first(b, 0.68)], [3, 0.9, lo + 7, 0.7 * first(b, 0.68)]]; }) },
      { id:'riff', name:'チェロ(低い弦)', instrument:'Cello', role:'accomp', volume:0.5, pan:-0.14, reverb:0.18, score:[],
        notes:homeEach((m, t3, b)=>b <= 4 ? [[0, 3.9, m, 0.6]] : Array.from({ length:8 }, (_, k)=>[k / 2, 0.42, m + (k === 3 || k === 7 ? 12 : k === 5 ? 7 : 0), (k % 4 ? 0.56 : 0.8) * first(b, 0.7)])) },
      { id:'bell', name:'遠いチャイム', instrument:'Bell', role:'accomp', volume:0.4, pan:0.4, reverb:0.75, score:[],
        notes:[[0, 'F5', 0.5], [32, 'F5', 0.5], [64, 'D5', 0.5], [88, 'E5', 0.46], [89, 'C#5', 0.42], [90, 'A4', 0.44]].map(([t, n, v])=>({ t, d:4, m:N(n), v })) },
      { id:'saw', name:'ヴィオラ(刻み・写しの段)', instrument:'Viola', role:'accomp', volume:0.6, pan:-0.3, reverb:0.2, phase:2, score:[],
        notes:homeEach((m, t3, b)=>b <= 4 ? [] : Array.from({ length:16 }, (_, k)=>[k / 4, 0.22, (m < 36 ? m + 12 : m) + [12, 12, 19, 12, 12 + t3, 12, 19, 12][k % 8], k % 4 ? 0.48 : 0.7])) },
      { id:'drums', name:'太鼓(鼓動)', instrument:'Drums', role:'accomp', volume:0.8, pan:0, reverb:0.2, score:[],
        notes:drums(24, [[0,'K',0.95],[0.5,'K',0.5],[2,'S',0.42],[2.5,'K',0.66]], Object.fromEntries([8, 16, 20, 24].map(b=>[b, [[3,'S',0.44],[3.5,'S',0.56]]]))) },
      { id:'drums2', name:'太鼓(急ぐ鼓動・写しの段)', instrument:'Drums', role:'accomp', volume:1.1, pan:0.14, reverb:0.16, phase:2, score:[],
        notes:drums(24, [[1.5,'K',0.5],[2,'S',0.44],[3,'K',0.54],[3.5,'S',0.4]]) }
    ],
    ambience:[ { kind:'wind', volume:0.5 } ]
  };

  /* ---- 止刻の残響の曲(DEC-114)。時計塔の探索曲「言いかけの螺旋」の節を、144 BPM の戦いにする。太鼓は針と同じで、三度刻んで一拍あける。
     節が最後の一音の手前で止まると、戦いの音も半小節止まる。フェーズ 2 は、止まった所で続きをフルート(娘)が歌い、秒針が倍に刻む。
     最後の一音は、次の一周の頭でだけ鳴る(終わりの小節は言いかけのまま) */
  const wardChords = [['D2','A3','F4'],['E2','G3','E4'],['F2','A3','F4'],['G2','Bb3','D4'],['A2','A3','F4'],['Bb2','Bb3','F4'],['C3','G3','E4'],['C#3','A3','E4'],
    ['F2','A3','C4'],['D2','A3','F4'],['Bb2','Bb3','D4'],['C3','G3','E4'],['A2','A3','C4'],['Bb2','Bb3','F4'],['G2','Bb3','D4'],['A2','A3','C#4'],
    ['Bb2','Bb3','D4'],['C3','G3','E4'],['D3','A3','F4'],['D3','A3','F4'],['G2','Bb3','D4'],['A2','A3','C#4'],['Bb2','Bb3','D4'],['A2','A3','C#4'],
    ['D2','A3','F4'],['E2','G3','E4'],['F2','A3','F4'],['G2','Bb3','D4'],['Bb2','Bb3','D4'],['C3','G3','E4'],['G2','Bb3','D4'],['A2','A3','C#4']];
  const wardStop = [4, 8, 32];           // 節が止まる小節(後ろ 2 拍は、どの伴奏も鳴らない)
  const wardEach = fn=>wardChords.flatMap(([r, a, b], i)=>fn(N(r), N(a), N(b), i + 1).filter(q=>!(wardStop.includes(i + 1) && q[0] >= 2))
    .map(([at, d, m, v])=>({ t:i * 4 + at, d:wardStop.includes(i + 1) ? Math.min(d, 2 - at) : d, m, v })));
  const wardHead = 'D5:1@0.9 F5:.5@0.84 E5:.5@0.8 D5:1@0.88 A4:1@0.8 | C5:1@0.86 E5:.5@0.84 D5:.5@0.78 C5:1@0.84 G4:1@0.78 | A4:1@0.82 C5:.5@0.8 D5:.5@0.82 F5:1.5@0.96 E5:.5@0.82 | D5:2@0.9 r:2 |';
  const wardHead2 = 'F5:1@0.94 A5:.5@0.96 G5:.5@0.86 F5:1@0.92 D5:1@0.84 | D5:1@0.88 F5:.5@0.86 E5:.5@0.82 D5:1@0.86 Bb4:1@0.8 | C5:1@0.86 E5:.5@0.84 D5:.5@0.8 G5:1.5@0.98 F5:.5@0.86 | E5:2@0.94 r:2 |';
  const wardSong = [wardHead, wardHead2, 'r:32',
    'F5:1.5@0.92 D5:.5@0.82 F5:1@0.88 Bb5:1@0.96 | G5:1.5@0.94 E5:.5@0.84 G5:1@0.9 C6:1@0.98 | A5:3@1.0 G5:.5@0.86 F5:.5@0.84 | A5:1@0.94 F5:1@0.86 D5:2@0.86 |',
    'Bb5:1.5@0.98 A5:.5@0.86 G5:1@0.9 D5:1@0.84 | A5:1.5@0.96 G5:.5@0.86 E5:1@0.88 C#5:1@0.84 | D5:1@0.86 F5:1@0.9 Bb5:2@0.98 | A5:3@0.96 r:1 |',
    'D5:1@0.92 F5:.5@0.86 E5:.5@0.82 D5:1@0.9 A4:1@0.82 | C5:1@0.88 E5:.5@0.86 D5:.5@0.8 C5:1@0.86 G4:1@0.8 | A4:1@0.84 C5:.5@0.82 D5:.5@0.84 F5:1.5@0.98 A5:.5@0.92 | G5:2@0.94 F5:1@0.86 D5:1@0.84 |',
    'F5:1@0.9 Bb5:1.5@0.98 A5:.5@0.88 G5:1@0.9 | G5:1@0.92 E5:1@0.86 C5:1@0.84 E5:1@0.88 | D5:1@0.86 G5:1@0.92 F5:1@0.88 D5:1@0.84 | E5:2@0.96 r:2' ];
  const warden = {
    id:'warden', title:'七時十三分の拍', subtitle:'止刻の残響', scene:'ボス戦',
    key:'D 短調', bpm:144, beatsPerBar:4, bars:32, phases:2,
    mood:'三度刻んで、一拍あける。言いかけの節は戦いの中でも最後の一音の手前で止まり、止まるたびに時も止まる',
    sections:[{ bar:1, label:'言いかけ' }, { bar:9, label:'父の歌' }, { bar:17, label:'階段' }, { bar:25, label:'もう一度' }],
    game:{ name:'boss-warden', cue:'boss' },
    tracks:[
      { id:'viola', name:'ヴィオラ(言いかけの節)', instrument:'Viola', role:'melody', volume:1.2, pan:0.16, reverb:0.26, score:wardSong },
      { id:'piano', name:'ピアノ(オルゴールの影)', instrument:'Piano', role:'melody', volume:0.95, pan:-0.1, reverb:0.4, score:wardSong },
      { id:'cellomel', name:'チェロ(父の歌)', instrument:'Cello', role:'melody', volume:1.3, pan:-0.2, reverb:0.3, score:[
        'r:32', 'A3:1.5@0.92 Bb3:.5@0.82 C4:2@0.96 | A3:1@0.88 F3:1@0.82 D3:2@0.86 | D3:1@0.84 F3:1@0.86 Bb3:1.5@0.96 A3:.5@0.84 | G3:3@0.88 r:1',
        'C4:1.5@0.96 Bb3:.5@0.84 A3:1@0.88 F3:1@0.82 | Bb3:1@0.88 D4:1@0.94 F4:1.5@1.0 D4:.5@0.88 | Bb3:1@0.9 A3:1@0.84 G3:2@0.86 | A3:2@0.88 C#4:1@0.88 r:1', 'r:64' ] },
      { id:'flute', name:'フルート(続きを言う娘・後の段)', instrument:'Flute', role:'melody', volume:0.85, pan:-0.45, reverb:0.5, phase:2, score:[
        'r:4 | r:4 | r:4 | r:2 F5:1@0.84 A5:1@0.88 | r:4 | r:4 | r:4 | r:2 G5:.5@0.82 F5:.5@0.82 E5:1@0.86 |',
        'r:2 F5:1@0.7 A5:1@0.74 | D6:3@0.76 r:1 | r:2 D5:1@0.68 F5:1@0.72 | G5:3@0.74 r:1 | r:2 E5:1@0.7 A5:1@0.74 | F5:3@0.74 r:1 | r:2 G5:1@0.7 Bb5:1@0.74 | C#6:2@0.76 A5:1@0.7 r:1 |',
        'D6:4@0.74 | E6:4@0.76 | F6:3@0.78 E6:1@0.7 | D6:4@0.74 | D6:4@0.74 | C#6:4@0.74 | D6:2@0.74 F6:2@0.78 | E6:3@0.76 r:1 |',
        'r:4 | r:4 | r:4 | r:2 Bb5:1@0.72 D6:1@0.76 | r:4 | r:4 | r:4 | r:2 E5:.5@0.84 D5:.5@0.82 C#5:1@0.86' ] },
      { id:'gears', name:'ハープ(歯車)', instrument:'Harp', role:'accomp', volume:0.4, pan:0.36, reverb:0.28, score:[],
        notes:wardEach((r, a, b)=>[a, b, a + 12, b, a, b, a + 12, b].map((m, k)=>[k / 2, 0.45, m, k % 4 ? 0.46 : 0.62])) },
      { id:'bass', name:'コントラバス(階段)', instrument:'Bass', role:'accomp', volume:0.68, pan:0, reverb:0.1, score:[],
        notes:wardEach(r=>{ const lo = r - 12 >= 28 ? r - 12 : r; return [[0, 0.9, lo, 0.95], [1, 0.9, lo, 0.84], [2, 1.4, lo, 0.92], [3.5, 0.45, lo, 0.66]]; }) },
      { id:'riff', name:'チェロ(三度刻む針)', instrument:'Cello', role:'accomp', volume:0.52, pan:-0.14, reverb:0.14, score:[],
        notes:wardEach(r=>{ const m = r < 36 ? r + 12 : r; return [[0, 0.42, m, 0.9], [0.5, 0.42, m + 12, 0.56], [1, 0.42, m, 0.84], [1.5, 0.42, m + 12, 0.56], [2, 0.9, m, 0.94], [3.5, 0.42, m + 12, 0.6]]; }) },
      { id:'bell', name:'鐘(七時十三分)', instrument:'Bell', role:'accomp', volume:0.42, pan:0.4, reverb:0.7, score:[],
        notes:[[0, 'D5', 0.6], [14, 'A4', 0.46], [30, 'A4', 0.46], [32, 'D5', 0.5], [64, 'D5', 0.56], [96, 'D5', 0.58], [126, 'A4', 0.5]].map(([t, n, v])=>({ t, d:t === 126 ? 2 : 3, m:N(n), v })) },
      { id:'saw', name:'ヴィオラ(刻み・後の段)', instrument:'Viola', role:'accomp', volume:0.62, pan:-0.3, reverb:0.16, phase:2, score:[],
        notes:wardEach((r, a, b)=>Array.from({ length:16 }, (_, k)=>[k / 4, 0.22, [a, a, b, a][k % 4], k % 4 ? 0.48 : 0.7])) },
      { id:'drums', name:'太鼓(三度刻んで、あける)', instrument:'Drums', role:'accomp', volume:0.8, pan:0, reverb:0.12, score:[],
        notes:wardEach(()=>[[0, 0.4, 36, 0.95], [1, 0.4, 36, 0.84], [2, 0.4, 36, 0.98], [2, 0.4, 38, 0.6], [0.5, 0.4, 38, 0.2], [1.5, 0.4, 38, 0.2], [2.5, 0.4, 38, 0.2], [3.5, 0.4, 38, 0.3]]) },
      { id:'drums2', name:'太鼓(倍の秒針・後の段)', instrument:'Drums', role:'accomp', volume:1.1, pan:0.16, reverb:0.12, phase:2, score:[],
        notes:wardEach((r, a, b, bar)=>[[0.75, 0.2, 38, 0.3], [1.75, 0.2, 38, 0.3], [3, 0.3, 36, 0.5], [3.25, 0.2, 38, 0.34], [3.75, 0.2, 38, bar % 4 ? 0.36 : 0.56]]) }
    ],
    ambience:[ { kind:'wind', volume:0.3 }, { kind:'rumble', volume:0.3 } ]
  };

  const DEFS = [explore, battle, boss, manor, road, ship, tower, lord, mirrorSong, echo, warden];
  // 書き出しの drums トラックは score:[] と notes の両方を持つ(validateSong の長さの検算は score だけを見るので除く)
  return { DEFS, byId:id=>DEFS.find(d=>d.id === id) || null };
});
