// CHARACTER-REBUILD-005 Phase C: 全職業共通の表情(顔の骨)。Run with `npm run test:unit`。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FACE_BONES, EXPRESSIONS, EXPRESSION_LABELS, CLASS_EXPRESSION, facePose, blendFacePose,
  createExpressionState, expressionStrength, EXPRESSION_BLEND_TIME,
  ALL_EXPRESSIONS, DERIVED_EXPRESSIONS, EXPRESSION_PARAMS, PARAM_SCALE,
} from '../../src/core/character-expression.js';
import { RIG_FACE_BONES, checkRigJoints, RIG_DEFORM_BONES } from '../../src/core/character-rig.js';
import { createFaceDriver } from '../../src/render/character-glb.js';

const isZero = (d) => d.t.every(v => v === 0) && d.r.every(v => v === 0) && d.s.every(v => v === 1);

test('基本 6 表情は設定画(共通表情基準 Ver.1.0)の順と名前。派生は苦痛。7 本の顔の骨', () => {
  assert.deepEqual([...EXPRESSIONS], ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination']);
  assert.deepEqual(EXPRESSIONS.map(e => EXPRESSION_LABELS[e]), ['通常', '喜び', '驚き', '怒り', '悲しみ', '決意']);
  assert.deepEqual([...DERIVED_EXPRESSIONS], ['pain']);
  assert.equal(FACE_BONES, RIG_FACE_BONES);
  for (const e of ALL_EXPRESSIONS) assert.ok(EXPRESSION_LABELS[e]);
});

test('設定画の主要パラメータ例と同じ値(目安値 −1〜+1)', () => {
  const sheet = {
    neutral: [0, 0, 0, 0, 0], joy: [0.3, -0.2, -0.6, 0.8, 0.4], surprise: [0.8, -0.3, 0.8, 0.2, 0.8],
    anger: [-0.6, 0.8, 0.2, -0.6, 0.7], sadness: [-0.4, 0.4, -0.6, -0.5, 0.1], determination: [-0.3, 0.6, -0.2, -0.2, 0.2],
  };
  for (const [e, v] of Object.entries(sheet)) {
    const p = EXPRESSION_PARAMS[e];
    assert.deepEqual([p.brow, p.knit, p.lid, p.mouth, p.jaw], v, e);
  }
});

test('パラメータ → 骨: 眉の上下・寄せ、まぶた、口角、あごが設定画の向きに動く', () => {
  const u = 1;
  const j = facePose('joy', { unit: u }), su = facePose('surprise', { unit: u });
  const an = facePose('anger', { unit: u }), sa = facePose('sadness', { unit: u });
  assert.ok(Math.abs(j.browL.t[1] - 0.3 * PARAM_SCALE.browY) < 1e-12, '喜び: 眉 +0.3');
  assert.ok(j.lidL.s[1] < 1 && j.mouthL.t[1] > 0 && j.jaw.r[0] > 0);
  assert.ok(su.browL.t[1] > 0 && su.lidL.s[1] > 1 && su.jaw.r[0] > j.jaw.r[0]);
  // 怒り: 眉が下がり寄る(左の眉の内側 = +X へ動き、内側の端が下がる = z 回転が負)
  assert.ok(an.browL.t[1] < 0 && an.browL.t[0] > 0 && an.browL.r[2] < 0);
  assert.ok(an.mouthL.t[1] < 0 && an.jaw.r[0] > sa.jaw.r[0]);
  assert.ok(sa.lidL.s[1] < 1 && sa.mouthL.t[1] < 0);
});

test('通常は差分 0(休めの顔 = GLB のまま)', () => {
  const p = facePose('neutral', { unit: 0.09 });
  for (const n of FACE_BONES) assert.ok(isZero(p[n]), n);
});

test('左右は鏡写し: x の移動と眉の z 回転が逆、ほかは同じ', () => {
  for (const e of EXPRESSIONS) {
    const p = facePose(e, { unit: 0.1 });
    for (const [l, r] of [['browL', 'browR'], ['lidL', 'lidR'], ['mouthL', 'mouthR']]) {
      assert.ok(p[l].t[0] === -p[r].t[0], `${e} ${l} x`);
      assert.equal(p[l].t[1], p[r].t[1], `${e} ${l} y`);
      assert.ok(p[l].r[2] === -p[r].r[2], `${e} ${l} rz`);
      assert.deepEqual(p[l].s, p[r].s, `${e} ${l} s`);
    }
  }
});

test('顔を崩さない範囲: 移動は顔の単位の 0.15 以下、まぶたの詰めは 0.5 以上、顎は 0.35 rad 以下(最強の職でも)', () => {
  for (const job of Object.keys(CLASS_EXPRESSION)) {
    for (const e of ALL_EXPRESSIONS) {
      const p = facePose(e, { unit: 1, classKey: job, weight: 1.5 });   // 1 を超える weight は 1 で止まる
      for (const n of FACE_BONES) {
        assert.ok(Math.hypot(...p[n].t) <= 0.15, `${job} ${e} ${n} t`);
        assert.ok(p[n].s[1] >= 0.5 && p[n].s[1] <= 1.2, `${job} ${e} ${n} s`);
        assert.ok(Math.abs(p[n].r[0]) <= 0.35 && Math.abs(p[n].r[2]) <= 0.45, `${job} ${e} ${n} r`);
      }
    }
  }
});

test('職の性格: 全 8 職に値があり、バーサーカーの怒りは剣士より強く、魔導士は控えめ', () => {
  assert.deepEqual(Object.keys(CLASS_EXPRESSION).sort(),
    ['archer', 'archmage', 'battleKnight', 'berserker', 'hawkEye', 'mage', 'rogue', 'warrior']);
  assert.ok(expressionStrength('berserker', 'anger') > expressionStrength('warrior', 'anger'));
  assert.ok(expressionStrength('archmage', 'joy') < 1);
  assert.equal(expressionStrength('unknown', 'joy'), 1);
});

test('遷移: blend の両端は元の値。状態は EXPRESSION_BLEND_TIME で目標へ、hold の後は元の表情へ戻る', () => {
  const a = facePose('neutral', { unit: 0.1 }), b = facePose('anger', { unit: 0.1 });
  assert.deepEqual(blendFacePose(a, b, 0), a);
  assert.deepEqual(blendFacePose(a, b, 1), b);
  const st = createExpressionState('warrior', 0.1);
  st.set('joy');
  st.step(EXPRESSION_BLEND_TIME / 2);
  const mid = st.pose.mouthL.t[1];
  assert.ok(mid > 0 && mid < facePose('joy', { unit: 0.1 }).mouthL.t[1]);
  st.step(EXPRESSION_BLEND_TIME);
  assert.equal(st.cur, 'joy');
  st.set('pain', { hold: 0.3 });
  st.step(0.2);
  assert.equal(st.target, 'pain');
  st.step(0.2);                      // hold 切れ → 元の喜びへ
  assert.equal(st.target, 'joy');
  st.step(1);
  assert.equal(st.cur, 'joy');
  assert.equal(st.set('nope'), false);
});

test('骨格の検査: 顔の骨は任意(有っても無くても ok、余分扱いにしない)', () => {
  assert.ok(checkRigJoints([...RIG_DEFORM_BONES]).ok);
  const r = checkRigJoints([...RIG_DEFORM_BONES, ...RIG_FACE_BONES]);
  assert.ok(r.ok);
  assert.deepEqual(r.face, [...RIG_FACE_BONES]);
  assert.ok(!checkRigJoints([...RIG_DEFORM_BONES, 'tail']).ok);
});

test('顔の骨の駆動: 差分 0 は休めのまま、移動は root の空間の向きで掛かる(頭の骨が回っていても)', () => {
  const root = new THREE.Group();
  const head = new THREE.Bone(); head.name = 'head'; head.position.set(0, 2.2, 0);
  head.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));   // 骨の向き(Blender の骨の軸)が root と違う
  root.add(head);
  const bones = { head };
  for (const [n, x] of [['lidL', -0.05], ['lidR', 0.05], ['jaw', 0]]) {
    const b = new THREE.Bone(); b.name = n;
    head.add(b);
    root.updateMatrixWorld(true);
    // 世界(root)で (x, 2.4, 0.1) に置く
    const w = new THREE.Vector3(x, 2.4, 0.1);
    b.position.copy(head.worldToLocal(w.clone()));
    bones[n] = b;
  }
  root.updateMatrixWorld(true);
  const inst = { root, bones };
  const fd = createFaceDriver(inst);
  assert.ok(fd);
  assert.ok(Math.abs(fd.unit - 0.1) < 1e-9, '顔の単位 = 上まぶたの骨の間隔');
  const p0 = bones.lidL.position.clone();
  fd.apply(facePose('neutral', { unit: fd.unit }));
  assert.ok(bones.lidL.position.distanceTo(p0) < 1e-9);
  const pose = facePose('neutral', { unit: fd.unit });
  pose.lidL = { t: [0, 0.01, 0], r: [0, 0, 0], s: [1, 1, 1] };
  fd.apply(pose);
  root.updateMatrixWorld(true);
  const w = new THREE.Vector3().setFromMatrixPosition(bones.lidL.matrixWorld);
  assert.ok(Math.abs(w.y - 2.41) < 1e-6 && Math.abs(w.x + 0.05) < 1e-6, 'root の +Y へ 1 cm');
  assert.equal(createFaceDriver({ root, bones: { head } }), null, '顔の骨の無い GLB は null');
});
