/* CHARACTER-BODY-001: 4 職共通の 5.0 頭身の骨格の基準(Phase 2、core/body-proportion.js の makeBodyStandardRow と
   BUILD の 4 職の行)、体型の比較(Phase 1)、ゲーム側の接続(06-player-enemy.js の hipJointY・bodyAnchors・torsoDepthMul・
   markBodyCore)。影の旅人の行は変えない */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BODY_PROTO_SPECS, BODY_PROTO_KEYS, BODY_LEGACY_475, BODY_CLASS_KEYS, BODY_STANDARD_KEY,
  makeBodyProtoRow, makeBodyStandardRow, bodyRowProblems, bodyMetrics, pickProtoPoseFrames,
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
// 比較の出発点は旧 4.75 頭身の行(Phase 2 で BUILD は 5.0 頭身の行になった)
const { warrior: WARRIOR, archer: ARCHER, mage: MAGE, rogue: ROGUE } = BODY_LEGACY_475;
const MOTION_KEYS = ['strideAmp', 'armSwing', 'hipSway', 'shoulderRoll', 'bobAmp', 'kneeLift', 'idleShift'];

test('案は 4.5 / 5.0 / 5.5 頭身の 3 つ', () => {
  assert.deepEqual(BODY_PROTO_KEYS, ['4.5', '5.0', '5.5']);
  BODY_PROTO_KEYS.forEach(k => assert.equal(BODY_PROTO_SPECS[k].heads, Number(k)));
});

