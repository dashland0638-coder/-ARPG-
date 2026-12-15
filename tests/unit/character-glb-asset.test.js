// CHARACTER-PIPELINE-001(DEC-055)の単体テスト: Blender で書き出した剣士の新メイン衣装(GLB)の構造を、
// ゲームを起動せずに Node で読んで確かめる(tools/blender/sfchar/inspect.py と同じ検査の JS 版)。
//   ・骨が SF-Humanoid-L1 の 16 本で、休めの位置(逆バインド行列の逆)が共通骨格の式と一致する
//   ・本体 / LOD1 / LOD2 / 武器の 4 メッシュ、Material 1 つ、テクスチャ 1024 以下、容量・三角形がモバイルの予算内
//   ・武器は握りが原点、刃が +Y(レガシーの武器の枠と同じ向き)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAIN_COSTUMES } from '../../src/core/character-costume.js';
import { RIG_BONE_NAMES, rigRestPositions, rigRestMismatch } from '../../src/core/character-rig.js';
import { makeBodyStandardRow } from '../../src/core/body-proportion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const entry = MAIN_COSTUMES.warrior;
const file = path.join(root, 'public', entry.url);

function readGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'glTF マジック');
  assert.equal(buf.readUInt32LE(4), 2, 'glTF 2.0');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const body = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8'));
    else if (type === 0x004e4942) bin = body;
    off += 8 + len;
  }
  return { json, bin };
}
function accessorFloats(g, i) {
  const a = g.json.accessors[i], bv = g.json.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  assert.equal(a.componentType, 5126);
  const start = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * 4;
  const out = [];
  for (let k = 0; k < a.count; k++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(g.bin.readFloatLE(start + k * stride + c * 4));
    out.push(row);
  }
  return out;
}
function imageSize(bytes, mime) {
  if (mime === 'image/png') return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  // JPEG: SOFn マーカーを探す
  let o = 2;
  while (o < bytes.length) {
    if (bytes[o] !== 0xff) { o++; continue; }
    const m = bytes[o + 1], len = bytes.readUInt16BE(o + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [bytes.readUInt16BE(o + 7), bytes.readUInt16BE(o + 5)];
    o += 2 + len;
  }
  return null;
}
// 列優先の 4x4 の逆行列の平行移動(剛体 + 一様な拡大のみを想定: 逆バインド行列は Blender の骨の行列の逆)
function invTranslation(m) {
  const R = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const t = [m[12], m[13], m[14]];
  // inv(M) の平行移動 = −R⁻¹ t。R は直交 × s なので R⁻¹ = Rᵀ / s²
  const s2 = R[0][0] ** 2 + R[1][0] ** 2 + R[2][0] ** 2;
  return [0, 1, 2].map(i => -(R[0][i] * t[0] + R[1][i] * t[1] + R[2][i] * t[2]) / s2);
}

const buf = fs.readFileSync(file);
const g = readGlb(buf);

test('容量・メッシュ・Material・テクスチャがモバイルの予算内', () => {
  const B = entry.budget;
  assert.ok(buf.length <= B.bytes, `GLB ${buf.length} B ≤ ${B.bytes}`);
  const meshNodes = g.json.nodes.filter(n => n.mesh !== undefined);
  assert.equal(meshNodes.length, B.meshes, '本体 / LOD1(ゲームの距離)/ LOD2(壁越しの影)/ 武器');
  const names = meshNodes.map(n => n.name).sort();
  assert.deepEqual(names, ['warrior_main_body', 'warrior_main_body_LOD1', 'warrior_main_body_LOD2', entry.weaponNode].sort());
  assert.equal(g.json.materials.length, B.materials, 'Material 1 つ(1 枚のアトラス)');
  const tris = {};
  for (const n of meshNodes) {
    tris[n.name] = g.json.meshes[n.mesh].primitives.reduce((s, p) => s + g.json.accessors[p.indices].count / 3, 0);
    for (const p of g.json.meshes[n.mesh].primitives) assert.equal(p.material, 0);
  }
  assert.ok(tris.warrior_main_body + tris[entry.weaponNode] <= B.tris, `LOD0 ${tris.warrior_main_body + tris[entry.weaponNode]} ≤ ${B.tris}`);
  assert.ok(tris.warrior_main_body_LOD1 <= B.lod1Tris, `LOD1 ${tris.warrior_main_body_LOD1} ≤ ${B.lod1Tris}`);
  assert.ok(tris.warrior_main_body_LOD2 <= B.lod2Tris, `LOD2 ${tris.warrior_main_body_LOD2} ≤ ${B.lod2Tris}`);
  // ゲームの距離の 1 体(本体 LOD1 + 輪郭線 LOD2 + 壁越しの影 LOD2 + 剣 × 3)が三角形の上限 35,000(DEC-048 E-2)に収まる。
  // 近景(本体 LOD0 + 輪郭線 LOD1)も上限の内
  const inGame = tris.warrior_main_body_LOD1 + 2 * tris.warrior_main_body_LOD2 + 3 * tris[entry.weaponNode];
  const near = tris.warrior_main_body + tris.warrior_main_body_LOD1 + tris.warrior_main_body_LOD2 + 3 * tris[entry.weaponNode];
  assert.ok(near <= 50000, `近景の 1 体 ${near}`);
  assert.ok(inGame <= 35000, `ゲームの距離の 1 体 ${inGame} ≤ 35,000`);
  assert.ok(tris.warrior_main_body > 15000, '造形の密度(単純な形の組み合わせではない)');
  const mat = g.json.materials[0], pbr = mat.pbrMetallicRoughness;
  assert.ok(pbr.baseColorTexture && pbr.metallicRoughnessTexture && mat.normalTexture, '色・粗さ/金属度・法線のテクスチャ');
  for (const im of g.json.images) {
    const bv = g.json.bufferViews[im.bufferView];
    const bytes = g.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const [w, h] = imageSize(bytes, im.mimeType);
    assert.ok(w <= B.textureMax && h <= B.textureMax, `${im.name} ${w}x${h}`);
  }
});

test('骨: SF-Humanoid-L1 の 16 本、休めの位置が共通骨格の式(剣士の BUILD)と一致する', () => {
  assert.equal(g.json.skins.length, 1);
  const skin = g.json.skins[0];
  const names = skin.joints.map(j => g.json.nodes[j].name);
  assert.deepEqual(names.slice().sort(), RIG_BONE_NAMES.slice().sort());
  const ibm = accessorFloats(g, skin.inverseBindMatrices);
  const P = rigRestPositions(makeBodyStandardRow('warrior'));
  names.forEach((n, i) => {
    const t = invTranslation(ibm[i]);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(t[c] - P[n][c]) < 2e-3, `${n}[${c}] ${t[c].toFixed(4)} ≈ ${P[n][c]}`);
  });
  // 本体と LOD1 は同じ骨格で曲がる。武器は骨を持たない(レガシーの武器の枠に入る)
  for (const n of g.json.nodes.filter(n => n.mesh !== undefined)) {
    if (n.name === entry.weaponNode) assert.equal(n.skin, undefined);
    else assert.equal(n.skin, 0, n.name);
  }
});

