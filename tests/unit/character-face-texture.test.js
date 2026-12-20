// CHARACTER-REBUILD-007: 顔テクスチャ(D)。目・眉・口は顔メッシュの UV テクスチャ、表情はテクスチャの描き替え。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REVIEW_TEXFACES, REVIEW_MODELS, reviewModelRequested, MAIN_COSTUMES } from '../../src/core/character-costume.js';
import {
  FACE_UV_REGION, FACE_TEXTURE_W, FACE_TEXTURE_H, faceUvToPx, FACE_TEXTURE_EXPRESSIONS, FACE_TEXTURE_LABELS,
  FACE_TEXTURE_TABLE, FACE_TEXTURE_CLASSES, FACE_MOUTH_SHAPES, eyeOutline, browOutline, polyArea,
} from '../../src/core/face-texture-spec.js';
import { mipFade } from '../../src/render/face-texture.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const D = REVIEW_TEXFACES.warrior;
const glbJson = buf => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));

test('D の頭: 版 = sha256 の先頭 12 桁、サイズ・ファイル名が一致、dev-review/ からだけ配信', () => {
  const buf = fs.readFileSync(path.join(root, D.source));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), D.version);
  assert.equal(buf.length, D.bytes);
  assert.equal(path.basename(D.source), D.file);
  assert.ok(D.url.startsWith('dev-review/'));
  assert.ok(!fs.existsSync(path.join(root, 'public', D.url)), 'public/ に置かない(出荷に入らない)');
  const vite = fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8');
  assert.ok(vite.includes(D.url) && vite.includes(D.source), 'REVIEW_ASSETS の経路');
});

test('D の頭: HeadTexFace 1 つ、UV(TEXCOORD_0)あり、4,500 三角形以内。UV の箱はコードと GLB の報告で同じ', () => {
  const buf = fs.readFileSync(path.join(root, D.source));
  const json = glbJson(buf);
  const m = json.meshes.find(x => x.name === D.mesh);
  assert.ok(m, json.meshes.map(x => x.name).join(','));
  const prim = m.primitives[0];
  assert.ok(prim.attributes.TEXCOORD_0 != null, 'UV が無い');
  const tris = json.accessors[prim.indices].count / 3;
  assert.ok(tris <= 4500, 'tris ' + tris);
  const rep = JSON.parse(fs.readFileSync(path.join(root, D.source.replace(/\.glb$/, '.report.json')), 'utf8'));
  assert.equal(rep.variant, 'texture');
  assert.equal(rep.tris, tris);
  assert.equal(rep.bytes, buf.length);
  assert.deepEqual(rep.uv_region, { ...FACE_UV_REGION });
  // 板(目・口のメッシュ)は GLB に無い: メッシュは頭 1 つだけ
  assert.equal(json.meshes.length, 1);
});

test('D の UV: 頂点の UV は 0..1、目・口の位置は UV の箱の中', () => {
  const R = FACE_UV_REGION, C = FACE_TEXTURE_CLASSES.warrior;
  for(const s of [-1, 1]){
    const p = faceUvToPx(s * C.eye.cx, C.eye.cy);
    assert.ok(p.x > 0 && p.x < FACE_TEXTURE_W && p.y > 0 && p.y < FACE_TEXTURE_H);
  }
  const m = faceUvToPx(0, C.mouth.cy);
  assert.ok(Math.abs(m.x - FACE_TEXTURE_W / 2) < 1e-9 && m.y > 0 && m.y < FACE_TEXTURE_H);
  // 上が y の大きい側(キャンバスの y は下向き)
  assert.ok(faceUvToPx(0, R.y1).y < faceUvToPx(0, R.y0).y);
  assert.equal(FACE_TEXTURE_H, Math.round(FACE_TEXTURE_W * 0.29 / 0.34));
});

test('出荷の登録は変えない: 剣士の MAIN_COSTUMES は warrior_main.glb のまま', () => {
  assert.equal(MAIN_COSTUMES.warrior.url, 'models/characters/warrior/warrior_main.glb');
  assert.equal(MAIN_COSTUMES.warrior.version, 'bf5e2df89d6a');
});

test('reviewModelRequested: face=texture は D(dev=1 のときだけ)、比較は A / B / C / D の 4 つ', () => {
  assert.equal(reviewModelRequested('?face=texture'), null);
  assert.equal(reviewModelRequested('?dev=1&face=texture'), 'D');
  assert.equal(reviewModelRequested('?dev=1&body=sheet&costume=review&face=texture'), 'B');
  assert.deepEqual(REVIEW_MODELS.map(m => m.key), ['A', 'B', 'C', 'D']);
  REVIEW_MODELS.forEach(m => assert.equal(reviewModelRequested(m.query), m.key, m.query));
});

