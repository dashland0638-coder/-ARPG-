// CHARACTER-REBUILD-009: 剣士の顔(D 方式 = 顔テクスチャ)を通常プレイへ(22-warrior-face.js)。
// 頭の GLB(UV 付き)・顔のテクスチャの表・表情の差・後頭部に顔が出ないこと(PR #171 の 007 / 008 の試験を出荷の頭に向けて)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  FACE_UV_REGION, FACE_TEXTURE_W, FACE_TEXTURE_H, faceUvToPx, FACE_TEXTURE_EXPRESSIONS, FACE_TEXTURE_LABELS,
  FACE_TEXTURE_TABLE, FACE_TEXTURE_CLASSES, FACE_MOUTH_SHAPES, eyeOutline, browOutline, polyArea,
  faceExpressionFor, faceClassProblems,
} from '../../src/core/face-texture-spec.js';
import { mipFade } from '../../src/render/face-texture.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const part = fs.readFileSync(path.join(root, 'src/legacy/parts/22-warrior-face.js'), 'utf8');
const pick = k => { const m = new RegExp(k + ": '([^']+)'").exec(part); return m && m[1]; };
const D = {
  mesh: pick('mesh'), version: pick('version'), url: pick('url'),
  bytes: +(/bytes: (\d+)/.exec(part) || [])[1],
  source: 'art/characters/warrior/texface/warrior_texface_head.glb',   // Blender の出力(.blend が編集の正本)
};
const shipped = () => fs.readFileSync(path.join(root, 'public', D.url));
const glbJson = buf => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));

test('出荷の頭: public/ の GLB は Blender の出力と同じ。版 = sha256 の先頭 12 桁、サイズが一致。.blend(編集の正本)がある', () => {
  const buf = shipped();
  assert.ok(buf.equals(fs.readFileSync(path.join(root, D.source))), 'public/ と art/ が同じ');
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), D.version);
  assert.equal(buf.length, D.bytes);
  assert.ok(fs.existsSync(path.join(root, D.source.replace(/\.glb$/, '.blend'))));
  assert.equal(D.mesh, 'HeadTexFace');
});