test('K0: 出荷中の GLB の休めの位置はゲームの剣士の体の行と合う。体の行だけ変わると取り付けを拒む(rigRestMismatch)', () => {
  const skin = g.json.skins[0];
  const names = skin.joints.map(j => g.json.nodes[j].name);
  const ibm = accessorFloats(g, skin.inverseBindMatrices);
  const rest = {};
  names.forEach((n, i) => { rest[n] = invTranslation(ibm[i]); });
  const B = makeBodyStandardRow('warrior');
  assert.deepEqual(rigRestMismatch(rest, B), [], 'ゲームの剣士の体の行(BUILD.warrior = 5.0 の共通基準)で付く');
  // 脚の長さだけ変えた行(設定画の体のような変更): 膝・足首より上の骨がずれ、付けない
  const longer = Object.assign({}, B, { thighLen: B.thighLen - 0.10, calfLen: B.calfLen + 0.10 });
  const bad = rigRestMismatch(rest, longer).map(m => m.bone);
  assert.ok(bad.includes('kneeL') && bad.includes('kneeR'), bad.join(','));
  assert.ok(!bad.includes('hipL') && !bad.includes('ankleL'), '股関節と足首のピボットは同じ位置');
});

test('武器: 握りが原点、刃が +Y、幅は X(レガシーの大剣と同じ向き・同じくらいの長さ)', () => {
  const node = g.json.nodes.find(n => n.name === entry.weaponNode);
  assert.ok(!node.translation || node.translation.every(v => Math.abs(v) < 1e-6), '原点に置く');
  assert.ok(!node.rotation || Math.abs(node.rotation[3]) > 0.999999, '回転なし');
  const pos = g.json.accessors[g.json.meshes[node.mesh].primitives[0].attributes.POSITION];
  assert.ok(pos.min[1] < -0.15 && pos.min[1] > -0.4, `柄頭 ${pos.min[1]}`);
  assert.ok(pos.max[1] > 1.2 && pos.max[1] < 1.8, `切っ先 ${pos.max[1]}`);
  assert.ok(pos.max[0] - pos.min[0] < 0.7 && pos.max[2] - pos.min[2] < 0.15, '鍔の幅・刃の厚み');
});

test('本体の大きさ: 足元 y≈0、背丈 ≈ 2.54(5 頭身、レガシーと同じ)、正面は +Z', () => {
  const node = g.json.nodes.find(n => n.name === 'warrior_main_body');
  const pos = g.json.accessors[g.json.meshes[node.mesh].primitives[0].attributes.POSITION];
  assert.ok(Math.abs(pos.min[1]) < 0.03, `足元 ${pos.min[1]}`);
  assert.ok(pos.max[1] > 2.45 && pos.max[1] < 2.75, `背丈(髪の先端を含む) ${pos.max[1]}`);
  assert.ok(pos.max[2] > -pos.min[2] - 0.15, '前(+Z)の方が出ている = 顔・つま先が +Z');
  assert.ok(Math.abs(pos.max[0] + pos.min[0]) < 0.05, '左右対称の範囲');
});

test('版の固定: MAIN_COSTUMES.warrior.version は出荷 GLB の sha256 の先頭、ノードの sf_costume は衣装 id と一致する', async () => {
  const { createHash } = await import('node:crypto');
  const sha = createHash('sha256').update(buf).digest('hex');
  assert.equal(entry.version && entry.version.length, 12, 'version は sha256 の先頭 12 桁');
  assert.ok(sha.startsWith(entry.version),
    `GLB が更新されたのに version が古い: version=${entry.version} sha256=${sha.slice(0, 12)}`);
  const ids = new Set((g.json.nodes || []).map(n => n.extras && n.extras.sf_costume).filter(Boolean));
  assert.deepEqual([...ids], [entry.id], 'GLB に別の衣装 id が混ざっていない');
});
