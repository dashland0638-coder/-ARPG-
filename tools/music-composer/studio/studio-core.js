/* MUSIC-AUDIO-REBUILD-001: BGM Composer Studio のコア(純粋関数。ブラウザと Node の両方で使う)

   旧アプリ(ARPG_Music_AI_Composer_v5_*.html)は自然言語から曲を自動生成する作りで、
   過去の試作で次の問題が出ていた。Studio はその反省から「人が書いた譜面」を中心に置く。
     - 旋律が画面に表示されない        → 譜面は楽器ごとのトラックで持ち、各トラックが role(旋律/伴奏/環境音)を持つ。
                                           タイムラインは旋律を別の色・太さで描く
     - 環境音が旋律より大きくなりすぎる → 3 つの層(旋律・伴奏・環境音)を独立したバスで持ち、
                                           バランスガードで環境音を旋律より AMBIENCE_MAX_RATIO 以下に保つ
     - 旋律が電子音的                  → 旋律は手で書いた旋法の譜面。音色は CC0 サンプル(既存 sample-engine.js)
                                           と、電子音に聞こえにくい合成(撥弦は Karplus-Strong、管弦はゆるい立ち上がりとビブラート)
     - 楽器間の音量バランスが悪い      → INSTRUMENT_TRIM で楽器ごとの聞こえの大きさを揃え、同じスライダー値で同じくらいに聞こえる

   譜面の書き方(parseLine):
     "D5:2 E5:1 F#5:1 | A5:4"   音名:長さ(拍)。| は小節線(長さの検算に使う)
     "r:2"                       休符
     "[D3,A3]:4"                 和音
     "A4:1@0.6"                  強さ(0〜1、既定 0.8) */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  root.StudioCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function(){
  'use strict';

  const LAYERS = ['melody', 'accomp', 'ambience'];
  const LAYER_LABEL = { melody:'旋律', accomp:'伴奏', ambience:'環境音' };
  /* 層の既定の音量。旋律が一番前、伴奏は一段下、環境音は空気として下に敷く */
  const DEFAULT_MIX = { melody:1.0, accomp:0.72, ambience:0.32 };
  /* バランスガード: 環境音の層は旋律の層の 0.5 倍(-6 dB)を超えない。伴奏の層は旋律の層の 1.0 倍まで */
  const AMBIENCE_MAX_RATIO = 0.5;
  const ACCOMP_MAX_RATIO = 1.0;

  /* 楽器ごとの聞こえの大きさの補正(同じスライダー値・同じ強さで同じくらいに聞こえるように)。
     render-studio.mjs の stems(トラックだけを録った音の、鳴っている区間の RMS)で決めた。
     収録音の正規化の違いで、ナイロン弦(Guitar)は約 -14 dB、ハープは約 -8 dB 小さく、低音(Bass)は約 +3 dB 大きかった
     (過去の試作の「楽器間の音量バランスが悪い」の原因の一つ)。補正後は曲の中の音量はトラックの volume だけで決まる。
     鐘は曲の中で控えめに置くので、楽器としての補正は他と揃えたうえでトラックの volume を小さくする */
  const INSTRUMENT_TRIM = {
    Flute:1.0, Viola:1.0, Cello:1.1, Bass:0.72, Harp:2.3, Guitar:4.6, Bell:2.4, Drums:1.4, Piano:0.8
  };
  /* 楽器の音域(midi)。この外の音は validateSong が警告する */
  const INSTRUMENT_RANGE = {
    Flute:[60, 96], Viola:[48, 86], Cello:[34, 77], Bass:[28, 59], Harp:[38, 98], Guitar:[36, 84],
    Bell:[60, 96], Drums:[36, 38], Piano:[21, 108]
  };
  const INSTRUMENT_LABEL = {
    Flute:'フルート', Viola:'ヴィオラ', Cello:'チェロ', Bass:'コントラバス', Harp:'ハープ', Guitar:'リュート(ナイロン弦)',
    Bell:'鐘', Drums:'フレームドラム', Piano:'ピアノ'
  };
  const AMBIENCE_LABEL = { wind:'風', leaves:'木の葉', birds:'遠くの鳥', water:'せせらぎ', rumble:'地鳴り' };

  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const STEP = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };

  function noteToMidi(name){
    const m = /^([A-Ga-g])(#|b)?(-?\d)$/.exec(String(name).trim());
    if(!m) return null;
    let n = STEP[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return (Number(m[3]) + 1) * 12 + n;
  }
  function midiToName(midi, flats){
    if(!Number.isFinite(midi)) return '';
    const names = flats ? FLAT_NAMES : NAMES;
    return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  /* 1 行の譜面を音のリストにする。小節線 | ごとの拍数を bars に返す(検算用) */
  function parseLine(text, opts){
    const o = opts || {};
    const notes = [], bars = [], errors = [];
    let t = o.start || 0, barStart = t;
    const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
    for(const tok of tokens){
      if(tok === '|'){ bars.push(+(t - barStart).toFixed(6)); barStart = t; continue; }
      const m = /^(\[[^\]]+\]|[A-Ga-g](?:#|b)?-?\d|r):(\d*\.?\d+)(?:@(\d*\.?\d+))?$/.exec(tok);
      if(!m){ errors.push(tok); continue; }
      const d = Number(m[2]), v = m[3] != null ? Number(m[3]) : (o.vel != null ? o.vel : 0.8);
      if(m[1] !== 'r'){
        const names = m[1].startsWith('[') ? m[1].slice(1, -1).split(',') : [m[1]];
        for(const nm of names){
          const midi = noteToMidi(nm);
          if(midi == null){ errors.push(tok); continue; }
          notes.push({ t, d, m:midi, v });
        }
      }
      t += d;
    }
    if(t > barStart) bars.push(+(t - barStart).toFixed(6));
    return { notes, bars, length:t - (o.start || 0), errors };
  }

  /* 曲の定義(songs.js)を、編集できる正規化した形にする */
  function buildSong(def){
    const bpb = def.beatsPerBar || 4;
    const song = {
      id:def.id, title:def.title, subtitle:def.subtitle || '', scene:def.scene || '', bpm:def.bpm, beatsPerBar:bpb,
      bars:def.bars, key:def.key || '', mood:def.mood || '', sections:(def.sections || []).map(s=>({ ...s })),
      phases:def.phases || 1, game:def.game ? { ...def.game } : null,
      tracks:[], ambience:[], errors:[]
    };
    for(const tr of def.tracks || []){
      const notes = [];
      const lines = Array.isArray(tr.score) ? tr.score : [tr.score];
      let t = 0;
      for(const line of lines){
        if(line && typeof line === 'object' && !Array.isArray(line)){ t = (line.at || 0); continue; }
        const p = parseLine(line, { start:t, vel:tr.vel });
        p.notes.forEach(n=>notes.push(n));
        p.errors.forEach(e=>song.errors.push(`${tr.id}: ${e}`));
        t += p.length;
      }
      if(Array.isArray(tr.notes)) tr.notes.forEach(n=>notes.push({ ...n }));
      notes.sort((a, b)=>a.t - b.t || a.m - b.m);
      song.tracks.push({
        id:tr.id, name:tr.name || INSTRUMENT_LABEL[tr.instrument] || tr.instrument, instrument:tr.instrument,
        role:tr.role, volume:tr.volume != null ? tr.volume : 0.8, pan:tr.pan || 0, reverb:tr.reverb != null ? tr.reverb : 0.25,
        phase:tr.phase || 1, mono:!!tr.mono, notes
      });
    }
    for(const a of def.ambience || []){
      song.ambience.push({ id:a.id || a.kind, kind:a.kind, name:a.name || AMBIENCE_LABEL[a.kind] || a.kind,
        volume:a.volume != null ? a.volume : 0.6, density:a.density != null ? a.density : 1, phase:a.phase || 1 });
    }
    return song;
  }

  function totalBeats(song){ return song.bars * song.beatsPerBar; }
  function beatSec(song){ return 60 / song.bpm; }
  function durationSec(song){ return totalBeats(song) * beatSec(song); }

  /* 層のバス音量。guard が真なら、環境音は旋律の AMBIENCE_MAX_RATIO 倍、伴奏は ACCOMP_MAX_RATIO 倍までに抑える */
  function busGains(mix, opts){
    const m = { ...DEFAULT_MIX, ...(mix || {}) };
    const guard = !opts || opts.guard !== false;
    const out = { melody:clamp(m.melody, 0, 1.5), accomp:clamp(m.accomp, 0, 1.5), ambience:clamp(m.ambience, 0, 1.5), limited:{} };
    if(guard){
      const amax = out.melody * AMBIENCE_MAX_RATIO, cmax = out.melody * ACCOMP_MAX_RATIO;
      if(out.ambience > amax){ out.ambience = amax; out.limited.ambience = true; }
      if(out.accomp > cmax){ out.accomp = cmax; out.limited.accomp = true; }
    }
    return out;
  }

  /* トラックの実効音量(ソロ・ミュート・楽器補正込み)。ソロが 1 つでもあれば、ソロ以外は 0 */
  function trackGain(track, state){
    const st = state || {};
    const solo = st.solo || {}, mute = st.mute || {};
    const anySolo = Object.keys(solo).some(k=>solo[k]);
    if(mute[track.id]) return 0;
    if(anySolo && !solo[track.id]) return 0;
    const vol = st.volume && st.volume[track.id] != null ? st.volume[track.id] : track.volume;
    return clamp(vol, 0, 1.5) * (track.instrument ? (INSTRUMENT_TRIM[track.instrument] || 1) : 1);
  }

  /* フェーズに含まれるトラック・環境音 */
  function activeTracks(song, phase){ return song.tracks.filter(t=>(t.phase || 1) <= (phase || 1)); }
  function activeAmbience(song, phase){ return song.ambience.filter(a=>(a.phase || 1) <= (phase || 1)); }

  /* [from, to) 拍の音(ループ再生のスケジューラ用)。{track, note} の列 */
  function eventsInRange(song, from, to, phase){
    const out = [];
    for(const tr of activeTracks(song, phase)){
      for(const n of tr.notes) if(n.t >= from && n.t < to) out.push({ track:tr, note:n });
    }
    return out.sort((a, b)=>a.note.t - b.note.t);
  }

  /* 譜面の強さ(0〜1)→ sample-engine の level。profile.refLevel を 1.0 として、強さ 1 で一番明るい音色 */
  function noteLevel(refLevel, vel){ return (refLevel || 0.1) * clamp(vel == null ? 0.8 : vel, 0, 1.2); }

  /* 検算: 小節の長さ・音域・トラックの長さ。問題の文字列の配列を返す(空なら OK) */
  function validateSong(def){
    const problems = [];
    const bpb = def.beatsPerBar || 4, total = def.bars * bpb;
    for(const tr of def.tracks || []){
      const lines = Array.isArray(tr.score) ? tr.score : [tr.score];
      if(!lines.length && Array.isArray(tr.notes)){   // 音のリストだけで書いたトラック(太鼓・鐘)
        for(const n of tr.notes) if(n.t < 0 || n.t + n.d > total + 1e-6) problems.push(`${tr.id}: 曲の外の音 ${n.t}`);
        continue;
      }
      let len = 0;
      for(const line of lines){
        if(line && typeof line === 'object'){ len = line.at || 0; continue; }
        const p = parseLine(line, { start:len });
        p.errors.forEach(e=>problems.push(`${tr.id}: 読めない記号 ${e}`));
        // 小節線 | を書いた行だけ、小節ごとの拍数を確かめる(長い音の行は小節線を書かない)
        if(String(line).includes('|')) p.bars.forEach((b, i)=>{ if(Math.abs(b - bpb) > 1e-6) problems.push(`${tr.id}: ${i + 1} 番目の小節が ${b} 拍`); });
        len += p.length;
      }
      if(Math.abs(len - total) > 1e-6) problems.push(`${tr.id}: 長さ ${len} 拍(曲は ${total} 拍)`);
      const range = INSTRUMENT_RANGE[tr.instrument];
      if(range){
        for(const line of lines){
          if(typeof line !== 'string') continue;
          for(const n of parseLine(line).notes) if(n.m < range[0] || n.m > range[1]) problems.push(`${tr.id}: 音域外 ${midiToName(n.m)}`);
        }
      }
    }
    return problems;
  }

  /* 編集の操作(UI)。どれも曲を直接書き換え、変えた音を返す */
  function transposeNote(note, semis){ note.m = clamp(note.m + semis, 21, 108); return note; }
  function resizeNote(note, delta, song){
    const max = totalBeats(song) - note.t;
    note.d = clamp(+(note.d + delta).toFixed(4), 0.25, max);
    return note;
  }
  function moveNote(note, delta, song){ note.t = clamp(+(note.t + delta).toFixed(4), 0, totalBeats(song) - note.d); return note; }
  function deleteNote(track, note){ const i = track.notes.indexOf(note); if(i >= 0) track.notes.splice(i, 1); return note; }
  function addNote(track, note){
    track.notes.push(note);
    track.notes.sort((a, b)=>a.t - b.t || a.m - b.m);
    return note;
  }

  /* 編集した曲の書き出し / 読み込み(JSON)。音は [拍, 長さ, midi, 強さ] の短い形 */
  function exportSong(song, mixState){
    return {
      format:'arpg-studio-song', version:1, id:song.id, title:song.title, bpm:song.bpm, beatsPerBar:song.beatsPerBar, bars:song.bars,
      key:song.key, mix:mixState || null,
      tracks:song.tracks.map(t=>({ id:t.id, instrument:t.instrument, role:t.role, volume:t.volume, pan:t.pan, reverb:t.reverb, phase:t.phase,
        notes:t.notes.map(n=>[n.t, n.d, n.m, +n.v.toFixed(3)]) })),
      ambience:song.ambience.map(a=>({ id:a.id, kind:a.kind, volume:a.volume, density:a.density, phase:a.phase }))
    };
  }
  function importSong(json, base){
    if(!json || json.format !== 'arpg-studio-song') throw new Error('Studio の曲データではありません');
    const song = JSON.parse(JSON.stringify(base));
    song.bpm = json.bpm || song.bpm;
    for(const jt of json.tracks || []){
      const t = song.tracks.find(x=>x.id === jt.id);
      if(!t) continue;
      Object.assign(t, { volume:jt.volume, pan:jt.pan, reverb:jt.reverb });
      t.notes = (jt.notes || []).map(([tt, d, m, v])=>({ t:tt, d, m, v }));
    }
    for(const ja of json.ambience || []){
      const a = song.ambience.find(x=>x.id === ja.id);
      if(a) Object.assign(a, { volume:ja.volume, density:ja.density });
    }
    return song;
  }

  /* 決まった種の乱数(書き出しを毎回同じにする・ループの各周で同じ環境音にする) */
  function rng(seed){
    let a = (seed >>> 0) || 1;
    return function(){
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashStr(s){ let h = 2166136261; for(const c of String(s)){ h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* 環境音の単発イベント(鳥・木の葉)。小節ごとに種を決めるので、何周しても同じ小節で同じ音になる */
  function ambienceEvents(song, amb, bar){
    const r = rng(hashStr(song.id + ':' + amb.id + ':' + bar));
    const bpb = song.beatsPerBar, out = [];
    if(amb.kind === 'birds'){
      // 4 小節に 1 回程度。旋律の邪魔をしないよう、遠く小さく
      if(r() < 0.28 * amb.density) out.push({ t:bar * bpb + r() * bpb, pitch:2300 + r() * 900, count:1 + Math.floor(r() * 2), pan:(r() - 0.5) * 1.4 });
    } else if(amb.kind === 'leaves'){
      if(r() < 0.5 * amb.density) out.push({ t:bar * bpb + r() * bpb, len:0.8 + r() * 1.2, pan:(r() - 0.5) * 1.6 });
    } else if(amb.kind === 'water'){
      if(r() < 0.6 * amb.density) out.push({ t:bar * bpb + r() * bpb, pitch:900 + r() * 700, pan:(r() - 0.5) * 1.0 });
    }
    return out;
  }

  /* 層ごとの RMS(書き出しの検算・UI の表示)。samples: Float32Array */
  function rms(samples){
    let s = 0;
    for(let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
    return Math.sqrt(s / Math.max(1, samples.length));
  }
  function db(x){ return 20 * Math.log10(Math.max(1e-9, x)); }

  function clamp(x, a, b){ return Math.max(a, Math.min(b, Number(x) || 0)); }

  return {
    LAYERS, LAYER_LABEL, DEFAULT_MIX, AMBIENCE_MAX_RATIO, ACCOMP_MAX_RATIO, INSTRUMENT_TRIM, INSTRUMENT_RANGE, INSTRUMENT_LABEL, AMBIENCE_LABEL,
    noteToMidi, midiToName, parseLine, buildSong, totalBeats, beatSec, durationSec, busGains, trackGain,
    activeTracks, activeAmbience, eventsInRange, noteLevel, validateSong,
    transposeNote, resizeNote, moveNote, deleteNote, addNote, exportSong, importSong,
    rng, hashStr, ambienceEvents, rms, db, clamp
  };
});
