// CHARACTER-REBUILD-010 / NEXT: 新世代の剣士・盗賊(比較の E、REVIEW_NEXT)。
// 作業用の資産だけ: 版・サイズ・骨・上限(三角形・材質・テクスチャ・容量)と、表情の絵の並びを実物と照合する。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { REVIEW_NEXT, REVIEW_COSTUMES, MAIN_COSTUMES, reviewNextRequested, nextLookOn, reviewCostumeDef, reviewModelRequested, reviewCostumeRequested } from '../../src/core/character-costume.js';
import { ATLAS_FACE_EXPRESSIONS, ATLAS_FACE_COLS, atlasFaceOffset } from '../../src/core/atlas-face-spec.js';
import { FACE_TEXTURE_EXPRESSIONS } from '../../src/core/face-texture-spec.js';
import { checkRigJoints } from '../../src/core/character-rig.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
await MeshoptDecoder.ready;
for (const KEY of ['warrior', 'rogue', 'archer']) {
const R = REVIEW_NEXT[KEY];
const buf = fs.readFileSync(path.join(root, R.source));
const len = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
const raw = buf.subarray(20 + len + 8);
// 詰めた頂点・面(EXT_meshopt_compression)を、ゲームと同じ部品で展開する
const bin = Buffer.alloc(json.bufferViews.reduce((n, v) => n + v.byteLength + 16, 0));
{ let at = 0; json.bufferViews = json.bufferViews.map(v => {
  const x = v.extensions && v.extensions.EXT_meshopt_compression, out = bin.subarray(at, at + v.byteLength);
  if (x) { const t = new Uint8Array(v.byteLength); MeshoptDecoder.decodeGltfBuffer(t, x.count, x.byteStride, raw.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength), x.mode, x.filter); out.set(t); }
  else out.set(raw.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const r = { ...v, byteOffset: at }; at += (v.byteLength + 15) & ~15; return r;
}); }
const tris = m => m.primitives.reduce((n, p) => n + json.accessors[p.indices].count / 3, 0);
const mesh = re => json.meshes.filter(m => re.test(m.name));

test(KEY + ': 版 = sha256 の先頭 12 桁、サイズ・ファイル名・衣装の名前が一致', () => {
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), R.version);
  assert.equal(buf.length, R.bytes);
  assert.equal(path.basename(R.source), R.file);
  assert.ok(json.nodes.some(n => n.extras && n.extras.sf_costume === R.id));
});

test(KEY + ': 通常プレイの資産(public/)。古い新メインの登録とは別', () => {
  assert.equal(R.source, 'public/' + R.url);
  assert.ok(fs.existsSync(path.join(root, R.source)));
  assert.ok(!Object.values(MAIN_COSTUMES).some(m => m.id === R.id || m.url === R.url));
  assert.notEqual(REVIEW_COSTUMES.warrior.id, R.id);
});

test(KEY + ': 通常プレイと ?dev=1 はいつも新しい姿。?dev=1 の時だけ、ほかの姿を選ぶ URL で外せる', () => {
  for (const s of ['', undefined, '?dev=1', '?dev=1&body=sheet&costume=next', '?dev=1&costume=next', '?costume=old', '?body=sheet', '?face=hybrid']) {
    assert.equal(nextLookOn(s), true, String(s));
    assert.equal(reviewCostumeDef(s, KEY), R, String(s));
  }
  for (const s of ['?dev=1&costume=old', '?dev=1&costume=legacy', '?dev=1&costume=main', '?dev=1&body=sheet&costume=review', '?dev=1&face=hybrid', '?dev=1&face=texture', '?dev=1&body=sheet']) {
    assert.equal(nextLookOn(s), false, s);
    assert.notEqual(reviewCostumeDef(s, KEY), R, s);
  }
});

test(KEY + ': 比較の帯・切り替えの URL(E)は dev=1・body=sheet・costume=next が揃った時だけ', () => {
  const q = '?dev=1&body=sheet&costume=next';
  assert.equal(reviewNextRequested(q), true);
  assert.equal(reviewCostumeRequested(q), false);
  assert.equal(reviewModelRequested(q), 'E');
  for (const s of ['', '?costume=next', '?body=sheet&costume=next', '?dev=1&costume=next', '?dev=1', undefined]) {
    assert.equal(reviewNextRequested(s), false, String(s));
    assert.equal(reviewModelRequested(s), null, String(s));
  }
  assert.equal(reviewCostumeDef('?dev=1&body=sheet&costume=review'), REVIEW_COSTUMES.warrior);
});

test(KEY + ': 骨: SF-Humanoid-L1 と同じ(今のモーションで動く)。どのメッシュも同じ骨', () => {
  for (const s of json.skins) {
    const r = checkRigJoints(s.joints.map(j => json.nodes[j].name));
    assert.ok(r.ok, JSON.stringify(r));
  }
});