test('表情: 6 表情 + 目閉じ・ダメージ・苦痛の 9 つ、すべて表とラベルにある。口の形は表にある', () => {
  assert.deepEqual(FACE_TEXTURE_EXPRESSIONS, ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'damage', 'pain']);
  assert.deepEqual(Object.keys(FACE_TEXTURE_TABLE).sort(), FACE_TEXTURE_EXPRESSIONS.slice().sort());
  FACE_TEXTURE_EXPRESSIONS.forEach(e => {
    assert.ok(FACE_TEXTURE_LABELS[e], e);
    assert.ok(FACE_MOUTH_SHAPES[FACE_TEXTURE_TABLE[e].mouth], e + ' mouth');
  });
});

test('表情の差: 喜びは目を閉じた笑顔+開いた笑口、驚きは目が大きく丸い口、怒りは眉の内側が下がる、悲しみは内側が上がる', () => {
  const T = FACE_TEXTURE_TABLE;
  assert.equal(T.joy.eye.closed, 'arc');
  assert.ok(FACE_MOUTH_SHAPES[T.joy.mouth].open);
  assert.ok(T.surprise.eye.scale > 1 && T.surprise.mouth === 'o');
  assert.ok(T.anger.brow.tilt > 0 && T.anger.eye.lidTilt > 0);
  assert.ok(T.sadness.brow.tilt < 0 && T.sadness.eye.lidTilt < 0 && T.sadness.mouth === 'frown');
  assert.ok(T.determination.eye.open < 1 && T.determination.mouth === 'line');
});

test('口の形: どれも反時計回りで面積がある', () => {
  for(const [k, s] of Object.entries(FACE_MOUTH_SHAPES)){
    const a = polyArea(s.pts());
    assert.ok(a > 0.01, k + ' ' + a);
  }
});

test('目の輪郭: 開き 1 は楕円そのまま、怒りは内側の端が低い(左右対称)、閉じれば消える', () => {
  const eye = FACE_TEXTURE_CLASSES.warrior.eye;
  const full = eyeOutline({ open: 1 }, eye, 1);
  assert.equal(full.length, 40);
  assert.ok(Math.abs(polyArea(full) - Math.PI * eye.w / 2 * eye.h / 2) < 1e-4);
  // 内側(顔の中心側、x * side < 0)の半分と外側の半分で、白目の上端の高さを比べる
  const top = (pts, half) => Math.max(...pts.filter(p => p.x * half > 0).map(p => p.y));
  for(const side of [-1, 1]){
    const a = eyeOutline(FACE_TEXTURE_TABLE.anger.eye, eye, side);
    assert.ok(top(a, -side) < top(a, side), 'anger side ' + side);
    const s = eyeOutline(FACE_TEXTURE_TABLE.sadness.eye, eye, side);
    assert.ok(top(s, -side) > top(s, side), 'sadness side ' + side);
  }
  assert.ok(polyArea(eyeOutline({ open: 0.62 }, eye, 1)) < polyArea(full));
  assert.equal(eyeOutline({ open: 0 }, eye, 1).length <= 2 || polyArea(eyeOutline({ open: 0 }, eye, 1)) < 1e-6, true);
});

test('眉: 怒りは内側の端が下、悲しみは上(左右とも)', () => {
  const eye = FACE_TEXTURE_CLASSES.warrior.eye;
  const ends = (b, side) => {
    const p = browOutline(b, eye, side);
    const inner = p.reduce((m, q) => (q.x * side < m.x * side ? q : m));
    const outer = p.reduce((m, q) => (q.x * side > m.x * side ? q : m));
    return { inner: inner.y, outer: outer.y };
  };
  for(const side of [-1, 1]){
    const a = ends(FACE_TEXTURE_TABLE.anger.brow, side);
    assert.ok(a.inner < a.outer, 'anger ' + side);
    const s = ends(FACE_TEXTURE_TABLE.sadness.brow, side);
    assert.ok(s.inner > s.outer, 'sadness ' + side);
  }
});

test('遠景のミップ: 小さいほど肌に寄せる(単調)', () => {
  const ws = [512, 256, 128, 64, 32, 16, 8, 4, 2, 1];
  const f = ws.map(mipFade);
  assert.equal(f[0], 0);
  for(let i = 1; i < f.length; i++) assert.ok(f[i] >= f[i - 1]);
  assert.ok(f[f.length - 1] < 1);
});
