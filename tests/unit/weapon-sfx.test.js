/* 武器別の攻撃SE・slashHeavy の作り直し・SE の割り当ての整理(MUSIC-AUDIO-REBUILD-001)。
   音そのものは iPhone / 耳で確かめる。ここでは「鳥の鳴き声」の原因になった構造(高域の狭い帯域のグリッサンド・
   高い三角波の滑り)が戻っていないこと、武器 × 段階の割り当て、SE の芯と判定の同期を確かめる */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEAPON_SWING_SFX, COMBO_STAGE_BY_CLIP, weaponSwingCue, swingSfxLead, scheduledSwingSfxDelay } from '../../src/core/weapon-sfx.js';
import { swingSfxDelay, impactFrac } from '../../src/core/swing-timing.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIO = fs.readFileSync(path.join(root, 'src/audio/audio.js'), 'utf8');
const read = p=>fs.readFileSync(path.join(root, p), 'utf8');

/* SFX テーブルの 1 つのキューの本体(次のキューの手前まで) */
function cueBody(name){
  const start = AUDIO.indexOf(`    ${name}(`);
  assert.ok(start >= 0, `SFX.${name} が無い`);
  const rest = AUDIO.slice(start + 4);
  const next = rest.search(/\n    [a-zA-Z0-9]+\([^)]*\)\{/);
  return rest.slice(0, next < 0 ? undefined : next);
}
/* noise(dur, peak, f0, f1, q, delay) / tone(type, f0, f1, dur, peak, delay) の呼び出しを数値で取り出す */
function calls(body){
  const noise = [...body.matchAll(/noise\(([^;]*?)\);/g)].map(m=>m[1].split(',').map(x=>x.trim()));
  const tone = [...body.matchAll(/tone\('(\w+)',([^;]*?)\);/g)].map(m=>[m[1], ...m[2].split(',').map(x=>x.trim())]);
  const num = x=>Number(String(x).replace(/\*v/g, ''));
  return {
    noise:noise.map(a=>({ f0:num(a[2]), f1:num(a[3]), q:num(a[4] ?? 1.2) })),
    tone:tone.map(a=>({ type:a[0], f0:num(a[1]), f1:num(a[2]) })),
  };
}

test('大剣の 3 段(Stage 1 / Stage 2 / Finish)は別々の専用SE。コンボのクリップ(basic / basic2 / basic4)に対応', () => {
  assert.deepEqual(WEAPON_SWING_SFX.greatsword, { stage1:'gsSwing1', stage2:'gsSwing2', finish:'gsSwing3' });
  assert.deepEqual(COMBO_STAGE_BY_CLIP, { basic:'stage1', basic2:'stage2', basic4:'finish' });
  // 剣士のコンボは 1:basic 2:basic2 3:basic4(11-combat-actions.js)
  assert.match(read('src/legacy/parts/11-combat-actions.js'), /warrior: \{1:'basic', 2:'basic2', 3:'basic4'\}/);
  assert.equal(weaponSwingCue('greatsword', 'basic'), 'gsSwing1');
  assert.equal(weaponSwingCue('greatsword', 'basic2'), 'gsSwing2');
  assert.equal(weaponSwingCue('greatsword', 'basic4'), 'gsSwing3');
  for (const cue of Object.values(WEAPON_SWING_SFX.greatsword)) cueBody(cue);
});

test('表に無い武器・クリップは null(従来の職業 × クリップの割り当てへ戻る)', () => {
  assert.equal(weaponSwingCue('spear', 'altBasic'), null);
  assert.equal(weaponSwingCue('katana', 'basic'), null);
  assert.equal(weaponSwingCue('greatsword', 'skill2'), null, 'スキルは従来どおり');
  assert.equal(weaponSwingCue(null, 'basic'), null);
  const rig = read('src/legacy/parts/05-rendering-rig.js');
  assert.match(rig, /weaponSwing\(heldWeaponKey\(\), name, classMoveSfx\(name\)\)/, 'moveSfx は武器 → 従来の割り当ての順');
  assert.match(rig, /return \(t && t\[name\]\) \|\| 'swing';/, '最後の fallback は swing');
  assert.match(AUDIO, /const cue = weaponSwingCue\(weaponKey, clip\) \|\| fallbackCue \|\| 'swing';/);
});

test('段階ごとに重さ・鋭さ・余韻が違う(Finish だけが前置きと長い尾を持つ)', () => {
  const s1 = calls(cueBody('gsSwing1')), s2 = calls(cueBody('gsSwing2')), fin = calls(cueBody('gsSwing3'));
  assert.ok(fin.noise.length > s2.noise.length && fin.tone.length > s1.tone.length, 'Finish は層が多い');
  // 鋭さ: 2 段目の擦過は 1 段目より明るい
  const brightest = c=>Math.max(...c.noise.map(n=>n.f0));
  assert.ok(brightest(s2) > brightest(s1));
  assert.match(cueBody('gsSwing3'), /余韻/);
});

