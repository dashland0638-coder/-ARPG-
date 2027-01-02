#!/usr/bin/env node
/* Studio の試作曲を、ゲーム用のループ音源(MP3)に書き出す(MUSIC-AUDIO-REBUILD-001)。

   書き出しの考え方は render-bgm.mjs(MUSIC-BGM-TAVERN-001/002)と同じ:
     - ヘッドレスの Chromium で Studio の再生エンジン(studio/studio-player.js)を OfflineAudioContext に流して録る
     - 1 周 P より TAIL 秒長く録り、P より後ろ(余韻・残響)を頭に足し戻す(y[i] = x[i] + x[i + P])
       環境音のベッドは 0〜P で鳴らし、P の後は等パワーで消える(頭の等パワーのフェードインと重なって大きさが変わらない)
     - 前後に PRE / POST 秒の同じ音の続きを付け、ゲームは loopStart = PRE、loopEnd = PRE + P
     - P は 1/300 秒の整数倍(曲のテンポで保証。songs.js の冒頭)
   加えて、層ごと(旋律・伴奏・環境音)とトラックごとの大きさを別々に録って検算する(--stems):
     - 旋律が鳴っている区間で、旋律が伴奏に埋もれていない・環境音が旋律より十分小さい
     - 楽器ごとの聞こえの大きさ(StudioCore.INSTRUMENT_TRIM の決め方)

   使い方:
     node tools/music-composer/scripts/render-studio.mjs --out public/audio/bgm [--songs explore,battle,boss] [--mode sample] [--stems 1]
   出力: <out>/<game.name>.mp3(フェーズのある曲(戦闘・ボス)は <name>-p1.mp3 / <name>-p2.mp3)と
        tools/music-composer/exports/studio-bgm.json(ループ点・音量・検算)
   必要: Playwright の Chromium、ffmpeg(libmp3lame) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '..');
const ORIGIN = 'http://music-composer.local/';
const RATE = 44100, PRE = 1.0, POST = 1.0, TAIL = 6.0, PEAK_DBFS = -1.0, BITRATE = '128k';
/* ゲーム内の大きさの目安(BGM 音量 1.0 のとき、ゲームの gain を掛けた後の積分ラウドネス)。
   酒場は -14 LUFS × gain 0.5 = 約 -20 LUFS(DEC-012)。探索は環境音が主役なので一段小さく、戦闘は酒場と同じ、ボスは少し大きく */
const TARGET_LUFS = { explore:-24, battle:-20, boss:-19, manor:-24, road:-23, ship:-23, tower:-23, lord:-19, mirror:-19, echo:-20, warden:-19 };
const MIME = { '.html':'text/html', '.js':'text/javascript', '.mp3':'audio/mpeg', '.json':'application/json' };
const sha256 = f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function args(){
  const a = process.argv.slice(2), o = {};
  for(let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, '')] = a[i + 1];
  return { out:path.resolve(o.out || 'public/audio/bgm'), songs:String(o.songs || 'explore,battle,boss').split(','), mode:o.mode || 'sample',
           stems:o.stems !== '0', meta:path.resolve(o.meta || path.join(APP_DIR, 'exports/studio-bgm.json')),
           executablePath:o.chromium || process.env.CHROMIUM_PATH || undefined };
}

function writeWavFloat(file, chans, rate){
  const n = chans[0].length, nc = chans.length, bytes = n * nc * 4;
  const buf = Buffer.alloc(44 + bytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + bytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(nc, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * nc * 4, 28); buf.writeUInt16LE(nc * 4, 32); buf.writeUInt16LE(32, 34);
  buf.write('data', 36); buf.writeUInt32LE(bytes, 40);
  let o = 44;
  for(let i = 0; i < n; i++) for(let c = 0; c < nc; c++){ buf.writeFloatLE(chans[c][i], o); o += 4; }
  fs.writeFileSync(file, buf);
}

export async function openStudio(executablePath){
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const page = await browser.newPage();
  await page.route(ORIGIN + '**', route=>{
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '');
    const file = path.resolve(APP_DIR, rel);
    if(!file.startsWith(APP_DIR + path.sep) || !fs.existsSync(file)) return route.fulfill({ status:404, body:'' });
    return route.fulfill({ status:200, body:fs.readFileSync(file), contentType:MIME[path.extname(file)] || 'application/octet-stream' });
  });
  const errors = [];
  page.on('pageerror', e=>errors.push(String(e)));
  await page.goto(ORIGIN + 'studio/index.html');
  await page.waitForFunction(()=>window.StudioPlayer && window.__studio);
  return { browser, page, errors };
}