test('案の行: checkBuild の条件を満たし、身長は基礎職のまま、頭身は案のとおり(4 基礎職)', () => {
  for (const base of [WARRIOR, ARCHER, MAGE, ROGUE]) {
    const snap = JSON.stringify(base);
    for (const k of BODY_PROTO_KEYS) {
      const row = makeBodyProtoRow(base, BODY_PROTO_SPECS[k]);   // ref なし = 職の差を足さない(Phase 1 の比較の行)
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

test('旧 4.75 頭身の剣士の読み取り(Phase 0 の胴長の数値): 股下 約30%・顎〜股下 約49%・股関節はベルトの上', () => {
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

test('ゲーム側の接続: hipJointY の既定は hipY + 0.03(影の旅人の行は新しい値を持たず、今と同じ位置)', () => {
  assert.match(player, /function hipJointY\(B\)\{\s*return B\.hipY \+ 0\.03 - \(B\.hipJointDrop \|\| 0\);/);
  assert.ok(!player.includes('HIP_Y + 0.03'), '股関節の高さは hipJointY(B) に一本化');
  assert.match(player, /depth:bodyR \* \(B\.torsoDepthMul \|\| 1\)/);
  const W = buildRow('wanderer');
  assert.equal(W.hipJointDrop, undefined);
  assert.equal(W.torsoDepthMul, undefined);
});

/* ---- Phase 2: 4 職共通の 5.0 頭身 ---- */
test('Phase 2: BUILD の 4 職の行は makeBodyStandardRow(職) の値そのもの(5.0 頭身の共通基準)', () => {
  assert.equal(BODY_STANDARD_KEY, '5.0');
  assert.deepEqual(BODY_CLASS_KEYS, ['warrior', 'mage', 'archer', 'rogue']);
  for (const k of BODY_CLASS_KEYS) {
    const row = buildRow(k), std = makeBodyStandardRow(k);
    assert.deepEqual(row, std, k);
    assert.deepEqual(bodyRowProblems(row), [], k);
    const m = bodyMetrics(row);
    assert.ok(Math.abs(m.heads - 5.0) < 0.002, `${k} 頭身 ${m.heads}`);
    assert.ok(m.hipJointBelowBelt > 0.15, `${k} 股関節はベルトより下(骨盤の中)`);
    assert.ok(m.hipJoint > m.crotch + 0.05, `${k} 股関節は股下より上`);
    assert.ok(Math.abs(row.hipY - row.pelvisDrop - row.pelvisH / 2 - m.crotch) < 1e-9, '骨盤の下端 = 股下');
  }
  // 剣士 = Phase 1 の 5.0 頭身の案(股下 43%)そのもの
  assert.deepEqual(makeBodyStandardRow('warrior'), makeBodyProtoRow(WARRIOR, BODY_PROTO_SPECS['5.0']));
  assert.ok(Math.abs(bodyMetrics(buildRow('warrior')).crotchFrac - 0.43) < 0.001);
});

test('Phase 2: 職の個性を保つ(身長・動きの係数・幅の順序・旧の行での剣士との脚と腕の差)', () => {
  const legacyCrotch = B => bodyMetrics(B).crotchFrac;
  const armFrac = B => (B.upperLen + B.foreLen) / B.stature;
  for (const k of BODY_CLASS_KEYS) {
    const row = buildRow(k), old = BODY_LEGACY_475[k];
    assert.equal(row.stature, old.stature, `${k} 身長`);
    for (const key of [...MOTION_KEYS, 'stanceW']) assert.equal(row[key], old[key], `${k} ${key}`);
    // 股下の割合: 旧の行での剣士との差を保つ(弓師は脚が長め、盗賊・魔法使いは剣士に近い)
    const dNew = bodyMetrics(row).crotchFrac - bodyMetrics(buildRow('warrior')).crotchFrac;
    const dOld = legacyCrotch(old) - legacyCrotch(WARRIOR);
    assert.ok(Math.abs(dNew - dOld) < 0.001, `${k} 股下の差 ${dNew} / ${dOld}`);
    // 腕の長さの割合: 旧の行での剣士との比を保つ
    const rNew = armFrac(row) / armFrac(buildRow('warrior')), rOld = armFrac(old) / armFrac(WARRIOR);
    assert.ok(Math.abs(rNew - rOld) < 0.002, `${k} 腕の比 ${rNew} / ${rOld}`);
  }
  // 体格の順序(剣士が一番しっかり、魔法使いが一番細い)は旧のまま
  const R = Object.fromEntries(BODY_CLASS_KEYS.map(k => [k, buildRow(k)]));
  assert.ok(R.warrior.chest > R.rogue.chest && R.rogue.chest > R.archer.chest && R.archer.chest > R.mage.chest);
  assert.ok(R.warrior.thigh > R.mage.thigh && R.warrior.upper > R.mage.upper);
  assert.ok(bodyMetrics(R.archer).crotchFrac > bodyMetrics(R.warrior).crotchFrac, '弓師は脚が長め');
});

test('Phase 2-C: 衣装の装着位置の基準(bodyAnchors)。床からの絶対値で衣装を置かない', () => {
  // 06 の bodyAnchors を取り出して数値で確かめる(hipJointY も同じソースから)
  const grab = name => { const a = player.indexOf(`function ${name}(B){`); assert.ok(a >= 0, name);
    let d = 0, i = player.indexOf('{', a); for (; i < player.length; i++){ if(player[i] === '{') d++; else if(player[i] === '}' && --d === 0) break; }
    return player.slice(a, i + 1); };
  const bodyAnchors = Function(`${grab('hipJointY')}\n${grab('bodyAnchors')}\nreturn bodyAnchors;`)();
  for (const B of [WARRIOR, buildRow('warrior'), buildRow('rogue'), buildRow('wanderer')]) {
    const A = bodyAnchors(B);
    // 旧の式(膝 = hipY + 0.03 - hipJointDrop - thighLen)と同じ値
    assert.equal(A.knee, B.hipY + 0.03 - (B.hipJointDrop || 0) - B.thighLen);
    assert.equal(A.hipJoint, B.hipY + 0.03 - (B.hipJointDrop || 0));
    assert.equal(A.belt, B.hipY);
    assert.ok(Math.abs(A.crotch - bodyMetrics(B).crotch) < 1e-12);
    assert.ok(Math.abs(A.ankle - 0.03) < 1e-9, '足首 = 0.03(ブーツは膝からの逆算で床)');
    assert.ok(A.sole < A.ankle && A.ankle < A.knee && A.knee < A.crotch && A.crotch < A.belt && A.belt < A.abdomen
      && A.abdomen < A.chest && A.chest < A.shoulder && A.shoulder < A.neck && A.neck < A.head);
  }
  assert.match(player, /playerMixerParts\.anchors = A;/);
  assert.ok(!/position\.set\([^,]+, 0\.(72|86|7), 0\.02\)/.test(player), '盗賊の腰の装備は床からの絶対値で置かない');
});

test('顔確認モード: 比較の行は組み立ての間だけ差し替えて戻す。影の旅人には使わない', () => {
  assert.match(preview, /savedRow = BUILD\[bk\];/);
  assert.match(preview, /if\(savedRow\) BUILD\[bk\] = savedRow;/);
  assert.ok(!/BUILD\.wanderer/.test(preview), '影の旅人の行に触れない');
  assert.ok(!/BUILD\[bk\] = row;[\s\S]*BUILD\[bk\] = row;/.test(preview), '差し替えは 1 か所');
  // 本番の組み立て(buildPlayer)は BODY_PROTO を参照しない
  assert.ok(!/BODY_PROTO|makeBodyProtoRow/.test(player));
});

/* CHARACTER-REBUILD-004-C K1(DEC-058 / DEC-059 E-10 = A): 剣士の設定画の体の行 */
const out_heads = () => JSON.parse(read('.ai/reports/img/CHARACTER-REBUILD-004/sheet-body.json')).drawn.heads['game_DEC-040 (skull)'];
import { SWORDSMAN_SHEET_BODY, makeSwordsmanSheetRow } from '../../src/core/body-proportion.js';
import { rigRestPositions } from '../../src/core/character-rig.js';

test('K1: 設定画の測った値(SWORDSMAN_SHEET_BODY)が sheet_body.py の出力と一致する', () => {
  const out = JSON.parse(read('.ai/reports/img/CHARACTER-REBUILD-004/sheet-body.json')).drawn;
  for (const [k, v] of Object.entries(SWORDSMAN_SHEET_BODY)) {
    assert.ok(typeof out.row_inputs[k] === 'number', `${k} が出力にある`);
    assert.ok(Math.abs(out.row_inputs[k] - v) < 1e-4, `${k}: ${v} = ${out.row_inputs[k]}(測り直したら写し直す)`);
  }
  // 定義(DEC-059 の条件 4・5): 頭頂 = 髪の塊の上端 2.64、アホ毛は数えない、頭蓋は頭頂より下、顎
  assert.equal(out.joints.hair_mass_top, 2.64);
  assert.ok(out.joints.ahoge_top > 2.64);
  assert.ok(out.skull_top < 2.64 && out.skull_top > SWORDSMAN_SHEET_BODY.chin);
  assert.ok(Math.abs(out.heads['by_head_top (定義)'] - 2.64 / (2.64 - out.joints.chin)) < 1e-9);
});

test('K1: 設定画の行の関節が設定画の関節と一致し、整合の条件を満たす', () => {
  const D = SWORDSMAN_SHEET_BODY, B = makeSwordsmanSheetRow();
  assert.deepEqual(bodyRowProblems(B), []);
  const P = rigRestPositions(B), e = 0.002;
  const want = {
    hipL: [-D.stanceW, D.hip_joint], kneeL: [-D.stanceW, D.knee], waist: [0, D.belt_hipY],
    shoulderL: [-D.shoulder_joint_x, D.shoulder_joint], elbowL: [-D.shoulder_joint_x, D.elbow],
    handL: [-D.shoulder_joint_x, D.wrist - 0.02], head: [0, D.stature_skull_top - D.headR],
  };
  for (const [k, [x, y]] of Object.entries(want)) {
    assert.ok(Math.abs(P[k][0] - x) < e && Math.abs(P[k][1] - y) < e, `${k}: ${P[k]} ≈ ${x}, ${y}`);
  }
  assert.equal(P.ankleL[1], 0.08, '足首のピボットは残す');
  const M = bodyMetrics(B);
  assert.ok(Math.abs(B.stature - 2 * B.headR - D.chin) < e, '顎 = 頭蓋の頂 − 頭の直径');
  assert.ok(Math.abs(M.crotch - D.crotch) < e, '骨盤の下端 = 股下');
  assert.ok(Math.abs(B.hipY + B.height + B.headGap + B.hairR - 2.64) < 0.003, '髪の塊の上端 ≈ 2.64(身長は維持)');
  assert.ok(Math.abs(M.heads - out_heads()) < 0.01, `ゲームの数え方(頭蓋)= sheet_body.py の値: ${M.heads}`);
});

test('K1: 今の剣士の行と BUILD.warrior は変えない(K8 で切り替える)', () => {
  const W = makeBodyStandardRow('warrior');
  assert.equal(W.shoulderFrac, undefined);
  assert.equal(buildRow('warrior').shoulderFrac, undefined);
  assert.ok(Math.abs(rigRestPositions(W).shoulderL[1] - (W.hipY + W.height * 0.90)) < 1e-9);
  assert.ok(Math.abs(bodyMetrics(W).shoulderY - (W.hipY + W.height * 0.90)) < 1e-9);
});

/* K5: 設定画の体(脚が長い)の立脚の膝の曲げ(平均)が今の体と同じ程度(歩行の IK の式で計算。歩幅はゲームの
   vr2GaitProfile と同じ倍率)。ゲームの中の測り(ヘッドレスのフレームレートで ±4° ぶれる)の代わりに、決まった式で確かめる。
   立脚は届く上限(reach)で膝の下限が決まるので、歩幅を伸ばしても伸ばさなくても値はほぼ同じ(差 0.2° 以下)。
   歩幅を伸ばす効果は立脚の膝ではなく、歩数(テンポ)と遊脚に出る。簡略の式(骨盤の上下・かかとの傾き・構えの腰の落とし・
   股の横の位置を入れない)で、歩き・走りの立脚はほぼ届く上限にある */
import { gaitParams, gaitProfileFor, solveLegXYZ } from '../../src/core/foot-gait.js';

function stanceKneeDeg(B, prof, v){
  const g = gaitParams(v, prof);
  const hip = B.hipY + 0.03 - (B.hipJointDrop || 0);
  const knee = hip - B.thighLen;
  const a = B.thighLen, b = knee - 0.08;              // 足首のピボット 0.08(ANKLE_PIVOT_Y)
  const span = g.stride * g.stance;                   // 立脚の間に体が進む距離
  let sum = 0, n = 0;
  for (let i = 0; i <= 20; i++) {
    const z = span * (g.landLead - i / 20);           // 着地(前)→ 蹴り出し(後ろ)
    sum += solveLegXYZ(a, b, 0, -(hip - 0.08 - g.crouch), z, g.reach).knee; n++;
  }
  return sum / n * 180 / Math.PI;
}

test('K5: 2 つの体の脚の形(太腿とすねの比・長さ)で、立脚の膝の曲げ(平均、簡略の式)は ±2° 以内', () => {
  const W = buildRow('warrior'), S = makeSwordsmanSheetRow();
  const k = (S.thighLen + S.calfLen) / (W.thighLen + W.calfLen);
  for (const job of [null, 'battleKnight']) {
    const prof = gaitProfileFor('warrior', job);
    const scaled = Object.assign({}, prof, { stride: prof.stride * k });
    for (const v of [1.5, 3.0, 5.0]) {
      const now = stanceKneeDeg(W, prof, v), sheet = stanceKneeDeg(S, scaled, v), plain = stanceKneeDeg(S, prof, v);
      assert.ok(Math.abs(sheet - now) < 2, `${job || 'warrior'} ${v} m/s: 設定画 ${sheet.toFixed(1)}° / 今 ${now.toFixed(1)}°(伸ばさない ${plain.toFixed(1)}°)`);
    }
  }
});

import { ROGUE_SHEET_BODY, makeSheetRowFor } from '../../src/core/body-proportion.js';
test('NEXT 盗賊: 設定画の行は整合の条件を満たし、脚と頭は剣士と同じ・肩幅だけ狭い。Blender の骨の表と一致。本番の行は変えない', () => {
  const W = makeSwordsmanSheetRow(), R = makeSheetRowFor('rogue'), P = rigRestPositions(R), Q = rigRestPositions(W);
  assert.deepEqual(bodyRowProblems(R), []);
  for (const k of ['hipL', 'kneeL', 'ankleL', 'head']) assert.ok(Math.hypot(...P[k].map((v, i) => v - Q[k][i])) < 0.002, k);
  assert.ok(P.shoulderR[0] < Q.shoulderR[0]);
  assert.ok(Math.abs(P.shoulderR[0] - ROGUE_SHEET_BODY.shoulder_joint_x) < 0.002);
  const spec = JSON.parse(read('tools/blender/specs/rig_rogue_sheet.json')).bones.filter(b => P[b.name]);
  assert.ok(spec.length >= 15);
  for (const b of spec) assert.ok(Math.hypot(...P[b.name].map((x, i) => x - b.head[i])) < 0.002, 'spec ' + b.name);
  assert.equal(makeSheetRowFor('unknown'), null);
  assert.equal(buildRow('rogue').shoulderFrac, undefined);
});

import { ARCHER_SHEET_BODY } from '../../src/core/body-proportion.js';
test('NEXT 弓師: 設定画の行は整合の条件を満たし、脚と頭は剣士と同じ。Blender の骨の表と一致。本番の行は変えない', () => {
  const W = makeSwordsmanSheetRow(), R = makeSheetRowFor('archer'), P = rigRestPositions(R), Q = rigRestPositions(W);
  assert.deepEqual(bodyRowProblems(R), []);
  for (const k of ['hipL', 'kneeL', 'ankleL', 'head']) assert.ok(Math.hypot(...P[k].map((v, i) => v - Q[k][i])) < 0.002, k);
  assert.ok(Math.abs(P.shoulderR[0] - ARCHER_SHEET_BODY.shoulder_joint_x) < 0.002);
  const spec = JSON.parse(read('tools/blender/specs/rig_archer_sheet.json')).bones.filter(b => P[b.name]);
  assert.ok(spec.length >= 15);
  for (const b of spec) assert.ok(Math.hypot(...P[b.name].map((x, i) => x - b.head[i])) < 0.002, 'spec ' + b.name);
  assert.equal(buildRow('archer').shoulderFrac, undefined);
});

test('NEXT 影の旅人: 設定画の行は整合の条件を満たし、Blender の骨の表と一致。今までの姿の行(BUILD.wanderer)は変えない', () => {
  const R = makeSheetRowFor('wanderer'), P = rigRestPositions(R);
  assert.deepEqual(bodyRowProblems(R), []);
  const spec = JSON.parse(read('tools/blender/specs/rig_wanderer_sheet.json')).bones.filter(b => P[b.name]);
  assert.ok(spec.length >= 15);
  for (const b of spec) assert.ok(Math.hypot(...P[b.name].map((x, i) => x - b.head[i])) < 0.002, 'spec ' + b.name);
  assert.equal(buildRow('wanderer').shoulderFrac, undefined);
});
