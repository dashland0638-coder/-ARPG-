/* CHARACTER-BODY-001 Phase 1: 体型(頭身)の比較プロトタイプの行(core/body-proportion.js)と、
   ゲーム側の接続(06-player-enemy.js の hipJointY・torsoDepthMul・markBodyCore)が既存の行の見た目を変えないこと */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BODY_PROTO_SPECS, BODY_PROTO_KEYS, makeBodyProtoRow, bodyRowProblems, bodyMetrics, pickProtoPoseFrames,
} from '../../src/core/body-proportion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const rig = read('src/legacy/parts/05-rendering-rig.js');
const player = read('src/legacy/parts/06-player-enemy.js');
const preview = read('src/legacy/parts/18-face-preview.js');

function buildRow(key){
  const a = rig.indexOf('const BUILD = {');
  const k = rig.indexOf(`\n    ${key}: {`, a);
  assert.ok(a >= 0 && k >= 0, `BUILD.${key}`);
  const open = rig.indexOf('{', k);
  return Function(`return (${rig.slice(open, rig.indexOf('}', open) + 1)});`)();
}
const WARRIOR = buildRow('warrior'), ARCHER = buildRow('archer'), MAGE = buildRow('mage'), ROGUE = buildRow('rogue');

test('案は 4.5 / 5.0 / 5.5 頭身の 3 つ', () => {
  assert.deepEqual(BODY_PROTO_KEYS, ['4.5', '5.0', '5.5']);
  BODY_PROTO_KEYS.forEach(k => assert.equal(BODY_PROTO_SPECS[k].heads, Number(k)));
});

test('案の行: checkBuild の条件を満たし、身長は基礎職のまま、頭身は案のとおり(4 基礎職)', () => {
  for (const base of [WARRIOR, ARCHER, MAGE, ROGUE]) {
    const snap = JSON.stringify(base);
    for (const k of BODY_PROTO_KEYS) {
      const row = makeBodyProtoRow(base, BODY_PROTO_SPECS[k]);
      assert.deepEqual(bodyRowProblems(row), [], `${k}`);
      assert.equal(row.stature, base.stature);
      const m = bodyMetrics(row);
      assert.ok(Math.abs(m.heads - Number(k)) < 0.01, `${k}: ${m.heads}`);
      assert.ok(Math.abs(m.crotchFrac - BODY_PROTO_SPECS[k].crotchFrac) < 0.002, `${k} 股下`);
      assert.ok(m.hipJointBelowBelt > 0.1, '股関節はベルトより下(骨盤の中)');
      assert.ok(m.hipJoint > m.crotch, '股関節は股下より上');
      // 動きの係数(歩幅・腕の振り等)は基礎職の行のまま
      for (const key of ['strideAmp', 'armSwing', 'hipSway', 'shoulderRoll', 'bobAmp', 'kneeLift', 'idleShift', 'stanceW'])
        assert.equal(row[key], base[key], key);
    }
    assert.equal(JSON.stringify(base), snap, '基礎職の行は変えない');
  }
});

test('頭身が上がるほど脚が長く、胴(顎〜股下)の割合が下がる', () => {
  const m = BODY_PROTO_KEYS.map(k => bodyMetrics(makeBodyProtoRow(WARRIOR, BODY_PROTO_SPECS[k])));
  for (let i = 1; i < m.length; i++) {
    assert.ok(m[i].crotchFrac > m[i - 1].crotchFrac);
    assert.ok(m[i].torsoVisFrac < m[i - 1].torsoVisFrac);
    assert.ok(m[i].headR < m[i - 1].headR);
  }
});

test('現行の剣士の読み取り(Phase 0 の胴長の数値): 股下 約30%・顎〜股下 約49%・股関節はベルトの上', () => {
  const m = bodyMetrics(WARRIOR);
  assert.ok(Math.abs(m.heads - 4.75) < 0.01);
  assert.ok(Math.abs(m.crotchFrac - 0.301) < 0.002, String(m.crotchFrac));
  assert.ok(Math.abs(m.torsoVisFrac - 0.489) < 0.002, String(m.torsoVisFrac));
  assert.ok(Math.abs(m.hipJointBelowBelt - -0.03) < 1e-9);
  assert.deepEqual(bodyRowProblems(WARRIOR), []);
});

test('比較の姿勢: クリップから踏み込み・ひねり・跳躍のフレームを選ぶ(サブ武器・奥義は除く)', () => {
  const clips = {
    dur: { basic: 0.3 },
    basic: [{ t: 0, hipL: 0, hipR: 0, waist: [0, 0.2, 0] }, { t: 0.5, hipL: -0.3, hipR: 0.3, push: 0.2, waist: [0, -0.9, 0] }],
    skill2: [{ t: 0, lift: 0.22, hipL: 0, hipR: 0 }],
    altBasic: [{ t: 0, hipL: -1, hipR: 1, waist: [0, 2, 0], lift: 1 }],
    ult: [{ t: 0, hipL: -1, hipR: 1, lift: 1 }],
  };
  const p = pickProtoPoseFrames(clips);
  assert.deepEqual(p.lunge, { clip: 'basic', index: 1 });
  assert.deepEqual(p.twist, { clip: 'basic', index: 1 });
  assert.deepEqual(p.jump, { clip: 'skill2', index: 0 });
  assert.equal(pickProtoPoseFrames({ basic: clips.basic }).jump, null, '跳ばない職は null');
});

test('ゲーム側の接続は既存の行で今と同じ値になる(hipJointY = hipY + 0.03、奥行き = bodyR)', () => {
  assert.match(player, /function hipJointY\(B\)\{\s*return B\.hipY \+ 0\.03 - \(B\.hipJointDrop \|\| 0\);/);
  assert.ok(!player.includes('HIP_Y + 0.03'), '股関節の高さは hipJointY(B) に一本化');
  assert.match(player, /depth:bodyR \* \(B\.torsoDepthMul \|\| 1\)/);
  // 既存の BUILD の行は新しい値を持たない(= 0 / 1 の既定のまま)
  for (const key of ['warrior', 'mage', 'archer', 'rogue', 'wanderer']) {
    const row = buildRow(key);
    assert.equal(row.hipJointDrop, undefined, key);
    assert.equal(row.torsoDepthMul, undefined, key);
  }
});

test('顔確認モード: 試作の行は組み立ての間だけ差し替えて戻す。影の旅人には使わない', () => {
  assert.match(preview, /savedRow = BUILD\[bk\];/);
  assert.match(preview, /if\(savedRow\) BUILD\[bk\] = savedRow;/);
  assert.ok(!/BUILD\.wanderer/.test(preview), '影の旅人の行に触れない');
  assert.ok(!/BUILD\[bk\] = row;[\s\S]*BUILD\[bk\] = row;/.test(preview), '差し替えは 1 か所');
  // 本番の組み立て(buildPlayer)は BODY_PROTO を参照しない
  assert.ok(!/BODY_PROTO|makeBodyProtoRow/.test(player));
});