test(KEY + ': 上限: 三角形(LOD0 / 1 / 2)・材質・メッシュ・テクスチャの大きさ・容量', () => {
  const B = R.budget;
  const near = mesh(/^(?!.*_LOD)/).reduce((n, m) => n + tris(m), 0);
  assert.ok(near <= B.tris, 'LOD0 ' + near);
  assert.ok(tris(mesh(/_LOD1$/)[0]) <= B.lod1Tris);
  assert.ok(tris(mesh(/_LOD2$/)[0]) <= B.lod2Tris);
  assert.ok(json.materials.length <= B.materials);
  assert.ok(json.meshes.length <= B.meshes);
  assert.ok(buf.length <= B.bytes);
  let big = 0;
  for (const im of json.images) {
    const v = json.bufferViews[im.bufferView], d = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    let w = 0, h = 0;   // JPEG の SOF
    if (d.toString('latin1', 0, 4) === 'RIFF' && d.toString('latin1', 12, 16) === 'VP8 ') { w = d.readUInt16LE(26) & 0x3fff; h = d.readUInt16LE(28) & 0x3fff; }   // WebP
    else for (let i = 2; i < d.length;) {
      if (d[i] !== 0xff) break;
      if (d[i + 1] >= 0xc0 && d[i + 1] <= 0xc2) { h = d.readUInt16BE(i + 5); w = d.readUInt16BE(i + 7); break; }
      i += 2 + d.readUInt16BE(i + 2);
    }
    assert.ok(w > 0 && Math.max(w, h) <= B.textureMax, `${im.name} ${w}x${h}`);
    big = Math.max(big, w, h);
  }
  assert.equal(big, B.textureMax);   // 下書き(--draft、1024)を登録しない
});

test(KEY + ': 顔: 別メッシュで、UV は最初の絵の枠(左上 1/3)の中だけ。表情はずらすだけ', () => {
  const f = mesh(/_face$/);
  assert.equal(f.length, 1);
  const a = json.accessors[f[0].primitives[0].attributes.TEXCOORD_0];
  const k = a.normalized ? (a.componentType === 5123 ? 65535 : 255) : 1;
  const v = json.bufferViews[a.bufferView], off = (v.byteOffset || 0) + (a.byteOffset || 0);
  const size = a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1, stride = v.byteStride || size * 2;
  for (let i = 0; i < a.count; i++) for (const c of [0, 1]) {
    const p = off + i * stride + c * size;
    const x = (size === 4 ? bin.readFloatLE(p) : size === 2 ? bin.readUInt16LE(p) : bin[p]) / k;
    assert.ok(x >= 0 && x <= 1 / 3 + 1e-4, `uv ${x}`);
  }
});

test(KEY + ': 表情の並びは絵を描くスクリプトと同じ 9 種。D と同じ名前で呼べる', () => {
  const py = fs.readFileSync(path.join(root, 'tools/blender/nextgen/facepaint.py'), 'utf8');
  const m = py.match(/EXPRESSIONS\s*=\s*\(([^)]*)\)/);
  assert.ok(m);
  assert.deepEqual([...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]), [...ATLAS_FACE_EXPRESSIONS]);
  assert.deepEqual([...ATLAS_FACE_EXPRESSIONS].sort(), [...FACE_TEXTURE_EXPRESSIONS].sort());
  assert.equal(ATLAS_FACE_EXPRESSIONS.length, ATLAS_FACE_COLS ** 2);
  const seen = new Set(ATLAS_FACE_EXPRESSIONS.map(e => atlasFaceOffset(e).map(v => Math.round(v * 3)).join()));
  assert.equal(seen.size, 9);
  assert.deepEqual(atlasFaceOffset('unknown'), [0, 0]);
});

const CT = { 5126: ['readFloatLE', 4, 1], 5122: ['readInt16LE', 2, 32767], 5120: ['readInt8', 1, 127] };
const vec3 = i => {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], [fn, size, max] = CT[a.componentType], st = v.byteStride || size * 3;
  return Array.from({ length: a.count }, (_, k) => [0, 1, 2].map(c => bin[fn]((v.byteOffset || 0) + (a.byteOffset || 0) + k * st + c * size) / (a.normalized ? max : 1)));
};

test(KEY + ': 顔と首側の境目: ゲームで見える本体(LOD0・LOD1)の法線が顔と揃っている(あごの線にギザギザの影が出ない)', () => {
  const at = m => m.primitives[0].attributes, face = at(mesh(/face$/)[0]), P = vec3(face.POSITION), N = vec3(face.NORMAL);
  for (const m of mesh(/_body/).filter(m => !/_LOD2/.test(m.name))) {
    const bp = vec3(at(m).POSITION), bn = vec3(at(m).NORMAL);
    let n = 0;
    const places = new Set();
    P.forEach((p, i) => {
      if (p[1] > 2.33) return;                                                      // あごの線だけ(上は髪の下)
      const near = bp.map((q, k) => [k, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])]).filter(x => x[1] < 0.0005);
      if (!near.length) return;
      n++; places.add(p.map(x => x.toFixed(4)).join());
      const best = Math.max(...near.map(([k]) => (bn[k][0] * N[i][0] + bn[k][1] * N[i][1] + bn[k][2] * N[i][2]) / Math.hypot(...bn[k]) / Math.hypot(...N[i])));
      assert.ok(best > Math.cos(8 * Math.PI / 180), `${m.name} ${p.map(x => x.toFixed(3))} ${(Math.acos(Math.min(1, best)) * 180 / Math.PI).toFixed(1)}`);
    });
    // 立体から作った顔(facesculpt.py)の縁は、この高さより下で 27 点。1 点でも首側と離れたら隙間になる
    if (KEY === 'warrior') assert.equal(places.size, 27, m.name);
    else assert.ok(n >= 40, m.name + ' ' + n);
  }
});
}

test('新しい姿の職は剣士・盗賊・弓師・魔法使いだけ。ほかの職は今の姿のまま', () => {
  const q = '?dev=1&body=sheet&costume=next';
  assert.deepEqual(Object.keys(REVIEW_NEXT).sort(), ['archer', 'mage', 'rogue', 'warrior']);
  for (const k of ['wanderer']) assert.equal(reviewCostumeDef(q, k), null, k);
  assert.equal(MAIN_COSTUMES.rogue.url, null); assert.equal(MAIN_COSTUMES.archer.url, null); assert.equal(MAIN_COSTUMES.mage.url, null);   // 本番の登録は空のまま
});
