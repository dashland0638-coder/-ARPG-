// CHARACTER-REBUILD-006: 旧・新・ハイブリッドの比較(テストモードだけ)と、板の顔の表情(A / C)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REVIEW_FACES, REVIEW_MODELS, reviewModelRequested, MAIN_COSTUMES } from '../../src/core/character-costume.js';
import { PLATE_EXPRESSIONS, MOUTH_SHAPES, CLOSED_EYE_SHAPES, plateEyeTransform, plateBrowOutline } from '../../src/core/plate-expression.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const F = REVIEW_FACES.warrior;

test('ハイブリッドの頭: 版 = sha256 の先頭 12 桁、サイズ・ファイル名が一致、dev-review/ からだけ配信', () => {
  const buf = fs.readFileSync(path.join(root, F.source));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), F.version);
  assert.equal(buf.length, F.bytes);
  assert.equal(path.basename(F.source), F.file);
  assert.ok(F.url.startsWith('dev-review/'));
  assert.ok(!fs.existsSync(path.join(root, 'public', F.url)), 'public/ に置かない(出荷に入らない)');
  const vite = fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8');
  assert.ok(vite.includes(F.url) && vite.includes(F.source), 'REVIEW_ASSETS の経路');
});

test('ハイブリッドの頭: HeadHybrid のメッシュ 1 つ、頭の 3 万三角形の予算の内(元の頭の約 2.2 倍まで)', () => {
  const buf = fs.readFileSync(path.join(root, F.source));
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  const m = json.meshes.find(x => x.name === 'HeadHybrid');
  assert.ok(m, json.meshes.map(x => x.name).join(','));
  const idx = json.accessors[m.primitives[0].indices].count;
  assert.ok(idx / 3 <= 4500, 'tris ' + idx / 3);
  const rep = JSON.parse(fs.readFileSync(path.join(root, F.source.replace(/\.glb$/, '.report.json')), 'utf8'));
  assert.equal(rep.tris, idx / 3);
  assert.equal(rep.bytes, buf.length);
});

test('出荷の登録は変えない: 剣士の MAIN_COSTUMES は warrior_main.glb のまま', () => {
  assert.equal(MAIN_COSTUMES.warrior.url, 'models/characters/warrior/warrior_main.glb');
  assert.equal(MAIN_COSTUMES.warrior.version, 'bf5e2df89d6a');
});

test('reviewModelRequested: dev=1 が無ければ null、B > C > A の順', () => {
  assert.equal(reviewModelRequested('?face=hybrid'), null);
  assert.equal(reviewModelRequested('?costume=legacy'), null);
  assert.equal(reviewModelRequested(''), null);
  assert.equal(reviewModelRequested('?dev=1'), null);
  assert.equal(reviewModelRequested('?dev=1&costume=legacy'), 'A');
  assert.equal(reviewModelRequested('?dev=1&face=hybrid'), 'C');
  assert.equal(reviewModelRequested('?dev=1&body=sheet&costume=review'), 'B');
  assert.equal(reviewModelRequested('?dev=1&body=sheet&costume=review&face=hybrid'), 'B');
  REVIEW_MODELS.forEach(m => assert.equal(reviewModelRequested(m.query), m.key, m.query));
});

const EXPR = ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'pain'];

test('板の表情: 6 表情 + 苦痛、口の形・閉じた目の形はすべて表にある', () => {
  assert.deepEqual(Object.keys(PLATE_EXPRESSIONS).sort(), EXPR.slice().sort());
  EXPR.forEach(e => {
    const s = PLATE_EXPRESSIONS[e];
    assert.ok(s.mouth === 'base' || MOUTH_SHAPES[s.mouth], e);
    if(s.eye.closed) assert.ok(CLOSED_EYE_SHAPES[s.eye.closed], e);
  });
  assert.equal(PLATE_EXPRESSIONS.neutral.brow, undefined, '通常は眉を出さない(本番の顔と同じ)');
});

/* 輪郭の面積(反時計回りなら正) */
const area = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p.x * q.y - q.x * p.y; }, 0) / 2;

test('板の表情: 口・閉じた目・眉の輪郭は反時計回りで面積がある', () => {
  Object.entries(MOUTH_SHAPES).forEach(([k, f]) => assert.ok(area(f()) > 0.01, 'mouth ' + k));
  Object.entries(CLOSED_EYE_SHAPES).forEach(([k, f]) => assert.ok(area(f()) > 0.01, 'eye ' + k));
  EXPR.filter(e => PLATE_EXPRESSIONS[e].brow).forEach(e => {
    [-1, 1].forEach(side => assert.ok(area(plateBrowOutline(PLATE_EXPRESSIONS[e].brow, side, 0.1, 0.11)) > 0, e + side));
  });
});

test('板の表情: 目の変換は左右対称、上まぶたは下の縁を動かさない', () => {
  const h = 0.112;
  ['anger', 'sadness', 'determination'].forEach(e => {
    const L = plateEyeTransform(PLATE_EXPRESSIONS[e].eye, -1, h), R = plateEyeTransform(PLATE_EXPRESSIONS[e].eye, 1, h);
    assert.equal(L.rz, -R.rz, e);
    assert.ok(Math.abs((L.dy - L.sy * h / 2) - (-h / 2)) < 1e-9, e + ' 下の縁');
  });
  assert.equal(plateEyeTransform(PLATE_EXPRESSIONS.joy.eye, 1, h).closed, 'arc');
  assert.deepEqual(plateEyeTransform({}, 1, h), { sx: 1, sy: 1, dy: 0, rz: 0, pupil: 1, closed: null });
});

test('板の表情: 怒りの眉は内側が下がり、悲しみの眉は内側が上がる(左右対称)', () => {
  const inner = (e, side) => { const p = plateBrowOutline(PLATE_EXPRESSIONS[e].brow, side, 0.1, 0.11); const n = p.length / 2;
    const lo = p.slice(0, n); const a = lo[0], b = lo[n - 1];   // 左端・右端(下の縁)
    return side < 0 ? { inner: b.y, outer: a.y } : { inner: a.y, outer: b.y }; };
  [-1, 1].forEach(side => {
    const an = inner('anger', side), sa = inner('sadness', side);
    assert.ok(an.inner < an.outer, 'anger ' + side);
    assert.ok(sa.inner > sa.outer, 'sadness ' + side);
  });
});