/* ページの中で 1 回録る。kind: 'mix' | 'layer:<name>' | 'track:<id>'。fold 済みの 1 周(と前後の続き)を base64 で返す */
async function take(page, songId, phase, mode, kind){
  return page.evaluate(async ({ songId, phase, mode, kind, RATE, PRE, POST, TAIL })=>{
    const Core = window.StudioCore;
    window.SampleEngine.configure({ baseUrl:'../samples/' });
    const song = Core.buildSong(window.StudioSongs.byId(songId));
    const opts = { mode, phase, rate:RATE, tail:TAIL, seed:20261209 };
    if(kind.startsWith('layer:')){
      const l = kind.slice(6);
      opts.mix = { melody:0, accomp:0, ambience:0, [l]:Core.DEFAULT_MIX[l] };
      opts.guard = false; opts.noCompressor = true;
    } else if(kind.startsWith('track:')){
      opts.trackState = { volume:{}, mute:{}, solo:{ [kind.slice(6)]:true } };
      opts.mix = { melody:1, accomp:1, ambience:1 }; opts.guard = false; opts.noCompressor = true;
    }
    const r = await window.StudioPlayer.renderOffline(song, opts);
    const N = Math.round(r.period * RATE), T = Math.round(TAIL * RATE);
    let tailEnd = 0;
    const ch = r.channels.map(x=>{
      const y = x.slice(0, N);
      for(let i = 0; i < T && N + i < x.length; i++) y[i] += x[N + i];
      for(let i = x.length - Math.round(.05 * RATE); i < x.length; i++) tailEnd = Math.max(tailEnd, Math.abs(x[i]));
      const pre = Math.round(PRE * RATE), post = Math.round(POST * RATE), out = new Float32Array(pre + N + post);
      out.set(y.subarray(N - pre), 0); out.set(y, pre); out.set(y.subarray(0, post), pre + N);
      return out;
    });
    const enc = f=>{ const u = new Uint8Array(f.buffer); let s = ''; for(let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    // 旋律の音がある区間(拍)。層の比較はこの区間だけで行う
    const spb = Core.beatSec(song), melodyWin = [];
    for(const t of Core.activeTracks(song, phase)) if(t.role === 'melody') for(const n of t.notes) melodyWin.push([n.t * spb, (n.t + n.d) * spb]);
    return { period:r.period, N, stats:r.stats, tailEnd, melodyWin, title:song.title, bpm:song.bpm, bars:song.bars, ch:ch.map(enc),
             game:song.game, tracks:song.tracks.map(t=>({ id:t.id, instrument:t.instrument, role:t.role, phase:t.phase })), ambience:song.ambience.map(a=>a.id) };
  }, { songId, phase, mode, kind, RATE, PRE, POST, TAIL });
}
const decode = s=>{ const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

function rmsOf(chans, from, to){
  let s = 0, n = 0;
  for(const c of chans) for(let i = Math.max(0, from); i < Math.min(c.length, to); i++){ s += c[i] * c[i]; n++; }
  return Math.sqrt(s / Math.max(1, n));
}
const db = x=>+(20 * Math.log10(Math.max(1e-9, x))).toFixed(2);

function analyse(chans, periodSamples, pre){
  const n = chans[0].length;
  let peak = 0;
  for(const c of chans) for(let i = 0; i < n; i++){ const v = Math.abs(c[i]); if(v > peak) peak = v; }
  let diff = 0;
  for(const c of chans) for(let i = 0; i < n - periodSamples; i++) diff = Math.max(diff, Math.abs(c[i] - c[i + periodSamples]));
  const L = pre + periodSamples, S = pre;
  let step = 0;
  for(const c of chans) step = Math.max(step, Math.abs(c[L - 1] - c[S - 1]), Math.abs(c[L] - c[S]));
  // 0.5 秒ごとの大きさ。途切れ(曲の中央値より -24 dB 以下に落ちる区間)を数える
  const win = Math.round(0.5 * RATE), levels = [];
  for(let i = S; i + win <= L; i += win) levels.push(rmsOf(chans, i, i + win));
  const sorted = [...levels].sort((a, b)=>a - b), median = sorted[Math.floor(sorted.length / 2)] || 1e-9;
  const dropouts = levels.filter(v=>v < median * Math.pow(10, -24 / 20)).length;
  return { peak, rms:rmsOf(chans, S, L), periodicityMaxDiff:diff, seamStep:step, windowMedianDb:db(median), dropouts };
}

/* ffmpeg の ebur128 で積分ラウドネス(I, LUFS)を測る */
function measureLufs(mp3){
  let text = '';
  try{ text = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${mp3}" -filter_complex ebur128 -f null - 2>&1`], { encoding:'utf8' }); }
  catch(e){ text = String(e.stdout || ''); }
  const m = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(text);
  return m ? Number(m[1]) : null;
}

async function main(){
  const opt = args();
  fs.mkdirSync(opt.out, { recursive:true });
  const { browser, page, errors } = await openStudio(opt.executablePath);
  const pre = Math.round(PRE * RATE);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'render-studio-'));
  const meta = { source:{ engine:'tools/music-composer/studio/studio-player.js', mode:opt.mode, renderer:`Chromium ${browser.version()} OfflineAudioContext`,
                          encoder:`ffmpeg libmp3lame ${BITRATE} CBR`, studioSha256:{} }, songs:[] };
  for(const f of ['studio/studio-core.js', 'studio/songs.js', 'studio/studio-player.js']) meta.source.studioSha256[f] = sha256(path.join(APP_DIR, f));
  try{
    for(const songId of opt.songs){
      const first = await take(page, songId, 1, opt.mode, 'mix');
      const phases = first.tracks.some(t=>t.phase === 2) ? [1, 2] : [1];
      const takes = [{ phase:1, r:first }];
      for(const ph of phases.slice(1)) takes.push({ phase:ph, r:await take(page, songId, ph, opt.mode, 'mix') });
      // 全フェーズに同じ倍率(いちばん大きいフェーズのピークを -1 dBFS)。フェーズで楽器が増えるほど大きくなる聞こえ方を保つ
      const decoded = takes.map(t=>({ ...t, chans:t.r.ch.map(decode) }));
      const peak = Math.max(...decoded.map(t=>analyse(t.chans, t.r.N, pre).peak));
      const gain = Math.pow(10, PEAK_DBFS / 20) / peak;
      const files = [];
      for(const t of decoded){
        if(t.r.tailEnd > 1e-3) throw new Error(`${songId} P${t.phase}: TAIL の終わりで余韻が消えていない(${t.r.tailEnd})`);
        if(opt.mode === 'sample' && t.r.stats.synth > 0) throw new Error(`${songId} P${t.phase}: サンプルが読めず合成音で鳴った音がある(${t.r.stats.synth})`);
        for(const c of t.chans) for(let j = 0; j < c.length; j++) c[j] *= gain;
        const name = phases.length > 1 ? `${first.game.name}-p${t.phase}` : first.game.name;
        const wav = path.join(tmp, `${name}.wav`), mp3 = path.join(opt.out, `${name}.mp3`);
        writeWavFloat(wav, t.chans, RATE);
        execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', BITRATE,
                                '-ar', String(RATE), '-write_xing', '1', '-map_metadata', '-1', '-fflags', '+bitexact', mp3]);
        const lufs = measureLufs(mp3);
        files.push({ phase:t.phase, file:`${name}.mp3`, bytes:fs.statSync(mp3).size, sha256:sha256(mp3), duration:+(t.chans[0].length / RATE).toFixed(6),
                     lufs, check:{ ...analyse(t.chans, t.r.N, pre), tailEnd:t.r.tailEnd, sample:t.r.stats.sample, synth:t.r.stats.synth } });
      }
      // ゲームの gain: 一番大きいフェーズ(P1 しか無ければ P1)のラウドネスを目安に合わせる。全フェーズに同じ値
      const ref = Math.max(...files.map(f=>f.lufs ?? -99));
      const gameGain = +Math.min(1, Math.pow(10, (TARGET_LUFS[songId] - ref) / 20)).toFixed(3);
      const entry = { id:songId, title:first.title, bpm:first.bpm, bars:first.bars, game:first.game,
        loop:{ start:PRE, end:+(PRE + first.N / RATE).toFixed(6), period:+(first.N / RATE).toFixed(6), periodSamples:first.N, rate:RATE },
        gainDb:+(20 * Math.log10(gain)).toFixed(2), targetLufs:TARGET_LUFS[songId], gameGain, files };
      // 層・トラックの検算(合成と同じ経路で、層だけ / トラックだけを録る)
      if(opt.stems){
        const S = pre, L = pre + first.N;
        const win = first.melodyWin.map(([a, b])=>[S + Math.round(a * RATE), S + Math.round(b * RATE)]);
        const inMelody = chans=>{ let s = 0, n = 0; for(const [a, b] of win) for(const c of chans) for(let i = a; i < b; i++){ s += c[i] * c[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
        const layers = {};
        for(const l of ['melody', 'accomp', 'ambience']){
          const r = await take(page, songId, phases[phases.length - 1], opt.mode, 'layer:' + l);
          const ch = r.ch.map(decode);
          layers[l] = { rmsDb:db(rmsOf(ch, S, L)), inMelodyDb:db(inMelody(ch)) };
        }
        const tracks = {};
        for(const t of first.tracks){
          const r = await take(page, songId, Math.max(t.phase, 1), opt.mode, 'track:' + t.id);
          const ch = r.ch.map(decode);
          // 鳴っている区間だけの大きさ(休符の多い旋律も公平に比べる)
          const w = Math.round(0.25 * RATE); const lv = [];
          for(let i = S; i + w <= L; i += w){ const v = rmsOf(ch, i, i + w); if(v > 1e-4) lv.push(v); }
          const act = lv.length ? Math.sqrt(lv.reduce((s, v)=>s + v * v, 0) / lv.length) : 0;
          tracks[t.id] = { instrument:t.instrument, role:t.role, activeRmsDb:db(act) };
        }
        entry.stems = { layers, tracks,
          melodyOverAccompDb:+(layers.melody.inMelodyDb - layers.accomp.inMelodyDb).toFixed(2),
          melodyOverAmbienceDb:+(layers.melody.inMelodyDb - layers.ambience.inMelodyDb).toFixed(2) };
      }
      meta.songs.push(entry);
      console.log(JSON.stringify({ id:songId, loop:entry.loop, gameGain, files:files.map(f=>({ file:f.file, lufs:f.lufs, peak:+f.check.peak.toFixed(3), dropouts:f.check.dropouts, seam:+f.check.seamStep.toFixed(4) })), stems:entry.stems && { m_acc:entry.stems.melodyOverAccompDb, m_amb:entry.stems.melodyOverAmbienceDb } }));
    }
    if(errors.length) throw new Error('Studio でエラー: ' + errors.join(' / '));
  }finally{
    fs.rmSync(tmp, { recursive:true, force:true });
    await browser.close();
  }
  fs.mkdirSync(path.dirname(opt.meta), { recursive:true });
  fs.writeFileSync(opt.meta, JSON.stringify(meta, null, 2) + '\n');
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  main().catch(e=>{ console.error(e && e.stack || e); process.exit(1); });
}