test('slashHeavy:「鳥の鳴き声」の構造(高域の狭い帯域のグリッサンド・高い三角波の滑り)を使わない', () => {
  for (const cue of ['slashHeavy', 'gsSwing1', 'gsSwing2', 'gsSwing3', 'gsChargeRelease']) {
    const c = calls(cueBody(cue));
    for (const n of c.noise) {
      assert.ok(!(n.q >= 3 && Math.max(n.f0, n.f1) >= 2000), `${cue}: 高域で Q ${n.q} の狭いノイズ(${n.f0}→${n.f1}Hz)は口笛のように音程を持つ`);
    }
    for (const t of c.tone) {
      const glide = Math.abs(Math.log2(t.f1 / t.f0));
      assert.ok(!(t.type === 'triangle' && Math.max(t.f0, t.f1) >= 1000), `${cue}: 1 kHz 以上の三角波 ${t.f0}→${t.f1}`);
      assert.ok(!(Math.max(t.f0, t.f1) >= 1500 && glide > 0.1), `${cue}: 高い音程の滑り ${t.f0}→${t.f1}`);
    }
  }
  // 旧版の 3 本(5.6kHz→2.4kHz Q5、2.1kHz→1.5kHz、3.15kHz→2.3kHz の三角波)が残っていない
  const body = cueBody('slashHeavy');
  assert.doesNotMatch(body, /5600, 2400, 5\.0/);
  assert.doesNotMatch(body, /tone\('triangle', 2100/);
  assert.doesNotMatch(body, /tone\('triangle', 3150/);
});

test('SE の割り当て: 受け流し・パリィ・反撃・予測射撃・体幹崩し・踏み台は専用の音(perfectDodge / bigHit の流用をやめる)', () => {
  const ai = read('src/legacy/parts/07-ai-combat.js'), loop = read('src/legacy/parts/13-update-loop.js');
  for (const cue of ['perfectBrace', 'punishHit', 'predictiveHit', 'postureBreak', 'enemyStep']) cueBody(cue);
  const near = (src, anchor, cue)=>{
    const i = src.indexOf(anchor);
    assert.ok(i >= 0, anchor);
    return src.slice(i, i + 400).includes(`sfx('${cue}'`);
  };
  assert.ok(near(ai, 'function applyBattleKnightBrace', 'perfectBrace'), '戦騎士の受け流し');
  assert.ok(ai.includes("sfx('perfectBrace');   // パリィ"), 'パリィ');
  assert.ok(ai.includes("sfx('punishHit', {weight});"), '反撃(見切り直後・WINDUP / RECOVERY PUNISH)');
  assert.ok(ai.includes("sfx('postureBreak');"), '体幹崩し(処刑の窓)');
  assert.ok(ai.includes("sfx('enemyStep');"), '踏み台');
  assert.equal((loop.match(/sfx\('predictiveHit'\)/g) || []).length, 2, '予測射撃(近接・矢)');
  assert.doesNotMatch(loop, /未来を射抜いた!', '#6adfc0'\);\n\s*sfx\('perfectDodge'\)/);
  // 回避成功(ジャストドッジ)は今までどおり perfectDodge
  assert.ok(near(ai, "state.perfectDodgeWindowT = 1.4;", 'perfectDodge'));
});

test('戦騎士: 大剣の SE の芯(前置きの後)を Hit 判定の瞬間に合わせる', () => {
  assert.equal(swingSfxLead('gsSwing3'), 0.07);
  assert.equal(swingSfxLead('gsSwing1'), 0);
  // gsSwing3 の本体は 0.07 秒後から(前置きの noise は遅れ 0、本体の noise は 0.07)
  assert.match(cueBody('gsSwing3'), /noise\(0\.30, 0\.28, 1250\*v, 240\*v, 0\.75, 0\.07\)/);
  const job = 'battleKnight', swingDur = 0.6;
  for (const [clip, cue] of [['basic', 'gsSwing1'], ['basic2', 'gsSwing2'], ['basic4', 'gsSwing3']]) {
    const impact = swingSfxDelay({ job, clip, swingDur });
    assert.ok(Math.abs(impact - impactFrac(job) * swingDur) < 1e-9);
    const start = scheduledSwingSfxDelay(impact, cue);
    assert.ok(Math.abs(start + swingSfxLead(cue) - impact) < 1e-9, `${clip}: SE の芯 = 判定の瞬間`);
  }
  // 遅れを持たない職は今までどおりその場で鳴る
  assert.equal(scheduledSwingSfxDelay(0, 'gsSwing3'), 0);
  assert.match(read('src/legacy/parts/05-rendering-rig.js'), /scheduledSwingSfxDelay\(\s*swingSfxDelay\(\{job: state\.job \|\| rigKeyOf\(state\.classDef\), clip: state\.moveClip, swingDur: state\.swingDur\}\), moveSfxCue\(sfxClip\)\)/);
});

test('R-3: 影の旅人(武器を持たない、DEC-034)は武器別の表を引かず、従来の割り当てのまま', () => {
  const src = fs.readFileSync(new URL('../../src/legacy/parts/05-rendering-rig.js', import.meta.url), 'utf8');
  const m = src.match(/function heldWeaponKey\(\)\{([\s\S]*?)\n  \}/);
  assert.ok(m, 'heldWeaponKey');
  assert.match(m[1], /rigKeyOf\(state\.classDef\) === 'wanderer'\) return null/);
});