test('戻し方が残っている: WARRIOR_TEXFACE_ON と ?face=legacy。読めない時は今までの顔のまま(姿を消さない)・失敗を知らせる', () => {
  assert.match(part, /const WARRIOR_TEXFACE_ON = (true|false);/);
  assert.match(part, /get\('face'\) !== 'legacy'/);
  assert.match(part, /console\.error\('\[warrior-face\]/);
  // 板の目・口を隠すのは、顔のテクスチャを作れた後だけ
  const iDrv = part.indexOf('createFaceTexture({'), iHide = part.indexOf('m.visible = false');
  assert.ok(iDrv > 0 && iHide > iDrv);
  // 剣士の主人公の姿だけ(転身中・他の職は替えない)
  assert.match(part, /classDef\.key !== 'warrior' \|\| classDef\.charKey/);
});

test('勝利の顔は結果画面の前に 1.2 秒。結果画面を出す処理(報酬・表示の中身)は呼び出し元のまま', () => {
  assert.match(part, /const VICTORY_FACE_SEC = 1\.2;/);
  const ui = fs.readFileSync(path.join(root, 'src/legacy/parts/12-progression-ui.js'), 'utf8');
  assert.match(ui, /withVictoryFace\(\(\)=> document\.getElementById\('clear-overlay'\)\.classList\.add\('active'\), boss !== UI_PREVIEW_BOSS\);/);
  assert.equal((ui.match(/clear-overlay'\)\.classList\.add\('active'\)/g) || []).length, 1, '結果画面を出す所は 1 つ');
  // 寄りの間は会話を送らない(終わった会話の終わりの処理で入力が戻らない)。タイトル・新しいゲームで待ちを捨てる
  assert.match(ui, /if\(victoryFaceActive\(\)\) return;/);
  assert.match(fs.readFileSync(path.join(root, 'src/legacy/parts/10-input.js'), 'utf8'), /function returnToTitle\(\)\{\s*cancelVictoryFace\(\);/);
  assert.match(fs.readFileSync(path.join(root, 'src/legacy/parts/14-hud-boot.js'), 'utf8'), /cancelVictoryFace\(\);\s+\/\/ 勝利の顔の寄りの待ちも持ち越さない/);
});

test('D の頭: HeadTexFace 1 つ、UV(TEXCOORD_0)あり、4,500 三角形以内。UV の箱はコードと GLB の報告で同じ', () => {
  const buf = shipped();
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

/* ---------- CHARACTER-REBUILD-008 ---------- */

function glbAttr(buf, json, idx, comps){
  const a = json.accessors[idx], v = json.bufferViews[a.bufferView];
  const bin = buf.subarray(20 + buf.readUInt32LE(12) + 8);
  const o = (v.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: a.count }, (_, i) => Array.from({ length: comps }, (_, c) => bin.readFloatLE(o + (i * comps + c) * 4)));
}

test('008: 顔のテクスチャは顔の前だけ。後ろ向き・頭の中心より後ろの頂点はすべて肌の 1 点の UV(髪を外しても後頭部に顔が出ない)', () => {
  const buf = shipped();
  const json = glbJson(buf);
  const prim = json.meshes.find(x => x.name === D.mesh).primitives[0];
  const P = glbAttr(buf, json, prim.attributes.POSITION, 3);
  const N = glbAttr(buf, json, prim.attributes.NORMAL, 3);
  const T = glbAttr(buf, json, prim.attributes.TEXCOORD_0, 2);
  const rep = JSON.parse(fs.readFileSync(path.join(root, D.source.replace(/\.glb$/, '.report.json')), 'utf8'));
  const [su, sv] = rep.uv_front.skin_uv;
  const isSkin = t => Math.abs(t[0] - su) < 1e-4 && Math.abs(t[1] - (1 - sv)) < 1e-4;   // glTF の v は Blender の 1 - v
  let back = 0, frontFace = 0;
  for(let i = 0; i < P.length; i++){
    if(N[i][2] < 0 || P[i][2] < 0){ back++; assert.ok(isSkin(T[i]), 'back vertex ' + i + ' uv ' + T[i]); }
    if(Math.abs(P[i][0]) < 0.13 && P[i][1] > -0.14 && P[i][1] < 0.1 && P[i][2] > 0.1 && N[i][2] > 0.5){ frontFace++; assert.ok(!isSkin(T[i]), 'face vertex ' + i); }
  }
  assert.ok(back > 100, 'back ' + back);
  assert.ok(frontFace > 300, 'front ' + frontFace);
  // 肌の 1 点は、テクスチャの目・眉・口から離れた隅
  const C = FACE_TEXTURE_CLASSES.warrior;
  const px = { x: su * FACE_TEXTURE_W, y: (1 - sv) * FACE_TEXTURE_H };
  const eye = faceUvToPx(-C.eye.cx, C.eye.cy), mouth = faceUvToPx(0, C.mouth.cy);
  assert.ok(Math.hypot(px.x - eye.x, px.y - eye.y) > 120 && Math.hypot(px.x - mouth.x, px.y - mouth.y) > 120);
});

test('008: 職ごとの顔(共通の仕組み・別の意匠)。剣士は表そのまま、ほかの職は目・瞳の色・眉・口・強さを別に持てる', () => {
  assert.deepEqual(faceClassProblems(FACE_TEXTURE_CLASSES.warrior), []);
  for(const e of FACE_TEXTURE_EXPRESSIONS){
    const a = faceExpressionFor('warrior', e), b = FACE_TEXTURE_TABLE[e];
    assert.deepEqual(a.eye, { ...b.eye }, e);
    assert.deepEqual(a.brow, b.brow ? { ...b.brow } : null, e);
    assert.equal(a.mouth, b.mouth); assert.equal(a.mouthScale, b.mouthScale); assert.equal(a.blush, b.blush);
  }
  // 試しの職: 吊り目・青い瞳・いつも眉・怒りは強く・喜びの口は「line」
  const W = FACE_TEXTURE_CLASSES.warrior;
  const X = { ...W, eye: { ...W.eye, tilt: 0.15, irisScale: 0.9 }, colors: { ...W.colors, iris: '#1d3f6e' },
    brow: { always: true, length: 1.2, thick: 0.04 }, mouth: { ...W.mouth, shapes: { joy: 'line' } }, strength: { anger: 1.3 } };
  assert.deepEqual(faceClassProblems(X), []);
  assert.ok(faceExpressionFor(X, 'neutral').brow, 'always: 通常でも眉');
  assert.equal(faceExpressionFor(X, 'joy').mouth, 'line');
  assert.ok(Math.abs(faceExpressionFor(X, 'anger').brow.tilt - FACE_TEXTURE_TABLE.anger.brow.tilt * 1.3) < 1e-9);
  assert.equal(faceExpressionFor(X, 'anger').brow.length, 1.2);
  // 吊り目: 輪郭全体を目の中心で回す。外側の目尻 (side·w/2, 0) は上へ(左右とも)
  for(const side of [-1, 1]){
    const flat = eyeOutline({ open: 1 }, W.eye, side), up = eyeOutline({ open: 1 }, X.eye, side);
    const t = X.eye.tilt * side, c = Math.cos(t), sn = Math.sin(t);
    assert.equal(up.length, flat.length);
    flat.forEach((p, k) => { assert.ok(Math.abs(up[k].x - (p.x * c - p.y * sn)) < 1e-12 && Math.abs(up[k].y - (p.x * sn + p.y * c)) < 1e-12); });
    const tipX = side * W.eye.w / 2;
    assert.ok(tipX * Math.sin(t) > 0, 'outer corner goes up, side ' + side);
  }
  // 壊れた定義は見つかる
  assert.ok(faceClassProblems({ ...W, colors: { ...W.colors, iris: 'blue' } }).includes('colors.iris'));
  assert.ok(faceClassProblems({ ...W, eye: { ...W.eye, cx: 0.03 } }).length > 0);
  assert.ok(faceClassProblems({ ...W, strength: { anger: 3 } }).includes('strength.anger'));
  assert.ok(faceClassProblems({ ...W, mouth: { ...W.mouth, shapes: { joy: 'grin' } } }).includes('mouth.shapes.joy'));
});
