// VISUAL-REBUILD-001 VR-2a(DEC-049)の単体テスト: src/core/body-shape-vr2.js の断面と段の表。
// Run with `npm run test:unit`。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { roundSection, VR2_SECTIONS, vr2Sections, vr2MaxWidthMul, vr2MaxDepthMul } from '../../src/core/body-shape-vr2.js';
import { makeLoft } from '../../src/render/lowpoly-primitives.js';
import { makeBodyStandardRow } from '../../src/core/body-proportion.js';

// x-z 平面の符号付き面積(makeBodyProfile と同じ巻き順なら同じ符号)
const area = pts => pts.reduce((a, [x, z], i) => { const [x2, z2] = pts[(i + 1) % pts.length]; return a + x*z2 - x2*z; }, 0) / 2;
const oldProfile = (hw, hd) => { const cw = hw*0.6; return [[-cw,-hd],[cw,-hd],[hw,0],[cw,hd],[-cw,hd],[-hw,0]]; };

test('roundSection: 点の数・最大の幅と奥行き・巻き順が makeBodyProfile と同じ', () => {
  const p = roundSection(0.2, 0.1, { n:14 });
  assert.equal(p.length, 14);
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
  assert.ok(Math.abs(Math.max(...xs) - 0.2) < 0.01 && Math.abs(Math.min(...xs) + 0.2) < 0.01, '左右の半幅');
  assert.ok(Math.max(...zs) <= 0.1 + 1e-9 && Math.min(...zs) >= -0.1 - 1e-9, '前後の半奥行き');
  assert.equal(Math.sign(area(p)), Math.sign(area(oldProfile(0.2, 0.1))), '巻き順(外向きの法線)');
  const q = roundSection(0.2, 0.1, { n:14, front:1.2, back:0.8 });
  assert.ok(Math.max(...q.map(v => v[1])) > Math.abs(Math.min(...q.map(v => v[1]))), '前の倍率で前へ厚く');
  // 指数が大きいほど面が平ら(45°の点が外へ出る)
  const r2 = roundSection(1, 1, { n:8, p:2 }), r3 = roundSection(1, 1, { n:8, p:3 });
  assert.ok(Math.hypot(...r3[0]) > Math.hypot(...r2[0]), "-135° の点");
});

test('段の表: 点 12〜14・段 6〜9、y は 0 → 1 の昇順', () => {
  for (const [part, t] of Object.entries(VR2_SECTIONS)) {
    assert.ok(t.n >= 12 && t.n <= 16, `${part}: 点 ${t.n}`);
    assert.ok(t.rings.length >= 6 && t.rings.length <= 9, `${part}: 段 ${t.rings.length}`);
    assert.equal(t.rings[0].y, 0); assert.equal(t.rings.at(-1).y, 1);
    for (let i = 1; i < t.rings.length; i++) assert.ok(t.rings[i].y > t.rings[i-1].y, `${part}: 段 ${i} が昇順`);
  }
});

test('Loft にすると閉じた立体(体積が正・全段が同じ点の数)', () => {
  const B = makeBodyStandardRow('warrior');
  const cases = {
    torso: { width:B.chest, depth:B.chest, height:B.height },
    pelvis: { width:B.hipR, depth:B.hipR, height:B.pelvisH, topW:B.chest*0.6, topD:B.chest*0.53 },
    thigh: { width:B.thigh, depth:B.thigh, height:B.thighLen },
    calf: { width:B.calf, depth:B.calf, height:B.calfLen },
    upperArm: { width:B.upper, depth:B.upper, height:B.upperLen },
    forearm: { width:B.forearm, depth:B.forearm, height:B.foreLen },
  };
  for (const [part, o] of Object.entries(cases)) {
    const geo = makeLoft({ sections: vr2Sections(part, o), closedTop:true, closedBottom:true });
    const pos = geo.attributes.position, idx = geo.index.array;
    let vol = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < idx.length; i += 3) {
      a.fromBufferAttribute(pos, idx[i]); b.fromBufferAttribute(pos, idx[i+1]); c.fromBufferAttribute(pos, idx[i+2]);
      vol += a.dot(b.clone().cross(c)) / 6;
    }
    assert.ok(vol > 0, `${part}: 外向きの閉じた立体(体積 ${vol})`);
    geo.computeBoundingBox();
    const h = geo.boundingBox.max.y - geo.boundingBox.min.y;
    assert.ok(Math.abs(h - o.height) < 1e-6, `${part}: 長さは BUILD のまま`);
  }
});

test('つながり: 骨盤の上端は胴の下端と同じ形、骨盤の最大幅は太腿の付け根の外側を覆う(leg root outside pelvis が起きない)', () => {
  const B = makeBodyStandardRow('warrior');
  const topW = B.chest*0.62*0.97;
  const pel = vr2Sections('pelvis', { width:B.hipR, depth:B.hipR, height:B.pelvisH, topW, topD:0.1 });
  const top = pel.at(-1).points;
  assert.ok(Math.abs(Math.max(...top.map(p => p[0])) - topW) < 1e-3, '骨盤の上端 = 胴の腰の段(段差なし)');
  const pelvisHalf = B.hipR * vr2MaxWidthMul('pelvis');
  const thighOuter = B.stanceW + B.thigh * VR2_SECTIONS.thigh.rings.at(-1).w;
  assert.ok(pelvisHalf >= thighOuter, `骨盤の半幅 ${pelvisHalf.toFixed(3)} ≥ 太腿の付け根の外側 ${thighOuter.toFixed(3)}`);
});

test('外形は今の体の外形からはみ出さない(衣装の内側に収める。+5% まで)', () => {
  // 今の表(05-rendering-rig.js の *_SECTION_RATIOS)の最大の幅の倍率
  const OLD_MAX = { torso:1.15, pelvis:1.10, thigh:1.10, calf:1.05, upperArm:1.00, forearm:1.00 };
  for (const [part, m] of Object.entries(OLD_MAX)) {
    assert.ok(vr2MaxWidthMul(part) <= m * 1.05, `${part}: ${vr2MaxWidthMul(part)} ≤ ${m}×1.05`);
  }
  // 奥行き(前の胸・後ろのお尻・ふくらはぎの山を含む)も同じ。今の表の最大の depthMul
  const OLD_MAX_D = { torso:0.90, pelvis:0.95, thigh:0.95, calf:0.92, upperArm:0.88, forearm:0.87 };
  for (const [part, m] of Object.entries(OLD_MAX_D)) {
    assert.ok(vr2MaxDepthMul(part) <= m * 1.05, `${part} の奥行き: ${vr2MaxDepthMul(part).toFixed(3)} ≤ ${m}×1.05`);
  }
});
