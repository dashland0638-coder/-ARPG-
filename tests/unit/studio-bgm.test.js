/* MUSIC-AUDIO-REBUILD-001: Studio の試作曲をゲームの BGM として書き出した音源(public/audio/bgm/)。
   書き出し: tools/music-composer/scripts/render-studio.mjs、記録: tools/music-composer/exports/studio-bgm.json
     ・7 曲(探索 explore-dusk・explore-manor・explore-road・explore-ship・explore-tower / 通常戦闘 battle-p1・p2 / ボス boss-p1・p2)があり、44.1kHz ステレオ 128kbps の MP3
     ・長さ = 前 1 秒 + ループ 1 周 + 後 1 秒。ループの長さは 1/300 秒の倍数(44.1k / 48k のどちらでも整数サンプル)
     ・ゲームのループ点と音量(asset-manifest.js)が書き出しの記録と一致する。ボスの 2 つのフェーズは同じループ点・同じ音量
     ・旋律は伴奏より 3 dB 以上、環境音より 6 dB 以上大きい(過去の「環境音が旋律より大きい」の再発防止)
     ・継ぎ目の段差・音の欠落・合成音への置き換わりが無い(サンプル音源で書き出す) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { BGM_TRACKS, BGM_TRACK_OPTIONS, BGM_CUES, BGM_CUE_OPTIONS } from '../../src/audio/asset-manifest.js';
import { BOSS_CUES } from '../../src/core/music-state.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/music-composer/exports/studio-bgm.json'), 'utf8'));
const song = id=>meta.songs.find(s=>s.id === id);

// 最初の MPEG フレームのヘッダー(ID3 を飛ばす)
function mp3Header(buf){
  let i = 0;
  if(buf.toString('latin1', 0, 3) === 'ID3') i = 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9]);
  for(; i < buf.length - 4; i++){
    if(buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0){
      const version = (buf[i + 1] >> 3) & 3, layer = (buf[i + 1] >> 1) & 3;
      const br = (buf[i + 2] >> 4) & 15, sr = (buf[i + 2] >> 2) & 3, mode = (buf[i + 3] >> 6) & 3;
      if(version !== 3 || layer !== 1) continue;   // MPEG-1 Layer III
      return { bitrate:[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][br], rate:[44100, 48000, 32000][sr], stereo:mode !== 3 };
    }
  }
  return null;
}

test('11 曲の音源: 44.1kHz ステレオ 128kbps、長さは前後 1 秒 + ループ 1 周', () => {
  assert.deepEqual(meta.songs.map(s=>s.id), ['explore', 'battle', 'boss', 'manor', 'road', 'ship', 'tower', 'lord', 'echo', 'mirror', 'warden']);
  assert.equal(meta.source.mode, 'sample');
  for(const s of meta.songs){
    // 秒の記録は 6 桁に丸めてある(53.333333 秒など)ので、倍数かどうかは標本の数で見る(44100 / 300 = 147)
    assert.equal(s.loop.periodSamples % 147, 0, `${s.id}: 1/300 秒の倍数`);
    assert.ok(Math.abs(s.loop.periodSamples / s.loop.rate - s.loop.period) < 1e-6);
    assert.equal(s.loop.start, 1);
    assert.ok(Math.abs(s.loop.end - s.loop.start - s.loop.period) < 1e-9);
    for(const f of s.files){
      const file = path.join(ROOT, 'public/audio/bgm', f.file);
      const buf = fs.readFileSync(file);
      assert.equal(buf.length, f.bytes, f.file);
      assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), f.sha256, `${f.file}: 記録と同じ音源`);
      assert.deepEqual(mp3Header(buf), { bitrate:128, rate:44100, stereo:true }, f.file);
      assert.equal(f.duration, s.loop.period + 2, f.file);
      assert.ok(Math.abs(buf.length * 8 / 128000 - f.duration) < 0.2, `${f.file}: CBR の長さ`);
    }
  }
});

test('ゲームのループ点と音量は書き出しの記録どおり。ボスの 2 フェーズは同じループ', () => {
  const ex = song('explore'), ba = song('battle'), bo = song('boss');
  assert.equal(BGM_TRACKS.duskvillage, '/audio/bgm/explore-dusk.mp3');
  assert.deepEqual(BGM_TRACK_OPTIONS.duskvillage, { loopStart:ex.loop.start, loopEnd:ex.loop.end, gain:ex.gameGain });
  const ma = song('manor');
  assert.equal(BGM_TRACKS.mansion, '/audio/bgm/explore-manor.mp3');
  assert.deepEqual(BGM_TRACK_OPTIONS.mansion, { loopStart:ma.loop.start, loopEnd:ma.loop.end, gain:ma.gameGain });
  assert.equal(ma.targetLufs, ex.targetLufs, '探索曲どうしは同じ大きさ');
  const ro = song('road');
  assert.equal(BGM_TRACKS.road2, '/audio/bgm/explore-road.mp3');
  assert.deepEqual(BGM_TRACK_OPTIONS.road2, { loopStart:ro.loop.start, loopEnd:ro.loop.end, gain:ro.gameGain });
  assert.ok(Math.abs(ro.targetLufs - ex.targetLufs) <= 1, '道は屋外の足音の分だけ、1 dB まで大きくてよい');
  const sp = song('ship');
  assert.equal(BGM_TRACKS.ghostship, '/audio/bgm/explore-ship.mp3');
  assert.deepEqual(BGM_TRACK_OPTIONS.ghostship, { loopStart:sp.loop.start, loopEnd:sp.loop.end, gain:sp.gameGain });
  assert.ok(Math.abs(sp.targetLufs - ex.targetLufs) <= 1);
  const tw = song('tower');
  assert.equal(BGM_TRACKS.clocktower, '/audio/bgm/explore-tower.mp3');
  assert.deepEqual(BGM_TRACK_OPTIONS.clocktower, { loopStart:tw.loop.start, loopEnd:tw.loop.end, gain:tw.gameGain });
  assert.ok(Math.abs(tw.targetLufs - ex.targetLufs) <= 1);
  assert.equal(BGM_CUES.battle.url, '/audio/bgm/battle-p1.mp3');
  assert.deepEqual(BGM_CUES.battle.variants, { p1:'/audio/bgm/battle-p1.mp3', p2:'/audio/bgm/battle-p2.mp3' });
  assert.deepEqual(ba.files.map(f=>f.phase), [1, 2]);
  assert.deepEqual(BGM_CUE_OPTIONS.battle, { loopStart:ba.loop.start, loopEnd:ba.loop.end, gain:ba.gameGain });
  assert.deepEqual(BGM_CUES.boss.variants, { p1:'/audio/bgm/boss-p1.mp3', p2:'/audio/bgm/boss-p2.mp3' });
  assert.deepEqual(BGM_CUE_OPTIONS.boss, { loopStart:bo.loop.start, loopEnd:bo.loop.end, gain:bo.gameGain });
  assert.deepEqual(bo.files.map(f=>f.phase), [1, 2]);
  const lo = song('lord');
  assert.deepEqual(BGM_CUES['boss-lord'].variants, { p1:'/audio/bgm/boss-lord-p1.mp3', p2:'/audio/bgm/boss-lord-p2.mp3' });
  assert.deepEqual(BGM_CUE_OPTIONS['boss-lord'], { loopStart:lo.loop.start, loopEnd:lo.loop.end, gain:lo.gameGain });
  assert.equal(lo.targetLufs, bo.targetLufs, 'ボスどうしは同じ大きさ');
  const ec = song('echo');
  assert.deepEqual(BGM_CUES['boss-echo'].variants, { p1:'/audio/bgm/boss-echo-p1.mp3', p2:'/audio/bgm/boss-echo-p2.mp3' });
  assert.deepEqual(BGM_CUE_OPTIONS['boss-echo'], { loopStart:ec.loop.start, loopEnd:ec.loop.end, gain:ec.gameGain });
  assert.ok(Math.abs(ec.targetLufs - bo.targetLufs) <= 1);
  const ca = song('mirror');
  assert.deepEqual(BGM_CUES['boss-captain'].variants, { p1:'/audio/bgm/boss-captain-p1.mp3', p2:'/audio/bgm/boss-captain-p2.mp3' });
  assert.deepEqual(BGM_CUE_OPTIONS['boss-captain'], { loopStart:ca.loop.start, loopEnd:ca.loop.end, gain:ca.gameGain });
  assert.equal(ca.targetLufs, bo.targetLufs);
  const wa = song('warden');
  assert.deepEqual(BGM_CUES['boss-warden'].variants, { p1:'/audio/bgm/boss-warden-p1.mp3', p2:'/audio/bgm/boss-warden-p2.mp3' });
  assert.deepEqual(BGM_CUE_OPTIONS['boss-warden'], { loopStart:wa.loop.start, loopEnd:wa.loop.end, gain:wa.gameGain });
  assert.equal(wa.targetLufs, bo.targetLufs);
  for(const c of Object.values(BOSS_CUES)) assert.ok(BGM_CUES[c] && BGM_CUE_OPTIONS[c], `${c}: 登録がある`);
  // 場面ごとの音量の目安: 探索は静かに、戦闘・ボスは前へ(目標の LUFS へ音量で合わせる)
  for(const s of meta.songs){
    const loud = Math.max(...s.files.map(f=>f.lufs)) + 20 * Math.log10(s.gameGain);
    assert.ok(loud <= s.targetLufs + 1.0, `${s.id}: ${loud.toFixed(1)} LUFS ≤ 目標 ${s.targetLufs} + 1`);
  }
  assert.ok(ex.targetLufs < ba.targetLufs && ba.targetLufs <= bo.targetLufs);
});

test('旋律が聞こえる: 伴奏より +3 dB、環境音より +6 dB。継ぎ目・欠落・合成音への置き換わりなし', () => {
  for(const s of meta.songs){
    assert.ok(s.stems.melodyOverAccompDb >= 3, `${s.id}: 旋律/伴奏 ${s.stems.melodyOverAccompDb} dB`);
    if(s.stems.layers.ambience.rmsDb > -120) assert.ok(s.stems.melodyOverAmbienceDb >= 6, `${s.id}: 旋律/環境音 ${s.stems.melodyOverAmbienceDb} dB`);
    for(const f of s.files){
      assert.equal(f.check.seamStep, 0, `${f.file}: 継ぎ目`);
      assert.equal(f.check.periodicityMaxDiff, 0, `${f.file}: 1 周で同じ波形`);
      assert.equal(f.check.dropouts, 0, `${f.file}: 欠落`);
      assert.equal(f.check.synth, 0, `${f.file}: 合成音への置き換わり`);
      assert.ok(f.check.peak < 1, `${f.file}: クリップしない`);
    }
  }
  // 探索は環境音が「空気」として聞こえる程度に鳴り、旋律より十分小さい
  const ex = song('explore').stems;
  assert.ok(ex.melodyOverAmbienceDb <= 20, '探索の環境音が消えていない');
});
